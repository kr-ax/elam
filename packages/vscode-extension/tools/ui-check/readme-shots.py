# Bilder für README.md (seit 0.18.1): dunkles Theme, 1280 × 860.
# Vorher: node tools/ui-check/gen.ts D && node tools/ui-check/gen-{timing,weather,readme}.ts D …
# Aufruf: M0_UI=D python3 tools/ui-check/readme-shots.py ../../docs/bilder
import json, os, sys, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
DST = sys.argv[1]
J = lambda n: json.load(open(os.path.join(OUT, n)))
TS, SN, WX, LCD = J('timing-snaps.json'), J('snaps.json'), J('weather-snaps.json'), J('readme-lcd.json')
SOL = ['blinkly', 'ampel', 'wassertank', 'bahnuebergang', 'wetterstation-mqtt']
errors = []

def new(page='page_dark.html', w=1280, h=860):
    pg = B.new_page(viewport={'width': w, 'height': h})
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto('file://' + os.path.join(OUT, page))
    return pg

def state(pg, s, f='firmware.elf', sv='1'):
    pg.evaluate('a => window.postMessage({type:"state", snapshot:a[0], file:a[1], speedValue:a[2], solutions:a[3]}, "*")', [s, f, sv, SOL])

def shot(pg, name):
    pg.mouse.move(1, 1); pg.wait_for_timeout(300)
    pg.screenshot(path=os.path.join(DST, name + '.png'))
    print('ok  ', name)

with sync_playwright() as P:
    B = P.chromium.launch()
    pg = new('page_start_dark.html'); state(pg, SN['blink']); shot(pg, 'start')

    pg = new(); pg.select_option('#scenario', 'wetterstation-mqtt')
    for s in (WX['run'], WX['run']): state(pg, s)
    pg.click('#nav-sketch'); state(pg, WX['run']); shot(pg, 'wetterstation')
    pg.click('#nav-mqtt'); state(pg, WX['run']); shot(pg, 'mqtt')

    pg = new(); pg.select_option('#scenario', 'blinkly'); state(pg, SN['blink'])
    pg.click('#nav-pins'); pg.evaluate("n => chipSelect(n)", 'PA5'); state(pg, SN['blink']); shot(pg, 'pins')

    # Nebeneinander: Ampel und Signale
    pg = new(w=1600, h=860); pg.select_option('#scenario', 'ampel')
    for s in TS: state(pg, s, 'ampel.elf', '20')
    pg.click('#nav-sketch'); pg.wait_for_timeout(150)
    pg.locator('#cx .cxs').first.click()
    for s in TS[-5:]: state(pg, s, 'ampel.elf', '20')
    shot(pg, 'nebeneinander')

    # Versuchsaufbau „Temperatur auf dem LCD“
    pg = new(h=940)
    pg.evaluate('d => window.postMessage({type:"aufbau", list:d.list, lib:d.lib}, "*")', LCD); pg.wait_for_timeout(100)
    pg.select_option('#scenario', 'aufbau:aufbau.elam'); pg.wait_for_timeout(150)
    state(pg, LCD['snap']); pg.wait_for_timeout(200)
    pg.click('#ae-tb button[data-tip="Ganzen Aufbau einpassen"]'); state(pg, LCD['snap'])
    shot(pg, 'versuchsaufbau')
    B.close()
print('Fehler:', errors[:5])
