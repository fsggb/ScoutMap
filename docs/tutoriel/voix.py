#!/usr/bin/env python3
"""Voix d'un tutoriel, avec relecture automatique : chaque phrase est synthétisée (XTTS-v2), réécoutée (Whisper), comparée au texte,
et refaite tant que le résultat n'est pas fidèle (la synthèse ajoute parfois des mots inventés à la fin des phrases courtes).

    <python de XTTS> docs/tutoriel/voix.py <scenario.json> <dossier voix> <python de faster-whisper>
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
SCEN, SORTIE, PY = sys.argv[1:4]; os.makedirs(SORTIE, exist_ok=True)
ouie = subprocess.Popen([PY, __file__, '--oreille'], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
from TTS.api import TTS
tts = TTS('tts_models/multilingual/multi-dataset/xtts_v2').to('cpu')
while ouie.stdout.readline().strip() != 'pret': pass
def dit(t):
    for a, b in (('IGR ScoutMap', 'Igéherre Skoute Mappe'), ('ScoutMap', 'Skoute Mappe'), ('3D', 'trois dé'), ('’', "'"), (' :', ','), ('Azimut', 'azimut')): t = t.replace(a, b)
    return t
def net(t):   # sans accents ni ponctuation, et sans le nom de l'application, que la transcription écrit de dix façons
    t = re.sub(r'[^a-z0-9]+', ' ', unicodedata.normalize('NFD', t.lower().replace('’', "'")).encode('ascii', 'ignore').decode()).strip()
    return re.sub(r'\b(dans |l )?i ?g ?[a-z]{0,8}r[a-z]? s[ck]\w+ ?ma\w+', 'igr', t).replace('trois de', '3d').replace('azimuth', 'azimut')
for e in json.load(open(SCEN)):
    f = f"{SORTIE}/narration-{e['cle']}.wav"; mem = f[:-3] + 'txt'
    if os.path.exists(mem) and open(mem).read() == e['dire']: continue
    mieux = -1
    for n in range(7):
        g = f"{SORTIE}/essai.wav"; tts.tts_to_file(text=dit(e['dire']), speaker='Damien Black', language='fr', file_path=g, temperature=.65 if n < 3 else .5, repetition_penalty=12. if n < 4 else 7., speed=1.08)
        with wave.open(g) as w: d = w.getnframes() / w.getframerate()
        ouie.stdin.write(g + '\n'); ouie.stdin.flush(); lu = ouie.stdout.readline().strip()
        q = difflib.SequenceMatcher(None, net(e['dire']), net(lu)).ratio() - (.3 if len(e['dire']) / d < 11 else 0)
        print(f'   {q:.2f} {d:.1f} s | {lu}', flush=True)
        if q > mieux: mieux = q; garde = lu; shutil.copy(g, f)
        if q > .93: break
    open(mem, 'w').write(e['dire']); print(f"{e['cle']:<10} {mieux:.2f} prise {n + 1} | {garde}", flush=True)
