# Bilder für das Handbuch (seit 0.18.0): helles Theme, 950 px breit, doppelte Auflösung, orange Nummern.
# Vorher: node tools/ui-check/gen.ts D && node tools/ui-check/gen-{adc,timing,nav,timer,weather,aufbau,555,pk,uhr,hb,hbspi}.ts D
# Aufruf: M0_UI=D python3 tools/ui-check/hb-shots.py ZIELORDNER
import json, os, sys, tempfile
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFont

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
DST = sys.argv[1] if len(sys.argv) > 1 else os.path.join(OUT, 'hb')
os.makedirs(DST, exist_ok=True)
J = lambda n: json.load(open(os.path.join(OUT, n)))
HB, TS, SN, NV, TM, WX, AU, PK = J('hb-snaps.json'), J('timing-snaps.json'), J('snaps.json'), J('nav-snaps.json'), J('timer-snaps.json'), J('weather-snaps.json'), J('aufbau-data.json'), J('pk-data.json')
OR = (232, 98, 20)
FONT = next((f for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf') if os.path.exists(f)), None)
errors = []
SOL = ['blinkly', 'ampel', 'wassertank', 'bahnuebergang', 'wetterstation-mqtt']

def annotate(path, marks, clip=None, scale=2):
    im = Image.open(path).convert('RGB')
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype(FONT, 26) if FONT else ImageFont.load_default()
    ox, oy = (clip['x'], clip['y']) if clip else (0, 0)
    for box, num, side in marks:
        if box is None:
            print('  fehlt: Markierung', num); continue
        if side in ('u', 'a'):
            cx = (box['x'] - ox + box['width'] / 2) * scale
            cy = (box['y'] - oy + box['height']) * scale + 30 if side == 'u' else (box['y'] - oy) * scale - 28
            d.ellipse([cx - 17, cy - 17, cx + 17, cy + 17], fill=OR, outline='white', width=3)
            d.text((cx, cy + 1), str(num), fill='white', font=ImageFont.truetype(FONT, 22 if num < 10 else 18), anchor='mm'); continue
        x0, y0 = (box['x'] - ox) * scale - 4, (box['y'] - oy) * scale - 4
        x1, y1 = x0 + box['width'] * scale + 8, y0 + box['height'] * scale + 8
        d.rounded_rectangle([x0, y0, x1, y1], radius=8, outline=OR, width=4)
        r = 19
        cx, cy = {'l': (x0 - r - 22, (y0 + y1) / 2), 'r': (x1 + r + 22, (y0 + y1) / 2), 't': ((x0 + x1) / 2, y0 - r - 20),
                  'b': ((x0 + x1) / 2, y1 + r + 20), 'tl': (x0 + r + 6, y0 - r - 18), 'tr': (x1 - r - 6, y0 - r - 18),
                  'bl': (x0 + r + 6, y1 + r + 18), 'br': (x1 - r - 6, y1 + r + 18), 'in': (x1 - r - 10, y0 + r + 10)}[side]
        cx = min(max(cx, r + 2), im.width - r - 2); cy = min(max(cy, r + 2), im.height - r - 2)
        if side != 'in':
            tx = min(max(cx, x0), x1); ty = min(max(cy, y0), y1)
            d.line([cx, cy, tx, ty], fill=OR, width=4)
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=OR, outline='white', width=3)
        d.text((cx, cy + 1), str(num), fill='white', font=f if num < 10 else ImageFont.truetype(FONT, 20), anchor='mm')
    im.save(path)

def new(page='page_light.html', w=950, h=1000):
    pg = B.new_page(viewport={'width': w, 'height': h}, device_scale_factor=2)
    pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    pg.on('console', lambda m: errors.append(m.text[:160]) if m.type == 'error' else None)
    pg.goto('file://' + os.path.join(OUT, page))
    return pg

def state(pg, s, f='.pio/build/nucleo/firmware.elf', sv='1'):
    pg.evaluate('a => window.postMessage({type:"state", snapshot:a[0], file:a[1], ownFile:a[1], ownAuto:true, speedValue:a[2], solutions:a[3]}, "*")', [s, f, sv, SOL])

def pbx(pg, loc):
    for _ in range(10):
        try:
            b = loc.bounding_box(timeout=1000)
        except Exception:
            b = None
        if b:
            sx, sy = pg.evaluate('[scrollX, scrollY]')
            return {'x': b['x'] + sx, 'y': b['y'] + sy, 'width': b['width'], 'height': b['height']}
        pg.wait_for_timeout(100)
    return None

def bb(pg, sel, n=0):
    loc = pg.locator(sel)
    return pbx(pg, loc.nth(n)) if loc.count() > n else None

def union(*bs):
    bs = [b for b in bs if b]
    x0 = min(b['x'] for b in bs); y0 = min(b['y'] for b in bs)
    x1 = max(b['x'] + b['width'] for b in bs); y1 = max(b['y'] + b['height'] for b in bs)
    return {'x': x0, 'y': y0, 'width': x1 - x0, 'height': y1 - y0}

def shot(pg, name, marks=(), clip=None, full=True, move=True, vp=False):
    p = os.path.join(DST, name + '.png')
    pg.wait_for_timeout(150)
    if move: pg.mouse.move(1, 1); pg.evaluate('() => document.activeElement && document.activeElement.blur()'); pg.wait_for_timeout(250)
    if clip: pg.screenshot(path=p, clip=clip, full_page=not vp)
    else: pg.screenshot(path=p, full_page=full)
    annotate(p, marks, clip)
    print('ok  ', name)

with sync_playwright() as P:
    B = P.chromium.launch(args=['--lang=de-DE'], env={**os.environ, 'LANGUAGE': 'de', 'LANG': 'de_DE.UTF-8'})   # Datumsfeld deutsch

    # Abb. 1: Startseite (seit 0.24.0 mit offener Sprechblase und Nummern)
    pg = new('page_start_light.html', 1150, 700)
    state(pg, HB['tank'][-1]); pg.click('#st-go'); pg.wait_for_timeout(200)
    e = bb(pg, '#st-page .stelam')
    shot(pg, 'abb01_start', [(bb(pg, '#st-page .toolsw'), 1, 'r'), (bb(pg, '#st-go'), 2, 'r'), (bb(pg, '#st-bub'), 3, 'r'), (bb(pg, '#st-page [data-go="ampel"]'), 4, 't'), (bb(pg, '#st-page [data-go="aufbau"]'), 5, 't')],
        clip={'x': 0, 'y': 0, 'width': 1150, 'height': min(700, e['y'] + e['height'] + 24)})

    # Abb. 2: Lernsituation Wassertank
    pg = new(w=1150, h=1000)
    pg.select_option('#scenario', 'wassertank')
    for s in HB['tank']: state(pg, s)
    pg.wait_for_timeout(300)
    shot(pg, 'abb02_lernsituation', [
        (bb(pg, '.seg'), 1, 'b'), (bb(pg, '#scenario'), 2, 'b'), (bb(pg, '#st-pill'), 3, 'b'), (bb(pg, '#more-btn'), 4, 'b'), (bb(pg, '#focus-btn'), 5, 'b'),
        (bb(pg, '#side'), 6, 'in'), (bb(pg, '#stage-box'), 7, 'in'), (bb(pg, '#scene-ui'), 8, 'r'),
        (bb(pg, '#info'), 9, 'l'), (union(bb(pg, '#con-wrap'), bb(pg, '#sim-det')), 10, 'r')], clip={'x': 0, 'y': 0, 'width': 1150, 'height': 800})   # seit 0.20.0: Konsole + Details
    # Programm-Menü offen (seit 0.18.2; bis 0.18.1 Menü „Tempo ▾“)
    pg.click('#more-btn'); pg.wait_for_timeout(150)
    m = bb(pg, '#more-menu')
    u = union(bb(pg, '#hx-more'), m); shot(pg, 'abb02b_mehr', [], clip={'x': u['x'] - 12, 'y': u['y'] - 12, 'width': u['width'] + 24, 'height': u['height'] + 24}, move=False)
    pg.keyboard.press('Escape')

    # Abb. 3: Signale Ampel
    pg = new(w=950, h=760)
    pg.select_option('#scenario', 'ampel')
    pg.click('#nav-timing')
    for s in TS: state(pg, s, 'ampel.elf', '20')
    pg.wait_for_timeout(250)
    b6 = bb(pg, 'svg.timing text.tl', 1); pg.mouse.click(b6['x'] + 10, b6['y'] + b6['height'] / 2); pg.click('#t-last'); pg.wait_for_timeout(200)
    shot(pg, 'abb03_signale', [
        (bb(pg, '#t-win'), 1, 'b'), (bb(pg, '#t-last'), 2, 'b'), (bb(pg, '#t-live'), 3, 'b'), (bb(pg, 'label:has(#t-dec)') or bb(pg, '#t-dec'), 4, 'b'),
        (bb(pg, 'svg.timing text.tl', 1), 5, 'l'), (bb(pg, 'svg.timing'), 6, 'in')],   # seit 0.20.0 ohne Infozeile
        clip={'x': 0, 'y': 0, 'width': 950, 'height': bb(pg, 'svg.timing')['y'] + bb(pg, 'svg.timing')['height'] + 50})
    # Abb. 5: Cursor (seit 0.20.0 neu: Zeiten stehen im Diagramm statt in der Infozeile)
    sv = bb(pg, 'svg.timing'); pg.mouse.click(sv['x'] + sv['width'] * 0.78, b6['y'] + b6['height'] / 2 + 4); pg.wait_for_timeout(150)
    pg.click('#t-last'); pg.wait_for_timeout(200)
    shot(pg, 'abb04_cursor', [(bb(pg, 'svg.timing path.tzmf'), 1, 'r'), (bb(pg, 'svg.timing text.tzmt'), 2, 'b'),
        (bb(pg, 'svg.timing text.tmkt'), 3, 'r'), (union(bb(pg, '#t-prev'), bb(pg, '#t-next')), 4, 'b')],
        clip={'x': 0, 'y': 0, 'width': 950, 'height': bb(pg, 'svg.timing')['y'] + bb(pg, 'svg.timing')['height'] + 50})

    # Abb. 5: Pins (Blinkly)
    pg = new(h=1000)
    pg.select_option('#scenario', 'blinkly')
    state(pg, SN['blink']); pg.click('#nav-pins'); pg.evaluate("n => chipSelect(n)", 'PA5'); state(pg, SN['blink']); pg.wait_for_timeout(200)
    shot(pg, 'abb05_pins', [(bb(pg, '#nav-pins'), 1, 'r'), (pbx(pg, pg.locator('#chip text', has_text='PA5').first), 2, 'b'),
        (bb(pg, '#pdet'), 3, 'in')], clip={'x': 0, 'y': 0, 'width': 950, 'height': 760})

    # Abb. 6–8: Prozessor (Blinkly angehalten)
    def cpu(d, sub):
        pg = new(h=1000)
        pg.select_option('#scenario', 'blinkly')
        pg.evaluate('m => window.postMessage(m, "*")', {'type': 'functions', 'functions': d['functions']})
        state(pg, d['snap'], 'blinkly.elf')
        pg.click('#nav-cpu'); pg.click('#sub-%s-btn' % sub)
        pg.evaluate('m => window.postMessage(m, "*")', {'type': 'listing', 'listing': d['listing'], 'address': None})
        state(pg, d['snap'], 'blinkly.elf'); pg.wait_for_timeout(250)
        return pg
    pg = cpu(HB['loop'], 'code')
    shot(pg, 'abb06_assembler', [(bb(pg, 'label:has(#dbg-on)'), 1, 't'), (bb(pg, '#step'), 2, 't'), (bb(pg, '#stepover'), 3, 't'),
        (bb(pg, '#listing .ln.bp .g'), 4, 'l'), (bb(pg, '#listing .ln.pc'), 5, 'r'), (bb(pg, '#regs'), 6, 'l')], clip={'x': 0, 'y': 0, 'width': 950, 'height': bb(pg, '#regs')['y'] + bb(pg, '#regs')['height'] + 20})
    pg = cpu(HB['loop'], 'mem')
    shot(pg, 'abb07_codespeicher', [(bb(pg, '#m-pc'), 1, 'b'), (bb(pg, '#m-hex'), 2, 'l')], clip={'x': 0, 'y': 0, 'width': 950, 'height': 700})
    pg = cpu(HB['delay'], 'stack')
    shot(pg, 'abb08_stack', [(bb(pg, '#s-tab'), 1, 'l'), (bb(pg, '#s-calls'), 2, 'l')], clip={'x': 0, 'y': 0, 'width': 950, 'height': 700})
    pg = cpu(HB['loop'], 'pipe')
    for s in NV['pipe'][:12]: state(pg, s, 'ampel.elf')
    shot(pg, 'abb09_pipeline', [(pbx(pg, pg.locator('#sub-pipe button', has_text='Takt').first), 1, 'l'), (pbx(pg, pg.locator('#sub-pipe button', has_text='Einfach').first), 2, 'b')], clip={'x': 0, 'y': 0, 'width': 950, 'height': 900})

    # Abb. 10: Timer (Bahnübergang)
    pg = new(w=1250, h=1000)
    pg.select_option('#scenario', 'bahnuebergang')
    pg.click('#nav-timer')
    for s in J('hb-timer.json'): state(pg, s, 'bahnuebergang.elf')
    shot(pg, 'abb10_timer', [(bb(pg, '#tm-b-psc'), 1, 'b'), (bb(pg, '#tm-b-cnt'), 2, 'b'), (bb(pg, '#tm-b-arr'), 3, 'l')], clip={'x': 0, 'y': 0, 'width': 1250, 'height': bb(pg, '#tm-svg')['y'] + bb(pg, '#tm-svg')['height'] + 30})

    # Abb. 11: MQTT (Wetterstation)
    pg = new(h=1000)
    pg.select_option('#scenario', 'wetterstation-mqtt')
    state(pg, WX['run']); pg.click('#nav-mqtt'); state(pg, WX['run'])
    shot(pg, 'abb11_mqtt', [(bb(pg, '#nav-mqtt'), 1, 'r')], clip={'x': 0, 'y': 0, 'width': 950, 'height': 860})

    # Nebeneinander: Lernsituation + Signale (Ampel)
    pg = new(w=1400, h=860)
    pg.select_option('#scenario', 'ampel')
    for s in TS: state(pg, s, 'ampel.elf', '20')
    pg.click('#split-btn'); pg.click('#split-menu [data-split="timing"]')   # seit 0.19.1: ◫ ▾ in der Kopfleiste
    for s in TS[-5:]: state(pg, s, 'ampel.elf', '20')
    pg.wait_for_timeout(300)
    shot(pg, 'neu_nebeneinander', [(bb(pg, '#split-btn'), 1, 'b'), (bb(pg, '#split-bar'), 2, 'u'), (bb(pg, '#swap-btn'), 3, 'r'), (bb(pg, '#split-close'), 4, 'b')],   # 4 seit 0.20.0
         clip={'x': 0, 'y': 0, 'width': 1400, 'height': 760})

    # ---------------------------------------------------------------- Versuchsaufbau
    def aufbau(data, key, snap=None, w=1100, h=950, edit=False):
        pg = new(w=w, h=h)
        pg.evaluate('d => window.postMessage({type:"aufbau", list:d.list, lib:d.lib}, "*")', data); pg.wait_for_timeout(100)
        pg.select_option('#scenario', 'aufbau:' + key); pg.wait_for_timeout(150)
        if snap: state(pg, snap, 'aufbau.elf'); pg.wait_for_timeout(200)
        if edit: pg.click('#ae-tb .ae-editbtn'); pg.wait_for_timeout(150)
        pg.click('#ae-tb button[data-tip="Ganzen Aufbau einpassen"]'); pg.wait_for_timeout(150)
        return pg
    def clipu(pg, *sels, pad=8, extra=0):
        u = union(*[bb(pg, x) for x in sels])
        return {'x': max(0, u['x'] - pad - extra), 'y': max(0, u['y'] - pad), 'width': u['width'] + 2 * pad + extra * 2, 'height': u['height'] + 2 * pad}

    def pin(pg, id):
        r = bb(pg, f'#stage .ae-part[data-id="{id}"]'); pg.mouse.move(r['x'] + r['width'] / 2, r['y'] + r['height'] / 2); pg.wait_for_timeout(420)
        pg.locator(f'.ae-bub[data-b="{id}"] .bv').click(); pg.wait_for_timeout(80)

    pg = aufbau(AU, 'aufbau.elam', AU['snaps']['pressed'])
    state(pg, AU['snaps']['pressed']); pg.wait_for_timeout(200)
    pin(pg, 'P1')   # seit 0.23.0: Wert und Regler in der Wertanzeige, ein Klick hält sie fest
    shot(pg, 'abb53_lauf', [(bb(pg, '#ae-tb'), 1, 'tl'), (bb(pg, '#stage .ae-b1'), 2, 'b'), (bb(pg, '#stage .ae-part[data-id="LED2"]'), 3, 'r'),
        (pbx(pg, pg.locator('#stage text.ae-i').nth(14)), 4, 'l'), (bb(pg, '#stage .ae-ld4'), 5, 'b'), (bb(pg, '.ae-bub[data-b="P1"]'), 6, 'tl'),
        (bb(pg, '#scene-ui details.ae-pk'), 7, 'l')], clip=clipu(pg, '#ae-tb', '#stage-box', '#scene-ui', extra=40))
    pin(pg, 'P1')   # wieder lösen
    # Stromfluss
    pg.click('#ae-tb .ae-flowbtn'); state(pg, AU['snaps']['bright']); pg.wait_for_timeout(300)
    shot(pg, 'abb58_stromfluss', [], clip=clipu(pg, '#stage-box'))

    # Pins live (unter „Beschreibung“)
    pg = aufbau(AU, 'aufbau.elam', AU['snaps']['pressed'])
    pg.evaluate("() => { const i = document.getElementById('info'); (i.closest('details') || i).open = true; i.querySelectorAll('details').forEach(d => { d.open = /Pins live/.test(d.querySelector('summary').textContent); }); }")
    state(pg, AU['snaps']['pressed']); pg.wait_for_timeout(200)
    shot(pg, 'neu_pinslive', [], clip=clipu(pg, '#info'))

    # Beispiel Datenlogger, Wertanzeige, Hex-Tabelle, Startzeit (seit 0.23.0)
    UH = J('uhr.json'); su = UH['an']; su['state'] = 'running'
    pg = aufbau(UH, 'dl.elam', su, w=1250)
    st, v = bb(pg, '#stage'), bb(pg, '#stage .ae-part[data-id="V1"]')
    shot(pg, 'neu_datenlogger', [], clip={'x': st['x'], 'y': st['y'], 'width': st['width'], 'height': v['y'] + v['height'] + 24 - st['y']})
    for _ in range(3): pg.click('#ae-tb button[data-tip^="Vergrößern"]')
    pg.evaluate("() => { const s = document.getElementById('stage'), r = document.querySelector('#stage .ae-part[data-id=\"TS1\"]').getBoundingClientRect(), q = s.getBoundingClientRect(); s.scrollLeft += r.x - q.x - 300; s.scrollTop += r.y - q.y - 260; }")
    pg.wait_for_timeout(150); pin(pg, 'TS1'); state(pg, su, 'aufbau.elf')
    u = union(bb(pg, '.ae-bub[data-b="TS1"]'), bb(pg, '#stage .ae-part[data-id="TS1"]')); q = '.ae-bub[data-b="TS1"] '
    shot(pg, 'neu_wertanzeige', [(bb(pg, q + '.bv b'), 1, 'l'), (bb(pg, q + '.bv small'), 2, 'l'), (bb(pg, q + '[aria-label="Beschreibung"]'), 3, 'r'),
        (bb(pg, q + '[aria-label="Kleiner"]'), 4, 'b'), (bb(pg, q + 'input'), 5, 'b'), (bb(pg, q + '[aria-label="Größer"]'), 6, 'r')],
        clip={'x': u['x'] - 90, 'y': u['y'] - 24, 'width': u['width'] + 180, 'height': u['height'] + 48}, vp=True)
    pg = aufbau(UH, 'dl.elam', su, w=1250)
    r = bb(pg, '#stage .ae-part[data-id="IC1"]'); pg.mouse.move(r['x'] + r['width'] / 2, r['y'] + r['height'] / 2); pg.wait_for_timeout(420)
    pg.locator('.ae-bub[data-b="IC1"]').get_by_label('Inhalt ansehen').click(); state(pg, su, 'aufbau.elf'); pg.wait_for_timeout(150)
    h = bb(pg, '#ae-hex'); shot(pg, 'neu_hextabelle', [], clip={'x': h['x'] - 10, 'y': h['y'] - 10, 'width': h['width'] + 20, 'height': h['height'] + 20}, vp=True)
    pg = aufbau(UH, 'dl.elam', su, w=1250, edit=True)
    r = bb(pg, '#stage .ae-part[data-id="RTC1"]'); pg.mouse.click(r['x'] + r['width'] / 2, r['y'] + r['height'] / 2, button='right'); pg.wait_for_timeout(200)
    m = bb(pg, '#ae-ctx'); shot(pg, 'neu_startzeit', [], clip={'x': m['x'] - 14, 'y': m['y'] - 14, 'width': m['width'] + 28, 'height': m['height'] + 28}, move=False, vp=True)

    # Matrixanzeige und Schwingkreis (seit 0.24.0), Daten aus gen-hbspi.ts
    HS = J('hbspi.json')
    for v in HS['mx']['views'] + HS['kreis']['snaps']: v['state'] = 'running'
    pg = aufbau({'list': HS['mx']['list'], 'lib': HS['lib']}, 'hb.elam', HS['mx']['views'][0], w=1250)
    st, v = bb(pg, '#stage'), bb(pg, '#stage .ae-part[data-id="V1"]')
    shot(pg, 'neu_matrixanzeige', [], clip={'x': st['x'], 'y': st['y'], 'width': st['width'], 'height': v['y'] + v['height'] + 24 - st['y']})
    vs = []
    for i, v in enumerate(HS['mx']['views']):
        state(pg, v, 'aufbau.elf'); pg.wait_for_timeout(150); n = f'_mx{i}.png'
        pg.locator('#stage .ae-part[data-id="MX1"]').screenshot(path=os.path.join(OUT, n)); vs.append(Image.open(os.path.join(OUT, n)).convert('RGB'))
    im = Image.new('RGB', (sum(x.width for x in vs) + 24 * 3, vs[0].height), 'white'); x0 = 0
    for x in vs: im.paste(x, (x0, 0)); x0 += x.width + 24
    im.save(os.path.join(DST, 'neu_ansichten.png')); print('ok   neu_ansichten')
    pg = aufbau({'list': HS['kreis']['list'], 'lib': HS['lib']}, 'hb.elam', HS['kreis']['snaps'][0], w=1250)
    def spitze(pg, cfg, to, f):   # Messspitze per Rechtsklick auf die Leitung zum Anschluss `to`
        k = next(i for i, w in enumerate(cfg['draehte']) if to in (w['from'], w['to']))
        pg.evaluate("""([i, f]) => { const e = document.querySelector(`#stage polyline[data-w="${i}"]`), q = e.getPointAtLength(e.getTotalLength() * f), m = e.getScreenCTM();
          e.dispatchEvent(new MouseEvent('contextmenu', {clientX: q.x * m.a + m.e, clientY: q.y * m.d + m.f, button: 2, bubbles: true, cancelable: true})); }""", [k, f]); pg.wait_for_timeout(100)
    spitze(pg, HS['kreis']['list'][0]['config'], 'L1:1', 0.7); spitze(pg, HS['kreis']['list'][0]['config'], 'L1:2', 0.5)
    for v in HS['kreis']['snaps']: state(pg, v, 'aufbau.elf'); pg.wait_for_timeout(15)
    pg.wait_for_timeout(200); st, v = bb(pg, '#stage'), bb(pg, '#stage .ae-part[data-id="V1"]')
    shot(pg, 'neu_schwingkreis', [], clip={'x': st['x'], 'y': st['y'], 'width': st['width'], 'height': v['y'] + v['height'] + 24 - st['y']})
    pg.click('#nav-timing'); pg.wait_for_timeout(100); state(pg, dict(HS['kreis']['snaps'][-1], scene=dict(HS['kreis']['snaps'][-1]['scene'], trace=[])), 'aufbau.elf')
    pg.select_option('#t-win', '0.002'); pg.wait_for_timeout(100)
    y = bb(pg, 'svg.timing text.tl', 0); pg.mouse.click(y['x'] + 10, y['y'] + y['height'] / 2); pg.click('#t-last'); pg.wait_for_timeout(250)
    shot(pg, 'neu_schwingung', [], clip={'x': 0, 'y': 0, 'width': 1250, 'height': bb(pg, 'svg.timing')['y'] + bb(pg, 'svg.timing')['height'] + 50})

    # Messspitze am Kondensator und Kurve in Signale (seit 0.22.0): Beispiel aufbau-555
    N5 = J('aufbau-555.json'); s5 = N5['snap']; s5['state'] = 'running'
    pg = aufbau(N5, 'aufbau.elam', s5); s5['scene']['trace'] = []
    k = next(i for i, w in enumerate(N5['list'][0]['config']['draehte']) if w['to'] == 'C1:1')
    pg.evaluate("""i => { const e = document.querySelector(`#stage polyline[data-w="${i}"]`), q = e.getPointAtLength(e.getTotalLength() * 0.07), m = e.getScreenCTM();
      e.dispatchEvent(new MouseEvent('contextmenu', {clientX: q.x * m.a + m.e, clientY: q.y * m.d + m.f, button: 2, bubbles: true, cancelable: true})); }""", k)
    state(pg, s5, 'aufbau.elf'); pg.wait_for_timeout(200)
    st = bb(pg, '#stage')
    shot(pg, 'neu_messspitze', [], clip={'x': st['x'] + st['width'] * 0.55, 'y': st['y'] + st['height'] * 0.265, 'width': st['width'] * 0.45, 'height': st['height'] * 0.445}, move=False)
    pg.click('#nav-timing'); pg.wait_for_timeout(100); state(pg, s5, 'aufbau.elf'); pg.select_option('#t-win', '5'); pg.wait_for_timeout(200)
    lab = lambda x: pbx(pg, pg.locator('svg.timing text.tl', has_text=x).first)
    shot(pg, 'neu_kurve', [(lab('IC1'), 1, 'r'), (lab('Spitze 1'), 2, 'r')],
        clip={'x': 0, 'y': 0, 'width': 1100, 'height': bb(pg, 'svg.timing')['y'] + bb(pg, 'svg.timing')['height'] + 50})

    # Menüleiste beim Bearbeiten (mit Warndreieck)
    pg = aufbau(PK, 'fehler.elam', edit=True, w=1100)
    pg.click('#ae-tb button[data-tip^="Bauteilbibliothek"]'); pg.wait_for_timeout(150)
    btn = pg.locator('#ae-tb button')
    tips = btn.evaluate_all('e => e.map(x => x.dataset.tip || "")')
    mk = []
    n = 1
    for i, t in enumerate(tips):
        if not pg.locator('#ae-tb button').nth(i).is_visible(): continue
        if t.startswith('Verkleinern'): z0 = i
        if t.startswith('Zoom') or t.startswith('Vergrößern') or t.startswith('Ganzen'): continue
        if t.startswith('Verkleinern'):
            mk.append((union(pbx(pg, btn.nth(i)), pbx(pg, btn.nth(i + 3))), 11, 'a')); continue
        num = {'Stromfluss': 12, 'Pins in Sketch': 13}.get(t.split(' ')[0] if not t.startswith('Pins') else 'Pins in Sketch', None)
        if t.startswith('Stromfluss'): num = 12   # seit 0.21.0 ohne Taste Auswählen (eine Nummer weniger)
        elif t.startswith('Pins in Sketch'): num = 13
        elif 'Probleme' in t or 'Problem' in t: num = 14   # seit 0.20.0 ohne Statuszeile
        else: num = n; n += 1
        mk.append((pbx(pg, btn.nth(i)), num, 'a'))
    pg.evaluate("() => { document.getElementById('hx').style.visibility = 'hidden'; }")   # Kopfleiste ragt sonst ins Bild
    tb = bb(pg, '#ae-tb')
    shot(pg, 'abb55_menueleiste', mk, clip={'x': tb['x'] - 6, 'y': tb['y'] - 42, 'width': tb['width'] + 12, 'height': tb['height'] + 50})
    print('   Leiste:', [t for t in tips])

    # Prüfung des Aufbaus
    pg = aufbau(PK, 'fehler.elam', w=1100)
    pg.locator('#scene-ui details.ae-pk .ae-pr').nth(0).locator('button.ae-go').click(); pg.wait_for_timeout(250)
    shot(pg, 'neu_pruefung', [(bb(pg, '#stage rect.ae-hl'), 1, 'r'), (bb(pg, '#scene-ui details.ae-pk > summary'), 2, 'l'),
        (bb(pg, '#scene-ui details.ae-pk .ae-pr'), 3, 'l'), (bb(pg, '#scene-ui details.ae-pk .ae-pr button.ae-go'), 4, 'r')],
        clip=clipu(pg, '#ae-tb', '#stage-box', '#scene-ui', extra=40))   # seit 0.21.0 ohne Warndreieck oben

    # Bearbeiten: Bibliothek, Leitung ausgewählt (Leiste an der Leitung)
    pg = aufbau(AU, 'aufbau.elam', AU['snaps']['idle'], edit=True, w=1250)
    pg.evaluate("() => { const h = document.querySelectorAll('#stage polyline[data-w]')[3]; h.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 })); }")
    pg.mouse.move(5, 5); pg.wait_for_timeout(200)
    shot(pg, 'abb56_bearbeiten', [(bb(pg, '#ae-lib'), 1, 'in'), (bb(pg, '#ae-tb'), 2, 'tr'), (bb(pg, '#stage [data-pin="CN10-28"]'), 3, 'l'),
        (bb(pg, '#ae-ftb'), 4, 'r'), (bb(pg, '#scene-ui details.ae-pk'), 5, 'l')],   # seit 0.20.0 ohne Statuszeile
        clip=clipu(pg, '#ae-tb', '#stage-box', '#scene-ui', extra=40))

    # ganze Bibliothek (seit 0.22.0): Leiste verbreitert, damit alle Bauteile ohne Rollen auf ein Bild passen
    pg = aufbau(AU, 'aufbau.elam', AU['snaps']['idle'], edit=True, w=1250, h=1200)
    pg.evaluate("""() => { const l = document.getElementById('ae-lib'); Object.assign(l.style, { width: '700px', maxHeight: 'none', overflow: 'visible' });
      l.querySelectorAll('.ae-tiles').forEach((t) => { t.style.gridTemplateColumns = 'repeat(8, minmax(0, 1fr))'; }); }"""); pg.wait_for_timeout(200)
    print('   Bauteile in der Bibliothek:', pg.locator('#ae-lib .ae-tile').count())
    l = bb(pg, '#ae-lib'); shot(pg, 'neu_bibliothek', [], clip={'x': l['x'] - 4, 'y': l['y'] - 4, 'width': l['width'] + 8, 'height': l['height'] + 8})

    # Werkzeugleiste am Bauteil + Eigenschaften
    pg = aufbau(AU, 'aufbau.elam', AU['snaps']['idle'], edit=True, w=1250)
    r1 = bb(pg, '#stage .ae-part[data-id="R1"]')
    pg.mouse.click(r1['x'] + r1['width'] / 2, r1['y'] + r1['height'] / 2); pg.mouse.move(r1['x'] + r1['width'] / 2, r1['y'] + r1['height'] / 2); pg.wait_for_timeout(200)
    f = bb(pg, '#ae-ftb')
    r1 = bb(pg, '#stage .ae-part[data-id="R1"]')
    c = {'x': max(0, f['x'] - 60), 'y': max(0, f['y'] - 50), 'width': f['width'] + 160, 'height': r1['y'] + r1['height'] - f['y'] + 140}
    shot(pg, 'neu_werkzeugleiste', [(f, 1, 'tl'), (r1, 2, 'b')], clip=c, move=False)
    pg.locator('#ae-ftb button', has_text='Eigenschaften').click(); pg.wait_for_timeout(150)
    m = bb(pg, '#ae-ctx'); print('   ctx', pg.locator('#ae-ctx').count(), m)
    shot(pg, 'abb57_eigenschaften', [], clip={'x': m['x'] - 30, 'y': m['y'] - 30, 'width': m['width'] + 60, 'height': m['height'] + 60}, move=False, vp=True)

    # Bauteilbeschreibung als Blatt im ELAM-Fenster (seit 0.18.2)
    pg = aufbau(AU, 'aufbau.elam', AU['snaps']['pressed'], w=1150, h=900)
    pg.evaluate('m => window.postMessage(m, "*")', J('partsheet-led.json')); pg.wait_for_timeout(400)
    shot(pg, 'neu_beschreibung', [(bb(pg, '#ps-close'), 1, 'b'), (bb(pg, '#ps-win'), 2, 'b')], clip={'x': 0, 'y': 0, 'width': 1150, 'height': 900})

    # Bauteilbilder für Anhang E
    import glob
    for f in sorted(glob.glob(os.path.join(OUT, 'pi_*.html'))):
        pg = B.new_page(viewport={'width': 700, 'height': 600}, device_scale_factor=2)
        pg.goto('file://' + f); pg.wait_for_timeout(80)
        pg.locator('#img').screenshot(path=os.path.join(DST, os.path.basename(f)[:-5] + '.png')); pg.close()
    print('ok   Bauteilbilder')

    B.close()
print('Fehler:', errors[:10])
