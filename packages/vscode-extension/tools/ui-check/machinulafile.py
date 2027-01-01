# Karte im Tab einer .machinula-Datei (seit 0.18.1): Knöpfe senden die richtigen Befehle, fehlerhafte Datei nur „Als Text“.
# Vorher: node tools/ui-check/gen-machinulafile.ts D. Aufruf: M0_UI=D python3 tools/ui-check/machinulafile.py
import os, tempfile
from playwright.sync_api import sync_playwright
OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
fails = 0
def check(ok, msg):
    global fails
    print(('ok   ' if ok else 'FAIL ') + msg)
    if not ok: fails += 1
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 800, 'height': 500})
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + os.path.join(OUT, 'machinulafile_ok.html'))
    check(pg.locator('h1').inner_text().endswith('Blinkly mit LED an D13'), 'Titel aus der Datei')
    check('LED1 (LED)' in pg.inner_text('body') and 'Drähte: 4' in pg.inner_text('body'), 'Bauteile und Drähte')
    pg.click('#show'); pg.click('#text')
    check(pg.evaluate('window.sent') == [{'cmd': 'show'}, {'cmd': 'text'}], 'Knöpfe senden show und text')
    pg.keyboard.press('Shift+Tab'); pg.keyboard.press('Enter')
    check(pg.evaluate('window.sent.length') == 3, 'Knöpfe mit der Tastatur bedienbar')
    pg.goto('file://' + os.path.join(OUT, 'machinulafile_bad.html'))
    check(pg.locator('#show').count() == 0 and pg.locator('#text').count() == 1, 'fehlerhafte Datei: nur „Als Text bearbeiten“')
    check('kein gültiger Versuchsaufbau' in pg.inner_text('body'), 'fehlerhafte Datei: Meldung')
    check(not errs, 'keine Skriptfehler ' + str(errs[:2]))
    b.close()
print('FEHLER', fails)
