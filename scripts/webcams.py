#!/usr/bin/env python3
"""Refait assets/webcams.json : les webcams publiques de France et des environs, d'après OpenStreetMap (licence ODbL).
Usage : python3 scripts/webcams.py [adresse d'un serveur Overpass]. À relancer de temps en temps : des webcams ferment, d'autres ouvrent.
Écartées : caméras d'intérieur, privées, ou adresses sans nom de site (souvent des caméras de particuliers mal protégées)."""
import json, os, re, sys, urllib.parse as u, urllib.request as r

SERVEUR = sys.argv[1] if len(sys.argv) > 1 else 'https://overpass-api.de/api/interpreter'
Q = '[out:json][timeout:60][bbox:41.2,-5.3,51.2,9.7];(nwr["contact:webcam"];nwr["surveillance"="webcam"];);out center tags;'
CLES = ('contact:webcam', 'webcam', 'url', 'website', 'contact:website')
SANS_IMAGE = ('pioupiou.com', 'balisemeteo.com', 'ac-dijon.fr', 'cave-lugny.com', 'lugnyenmaconnais.fr', 'vitadomia.com')
d = r.Request(SERVEUR, data=u.urlencode({'data': Q}).encode(), headers={'User-Agent': 'webcams/1.0'})
out, vu = [], set()
for x in json.load(r.urlopen(d, timeout=90))['elements']:
    t = x['tags']
    l = next((t[k] for k in CLES if t.get(k)), '').split(';')[0].strip()
    if not re.match(r'https?://', l): continue
    p = u.urlparse(l); h = p.hostname or ''
    if t.get('surveillance') in ('indoor', 'private') or t.get('access') == 'private' or t.get('surveillance:zone') in ('shop', 'entrance', 'bank', 'atm', 'building'): continue
    if re.fullmatch(r'[\d.]+', h) or ':' in p.netloc or '@' in l or h.endswith(SANS_IMAGE) or 'openwindmap' in h: continue
    if t.get('man_made') == 'monitoring_station' and not t.get('contact:webcam'): continue
    c = x if 'lat' in x else x['center']
    n = re.sub(r'\s+', ' ', t.get('name') or t.get('description') or t.get('operator') or '')[:48]
    k = (l, round(c['lat'], 2), round(c['lon'], 2))
    if k in vu: continue
    vu.add(k); out.append([round(c['lat'], 4), round(c['lon'], 4), n, l])
if len(out) < 300: sys.exit('Réponse trop courte : fichier inchangé.')
out.sort()
f = os.path.join(os.path.dirname(__file__), '..', 'assets', 'webcams.json')
open(f, 'w', encoding='utf-8').write('[\n' + ',\n'.join(json.dumps(o, ensure_ascii=False, separators=(',', ':')) for o in out) + '\n]\n')
print(len(out), 'webcams')
