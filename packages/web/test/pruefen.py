"""Prüft die gebaute Web-Version in echten Browsern (Chromium, Firefox, WebKit), mit Maus und mit Touch.
   node build.mjs && python3 test/pruefen.py [Ordner für Bilder]
   Braucht: pip install playwright && python -m playwright install chromium firefox webkit"""
import functools, http.server, os, sys, threading
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.join(HERE, '..', 'dist')
ELF = os.path.join(HERE, '..', '..', 'core', 'test', 'fixtures', 'nucleo-c031c6-blink.elf')
ABSTURZ = os.path.join(HERE, '..', '..', 'vscode-extension', 'test', 'fixtures', 'absturz.elf')   # stürzt nach 2 s ab
OUT = sys.argv[1] if len(sys.argv) > 1 else None

class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=DIST))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{srv.server_port}/'

bad = 0
def ok(name, cond, info=''):
    global bad
    if not cond: bad += 1
    print(('  ok   ' if cond else '  FEHLER ') + name, '' if cond else info)

simtime = "() => { const m = /([0-9]+)[.,]([0-9]+) s/.exec(document.getElementById('st-time').textContent); return m ? +(m[1] + '.' + m[2]) : null }"
PILL = '#st-word'

# Datei wie beim Hineinziehen aus dem Dateimanager
DROP = """([b64, name]) => { const f = new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], name), dt = new DataTransfer(); dt.items.add(f);
  const ev = (t) => new DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: dt });
  const o = ev('dragover'); document.body.dispatchEvent(o); const ring = document.body.classList.contains('dropping');
  document.body.dispatchEvent(ev('drop')); return [o.defaultPrevented, ring, document.body.classList.contains('dropping')]; }"""

