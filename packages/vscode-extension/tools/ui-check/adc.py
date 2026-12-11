# ADC-Szenen (seit 0.10.0) im Headless-Chromium: Wassertank und Dämmerungsschalter mit ADC-Lupe.
# Vorher: node tools/ui-check/gen.ts && node tools/ui-check/gen-adc.ts
import json, os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
data = json.load(open(os.path.join(OUT, 'adc-snaps.json')))
TK, DK = data['tank'], data['dusk']
errors, fails = [], []

def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

OVER = '''() => { const svg = document.querySelector('#stage svg'); const out = []; const s = svg.getBoundingClientRect();
  svg.querySelectorAll('text').forEach(t => { if (!t.textContent) return; const r = t.getBoundingClientRect();
    if (r.width && (r.left < s.left - 1 || r.right > s.right + 1 || r.bottom > s.bottom + 1)) out.push(t.textContent); }); return out; }'''
CLIP = '''() => { const svg = document.querySelector('#stage svg'); const out = [];
  const rects = [...svg.querySelectorAll('rect')].filter(r => r.getAttribute('fill') === '#10151f' && +r.getAttribute('width') === 112).map(r => r.getBoundingClientRect());
  svg.querySelectorAll('text').forEach(t => { const b = t.getBoundingClientRect(); const r = rects.find(r => b.top >= r.top - 1 && b.bottom <= r.bottom + 1 && b.left < r.right && b.right > r.left);
    if (r && (b.left < r.left - 0.5 || b.right > r.right + 0.5)) out.push(t.textContent); }); return out; }'''
# Texte der ADC-Lupe innerhalb ihres Rahmens (Rahmen: Strich #5fd4e0, Breite 450)
LUPE = '''() => { const svg = document.querySelector('#stage svg'); const box = [...svg.querySelectorAll('rect')].find(r => r.getAttribute('stroke') === '#5fd4e0' && +r.getAttribute('width') === 450);
  if (!box) return ['keine Lupe']; const B = box.getBoundingClientRect(); const out = [];
  svg.querySelectorAll('text').forEach(t => { if (!t.textContent) return; const b = t.getBoundingClientRect();
    if (b.left >= B.left - 2 && b.top >= B.top - 2 && b.left < B.right && b.top < B.bottom && (b.right > B.right + 0.5 || b.bottom > B.bottom + 0.5)) out.push(t.textContent); }); return out; }'''

