# Szenario „Schrittmotor mit H-Brücke (GPIO)“ (seit 0.11.0) im Headless-Chromium: Pin-Schilder, Transistoren,
# Stromweg, Pole, Rotor, Schrittzähler, Schrittverlust. Hell/dunkel/640 px, kein Überlauf, keine CSP-Fehler.
# Vorher: node tools/ui-check/gen.ts && node tools/ui-check/gen-stepper.ts
import json, os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
S = json.load(open(os.path.join(OUT, 'stepper-snaps.json')))
errors, fails = [], []

def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

OVER = '''() => { const svg = document.querySelector('#stage svg'); const out = []; const s = svg.getBoundingClientRect();
  svg.querySelectorAll('text').forEach(t => { if (!t.textContent) return; const r = t.getBoundingClientRect();
    if (r.width && (r.left < s.left - 1 || r.right > s.right + 1 || r.top < s.top - 1 || r.bottom > s.bottom + 1)) out.push(t.textContent); }); return out; }'''
CLIP = '''() => { const svg = document.querySelector('#stage svg'); const out = [];
  const rects = [...svg.querySelectorAll('rect')].filter(r => r.getAttribute('fill') === '#10151f' && +r.getAttribute('width') === 112).map(r => r.getBoundingClientRect());
  svg.querySelectorAll('text').forEach(t => { const b = t.getBoundingClientRect(); const r = rects.find(r => b.top >= r.top - 1 && b.bottom <= r.bottom + 1 && b.left < r.right && b.right > r.left);
    if (r && (b.left < r.left - 0.5 || b.right > r.right + 0.5)) out.push(t.textContent); }); return out; }'''
GREEN = '''() => [...document.querySelectorAll('#stage svg path')].filter(r => r.getAttribute('stroke') === '#3ddc6a' && r.getAttribute('opacity') === '1').length'''
BUBBLES = '''() => [...document.querySelectorAll('#stage svg circle')].filter(c => c.getAttribute('r') === '3.6').length'''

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
        feed = lambda s: (pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"step.elf"}, "*")', s), pg.wait_for_timeout(120))
        svgtext = lambda: pg.text_content('#stage svg')
        shot = lambda name: pg.locator('#stage').screenshot(path=os.path.join(OUT, f'stepper_{name}_{theme}.png')) if big else None
        groups = dict(pg.eval_on_selector_all('#scenario optgroup', 'e => e.map(g => [g.label, [...g.querySelectorAll("option")].map(o => o.value)])'))
        check('schrittmotor' in groups.get('GPIOs', []), f'{tag} Schrittmotor in Gruppe GPIOs')
        pg.select_option('#scenario', 'schrittmotor')
        check(posted('scene')[-1] == {'id': 'stepper'}, f'{tag} sendet scene {posted("scene")[-1]}')
        check(pg.is_visible('#st-next') and 'Nächster Schritt' in pg.text_content('#st-next'), f'{tag} Knopf „Nächster Schritt“')
        n0 = len(posted('sceneCmd')); pg.click('#st-next')
        check(posted('sceneCmd')[n0:] == ['nextStep'], f'{tag} Knopf sendet sceneCmd nextStep {posted("sceneCmd")[n0:]}')
        st = svgtext()
        for w in ['PB3', 'D3 · IN1', 'D5 · IN2', 'D6 · IN3', 'D10 · IN4', 'T1', 'T4', 'Spule A (im Motor)', 'Spule B (im Motor)', 'H-Brücken', 'Vollschritt-Folge', '200 Schritte']:
            check(w in st, f'{tag} Text „{w}“')
        check(not any(w in st for w in ['Punkte', 'Auswertung', 'erledigt']), f'{tag} keine Auswertung')
        check(pg.evaluate(BUBBLES) == 5, f'{tag} Kreis an T2/T4 beider Brücken + Legende ({pg.evaluate(BUBBLES)})')
        check('= invertierter Eingang' in st, f'{tag} Legende invertierter Eingang')
        feed(S['off'])
        st = svgtext()
        check('Spulen stromlos' in st and pg.evaluate(GREEN) == 4, f'{tag} alles LOW: untere Transistoren leiten, kein Strom ({pg.evaluate(GREEN)})')
        feed(S['aPlus'])
        st = svgtext()
        check('IN1 = 1' in st and 'Strom von links nach rechts (A+)' in st and 'Rotor 0°' in st and pg.evaluate(GREEN) == 4, f'{tag} A+ (T1, T4 von A und T2, T4 von B leiten)')
        shot('aplus')
        if theme == 'dark' and big: pg.locator('#scene-ui').screenshot(path=os.path.join(OUT, 'stepper_button_dark.png'))
        feed(S['moving'])
        check('(dreht)' in svgtext(), f'{tag} Rotor dreht')
        shot('moving')
        feed(S['bPlus'])
        st = svgtext()
        check('Strom von links nach rechts (B+)' in st and 'Rotor 90°' in st and 'Schritte (Ansteuerung): 1' in st, f'{tag} B+ → 90°')
        shot('bplus')
        feed(S['aMinus'])
        check('Strom von rechts nach links (A−)' in svgtext() and 'Rotor 180°' in svgtext(), f'{tag} A− → 180°')
        feed(S['half'])
        check('Rotor 45°' in svgtext() and 'Schritte (Ansteuerung): 0,5' in svgtext(), f'{tag} Halbschritt 45°')
        shot('half')
        feed(S['brake'])
        check('kein Strom (IN1 = IN2 = 1)' in svgtext(), f'{tag} 1/1 kurzgeschlossen')
        feed(S['lost'])
        check('40 Schritte verloren' in svgtext(), f'{tag} Schrittverlust angezeigt')
        shot('lost')
        feed(S['back'])
        check('Schritte (Ansteuerung): -5' in svgtext() and '-1,25 Umdrehungen' in svgtext(), f'{tag} rückwärts')
        check(not pg.evaluate(OVER), f'{tag} kein Text über den Bildrand {pg.evaluate(OVER)}')
        check(not pg.evaluate(CLIP), f'{tag} Text passt in Pin-Schild {pg.evaluate(CLIP)}')
        pg.click('#info-d summary'); pg.wait_for_timeout(80)
        inf = pg.inner_text('#info')
        check('PB3' in inf and 'PB0' in inf and 'L298N' in inf and 'kurzgeschlossen' in inf and '10 ms' in inf, f'{tag} Beschreibung')
        if theme == 'dark' and big: pg.locator('#info').screenshot(path=os.path.join(OUT, f'stepper_info_{theme}.png'))
        if not big: pg.screenshot(path=os.path.join(OUT, f'stepper_narrow_{theme}.png'), full_page=True)
        pg.select_option('#scenario', 'blinkly')
        check(posted('scene')[-1] == {'id': None}, f'{tag} Wechsel sendet scene=null')
        pg.close()
    b.close()

errors = [e for e in errors if 'favicon' not in e]
check(not errors, f'keine Konsolen-/CSP-Fehler: {errors[:5]}')
print('\n' + ('ALLE PRÜFUNGEN OK' if not fails else f'{len(fails)} FEHLER'))
