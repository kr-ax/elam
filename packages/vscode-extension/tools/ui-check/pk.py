# Prüfkasten im Versuchsaufbau (seit 0.18.0): aufklappbar, je Zeile Stufe mit Zeichen und Wort, „So behebst du es“,
# „Zeigen“ rahmt das Bauteil ein; Warndreieck in Menü- und Kopfleiste nur bei Warnung/Fehler, Klick öffnet den Kasten;
# Dreieck am betroffenen Bauteil. Vorher: node tools/ui-check/gen.ts && node tools/ui-check/gen-aufbau.ts && node tools/ui-check/gen-pk.ts
import json, os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
P = json.load(open(os.path.join(OUT, 'pk-data.json')))
D = json.load(open(os.path.join(OUT, 'aufbau-data.json')))
fails, errors = [], []
def check(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c: fails.append(m)

with sync_playwright() as p:
    b = p.chromium.launch()
    for theme in ('dark', 'light'):
        pg = b.new_page(viewport={'width': 1300, 'height': 1000}, device_scale_factor=1.25)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto('file://' + os.path.join(OUT, f'page_{theme}.html'))
        pg.evaluate('d => window.postMessage({type:"aufbau", list:d.list, lib:d.lib}, "*")', P); pg.wait_for_timeout(100)
        pg.select_option('#scenario', 'aufbau:fehler.machinula'); pg.wait_for_timeout(150)
        pk = '.foot > details.ae-pk'
        check(pg.locator(pk).count() == 1 and pg.get_attribute(pk, 'open') is None, f'[{theme}] Prüfung in der Fußzeile, bei Warnungen zugeklappt')
        # seit 0.21.0: zugeklappt nur Symbole mit Anzahl, Text im Tooltip
        summ = pg.inner_text(pk + ' > summary').split()
        tip = pg.get_attribute(pk + ' > summary', 'title') or ''
        icons = pg.eval_on_selector_all(pk + ' > summary .pk-i', 'e => e.map(x => x.className.split(" ").pop() + x.textContent)')
        check(icons == ['w1', 'h2'] and '1 Warnung' in tip and '2 Hinweise' in tip, f'[{theme}] Zusammenfassung als Symbole {icons} / {tip}')
        pg.click(pk + ' > summary'); pg.wait_for_timeout(60)
        rows = pg.locator(pk + ' .ae-pr').all_inner_texts()
        check(len(rows) == 3 and all('So behebst du es:' in r for r in rows), f'[{theme}] drei Zeilen mit „So behebst du es“')
        check('! Warnung' in rows[0] and 'LED1' in rows[0] and 'i Hinweis' in rows[1], f'[{theme}] Stufe als Zeichen und Wort: {rows[0][:40]!r}')
        # seit 0.21.0: kein Warndreieck in Menü- und Kopfleiste (nur die Prüfung unten)
        check(pg.locator('#ae-tb .ae-warn').count() == 0 and pg.is_hidden('#hx-warn'), f'[{theme}] kein Warndreieck oben')
        check(pg.evaluate('() => document.querySelectorAll("#stage g path[fill=\'#f2b705\']").length') >= 1, f'[{theme}] Dreieck am Bauteil LED1')
        # zuklappen, Klick öffnet wieder
        pg.click(pk + ' > summary'); pg.wait_for_timeout(60)
        check(pg.get_attribute(pk, 'open') is None, f'[{theme}] zuklappen')
        pg.click(pk + ' > summary'); pg.wait_for_timeout(120)
        check(pg.get_attribute(pk, 'open') is not None, f'[{theme}] Klick auf die Symbole öffnet den Kasten')
        # Zeigen
        pg.locator(pk + ' .ae-pr').nth(0).locator('button.ae-go').click(); pg.wait_for_timeout(200)
        hl = pg.evaluate('() => [...document.querySelectorAll("#stage rect.ae-hl")].map(r => [r.getAttribute("x"), r.getAttribute("width")])')
        check(len(hl) == 1, f'[{theme}] „Zeigen“ rahmt das Bauteil ein {hl}')
        led = pg.locator('#stage .ae-part[data-id="LED1"]').bounding_box(); st = pg.locator('#stage').bounding_box()
        check(st['x'] <= led['x'] and led['x'] + led['width'] <= st['x'] + st['width'] and st['y'] <= led['y'] <= st['y'] + st['height'], f'[{theme}] LED1 nach „Zeigen“ im sichtbaren Bereich')
        pg.screenshot(path=os.path.join(OUT, f'pk_{theme}.png'), full_page=True)
        # Aufbau ohne Warnung: kein Dreieck, nur Hinweis
        pg.evaluate('d => window.postMessage({type:"aufbau", list:d.list, lib:d.lib}, "*")', D); pg.wait_for_timeout(100)
        pg.select_option('#scenario', 'aufbau:aufbau.machinula'); pg.wait_for_timeout(150)
        check(pg.locator('#ae-tb .ae-warn').count() == 0 and pg.is_hidden('#hx-warn'), f'[{theme}] nur Hinweise: kein Warndreieck')
        pg.click(pk + ' > summary'); pg.wait_for_timeout(60)
        check('INPUT_PULLUP' in pg.inner_text(pk), f'[{theme}] Hinweis INPUT_PULLUP im Kasten')
        pg.select_option('#scenario', 'blinkly'); pg.wait_for_timeout(100)
        check(pg.is_hidden('#hx-warn'), f'[{theme}] Lernsituation: kein Warndreieck')
        pg.close()
    b.close()
print('Konsole/Fehler:', errors or 'keine')
print('FEHLER:', len(fails) + len(errors))
