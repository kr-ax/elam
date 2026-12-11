import os, sys
import json, sys
from playwright.sync_api import sync_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(__import__('tempfile').gettempdir(), 'm0-ui')
snaps = json.load(open(os.path.join(OUT, 'snaps.json')))
DARK = ":root{--vscode-font-family:'Segoe UI',system-ui,sans-serif;--vscode-foreground:#cccccc;--vscode-editor-background:#1e1e1e;--vscode-button-background:#0e639c;--vscode-button-foreground:#fff;--vscode-button-hoverBackground:#1177bb;--vscode-dropdown-background:#3c3c3c;--vscode-dropdown-foreground:#f0f0f0;--vscode-dropdown-border:#3c3c3c;--vscode-panel-border:#404040;}body{background:#1e1e1e}"
LIGHT = ":root{--vscode-font-family:'Segoe UI',system-ui,sans-serif;--vscode-foreground:#333;--vscode-editor-background:#fff;--vscode-button-background:#007acc;--vscode-button-foreground:#fff;--vscode-button-hoverBackground:#0062a3;--vscode-dropdown-background:#fff;--vscode-dropdown-foreground:#333;--vscode-dropdown-border:#ccc;--vscode-panel-border:#ddd;}body{background:#fff}"
def post(page, snap, extra=None):
    m = {'type': 'state', 'snapshot': snap, 'file': 'firmware.elf', 'speedValue': '1'}
    page.evaluate("m => window.postMessage(m, '*')", m)
    page.wait_for_timeout(120)
with sync_playwright() as p:
    b = p.chromium.launch()
    errs = []
    def run(name, theme, width, snap, view='chip', sel=None, click=None, state=None):
        pg = b.new_page(viewport={'width': width, 'height': 1000})
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.goto('file://' + os.path.join(OUT, 'page_%s.html' % theme))
        pg.evaluate("s => { window.__st = s }", state or {})
        pg.reload() if False else None
        post(pg, snaps[snap])
        if view == 'chip': pg.click('#nav-cpu'); pg.click('#sub-chip-btn')  # seit 0.15.0 im Prozessor
        else: pg.click({'parts': '#nav-sketch', 'timing': '#nav-timing'}[view])
        if click: pg.evaluate("n => chipSelect(n)", click)
        post(pg, snaps[snap])
        pg.wait_for_timeout(200)
        pg.screenshot(path=os.path.join(OUT, f'{name}.png'), full_page=True)
        return pg
    run('chip_blink_dark', 'dark', 1100, 'blink')
    pg = run('chip_busy_dark', 'dark', 1100, 'busy', click='PA2')
    pg2 = run('chip_busy_pa8', 'dark', 1100, 'busy', click='PA8')
    run('chip_empty_dark', 'dark', 1100, 'empty')
    run('chip_busy_light', 'light', 1100, 'busy')
    run('chip_narrow', 'dark', 520, 'busy')
    run('parts_dark', 'dark', 1100, 'blink', view='parts')
    print('errors:', errs)
    b.close()
