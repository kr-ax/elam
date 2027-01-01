"""Prüft den Rahmen der Oberfläche an der gebauten HTML-Datei: eine Taste für Start/Pause am festen Platz, Zeichnung füllt das Fenster,
   nichts rollt, Beschreibung als Blatt, Signale mit Namen, Versuchsaufbau (Menü ⋯, Prüfung, Strg+Z/Y/S).
   node build.mjs && python3 test/oberflaeche.py [Browser …]      (Vorgabe: chromium; möglich auch firefox webkit)"""
import json, os, re, sys, tempfile
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
URL = 'file://' + os.path.join(HERE, '..', 'dist', 'machinula.html')
LCD = os.path.join(HERE, '..', '..', '..', 'sketches', 'aufbau-lcd', 'aufbau.machinula')
KURZ = os.path.join(tempfile.mkdtemp(), 'kurz.machinula')   # LCD-Aufbau mit einem Kurzschluss an der Verteilerleiste
_d = json.load(open(LCD, encoding='utf8')); _d['draehte'].append(['V1:-', 'V1:+', 'rot', []]); json.dump(_d, open(KURZ, 'w', encoding='utf8'), ensure_ascii=False)

bad = 0
def ok(name, cond, info=''):
    global bad
    if not cond: bad += 1
    print(('  ok   ' if cond else '  FEHLER ') + name, '' if cond else info)

# Maßstab der Zeichnung und Anteil an der Arbeitsfläche; Rollweg der Seite
MASS = """() => { const svg = document.querySelector('#stage svg'), k = svg.getScreenCTM().a, vb = svg.viewBox.baseVal, m = document.getElementById('main').getBoundingClientRect();
  return { anteil: 100 * vb.width * k * vb.height * k / (m.width * (innerHeight - m.top)), hoch: vb.height * k, breit: vb.width * k, rollt: document.documentElement.scrollHeight - innerHeight, quer: document.documentElement.scrollWidth - innerWidth }; }"""

def seite(b, w, h, schema='light', touch=False):
    kw = dict(viewport={'width': w, 'height': h}, color_scheme=schema, has_touch=touch, accept_downloads=True)
    c = b.new_context(**kw); g = c.new_page(); g.errs = []
    g.on('pageerror', lambda e: g.errs.append(str(e))); g.on('console', lambda m: g.errs.append(m.text) if m.type == 'error' else None)
    g.goto(URL); g.wait_for_selector('#st-page'); return g
def loesung(g, sc):
    g.select_option('#scenario', sc); g.wait_for_timeout(100); g.click('#more-btn'); g.click('#solution'); g.wait_for_function("() => document.getElementById('st-word').textContent !== 'Kein Programm'"); g.wait_for_timeout(150)
def faelle(g): return g.evaluate("[...document.querySelectorAll('#scenario option')].map((o) => o.value).filter((v) => !v.startsWith('aufbau'))")

