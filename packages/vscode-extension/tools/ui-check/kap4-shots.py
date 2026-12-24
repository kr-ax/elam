# Bilder für Kapitel 4 des Handbuchs (Aufbau je Lernsituation, seit 0.21.0): dunkles Theme, Zeichenfläche #stage,
# doppelte Auflösung, orange Nummern mit Pfeil. Die Nummern gehören zu den Legenden unter den Bildern im Handbuch.
# Vorher: node tools/ui-check/gen.ts D && node tools/ui-check/gen-kap4.ts D
# Aufruf: M0_UI=D python3 tools/ui-check/kap4-shots.py ZIEL [lernsituation …]
import json, os, sys, tempfile
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFont

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
DST = sys.argv[1]; ONLY = sys.argv[2:]   # Englisch: Daten mit en.ts erzeugen, sonst wie Deutsch
os.makedirs(DST, exist_ok=True)
K = json.load(open(os.path.join(OUT, 'kap4-snaps.json')))
OR = (232, 98, 20)
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
S = 2   # Bildpunkte je CSS-Pixel

# Nummer: (Ziel x, Ziel y, Kreis x, Kreis y) in CSS-Pixeln der Zeichenfläche
M = {
  'blinkly': {1: (300, 150, 470, 130), 2: (178, 349, 95, 349), 3: (462, 349, 540, 349), 4: (392, 58, 470, 58)},
  'ampel': {1: (150, 163, 60, 163), 2: (445, 155, 530, 155), 3: (253, 345, 330, 345)},
  'ampel-schleife': {1: (92, 188, 140, 232), 2: (262, 192, 312, 234), 3: (392, 98, 332, 58), 4: (600, 177, 622, 214)},
  'ampel-schleife-7seg': {1: (47, 112, 47, 150), 2: (406, 73, 455, 73), 3: (95, 283, 150, 335), 4: (262, 283, 314, 335),
                          5: (392, 192, 342, 160), 6: (600, 281, 622, 318)},
  'besucherzaehler': {1: (262, 105, 225, 102), 2: (383, 107, 415, 65), 3: (238, 57, 190, 38), 4: (445, 180, 410, 205),
                      5: (160, 245, 105, 222), 6: (318, 330, 290, 352)},
  'schrittmotor': {1: (40, 122, 30, 160), 2: (380, 138, 440, 100), 3: (395, 338, 440, 300), 4: (840, 150, 910, 110), 5: (900, 425, 935, 425)},
  'codeschloss': {1: (50, 78, 40, 35), 2: (230, 414, 198, 414), 3: (222, 305, 185, 340), 4: (770, 320, 800, 348),
                  5: (930, 297, 930, 330), 6: (204, 70, 300, 28)},
  'bahnuebergang': {1: (128, 340, 92, 340), 2: (800, 165, 845, 160), 3: (605, 95, 578, 68), 4: (690, 245, 780, 335),
                    5: (858, 282, 815, 292), 6: (905, 80, 945, 80), 7: (260, 225, 260, 270)},
  'drehzahl': {1: (185, 272, 90, 270), 2: (188, 95, 80, 110), 3: (385, 170, 385, 210), 4: (800, 110, 855, 95),
               5: (872, 186, 905, 186), 6: (625, 272, 700, 272)},
  'foerderband-zaehler': {1: (95, 110, 120, 135), 2: (255, 230, 290, 240), 3: (400, 104, 360, 104), 4: (620, 110, 590, 130),
                          5: (762, 235, 720, 215), 6: (770, 330, 730, 350), 7: (825, 410, 800, 410)},
  'markise': {1: (65, 280, 25, 280), 2: (62, 375, 25, 375), 3: (57, 120, 25, 120), 4: (70, 205, 25, 205),
              5: (335, 145, 305, 118), 6: (520, 190, 520, 240), 7: (810, 185, 860, 170), 8: (942, 440, 962, 440)},
  'servomotor': {1: (130, 140, 55, 120), 2: (300, 196, 320, 170), 3: (455, 150, 455, 215), 4: (615, 140, 645, 165),
                 5: (890, 135, 930, 135), 6: (105, 320, 65, 330), 7: (885, 400, 935, 400)},
  'servo-schranke': {1: (340, 285, 300, 240), 2: (350, 170, 300, 170), 3: (852, 136, 900, 136), 4: (640, 275, 680, 240)},
  'foerderband': {1: (250, 62, 250, 40), 2: (535, 180, 520, 140), 3: (825, 300, 790, 320), 4: (895, 92, 850, 95),
                  5: (255, 290, 290, 280), 6: (640, 360, 680, 360), 7: (955, 245, 960, 225)},
  'wassertank': {1: (65, 280, 40, 250), 2: (260, 240, 270, 150), 3: (470, 128, 500, 128), 4: (410, 305, 430, 265), 5: (562, 220, 530, 220)},
  'daemmerung': {1: (175, 180, 120, 135), 2: (148, 330, 190, 330), 3: (437, 122, 480, 90), 4: (472, 310, 475, 290), 5: (940, 38, 962, 20)},
  'kinosaal': {1: (108, 88, 150, 60), 2: (110, 277, 150, 250), 3: (420, 250, 420, 300), 4: (672, 100, 645, 72), 5: (672, 205, 645, 205), 6: (672, 290, 645, 320)},
  'rfid-zutritt': {1: (110, 220, 82, 280), 2: (170, 410, 170, 435), 3: (370, 210, 370, 240), 4: (370, 378, 370, 415),
                   5: (940, 98, 962, 98), 6: (943, 200, 962, 200)},
  # seit 0.20.0 ohne Kasten „UART zuletzt“ – deshalb nur fünf Nummern (Broker 3, Client 1 = 4, Client 2 = 5)
  'wetterstation-mqtt': {1: (260, 330, 260, 372), 2: (380, 220, 345, 250), 3: (600, 155, 600, 120), 4: (925, 150, 960, 150), 5: (878, 330, 940, 330)},
  'meldeleuchten': {1: (60, 80, 195, 95), 2: (215, 414, 250, 445), 3: (480, 118, 490, 160), 4: (495, 282, 500, 235), 5: (900, 97, 950, 60)},
  'i2c-ampel': {1: (157, 110, 100, 110), 2: (150, 414, 185, 414), 3: (278, 170, 270, 200), 4: (356, 260, 310, 260), 5: (930, 85, 955, 45)},
}