def run(b, name, vp, touch, scheme, url=URL):
    print(f'{name} {vp[0]}x{vp[1]} {"Touch" if touch else "Maus"} {scheme}')
    kw = dict(viewport={'width': vp[0], 'height': vp[1]}, color_scheme=scheme, has_touch=touch)
    if touch and b.browser_type.name != 'firefox': kw['is_mobile'] = True
    c = b.new_context(**kw); g = c.new_page(); errs = []
    g.on('pageerror', lambda e: errs.append(str(e)))
    # Bilder in WebKit: Playwright setzt dafür selbst einen Stil ein, den die Seite (CSP) zu Recht ablehnt
    g.on('console', lambda m: errs.append(m.text) if m.type == 'error' and not (OUT and m.text.startswith('Refused to apply a stylesheet')) else None)
    act = g.tap if touch else g.click
    pic = lambda n: g.screenshot(path=os.path.join(OUT, f'{name}-{vp[0]}-{scheme}-{n}.png')) if OUT else None
    word = lambda w: g.wait_for_function("w => document.getElementById('st-word').textContent === w", arg=w, timeout=5000)
    g.goto(url); g.wait_for_selector('#st-page')
    ok('Farbschema', g.evaluate("document.body.className").find('vscode-' + scheme) >= 0)
    ok('Start auf Deutsch, kein Programm', g.inner_text('#prog-name') == 'Programm wählen' and not g.is_visible('#st-pill'), g.inner_text('#prog-name'))
    ok('21 Lernsituationen im Menü', g.evaluate("document.querySelectorAll('#scenario option:not([value^=aufbau])').length") == 21)
    act('#st-go'); g.wait_for_timeout(80); pic('start')
    r = g.evaluate("(() => { const r = document.getElementById('st-bub').getBoundingClientRect(); return [r.left, r.right, innerWidth] })()")
    ok('Sprechblase ganz sichtbar', r[0] >= 0 and r[1] <= r[2], r)
    act('.stthing[data-go=ampel]'); act('#more-btn'); g.wait_for_timeout(60); pic('programm')
    r = g.evaluate("(() => { const r = document.getElementById('more-menu').getBoundingClientRect(); return [r.left, r.right, innerWidth] })()")
    ok('Programm-Menü ganz sichtbar', r[0] >= 0 and r[1] <= r[2], r)
    act('#solution'); word('Neu geladen'); ok('Musterlösung geladen, wartet auf Start', True)
    act('#start'); word('Läuft'); g.wait_for_timeout(700)
    t0 = g.evaluate(simtime); g.wait_for_timeout(2000); t1 = g.evaluate(simtime)
    ok('läuft in Echtzeit', 1.8 < t1 - t0 < 2.4, t1 - t0)
    pic('ampel')
    act('#start'); word('Angehalten'); t0 = g.evaluate(simtime); g.wait_for_timeout(400)
    ok('Pause hält die Zeit an', g.evaluate(simtime) == t0)
    g.select_option('#speed', '10'); act('#start'); word('Läuft'); t0 = g.evaluate(simtime); g.wait_for_timeout(1000); t1 = g.evaluate(simtime)
    ok('Tempo 10×', 8 < t1 - t0 < 13, t1 - t0)
    act('#nav-timing'); g.wait_for_timeout(1500); pic('signale')
    ok('Diagramm mit drei Signalen', g.evaluate("[...document.querySelectorAll('svg.timing text.tl')].map((t) => t.textContent).filter((t) => /PA(11|1|6) /.test(t)).length") == 3)
    t0 = g.evaluate(simtime); act('#nav-lang'); g.wait_for_timeout(150)
    ok('Englisch', g.inner_text(PILL) == 'Running' and g.evaluate('document.documentElement.lang') == 'en', g.inner_text(PILL))
    ok('Simulation läuft beim Umschalten weiter', g.evaluate(simtime) > t0); pic('english')
    g.reload(); g.wait_for_timeout(300); ok('Sprache gemerkt', 'Machinula' in g.inner_text('#st-page h3') and g.inner_text('#st-page h3').startswith('Hi'), g.inner_text('#st-page h3'))
    act('#nav-lang'); g.wait_for_timeout(80); ok('zurück auf Deutsch', g.inner_text('#st-page h3').startswith('Hallo'))
    act('#nav-sketch')
    # eigene Datei: Auswahl
    act('#more-btn')
    with g.expect_file_chooser() as fc: act('#load')
    fc.value.set_files(ELF); word('Neu geladen'); ok('eigene Firmware über die Auswahl', g.inner_text('#prog-name') == 'Eigenes Programm')
    act('#start'); word('Läuft'); act('#reset'); g.wait_for_timeout(200); ok('Reset setzt die Zeit zurück', (g.evaluate(simtime) or 0) < 0.6, g.evaluate(simtime))
    # Musterlösung und zurück
    act('#more-btn'); act('#solution'); g.wait_for_timeout(300); act('#more-btn'); act('#prog-own'); g.wait_for_timeout(300)
    ok('Musterlösung aus: eigene Firmware wieder da', g.inner_text(PILL) == 'Neu geladen' and 'blink' in g.evaluate("document.getElementById('more-file').textContent"))
    # Programm stürzt ab (seit 0.28.0): Kärtchen, Sprung zur Stelle, Reset
    act('#more-btn')
    with g.expect_file_chooser() as fc: act('#load')
    fc.value.set_files(ABSTURZ); word('Neu geladen'); g.select_option('#speed', '10'); act('#start'); word('Abgestürzt'); g.wait_for_timeout(100); pic('absturz')
    r = g.evaluate("(() => { const r = document.getElementById('crash').getBoundingClientRect(), p = document.getElementById('st-pill').getBoundingClientRect(); return [r.left, r.right, innerWidth, p.height] })()")
    ok('Absturz: Kärtchen ganz sichtbar', r[0] >= 0 and r[1] <= r[2] and (not touch or r[3] >= 43.5), r)
    ok('Absturz: Text', g.inner_text('#crash-text').startswith('eintragen() greift auf 0x2000') and g.inner_text('#crash-cause') == 'Oft ist ein Array-Index zu groß.', g.inner_text('#crash'))
    act('#crash-show'); g.wait_for_selector('.ln.fault'); ok('Absturz: Stelle im Prozessor markiert', g.locator('.ln.fault').count() == 1 and not g.is_visible('#crash'))
    act('#st-pill'); ok('Absturz: Antippen öffnet das Kärtchen wieder', g.is_visible('#crash')); act('#reset'); word('Bereit'); ok('Absturz: Reset räumt auf', not g.is_visible('#crash') and g.locator('.ln.fault').count() == 0)
    act('#nav-sketch')
    # Hineinziehen
    import base64
    e = base64.b64encode(open(ELF, 'rb').read()).decode()
    r = g.evaluate(DROP, [e, 'firmware.elf']); g.wait_for_timeout(300)
    ok('eigene Firmware hineingezogen', r == [True, True, False] and g.evaluate("document.getElementById('more-file').textContent").startswith('firmware.elf'), r)
    g.evaluate(DROP, [base64.b64encode(b'kein ELF').decode(), 'text.elf']); g.wait_for_timeout(300)
    ok('falsche Datei: Meldung statt Absturz', g.inner_text(PILL) == 'Fehler' and 'ELF' in g.inner_text('#msg'), g.inner_text('#msg')); 
    g.evaluate(DROP, [e, 'firmware.elf']); g.wait_for_timeout(300); ok('danach wieder ladbar', g.inner_text(PILL) == 'Neu geladen')
    g.evaluate("window.postMessage({ type: 'lang', lang: 'en' }, '*')"); g.wait_for_timeout(100)
    ok('fremde Nachrichten ohne Wirkung', g.evaluate('document.documentElement.lang') == 'de')
    if touch:
        small = []
        for area in ['sketch', 'timing']:
            act('#nav-' + area); g.wait_for_timeout(100)
            small += g.evaluate("[...document.querySelectorAll('button, select, summary')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 43.5).map((e) => (e.id || e.className || e.textContent) + ' ' + Math.round(e.getBoundingClientRect().height))")
        ok('Tasten mindestens 44 px', not small, small)
    # geteilte Ansicht
    act('#split-btn'); act('#split-menu [data-split=timing]'); g.wait_for_timeout(300); pic('geteilt')
    ok('geteilte Ansicht: Ampel und Signale', g.is_visible('#stage') and g.is_visible('svg.timing'))
    w = g.evaluate('[document.documentElement.scrollWidth, innerWidth]'); ok('nichts breiter als das Fenster', w[0] <= w[1], w)
    ok('keine Fehler in der Konsole', not errs, errs)
    c.close()

with sync_playwright() as p:
    for kind in ['chromium', 'firefox', 'webkit']:
        try: b = getattr(p, kind).launch()
        except Exception as e: print(kind, 'fehlt:', str(e).splitlines()[0:3]); bad += 1; continue
        run(b, kind, (1280, 800), False, 'dark')
        run(b, kind, (1180, 820), True, 'light')
        if kind != 'firefox':
            run(b, kind, (820, 1180), True, 'dark')
            run(b, kind, (390, 844), True, 'light')
        if kind == 'chromium': run(b, 'einzeldatei', (1280, 800), False, 'light', 'file://' + os.path.join(os.path.realpath(DIST), 'machinula.html'))
        b.close()
print('alles bestanden' if not bad else f'{bad} Fehler'); sys.exit(bool(bad))
