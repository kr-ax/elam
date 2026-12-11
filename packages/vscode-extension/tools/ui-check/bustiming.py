# Timing-Diagramm mit Bussignalen (seit 0.13.4): Zeitfenster 100/200/500 µs, µs-Achse, AF-Namen an den Zeilen.
# Aufruf: node tools/ui-check/gen.ts /tmp/m0-ui && node tools/ui-check/gen-bustiming.ts /tmp/m0-ui && M0_UI=/tmp/m0-ui python3 tools/ui-check/bustiming.py
import os, json, re, tempfile
from playwright.sync_api import sync_playwright
OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
snaps = json.load(open(os.path.join(OUT, 'bustiming-seq.json')))
fails = []
def check(ok, msg):
    if not ok: fails.append(msg)
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    for theme in ['dark', 'light']:
        pg = b.new_page(viewport={'width': 1100, 'height': 900})
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.goto('file://' + os.path.join(OUT, f'page_{theme}.html'))
        pg.select_option('#scenario', 'i2c-ampel'); pg.click('#nav-timing'); pg.wait_for_timeout(100)
        for s in snaps: pg.evaluate("m => window.postMessage(m, '*')", {'type': 'state', 'snapshot': s, 'file': 'test-i2c.elf', 'speedValue': '1'})
        pg.wait_for_timeout(300)
        opts = pg.eval_on_selector_all('#t-win option', 'e => e.map(o => o.textContent)')
        check(opts[:7] == ['10 µs', '20 µs', '50 µs', '100 µs', '200 µs', '500 µs', '1 ms'], 'Fenster: %r' % opts[:7])
        labels = pg.eval_on_selector_all('#timing text.tl', 'e => e.map(t => t.textContent)')
        check('PB8 · I2C1_SCL' in labels and 'PB9 · I2C1_SDA' in labels, 'Zeilen: %r' % labels)
        for win, step in [('0.0001', 10), ('0.0002', 20), ('0.0005', 50)]:
            pg.select_option('#t-win', win); pg.wait_for_timeout(100)
            pg.click('#t-last'); pg.wait_for_timeout(150)
            ticks = pg.eval_on_selector_all('#timing text.tx', 'e => e.map(t => t.textContent)')
            nums = [int(m.group(1)) for t in ticks for m in [re.match(r'^\+?(-?\d+) µs$', t)] if m]
            check(len(nums) >= 5 and all(n % step == 0 for n in nums) and nums[1] - nums[0] == step, f'{win}: Achse {ticks}')
            check(any('0 µs =' in t for t in ticks), f'{win}: Achsentitel fehlt')
            # SCL-Flanken im Fenster sichtbar und unterscheidbar: Pfad der SCL-Zeile hat viele Ecken
            d = pg.eval_on_selector_all('#timing path.tw', 'e => e.map(p => p.getAttribute("d"))')
            scl = d[labels.index('PB8 · I2C1_SCL')] if 'PB8 · I2C1_SCL' in labels else ''
            xs = sorted(set(float(x) for x in re.findall(r'L([\d.]+) ', scl)))
            gaps = [b2 - a for a, b2 in zip(xs, xs[1:])]
            check(len(xs) > 10, f'{win}: zu wenige SCL-Flanken ({len(xs)})')
            if win != '0.0005': check(min(gaps) > 8, f'{win}: SCL-Flanken zu eng ({min(gaps) if gaps else None} px)')
        pg.screenshot(path=os.path.join(OUT, f'bustiming_{theme}.png'), full_page=True)
        pg.close()
    check(not errs, 'Fehler: %r' % errs)
    b.close()
print('\n'.join(fails) if fails else 'FERTIG alles ok')
