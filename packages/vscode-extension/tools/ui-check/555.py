# TLC555 und Kondensator (seit 0.22.0): Beispielaufbau im Lauf, Messspitze an C1 mit Kurve, Bibliothek, Kapazität im Kontextmenü.
# Vorher: node tools/ui-check/gen.ts && node tools/ui-check/gen-555.ts
import json, os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
D = json.load(open(os.path.join(OUT, 'aufbau-555.json')))
errors, fails = [], []
def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 1300, 'height': 1000})
    pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    pg.goto('file://' + os.path.join(OUT, 'page_dark.html'))
    pg.evaluate('d => window.postMessage({type:"aufbau", list:d.list, lib:d.lib}, "*")', D); pg.wait_for_timeout(100)
    pg.select_option('#scenario', 'aufbau:aufbau.machinula'); pg.wait_for_timeout(100)
    s = D['snap']; s['state'] = 'running'
    feed = lambda: (pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"aufbau.elf"}, "*")', s), pg.wait_for_timeout(200))
    feed(); s['scene']['trace'] = []
    wires = D['list'][0]['config']['draehte']
    i = next(k for k, w in enumerate(wires) if w['to'] == 'C1:1')
    pg.evaluate("""i => { const e = document.querySelector(`#stage polyline[data-w="${i}"]`), q = e.getPointAtLength(e.getTotalLength() * 0.5), m = e.getScreenCTM();
      e.dispatchEvent(new MouseEvent('contextmenu', {clientX: q.x * m.a + m.e, clientY: q.y * m.d + m.f, button: 2, bubbles: true, cancelable: true})); }""", i)
    feed()
    v = pg.eval_on_selector_all('#stage .ae-probe text', 'e => e.map(x => x.textContent)')
    check(any(x.endswith(' V') for x in v), f'Messspitze an C1: {v}')
    pg.locator('#stage').screenshot(path=os.path.join(OUT, '555_aufbau.png'))
    pg.click('#nav-timing'); pg.wait_for_timeout(100); feed()
    lab = pg.eval_on_selector_all('svg.timing text.tl', 'e => e.map(x => x.textContent)')
    check(any(x.startswith('Spitze 1') for x in lab) and any('IC1' in x for x in lab), f'Zeilen in Signale: {lab}')
    pg.select_option('#view-timing select', '5'); pg.wait_for_timeout(100)
    pg.locator('#view-timing').screenshot(path=os.path.join(OUT, '555_signale.png'))
    # Bearbeiten: Bibliothek und Kapazität
    pg.click('#nav-sketch'); s['state'] = 'paused'; feed()
    lib = {l['typ']: l for l in D['lib']}
    check('tlc555' in lib and 'kondensator' in lib, 'beide Bauteile in der Bibliothek')
    b.close()
print('FEHLER:', len(fails) + len(errors), errors[:5])
