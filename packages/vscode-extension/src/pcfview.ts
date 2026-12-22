/**
 * Ampel über I2C-Portexpander unter „Sketch → Lernsituation“ (seit 0.13.0): links Einfahrt der Lagerhalle mit Ampel und
 * Taster (sceneParam 'btn'), Mitte der PCF8574 mit P0 … P7 (Latch und Pegel, Bedeutung), Pin-Schilder SDA/SCL,
 * rechts der Busmonitor: SCL und SDA der letzten Übertragung (START, Adresse + R/W, ACK, Daten, STOP) als
 * idealisierter Pegelverlauf mit Beschriftung, darunter Klartext und die letzten Telegramme.
 * Checkbox „Nach jedem Telegramm anhalten“ (sceneParam 'pause').
 * Darstellung NUR aus dem Snapshot (`scene.id === 'pcf8574'`); keine Animation in Wandzeit. Keine Auswertung.
 * Das Skript darf weder Backticks noch Dollar-Klammer-Ausdrücke enthalten (Template-String in webview.ts).
 */
export const PCF_JS = String.raw`
  // ---------- Ampel über I2C-Portexpander ----------
  function drawPcf(g, part, id) {
    const P = DATA.pcf;
    const C_TXT = '#e8edf5', C_DIM = '#9aa7bd', C_LINE = '#5b6b82', C_HOT = '#f5a524', C_SIG = '#5fd4e0', C_ACK = '#3cff6e', C_NAK = '#ff6b6f';
    text(g, 550, 18, TR(part.label), 18, C_TXT, 600);
    const hx = (v) => '0x' + (v < 16 ? '0' : '') + v.toString(16).toUpperCase();
    const bin = (v) => { let s = ''; for (let i = 7; i >= 0; i--) { s += (v >> i) & 1; if (i === 4) s += ' '; } return s; };

    // ================= Einfahrt
    el('rect', { x: 10, y: 30, width: 230, height: 470, rx: 8, fill: '#121927', stroke: '#33405a' }, g);
    text(g, 22, 48, TR('Einfahrt Lagerhalle'), 12.5, C_DIM, 700, 'start');
    el('rect', { x: 24, y: 300, width: 200, height: 120, fill: '#3a4252', stroke: '#2b3444', 'stroke-width': 2 }, g);
    el('rect', { x: 64, y: 330, width: 120, height: 90, fill: '#262d3b', stroke: '#4a566c' }, g);
    for (let i = 0; i < 6; i++) el('path', { d: 'M64 ' + (340 + i * 14) + ' H184', stroke: '#4a566c' }, g);
    el('path', { d: 'M24 300 L124 250 L224 300', fill: '#4a5568', stroke: '#2b3444', 'stroke-width': 2 }, g);
    // Ampel
    el('rect', { x: 198, y: 120, width: 6, height: 180, fill: '#6c7890' }, g);
    el('rect', { x: 176, y: 70, width: 50, height: 130, rx: 10, fill: '#1a1f2a', stroke: '#4a566c', 'stroke-width': 2 }, g);
    const cols = ['#ff4d4d', '#ffcf3a', '#3cff6e'];
    const lights = [0, 1, 2].map((i) => {
      const c = el('circle', { cx: 201, cy: 95 + i * 40, r: 15, fill: '#2b3040' }, g);
      const glow = el('circle', { cx: 201, cy: 95 + i * 40, r: 22, fill: cols[i], opacity: 0 }, g);
      return { c: c, glow: glow };
    });
    // Taster
    const bg = el('g', {}, g);
    const bRect = el('rect', { x: 30, y: 432, width: 140, height: 50, rx: 8, fill: '#1f3a5a', stroke: '#c9d3e3', 'stroke-width': 1.4 }, bg);
    text(bg, 100, 453, TR('Einfahrt anfordern'), 11.5, C_TXT, 700);
    text(bg, 100, 470, TR('Taster an P7'), 10, C_DIM, 600);
    bg.setAttribute('class', 'kp-key');
    bg.addEventListener('pointerdown', (e) => { e.preventDefault(); try { bg.setPointerCapture(e.pointerId); } catch (x) {} post('sceneParam', { name: 'btn', value: 1 }); });
    const up = () => post('sceneParam', { name: 'btn', value: 0 });
    bg.addEventListener('pointerup', up); bg.addEventListener('pointercancel', up);

    // ================= PCF8574
    el('rect', { x: 250, y: 30, width: 330, height: 470, rx: 8, fill: '#121927', stroke: '#33405a', 'stroke-dasharray': '6 4' }, g);
    text(g, 262, 48, TR('Portexpander PCF8574, Adresse {0}', hx(P.address)), 12.5, C_DIM, 700, 'start');
    const tagS = [[P.sda, 'SDA', 100], [P.scl, 'SCL', 160]].map((t) => {
      const r = el('rect', { x: 262, y: t[2] - 22, width: 100, height: 44, rx: 7, fill: '#10151f', stroke: '#c9d3e3', 'stroke-width': 1.5 }, g);
      text(g, 312, t[2] - 3, t[0], 14, C_TXT, 700);
      text(g, 312, t[2] + 13, t[1], 9.5, C_DIM);
      el('path', { d: 'M362 ' + t[2] + ' H400', stroke: C_LINE, 'stroke-width': 2 }, g);
      return r;
    });
    xn(text(g, 312, 200, TR('Pull-ups auf dem Modul'), 9.5, C_DIM, 600));
    el('rect', { x: 400, y: 70, width: 165, height: 330, rx: 6, fill: '#1d2533', stroke: '#c9d3e3', 'stroke-width': 1.5 }, g);
    text(g, 482, 88, 'PCF8574', 12, C_TXT, 800);
    xn(text(g, 482, 104, 'A2 A1 A0 = GND', 10, C_DIM, 600));
    text(g, 412, 124, TR('Pin'), 10, C_DIM, 700, 'start'); text(g, 440, 124, TR('Bit'), 10, C_DIM, 700, 'start'); text(g, 464, 124, TR('Pegel'), 10, C_DIM, 700, 'start'); text(g, 512, 124, TR('an|Anschluss'), 10, C_DIM, 700, 'start');
    const MEAN = [TR('LED rot'), TR('LED gelb'), TR('LED grün'), '–', '–', '–', '–', TR('Taster|P7')];
    const prow = [];
    for (let i = 0; i < 8; i++) {
      const y = 146 + i * 30;
      text(g, 412, y, 'P' + i, 12, C_TXT, 700, 'start');
      const b = text(g, 444, y, '1', 12, C_TXT, 800, 'start');
      const lv = text(g, 464, y, '', 11, C_TXT, 800, 'start');
      text(g, 512, y, MEAN[i], 9.5, C_DIM, 600, 'start');
      prow.push({ b: b, lv: lv });
    }
    const pInfo = [420, 440, 460, 480].map((y) => text(g, 262, y, '', 11.5, C_TXT, 600, 'start'));

    // ================= Busmonitor
    el('rect', { x: 590, y: 30, width: 500, height: 470, rx: 8, fill: '#121927', stroke: '#33405a', 'stroke-dasharray': '6 4' }, g);
    text(g, 602, 48, TR('Busmonitor I2C: letzte Übertragung'), 12.5, C_DIM, 700, 'start');
    const MX0 = 650, MX1 = 1078, Y_SCL = 90, Y_SDA = 160, HH = 22;
    text(g, 602, Y_SCL + 4, 'SCL', 12, C_TXT, 700, 'start'); text(g, 602, Y_SCL + 18, P.scl, 10, C_DIM, 600, 'start');
    text(g, 602, Y_SDA + 4, 'SDA', 12, C_TXT, 700, 'start'); text(g, 602, Y_SDA + 18, P.sda, 10, C_DIM, 600, 'start');
    const tScl = el('path', { d: '', stroke: C_SIG, 'stroke-width': 2, fill: 'none' }, g);
    const tSda = el('path', { d: '', stroke: C_SIG, 'stroke-width': 2, fill: 'none' }, g);
    const annot = el('g', {}, g);
    const mon = [260, 282, 304, 326].map((y) => text(g, 602, y, '', 12, C_TXT, 600, 'start'));
    text(g, 602, 356, TR('Letzte Telegramme:'), 11.5, C_DIM, 700, 'start');
    const hist = [376, 394, 412, 430].map((y) => text(g, 602, y, '', 11, C_DIM, 600, 'start'));
    xn(text(g, 602, 454, TR('Grün = ACK (SDA im 9. Takt LOW), rot = NACK. Beim Lesen bestätigt der'), 10.5, C_DIM, 400, 'start'));
    xn(text(g, 602, 470, TR('Controller jedes Byte selbst – das letzte mit NACK, danach STOP.'), 10.5, C_DIM, 400, 'start'));
    xn(text(g, 602, 486, TR('Daten wechseln nur, wenn SCL LOW ist; START/STOP: SDA ändert sich bei SCL HIGH.'), 10.5, C_DIM, 400, 'start'));

    // Bedienleiste
    const ui = $('scene-ui');
    ui.textContent = '';
    ui.hidden = false;
    const bar = document.createElement('div'); bar.className = 'xbar';
    const st = vscode.getState() || {};
    let pause = !!st.pcfPause;
    const lab = document.createElement('label');
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.id = 'pcf-pause'; cb.checked = pause;
    lab.appendChild(cb); lab.appendChild(document.createTextNode(TR('Nach jedem Telegramm anhalten (bei STOP)')));
    cb.onchange = () => { pause = cb.checked; saveState({ pcfPause: pause }); post('sceneParam', { name: 'pause', value: pause ? 1 : 0 }); };
    bar.appendChild(lab);
    ui.appendChild(bar);

    const desc = (t) => (t.addrAck ? (t.read ? TR('Lesen von {0}: {1}', hx(t.address), t.bytes.map((b) => hx(b.value)).join(' ')) : TR('Schreiben an {0}: {1}', hx(t.address), t.bytes.map((b) => hx(b.value)).join(' '))) : t.read ? TR('Adresse {0} (Lesen): keine Antwort (NACK)', hx(t.address)) : TR('Adresse {0} (Schreiben): keine Antwort (NACK)', hx(t.address)));
    function update(out, s) {
      const sc = s && s.scene && s.scene.id === 'pcf8574' ? s.scene : null;
      const latch = sc ? sc.latch : 0xff, pins = sc ? sc.pins : 0xff;
      [sc && sc.red, sc && sc.yellow, sc && sc.green].forEach((on, i) => {
        lights[i].c.setAttribute('fill', on ? cols[i] : '#2b3040');
        lights[i].glow.setAttribute('opacity', on ? 0.3 : 0);
      });
      bRect.setAttribute('stroke', sc && sc.btn ? C_HOT : '#c9d3e3');
      for (let i = 0; i < 8; i++) {
        const b = (latch >> i) & 1, v = (pins >> i) & 1;
        prow[i].b.textContent = String(b);
        prow[i].lv.textContent = v ? 'HIGH' : 'LOW';
        prow[i].lv.setAttribute('fill', i < 3 && !v ? cols[i] : i === 7 && !v ? C_HOT : C_TXT);
      }
      pInfo[0].textContent = sc ? TR('Zuletzt geschrieben: {0} = {1}', hx(latch), bin(latch)) : TR('Keine Firmware: ELF laden und ▶ Start drücken');
      pInfo[0].setAttribute('fill', sc ? C_TXT : C_HOT);
      pInfo[1].textContent = sc ? TR('LED leuchtet, wenn ihr Bit 0 ist (LED an +3,3 V)') : '';
      pInfo[2].textContent = sc ? TR('P7 (Taster): {0}{1}', sc.btn ? TR('gedrückt → LOW') : TR('offen → HIGH'), (latch & 0x80) ? '' : TR(' – P7 wurde 0 geschrieben, Taster nicht lesbar!')) : '';
      pInfo[2].setAttribute('fill', sc && !(latch & 0x80) ? C_NAK : C_TXT);
      pInfo[3].textContent = sc ? TR('Übertragungen seit Start: {0}', sc.total) : '';
      tagS.forEach((r) => r.setAttribute('stroke', '#c9d3e3'));
      // Busmonitor
      while (annot.firstChild) annot.removeChild(annot.firstChild);
      const tr = sc && sc.transfers.length ? sc.transfers[sc.transfers.length - 1] : null;
      if (!tr) {
        tScl.setAttribute('d', 'M' + MX0 + ' ' + Y_SCL + ' H' + MX1); tSda.setAttribute('d', 'M' + MX0 + ' ' + Y_SDA + ' H' + MX1);
        mon.forEach((t) => (t.textContent = '')); mon[0].textContent = TR('Noch keine Übertragung');
        hist.forEach((t) => (t.textContent = ''));
        return;
      }
      const groups = [{ v: (tr.address << 1) | (tr.read ? 1 : 0), ack: tr.addrAck, label: hx(tr.address) + (tr.read ? ' R' : ' W') }];
      tr.bytes.slice(0, 3).forEach((b) => groups.push({ v: b.value, ack: b.ack, label: hx(b.value) }));
      const nb = groups.length * 9;
      const bw = (MX1 - MX0 - 60) / nb;
      const yS = (v) => Y_SCL + (v ? 0 : HH), yD = (v) => Y_SDA + (v ? 0 : HH);
      // START
      let x = MX0 + 10;
      let dC = 'M' + MX0 + ' ' + yS(1) + ' H' + (x + 12);
      let dD = 'M' + MX0 + ' ' + yD(1) + ' H' + x + ' V' + yD(0);
      x += 12;
      dC += ' V' + yS(0);
      el('path', { d: 'M' + (x - 12) + ' ' + (Y_SDA + HH + 6) + ' v10', stroke: C_HOT, 'stroke-width': 1.5 }, annot);
      text(annot, x - 12, Y_SDA + HH + 28, TR('Start'), 10, C_HOT, 700);
      groups.forEach((gr, gi) => {
        for (let k = 0; k < 9; k++) {
          const v = k < 8 ? ((gr.v >> (7 - k)) & 1) === 1 : !gr.ack;
          dD += ' H' + x.toFixed(1) + ' V' + yD(v);
          dC += ' H' + (x + bw / 2).toFixed(1) + ' V' + yS(1) + ' H' + (x + bw).toFixed(1) + ' V' + yS(0);
          if (k === 8) {
            el('rect', { x: x + 1, y: Y_SDA - 4, width: bw - 2, height: HH + 8, rx: 3, fill: gr.ack ? C_ACK : C_NAK, opacity: 0.18 }, annot);
            text(annot, x + bw / 2, Y_SDA + HH + 28, gr.ack ? 'ACK' : 'NACK', 9.5, gr.ack ? C_ACK : C_NAK, 700);
          }
          x += bw;
        }
        const gx = x - 9 * bw;
        el('rect', { x: gx, y: Y_SDA + HH + 40, width: 8 * bw - 2, height: 20, rx: 3, fill: '#10151f', stroke: gi === 0 ? C_HOT : C_SIG }, annot);
        text(annot, gx + 4 * bw, Y_SDA + HH + 54, gi === 0 ? TR('Adresse {0}', gr.label) : TR('Daten {0}', gr.label), 10.5, C_TXT, 700);
      });
      // STOP
      dD += ' H' + x.toFixed(1) + ' V' + yD(0) + ' H' + (x + 12).toFixed(1) + ' V' + yD(1) + ' H' + MX1;
      dC += ' H' + (x + 6).toFixed(1) + ' V' + yS(1) + ' H' + MX1;
      el('path', { d: 'M' + (x + 12) + ' ' + (Y_SDA + HH + 6) + ' v10', stroke: C_HOT, 'stroke-width': 1.5 }, annot);
      text(annot, x + 16, Y_SDA + HH + 28, TR('Stopp'), 10, C_HOT, 700, 'start');
      tScl.setAttribute('d', dC); tSda.setAttribute('d', dD);
      mon[0].textContent = desc(tr);
      mon[0].setAttribute('fill', tr.addrAck ? C_HOT : C_NAK);
      if (tr.addrAck && !tr.read && tr.bytes.length) {
        const v = tr.bytes[0].value; const lit = [];
        if (!(v & 1)) lit.push(TR('rot')); if (!(v & 2)) lit.push(TR('gelb')); if (!(v & 4)) lit.push(TR('grün'));
        mon[1].textContent = TR('{0} = {1} → leuchtet: {2}', hx(v), bin(v), lit.length ? lit.join(' + ') : TR('nichts'));
      } else if (tr.addrAck && tr.read && tr.bytes.length) {
        const v = tr.bytes[0].value;
        mon[1].textContent = TR('gelesen: {0} → P7 = {1}{2}', bin(v), (v >> 7) & 1, v & 0x80 ? TR(' (Taster offen)') : TR(' (Taster gedrückt)'));
      } else mon[1].textContent = tr.addrAck ? '' : TR('Kein Baustein mit dieser Adresse – der Controller bricht ab (STOP).');
      mon[2].textContent = TR('Adressbyte = Adresse · 2 + R/W = {0} · 2 + {1} = {2}', hx(tr.address), tr.read ? 1 : 0, hx((tr.address << 1) | (tr.read ? 1 : 0)));
      mon[3].textContent = tr.period ? TR('Takt laut TIMINGR: {0} kHz (echt etwas langsamer, ≈ 100 kHz)', (48e6 / tr.period / 1000).toFixed(0)) : '';
      const last = sc.transfers.slice(-4).reverse();
      hist.forEach((t, i) => { t.textContent = last[i] ? desc(last[i]) : ''; t.setAttribute('fill', last[i] && !last[i].addrAck ? C_NAK : C_DIM); });
    }
    return { update: update, init() { post('scene', { id: 'pcf8574' }); post('sceneParam', { name: 'pause', value: pause ? 1 : 0 }); } };
  }
`;
