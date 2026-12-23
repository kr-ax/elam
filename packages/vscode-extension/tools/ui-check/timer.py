# Timer-Seite im Headless-Chromium: echte Snapshots (TIM3) einspielen, Rechner prüfen, Screenshots.
import json, os, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
data = json.load(open(os.path.join(OUT, 'timer-snaps.json')))
errors, fails = [], []

def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

with sync_playwright() as p:
    b = p.chromium.launch()
    for theme, width in (('dark', 1100), ('light', 1100), ('dark', 640)):
        tag = f'[{theme} {width}]'
        pg = b.new_page(viewport={'width': width, 'height': 900})
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errors.append(m.text[:120]) if m.type in ('error', 'warning') else None)
        pg.goto('file://' + os.path.join(OUT, f'page_{theme}.html'))
        pg.click('#nav-timer')
        posted = pg.evaluate('window.__posted.filter(m => m.cmd === "tmview")')
        check(posted and posted[-1]['value'] is True, f'{tag} Öffnen sendet tmview=true')
        def feed(arr, sv='1'):
            for s in arr:
                pg.evaluate('a => window.postMessage({type:"state", snapshot:a[0], file:"timer.elf", speedValue:a[1]}, "*")', [s, sv])
            pg.wait_for_timeout(150)
        feed(data['live'])
        sel = pg.input_value('#tm-sel')
        check(sel == 'TIM3', f'{tag} TIM3 automatisch gewählt ({sel})')
        opts = pg.eval_on_selector_all('#tm-sel option', 'e => e.map(o => o.textContent)')
        check(opts == ['TIM1', 'TIM3 (benutzt)', 'TIM14', 'TIM16', 'TIM17'], f'{tag} Auswahl {opts}')
        check(pg.text_content('#tm-psc') == 'PSC = 47.998', f'{tag} PSC: {pg.text_content("#tm-psc")}')
        check(pg.text_content('#tm-arr') == 'ARR = 998', f'{tag} ARR: {pg.text_content("#tm-arr")}')
        check(pg.text_content('#tm-isr-n') == 'TIM3_IRQHandler', f'{tag} Handlername')
        check(pg.text_content('#tm-nvic-h') == 'NVIC · IRQ 16', f'{tag} IRQ 16')
        check('3 Aufrufe' in pg.text_content('#tm-isr-c'), f'{tag} Aufrufe: {pg.text_content("#tm-isr-c")}')
        f2 = pg.text_content('#tm-f2')
        check('47.999 · 999' in f2 and '998,979' in f2, f'{tag} Formel: {f2}')
        meas = pg.text_content('#tm-meas')
        check('998,979' in meas, f'{tag} gemessen: {meas}')
        check(pg.get_attribute('#tm-sw-cen', 'class').endswith('on'), f'{tag} CEN-Schalter geschlossen')
        check(pg.get_attribute('#tm-sw-uie', 'class').endswith('on'), f'{tag} UIE-Schalter geschlossen')
        check(pg.get_attribute('#tm-l-en', 'class').endswith('on'), f'{tag} NVIC freigegeben')
        # Zeitlupe: Vorteiler-Zähler bewegt sich, Zähler steht
        check(pg.is_hidden('#tm-slow'), f'{tag} Tempo nur einmal (Kopfleiste)')
        pg.select_option('#speed', '0.00001')
        sp = pg.evaluate('window.__posted.filter(m => m.cmd === "speed")')
        check(sp and sp[-1]['value'] == '0.00001' and pg.input_value('#speed') == '0.00001', f'{tag} Zeitlupe setzt Tempo')
        vals = []
        for s in data['slow'][10::10]:
            feed([s], '0.00001'); vals.append(pg.text_content('#tm-psc-cnt'))
        check(len(set(vals)) == len(vals), f'{tag} Vorteiler zählt sichtbar: {vals}')
        if width > 800: pg.locator('#tm-svg').screenshot(path=os.path.join(OUT, f'timer_svg_{theme}.png'))
        # Texte innerhalb des Bildes, keine Überlappung mit dem Rand
        over = pg.evaluate('''() => { const svg = document.getElementById('tm-svg'); const out = [];
          svg.querySelectorAll('text').forEach(t => { const b = t.getBBox(); if (b.x < 0 || b.x + b.width > 1000 || b.y < 0 || b.y + b.height > 470) out.push(t.textContent + ' ' + Math.round(b.x + b.width)); }); return out; }''')
        check(not over, f'{tag} kein Text über den Bildrand: {over}')
        # Texte nicht über den Rand ihres Blocks
        clip = pg.evaluate('''() => { const svg = document.getElementById('tm-svg'); const rects = [...svg.querySelectorAll('rect.blk')].map(r => r.getBBox()); const out = [];
          svg.querySelectorAll('text').forEach(t => { const b = t.getBBox(); const r = rects.find(r => b.x >= r.x - 1 && b.x <= r.x + r.width && b.y >= r.y - 1 && b.y <= r.y + r.height);
            if (r && b.x + b.width > r.x + r.width + 0.5) out.push(t.textContent); }); return out; }''')
        check(not clip, f'{tag} Text passt in seinen Block: {clip}')
        # Rechner (seit 0.20.0 eingeklappt)
        check(pg.is_hidden('#tc-t'), f'{tag} Rechner anfangs eingeklappt')
        pg.click('.tmfb[data-info="tm-c1"]'); pg.click('.tmfb[data-info="tm-c2"]')
        pg.fill('#tc-t', '1'); pg.select_option('#tc-tu', '1')
        out1 = pg.inner_text('#tc-out1')
        # seit 0.14.1: Werte für STM32duino (Vorteiler = PSC + 1, Überlauf = ARR + 1)
        check('runder Zähltakt' in out1 and '48.000' in out1 and '4.800' in out1 and '64.000' in out1 and '10.000' in out1 and 'exakt' in out1, f'{tag} Rechner 1 s: ' + out1.replace(chr(10), ' | ')[:400])
        check('setPrescaleFactor(4800)' in out1 and 'setOverflow(10000);' in out1 and 'TICK_FORMAT' not in out1 and '->PSC' not in out1, f'{tag} Code 1 s')
        hdr = pg.eval_on_selector('#tc-out1 table.tmres', 'e => e.rows[0].innerText')
        check('Vorteiler' in hdr and 'Überlauf' in hdr and 'PSC' not in hdr, f'{tag} Tabellenkopf: ' + hdr.replace(chr(10), ' '))
        cells = pg.eval_on_selector('#tc-out1 table.tmres', 'e => [...e.rows].slice(1).map(r => [r.cells[1].innerText, r.cells[2].innerText])')
        check(['4.800', '10.000'] in cells and ['48.000', '1.000'] in cells, f'{tag} Werte: {cells}')
        pg.fill('#tc-t', '250'); pg.select_option('#tc-tu', '0.001'); out1 = pg.inner_text('#tc-out1')
        check('250 ms' in out1 and 'exakt' in out1, f'{tag} Rechner 250 ms')
        pg.fill('#tc-t', '100'); pg.select_option('#tc-tu', '1'); out1 = pg.inner_text('#tc-out1')
        check('Zu lang' in out1 and '89,478' in out1, f'{tag} Rechner 100 s zu lang')
        pg.fill('#tc-f', '440'); out2 = pg.inner_text('#tc-out2')
        check('Abweichung' in out2 or 'exakt' in out2, f'{tag} Rechner 440 Hz')
        pg.fill('#tc-f', '50'); out2 = pg.inner_text('#tc-out2')
        check('50 Hz' in out2 and 'exakt' in out2, f'{tag} Rechner 50 Hz')
        pg.fill('#tc-f', '7'); out2 = pg.inner_text('#tc-out2')
        check('Abweichung' in out2 or 'exakt' in out2, f'{tag} Rechner 7 Hz')
        pg.fill('#tc-f', '0'); out2 = pg.inner_text('#tc-out2')
        check('größer 0' in out2, f'{tag} Rechner 0 Hz')
        pg.fill('#tc-f', '440')
        pg.screenshot(path=os.path.join(OUT, f'timer_{theme}_{width}.png'), full_page=True)
        # Bereich wechseln schließt die Ansicht (seit 0.18.0 ist Timer ein eigener Bereich)
        pg.click('#nav-cpu')
        posted = pg.evaluate('window.__posted.filter(m => m.cmd === "tmview")')
        check(posted[-1]['value'] is False, f'{tag} Verlassen sendet tmview=false')
        pg.close()
    b.close()

print('Konsole/Fehler:', errors or 'keine')
print('FEHLER' if fails or errors else 'ALLES OK', len(fails))
