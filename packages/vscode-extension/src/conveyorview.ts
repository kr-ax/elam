/**
 * Flaschen-Förderband unter „Sketch → Lernsituation“ (seit 0.9.0): Zeichnung (Band, Rollen, Flaschen, Motor, Lampe,
 * Taster, Messanzeigen), Bedienleiste und Prüfliste. Die Darstellung folgt NUR dem Snapshot (`SimSnapshot.scene`,
 * `id: 'conveyor'`); keine eigene Animation in Wandzeit (Pause, Zeitlupe, Einzelschritt stimmen).
 *
 * Maßstab: Band, Flaschenabstand und Flaschenlage haben EINEN Maßstab (CV_K px je m).
 * Das Skript darf weder Backticks noch Dollar-Klammer-Ausdrücke enthalten (Template-String in webview.ts).
 */

export const CONVEYOR_CSS = String.raw`
  .cvchecks { border: 1px solid var(--vscode-panel-border, #444); border-left-width: 4px; border-left-color: #4aa3ff; border-radius: 6px; padding: 6px 10px; }
`;

export const CONVEYOR_JS = String.raw`
  // ---------- Flaschen-Förderband ----------
  const CV = DATA.conveyor;
  const CV_X0 = 400, CV_K = 280;                 // Bandanfang (px) und Maßstab (px je m): 2,0 m = 560 px
  const CV_X1 = CV_X0 + CV.bandM * CV_K;
  const CV_TOP = 236;                            // Bandoberkante
  const CV_R = 0.05 * CV_K;                      // Rollenradius 5 cm
  const cvf = (x, d) => x.toFixed(d === undefined ? 1 : d).replace('.', DEC);
  function cvHz(hz) { return hz >= 1000 ? cvf(hz / 1000, 2) + ' kHz' : hz >= 10 ? Math.round(hz) + ' Hz' : cvf(hz, 1) + ' Hz'; }

  function drawConveyor(g, part, id) {
    text(g, 550, 18, TR(part.label), 18, '#e8edf5', 600);
    const status = text(g, 20, 40, '', 13, '#ffcf5a', 700, 'start');

    // ---- Bedienpult mit vier Tastern (gegen GND, gedrückt = LOW)
    el('rect', { x: 14, y: 58, width: 330, height: 128, rx: 12, fill: '#1b2230', stroke: '#6c7890', 'stroke-width': 2 }, g);
    text(g, 179, 76, TR('Bedienpult'), 10.5, '#9aa7bd');
    const pressed = {};
    function cvButton(cx, sig, caption, color, sym) {
      const grp = el('g', { tabindex: 0, role: 'button', 'aria-label': TR('{0} (gedrückt halten, auch Leertaste)', caption), class: 'pbtn', 'data-sig': sig.signal }, g);
      el('circle', { cx: cx, cy: 112, r: 26, fill: '#10151f' }, grp);
      const cap = el('g', {}, grp);
      const body = el('circle', { cx: cx, cy: 108, r: 22, fill: color, stroke: '#10151f', 'stroke-width': 2 }, cap);
      text(cap, cx, 114, sym, 16, '#10151f', 800);
      // Panel darunter (seit 0.31.0): eigenes Element, ein Klick darauf öffnet „Pins“ und drückt den Taster nicht
      el('rect', { x: cx - 36, y: 138, width: 72, height: 40, rx: 7, fill: '#10151f', stroke: color, 'stroke-width': 1.6 }, g);
      text(g, cx, 155, sig.signal, 14, color, 700);
      text(g, cx, 171, caption, 11, color, 600);
      const set = (on) => {
        if (!!pressed[sig.signal] === on) return;
        pressed[sig.signal] = on;
        cap.setAttribute('transform', on ? 'translate(0,4)' : 'translate(0,0)');
        body.setAttribute('opacity', on ? 0.7 : 1);
        if (on) inputLevels[sig.signal] = false; else delete inputLevels[sig.signal];
        sendInputs();
      };
      grp.addEventListener('pointerdown', (ev) => { grp.setPointerCapture(ev.pointerId); set(true); ev.preventDefault(); });
      const up = () => set(false);
      grp.addEventListener('pointerup', up);
      grp.addEventListener('pointercancel', up);
      grp.addEventListener('keydown', (ev) => { if ((ev.key === ' ' || ev.key === 'Enter') && !ev.repeat) { ev.preventDefault(); set(true); } });
      grp.addEventListener('keyup', (ev) => { if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); set(false); } });
      grp.addEventListener('blur', up);
    }
    cvButton(58, part.start, TR('Start'), '#3ddc6a', 'I');
    cvButton(136, part.stop, TR('Stop'), '#ff5a5f', '0');
    cvButton(214, part.slower, TR('langsamer'), '#7fb2ff', '▼');
    cvButton(292, part.faster, TR('schneller'), '#7fb2ff', '▲');

    // ---- Lampe „Band läuft“
    const LX = 1030, LY = 92;
    el('rect', { x: LX - 1.5, y: LY + 18, width: 3, height: 70, fill: '#8a93a6' }, g);
    const glow = el('circle', { cx: LX, cy: LY, r: 34, fill: part.lamp.color, opacity: 0 }, g);
    el('circle', { cx: LX, cy: LY, r: 18, fill: '#10151f', stroke: '#4a566c', 'stroke-width': 2 }, g);
    const dim = el('circle', { cx: LX, cy: LY, r: 14, fill: part.lamp.color, opacity: 0.16 }, g);
    const lit = el('circle', { cx: LX, cy: LY, r: 14, fill: part.lamp.color, opacity: 0 }, g);
    text(g, LX, LY - 26, TR(part.lamp.label), 11.5, '#9aa7bd', 600);
    pinTag(g, LX - 4, 164, part.lamp.signal, TR('Lampe'), '#3ddc6a');

    // ---- Zuführung (links über dem Bandanfang)
    el('path', { d: 'M' + (CV_X0 - 34) + ' 98 H' + (CV_X0 + 34) + ' L' + (CV_X0 + 16) + ' 150 H' + (CV_X0 - 16) + ' Z', fill: '#2b3242', stroke: '#8a93a6', 'stroke-width': 1.5 }, g);
    text(g, CV_X0, 92, TR('Zuführung'), 11, '#9aa7bd', 600);
    // ---- Gestell, Band, Rollen
    // rechtes Bein nach innen versetzt, damit der Motor frei unter der Antriebsrolle sitzt
    el('path', { d: 'M' + (CV_X0 + 20) + ' ' + (CV_TOP + 20) + ' V350 M' + (CV_X1 - 64) + ' ' + (CV_TOP + 20) + ' V350 M' + ((CV_X0 + CV_X1) / 2) + ' ' + (CV_TOP + 20) + ' V350', stroke: '#6c7890', 'stroke-width': 6 }, g);
    el('rect', { x: CV_X0 - 10, y: 350, width: CV_X1 - CV_X0 - 30, height: 6, rx: 2, fill: '#3a4358' }, g);
    const belt = el('rect', { x: CV_X0, y: CV_TOP, width: CV_X1 - CV_X0, height: 2 * CV_R, rx: CV_R, fill: '#2b3242', stroke: '#10151f', 'stroke-width': 2 }, g);
    void belt;
    // Bandmarken: gestrichelte Linie, die mit dem Bandweg wandert (gleicher Maßstab)
    const marks = el('line', { x1: CV_X0 + CV_R, y1: CV_TOP + 2, x2: CV_X1 - CV_R, y2: CV_TOP + 2, stroke: '#9aa7bd', 'stroke-width': 3, 'stroke-dasharray': '6 ' + (0.1 * CV_K - 6) }, g);
    const rollers = [CV_X0 + CV_R, CV_X1 - CV_R].map((cx) => {
      el('circle', { cx: cx, cy: CV_TOP + CV_R, r: CV_R - 3, fill: '#8a93a6', stroke: '#10151f', 'stroke-width': 1.5 }, g);
      const spoke = el('line', { x1: cx, y1: CV_TOP + CV_R, x2: cx, y2: CV_TOP + 4, stroke: '#10151f', 'stroke-width': 2.5 }, g);
      return { cx: cx, spoke: spoke };
    });
    text(g, CV_X0, CV_TOP + 44, '0 m', 10.5, '#9aa7bd');
    text(g, CV_X1 - 34, CV_TOP + 44, cvf(CV.bandM, 1) + ' m', 10.5, '#9aa7bd');
    xn(text(g, (CV_X0 + CV_X1) / 2, CV_TOP + 44, TR('Band fährt nach rechts →'), 11, '#9aa7bd'));
    const bottleLayer = el('g', {}, g);

    // ---- Ausgang (Kiste) mit Zählern
    const OX = CV_X1 + 18;
    el('path', { d: 'M' + OX + ' ' + (CV_TOP + 26) + ' V' + (CV_TOP + 96) + ' H' + (OX + 110) + ' V' + (CV_TOP + 26), fill: '#3a2f22', stroke: '#c98a2b', 'stroke-width': 2 }, g);
    text(g, OX + 55, CV_TOP + 20, TR('Ausgang|Band'), 11, '#9aa7bd', 600);
    const cntOk = text(g, OX + 55, CV_TOP + 52, '', 13, '#3ddc6a', 700);
    const cntBad = text(g, OX + 55, CV_TOP + 74, '', 13, '#ff8a5a', 700);

    // ---- Motor an der rechten Rolle mit Pin-Schild und Mini-Oszilloskop
    const MX = CV_X1 - CV_R, MY = 318;
    el('path', { d: 'M' + MX + ' ' + (CV_TOP + CV_R) + ' V' + (MY - 20), stroke: '#c9ced8', 'stroke-width': 4 }, g);
    const motorFill = el('circle', { cx: MX, cy: MY, r: 22, fill: '#4aa3ff', opacity: 0.15 }, g);
    el('circle', { cx: MX, cy: MY, r: 22, fill: 'none', stroke: '#4aa3ff', 'stroke-width': 2.5 }, g);
    text(g, MX, MY + 6, 'M', 17, '#e8edf5', 800);
    // Pin-Schild rechts unter der Ausgangskiste; Leitung seitlich in den Motor (kreuzt weder Gestell noch Bodenplatte)
    const TX = OX + 55, TY = CV_TOP + 108;
    el('path', { d: 'M' + (TX - 56) + ' ' + (TY + 23) + ' H' + MX + ' V' + (MY + 21), stroke: '#4aa3ff', 'stroke-width': 1.6, 'stroke-dasharray': '4 3', fill: 'none' }, g);
    pinTag(g, TX, TY, part.motor.signal, TR('Motor'), '#4aa3ff');
    // Oszilloskop: idealisierte Pulsfolge aus der Messung (Tastgrad, Frequenz), 4 Perioden
    const SX = 420, SY = 368, SW = 290, SH = 40;
    el('rect', { x: SX - 6, y: SY - 8, width: SW + 12, height: SH + 30, rx: 6, fill: '#0b1018', stroke: '#4a566c', 'stroke-width': 1.2 }, g);
    const wave = el('path', { d: '', stroke: '#4aa3ff', 'stroke-width': 2, fill: 'none' }, g);
    const scopeTxt = text(g, SX + SW / 2, SY + SH + 17, '', 11, '#c9ced8', 600);

    // ---- Messanzeigen links unten: Tempo und Kippgefahr
    const GX = 24, GW = 260;
    text(g, GX, 300, TR('Bandtempo'), 11.5, '#c9ced8', 600, 'start');
    el('rect', { x: GX, y: 306, width: GW, height: 12, rx: 4, fill: '#10151f', stroke: '#4a566c' }, g);
    const vBar = el('rect', { x: GX, y: 306, width: 0, height: 12, rx: 4, fill: '#3ddc6a' }, g);
    const vTxt = text(g, GX + GW, 300, '', 11.5, '#e8edf5', 700, 'end');
    text(g, GX, 348, TR('Beschleunigung (Kippgrenze = Strich)'), 11.5, '#c9ced8', 600, 'start');
    el('rect', { x: GX, y: 354, width: GW, height: 12, rx: 4, fill: '#10151f', stroke: '#4a566c' }, g);
    const mid = GX + GW / 2, span = GW / 2 / 1.5;      // ±1,5 × Kippgrenze
    const aBar = el('rect', { x: mid, y: 354, width: 0, height: 12, fill: '#ffcf5a' }, g);
    el('path', { d: 'M' + (mid - span) + ' 350 V370 M' + (mid + span) + ' 350 V370', stroke: '#ff5a5f', 'stroke-width': 2 }, g);
    el('path', { d: 'M' + mid + ' 352 V368', stroke: '#9aa7bd', 'stroke-width': 1 }, g);
    text(g, GX, 384, TR('bremsen'), 10, '#9aa7bd', 400, 'start');
    text(g, GX + GW, 384, TR('anfahren'), 10, '#9aa7bd', 400, 'end');
    const hint = text(g, 20, 428, '', 12, '#9aa7bd', 400, 'start');

    // Unter der Zeichnung nur eine Bedienleiste (seit 0.9.0 keine Prüfliste mehr, Wunsch des Nutzers)
    const ui = $('scene-ui');
    ui.textContent = '';
    ui.hidden = false;
    const bar = document.createElement('div'); bar.className = 'xbar';
    const bRes = document.createElement('button'); bRes.id = 'cv-reset'; bRes.className = 'secondary'; bRes.textContent = TR('Zähler zurücksetzen');
    bRes.onclick = () => post('sceneCmd', 'resetScore');
    bar.appendChild(bRes);
    ui.appendChild(bar);

    function drawBottles(sc) {
      bottleLayer.textContent = '';
      if (!sc) return;
      const H = 0.2 * CV_K, W = 0.07 * CV_K;     // Flasche 20 cm hoch, 7 cm dick (gleicher Maßstab)
      sc.bottles.forEach((b) => {
        const x = CV_X0 + b.x * CV_K;
        if (x < CV_X0 - 2 || x > CV_X1 + 2) return;
        const bg = el('g', { 'data-bottle': b.id, transform: b.fallen ? 'translate(' + x.toFixed(1) + ',' + (CV_TOP - W / 2).toFixed(1) + ') rotate(-90)' : 'translate(' + x.toFixed(1) + ',' + (CV_TOP - H / 2).toFixed(1) + ')' }, bottleLayer);
        el('rect', { x: -W / 2, y: -H / 2 + H * 0.3, width: W, height: H * 0.7, rx: 4, fill: b.fallen ? '#8a5a3a' : '#3d9a5a', stroke: '#10151f', 'stroke-width': 1.2 }, bg);
        el('rect', { x: -W / 4, y: -H / 2, width: W / 2, height: H * 0.32, rx: 2, fill: b.fallen ? '#8a5a3a' : '#3d9a5a', stroke: '#10151f', 'stroke-width': 1.2 }, bg);
        el('rect', { x: -W / 2 + 2, y: -H / 2 + H * 0.5, width: W - 4, height: H * 0.22, fill: '#e8edf5', opacity: 0.8 }, bg);
      });
    }

    function update(out, s) {
      const sc = s && s.scene && s.scene.id === 'conveyor' ? s.scene : null;
      const lampOn = sc ? sc.lamp : !!out[part.lamp.signal];
      glow.setAttribute('opacity', lampOn ? 0.3 : 0); lit.setAttribute('opacity', lampOn ? 1 : 0); dim.setAttribute('opacity', lampOn ? 0 : 0.16);
      const travel = sc ? sc.travel : 0;
      marks.setAttribute('stroke-dashoffset', (-(travel * CV_K) % (0.1 * CV_K)).toFixed(1));
      const ang = travel / 0.05;                 // Rollenwinkel (rad) = Weg / Radius
      rollers.forEach((r) => {
        r.spoke.setAttribute('x2', (r.cx + (CV_R - 5) * Math.sin(ang)).toFixed(1));
        r.spoke.setAttribute('y2', (CV_TOP + CV_R - (CV_R - 5) * Math.cos(ang)).toFixed(1));
      });
      drawBottles(sc);
      const m = sc ? sc.motor : { level: !!out[part.motor.signal], duty: out[part.motor.signal] ? 1 : 0, hz: 0, used: false };
      motorFill.setAttribute('opacity', (0.15 + 0.85 * (sc ? Math.max(0, Math.min(1, sc.drive)) : 0)).toFixed(2));
      // Oszilloskop
      let d = '';
      const lo = SY + SH, hi = SY;
      if (m.hz > 0) {
        const n = 4, pw = SW / n;
        for (let i = 0; i < n; i++) {
          const x0 = SX + i * pw, xh = x0 + pw * m.duty;
          d += (i ? ' L' : 'M') + x0.toFixed(1) + ' ' + lo + ' V' + hi + ' H' + xh.toFixed(1) + ' V' + lo + ' H' + (x0 + pw).toFixed(1);
        }
        scopeTxt.textContent = TR('{0}: Tastgrad {1} % · {2} (Periode {3} ms)', part.motor.signal, Math.round(m.duty * 100), cvHz(m.hz), cvf(1000 / m.hz, m.hz >= 1000 ? 2 : 1));
      } else {
        const y = m.duty >= 1 ? hi : lo;
        d = 'M' + SX + ' ' + y + ' H' + (SX + SW);
        scopeTxt.textContent = part.motor.signal + ': ' + (m.duty >= 1 ? TR('dauernd HIGH (100 %)') : 'LOW (0 %)') + (m.used ? '' : TR(' – noch nicht angesteuert'));
      }
      wave.setAttribute('d', d);
      // Anzeigen
      const v = sc ? sc.v : 0, load = sc ? sc.load : 0;
      vBar.setAttribute('width', (GW * Math.max(0, Math.min(1, v))).toFixed(1));
      vTxt.textContent = cvf(sc ? sc.speed : 0, 2) + ' m/s';
      const L = Math.max(-1.5, Math.min(1.5, load));
      aBar.setAttribute('x', (L >= 0 ? mid : mid + L * span).toFixed(1));
      aBar.setAttribute('width', (Math.abs(L) * span).toFixed(1));
      aBar.setAttribute('fill', Math.abs(load) > 1 ? '#ff5a5f' : Math.abs(load) > 0.8 ? '#ffcf5a' : '#3ddc6a');
      cntOk.textContent = TR('befördert {0}', sc ? sc.stats.delivered : 0);
      cntBad.textContent = TR('umgekippt {0}', sc ? sc.stats.fallen : 0);
      if (!sc) { status.textContent = TR('Kein Band: ELF laden und ▶ Start drücken'); hint.textContent = ''; }
      else {
        const tip = sc.lastTip && sc.t - sc.lastTip.t < 3;
        status.setAttribute('fill', tip ? '#ff8a5a' : '#ffcf5a');
        status.textContent = tip ? TR('⚠ Flaschen gekippt: {0}', sc.lastTip.cause) : (sc.v < 0.01 ? TR('Band steht') : TR('Band läuft · {0} m/s', cvf(sc.speed, 2)));
        hint.textContent = sc.lastTip ? TR('zuletzt gekippt bei {0} s: {1}', cvf(sc.lastTip.t, 1), sc.lastTip.cause) : '';
      }
    }
    return { update: update, init() { post('scene', { id: 'conveyor' }); } };
  }
`;
