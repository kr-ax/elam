# Bilder für Abschnitt 2.10 (Machinula im Browser) und 3.2 (Programm abgestürzt) aus der fertigen HTML-Datei: hell, 1150 px breit, doppelte Auflösung,
# orange Nummern wie hb-shots.py.
#   web-bilder.py machinula-<Version>.html ZIELORDNER [en]   →  web_start.png, web_ampel.png, web_absturz.png   (danach docs/handbuch/bilder.py de|en ZIELORDNER)
import os, re, sys
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFont
HTML, DST, EN = os.path.abspath(sys.argv[1]), sys.argv[2], sys.argv[3:] == ['en']
ABSTURZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'test', 'fixtures', 'absturz.elf')   # stürzt nach 2 s in eintragen() ab
os.makedirs(DST, exist_ok=True)
OR, F = (232, 98, 20), ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 26)

def shot(g, name, marks, h):
    boxes = [(g.locator(s).first.bounding_box(), n, side) for s, n, side in marks]
    for b, n, side in boxes:
        if side == 'r': b['x'] -= 18; b['width'] += 18   # Nummer des Schritts mit einrahmen
    f = os.path.join(DST, name + '.png'); g.screenshot(path=f, clip={'x': 0, 'y': 0, 'width': 1150, 'height': h})
    im = Image.open(f).convert('RGB'); d = ImageDraw.Draw(im); r = 19
    for b, n, side in boxes:
        x0, y0 = b['x'] * 2 - 4, b['y'] * 2 - 4; x1, y1 = x0 + b['width'] * 2 + 8, y0 + b['height'] * 2 + 8
        d.rounded_rectangle([x0, y0, x1, y1], radius=8, outline=OR, width=4)
        cx, cy = {'l': (x0 - r - 22, (y0 + y1) / 2), 'r': (x1 + r + 22, (y0 + y1) / 2), 't': ((x0 + x1) / 2, y0 - r - 20), 'b': ((x0 + x1) / 2, y1 + r + 20)}[side]
        d.line([cx, cy, min(max(cx, x0), x1), min(max(cy, y0), y1)], fill=OR, width=4)
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=OR, outline='white', width=3); d.text((cx, cy + 1), str(n), fill='white', font=F, anchor='mm')
    im.save(f); print(f, im.size)

with sync_playwright() as p:
    b = p.chromium.launch(); g = b.new_page(viewport={'width': 1150, 'height': 700}, device_scale_factor=2, color_scheme='light')
    g.goto('file://' + HTML); g.wait_for_selector('#st-page')
    if EN: g.click('#nav-lang')
    g.click('#st-go'); g.mouse.move(1, 1); g.evaluate('document.activeElement.blur()'); g.wait_for_timeout(400)
    e = g.locator('#st-page .stmachinula').bounding_box()
    shot(g, 'web_start', [('#st-page [data-go="ampel"]', 1, 't'), ('#st-bub li:nth-child(2)', 2, 'r'), ('#more-btn', 3, 'b')], min(700, e['y'] + e['height'] + 32))
    g.click('#st-page [data-go="ampel"]'); g.click('#more-btn'); g.click('#solution'); g.wait_for_timeout(400); g.click('#start')
    g.mouse.move(1, 1); g.evaluate('document.activeElement.blur()')
    while float(re.sub(r'[^0-9.,]', '', g.inner_text('#st-time') or '0').replace(',', '.') or 0) < 4.6: g.wait_for_timeout(50)
    e = g.locator('#stage').bounding_box()
    shot(g, 'web_ampel', [('#scenario', 1, 'b'), ('#more-btn', 2, 'b'), ('#start', 3, 'b')], min(700, e['y'] + e['height'] + 70))
    # Programm abgestürzt: rechter Teil der Kopfleiste mit dem Kärtchen (seit 0.28.0)
    g.select_option('#scenario', 'blinkly'); g.click('#more-btn')
    with g.expect_file_chooser() as fc: g.click('#load')
    fc.value.set_files(ABSTURZ); g.wait_for_timeout(500); g.click('#start'); g.wait_for_selector('#crash:not([hidden])', timeout=20000)
    g.mouse.move(1, 1); g.evaluate('document.activeElement.blur()'); g.wait_for_timeout(300)
    c, q = g.locator('#crash').bounding_box(), g.locator('#focus-btn').bounding_box()
    f = os.path.join(DST, 'web_absturz.png'); x = c['x'] - 24
    g.screenshot(path=f, clip={'x': x, 'y': 0, 'width': q['x'] + q['width'] + 12 - x, 'height': c['y'] + c['height'] + 24}); print(f, Image.open(f).size)
    b.close()
