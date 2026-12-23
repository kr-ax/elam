# Englisches Handbuch aus dem deutschen bauen (seit 0.25.0).
#   en.py ODT-ORDNER            alle Absätze über texte-en.json ersetzen; Absätze ohne Übersetzung werden gemeldet (und bleiben deutsch)
#   en.py --paare DE-ORDNER EN-ORDNER   texte-en.json aus zwei gleich aufgebauten Fassungen neu schreiben
# ODT-ORDNER: entpackte docs/ELAM-Handbuch.odt (Kopie!). Danach: bilder.py, toc.py, pack.sh.
# In texte-en.json trennt ¦ die Textläufe eines Absatzes (fett, Code …), ␠ ist ein festes Leerzeichen (text:s).
# Die Zahl der Läufe muss in beiden Sprachen gleich sein.
import html, json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__)); TXT = os.path.join(HERE, 'texte-en.json')
PRE = re.compile(r'<text:(p|h)( [^>]*?)?(?<!/)>((?:(?!<text:[ph][ >]).)*?)</text:\1>', re.S)
TOK = re.compile(r'(<text:s(?: text:c="(\d+)")?/>)|(<text:tab/>)|(<text:line-break/>)|(<text:soft-page-break/>)|(<[^>]+>)|([^<]+)')
KOPF = [('ELAM – Handbuch zu den Lernsituationen (Ausgabe mit Musterlösungen)', 'ELAM – Scenario manual (edition with sample solutions)'), ('ELAM – Handbuch zu den Lernsituationen', 'ELAM – Scenario manual'),
        ('Ausgabe mit Musterlösungen', 'Edition with sample solutions'), ('Seite ', 'Page ')]

def runs(inner):
    out, st = [], []
    for m in TOK.finditer(inner):
        if m[1]: t = '␠' * int(m[2] or 1)
        elif m[3]: t = '\t'
        elif m[4]: t = '⏎'
        elif m[5]: continue
        elif m[6]:
            if m[6].startswith('<text:span'):
                if not m[6].endswith('/>'): st.append(re.search(r'style-name="([^"]*)"', m[6])[1])
            elif m[6] == '</text:span>': st.pop()
            else: out.append((None, m[6]))
            continue
        else: t = html.unescape(m[7])
        s = st[-1] if st else ''
        if out and out[-1][0] == s: out[-1] = (s, out[-1][1] + t)
        else: out.append((s, t))
    return out

def enc(t):
    f = lambda p: f'<text:s text:c="{len(p)}"/>' if p[0] == '␠' and len(p) > 1 else {'␠': '<text:s/>', '\t': '<text:tab/>', '⏎': '<text:line-break/>'}.get(p) or html.escape(p, quote=False)
    return ''.join(f(p) for p in re.split(r'(␠+|\t|⏎)', t) if p)

read = lambda f: open(f, encoding='utf-8').read()
def text(m):   # Text eines Absatzes; '' bei Bildern, Leerzeilen und Verzeichniszeilen
    r = runs(m[3])
    if any(a is None for a, _ in r): return r, ''
    t = '¦'.join(x for _, x in r)
    return r, '' if not re.search(r'[A-Za-zÄÖÜäöüß]', t) or re.search(r'\t\d+$', t) else t

if __name__ == '__main__' and sys.argv[1] == '--paare':
    A, B = ([text(m) for m in PRE.finditer(read(d + '/content.xml'))] for d in sys.argv[2:4]); assert len(A) == len(B)
    P = {}
    for (ra, a), (rb, b) in zip(A, B):
        if not a: continue
        if len(ra) != len(rb): b += '¦' * (len(ra) - len(rb))   # letzter Lauf leer
        if P.setdefault(a, b) != b: print('zwei Fassungen:', a, '|', P[a], '|', b)
    json.dump(dict(sorted(P.items())), open(TXT, 'w', encoding='utf-8'), ensure_ascii=False, indent=0); print(len(P), 'Absätze')
elif __name__ == '__main__':
    D = sys.argv[1]; P = json.load(open(TXT, encoding='utf-8')); neu = {}
    def sub(m):
        r, t = text(m)
        if not t: return re.sub(r'(?<=>)(\d+),(\d+)(?=(?: |\u00a0|<text:s/>)?[°%]<)', r'\1.\2', m[0])   # reine Zahlen: 1,8° → 1.8°
        if t not in P: neu[t] = 1; return m[0]
        p = P[t].split('¦')
        if len(p) != len(r): print('Zahl der Läufe:', t, '|', P[t]); return m[0]
        out = ''.join((f'<text:span text:style-name="{a}">{enc(x)}</text:span>' if a else enc(x)) for (a, _), x in zip(r, p) if x)
        return m[0][:m.start(3) - m.start()] + out + m[0][m.end(3) - m.start():]
    s = PRE.sub(sub, read(D + '/content.xml')); open(D + '/content.xml', 'w', encoding='utf-8').write(s)
    for f in ('styles.xml', 'meta.xml'):
        y = read(f'{D}/{f}')
        for a, b in KOPF: y = y.replace(a, b)
        open(f'{D}/{f}', 'w', encoding='utf-8').write(y)
    for t in neu: print('fehlt:', t)
    print(len(neu), 'Absätze ohne Übersetzung')
