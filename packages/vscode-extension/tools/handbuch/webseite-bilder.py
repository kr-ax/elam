"""Bilder zum Feld „Webseite“ (seit 0.36.0): vorschau.png und preview.png der vier Webseiten-Vorlagen, dazu hb036_webseite.png für das Handbuch in beiden Sprachen.
   Vorher packages/web bauen (node build.mjs). Aufruf: webseite-bilder.py ZIELORDNER_FÜR_DAS_HANDBUCH (legt DE/ und EN/ an)"""
import math, os, sys
from playwright.sync_api import sync_playwright
R = os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', '..')); ZIEL = sys.argv[1]
with sync_playwright() as p:
    b = p.chromium.launch()
    for ordner, bild, sprache in [('vorlage-webseite-buttons', 'vorschau', 'DE'), ('template-webpage-buttons', 'preview', 'EN'), ('vorlage-webseite-raum', 'vorschau', 'DE'), ('template-webpage-room', 'preview', 'EN')]:
        raum = 'buttons' not in ordner
        g = b.new_page(viewport={'width': 1240, 'height': 700}, device_scale_factor=1.5, color_scheme='light'); g.goto('file://' + os.path.join(R, 'packages/web/dist/machinula.html')); g.wait_for_timeout(300)
        if sprache == 'EN': g.evaluate("document.getElementById('nav-lang').click()")
        for d in ('aufbau.machinula', 'firmware.elf'):
            with g.expect_file_chooser() as fc: g.evaluate("document.getElementById('load').click()")
            fc.value.set_files(os.path.join(R, 'sketches', ordner, d)); g.wait_for_timeout(500)
        g.evaluate("document.getElementById('nav-fold').click(); document.getElementById('start').click()")
        m = '#stage .ae-part[data-id="WLAN1"]'; g.wait_for_selector(m + '.ae-click', state='attached'); g.click(m); f = g.frame_locator('#pg-view iframe')
        if raum:
            f.locator('#l').fill('80'); f.locator('#r').click(); f.locator('#s').fill('120')
            for i in range(62): g.evaluate("t => acquireVsCodeApi().postMessage({ cmd: 'sceneParam', value: { name: 't1', value: t } })", round(21.5 + 1.4 * math.sin(i / 8) + 0.7 * math.sin(i / 3.1), 1)); g.wait_for_timeout(1000)
        else: f.locator('a').first.click(); g.wait_for_timeout(800)
        g.mouse.move(5, 690); g.wait_for_timeout(700); r = g.locator('#main').bounding_box()
        g.screenshot(path=os.path.join(R, 'sketches', ordner, bild + '.png'), clip={'x': 0, 'y': 0, 'width': 1240, 'height': 672})
        if raum: os.makedirs(os.path.join(ZIEL, sprache), exist_ok=True); g.screenshot(path=os.path.join(ZIEL, sprache, 'hb036_webseite.png'), clip={'x': 0, 'y': 0, 'width': 1240, 'height': 672})
        g.close()
    b.close()
