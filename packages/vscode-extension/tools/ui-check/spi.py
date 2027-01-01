# SPI-Bausteine und Spule (seit 0.24.0): Wertanzeige, Kontextmenü der Spule, Bibliothek, Schwingung unter „Signale“ mit passendem Bereich.
# Vorher: node tools/ui-check/gen.ts && node tools/ui-check/gen-spi.ts
import json, os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
D = json.load(open(os.path.join(OUT, 'spi.json')))
errors, fails = [], []
def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

with sync_playwright() as p:
    b = p.chromium.launch()
    def seite(k):
        pg = b.new_page(viewport={'width': 1300, 'height': 900})
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.goto('file://' + os.path.join(OUT, 'page_dark.html'))
        pg.evaluate('d => window.postMessage({type:"aufbau", list:d.list, lib:d.lib}, "*")', {'list': D[k]['list'], 'lib': D['lib']}); pg.wait_for_timeout(100)
        pg.select_option('#scenario', 'aufbau:spi.machinula'); pg.wait_for_timeout(100)
        for s in D[k]['snaps']:
            s['state'] = 'running'; pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"x.elf"}, "*")', s); pg.wait_for_timeout(30)
        pg.wait_for_timeout(200)
        return pg
    def mitte(pg, id):
        r = pg.locator(f'#stage .ae-part[data-id="{id}"]').bounding_box(); return r['x'] + r['width'] / 2, r['y'] + r['height'] / 2
    def zeige(pg, id):
        pg.mouse.move(*mitte(pg, id)); pg.wait_for_timeout(450); q = pg.locator(f'.ae-bub[data-b="{id}"]'); return q.inner_text().split('\n') if q.count() else []
    pg = seite('hc165'); t = zeige(pg, 'IC1'); check(t[0] == 'D7…D0 = 10110010' and '74HC165' in t[1], f'74HC165: {t}')
    pg.screenshot(path=os.path.join(OUT, 'spi_165.png'))
    pg = seite('mcp3008'); t = zeige(pg, 'IC1'); check(t[0] == 'CH0 512' and 'MCP3008' in t[1], f'MCP3008: {t}')
    pg.screenshot(path=os.path.join(OUT, 'spi_3008.png'))
    pg = seite('max7219'); t = zeige(pg, 'MX1'); check(t[0].startswith('Helligkeit ') and 'MAX7219' in t[1] and t[1].endswith('mA'), f'MAX7219: {t}')
    an = pg.evaluate('() => [0,1,2,3,4,5,6,7].map(r => [7,6,5,4,3,2,1,0].map(b => Number(document.querySelector(`#stage .ae-part[data-id="MX1"] .ae-px[data-r="${r}"][data-b="${b}"]`).getAttribute("opacity")) > 0 ? 1 : 0).join("")).map(x => parseInt(x, 2))')
    check(an == [0x3c, 0x42, 0xa5, 0x81, 0xa5, 0x99, 0x42, 0x3c], f'Bild auf der Matrix: {an}')
    pg.screenshot(path=os.path.join(OUT, 'spi_7219.png'))
    t = zeige(pg, 'IC1'); check(t[0] == '74HCT125', f'74HCT125: {t}')
    pg = b.new_page()
    for q in ('max7219', 'hct125'):
        pg.set_content('<body style="background:#1e1e1e;color:#ddd;margin:20px"><div style="width:420px">' + D['svg'][q] + '</div>'); pg.screenshot(path=os.path.join(OUT, f'spi_pi_{q}.png'), clip={'x': 0, 'y': 0, 'width': 470, 'height': 360})
    pg = seite('beispiel'); check(pg.locator('#stage .ae-part').count() == 12, 'Beispiel Matrixanzeige: 12 Bauteile'); pg.screenshot(path=os.path.join(OUT, 'spi_beispiel.png'))
    pg = seite('spule'); t = zeige(pg, 'L1'); check(t[0].endswith('mA') and '100 mH' in t[1], f'Spule: {t}')
    pg.screenshot(path=os.path.join(OUT, 'spi_spule.png'))
    # Messspitze an der Spule: Bereich passt sich an (über 3,3 V und unter 0 V)
    pg.evaluate('() => { AE.probes = AE.probes || {}; AE.probes[AE.key] = [{ node: "C1:1", x: 960, y: 560 }]; }')
    pg.click('#nav-timing'); pg.wait_for_timeout(100)
    pg.evaluate('() => { T.live = false; T.win = 0.004; T.start = 0.0305; T.dirty = true; }')
    s = D['spule']['snaps'][-1]; s['scene']['trace'] = []; pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"x.elf"}, "*")', s); pg.wait_for_timeout(300)
    sk = pg.eval_on_selector_all('svg.timing text.t01', 'e => e.map(x => x.textContent)')
    check('5 V' in sk and '−2 V' in sk, f'Bereich der Messspitze: {sk}')
    pg.locator('#view-timing').screenshot(path=os.path.join(OUT, 'spi_signale.png'))
    # Kontextmenü beim Bearbeiten: Induktivität
    pg.click('#nav-sketch'); pg.wait_for_timeout(100)
    pg.locator('#ae-tb .ae-editbtn').click(); pg.wait_for_timeout(150)
    pg.mouse.click(*mitte(pg, 'L1'), button='right'); pg.wait_for_timeout(100)
    check(pg.locator('#ae-ctx select option').count() == 10 and pg.input_value('#ae-ctx select') == '100', 'zehn Induktivitäten, 100 mH gewählt')
    pg.screenshot(path=os.path.join(OUT, 'spi_menu.png'))
    pg.select_option('#ae-ctx select', '0.47'); pg.wait_for_timeout(100)
    g = pg.evaluate('() => (window.__posted || []).filter(m => m.cmd === "aufbauSave").map(m => m.value.config.bauteile.find(p => p.id === "L1").eig).pop()')
    check(g == {'mh': 0.47}, f'gespeichert: {g}')
    lib = pg.inner_text('#ae-lib'); check(all(n in lib for n in ('74HC165', 'MCP3008', 'Spule', '74HCT125', 'LED-Matrix 8×8')), 'Bibliothek')
    pg.locator('#ae-lib').screenshot(path=os.path.join(OUT, 'spi_lib.png'))
    b.close()
print('FEHLER:', len(fails) + len(errors), errors[:5])
