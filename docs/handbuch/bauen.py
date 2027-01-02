#!/usr/bin/env python3
"""Handbuch bauen: aus den Markdown-Dateien in de/ und en/ entstehen je eine Webseite (eine einzige HTML-Datei) und ein PDF.

    pip install markdown-it-py mdit-py-plugins pygments lxml pillow weasyprint
    python3 docs/handbuch/bauen.py                 # alles: PDF nach docs/, Webseiten als ZIP nach download/
    python3 docs/handbuch/bauen.py --nur-web ZIEL  # nur die beiden HTML-Dateien in den Ordner ZIEL
    python3 docs/handbuch/bauen.py --pruefen       # nur Verweise, Bilder und Gleichlauf der Sprachen prüfen

Schreibweise in den Markdown-Dateien:
    # 5 Titel, ## 5.1 Titel       Nummern stehen im Text; an ihnen hängen die Adressen (#5.1), sie sind in beiden Sprachen gleich
    ![Text](../bilder/de/5.1-1.webp){w=98}   Bild mit Unterschrift, Breite in Prozent; „Abb. n“ zählt das Skript
    Tabelle: Text                 Zeile vor einer Tabelle (englisch „Table:“); „Tabelle n“ zählt das Skript
    ::: legende                   nummerierte Liste zu den orangen Pfeilen
    ::: steckbrief                Kasten am Anfang einer Lernsituation
    ::: tipp|pruefen|loesung|achtung Überschrift
    {{version}}                   Version aus packages/vscode-extension/package.json
„Kapitel 5.13“, „Anhang D.2“ und „Abb. 1“ im Text werden von selbst zu Links.
"""
import base64, html, io, json, os, re, shutil, sys, tempfile, time, zipfile
from lxml import etree, html as LH
from markdown_it import MarkdownIt
from mdit_py_plugins.attrs import attrs_plugin
from mdit_py_plugins.container import container_plugin
from pygments import highlight
from pygments.lexers import get_lexer_by_name
from pygments.formatters import HtmlFormatter
from PIL import Image

HIER = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.dirname(os.path.dirname(HIER))
VERSION = json.load(open(REPO + '/packages/vscode-extension/package.json', encoding='utf-8'))['version']
TEXTE = json.load(open(HIER + '/titel.json', encoding='utf-8'))
lies = lambda f: open(os.path.join(HIER, f), encoding='utf-8').read()
FEHLER = []
def fehler(*a): FEHLER.append(' '.join(map(str, a))); print('FEHLER', *a)

def farbig(code, sprache, _):
    lexer = get_lexer_by_name({'cpp': 'arduino', 'sh': 'bash'}.get(sprache, sprache or 'text'), stripnl=False)
    return highlight(code, lexer, HtmlFormatter(nowrap=True))

def markdown():
    md = MarkdownIt('commonmark', {'html': True, 'highlight': farbig}).enable('table').use(attrs_plugin)
    for art in ('legende', 'steckbrief', 'tipp', 'pruefen', 'loesung', 'achtung'):
        def render(self, tokens, i, options, env, art=art):
            t = tokens[i]; titel = t.info.strip()[len(art):].strip()
            if art == 'loesung': return f'<details class="kasten loesung" open=""><summary>{html.escape(titel)}</summary>\n' if t.nesting == 1 else '</details>\n'
            kopf = f'<p class="kt">{html.escape(titel)}</p>' if titel else ''
            return f'<div class="{"" if art in ("legende", "steckbrief") else "kasten "}{art}">{kopf}\n' if t.nesting == 1 else '</div>\n'
        md.use(container_plugin, art, render=render)
    return md

