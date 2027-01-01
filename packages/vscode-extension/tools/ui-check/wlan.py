# WLAN-Modul ESP32-C3 (seit 0.35.0): Zeichnung, Wertanzeige, Umschalter im Kontextmenü, Browser ohne echtes Netz, Beschreibung.
# Vorher: node tools/ui-check/gen.ts && node tools/ui-check/gen-wlan.ts
import json, os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
D = json.load(open(os.path.join(OUT, 'wlan.json')))
errors, fails = [], []
def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

with sync_playwright() as p:
    b = p.chromium.launch()
    for thema in ('dark', 'light'):
        pg = b.new_page(viewport={'width': 1500, 'height': 900})
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.goto('file://' + os.path.join(OUT, f'page_{thema}.html'))
        pg.evaluate('d => window.postMessage({type:"aufbau", list:d.list, lib:d.lib}, "*")', D); pg.wait_for_timeout(100)
        pg.select_option('#scenario', 'aufbau:wlan.machinula'); pg.wait_for_timeout(200)
        def feed(k, state='running'):
            s = D[k]; s['state'] = state
            pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"x.elf"}, "*")', s); pg.wait_for_timeout(250)
        el = lambda sel: pg.locator('#stage .ae-part[data-id="WLAN1"] ' + sel).first
        wert = lambda: pg.evaluate('() => document.querySelector(\'#stage .ae-part[data-id="WLAN1"]\').getAttribute("data-val")')
        def menue():
            r = pg.locator('#stage .ae-part[data-id="WLAN1"]').bounding_box()
            pg.mouse.click(r['x'] + r['width'] / 2, r['y'] + r['height'] / 2, button='right'); pg.wait_for_timeout(120)
            t = pg.evaluate('() => [...document.querySelectorAll("#ae-ctx .ae-netsim, #ae-ctx .ae-netecht")].map(e => e.textContent)')
            return t
        def klick():
            r = pg.locator('#stage .ae-part[data-id="WLAN1"]').bounding_box(); pg.mouse.click(r['x'] + r['width'] / 2, r['y'] + r['height'] * .8); pg.wait_for_timeout(200)
        zu = lambda: (pg.keyboard.press('Escape'), pg.wait_for_timeout(60))
        feed('vor', 'ready'); klick(); check(not pg.is_visible('#tab-web'), f'{thema} ohne Webserver öffnet der Klick nichts'); t = menue(); check(t == ['Simuliertes Netz✓', 'Echtes Netz'], f'{thema} vor dem Start umschaltbar: {t}')
        pg.click('#ae-ctx .ae-netecht'); pg.wait_for_timeout(60)
        x = pg.evaluate('() => (window.__posted || []).filter(m => m.cmd === "sceneParam").map(m => m.value).pop()'); check(x == {'name': 'n0', 'value': 1}, f'{thema} Echtes Netz: {x}')
        feed('sim'); check(wert() == 'mit Broker verbunden · Webseite bereit', f'{thema} simuliert: {wert()}'); check(el('.ae-wglow').get_attribute('opacity') == '0.35', f'{thema} LED an')
        t = menue(); check(t == [], f'{thema} ohne Zugang zum Netz (Browser) kein Umschalter: {t}'); zu()
        if thema == 'dark': pg.screenshot(path=os.path.join(OUT, 'wlan_sim.png'))
        # seit 0.36.0: Klick öffnet die Webseite, die Oberfläche fragt über den Befehl „web“ (Ablauf mit Firmware: packages/web/test/webseite.py)
        klick(); check(pg.is_visible('#tab-web') and pg.is_visible('#stage'), f'{thema} Klick auf das Modul öffnet die Webseite')
        x = pg.evaluate('() => (window.__posted || []).filter(m => m.cmd === "web").map(m => m.value).pop()'); check(x['teil'] == 'WLAN1' and x['pfad'] == '/' and x['methode'] == 'GET', f'{thema} Anfrage: {x}')
        pg.evaluate('n => window.postMessage({type:"web", nr:n, antwort:{ok:true, status:200, typ:"text/html", text:"<p id=\'q\'>Hallo</p><script>parent.postMessage({type:\'partInfo\',title:\'x\',html:\'BOESE\',typ:\'led\'},\'*\')</script>"}}, "*")', x['nr']); pg.wait_for_timeout(300)
        check(pg.frame_locator('#pg-view iframe').locator('#q').inner_text() == 'Hallo', f'{thema} Antwort erscheint'); check(not pg.is_visible('#psheet'), f'{thema} Nachricht der Seite an Machinula wird verworfen'); pg.click('#pg-x'); check(not pg.is_visible('#tab-web'), f'{thema} ✕ schließt')
        feed('echt'); check(wert() == 'Echtes Netz · http://192.168.1.23:8080', f'{thema} echt: {wert()}')
        t = menue(); check(t == ['Simuliertes Netz', 'Echtes Netz✓'], f'{thema} Häkchen gewechselt: {t}'); pg.screenshot(path=os.path.join(OUT, f'wlan_menue_{thema}.png')); zu()
        r = pg.locator('#stage .ae-part[data-id="WLAN1"]').bounding_box(); pg.mouse.move(r['x'] + r['width'] / 2, r['y'] + r['height'] / 2); pg.wait_for_timeout(700)
        bub = pg.locator('.ae-bub[data-b="WLAN1"]'); check(bub.count() == 1 and '8080' in bub.inner_text(), f'{thema} Anzeige: {bub.inner_text() if bub.count() else None!r}')
        pg.screenshot(path=os.path.join(OUT, f'wlan_{thema}.png'))
        check(pg.evaluate('() => document.querySelector("#nav-mqtt").hidden'), f'{thema} Bereich MQTT nur in der Wetterstation')
        con = pg.evaluate('() => document.body.innerText'); check('AT+' not in con, f'{thema} AT-Befehle nicht in der Konsole')
        # seit 0.35.1: Der Zähler nennt nur, was auch in der Konsole steht. Zeilenenden sind CR LF, im Text zählt der Browser sie einzeln.
        n = pg.evaluate('() => [document.querySelector("#con-info").textContent, new TextEncoder().encode(document.querySelector("#con-out").textContent).length]'); check(n[0] == f'{n[1]} Zeichen' and n[1] > 40, f'{thema} Zähler der Konsole: {n}')
        pg.close()
    for k in ('info', 'infoEn'):
        pg = b.new_page(viewport={'width': 900, 'height': 1500}); pg.set_content('<body style="font-family:sans-serif"><svg width="0" height="0" style="position:absolute"><defs>' + D['defs'] + '</defs></svg>' + D[k] + '</body>')
        pg.screenshot(path=os.path.join(OUT, f'wlan_{k}.png'), full_page=True); pg.close()
    b.close()
for e in errors: print(e)
print('FERTIG', len(fails), 'Fehler', len(errors), 'Seitenfehler')
raise SystemExit(1 if fails or errors else 0)
