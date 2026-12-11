# Timing-Diagramm: Byte-Anzeige für UART, SPI und (seit 0.13.12) I2C, 10/20/50-µs-Fenster, kurze AF-Namen, ausgeblendete Pins (seit 0.13.11).
# Aufruf: node tools/ui-check/gen.ts /tmp/m0-ui && node tools/ui-check/gen-busdecode.ts /tmp/m0-ui && M0_UI=/tmp/m0-ui python3 tools/ui-check/busdecode.py
import os, json, tempfile
from playwright.sync_api import sync_playwright
OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
fails = []
def check(ok, msg):
    if not ok: fails.append(msg)
def load(pg, theme, scen, name):
    pg.goto('file://' + os.path.join(OUT, f'page_{theme}.html'))
    pg.select_option('#scenario', scen); pg.click('#nav-timing'); pg.wait_for_timeout(100)
    for s in json.load(open(os.path.join(OUT, f'{name}-seq.json'))):
        pg.evaluate("m => window.postMessage(m, '*')", {'type': 'state', 'snapshot': s, 'file': 'x.elf', 'speedValue': '1'})
    pg.wait_for_timeout(300)
def show(pg, win):
    pg.select_option('#t-win', win); pg.wait_for_timeout(100); pg.click('#t-last'); pg.wait_for_timeout(150)
    return pg.eval_on_selector_all('#timing text.tdv', 'e => e.map(t => t.textContent)')
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    for theme in ['dark', 'light']:
        pg = b.new_page(viewport={'width': 1100, 'height': 900})
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        # UART: RFID-Karte Huber (STX 0A003F9C21 88 CR LF ETX)
        load(pg, theme, 'rfid-zutritt', 'busdecode-uart')
        labels = pg.eval_on_selector_all('#timing text.tl', 'e => e.map(t => t.textContent)')
        check('PB7 · USART1_RX' in labels and not any('USART2' in l for l in labels) and 'PB6 · USART1_TX' not in labels, f'UART-Zeilen: {labels}')
        note = pg.inner_text('#t-note')
        check('Konsole' in note and 'PB6 · USART1_TX' in note, f'Hinweis: {note!r}')
        check(not pg.is_checked('#t-dec') and show(pg, '0.02') == [], 'Bytes müssen ab Werk aus sein')
        pg.check('#t-dec')
        v = show(pg, '0.02')
        check(v == ['STX', "'0'", "'A'", "'0'", "'0'", "'3'", "'F'", "'9'", "'C'", "'2'", "'1'", "'8'", "'8'", 'CR', 'LF', 'ETX'], f'UART 20 ms: {v}')
        v = show(pg, '0.002')
        check(v[:2] == ['0x02 STX', "0x30 '0'"], f'UART 2 ms: {v}')
        tags = pg.eval_on_selector_all('#timing text.tdt', 'e => e.map(t => t.textContent)')
        check(tags[:10] == ['S', 'D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'P'], f'Bitfelder: {tags[:10]}')
        pg.screenshot(path=os.path.join(OUT, f'busdecode_uart_{theme}.png'), full_page=True)
        # SPI: Meldeleuchten, H1 an (0x01), Mode 0, MSB zuerst
        load(pg, theme, 'meldeleuchten', 'busdecode-spi')
        labels = pg.eval_on_selector_all('#timing text.tl', 'e => e.map(t => t.textContent)')
        check('PA5 · SPI1_SCK' in labels and 'PA7 · SPI1_MOSI' in labels and not any('MISO' in l or 'I2S' in l for l in labels), f'SPI-Zeilen: {labels}')
        opts = pg.eval_on_selector_all('#t-win option', 'e => e.map(o => o.textContent)')
        check(opts[:3] == ['10 µs', '20 µs', '50 µs'], f'Fenster: {opts[:3]}')
        pg.check('#t-dec')   # (die Testseite hat keinen bleibenden vscode-Zustand)
        for win in ['0.00002', '0.00005']:
            v = show(pg, win); check(v == ['0x01'], f'SPI {win}: {v}')
        tags = pg.eval_on_selector_all('#timing text.tdt', 'e => e.map(t => t.textContent)')
        check(tags[:8] == ['D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'D1', 'D0'], f'SPI-Bitfelder: {tags}')
        pg.screenshot(path=os.path.join(OUT, f'busdecode_spi_{theme}.png'), full_page=True)
        # I2C: Adresse 0x20 schreiben + 0xFE, jeweils ACK; Start/Stopp; Bitfelder A6…A0 R/W ACK
        load(pg, theme, 'i2c-ampel', 'busdecode-i2c'); pg.check('#t-dec')
        v = show(pg, '0.0002')
        check(v[:2] == ['Adr. 0x20 schreiben', '0xFE'], f'I2C 200 µs: {v}')
        tags = pg.eval_on_selector_all('#timing text.tdt', 'e => e.map(t => t.textContent)')
        check(tags[:9] == ['A6', 'A5', 'A4', 'A3', 'A2', 'A1', 'A0', 'R/W', 'ACK'] and tags[9:18] == ['D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'D1', 'D0', 'ACK'], f'I2C-Bitfelder: {tags}')
        se = pg.eval_on_selector_all('#timing text.tdse', 'e => e.map(t => t.textContent)')
        check(se[:1] == ['S'] and 'P' in se, f'Start/Stopp: {se}')
        check(pg.eval_on_selector_all('#timing rect.tdack', 'e => e.length') >= 2, 'ACK-Felder grün')
        v = show(pg, '0.001'); check(v[:2] == ['20W', '0xFE'], f'I2C 1 ms (kurz): {v}')
        pg.screenshot(path=os.path.join(OUT, f'busdecode_i2c_{theme}.png'), full_page=True)
        # I2C-Ampel Stufe 4: falsche Adresse 0x21 → NACK (rot), danach 0x20 mit ACK
        load(pg, theme, 'i2c-ampel', 'busdecode-i2c-nack'); pg.check('#t-dec')
        v = show(pg, '0.0005')
        check(v[:2] == ['0x21 W NACK', '0x20 W'], f'I2C NACK 500 µs: {v}')
        check(pg.eval_on_selector_all('#timing rect.tdnak', 'e => e.length') >= 1 and pg.eval_on_selector_all('#timing text.tdv.tdbad', 'e => e.length') >= 1, 'NACK rot')
        pg.screenshot(path=os.path.join(OUT, f'busdecode_i2c_nack_{theme}.png'), full_page=True)
        pg.close()
    check(not errs, 'Fehler: %r' % errs)
    b.close()
print('\n'.join(fails) if fails else 'FERTIG alles ok')
