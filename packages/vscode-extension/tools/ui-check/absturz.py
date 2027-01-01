# Hinweis „Abgestürzt“ (seit 0.28.0): rote Anzeige, Kärtchen mit Text je Fehler (deutsch und englisch), öffnen/schließen mit Maus und
# Tastatur, Sprung in die Assembler-Ansicht, Fokus-Leiste, schmale Fenster, Reset.
# Vorher: node tools/ui-check/gen.ts && node tools/ui-check/gen-absturz.ts
import json, os, sys, tempfile
from playwright.sync_api import sync_playwright

OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
D = json.load(open(os.path.join(OUT, 'absturz.json')))
BILD = sys.argv[1] if len(sys.argv) > 1 else None
fails, errors = [], []
def check(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c: fails.append(m)

def adr(z): return '0x%08X' % D['faelle'][z]['snapshot']['crash']['address']
INDEX, STACK, ZEIGER = ('Oft ist ein Array-Index zu groß.', 'Often, an array index is too large.'), ('Der Stack ist voll.', 'The stack is full.'), ('Oft hat ein Zeiger noch keinen Wert.', 'Often, a pointer has no value yet.')
speicher = lambda z: (f'greift auf {adr(z)} zu. Dort ist kein Speicher.', f'accesses {adr(z)}. There is no memory there.')
sprung = lambda z: (f'springt zu {adr(z)}. Dort ist kein Programm.', f'jumps to {adr(z)}. There is no program there.')
teilbar = lambda z, n: (f'greift auf {adr(z)} zu. Für {n} Bytes muss die Adresse durch {n} teilbar sein.', f'accesses {adr(z)}. For {n} bytes, the address must be divisible by {n}.')
REKURSION, RUECKRUF = ('Oft ruft sich eine Funktion endlos selbst auf.', 'Often, a function keeps calling itself forever.'), ('Oft hat ein Funktionszeiger noch keinen Wert.', 'Often, a function pointer has no value yet.')
TYP = ('Oft wurde ein Zeiger in einen anderen Datentyp umgewandelt.', 'Often, a pointer was cast to another data type.')
SOLL = {   # Zeichen: (Anfang, Satz, Ursache)
    '1': ('eintragen() ', speicher('1'), INDEX), '2': ('fakultaet(): ', STACK, REKURSION), '3': ('ungerade(): ', STACK, REKURSION),
    '4': ('grossesFeld(): ', STACK, ('Oft ist ein Array in einer Funktion zu groß.', 'Often, an array inside a function is too large.')),
    '5': ('lies() ', teilbar('5', 4), TYP), '6': ('liesKurz() ', teilbar('6', 2), TYP),
    '7': ('messreihe() ', sprung('7'), ('Oft hat ein zu großer Array-Index den Stack überschrieben.', 'Often, an array index that is too large has overwritten the stack.')),
    '8': ('loop() ', sprung('8'), RUECKRUF), '9': ('kopieren() → memcpy() ', speicher('9'), ZEIGER), 'a': ('anhaengen() → … → String::concat() ', speicher('a'), ZEIGER),
    'b': ('ohneZiel() ', ('führt einen ungültigen Befehl aus.', 'executes an invalid instruction.'), ZEIGER),
    'c': ('uebertragung() ', ('benutzt DMA1. Diesen Teil des Controllers bildet Machinula nicht nach.', 'uses DMA1. Machinula does not simulate this part of the controller.'), ('Auf der Platine läuft das Programm weiter.', 'On the board, the program keeps running.')),
    'H1': ('pwmEinrichten() → analogWriteResolution() ', ('hält das Programm an.', 'stops the program.'), ('Oft ist ein übergebener Wert oder Pin falsch.', 'Often, a value or pin passed to it is wrong.')),
    'H2': ('', ('Der Interrupt ADC1 ist eingeschaltet, hat aber keine Funktion.', 'The interrupt ADC1 is enabled but has no function.'), ('Oft ist ihr Name falsch geschrieben. Er muss ADC1_IRQHandler heißen.', 'Often, its name is misspelled. It must be ADC1_IRQHandler.')),
    'H3': ('TIM3_IRQHandler() ', ('läuft ohne Pause. Das Hauptprogramm kommt nicht mehr dran.', 'runs without a break. The main program never gets a turn.'), ('Oft wird das Interrupt-Flag nicht gelöscht.', 'Often, the interrupt flag is not cleared.')),
    'H4': ('pause() → delay() ', ('wartet endlos, weil die Interrupts gesperrt sind.', 'waits forever because interrupts are disabled.'), ('Oft fehlt interrupts() nach noInterrupts().', 'Often, interrupts() is missing after noInterrupts().')),
    'd': ('imRam() ', sprung('d'), RUECKRUF),
    'F': ('__libc_init_array() ', speicher('F'), ('Oft ist das Programm für ein anderes Board gebaut.', 'Often, the program was built for another board.')), 'e': ('eintragen() ', speicher('e'), INDEX),
}

with sync_playwright() as p:
    b = p.chromium.launch()
    for theme in ('dark', 'light'):
        tag = f'[{theme}]'
        pg = b.new_page(viewport={'width': 1300, 'height': 900})
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto('file://' + os.path.join(OUT, f'page_{theme}.html'))
        def zustand(s): pg.evaluate('a => window.postMessage({type:"state", snapshot:a, file:"firmware.elf"}, "*")', s); pg.wait_for_timeout(60)
        def text(): return pg.inner_text('#crash-text').replace('\u00a0', ' ')
        offen = lambda: pg.locator('#crash').is_visible()
        posted = lambda cmd: pg.evaluate('c => (window.__posted || []).filter(m => m.cmd === c).map(m => m.value)', cmd)
        pg.evaluate('f => window.postMessage({type:"functions", functions:f}, "*")', D['functions'])
        pille = lambda: pg.evaluate('() => { const e = document.getElementById("st-pill"); return [e.className, e.tagName, e.getAttribute("aria-controls"), e.innerText.replace(/\\s+/g, " ").trim()]; }')   # seit 0.29.0 immer eine Taste
        zustand(D['running'])
        check(not offen() and pille()[:3] == ['pill s-running', 'BUTTON', 'st-pop'] and pille()[3].startswith('● Läuft') and pg.get_attribute('#st-word', 'role') == 'status', f'{tag} im Lauf: Anzeige wie bisher {pille()}')
        pg.click('#st-pill'); check(not offen() and pg.locator('#st-pop').is_visible(), f'{tag} Klick auf die Anzeige zeigt ohne Absturz Zyklen, PC und Datei')
        zustand(D['faelle']['1']['snapshot']); check(offen() and not pg.locator('#st-pop').is_visible(), f'{tag} … beim Absturz macht die Liste dem Kärtchen Platz')
        # alle Fehler, deutsch und englisch
        for i, lang in enumerate(('de', 'en')):
            pg.evaluate('l => window.postMessage({type:"lang", lang:l}, "*")', lang); pg.wait_for_timeout(120)
            zustand(D['ready']); zustand(D['schlaf']); check(not offen() and pille()[3].startswith('☾ ' + ('Schläft', 'Sleeping')[i]) and pg.get_attribute('#st-pill', 'title') == ('Betriebsart Standby', 'Standby mode')[i], f'{tag} {lang} Tiefschlaf: {pille()}')
            for z, (anfang, satz, ursache) in SOLL.items():
                zustand(D['ready']); zustand(D['faelle'][z]['snapshot'])
                check(offen() and text() == anfang + satz[i] and pg.inner_text('#crash-cause') == ursache[i], f'{tag} {lang} {z}: {text()} / {pg.inner_text("#crash-cause")}')
            wort, zeit = ('Abgestürzt', '0,02') if lang == 'de' else ('Crashed', '0.02')
            check(pille()[3] == f'⚠ {wort} · {zeit} s', f'{tag} {lang}: Anzeige {pille()[3]}')
        pg.evaluate('window.postMessage({type:"lang", lang:"de"}, "*")'); pg.wait_for_timeout(120)
        check(offen() and text() == SOLL['e'][0] + SOLL['e'][1][0], f'{tag} Sprachwechsel übersetzt das offene Kärtchen')
        zustand(D['ready']); zustand(D['faelle']['H1']['snapshot'])
        check(pille()[3].startswith('⚠ Hängt · 0,0') and pg.get_attribute('#crash', 'aria-label') == 'Programm hängt', f'{tag} „Hängt“ statt „Abgestürzt“ {pille()[3]}')
        if BILD: pg.screenshot(path=os.path.join(BILD, f'haengt_{theme}.png'))
        # öffnen und schließen
        zustand(D['ready']); zustand(D['faelle']['1']['snapshot'])
        check(pille()[:3] == ['pill s-crash', 'BUTTON', 'crash'] and pg.get_attribute('#st-pill', 'aria-expanded') == 'true', f'{tag} die Anzeige gehört jetzt zum Kärtchen')
        r = pg.locator('#crash').bounding_box(); q = pg.locator('#st-pill').bounding_box()
        check(r['y'] >= q['y'] + q['height'] and r['x'] >= 12 and r['x'] + r['width'] <= 1300 - 12 + .5, f'{tag} Kärtchen steht unter der Anzeige')
        if BILD: pg.screenshot(path=os.path.join(BILD, f'absturz_{theme}.png'))
        pg.click('#crash-text'); check(offen(), f'{tag} Klick ins Kärtchen lässt es offen')
        pg.mouse.click(500, 700); check(not offen(), f'{tag} Klick daneben schließt es')
        zustand(D['faelle']['1']['spaeter']); check(not offen(), f'{tag} es klappt nicht von selbst wieder auf')
        check(pille()[3] == '⚠ Abgestürzt · 0,02 s', f'{tag} die Zeit des Absturzes bleibt stehen')
        pg.click('#st-pill'); check(offen(), f'{tag} Klick auf die Anzeige öffnet es wieder')
        pg.click('#st-pill'); check(not offen(), f'{tag} … und schließt es')
        pg.focus('#st-pill'); pg.keyboard.press('Enter'); check(offen(), f'{tag} Eingabetaste öffnet')
        pg.keyboard.press('Tab'); check(pg.evaluate('document.activeElement.id') == 'crash-show', f'{tag} Tab erreicht den Knopf')
        pg.keyboard.press('Escape'); check(not offen() and pg.evaluate('document.activeElement.id') == 'st-pill', f'{tag} Esc schließt, der Fokus kehrt zurück')
        pg.keyboard.press(' '); check(offen(), f'{tag} Leertaste öffnet')
        # schmale Fenster: Kärtchen ganz im Bild, Pfeil unter der Anzeige
        for w in (900, 760, 620, 390):
            pg.set_viewport_size({'width': w, 'height': 800}); pg.wait_for_timeout(120)
            r = pg.locator('#crash').bounding_box(); q = pg.locator('#st-pill').bounding_box()
            pfeil = r['x'] + float(pg.evaluate('getComputedStyle(document.getElementById("crash")).getPropertyValue("--ax")').replace('px', ''))
            check(offen() and r['x'] >= 11.5 and r['x'] + r['width'] <= w - 11.5 and abs(pfeil - (q['x'] + q['width'] / 2)) < 2, f'{tag} Breite {w}: {r["x"]:.0f} bis {r["x"] + r["width"]:.0f}, Pfeil bei {pfeil:.0f}')
            if BILD: pg.screenshot(path=os.path.join(BILD, f'absturz_{theme}_{w}.png'))
        pg.set_viewport_size({'width': 1300, 'height': 900}); pg.wait_for_timeout(120)
        # Sprung zur Stelle
        c = D['faelle']['1']['snapshot']['crash']
        pg.click('#crash-show'); pg.wait_for_timeout(80)
        check(not offen() and pg.locator('#sub-code').is_visible(), f'{tag} „Stelle im Prozessor zeigen“ öffnet die Assembler-Ansicht')
        check(posted('listing')[-1] == c['func'], f'{tag} fragt nach der Funktion {posted("listing")[-1:]}')
        pg.evaluate('l => window.postMessage({type:"listing", listing:l}, "*")', D['faelle']['1']['listing']); pg.wait_for_timeout(80)
        z = pg.locator('.ln.fault')
        check(z.count() == 1 and z.locator('.a').inner_text() == '0x%08x' % c['pc'], f'{tag} die Zeile des Absturzes ist markiert')
        check(pg.evaluate('() => { const r = document.querySelector(".ln.fault").getBoundingClientRect(), l = document.getElementById("listing").getBoundingClientRect(); return r.top >= l.top && r.bottom <= l.bottom; }'), f'{tag} … und sichtbar')
        check(pg.evaluate('document.getElementById("fsel").value') == str(c['func']), f'{tag} die Funktion ist ausgewählt')
        zustand(D['faelle']['1']['spaeter']); check(pg.locator('.ln.fault').count() == 1, f'{tag} die Markierung bleibt')
        # Fokus-Leiste
        pg.keyboard.press('f'); pg.wait_for_timeout(80)
        check(pg.inner_text('#f-state') == 'Abgestürzt · 0,02 s' and 'crashed' in pg.get_attribute('#f-state', 'class') and not offen(), f'{tag} Fokus: Zustand in der kleinen Leiste')
        pg.keyboard.press('Escape'); pg.wait_for_timeout(80)
        r = pg.evaluate('() => { const f = document.getElementById("fbar"); f.hidden = false; const a = f.getBoundingClientRect(), b = document.getElementById("f-state").getBoundingClientRect(); f.hidden = true; return [a.top, b.top, b.bottom, a.bottom]; }')
        check(r[0] <= r[1] and r[2] <= r[3], f'{tag} … und dort an ihrem Platz {r}')
        # Reset
        zustand(D['faelle']['1']['spaeter']); zustand(D['ready'])
        check(not offen() and pille()[:3] == ['pill s-ready', 'BUTTON', 'st-pop'] and pg.locator('.ln.fault').count() == 0 and pg.get_attribute('#st-pill', 'aria-expanded') == 'false', f'{tag} nach Reset ist alles wie vorher {pille()}')
        check('crashed' not in (pg.get_attribute('#f-state', 'class') or ''), f'{tag} auch in der kleinen Leiste')
        pg.close()
    b.close()
print('Fehler auf der Seite:', errors)
print('FERTIG alles ok' if not fails and not errors else f'FEHLER: {len(fails)} {fails[:5]}')
sys.exit(1 if fails or errors else 0)
