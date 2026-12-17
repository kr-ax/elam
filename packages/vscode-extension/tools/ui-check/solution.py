# Musterlösung (seit 0.12.0; seit 0.19.0 Menüpunkt mit Häkchen im Programm-Menü statt Kästchen): fehlt ohne Lösung, sendet die Szenario-ID, beim Wechsel des Szenarios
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
        # [angehakt, nicht angeboten] wie früher [checked, disabled]
        box = lambda: pg.evaluate('() => { const b = document.getElementById("solution"); return [b.getAttribute("aria-checked") === "true", b.hidden]; }')
        def tick():
            pg.click('#more-btn'); pg.click('#solution')
        pg.select_option('#scenario', 'blinkly')
        state(None, 0)
        check(box() == [False, True], f'{tag} Blinkly ohne Lösung: Checkbox gesperrt {box()}')
        pg.click('#more-btn'); check(pg.is_hidden('#solution') and pg.is_visible('#prog-own'), f'{tag} Menü ohne Punkt Musterlösung'); pg.keyboard.press('Escape')
        pg.select_option('#scenario', 'bahnuebergang')
        check(box() == [False, False], f'{tag} Bahnübergang: Checkbox frei {box()}')
        n0 = len(posted('solution'))
        tick()
        check(posted('solution')[n0:] == ['bahnuebergang'], f'{tag} sendet solution bahnuebergang {posted("solution")[n0:]}')
        state('bahnuebergang', 1, 'Musterlösung: Bahnübergang mit Zug (Timer + GPIO) (eingebaut)')
        check(pg.inner_text('#prog-name') == 'Musterlösung', f'{tag} Taste zeigt „Musterlösung“')
        check(box() == [True, False] and 'Bahnübergang' in pg.text_content('#file') and pg.text_content('#file .fwsrc') == 'Musterlösung', f'{tag} Zustand: angekreuzt, Dateizeile mit Etikett „Musterlösung“ (seit 0.17.8)')
        # Szenario wechseln → aus, solution null
        pg.select_option('#scenario', 'besucherzaehler')
        check(box() == [False, False] and posted('solution')[-1] is None, f'{tag} Wechsel: aus und solution null')
        state(None, 2)
        check(box() == [False, False], f'{tag} Zustand nach Wechsel aus')
        # eigene Firmware neu gebaut während Lösung aktiv → Erweiterung meldet solution null
        tick(); state('besucherzaehler', 3)
        check(box() == [True, False], f'{tag} Besucherzähler angekreuzt')
        state(None, 4)
        check(box() == [False, False], f'{tag} Erweiterung beendet Lösung → Checkbox folgt')
        # alter Zustand ohne neue seq ändert nichts
        tick(); state(None, 4)
        check(box()[0] is True, f'{tag} gleicher Zähler: Checkbox bleibt (keine Rückwirkung)')
        pg.click('#more-btn'); pg.click('#prog-own')
        check(posted('solution')[-1] is None and pg.inner_text('#prog-name') != 'Musterlösung', f'{tag} „Eigenes Programm“ beendet die Musterlösung')
        if theme == 'dark' and width > 800: pg.locator('#hx').screenshot(path=os.path.join(OUT, f'solution_bar_{theme}.png'))
        if width < 800: pg.screenshot(path=os.path.join(OUT, f'solution_narrow_{theme}.png'))
        pg.close()
    b.close()
errors = [e for e in errors if 'favicon' not in e]
check(not errors, f'keine Konsolen-/CSP-Fehler: {errors[:5]}')
print('\n' + ('ALLE PRÜFUNGEN OK' if not fails else f'{len(fails)} FEHLER'))
