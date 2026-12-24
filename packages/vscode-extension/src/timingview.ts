/**
 * Timing-Diagramm für die Hardware-Seite der Webview (dritter Eintrag im Umschalter
 * „Bauteile / Mikrocontroller / Timing-Diagramm“): Pegelverlauf der im Code verwendeten Pins als
 * digitale Verläufe auf einer gemeinsamen Zeitachse.
 *
 * Datenquelle: `SimSnapshot.timing` (inkrementelle Pegelwechsel aus dem GPIO-Protokoll des Kerns).
 * Dieses Modul liefert nur Textbausteine (CSS, HTML, JavaScript) für `webview.ts`. Das Skript darf
 * weder Backticks noch Dollar-Klammer-Ausdrücke enthalten, weil es in einen Template-String
 * eingesetzt wird. Es liest nur und meldet dem Simulator „Ansicht offen/zu“.
 */

export const TIMING_CSS = String.raw`
  .tcard { max-width: 1020px; }
  .tbar { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; margin: 0 0 8px; }
  .tbar label { opacity: .85; display: inline-flex; align-items: center; gap: 6px; }
  .tbar input[type=range] { width: 220px; vertical-align: middle; }
  .tbar label[for=t-pos] { flex: 1 1 134px; min-width: 134px; max-width: 300px; }
  .tbar label[for=t-pos] input[type=range] { flex: 1 1 auto; width: auto; min-width: 50px; }
  .tbar input[type=range]:disabled { opacity: .35; }
  .tinfo { font-family: var(--vscode-editor-font-family, monospace); font-size: .92em; opacity: .9; min-height: 1.3em; margin-bottom: 6px; }
  .twrap { overflow-x: auto; border: 1px solid var(--vscode-panel-border, #444); border-radius: 6px; background: var(--vscode-editor-background); }
  svg.timing { display: block; width: 100%; min-width: 640px; height: auto; }
  svg.timing text { font-family: var(--vscode-font-family), system-ui, sans-serif; font-size: 12.5px; fill: var(--vscode-foreground); }
  svg.timing text.tl { font-weight: 600; }
  svg.timing text.tm { font-size: 11px; opacity: .78; }
  svg.timing text.tx { font-size: 11px; opacity: .75; }
  svg.timing text.t01 { font-size: 10px; opacity: .74; }
  svg.timing .tg { stroke: var(--vscode-foreground); stroke-opacity: .13; stroke-width: 1; }
  svg.timing .tu { fill: none; stroke: var(--vscode-foreground); stroke-opacity: .35; stroke-width: 4.6; stroke-linejoin: miter; stroke-linecap: butt; }
  svg.timing .tw { fill: none; stroke-width: 2.4; stroke-linejoin: miter; stroke-linecap: butt; }
  svg.timing .tnow { stroke: var(--vscode-focusBorder, #4aa3ff); stroke-width: 1.4; stroke-dasharray: 5 4; }
  svg.timing .tcur { stroke: var(--vscode-foreground); stroke-opacity: .7; stroke-width: 1; }
  svg.timing .tcurt { fill: var(--vscode-foreground); font-size: 11px; opacity: .85; font-variant-numeric: tabular-nums; pointer-events: none; }
  svg.timing .tax { stroke: var(--vscode-foreground); stroke-opacity: .5; stroke-width: 1; }
  svg.timing .tdb { fill: var(--vscode-foreground); fill-opacity: .05; stroke: var(--vscode-foreground); stroke-opacity: .45; stroke-width: 1; }
  svg.timing .tdk { fill: var(--vscode-focusBorder, #4aa3ff); fill-opacity: .14; }
  svg.timing .tds { stroke: var(--vscode-foreground); stroke-opacity: .25; stroke-width: 1; }
  svg.timing text.tdv { font-size: 11.5px; font-weight: 600; font-family: var(--vscode-editor-font-family, monospace); }
  svg.timing text.tdt { font-size: 9px; opacity: .78; }
  svg.timing text.tdbad { fill: var(--t-rot); }
  svg.timing .tdack { fill: #3fb950; fill-opacity: .22; }
  svg.timing .tdnak { fill: #e05050; fill-opacity: .30; }
  svg.timing .tdse { stroke: var(--vscode-focusBorder, #4aa3ff); stroke-width: 2; }
  svg.timing text.tdse { fill: var(--vscode-focusBorder, #4aa3ff); stroke: none; font-size: 10px; font-weight: 700; }
  .tedge { display: inline-flex; gap: 3px; }
  .tedge .tstep { padding: 4px 9px; }
  svg.timing { cursor: pointer; }
  svg.timing .tact { fill: var(--vscode-focusBorder, #4aa3ff); fill-opacity: .13; }
  svg.timing .tactbar { fill: var(--vscode-focusBorder, #4aa3ff); }
  svg.timing text.tl.tlact { fill: var(--vscode-focusBorder, #4aa3ff); }
  svg.timing .tzm { stroke: #f0a020; stroke-width: 2; }
  svg.timing .tzmf { fill: #f0a020; }
  svg.timing .tzmbg { fill: var(--vscode-editor-background, #1e1e1e); fill-opacity: .85; }
  svg.timing text.tzmt { fill: #f0a020; font-size: 11px; font-weight: 700; }
  svg.timing .tmk { stroke: var(--vscode-focusBorder, #4aa3ff); stroke-width: 2; }
  svg.timing text.tmkt { fill: var(--vscode-focusBorder, #4aa3ff); font-size: 11px; font-weight: 700; }
  /* heller bzw. dunkler Saum: Zeitangaben bleiben auch auf einem dichten Signal (UART, I2C) lesbar */
  svg.timing text.tmkt, svg.timing text.tcurt { paint-order: stroke; stroke: var(--vscode-editor-background, #1e1e1e); stroke-width: 5px; stroke-linejoin: round; }
  .tnote { opacity: .7; font-size: .92em; margin: 6px 0 0; }
  .thint { opacity: .7; font-size: .92em; margin: 8px 0 0; max-width: 820px; }
  .tinforow { display: flex; align-items: center; gap: 6px; margin-bottom: 6px; } .tinforow[hidden] { display: none; }
  .tinforow .tinfo { margin-bottom: 0; }
  .ibox.tbox { margin: 8px 0 0; max-width: 820px; }
`;

