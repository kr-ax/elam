/**
 * ADC-Szenen unter „Sketch → Lernsituation“ (seit 0.10.0): Wassertank mit Füllstandssensor und Dämmerungsschalter,
 * dazu die gemeinsame „ADC-Lupe“ (Veranschaulichung der letzten Wandlung mit den Begriffen der Formelsammlung:
 * U_e, U_VCC, n, 2^n Stufen, U_LSB, Rohwandelwert x dezimal und als Bitmuster). Keine Eingabefelder, kein Rechner.
 * Darstellung NUR aus dem Snapshot (`scene.id === 'tank' | 'dusk'`, `adc.last`); keine Animation in Wandzeit.
 * Das Skript darf weder Backticks noch Dollar-Klammer-Ausdrücke enthalten (Template-String in webview.ts).
 */

export const ADC_CSS = String.raw`
  .xbar input[type=range] { width: 220px; }
  .xbar .val { min-width: 4.5em; font-variant-numeric: tabular-nums; }
`;

export const ADC_JS = String.raw`
  // ---------- ADC-Lupe (gemeinsam für Wassertank und Dämmerung) ----------
  const adf = (x, d) => x.toFixed(d).replace('.', ',').replace(/^-(0(,0*)?)$/, '$1');
  function drawAdcLupe(g, X, Y, sensor) {
    const W = 450, H = 400;
    el('rect', { x: X, y: Y, width: W, height: H, rx: 10, fill: '#121927', stroke: '#5fd4e0', 'stroke-width': 1.5 }, g);
    text(g, X + 14, Y + 24, 'ADC-Lupe: letzte Wandlung', 15, '#8fe6ef', 700, 'start');
    text(g, X + 14, Y + 42, sensor.signal + ' · ' + sensor.pinNote.replace('Arduino ', '') + ' · ' + sensor.channel, 11.5, '#9aa7bd', 600, 'start');
    // Skala 0 … U_VCC mit Zeiger U_e
    const SX = X + 24, SW = W - 48, SY = Y + 78;
    el('rect', { x: SX, y: SY, width: SW, height: 10, rx: 4, fill: '#10151f', stroke: '#4a566c' }, g);
    for (let i = 0; i <= 10; i++) el('path', { d: 'M' + (SX + SW * i / 10) + ' ' + (SY + 10) + ' v' + (i % 5 ? 4 : 8), stroke: '#6c7890', 'stroke-width': 1 }, g);
    text(g, SX, SY + 30, '0 V', 11, '#9aa7bd', 600, 'start');
    text(g, SX + SW / 2, SY + 30, '1,65 V', 11, '#9aa7bd', 600);
    text(g, SX + SW, SY + 30, 'U_VCC = 3,3 V', 11, '#9aa7bd', 600, 'end');
    const fill = el('rect', { x: SX, y: SY, width: 0, height: 10, rx: 4, fill: '#5fd4e0', opacity: 0.55 }, g);
    const ptr = el('path', { d: '', fill: '#ffcf5a' }, g);
    const ueTxt = text(g, SX, SY - 10, '', 13, '#ffcf5a', 700);
    // Treppe der benachbarten Stufen (vergrößert): x−2 … x+2, Stufenbreite U_LSB
    const TX = X + 46, TY = Y + 128, TW = 184, TH = 120;
    el('rect', { x: TX - 10, y: TY - 8, width: TW + 20, height: TH + 34, rx: 6, fill: '#0b1018', stroke: '#33405a' }, g);
    const stair = el('path', { d: '', stroke: '#5fd4e0', 'stroke-width': 2, fill: 'none' }, g);
    const dot = el('circle', { cx: 0, cy: 0, r: 4.5, fill: '#ffcf5a', stroke: '#10151f', 'stroke-width': 1 }, g);
    const vline = el('path', { d: '', stroke: '#ffcf5a', 'stroke-width': 1, 'stroke-dasharray': '3 3' }, g);
    const yl = [0, 1, 2, 3, 4].map((i) => text(g, TX - 14, 0, '', 10, '#9aa7bd', 600, 'end'));
    const stairCap = text(g, TX + TW / 2, TY + TH + 20, '', 10.5, '#9aa7bd', 600);
    // Zahlen rechts neben der Treppe
    const RX = X + 252;
    const nTxt = text(g, RX, TY + 6, '', 12.5, '#e8edf5', 600, 'start');
    const stTxt = text(g, RX, TY + 26, '', 12.5, '#e8edf5', 600, 'start');
    const lsbTxt = text(g, RX, TY + 46, '', 12.5, '#e8edf5', 600, 'start');
    const lsb2Txt = text(g, RX, TY + 64, '', 11.5, '#9aa7bd', 600, 'start');
    const xTxt = text(g, RX, TY + 96, '', 20, '#ffcf5a', 800, 'start');
    const tTxt = text(g, RX, TY + 116, '', 10.5, '#9aa7bd', 400, 'start');
    // Formel mit eingesetzten Zahlen
    const fTxt = text(g, X + 14, Y + 304, 'x = U_e / U_VCC · (2^n − 1)', 12.5, '#c9ced8', 600, 'start');
    const f2Txt = text(g, X + 14, Y + 324, '', 12.5, '#e8edf5', 700, 'start');
    // Bitmuster (n Kästchen, höchstes Bit links)
    const BX = X + 14, BY = Y + 340, BW = 34, BH = 22;
    const boxes = [], bits = [];
    for (let i = 0; i < 12; i++) {
      boxes.push(el('rect', { x: BX + i * BW, y: BY, width: BW - 3, height: BH, rx: 3, fill: '#10151f', stroke: '#4a566c' }, g));
      bits.push(text(g, BX + i * BW + (BW - 3) / 2, BY + 16, '', 13, '#e8edf5', 700));
    }
    const bitCap = text(g, X + 14, BY + BH + 15, '', 10.5, '#9aa7bd', 400, 'start');
    const readTxt = text(g, X + W - 14, Y + 24, '', 12, '#e8edf5', 700, 'end');

    function update(s) {
      const a = s && s.adc ? s.adc : null;
      const c = a && a.last ? a.last : null;
      if (!c) {
        ueTxt.textContent = ''; fill.setAttribute('width', 0); ptr.setAttribute('d', '');
        stair.setAttribute('d', ''); dot.setAttribute('r', 0); vline.setAttribute('d', '');
        yl.forEach((t) => { t.textContent = ''; });
        nTxt.textContent = 'noch keine Wandlung';
        stTxt.textContent = ''; lsbTxt.textContent = ''; lsb2Txt.textContent = ''; xTxt.textContent = ''; tTxt.textContent = '';
        stairCap.textContent = ''; f2Txt.textContent = analogHint(s); bitCap.textContent = ''; readTxt.textContent = '';
        boxes.forEach((b) => b.setAttribute('opacity', 0)); bits.forEach((b) => { b.textContent = ''; });
        return;
      }
      const n = c.bits, steps = Math.pow(2, n), max = steps - 1, vref = c.vref;
      const ue = c.voltage, x = c.code;
      const px = SX + SW * Math.max(0, Math.min(1, ue / vref));
      fill.setAttribute('width', (px - SX).toFixed(1));
      ptr.setAttribute('d', 'M' + px.toFixed(1) + ' ' + (SY - 1) + ' l-6 -8 h12 Z');
      ueTxt.setAttribute('x', Math.max(SX + 50, Math.min(SX + SW - 50, px)).toFixed(1));
      ueTxt.textContent = 'U_e = ' + adf(ue, 3) + ' V';
      // Treppe: Spannungsfenster ±2,5 Stufen um die Mitte der Stufe x (Kennlinie der Formelsammlung bzw. ideal)
      const lsb = vref / steps;
      const ideal = c.characteristic === 'ideal';
      const center = ideal ? (x + 0.5) * lsb : x * vref / max;          // Mitte der Stufe x
      const stepW = ideal ? lsb : vref / max;                          // Breite einer Stufe auf der U-Achse
      const u0 = center - 2.5 * stepW, uW = 5 * stepW;
      const ux = (u) => TX + TW * (u - u0) / uW;
      const cy = (k) => TY + TH - TH * (k - (x - 2) + 0.5) / 5;
      let d = '';
      for (let k = x - 2; k <= x + 2; k++) {
        if (k < 0 || k > max) continue;
        const a0 = Math.max(u0, center + (k - x - 0.5) * stepW), a1 = Math.min(u0 + uW, center + (k - x + 0.5) * stepW);
        d += (d ? ' L' : 'M') + ux(a0).toFixed(1) + ' ' + cy(k).toFixed(1) + ' H' + ux(a1).toFixed(1);
      }
      stair.setAttribute('d', d);
      const dx = ux(Math.max(u0, Math.min(u0 + uW, ue)));
      dot.setAttribute('cx', dx.toFixed(1)); dot.setAttribute('cy', cy(x).toFixed(1)); dot.setAttribute('r', 4.5);
      vline.setAttribute('d', 'M' + dx.toFixed(1) + ' ' + (TY + TH + 4) + ' V' + cy(x).toFixed(1));
      yl.forEach((t, i) => {
        const k = x - 2 + i;
        t.setAttribute('y', (cy(k) + 3.5).toFixed(1));
        t.textContent = k >= 0 && k <= max ? String(k) : '';
      });
      stairCap.textContent = 'Stufen um x, Breite U_LSB = ' + adf(lsb * 1000, 3) + ' mV';
      nTxt.textContent = 'n = ' + n + ' Bit';
      stTxt.textContent = '2^n = ' + steps + ' Stufen: 0 … ' + max;
      lsbTxt.textContent = 'U_LSB = U_VCC / 2^n';
      lsb2Txt.textContent = '= 3,3 V / ' + steps + ' = ' + adf(lsb * 1000, 3) + ' mV';
      xTxt.textContent = 'x = ' + x;
      tTxt.textContent = 'abgetastet bei t = ' + adf(c.sampleCycle / (s.simSeconds > 0 ? s.cycles / s.simSeconds : 48000000), 4) + ' s';
      const raw = ue / vref * max;
      f2Txt.textContent = '= ' + adf(ue, 3) + ' V / ' + adf(vref, 1) + ' V · ' + max + ' = ' + adf(raw, 1) + ' → x = ' + x;
      for (let i = 0; i < 12; i++) {
        const on = i < n;
        boxes[i].setAttribute('opacity', on ? 1 : 0);
        const bit = on ? (x >> (n - 1 - i)) & 1 : 0;
        bits[i].textContent = on ? String(bit) : '';
        boxes[i].setAttribute('fill', on && bit ? '#1f4a52' : '#10151f');
      }
      bitCap.textContent = 'Rohwandelwert x als Bitmuster (' + n + ' Bit, höchstes Bit links)';
      // analogRead liefert evtl. eine andere Auflösung (STM32duino schiebt das Ergebnis)
      if (a.readBits !== null && a.readBits !== n) {
        const y = a.readBits > n ? x << (a.readBits - n) : x >> (n - a.readBits);
        readTxt.textContent = 'analogRead() liefert ' + y + ' (' + a.readBits + ' Bit)';
      } else if (a.readBits !== null) {
        readTxt.textContent = 'analogRead() liefert ' + x;
      } else readTxt.textContent = '';
    }
    function analogHint(s) {
      return s && s.state !== 'empty' ? 'Die Firmware hat noch nicht gewandelt (analogRead).' : 'Keine Firmware: ELF laden und ▶ Start drücken';
    }
    return { update: update };
  }

  function sliderRow(bar, id, label, value, onInput) {
    const lab = document.createElement('label');
    lab.textContent = label;
    const r = document.createElement('input');
    r.type = 'range'; r.min = '0'; r.max = '100'; r.step = '1'; r.value = String(value); r.id = id;
    const v = document.createElement('span'); v.className = 'val'; v.textContent = value + ' %';
    r.oninput = () => { v.textContent = r.value + ' %'; onInput(Number(r.value)); };
    lab.appendChild(r); lab.appendChild(v);
    bar.appendChild(lab);
    return { input: r, val: v };
  }

  // ---------- Wassertank mit Füllstandssensor ----------
  function drawTank(g, part, id) {
    text(g, 310, 18, part.label, 18, '#e8edf5', 600);
    const status = text(g, 20, 40, '', 13, '#ffcf5a', 700, 'start');
    const TX = 200, TW = 190, TTOP = 116, TH = 240, TB = TTOP + TH;    // Tank: 2,4 px je %
    // Wasser (hinter den Wänden), Überlauf-Schwall
    const water = el('rect', { x: TX, y: TB, width: TW, height: 0, fill: '#2f7fd6', opacity: 0.85 }, g);
    const surf = el('path', { d: '', stroke: '#9fd0ff', 'stroke-width': 2 }, g);
    const spill = el('path', { d: 'M' + (TX + TW) + ' ' + TTOP + ' q14 4 16 30 v' + (TH - 40), stroke: '#2f7fd6', 'stroke-width': 6, fill: 'none', 'stroke-linecap': 'round', opacity: 0 }, g);
    // Tankwände
    el('path', { d: 'M' + TX + ' ' + (TTOP - 10) + ' V' + TB + ' H' + (TX + TW) + ' V' + (TTOP - 10), stroke: '#c9ced8', 'stroke-width': 4, fill: 'none' }, g);
    // %-Skala links
    for (let p = 0; p <= 100; p += 25) {
      const y = TB - TH * p / 100;
      el('path', { d: 'M' + (TX - 12) + ' ' + y + ' H' + TX, stroke: '#9aa7bd', 'stroke-width': 1.5 }, g);
      text(g, TX - 16, y + 4, p + ' %', 11, '#9aa7bd', 600, 'end');
    }
    for (let p = 5; p < 100; p += 5) if (p % 25) el('path', { d: 'M' + (TX - 6) + ' ' + (TB - TH * p / 100) + ' H' + TX, stroke: '#6c7890', 'stroke-width': 1 }, g);
    const lvlTxt = text(g, TX + TW / 2 - 14, TB + 26, '', 15, '#e8edf5', 700);
    // Sensorstab im Tank
    const RX = TX + TW - 26;
    el('rect', { x: RX - 4, y: TTOP - 26, width: 8, height: TH + 22, rx: 3, fill: '#8a93a6', stroke: '#10151f', 'stroke-width': 1 }, g);
    el('rect', { x: RX - 12, y: TTOP - 40, width: 24, height: 16, rx: 3, fill: '#5fd4e0', stroke: '#10151f', 'stroke-width': 1 }, g);
    pinTag(g, RX + 108, 112, part.sensor.signal, part.sensor.pinNote.replace('Arduino ', '') + ' · Sensor', '#5fd4e0');
    el('path', { d: 'M' + (RX + 12) + ' ' + (TTOP - 32) + ' H' + (RX + 108) + ' V112', stroke: '#5fd4e0', 'stroke-width': 1.4, 'stroke-dasharray': '4 3', fill: 'none' }, g);
    const ueTxt = text(g, RX + 108, 178, '', 13, '#5fd4e0', 700);
    // Pumpe links unten mit Steigrohr in den Tank
    const PX = 92, PY = 320;
    el('path', { d: 'M' + PX + ' ' + (PY - 22) + ' V' + (TTOP - 30) + ' H' + (TX + 40) + ' V' + (TTOP - 14), stroke: '#8a93a6', 'stroke-width': 8, fill: 'none', 'stroke-linejoin': 'round' }, g);
    const stream = el('path', { d: 'M' + (TX + 40) + ' ' + (TTOP - 12) + ' V' + TB, stroke: '#2f7fd6', 'stroke-width': 5, opacity: 0 }, g);
    const pumpBody = el('circle', { cx: PX, cy: PY, r: 24, fill: '#203047', stroke: '#4aa3ff', 'stroke-width': 2.5 }, g);
    const rotor = el('path', { d: '', stroke: '#e8edf5', 'stroke-width': 3 }, g);
    text(g, PX + 32, PY + 4, 'Pumpe', 11.5, '#9aa7bd', 600, 'start');
    // Leitung Pumpe → Pin-Schild (vor dem Schild gezeichnet, endet darin)
    el('path', { d: 'M' + PX + ' ' + (PY + 25) + ' V382', stroke: '#4aa3ff', 'stroke-width': 1.4, 'stroke-dasharray': '4 3', fill: 'none' }, g);
    pinTag(g, PX, 380, part.pump.signal, part.pump.pinNote.replace('Arduino ', '') + ' · Pumpe', '#4aa3ff');
    // Abfluss unten rechts mit Schieber
    const AY = TB - 14;
    el('path', { d: 'M' + (TX + TW) + ' ' + AY + ' H' + (TX + TW + 150) + ' V' + (AY + 40), stroke: '#8a93a6', 'stroke-width': 8, fill: 'none', 'stroke-linejoin': 'round' }, g);
    const VX = TX + TW + 70;
    el('path', { d: 'M' + (VX - 12) + ' ' + (AY - 12) + ' L' + (VX + 12) + ' ' + (AY + 12) + ' V' + (AY - 12) + ' L' + (VX - 12) + ' ' + (AY + 12) + ' Z', fill: '#2b3242', stroke: '#c9ced8', 'stroke-width': 1.5 }, g);
    const gate = el('rect', { x: VX - 3, y: AY - 26, width: 6, height: 14, fill: '#ffcf5a' }, g);
    const drop = el('path', { d: 'M' + (TX + TW + 150) + ' ' + (AY + 44) + ' V' + (AY + 74), stroke: '#2f7fd6', 'stroke-width': 4, opacity: 0 }, g);
    const drTxt = text(g, VX, AY + 36, '', 11.5, '#c9ced8', 600);
    const flowTxt = text(g, 20, 58, '', 12, '#9aa7bd', 400, 'start');
    const lupe = drawAdcLupe(g, 630, 30, part.sensor);

    // Bedienleiste: Schieber für den Abfluss
    const ui = $('scene-ui');
    ui.textContent = '';
    ui.hidden = false;
    const bar = document.createElement('div'); bar.className = 'xbar';
    const st0 = (vscode.getState() || {}).tankDrain;
    let drain = typeof st0 === 'number' ? st0 : DATA.tank.startDrain;
    const sl = sliderRow(bar, 'tank-drain', 'Abfluss (Schieber offen):', drain, (v) => { drain = v; saveState({ tankDrain: v }); post('sceneParam', { name: 'drain', value: v }); });
    void sl;
    ui.appendChild(bar);

    function update(out, s) {
      const sc = s && s.scene && s.scene.id === 'tank' ? s.scene : null;
      const lvl = sc ? sc.level : DATA.tank.startLevel;
      const h = TH * lvl / 100;
      water.setAttribute('y', (TB - h).toFixed(1)); water.setAttribute('height', h.toFixed(1));
      surf.setAttribute('d', lvl > 0 ? 'M' + (TX + 2) + ' ' + (TB - h).toFixed(1) + ' H' + (TX + TW - 2) : '');
      lvlTxt.textContent = 'Füllstand ' + adf(lvl, 1) + ' %';
      const pump = sc ? sc.pump : !!out[part.pump.signal];
      stream.setAttribute('opacity', pump ? 0.8 : 0);
      pumpBody.setAttribute('fill', pump ? '#2f64c4' : '#203047');
      const ang = sc && pump ? (sc.t * 12) % (2 * Math.PI) : 0;
      rotor.setAttribute('d', 'M' + (PX - 16 * Math.cos(ang)).toFixed(1) + ' ' + (PY - 16 * Math.sin(ang)).toFixed(1) + ' L' + (PX + 16 * Math.cos(ang)).toFixed(1) + ' ' + (PY + 16 * Math.sin(ang)).toFixed(1));
      spill.setAttribute('opacity', sc && sc.overflow ? 0.85 : 0);
      const dr = sc ? sc.drain : drain;
      gate.setAttribute('y', (AY - 26 + 14 * (1 - dr / 100) - 0).toFixed(1));
      gate.setAttribute('height', (14 * (1 - dr / 100) + 4).toFixed(1));
      drop.setAttribute('opacity', sc && sc.outflow > 0 ? 0.8 : 0);
      drTxt.textContent = 'Abfluss ' + dr + ' % offen';
      ueTxt.textContent = 'U_e = ' + adf(sc ? sc.voltage : lvl / 100 * 3.3, 2) + ' V';
      if (!sc) { status.textContent = 'Kein Tank: ELF laden und ▶ Start drücken'; status.setAttribute('fill', '#ffcf5a'); flowTxt.textContent = ''; }
      else {
        status.setAttribute('fill', sc.overflow ? '#ff5a5f' : sc.empty ? '#ff8a5a' : '#9aa7bd');
        status.textContent = sc.overflow ? '⚠ Überlauf: Tank voll, Pumpe läuft' : sc.empty ? (pump ? 'Tank leer – Pumpe füllt' : 'Tank leer') : 'Pumpe ' + (pump ? 'an' : 'aus');
        flowTxt.textContent = 'Zulauf ' + adf(sc.inflow, 1) + ' %/s · Abfluss ' + adf(sc.outflow, 1) + ' %/s';
      }
      lupe.update(s);
    }
    return { update: update, init() { post('scene', { id: 'tank' }); post('sceneParam', { name: 'drain', value: drain }); } };
  }

  // ---------- Dämmerungsschalter ----------
  function mixColor(a, b, t) {
    const pa = [1, 3, 5].map((i) => parseInt(a.substr(i, 2), 16)), pb = [1, 3, 5].map((i) => parseInt(b.substr(i, 2), 16));
    return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join('');
  }
  function drawDusk(g, part, id) {
    text(g, 310, 18, part.label, 18, '#e8edf5', 600);
    const status = text(g, 20, 44, '', 13, '#9aa7bd', 700, 'start');
    const SX = 20, SY = 56, SW = 590, SH = 250;
    const sky = el('rect', { x: SX, y: SY, width: SW, height: SH, rx: 8, fill: '#0b1530' }, g);
    const stars = el('g', {}, g);
    [[60, 80], [140, 120], [230, 70], [320, 110], [420, 84], [520, 130], [570, 72], [90, 160], [480, 170]].forEach((p) => el('circle', { cx: p[0], cy: p[1], r: 1.6, fill: '#e8edf5' }, stars));
    const sun = el('circle', { cx: 120, cy: 250, r: 24, fill: '#ffd23f' }, g);
    const moon = el('g', {}, g);
    el('circle', { cx: 520, cy: 100, r: 18, fill: '#e8edf5' }, moon);
    el('circle', { cx: 528, cy: 94, r: 16, fill: '#0b1530' }, moon);
    // Straße und Boden
    el('rect', { x: SX, y: SY + SH - 40, width: SW, height: 40, fill: '#2b3242' }, g);
    el('path', { d: 'M' + (SX + 10) + ' ' + (SY + SH - 20) + ' H' + (SX + SW - 10), stroke: '#c9ced8', 'stroke-width': 2, 'stroke-dasharray': '18 14' }, g);
    // Laterne
    const LX = 430, LTOP = 120;
    const glow = el('path', { d: 'M' + (LX + 44) + ' ' + (LTOP + 16) + ' L' + (LX - 30) + ' ' + (SY + SH - 4) + ' H' + (LX + 120) + ' Z', fill: '#ffd23f', opacity: 0 }, g);
    el('rect', { x: LX - 4, y: LTOP, width: 8, height: SY + SH - LTOP - 4, fill: '#6c7890' }, g);
    el('path', { d: 'M' + LX + ' ' + LTOP + ' q0 -18 30 -18 h14', stroke: '#6c7890', 'stroke-width': 6, fill: 'none' }, g);
    el('rect', { x: LX + 30, y: LTOP - 4, width: 30, height: 12, rx: 3, fill: '#4a566c' }, g);
    const bulb = el('ellipse', { cx: LX + 45, cy: LTOP + 12, rx: 12, ry: 6, fill: '#3a4358' }, g);
    pinTag(g, LX + 100, 340, part.lamp.signal, part.lamp.pinNote.replace('Arduino ', '') + ' · Lampe', '#ffd23f');
    // Leitung zum Fuß des Laternenmasts (wie beim Sensor)
    el('path', { d: 'M' + (LX + 100) + ' 340 V320 H' + LX + ' V' + (SY + SH - 4), stroke: '#ffd23f', 'stroke-width': 1.4, 'stroke-dasharray': '4 3', fill: 'none' }, g);
    // Lichtsensor an einem kleinen Mast
    const DX = 210;
    el('rect', { x: DX - 3, y: 200, width: 6, height: SY + SH - 204, fill: '#6c7890' }, g);
    el('rect', { x: DX - 16, y: 184, width: 32, height: 20, rx: 4, fill: '#10151f', stroke: '#5fd4e0', 'stroke-width': 1.5 }, g);
    el('path', { d: 'M' + (DX - 9) + ' 194 c3 -6 6 6 9 0 s6 6 9 0', stroke: '#ff8a5a', 'stroke-width': 1.5, fill: 'none' }, g);
    text(g, DX, 178, 'Lichtsensor (LDR)', 11, '#e8edf5', 600);
    pinTag(g, DX - 100, 340, part.sensor.signal, part.sensor.pinNote.replace('Arduino ', '') + ' · Sensor', '#5fd4e0');
    el('path', { d: 'M' + (DX - 100) + ' 340 V320 H' + DX + ' V' + (SY + SH - 4), stroke: '#5fd4e0', 'stroke-width': 1.4, 'stroke-dasharray': '4 3', fill: 'none' }, g);
    const ueTxt = text(g, DX + 30, 232, '', 13, '#5fd4e0', 700, 'start');
    const hTxt = text(g, 20, 66, '', 12, '#9aa7bd', 400, 'start');
    const lupe = drawAdcLupe(g, 630, 30, part.sensor);

    // Bedienleiste: Umschalter Hand/Tageslauf und Schieber
    const ui = $('scene-ui');
    ui.textContent = '';
    ui.hidden = false;
    const bar = document.createElement('div'); bar.className = 'xbar';
    const st = vscode.getState() || {};
    let light = typeof st.duskLight === 'number' ? st.duskLight : DATA.dusk.startLight;
    let auto = !!st.duskAuto;
    const lab = document.createElement('label');
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.id = 'dusk-auto'; cb.checked = auto;
    lab.appendChild(cb); lab.appendChild(document.createTextNode('Tageslauf automatisch (1 Tag = ' + DATA.dusk.dayS + ' s)'));
    bar.appendChild(lab);
    const sl = sliderRow(bar, 'dusk-light', 'Helligkeit von Hand:', light, (v) => { light = v; saveState({ duskLight: v }); post('sceneParam', { name: 'light', value: v }); });
    sl.input.disabled = auto;
    cb.onchange = () => { auto = cb.checked; sl.input.disabled = auto; saveState({ duskAuto: auto }); post('sceneParam', { name: 'auto', value: auto ? 1 : 0 }); };
    ui.appendChild(bar);

    function update(out, s) {
      const sc = s && s.scene && s.scene.id === 'dusk' ? s.scene : null;
      const L = sc ? sc.light : light;
      const k = L / 100;
      sky.setAttribute('fill', mixColor('#0b1530', '#7fc4ff', k));
      stars.setAttribute('opacity', Math.max(0, 1 - k * 3).toFixed(2));
      moon.setAttribute('opacity', L < 25 ? 1 : 0);
      sun.setAttribute('opacity', L >= 10 ? 1 : 0);
      sun.setAttribute('cy', (SY + SH - 60 - 150 * k).toFixed(1));
      const lampOn = sc ? sc.lamp : !!out[part.lamp.signal];
      glow.setAttribute('opacity', lampOn ? 0.28 : 0);
      bulb.setAttribute('fill', lampOn ? '#ffe680' : '#3a4358');
      ueTxt.textContent = 'U_e = ' + adf(sc ? sc.voltage : k * 3.3, 3) + ' V';
      if (!sc) { status.textContent = 'Keine Firmware: ELF laden und ▶ Start drücken'; status.setAttribute('fill', '#ffcf5a'); hTxt.textContent = ''; }
      else {
        status.setAttribute('fill', '#9aa7bd');
        status.textContent = 'Helligkeit ' + Math.round(L) + ' % · Lampe ' + (lampOn ? 'an' : 'aus');
        const hh = Math.floor(sc.hour), mm = Math.floor((sc.hour - hh) * 60);
        hTxt.textContent = sc.auto ? 'Tageslauf: ' + String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0') + ' Uhr' : 'Helligkeit von Hand eingestellt';
      }
      lupe.update(s);
    }
    return { update: update, init() { post('scene', { id: 'dusk' }); post('sceneParam', { name: 'light', value: light }); post('sceneParam', { name: 'auto', value: auto ? 1 : 0 }); } };
  }
`;
