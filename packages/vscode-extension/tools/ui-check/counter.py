# Szenario "Besucherzähler": Taster, Prellen-Bedienung, Oszilloskop, Timing-Fenster im ms-Bereich, Screenshots.
import json, os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
errors, fails = [], []
def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

BASE = json.load(open(os.path.join(OUT, 'console-snaps.json')))[-1]
DIG = {'0': 0x3f, '3': 0x4f}
CLK = 48000000
def bounce_events(t0_s, ms, press=True):
    fr = [0, .08, .19, .36, .52, .74, 1] if press else [0, .15, .38, .71, 1]
    lv = [0, 1, 0, 1, 0, 1, 0] if press else [1, 0, 1, 0, 1]
    return [(round((t0_s + f * ms / 1000) * CLK), l) for f, l in zip(fr, lv)]
def state(pg, digit='0', free=True, full=False, ev=None, now=2.0):
    outs = {('PB%d' % i): bool(DIG[digit] >> i & 1) for i in range(7)}
    outs.update({'PA6': free, 'PA11': full})
    snap = dict(BASE); snap['outputs'] = outs; snap['console'] = None
    evs = [[i + 1, c, 'PA7', l] for i, (c, l) in enumerate(ev or [])]
    snap['cycles'] = round(now * CLK)
    snap['timing'] = {'epoch': 1, 'clockHz': CLK, 'events': evs, 'last': len(evs), 'dropped': 0, 'used': ['PA7', 'PA0', 'PB0', 'PA6', 'PA11']}
    pg.evaluate('s => window.postMessage({type:"state", snapshot:s, file:"x.elf"}, "*")', snap)
    pg.wait_for_timeout(150)

