# Kinosaal mit dimmbarem Licht (seit 0.33.0): Zeichnung, Taster (Maus, Leertaste, Loslassen außerhalb), Helligkeit und Film aus dem
# Snapshot, D/A-Wandler bei 8, 12, 16 und 32 Bit, „Signale“ mit PWM und U_a, Lücke statt erfundener Pegel, wenn der Verlauf einer
# schnellen PWM verworfen ist.
# Aufruf: node tools/ui-check/gen.ts /tmp/m0-ui && node tools/ui-check/gen-cinema.ts /tmp/m0-ui && M0_UI=/tmp/m0-ui python3 tools/ui-check/cinema.py
import json, os, re, sys, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
D = json.load(open(os.path.join(OUT, 'cinema-snaps.json')))
errors, fails = [], []

def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

with sync_playwright() as p:
    b = p.chromium.launch()
    for theme, width in (('dark', 1280), ('light', 1280), ('dark', 560)):
        tag = f'[{theme} {width}]'
        pg = b.new_page(viewport={'width': width, 'height': 900})
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errors.append(m.text[:160]) if m.type == 'error' else None)
        pg.goto('file://' + os.path.join(OUT, f'page_{theme}.html'))
        feed = lambda s: (pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"firmware.elf", speedValue:"1"}, "*")', s), pg.wait_for_timeout(120))
        posted = lambda c: pg.evaluate('c => (window.__posted || []).filter(m => m.cmd === c).map(m => m.value)', c)
        shot = lambda n: pg.locator('#stage-box').screenshot(path=os.path.join(OUT, f'cinema_{n}_{theme}_{width}.png'))
        pg.select_option('#scenario', 'kinosaal'); pg.wait_for_timeout(100)
        check(posted('scene')[-1] == {'id': 'cinema'}, f'{tag} Szene cinema bestellt')
        check(pg.eval_on_selector_all('#scenario optgroup[label="DAC"] option', 'e => e.map(x => x.textContent)') == ['Kinosaal mit dimmbarem Licht (DAC)'], f'{tag} Gruppe DAC')
        text = lambda: pg.inner_text('#stage')
        bits = lambda: ''.join(pg.evaluate("""() => [...document.querySelectorAll('#stage .dacbit')].filter(r => r.getAttribute('visibility') === 'visible').map(r => r.nextElementSibling.textContent)"""))
        # Deckkraft der Verdunkelung, sichtbare Bilder auf der Leinwand
        dark = lambda: pg.evaluate("""() => +[...document.querySelectorAll('#stage rect')].find(e => e.getAttribute('fill') === '#04060c').getAttribute('opacity')""")
        vis = lambda w: pg.evaluate("""w => { const t = [...document.querySelectorAll('#stage text')].find(e => e.textContent === 'Machinula auf dem Mond').parentNode; return (w === 'still' ? t : t.nextElementSibling).getAttribute('visibility') === 'visible'; }""", w)
        hop = lambda: pg.evaluate("""() => { const t = [...document.querySelectorAll('#stage text')].find(e => e.textContent === 'Machinula auf dem Mond').parentNode.nextElementSibling; return t.lastElementChild.getAttribute('transform'); }""")
        feed(D['start'])
        check(D['start']['scene']['x'] == 4095 and '4095' in text() and '3,30 V' in text(), f'{tag} Start: D/A-Wandler springt sofort auf 4095')
        feed(D['hell']); t = text()
        for w in ('Vorführraum', 'PA10', 'Film ab', 'PB3', 'Licht an', 'PA5', 'DAC', 'D/A-Wandler', '12 Bit', 'RC', 'Dimmer', '0 … 3,3 V', '100 %'): check(w in t, f'{tag} Text „{w}“')
        check(bits() == '1' * 12 and dark() < .01 and vis('still') and not vis('film'), f'{tag} hell: Bitmuster, Standbild')
        shot('1_hell')
        # Taster mit der Maus, auch Loslassen neben der Taste
        btn = pg.locator('#stage g.btn'); check(btn.count() == 2, f'{tag} zwei Taster')
        for i, (name, label) in enumerate((('film', 'Film ab'), ('light', 'Licht an'))):
            check(btn.nth(i).get_attribute('aria-label') == f'{label} (gedrückt halten, auch Leertaste)', f'{tag} {label}: Name für Screenreader')
            box = btn.nth(i).bounding_box(); n = len(posted('sceneParam'))
            pg.mouse.move(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2); pg.mouse.down(); pg.mouse.move(5, 5); pg.mouse.up()
            check(posted('sceneParam')[n:] == [{'name': name, 'value': 1}, {'name': name, 'value': 0}], f'{tag} {label}: Maus, neben der Taste losgelassen')
            btn.nth(i).focus(); n = len(posted('sceneParam')); pg.keyboard.down(' '); pg.keyboard.down(' '); pg.keyboard.up(' ')
            check(posted('sceneParam')[n:] == [{'name': name, 'value': 1}, {'name': name, 'value': 0}], f'{tag} {label}: Leertaste, Wiederholung zählt nicht')
            n = len(posted('sceneParam')); pg.keyboard.down(' '); btn.nth(i).evaluate('e => e.blur()'); pg.keyboard.up(' ')
            check(posted('sceneParam')[n:] == [{'name': name, 'value': 1}, {'name': name, 'value': 0}], f'{tag} {label}: Fokus verloren = losgelassen')
        face = lambda i: btn.nth(i).locator('circle').nth(1).get_attribute('fill')
        up = [face(0), face(1)]; feed(D['taster']); check(face(0) != up[0] and face(1) == up[1], f'{tag} gedrückter Taster wird dunkler')
        s = D['halb']['scene']; feed(D['halb']); t = text()
        check(f"{round(s['light'] * 100)} %" in t and str(s['x']) in t and bits() == format(s['x'], '012b') and .1 < dark() < .6, f'{tag} halb: {s["x"]}, {bits()}, {round(s["light"] * 100)} %')
        shot('2_halb')
        feed(D['film']); a = hop()
        check(vis('film') and not vis('still') and dark() > .89 and '0,00 V' in text() and bits() == '0' * 12, f'{tag} dunkel: Film läuft')
        shot('3_film')
        feed(D['film2']); check(hop() != a, f'{tag} Film bewegt sich mit der simulierten Zeit')
        # andere Auflösungen: 8 Bit, 16 Bit ohne eindeutigen Wert, 32 Bit ohne Kästchen; ganze Zeichnung bleibt im Kasten
        for n, x, exact in ((8, 200, True), (16, 40000, False), (32, 123456, False)):
            z = json.loads(json.dumps(D['halb'])); z['scene'].update(bits=n, x=x, exact=exact); feed(z)
            check(bits() == ('' if n > 16 else format(x, f'0{n}b')) and (('≈ ' if not exact else '') + str(x)) in text() and f'{n} Bit' in text(), f'{tag} {n} Bit: {bits()}')
            r = pg.evaluate("""() => Math.max(0, ...[...document.querySelectorAll('#stage .dacbit')].filter(e => e.getAttribute('visibility') === 'visible').map(e => +e.getAttribute('x') + +e.getAttribute('width')))""")
            check(r <= 1076.5, f'{tag} {n} Bit: Kästchen im Rahmen')
        # Signale: PWM und U_a, lange nach dem Start geöffnet
        s = D['signale']; ev = s['timing']['events']; feed(s); pg.click('#nav-timing'); pg.wait_for_timeout(80); feed(s)
        lab = pg.eval_on_selector_all('svg.timing text.tl', 'e => e.map(x => x.textContent)')
        check(lab == ['PA5 · DAC', 'U_a · nach RC-Glied', 'PA10 · Film', 'PB3 · Licht'], f'{tag} Zeilen {lab}')
        check(s['timing']['lost'].keys() == {'PA5'}, f'{tag} nur die PWM hat Wechsel verloren: {s["timing"]["lost"]}')
        pg.select_option('#t-win', '20'); pg.wait_for_timeout(150)
        rows = pg.evaluate("""() => [...document.querySelectorAll('svg.timing path.tw')].map(e => [e.getAttribute('stroke'), e.getAttribute('d')])""")
        t1 = s['simSeconds']; t0 = t1 - 20
        cuts = lambda pin: len([e for e in ev if e[2] == pin and t0 < e[1] / 48e6 <= t1])
        steps = lambda d: len(re.findall(r'L([\d.]+) ([\d.]+) L\1 (?!\2)', d))
        check([steps(rows[2][1]), steps(rows[3][1])] == [cuts('PA10'), cuts('PB3')] and cuts('PA10') == cuts('PB3') == 2, f'{tag} alle Wechsel der Taster sichtbar: {cuts("PA10")}, {cuts("PB3")}')
        start = lambda d: float(re.match(r'M([\d.]+)', d)[1])
        check(start(rows[0][1]) > start(rows[2][1]) + 40, f'{tag} PWM: Lücke, wo der Verlauf fehlt')
        check(rows[1][0] == '#f472b6' and abs(start(rows[1][1]) - start(rows[2][1])) < 2, f'{tag} U_a über das ganze Fenster')
        xs = [float(x) for x in re.findall(r'[ML]([\d.]+)', rows[1][1])]; check(xs == sorted(xs), f'{tag} U_a läuft nur nach rechts')
        pg.locator('svg.timing').screenshot(path=os.path.join(OUT, f'cinema_4_signale_{theme}_{width}.png'))
        # noch einmal schließen und öffnen: keine zweite Lücke, kein doppelter Verlauf
        pg.click('#nav-sketch'); feed(s); pg.click('#nav-timing'); feed(s); pg.wait_for_timeout(100)
        again = pg.evaluate("""() => [...document.querySelectorAll('svg.timing path.tw')].map(e => [e.getAttribute('stroke'), e.getAttribute('d')])""")
        check(again == rows, f'{tag} erneut geöffnet: gleiches Bild')
        pg.close()
    b.close()
print('Seitenfehler:', errors[:5])
print('FEHLER:', len(fails) + len(errors)); sys.exit(1 if fails or errors else 0)
