# Erklärungen auf Wunsch (seit 0.14.2): Hinweistexte sind zu und werden über das i-Symbol eingeblendet,
# die Timer-Karten „Was der Timer gerade rechnet“, „So läuft ein Durchgang ab“ und „Formeln und Rechenweg“ sind eingeklappt.
# Geöffnete Hinweise bleiben im Zustand (vscode.setState) gemerkt. Wichtige Zustandsmeldungen bleiben sichtbar.
# Aufruf: node tools/ui-check/gen.ts /tmp/m0-ui && node tools/ui-check/gen-nav.ts /tmp/m0-ui && M0_UI=/tmp/m0-ui python3 tools/ui-check/info.py
import json, os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
D = json.load(open(os.path.join(OUT, 'nav-snaps.json')))
errors, fails = [], []

def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

KEYS = ['dbg', 'mem', 'memcol', 'stack', 'pipe', 'pcol']   # seit 0.20.0: Timer hat „Details“, Signale kein i mehr
FOLD = ['tm-calc', 'tm-run', 'tm-form']

with sync_playwright() as p:
    b = p.chromium.launch()

    def page(theme='dark', width=1280, height=900, url=None):
        pg = b.new_page(viewport={'width': width, 'height': height})
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errors.append(m.text[:160]) if m.type == 'error' else None)
        pg.goto(url or 'file://' + os.path.join(OUT, f'page_start_{theme}.html'))
        pg.evaluate('m => window.postMessage(m, "*")', {'type': 'functions', 'functions': D['functions']})
        return pg

    def feed(pg, snap, f='ampel.elf'):
        pg.evaluate('a => window.postMessage({type:"state", snapshot:a[0], file:a[1], speedValue:"1"}, "*")', [snap, f])
        pg.wait_for_timeout(120)

    def listing(pg):
        pg.evaluate('m => window.postMessage(m, "*")', {'type': 'listing', 'listing': D['listing'], 'address': None})
        pg.wait_for_timeout(80)

    shot = lambda pg, name, full=False: pg.screenshot(path=os.path.join(OUT, name + '.png'), full_page=full)
    hidden = lambda pg, k: pg.evaluate('k => Array.from(document.querySelectorAll("[data-ibox=\\"" + k + "\\"]")).every(e => e.hidden)', k)
    shown = lambda pg, k: pg.evaluate('k => Array.from(document.querySelectorAll("[data-ibox=\\"" + k + "\\"]")).every(e => !e.hidden)', k)
    opened = lambda pg, k: pg.evaluate('k => document.querySelector("[data-ifold=\\"" + k + "\\"]").classList.contains("open")', k)

    pg = page(); feed(pg, D['halted']); listing(pg)
    for k in KEYS:
        n = pg.evaluate('k => [document.querySelectorAll(".ibtn[data-info=\\"" + k + "\\"]").length, document.querySelectorAll("[data-ibox=\\"" + k + "\\"]").length]', k)
        check(n[0] == 1 and n[1] >= 1, f'{k}: ein i-Knopf, {n[1]} Kasten')
        check(hidden(pg, k), f'{k}: anfangs zu')
    for k in FOLD:
        check(not opened(pg, k), f'{k}: Karte anfangs eingeklappt')

    # Prozessor/Codespeicher
    pg.click('#nav-cpu'); pg.click('#sub-mem-btn')
    check(not pg.is_visible('text=Little Endian'), 'Codespeicher: Little-Endian-Text verborgen')
    shot(pg, 'info_1_codespeicher_zu')
    pg.click('.ibtn[data-info="mem"]')
    check(pg.is_visible('text=Little Endian') and 'on' in pg.get_attribute('.ibtn[data-info="mem"]', 'class'), 'Codespeicher: i blendet ein')
    check(pg.get_attribute('.ibtn[data-info="mem"]', 'aria-expanded') == 'true', 'aria-expanded = true')
    pg.click('.ibtn[data-info="memcol"]')
    check(pg.is_visible('.hnote'), 'Codespeicher: Farben eingeblendet')
    shot(pg, 'info_2_codespeicher_offen')
    pg.click('[data-ibox="memcol"] .ix')
    check(hidden(pg, 'memcol') and 'on' not in pg.get_attribute('.ibtn[data-info="memcol"]', 'class'), 'Codespeicher: ✕ schließt')

    # Debug-Text dynamisch
    pg.click('.ibtn[data-info="dbg"]')
    check('Haltepunkt' in pg.inner_text('#dbg-hint') and pg.is_visible('#dbg-hint'), 'Debug-Text sichtbar und gefüllt')
    check(pg.locator('[data-ibox="dbg"] .ix').count() == 1, 'Debug-Kasten behält ✕ nach Textwechsel')
    pg.click('.ibtn[data-info="dbg"]')

    # Stack
    pg.click('#sub-stack-btn'); feed(pg, D['halted'])
    check(not pg.is_visible('text=Der Stack wächst'), 'Stack: Text verborgen')
    shot(pg, 'info_3_stack_zu')

    # Pipeline
    pg.click('#sub-pipe-btn'); feed(pg, D['pipe'][D['fwd']])
    check(not pg.is_visible('text=Lehrbuchmodell:') and not pg.is_visible('#p-hint'), 'Pipeline: Lehrbuchmodell und Erklärung verborgen')
    check(pg.is_visible('#p-diag'), 'Pipeline: Mehrtaktdiagramm sichtbar')
    shot(pg, 'info_4_pipeline_zu')
    pg.click('.ibtn[data-info="pipe"]'); pg.click('.ibtn[data-info="pcol"]')
    check(pg.is_visible('text=Lehrbuchmodell:') and pg.is_visible('#p-hint') and len(pg.inner_text('#p-hint')) > 20, 'Pipeline: i blendet beides ein')
    check(pg.is_visible('#p-simple-box .ibox'), 'Pipeline: Farben einfach sichtbar')
    pg.click('#p-full')
    check(pg.is_visible('#p-full-box .ibox'), 'Pipeline: Farben ausführlich sichtbar')
    pg.click('#p-simple')
    shot(pg, 'info_5_pipeline_offen')

    # Timer
    pg.click('#nav-timer'); feed(pg, D['halted'])
    check(not pg.is_visible('text=Hardware-Timer als Blockschaltbild'), 'Timer: Einleitung verborgen')
    check(pg.is_visible('#tm-state'), 'Timer: Zustandsmeldung sichtbar')
    check(not pg.is_visible('#tm-meas') and not pg.is_visible('.tmexpl'), 'Timer: Karteninhalte verborgen')
    # seit 0.20.0: Rechner eingeklappt, Erklärklappen erst mit „Details“, Zusatztexte im Schaltbild ausgeblendet
    check(not pg.is_visible('#tc-clk1') and pg.is_visible('.tmfb[data-info="tm-c1"]'), 'Timer: Rechner eingeklappt')
    check(not pg.is_visible('.tmfb[data-info="tm-calc"]') and not pg.is_visible('text=TIMx_SR Bit 0'), 'Timer: ohne Details keine Erklärklappen/Zusatztexte')
    check(pg.is_visible('#tm-isr-n') and pg.is_visible('text=freigegeben (ISER)'), 'Timer: Live-Angaben bleiben')
    pg.click('.tmfb[data-info="tm-c1"]')
    check(pg.is_visible('#tc-clk1') and pg.is_visible('text=STM32duino zieht selbst 1 ab'), 'Timer: Rechner aufgeklappt mit STM32duino-Hinweis')
    pg.set_viewport_size({'width': 1280, 'height': 1800}); pg.wait_for_timeout(100)
    shot(pg, 'info_6_timer_zu', True)
    pg.check('#tm-det'); pg.wait_for_timeout(50)
    check(pg.is_visible('text=TIMx_SR Bit 0') and pg.is_visible('.tmfb[data-info="tm-calc"]'), 'Timer: Details blendet Zusatztexte und Klappen ein')
    pg.click('.tmfb[data-info="tm-calc"]'); pg.click('.tmfb[data-info="tm-form"]')
    check(opened(pg, 'tm-calc') and pg.is_visible('#tm-meas') and pg.is_visible('.tmform.tmgap .tmexpl'), 'Timer: Karten aufgeklappt')
    check(not opened(pg, 'tm-run'), 'Timer: andere Karte bleibt zu')
    check(pg.get_attribute('.tmfb[data-info="tm-calc"]', 'aria-expanded') == 'true', 'Timer: aria-expanded')
    shot(pg, 'info_7_timer_offen', True)

    # gemerkt
    info = (pg.evaluate('window.__st') or {}).get('info') or {}
    check(set(info) == {'mem', 'pipe', 'pcol', 'tm-c1', 'tm-calc', 'tm-form'}, 'Zustand gemerkt: ' + ','.join(sorted(info)))

    # Timing
    pg.set_viewport_size({'width': 1280, 'height': 900})
    pg.select_option('#scenario', 'bahnuebergang')
    for s in D['crossing']:
        pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"bahnuebergang.elf", speedValue:"1"}, "*")', s)
    pg.wait_for_timeout(250); pg.click('#nav-timing'); pg.wait_for_timeout(150)
    check(not pg.is_visible('.thint'), 'Timing: allgemeiner Text verborgen')
    check(pg.evaluate('() => !document.getElementById("t-note").closest(".ibox")'), 'Timing: Zustandszeile (t-note) nicht hinter i')
    rows = pg.evaluate('() => { const r = document.querySelector(".tbar").getBoundingClientRect(); return r.height; }')
    check(rows < 45, f'Timing: Leiste bleibt einzeilig ({rows:.0f} px)')
    shot(pg, 'info_8_timing_zu')
    # seit 0.20.0: keine Infozeile und kein i mehr in Signale
    check(pg.locator('.ibtn[data-info="timing"]:visible').count() == 0 and pg.is_hidden('#t-info'), 'Timing: ohne Infozeile und i')

    # schmal (520 px): i-Knöpfe brechen mit um und machen nichts breiter. Hex-Ansicht/Pipeline sind schon in 0.14.1
    # breiter als 520 px (Codespeicher 256 px, Pipeline 306 px Überstand) – darum nur die Timing-Leiste prüfen.
    pg.set_viewport_size({'width': 520, 'height': 900}); pg.wait_for_timeout(100)
    sx = pg.evaluate('() => document.documentElement.scrollWidth - document.documentElement.clientWidth')
    check(sx <= 1, f'schmal: Timing ohne waagrechtes Scrollen ({sx} px)')
    b.close()

