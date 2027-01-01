"""Schmale Fenster (seit 0.31.1): In keinem Bereich ist die Seite breiter als das Fenster, breite Tabellen rollen in ihrem Kasten.
   VS Code neben dem Code hat oft nur 500 bis 700 px, ein Handy 320 bis 390 px (dort ist die Leiste eingeklappt).
   node build.mjs && python3 test/schmal.py [chromium firefox webkit]"""
import os, sys
from playwright.sync_api import sync_playwright
URL = 'file://' + os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dist', 'machinula.html')
FIX = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'vscode-extension', 'test', 'fixtures', 'gesperrt.elf')
BEREICHE = [('nav-start', ()), ('nav-timing', ()), ('nav-pins', ()), ('nav-timer', ()), ('nav-cpu', ('sub-code-btn', 'sub-mem-btn', 'sub-stack-btn', 'sub-pipe-btn'))]
GROESSEN = [(320, 640, False), (390, 780, False), (520, 800, False), (600, 900, True), (700, 900, True), (768, 1024, True), (860, 600, True), (1024, 768, True)]
# Tabellen der Timer-Rechner: nicht über den Rand ihres Kastens (dort lag sonst der nächste), es sei denn, der Kasten rollt
RAGT = '''() => [...document.querySelectorAll('.tmcard table')].some((t) => { const k = t.closest('.tmcalc') || t.closest('.tmcard');
  return t.getClientRects().length && getComputedStyle(k).overflowX === 'visible' && t.getBoundingClientRect().right > k.getBoundingClientRect().right + 1; })'''
# Zahlen der Zeitachse in „Signale“ (seit 0.32.0): die oberste Zeile der Achse, keine zwei überlappen, mindestens zwei sind da
ACHSE = '''() => { const b = [...document.querySelectorAll('#timing text.tx')].map((e) => e.getBoundingClientRect()), y = Math.min(...b.map((r) => r.top)), z = b.filter((r) => Math.abs(r.top - y) < 2).sort((p, q) => p.left - q.left);
  return z.length > 1 && !z.some((r, i) => i && r.left < z[i - 1].right + 1); }'''
def achse(g, was):
    global bad, n
    for i in range(g.evaluate('document.getElementById("t-win").options.length')):
        n += 1; w = g.evaluate('(i) => { const s = document.getElementById("t-win"); s.selectedIndex = i; s.dispatchEvent(new Event("change", { bubbles: true })); return s.options[i].text; }', i); g.wait_for_timeout(50)
        if not g.evaluate(ACHSE): bad += 1; print(f'  FEHLER {was}, Zeitfenster {w}: Zahlen der Zeitachse überlappen')
    g.select_option('#t-win', '5')
# Kopfleiste (seit 0.32.0): Kein Knopf überdeckt einen anderen, bricht um oder steht über dem Rand, mit „Eigenes Programm“ und mit „Musterlösung“
KOPF = '''() => { const k = [...document.querySelectorAll('#hx button, #hx select')].filter((e) => e.getClientRects().length && !e.closest('.moremenu')).map((e) => e.getBoundingClientRect());
  return document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#hx button')].every((e) => e.closest('.moremenu') || e.getBoundingClientRect().height < 34) && k.every((r) => r.left >= 0 && r.right <= innerWidth + .5) && !k.some((r, i) => k.some((q, j) => j > i && r.left < q.right - 1 && q.left < r.right - 1 && r.top < q.bottom - 1 && q.top < r.bottom - 1)); }'''
