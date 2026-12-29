#!/usr/bin/env python3
"""Couverture mobile : des cartes de l'Arcep (open data) à des images légères pour ScoutMap.

usage : couverture.py DOSSIER [--si-nouveau URL_DE_VERSION.JSON] [--travail DOSSIER_TEMPORAIRE]

Lancé chaque semaine par .github/workflows/couverture.yml. Il fabrique :
  {z}/{x}/{y}.png  images de 512 points, zooms 5 à 11. Gris = un octet par carré : deux bits par opérateur, dans l'ordre
                   Orange, SFR, Bouygues, Free (0 : rien, 1 : limitée, 2 : bonne, 3 : très bonne). Transparent = hors de France.
  antennes/{lat}_{lon}.json  par carré d'un degré : [latitude, longitude, opérateurs en 4G, opérateurs en 5G]
  version.json     trimestres des données
Le relief, les forêts et les bâtiments sont déjà dans les simulations des opérateurs, contrôlées par l'Arcep."""
import argparse, csv, json, math, os, re, shutil, subprocess, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor

BASE = 'https://data.arcep.fr/mobile/'
OPS = [('OF', '20801', 'Orange'), ('SFR0', '20810', 'SFR'), ('BOUY', '20820', 'Bouygues Telecom'), ('FREE', '20815', 'Free')]
NIVEAU = {'CL': 1, 'BC': 2, 'TBC': 3}
PAS, X0, Y1, NX, NY = 50, 95000, 7120000, 23000, 21600      # la grille de l'Arcep : des carrés de 50 m en Lambert-93
ZMAX, ZMIN, T = 11, 5, 512
MONDE = 20037508.342789244
CONTOUR = ('https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=ADMINEXPRESS-COG-CARTO.LATEST:region'
           '&OUTPUTFORMAT=application/json&SRSNAME=EPSG:2154')


def lire(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'cartes/1.0'}), timeout=60) as r:
        return r.read()


def liens(url):
    return sorted(set(re.findall(r'href="([^"#?]+)"', lire(url).decode('utf-8', 'replace'))))


def telecharger(url, vers):
    subprocess.run(['curl', '-fsSL', '--retry', '4', '--retry-all-errors', '--max-time', '1500', '-o', vers, url], check=True)


def trimestres(dossier):
    return [m.group(1) for m in (re.match(r'(\d{4}_T[1-4])/', l) for l in liens(BASE + dossier + '/')) if m][::-1]


def choisir():
    """Le dernier fichier de chaque sorte, par opérateur. MTVS : « voix toutes technologies », annoncée par l'Arcep pour mars 2027."""
    sources, voulu = {}, [(o[0], s) for o in OPS for s in ('4G_data', '3G_data', 'MTVS_voix')]
    for t in trimestres('couvertures_theoriques')[:4]:
        page = BASE + 'couvertures_theoriques/' + t + '/Metropole/00_Metropole/'
        try:
            noms = [l.split('/')[-1] for l in liens(page)]
        except OSError:
            continue
        for op, sorte in voulu:
            n = '%s_couv_Metropole_%s_%s.gpkg.7z' % (t, op, sorte)
            if (op, sorte) not in sources and n in noms:
                sources[op, sorte] = (t, page + n)
    manque = [o[0] for o in OPS if (o[0], '4G_data') not in sources]
    if manque:
        sys.exit('Cartes 4G introuvables pour : ' + ', '.join(manque))
    return sources


def remplir(g):
    """Les carrés dont le centre est dans g, sans passer par GDAL (100 fois plus lent ici) : à chaque ligne, un bord traversé fait
    entrer dans la surface ou en sortir. Rend (ligne, colonne, tableau de 0 et de 1), ou None."""
    import numpy as np, shapely
    p, anneau = shapely.get_coordinates(shapely.get_rings(shapely.get_parts(g)), return_index=True)
    x, y = (p[:, 0] - X0) / PAS, (Y1 - p[:, 1]) / PAS
    bord = anneau[1:] == anneau[:-1]
    xa, ya, xb, yb = x[:-1][bord], y[:-1][bord], x[1:][bord], y[1:][bord]
    a, b = np.ceil(np.minimum(ya, yb) - 0.5).astype(int), np.ceil(np.maximum(ya, yb) - 0.5).astype(int)      # lignes dont le centre est traversé
    n = b - a
    k = np.repeat(np.arange(len(n)), n)
    if not len(k):
        return None
    ligne = a[k] + np.arange(len(k)) - np.repeat(np.cumsum(n) - n, n)
    col = np.ceil(xa[k] + (ligne + 0.5 - ya[k]) * (xb[k] - xa[k]) / (yb[k] - ya[k]) - 0.5).astype(int)
    l0, c0, h, w = ligne.min(), col.min(), np.ptp(ligne) + 1, np.ptp(col) + 1
    if l0 < 0 or c0 < 0 or l0 + h > NY or c0 + w > NX:
        sys.exit('Une carte sort du cadre prévu')
    t = np.bincount((ligne - l0) * w + col - c0, minlength=h * w).reshape(h, w)
    return l0, c0, (np.cumsum(t, axis=1) & 1).astype(np.uint8)


