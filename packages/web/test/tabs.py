"""Machinula in zwei Tabs (seit 0.37.2): Sie teilen sich den Speicher des Browsers, kein Aufbau darf dabei verloren gehen. Dazu der Tooltip am Zoom in schmalen Fenstern.
   node build.mjs && python3 test/tabs.py [chromium firefox webkit]"""
import json, os, re, sys
from playwright.sync_api import sync_playwright
HIER = os.path.dirname(os.path.abspath(__file__)); URL = 'file://' + os.path.realpath(os.path.join(HIER, '..', 'dist', 'machinula.html')); SK = os.path.join(HIER, '..', '..', '..', 'sketches')
schlecht = 0
def ok(was, gut, mehr=''):
    global schlecht; schlecht += not gut; print('  ok    ' if gut else '  FEHLER', was, '' if gut else mehr, flush=True)
def cmd(g, c, v=None): g.evaluate("([c, v]) => window.acquireVsCodeApi().postMessage({ type: 'cmd', cmd: c, value: v })", [c, v]); g.wait_for_timeout(250)
LISTE = "() => ((JSON.parse(localStorage.getItem('machinula')) || {}).aufbau || []).map((a) => ({ key: a.key, ...JSON.parse(a.text) }))"
speicher = lambda g: sorted(f"{a['titel']}:{len(a['bauteile'])}" for a in g.evaluate(LISTE))
menue = lambda g: g.evaluate("[...document.querySelectorAll('#scenario option')].filter((o) => o.value.startsWith('aufbau:') && o.value !== 'aufbau:+').length")
def oeffne(g, d):
    with g.expect_file_chooser() as fc: g.evaluate("window.acquireVsCodeApi().postMessage({ type: 'cmd', cmd: 'aufbauOpen' })")
    fc.value.set_files(os.path.join(SK, d, 'aufbau.machinula')); g.wait_for_timeout(400)
def teil_dazu(g, titel, id):
    a = next(x for x in g.evaluate(LISTE) if x['titel'] == titel); key = a.pop('key'); a['bauteile'].append({'id': id, 'typ': 'led', 'x': 900, 'y': 600, 'eig': {'farbe': 'rot'}}); cmd(g, 'aufbauSave', {'key': key, 'config': a})
B, T5 = 'Blinkly mit LED an D13', 'Takt mit dem Timer TLC555'
with sync_playwright() as p:
    for art in sys.argv[1:] or ['chromium']:
        print(art); b = getattr(p, art).launch(); c = b.new_context(viewport={'width': 1300, 'height': 850}); errs = []
        def tab(): g = c.new_page(); g.on('pageerror', lambda e: errs.append(str(e))); g.goto(URL); g.wait_for_timeout(500); return g
        x, y = tab(), tab()
        oeffne(x, 'vorlage-blinkly'); ok('in A geöffnet, B zeigt ihn auch', menue(y) == 1, menue(y))
        y.bring_to_front(); y.click('#nav-lang'); y.wait_for_timeout(300); y.select_option('#scenario', index=3); y.wait_for_timeout(300); ok('Sprache und Lernsituation in B löschen nichts', speicher(x) == [B + ':3'], speicher(x))
        teil_dazu(x, B, 'LED8'); y.click('#nav-lang'); y.wait_for_timeout(300); ok('Änderung in A bleibt', speicher(x) == [B + ':4'], speicher(x))
        oeffne(y, 'aufbau-555'); ok('zweiter Aufbau aus B, erster bleibt', speicher(x) == sorted([B + ':4', T5 + ':7']), speicher(x)); ok('A zeigt beide', menue(x) == 2, menue(x))
        ok('A bleibt beim eigenen Aufbau', B in x.evaluate("document.querySelector('#scenario').selectedOptions[0].textContent"))
        x.bring_to_front()
        with x.expect_file_chooser() as fc: x.evaluate("window.acquireVsCodeApi().postMessage({ type: 'cmd', cmd: 'load' })")
        fc.value.set_files(os.path.join(HIER, '..', '..', 'vscode-extension', 'loesungen', 'blinkly.elf')); x.wait_for_timeout(400); x.click('#start'); x.wait_for_timeout(1200)
        zeit = lambda: float(re.search(r'(\d+)[.,](\d+)', x.inner_text('#st-pill')).expand(r'\1.\2')); z = zeit(); teil_dazu(y, T5, 'LED9'); x.wait_for_timeout(300)
        ok('B ändert den zweiten Aufbau', speicher(x) == sorted([B + ':4', T5 + ':8']), speicher(x)); ok('die Simulation in A läuft dabei weiter', zeit() > z > 0.5, (z, zeit()))
        # schließen in B, in A verschwindet er und kommt nicht zurück
        y.bring_to_front(); k = next(a['key'] for a in y.evaluate(LISTE) if a['titel'] == T5); y.evaluate("k => window.acquireVsCodeApi().postMessage({ type: 'cmd', cmd: 'aufbauDelete', value: { key: k } })", k); y.wait_for_timeout(200); y.keyboard.press('Tab')
        y.evaluate("[...document.querySelectorAll('dialog[open] button')].find((b) => /^(Schließen|Close)$/.test(b.textContent.trim())).click()"); y.wait_for_timeout(400)
        x.bring_to_front(); x.click('#nav-lang'); x.wait_for_timeout(300); ok('in B geschlossen: auch in A weg', speicher(x) == [B + ':4'] and menue(x) == 1, (speicher(x), menue(x)))
        # gleichzeitig je einen neuen Aufbau
        x.evaluate("window.acquireVsCodeApi().postMessage({ type: 'cmd', cmd: 'aufbauNew' })"); y.evaluate("window.acquireVsCodeApi().postMessage({ type: 'cmd', cmd: 'aufbauNew' })"); x.wait_for_timeout(600)
        ok('zwei neue zugleich: beide da, eigene Schlüssel', len(speicher(x)) == 3 and len({a['key'] for a in x.evaluate(LISTE)}) == 3, speicher(x))
        x.reload(); x.wait_for_timeout(500); ok('nach dem Neuladen alle da', menue(x) == 3, menue(x))
        x.evaluate("localStorage.clear()"); cmd(x, 'lang', 'de'); cmd(x, 'lang', 'en'); ok('Speicher von Hand geleert: der offene Tab behält seine Aufbauten', menue(x) == 3 and len(speicher(x)) == 3, (menue(x), speicher(x)))
        ok('keine Fehler auf den Seiten', not errs, errs[:3]); c.close()
        for w in (320, 390, 700):
            g = b.new_context(viewport={'width': w, 'height': 780}).new_page(); g.goto(URL); g.wait_for_timeout(300); cmd(g, 'aufbauNew'); g.wait_for_timeout(300); breit = []
            for e in g.query_selector_all('#ae-tb button'):
                if e.is_visible(): e.hover(); g.wait_for_timeout(60); d = g.evaluate('document.documentElement.scrollWidth - innerWidth'); breit += [(e.get_attribute('data-tip'), d)] if d > 0 else []
            ok(f'{w} px: kein Tooltip ragt aus dem Fenster', not breit, breit); g.context.close()
        b.close()
print('FEHLER:', schlecht); sys.exit(1 if schlecht else 0)
