/**
 * Flaschen-Förderband mit Zähler unter „Sketch → Lernsituation“ (seit 0.15.0):
 * links das Bedienpult (Taster START, vier DIP-Schalter SOLLMENGE), oben Warnleuchte und 7-Segment-Anzeige, in der
 * Mitte das Band mit Flaschen, Lichtschranke, Antriebswalze mit Drehgeber, Motor und Kiste, unten das Signal des
 * Drehgebers der letzten 50 ms. Bedienleiste: „Kiste wechseln“ (sceneCmd 'swapBox'), „START prellt“ (sceneParam
 * 'bounce'), Walzen-Drehzahl (sceneParam 'rpm'). START: Maus gedrückt halten (sceneParam 'start' 1/0), DIP-Schalter
 * anklicken (sceneParam 'dip' 0 … 15).
 * Darstellung NUR aus dem Snapshot (`scene.id === 'bottles'`, Warnleuchte und Segmente aus den Ausgängen); keine
 * Animation in Wandzeit. Keine Auswertung.
 * Das Skript darf weder Backticks noch Dollar-Klammer-Ausdrücke enthalten (Template-String in webview.ts).
 */
export const BOTTLES_JS = String.raw`
  // ---------- Flaschen-Förderband mit Zähler ----------
  function drawBottles(g, part, id) {
    const B = DATA.bottles;
    const C_TXT = '#e8edf5', C_DIM = '#9aa7bd', C_LINE = '#5b6b82', C_HOT = '#ffd23f', C_BLUE = '#4da3ff', C_ORA = '#ff9a3c', C_SEG = '#ff4d4d', C_SIG = '#5fd4e0';
    const fmt = (x, d) => x.toFixed(d).replace('.', DEC);
    const st0 = vscode.getState() || {};
    let dip = typeof st0.btDip === 'number' ? st0.btDip : B.dip0;
    let bounce = typeof st0.btBounce === 'boolean' ? st0.btBounce : true;
    let rpm = B.rpmChoices.indexOf(st0.btRpm) >= 0 ? st0.btRpm : B.rpm;
    function tag(cx, y, w, title, sub, color) {
      el('rect', { x: cx - w / 2, y: y, width: w, height: 44, rx: 7, fill: '#10151f', stroke: color, 'stroke-width': 1.5 }, g);
      // seit 0.21.0: Pin und Funktionswort (z. B. „PA9“ / „Motor“)
      text(g, cx, sub ? y + 20 : y + 27, title, 15, color, 700);
      if (sub) text(g, cx, y + 36, sub, 12, color, 600);
    }
    const wire = (d, color) => el('path', { d: d, stroke: color || C_LINE, 'stroke-width': 1.8, fill: 'none', 'stroke-dasharray': '4 3' }, g);
    text(g, 550, 18, TR(part.label), 18, C_TXT, 600);
    const status = text(g, 22, 44, '', 13, C_HOT, 700, 'start');

    // ================= Bedienpult
    el('rect', { x: 10, y: 56, width: 300, height: 380, rx: 8, fill: '#121927', stroke: '#33405a' }, g);
    text(g, 160, 74, TR('Bedienpult'), 11.5, C_DIM, 700);
    const btn = el('g', { class: 'btn', cursor: 'pointer', role: 'button', 'aria-label': TR('Taster START') }, g);
    const btnC = el('circle', { cx: 72, cy: 124, r: 26, fill: '#2fbf5b', stroke: '#1d7a3a', 'stroke-width': 2 }, btn);
    text(btn, 72, 130, 'I', 17, '#0b2a14', 800);
    text(g, 72, 168, 'START', 12, C_TXT, 700);
    xn(text(g, 72, 183, TR('gedrückt halten'), 10, C_DIM));
    tag(225, 102, 130, B.start.pin, TR('Start'), C_HOT);
    wire('M98 124 H160', C_HOT);
    let pressed = false;
    const press = (on) => { if (on === pressed) return; pressed = on; btnC.setAttribute('fill', on ? '#1f8a40' : '#2fbf5b'); post('sceneParam', { name: 'start', value: on ? 1 : 0 }); };
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); try { btn.setPointerCapture(e.pointerId); } catch (x) {} press(true); });
    btn.addEventListener('pointerup', () => press(false));
    btn.addEventListener('pointercancel', () => press(false));
    btn.addEventListener('lostpointercapture', () => press(false));

    text(g, 160, 214, TR('SOLLMENGE'), 11, C_DIM, 600);
    el('rect', { x: 40, y: 224, width: 240, height: 64, rx: 4, fill: '#b8322a', stroke: '#7a1f19' }, g);
    const knobs = [], switches = [];
    for (let j = 0; j < 4; j++) {
      const bit = 3 - j, x = 58 + j * 58;
      const sw = switches[bit] = el('g', { cursor: 'pointer', role: 'switch', 'aria-label': B.dip[bit] }, g);
      el('rect', { x: x, y: 232, width: 28, height: 48, rx: 3, fill: '#f1f1f1' }, sw);
      knobs[bit] = el('rect', { x: x + 4, y: 236, width: 20, height: 20, rx: 2, fill: '#4a4f58' }, sw);
      sw.addEventListener('click', () => { dip ^= 1 << bit; saveState({ btDip: dip }); post('sceneParam', { name: 'dip', value: dip }); drawDip(); });
      text(g, x + 14, 304, B.dip[bit], 11.5, C_TXT, 700);
      text(g, x + 14, 318, String(1 << bit), 10.5, C_DIM);
    }
    const dipTxt = text(g, 160, 342, '', 12.5, C_TXT, 600);
    tag(160, 362, 150, 'PD0 … PD3', TR('Sollmenge'), C_HOT);
    wire('M40 256 H24 V384 H85', C_HOT);
    function drawDip() {
      for (let bit = 0; bit < 4; bit++) { knobs[bit].setAttribute('y', (dip >> bit) & 1 ? 236 : 256); switches[bit].setAttribute('aria-checked', (dip >> bit) & 1 ? 'true' : 'false'); }
      const bin = [3, 2, 1, 0].map((b) => (dip >> b) & 1).join('');
      dipTxt.textContent = TR('eingestellt: {0}₂ = {1}', bin, dip);
    }
    drawDip();

    // ================= Warnleuchte
    text(g, 470, 66, TR('Warnleuchte'), 11.5, C_DIM, 700);
    const glow = el('circle', { cx: 470, cy: 112, r: 40, fill: C_ORA, opacity: 0 }, g);
    const dome = el('path', { d: 'M454 132 V106 A16 16 0 0 1 486 106 V132 Z', fill: '#5a3b1f', stroke: '#ffcb8f', 'stroke-width': 1.2 }, g);
    el('rect', { x: 446, y: 132, width: 48, height: 9, rx: 2, fill: '#6b768c' }, g);
    tag(600, 96, 130, B.warn.pin, TR('Warnung'), C_ORA);
    wire('M494 118 H535', C_ORA);

    // ================= 7-Segment-Anzeige (gemeinsame Kathode)
    el('rect', { x: 700, y: 56, width: 80, height: 112, rx: 6, fill: '#0b0e14', stroke: '#3b4659' }, g);
    text(g, 740, 186, TR('Anzeige'), 11, C_DIM, 600);
    const SEGR = [[716, 66, 48, 8], [762, 74, 8, 36], [762, 114, 8, 36], [716, 150, 48, 8], [710, 114, 8, 36], [710, 74, 8, 36], [716, 108, 48, 8]];
    const segs = SEGR.map((r) => el('rect', { x: r[0], y: r[1], width: r[2], height: r[3], rx: 3, fill: '#3a1414' }, g));
    tag(880, 90, 150, 'PB0 … PB6', TR('Segmente'), C_SEG);
    wire('M780 112 H805', C_SEG);

    // ================= Band
    const X0 = 350, X1 = 890, PX = (X1 - X0) / B.bandM, BY = 300;
    el('path', { d: 'M340 200 H400 L385 236 H355 Z', fill: 'none', stroke: '#7b8799', 'stroke-width': 1.5 }, g);
    text(g, 370, 192, TR('Zuführung'), 11, C_DIM, 600);
    el('rect', { x: X0 + 6, y: 320, width: 6, height: 80, fill: '#6b768c' }, g);
    el('rect', { x: 617, y: 320, width: 6, height: 80, fill: '#6b768c' }, g);
    el('rect', { x: 330, y: 400, width: 600, height: 5, fill: '#6b768c' }, g);
    el('rect', { x: 340, y: BY, width: 560, height: 20, rx: 10, fill: '#2a3244', stroke: '#5c6880', 'stroke-width': 2 }, g);
    const dash = el('path', { d: 'M' + X0 + ' 310 H' + X1, stroke: '#8893a8', 'stroke-width': 1.4, 'stroke-dasharray': '6 12', fill: 'none' }, g);
    el('circle', { cx: X0, cy: 310, r: 9, fill: '#8893a8' }, g);
    const dirTxt = xn(text(g, 620, 338, TR('Band fährt nach rechts →'), 11, C_DIM, 600));
    const pool = [];
    for (let i = 0; i < 10; i++) {
      const b = el('g', { visibility: 'hidden' }, g);
      el('rect', { x: -8, y: BY - 36, width: 16, height: 36, rx: 3, fill: '#2e9a4f', stroke: '#1e6b36' }, b);
      el('rect', { x: -3, y: BY - 48, width: 6, height: 13, rx: 1, fill: '#2e9a4f', stroke: '#1e6b36' }, b);
      el('rect', { x: -6, y: BY - 24, width: 12, height: 9, fill: '#d9e6dd' }, b);
      pool.push(b);
    }
    // Antriebswalze mit Drehgeberscheibe (seit 0.15.1 kleiner, Platz für die Lichtschranke am Bandende)
    text(g, 850, 352, TR('Drehgeber'), 11, C_DIM, 600, 'end');
    const disk = el('g', {}, g);
    el('circle', { cx: X1, cy: 310, r: 20, fill: 'none', stroke: '#5c6880', 'stroke-width': 5, 'stroke-dasharray': (Math.PI * 40 / B.slots * B.highFrac).toFixed(2) + ' ' + (Math.PI * 40 / B.slots * (1 - B.highFrac)).toFixed(2) }, disk);
    el('circle', { cx: X1, cy: 310, r: 10, fill: '#8893a8', stroke: '#c4ccda', 'stroke-width': 2 }, g);
    el('rect', { x: 912, y: 274, width: 12, height: 18, rx: 2, fill: C_BLUE }, g);
    tag(1030, 261, 130, B.enc.pin, TR('Drehzahl'), C_HOT);
    wire('M924 283 H965', C_HOT);
    // Lichtschranke kurz vor dem Bandende, an einem Haltewinkel von oben (Flaschen laufen dahinter durch)
    const LX = X0 + B.lsAt * PX;
    text(g, LX - 14, 204, TR('Lichtschranke'), 11, C_DIM, 600, 'end');
    el('rect', { x: LX - 4, y: 196, width: 8, height: 62, fill: '#6b768c' }, g);
    el('rect', { x: LX - 9, y: 258, width: 18, height: 26, rx: 3, fill: C_HOT }, g);
    const beam = el('circle', { cx: LX, cy: 271, r: 5, fill: '#ff6b6f' }, g);
    tag(1030, 184, 130, B.ls.pin, TR('Flasche'), C_HOT);
    wire('M' + (LX + 4) + ' 206 H965', C_HOT);
    el('rect', { x: X1 - 3, y: 322, width: 6, height: 30, fill: '#c4ccda' }, g);
    const mot = el('circle', { cx: X1, cy: 370, r: 20, fill: '#2a4a6e' }, g);
    text(g, X1, 376, 'M', 15, '#fff', 700);
    tag(1030, 348, 130, B.motor.pin, TR('Motor'), C_BLUE);
    wire('M910 370 H965', C_BLUE);
    // Kiste
    el('path', { d: 'M935 430 V500 H1090 V430', fill: '#5a3d1e', stroke: '#c98b3a', 'stroke-width': 2 }, g);
    const boxB = [];
    for (let i = 0; i < 16; i++) boxB.push(el('rect', { x: 943 + (i % 8) * 18, y: i < 8 ? 466 : 434, width: 13, height: 30, rx: 3, fill: '#2e9a4f', visibility: 'hidden' }, g));
    const boxTxt = text(g, 1012, 520, '', 12, '#e0a55a', 700);

    // ================= Signal des Drehgebers
    el('rect', { x: 340, y: 430, width: 330, height: 96, rx: 6, fill: '#0b0e14', stroke: '#3b4659' }, g);
    text(g, 350, 448, TR('Signal an {0} (letzte 50 ms)', B.enc.pin), 11, C_DIM, 700, 'start');
    const SX0 = 350, SX1 = 660, SHI = 462, SLO = 494;
    const sig = el('path', { d: '', class: 'sg', stroke: C_SIG, 'stroke-width': 2, fill: 'none' }, g);
    const sigTxt = text(g, 505, 516, '', 11, C_DIM, 600);

    // ================= Bedienleiste
    const ui = $('scene-ui');
    ui.textContent = '';
    ui.hidden = false;
    const bar = document.createElement('div'); bar.className = 'xbar';
    const bBox = document.createElement('button'); bBox.className = 'secondary'; bBox.id = 'bt-swap'; bBox.textContent = TR('Kiste wechseln');
    bBox.title = TR('Leere Kiste hinstellen');
    bBox.onclick = () => post('sceneCmd', 'swapBox');
    const lb = document.createElement('label'); lb.className = 'chk';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.id = 'bt-bounce'; cb.checked = bounce;
    cb.onchange = () => { bounce = cb.checked; saveState({ btBounce: bounce }); post('sceneParam', { name: 'bounce', value: bounce ? 1 : 0 }); };
    lb.appendChild(cb); lb.appendChild(document.createTextNode(TR(' START prellt')));
    const lr = document.createElement('label'); lr.textContent = TR('Walze: ');
    const sr = document.createElement('select'); sr.id = 'bt-rpm';
    B.rpmChoices.forEach((n) => { const o = document.createElement('option'); o.value = String(n); o.textContent = TR('{0} 1/min', n); sr.appendChild(o); });
    sr.value = String(rpm);
    sr.onchange = () => { rpm = Number(sr.value); saveState({ btRpm: rpm }); post('sceneParam', { name: 'rpm', value: rpm }); };
    lr.appendChild(sr);
    bar.appendChild(bBox); bar.appendChild(lb); bar.appendChild(lr);
    ui.appendChild(bar);

    const encAt = (s) => { const p = Math.PI * B.rollerD / B.slots; const u = ((s % p) + p) % p; return u < p * B.highFrac; };
    function update(out, s) {
      const sc = s && s.scene && s.scene.id === 'bottles' ? s.scene : null;
      const o = out || {};
      // Warnleuchte, Segmente
      const warn = !!o[B.warn.pin];
      glow.setAttribute('opacity', warn ? 0.35 : 0);
      dome.setAttribute('fill', warn ? C_ORA : '#5a3b1f');
      B.seg.forEach((p, i) => segs[i].setAttribute('fill', o[p] ? C_SEG : '#3a1414'));
      if (!sc) {
        status.textContent = TR('Band steht');
        pool.forEach((b) => b.setAttribute('visibility', 'hidden'));
        sig.setAttribute('d', ''); sigTxt.textContent = ''; boxTxt.textContent = TR('Kiste: {0} Flaschen', 0);
        return;
      }
      const moving = sc.speed > 0;
      status.textContent = sc.running ? (sc.speed < sc.rpm / 60 * Math.PI * B.rollerD - 1e-6 ? TR('Band läuft an · Walze {0} 1/min · {1} m/s', sc.rpm, fmt(sc.speed, 2)) : TR('Band läuft · Walze {0} 1/min · {1} m/s', sc.rpm, fmt(sc.speed, 2)))
        : moving ? TR('Band läuft aus · {0} m/s', fmt(sc.speed, 2)) : TR('Band steht · Walze {0} 1/min eingestellt', sc.rpm);
      status.setAttribute('fill', sc.running || moving ? C_HOT : C_DIM);
      mot.setAttribute('fill', sc.running ? C_BLUE : '#2a4a6e');
      dirTxt.setAttribute('visibility', sc.speed > 0 ? 'visible' : 'hidden');
      dash.setAttribute('stroke-dashoffset', (-(sc.s * PX) % 18).toFixed(1));
      disk.setAttribute('transform', 'rotate(' + ((sc.s / (Math.PI * B.rollerD) * 360) % 360).toFixed(1) + ' ' + X1 + ' 310)');
      pool.forEach((b, i) => {
        const x = sc.bottles[i];
        if (x === undefined) { b.setAttribute('visibility', 'hidden'); return; }
        b.setAttribute('visibility', 'visible');
        b.setAttribute('transform', 'translate(' + (X0 + x * PX).toFixed(1) + ',0)');
      });
      beam.setAttribute('fill', sc.blocked ? '#4a2424' : '#ff6b6f');
      btnC.setAttribute('fill', sc.held || pressed ? '#1f8a40' : '#2fbf5b');
      boxB.forEach((r, i) => r.setAttribute('visibility', i < sc.box ? 'visible' : 'hidden'));
      boxTxt.textContent = sc.box === 1 ? TR('Kiste: 1 Flasche') : TR('Kiste: {0} Flaschen', sc.box);
      // Signal der letzten 50 ms (aus Bandweg und Tempo gerechnet)
      const win = 0.05, n = 620;
      let d = '', prev = null;
      for (let i = 0; i <= n; i++) {
        const dt = win * (1 - i / n);
        const lv = sc.speed > 0 ? encAt(sc.s - sc.speed * dt) : sc.enc;
        const x = (SX0 + (SX1 - SX0) * i / n).toFixed(1), y = lv ? SHI : SLO;
        if (prev === null) d = 'M' + x + ' ' + y; else if (lv !== prev) d += ' H' + x + ' V' + y;
        prev = lv;
      }
      d += ' H' + SX1;
      sig.setAttribute('d', d);
      const hz = sc.speed / (Math.PI * B.rollerD) * B.slots;
      sigTxt.textContent = !moving ? TR('Walze steht') : Math.abs(hz - sc.rpm / 60 * B.slots) < 0.01 ? fmt(hz, 0) + ' Hz · T = ' + fmt(1000 / hz, 1) + ' ms' : TR('Hoch- oder Auslauf · gerade {0} Hz', fmt(hz, 0));
    }
    return { update: update, init() {
      post('scene', { id: 'bottles' });
      post('sceneParam', { name: 'dip', value: dip });
      post('sceneParam', { name: 'bounce', value: bounce ? 1 : 0 });
      post('sceneParam', { name: 'rpm', value: rpm });
    } };
  }
`;
