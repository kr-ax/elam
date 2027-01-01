# Deutsch/Englisch (seit 0.25.0): Startseite, Kopfleiste, linke Leiste, Programm-Menü, geteilte Ansicht, Fokus.
# 700 und 1280 px, hell und dunkel: nichts Deutsches übrig, kein Text ragt über seinen Kasten oder einen anderen Text,
# hin und zurück ergibt dasselbe Bild, Simulation und Bedienung laufen beim Umschalten weiter.
# Alle Lernsituationen (seit Stufe 3) mit laufender Musterlösung und in seltenen Zuständen: Zeichnung, Bedienleiste, aufgeklappte Beschreibung.
# Beobachten und Prozessor (seit Stufe 4): Signale, Pins, Timer, MQTT, Konsole und alle Unterpunkte des Prozessors in vielen Zuständen,
# auch geteilt und mit eingeblendeten Erklärungen; Zeitfenster, Cursor, gewählter Pin und Timer, Haltepunkte, Konsole, Rollstand bleiben.
# Nur dieser Teil: LANG_TEIL=beob, ohne ihn: LANG_TEIL=rest
# Versuchsaufbau (seit Stufe 5), nur dieser Teil: LANG_TEIL=aufbau. Zeichnung, Bibliothek, Menüleiste, Kontextmenüs, Eigenschaften, Prüfkasten,
# Wertanzeige, EEPROM-Inhalt, geteilte Ansicht; Zoom, Ausschnitt, Auswahl, Werkzeug, angefangener Draht, Suche, Messspitzen, Rückgängig bleiben.
# Bauteilbeschreibungen (seit Stufe 6), nur dieser Teil: LANG_TEIL=teile. Blatt im Machinula-Fenster und eigenes Fenster, alle Bauteile: Bild mit
# Anschlüssen, Tabellen, Knöpfe, Beispielcode; beim Umschalten bleibt derselbe Abschnitt oben.
# Aufruf: for g in gen gen-aufbau gen-nav gen-kap4 gen-beob gen-lang-aufbau gen-lang-teile; do node tools/ui-check/$g.ts /tmp/m0-ui; done && M0_UI=/tmp/m0-ui python3 tools/ui-check/lang.py
import io, json, os, tempfile
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright
OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
load = lambda n: json.load(open(os.path.join(OUT, n), encoding='utf-8'))
AE, SER, SNAPS, K4, BEOB = load('aufbau-data.json'), load('nav-snaps.json')['crossing'], load('snaps.json'), load('kap4-snaps.json'), load('beob.json')
AEL, TEILE = load('lang-aufbau.json'), load('lang-teile.json')
for n, k in enumerate(K4.values()):   # jedes Programm ist ein eigener Lauf, sonst behält die Konsole den Text des vorigen
    k['epoch'] = 100 + n
    if k.get('console'): k['console']['epoch'] = 100 + n
TEIL = os.environ.get('LANG_TEIL', '')
SIM = ['scene', 'sceneParam', 'sceneCmd', 'inputs', 'bounce', 'start', 'pause', 'reset', 'load', 'solution', 'speed']
# Bereiche, die schon ganz übersetzt sind; jede Stufe ergänzt hier ihre Ansichten
SCOPE = '#hx, #fbar, #side, #crumb, #split-head, #tab-start, #desc, #scene-ui, #info, #view-timing, #con-wrap, #tab-dbg, #tab-mqtt, #st-pop, .foot'
# Zeichnungen in diesen Bereichen: Schrift wird wie bei den Lernsituationen mit dem deutschen Bild verglichen (JS_SVG)
SVGS = ['#timing', '#chip', '#tm-svg', '#sdp', '#dp', '#mq-flow .mqtop', '#mq-flow .mqscroll svg']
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
    'kinosaal': [{'film': 2.5, 'light': 0, 'x': 0, 'duty': 0, 'u': 0}, {'bits': 16, 'x': 40000, 'exact': False}],
    'rfid-zutritt': [{'sending': 0}, {'frames': [], 'door': True}],
    'wetterstation-mqtt': [{'power': False}, {'connected': False}, {'connected': False, 'wifi': False}, {'waiting': 'AT+MQTTPUB=0,"wetter"'}, {'framing': 3}, {'interval': 30}],
    'meldeleuchten': [{'pending': 1}, {'pending': 5}, {'transfers': []}],
    'i2c-ampel': [{'latch': 0x7a, 'btn': True}, {'transfers': []}],
}
fails, errs = [], []
BREIT = 'document.documentElement.scrollWidth'   # geteilt bei 700 px ist die Seite auch auf Deutsch breiter als das Fenster (seit 0.24.0): Englisch darf nicht breiter sein
def same(a, b, msg):   # Bilder vergleichen (Rundung beim Zeichnen: bis 40 von 255, dazu höchstens 3 einzelne Punkte); bei Abweichung beide ablegen
    x, y = (Image.open(io.BytesIO(i)).convert('RGB') for i in (a, b))
    gleich = x.size == y.size and sum(ImageChops.difference(x, y).convert('L').point(lambda v: 255 * (v > 40)).histogram()[1:]) <= 3
    if not gleich:
        for n, x in (('a', a), ('b', b)): open(os.path.join(OUT, f'lang_diff_{len(fails)}_{n}.png'), 'wb').write(x)
    check(gleich, msg)
def check(ok, msg):
    if not ok: fails.append(msg); print('FAIL', msg)

