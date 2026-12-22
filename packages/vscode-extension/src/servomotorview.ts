/**
 * Servomotor unter „Sketch → Lernsituation“ (seit 0.11.0). Drei Felder:
 * - Außenansicht (von oben): Gehäuse, Abtriebshebel (Horn), Winkelskala 0 … 180°, Ist und Soll, Kabel, Pin-Schild.
 * - Innenansicht (Deckel ab, von oben): Motor mit Ritzel, Zwischenrad, Abtriebsrad (Untersetzung 1 : 12),
 *   Potentiometer auf der Abtriebsachse, Regelelektronik (Soll, Ist, Abweichung → Motor).
 * - Funktionsweise: Pulsfolge (20-ms-Raster, Pulsbreite hervorgehoben), Skala Pulsbreite → Sollwinkel,
 *   Merktabelle Pulsbreite ↔ Tastgrad ↔ Winkel ↔ analogWrite-Wert (16 Bit).
 * Darstellung NUR aus dem Snapshot (`scene.id === 'servomotor'`); Zahnräder und Motor drehen mit dem Istwinkel
 * (starr gekoppelt), keine Animation in Wandzeit. Keine Bedienleiste, keine Auswertung.
 * Das Skript darf weder Backticks noch Dollar-Klammer-Ausdrücke enthalten (Template-String in webview.ts).
 */
import { SERVOMOTOR } from './scenes/servomotor.ts';

