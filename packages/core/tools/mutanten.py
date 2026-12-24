#!/usr/bin/env python3
"""Mutationsprobe (seit 0.31.1): verfälscht in einer Kopie einzelne Stellen eines Bausteins (< wird <=, + wird −, 5 wird 6, true wird false …)
und zählt, wie viele davon die Tests bemerken. Was niemand bemerkt, ist entweder ohne Wirkung oder eine Lücke in den Tests.

Aufruf (im Ordner packages/core):  python3 tools/mutanten.py QUELLE ANZAHL TEST [TEST …]
  z. B.  python3 tools/mutanten.py stm32c031-rtc.ts 45 rtc uhr-ref register          (je Stelle 1 bis 2 s)
"""
import os, pathlib, random, re, shutil, signal, subprocess, sys, tempfile

if len(sys.argv) < 4: sys.exit(__doc__)
quelle, anzahl, tests = sys.argv[1], int(sys.argv[2]), [f'test/{t}.test.ts' for t in sys.argv[3:]]
REGELN = [(r' < ', ' <= '), (r' > ', ' >= '), (r' <= ', ' < '), (r' >= ', ' > '), (r' === ', ' !== '), (r' !== ', ' === '), (r' && ', ' || '), (r' \|\| ', ' && '),
          (r' \+ ', ' - '), (r' - ', ' + '), (r'\b(\d+)\b', None), (r'\btrue\b', 'false'), (r'\bfalse\b', 'true'), (r'(?<=[ (])!(?=[a-z(])', '')]
hier = pathlib.Path(__file__).resolve().parent.parent
with tempfile.TemporaryDirectory() as t:
    kopie = pathlib.Path(t) / 'core'; shutil.copytree(hier, kopie, ignore=shutil.ignore_patterns('node_modules'))
    datei = kopie / 'src' / quelle; alt = datei.read_text(); ab = max(0, alt.find('export function attach')); stellen = []
    for muster, neu in REGELN:
        for m in re.finditer(muster, alt):
            anfang = alt.rfind('\n', 0, m.start()) + 1; zeile = alt[anfang:alt.find('\n', m.start())]
            if m.start() < ab or zeile.strip().startswith(('*', '/*')) or ('//' in zeile and m.start() > anfang + zeile.index('//')): continue      # Kommentare
            stellen.append((m.start(), m.end(), str(int(m[1]) + 1) if neu is None else neu))
    def lauf():      # eigene Prozessgruppe: Eine Verfälschung kann eine Endlosschleife ergeben, und "node --test" startet je Datei einen Prozess
        p = subprocess.Popen(['node', '--no-warnings', '--test', *tests], cwd=kopie, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
        try: return p.wait(60)
        except subprocess.TimeoutExpired: os.killpg(p.pid, signal.SIGKILL); p.wait(); return 1
    if lauf() != 0: sys.exit('Die Tests schlagen schon ohne Änderung fehl.')
    random.Random(5).shuffle(stellen); stellen = stellen[:anzahl]; uebersehen = []
    for a, b, neu in stellen:
        datei.write_text(alt[:a] + neu + alt[b:])
        if lauf() == 0: nr = alt.count('\n', 0, a); uebersehen.append(f'  Zeile {nr + 1}: „{alt[a:b].strip()}“ zu „{neu.strip()}“ in  {alt.splitlines()[nr].strip()[:150]}')
print(f'{quelle}: {len(stellen) - len(uebersehen)} von {len(stellen)} bemerkt'); print('\n'.join(uebersehen))
