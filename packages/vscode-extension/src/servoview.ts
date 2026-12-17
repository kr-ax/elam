/**
 * Schranke mit Servo unter „Sketch → Lernsituation“ (seit 0.9.0, schlicht): nur Schrankenbaum, Servo, Pin-Schild,
 * Winkelskala und Messzeile (Puls, Periode, Sollwinkel). Darstellung NUR aus dem Snapshot (`scene.id === 'servo'`).
 * Das Skript darf weder Backticks noch Dollar-Klammer-Ausdrücke enthalten (Template-String in webview.ts).
 */
export const SERVO_JS = String.raw`
  // ---------- Schranke mit Servo ----------
  function drawServo(g, part, id) {
    const PX = 400, PY = 320, L = 250;              // Drehpunkt und Baumlänge
    const svf = (x, d) => x.toFixed(d).replace('.', ',');
    text(g, 550, 18, part.label, 18, '#e8edf5', 600);
    const meas = text(g, 20, 44, '', 14, '#7fd0ff', 700, 'start');
    // Pin-Leitung zuerst zeichnen: läuft hinter Auflage und Sockel und endet im Sockel des Servos
    const TX = 900, TY = 120;
    el('path', { d: 'M' + TX + ' ' + (TY + 46) + ' V' + (PY + 26) + ' H' + (PX + 10), stroke: '#7fd0ff', 'stroke-width': 1.6, 'stroke-dasharray': '4 3', fill: 'none' }, g);
    // Boden, Pfosten, Auflage
    el('rect', { x: 120, y: PY + 36, width: 700, height: 6, rx: 2, fill: '#3a4358' }, g);
    el('rect', { x: PX - 14, y: PY, width: 28, height: 38, rx: 3, fill: '#8a93a6', stroke: '#10151f', 'stroke-width': 1.5 }, g);
    el('rect', { x: PX + L + 4, y: PY + 8, width: 10, height: 30, rx: 2, fill: '#8a93a6', stroke: '#10151f', 'stroke-width': 1.2 }, g);
    // Winkelskala (Viertelkreis)
    const R = L + 26;
    el('path', { d: 'M' + PX + ' ' + (PY - R) + ' A' + R + ' ' + R + ' 0 0 1 ' + (PX + R) + ' ' + PY, stroke: '#4a566c', 'stroke-width': 1.5, 'stroke-dasharray': '5 5', fill: 'none' }, g);
    text(g, PX + 12, PY - R - 8, '0° oben', 12, '#9aa7bd', 600, 'start');
    text(g, PX + (R + 22) * Math.SQRT1_2, PY - (R + 22) * Math.SQRT1_2 + 4, '45°', 12, '#9aa7bd', 600);
    text(g, PX + R + 8, PY - 10, '90° unten', 12, '#9aa7bd', 600, 'start');
    // Baum (weiß mit roten Streifen)
    const base = el('line', { x1: PX, y1: PY, x2: PX, y2: PY - L, stroke: '#ffffff', 'stroke-width': 12, 'stroke-linecap': 'round' }, g);
    const stripes = el('line', { x1: PX, y1: PY, x2: PX, y2: PY - L, stroke: '#e5484d', 'stroke-width': 12, 'stroke-dasharray': '16 16' }, g);
    // Servo am Drehpunkt
    el('rect', { x: PX - 22, y: PY - 16, width: 44, height: 32, rx: 5, fill: '#2f64c4', stroke: '#bfe0ff', 'stroke-width': 1.5 }, g);
    text(g, PX - 30, PY + 5, 'Servo', 13, '#7fd0ff', 700, 'end');
    el('circle', { cx: PX, cy: PY, r: 5, fill: '#10151f' }, g);
    // Pin-Schild und Leitung
    pinTag(g, TX, TY, part.servo.signal, part.servo.pinNote.replace('Arduino ', '') + ' · Servo (PWM)', '#7fd0ff');
    // Winkelanzeige links neben der Leitung (nicht darauf)
    const angTxt = text(g, TX - 14, TY + 90, '', 16, '#e8edf5', 700, 'end');
    const hint = xn(text(g, 20, 66, '', 12, '#9aa7bd', 400, 'start'));
    const ui = $('scene-ui');
    ui.textContent = '';
    ui.hidden = true;

    function update(out, s) {
      const sc = s && s.scene && s.scene.id === 'servo' ? s.scene : null;
      const a = sc ? sc.angle : 0, r = a * Math.PI / 180;
      const x2 = (PX + L * Math.sin(r)).toFixed(1), y2 = (PY - L * Math.cos(r)).toFixed(1);
      [base, stripes].forEach((l) => { l.setAttribute('x2', x2); l.setAttribute('y2', y2); });
      angTxt.textContent = 'Schranke ' + Math.round(a) + '°' + (sc && sc.dir > 0 ? ' ↓' : sc && sc.dir < 0 ? ' ↑' : '');
      const sv = sc ? sc.servo : null;
      if (!sc) { meas.textContent = 'Keine Firmware: ELF laden und ▶ Start drücken'; meas.setAttribute('fill', '#ffcf5a'); hint.textContent = ''; return; }
      if (sv.widthMs === null) {
        meas.textContent = 'Servo: keine Pulse an ' + part.servo.signal;
        meas.setAttribute('fill', '#ff8a5a');
      } else {
        const per = sv.periodMs === null ? '–' : svf(sv.periodMs, sv.periodMs < 5 ? 2 : 1) + ' ms';
        meas.textContent = 'Servo: Puls ' + svf(sv.widthMs, 2) + ' ms · Periode ' + per + (sv.recognized ? ' → Soll ' + Math.round(sv.targetDeg) + '°' : ' – nicht erkannt') + (sv.active ? '' : ' · Pulse fehlen');
        meas.setAttribute('fill', sv.recognized && sv.active ? '#7fd0ff' : '#ff8a5a');
      }
      hint.textContent = '1,0 ms = oben (0°) · 1,5 ms = 45° · 2,0 ms = unten (90°) · ein Puls alle 20 ms (50 Hz)';
    }
    return { update: update, init() { post('scene', { id: 'servo' }); } };
  }
`;
