'use strict';
/* L'air au-dessus de la carte en relief, en volume.
   1. Les nuages vus d'en haut : une couche de la carte (MapLibre), faite de nappes empilées entre la base et le sommet de chaque nuage. Leur place,
      leur étendue et leur altitude viennent du satellite (js/satellite.js) ; seuls les détails plus fins que l'image sont une illustration.
      Quand on s'approche du sol, ils s'effacent : la carte reste lisible et c'est le ciel de js/ciel3d.js qui les montre.
   2. La pluie et la neige : des gouttes placées en mètres entre le sol et la base des nuages, vues par la caméra de la carte. De loin, il n'y en a plus.
   SMAir.nuages(gl) → { temps(t), monde(im), region(im), oter() } ; SMAir.pluie(toile, lire) → { arreter() } */
(function () {
  var RAD = Math.PI / 180, TOUR = 40075016.686, R = 6378137;
  function doux(a, b, x) { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }

  // ---------- 1. Nuages ----------
  // image : r = altitude du sommet / 13 km, g = couverture, b = pluie, a = épaisseur (0 : voile mince, 1 : du sommet presque jusqu'au sol)
  var V = 'uniform vec4 uB;uniform sampler2D uImg;uniform float uN,uPluie;uniform vec2 uGrille,uDec;out vec2 u;out float k,vis;out vec2 m;\n' +
    'void main(){float w=uGrille.x+1.;int c=gl_VertexID%6,q=gl_VertexID/6;vec2 g=vec2(float(q%int(uGrille.x)),float(q/int(uGrille.x)))+vec2(c==1||c==2||c==4?1.:0.,c==2||c==4||c==5?1.:0.);u=g/uGrille;m=mix(uB.xy,uB.zw,u);\n' +
    'vec4 a=texture(uImg,u);float so=a.r*13000.,ba=mix(max(500.,so-1300.),min(1300.,so*.7),a.a);k=uN>1.?float(gl_InstanceID)/(uN-1.):1.;float z=uPluie>1.5?0.:uPluie>.5?mix(0.,ba,k):mix(ba,so,k);if(uPluie>1.5)m+=uDec*(ba+so)*.5;gl_Position=projectTileFor3D(m,z);vis=1.;\n#ifdef GLOBE\nvis=dot(vec4(projectToSphere(m,m),1.),u_projection_clipping_plane);\n#endif\n}';
  var F = '#version 300 es\nprecision highp float;in vec2 u;in float k,vis;in vec2 m;out vec4 o;uniform sampler2D uImg;uniform vec3 uSol;uniform vec4 uTrou;uniform float uN,uPluie,uFond,uGrain,uFlou;\n' +
    'float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}float br(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}\n' +
    'void main(){vec4 a=texture(uImg,u);vec2 bo=min(u,1.-u);float bord=uTrou.z>uTrou.x?1.-smoothstep(0.,.2,min(min(m.x-uTrou.x,uTrou.z-m.x),min(m.y-uTrou.y,uTrou.w-m.y))/(uTrou.z-uTrou.x)):uFlou<-.5?1.:smoothstep(0.,.2,min(bo.x,bo.y));\n' +
    'vec2 p=m*2400.;float n=br(p)*.5+br(p*2.7+9.)*.3+br(p*7.1+3.)*.2;if(uGrain>.5)n=n*.75+.25*(br(p*19.)*.6+br(p*47.)*.4);\n' +
    'float lat=atan(sinh(3.14159265*(1.-2.*m.y))),lo=(m.x*2.-1.)*3.14159265;vec3 N=vec3(cos(lat)*cos(lo),cos(lat)*sin(lo),sin(lat));if(vis<0.)discard;float hs=dot(N,uSol),j=smoothstep(-.12,.16,hs);\n' +
    'vec3 lum=mix(vec3(.36,.41,.54),mix(vec3(1.,.88,.77),vec3(1.),smoothstep(.02,.3,hs)),j);\n' +
    'if(uPluie>1.5){float al=smoothstep(.2,.8,a.g)*.34*smoothstep(.05,.4,hs)*bord*uFond;o=vec4(vec3(.03,.06,.14)*al,al);return;}\nif(uPluie>.5){float q=smoothstep(.02,.35,a.b)*(.75+.5*br(vec2(p.x*9.,p.y*9.)))*bord*uFond;float al=q*.2;o=vec4(vec3(.42,.5,.62)*lum*al,al);return;}\n' +
    'float amp=uFlou>.5?.95:.26*(1.-.75*smoothstep(.6,.95,a.g)),c=clamp(a.g+(n-.5)*amp*(1.-pow(abs(2.*a.g-1.),3.)),0.,1.);c=smoothstep(.18,.72,c-.42*k*k*(1.-.6*a.g)*(uN>1.?1.:0.));if(c<.004)discard;\n' +
    // le côté du nuage tourné vers le soleil est clair, l'autre est à l'ombre ; le dessous est plus gris que le dessus
    'vec3 E=vec3(-sin(lo),cos(lo),0.),O=cross(N,E);vec2 s=vec2(dot(uSol,E),-dot(uSol,O));s/=max(length(s),.001);vec2 d=1.6/vec2(textureSize(uImg,0));float pe=(texture(uImg,u+s*d).r-texture(uImg,u-s*d).r)*2.4+(texture(uImg,u+s*d).g-texture(uImg,u-s*d).g)*.22+(br(p*2.7+9.+s*.35)-br(p*2.7+9.))*.16;\n' +
    'float cl=(.70+.27*k)*(.80+.20*smoothstep(.45,1.,a.g))*(1.-clamp(pe,-.1,.26)*j)*(1.-.22*smoothstep(.05,.6,a.b)*(1.-k));float A=c*mix(.62,.97,max(a.a,smoothstep(.55,1.,a.g)))*bord*uFond,al=1.-pow(1.-min(A,.985),1.8/uN);o=vec4(lum*cl*al,al);}';
  function nuages(gl) {
    var niv = SMPuissance.niveau(), G = [64, 88, 120][niv], NMAX = [5, 9, 16][niv], c, progs = {}, vao, im = { monde: null, region: null }, sol = [1, 0, 0], quand = Date.now(), mort = false, allege = 1, dernier = 0, ecart = 0;   // allege : part des nappes gardée quand l'appareil peine
    function texture(x, i) {
      if (x.tex) c.deleteTexture(x.tex); x.tex = c.createTexture(); c.activeTexture(c.TEXTURE0); c.bindTexture(c.TEXTURE_2D, x.tex);
      c.pixelStorei(c.UNPACK_FLIP_Y_WEBGL, false); c.pixelStorei(c.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); c.pixelStorei(c.UNPACK_ALIGNMENT, 4); c.texImage2D(c.TEXTURE_2D, 0, c.RGBA8, i.n, i.n, 0, c.RGBA, c.UNSIGNED_BYTE, i.d);
      c.texParameteri(c.TEXTURE_2D, c.TEXTURE_MIN_FILTER, c.LINEAR); c.texParameteri(c.TEXTURE_2D, c.TEXTURE_MAG_FILTER, c.LINEAR); c.texParameteri(c.TEXTURE_2D, c.TEXTURE_WRAP_S, c.CLAMP_TO_EDGE); c.texParameteri(c.TEXTURE_2D, c.TEXTURE_WRAP_T, c.CLAMP_TO_EDGE); x.neuf = false;
    }
    function prog(sd) {
      var p = progs[sd.variantName]; if (p) return p; p = c.createProgram();
      [[c.VERTEX_SHADER, '#version 300 es\n' + sd.vertexShaderPrelude + '\n' + sd.define + '\n' + V], [c.FRAGMENT_SHADER, F]].forEach(function (x) { var s = c.createShader(x[0]); c.shaderSource(s, x[1]); c.compileShader(s); if (!c.getShaderParameter(s, c.COMPILE_STATUS) && !c.isContextLost()) throw new Error(c.getShaderInfoLog(s)); c.attachShader(p, s); });
      c.linkProgram(p); var u = {}; for (var i = 0, n = c.getProgramParameter(p, c.ACTIVE_UNIFORMS); i < n; i++) { var x = c.getActiveUniform(p, i).name; u[x] = c.getUniformLocation(p, x); } return (progs[sd.variantName] = { p: p, u: u });
    }
    function metres(M) { var x = Float32Array.from(M), k = 1 / (TOUR * Math.cos(gl.getCenter().lat * RAD)); for (var i = 8; i < 12; i++) x[i] *= k; return x; }   // à plat, MapLibre compte les hauteurs en largeurs du monde
    var couche = {
      id: 'nuages', type: 'custom', renderingMode: '3d',
      onAdd: function (m, g) { c = g; vao = c.createVertexArray(); },
      onRemove: function () { mort = true; if (!c) return; Object.keys(progs).forEach(function (k) { c.deleteProgram(progs[k].p); }); [im.monde, im.region].forEach(function (x) { if (x && x.tex) c.deleteTexture(x.tex); }); c.deleteVertexArray(vao); },
      render: function (g, a) {
        var z = gl.getZoom(), fond = 1 - doux(8.6, 10.8, z); if (fond <= 0 || !im.monde && !im.region) return; var p, sd = a.shaderData, D = a.defaultProjectionData, globe = /globe/i.test(sd.variantName);
        try { p = prog(sd); } catch (e) { console.error(e); im.monde = im.region = null; return; }
        var u = p.u; c.useProgram(p.p); c.bindVertexArray(vao);
        c.uniformMatrix4fv(u.u_projection_matrix, false, globe ? D.mainMatrix : metres(D.mainMatrix)); if (u.u_projection_fallback_matrix) c.uniformMatrix4fv(u.u_projection_fallback_matrix, false, metres(D.fallbackMatrix));
        if (u.u_projection_tile_mercator_coords) c.uniform4fv(u.u_projection_tile_mercator_coords, D.tileMercatorCoords); if (u.u_projection_clipping_plane) c.uniform4fv(u.u_projection_clipping_plane, D.clippingPlane); if (u.u_projection_transition) c.uniform1f(u.u_projection_transition, D.projectionTransition);
        c.enable(c.BLEND); c.blendFunc(c.ONE, c.ONE_MINUS_SRC_ALPHA); c.depthMask(false); c.disable(c.CULL_FACE); c.disable(c.STENCIL_TEST); c.uniform1i(u.uImg, 0); c.uniform3fv(u.uSol, sol); c.uniform1f(u.uFond, fond); c.uniform1f(u.uGrain, niv ? 1 : 0); c.activeTexture(c.TEXTURE0);
        var ep = 9000 * 512 * Math.pow(2, z) / (TOUR * Math.cos(gl.getCenter().lat * RAD)), bas = z > 6.5, N = Math.max(3, Math.min(NMAX, Math.round(ep / 2.5))), r = im.region;   // autant de nappes que l'épaisseur compte de points à l'écran
        // l'ombre tombe à l'opposé du soleil, d'autant plus loin que le nuage est haut
        var ce = gl.getCenter(), so = SMLumiere.soleil(quand, ce.lat, ce.lng), lo = Math.min(4, 1 / Math.tan(Math.max(0.12, so.haut))) / (TOUR * Math.cos(ce.lat * RAD)); c.uniform2f(u.uDec, -Math.sin(so.cap) * lo, Math.cos(so.cap) * lo);
        var ici = performance.now(), dt = ici - dernier; dernier = ici; if (gl.isMoving() && dt < 600) { ecart = ecart ? ecart * 0.85 + dt * 0.15 : dt; if (ecart > 50 && allege > 0.2) { allege *= 0.6; ecart = 0; } } N = Math.max(2, Math.round(N * allege));
        [im.monde, r].forEach(function (x, i) {
          if (!x || !i && z > 8.5) return; if (x.neuf || !x.tex) texture(x, x); else c.bindTexture(c.TEXTURE_2D, x.tex);
          var T = !i && r ? r.b : [0, 0, 0, 0], gx = i ? G : Math.round(G * 1.5), n = i ? N : Math.min(3, N); c.uniform4fv(u.uB, x.b); c.uniform4fv(u.uTrou, T); c.uniform2f(u.uGrille, gx, gx); c.uniform1f(u.uFlou, i ? (x.flou ? 1 : 0) : -1);
          c.disable(c.DEPTH_TEST); if (i) { c.uniform1f(u.uPluie, 2); c.uniform1f(u.uN, 1); c.drawArraysInstanced(c.TRIANGLES, 0, gx * gx * 6, 1); } if (bas) c.enable(c.DEPTH_TEST);   // de loin, la courbure du globe suffit à cacher l'autre côté
          if (x.pluie) { c.uniform1f(u.uPluie, 1); c.uniform1f(u.uN, 3); c.drawArraysInstanced(c.TRIANGLES, 0, gx * gx * 6, 3); }
          c.uniform1f(u.uPluie, 0); c.uniform1f(u.uN, n); c.drawArraysInstanced(c.TRIANGLES, 0, gx * gx * 6, n);
        });
        c.bindVertexArray(null); c.depthMask(true); c.enable(c.DEPTH_TEST);
      }
    };
    gl.addLayer(couche);
    function mettre(nom, x) { if (mort) return; var a = im[nom]; if (a && a.tex && c) c.deleteTexture(a.tex); im[nom] = x && Object.assign({ neuf: true }, x, { tex: null }); gl.triggerRepaint(); }
    return {
      monde: function (x) { mettre('monde', x); }, region: function (x) { mettre('region', x); },
      temps: function (t) { if (quand === t && c) return; quand = t; var s = SMLumiere.soleil(t, 0, 0); sol = [Math.sin(s.haut), Math.cos(s.haut) * Math.sin(s.cap), Math.cos(s.haut) * Math.cos(s.cap)]; gl.triggerRepaint(); },
      oter: function () { try { if (!mort && gl.getLayer('nuages')) gl.removeLayer('nuages'); } catch (e) { /* carte déjà fermée */ } mort = true; }
    };
  }

  // ---------- 2. Pluie et neige ----------
  // lire() → { gl, o (météo : pluie en mm/h, temp, vent, dir, base), sol, jour } ou null pour arrêter
  function pluie(toile, lire) {
    var n = [2400, 4200, 7000][SMPuissance.niveau()], g = toile.getContext('2d'), P = new Float32Array(n * 4), i, file = 0, tp = performance.now(), chute = 0, vx = 0, vy = 0, S0 = 0, sols = null, ts = 0, fini = false;
    var fige = matchMedia('(prefers-reduced-motion:reduce)').matches;   // animations coupées sur l'appareil : la pluie reste visible, sans tomber
    for (i = 0; i < n * 4; i++) P[i] = Math.random();
    function reste(a, m) { a %= m; return a < 0 ? a + m : a; }
    function image(t) {
      if (fini) return; var q = lire(); if (!q) { arreter(); return; } file = requestAnimationFrame(image); var dt = fige ? 0 : Math.min(0.05, Math.max(0, t - tp) / 1000); tp = t;
      var gl = q.gl, o = q.o, tr = gl.transform, w = toile.clientWidth, h = toile.clientHeight, z = gl.getZoom(), fondu = doux(9.6, 11.2, z); if (!w) return;
      if (toile.width !== w || toile.height !== h) { toile.width = w; toile.height = h; } g.clearRect(0, 0, w, h); if (fondu <= 0) return;
      var e = gl.getCenter(), D = tr.cameraToCenterDistance, co = Math.cos(e.lat * RAD), mx = TOUR / 360, d = D * TOUR * co / (512 * Math.pow(2, z)), b = gl.getBearing() * RAD, p = gl.getPitch() * RAD;
      var f = [Math.sin(b) * Math.sin(p), Math.cos(b) * Math.sin(p), -Math.cos(p)], r = [Math.cos(b), -Math.sin(b), 0], u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
      var ex = e.lng * mx * co - f[0] * d, ey = e.lat * mx - f[1] * d, ez = (tr.elevation || 0) - f[2] * d,   // l'œil, à partir du lieu regardé (sur le globe, MapLibre ne donne pas sa hauteur)
         S = Math.pow(2, Math.round(Math.log(Math.max(60, Math.min(14000, d * 1.3))) / Math.LN2)), plafond = q.sol + Math.max(500, o.base || 1000), neige = o.temp < 1, v = neige ? Math.max(1.5, S * 0.05) : Math.max(9, S * 0.55);
      if (S !== S0) { S0 = S; ts = 0; } chute += v * dt; var a = (o.dir + 180) * RAD, pv = Math.min(1, o.vent / 45) * (neige ? 1.4 : 0.6); vx += Math.sin(a) * pv * v * dt; vy += Math.cos(a) * pv * v * dt;
      // la boîte de gouttes : autour du lieu regardé ; près du sol, juste devant les yeux
      var av = ez > plafond ? d : Math.min(d * 0.8, S * 0.5), cx = ex + f[0] * av, cy = ey + f[1] * av, cz = ez + f[2] * av, H = Math.min(S, plafond - q.sol), z0 = Math.max(q.sol - S * 0.05, Math.min(plafond - H, cz - H / 2));
      if (t - ts > 500) { ts = t; sols = []; for (var j = 0; j < 7; j++) for (i = 0; i < 7; i++) { var al = SM3D.altitude([(cx + (i / 6 - 0.5) * S) / mx / co, (cy + (j / 6 - 0.5) * S) / mx]); sols.push(al == null ? q.sol : al); } sols.x = cx; sols.y = cy; }
      var nb = Math.round(n * Math.min(1, 0.25 + o.pluie / 5)), L = neige ? 0 : v / 32, pas = [[], [], []], k; g.strokeStyle = g.fillStyle = neige ? '#fff' : q.jour > 0.3 ? '#eef4fb' : '#b4c4dc'; g.lineCap = 'round';
      for (i = 0; i < nb; i++) {
        var x = reste(P[i * 4] * S + vx - cx + S / 2, S) - S / 2, y = reste(P[i * 4 + 1] * S + vy - cy + S / 2, S) - S / 2, zz = z0 + reste(P[i * 4 + 2] * H - chute * (0.8 + 0.4 * P[i * 4 + 3]) - z0, H);
        if (neige) { x += Math.sin(chute / S * 40 + i) * S * 0.006; }
        var gi = Math.max(0, Math.min(6, Math.round(((x + cx - sols.x) / S + 0.5) * 6))), gj = Math.max(0, Math.min(6, Math.round(((y + cy - sols.y) / S + 0.5) * 6))); if (zz < sols[gj * 7 + gi]) continue;   // sous le terrain
        x += cx - ex; y += cy - ey; zz -= ez; var pr = x * f[0] + y * f[1] + zz * f[2]; if (pr < S * 0.012 || pr > S * 1.4) continue;
        var X = w / 2 + (x * r[0] + y * r[1]) / pr * D, Y = h / 2 - (x * u[0] + y * u[1] + zz * u[2]) / pr * D; if (X < -30 || X > w + 30 || Y < -30 || Y > h + 30) continue;
        var ta = pr / S, c = ta < 0.25 ? 0 : ta < 0.6 ? 1 : 2; if (neige) { pas[c].push(X, Y, Math.max(0.8, Math.min(4.5, 0.0022 * S / pr * D))); continue; }
        // le trait suit la chute réelle, penchée par le vent, en perspective
        var x2 = x - Math.sin(a) * pv * L, y2 = y - Math.cos(a) * pv * L, z2 = zz + L, p2 = x2 * f[0] + y2 * f[1] + z2 * f[2]; if (p2 < S * 0.01) continue;
        pas[c].push(X, Y, w / 2 + (x2 * r[0] + y2 * r[1]) / p2 * D, h / 2 - (x2 * u[0] + y2 * u[1] + z2 * u[2]) / p2 * D);
      }
      for (k = 2; k >= 0; k--) { var l = pas[k]; g.globalAlpha = fondu * [0.8, 0.7, 0.5][k] * (neige ? 1.2 : 1); g.lineWidth = [1.8, 1.3, 1][k]; g.beginPath(); if (neige) for (i = 0; i < l.length; i += 3) { g.moveTo(l[i] + l[i + 2], l[i + 1]); g.arc(l[i], l[i + 1], l[i + 2], 0, 6.3); } else for (i = 0; i < l.length; i += 4) { g.moveTo(l[i], l[i + 1]); g.lineTo(l[i + 2], l[i + 3]); } if (neige) { g.lineWidth = 1; g.strokeStyle = 'rgba(70,90,130,.45)'; g.stroke(); g.fill(); } else { var ep = g.lineWidth, co2 = g.strokeStyle; g.lineWidth = ep + 1.3; g.strokeStyle = 'rgba(52,84,136,.75)'; g.stroke(); g.lineWidth = ep; g.strokeStyle = co2; g.stroke(); /* un liseré : visible sur une carte claire comme sur un ciel sombre */ } }
    }
    function arreter() { fini = true; cancelAnimationFrame(file); g.clearRect(0, 0, toile.width, toile.height); }
    file = requestAnimationFrame(image); return { arreter: arreter };
  }
  window.SMAir = { nuages: nuages, pluie: pluie };
})();
