/**
 * Wetterstation mit MQTT unter „Sketch → Lernsituation“ (seit 0.16.0):
 * links der Mast mit vier Sensoren (TMP36, Lichtsensor, Anemometer, Regenwippe) und ihren Pin-Panels, in der Mitte das
 * WLAN-Modul ESP32-C3 an USART1 (PB6/PB7) mit der letzten AT-Zeile, dann der Broker, rechts die zwei Clients
 * „Anzeige im Haus“ und „App“. Bedienleiste: Temperatur, Helligkeit, Wind, Regen, „WLAN-Modul stromlos“ (Last Will),
 * App: Messintervall senden.
 * Darstellung NUR aus dem Snapshot (`scene.id === 'weather'`); keine Animation in Wandzeit; keine Auswertung.
 * Das Skript darf weder Backticks noch Dollar-Klammer-Ausdrücke enthalten (Template-String in webview.ts).
 */
export const WEATHER_JS = String.raw`
  // ---------- Wetterstation mit MQTT ----------
  function drawWeather(g, part, id) {
    const W = DATA.weather;
    const C_TXT = '#e8edf5', C_DIM = '#9aa7bd', C_LINE = '#5b6b82', C_HOT = '#ffd23f', C_BLUE = '#4da3ff', C_ORA = '#ff9a3c', C_GRN = '#5bd68a', C_RED = '#ff5a5f', C_SIG = '#5fd4e0', C_VIO = '#b48cff';
    const st0 = vscode.getState() || {};
    const P = { temp: W.temp0, light: W.light0, wind: W.wind0, rain: W.rain0, power: true, ival: 10 };
    ['temp', 'light', 'wind', 'rain', 'ival'].forEach((k) => { if (typeof (st0.wx || {})[k] === 'number') P[k] = st0.wx[k]; });
    if ([0, 6, 30].indexOf(P.rain) < 0) P.rain = 0;
    function tag(cx, y, w, title, sub, color) {
      el('rect', { x: cx - w / 2, y: y, width: w, height: 44, rx: 7, fill: '#10151f', stroke: color, 'stroke-width': 1.5 }, g);
      // seit 0.21.0: Pin und Funktionswort (z. B. „PA9“ / „Motor“)
      text(g, cx, sub ? y + 20 : y + 27, title, 15, color, 700);
      if (sub) text(g, cx, y + 36, sub, 12, color, 600);
    }
    const wire = (d, color) => el('path', { d: d, stroke: color || C_LINE, 'stroke-width': 1.8, fill: 'none', 'stroke-dasharray': '4 3' }, g);
    const box = (x, y, w, h, title) => { el('rect', { x: x, y: y, width: w, height: h, rx: 8, fill: '#121927', stroke: '#33405a' }, g); if (title) text(g, x + w / 2, y + 18, title, 11.5, C_DIM, 700); };
    text(g, 550, 18, TR(part.label), 18, C_TXT, 600);
    const status = text(g, 22, 44, '', 13, C_HOT, 700, 'start');

    // ================= Außenszene: Himmel, Wiese, Mast mit Sensoren (links), Pin-Panels (rechts daneben)
    box(10, 56, 330, 490, TR('Wetterstation im Garten'));
    const SX0 = 18, SX1 = 204, SY0 = 84, GY = 468, MX = 112;
    const sky = el('rect', { x: SX0, y: SY0, width: SX1 - SX0, height: GY - SY0, rx: 6, fill: '#3d6fa8' }, g);
    const sunG = el('g', {}, g);
    const sunGlow = el('circle', { cx: 44, cy: 118, r: 20, fill: '#ffd23f', opacity: 0.25 }, sunG);
    const sunC = el('circle', { cx: 44, cy: 118, r: 12, fill: '#ffd23f' }, sunG);
    const cloud = (x, y, k) => {
      const c = el('g', {}, g);
      el('ellipse', { cx: x, cy: y, rx: 26 * k, ry: 11 * k }, c);
      el('ellipse', { cx: x - 14 * k, cy: y + 3, rx: 15 * k, ry: 9 * k }, c);
      el('ellipse', { cx: x + 12 * k, cy: y - 7 * k, rx: 16 * k, ry: 11 * k }, c);
      return c;
    };
    const clouds = [cloud(160, 104, 1.15), cloud(64, 136, 0.95)];
    const rainG = el('g', {}, g);
    const drops = [];
    for (let i = 0; i < 26; i++) drops.push(el('path', { d: '', stroke: '#a9c8ee', 'stroke-width': 1.6, 'stroke-linecap': 'round', opacity: 0.85 }, rainG));
    const streaks = [0, 1, 2].map((i) => el('path', { d: '', stroke: '#e8f1ff', 'stroke-width': 1.5, fill: 'none', 'stroke-linecap': 'round', opacity: 0 }, g));
    // Wiese
    el('path', { d: 'M' + SX0 + ' ' + GY + ' H' + SX1 + ' V' + (GY + 22) + ' Q' + SX1 + ' ' + (GY + 28) + ' ' + (SX1 - 6) + ' ' + (GY + 28) + ' H' + (SX0 + 6) + ' Q' + SX0 + ' ' + (GY + 28) + ' ' + SX0 + ' ' + (GY + 22) + ' Z', fill: '#2f5d3a' }, g);
    el('path', { d: 'M' + SX0 + ' ' + GY + ' H' + SX1, stroke: '#3f7a4c', 'stroke-width': 3 }, g);
    const blades = [];
    for (let x = SX0 + 5; x < SX1 - 3; x += 7) blades.push({ x: x, h: 7 + ((x * 7) % 9), p: el('path', { d: '', stroke: '#5aa86a', 'stroke-width': 1.6, fill: 'none', 'stroke-linecap': 'round' }, g) });
    // Mast mit Fundament
    el('rect', { x: MX - 12, y: GY - 6, width: 24, height: 12, rx: 2, fill: '#8a8f99' }, g);
    el('rect', { x: MX - 3.5, y: 116, width: 7, height: GY - 116, rx: 2, fill: '#b4bac6', stroke: '#7d8594', 'stroke-width': 1 }, g);
    // Lichtsensor oben auf dem Mast
    el('rect', { x: MX - 9, y: 110, width: 18, height: 8, rx: 2, fill: '#d8dde6', stroke: '#7d8594' }, g);
    const sun = el('path', { d: 'M' + (MX - 7) + ' 110 A7 7 0 0 1 ' + (MX + 7) + ' 110 Z', fill: '#fff6c8', stroke: '#c9b45c', 'stroke-width': 1 }, g);
    text(g, MX - 12, 108, TR('Lichtsensor'), 9.5, '#eaf1fb', 600, 'end');
    // Ausleger mit Anemometer (Schalenstern, leicht von oben)
    const AY = 176, AX = 50, HY = 154;
    el('rect', { x: AX - 4, y: AY - 3, width: MX - AX + 4, height: 6, rx: 2, fill: '#b4bac6', stroke: '#7d8594', 'stroke-width': 1 }, g);
    el('rect', { x: AX - 2, y: HY, width: 4, height: AY - HY, fill: '#9aa3b2' }, g);
    const star = el('g', {}, g);
    for (let k = 0; k < 3; k++) { el('path', { d: '', stroke: '#d8dde6', 'stroke-width': 2.2, 'stroke-linecap': 'round' }, star); el('path', { d: '', fill: '#f2f5fa', stroke: '#7d8594', 'stroke-width': 1 }, star); }
    el('circle', { cx: AX, cy: HY, r: 4, fill: '#7d8594' }, g);
    text(g, AX, AY + 18, TR('Anemometer'), 9.5, '#eaf1fb', 600);
    // Regenwippe: Trichter-Zylinder an kurzem Ausleger, Fenster zeigt die Wippe
    const RY = 246, RX0 = 150, RX1 = 194;
    el('rect', { x: MX, y: RY + 14, width: RX0 - MX, height: 5, rx: 2, fill: '#b4bac6', stroke: '#7d8594', 'stroke-width': 1 }, g);
    el('path', { d: 'M' + RX0 + ' ' + (RY - 18) + ' H' + RX1 + ' V' + (RY + 22) + ' Q' + RX1 + ' ' + (RY + 26) + ' ' + (RX1 - 4) + ' ' + (RY + 26) + ' H' + (RX0 + 4) + ' Q' + RX0 + ' ' + (RY + 26) + ' ' + RX0 + ' ' + (RY + 22) + ' Z', fill: '#e6ebf3', stroke: '#7d8594', 'stroke-width': 1.2 }, g);
    el('ellipse', { cx: (RX0 + RX1) / 2, cy: RY - 18, rx: (RX1 - RX0) / 2, ry: 5, fill: '#5b6b82', stroke: '#7d8594' }, g);
    el('rect', { x: RX0 + 8, y: RY - 4, width: RX1 - RX0 - 16, height: 20, rx: 3, fill: '#1b2230' }, g);
    const tip = el('path', { d: '', stroke: '#5fd4e0', 'stroke-width': 2.5, fill: 'none', 'stroke-linecap': 'round' }, g);
    text(g, (RX0 + RX1) / 2, RY + 40, TR('Regenwippe'), 9.5, '#eaf1fb', 600);
    // Wetterhütte (Lamellen) mit TMP36 rechts am Mast
    const HX0 = 124, HX1 = 190, HT = 318, HB = 394;
    el('rect', { x: MX, y: 352, width: HX0 - MX, height: 5, fill: '#b4bac6' }, g);
    el('path', { d: 'M' + (HX0 - 5) + ' ' + HT + ' L' + ((HX0 + HX1) / 2) + ' ' + (HT - 16) + ' L' + (HX1 + 5) + ' ' + HT + ' Z', fill: '#d8dde6', stroke: '#7d8594' }, g);
    el('rect', { x: HX0, y: HT, width: HX1 - HX0, height: HB - HT, rx: 2, fill: '#f2f5fa', stroke: '#7d8594' }, g);
    for (let y = HT + 7; y < HB - 2; y += 7) el('path', { d: 'M' + (HX0 + 4) + ' ' + y + ' l' + (HX1 - HX0 - 8) + ' 3', stroke: '#b4bac6', 'stroke-width': 1.6 }, g);
    el('rect', { x: (HX0 + HX1) / 2 - 22, y: HT + 26, width: 44, height: 22, rx: 3, fill: '#1b2230' }, g);
    const tempTxt = text(g, (HX0 + HX1) / 2, HT + 42, '', 12.5, '#5fd4e0', 700);
    text(g, (HX0 + HX1) / 2, HB + 14, TR('Wetterhütte · TMP36'), 9.5, '#eaf1fb', 600);
    // Pin-Panels mit Messwert (3. Zeile)
    function tag3(cy, w, title, sub, color) {
      el('rect', { x: 276 - w / 2, y: cy - 29, width: w, height: 58, rx: 7, fill: '#10151f', stroke: color, 'stroke-width': 1.5 }, g);
      // seit 0.21.0: Pin, Funktionswort, Messwert
      text(g, 276, cy - 8, title, 15, color, 700);
      text(g, 276, cy + 7, sub, 12, color, 600);
      return text(g, 276, cy + 21, '', 9.8, C_TXT, 600);
    }
    const lightV = tag3(112, 120, W.light.pin, TR('Licht'), C_SIG);
    wire('M' + (MX + 9) + ' 114 H216', C_SIG);
    const windTxt = tag3(AY, 120, W.wind.pin, TR('Wind'), C_HOT);
    wire('M' + (MX + 4) + ' ' + AY + ' H216', C_HOT);
    const rainTxt = tag3(RY, 120, W.rain.pin, TR('Regen'), C_HOT);
    wire('M' + RX1 + ' ' + RY + ' H216', C_HOT);
    const tempV = tag3(356, 120, W.temp.pin, TR('Temp.'), C_SIG);
    wire('M' + HX1 + ' 356 H216', C_SIG);
    xn(text(g, 276, 420, TR('Anemometer und Regenwippe:'), 9.5, C_DIM, 600));
    xn(text(g, 276, 434, TR('Reedkontakt gegen GND'), 9.5, C_DIM, 600));
    xn(text(g, 276, 452, TR('TMP36, Lichtsensor: analog'), 9.5, C_DIM, 600));

    // ================= WLAN-Modul an USART1
    box(352, 56, 236, 490, TR('WLAN-Modul an UART'));
    tag(410, 76, 104, W.tx.pin, 'TX', C_BLUE);
    tag(530, 76, 104, W.rx.pin, 'RX', C_ORA);
    const MOX = 400, MOY = 170;
    const modBody = el('rect', { x: MOX, y: MOY, width: 140, height: 86, rx: 4, fill: '#17191d', stroke: '#4a505a', 'stroke-width': 1.5 }, g);
    el('rect', { x: MOX + 10, y: MOY + 14, width: 46, height: 46, rx: 2, fill: '#0b0e14' }, g);
    text(g, MOX + 33, MOY + 35, 'ESP32', 10, '#c8ccd1', 700); text(g, MOX + 33, MOY + 49, 'C3', 11, '#c8ccd1', 700); el('rect', { x: MOX + 82, y: MOY + 54, width: 30, height: 20, rx: 4, fill: '#b9bfc7' }, g); el('rect', { x: MOX + 87, y: MOY + 62, width: 20, height: 4, rx: 2, fill: '#4a505a' }, g);
    el('path', { d: 'M' + (MOX + 74) + ' ' + (MOY + 14) + ' h52 v10 h-44 v10 h44 v10 h-44 v10 h44', stroke: '#d4b25c', 'stroke-width': 2, fill: 'none' }, g);
    const modLed = el('circle', { cx: MOX + 128, cy: MOY + 74, r: 4, fill: '#3a4a5e' }, g);
    xn(text(g, MOX + 70, MOY + 106, W.module, 10.5, C_DIM, 600));
    xn(text(g, MOX + 70, MOY + 120, TR('{0} Baud · 8N1', W.baud), 10, C_DIM));
    wire('M410 120 V' + MOY, C_BLUE);   // seit 0.21.0 ohne RX/TX am Modul (steht schon am Pin-Schild)
    wire('M530 120 V' + MOY, C_ORA);
    // letzte AT-Zeilen
    xn(el('rect', { x: 364, y: 316, width: 212, height: 108, rx: 6, fill: '#0b0e14', stroke: '#3b4659' }, g));
    xn(text(g, 372, 332, TR('UART zuletzt'), 10, C_DIM, 700, 'start'));
    const atL = [0, 1, 2, 3].map((i) => xn(text(g, 372, 352 + i * 19, '', 10, C_TXT, 500, 'start')));   // seit 0.20.0: steht im Bereich MQTT → AT
    atL.forEach((t) => t.setAttribute('font-family', 'Consolas, monospace'));
    const modState = text(g, 470, 330, '', 11.5, C_TXT, 700);
    const modSub = xn(text(g, 470, 348, '', 10, C_DIM, 600));
    // WLAN-Wellen zum Broker
    const waves = el('g', {}, g);
    for (let i = 0; i < 3; i++) el('path', { d: 'M' + (MOX + 150 + i * 9) + ' ' + (MOY + 26 - i * 7) + ' q8 ' + (17 + i * 7) + ' 0 ' + (34 + i * 14), stroke: C_GRN, 'stroke-width': 2, fill: 'none' }, waves);

    // ================= Broker
    box(600, 56, 200, 490, TR('Broker'));
    const BX = 700, BY = 170;
    el('rect', { x: BX - 56, y: BY, width: 112, height: 86, rx: 6, fill: '#2a3242', stroke: '#6b768c', 'stroke-width': 1.5 }, g);
    for (let i = 0; i < 3; i++) el('rect', { x: BX - 46, y: BY + 12 + i * 22, width: 92, height: 14, rx: 2, fill: '#1b2230', stroke: '#3b4659' }, g);
    const bLeds = [0, 1, 2].map((i) => el('circle', { cx: BX + 36, cy: BY + 19 + i * 22, r: 3, fill: C_GRN }, g));
    xn(text(g, BX, BY + 106, W.broker.name, 10.5, C_DIM, 600));
    xn(text(g, BX, BY + 120, W.broker.ip + ' : ' + W.broker.port, 10, C_DIM));
    const bClients = text(g, BX, 330, '', 11.5, C_TXT, 600);
    const bSubs = xn(text(g, BX, 350, '', 10.5, C_DIM, 600));
    const bRet = xn(text(g, BX, 368, '', 10.5, C_DIM, 600));
    xn(text(g, BX, 410, TR('Bereich „MQTT“:'), 10.5, C_DIM, 600));
    xn(text(g, BX, 426, TR('Ablauf · Pakete · Broker · AT'), 10.5, C_BLUE, 600));
    el('path', { d: 'M560 213 H' + (BX - 56), stroke: C_GRN, 'stroke-width': 1.5, 'stroke-dasharray': '2 5', fill: 'none' }, g);
    xn(text(g, BX, 450, TR('zuletzt:'), 10, C_DIM, 600));
    const lnkS = xn(text(g, BX, 466, '', 10, C_GRN, 600));
    // ================= Clients
    box(812, 56, 280, 490, TR('Clients (weitere MQTT-Teilnehmer)'));
    // Anzeige im Haus
    el('rect', { x: 836, y: 86, width: 232, height: 172, rx: 8, fill: '#0b0e14', stroke: '#6b768c', 'stroke-width': 2 }, g);
    text(g, 952, 104, TR('Client 1 · Anzeige im Haus'), 11.5, C_TXT, 700);
    xn(text(g, 952, 274, TR('Client-ID „anzeige“ · abonniert wetter/#'), 9.5, C_DIM, 600));
    const dStat = text(g, 952, 122, '', 10.5, C_GRN, 700);
    const dV = [0, 1, 2, 3].map((i) => text(g, 852, 148 + i * 25, '', 13, C_SIG, 700, 'start'));
    dV.forEach((t) => t.setAttribute('font-family', 'Consolas, monospace'));
    // App
    text(g, 952, 296, TR('Client 2 · App auf dem Handy'), 11.5, C_TXT, 700);
    el('rect', { x: 892, y: 306, width: 120, height: 210, rx: 14, fill: '#1b2230', stroke: '#8893a8', 'stroke-width': 2 }, g);
    el('rect', { x: 902, y: 320, width: 100, height: 174, rx: 4, fill: '#eef2f8' }, g);
    text(g, 952, 336, TR('Wetter-App'), 11, '#1b2230', 800);
    const aStat = text(g, 952, 350, '', 9.5, '#2e8b57', 700);
    const aV = [0, 1, 2, 3].map((i) => text(g, 910, 368 + i * 17, '', 10.5, '#1b2230', 600, 'start'));
    const aWarn = text(g, 952, 446, '', 10, '#c0392b', 800);
    el('rect', { x: 910, y: 456, width: 84, height: 26, rx: 5, fill: '#2a64b8' }, g);
    const aIv = text(g, 952, 474, '', 10, '#fff', 700);
    el('path', { d: 'M' + (BX + 56) + ' 200 C790 200 800 150 836 150', stroke: C_GRN, 'stroke-width': 1.5, 'stroke-dasharray': '2 5', fill: 'none' }, g);
    xn(text(g, 952, 532, TR('Client-ID „app“ · abonniert wetter/#'), 9.5, C_DIM, 600));
    el('path', { d: 'M' + (BX + 56) + ' 230 C800 230 820 400 892 400', stroke: C_GRN, 'stroke-width': 1.5, 'stroke-dasharray': '2 5', fill: 'none' }, g);

    // ================= Bedienleiste
    const ui = $('scene-ui');
    ui.textContent = '';
    ui.hidden = false;
    const xb = document.createElement('div'); xb.className = 'xbar';
    const slider = (key, label, min, max, unit, step) => {
      const l = document.createElement('label'); l.textContent = label + ' ';
      const r = document.createElement('input'); r.type = 'range'; r.id = 'wx-' + key; r.min = String(min); r.max = String(max); r.step = String(step || 1); r.value = String(P[key]);
      const v = document.createElement('span');
      const show = () => { v.textContent = ' ' + P[key] + ' ' + unit; };
      r.oninput = () => { P[key] = Number(r.value); show(); saveState({ wx: Object.assign({}, P) }); post('sceneParam', { name: key, value: P[key] }); };
      l.appendChild(r); l.appendChild(v); show(); xb.appendChild(l);
    };
    slider('temp', TR('Temperatur'), -20, 40, '°C');
    slider('light', TR('Helligkeit'), 0, 100, '%');
    slider('wind', TR('Wind'), 0, 100, 'km/h');
    const lr = document.createElement('label'); lr.textContent = TR('Regen ');
    const sr = document.createElement('select'); sr.id = 'wx-rain';
    [[0, TR('kein|Regen')], [6, TR('Regen (6 Kippen/min)')], [30, TR('Starkregen (30 Kippen/min)')]].forEach((m) => { const o = document.createElement('option'); o.value = String(m[0]); o.textContent = m[1]; sr.appendChild(o); });
    sr.value = String(P.rain);
    sr.onchange = () => { P.rain = Number(sr.value); saveState({ wx: Object.assign({}, P) }); post('sceneParam', { name: 'rain', value: P.rain }); };
    lr.appendChild(sr); xb.appendChild(lr);
    ui.appendChild(xb);
    const xb2 = document.createElement('div'); xb2.className = 'xbar';
    const bp = document.createElement('button'); bp.className = 'secondary'; bp.id = 'wx-power';
    bp.title = TR('Strom am WLAN-Modul weg: Es sendet nichts mehr. Der Broker merkt das erst nach 1,5 × Keepalive und verschickt dann den Last Will.');
    bp.onclick = () => post('sceneCmd', P.power ? 'moduleOff' : 'moduleOn');
    xb2.appendChild(bp);
    const li = document.createElement('label'); li.textContent = TR('App sendet Messintervall ');
    const si = document.createElement('select'); si.id = 'wx-ival';
    [10, 30, 60].forEach((v) => { const o = document.createElement('option'); o.value = String(v); o.textContent = v + ' s'; si.appendChild(o); });
    si.value = String(P.ival);
    const bi = document.createElement('button'); bi.className = 'secondary'; bi.id = 'wx-send'; bi.textContent = TR('an wetter/intervall senden');
    bi.title = TR('Die App veröffentlicht den Wert mit QoS 2 und Retain unter wetter/intervall.');
    bi.onclick = () => { P.ival = Number(si.value); saveState({ wx: Object.assign({}, P) }); post('sceneParam', { name: 'ival', value: P.ival }); };
    li.appendChild(si); xb2.appendChild(li); xb2.appendChild(bi);
    ui.appendChild(xb2);

    const fmt = (x, d) => Number(x).toFixed(d).replace('.', DEC);
    function update(out, s) {
      const sc = s && s.scene && s.scene.id === 'weather' ? s.scene : null;
      const v = sc || { t: 0, temp: P.temp, light: P.light, wind: P.wind, rain: P.rain, rainTips: 0, power: P.power, wifi: false, connected: false, at: [], display: null, app: null, broker: null };
      P.power = v.power;
      bp.textContent = v.power ? TR('WLAN-Modul stromlos machen') : TR('WLAN-Modul wieder einschalten');
      // Sensoren und Außenszene
      const L = v.light / 100;
      const mix = (c0, c1, k) => '#' + [0, 2, 4].map((i) => Math.round(parseInt(c0.substr(i + 1, 2), 16) * (1 - k) + parseInt(c1.substr(i + 1, 2), 16) * k).toString(16).padStart(2, '0')).join('');
      const wet = v.rain > 10 ? 0.6 : v.rain > 0 ? 0.35 : 0;
      sky.setAttribute('fill', mix(mix('#0f1a2e', '#4f86c6', L), '#6f7987', wet));
      sunG.setAttribute('opacity', (Math.max(0, L - 0.15) * (1 - wet)).toFixed(2));
      sunGlow.setAttribute('r', (16 + 10 * L).toFixed(1));
      clouds.forEach((c, i) => { c.setAttribute('fill', v.rain > 10 ? '#3a414d' : v.rain > 0 ? '#7d8694' : '#eef3f9'); c.setAttribute('opacity', v.rain ? 0.95 : i === 0 ? 0.75 : 0); c.setAttribute('transform', 'translate(' + ((v.t * v.wind * 0.4 + i * 60) % 60 - 30).toFixed(1) + ',0)'); });
      const n = v.rain > 10 ? 26 : v.rain > 0 ? 11 : 0, sl = Math.min(14, v.wind * 0.18);
      drops.forEach((d, i) => {
        if (i >= n) { d.setAttribute('d', ''); return; }
        const x = SX0 + 6 + ((i * 53) % (SX1 - SX0 - 12)), y = SY0 + 40 + ((i * 97 + v.t * 380) % (GY - SY0 - 50));
        d.setAttribute('d', 'M' + x.toFixed(1) + ' ' + y.toFixed(1) + ' l' + (-sl * 0.6).toFixed(1) + ' 9');
      });
      const bend = Math.min(9, v.wind * 0.12);
      blades.forEach((b2, i) => { const sw = bend * (0.7 + 0.3 * Math.sin(v.t * 6 + i)); b2.p.setAttribute('d', 'M' + b2.x + ' ' + GY + ' q' + (sw * 0.3).toFixed(1) + ' ' + (-b2.h * 0.6).toFixed(1) + ' ' + sw.toFixed(1) + ' ' + (-b2.h).toFixed(1)); });
      streaks.forEach((p, i) => {
        const y = 210 + i * 70, x = SX0 + 8 + ((v.t * v.wind * 3 + i * 40) % 120);
        p.setAttribute('d', 'M' + x.toFixed(1) + ' ' + y + ' q12 -5 26 0 t26 0');
        p.setAttribute('opacity', v.wind > 20 ? Math.min(0.7, (v.wind - 20) / 50).toFixed(2) : 0);
      });
      const rot = v.t * v.wind / W.kmhPerHz * 2 * Math.PI;
      for (let k = 0; k < 3; k++) {
        const a = rot + k * 2.094, x = AX + Math.cos(a) * 24, y = HY + Math.sin(a) * 7;
        star.children[2 * k].setAttribute('d', 'M' + AX + ' ' + HY + ' L' + x.toFixed(1) + ' ' + y.toFixed(1));
        const o = Math.sin(a) > 0 ? 1 : -1;
        star.children[2 * k + 1].setAttribute('d', 'M' + (x - 7).toFixed(1) + ' ' + y.toFixed(1) + ' a7 6 0 0 ' + (o > 0 ? 0 : 1) + ' 14 0 Z');
      }
      windTxt.textContent = TR('{0} km/h ≙ {1} Imp./s', v.wind, fmt(v.wind / W.kmhPerHz, 1));
      rainTxt.textContent = TR('{0} Imp. ≙ {1} mm', v.rainTips, fmt(v.rainTips * W.mmPerTip, 1));
      const cx = (RX0 + RX1) / 2;
      tip.setAttribute('d', v.rainTips % 2 ? 'M' + (cx - 12) + ' ' + (RY + 10) + ' L' + (cx + 12) + ' ' + (RY + 2) : 'M' + (cx - 12) + ' ' + (RY + 2) + ' L' + (cx + 12) + ' ' + (RY + 10));
      tempTxt.textContent = fmt(v.temp, 1) + ' °C';
      tempV.textContent = fmt(v.temp, 1) + ' °C ≙ ' + fmt(0.5 + 0.01 * v.temp, 2) + ' V';
      lightV.textContent = v.light + ' % ≙ ' + fmt(3.3 * v.light / 100, 2) + ' V';
      sun.setAttribute('fill', mix('#5b6b82', '#fff6c8', L));
      // Modul
      modBody.setAttribute('fill', v.power ? '#17191d' : '#2a2f38');
      modLed.setAttribute('fill', !v.power ? '#3a4a5e' : v.connected ? C_GRN : v.wifi ? C_HOT : C_RED);
      waves.setAttribute('opacity', v.power && v.wifi ? 1 : 0.15);
      modState.textContent = !v.power ? TR('Modul stromlos') : v.connected ? TR('mit Broker verbunden') : v.wifi ? TR('WLAN verbunden') : TR('nicht verbunden');
      modState.setAttribute('fill', !v.power ? C_RED : v.connected ? C_GRN : C_HOT);
      modSub.textContent = !v.power ? TR('sendet nichts mehr – auch kein PINGREQ') : v.waiting ? TR('wartet auf CR LF: „{0}“', v.waiting.slice(-22)) : v.framing ? TR('{0} Rahmenfehler – Baudrate 115200?', v.framing) : TR('LED: grün = MQTT, gelb = nur WLAN');
      modSub.setAttribute('fill', v.power && (v.waiting || v.framing) ? C_RED : C_DIM);
      const at = v.at || [];
      atL.forEach((t, i) => {
        const a = at[at.length - 4 + i];
        t.textContent = a ? (a.dir === 'tx' ? '→ ' : '← ') + (a.text.length > 30 ? a.text.slice(0, 29) + '…' : a.text) : '';
        t.setAttribute('fill', a && a.dir === 'tx' ? C_BLUE : C_ORA);
      });
      // Broker
      const b = v.broker || { online: 0, clients: 3, subs: 0, retained: 0 };
      bClients.textContent = TR('{0} von {1} Clients online', b.online, b.clients);
      bSubs.textContent = TR('{0} Abonnements', b.subs);
      bRet.textContent = TR('{0} gespeicherte Retain-Nachrichten', b.retained);
      bLeds.forEach((l, i) => l.setAttribute('fill', i < b.online ? C_GRN : '#3a4a5e'));
      lnkS.textContent = v.lastPkt || '';
      // Anzeige
      const d = v.display || { online: null, vals: {} };
      dStat.textContent = d.online === false ? TR('● Wetterstation offline') : d.online ? TR('● Wetterstation online') : TR('○ noch keine Daten');
      dStat.setAttribute('fill', d.online === false ? C_RED : d.online ? C_GRN : C_DIM);
      const dv = d.vals || {};
      dV[0].textContent = TR('Temperatur {0}', dv.temperatur != null ? dv.temperatur.replace('.', DEC) + ' °C' : '–');
      dV[1].textContent = TR('Wind       {0}', dv.wind != null ? dv.wind.replace('.', DEC) + ' km/h' : '–');
      dV[2].textContent = TR('Regen      {0}', dv.regen != null ? dv.regen.replace('.', DEC) + ' mm' : '–');
      dV[3].textContent = TR('Helligkeit {0}', dv.helligkeit != null ? dv.helligkeit + ' %' : '–');
      dV.forEach((t) => t.setAttribute('fill', d.online === false ? C_DIM : C_SIG));
      // App
      const a = v.app || { vals: {} };
      const av = a.vals || {};
      aStat.textContent = a.online === false ? TR('Station offline') : a.online ? TR('Station online') : '';
      aStat.setAttribute('fill', a.online === false ? '#c0392b' : '#2e8b57');
      aV[0].textContent = TR('Temp.  {0}', av.temperatur != null ? av.temperatur.replace('.', DEC) + ' °C' : '–');
      aV[1].textContent = TR('Wind   {0}', av.wind != null ? av.wind.replace('.', DEC) + ' km/h' : '–');
      aV[2].textContent = TR('Regen  {0}', av.regen != null ? av.regen.replace('.', DEC) + ' mm' : '–');
      aV[3].textContent = TR('Licht  {0}', av.helligkeit != null ? av.helligkeit + ' %' : '–');
      aWarn.textContent = a.warnung ? '⚠ ' + a.warnung : '';
      aIv.textContent = TR('Intervall {0} s', a.intervall || P.ival);
      status.textContent = !v.power ? TR('WLAN-Modul stromlos · Broker wartet, bis der Keepalive abläuft') : v.connected ? TR('Wetterstation mit dem Broker verbunden{0}', v.interval ? TR(' · Messintervall laut App {0} s', v.interval) : '') : v.wifi ? TR('WLAN verbunden · noch nicht mit dem Broker') : TR('WLAN-Modul wartet auf AT-Befehle');
      status.setAttribute('fill', !v.power ? C_RED : v.connected ? C_HOT : C_DIM);
    }
    return { update: update, init() {
      post('scene', { id: 'weather' });
      ['temp', 'light', 'wind', 'rain'].forEach((k) => post('sceneParam', { name: k, value: P[k] }));
    } };
  }
`;