def dessiner(op, sorte, url, travail):
    """Une carte de l'Arcep -> un tableau d'octets, un par carré de 50 m : le niveau, de 0 à 3."""
    import numpy as np, pyogrio, shapely
    coin = os.path.join(travail, op + '_' + sorte)
    shutil.rmtree(coin, ignore_errors=True)
    os.makedirs(coin)
    archive = coin + '.7z'
    if not os.path.exists(archive):
        telecharger(url, archive)
    subprocess.run(['7z', 'x', '-y', '-bso0', '-bsp0', '-o' + coin, archive], check=True) if shutil.which('7z') else extraire(archive, coin)
    fichier = next(os.path.join(d, f) for d, _, fs in os.walk(coin) for f in fs if f.endswith('.gpkg'))
    grille = np.zeros((NY, NX), np.uint8)
    n = pyogrio.read_info(fichier)['features']
    for debut in range(0, n, 24):
        _, _, geo, champs = pyogrio.raw.read(fichier, columns=['niveau'], skip_features=debut, max_features=24)
        for g, niveau in zip(shapely.from_wkb(geo), champs[0]):
            if g is None or g.is_empty:
                continue
            m = remplir(g)
            if m:      # la 3G n'a pas de niveau : on la compte comme une couverture limitée
                bloc = grille[m[0]:m[0] + m[2].shape[0], m[1]:m[1] + m[2].shape[1]]
                np.maximum(bloc, m[2] * NIVEAU.get(niveau, 1), out=bloc)
    shutil.rmtree(coin)
    return grille


def extraire(archive, coin):      # sans 7z sur la machine
    import py7zr
    with py7zr.SevenZipFile(archive) as z:
        z.extractall(coin)


def france():
    import numpy as np, shapely
    m = np.zeros((NY, NX), np.uint8)
    for f in json.loads(lire(CONTOUR))['features']:
        g = shapely.from_geojson(json.dumps(f['geometry']))
        if g.bounds[0] < X0 or g.bounds[1] < Y1 - NY * PAS:      # outre-mer
            continue
        l, c, t = remplir(g)
        m[l:l + t.shape[0], c:c + t.shape[1]] |= t
    if not 1.9e8 < int(m.sum()) < 2.5e8:      # environ 550 000 km²
        sys.exit('Contour de la France inattendu : %d carrés' % m.sum())
    return m


def ecrire(sortie, z, x, y, code, dedans):
    import numpy as np
    from PIL import Image
    if not dedans.any():
        return 0
    d = os.path.join(sortie, str(z), str(x))
    os.makedirs(d, exist_ok=True)
    f = os.path.join(d, '%d.png' % y)
    Image.fromarray(np.dstack([code * dedans, dedans * 255]), 'LA').save(f, optimize=True)
    return os.path.getsize(f)


def tuiles(code, dedans, sortie):
    import numpy as np
    from rasterio.transform import from_origin
    from rasterio.warp import Resampling, reproject
    def colonne(lon): return int((lon + 180) / 360 * 2 ** ZMAX)
    def ligne(lat): return int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2 ** ZMAX)
    def pair(a, b): p = 2 ** (ZMAX - ZMIN); return a // p * p, (b // p + 1) * p      # bords communs à tous les zooms
    (xa, xb), (ya, yb) = pair(colonne(-5.2), colonne(9.6)), pair(ligne(51.1), ligne(41.3))
    cote = 2 * MONDE / 2 ** ZMAX
    vue = [np.zeros(((yb - ya) * T, (xb - xa) * T), np.uint8) for _ in range(2)]
    for source, cible in zip((code, dedans), vue):
        reproject(source, cible, src_transform=from_origin(X0, Y1, PAS, PAS), src_crs='EPSG:2154',
                  dst_transform=from_origin(-MONDE + xa * cote, MONDE - ya * cote, cote / T, cote / T), dst_crs='EPSG:3857',
                  resampling=Resampling.nearest, num_threads=os.cpu_count())
    nombre = poids = 0
    for z in range(ZMAX, ZMIN - 1, -1):
        c, d = vue
        taches = [(sortie, z, xa + i, ya + j, c[j * T:j * T + T, i * T:i * T + T], d[j * T:j * T + T, i * T:i * T + T])
                  for j in range(yb - ya) for i in range(xb - xa)]
        with ThreadPoolExecutor(os.cpu_count()) as ex:
            tailles = [t for t in ex.map(lambda a: ecrire(*a), taches) if t]
        nombre += len(tailles)
        poids += sum(tailles)
        vue, xa, xb, ya, yb = [c[::2, ::2], d[::2, ::2]], xa // 2, xb // 2, ya // 2, yb // 2
    return nombre, poids


