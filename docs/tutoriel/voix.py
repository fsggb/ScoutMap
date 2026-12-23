#!/usr/bin/env python3
"""Voix d'un tutoriel, avec relecture automatique : chaque phrase est synthétisée (XTTS-v2), réécoutée (Whisper), comparée au texte,
et refaite tant que le résultat n'est pas fidèle (la synthèse ajoute parfois des mots inventés à la fin des phrases courtes).

    <python de XTTS> docs/tutoriel/voix.py <scenario.json> <dossier voix> <python de faster-whisper> <dossier synthese-vocale>

Le dernier dossier est celui du dépôt privé outils-ia-cloud : voix, réglages et prononciations retenus à l'oreille.
Chaque phrase est dite séparément et SANS point final, sinon la voix prononce parfois « point ».
"""
import difflib, json, os, re, shutil, subprocess, sys, unicodedata, wave
if len(sys.argv) == 2 and sys.argv[1] == '--oreille':   # second processus : écoute et transcrit
    import numpy as np
    from faster_whisper import WhisperModel
    m = WhisperModel('small', device='cpu', compute_type='int8', cpu_threads=3)
    print('pret', flush=True)
    for f in sys.stdin:
        x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f.strip(), '-ar', '16000', '-ac', '1', '-f', 'f32le', '-'], capture_output=True).stdout, np.float32)
        print(' '.join(s.text.strip() for s in m.transcribe(x, language='fr', beam_size=3)[0]), flush=True)
    sys.exit()
SCEN, SORTIE, PY, OUTILS = sys.argv[1:5]; os.makedirs(SORTIE, exist_ok=True)
ouie = subprocess.Popen([PY, __file__, '--oreille'], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
sys.path.insert(0, OUTILS); import synthese_xtts as sx
tts = sx.charger_modele()
while ouie.stdout.readline().strip() != 'pret': pass
def dit(t):
    for a, b in (('IGR ScoutMap', 'Igéherre Scout Mappe'), ('ScoutMap', 'Scout Mappe'), ('3D', 'trois dé'), ('’', "'"), (' :', ','), ('Azimut', 'azimut')): t = t.replace(a, b)
    return sx.pour_dire(t).rstrip('. ')
def net(t):   # sans accents ni ponctuation, et sans le nom de l'application, que la transcription écrit de dix façons
    t = re.sub(r'[^a-z0-9]+', ' ', unicodedata.normalize('NFD', t.lower().replace('’', "'")).encode('ascii', 'ignore').decode()).strip()
    return re.sub(r'\b(dans |l )?i ?g ?[a-z]{0,8}r[a-z]? s[ck]\w+ ?ma\w+', 'igr', t).replace('trois de', '3d').replace('azimuth', 'azimut')
def note(voulu, lu, debit):
    a, b = net(voulu), net(lu); q = difflib.SequenceMatcher(None, a, b).ratio()
    if b.split().count('point') > a.split().count('point'): q -= .5                    # « point » prononcé
    if difflib.SequenceMatcher(None, a[-9:], b[-9:]).ratio() < .6: q -= .3               # syllabes inventées à la fin
    return q - (.3 if debit < 9 else 0)
def coupe(f):   # enlève le souffle ou le bredouillage après le dernier mot
    sx.rogner_fin(f, sx.duree(f))
for e in json.load(open(SCEN)):
    f = f"{SORTIE}/narration-{e['cle']}.wav"; mem = f[:-3] + 'txt'
    if os.path.exists(mem) and open(mem).read() == 'v2 ' + e['dire']: continue
    parties = []
    for k, ph in enumerate(re.split(r'(?<=[.!?])\s+', e['dire'])):
        mieux = -9; h = f"{SORTIE}/partie-{k}.wav"
        for n in range(int(os.environ.get("PRISES", 6))):
            g = f"{SORTIE}/essai.wav"; sx.synthetiser(dit(ph), g, tts); coupe(g)
            ouie.stdin.write(g + '\n'); ouie.stdin.flush(); lu = ouie.stdout.readline().strip(); d = sx.duree(g)
            q = note(ph, lu, len(ph) / d) - (.1 if sx.plus_gros_blanc_interne(g, d) > .6 else 0)
            if q > mieux: mieux = q; garde = lu; shutil.copy(g, h)
            if q > float(os.environ.get("EXIGE", .975)): break
        parties.append(h); print(f"{e['cle']:<10} {mieux:.2f} prise {n + 1} | {garde}", flush=True)
    ent = []; [ent.extend(['-i', h]) for h in parties]   # une courte respiration entre deux phrases
    fil = ''.join(f'[{i}:a]apad=pad_dur={0.34 if i < len(parties) - 1 else 0.05}[a{i}];' for i in range(len(parties))) + ''.join(f'[a{i}]' for i in range(len(parties))) + f'concat=n={len(parties)}:v=0:a=1[a]'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *ent, '-filter_complex', fil, '-map', '[a]', f], check=True)
    open(mem, 'w').write('v2 ' + e['dire'])
