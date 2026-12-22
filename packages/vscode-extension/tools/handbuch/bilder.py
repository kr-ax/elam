# Bilder im Handbuch austauschen: bilder.py ODT-ORDNER VORSILBE BILDORDNER …      (z. B. hb026 /tmp/bilder /tmp/kap4)
# Gesucht wird je Bild der Name ohne Vorsilbe und Nummer (hb018_11_mqtt1.png → mqtt1.png) in den Bildordnern; nicht gefundene bleiben.
# Quellen: tools/ui-check/hb-shots.py (Kapitel 3 und 5, Bauteile) und kap4-shots.py (Aufbauten in Kapitel 4, Name kap4_<id>.png).
# Signalbilder in Kapitel 4: im deutschen Handbuch Namen mit „076C“, im englischen sig01 … sig18 (gleiche Reihenfolge, liegen in docs/ELAM-Manual.odt).
import os, re, shutil, sys
from PIL import Image
D, VOR, *QU = sys.argv[1:]; P = D + '/Pictures/'
rd = lambda f: open(f, encoding='utf-8').read()
s, mf = rd(D + '/content.xml'), rd(D + '/META-INF/manifest.xml')
K4 = ('blinkly ampel ampel-schleife ampel-schleife-7seg besucherzaehler schrittmotor codeschloss bahnuebergang drehzahl foerderband-zaehler markise servomotor servo-schranke '
      'foerderband wassertank daemmerung rfid-zutritt wetterstation-mqtt meldeleuchten i2c-ampel').split()
ims = re.findall(r'xlink:href="Pictures/([^"]*)"', s); alt = [x for x in ims if x.startswith('1000')]
sig = [x for x in alt if x.startswith('100000000000076C')]; auf = [x for x in alt if x not in sig][1:]   # [0] = Logo
name = {**{x: 'sig%02d.png' % (i + 1) for i, x in enumerate(sig)}, **{x: f'kap4_{k}.png' for x, k in zip(auf, K4)}}
for x in ims:
    m = re.match(r'hb\d+_(?:\d+_)?(.*)$', x)
    if m: name[x] = m[1]
neu = {}
for x, n in name.items():
    q = next((d + '/' + n for d in QU if os.path.exists(d + '/' + n)), None)
    if q: neu[x] = (q, VOR + '_' + n)
def fr(m):
    t = m[0]; h = re.search(r'Pictures/([^"]*)"', t)
    if not h or h[1] not in neu: return t
    q, n = neu[h[1]]; w = Image.open(q).size
    b, a = (float(re.search(r'svg:' + k + r'="([\d.]+)in"', t)[1]) for k in ('width', 'height'))
    if abs(b * w[1] / w[0] - a) > .03: t = re.sub(r'svg:height="[\d.]+in"', f'svg:height="{b * w[1] / w[0]:.4f}in"', t, count=1)
    return t.replace('Pictures/' + h[1], 'Pictures/' + n)
s = re.sub(r'<draw:frame(?:(?!<draw:frame).)*?</draw:frame>', fr, s, flags=re.S)
for x, (q, n) in neu.items():
    os.remove(P + x); shutil.copy(q, P + n); mf = mf.replace('Pictures/' + x + '"', 'Pictures/' + n + '"')
open(D + '/content.xml', 'w', encoding='utf-8').write(s); open(D + '/META-INF/manifest.xml', 'w', encoding='utf-8').write(mf)
print(len(neu), 'Bilder ersetzt,', len(ims) - len(neu), 'unverändert')
