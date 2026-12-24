/**
 * Mikrocontroller-Ansicht (Gehäuse LQFP48) für die Hardware-Seite der Webview:
 * zeichnet den Chip mit allen 48 Pins und färbt die 45 GPIO-Pins nach ihrem Zustand.
 *
 * Dieses Modul liefert nur Textbausteine (CSS, HTML, JavaScript) für `webview.ts` plus die
 * statischen Pindaten aus dem Datenblatt. Die dynamischen Zustände kommen im Simulator-Snapshot
 * (`SimSnapshot.pins`). Das Skript darf weder Backticks noch Dollar-Klammer-Ausdrücke enthalten,
 * weil es in einen Template-String eingesetzt wird.
 */
import { LQFP48_PINS, LQFP48_POWER, pinNote } from '@m0plus/core';
import { TK } from './i18n.ts';

/** Statische Pindaten für die Oberfläche (Pinnummer, Name, I/O-Typ, Funktionen, Hinweis). */
export function chipData() {
  return {
    pins: LQFP48_PINS.map((p) => ({
      pin: p.pin, name: p.name, port: p.port, io: p.io,
      af: p.af, additional: p.additional, note: pinNote(p.name), noteEn: TK(pinNote(p.name) ?? '', 'en'),
    })),
    power: LQFP48_POWER,
  };
}

