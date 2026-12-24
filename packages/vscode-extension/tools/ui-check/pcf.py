# Szenario „Ampel über I2C-Portexpander (I2C)“ (seit 0.13.0): Ampel, PCF8574-Pins, Busmonitor SCL/SDA, Taster.
# Vorher: node tools/ui-check/gen.ts && node tools/ui-check/gen-pcf.ts
import json, os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
S = json.load(open(os.path.join(OUT, 'pcf-snaps.json')))
errors, fails = [], []
def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)
OVER = '''() => { const svg = document.querySelector('#stage svg'); const out = []; const s = svg.getBoundingClientRect();
  svg.querySelectorAll('text').forEach(t => { if (!t.textContent || t.closest('.xn')) return; const r = t.getBoundingClientRect();
    if (r.width && (r.left < s.left - 1 || r.right > s.right + 1 || r.top < s.top - 1 || r.bottom > s.bottom + 1)) out.push(t.textContent); }); return out; }'''
with sync_playwright() as p:
    b = p.chromium.launch()
    for theme, width in (('dark', 1100), ('light', 1100), ('dark', 640)):
        tag = f'[{theme} {width}]'
        big = width > 800
        pg = b.new_page(viewport={'width': width, 'height': 1000})
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errors.append(m.text[:160]) if m.type in ('error', 'warning') else None)
        pg.goto('file://' + os.path.join(OUT, f'page_{theme}.html'))
        posted = lambda cmd: pg.evaluate('c => (window.__posted || []).filter(m => m.cmd === c).map(m => m.value)', cmd)
        feed = lambda s: (pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"i2c.elf"}, "*")', s), pg.wait_for_timeout(120))
        svgtext = lambda: pg.text_content('#stage svg')
        shot = lambda name: pg.locator('#stage').screenshot(path=os.path.join(OUT, f'pcf_{name}_{theme}.png')) if big else None
        groups = dict(pg.eval_on_selector_all('#scenario optgroup', 'e => e.map(g => [g.label, [...g.querySelectorAll("option")].map(o => o.value)])'))
        check('i2c-ampel' in groups.get('I2C', []), f'{tag} I2C-Ampel in Gruppe I2C')
        pg.select_option('#scenario', 'i2c-ampel')
        check(posted('scene')[-1] == {'id': 'pcf8574'}, f'{tag} sendet scene')
        st = svgtext()
        for w in ['PCF8574', 'Adresse 0x20', 'PB9', 'SDA', 'PB8', 'SCL', 'Einfahrt anfordern', 'Busmonitor']:
            check(w in st, f'{tag} Text „{w}“')
        feed(S['red'])
        st = svgtext()
        check('Schreiben an 0x20: 0xFE' in st and 'leuchtet: rot' in st and 'ACK' in st and 'Takt laut TIMINGR' in st, f'{tag} rot, ACK, Takt')
        shot('red')
        feed(S['green'])
        check('leuchtet: grün' in svgtext(), f'{tag} grün')
        feed(S['read'])
        st = svgtext()
        check('Lesen von 0x20' in st and 'Taster gedrückt' in st, f'{tag} Lesen, Taster gedrückt')
        shot('read')
        feed(S['nack'])
        st = svgtext()
        check('keine Antwort (NACK)' in st, f'{tag} falsche Adresse NACK')
        shot('nack')
        # I2C-Pins als Push-Pull (seit 0.31.0): Dreieck am Panel, Satz unter „Pins“
        check(pg.locator('.pinwarn').count() == 0, f'{tag} kein Dreieck bei Open-Drain')
        falsch = json.loads(json.dumps(S['green']))
        for x in falsch['pins']:
            if x['name'] == 'PB9': x['outputType'] = 'push-pull'
        feed(falsch)
        check(pg.eval_on_selector_all('.pintag.bad', 'e => e.map(g => g.querySelector("text").textContent)') == ['PB9'] and pg.locator('.pinwarn').count() == 1, f'{tag} Dreieck nur an PB9')
        shot('pushpull')
        pg.locator('.pintag.bad').click(); pg.wait_for_timeout(120); feed(falsch)
        check('I2C braucht Open-Drain. Eingestellt ist Push-Pull.' in pg.inner_text('#pdet'), f'{tag} Pins: Hinweis')
        feed(S['green']); check('Open-Drain' not in pg.inner_text('#pdet') and 'nicht modelliert' not in pg.inner_text('#pdet'), f'{tag} Pins: kein Hinweis bei Open-Drain')
        pg.click('#nav-sketch'); pg.wait_for_timeout(60); check(pg.locator('.pinwarn').count() == 0, f'{tag} Dreieck wieder weg')
        check(pg.eval_on_selector_all('.pintag title', 'e => e.every(t => t.textContent.endsWith("unter „Pins“ ansehen"))'), f'{tag} Tooltip am Panel wieder wie vorher (seit 0.31.1)'); feed(S['nack'])
        n0 = len(posted('sceneParam'))
        bt = pg.locator('#stage svg .kp-key').nth(0); bb = bt.bounding_box()
        pg.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); pg.mouse.down(); pg.mouse.up()
        check(posted('sceneParam')[n0:] == [{'name': 'btn', 'value': 1}, {'name': 'btn', 'value': 0}], f'{tag} Taster')
        check(not any(w in svgtext() for w in ['Punkte', 'Auswertung', 'erledigt']), f'{tag} keine Auswertung')
        check(pg.evaluate(OVER) == [], f'{tag} kein Text außerhalb {pg.evaluate(OVER)}')
        pg.close()
    b.close()
check(errors == [], f'keine Konsolenfehler {errors[:3]}')
print('FERTIG', 'FEHLER: ' + str(len(fails)) if fails else 'alles ok')
