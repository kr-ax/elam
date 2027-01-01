"""Webseite des Controllers im Feld neben dem Aufbau (seit 0.36.0), mit echter Firmware: beide Vorlagen bedienen, Pause, Reset, Pfad, Handy, Englisch,
   als file:// und über http. Dazu eine Seite, die ausbrechen will. node build.mjs && python3 test/webseite.py [chromium firefox webkit] [Ordner für Bilder]"""
import functools, glob, http.server, os, sys, threading
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); DIST = os.path.join(HERE, '..', 'dist'); SK = os.path.join(HERE, '..', '..', '..', 'sketches'); FX = os.path.join(HERE, '..', '..', 'vscode-extension', 'test', 'fixtures', 'webseite')
NAMEN = [a for a in sys.argv[1:] if a in ('chromium', 'firefox', 'webkit')] or ['chromium', 'firefox', 'webkit']; OUT = next((a for a in sys.argv[1:] if a not in NAMEN), None)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=DIST)); threading.Thread(target=srv.serve_forever, daemon=True).start()
# Zählt, was den Browser wirklich verlässt: Alles außer 127.0.0.1 geht über diesen Proxy, und der antwortet mit 502. (Playwright meldet auch gesperrte Anfragen.)
raus = []
class P(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def nein(self): raus.append(self.command + ' ' + self.path); self.send_error(502)
    do_GET = do_POST = do_CONNECT = do_HEAD = do_OPTIONS = nein
prx = http.server.ThreadingHTTPServer(('127.0.0.1', 0), P); threading.Thread(target=prx.serve_forever, daemon=True).start()
bad = 0
def ok(name, cond, info=''):
    global bad
    bad += not cond; print(('  ok   ' if cond else '  FEHLER ') + name, '' if cond else info, flush=True)
def warte(g, f, s=8):
    for _ in range(int(s * 20)):
        try:
            if f(): return True
        except Exception: pass
        g.wait_for_timeout(50)
    return False
def lade(g, *dateien):
    for d in dateien:
        with g.expect_file_chooser() as fc: g.evaluate("document.getElementById('load').click()")
        fc.value.set_files(d); g.wait_for_timeout(500)
with sync_playwright() as p:
    for name in NAMEN:
        b = getattr(p, name).launch(proxy={'server': f'http://127.0.0.1:{prx.server_port}', 'bypass': '127.0.0.1'})
        for art, vp, finger, ziel, thema in [('Desktop', (1400, 850), False, 'file://' + os.path.realpath(os.path.join(DIST, 'machinula.html')), 'light'), ('Handy', (390, 844), True, f'http://127.0.0.1:{srv.server_port}/', 'dark')]:
            c = b.new_context(viewport={'width': vp[0], 'height': vp[1]}, has_touch=finger, color_scheme=thema, **({'is_mobile': True} if finger and name != 'firefox' else {}))
            g = c.new_page(); errs = []; g.on('pageerror', lambda e: errs.append(str(e)))
            raus.clear()
            print(name, art); g.goto(ziel); g.wait_for_timeout(300)
            F = lambda: g.frame_locator('#pg-view iframe')
            klick = lambda q: q.tap() if finger else q.click()
            modul = '#stage .ae-part[data-id="WLAN1"]'
            bild = lambda n: g.screenshot(path=os.path.join(OUT, f'{name}-{art}-{n}.png')) if OUT else None
            def oeffne():
                r = g.locator(modul).bounding_box(); x, y = r['x'] + r['width'] / 2, r['y'] + r['height'] * .8
                g.touchscreen.tap(x, y) if finger else g.mouse.click(x, y)
            def start(n, elf):
                lade(g, os.path.join(SK, n, 'aufbau.machinula'), os.path.join(FX, elf)); g.evaluate("document.getElementById('start').click()")
                return warte(g, lambda: g.evaluate(f"document.querySelector('{modul}').classList.contains('ae-click')"), 15)
            text = lambda q: F().locator(q).inner_text(timeout=1000)
            # --- Vorlage Buttons
            lade(g, os.path.join(SK, 'vorlage-webseite-buttons', 'aufbau.machinula')); oeffne(); g.wait_for_timeout(200); ok('ohne Server öffnet der Klick nichts', not g.is_visible('#tab-web'))
            ok('Server läuft, Modul ist anklickbar', start('vorlage-webseite-buttons', os.path.join(SK, 'vorlage-webseite-buttons', 'firmware.elf'))); oeffne()
            ok('Seite erscheint neben dem Aufbau', warte(g, lambda: 'aus' in text('p')) and g.is_visible('#stage')); bild('buttons')
            led = lambda: float(g.evaluate("getComputedStyle(document.querySelector('#stage .ae-part[data-id=LED1] .ae-glow')).opacity + ''") or 0)
            aus = led(); klick(F().locator('a[href="/an"]')); ok('LED an', warte(g, lambda: text('b') == 'an') and warte(g, lambda: led() > aus), (aus, led())); ok('Pfad in der Zeile', g.input_value('#pg-path') == '/an')
            g.evaluate("document.getElementById('pause').click()"); g.wait_for_timeout(300); ok('Pause ist zu sehen', g.is_visible('#pg-hold')); bild('pause')
            klick(g.locator('#pg-hold')); ok('▶ auf der Seite setzt fort', warte(g, lambda: not g.is_visible('#pg-hold')))
            g.fill('#pg-path', 'aus'); g.press('#pg-path', 'Enter'); ok('Pfad eingeben', warte(g, lambda: text('b') == 'aus') and g.input_value('#pg-path') == '/aus')
            g.evaluate("document.getElementById('reset').click()"); g.wait_for_timeout(200); ok('nach Reset wartet das Feld', not g.locator('#pg-view iframe').count())
            if g.inner_text('#st-word') != 'Läuft': g.evaluate("document.getElementById('start').click()")
            ok('danach lädt die Startseite neu', warte(g, lambda: text('b') == 'aus', 12) and g.input_value('#pg-path') == '/')
            br = g.evaluate("[document.documentElement.scrollWidth, innerWidth]"); ok('nichts breiter als das Fenster', br[0] <= br[1], br)
            klick(g.locator('#pg-x')); ok('✕ schließt', not g.is_visible('#tab-web') and g.is_visible('#stage'))
            ok('kein weiterer Zugang zur Webseite', g.locator('#nav-web, [data-split=web]').count() == 0)
            g.evaluate("document.getElementById('con-tog').click()"); ok('Konsole im Versuchsaufbau: Ausgabe ja, Eingabefeld nein', g.is_visible('#con-out') and 'Webserver: ok' in g.inner_text('#con-out') and not g.is_visible('#con-in')); g.evaluate("document.getElementById('con-tog').click()")
            # --- Vorlage Raum
            ok('Raum läuft', start('vorlage-webseite-raum', os.path.join(SK, 'vorlage-webseite-raum', 'firmware.elf'))); oeffne(); ok('Raum: verbunden', warte(g, lambda: 'verbunden' in text('#n')))
            ok('Farben und Kurve', F().locator('body').evaluate('e => getComputedStyle(e).backgroundColor') == 'rgb(238, 241, 246)' and warte(g, lambda: (F().locator('#k').get_attribute('points') or '').count(' ') >= 2))
            F().locator('#l').fill('80'); klick(F().locator('#r')); F().locator('#s').fill('120'); g.wait_for_timeout(1800)
            ok('Regler und Schalter wirken', text('#lw') == '80 %' and F().locator('#r').get_attribute('class') == 'on' and text('#sw') == '120°')
            ok('… im Aufbau: Lampe am Relais an', warte(g, lambda: g.evaluate("[...document.querySelectorAll('#stage .ae-part[data-id=K1] .ae-relon')].some(e => getComputedStyle(e).opacity > 0.5 && getComputedStyle(e).display !== 'none')"))); bild('raum')
            lampe = lambda: g.evaluate("[...document.querySelectorAll('#stage .ae-part[data-id=K1] .ae-relon')].some(e => getComputedStyle(e).opacity > 0.5 && getComputedStyle(e).display !== 'none')")
            for tempo in ('0.1', '10', 'max', '1'):
                g.select_option('#speed', tempo); g.wait_for_timeout(300); vor = lampe(); klick(F().locator('#r')); ok(f'Tempo {tempo}: Schalter wirkt, Seite bleibt verbunden', warte(g, lambda: lampe() != vor, 12) and 'verbunden' in text('#n'), (vor, lampe(), text('#n')))
            g.evaluate("document.getElementById('pause').click()"); g.wait_for_timeout(5000); ok('5 s Pause: Seite bleibt verbunden', 'verbunden' in text('#n'), text('#n')); g.evaluate("document.getElementById('start').click()"); klick(g.locator('#pg-x'))
            # --- Prüfseite: übliche Schreibweisen
            ok('Prüfseite läuft', start('vorlage-webseite-buttons', 'pruef.elf')); oeffne(); ok('XMLHttpRequest', warte(g, lambda: text('#xhr') == '20042'))
            farbe = lambda q: F().locator(q).evaluate('e => getComputedStyle(e).color')
            ok('style, <link>, innerHTML', farbe('#k') == 'rgb(1, 2, 3)' and farbe('#d') == 'rgb(7, 8, 9)' and farbe('#n1') == 'rgb(4, 5, 6)', [farbe('#k'), farbe('#d'), farbe('#n1')])
            ok('localStorage und location.pathname', text('#sp') == '5' and text('#orte') == '/'); klick(F().locator('#d')); klick(F().locator('#n1')); ok('onclick', text('#d') == 'geklickt' and warte(g, lambda: F().locator('#n2').count() == 1))
            klick(F().locator('#fremd')); g.wait_for_timeout(200); ok('Link ins Internet tut nichts', F().locator('#k').count() == 1)
            klick(F().locator('#k')); ok("onclick=\"location.href='/an'\"", warte(g, lambda: text('#p') == '/an'))
            klick(g.locator('#pg-re')); g.fill('#pg-path', '/'); g.press('#pg-path', 'Enter'); warte(g, lambda: text('#xhr') == '20042'); klick(F().locator('#f')); ok('Formular', warte(g, lambda: text('#p') == '/form?t=a+b&k=1'), g.input_value('#pg-path'))
            def geh(q): g.fill('#pg-path', q); g.press('#pg-path', 'Enter')
            geh('/a/b'); warte(g, lambda: text('#p') == '/a/b'); klick(F().locator('#rel')); ok('relativer Link', warte(g, lambda: text('#p') == '/a/c'))
            geh('/neu'); warte(g, lambda: F().locator('#z').count()); z = int(text('#z')); ok('meta refresh', warte(g, lambda: int(text('#z')) >= z + 2)); geh('/leer'); ok('404 ist zu sehen', warte(g, lambda: 'HTTP 404' in text('pre')))
            # --- Ausbruch
            geh('/boese'); ok('Ausbruch gelingt nicht', warte(g, lambda: 'fertig' in text('#e')) and text('#e') == '-fertig', text('#e')); ok('Machinula unverändert', g.inner_text('#st-word') == 'Läuft' and g.is_visible('#stage') and 'BOESE' not in g.inner_text('body'))
            geh('/weg'); g.wait_for_timeout(1200); ok('Wechsel ins Internet gesperrt', not any('example.org' in f.url and f.url.startswith('http') for f in g.frames), [f.url for f in g.frames]); geh('/an'); ok('danach geht es weiter', warte(g, lambda: text('#p') == '/an'))
            ok('nichts ging ins Internet', not [r for r in raus if 'example' in r], raus); q = c.new_page()
            try: q.goto('http://example.org/probe', timeout=3000)
            except Exception: pass
            q.close(); ok('(Gegenprobe: der Zähler merkt es)', any('example' in r for r in raus), raus)
            geh('/stumm'); ok('keine Antwort wird gemeldet', warte(g, lambda: g.inner_text('#pg-text') == 'Keine Antwort vom Programm.', 25), g.inner_text('#pg-text')); bild('stumm')
            g.evaluate("document.getElementById('nav-lang').click()"); g.wait_for_timeout(200); ok('Englisch', g.inner_text('#pg-text') == 'No answer from the program.' and g.get_attribute('#pg-x', 'title') == 'Close', g.inner_text('#pg-text'))
            g.evaluate("document.getElementById('nav-timing').click()"); ok('anderer Bereich schließt das Feld', not g.is_visible('#tab-web') and not g.locator('#pg-view iframe').count())
            errs = [e for e in errs if 'allow-top-navigation' not in e]; ok('keine Fehler in Machinula', not errs, errs); c.close()
        b.close()
print('alles ok' if not bad else f'FEHLER: {bad}'); sys.exit(1 if bad else 0)
