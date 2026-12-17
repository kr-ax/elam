# Szenario „Codeschloss mit Matrixtastatur“ (seit 0.13.0) im Headless-Chromium: Matrix, Pin-Schilder, Stromweg,
# Tür/LEDs, Maus auf Tasten (sceneParam k0…k15), Checkbox Prellen. Hell/dunkel/640 px, kein Überlauf, keine CSP-Fehler.
# Vorher: node tools/ui-check/gen.ts && node tools/ui-check/gen-keypad.ts
import json, os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
S = json.load(open(os.path.join(OUT, 'keypad-snaps.json')))
errors, fails = [], []

def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

OVER = '''() => { const svg = document.querySelector('#stage svg'); const out = []; const s = svg.getBoundingClientRect();
  svg.querySelectorAll('text').forEach(t => { if (!t.textContent || t.closest('.xn')) return; const r = t.getBoundingClientRect();
    if (r.width && (r.left < s.left - 1 || r.right > s.right + 1 || r.top < s.top - 1 || r.bottom > s.bottom + 1)) out.push(t.textContent); }); return out; }'''
HOT = '''() => [...document.querySelectorAll('#stage svg path')].filter(p => p.getAttribute('stroke') === '#f5a524' && (p.getAttribute('d') || '').length > 0 && p.getAttribute('opacity') !== '0').length'''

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
        feed = lambda s: (pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"kp.elf"}, "*")', s), pg.wait_for_timeout(120))
        svgtext = lambda: pg.text_content('#stage svg')
        shot = lambda name: pg.locator('#stage').screenshot(path=os.path.join(OUT, f'keypad_{name}_{theme}.png')) if big else None
        groups = dict(pg.eval_on_selector_all('#scenario optgroup', 'e => e.map(g => [g.label, [...g.querySelectorAll("option")].map(o => o.value)])'))
        check('codeschloss' in groups.get('GPIOs', []), f'{tag} Codeschloss in Gruppe GPIOs')
        pg.select_option('#scenario', 'codeschloss')
        check(posted('scene')[-1] == {'id': 'keypad'}, f'{tag} sendet scene {posted("scene")[-1]}')
        check(pg.is_visible('#kp-bounce'), f'{tag} Checkbox Tasten prellen')
        n0 = len(posted('sceneParam')); pg.click('#kp-bounce')
        check(posted('sceneParam')[n0:] == [{'name': 'bounce', 'value': 1}], f'{tag} Checkbox sendet bounce=1 {posted("sceneParam")[n0:]}')
        pg.click('#kp-bounce')
        st = svgtext()
        for w in ['PC7', 'D9 · R1', 'D6 · R4', 'PB4', 'D5 · C1', 'D2 · C4', 'D10 · LED grün', 'D11 · LED rot', 'D12 · Türöffner', 'Tastenmatrix 4×4', 'Schaltschrank', 'Elektrofachkräfte', '3,3 V', '10 k']:
            check(w in st, f'{tag} Text „{w}“')
        check(not any(w in st for w in ['Punkte', 'Auswertung', 'erledigt', 'richtig', 'falsch']), f'{tag} keine Auswertung')
        check(not any(w in st for w in ['Zeilen: Eingang', 'Abfrage Spalte', 'lesen 1']), f'{tag} keine Erklär-/Statuszeilen (seit 0.17.9)')
        feed(S['idle'])
        st = svgtext()
        check('R1 = 1' in st and 'Abfrage' not in st and 'Gerade keine' not in st and pg.evaluate(HOT) == 0, f'{tag} Ruhe: alle Zeilen 1, kein Stromweg')
        feed(S['scan5'])
        st = svgtext()
        check('R2 = 0' in st and 'C2 = 0' in st and pg.evaluate(HOT) >= 3, f'{tag} Taste 5 bei Spalte C2: Stromweg ({pg.evaluate(HOT)})')
        shot('scan5')
        feed(S['held5'])
        check('C4 = 0' in svgtext() and pg.evaluate(HOT) == 0, f'{tag} Taste 5 gehalten, Spalte C4 aktiv: kein Stromweg')
        feed(S['open'])
        st = svgtext()
        check('Tür entriegelt' in st and '= 1' in st, f'{tag} Tür entriegelt, Ausgänge = 1')
        shot('open')
        feed(S['wrong'])
        check('Tür verriegelt' in svgtext(), f'{tag} rote LED, Tür zu')
        feed(S['ghost'])
        st = svgtext()
        check('R2 = 0' in st and pg.evaluate(HOT) >= 3, f'{tag} Geistertaste 5 bei Spalte C2 (Stromweg)')
        shot('ghost')
        # Maus: Taste 7 im Schaltschrank-Tastenfeld drücken
        boxes = pg.locator('#stage svg .kp-key')
        check(boxes.count() == 32, f'{tag} 32 klickbare Tasten (Matrix + Tür) ({boxes.count()})')
        n0 = len(posted('sceneParam'))
        bb = boxes.nth(16 + 8).bounding_box()
        pg.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); pg.mouse.down(); pg.mouse.up()
        check(posted('sceneParam')[n0:] == [{'name': 'k8', 'value': 1}, {'name': 'k8', 'value': 0}], f'{tag} Taste 7 sendet k8=1, k8=0 {posted("sceneParam")[n0:]}')
        check(pg.evaluate(OVER) == [], f'{tag} kein Text außerhalb {pg.evaluate(OVER)}')
        pg.close()
    b.close()
check(errors == [], f'keine Konsolenfehler {errors[:3]}')
print('FERTIG', 'FEHLER: ' + str(len(fails)) if fails else 'alles ok')
