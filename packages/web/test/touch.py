"""Bedient die Zeichnungen aller Lernsituationen mit echten Touch-Ereignissen (Chromium): Jede Taste wird 8 px neben ihrem Rand gehalten und
   losgelassen; geprüft wird, dass genau ihr Befehl beim Simulator ankommt.   node build.mjs && python3 test/touch.py [Ordner für Bilder]"""
import functools, http.server, os, sys, threading
from playwright.sync_api import sync_playwright
DIST = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dist')
OUT = sys.argv[1] if len(sys.argv) > 1 else None
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=DIST))
threading.Thread(target=srv.serve_forever, daemon=True).start()
# schreibt jeden Befehl der Oberfläche mit
LOG = """window.__c = []; let f; Object.defineProperty(window, 'acquireVsCodeApi', { get: () => () => { const a = f(); return { ...a, postMessage: (m) => { __c.push([m.cmd, JSON.stringify(m.value)]); a.postMessage(m); } }; }, set: (v) => { f = v; } });"""
KEYS = """() => [...document.querySelectorAll('#stage .kp-key, #stage [role=button], #stage [role=switch]')].filter((k) => k.textContent || k.getAttribute('aria-label')).map((k) => { const r = k.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, name: k.getAttribute('aria-label') || k.textContent.slice(0, 20), art: k.classList.contains('clk') || k.getAttribute('role') === 'switch' || /[0-9A-F]{8}$/.test(k.textContent) ? 'klick' : 'halten' }; })"""
bad = 0
with sync_playwright() as p:
    b = p.chromium.launch()
    for vp in [(820, 1180), (1180, 820), (390, 844)]:
        c = b.new_context(viewport={'width': vp[0], 'height': vp[1]}, has_touch=True, is_mobile=True, color_scheme='light'); g = c.new_page()
        errs = []; g.on('pageerror', lambda e: errs.append(str(e))); g.add_init_script(LOG)
        g.goto(f'http://127.0.0.1:{srv.server_port}/'); cdp = c.new_cdp_session(g)
        touch = lambda kind, *pts: cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'x': x, 'y': y} for x, y in pts]})
        cmds = lambda: [x for x in g.evaluate('__c.splice(0)') if x[0] not in ('pause', 'start')]
        print(f'{vp[0]}x{vp[1]}')
        for i in g.evaluate("[...document.querySelectorAll('#scenario option')].map((o) => o.value).filter((v) => !v.startsWith('aufbau'))"):
            g.select_option('#scenario', i); g.tap('#more-btn'); g.tap('#solution'); g.wait_for_function("() => !document.getElementById('start').disabled"); g.tap('#start'); g.wait_for_timeout(600)
            keys = g.evaluate(KEYS); fail = []
            for k in keys:
                # Mitte und 8 px daneben, sofern dort keine andere Taste näher liegt
                pts = [('Mitte', k['x'] + k['w'] / 2, k['y'] + k['h'] / 2)]
                for q in [(k['x'] + k['w'] / 2, k['y'] - 8), (k['x'] + k['w'] / 2, k['y'] + k['h'] + 8), (k['x'] - 8, k['y'] + k['h'] / 2), (k['x'] + k['w'] + 8, k['y'] + k['h'] / 2)]:
                    d = lambda o: max(o['x'] - q[0], 0, q[0] - o['x'] - o['w']) + max(o['y'] - q[1], 0, q[1] - o['y'] - o['h'])
                    free = g.evaluate("([x, y]) => { const t = document.elementFromPoint(x, y); return !!t && !!t.closest('#stage') && !t.closest('.pintag') }", list(q))
                    if free and all(o is k or d(o) > 9 for o in keys): pts.append(('daneben', *q)); break
                got = []
                for art, x, y in pts:
                    g.wait_for_timeout(30); cmds(); touch('touchStart', (x, y)); g.wait_for_timeout(120); down = cmds(); touch('touchMove', (x + 3, y + 3)); g.wait_for_timeout(40); mv = cmds(); touch('touchEnd'); g.wait_for_timeout(80); up = cmds()
                    got.append((down, up))
                    good = (len(down) == 1 and len(up) == 1 and not mv) if k['art'] == 'halten' else (not down and len(up) == 1)
                    if not good: fail.append((k['name'], art, down, mv, up))
                if len(got) == 2 and k['art'] == 'halten' and got[0] != got[1]: fail.append((k['name'], 'andere Taste getroffen', got))
            car = g.evaluate("(() => { const k = document.querySelector('#stage .car'); if (!k) return null; const r = k.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width] })()")
            if car:
                cmds(); touch('touchStart', (car[0], car[1]))
                for n in range(1, 11): touch('touchMove', (car[0] + car[2] * 0.25 * n, car[1])); g.wait_for_timeout(30)
                touch('touchEnd'); g.wait_for_timeout(100); m = cmds()
                if not any('true' in str(x[1]) for x in m): fail.append(('Auto auf die Schleife ziehen', m))
            if g.evaluate('window.scrollY') and fail: fail.append('Seite hat gescrollt')
            if g.evaluate('document.documentElement.scrollWidth > innerWidth'): fail.append('breiter als das Fenster')
            if OUT: g.screenshot(path=os.path.join(OUT, f'touch-{vp[0]}-{i}.png'))
            if errs: fail.append(errs[:]); errs.clear()
            bad += len(fail); print(f"  {'FEHLER' if fail else 'ok    '} {i}: {len(keys)} Tasten{' und Auto' if car else ''}", *[str(x)[:300] for x in fail[:4]], sep='\n      ' if fail else ' ')
        c.close()
    b.close()
print('alles bestanden' if not bad else f'{bad} Fehler'); sys.exit(bool(bad))
