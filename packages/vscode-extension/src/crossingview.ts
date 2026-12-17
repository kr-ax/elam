/**
 * Bahnübergang unter „Sketch → Lernsituation“: Zeichnung (Gleis, Straße, Andreaskreuze, Schranke, Kontakte, Zug,
 * Autos), Bedienleiste, Ergebniskarten der Auswertung und die aufklappbare Beschreibung der Umwelt
 * (`Scenario.info`, auch für andere Szenarien nutzbar).
 *
 * Die Darstellung folgt NUR dem Snapshot (`SimSnapshot.scene`); es gibt keine eigene Animation in Wandzeit,
 * damit Pause, Zeitlupe und Einzelschritt stimmen.
 * Das Skript darf weder Backticks noch Dollar-Klammer-Ausdrücke enthalten (Template-String in webview.ts).
 */

export const CROSSING_CSS = String.raw`
  .stage.wide { max-width: 980px; }
  .stage.wide svg { max-height: 470px; }
  #scene-ui { max-width: 980px; margin-top: 10px; }
  .xbar { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center; margin-bottom: 8px; }
  .xbar label { display: inline-flex; gap: 6px; align-items: center; }
  .xbar .xhint { display: none; }   /* seit 0.20.0: Bedienhinweise nur im Handbuch bzw. im Tooltip */
  .xnext { opacity: .8; font-variant-numeric: tabular-nums; }
  .xsum { display: flex; flex-wrap: wrap; gap: 4px 18px; margin: 4px 0 8px; font-variant-numeric: tabular-nums; }
  .xsum b { font-weight: 600; }
  .xcards { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 8px; }
  .xcard { border: 1px solid var(--vscode-panel-border, #444); border-left-width: 4px; border-radius: 6px; padding: 6px 10px; min-width: 0; }
  .xcard.s-gesichert { border-left-color: #2f9e5f; }
  .xcard.s-teilweise { border-left-color: #d99a00; }
  .xcard.s-ungesichert { border-left-color: #e5484d; }
  .xcard h4 { margin: 0 0 4px; font-size: 1em; display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
  .xcard h4 small { font-weight: 400; opacity: .75; }
  .xcard.old { cursor: pointer; }
  .xcard.old:hover { background: var(--vscode-list-hoverBackground, rgba(128,128,128,.12)); }
  .xchips { display: flex; flex-wrap: wrap; gap: 3px 6px; font-size: .9em; }
  .xchip { white-space: nowrap; }
  .xrow { display: grid; grid-template-columns: 1.3em minmax(7em, max-content) 1fr; gap: 0 6px; font-size: .92em; line-height: 1.45; }
  .xrow .t { opacity: .8; overflow-wrap: anywhere; }
  .xrow.off, .xchip.off { opacity: .45; }
  .xi-pass { color: #2f9e5f; } .xi-fail { color: #e5484d; } .xi-open { color: #8aa2c8; } .xi-off { color: var(--vscode-foreground); }
  .xpart { font-weight: 600; font-size: .85em; opacity: .7; margin-top: 3px; }
  .xempty { opacity: .7; font-style: italic; }
  /* ---- Beschreibung (Scenario.info) ---- */
  #info { max-width: 980px; margin-top: 12px; }
  #info details { border: 1px solid var(--vscode-panel-border, #444); border-radius: 6px; padding: 4px 12px; }
  #info summary { cursor: pointer; font-weight: 600; padding: 4px 0; }
  #info h4 { margin: 12px 0 4px; font-size: 1em; }
  #info p { margin: 4px 0; line-height: 1.45; }
  table.xinfo { border-collapse: collapse; width: 100%; font-size: .92em; margin: 4px 0 8px; }
  pre.xcode { background: var(--vscode-textCodeBlock-background, rgba(128,128,128,.12)); padding: 8px 10px; border-radius: 6px; overflow-x: auto; font-family: var(--vscode-editor-font-family, monospace); font-size: .88em; margin: 4px 0 10px; }
  table.xinfo th, table.xinfo td { text-align: left; padding: 3px 8px; border-bottom: 1px solid var(--vscode-panel-border, #444); vertical-align: top; }
  table.xinfo th { font-weight: 600; opacity: .8; }
  table.xinfo td.pin { font-family: var(--vscode-editor-font-family, monospace); font-weight: 600; white-space: nowrap; }
  dl.xtime { display: grid; grid-template-columns: minmax(7em, max-content) 1fr; gap: 4px 14px; margin: 4px 0 8px; }
  dl.xtime dt { font-weight: 600; } dl.xtime dd { margin: 0; line-height: 1.45; }
  .xdiag { overflow-x: auto; }
  svg.xdg { display: block; width: 100%; min-width: 560px; max-width: 760px; height: auto; }
  svg.xdg text { font-family: var(--vscode-font-family), system-ui, sans-serif; font-size: 12px; fill: var(--vscode-foreground); }
  svg.xdg text.m { font-size: 10.5px; opacity: .75; }
  svg.xdg .ax { stroke: var(--vscode-foreground); stroke-opacity: .35; stroke-width: 1; fill: none; }
  svg.xdg .mk { stroke: var(--vscode-foreground); stroke-opacity: .28; stroke-width: 1; stroke-dasharray: 3 3; }
  svg.xdg .sg { stroke: #4aa3ff; stroke-width: 2; fill: none; }
  svg.xdg .hi { fill: #4aa3ff; fill-opacity: .16; }
  .xnotes { margin: 6px 0 8px; padding-left: 18px; line-height: 1.45; }
`;

