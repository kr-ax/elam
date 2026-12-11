# Szenario „Servomotor (PWM)“ (seit 0.11.0) im Headless-Chromium: Menügruppe PWM, Außen-/Innenansicht,
# Funktionsweise, echte ELF (analogWrite 50 Hz), kraftlos, 1 kHz. Hell/dunkel/640 px, kein Überlauf, keine CSP-Fehler.
# Vorher: node tools/ui-check/gen.ts && node tools/ui-check/gen-servomotor.ts
import json, os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
data = json.load(open(os.path.join(OUT, 'servomotor-snaps.json')))
R, S = data['real'], data['synth']
errors, fails = [], []

def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

OVER = '''() => { const svg = document.querySelector('#stage svg'); const out = []; const s = svg.getBoundingClientRect();
  svg.querySelectorAll('text').forEach(t => { if (!t.textContent) return; const r = t.getBoundingClientRect();
    if (r.width && (r.left < s.left - 1 || r.right > s.right + 1 || r.bottom > s.bottom + 1)) out.push(t.textContent); }); return out; }'''
CLIP = '''() => { const svg = document.querySelector('#stage svg'); const out = [];
  const rects = [...svg.querySelectorAll('rect')].filter(r => r.getAttribute('fill') === '#10151f' && +r.getAttribute('width') === 112).map(r => r.getBoundingClientRect());
  svg.querySelectorAll('text').forEach(t => { const b = t.getBoundingClientRect(); const r = rects.find(r => b.top >= r.top - 1 && b.bottom <= r.bottom + 1 && b.left < r.right && b.right > r.left);
    if (r && (b.left < r.left - 0.5 || b.right > r.right + 0.5)) out.push(t.textContent); }); return out; }'''
# Text, der über den Rand seines Feldes (Panel-Rechteck mit fill #121927) oder des Elektronik-Blocks hinausragt
PANEL = '''() => { const svg = document.querySelector('#stage svg'); const out = [];
  const boxes = [...svg.querySelectorAll('rect')].filter(r => ['#121927', '#16233a'].includes(r.getAttribute('fill'))).map(r => r.getBoundingClientRect());
  svg.querySelectorAll('text').forEach(t => { if (!t.textContent) return; const b = t.getBoundingClientRect();
    const cx = (b.left + b.right) / 2, cy = (b.top + b.bottom) / 2;
    const inner = boxes.filter(r => cx > r.left && cx < r.right && cy > r.top && cy < r.bottom).sort((a, c) => a.width * a.height - c.width * c.height)[0];
    if (inner && (b.left < inner.left - 0.5 || b.right > inner.right + 0.5)) out.push(t.textContent); }); return out; }'''

