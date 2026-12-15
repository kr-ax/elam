# Checkbox „Musterlösung“ (seit 0.12.0): gesperrt ohne Lösung, sendet die Szenario-ID, beim Wechsel des Szenarios
# aus + 'solution' null, folgt dem Zustand der Erweiterung (solutionSeq). Hell/dunkel/640 px, keine CSP-Fehler.
# Vorher: node tools/ui-check/gen.ts
import json, os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
snaps = json.load(open(os.path.join(OUT, 'snaps.json')))
base = snaps['blink']
errors, fails = [], []

def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

with sync_playwright() as p:
    b = p.chromium.launch()
    for theme, width in (('dark', 1100), ('light', 1100), ('dark', 640)):
        tag = f'[{theme} {width}]'
        pg = b.new_page(viewport={'width': width, 'height': 900})
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errors.append(m.text[:160]) if m.type in ('error', 'warning') else None)
        pg.goto('file://' + os.path.join(OUT, f'page_{theme}.html'))
        posted = lambda cmd: pg.evaluate('c => (window.__posted || []).filter(m => m.cmd === c).map(m => m.value)', cmd)
        def state(sol, seq, file='firmware.elf'):
            pg.evaluate('a => window.postMessage(a, "*")', {'type': 'state', 'snapshot': base, 'file': file, 'solutions': ['bahnuebergang', 'besucherzaehler'], 'solution': sol, 'solutionSeq': seq})
            pg.wait_for_timeout(100)
        box = lambda: pg.evaluate('() => { const b = document.getElementById("solution"); return [b.checked, b.disabled]; }')
        pg.select_option('#scenario', 'blinkly')
        state(None, 0)
        check(box() == [False, True], f'{tag} Blinkly ohne Lösung: Checkbox gesperrt {box()}')
        check('keine Musterlösung' in pg.get_attribute('#sol-label', 'title'), f'{tag} Hinweis im Tooltip')
        pg.select_option('#scenario', 'bahnuebergang')
        check(box() == [False, False], f'{tag} Bahnübergang: Checkbox frei {box()}')
        n0 = len(posted('solution'))
        pg.check('#solution')
        check(posted('solution')[n0:] == ['bahnuebergang'], f'{tag} sendet solution bahnuebergang {posted("solution")[n0:]}')
        state('bahnuebergang', 1, 'Musterlösung: Bahnübergang mit Zug (Timer + GPIO) (eingebaut)')
        check(box() == [True, False] and 'Bahnübergang' in pg.text_content('#file') and pg.inner_text('#file .fwsrc') == 'Musterlösung', f'{tag} Zustand: angekreuzt, Dateizeile mit Etikett „Musterlösung“ (seit 0.17.8)')
        # Szenario wechseln → aus, solution null
        pg.select_option('#scenario', 'besucherzaehler')
        check(box() == [False, False] and posted('solution')[-1] is None, f'{tag} Wechsel: aus und solution null')
        state(None, 2)
        check(box() == [False, False], f'{tag} Zustand nach Wechsel aus')
        # eigene Firmware neu gebaut während Lösung aktiv → Erweiterung meldet solution null
        pg.check('#solution'); state('besucherzaehler', 3)
        check(box() == [True, False], f'{tag} Besucherzähler angekreuzt')
        state(None, 4)
        check(box() == [False, False], f'{tag} Erweiterung beendet Lösung → Checkbox folgt')
        # alter Zustand ohne neue seq ändert nichts
        pg.check('#solution'); state(None, 4)
        check(box()[0] is True, f'{tag} gleicher Zähler: Checkbox bleibt (keine Rückwirkung)')
        lab = pg.locator('#sol-label').bounding_box(); sel = pg.locator('#scenario').bounding_box()
        check(lab['width'] > 60 and lab['height'] < 40, f'{tag} Beschriftung einzeilig {lab}')
        if theme == 'dark' and width > 800: pg.locator('#hx').screenshot(path=os.path.join(OUT, f'solution_bar_{theme}.png'))
        if width < 800: pg.screenshot(path=os.path.join(OUT, f'solution_narrow_{theme}.png'))
        pg.close()
    b.close()
errors = [e for e in errors if 'favicon' not in e]
check(not errors, f'keine Konsolen-/CSP-Fehler: {errors[:5]}')
print('\n' + ('ALLE PRÜFUNGEN OK' if not fails else f'{len(fails)} FEHLER'))