/** Container unter der Zeichnung (im Ansichtsbereich „Bauteile“). */
export const CROSSING_HTML = String.raw`<div id="scene-ui" hidden></div><div id="info" hidden></div>`;

export const CROSSING_JS = String.raw`
  // ---------- Bahnübergang ----------
  const XC = DATA.crossing;
  /** Breite der Zeichnung; Gleis und Straßenbreite haben EINEN Maßstab (sonst würde der Zug auf dem Übergang gestreckt). */
  const XW = 1100, XL = 20, XR = 1080;
  const XK = (XR - XL) / XC.rightM;
  /** Ort auf dem Gleis (m) → x im Bild (gleichmäßig, 0 m = linker Bildrand). */
  function crossX(s) { return XL + s * XK; }
  const CAR_STOP_M = XC.carStopM;
  const xf = (x, d) => x.toFixed(d === undefined ? 1 : d).replace('.', ',');

  function drawCrossing(g, part, id) {
    const SV = !!part.servo;                       // Variante Servo-Schranke (seit 0.9.0)
    const SCENE = SV ? 'crossing-servo' : 'crossing';
    const st0 = vscode.getState() || {};
    let interval = XC.intervals.indexOf(Number(st0.sceneInterval)) >= 0 ? Number(st0.sceneInterval) : XC.defaultIntervalS;
    const roadL = crossX(XC.roadFromM), roadR = crossX(XC.roadToM), roadC = (roadL + roadR) / 2;
    const TY = 230;                 // Gleismitte
    const VK = 4;                   // Straße: 4 px je m (wie die Breite)
    text(g, XW / 2, 18, part.label, 18, '#e8edf5', 600);
    const status = text(g, XL, 40, '', 13, '#ffcf5a', 700, 'start');

    // Straße (senkrecht)
    el('rect', { x: roadL, y: 30, width: roadR - roadL, height: 404, fill: '#2b3242' }, g);
    el('path', { d: 'M' + roadL + ' 30 V434 M' + roadR + ' 30 V434', stroke: '#8a93a6', 'stroke-width': 2, fill: 'none' }, g);
    el('path', { d: 'M' + roadC + ' 30 V434', stroke: '#e8edf5', 'stroke-opacity': 0.5, 'stroke-width': 2, 'stroke-dasharray': '12 10', fill: 'none' }, g);
    // Haltelinien: vor dem Schwenkbereich der Schranke (das wartende Auto steht dahinter)
    const stopY = (CAR_STOP_M - 2) * VK;          // Fahrzeugfront (Auto 4 m lang) steht an der Linie
    el('rect', { x: roadL + 2, y: TY - stopY + 1, width: roadC - roadL - 4, height: 3, fill: '#e8edf5', opacity: 0.8 }, g);
    el('rect', { x: roadC + 2, y: TY + stopY - 4, width: roadR - roadC - 4, height: 3, fill: '#e8edf5', opacity: 0.8 }, g);

    // Gleis
    el('rect', { x: XL, y: TY - 16, width: XR - XL, height: 32, fill: '#3b4150', opacity: 0.9 }, g);
    for (let x = XL + 4; x < XR; x += 13) el('rect', { x: x, y: TY - 14, width: 5, height: 28, rx: 1, fill: '#6f5d48' }, g);
    // Bahnübergang: Fahrbahnbelag zwischen und neben den Schienen (Autos fahren ÜBER das Gleis)
    el('rect', { x: roadL, y: TY - 16, width: roadR - roadL, height: 32, fill: '#3a4252' }, g);
    el('path', { d: 'M' + XL + ' ' + (TY - 8) + ' H' + XR + ' M' + XL + ' ' + (TY + 8) + ' H' + XR, stroke: '#c9ced8', 'stroke-width': 2.6, fill: 'none' }, g);
    // Autos: über dem Gleis, unter dem Zug
    const carLayer = el('g', {}, g);
    xn(text(g, XL + 2, TY + 30, 'Zug fährt nach rechts →', 11, '#9aa7bd', 400, 'start'));

    // Gleiskontakte E und A mit Pin-Schildern
    function contact(sM, letter, sig, up) {
      const x = crossX(sM);
      const r = el('rect', { x: x - 7, y: TY - 13, width: 14, height: 26, rx: 3, fill: '#ffcf5a', 'fill-opacity': 0.08, stroke: '#ffcf5a', 'stroke-width': 2 }, g);
      text(g, x + 10, TY - 20, letter + ' (' + sM + ' m)', 11.5, '#ffcf5a', 700, 'start');
      if (up) {
        el('path', { d: 'M' + x + ' ' + (TY - 13) + ' V198', stroke: '#c9ced8', 'stroke-width': 2, fill: 'none', 'stroke-dasharray': '4 3' }, g);
        pinTag(g, x + 34, 152, sig.signal, sig.pinNote.replace('Arduino ', '') + ' · Kontakt ' + letter, '#ffcf5a');
      } else {
        el('path', { d: 'M' + x + ' ' + (TY + 13) + ' V350', stroke: '#c9ced8', 'stroke-width': 2, fill: 'none', 'stroke-dasharray': '4 3' }, g);
        pinTag(g, x, 350, sig.signal, sig.pinNote.replace('Arduino ', '') + ' · Kontakt ' + letter, '#ffcf5a');
      }
      return r;
    }
    const cE = contact(XC.contactOnM, 'E', part.contactOn, false);
    const cA = contact(XC.contactOffM, 'A', part.contactOff, true);

    // Andreaskreuze mit je zwei Lampen (beide zeigen PA1 links, PA6 rechts)
    const lampEls = [[], []];
    function crossbuck(cx, cy) {
      el('rect', { x: cx - 2, y: cy - 6, width: 4, height: 70, fill: '#c9ced8' }, g);
      [[-1, 1], [1, 1]].forEach((d) => {
        const ln = el('line', { x1: cx - 20, y1: cy - 18 * d[0], x2: cx + 20, y2: cy + 18 * d[0], stroke: '#e5484d', 'stroke-width': 7, 'stroke-linecap': 'round' }, g);
        void ln;
        el('line', { x1: cx - 20, y1: cy - 18 * d[0], x2: cx + 20, y2: cy + 18 * d[0], stroke: '#ffffff', 'stroke-width': 7, 'stroke-dasharray': '7 7', 'stroke-linecap': 'butt' }, g);
      });
      el('rect', { x: cx - 24, y: cy + 26, width: 48, height: 22, rx: 11, fill: '#10151f', stroke: '#4a566c', 'stroke-width': 1.5 }, g);
      [-12, 12].forEach((dx, i) => {
        const glow = el('circle', { cx: cx + dx, cy: cy + 37, r: 15, fill: '#ff4040', opacity: 0 }, g);
        const dim = el('circle', { cx: cx + dx, cy: cy + 37, r: 7, fill: '#ff4040', opacity: 0.18 }, g);
        const lit = el('circle', { cx: cx + dx, cy: cy + 37, r: 7, fill: '#ff6a6a', opacity: 0 }, g);
        lampEls[i].push({ glow, dim, lit });
        xn(text(g, cx + dx, cy + 60, part.lamps[i].signal, 9.5, '#9aa7bd', 600));
      });
    }
    crossbuck(roadL - 44, 96);
    crossbuck(roadL - 44, 290);
    const PX = XW - 140;               // Pin-Schild PA11
    const EX = XW - 80;                // Pin-Schilder der Endlagen
    // Pin-Schilder der Lampen und des Antriebs (oben)
    const cbx = roadL - 44;
    pinTag(g, cbx - 262, 56, part.lamps[0].signal, part.lamps[0].pinNote.replace('Arduino ', '') + ' · Lampe links', '#ff6a6a');
    pinTag(g, cbx - 140, 56, part.lamps[1].signal, part.lamps[1].pinNote.replace('Arduino ', '') + ' · Lampe rechts', '#ff6a6a');
    // PA1: unter dem PA6-Schild entlang (nicht hindurch) zur linken Lampe
    el('path', { d: 'M' + (cbx - 262) + ' 102 V112 H' + (cbx - 12) + ' V128', stroke: '#c9ced8', 'stroke-width': 1.6, 'stroke-dasharray': '4 3', fill: 'none' }, g);
    el('path', { d: 'M' + (cbx - 84) + ' 72 H' + (cbx + 12) + ' V128', stroke: '#c9ced8', 'stroke-width': 1.6, 'stroke-dasharray': '4 3', fill: 'none' }, g);
    if (SV) pinTag(g, PX, 56, part.servo.signal, part.servo.pinNote.replace('Arduino ', '') + ' · Servo (PWM)', '#7fd0ff');
    else pinTag(g, PX, 56, part.barrier.signal, part.barrier.pinNote.replace('Arduino ', '') + ' · Schranke ↓', '#7fd0ff');

    // Schrankenbäume: oben links (schließt nach rechts), unten rechts (schließt nach links)
    const BL = (roadR - roadL) + 10;   // Baum reicht über die ganze Straße
    const pivots = [{ x: roadL - 8, y: TY - 24, sx: 1, sy: -1 }, { x: roadR + 8, y: TY + 24, sx: -1, sy: 1 }];
    const booms = pivots.map((p) => {
      el('rect', { x: p.x - 7, y: p.y - 7, width: 14, height: 14, rx: 3, fill: '#4a566c', stroke: '#9aa7bd', 'stroke-width': 1.2 }, g);
      const base = el('line', { x1: p.x, y1: p.y, x2: p.x, y2: p.y, stroke: '#ffffff', 'stroke-width': 6, 'stroke-linecap': 'round' }, g);
      const stripes = el('line', { x1: p.x, y1: p.y, x2: p.x, y2: p.y, stroke: '#e5484d', 'stroke-width': 6, 'stroke-dasharray': '7 7' }, g);
      el('circle', { cx: p.x, cy: p.y, r: 3, fill: '#10151f' }, g);
      return { p, base, stripes };
    });
    el('path', { d: 'M' + PX + ' 102 V128 H' + pivots[0].x + ' V' + (pivots[0].y - 8), stroke: '#7fd0ff', 'stroke-width': 1.6, 'stroke-dasharray': '4 3', fill: 'none' }, g);
    el('path', { d: 'M' + pivots[0].x + ' ' + (pivots[0].y + 8) + ' V' + (TY - 17), stroke: '#7fd0ff', 'stroke-width': 1.6, 'stroke-dasharray': '4 3', fill: 'none' }, g);
    el('path', { d: 'M' + pivots[1].x + ' ' + (pivots[1].y - 8) + ' V' + (TY + 17), stroke: '#7fd0ff', 'stroke-width': 1.6, 'stroke-dasharray': '4 3', fill: 'none' }, g);
    // Servo-Gehäuse an beiden Antrieben (nur Variante Servo)
    if (SV) pivots.forEach((p) => {
      const bx = p.x - 15, by = p.y + (p.sy < 0 ? -30 : 16);
      el('rect', { x: bx, y: by, width: 30, height: 14, rx: 3, fill: '#2f64c4', stroke: '#bfe0ff', 'stroke-width': 1 }, g);
      text(g, p.x, by + 10.5, 'Servo', 8.5, '#e8edf5', 700);
    });
    // Endlagenschalter am unteren Antrieb
    const endTxt = text(g, roadR + 22, TY + 70, '', 12, '#c9ced8', 700, 'start');
    const servoTxt = SV ? text(g, XL, 412, '', 12, '#7fd0ff', 600, 'start') : null;
    pinTag(g, EX, 280, part.endDown.signal, part.endDown.pinNote.replace('Arduino ', '') + ' · ' + part.endDown.label, '#b6e36a');
    pinTag(g, EX, 350, part.endUp.signal, part.endUp.pinNote.replace('Arduino ', '') + ' · ' + part.endUp.label, '#b6e36a');
    el('path', { d: 'M' + (pivots[1].x + 8) + ' ' + pivots[1].y + ' H' + (EX - 80) + ' V303 H' + (EX - 56) + ' M' + (EX - 80) + ' 303 V373 H' + (EX - 56), stroke: '#b6e36a', 'stroke-width': 1.6, 'stroke-dasharray': '4 3', fill: 'none' }, g);
    const endLeds = [el('circle', { cx: EX - 64, cy: 303, r: 5, fill: '#b6e36a', opacity: 0.2 }, g), el('circle', { cx: EX - 64, cy: 373, r: 5, fill: '#b6e36a', opacity: 0.2 }, g)];

    // Zug (Lok + zwei Wagen), auf das Gleis begrenzt
    const defs = el('defs', {}, g);
    const cp = el('clipPath', { id: 'xclip' + id }, defs);
    el('rect', { x: XL, y: TY - 30, width: XR - XL, height: 60 }, cp);
    const trainG = el('g', { 'clip-path': 'url(#xclip' + id + ')' }, g);
    const SEG = [
      { a: 0, b: 20, fill: '#d24b3e', cab: true },
      { a: 20.6, b: 39.8, fill: '#3c78b4' },
      { a: 40.4, b: 60, fill: '#3c78b4' },
    ];
    const segEls = SEG.map((sg) => {
      const r = el('rect', { x: 0, y: TY - 13, width: 0, height: 26, rx: 4, fill: sg.fill, stroke: '#10151f', 'stroke-width': 1.5 }, trainG);
      const w = el('rect', { x: 0, y: TY - 8, width: 0, height: 16, rx: 2, fill: '#bfe0ff', opacity: 0.55 }, trainG);
      return { sg, r, w };
    });

    // Warnsymbol „Beinahe-Unfall!“ (nüchtern, ohne drastische Darstellung)
    const warn = el('g', { opacity: 0 }, g);
    el('title', {}, warn).textContent = 'Beinahe-Unfall!';
    el('path', { d: 'M' + roadC + ' ' + (TY - 84) + ' l17 30 h-34 z', fill: '#ffcf5a', stroke: '#10151f', 'stroke-width': 2 }, warn);
    text(warn, roadC, TY - 59, '!', 20, '#10151f', 800);
    const hint = xn(text(g, XL, 428, '', 12, '#9aa7bd', 400, 'start'));

    // ---- Bedienleiste, Zusammenfassung, Ergebniskarten (HTML unter der Zeichnung)
    const ui = $('scene-ui');
    ui.textContent = '';
    ui.hidden = false;
    const bar = document.createElement('div'); bar.className = 'xbar';
    const bNow = document.createElement('button'); bNow.id = 'x-now'; bNow.textContent = 'Nächster Zug jetzt';
    bNow.title = 'Nur möglich, wenn kein Zug im Bild ist';
    bNow.onclick = () => post('sceneCmd', 'trainNow');
    const lab = document.createElement('label'); lab.textContent = 'Zugabstand ';
    const sel = document.createElement('select'); sel.id = 'x-int';
    XC.intervals.forEach((v) => { const o = document.createElement('option'); o.value = String(v); o.textContent = v + ' s'; sel.appendChild(o); });
    sel.value = String(interval);
    sel.onchange = () => { interval = Number(sel.value); saveState({ sceneInterval: interval }); post('scene', { id: SCENE, intervalS: interval }); };
    lab.appendChild(sel);
    const nxt = document.createElement('span'); nxt.className = 'xnext xhint';   // seit 0.20.0 ausgeblendet: steht schon in der Statuszeile der Zeichnung nxt.id = 'x-next';
    bar.appendChild(bNow); bar.appendChild(lab); bar.appendChild(nxt);
    // Seit 0.9.0 keine Ergebniskarten und keine Punkte mehr (Wunsch des Nutzers); das Modell rechnet die
    // Auswertung weiter (Tests), die Oberfläche zeigt sie nicht.
    ui.appendChild(bar);
    function setLamp(i, on) {
      lampEls[i].forEach((l) => { l.glow.setAttribute('opacity', on ? 0.35 : 0); l.lit.setAttribute('opacity', on ? 1 : 0); l.dim.setAttribute('opacity', on ? 0 : 0.18); });
    }
    function setBoom(b, deg) {
      const a = deg * Math.PI / 180;
      const x2 = b.p.x + b.p.sx * BL * Math.sin(a), y2 = b.p.y + b.p.sy * BL * Math.cos(a);
      [b.base, b.stripes].forEach((l) => { l.setAttribute('x2', x2.toFixed(1)); l.setAttribute('y2', y2.toFixed(1)); });
    }
    const CARC = ['#4aa3ff', '#3ddc6a', '#f5a000', '#b878dc', '#9aa7bd'];
    function drawCars(sc) {
      carLayer.textContent = '';
      if (!sc) return;
      sc.cars.list.forEach((c, i) => {
        const x = c.dir === 'S' ? (roadL + roadC) / 2 : (roadC + roadR) / 2;
        const y = c.dir === 'S' ? TY + c.d * VK : TY - c.d * VK;
        if (y < 30 || y > 436) return;
        const cg = el('g', { 'data-car': c.id, transform: 'translate(' + (x - 4.5).toFixed(1) + ',' + (y - 8).toFixed(1) + ')' }, carLayer);
        el('rect', { x: 0, y: 0, width: 9, height: 16, rx: 2.5, fill: CARC[c.id % CARC.length], stroke: '#10151f', 'stroke-width': 1 }, cg);
        el('rect', { x: 1.5, y: c.dir === 'S' ? 9 : 3, width: 6, height: 4, rx: 1, fill: '#bfe0ff', opacity: 0.85 }, cg);
        if (c.waiting || c.nearMiss) {
          const by = c.dir === 'S' ? 0 : 14;
          el('rect', { x: 0.5, y: by, width: 3, height: 2, fill: '#ff3030' }, cg);
          el('rect', { x: 5.5, y: by, width: 3, height: 2, fill: '#ff3030' }, cg);
        }
      });
    }

    function update(out, s) {
      const sc = s && s.scene && s.scene.id === 'crossing' ? s.scene : null;
      const o = sc ? sc.outputs : { PA1: !!out[part.lamps[0].signal], PA6: !!out[part.lamps[1].signal], PA11: false };
      setLamp(0, !!o.PA1); setLamp(1, !!o.PA6);
      const deg = sc ? sc.barrier : 0;
      booms.forEach((b) => setBoom(b, deg));
      const inp = sc ? sc.inputs : { PA7: false, PA0: false, PA4: false, PB1: true };
      cE.setAttribute('fill-opacity', inp.PA7 ? 0.7 : 0.08);
      cA.setAttribute('fill-opacity', inp.PA0 ? 0.7 : 0.08);
      endLeds[0].setAttribute('opacity', inp.PA4 ? 1 : 0.2);
      endLeds[1].setAttribute('opacity', inp.PB1 ? 1 : 0.2);
      endTxt.textContent = 'Schranke ' + Math.round(deg) + '°' + (sc && sc.barrierDir > 0 ? ' ↓' : sc && sc.barrierDir < 0 ? ' ↑' : '');
      if (servoTxt) {
        const sv = sc ? sc.servo : null;
        if (!sv || sv.widthMs === null) servoTxt.textContent = 'Servo: keine Pulse an ' + part.servo.signal;
        else {
          const w = xf(sv.widthMs, 2) + ' ms', per = sv.periodMs === null ? '–' : xf(sv.periodMs, sv.periodMs < 5 ? 2 : 1) + ' ms';
          servoTxt.textContent = 'Servo: Puls ' + w + ' · Periode ' + per + (sv.recognized ? ' → Soll ' + Math.round(sv.targetDeg) + '°' : ' – nicht erkannt') + (sv.active ? '' : ' · Pulse fehlen');
          servoTxt.setAttribute('fill', sv.recognized && sv.active ? '#7fd0ff' : '#ff8a5a');
        }
      }
      const tr = sc ? sc.train : null;
      const vis = !!(tr && tr.visible);
      segEls.forEach((e) => {
        if (!vis) { e.r.setAttribute('width', 0); e.w.setAttribute('width', 0); return; }
        const xa = crossX(Math.max(-5, tr.front - e.sg.b)), xb = crossX(Math.min(XC.rightM + 5, tr.front - e.sg.a));
        const w = Math.max(0, xb - xa);
        e.r.setAttribute('x', xa.toFixed(1)); e.r.setAttribute('width', w.toFixed(1));
        const wx = e.sg.cab ? xb - 12 : xa + 4, ww = e.sg.cab ? 8 : Math.max(0, w - 8);
        e.w.setAttribute('x', wx.toFixed(1)); e.w.setAttribute('width', (w > 12 ? ww : 0).toFixed(1));
      });
      drawCars(sc);
      const nm = !!(sc && sc.cars.list.some((c) => c.nearMiss && c.d > -CAR_STOP_M && c.d < CAR_STOP_M));
      warn.setAttribute('opacity', nm ? 1 : 0);
      status.setAttribute('fill', nm ? '#ff8a5a' : '#ffcf5a');
      if (!sc) {
        status.textContent = 'Kein Zug: ELF laden und ▶ Start drücken';
        hint.textContent = '';
      } else if (nm) {
        status.textContent = '⚠ Beinahe-Unfall! Ein Auto ist auf dem Übergang, während der Zug ihn befährt.';
        hint.textContent = 'Autos haben ' + xf(sc.cars.waitedS, 0) + ' s gewartet · ' + sc.cars.passed + ' Autos durchgefahren';
      } else {
        status.textContent = (vis || tr.phase !== 'Ruhe' ? 'Zug ' + tr.k + ' · ' + tr.phase + ' · ' + xf(tr.rel) + ' s' : 'Ruhe') + ' · nächster Zug in ' + xf(sc.nextTrainS, 0) + ' s';
        hint.textContent = 'Autos haben ' + xf(sc.cars.waitedS, 0) + ' s gewartet · ' + sc.cars.passed + ' Autos durchgefahren';
      }
      bNow.disabled = !sc || !sc.canTrainNow;
      nxt.textContent = sc ? 'nächster Zug in ' + xf(sc.nextTrainS, 0) + ' s' : '';
      if (sc && sc.intervalS !== interval && document.activeElement !== sel) { /* Anzeige folgt der Simulation */ sel.value = String(sc.intervalS); interval = sc.intervalS; }
    }
    return {
      update: update,
      init() { post('scene', { id: SCENE, intervalS: interval }); },
    };
  }

  // ---------- Beschreibung: Ein-/Ausgänge und Zeitverhalten (Scenario.info) ----------
  function renderInfo(scenario) {
    const box = $('info');
    box.textContent = '';
    const inf = scenario.info;
    const aufg = scenario.parts.some((p) => p.type === 'aufbau') ? (scenario.description || '') : '';   // seit 0.20.0
    box.hidden = !inf && !aufg;
    if (!inf && !aufg) return;
    const d = document.createElement('details'); d.id = 'info-d';
    d.open = !!(vscode.getState() || {}).infoOpen;
    d.addEventListener('toggle', () => saveState({ infoOpen: d.open }));
    const sm = document.createElement('summary'); sm.textContent = 'Beschreibung'; sm.title = 'Ein- und Ausgänge, Zeitverhalten'; d.appendChild(sm);
    const h = (t) => { const e = document.createElement('h4'); e.textContent = t; d.appendChild(e); };
    const table = (head, rows, pinCol) => {
      const t = document.createElement('table'); t.className = 'xinfo';
      const tr = document.createElement('tr');
      head.forEach((x) => { const th = document.createElement('th'); th.textContent = x; tr.appendChild(th); });
      t.appendChild(tr);
      rows.forEach((r) => {
        const row = document.createElement('tr');
        r.forEach((x, i) => { const td = document.createElement('td'); td.textContent = x; if (i === pinCol) td.className = 'pin'; row.appendChild(td); });
        t.appendChild(row);
      });
      d.appendChild(t);
    };
    if (aufg) { h('Aufgabe'); const pa = document.createElement('p'); pa.className = 'xaufg'; pa.textContent = aufg; d.appendChild(pa); }
    if (!inf) { box.appendChild(d); return; }
    h('Ein- und Ausgänge (aus Sicht des Mikrocontrollers)');
    table(['Pin', 'Arduino', 'Richtung', 'Bedeutung', 'Pegel'], inf.io.map((r) => [r.pin, r.arduino, r.dir === 'in' ? 'Eingang' : 'Ausgang', r.meaning, r.level]), 0);
    h('Zeitverhalten');
    const dl = document.createElement('dl'); dl.className = 'xtime';
    inf.timing.forEach((x) => { const dt = document.createElement('dt'); dt.textContent = x.object; const dd = document.createElement('dd'); dd.textContent = x.text; dl.appendChild(dt); dl.appendChild(dd); });
    d.appendChild(dl);
    if (inf.table) { h(inf.table.caption); table(inf.table.head, inf.table.rows, -1); }
    (inf.tables || []).forEach((tb) => { h(tb.caption); table(tb.head, tb.rows, -1); });
    if (inf.code) { h(inf.code.caption); const pre = document.createElement('pre'); pre.className = 'xcode'; pre.textContent = inf.code.text; d.appendChild(pre); }
    if (inf.diagram) { h(inf.diagram.caption); d.appendChild(infoDiagram(inf.diagram)); }
    if (inf.checks) {
      h('Was ausgewertet wird');
      table(['Nr.', 'Teil', 'bestanden, wenn …'], inf.checks.map((c) => [c.id, c.part, c.text]), 0);
    }
    if (inf.notes) {
      const ul = document.createElement('ul'); ul.className = 'xnotes';
      inf.notes.forEach((n) => { const li = document.createElement('li'); li.textContent = n; ul.appendChild(li); });
      d.appendChild(ul);
    }
    box.appendChild(d);
  }
  function infoDiagram(dg) {
    const W = 760, LW = 130, RH = 34, top = 8;
    const H = top + dg.rows.length * RH + 40;
    const wrap = document.createElement('div'); wrap.className = 'xdiag';
    const svg = el('svg', { class: 'xdg', viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': dg.caption });
    const X = (t) => LW + (t / dg.tMax) * (W - LW - 16);
    const yb = top + dg.rows.length * RH;
    dg.marks.forEach((m, i) => {
      el('line', { class: 'mk', x1: X(m), y1: top, x2: X(m), y2: yb + 4 + (i % 2) * 13 }, svg);
      const tt = el('text', { class: 'm', x: X(m), y: yb + 14 + (i % 2) * 13, 'text-anchor': 'middle' }, svg); tt.textContent = xf(m);
    });
    el('line', { class: 'ax', x1: LW, y1: yb, x2: W - 16, y2: yb }, svg);
    for (let t = 0; t <= dg.tMax; t += 5) { el('line', { class: 'ax', x1: X(t), y1: yb, x2: X(t), y2: yb + 3 }, svg); }
    const ax = el('text', { class: 'm', x: W - 16, y: H - 2, 'text-anchor': 'end' }, svg); ax.textContent = 'Zeit ab Erscheinen des Zuges in s';
    dg.rows.forEach((r, i) => {
      const y0 = top + i * RH, y1 = y0 + RH - 8;
      const lt = el('text', { x: 4, y: y0 + RH / 2 + 2 }, svg); lt.textContent = r.label;
      if (r.hi) {
        let dpath = 'M' + X(0) + ' ' + y1;
        r.hi.forEach((iv) => {
          el('rect', { class: 'hi', x: X(iv[0]), y: y0 + 4, width: X(iv[1]) - X(iv[0]), height: y1 - y0 - 4 }, svg);
          dpath += ' H' + X(iv[0]) + ' V' + (y0 + 4) + ' H' + X(iv[1]) + ' V' + y1;
        });
        dpath += ' H' + X(dg.tMax);
        el('path', { class: 'sg', d: dpath }, svg);
      } else if (r.line) {
        const yv = (v) => y1 - (v / r.max) * (y1 - y0 - 4);
        let dpath = '';
        r.line.forEach((p, j) => { dpath += (j ? ' L' : 'M') + X(p[0]) + ' ' + yv(Math.min(p[1], r.max)); });
        el('path', { class: 'sg', d: dpath }, svg);
        const u = el('text', { class: 'm', x: X(r.line[r.line.length - 1][0]) + 4, y: y0 + 10, 'text-anchor': 'start' }, svg); u.textContent = r.max + ' ' + r.unit;
      }
    });
    wrap.appendChild(svg);
    return wrap;
  }
`;
