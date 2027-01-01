# Messspitzen (seit 0.22.0): Rechtsklick auf Leitung im Lauf → Spitze mit Wertschild, Zeile „Spitze n“ als Kurve in Signale,
# Eingänge mit Bauteil beschriftet, Strom in der Wertanzeige (seit 0.23.0). Vorher: node tools/ui-check/gen.ts && node tools/ui-check/gen-aufbau.ts
import json, math, os, tempfile, copy
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
D = json.load(open(os.path.join(OUT, 'aufbau-data.json')))
errors, fails = [], []
def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

HZ = 48_000_000
s = copy.deepcopy(D['snaps']['pressed'])
s['state'] = 'running'; s['cycles'] = 20 * HZ; s['simSeconds'] = 20.0
sc = s['scene']
A, B = sc['netOf']['P1:S'], sc['netOf']['R2:2']   # Poti-Schleifer (analog), LED-Netz
tr = []
for k in range(0, 2001):                          # Ladekurve ab 4 s, Entladen ab 12 s (tau = 2 s)
    t = k * 0.01
    v = 0 if t < 4 else 3.3 * (1 - math.exp(-(t - 4) / 2)) if t < 12 else 3.3 * (1 - math.exp(-4)) * math.exp(-(t - 12) / 2)
    tr += [round(t * HZ), A, round(v, 3)]
for k in range(0, 10): tr += [k * 2 * HZ, B, 2.17 if k % 2 else 0.0]
sc['trace'] = tr; sc['traceEpoch'] = 1
s['timing'] = {'clockHz': HZ, 'epoch': 1, 'dropped': 0, 'bus': None, 'used': ['PB2', 'PB14'],
               'events': [[1, 0, 'PB2', 0], [2, 0, 'PB14', 1], [3, 3 * HZ, 'PB14', 0], [4, 3 * HZ, 'PB2', 1], [5, 9 * HZ, 'PB14', 1], [6, 9 * HZ, 'PB2', 0]]}

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 1300, 'height': 1000})
    pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    pg.goto('file://' + os.path.join(OUT, 'page_dark.html'))
    pg.evaluate('d => window.postMessage({type:"aufbau", list:d.list, lib:d.lib}, "*")', D); pg.wait_for_timeout(100)
    pg.select_option('#scenario', 'aufbau:aufbau.machinula'); pg.wait_for_timeout(100)
    feed = lambda: (pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"aufbau.elf"}, "*")', s), pg.wait_for_timeout(150))
    feed(); sc['trace'] = []                         # Verlauf kommt nur einmal, wie vom Simulator
    # Rechtsklick auf alle Leitungen: je Netz höchstens eine Spitze; danach nur die beiden Testnetze behalten
    def rclick(i):
        x, y = pg.evaluate("""i => { const e = document.querySelector(`#stage polyline[data-w="${i}"]`), q = e.getPointAtLength(e.getTotalLength() / 2), m = e.getScreenCTM();
          return [q.x * m.a + q.y * m.c + m.e, q.x * m.b + q.y * m.d + m.f]; }""", i)
        pg.evaluate("""([i, x, y]) => document.querySelector(`#stage polyline[data-w="${i}"]`).dispatchEvent(new MouseEvent('contextmenu', {clientX: x, clientY: y, button: 2, bubbles: true, cancelable: true}))""", [i, x, y])
        pg.wait_for_timeout(60)
    node_of = lambda: pg.evaluate('() => (AE.probes[AE.key] || []).map(p => p.node)')
    for net in (A, B):
        for i in pg.eval_on_selector_all('#stage polyline[data-w]', 'e => e.map(x => Number(x.getAttribute("data-w")))'):
            before = len(node_of()); rclick(i); L = node_of()
            if len(L) == before: continue
            if sc['netOf'].get(L[-1]) == net: rclick(i); break
            pg.locator('#stage .ae-probe').last.dispatch_event('contextmenu'); pg.wait_for_timeout(40)
    n = pg.locator('#stage .ae-probe').count()
    check(n == 2, f'zwei Messspitzen gesetzt: {n}')
    feed()
    vals = pg.eval_on_selector_all('#stage .ae-probe text', 'e => e.map(x => x.textContent)')
    check(any(v.endswith(' V') for v in vals), f'Wertschild mit Spannung: {vals}')
    r2 = pg.locator('#stage .ae-part[data-id="R2"]').bounding_box(); pg.mouse.move(r2['x'] + r2['width'] / 2, r2['y'] + r2['height'] / 2); pg.wait_for_timeout(420); feed()
    tip = pg.locator('.ae-bub[data-b="R2"]').inner_text() if pg.locator('.ae-bub[data-b="R2"]').count() else ''
    check('mA' in tip, f'Strom in der Wertanzeige: {tip!r}')
    pg.locator('#stage').screenshot(path=os.path.join(OUT, 'probe_aufbau.png'))
    pg.click('#nav-timing'); pg.wait_for_timeout(100); feed()
    labels = pg.eval_on_selector_all('svg.timing text.tl', 'e => e.map(x => x.textContent)')
    check(any(l.startswith('Spitze 1') for l in labels) and any(l.startswith('Spitze 2') for l in labels), f'Zeilen Spitze 1/2: {labels}')
    check(any(l == 'PB14 · S1' for l in labels), f'Eingang mit Bauteil beschriftet: {labels}')
    pg.locator('#view-timing').screenshot(path=os.path.join(OUT, 'probe_signale.png'))
    # Rechtsklick auf die Spitze entfernt sie
    pg.locator('#stage .ae-probe').first.dispatch_event('contextmenu'); feed()
    check(pg.locator('#stage .ae-probe').count() == 1, 'Rechtsklick entfernt die Spitze')
    n = pg.locator('svg.timing text.tl', has_text='Spitze').count()
    check(n == 1, f'Zeile in Signale verschwindet mit: {n}')
    b.close()
print('FEHLER:', len(fails) + len(errors), errors[:5])
