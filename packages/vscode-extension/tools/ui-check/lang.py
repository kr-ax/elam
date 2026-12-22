# Deutsch/Englisch (seit 0.25.0): Startseite, Kopfleiste, linke Leiste, Programm-Menü, geteilte Ansicht, Fokus.
# 700 und 1280 px, hell und dunkel: nichts Deutsches übrig, kein Text ragt über seinen Kasten oder einen anderen Text,
# hin und zurück ergibt dasselbe Bild, Simulation und Bedienung laufen beim Umschalten weiter.
# Alle Lernsituationen (seit Stufe 3) mit laufender Musterlösung und in seltenen Zuständen: Zeichnung, Bedienleiste, aufgeklappte Beschreibung.
# Aufruf: for g in gen gen-aufbau gen-nav gen-kap4; do node tools/ui-check/$g.ts /tmp/m0-ui; done && M0_UI=/tmp/m0-ui python3 tools/ui-check/lang.py
import io, json, os, tempfile
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright
OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
load = lambda n: json.load(open(os.path.join(OUT, n), encoding='utf-8'))
AE, SER, SNAPS, K4 = load('aufbau-data.json'), load('nav-snaps.json')['crossing'], load('snaps.json'), load('kap4-snaps.json')
SIM = ['scene', 'sceneParam', 'sceneCmd', 'inputs', 'bounce', 'start', 'pause', 'reset', 'load', 'solution', 'speed']
# Bereiche, die schon ganz übersetzt sind; jede Stufe ergänzt hier ihre Ansichten
SCOPE = '#hx, #fbar, #side, #crumb, #split-head, #tab-start, #desc, #scene-ui, #info'
# seltene Zustände je Lernsituation: Änderungen an der Szene im laufenden Zustand
RARE = {
    'schrittmotor': [{'lost': 1, 'moving': True}, {'lost': 12, 'field': None}],
    'bahnuebergang': [{'train': {'visible': True, 'front': 40, 'k': 12, 'rel': 1.5, 'phase': p}} for p in ('Annäherung', 'Befahren', 'Räumen', 'Nachlauf', 'Ruhe')],
    'foerderband-zaehler': [{'running': False, 'speed': 0}, {'running': False, 'speed': .2}, {'box': 1}],
    'markise': [{'conflict': True}, {'dir': 0, 'pos': 1, 'outOn': True}, {'dir': 0, 'pos': 0, 'endHigh': True, 'inOn': True}, {'dir': -1, 'pos': .5}, {'dir': 0, 'pos': .5, 'endHigh': False, 'storm': True, 'hz': 0}],
    'servomotor': [{'powered': False, 'targetDeg': None, 'speed': 0, 'pulse': {'pin': 'PC7', 'widthMs': w, 'periodMs': 20, 'recognized': False, 'active': False}} for w in (.12, 3.4, None)] + [{'speed': -300}, {'speed': 0}],
    'servo-schranke': [{'servo': {'widthMs': 3.4, 'periodMs': 20, 'recognized': False, 'active': False, 'targetDeg': 0}}],
    'foerderband': [{'v': 0, 'lastTip': None}, {'t': 9, 'lastTip': {'t': 8.9, 'cause': 'belt jerks (PWM 5.0 Hz – too slow)'}}, {'t': 19, 'lastTip': {'t': 8.9, 'cause': 'belt jerks (PWM 5.0 Hz – too slow)'}}],
    'wassertank': [{'overflow': True}, {'empty': True, 'pump': True}, {'empty': True, 'pump': False}],
    'daemmerung': [{'auto': True, 'hour': 13.5}, {'lamp': False}],
    'rfid-zutritt': [{'sending': 0}, {'frames': [], 'door': True}],
    'wetterstation-mqtt': [{'power': False}, {'connected': False}, {'connected': False, 'wifi': False}, {'waiting': 'AT+MQTTPUB=0,"wetter"'}, {'framing': 3}, {'interval': 30}],
    'meldeleuchten': [{'pending': 1}, {'pending': 5}, {'transfers': []}],
    'i2c-ampel': [{'latch': 0x7a, 'btn': True}, {'transfers': []}],
}
fails, errs = [], []
def same(a, b, msg):   # Bilder vergleichen (Rundung beim Zeichnen bis 40 von 255 erlaubt); bei Abweichung beide ablegen
    x, y = (Image.open(io.BytesIO(i)).convert('RGB') for i in (a, b))
    gleich = x.size == y.size and max(m for _, m in ImageChops.difference(x, y).getextrema()) <= 40
    if not gleich:
        for n, x in (('a', a), ('b', b)): open(os.path.join(OUT, f'lang_diff_{len(fails)}_{n}.png'), 'wb').write(x)
    check(gleich, msg)
