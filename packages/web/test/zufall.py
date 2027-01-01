"""Zufällige Bedienung der HTML-Datei (seit 0.31.1): Klicks, Tasten, Ziehen, Rad, Fenstergrößen, Farbschema, Programme und Aufbauten in beliebiger Folge.
   Geprüft wird nach jedem Schritt: keine Fehler auf der Seite, keine kaputten Texte, nichts breiter als das Fenster, Tasten mit Namen, Zustand stimmig.
   node build.mjs && python3 test/zufall.py [Startwert] [Sitzungen] [Schritte] [chromium|firefox|webkit]      (40 Sitzungen zu 90 Schritten: etwa 8 min)
   NUR=17 wiederholt eine einzelne Sitzung."""
import os, random, re, sys
from playwright.sync_api import sync_playwright
HIER = os.path.dirname(os.path.abspath(__file__)); URL = 'file://' + os.path.join(HIER, '..', 'dist', 'machinula.html'); EXT = os.path.join(HIER, '..', '..', 'vscode-extension')
START, SITZUNGEN, SCHRITTE = (int(x) for x in (sys.argv[1:4] + ['1', '40', '90'][len(sys.argv) - 1:])[:3]); BROWSER = sys.argv[4] if len(sys.argv) > 4 else 'chromium'
def dateien(ordner, endung): return sorted(os.path.join(w, f) for w, _, fs in os.walk(ordner) for f in fs if f.endswith(endung))
PROG = dateien(os.path.join(EXT, 'test', 'fixtures'), '.elf') + dateien(os.path.join(EXT, 'loesungen'), '.elf') + [__file__]      # die letzte ist kein Programm
AUFB = dateien(os.path.join(HIER, '..', '..', '..', 'sketches'), '.machinula') + dateien(os.path.join(EXT, 'test', 'fixtures'), '.elam')
GROESSEN = [(1366, 768), (1920, 1080), (1024, 768), (999, 700), (860, 600), (700, 900), (534, 700), (390, 780), (320, 640)]
TASTEN = ['Space', 'Enter', 'Escape', 'Tab', 'Shift+Tab', 'f', 'r', 's', 'b', 'd', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Delete', '+', '-', '0', '?', 'Control+z', 'Home', 'End']
TEXTE = ['w', 'u', 'a', '0x20000100', 'abc', '1', 'zz', '<b>x</b>', 'äöü€', '-5']
PRUEF = r'''() => {
  const out = [], vis = (e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden'; };
  const zu = document.querySelector('.shell').classList.contains('mini'), sw = document.documentElement.scrollWidth;
  if (sw > innerWidth && (zu || innerWidth >= 534)) out.push('breiter als das Fenster: ' + sw + ' > ' + innerWidth);     // mit offener Leiste erst ab 534 px
  const text = document.body.innerText.replace(document.getElementById('con-out').textContent, ''), m = /undefined(?! in that case)|\bNaN\b|\[object |\{\d\}|\bInfinity\b/.exec(text);
  if (m) out.push('Text „' + text.slice(Math.max(0, m.index - 40), m.index + 40).replace(/\n/g, ' ') + '“');
  for (const b of document.querySelectorAll('button, [role=button], select, input')) if (vis(b) && !(b.getAttribute('aria-label') || b.title || b.textContent.trim() || (b.labels && b.labels.length) || b.getAttribute('aria-labelledby') || b.placeholder)) out.push('ohne Namen: ' + b.outerHTML.slice(0, 120));
  if (document.getElementById('st-pill').classList.contains('s-running') && document.getElementById('start').textContent !== '❚❚') out.push('Plakette „läuft“, Taste zeigt etwas anderes');
  return out;
}'''
ZIELE = r'''() => { document.querySelectorAll('[data-zz]').forEach((e) => e.removeAttribute('data-zz'));
  const ok = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(e).visibility !== 'hidden' && !e.disabled && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
  return [...document.querySelectorAll('button, summary, select, input, [role=button], [tabindex="0"], a')].filter(ok).map((e, i) => { e.dataset.zz = i; const r = e.getBoundingClientRect(); return [i, e.tagName, e.type || '', (e.id || e.getAttribute('aria-label') || e.textContent.trim()).slice(0, 40), Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]; }); }'''

schritte = funde = 0; arten = {}
with sync_playwright() as p:
    b = getattr(p, BROWSER).launch()
    for nr in ([int(os.environ['NUR'])] if 'NUR' in os.environ else range(SITZUNGEN)):
        z = random.Random(START * 1000 + nr); w, h = z.choice(GROESSEN); errs = []; log = [f'{w}x{h}']
        c = b.new_context(viewport={'width': w, 'height': h}, color_scheme=z.choice(['light', 'dark']), accept_downloads=True); g = c.new_page()
        g.on('pageerror', lambda e: errs.append('Seitenfehler ' + str(e)[:300])); g.on('console', lambda m: errs.append('Konsole ' + m.text[:300]) if m.type == 'error' else None)
        g.on('dialog', lambda d: d.accept() if z.random() < .5 else d.dismiss())
        def waehle(fc): d = z.choice(AUFB if '.machinula' in (fc.element.get_attribute('accept') or '') else PROG); log.append('Datei ' + os.path.basename(d)); fc.set_files(d)
        g.on('filechooser', waehle); g.goto(URL); g.wait_for_selector('#st-page')
        def klick(sel):                                   # offenes Blatt oder Menü verdeckt die Leiste: Esc oder ✕ schließt es
            try: g.click(sel, timeout=700)
            except Exception:
                g.keyboard.press('Escape')
                if g.is_visible('.blh button'): g.click('.blh button')
                g.click(sel, timeout=2000)
        if z.random() < .8: g.select_option('#scenario', index=z.randrange(20)); log.append('Lernsituation')
        for k in range(SCHRITTE):
            r = z.random(); out = []
            try:
                if r < .62:
                    i, tag, typ, name, x, y = z.choice(g.evaluate(ZIELE))
                    if tag == 'SELECT':
                        o = z.randrange(max(1, g.evaluate('i => document.querySelector(`[data-zz="${i}"]`).options.length', i))); log.append(f'{name}={o}')
                        g.evaluate('([i, o]) => { const e = document.querySelector(`[data-zz="${i}"]`); e.selectedIndex = o; e.dispatchEvent(new Event("change", { bubbles: true })); }', [i, o])
                    elif typ == 'range': log.append(f'Regler {name}'); g.mouse.click(x + z.randint(-30, 30), y)
                    elif typ in ('text', 'number'): t = z.choice(TEXTE); log.append(f'{name}: {t}'); g.mouse.click(x, y); g.keyboard.type(t); g.keyboard.press(z.choice(['Enter', 'Escape', 'Tab']))
                    else: log.append(f'Klick {name}'); g.mouse.click(x, y)
                elif r < .72: t = z.choice(TASTEN); log.append('Taste ' + t); g.keyboard.press(t)
                elif r < .77: x, y = z.randrange(w), z.randrange(h); log.append(f'Klick {x},{y}'); g.mouse.click(x, y, button=z.choice(['left', 'left', 'right']))
                elif r < .81: x, y, x2, y2 = z.randrange(w), z.randrange(h), z.randrange(w), z.randrange(h); log.append(f'Ziehen {x},{y} nach {x2},{y2}'); g.mouse.move(x, y); g.mouse.down(); g.mouse.move(x2, y2, steps=3); g.mouse.up()
                elif r < .85: w, h = z.choice(GROESSEN); log.append(f'{w}x{h}'); g.set_viewport_size({'width': w, 'height': h})
                elif r < .87: s = z.choice(['light', 'dark']); log.append(s); g.emulate_media(color_scheme=s)
                elif r < .90: log.append('Rad'); g.mouse.move(z.randrange(w), z.randrange(h)); g.mouse.wheel(0, z.choice([-400, 400]))
                elif r < .96 and g.is_visible('#start') and g.is_enabled('#start'): log.append('Start/Pause'); klick('#start')
                elif r < .98 and g.is_visible('#nav-sketch'): log.append('zur Lernsituation'); klick('#nav-sketch')
                else: g.wait_for_timeout(z.choice([20, 200, 600]))
                schritte += 1; g.wait_for_timeout(z.choice([0, 15, 60])); out = g.evaluate(PRUEF)
                if out: g.wait_for_timeout(350); out = g.evaluate(PRUEF)          # die Zeichnung passt sich nach einer Größenänderung kurz danach an
            except Exception as e: out = ['Bedienung ' + str(e).split('\n')[0][:200]]
            out += errs; errs.clear()
            if out:
                funde += 1; art = re.sub(r'\d+', '#', out[0])[:110]; arten[art] = arten.get(art, 0) + 1
                if arten[art] <= 3: print(f'FEHLER Sitzung {nr}, Schritt {k}: {out[:3]}\n   {" | ".join(log[-12:])}', flush=True)
                if out[0].startswith(('Seitenfehler', 'Bedienung')): break
        c.close()
    b.close()
print(f'{BROWSER}: {schritte} Schritte, ' + (f'{funde} Fehler {arten}' if funde else 'alles ok')); sys.exit(1 if funde else 0)
