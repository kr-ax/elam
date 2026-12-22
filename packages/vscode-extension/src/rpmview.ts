/**
 * Drehzahlmessung mit Capture-Compare unter „Sketch → Lernsituation“ (seit 0.13.0): links Motor mit Lochscheibe und
 * Gabellichtschranke (Pull-up, Pin-Schild PB4), rechts das Signal an PB4 der letzten Umdrehungen (aus Drehzahl und
 * Winkel gerechnet) mit den Erfassungen, darunter der Zählerbalken CNT von TIM3 mit den Marken CCR1 alt/neu und die
 * Rechnung Δ → T → n mit Zahlen. Bedienleiste: Schieber Drehzahl (sceneParam 'rpm').
 * Darstellung NUR aus dem Snapshot (`scene.id === 'rpm'`); keine Animation in Wandzeit. Keine Auswertung.
 * Das Skript darf weder Backticks noch Dollar-Klammer-Ausdrücke enthalten (Template-String in webview.ts).
 */
export const RPM_JS = String.raw`
  // ---------- Drehzahlmessung mit Capture-Compare ----------
  function drawRpm(g, part, id) {
    const R = DATA.rpm;
    const C_TXT = '#e8edf5', C_DIM = '#9aa7bd', C_LINE = '#5b6b82', C_HOT = '#f5a524', C_SIG = '#5fd4e0', C_OLD = '#b48cff';
    const fmt = (x, d) => x.toFixed(d).replace('.', DEC);
    text(g, 550, 18, TR(part.label), 18, C_TXT, 600);

    // ================= Motor mit Lochscheibe (Vorderansicht)
    el('rect', { x: 10, y: 30, width: 330, height: 420, rx: 8, fill: '#121927', stroke: '#33405a' }, g);
    text(g, 22, 48, TR('Motor mit Lochscheibe (1 Loch)'), 12.5, C_DIM, 700, 'start');
    const DX = 160, DY = 268, DR = 118;
    const disk = el('g', {}, g);
    el('circle', { cx: DX, cy: DY, r: DR, fill: '#8a96aa', stroke: '#4a566c', 'stroke-width': 2 }, disk);
    el('circle', { cx: DX, cy: DY, r: 18, fill: '#4a566c' }, disk);
    const hr0 = DR - 28, hr1 = DR - 8, ha = R.holeDeg / 2 * Math.PI / 180;
    const P = (r, a) => (DX + r * Math.sin(a)).toFixed(1) + ' ' + (DY - r * Math.cos(a)).toFixed(1);
    el('path', { d: 'M' + P(hr0, -ha) + ' L' + P(hr1, -ha) + ' A' + hr1 + ' ' + hr1 + ' 0 0 1 ' + P(hr1, ha) + ' L' + P(hr0, ha) + ' A' + hr0 + ' ' + hr0 + ' 0 0 0 ' + P(hr0, -ha) + ' Z', fill: '#121927', stroke: '#2b3444' }, disk);
    el('path', { d: 'M' + DX + ' ' + (DY - 18) + ' V' + (DY - 62), stroke: '#c9d3e3', 'stroke-width': 3 }, disk);
    // Gabellichtschranke: Bügel über dem Rand oben, Strahl (Punkt) auf der Lochbahn
    const BY = DY - (hr0 + hr1) / 2;
    el('path', { d: 'M' + (DX - 22) + ' ' + (BY + 12) + ' V' + (DY - DR - 22) + ' H' + (DX + 22) + ' V' + (BY + 12), fill: 'none', stroke: '#c9d3e3', 'stroke-width': 1.6, 'stroke-dasharray': '4 3' }, g);
    el('rect', { x: DX - 22, y: DY - DR - 40, width: 44, height: 22, rx: 4, fill: '#1d2533', stroke: '#c9d3e3' }, g);
    const beam = el('circle', { cx: DX, cy: BY, r: 6, fill: '#ff6b6f' }, g);
    text(g, 22, DY - DR - 48, TR('Gabellichtschranke EE-SX672'), 11, C_TXT, 700, 'start');
    // Ausgang, Pull-up, Leitung zum Pin
    el('path', { d: 'M' + (DX + 22) + ' ' + (DY - DR - 29) + ' H280', stroke: C_LINE, 'stroke-width': 2, fill: 'none' }, g);
    el('rect', { x: 273, y: 70, width: 14, height: 30, rx: 2, fill: 'none', stroke: '#c9d3e3', 'stroke-width': 1.6 }, g);
    el('path', { d: 'M280 100 V' + (DY - DR - 29) + ' M280 70 V60', stroke: C_LINE, 'stroke-width': 2 }, g);
    text(g, 280, 54, TR('+3,3 V'), 11, '#ff7a7d', 700);
    text(g, 292, 90, TR('Pull-up'), 10.5, C_DIM, 600, 'start');
    const wire = el('path', { d: 'M280 ' + (DY - DR - 29) + ' V200 H354', stroke: C_LINE, 'stroke-width': 2, fill: 'none' }, g);
    const lvTxt = text(g, 292, 192, '', 11.5, C_TXT, 700, 'start');
    const rpmTxt = text(g, 22, 430, '', 15, C_TXT, 800, 'start');

    // ================= Seitenansicht der Gabellichtschranke (Aufbau)
    el('rect', { x: 10, y: 460, width: 1080, height: 168, rx: 8, fill: '#121927', stroke: '#33405a' }, g);
    text(g, 22, 478, TR('Seitenansicht Gabellichtschranke (Aufbau)'), 12.5, C_DIM, 700, 'start');
    const FX = 250, FY = 495;           // linke obere Ecke der Gabel
    // Gabel: zwei Schenkel und Sockel
    el('path', { d: 'M' + FX + ' ' + FY + ' h50 v70 h40 v-70 h50 v105 h-140 Z', fill: '#2a3242', stroke: '#c9d3e3', 'stroke-width': 1.6 }, g);
    // Sender: IR-LED im linken Schenkel
    el('path', { d: 'M' + (FX + 18) + ' ' + (FY + 22) + ' l14 8 l-14 8 Z', fill: '#ff6b6f', stroke: '#ff6b6f' }, g);
    el('path', { d: 'M' + (FX + 33) + ' ' + (FY + 21) + ' v18', stroke: '#ff6b6f', 'stroke-width': 2 }, g);
    text(g, FX - 8, FY + 26, TR('Sender'), 11, C_TXT, 700, 'end');
    text(g, FX - 8, FY + 40, '(IR-LED)', 10, C_DIM, 600, 'end');
    // Empfänger: Fototransistor im rechten Schenkel
    el('circle', { cx: FX + 115, cy: FY + 30, r: 10, fill: 'none', stroke: '#5fd4e0', 'stroke-width': 1.8 }, g);
    el('path', { d: 'M' + (FX + 111) + ' ' + (FY + 23) + ' v14 M' + (FX + 111) + ' ' + (FY + 27) + ' l8 -6 M' + (FX + 111) + ' ' + (FY + 33) + ' l8 6', stroke: '#5fd4e0', 'stroke-width': 1.6, fill: 'none' }, g);
    text(g, FX + 148, FY + 26, TR('Empfänger'), 11, C_TXT, 700, 'start');
    text(g, FX + 148, FY + 40, TR('(Fototransistor)'), 10, C_DIM, 600, 'start');
    // Scheibe von der Seite: dünne Platte im Schlitz, Loch als Lücke
    const plate = el('rect', { x: FX + 67, y: FY - 12, width: 6, height: 80, fill: '#8a96aa', stroke: '#4a566c' }, g);
    const plateHole = el('rect', { x: FX + 66, y: FY + 22, width: 8, height: 16, fill: '#121927', opacity: 0 }, g);
    text(g, FX + 70, FY - 16, TR('Scheibe'), 10, C_DIM, 600);
    // Lichtstrahl (bis zur Scheibe bzw. durch das Loch)
    const sbeam = el('path', { d: '', stroke: '#ff6b6f', 'stroke-width': 2.5, 'stroke-dasharray': '4 3' }, g);
    // Anschlüsse am Sockel
    xn(text(g, FX + 70, FY + 120, TR('+5 V · GND · OUT (offener Kollektor)'), 10.5, C_DIM, 600));
    // Erklärung des Zustands
    const sTxt1 = text(g, 520, 520, '', 13, C_TXT, 700, 'start');
    const sTxt2 = text(g, 520, 542, '', 12, C_DIM, 600, 'start');
    xn(text(g, 520, 572, TR('Betriebsart Dunkel-EIN: Strahl unterbrochen → Ausgangstransistor leitet → LOW.'), 11.5, C_DIM, 400, 'start'));
    xn(text(g, 520, 590, TR('Licht trifft den Empfänger (Loch) → Transistor sperrt → Pull-up zieht auf HIGH.'), 11.5, C_DIM, 400, 'start'));

    // ================= Signal + TIM3
    el('rect', { x: 470, y: 30, width: 620, height: 420, rx: 8, fill: '#121927', stroke: '#33405a', 'stroke-dasharray': '6 4' }, g);
    text(g, 482, 48, TR('TIM3 – Capture-Compare Kanal 1'), 12.5, C_DIM, 700, 'start');
    // Pin-Schild
    el('rect', { x: 352, y: 178, width: 110, height: 44, rx: 7, fill: '#10151f', stroke: '#c9d3e3', 'stroke-width': 1.5 }, g);
    text(g, 407, 198, R.pin, 15, C_TXT, 700);   // seit 0.21.0: Pin und Funktionswort
    text(g, 407, 214, TR('Sensor'), 12, C_TXT, 600);
    // Signalverlauf
    const SX0 = 530, SX1 = 1070, SY = 110, SH = 40;
    text(g, 482, 72, TR('Signal an PB4 (letzte Umdrehungen)'), 11.5, C_DIM, 700, 'start');
    el('path', { d: 'M' + SX0 + ' ' + (SY + SH + 6) + ' H' + SX1, stroke: '#33405a', 'stroke-width': 1 }, g);
    text(g, 520, SY + 4, '1', 11, C_DIM, 700, 'end');
    text(g, 520, SY + SH + 4, '0', 11, C_DIM, 700, 'end');
    const sig = el('path', { d: '', stroke: C_SIG, 'stroke-width': 2.2, fill: 'none' }, g);
    const markNew = el('g', {}, g), markOld = el('g', {}, g);
    function marker(parent, color, label) {
      const l = el('path', { d: '', stroke: color, 'stroke-width': 1.6, 'stroke-dasharray': '4 3' }, parent);
      const t = text(parent, 0, 0, label, 11, color, 700);
      return { l: l, t: t };
    }
    const mN = marker(markNew, C_HOT, TR('CCR1 neu')), mO = marker(markOld, C_OLD, TR('CCR1 alt'));
    const perTxt = text(g, SX1, SY + SH + 24, '', 11, C_DIM, 600, 'end');

    // Zählerbalken
    const BX0 = 530, BX1 = 1070, BYB = 236;
    text(g, 482, 214, TR('Zähler CNT'), 11.5, C_DIM, 700, 'start');
    el('rect', { x: BX0, y: BYB, width: BX1 - BX0, height: 18, rx: 3, fill: '#1d2533', stroke: '#4a566c' }, g);
    const cntFill = el('rect', { x: BX0, y: BYB, width: 0, height: 18, rx: 3, fill: '#2f5d8a' }, g);
    const cntTxt = text(g, BX0, BYB + 34, '', 11, C_TXT, 700, 'start');
    const arrTxt = text(g, BX1, BYB + 34, '', 11, C_DIM, 600, 'end');
    text(g, BX0, BYB - 4, '0', 10.5, C_DIM, 600, 'start');
    const bN = el('path', { d: '', stroke: C_HOT, 'stroke-width': 3 }, g);
    const bO = el('path', { d: '', stroke: C_OLD, 'stroke-width': 3 }, g);

    // Rechnung
    const L = [300, 322, 344, 366, 388, 410].map((y) => text(g, 482, y, '', 13, C_TXT, 600, 'start'));
    const hint = xn(text(g, 482, 438, '', 11.5, C_DIM, 400, 'start'));

    // Bedienleiste
    const ui = $('scene-ui');
    ui.textContent = '';
    ui.hidden = false;
    const bar = document.createElement('div'); bar.className = 'xbar';
    const st = vscode.getState() || {};
    let rpm = typeof st.rpm === 'number' ? st.rpm : R.startRpm;
    const lab = document.createElement('label'); lab.textContent = TR('Drehzahl:');
    const inp = document.createElement('input'); inp.type = 'range'; inp.id = 'rpm-slider'; inp.min = '0'; inp.max = String(R.maxRpm); inp.step = '50'; inp.value = String(rpm);
    const val = document.createElement('span'); val.className = 'val'; val.textContent = TR('{0} 1/min', rpm);
    inp.oninput = () => { rpm = Number(inp.value); val.textContent = TR('{0} 1/min', rpm); saveState({ rpm: rpm }); post('sceneParam', { name: 'rpm', value: rpm }); };
    lab.appendChild(inp);
    bar.appendChild(lab); bar.appendChild(val);
    ui.appendChild(bar);

    function update(out, s) {
      const sc = s && s.scene && s.scene.id === 'rpm' ? s.scene : null;
      const ang = sc ? sc.angle : 180;
      disk.setAttribute('transform', 'rotate(' + ang.toFixed(1) + ' ' + DX + ' ' + DY + ')');
      const lv = sc ? sc.level : false;
      beam.setAttribute('opacity', lv ? 1 : 0.2);
      // Seitenansicht: Strahl durch das Loch bis zum Empfänger oder nur bis zur Scheibe
      sbeam.setAttribute('d', 'M' + (FX + 34) + ' ' + (FY + 30) + ' H' + (lv ? FX + 104 : FX + 66));
      plateHole.setAttribute('opacity', lv ? 1 : 0);
      sTxt1.textContent = !sc ? '' : lv ? TR('Loch im Strahl: Licht erreicht den Empfänger') : TR('Scheibe unterbricht den Strahl');
      sTxt2.textContent = !sc ? '' : lv ? TR('Ausgangstransistor sperrt → PB4 = 1 (HIGH)') : TR('Ausgangstransistor leitet → PB4 = 0 (LOW)');
      sTxt2.setAttribute('fill', lv ? C_HOT : C_DIM);
      wire.setAttribute('stroke', lv ? C_HOT : C_LINE);
      lvTxt.textContent = sc ? 'PB4 = ' + (lv ? 1 : 0) : '';
      lvTxt.setAttribute('fill', lv ? C_HOT : C_TXT);
      const n = sc ? sc.rpm : rpm;
      rpmTxt.textContent = sc ? TR('Motor: {0} 1/min{1}', n, lv ? TR(' · Loch im Lichtstrahl') : '') : TR('Keine Firmware: ELF laden und ▶ Start drücken');
      rpmTxt.setAttribute('fill', sc ? C_TXT : C_HOT);
      // Signal: Fenster = 2,5 Umdrehungen (bei Stillstand 1 s), endet jetzt
      if (sc && n > 0) {
        const Tper = 60 / n, win = 2.5 * Tper;
        const pts = [];
        const angAt = (dt) => ang - dt / Tper * 360;            // dt = Zeit vor jetzt (s)
        const inHole = (a) => (((a % 360) + 360) % 360) < R.holeDeg;
        const xOf = (dt) => SX1 - dt / win * (SX1 - SX0);
        const yOf = (v) => (v ? SY : SY + SH);
        // Kanten im Fenster rückwärts suchen
        const edges = [];
        let a0 = ang;
        const base = Math.floor(a0 / 360) * 360;
        for (let k = 0; k < 6; k++) {
          [base + R.holeDeg - 360 * k, base - 360 * k].forEach((ea) => { const dt = (a0 - ea) / 360 * Tper; if (dt >= 0 && dt <= win) edges.push(dt); });
        }
        edges.sort((x, y) => x - y);
        let cur = inHole(ang);
        let d = 'M' + SX1 + ' ' + yOf(cur);
        edges.forEach((dt) => { d += ' H' + xOf(dt).toFixed(1); cur = !cur; d += ' V' + yOf(cur); });
        d += ' H' + SX0;
        sig.setAttribute('d', d);
        // steigende Flanken: das Loch kommt bei Winkel 360·k → Zeit vor jetzt (jüngste zuerst)
        const rises = [0, 1, 2].map((j) => (ang - (Math.floor(ang / 360) - j) * 360) / 360 * Tper).filter((dt) => dt >= 0 && dt <= win);
        const mk = (m, dt) => {
          if (dt === undefined) { m.l.setAttribute('d', ''); m.t.textContent = ''; return; }
          const x = xOf(dt);
          m.l.setAttribute('d', 'M' + x.toFixed(1) + ' ' + (SY - 14) + ' V' + (SY + SH + 6));
          m.t.setAttribute('x', x.toFixed(1)); m.t.setAttribute('y', SY - 18);
        };
        const hasCap = sc.tim && sc.tim.input && sc.ccrNew !== null;
        mk(mN, hasCap ? rises[0] : undefined); if (hasCap) mN.t.textContent = TR('CCR1 neu');
        mk(mO, hasCap && sc.ccrOld !== null ? rises[1] : undefined); if (hasCap && sc.ccrOld !== null) mO.t.textContent = TR('CCR1 alt');
        perTxt.textContent = TR('eine Umdrehung = {0} ms', fmt(Tper * 1000, 1));
      } else {
        sig.setAttribute('d', 'M' + SX0 + ' ' + (SY + SH) + ' H' + SX1);
        mk2(); perTxt.textContent = sc ? TR('Motor steht') : '';
      }
      function mk2() { [mN, mO].forEach((m) => { m.l.setAttribute('d', ''); m.t.textContent = ''; }); }
      // Zählerbalken
      const t = sc ? sc.tim : null;
      const arr = t ? t.arr : 65535;
      const xb = (v) => BX0 + Math.min(1, v / (arr + 1)) * (BX1 - BX0);
      cntFill.setAttribute('width', t ? (xb(t.cnt) - BX0).toFixed(1) : 0);
      cntTxt.textContent = t ? 'CNT = ' + t.cnt : TR('TIM3 noch nicht eingeschaltet');
      cntTxt.setAttribute('x', t ? Math.min(xb(t.cnt), BX1 - 90).toFixed(1) : BX0);
      arrTxt.textContent = 'ARR = ' + arr;
      const has = !!(t && t.input && sc.ccrNew !== null);
      bN.setAttribute('d', has ? 'M' + xb(sc.ccrNew).toFixed(1) + ' ' + (BYB - 6) + ' V' + (BYB + 24) : '');
      bO.setAttribute('d', has && sc.ccrOld !== null ? 'M' + xb(sc.ccrOld).toFixed(1) + ' ' + (BYB - 6) + ' V' + (BYB + 24) : '');
      // Rechnung
      const step = t ? (t.psc + 1) / 48e6 : 0;
      if (!t) {
        L[0].textContent = TR('TIM3: noch nicht eingeschaltet'); [1, 2, 3, 4, 5].forEach((i) => (L[i].textContent = ''));
        hint.textContent = '';
      } else {
        L[0].textContent = TR('Zähltakt: 48 MHz / (PSC + 1) = 48 MHz / {0} = {1} kHz → 1 Schritt = {2} ms', t.psc + 1, fmt(48e6 / (t.psc + 1) / 1000, 1), fmt(step * 1000, 3));
        L[1].textContent = TR('Kanal 1: {0} · Erfassungen: {1}', t.input ? TR('Eingang (Input Capture)') : TR('kein Eingang – setMode(1, TIMER_INPUT_CAPTURE_RISING, PB4)?'), t.captures);
        L[1].setAttribute('fill', t.input ? C_TXT : C_HOT);
        if (has) {
          const dlt = sc.ccrOld === null ? null : ((sc.ccrNew - sc.ccrOld) % (arr + 1) + (arr + 1)) % (arr + 1);
          L[2].textContent = TR('CCR1 alt = {0}    CCR1 neu = {1}', sc.ccrOld === null ? '–' : sc.ccrOld, sc.ccrNew);
          L[3].textContent = dlt === null ? '' : TR('Δ = CCR1 neu − CCR1 alt = {0} Schritte{1}', dlt, sc.ccrNew < sc.ccrOld ? TR(' (mit Überlauf: + {0})', arr + 1) : '');
          const T = dlt === null ? 0 : dlt * step;
          L[4].textContent = dlt === null ? '' : 'T = Δ · ' + fmt(step * 1000, 3) + ' ms = ' + fmt(T * 1000, 1) + ' ms';
          L[5].textContent = dlt === null || T <= 0 ? '' : TR('n = 60 s / T = {0} 1/min', fmt(60 / T, 0));
          L[3].setAttribute('fill', C_HOT);
        } else {
          L[2].textContent = TR('Noch keine Erfassung'); [3, 4, 5].forEach((i) => (L[i].textContent = ''));
        }
        hint.textContent = TR('Die Rechnung macht der Simulator nur zum Vergleich – im Programm rechnest du sie selbst.');
      }
    }
    return { update: update, init() { post('scene', { id: 'rpm' }); post('sceneParam', { name: 'rpm', value: rpm }); } };
  }
`;