def ablauf(b):
    g = seite(b, 1366, 768); W = lambda: g.inner_text('#st-word'); x = []
    lage = lambda: x.append(round(g.locator('#start').bounding_box()['x']))
    ok('ohne Programm: keine Zustandsanzeige, Start gesperrt', not g.is_visible('#st-pill') and g.is_disabled('#start') and g.inner_text('#prog-name') == 'Programm wählen')
    g.click('.stthing[data-go=ampel]'); g.wait_for_timeout(150); blau = g.evaluate("getComputedStyle(document.getElementById('more-btn')).backgroundColor"); lage()
    ok('Lernsituation ohne Programm: „Programm wählen“ ist hervorgehoben', blau == 'rgb(0, 95, 184)', blau)
    g.click('#more-btn'); ok('Menü sagt „noch keins geladen“ statt „in PlatformIO bauen“', g.inner_text('#more-file') == 'noch keins geladen', g.inner_text('#more-file')); g.keyboard.press('Escape')
    loesung(g, 'ampel'); ok('geladen', W() == 'Neu geladen', W()); lage()
    g.click('#start'); g.wait_for_timeout(500); ok('▶ startet', W() == 'Läuft' and g.get_attribute('#start', 'aria-label') == 'Pause', W()); lage()
    g.click('#start'); g.wait_for_timeout(300); ok('dieselbe Taste hält an', W() == 'Angehalten' and g.get_attribute('#start', 'aria-label') == 'Start', W()); lage()
    g.click('#nav-timing'); g.wait_for_timeout(100); g.keyboard.press('Space'); g.wait_for_timeout(300); ok('Leertaste startet', W() == 'Läuft', W())
    g.keyboard.press('Space'); g.wait_for_timeout(300); ok('Leertaste hält an und rollt nicht', W() == 'Angehalten' and g.evaluate('scrollY') == 0, W())
    ok('Start/Pause steht immer am selben Platz', len(set(x)) == 1, x)
    y = {i: set() for i in ('nav-timing', 'nav-pins', 'nav-timer')}
    for v in faelle(g):
        g.select_option('#scenario', v)
        for i in y: y[i].add(round(g.locator('#' + i).bounding_box()['y']))
    ok('Signale, Pins und Timer stehen links immer am selben Platz', all(len(v) == 1 for v in y.values()), y)
    # Einzelheiten an der Zustandsanzeige
    loesung(g, 'ampel'); g.click('#start'); g.wait_for_timeout(600); g.click('#st-pill'); ok('Zyklen an der Zustandsanzeige', g.is_visible('#s-cycles') and g.inner_text('#s-cycles') != '–'); g.keyboard.press('Escape'); ok('Esc schließt sie', not g.is_visible('#s-cycles'))
    # Signale: nur nutzbare Bedienelemente
    g.click('#nav-timing'); g.wait_for_timeout(300); ok('Signale: nur nutzbare Bedienelemente', not any(g.is_visible(q) for q in ('#t-dec', '#t-pos', '#t-prev')))
    g.click('#t-live'); g.wait_for_timeout(200); ok('angehaltene Anzeige: Schieber da', g.is_visible('#t-pos')); g.click('#t-live')
    # Konsole leert sich beim Wechsel
    loesung(g, 'wetterstation-mqtt'); g.click('#start'); g.wait_for_function("() => /Zeichen/.test(document.getElementById('con-info').textContent)", timeout=15000)
    g.select_option('#scenario', 'ampel'); g.wait_for_timeout(300); ok('Konsole ist nach dem Wechsel leer', g.inner_text('#con-info') == '' and g.evaluate("document.getElementById('con-out').textContent") == '')
    # Beschreibung neben der Zeichnung, Konsole darunter
    loesung(g, 'wassertank'); g.click('#nav-sketch'); g.click('#info-btn'); g.wait_for_timeout(300); a = g.locator('#info').bounding_box(); s = g.locator('#stage-box').bounding_box()
    ok('Beschreibung steht neben der Zeichnung', s['x'] + s['width'] <= a['x'] + 1, (s, a)); g.keyboard.press('Escape'); g.wait_for_timeout(200); ok('Esc schließt die Beschreibung', not g.is_visible('#info'))
    h0 = g.locator('#stage-box').bounding_box()['height']; g.click('#con-tog'); g.wait_for_timeout(300); r = g.locator('#con-out').bounding_box()
    ok('Konsole offen: die Zeichnung macht Platz', g.locator('#stage-box').bounding_box()['height'] < h0 - 150 and r['y'] + r['height'] <= 768, r); g.click('#con-tog')
    ok('keine Fehlermeldungen', not g.errs, g.errs[:3]); g.context.close()

