# Flaschen-Förderband mit Zähler (seit 0.15.0): Zeichnung, Bedienung (START, DIP-Schalter, Kiste, Prellen, Drehzahl),
# Darstellung aus dem Snapshot (Flaschen, Lichtschranke, Kiste, Warnleuchte, Segmente, Drehgebersignal), Screenshots.
# Snapshots seit 0.15.1 aus der echten Musterlösung.
# Aufruf: node tools/ui-check/gen.ts /tmp/m0-ui && node tools/ui-check/gen-bottles.ts /tmp/m0-ui && M0_UI=/tmp/m0-ui python3 tools/ui-check/bottles.py
import json, os, sys, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
D = json.load(open(os.path.join(OUT, 'bottles-snaps.json')))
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
        pg.select_option('#scenario', 'foerderband-zaehler'); pg.wait_for_timeout(100)
        check(posted('scene')[-1] == {'id': 'bottles'}, f'{tag} Szene bottles bestellt')
        init = {m['name']: m['value'] for m in posted('sceneParam')}
        check(init.get('dip') == 5 and init.get('bounce') == 1 and init.get('rpm') == 240, f'{tag} Anfangswerte {init}')
        opts = pg.eval_on_selector_all('#scenario optgroup[label="Timer"] option', 'e => e.map(x => x.textContent)')
        check('Flaschen-Förderband mit Zähler (Interrupt + Timer)' in opts, f'{tag} Menü Timer: {opts}')
        feed(D['stopped'])
        txt = pg.inner_text('#stage')
        for w in ('PA10', 'PA4', 'PA6', 'PA9', 'PA15', 'PB0 … PB6', 'PD0 … PD3', 'Band steht', 'eingestellt: 0101₂ = 5'):
            check(w in txt, f'{tag} Text „{w}“')
        # DIP-Schalter PD3 anklicken → 13
        pg.click('g[aria-label="PD3"]')
        check(posted('sceneParam')[-1] == {'name': 'dip', 'value': 13}, f'{tag} DIP PD3 → 13')
        check('1101₂ = 13' in pg.inner_text('#stage'), f'{tag} Anzeige 13')
        check(pg.evaluate('window.__st.btDip') == 13, f'{tag} DIP gemerkt')
        pg.click('g[aria-label="PD3"]')
        # START gedrückt halten
        bb = pg.locator('g[aria-label="Taster START"]').bounding_box()
        pg.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); pg.mouse.down(); pg.wait_for_timeout(50)
        check(posted('sceneParam')[-1] == {'name': 'start', 'value': 1}, f'{tag} START gedrückt')
        pg.mouse.up(); pg.wait_for_timeout(50)
        check(posted('sceneParam')[-1] == {'name': 'start', 'value': 0}, f'{tag} START losgelassen')
        pg.click('#bt-swap'); check(posted('sceneCmd')[-1] == 'swapBox', f'{tag} Kiste wechseln')
        pg.uncheck('#bt-bounce'); check(posted('sceneParam')[-1] == {'name': 'bounce', 'value': 0}, f'{tag} Prellen aus')
        pg.check('#bt-bounce')
        pg.select_option('#bt-rpm', '360'); check(posted('sceneParam')[-1] == {'name': 'rpm', 'value': 360}, f'{tag} Drehzahl 360')
        pg.select_option('#bt-rpm', '240')
        if theme == 'dark' and width > 1000: pg.locator('#stage-box').screenshot(path=os.path.join(OUT, 'bottles_1_steht.png'))
        # läuft
        feed(D['running'])
        vis = pg.evaluate('''() => [...document.querySelectorAll('#stage g[transform^="translate("]')].filter(g => g.getAttribute('visibility') === 'visible').length''')
        check(vis == len(D['running']['scene']['bottles']), f'{tag} Flaschen auf dem Band: {vis}')
        txt = pg.inner_text('#stage')
        check('Band läuft · Walze 240 1/min · 0,63 m/s' in txt, f'{tag} Statuszeile läuft')
        check('80 Hz · T = 12,5 ms' in txt, f'{tag} Drehgeber 80 Hz')
        sigd = pg.get_attribute('path.sg', 'd') or ''
        check(sigd.count('V') >= 6, f'{tag} Signal hat Flanken ({sigd.count("V")})')
        segs = pg.evaluate('''() => [...document.querySelectorAll('#stage rect')].filter(r => r.getAttribute('fill') === '#ff4d4d').length''')
        want = sum(1 for p_ in ('PB0', 'PB1', 'PB2', 'PB3', 'PB4', 'PB5', 'PB6') if D['running']['outputs'].get(p_))
        check(segs == want and want > 0, f'{tag} Segmente aus dem Snapshot ({segs}/{want})')
        if theme == 'dark' and width > 1000: pg.locator('#stage-box').screenshot(path=os.path.join(OUT, 'bottles_2_laeuft.png'))
        if theme == 'light': pg.locator('#stage-box').screenshot(path=os.path.join(OUT, 'bottles_4_hell.png'))
        # voll: Warnleuchte, Kiste
        feed(D['full'])
        txt = pg.inner_text('#stage')
        n = D['full']['scene']['box']
        check(f'Kiste: {n} Flaschen' in txt and n == 5, f'{tag} Kiste {n} (Sollmenge 5)')
        check(pg.evaluate('''() => [...document.querySelectorAll('#stage circle')].some(c => c.getAttribute('opacity') === '0.35')'''), f'{tag} Warnleuchte an')
        check('Walze steht' in txt, f'{tag} Signal: Walze steht')
        if theme == 'dark' and width > 1000:
            pg.locator('#stage-box').screenshot(path=os.path.join(OUT, 'bottles_3_voll.png'))
            pg.click('#info-d summary'); pg.wait_for_timeout(80)
            inf = pg.inner_text('#info')
            check('Pull-up' in inf and 'Pull-down' in inf and '12,50 ms' in inf and 'CN7' in inf, f'{tag} Beschreibung')
            pg.locator('#info').screenshot(path=os.path.join(OUT, 'bottles_5_beschreibung.png'))
        if width < 1000:
            pg.screenshot(path=os.path.join(OUT, 'bottles_6_schmal.png'), full_page=True)
            sw = pg.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
            check(sw <= 0, f'{tag} kein waagrechtes Scrollen ({sw} px)')
        pg.close()
    b.close()

errors = [e for e in errors if 'favicon' not in e]
check(not errors, f'keine Fehler: {errors[:5]}')
print('FERTIG alles ok' if not fails else f'FEHLER: {len(fails)}')
sys.exit(1 if fails else 0)
