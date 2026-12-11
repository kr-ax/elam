# Wetterstation mit MQTT und Bereich „MQTT“ (seit 0.16.0): Darstellung aus Snapshots der Musterlösung, Bedienung, Screenshots.
# Aufruf: node tools/ui-check/gen.ts /tmp/m0-ui && node tools/ui-check/gen-weather.ts /tmp/m0-ui && M0_UI=/tmp/m0-ui python3 tools/ui-check/weather.py
import json, os, sys, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
D = json.load(open(os.path.join(OUT, 'weather-snaps.json')))
errors, fails = [], []
def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

with sync_playwright() as p:
    b = p.chromium.launch()
    for theme, width in (('dark', 1280), ('light', 1280), ('dark', 560)):
        tag = f'[{theme} {width}]'
        big = width > 1000
        pre = '' if theme == 'dark' else 'hell_'
        pg = b.new_page(viewport={'width': width, 'height': 1000})
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errors.append(m.text[:160]) if m.type == 'error' else None)
        pg.goto('file://' + os.path.join(OUT, f'page_{theme}.html'))
        feed = lambda s: (pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"firmware.elf", speedValue:"1"}, "*")', s), pg.wait_for_timeout(150))
        posted = lambda c: pg.evaluate('c => (window.__posted || []).filter(m => m.cmd === c).map(m => m.value)', c)
        pg.select_option('#scenario', 'wetterstation-mqtt'); pg.wait_for_timeout(100)
        check(posted('scene')[-1] == {'id': 'weather'}, f'{tag} Szene weather bestellt')
        feed(D['run'])
        txt = pg.inner_text('#stage')
        for w in ('PA0', 'PA1', 'PC7', 'PA10', 'PB6', 'PB7', 'mit Broker verbunden', 'Wetterstation online'):
            check(w in txt, f'{tag} Text „{w}“')
        if big and not pre:
            r1 = pg.locator('#scene-ui').bounding_box(); r2 = pg.locator('#stage-box').bounding_box()
            x0, y0 = min(r1['x'], r2['x']), min(r1['y'], r2['y']); x1, y1 = max(r1['x'] + r1['width'], r2['x'] + r2['width']), max(r1['y'] + r1['height'], r2['y'] + r2['height'])
            pg.screenshot(path=os.path.join(OUT, 'wx_1_szene_laeuft.png'), clip={'x': x0, 'y': y0, 'width': x1 - x0, 'height': y1 - y0})
        feed(D['storm'])
        check('Sturm' in pg.inner_text('#stage'), f'{tag} App zeigt Sturm')
        if big and not pre: pg.locator('#stage-box').screenshot(path=os.path.join(OUT, 'wx_2_szene_sturm.png'))
        feed(D['will'])
        txt = pg.inner_text('#stage')
        check('Wetterstation offline' in txt and 'Modul stromlos' in txt, f'{tag} Last Will angekommen')
        if big: pg.locator('#stage-box').screenshot(path=os.path.join(OUT, pre + 'wx_3_szene_last_will.png'))
        if big and not pre:
            pg.click('#info-d summary'); pg.wait_for_timeout(80)
            pg.locator('#info').screenshot(path=os.path.join(OUT, 'wx_4_beschreibung.png'))
        # Bereich MQTT
        pg.click('#nav-mqtt'); feed(D['storm'])
        check(pg.locator('#tab-mqtt').is_visible(), f'{tag} Bereich MQTT sichtbar')
        n = pg.locator('#mq-flow g.row').count()
        check(n > 30, f'{tag} Ablauf: {n} Zeilen')
        if big:
            pg.evaluate("document.querySelector('#mq-flow .mqscroll').scrollTop = 0"); pg.wait_for_timeout(50)
            pg.locator('#main').screenshot(path=os.path.join(OUT, pre + 'wx_5_mqtt_ablauf_anfang.png'))
            pg.evaluate("document.querySelector('#mq-flow .mqscroll').scrollTop = 1e6"); pg.wait_for_timeout(50)
            if not pre: pg.locator('#main').screenshot(path=os.path.join(OUT, 'wx_6_mqtt_ablauf_qos2.png'))
        # Klick auf das CONNECT der Wetterstation (mit Last Will)
        seq = pg.evaluate("""s => s.scene.mqtt.packets.find(p => p.from === 'wetterstation' && (p.bytes[0] >> 4) === 1).seq""", D['storm'])
        pg.evaluate("q => document.querySelector('#mq-flow g.row[data-seq=\"' + q + '\"]').dispatchEvent(new MouseEvent('click', {bubbles: true}))", seq); pg.wait_for_timeout(120)
        check(pg.locator('#msub-pkts').is_visible(), f'{tag} Klick öffnet Pakete')
        det = pg.inner_text('#mq-det')
        check('Will-Topic' in det and 'wetter/status' in det and 'Keepalive' in det, f'{tag} CONNECT zerlegt')
        pg.locator('#mq-det .f', has_text='Will-Nachricht').click(); pg.wait_for_timeout(50)
        hl = pg.locator('#mq-det b.hl').count()
        check(hl == 9, f'{tag} Will-Nachricht markiert {hl} Bytes (2 Länge + 7)')
        if big and not pre: pg.locator('#main').screenshot(path=os.path.join(OUT, 'wx_7_mqtt_paket_connect.png'))
        # PUBLISH QoS 1 mit Retain
        seq = pg.evaluate("""s => s.scene.mqtt.packets.find(p => p.from === 'wetterstation' && p.bytes[0] === 0x33).seq""", D['storm'])
        pg.evaluate("q => { MQ.sel = q; mqttUpdate(lastSnap, true); }", seq); pg.wait_for_timeout(80)
        det = pg.inner_text('#mq-det')
        check('0011₂ = 3 → PUBLISH' in det and 'QoS 1' in det and 'RETAIN 1' in det, f'{tag} PUBLISH 0x33 zerlegt')
        pg.locator('#mq-det .f', has_text='Flags (Bit 3–0)').click(); pg.wait_for_timeout(50)
        if big: pg.locator('#main').screenshot(path=os.path.join(OUT, pre + 'wx_8_mqtt_paket_publish.png'))
        pg.click('#msub-broker-btn'); feed(D['will'])
        txt = pg.inner_text('#msub-broker')
        check('Keepalive abgelaufen' in txt and 'offline' in txt and 'wetter/intervall' in txt, f'{tag} Broker-Tabellen')
        if big and not pre: pg.locator('#main').screenshot(path=os.path.join(OUT, 'wx_9_mqtt_broker.png'))
        pg.click('#msub-at-btn'); feed(D['storm'])
        txt = pg.inner_text('#msub-at')
        check('AT+MQTTPUB=0,"wetter/temperatur"' in txt and '+MQTTSUBRECV:0,"wetter/intervall",2,30' in txt, f'{tag} AT-Zeilen')
        if big and not pre:
            pg.evaluate("document.getElementById('mq-at').scrollTop = 0")
            pg.locator('#main').screenshot(path=os.path.join(OUT, 'wx_10_mqtt_at.png'))
        if not big:
            pg.click('#msub-flow-btn'); pg.wait_for_timeout(80)
            pg.screenshot(path=os.path.join(OUT, 'wx_11_schmal.png'), full_page=False)
        pg.close()
    b.close()
errors = [e for e in errors if 'favicon' not in e]
check(not errors, f'keine Fehler: {errors[:5]}')
print('FERTIG alles ok' if not fails else f'FEHLER: {len(fails)}')
sys.exit(1 if fails else 0)
