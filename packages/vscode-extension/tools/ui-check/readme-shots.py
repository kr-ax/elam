# Bilder für README.md (seit 0.18.1): dunkles Theme, 1280 × 860, seit 0.26.0 in doppelter Auflösung.
# Vorher: node tools/ui-check/gen.ts D && node tools/ui-check/gen-{timing,weather,readme}.ts D …
# Aufruf: M0_UI=D python3 tools/ui-check/readme-shots.py ../../docs/bilder
# Englisch: ../../docs/bilder/en en (vorher gen-readme.ts … en)
import json, os, sys, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
DST = sys.argv[1]
EN = sys.argv[2:] == ['en']; PRE = 'readme-en-' if EN else 'readme-'
os.makedirs(DST, exist_ok=True)
J = lambda n: json.load(open(os.path.join(OUT, n)))
TS, SN, WX, LCD = J('timing-snaps.json'), J('snaps.json'), J('weather-snaps.json'), J(PRE + 'lcd.json')
SOL = ['blinkly', 'ampel', 'wassertank', 'bahnuebergang', 'wetterstation-mqtt']
errors = []

def new(page='page_dark.html', w=1280, h=860):
    pg = B.new_page(viewport={'width': w, 'height': h}, device_scale_factor=2)
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto('file://' + os.path.join(OUT, page))
    if EN: pg.evaluate('() => window.postMessage({ type: "lang", lang: "en" }, "*")'); pg.wait_for_timeout(80)
    return pg

def state(pg, s, f='firmware.elf', sv='1'):
    pg.evaluate('a => window.postMessage({type:"state", snapshot:a[0], file:a[1], ownFile:a[4], ownAuto:true, speedValue:a[2], solutions:a[3]}, "*")', [s, f, sv, SOL, '/projekt/.pio/build/nucleo_c031c6/' + f])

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

    # Geteilte Ansicht: I2C-Ampel und Signale mit Bytes
    I2C = J(PRE + 'i2c.json')
    pg = new(w=1600, h=860); pg.select_option('#scenario', 'i2c-ampel')
    for s in I2C: state(pg, s)
    pg.click('#nav-sketch'); pg.wait_for_timeout(200)
    pg.click('#split-btn'); pg.click('#split-menu [data-split="timing"]'); pg.wait_for_timeout(100)   # seit 0.19.1: ◫ ▾ in der Kopfleiste
    for s in I2C[-3:]: state(pg, s)
    pg.wait_for_timeout(300); pg.check('#t-dec'); pg.select_option('#t-win', '0.0005'); pg.wait_for_timeout(150)
    lb = None
    while not lb: lb = pg.locator('svg.timing text.tl').nth(1).bounding_box()   # None, wenn das Diagramm gerade neu gezeichnet wird
    pg.mouse.click(lb['x'] + 10, lb['y'] + lb['height'] / 2)
    pg.click('#t-last')
    for _ in range(14): pg.click('#t-prev')   # seit 0.18.2: ein paar Flanken zurück, damit die Bytes im Bild stehen
    pg.mouse.move(1, 1); pg.wait_for_timeout(300)
    pg.screenshot(path=os.path.join(DST, 'geteilte-ansicht.png'), clip={'x': 0, 'y': 0, 'width': 1600, 'height': 620}); print('ok   geteilte-ansicht')

    # Versuchsaufbau „Temperatur auf dem LCD“ beim Bearbeiten, LCD ausgewählt (Werkzeugleisten)
    pg = new(w=1400, h=900)
    pg.evaluate('d => window.postMessage({type:"aufbau", list:d.list, lib:d.lib}, "*")', LCD); pg.wait_for_timeout(100)
    pg.select_option('#scenario', 'aufbau:aufbau.machinula'); pg.wait_for_timeout(150)
    state(pg, dict(LCD['snap'], state='paused')); pg.wait_for_timeout(150)
    pg.click('#ae-tb .ae-editbtn'); pg.wait_for_timeout(150)
    pg.click('#ae-tb button[data-tip="' + ('Fit the whole circuit' if EN else 'Ganzen Aufbau einpassen') + '"]'); pg.wait_for_timeout(150)
    r = pg.locator('#stage .ae-part[data-id="LCD1"]').bounding_box(); pg.mouse.click(r['x'] + r['width'] / 2, r['y'] + r['height'] / 2)
    pg.wait_for_timeout(300); pg.screenshot(path=os.path.join(DST, 'versuchsaufbau.png')); print('ok   versuchsaufbau')
    B.close()
print('Fehler:', errors[:5])
