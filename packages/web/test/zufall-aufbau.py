"""Versuchsaufbau zufällig bearbeiten (seit 0.31.1): Bauteile ablegen, ziehen, drehen, verdrahten, einstellen, löschen, dazu Rückgängig und Wiederholen in beliebiger Folge.
   Ein eigenes Modell führt beide Stapel mit. Geprüft wird: Jeder Zwischenstand kommt genau wieder, keine Fehler auf der Seite, gespeichert und geöffnet ergibt denselben Aufbau.
   node build.mjs && python3 test/zufall-aufbau.py [Startwert] [Sitzungen] [Schritte] [chromium|firefox|webkit]      (20 Sitzungen zu 80 Schritten: etwa 6 min)
   NUR=17 wiederholt eine einzelne Sitzung."""
import json, math, os, random, sys, tempfile
from playwright.sync_api import sync_playwright
HIER = os.path.dirname(os.path.abspath(__file__)); URL = 'file://' + os.path.join(HIER, '..', 'dist', 'machinula.html'); SK = os.path.join(HIER, '..', '..', '..', 'sketches')
START, SITZUNGEN, SCHRITTE = (int(x) for x in (sys.argv[1:4] + ['1', '20', '80'][len(sys.argv) - 1:])[:3]); BROWSER = sys.argv[4] if len(sys.argv) > 4 else 'chromium'
VORLAGEN = [None] + sorted(os.path.join(w, f) for w, _, fs in os.walk(SK) for f in fs if f.endswith('.machinula'))
TIEFE = 60      # so viele Schritte merkt sich Machinula
STAND = "(() => { const a = (JSON.parse(localStorage.getItem('machinula')) || {}).aufbau || []; return a.length ? a[a.length - 1].text : null; })()"
ORTE = r'''(sel) => { const s = document.getElementById('stage').getBoundingClientRect(); return [...document.querySelectorAll(sel)].map((e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, e.getAttribute('data-id') || e.getAttribute('data-t') || e.getAttribute('data-w') || '']; })
  .filter((q) => q[0] > Math.max(0, s.left) + 2 && q[0] < Math.min(innerWidth, s.right) - 2 && q[1] > Math.max(0, s.top) + 2 && q[1] < Math.min(innerHeight, s.bottom) - 2 && document.elementFromPoint(q[0], q[1]) && document.elementFromPoint(q[0], q[1]).closest('#stage')); }'''

def norm(d):      # beim ersten Speichern rundet Machinula Koordinaten auf eine Stelle und ergänzt fehlende Felder; das zählt nicht als Änderung
    def rund(x): return round(math.floor(x * 10 + .5) / 10, 1) if isinstance(x, float) else [rund(y) for y in x] if isinstance(x, list) else {k: rund(y) for k, y in x.items() if y not in ({}, 0) or k not in ('eig', 'drehung')} if isinstance(x, dict) else x
    return {**{'titel': '', 'aufgabe': '', 'bauteile': [], 'draehte': [], 'texte': []}, **rund(d)}

