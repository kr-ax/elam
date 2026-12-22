/**
 * Schrittmotor mit H-Brücke unter „Sketch → Lernsituation“ (seit 0.11.0): links die vier Pin-Schilder IN1 … IN4 mit
 * Pegel, in der Mitte der Treiber mit zwei H-Brücken (je 4 Transistoren, leitend = grün, Stromweg farbig mit
 * Pfeilen), rechts der Motor mit Stator (Spulen A oben/unten, B rechts/links, Pole N/S je Stromrichtung) und
 * Rotor (Dauermagnet). Darunter Winkel, Schrittzähler, Hinweis bei Schrittverlust und die Vollschritt-Folge.
 * Darstellung NUR aus dem Snapshot (`scene.id === 'stepper'`); keine Animation in Wandzeit. Keine Auswertung.
 * Bedienleiste: Knopf „Nächster Schritt“ (seit 0.12.1, sceneCmd 'nextStep').
 * Das Skript darf weder Backticks noch Dollar-Klammer-Ausdrücke enthalten (Template-String in webview.ts).
 */
export const STEPPER_JS = String.raw`
  // ---------- Schrittmotor mit H-Brücke ----------
  function drawStepper(g, part, id) {
    const C_TXT = '#e8edf5', C_DIM = '#9aa7bd', C_ON = '#3ddc6a', C_HI = '#ffcf5a', C_WARN = '#ff8a5a';
    const COL = { A: '#ff9f2e', B: '#5fd4e0' };
    const stf = (x, d) => x.toFixed(d).replace('.', DEC);
    text(g, 550, 18, TR(part.label), 18, C_TXT, 600);
    const defs = el('defs', {}, g);
    ['A', 'B'].forEach((k) => {
      const m = el('marker', { id: 'stArr' + k + id, viewBox: '0 0 10 10', refX: 5, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto' }, defs);
      el('path', { d: 'M0 0 L10 5 L0 10 Z', fill: COL[k] }, m);
    });
    // Treiber-Rahmen
    el('rect', { x: 188, y: 28, width: 420, height: 482, rx: 10, fill: '#121927', stroke: '#33405a', 'stroke-width': 1.4, 'stroke-dasharray': '6 4' }, g);
    text(g, 200, 46, TR('Treiber: zwei H-Brücken'), 12.5, C_DIM, 700, 'start');
    el('circle', { cx: 486, cy: 42, r: 3.6, fill: '#121927', stroke: '#9aa7bd', 'stroke-width': 1.5 }, g);
    xn(text(g, 494, 46, TR('= invertierter Eingang'), 10.5, C_DIM, 600, 'start'));

    const XL = 275, XR = 545, XM = (XL + XR) / 2;
    const bridges = [];
    function bridge(k, y0, pinL, pinR, nameL, nameR) {
      const b = { k: k };
      // Schienen
      el('path', { d: 'M' + XL + ' ' + (y0 + 20) + ' H' + XR, stroke: '#e5484d', 'stroke-width': 2.2 }, g);
      el('path', { d: 'M' + XL + ' ' + (y0 + 190) + ' H' + XR, stroke: '#6c7890', 'stroke-width': 2.2 }, g);
      text(g, XM, y0 + 14, TR('+U (Motorspannung)'), 10.5, '#ff7a7d', 600);
      text(g, XM, y0 + 184, '0 V (GND)', 10.5, C_DIM, 600);
      // senkrechte Leitungen beider Halbbrücken
      [XL, XR].forEach((x) => el('path', { d: 'M' + x + ' ' + (y0 + 20) + ' V' + (y0 + 40) + ' M' + x + ' ' + (y0 + 80) + ' V' + (y0 + 125) + ' M' + x + ' ' + (y0 + 165) + ' V' + (y0 + 190), stroke: '#6c7890', 'stroke-width': 1.6 }, g));
      // Spule zwischen den Mittelpunkten
      const cy = y0 + 105;
      el('path', { d: 'M' + XL + ' ' + cy + ' H' + (XM - 50) + ' M' + (XM + 50) + ' ' + cy + ' H' + XR, stroke: '#6c7890', 'stroke-width': 1.6 }, g);
      let cd = 'M' + (XM - 50) + ' ' + cy;
      for (let i = 0; i < 5; i++) cd += ' a10 10 0 0 1 20 0';
      b.coil = el('path', { d: cd, stroke: COL[k], 'stroke-width': 2.4, fill: 'none', opacity: 0.45 }, g);
      [XL, XR].forEach((x) => el('circle', { cx: x, cy: cy, r: 3.5, fill: '#9aa7bd' }, g));
      text(g, XM, cy + 24, TR('Spule {0} (im Motor)', k), 11.5, COL[k], 700);
      b.cur = text(g, XM, cy + 42, '', 11, C_DIM, 600);
      // Stromweg (über den Leitungen)
      b.path = el('path', { d: '', stroke: COL[k], 'stroke-width': 4, fill: 'none', opacity: 0.9, 'stroke-linejoin': 'round' }, g);
      b.arrows = [0, 1, 2].map(() => el('path', { d: '', stroke: COL[k], 'stroke-width': 2, fill: 'none', 'marker-end': 'url(#stArr' + k + id + ')' }, g));
      // Transistoren: oben links T1, unten links T2, oben rechts T3, unten rechts T4
      // MOSFET-Symbol (n-Kanal, Anreicherung, vereinfacht): Drain oben, Source unten, Kanal aus drei Strichen
      // (gesperrt) bzw. durchgehend (leitend), Gate auf der Außenseite; inv = invertierter Eingang (Kreis am Gate).
      function tr(x, y, label, gateLeft, inv) {
        const sd = gateLeft ? -1 : 1, xc = x + sd * 12, xg = xc + sd * 7;
        const bg = el('rect', { x: Math.min(x, xg) - 5, y: y + 2, width: Math.abs(x - xg) + 10, height: 36, rx: 5, fill: '#1d4a2c', opacity: 0 }, g);
        const st = { stroke: '#9aa7bd', 'stroke-width': 1.6, fill: 'none' };
        el('path', Object.assign({ d: 'M' + x + ' ' + y + ' V' + (y + 11) + ' H' + xc + ' M' + xc + ' ' + (y + 29) + ' H' + x + ' V' + (y + 40) + ' M' + x + ' ' + (y + 20) + ' V' + (y + 29) }, st), g);
        // Pfeil zum Kanal (n-Kanal)
        el('path', { d: 'M' + x + ' ' + (y + 20) + ' H' + (xc - sd * 4) + ' M' + (xc - sd * 1) + ' ' + (y + 20) + ' l' + (-sd * 5) + ' -3.5 v7 Z', stroke: '#9aa7bd', 'stroke-width': 1.4, fill: '#9aa7bd' }, g);
        const seg = [[y + 8, y + 14], [y + 17, y + 23], [y + 26, y + 32]].map((q) => el('path', { d: 'M' + xc + ' ' + q[0] + ' V' + q[1], stroke: '#9aa7bd', 'stroke-width': 2.4 }, g));
        const solid = el('path', { d: 'M' + xc + ' ' + (y + 8) + ' V' + (y + 32), stroke: C_ON, 'stroke-width': 2.6, opacity: 0 }, g);
        el('path', { d: 'M' + xg + ' ' + (y + 9) + ' V' + (y + 31), stroke: '#9aa7bd', 'stroke-width': 2 }, g);
        const bub = inv ? el('circle', { cx: xg + sd * 4, cy: y + 20, r: 3.6, fill: '#121927', stroke: '#6c7890', 'stroke-width': 1.5 }, g) : null;
        text(g, gateLeft ? x - 24 : x + 24, y + 40, label, 11, C_DIM, 700, gateLeft ? 'end' : 'start');
        return { bg: bg, seg: seg, solid: solid, bub: bub, x: x, y: y, xc: xc, gate: xg + sd * (inv ? 7.6 : 0) };
      }
      b.t = [tr(XL, y0 + 40, 'T1', true, false), tr(XL, y0 + 125, 'T2', true, true), tr(XR, y0 + 40, 'T3', false, false), tr(XR, y0 + 125, 'T4', false, true)];
      // Ansteuerung: linker Eingang an Bus links, rechter Eingang unten herum an Bus rechts
      const busL = XL - 42, busR = XR + 42;
      b.wl = el('path', { d: 'M131 ' + (y0 + 60) + ' H' + busL + ' M' + busL + ' ' + (y0 + 60) + ' V' + (y0 + 145) + ' M' + busL + ' ' + (y0 + 60) + ' H' + b.t[0].gate + ' M' + busL + ' ' + (y0 + 145) + ' H' + b.t[1].gate, stroke: '#6c7890', 'stroke-width': 1.6, fill: 'none' }, g);
      b.wr = el('path', { d: 'M131 ' + (y0 + 215) + ' H' + busR + ' V' + (y0 + 60) + ' M' + busR + ' ' + (y0 + 60) + ' H' + b.t[2].gate + ' M' + busR + ' ' + (y0 + 145) + ' H' + b.t[3].gate, stroke: '#6c7890', 'stroke-width': 1.6, fill: 'none' }, g);
      pinTag(g, 75, y0 + 37, pinL.signal, nameL, C_TXT);
      pinTag(g, 75, y0 + 192, pinR.signal, nameR, C_TXT);
      b.lvL = text(g, 140, y0 + 54, '', 11.5, C_DIM, 700, 'start');
      b.lvR = text(g, 140, y0 + 209, '', 11.5, C_DIM, 700, 'start');
      b.y0 = y0;
      bridges.push(b);
    }
    bridge('A', 46, part.in1, part.in2, 'IN1', 'IN2');
    bridge('B', 280, part.in3, part.in4, 'IN3', 'IN4');

    // ================= Motor
    const MX = 850, MY = 200, RO = 138, RI = 116, RS = 62, RR = 50;
    el('rect', { x: 625, y: 28, width: 465, height: 482, rx: 10, fill: '#121927', stroke: '#33405a', 'stroke-width': 1.2 }, g);
    text(g, 637, 46, TR('Schrittmotor (aufgeschnitten)'), 12.5, C_DIM, 700, 'start');
    el('circle', { cx: MX, cy: MY, r: (RO + RI) / 2, fill: 'none', stroke: '#4a566c', 'stroke-width': RO - RI }, g);
    // Pole: 0 oben (A), 90 rechts (B), 180 unten (A), 270 links (B)
    const poles = [0, 90, 180, 270].map((a) => {
      const k = a % 180 === 0 ? 'A' : 'B';
      const gg = el('g', { transform: 'rotate(' + a + ' ' + MX + ' ' + MY + ')' }, g);
      el('rect', { x: MX - 17, y: MY - RI - 2, width: 34, height: RI - RS + 2, fill: '#5a6478', stroke: '#10151f', 'stroke-width': 1 }, gg);
      el('rect', { x: MX - 26, y: MY - RS - 4, width: 52, height: 8, rx: 2, fill: '#5a6478', stroke: '#10151f', 'stroke-width': 1 }, gg);
      const wind = [];
      for (let i = 0; i < 5; i++) wind.push(el('rect', { x: MX - 23, y: MY - RI + 6 + i * 8, width: 46, height: 5, rx: 2, fill: COL[k], opacity: 0.3 }, gg));
      const rad = (RS + RI) / 2, dx = Math.sin(a * Math.PI / 180), dy = -Math.cos(a * Math.PI / 180);
      const lt = text(g, MX + dx * (RO + 18), MY + dy * (RO + 18) + 6, '', 17, C_TXT, 800);
      return { a: a, k: k, wind: wind, lt: lt };
    });
    text(g, MX - 30, MY - RO - 6, TR('Spule A'), 11, COL.A, 700, 'end');
    text(g, MX + RO + 10, MY - 26, TR('Spule B'), 11, COL.B, 700, 'start');
    // Feldrichtung
    const fieldLine = el('path', { d: '', stroke: C_HI, 'stroke-width': 1.6, 'stroke-dasharray': '5 4', fill: 'none' }, g);
    // Rotor (Dauermagnet): Nordpol rot nach oben bei 0°
    const rotor = el('g', {}, g);
    el('path', { d: 'M' + (MX - RR) + ' ' + MY + ' A' + RR + ' ' + RR + ' 0 0 1 ' + (MX + RR) + ' ' + MY + ' Z', fill: '#e5484d', stroke: '#10151f', 'stroke-width': 1.2 }, rotor);
    el('path', { d: 'M' + (MX - RR) + ' ' + MY + ' A' + RR + ' ' + RR + ' 0 0 0 ' + (MX + RR) + ' ' + MY + ' Z', fill: '#3b6fe0', stroke: '#10151f', 'stroke-width': 1.2 }, rotor);
    el('circle', { cx: MX, cy: MY, r: 5, fill: '#10151f' }, g);
    const rN = text(g, MX, MY, 'N', 18, '#ffffff', 800), rS = text(g, MX, MY, 'S', 18, '#ffffff', 800);
    const angTxt = text(g, 637, 382, '', 15, C_TXT, 800, 'start');
    const stepTxt = text(g, 637, 402, '', 12.5, C_TXT, 600, 'start');
    const warnTxt = text(g, 637, 420, '', 12, C_WARN, 700, 'start');
    // Vollschritt-Folge
    text(g, 637, 444, TR('Vollschritt-Folge'), 11.5, C_DIM, 700, 'start');
    const CX = [790, 825, 860, 895];
    ['IN1', 'IN2', 'IN3', 'IN4'].forEach((h, k) => text(g, CX[k], 444, h, 11.5, C_DIM, 700));
    const SEQ = [['1', '1 0 0 0', 'A+ → 0°'], ['2', '0 0 1 0', 'B+ → 90°'], ['3', '0 1 0 0', 'A− → 180°'], ['4', '0 0 0 1', 'B− → 270°']];
    const seqBg = SEQ.map((r, i) => {
      const y = 450 + i * 14;
      const bg = el('rect', { x: 633, y: y, width: 380, height: 13, rx: 3, fill: 'none' }, g);
      text(g, 650, y + 10.5, r[0], 11, C_TXT, 600, 'start');
      r[1].split(' ').forEach((d, k) => text(g, CX[k], y + 10.5, d, 11, d === '1' ? C_HI : C_TXT, 700));
      text(g, 930, y + 10.5, r[2], 11, C_DIM, 600, 'start');
      return bg;
    });
    xn(text(g, 1080, 46, TR('Modell: 4 Schritte je Umdrehung'), 10.5, C_DIM, 400, 'end'));
    xn(text(g, 1080, 61, TR('echte Motoren: 200 Schritte (1,8°)'), 10.5, C_DIM, 400, 'end'));

    // Bedienleiste (seit 0.12.1): „Nächster Schritt“ läuft bis zur nächsten Änderung der Spulenströme und hält
    // kurz danach an (Rotor steht), damit sich Stromwege und Transistoren in Ruhe ansehen lassen.
    const ui = $('scene-ui');
    ui.textContent = '';
    ui.hidden = false;
    const bar = document.createElement('div'); bar.className = 'xbar';
    const bStep = document.createElement('button'); bStep.id = 'st-next'; bStep.textContent = TR('Nächster Schritt ⏭');
    bStep.title = TR('Simulation läuft bis zum nächsten Schritt (die Spulenströme ändern sich) und hält dann an.');
    bStep.onclick = () => post('sceneCmd', 'nextStep');
    const stHint = document.createElement('span'); stHint.className = 'xhint';
    stHint.textContent = TR('läuft bis zum nächsten Schritt und hält dann an');
    bar.appendChild(bStep); bar.appendChild(stHint);
    ui.appendChild(bar);

    const lvText = (v) => (v ? 'HIGH' : 'LOW');
    function update(out, s) {
      const sc = s && s.scene && s.scene.id === 'stepper' ? s.scene : null;
      const inp = sc ? sc.inputs : { IN1: false, IN2: false, IN3: false, IN4: false };
      [['IN1', 'IN2', sc ? sc.coilA : 0], ['IN3', 'IN4', sc ? sc.coilB : 0]].forEach((q, i) => {
        const b = bridges[i], L = inp[q[0]], R = inp[q[1]], c = q[2], y0 = b.y0;
        b.lvL.textContent = sc ? q[0] + ' = ' + (L ? 1 : 0) : ''; b.lvL.setAttribute('fill', L ? C_HI : C_DIM);
        b.lvR.textContent = sc ? q[1] + ' = ' + (R ? 1 : 0) : ''; b.lvR.setAttribute('fill', R ? C_HI : C_DIM);
        b.wl.setAttribute('stroke', sc && L ? C_HI : '#6c7890');
        b.wr.setAttribute('stroke', sc && R ? C_HI : '#6c7890');
        // leitend: T1 = IN links HIGH, T2 = links LOW, T3 = rechts HIGH, T4 = rechts LOW
        const on = sc ? [L, !L, R, !R] : [false, false, false, false];
        b.t.forEach((t, j) => {
          t.bg.setAttribute('opacity', on[j] ? 0.4 : 0);
          t.solid.setAttribute('opacity', on[j] ? 1 : 0);
          t.seg.forEach((e) => e.setAttribute('opacity', on[j] ? 0 : 1));
          if (t.bub) t.bub.setAttribute('stroke', sc && (j < 2 ? L : R) ? C_HI : '#6c7890');
        });
        const cy = y0 + 105, top = y0 + 20, bot = y0 + 190;
        if (c !== 0) {
          const xs = c > 0 ? XL : XR, xe = c > 0 ? XR : XL;
          const tu = b.t[c > 0 ? 0 : 2], tl = b.t[c > 0 ? 3 : 1];   // oberer Transistor der HIGH-Seite, unterer der LOW-Seite
          const via = (t) => ' V' + (t.y + 11) + ' H' + t.xc + ' V' + (t.y + 29) + ' H' + t.x;
          b.path.setAttribute('d', 'M' + xs + ' ' + top + via(tu) + ' V' + cy + ' H' + xe + via(tl) + ' V' + bot);
          const ins = c > 0 ? 10 : -10;
          b.arrows[0].setAttribute('d', 'M' + (xs + ins) + ' ' + (y0 + 87) + ' V' + (y0 + 93));
          b.arrows[1].setAttribute('d', 'M' + (XM - c * 4) + ' ' + (cy - 14) + ' H' + (XM + c * 4));
          b.arrows[2].setAttribute('d', 'M' + (xe - ins) + ' ' + (y0 + 171) + ' V' + (y0 + 177));
          b.coil.setAttribute('opacity', 1);
          b.cur.textContent = c > 0 ? TR('Strom von links nach rechts ({0}+)', b.k) : TR('Strom von rechts nach links ({0}−)', b.k);
          b.cur.setAttribute('fill', COL[b.k]);
        } else {
          b.path.setAttribute('d', ''); b.arrows.forEach((a) => a.setAttribute('d', ''));
          b.coil.setAttribute('opacity', 0.45);
          b.cur.textContent = sc ? TR('kein Strom ({0} = {1} = {2})', q[0], q[1], L ? 1 : 0) : '';
          b.cur.setAttribute('fill', C_DIM);
        }
      });
      // Stator: Pole je Strom. Plus-Strom zieht den Nordpol des Rotors zu 0° (A) bzw. 90° (B) → dort Südpol.
      const cA = sc ? sc.coilA : 0, cB = sc ? sc.coilB : 0;
      poles.forEach((p) => {
        const c = p.k === 'A' ? cA : cB;
        p.wind.forEach((w) => w.setAttribute('opacity', c ? 1 : 0.3));
        if (!c) { p.lt.textContent = ''; return; }
        const towardPlus = p.a === 0 || p.a === 90;
        const south = (c > 0) === towardPlus;
        p.lt.textContent = south ? 'S' : 'N';
        p.lt.setAttribute('fill', south ? '#6f9bff' : '#ff6b6f');
      });
      const rot = sc ? sc.rotor : 0;
      rotor.setAttribute('transform', 'rotate(' + rot.toFixed(2) + ' ' + MX + ' ' + MY + ')');
      const rr = rot * Math.PI / 180, sx = 27 * Math.sin(rr), sy = -27 * Math.cos(rr);
      rN.setAttribute('x', (MX + sx).toFixed(1)); rN.setAttribute('y', (MY + sy + 6).toFixed(1));
      rS.setAttribute('x', (MX - sx).toFixed(1)); rS.setAttribute('y', (MY - sy + 6).toFixed(1));
      if (sc && sc.field !== null) {
        const r = sc.field * Math.PI / 180;
        fieldLine.setAttribute('d', 'M' + MX + ' ' + MY + ' L' + (MX + 104 * Math.sin(r)).toFixed(1) + ' ' + (MY - 104 * Math.cos(r)).toFixed(1));
      } else fieldLine.setAttribute('d', '');
      const norm = ((rot % 360) + 360) % 360;
      if (!sc) {
        angTxt.textContent = TR('Keine Firmware: ELF laden und ▶ Start drücken'); angTxt.setAttribute('fill', C_HI);
        stepTxt.textContent = ''; warnTxt.textContent = '';
      } else {
        angTxt.setAttribute('fill', C_TXT);
        angTxt.textContent = TR('Rotor {0}°{1} · {2} Umdrehungen', stf(norm, 0), sc.moving ? TR(' (dreht)') : '', stf(rot / 360, 2));
        const st = Math.abs(sc.steps - Math.round(sc.steps)) < 1e-6 ? String(Math.round(sc.steps)) : stf(sc.steps, 1);
        stepTxt.textContent = TR('Schritte (Ansteuerung): {0}{1}', st, sc.field === null ? TR(' · Spulen stromlos') : TR(' · Feld {0}° (gestrichelt)', stf(sc.field, 0)));
        warnTxt.textContent = sc.lost ? (Math.abs(sc.lost) === 1 ? TR('⚠ 1 Schritt verloren (seit Start) – Schritte zu schnell?') : TR('⚠ {0} Schritte verloren (seit Start) – Schritte zu schnell?', Math.abs(sc.lost))) : '';
      }
      const key = (inp.IN1 ? 1 : 0) + '' + (inp.IN2 ? 1 : 0) + (inp.IN3 ? 1 : 0) + (inp.IN4 ? 1 : 0);
      SEQ.forEach((r, i) => {
        const hit = !!sc && r[1].split(' ').join('') === key;
        seqBg[i].setAttribute('fill', hit ? '#2a2410' : 'none');
        seqBg[i].setAttribute('stroke', hit ? C_HI : 'none');
      });
    }
    return { update: update, init() { post('scene', { id: 'stepper' }); } };
  }
`;
