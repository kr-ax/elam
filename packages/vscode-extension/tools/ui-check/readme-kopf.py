# Kopfbild und Download-Knöpfe für README.md und README.en.md. Machinula kommt aus der fertigen HTML-Datei.
#   readme-kopf.py machinula-<Version>.html docs/bilder   →  kopf.svg, knopf-*.svg, en/… (Vektorgrafik, Schrift als Umriss; braucht pdftocairo)
import os, subprocess, sys, tempfile
from playwright.sync_api import sync_playwright
HTML, DST = os.path.abspath(sys.argv[1]), sys.argv[2]
T = {'': ('Programme für den Mikrocontroller schreiben<br>und ohne Platine ausprobieren', 'Für VS Code', 'Für den Browser', 'Handbuch', 'Die Mikrocontroller-Werkstatt'),
     'en': ('Write programs for the microcontroller<br>and try them out without a board', 'For VS Code', 'For the browser', 'Manual', 'The microcontroller workshop')}
CSS = '''html{-webkit-print-color-adjust:exact}*{box-sizing:border-box;margin:0}body{background:transparent;font-family:Inter,"Liberation Sans",sans-serif}
#k{width:1200px;height:400px;border-radius:24px;overflow:hidden;position:relative;color:#fff;background:radial-gradient(circle at 78% 40%,#2f5582 0,#1b2b45 48%,#141d2f 100%)}
#k:after{content:"";position:absolute;left:0;right:0;bottom:0;height:74px;background:#22395a}
#t{position:absolute;left:72px;top:76px;z-index:2}h1{font-size:104px;line-height:1}
.s{font-size:21px;color:#9fc3ea;margin:12px 0 26px}.c{font-size:29px;line-height:1.35;font-weight:600}
#e{position:absolute;right:64px;top:22px;height:362px;z-index:2}#e svg{height:100%;width:auto;overflow:visible}
.w{display:block;padding:6px 4px}.b{display:inline-flex;align-items:center;justify-content:center;gap:14px;width:300px;height:64px;border-radius:14px;color:#fff;font-size:24px;font-weight:700}'''
PF = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="%s"/></svg>'
LADEN, BUCH = PF % 'M12 3v12M6.5 10 12 15.5 17.5 10M4 20.5h16', PF % 'M12 6C9.5 4 6 4 3 5v14c3-1 6.500-1 9 1 2.500-2 6-2 9-1V5c-3-1-6.500-1-9 1zM12 6v14'
with sync_playwright() as p:
    b = p.chromium.launch(); g = b.new_page(viewport={'width': 1150, 'height': 800}); g.goto('file://' + HTML); g.wait_for_selector('.stmachinula svg')
    machinula = g.evaluate("""() => { const s = document.querySelector('.stmachinula svg'), c = s.cloneNode(true), a = [s, ...s.querySelectorAll('*')], z = [c, ...c.querySelectorAll('*')];
      a.forEach((e, i) => { const q = getComputedStyle(e); for (const k of ['fill', 'stroke', 'stroke-width', 'opacity', 'stroke-linecap']) z[i].style.setProperty(k, q.getPropertyValue(k)); }); return c.outerHTML; }""")
    for l, (claim, vs, br, hb, unter) in T.items():
        teile = {'kopf': (1200, 400, f'<div id="k"><div id="t"><h1>Machinula</h1><div class="s">{unter}</div><div class="c">{claim}</div></div><div id="e">{machinula}</div></div>')}
        for n, f, i, t in (('vscode', '#1668b8', LADEN, vs), ('browser', '#c2500c', LADEN, br), ('handbuch', '#2f6b4f', BUCH, hb)):
            teile['knopf-' + n] = (308, 76, f'<span class="w"><span class="b" style="background:{f}">{i}{t}</span></span>')
        for n, (w, h, inhalt) in teile.items():
            g = b.new_page(); g.set_content(f'<style>@page{{size:{w}px {h}px;margin:0}}{CSS}</style>{inhalt}'); pdf = tempfile.mktemp('.pdf')
            g.pdf(path=pdf, width=f'{w}px', height=f'{h}px', print_background=True, page_ranges='1'); g.close()
            subprocess.run(['pdftocairo', '-svg', pdf, os.path.join(DST, l, n + '.svg')], check=True); os.remove(pdf)
    b.close()