export const TIMING_HTML = String.raw`
<div class="tcard">
  <div class="tbar">
    <label for="t-win">Zeitfenster
      <select id="t-win">
        <option value="0.00001">10 µs</option>
        <option value="0.00002">20 µs</option>
        <option value="0.00005">50 µs</option>
        <option value="0.0001">100 µs</option>
        <option value="0.0002">200 µs</option>
        <option value="0.0005">500 µs</option>
        <option value="0.001">1 ms</option>
        <option value="0.002">2 ms</option>
        <option value="0.005">5 ms</option>
        <option value="0.01">10 ms</option>
        <option value="0.02">20 ms</option>
        <option value="0.05">50 ms</option>
        <option value="0.1">100 ms</option>
        <option value="0.2">200 ms</option>
        <option value="0.5">500 ms</option>
        <option value="1">1 s</option>
        <option value="2">2 s</option>
        <option value="5">5 s</option>
        <option value="10">10 s</option>
        <option value="20" selected>20 s</option>
        <option value="30">30 s</option>
        <option value="60">60 s</option>
      </select>
    </label>
    <span class="tedge">
      <button id="t-prev" class="secondary tstep" type="button" title="Vorherige Flanke auf der aktiven Zeile (erst eine Zeile im Diagramm anklicken)" aria-label="Vorherige Flanke" disabled>◀</button>
      <button id="t-last" class="secondary" type="button" title="Fenster auf die letzte Gruppe von Pegelwechseln legen, z. B. auf das Prellen eines Tasters (hält die Anzeige an). Ohne aktive Zeile: alle Pins">⇤ Letzte Flanke</button>
      <button id="t-next" class="secondary tstep" type="button" title="Nächste Flanke auf der aktiven Zeile (erst eine Zeile im Diagramm anklicken)" aria-label="Nächste Flanke" disabled>▶</button>
    </span>
    <button id="t-live" class="secondary" title="Anzeige anhalten, um in der Vergangenheit zu blättern (die Simulation läuft weiter)">⏸ Anzeige halten</button>
    <label for="t-dec" title="Unter UART-, SPI- und I2C-Leitungen die übertragenen Bytes anzeigen (Start/Stopp, Datenbits, ACK, Wert)"><input type="checkbox" id="t-dec"> Bytes anzeigen</label>
    <label for="t-pos">Zeitpunkt
      <input type="range" id="t-pos" min="0" max="0" value="0" step="any" disabled aria-label="Zeitfenster verschieben">
    </label>
  </div>
  <div class="tinforow" hidden><div class="tinfo" id="t-info" aria-live="off"></div><button type="button" class="ibtn" data-info="timing" title="Erklärung ein-/ausblenden" aria-expanded="false">i</button></div>
  <div class="twrap"><svg id="timing" class="timing" viewBox="0 0 760 120" role="img" aria-label="Timing-Diagramm der verwendeten Pins"></svg></div>
  <p class="tnote" id="t-note" hidden></p>
  <div class="ibox tbox" data-ibox="timing" hidden><button type="button" class="ix" data-info="timing" title="Ausblenden" aria-label="Erklärung ausblenden">✕</button><p class="thint" data-i>Zeit = Zyklen ÷ Takt (48 MHz). Gezeigt werden alle Pins, die der Code konfiguriert hat. Sehr kurze Nadeln sind echt: <code>digitalWrite()</code> schaltet die Pins nacheinander. Mit der Maus über das Diagramm fahren, um Pegel zu einem Zeitpunkt abzulesen. Pin-Namen anklicken macht die Zeile <b>aktiv</b> (blau, nochmal klicken = aus): „Letzte Flanke“ sowie ◀ und ▶ suchen dann nur auf dieser Zeile, ohne aktive Zeile sucht „Letzte Flanke“ auf allen Pins. Ein Klick ins Diagramm setzt den orangen <b>Cursor</b> und macht die Zeile aktiv: „Letzte Flanke“ springt dann zur letzten Flanke <b>vor</b> dem Cursor, ◀ und ▶ gehen von dort aus. Klick auf den Cursor oder „Live“ löscht ihn. Bussignale mit „Letzte Flanke“ suchen, dann passendes Zeitfenster: SPI (1 MHz) 10–50 µs, I2C 100–500 µs, UART (9600 Baud) 2 ms für ein Byte, 20 ms für ein ganzes Telegramm.</p></div>
</div>
`;