def groesse(b):
    for w, h, touch, mindest in ((1366, 768, False, 37), (1920, 1080, False, 30), (1000, 640, False, 40), (1180, 820, True, 0), (820, 1180, True, 0)):
        g = seite(b, w, h, 'dark' if touch else 'light', touch); rollt, quer, klein, namen = [], [], [], []
        for v in faelle(g):
            loesung(g, v); g.click('#nav-sketch'); g.click('#start'); g.wait_for_timeout(250); m = g.evaluate(MASS)
            if m['rollt'] > 0: rollt.append((v, m['rollt']))
            if m['quer'] > 0: quer.append((v, m['quer']))
            if m['anteil'] < mindest: klein.append((v, round(m['anteil'])))
            if w == 1366:   # jede Zeile in „Signale“ trägt einen Namen, das Diagramm passt ins Fenster
                g.wait_for_timeout(700); g.click('#nav-timing'); g.wait_for_timeout(250); namen += [(v, t) for t in g.evaluate("[...document.querySelectorAll('svg.timing text.tl')].map((t) => t.textContent)") if re.fullmatch(r'P[A-F]\d+', t)]
                u = g.locator('#timing').bounding_box()
                if u['y'] + u['height'] > h: rollt.append((v, 'Signale'))
        ok(f'{w}×{h}: nichts rollt', not rollt, rollt); ok(f'{w}×{h}: nichts ist zu breit', not quer, quer); ok(f'{w}×{h}: Zeichnung füllt das Fenster', not klein, klein)
        if w == 1366: ok('Signale: jede Zeile hat einen Namen', not namen, namen)
        ok(f'{w}×{h}: keine Fehlermeldungen', not g.errs, g.errs[:3]); g.context.close()
    g = seite(b, 1920, 1080); loesung(g, 'markise'); g.click('#focus-btn'); g.wait_for_timeout(400); m = g.evaluate(MASS); ok('Fokus: Zeichnung füllt den Schirm', m['hoch'] > 900 and m['rollt'] <= 0, m)
    g.click('#f-start'); g.wait_for_timeout(300); ok('Fokus: eine Taste für Start und Pause', g.inner_text('#st-word') == 'Läuft' and not g.is_visible('#f-pause')); g.context.close()

def geteilt(b):
    # untereinander (unter 1000 px, z. B. neben dem Code): beide Hälften im Fenster, die Zeichnung behält ihre Größe
    for sc in ('ampel', 'ampel-schleife', 'aufbau'):
        g = seite(b, 860, 800)
        if sc == 'aufbau': g.click('.stthing[data-go=aufbau]'); g.wait_for_timeout(400); g.click('.ae-editbtn'); g.wait_for_timeout(300)   # Bearbeiten beenden: ohne Bibliothek
        else: loesung(g, sc); g.click('#start')
        g.click('#split-btn'); g.click('[data-split=timing]'); g.wait_for_timeout(900)
        mass = lambda: g.evaluate("(() => { const r = document.getElementById('stage-box').getBoundingClientRect(), m = document.getElementById('main').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), Math.round(m.width), Math.round(document.getElementById('timing').getBoundingClientRect().bottom), document.documentElement.scrollHeight - innerHeight]; })()")
        a = mass()
        for _ in range(3): g.evaluate("window.dispatchEvent(new Event('resize'))"); g.wait_for_timeout(120)
        z = mass(); ok(f'geteilt untereinander, {sc}: Größe bleibt', a[:2] == z[:2] and z[0] > z[2] - 40, (a, z)); ok(f'geteilt untereinander, {sc}: beides im Fenster', z[3] <= 800 and z[4] <= 0, z); g.context.close()

