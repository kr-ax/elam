# Szene „Bahnübergang“ im Headless-Chromium: Snapshots einspielen, Texte und Nachrichten prüfen, Screenshots.
# Vorher: node tools/ui-check/gen.ts && node tools/ui-check/gen-crossing.ts
import json, os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
data = json.load(open(os.path.join(OUT, 'crossing-snaps.json')))
F = data['frames']
errors, fails = [], []

def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

with sync_playwright() as p:
    b = p.chromium.launch()
    for theme, width in (('dark', 1100), ('light', 1100), ('dark', 640)):
        tag = f'[{theme} {width}]'
        pg = b.new_page(viewport={'width': width, 'height': 1000})
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errors.append(m.text[:160]) if m.type in ('error', 'warning') else None)
        pg.goto('file://' + os.path.join(OUT, f'page_{theme}.html'))
        posted = lambda cmd: pg.evaluate('c => (window.__posted || []).filter(m => m.cmd === c).map(m => m.value)', cmd)
        feed = lambda s: (pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"bahnuebergang.elf"}, "*")', s), pg.wait_for_timeout(120))
        # ohne Szene: scene null wird gesendet
        check(posted('scene')[-1] == {'id': None}, f'{tag} Blinkly: scene=null gesendet')
        check(pg.is_hidden('#scene-ui') and pg.is_hidden('#info'), f'{tag} Blinkly: keine Szenen-Bedienung, keine Beschreibung')
        pg.select_option('#scenario', 'bahnuebergang')
        sc = posted('scene')[-1]
        check(sc == {'id': 'crossing', 'intervalS': 35}, f'{tag} Auswahl sendet scene {sc}')
        check(pg.get_attribute('#stage-box', 'class').endswith('wide'), f'{tag} breite Bühne')
        groups = pg.eval_on_selector_all('#scenario optgroup', 'e => e.map(g => g.label)')
        check('Timer' in groups, f'{tag} Gruppe Timer im Menü {groups}')
        # vor dem Laden: Hinweis
        check(pg.locator('#x-cards').count() == 0 and pg.locator('#x-sum').count() == 0 and pg.locator('#x-reset').count() == 0, f'{tag} keine Auswertung (Karten, Punkte, Zurücksetzen) – seit 0.9.0')
        check(pg.is_disabled('#x-now'), f'{tag} „Nächster Zug jetzt“ gesperrt ohne Firmware')
        # Bedienelemente senden die richtigen Nachrichten
        feed(data['ready'])
        check(not pg.is_disabled('#x-now'), f'{tag} „Nächster Zug jetzt“ frei, wenn kein Zug im Bild')
        pg.click('#x-now'); check(posted('sceneCmd')[-1] == 'trainNow', f'{tag} Knopf sendet trainNow')
        pg.select_option('#x-int', '45')
        check(posted('scene')[-1] == {'id': 'crossing', 'intervalS': 45}, f'{tag} Zugabstand 45 s gesendet')
        check(pg.evaluate('window.__st.sceneInterval') == 45, f'{tag} Zugabstand gemerkt')
        pg.select_option('#x-int', '35')
        # echter Snapshot (TIM3-Firmware): Schranke unten, Zug sichtbar
        feed(data['real'])
        st = pg.text_content('#stage svg')
        want = 'Schranke %d°' % round(data['real']['scene']['barrier'])
        check(want in st and ('Zug 1' in st or 'Beinahe-Unfall' in st), f'{tag} echter Snapshot: {want}')
        # Stufe 6 beim Senken
        feed(F['lowering'])
        st = pg.text_content('#stage svg')
        check('Zug 2 · Annäherung' in st, f'{tag} Status Annäherung: ' + st[:80])
        check(pg.is_disabled('#x-now'), f'{tag} Knopf gesperrt bei Zug im Bild')
        if width > 800:
            pg.locator('#view-parts').screenshot(path=os.path.join(OUT, f'crossing_lowering_{theme}.png'))
        feed(F['passing'])
        if width > 800: pg.locator('#stage').screenshot(path=os.path.join(OUT, f'crossing_passing_{theme}.png'))
        feed(F['nearmiss'])
        st = pg.text_content('#stage svg')
        op = pg.evaluate('''() => [...document.querySelectorAll('#stage svg g[opacity]')].find(g => g.textContent.indexOf('Beinahe-Unfall') >= 0).getAttribute('opacity')''')
        check(op == '1', f'{tag} Warnsymbol Beinahe-Unfall sichtbar')
        if width > 800: pg.locator('#stage').screenshot(path=os.path.join(OUT, f'crossing_nearmiss_{theme}.png'))
        if width <= 800: pg.screenshot(path=os.path.join(OUT, f'crossing_narrow_{theme}.png'), full_page=True)
        # Zug auf dem Übergang: gleicher Maßstab, Lok 20 m, Wagen je 19,2/19,6 m
        feed(F['onroad'])
        ws = pg.evaluate('''() => [...document.querySelectorAll('#stage svg rect[rx="4"][height="26"]')].map(r => +r.getAttribute('width'))''')
        k = 1060 / 470
        check(len(ws) == 3 and abs(ws[0] - 20 * k) < 0.2 and abs(ws[1] - 19.2 * k) < 0.2 and abs(ws[2] - 19.6 * k) < 0.2, f'{tag} Zug auf dem Übergang nicht gestreckt: {ws}')
        # Autos behalten ihre Farbe beim Aufrücken und Losfahren
        colors, changed = {}, []
        for q in data['queue']:
            feed(q)
            for cid, fill in pg.evaluate('''() => [...document.querySelectorAll('#stage svg g[data-car]')].map(g => [g.getAttribute('data-car'), g.querySelector('rect').getAttribute('fill')])'''):
                if cid in colors and colors[cid] != fill: changed.append(cid)
                colors[cid] = fill
        check(len(colors) >= 3 and not changed, f'{tag} Autofarben bleiben gleich ({len(colors)} Autos, Wechsel: {changed})')
        # Texte im Bild nicht über den Rand
        over = pg.evaluate('''() => { const svg = document.querySelector('#stage svg'); const vb = svg.viewBox.baseVal; const out = [];
          svg.querySelectorAll('text').forEach(t => { if (!t.textContent) return; const b = t.getBBox(); const m = t.getCTM(); const x0 = b.x + (t.closest('g') ? 0 : 0);
            const r = t.getBoundingClientRect(), s = svg.getBoundingClientRect(); if (r.width && (r.left < s.left - 1 || r.right > s.right + 1)) out.push(t.textContent); }); return out; }''')
        check(not over, f'{tag} kein Text über den Bildrand: {over}')
        # Pin-Schilder-Texte passen in ihre Schilder
        clip = pg.evaluate('''() => { const svg = document.querySelector('#stage svg'); const out = [];
          const rects = [...svg.querySelectorAll('rect')].filter(r => r.getAttribute('fill') === '#10151f' && +r.getAttribute('width') === 112).map(r => r.getBoundingClientRect());
          svg.querySelectorAll('text').forEach(t => { const b = t.getBoundingClientRect(); const r = rects.find(r => b.top >= r.top - 1 && b.bottom <= r.bottom + 1 && b.left < r.right && b.right > r.left);
            if (r && (b.left < r.left - 0.5 || b.right > r.right + 0.5)) out.push(t.textContent); }); return out; }''')
        check(not clip, f'{tag} Text passt in sein Pin-Schild: {clip}')
        # Karten: kein Text über den Kartenrand
        # Beschreibung
        check(pg.is_visible('#info') and not pg.evaluate('document.getElementById("info-d").open'), f'{tag} Beschreibung zugeklappt sichtbar')
        pg.click('#info-d summary'); pg.wait_for_timeout(80)
        check(pg.evaluate('window.__st.infoOpen') is True, f'{tag} Aufklappen gemerkt')
        inf = pg.inner_text('#info')
        check('PA11' in inf and 'HIGH = senken, LOW = heben' in inf and '16,0 s' in inf and '19,5 s' in inf, f'{tag} Beschreibung: Pins und Zeiten')
        check('Lampe' in inf and 'Was ausgewertet wird' not in inf, f'{tag} Beschreibung ohne Prüftabelle')
        n = pg.eval_on_selector_all('svg.xdg path.sg', 'e => e.length')
        check(n == 5, f'{tag} Zeitdiagramm: {n} Signale')
        dg = pg.text_content('svg.xdg')
        check('PA11' not in dg and 'PA1 ' not in dg, f'{tag} Zeitdiagramm ohne Lösung (keine Lampen/Schranke)')
        if theme == 'dark' and width > 800: pg.locator('#info').screenshot(path=os.path.join(OUT, f'crossing_info_{theme}.png'))
        if theme == 'light' and width > 800: pg.locator('#info').screenshot(path=os.path.join(OUT, f'crossing_info_{theme}.png'))
        # Zustand bleibt beim Neuladen der Seite (getState) erhalten
        st0 = pg.evaluate('window.__st')
        check(st0.get('scenario') == 'bahnuebergang', f'{tag} Szenario gemerkt')
        # zurück zu anderem Szenario: scene null
        pg.select_option('#scenario', 'ampel-schleife')
        check(posted('scene')[-1] == {'id': None}, f'{tag} Wechsel sendet scene=null')
        check(pg.is_hidden('#scene-ui') and pg.is_hidden('#info'), f'{tag} Szenen-Bedienung ausgeblendet')
        pg.close()
    b.close()

print('Konsole/CSP:', errors if errors else 'keine Fehler')
if errors: fails.append('Konsolenfehler')
print('FEHLER:' if fails else 'ALLE PRÜFUNGEN OK', len(fails))
