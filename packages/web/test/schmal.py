"""Schmale Fenster (seit 0.31.1): In keinem Bereich ist die Seite breiter als das Fenster, breite Tabellen rollen in ihrem Kasten.
   VS Code neben dem Code hat oft nur 500 bis 700 px, ein Handy 320 bis 390 px (dort ist die Leiste eingeklappt).
   node build.mjs && python3 test/schmal.py [chromium firefox webkit]"""
import os, sys
from playwright.sync_api import sync_playwright
URL = 'file://' + os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dist', 'elam.html')
BEREICHE = [('nav-start', ()), ('nav-timing', ()), ('nav-pins', ()), ('nav-timer', ()), ('nav-cpu', ('sub-code-btn', 'sub-mem-btn', 'sub-stack-btn', 'sub-pipe-btn'))]
GROESSEN = [(320, 640, False), (390, 780, False), (520, 800, False), (600, 900, True), (700, 900, True), (768, 1024, True), (860, 600, True), (1024, 768, True)]
# Tabellen der Timer-Rechner: nicht über den Rand ihres Kastens (dort lag sonst der nächste), es sei denn, der Kasten rollt
RAGT = '''() => [...document.querySelectorAll('.tmcard table')].some((t) => { const k = t.closest('.tmcalc') || t.closest('.tmcard');
  return t.getClientRects().length && getComputedStyle(k).overflowX === 'visible' && t.getBoundingClientRect().right > k.getBoundingClientRect().right + 1; })'''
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
                if errs: bad += 1; print(f'  FEHLER {tag}', errs)
                g.context.close()
        print(f'{name}: {"alles ok" if bad == vorher else str(bad - vorher) + " Fehler"}'); b.close()
print(f'{n} Ansichten, {bad} Fehler' if bad else f'alles ok ({n} Ansichten)'); sys.exit(1 if bad else 0)
