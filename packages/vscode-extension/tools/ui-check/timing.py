# Timing-Diagramm im Headless-Chromium: echte Snapshots einspielen, Bedienung prüfen, Screenshots.
import json, os, sys, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
snaps = json.load(open(os.path.join(OUT, 'timing-snaps.json')))
errors, fails = [], []

def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

with sync_playwright() as p:
    b = p.chromium.launch()
    for theme in ('dark', 'light'):
        pg = b.new_page(viewport={'width': 980, 'height': 760})
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errors.append(m.text[:90]) if m.type == 'error' else None)
        pg.goto('file://' + os.path.join(OUT, f'page_{theme}.html'))
        pg.select_option('#scenario', 'ampel')
        # Menü (Stand 0.33.0): Gruppen GPIOs, Timer, PWM, ADC, DAC, UART, MQTT, SPI, I2C
        check(pg.eval_on_selector_all('#scenario optgroup', 'e => e.map(g => g.label)') == ['GPIOs', 'Timer', 'PWM', 'ADC', 'DAC', 'UART', 'MQTT', 'SPI', 'I2C'], f'[{theme}] Gruppen GPIOs, Timer, PWM, ADC, DAC, UART, MQTT, SPI, I2C')
        check(pg.eval_on_selector_all('#scenario option', 'e => e.map(o => o.textContent)') == ['Blinkly', 'Ampel', 'Ampel mit Kontaktschleife', 'Ampel mit Kontaktschleife und 7-Segment-Anzeige', 'Besucherzähler mit Taster (Prellen)', 'Schrittmotor mit H-Brücke (GPIO)', 'Codeschloss mit Matrixtastatur (GPIO)', 'Bahnübergang mit Zug (Timer + GPIO)', 'Drehzahlmessung mit Capture-Compare (Timer)', 'Flaschen-Förderband mit Zähler (Interrupt + Timer)', 'Markise mit Windwächter (Interrupt + Capture)', 'Servomotor (PWM)', 'Schranke mit Servo (PWM)', 'Flaschen-Förderband (PWM)', 'Wassertank mit Füllstandssensor (ADC)', 'Dämmerungsschalter (ADC)', 'Kinosaal mit dimmbarem Licht (DAC)', 'Zutritt mit RFID-Karte (UART)', 'Wetterstation mit MQTT (UART + WLAN-Modul)', 'Meldeleuchten mit Schieberegister (SPI)', 'Ampel über I2C-Portexpander (I2C)'], f'[{theme}] 21 Einträge (seit 0.33.0)')
        check(not pg.is_visible('#desc'), f'[{theme}] kein Erklärtext')
        pg.click('#nav-timing')
        posted = pg.evaluate('window.__posted.filter(m => m.cmd === "tview")')
        check(posted and posted[-1]['value'] is True, f'[{theme}] Öffnen sendet tview=true')
        check(pg.is_visible('#view-timing') and not pg.is_visible('#view-chip') and not pg.is_visible('#view-parts'), f'[{theme}] nur Timing-Ansicht sichtbar')
        def feed(a, z):
            for s in snaps[a:z]:
                pg.evaluate('s => window.postMessage({type:"state", snapshot:s, file:"ampel.elf", speedValue:"20"}, "*")', s)
            pg.wait_for_timeout(250)
        n8 = next(i for i, s in enumerate(snaps) if s['simSeconds'] >= 8)
        feed(0, n8)
        labels = pg.eval_on_selector_all('svg.timing text.tl', 'els => els.map(e => e.textContent)')
        check(labels == ['PA1 · gelb', 'PA6 · grün', 'PA11 · rot'], f'[{theme}] drei beschriftete Zeilen: {labels}')
        check(pg.locator('svg.timing path.tw').count() == 3, f'[{theme}] drei Verläufe')
        ticks = pg.eval_on_selector_all('svg.timing text.tx', 'els => els.map(e => e.textContent)')
        check('6 s' in ticks and '8 s' in ticks, f'[{theme}] Zeitachse beschriftet: {ticks[:6]}')
        if theme == 'dark': pg.screenshot(path=os.path.join(OUT, 'timing_dark_8s.png'))
        feed(n8, len(snaps))
        info = pg.inner_text('#t-info')
        check('live' in info and 'Pegelwechsel' in info, f'[{theme}] Statuszeile: {info}')
        pg.screenshot(path=os.path.join(OUT, f'timing_{theme}_22s.png'))
        box = pg.locator('svg.timing').bounding_box()
        pg.mouse.move(box['x'] + box['width'] * 0.40, box['y'] + 40); pg.wait_for_timeout(150)
        info = pg.inner_text('#t-info')
        check(info.startswith('t = ') and 'PA11 = ' in info and 'PA6 = ' in info, f'[{theme}] Zeigeranzeige: {info}')
        pg.mouse.move(5, 5)
        pg.click('#t-live'); pg.wait_for_timeout(100)
        check(pg.is_enabled('#t-pos') and '▶ Live' in pg.inner_text('#t-live'), f'[{theme}] Halten aktiviert Zeitschieber')
        pg.select_option('#t-win', '5'); pg.wait_for_timeout(100)
        pg.eval_on_selector('#t-pos', 'e => { e.value = "5"; e.dispatchEvent(new Event("input")); }'); pg.wait_for_timeout(100)
        info = pg.inner_text('#t-info')
        check('angehalten' in info and '5,00 s bis 10,00 s' in info, f'[{theme}] Fenster 5 s ab 5 s: {info}')
        if theme == 'dark': pg.screenshot(path=os.path.join(OUT, 'timing_dark_hold.png'))
        pg.click('#t-live'); pg.wait_for_timeout(100)
        check('live' in pg.inner_text('#t-info'), f'[{theme}] zurück auf Live')
        before = pg.evaluate('T.total'); feed(len(snaps) - 5, len(snaps))
        check(pg.evaluate('T.total') == before, f'[{theme}] doppelte Ereignisse verworfen ({before})')
        pg.click('#nav-cpu'); pg.wait_for_timeout(100)
        check(pg.evaluate('window.__posted.filter(m => m.cmd === "tview")')[-1]['value'] is False, f'[{theme}] Prozessor bestellt ab')
        pg.click('#nav-timing'); pg.wait_for_timeout(100)
        check(pg.evaluate('window.__posted.filter(m => m.cmd === "tview")')[-1]['value'] is True, f'[{theme}] Zurück bestellt wieder')
        pg.click('#nav-pins')
        check(pg.is_visible('#view-chip') and not pg.is_visible('#view-timing'), f'[{theme}] Umschalter zurück')
        pg.close()
    b.close()
# CSP-Meldungen kommen vom Inline-Style-Attribut der Testseite (siehe unten) und werden getrennt gemeldet
csp = [e for e in errors if 'Content Security Policy' in e]
other = [e for e in errors if 'Content Security Policy' not in e]
check(not other, 'keine JS-/Konsolenfehler außer CSP: ' + str(other[:3]))
print('CSP-Meldungen:', len(csp))
print('FEHLER:', len(fails))
sys.exit(1 if fails else 0)
