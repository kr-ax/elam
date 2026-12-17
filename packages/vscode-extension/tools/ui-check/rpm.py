# Szenario „Drehzahlmessung mit Capture-Compare“ (seit 0.13.0) im Headless-Chromium: Scheibe, Signal, Zählerbalken,
# Rechnung, Schieber. Hell/dunkel/640 px, kein Überlauf, keine CSP-Fehler.
# Vorher: node tools/ui-check/gen.ts && node tools/ui-check/gen-rpm.ts
import json, os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
S = json.load(open(os.path.join(OUT, 'rpm-snaps.json')))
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
        feed = lambda s: (pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"cap.elf"}, "*")', s), pg.wait_for_timeout(120))
        svgtext = lambda: pg.text_content('#stage svg')
        shot = lambda name: pg.locator('#stage').screenshot(path=os.path.join(OUT, f'rpm_{name}_{theme}.png')) if big else None
        groups = dict(pg.eval_on_selector_all('#scenario optgroup', 'e => e.map(g => [g.label, [...g.querySelectorAll("option")].map(o => o.value)])'))
        check('drehzahl' in groups.get('Timer', []), f'{tag} Drehzahl in Gruppe Timer')
        pg.select_option('#scenario', 'drehzahl')
        check(posted('scene')[-1] == {'id': 'rpm'}, f'{tag} sendet scene {posted("scene")[-1]}')
        check(pg.is_visible('#rpm-slider'), f'{tag} Schieber Drehzahl')
        n0 = len(posted('sceneParam')); pg.fill('#rpm-slider', '600')
        check(posted('sceneParam')[n0:][-1:] == [{'name': 'rpm', 'value': 600}], f'{tag} Schieber sendet rpm=600 {posted("sceneParam")[n0:]}')
        st = svgtext()
        for w in ['PB4', 'D5 · TIM3_CH1', 'EE-SX672', 'Pull-up', 'Zähler CNT', 'Capture-Compare Kanal 1']:
            check(w in st, f'{tag} Text „{w}“')
        feed(S['off'])
        check('noch nicht eingeschaltet' in svgtext(), f'{tag} vor dem Einschalten')
        feed(S['r1500'])
        st = svgtext()
        check('Δ = CCR1 neu − CCR1 alt = 400 Schritte' in st and 'n = 60 s / T = 1500 1/min' in st and '1 Schritt = 0,100 ms' in st, f'{tag} 1500 1/min: Δ 400, Rechnung')
        check('CCR1 neu' in st and 'CCR1 alt' in st, f'{tag} Marken CCR1 alt/neu')
        shot('1500')
        feed(S['r600'])
        st = svgtext()
        check('= 1000 Schritte' in st and '= 600 1/min' in st, f'{tag} 600 1/min: Δ 1000')
        check('Scheibe unterbricht den Strahl' in st and 'PB4 = 0 (LOW)' in st, f'{tag} Seitenansicht: Strahl unterbrochen → LOW')
        shot('600')
        feed(S['hole'])
        st = svgtext()
        check('Loch im Strahl' in st and 'PB4 = 1 (HIGH)' in st and 'Seitenansicht Gabellichtschranke' in st, f'{tag} Seitenansicht: Loch im Strahl → HIGH')
        shot('hole')
        feed(S['r0'])
        check('Motor steht' in svgtext(), f'{tag} Stillstand')
        check(not any(w in svgtext() for w in ['Punkte', 'Auswertung', 'erledigt']), f'{tag} keine Auswertung')
        check(pg.evaluate(OVER) == [], f'{tag} kein Text außerhalb {pg.evaluate(OVER)}')
        pg.close()
    b.close()
check(errors == [], f'keine Konsolenfehler {errors[:3]}')
print('FERTIG', 'FEHLER: ' + str(len(fails)) if fails else 'alles ok')
