/**
 * Codeschloss mit Matrixtastatur unter „Sketch → Lernsituation“ (seit 0.13.0): links die Tastenmatrix mit den Pin-Schildern
 * der Zeilen (links) und Spalten (unten), jede Taste als Schalter zwischen Zeile und Spalte; abgefragte Spalte
 * (Ausgang LOW) und Stromweg einer gedrückten Taste eingefärbt. Rechts die Schaltschranktür mit LEDs, Tastenfeld und
 * Riegel, daneben die Pin-Schilder der Ausgänge. Tasten lassen sich in beiden Bildern mit der Maus drücken
 * (sceneParam 'k0' … 'k15'); Checkbox „Tasten prellen“ (sceneParam 'bounce').
 * Darstellung NUR aus dem Snapshot (`scene.id === 'keypad'`); keine Animation in Wandzeit. Keine Auswertung.
 * Das Skript darf weder Backticks noch Dollar-Klammer-Ausdrücke enthalten (Template-String in webview.ts).
 */
export const KEYPAD_CSS = String.raw`
  .kp-key { cursor: pointer; }
`;

export const KEYPAD_JS = String.raw`
  // ---------- Codeschloss mit Matrixtastatur ----------
  function drawKeypad(g, part, id) {
    const K = DATA.keypad;
    const C_TXT = '#e8edf5', C_DIM = '#9aa7bd', C_LINE = '#5b6b82', C_HOT = '#f5a524', C_GRN = '#3cff6e';
    text(g, 550, 18, part.label, 18, C_TXT, 600);
    const RY = [100, 170, 240, 310], CX = [300, 390, 480, 570];
    const BOT = 432;

    function tag(cx, y, w, title, sub) {
      const r = el('rect', { x: cx - w / 2, y: y, width: w, height: 44, rx: 7, fill: '#10151f', stroke: '#c9d3e3', 'stroke-width': 1.5 }, g);
      const t = text(g, cx, y + 19, title, 15, C_TXT, 700);
      text(g, cx, y + 35, sub, 10.5, C_DIM);
      return { r: r, t: t };
    }
    function hot(tg, on, dim) {
      tg.r.setAttribute('stroke', on ? C_HOT : dim ? '#3a475c' : '#c9d3e3');
      tg.r.setAttribute('stroke-width', on ? 2.4 : 1.5);
      tg.t.setAttribute('fill', dim && !on ? C_DIM : C_TXT);
    }
    function press(k, on) { post('sceneParam', { name: 'k' + k, value: on ? 1 : 0 }); }
    function clickable(node, k) {
      node.setAttribute('class', 'kp-key');
      node.addEventListener('pointerdown', (e) => { e.preventDefault(); try { node.setPointerCapture(e.pointerId); } catch (x) {} press(k, true); });
      const up = () => press(k, false);
      node.addEventListener('pointerup', up);
      node.addEventListener('pointercancel', up);
    }

    // ================= Matrix
    el('rect', { x: 150, y: 30, width: 500, height: 392, rx: 8, fill: '#121927', stroke: '#33405a', 'stroke-dasharray': '6 4' }, g);
    text(g, 162, 48, 'Tastenmatrix 4×4 (Folientastatur, ohne Dioden)', 12.5, C_DIM, 700, 'start');
    text(g, 162, 64, 'Zeilen: Eingang mit Pull-up · Spalten: nacheinander Ausgang LOW, sonst Eingang', 10.5, C_DIM, 400, 'start');
    const rowLine = [], rowHot = [], rowLv = [], rowTag = [];
    RY.forEach((y, r) => {
      rowTag.push(tag(70, y - 22, 120, K.rows[r], K.rowsArduino[r] + ' · R' + (r + 1)));
      rowLine.push(el('path', { d: 'M130 ' + y + ' H620', stroke: C_LINE, 'stroke-width': 2 }, g));
      rowHot.push(el('path', { d: '', stroke: C_HOT, 'stroke-width': 3.5 }, g));
      rowLv.push(text(g, 138, y - 7, '', 11.5, C_TXT, 700, 'start'));
    });
    const colHot = [], colLv = [], colLv2 = [], colTag = [];
    CX.forEach((x, c) => {
      el('path', { d: 'M' + x + ' 82 V' + BOT, stroke: C_LINE, 'stroke-width': 2 }, g);
      colHot.push(el('path', { d: '', stroke: C_HOT, 'stroke-width': 3.5 }, g));
      colTag.push(tag(x, BOT, 84, K.cols[c], K.colsArduino[c] + ' · C' + (c + 1)));
      colLv.push(text(g, x + 6, 396, '', 11, C_DIM, 700, 'start'));
      colLv2.push(text(g, x + 6, 410, '', 10, C_DIM, 400, 'start'));
    });
    const keys = [];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      const k = r * 4 + c, x1 = CX[c] - 30, y1 = RY[r], x2 = CX[c], y2 = RY[r] + 26;
      const kg = el('g', {}, g);
      el('circle', { cx: x1, cy: y1, r: 3.2, fill: '#9aa7bb' }, kg);
      el('circle', { cx: x2, cy: y2, r: 3.2, fill: '#9aa7bb' }, kg);
      const open = el('path', { d: 'M' + x1 + ' ' + y1 + ' L' + (x2 - 12) + ' ' + (y2 - 4), stroke: '#9aa7bb', 'stroke-width': 2 }, kg);
      const closed = el('path', { d: 'M' + x1 + ' ' + y1 + ' L' + x2 + ' ' + y2, stroke: C_HOT, 'stroke-width': 3.5, opacity: 0 }, kg);
      const box = el('rect', { x: x1 - 24, y: y1 + 8, width: 22, height: 22, rx: 4, fill: '#10151f', stroke: '#9aa7bb' }, kg);
      const lb = text(kg, x1 - 13, y1 + 24, K.keys[k], 13, C_TXT, 700);
      clickable(kg, k);
      keys.push({ open: open, closed: closed, box: box, lb: lb, x: x2, y: y2, xr: x1 });
    }
    const info1 = text(g, 162, 360, '', 12.5, C_TXT, 700, 'start');
    const info2 = text(g, 162, 377, '', 11, C_DIM, 400, 'start');

    // ================= Schaltschrank
    el('rect', { x: 665, y: 30, width: 310, height: 446, rx: 8, fill: '#121927', stroke: '#33405a' }, g);
    text(g, 677, 48, 'Schaltschrank (Vorderansicht)', 12.5, C_DIM, 700, 'start');
    el('rect', { x: 690, y: 62, width: 250, height: 370, rx: 6, fill: '#4a5568', stroke: '#2b3444', 'stroke-width': 3 }, g);
    const gap = el('rect', { x: 920, y: 72, width: 10, height: 350, fill: '#0b0f16', opacity: 0 }, g);
    el('rect', { x: 700, y: 72, width: 222, height: 350, rx: 4, fill: '#5b6678', stroke: '#3a4558', 'stroke-width': 2 }, g);
    [100, 380].forEach((y) => el('rect', { x: 694, y: y, width: 8, height: 26, rx: 2, fill: '#2b3444' }, g));
    el('polygon', { points: '840,84 868,132 812,132', fill: '#f2c230', stroke: '#1a1a1a', 'stroke-width': 2 }, g);
    el('polyline', { points: '843,96 833,113 845,113 836,128', fill: 'none', stroke: '#1a1a1a', 'stroke-width': 3 }, g);
    text(g, 840, 150, 'Zutritt nur für', 10.5, C_TXT);
    text(g, 840, 163, 'Elektrofachkräfte', 10.5, C_TXT);
    const bolt = el('rect', { x: 912, y: 246, width: 24, height: 12, rx: 2, fill: '#c9d3e3', stroke: '#2b3444' }, g);
    const KX = 745, KY = 214;
    el('rect', { x: KX - 12, y: KY - 34, width: 134, height: 178, rx: 8, fill: '#10151f', stroke: '#2b3444', 'stroke-width': 2 }, g);
    const ledG = el('circle', { cx: KX + 22, cy: KY - 17, r: 8, fill: '#173322', stroke: '#0a0f18' }, g);
    const ledGg = el('circle', { cx: KX + 22, cy: KY - 17, r: 15, fill: C_GRN, opacity: 0 }, g);
    const ledR = el('circle', { cx: KX + 88, cy: KY - 17, r: 8, fill: '#3a1616', stroke: '#0a0f18' }, g);
    const ledRg = el('circle', { cx: KX + 88, cy: KY - 17, r: 15, fill: '#ff4d4d', opacity: 0 }, g);
    const pad = [];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      const k = r * 4 + c;
      const bg = el('g', {}, g);
      const b = el('rect', { x: KX + c * 28, y: KY + r * 34, width: 24, height: 28, rx: 4, fill: '#e6e9ef', stroke: '#0a0f18' }, bg);
      text(bg, KX + c * 28 + 12, KY + r * 34 + 19, K.keys[k], 13, '#10151f', 700);
      clickable(bg, k);
      pad.push(b);
    }
    const doorTxt = text(g, 815, 454, '', 13.5, C_TXT, 700);
    // Ausgänge rechts
    const outs = [
      { pin: K.green, sub: K.greenArduino + ' · LED grün', y: 96, path: 'M989 96 H' + (KX + 22) + ' V' + (KY - 25) },
      { pin: K.red, sub: K.redArduino + ' · LED rot', y: 182, path: 'M989 182 H1000 M989 182 H' + (KX + 96) + ' V' + (KY - 17) },
      { pin: K.door, sub: K.doorArduino + ' · Türöffner', y: 300, path: 'M989 300 H960 V252 H936' },
    ].map((o) => {
      const w = el('path', { d: o.path, stroke: C_LINE, 'stroke-width': 2, fill: 'none' }, g);
      const t = tag(1045, o.y - 22, 110, o.pin, o.sub);
      const lv = text(g, 1098, o.y - 28, '', 11, C_TXT, 700, 'end');
      return { w: w, t: t, lv: lv };
    });

    // Bedienleiste
    const ui = $('scene-ui');
    ui.textContent = '';
    ui.hidden = false;
    const bar = document.createElement('div'); bar.className = 'xbar';
    const st = vscode.getState() || {};
    let bounce = !!st.keypadBounce;
    const lab = document.createElement('label');
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.id = 'kp-bounce'; cb.checked = bounce;
    lab.appendChild(cb); lab.appendChild(document.createTextNode('Tasten prellen (' + K.bounceMs + ' ms)'));
    cb.onchange = () => { bounce = cb.checked; saveState({ keypadBounce: bounce }); post('sceneParam', { name: 'bounce', value: bounce ? 1 : 0 }); };
    const hint = document.createElement('span'); hint.className = 'xhint';
    hint.textContent = 'Tasten mit der Maus drücken – gedrückt halten = Taste gedrückt';
    bar.appendChild(lab); bar.appendChild(hint);
    ui.appendChild(bar);

    const drvTxt = (d) => (d === 'low' ? 'Ausgang LOW' : d === 'high' ? 'Ausgang HIGH' : 'Eingang');
    function update(out, s) {
      const sc = s && s.scene && s.scene.id === 'keypad' ? s.scene : null;
      const contact = sc ? sc.contact : [], held = sc ? sc.held : [];
      const rowL = sc ? sc.rowLevel : [true, true, true, true], colL = sc ? sc.colLevel : [true, true, true, true];
      const colD = sc ? sc.colDrive : [null, null, null, null], rowD = sc ? sc.rowDrive : [null, null, null, null];
      // Strom fließt durch eine Taste, wenn sie geschlossen ist und Zeile und Spalte beide LOW sind
      const lit = keys.map((_, k) => !!contact[k] && !rowL[Math.floor(k / 4)] && !colL[k % 4]);
      keys.forEach((kk, k) => {
        const on = !!contact[k];
        kk.open.setAttribute('opacity', on ? 0 : 1);
        kk.closed.setAttribute('opacity', on ? 1 : 0);
        kk.closed.setAttribute('stroke', lit[k] ? C_HOT : '#c9d3e3');
        kk.box.setAttribute('fill', held[k] ? '#3a2a0c' : '#10151f');
        kk.box.setAttribute('stroke', lit[k] || held[k] ? C_HOT : '#9aa7bb');
        kk.lb.setAttribute('fill', lit[k] || held[k] ? C_HOT : C_TXT);
        pad[k].setAttribute('fill', held[k] ? C_HOT : '#e6e9ef');
      });
      RY.forEach((y, r) => {
        let xmax = -1;
        for (let c = 0; c < 4; c++) if (lit[r * 4 + c]) xmax = Math.max(xmax, keys[r * 4 + c].xr);
        rowHot[r].setAttribute('d', xmax > 0 ? 'M130 ' + y + ' H' + xmax : '');
        const low = sc && !rowL[r];
        rowLv[r].textContent = sc ? 'R' + (r + 1) + ' = ' + (rowL[r] ? 1 : 0) + (rowD[r] ? ' (' + drvTxt(rowD[r]) + ')' : '') : '';
        rowLv[r].setAttribute('fill', low ? C_HOT : C_TXT);
        hot(rowTag[r], !!low, false);
      });
      CX.forEach((x, c) => {
        let ymin = 9999;
        for (let r = 0; r < 4; r++) if (lit[r * 4 + c]) ymin = Math.min(ymin, keys[r * 4 + c].y);
        colHot[c].setAttribute('d', ymin < 9999 ? 'M' + x + ' ' + ymin + ' V' + BOT : '');
        const act = colD[c] === 'low';
        colLv[c].textContent = sc ? 'C' + (c + 1) + ' = ' + (colL[c] ? 1 : 0) : '';
        colLv2[c].textContent = sc ? drvTxt(colD[c]) : '';
        colLv[c].setAttribute('fill', act ? C_HOT : C_DIM);
        colLv2[c].setAttribute('fill', act ? C_HOT : C_DIM);
        hot(colTag[c], act, !act);
      });
      const act = colD.map((d, c) => (d === 'low' ? c : -1)).filter((c) => c >= 0);
      const litKeys = lit.map((v, k) => (v ? K.keys[k] : null)).filter((x) => x);
      if (!sc) {
        info1.textContent = 'Keine Firmware: ELF laden und ▶ Start drücken'; info1.setAttribute('fill', C_HOT); info2.textContent = '';
      } else if (act.length === 0) {
        info1.textContent = 'Gerade keine Spalte auf LOW'; info1.setAttribute('fill', C_TXT);
        info2.textContent = held.some((h) => h) ? 'Taste gedrückt – erkannt wird sie erst, wenn ihre Spalte abgefragt wird' : 'alle Zeilen lesen 1 (Pull-up)';
      } else {
        info1.textContent = 'Abfrage Spalte ' + act.map((c) => 'C' + (c + 1)).join(', ') + (litKeys.length ? ': Taste ' + litKeys.join(', ') + ' gedrückt' : ': keine Taste gedrückt');
        info1.setAttribute('fill', litKeys.length ? C_HOT : C_TXT);
        const lowRows = rowL.map((v, r) => (v ? -1 : r)).filter((r) => r >= 0);
        info2.textContent = lowRows.length ? 'Zeile ' + lowRows.map((r) => 'R' + (r + 1)).join(', ') + ' liest 0, die anderen lesen 1' : 'alle Zeilen lesen 1 (Pull-up)';
      }
      const green = sc ? sc.green : false, red = sc ? sc.red : false, door = sc ? sc.door : false;
      ledG.setAttribute('fill', green ? C_GRN : '#173322'); ledGg.setAttribute('opacity', green ? 0.25 : 0);
      ledR.setAttribute('fill', red ? '#ff4d4d' : '#3a1616'); ledRg.setAttribute('opacity', red ? 0.25 : 0);
      gap.setAttribute('opacity', door ? 1 : 0);
      bolt.setAttribute('x', door ? 936 : 912); bolt.setAttribute('width', door ? 12 : 24);
      doorTxt.textContent = !sc ? '' : door ? 'Tür entriegelt · Türöffner an' : 'Tür verriegelt · Türöffner aus';
      doorTxt.setAttribute('fill', door ? C_GRN : C_TXT);
      [green, red, door].forEach((v, i) => {
        outs[i].w.setAttribute('stroke', v ? C_HOT : C_LINE);
        outs[i].w.setAttribute('stroke-width', v ? 3 : 2);
        hot(outs[i].t, v, false);
        outs[i].lv.textContent = sc ? '= ' + (v ? 1 : 0) : '';
        outs[i].lv.setAttribute('fill', v ? C_HOT : C_TXT);
      });
    }
    return { update: update, init() { post('scene', { id: 'keypad' }); post('sceneParam', { name: 'bounce', value: bounce ? 1 : 0 }); } };
  }
`;