# sichtbare Textstücke: deutscher Rest, über den Rand des Kastens oder des Fensters, übereinander
JS_CHECK = r'''scope => {
  const T = [], W = document.documentElement.clientWidth, K = window.__K = {};   // __K: Befund je Textstück, zum Vergleich mit dem deutschen Bild
  let nr = '', zahl = 0;
  const add = (k, s) => { K[nr + k] = s; };
  // Ansichten, die gerade nicht zu sehen sind, zeichnen erst beim Öffnen neu
  const spaeter = e => { if (e.closest('#con-out')) return true;   // Ausgabe des Programms
    const v = e.closest('#view-timing, #tab-dbg, #tab-mqtt'); return v && !v.checkVisibility() || e.closest('#tab-dbg section[hidden], #tab-mqtt section[hidden], #s-warn[hidden]'); };
  const de = new Set(Object.keys(DATA.en).filter(k => DATA.en[k] !== k));
  const bad = s => { const t = (s || '').replace(/\s+/g, ' ').trim(); return de.has(t) || /[äöüßÄÖÜ„]/.test(t); };
  // nur was in Rollbereichen (Fußzeile, Beschreibung: seit 0.29.0) gerade zu sehen ist
  const sicht = (rs, e) => { let l = -1e9, t = -1e9, r = 1e9, b = 1e9;
    for (let q = e; q && q !== document.body; q = q.parentElement) { const o = getComputedStyle(q); if (/auto|scroll|hidden/.test(o.overflow)) { const c = q.getBoundingClientRect(); l = Math.max(l, c.left); t = Math.max(t, c.top); r = Math.min(r, c.right); b = Math.min(b, c.bottom); } if (o.position === 'fixed') break; }
    return rs.map(c => ({ left: Math.max(l, c.left), top: Math.max(t, c.top), right: Math.min(r, c.right), bottom: Math.min(b, c.bottom) })).filter(c => c.right - c.left > 1 && c.bottom - c.top > 1); };
  const wurzeln = [...document.querySelectorAll(scope)];
  wurzeln.filter(r => !wurzeln.some(q => q !== r && q.contains(r))).forEach(root => {   // verschachtelte Bereiche nur einmal
    zahl = 0;
    [root, ...root.querySelectorAll('*')].forEach(e => { if (!e.closest('#nav-lang, #st-pill') && !spaeter(e)) ['title', 'aria-label', 'placeholder'].forEach(a => { if (bad(e.getAttribute(a))) add('deutsch ' + a + e.getAttribute(a), 'deutsch ' + a + ': ' + e.getAttribute(a)); }); });
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      const n = w.currentNode, p = n.parentElement;
      if (p.checkVisibility()) zahl++;
      nr = root.id + zahl;
      if (!n.data.trim() || spaeter(p) || p.closest('#nav-lang') && LANG === 'en' && n.data === 'Deutsch') continue;
      if (bad(n.data)) add('deutsch', 'deutsch: ' + n.data.trim());
      if (p.closest('option, optgroup') || !p.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      const r = document.createRange(); r.selectNodeContents(n);
      const b = r.getBoundingClientRect(); if (!b.width) continue;
      if (p.closest('pre, .xdiag, .diagwrap, .listing, .hexbox, .vars, .stkbox, .mqlist, .mqat, .tmcode, #mq-clients, #mq-subs, #mq-ret')) continue;   // eigener Rollbalken
      if (p.closest('#timing, #chip, #tm-svg, #sdp, #dp, #mq-flow')) continue;   // Zeichnung: JS_SVG
      const z = sicht([...r.getClientRects()], p);
      if (z.length && (Math.max(...z.map(q => q.right)) > W + 1 || Math.min(...z.map(q => q.left)) < -1)) add('Fenster', 'ragt aus dem Fenster: ' + n.data.trim());
      const box = p.closest('button, select, .stbub, .moremenu, nav, header, h3, label') || p, c = box.getBoundingClientRect();
      if (b.right > c.right + 1 || b.left < c.left - 1 || b.bottom > c.bottom + 3 || b.top < c.top - 3) add('Kasten', 'ragt über den Kasten: ' + n.data.trim());
      T.push([n.data.trim(), z, p.closest('.moremenu, .stbub, #fbar, #info.blatt'), nr]);
    }
  });
  for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) if (T[i][2] === T[j][2]) for (const a of T[i][1]) for (const b of T[j][1])
    if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4) K[T[i][3] + '/' + T[j][3]] = 'übereinander: ' + T[i][0] + ' / ' + T[j][0];
  return [...new Set(Object.values(K))];
}'''

