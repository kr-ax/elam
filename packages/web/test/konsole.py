"""Eingabefeld der Konsole, „Hängt“ und EEPROM an der gebauten HTML-Datei (seit 0.30.0).
   node build.mjs && python3 test/konsole.py [Bilderordner]"""
import os, sys
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); URL = 'file://' + os.path.join(HERE, '..', 'dist', 'machinula.html')
FIX = os.path.join(HERE, '..', '..', 'vscode-extension', 'test', 'fixtures'); BILD = sys.argv[1] if len(sys.argv) > 1 else None
bad = 0
def ok(name, cond, info=''):
    global bad
    if not cond: bad += 1
    print(('  ok   ' if cond else '  FEHLER ') + name, '' if cond else info)
def laden(g, elf):
    if g.is_hidden('#load'): g.click('#more-btn')
    with g.expect_file_chooser() as fc: g.click('#load')
    fc.value.set_files(os.path.join(FIX, elf)); g.wait_for_timeout(300)
def wartet(g, text): g.wait_for_function('t => document.getElementById("con-out").textContent.includes(t)', arg=text, timeout=8000)
with sync_playwright() as p:
    b = p.chromium.launch()
    for schema in ('light', 'dark'):
        for w, h in ((1366, 768), (390, 780)):
            tag = f'{schema} {w}:'; g = b.new_context(viewport={'width': w, 'height': h}, color_scheme=schema).new_page(); errs = []
            g.on('pageerror', lambda e: errs.append(str(e))); g.goto(URL); g.wait_for_selector('#st-page')
            g.select_option('#scenario', 'blinkly'); laden(g, 'neustart.elf')
            ok(f'{tag} zugeklappt ist das Feld unsichtbar', g.is_hidden('#con-text'))
            g.click('#con-tog'); g.wait_for_timeout(100)
            ok(f'{tag} vor dem Start gesperrt, mit Hinweis', g.is_disabled('#con-text') and 'läuft' in g.get_attribute('#con-text', 'placeholder'))
            g.click('#start'); wartet(g, 'Start Normal 255')
            g.click('#con-text'); g.keyboard.type('w'); g.keyboard.press('Enter'); wartet(g, '42 us=')
            ok(f'{tag} Eingabetaste sendet und leert das Feld', g.input_value('#con-text') == '')
            g.keyboard.type('g'); g.keyboard.press('Enter'); wartet(g, '123456789')
            g.keyboard.press('ArrowUp'); g.keyboard.press('ArrowUp'); ok(f'{tag} ↑ holt frühere Eingaben', g.input_value('#con-text') == 'w'); g.keyboard.press('ArrowDown'); g.keyboard.press('ArrowDown'); ok(f'{tag} ↓ geht zurück', g.input_value('#con-text') == '')
            g.keyboard.type('f r'); ok(f'{tag} Buchstaben und Leertaste lösen keine Kürzel aus', g.input_value('#con-text') == 'f r' and not g.evaluate('document.body.classList.contains("focus")') and g.evaluate('document.getElementById("start").getAttribute("aria-label")') == 'Pause')
            g.fill('#con-text', 's'); g.keyboard.press('Enter'); wartet(g, 'Start Software 42'); ok(f'{tag} nach dem Neustart steht die alte Ausgabe noch da', '123456789' in g.inner_text('#con-out'))
            r = g.evaluate('''() => { const c = document.getElementById("con-in").getBoundingClientRect(), d = document.documentElement; return [c.bottom <= innerHeight, c.left >= 0 && c.right <= innerWidth, d.scrollWidth <= innerWidth, d.scrollHeight - innerHeight]; }''')
            ok(f'{tag} Feld ganz im Fenster', r[1] and r[2] and (w < 860 or r[0] and r[3] <= 0), r)
            if BILD: g.screenshot(path=os.path.join(BILD, f'konsole_{schema}_{w}.png'))
            g.click('#reset'); g.click('#start'); wartet(g, 'Start Normal 42'); ok(f'{tag} EEPROM bleibt nach Reset', True)
            g.select_option('#con-eol', ''); ok(f'{tag} Zeilenende gewählt, Fokus im Feld', g.evaluate('document.activeElement.id') == 'con-text')
            laden(g, 'haenger.elf'); g.click('#start'); g.wait_for_timeout(300); g.fill('#con-text', 'b'); g.focus('#con-text'); g.keyboard.press('Enter'); g.wait_for_selector('#crash:visible')
            ok(f'{tag} „Hängt“', 'Hängt' in g.inner_text('#st-pill') and 'analogWriteResolution() hält das Programm an.' in g.inner_text('#crash-text').replace('\u00a0', ' '), g.inner_text('#crash-text'))
            if BILD: g.screenshot(path=os.path.join(BILD, f'haengt_{schema}_{w}.png'))
            if w > 1000:
                g.mouse.click(600, 700); g.click('#nav-lang'); g.wait_for_timeout(200)
                ok(f'{tag} englisch', g.get_attribute('#con-text', 'placeholder') == 'Press Enter to send text' and 'No line ending' in g.inner_text('#con-eol'), g.get_attribute('#con-text', 'placeholder'))
            ok(f'{tag} keine Fehler auf der Seite', not errs, errs)
    c = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True); g = c.new_page(); g.goto(URL); g.wait_for_selector('#st-page'); g.select_option('#scenario', 'blinkly'); g.tap('#con-tog'); g.wait_for_timeout(200)
    r = g.evaluate('["con-text", "con-eol", "con-clear"].map((i) => document.getElementById(i).getBoundingClientRect().height).concat(document.documentElement.scrollWidth)')
    ok('Touch: Feld und Tasten mindestens 44 px hoch, nichts breiter als das Fenster', min(r[:3]) >= 43.5 and r[3] <= 390, r)
    if BILD: g.screenshot(path=os.path.join(BILD, 'konsole_touch.png'))
    b.close()
print('alles ok' if not bad else f'{bad} Fehler'); sys.exit(1 if bad else 0)
