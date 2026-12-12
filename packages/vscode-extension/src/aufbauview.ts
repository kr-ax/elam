/**
 * „Eigener Aufbau“ unter „Sketch → Lernsituation“ (seit 0.17.0; Editor seit 0.17.1, alle Bauteile 0.17.2,
 * Beschriftung und Stromfluss 0.17.3, Bausteine 0.17.4).
 *
 * Das Zeichenpaket kommt fertig aus der Erweiterung (`aufbau-art.ts`, Nachricht `aufbau`). Hier wird eingesetzt,
 * nach dem Snapshot (`scene.id === 'aufbau'`) eingefärbt und bedient:
 *  - Lauf: Leitungen in Pegelfarben, Stromfluss (wandernde Punkte, Schalter „Stromfluss zeigen“), LEDs/Segmente
 *    leuchten, Servo dreht, Summer tönt, Relais zieht an, LCD zeigt Text; Taster/Schalter/Poti/LDR/TMP36/Reed und
 *    B1/B2 der Platine sind bedienbar (sceneParam bzw. reset).
 *  - Bearbeiten (nur angehalten): Bibliothek links, Bauteile ziehen, verdrahten (Pin → Knickpunkte → Pin),
 *    auswählen, drehen (R), löschen (Entf), Eigenschaften, Beschriftungen, Rückgängig. Jede Änderung schickt die
 *    ganze Konfiguration als `aufbauSave` an die Erweiterung; sie schreibt die Datei und zeichnet neu.
 *  - „Pins in Sketch übernehmen“ (`aufbauPins`), „Neuer Aufbau“ (`aufbauNew`, Menüeintrag).
 * Das Skript darf weder Backticks noch Dollar-Klammer-Ausdrücke enthalten (Template-String in webview.ts).
 */
export const AUFBAU_CSS = String.raw`
  .stage.aufbau { max-width: 1500px; padding: 6px; }
  .stage.aufbau svg { max-height: none; }
  .stage.aufbau.ae-edit { display: flex; gap: 8px; align-items: flex-start; }
  .stage.aufbau.ae-edit #stage { flex: 1; min-width: 0; }
  #ae-lib { width: 252px; flex: 0 0 252px; max-height: 900px; overflow-y: auto; background: #111827; border: 1px solid #2b3446; border-radius: 8px; padding: 8px; box-sizing: border-box; }
  #ae-lib h4 { margin: 8px 0 4px; font-size: .8em; letter-spacing: .5px; opacity: .75; color: #cbd5e1; }
  #ae-lib .ae-tiles { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; }
  #ae-lib .ae-tile { background: #1a2130; border: 1px solid #303a4c; border-radius: 6px; padding: 2px 2px 4px; text-align: center; cursor: grab; user-select: none; color: #d5dbe5; font-size: 10px; line-height: 1.15; overflow-wrap: anywhere; hyphens: auto; }
  #ae-lib .ae-tile:hover { border-color: #4ea1f3; }
  #ae-lib .ae-tile svg { display: block; margin: 0 auto; width: 64px; height: 46px; pointer-events: none; }
  #ae-lib input { width: 100%; box-sizing: border-box; margin-bottom: 4px; }
  .ae-part { cursor: default; }
  .ae-part.ae-click { cursor: pointer; }
  .ae-editing .ae-part, .ae-editing .ae-text { cursor: move; }
  .ae-editing .ae-hit { cursor: crosshair; }
  .ae-pin { cursor: help; }
  .ae-tools { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin: 6px 0; }
  .ae-tools button.on { outline: 2px solid #4ea1f3; }
  .ae-tools label { display: inline-flex; gap: 4px; align-items: center; }
  .ae-props { border: 1px solid var(--vscode-panel-border, #333); border-radius: 6px; padding: 6px 9px; margin: 6px 0; display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; }
  .ae-props label { display: inline-flex; gap: 5px; align-items: center; }
  .ae-props input[type=text] { width: 9em; }
  .ae-props input[type=number] { width: 6em; }
  .ae-bar { display: flex; flex-wrap: wrap; gap: 8px; margin: 8px 0 4px; }
  .ae-msg { flex: 1 1 320px; border-radius: 6px; padding: 6px 9px; font-size: .92em; border: 1px solid; }
  .ae-ok { background: #13261b; border-color: #22603c; color: #9fe3b6; }
  .ae-hinweis { background: #132036; border-color: #2f5ea8; color: #a9c8f5; }
  .ae-warnung { background: #2b2412; border-color: #8a6d1d; color: #f5d27a; }
  .ae-fehler { background: #2a1416; border-color: #9b2c2c; color: #fca5a5; }
  .ae-help { font-size: .88em; opacity: .8; margin: 2px 0 6px; }
  table.ae-pins { border-collapse: collapse; margin-top: 4px; font-size: .92em; }
  table.ae-pins td, table.ae-pins th { padding: 3px 10px 3px 0; text-align: left; border-bottom: 1px solid var(--vscode-panel-border, #333); }
  table.ae-pins th { opacity: .75; font-weight: 600; }
  .ae-legend span { margin-right: 12px; white-space: nowrap; display: inline-block; }
  .ae-c-hi { color: #f97316; } .ae-c-lo { color: #3b82f6; } .ae-c-mid { color: #a855f7; } .ae-c-off { color: #6b7280; } .ae-c-flow { color: #eab308; }
`;

