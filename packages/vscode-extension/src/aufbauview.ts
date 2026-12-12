/**
 * „Eigener Aufbau“ unter „Sketch → Lernsituation“ (seit 0.17.0): Platine NUCLEO-C031C6 mit allen Steckleisten,
 * Bauteile und Drähte aus der Aufbau-Datei. Das Zeichenpaket kommt fertig aus der Erweiterung (`aufbau-art.ts`,
 * Nachricht `aufbau`); hier wird nur eingesetzt und nach dem Snapshot (`scene.id === 'aufbau'`) eingefärbt:
 * Leitungen in Pegelfarben (läuft/angehalten), sonst in ihrer Drahtfarbe; LEDs leuchten nach Helligkeit;
 * Taster/Schalter/Poti mit der Maus bedienbar (sceneParam b<i>/s<i>/p<i>). Unter der Zeichnung: Prüfleiste und
 * „Pins live“.
 * Das Skript darf weder Backticks noch Dollar-Klammer-Ausdrücke enthalten (Template-String in webview.ts).
 */
export const AUFBAU_CSS = String.raw`
  .stage.aufbau { max-width: 1400px; padding: 6px; }
  .stage.aufbau svg { max-height: none; }
  .ae-part { cursor: default; }
  .ae-part.ae-click { cursor: pointer; }
  .ae-pin { cursor: help; }
  .ae-bar { display: flex; flex-wrap: wrap; gap: 8px; margin: 8px 0 4px; }
  .ae-msg { flex: 1 1 320px; border-radius: 6px; padding: 6px 9px; font-size: .92em; border: 1px solid; }
  .ae-ok { background: #13261b; border-color: #22603c; color: #9fe3b6; }
  .ae-hinweis { background: #132036; border-color: #2f5ea8; color: #a9c8f5; }
  .ae-warnung { background: #2b2412; border-color: #8a6d1d; color: #f5d27a; }
  .ae-fehler { background: #2a1416; border-color: #9b2c2c; color: #fca5a5; }
  table.ae-pins { border-collapse: collapse; margin-top: 4px; font-size: .92em; }
  table.ae-pins td, table.ae-pins th { padding: 3px 10px 3px 0; text-align: left; border-bottom: 1px solid var(--vscode-panel-border, #333); }
  table.ae-pins th { opacity: .75; font-weight: 600; }
  .ae-legend span { margin-right: 12px; white-space: nowrap; }
  .ae-c-hi { color: #f97316; } .ae-c-lo { color: #3b82f6; } .ae-c-mid { color: #a855f7; } .ae-c-off { color: #6b7280; }
`;

