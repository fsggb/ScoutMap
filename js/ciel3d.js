'use strict';
/* Le paysage et le ciel vus d'un lieu : terrain, soleil, lune, nuages en volume, brume, pluie. Une petite scène à part, sans rapport
   avec la carte : elle ne dessine que lorsqu'il y a quelque chose de nouveau à montrer, et s'adapte à la puissance de l'appareil.
   Repère : x vers l'est, y vers le nord, z = altitude, en mètres, à partir du lieu choisi.
   SMCiel3D.creer(canvas) → { lieu, temps, vue, lire, dessiner, fermer } ; voir js/ciel.js pour l'écran. */
(function () {
  var RAD = Math.PI / 180, TERRE = 6378137, R = Math.PI * TERRE, LOIN = 60000, COURBE = 0.87 / (2 * 6371000);   // courbure de la Terre, réfraction comprise
  function borne(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function doux(a, b, x) { x = borne((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }

  // ---------- Relief : une grille en cercles, serrée près de nous et lâche au loin ----------
  function hauteurs(x, y, k) {
    function carre(r) { r /= k; return [x - r, y - r, x + r, y + r]; }
    var A = window.SMAlti, vide = function () { return null; };
    return Promise.all([A.zone('alti', 15, carre(220)), A.zone('surf', 14, carre(2100)).catch(vide), A.zone('surf', 12, carre(12000)).catch(vide), A.zone('alti', 9, carre(LOIN)).catch(vide)]).then(function (z) {
      function en(i, dx, dy) { return z[i].en(x + dx / k, y - 0 + dy / k); }
      return { sol: en(0, 0, 0), en: function (dx, dy) {
        var d = Math.max(Math.abs(dx), Math.abs(dy)), h, m = z[1] ? 1 : z[2] ? 2 : 3;
        // tout près, le sol nu : on ne se retrouve pas enfermé dans l'arbre d'à côté
        if (d < 60 || !z[m]) return en(0, borne(dx, -219, 219), borne(dy, -219, 219));
        if (d < 2000 && z[1]) { h = en(1, dx, dy); if (d < 200) h = en(0, dx, dy) + (h - en(0, dx, dy)) * doux(60, 200, d); return h; }
        if (d < 11800 && z[2]) { h = en(2, dx, dy); if (z[1] && d < 2100) h = en(1, dx, dy) + (h - en(1, dx, dy)) * (d - 2000) / 100; return h; }
        if (z[3]) { h = en(3, dx, dy); if (z[2] && d < 12000) h = en(2, dx, dy) + (h - en(2, dx, dy)) * (d - 11800) / 200; return h; }
        return z[2] ? en(2, borne(dx, -11999, 11999), borne(dy, -11999, 11999)) : 0;
      } };
    });
  }
  function maillage(h, na, nr) {
    var s = na + 1, v = new Float32Array(s * nr * 6), ix = new Uint32Array(na * (nr - 1) * 6), rays = [], i, j, o = 0, max = -1e9;
    for (j = 0; j < nr; j++) rays.push(j ? 2.5 * Math.pow(LOIN * 0.98 / 2.5, (j - 1) / (nr - 2)) : 0);
    for (j = 0; j < nr; j++) for (i = 0; i <= na; i++) {
      var a = i / na * 2 * Math.PI, r = rays[j], x = Math.sin(a) * r, y = Math.cos(a) * r, z = h.en(x, y), e = Math.max(4, r * 0.02);
      var gx = (h.en(x + e, y) - z) / e, gy = (h.en(x, y + e) - z) / e, l = 1 / Math.hypot(gx, gy, 1); if (z > max) max = z;
      v[o++] = x; v[o++] = y; v[o++] = z - r * r * COURBE; v[o++] = -gx * l; v[o++] = -gy * l; v[o++] = l;
    }
    o = 0;
    for (j = 0; j < nr - 1; j++) for (i = 0; i < na; i++) { var p = j * s + i; ix[o++] = p; ix[o++] = p + s; ix[o++] = p + 1; ix[o++] = p + 1; ix[o++] = p + s; ix[o++] = p + s + 1; }
    return { v: v, ix: ix, max: max };
  }

  // ---------- Ombres portées des montagnes : deux carrés emboîtés (24 et 120 km de côté) ----------
  var NO = 384, CARRES = [12000, 60000];
  function grilles(h) { return CARRES.map(function (d) { var g = new Float32Array(NO * NO), p = 2 * d / NO, o = 0; for (var j = 0; j < NO; j++) for (var i = 0; i < NO; i++, o++) { var x = (i + 0.5) * p - d, y = d - (j + 0.5) * p; g[o] = h.en(borne(x, -59500, 59500), borne(y, -59500, 59500)) - (x * x + y * y) * COURBE; } return g; }); }
  // On avance rang par rang en s'éloignant du soleil : chaque point garde la hauteur de l'ombre qui passe au-dessus de lui
  function ombre(g, demi, cap, haut, out, dep) {
    var ux = Math.sin(cap), uy = -Math.cos(cap), enX = Math.abs(ux) >= Math.abs(uy), a = enX ? ux : uy, s = a > 0 ? 1 : -1, pente = (enX ? uy : ux) / Math.abs(a), p = 2 * demi / NO, chute = p / Math.abs(a) * Math.tan(Math.max(haut, 0.004)), S = new Float32Array(NO), T = new Float32Array(NO), flou = Math.max(chute * 1.5, p * 0.03);
    S.fill(-1e6);
    for (var n = 0; n < NO; n++) {
      var i = s > 0 ? NO - 1 - n : n;
      for (var j = 0; j < NO; j++) { var q = j + pente, k = Math.floor(q), f = q - k, l = k < 0 || k >= NO - 1 ? -1e6 : S[k] * (1 - f) + S[k + 1] * f, o = enX ? j * NO + i : i * NO + j, z = g[o]; l -= chute; T[j] = Math.max(z, l); out[dep + o] = 255 * (1 - borne((l - z) / flou, 0, 1)); }
      var u = S; S = T; T = u;
    }
  }

  // ---------- Couleurs du sol : la photo aérienne, en cinq carrés emboîtés ; tracer(ctx, versPixel, échelle) dessine l'itinéraire dessus ----------
  function photo(x, y, z, url, tracer, COTE) {
    var c = document.createElement('canvas'), g = c.getContext('2d'), w = 2 * R / Math.pow(2, z), px = w / 256, x0 = x - px * COTE / 2, y0 = y + px * COTE / 2, suite = [];
    c.width = c.height = COTE; g.fillStyle = '#5d6b4a'; g.fillRect(0, 0, COTE, COTE);
    for (var j = Math.floor((R - y0) / w); j * w < R - y0 + px * COTE; j++) for (var i = Math.floor((x0 + R) / w); i * w < x0 + R + px * COTE; i++) suite.push([i, j]);
    return Promise.all(suite.map(function (t) {
      return new Promise(function (ok) {
        var im = new Image(); im.crossOrigin = 'anonymous'; im.onerror = ok;
        im.onload = function () { g.drawImage(im, Math.round((t[0] * w - R - x0) / px), Math.round((y0 - R + t[1] * w) / px)); ok(); };
        im.src = url(z, t[0], t[1]);
      });
    })).then(function () { boucher(g, COTE); if (tracer) tracer(g, function (ll) { return [(ll[1] * RAD * TERRE - x0) / px, (y0 - Math.log(Math.tan(Math.PI / 4 + ll[0] * RAD / 2)) * TERRE) / px]; }, px); return c; });
  }

  // Au-delà de nos frontières, la photo de l'IGN est toute blanche : on y met la teinte moyenne du reste
  function boucher(g, n) {
    var p = document.createElement('canvas'), q = p.getContext('2d', { willReadFrequently: true }), m = 64, s = [0, 0, 0], k = 0, i, v = []; p.width = p.height = m; q.drawImage(g.canvas, 0, 0, m, m);
    var d = q.getImageData(0, 0, m, m).data; for (i = 0; i < m * m; i++) { if (d[4 * i] > 253 && d[4 * i + 1] > 253 && d[4 * i + 2] > 253) v.push(i); else { s[0] += d[4 * i]; s[1] += d[4 * i + 1]; s[2] += d[4 * i + 2]; k++; } }
    if (v.length < 3) return; var c = k > 40 ? s.map(function (x) { return x / k; }) : [93, 107, 74], w = n / m, im; try { im = g.getImageData(0, 0, n, n); } catch (e) { return; }
    d = im.data; var B = new Uint8Array(m * m); v.forEach(function (i) { var x = i % m, y = i / m | 0; for (var a = -1; a < 2; a++) for (var b = -1; b < 2; b++) if (x + a >= 0 && x + a < m && y + b >= 0 && y + b < m) B[(y + b) * m + x + a] = 1; });
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) { if (!B[(y / w | 0) * m + (x / w | 0)]) continue; i = (y * n + x) * 4; if (d[i] > 236 && d[i + 1] > 236 && d[i + 2] > 236) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; } }
    g.putImageData(im, 0, 0);
  }

  // ---------- Matière des nuages : un cube de bruit qui se répète sans raccord ----------
  // Rouge : masses arrondies ; vert : petits détails. quantiles : seuil à appliquer pour couvrir une part donnée du ciel.
  var matiere = null;
  function bruit() {
    if (matiere) return matiere;
    return matiere = new Promise(function (ok) {
      var N = 64, d = new Uint8Array(N * N * N * 2), graine = 7, z = 0;
      function alea() { graine = (graine * 16807) % 2147483647; return graine / 2147483647; }
      function cellules(n) { var p = new Float32Array(n * n * n * 3); for (var i = 0; i < p.length; i++) p[i] = alea(); return function (x, y, z) {
        x *= n; y *= n; z *= n; var a = Math.floor(x), b = Math.floor(y), c = Math.floor(z), m = 9;
        for (var k = -1; k < 2; k++) for (var j = -1; j < 2; j++) for (var i = -1; i < 2; i++) {
          var o = (((c + k + n) % n) * n + (b + j + n) % n) * n + (a + i + n) % n, u = a + i + p[3 * o] - x, v = b + j + p[3 * o + 1] - y, w = c + k + p[3 * o + 2] - z, e = u * u + v * v + w * w; if (e < m) m = e;
        }
        return 1 - Math.min(1, Math.sqrt(m)); }; }
      function valeurs(n) { var p = new Float32Array(n * n * n); for (var i = 0; i < p.length; i++) p[i] = alea(); return function (x, y, z) {
        x *= n; y *= n; z *= n; var a = Math.floor(x), b = Math.floor(y), c = Math.floor(z), u = x - a, v = y - b, w = z - c; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
        function q(i, j, k) { return p[(((c + k) % n) * n + (b + j) % n) * n + (a + i) % n]; }
        function l(j, k) { return q(0, j, k) * (1 - u) + q(1, j, k) * u; }
        return (l(0, 0) * (1 - v) + l(1, 0) * v) * (1 - w) + (l(0, 1) * (1 - v) + l(1, 1) * v) * w; }; }
      var v1 = valeurs(3), v2 = valeurs(7), v3 = valeurs(15), c1 = cellules(5), c2 = cellules(10), c3 = cellules(16);
      (function tranche() {
        for (var fin = Math.min(N, z + 3); z < fin; z++) for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
          var a = x / N, b = y / N, c = z / N, o = ((z * N + y) * N + x) * 2;
          d[o] = 255 * borne(0.46 * v1(a, b, c) + 0.2 * v2(a, b, c) + 0.06 * v3(a, b, c) + 0.34 * c1(a, b, c) + 0.12 * c2(a, b, c) - 0.09, 0, 1); d[o + 1] = 255 * (0.6 * c2(a, b, c) + 0.4 * c3(a, b, c));
        }
        if (z < N) { setTimeout(tranche, 0); return; }
        var t = []; for (var i = 0; i < d.length; i += 34) t.push(d[i] / 255); t.sort(function (p, q) { return p - q; });
        ok({ N: N, d: d, seuil: function (part) { return t[Math.floor(borne(1 - part, 0, 0.9999) * t.length)]; } });
      })();
    });
  }

  // ---------- Couleurs du ciel selon la hauteur du soleil (degrés) : [zénith, horizon, lueur, clarté du sol] ----------
  var HEURES = [
    [-18, [0.022, 0.034, 0.085], [0.065, 0.085, 0.16], [0, 0, 0], 0.2], [-10, [0.04, 0.06, 0.16], [0.13, 0.13, 0.24], [0.1, 0.05, 0.06], 0.24], [-5, [0.08, 0.12, 0.3], [0.42, 0.3, 0.33], [0.5, 0.2, 0.08], 0.32],
    [0, [0.17, 0.27, 0.52], [0.86, 0.62, 0.46], [0.95, 0.45, 0.14], 0.58], [6, [0.2, 0.38, 0.7], [0.85, 0.78, 0.7], [0.8, 0.5, 0.25], 0.7], [20, [0.17, 0.4, 0.78], [0.74, 0.83, 0.92], [0.5, 0.42, 0.3], 0.86], [60, [0.12, 0.35, 0.76], [0.7, 0.82, 0.94], [0.4, 0.37, 0.3], 1]];
  function couleurs(h) {
    h = borne(h, -18, 60); var i = 0; while (HEURES[i + 1][0] < h) i++;
    var a = HEURES[i], b = HEURES[i + 1], f = (h - a[0]) / (b[0] - a[0]);
    return [1, 2, 3, 4].map(function (k) { return k === 4 ? a[4] + (b[4] - a[4]) * f : a[k].map(function (v, j) { return v + (b[k][j] - v) * f; }); });
  }

  // ---------- Programmes de la carte graphique ----------
  var TETE = '#version 300 es\nprecision highp float;precision highp sampler3D;precision highp sampler2DArray;\n';
  var COMMUN = 'uniform vec3 uOeil,uSol,uLune,uZen,uHor,uCouSol;uniform vec4 uAir;uniform float uJour,uExces;uniform sampler2D uTeinteCiel;\n' +   // uAir : absorption par mètre, épaisseur de la brume, altitude du sol, part grise du ciel
    'float voileAir(float z0,float dz,float d){float H=uAir.y,a=uAir.x*exp(-max(z0-uAir.z,-300.)/H),k=dz/H;float t=abs(k*d)<.001?d:(1.-exp(-clamp(k*d,-30.,60.)))/k;return exp(-a*min(t,2e6));}\n' +
    // la couleur du ciel, calculée dans js/astres.js : en largeur l'écart au soleil, en hauteur la hauteur sur l'horizon
    'vec3 teinteCiel(vec3 d,float h){float a=acos(clamp(dot(normalize(d.xy+1e-6),normalize(uSol.xy+1e-6)),-1.,1.))/3.14159265;vec2 q=vec2(pow(a,.6666667),sqrt(asin(clamp(h,0.,1.))/1.5707963));return texture(uTeinteCiel,(q*vec2(39.,27.)+.5)/vec2(40.,28.)).rgb;}\n' +
    'vec3 voile3(float v,vec3 l){return pow(vec3(max(v,1e-5)),mix(vec3(1.),vec3(.72,1.,1.45),smoothstep(.02,.25,l.b-l.r)));}\n' +   // l'air cache d'abord le bleu : les lointains bleuissent
    'vec3 grisaille(){return vec3(dot(mix(uHor,uZen,.35),vec3(.33)))*vec3(1.02,1.06,1.12);}\n' +
    'vec3 lointain(vec3 d){return mix(teinteCiel(d,.015),grisaille(),uAir.w*.85);}\n' +
    'vec3 couleurCiel(vec3 d){float h=max(d.z,0.);vec3 c=mix(teinteCiel(d,h),grisaille()*(1.-.12*h),uAir.w*.85);return mix(lointain(d),c,pow(voileAir(uOeil.z,max(d.z,.0001),4e5),uExces));}\n';
  var PLEIN = TETE + 'in vec2 p;out vec2 e;void main(){e=p;gl_Position=vec4(p,.99999,1.);}';
  var RAYON = 'in vec2 e;out vec4 o;uniform mat3 uCam;uniform vec2 uOuv;vec3 rayon(){return normalize(uCam*vec3(e*uOuv,-1.));}\n';
  // nuages bas : uBas = seuil, base, épaisseur, densité ; uHauts = seuils des nuages moyens et hauts ; uVent = déplacement (m)
  var NUAGES = 'uniform sampler3D uBruit;uniform vec4 uBas;uniform vec4 uHauts;uniform vec2 uVent;uniform float uMer;uniform sampler2D uSat;uniform vec4 uSatK;\n' +   // uSat : seuils des trois étages, lieu par lieu ; uSatK : demi-côté de l'image (m), confiance, dérive depuis la prise de vue
    'vec3 seuils(vec2 p){vec3 s=vec3(uBas.x,uHauts.x,uHauts.y);if(uSatK.y<.01)return s;vec2 q=(p-uSatK.zw)/uSatK.x;float b=uSatK.y*smoothstep(1.,.8,max(abs(q.x),abs(q.y)));return b<=0.?s:mix(s,texture(uSat,q*vec2(.5,-.5)+.5).rgb,b);}\n' +
    'float masse(vec3 p){return texture(uBruit,vec3((p.xy-uVent)/7600.,(p.z-uBas.y)/5200.+.13)).r;}\n';
  var S_TERRE = [TETE + 'in vec3 a;in vec3 n;out vec3 w;out vec3 nn;uniform mat4 uVP;uniform vec3 uOeil;void main(){w=a;nn=n;gl_Position=uVP*vec4(a-uOeil,1.);}',
    TETE + COMMUN + NUAGES + 'in vec3 w;in vec3 nn;out vec4 o;uniform sampler2DArray uPhoto;uniform sampler2DArray uOmbre;uniform vec3 uAmb,uNeige;uniform float uHiver,uExpo;uniform float uTaille[5];uniform float uMode;\n' +
    'void main(){vec3 v=w-uOeil;float d=length(v);if(uMode>.5){float q=clamp(log2(1.+d)/18.,0.,.9999)*255.;o=vec4(floor(q)/255.,fract(q),0.,1.);return;}\n' +
    'vec2 gx=dFdx(w.xy),gy=dFdy(w.xy);float r=max(abs(w.x),abs(w.y));int n=4;for(int i=3;i>=0;i--)if(r<uTaille[i]*.49)n=i;\n' +
    'vec2 m=vec2(1.,-1.);float t=uTaille[n];vec3 c=textureGrad(uPhoto,vec3(w.xy*m/t+.5,float(n)),gx*m/t,gy*m/t).rgb;\n' +
    'if(n<4){float b=smoothstep(.36,.485,r/t);if(b>0.){float t2=uTaille[n+1];c=mix(c,textureGrad(uPhoto,vec3(w.xy*m/t2+.5,float(n+1)),gx*m/t2,gy*m/t2).rgb,b);}}\n' +
    'vec3 N=normalize(nn);float om=1.;vec2 qo=w.xy*vec2(1.,-1.);float ra=max(abs(w.x),abs(w.y)),fo=smoothstep(10500.,11700.,ra);float cache=fo<1.?texture(uOmbre,vec3(qo/24000.+.5,0.)).r:0.;if(fo>0.)cache=mix(cache,texture(uOmbre,vec3(qo/120000.+.5,1.)).r,fo);\n' +
    'float vt=smoothstep(.0,.07,c.g-max(c.r,c.b))*uHiver,gc=dot(c,vec3(.3,.59,.11));c=mix(c,gc*mix(vec3(1.02,1.,.86),vec3(1.16,1.02,.74),smoothstep(.15,.4,gc)),vt*.75);\n' +
    'if(uNeige.z>0.){float cl=dot(c,vec3(.3,.59,.11)),br=texture(uBruit,vec3(w.xy/900.,.2)).r-.5,ne=smoothstep(-uNeige.y,uNeige.y,w.z+d*d*6.8e-8-uNeige.x+br*uNeige.y*2.)*smoothstep(.42,.68,N.z+br*.2)*uNeige.z;c=mix(c,vec3(.93,.95,.97)*(.78+.35*cl),ne*(.3+.7*smoothstep(.13,.3,cl)));}\n' +
    'if(uSol.z>.01&&uBas.w>0.){float k=(uBas.y+uBas.z*.4-w.z)/max(uSol.z,.08);if(k>0.){float s0=seuils((w+uSol*k).xy).x;om=1.-.8*smoothstep(s0-.03,s0+.07,masse(w+uSol*k));}}\n' +
    'float dir=max(dot(N,uSol),0.)*om*cache*(1.-uAir.w*.6);float lum=uJour*(.5+.18*N.z)*mix(.78,1.,max(cache,uAir.w));\n' +
    'c*=1.12;c*=1.+(texture(uBruit,vec3(w.xy/9.,.3)).g+texture(uBruit,vec3(w.xy/2.3,.6)).r-1.)*.7*smoothstep(90.,4.,d);c=c*uExpo*(lum*uAmb*(1.+.7*uAir.w)+uCouSol*dir*.85+vec3(.05,.07,.12)*max(uLune.z,0.)*(1.-uJour));c=min(c,vec3(.6))+(1.-exp(-max(c-.6,0.)*1.5))*.36;\n' +
    'vec3 lo=lointain(v);o=vec4(mix(lo,c,voile3(voileAir(uOeil.z,v.z/d,d),lo)),1.);}'];
  // le soleil et la lune ont leur taille réelle (un demi-degré) ; la lune est éclairée par le soleil : ses quartiers viennent tout seuls
  var S_CIEL = [PLEIN, TETE + COMMUN + RAYON + 'uniform float uPhase,uLuneR,uTrame,uPres;uniform vec3 uLuneX,uLuneY;uniform sampler2D uLuneImg;\n' +
    'void main(){vec3 d=rayon(),c=couleurCiel(d);float t=pow(voileAir(uOeil.z,max(d.z,.0001),4e5),.25+.75*uExces)*(1.-.96*uAir.w),s=dot(d,uSol),m=dot(d,uLune);\n' +
    'if(m>.99&&d.z>-.004){vec2 l=vec2(dot(d,uLuneX),dot(d,uLuneY))/uLuneR;float r=length(l),b=max(fwidth(r),.004);if(r<1.+b){vec2 k=l/max(r,1.);vec3 n=k.x*uLuneX+k.y*uLuneY-sqrt(max(0.,1.-dot(k,k)))*uLune;float f=dot(n,uSol);f=f>0.?pow(f,.5):0.;\n' +
    'vec3 a=texture(uLuneImg,k*.5+.5).rgb;a=a*mix(vec3(1.),a,uPres)*1.3;c+=(a*f*mix(1.25,.66,uJour)+a*vec3(.035,.045,.06)*(1.-uPhase)*(1.-uJour))*t*smoothstep(1.+b,1.-b,r);}}\n' +
    'if(d.z>0.)c+=vec3(.5,.55,.7)*pow(max(m,0.),1400.)*0.34*(1.-.8*uPres)*uPhase*t*(1.-uJour);\n' +
    'if(uSol.z>-.02)c+=(uCouSol+.15)*t*(smoothstep(.00485,.00455,length(d-uSol))*6.+pow(max(s,0.),6000.)*.9+pow(max(s,0.),900.)*.3)*step(-.012,d.z);\n' +
    'c+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;o=vec4(c,1.);}'];
  var S_NUAGES = [PLEIN, TETE + COMMUN + NUAGES + RAYON + 'uniform sampler2D uDist;uniform sampler2DArray uOmbre;uniform vec3 uNues[3];uniform float uPas,uAvec,uGrain,uClair;\n' +
    'float dens(vec3 p,float s0,bool fin){float h=(p.z-uBas.y)/uBas.z;if(h<0.||h>1.)return 0.;if(uMer>.5){float on=texture(uBruit,vec3((p.xy-uVent)/5200.,.4)).r*.6+texture(uBruit,vec3((p.xy-uVent)/1300.,.8)).g*.4;return clamp((.66-s0)*4.,0.,1.)*smoothstep(0.,.12,.62+.5*(on-.5)-h)*.8;}float s=s0+.20*h*h+.10*smoothstep(.12,0.,h);float m=masse(p)-s;if(m<=0.)return 0.;\n' +
    'if(fin)m-=(1.-texture(uBruit,vec3((p.xy-uVent)/1500.,p.z/1100.)).g)*.10*(1.-smoothstep(0.,.22,m));return clamp(m*9.,0.,1.);}\n' +
    'float hg(float c,float g){return (1.-g*g)/pow(1.+g*g-2.*g*c,1.5);}\n' +
    'void main(){vec3 d=rayon();float loin=9e4;if(uAvec>.5){vec4 q=texture(uDist,e*.5+.5);if(q.a>.5)loin=exp2((q.r*255.+q.g)/255.*18.)-1.;}\n' +
    'float c=dot(d,uSol);vec3 L=uNues[0];vec3 clair=mix(uZen,uHor,.25+.3*smoothstep(-.02,.12,uSol.z))+vec3(.05,.06,.09)*max(uLune.z,0.)*(1.-uJour);clair=mix(clair,vec3(dot(clair,vec3(.33))),.35);vec4 acc=vec4(0.);\n' +
    // nappes d'altitude : voiles étirés par le vent (hauts) et moutons (moyens)
    'for(int i=0;i<2;i++){float al=i==0?uHauts.w:uHauts.z;float k=(al-uOeil.z)/d.z;if(k<0.||k>loin||k>1.6e5)continue;vec3 s3=seuils(uOeil.xy+d.xy*k);float se=i==0?s3.z:s3.y;if(se>.99)continue;vec2 p=uOeil.xy+d.xy*k-uVent*1.6;\n' +
    'float v=i==0?texture(uBruit,vec3(p.x/52000.+p.y/90000.,p.y/16000.,.31)).r*.75+texture(uBruit,vec3(p.x/21000.,p.y/5200.,.7)).r*.25:texture(uBruit,vec3(p/19000.,.52)).r*.7+texture(uBruit,vec3(p/4300.,.2)).g*.3;\n' +
    'float a=smoothstep(se,se+(i==0?.28:.13),v)*(i==0?.72:.8)*voileAir(uOeil.z,d.z,k)*smoothstep(1.6e5,5e4,k);float ec=smoothstep(se+.03,se+.24,v);vec3 q=clair*(1.12-.3*ec)+uNues[i==0?2:1]*(i==0?.5:.55)*(1.-(i==0?.35:.72)*ec)*(1.+.8*pow(max(c,0.),10.));acc=vec4(q*a+acc.rgb*(1.-a),acc.a+(1.-acc.a)*a);}\n' +
    'vec4 bas=vec4(0.);float h0=uBas.y,h1=uBas.y+uBas.z,t0=0.,t1=loin;if(uBas.w>0.){float a=(h0-uOeil.z)/d.z,b=(h1-uOeil.z)/d.z;if(abs(d.z)<1e-4){if(uOeil.z<h0||uOeil.z>h1)t1=-1.;}else{t0=max(0.,min(a,b));t1=min(t1,max(a,b));}\n' +
    'if(t0<5e4&&t1>t0){t1=min(t1,t0+max(uBas.z*5.,14000.));float g=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uGrain);float T=1.,n=uPas,kl=0.,sk=0.;vec3 som=vec3(0.);float ph=mix(hg(c,.55),hg(c,-.2),.45)*.75+.25;\n' +
    'for(float i=0.;i<n;i++){float f=(i+g)/n,t=t0+(t1-t0)*f*(.35+.65*f),dt=(t1-t0)/n*(.35+1.3*f);vec3 p=uOeil+d*t;float s0=seuils(p.xy).x;if(s0>1.)continue;float de=dens(p,s0,true);if(de<=0.)continue;\n' +
    'float o1=dens(p+uSol*uBas.z*.12,s0,false)*.12+dens(p+uSol*uBas.z*.34,s0,false)*.26+dens(p+uSol*uBas.z*.75,s0,false)*.4;float e1=o1*uBas.z*uBas.w*1.1;float lu=exp(-e1)*.75+exp(-e1*.22)*.32;\n' +
    'float h=(p.z-h0)/uBas.z;float re=texture(uBruit,vec3((p.xy-uVent)/5200.,.4)).r*.65+texture(uBruit,vec3((p.xy-uVent)/1900.,.8)).g*.35;vec3 co=L*lu*ph*1.25+clair*mix(.55+.57*h,.82+.36*h,uAir.w*uClair)*mix(1.,.62+.8*re,uAir.w);co=min(co,vec3(.72))+(1.-exp(-max(co-.72,0.)*1.2))*.26;if(uMer>.5){vec2 qo=p.xy*vec2(1.,-1.);float ra=max(abs(p.x),abs(p.y)),ca=ra<11000.?texture(uOmbre,vec3(qo/24000.+.5,0.)).r:texture(uOmbre,vec3(qo/120000.+.5,1.)).r;vec2 z1=(p.xy-uVent)/1300.,z2=uSol.xy*.09;float pe=texture(uBruit,vec3(z1,.8)).g-texture(uBruit,vec3(z1+z2,.8)).g+.6*(texture(uBruit,vec3(z1*3.1,.3)).g-texture(uBruit,vec3(z1*3.1+z2,.3)).g);co=clair*(.62+.35*re)*.95+uCouSol*ca*(.2+.25*max(uSol.z,0.)+clamp(pe,-.3,.3)*.5);}float at=1.-exp(-de*uBas.w*dt);som+=co*at*T;kl+=t*at*T;sk+=at*T;T*=1.-at;if(T<.02)break;}\n' +
    'float al=1.-T;if(al>.001){float k=kl/max(sk,.0001);float v=voileAir(uOeil.z,d.z,k);bas=vec4(mix(lointain(d)*al,som,v),al);bas*=smoothstep(5.2e4,2.6e4,t0);}}}\n' +
    'o=vec4(bas.rgb+acc.rgb*(1.-bas.a),bas.a+acc.a*(1.-bas.a));}'];
  // pose les nuages (en adoucissant leur grain) ; puis pluie ou neige devant l'œil
  var S_POSE = [PLEIN, TETE + 'in vec2 e;out vec4 o;uniform sampler2D uImg;uniform vec2 uPix;void main(){vec2 u=e*.5+.5;vec4 c=texture(uImg,u)*.36;c+=(texture(uImg,u+uPix*vec2(.9,.35))+texture(uImg,u+uPix*vec2(-.35,.9))+texture(uImg,u+uPix*vec2(-.9,-.35))+texture(uImg,u+uPix*vec2(.35,-.9)))*.16;o=c;}'];
  var S_PLUIE = [PLEIN, TETE + 'in vec2 e;out vec4 o;uniform vec4 uPluie;uniform vec2 uTemps;float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}\n' +   // uPluie : force, neige, penchant, format de l'écran
    'void main(){float a=0.;for(float i=0.;i<3.;i++){float z=1.+i*.8;vec2 p=vec2(e.x*uPluie.w,e.y);p.x+=p.y*uPluie.z;if(uPluie.y>.5){p*=5.*z;p.y+=uTemps.x*1.1*(1.+i*.2);p.x+=sin(uTemps.x*.7+p.y*.6+i)*.25;vec2 g=floor(p),f=fract(p)-.5;float r=h(g+i*17.);vec2 k=vec2(h(g+3.1),h(g+7.7))-.5;a+=step(1.-uPluie.x*.8,r)*smoothstep(.13,.03,length(f-k*.7))*.75/z;}\n' +
    'else{p*=vec2(46.*z,2.2*z);float c=floor(p.x);p.y+=uTemps.x*(9.+4.*h(vec2(c,i)))+h(vec2(c,i+5.))*9.;vec2 g=vec2(c,floor(p.y)),f=fract(p);a+=step(1.-uPluie.x*.5,h(g+i*9.))*smoothstep(.5,.1,abs(f.x-.5))*smoothstep(0.,.35,f.y)*smoothstep(1.,.65,f.y)*.2/z;}}\n' +
    'float l=uTemps.y;o=vec4(vec3(.85,.9,.97)*l*a,a);}'];

  // étoiles (points) et constellations (traits), à leur vraie place
  // uF : netteté de l'air, taille des points, éclat du plus faible astre visible (magnitude) ; uAstre : couleur d'une planète. L'air affaiblit les astres bas.
  var S_ASTRES = [TETE + 'in vec4 a;out vec4 c;uniform mat3 uVoute,uCam;uniform vec2 uOuv;uniform vec3 uF;uniform vec4 uAstre;void main(){vec3 d=uVoute*a.xyz,v=d*uCam;bool pt=a.w>-50.;float m=mod(a.w+2.,10.)-2.,t=(floor((a.w+2.)/10.)-4.)/10.;if(uAstre.w>.5)m=a.w;gl_Position=pt&&d.z<-.02?vec4(2.,2.,2.,1.):vec4(v.x/uOuv.x,v.y/uOuv.y,0.,-v.z);' +
    'float f=smoothstep(-.01,.05,d.z)*uF.x;if(!pt){c=vec4(vec3(.55,.68,1.)*.34*f*smoothstep(3.,5.,uF.z)*smoothstep(0.,.15,d.z),0.);return;}m+=.2*(min(1./max(d.z+.02,.03),14.)-1.);float l=pow(10.,-.4*m),v0=smoothstep(0.,.9,uF.z-m);gl_PointSize=uF.y*clamp(2.1+4.8*pow(l,.33),2.3,14.);' +
    'vec3 k=uAstre.w>.5?uAstre.rgb:mix(vec3(.7,.82,1.),vec3(1.,.77,.52),clamp(t*.65+.1,0.,1.));c=vec4(k*clamp(.3+1.3*sqrt(l),0.,2.2)*v0*f,1.);}',
    TETE + 'in vec4 c;out vec4 o;void main(){float k=c.a>.5?pow(smoothstep(.5,.08,length(gl_PointCoord-.5)),1.4):1.;o=vec4(c.rgb*k,0.);}'];
  // photo à 360° prise au sol (Panoramax) : on est au centre de la sphère
  var S_PANO = [PLEIN, TETE + RAYON + 'uniform sampler2D uImg;uniform mat3 uPose;void main(){vec3 d=uPose*rayon();float a=atan(d.x,d.y);vec2 u=vec2(a/6.2831853+.5,.5-asin(clamp(d.z,-1.,1.))/3.14159265);vec2 g=vec2(fwidth(fract(u.x)),fwidth(fract(u.x+.5)));o=vec4(textureGrad(uImg,u,vec2(min(g.x,g.y),0.),vec2(0.,fwidth(u.y))).rgb,1.);}'];

  function creer(canvas, apres) {
    var gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' }); if (!gl) return null;
    function programme(s, attributs) {
      var p = gl.createProgram();
      s.forEach(function (t, i) { var h = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(h, t); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); });
      attributs.forEach(function (a, i) { gl.bindAttribLocation(p, i, a); }); gl.linkProgram(p);
      var u = {}; for (var i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { var x = gl.getActiveUniform(p, i).name; u[x.replace('[0]', '')] = gl.getUniformLocation(p, x); }
      return { p: p, u: u };
    }
    var pT = programme(S_TERRE, ['a', 'n']), pC = programme(S_CIEL, ['p']), pN = programme(S_NUAGES, ['p']), pP = programme(S_POSE, ['p']), pR = programme(S_PLUIE, ['p']), pX = programme(S_PANO, ['p']), pS = programme(S_ASTRES, ['a']), pano = null, tAst = null, nEt = 0, nTr = 0, tCiel = null, cleCiel = '', teinte = null, tLune = null, tSat = null, sat = null;
    var carre = gl.createVertexArray(), sol = null, tBruit = null, tPhoto = null, seuil = null, morte = false, nTri = 0, cime = 0, zSol = 0, zMoy = null, relief = null, tOmbre = null, cleOmbre = '', neige = null, tailles = new Float32Array(5);
    gl.bindVertexArray(carre); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    function toile(filtre) { var t = gl.createTexture(), f = gl.createFramebuffer(), z = gl.createRenderbuffer(), w = 0, h = 0; return { t: t, prete: function (l, m) {
      if (l !== w || m !== h) {
        w = l; h = m; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        [[gl.TEXTURE_MIN_FILTER, filtre], [gl.TEXTURE_MAG_FILTER, filtre], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(function (x) { gl.texParameteri(gl.TEXTURE_2D, x[0], x[1]); });
        gl.bindRenderbuffer(gl.RENDERBUFFER, z); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
        gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, z);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h);
    } }; }
    var fN = toile(gl.LINEAR), fD = toile(gl.NEAREST);
    var V = { cap: 180, haut: 8, champ: 62, alt: 1.7 }, M = null, mobile = matchMedia('(pointer:coarse)').matches, niv = window.SMPuissance ? SMPuissance.niveau() : 1;
    NO = [160, mobile ? 256 : 384, 384][niv];   // ombres portées : moins fines sur un appareil modeste
    var COTE = niv === 2 && gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096 ? 2048 : 1024, PHOTOS = COTE === 2048 ? [19, 17, 15, 13, 11] : [18, 16, 14, 12, 10], NMAX = [300000, 700000, 2200000][niv];
    if (COTE === 2048) PHOTOS[4] = 11;

    bruit().then(function (b) {
      if (morte) return; seuil = b.seuil; tBruit = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, tBruit); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage3D(gl.TEXTURE_3D, 0, gl.RG8, b.N, b.N, b.N, 0, gl.RG, gl.UNSIGNED_BYTE, b.d); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      demander();
    });

    // Charge le paysage autour d'un lieu. Rend une promesse tenue dès que le relief est là ; les photos se posent ensuite, de la plus large à la plus fine.
    var tour = 0;
    // les photos aériennes sont prises en été : l'hiver, l'herbe est plus terne et les feuillus sont nus (0 : été, 1 : plein hiver)
    function hiver(q) { var j = (q / 86400000) % 365.25; if (ici < 0) j += 182.6; return Math.abs(ici) < 30 ? 0 : borne(0.15 + 0.95 * Math.cos((j - 20) / 365.25 * 2 * Math.PI), 0, 1); }
    var ici = 45;
    function lieu(lat, lon, url, tracer) {
      ici = lat; var moi = ++tour, k = Math.cos(lat * RAD), x = lon * RAD * TERRE, y = Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2)) * TERRE;
      return hauteurs(x, y, k).then(function (h) {
        if (morte || moi !== tour) return;
        var m = maillage(h, [360, mobile ? 540 : 900, mobile ? 900 : 1440][niv], [110, mobile ? 150 : 210, mobile ? 210 : 300][niv]), va = gl.createVertexArray();
        gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, m.v, gl.STATIC_DRAW);
        [0, 1].forEach(function (i) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, 12 * i); });
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.ix, gl.STATIC_DRAW); gl.bindVertexArray(null);
        sol = va; nTri = m.ix.length; cime = m.max; zSol = h.sol; relief = grilles(h); cleOmbre = ''; var som = 0; for (var g = 0; g < NO * NO; g += 7) som += relief[0][g]; zMoy = som / Math.ceil(NO * NO / 7);
        tPhoto = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tPhoto); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, COTE === 2048 ? 12 : 11, gl.RGBA8, COTE, COTE, 5);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        var an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D_ARRAY, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
        var vu = [], reste = 5;
        PHOTOS.forEach(function (z, i) { tailles[i] = 0; });
        [4, 3, 2, 1, 0].forEach(function (i) {
          photo(x, y, PHOTOS[i], url, tracer, COTE).then(function (c) {
            if (morte || moi !== tour) return;
            gl.bindTexture(gl.TEXTURE_2D_ARRAY, tPhoto); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, COTE, COTE, 1, gl.RGBA, gl.UNSIGNED_BYTE, c); vu.push(i); reste--;
            // une photo fine ne sert que si les plus larges sont là, pour que le fondu entre deux tienne
            gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
            for (var j = 4; j >= 0 && vu.indexOf(j) >= 0; j--) tailles[j] = 2 * R / Math.pow(2, PHOTOS[j]) / 256 * COTE * k;
            demander(); if (!reste && apres) apres();
          });
        });
        demander();
        return h;
      });
    }

    function image2(unite, t, l, h, donnees) {
      gl.activeTexture(gl.TEXTURE0 + unite); t = t || gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, l, h, 0, gl.RGBA, gl.FLOAT, donnees);
      [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(function (x) { gl.texParameteri(gl.TEXTURE_2D, x[0], x[1]); }); return t;
    }
    (function () { var i = new Image(); i.onload = function () { if (morte) return; tLune = gl.createTexture(); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, tLune); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, i); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D); demander(); }; i.src = 'assets/lune.jpg'; })();
    // Couleurs du ciel pour cette hauteur du soleil et cet air ; refaites seulement quand elles changent vraiment
    function teinter(hs, trouble) {
      var cle = Math.round(hs * 5) + '/' + Math.round(trouble * 50); if (cle === cleCiel) return teinte; cleCiel = cle;
      var H = couleurs(hs), clarte = function (c) { return (c[0] + c[1] + c[2]) / 3; }, T = SMAstres.ciel(Math.max(hs, -8) * RAD, trouble, 0.45 * clarte(H[0]) + 0.55 * clarte(H[1])), n = 1 - doux(-8.5, -3.5, hs), im = T.im, i, j, k, o = 0;
      if (n > 0) for (j = 0; j < T.h; j++) for (i = 0; i < T.l; i++, o += 4) {   // nuit et fin de crépuscule : teintes fixes, avec la lueur du côté du soleil
        var h = Math.sin(Math.pow(j / (T.h - 1), 2) * Math.PI / 2), az = Math.pow(i / (T.l - 1), 1.5) * Math.PI, bas = Math.exp(-4.2 * h), lu = Math.pow(Math.max(0, Math.cos(az / 2)), 5) * Math.exp(-7 * h) * 0.75;
        for (k = 0; k < 3; k++) im[o + k] += (H[0][k] + (H[1][k] * 0.8 - H[0][k]) * bas + H[2][k] * lu - im[o + k]) * n;
      }
      tCiel = image2(4, tCiel, T.l, T.h, im);
      return teinte = { nues: T.nues, zen: T.zenith.map(function (v, i) { return v + (H[0][i] - v) * n; }), hor: T.horizon.map(function (v, i) { return v + (H[1][i] - v) * n; }), sol: T.soleil, clarte: H[3] };
    }

    // o : météo (voir js/meteo.js) ou null ; s, l : soleil et lune ; quand : millisecondes (le vent déplace les nuages)
    function temps(o, s, l, quand, voute, planetes) {
      o = o || { bas: 0, moyen: 0, haut: 0, vis: 40000, base: 1200, vent: 0, dir: 270, pluie: 0, temp: 15 };
      M = { o: o, s: s, l: l, quand: quand, voute: voute, planetes: planetes || [] }; demander();
    }

    // ---------- Dessin : seulement quand quelque chose change ; plus fin dès que l'image se pose ----------
    var file = 0, tFin = 0, avant = 0, lent = 30, qualite = [0.35, mobile ? 0.55 : 0.8, mobile ? 0.8 : 1][niv], bouge = 0, horloge = 0;
    var pause = false;   // la caméra du téléphone remplace le paysage dessiné : inutile de le calculer
    function demander(mouvement) { if (morte) return; if (mouvement) bouge = performance.now(); if (!file) file = requestAnimationFrame(image); }
    function image(t) {
      file = 0; if (morte || pause) return;
      var dt = t - avant; avant = t;
      if (performance.now() - bouge < 250 && dt < 400) { lent += (dt - lent) * 0.15; if (lent > 42 && qualite > 0.22) { qualite *= 0.85; lent = 30; } else if (lent < 19 && qualite < 1) { qualite *= 1.03; } }
      dessiner(performance.now() - bouge > 250); if (api.dessine && performance.now() - bouge > 250) api.dessine();
      clearTimeout(tFin); if (performance.now() - bouge <= 250) tFin = setTimeout(demander, 280);
      if (M && M.o.pluie >= 0.1 && qualite > 0.3 && !matchMedia('(prefers-reduced-motion:reduce)').matches) { clearTimeout(tFin); tFin = setTimeout(demander, 45); }
    }
    function ombrer(s) {
      var cle = Math.round(s.cap / RAD * 3) + '/' + Math.round(s.haut / RAD * 5); if (!relief || cle === cleOmbre) return; cleOmbre = cle;
      var d = new Uint8Array(NO * NO * 2); if (s.haut > -0.015) relief.forEach(function (g, i) { ombre(g, CARRES[i], s.cap, s.haut, d, i * NO * NO); });
      gl.activeTexture(gl.TEXTURE7); if (!tOmbre) { tOmbre = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tOmbre); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.R8, NO, NO, 2); [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(function (x) { gl.texParameteri(gl.TEXTURE_2D_ARRAY, x[0], x[1]); }); }
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, tOmbre); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, NO, NO, 2, gl.RED, gl.UNSIGNED_BYTE, d);
    }
    function vers(cap, haut) { return [Math.sin(cap) * Math.cos(haut), Math.cos(cap) * Math.cos(haut), Math.sin(haut)]; }
    function base() { var c = V.cap * RAD, h = V.haut * RAD, f = vers(c, h), r = [Math.cos(c), -Math.sin(c), 0], u = [r[1] * f[2], -r[0] * f[2], r[0] * f[1] - r[1] * f[0]]; return { f: f, r: r, u: u }; }
    function dessiner(posee) {
      if (!pano && (!M || !tBruit)) return;
      var ratio = Math.min(devicePixelRatio || 1, mobile ? [1.1, 1.6, 2.5][niv] : [1, 2, 3][niv]) * (V.libre || posee || qualite > 0.4 ? 1 : 0.7), W = Math.max(2, Math.round(canvas.clientWidth * ratio)), H = Math.max(2, Math.round(canvas.clientHeight * ratio));
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      var o = M && M.o, b = base(), ty = Math.tan(V.champ * RAD / 2), tx = ty * W / H; if (tx > ty * 1.9 && !V.libre) { tx = ty * 1.9; ty = tx * H / W; }
      if (V.libre && !pano && V.haut + V.champ / 2 < -2) return;   // derrière la carte, le ciel n'est pas dans l'image
      if (pano) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.useProgram(pX.p); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, pano.t); gl.uniform1i(pX.u.uImg, 2); gl.uniformMatrix3fv(pX.u.uPose, false, pano.pose);
        gl.uniformMatrix3fv(pX.u.uCam, false, [b.r[0], b.r[1], b.r[2], b.u[0], b.u[1], b.u[2], -b.f[0], -b.f[1], -b.f[2]]); gl.uniform2f(pX.u.uOuv, tx, ty); gl.bindVertexArray(carre); gl.drawArrays(gl.TRIANGLES, 0, 3); return;
      }
      var oeil = [V.x || 0, V.y || 0, zSol + V.alt], S = vers(M.s.cap, M.s.haut), Lu = vers(M.l.cap, M.l.haut), hs = M.s.haut / RAD, C = teinter(hs, o.trouble || borne(0.04 + 1700 / o.vis, 0.08, 0.6));
      var dessus = oeil[2] > (zMoy == null ? zSol : Math.min(zSol, zMoy)) + o.base + 260 + 1500 * Math.pow(o.bas / 100, 0.8) * 0.75;   // au-dessus des nuages bas, il fait beau
      var gris = borne(1 - (1 - (dessus ? 0 : o.bas) / 100) * (1 - 0.5 * o.moyen / 100) * (1 - 0.2 * o.haut / 100), 0, 1); gris = Math.max(doux(0.45, 1, gris), doux(4000, 900, o.vis));
      var sd = zSol > 900 ? C.nues[0] : C.sol, fort = Math.max(sd[0], 0.02), cs = sd.map(function (v) { return 1.5 * Math.pow(v / fort, 0.75) * Math.pow(fort, 0.4) * borne((hs + 1) / 1.8, 0, 1) * (1 + 0.35 * (1 - borne(hs / 7, 0, 1))); });
      var nues = []; C.nues.forEach(function (n) { var f = Math.max(n[0], 0.02); n.forEach(function (v) { nues.push(1.35 * Math.pow(v / f, 0.55) * Math.pow(f, 0.4) * doux(0.01, 0.12, n[0])); }); });
      var cg = C.zen.map(function (v, i) { return 0.85 * v + 0.15 * C.hor[i]; }), mg = 0.3 * cg[0] + 0.59 * cg[1] + 0.11 * cg[2], amb = cg.map(function (v) { return 1 + (v / mg - 1) * 0.8 * (1 - gris); }); ombrer(M.s);   // à l'ombre, on n'est éclairé que par le bleu du ciel
      // par temps clair, c'est la poussière de l'air qui arrête la vue, bien plus loin que ne le disent les services météo
      var ext = 3.912 / o.vis; if (o.vis > 15000) ext = Math.min(ext, 0.000012 + (o.trouble || 0.05) / 1800);
      var pur = 0.000012 + (o.trouble || 0.05) / 1800, exces = borne(1 - pur / ext, 0, 1);   // la couleur du ciel tient déjà compte de l'air ordinaire : on n'ajoute que le brouillard et la pluie
      var brume = [ext, o.vis < 2000 ? 170 : o.vis < 8000 ? 700 : 2000, zMoy == null || o.vis < 8000 ? zSol : Math.min(zSol, zMoy), gris], jour = C.clarte * (1 - 0.2 * gris), clair = 1 - (o.vis < 3000 ? 0.05 : 0.1) * gris;
      var mer = sat && sat.mer != null && Math.abs(M.quand - sat.t) < 5400000 ? sat.mer : null, ep = mer != null ? 260 : o.orage ? 6500 : 260 + 1500 * Math.pow(o.bas / 100, 0.8) * (o.pluie > 0.1 ? 1.25 : 0.75), an = (o.dir + 180) * RAD, pas = o.vent / 3.6 * 1.5 * ((M.quand / 1000) % 86400);   // en altitude, le vent est plus fort qu'au sol
      var bas = [seuil(Math.min(1, 0.02 + o.bas / 100 * 1.02)) - (o.bas > 97 ? 0.2 : 0), mer != null ? mer - 230 : (zMoy == null ? zSol : Math.min(zSol, zMoy)) + o.base, ep, o.bas > 4 && tBruit ? 0.011 : 0], hauts = [o.moyen > 4 ? seuil(o.moyen / 100) - 0.05 : 1, o.haut > 4 ? seuil(o.haut / 100) - 0.12 : 1, 3800, 9000];
      // nuages vus du satellite : à leur place au moment de la photo, puis poussés par le vent
      var de = sat ? (M.quand - sat.t) / 3600000 : 0, satK = sat && tBruit ? [sat.demi, 1 - doux(0.6, 3, Math.abs(de)), Math.sin(an) * o.vent * 1500 * de, Math.cos(an) * o.vent * 1500 * de] : [1, 0, 0, 0];
      if (satK[1] > 0 && sat.bas > 2 && !bas[3]) bas[3] = 0.011;
      var vent = [Math.sin(an) * pas, Math.cos(an) * pas], cam = [b.r[0], b.r[1], b.r[2], b.u[0], b.u[1], b.u[2], -b.f[0], -b.f[1], -b.f[2]];
      function commun(p) {
        gl.useProgram(p.p); var u = p.u;
        gl.uniform3fv(u.uOeil, oeil); gl.uniform3fv(u.uSol, S); gl.uniform3fv(u.uLune, Lu); gl.uniform3fv(u.uZen, C.zen.map(function (v) { return v * clair; })); gl.uniform3fv(u.uHor, C.hor.map(function (v) { return v * clair; })); gl.uniform1i(u.uTeinteCiel, 4); gl.uniform1i(u.uLuneImg, 5); gl.uniform1i(u.uSat, 6); gl.uniform4fv(u.uSatK, satK);
        gl.uniform3fv(u.uCouSol, cs); gl.uniform4fv(u.uAir, brume); gl.uniform1f(u.uJour, jour); gl.uniform1f(u.uExces, exces); gl.uniform1f(u.uClair, o.orage ? 0.15 : 1 - 0.35 * borne(o.pluie / 5, 0, 1)); gl.uniform1f(u.uMer, mer != null ? 1 : 0); gl.uniform4fv(u.uBas, bas); gl.uniform4fv(u.uHauts, hauts); gl.uniform2fv(u.uVent, vent);
        // uExpo : l'œil et l'appareil photo se règlent sur la lumière
        gl.uniformMatrix3fv(u.uCam, false, cam); gl.uniform2f(u.uOuv, tx, ty); gl.uniform1i(u.uBruit, 0); gl.uniform1i(u.uPhoto, 1); gl.uniform1i(u.uDist, 2); gl.uniform1f(u.uPhase, M.l.eclat); gl.uniform1i(u.uOmbre, 7); gl.uniform3fv(u.uAmb, amb); gl.uniform1f(u.uHiver, hiver(M.quand)); gl.uniform1f(u.uExpo, 1.3 / Math.max(1.3, jour * 0.66 + 0.85 * Math.max.apply(null, cs) * Math.max(0.3, S[2]) * (1 - 0.6 * gris))); gl.uniform3fv(u.uNues, nues); gl.uniform3f(u.uNeige, neige == null ? 1e6 : neige, 160, neige == null || neige > 9000 ? 0 : 1);
      }
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, tBruit); if (tPhoto) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tPhoto); } gl.activeTexture(gl.TEXTURE2);
      function terre(mode) {
        if (!sol || !tailles[4]) return;
        var n = Math.max(0.5, V.alt * 0.25), f = 130000, z1 = -(f + n) / (f - n), z2 = -2 * f * n / (f - n), r = b.r, u = b.u, d = b.f;
        commun(pT); gl.uniformMatrix4fv(pT.u.uVP, false, [r[0] / tx, u[0] / ty, -d[0] * z1, d[0], r[1] / tx, u[1] / ty, -d[1] * z1, d[1], r[2] / tx, u[2] / ty, -d[2] * z1, d[2], 0, 0, z2, 0]);
        gl.uniform1fv(pT.u.uTaille, tailles); gl.uniform1f(pT.u.uMode, mode); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.bindVertexArray(sol); gl.drawElements(gl.TRIANGLES, nTri, gl.UNSIGNED_INT, 0); gl.disable(gl.DEPTH_TEST);
      }
      function plein() { gl.bindVertexArray(carre); gl.drawArrays(gl.TRIANGLES, 0, 3); }
      var nuages = satK[1] > 0 || bas[3] > 0 || hauts[0] < 1 || hauts[1] < 1, dedans = bas[3] > 0 && (oeil[2] > bas[1] - 5 || cime > bas[1]) || oeil[2] > 3500, e = posee ? Math.min(1, Math.max(0.5, qualite)) : qualite, w = Math.round(canvas.clientWidth * e), h = Math.round(canvas.clientHeight * e);
      if (w * h > NMAX) { var q = Math.sqrt(NMAX / (w * h)); w = Math.round(w * q); h = Math.round(h * q); }
      gl.disable(gl.BLEND);
      if (nuages) {
        if (dedans) { fD.prete(w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); terre(1); }
        fN.prete(w, h); commun(pN); gl.bindTexture(gl.TEXTURE_2D, dedans ? fD.t : null); gl.uniform1f(pN.u.uAvec, dedans ? 1 : 0); gl.uniform1f(pN.u.uPas, posee ? [36, 56, 96][niv] : Math.round(18 + 26 * qualite)); gl.uniform1f(pN.u.uGrain, 0); plein();
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.clear(gl.DEPTH_BUFFER_BIT); commun(pC); lunaison(); plein(); etoiler();
      function lunaison() {   // axes du disque de la lune : vers son nord, et vers la droite quand on la regarde
        var P = SMAstres.place(SMAstres.POLE, M.voute), n = vers(P.cap, P.haut), k = n[0] * Lu[0] + n[1] * Lu[1] + n[2] * Lu[2], y = n.map(function (v, i) { return v - k * Lu[i]; }), q = Math.hypot(y[0], y[1], y[2]) || 1; y = y.map(function (v) { return v / q; });
        gl.uniform3fv(pC.u.uLuneY, y); gl.uniform3f(pC.u.uLuneX, Lu[1] * y[2] - Lu[2] * y[1], Lu[2] * y[0] - Lu[0] * y[2], Lu[0] * y[1] - Lu[1] * y[0]); gl.uniform1f(pC.u.uLuneR, Math.sin(M.l.rayon)); gl.uniform1f(pC.u.uPres, 1 - doux(4, 30, V.champ));   // de près, on voit ses mers ; de loin, elle éblouit
      }
      function etoiler() {
        var f = Math.min(1, o.vis / 9000), limite = api.limite(); if (limite < -4 || !window.SMEtoiles || !M.voute) return;
        if (!tAst) {
          var E = SMEtoiles, v = [], i; for (i = 0; i < E.e.length; i += 4) { v = v.concat(SMMeteo.etoile(E.e[i], E.e[i + 1]), E.e[i + 2] + 10 * (Math.round(E.e[i + 3] * 10) + 4)); } nEt = v.length / 4;
          E.l.forEach(function (l) { for (var j = 0; j < l.length - 2; j += 2) v.push.apply(v, SMMeteo.etoile(l[j], l[j + 1]).concat(-99, SMMeteo.etoile(l[j + 2], l[j + 3]), -99)); }); nTr = v.length / 4 - nEt;
          tAst = gl.createVertexArray(); gl.bindVertexArray(tAst); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
        }
        gl.useProgram(pS.p); gl.uniformMatrix3fv(pS.u.uVoute, false, M.voute); gl.uniformMatrix3fv(pS.u.uCam, false, cam); gl.uniform2f(pS.u.uOuv, tx, ty); gl.uniform3f(pS.u.uF, f, ratio, limite); gl.uniform4f(pS.u.uAstre, 0, 0, 0, 0);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(tAst); gl.drawArrays(gl.LINES, nEt, nTr); gl.drawArrays(gl.POINTS, 0, nEt);
        gl.bindVertexArray(null); gl.disableVertexAttribArray(0); M.planetes.forEach(function (p) { gl.uniform4f(pS.u.uAstre, p.teinte[0], p.teinte[1], p.teinte[2], 1); gl.vertexAttrib4f(0, p.dir[0], p.dir[1], p.dir[2], p.mag); gl.drawArrays(gl.POINTS, 0, 1); });
        gl.disable(gl.BLEND);
      }
      function poser() { if (!nuages) return; gl.useProgram(pP.p); gl.bindTexture(gl.TEXTURE_2D, fN.t); gl.uniform1i(pP.u.uImg, 2); gl.uniform2f(pP.u.uPix, 1 / w, 1 / h); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); plein(); gl.disable(gl.BLEND); }
      if (!dedans) poser(); terre(0); if (dedans) poser();
      if (o.pluie >= 0.1 && oeil[2] < bas[1] + ep) {
        horloge = performance.now() / 1000 % 1000; var tr = Math.cos((V.cap - (o.dir + 90)) * RAD) * borne(o.vent / 45, 0, 1.2);
        gl.useProgram(pR.p); gl.uniform4f(pR.u.uPluie, borne(0.25 + o.pluie / 6, 0, 1), o.temp < 1 ? 1 : 0, tr, W / H); gl.uniform2f(pR.u.uTemps, horloge, 0.25 + 0.75 * jour); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); plein(); gl.disable(gl.BLEND);
      }
    }
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); morte = true; if (api.perdu) api.perdu(); });
    var api = {
      lieu: lieu, temps: temps, demander: demander, lire: function () { return V; }, etat: function () { return { qualite: qualite, lent: lent, sol: zSol }; },
      vue: function (v) { Object.assign(V, v); V.cap = (V.cap % 360 + 360) % 360; if (!V.libre) { V.haut = borne(V.haut, -80, 88); V.champ = borne(V.champ, 1.5, 85); V.alt = borne(V.alt, 1.7, 5000); } demander(true); },
      dessiner: function () { dessiner(true); }, pause: function (v) { pause = v; demander(); }, sol: function (h) { zSol = h; },
      horizon: function () { return teinte ? teinte.hor : [0.6, 0.7, 0.8]; },
      // im : image équirectangulaire (ou null pour revenir au paysage) ; az : cap du milieu de l'image
      photo: function (im, az, tangage, roulis) {
        if (pano) { gl.deleteTexture(pano.t); pano = null; }
        if (im) {
          var t = gl.createTexture(), max = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), niv === 2 ? 8192 : 4096), s = im;
          if (im.naturalWidth > max) { s = document.createElement('canvas'); s.width = max; s.height = max / 2; s.getContext('2d').drawImage(im, 0, 0, max, max / 2); }
          gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, s); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          // l'appareil photo était penché : on redresse l'image (axes de l'appareil, exprimés dans le repère du lieu)
          var a = az * RAD, p = (tangage || 0) * RAD, r = (roulis || 0) * RAD, d = [Math.cos(a), -Math.sin(a), 0], av = [Math.sin(a) * Math.cos(p), Math.cos(a) * Math.cos(p), Math.sin(p)], h = [-Math.sin(a) * Math.sin(p), -Math.cos(a) * Math.sin(p), Math.cos(p)];
          var d2 = d.map(function (v, i) { return v * Math.cos(r) - h[i] * Math.sin(r); }), h2 = d.map(function (v, i) { return v * Math.sin(r) + h[i] * Math.cos(r); });
          pano = { t: t, pose: [d2[0], av[0], h2[0], d2[1], av[1], h2[1], d2[2], av[2], h2[2]] };
        }
        demander();
      },
      // éclat (magnitude) du plus faible astre visible : crépuscule et clair de lune effacent les étoiles
      limite: function () {
        if (!M) return -9; var h = M.s.haut / RAD, T = [[-90, 6.2], [-18, 6.2], [-12, 5], [-9, 3.6], [-6, 1.2], [-3, -2], [0, -4.5], [90, -9]], i = 0; while (h > T[i + 1][0]) i++;
        return T[i][1] + (T[i + 1][1] - T[i][1]) * (h - T[i][0]) / (T[i + 1][0] - T[i][0]) - 2.2 * Math.pow(M.l.eclat, 1.5) * doux(-0.05, 0.4, M.l.haut) * doux(-6, -12, h);
      },
      // image satellite préparée par js/satellite.js, ou null
      satellite: function (s) {
        if (!s) { sat = null; demander(); return; }
        bruit().then(function () { if (morte || !seuil) return; var n = s.n * s.n, d = new Float32Array(n * 4);
          for (var i = 0; i < n; i++) { var b = s.c[i * 3], m = s.c[i * 3 + 1], h = s.c[i * 3 + 2]; d[i * 4] = b < 0.03 ? 1.3 : seuil(Math.min(1, 0.02 + b * 1.02)) - 0.2 * doux(0.9, 1, b); d[i * 4 + 1] = m < 0.04 ? 1.2 : seuil(m) - 0.05 - 0.15 * doux(0.85, 1, m); d[i * 4 + 2] = h < 0.04 ? 1.2 : seuil(h) - 0.12; d[i * 4 + 3] = 1; }
          tSat = image2(6, tSat, s.n, s.n, d); sat = s; demander(); });
      },
      neige: function (ligne) { if (neige !== ligne) { neige = ligne; demander(); } },
      niveau: niv,
      // où tombe une direction (cap, hauteur en degrés) à l'écran : [x, y] en pixels, ou null si c'est derrière nous
      ecran: function (cap, haut) { var b = base(), d = vers(cap * RAD, haut * RAD), p = function (a) { return a[0] * d[0] + a[1] * d[1] + a[2] * d[2]; }, z = p(b.f), w = canvas.clientWidth, h = canvas.clientHeight, ty = Math.tan(V.champ * RAD / 2), tx = ty * w / h; if (tx > ty * 1.9 && !V.libre) { tx = ty * 1.9; ty = tx * h / w; } return z < 0.05 ? null : [(p(b.r) / z / tx + 1) / 2 * w, (1 - p(b.u) / z / ty) / 2 * h]; },
      fermer: function () { morte = true; cancelAnimationFrame(file); clearTimeout(tFin); var x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
    };
    return api;
  }
  window.SMCiel3D = { creer: creer };
})();