def check(ok, msg):
    if not ok: fails.append(msg); print('FAIL', msg)

# sichtbare Textstücke: deutscher Rest, über den Rand des Kastens oder des Fensters, übereinander
JS_CHECK = r'''scope => {
  const out = [], T = [], W = document.documentElement.clientWidth;
  const de = new Set(Object.keys(DATA.en).filter(k => DATA.en[k] !== k));
  const bad = s => { const t = (s || '').replace(/\s+/g, ' ').trim(); return de.has(t) || /[äöüßÄÖÜ„]/.test(t); };
  document.querySelectorAll(scope).forEach(root => {
    [root, ...root.querySelectorAll('*')].forEach(e => { if (!e.closest('#nav-lang, #st-pill')) ['title', 'aria-label', 'placeholder'].forEach(a => { if (bad(e.getAttribute(a))) out.push('deutsch ' + a + ': ' + e.getAttribute(a)); }); });
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      const n = w.currentNode, p = n.parentElement;
      if (!n.data.trim() || p.closest('#nav-lang') && LANG === 'en' && n.data === 'Deutsch') continue;
      if (bad(n.data)) out.push('deutsch: ' + n.data.trim());
      if (p.closest('option, optgroup') || !p.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      const r = document.createRange(); r.selectNodeContents(n);
      const b = r.getBoundingClientRect(); if (!b.width) continue;
      if (p.closest('pre, .xdiag')) continue;   // eigener Rollbalken
      if (b.right > W + 1 || b.left < -1) out.push('ragt aus dem Fenster: ' + n.data.trim());
      const box = p.closest('button, select, .stbub, .moremenu, nav, header, h3, label') || p, c = box.getBoundingClientRect();
      if (b.right > c.right + 1 || b.left < c.left - 1 || b.bottom > c.bottom + 3 || b.top < c.top - 3) out.push('ragt über den Kasten: ' + n.data.trim());
      T.push([n.data.trim(), [...r.getClientRects()], p.closest('.moremenu, .stbub, #fbar')]);
    }
  });
  for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) if (T[i][2] === T[j][2]) for (const a of T[i][1]) for (const b of T[j][1])
    if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4) out.push('übereinander: ' + T[i][0] + ' / ' + T[j][0]);
  return [...new Set(out)];
}'''

# Schrift in der Zeichnung: Rand der Zeichnung, kleinstes Kästchen um den Text, andere Texte. Nummern statt Texten, damit sich
# Deutsch und Englisch vergleichen lassen: Was schon im deutschen Bild so ist, zählt nicht.
JS_SVG = r'''() => {
  const svg = document.querySelector('#stage svg'), S = svg.getBoundingClientRect(), k = S.width / svg.viewBox.baseVal.width, out = {};
  const box = e => e.getBoundingClientRect(), vis = e => e.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  const R = [...svg.querySelectorAll('rect')].filter(vis).map(box).filter(b => b.width > 12 && b.height > 8);
  const T = [...svg.querySelectorAll('text')].map((e, i) => ({ i, s: e.textContent.trim(), e })).filter(t => t.s && vis(t.e)).map(t => ({ ...t, b: box(t.e) }));
  for (const t of T) {
    const b = t.b, x = (b.left + b.right) / 2, y = (b.top + b.bottom) / 2;
    if (b.left < S.left - 1 || b.right > S.right + 1) out[t.i + ' Rand'] = 'ragt aus der Zeichnung: ' + t.s;
    const c = R.filter(r => x > r.left && x < r.right && y > r.top && y < r.bottom).sort((a, b) => a.width * a.height - b.width * b.height)[0];
    if (c && (b.left < c.left + k || b.right > c.right - k)) out[t.i + ' Kasten'] = 'ragt über das Kästchen: ' + t.s;
  }
  for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { const a = T[i].b, b = T[j].b;
    if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 * k && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4 * k) out[T[i].i + '/' + T[j].i] = 'übereinander: ' + T[i].s + ' / ' + T[j].s; }
  return out;
}'''
JS_DE = JS_CHECK.replace("if (p.closest('option, optgroup')", "if (p.closest('svg') || p.closest('option, optgroup')")