export const AUFBAU_JS = String.raw`
  // ---------- Eigener Aufbau ----------
  let AUFBAU = {};
  const AE_HI = '#f97316', AE_LO = '#3b82f6', AE_MID = '#a855f7', AE_OFF = '#6b7280', AE_SHORT = '#ef4444';
  function aeLevelText(p) {
    if (p.pwm) return 'PWM ' + (p.pwm.hz >= 1000 ? (p.pwm.hz / 1000).toFixed(2).replace('.', ',') + ' kHz' : Math.round(p.pwm.hz) + ' Hz') + ' · ' + Math.round(p.pwm.duty * 100) + ' %';
    if (p.mode === 'analog') return p.v === null ? 'offen' : p.v.toFixed(2).replace('.', ',') + ' V';
    return p.level ? 'HIGH' : 'LOW';
  }
  const AE_MODE = { input: 'Eingang', output: 'Ausgang', af: 'Alternativfunktion', analog: 'Analog' };
  function drawAufbau(g, part) {
    const A = AUFBAU[part.key];
    const ui = $('scene-ui');
    ui.textContent = '';
    ui.hidden = false;
    if (!A || !A.render) {
      text(g, 500, 60, 'Aufbau-Datei nicht lesbar', 18, '#fca5a5', 700);
      (A && A.errors || []).slice(0, 12).forEach((e, i) => text(g, 20, 100 + i * 22, e, 13, '#e8edf5', 400, 'start'));
      return { update() {}, init() { post('scene', { id: null }); } };
    }
    const R = A.render;
    const defs = el('defs', {}, g); defs.innerHTML = R.defs;
    el('rect', { x: 0, y: 0, width: R.width, height: R.height, fill: '#0f1522', rx: 8 }, g);
    el('rect', { x: 0, y: 0, width: R.width, height: R.height, fill: 'url(#ae-grid)', rx: 8 }, g);
    const board = el('g', { filter: 'url(#ae-sh)' }, g); board.innerHTML = R.board;
    const ld4 = board.querySelector('.ae-ld4');
    const partG = el('g', { filter: 'url(#ae-psh)' }, g);
    const parts = {};
    R.parts.forEach((p) => {
      const pg = el('g', { transform: p.transform, class: 'ae-part' }, partG);
      pg.innerHTML = p.svg;
      parts[p.id] = { g: pg, p: p, glows: pg.querySelectorAll('.ae-glow'), dome: pg.querySelector('.ae-dome'), cap: pg.querySelector('.ae-cap'), hl: pg.querySelector('.ae-hl'), ptr: pg.querySelector('.ae-ptr'), sl: pg.querySelector('.ae-sl'), pos: null, closed: false };
      if (p.typ === 'taster') {
        pg.classList.add('ae-click');
        const press = (on) => post('sceneParam', { name: 'b' + p.idx, value: on ? 1 : 0 });
        pg.addEventListener('pointerdown', (e) => { e.preventDefault(); try { pg.setPointerCapture(e.pointerId); } catch (x) {} press(true); });
        pg.addEventListener('pointerup', () => press(false));
        pg.addEventListener('pointercancel', () => press(false));
        el('title', {}, pg).textContent = 'Gedrückt halten';
      }
      if (p.typ === 'schalter') {
        pg.classList.add('ae-click');
        pg.addEventListener('click', () => post('sceneParam', { name: 's' + p.idx, value: parts[p.id].closed ? 0 : 1 }));
        el('title', {}, pg).textContent = 'Klicken zum Umschalten';
      }
      if (p.typ === 'poti') {
        pg.classList.add('ae-click');
        const setPos = (x) => { const v = Math.max(0, Math.min(100, Math.round(x))); parts[p.id].pos = v / 100; post('sceneParam', { name: 'p' + p.idx, value: v }); aePot(parts[p.id]); };
        pg.addEventListener('wheel', (e) => { e.preventDefault(); const cur = parts[p.id].pos === null ? 0.5 : parts[p.id].pos; setPos(cur * 100 + (e.deltaY < 0 ? 5 : -5)); }, { passive: false });
        let drag = null;
        pg.addEventListener('pointerdown', (e) => { e.preventDefault(); try { pg.setPointerCapture(e.pointerId); } catch (x) {} drag = { y: e.clientY, v: (parts[p.id].pos === null ? 0.5 : parts[p.id].pos) * 100 }; });
        pg.addEventListener('pointermove', (e) => { if (drag) setPos(drag.v + (drag.y - e.clientY) * 0.5); });
        pg.addEventListener('pointerup', () => { drag = null; });
        el('title', {}, pg).textContent = 'Drehen: Mausrad oder ziehen (hoch/runter)';
      }
      if (p.label) text(g, p.lx, p.ly, p.label, 10.5, '#cbd5e1', 400);
    });
    const wireG = el('g', {}, g);
    const wires = R.wires.map((w) => {
      const pts = w.points.map((q) => q[0] + ',' + q[1]).join(' ');
      const halo = el('polyline', { points: pts, fill: 'none', stroke: '#9ca3af', 'stroke-width': 5.4, 'stroke-linejoin': 'round', opacity: w.color === '#111827' ? 1 : 0 }, wireG);
      const glow = el('polyline', { points: pts, fill: 'none', stroke: AE_HI, 'stroke-width': 8, 'stroke-linejoin': 'round', opacity: 0 }, wireG);
      const line = el('polyline', { points: pts, fill: 'none', stroke: w.color, 'stroke-width': 3, 'stroke-linejoin': 'round' }, wireG);
      const dash = el('polyline', { points: pts, fill: 'none', stroke: AE_HI, 'stroke-width': 3, 'stroke-dasharray': '6 6', opacity: 0 }, wireG);
      [w.points[0], w.points[w.points.length - 1]].forEach((q) => el('circle', { cx: q[0], cy: q[1], r: 2.4, fill: '#e5e7eb' }, wireG));
      return { w: w, halo: halo, glow: glow, line: line, dash: dash };
    });
    // Prüfleiste und Pins live
    const bar = document.createElement('div'); bar.className = 'ae-bar'; ui.appendChild(bar);
    const pinsBox = document.createElement('div'); ui.appendChild(pinsBox);
    let lastBar = '', lastPins = '';
    function showBar(probs) {
      const key = JSON.stringify(probs);
      if (key === lastBar) return;
      lastBar = key;
      bar.textContent = '';
      const list = probs.length ? probs : [{ level: 'ok', text: '✓ Keine Auffälligkeiten (kein Kurzschluss, LEDs mit Vorwiderstand, keine belegten Pins).' }];
      list.forEach((p) => { const d = document.createElement('div'); d.className = 'ae-msg ae-' + p.level; d.textContent = (p.level === 'fehler' ? '✖ ' : p.level === 'warnung' ? '⚠ ' : p.level === 'hinweis' ? 'ⓘ ' : '') + p.text; bar.appendChild(d); });
    }
    function showPins(sc) {
      const rows = (sc ? sc.pins : []).map((p) => [p.pin + ' · ' + (p.arduino || ''), AE_MODE[p.mode] + (p.mode === 'input' && p.pull !== 'none' ? ', Pull-' + (p.pull === 'up' ? 'up' : 'down') : ''), aeLevelText(p), p.ma === null ? '' : Math.abs(p.ma).toFixed(1).replace('.', ',') + ' mA']);
      const key = JSON.stringify(rows);
      if (key === lastPins) return;
      lastPins = key;
      pinsBox.innerHTML = '';
      const h = document.createElement('div'); h.className = 'ae-legend';
      h.innerHTML = '<b>Pins live</b> &nbsp; <span class="ae-c-hi">━ HIGH</span><span class="ae-c-lo">━ LOW</span><span class="ae-c-hi">╍ PWM</span><span class="ae-c-mid">━ dazwischen/analog</span><span class="ae-c-off">┄ offen</span>';
      pinsBox.appendChild(h);
      if (!rows.length) return;
      const t = document.createElement('table'); t.className = 'ae-pins';
      const hr = document.createElement('tr'); ['Pin', 'Modus', 'Wert', 'Strom'].forEach((x) => { const th = document.createElement('th'); th.textContent = x; hr.appendChild(th); }); t.appendChild(hr);
      rows.forEach((r) => { const tr = document.createElement('tr'); r.forEach((x) => { const td = document.createElement('td'); td.textContent = x; tr.appendChild(td); }); t.appendChild(tr); });
      pinsBox.appendChild(t);
    }
    showBar(A.checks || []);
    showPins(null);
    function aePot(P) {
      if (!P.ptr || P.pos === null) return;
      P.ptr.setAttribute('transform', 'rotate(' + (-135 + 270 * P.pos).toFixed(1) + ' 32 33)');
    }
    function update(out, s) {
      const sc = s && s.scene && s.scene.id === 'aufbau' ? s.scene : null;
      const live = !!sc && s && (s.state === 'running' || s.state === 'paused');
      wires.forEach((W) => {
        let col = W.w.color, dashOn = false, glowOn = false, dashArr = null;
        if (live) {
          const net = sc.netOf[W.w.node];
          const st = net === undefined ? 'offen' : sc.nets[net];
          col = st === 'high' ? AE_HI : st === 'low' ? AE_LO : st === 'mid' ? AE_MID : st === 'kurz' ? AE_SHORT : AE_OFF;
          if (st === 'offen') dashArr = '3 4';
          dashOn = net !== undefined && sc.pwmNet[net];
          glowOn = st === 'high' && !dashOn;
          if (dashOn) col = AE_LO;
        }
        W.line.setAttribute('stroke', col);
        if (dashArr) W.line.setAttribute('stroke-dasharray', dashArr); else W.line.removeAttribute('stroke-dasharray');
        W.halo.setAttribute('opacity', col === '#111827' ? 1 : 0);
        W.dash.setAttribute('opacity', dashOn ? 1 : 0);
        W.glow.setAttribute('opacity', glowOn ? 0.25 : 0);
      });
      Object.keys(parts).forEach((id) => {
        const P = parts[id];
        if (P.p.typ === 'led' || P.p.typ === 'rgb-led') {
          P.glows.forEach((gl) => {
            const k = gl.getAttribute('data-k');
            const b = live ? (sc.led[k ? id + ':' + k : id] || 0) : 0;
            gl.setAttribute('opacity', (gl.getAttribute('r') === '7' ? 0.45 : 0.6) * b);
          });
          if (P.dome) P.dome.setAttribute('opacity', (0.78 + 0.2 * (live ? (sc.led[id] || 0) : 0)).toFixed(2));
        }
        if (P.p.typ === 'taster' && P.cap) {
          const on = !!(sc && sc.closed[id]);
          P.cap.setAttribute('r', on ? 12.8 : 14);
          if (P.hl) P.hl.setAttribute('opacity', on ? 0.05 : 0.18);
          P.closed = on;
        }
        if (P.p.typ === 'schalter' && P.sl) {
          P.closed = !!(sc && sc.closed[id]);
          P.sl.setAttribute('transform', P.closed ? 'translate(20,0)' : '');
        }
        if (P.p.typ === 'poti' && sc && sc.pos[id] !== undefined) { P.pos = sc.pos[id]; aePot(P); }
      });
      if (ld4) ld4.setAttribute('fill', out && out.PA5 ? '#3ddc6a' : '#bfe8c9');
      if (sc) {
        showBar((A.checks || []).concat(live ? sc.live : []));
        showPins(live ? sc : null);
      }
    }
    return { update: update, init() { post('scene', { id: 'aufbau', key: part.key }); } };
  }
`;