def antennes(sortie, travail):
    for t in trimestres('sites')[:3]:
        page = BASE + 'sites/' + t + '/'
        nom = t + '_sites_Metropole.csv'
        if nom in [l.split('/')[-1] for l in liens(page)]:
            break
    else:
        sys.exit('Liste des antennes introuvable')
    f = os.path.join(travail, nom)
    if not os.path.exists(f):
        telecharger(page + nom, f)
    rang, lieux = {o[1]: i for i, o in enumerate(OPS)}, {}
    with open(f, encoding='utf-8-sig', newline='') as s:
        for l in csv.DictReader(s, delimiter=';'):
            if l['code_op'] not in rang:
                continue
            k = (round(float(l['latitude'].replace(',', '.')), 4), round(float(l['longitude'].replace(',', '.')), 4))
            v, b = lieux.setdefault(k, [0, 0]), 1 << rang[l['code_op']]
            if l['site_4g'] == '1' or l['site_3g'] == '1':
                v[0] |= b
            if l['site_5g'] == '1':
                v[1] |= b
    if len(lieux) < 20000:
        sys.exit('Liste des antennes trop courte : %d' % len(lieux))
    cases = {}
    for (la, lo), v in sorted(lieux.items()):
        cases.setdefault((math.floor(la), math.floor(lo)), []).append([la, lo] + v)
    os.makedirs(os.path.join(sortie, 'antennes'), exist_ok=True)
    for (la, lo), l in cases.items():
        with open(os.path.join(sortie, 'antennes', '%d_%d.json' % (la, lo)), 'w') as s:
            json.dump(l, s, separators=(',', ':'))
    return t, len(lieux)


def main():
    a = argparse.ArgumentParser()
    a.add_argument('sortie')
    a.add_argument('--si-nouveau', default='')
    a.add_argument('--travail', default='couverture-travail')
    a = a.parse_args()
    sources = choisir()
    sites = trimestres('sites')[0]
    version = {'recette': 1, 'cartes': {op + '_' + s: t for (op, s), (t, _) in sorted(sources.items())}, 'trimestre': min(sources[o[0], '4G_data'][0] for o in OPS), 'sites': sites}
    if a.si_nouveau:
        try:
            ancien = json.loads(lire(a.si_nouveau))
        except (OSError, ValueError):
            ancien = {}
        if all(ancien.get(k) == version[k] for k in version):
            print('Rien de nouveau (' + version['trimestre'] + ')')
            return
    import numpy as np
    os.makedirs(a.travail, exist_ok=True)
    dedans = france()
    code, surface = np.zeros((NY, NX), np.uint8), float(dedans.sum())
    for i, (op, _, nom) in enumerate(OPS):
        total = np.zeros((NY, NX), np.uint8)
        for sorte in ('4G_data', '3G_data', 'MTVS_voix'):
            if (op, sorte) not in sources:
                continue
            t, url = sources[op, sorte]
            g = dessiner(op, sorte, url, a.travail)
            avant = ((total > 0) & (dedans > 0)).sum() / surface
            np.maximum(total, g, out=total)
            apres = ((total > 0) & (dedans > 0)).sum() / surface
            print('%s %s %s : %.2f %% du territoire (+%.2f)' % (nom, sorte, t, 100 * apres, 100 * (apres - avant)), flush=True)
        if apres < 0.7:      # une carte vide ou abîmée ne doit jamais remplacer la bonne
            sys.exit('Couverture anormalement basse pour ' + nom)
        code |= total << (2 * i)
    n = sum((((code >> (2 * i)) & 3) > 0).astype(np.uint8) for i in range(4))
    version['territoire'] = [round(100 * float(((n == k) & (dedans > 0)).sum()) / surface, 2) for k in range(5)]
    print('Part du territoire selon le nombre d\'opérateurs, de 0 à 4 :', version['territoire'])
    shutil.rmtree(a.sortie, ignore_errors=True)
    print('Images : %d, %.1f Mo' % (lambda r: (r[0], r[1] / 1e6))(tuiles(code, dedans, a.sortie)))
    version['sites'], nb = antennes(a.sortie, a.travail)
    print('Lieux d\'antennes :', nb)
    with open(os.path.join(a.sortie, 'version.json'), 'w') as s:
        json.dump(version, s, ensure_ascii=False)


main()
