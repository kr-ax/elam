# B1-Taster gehalten (seit 0.18.0): im Versuchsaufbau und auf der Platine der Lernsituation bleibt B1 gedrückt, solange
# die Maustaste gehalten wird – auch wenn dabei Zustandsmeldungen (mit veraltetem b1 = 0) oder ein Neuaufbau der Zeichnung
# ankommen. Vor mouse.up darf kein „B1 = 0“ gesendet werden.
# Vorher: node tools/ui-check/gen.ts && node tools/ui-check/gen-aufbau.ts
import json, os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
D = json.load(open(os.path.join(OUT, 'aufbau-data.json')))
fails = []
def check(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c: fails.append(m)

with sync_playwright() as p:
    b = p.chromium.launch()
    for theme in ('dark', 'light'):
        pg = b.new_page(viewport={'width': 1300, 'height': 1000})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('file://' + os.path.join(OUT, f'page_{theme}.html'))
        pg.evaluate('d => window.postMessage({type:"aufbau", list:d.list, lib:d.lib}, "*")', D); pg.wait_for_timeout(100)
        pg.select_option('#scenario', 'aufbau:aufbau.machinula'); pg.wait_for_timeout(100)
        def feed(s, b1=None):
            s = dict(s)
            if b1 is not None: s['scene'] = dict(s['scene'], b1=b1)
            pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"aufbau.elf"}, "*")', s); pg.wait_for_timeout(50)
        feed(D['snaps']['idle'])
        mark = pg.evaluate('() => (window.__posted || []).length')
        sent = lambda: pg.evaluate('m => window.__posted.slice(m).filter(x => x.cmd === "sceneParam" && x.value.name === "B1").map(x => x.value.value)', mark)
        down = lambda: pg.evaluate('() => { const d = document.querySelector("#stage .ae-b1 .ae-bdown"); return !!d && Number(d.getAttribute("opacity")) > 0; }')
        bb = pg.locator('#stage .ae-b1').bounding_box()
        pg.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); pg.mouse.down()
        for i in range(10): feed(D['snaps']['idle'], b1=bool(i % 2))       # veraltete und neue Meldungen gemischt
        pg.evaluate('d => window.postMessage({type:"aufbau", list:d.list, lib:d.lib}, "*")', D); pg.wait_for_timeout(80)   # Neuaufbau
        feed(D['snaps']['idle'], b1=False)
        pg.mouse.move(bb['x'] + bb['width'] / 2 + 60, bb['y'] - 40)        # Maus wandert vom Taster weg, Taste bleibt gehalten
        pg.wait_for_timeout(1000)
        check(0 not in sent(), f'[{theme}] Aufbau: vor mouse.up kein B1 = 0 ({sent()})')
        check(down(), f'[{theme}] Aufbau: B1 sieht nach 1 s noch gedrückt aus (auch nach Neuaufbau)')
        pg.mouse.up(); pg.wait_for_timeout(50)
        check(sent()[-1] == 0, f'[{theme}] Aufbau: nach mouse.up B1 = 0')
        feed(D['snaps']['idle'], b1=False)
        check(not down(), f'[{theme}] Aufbau: nach dem Loslassen oben')
        check(not errs, f'[{theme}] keine Skriptfehler {errs}')
    b.close()
print('FEHLER:', len(fails))