class Handbuch:
    """Liest eine Sprache ein: self.seiten = [(nummer, titel, stufe, element)], Bilder zeigen auf Dateien."""
    def __init__(self, sp):
        self.sp, self.t = sp, TEXTE[sp]; md = markdown(); roh = ''
        ordner = f'{HIER}/{sp}'
        for f in sorted(os.listdir(ordner)):
            if f.endswith('.md'): roh += md.render(lies(f'{sp}/{f}').replace('{{version}}', VERSION))
        baum = LH.fromstring('<div>' + roh + '</div>'); self.seiten, self.ids = [], {}
        abb = tab = 0
        for e in list(baum):
            if e.tag in ('h1', 'h2'):
                titel = e.text_content(); m = re.match(r'(?:(Anhang|Appendix) )?([A-E]|\d)(\.\d+)? (.+)', titel)
                if not m: fehler(sp, 'Überschrift ohne Nummer:', titel); continue
                nr = m[2] + (m[3] or ''); s = LH.Element('section', {'id': nr, 'class': 'seite s1' if e.tag == 'h1' else 'seite s2'})
                if nr in self.ids: fehler(sp, 'Nummer doppelt:', nr)
                self.ids[nr] = m[4]; self.seiten.append((nr, m[4], int(e.tag[1]), s)); h = 0
                e.text = None; [e.remove(c) for c in list(e)]
                a = etree.SubElement(e, 'span', {'class': 'nr'}); a.text = (m[1] + ' ' if m[1] else '') + nr; a.tail = ' ' + m[4]
            elif e.tag == 'h3': h += 1; e.set('id', f'{nr}.{h}' if nr[-1].isdigit() and '.' in nr else f'{nr}.0.{h}')
            s.append(e)
        for nr, _, _, s in self.seiten:
            for p in list(s.iter('p')):
                if len(p) == 1 and p[0].tag == 'img' and not (p.text or '').strip():
                    img = p[0]; p.tag = 'figure'; w = img.attrib.pop('w', '100'); pfad = os.path.normpath(f'{HIER}/{sp}/' + img.get('src'))
                    if not os.path.exists(pfad): fehler(sp, nr, 'Bild fehlt:', img.get('src')); continue
                    img.set('src', pfad); b, hoch = Image.open(pfad).size; img.set('width', str(b)); img.set('height', str(hoch)); img.set('style', f'width:{w}%'); img.set('data-w', w)
                    if img.get('alt'):
                        abb += 1; c = etree.SubElement(p, 'figcaption'); b = etree.SubElement(c, 'b'); b.text = f'{self.t["abb"]} {abb}:'; b.tail = ' ' + img.get('alt'); p.set('id', f'abb-{abb}')
                    else: img.set('alt', self.ids[nr])
            for tb in list(s.iter('table')):
                v = tb.getprevious(); kopf = [''.join(th.itertext()) for th in tb.find('thead')[0]]
                if v is not None and v.tag == 'p' and (v.text or '').startswith(self.t['tab'] + ': '):
                    tab += 1; c = etree.Element('caption'); b = etree.SubElement(c, 'b'); b.text = f'{self.t["tab"]} {tab}:'; b.tail = ' ' + v.text_content().split(': ', 1)[1]; s.remove(v); tb.insert(0, c)
                h = etree.Element('div', {'class': 'tab' + (' kompakt' if len(kopf) > 4 else '')}); tb.addprevious(h); h.tail, tb.tail = tb.tail, None; h.append(tb)
        self.abb, self.tab = abb, tab; self.verweise()

    def verweise(self):
        t = self.t; NUM = r'(?:[A-E]|\d)(?:\.\d+)?(?![\w])'
        ZIEL = re.compile(rf'((?:{t["verweis"]})[ \u00a0])({NUM}(?:(?:, | (?:{t["und"]}) ){NUM})*)|({re.escape(t["abb"])}[ \u00a0])(\d+)', re.I if self.sp == 'en' else 0)
        self.links = []; teile = {v: k for k, v in self.ids.items() if k.startswith('E.')}
        def bauteil(w):   # ganzer Name oder eindeutiger Teil davon, z. B. „BH1750“
            t = teile.get(w) or [v for k, v in teile.items() if len(w) > 2 and re.search(rf'(?<!\w){re.escape(w)}(?!\w)', k)]
            return t if isinstance(t, str) else t[0] if len(t) == 1 else None
        def ersetze(text):
            out, pos = [], 0
            for m in ZIEL.finditer(text):
                if m[2]:
                    vor = m[1]; start = m.start(2)
                    for i, n in enumerate(re.finditer(NUM, m[2])):
                        if n[0] not in self.ids: fehler(self.sp, 'Verweis ohne Ziel:', m[0]); continue
                        a = m.start() if i == 0 else start + n.start(); e = start + n.end(); out.append((text[pos:a], '#' + n[0], text[a:e])); pos = e
                else:
                    if int(m[4]) > self.abb: fehler(self.sp, 'Abbildung fehlt:', m[0])
                    out.append((text[pos:m.start()], '#abb-' + m[4], m[0])); pos = m.end()
            return out, text[pos:]
        for nr, _, _, s in self.seiten:
            for e in list(s.iter()):
                if not isinstance(e.tag, str) or e.tag in ('a', 'pre', 'h1', 'h2', 'h3', 'code', 'summary', 'b') or any(x.tag in ('pre', 'a', 'h1', 'h2', 'h3') for x in e.iterancestors()): kein = True
                else: kein = False
                if not kein and e.text:
                    o, rest = ersetze(e.text)
                    if o:
                        self.links += [(nr, z, w) for _, z, w in o]; e.text = o[0][0]
                        for i, (_, z, w) in enumerate(o):
                            a = LH.Element('a', {'href': z}); a.text = w; a.tail = o[i + 1][0] if i + 1 < len(o) else rest; e.insert(i, a)
                p = e.getparent()
                if e.tail and p is not None and e is not s and not any(x.tag in ('pre', 'a', 'h1', 'h2', 'h3') for x in e.iterancestors()):
                    o, rest = ersetze(e.tail)
                    if o:
                        self.links += [(nr, z, w) for _, z, w in o]; e.tail = o[0][0]; k = p.index(e)
                        for i, (_, z, w) in enumerate(o):
                            a = LH.Element('a', {'href': z}); a.text = w; a.tail = o[i + 1][0] if i + 1 < len(o) else rest; p.insert(k + 1 + i, a)
            # Nummern und Bauteilnamen in Übersichtstabellen führen zum Abschnitt
            for td in s.iter('td') if nr in ('1', '5.2') else ():
                w = td.text_content().strip(); z = w if nr == '1' and w in self.ids else bauteil(w) if nr == '5.2' else None
                spalte = 1 if nr == '5.2' and next(td.iterancestors('table')).find('thead')[0][0].text_content() in ('Gruppe', 'Group') else 0
                if z and td.getparent().index(td) == spalte:
                    self.links.append((nr, '#' + z, w)); a = LH.Element('a', {'href': '#' + z}); a.text = td.text; td.text = None; [a.append(c) for c in list(td)]; td.append(a)
            # Netzadressen
            for e in list(s.iter('p', 'li', 'td', 'strong', 'code')):
                for x in [e] + list(e):
                    for feld in ('text', 'tail'):
                        w = getattr(x, feld)
                        if not w or (feld == 'tail' and x is e) or (feld == 'text' and x is not e) or e.tag == 'code' and e.getparent().tag == 'pre': continue
                        m = re.search(r'https://[^\s,)]+[^\s,).;:]|github\.com/kr-ax/machinula|docs\.espressif\.com|parallax\.com/product/\d+', w)
                        if m:
                            a = LH.Element('a', {'href': m[0] if m[0].startswith('http') else 'https://' + m[0], 'class': 'ext'}); a.text = m[0]; a.tail = w[m.end():]; setattr(x, feld, w[:m.start()])
                            e.insert(0 if feld == 'text' else e.index(x) + 1, a)

    def struktur(self):   # für den Vergleich der beiden Sprachen
        z = lambda s, x: len(s.findall('.//' + x))
        return {nr: tuple(z(s, x) for x in ('h3', 'figure', 'figcaption', 'table', 'tr', 'caption', 'pre', 'li', 'details', 'p')) for nr, _, _, s in self.seiten}

