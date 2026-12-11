import os, sys
import json, time
from playwright.sync_api import sync_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(__import__('tempfile').gettempdir(), 'm0-ui')
snaps = json.load(open(os.path.join(OUT, 'snaps.json')))
def post(page, snap):
    page.evaluate("m => window.postMessage(m, '*')", {'type':'state','snapshot':snap,'file':'x.elf','speedValue':'1'})
    page.wait_for_timeout(60)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width':1100,'height':1000})
    errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + os.path.join(OUT, 'page_dark.html')); post(pg, snaps['busy'])
    # Default-Ansicht = Bauteile
    assert pg.is_visible('#stage') and not pg.is_visible('#view-chip')
    pg.click('#nav-cpu'); pg.click('#sub-chip-btn'); assert pg.is_visible('#view-chip') and not pg.is_visible('#view-parts')
    assert pg.evaluate("window.__st.sub") == 'chip'
    # echter Klick auf Pin 43 (PB4) per Titel
    pg.click('.chip .pg:has(title:text-matches("Pin 43 "))')
    assert pg.inner_text('#pdet .pname') == 'PB4', pg.inner_text('#pdet .pname')
    assert 'HIGH' in pg.inner_text('#pdet .badge')
    assert pg.evaluate("window.__st.pin") == 'PB4'
    # Tastatur: Enter auf fokussiertem Pin
    pg.focus('.chip .pg:has(title:text-matches("Pin 13 "))'); pg.keyboard.press('Enter')
    assert pg.inner_text('#pdet .pname') == 'PA2'
    assert 'AF1 · USART2_TX' in pg.inner_text('#pdet'), pg.inner_text('#pdet')
    # Klick auf einen Tag in der Liste
    pg.click('.pdet .tag:text-is("PD1")'); assert pg.inner_text('#pdet .pname') == 'PD1'
    assert 'Open-Drain' in pg.inner_text('#pdet')
    # Zustandswechsel live: nur Klasse ändert sich
    pg.click('.chip .pg:has(title:text-matches("Pin 16 "))')
    blink = snaps['blink']
    import copy
    on = copy.deepcopy(blink); off = copy.deepcopy(blink)
    for s_, v in ((on, True), (off, False)):
        for q in s_['pins']:
            if q['name']=='PA5': q['outHigh']=v; q['level']=v; s_['outputs']['PA5']=v
    post(pg, on);  c1 = pg.get_attribute('.chip .pg:has(title:text-matches("Pin 16 ")) .pad','class')
    post(pg, off); c2 = pg.get_attribute('.chip .pg:has(title:text-matches("Pin 16 ")) .pad','class')
    assert 'out1' in c1 and 'out0' in c2, (c1,c2)
    # Aufbau-Ansicht bekommt weiterhin den LED-Zustand
    pg.click('#nav-sketch'); post(pg, on)
    assert 'AN' in pg.inner_text('#stage'), pg.inner_text('#stage')
    # Leistung: 2000 Updates
    t = pg.evaluate("""(s) => { const t0 = performance.now(); for (let i = 0; i < 2000; i++) { s.pins[15].level = !s.pins[15].level; s.pins[15].outHigh = s.pins[15].level; chipUpdate(s); } return (performance.now() - t0) / 2000; }""", on)
    print('ms pro Update:', round(t,3))
    # Reload mit gespeichertem Zustand
    print('Fehler:', errs)
    b.close()
