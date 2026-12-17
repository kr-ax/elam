# Szenario „Zutritt mit RFID-Karte (UART)“ (seit 0.13.0) im Headless-Chromium: Schrank, Karten, Busmonitor, Lupe.
# Vorher: node tools/ui-check/gen.ts && node tools/ui-check/gen-rfid.ts
import json, os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
S = json.load(open(os.path.join(OUT, 'rfid-snaps.json')))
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
        feed = lambda s: (pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"uart.elf"}, "*")', s), pg.wait_for_timeout(120))
        svgtext = lambda: pg.text_content('#stage svg')
        shot = lambda name: pg.locator('#stage').screenshot(path=os.path.join(OUT, f'rfid_{name}_{theme}.png')) if big else None
        groups = dict(pg.eval_on_selector_all('#scenario optgroup', 'e => e.map(g => [g.label, [...g.querySelectorAll("option")].map(o => o.value)])'))
        check('rfid-zutritt' in groups.get('UART', []), f'{tag} RFID in Gruppe UART')
        pg.select_option('#scenario', 'rfid-zutritt')
        check(posted('scene')[-1] == {'id': 'rfid'}, f'{tag} sendet scene')
        n0 = len(posted('sceneParam')); pg.click('#rfid-pause')
        check(posted('sceneParam')[n0:] == [{'name': 'pause', 'value': 1}], f'{tag} Checkbox Anhalten')
        pg.click('#rfid-pause')
        st = svgtext()
        for w in ['ID-12LA', 'PB7', 'D0 · USART1_RX', 'Busmonitor', 'Meister', 'Huber', 'Azubi', 'Lupe']:
            check(w in st, f'{tag} Text „{w}“')
        feed(S['idle'])
        check('Noch kein Rahmen' in svgtext(), f'{tag} Ruhe')
        feed(S['mid'])
        st = svgtext()
        check('Leser sendet' in st and 'von 16 Bytes gesendet' in st, f'{tag} Rahmen läuft')
        shot('mid')
        feed(S['done'])
        st = svgtext()
        check('16 von 16 Bytes gesendet' in st and 'Azubi' in st and 'ETX' in st, f'{tag} Rahmen fertig')
        shot('done')
        # Byte 2 ('0' = 30h) anklicken → Lupe
        pg.locator('#stage svg .kp-key').nth(3 + 1).click()
        st = svgtext()
        check('Byte 2 von 16' in st and '30h = 48' in st and '„0“' in st, f'{tag} Lupe auf Byte 2')
        shot('lupe')
        n0 = len(posted('sceneParam')); pg.locator('#stage svg .kp-key').nth(0).click()
        check(posted('sceneParam')[n0:] == [{'name': 'card', 'value': 0}], f'{tag} Karte 1 sendet card=0')
        check(not any(w in svgtext() for w in ['Punkte', 'Auswertung', 'erledigt']), f'{tag} keine Auswertung')
        check(pg.evaluate(OVER) == [], f'{tag} kein Text außerhalb {pg.evaluate(OVER)}')
        pg.close()
    b.close()
check(errors == [], f'keine Konsolenfehler {errors[:3]}')
print('FERTIG', 'FEHLER: ' + str(len(fails)) if fails else 'alles ok')
