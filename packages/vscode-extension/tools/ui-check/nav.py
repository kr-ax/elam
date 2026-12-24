# Navigation seit 0.14.0: Leiste mit Start | Sketch | Timing | Prozessor, Unterpunkte oben, Debug-Leiste im Prozessor,
# Pipeline „Einfach/Ausführlich“ mit Mehrtaktdiagramm oben. Prüft Sichtbarkeit, Ansichtsmeldungen, gemerkten Zustand,
# das einfache Schaltbild (Forwarding, Sprung, Speicher) und macht Screenshots aller Bereiche.
# Aufruf: node tools/ui-check/gen.ts /tmp/m0-ui && node tools/ui-check/gen-nav.ts /tmp/m0-ui && M0_UI=/tmp/m0-ui python3 tools/ui-check/nav.py
import json, os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
D = json.load(open(os.path.join(OUT, 'nav-snaps.json')))
errors, fails = [], []

def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

with sync_playwright() as p:
    b = p.chromium.launch()

    def page(theme, width, height=900):
        pg = b.new_page(viewport={'width': width, 'height': height})
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errors.append(m.text[:160]) if m.type == 'error' else None)
        pg.goto('file://' + os.path.join(OUT, f'page_start_{theme}.html'))
        pg.evaluate('m => window.postMessage(m, "*")', {'type': 'functions', 'functions': D['functions']})
        return pg

    def feed(pg, snap, f='ampel.elf'):
        pg.evaluate('a => window.postMessage({type:"state", snapshot:a[0], file:a[1], speedValue:"1"}, "*")', [snap, f])
        pg.wait_for_timeout(120)

    def listing(pg):
        pg.evaluate('m => window.postMessage(m, "*")', {'type': 'listing', 'listing': D['listing'], 'address': None})
        pg.wait_for_timeout(80)

    def mini(pg): return 'mini' in (pg.get_attribute('#shell', 'class') or '').split()
    def crossing(pg):
        pg.select_option('#scenario', 'bahnuebergang')
        for s in D['crossing']:
            pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"bahnuebergang.elf", speedValue:"1"}, "*")', s)
        pg.wait_for_timeout(250)

    last = lambda pg, cmd: (pg.evaluate('c => (window.__posted || []).filter(m => m.cmd === c).map(m => m.value)', cmd) or [None])[-1]
    vis = lambda pg, sel: pg.is_visible(sel)
    shot = lambda pg, name, full=False: pg.screenshot(path=os.path.join(OUT, name + '.png'), full_page=full)

    # ------------------------------------------------------------------ Ablauf dunkel, breit
    pg = page('dark', 1280)
    feed(pg, D['halted']); listing(pg)
    check(vis(pg, '#tab-start') and 'active' in pg.get_attribute('#nav-start', 'class'), 'Beim Öffnen: Start')
    names = [pg.inner_text(f'#nav-{a} .lbl').split('\n')[0] for a in ('start', 'sketch', 'timing', 'pins', 'timer', 'cpu')]
    check(names == ['Start', 'Lernsituation', 'Signale', 'Pins', 'Timer', 'Prozessor'], f'Bereichsnamen, unabhängig von der Lernsituation: {names}')
    check(not vis(pg, '#nav-mqtt'), 'MQTT nur bei der Wetterstation')
    check(vis(pg, '#scenario'), 'Lernsituation oben sichtbar')
    check(not vis(pg, '#dbg-on'), 'Start: keine Debug-Leiste')
    shot(pg, 'nav_1_start')

    pg.click('#nav-sketch')
    # seit 0.15.0: Sketch nur Lernsituation, Pinout liegt im Prozessor
    check(vis(pg, '#view-parts') and vis(pg, '#con-wrap') and pg.locator('#tab-hw .subtabs').count() == 0, 'Sketch: Lernsituation ohne Unterpunkte, Konsole')
    check(not vis(pg, '#dbg-on') and not vis(pg, '#view-timing') and not vis(pg, '#view-chip'), 'Sketch: ohne Debug-Leiste, Timing, Pinout')
    check(last(pg, 'tview') in (None, False), 'Sketch: Timing nicht bestellt')
    crossing(pg); shot(pg, 'nav_2_sketch_lernsituation', True)

    pg.click('#nav-timing')
    check(vis(pg, '#view-timing') and not vis(pg, '#view-parts') and vis(pg, '#con-wrap'), 'Timing: Diagramm ohne Lernsituation, mit Konsole')
    check(last(pg, 'tview') is True, 'Timing: Ereignisse bestellt')
    check('7 Pins' in pg.inner_text('#t-info'), 'Timing: 3 Ausgänge und 4 benannte Eingänge (' + pg.inner_text('#t-info') + ')')
    shot(pg, 'nav_4_timing', True)

    pg.click('#nav-sketch')
    check(vis(pg, '#view-parts') and not vis(pg, '#view-chip'), 'Sketch zeigt wieder die Lernsituation')
    check(last(pg, 'tview') is False, 'Sketch: Timing abbestellt')

    pg.select_option('#scenario', 'ampel'); feed(pg, D['halted'])
    pg.click('#nav-cpu')
    check(vis(pg, '#sub-code') and vis(pg, '#dbg-on') and vis(pg, '#step'), 'Prozessor: Assembler mit Debug-Leiste')
    check(not vis(pg, '#con-wrap') and not vis(pg, '#view-parts'), 'Prozessor: ohne Konsole und Lernsituation')
    subs = pg.eval_on_selector_all('#tab-dbg .subtabs button', 'e => e.filter(x => x.offsetParent).map(x => x.textContent)')
    check(subs == ['Assembler', 'Codespeicher', 'Stack', 'Pipeline'], f'Prozessor: Unterpunkte (seit 0.18.0 ohne Pinout/Timer) {subs}')
    # Pinout (seit 0.15.0, Variante A: mit Debug-Leiste)
    pg.click('#nav-pins'); feed(pg, D['halted'])
    check(vis(pg, '#view-chip') and not vis(pg, '#dbg-on') and not vis(pg, '#sub-code') and not vis(pg, '#crumb-back'), 'Pins: eigener Bereich ohne Debug-Leiste, Ort steht nur in der Leiste')
    check(pg.locator('#chip .pg').count() >= 45, 'Pinout: Pins gezeichnet')
    check(last(pg, 'pview') is False and last(pg, 'sview') is False, 'Pinout: Pipeline/Stack abbestellt')
    shot(pg, 'nav_3_prozessor_pinout')
    pg.click('#nav-cpu'); pg.click('#sub-code-btn')
    listing(pg); feed(pg, D['halted'])
    check(pg.locator('#listing .ln.pc').count() == 1, 'Assembler: PC-Zeile markiert')
    shot(pg, 'nav_5_prozessor_assembler')

    pg.click('#sub-mem-btn'); feed(pg, D['halted'])
    check(last(pg, 'mview') == 0x08000000, f'Codespeicher bestellt Flash ({last(pg, "mview")})')
    check('Flash' in pg.inner_text('#m-region'), 'Codespeicher zeigt Flash: ' + pg.inner_text('#m-region'))
    shot(pg, 'nav_6_prozessor_codespeicher')
    pg.click('#sub-stack-btn'); feed(pg, D['halted'])
    check(last(pg, 'sview') is True and last(pg, 'mview') is None, 'Stack bestellt, Speicher abbestellt')
    shot(pg, 'nav_7_prozessor_stack')

    pg.click('#sub-pipe-btn')
    check(last(pg, 'pview') is True, 'Pipeline bestellt')
    check(vis(pg, '#sdp') and not vis(pg, '#dp') and 'active' in pg.get_attribute('#p-simple', 'class'), 'Pipeline: einfaches Schaltbild voreingestellt')
    top = pg.eval_on_selector_all('#sub-pipe h3', 'e => e.map(x => x.textContent)')
    check(top[:3] == ['Mehrtaktdiagramm', 'Schaltbild', 'Stufen im aktuellen Takt'], f'Pipeline: Reihenfolge {top[:3]}')
    pipe = D['pipe']
    # Forwarding
    feed(pg, pipe[D['fwd']])
    fw = pg.eval_on_selector('#sdp', 'e => { const p = [...e.querySelectorAll("path.w")].find(x => x.classList.contains("s2")); return p ? p.getAttribute("d") : null; }')
    fwl = pg.eval_on_selector('#sdp', 'e => [...e.querySelectorAll("text")].map(t => t.textContent).find(t => t.startsWith("Forwarding")) || ""')
    check(fw is not None and fwl.startswith('Forwarding aus'), f'Einfach: Forwarding grün ({fwl})')
    ex = pipe[D['fwd']]['pipeline']['stages'][2]['slot']['text']
    hdr = pg.eval_on_selector('#sdp', 'e => [...e.querySelectorAll("text.ins")].map(t => t.textContent)')
    check(len(hdr) == 5 and hdr[2].startswith(ex[:20]), f'Einfach: EX-Kopf zeigt Befehl ({hdr[2]} / {ex})')
    shot(pg, 'nav_8_prozessor_pipeline_einfach'); pg.locator('#p-simple-box').screenshot(path=os.path.join(OUT, 'nav_8b_schaltbild_forwarding.png'))
    # Sprung
    feed(pg, pipe[D['br']])
    red = pg.eval_on_selector('#sdp', 'e => [...e.querySelectorAll("path.w")].some(x => x.classList.contains("s3"))')
    check(red, 'Einfach: Sprung rot'); pg.locator('#p-simple-box').screenshot(path=os.path.join(OUT, 'nav_8c_schaltbild_sprung.png'))
    # Speicherzugriff
    feed(pg, pipe[D['mem']])
    mt = pg.eval_on_selector('#sdp', 'e => [...e.querySelectorAll("text")].map(t => t.textContent).filter(t => /^(LESEN|SCHREIBEN)/.test(t))')
    check(len(mt) == 1, f'Einfach: Datenspeicher LESEN/SCHREIBEN ({mt})'); pg.locator('#p-simple-box').screenshot(path=os.path.join(OUT, 'nav_8d_schaltbild_speicher.png'))
    # leere Pipeline-Leitungen: Forwarding/Sprung ohne Ereignis unsichtbar
    feed(pg, pipe[0])
    hid = pg.eval_on_selector('#sdp', 'e => [...e.querySelectorAll("path.w.hid")].length')
    check(hid >= 1, f'Einfach: unbenutzte Sonderwege ausgeblendet ({hid})')
    pg.click('#p-full'); feed(pg, pipe[D['fwd']])
    check(vis(pg, '#dp') and not vis(pg, '#sdp'), 'Ausführlich zeigt altes Schaltbild')
    check(pg.evaluate('window.__st.pfull') is True, 'Ausführlich wird gemerkt')
    shot(pg, 'nav_9_prozessor_pipeline_ausfuehrlich')
    pg.click('#p-simple')

    pg.click('#nav-timer'); feed(pg, D['halted'])
    check(last(pg, 'tmview') is True and last(pg, 'pview') is False, 'Timer bestellt, Pipeline abbestellt')
    shot(pg, 'nav_10_prozessor_timer')

    pg.click('#nav-start'); pg.click('#nav-cpu')
    check(vis(pg, '#sub-pipe'), 'Prozessor merkt Unterpunkt (Pipeline)')
    st = pg.evaluate('window.__st')
    check(st.get('area') == 'cpu' and st.get('sub') == 'pipe' and 'view' not in st, f'Zustand gespeichert {st}')
    # Einklappen
    pg.click('#nav-fold')
    wn = pg.eval_on_selector('nav.side', 'e => e.getBoundingClientRect().width')
    check(wn <= 50 and not vis(pg, '#nav-cpu .lbl'), f'Leiste eingeklappt ({wn:.0f} px)')
    check(pg.evaluate('window.__st.navFold') is True, 'Einklappen gemerkt')
    pg.click('#nav-fold')
    check(pg.eval_on_selector('nav.side', 'e => e.getBoundingClientRect().width') > 120, 'Leiste ausgeklappt')
    pg.close()

    # ------------------------------------------------------------------ Gespeicherter Zustand beim Öffnen
    # Alte Stände (bis 0.13.x): tab = 'dbg', sub = 'mem'
    html = open(os.path.join(OUT, 'page_start_dark.html'), encoding='utf-8').read()
    for name, stv in (('nav_state_new', '{area:"cpu",sub:"stack",view:"chip",navMini:true,pfull:true}'), ('nav_state_old', '{tab:"mem",view:"timing"}'), ('nav_state_chip', '{area:"cpu",sub:"chip"}')):
        h = html.replace('window.__st={};', 'window.__st=' + stv + ';', 1)
        open(os.path.join(OUT, name + '.html'), 'w', encoding='utf-8').write(h)
    pg = page('dark', 1100); pg.goto('file://' + os.path.join(OUT, 'nav_state_new.html'))
    check(vis(pg, '#tab-start') and 'mini' in pg.get_attribute('#shell', 'class'), 'Neuer Stand: Start, Leiste eingeklappt')
    pg.click('#nav-cpu'); check(vis(pg, '#sub-stack'), 'Neuer Stand: Prozessor → Stack')
    pg.click('#nav-sketch'); check(vis(pg, '#view-parts') and not vis(pg, '#view-chip'), 'Stand mit view=chip (bis 0.14.2): Sketch → Lernsituation')
    pg.click('#nav-cpu'); pg.click('#sub-pipe-btn'); check(vis(pg, '#dp'), 'Neuer Stand: Pipeline ausführlich')
    pg.close()
    pg = page('dark', 1100); pg.goto('file://' + os.path.join(OUT, 'nav_state_old.html'))
    pg.click('#nav-cpu'); check(vis(pg, '#sub-mem'), 'Alter Stand tab=mem: Prozessor → Codespeicher')
    pg.click('#nav-sketch'); check(vis(pg, '#view-parts'), 'Alter Stand view=timing: Sketch → Lernsituation')
    pg.close()
    pg = page('dark', 1100); pg.goto('file://' + os.path.join(OUT, 'nav_state_chip.html'))
    pg.click('#nav-cpu'); check(vis(pg, '#sub-code') and not vis(pg, '#view-chip'), 'Alter Stand sub=chip: Prozessor → Assembler (Pins ist eigener Bereich)')
    pg.close()

    # ------------------------------------------------------------------ hell, schmal
    pg = page('light', 1280); feed(pg, D['halted'])
    pg.click('#nav-sketch'); crossing(pg); shot(pg, 'nav_11_hell_sketch')
    pg.select_option('#scenario', 'ampel'); pg.click('#nav-cpu'); pg.click('#sub-pipe-btn'); feed(pg, D['pipe'][D['fwd']])
    shot(pg, 'nav_12_hell_pipeline'); pg.close()
    pg = page('dark', 760); pg.click('#nav-fold'); pg.click('#nav-sketch'); crossing(pg)
    over = pg.evaluate('document.documentElement.scrollWidth - innerWidth')
    check(over <= 2, f'schmal: kein waagrechtes Scrollen ({over} px)')
    shot(pg, 'nav_13_schmal_eingeklappt'); pg.close()
    # VS Code neben Code, Dateiliste und Chat (seit 0.31.1): Alles in der Kopfleiste bleibt erreichbar, breite Kästen rollen in sich
    for w in (360, 393, 534, 700):
        pg = page('light', w); feed(pg, D['pipe'][D['fwd']])
        check(mini(pg) == (w < 700), f'{w} px: Leiste {"eingeklappt" if w < 700 else "ausgeklappt"} (seit 0.32.0)')
        if mini(pg): pg.click('#nav-fold')
        drin = pg.evaluate('[...document.querySelectorAll("#hx button, #hx select, .toolsw label")].filter((e) => e.getClientRects().length).every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; })')
        check(drin, f'{w} px: Kopfleiste und Startseite ragen nicht aus dem Fenster')
        pg.click('#nav-sketch'); pg.click('#con-tog'); pg.wait_for_timeout(60)      # Konsole offen neben der Leiste: „Leeren“ ist zu sehen
        drin = pg.evaluate('[...document.querySelectorAll(".con-head button, .con-in > *")].every((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= innerWidth; })')
        over = pg.evaluate('document.documentElement.scrollWidth - innerWidth'); check(drin and over <= 0, f'{w} px: offene Konsole ragt nicht aus dem Fenster ({over} px)')
        pg.click('#nav-fold')
        for nav in ('sketch', 'timing', 'pins', 'timer', 'cpu'):
            pg.click('#nav-' + nav)
            for sub in ('code', 'mem', 'stack', 'pipe') if nav == 'cpu' else ('',):
                if sub: pg.click(f'#sub-{sub}-btn')
                pg.wait_for_timeout(60); over = pg.evaluate('document.documentElement.scrollWidth - innerWidth'); check(over <= 0, f'{w} px {nav} {sub}: kein waagrechtes Rollen ({over} px)')
        pg.close()
    # Ohne eigene Wahl folgt die Leiste der Breite, danach bleibt sie, wie der Nutzer sie gestellt hat (seit 0.32.0)
    def breite(pg, w): pg.set_viewport_size({'width': w, 'height': 900}); pg.wait_for_timeout(80)
    pg = page('light', 534); folge = [mini(pg)]
    for w in (1000, 699, 700): breite(pg, w); folge.append(mini(pg))
    check(folge == [True, False, True, False] and pg.evaluate('window.__st.navFold') is None, f'Leiste folgt der Breite {folge}')
    # ein verstecktes Fenster meldet kurz 1 px (auch jede ganzseitige Aufnahme): Die Leiste bleibt, sonst verschöbe sich der Versuchsaufbau
    pg.evaluate("() => { window.__iw = Object.getOwnPropertyDescriptor(window, 'innerWidth'); Object.defineProperty(window, 'innerWidth', { value: 1, configurable: true }); window.dispatchEvent(new Event('resize')); }"); versteckt = mini(pg)
    pg.evaluate("() => { Object.defineProperty(window, 'innerWidth', window.__iw); window.dispatchEvent(new Event('resize')); }"); check([versteckt, mini(pg)] == [False, False], f'verstecktes Fenster ändert die Leiste nicht {versteckt}')
    breite(pg, 534); pg.click('#nav-fold'); folge = [mini(pg)]; breite(pg, 1000); breite(pg, 534); folge.append(mini(pg)); pg.click('#nav-fold'); breite(pg, 1000); folge.append(mini(pg))
    check(folge == [False, False, True], f'eigene Wahl bleibt {folge}'); pg.close()
    for w, stv, soll in ((534, '{navFold:false}', False), (1100, '{navFold:true}', True), (1100, '{navMini:true}', True), (534, '{navMini:false}', True), (1100, '{navMini:false}', False)):
        open(os.path.join(OUT, 'nav_leiste.html'), 'w', encoding='utf-8').write(html.replace('window.__st={};', 'window.__st=' + stv + ';', 1))
        pg = page('dark', w); pg.goto('file://' + os.path.join(OUT, 'nav_leiste.html')); check(mini(pg) == soll, f'gemerkter Zustand {stv} bei {w} px'); pg.close()
    b.close()

errors = [e for e in errors if 'Content Security Policy' not in e]
check(not errors, 'keine Fehler: ' + '; '.join(errors[:3]))
print('\n'.join(['FEHLER: ' + f for f in fails]) if fails else 'FERTIG alles ok')