def annotate(path, marks):
    im = Image.open(path).convert('RGB')
    d = ImageDraw.Draw(im)
    r = 16 * S
    for num, (tx, ty, cx, cy) in sorted(marks.items()):
        tx, ty = tx * S, ty * S
        cx = min(max(cx * S, r + 3), im.width - r - 3); cy = min(max(cy * S, r + 3), im.height - r - 3)
        vx, vy = tx - cx, ty - cy; L = (vx * vx + vy * vy) ** 0.5
        if L > r + 6:
            ux, uy = vx / L, vy / L
            sx, sy = cx + ux * r, cy + uy * r
            ex, ey = tx - ux * 2, ty - uy * 2
            d.line([sx, sy, ex - ux * 10 * S, ey - uy * 10 * S], fill=OR, width=3 * S)
            hx, hy = ex - ux * 12 * S, ey - uy * 12 * S
            d.polygon([(ex, ey), (hx - uy * 6 * S, hy + ux * 6 * S), (hx + uy * 6 * S, hy - ux * 6 * S)], fill=OR)
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=OR, outline='white', width=3 * S // 2 + 1)
        d.text((cx, cy + 1), str(num), fill='white', font=ImageFont.truetype(FONT, 18 * S), anchor='mm')
    im.save(path)

errors = []
with sync_playwright() as P:
    B = P.chromium.launch()
    for ls, snap in K.items():
        if ONLY and ls not in ONLY: continue
        pg = B.new_page(viewport={'width': 1300, 'height': 1000}, device_scale_factor=S)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto('file://' + os.path.join(OUT, 'page_dark.html'))
        pg.select_option('#scenario', ls); pg.wait_for_timeout(100)
        for _ in range(3):
            pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"firmware.elf", ownFile:"firmware.elf", ownAuto:true, speedValue:"1"}, "*")', snap)
            pg.wait_for_timeout(120)
        pg.mouse.move(1, 1); pg.wait_for_timeout(250)
        # seit 0.29.0 füllt die Zeichenfläche das Fenster: hier wieder die feste Größe, für die die Punkte in M gelten (640 bzw. 980 px breit)
        pg.evaluate("""() => { const st = document.getElementById('stage'), b = st.querySelector('svg').viewBox.baseVal, wide = document.getElementById('stage-box').classList.contains('wide');
          const w = wide ? 980 : 640, h = Math.round(Math.min(wide ? 470 : 380, w * b.height / b.width)), s = new CSSStyleSheet();
          s.replaceSync('#stage { width: ' + w + 'px !important; height: ' + h + 'px !important; padding: 0 !important; border-radius: 0 !important; display: block !important; }'
            + ' #stage svg { display: block; width: ' + w + 'px !important; height: ' + h + 'px !important; margin: 0 !important; }'); document.adoptedStyleSheets = [s]; }"""); pg.wait_for_timeout(100)
        p = os.path.join(DST, 'kap4_' + ls + '.png')
        pg.locator('#stage').screenshot(path=p)
        annotate(p, M.get(ls, {}))
        print('ok  ', ls); pg.close()
    B.close()
print('Fehler:', errors[:5])