with sync_playwright() as p:
    b = p.chromium.launch()
    for theme, width in (('dark', 1100), ('light', 1100), ('dark', 640)):
        tag = f'[{theme} {width}]'
        big = width > 800
        pg = b.new_page(viewport={'width': width, 'height': 1000})
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errors.append(m.text[:160]) if m.type in ('error', 'warning') else None)
        pg.goto('file://' + os.path.join(OUT, f'page_{theme}.html'))
        posted = lambda cmd: pg.evaluate('c => (window.__posted || []).filter(m => m.cmd === c).map(m => m.value)', cmd)
        feed = lambda s: (pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"adc.elf"}, "*")', s), pg.wait_for_timeout(120))
        svgtext = lambda: pg.text_content('#stage svg')
        groups = pg.eval_on_selector_all('#scenario optgroup', 'e => e.map(g => g.label)')
        check('ADC' in groups and groups.index('ADC') == groups.index('PWM') + 1, f'{tag} Menügruppe „ADC“ {groups}')

        # ================= Wassertank
        pg.select_option('#scenario', 'wassertank')
        check(posted('scene')[-1] == {'id': 'tank'}, f'{tag} Tank: sendet scene {posted("scene")[-1]}')
        check({'name': 'drain', 'value': 50} in posted('sceneParam'), f'{tag} Tank: sendet Schieber beim Öffnen')
        st = svgtext()
        check('PA0' in st and 'A0 · Sensor' in st and 'PA6' in st and 'D12 · Pumpe' in st, f'{tag} Tank: Pin-Schilder')
        check('ADC-Lupe' in st and 'ADC_IN0' in st, f'{tag} Tank: ADC-Lupe mit Kanal')
        feed(TK['ready'])
        check('noch keine Wandlung' in svgtext(), f'{tag} Tank: Lupe ohne Wandlung')
        feed(TK['real'])
        st = svgtext()
        x = TK['real']['adc']['last']['code']
        check(f'x = {x}' in st and 'n = 12 Bit' in st and '4096 Stufen: 0 … 4095' in st and '0,806 mV' in st, f'{tag} Tank: Lupe x = {x}, n, Stufen, U_LSB')
        check('· 4095 = ' in st and f'→ x = {x}' in st, f'{tag} Tank: Formel mit eingesetzten Zahlen')
        bits = pg.evaluate('''() => [...document.querySelectorAll('#stage svg text')].filter(t => /^[01]$/.test(t.textContent)).map(t => t.textContent).join('')''')
        check(bits == format(x, '012b'), f'{tag} Tank: Bitmuster {bits} = {format(x, "012b")}')
        check('Füllstand 19,5 %' in st and 'Pumpe aus' in st, f'{tag} Tank: Füllstand und Pumpe (echt)')
        if big: pg.locator('#stage').screenshot(path=os.path.join(OUT, f'tank_real_{theme}.png'))
        feed(TK['fill'])
        st = svgtext()
        check('Pumpe an' in st and 'Zulauf 5,0 %/s' in st, f'{tag} Tank: Pumpe läuft (echt, x ≥ 2048)')
        if big: pg.locator('#stage').screenshot(path=os.path.join(OUT, f'tank_fill_{theme}.png'))
        feed(TK['overflow'])
        check('⚠ Überlauf' in svgtext(), f'{tag} Tank: Überlauf angezeigt')
        if big: pg.locator('#view-parts').screenshot(path=os.path.join(OUT, f'tank_overflow_{theme}.png'))
        feed(TK['empty'])
        check('Tank leer' in svgtext(), f'{tag} Tank: leer')
        feed(TK['elf12'])
        st = svgtext()
        check('x = 819' in st and 'analogRead() liefert 819' in st and 'Füllstand 20,0 %' in st, f'{tag} Tank: echte ELF (analogRead, 12 Bit)')
        if big: pg.locator('#view-parts').screenshot(path=os.path.join(OUT, f'tank_elf12_{theme}.png'))
        feed(TK['read10'])
        check('analogRead() liefert ' + str(x >> 2) + ' (10 Bit)' in svgtext(), f'{tag} Tank: Rückgabe von analogRead bei 10 Bit')
        feed(TK['hw10'])
        st = svgtext()
        check('n = 10 Bit' in st and '1024 Stufen: 0 … 1023' in st and '3,223 mV' in st, f'{tag} Tank: Lupe bei 10 Bit')
        nb = pg.evaluate('''() => [...document.querySelectorAll('#stage svg text')].filter(t => /^[01]$/.test(t.textContent)).length''')
        check(nb == 10, f'{tag} Tank: 10 Kästchen bei 10 Bit ({nb})')
        check(not pg.evaluate(OVER), f'{tag} Tank: kein Text über den Bildrand {pg.evaluate(OVER)}')
        check(not pg.evaluate(CLIP), f'{tag} Tank: Text passt in Pin-Schild {pg.evaluate(CLIP)}')
        check(not pg.evaluate(LUPE), f'{tag} Tank: Text passt in die Lupe {pg.evaluate(LUPE)}')
        # Schieber
        pg.fill('#tank-drain', '80'); pg.dispatch_event('#tank-drain', 'input'); pg.wait_for_timeout(40)
        check(posted('sceneParam')[-1] == {'name': 'drain', 'value': 80}, f'{tag} Tank: Schieber sendet sceneParam {posted("sceneParam")[-1]}')
        check('80 %' in pg.inner_text('#scene-ui'), f'{tag} Tank: Schieber zeigt 80 %')
        pg.click('#info-d summary'); pg.wait_for_timeout(80)
        inf = pg.inner_text('#info')
        check('0 V = leer' in inf and '5 % je Sekunde' in inf and '3 % je Sekunde' in inf and 'U_e / U_VCC · (2^n − 1)' in inf and 'Was ausgewertet wird' not in inf, f'{tag} Tank: Beschreibung (Umwelt, Formel)')
        if theme == 'dark' and big: pg.locator('#info').screenshot(path=os.path.join(OUT, f'tank_info_{theme}.png'))
        pg.click('#info-d summary'); pg.wait_for_timeout(50)
        if not big: pg.screenshot(path=os.path.join(OUT, f'tank_narrow_{theme}.png'), full_page=True)

        # ================= Dämmerungsschalter
        pg.select_option('#scenario', 'daemmerung')
        check(posted('scene')[-1] == {'id': 'dusk'}, f'{tag} Dämmerung: sendet scene')
        sp = posted('sceneParam')
        check({'name': 'light', 'value': 80} in sp and {'name': 'auto', 'value': 0} in sp, f'{tag} Dämmerung: Startwerte gesendet')
        st = svgtext()
        check('PA0' in st and 'PA6' in st and 'D12 · Lampe' in st and 'Lichtsensor' in st, f'{tag} Dämmerung: Pin-Schilder, Sensor')
        feed(DK['bright'])
        check('Helligkeit 80 %' in svgtext() and 'Lampe aus' in svgtext(), f'{tag} Dämmerung: hell')
        if big: pg.locator('#stage').screenshot(path=os.path.join(OUT, f'dusk_bright_{theme}.png'))
        feed(DK['twilight'])
        if big: pg.locator('#stage').screenshot(path=os.path.join(OUT, f'dusk_twilight_{theme}.png'))
        feed(DK['dark'])
        st = svgtext()
        check('Helligkeit 8 %' in st and 'Lampe an' in st, f'{tag} Dämmerung: dunkel, Lampe an')
        if big: pg.locator('#view-parts').screenshot(path=os.path.join(OUT, f'dusk_dark_{theme}.png'))
        feed(DK['auto'])
        check('Tageslauf: 00:' in svgtext(), f'{tag} Dämmerung: Uhrzeit im Tageslauf')
        check(not pg.evaluate(OVER), f'{tag} Dämmerung: kein Text über den Bildrand {pg.evaluate(OVER)}')
        check(not pg.evaluate(CLIP), f'{tag} Dämmerung: Text passt in Pin-Schild {pg.evaluate(CLIP)}')
        check(not pg.evaluate(LUPE), f'{tag} Dämmerung: Text passt in die Lupe {pg.evaluate(LUPE)}')
        pg.check('#dusk-auto'); pg.wait_for_timeout(40)
        check(posted('sceneParam')[-1] == {'name': 'auto', 'value': 1} and pg.is_disabled('#dusk-light'), f'{tag} Dämmerung: Tageslauf an, Schieber gesperrt')
        pg.uncheck('#dusk-auto'); pg.wait_for_timeout(40)
        pg.fill('#dusk-light', '25'); pg.dispatch_event('#dusk-light', 'input'); pg.wait_for_timeout(40)
        check(posted('sceneParam')[-1] == {'name': 'light', 'value': 25}, f'{tag} Dämmerung: Schieber sendet light')
        pg.click('#info-d summary'); pg.wait_for_timeout(80)
        inf = pg.inner_text('#info')
        check('± 1 %' in inf and '60 s' in inf and 'Mittag (100 %)' in inf and 'vereinfacht' in inf.lower(), f'{tag} Dämmerung: Beschreibung')
        if theme == 'dark' and big: pg.locator('#info').screenshot(path=os.path.join(OUT, f'dusk_info_{theme}.png'))
        pg.click('#info-d summary'); pg.wait_for_timeout(50)
        if not big: pg.screenshot(path=os.path.join(OUT, f'dusk_narrow_{theme}.png'), full_page=True)
        # Chip-Ansicht: PA0 als ADC-Eingang
        feed(DK['dark'])
        pg.click('#nav-cpu'); pg.click('#sub-chip-btn'); pg.wait_for_timeout(80)
        ttl = pg.evaluate('''() => [...document.querySelectorAll('title')].map(t => t.textContent).filter(t => t.indexOf('· PA0 ·') >= 0)''')
        check(any('A/D-Wandler ADC_IN0' in t for t in ttl), f'{tag} Chip: PA0 „Analog · A/D-Wandler ADC_IN0“ {ttl}')
        if big and theme == 'dark': pg.locator('#view-chip').screenshot(path=os.path.join(OUT, f'dusk_chip_{theme}.png'))
        pg.click('#nav-sketch'); pg.wait_for_timeout(40)
        pg.select_option('#scenario', 'blinkly')
        check(posted('scene')[-1] == {'id': None}, f'{tag} Wechsel sendet scene=null')
        pg.close()
    b.close()

errors = [e for e in errors if 'favicon' not in e]
check(not errors, f'keine Konsolen-/CSP-Fehler: {errors[:5]}')
print('\n' + ('ALLE PRÜFUNGEN OK' if not fails else f'{len(fails)} FEHLER'))