export const TIMING_JS = String.raw`
  // ---------- Timing-Diagramm ----------
  const T = {
    epoch: -1, ev: {}, gap: {}, seen: 0, seq: 0, clockHz: 48000000, used: [], dropped: 0, now: 0,
    sel: false, hwVisible: true, wanted: false, forced: false,
    live: true, win: Number((vscode.getState() || {}).twin) || 20, start: 0,
    dirty: true, hoverX: null, snap: null, total: 0, running: false,
    dec: !!(vscode.getState() || {}).tdec, hidden: [], bus: null,
    // aktive Zeile (seit 0.14.2): Flankensuche nur auf diesem Pin; mark = gewählte Flanke (s), markUp = steigend
    act: String((vscode.getState() || {}).tact || ''), mark: null, markUp: true, rows: [],
    // Cursor (Zeitmarke, seit 0.14.2, nicht gemerkt): „Letzte Flanke“ sucht vor dieser Zeit; markCur = Flanke kam vom Cursor
    cur: null, markCur: false, geo: null,
    // Versuchsaufbau (seit 0.22.0): Spannungsverlauf je Netz [Zyklus, Volt, …], Messspitzen-Zeilen, Bauteile je Pin
    tr: {}, trEpoch: -1, trSig: '', probes: {}, aeLab: {},
    // Namen aus den Pin-Schildern der Zeichnung (markPinTags)
    tags: {},
  };
  const T_PROBE = '#f472b6';
  // Breite und Zeilenhöhe folgen dem Fenster (timingFitBox); 1 Einheit = 1 Bildpunkt, die Schrift bleibt gleich groß
  let T_W = 760, T_LANE = 40;
  const T_LBL = 176, T_R = 34, T_TOP = 8, T_AX = 34, T_DEC = 30;
  const modeShort = (m) => ({ input: TR('Eingang'), output: TR('Ausgang'), af: TR('Alternativfunktion'), analog: TR('Analog') }[m] || m);

  function timingPart(name) {
    const parts = (typeof current !== 'undefined' && current && current.parts) ? current.parts : [];
    for (let i = 0; i < parts.length; i++) {
      const lamps = (parts[i].lamps || [parts[i]]).concat(parts[i].loop ? [parts[i].loop] : []).concat(parts[i].button ? [parts[i].button, parts[i].reset] : []).concat(parts[i].display ? parts[i].display.segments : []);
      for (let k = 0; k < lamps.length; k++) if (lamps[k].signal === name) return lamps[k];
    }
    return null;
  }
  /** Name eines Pins aus der Lernsituation: Pin-Schild der Zeichnung, sonst Segment der 7-Segment-Anzeige aus der Beschreibung. */
  function timingTag(name) {
    if (T.tags[name]) return T.tags[name];
    const io = current && current.info ? current.info.io.find((r) => r.pin === name) : null, m = io && /segment [a-g]\b/i.exec(io.meaning);   // deutsch und englisch
    return m ? m[0].replace(/^s/, 'S') : '';
  }
  function timingColor(name) { if (T.probes[name]) return T_PROBE; const p = timingPart(name); return p ? p.color : '#4aa3ff'; }
  /** Name der Alternativfunktion (z. B. I2C1_SCL), wenn der Pin gerade als AF läuft (seit 0.13.4). */
  function timingAf(name) {
    const pins = T.snap && T.snap.pins ? T.snap.pins : [];
    for (let i = 0; i < pins.length; i++) if (pins[i].name === name) return pins[i].mode === 'af' && pins[i].afName ? String(pins[i].afName).split('/')[0] : '';
    return '';
  }
  function timingLabel(name) {
    if (T.probes[name]) return T.probes[name].label;
    if (T.aeLab[name]) return name + ' · ' + T.aeLab[name];
    const p = timingPart(name); if (p) return name + ' · ' + TR(p.label);
    // Pin-Schild der Zeichnung („Wind“); steckt es schon in der Funktion des Pins („SCL“ in I2C1_SCL), bleibt die Funktion stehen
    const tg = timingTag(name), af = timingAf(name);
    if (tg && !(af && af.slice(-tg.length - 1) === '_' + tg)) return name + ' · ' + tg;
    return af ? name + ' · ' + af : name;
  }
  function timingPinMode(name) {
    const pins = T.snap && T.snap.pins ? T.snap.pins : [];
    for (let i = 0; i < pins.length; i++) if (pins[i].name === name) return pins[i].mode;
    return '';
  }
  const timingMode = (name) => (T.probes[name] ? T.probes[name].mode || TR('Messspitze (0–3,3 V)') : modeShort(timingPinMode(name)));

  /** Neue Pegelwechsel aufnehmen (Doppelte über die Folgenummer verwerfen). */
  function timingUpdate(s) {
    T.snap = s;
    T.running = s.state === 'running';
    // Versuchsaufbau: Spannungsverlauf auch bei geschlossener Ansicht sammeln (der Simulator gibt ihn nur einmal heraus)
    timingAufbau(s.scene && s.scene.id === 'aufbau' ? s.scene : null);
    if (s.scene && s.scene.traceEpoch && s.scene.id !== 'aufbau') {
      timingTrace(s.scene);
      T.probes['@U_a'] = { net: 0, label: TR('U_a · nach RC-Glied'), mode: TR('Spannung (0–3,3 V)'), after: DATA.dac.pin };
    }
    const t = s.timing;
    if (!t) return;
    T.clockHz = t.clockHz || T.clockHz;
    if (t.epoch !== T.epoch) { T.epoch = t.epoch; T.ev = {}; T.seq = 0; T.total = 0; T.gap = {}; T.seen = 0; T.mark = null; T.cur = null; T.dirty = true; }
    const seen = T.seq, lost = t.lost || {};
    for (let i = 0; i < t.events.length; i++) {
      const e = t.events[i];
      if (e[0] <= T.seq) continue;
      T.seq = e[0];
      const a = T.ev[e[2]] || (T.ev[e[2]] = []);
      // Hat das Protokoll des Kerns Wechsel dieses Pins verworfen, bevor sie hier ankamen: Lücke statt eines erfundenen Pegels (seit 0.33.0)
      if (lost[e[2]] > seen) { (T.gap[e[2]] || (T.gap[e[2]] = [])).push([T.seen, e[1]]); lost[e[2]] = 0; }
      a.push(e[1], e[3]);
      T.total++;
      if (a.length > 200000) { a.splice(0, a.length - 160000); T.gap[e[2]] = [[0, a[0]]].concat((T.gap[e[2]] || []).filter((g) => g[0] > a[0])); }
      T.dirty = true;
    }
    T.seen = s.cycles;
    const now = s.cycles / T.clockHz;
    if (now !== T.now) { T.now = now; T.dirty = true; }

    // Eingänge, die im Aufbau nicht vorkommen (z. B. von MODER = 0x1555 mitverstellte Pins), nicht als Zeile zeigen
    // Seit 0.13.11 ausgeblendet: Konsole (USART2 an PA2/PA3, im Simulator ohne Pinsignal) und Alternativfunktions-Pins,
    // auf denen sich nie etwas tut (z. B. unbenutztes SPI1_MISO, USART1_TX ohne Senden).
    const hidden = [];
    const lanes = t.used.filter((n) => {
      if (!timingPart(n) && !T.aeLab[n] && !T.tags[n] && timingPinMode(n) === 'input') return false;
      const af = timingAf(n);
      if (af && !timingPart(n) && (af.indexOf('USART2') === 0 || (T.ev[n] || []).length <= 2)) { hidden.push(n + ' · ' + af); return false; }
      return true;
    });
    Object.keys(T.probes).forEach((k) => { const i = lanes.indexOf(T.probes[k].after); if (i < 0) lanes.push(k); else lanes.splice(i + 1, 0, k); });
    if (lanes.join(',') !== T.used.join(',')) T.dirty = true;
    T.used = lanes; T.hidden = hidden;
    T.dropped = t.dropped;
    T.bus = t.bus || null;
  }

  /** Spannungsverlauf einer Szene (Versuchsaufbau, Gruppe DAC) übernehmen. */
  function timingTrace(sc) {
    if (sc.traceEpoch !== T.trEpoch) { T.trEpoch = sc.traceEpoch; T.tr = {}; T.trSig = ''; }
    // derselbe Abschnitt noch einmal (Umschalten der Sprache zeichnet den letzten Stand neu): nicht doppelt anhängen
    const all = sc.trace || [], sig = all.length ? all.length + ':' + all[0] + ':' + all[all.length - 3] : T.trSig, tr = sig === T.trSig ? [] : all;
    T.trSig = sig;
    for (let i = 0; i + 2 < tr.length; i += 3) {
      const a = T.tr[tr[i + 1]] || (T.tr[tr[i + 1]] = []);
      a.push(tr[i], tr[i + 2]);
      if (a.length > 200000) a.splice(0, a.length - 160000);
      T.dirty = true;
    }
  }
  /** Versuchsaufbau: Spannungsverlauf übernehmen, Messspitzen-Zeilen und Bauteil-Beschriftung der Pins bestimmen. */
  function timingAufbau(sc) {
    T.probes = {}; T.aeLab = {};
    if (!sc) return;
    timingTrace(sc);
    // Netz → Bauteile (ohne Steckbrett/Verteiler) und Controller-Pins
    const parts = {}, pins = {};
    Object.keys(sc.netOf).forEach((node) => {
      const n = sc.netOf[node], c = node.indexOf(':'), id = node.slice(0, c), pin = node.slice(c + 1);
      if (id === 'MCU') { (pins[n] || (pins[n] = [])).push(pin); return; }
      if (/^(BB|V)\d+$/.test(id)) return;
      const L = parts[n] || (parts[n] = []); if (L.indexOf(id) < 0) L.push(id);
    });
    (sc.pins || []).forEach((p) => { const n = sc.netOf['MCU:' + p.pin]; if (n !== undefined && parts[n]) T.aeLab[p.pin] = parts[n].join(', '); });
    const list = typeof AE !== 'undefined' && AE.key && AE.probes ? AE.probes[AE.key] || [] : [];
    list.forEach((pr, k) => {
      const n = sc.netOf[pr.node]; if (n === undefined) return;
      const where = pins[n] ? pins[n].join('/') : pr.node.replace(':', '.');
      T.probes['@' + (k + 1)] = { net: n, label: TR('Spitze {0}', k + 1) + ' · ' + where };
    });
  }
  /** Spannung eines Netzes zum Zyklus c (null = noch nichts / offen). */
  function timingVoltAt(net, c) {
    const a = T.tr[net];
    if (!a || !a.length) return null;
    const k = timingUpper(a, c);
    const v = k === 0 ? null : a[(k - 1) * 2 + 1];
    return v === null || v < -9e5 ? null : v;   // TRACE_OPEN
  }

  /** Spannungsbereich einer Messspitze im Fenster: 0 … 3,3 V oder die nächste runde Grenze */
  function timingRange(net, c0, c1) {
    const a = T.tr[net] || [], S = [5, 10, 20, 50, 100, 200, 500, 1000, 2000];
    let lo = 0, hi = 3.3, v = timingVoltAt(net, c0);
    for (let k = timingUpper(a, c0); ; k++) {
      if (v !== null) { if (v < lo) lo = v; if (v > hi) hi = v; }
      if (k >= a.length / 2 || a[k * 2] > c1) break;
      v = a[k * 2 + 1] < -9e5 ? null : a[k * 2 + 1];
    }
    const up = (x, list) => { for (let i = 0; i < list.length; i++) if (x <= list[i]) return list[i]; return x; };
    return [lo > -0.05 ? 0 : -up(-lo, [1, 2].concat(S)), hi < 3.35 ? 3.3 : up(hi, S)];
  }

  /** Index des ersten Eintrags mit Zyklus > c. */
  function timingUpper(a, c) {
    let lo = 0, hi = a.length / 2;
    while (lo < hi) { const mid = (lo + hi) >>> 1; if (a[mid * 2] <= c) lo = mid + 1; else hi = mid; }
    return lo;
  }
  /** Bekannte Abschnitte eines Pins zwischen c0 und c1 (Zyklen), ohne die Lücken. */
  function timingKnown(name, c0, c1) {
    const out = [];
    let c = c0;
    (T.gap[name] || []).forEach((g) => { if (g[1] <= c || g[0] >= c1) return; if (g[0] > c) out.push([c, g[0]]); c = g[1]; });
    if (c < c1) out.push([c, c1]);
    return out;
  }
  function timingLevelAt(a, c) {
    if (!a || a.length === 0) return 0;
    const k = timingUpper(a, c);
    return k === 0 ? 0 : a[(k - 1) * 2 + 1];
  }
  function timingStep(win) {
    const steps = [0.000001, 0.000002, 0.000005, 0.00001, 0.00002, 0.00005, 0.0001, 0.0002, 0.0005, 0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100];
    for (let i = 0; i < steps.length; i++) if (win / steps[i] <= 10) return steps[i];
    return 100;
  }
  function fmtT(t, step) {
    const dec = step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : step >= 0.001 ? 3 : step >= 0.0001 ? 4 : 6;
    return t.toFixed(dec).replace('.', DEC) + ' s';
  }
  /** Millisekunden relativ zur ersten Rasterlinie (für Fenster unter 100 ms); Raster unter 0,1 ms in µs (seit 0.13.4). */
  function fmtMs(ms, stepMs) {
    if (stepMs < 0.1) { const us = Math.round(ms * 1000); return (us === 0 ? '0' : (us > 0 ? '+' : '') + us) + ' µs'; }
    const dec = stepMs >= 1 ? 0 : stepMs >= 0.1 ? 1 : 2;
    return (ms === 0 ? '0' : (ms > 0 ? '+' : '') + ms.toFixed(dec).replace('.', DEC)) + ' ms';
  }
  function timingWindow() {
    let t0, t1;
    if (T.live) { t1 = Math.max(T.now, T.win); t0 = t1 - T.win; }
    else { t0 = Math.max(0, Math.min(T.start, Math.max(0, T.now - T.win))); t1 = t0 + T.win; }
    return { t0: t0, t1: t1 };
  }

  /** Art der Busleitung für die Byte-Anzeige (seit 0.13.11): 'uart', 'spi' (MOSI/MISO) oder ''. */
  function timingBusKind(name) {
    const af = timingAf(name);
    if (/^USART1_(TX|RX)$/.test(af)) return T.bus && T.bus.uartBit > 0 ? 'uart' : '';
    if (/^SPI1_(MOSI|MISO)$/.test(af)) return T.bus && T.bus.spiBit > 0 && timingSck() ? 'spi' : '';
    if (af === 'I2C1_SDA') return timingLaneOf('I2C1_SCL') ? 'i2c' : '';
    return '';
  }
  function timingLaneOf(af) { for (let i = 0; i < T.used.length; i++) if (timingAf(T.used[i]) === af) return T.used[i]; return ''; }
  /**
   * I2C aus SCL und SDA (seit 0.13.12): Start = SDA fällt bei SCL = 1, Stopp = SDA steigt bei SCL = 1; SDA wird an jeder
   * steigenden SCL-Flanke gelesen, 8 Bits + ACK-Bit (0 = ACK). Das erste Byte nach (Wiederhol-)Start ist die Adresse mit R/W.
   * Ergebnis: ['S'|'P', Zyklus] bzw. ['B', Flanken[9], Wert, ack, istAdresse].
   */
  function timingI2c(sdaName, c0, c1) {
    const scl = T.ev[timingLaneOf('I2C1_SCL')] || [], sda = T.ev[sdaName] || [];
    const from = Math.max(0, c0 - 0.005 * T.clockHz), out = [];
    let i = timingUpper(scl, from), j = timingUpper(sda, from);
    let lc = timingLevelAt(scl, from), ld = timingLevelAt(sda, from);
    let inF = false, first = false, bits = [], ris = [];
    while (i < scl.length / 2 || j < sda.length / 2) {
      const ci = i < scl.length / 2 ? scl[i * 2] : Infinity, cj = j < sda.length / 2 ? sda[j * 2] : Infinity;
      const c = Math.min(ci, cj);
      if (c > c1) break;
      if (ci <= cj) {
        const nl = scl[i * 2 + 1]; i++;
        if (nl === 1 && lc === 0 && inF) {
          bits.push(ld); ris.push(c);
          if (bits.length === 9) {
            let v = 0; for (let k = 0; k < 8; k++) v = (v << 1) | bits[k];
            if (ris[8] >= c0) out.push(['B', ris, v, bits[8] === 0, first]);
            first = false; bits = []; ris = [];
          }
        }
        lc = nl;
      } else {
        const nl = sda[j * 2 + 1]; j++;
        if (lc === 1 && nl !== ld) {
          if (nl === 0) { inF = true; first = true; bits = []; ris = []; if (c >= c0) out.push(['S', c]); }
          else { inF = false; bits = []; ris = []; if (c >= c0) out.push(['P', c]); }
        }
        ld = nl;
      }
    }
    return out;
  }
  /** Zeile unter SDA: Start/Stopp-Marken, je Byte Rahmen mit Bitfeldern (A6…A0 R/W bzw. D7…D0, ACK grün/NACK rot) und Wert. */
  function timingI2cRow(svg, name, top, X, t0, t1, clk) {
    const items = timingI2c(name, t0 * clk, Math.min(t1, T.now) * clk);
    const xl = X(t0), xr = X(t1), y = top + 3, h = T_DEC - 6;
    items.forEach((f) => {
      if (f[0] !== 'B') {
        const x = X(f[1] / clk); if (x < xl || x > xr) return;
        el('line', { class: 'tdse', x1: x, x2: x, y1: y, y2: y + h }, svg);
        const t = el('text', { class: 'tdse', x: x + (f[0] === 'S' ? -3 : 3), y: y + h - 3, 'text-anchor': f[0] === 'S' ? 'end' : 'start' }, svg);
        t.textContent = f[0];
        return;
      }
      const r = f[1], per = (r[8] - r[0]) / 8;
      const cs = r[0] - per / 2, ce = r[8] + per / 2;
      const xa = Math.max(xl, X(cs / clk)), xb = Math.min(xr, X(ce / clk));
      if (xb - xa < 2) return;
      el('rect', { class: 'tdb', x: xa, y: y, width: xb - xa, height: h, rx: 3 }, svg);
      const bw = X(per / clk) - X(0);
      const a0 = X((r[8] - per / 2) / clk), a1 = X(ce / clk);
      if (a1 > xl && a0 < xr) el('rect', { class: f[3] ? 'tdack' : 'tdnak', x: Math.max(xl, a0), y: y, width: Math.min(xr, a1) - Math.max(xl, a0), height: h }, svg);
      if (bw >= 14) {
        for (let k = 0; k < 9; k++) {
          const x0 = X((r[k] - per / 2) / clk), x1 = X((r[k] + per / 2) / clk), xm = (x0 + x1) / 2;
          if (xm < xl + 6 || xm > xr - 6) continue;
          if (k > 0) el('line', { class: 'tds', x1: x0, x2: x0, y1: y, y2: y + 9 }, svg);
          const lab = k === 8 ? (f[3] ? 'ACK' : 'NACK') : f[4] ? (k === 7 ? 'R/W' : 'A' + (6 - k)) : 'D' + (7 - k);
          const tt = el('text', { class: 'tdt', x: xm, y: y + 8, 'text-anchor': 'middle' }, svg); tt.textContent = lab;
        }
      }
      const w = xb - xa;
      if (w >= 20) {
        const v = f[2], hx = (n) => (n < 16 ? '0' : '') + n.toString(16).toUpperCase();
        const nak = f[3] ? '' : ' NACK';
        const txt = timingFit(w, f[4]
          ? [(v & 1 ? TR('Adr. 0x{0} lesen', hx(v >> 1)) : TR('Adr. 0x{0} schreiben', hx(v >> 1))) + (f[3] ? '' : ' · NACK'), '0x' + hx(v >> 1) + (v & 1 ? ' R' : ' W') + nak, hx(v >> 1) + (v & 1 ? 'R' : 'W')]
          : ['0x' + hx(v) + nak, '0x' + hx(v), hx(v)]);
        if (!txt) return;
        const tv = el('text', { class: 'tdv' + (f[3] ? '' : ' tdbad'), x: (xa + xb) / 2, y: y + h - 3, 'text-anchor': 'middle' }, svg);
        tv.textContent = txt;
      }
    });
  }
  function timingSck() { for (let i = 0; i < T.used.length; i++) if (timingAf(T.used[i]) === 'SPI1_SCK') return T.used[i]; return ''; }
  /** UART-Rahmen (8N1, LSB zuerst) aus den Pegelwechseln: [Start, Bitdauer, Wert, Stoppbit ok] in Zyklen. */
  function timingUart(a, c0, c1) {
    const out = [], bit = T.bus.uartBit;
    let k = timingUpper(a, Math.max(0, c0 - 40 * 10 * bit));
    while (k < a.length / 2) {
      const c = a[k * 2];
      if (c > c1) break;
      if (a[k * 2 + 1] === 0 && (k === 0 || a[k * 2 - 1] === 1)) {
        let v = 0;
        for (let i = 0; i < 8; i++) if (timingLevelAt(a, c + (1.5 + i) * bit)) v |= 1 << i;
        const ok = timingLevelAt(a, c + 9.5 * bit) === 1;
        if (c + 10 * bit >= c0) out.push([c, bit, v, ok]);
        k = timingUpper(a, c + 9.5 * bit);
      } else k++;
    }
    return out;
  }
  /** SPI-Bytes: Datenleitung an der Abtastflanke von SCK lesen (CPOL/CPHA, MSB/LSB zuerst), Bytes zu je 8 Flanken. */
  function timingSpi(a, c0, c1) {
    const out = [], b = T.bus, bit = b.spiBit, sck = T.ev[timingSck()] || [];
    const rise = b.cpol === b.cpha;          // Modus 0/3: steigende, Modus 1/2: fallende Flanke tastet ab
    const edges = [];
    for (let k = timingUpper(sck, Math.max(0, c0 - 64 * bit)); k < sck.length / 2; k++) {
      const c = sck[k * 2];
      if (c > c1 + 16 * bit) break;
      if ((sck[k * 2 + 1] === 1) === rise) edges.push(c);
    }
    let i = 0;
    while (i < edges.length) {
      let j = i;
      while (j + 1 < edges.length && j - i < 7 && edges[j + 1] - edges[j] < 3 * bit) j++;
      if (j - i === 7) {
        let v = 0;
        for (let n = 0; n < 8; n++) { const l = timingLevelAt(a, edges[i + n]); if (l) v |= b.lsbFirst ? 1 << n : 0x80 >> n; }
        const s = edges[i] - bit / 2, e = edges[j] + bit / 2;
        if (e >= c0 && s <= c1) out.push([s, bit, v, true, edges.slice(i, j + 1)]);
        i = j + 1;
      } else i = j + 1;
    }
    return out;
  }
  const CTRL = { 0: 'NUL', 2: 'STX', 3: 'ETX', 9: 'TAB', 10: 'LF', 13: 'CR', 27: 'ESC' };
  /** Längsten Text wählen, der in den Rahmen passt (≈ 7 px je Zeichen, Schrift 11,5 px nichtproportional). */
  function timingFit(w, texts) { for (let i = 0; i < texts.length; i++) if (texts[i].length * 7 + 6 <= w) return texts[i]; return ''; }
  /** full: „0x41 'A'“; sonst kurz: Steuerzeichen-Name, Zeichen oder zwei Hex-Ziffern (für schmale Rahmen). */
  function byteText(v, full) {
    const h = '0x' + (v < 16 ? '0' : '') + v.toString(16).toUpperCase();
    if (!full) return CTRL[v] ? CTRL[v] : v >= 33 && v < 127 ? "'" + String.fromCharCode(v) + "'" : h.slice(2);
    if (CTRL[v]) return h + ' ' + CTRL[v];
    return v >= 32 && v < 127 ? h + " '" + String.fromCharCode(v) + "'" : h;
  }
  /** Zeile unter einer Busleitung: Rahmen je Byte, bei genug Platz Bitfelder (S, D0…D7, P bzw. Bitnummern) und der Wert. */
  function timingDecodeRow(svg, name, kind, top, X, t0, t1, clk) {
    const a = T.ev[name] || [], c0 = t0 * clk, c1 = Math.min(t1, T.now) * clk;
    const frames = kind === 'uart' ? timingUart(a, c0, c1) : timingSpi(a, c0, c1);
    const xl = X(t0), xr = X(t1), y = top + 3, h = T_DEC - 6;
    frames.forEach((f) => {
      const n = kind === 'uart' ? 10 : 8, cs = f[0], bit = f[1];
      const xa = Math.max(xl, X(cs / clk)), xb = Math.min(xr, X((cs + n * bit) / clk));
      if (xb - xa < 2) return;
      el('rect', { class: 'tdb', x: xa, y: y, width: xb - xa, height: h, rx: 3 }, svg);
      const bw = (X((cs + bit) / clk) - X(cs / clk));
      if (bw >= 14) {
        for (let i = 0; i < n; i++) {
          const x0 = X((cs + i * bit) / clk), x1 = X((cs + (i + 1) * bit) / clk);
          if (x1 < xl || x0 > xr || (x0 + x1) / 2 < xl + 6 || (x0 + x1) / 2 > xr - 6) continue;
          if (kind === 'uart' && (i === 0 || i === 9)) el('rect', { class: 'tdk', x: Math.max(xl, x0), y: y, width: Math.min(xr, x1) - Math.max(xl, x0), height: h }, svg);
          if (i > 0) el('line', { class: 'tds', x1: x0, x2: x0, y1: y, y2: y + 9 }, svg);
          const lab = kind === 'uart' ? (i === 0 ? 'S' : i === 9 ? 'P' : 'D' + (i - 1)) : 'D' + (T.bus.lsbFirst ? i : 7 - i);
          const tt = el('text', { class: 'tdt', x: (x0 + x1) / 2, y: y + 8, 'text-anchor': 'middle' }, svg); tt.textContent = lab;
        }
      }
      const w = xb - xa;
      const txt = timingFit(w, [f[3] ? byteText(f[2], true) : TR('{0} (Stoppbit fehlt)', byteText(f[2], true)), byteText(f[2], true), byteText(f[2], false)]);
      if (txt) {
        const tv = el('text', { class: 'tdv' + (f[3] ? '' : ' tdbad'), x: (xa + xb) / 2, y: y + h - 3, 'text-anchor': 'middle' }, svg);
        tv.textContent = txt;
      }
    });
  }

  /** Diagramm so breit wie sein Rahmen und möglichst ganz sichtbar: Zeilen 30 bis 72 Bildpunkte hoch. */
  function timingFitBox(rows) {
    const box = $('timing').parentNode, w = box.clientWidth;
    if (!w) return;
    T_W = Math.max(420, w);
    const top = box.getBoundingClientRect().top + window.scrollY, con = $('con-wrap'), free = window.innerHeight - top - 84 - (con.classList.contains('closed') ? 0 : con.offsetHeight) - T_TOP - T_AX;
    T_LANE = Math.max(30, Math.min(72, Math.floor(free / Math.max(1, rows))));
  }
  function timingDraw() {
    T.dirty = false;
    const svg = $('timing');
    const lanes = T.used;
    timingFitBox(lanes.length + (T.dec ? lanes.filter((nm) => timingBusKind(nm)).length * 0.75 : 0));
    $('t-dec').parentNode.hidden = !lanes.some((nm) => timingBusKind(nm));   // nur, wenn es etwas zu übersetzen gibt
    $('t-pos').parentNode.hidden = T.live;                                  // blättern nur, wenn die Anzeige steht
    const kinds = lanes.map((nm) => (T.dec ? timingBusKind(nm) : ''));
    const tops = []; let yy = T_TOP;
    lanes.forEach((nm, i) => { tops.push(yy); yy += T_LANE + (kinds[i] ? T_DEC : 0); });
    T.rows = lanes.map((nm, i) => ({ n: nm, y0: tops[i], y1: tops[i] + T_LANE + (kinds[i] ? T_DEC : 0) }));
    const act = lanes.indexOf(T.act) >= 0 ? T.act : '';
    timingEdgeUi(act);
    if (lanes.length === 0) yy += T_LANE;
    svg.setAttribute('viewBox', '0 0 ' + T_W + ' ' + (yy + T_AX));
    svg.textContent = '';
    const w = timingWindow(), t0 = w.t0, t1 = w.t1, win = T.win;
    const pw = T_W - T_LBL - T_R;
    T.geo = { t0: t0, win: win, pw: pw };
    const X = (t) => T_LBL + ((t - t0) / win) * pw;
    const step = timingStep(win), clk = T.clockHz, bottom = yy;

    const fine = step < 0.01;       // feine Fenster: Achse in ms ab der ersten Rasterlinie
    const k0 = Math.ceil(t0 / step - 1e-9), base = k0 * step;
    const label = (k) => (fine ? fmtMs((k - k0) * step * 1000, step * 1000) : fmtT(k * step, step)), k1 = Math.floor(t1 / step + 1e-9);
    // Schmales Diagramm (geteilte Ansicht): Zahlen nur an jeder zweiten, fünften … Linie, damit sie sich nicht überlappen (seit 0.32.0)
    const need = (label(k1).length * 6.3 + 10) * win / (step * pw), every = [1, 2, 5, 10].find((n) => n >= need) || 10;
    for (let k = k0; k <= k1; k++) {
      const x = X(k * step);
      el('line', { class: 'tg', x1: x, x2: x, y1: T_TOP, y2: bottom }, svg);
      if ((fine ? k - k0 : k) % every) continue;
      const lab = el('text', { class: 'tx', x: x, y: bottom + 16, 'text-anchor': 'middle' }, svg);
      lab.textContent = label(k);
    }
    el('line', { class: 'tax', x1: T_LBL, x2: T_LBL + pw, y1: bottom, y2: bottom }, svg);
    const ax = el('text', { class: 'tx', x: T_LBL + pw, y: bottom + 28, 'text-anchor': 'end' }, svg);
    ax.textContent = fine ? TR('simulierte Zeit · 0 {0} = {1}', step < 0.0001 ? 'µs' : 'ms', fmtT(base, 0.000001)) : TR('simulierte Zeit');

    if (lanes.length === 0) {
      const msg = el('text', { x: 12, y: T_TOP + 24 }, svg);   // links, damit er auch in ein schmales Fenster passt
      msg.textContent = T.snap && T.snap.state === 'empty'
        ? TR('Keine Firmware geladen.')
        : TR('Noch kein Pin konfiguriert – sobald der Code pinMode() aufruft, erscheint der Pin hier.');
      timingInfo(null, w);
      return;
    }

    lanes.forEach((name, i) => {
      const top = tops[i], yHi = top + 8, yLo = top + T_LANE - 10, rowEnd = top + T_LANE + (kinds[i] ? T_DEC : 0);
      if (name === act) {
        el('rect', { class: 'tact', x: 0, y: top, width: T_W, height: rowEnd - top }, svg);
        el('rect', { class: 'tactbar', x: 0, y: top, width: 4, height: rowEnd - top }, svg);
      }
      el('line', { class: 'tg', x1: 0, x2: T_LBL + pw, y1: rowEnd, y2: rowEnd }, svg);
      if (kinds[i]) {
        const lb = el('text', { class: 'tm', x: 8, y: top + T_LANE + 18 }, svg);
        lb.textContent = kinds[i] === 'uart' ? TR('Bytes (8N1, {0} Baud)', Math.round(clk / T.bus.uartBit)) : kinds[i] === 'spi' ? TR('Bytes (SPI, {0} zuerst)', T.bus.lsbFirst ? 'LSB' : 'MSB') : 'Bytes (I2C)';
        if (kinds[i] === 'i2c') timingI2cRow(svg, name, top + T_LANE, X, t0, t1, clk);
        else timingDecodeRow(svg, name, kinds[i], top + T_LANE, X, t0, t1, clk);
      }
      const l1 = el('text', { class: name === act ? 'tl tlact' : 'tl', x: 10, y: top + 18 }, svg); l1.textContent = timingLabel(name);
      // seit 0.20.0 ohne zweite Zeile „Ausgang/Eingang“: steht im Tooltip des Pin-Namens
      const lg = el('g', {}, svg); lg.appendChild(l1);
      const l1t = el('title', {}, lg); l1t.textContent = timingLabel(name) + ' · ' + timingMode(name);
      const pr = T.probes[name];
      const h = el('text', { class: 't01', x: T_LBL - 6, y: yHi + 3, 'text-anchor': 'end' }, svg); const rg = pr ? timingRange(pr.net, t0 * clk, Math.min(t1, T.now) * clk) : null; h.textContent = pr ? String(rg[1]).replace('.', DEC) + ' V' : '1';
      const l = el('text', { class: 't01', x: T_LBL - 6, y: yLo + 3, 'text-anchor': 'end' }, svg); l.textContent = pr ? String(rg[0]).replace('-', '−') + ' V' : '0';
      if (pr) {
        // Messspitze: Kurve 0–3,3 V (seit 0.24.0 weiter, wenn die Spannung im Fenster darüber oder darunter liegt), Wert gilt bis zum nächsten Punkt; offen = Lücke
        el('line', { class: 'tg', x1: T_LBL, x2: T_LBL + pw, y1: yHi, y2: yHi }, svg);
        el('line', { class: 'tg', x1: T_LBL, x2: T_LBL + pw, y1: yLo, y2: yLo }, svg);
        const a = T.tr[pr.net] || [], tEnd = Math.min(t1, T.now);
        if (tEnd <= t0) return;
        const Y = (v) => (yLo - ((Math.min(rg[1], Math.max(rg[0], v)) - rg[0]) / (rg[1] - rg[0])) * (yLo - yHi)).toFixed(1);
        let d = '', v = timingVoltAt(pr.net, t0 * clk), x0 = X(t0);
        if (v !== null) d = 'M' + x0.toFixed(1) + ' ' + Y(v);
        // höchstens Anfang/Min/Max/Ende je Bildpunkt (schnelle PWM hätte sonst zehntausende Punkte)
        const n = a.length / 2;
        for (let k = timingUpper(a, t0 * clk); k < n && a[k * 2] / clk <= tEnd;) {
          const x = X(a[k * 2] / clk), px = Math.floor(x), xs = x.toFixed(1);
          if (v !== null) d += ' L' + xs + ' ' + Y(v);
          let lo = Infinity, hi = -Infinity, first = null;
          for (; k < n && a[k * 2] / clk <= tEnd && Math.floor(X(a[k * 2] / clk)) === px; k++) {
            const nv = a[k * 2 + 1] < -9e5 ? null : a[k * 2 + 1];
            if (nv !== null) { if (first === null) first = nv; lo = Math.min(lo, nv); hi = Math.max(hi, nv); }
            const was = v; v = nv;
            if (was === null && nv !== null && first === nv) d += (d ? ' M' : 'M') + xs + ' ' + Y(nv);
          }
          if (first !== null) { d += ' L' + xs + ' ' + Y(first); if (lo !== hi) d += ' L' + xs + ' ' + Y(lo) + ' L' + xs + ' ' + Y(hi); }
          if (v !== null) d += ' L' + xs + ' ' + Y(v);
        }
        if (v !== null) d += ' L' + X(tEnd).toFixed(1) + ' ' + Y(v);
        if (d) { el('path', { class: 'tu', d: d }, svg); el('path', { class: 'tw', d: d, stroke: T_PROBE }, svg); }
        return;
      }
      el('line', { class: 'tg', x1: T_LBL, x2: T_LBL + pw, y1: yHi, y2: yHi }, svg);
      el('line', { class: 'tg', x1: T_LBL, x2: T_LBL + pw, y1: yLo, y2: yLo }, svg);
      const a = T.ev[name] || [], tEnd = Math.min(t1, T.now);
      if (tEnd <= t0) return;
      let d = '';
      timingKnown(name, t0 * clk, tEnd * clk).forEach((s) => {
        let lvl = timingLevelAt(a, s[0]);
        d += (d ? ' M' : 'M') + X(s[0] / clk).toFixed(1) + ' ' + (lvl ? yHi : yLo);
        for (let k = timingUpper(a, s[0]); k < a.length / 2 && a[k * 2] <= s[1]; k++) {
          const x = X(a[k * 2] / clk).toFixed(1), nl = a[k * 2 + 1];
          d += ' L' + x + ' ' + (lvl ? yHi : yLo) + ' L' + x + ' ' + (nl ? yHi : yLo);
          lvl = nl;
        }
        d += ' L' + X(s[1] / clk).toFixed(1) + ' ' + (lvl ? yHi : yLo);
      });
      if (!d) return;
      el('path', { class: 'tu', d: d }, svg);
      el('path', { class: 'tw', d: d, stroke: timingColor(name) }, svg);
      if (name === act && T.mark !== null && T.mark >= t0 && T.mark <= tEnd) {
        const xm = X(T.mark);
        el('line', { class: 'tmk', x1: xm, x2: xm, y1: top + 2, y2: top + T_LANE - 4 }, svg);
        // seit 0.20.0 mit der genauen Zeit der Flanke (stand vorher in der grauen Infozeile)
        const right = xm > T_LBL + pw - 110;
        const mt = el('text', { class: 'tmkt', x: right ? xm - 6 : xm + 6, y: (yHi + yLo) / 2 + 4, 'text-anchor': right ? 'end' : 'start' }, svg);   // zwischen den Pegeln, verdeckt keinen
        mt.textContent = (T.markUp ? '↑ ' : '↓ ') + fmtT(T.mark, 0.000001);
      }
    });

    if (T.now >= t0 && T.now <= t1) el('line', { class: 'tnow', x1: X(T.now), x2: X(T.now), y1: T_TOP, y2: bottom }, svg);
    if (T.cur !== null && T.cur >= t0 && T.cur <= t1) {
      const xc = X(T.cur), txt = 'Cursor ' + fmtT(T.cur, win < 0.1 ? 0.000001 : 0.001), tw = txt.length * 6.3 + 6;
      // Beschriftung unter der Zeitachse (Zeile von „simulierte Zeit“), damit sie keine Kurve verdeckt
      const xt = Math.max(T_LBL - 40, Math.min(xc - tw / 2, T_LBL + pw - tw - 90));
      el('line', { class: 'tzm', x1: xc, x2: xc, y1: T_TOP, y2: bottom + 6 }, svg);
      el('path', { class: 'tzmf', d: 'M' + (xc - 6) + ' ' + (T_TOP - 6) + ' L' + (xc + 6) + ' ' + (T_TOP - 6) + ' L' + xc + ' ' + (T_TOP + 3) + ' z' }, svg);
      el('rect', { class: 'tzmbg', x: xt, y: bottom + 18, width: tw, height: 14, rx: 3 }, svg);
      const ct = el('text', { class: 'tzmt', x: xt + 3, y: bottom + 29 }, svg); ct.textContent = txt;
    }
    let cursorT = null;
    if (T.hoverX !== null && T.hoverX >= T_LBL && T.hoverX <= T_LBL + pw) {
      cursorT = t0 + ((T.hoverX - T_LBL) / pw) * win;
      el('line', { class: 'tcur', x1: T.hoverX, x2: T.hoverX, y1: T_TOP, y2: bottom }, svg);
      // seit 0.20.0 statt der grauen Infozeile: Zeit direkt am Mauszeiger
      const ht = el('text', { class: 'tcurt', x: T.hoverX + (T.hoverX > T_LBL + pw - 90 ? -4 : 4), y: T_TOP + 10, 'text-anchor': T.hoverX > T_LBL + pw - 90 ? 'end' : 'start' }, svg);
      ht.textContent = fmtT(cursorT, T.win < 0.1 ? 0.000001 : 0.001);
    }
    timingInfo(cursorT, w);
    // seit 0.20.0 kein Hinweis mehr unter dem Diagramm (USART2/Konsole, ausgeblendete Pins) – steht im Handbuch
  }

  function timingInfo(cursorT, w) {
    const lanes = T.used;
    let s;
    if (cursorT !== null && cursorT <= T.now) {
      s = 't = ' + fmtT(cursorT, T.win < 0.1 ? 0.000001 : 0.001);
      lanes.forEach((name) => {
        const pr = T.probes[name];
        if (pr) { const v = timingVoltAt(pr.net, cursorT * T.clockHz); s += ' · ' + name.slice(1) + ' = ' + (v === null ? TR('offen') : v.toFixed(2).replace('.', DEC) + ' V'); }
        else s += ' · ' + name + ' = ' + (timingKnown(name, cursorT * T.clockHz, cursorT * T.clockHz + 1).length ? timingLevelAt(T.ev[name], cursorT * T.clockHz) : '?');
      });
    } else {
      s = TR('Fenster {0} bis {1}', fmtT(w.t0, T.win < 0.1 ? 0.000001 : 0.01), fmtT(w.t1, T.win < 0.1 ? 0.000001 : 0.01)) + ' · ' + lanes.length + (lanes.length === 1 ? ' Pin' : ' Pins') +
        ' · ' + TR('{0} Pegelwechsel', T.total.toLocaleString(LOC)) + ' · ' + (T.live ? 'live' : TR('angehalten'));
      if (T.dropped > 0) s += ' · ' + TR('ältere Wechsel verworfen (Ringpuffer)');
      if (lanes.indexOf(T.act) >= 0) s += ' · ' + TR('aktiv: {0}', T.act);
      if (T.cur !== null) s += ' · Cursor ' + fmtT(T.cur, T.win < 0.1 ? 0.000001 : 0.001);
      if (lanes.indexOf(T.act) >= 0 && T.mark !== null) s += ' · ' + TR('Flanke {0} bei {1}', T.markUp ? '↑' : '↓', fmtT(T.mark, 0.000001)) + (T.markCur ? ' ' + TR('(vor Cursor)') : '');
      if (lanes.length && lanes.indexOf(T.act) < 0 && T.cur === null) s += ' · ' + TR('Pin-Name anklicken = Zeile aktiv, Klick ins Diagramm = Cursor');
      else if (lanes.length && T.cur === null) s += ' · ' + TR('Klick ins Diagramm = Cursor');
    }
    $('t-info').textContent = s;
    const pos = $('t-pos'), max = Math.max(0, T.now - T.win);
    pos.max = String(max);
    pos.disabled = T.live || max <= 0;
    pos.value = String(T.live ? max : Math.min(T.start, max));
  }

  /** Meldet dem Simulator, ob die Daten gebraucht werden (nur bei geöffneter Ansicht). */
  function timingSync() {
    const shown = T.sel && T.hwVisible;
    const want = shown || T.forced;
    if (want !== T.wanted) { T.wanted = want; post('tview', want); }
    if (shown) { T.dirty = true; timingDraw(); }
  }
  function timingShow(on) { T.sel = on; timingSync(); }
  function timingHw(visible) { T.hwVisible = visible; timingSync(); }

  setInterval(() => { if (T.sel && T.hwVisible && (T.dirty || (T.live && T.running))) timingDraw(); }, 100);

  $('t-dec').checked = T.dec;
  $('t-dec').onchange = (e) => { T.dec = !!e.target.checked; saveState({ tdec: T.dec }); T.dirty = true; if (T.sel && T.hwVisible) timingDraw(); };
  $('t-win').value = String(T.win);
  $('t-win').onchange = (e) => {
    const w = timingWindow();
    T.win = Number(e.target.value) || 20;
    if (!T.live) T.start = w.t0;
    saveState({ twin: T.win });
    T.dirty = true; if (T.sel && T.hwVisible) timingDraw();
  };
  function timingLiveText() { $('t-live').textContent = T.live ? TR('⏸ Anzeige halten') : '▶ Live'; }
  /** Sprache umgeschaltet: Texte, die das Skript selbst setzt; Ausschnitt, Cursor, Flanke und aktive Zeile stehen in T und bleiben. */
  function timingRelang() { timingLiveText(); timingDraw(); }
  $('t-live').onclick = () => {
    if (T.live) { T.start = timingWindow().t0; T.live = false; }
    else { T.live = true; T.cur = null; }
    timingLiveText();
    T.dirty = true; timingDraw();
  };
  /** Fenster so legen, dass die letzte zusammenhängende Gruppe von Pegelwechseln (Lücken < halbe Fensterbreite, höchstens 50 ms) am Anfang liegt. */
  function timingLastAll() {
    const lim = T.cur !== null ? T.cur : Infinity;
    let last = -1;
    T.used.forEach((n) => {
      const a = T.ev[n] || [];
      for (let k = a.length / 2 - 1; k >= 0; k--) { const t = a[k * 2] / T.clockHz; if (t < lim) { last = Math.max(last, t); break; } }
    });
    if (last < 0) return;
    const gap = Math.min(0.05, T.win / 2);
    let first = last;
    for (let again = true; again; ) {
      again = false;
      T.used.forEach((n) => {
        const a = T.ev[n] || [];
        for (let k = a.length / 2 - 1; k >= 0; k--) { const t = a[k * 2] / T.clockHz; if (t < first && first - t < gap && t < lim) { first = t; again = true; } }
      });
    }
    T.mark = null; T.markCur = false;
    timingHold();
    T.start = Math.max(0, first - 0.1 * T.win);
    T.dirty = true; timingDraw();
  }

  /** Flanken eines Pins: [Zeit in s, neuer Pegel], nur echte Pegelwechsel (seit 0.14.2). */
  function timingEdges(name) {
    const a = T.ev[name] || [], out = [];
    let prev = 0;
    for (let k = 0; k < a.length / 2; k++) { const l = a[k * 2 + 1]; if (l !== prev) out.push([a[k * 2] / T.clockHz, l]); prev = l; }
    return out;
  }
  function timingHold() { T.live = false; timingLiveText(); }
  /** Knöpfe passend zur aktiven Zeile beschriften. */
  function timingEdgeUi(act) {
    const lb = act ? TR('⇤ Letzte Flanke {0}', act) : TR('⇤ Letzte Flanke');
    if ($('t-last').textContent !== lb) $('t-last').textContent = lb;
    $('t-prev').disabled = !act; $('t-next').disabled = !act; $('t-prev').hidden = !act; $('t-next').hidden = !act;
  }
  /** Letzte Flanke: mit aktiver Zeile nur dort (Gruppe wie oben, letzte Flanke bleibt im Fenster), sonst alle Pins. */
  $('t-last').onclick = () => {
    if (T.used.indexOf(T.act) < 0) { timingLastAll(); return; }
    const ed = timingEdges(T.act).filter((e) => T.cur === null || e[0] < T.cur);
    if (!ed.length) return;
    const last = ed[ed.length - 1][0], gap = Math.min(0.05, T.win / 2);
    let first = last;
    for (let k = ed.length - 2; k >= 0 && first - ed[k][0] < gap; k--) first = ed[k][0];
    first = Math.max(first, last - 0.8 * T.win);
    T.mark = last; T.markUp = !!ed[ed.length - 1][1]; T.markCur = T.cur !== null;
    timingHold(); T.start = Math.max(0, first - 0.1 * T.win);
    T.dirty = true; timingDraw();
  };
  /** Vorherige/nächste Flanke der aktiven Zeile; ohne gewählte Flanke ab Fenstermitte. Fenster rückt nur nach, wenn die Flanke am Rand liegt. */
  function timingStepEdge(dir) {
    if (T.used.indexOf(T.act) < 0) return;
    const ed = timingEdges(T.act), w = timingWindow();
    const ref = T.mark !== null ? T.mark : T.cur !== null ? T.cur : (w.t0 + w.t1) / 2;
    let k = -1;
    if (dir > 0) { for (let i = 0; i < ed.length; i++) if (ed[i][0] > ref + 1e-12) { k = i; break; } }
    else { for (let i = ed.length - 1; i >= 0; i--) if (ed[i][0] < ref - 1e-12) { k = i; break; } }
    if (k < 0) return;
    T.mark = ed[k][0]; T.markUp = !!ed[k][1]; T.markCur = false;
    timingHold();
    const span = w.t1 - w.t0;
    if (T.mark < w.t0 + 0.05 * span || T.mark > w.t0 + 0.95 * span) T.start = Math.max(0, T.mark - 0.5 * T.win);
    else T.start = w.t0;
    T.dirty = true; timingDraw();
  }
  $('t-prev').onclick = () => timingStepEdge(-1);
  $('t-next').onclick = () => timingStepEdge(1);
  $('t-pos').oninput = (e) => { if (T.live) return; T.start = Number(e.target.value) || 0; T.dirty = true; timingDraw(); };
  { // Zeiger: Bildschirmposition in Diagrammkoordinaten umrechnen
    const svgEl = $('timing');
    svgEl.addEventListener('mousemove', (e) => {
      const r = svgEl.getBoundingClientRect();
      T.hoverX = r.width > 0 ? ((e.clientX - r.left) / r.width) * T_W : null;
      timingDraw();
    });
    svgEl.addEventListener('mouseleave', () => { T.hoverX = null; timingDraw(); });
    // Klick auf eine Zeile: aktiv / wieder aus (seit 0.14.2)
    svgEl.addEventListener('click', (e) => {
      const r = svgEl.getBoundingClientRect(), vb = svgEl.viewBox.baseVal;
      if (!(r.height > 0) || !vb) return;
      const y = ((e.clientY - r.top) / r.height) * vb.height, x = ((e.clientX - r.left) / r.width) * vb.width;
      const row = T.rows.find((o) => y >= o.y0 && y < o.y1);
      const g = T.geo;
      if (x < T_LBL || !g) {
        // Pin-Name: Zeile aktiv / wieder aus
        if (!row) return;
        T.act = T.act === row.n ? '' : row.n; T.mark = null;
        saveState({ tact: T.act });
      } else {
        // Kurvenfläche: Cursor setzen (Klick auf den Cursor löscht ihn), Zeile aktiv machen, Anzeige anhalten
        const t = Math.max(0, Math.min(T.now, g.t0 + ((x - T_LBL) / g.pw) * g.win));
        if (T.cur !== null && Math.abs(((T.cur - g.t0) / g.win) * g.pw + T_LBL - x) < 5) T.cur = null;
        else {
          T.cur = t;
          if (row && row.n !== T.act) { T.act = row.n; saveState({ tact: T.act }); }
        }
        T.mark = null;
        if (T.live) { T.start = g.t0; timingHold(); }
      }
      timingDraw();
    });
  }
`;