aussen = lambda e: LH.tostring(e, encoding='unicode')
def daten(pfad, lager={}):   # Bild verkleinert eingebettet
    if pfad not in lager:
        im = Image.open(pfad); b = io.BytesIO(); im.save(b, 'WEBP', quality=88, method=6); d = b.getvalue(); o = open(pfad, 'rb').read()
        lager[pfad] = 'data:image/webp;base64,' + base64.b64encode(min(d, o, key=len)).decode()
    return lager[pfad]

def web(h):
    t = h.t; esc = html.escape; nav, teile = '', []; kapitel = [x for x in h.seiten if x[2] == 1]
    unter = lambda nr: [x for x in h.seiten if x[2] == 2 and x[0].split('.')[0] == nr]
    for nr, titel, _, _ in kapitel:
        u = unter(nr); name = f'<span class="nr">{nr}</span><span>{esc(titel)}</span>'
        nav += f'<li><a href="#{nr}">{name}</a>' + ('<ul>' + ''.join(f'<li><a href="#{a}"><span class="nr">{a}</span><span>{esc(b)}</span></a></li>' for a, b, _, _ in u) + '</ul>' if u else '') + '</li>'
    kacheln = ''.join(f'<a href="#{nr}"><span class="nr">{nr}</span><span>{esc(titel)}</span></a>' for nr, titel, _, _ in kapitel)
    teile.append(f'<section id="start" class="seite s0"><img class="figur" src="{daten(HIER + "/bilder/de/machinula.webp")}" alt="Machinula" width="624" height="593"><h1>Machinula</h1><p class="lang">{esc(t["slogan"])}</p>'
                 f'<p class="unter">{esc(t["titel"])}</p><nav class="kacheln">{kacheln}</nav><p class="impr">Machinula {VERSION} · NUCLEO-C031C6 · {t["stand"]}<br>© 2026 Alexander Kramer · <a class="ext" href="https://github.com/kr-ax/machinula">github.com/kr-ax/machinula</a><br>{esc(t["lizenz"])}</p></section>')
    for nr, titel, stufe, s in h.seiten:
        s = LH.fromstring(aussen(s))
        for img in s.iter('img'):
            img.set('src', daten(img.get('src'))); img.set('loading', 'lazy'); klein = int(img.attrib.pop('data-w')) < 60
            g = LH.Element('button', {'class': 'bild klein' if klein else 'bild', 'type': 'button', 'title': t['gross'], 'style': img.attrib.pop('style')}); img.addprevious(g); g.append(img)
        for d in s.iter('details'): d.attrib.pop('open')
        for a in s.iter('a'):
            if a.get('class') == 'ext': a.set('target', '_blank'); a.set('rel', 'noopener')
        for p in s.iter('pre'):
            d = LH.Element('div', {'class': 'code'}); p.addprevious(d); d.tail, p.tail = p.tail, None; d.append(p)
        x = aussen(s)
        if stufe == 1 and unter(nr):
            x = x[:x.rindex('</section>')] + '<nav class="liste">' + ''.join(f'<a href="#{a}"><span class="nr">{a}</span><span>{esc(b)}</span></a>' for a, b, _, _ in unter(nr)) + '</nav></section>'
        teile.append(x)
    werte = {'lang': h.sp, 'titel': f'Machinula – {t["kurz"]}', 'css': lies('vorlage/web.css'), 'js': lies('vorlage/web.js'), 'nav': nav, 'inhalt': '\n'.join(teile), 'version': VERSION,
             'pdf': f'https://github.com/kr-ax/machinula/raw/main/docs/{t["datei"]}.pdf', 'texte': json.dumps({k: t[k] for k in ('nichts', 'aufSeite', 'zurueck', 'weiter', 'kopieren', 'kopiert')}, ensure_ascii=False), **{k: esc(t[k]) for k in ('andere', 'sprache', 'kurz', 'suche', 'menue', 'hell', 'schliessen')}}
    return re.sub(r'\{\{(\w+)\}\}', lambda m: werte[m[1]], lies('vorlage/web.html'))

