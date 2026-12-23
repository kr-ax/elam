"""Versuchsaufbau in der Web-Version mit dem Finger: anlegen, Bauteil antippen und ziehen, verschieben, verdrahten, laufen lassen, speichern, öffnen, merken, schließen.
   node build.mjs && python3 test/aufbau.py [Ordner für Bilder]"""
import functools, http.server, json, os, sys, threading
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); DIST = os.path.join(HERE, '..', 'dist'); SK = os.path.join(HERE, '..', '..', '..', 'sketches')
OUT = sys.argv[1] if len(sys.argv) > 1 else None
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=DIST)); threading.Thread(target=srv.serve_forever, daemon=True).start()
bad = 0
def ok(name, cond, info=''):
    global bad
    bad += not cond; print(('  ok   ' if cond else '  FEHLER ') + name, '' if cond else info)
with sync_playwright() as p:
    for vp in [(1180, 820), (820, 1180), (390, 844)]:
        b = p.chromium.launch(); c = b.new_context(viewport={'width': vp[0], 'height': vp[1]}, has_touch=True, is_mobile=True, color_scheme='light', accept_downloads=True)
        g = c.new_page(); errs = []; g.on('pageerror', lambda e: errs.append(str(e))); g.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        print(f'{vp[0]}x{vp[1]}'); g.goto(f'http://127.0.0.1:{srv.server_port}/'); g.wait_for_timeout(200); cdp = c.new_cdp_session(g)
        def t(kind, *q): cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'x': x, 'y': y} for x, y in q]})
        def drag(a, z, n=12):
            t('touchStart', a)
            for i in range(1, n + 1): t('touchMove', (a[0] + (z[0] - a[0]) * i / n, a[1] + (z[1] - a[1]) * i / n)); g.wait_for_timeout(16)
            t('touchEnd'); g.wait_for_timeout(200)
        mem = lambda: [json.loads(m['text']) for m in json.loads(g.evaluate("localStorage.getItem('elam')")).get('aufbau', [])]
        pic = lambda n: g.screenshot(path=os.path.join(OUT, f'aufbau-{vp[0]}-{n}.png')) if OUT else None
        mid = lambda sel: g.evaluate("(s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] }", sel)
        ok('Startseite: Ampel und Versuchsaufbau', g.is_visible('.stthing[data-go=ampel]') and g.is_visible('.stthing[data-go=aufbau]')); pic('start')
        g.tap('.stthing[data-go=aufbau]'); g.wait_for_timeout(500); ok('neuer Versuchsaufbau', len(mem()) == 1 and not g.is_visible('#st-page')); pic('neu')
        n0 = len(mem()[0]['bauteile']); g.tap('.ae-tile[data-typ=led]'); g.wait_for_timeout(300); m = mem()[0]['bauteile']
        ok('Bauteil antippen legt es auf die Fläche', len(m) == n0 + 1 and m[-1]['typ'] == 'led', m)
        a = mid('.ae-tile[data-typ=widerstand]'); r = g.evaluate("(() => { const r = document.getElementById('stage').getBoundingClientRect(); return [r.left, r.top, r.width, r.height] })()")
        if vp[0] > 1000:
            drag(a, (r[0] + r[2] * 0.8, a[1])); m = mem()[0]['bauteile']; ok('Bauteil auf die Fläche ziehen', len(m) == n0 + 2 and m[-1]['typ'] == 'widerstand', len(m))
        n1 = len(mem()[0]['bauteile']); s0 = g.evaluate("document.getElementById('ae-lib').scrollTop"); drag((a[0], a[1] + 20), (a[0], a[1] - 60)); g.touchscreen.tap(r[0] + 6, min(r[1] + r[3], vp[1]) - 6); g.wait_for_timeout(200)
        ok('Bibliothek rollt, ohne etwas abzulegen', len(mem()[0]['bauteile']) == n1 and g.evaluate("[document.getElementById('ae-lib').scrollTop, scrollY]") != [s0, 0], len(mem()[0]['bauteile']) - n1)
        g.evaluate('scrollTo(0, 0)'); g.wait_for_timeout(100)
        led = next(x for x in mem()[0]['bauteile'] if x['typ'] == 'led'); sel = g.evaluate("(id) => { const e = [...document.querySelectorAll('#stage .ae-part')].find((x) => (x.dataset.id || x.getAttribute('data-id') || x.id || '').includes(id)); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] }", led['id'])
        if sel:
            drag(sel, (sel[0] + 40, sel[1] + 40)); led2 = next(x for x in mem()[0]['bauteile'] if x['id'] == led['id']); ok('Bauteil mit dem Finger verschieben', led2['x'] > led['x'] + 10 and led2['y'] > led['y'] + 10, (led, led2))
        else: ok('Bauteil auf der Fläche gefunden', False, g.evaluate("[...document.querySelectorAll('#stage .ae-part')].map((e) => e.outerHTML.slice(0, 120))"))
        pic('bauteile')
        # LED direkt an PA5 und GND verdrahten: Anschlüsse antippen, dann mit eigener Firmware laufen lassen
        g.evaluate("[...document.querySelectorAll('#ae-tb button')].find((b) => /raht|erdraht/.test(b.dataset.tip || b.title || b.getAttribute('aria-label') || '')).click()"); g.wait_for_timeout(200)
        w0 = len(mem()[0]['draehte'])
        for pin in [led['id'] + ':K', 'V1:-']:
            q = g.evaluate("(p) => { const l = [...document.querySelectorAll('#stage [data-t]')], e = l.find((x) => x.getAttribute('data-t') === p); if (!e) return l.map((x) => x.getAttribute('data-t')).filter((x) => !/^(CN|N)/.test(x)).slice(0, 20); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] }", pin)
            if len(q) != 2 or isinstance(q[0], str): ok('Anschluss gefunden', False, q); break
            g.touchscreen.tap(*q); g.wait_for_timeout(250)
        ok('Draht durch Antippen zweier Anschlüsse', len(mem()[0]['draehte']) == w0 + 1, (w0, len(mem()[0]['draehte'])))
        g.tap('#more-btn')
        with g.expect_file_chooser() as fc: g.tap('#load')
        fc.value.set_files(os.path.join(HERE, '..', '..', 'core', 'test', 'fixtures', 'nucleo-c031c6-blink.elf')); g.wait_for_timeout(300); g.tap('#start'); g.wait_for_timeout(1000)
        ok('läuft mit eigener Firmware', g.inner_text('#st-word') == 'Läuft', g.inner_text('#st-pill')); g.tap('#pause'); g.wait_for_timeout(200)
        if not g.is_visible('#ae-lib'): g.evaluate("document.querySelector('#ae-tb button').click()"); g.wait_for_timeout(200)
        with g.expect_download() as d: g.evaluate("document.querySelector('.ae-saveasbtn').scrollIntoView({ block: 'center' })"); g.tap('.ae-saveasbtn')
        text = open(d.value.path(), encoding='utf8').read(); ok('Speichern unter: .elam-Datei', d.value.suggested_filename.endswith('.elam') and json.loads(text)['elam'] == 2, d.value.suggested_filename)
        with g.expect_file_chooser() as fc: g.tap('.ae-openbtn')
        fc.value.set_files(os.path.join(SK, 'aufbau-matrix', 'aufbau.elam')); g.wait_for_timeout(500)
        title = json.load(open(os.path.join(SK, 'aufbau-matrix', 'aufbau.elam'), encoding='utf8'))['titel']; ok('.elam öffnen', title in g.evaluate("document.querySelector('#scenario').selectedOptions[0].textContent"), title); pic('matrix')
        g.reload(); g.wait_for_timeout(500); ok('nach dem Neuladen der Seite noch da', len(mem()) == 2 and title in g.evaluate("document.querySelector('#scenario').selectedOptions[0].textContent"))
        g.tap('.stthing[data-go=aufbau]') if g.is_visible('.stthing[data-go=aufbau]') else None; g.wait_for_timeout(300)
        if not g.is_visible('.ae-delbtn'): g.evaluate("document.querySelector('#ae-tb button').click()"); g.wait_for_timeout(300)
        g.tap('.ae-delbtn'); g.wait_for_timeout(200); pic('schliessen'); g.tap('.webdlg button.secondary'); g.wait_for_timeout(200); n = len(mem()); g.tap('.ae-delbtn'); g.tap('.webdlg button:not(.secondary)'); g.wait_for_timeout(300)
        ok('Schließen fragt nach', n == 2 and len(mem()) == 1, (n, len(mem())))
        w = g.evaluate('[document.documentElement.scrollWidth, innerWidth]'); ok('nichts breiter als das Fenster', w[0] <= w[1], w); ok('keine Fehler', not errs, errs); b.close()
print('alles bestanden' if not bad else f'{bad} Fehler'); sys.exit(bool(bad))