export const CHIP_CSS = String.raw`
  .chipcard { --cc-ink: #e8edf5; --cc-dim: #8b97ab; --cc-line: #33405a;
    display: grid; grid-template-columns: minmax(300px, 1.5fr) minmax(250px, 1fr); gap: 0; max-width: 1020px; color: var(--cc-ink);
    border-radius: 14px; border: 1px solid var(--cc-line); overflow: hidden;
    background: radial-gradient(120% 90% at 30% 0%, #232c3d, #1b2230); box-shadow: 0 6px 22px rgba(0,0,0,.28); }
  @media (max-width: 760px) { .chipcard { grid-template-columns: 1fr; } .chipcard .pdet { border-left: 0; border-top: 1px solid var(--cc-line); } }
  .chipcard .chipside { padding: 14px 10px 10px; min-width: 0; }
  .chipcard svg.chip { display: block; width: 100%; max-width: 600px; height: auto; margin: 0 auto; }
  .chipcard svg.chip text { font-family: var(--vscode-font-family), system-ui, sans-serif; fill: var(--cc-ink); }
  .chipcard .legend { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px 16px; margin: 6px 6px 4px; font-size: .84em; color: var(--cc-dim); }
  .chipcard .legend span { display: inline-flex; align-items: center; gap: 6px; }
  .chipcard .legend i { width: 14px; height: 9px; border-radius: 3px; border: 1.5px solid; display: inline-block; }
  .legend .lg-out1 { background: #ffb627; border-color: #ffd27a; } .legend .lg-out0 { background: #6b4a12; border-color: #d99a2b; }
  .legend .lg-in { background: #4aa3ff; border-color: #4aa3ff; } .legend .lg-af { background: #a78bfa; border-color: #a78bfa; }
  .legend .lg-an { background: #2a3347; border-color: #46526b; } .legend .lg-use { background: transparent; border-color: #5eead4; border-style: dashed; }
  .chip .body { fill: #121828; stroke: #3b4966; stroke-width: 2; }
  .chip .bodyin { fill: none; stroke: #232d44; stroke-width: 1; }
  .chip .die { font-weight: 700; font-size: 25px; letter-spacing: .5px; }
  .chip .sub { font-size: 13px; fill: var(--cc-dim); }
  .chip .cnt { font-size: 13px; fill: var(--cc-dim); }
  .chip .pin1 { fill: none; stroke: #6c7890; stroke-width: 1.5; }
  .chip .pg { cursor: pointer; outline: none; }
  .chip .hit { fill: transparent; }
  .chip .pad { stroke-width: 1.5; transition: fill .08s linear, stroke .08s linear; }
  .chip .pn { font-size: 9.5px; text-anchor: middle; font-weight: 600; pointer-events: none; fill: #c9d2e3; }
  .chip .lb { font-size: 12.5px; fill: #c9d2e3; pointer-events: none; font-variant-numeric: tabular-nums; }
  .chip .ring { fill: none; stroke: #5eead4; stroke-width: 1.8; stroke-dasharray: 3 2.5; pointer-events: none; opacity: 0; }
  .chip .pg.used .ring { opacity: 1; }
  .chip .pg:hover .pad, .chip .pg:focus-visible .pad { stroke: #fff; }
  .chip .pg.sel .pad { stroke: #fff; stroke-width: 2.6; }
  .chip .pg.sel .lb { font-weight: 700; fill: #fff; }
  .chip .pad.analog { fill: #2a3347; stroke: #46526b; } .chip .pg .lb.analog { fill: #7d8aa3; }
  .chip .pad.adc { fill: #1f4a52; stroke: #5fd4e0; } .chip .pg .lb.adc { fill: #8fe6ef; }
  .chip .pad.swd { fill: #2a3347; stroke: #8b6fd0; stroke-dasharray: 3 2; } .chip .pg .lb.swd { fill: #a99bd6; }
  .chip .pad.in0 { fill: transparent; stroke: #4aa3ff; } .chip .pad.in1 { fill: #4aa3ff; stroke: #4aa3ff; }
  .chip .pad.af0 { fill: transparent; stroke: #a78bfa; } .chip .pad.af1 { fill: #a78bfa; stroke: #a78bfa; }
  .chip .pad.out0 { fill: #6b4a12; stroke: #d99a2b; } .chip .pad.outz { fill: transparent; stroke: #d99a2b; stroke-dasharray: 3 2; }
  .chip .pad.out1 { fill: #ffb627; stroke: #ffd27a; filter: drop-shadow(0 0 5px rgba(255,182,39,.85)); }
  .chip .pad.vdd { fill: #7a2a2d; stroke: #e5484d; } .chip .pad.vss { fill: #2b313d; stroke: #8f9aae; }
  .chip .pad.in1 + .pn, .chip .pad.af1 + .pn, .chip .pad.out1 + .pn { fill: #10151f; }
  .chip .lb.out1 { fill: #ffd27a; font-weight: 700; } .chip .lb.out0, .chip .lb.outz { fill: #e6b45a; }
  .chip .lb.in0, .chip .lb.in1 { fill: #9fcdff; } .chip .lb.af0, .chip .lb.af1 { fill: #cbb8ff; }
  .chip .lb.vdd { fill: #f08a8d; } .chip .lb.vss { fill: #aab3c4; }
  .chip .ck rect { fill: #1b2333; stroke: #3b4966; stroke-width: 1.2; }
  .chip .ck text { font-size: 12px; text-anchor: middle; fill: #7d8aa3; font-weight: 600; }
  .chip .ck.on rect { fill: #1f6f46; stroke: #4cc38a; } .chip .ck.on text { fill: #eafff4; }
  .chipcard .pdet { border-left: 1px solid var(--cc-line); padding: 16px 18px; background: rgba(0,0,0,.14); min-width: 0; }
  .pdet h4 { margin: 0 0 4px; font-size: .78em; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: var(--cc-dim); }
  .pdet .ph { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
  .pdet .pname { font-size: 1.9em; font-weight: 700; line-height: 1.1; }
  .pdet .pnum { color: var(--cc-dim); }
  .pdet .badge { display: inline-block; margin: 8px 0 12px; padding: 3px 12px; border-radius: 999px; font-weight: 600; font-size: .9em; border: 1.5px solid; }
  .pdet .badge.adc { color: #8fe6ef; border-color: #5fd4e0; background: rgba(95,212,224,.12); }
  .pdet .badge.analog, .pdet .badge.swd { color: #aab3c4; border-color: #46526b; background: rgba(128,138,160,.12); }
  .pdet .badge.in0, .pdet .badge.in1 { color: #9fcdff; border-color: #4aa3ff; background: rgba(74,163,255,.14); }
  .pdet .badge.af0, .pdet .badge.af1 { color: #cbb8ff; border-color: #a78bfa; background: rgba(167,139,250,.15); }
  .pdet .badge.out0, .pdet .badge.outz { color: #f0c274; border-color: #d99a2b; background: rgba(217,154,43,.14); }
  .pdet .badge.out1 { color: #3a2600; border-color: #ffb627; background: #ffb627; }
  .pdet dl { display: grid; grid-template-columns: max-content 1fr; gap: 6px 14px; margin: 0; font-size: .93em; }
  .pdet dt { color: var(--cc-dim); } .pdet dd { margin: 0; min-width: 0; overflow-wrap: anywhere; }
  .pdet .note { margin: 12px 0 0; padding: 7px 10px; border-left: 3px solid #a78bfa; background: rgba(167,139,250,.12); border-radius: 3px; font-size: .88em; }
  .pdet .note.sim { border-left-color: #f5a000; background: rgba(245,160,0,.12); }
  .pdet .note.use { border-left-color: #5eead4; background: rgba(94,234,212,.10); }
  .pdet details { margin-top: 12px; font-size: .88em; }
  .pdet summary { cursor: pointer; color: var(--cc-dim); }
  .pdet .afl { display: grid; grid-template-columns: max-content 1fr; gap: 1px 10px; margin: 6px 0 0; font-family: var(--vscode-editor-font-family, monospace); font-size: .95em; }
  .pdet .afl .cur { color: #cbb8ff; font-weight: 700; } .pdet .afl .no { opacity: .35; }
  .pdet .cfg { margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--cc-line); }
  .pdet .tags { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px; }
  .pdet .tag { font: inherit; font-size: .85em; padding: 1px 9px; border-radius: 999px; border: 1.5px solid; color: var(--cc-ink); background: transparent; cursor: pointer; }
  .pdet .tag:hover { background: rgba(255,255,255,.1); }
  .pdet .tag.out1 { border-color: #ffb627; background: rgba(255,182,39,.28); } .pdet .tag.out0, .pdet .tag.outz { border-color: #d99a2b; }
  .pdet .tag.in0, .pdet .tag.in1 { border-color: #4aa3ff; } .pdet .tag.af0, .pdet .tag.af1 { border-color: #a78bfa; }
  .pdet .empty { color: var(--cc-dim); font-size: .9em; margin-top: 6px; }
`;