export const AUFBAU_JS = String.raw`
  // ---------- Eigener Aufbau ----------
  let AUFBAU = {};
  let AE_LIB = [];
  const AE = { edit: false, key: null, tool: 'select', sel: null, hist: {}, flow: false, raf: 0, wasRunning: false };
  try { AE.flow = !!(vscode.getState() || {}).aeFlow; } catch (x) {}
  const AE_HI = '#f97316', AE_LO = '#3b82f6', AE_MID = '#a855f7', AE_OFF = '#6b7280', AE_SHORT = '#ef4444';
  const AE_PREFIX = { widerstand: 'R', led: 'LED', 'rgb-led': 'RGB', taster: 'S', schalter: 'SW', poti: 'P', verteiler: 'V', steckbrett: 'BB', ldr: 'LDR', tmp36: 'TMP', reed: 'REED', summer: 'BZ', servo: 'M', relais: 'K', siebenseg: 'SEG', ledbalken: 'BAR', hc595: 'IC', pcf8574: 'IC', lcd1602: 'LCD' };
  const AE_DEFAULT = { widerstand: { ohm: 220 }, led: { farbe: 'rot' }, poti: { ohm: 10000, start: 50 }, verteiler: { laenge: 600 }, ldr: { hell: 50 }, tmp36: { temperatur: 20 }, siebenseg: { farbe: 'rot', gemeinsam: 'kathode' }, lcd1602: { adresse: '0x27' } };
  const AE_MODE = { input: 'Eingang', output: 'Ausgang', af: 'Alternativfunktion', analog: 'Analog' };
  function aeNum(x, d) { const n = Number(x); return isFinite(n) ? n : d; }
  function aeLevelText(p) {
    if (p.pwm) return 'PWM ' + (p.pwm.hz >= 1000 ? (p.pwm.hz / 1000).toFixed(2).replace('.', ',') + ' kHz' : Math.round(p.pwm.hz) + ' Hz') + ' · ' + Math.round(p.pwm.duty * 100) + ' %';
    if (p.mode === 'analog') return p.v === null ? 'offen' : p.v.toFixed(2).replace('.', ',') + ' V';
    return p.level ? 'HIGH' : 'LOW';
  }
  function aeClone(o) { return JSON.parse(JSON.stringify(o)); }
  /** Konfiguration im Dateiformat */
  function aeFileCfg(cfg) {
    return { elam: 1, titel: cfg.titel, aufgabe: cfg.aufgabe, bauteile: cfg.bauteile.map((p) => { const o = { id: p.id, typ: p.typ, x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 }; if (p.drehung) o.drehung = p.drehung; if (p.eig && Object.keys(p.eig).length) o.eig = p.eig; return o; }), 'drähte': cfg.draehte.map((w) => { const a = [w.from, w.to, w.farbe || '']; if (w.punkte && w.punkte.length) a.push(w.punkte.map((q) => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10])); return a; }), texte: cfg.texte };
  }
  function aeSave(key, cfg, keepHist) {
    const A = AUFBAU[key];
    if (!keepHist) { (AE.hist[key] = AE.hist[key] || []).push(aeClone(A.config)); if (AE.hist[key].length > 60) AE.hist[key].shift(); }
    A.config = cfg;
    post('aufbauSave', { key: key, config: aeFileCfg(cfg) });
  }
  function aeLibEntry(typ) { return AE_LIB.find((l) => l.typ === typ); }
  /** Anschluss-Position eines Bauteils (wie placePin in aufbau-art.ts) */
  function aePinPos(p, px, py) {
    const L = aeLibEntry(p.typ); if (!L) return [p.x, p.y];
    const k = L.scale, cx = L.w / 2, cy = L.h / 2, r = (p.drehung || 0) * Math.PI / 180;
    const dx = px - cx, dy = py - cy;
    return [p.x + k * (cx + dx * Math.cos(r) - dy * Math.sin(r)), p.y + k * (cy + dx * Math.sin(r) + dy * Math.cos(r))];
  }

  function drawAufbau(g, part) {
    const A = AUFBAU[part.key];
    const ui = $('scene-ui');
    ui.textContent = '';
    ui.hidden = false;
    const box = $('stage-box');
    const oldLib = $('ae-lib'); if (oldLib) oldLib.remove();
    if (AE.raf) { cancelAnimationFrame(AE.raf); AE.raf = 0; }
    if (AE.key !== part.key) { AE.key = part.key; AE.sel = null; AE.tool = 'select'; }
    if (!A || !A.render) {
      box.classList.remove('ae-edit');
      text(g, 500, 60, 'Aufbau-Datei nicht lesbar', 18, '#fca5a5', 700);
      (A && A.errors || []).slice(0, 14).forEach((e, i) => text(g, 20, 100 + i * 22, e, 13, '#e8edf5', 400, 'start'));
      return { update() {}, init() { post('scene', { id: null }); } };
    }
    const R = A.render;
    const editing = () => AE.edit && AE.key === part.key;
    box.classList.toggle('ae-edit', editing());
    const svgRoot = () => g.ownerSVGElement;
    const defs = el('defs', {}, g); defs.innerHTML = R.defs;
    const bg = el('rect', { x: 0, y: 0, width: R.width, height: R.height, fill: '#0f1522', rx: 8 }, g);
    el('rect', { x: 0, y: 0, width: R.width, height: R.height, fill: 'url(#ae-grid)', rx: 8, 'pointer-events': 'none' }, g);
    const board = el('g', { filter: 'url(#ae-sh)' }, g); board.innerHTML = R.board;
    const ld4 = board.querySelector('.ae-ld4');
    const b1 = board.querySelector('.ae-b1'), b2 = board.querySelector('.ae-b2');
    const partG = el('g', { filter: 'url(#ae-psh)' }, g);
    const labelG = el('g', {}, g);
    const parts = {};
    const cfgPart = (id) => A.config.bauteile.find((x) => x.id === id);
    function wheelOf(pg, name, idx, cur, step, lo, hi) {
      const setV = (x) => { const v = Math.max(lo, Math.min(hi, Math.round(x))); post('sceneParam', { name: name + idx, value: v }); return v; };
      pg.addEventListener('wheel', (e) => { if (editing()) return; e.preventDefault(); setV(cur() + (e.deltaY < 0 ? step : -step)); }, { passive: false });
      let drag = null;
      pg.addEventListener('pointerdown', (e) => { if (editing()) return; e.preventDefault(); try { pg.setPointerCapture(e.pointerId); } catch (x) {} drag = { y: e.clientY, v: cur() }; });
      pg.addEventListener('pointermove', (e) => { if (drag) setV(drag.v + (drag.y - e.clientY) * (hi - lo) / 200); });
      pg.addEventListener('pointerup', () => { drag = null; });
    }
    R.parts.forEach((p) => {
      const pg = el('g', { transform: p.transform, class: 'ae-part', 'data-id': p.id }, partG);
      pg.innerHTML = p.svg;
      const P = { g: pg, p: p, glows: pg.querySelectorAll('.ae-glow'), dome: pg.querySelector('.ae-dome'), cap: pg.querySelector('.ae-cap'), hl: pg.querySelector('.ae-hl'), ptr: pg.querySelector('.ae-ptr'), sl: pg.querySelector('.ae-sl'), segs: pg.querySelectorAll('.ae-seg'), mag: pg.querySelector('.ae-mag'), wave: pg.querySelector('.ae-wave'), relon: pg.querySelectorAll('.ae-relon'), lcd: pg.querySelectorAll('.ae-lcd'), bl: pg.querySelector('.ae-bl'), val: pg.querySelector('.ae-val'), pos: null, closed: false, valT: null };
      parts[p.id] = P;
      if (p.label) text(labelG, p.lx, p.ly, p.label, 10.5, '#cbd5e1', 400);
      if (p.typ === 'ldr' || p.typ === 'tmp36') P.valT = text(labelG, p.box[2] + 6, (p.box[1] + p.box[3]) / 2 + 4, '', 10.5, '#fde68a', 600, 'start');
      else if (p.typ === 'hc595' || p.typ === 'pcf8574' || p.typ === 'summer' || p.typ === 'lcd1602') P.valT = text(labelG, p.lx, p.box[3] + 16, '', 10, '#fde68a', 600);
      const tip = (t) => { el('title', {}, pg).textContent = t; };
      if (p.typ === 'taster') {
        pg.classList.add('ae-click');
        const press = (on) => { if (!editing()) post('sceneParam', { name: 'b' + p.idx, value: on ? 1 : 0 }); };
        pg.addEventListener('pointerdown', (e) => { if (editing()) return; e.preventDefault(); try { pg.setPointerCapture(e.pointerId); } catch (x) {} press(true); });
        pg.addEventListener('pointerup', () => press(false));
        pg.addEventListener('pointercancel', () => press(false));
        tip('Gedrückt halten');
      }
      if (p.typ === 'schalter' || p.typ === 'reed') {
        pg.classList.add('ae-click');
        pg.addEventListener('click', () => { if (!editing()) post('sceneParam', { name: (p.typ === 'reed' ? 'm' : 's') + p.idx, value: P.closed ? 0 : 1 }); });
        tip(p.typ === 'reed' ? 'Klicken: Magnet nähern / entfernen' : 'Klicken zum Umschalten');
      }
      if (p.typ === 'poti') { pg.classList.add('ae-click'); wheelOf(pg, 'p', p.idx, () => (P.pos === null ? 50 : P.pos * 100), 5, 0, 100); tip('Drehen: Mausrad oder ziehen (hoch/runter)'); }
      if (p.typ === 'ldr') { pg.classList.add('ae-click'); wheelOf(pg, 'l', p.idx, () => (P.pos === null ? 50 : P.pos * 100), 5, 0, 100); tip('Helligkeit: Mausrad oder ziehen'); }
      if (p.typ === 'tmp36') { pg.classList.add('ae-click'); wheelOf(pg, 't', p.idx, () => (P.pos === null ? 20 : P.pos), 1, -40, 125); tip('Temperatur: Mausrad oder ziehen'); }
    });
    // Beschriftungen
    const textG = el('g', {}, g);
    const texts = R.texts.map((t, i) => { const e = text(textG, t.x, t.y, t.text, t.size, t.color, 600, 'start'); e.classList.add('ae-text'); e.setAttribute('data-i', i); return e; });
    // Drähte
    const wireG = el('g', {}, g);
    const flowG = el('g', { 'pointer-events': 'none' }, g);
    const wires = R.wires.map((w, i) => {
      const pts = w.points.map((q) => q[0] + ',' + q[1]).join(' ');
      const W = { w: w, i: i, hidden: w.hidden };
      if (w.hidden) return W;
      W.hit = el('polyline', { points: pts, fill: 'none', stroke: 'transparent', 'stroke-width': 10, 'data-w': i }, wireG);
      W.halo = el('polyline', { points: pts, fill: 'none', stroke: '#9ca3af', 'stroke-width': 5.4, 'stroke-linejoin': 'round', opacity: w.color === '#111827' ? 1 : 0, 'pointer-events': 'none' }, wireG);
      W.glow = el('polyline', { points: pts, fill: 'none', stroke: AE_HI, 'stroke-width': 8, 'stroke-linejoin': 'round', opacity: 0, 'pointer-events': 'none' }, wireG);
      W.line = el('polyline', { points: pts, fill: 'none', stroke: w.color, 'stroke-width': 3, 'stroke-linejoin': 'round', 'pointer-events': 'none' }, wireG);
      W.dash = el('polyline', { points: pts, fill: 'none', stroke: AE_HI, 'stroke-width': 3, 'stroke-dasharray': '6 6', opacity: 0, 'pointer-events': 'none' }, wireG);
      [w.points[0], w.points[w.points.length - 1]].forEach((q) => el('circle', { cx: q[0], cy: q[1], r: 2.4, fill: '#e5e7eb', 'pointer-events': 'none' }, wireG));
      W.flow = el('polyline', { points: pts, fill: 'none', stroke: '#fde047', 'stroke-width': 3.6, 'stroke-linecap': 'round', 'stroke-dasharray': '0.1 14', opacity: 0 }, flowG);
      W.off = 0; W.speed = 0;
      return W;
    });
    // Platine: B1 (PC13 gegen GND), B2 (Reset)
    if (b1) {
      b1.style.cursor = 'pointer';
      const t1 = document.createElementNS('http://www.w3.org/2000/svg', 'title'); t1.textContent = 'B1 USER: gedrückt = PC13 an GND (im Sketch INPUT_PULLUP)'; b1.appendChild(t1);
      const press = (on) => { if (!editing()) post('sceneParam', { name: 'B1', value: on ? 1 : 0 }); };
      b1.addEventListener('pointerdown', (e) => { e.preventDefault(); try { b1.setPointerCapture(e.pointerId); } catch (x) {} press(true); });
      b1.addEventListener('pointerup', () => press(false));
      b1.addEventListener('pointercancel', () => press(false));
    }
    if (b2) {
      b2.style.cursor = 'pointer';
      const t2 = document.createElementNS('http://www.w3.org/2000/svg', 'title'); t2.textContent = 'B2 RESET: Controller neu starten'; b2.appendChild(t2);
      b2.addEventListener('click', () => { if (!editing()) post('reset'); });
    }

    // ---------- Werkzeugleiste, Prüfleiste, Pins live ----------
    const tools = document.createElement('div'); tools.className = 'ae-tools'; ui.appendChild(tools);
    const mkBtn = (label, title, fn) => { const b = document.createElement('button'); b.textContent = label; b.title = title; b.onclick = fn; tools.appendChild(b); return b; };
    let running = false;
    const editBtn = mkBtn(editing() ? '✓ Fertig' : '✎ Aufbau bearbeiten', 'Bauteile setzen, verdrahten, beschriften (nur angehalten)', () => {
      if (!editing() && running) post('pause');
      AE.edit = !editing(); AE.sel = null; AE.tool = 'select';
      choose(curScenario);
    });
    editBtn.className = 'ae-editbtn';
    let wireBtn = null, rotBtn = null, delBtn = null, undoBtn = null, textBtn = null;
    if (editing()) {
      wireBtn = mkBtn('〰 Verdrahten (W)', 'Pin anklicken, Knickpunkte setzen, Ziel-Pin anklicken; Esc bricht ab', () => setTool(AE.tool === 'wire' ? 'select' : 'wire'));
      textBtn = mkBtn('T Beschriftung', 'Auf die Fläche klicken, um einen Text zu setzen', () => setTool(AE.tool === 'text' ? 'select' : 'text'));
      rotBtn = mkBtn('⟳ Drehen (R)', 'Ausgewähltes Bauteil um 90° drehen', () => rotateSel());
      delBtn = mkBtn('🗑 Löschen (Entf)', 'Ausgewähltes Bauteil, Draht oder Text löschen', () => deleteSel());
      undoBtn = mkBtn('↶ Rückgängig', 'Letzte Änderung zurücknehmen (Strg+Z)', () => undo());
    }
    mkBtn('📄 Pins in Sketch übernehmen', 'Pinbelegung als Konstanten oben in src/main.cpp eintragen', () => post('aufbauPins', { key: part.key }));
    const flowLab = document.createElement('label');
    const flowCb = document.createElement('input'); flowCb.type = 'checkbox'; flowCb.checked = AE.flow;
    flowCb.onchange = () => { AE.flow = flowCb.checked; saveState({ aeFlow: AE.flow }); };
    flowLab.appendChild(flowCb); flowLab.appendChild(document.createTextNode(' Stromfluss zeigen'));
    tools.appendChild(flowLab);
    const help = document.createElement('div'); help.className = 'ae-help'; ui.appendChild(help);
    const props = document.createElement('div'); props.className = 'ae-props'; props.hidden = true; ui.appendChild(props);
    const bar = document.createElement('div'); bar.className = 'ae-bar'; ui.appendChild(bar);
    const pinsBox = document.createElement('div'); ui.appendChild(pinsBox);
    let lastBar = '', lastPins = '';
    function showBar(probs) {
      const key = JSON.stringify(probs);
      if (key === lastBar) return;
      lastBar = key;
      bar.textContent = '';
      const list = probs.length ? probs : [{ level: 'ok', text: '✓ Keine Auffälligkeiten (kein Kurzschluss, LEDs mit Vorwiderstand, keine belegten Pins).' }];
      list.forEach((p) => { const d = document.createElement('div'); d.className = 'ae-msg ae-' + p.level; d.textContent = (p.level === 'fehler' ? '✖ ' : p.level === 'warnung' ? '⚠ ' : p.level === 'hinweis' ? 'ⓘ ' : '') + p.text; bar.appendChild(d); });
    }
    function showPins(sc) {
      const rows = (sc ? sc.pins : []).map((p) => [p.pin + ' · ' + (p.arduino || ''), AE_MODE[p.mode] + (p.mode === 'input' && p.pull !== 'none' ? ', Pull-' + (p.pull === 'up' ? 'up' : 'down') : ''), aeLevelText(p), p.ma === null ? '' : Math.abs(p.ma).toFixed(1).replace('.', ',') + ' mA']);
      const key = JSON.stringify(rows);
      if (key === lastPins) return;
      lastPins = key;
      pinsBox.innerHTML = '';
      const h = document.createElement('div'); h.className = 'ae-legend';
      h.innerHTML = '<b>Pins live</b> &nbsp; <span class="ae-c-hi">━ HIGH</span><span class="ae-c-lo">━ LOW</span><span class="ae-c-hi">╍ PWM</span><span class="ae-c-mid">━ dazwischen/analog</span><span class="ae-c-off">┄ offen</span><span class="ae-c-flow">• Strom</span>';
      pinsBox.appendChild(h);
      if (!rows.length) return;
      const t = document.createElement('table'); t.className = 'ae-pins';
      const hr = document.createElement('tr'); ['Pin', 'Modus', 'Wert', 'Strom'].forEach((x) => { const th = document.createElement('th'); th.textContent = x; hr.appendChild(th); }); t.appendChild(hr);
      rows.forEach((r) => { const tr = document.createElement('tr'); r.forEach((x) => { const td = document.createElement('td'); td.textContent = x; tr.appendChild(td); }); t.appendChild(tr); });
      pinsBox.appendChild(t);
    }
    showBar(A.checks || []);
    showPins(null);

    // ---------- Bearbeiten ----------
    const hitG = el('g', {}, g);
    const ghostG = el('g', { 'pointer-events': 'none' }, g);
    const selG = el('g', { 'pointer-events': 'none' }, g);
    function unfocus() { const a = document.activeElement; if (a && a !== document.body && a.blur) a.blur(); }
    function svgPt(e) {
      const m = g.getScreenCTM(); if (!m) return [0, 0];
      const p = svgRoot().createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
      const q = p.matrixTransform(m.inverse());
      return [q.x, q.y];
    }
    function helpText() {
      if (!editing()) { help.textContent = ''; return; }
      help.textContent = AE.tool === 'wire' ? 'Verdrahten: Pin anklicken, mit Klicks Knickpunkte setzen, Ziel-Pin anklicken. Esc bricht ab.'
        : AE.tool === 'text' ? 'Beschriftung: auf die Fläche klicken; Text dann unten bearbeiten.'
        : 'Bauteil aus der Bibliothek auf die Fläche ziehen. Klicken = auswählen, ziehen = verschieben. Bauteile, deren Beine auf Löchern des Steckbretts liegen, stecken dort.';
      [wireBtn, textBtn].forEach((b) => { if (b) b.classList.remove('on'); });
      if (AE.tool === 'wire' && wireBtn) wireBtn.classList.add('on');
      if (AE.tool === 'text' && textBtn) textBtn.classList.add('on');
    }
    function setTool(t) { AE.tool = t; wiring = null; ghostG.textContent = ''; helpText(); hitG.style.display = t === 'wire' ? '' : 'none'; }
    function newId(typ) {
      const pre = AE_PREFIX[typ] || 'X';
      for (let n = 1; ; n++) { const id = pre + n; if (!A.config.bauteile.some((p) => p.id === id)) return id; }
    }
    /** Beine, die auf Steckbrett-Löchern liegen, mit unsichtbaren Drähten verbinden */
    function plug(cfg, p) {
      cfg.draehte = cfg.draehte.filter((w) => !(w.farbe === 'keine' && (w.from.indexOf(p.id + ':') === 0 || w.to.indexOf(p.id + ':') === 0)));
      if (p.typ === 'steckbrett' || p.typ === 'verteiler') return;
      const L = aeLibEntry(p.typ); if (!L) return;
      const boards = cfg.bauteile.filter((q) => q.typ === 'steckbrett' && q.id !== p.id);
      if (!boards.length) return;
      const holes = [];
      boards.forEach((bb) => { Object.keys(R.pins).forEach((k) => { if (k.indexOf(bb.id + ':') === 0) holes.push([k, R.pins[k]]); }); });
      // erst einrasten: nächstes Loch zum ersten Bein
      const names = Object.keys(L.pins);
      let best = null;
      names.forEach((n) => { const q = aePinPos(p, L.pins[n][0], L.pins[n][1]); holes.forEach((h) => { const d = Math.hypot(h[1][0] - q[0], h[1][1] - q[1]); if (d < 9 && (!best || d < best.d)) best = { d: d, dx: h[1][0] - q[0], dy: h[1][1] - q[1] }; }); });
      if (!best) return;
      p.x += best.dx; p.y += best.dy;
      names.forEach((n) => {
        const q = aePinPos(p, L.pins[n][0], L.pins[n][1]);
        const h = holes.find((hh) => Math.hypot(hh[1][0] - q[0], hh[1][1] - q[1]) < 3);
        if (h) cfg.draehte.push({ from: p.id + ':' + n, to: h[0], farbe: 'keine', punkte: [] });
      });
    }
    function commit(cfg) { aeSave(part.key, cfg); }
    function rotateSel() {
      if (!AE.sel || AE.sel.kind !== 'part') return;
      const cfg = aeClone(A.config); const p = cfg.bauteile.find((x) => x.id === AE.sel.id); if (!p) return;
      p.drehung = ((p.drehung || 0) + 90) % 360; plug(cfg, p); commit(cfg);
    }
    function deleteSel() {
      if (!AE.sel) return;
      const cfg = aeClone(A.config);
      if (AE.sel.kind === 'part') { const id = AE.sel.id; cfg.bauteile = cfg.bauteile.filter((p) => p.id !== id); cfg.draehte = cfg.draehte.filter((w) => w.from.indexOf(id + ':') !== 0 && w.to.indexOf(id + ':') !== 0); }
      if (AE.sel.kind === 'wire') cfg.draehte.splice(AE.sel.i, 1);
      if (AE.sel.kind === 'text') cfg.texte.splice(AE.sel.i, 1);
      AE.sel = null; commit(cfg);
    }
    function undo() {
      const h = AE.hist[part.key]; if (!h || !h.length) return;
      AE.sel = null; aeSave(part.key, h.pop(), true);
    }
    function showSel() {
      selG.textContent = '';
      props.hidden = true; props.textContent = '';
      if (!editing() || !AE.sel) return;
      if (AE.sel.kind === 'part') {
        const rp = R.parts.find((x) => x.id === AE.sel.id); if (!rp) { AE.sel = null; return; }
        el('rect', { x: rp.box[0] - 5, y: rp.box[1] - 5, width: rp.box[2] - rp.box[0] + 10, height: rp.box[3] - rp.box[1] + 10, rx: 6, fill: 'none', stroke: '#4ea1f3', 'stroke-width': 2, 'stroke-dasharray': '5 3' }, selG);
        partProps(cfgPart(AE.sel.id));
      } else if (AE.sel.kind === 'wire') {
        const W = wires[AE.sel.i]; if (!W || !W.line) { AE.sel = null; return; }
        el('polyline', { points: W.line.getAttribute('points'), fill: 'none', stroke: '#4ea1f3', 'stroke-width': 8, opacity: 0.45, 'stroke-linejoin': 'round' }, selG);
        wireProps(AE.sel.i);
      } else if (AE.sel.kind === 'text') {
        const t = texts[AE.sel.i]; if (!t) { AE.sel = null; return; }
        const bb = t.getBBox();
        el('rect', { x: bb.x - 4, y: bb.y - 3, width: bb.width + 8, height: bb.height + 6, rx: 4, fill: 'none', stroke: '#4ea1f3', 'stroke-width': 2, 'stroke-dasharray': '5 3' }, selG);
        textProps(AE.sel.i);
      }
    }
    function field(label, input) { const l = document.createElement('label'); l.appendChild(document.createTextNode(label)); l.appendChild(input); props.appendChild(l); return input; }
    function inputEl(type, value) { const i = document.createElement('input'); i.type = type; if (type === 'checkbox') i.checked = !!value; else i.value = value; return i; }
    function selectEl(opts, value) { const s = document.createElement('select'); opts.forEach((o) => { const op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; s.appendChild(op); }); s.value = value; return s; }
    function partProps(p) {
      if (!p) return;
      props.hidden = false;
      const head = document.createElement('b'); head.textContent = (AE_LIB.find((l) => l.typ === p.typ) || {}).name || p.typ; props.appendChild(head);
      const idIn = field('Name', inputEl('text', p.id));
      idIn.onchange = () => {
        const nid = idIn.value.trim();
        if (!/^[A-Za-z][A-Za-z0-9_]{0,11}$/.test(nid) || nid.toLowerCase() === 'platine' || A.config.bauteile.some((q) => q.id === nid)) { idIn.value = p.id; return; }
        const cfg = aeClone(A.config); const q = cfg.bauteile.find((x) => x.id === p.id); q.id = nid;
        cfg.draehte.forEach((w) => { if (w.from.indexOf(p.id + ':') === 0) w.from = nid + w.from.slice(p.id.length); if (w.to.indexOf(p.id + ':') === 0) w.to = nid + w.to.slice(p.id.length); });
        AE.sel = { kind: 'part', id: nid }; commit(cfg);
      };
      const set = (k, v) => { const cfg = aeClone(A.config); const q = cfg.bauteile.find((x) => x.id === p.id); q.eig = q.eig || {}; q.eig[k] = v; commit(cfg); };
      const e = p.eig || {};
      if (p.typ === 'widerstand') { const s = field('Widerstand', selectEl([[100, '100 Ω'], [150, '150 Ω'], [220, '220 Ω'], [330, '330 Ω'], [470, '470 Ω'], [680, '680 Ω'], [1000, '1 kΩ'], [2200, '2,2 kΩ'], [4700, '4,7 kΩ'], [10000, '10 kΩ'], [22000, '22 kΩ'], [47000, '47 kΩ'], [100000, '100 kΩ']], String(aeNum(e.ohm, 220)))); s.onchange = () => set('ohm', Number(s.value)); }
      if (p.typ === 'led' || p.typ === 'siebenseg') { const s = field('Farbe', selectEl([['rot', 'rot'], ['gruen', 'grün'], ['gelb', 'gelb'], ['blau', 'blau'], ['weiss', 'weiß']], String(e.farbe || 'rot').replace('ü', 'ue'))); s.onchange = () => set('farbe', s.value); }
      if (p.typ === 'siebenseg') { const s = field('Gemeinsamer Anschluss', selectEl([['kathode', 'Kathode (COM an GND)'], ['anode', 'Anode (COM an 3,3 V)']], String(e.gemeinsam || 'kathode'))); s.onchange = () => set('gemeinsam', s.value); }
      if (p.typ === 'taster') { const c = field('prellt', inputEl('checkbox', e.prellt)); c.onchange = () => set('prellt', c.checked); }
      if (p.typ === 'schalter') { const s = field('Start-Stellung', selectEl([['0', '1–2 verbunden'], ['1', '2–3 verbunden']], String(aeNum(e.stellung, 0)))); s.onchange = () => set('stellung', Number(s.value)); }
      if (p.typ === 'reed') { const c = field('Magnet am Start', inputEl('checkbox', e.magnet)); c.onchange = () => set('magnet', c.checked); }
      if (p.typ === 'poti') {
        const s = field('Widerstand', selectEl([[1000, '1 kΩ'], [10000, '10 kΩ'], [100000, '100 kΩ']], String(aeNum(e.ohm, 10000)))); s.onchange = () => set('ohm', Number(s.value));
        const n = field('Start-Stellung %', inputEl('number', aeNum(e.start, 50))); n.min = 0; n.max = 100; n.onchange = () => set('start', Math.max(0, Math.min(100, Number(n.value) || 0)));
      }
      if (p.typ === 'ldr') { const n = field('Helligkeit am Start %', inputEl('number', aeNum(e.hell, 50))); n.min = 0; n.max = 100; n.onchange = () => set('hell', Math.max(0, Math.min(100, Number(n.value) || 0))); }
      if (p.typ === 'tmp36') { const n = field('Temperatur am Start °C', inputEl('number', aeNum(e.temperatur, 20))); n.min = -40; n.max = 125; n.onchange = () => set('temperatur', Math.max(-40, Math.min(125, Number(n.value) || 0))); }
      if (p.typ === 'verteiler') { const n = field('Länge (px)', inputEl('number', aeNum(e.laenge, 600))); n.min = 120; n.step = 18; n.onchange = () => set('laenge', Math.max(120, Number(n.value) || 600)); }
      if (p.typ === 'lcd1602') { const s = field('I2C-Adresse', selectEl([['0x27', '0x27'], ['0x3F', '0x3F']], String(e.adresse || '0x27'))); s.onchange = () => set('adresse', s.value); }
      const hint = document.createElement('span'); hint.className = 'ae-help'; hint.textContent = 'R = drehen · Entf = löschen'; props.appendChild(hint);
    }
    function wireProps(i) {
      props.hidden = false;
      const w = A.config.draehte[i];
      const head = document.createElement('b'); head.textContent = 'Draht ' + w.from + ' → ' + w.to; props.appendChild(head);
      const s = field('Farbe', selectEl([['', 'automatisch'], ['schwarz', 'schwarz'], ['rot', 'rot'], ['grün', 'grün'], ['gelb', 'gelb'], ['blau', 'blau'], ['orange', 'orange'], ['weiß', 'weiß'], ['violett', 'violett'], ['pink', 'pink'], ['grau', 'grau'], ['braun', 'braun'], ['türkis', 'türkis']], w.farbe || ''));
      s.onchange = () => { const cfg = aeClone(A.config); cfg.draehte[i].farbe = s.value; commit(cfg); };
      const b = document.createElement('button'); b.textContent = 'Knickpunkte entfernen'; b.onclick = () => { const cfg = aeClone(A.config); cfg.draehte[i].punkte = []; commit(cfg); }; props.appendChild(b);
      if (AE.lastWireMa && AE.lastWireMa[i] !== undefined) { const m = document.createElement('span'); m.textContent = 'Strom: ' + Math.abs(AE.lastWireMa[i]).toFixed(2).replace('.', ',') + ' mA'; props.appendChild(m); }
    }
    function textProps(i) {
      props.hidden = false;
      const t = A.config.texte[i];
      const tx = field('Text', inputEl('text', t.text)); tx.style.width = '22em';
      tx.onchange = () => { const v = tx.value.trim(); const cfg = aeClone(A.config); if (v) cfg.texte[i].text = v; else cfg.texte.splice(i, 1); if (!v) AE.sel = null; commit(cfg); };
      const sz = field('Größe', selectEl([[10, '10'], [12, '12'], [14, '14'], [16, '16'], [20, '20'], [24, '24'], [32, '32']], String(t.groesse))); sz.onchange = () => { const cfg = aeClone(A.config); cfg.texte[i].groesse = Number(sz.value); commit(cfg); };
      const col = field('Farbe', inputEl('color', t.farbe)); col.onchange = () => { const cfg = aeClone(A.config); cfg.texte[i].farbe = col.value; commit(cfg); };
    }
    // Trefferflächen der Anschlüsse (Verdrahten)
    let wiring = null;
    const blocked = new Set(R.blocked || []);
    const pinNames = Object.keys(R.pins).filter((k) => !blocked.has(k));
    if (editing()) {
      pinNames.forEach((k) => { const q = R.pins[k]; el('circle', { class: 'ae-hit', cx: q[0], cy: q[1], r: 5.5, fill: 'transparent', 'data-t': k }, hitG); });
      A.config.bauteile.filter((p) => p.typ === 'verteiler').forEach((p) => {
        const rp = R.parts.find((x) => x.id === p.id); if (!rp) return;
        ['-', '+'].forEach((s, j) => el('rect', { class: 'ae-hit', x: rp.box[0] + 20, y: rp.box[1] + (j ? 28 : 8), width: rp.box[2] - rp.box[0] - 30, height: 12, fill: 'transparent', 'data-t': p.id + ':' + s }, hitG));
      });
      hitG.style.display = AE.tool === 'wire' ? '' : 'none';
      // Bibliothek
      const lib = document.createElement('div'); lib.id = 'ae-lib';
      const search = document.createElement('input'); search.type = 'search'; search.placeholder = '🔍 Bauteil suchen …'; lib.appendChild(search);
      const groups = {};
      AE_LIB.forEach((L) => {
        if (!groups[L.group]) { const h = document.createElement('h4'); h.textContent = L.group.toUpperCase(); lib.appendChild(h); groups[L.group] = document.createElement('div'); groups[L.group].className = 'ae-tiles'; lib.appendChild(groups[L.group]); }
        const t = document.createElement('div'); t.className = 'ae-tile'; t.title = L.name + ' – auf die Fläche ziehen'; t.dataset.typ = L.typ;
        const sv = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        const pad = 6, bx = Object.values(L.pins).reduce((a, q) => [Math.min(a[0], q[0]), Math.min(a[1], q[1]), Math.max(a[2], q[0]), Math.max(a[3], q[1])], [0, 0, L.w, L.h]);
        sv.setAttribute('viewBox', (bx[0] - pad) + ' ' + (bx[1] - pad - 8) + ' ' + (bx[2] - bx[0] + 2 * pad) + ' ' + (bx[3] - bx[1] + 2 * pad + 8));
        sv.innerHTML = '<defs>' + R.defs + '</defs>' + L.svg;
        t.appendChild(sv);
        const nm = document.createElement('div'); nm.textContent = L.name.replace(/ \(.*\)$/, ''); t.appendChild(nm);
        t.addEventListener('pointerdown', (e) => { e.preventDefault(); startDrop(L, e); });
        groups[L.group].appendChild(t);
      });
      search.oninput = () => { const q = search.value.toLowerCase(); lib.querySelectorAll('.ae-tile').forEach((t) => { t.hidden = q && t.title.toLowerCase().indexOf(q) < 0; }); };
      box.insertBefore(lib, box.firstChild);
      g.classList.add('ae-editing');
    }
    function startDrop(L, e0) {
      unfocus();
      const ghost = el('g', { opacity: 0.7 }, ghostG);
      ghost.innerHTML = L.svg;
      const move = (e) => { const q = svgPt(e); ghost.setAttribute('transform', 'translate(' + (q[0] - L.w * L.scale / 2) + ',' + (q[1] - L.h * L.scale / 2) + ') scale(' + L.scale + ')'); };
      const up = (e) => {
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
        ghostG.textContent = '';
        const q = svgPt(e);
        if (q[0] < 0 || q[1] < 0 || q[0] > R.width + 400 || q[1] > R.height + 400) return;
        const cfg = aeClone(A.config);
        const p = { id: newId(L.typ), typ: L.typ, x: Math.round(q[0] - L.w * L.scale / 2), y: Math.round(q[1] - L.h * L.scale / 2), drehung: 0, eig: aeClone(AE_DEFAULT[L.typ] || {}) };
        cfg.bauteile.push(p); plug(cfg, p);
        AE.sel = { kind: 'part', id: p.id };
        commit(cfg);
      };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
      move(e0);
    }
    // Bauteile und Texte verschieben, auswählen
    function dragStart(e, kind, id, i) {
      if (!editing() || AE.tool === 'wire') return false;
      e.preventDefault(); e.stopPropagation(); unfocus();
      const q0 = svgPt(e);
      let moved = false;
      const elx = kind === 'part' ? parts[id].g : texts[i];
      const base = kind === 'part' ? parts[id].p.transform : null;
      const move = (ev) => { const q = svgPt(ev); const dx = q[0] - q0[0], ddy = q[1] - q0[1]; if (Math.abs(dx) + Math.abs(ddy) > 3) moved = true; if (kind === 'part') elx.setAttribute('transform', 'translate(' + dx + ',' + ddy + ') ' + base); else elx.setAttribute('transform', 'translate(' + dx + ',' + ddy + ')'); };
      const up = (ev) => {
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
        const q = svgPt(ev);
        if (!moved) { AE.sel = kind === 'part' ? { kind: 'part', id: id } : { kind: 'text', i: i }; showSel(); return; }
        const cfg = aeClone(A.config);
        if (kind === 'part') { const p = cfg.bauteile.find((x) => x.id === id); p.x = Math.round(p.x + q[0] - q0[0]); p.y = Math.round(p.y + q[1] - q0[1]); plug(cfg, p); AE.sel = { kind: 'part', id: id }; }
        else { const t = cfg.texte[i]; t.x = Math.round(t.x + q[0] - q0[0]); t.y = Math.round(t.y + q[1] - q0[1]); AE.sel = { kind: 'text', i: i }; }
        commit(cfg);
      };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
      return true;
    }
    Object.keys(parts).forEach((id) => parts[id].g.addEventListener('pointerdown', (e) => dragStart(e, 'part', id), true));
    texts.forEach((t, i) => t.addEventListener('pointerdown', (e) => dragStart(e, 'text', null, i)));
    wires.forEach((W) => { if (W.hit) W.hit.addEventListener('pointerdown', (e) => { if (!editing() || AE.tool === 'wire') return; e.stopPropagation(); unfocus(); AE.sel = { kind: 'wire', i: W.i }; showSel(); }); });
    // Verdrahten
    function snapPt(q, prev) {
      const s = [Math.round(q[0] / 6) * 6, Math.round(q[1] / 6) * 6];
      if (!prev) return s;
      return Math.abs(s[0] - prev[0]) >= Math.abs(s[1] - prev[1]) ? [s[0], prev[1]] : [prev[0], s[1]];
    }
    function drawWiring(cur) {
      ghostG.textContent = '';
      if (!wiring) return;
      const pts = wiring.pts.concat(cur ? [cur] : []);
      el('polyline', { points: pts.map((q) => q[0] + ',' + q[1]).join(' '), fill: 'none', stroke: '#4ea1f3', 'stroke-width': 3, 'stroke-dasharray': '6 4' }, ghostG);
      el('circle', { cx: pts[0][0], cy: pts[0][1], r: 5, fill: 'none', stroke: '#4ea1f3', 'stroke-width': 2 }, ghostG);
    }
    hitG.addEventListener('pointerdown', (e) => {
      if (!editing() || AE.tool !== 'wire') return;
      const t = e.target.getAttribute && e.target.getAttribute('data-t'); if (!t) return;
      e.stopPropagation(); e.preventDefault(); unfocus();
      const q = svgPt(e);
      const at = R.pins[t] || [q[0], q[1]];
      if (!wiring) { wiring = { from: t, pts: [at] }; drawWiring(null); return; }
      if (t === wiring.from) { wiring = null; drawWiring(null); return; }
      const cfg = aeClone(A.config);
      cfg.draehte.push({ from: wiring.from, to: t, farbe: '', punkte: wiring.pts.slice(1) });
      wiring = null; ghostG.textContent = '';
      AE.sel = { kind: 'wire', i: cfg.draehte.length - 1 };
      commit(cfg);
    });
    bg.addEventListener('pointerdown', (e) => {
      if (!editing()) return;
      unfocus();
      const q = svgPt(e);
      if (AE.tool === 'wire' && wiring) { wiring.pts.push(snapPt(q, wiring.pts[wiring.pts.length - 1])); drawWiring(null); return; }
      if (AE.tool === 'text') {
        const cfg = aeClone(A.config);
        cfg.texte.push({ text: 'Beschriftung', x: Math.round(q[0]), y: Math.round(q[1]), groesse: 16, farbe: '#e5e7eb' });
        AE.sel = { kind: 'text', i: cfg.texte.length - 1 }; AE.tool = 'select';
        commit(cfg); return;
      }
      AE.sel = null; showSel();
    });
    const svgEl = () => g.ownerSVGElement;
    function onMove(e) { if (wiring) drawWiring(snapPt(svgPt(e), wiring.pts[wiring.pts.length - 1])); }
    function onKey(e) {
      if (!editing() || !document.body.contains(g)) { window.removeEventListener('keydown', onKey); return; }
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key === 'Escape') { if (wiring) { wiring = null; drawWiring(null); } else setTool('select'); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSel(); }
      else if (e.key === 'r' || e.key === 'R') rotateSel();
      else if (e.key === 'w' || e.key === 'W') setTool(AE.tool === 'wire' ? 'select' : 'wire');
      else if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); undo(); }
    }
    if (editing()) {
      setTimeout(() => { const s = svgEl(); if (s) s.addEventListener('pointermove', onMove); }, 0);
      if (AE.keyHandler) window.removeEventListener('keydown', AE.keyHandler);
      AE.keyHandler = onKey; window.addEventListener('keydown', onKey);
    }
    helpText();

    // ---------- Anzeige im Lauf ----------
    function aeRot(P, angle) {
      if (!P.ptr) return;
      P.ptr.setAttribute('transform', 'rotate(' + angle.toFixed(1) + ' ' + P.ptr.getAttribute('data-cx') + ' ' + P.ptr.getAttribute('data-cy') + ')');
    }
    function aeMap(P, x) { const a0 = Number(P.ptr.getAttribute('data-a0')), a1 = Number(P.ptr.getAttribute('data-a1')); return a0 + (a1 - a0) * x; }
    let lastSc = null, liveNow = false;
    function flowTick(ts) {
      AE.raf = 0;
      if (!document.body.contains(g)) return;
      const dt = AE.lastTs ? Math.min(0.1, (ts - AE.lastTs) / 1000) : 0; AE.lastTs = ts;
      let any = false;
      wires.forEach((W) => {
        if (!W.flow) return;
        if (!W.speed) { W.flow.setAttribute('opacity', 0); return; }
        any = true;
        W.off -= W.speed * dt;
        W.flow.setAttribute('stroke-dashoffset', W.off.toFixed(1));
        W.flow.setAttribute('opacity', 1);
      });
      if (any) AE.raf = requestAnimationFrame(flowTick); else AE.lastTs = 0;
    }
    function update(out, s) {
      const sc = s && s.scene && s.scene.id === 'aufbau' ? s.scene : null;
      running = !!s && s.state === 'running';
      const started = running && !AE.wasRunning;
      AE.wasRunning = running;
      if (started && editing()) { AE.edit = false; AE.sel = null; setTimeout(() => choose(curScenario), 0); return; }   // Start beendet das Bearbeiten
      const live = !!sc && s && (s.state === 'running' || s.state === 'paused');
      liveNow = live; lastSc = sc;
      if (sc) AE.lastWireMa = sc.wireMa;
      editBtn.disabled = false;
      wires.forEach((W) => {
        if (W.hidden) return;
        let col = W.w.color, dashOn = false, glowOn = false, dashArr = null;
        if (live && !editing()) {
          const net = sc.netOf[W.w.node];
          const st = net === undefined ? 'offen' : sc.nets[net];
          col = st === 'high' ? AE_HI : st === 'low' ? AE_LO : st === 'mid' ? AE_MID : st === 'kurz' ? AE_SHORT : AE_OFF;
          if (st === 'offen') dashArr = '3 4';
          dashOn = net !== undefined && sc.pwmNet[net];
          glowOn = st === 'high' && !dashOn;
          if (dashOn) col = AE_LO;
        }
        W.line.setAttribute('stroke', col);
        if (dashArr) W.line.setAttribute('stroke-dasharray', dashArr); else W.line.removeAttribute('stroke-dasharray');
        W.halo.setAttribute('opacity', col === '#111827' ? 1 : 0);
        W.dash.setAttribute('opacity', dashOn ? 1 : 0);
        W.glow.setAttribute('opacity', glowOn ? 0.25 : 0);
        // Stromfluss: Geschwindigkeit ~ log(Strom), Richtung = Vorzeichen (technische Stromrichtung)
        const ma = live && AE.flow && !editing() && sc.wireMa ? (sc.wireMa[W.i] || 0) : 0;
        W.speed = Math.abs(ma) < 0.02 ? 0 : Math.sign(ma) * (14 + 26 * Math.log10(1 + Math.abs(ma) * 10));
        W.flow.setAttribute('stroke-width', (2.4 + Math.min(3, Math.log10(1 + Math.abs(ma)) * 2)).toFixed(1));
        if (!W.speed) W.flow.setAttribute('opacity', 0);
      });
      if (wires.some((W) => W.speed) && !AE.raf) AE.raf = requestAnimationFrame(flowTick);
      Object.keys(parts).forEach((id) => {
        const P = parts[id], typ = P.p.typ;
        const L = (k) => (live ? (sc.led[k] || 0) : 0);
        if (typ === 'led' || typ === 'rgb-led') {
          P.glows.forEach((gl) => { const k = gl.getAttribute('data-k'); const b = L(k ? id + ':' + k : id); gl.setAttribute('opacity', ((gl.getAttribute('data-hl') ? 0.45 : 0.6) * b).toFixed(2)); });
          if (P.dome) P.dome.setAttribute('opacity', (0.78 + 0.2 * L(id)).toFixed(2));
        }
        if (typ === 'siebenseg' || typ === 'ledbalken') P.segs.forEach((sg) => { sg.setAttribute('opacity', (0.12 + 0.88 * L(id + ':' + sg.getAttribute('data-k'))).toFixed(2)); });
        if (typ === 'taster' && P.cap) { const on = !!(sc && sc.closed[id]); P.cap.setAttribute('r', on ? 12.8 : 14); if (P.hl) P.hl.setAttribute('opacity', on ? 0.05 : 0.18); P.closed = on; }
        if (typ === 'schalter' && P.sl) { P.closed = !!(sc && sc.closed[id]); P.sl.setAttribute('transform', P.closed ? 'translate(20,0)' : ''); }
        if (typ === 'reed') { P.closed = !!(sc && sc.closed[id]); if (P.mag) P.mag.setAttribute('opacity', P.closed ? 1 : 0); }
        if (typ === 'poti' && sc && sc.pos[id] !== undefined) { P.pos = sc.pos[id]; aeRot(P, aeMap(P, P.pos)); }
        if (typ === 'ldr' && sc && sc.light[id] !== undefined) { P.pos = sc.light[id]; if (P.valT) P.valT.textContent = '☀ ' + Math.round(P.pos * 100) + ' % hell'; }
        if (typ === 'tmp36' && sc && sc.temp[id] !== undefined) { P.pos = sc.temp[id]; if (P.valT) P.valT.textContent = '🌡 ' + P.pos + ' °C'; }
        if (typ === 'servo') { const a = live ? sc.servo[id] : null; if (a !== null && a !== undefined) aeRot(P, aeMap(P, a / 180)); if (P.val) P.val.textContent = a === null || a === undefined ? '' : Math.round(a) + '°'; }
        if (typ === 'summer') { const hz = live ? (sc.buzz[id] || 0) : 0; if (P.wave) P.wave.setAttribute('opacity', hz ? 1 : 0); if (P.valT) P.valT.textContent = hz ? '♪ ' + Math.round(hz) + ' Hz' : ''; }
        if (typ === 'relais') { const on = live && !!sc.relay[id]; P.relon.forEach((r) => r.setAttribute('opacity', on ? 1 : 0)); }
        if (typ === 'hc595' && P.valT) { const c = live && sc.chips[id]; P.valT.textContent = c ? (c.on ? 'Q7…Q0 = ' + c.out.toString(2).padStart(8, '0') : 'nicht versorgt') : ''; }
        if (typ === 'pcf8574' && P.valT) { const c = live && sc.chips[id]; P.valT.textContent = c ? (c.on ? '0x' + c.addr.toString(16) + ' · P7…P0 = ' + c.latch.toString(2).padStart(8, '0') : 'nicht am I2C-Bus') : ''; }
        if (typ === 'lcd1602') {
          const c = live && sc.chips[id];
          P.lcd.forEach((t) => { const r = Number(t.getAttribute('data-row')); t.textContent = c && c.display ? c.lines[r] : ''; });
          if (P.bl) P.bl.setAttribute('fill', c && c.light ? '#9ad14b' : c && c.display ? '#6f8a2c' : '#3d4a22');
          if (P.valT) P.valT.textContent = c ? (c.on ? 'I2C 0x' + c.addr.toString(16) : 'nicht am I2C-Bus') : '';
        }
      });
      if (ld4) ld4.setAttribute('fill', out && out.PA5 ? '#3ddc6a' : '#bfe8c9');
      if (b1) b1.setAttribute('fill', sc && sc.b1 ? '#1e40af' : '#2563eb');
      if (sc) {
        showBar((A.checks || []).concat(live ? sc.live : []));
        showPins(live ? sc : null);
      }
    }
    showSel();
    return { update: update, init() { post('scene', { id: 'aufbau', key: part.key }); } };
  }
`;
