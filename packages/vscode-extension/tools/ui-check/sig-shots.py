# Signalbilder für Kapitel 4 des Handbuchs (seit 0.29.0): das Diagramm aus „Signale“, hell, 950 px breit, doppelte Auflösung.
# Vorher: node tools/ui-check/gen.ts D && node tools/ui-check/gen-sig.ts D   (Englisch: beide mit --import ./tools/ui-check/en.ts)
# Aufruf: M0_UI=D python3 tools/ui-check/sig-shots.py ZIEL [en]     →  sig01.png … sig20.png   (danach docs/handbuch/bilder.py de|en ZIEL)
import json, os, sys, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui')); DST = sys.argv[1]; EN = sys.argv[2:3] == ['en']
os.makedirs(DST, exist_ok=True)
K = json.load(open(os.path.join(OUT, 'sig-snaps.json')))
# Lernsituation: (Zeitfenster in s, aktive Zeile: dort „Letzte Flanke“, Bytes anzeigen)
T_DEC = 30   # Höhe der Bytes-Zeile wie in timingview.ts
W = {'blinkly': (5,), 'ampel': (20,), 'ampel-schleife': (20,), 'ampel-schleife-7seg': (20,), 'besucherzaehler': (.01, 'PA7'), 'schrittmotor': (5,), 'bahnuebergang': (60,),
     'drehzahl': (.1,), 'foerderband-zaehler': (10,), 'markise': (20,), 'servomotor': (.05,), 'servo-schranke': (.05,), 'foerderband': (.005,), 'wassertank': (60,), 'daemmerung': (60,),
     'rfid-zutritt': (.02, 'PB7', True), 'meldeleuchten': (.00002, 'PA5', True), 'i2c-ampel': (.0002, 'PB9', True), 'kinosaal': (20,), 'kinosaal-pwm': (.005,)}
with sync_playwright() as p:
    b = p.chromium.launch()
    for i, k in enumerate(K):
        win, act, dec = (*w, None, False)[:3] if len(w := W[k.get('name', k['id'])]) == 1 else (*w, False)[:3]
        pg = b.new_page(viewport={'width': 1200, 'height': 700}, device_scale_factor=2); pg.goto('file://' + os.path.join(OUT, 'page_light.html'))
        if EN: pg.evaluate('() => window.postMessage({type: "lang", lang: "en"}, "*")'); pg.wait_for_timeout(150)
        st = lambda: pg.evaluate('a => window.postMessage({type: "state", snapshot: a, file: "firmware.elf"}, "*")', k['snap'])
        pg.select_option('#scenario', k['id']); st(); pg.click('#nav-timing'); pg.wait_for_timeout(80); st(); pg.wait_for_timeout(150)
        w = [o for o in pg.eval_on_selector_all('#t-win option', 'e => e.map((o) => o.value)') if abs(float(o) - win) < 1e-9]; assert w, (k['id'], win); pg.select_option('#t-win', w[0]); pg.wait_for_timeout(80)
        if dec: pg.check('#t-dec')
        elif pg.is_visible('#t-dec') and pg.is_checked('#t-dec'): pg.uncheck('#t-dec')
        if act:   # über die Lage klicken: Das Diagramm wird laufend neu gezeichnet
            x, y = pg.evaluate("a => { const r = [...document.querySelectorAll('svg.timing text.tl')].find((t) => t.textContent.startsWith(a)).getBoundingClientRect(); return [r.x + 8, r.y + r.height / 2]; }", act)
            pg.mouse.click(x, y); pg.wait_for_timeout(80); pg.click('#t-last')
        pg.mouse.move(2, 2); pg.wait_for_timeout(120)
        svg = lambda: pg.locator('svg.timing').bounding_box()
        pg.set_viewport_size({'width': round(1200 + 950 - svg()['width']), 'height': 700}); pg.wait_for_timeout(150)
        # Fensterhöhe so, dass jede Zeile 50 (viele Zeilen: 40) Bildpunkte bekommt; Achse 42, Rest der Seite 84 (timingFitBox)
        n = pg.locator('svg.timing text.tl').count(); lh = 50 if n < 7 else 40; ziel = 42 + n * lh + (T_DEC if dec else 0)
        pg.set_viewport_size({'width': pg.viewport_size['width'], 'height': round(svg()['y'] + 84 + 42 + lh * (n + (.75 if dec else 0)) + 1)}); pg.wait_for_timeout(250)
        if abs(svg()['height'] - ziel) > 2: raise SystemExit(f"{k['id']}: Höhe {svg()['height']} statt {ziel}")
        f = os.path.join(DST, 'sig%02d.png' % (i + 1)); pg.locator('svg.timing').screenshot(path=f)
        print('ok', f, k['id'], pg.eval_on_selector_all('svg.timing text.tl', 'e => e.map((x) => x.textContent)')); pg.close()
    b.close()
