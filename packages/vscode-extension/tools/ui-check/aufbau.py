# „Eigener Aufbau“ (seit 0.17.0) im Headless-Chromium: Gruppe im Menü, Platine mit allen Leisten, Bauteile, Drähte in
# Pegelfarben, LED leuchtet, Taster/Schalter/Poti senden sceneParam, Prüfleiste, Pins live, kaputte Datei. Hell/dunkel/640 px.
# Vorher: node tools/ui-check/gen.ts && node tools/ui-check/gen-aufbau.ts
import json, os, subprocess, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
D = json.load(open(os.path.join(OUT, 'aufbau-data.json')))
errors, fails = [], []
ECHO = subprocess.Popen(['node', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'aufbau-echo.ts')], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

with sync_playwright() as p:
    b = p.chromium.launch()
    for theme, width in (('dark', 1300), ('light', 1300), ('dark', 640)):
        tag = f'[{theme} {width}]'
        big = width > 800
        pg = b.new_page(viewport={'width': width, 'height': 1100}, device_scale_factor=1.25 if big else 1)
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errors.append(m.text[:160]) if m.type in ('error', 'warning') else None)
        pg.goto('file://' + os.path.join(OUT, f'page_{theme}.html'))
        posted = lambda cmd: pg.evaluate('c => (window.__posted || []).filter(m => m.cmd === c).map(m => m.value)', cmd)
        state = {'n': 0, 'list': [dict(x) for x in D['list']]}
        def sync():
            sv = posted('aufbauSave')
            if len(sv) == state['n']: return
            state['n'] = len(sv)
            ECHO.stdin.write(json.dumps(sv[-1]) + '\n'); ECHO.stdin.flush()
            pkg = json.loads(ECHO.stdout.readline())
            state['list'] = [pkg if x['key'] == pkg['key'] else x for x in state['list']]
            pg.evaluate('d => window.postMessage({type:"aufbau", list:d.list, lib:d.lib}, "*")', {'list': state['list'], 'lib': D['lib']}); pg.wait_for_timeout(80)
        feed = lambda s: (pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"aufbau.elf"}, "*")', s), pg.wait_for_timeout(150))
        pg.evaluate('d => window.postMessage({type:"aufbau", list:d.list, lib:d.lib}, "*")', D); pg.wait_for_timeout(100)
        groups = dict(pg.eval_on_selector_all('#scenario optgroup', 'e => e.map(g => [g.label, [...g.querySelectorAll("option")].map(o => o.value)])'))
        check(groups.get('Eigener Aufbau') == ['aufbau:aufbau.elam', 'aufbau:kaputt.elam', 'aufbau:bausteine.elam', 'aufbau:+'], f'{tag} Gruppe Eigener Aufbau {groups.get("Eigener Aufbau")}')
        pg.select_option('#scenario', 'aufbau:aufbau.elam'); pg.wait_for_timeout(100)
        check(posted('scene')[-1] == {'id': 'aufbau', 'key': 'aufbau.elam'}, f'{tag} sendet scene {posted("scene")[-1]}')
        check('Solange S1 gedrückt' in pg.inner_text('#desc'), f'{tag} Aufgabe als Beschreibung')
        n_pins = pg.locator('#stage .ae-pin').count()
        check(n_pins == 76 + 32, f'{tag} alle Stifte und Buchsen: {n_pins}')
        check(pg.locator('#stage .ae-part').count() == 7, f'{tag} 7 Bauteile')
        tip = pg.eval_on_selector('#stage [data-pin="CN10-28"] title', 'e => e.textContent')
        check('PB14' in tip and 'CN10 Pin 28' in tip, f'{tag} Hinweis am Stift: {tip}')
        tip7 = pg.eval_on_selector('#stage [data-pin="CN9-8"] title', 'e => e.textContent')
        check('PA15' in tip7 and 'auch an CN10-23' in tip7, f'{tag} gleicher Pin: {tip7}')
        feed(D['snaps']['idle'])
        bar = pg.inner_text('#scene-ui .ae-bar')
        check('INPUT_PULLUP' in bar, f'{tag} Prüfleiste mit INPUT_PULLUP')
        check('Pins live' in pg.inner_text('#scene-ui') and 'PB2' in pg.inner_text('#scene-ui table'), f'{tag} Pins live')
        if big: pg.locator('#stage').screenshot(path=os.path.join(OUT, f'aufbau_idle_{theme}.png'))
        feed(D['snaps']['pressed'])
        cols = pg.eval_on_selector_all('#stage polyline[stroke-width="3"]', 'e => e.map(x => x.getAttribute("stroke"))')
        check('#f97316' in cols and '#3b82f6' in cols, f'{tag} Pegelfarben HIGH/LOW')
        dash = pg.eval_on_selector_all('#stage polyline[stroke-dasharray="6 6"]', 'e => e.filter(x => x.getAttribute("opacity") === "1").length')
        check(dash >= 1, f'{tag} PWM gestrichelt ({dash})')
        check('PWM 1 kHz' in pg.inner_text('#scene-ui table') or 'PWM 1,00 kHz' in pg.inner_text('#scene-ui table'), f'{tag} PWM in Pins live: ' + pg.inner_text('#scene-ui table').replace('\n', ' | ')[:200])
        if big: pg.locator('#stage').screenshot(path=os.path.join(OUT, f'aufbau_pressed_{theme}.png'))
        # Bedienung
        n0 = len(posted('sceneParam'))
        box = pg.locator('#stage .ae-part.ae-click').nth(1).bounding_box()
        pg.mouse.move(box['x'] + box['width'] / 2, box['y'] + box['height'] / 3); pg.mouse.down(); pg.mouse.up()
        sp = posted('sceneParam')[n0:]
        check({'name': 'b5', 'value': 1} in sp and {'name': 'b5', 'value': 0} in sp, f'{tag} Taster sendet b5 {sp}')
        n0 = len(posted('sceneParam'))
        pot = pg.locator('#stage .ae-part.ae-click').nth(0).bounding_box()
        pg.mouse.move(pot['x'] + pot['width'] / 2, pot['y'] + pot['height'] / 2); pg.mouse.wheel(0, -100); pg.wait_for_timeout(50)
        sp = posted('sceneParam')[n0:]
        check(any(x['name'] == 'p0' for x in sp), f'{tag} Poti sendet p0 {sp}')
        feed(D['snaps']['bright'])
        if big: pg.screenshot(path=os.path.join(OUT, f'aufbau_full_{theme}.png'), full_page=True)
        sx = pg.evaluate('() => document.documentElement.scrollWidth - document.documentElement.clientWidth')
        check(sx <= 1, f'{tag} kein waagrechter Überlauf ({sx})')
        # kaputte Datei
        # Stromfluss (seit 0.17.3)
        pg.check('#scene-ui .ae-tools input[type=checkbox]'); feed(D['snaps']['bright']); pg.wait_for_timeout(250)
        nflow = pg.evaluate('() => [...document.querySelectorAll("#stage polyline[stroke=\'#fde047\']")].filter(x => x.getAttribute("opacity") === "1").length')
        check(nflow >= 4, f'{tag} Stromfluss-Punkte auf {nflow} Drähten')
        off1 = pg.evaluate('() => [...document.querySelectorAll("#stage polyline[stroke=\'#fde047\']")].map(x => x.getAttribute("stroke-dashoffset")).join()')
        pg.wait_for_timeout(200)
        off2 = pg.evaluate('() => [...document.querySelectorAll("#stage polyline[stroke=\'#fde047\']")].map(x => x.getAttribute("stroke-dashoffset")).join()')
        check(off1 != off2, f'{tag} Punkte wandern')
        if big: pg.locator('#stage').screenshot(path=os.path.join(OUT, f'aufbau_flow_{theme}.png'))
        pg.uncheck('#scene-ui .ae-tools input[type=checkbox]')
        # B1 und B2 der Platine
        n0 = len(posted('sceneParam'))
        bb = pg.locator('#stage .ae-b1').bounding_box()
        pg.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); pg.mouse.down(); pg.mouse.up()
        sp = posted('sceneParam')[n0:]
        check({'name': 'B1', 'value': 1} in sp and {'name': 'B1', 'value': 0} in sp, f'{tag} B1 sendet {sp}')
        n0 = len(posted('reset'))
        pg.locator('#stage .ae-b2').click()
        check(len(posted('reset')) == n0 + 1, f'{tag} B2 = Reset')
        # Pins in Sketch übernehmen
        pg.get_by_text('Pins in Sketch übernehmen').click()
        check(posted('aufbauPins')[-1] == {'key': 'aufbau.elam'}, f'{tag} aufbauPins')
        # ---------- Editor (seit 0.17.1) ----------
        pg.locator('#scene-ui .ae-editbtn').click(); pg.wait_for_timeout(120)
        check(pg.locator('#ae-lib .ae-tile').count() == 19, f'{tag} Bibliothek mit 19 Bauteilen ({pg.locator("#ae-lib .ae-tile").count()})')
        check(pg.locator('#scene-ui .ae-editbtn').inner_text().startswith('✓'), f'{tag} Knopf Fertig')
        if big: pg.screenshot(path=os.path.join(OUT, f'aufbau_edit_{theme}.png'), full_page=True)
        pg.fill('#ae-lib input[type=search]', 'servo'); pg.wait_for_timeout(50)
        vis = pg.evaluate('() => [...document.querySelectorAll("#ae-lib .ae-tile")].filter(t => !t.hidden).map(t => t.dataset.typ)')
        check(vis == ['servo'], f'{tag} Suche {vis}')
        pg.fill('#ae-lib input[type=search]', '')
        # Ziehen aus der Bibliothek
        n0 = len(posted('aufbauSave'))
        t = pg.locator('#ae-lib .ae-tile[data-typ="led"]').bounding_box()
        st = pg.locator('#stage svg').bounding_box()
        pg.mouse.move(t['x'] + 20, t['y'] + 20); pg.mouse.down()
        pg.mouse.move(st['x'] + st['width'] * 0.8, st['y'] + st['height'] * 0.15, steps=6); pg.mouse.up(); pg.wait_for_timeout(50); sync()
        sv = posted('aufbauSave')[n0:]
        newp = sv[-1]['config']['bauteile'][-1] if sv else {}
        check(len(sv) == 1 and newp.get('typ') == 'led' and newp.get('id') == 'LED3', f'{tag} neues Bauteil {newp}')
        check('Name' in pg.inner_text('#scene-ui .ae-props'), f'{tag} Eigenschaften des neuen Bauteils')
        # Bauteil wählen, drehen, verschieben (Prüfseite lädt nicht neu: Konfiguration steht im Speicher)
        pg.keyboard.press('r'); pg.wait_for_timeout(30); sync()
        sv = posted('aufbauSave')[-1]['config']['bauteile']
        check(sv[-1].get('drehung') == 90, f'{tag} R dreht ({sv[-1].get("drehung")})')
        n0 = len(posted('aufbauSave'))
        r1 = pg.locator('#stage .ae-part[data-id="R1"]').bounding_box()
        pg.mouse.move(r1['x'] + r1['width'] / 2, r1['y'] + r1['height'] / 2); pg.mouse.down(); pg.mouse.move(r1['x'] + r1['width'] / 2 + 40, r1['y'] + r1['height'] / 2 + 20, steps=4); pg.mouse.up(); sync()
        sv = posted('aufbauSave')[n0:]
        r1n = [p for p in sv[-1]['config']['bauteile'] if p['id'] == 'R1'][0] if sv else {}
        check(len(sv) == 1 and r1n.get('x', 0) > 790, f'{tag} Verschieben {r1n}')
        # Verdrahten: Pin → Knick → Pin
        n0 = len(posted('aufbauSave'))
        pg.keyboard.press('w')
        check('Verdrahten:' in pg.inner_text('#scene-ui .ae-help'), f'{tag} Werkzeug Verdrahten')
        pa = pg.locator('#stage .ae-hit[data-t="Platine:CN10-1"]').bounding_box()
        pg.mouse.click(pa['x'] + pa['width'] / 2, pa['y'] + pa['height'] / 2)
        pg.mouse.click(st['x'] + st['width'] * 0.55, st['y'] + 12)
        pb = pg.locator('#stage .ae-hit[data-t="LED1:A"]').bounding_box()
        pg.mouse.click(pb['x'] + pb['width'] / 2, pb['y'] + pb['height'] / 2); sync()
        sv = posted('aufbauSave')[n0:]
        w = sv[-1]['config']['drähte'][-1] if sv else []
        check(len(sv) == 1 and w[0] == 'Platine:CN10-1' and w[1] == 'LED1:A' and len(w) == 4 and len(w[3]) == 1, f'{tag} neuer Draht {w}')
        locked = sum(pg.locator(f'#stage .ae-hit[data-t="Platine:{x}"]').count() for x in ('CN10-16', 'CN10-10', 'CN7-7', 'CN7-9'))
        check(locked == 0, f'{tag} gesperrte Stifte nicht verdrahtbar ({locked})')
        pg.keyboard.press('Escape')
        # Draht wählen, Farbe ändern; löschen; Rückgängig
        pg.keyboard.press('Escape')
        n0 = len(posted('aufbauSave'))
        mid = pg.evaluate("""() => { const e = document.querySelector('#stage polyline[data-w="0"]'); const p = e.points; const a = p.getItem(0), b = p.getItem(1);
            const q = e.ownerSVGElement.createSVGPoint(); q.x = (a.x + b.x) / 2; q.y = (a.y + b.y) / 2; const r = q.matrixTransform(e.getScreenCTM()); return [r.x, r.y]; }""")
        pg.mouse.click(mid[0], mid[1])
        check('Draht ' in pg.inner_text('#scene-ui .ae-props'), f'{tag} Draht gewählt')
        pg.select_option('#scene-ui .ae-props select', 'grün'); sync()
        sv = posted('aufbauSave')[n0:]
        check(len(sv) == 1 and sv[-1]['config']['drähte'][0][2] == 'grün', f'{tag} Drahtfarbe')
        pg.keyboard.press('Delete'); sync()
        nd = len(posted('aufbauSave')[-1]['config']['drähte'])
        pg.keyboard.press('Control+z'); sync()
        check(len(posted('aufbauSave')[-1]['config']['drähte']) == nd + 1, f'{tag} Löschen und Rückgängig')
        # Beschriftung
        pg.get_by_text('T Beschriftung').click()
        pg.mouse.click(st['x'] + st['width'] * 0.75, st['y'] + st['height'] * 0.05); sync()
        tx = posted('aufbauSave')[-1]['config']['texte']
        check(len(tx) == 1 and tx[0]['text'] == 'Beschriftung', f'{tag} Text gesetzt {tx}')
        pg.fill('#scene-ui .ae-props input[type=text]', 'Ampel'); pg.keyboard.press('Enter'); pg.locator('#scene-ui .ae-props').click(); sync()
        tx = posted('aufbauSave')[-1]['config']['texte']
        check(tx[0]['text'] == 'Ampel', f'{tag} Text geändert {tx}')
        sx = pg.evaluate('() => document.documentElement.scrollWidth - document.documentElement.clientWidth')
        check(sx <= 1, f'{tag} Editor ohne waagrechten Überlauf ({sx})')
        feed(D['snaps']['paused']); check(pg.locator('#ae-lib').count() == 1, f'{tag} angehalten: Editor bleibt')
        feed(D['snaps']['bright']); pg.wait_for_timeout(80)
        check(pg.locator('#ae-lib').count() == 0, f'{tag} Start beendet das Bearbeiten')
        pg.locator('#scene-ui .ae-editbtn').click(); pg.wait_for_timeout(80)
        check(pg.locator('#ae-lib').count() == 1 and len(posted('pause')) >= 1, f'{tag} Bearbeiten im Lauf hält an')
        feed(D['snaps']['bright']); pg.wait_for_timeout(80)
        check(pg.locator('#ae-lib').count() == 1, f'{tag} verspäteter Lauf-Zustand beendet Editor nicht')
        pg.locator('#scene-ui .ae-editbtn').click(); pg.wait_for_timeout(80)
        check(pg.locator('#ae-lib').count() == 0, f'{tag} Bibliothek wieder weg')
        # Bausteine-Aufbau mit Firmware-Zuständen
        pg.select_option('#scenario', 'aufbau:bausteine.elam'); pg.wait_for_timeout(100)
        feed(D['snaps']['teil1'])
        lcd = pg.eval_on_selector_all('#stage .ae-lcd', 'e => e.map(x => x.textContent)')
        check(any('Hallo ELAM' in x for x in lcd), f'{tag} LCD-Text {lcd}')
        vals = pg.eval_on_selector_all('#stage text', 'e => e.map(x => x.textContent).filter(t => /0x|P7|Q7|°C|hell/.test(t))')
        check(any('0x20' in v for v in vals) and any('°C' in v for v in vals), f'{tag} Werte an Bausteinen {vals}')
        if big: pg.locator('#stage').screenshot(path=os.path.join(OUT, f'aufbau_lcd_{theme}.png'))
        feed(D['snaps']['teil2'])
        vals = pg.eval_on_selector_all('#stage text', 'e => e.map(x => x.textContent).filter(t => /Q7|Hz|°/.test(t))')
        check(any('Q7…Q0 = ' in v for v in vals) and any('1000 Hz' in v for v in vals), f'{tag} 595 und Summer {vals}')
        relon = pg.eval_on_selector_all('#stage .ae-relon', 'e => e.map(x => x.getAttribute("opacity"))')
        check(len(relon) > 0, f'{tag} Relais-Anzeige vorhanden {relon}')
        if big: pg.locator('#stage').screenshot(path=os.path.join(OUT, f'aufbau_teil2_{theme}.png'))
        # neuer Aufbau über das Menü
        pg.select_option('#scenario', 'aufbau:+'); pg.wait_for_timeout(50)
        check(len(posted('aufbauNew')) == 1 and pg.eval_on_selector('#scenario', 'e => e.value') == 'aufbau:bausteine.elam', f'{tag} Neuer Aufbau')
        pg.select_option('#scenario', 'aufbau:kaputt.elam'); pg.wait_for_timeout(100)
        check('belegt' in pg.text_content('#stage svg'), f'{tag} Fehlermeldung bei kaputter Datei')
        check(posted('scene')[-1] == {'id': None}, f'{tag} kaputte Datei schaltet Szene ab')
    b.close()
ECHO.stdin.close()
for e in errors: print('ERR ', e)
print('FEHLER:', len(fails) + len(errors))