# Zustand gemerkt: Seite mit gespeichertem Zustand öffnen
with sync_playwright() as p:
    b = p.chromium.launch()
    html = open(os.path.join(OUT, 'page_start_dark.html'), encoding='utf-8').read()
    h = html.replace('window.__st={};', 'window.__st={info:{pipe:true,"tm-run":true}};', 1)
    open(os.path.join(OUT, 'info_state.html'), 'w', encoding='utf-8').write(h)
    pg = b.new_page(viewport={'width': 1280, 'height': 900})
    pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    pg.goto('file://' + os.path.join(OUT, 'info_state.html')); pg.wait_for_timeout(150)
    pg.click('#nav-cpu'); pg.click('#sub-pipe-btn')
    check(pg.is_visible('text=Lehrbuchmodell:') and 'on' in pg.get_attribute('.ibtn[data-info="pipe"]', 'class'), 'Gemerkt: Pipeline-Erklärung offen')
    check(not pg.is_visible('[data-ibox="pcol"]'), 'Gemerkt: Farben weiter zu')
    pg.click('#nav-timer')
    check(pg.evaluate('() => document.querySelector("[data-ifold=\\"tm-run\\"]").classList.contains("open")'), 'Gemerkt: Karte Durchgang offen')
    b.close()

check(not errors, 'keine Fehler: ' + '; '.join(errors[:3]))
print('FERTIG alles ok' if not fails else f'FERTIG {len(fails)} Fehler')
