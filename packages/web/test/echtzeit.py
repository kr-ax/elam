"""Misst die Musterlösungen mit ihrer Szene im echten Browser gegen die Echtzeit.
   node build.mjs --alle && python3 test/echtzeit.py [ID …]   (ohne ID: alle)
   Ausgabe je Lernsituation: Tempo bei 1× über 10 s mit Ansicht „Lernsituation“ und mit geteilter Ansicht samt Signalen (Soll 1,00)
   und das erreichbare Tempo bei „max“ über 4 s (Reserve). MESS_BROWSER=chromium,firefox,webkit"""
import functools, http.server, os, sys, threading
from playwright.sync_api import sync_playwright
DIST = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dist-alle')
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=DIST))
threading.Thread(target=srv.serve_forever, daemon=True).start()
ids = sys.argv[1:] or sorted(f[:-4] for f in os.listdir(os.path.join(DIST, 'loesungen')))
LOG = "window.__s = []; addEventListener('message', (e) => { if (e.data && e.data.type === 'state') __s.push([performance.now(), e.data.snapshot.simSeconds]); });"
RATE = "(ms) => new Promise((ok) => { const n = __s.length; setTimeout(() => { const a = __s[Math.max(0, n - 1)], b = __s[__s.length - 1]; ok((b[1] - a[1]) / ((b[0] - a[0]) / 1000)); }, ms); })"
with sync_playwright() as p:
    for kind in os.environ.get('MESS_BROWSER', 'chromium').split(','):
        b = getattr(p, kind).launch(); print(f'{kind}\n{"":22}{"1×":>6}{"geteilt":>9}{"max":>9}')
        for i in ids:
            g = b.new_context(viewport={'width': 1180, 'height': 820}).new_page()
            g.goto(f'http://127.0.0.1:{srv.server_port}/'); g.evaluate(LOG)
            g.select_option('#scenario', i); g.click('#more-btn'); g.click('#solution')
            g.wait_for_function("() => !document.getElementById('start').disabled")
            g.click('#start'); g.wait_for_timeout(1000); one = g.evaluate(RATE, 10000)
            g.click('#split-btn'); g.click('#split-menu [data-split=timing]'); g.wait_for_timeout(500); two = g.evaluate(RATE, 10000)
            g.click('#split-close'); g.select_option('#speed', 'max'); g.wait_for_timeout(300); top = g.evaluate(RATE, 4000)
            print(f'{i:22}{one:6.2f}{two:9.2f}{top:9.1f}', flush=True); g.context.close()
        b.close()