# Schrift in der Zeichnung: Rand der Zeichnung, kleinstes Kästchen um den Text, andere Texte. Nummern statt Texten, damit sich
# Deutsch und Englisch vergleichen lassen: Was schon im deutschen Bild so ist, zählt nicht.
JS_SVG = r'''sel => {
  const svg = document.querySelector(sel || '#stage svg'); if (!svg || !svg.checkVisibility()) return {};
  const S = svg.getBoundingClientRect(), k = S.width / svg.viewBox.baseVal.width, out = {};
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

# ---------- Beobachten und Prozessor ----------
def beob(b, theme, w):
    tag = f'{theme}/{w}'
    pg = b.new_page(viewport={'width': w, 'height': 900})
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.goto('file://' + os.path.join(OUT, f'page_start_{theme}.html'))
    now = [None]
    def send(m): pg.evaluate("m => window.postMessage(m, '*')", m); pg.wait_for_timeout(40)
    def state(s): now[0] = s; send({'type': 'state', 'snapshot': s['de'], 'file': '/p/firmware.elf', 'ownFile': '/p/firmware.elf', 'speedValue': '1', 'solutions': []})
    def lang(l):   # wie die Erweiterung: erst die Sprache, dann der Stand mit den Texten des Simulators
        pg.evaluate('() => { window.__posted = []; }'); send({'type': 'lang', 'lang': l})
        sent = pg.evaluate("() => (window.__posted || []).map(m => m.cmd)")
        check(not set(sent) & set(SIM + ['mview', 'pstep', 'pmode', 'bp', 'debug', 'step']), f'{tag}: beim Umschalten an den Simulator gesendet: {sent}')
        if now[0]: send({'type': 'state', 'snapshot': now[0][l], 'file': '/p/firmware.elf', 'ownFile': '/p/firmware.elf', 'speedValue': '1', 'solutions': []})
        pg.wait_for_timeout(150)   # Signale zeichnen im Takt von 100 ms
    def shot(n=None): pg.mouse.move(5, 5); pg.wait_for_timeout(60); return pg.screenshot(path=os.path.join(OUT, f'beob_{n}_{theme}_{w}.png') if n else None, full_page=True, animations='disabled')
    svgs = lambda: {s: pg.evaluate(JS_SVG, s) for s in SVGS}
    def html(): pg.evaluate(JS_CHECK, SCOPE); return pg.evaluate('window.__K')
    # keep: Ausdruck mit dem Zustand, der gleich bleiben muss; nochmal: nur bei den wichtigsten Bildern zurückschalten und vergleichen
    def view(n, keep='0', back=True):
        pg.evaluate('scrollTo(0, 0)')
        breit, old, ho, k0, de = pg.evaluate(BREIT), svgs(), html(), pg.evaluate(keep), shot(n + '_de')
        lang('en'); en = shot(n + '_en')
        enger = n.startswith('geteilt') and breit > w and pg.evaluate(BREIT) <= breit
        for i, x in html().items(): check(enger and 'Fenster' in x or i in ho and not x.startswith('deutsch'), f'{tag} {n}: {x}')
        for s, d in svgs().items():
            for i, y in d.items(): check(i in old[s], f'{tag} {n} {s}: {y}')
        k1 = pg.evaluate(keep); check(k0 == k1, f'{tag} {n}: Zustand anders: {k0} / {k1}')
        lang('de')
        if back: same(de, shot(), f'{tag} {n}: nach hin und zurück anders')
    B = BEOB
    # Signale samt Konsole
    for k, x in B['signale'].items():
        pg.select_option('#scenario', x['ls'])
        pg.evaluate("s => s.forEach(x => onState({ snapshot: x }))", x['snaps']); state(x['end']); pg.click('#nav-timing')
        if k == 'uart':
            if pg.get_attribute('#con-tog', 'aria-expanded') == 'false': pg.click('#con-tog'); pg.wait_for_timeout(200)   # Pfeil dreht sich
            view('konsole_leer')
        if not pg.is_checked('#t-dec'): pg.check('#t-dec')
        act = {'uart': 'PB7', 'spi': 'PB5', 'i2c': 'PB9', 'schleife': 'PA7'}[k]
        for win in {'uart': ['0.02', '0.002'], 'spi': ['0.00005'], 'i2c': ['0.0005'], 'schleife': ['5']}[k]:
            pg.select_option('#t-win', win); pg.evaluate("a => { T.act = T.used.includes(a) ? a : T.used[0]; T.cur = null; }", act); pg.click('#t-last')
            r = pg.locator('#timing').bounding_box(); pg.mouse.click(r['x'] + r['width'] * .6, r['y'] + 20)
            view(f'signale_{k}_{win}', '[T.win, T.start, T.live, T.cur, T.act, T.mark, $("con-out").textContent.length, $("con-out").scrollTop]')
        pg.click('#t-live')
    view('signale_live', '[T.live, T.now]')
    pg.click('#con-clear'); view('konsole_geleert'); pg.click('#con-tog')
    # Pins: gewählter Pin und aufgeklappte Liste
    pg.click('#nav-pins'); two = lambda s: {'de': s, 'en': s}
    for n, s in (('leer', SNAPS['empty']), ('busy', SNAPS['busy'])):
        state(two(s))
        for pin in ('PA5', 'PD1', 'PA0', 'PA2', 'PA13', 'PF2', 'PB6', 'PC13') if n == 'busy' else ('PA5',):
            pg.evaluate('p => { chipSelect(p); document.querySelector("#pdet details").open = true; }', pin)
            view(f'pins_{n}_{pin}', '[chipUi.sel, document.querySelector("#pdet details").open]', pin in ('PA5', 'PA13'))
    # Timer: gewählter Timer, Zusatzangaben, Klappen, Rechner
    pg.click('#nav-timer'); state(B['running']); view('timer_kurz')
    pg.check('#tm-det')
    for k in ('tm-calc', 'tm-run', 'tm-c1', 'tm-c2', 'tm-form'): pg.evaluate('k => infoShow(k, true)', k)
    for k, x in B['timer'].items(): state(x); view('timer_' + k, '[$("tm-sel").value, $("tc-t").value, $("tm-det").checked]', k in ('laeuft', 'zentriert'))
    name = pg.evaluate('$("tm-sel").options[0].value'); pg.select_option('#tm-sel', name); state(B['running'])
    for a, v in (('tc-t', '0.1234567'), ('tc-t', '0'), ('tc-t', '0.000000001'), ('tc-t', '9999'), ('tc-clk2', '0')): pg.fill('#' + a, v); view('rechner_' + v, '[$("tm-sel").value, $("tc-t").value]', False)
    # Prozessor
    for k in ('dbg', 'pipe', 'pcol', 'mem', 'memcol', 'stack'): pg.evaluate('k => infoShow(k, true)', k)
    pg.click('#nav-cpu'); send({'type': 'functions', 'functions': B['functions']}); send({'type': 'listing', 'listing': B['listing']})
    for k in ('start', 'running', 'isrHalt'): state(B[k]); view('assembler_' + k, '[$("listing").scrollTop, $("bplist").childElementCount, $("fsel").value, document.querySelectorAll(".ln.bp").length, document.querySelectorAll("#regs .chg").length]')
    pg.evaluate('$("listing").scrollTop = 30'); view('assembler_gerollt', '$("listing").scrollTop')
    send({'type': 'listing', 'listing': None}); view('assembler_ohne'); send({'type': 'listing', 'listing': B['listing']})
    pg.click('#sub-mem-btn'); pg.click('#m-sram'); chg = '[document.querySelectorAll("#m-hex .chg, #m-vars .chg").length, $("m-region").textContent.length > 0]'
    state(B['start']); state(B['isrHalt']); view('speicher', chg); check(pg.evaluate('document.querySelectorAll("#m-hex .chg, #m-vars .chg").length') > 0, f'{tag}: keine geänderten Bytes markiert')
    leer = {l: B['isrHalt'][l] | {'memory': B['isrHalt'][l]['memory'] | {'vars': [], 'window': B['isrHalt'][l]['memory']['window'] | {'region': None}}} for l in ('de', 'en')}
    state(leer); view('speicher_leer', back=False)
    pg.click('#sub-stack-btn'); state(B['start']); state(B['isrHalt']); view('stack', 'document.querySelectorAll("#s-tab .chg").length')
    for k, x in B['stack'].items(): state(x); view('stack_' + k, back=False)
    pg.click('#sub-pipe-btn'); state(B['start']); view('pipeline_start'); state(B['running']); view('pipeline_laeuft')
    for full in (False, True):
        pg.click('#p-full' if full else '#p-simple')
        for k, x in B['pipe'].items(): state(x); view(f'pipeline_{"aus" if full else "ein"}_{k}', '[$("p-full-box").hidden, $("p-mode").value, document.querySelectorAll("#p-events .warn, #p-events .bad").length]', k in ('fwd', 'sprung'))
    pg.click('#p-play'); lang('en'); check('Pause' in pg.inner_text('#p-play') and pg.evaluate('!!playTimer'), f'{tag}: Abspielen läuft nicht weiter'); lang('de'); pg.click('#p-play')
    for k in ('dbg', 'pipe', 'pcol', 'mem', 'memcol', 'stack'): pg.evaluate('k => infoShow(k, false)', k)
    # MQTT: Ablauf, gewähltes Paket und Feld, Broker, AT-Befehle
    pg.select_option('#scenario', 'wetterstation-mqtt'); state(B['mqtt']['verbunden']); pg.click('#nav-mqtt')
    for k, x in B['mqtt'].items():
        state(x)
        for s in ('flow', 'pkts', 'broker', 'at'):
            pg.click(f'#msub-{s}-btn')
            pg.evaluate('s => infoShow("mq-" + s, true)', s)
            if s == 'pkts':
                for typ in ('CONNECT', 'CONNACK', 'PUBLISH', 'SUBSCRIBE', 'SUBACK', 'PUBREL') if k == 'verbunden' else ():
                    if pg.evaluate("t => { const p = lastSnap.scene.mqtt.packets.find(p => MQT[p.bytes[0] >> 4] === t); if (p) { mqSelect(p.seq, false); const f = document.querySelectorAll('#mq-det .f'); f[Math.min(3, f.length - 1)].click(); } return !!p; }", typ):
                        view(f'mqtt_paket_{typ}', '[MQ.sel, [...document.querySelectorAll("#mq-det .f")].findIndex(f => f.classList.contains("hl")), $("mq-list").scrollTop]', typ == 'PUBLISH')
            pg.evaluate('() => { const e = document.querySelector("#mq-flow .mqscroll"); if (e) e.scrollTop = 40; $("mq-at").scrollTop = 50; }')
            view(f'mqtt_{k}_{s}', '[(document.querySelector("#mq-flow .mqscroll") || {}).scrollTop, $("mq-at").scrollTop]')
            pg.evaluate('s => infoShow("mq-" + s, false)', s)
    # im Hintergrund umgeschaltet, danach geöffnet
    state({l: B['isrHalt'][l] | {'scene': B['mqtt']['getrennt'][l]['scene']} for l in ('de', 'en')}); pg.click('#nav-sketch'); lang('en')
    for a in ('timing', 'pins', 'timer', 'mqtt', 'cpu'):
        pg.click(f'#nav-{a}'); pg.wait_for_timeout(60)
        for s in {'mqtt': ['#msub-flow-btn', '#msub-pkts-btn', '#msub-broker-btn', '#msub-at-btn'], 'cpu': ['#sub-code-btn', '#sub-stack-btn', '#sub-pipe-btn']}.get(a, [None]):
            if s: pg.click(s)
            for x in html().values(): check(not x.startswith('deutsch'), f'{tag} später geöffnet {a}: {x}')
    lang('de')
    # Geteilte Ansicht: je Bereich neben der Lernsituation
    pg.click('#split-btn'); pg.click('[data-split=mqtt]')
    view('geteilt_mqtt'); pg.select_option('#scenario', 'ampel-schleife'); state(B['signale']['schleife']['end'])
    for a in ('timing', 'pins', 'timer', 'cpu'):
        pg.click('#split-btn'); pg.click(f'[data-split={a}]')
        if a in ('timer', 'cpu'): state(B['isrHalt'])
        for s in ('code', 'mem', 'stack', 'pipe') if a == 'cpu' else ('',):
            if s: pg.click(f'#sub-{s}-btn')
            view(f'geteilt_{a}{s}')
    pg.close()

# ---------- Versuchsaufbau ----------
AE_SCOPE = '#hx, #side, #crumb, #stage-box, #scene-ui, .foot, #ae-ctx, #ae-ftb, #timing'
# was beim Umschalten gleich bleiben muss (nur Nutzerzustand, keine Texte)
AE_KEEP = r"""(() => { const st = $('stage'), sv = st.querySelector('svg').getBoundingClientRect(), l = $('ae-lib'), q = s => !!(document.querySelector(s) || {}).open;
  return JSON.stringify([curScenario, AE.edit, AE.tool, AE.sel, AE.zoom, st.scrollLeft, st.scrollTop, sv.width, sv.height, AE.flow, l && [l.hidden, l.scrollTop, l.querySelector('input').value],
    q('.ae-pk'), q('.ae-det-pins'), q('#info-d'), (AE.hist[AE.key] || []).length, (AE.probes[AE.key] || []).map(p => [p.node, p.x, p.y]), Object.keys(AE.pinned[AE.key] || {}), AE.ctx && [AE.ctx.kind, AE.ctx.ref],
    document.querySelectorAll('.ae-bub').length, $('ae-hex') && [$('ae-hex').style.left, $('ae-hex').style.top], document.querySelectorAll('#stage polyline[stroke-dasharray="6 4"]').length, scrollY, JSON.stringify(AUFBAU[AE.key].config).length]); })()"""
# Kurzbeschreibungen der Menüleiste (::after) ragen nicht aus dem Fenster, wenn sie es auf Deutsch nicht tun
JS_TIP = r"""() => Object.fromEntries([...document.querySelectorAll('#ae-tb button[data-tip]')].map((b, i) => { const s = document.createElement('span'); s.textContent = b.dataset.tip; s.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font-size:12px;padding:4px 8px;border:1px solid'; document.body.append(s);
  const w = s.offsetWidth, r = b.getBoundingClientRect(), W = document.documentElement.clientWidth; s.remove(); const x = b.classList.contains('tip-r') ? r.right - w : r.left + r.width / 2 - w / 2; return [i, Math.max(0, -x, x + w - W)]; }))"""
def aufbau(b, theme, w):
    tag = f'Aufbau {theme}/{w}'
    pg = b.new_page(viewport={'width': w, 'height': 900})
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.goto('file://' + os.path.join(OUT, f'page_start_{theme}.html'))
    now, L, nur = [None], AEL['list'], [None]   # nur: Liste mit einem Aufbau (schneller)
    def send(m): pg.evaluate("m => window.postMessage(m, '*')", m); pg.wait_for_timeout(50)
    def state(s, l='de'): now[0] = s; send({'type': 'state', 'snapshot': s[l], 'file': '/p/firmware.elf', 'ownFile': '/p/firmware.elf', 'speedValue': '1', 'solutions': []})
    def lang(l):
        pg.evaluate('() => { window.__posted = []; }'); send({'type': 'lang', 'lang': l, 'aufbau': {'lib': AEL['lib'][l], 'list': [a for a in L[l] if nur[0] in (None, a['key'])]}})
        sent = pg.evaluate("() => (window.__posted || []).map(m => m.cmd)")
        check(not set(sent) & set(SIM + ['aufbauSave', 'aufbauNew', 'aufbauOpen']), f'{tag}: beim Umschalten gesendet: {sent}')
        state(now[0], l); pg.wait_for_timeout(60)
    def shot(n=None): pg.mouse.move(w - 3, 3); pg.wait_for_timeout(120); return pg.screenshot(path=os.path.join(OUT, f'ae_{n}_{theme}_{w}.png') if n else None, full_page=not pg.evaluate('!!AE.ctx'), animations='disabled')   # ganze Seite ändert die Fenstergröße, das schließt das Kontextmenü
    js = JS_CHECK.replace("p.closest('#timing, ", "p.closest('#stage svg, .ae-tile svg, #timing, ").replace("p.closest('.moremenu, ", "p.closest('#ae-lib, #ae-ctx, #ae-ftb, .ae-bub, #ae-hex, .moremenu, ")   # liegt über der Seite bzw. rollt
    def html(): pg.evaluate(js, AE_SCOPE); return pg.evaluate('window.__K')
    def view(n, back=True):
        breit, ho, so, tip, k0, de = pg.evaluate(BREIT), html(), pg.evaluate(JS_SVG, '#stage svg'), pg.evaluate(JS_TIP), pg.evaluate(AE_KEEP), shot(n + '_de')
        lang('en'); shot(n + '_en')
        for i, x in html().items(): check(i in ho and not x.startswith('deutsch') or 'Fenster' in x and w < breit >= pg.evaluate(BREIT), f'{tag} {n}: {x}')
        for i, y in pg.evaluate(JS_SVG, '#stage svg').items(): check(i in so, f'{tag} {n} Zeichnung: {y}')
        for i, y in pg.evaluate(JS_TIP).items(): check(y <= tip[i] + 1, f'{tag} {n}: Kurzbeschreibung {i} ragt {y:.0f} px aus dem Fenster')
        k1 = pg.evaluate(AE_KEEP); check(k0 == k1, f'{tag} {n}: Zustand anders:\n  {k0}\n  {k1}')
        lang('de'); k2 = pg.evaluate(AE_KEEP); check(k0 == k2, f'{tag} {n}: Zustand nach Rückweg anders:\n  {k0}\n  {k2}')
        if back: same(de, shot(), f'{tag} {n}: nach hin und zurück anders')
    ctx = lambda kind, ref: pg.evaluate("([k, r]) => { AE.ctx = { kind: k, ref: r, x: 120, y: 120 }; choose(curScenario); }", [kind, ref])
    def edit(on):
        if pg.evaluate('AE.edit') != on: pg.click('#ae-tb .ae-editbtn'); pg.wait_for_timeout(60)
    send({'type': 'aufbau', 'lib': AEL['lib']['de'], 'list': L['de']}); state(AEL['snaps']['beispiel'])
    pg.click('#nav-sketch')
    # jeder Aufbau im Lauf, Kästen aufgeklappt, vergrößert und verschoben
    for a in L['de']:
        k = a['key'].split('.')[0]; pg.select_option('#scenario', 'aufbau:' + a['key'])
        if k == 'kaputt':
            # Fehlertexte: nur die Schrift, der Aufbau hat weder Menü noch Zustand
            lang('en'); t = pg.locator('#stage svg text').all_text_contents(); check(t[0] == 'Circuit file cannot be read' and len(t) > 9 and not any(c in ' '.join(t[1:]).replace('Platine', '') for c in 'äöüß„'), f'{tag} kaputt: {t}'); shot('kaputt_en'); lang('de'); continue
        if k in AEL['snaps']: state(AEL['snaps'][k])
        pg.evaluate("() => { AE.pk = true; document.querySelectorAll('.ae-pk, .ae-det, #info-d').forEach(d => { d.open = true; }); }"); pg.wait_for_timeout(60)
        view('lauf_' + k)
        pg.evaluate("() => { aeSetZoom(1.6); $('stage').scrollLeft = 140; $('stage').scrollTop = 90; }"); pg.wait_for_timeout(60); view('zoom_' + k, False)
    # Prüfkasten zugeklappt; „Zeigen“ findet auch auf Englisch den Stift der Platine
    pg.select_option('#scenario', 'aufbau:befunde.machinula'); state(AEL['snaps']['befunde'])
    lang('en'); n = pg.locator('.ae-go').count(); check(n > 10, f'{tag}: Befunde {n}')
    for i in range(n): pg.evaluate("i => { document.querySelectorAll('#stage .ae-hl').forEach(e => e.remove()); document.querySelectorAll('.ae-go')[i].click(); }", i); check(pg.locator('#stage .ae-hl').count() == 1, f'{tag}: „Show“ {i} zeigt nichts: ' + pg.locator('.ae-pr').nth(i).inner_text())
    pg.wait_for_timeout(700); lang('de'); pg.evaluate("AE.pk = false; document.querySelector('.ae-pk').open = false; document.querySelector('.ae-hl') && 0"); pg.wait_for_timeout(4000); view('pruefung_zu')
    # Wertanzeige (überfahren und festgehalten), Stromfluss, Messspitzen, Inhalt des EEPROM
    pg.select_option('#scenario', 'aufbau:datenlogger.machinula'); state(AEL['snaps']['datenlogger'])
    pg.evaluate("() => { AE.pinned[AE.key].TS1 = AE.pinned[AE.key].RTC1 = true; AE.probes[AE.key] = []; const W = AUFBAU[AE.key].render.wires.filter(x => !x.hidden); for (const i of [0, 4, 8]) AE.probes[AE.key].push({ node: W[i].node, x: W[i].points[0][0], y: W[i].points[0][1] }); choose(curScenario); }"); state(now[0])
    ctx('part', 'IC1'); pg.wait_for_timeout(80); view('menue_lauf', False); pg.click('#ae-ctx .ae-ci >> nth=0'); state(now[0]); pg.wait_for_timeout(60); view('eeprom', False); pg.click('#ae-hex button')
    pg.mouse.move(w - 3, 3); pg.wait_for_timeout(500)      # sonst liegt der Zeiger noch über einem Bauteil, und dessen Anzeige verschwindet mitten in der Prüfung
    pg.evaluate("() => { document.querySelector('[data-id=\"TS1\"].ae-part').dispatchEvent(new PointerEvent('pointerenter')); }"); pg.wait_for_timeout(400); view('werte', False)
    # Wertanzeige aller Bauteile
    pg.select_option('#scenario', 'aufbau:alle.machinula'); state(AEL['snaps']['alle'])
    nur[0] = 'alle.machinula'
    for i, t in AEL['types'].items():
        if t in ('verteiler', 'steckbrett'): continue
        r = []
        for l in ('de', 'en'):
            if l == 'en': lang('en')
            pg.evaluate("i => { AE.pinned[AE.key] = { [i]: true }; onState(lastMsg); }", i); r.append(html())
        for j, x in r[1].items(): check(j in r[0] and not x.startswith('deutsch'), f'{tag} Wertanzeige {t}: {x}')
        pg.evaluate("i => { delete AE.pinned[AE.key][i]; const d = document.querySelector('#ae-bubs'); if (d) d.remove(); }", i); lang('de')
    # Bearbeiten: Bibliothek, Suche, Auswahl, Eigenschaften aller Bauteile
    edit(True); view('bibliothek'); lang('en'); brk = pg.evaluate("() => [...document.querySelectorAll('.ae-tile > div')].filter(d => { const r = document.createRange(), t = d.firstChild; return t.data.split(/[ -]/).some(x => { const i = t.data.indexOf(x); r.setStart(t, i); r.setEnd(t, i + x.length); return x && new Set([...r.getClientRects()].map(q => Math.round(q.top))).size > 1; }); }).map(d => d.textContent)"); check(not [x for x in brk if 'Potentio' in x], f'{tag}: Name mitten im Wort umbrochen: {brk}'); lang('de'); pg.evaluate("$('ae-lib').scrollTop = 200"); view('bibliothek_gerollt', False)
    pg.fill('#ae-lib input', 'taster'); n0 = pg.locator('.ae-tile:visible').count(); pg.evaluate('document.activeElement.blur()'); view('suche')
    lang('en'); check(n0 == 1 and pg.locator('.ae-tile:visible').all_inner_texts() == ['Push button'], f'{tag}: Suche nach dem Umschalten: ' + str(pg.locator('.ae-tile:visible').all_inner_texts()))
    pg.fill('#ae-lib input', 'switch'); check(sorted(t.split('\n')[-1] for t in pg.locator('.ae-tile:visible').all_inner_texts()) == ['8-way DIP switch', 'Limit switch', 'Reed switch', 'Slide switch'], f'{tag}: englische Suche: ' + str(pg.locator('.ae-tile:visible').all_inner_texts())); pg.fill('#ae-lib input', ''); lang('de')
    for i, t in AEL['types'].items(): pg.evaluate("i => { AE.sel = { kind: 'part', id: i }; }", i); ctx('part', i); pg.wait_for_timeout(40); view('eig_' + t, t in ('led', 'widerstand', 'ds3231'))
    pg.evaluate("aeCloseCtx()"); ctx('aufbau', 'alle.machinula'); pg.wait_for_timeout(40); view('menue_name'); pg.evaluate("aeCloseCtx()")
    nur[0] = None; send({'type': 'aufbau', 'lib': AEL['lib']['de'], 'list': L['de']})
    # Draht, Text, Werkzeuge, angefangener Draht; ungespeicherter Aufbau
    pg.select_option('#scenario', 'aufbau:matrix.machinula'); state(AEL['snaps']['matrix']); edit(True)
    pg.evaluate("() => { AE.sel = { kind: 'wire', i: 0 }; }"); ctx('wire', 0); pg.wait_for_timeout(40); view('draht')
    pg.evaluate("() => { aeCloseCtx(); AE.sel = { kind: 'text', i: 0 }; }"); ctx('text', 0); pg.wait_for_timeout(40); view('text')
    pg.evaluate("() => { aeCloseCtx(); AE.sel = null; AE.hist[AE.key] = [aeClone(AUFBAU[AE.key].config), aeClone(AUFBAU[AE.key].config)]; choose(curScenario); }"); view('ungespeichert')
    pg.click('#ae-tb button[aria-label^="Verdrahten"]'); pg.evaluate("() => { const h = document.querySelectorAll('.ae-hit')[3]; h.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 })); }"); view('verdrahten')
    pg.keyboard.press('Escape'); pg.keyboard.press('Escape'); edit(False)
    # geteilte Ansicht: neben Signalen und Pins
    pg.select_option('#scenario', 'aufbau:beispiel.machinula'); state(AEL['snaps']['beispiel'])
    for a in ('timing', 'pins'): pg.click('#split-btn'); pg.click(f'[data-split={a}]'); view('geteilt_' + a)
    pg.click('#split-close')
    # neue Bauteile bekommen auf Englisch passende Namen
    lang('en'); edit(True); pg.evaluate("() => { window.__posted = []; }"); t = pg.locator('.ae-tile[data-typ=endschalter]'); t.scroll_into_view_if_needed(); r, z = t.bounding_box(), pg.locator('#stage').bounding_box()
    pg.mouse.move(r['x'] + 20, r['y'] + 20); pg.mouse.down(); pg.mouse.move(z['x'] + z['width'] - 60, z['y'] + z['height'] - 60, steps=4); pg.mouse.up(); pg.wait_for_timeout(50)
    c = pg.evaluate("() => (window.__posted.filter(m => m.cmd === 'aufbauSave')[0] || { value: { config: { bauteile: [{}] } } }).value.config"); check(c['bauteile'][-1].get('id') == 'LSW1' and c['bauteile'][-1].get('typ') == 'endschalter' and {d[2] for d in c.get('draehte', [])} == {d['farbe'] for d in [a for a in L['en'] if a['key'] == 'beispiel.machinula'][0]['config']['draehte']}, f'{tag}: neues Bauteil {c["bauteile"][-1]}')
    pg.close()

# ---------- Bauteilbeschreibungen ----------
JS_TEIL = r"""root => {
  const R = document.querySelector(root), W = R.getBoundingClientRect(), out = {}, box = e => e.getBoundingClientRect();
  if (R.scrollWidth > R.clientWidth + 1) out.breit = 'breiter als das Fenster';
  R.querySelectorAll('p, li, td, th, h2, button, span').forEach((e, i) => {
    if (/[äöüßÄÖÜ„]|\b(und|oder|nicht|der|das|mit|ist)\b/.test(e.textContent) && LANGEN) out['deutsch' + i] = 'deutsch: ' + e.textContent;
    const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(), c = box(e);
    if (b.width && (b.right > W.right + 1 || b.right > c.right + 1 && e.tagName !== 'SPAN')) out['rand' + i] = 'ragt hinaus: ' + e.textContent; });
  const tab = R.querySelector('.pins table'), img = R.querySelector('.pi-img');
  if (tab && img && box(tab).width < 180) out.tabelle = 'Tabelle nur ' + Math.round(box(tab).width) + ' px breit';
  const pre = R.querySelector('pre'); if (pre) out._pre = pre.scrollWidth - pre.clientWidth;
  if (img) { const S = box(img), T = [...img.querySelectorAll('text')].filter(t => t.textContent.trim()).map((t, i) => [i, t.textContent, box(t)]);
    for (const [i, s, b] of T) if (b.left < S.left - 1 || b.right > S.right + 1 || b.top < S.top - 1 || b.bottom > S.bottom + 1) out['bild' + i] = 'ragt aus dem Bild: ' + s;
    for (const [i, s, a] of T) for (const [j, t, b] of T) if (i < j && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3) out['bild' + i + '/' + j] = 'im Bild übereinander: ' + s + ' / ' + t; }
  return out;
}"""
JS_OBEN = "([root, top]) => { const S = [...document.querySelectorAll(root + ' section')], y = top ? document.querySelector(top).getBoundingClientRect().top : 0; return S.filter(s => s.getBoundingClientRect().top <= y + 2).length; }"
JS_ENDE = "root => { const e = root === 'main' ? document.documentElement : document.querySelector(root); return e.scrollTop + e.clientHeight >= e.scrollHeight - 2; }"   # kürzerer Text: weiter hinunter geht es nicht
STUB = '<script nonce="abc">window.__p=[];window.acquireVsCodeApi=()=>({postMessage:(m)=>__p.push(m),getState:()=>window.name?JSON.parse(window.name):undefined,setState:(s)=>{window.name=JSON.stringify(s)}});</script>'
def teile(b, theme, w):
    tag = f'Bauteil {theme}/{w}'
    start = open(os.path.join(OUT, f'page_start_{theme}.html'), encoding='utf-8').read()
    vars_ = '<style nonce="abc">' + start.split('<style nonce="abc">')[-1].split('</style>')[0] + 'body{background:var(--vscode-editor-background)}</style>'
    pg, pw = (b.new_page(viewport={'width': w, 'height': 900}) for _ in (0, 1))
    for q in (pg, pw): q.on('pageerror', lambda e: errs.append(str(e))); q.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.goto('file://' + os.path.join(OUT, f'page_start_{theme}.html'))
    send = lambda m: (pg.evaluate("m => window.postMessage(m, '*')", m), pg.wait_for_timeout(25))
    f = os.path.join(OUT, f'teil_{theme}_{w}.html')
    def win(t, l): open(f, 'w', encoding='utf-8').write(TEILE[l][t]['win'].replace('<style nonce', STUB + '<style nonce', 1).replace('</head>', vars_ + '</head>')); pw.goto('file://' + f)
    def vergleich(t, n, de, en):
        for i, x in en.items(): check(i in de if i != '_pre' else x <= max(de.get(i, 0), 0) + 60, f'{tag} {t} {n}: {x}')
    for t in TEILE['de']:
        send(TEILE['de'][t]['sheet']); d = pg.evaluate(JS_TEIL.replace('LANGEN', 'false'), '#ps-body')
        if t in ('led', 'max7219', 'mcp3008', 'drv8833'): pg.screenshot(path=os.path.join(OUT, f'teil_{t}_de_{theme}_{w}.png'))
        n = pg.locator('#ps-body section').count(); stellen = [None, 1, n - 1] if t in ('led', 'ds3231', 'motor') else [n // 2]
        for k in stellen:
            pg.evaluate("k => { const b = $('ps-body'); b.scrollTop = 0; if (k !== null) b.scrollTop = b.querySelectorAll('section')[k].getBoundingClientRect().top - b.getBoundingClientRect().top + 30; }", k)
            o0 = pg.evaluate(JS_OBEN, ['#ps-body', '#ps-body']); pg.evaluate('() => { window.__posted = []; }')
            send({'type': 'lang', 'lang': 'en'}); check([(m['cmd'], m['value'].get('typ')) for m in pg.evaluate('window.__posted') if m['cmd'] == 'partInfo'] == [('partInfo', t)], f'{tag} {t}: Beschreibung nicht neu angefordert')
            send(TEILE['en'][t]['sheet']); o1, ende = pg.evaluate(JS_OBEN, ['#ps-body', '#ps-body']), pg.evaluate(JS_ENDE, '#ps-body'); check(o0 == o1 or ende, f'{tag} {t}: Rollstand im Blatt {o0} → {o1}')
            if k is None: check(pg.evaluate("$('ps-body').scrollTop") == 0, f'{tag} {t}: Blatt nicht mehr oben')
            e = pg.evaluate(JS_TEIL.replace('LANGEN', 'true'), '#ps-body'); send({'type': 'lang', 'lang': 'de'}); send(TEILE['de'][t]['sheet'])
            check(ende or pg.evaluate(JS_OBEN, ['#ps-body', '#ps-body']) == o0, f'{tag} {t}: Rollstand nach Rückweg')
        vergleich(t, 'Blatt', d, e)
        if t in ('led', 'max7219', 'mcp3008', 'drv8833', 'lm75'): send({'type': 'lang', 'lang': 'en'}); send(TEILE['en'][t]['sheet']); pg.evaluate("$('ps-body').scrollTop = 0"); pg.screenshot(path=os.path.join(OUT, f'teil_{t}_en_{theme}_{w}.png')); send({'type': 'lang', 'lang': 'de'})
        # andere Beschreibung beginnt oben
        send(TEILE['de']['led' if t != 'led' else 'taster']['sheet']); check(pg.evaluate("$('ps-body').scrollTop") == 0, f'{tag} {t}: nächste Beschreibung beginnt nicht oben')
        win(t, 'de'); d = pw.evaluate(JS_TEIL.replace('LANGEN', 'false'), 'body')
        pw.evaluate("k => { scrollTo(0, 0); scrollBy(0, document.querySelectorAll('section')[k].getBoundingClientRect().top + 30); }", stellen[-1] if t != 'led' else 1); pw.wait_for_timeout(40); o0 = pw.evaluate(JS_OBEN, ['main', None])
        win(t, 'en'); pw.wait_for_timeout(20); o1 = pw.evaluate(JS_OBEN, ['main', None]); check(o0 == o1 or pw.evaluate(JS_ENDE, 'main'), f'{tag} {t}: Rollstand im Fenster {o0} → {o1}'); vergleich(t, 'Fenster', d, pw.evaluate(JS_TEIL.replace('LANGEN', 'true'), 'body'))
        if t in ('led', 'max7219', 'mcp3008', 'drv8833', 'lm75'): pw.evaluate('scrollTo(0, 0)'); pw.screenshot(path=os.path.join(OUT, f'teilwin_{t}_en_{theme}_{w}.png'), full_page=True)
        if pw.locator('#open').count():
            pw.click('#open'); pw.click('#copy'); check([m['cmd'] for m in pw.evaluate('__p')] == ['openCode', 'copyCode'] and pw.inner_text('#done') == 'copied', f'{tag} {t}: Knöpfe im Fenster')
    pg.close(); pw.close()

with sync_playwright() as p:
    b = p.chromium.launch()
    for theme in ('dark', 'light'):
        for w in (700, 1280):
            if TEIL in ('', 'beob'): beob(b, theme, w)
            if TEIL in ('', 'aufbau'): aufbau(b, theme, w)
            if TEIL in ('', 'teile'): teile(b, theme, w)
            if TEIL in ('beob', 'aufbau', 'teile'): continue
            tag = f'{theme}/{w}'
            pg = b.new_page(viewport={'width': w, 'height': 900})
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
            pg.goto('file://' + os.path.join(OUT, f'page_start_{theme}.html'))
            def send(m): pg.evaluate("m => window.postMessage(m, '*')", m); pg.wait_for_timeout(60)
            def state(s, **k): send({'type': 'state', 'snapshot': s, 'file': '/p/.pio/build/x/firmware.elf', 'ownFile': '/p/.pio/build/x/firmware.elf', 'ownAuto': True, 'speedValue': '1', 'solutions': ['ampel', 'bahnuebergang'], **k})
            def lang(l, **k): send({'type': 'lang', 'lang': l, **k})
            def shot(n=None): pg.mouse.move(5, 5); pg.wait_for_timeout(250); return pg.screenshot(path=os.path.join(OUT, f'lang_{n}_{theme}_{w}.png') if n else None, full_page=True, animations='disabled')
            def ok(where, breit=0):
                for x in pg.evaluate(JS_CHECK, SCOPE): check('ragt aus dem Fenster' in x and w < breit >= pg.evaluate(BREIT), f'{tag} {where}: {x}')
            posted = lambda: pg.evaluate('() => (window.__posted || []).splice(0)')
            state(SNAPS['blink'])

            # Startseite mit Schritten: Knopf fragt die Erweiterung, erst ihre Antwort schaltet um
            check(pg.inner_text('#nav-lang') == 'English', f'{tag}: Knopf ' + pg.inner_text('#nav-lang'))
            fold, lb = pg.locator('#nav-fold').bounding_box(), pg.locator('#nav-lang').bounding_box()
            check(lb['y'] + lb['height'] <= fold['y'] + 1, f'{tag}: Knopf steht nicht über «')
            de0 = shot('start_de'); pg.click('#st-go'); de1 = shot('schritte_de'); posted()
            pg.click('#nav-lang'); check([(m['cmd'], m['value']) for m in posted()] == [('lang', 'en')], f'{tag}: Knopf sendet nicht nur „lang“')
            lang('en')
            check(pg.inner_text('#nav-lang') == 'Deutsch' and pg.inner_text('#tab-start h3') == 'Hi, I’m Machinula!' and pg.evaluate('document.documentElement.lang') == 'en', f'{tag}: Startseite nicht englisch')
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
            check(pg.inner_text('#nav-ls-name') == 'Scenario' and pg.get_attribute('#nav-sketch', 'title') == 'Level crossing with train (timer + GPIO)' and pg.input_value('#scenario') == 'bahnuebergang', f'{tag}: Titel')
            ok('Lernsituation'); shot('zug_en'); state(SER[11]); t1 = pg.inner_text('#st-time'); check(t1 != t0.replace(',', '.'), f'{tag}: Zeit steht')
            state(SER[9]); lang('de'); same(de, shot(), f'{tag}: Lernsituation nach hin und zurück anders')
            # Menüs, geteilte Ansicht, Fokus
            lang('en'); state(SER[9]); pg.click('#more-btn'); ok('Programm-Menü'); shot('menue_en'); pg.keyboard.press('Escape')
            pg.click('#more-btn'); pg.click('#solution'); check(pg.inner_text('#prog-name') == 'Sample solution', f'{tag}: Musterlösung'); lang('de'); check(pg.inner_text('#prog-name') == 'Musterlösung', f'{tag}: Programmtaste zurück'); lang('en')
            pg.click('#more-btn'); pg.click('#prog-own'); pg.click('#split-btn'); ok('Ansichten-Menü'); pg.click('[data-split=timing]'); lang('de'); breit = pg.evaluate(BREIT); lang('en'); ok('geteilt', breit); shot('geteilt_en')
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
                if pg.is_visible('#info-btn') and pg.is_hidden('#info'): pg.click('#info-btn')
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
            check(pg.inner_text('#nav-ls-name') == 'Circuit' and pg.get_attribute('#nav-sketch', 'title') == AE['list'][0]['title'], f'{tag}: Leiste im Versuchsaufbau')
            check(pg.locator('#scenario optgroup').last.get_attribute('label') == 'Circuits' and 'Create new circuit' in pg.locator('#scenario option').last.text_content(), f'{tag}: Auswahl')
            shot('aufbau_en'); lang('de', aufbau={'lib': AE['lib'], 'list': AE['list']}); same(d0, shot(), f'{tag}: Versuchsaufbau nach hin und zurück anders')
            # Messspitze: Zeile und Kurve in Signale bleiben
            pg.evaluate("() => { AE.probes = AE.probes || {}; AE.probes[AE.key] = [{ node: Object.keys(lastStateSnap.scene.netOf).find(n => n.startsWith('MCU:PA')), x: 900, y: 500 }]; onState(lastMsg); }")
            probe = lambda: pg.evaluate("() => [AE.probes[AE.key].map(p => p.node + p.x).join(), Object.keys(T.probes).length, Object.values(T.tr).map(a => a.length).join(), T.probes['@1'].label.split(' ')[0]]")
            p0 = probe(); lang('en', aufbau={'lib': AE['lib'], 'list': AE['list']}); state(AE['snaps']['idle']); p1 = probe(); lang('de', aufbau={'lib': AE['lib'], 'list': AE['list']})
            check(p0[:3] == p1[:3] and [p0[3], p1[3]] == ['Spitze', 'Probe'], f'{tag}: Messspitze nach Umschalten anders: {p0} {p1}')
            pg.close()
    b.close()
check(not errs, f'Fehler in der Seite: {errs[:5]}')
print('FERTIG alles ok' if not fails else f'{len(fails)} FEHLER')
