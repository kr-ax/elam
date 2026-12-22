# Inhaltsverzeichnis aus den Überschriften neu aufbauen; Seitenzahlen aus einer PDF-Fassung (Aufruf: toc.py ORDNER [pdf]).
import re, sys, html, subprocess
SRC = sys.argv[1]
s = open(f'{SRC}/content.xml', encoding='utf-8').read()
toc_items = list(re.finditer(r'<text:p text:style-name="P4[78]"><text:span text:style-name="T1[46]">[^<]*<text:s/>.*?<text:tab/>[^<]*</text:span></text:p>', s))
a, b = toc_items[0].start(), toc_items[-1].end()
heads = [(int(m.group(1)), m.group(2)) for m in re.finditer(r'<text:h [^>]*text:outline-level="([12])"[^>]*>(.*?)</text:h>', s[b:])]
def norm(x): return html.unescape(re.sub(r'<[^>]+>', '', x.replace('<text:s/>', ' ')))
pages = {}
if len(sys.argv) > 2:
    txt = subprocess.run(['pdftotext', '-layout', sys.argv[2], '-'], capture_output=True, text=True).stdout.split('\f')
    pos = 3  # nach dem Inhaltsverzeichnis suchen
    for lvl, h in heads:
        t = re.sub(r'\s+', ' ', norm(h)).strip()
        found = False
        for exact in (True, False):
            for k in range(pos, len(txt)):
                lines = [re.sub(r'\s+', ' ', l).strip() for l in txt[k].split('\n')]
                if any((l == t) if exact else (l.startswith(t) or (len(t) > 40 and l.startswith(t[:40]))) for l in lines):
                    pages[t] = k + 1; pos = k; found = True; break
            if found: break
        if not found: print('Seite fehlt:', t)
out = ''
for lvl, h in heads:
    t = re.sub(r'\s+', ' ', norm(h)).strip()
    num, title = (h.split(' <text:s/>', 1) + [''])[:2] if ' <text:s/>' in h else (h, '')
    pg = str(pages[t]) if t in pages else '000'
    st, sp = ('P47', 'T14') if lvl == 1 else ('P48', 'T16')
    out += f'<text:p text:style-name="{st}"><text:span text:style-name="{sp}">{num} <text:s/>{title}<text:tab/>{pg}</text:span></text:p>'
s = s[:a] + out + s[b:]
open(f'{SRC}/content.xml', 'w', encoding='utf-8').write(s)
print(len(heads), 'Einträge', 'mit Seiten' if pages else 'ohne Seiten')
