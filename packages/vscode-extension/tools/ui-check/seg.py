# Szenario "Ampel mit Kontaktschleife und 7-Segment-Anzeige": Spur, Segmente, Screenshots.
import json, os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
errors, fails = [], []
def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

BASE = json.load(open(os.path.join(OUT, 'console-snaps.json')))[-1]  # echter Snapshot als Gerüst
DIGITS = {'-': 0x40, '0': 0x3f, '3': 0x4f, '5': 0x6d}
def state(pg, digit, red=False, yellow=False, green=False):
    outs = {('PB%d' % i): bool(DIGITS[digit] >> i & 1) for i in range(7)}
    outs.update({'PA11': red, 'PA1': yellow, 'PA6': green})
    snap = dict(BASE); snap['outputs'] = outs; snap['timing'] = None; snap['console'] = None
    pg.evaluate('s => window.postMessage({type:"state", snapshot:s, file:"x.elf"}, "*")', snap)
    pg.wait_for_timeout(120)

def lit_segments(pg):
    return pg.evaluate('''() => Array.from(document.querySelectorAll('#stage svg polygon')).map(p => p.getAttribute('opacity')).map(o => Number(o) === 1)''')

with sync_playwright() as p:
    b = p.chromium.launch()
    for theme in ('dark', 'light'):
        pg = b.new_page(viewport={'width': 980, 'height': 900})
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errors.append(m.text[:90]) if m.type == 'error' else None)
        pg.goto('file://' + os.path.join(OUT, f'page_{theme}.html'))
        pg.select_option('#scenario', 'ampel-schleife-7seg')
        pg.wait_for_timeout(200)
        check(pg.locator('#stage svg polygon').count() == 14, f'[{theme}] 7 Segmente (dim + lit)')
        for d, want in (('-', [6]), ('0', [0, 1, 2, 3, 4, 5]), ('3', [0, 1, 2, 3, 6]), ('5', [0, 2, 3, 5, 6])):
            state(pg, d, red=(d == '5'), green=False)
            lit = lit_segments(pg)[1::2]
            on = [i for i, v in enumerate(lit) if v]
            check(on == want, f'[{theme}] Ziffer {d}: leuchtende Segmente {on}')
        state(pg, '3', red=True)
        pg.screenshot(path=os.path.join(OUT, f'seg_{theme}.png'), full_page=True)
        # Spur: Auto lässt sich nicht in die linke (obere) Spur ziehen
        car = pg.locator('svg g.car').bounding_box()
        road_line = pg.locator('svg path[stroke-dasharray="16 14"]').bounding_box()
        cx, cy = car['x'] + car['width'] / 2, car['y'] + car['height'] / 2
        pg.mouse.move(cx, cy); pg.mouse.down(); pg.mouse.move(cx + 60, road_line['y'] - 120, steps=8); pg.mouse.up()
        car2 = pg.locator('svg g.car').bounding_box()
        check(car2['y'] >= road_line['y'] - 0.5, f'[{theme}] Auto bleibt unterhalb der Mittellinie ({car2["y"]:.1f} >= {road_line["y"]:.1f})')
        loop = pg.locator('svg rect[stroke-dasharray="7 5"]').bounding_box()
        check(loop['y'] >= road_line['y'] - 0.5, f'[{theme}] Schleife liegt in der Spur des Autos')
        pg.mouse.move(car2['x'] + 20, car2['y'] + 10); pg.mouse.down()
        pg.mouse.move(loop['x'] + loop['width'] / 2, loop['y'] + loop['height'] / 2, steps=10); pg.mouse.up(); pg.wait_for_timeout(100)
        sent = pg.evaluate('window.__posted.filter(m => m.cmd === "inputs")')
        check(sent[-1]['value'] == {'PA7': True}, f'[{theme}] Auto auf Schleife: PA7=true')
        pg.close()
    b.close()
print('Konsole/Seitenfehler:', errors if errors else 'keine')
print('FEHLER:' if fails or errors else 'ALLES OK', fails)
