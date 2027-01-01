# Seit 0.37.0 heißt ELAM Machinula. Was Versionen bis 0.36.1 im Browser gemerkt haben (Schlüssel elam), muss da sein; .elam-Dateien öffnen sich.
#   python3 elam.py [chromium firefox webkit] [elam-0.36.1.html]   mit der alten Datei legt der Test den Speicher mit ihr selbst an, sonst wie sie
import json, os, shutil, sys, tempfile
from playwright.sync_api import sync_playwright
HIER = os.path.dirname(os.path.abspath(__file__)); NEU = os.path.join(HIER, '..', 'dist', 'machinula.html'); FX = os.path.join(HIER, '..', '..', 'vscode-extension', 'test', 'fixtures', 'elam')
ALT = next((os.path.abspath(a) for a in sys.argv[1:] if a.endswith('.html')), None); ARTEN = [a for a in sys.argv[1:] if not a.endswith('.html')] or ['chromium']
schlecht = 0
def ok(was, gut, mehr=''):
    global schlecht; schlecht += not gut; print('  ok    ' if gut else '  FEHLER', was, '' if gut else mehr)
def lege(von, nach): shutil.copy(von, nach + '~'); os.replace(nach + '~', nach)   # am Stück ersetzen: Firefox stürzt ab, wenn sich eine geöffnete Datei ändert
speicher = lambda g, k: g.evaluate("k => JSON.parse(localStorage.getItem(k) || 'null')", k)
namen = lambda g: g.evaluate("[...document.querySelectorAll('#scenario option')].filter(o => o.value.startsWith('aufbau:') && o.value !== 'aufbau:+').map(o => o.textContent)")
def oeffne(g, datei):
    with g.expect_file_chooser() as fc: g.evaluate("window.acquireVsCodeApi().postMessage({ type: 'cmd', cmd: 'aufbauOpen' })")
    fc.value.set_files(datei); g.wait_for_timeout(400)
with sync_playwright() as p:
    for art in ARTEN:
        print(art); ordner = tempfile.mkdtemp(); seite = os.path.join(ordner, 'seite.html'); profil = os.path.join(ordner, 'profil'); errs = []
        c = getattr(p, art).launch_persistent_context(profil, viewport={'width': 1280, 'height': 850}, accept_downloads=True); g = c.pages[0]; g.on('pageerror', lambda e: errs.append(str(e)))
        raum = open(os.path.join(FX, 'raum-0.36.1.elam'), encoding='utf8').read()
        if ALT:
            lege(ALT, seite); g.goto('file://' + seite); g.wait_for_timeout(400); oeffne(g, os.path.join(FX, 'raum-0.36.1.elam')); oeffne(g, os.path.join(FX, 'blinkly-0.36.1.elam')); g.click('#nav-lang'); g.wait_for_timeout(300)
        else:
            lege(NEU, seite); g.goto('file://' + seite); g.wait_for_timeout(500); g.evaluate("v => { localStorage.clear(); localStorage.setItem('elam', v); }", json.dumps({'lang': 'en', 'aufbau': [
                {'key': '(nicht gespeichert)/aufbau-raum.elam', 'text': raum, 'dirty': True}, {'key': '(nicht gespeichert)/aufbau-blinkly.elam', 'text': open(os.path.join(FX, 'blinkly-0.36.1.elam'), encoding='utf8').read(), 'dirty': False, 'lastFile': 'blinkly-0.36.1.elam'}]}))
        alt = speicher(g, 'elam'); ok('alter Speicher liegt vor', bool(alt) and len(alt['aufbau']) == 2 and alt['lang'] == 'en' and speicher(g, 'machinula') is None, alt)
        lege(NEU, seite); g.goto('file://' + seite); g.wait_for_timeout(500)
        titel = [json.loads(a['text'])['titel'] for a in alt['aufbau']]
        ok('beide Aufbauten im Menü', all(any(t in n for n in namen(g)) for t in titel), namen(g)); ok('Sprache übernommen', g.inner_text('#st-page h3') == 'Hi, I’m Machinula!', g.inner_text('#st-page h3'))
        g.select_option('#scenario', value=g.evaluate("[...document.querySelectorAll('#scenario option')].find(o => o.value.includes('raum')).value")); g.wait_for_timeout(300)
        ok('Aufbau gezeichnet', g.locator('#stage .ae-part').count() >= 5, g.locator('#stage .ae-part').count())
        # Speichern unter: neue Endung, neuer Schlüssel, Inhalt gleich
        with g.expect_download() as d: g.evaluate("window.acquireVsCodeApi().postMessage({ type: 'cmd', cmd: 'aufbauSaveAs', value: { key: document.querySelector('#scenario').value.slice(7) } })")
        t = json.load(open(d.value.path(), encoding='utf8')); r = json.loads(raum); ok('Speichern unter', d.value.suggested_filename.endswith('.machinula') and t.get('machinula') == 2 and 'elam' not in t and {k: v for k, v in t.items() if k != 'machinula'} == {k: v for k, v in r.items() if k != 'elam'}, d.value.suggested_filename)
        neu = speicher(g, 'machinula'); ok('steht im neuen Schlüssel', bool(neu) and len(neu['aufbau']) == 2 and neu['lang'] == 'en', neu); ok('alter Schlüssel bleibt', speicher(g, 'elam') == alt)
        # Ab jetzt zählt nur der neue: Ein geschlossener Aufbau kommt nicht zurück
        g.evaluate("window.acquireVsCodeApi().postMessage({ type: 'cmd', cmd: 'aufbauDelete', value: { key: document.querySelector('#scenario').value.slice(7) } })"); g.wait_for_timeout(200); g.get_by_role('button', name='Close', exact=True).last.click(); g.wait_for_timeout(200)
        g.reload(); g.wait_for_timeout(400); ok('geschlossener Aufbau bleibt zu', len(namen(g)) == 1, namen(g))
        oeffne(g, os.path.join(FX, 'raum-0.36.1.elam')); ok('.elam-Datei öffnen', len(namen(g)) == 2, namen(g))
        g.evaluate("localStorage.setItem('elam', '{kaputt'); localStorage.removeItem('machinula')"); g.reload(); g.wait_for_timeout(400); ok('beschädigter alter Speicher stört nicht', g.inner_text('#st-page h3') == 'Hallo, ich bin Machinula!')
        # andere Datei im selben Ordner, wie nach dem Entpacken der neuen Version
        g.evaluate("v => { localStorage.clear(); localStorage.setItem('elam', v); }", json.dumps(alt)); anders = os.path.join(ordner, 'machinula-neu.html'); lege(NEU, anders); g.goto('file://' + anders); g.wait_for_timeout(400)
        print('  Info   Datei mit anderem Namen sieht den Speicher:', 'ja' if len(namen(g)) == 2 else 'nein (der Browser trennt nach Dateien)')
        ok('keine Fehler', not errs, errs); c.close(); shutil.rmtree(ordner)
print(f'FEHLER: {schlecht}'); sys.exit(bool(schlecht))
