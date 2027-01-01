# Wertanzeige im Lauf (seit 0.23.0): leere Fläche, Überfahren, Regler, − und +, Touchpad, Festhalten, Bearbeiten.
# Vorher: node tools/ui-check/gen.ts && node tools/ui-check/gen-uhr.ts
import json, os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
D = json.load(open(os.path.join(OUT, 'uhr.json')))
errors, fails = [], []
def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 1500, 'height': 900})
    pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    pg.goto('file://' + os.path.join(OUT, 'page_dark.html'))
    pg.evaluate('d => window.postMessage({type:"aufbau", list:d.list, lib:d.lib}, "*")', D); pg.wait_for_timeout(100)
    pg.select_option('#scenario', 'aufbau:dl.machinula'); pg.wait_for_timeout(100)
    S = D['an']; S['state'] = 'running'
    def feed():
        pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"x.elf"}, "*")', S); pg.wait_for_timeout(80)
    # Simulator nachahmen: gesendete Temperatur kommt als Zustand zurück
    posted = lambda: pg.evaluate('() => (window.__posted || []).filter(m => m.cmd === "sceneParam").map(m => [m.value.name, m.value.value])')
    def echo(): S['scene']['temp']['TS1'] = posted()[-1][1]; feed(); return posted()[-1]
    def hin(id):
        r = pg.locator(f'#stage .ae-part[data-id="{id}"]').bounding_box(); pg.mouse.move(r['x'] + r['width'] / 2, r['y'] + r['height'] / 2); pg.wait_for_timeout(420)
    def weg(): pg.mouse.move(700, 880); pg.wait_for_timeout(560)
    B = lambda id: pg.locator(f'.ae-bub[data-b="{id}"]')
    feed()
    lab = pg.eval_on_selector_all('#stage .ae-lab', 'e => e.map(x => x.textContent)')
    check(sorted(lab) == ['IC1', 'LCD1', 'RTC1', 'TS1'] and pg.locator('#stage .ae-valt, .ae-bub').count() == 0, f'Ruhe: nur kurze Namen {lab}')
    check(pg.locator('#stage .ae-part > title').count() == 0, 'keine zweiten Hinweise am Bauteil')
    hin('TS1'); t = B('TS1').inner_text().split('\n')
    check(t[0] == '22,5 °C' and t[1] == 'TS1 · LM75 · 0x48', f'Anzeige: {t}')
    r, q = B('TS1').bounding_box(), pg.locator('#stage .ae-part[data-id="TS1"]').bounding_box()
    check(r['y'] + r['height'] <= q['y'], 'verdeckt das Bauteil nicht')
    B('TS1').get_by_label('Größer').click(); check(echo() == ['t1', 23], '+'); B('TS1').get_by_label('Kleiner').click(); check(echo() == ['t1', 22.5], '−')
    x = B('TS1').locator('input'); x.focus(); pg.keyboard.press('ArrowRight'); check(echo() == ['t1', 23], 'Pfeiltaste'); check('23,0 °C' in B('TS1').inner_text(), 'Anzeige läuft mit')
    n = len(posted()); r = x.bounding_box(); pg.mouse.move(r['x'] + 60, r['y'] + 14); pg.mouse.down(); pg.mouse.move(r['x'] + r['width'] - 4, r['y'] - 60, steps=4); pg.mouse.up(); check(len(posted()) > n and echo()[1] > 115, f'Regler: {posted()[-1]}')
    pg.wait_for_timeout(560); weg(); check(pg.locator('.ae-bub').count() == 0, 'verschwindet beim Weggehen')
    B('TS1'); hin('TS1'); n = len(posted()); B('TS1').get_by_label('Kleiner').hover(); pg.mouse.down(); pg.wait_for_timeout(900); pg.mouse.up(); check(len(posted()) - n >= 4, f'gehaltene Taste wiederholt: {len(posted()) - n}')
    n = len(posted()); pg.wait_for_timeout(300); check(len(posted()) == n, 'Wiederholung endet')
    hin('TS1'); n = len(posted())
    for _ in range(20): pg.mouse.wheel(0, -10)
    pg.wait_for_timeout(60); check(len(posted()) - n == 4, f'Touchpad: 200 Punkte = {len(posted()) - n} Schritte')
    pg.mouse.down(); pg.mouse.up(); check('pin' in B('TS1').get_attribute('class'), 'Klick auf das Bauteil hält fest')
    hin('RTC1'); B('RTC1').get_by_label('Festhalten').click(); weg(); check(pg.locator('.ae-bub.pin').count() == 2, 'zwei Anzeigen bleiben')
    S['scene']['chips']['RTC1']['time'] = '10:00:14'; feed(); check('10:00:14' in B('RTC1').inner_text(), 'festgehaltene Uhr läuft mit')
    u, w = B('TS1').bounding_box(), B('RTC1').bounding_box(); ueber = min(min(u['x'] + u['width'], w['x'] + w['width']) - max(u['x'], w['x']), min(u['y'] + u['height'], w['y'] + w['height']) - max(u['y'], w['y'])); check(ueber <= 4, f'Anzeigen überdecken sich nicht ({ueber:.1f} px): {u} {w}')
    hin('IC1'); B('IC1').get_by_label('Inhalt ansehen').click(); check(pg.locator('#ae-hex td').count() == 256, 'Tabelle über das Symbol'); pg.keyboard.press('Escape')
    pg.screenshot(path=os.path.join(OUT, 'werte.png'))
    hin('TS1'); B('TS1').get_by_label('Festhalten').click(); weg(); check(B('TS1').count() == 0, 'zweiter Klick löst')
    a = B('RTC1').bounding_box(); pg.click('#ae-tb button[aria-label^="Verkleinern"]'); pg.wait_for_timeout(150); c = B('RTC1').bounding_box(); check(abs(a['x'] - c['x']) + abs(a['y'] - c['y']) > 5, 'folgt dem Bauteil beim Zoomen')
    pg.locator('#ae-tb .ae-editbtn').click(); pg.wait_for_timeout(150); feed()
    check(pg.locator('.ae-bub').count() == 0 and 'TS1 LM75' in pg.eval_on_selector_all('#stage .ae-lab', 'e => e.map(x => x.textContent)'), 'Bearbeiten: volle Bezeichnung, keine Anzeigen')
    pg.locator('#ae-tb .ae-editbtn').click(); pg.wait_for_timeout(150); feed(); check(B('RTC1').count() == 1, 'nach dem Bearbeiten wieder da')
    pg.select_option('#scenario', index=1); pg.wait_for_timeout(100); check(pg.locator('.ae-bub').count() == 0, 'andere Lernsituation: weg')
    b.close()
print('FEHLER:', len(fails) + len(errors), errors[:5])
