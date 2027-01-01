# Aktoren (seit 0.22.0): Beispielaufbau im Lauf – Motor, Pfeile, Zeiger, Spulen-LEDs, Transistor, Ruhezustand, Bibliothek.
# Vorher: node tools/ui-check/gen.ts && node tools/ui-check/gen-aktoren.ts
import json, os, tempfile, copy
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
D = json.load(open(os.path.join(OUT, 'aufbau-aktoren.json')))
errors, fails = [], []
def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 1400, 'height': 1000})
    pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    pg.goto('file://' + os.path.join(OUT, 'page_dark.html'))
    pg.evaluate('d => window.postMessage({type:"aufbau", list:d.list, lib:d.lib}, "*")', D); pg.wait_for_timeout(100)
    pg.select_option('#scenario', 'aufbau:aufbau.machinula'); pg.wait_for_timeout(100)
    def feed(s, state='running'):
        s['state'] = state
        pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"aufbau.elf"}, "*")', s); pg.wait_for_timeout(200)
    at = lambda id, sel, a: pg.evaluate('([i, s, a]) => document.querySelector(`#stage .ae-part[data-id="${i}"] ${s}`).getAttribute(a)', [id, sel, a])
    tx = lambda id: pg.evaluate('i => document.querySelector(`#stage .ae-part[data-id="${i}"]`).dataset.val', id)
    s = D['snap']; sc = s['scene']; feed(s)
    check(sc['motor']['M1']['rpm'] > 2500 and tx('M1') == f"{sc['motor']['M1']['rpm']} 1/min", 'Drehzahl: ' + tx('M1'))
    check(float(at('M1', '.ae-dir', 'opacity')) > 0.9 and not at('M1', '.ae-dir', 'transform'), 'Pfeil rechts herum')
    check(float(at('IC1', '.ae-dir[data-k="1"]', 'opacity')) >= 0.3 and at('IC1', '.ae-dir[data-k="2"]', 'opacity') == '0', 'nur Brücke 1 aktiv')
    check(at('SM1', '.ae-ptr', 'transform').startswith('rotate(6') and tx('SM1').endswith('°'), 'Zeiger: ' + tx('SM1'))
    check(any(float(at('SM1', f'.ae-seg[data-k="{k}"]', 'opacity')) > 0.7 for k in range(1, 5)), 'Spulen-LED an')
    check(float(at('T1', '.ae-relon', 'opacity')) > 0.9, 'Transistor leitet')
    pg.locator('#stage').screenshot(path=os.path.join(OUT, 'aktoren_an.png'))
    q = copy.deepcopy(s); q['scene']['motor']['M1']['rpm'] = -4000; q['scene']['led'].update({'IC1:R1': 0, 'IC1:L1': 0.6}); feed(q)
    check('scale(-1' in at('M1', '.ae-dir', 'transform') and 'scale(-1' in at('IC1', '.ae-dir', 'transform') and tx('M1') == '4000 1/min', 'links herum gespiegelt')
    q['scene']['motor']['M1']['rpm'] = 0; q['scene']['led'] = {}; q['scene']['chips']['IC1']['latch'] = 0; q['scene']['step']['SM1']['on'] = False; feed(q)
    vt = pg.eval_on_selector_all('#stage .ae-part', 'e => e.map(x => x.dataset.val).filter(Boolean)')
    check(at('M1', '.ae-dir', 'opacity') == '0' and 'Schlafmodus' in vt and any('nicht versorgt' in v for v in vt), f'Ruhe und Hinweise: {vt}')
    check({'bc547', 'diode', 'motor', 'drv8833', 'schrittmotor'} <= {l['typ'] for l in D['lib']}, 'alle fünf Bauteile in der Bibliothek')
    w = b.new_page(viewport={'width': 1500, 'height': 620})
    w.set_content('<body style="background:#111827;color:#ddd;display:grid;grid-template-columns:repeat(3,1fr);margin:0"><svg width=0 height=0 style="position:absolute">' + D['list'][0]['render']['defs'] + '</svg>' + ''.join(f'<div style="height:300px">{v.replace("<svg ", "<svg height=290 width=480 ", 1)}</div>' for v in D['svg'].values()))
    w.screenshot(path=os.path.join(OUT, 'aktoren_info.png'))
    b.close()
print('FEHLER:', len(fails) + len(errors), errors[:5])
