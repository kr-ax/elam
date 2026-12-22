/**
 * Meldeleuchten mit Schieberegister (SPI) unter „Sketch → Lernsituation“ (seit 0.13.0): links Schaltschrank mit acht
 * Meldeleuchten und zwei Tastern (sceneParam 'b1'/'b2'), Mitte der 74HC595 mit Schieberegister und Ausgangsregister
 * (je 8 Zellen QA … QH) und den Pin-Schildern SRCLK/SER/RCLK, rechts der Busmonitor der letzten Übertragung
 * (SCK, SER, RCLK als Pegelverlauf, Bits darunter, Klartext). Checkbox „Nach jedem Telegramm anhalten“.
 * Darstellung NUR aus dem Snapshot (`scene.id === 'shiftreg'`); keine Animation in Wandzeit. Keine Auswertung.
 * Das Skript darf weder Backticks noch Dollar-Klammer-Ausdrücke enthalten (Template-String in webview.ts).
 */
export const SHIFTREG_JS = String.raw`
  // ---------- Meldeleuchten mit Schieberegister ----------
  function drawShiftReg(g, part, id) {
    const S = DATA.shiftreg;
    const C_TXT = '#e8edf5', C_DIM = '#9aa7bd', C_LINE = '#5b6b82', C_HOT = '#f5a524', C_SIG = '#5fd4e0';
    text(g, 550, 18, TR(part.label), 18, C_TXT, 600);
    const bin = (v) => { let s = ''; for (let i = 7; i >= 0; i--) s += (v >> i) & 1; return s; };
    const hx = (v) => '0x' + (v < 16 ? '0' : '') + v.toString(16).toUpperCase();

    // ================= Schaltschrank mit Leuchten
    el('rect', { x: 10, y: 30, width: 250, height: 480, rx: 8, fill: '#121927', stroke: '#33405a' }, g);
    text(g, 22, 48, TR('Schaltschrank: Meldeleuchten'), 12.5, C_DIM, 700, 'start');
    el('rect', { x: 24, y: 58, width: 222, height: 360, rx: 6, fill: '#5b6678', stroke: '#2b3444', 'stroke-width': 3 }, g);
    const lamps = S.lamps.map((name, i) => {
      const y = 82 + i * 42;
      el('circle', { cx: 52, cy: y, r: 15, fill: '#2b3444', stroke: '#1a1f2a', 'stroke-width': 3 }, g);
      const c = el('circle', { cx: 52, cy: y, r: 11, fill: '#3a4252' }, g);
      const glow = el('circle', { cx: 52, cy: y, r: 20, fill: S.lampColors[i], opacity: 0 }, g);
      text(g, 76, y - 2, 'H' + (i + 1), 11.5, '#10151f', 800, 'start');
      text(g, 76, y + 12, TR(name), 11, '#10151f', 600, 'start');
      return { c: c, glow: glow };
    });
    const btns = [['b1', TR('Störung Motor'), S.b1Arduino], ['b2', TR('Quittieren'), S.b2Arduino]].map((b, i) => {
      const x = 30 + i * 112;
      const bg = el('g', {}, g);
      const r = el('rect', { x: x, y: 432, width: 100, height: 46, rx: 8, fill: i === 0 ? '#5a1f22' : '#1f3a5a', stroke: '#c9d3e3', 'stroke-width': 1.4 }, bg);
      text(bg, x + 50, 452, b[1], 11, C_TXT, 700);
      text(bg, x + 50, 468, b[2], 9.5, C_DIM, 600);
      bg.setAttribute('class', 'kp-key');
      bg.addEventListener('pointerdown', (e) => { e.preventDefault(); try { bg.setPointerCapture(e.pointerId); } catch (x) {} post('sceneParam', { name: b[0], value: 1 }); });
      const up = () => post('sceneParam', { name: b[0], value: 0 });
      bg.addEventListener('pointerup', up); bg.addEventListener('pointercancel', up);
      return r;
    });
    xn(text(g, 135, 500, TR('Taster gedrückt = LOW (Pull-up)'), 10, C_DIM, 600));

    // ================= 74HC595
    el('rect', { x: 270, y: 30, width: 330, height: 480, rx: 8, fill: '#121927', stroke: '#33405a', 'stroke-dasharray': '6 4' }, g);
    text(g, 282, 48, TR('Schieberegister 74HC595'), 12.5, C_DIM, 700, 'start');
    const tags = [[S.ser, 'SER', 110], [S.sck, 'SRCLK', 190], [S.rclk, 'RCLK', 330]].map((t) => {
      const r = el('rect', { x: 282, y: t[2] - 22, width: 100, height: 44, rx: 7, fill: '#10151f', stroke: '#c9d3e3', 'stroke-width': 1.5 }, g);
      text(g, 332, t[2] - 3, t[0], 14, C_TXT, 700);
      text(g, 332, t[2] + 13, t[1], 9.5, C_DIM);
      const w = el('path', { d: 'M382 ' + t[2] + ' H408', stroke: C_LINE, 'stroke-width': 2 }, g);
      return { r: r, w: w };
    });
    el('rect', { x: 408, y: 70, width: 180, height: 330, rx: 6, fill: '#1d2533', stroke: '#c9d3e3', 'stroke-width': 1.5 }, g);
    text(g, 498, 88, TR('Schieberegister'), 11, C_DIM, 700);
    text(g, 498, 298, TR('Ausgangsregister'), 11, C_DIM, 700);
    const cellS = [], cellO = [];
    for (let i = 0; i < 8; i++) {
      // Spalte QA … QH von oben nach unten, links Schieberegister, rechts? – zwei Reihen à 8 untereinander
      const x = 416 + i * 21;
      cellS.push({ r: el('rect', { x: x, y: 96, width: 19, height: 26, rx: 3, fill: '#10151f', stroke: '#4a566c' }, g), t: text(g, x + 9.5, 114, '0', 12, C_TXT, 800) });
      text(g, x + 9.5, 136, 'Q' + String.fromCharCode(65 + i), 9, C_DIM, 600);
      cellO.push({ r: el('rect', { x: x, y: 306, width: 19, height: 26, rx: 3, fill: '#10151f', stroke: '#4a566c' }, g), t: text(g, x + 9.5, 324, '0', 12, C_TXT, 800) });
      text(g, x + 9.5, 346, 'Q' + String.fromCharCode(65 + i), 9, C_DIM, 600);
    }
    xn(text(g, 498, 160, 'SER → QA → QB → … → QH', 10.5, C_DIM, 600));
    xn(text(g, 498, 176, TR('(jede steigende SRCLK-Flanke)'), 10, C_DIM, 400));
    el('path', { d: 'M498 190 V280', stroke: C_DIM, 'stroke-width': 1.6, 'stroke-dasharray': '4 3' }, g);
    el('path', { d: 'M492 272 L498 284 L504 272', stroke: C_DIM, 'stroke-width': 1.6, fill: 'none' }, g);
    xn(text(g, 490, 240, TR('steigende Flanke'), 10, C_DIM, 600, 'end'));
    xn(text(g, 490, 253, TR('an RCLK'), 10, C_DIM, 600, 'end'));
    const pend = text(g, 498, 372, '', 11, C_TXT, 700);
    xn(text(g, 498, 392, TR('Ausgänge QA … QH → H1 … H8'), 10, C_DIM, 600));
    const info = [430, 450, 470, 490].map((y) => text(g, 282, y, '', 11.5, C_TXT, 600, 'start'));

    // ================= Busmonitor
    el('rect', { x: 610, y: 30, width: 480, height: 480, rx: 8, fill: '#121927', stroke: '#33405a', 'stroke-dasharray': '6 4' }, g);
    text(g, 622, 48, TR('Busmonitor: letzte Übertragung'), 12.5, C_DIM, 700, 'start');
    const MX0 = 690, MX1 = 1075, rows = [['SCK', 'PA5', 90], ['SER', 'PA7', 160], ['RCLK', 'PB0', 230]];
    const traces = rows.map((r) => {
      text(g, 622, r[2] + 4, r[0], 12, C_TXT, 700, 'start');
      text(g, 622, r[2] + 18, r[1], 10, C_DIM, 600, 'start');
      return el('path', { d: '', stroke: C_SIG, 'stroke-width': 2, fill: 'none' }, g);
    });
    const bitTxt = [];
    for (let i = 0; i < 9; i++) bitTxt.push(text(g, 0, 275, '', 12, C_HOT, 800));
    const mon = [310, 332, 354, 376, 398].map((y) => text(g, 622, y, '', 12, C_TXT, 600, 'start'));
    xn(text(g, 622, 470, TR('SPI Modus 0: Daten liegen an, bevor SCK steigt; der 74HC595 schiebt'), 10.5, C_DIM, 400, 'start'));
    xn(text(g, 622, 486, TR('bei der steigenden Flanke. Das höchstwertige Bit (Bit 7) kommt zuerst.'), 10.5, C_DIM, 400, 'start'));

    // Bedienleiste
    const ui = $('scene-ui');
    ui.textContent = '';
    ui.hidden = false;
    const bar = document.createElement('div'); bar.className = 'xbar';
    const st = vscode.getState() || {};
    let pause = !!st.srPause;
    const lab = document.createElement('label');
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.id = 'sr-pause'; cb.checked = pause;
    lab.appendChild(cb); lab.appendChild(document.createTextNode(TR('Nach jedem Telegramm anhalten (bei RCLK)')));
    cb.onchange = () => { pause = cb.checked; saveState({ srPause: pause }); post('sceneParam', { name: 'pause', value: pause ? 1 : 0 }); };
    bar.appendChild(lab);
    ui.appendChild(bar);

    function update(out, s) {
      const sc = s && s.scene && s.scene.id === 'shiftreg' ? s.scene : null;
      const outv = sc ? sc.out : 0, sh = sc ? sc.shift : 0;
      lamps.forEach((l, i) => {
        const on = ((outv >> i) & 1) === 1;
        l.c.setAttribute('fill', on ? S.lampColors[i] : '#3a4252');
        l.glow.setAttribute('opacity', on ? 0.3 : 0);
      });
      btns.forEach((r, i) => r.setAttribute('stroke', sc && (i === 0 ? sc.b1 : sc.b2) ? C_HOT : '#c9d3e3'));
      for (let i = 0; i < 8; i++) {
        const a = (sh >> i) & 1, b = (outv >> i) & 1;
        cellS[i].t.textContent = String(a); cellS[i].r.setAttribute('fill', a ? '#3a2a0c' : '#10151f');
        cellO[i].t.textContent = String(b); cellO[i].r.setAttribute('fill', b ? '#1d3346' : '#10151f');
        cellO[i].r.setAttribute('stroke', b ? C_SIG : '#4a566c');
      }
      pend.textContent = sc && sc.pending ? (sc.pending === 1 ? TR('1 Takt seit der letzten Übernahme') : TR('{0} Takte seit der letzten Übernahme', sc.pending)) : '';
      [sc && sc.ser, sc && sc.sck, sc && sc.rclk].forEach((v, i) => { tags[i].w.setAttribute('stroke', v ? C_HOT : C_LINE); tags[i].r.setAttribute('stroke', v ? C_HOT : '#c9d3e3'); });
      const on = []; for (let i = 0; i < 8; i++) if ((outv >> i) & 1) on.push('H' + (i + 1));
      info[0].textContent = sc ? TR('Ausgänge: {0} = 0b{1}', hx(outv), bin(outv)) : TR('Keine Firmware: ELF laden und ▶ Start drücken');
      info[0].setAttribute('fill', sc ? C_TXT : C_HOT);
      info[1].textContent = sc ? (on.length ? TR('leuchtet: {0}', on.join(', ')) : TR('alle Leuchten aus')) : '';
      info[2].textContent = ''; info[3].textContent = '';
      // Busmonitor: letzte Übertragung (mit oder ohne Übernahme)
      const tr = sc && sc.transfers.length ? sc.transfers[sc.transfers.length - 1] : null;
      if (!tr || !tr.clocks.length) {
        traces.forEach((t, i) => t.setAttribute('d', 'M' + MX0 + ' ' + (rows[i][2] + 20) + ' H' + MX1));
        bitTxt.forEach((t) => (t.textContent = ''));
        mon.forEach((t) => (t.textContent = '')); mon[0].textContent = TR('Noch keine Übertragung');
        return;
      }
      const n = Math.min(9, tr.clocks.length), bits = tr.bits.slice(-n);
      const slot = (MX1 - MX0) / (n + 1.6);
      const yv = (row, v) => rows[row][2] + (v ? 0 : 20);
      let dS = 'M' + MX0 + ' ' + yv(0, false), dD = 'M' + MX0 + ' ' + yv(1, bits[0]);
      bits.forEach((b, i) => {
        const x = MX0 + slot * (i + 0.3);
        dS += ' H' + (x + slot / 2).toFixed(1) + ' V' + yv(0, true) + ' H' + (x + slot).toFixed(1) + ' V' + yv(0, false);
        dD += ' H' + x.toFixed(1) + ' V' + yv(1, b);
        bitTxt[i].textContent = b ? '1' : '0';
        bitTxt[i].setAttribute('x', (x + slot / 2).toFixed(1));
      });
      for (let i = bits.length; i < 9; i++) bitTxt[i].textContent = '';
      const xEnd = MX0 + slot * (n + 0.3);
      dS += ' H' + MX1; dD += ' H' + MX1;
      traces[0].setAttribute('d', dS); traces[1].setAttribute('d', dD);
      traces[2].setAttribute('d', tr.latch !== null ? 'M' + MX0 + ' ' + yv(2, false) + ' H' + (xEnd + slot * 0.4).toFixed(1) + ' V' + yv(2, true) + ' H' + (xEnd + slot * 0.9).toFixed(1) + ' V' + yv(2, false) + ' H' + MX1 : 'M' + MX0 + ' ' + yv(2, false) + ' H' + MX1);
      let v = 0; bits.slice(-8).forEach((b) => { v = ((v << 1) | (b ? 1 : 0)) & 0xff; });
      mon[0].textContent = TR('{0} Takte an SRCLK{1}', tr.clocks.length, tr.clocks.length > 8 ? TR(' (mehr als 8: die ersten fallen hinten heraus)') : '');
      mon[1].textContent = TR('Bits nacheinander (Bit 7 zuerst): {0}', bits.slice(-8).map((b) => (b ? 1 : 0)).join(' '));
      mon[2].textContent = 'Byte: ' + hx(v) + ' = 0b' + bin(v);
      mon[3].textContent = tr.latch !== null ? TR('RCLK ↑ → Ausgänge = {0}', hx(tr.value)) : TR('noch nicht übernommen (RCLK fehlt)');
      mon[3].setAttribute('fill', tr.latch !== null ? C_HOT : C_DIM);
      const per = tr.clocks.length > 1 ? (tr.clocks[tr.clocks.length - 1] - tr.clocks[0]) / (tr.clocks.length - 1) : 0;
      mon[4].textContent = per > 0 ? TR('Takt: {0} kHz (ein Bit = {1} µs)', (48e6 / per / 1000).toFixed(0), (per / 48).toFixed(2).replace('.', DEC)) : '';
    }
    return { update: update, init() { post('scene', { id: 'shiftreg' }); post('sceneParam', { name: 'pause', value: pause ? 1 : 0 }); } };
  }
`;