schritte = fehler = 0; zaehl = {}
with sync_playwright() as p:
    b = getattr(p, BROWSER).launch()
    for nr in ([int(os.environ['NUR'])] if 'NUR' in os.environ else range(SITZUNGEN)):
        z = random.Random(START * 1000 + nr); c = b.new_context(viewport={'width': z.choice([1180, 1366, 1680]), 'height': z.choice([760, 900])}, accept_downloads=True); g = c.new_page(); errs = []; log = []
        g.on('pageerror', lambda e: errs.append('Seitenfehler ' + str(e)[:300])); g.on('console', lambda m: errs.append('Konsole ' + m.text[:300]) if m.type == 'error' else None); g.on('dialog', lambda d: d.accept())
        stand = lambda: norm(json.loads(g.evaluate(STAND)))
        def anders(a, b): return ' '.join(f'{k}: {[x for x in a[k] if x not in b[k]][:2]} statt {[x for x in b[k] if x not in a[k]][:2]}' if isinstance(a[k], list) else f'{k}: {a[k]!r} statt {b[k]!r}' for k in b if a.get(k) != b[k])[:400]
        def bearbeiten():
            if not g.is_visible('#ae-lib') and not g.evaluate('!!document.querySelector(".ae-editing")'): g.evaluate("document.querySelector('#ae-tb button').click()"); g.wait_for_timeout(60)
        def oeffne(pfad):
            g.click('.ae-docbtn')
            with g.expect_file_chooser() as fc: g.click('#ae-ctx .ae-openbtn')
            fc.value.set_files(pfad); g.wait_for_timeout(300)
        g.add_init_script('''window.zwischen = []; const setzen = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { setzen.call(this, k, v);
            const a = (JSON.parse(v).aufbau || []).at(-1); if (a && a.text !== window.zwischen.at(-1)) window.zwischen.push(a.text); };''')      # jeder gespeicherte Stand, auch zwei in einer Bedienung
        g.goto(URL); g.click('.stthing[data-go=aufbau]'); g.wait_for_timeout(300); v = z.choice(VORLAGEN)
        if v: oeffne(v); log.append(os.path.basename(os.path.dirname(v)))
        bearbeiten(); undo, redo = [], []; jetzt = stand(); g.evaluate('window.zwischen.length = 0'); fund = None
        for k in range(SCHRITTE):
            r = z.random(); soll = None; art = ''
            try:
                g.keyboard.press('Escape') if r < .9 else None
                if r < .16:
                    kacheln = [q for q in g.evaluate("[...document.querySelectorAll('.ae-tile')].map((e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, e.dataset.typ]; }).filter((q) => q[1] > 0 && q[1] < innerHeight - 40 && document.elementFromPoint(q[0], q[1]) && document.elementFromPoint(q[0], q[1]).closest('.ae-tile'))")]
                    if not kacheln: g.keyboard.press('b'); art = 'Bibliothek'
                    else:
                        if z.random() < .4: g.evaluate('document.getElementById("ae-lib").scrollTop = ' + str(z.randrange(3000))); g.wait_for_timeout(30); continue
                        q = z.choice(kacheln); s = g.evaluate("(() => { const r = document.getElementById('stage').getBoundingClientRect(); return [Math.max(r.left, 0), Math.max(r.top, 0), Math.min(r.right, innerWidth), Math.min(r.bottom, innerHeight)] })()")
                        art = 'ablegen ' + q[2]; g.mouse.move(q[0], q[1]); g.mouse.down(); g.mouse.move(z.uniform(s[0] + 30, s[2] - 30), z.uniform(s[1] + 30, s[3] - 30), steps=3); g.mouse.up()
                elif r < .32:
                    t = g.evaluate(ORTE, '#stage .ae-part')
                    if not t: continue
                    q = z.choice(t); art = 'ziehen ' + q[2]; g.mouse.move(q[0], q[1]); g.mouse.down(); g.mouse.move(q[0] + z.randint(-160, 160), q[1] + z.randint(-120, 120), steps=3); g.mouse.up()
                elif r < .40:
                    t = g.evaluate(ORTE, '#stage .ae-part')
                    if not t: continue
                    q = z.choice(t); g.mouse.click(q[0], q[1]); taste = z.choice(['r', 'r', 'Delete']); art = f'{taste} {q[2]}'; g.keyboard.press(taste)
                elif r < .56:
                    g.keyboard.press('w'); t = g.evaluate(ORTE, '#stage [data-t]'); art = 'Draht'
                    if len(t) > 1:
                        a, e = z.sample(t, 2); art += f' {a[2]} {e[2]}'; g.mouse.click(a[0], a[1])
                        for _ in range(z.choice([0, 0, 1, 2])): g.mouse.move(a[0] + z.randint(-90, 90), a[1] + z.randint(-90, 90)); g.mouse.click(a[0] + z.randint(-90, 90), a[1] + z.randint(-90, 90))
                        g.mouse.click(e[0], e[1])
                    g.keyboard.press('Escape'); g.keyboard.press('Escape')
                    if g.evaluate("(document.querySelector('#ae-tb button.on, #ae-tb button[aria-pressed=true]') || {}).textContent") is None: pass
                elif r < .60: art = 'Text'; g.keyboard.press('t'); s = g.evaluate("(() => { const r = document.getElementById('stage').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom] })()"); g.mouse.click(z.uniform(max(0, s[0]) + 20, s[2] - 20), z.uniform(max(0, s[1]) + 20, min(s[3], 740) - 20)); g.keyboard.press('Escape'); g.keyboard.press('Escape')
                elif r < .72:
                    t = g.evaluate(ORTE, '#stage .ae-part, #stage .ae-text, #stage [data-w]')
                    if not t: continue
                    q = z.choice(t); g.mouse.click(q[0], q[1], button='right'); f = g.locator('#ae-ctx select, #ae-ctx input, #ae-ctx textarea, #ae-ctx .ae-ci:not(.ae-savebtn):not(.ae-openbtn):not(.ae-saveasbtn)'); n = f.count()
                    if not n: continue
                    e = f.nth(z.randrange(n)); tag = e.evaluate('(e) => e.tagName + ":" + (e.type || "") + ":" + e.textContent.slice(0, 30)'); art = f'Menü {q[2]} {tag}'
                    if 'öschen' in tag and z.random() < .6 or 'ufbau' in tag: continue
                    if tag.startswith('SELECT'): e.evaluate('(e, i) => { e.selectedIndex = i % e.options.length; e.dispatchEvent(new Event("change", { bubbles: true })); }', z.randrange(20))
                    elif ':checkbox' in tag: e.click()
                    elif tag.startswith(('INPUT:number', 'INPUT:range')): e.fill(str(z.choice([0, 1, 5, 47, 100, 1000]))) if ':number' in tag else e.evaluate('(e, v) => { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }', z.randrange(100)); g.keyboard.press('Tab')
                    elif tag.startswith(('INPUT:text', 'TEXTAREA')): e.fill(z.choice(['Rot', 'Taster links', 'ä<b>', ''])); g.keyboard.press('Tab')
                    elif tag.startswith('INPUT:color'): e.evaluate('(e, v) => { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }', z.choice(['#ff0000', '#00aa55']))
                    else: e.click()
                elif r < .88: art = 'Rückgängig'; soll = undo[-1] if undo else jetzt; g.keyboard.press('Control+z')
                elif r < .97: art = 'Wiederholen'; soll = redo[-1] if redo else jetzt; g.keyboard.press(z.choice(['Control+y', 'Control+Shift+Z']))
                else:
                    art = 'andere Ansicht'; g.click(z.choice(['#nav-timing', '#nav-pins', '#nav-cpu'])); g.wait_for_timeout(60); g.click('#nav-sketch'); g.wait_for_timeout(60); bearbeiten()
                g.wait_for_timeout(25); bearbeiten(); neu = stand(); schritte += 1; log.append(art); zaehl[art.split(' ')[0]] = zaehl.get(art.split(' ')[0], 0) + 1
                if soll is not None:
                    if neu != soll: fund = f'{art}: ' + anders(neu, soll)
                    if art == 'Rückgängig' and undo: redo.append(jetzt); undo.pop()
                    elif art == 'Wiederholen' and redo: undo.append(jetzt); redo.pop()
                else:
                    for t in g.evaluate('window.zwischen'):
                        t = norm(json.loads(t))
                        if t != jetzt: undo.append(jetzt); undo[:] = undo[-TIEFE:]; redo.clear(); jetzt = t
                    if neu != jetzt: fund = f'{art}: gespeichert ist etwas anderes'
                g.evaluate('window.zwischen.length = 0'); jetzt = neu
                if soll is None and not fund and undo:      # ein Mal zurück und wieder vor: Hat der Schritt nichts geändert, darf er auch keinen Eintrag hinterlassen
                    g.keyboard.press('Escape'); g.keyboard.press('Escape'); g.keyboard.press('Control+z'); g.wait_for_timeout(15); da = stand()
                    if da != undo[-1]: fund = f'{art}, dann rückgängig: ' + anders(da, undo[-1])
                    g.keyboard.press('Control+y'); g.wait_for_timeout(15); redo_leer = stand()
                    if redo_leer != jetzt and not fund: fund = f'{art}, dann zurück und vor: ' + anders(redo_leer, jetzt)
                    g.evaluate('window.zwischen.length = 0')
            except Exception as e: fund = 'Bedienung ' + str(e).split('\n')[0][:200]
            if errs: fund = errs[0]
            if fund: break
        if not fund:      # alles zurück, alles wieder vor, speichern und öffnen
            while undo and not fund:
                g.keyboard.press('Escape'); g.keyboard.press('Control+z'); g.wait_for_timeout(15); redo.append(jetzt); jetzt = undo.pop()
                if stand() != jetzt: fund = f'alles rückgängig, noch {len(undo)}: ' + anders(stand(), jetzt)
            while redo and not fund:
                g.keyboard.press('Control+y'); g.wait_for_timeout(15); jetzt = redo.pop()
                if stand() != jetzt: fund = f'alles wiederholt, noch {len(redo)}: ' + anders(stand(), jetzt)
        if not fund:
            g.click('.ae-docbtn')
            with g.expect_download() as d: g.click('#ae-ctx .ae-saveasbtn')
            ziel = os.path.join(tempfile.gettempdir(), f'zufall-{os.getpid()}.machinula'); d.value.save_as(ziel); oeffne(ziel); os.remove(ziel)
            if stand() != jetzt: fund = 'gespeichert und geöffnet: ' + anders(stand(), jetzt)
        if errs and not fund: fund = errs[0]
        if fund: fehler += 1; print(f'FEHLER Sitzung {nr}, Schritt {len(log)}: {fund}\n   {" | ".join(log[-10:])}', flush=True)
        c.close()
    b.close()
print(f'{BROWSER}: {schritte} Änderungen und Schritte {zaehl}, ' + (f'{fehler} Fehler' if fehler else 'alles ok')); sys.exit(1 if fehler else 0)
