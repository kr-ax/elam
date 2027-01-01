# I2C-Sensoren (seit 0.23.0): Werte und Adressen, Mausrad und Ziehen senden sceneParam, LED an OS, Kontextmenü, Bibliothek.
# Vorher: node tools/ui-check/gen.ts && node tools/ui-check/gen-sensoren.ts
import json, os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
D = json.load(open(os.path.join(OUT, 'sensoren.json')))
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
    pg.select_option('#scenario', 'aufbau:sen.machinula'); pg.wait_for_timeout(100)
    def feed(k):
        s = D[k]; s['state'] = 'running'
        pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"x.elf"}, "*")', s); pg.wait_for_timeout(200)
    posted = lambda: pg.evaluate('() => (window.__posted || []).filter(m => m.cmd === "sceneParam").map(m => [m.value.name, m.value.value])')
    werte = lambda: pg.eval_on_selector_all('#stage .ae-part', 'e => e.map(x => x.dataset.val).filter(Boolean)')
    led = lambda: pg.eval_on_selector_all('#stage .ae-part[data-id="TS1"] .ae-relon', 'e => e.map(x => x.getAttribute("opacity"))')
    def mid(id):
        r = pg.evaluate('i => { const r = document.querySelector(`#stage .ae-part[data-id="${i}"] rect`).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }', id); pg.mouse.move(*r); return r
    feed('ruhe')
    check(werte() == ['🌡 22,5 °C · 0x49', '☀ 350 lx · 0x23'], f'Ruhe: {werte()}')
    check(led() == ['0', '0'], 'LED an OS aus')
    pg.locator('#stage').screenshot(path=os.path.join(OUT, 'sensoren_ruhe.png'))
    def rad(id, dy, soll):
        n = len(posted()); mid(id); pg.mouse.wheel(0, dy); pg.wait_for_timeout(60); x = posted()[n:]; check(x == soll, f'Mausrad {id} {dy}: {x}')
    rad('TS1', -100, [['t0', 23]]); rad('TS1', 100, [['t0', 22]]); rad('LS1', -100, [['l1', 400]]); rad('LS1', 100, [['l1', 300]])
    n = len(posted()); x, y = mid('LS1'); pg.mouse.down(); pg.mouse.move(x, y - 40); pg.mouse.up(); z = posted()[n:]
    check(len(z) == 1 and 3000 < z[0][1] < 4000, f'Ziehen LS1: {z}')
    feed('an')
    check(werte() == ['🌡 90,0 °C · 0x49', '☀ 100 000 lx · 0x23'], f'Alarm: {werte()}')
    check(led() == ['0.55', '1'], f'LED an OS leuchtet: {led()}')
    pg.locator('#stage').screenshot(path=os.path.join(OUT, 'sensoren_an.png'))
    # Kontextmenü beim Bearbeiten: Startwerte, Adresse
    pg.locator('#ae-tb .ae-editbtn').click(); pg.wait_for_timeout(120)
    pg.click('#ae-tb button[aria-label^="Ganzen Aufbau"]'); pg.wait_for_timeout(50)
    gespeichert = lambda: pg.evaluate('() => (window.__posted || []).filter(m => m.cmd === "aufbauSave").map(m => m.value.config.bauteile.map(p => p.eig)).pop()')
    def menu(id): x, y = mid(id); pg.mouse.click(x, y, button='right'); pg.wait_for_timeout(60); return pg.inner_text('#ae-ctx')
    t = menu('TS1'); check('Temperatur am Start' in t and 'I2C-Adresse' in t, 'Kontextmenü LM75')
    check(pg.locator('#ae-ctx select option').count() == 8 and pg.input_value('#ae-ctx select') == '0x49', 'acht Adressen, 0x49 gewählt')
    pg.select_option('#ae-ctx select', '0x4F'); pg.wait_for_timeout(100)
    check(gespeichert()[0].get('adresse') == '0x4F', f'gespeichert: {gespeichert()}')
    pg.keyboard.press('Escape'); t = menu('LS1'); check('Helligkeit am Start lx' in t, 'Kontextmenü BH1750')
    pg.screenshot(path=os.path.join(OUT, 'sensoren_menu.png'))
    q = b.new_page(viewport={'width': 1000, 'height': 320})
    q.set_content('<body style="background:#111827;color:#ddd;display:grid;grid-template-columns:repeat(2,1fr);margin:0">' + ''.join(f'<div>{v.replace("<svg ", "<svg height=300 width=480 ", 1)}</div>' for v in D['svg'].values()))
    q.screenshot(path=os.path.join(OUT, 'sensoren_info.png'))
    b.close()
print('FEHLER:', len(fails) + len(errors), errors[:5])
