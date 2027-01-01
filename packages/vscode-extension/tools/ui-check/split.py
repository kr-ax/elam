# Geteilte Ansicht (seit 0.18.0, bis 0.18.1 „Nebeneinander“): Lernsituation links, Signale/Pins/Timer rechts, gleichzeitig
# sichtbar und bestellt; Trennleiste ziehbar; „⇄ Seiten tauschen“ (0.18.2); „✕ Geteilte Ansicht beenden“ behält die linke
# Hälfte (0.18.2); seit 0.19.1 Taste ◫ ▾ in der Kopfleiste mit Menü (welche Ansicht in die zweite Hälfte, ✓, „Geteilte Ansicht
# beenden“), ⇄ daneben nur bei offener Teilung, keine Titelzeile in der Teilung. Schmales Fenster: untereinander, ⇄ tauscht oben/unten.
# Vorher: node tools/ui-check/gen.ts && node tools/ui-check/gen-crossing.ts && node tools/ui-check/gen-timer.ts
import json, os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
C = json.load(open(os.path.join(OUT, 'crossing-snaps.json')))
T = json.load(open(os.path.join(OUT, 'timer-snaps.json')))
fails, errors = [], []
def check(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c: fails.append(m)

with sync_playwright() as p:
    b = p.chromium.launch()
    for theme, width in (('dark', 1600), ('light', 1600), ('dark', 900)):
        tag = f'[{theme} {width}]'
        pg = b.new_page(viewport={'width': width, 'height': 950})
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto('file://' + os.path.join(OUT, f'page_{theme}.html'))
        posted = lambda cmd: pg.evaluate('c => (window.__posted || []).filter(m => m.cmd === c).map(m => m.value)', cmd)
        feed = lambda s: (pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"x.elf", speedValue:"1"}, "*")', s), pg.wait_for_timeout(80))
        def split_to(a): pg.click('#split-btn'); pg.click(f'#split-menu [data-split="{a}"]')
        def split_end(): pg.click('#split-close')   # seit 0.20.0: ✕ in der Leiste der zweiten Hälfte
        pg.select_option('#scenario', 'bahnuebergang'); feed(C['real'])
        # Menü ohne Teilung: Bereiche ohne Häkchen, kein „Beenden“, MQTT nur bei der Wetterstation; Esc schließt
        pg.click('#split-btn')
        check(pg.is_visible('#split-menu') and pg.get_attribute('#split-btn', 'aria-expanded') == 'true' and pg.locator('#split-end').count() == 0 and pg.is_hidden('#split-mqtt') and pg.is_hidden('#split-head')
              and pg.locator('#split-menu [aria-checked="true"]').count() == 0, f'{tag} Menü ohne Teilung')
        check(pg.locator('#split-menu .mh').count() == 0, f'{tag} Menü ohne zusätzliche Überschrift')
        pg.keyboard.press('Escape'); check(pg.is_hidden('#split-menu'), f'{tag} Esc schließt das Menü')
        # Timer in die zweite Hälfte laden (aus der Lernsituation heraus)
        split_to('timer')
        for s in T['live'][:3]: feed(s)
        feed(C['real'])
        check('split' in (pg.get_attribute('#main', 'class') or ''), f'{tag} geteilte Ansicht an')
        check(pg.is_visible('#view-parts') and pg.is_visible('#sub-timer'), f'{tag} Lernsituation und Timer sichtbar')
        check(posted('tmview')[-1] is True, f'{tag} Timer-Daten bestellt')
        lp = pg.locator('#view-parts').bounding_box(); rp = pg.locator('#tab-dbg').bounding_box()
        if width > 1000:
            check(lp['x'] + lp['width'] <= rp['x'] + 1 and abs(lp['y'] - rp['y']) < 60, f'{tag} nebeneinander ({lp["x"]:.0f}+{lp["width"]:.0f} | {rp["x"]:.0f})')
            # Trennleiste ziehen
            bar = pg.locator('#split-bar').bounding_box()
            pg.mouse.move(bar['x'] + 6, bar['y'] + 100); pg.mouse.down(); pg.mouse.move(bar['x'] + 6 - 200, bar['y'] + 100, steps=5); pg.mouse.up()
            check(30 <= pg.evaluate('() => window.__st.splitL') < 46, f'{tag} Trennleiste verschoben: {pg.evaluate("() => window.__st.splitL")} %')
            sw = pg.evaluate('() => document.getElementById("tm-svg").getBoundingClientRect().width')
            check(sw > 560, f'{tag} Timer-Schaltbild breit genug ({sw:.0f} px)')
            pg.screenshot(path=os.path.join(OUT, f'split_timer_{theme}.png'))
        else:
            check(rp['y'] >= lp['y'] + lp['height'] - 5, f'{tag} schmal: untereinander')
        # Taster in der Lernsituation bleibt bedienbar (Bahnübergang: Knopf „Nächster Zug jetzt“)
        check(pg.is_visible('#x-now'), f'{tag} Bedienung der Lernsituation sichtbar')
        # Leiste: Signale daneben, beide Ansichten bestellt
        pg.click('#nav-timing'); feed(C['real'])
        check(pg.is_visible('#view-timing') and pg.is_visible('#view-parts') and posted('tview')[-1] is True and posted('tmview')[-1] is False, f'{tag} Signale daneben, Timer abbestellt')
        pg.click('#nav-pins'); feed(C['real'])
        check(pg.is_visible('#view-chip') and pg.is_visible('#view-parts') and pg.is_hidden('#view-timing'), f'{tag} Pins daneben')
        if width > 1000: pg.screenshot(path=os.path.join(OUT, f'split_pins_{theme}.png'))
        # Beschreibung als Blatt im Machinula-Fenster (seit 0.18.2): beide Hälften bleiben sichtbar und scrollbar
        pg.evaluate('() => window.postMessage({type:"partInfo", typ:"led", title:"LED", html:"<h1>LED</h1><p class=kurz>Test</p><section><h2>Beispiel</h2><div class=cbar><button id=ps-open>Im Editor öffnen</button><button id=ps-copy>Kopieren</button><span id=ps-done></span></div></section>"}, "*")'); pg.wait_for_timeout(250)
        check(pg.is_visible('#psheet') and pg.inner_text('#ps-title') == 'LED' and pg.is_visible('#view-parts'), f'{tag} Blatt offen, Lernsituation sichtbar')
        pg.click('#ps-copy'); check(posted('partCode')[-1] == {'typ': 'led', 'cmd': 'copyCode'}, f'{tag} Kopieren aus dem Blatt')
        y0 = pg.evaluate('() => document.scrollingElement.scrollTop'); pg.mouse.move(300, 600); pg.mouse.wheel(0, 300); pg.wait_for_timeout(150)
        check(pg.evaluate('() => document.scrollingElement.scrollTop') > y0 or width <= 1000, f'{tag} Seite scrollt bei offenem Blatt')
        pg.keyboard.press('Escape'); check(pg.is_hidden('#psheet'), f'{tag} Esc schließt das Blatt')
        pg.evaluate('() => window.postMessage({type:"partInfo", typ:"led", title:"LED", html:"<p>x</p>"}, "*")'); pg.wait_for_timeout(150)
        pg.click('#ps-win'); check(posted('partInfo')[-1] == {'typ': 'led', 'window': True} and pg.is_hidden('#psheet'), f'{tag} „↗ In eigenem Fenster“')
        pg.evaluate('() => window.scrollTo(0, 0)')
        check(pg.is_hidden('#crumb') and pg.is_visible('#swap-btn') and pg.inner_text('#swap-btn') == '⇄' and 'on' in pg.get_attribute('#split-btn', 'class').split(), f'{tag} keine Titelzeile, ◫ an, ⇄ sichtbar')
        pg.click('#split-btn')
        check(pg.get_attribute('#split-menu [data-split="pins"]', 'aria-checked') == 'true' and pg.locator('#split-menu [aria-checked="true"]').count() == 1 and pg.locator('#split-end').count() == 0, f'{tag} Menü: ✓ an Pins, kein „Beenden“')
        check(pg.is_visible('#split-close') and pg.inner_text('#split-name') == 'Pins', f'{tag} Leiste der zweiten Hälfte: „Pins“ und ✕')
        pg.click('#split-menu [data-split="timing"]'); feed(C['real'])
        check(pg.is_visible('#view-timing') and pg.is_visible('#view-parts') and 'active' in pg.get_attribute('#nav-timing', 'class'), f'{tag} Menü wechselt die zweite Hälfte (Signale)')
        split_to('pins'); feed(C['real'])
        # Seiten tauschen: Pins links, Lernsituation rechts
        pg.click('#swap-btn'); feed(C['real']); pg.wait_for_timeout(350)
        lp = pg.locator('#view-parts').bounding_box(); rp = pg.locator('#tab-dbg').bounding_box()
        check('swap' in (pg.get_attribute('#main', 'class') or '').split() and pg.evaluate('() => window.__st.splitSwap') is True, f'{tag} getauscht und gemerkt')
        if width > 1000:
            check(rp['x'] + rp['width'] <= lp['x'] + 1, f'{tag} Pins links, Lernsituation rechts ({rp["x"]:.0f} | {lp["x"]:.0f})')
            pg.screenshot(path=os.path.join(OUT, f'split_swap_{theme}.png'))
        else:
            check(rp['y'] + rp['height'] <= lp['y'] + 5, f'{tag} schmal getauscht: Pins oben, Lernsituation unten')
        if width > 1000:
            hb = pg.locator('#split-head').bounding_box()
            check(abs(hb['x'] - rp['x']) < 4 and hb['y'] < rp['y'] + 50, f'{tag} Leiste mit ✕ über der getauschten zweiten Hälfte')
        # ✕ schließt die zweite Hälfte, auch getauscht bleibt die Lernsituation (seit 0.20.0)
        split_end(); feed(C['real'])
        check('split' not in (pg.get_attribute('#main', 'class') or '') and pg.is_hidden('#view-chip') and pg.is_visible('#view-parts'), f'{tag} ✕ (getauscht) behält die Lernsituation')
        split_to('pins'); feed(C['real'])
        pg.click('#swap-btn'); feed(C['real'])
        check('swap' not in (pg.get_attribute('#main', 'class') or '').split(), f'{tag} zurückgetauscht')
        split_end()
        check('split' not in (pg.get_attribute('#main', 'class') or '') and pg.is_visible('#view-parts') and 'active' in pg.get_attribute('#nav-sketch', 'class') and pg.evaluate('() => window.__st.split') is False, f'{tag} Beenden behält die Lernsituation (links)')
        pg.click('#nav-pins'); feed(C['real'])
        split_to('pins'); feed(C['real'])
        check('split' in (pg.get_attribute('#main', 'class') or ''), f'{tag} über das Menü wieder an')
        pg.click('#nav-sketch')
        check('split' not in (pg.get_attribute('#main', 'class') or '') and pg.is_visible('#view-parts'), f'{tag} Lernsituation allein')
        sx = pg.evaluate('() => document.documentElement.scrollWidth - document.documentElement.clientWidth')
        check(sx <= 1, f'{tag} kein waagrechter Überlauf ({sx})')
        pg.close()
    b.close()
print('Konsole/Fehler:', errors or 'keine')
print('FEHLER:', len(fails) + len(errors))
