# Konsolen-Bereich im Headless-Chromium: echte Snapshots einspielen, Text und Leeren prüfen.
import json, os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
snaps = json.load(open(os.path.join(OUT, 'console-snaps.json')))
errors, fails = [], []
def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

with sync_playwright() as p:
    b = p.chromium.launch()
    for theme in ('dark', 'light'):
        pg = b.new_page(viewport={'width': 980, 'height': 980})
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errors.append(m.text[:90]) if m.type == 'error' else None)
        pg.goto('file://' + os.path.join(OUT, f'page_{theme}.html'))
        pg.select_option('#scenario', 'ampel-schleife')
        check(pg.inner_text('#con-out') == '', f'[{theme}] Konsole anfangs leer')
        for s in snaps:
            pg.evaluate('s => window.postMessage({type:"state", snapshot:s, file:"ampel.elf", speedValue:"20"}, "*")', s)
        pg.wait_for_timeout(300)
        # seit 0.20.0 öffnet sich die Konsole nicht mehr selbst
        check(pg.get_attribute('#con-tog', 'aria-expanded') == 'false' and pg.is_hidden('#con-out'), f'[{theme}] Konsole bleibt eingeklappt')
        pg.click('#con-tog'); pg.wait_for_timeout(50)
        t = pg.inner_text('#con-out')
        check('Ampel: Rot (Ruhezustand)' in t and 'Auto erkannt' in t and 'Gruen' in t and 'Zyklus beendet' in t, f'[{theme}] Text vollständig')
        check(t.count('\n') >= 7, f'[{theme}] Zeilenumbrüche erhalten ({t.count(chr(10))})')
        check('USART' not in t, f'[{theme}] keine USART-Marken bei nur einer Schnittstelle')
        pg.screenshot(path=os.path.join(OUT, f'console_{theme}.png'), full_page=True)
        # Wiederholtes Einspielen derselben Snapshots darf nichts verdoppeln
        for s in snaps[-20:]:
            pg.evaluate('s => window.postMessage({type:"state", snapshot:s, file:"ampel.elf", speedValue:"20"}, "*")', s)
        pg.wait_for_timeout(200)
        check(pg.inner_text('#con-out') == t, f'[{theme}] keine Doppelungen')
        pg.click('#con-clear')
        check(pg.inner_text('#con-out') == '', f'[{theme}] Leeren funktioniert')
        pg.close()
    b.close()
print('Konsole/Seitenfehler:', errors if errors else 'keine')
print('FEHLER:' if fails or errors else 'ALLES OK', fails)
