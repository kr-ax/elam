# Timing-Diagramm, aktive Zeile (seit 0.14.2): Klick auf eine Zeile macht sie aktiv, „Letzte Flanke“ sowie ◀/▶ suchen nur dort.
# Ohne aktive Zeile sucht „Letzte Flanke“ wie bisher auf allen Pins. Die aktive Zeile bleibt im Zustand gemerkt.
# Aufruf: node tools/ui-check/gen.ts /tmp/m0-ui && node tools/ui-check/gen-nav.ts /tmp/m0-ui && M0_UI=/tmp/m0-ui python3 tools/ui-check/edge.py
import json, os, re, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
D = json.load(open(os.path.join(OUT, 'nav-snaps.json')))
errors, fails = [], []

def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

def mark_s(info):
    m = re.search(r'bei ([0-9.,]+) (µs|ms|s)\b', info)
    if not m: return None
    v = float(m.group(1).replace('.', '').replace(',', '.'))
    return v * {'s': 1, 'ms': 1e-3, 'µs': 1e-6}[m.group(2)]

# erwartete Flanken aus den Schnappschüssen (Folgenummer gegen Doppelte)
EV, seq, clk = {}, 0, 48e6
for s in D['crossing']:
    t = s.get('timing') or {}
    clk = t.get('clockHz') or clk
    for e in t.get('events', []):
        if e[0] <= seq: continue
        seq = e[0]; EV.setdefault(e[2], []).append((e[1] / clk, e[3]))
def edges(n):
    out, prev = [], 0
    for t, l in EV.get(n, []):
        if l != prev: out.append((t, l))
        prev = l
    return out

