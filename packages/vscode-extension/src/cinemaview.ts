/**
 * Kinosaal mit dimmbarem Licht unter „Lernsituation“ (seit 0.33.0): links der Vorführraum mit zwei Tastern, in der Mitte der
 * Saal von hinten (Leinwand, Vorhang, Publikum, Deckenlampen), rechts D/A-Wandler (dacview.ts) und Dimmer.
 * Auf der Leinwand spielt Machinula; der Film läuft mit der simulierten Zeit. Darstellung NUR aus dem Snapshot (scene.id 'cinema').
 * Das Skript darf weder Backticks noch Dollar-Klammer-Ausdrücke enthalten (Template-String in webview.ts).
 */
import { MACHINULA_SVG } from './machinulaview.ts';

const STAR = JSON.stringify(MACHINULA_SVG.replace(/^<svg[^>]*>|<\/svg>$/g, '').replace(/ id="[^"]*"/g, '')).replace(/</g, '\\u003c');

export const CINEMA_JS = String.raw`
  // ---------- Kinosaal mit dimmbarem Licht ----------
  function drawCinema(g, part, id) {
    const K = DATA.cinema;
    const C_TXT = '#e8edf5', C_DIM = '#9aa7bd', C_HOT = '#ffd23f', C_GRN = '#4cd07d', C_LAMP = '#ffdf9a';
    const wire = (d, color) => el('path', { d: d, stroke: color, 'stroke-width': 1.6, fill: 'none', 'stroke-dasharray': '4 3' }, g);
    const defs = el('defs', {}, g);
    const grad = (kind, name, attrs, stops) => { const q = el(kind, Object.assign({ id: name + id }, attrs), defs); stops.forEach((s) => el('stop', { offset: s[0], 'stop-color': s[1], 'stop-opacity': s[2] }, q)); return 'url(#' + name + id + ')'; };
    const clip = (name, a) => { const c = el('clipPath', { id: name + id }, defs); el('rect', a, c); return 'url(#' + name + id + ')'; };
    text(g, 550, 18, TR(part.label), 18, C_TXT, 600);

    // ================= Vorführraum: zwei Taster gegen GND
    el('rect', { x: 10, y: 50, width: 176, height: 420, rx: 10, fill: '#121927', stroke: '#33405a' }, g);
    text(g, 98, 72, TR('Vorführraum'), 12, C_DIM, 700);
    function button(y, name, label, tag, sig, color, dark, icon) {
      const b = el('g', { class: 'btn', cursor: 'pointer', tabindex: 0, role: 'button', 'aria-label': TR('{0} (gedrückt halten, auch Leertaste)', label) }, g);
      el('circle', { cx: 98, cy: y, r: 33, fill: '#0b0f17', stroke: '#4a566c', 'stroke-width': 2 }, b);
      const c = el('circle', { cx: 98, cy: y, r: 26, fill: color, stroke: dark, 'stroke-width': 2 }, b);
      el('path', { d: icon, transform: 'translate(98 ' + y + ')', fill: '#10151f', stroke: '#10151f', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, b);
      text(g, 98, y + 52, label, 13.5, C_TXT, 700);
      wire('M98 ' + (y + 60) + ' V' + (y + 72), color);
      pinTag(g, 98, y + 72, sig.pin, tag, color);
      let on = false;
      const press = (v) => { if (v === on) return; on = v; post('sceneParam', { name: name, value: v ? 1 : 0 }); };
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) {} press(true); });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => b.addEventListener(t, () => press(false)));
      const key = (e) => e.key === ' ' || e.key === 'Enter';
      b.addEventListener('keydown', (e) => { if (key(e)) { e.preventDefault(); press(true); } });
      b.addEventListener('keyup', (e) => { if (key(e)) { e.preventDefault(); press(false); } });
      b.addEventListener('blur', () => press(false));
      return (v) => { c.setAttribute('fill', v ? dark : color); };
    }
    const bFilm = button(114, 'film', TR('Film ab'), TR('Film'), K.film, C_GRN, '#268a4b', 'M-7 -11 L12 0 L-7 11 Z');
    const bLight = button(334, 'light', TR('Licht an'), TR('Licht'), K.light, C_HOT, '#b38f14', 'M-6 5 a10 10 0 1 1 12 0 v4 h-12 Z M-4 13 h8');

    // ================= Saal von hinten
    const HX = 200, HY = 50, HW = 530, HH = 420, MX = HX + HW / 2;
    const hall = el('g', { 'clip-path': clip('ckh', { x: HX, y: HY, width: HW, height: HH, rx: 10 }) }, g);
    el('rect', { x: HX, y: HY, width: HW, height: HH, fill: '#6b4a3c' }, hall);
    const WL = 282, WR = 648, WT = 112, WB = 326;           // Wand mit der Leinwand
    el('path', { d: 'M' + HX + ' ' + HY + ' H' + (HX + HW) + ' L' + WR + ' ' + WT + ' H' + WL + ' Z', fill: '#7d6353' }, hall);
    el('path', { d: 'M' + HX + ' ' + HY + ' L' + WL + ' ' + WT + ' V' + WB + ' L' + HX + ' 402 Z', fill: '#8c4038' }, hall);
    el('path', { d: 'M' + (HX + HW) + ' ' + HY + ' L' + WR + ' ' + WT + ' V' + WB + ' L' + (HX + HW) + ' 402 Z', fill: '#8c4038' }, hall);
    // Wandfelder
    [0.12, 0.42, 0.72].forEach((a) => [0, 1].forEach((side) => {
      const at = (k, v) => { const x = HX + (WL - HX) * k, top = HY + (WT - HY) * k, bot = 402 + (WB - 402) * k; return (side ? 2 * MX - x : x).toFixed(1) + ' ' + (top + (bot - top) * v).toFixed(1); };
      el('path', { d: 'M' + at(a, 0.16) + ' L' + at(a + 0.2, 0.16) + ' L' + at(a + 0.2, 0.9) + ' L' + at(a, 0.9) + ' Z', fill: '#a14f44', stroke: '#c9836f', 'stroke-opacity': 0.5, 'stroke-width': 1 }, hall);
    }));
    el('rect', { x: WL, y: WT, width: WR - WL, height: WB - WT, fill: '#5b3b34' }, hall);
    el('path', { d: 'M' + WL + ' ' + WB + ' H' + WR + ' L' + (HX + HW) + ' 402 V480 H' + HX + ' V402 Z', fill: '#5a4038' }, hall);
    // Lichtkegel der Deckenlampen (nur sichtbar, wenn das Licht an ist)
    const cone = grad('linearGradient', 'ckc', { x1: 0, y1: 0, x2: 0, y2: 1 }, [[0, C_LAMP, 0.42], [0.62, C_LAMP, 0]]);
    const LAMPS = [[-168, 76, 1], [0, 76, 1], [168, 76, 1], [-116, 100, 0.72], [0, 100, 0.72], [116, 100, 0.72]].map((l) => [MX + l[0], l[1], l[2]]);
    const cones = el('g', {}, hall);
    LAMPS.slice(0, 3).forEach((l) => el('path', { d: 'M' + (l[0] - 14) + ' ' + l[1] + ' H' + (l[0] + 14) + ' L' + (l[0] + 92) + ' 400 H' + (l[0] - 92) + ' Z', fill: cone }, cones));
    // Vorhang
    const fold = (x0, dir) => { for (let i = 0; i < 4; i++) el('path', { d: 'M' + (x0 + dir * i * 8) + ' 118 h' + (dir * 8) + ' V300 q' + (-dir * 4) + ' 8 ' + (-dir * 8) + ' 0 Z', fill: i % 2 ? '#c23446' : '#a02637' }, hall); };
    fold(WL + 2, 1); fold(WR - 2, -1);
    el('path', { d: 'M' + WL + ' 112 H' + WR + ' V122 ' + Array.from({ length: 12 }, () => 'q-15.25 12 -30.5 0').join(' ') + ' Z', fill: '#b32b3d' }, hall);

    // Publikum: vier Reihen, nach vorn (zur Leinwand) kleiner
    const HAIR = ['#3a2a22', '#8a5a2b', '#d8b26a', '#1f1b1a', '#a5482c', '#6d6a68', '#4b2f1d', '#c9c3ba'], WEAR = ['#3f6fa8', '#4f8f5e', '#c98b3a', '#7a5aa8', '#a8434f', '#3d8f96'];
    let r = 7; const rnd = () => (r = (r * 73 + 41) % 997) / 997;
    [[338, 0.56, 13], [361, 0.74, 11], [391, 0.98, 9], [430, 1.3, 8]].forEach((row) => {
      const y = row[0], s = row[1], n = row[2], w = 42 * s;
      for (let i = 0; i < n; i++) {
        const x = MX + (i - (n - 1) / 2) * w * 1.08;
        if (rnd() < 0.72) {
          el('rect', { x: x - 13 * s, y: y - 7 * s, width: 26 * s, height: 20 * s, rx: 8 * s, fill: WEAR[Math.floor(rnd() * 6)] }, hall);
          el('circle', { cx: x, cy: y - 13 * s, r: 9.5 * s, fill: HAIR[Math.floor(rnd() * 8)] }, hall);
        }
        el('rect', { x: x - w / 2 + 1.5, y: y, width: w - 3, height: 60 * s, rx: 7 * s, fill: '#96283a', stroke: '#5e1522', 'stroke-width': 1.2 }, hall);
        el('rect', { x: x - w / 2 + 5 * s, y: y + 4 * s, width: w - 10 * s, height: 9 * s, rx: 4 * s, fill: '#b94355' }, hall);
      }
    });
    const shade = el('rect', { x: HX, y: HY, width: HW, height: HH, fill: '#04060c', opacity: 0 }, hall);
    // Deckenlampen über der Dunkelheit
    const halo = grad('radialGradient', 'ckl', {}, [[0, '#fff6d8', 0.95], [0.35, C_LAMP, 0.5], [1, C_LAMP, 0]]);
    const halos = el('g', {}, hall), bulbs = [];
    LAMPS.forEach((l) => {
      el('ellipse', { cx: l[0], cy: l[1], rx: 42 * l[2], ry: 25 * l[2], fill: halo }, halos);
      el('ellipse', { cx: l[0], cy: l[1], rx: 14 * l[2], ry: 5.5 * l[2], fill: '#3a3f49', stroke: '#8a93a6', 'stroke-width': 1 }, hall);
      bulbs.push(el('ellipse', { cx: l[0], cy: l[1], rx: 11 * l[2], ry: 3.8 * l[2], fill: '#fff3c9' }, hall));
    });

    // ================= Leinwand
    const SX = 317, SY = 130, SW = 296, SH = 166;
    const glow = el('rect', { x: HX, y: HY, width: HW, height: HH, opacity: 0, fill: grad('radialGradient', 'ckg', { cx: 0.5, cy: 0.42, r: 0.62 }, [[0, '#8fb6ff', 0.55], [0.55, '#5c86d8', 0.2], [1, '#5c86d8', 0]]) }, hall);
    el('rect', { x: SX - 4, y: SY - 4, width: SW + 8, height: SH + 8, fill: '#0a0c12' }, hall);
    const scr = el('g', { 'clip-path': clip('cks', { x: SX, y: SY, width: SW, height: SH }) }, hall);
    // Standbild vor dem Film
    const still = el('g', {}, scr);
    el('rect', { x: SX, y: SY, width: SW, height: SH, fill: '#e9e6dd' }, still);
    text(still, MX, SY + 74, TR('Machinula auf dem Mond'), 22, '#27303f', 800);
    text(still, MX, SY + 100, TR('Der Film beginnt gleich'), 12.5, '#5d6677', 600);
    // Film: Himmel, Erde, Mondboden, der sich bewegt, und Machinula mit Helm
    const film = el('g', {}, scr);
    el('rect', { x: SX, y: SY, width: SW, height: SH, fill: grad('linearGradient', 'ckf', { x1: 0, y1: 0, x2: 0, y2: 1 }, [[0, '#0b1238', 1], [1, '#34407f', 1]]) }, film);
    const stars = []; for (let i = 0; i < 34; i++) stars.push(el('circle', { cx: SX + rnd() * SW, cy: SY + rnd() * 104, r: 0.7 + rnd() * 1.1, fill: '#ffffff' }, film));
    el('circle', { cx: SX + 238, cy: SY + 42, r: 25, fill: '#3f8fe0' }, film);
    el('path', { d: 'M' + (SX + 222) + ' ' + (SY + 30) + ' q10 -9 18 0 q-2 9 -9 9 q-1 9 -7 6 q-6 -7 -2 -15 Z M' + (SX + 243) + ' ' + (SY + 48) + ' q9 -5 13 2 q-3 10 -10 9 q-6 -4 -3 -11 Z', fill: '#59b86b' }, film);
    const land = (y, h, step, color) => { const q = el('g', {}, film); let d = 'M0 ' + (SY + SH + 4) + ' V' + y; for (let x = 0; x < 2 * SW + step; x += step) d += ' q' + step / 2 + ' ' + -h + ' ' + step + ' 0'; el('path', { d: d + ' V' + (SY + SH + 4) + ' Z', fill: color }, q); return q; };
    const far = land(SY + 122, 22, 74, '#5f6791'), near = land(SY + 140, 9, 148, '#a9aec2');
    for (let i = 0; i < 9; i++) el('ellipse', { cx: 20 + i * 74 + (i % 2) * 22, cy: SY + 149 + (i % 3) * 5, rx: 13 - (i % 3) * 3, ry: 3.2, fill: '#868ca6' }, near);
    const hop = el('g', {}, film), body = el('g', { transform: 'scale(0.335)' }, hop);
    body.innerHTML = @@STAR@@;
    el('circle', { cx: 145, cy: 104, r: 122, fill: '#bfe0ff', 'fill-opacity': 0.14, stroke: '#e6f2ff', 'stroke-width': 6, 'stroke-opacity': 0.85 }, body);
    el('path', { d: 'M66 66 Q84 26 124 12', stroke: '#ffffff', 'stroke-width': 9, 'stroke-linecap': 'round', fill: 'none', opacity: 0.6 }, body);

    // ================= D/A-Wandler, Dimmer
    const X0 = 750, W = 340, DY = 268;
    const dac = drawDac(g, X0, 50, DY);
    el('rect', { x: X0, y: DY, width: W, height: 202, rx: 12, fill: '#1a202b', stroke: '#5b677d', 'stroke-width': 2 }, g);
    text(g, X0 + 18, DY + 30, TR('Dimmer'), 15, C_TXT, 700, 'start');
    text(g, X0 + W - 18, DY + 30, TR('0 … 3,3 V'), 12, C_DIM, 600, 'end');
    const pct = text(g, X0 + W - 18, DY + 98, '', 40, C_LAMP, 800, 'end');
    // Glühlampe als Anzeige
    const LX = X0 + 62, LY = DY + 80;
    const lg = el('circle', { cx: LX, cy: LY, r: 46, fill: halo, opacity: 0 }, g);
    const glass = el('path', { d: 'M' + (LX - 10) + ' ' + (LY + 22) + ' q0 -8 -7 -15 a23 23 0 1 1 34 0 q-7 7 -7 15 Z', fill: '#2b3345', stroke: '#c9ced8', 'stroke-width': 2 }, g);
    const glass2 = el('path', { d: glass.getAttribute('d'), fill: '#ffe9a8', opacity: 0 }, g);
    el('path', { d: 'M' + (LX - 8) + ' ' + (LY + 27) + ' h16 M' + (LX - 7) + ' ' + (LY + 32) + ' h14 M' + (LX - 4) + ' ' + (LY + 37) + ' h8', stroke: '#9aa7bd', 'stroke-width': 3, 'stroke-linecap': 'round' }, g);
    const BX = X0 + 18, BW = W - 36, BY = DY + 140;
    el('rect', { x: BX, y: BY, width: BW, height: 16, rx: 8, fill: '#0b0f17', stroke: '#4a566c' }, g);
    const bar = el('rect', { x: BX + 2, y: BY + 2, width: 0, height: 12, rx: 6, fill: C_LAMP }, g);
    for (let i = 0; i <= 4; i++) { const x = BX + 8 + (BW - 16) * i / 4; el('path', { d: 'M' + x + ' ' + (BY + 20) + ' v5', stroke: C_DIM, 'stroke-width': 1.2 }, g); text(g, x, BY + 39, i * 25 + ' %', 11, C_DIM, 600, i === 0 ? 'start' : i === 4 ? 'end' : 'middle').setAttribute('x', i === 0 ? BX : i === 4 ? BX + BW : x); }
    // Leitung vom Dimmer zu den Deckenlampen
    el('path', { d: 'M' + X0 + ' ' + (DY + 40) + ' H740 V38 H' + MX + ' V' + (HY + 2), stroke: '#c9a866', 'stroke-width': 3, fill: 'none', 'stroke-linejoin': 'round' }, g);

    const ui = $('scene-ui'); ui.textContent = ''; ui.hidden = true;

    function update(out, s) {
      const sc = s && s.scene && s.scene.id === 'cinema' ? s.scene : null;
      const l = sc ? sc.light : 0, t = sc && sc.film !== null ? sc.film : null;
      dac(sc); bFilm(sc && sc.filmBtn); bLight(sc && sc.lightBtn);
      shade.setAttribute('opacity', (0.9 * Math.pow(1 - l, 1.4)).toFixed(3));
      [cones, halos].forEach((e) => e.setAttribute('opacity', l.toFixed(3)));
      bulbs.forEach((e) => e.setAttribute('opacity', Math.min(1, 1.6 * l).toFixed(3)));
      glow.setAttribute('opacity', (t === null ? 0.45 : 0.85) * (1 - l));
      still.setAttribute('visibility', t === null ? 'visible' : 'hidden'); film.setAttribute('visibility', t === null ? 'hidden' : 'visible');
      if (t !== null) {
        const mod = (v, m) => v - Math.floor(v / m) * m, w = mod(t * 0.62, 1), up = 4 * w * (1 - w);
        far.setAttribute('transform', 'translate(' + (SX - mod(t * 9, 74)).toFixed(1) + ' 0)');
        near.setAttribute('transform', 'translate(' + (SX - mod(t * 42, 148)).toFixed(1) + ' 0)');
        hop.setAttribute('transform', 'translate(' + (SX + 66) + ' ' + (SY + 50 - 34 * up).toFixed(1) + ') rotate(' + (5 * Math.sin(t * 1.9)).toFixed(1) + ' 45 45)');
        stars.forEach((e, i) => e.setAttribute('opacity', (0.55 + 0.45 * Math.sin(t * 2.2 + i * 1.7)).toFixed(2)));
      }
      pct.textContent = Math.round(l * 100) + ' %';
      bar.setAttribute('width', ((BW - 4) * l).toFixed(1)); lg.setAttribute('opacity', l.toFixed(3)); glass2.setAttribute('opacity', l.toFixed(3));
    }
    return { update: update, init() { post('scene', { id: 'cinema' }); } };
  }
`.replace('@@STAR@@', () => STAR);