def aufbau(b):
    g = seite(b, 1366, 768); g.click('.stthing[data-go=aufbau]'); g.wait_for_timeout(500)
    mem = lambda: [json.loads(m['text']) for m in json.loads(g.evaluate("localStorage.getItem('machinula')")).get('aufbau', [])]
    rollt = lambda: g.evaluate('document.documentElement.scrollHeight - innerHeight'); bar = lambda: g.locator('.foot > .ae-bar').first; offen = lambda: bar().evaluate('(e) => e.open')
    def laden(f):
        g.click('.ae-docbtn')
        with g.expect_file_chooser() as fc: g.click('#ae-ctx .ae-openbtn')
        fc.value.set_files(f); g.wait_for_timeout(700)
    n = len(mem()[0]['bauteile']); t = g.locator('.ae-tile[data-typ=led]').bounding_box(); st = g.locator('#stage').bounding_box()
    g.mouse.move(t['x'] + 30, t['y'] + 30); g.mouse.down(); g.mouse.move(st['x'] + st['width'] * 0.8, st['y'] + 200, steps=8); g.mouse.up(); g.wait_for_timeout(300); z = lambda: len(mem()[0]['bauteile'])
    ok('Bauteil hineinziehen', z() == n + 1, z())
    ok('Werkzeugleiste am Bauteil: eine Zeile', g.evaluate("Math.max(...[...document.querySelectorAll('#ae-ftb span')].map((e) => e.offsetHeight))") < 24, g.evaluate("[...document.querySelectorAll('#ae-ftb span')].map((e) => e.offsetHeight)"))
    g.keyboard.press('Control+z'); g.wait_for_timeout(250); ok('Strg+Z macht rückgängig', z() == n, z())
    g.keyboard.press('Control+y'); g.wait_for_timeout(250); ok('Strg+Y wiederholt', z() == n + 1, z())
    g.keyboard.press('Control+z'); g.wait_for_timeout(200); g.keyboard.press('Control+Shift+z'); g.wait_for_timeout(250); ok('Strg+Umschalt+Z wiederholt auch', z() == n + 1, z())
    g.keyboard.press('Control+z'); g.wait_for_timeout(200); g.click('#ae-tb button[data-tip^="Beschriftung"]'); g.mouse.click(st['x'] + st['width'] * 0.7, st['y'] + 60); g.wait_for_timeout(300); g.keyboard.press('Escape'); g.keyboard.press('Escape'); g.keyboard.press('Control+y'); g.wait_for_timeout(250)
    ok('eine neue Änderung leert das Wiederholen', z() == n and len(mem()[0]['texte']) == 1, (z(), mem()[0]['texte']))
    ok('ungespeichert: Taste „Speichern …“', 'Speichern' in g.inner_text('#ae-tb button.ae-unsaved'))
    with g.expect_download() as d: g.keyboard.press('Control+s')
    g.wait_for_timeout(300); ok('Strg+S speichert', d.value.suggested_filename.endswith('.machinula') and 'gespeichert' in g.inner_text('#ae-tb span.ae-unsaved'), d.value.suggested_filename)
    # Name ändern und ohne Verlassen des Feldes speichern
    g.click('.ae-docbtn'); g.locator('#ae-ctx input').first.fill('Neuer Name')
    with g.expect_download() as d: g.keyboard.press('Control+s')
    ok('Strg+S übernimmt eine offene Eingabe', json.load(open(d.value.path(), encoding='utf8'))['titel'] == 'Neuer Name'); g.keyboard.press('Escape'); g.wait_for_timeout(200)
    laden(LCD); ok('Öffnen über ⋯', 'LCD' in g.evaluate("document.querySelector('#scenario').selectedOptions[0].textContent")); ok('in Ordnung: Prüfung zu, nichts rollt', not offen() and rollt() <= 0, rollt())
    laden(KURZ); r = bar().bounding_box(); ok('Kurzschluss klappt auf und steht ganz im Fenster', offen() and r['y'] + r['height'] <= 768 and 'So behebst du es' in bar().inner_text() and rollt() <= 0, (r, rollt()))
    bar().locator('summary').click(); g.wait_for_timeout(150); g.click('#ae-tb button[data-tip^="Beschriftung"]'); st = g.locator('#stage').bounding_box(); g.mouse.click(st['x'] + st['width'] * 0.8, st['y'] + 60); g.wait_for_timeout(400); g.keyboard.press('Escape'); g.keyboard.press('Escape')
    ok('von Hand zugeklappt: bleibt nach einer Änderung zu', not offen() and 'has-f' in bar().get_attribute('class'))
    laden(LCD); laden(KURZ); ok('neuer Fehler klappt wieder auf', offen())
    for q in ('.foot summary:has-text("Pins live")', '.foot summary:has-text("Beschreibung")', '#con-tog'):
        g.locator(q).first.click(); g.wait_for_timeout(250); ok('aufgeklappt, nichts rollt: ' + q, rollt() <= 0 or g.locator('#stage').bounding_box()['height'] <= 241, rollt()); g.locator(q).first.click(); g.wait_for_timeout(150)
    # helles Design: Vorgabefarbe neuer Beschriftungen ist lesbar
    f = g.evaluate("getComputedStyle(document.querySelector('#stage text.ae-hell')).fill"); ok('helle Beschriftung ist im hellen Design dunkel', f == 'rgb(31, 41, 55)', f)
    g.select_option('#scenario', 'ampel'); g.wait_for_timeout(300); ok('Prüfung verschwindet bei der Lernsituation', g.locator('.ae-bar').count() == 0)
    ok('keine Fehlermeldungen', not g.errs, g.errs[:3]); g.context.close()

with sync_playwright() as p:
    for name in sys.argv[1:] or ['chromium']:
        print(name); b = getattr(p, name).launch(); ablauf(b); aufbau(b); geteilt(b); groesse(b); b.close()
print('alles bestanden' if not bad else f'{bad} Fehler'); sys.exit(1 if bad else 0)
