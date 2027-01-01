"""Kontrast der Texte (seit 0.32.0): im Prozessor-Bereich, in den Menüs der Kopfleiste und in der Konsole mindestens 4,5 : 1,
   hell und dunkel, mit den Farben der HTML-Datei und denen von VS Code („Light Modern“, „Dark Modern“), auch in den Schaltbildern.
   Textfarbe × Deckkraft gegen den Hintergrund aus einem Bild ohne Text. Braucht numpy und Pillow.
   node build.mjs && python3 test/kontrast.py [andere.html]"""
import io, os, re, sys
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); URL = 'file://' + os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'dist', 'machinula.html'))
FIX = os.path.join(HERE, '..', '..', 'vscode-extension', 'test', 'fixtures')
MODERN = {'light': '--vscode-foreground:#3b3b3b;--vscode-descriptionForeground:#3b3b3b;--vscode-errorForeground:#f85149;--vscode-editor-background:#ffffff;--vscode-editor-stackFrameHighlightBackground:#ffff6673;--vscode-dropdown-foreground:#3b3b3b;--vscode-input-foreground:#3b3b3b;',
          'dark': '--vscode-foreground:#cccccc;--vscode-descriptionForeground:#9d9d9d;--vscode-errorForeground:#f85149;--vscode-editor-background:#1f1f1f;--vscode-editor-stackFrameHighlightBackground:#ffff0033;--vscode-dropdown-background:#313131;--vscode-dropdown-foreground:#cccccc;--vscode-input-background:#313131;--vscode-input-foreground:#cccccc;'}
# [x, y, Breite, Höhe, Farbe, Deckkraft, Name, Text, Schriftgröße, Stärke] aller sichtbaren Texte in `wo`
TEXTE = '''(wo) => { const out = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const kette = (e) => { let a = 1; for (; e && e.nodeType === 1; e = e.parentElement) a *= parseFloat(getComputedStyle(e).opacity); return a; };
  const name = (e) => { const p = []; for (let x = e, i = 0; x && x !== document.body && i < 4; x = x.parentElement, i++) { p.unshift(x.tagName.toLowerCase() + (x.id && !/\\d/.test(x.id) ? '#' + x.id : '') + [...x.classList].map((c) => '.' + c).join('')); if (x.id) break; } return p.join(' > '); };
  while (w.nextNode()) { const n = w.currentNode, t = n.data.trim(), e = n.parentElement;
    if (!t || !e || !e.closest(wo) || e.closest('script,style,option,[hidden],button:disabled,select:disabled,input:disabled')) continue;
    const r = document.createRange(); r.selectNodeContents(n); const q = r.getBoundingClientRect(); if (q.width < 2 || q.height < 4 || q.left < 0 || q.top < 0 || q.right > innerWidth || q.bottom > innerHeight) continue;
    const s = getComputedStyle(e), svg = !!e.ownerSVGElement, o = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
    if (s.visibility !== 'visible' || !svg && !(o && (o === e || e.contains(o) || o.contains(e)))) continue;
    out.push([Math.round(q.left), Math.round(q.top), Math.round(q.width), Math.round(q.height), svg ? s.fill : s.color, kette(e) * (svg ? parseFloat(s.fillOpacity) : 1), name(e), t.slice(0, 40), parseFloat(s.fontSize), Number(s.fontWeight)]); }
  for (const e of document.querySelectorAll(':is(' + wo + ') select:not(:disabled)')) { const q = e.getBoundingClientRect(), s = getComputedStyle(e); if (q.width > 2 && q.bottom < innerHeight && q.top >= 0) out.push([Math.round(q.left) + 3, Math.round(q.top) + 3, Math.round(q.width) - 6, Math.round(q.height) - 6, s.color, kette(e), name(e), e.selectedOptions[0]?.text || '', parseFloat(s.fontSize), Number(s.fontWeight)]); }
  return out; }'''
OHNE_TEXT = '''() => { const s = new CSSStyleSheet(); s.replaceSync('*{transition:none!important} :not(rect):not(circle):not(path):not(polygon):not(ellipse):not(line){color:transparent!important;-webkit-text-fill-color:transparent!important} svg text, svg tspan{fill:transparent!important;stroke:transparent!important}'); document.adoptedStyleSheets = [...document.adoptedStyleSheets, s]; }'''
def hell(c):
    c = np.asarray(c, float) / 255; return float(np.dot(np.where(c <= .03928, c / 12.92, ((c + .055) / 1.055) ** 2.4), [.2126, .7152, .0722]))
def farbe(s):
    z = [float(x) for x in re.findall(r'[\d.]+', s)]; a = z[3] if len(z) > 3 else 1
    return ([v * 255 for v in z[:3]] if s.startswith('color(') else z[:3]), a