with sync_playwright() as p:
    b = p.chromium.launch()
    for theme in ('dark', 'light'):
        pg = b.new_page(viewport={'width': 1100, 'height': 1000})
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errors.append(m.text[:90]) if m.type == 'error' else None)
        pg.goto('file://' + os.path.join(OUT, f'page_{theme}.html'))
        pg.select_option('#scenario', 'besucherzaehler')
        pg.wait_for_timeout(250)
        posted = pg.evaluate('window.__posted || []')
        bc = [m for m in posted if m.get('cmd') == 'bounce']
        check(bc and bc[-1]['value'] == {'pins': ['PA7', 'PA0'], 'ms': 5}, f'[{theme}] Szenario meldet Prellen 5 ms für PA7/PA0: {bc[-1:] }')
        check(pg.evaluate("T.forced") is True, f'[{theme}] Timing-Daten werden für das Oszilloskop angefordert')
        check(any(m.get('cmd') == 'tview' and m.get('value') is True for m in posted), f'[{theme}] tview an')
        # Taster mit der Maus drücken
        cap = pg.locator('.pbtn').nth(0)
        box = cap.bounding_box()
        pg.mouse.move(box['x'] + box['width'] / 2, box['y'] + 40)
        pg.mouse.down(); pg.wait_for_timeout(80)
        inp = [m for m in pg.evaluate('window.__posted') if m.get('cmd') == 'inputs'][-1]['value']
        check(inp == {'PA7': False}, f'[{theme}] Drücken: PA7 wird LOW getrieben {inp}')
        pg.mouse.up(); pg.wait_for_timeout(80)
        inp = [m for m in pg.evaluate('window.__posted') if m.get('cmd') == 'inputs'][-1]['value']
        check(inp == {}, f'[{theme}] Loslassen: Pin frei (Pull-up) {inp}')
        # Reset-Taster mit der Tastatur
        pg.locator('.pbtn').nth(1).focus(); pg.keyboard.down(' '); pg.wait_for_timeout(60)
        inp = [m for m in pg.evaluate('window.__posted') if m.get('cmd') == 'inputs'][-1]['value']
        check(inp == {'PA0': False}, f'[{theme}] Reset-Taster per Leertaste {inp}')
        pg.keyboard.up(' '); pg.wait_for_timeout(60)
        # Bedienung: Dauer und Schalter
        pg.locator('.clk[aria-label^="Prelldauer 10"]').click(); pg.wait_for_timeout(60)
        bc = [m for m in pg.evaluate('window.__posted') if m.get('cmd') == 'bounce'][-1]['value']
        check(bc['ms'] == 10, f'[{theme}] 10 ms gewählt {bc}')
        pg.locator('[role=switch]').click(); pg.wait_for_timeout(60)
        bc = [m for m in pg.evaluate('window.__posted') if m.get('cmd') == 'bounce'][-1]['value']
        check(bc['ms'] == 0, f'[{theme}] Prellen aus -> 0 ms {bc}')
        pg.locator('[role=switch]').click(); pg.wait_for_timeout(60)
        pg.locator('.clk[aria-label^="Prelldauer 5"]').click(); pg.wait_for_timeout(60)
        # Zustand: Anzeige 3, Prellen am Pin
        state(pg, '3', ev=bounce_events(1.0, 5))
        txt = pg.evaluate("Array.from(document.querySelectorAll('#stage svg text')).map(t => t.textContent).join('|')")
        check('Anzeige: 3' in txt, f'[{theme}] Ziffer wird erkannt')
        check('7 Pegelwechsel' in txt, f'[{theme}] Oszilloskop zählt 7 Pegelwechsel')
        check('4 × HIGH→LOW' in txt, f'[{theme}] Oszilloskop nennt 4 fallende Flanken')
        # Kein Text darf aus der Zeichnung oder aus dem Oszilloskop-Rahmen ragen
        bad = pg.evaluate('''() => {
          const svg = document.querySelector('#stage svg'); const vb = svg.viewBox.baseVal; const out = [];
          const rects = Array.from(svg.querySelectorAll('rect')).filter(r => r.getAttribute('rx') === '12' && Number(r.getAttribute('width')) === 446);
          const sc = rects[0] ? rects[0].getBBox() : null; const gt = svg.firstChild;
          svg.querySelectorAll('text').forEach(t => {
            if (t.closest('.xn')) return;   // seit 0.20.0 ausgeblendete Erklärtexte
            const b = t.getBBox(); const tr = t.getCTM(); const m = svg.getCTM();
            const x0 = b.x, x1 = b.x + b.width, y0 = b.y, y1 = b.y + b.height;
            const gb = svg.getBoundingClientRect(); const r = t.getBoundingClientRect();
            const k = vb.width / gb.width;
            const lx = (r.left - gb.left) * k, rx2 = (r.right - gb.left) * k, ty = (r.top - gb.top) * k, by = (r.bottom - gb.top) * k;
            if (lx < -1 || rx2 > vb.width + 1 || ty < -1 || by > vb.height + 1) out.push('außerhalb: ' + t.textContent);
            if (sc && t.textContent && sc.x <= x0 && x0 < sc.x + sc.width && y0 > sc.y && y1 < sc.y + sc.height + 40 && x1 > sc.x + sc.width - 2 && x0 > sc.x) out.push('Oszi-Rand: ' + t.textContent);
          });
          return out; }''')
        check(not bad, f'[{theme}] kein Text abgeschnitten {bad}')
        pg.screenshot(path=os.path.join(OUT, f'counter_{theme}.png'), full_page=True)
        # Timing-Ansicht: ms-Fenster
        pg.click('#nav-timing'); pg.wait_for_timeout(150)
        opts = pg.evaluate("Array.from(document.querySelectorAll('#t-win option')).map(o => o.textContent)")
        check('1 ms' in opts and '5 ms' in opts and '1 s' in opts, f'[{theme}] Fenster-Auswahl enthält ms: {opts[:4]}')
        pg.select_option('#t-win', '0.01'); pg.wait_for_timeout(80)
        pg.click('#t-last'); pg.wait_for_timeout(200)
        axis = pg.evaluate("Array.from(document.querySelectorAll('#timing text.tx')).map(t => t.textContent).join('|')")
        check('ms' in axis and '0 ms' in axis, f'[{theme}] Zeitachse in ms: {axis[:90]}')
        pg.screenshot(path=os.path.join(OUT, f'counter_timing_{theme}.png'), full_page=True)
        pg.close()
    b.close()
print('Fehler:', errors)
check(not errors, 'keine Seiten-/Konsolenfehler')
raise SystemExit(1 if fails else 0)
