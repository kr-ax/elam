# DS3231 und 24C02 (seit 0.23.0): Uhrzeit und Adressen, Hex-Tabelle des EEPROM, Inhalt löschen, Startzeit im Kontextmenü.
# Vorher: node tools/ui-check/gen.ts && node tools/ui-check/gen-uhr.ts
import json, os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
D = json.load(open(os.path.join(OUT, 'uhr.json')))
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
    pg.select_option('#scenario', 'aufbau:dl.machinula'); pg.wait_for_timeout(100)
    def feed(k):
        s = D[k]; s['state'] = 'running'
        pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"x.elf"}, "*")', s); pg.wait_for_timeout(200)
    posted = lambda cmd: pg.evaluate('c => (window.__posted || []).filter(m => m.cmd === c).map(m => m.value)', cmd)
    def menu(id):
        r = pg.evaluate('i => { const r = document.querySelector(`#stage .ae-part[data-id="${i}"] rect`).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }', id)
        pg.mouse.click(*r, button='right'); pg.wait_for_timeout(80); return pg.inner_text('#ae-ctx')
    feed('an')
    w = pg.eval_on_selector_all('#stage .ae-part', 'e => e.map(x => x.dataset.val).filter(Boolean)')
    check('🕒 10:00:13 · 0x68' in w and '0x50' in w, f'Uhrzeit und Adressen: {w}')
    check(pg.eval_on_selector_all('#stage .ae-part[data-id="RTC1"] .ae-relon', 'e => e.map(x => x.getAttribute("opacity"))') == ['0.55', '1'], 'LED an VCC leuchtet')
    pg.locator('#stage').screenshot(path=os.path.join(OUT, 'uhr_an.png'))
    t = menu('IC1'); check('Inhalt ansehen' in t and 'Inhalt löschen' in t, 'Kontextmenü 24C02 im Lauf')
    check('Inhalt' not in menu('TS1'), 'andere Bauteile ohne Inhalt')
    menu('IC1'); pg.click('#ae-ctx .ae-ci:has-text("Inhalt ansehen")'); pg.wait_for_timeout(80)
    zelle = lambda: pg.eval_on_selector_all('#ae-hex td', 'e => e.map(x => x.textContent)')
    z = zelle(); check(len(z) == 256 and z[0] == '02' and z[8:16] == ['0A', '00', '00', '2D', '0A', '00', '0A', '2D'], f'Hex-Tabelle: {z[:16]}')
    check(pg.locator('#ae-hex .ae-hm').count() == 1 and pg.locator('#ae-hex .ae-hf').count() == 247, 'Markierung und leere Bytes')
    r = pg.eval_on_selector('#ae-hex', 'e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }')
    check(r[0] >= 0 and r[1] >= 0 and r[2] <= 1500 and r[3] <= 900, f'Tabelle im Fenster: {r}')
    pg.screenshot(path=os.path.join(OUT, 'uhr_hex.png'))
    menu('IC1'); pg.click('#ae-ctx .ae-ci:has-text("Inhalt löschen")'); pg.wait_for_timeout(60)
    check(posted('sceneParam')[-1:] == [{'name': 'x3', 'value': 0}], f'Löschen: {posted("sceneParam")}')
    feed('leer'); check(set(zelle()) == {'FF'} and pg.locator('#ae-hex .ae-hm').count() == 0, 'Tabelle läuft mit: alles FF')
    h = pg.locator('#ae-hex .ae-hh span').bounding_box(); pg.mouse.move(h['x'] + 5, h['y'] + 5); pg.mouse.down(); pg.mouse.move(h['x'] - 95, h['y'] - 45); pg.mouse.up()
    n = pg.locator('#ae-hex .ae-hh span').bounding_box(); check(abs(n['x'] - h['x'] + 100) < 2 and abs(n['y'] - h['y'] + 50) < 2, 'Tabelle verschieben')
    pg.keyboard.press('Escape'); check(pg.locator('#ae-hex').count() == 0, 'Esc schließt'); feed('an'); check(pg.locator('#ae-hex').count() == 0, 'bleibt zu')
    menu('IC1'); pg.click('#ae-ctx .ae-ci:has-text("Inhalt ansehen")'); pg.select_option('#scenario', index=1); pg.wait_for_timeout(100)
    check(pg.locator('#ae-hex').count() == 0, 'andere Lernsituation: Tabelle weg')
    # Kontextmenü beim Bearbeiten: Startzeit
    pg.select_option('#scenario', 'aufbau:dl.machinula'); pg.wait_for_timeout(100); feed('an')
    pg.locator('#ae-tb .ae-editbtn').click(); pg.wait_for_timeout(120)
    pg.click('#ae-tb button[aria-label^="Ganzen Aufbau"]'); pg.wait_for_timeout(50)
    eig = lambda: posted('aufbauSave')[-1]['config']['bauteile'][2]['eig']
    t = menu('RTC1'); check('Startzeit' in t and pg.input_value('#ae-ctx select') == 'fest' and pg.input_value('#ae-ctx input[type=datetime-local]')[:16] == '2026-12-22T09:59', 'Startzeit fest')
    pg.screenshot(path=os.path.join(OUT, 'uhr_menu.png'))
    pg.fill('#ae-ctx input[type=datetime-local]', '2027-01-01T07:30:15'); pg.locator('#ae-ctx input[type=datetime-local]').blur(); pg.wait_for_timeout(100)
    check(eig().get('startzeit') == '2027-01-01T07:30:15', f'feste Zeit: {eig()}')
    menu('RTC1'); pg.select_option('#ae-ctx select', 'pc'); pg.wait_for_timeout(100); check(eig().get('startzeit') == 'pc', 'PC-Zeit')
    menu('RTC1'); check(pg.locator('#ae-ctx input[type=datetime-local]').count() == 0, 'ohne Zeitfeld'); pg.select_option('#ae-ctx select', 'ungestellt'); pg.wait_for_timeout(100); check(eig().get('startzeit') == 'ungestellt', 'nicht gestellt')
    pg.select_option('#ae-ctx select', 'fest'); pg.wait_for_timeout(100); check(pg.locator('#ae-ctx input[type=datetime-local]').count() == 1 and eig().get('startzeit', '').endswith('-01-01T08:00:00'), f'feste Zeit wählen: {eig()}')
    q = b.new_page(viewport={'width': 1000, 'height': 320})
    q.set_content('<body style="background:#111827;color:#ddd;display:grid;grid-template-columns:repeat(2,1fr);margin:0">' + ''.join(f'<div>{v.replace("<svg ", "<svg height=300 width=480 ", 1)}</div>' for v in D['svg'].values()))
    q.screenshot(path=os.path.join(OUT, 'uhr_info.png'))
    b.close()
print('FEHLER:', len(fails) + len(errors), errors[:5])