with sync_playwright() as p:
    b = p.chromium.launch()
    for theme, width in (('dark', 1100), ('light', 1100), ('dark', 640)):
        tag = f'[{theme} {width}]'
        big = width > 800
        pg = b.new_page(viewport={'width': width, 'height': 1100})
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errors.append(m.text[:160]) if m.type in ('error', 'warning') else None)
        pg.goto('file://' + os.path.join(OUT, f'page_{theme}.html'))
        posted = lambda cmd: pg.evaluate('c => (window.__posted || []).filter(m => m.cmd === c).map(m => m.value)', cmd)
        feed = lambda s: (pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"servo.elf"}, "*")', s), pg.wait_for_timeout(120))
        svgtext = lambda: pg.text_content('#stage svg')
        shot = lambda name: pg.locator('#stage').screenshot(path=os.path.join(OUT, f'servomotor_{name}_{theme}.png')) if big else None
        groups = pg.eval_on_selector_all('#scenario optgroup', 'e => e.map(g => [g.label, [...g.querySelectorAll("option")].map(o => o.value)])')
        pwm = dict(groups).get('PWM', [])
        check(pwm == ['servomotor', 'servo-schranke', 'foerderband'], f'{tag} Gruppe PWM: Servomotor, Schranke, Förderband {pwm}')
        check('servo-schranke' not in dict(groups).get('Timer', []), f'{tag} Timer ohne PWM-Szenarien')

        pg.select_option('#scenario', 'servomotor')
        check(posted('scene')[-1] == {'id': 'servomotor'}, f'{tag} sendet scene {posted("scene")[-1]}')
        check(pg.is_hidden('#scene-ui'), f'{tag} keine Bedienleiste')
        st = svgtext()
        for w in ['Außenansicht', 'Innenansicht', 'Funktionsweise', 'Regelelektronik', 'Potentiometer', 'Zwischenrad', 'Abtriebsrad', 'Motor + Ritzel', 'D9 · Servo (PWM)', 'analogWrite (16 Bit)', '1 : 12']:
            check(w in st, f'{tag} Text „{w}“')
        check(not any(w in st for w in ['Punkte', 'Auswertung', 'erledigt']), f'{tag} keine Auswertung')
        feed(data['ready'])
        check('Servo: keine Pulse an PC7' in svgtext() and 'Regelung aus' in svgtext(), f'{tag} ohne Pulse: Hinweis, Regelung aus')
        feed(R['s45'])
        st = svgtext()
        check('Servo: Puls 1,00 ms · Periode 20,0 ms → Soll 45°' in st and 'Ist 45°' in st and 'Motor steht' in st, f'{tag} 45° (echte ELF)')
        check('Tastgrad 5,0 %' in st and 'Periode 20,0 ms (50 Hz)' in st, f'{tag} Pulsfolge: Periode, Tastgrad')
        hl = pg.evaluate('''() => [...document.querySelectorAll('#stage svg rect')].filter(r => r.getAttribute('stroke') === '#ffcf5a').length''')
        check(hl == 1, f'{tag} genau eine Tabellenzeile hervorgehoben ({hl})')
        shot('45')
        feed(R['moving'])
        st = svgtext()
        check('Soll 135°' in st and 'Motor dreht → Winkel wird größer' in st and '+' in st, f'{tag} fährt nach 135° (echte ELF)')
        shot('moving')
        feed(R['back'])
        check('Winkel wird kleiner' in svgtext(), f'{tag} fährt zurück (echte ELF)')
        shot('back')
        feed(R['s135'])
        check('Ist 135°' in svgtext() and 'U = 3,74 V' in svgtext(), f'{tag} 135°, Poti-Spannung')
        # Hebel und Abtriebsrad drehen gleich, Ritzel 12-mal so weit
        rots = pg.evaluate('''() => [...document.querySelectorAll('#stage svg g[transform^="rotate"]')].map(g => parseFloat(g.getAttribute('transform').slice(7)))''')
        check(len(rots) >= 5 and abs(rots[0] - R['s135']['scene']['angle']) < 0.01, f'{tag} Hebel dreht mit dem Istwinkel {rots[:5]}')
        feed(S['off'])
        st = svgtext()
        check('Regelung aus – Motor stromlos' in st and 'Pulse fehlen' in st, f'{tag} kraftlos ohne Pulse')
        shot('off')
        feed(S['khz'])
        st = svgtext()
        check('Puls 0,25 ms · Periode 1,00 ms – nicht erkannt' in st and 'zu kurz' in st and '1000 Hz' in st, f'{tag} 1 kHz nicht erkannt')
        shot('khz')
        for k in ('s0', 's180'):
            feed(S[k])
            check(not pg.evaluate(OVER), f'{tag} {k}: kein Text über den Bildrand {pg.evaluate(OVER)}')
            check(not pg.evaluate(PANEL), f'{tag} {k}: Text bleibt im Feld {pg.evaluate(PANEL)}')
            shot(k)
        check(not pg.evaluate(CLIP), f'{tag} Text passt in Pin-Schild {pg.evaluate(CLIP)}')
        pg.click('#info-d summary'); pg.wait_for_timeout(80)
        inf = pg.inner_text('#info')
        check('PC7' in inf and '0,5 ms = 0°' in inf and '2,5 ms = 180°' in inf and 'Potentiometer' in inf and 'Was ausgewertet wird' not in inf, f'{tag} Beschreibung')
        if theme == 'dark' and big: pg.locator('#info').screenshot(path=os.path.join(OUT, f'servomotor_info_{theme}.png'))
        if not big: pg.screenshot(path=os.path.join(OUT, f'servomotor_narrow_{theme}.png'), full_page=True)
        pg.select_option('#scenario', 'blinkly')
        check(posted('scene')[-1] == {'id': None}, f'{tag} Wechsel sendet scene=null')
        pg.close()
    b.close()

errors = [e for e in errors if 'favicon' not in e]
check(not errors, f'keine Konsolen-/CSP-Fehler: {errors[:5]}')
print('\n' + ('ALLE PRÜFUNGEN OK' if not fails else f'{len(fails)} FEHLER'))
