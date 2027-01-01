# Tastatur, RFID-Leser, NTC und Logikbausteine (seit 0.34.0): Anzeige, Bedienung mit Maus und Finger, Bearbeiten, Bibliothek, Beschreibungen.
# Vorher: node tools/ui-check/gen.ts && node tools/ui-check/gen-logik.ts
import json, os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
D = json.load(open(os.path.join(OUT, 'logik.json')))
errors, fails = [], []
def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

with sync_playwright() as p:
    b = p.chromium.launch()
    for thema in ('dark', 'light'):
        pg = b.new_page(viewport={'width': 1500, 'height': 900})
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.goto('file://' + os.path.join(OUT, f'page_{thema}.html'))
        pg.evaluate('d => window.postMessage({type:"aufbau", list:d.list, lib:d.lib}, "*")', D); pg.wait_for_timeout(100)
        pg.select_option('#scenario', 'aufbau:logik.machinula'); pg.wait_for_timeout(100)
        def feed(k, state='running'):
            s = D[k]; s['state'] = state
            pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"x.elf"}, "*")', s); pg.wait_for_timeout(200)
        posted = lambda: pg.evaluate('() => (window.__posted || []).filter(m => m.cmd === "sceneParam").map(m => [m.value.name, m.value.value])')
        box = lambda id, sel: pg.evaluate('([i, s]) => { const r = document.querySelector(`#stage .ae-part[data-id="${i}"] ${s}`).getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }', [id, sel])
        def mid(id, sel):
            r = box(id, sel); return [r[0] + r[2] / 2, r[1] + r[3] / 2]
        def tut(f, soll, was):
            n = len(posted()); f(); pg.wait_for_timeout(60); x = posted()[n:]; check(x == soll, f'{thema} {was}: {x}')
        klick = lambda id, sel: (lambda: pg.mouse.click(*mid(id, sel)))
        karten = lambda: pg.evaluate('() => document.querySelector("#stage .ae-cards").getAttribute("display")')
        check(karten() == 'none', f'{thema} Karten vor dem Start verborgen')
        feed('ruhe')
        check(karten() == 'inline', f'{thema} Karten im Lauf sichtbar')
        if thema == 'dark':
            tut(klick('KEY1', '.ae-key[data-k="0"]'), [['k0', 1], ['k0', 0]], 'Taste 1')
            tut(klick('KEY1', '.ae-key[data-k="15"]'), [['k0', 31], ['k0', 30]], 'Taste D')
            def raus():
                pg.mouse.move(*mid('KEY1', '.ae-key[data-k="5"]')); pg.mouse.down(); pg.mouse.move(*mid('KEY1', '.ae-key[data-k="7"]')); pg.mouse.up()
            tut(raus, [['k0', 11], ['k0', 10]], 'Taste 5 gedrückt, Zeiger weggezogen')
            tut(klick('RF1', '.ae-card[data-k="3"]'), [['c1', 3]], 'Karte 3')
            def rad(): pg.mouse.move(*mid('NTC1', 'g rect')); pg.mouse.wheel(0, -100)
            tut(rad, [['t2', 21]], 'NTC wärmer')
        r = [box('KEY1', f'.ae-key[data-k="{k}"]') for k in (0, 1, 4)]
        check(r[0][2] >= 24, f'{thema} Taste {r[0][2]:.0f} px breit')
        pg.locator('#stage').screenshot(path=os.path.join(OUT, f'logik_ruhe_{thema}.png'))
        feed('an')
        an = pg.eval_on_selector_all('#stage .ae-keyon', 'e => e.map(x => x.getAttribute("stroke-opacity") === "1")')
        check(an.index(True) == 5 and sum(an) == 1, f'{thema} nur Taste 5 markiert')
        vt = pg.evaluate('() => Object.fromEntries([...document.querySelectorAll("#stage .ae-part")].map(x => [x.dataset.id, x.dataset.val]))')
        check(vt == {'KEY1': '5', 'RF1': 'Karte 2', 'NTC1': '🌡 35 °C', 'IC1': '', 'IC2': '', 'IC3': '', 'IC4': 'nicht versorgt'}, f'{thema} Werte: {vt}')
        k, l = box('RF1', '.ae-card[data-k="2"]'), box('RF1', 'rect')
        check(l[0] < k[0] and k[0] + k[2] < l[0] + l[2], f'{thema} Karte 2 liegt auf dem Leser')
        if thema == 'dark': tut(klick('RF1', '.ae-card[data-k="2"]'), [['c1', 0]], 'Karte 2 wegnehmen')
        pg.mouse.move(*mid('NTC1', 'g rect')); pg.wait_for_timeout(500)
        pg.locator('#stage').screenshot(path=os.path.join(OUT, f'logik_an_{thema}.png'))
        # Bearbeiten: Karten weg, Tasten wirken nicht, Bibliothek mit Gruppe Logik
        feed('an', 'paused'); pg.mouse.move(5, 5); pg.click('.ae-editbtn'); pg.wait_for_timeout(200)
        check(karten() == 'none', f'{thema} Karten beim Bearbeiten verborgen')
        n = len(posted()); pg.mouse.click(*mid('KEY1', '.ae-key[data-k="5"]')); pg.wait_for_timeout(60)
        check(len(posted()) == n, f'{thema} Taste beim Bearbeiten ohne Wirkung')
        g = pg.eval_on_selector_all('#ae-lib h4', 'e => e.map(x => x.textContent)')
        check('LOGIK' in g and pg.locator('#ae-lib .ae-tile').count() == 51, f'{thema} Bibliothek: {g}')
        pg.locator('#ae-lib input').fill('74HC1'); pg.wait_for_timeout(100)
        check('74HC14' in pg.locator('#ae-lib').inner_text(), f'{thema} Suche findet 74HC14')
        pg.locator('#ae-lib input').fill(''); pg.wait_for_timeout(100)
        pg.eval_on_selector_all('#ae-lib h4', 'e => e.find(x => x.textContent === "LOGIK").scrollIntoView()')
        pg.screenshot(path=os.path.join(OUT, f'logik_edit_{thema}.png'))
        pg.mouse.click(*mid('KEY1', '.ae-key[data-k="5"]'), button='right'); pg.wait_for_timeout(150)
        check('prellt' in pg.locator('#ae-ctx').inner_text(), f'{thema} Kontextmenü mit „prellt“')
        # Beschreibungen
        q = b.new_page(viewport={'width': 720, 'height': 900})
        f = '#ddd;background:#1e1e1e' if thema == 'dark' else '#222;background:#fff'
        for spr, daten in (('de', D['info']), ('en', D['infoEn'])):
            q.set_content(f'<style>body{{color:{f};font:14px sans-serif;margin:0 16px}} .pi-img{{width:420px;max-width:100%}} pre{{font-size:12px}}</style><svg width=0 height=0><defs>{D["defs"]}</defs></svg>' + '<hr>'.join(daten.values()))
            q.screenshot(path=os.path.join(OUT, f'logik_info_{spr}_{thema}.png'), full_page=True)
        q.close(); pg.close()
    b.close()
print('FEHLER:', len(fails) + len(errors), fails, errors[:5])