KOPFBREITEN = [313, *range(320, 1300, 30), 374, 375, 499, 501, 699, 701, 959, 961, 999, 1001, 1099, 1101, 1440, 1920]
PLATZ = "[Math.round(document.getElementById('hx').getBoundingClientRect().height), Math.round(document.getElementById('start').getBoundingClientRect().left)]"
BILD = '() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))'      # zwei Bilder abwarten: Das neue Fenstermaß gilt
KLICK = '(s) => document.querySelector(s).click()'
MENUES = (('Programm', '#more-btn', '#more-menu'), ('geteilt', '#split-btn', '#split-menu'), ('Zustand', '#st-pill', '#st-pop'))
def kopf(b, name):
    """Kopfleiste bei allen Breiten, geladen, laufend und angehalten: nichts überdeckt sich, Start/Pause bleibt am selben Platz und die Leiste gleich hoch,
       jedes Menü ganz im Fenster. 313 px: VS Code bei 1280 px mit Dateiliste, Code und Chat."""
    global bad, n
    errs = []; gross = {'width': 1366, 'height': 800}; g = b.new_context(viewport=gross).new_page(); g.on('pageerror', lambda e: errs.append(str(e))); g.goto(URL); g.wait_for_selector('#st-page')
    def fehler(t):
        global bad
        bad += 1; print(f'  FEHLER {name} {sprache} {w} px, {prog}, {zustand}: {t}')
    for sprache in ('de', 'en'):
        if sprache == 'en': g.click('#nav-lang')
        for prog in ('Eigenes Programm', 'Musterlösung'):
            g.select_option('#scenario', 'ampel-schleife-7seg')
            if g.is_hidden('#load'): g.click('#more-btn')
            if prog == 'Musterlösung': g.click('#solution')
            else:
                with g.expect_file_chooser() as fc: g.click('#load')
                fc.value.set_files(FIX)
            g.wait_for_timeout(300); platz = {}
            for zustand in ('geladen', 'läuft', 'angehalten'):
                if zustand != 'geladen': g.click('#start'); g.wait_for_timeout(250)
                for w in KOPFBREITEN:
                    n += 1; g.set_viewport_size({'width': w, 'height': 800}); g.evaluate(BILD); x = tuple(g.evaluate(PLATZ))
                    if not g.evaluate(KOPF): fehler('Tasten überdecken sich, brechen um oder stehen über')
                    if platz.setdefault(w, x) != x: fehler(f'Höhe und Platz von Start {platz[w]} → {x}')
                    if zustand != 'läuft' or prog != 'Eigenes Programm': continue
                    for was, knopf, menue in MENUES:
                        n += 1; g.evaluate(KLICK, knopf); r = g.evaluate('(s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.width > 0, Math.round(r.left), Math.round(r.right), document.documentElement.scrollWidth]; }', menue); g.evaluate(KLICK, knopf)
                        if not r[0] or r[1] < 0 or r[2] > w or r[3] > w: fehler(f'Menü {was} nicht ganz im Fenster {r}')
                g.set_viewport_size(gross); g.wait_for_timeout(60)
    if errs: bad += 1; print('  FEHLER', name, errs)
    g.context.close()
bad = n = 0
def pruefe(g, w, was):
    global bad, n
    n += 1; sw = g.evaluate('document.documentElement.scrollWidth')
    if sw > w: bad += 1; print(f'  FEHLER {was}: {sw} px breit')
with sync_playwright() as p:
    for name in sys.argv[1:] or ['chromium']:
        b = getattr(p, name).launch(); vorher = bad
        for sprache in ('de', 'en'):
            for w, h, offen in GROESSEN:
                errs = []; g = b.new_context(viewport={'width': w, 'height': h}).new_page(); g.on('pageerror', lambda e: errs.append(str(e)))
                g.goto(URL); g.wait_for_selector('#st-page')
                if g.evaluate('document.querySelector(".shell").classList.contains("mini")') == offen: g.click('#nav-fold')
                if sprache == 'en': g.click('#nav-lang')
                tag = f'{name} {sprache} {w} px'
                for i in g.evaluate('[...document.querySelectorAll("#scenario option")].map((o) => o.value).filter((v) => !v.startsWith("aufbau"))'):
                    g.select_option('#scenario', i); g.wait_for_timeout(120); pruefe(g, w, f'{tag} {i}')
                g.select_option('#scenario', 'bahnuebergang'); g.click('#more-btn'); g.click('#solution'); g.wait_for_timeout(300); g.click('#start'); g.wait_for_timeout(400)
                g.click('#nav-sketch')      # offene Konsole: Titel, Zeichenzahl und „Leeren“ passen neben die Leiste
                if g.evaluate('document.getElementById("con-wrap").classList.contains("closed")'): g.click('#con-tog')
                pruefe(g, w, f'{tag} Konsole')
                for nav, unter in BEREICHE:
                    g.click('#' + nav)
                    for u in unter or (None,):
                        if u: g.click('#' + u)
                        g.evaluate('document.querySelectorAll(".tmfold:not(.open) .tmfb").forEach((x) => x.click())'); g.wait_for_timeout(200); pruefe(g, w, f'{tag} {u or nav}')
                        if nav == 'nav-timer' and g.evaluate(RAGT): bad += 1; print(f'  FEHLER {tag} Timer: Eine Tabelle ragt aus ihrem Kasten')
                g.click('#nav-timing'); achse(g, f'{tag} Signale')
                if w > 700 and sprache == 'de': g.click('#nav-sketch'); g.click('#split-btn'); g.click('#split-menu [data-split=timing]'); g.wait_for_timeout(250); pruefe(g, w, f'{tag} geteilt'); achse(g, f'{tag} geteilt'); g.click('#split-close')
                if errs: bad += 1; print(f'  FEHLER {tag}', errs)
                g.context.close()
        kopf(b, name)
        print(f'{name}: {"alles ok" if bad == vorher else str(bad - vorher) + " Fehler"}'); b.close()
print(f'{n} Ansichten, {bad} Fehler' if bad else f'alles ok ({n} Ansichten)'); sys.exit(1 if bad else 0)