with sync_playwright() as p:
    b = p.chromium.launch()
    for theme in ('dark', 'light'):
        for w in (700, 1280):
            tag = f'{theme}/{w}'
            pg = b.new_page(viewport={'width': w, 'height': 900})
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
            pg.goto('file://' + os.path.join(OUT, f'page_start_{theme}.html'))
            def send(m): pg.evaluate("m => window.postMessage(m, '*')", m); pg.wait_for_timeout(60)
            def state(s, **k): send({'type': 'state', 'snapshot': s, 'file': '/p/.pio/build/x/firmware.elf', 'ownFile': '/p/.pio/build/x/firmware.elf', 'ownAuto': True, 'speedValue': '1', 'solutions': ['ampel', 'bahnuebergang'], **k})
            def lang(l, **k): send({'type': 'lang', 'lang': l, **k})
            def shot(n=None): pg.mouse.move(5, 5); pg.wait_for_timeout(250); return pg.screenshot(path=os.path.join(OUT, f'lang_{n}_{theme}_{w}.png') if n else None, full_page=True, animations='disabled')
            def ok(where):
                for x in pg.evaluate(JS_CHECK, SCOPE): check(False, f'{tag} {where}: {x}')
            posted = lambda: pg.evaluate('() => (window.__posted || []).splice(0)')
            state(SNAPS['blink'])

            # Startseite mit Schritten: Knopf fragt die Erweiterung, erst ihre Antwort schaltet um
            check(pg.inner_text('#nav-lang') == 'English', f'{tag}: Knopf ' + pg.inner_text('#nav-lang'))
            fold, lb = pg.locator('#nav-fold').bounding_box(), pg.locator('#nav-lang').bounding_box()
            check(lb['y'] + lb['height'] <= fold['y'] + 1, f'{tag}: Knopf steht nicht über «')
            de0 = shot('start_de'); pg.click('#st-go'); de1 = shot('schritte_de'); posted()
            pg.click('#nav-lang'); check([(m['cmd'], m['value']) for m in posted()] == [('lang', 'en')], f'{tag}: Knopf sendet nicht nur „lang“')
            lang('en')
            check(pg.inner_text('#nav-lang') == 'Deutsch' and pg.inner_text('#tab-start h3') == 'Hi, I’m Elam!' and pg.evaluate('document.documentElement.lang') == 'en', f'{tag}: Startseite nicht englisch')
            check(pg.inner_text('.tl-pio li:first-child').replace('\xa0', ' ') == 'Open the template and press ✓ Build.', f'{tag}: Schritte')
            ok('Startseite'); shot('schritte_en'); pg.click('label[for="st-tool-ard"]'); ok('Arduino'); pg.click('label[for="st-tool-pio"]')
            lang('de'); same(de1, shot(), f'{tag}: Schritte nach hin und zurück anders')
            pg.click('#st-go'); same(de0, shot(), f'{tag}: Startseite nach hin und zurück anders')

            # laufende Lernsituation: Zeit läuft weiter, nichts geht an den Simulator
            pg.select_option('#scenario', 'bahnuebergang'); pg.wait_for_timeout(50)
            for s in SER[:10]: state(s)
            de = shot('zug_de'); posted(); t0 = pg.inner_text('#st-time')
            lang('en'); sent = [m['cmd'] for m in posted()]
            check(not set(sent) & set(SIM), f'{tag}: beim Umschalten an den Simulator gesendet: {sent}')
            check(pg.inner_text('#st-word') == 'Running' and pg.inner_text('#st-time') == t0.replace(',', '.'), f'{tag}: Zustand ' + pg.inner_text('#st-pill'))
            check(pg.inner_text('#nav-ls-name') == 'Level crossing with train (timer + GPIO)' and pg.input_value('#scenario') == 'bahnuebergang', f'{tag}: Titel')
            ok('Lernsituation'); shot('zug_en'); state(SER[11]); t1 = pg.inner_text('#st-time'); check(t1 != t0.replace(',', '.'), f'{tag}: Zeit steht')
            state(SER[9]); lang('de'); same(de, shot(), f'{tag}: Lernsituation nach hin und zurück anders')
            # Menüs, geteilte Ansicht, Fokus
            lang('en'); state(SER[9]); pg.click('#more-btn'); ok('Programm-Menü'); shot('menue_en'); pg.keyboard.press('Escape')
            pg.click('#more-btn'); pg.click('#solution'); check(pg.inner_text('#prog-name') == 'Sample solution', f'{tag}: Musterlösung'); lang('de'); check(pg.inner_text('#prog-name') == 'Musterlösung', f'{tag}: Programmtaste zurück'); lang('en')
            pg.click('#more-btn'); pg.click('#prog-own'); pg.click('#split-btn'); ok('Ansichten-Menü'); pg.click('[data-split=timing]'); ok('geteilt'); shot('geteilt_en')
            check(pg.inner_text('#split-name') == 'Signals', f'{tag}: Name der zweiten Hälfte'); lang('de'); check(pg.inner_text('#split-name') == 'Signale' and pg.is_visible('#view-timing'), f'{tag}: Teilung nach Umschalten'); lang('en')
            pg.click('#split-close'); pg.click('#nav-cpu'); ok('Prozessor'); check(pg.inner_text('#crumb-here') == 'Processor' and pg.inner_text('#crumb-back') == '‹ Level crossing with train', f'{tag}: Rückweg ' + pg.inner_text('#crumb')); pg.click('#nav-sketch')
            pg.click('#focus-btn'); ok('Fokus'); check(pg.inner_text('#f-exit') == '✕ Exit focus', f'{tag}: Fokus'); pg.keyboard.press('Escape')
            state(SNAPS['blink'] | {'state': 'ready'}, fresh=True); ok('neu geladen'); state(SNAPS['empty'], ownFile='', file=''); ok('ohne Programm'); state(SER[9])
            # eingeklappt nur die Weltkugel
            pg.click('#nav-fold'); check(not pg.is_visible('#nav-lang-name') and pg.is_visible('#nav-lang svg') and pg.get_attribute('#nav-fold', 'title') == 'Expand sidebar', f'{tag}: eingeklappt'); shot('mini_en')
            lang('de'); check(pg.get_attribute('#nav-fold', 'title') == 'Leiste ausklappen', f'{tag}: Hinweis an «'); pg.click('#nav-fold')

            # Alle Lernsituationen: Zeichnung, Bedienleiste und aufgeklappte Beschreibung
            lang('de')
            for ls, snap in K4.items():
                pg.select_option('#scenario', ls); state(snap)
                if pg.locator('#info-d').count() and not pg.evaluate("document.getElementById('info-d').open"): pg.click('#info-d summary')
                states = [snap] + [snap | {'scene': snap['scene'] | r} for r in RARE.get(ls, [])] + [SNAPS['empty'] | {'scene': None}]
                de = shot(f'{ls}_de'); posted()
                old = []
                for x in states: state(x); old.append(pg.evaluate(JS_SVG))
                state(snap); posted(); lang('en'); sent = [m['cmd'] for m in posted()]
                check(not set(sent) & set(SIM), f'{tag} {ls}: beim Umschalten an den Simulator gesendet: {sent}')
                ok(ls); shot(f'{ls}_en')
                for n, x in enumerate(states):
                    state(x)
                    for y in pg.evaluate(JS_DE, '#stage'): check(False, f'{tag} {ls} {n}: {y}')
                    for i, y in pg.evaluate(JS_SVG).items(): check(i in old[n], f'{tag} {ls} {n}: {y}')
                    ok(f'{ls} {n}')
                state(snap); lang('de'); same(de, shot(), f'{tag} {ls}: nach hin und zurück anders')

            # Auto auf der Kontaktschleife bleibt stehen, wo es ist
            pg.select_option('#scenario', 'ampel-schleife'); pg.focus('.car[role=slider]')
            for _ in range(5): pg.keyboard.press('Shift+ArrowRight')
            car = lambda: pg.get_attribute('.car[role=slider]', 'transform')
            c0, i0 = car(), pg.evaluate('JSON.stringify(inputLevels)'); posted(); lang('en')
            check(car() == c0 and pg.evaluate('JSON.stringify(inputLevels)') == i0 and 'true' in i0 and not set(m['cmd'] for m in posted()) & set(SIM), f'{tag}: Auto oder Eingang nach Umschalten anders')
            lang('de')

            # RFID: das angeklickte Byte in der Lupe bleibt gewählt
            pg.select_option('#scenario', 'rfid-zutritt'); state(K4['rfid-zutritt'])
            pg.evaluate("[...document.querySelectorAll('#stage svg text')].find(t => t.textContent === '41h').dispatchEvent(new MouseEvent('click', { bubbles: true }))"); state(K4['rfid-zutritt'])
            byte = lambda: pg.evaluate("[...document.querySelectorAll('#stage svg text')].map(t => t.textContent).find(t => /^Byte [0-9]+ (von|of) 16/.test(t))")
            check(byte().startswith('Byte 3 von'), f'{tag}: Byte nicht gewählt: {byte()}'); lang('en'); check(byte().startswith('Byte 3 of'), f'{tag}: gewähltes Byte verloren: {byte()}'); lang('de')

            # Versuchsaufbau: gleiche Schaltung, Zoom und Bildausschnitt bleiben, Name aus der Datei bleibt
            send({'type': 'aufbau', 'lib': AE['lib'], 'list': AE['list']}); pg.select_option('#scenario', 'aufbau:' + AE['list'][0]['key']); state(AE['snaps']['idle'])
            pg.evaluate("() => { const z = document.querySelector('#ae-tb [title*=\"ergrößern\"]'); if (z) z.click(); }"); pg.wait_for_timeout(200)
            size = lambda: pg.evaluate("() => { const r = document.querySelector('#stage svg').getBoundingClientRect(); return [r.width, r.height, AE.scroll.join(), scrollY]; }")
            z0, d0 = size(), shot('aufbau_de'); posted()
            lang('en', aufbau={'lib': AE['lib'], 'list': AE['list']}); sent = [m['cmd'] for m in posted()]
            check(not set(sent) & set(SIM), f'{tag}: Versuchsaufbau neu an den Simulator: {sent}')
            check(size() == z0, f'{tag}: Zoom oder Ausschnitt anders: {z0} {size()}')
            check(pg.inner_text('#grp-ls') == 'Circuit' and pg.inner_text('#nav-ls-name') == AE['list'][0]['title'], f'{tag}: Leiste im Versuchsaufbau')
            check(pg.locator('#scenario optgroup').last.get_attribute('label') == 'Circuits' and 'Create new circuit' in pg.locator('#scenario option').last.text_content(), f'{tag}: Auswahl')
            shot('aufbau_en'); lang('de', aufbau={'lib': AE['lib'], 'list': AE['list']}); same(d0, shot(), f'{tag}: Versuchsaufbau nach hin und zurück anders')
            pg.close()
    b.close()
check(not errs, f'Fehler in der Seite: {errs[:5]}')
print('FERTIG alles ok' if not fails else f'{len(fails)} FEHLER')
