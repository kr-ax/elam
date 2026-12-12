# „Eigener Aufbau“ (seit 0.17.0) im Headless-Chromium: Gruppe im Menü, Platine mit allen Leisten, Bauteile, Drähte in
# Pegelfarben, LED leuchtet, Taster/Schalter/Poti senden sceneParam, Prüfleiste, Pins live, kaputte Datei. Hell/dunkel/640 px.
# Vorher: node tools/ui-check/gen.ts && node tools/ui-check/gen-aufbau.ts
import json, os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
D = json.load(open(os.path.join(OUT, 'aufbau-data.json')))
errors, fails = [], []
def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

with sync_playwright() as p:
    b = p.chromium.launch()
    for theme, width in (('dark', 1300), ('light', 1300), ('dark', 640)):
        tag = f'[{theme} {width}]'
        big = width > 800
        pg = b.new_page(viewport={'width': width, 'height': 1100}, device_scale_factor=1.25 if big else 1)
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errors.append(m.text[:160]) if m.type in ('error', 'warning') else None)
        pg.goto('file://' + os.path.join(OUT, f'page_{theme}.html'))
        posted = lambda cmd: pg.evaluate('c => (window.__posted || []).filter(m => m.cmd === c).map(m => m.value)', cmd)
        feed = lambda s: (pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"aufbau.elf"}, "*")', s), pg.wait_for_timeout(150))
        pg.evaluate('l => window.postMessage({type:"aufbau", list:l}, "*")', D['list']); pg.wait_for_timeout(100)
        groups = dict(pg.eval_on_selector_all('#scenario optgroup', 'e => e.map(g => [g.label, [...g.querySelectorAll("option")].map(o => o.value)])'))
        check(groups.get('Eigener Aufbau') == ['aufbau:aufbau.elam', 'aufbau:kaputt.elam'], f'{tag} Gruppe Eigener Aufbau {groups.get("Eigener Aufbau")}')
        pg.select_option('#scenario', 'aufbau:aufbau.elam'); pg.wait_for_timeout(100)
        check(posted('scene')[-1] == {'id': 'aufbau', 'key': 'aufbau.elam'}, f'{tag} sendet scene {posted("scene")[-1]}')
        check('Solange S1 gedrückt' in pg.inner_text('#desc'), f'{tag} Aufgabe als Beschreibung')
        n_pins = pg.locator('#stage .ae-pin').count()
        check(n_pins == 76 + 32, f'{tag} alle Stifte und Buchsen: {n_pins}')
        check(pg.locator('#stage .ae-part').count() == 7, f'{tag} 7 Bauteile')
        tip = pg.eval_on_selector('#stage [data-pin="CN10-28"] title', 'e => e.textContent')
        check('PB14' in tip and 'CN10 Pin 28' in tip, f'{tag} Hinweis am Stift: {tip}')
        tip7 = pg.eval_on_selector('#stage [data-pin="CN9-8"] title', 'e => e.textContent')
        check('PA15' in tip7 and 'auch an CN10-23' in tip7, f'{tag} gleicher Pin: {tip7}')
        feed(D['snaps']['idle'])
        bar = pg.inner_text('#scene-ui .ae-bar')
        check('INPUT_PULLUP' in bar, f'{tag} Prüfleiste mit INPUT_PULLUP')
        check('Pins live' in pg.inner_text('#scene-ui') and 'PB2' in pg.inner_text('#scene-ui table'), f'{tag} Pins live')
        if big: pg.locator('#stage').screenshot(path=os.path.join(OUT, f'aufbau_idle_{theme}.png'))
        feed(D['snaps']['pressed'])
        cols = pg.eval_on_selector_all('#stage polyline[stroke-width="3"]', 'e => e.map(x => x.getAttribute("stroke"))')
        check('#f97316' in cols and '#3b82f6' in cols, f'{tag} Pegelfarben HIGH/LOW')
        dash = pg.eval_on_selector_all('#stage polyline[stroke-dasharray="6 6"]', 'e => e.filter(x => x.getAttribute("opacity") === "1").length')
        check(dash >= 1, f'{tag} PWM gestrichelt ({dash})')
        check('PWM 1 kHz' in pg.inner_text('#scene-ui table') or 'PWM 1,00 kHz' in pg.inner_text('#scene-ui table'), f'{tag} PWM in Pins live: ' + pg.inner_text('#scene-ui table').replace('\n', ' | ')[:200])
        if big: pg.locator('#stage').screenshot(path=os.path.join(OUT, f'aufbau_pressed_{theme}.png'))
        # Bedienung
        n0 = len(posted('sceneParam'))
        box = pg.locator('#stage .ae-part.ae-click').nth(1).bounding_box()
        pg.mouse.move(box['x'] + box['width'] / 2, box['y'] + box['height'] / 3); pg.mouse.down(); pg.mouse.up()
        sp = posted('sceneParam')[n0:]
        check({'name': 'b5', 'value': 1} in sp and {'name': 'b5', 'value': 0} in sp, f'{tag} Taster sendet b5 {sp}')
        n0 = len(posted('sceneParam'))
        pot = pg.locator('#stage .ae-part.ae-click').nth(0).bounding_box()
        pg.mouse.move(pot['x'] + pot['width'] / 2, pot['y'] + pot['height'] / 2); pg.mouse.wheel(0, -100); pg.wait_for_timeout(50)
        sp = posted('sceneParam')[n0:]
        check(any(x['name'] == 'p0' for x in sp), f'{tag} Poti sendet p0 {sp}')
        feed(D['snaps']['bright'])
        if big: pg.screenshot(path=os.path.join(OUT, f'aufbau_full_{theme}.png'), full_page=True)
        sx = pg.evaluate('() => document.documentElement.scrollWidth - document.documentElement.clientWidth')
        check(sx <= 1, f'{tag} kein waagrechter Überlauf ({sx})')
        # kaputte Datei
        pg.select_option('#scenario', 'aufbau:kaputt.elam'); pg.wait_for_timeout(100)
        check('belegt' in pg.text_content('#stage svg'), f'{tag} Fehlermeldung bei kaputter Datei')
        check(posted('scene')[-1] == {'id': None}, f'{tag} kaputte Datei schaltet Szene ab')
    b.close()
for e in errors: print('ERR ', e)
print('FEHLER:', len(fails) + len(errors))