funde = {}
def messen(g, was, wo):
    g.wait_for_timeout(100); liste = g.evaluate(TEXTE, wo); g.evaluate(OHNE_TEXT); bild = np.asarray(Image.open(io.BytesIO(g.screenshot())).convert('RGB'))
    g.evaluate('() => { document.adoptedStyleSheets = document.adoptedStyleSheets.slice(0, -1); }')
    for x, y, w, h, f, a, name, text, groesse, dicke in liste:
        werte, zahl = np.unique(bild[y:y + h, x:x + w].reshape(-1, 3), axis=0, return_counts=True)
        if not len(werte) or not re.match('rgb|color', f): continue
        grund = werte[zahl.argmax()].astype(float); c, aa = farbe(f); vorn = np.array(c) * a * aa + grund * (1 - a * aa); u, v = sorted((hell(vorn), hell(grund)), reverse=True)
        k = (u + .05) / (v + .05); soll = 3 if groesse >= 24 or groesse >= 18.66 and dicke >= 700 else 4.5; alt = funde.get(name)
        if alt is None or k - soll < alt[0] - alt[1]: funde[name] = (k, soll, text, was)
def laden(g, elf):
    if g.is_hidden('#load'): g.click('#more-btn')
    with g.expect_file_chooser() as fc: g.click('#load')
    fc.value.set_files(os.path.join(FIX, elf)); g.wait_for_timeout(300)
fehler = 0
with sync_playwright() as p:
    b = p.chromium.launch()
    for schema in ('light', 'dark'):
        for vscode in (False, True):
            was = f'{schema}{" VS Code" if vscode else ""}'; errs = []; g = b.new_context(viewport={'width': 1400, 'height': 1600}, color_scheme=schema).new_page()
            g.on('pageerror', lambda e: errs.append(str(e))); g.goto(URL); g.wait_for_selector('#st-page')
            if vscode: g.evaluate('(v) => { document.body.style.cssText += ";" + v; }', MODERN[schema])
            g.select_option('#scenario', 'bahnuebergang'); g.click('#more-btn'); messen(g, f'{was} Programm-Menü', '#hx'); g.click('#solution'); g.wait_for_timeout(300)
            g.click('#start'); g.wait_for_timeout(800); g.click('#start'); g.wait_for_timeout(150); g.click('#st-pill'); messen(g, f'{was} Zustand', '#hx'); g.keyboard.press('Escape')
            g.click('#nav-cpu')
            for sub in ('code', 'mem', 'stack'): g.click(f'#sub-{sub}-btn'); g.wait_for_timeout(250); messen(g, f'{was} {sub}', '#main, nav.side')
            g.click('#sub-pipe-btn'); g.wait_for_timeout(200); gesehen = set()
            for takt in range(46):                      # Wartetakte, verworfene Befehle, Weiterleitungen; ab Takt 23 das ausführliche Schaltbild
                g.click('#p-clk'); g.wait_for_timeout(50)
                if takt == 23: g.click('#p-full')
                z = g.evaluate('[...document.querySelectorAll(".pcard, .pev li, td.c-x, td.c-stall")].map((e) => e.className).join("|") + document.getElementById("p-full").className')
                if z not in gesehen: gesehen.add(z); messen(g, f'{was} Pipeline', '#main')
            g.click('#nav-sketch'); laden(g, 'haenger.elf'); g.click('#start'); g.wait_for_timeout(300)
            if g.evaluate('document.getElementById("con-wrap").classList.contains("closed")'): g.click('#con-tog')
            g.fill('#con-text', 'b'); g.keyboard.press('Enter'); g.wait_for_selector('#crash:visible'); messen(g, f'{was} Hängt', '#hx, #con-wrap')
            if errs: fehler += 1; print('  FEHLER', was, errs[:3])
            if len(gesehen) < 20: fehler += 1; print('  FEHLER', was, 'nur', len(gesehen), 'Zustände der Pipeline gesehen')
            g.context.close()
    b.close()
for name, (k, soll, text, was) in sorted(funde.items(), key=lambda x: x[1][0]):
    if k < soll - .005: fehler += 1; print(f'  FEHLER {k:.2f} : 1 statt {soll} – {name} „{text}“ ({was})')
if len(funde) < 100: fehler += 1; print('  FEHLER nur', len(funde), 'Textarten gefunden')
print(f'{len(funde)} Textarten, kleinster Kontrast {min(v[0] for v in funde.values()):.2f} : 1,', f'{fehler} Fehler' if fehler else 'alles ok'); sys.exit(1 if fehler else 0)
