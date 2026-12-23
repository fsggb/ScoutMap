#!/usr/bin/env python3
"""Montage d'un tutoriel à partir du tournage de film.js.

    python3 docs/tutoriel/montage.py <dossier> <scenario.json> <sortie.mp4> <affiche.png>

Le journal date chaque action à la milliseconde. Pour chaque étape, on garde les gestes, on coupe l'attente entre un clic
et l'instant où tout est chargé (on passe directement à l'image complète, en fondu court), puis on fige la dernière image
le temps de finir la phrase. La souris est dessinée ici, à partir des positions notées. Voix : <dossier>/voix/narration-<étape>.wav.
"""
import bisect, json, os, subprocess, sys, wave
from PIL import Image, ImageDraw, ImageFont

D, SCEN, SORTIE, AFFICHE = sys.argv[1:5]
L, H, IPS, E = 1920, 1080, 30, 1.5
J = json.load(open(f'{D}/journal.json')); S = json.load(open(SCEN))
IMG = sorted(J['images']); TI = [i[0] for i in IMG]
par = {}
for j in J['journal']:
    par.setdefault(j['etape'], []).append(j)
RAC = os.path.join(os.path.dirname(__file__), '../..')
def police(t, gras=True):
    for p in (['/usr/share/fonts/opentype/inter/Inter-Bold.otf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'] if gras else ['/usr/share/fonts/opentype/inter/Inter-Medium.otf', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf']):
        if os.path.exists(p): return ImageFont.truetype(p, t)
    return ImageFont.load_default(t)
cache = {}
def image(n):
    if n not in cache:
        if len(cache) > 6: cache.pop(next(iter(cache)))
        im = Image.open(f'{D}/{n}').convert('RGB'); cache[n] = im if im.size == (L, H) else im.resize((L, H), Image.LANCZOS)
    return cache[n]
def a(t):
    """image du tournage à l'instant t (ms)"""
    return IMG[max(0, bisect.bisect_right(TI, t) - 1)][1]

# souris : flèche blanche cernée de bleu nuit, nette (dessinée 4 fois plus grande puis réduite)
def fleche():
    k = 4; p = [(0, 0), (0, 34), (8, 27), (14, 40), (20, 37), (14, 25), (25, 25)]; im = Image.new('RGBA', (34 * k, 48 * k)); d = ImageDraw.Draw(im); q = [((x + 3) * k, (y + 3) * k) for x, y in p]
    d.polygon(q, fill=(255, 255, 255, 255)); d.line(q + [q[0], q[1]], fill=(0, 0, 92, 255), width=3 * k, joint='curve'); return im.resize((34 * 5 // 4, 48 * 5 // 4), Image.LANCZOS)
SOURIS = fleche()
def anneau(im, x, y, k):
    r = 14 + 40 * k; c = Image.new('RGBA', (120, 120)); ImageDraw.Draw(c).ellipse([60 - r, 60 - r, 60 + r, 60 + r], outline=(200, 160, 40, int(255 * (1 - k))), width=7); im.paste(c, (int(x) - 60, int(y) - 60), c)

F_ST = police(38, False)
def lignes(t, f, l):
    r = ['']
    for m in t.split(' '):
        e = (r[-1] + ' ' + m).strip()
        if f.getlength(e) > l: r.append(m)
        else: r[-1] = e
    return r
def sous_titre(t):
    """bandeau de sous-titres (deux lignes au plus, sinon découpé en plusieurs)"""
    li = lignes(t, F_ST, 1380); h = 52 * len(li) + 30; w = int(max(F_ST.getlength(x) for x in li)) + 64
    im = Image.new('RGBA', (w, h)); d = ImageDraw.Draw(im); d.rounded_rectangle([0, 0, w - 1, h - 1], 20, fill=(0, 0, 60, 222))
    for i, x in enumerate(li): d.text((w / 2, 15 + 52 * i + 24), x, font=F_ST, fill='white', anchor='mm')
    return im
def decoupe(t):
    """phrases d'au plus deux lignes"""
    import re
    r = []
    for p in re.split(r'(?<=[.!?])\s+', t):
        if r and len(lignes(r[-1] + ' ' + p, F_ST, 1380)) < 2: r[-1] += ' ' + p
        else: r.append(p)
    return r
def carton(ti, so):
    im = Image.new('RGB', (L, H), (0, 0, 92)); d = ImageDraw.Draw(im); lo = Image.open(os.path.join(RAC, 'assets/fsggb.png')).convert('RGBA'); lo.thumbnail((230, 230), Image.LANCZOS)
    im.paste(lo, ((L - lo.width) // 2, 120), lo); ap = Image.open(os.path.join(RAC, 'assets/scoutmap-logo-blanc.png')).convert('RGBA'); ap = ap.resize((620, round(620 * ap.height / ap.width)), Image.LANCZOS); im.paste(ap, ((L - 620) // 2, 370), ap); d.text((L / 2, 660), ti, font=police(92), fill='white', anchor='mm')
    for i, x in enumerate(lignes(so, police(44, False), 1300)): d.text((L / 2, 765 + 62 * i), x, font=police(44, False), fill=(240, 214, 140), anchor='mm')
    return im

def duree(w):
    with wave.open(w) as f: return f.getnframes() / f.getframerate()

pcm = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{L}x{H}', '-r', str(IPS), '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p', f'{D}/muet.mp4'], stdin=subprocess.PIPE)
SOUS_TITRES = os.environ.get('SOUS_TITRES') == '1'   # non par défaut : YouTube les ajoute tout seul
total = 0; voix = []; derniere = None; chap = []; srt = []
def ecrire(im):
    global total, derniere
    pcm.stdin.write(im if isinstance(im, bytes) else im.tobytes()); total += 1; derniere = im

def plan(e):
    """liste (image, souris, anneau) de l'étape, sans les attentes ; et l'instant, dans ce plan, de chaque clic"""
    ev = par.get(e['cle'], []); r = []; deb = ev[0]; t = deb['t']; pos = deb['souris']; pas = 1000 / IPS; i = 1; clic = None
    while i < len(ev):
        j = ev[i]; q = j['quoi']
        if q == 'va':
            de, vers, n = j['de'], j['a'], max(1, round(j['ms'] / pas)); reel = next((x['t'] for x in ev[i:] if x['quoi'] == 'la'), j['t'] + j['ms']) - j['t']
            for k in range(1, n + 1):
                u = k / n; s = u * u * (3 - 2 * u); r.append((a(j['t'] + reel * u), (de[0] + (vers[0] - de[0]) * s, de[1] + (vers[1] - de[1]) * s), None))
            pos = vers
        elif q == 'clic':
            im = r[-1][0] if r else a(j['t']); fin = next((x['t'] for x in ev[i:] if x['quoi'] == 'pret'), j['t'] + 400)
            for k in range(12): r.append((a(j['t'] + 40) if k > 6 else im, pos, k / 12))
            r.append((('fondu', r[-1][0], a(fin)), pos, None)); r += [(a(fin), pos, None)] * 14
        elif q == 'tape':
            p = next(x for x in ev[i:] if x['quoi'] == 'pret'); fin = p['t']; frappe = max(j['t'] + 200, fin - p['ms'] - 450); n = max(9, min(46, round((frappe - j['t']) / pas)))
            r += [(a(j['t'] + (frappe - j['t']) * k / n), pos, None) for k in range(n)]; r += [(a(fin), pos, None)] * (10 if n > 20 else 3)
        elif q == 'lache':
            fin = next((x['t'] for x in ev[i:] if x['quoi'] == 'pret'), j['t'] + 300); r.append((('fondu', a(j['t']), a(fin)), pos, None)); r += [(a(fin), pos, None)] * 10
        elif q == 'suite':
            cu = j.get('curseur'); p0, p1 = e.get('plage', [435, 1095])   # minutes de la journée au début et à la fin
            for k in range(j['n']):
                p = (cu['x'] + 13 + (cu['width'] - 26) * (p0 + (p1 - p0) * k / (j['n'] - 1)) / 1435, cu['y'] + cu['height'] / 2) if cu else pos
                r += [(f"{j['prefixe']}{k:04d}.jpg", p, None)] * (IPS // j['ips'])
            pos = p
        i += 1
    if not r: r.append((a(ev[-1]['t']), pos, None))
    if not any(x['quoi'] == 'suite' for x in ev): r.append((a(ev[-1]['t']), pos, None))
    return r

for e in S:
    w = f"{D}/voix/narration-{e['cle']}.wav"; dv = duree(w); nv = round(dv * IPS); ent = 5; att = 8 if not e.get('carton') else 14   # silence avant et après la phrase
    chap.append((total / IPS, e['cle'])); voix.append((total / IPS + ent / IPS, w))
    morceaux = decoupe(e['dire']); lt = sum(map(len, morceaux)); st = []; u = 0
    for m in morceaux: st.append((ent + nv * u / lt, ent + nv * (u + len(m)) / lt, None if e.get('carton') or not SOUS_TITRES else sous_titre(m), m)); u += len(m)
    for x in st: srt.append((total / IPS + x[0] / IPS, total / IPS + x[1] / IPS, x[3]))
    avant = derniere
    if e.get('carton'): fr = [(carton(*e['carton']), None, None)]; delai = 0
    elif e.get('film'):
        os.makedirs(f'{D}/survol', exist_ok=True); subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f"{D}/{e['film']}", '-vf', f'scale={L}:{H}:force_original_aspect_ratio=decrease,pad={L}:{H}:(ow-iw)/2:(oh-ih)/2:color=#00005c,fps={IPS}', '-q:v', '2', f'{D}/survol/%04d.jpg'], check=True)
        fr = [(f'survol/{x}', None, None) for x in sorted(os.listdir(f'{D}/survol'))]; delai = 0
    else: fr = plan(e); delai = round(ent + nv * e.get('avant', 0))
    haut = e.get('haut') or any(x[1] and x[1][1] > 610 for x in fr)   # la souris passe en bas : sous-titres en haut, pour toute l'étape
    n = max(ent + nv + att, delai + len(fr) + 6)
    for k in range(n):
        im, so, an = fr[min(max(0, k - delai), len(fr) - 1)]; qui = [i for i, x in enumerate(st) if x[2] and x[0] <= k < x[1] + (att if x[1] >= ent + nv - 1 else 0)]
        cle = (id(im) if not isinstance(im, (str, tuple)) else im, so, an, tuple(qui))
        if k > 8 and cle == vu: ecrire(b); continue   # image identique à la précédente
        vu = cle
        if isinstance(im, tuple): b = Image.blend(image(im[1]), image(im[2]), .5)
        elif isinstance(im, str): b = image(im).copy()
        else: b = im.copy()
        if so:
            x, y = so[0] * E, so[1] * E
            if an is not None: anneau(b, x, y, an)
            b.paste(SOURIS, (int(x) - 4, int(y) - 4), SOURIS)
        for d0, d1, si, _ in st:
            if si and d0 <= k < d1 + (att if d1 >= ent + nv - 1 else 0): b.paste(si, ((L - si.width) // 2, 92 if haut else H - 40 - si.height), si)
        if avant is not None and k < 8 and (e.get('carton') or e.get('film') or e.get('fondu')): b = Image.blend(avant, b, (k + 1) / 9)
        ecrire(b)
    print(f"{chap[-1][0]:7.2f} s  {e['cle']:<11} {n / IPS:5.1f} s", flush=True)
pcm.stdin.close(); pcm.wait()
ent = []; fil = ''
for i, (t, w) in enumerate(voix): ent += ['-i', w]; fil += f'[{i + 1}:a]aresample=48000,adelay={int(t * 1000)}:all=1[a{i}];'
fil += ''.join(f'[a{i}]' for i in range(len(voix))) + f'amix=inputs={len(voix)}:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11,apad[a]'
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f'{D}/muet.mp4', *ent, '-filter_complex', fil, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-t', str(total / IPS), '-movflags', '+faststart', SORTIE], check=True)
h = lambda t: f'{int(t // 3600):02d}:{int(t // 60) % 60:02d}:{int(t) % 60:02d},{int(t * 1000) % 1000:03d}'
if SOUS_TITRES: open(os.path.splitext(SORTIE)[0] + '.srt', 'w').write('\n'.join(f'{i + 1}\n{h(x)} --> {h(y)}\n{m}\n' for i, (x, y, m) in enumerate(srt)))
json.dump(chap, open(f'{D}/chapitres.json', 'w')); subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', '1', '-i', SORTIE, '-frames:v', '1', '-vf', 'scale=1280:-1', AFFICHE], check=True)
print('durée', round(total / IPS, 1), 's')