def druckbild(pfad, ordner):   # als JPEG oder PNG, je nachdem, was kleiner ist
    im = Image.open(pfad); im = im if im.mode == 'RGBA' and im.getextrema()[3][0] < 255 else im.convert('RGB'); a, b = io.BytesIO(), io.BytesIO(); im.save(a, 'PNG'); art, d = 'png', a.getvalue()
    if im.mode == 'RGB':
        im.save(b, 'JPEG', quality=90, subsampling=0)
        if len(b.getvalue()) < len(d) * .8: art, d = 'jpg', b.getvalue()
    z = f'{ordner}/{os.path.basename(pfad)}.{art}'; open(z, 'wb').write(d); return z

def pdf(h, ziel):
    from weasyprint import HTML
    tmp = tempfile.mkdtemp()
    for *_, s in h.seiten:
        for img in s.iter('img'): img.set('src', druckbild(img.get('src'), tmp))
        for f in s.iter('figure'):
            v = f.getprevious()
            if v is not None and v.tag == 'p': v.set('class', 'vorbild')
        for p in s.iter('p'):   # fette Zwischenüberschrift nicht allein am Seitenende
            if len(p) == 1 and p[0].tag == 'strong' and not (p.text or '').strip() and not (p[0].tail or '').strip() and not p.get('class'): p.set('class', 'vorbild')
    t = h.t; esc = html.escape; toc = ''.join(f'<a class="t{st}" href="#{nr}"><span class="nr">{("Anhang " if h.sp == "de" else "Appendix ") if st == 1 and nr.isalpha() else ""}{nr}</span> {esc(ti)}</a>' for nr, ti, st, _ in h.seiten)
    koerper = re.sub(r'<details class="kasten loesung"[^>]*>', '<div class="kasten loesung">', ''.join(aussen(s) for *_, s in h.seiten)).replace('</details>', '</div>').replace('<summary>', '<p class="kt">').replace('</summary>', '</p>')
    seite = f'''<!doctype html><html lang="{h.sp}"><head><meta charset="utf-8"><title>Machinula – {esc(t["titel"])}</title><meta name="author" content="Alexander Kramer"><style>{lies("vorlage/druck.css").replace("{{seite}}", t["seite"])}</style></head><body>
<div class="deckblatt"><h1>Machinula</h1><p class="lang">{esc(t["slogan"])}</p><img src="{HIER}/bilder/de/machinula.webp" alt=""><p class="titel">{esc(t["titel"])}</p><p class="ausgabe">{esc(t["ausgabe"])}</p><p class="umfang">{esc(t["umfang"])}</p>
<p class="klein">Machinula {VERSION} · NUCLEO-C031C6 · {t["stand"]}<br>© 2026 Alexander Kramer · github.com/kr-ax/machinula<br>{esc(t["lizenz"])}</p></div>
<div class="fl">© 2026 Alexander Kramer · Machinula {VERSION}</div><div class="kl">Machinula – {esc(t["titel"])}</div>
<nav class="toc"><h1>{t["inhalt"]}</h1>{toc}</nav>{koerper}</body></html>'''
    HTML(string=seite, base_url=HIER).write_pdf(ziel); shutil.rmtree(tmp)