with sync_playwright() as p:
    b = p.chromium.launch()

    def page(url='page_start_dark.html'):
        pg = b.new_page(viewport={'width': 1280, 'height': 900})
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errors.append(m.text[:160]) if m.type == 'error' else None)
        pg.goto('file://' + os.path.join(OUT, url))
        pg.evaluate('m => window.postMessage(m, "*")', {'type': 'functions', 'functions': D['functions']})
        pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"x", speedValue:"1"}, "*")', D['halted']); pg.wait_for_timeout(100)
        pg.select_option('#scenario', 'bahnuebergang')
        for s in D['crossing']:
            pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"bahnuebergang.elf", speedValue:"1"}, "*")', s)
        pg.wait_for_timeout(250); pg.click('#nav-timing'); pg.wait_for_timeout(150)
        return pg

    def kasten(loc):   # Lage eines Elements; das Diagramm wird laufend neu gezeichnet, dann gibt es das Element kurz nicht (None)
        for _ in range(40):
            bb = loc.bounding_box()
            if bb: return bb
            loc.page.wait_for_timeout(25)
        raise AssertionError('Element nicht sichtbar')
    def row(pg, pin):
        # Klick auf den Pin-Namen. Das Diagramm wird bei jeder Mausbewegung neu gezeichnet – darum über Koordinaten
        # klicken (Klick wird am svg ausgewertet)
        bb = kasten(pg.locator('svg#timing text.tl', has_text=pin).first)
        pg.mouse.click(bb['x'] + 15, bb['y'] + bb['height'] / 2); pg.mouse.move(2, 2); pg.wait_for_timeout(80)

    def plot(pg, pin, t):
        # Klick in die Kurvenfläche der Zeile pin bei Zeit t (Fenster 0 … 20 s)
        bb = kasten(pg.locator('svg#timing text.tl', has_text=pin).first)
        r = kasten(pg.locator('svg#timing'))
        W = pg.evaluate("document.getElementById('timing').viewBox.baseVal.width")   # folgt dem Fenster
        x = r['x'] + (176 + t / 20 * (W - 176 - 34)) / W * r['width']
        pg.mouse.click(x, bb['y'] + bb['height'] / 2 + 8); pg.mouse.move(2, 2); pg.wait_for_timeout(80)
        # Infozeile zeigt beim Überfahren die Pegel – Maus danach wegbewegen
        return x

    def cur_s(pg):
        m = re.search(r'Cursor ([0-9.,]+) (µs|ms|s)\b', info(pg))
        return None if not m else float(m.group(1).replace('.', '').replace(',', '.')) * {'s': 1, 'ms': 1e-3, 'µs': 1e-6}[m.group(2)]

    info = lambda pg: pg.inner_text('#t-info')
    shot = lambda pg, name: pg.screenshot(path=os.path.join(OUT, name + '.png'), clip={'x': 180, 'y': 150, 'width': 1100, 'height': 330})

    pg = page()
    check(pg.inner_text('#t-last') == '⇤ Letzte Flanke', 'ohne Auswahl: Knopf „⇤ Letzte Flanke“')
    check(pg.is_disabled('#t-prev') and pg.is_disabled('#t-next'), 'ohne Auswahl: ◀ ▶ gesperrt')
    check('Pin-Name anklicken' in info(pg) and 'Cursor' in info(pg), 'ohne Auswahl: Hinweis in der Infozeile')
    h = pg.evaluate('() => document.querySelector(".tbar").getBoundingClientRect().height')
    check(h < 45, f'Leiste einzeilig ({h:.0f} px)')
    shot(pg, 'edge_1_ohne_auswahl')

    # wie bisher: alle Pins
    pg.click('#t-last'); pg.wait_for_timeout(80)
    check('angehalten' in info(pg) and pg.locator('svg#timing .tmk').count() == 0, 'ohne Auswahl: springt wie bisher, keine Markierung')
    pg.click('#t-live')

    # PA11 aktiv
    row(pg, 'PA11')
    check(pg.locator('svg#timing .tact').count() == 1 and pg.locator('svg#timing text.tlact', has_text='PA11').count() == 1, 'PA11 aktiv markiert')
    check(pg.inner_text('#t-last') == '⇤ Letzte Flanke PA11', 'Knopf nennt PA11')
    check(not pg.is_disabled('#t-prev') and not pg.is_disabled('#t-next'), '◀ ▶ frei')
    check((pg.evaluate('window.__st') or {}).get('tact') == 'PA11', 'aktive Zeile gespeichert')
    e11 = edges('PA11')
    pg.click('#t-last'); pg.wait_for_timeout(80)
    m = mark_s(info(pg))
    check(m is not None and abs(m - e11[-1][0]) < 1e-5, f'Letzte Flanke PA11 bei {m} s (erwartet {e11[-1][0]:.6f})')
    check(('↑' if e11[-1][1] else '↓') in info(pg) and pg.locator('svg#timing .tmk').count() == 1, 'Richtung und Markierung')
    shot(pg, 'edge_2_pa11_letzte_flanke')

    # PA1: Pfeile
    row(pg, 'PA1')
    check(pg.locator('svg#timing .tact').count() == 1 and pg.inner_text('#t-last') == '⇤ Letzte Flanke PA1', 'Wechsel auf PA1')
    e1 = edges('PA1')
    pg.click('#t-last'); pg.wait_for_timeout(80)
    check(abs((mark_s(info(pg)) or 0) - e1[-1][0]) < 1e-5, 'Letzte Flanke PA1')
    pg.click('#t-prev'); pg.wait_for_timeout(80)
    check(abs((mark_s(info(pg)) or 0) - e1[-2][0]) < 1e-5, '◀ vorherige Flanke')
    pg.click('#t-prev'); pg.wait_for_timeout(80)
    check(abs((mark_s(info(pg)) or 0) - e1[-3][0]) < 1e-5, '◀ noch eine zurück')
    up = ('↑' if e1[-3][1] else '↓') in info(pg)
    check(up, 'Richtung passt zur Flanke')
    shot(pg, 'edge_3_pa1_pfeile')
    pg.click('#t-next'); pg.click('#t-next'); pg.click('#t-next'); pg.wait_for_timeout(80)
    check(abs((mark_s(info(pg)) or 0) - e1[-1][0]) < 1e-5, '▶ bleibt an der letzten Flanke stehen')

    # wieder aus
    row(pg, 'PA1')
    check(pg.locator('svg#timing .tact').count() == 0 and pg.is_disabled('#t-prev') and pg.inner_text('#t-last') == '⇤ Letzte Flanke', 'zweiter Klick: aus')
    check((pg.evaluate('window.__st') or {}).get('tact') == '', 'Auswahl im Zustand gelöscht')
    # Cursor: Klick in die Kurvenfläche von PA1 bei ≈ 6,2 s
    xc = plot(pg, 'PA1', 6.2)
    c = cur_s(pg)
    check(c is not None and abs(c - 6.2) < 0.1 and pg.locator('svg#timing .tzm').count() == 1, f'Cursor gesetzt bei {c} s')
    check(pg.inner_text('#t-last') == '⇤ Letzte Flanke PA1' and pg.locator('svg#timing text.tlact', has_text='PA1').count() == 1, 'Klick ins Diagramm macht PA1 aktiv')
    check('angehalten' in info(pg), 'Cursor hält die Anzeige an')
    check('cur' not in (pg.evaluate('window.__st') or {}), 'Cursor nicht gemerkt')
    shot(pg, 'edge_5_cursor')
    pg.click('#t-last'); pg.wait_for_timeout(80)
    want = [e for e in e1 if e[0] < c][-1]
    m = mark_s(info(pg))
    check(m is not None and abs(m - want[0]) < 1e-5 and '(vor Cursor)' in info(pg), f'Letzte Flanke vor dem Cursor: {m} s (erwartet {want[0]:.6f})')
    shot(pg, 'edge_6_letzte_vor_cursor')
    pg.click('#t-prev'); pg.wait_for_timeout(80)
    want2 = [e for e in e1 if e[0] < want[0]][-1]
    check(abs((mark_s(info(pg)) or 0) - want2[0]) < 1e-5 and '(vor Cursor)' not in info(pg), '◀ von dort eine zurück')
    # neuer Cursor auf PA6 macht PA6 aktiv, ▶ geht vom Cursor aus
    plot(pg, 'PA6', 5.0)
    c6 = cur_s(pg); e6 = edges('PA6')
    check(pg.inner_text('#t-last') == '⇤ Letzte Flanke PA6' and mark_s(info(pg)) is None, 'Cursor auf PA6: Zeile PA6 aktiv, Markierung weg')
    pg.click('#t-next'); pg.wait_for_timeout(80)
    want3 = [e for e in e6 if e[0] > c6][0]
    check(abs((mark_s(info(pg)) or 0) - want3[0]) < 1e-5, '▶ erste Flanke nach dem Cursor')
    # ohne aktive Zeile: alle Pins vor dem Cursor
    row(pg, 'PA6'); pg.click('#t-last'); pg.wait_for_timeout(80)
    check(pg.locator('svg#timing .tzm').count() == 1 and cur_s(pg) is not None, 'ohne aktive Zeile bleibt der Cursor')
    # Klick auf den Cursor löscht ihn (Fenster liegt jetzt anders – Cursor-Linie direkt anklicken)
    pg.click('#t-live'); pg.wait_for_timeout(80)
    check(pg.locator('svg#timing .tzm').count() == 0 and cur_s(pg) is None, '„Live“ löscht den Cursor')
    pg.click('#t-live')
    xc = plot(pg, 'PA11', 3.0)
    check(cur_s(pg) is not None, 'Cursor erneut gesetzt')
    pg.mouse.click(xc + 1, kasten(pg.locator('svg#timing text.tl', has_text='PA11').first)['y'] + 12); pg.mouse.move(2, 2); pg.wait_for_timeout(80)
    check(pg.locator('svg#timing .tzm').count() == 0, 'Klick auf den Cursor löscht ihn')
    row(pg, 'PA11'); row(pg, 'PA6')

    # gemerkt
    html = open(os.path.join(OUT, 'page_start_dark.html'), encoding='utf-8').read()
    open(os.path.join(OUT, 'edge_state.html'), 'w', encoding='utf-8').write(html.replace('window.__st={};', 'window.__st={tact:"PA6"};', 1))
    pg2 = page('edge_state.html')
    check(pg2.inner_text('#t-last') == '⇤ Letzte Flanke PA6' and pg2.locator('svg#timing .tact').count() == 1, 'gemerkt: PA6 aktiv nach Neuladen')

    # hell
    pg3 = page('page_start_light.html'); row(pg3, 'PA6'); pg3.click('#t-last'); pg3.wait_for_timeout(80)
    shot(pg3, 'edge_4_hell')
    b.close()

check(not errors, 'keine Fehler: ' + '; '.join(errors[:3]))
print('FERTIG alles ok' if not fails else f'FERTIG {len(fails)} Fehler')
