# Werkzeuge am Bauteil (seit 0.18.0): schwebende Leiste über dem ausgewählten Bauteil (Beschreibung, Drehen, Bezeichnung,
# Löschen), im Lauf beim Überfahren nur „Beschreibung“; Bezeichnung mit der Maus verschieben (bez), zurücksetzen.
# Vorher: node tools/ui-check/gen.ts && node tools/ui-check/gen-aufbau.ts
import json, os, subprocess, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
D = json.load(open(os.path.join(OUT, 'aufbau-data.json')))
ECHO = subprocess.Popen(['node', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'aufbau-echo.ts')], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
fails, errors = [], []
def check(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c: fails.append(m)

with sync_playwright() as p:
    b = p.chromium.launch()
    for theme in ('dark', 'light'):
        tag = f'[{theme}]'
        pg = b.new_page(viewport={'width': 1300, 'height': 1000})
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto('file://' + os.path.join(OUT, f'page_{theme}.html'))
        posted = lambda cmd: pg.evaluate('c => (window.__posted || []).filter(m => m.cmd === c).map(m => m.value)', cmd)
        st = {'n': 0, 'list': [dict(x) for x in D['list']]}
        def sync():
            sv = posted('aufbauSave')
            if len(sv) == st['n']: return
            st['n'] = len(sv)
            ECHO.stdin.write(json.dumps(sv[-1]) + '\n'); ECHO.stdin.flush()
            pkg = json.loads(ECHO.stdout.readline())
            st['list'] = [pkg if x['key'] == pkg['key'] else x for x in st['list']]
            pg.evaluate('d => window.postMessage({type:"aufbau", list:d.list, lib:d.lib}, "*")', {'list': st['list'], 'lib': D['lib']}); pg.wait_for_timeout(80)
        pg.evaluate('d => window.postMessage({type:"aufbau", list:d.list, lib:d.lib}, "*")', D); pg.wait_for_timeout(100)
        pg.select_option('#scenario', 'aufbau:aufbau.machinula'); pg.wait_for_timeout(100)
        pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"aufbau.elf"}, "*")', D['snaps']['idle']); pg.wait_for_timeout(120)
        # im Lauf: Überfahren zeigt „Beschreibung“
        led = pg.locator('#stage .ae-part[data-id="LED1"]').bounding_box()
        pg.mouse.move(led['x'] + led['width'] / 2, led['y'] + led['height'] / 2); pg.wait_for_timeout(700)
        check(pg.locator('.ae-bub').count() == 1 and pg.locator('#ae-ftb').count() == 0 and 'LED1' in pg.inner_text('.ae-bub'), f'{tag} Lauf: Überfahren zeigt die Wertanzeige')
        fb = pg.locator('.ae-bub').bounding_box()
        check(fb['y'] + fb['height'] <= led['y'] + 2 or fb['y'] >= led['y'] + led['height'] - 2, f'{tag} Leiste verdeckt das Bauteil nicht')
        pg.click('.ae-bub button[aria-label="Beschreibung"]'); check(posted('partInfo')[-1] == {'typ': 'led'}, f'{tag} Beschreibung öffnet das Fenster {posted("partInfo")}')
        pg.mouse.move(5, 5); pg.wait_for_timeout(900)
        check(pg.locator('.ae-bub').count() == 0, f'{tag} Leiste verschwindet beim Weggehen')
        # Bearbeiten: Auswahl zeigt die ganze Leiste
        pg.click('#ae-tb .ae-editbtn'); pg.wait_for_timeout(150)
        pg.click('#ae-tb button[data-tip="Ganzen Aufbau einpassen"]'); pg.wait_for_timeout(100)
        led = pg.locator('#stage .ae-part[data-id="LED1"]').bounding_box()
        pg.mouse.click(led['x'] + led['width'] / 2, led['y'] + led['height'] / 2); pg.wait_for_timeout(150)
        names = [t.split('\n')[-1] for t in pg.locator('#ae-ftb button').all_inner_texts()]
        check(names == ['Eigenschaften …', 'Beschreibung', 'Drehen (R)', 'Bezeichnung', 'Löschen'], f'{tag} Bearbeiten: Leiste {names}')
        pg.locator('#ae-ftb button', has_text='Eigenschaften').click(); pg.wait_for_timeout(80)
        check(pg.locator('#ae-ctx').count() == 1 and 'Farbe' in pg.inner_text('#ae-ctx'), f'{tag} „Eigenschaften …“ öffnet das Menü mit den Eigenschaften')
        pg.keyboard.press('Escape'); pg.wait_for_timeout(40)
        led = pg.locator('#stage .ae-part[data-id="LED1"]').bounding_box()
        pg.mouse.click(led['x'] + led['width'] / 2, led['y'] + led['height'] / 2); pg.wait_for_timeout(120)
        pg.locator('#ae-ftb button', has_text='Bezeichnung').click(); pg.wait_for_timeout(60)
        check(pg.locator('#ae-tb .ae-status').count() == 0, f'{tag} kein Hinweistext in der Menüleiste (seit 0.20.0)')
        lab = pg.locator('#stage text.ae-lab[data-id="LED1"]').bounding_box()
        pg.mouse.move(lab['x'] + lab['width'] / 2, lab['y'] + lab['height'] / 2); pg.mouse.down()
        pg.mouse.move(lab['x'] + lab['width'] / 2 + 60, lab['y'] + lab['height'] / 2 + 30, steps=5); pg.mouse.up(); pg.wait_for_timeout(60)
        sv = posted('aufbauSave')[-1]['config']['bauteile']
        bez = [x for x in sv if x['id'] == 'LED1'][0].get('bez')
        check(bez is not None and bez[0] > 40 and bez[1] > 15 and 1.6 < bez[0] / bez[1] < 2.4, f'{tag} Bezeichnung verschoben, gespeichert als bez {bez}')
        sync()
        lab2 = pg.locator('#stage text.ae-lab[data-id="LED1"]').bounding_box()
        check(lab2['x'] > lab['x'] + 20, f'{tag} Bezeichnung steht an der neuen Stelle')
        # Kontextmenü: zurücksetzen
        led = pg.locator('#stage .ae-part[data-id="LED1"]').bounding_box()
        pg.mouse.click(led['x'] + led['width'] / 2, led['y'] + led['height'] / 2, button='right'); pg.wait_for_timeout(60)
        items = pg.locator('#ae-ctx .ae-ci').all_inner_texts()
        check(any('Beschreibung' in i for i in items) and any('Bezeichnung zurücksetzen' in i for i in items), f'{tag} Kontextmenü mit Beschreibung und Zurücksetzen')
        pg.locator('#ae-ctx .ae-ci', has_text='Bezeichnung zurücksetzen').click(); pg.wait_for_timeout(60)
        sv = posted('aufbauSave')[-1]['config']['bauteile']
        check('bez' not in [x for x in sv if x['id'] == 'LED1'][0], f'{tag} zurückgesetzt')
        sync()
        if theme == 'light': pg.screenshot(path=os.path.join(OUT, 'ftb_light.png'))
        # Leitung: im Bearbeiten eigene Leiste
        hit = pg.locator('#stage polyline[data-w]').nth(3).bounding_box()
        pg.evaluate('() => { const h = document.querySelectorAll("#stage polyline[data-w]")[3]; const r = h.getBoundingClientRect(); const pts = h.getAttribute("points").split(" ")[0]; window.__p0 = pts; }')
        pg.evaluate('''() => { const h = document.querySelectorAll("#stage polyline[data-w]")[3]; h.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 })); }''')
        pg.wait_for_timeout(120)
        wn = [t.split('\n')[-1] for t in pg.locator('#ae-ftb button').all_inner_texts()]
        check(wn[0] == 'Farbe …' and wn[-1] == 'Löschen', f'{tag} Leitung gewählt: Leiste {wn}')
        # Andere Ansicht: Die Leiste geht mit (seit 0.27.0; bis 0.26.0 blieb sie über „Signale“, „Pins“ … stehen und löschte dort weiter)
        fort = []
        for nav in ('timing', 'pins', 'timer', 'cpu', 'start'): pg.click('#nav-' + nav); pg.wait_for_timeout(60); fort.append(pg.locator('#ae-ftb').is_visible())
        pg.click('#nav-sketch'); pg.wait_for_timeout(120)
        check(not any(fort) and pg.locator('#ae-ftb').is_visible(), f'{tag} Leiste nur im Versuchsaufbau {fort}')
        pg.select_option('#scenario', 'ampel'); pg.wait_for_timeout(120)
        check(pg.locator('#ae-ftb').count() == 0, f'{tag} andere Lernsituation: keine Leiste')
        pg.select_option('#scenario', 'aufbau:aufbau.machinula'); pg.wait_for_timeout(200)
        if not pg.evaluate('() => AE.edit'): pg.click('#ae-tb .ae-editbtn'); pg.wait_for_timeout(150)
        # Lauf: Klick auf eine Leitung startet das Bearbeiten mit dieser Leitung
        pg.click('#ae-tb .ae-editbtn'); pg.wait_for_timeout(150)
        check(pg.evaluate('() => AE.edit') is False, f'{tag} Bearbeiten beendet')
        pg.evaluate('''() => { const h = document.querySelectorAll("#stage polyline[data-w]")[3]; h.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 })); }''')
        pg.wait_for_timeout(200)
        check(pg.evaluate('() => AE.edit && AE.sel && AE.sel.kind === "wire"') is True and pg.locator('#stage .ae-h').count() > 0, f'{tag} Lauf: Klick auf Leitung → bearbeiten mit Griffen')
        pg.close()
    b.close()
print('Konsole/Fehler:', errors or 'keine')
print('FEHLER:', len(fails) + len(errors))