if __name__ == '__main__':
    H = {sp: Handbuch(sp) for sp in ('de', 'en')}
    a, b = H['de'].struktur(), H['en'].struktur()
    for nr in dict.fromkeys([*a, *b]):
        if a.get(nr) != b.get(nr): fehler('Deutsch und Englisch verschieden aufgebaut:', nr, a.get(nr), b.get(nr))
    benutzt = {os.path.basename(i.get('src')) for h in H.values() for *_, s in h.seiten for i in s.iter('img')} | {'machinula.webp'}
    for sp in ('de', 'en'):
        for f in os.listdir(f'{HIER}/bilder/{sp}'):
            if f not in benutzt: fehler('Bild wird nicht benutzt:', sp, f)
    for sp, h in H.items(): print(f'{sp}: {len(h.seiten)} Abschnitte, {h.abb} Abbildungen, {h.tab} Tabellen, {len(h.links)} Verweise')
    if FEHLER: sys.exit(1)
    if '--pruefen' in sys.argv: sys.exit()
    seiten = {h.t['datei'] + '.html': web(h) for h in H.values()}
    if '--nur-web' in sys.argv:
        ziel = sys.argv[sys.argv.index('--nur-web') + 1]; os.makedirs(ziel, exist_ok=True)
        for f, x in seiten.items(): open(f'{ziel}/{f}', 'w', encoding='utf-8').write(x); print(f, f'{len(x) / 1e6:.1f} MB')
        sys.exit()
    name = f'machinula-handbuch-html-{VERSION}'
    with zipfile.ZipFile(f'{REPO}/download/{name}.zip', 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for f, x in seiten.items(): i = zipfile.ZipInfo(f'{name}/{f}', time.localtime()[:6]); i.external_attr = 0o644 << 16; i.compress_type = zipfile.ZIP_DEFLATED; z.writestr(i, x)
        z.write(f'{REPO}/LICENSE', f'{name}/LICENSE.txt')
    for h in H.values(): pdf(h, f'{REPO}/docs/{h.t["datei"]}.pdf')
    print('fertig')
