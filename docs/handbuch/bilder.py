#!/usr/bin/env python3
"""Bilder im Handbuch erneuern: bilder.py de|en BILDORDNER …

Die Skripte in packages/vscode-extension/tools (ui-check/hb-shots.py, kap4-shots.py, sig-shots.py und handbuch/web-bilder.py,
webseite-bilder.py) schreiben PNG-Dateien. bilder.json sagt, an welche Stelle im Handbuch jede gehört. Unveränderte Bilder bleiben, wie sie sind.
Englische Bilder, die den deutschen gleichen, gibt es nur einmal (bilder/de); wird eines verschieden, stellt das Skript den Pfad im englischen Text um.
"""
import json, os, sys
from PIL import Image
HIER = os.path.dirname(os.path.abspath(__file__)); sp, *ordner = sys.argv[1:]; assert sp in ('de', 'en') and ordner, __doc__
bild = lambda f: Image.open(f).convert('RGBA')
gleich = lambda a, b: a.size == b.size and a.tobytes() == b.tobytes()
neu = 0; karte = json.load(open(HIER + '/bilder.json', encoding='utf-8'))
for name, stelle in karte.items():
    q = next((f'{d}/{name}' for d in ordner if os.path.exists(f'{d}/{name}')), None)
    if not q: continue
    ziel, de = f'{HIER}/bilder/{sp}/{stelle}.webp', f'{HIER}/bilder/de/{stelle}.webp'; im = bild(q)
    if gleich(im, bild(ziel if os.path.exists(ziel) else de)): continue
    if sp == 'de' and not os.path.exists(f'{HIER}/bilder/en/{stelle}.webp'): print('auch im englischen Handbuch:', stelle)
    (im if im.getextrema()[3][0] < 255 else im.convert('RGB')).save(ziel, lossless=True, quality=100, method=5); neu += 1; print(name, '→', f'{sp}/{stelle}.webp')
    if sp == 'en':
        for f in os.listdir(HIER + '/en'):
            p = f'{HIER}/en/{f}'; t = open(p, encoding='utf-8').read(); u = t.replace(f'bilder/de/{stelle}.webp', f'bilder/en/{stelle}.webp')
            if u != t: open(p, 'w', encoding='utf-8').write(u)
print(neu, 'Bilder erneuert')
