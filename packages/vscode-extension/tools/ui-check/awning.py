# Markise mit Windwächter (seit 0.15.3): Zeichnung, Bedienung, Darstellung aus dem Snapshot, Screenshots.
# Aufruf: node tools/ui-check/gen.ts /tmp/m0-ui && node tools/ui-check/gen-awning.ts /tmp/m0-ui && M0_UI=/tmp/m0-ui python3 tools/ui-check/awning.py
import json, os, sys, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
D = json.load(open(os.path.join(OUT, 'awning-snaps.json')))
errors, fails = [], []
def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

with sync_playwright() as p:
    b = p.chromium.launch()
    for theme, width in (('dark', 1280), ('light', 1280), ('dark', 560)):
        tag = f'[{theme} {width}]'
        pg = b.new_page(viewport={'width': width, 'height': 1000})
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errors.append(m.text[:160]) if m.type == 'error' else None)
        pg.goto('file://' + os.path.join(OUT, f'page_{theme}.html'))
        feed = lambda s: (pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"firmware.elf", speedValue:"1"}, "*")', s), pg.wait_for_timeout(120))
        posted = lambda c: pg.evaluate('c => (window.__posted || []).filter(m => m.cmd === c).map(m => m.value)', c)
        pg.select_option('#scenario', 'markise'); pg.wait_for_timeout(100)
        check(posted('scene')[-1] == {'id': 'awning'}, f'{tag} Szene awning bestellt')
        init = {m['name']: m['value'] for m in posted('sceneParam')}
        check(init.get('dip') == 5 and init.get('wind') == 10 and init.get('storm') == 0, f'{tag} Anfangswerte {init}')
        feed(D['still'])
        txt = pg.inner_text('#stage')
        for w in ('PA10', 'PA4', 'PC7', 'PA9', 'PA1', 'PA15', 'PB0 … PB6', 'Markise eingefahren', 'ON: 0101₂ = 5', '18 km/h'):
            check(w in txt, f'{tag} Text „{w}“')
        pg.click('g[aria-label="PD3"]')
        check(posted('sceneParam')[-1] == {'name': 'dip', 'value': 13}, f'{tag} DIP PD3 → 13')
        pg.click('g[aria-label="PD3"]')
        bb = pg.locator('g[aria-label="TASTER"]').bounding_box()
        pg.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); pg.mouse.down(); pg.wait_for_timeout(50)
        check(posted('sceneParam')[-1] == {'name': 'taster', 'value': 1}, f'{tag} TASTER gedrückt')
        pg.mouse.up(); pg.wait_for_timeout(50)
        pg.fill('#aw-wind', '40'); pg.dispatch_event('#aw-wind', 'input')
        check(posted('sceneParam')[-1] == {'name': 'wind', 'value': 40}, f'{tag} Wind 40')
        pg.fill('#aw-wind', '10'); pg.dispatch_event('#aw-wind', 'input')
        pg.select_option('#aw-mode', 'storm'); check(posted('sceneParam')[-1] == {'name': 'storm', 'value': 1}, f'{tag} Gewitter')
        pg.select_option('#aw-mode', 'hand')
        if theme == 'dark' and width > 1000: pg.locator('#stage-box').screenshot(path=os.path.join(OUT, 'awning_1_eingefahren.png'))
        feed(D['out'])
        check('Markise fährt aus' in pg.inner_text('#stage') or 'ausgefahren' in pg.inner_text('#stage'), f'{tag} fährt aus')
        sigd = pg.get_attribute('path.sg', 'd') or ''
        check(sigd.count('V') >= 6, f'{tag} Signal hat Flanken ({sigd.count("V")})')
        if theme == 'dark' and width > 1000:
            pg.locator('#stage-box').screenshot(path=os.path.join(OUT, 'awning_2_ausgefahren.png'))
            r1 = pg.locator('#scene-ui').bounding_box(); r2 = pg.locator('#stage-box').bounding_box()
            x0, y0 = min(r1['x'], r2['x']), min(r1['y'], r2['y']); x1, y1 = max(r1['x'] + r1['width'], r2['x'] + r2['width']), max(r1['y'] + r1['height'], r2['y'] + r2['height'])
            pg.screenshot(path=os.path.join(OUT, 'awning_0_mit_bedienleiste.png'), clip={'x': x0, 'y': y0, 'width': x1 - x0, 'height': y1 - y0})
        if theme == 'light': pg.locator('#stage-box').screenshot(path=os.path.join(OUT, 'awning_5_hell.png'))
        feed(D['storm'])
        txt = pg.inner_text('#stage')
        check('Markise fährt ein' in txt, f'{tag} Sturm: fährt ein')
        segs = pg.evaluate('''() => [...document.querySelectorAll('#stage rect')].filter(r => r.getAttribute('fill') === '#ff4d4d').length''')
        check(segs == 5, f'{tag} Anzeige E ({segs} Segmente)')
        if theme == 'dark' and width > 1000: pg.locator('#stage-box').screenshot(path=os.path.join(OUT, 'awning_3_sturm.png'))
        feed(D['back'])
        check('Markise eingefahren' in pg.inner_text('#stage'), f'{tag} wieder eingefahren')
        if theme == 'dark' and width > 1000:
            pg.locator('#stage-box').screenshot(path=os.path.join(OUT, 'awning_4_zurueck.png'))
            pg.click('#info-d summary'); pg.wait_for_timeout(80)
            pg.locator('#info').screenshot(path=os.path.join(OUT, 'awning_6_beschreibung.png'))
        if width < 1000:
            pg.screenshot(path=os.path.join(OUT, 'awning_7_schmal.png'), full_page=True)
            sw = pg.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
            check(sw <= 0, f'{tag} kein waagrechtes Scrollen ({sw} px)')
        pg.close()
    b.close()
errors = [e for e in errors if 'favicon' not in e]
check(not errors, f'keine Fehler: {errors[:5]}')
print('FERTIG alles ok' if not fails else f'FEHLER: {len(fails)}')
sys.exit(1 if fails else 0)
