# PWM-Szenen (seit 0.9.0) im Headless-Chromium: Bahnübergang mit Servo-Schranke und Flaschen-Förderband.
# Vorher: node tools/ui-check/gen.ts && node tools/ui-check/gen-pwm.ts
import json, os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
data = json.load(open(os.path.join(OUT, 'pwm-snaps.json')))
CV, SV = data['conveyor'], data['servo']
errors, fails = [], []

def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

OVER = '''() => { const svg = document.querySelector('#stage svg'); const out = []; const s = svg.getBoundingClientRect();
  svg.querySelectorAll('text').forEach(t => { if (!t.textContent) return; const r = t.getBoundingClientRect();
    if (r.width && (r.left < s.left - 1 || r.right > s.right + 1)) out.push(t.textContent); }); return out; }'''
CLIP = '''() => { const svg = document.querySelector('#stage svg'); const out = [];
  const rects = [...svg.querySelectorAll('rect')].filter(r => r.getAttribute('fill') === '#10151f' && +r.getAttribute('width') === 112).map(r => r.getBoundingClientRect());
  svg.querySelectorAll('text').forEach(t => { const b = t.getBoundingClientRect(); const r = rects.find(r => b.top >= r.top - 1 && b.bottom <= r.bottom + 1 && b.left < r.right && b.right > r.left);
    if (r && (b.left < r.left - 0.5 || b.right > r.right + 0.5)) out.push(t.textContent); }); return out; }'''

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
        feed = lambda s: (pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"pwm.elf"}, "*")', s), pg.wait_for_timeout(120))
        svgtext = lambda: pg.text_content('#stage svg')
        opts = pg.eval_on_selector_all('#scenario option', 'e => e.map(o => o.value)')
        check('servo-schranke' in opts and 'foerderband' in opts and 'bahnuebergang-servo' not in opts, f'{tag} Menü enthält beide neuen Szenarien')
        check('dimmer' not in ' '.join(opts), f'{tag} keine LED-Dimmer-Szene')

        # ================= Timer-Seite: kein Tastgrad-Rechner (auf Wunsch entfernt)
        pg.click('#nav-timer'); pg.wait_for_timeout(60)
        check(pg.locator('#tc-out3').count() == 0 and 'Tastgrad' not in pg.inner_text('#sub-timer'), f'{tag} Timer-Seite ohne Tastgrad-Rechner')
        pg.click('#nav-sketch'); pg.wait_for_timeout(40)

        # ================= Schranke mit Servo (schlicht: nur Schranke)
        pg.select_option('#scenario', 'servo-schranke')
        check(posted('scene')[-1] == {'id': 'servo'}, f'{tag} Servo: sendet scene {posted("scene")[-1]}')
        st = svgtext()
        check('PC7' in st and 'Servo' in st, f'{tag} Servo: Pin-Schild PC7/D9')
        check(not any(w in st for w in ['Zug', 'PA7', 'PA0', 'PA1', 'PA4', 'PB1', 'Autos']), f'{tag} Servo: nur die Schranke (kein Zug, keine Kontakte, keine Autos)')
        check(pg.is_hidden('#scene-ui'), f'{tag} Servo: keine Bedienleiste')
        feed(SV['ready'])
        check('Servo: keine Pulse an PC7' in svgtext(), f'{tag} Servo: Hinweis ohne Pulse')
        feed(SV['up'])
        st = svgtext()
        check('Servo: Puls 1,00 ms · Periode 20,0 ms → Soll 0°' in st and 'Schranke 0°' in st, f'{tag} Servo: oben (echte ELF)')
        if big: pg.locator('#stage').screenshot(path=os.path.join(OUT, f'servo_up_{theme}.png'))
        feed(SV['half'])
        check('Puls 1,50 ms' in svgtext() and 'Schranke 45°' in svgtext(), f'{tag} Servo: 45° (echte ELF)')
        feed(SV['moving'])
        st = svgtext()
        check('Soll 90°' in st and '↓' in st, f'{tag} Servo: senkt sich')
        if big: pg.locator('#stage').screenshot(path=os.path.join(OUT, f'servo_moving_{theme}.png'))
        feed(SV['down'])
        check('Schranke 90°' in svgtext(), f'{tag} Servo: unten')
        if big: pg.locator('#stage').screenshot(path=os.path.join(OUT, f'servo_down_{theme}.png'))
        feed(SV['khz'])
        check('Puls 0,25 ms · Periode 1,00 ms – nicht erkannt' in svgtext(), f'{tag} Servo: 1 kHz nicht erkannt')
        check(not pg.evaluate(OVER), f'{tag} Servo: kein Text über den Bildrand {pg.evaluate(OVER)}')
        check(not pg.evaluate(CLIP), f'{tag} Servo: Text passt in Pin-Schild {pg.evaluate(CLIP)}')
        pg.click('#info-btn'); pg.wait_for_timeout(80)
        inf = pg.inner_text('#info')
        check('PC7' in inf and '1,0 ms = oben (0°)' in inf and '90° in 1,0 s' in inf and 'Zug' not in inf, f'{tag} Servo: Beschreibung nur Servo/Schranke')
        if theme == 'dark' and big: pg.locator('#info').screenshot(path=os.path.join(OUT, f'servo_info_{theme}.png'))
        pg.click('#info .blh button'); pg.wait_for_timeout(50)

        # ================= Flaschen-Förderband
        pg.select_option('#scenario', 'foerderband')
        check(posted('scene')[-1] == {'id': 'conveyor'}, f'{tag} Band: sendet scene {posted("scene")[-1]}')
        st = svgtext()
        check('PB4' in st and 'Motor' in st and 'PA6' in st, f'{tag} Band: Pin-Schilder')
        check(pg.eval_on_selector_all('.pintag', 'e => e.map(g => [...g.querySelectorAll("text")].map(t => t.textContent).join(" "))') == ['PA7 Start', 'PA0 Stop', 'PA4 langsamer', 'PA1 schneller', 'PA6 Lampe', 'PB4 Motor'], f'{tag} Band: Panels auch an den Tastern (seit 0.31.0)')
        n0 = len(posted('inputs')); pg.locator('.pintag').first.click(); pg.wait_for_timeout(80)
        check(pg.locator('#view-chip, #pdet').first.is_visible() and len(posted('inputs')) == n0, f'{tag} Band: Klick auf das Panel öffnet Pins und drückt den Taster nicht')
        pg.click('#nav-sketch'); pg.wait_for_timeout(60)
        check(pg.locator('#cv-checks').count() == 0 and 'Kein Band' in svgtext(), f'{tag} Band: keine Prüfliste, Hinweis ohne Firmware')
        # Taster senden Eingänge (gegen GND: gedrückt = false)
        btn = pg.locator('#stage svg g[data-sig="PA7"]')
        btn.dispatch_event('pointerdown', {'pointerId': 1}); pg.wait_for_timeout(40)
        check(posted('inputs')[-1] == {'PA7': False}, f'{tag} Band: Start gedrückt → PA7 LOW {posted("inputs")[-1]}')
        btn.dispatch_event('pointerup', {'pointerId': 1}); pg.wait_for_timeout(40)
        check(posted('inputs')[-1] == {}, f'{tag} Band: losgelassen → offen')
        pg.locator('#stage svg g[data-sig="PA1"]').focus(); pg.keyboard.down(' '); pg.wait_for_timeout(30)
        check(posted('inputs')[-1] == {'PA1': False}, f'{tag} Band: „schneller“ mit Leertaste')
        pg.keyboard.up(' '); pg.wait_for_timeout(30)
        # echter Snapshot: 25 % / 50 % aus der Firmware
        feed(data['real25'])
        st = svgtext()
        check('PB4: Tastgrad 25 % · 1,00 kHz (Periode 1,00 ms)' in st, f'{tag} Band: Oszilloskop 25 % (echt)')
        feed(data['real50'])
        st = svgtext()
        check('Tastgrad 50 %' in st and 'Band läuft' in st, f'{tag} Band: 50 % nach Tastendruck (echt)')
        feed(CV['ramp'])
        if big: pg.locator('#stage').screenshot(path=os.path.join(OUT, f'conveyor_ramp_{theme}.png'))
        feed(CV['full'])
        st = svgtext()
        check('befördert' in st and 'umgekippt 0' in st, f'{tag} Band: Zähler am Ausgang')
        if big: pg.locator('#view-parts').screenshot(path=os.path.join(OUT, f'conveyor_full_{theme}.png'))
        # Flaschen im selben Maßstab wie das Band: x = 190 + Weg · 330
        pos = pg.evaluate('''() => [...document.querySelectorAll('#stage svg g[data-bottle]')].map(g => g.getAttribute('transform'))''')
        exp = [400 + bb["x"] * 280 for bb in CV['full']['scene']['bottles']]
        got = [float(t.split('(')[1].split(',')[0]) for t in pos]
        check(len(got) == len(exp) and all(abs(a - e) < 0.11 for a, e in zip(got, exp)), f'{tag} Band: Flaschen am richtigen Ort ({len(got)})')
        feed(CV['tipped'])
        st = svgtext()
        check('⚠ Flaschen gekippt: Anfahren zu ruckartig' in st, f'{tag} Band: Warnung beim harten Start')
        n_fallen = pg.evaluate('''() => [...document.querySelectorAll('#stage svg g[data-bottle]')].filter(g => g.getAttribute('transform').indexOf('rotate') >= 0).length''')
        check(n_fallen >= 1, f'{tag} Band: liegende Flaschen gezeichnet ({n_fallen})')
        if big: pg.locator('#stage').screenshot(path=os.path.join(OUT, f'conveyor_tipped_{theme}.png'))
        feed(CV['jerky'])
        st = svgtext()
        check('Band ruckelt (PWM 5,0 Hz' in st, f'{tag} Band: Ruckeln bei 5 Hz erklärt')
        check(not pg.evaluate(OVER), f'{tag} Band: kein Text über den Bildrand {pg.evaluate(OVER)}')
        check(not pg.evaluate(CLIP), f'{tag} Band: Text passt in Pin-Schild {pg.evaluate(CLIP)}')
        pg.click('#cv-reset'); check(posted('sceneCmd')[-1] == 'resetScore', f'{tag} Band: „Zähler zurücksetzen“ sendet resetScore')
        pg.click('#info-btn'); pg.wait_for_timeout(80)
        inf = pg.inner_text('#info')
        check('INPUT_PULLUP' in inf and 'PB4' in inf and '0,25 m/s' in inf and 'Was ausgewertet wird' not in inf, f'{tag} Band: Beschreibung ohne Prüftabelle')
        if theme == 'dark' and big: pg.locator('#info').screenshot(path=os.path.join(OUT, f'conveyor_info_{theme}.png'))
        if not big: pg.screenshot(path=os.path.join(OUT, f'conveyor_narrow_{theme}.png'), full_page=True)
        # zurück: Szene aus
        pg.select_option('#scenario', 'blinkly')
        check(posted('scene')[-1] == {'id': None}, f'{tag} Wechsel sendet scene=null')
        pg.close()
    b.close()

errors = [e for e in errors if 'favicon' not in e]
check(not errors, f'keine Konsolen-/CSP-Fehler: {errors[:5]}')
print('\n' + ('ALLE PRÜFUNGEN OK' if not fails else f'{len(fails)} FEHLER'))
