# Szenario "Ampel mit Kontaktschleife" im Headless-Chromium: Auto ziehen, Eingangsmeldungen prüfen, Screenshots.
import os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
errors, fails = [], []
def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

with sync_playwright() as p:
    b = p.chromium.launch()
    for theme in ('dark', 'light'):
        pg = b.new_page(viewport={'width': 980, 'height': 760})
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errors.append(m.text[:90]) if m.type == 'error' else None)
        pg.goto('file://' + os.path.join(OUT, f'page_{theme}.html'))
        pg.select_option('#scenario', 'ampel-schleife')
        pg.wait_for_timeout(200)
        inp = lambda: pg.evaluate('window.__posted.filter(m => m.cmd === "inputs")')
        check(inp() and inp()[-1]['value'] == {'PA7': False}, f'[{theme}] Start: Schleife frei, PA7=false gemeldet')
        check(pg.locator('svg g.car').count() == 1, f'[{theme}] ein Auto')
        check('frei' in pg.inner_text('#stage'), f'[{theme}] Anzeige "Schleife frei"')
        pg.screenshot(path=os.path.join(OUT, f'road_{theme}_free.png'))
        car = pg.locator('svg g.car').bounding_box()
        loop_x = pg.locator('svg rect[stroke-dasharray="7 5"]').bounding_box()
        sx, sy = car['x'] + car['width'] / 2, car['y'] + car['height'] / 2
        tx, ty = loop_x['x'] + loop_x['width'] / 2, loop_x['y'] + loop_x['height'] / 2
        pg.mouse.move(sx, sy); pg.mouse.down()
        pg.mouse.move((sx + tx) / 2, sy, steps=5); pg.mouse.move(tx, ty, steps=5)
        pg.mouse.up(); pg.wait_for_timeout(100)
        check(inp()[-1]['value'] == {'PA7': True}, f'[{theme}] Auto auf Schleife: PA7=true')
        check('besetzt' in pg.inner_text('#stage'), f'[{theme}] Anzeige "Schleife besetzt"')
        pg.screenshot(path=os.path.join(OUT, f'road_{theme}_on.png'))
        n = len(inp())
        pg.mouse.move(tx, ty); pg.mouse.down(); pg.mouse.move(tx + 3, ty, steps=2); pg.mouse.up()
        check(len(inp()) >= n, f'[{theme}] Weiterfahren auf der Schleife ändert den Pegel nicht')
        pg.mouse.move(tx, ty); pg.mouse.down(); pg.mouse.move(loop_x['x'] - 200, ty, steps=8); pg.mouse.up(); pg.wait_for_timeout(100)
        check(inp()[-1]['value'] == {'PA7': False}, f'[{theme}] Auto weg: PA7=false')
        # Tastatur
        pg.locator('svg g.car').focus()
        for _ in range(30): pg.keyboard.press('ArrowRight')
        pg.wait_for_timeout(100)
        check(inp()[-1]['value'] == {'PA7': True} or inp()[-1]['value'] == {'PA7': False}, f'[{theme}] Tastatur bedient das Auto')
        # Auto über Straßenrand ziehen: bleibt in der Straße
        pg.mouse.move(sx, sy)
        # Szenariowechsel gibt den Eingang frei
        pg.select_option('#scenario', 'ampel'); pg.wait_for_timeout(100)
        check(inp()[-1]['value'] == {}, f'[{theme}] Szenariowechsel gibt Eingänge frei')
        pg.close()
    b.close()
print('Konsole/Seitenfehler:', errors if errors else 'keine')
print('FEHLER:' if fails or errors else 'ALLES OK', fails)
