/**
 * Zutritt mit RFID-Karte (UART) unter „Sketch → Lernsituation“ (seit 0.13.0): links Schaltschranktür mit RFID-Leser,
 * LEDs und Riegel, darunter drei Karten zum Anklicken (sceneParam 'card'); rechts der Busmonitor der Leitung RX
 * (PB7): alle Bytes des letzten Rahmens als Kästchen (schon gesendete hervorgehoben), darunter die Lupe auf ein Byte
 * (Startbit, D0 … D7, Stoppbit) mit Erklärung. Byte anklicken = Lupe darauf (Zustand der Oberfläche).
 * Checkbox „Nach jedem Telegramm anhalten“ (sceneParam 'pause').
 * Darstellung NUR aus dem Snapshot (`scene.id === 'rfid'`); keine Animation in Wandzeit. Keine Auswertung.
 * Das Skript darf weder Backticks noch Dollar-Klammer-Ausdrücke enthalten (Template-String in webview.ts).
 */
export const RFID_JS = String.raw`
  // ---------- Zutritt mit RFID-Karte ----------
  function drawRfid(g, part, id) {
    const R = DATA.rfid;
    const C_TXT = '#e8edf5', C_DIM = '#9aa7bd', C_LINE = '#5b6b82', C_HOT = '#f5a524', C_SIG = '#5fd4e0', C_GRN = '#3cff6e';
    text(g, 550, 18, TR(part.label), 18, C_TXT, 600);
    const hx = (b) => (b < 16 ? '0' : '') + b.toString(16).toUpperCase();
    const nameOf = (b) => (b === 2 ? 'STX' : b === 3 ? 'ETX' : b === 13 ? 'CR' : b === 10 ? 'LF' : String.fromCharCode(b));

    // ================= Schaltschrank mit Leser
    el('rect', { x: 10, y: 30, width: 330, height: 520, rx: 8, fill: '#121927', stroke: '#33405a' }, g);
    text(g, 22, 48, TR('Schaltschrank mit RFID-Leser'), 12.5, C_DIM, 700, 'start');
    el('rect', { x: 40, y: 62, width: 230, height: 300, rx: 6, fill: '#4a5568', stroke: '#2b3444', 'stroke-width': 3 }, g);
    const gap = el('rect', { x: 250, y: 72, width: 10, height: 280, fill: '#0b0f16', opacity: 0 }, g);
    el('rect', { x: 50, y: 72, width: 202, height: 280, rx: 4, fill: '#5b6678', stroke: '#3a4558', 'stroke-width': 2 }, g);
    el('polygon', { points: '150,84 176,128 124,128', fill: '#f2c230', stroke: '#1a1a1a', 'stroke-width': 2 }, g);
    el('polyline', { points: '153,95 144,111 155,111 147,124', fill: 'none', stroke: '#1a1a1a', 'stroke-width': 3 }, g);
    // Leser
    el('rect', { x: 95, y: 170, width: 110, height: 120, rx: 10, fill: '#10151f', stroke: '#2b3444', 'stroke-width': 2 }, g);
    const waves = [16, 26, 36].map((r) => el('path', { d: 'M' + (150 - r) + ' 238 A' + r + ' ' + r + ' 0 0 1 ' + (150 + r) + ' 238', fill: 'none', stroke: C_SIG, 'stroke-width': 2, opacity: 0.25 }, g));
    text(g, 150, 270, 'ID-12LA', 11, C_TXT, 700);
    // Ausgänge (LED grün, LED rot, Türöffner): Leitungen vor LEDs und Riegel zeichnen, damit sie darin enden
    const outs = [
      { pin: R.green, sub: TR('Grün'), y: 100, d: 'M354 100 H310 V140 H120 V183' },
      { pin: R.red, sub: TR('Rot'), y: 160, d: 'M354 160 H180 V183' },
      { pin: R.door, sub: TR('Tür'), y: 222, d: 'M354 222 H262' },
    ].map((o) => {
      const w = el('path', { d: o.d, stroke: C_LINE, 'stroke-width': 2, fill: 'none' }, g);
      return { o: o, w: w };
    });
    const ledG = el('circle', { cx: 120, cy: 188, r: 7, fill: '#173322', stroke: '#0a0f18' }, g);
    const ledR = el('circle', { cx: 180, cy: 188, r: 7, fill: '#3a1616', stroke: '#0a0f18' }, g);
    const bolt = el('rect', { x: 240, y: 216, width: 24, height: 12, rx: 2, fill: '#c9d3e3', stroke: '#2b3444' }, g);
    const doorTxt = text(g, 155, 382, '', 13, C_TXT, 700);
    // Leitung zum Pin
    el('path', { d: 'M205 250 H300 V420', stroke: C_LINE, 'stroke-width': 2, fill: 'none' }, g);
    const wire = el('path', { d: 'M300 420 H354', stroke: C_LINE, 'stroke-width': 2 }, g);
    text(g, 212, 244, TR('TX des Lesers'), 10, C_DIM, 600, 'start');
    // Karten
    text(g, 22, 412, TR('Karten'), 11.5, C_DIM, 700, 'start');
    const cards = R.cards.map((c, i) => {
      const cg = el('g', {}, g);
      const r = el('rect', { x: 22 + i * 102, y: 424, width: 94, height: 58, rx: 7, fill: i === 2 ? '#3a2f4d' : '#24405e', stroke: '#c9d3e3', 'stroke-width': 1.4 }, cg);
      text(cg, 69 + i * 102, 446, TR(c.name).split(' ')[0], 11, C_TXT, 700);
      text(cg, 69 + i * 102, 461, TR(c.name).split(' ').slice(1).join(' '), 11, C_TXT, 700);
      text(cg, 69 + i * 102, 476, c.id, 9.5, C_DIM, 600);
      cg.setAttribute('class', 'kp-key');
      cg.addEventListener('click', () => post('sceneParam', { name: 'card', value: i }));
      return r;
    });
    const sendTxt = text(g, 22, 510, '', 12, C_TXT, 700, 'start');
    // Pin-Schilder der Ausgänge
    outs.forEach((x) => {
      x.r = el('rect', { x: 352, y: x.o.y - 22, width: 110, height: 44, rx: 7, fill: '#10151f', stroke: '#c9d3e3', 'stroke-width': 1.5 }, g);
      text(g, 407, x.o.y - 2, x.o.pin, 15, C_TXT, 700);   // seit 0.21.0: Pin und Funktionswort
      text(g, 407, x.o.y + 14, x.o.sub, 12, C_TXT, 600);
    });
    // Pin-Schild
    el('rect', { x: 352, y: 398, width: 110, height: 44, rx: 7, fill: '#10151f', stroke: '#c9d3e3', 'stroke-width': 1.5 }, g);
    text(g, 407, 418, R.rx, 15, C_TXT, 700);
    text(g, 407, 434, 'RX', 12, C_TXT, 600);

    // ================= Busmonitor
    el('rect', { x: 470, y: 30, width: 620, height: 520, rx: 8, fill: '#121927', stroke: '#33405a', 'stroke-dasharray': '6 4' }, g);
    text(g, 482, 48, TR('Busmonitor: Leitung RX ({0}), {1} Baud', R.rx, R.baud), 12, C_DIM, 700, 'start');
    text(g, 482, 74, TR('Rahmen des Lesers'), 11.5, C_DIM, 700, 'start');
    const BX = 482, BW = 37;
    const boxes = [];
    for (let i = 0; i < 16; i++) {
      const bg = el('g', {}, g);
      const r = el('rect', { x: BX + i * BW, y: 84, width: BW - 3, height: 46, rx: 4, fill: '#10151f', stroke: '#3a475c' }, bg);
      const t1 = text(bg, BX + i * BW + 17, 102, '', 11.5, C_TXT, 700);
      const t2 = text(bg, BX + i * BW + 17, 120, '', 10, C_DIM, 600);
      bg.setAttribute('class', 'kp-key');
      bg.addEventListener('click', () => { sel = i; if (lastS) update(null, lastS); });
      boxes.push({ r: r, t1: t1, t2: t2 });
    }
    const frameTxt = text(g, 482, 150, '', 11, C_DIM, 600, 'start');
    // Lupe
    text(g, 482, 182, TR('Lupe'), 11.5, C_DIM, 700, 'start');
    const LX0 = 520, LBW = 52, LY = 210, LH = 50;
    el('path', { d: 'M' + LX0 + ' ' + (LY + LH + 8) + ' h' + (11 * LBW), stroke: '#33405a' }, g);
    text(g, LX0 - 10, LY + 4, '1', 11, C_DIM, 700, 'end');
    text(g, LX0 - 10, LY + LH + 4, '0', 11, C_DIM, 700, 'end');
    const lupe = el('path', { d: '', stroke: C_SIG, 'stroke-width': 2.4, fill: 'none' }, g);
    const bitLbl = [], bitVal = [];
    const names = [TR('Ruhe'), TR('Start'), 'D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', TR('Stopp')];
    for (let k = 0; k < 11; k++) {
      el('path', { d: 'M' + (LX0 + k * LBW) + ' ' + (LY - 10) + ' V' + (LY + LH + 8), stroke: '#2b3444', 'stroke-dasharray': '2 3' }, g);
      bitLbl.push(text(g, LX0 + k * LBW + LBW / 2, LY + LH + 26, names[k], 10.5, k === 1 || k === 10 ? C_HOT : C_DIM, 700));
      bitVal.push(text(g, LX0 + k * LBW + LBW / 2, LY + LH / 2 + 5, '', 14, C_TXT, 800));
    }
    const ex = [320, 344, 368, 392, 416].map((y) => text(g, 482, y, '', 12.5, C_TXT, 600, 'start'));
    const note = xn(text(g, 482, 530, TR('Abgetastet wird in der Mitte jedes Bits. Das niederwertigste Bit (D0) kommt zuerst.'), 11, C_DIM, 400, 'start'));

    // Bedienleiste
    const ui = $('scene-ui');
    ui.textContent = '';
    ui.hidden = false;
    const bar = document.createElement('div'); bar.className = 'xbar';
    const st = vscode.getState() || {};
    let pause = !!st.rfidPause;
    const lab = document.createElement('label');
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.id = 'rfid-pause'; cb.checked = pause;
    lab.appendChild(cb); lab.appendChild(document.createTextNode(TR('Nach jedem Telegramm anhalten')));
    cb.onchange = () => { pause = cb.checked; saveState({ rfidPause: pause }); post('sceneParam', { name: 'pause', value: pause ? 1 : 0 }); };
    bar.appendChild(lab);
    ui.appendChild(bar);

    let sel = -1, lastS = null, lastFrameAt = -1;
    function update(out, s) {
      lastS = s;
      const sc = s && s.scene && s.scene.id === 'rfid' ? s.scene : null;
      const f = sc && sc.frames.length ? sc.frames[sc.frames.length - 1] : null;
      if (f && f.at !== lastFrameAt) { lastFrameAt = f.at; sel = -1; }
      const per = sc ? 10 * sc.bitCycles : 1;
      const sent = f ? Math.max(0, Math.min(f.bytes.length, Math.floor((sc.cycle - f.at) / per))) : 0;
      boxes.forEach((b, i) => {
        const v = f ? f.bytes[i] : null;
        b.t1.textContent = v === null || v === undefined ? '' : hx(v) + 'h';
        b.t2.textContent = v === null || v === undefined ? '' : nameOf(v);
        const done = !!f && i < sent, cur = !!f && i === sent && sc.sending !== null;
        const isSel = !!f && i === (sel >= 0 ? sel : Math.max(0, sent - 1));
        b.r.setAttribute('fill', done ? '#1d3346' : cur ? '#3a2a0c' : '#10151f');
        b.r.setAttribute('stroke', isSel ? C_HOT : done ? C_SIG : '#3a475c');
        b.r.setAttribute('stroke-width', isSel ? 2.4 : 1);
      });
      frameTxt.textContent = !f ? TR('Noch kein Rahmen – Karte anklicken.') : TR('Karte „{0}“: {1} von {2} Bytes gesendet · Text: {3}', TR(R.cards[f.card].name), sent, f.bytes.length, f.bytes.slice(1, 13).map((b) => String.fromCharCode(b)).join(''));
      // Lupe
      const bi = f ? (sel >= 0 ? sel : Math.max(0, sent - 1)) : -1;
      if (f && bi >= 0 && (bi < sent || sc.sending === null)) {
        const b = f.bytes[bi];
        const lv = [true, false];
        for (let k = 0; k < 8; k++) lv.push(((b >> k) & 1) === 1);
        lv.push(true);
        let d = 'M' + LX0 + ' ' + (lv[0] ? LY : LY + LH);
        lv.forEach((v, k) => { d += ' V' + (v ? LY : LY + LH) + ' H' + (LX0 + (k + 1) * LBW); });
        lupe.setAttribute('d', d);
        lv.forEach((v, k) => { bitVal[k].textContent = k === 0 ? '' : (v ? '1' : '0'); bitVal[k].setAttribute('fill', k >= 2 && k <= 9 ? C_HOT : C_DIM); });
        const bits = []; for (let k = 7; k >= 0; k--) bits.push((b >> k) & 1);
        ex[0].textContent = TR('Byte {0} von 16: D0 … D7 = {1} (so kommt es auf der Leitung an)', bi + 1, lv.slice(2, 10).map((v) => (v ? 1 : 0)).join(' '));
        ex[1].textContent = TR('Umgedreht (D7 … D0): {0} {1} = {2}h = {3}', bits.slice(0, 4).join(''), bits.slice(4).join(''), hx(b), b);
        ex[2].textContent = TR('Zeichen: {0}', b >= 32 && b < 127 ? '„' + String.fromCharCode(b) + '“' : TR('{0} (Steuerzeichen)', nameOf(b)));
        ex[2].setAttribute('fill', C_HOT);
        ex[3].textContent = TR('Dauer: 10 Bits · {0} µs = {1} ms je Byte', (1e6 / R.baud).toFixed(0), (10e3 / R.baud).toFixed(2).replace('.', DEC));
        ex[4].textContent = TR('Ganzer Rahmen: 16 Bytes = {0} ms', (160e3 / R.baud).toFixed(1).replace('.', DEC));
      } else {
        lupe.setAttribute('d', 'M' + LX0 + ' ' + LY + ' H' + (LX0 + 11 * LBW));
        bitVal.forEach((t) => (t.textContent = ''));
        ex.forEach((t) => (t.textContent = ''));
        ex[0].textContent = f ? TR('Byte wird gerade gesendet …') : TR('Leitung in Ruhe: HIGH');
      }
      const reading = !!sc && sc.sending !== null;
      waves.forEach((w) => w.setAttribute('opacity', reading ? 1 : 0.25));
      cards.forEach((r, i) => r.setAttribute('stroke', reading && sc.sending === i ? C_HOT : '#c9d3e3'));
      wire.setAttribute('stroke', reading ? C_HOT : C_LINE);
      sendTxt.textContent = !sc ? TR('Keine Firmware: ELF laden und ▶ Start drücken') : reading ? TR('Leser sendet …') : '';
      sendTxt.setAttribute('fill', sc ? C_TXT : C_HOT);
      const green = sc ? sc.green : false, red = sc ? sc.red : false, door = sc ? sc.door : false;
      [green, red, door].forEach((on, i) => { outs[i].w.setAttribute('stroke', on ? C_HOT : C_LINE); outs[i].r.setAttribute('stroke', on ? C_HOT : '#c9d3e3'); });
      ledG.setAttribute('fill', green ? C_GRN : '#173322');
      ledR.setAttribute('fill', red ? '#ff4d4d' : '#3a1616');
      gap.setAttribute('opacity', door ? 1 : 0);
      bolt.setAttribute('x', door ? 262 : 240); bolt.setAttribute('width', door ? 10 : 24);
      doorTxt.textContent = !sc ? '' : door ? TR('Tür entriegelt') : TR('Tür verriegelt');
      doorTxt.setAttribute('fill', door ? C_GRN : C_TXT);
    }
    return { update: update, keep: () => ({ sel: sel, at: lastFrameAt }), restore(k) { sel = k.sel; lastFrameAt = k.at; }, init() { post('scene', { id: 'rfid' }); post('sceneParam', { name: 'pause', value: pause ? 1 : 0 }); } };
  }
`;