export const CHIP_HTML = String.raw`
<div class="chipcard">
  <div class="chipside">
    <svg id="chip" class="chip" viewBox="44 44 552 552" role="img" aria-label="STM32C031C6 im Gehäuse LQFP48 mit Pinzuständen"></svg>
    <div class="legend" id="chip-legend">
      <span><i class="lg-out1"></i>Ausgang HIGH</span>
      <span><i class="lg-out0"></i>Ausgang LOW</span>
      <span><i class="lg-in"></i>Eingang</span>
      <span><i class="lg-af"></i>Alternativfunktion</span>
      <span><i class="lg-an"></i>Analog / unbenutzt</span>
      <span id="lg-used"><i class="lg-use"></i>im Aufbau verwendet</span>
    </div>
  </div>
  <div class="pdet" id="pdet"></div>
</div>
`;

export const CHIP_JS = String.raw`
  // ---------- Mikrocontroller-Ansicht (LQFP48) ----------
  const CHIP = DATA.chip;
  const chipMode = (m) => ({ input: TR('Eingang'), output: TR('Ausgang'), af: TR('Alternativfunktion'), analog: TR('Analog (Reset-Zustand)') }[m]);
  const chipPull = (p) => ({ none: TR('keiner|Pull'), up: 'Pull-up', down: 'Pull-down', reserved: TR('reserviert') }[p]);
  const chipIo = (io) => ({
    'FT': TR('FT · 5-V-tolerant'), 'FT_a': TR('FT_a · 5-V-tolerant, mit Analogschalter'),
    'FT_f': TR('FT_f · 5-V-tolerant, Fm+-fähig'), 'RST/FT': TR('Reset-Pin (als GPIO: FT)'),
  }[io] || io);
  const PWR_SHORT = { 5: 'VREF+', 6: 'VDD', 7: 'VSS' };
  const chipUi = { byName: {}, ports: {}, cache: {}, sel: (vscode.getState() || {}).pin || null, used: {}, last: null, detSig: '', cfgSig: '', count: null };

  /** Lage eines Pins am Gehäuse: Pins 1–12 links (oben nach unten), 13–24 unten (links nach rechts),
   *  25–36 rechts (unten nach oben), 37–48 oben (rechts nach links). */
  function chipGeom(n) {
    const P = 26, C0 = 177, i = (n - 1) % 12, side = Math.floor((n - 1) / 12);
    const along = C0 + P * i, back = C0 + P * (11 - i);
    if (side === 0) return { x: 112, y: along - 8, w: 28, h: 16, cx: 126, cy: along, tx: 104, ty: along + 4.5, rot: 0, anchor: 'end' };
    if (side === 1) return { x: along - 8, y: 500, w: 16, h: 28, cx: along, cy: 514, tx: along, ty: 536, rot: 90, anchor: 'start' };
    if (side === 2) return { x: 500, y: back - 8, w: 28, h: 16, cx: 514, cy: back, tx: 536, ty: back + 4.5, rot: 0, anchor: 'start' };
    return { x: back - 8, y: 112, w: 16, h: 28, cx: back, cy: 126, tx: back, ty: 104, rot: -90, anchor: 'start' };
  }

  function buildChip() {
    const svg = $('chip');
    svg.textContent = '';
    el('rect', { class: 'body', x: 140, y: 140, width: 360, height: 360, rx: 16 }, svg);
    el('rect', { class: 'bodyin', x: 152, y: 152, width: 336, height: 336, rx: 10 }, svg);
    el('circle', { class: 'pin1', cx: 172, cy: 172, r: 7 }, svg);
    const t1 = el('text', { class: 'die', x: 320, y: 292, 'text-anchor': 'middle' }, svg); t1.textContent = 'STM32C031C6';
    const t2 = el('text', { class: 'sub', x: 320, y: 316, 'text-anchor': 'middle' }, svg); t2.textContent = 'Cortex-M0+ · LQFP48';
    const cnt = el('text', { class: 'cnt', x: 320, y: 340, 'text-anchor': 'middle' }, svg); chipUi.count = cnt;
    // Port-Takte (RCC_IOPENR)
    const g = el('g', { transform: 'translate(0,372)' }, svg);
    const lab = el('text', { class: 'sub', x: 320, y: -6, 'text-anchor': 'middle', 'font-size': 11.5 }, g); chipUi.clk = lab; lab.textContent = TR('GPIO-Takt der Ports');
    ['A', 'B', 'C', 'D', 'F'].forEach((p, k) => {
      const x = 320 - 5 * 15 + 2.5 + k * 30;
      const c = el('g', { class: 'ck', transform: 'translate(' + x + ',0)' }, g);
      el('rect', { x: 0, y: 4, width: 26, height: 22, rx: 6 }, c);
      const tx = el('text', { x: 13, y: 20 }, c); tx.textContent = p;
      chipUi.ports[p] = c;
    });
    const all = [];
    CHIP.pins.forEach((p) => all.push({ n: p.pin, name: p.name, short: p.name, kind: 'gpio', data: p }));
    Object.keys(CHIP.power).forEach((n) => all.push({ n: Number(n), name: CHIP.power[n], short: PWR_SHORT[n], kind: n === '7' ? 'vss' : 'vdd', data: null }));
    all.forEach((p) => {
      const g2 = geomFor(p);
      const grp = el('g', { class: 'pg', tabindex: p.kind === 'gpio' ? 0 : -1, role: 'img' }, svg);
      const ttl = el('title', {}, grp); ttl.textContent = 'Pin ' + p.n + ' · ' + p.name;
      const hx = g2.rot === 0 ? (g2.anchor === 'end' ? g2.tx - 48 : g2.x) : g2.cx - 13;
      const hy = g2.rot === 0 ? g2.cy - 13 : (g2.rot === 90 ? g2.y : g2.ty - 48);
      const hw = g2.rot === 0 ? 84 : 26;
      const hh = g2.rot === 0 ? 26 : 84;
      el('rect', { class: 'hit', x: hx, y: hy, width: hw, height: hh, rx: 4 }, grp);
      const ring = el('rect', { class: 'ring', x: g2.x - 3.5, y: g2.y - 3.5, width: g2.w + 7, height: g2.h + 7, rx: 6 }, grp);
      const pad = el('rect', { class: 'pad ' + (p.kind === 'gpio' ? 'analog' : p.kind), x: g2.x, y: g2.y, width: g2.w, height: g2.h, rx: 4 }, grp);
      const num = el('text', { class: 'pn', x: g2.cx, y: g2.cy + 3.4 }, grp); num.textContent = p.n;
      const lb = el('text', { class: 'lb ' + (p.kind === 'gpio' ? 'analog' : p.kind), 'text-anchor': g2.anchor, x: 0, y: 0 }, grp);
      lb.setAttribute('transform', g2.rot ? 'translate(' + g2.tx + ',' + g2.ty + ') rotate(' + g2.rot + ')' : 'translate(' + g2.tx + ',' + g2.ty + ')');
      if (g2.rot) lb.setAttribute('y', 4.5);
      lb.textContent = p.short;
      p.ui = { grp: grp, pad: pad, lb: lb, ttl: ttl };
      chipUi.byName[p.name] = p;
      if (p.kind === 'gpio') {
        grp.addEventListener('click', () => chipSelect(p.name));
        grp.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); chipSelect(p.name); } });
      }
    });
    chipUi.all = all;
    if (!chipUi.sel || !chipUi.byName[chipUi.sel] || chipUi.byName[chipUi.sel].kind !== 'gpio') chipUi.sel = null;
  }
  function geomFor(p) { return chipGeom(p.n); }

  /** Anzeigeklasse eines Pins aus seinem Zustand. */
  function pinClass(p, st, adcPins) {
    if (!st) return 'analog';
    if (st.mode === 'analog' && adcPins && adcPins.indexOf(p.name) >= 0) return 'adc';
    if (st.mode === 'output') return st.outHigh ? 'out1' : (st.driven ? 'out0' : 'outz');
    if (st.mode === 'input') return st.level ? 'in1' : 'in0';
    if (st.mode === 'af') {
      if ((p.name === 'PA13' || p.name === 'PA14') && st.af === 0) return 'swd';
      return st.level ? 'af1' : 'af0';
    }
    return 'analog';
  }
  const chipCls = (c) => ({
    out1: TR('Ausgang · HIGH'), out0: TR('Ausgang · LOW'), outz: TR('Ausgang · Open-Drain, nicht getrieben'),
    in1: TR('Eingang · HIGH'), in0: TR('Eingang · LOW'), af1: TR('Alternativfunktion'), af0: TR('Alternativfunktion'),
    analog: TR('Analog · unbenutzt'), swd: TR('SWD · Debug-Schnittstelle'), adc: TR('Analog · A/D-Wandler'),
  }[c]);
  /** Text zur Anzeigeklasse; beim ADC mit Kanal (z. B. „Analog · A/D-Wandler ADC_IN0“, seit 0.10.0) */
  function clsText(p, cls) {
    if (cls !== 'adc') return chipCls(cls);
    const ch = ((p.data && p.data.additional) || []).filter((a) => a.indexOf('ADC_IN') === 0)[0];
    return chipCls('adc') + (ch ? ' ' + ch : '');
  }

  function chipSelect(name) {
    chipUi.sel = name;
    saveState({ pin: name });
    chipUi.detSig = '';
    chipUpdate(chipUi.last);
  }

  function hEl(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function addRow(dl, k, v) { dl.appendChild(hEl('dt', '', k)); const dd = hEl('dd', '', v); dl.appendChild(dd); return dd; }

  function renderDetail(p, st, cls) {
    const box = $('pdet');
    box.textContent = '';
    if (!p) {
      box.appendChild(hEl('h4', '', TR('Pin-Details')));
      box.appendChild(hEl('div', 'empty', TR('Einen Pin am Chip anklicken, um seinen Zustand zu sehen.')));
      return;
    }
    const d = p.data;
    box.appendChild(hEl('h4', '', TR('Pin-Details')));
    const head = hEl('div', 'ph');
    head.appendChild(hEl('span', 'pname', p.name));
    head.appendChild(hEl('span', 'pnum', 'Pin ' + p.n + ' · LQFP48'));
    box.appendChild(head);
    box.appendChild(hEl('span', 'badge ' + cls, st ? clsText(p, cls) : TR('Keine Firmware geladen')));
    const dl = hEl('dl');
    if (st) {
      addRow(dl, TR('Modus'), chipMode(st.mode));
      if (st.mode === 'output') {
        addRow(dl, TR('Ausgangstyp'), st.outputType === 'open-drain' ? 'Open-Drain' : 'Push-Pull');
        addRow(dl, TR('Pegel'), st.driven ? (st.level ? TR('HIGH (getrieben)') : TR('LOW (getrieben)')) : TR('frei · Open-Drain mit ODR = 1, wird nicht getrieben'));
      } else if (st.mode === 'input' || st.mode === 'af') {
        let lv = st.level ? 'HIGH' : 'LOW';
        if (st.external === null && st.pull === 'none') lv += ' · ' + TR('offen, im Modell 0');
        else if (st.external !== null) lv += ' · ' + TR('extern angelegt');
        else lv += ' · ' + TR('über {0}', chipPull(st.pull));
        addRow(dl, TR('Pegel'), lv);
      } else addRow(dl, TR('Pegel'), TR('Digitalwert liest 0 (Analogmodus)'));
      addRow(dl, 'Pull', chipPull(st.pull));
      if (st.mode === 'af') {
        addRow(dl, TR('Funktion'), 'AF' + st.af + ' · ' + (st.afName || TR('keine Funktion zugeordnet')));
      }
      addRow(dl, TR('Port-Takt'), 'GPIO' + d.port + ': ' + (st.clockEnabled ? TR('an|Takt') : TR('aus (RCC_IOPENR)')));
    }
    addRow(dl, TR('I/O-Typ'), chipIo(d.io));
    if (d.additional.length) addRow(dl, TR('Zusatz'), d.additional.join(', '));
    box.appendChild(dl);
    if (st && pinI2cBad(st)) box.appendChild(hEl('div', 'note sim', TR('I2C braucht Open-Drain. Eingestellt ist Push-Pull.')));
    if (st && st.mode === 'af' && cls !== 'swd' && !/^(TIM\d+_CH|USART[12]_[TR]X|SPI1_|I2C1_S(CL|DA))/.test(st.afName || ''))
      box.appendChild(hEl('div', 'note sim', TR('Peripherie ist im Simulator nicht modelliert: Der Pin verhält sich wie ein Eingang.')));
    if (d.note) box.appendChild(hEl('div', 'note', LANG === 'en' ? d.noteEn : d.note));
    const u = chipUi.used[p.name];
    if (u) box.appendChild(hEl('div', 'note use', TR('Im Aufbau: {0}', u)));
    const det = hEl('details');
    det.appendChild(hEl('summary', '', TR('Alle Alternativfunktionen')));
    const afl = hEl('div', 'afl');
    d.af.forEach((name, i) => {
      if (!name) return;
      const cur = st && st.af === i && st.mode === 'af';
      afl.appendChild(hEl('span', cur ? 'cur' : '', 'AF' + i));
      afl.appendChild(hEl('span', cur ? 'cur' : '', name));
    });
    if (!afl.childNodes.length) afl.appendChild(hEl('span', 'no', TR('Keine Alternativfunktion')));
    det.appendChild(afl);
    box.appendChild(det);
  }

  function renderConfigured(list) {
    const host = $('pcfg');
    host.textContent = '';
    host.appendChild(hEl('h4', '', TR('Konfigurierte Pins')));
    if (!list.length) { host.appendChild(hEl('div', 'empty', TR('Noch keiner – alle Pins sind im Reset-Zustand.'))); return; }
    const tags = hEl('div', 'tags');
    list.forEach((it) => {
      const b = hEl('button', 'tag ' + it.cls, it.name);
      b.title = chipCls(it.cls);
      b.onclick = () => chipSelect(it.name);
      tags.appendChild(b);
    });
    host.appendChild(tags);
  }

  function chipUpdate(s) {
    if (!chipUi.all) return;
    chipUi.last = s;
    const pins = (s && s.pins) || [];
    const stBy = {};
    pins.forEach((x) => { stBy[x.name] = x; });
    const cfg = [];
    let sel = null, selSt = null, selCls = 'analog';
    const adcPins = s && s.adc ? s.adc.pins : null;
    chipUi.all.forEach((p) => {
      if (p.kind !== 'gpio') return;
      const st = stBy[p.name] || null;
      const cls = pinClass(p, st, adcPins);
      if (chipUi.cache[p.name] !== cls) {
        chipUi.cache[p.name] = cls;
        p.ui.pad.setAttribute('class', 'pad ' + cls);
        p.ui.lb.setAttribute('class', 'lb ' + cls);
        p.ui.ttl.textContent = 'Pin ' + p.n + ' · ' + p.name + ' · ' + clsText(p, cls);
      }
      if (cls !== 'analog' && cls !== 'swd') cfg.push({ name: p.name, cls: cls });
      if (p.name === chipUi.sel) { sel = p; selSt = st; selCls = cls; }
    });
    chipUi.all.forEach((p) => {
      if (p.kind !== 'gpio') return;
      p.ui.grp.classList.toggle('sel', p.name === chipUi.sel);
      p.ui.grp.classList.toggle('used', !!chipUi.used[p.name]);
    });
    // Port-Takte
    const clk = {};
    pins.forEach((x) => { clk[chipUi.byName[x.name].data.port] = x.clockEnabled; });
    Object.keys(chipUi.ports).forEach((k) => chipUi.ports[k].classList.toggle('on', !!clk[k]));
    const n = cfg.length;
    chipUi.count.textContent = !pins.length ? TR('keine Firmware geladen') : n === 0 ? TR('alle Pins im Reset-Zustand') : n === 1 ? TR('1 Pin konfiguriert') : TR('{0} Pins konfiguriert', n);
    // Detailkarte nur neu bauen, wenn sich etwas geändert hat
    const sig = JSON.stringify([chipUi.sel, selSt, selCls, chipUi.used[chipUi.sel]]);
    if (sig !== chipUi.detSig) {
      chipUi.detSig = sig;
      const keep = $('pdet').querySelector('details');
      const wasOpen = keep ? keep.open : false;
      renderDetail(sel, selSt, selCls);
      const nd = $('pdet').querySelector('details');
      if (nd && wasOpen) nd.open = true;
      $('pdet').appendChild(Object.assign(hEl('div', 'cfg'), { id: 'pcfg' }));
      chipUi.cfgSig = '';
    }
    const csig = JSON.stringify(cfg);
    if (csig !== chipUi.cfgSig) { chipUi.cfgSig = csig; renderConfigured(cfg); }
  }

  /** Aufbau gewechselt: Pins, die der Aufbau verwendet, markieren. */
  function chipScenario(scn) {
    chipUi.used = {};
    scn.parts.forEach((part) => { (part.lamps || [part]).concat(part.loop ? [part.loop] : []).concat(part.button ? [part.button, part.reset] : []).concat(part.display ? part.display.segments : []).forEach((lamp) => { if (lamp.signal) chipUi.used[lamp.signal] = (part.lamps ? TR(part.label) + ' ' : '') + TR(lamp.label) + (lamp.pinNote ? ' · ' + TR(lamp.pinNote) : ''); }); });
    const any = Object.keys(chipUi.used).length > 0;
    $('lg-used').hidden = !any;
    // andere Lernsituation: einen Pin wählen, den sie benutzt; eine eigene Wahl bleibt sonst (auch beim Umschalten der Sprache)
    const neu = chipUi.sc !== undefined && chipUi.sc !== scn.id; chipUi.sc = scn.id;
    if (any && (!chipUi.sel || neu && !chipUi.used[chipUi.sel])) chipUi.sel = Object.keys(chipUi.used)[0];
    chipUi.detSig = '';
    chipUpdate(chipUi.last);
  }

  /** Sprache umgeschaltet: Merker löschen und neu beschriften; gewählter Pin und aufgeklappte Liste bleiben. */
  function chipRelang() {
    chipUi.cache = {}; chipUi.detSig = ''; chipUi.cfgSig = '';
    chipUi.clk.textContent = TR('GPIO-Takt der Ports');
    chipUpdate(chipUi.last);
  }

  // Umschalter Bauteile / Mikrocontroller
  function showView(v) {
    $('view-parts').hidden = v !== 'parts';
    $('view-timing').hidden = v !== 'timing';
    timingShow(v === 'timing');
  }
  buildChip();
`;
