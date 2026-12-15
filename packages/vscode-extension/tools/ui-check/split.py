# Nebeneinander (seit 0.18.0): Lernsituation links, Signale/Pins/Timer rechts, gleichzeitig sichtbar und bestellt;
# Trennleiste ziehbar; „✕ Nebeneinander beenden“; Chip „⇆“ in „Dazu ansehen“. Schmales Fenster: untereinander.
# Vorher: node tools/ui-check/gen.ts && node tools/ui-check/gen-crossing.ts && node tools/ui-check/gen-timer.ts
import json, os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
C = json.load(open(os.path.join(OUT, 'crossing-snaps.json')))
T = json.load(open(os.path.join(OUT, 'timer-snaps.json')))
fails, errors = [], []
def check(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c: fails.append(m)

with sync_playwright() as p:
    b = p.chromium.launch()
    for theme, width in (('dark', 1600), ('light', 1600), ('dark', 900)):
        tag = f'[{theme} {width}]'
        pg = b.new_page(viewport={'width': width, 'height': 950})
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto('file://' + os.path.join(OUT, f'page_{theme}.html'))
        posted = lambda cmd: pg.evaluate('c => (window.__posted || []).filter(m => m.cmd === c).map(m => m.value)', cmd)
        feed = lambda s: (pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"x.elf", speedValue:"1"}, "*")', s), pg.wait_for_timeout(80))
        pg.select_option('#scenario', 'bahnuebergang'); feed(C['real'])
        # Chip ⇆ Timer
        pg.click('#cx .cxg:has-text("Timer") .cxs')
        for s in T['live'][:3]: feed(s)
        feed(C['real'])
        check('split' in (pg.get_attribute('#main', 'class') or ''), f'{tag} Nebeneinander an')
        check(pg.is_visible('#view-parts') and pg.is_visible('#sub-timer'), f'{tag} Lernsituation und Timer sichtbar')
        check(posted('tmview')[-1] is True, f'{tag} Timer-Daten bestellt')
        lp = pg.locator('#view-parts').bounding_box(); rp = pg.locator('#tab-dbg').bounding_box()
        if width > 1000:
            check(lp['x'] + lp['width'] <= rp['x'] + 1 and abs(lp['y'] - rp['y']) < 60, f'{tag} nebeneinander ({lp["x"]:.0f}+{lp["width"]:.0f} | {rp["x"]:.0f})')
            # Trennleiste ziehen
            bar = pg.locator('#split-bar').bounding_box()
            pg.mouse.move(bar['x'] + 6, bar['y'] + 100); pg.mouse.down(); pg.mouse.move(bar['x'] + 6 - 200, bar['y'] + 100, steps=5); pg.mouse.up()
            check(30 <= pg.evaluate('() => window.__st.splitL') < 46, f'{tag} Trennleiste verschoben: {pg.evaluate("() => window.__st.splitL")} %')
            sw = pg.evaluate('() => document.getElementById("tm-svg").getBoundingClientRect().width')
            check(sw > 560, f'{tag} Timer-Schaltbild breit genug ({sw:.0f} px)')
            pg.screenshot(path=os.path.join(OUT, f'split_timer_{theme}.png'))
        else:
            check(rp['y'] >= lp['y'] + lp['height'] - 5, f'{tag} schmal: untereinander')
        # Taster in der Lernsituation bleibt bedienbar (Bahnübergang: Knopf „Nächster Zug jetzt“)
        check(pg.is_visible('#x-now'), f'{tag} Bedienung der Lernsituation sichtbar')
        # Leiste: Signale daneben, beide Ansichten bestellt
        pg.click('#nav-timing'); feed(C['real'])
        check(pg.is_visible('#view-timing') and pg.is_visible('#view-parts') and posted('tview')[-1] is True and posted('tmview')[-1] is False, f'{tag} Signale daneben, Timer abbestellt')
        pg.click('#nav-pins'); feed(C['real'])
        check(pg.is_visible('#view-chip') and pg.is_visible('#view-parts') and pg.is_hidden('#view-timing'), f'{tag} Pins daneben')
        if width > 1000: pg.screenshot(path=os.path.join(OUT, f'split_pins_{theme}.png'))
        pg.click('#crumb-split')
        check('split' not in (pg.get_attribute('#main', 'class') or '') and pg.is_hidden('#view-parts') and pg.evaluate('() => window.__st.split') is False, f'{tag} Nebeneinander beendet')
        pg.click('#crumb-split'); feed(C['real'])
        check('split' in (pg.get_attribute('#main', 'class') or ''), f'{tag} über den Knopf wieder an')
        pg.click('#nav-sketch')
        check('split' not in (pg.get_attribute('#main', 'class') or '') and pg.is_visible('#view-parts'), f'{tag} Lernsituation allein')
        sx = pg.evaluate('() => document.documentElement.scrollWidth - document.documentElement.clientWidth')
        check(sx <= 1, f'{tag} kein waagrechter Überlauf ({sx})')
        pg.close()
    b.close()
print('Konsole/Fehler:', errors or 'keine')
print('FEHLER:', len(fails) + len(errors))
