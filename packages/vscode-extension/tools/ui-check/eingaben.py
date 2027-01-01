# Eingabe-Bauteile (seit 0.22.0): Anzeige in Ruhe und betätigt, Klick/Mausrad/Halten senden sceneParam, Kontextmenü.
# Vorher: node tools/ui-check/gen.ts && node tools/ui-check/gen-eingaben.ts
import json, os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
D = json.load(open(os.path.join(OUT, 'eingaben.json')))
errors, fails = [], []
def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 1500, 'height': 900})
    pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    pg.goto('file://' + os.path.join(OUT, 'page_dark.html'))
    pg.evaluate('d => window.postMessage({type:"aufbau", list:d.list, lib:d.lib}, "*")', D); pg.wait_for_timeout(100)
    pg.select_option('#scenario', 'aufbau:ein.machinula'); pg.wait_for_timeout(100)
    def feed(k, state='running'):
        s = D[k]; s['state'] = state
        pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"x.elf"}, "*")', s); pg.wait_for_timeout(200)
    posted = lambda: pg.evaluate('() => (window.__posted || []).filter(m => m.cmd === "sceneParam").map(m => [m.value.name, m.value.value])')
    at = lambda id, sel: pg.evaluate('([i, s]) => { const e = document.querySelector(`#stage .ae-part[data-id="${i}"] ${s}`); return Object.fromEntries([...e.attributes].map(a => [a.name, a.value])); }', [id, sel])
    def mid(id, sel):
        r = pg.evaluate('([i, s]) => { const r = document.querySelector(`#stage .ae-part[data-id="${i}"] ${s}`).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }', [id, sel]); pg.mouse.move(*r); return r
    feed('ruhe')
    check(at('GL1', '.ae-relon')['opacity'] == '1' and at('GL1', '.ae-mag')['opacity'] == '0', 'Lichtschranke frei')
    pg.locator('#stage').screenshot(path=os.path.join(OUT, 'eingaben_ruhe.png'))
    def tut(f, soll, was):
        n = len(posted()); f(); pg.wait_for_timeout(60); x = posted()[n:]; check(x == soll, f'{was}: {x}')
    klick = lambda id, sel: (lambda: pg.mouse.click(*mid(id, sel)))
    tut(klick('S1', '.ae-hit[data-k="3"]'), [['d0', 7]], 'DIP Schalter 3 ein')
    tut(klick('ES1', 'rect'), [['s1', 1]], 'Endschalter')
    tut(klick('GL1', 'rect'), [['m2', 1]], 'Lichtschranke')
    tut(klick('BM1', 'circle.ae-relon'), [['m3', 1]], 'Bewegungsmelder')
    tut(klick('DG1', '.ae-cap'), [['b4', 1], ['b4', 0]], 'Drehgeber drücken')
    def rad(id, sel, dy): mid(id, sel); pg.mouse.wheel(0, dy)
    tut(lambda: rad('DG1', '.ae-cap', -100), [['e4', 1]], 'Drehgeber rechts')
    tut(lambda: rad('DG1', '.ae-cap', 100), [['e4', -1]], 'Drehgeber links')
    tut(lambda: rad('US1', 'rect', -100), [['p5', 25]], 'Abstand +')
    tut(lambda: rad('US1', 'rect', 100), [['p5', 19]], 'Abstand −')
    feed('an')
    check([bool(at('S1', f'.ae-sl[data-k="{k}"]').get('transform')) for k in range(1, 9)] == [True, False, True] + [False] * 5, 'DIP 1 und 3 oben')
    check(at('ES1', '.ae-lever')['transform'] != '', 'Hebel gedrückt')
    check(at('GL1', '.ae-mag')['opacity'] == '1' and at('GL1', '.ae-relon')['opacity'] == '0', 'Blende im Spalt')
    check(at('BM1', '.ae-mag')['opacity'] == '1', 'Person sichtbar')
    check(at('DG1', '.ae-ptr')['transform'].startswith('rotate(54'), 'Knopf 3 Rasten')
    vt = pg.eval_on_selector_all('#stage .ae-part', 'e => e.map(x => x.dataset.val).filter(Boolean)')
    check('85 cm' in vt and 'nicht versorgt' not in vt, f'Werte: {vt}')
    pg.locator('#stage').screenshot(path=os.path.join(OUT, 'eingaben_an.png'))
    tut(klick('S1', '.ae-hit[data-k="3"]'), [['d0', 6]], 'DIP Schalter 3 aus')
    q = b.new_page(viewport={'width': 1500, 'height': 620})   # eigene Seite: die Webview läuft sonst ins Leere
    q.set_content('<body style="background:#111827;color:#ddd;display:grid;grid-template-columns:repeat(3,1fr);margin:0">' + ''.join(f'<div style="height:300px">{v.replace("<svg ", "<svg height=290 width=480 ", 1)}</div>' for v in D['svg'].values()))
    q.screenshot(path=os.path.join(OUT, 'eingaben_info.png'))
    b.close()
print('FEHLER:', len(fails) + len(errors), errors[:5])
