/**
 * Markise mit Windwächter unter „Sketch → Lernsituation“:
 * links das Bedienpult im Café (Anzeige Windstufe, Warnleuchte, TASTER, DIP-Schalter GRENZSTUFE), rechts die
 * Hauswand mit Markise (Kassette mit Rohrmotor und Endschalter), Tisch, Anemometer am Mast und Windlinien, unten das
 * Signal des Anemometers der letzten Sekunde. Bedienleiste: Wind von Hand (Schieber 0 … 100 km/h, sceneParam
 * 'wind') oder „Gewitter“ (sceneParam 'storm'), „TASTER prellt“ (sceneParam 'bounce'). TASTER: Maus gedrückt
 * halten (sceneParam 'taster' 1/0), DIP-Schalter anklicken (sceneParam 'dip' 0 … 15).
 * Darstellung NUR aus dem Snapshot (`scene.id === 'awning'`, Warnleuchte und Segmente aus den Ausgängen); keine
 * Animation in Wandzeit. Keine Auswertung.
 * Das Skript darf weder Backticks noch Dollar-Klammer-Ausdrücke enthalten (Template-String in webview.ts).
 */
export const AWNING_JS = String.raw`
  // ---------- Markise mit Windwächter ----------
  function drawAwning(g, part, id) {
    const A = DATA.awning;
    const C_TXT = '#e8edf5', C_DIM = '#9aa7bd', C_LINE = '#5b6b82', C_HOT = '#ffd23f', C_BLUE = '#4da3ff', C_ORA = '#ff9a3c', C_SEG = '#ff4d4d', C_SIG = '#5fd4e0', C_RED = '#ff5a5f';
    const fmt = (x, d) => x.toFixed(d).replace('.', DEC);
    const st0 = vscode.getState() || {};
    let dip = typeof st0.awDip === 'number' ? st0.awDip : A.dip0;
    let bounce = typeof st0.awBounce === 'boolean' ? st0.awBounce : true;
    let wind = typeof st0.awWind === 'number' ? st0.awWind : A.wind0;
    let storm = st0.awStorm === true;
    function tag(cx, y, w, title, sub, color) {
      el('rect', { x: cx - w / 2, y: y, width: w, height: 44, rx: 7, fill: '#10151f', stroke: color, 'stroke-width': 1.5 }, g);
      // seit 0.21.0: Pin und Funktionswort (z. B. „PA9“ / „Motor“)
      text(g, cx, sub ? y + 20 : y + 27, title, 15, color, 700);
      if (sub) text(g, cx, y + 36, sub, 12, color, 600);
    }
    const wire = (d, color) => el('path', { d: d, stroke: color || C_LINE, 'stroke-width': 1.8, fill: 'none', 'stroke-dasharray': '4 3' }, g);
    text(g, 550, 18, TR(part.label), 18, C_TXT, 600);
    const status = text(g, 22, 44, '', 13, C_HOT, 700, 'start');

    // ================= Bedienpult (im Café)
    el('rect', { x: 10, y: 56, width: 300, height: 470, rx: 8, fill: '#121927', stroke: '#33405a' }, g);
    text(g, 160, 74, TR('Bedienpult im Café'), 11.5, C_DIM, 700);
    // Anzeige
    el('rect', { x: 34, y: 86, width: 66, height: 96, rx: 6, fill: '#0b0e14', stroke: '#3b4659' }, g);
    const SEGR = [[48, 94, 38, 7], [86, 100, 7, 32], [86, 136, 7, 32], [48, 166, 38, 7], [41, 136, 7, 32], [41, 100, 7, 32], [48, 130, 38, 7]];
    const segs = SEGR.map((r) => el('rect', { x: r[0], y: r[1], width: r[2], height: r[3], rx: 3, fill: '#3a1414' }, g));
    text(g, 67, 198, TR('Windstufe'), 10.5, C_DIM, 600);
    tag(225, 112, 130, 'PB0 … PB6', TR('Segmente'), C_SEG);
    wire('M100 134 H160', C_SEG);
    // Warnleuchte
    const glow = el('circle', { cx: 67, cy: 236, r: 30, fill: C_ORA, opacity: 0 }, g);
    const dome = el('path', { d: 'M53 252 V230 A14 14 0 0 1 81 230 V252 Z', fill: '#5a3b1f', stroke: '#ffcb8f', 'stroke-width': 1.2 }, g);
    el('rect', { x: 46, y: 252, width: 42, height: 8, rx: 2, fill: '#6b768c' }, g);
    text(g, 67, 278, TR('Warnleuchte'), 10.5, C_DIM, 600);
    tag(225, 216, 130, A.warn.pin, TR('Warnung'), C_ORA);
    wire('M88 238 H160', C_ORA);
    // TASTER
    const btn = el('g', { class: 'btn', cursor: 'pointer', role: 'button', 'aria-label': TR('TASTER') }, g);
    const btnC = el('circle', { cx: 67, cy: 322, r: 24, fill: '#3d7be0', stroke: '#24508f', 'stroke-width': 2 }, btn);
    text(btn, 67, 327, '▲▼', 13, '#0b1a33', 800);
    text(g, 67, 362, TR('TASTER'), 11.5, C_TXT, 700);
    xn(text(g, 67, 376, TR('gedrückt halten'), 9.5, C_DIM));
    tag(225, 300, 130, A.taster.pin, TR('Taster'), C_HOT);
    wire('M91 322 H160', C_HOT);
    let pressed = false;
    const press = (on) => { if (on === pressed) return; pressed = on; btnC.setAttribute('fill', on ? '#2a5aa8' : '#3d7be0'); post('sceneParam', { name: 'taster', value: on ? 1 : 0 }); };
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); try { btn.setPointerCapture(e.pointerId); } catch (x) {} press(true); });
    btn.addEventListener('pointerup', () => press(false));
    btn.addEventListener('pointercancel', () => press(false));
    btn.addEventListener('lostpointercapture', () => press(false));
    // DIP-Schalter gegen GND
    text(g, 160, 400, TR('GRENZSTUFE'), 11, C_DIM, 600);
    el('rect', { x: 40, y: 408, width: 240, height: 58, rx: 4, fill: '#2a64b8', stroke: '#1b427a' }, g);
    text(g, 50, 420, 'ON', 9, '#dfe9fb', 700, 'start');
    const knobs = [], switches = [];
    for (let j = 0; j < 4; j++) {
      const bit = 3 - j, x = 62 + j * 56;
      const sw = switches[bit] = el('g', { cursor: 'pointer', role: 'switch', 'aria-label': A.dip[bit] }, g);
      el('rect', { x: x, y: 414, width: 26, height: 46, rx: 3, fill: '#f1f1f1' }, sw);
      knobs[bit] = el('rect', { x: x + 4, y: 418, width: 18, height: 18, rx: 2, fill: '#4a4f58' }, sw);
      sw.addEventListener('click', () => { dip ^= 1 << bit; saveState({ awDip: dip }); post('sceneParam', { name: 'dip', value: dip }); drawDip(); });
      text(g, x + 13, 480, A.dip[bit], 11, C_TXT, 700);
      text(g, x + 13, 493, String(1 << bit), 10, C_DIM);
    }
    const dipTxt = text(g, 160, 514, '', 11.5, C_TXT, 600);
    function drawDip() {
      for (let bit = 0; bit < 4; bit++) { knobs[bit].setAttribute('y', (dip >> bit) & 1 ? 418 : 438); switches[bit].setAttribute('aria-checked', (dip >> bit) & 1 ? 'true' : 'false'); }
      const bin = [3, 2, 1, 0].map((b) => (dip >> b) & 1).join('');
      dipTxt.textContent = TR('ON: {0}₂ = {1} · Pins lesen {2}₂', bin, dip, [3, 2, 1, 0].map((b) => (dip >> b) & 1 ? 0 : 1).join(''));
    }
    drawDip();

    // ================= Hauswand, Markise
    const GY = 470, WX = 360, P0x = 372, P0y = 168, LEN = 380, ANG = 15 * Math.PI / 180;
    // Hauswand in derselben Schrägansicht wie die Markise (Tiefe entlang DVX/DVY)
    const DVX = 64, DVY = -30, K0 = -0.1, K1 = 1.8, TOP = 96;
    const W = (k, y) => (WX + DVX * k).toFixed(1) + ' ' + (y + DVY * k).toFixed(1);
    const quad = (k0, y0, k1, y1) => 'M' + W(k0, y0) + ' L' + W(k1, y0) + ' L' + W(k1, y1) + ' L' + W(k0, y1) + ' Z';
    // Boden der Terrasse
    el('path', { d: 'M' + W(K0, GY) + ' L' + W(K1, GY) + ' L1095 ' + (GY + DVY * K1) + ' L1095 ' + (GY + DVY * K0) + ' Z', fill: '#262c38', stroke: 'none' }, g);
    for (let k = 0.3; k < K1; k += 0.4) el('path', { d: 'M' + W(k, GY) + ' L1095 ' + (GY + DVY * k).toFixed(1), stroke: '#2f3644', 'stroke-width': 1 }, g);
    el('path', { d: 'M' + W(K0, GY) + ' L1095 ' + (GY + DVY * K0).toFixed(1), stroke: '#6b768c', 'stroke-width': 3 }, g);
    // Stirnseite des Hauses und Wandfläche
    el('rect', { x: 318, y: TOP + DVY * K0, width: WX + DVX * K0 - 318, height: GY - TOP, fill: '#2b2f38', stroke: '#5c6478' }, g);
    el('path', { d: quad(K0, TOP, K1, GY), fill: '#3b3f4a', stroke: '#5c6478', 'stroke-width': 1.2 }, g);
    for (let y = TOP + 16; y < GY; y += 18) el('path', { d: 'M' + W(K0, y) + ' L' + W(K1, y), stroke: '#4a505e', 'stroke-width': 1 }, g);
    el('path', { d: quad(K0 - 0.02, TOP - 6, K1 + 0.02, TOP), fill: '#5c6478' }, g);
    el('path', { d: quad(0.15, GY - 150, 0.5, GY), fill: '#20252f', stroke: '#6b768c', 'stroke-width': 1.2 }, g);
    el('circle', { cx: WX + DVX * 0.44, cy: GY - 72 + DVY * 0.44, r: 2.2, fill: '#9aa7bd' }, g);
    text(g, WX + DVX * 0.33, GY - 160 + DVY * 0.33, TR('Tür'), 9.5, C_DIM, 600);
    el('path', { d: quad(0.75, 280, 1.3, 350), fill: '#2b4766', stroke: '#8893a8', 'stroke-width': 1.5 }, g);
    el('path', { d: 'M' + W(1.025, 280) + ' L' + W(1.025, 350) + ' M' + W(0.75, 315) + ' L' + W(1.3, 315), stroke: '#8893a8', 'stroke-width': 1.2 }, g);
    text(g, 1088, GY - 2, TR('Terrasse'), 10, C_DIM, 600, 'end');
    // Tisch und Stühle
    const table = (x) => {
      el('rect', { x: x - 34, y: 408, width: 68, height: 6, rx: 2, fill: '#8a6a45' }, g);
      el('rect', { x: x - 3, y: 414, width: 6, height: 52, fill: '#6b5236' }, g);
      el('rect', { x: x - 18, y: 464, width: 36, height: 5, fill: '#6b5236' }, g);
      el('path', { d: 'M' + (x - 62) + ' ' + GY + ' V430 H' + (x - 42) + ' V' + GY + ' M' + (x - 62) + ' 430 V396', stroke: '#8a6a45', 'stroke-width': 4, fill: 'none' }, g);
      el('path', { d: 'M' + (x + 62) + ' ' + GY + ' V430 H' + (x + 42) + ' V' + GY + ' M' + (x + 62) + ' 430 V396', stroke: '#8a6a45', 'stroke-width': 4, fill: 'none' }, g);
      el('path', { d: 'M' + (x - 8) + ' 408 v-14 h10 v14', fill: '#d9e1ee', stroke: '#9aa7bd' }, g);
    };
    table(520); table(690);
    // Markise schräg von vorn: Tuch (Fläche mit Streifen), zwei Arme, Fallstange mit Volant, Kassette als Kasten
    const NS = 8;
    const armN = el('path', { d: '', stroke: '#a9b3c4', 'stroke-width': 4, fill: 'none', 'stroke-linecap': 'round' }, g);
    const bands = [];
    for (let i = 0; i < NS; i++) bands.push(el('path', { d: '', fill: i % 2 ? '#f3e9dc' : '#c0392b', stroke: 'none' }, g));
    const edge = el('path', { d: '', stroke: '#7a2219', 'stroke-width': 1.2, fill: 'none' }, g);
    const valance = el('path', { d: '', fill: '#c0392b', stroke: '#7a2219', 'stroke-width': 1.2 }, g);
    const bar = el('path', { d: '', stroke: '#d8dde6', 'stroke-width': 5, 'stroke-linecap': 'round', fill: 'none' }, g);
    const armF = el('path', { d: '', stroke: '#c4ccda', 'stroke-width': 4, fill: 'none', 'stroke-linecap': 'round' }, g);
    const CL = 1.3;  // Länge der Kassette in Tuchbreiten (Tuch sitzt bei 0 … 1, Kassette ragt hinten über)
    el('path', { d: 'M' + WX + ' ' + (P0y - 16) + ' l' + (DVX * CL) + ' ' + (DVY * CL) + ' h14 v30 l' + (-DVX * CL) + ' ' + (-DVY * CL) + ' h-14 Z', fill: '#c9ced8', stroke: '#8a94a6', 'stroke-width': 1.2 }, g);
    el('rect', { x: WX + DVX * CL, y: P0y - 16 + DVY * CL, width: 14, height: 30, rx: 3, fill: '#b4bac6', stroke: '#8a94a6', 'stroke-width': 1.2 }, g);
    el('rect', { x: WX, y: P0y - 16, width: 30, height: 30, rx: 4, fill: '#d8dde6', stroke: '#8a94a6', 'stroke-width': 1.5 }, g);
    const mot = el('circle', { cx: WX + 13, cy: P0y - 1, r: 10, fill: '#2a4a6e' }, g);
    text(g, WX + 13, P0y + 4, 'M', 11, '#fff', 700);
    const motArrow = text(g, WX + 13, P0y + 34, '', 13, C_BLUE, 800);
    const endsw = el('rect', { x: WX + 24, y: P0y - 12, width: 8, height: 12, rx: 2, fill: '#4a4f58', stroke: '#2b2f36' }, g);
    text(g, WX - 4, P0y + 30, TR('Kassette'), 9.5, C_DIM, 600, 'end');
    // Anschlüsse oben in einer Reihe
    tag(560, 50, 120, A.in.pin, TR('Einfahren'), C_BLUE);
    tag(700, 50, 120, A.out.pin, TR('Ausfahren'), C_BLUE);
    tag(840, 50, 120, A.end.pin, TR('Endschalter'), C_HOT);
    wire('M' + (WX + 6) + ' ' + (P0y - 16) + ' V100 H560 V94', C_BLUE);
    wire('M' + (WX + 16) + ' ' + (P0y - 16) + ' V106 H700 V94', C_BLUE);
    wire('M' + (WX + 28) + ' ' + (P0y - 12) + ' V112 H840 V94', C_HOT);
    // Anemometer am Mast
    const MX = 905, MY = 214;
    el('rect', { x: MX - 3, y: MY, width: 6, height: GY - MY, fill: '#8893a8' }, g);
    el('circle', { cx: MX, cy: MY - 4, r: 5, fill: '#c4ccda' }, g);
    const star = el('g', {}, g);
    for (let k = 0; k < 3; k++) {
      const a = k * 120 * Math.PI / 180, x = MX + Math.cos(a) * 30, y = MY - 4 + Math.sin(a) * 9;
      el('path', { d: 'M' + MX + ' ' + (MY - 4) + ' L' + x.toFixed(1) + ' ' + y.toFixed(1), stroke: '#c4ccda', 'stroke-width': 2 }, star);
      el('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: 7, fill: '#e6ebf3', stroke: '#8893a8' }, star);
    }
    text(g, MX, MY - 26, TR('Anemometer'), 10.5, C_DIM, 600);
    tag(1030, 300, 130, A.wind.pin, TR('Wind'), C_HOT);
    wire('M' + (MX + 3) + ' 322 H965', C_HOT);
    // Wind
    const windTxt = text(g, 1030, 386, '', 14, C_TXT, 700);
    const windSub = text(g, 1030, 404, '', 10.5, C_DIM, 600);
    const streaks = [];
    for (let i = 0; i < 5; i++) streaks.push(el('path', { d: 'M780 ' + (236 + i * 30) + ' H' + (880 - (i % 2) * 30), stroke: '#8fb6e8', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-dasharray': '22 26', fill: 'none', opacity: 0 }, g));
    const warnTxt = text(g, 600, 300, '', 12.5, C_RED, 700);

    // ================= Signal des Anemometers
    el('rect', { x: 340, y: 482, width: 750, height: 64, rx: 6, fill: '#0b0e14', stroke: '#3b4659' }, g);
    text(g, 350, 498, TR('Signal an {0} (letzte Sekunde)', A.wind.pin), 11, C_DIM, 700, 'start');
    const SX0 = 350, SX1 = 900, SHI = 508, SLO = 536;
    const sig = el('path', { d: '', class: 'sg', stroke: C_SIG, 'stroke-width': 2, fill: 'none' }, g);
    const sigTxt = text(g, 995, 526, '', 11.5, C_DIM, 600);

    // ================= Bedienleiste
    const ui = $('scene-ui');
    ui.textContent = '';
    ui.hidden = false;
    const xb = document.createElement('div'); xb.className = 'xbar';
    const lm = document.createElement('label'); lm.textContent = TR('Wind: ');
    const sm = document.createElement('select'); sm.id = 'aw-mode';
    [['hand', TR('einstellen')], ['storm', TR('Gewitter (60 s)')]].forEach((m) => { const o = document.createElement('option'); o.value = m[0]; o.textContent = m[1]; sm.appendChild(o); });
    sm.value = storm ? 'storm' : 'hand';
    lm.appendChild(sm);
    const ls = document.createElement('label');
    const rg = document.createElement('input'); rg.type = 'range'; rg.id = 'aw-wind'; rg.min = '0'; rg.max = String(A.windMax); rg.step = '1'; rg.value = String(wind);
    const rv = document.createElement('span'); rv.id = 'aw-wind-v';
    const showWind = () => { rv.textContent = ' ' + wind + ' km/h'; rg.disabled = storm; };
    rg.oninput = () => { wind = Number(rg.value); showWind(); saveState({ awWind: wind }); post('sceneParam', { name: 'wind', value: wind }); };
    sm.onchange = () => { storm = sm.value === 'storm'; showWind(); saveState({ awStorm: storm }); post('sceneParam', { name: 'storm', value: storm ? 1 : 0 }); };
    ls.appendChild(rg); ls.appendChild(rv); showWind();
    const lb = document.createElement('label'); lb.className = 'chk';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.id = 'aw-bounce'; cb.checked = bounce;
    cb.onchange = () => { bounce = cb.checked; saveState({ awBounce: bounce }); post('sceneParam', { name: 'bounce', value: bounce ? 1 : 0 }); };
    lb.appendChild(cb); lb.appendChild(document.createTextNode(TR(' TASTER prellt')));
    xb.appendChild(lm); xb.appendChild(ls); xb.appendChild(lb);
    ui.appendChild(xb);

    function geom(pos, t, w) {
      const l = Math.max(0.02, pos) * LEN;
      const fx = P0x + Math.cos(ANG) * l, fy = P0y + Math.sin(ANG) * l;
      const sag = 4 + Math.min(14, w * 0.15) * (0.6 + 0.4 * Math.sin(t * 9));
      return { fx: fx, fy: fy, my: (P0y + fy) / 2 + sag * pos };
    }
    function update(out, s) {
      const sc = s && s.scene && s.scene.id === 'awning' ? s.scene : null;
      const o = out || {};
      const warn = !!o[A.warn.pin];
      glow.setAttribute('opacity', warn ? 0.35 : 0);
      dome.setAttribute('fill', warn ? C_ORA : '#5a3b1f');
      A.seg.forEach((p, i) => segs[i].setAttribute('fill', o[p] ? C_SEG : '#3a1414'));
      const pos = sc ? sc.pos : 0, t = sc ? sc.t : 0, w = sc ? sc.wind : wind;
      const q = geom(pos, t, w);
      const show = pos > 0.03;
      const P = (u, k) => {  // u: 0 Kassette … 1 Fallstange, k: 0 vorn … 1 hinten (Tiefe)
        const x = P0x + (q.fx - P0x) * u, y = P0y + (q.fy - P0y) * u + 4 * u * (1 - u) * (q.my - (P0y + q.fy) / 2);
        const kk = 0.08 + k * 0.97;
        return [x + DVX * kk, y + DVY * kk];
      };
      const pt = (a) => a[0].toFixed(1) + ' ' + a[1].toFixed(1);
      bands.forEach((bd, i) => {
        if (!show) { bd.setAttribute('d', ''); return; }
        const k0 = i / NS, k1 = (i + 1) / NS;
        let d = 'M' + pt(P(0, k0));
        for (let u = 0.25; u <= 1.001; u += 0.25) d += ' L' + pt(P(u, k0));
        d += ' L' + pt(P(1, k1));
        for (let u = 0.75; u >= -0.001; u -= 0.25) d += ' L' + pt(P(u, k1));
        bd.setAttribute('d', d + ' Z');
      });
      let ed = '';
      if (show) { ed = 'M' + pt(P(0, 0)); for (let u = 0.25; u <= 1.001; u += 0.25) ed += ' L' + pt(P(u, 0)); }
      edge.setAttribute('d', ed);
      const F0 = P(1, 0), F1 = P(1, 1);
      bar.setAttribute('d', show ? 'M' + pt(F0) + ' L' + pt(F1) : '');
      const flap = Math.min(9, w * 0.12) * Math.sin(t * 11);
      let vd = '';
      if (show) {
        const n = 7, hgt = 26;
        vd = 'M' + pt(F1) + ' L' + pt(F0) + ' l' + flap.toFixed(1) + ' ' + hgt;
        for (let i = 1; i <= n; i++) {
          const x = F0[0] + (F1[0] - F0[0]) * i / n + flap, y = F0[1] + (F1[1] - F0[1]) * i / n + hgt;
          const xm = F0[0] + (F1[0] - F0[0]) * (i - 0.5) / n + flap, ym = F0[1] + (F1[1] - F0[1]) * (i - 0.5) / n + hgt + 7;
          vd += ' Q' + xm.toFixed(1) + ' ' + ym.toFixed(1) + ' ' + x.toFixed(1) + ' ' + y.toFixed(1);
        }
        vd += ' Z';
      }
      valance.setAttribute('d', vd);
      const sh = (k) => [WX + 8 + DVX * k, P0y + 24 + DVY * k];
      const armPath = (k) => { const S = sh(k), E = P(1, k); return 'M' + pt(S) + ' L' + pt([(S[0] + E[0]) / 2, (S[1] + E[1]) / 2 + 22 * (1 - pos)]) + ' L' + pt([E[0], E[1] + 3]); };
      armF.setAttribute('d', show ? armPath(0.15) : ''); armN.setAttribute('d', show ? armPath(0.85) : '');
      if (!sc) {
        status.textContent = TR('Markise eingefahren');
        status.setAttribute('fill', C_DIM);
        sig.setAttribute('d', ''); sigTxt.textContent = ''; windTxt.textContent = wind + ' km/h'; windSub.textContent = storm ? TR('Gewitter') : TR('Wind'); warnTxt.textContent = '';
        endsw.setAttribute('fill', C_HOT); motArrow.textContent = '';
        streaks.forEach((p) => p.setAttribute('opacity', 0));
        return;
      }
      const pct = Math.round(sc.pos * 100);
      status.textContent = sc.conflict ? TR('AUSFAHREN und EINFAHREN gleichzeitig HIGH · Motor blockiert')
        : sc.dir > 0 ? TR('Markise fährt aus · {0} %', pct) : sc.dir < 0 ? TR('Markise fährt ein · {0} %', pct)
        : sc.pos >= 1 ? TR('Markise ganz ausgefahren{0}', sc.outOn ? TR(' · Motor hat selbst abgeschaltet') : '')
        : sc.endHigh ? TR('Markise eingefahren{0}', sc.inOn ? TR(' · Motor drückt gegen den Anschlag') : '') : TR('Markise steht · {0} % ausgefahren', pct);
      status.setAttribute('fill', sc.conflict ? C_RED : sc.dir !== 0 ? C_HOT : C_DIM);
      warnTxt.textContent = sc.conflict ? TR('⚠ beide Wicklungen bestromt') : '';
      mot.setAttribute('fill', sc.conflict ? C_RED : sc.outOn ? C_BLUE : sc.inOn ? C_ORA : '#2a4a6e');
      motArrow.textContent = sc.conflict ? '!' : sc.dir > 0 ? '→' : sc.dir < 0 ? '←' : '';
      motArrow.setAttribute('fill', sc.conflict ? C_RED : sc.dir > 0 ? C_BLUE : C_ORA);
      endsw.setAttribute('fill', sc.endHigh ? C_HOT : '#4a4f58');
      const rot = sc.angle * Math.PI / 180;
      const kids = star.children;
      for (let k = 0; k < 3; k++) {
        const a = rot + k * 120 * Math.PI / 180, x = MX + Math.cos(a) * 30, y = MY - 4 + Math.sin(a) * 9;
        kids[2 * k].setAttribute('d', 'M' + MX + ' ' + (MY - 4) + ' L' + x.toFixed(1) + ' ' + y.toFixed(1));
        kids[2 * k + 1].setAttribute('cx', x.toFixed(1)); kids[2 * k + 1].setAttribute('cy', y.toFixed(1));
      }
      windTxt.textContent = fmt(sc.wind, 0) + ' km/h';
      windSub.textContent = sc.storm ? TR('Gewitter') : TR('Wind (eingestellt)');
      streaks.forEach((p, i) => { p.setAttribute('opacity', Math.min(0.9, sc.wind / 50).toFixed(2)); p.setAttribute('stroke-dashoffset', (-(sc.t * sc.wind * 3 + i * 17) % 48).toFixed(1)); });
      // Signal der letzten Sekunde aus den Flanken
      const xOf = (ago) => SX1 - (SX1 - SX0) * Math.min(1, ago);
      const ev = sc.edges;
      let lv = ev.length ? !ev[0][1] : sc.level;
      if (!ev.length) lv = sc.level;
      let d = 'M' + SX0 + ' ' + (lv ? SHI : SLO);
      ev.forEach((e) => { const x = xOf(e[0]).toFixed(1); d += ' H' + x + ' V' + (e[1] ? SHI : SLO); lv = e[1]; });
      d += ' H' + SX1;
      sig.setAttribute('d', d);
      sigTxt.textContent = sc.hz < 0.05 ? TR('kein Wind · keine Impulse') : 'f = ' + fmt(sc.hz, 1) + ' Hz · T = ' + fmt(1000 / sc.hz, 1) + ' ms';
      btnC.setAttribute('fill', sc.held || pressed ? '#2a5aa8' : '#3d7be0');
    }
    return { update: update, init() {
      post('scene', { id: 'awning' });
      post('sceneParam', { name: 'dip', value: dip });
      post('sceneParam', { name: 'bounce', value: bounce ? 1 : 0 });
      post('sceneParam', { name: 'wind', value: wind });
      post('sceneParam', { name: 'storm', value: storm ? 1 : 0 });
    } };
  }
`;
