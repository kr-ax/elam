/**
 * D/A-Wandler in den Zeichnungen der Gruppe „DAC“ (seit 0.33.0): Kasten wie in der Formelsammlung (Ausgabewert → D/A → Spannung,
 * dazu das Bitmuster), Pin-Schild und die Leitung mit dem RC-Glied. Der STM32C031 hat keinen D/A-Wandler; das RC-Glied, das die
 * PWM glättet, steht deshalb klein und blass in der Leitung (didaktische Reduktion, Wunsch des Nutzers).
 * Der Kasten springt sofort auf den neuen Wert. Darstellung NUR aus dem Snapshot (Felder aus scenes/dac.ts).
 * Das Skript darf weder Backticks noch Dollar-Klammer-Ausdrücke enthalten (Template-String in webview.ts).
 */
export const DAC_JS = String.raw`
  // ---------- D/A-Wandler (gemeinsam für die Gruppe DAC) ----------
  /** Kasten bei (X0, Y0), 340 breit, 134 hoch; Schild darunter, Leitung bis zum Punkt (X0 + 292, endY) */
  function drawDac(g, X0, Y0, endY) {
    const W = 340, C_TXT = '#e8edf5', C_DIM = '#9aa7bd', C_HOT = '#ffd23f', C_DAC = '#5fd4e0';
    el('rect', { x: X0, y: Y0, width: W, height: 134, rx: 10, fill: '#121927', stroke: C_DAC, 'stroke-width': 1.5 }, g);
    text(g, X0 + 14, Y0 + 23, TR('D/A-Wandler'), 15, '#8fe6ef', 700, 'start');
    const nTxt = text(g, X0 + W - 14, Y0 + 23, '', 12, C_DIM, 600, 'end');
    text(g, X0 + 14, Y0 + 54, TR('Ausgabewert'), 11.5, C_DIM, 600, 'start');
    const xTxt = text(g, X0 + 14, Y0 + 81, '', 23, C_HOT, 800, 'start');
    const DX = X0 + 138, DY = Y0 + 40;
    const arrow = (x) => el('path', { d: 'M' + x + ' ' + (DY + 26) + ' h20 m0 -5 l9 5 l-9 5 Z', stroke: C_TXT, fill: C_TXT, 'stroke-width': 1.8 }, g);
    arrow(DX - 28); arrow(DX + 68);
    el('rect', { x: DX + 6, y: DY, width: 56, height: 52, rx: 4, fill: '#1b3440', stroke: C_DAC, 'stroke-width': 1.8 }, g);
    el('path', { d: 'M' + (DX + 6) + ' ' + (DY + 52) + ' l56 -52', stroke: C_DAC, 'stroke-width': 1.6 }, g);
    text(g, DX + 21, DY + 21, 'D', 15, C_TXT, 700); text(g, DX + 47, DY + 44, 'A', 15, C_TXT, 700);
    text(g, X0 + W - 14, Y0 + 54, TR('Spannung'), 11.5, C_DIM, 600, 'end');
    const uTxt = text(g, X0 + W - 14, Y0 + 81, '', 19, '#8fe6ef', 800, 'end');
    const boxes = [], bits = [];
    for (let i = 0; i < 16; i++) {
      boxes.push(el('rect', { class: 'dacbit', y: Y0 + 102, height: 21, rx: 3, fill: '#10151f', stroke: '#4a566c' }, g));
      bits.push(text(g, 0, Y0 + 117.5, '', 13, C_TXT, 700));
    }
    /** Kästchen für n Bit, höchstes Bit links; über 16 Bit passt das Muster nicht mehr */
    let shown = -1;
    function layoutBits(n) {
      if (n === shown) return;
      shown = n;
      const w = Math.min(26.2, (W - 28 + 2.2) / n);
      for (let i = 0; i < 16; i++) {
        const vis = n <= 16 && i < n ? 'visible' : 'hidden';
        boxes[i].setAttribute('visibility', vis); bits[i].setAttribute('visibility', vis);
        boxes[i].setAttribute('x', (X0 + 14 + i * w).toFixed(1)); boxes[i].setAttribute('width', (w - 2.2).toFixed(1));
        bits[i].setAttribute('x', (X0 + 14 + i * w + (w - 2.2) / 2).toFixed(1));
      }
    }
    const PY = Y0 + 154, Y = PY + 23, RX = X0 + 160, KX = X0 + 222;
    el('path', { d: 'M' + (X0 + 70) + ' ' + (Y0 + 134) + ' V' + PY, stroke: C_DAC, 'stroke-width': 1.6, 'stroke-dasharray': '4 3' }, g);
    pinTag(g, X0 + 70, PY, DATA.dac.pin, 'DAC', C_DAC);
    el('path', { d: 'M' + (X0 + 126) + ' ' + Y + ' H' + RX + ' M' + (RX + 30) + ' ' + Y + ' H' + (X0 + 292) + ' V' + endY, stroke: C_DAC, 'stroke-width': 1.6, 'stroke-dasharray': '4 3', fill: 'none' }, g);
    const rc = el('g', { opacity: 0.5, stroke: C_DIM, 'stroke-width': 1.3, fill: 'none' }, g);
    el('rect', { x: RX, y: Y - 5, width: 30, height: 10 }, rc);
    el('path', { d: 'M' + KX + ' ' + Y + ' v9 m-8 0 h16 m-16 4 h16 m-8 0 v7 m-6 0 h12' }, rc);
    el('circle', { cx: KX, cy: Y, r: 1.8, fill: C_DIM, stroke: 'none' }, rc);
    text(g, KX + 13, Y + 17, 'RC', 9.5, C_DIM, 500, 'start').setAttribute('opacity', 0.65);
    const hit = el('rect', { x: RX - 6, y: Y - 14, width: 104, height: 42, fill: 'transparent' }, g);
    el('title', {}, hit).textContent = TR('RC-Glied (10 kΩ, 10 µF): glättet die Ausgangsspannung');
    return function (sc) {
      const n = sc ? sc.bits : 12, x = sc ? sc.x : 0;
      nTxt.textContent = TR('{0} Bit', n);
      xTxt.textContent = (sc && !sc.exact ? '≈ ' : '') + x;
      uTxt.textContent = (sc ? sc.duty * DATA.dac.vref : 0).toFixed(2).replace('.', DEC) + ' V';
      layoutBits(n);
      for (let i = 0; i < 16 && i < n; i++) { const b = (x >> (n - 1 - i)) & 1; boxes[i].setAttribute('fill', b ? '#1f4a52' : '#10151f'); bits[i].textContent = String(b); }
    };
  }
`;
