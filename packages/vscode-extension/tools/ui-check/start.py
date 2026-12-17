# Prüft die Startseite mit Elam und den Bezeichner/Urheberhinweis (seit 0.13.3).
# Seit 0.17.8: Umschalter PlatformIO | Arduino IDE unter „So geht’s“ und Herkunfts-Etikett in der Firmware-Zeile.
# Seit 0.15.2: aufklappbarer Kasten „So läuft dein Sketch gut im Simulator“ (st-tips); seit 0.18.0 Strukturkarte (.stmap) statt „Was du hier findest“.
# Seit 0.19.1: Startseite entlastet – keine Strukturkarte, keine Gruppen-Chips, kein „Los geht’s“, je drei Schritte, Tipps
# „Tipps für den Simulator“, keine Firmware-Zeile auf der Startseite.
# Aufruf: node tools/ui-check/gen.ts /tmp/m0-ui && M0_UI=/tmp/m0-ui python3 tools/ui-check/start.py
import os, json, tempfile
VER = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'package.json')))['version']
from playwright.sync_api import sync_playwright
OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
snaps = json.load(open(os.path.join(OUT, 'snaps.json')))
fails = []
def check(ok, msg):
    if not ok: fails.append(msg)
with sync_playwright() as p:
    b = p.chromium.launch()
    errs = []
    for theme in ['dark', 'light']:
        for w in [1100, 520]:
            pg = b.new_page(viewport={'width': w, 'height': 900})
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
            pg.goto('file://' + os.path.join(OUT, f'page_start_{theme}.html'))
            pg.evaluate("m => window.postMessage(m, '*')", {'type': 'state', 'snapshot': snaps['blink'], 'file': 'firmware.elf', 'speedValue': '1'})
            pg.wait_for_timeout(150)
            # Beim Öffnen: Startseite sichtbar, Sketch verborgen
            check(pg.is_visible('#tab-start'), f'{theme}/{w}: Startseite nicht sichtbar')
            check(not pg.is_visible('#tab-hw'), f'{theme}/{w}: Sketch sichtbar')
            check('active' in pg.get_attribute('#nav-start', 'class'), 'Bereich Start nicht aktiv')
            check(pg.inner_text('.brand h2') == 'ELAM', 'Kopfzeile ohne ELAM')
            check('Educational Lab for Automation and Microcontrollers' in (pg.get_attribute('.brand', 'title') or ''), 'Langname fehlt (seit 0.18.0 als Hinweis an der Marke)')
            check(pg.title() == 'ELAM', 'Titel nicht ELAM')
            cr = pg.inner_text('.credit')
            check(cr == 'Alexander Kramer · v' + VER, 'Urheberhinweis: ' + cr)
            check('Schule' not in pg.content(), 'Schulangabe im HTML')
            # unten rechts: letztes sichtbares Element, rechtsbündig, nichts darunter
            box = pg.eval_on_selector('.credit', 'e => { const r = e.getBoundingClientRect(); const t = e.getBoundingClientRect(); const rng = document.createRange(); rng.selectNodeContents(e); const x = rng.getBoundingClientRect(); return [x.right, r.right, r.bottom + scrollY, document.documentElement.scrollHeight]; }')
            check(box[1] - box[0] < 2 and 0 <= box[3] - box[2] < 16, 'Urheberhinweis nicht unten rechts: %r' % box)
            # Elam: Figur ohne Schrift, zwei Steckerhände, keine Status-LED
            check(pg.locator('#tab-start svg.elam').count() == 1, 'Elam fehlt')
            check(pg.locator('#tab-start svg.elam text').count() == 0, 'Elam darf keine Schrift tragen')
            check(pg.locator('#tab-start .elam-hand').count() == 2, 'Steckerhände fehlen')
            check(pg.locator('#tab-start svg.elam .ep').count() == 48, 'nicht 48 Pins')
            ew = pg.eval_on_selector('#tab-start svg.elam', 'e => e.getBoundingClientRect().width')
            check(ew > 150, 'Elam zu klein: %r' % ew)
            # Seit 0.15.2: zwei Klappkästen, anfangs zu, Reihenfolge So geht’s → Übersicht → Tipps → Los geht’s
            # Seit 0.18.0: Karte der Struktur (immer sichtbar, gleiche Begriffe wie die Leiste) statt „Was du hier findest“
            check(pg.locator('#tab-start .stfold').count() == 1, 'nicht ein Klappkasten (Tipps)')
            check(not pg.evaluate('() => document.querySelector("[data-ifold=st-tips]").classList.contains("open")'), 'Tipps anfangs offen')
            check(pg.locator('#start-groups, .stmap, #start-go, .tl-note').count() == 0, 'Strukturkarte, Chips, Hinweis oder „Los geht’s“ noch da')
            check(not pg.is_visible('#sim-det'), '„Details“ auf der Startseite sichtbar')
            check(pg.inner_text('#tab-start .sub') == 'Dein Programm läuft hier auf einem simulierten NUCLEO-C031C6 – ohne echte Platine.', 'Untertitel: ' + pg.inner_text('#tab-start .sub'))
            check(pg.locator('ol.tl-pio > li').count() == 3 and pg.locator('ol.tl-ard > li').count() == 3, 'nicht je drei Schritte')
            check(not pg.is_visible('ol.sttips'), 'Tipps sichtbar, obwohl eingeklappt')
            check(pg.is_visible('text=Hallo, ich bin Elam!'), 'Begrüßung nicht sichtbar')
            order = pg.evaluate('() => [...document.querySelectorAll("#tab-start h4, #tab-start [data-ifold]")].map(e => e.dataset.ifold || e.textContent.trim())')
            check(order == ['So geht’s', 'st-tips'], 'Reihenfolge: %r' % order)
            heads = pg.locator('#tab-start .stfold .tmfb').all_inner_texts()
            check(heads == ['Tipps für den Simulator'], 'Überschriften: %r' % heads)
            # Seit 0.17.8: Umschalter PlatformIO | Arduino IDE, anfangs PlatformIO, Auswahl gemerkt
            check(pg.is_checked('#st-tool-pio') and pg.is_visible('ol.tl-pio') and not pg.is_visible('ol.tl-ard'), f'{theme}/{w}: Start nicht mit PlatformIO')
            check('Build' in pg.inner_text('ol.tl-pio') and 'Lernsituation' in pg.inner_text('ol.tl-pio'), 'PlatformIO-Schritte unvollständig')
            pg.click('label[for="st-tool-ard"]'); pg.wait_for_timeout(60)
            check(pg.is_visible('ol.tl-ard') and not pg.is_visible('ol.tl-pio'), f'{theme}/{w}: Umschalten auf Arduino IDE geht nicht')
            ard = pg.inner_text('ol.tl-ard')
            for t in ['Nucleo-64 / Nucleo C031C6', 'Kompilierte Binärdatei exportieren', 'Lernsituation', 'Start']: check(t in ard, 'Arduino-Schritt fehlt: ' + t)
            check(pg.locator('ol.tl-ard b[title="Strg+Alt+S"]').count() == 1, 'Tastenkürzel nicht als Tooltip')
            check(pg.evaluate('() => window.__st.tool') == 'ard', 'Auswahl Arduino IDE nicht gemerkt')
            sx2 = pg.evaluate('() => document.documentElement.scrollWidth - document.documentElement.clientWidth')
            check(sx2 <= 1, f'{theme}/{w}: Arduino-Schritte scrollen waagrecht ({sx2} px)')
            pg.click('label[for="st-tool-pio"]'); pg.wait_for_timeout(60)
            check(pg.is_visible('ol.tl-pio') and pg.evaluate('() => window.__st.tool') == 'pio', 'zurück auf PlatformIO geht nicht')
            # Herkunfts-Etikett in der Firmware-Zeile
            for f, lab in [('C:\\p\\.pio\\build\\nucleo_c031c6\\firmware.elf', 'PlatformIO'), ('/home/s/Ampel/build/STMicroelectronics.stm32.Nucleo_64/Ampel.ino.elf', 'Arduino IDE'), ('Musterlösung: Ampel (eingebaut)', 'Musterlösung'), ('D:\\x\\test.elf', 'Eigene Datei')]:
                pg.evaluate("m => window.postMessage(m, '*')", {'type': 'state', 'snapshot': snaps['blink'], 'file': f, 'speedValue': '1'}); pg.wait_for_timeout(60)
                check(pg.text_content('#file .fwsrc') == lab, 'Etikett für %s: %r' % (f, pg.text_content('#file .fwsrc')))
            check('Musterlösung: ' not in pg.text_content('#file'), 'Musterlösung doppelt in der Firmware-Zeile')
            pg.click('[data-info="st-tips"]'); pg.wait_for_timeout(60)
            check(pg.is_visible('ol.sttips'), 'Tipps klappen nicht auf')
            check(pg.locator('ol.sttips > li').count() == 7, 'nicht 7 Tipps')
            tips = pg.inner_text('ol.sttips')
            for t in ['delay(10);', 'volatile', 'analogRead(A0)', 'Serial.begin(9600)', 'PA13/PA14', 'analogWriteFrequency(50)', 'vorlage-blinkly', 'Kompilierte Binärdatei exportieren']:
                check(t in tips, 'Tipp fehlt: ' + t)
            sx = pg.evaluate('() => document.documentElement.scrollWidth - document.documentElement.clientWidth')
            check(sx <= 1, f'{theme}/{w}: Seite scrollt waagrecht ({sx} px)')
            check(pg.evaluate('() => (window.__st.info || {})["st-tips"] === true'), 'Tipps offen nicht gemerkt')
            pg.screenshot(path=os.path.join(OUT, f'start_tips_{theme}_{w}.png'), full_page=True)
            pg.click('[data-info="st-tips"]'); pg.wait_for_timeout(60)
            check(not pg.is_visible('ol.sttips') and not pg.evaluate('() => !!(window.__st.info || {})["st-tips"]'), 'Tipps klappen nicht zu')
            pg.screenshot(path=os.path.join(OUT, f'start_{theme}_{w}.png'), full_page=True)
            # Weiter zur Lernsituation über die Leiste; dort ist die Firmware-Zeile wieder da
            pg.click('#nav-sketch'); pg.wait_for_timeout(100)
            check(pg.is_visible('#view-parts') and not pg.is_visible('#tab-start') and pg.is_visible('#sim-det > summary'), 'Leiste öffnet die Lernsituation nicht (mit „Details“)')
            pg.click('#nav-start'); pg.wait_for_timeout(80)
            check(pg.is_visible('#tab-start') and not pg.is_visible('#sim-det'), 'Bereich Start geht nicht')
            pg.close()
    # Zustand gemerkt: Seite mit gespeichertem Zustand öffnen → Übersicht offen, Tipps zu
    html = open(os.path.join(OUT, 'page_start_dark.html'), encoding='utf-8').read()
    open(os.path.join(OUT, 'start_state.html'), 'w', encoding='utf-8').write(html.replace('window.__st={};', 'window.__st={info:{"st-tips":true}};', 1))
    pg = b.new_page(viewport={'width': 1100, 'height': 900})
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + os.path.join(OUT, 'start_state.html'))
    pg.evaluate("m => window.postMessage(m, '*')", {'type': 'state', 'snapshot': snaps['blink'], 'file': 'firmware.elf', 'speedValue': '1'})
    pg.wait_for_timeout(150)
    check(pg.is_visible('ol.sttips'), 'Gemerkt: Tipps nicht offen')
    pg.close()
    open(os.path.join(OUT, 'start_state2.html'), 'w', encoding='utf-8').write(html.replace('window.__st={};', 'window.__st={tool:"ard"};', 1))
    pg = b.new_page(viewport={'width': 1100, 'height': 900})
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + os.path.join(OUT, 'start_state2.html')); pg.wait_for_timeout(150)
    check(pg.is_visible('ol.tl-ard') and not pg.is_visible('ol.tl-pio'), 'Gemerkt: Arduino IDE nicht wieder gewählt')
    pg.close()
    check(not errs, 'Fehler: %r' % errs)
    b.close()
print('\n'.join(fails) if fails else 'FERTIG alles ok')
