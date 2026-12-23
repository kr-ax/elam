# Menüführung seit 0.18.0: Leiste mit Namen der Lernsituation, „Beobachten“ (Signale, Pins, Timer, MQTT nur bei MQTT),
# „Für Fortgeschrittene“ (Prozessor); Hinweis, was benutzt wird; „Dazu ansehen“ mit Vorauswahl; Rückweg; Pinschilder;
# Kopfleiste mit Zustandsplakette, Tempo-Pop-up und Programm-Taste (seit 0.18.2); Einzelschritt ohne Debug-Kästchen.
# Seit 0.19.0: drei Gruppen, Musterlösung als Menüpunkt, keine „Dazu ansehen“-Chips, Rückweg mit kurzem Namen,
# Konsole eingeklappt bis zur ersten Ausgabe, Fokus-/Beamermodus.
# Vorher: node tools/ui-check/gen.ts && node tools/ui-check/gen-crossing.ts
import json, os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
C = json.load(open(os.path.join(OUT, 'crossing-snaps.json')))
S = json.load(open(os.path.join(OUT, 'snaps.json')))
fails, errors = [], []
def check(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c: fails.append(m)

with sync_playwright() as p:
    b = p.chromium.launch()
    for theme, width in (('dark', 1280), ('light', 1280), ('dark', 760)):
        tag = f'[{theme} {width}]'
        pg = b.new_page(viewport={'width': width, 'height': 900})
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto('file://' + os.path.join(OUT, f'page_{theme}.html'))
        posted = lambda cmd: pg.evaluate('c => (window.__posted || []).filter(m => m.cmd === c).map(m => m.value)', cmd)
        feed = lambda s, f='bahnuebergang.elf': (pg.evaluate('a => window.postMessage({type:"state", snapshot:a[0], file:a[1], speedValue:"1"}, "*")', [s, f]), pg.wait_for_timeout(120))
        first = lambda sel: pg.inner_text(sel).split('\n')[0]
        # Blinkly: kein MQTT, keine Musterlösungs-Box ohne Lösung, Zustandsplakette
        feed(S['blink'], 'firmware.elf')
        check(pg.is_hidden('#nav-mqtt'), f'{tag} Blinkly: kein MQTT in der Leiste')
        check(first('#nav-sketch .lbl') == 'Lernsituation' and pg.is_hidden('#grp-ls') and pg.get_attribute('#nav-sketch', 'title') == 'Blinkly', f'{tag} Leiste: fester Eintrag „Lernsituation“, Name im Tooltip: {first("#nav-sketch .lbl")}')
        check(pg.inner_text('#st-word') == 'Läuft' and '●' in pg.inner_text('#st-pill') and ' s' in pg.inner_text('#st-time'), f'{tag} Plakette: {pg.inner_text("#st-pill")}')
        check(pg.inner_text('#msg') == '', f'{tag} keine Meldungszeile ohne Fehler')
        # Kopfleiste seit 0.18.2: ▶ ❚❚ ⟲ als Symbole, Tempo als Pop-up im selben Segment, Programm-Taste + Musterlösung
        check(pg.is_visible('#speed') and pg.is_hidden('#load'), f'{tag} Tempo sichtbar im Segment, „Anderes Programm laden …“ im Menü')
        check(pg.locator('.hx > *:visible').count() <= 5 and pg.locator('.hx label').count() == 0, f'{tag} Kopfleiste: Marke, Lernsituation, Ablauf, rechte Gruppe (kein Label)')
        check(pg.is_hidden('#pause') and pg.inner_text('#start').strip() == '❚❚' and pg.get_attribute('#start', 'aria-label') == 'Pause' and not pg.is_disabled('#start'), f'{tag} im Lauf: eine Taste, sie hält an')
        check(pg.is_hidden('#con-out') and pg.inner_text('#con-info') == '' and pg.get_attribute('#con-tog', 'aria-expanded') == 'false', f'{tag} Konsole eingeklappt, ohne Hinweistext')
        check(pg.is_hidden('#s-cycles'), f'{tag} Zyklen erst auf Klick'); pg.click('#st-pill'); check(pg.is_visible('#s-cycles') and pg.is_visible('#file'), f'{tag} Zyklen und Datei an der Zustandsanzeige'); pg.keyboard.press('Escape'); check(pg.is_hidden('#s-cycles'), f'{tag} Esc schließt sie')
        pg.click('#con-tog'); check(pg.is_visible('#con-out'), f'{tag} Konsole aufklappbar'); pg.click('#con-tog')
        check(pg.inner_text('#nav-fold').strip() == '«' and pg.get_attribute('#nav-fold', 'aria-label') == 'Leiste einklappen', f'{tag} Leiste einklappen nur als Symbol')
        check(pg.locator('#nav-sketch small, #nav-cpu small').count() == 0, f'{tag} Leiste ohne feste Untertitel')
        pg.select_option('#speed', '0.1'); check(posted('speed')[-1] == '0.1', f'{tag} Tempo gewählt')
        hx = pg.locator('#hx').bounding_box()
        if width >= 1280: check(hx['height'] < 70, f'{tag} Kopfleiste einzeilig ({hx["height"]:.0f} px)')
        pg.click('#more-btn'); check(pg.is_visible('#load') and pg.is_visible('#auto') and 'Anderes Programm laden' in pg.inner_text('#load'), f'{tag} Programm-Menü öffnet')
        check(pg.inner_text('#prog-name') in ('Eigenes Programm', 'Programm wählen'), f'{tag} Taste: {pg.inner_text("#prog-name")}')
        pg.keyboard.press('Escape'); check(pg.is_hidden('#more-menu'), f'{tag} Esc schließt das Menü')
        pg.click('#more-btn'); pg.click('#auto'); check(len(posted('autoFind')) >= 1 and pg.is_hidden('#more-menu'), f'{tag} „Automatisch suchen“ sendet autoFind')
        # nach dem Bauen: Plakette „Neu geladen“
        rd = dict(S['blink']); rd['state'] = 'ready'
        pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"firmware.elf", ownFile:"/p/.pio/build/x/firmware.elf", ownAuto:true, fresh:true, speedValue:"1"}, "*")', rd); pg.wait_for_timeout(100)
        check(pg.get_attribute('#start', 'aria-label') == 'Start' and pg.inner_text('#start').strip() == '▶', f'{tag} geladen: dieselbe Taste startet')
        check(pg.inner_text('#st-word') == 'Neu geladen' and 'Start' in pg.inner_text('#st-time'), f'{tag} Plakette nach dem Bauen: {pg.inner_text("#st-pill")}')
        check('PlatformIO' in (pg.get_attribute('#more-btn', 'title') or ''), f'{tag} Tooltip nennt die Herkunft')
        pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"x", ownFile:"/p/f.elf", solution:"blinkly", solutions:["blinkly"], solutionSeq:7, speedValue:"1"}, "*")', rd); pg.wait_for_timeout(100)
        check(pg.inner_text('#prog-name') == 'Musterlösung' and not pg.is_disabled('#more-btn'), f'{tag} Musterlösung: Taste zeigt „Musterlösung“')
        pg.click('#more-btn'); check(pg.inner_text('#solution .ck') == '✓' and pg.inner_text('#prog-own .ck') == '', f'{tag} Menü: Häkchen bei Musterlösung')
        pg.click('#prog-own'); check(posted('solution')[-1] is None and pg.inner_text('#prog-name') != 'Musterlösung', f'{tag} zurück zum eigenen Programm')
        pg.click('#more-btn'); pg.click('#solution'); check(posted('solution')[-1] == 'blinkly' and pg.is_hidden('#more-menu'), f'{tag} Menüpunkt Musterlösung sendet solution')
        feed(S['blink'], 'firmware.elf')
        # Bahnübergang: TIM3 aktiv, Dazu ansehen, Rückweg
        pg.select_option('#scenario', 'bahnuebergang'); feed(C['real'])
        check(C['real'].get('timersOn') == ['TIM3'], 'Snapshot meldet TIM3 als laufend: %r' % C['real'].get('timersOn'))
        check(pg.locator('#side small').count() == 0, f'{tag} Leiste ohne Unterzeilen (seit 0.20.0)')
        check(pg.locator('#cx').count() == 0, f'{tag} keine „Dazu ansehen“-Chips mehr')
        if width > 800: pg.screenshot(path=os.path.join(OUT, f'nav18_lernsituation_{theme}.png'))
        pg.click('#nav-timer'); feed(C['real'])
        check('active' in pg.get_attribute('#nav-timer', 'class') and pg.is_visible('#sub-timer') and posted('tmview')[-1] is True, f'{tag} Leiste öffnet den Timer')
        mini = pg.locator('.shell.mini').count() == 1
        check(pg.is_visible('#crumb') == mini, f'{tag} Pfadzeile nur bei eingeklappter Leiste')
        if not mini: pg.click('#nav-fold'); pg.wait_for_timeout(60)
        check(pg.inner_text('#crumb-back') == '‹ Bahnübergang mit Zug' and pg.inner_text('#crumb-here') == 'Timer' and pg.locator('#crumb button').count() == 1, f'{tag} Ort einmal: {pg.inner_text("#crumb")!r}')
        # seit 0.19.1: ◫ ▾ in der Kopfleiste (eigenes Segment hinter dem Ablauf), ⇄ nur bei offener Teilung
        check(pg.is_visible('#split-btn svg') and pg.inner_text('#split-btn').strip() == '▾' and pg.get_attribute('#split-btn', 'aria-label') == 'Geteilte Ansicht' and pg.is_hidden('#swap-btn'), f'{tag} Geteilte Ansicht als Symbol in der Kopfleiste')
        sb = pg.locator('#split-btn').bounding_box(); rb = pg.locator('#speed').bounding_box()
        check(sb['x'] > rb['x'] and abs((sb['y'] + sb['height'] / 2) - (rb['y'] + rb['height'] / 2)) < 6, f'{tag} ◫ rechts neben dem Tempo')
        check(pg.is_hidden('#dbg-on') and pg.is_hidden('#tab-dbg .subtabs'), f'{tag} Timer ohne Debug-Leiste und Prozessor-Reiter')
        if width > 800: pg.screenshot(path=os.path.join(OUT, f'nav18_timer_{theme}.png'))
        pg.click('#crumb-back')
        check('active' in pg.get_attribute('#nav-sketch', 'class') and pg.is_visible('#view-parts') and pg.is_hidden('#crumb'), f'{tag} Zurück zur Lernsituation')
        check(posted('tmview')[-1] is False, f'{tag} Rückweg bestellt die Timer-Daten ab')
        if not mini: pg.click('#nav-fold'); pg.wait_for_timeout(60)
        # Pinschild der Anlage → Pins mit diesem Pin
        n = pg.locator('#stage .pintag').count()
        check(n >= 3, f'{tag} Pinschilder anklickbar ({n})')
        pg.locator('#stage .pintag', has_text='PA11').first.click(); feed(C['real'])
        check('active' in pg.get_attribute('#nav-pins', 'class') and pg.inner_text('#pdet .pname') == 'PA11', f'{tag} Pinschild PA11 öffnet Pins mit PA11')
        # Prozessor: Einzelschritt ohne Debug-Kästchen
        pg.click('#nav-cpu'); feed(C['real'])
        check(pg.is_visible('#step') and not pg.is_disabled('#step') and 'Haltepunkte beachten' in pg.inner_text('#tab-dbg .dbgbar'), f'{tag} Einzelschritt frei, Kästchen heißt „Haltepunkte beachten“')
        check('Aufruf am Stück' in pg.inner_text('#stepover'), f'{tag} „Aufruf am Stück“')
        pg.click('#step')
        check(posted('debug')[-1] is True and len(posted('step')) >= 1, f'{tag} Einzelschritt schaltet Haltepunkte ein und schrittet')
        # Wetterstation: MQTT erscheint
        pg.select_option('#scenario', 'wetterstation-mqtt'); pg.wait_for_timeout(80)
        check(pg.is_visible('#nav-mqtt'), f'{tag} Wetterstation: MQTT in der Leiste')
        pg.select_option('#scenario', 'blinkly'); pg.wait_for_timeout(80)
        check(pg.is_hidden('#nav-mqtt'), f'{tag} zurück bei Blinkly: MQTT wieder weg')
        # Fokus-/Beamermodus
        pg.select_option('#scenario', 'bahnuebergang'); feed(C['real']); pg.click('#nav-pins'); feed(C['real'])
        pg.click('#focus-btn'); pg.wait_for_timeout(80)
        check(pg.is_hidden('#hx') and pg.is_hidden('#side') and pg.is_hidden('#con-wrap') and pg.is_visible('#fbar') and pg.is_visible('#stage'), f'{tag} Fokus: nur Lernsituation + kleine Leiste')
        check('active' in pg.get_attribute('#nav-sketch', 'class') and pg.inner_text('#f-state').startswith(pg.inner_text('#st-word')), f'{tag} Fokus zeigt die Lernsituation und den Zustand: {pg.inner_text("#f-state")}')
        cmd = 'pause' if pg.get_attribute('#f-start', 'aria-label') == 'Pause' else 'start'
        n0 = len(posted(cmd)); pg.click('#f-start'); check(pg.is_hidden('#f-pause') and len(posted(cmd)) == n0 + 1, f'{tag} Fokus: eine Taste für Start und Pause ({cmd})')
        pg.keyboard.press('Escape'); pg.wait_for_timeout(60)
        check(pg.is_visible('#hx') and pg.is_hidden('#fbar') and 'active' in pg.get_attribute('#nav-pins', 'class'), f'{tag} Esc beendet Fokus, zurück bei Pins')
        pg.locator('body').press('f'); check(pg.is_visible('#fbar'), f'{tag} Taste F startet Fokus')
        pg.click('#f-exit'); check(pg.is_hidden('#fbar') and pg.is_visible('#hx'), f'{tag} „✕ Fokus beenden“')
        sx = pg.evaluate('() => document.documentElement.scrollWidth - document.documentElement.clientWidth')
        check(sx <= 1, f'{tag} kein waagrechter Überlauf ({sx})')
        pg.close()
    b.close()
print('Konsole/Fehler:', errors or 'keine')
print('FEHLER:', len(fails) + len(errors))