export const SERVOMOTOR_JS = String.raw`
  // ---------- Servomotor ----------
  function drawServomotor(g, part, id) {
    const SM = DATA.servomotor;
    const smf = (x, d) => x.toFixed(d).replace('.', DEC);
    const C_SOLL = '#ffcf5a', C_IST = '#7fd0ff', C_DIM = '#9aa7bd', C_TXT = '#e8edf5', C_WARN = '#ff8a5a';
    const panel = (x, y, w, h, title) => {
      el('rect', { x: x, y: y, width: w, height: h, rx: 10, fill: '#121927', stroke: '#33405a', 'stroke-width': 1.2 }, g);
      text(g, x + 12, y + 18, title, 12.5, C_DIM, 700, 'start');
    };
    const rot = (e, a, cx, cy) => e.setAttribute('transform', 'rotate(' + a.toFixed(2) + ' ' + cx + ' ' + cy + ')');
    // Richtung eines Winkels (0° = links, 90° = oben, 180° = rechts; Draufsicht, im Uhrzeigersinn)
    const dirX = (a) => -Math.cos(a * Math.PI / 180), dirY = (a) => -Math.sin(a * Math.PI / 180);
    text(g, 550, 18, TR(part.label), 18, C_TXT, 600);

    // ================= Außenansicht (von oben)
    panel(10, 30, 345, 310, TR('Außenansicht (von oben)'));
    const HX = 150, HY = 222, R = 108;
    for (let a = 0; a <= 180; a += 15) {
      const big = a % 45 === 0, r1 = R - (big ? 10 : 6);
      el('path', { d: 'M' + (HX + R * dirX(a)).toFixed(1) + ' ' + (HY + R * dirY(a)).toFixed(1) + ' L' + (HX + r1 * dirX(a)).toFixed(1) + ' ' + (HY + r1 * dirY(a)).toFixed(1), stroke: '#6c7890', 'stroke-width': big ? 1.6 : 1 }, g);
      if (big) text(g, HX + (R + 16) * dirX(a), HY + (R + 16) * dirY(a) + 4, a + '°', 11.5, C_DIM, 600);
    }
    el('path', { d: 'M' + (HX - R) + ' ' + HY + ' A' + R + ' ' + R + ' 0 0 1 ' + (HX + R) + ' ' + HY, stroke: '#4a566c', 'stroke-width': 1.5, fill: 'none' }, g);
    // Gehäuse mit Laschen (zeigt nach unten, Abtriebsachse am oberen Ende)
    el('rect', { x: HX - 46, y: HY + 18, width: 92, height: 13, rx: 3, fill: '#2a5bb8', stroke: '#bfe0ff', 'stroke-width': 1 }, g);
    el('rect', { x: HX - 46, y: HY + 66, width: 92, height: 13, rx: 3, fill: '#2a5bb8', stroke: '#bfe0ff', 'stroke-width': 1 }, g);
    el('rect', { x: HX - 30, y: HY - 22, width: 60, height: 112, rx: 6, fill: '#2f64c4', stroke: '#bfe0ff', 'stroke-width': 1.5 }, g);
    text(g, HX, HY + 54, TR('Servo'), 13, '#dcecff', 700);
    // Soll-Marke (gestrichelte Linie und Dreieck auf der Skala)
    const sollLine = el('path', { d: '', stroke: C_SOLL, 'stroke-width': 1.6, 'stroke-dasharray': '5 4', fill: 'none' }, g);
    const sollTri = el('path', { d: '', fill: C_SOLL }, g);
    // Hebel (Horn): zeigt bei 0° nach links, dreht um die Achse
    const horn = el('g', {}, g);
    el('path', { d: 'M' + HX + ' ' + (HY - 11) + ' L' + (HX - 82) + ' ' + (HY - 5) + ' A5 5 0 0 0 ' + (HX - 82) + ' ' + (HY + 5) + ' L' + HX + ' ' + (HY + 11) + ' A11 11 0 0 0 ' + HX + ' ' + (HY - 11) + ' Z', fill: '#f1f3f7', stroke: '#10151f', 'stroke-width': 1.4 }, horn);
    [24, 40, 56, 72].forEach((d) => el('circle', { cx: HX - d, cy: HY, r: 2, fill: '#6c7890' }, horn));
    el('circle', { cx: HX, cy: HY, r: 5, fill: '#10151f' }, g);
    // Kabel (braun GND, rot +5 V, orange Signal) zum Pin-Schild
    const TX = 290, TY = 250;
    [['#8b5a2b', -6], ['#e5484d', 0], ['#ff9f2e', 6]].forEach((w) => {
      el('path', { d: 'M' + (HX + 30) + ' ' + (HY + 40 + w[1]) + ' H' + (TX - 56), stroke: w[0], 'stroke-width': 2.4, fill: 'none' }, g);
    });
    pinTag(g, TX, TY, part.servo.signal, TR('Servo'), C_IST);
    text(g, 20, 268, TR('Kabel:'), 11, C_DIM, 700, 'start');
    text(g, 20, 283, TR('orange = Signal'), 11, '#ff9f2e', 600, 'start');
    text(g, 20, 298, TR('rot = +5 V'), 11, '#ff7a7d', 600, 'start');
    text(g, 20, 313, TR('braun = GND'), 11, '#c08a5a', 600, 'start');
    const istA = text(g, LANG === 'en' ? 176 : 212, 324, '', 17, C_IST, 800, 'start');
    const sollA = text(g, LANG === 'en' ? 276 : 292, 324, '', 13, C_SOLL, 700, 'start');

    // ================= Innenansicht (Deckel ab, von oben)
    panel(365, 30, 725, 310, TR('Innenansicht (Deckel abgenommen, von oben)'));
    el('rect', { x: 385, y: 62, width: 350, height: 222, rx: 10, fill: 'none', stroke: '#2f64c4', 'stroke-width': 1.4, 'stroke-dasharray': '6 4' }, g);
    function gearPath(cx, cy, r, z) {
      const h = 3.5; let d = '';
      for (let i = 0; i < z; i++) {
        const a0 = (i / z) * 2 * Math.PI, st = (2 * Math.PI) / z;
        const pts = [[r - h, a0], [r + h, a0 + st * 0.18], [r + h, a0 + st * 0.5], [r - h, a0 + st * 0.68]];
        pts.forEach((p, k) => { d += (i === 0 && k === 0 ? 'M' : 'L') + (cx + p[0] * Math.cos(p[1])).toFixed(1) + ' ' + (cy + p[0] * Math.sin(p[1])).toFixed(1); });
      }
      return d + 'Z';
    }
    function gear(cx, cy, r, z, fill, spokes) {
      const gg = el('g', {}, g);
      el('path', { d: gearPath(cx, cy, r, z), fill: fill, stroke: '#10151f', 'stroke-width': 1.1 }, gg);
      for (let k = 0; k < spokes; k++) {
        const a = (k / spokes) * 2 * Math.PI;
        el('path', { d: 'M' + cx + ' ' + cy + ' L' + (cx + (r - 7) * Math.cos(a)).toFixed(1) + ' ' + (cy + (r - 7) * Math.sin(a)).toFixed(1), stroke: '#10151f', 'stroke-width': 2, opacity: 0.55 }, gg);
      }
      el('circle', { cx: cx, cy: cy, r: 3.2, fill: '#10151f' }, gg);
      return gg;
    }
    const GY = 176, M1 = 435, M2 = M1 + 66, M3 = M2 + 65;
    // Motor (steht senkrecht, Ritzel oben auf der Welle)
    el('circle', { cx: M1, cy: GY, r: 31, fill: '#3a4358', stroke: '#8a93a6', 'stroke-width': 1.5 }, g);
    const motArc = el('path', { d: '', stroke: '#3ddc6a', 'stroke-width': 2.4, fill: 'none', 'marker-end': 'url(#smArr' + id + ')' }, g);
    const defs = el('defs', {}, g);
    const mk = el('marker', { id: 'smArr' + id, viewBox: '0 0 10 10', refX: 6, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto' }, defs);
    el('path', { d: 'M0 0 L10 5 L0 10 Z', fill: '#3ddc6a' }, mk);
    const g2 = gear(M2, GY, 50, 40, '#d9dee8', 4);
    const g2p = gear(M2, GY, 15, 12, '#c3cad8', 0);
    const g1 = gear(M1, GY, 12.5, 10, '#d4a72c', 0);
    const g3 = gear(M3, GY, 46, 36, '#9fb2d6', 3);
    // Abtriebsachse mit Hebel-Ansatz
    el('circle', { cx: M3, cy: GY, r: 7, fill: '#f1f3f7', stroke: '#10151f', 'stroke-width': 1.2 }, g);
    // Potentiometer auf der Abtriebsachse (darunter)
    const PX = 690, PYc = GY, PR = 27;
    el('path', { d: 'M' + M3 + ' ' + GY + ' H' + PX, stroke: '#9fb2d6', 'stroke-width': 1.4, 'stroke-dasharray': '3 4' }, g);
    el('circle', { cx: PX, cy: PYc, r: PR + 8, fill: '#1b2333', stroke: '#6c7890', 'stroke-width': 1.2 }, g);
    const trk0 = -20, trk1 = 200;
    el('path', { d: 'M' + (PX + PR * dirX(trk0)).toFixed(1) + ' ' + (PYc + PR * dirY(trk0)).toFixed(1) + ' A' + PR + ' ' + PR + ' 0 1 1 ' + (PX + PR * dirX(trk1)).toFixed(1) + ' ' + (PYc + PR * dirY(trk1)).toFixed(1), stroke: '#8b5a2b', 'stroke-width': 6, fill: 'none' }, g);
    text(g, PX + (PR + 2) * dirX(trk0) - 6, PYc + (PR + 2) * dirY(trk0) + 16, '0 V', 10, C_DIM, 600);
    text(g, PX + (PR + 2) * dirX(trk1) + 6, PYc + (PR + 2) * dirY(trk1) + 16, '5 V', 10, C_DIM, 600);
    const wiper = el('path', { d: 'M' + PX + ' ' + PYc + ' L' + (PX - PR - 4) + ' ' + PYc, stroke: C_IST, 'stroke-width': 3, 'stroke-linecap': 'round' }, g);
    el('circle', { cx: PX, cy: PYc, r: 4, fill: C_IST }, g);
    text(g, M1, 236, TR('Motor + Ritzel'), 11, C_DIM, 600);
    text(g, M2, 112, TR('Zwischenrad'), 11, C_DIM, 600);
    text(g, M3, 244, TR('Abtriebsrad'), 11, C_DIM, 600);
    text(g, PX, 236, TR('Potentiometer'), 11, C_DIM, 600);
    xn(text(g, PX, 250, TR('(gleiche Achse)'), 10, C_DIM, 400));
    xn(text(g, 410, 274, TR('Getriebe 1 : {0} (vereinfacht): Motor dreht {1}-mal so weit wie der Hebel', SM.ratio, SM.ratio), 11, C_DIM, 600, 'start'));
    const potTxt = text(g, PX, 112, '', 12, C_IST, 700);
    // Leitungen: Motor ← Elektronik (2 Adern), Poti → Elektronik, Signal → Elektronik
    const wA = el('path', { d: 'M' + (M1 - 30) + ' ' + (GY - 7) + ' H392 V318 H790', stroke: '#6c7890', 'stroke-width': 2, fill: 'none' }, g);
    const wB = el('path', { d: 'M' + (M1 - 30) + ' ' + (GY + 7) + ' H398 V306 H790', stroke: '#6c7890', 'stroke-width': 2, fill: 'none' }, g);
    const polA = text(g, 380, GY - 10, '', 14, C_TXT, 800);
    const polB = text(g, 380, GY + 22, '', 14, C_TXT, 800);
    el('path', { d: 'M' + (PX + PR + 8) + ' ' + PYc + ' H790', stroke: C_IST, 'stroke-width': 1.6, fill: 'none' }, g);
    el('path', { d: 'M760 60 V90 H790', stroke: '#ff9f2e', 'stroke-width': 1.6, fill: 'none' }, g);
    text(g, 756, 56, TR('Signal {0}', part.servo.signal), 10.5, '#ff9f2e', 600, 'end');
    // Regelelektronik
    const EX = 790, EW = 290;
    el('rect', { x: EX, y: 62, width: EW, height: 266, rx: 8, fill: '#16233a', stroke: '#2f64c4', 'stroke-width': 1.4 }, g);
    text(g, EX + EW / 2, 80, TR('Regelelektronik'), 13, '#bfe0ff', 700);
    text(g, EX + 12, 104, TR('Soll (aus der Pulsbreite)'), 11.5, C_DIM, 600, 'start');
    const eSoll = text(g, EX + EW - 12, 104, '', 14, C_SOLL, 800, 'end');
    text(g, EX + 12, 132, TR('Ist (vom Potentiometer)'), 11.5, C_DIM, 600, 'start');
    const eIst = text(g, EX + EW - 12, 132, '', 14, C_IST, 800, 'end');
    el('path', { d: 'M' + (EX + 12) + ' 144 H' + (EX + EW - 12), stroke: '#33405a', 'stroke-width': 1 }, g);
    text(g, EX + 12, 164, TR('Abweichung = Soll − Ist'), 11.5, C_DIM, 600, 'start');
    const eDiff = text(g, EX + EW - 12, 164, '', 14, C_TXT, 800, 'end');
    const eBox = el('rect', { x: EX + 12, y: 178, width: EW - 24, height: 54, rx: 6, fill: '#10151f', stroke: '#4a566c', 'stroke-width': 1.2 }, g);
    const eOut1 = text(g, EX + EW / 2, 200, '', 13.5, C_TXT, 800);
    const eOut2 = text(g, EX + EW / 2, 221, '', 11.5, C_DIM, 600);
    text(g, EX + 12, 256, TR('Motordrehzahl'), 11.5, C_DIM, 600, 'start');
    el('rect', { x: EX + 12, y: 264, width: EW - 24, height: 12, rx: 4, fill: '#10151f', stroke: '#4a566c' }, g);
    const eBar = el('rect', { x: EX + 12, y: 264, width: 0, height: 12, rx: 4, fill: '#3ddc6a' }, g);
    const eSpd = text(g, EX + EW - 12, 256, '', 11.5, C_TXT, 600, 'end');
    xn(text(g, EX + 12, 300, TR('große Abweichung → schnell,'), 10.5, C_DIM, 400, 'start'));
    xn(text(g, EX + 12, 315, TR('kleine → langsam, null → Motor steht'), 10.5, C_DIM, 400, 'start'));

    // ================= Funktionsweise
    panel(10, 350, 1080, 262, TR('Funktionsweise'));
    const meas = text(g, 120, 368, '', 13.5, C_IST, 700, 'start');
    // Pulsfolge (idealisiert aus gemessener Pulsbreite und Periode)
    const PX0 = 40, PPM = 11, PW = 45, YH = 410, YL = 450;
    [0, 20, 40].forEach((t) => {
      el('path', { d: 'M' + (PX0 + t * PPM) + ' ' + (YH - 12) + ' V' + (YL + 6), stroke: '#33405a', 'stroke-width': 1, 'stroke-dasharray': '3 3' }, g);
      text(g, PX0 + t * PPM, YL + 20, t + ' ms', 10.5, C_DIM, 600);
    });
    el('path', { d: 'M' + PX0 + ' ' + YL + ' H' + (PX0 + PW * PPM), stroke: '#33405a', 'stroke-width': 1 }, g);
    text(g, PX0 - 6, YH + 4, '1', 10.5, C_DIM, 600, 'end');
    text(g, PX0 - 6, YL + 4, '0', 10.5, C_DIM, 600, 'end');
    const pulseHl = el('rect', { x: PX0, y: YH, width: 0, height: YL - YH, fill: '#ff9f2e', opacity: 0.35 }, g);
    const pulsePath = el('path', { d: '', stroke: '#ff9f2e', 'stroke-width': 2, fill: 'none' }, g);
    const pwTxt = text(g, PX0, YH - 8, '', 12, '#ff9f2e', 700, 'start');
    const perArrow = el('path', { d: '', stroke: C_DIM, 'stroke-width': 1.2, fill: 'none' }, g);
    const perTxt = text(g, PX0, YL + 36, '', 11.5, C_DIM, 600);
    // Skala Pulsbreite → Sollwinkel
    const SX0 = 80, SPM = 220, SY = 548;
    text(g, 22, 500, TR('Pulsbreite → Sollwinkel'), 12, C_TXT, 700, 'start');
    el('path', { d: 'M' + (SX0 - 30) + ' ' + SY + ' H' + (SX0 + 2 * SPM + 30), stroke: '#6c7890', 'stroke-width': 2 }, g);
    el('path', { d: 'M' + SX0 + ' ' + SY + ' H' + (SX0 + 2 * SPM), stroke: C_SOLL, 'stroke-width': 4, opacity: 0.5 }, g);
    [0.5, 1.0, 1.5, 2.0, 2.5].forEach((ms) => {
      const x = SX0 + (ms - SM.minMs) * SPM;
      el('path', { d: 'M' + x + ' ' + (SY - 6) + ' V' + (SY + 6), stroke: '#9aa7bd', 'stroke-width': 1.4 }, g);
      text(g, x, SY - 19, smf(ms, 1) + ' ms', 11, '#ff9f2e', 600);
      text(g, x, SY + 22, Math.round((ms - SM.minMs) / (SM.maxMs - SM.minMs) * 180) + '°', 11, C_SOLL, 700);
    });
    const sMark = el('path', { d: '', fill: '#ff9f2e', stroke: '#10151f', 'stroke-width': 1 }, g);
    const sCap = text(g, 22, 598, '', 11, C_DIM, 400, 'start');
    // Merktabelle
    const TBX = 610, TBW = 465, TBY = 378, RH = 30;
    const cols = [[TR('Pulsbreite'), 0], [TR('Tastgrad'), 110], [TR('Winkel'), 210], [TR('analogWrite (16 Bit)'), 300]];
    cols.forEach((c) => text(g, TBX + 14 + c[1], TBY + 18, c[0], 11.5, C_DIM, 700, 'start'));
    const rowsMs = [0.5, 1.0, 1.5, 2.0, 2.5];
    const rowBg = rowsMs.map((ms, i) => el('rect', { x: TBX, y: TBY + 26 + i * RH, width: TBW, height: RH - 3, rx: 4, fill: '#10151f', stroke: '#26304a' }, g));
    rowsMs.forEach((ms, i) => {
      const y = TBY + 26 + i * RH + 18, duty = ms / SM.periodMs;
      text(g, TBX + 14, y, smf(ms, 1) + ' ms', 12.5, C_TXT, 600, 'start');
      text(g, TBX + 124, y, smf(duty * 100, 1) + ' %', 12.5, C_TXT, 600, 'start');
      text(g, TBX + 224, y, Math.round((ms - SM.minMs) / (SM.maxMs - SM.minMs) * 180) + '°', 12.5, C_SOLL, 700, 'start');
      text(g, TBX + 314, y, String(Math.round(duty * 65535)), 12.5, C_TXT, 600, 'start');
    });
    xn(text(g, TBX, TBY + 26 + 5 * RH + 14, TR('Periode 20 ms (50 Hz) · Tastgrad = Pulsbreite / Periode · analogWrite-Wert = Tastgrad · 65 535'), 10.5, C_DIM, 400, 'start'));

    const ui = $('scene-ui');
    ui.textContent = '';
    ui.hidden = true;

    function update(out, s) {
      const sc = s && s.scene && s.scene.id === 'servomotor' ? s.scene : null;
      const a = sc ? sc.angle : SM.startDeg;
      rot(horn, a, HX, HY);
      // Zahnräder: Abtrieb +a, Zwischenrad −a·3, Ritzel/Motor +a·12 (im Uhrzeigersinn positiv)
      rot(g3, a, M3, GY);
      rot(g2, -a * SM.ratio / 4, M2, GY); rot(g2p, -a * SM.ratio / 4, M2, GY);
      rot(g1, (a * SM.ratio) % 360, M1, GY);
      wiper.setAttribute('d', 'M' + PX + ' ' + PYc + ' L' + (PX + (PR + 4) * dirX(a)).toFixed(1) + ' ' + (PYc + (PR + 4) * dirY(a)).toFixed(1));
      istA.textContent = TR('Ist {0}°', Math.round(a));
      eIst.textContent = Math.round(a) + '° · ' + smf(a / 180 * SM.potV, 2) + ' V';
      potTxt.textContent = 'U = ' + smf(a / 180 * SM.potV, 2) + ' V';
      const tgt = sc ? sc.targetDeg : null;
      if (tgt === null) {
        sollLine.setAttribute('d', ''); sollTri.setAttribute('d', '');
        sollA.textContent = TR('Soll: –'); eSoll.textContent = '–'; eDiff.textContent = '–';
      } else {
        sollLine.setAttribute('d', 'M' + HX + ' ' + HY + ' L' + (HX + (R - 4) * dirX(tgt)).toFixed(1) + ' ' + (HY + (R - 4) * dirY(tgt)).toFixed(1));
        const tx = HX + (R - 1) * dirX(tgt), ty = HY + (R - 1) * dirY(tgt), nx = -dirX(tgt), ny = -dirY(tgt);
        sollTri.setAttribute('d', 'M' + tx.toFixed(1) + ' ' + ty.toFixed(1) + ' L' + (tx + 10 * nx - 5 * ny).toFixed(1) + ' ' + (ty + 10 * ny + 5 * nx).toFixed(1) + ' L' + (tx + 10 * nx + 5 * ny).toFixed(1) + ' ' + (ty + 10 * ny - 5 * nx).toFixed(1) + ' Z');
        sollA.textContent = TR('Soll {0}°', Math.round(tgt));
        eSoll.textContent = Math.round(tgt) + '°';
        const d = Math.round(tgt) - Math.round(a);
        eDiff.textContent = (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(d) + '°';
      }
      const spd = sc ? sc.speed : 0, on = !!(sc && sc.powered);
      const k = Math.min(1, Math.abs(spd) / SM.maxSpeed);
      eBar.setAttribute('width', ((EW - 24) * k).toFixed(1));
      eSpd.textContent = spd === 0 ? TR('steht') : Math.round(k * 100) + ' %';
      let o1, o2, oc;
      if (!sc) { o1 = TR('Keine Firmware'); o2 = TR('ELF laden und ▶ Start drücken'); oc = C_SOLL; }
      else if (!on) { o1 = TR('Regelung aus – Motor stromlos'); o2 = tgt === null ? TR('noch kein erkannter Puls') : TR('keine erkannten Pulse mehr'); oc = C_WARN; }
      else if (spd > 0) { o1 = TR('Motor dreht → Winkel wird größer'); o2 = TR('Abweichung positiv'); oc = '#3ddc6a'; }
      else if (spd < 0) { o1 = TR('Motor dreht → Winkel wird kleiner'); o2 = TR('Abweichung negativ (Strom umgepolt)'); oc = '#3ddc6a'; }
      else { o1 = TR('Motor steht'); o2 = TR('Soll = Ist erreicht'); oc = C_TXT; }
      eOut1.textContent = o1; eOut1.setAttribute('fill', oc); eOut2.textContent = o2;
      eBox.setAttribute('stroke', oc === C_TXT ? '#4a566c' : oc);
      // Motoranschlüsse: Polung je Drehrichtung
      const live = spd !== 0;
      wA.setAttribute('stroke', live ? (spd > 0 ? '#e5484d' : '#5b8cff') : '#6c7890');
      wB.setAttribute('stroke', live ? (spd > 0 ? '#5b8cff' : '#e5484d') : '#6c7890');
      polA.textContent = live ? (spd > 0 ? '+' : '−') : '';
      polB.textContent = live ? (spd > 0 ? '−' : '+') : '';
      if (live) {
        const r = 38, a0 = spd > 0 ? -150 : -30, a1 = spd > 0 ? -30 : -150, sw = spd > 0 ? 1 : 0;
        const p = (deg) => (M1 + r * Math.cos(deg * Math.PI / 180)).toFixed(1) + ' ' + (GY + r * Math.sin(deg * Math.PI / 180)).toFixed(1);
        motArc.setAttribute('d', 'M' + p(a0) + ' A' + r + ' ' + r + ' 0 0 ' + sw + ' ' + p(a1));
      } else motArc.setAttribute('d', '');
      // Messzeile und Pulsfolge
      const pu = sc ? sc.pulse : null;
      if (!sc) { meas.textContent = TR('Keine Firmware: ELF laden und ▶ Start drücken'); meas.setAttribute('fill', C_SOLL); }
      else if (pu.widthMs === null) { meas.textContent = TR('Servo: keine Pulse an {0}', part.servo.signal); meas.setAttribute('fill', C_WARN); }
      else {
        const per = pu.periodMs === null ? '–' : smf(pu.periodMs, pu.periodMs < 5 ? 2 : 1) + ' ms';
        meas.textContent = TR('Servo: Puls {0} ms · Periode {1}{2}{3}', smf(pu.widthMs, 2), per, pu.recognized ? TR(' → Soll {0}°', Math.round(tgt)) : TR(' – nicht erkannt'), pu.active ? '' : TR(' · Pulse fehlen'));
        meas.setAttribute('fill', pu.recognized && pu.active ? C_IST : C_WARN);
      }
      let d = '';
      const w = pu && pu.widthMs !== null ? pu.widthMs : null, per = pu && pu.periodMs !== null ? pu.periodMs : null;
      if (w !== null) {
        const n = per && per > 0.05 ? Math.min(300, Math.ceil(PW / per)) : 1;
        d = 'M' + PX0 + ' ' + YL;
        for (let i = 0; i < n; i++) {
          const t0 = i * (per || 0), t1 = Math.min(PW, t0 + w);
          if (t0 >= PW) break;
          d += ' V' + YH + ' H' + (PX0 + t1 * PPM).toFixed(1) + ' V' + YL;
          const nx = i + 1 < n && per ? Math.min(PW, (i + 1) * per) : PW;
          d += ' H' + (PX0 + nx * PPM).toFixed(1);
        }
        pulseHl.setAttribute('width', (Math.min(PW, w) * PPM).toFixed(1));
        pwTxt.textContent = TR('Pulsbreite {0} ms', smf(w, 2));
        if (per && per <= PW && per >= 3) {
          const y = YL + 8;
          perArrow.setAttribute('d', 'M' + PX0 + ' ' + y + ' H' + (PX0 + per * PPM).toFixed(1) + ' M' + (PX0 + 5) + ' ' + (y - 3) + ' L' + PX0 + ' ' + y + ' L' + (PX0 + 5) + ' ' + (y + 3) + ' M' + (PX0 + per * PPM - 5).toFixed(1) + ' ' + (y - 3) + ' L' + (PX0 + per * PPM).toFixed(1) + ' ' + y + ' L' + (PX0 + per * PPM - 5).toFixed(1) + ' ' + (y + 3));
        } else perArrow.setAttribute('d', '');
        perTxt.setAttribute('x', (PX0 + PW * PPM / 2).toFixed(1));
        perTxt.textContent = per ? TR('Periode {0} ms ({1} Hz) · Tastgrad {2} %', smf(per, per < 5 ? 2 : 1), smf(1000 / per, 0), smf(w / per * 100, 1)) : '';
        const mx = Math.max(SX0 - 30, Math.min(SX0 + 2 * SPM + 30, SX0 + (w - SM.minMs) * SPM));
        sMark.setAttribute('d', 'M' + mx.toFixed(1) + ' ' + (SY - 2) + ' l-7 -13 h14 Z');
        sMark.setAttribute('fill', pu.recognized ? '#ff9f2e' : C_WARN);
        sCap.textContent = pu.recognized
          ? TR('Puls {0} ms → Soll {1}° (0,5 ms = 0° … 2,5 ms = 180°, dazwischen gleichmäßig)', smf(w, 2), Math.round(tgt))
          : w < SM.acceptMinMs ? TR('Puls {0} ms: zu kurz – der Servo erkennt ihn nicht (erkannt: {1} … {2} ms)', smf(w, 2), smf(SM.acceptMinMs, 1), smf(SM.acceptMaxMs, 1)) : TR('Puls {0} ms: zu lang – der Servo erkennt ihn nicht (erkannt: {1} … {2} ms)', smf(w, 2), smf(SM.acceptMinMs, 1), smf(SM.acceptMaxMs, 1));
      } else {
        pulseHl.setAttribute('width', 0); pwTxt.textContent = ''; perArrow.setAttribute('d', ''); perTxt.textContent = '';
        sMark.setAttribute('d', ''); sCap.textContent = '';
      }
      pulsePath.setAttribute('d', d);
      // passende Zeile der Merktabelle hervorheben
      rowBg.forEach((r, i) => {
        const hit = w !== null && pu.recognized && Math.abs(w - rowsMs[i]) < 0.05;
        r.setAttribute('fill', hit ? '#2a2410' : '#10151f');
        r.setAttribute('stroke', hit ? C_SOLL : '#26304a');
      });
    }
    return { update: update, init() { post('scene', { id: 'servomotor' }); } };
  }
`;

/** Konstanten für das Skript (über DATA.servomotor) */
export const SERVOMOTOR_DATA = {
  ratio: SERVOMOTOR.ratio, minMs: SERVOMOTOR.minMs, maxMs: SERVOMOTOR.maxMs, periodMs: SERVOMOTOR.periodMs,
  acceptMinMs: SERVOMOTOR.acceptMinMs, acceptMaxMs: SERVOMOTOR.acceptMaxMs, maxSpeed: SERVOMOTOR.maxSpeed,
  potV: SERVOMOTOR.potV, startDeg: SERVOMOTOR.startDeg,
};
