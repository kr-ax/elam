/**
 * Timer-Seite im Bereich Prozessor: Blockschaltbild eines Hardware-Timers (Zeitbasis) mit Live-Werten aus
 * dem Simulator und Rechner für Prescaler/Auto-Reload.
 *
 * Das Schaltbild folgt dem Unterrichtsschema (Systemtakt → resume/pause → Prescaler → Zähltakt → Counter
 * → Vergleicher mit ARR → Überlauf-Flag → Interrupt-Freigabe), didaktisch ergänzt um:
 * - den Prescaler als eigenen Zähler (0 … PSC) mit Fortschrittsbalken,
 * - die Schattenregister (geschriebener und wirksamer Wert von PSC/ARR),
 * - den Rückweg „Zähler neu starten“ vom Vergleicher,
 * - NVIC und Interrupt-Handler hinter der Interrupt-Freigabe und das Löschen des Flags durch Software,
 * - Live-Formeln mit den eingestellten Werten und der gemessenen Periodendauer.
 *
 * Datenquelle: `SimSnapshot.timers` (nur bei offener Ansicht, Nachricht `tmview`).
 * Das Skript darf weder Backticks noch Dollar-Klammer-Ausdrücke enthalten (Template-String in webview.ts).
 */

export const TIMER_CSS = String.raw`
  .tmbar { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; margin: 0 0 8px; }
  .tmbar label { display: inline-flex; align-items: center; gap: 6px; opacity: .9; }
  /* seit 0.20.0: ohne „Details“ nur Überschriften und Werte; Erklärklappen erst mit „Details“, Rechner eingeklappt */
  #sub-timer:not(.tmdet) svg.tmd text.s:not(.keep), #sub-timer:not(.tmdet) svg.tmd text.w { display: none; }
  #sub-timer:not(.tmdet) .tmfold:not(.tmcalc) { display: none; }
  .tmwrap { overflow-x: auto; border: 1px solid var(--vscode-panel-border, #444); border-radius: 6px; background: var(--vscode-editor-background); }
  svg.tmd { display: block; width: 100%; min-width: 820px; height: auto; }
  svg.tmd text { font-family: var(--vscode-font-family), system-ui, sans-serif; font-size: 13px; fill: var(--vscode-foreground); }
  svg.tmd text.h { font-weight: 600; font-size: 13.5px; }
  svg.tmd text.s { font-size: 11.5px; opacity: .72; }
  svg.tmd text.v { font-family: var(--vscode-editor-font-family, monospace); font-size: 15px; font-weight: 600; }
  svg.tmd text.big { font-family: var(--vscode-editor-font-family, monospace); font-size: 26px; font-weight: 700; }
  svg.tmd text.w { font-size: 11.5px; opacity: .8; }
  svg.tmd .blk { fill: color-mix(in srgb, var(--vscode-foreground) 5%, var(--vscode-editor-background)); stroke: var(--vscode-foreground); stroke-opacity: .55; stroke-width: 1.4; }
  svg.tmd .blk.on { stroke: #2f9e5f; stroke-opacity: 1; stroke-width: 2; }
  svg.tmd .blk.hot { fill: color-mix(in srgb, #f5c000 30%, var(--vscode-editor-background)); stroke: #d99a00; stroke-opacity: 1; stroke-width: 2.4; }
  svg.tmd .blk.set { fill: color-mix(in srgb, #e0533d 22%, var(--vscode-editor-background)); stroke: #e0533d; stroke-opacity: 1; stroke-width: 2.2; }
  svg.tmd .blk.act { fill: color-mix(in srgb, #4aa3ff 22%, var(--vscode-editor-background)); stroke: #4aa3ff; stroke-opacity: 1; stroke-width: 2.2; }
  svg.tmd .wire { fill: none; stroke: var(--vscode-foreground); stroke-opacity: .45; stroke-width: 1.6; }
  svg.tmd .wire.on { stroke: #2f9e5f; stroke-opacity: 1; stroke-width: 2.2; }
  svg.tmd .wire.hot { stroke: #d99a00; stroke-opacity: 1; stroke-width: 3; }
  svg.tmd .wire.dash { stroke-dasharray: 5 4; }
  svg.tmd .bus { stroke: var(--vscode-foreground); stroke-opacity: .6; stroke-width: 1.4; }
  svg.tmd .ah { fill: var(--vscode-foreground); fill-opacity: .6; }
  svg.tmd .trk { fill: var(--vscode-foreground); fill-opacity: .1; }
  svg.tmd .bar { fill: #4aa3ff; }
  svg.tmd .bar.p { fill: #7b57b4; }
  svg.tmd .pulse { fill: none; stroke: var(--vscode-foreground); stroke-width: 1.8; }
  svg.tmd .sw { stroke: var(--vscode-foreground); stroke-width: 2.4; stroke-linecap: round; }
  svg.tmd .sw.on { stroke: #2f9e5f; }
  svg.tmd .dot { fill: var(--vscode-foreground); }
  svg.tmd .led { fill: var(--vscode-foreground); fill-opacity: .15; stroke: var(--vscode-foreground); stroke-opacity: .4; }
  svg.tmd .led.on { fill: #2f9e5f; fill-opacity: 1; stroke: none; }
  svg.tmd .led.pend { fill: #d99a00; fill-opacity: 1; stroke: none; }
  svg.tmd .led.act { fill: #4aa3ff; fill-opacity: 1; stroke: none; }
  .tmgrid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, max(300px, 50% - 6px)), 1fr)); gap: 12px; margin-top: 12px; }   /* höchstens zwei Spalten */
  .tmgrid:has(.tmcalc) { grid-template-columns: repeat(auto-fit, minmax(min(100%, max(415px, 50% - 6px)), 1fr)); }   /* die Tabellen der Rechner brauchen 415 px, sonst untereinander */
  @media (max-width: 760px) { .tmgrid { grid-template-columns: 1fr; } }
  .tmcard { border: 1px solid var(--vscode-panel-border, #444); border-radius: 6px; padding: 10px 12px; min-width: 0; } .tmcalc { overflow-x: auto; }
  .tmcard h3 { margin: 0 0 8px; font-size: 1em; }
  .tmform { line-height: 1.6; }
  .tmform .f { font-family: var(--vscode-editor-font-family, monospace); font-size: 1.05em; padding: 4px 8px; margin: 4px 0; border-left: 3px solid #4aa3ff; background: color-mix(in srgb, #4aa3ff 8%, transparent); }
  .tmform .n { opacity: .85; font-family: var(--vscode-editor-font-family, monospace); }
  .tmwarn { border-left: 3px solid #d99a00; padding: 4px 8px; margin: 8px 0 0; background: color-mix(in srgb, #d99a00 10%, transparent); }
  .tmin { display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; margin-bottom: 8px; }
  .tmin input[type=number] { width: 9em; font: inherit; padding: 3px 6px; color: var(--vscode-input-foreground); background: var(--vscode-input-background); border: 1px solid var(--vscode-input-border, #555); border-radius: 3px; }
  table.tmres { border-collapse: collapse; width: 100%; font-size: .95em; }
  table.tmres th, table.tmres td { text-align: left; padding: 3px 6px; border-bottom: 1px solid var(--vscode-panel-border, #444); vertical-align: top; }
  table.tmres td.m { font-family: var(--vscode-editor-font-family, monospace); }
  .tmcode { font-family: var(--vscode-editor-font-family, monospace); white-space: pre; background: color-mix(in srgb, var(--vscode-foreground) 6%, transparent); padding: 6px 8px; border-radius: 4px; margin: 6px 0 0; overflow-x: auto; }
  .tmerr { color: var(--vscode-errorForeground, #e0533d); }
  .tmexpl ol { margin: 4px 0 0 1.2em; padding: 0; }
  .tmexpl li { margin: 3px 0; }
  ol.tmol { margin: 0 0 0 1.2em; padding: 0; }
  .tmgap { margin-top: 12px; }
  /* einklappbare Karten (seit 0.14.2) */
  .tmfold > h3 { margin: 0; }
  .tmfold.open > h3 { margin: 0 0 8px; }
  .tmfold:not(.open) { align-self: start; }
  .tmfold:not(.open) > :not(h3) { display: none; }
  .tmfb { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 8px; width: 100%; cursor: pointer; font-weight: 600; }
  .tmfb:hover { background: none; }
  .tmfb:focus-visible { outline: 1px solid #4aa3ff; outline-offset: 2px; }
  .tmfb::before { content: '▸'; color: #4aa3ff; }
  .tmfold.open .tmfb::before { content: '▾'; }
  table.tmcc { border-collapse: collapse; font-size: .95em; margin-top: 4px; }
  table.tmcc th, table.tmcc td { padding: 2px 8px; border-bottom: 1px solid var(--vscode-panel-border, #444); text-align: left; }
`;

export const TIMER_HTML = String.raw`
<div class="tmbar">
  <label for="tm-sel">Timer <select id="tm-sel"></select></label>
  <label for="tm-slow">Zeitlupe
    <select id="tm-slow" title="Setzt das Tempo der ganzen Simulation (wie oben „Tempo“)">
      <option value="1">1× (Echtzeit)</option>
      <option value="0.01">0,01×</option>
      <option value="0.001">0,001×</option>
      <option value="0.0001">0,0001×</option>
      <option value="0.00001">0,00001×</option>
    </select>
  </label>
  <label class="tmdetl" title="Zusatzangaben im Blockschaltbild und Erklärungen einblenden"><input type="checkbox" id="tm-det"> Details</label>
  <span class="hint" id="tm-state"></span>
</div>
<div class="tmwrap">
<svg class="tmd" id="tm-svg" viewBox="0 0 1000 470" role="img" aria-label="Blockschaltbild des Hardware-Timers">
  <defs><marker id="tm-ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="ah" d="M0,0 L10,5 L0,10 z"/></marker></defs>

  <!-- Auto-Reload-Register -->
  <rect class="blk" id="tm-b-arr" x="770" y="18" width="210" height="84" rx="6"/>
  <text class="h" x="782" y="40">Auto-Reload-Register ARR</text>
  <text class="s" x="782" y="58">„Überlauf-Wert“ (TIMx_ARR)</text>
  <text class="v" x="782" y="80" id="tm-arr">ARR = –</text>
  <text class="s" x="782" y="96" id="tm-arr2"></text>

  <!-- Vergleicher -->
  <line class="bus" x1="875" y1="102" x2="875" y2="160" marker-end="url(#tm-ah)"/>
  <line class="bus" x1="868" y1="136" x2="882" y2="124"/><text class="s" x="886" y="134">16 Bit</text>
  <rect class="blk" id="tm-b-cmp" x="790" y="160" width="170" height="86" rx="6"/>
  <text class="h" x="802" y="182">Vergleicher</text>
  <text class="v" x="802" y="206">CNT = ARR ?</text>
  <text class="s" x="802" y="230" id="tm-cmp">ja → Überlauf</text>

  <!-- EQ-Ausgang: zum Flag und zurück zum Zähler -->
  <path class="wire" id="tm-w-eq" d="M790,203 L700,203 L612,203" marker-end="url(#tm-ah)"/>
  <text class="w" x="712" y="196">EQ (Überlauf)</text>
  <path class="wire" id="tm-w-rst" d="M700,203 L700,288" marker-end="url(#tm-ah)"/>
  <circle class="dot" cx="700" cy="203" r="3"/>
  <text class="w" x="706" y="252">Zähler neu</text>
  <text class="w" x="706" y="266">starten (→ 0)</text>

  <!-- Überlauf-Flag (Flipflop) -->
  <rect class="blk" id="tm-b-uif" x="470" y="152" width="140" height="102" rx="6"/>
  <text class="h" x="482" y="172">Update-Flag UIF</text>
  <text class="s" x="482" y="188">TIMx_SR Bit 0</text>
  <text class="big" x="482" y="222" id="tm-uif">0</text>
  <text class="s" x="514" y="218">Q</text>
  <text class="s" x="584" y="218">D=1</text>
  <path class="wire" d="M600,248 L610,240 L600,232" />
  <text class="s" x="482" y="244" id="tm-uif-t">nicht gesetzt</text>

  <!-- Interrupt-Freigabe (Schalter) -->
  <path class="wire" id="tm-w-q" d="M470,203 L438,203"/>
  <circle class="dot" cx="438" cy="203" r="3"/><circle class="dot" cx="378" cy="203" r="3"/>
  <line class="sw" id="tm-sw-uie" x1="438" y1="203" x2="380" y2="180"/>
  <text class="h" x="346" y="140">Interrupt-Freigabe</text>
  <text class="s" x="350" y="170">UIE (DIER Bit 0)</text>
  <text class="s keep" x="372" y="232" id="tm-uie">aus</text>
  <path class="wire" id="tm-w-irq" d="M378,203 L342,203" marker-end="url(#tm-ah)"/>

  <!-- NVIC -->
  <rect class="blk" id="tm-b-nvic" x="190" y="152" width="150" height="102" rx="6"/>
  <text class="h" x="202" y="172" id="tm-nvic-h">NVIC · IRQ –</text>
  <circle class="led" id="tm-l-en" cx="208" cy="194" r="6"/><text class="s keep" x="220" y="198">freigegeben (ISER)</text>
  <circle class="led" id="tm-l-pend" cx="208" cy="216" r="6"/><text class="s keep" x="220" y="220">anstehend</text>
  <circle class="led" id="tm-l-act" cx="208" cy="238" r="6"/><text class="s keep" x="220" y="242">Handler läuft</text>
  <path class="wire" id="tm-w-isr" d="M190,203 L162,203" marker-end="url(#tm-ah)"/>

  <!-- Interrupt-Handler -->
  <rect class="blk" id="tm-b-isr" x="14" y="152" width="146" height="102" rx="6"/>
  <text class="h" x="24" y="172">Interrupt-Handler</text>
  <text class="s keep" x="24" y="190" id="tm-isr-n">–</text>
  <text class="v" x="24" y="216" id="tm-isr-c">0 Aufrufe</text>
  <text class="s" x="24" y="236">ruft deine ISR auf,</text>
  <text class="s" x="24" y="250">löscht UIF</text>
  <path class="wire dash" id="tm-w-clr" d="M87,254 L87,272 L540,272 L540,256" marker-end="url(#tm-ah)"/>
  <text class="w" x="250" y="266">Software löscht das Flag (schreibt 0 in UIF)</text>

  <!-- Systemtakt -->
  <rect class="blk" id="tm-b-clk" x="14" y="300" width="130" height="104" rx="6"/>
  <text class="h" x="24" y="320">Timertakt</text>
  <path class="pulse" d="M28,370 L40,370 L40,346 L58,346 L58,370 L76,370 L76,346 L94,346 L94,370 L112,370 L112,346 L130,346"/>
  <text class="v" x="24" y="394" id="tm-fclk">48 MHz</text>

  <!-- resume / pause -->
  <path class="wire" id="tm-w-clk" d="M144,352 L178,352"/>
  <circle class="dot" cx="178" cy="352" r="3"/><circle class="dot" cx="236" cy="352" r="3"/>
  <line class="sw" id="tm-sw-cen" x1="178" y1="352" x2="234" y2="330"/>
  <text class="h" x="160" y="312">Zähler an/aus</text>
  <text class="s" x="160" y="386">CEN (CR1 Bit 0)</text>
  <text class="s" x="160" y="400">resume() / pause()</text>
  <path class="wire" id="tm-w-psc" d="M236,352 L268,352" marker-end="url(#tm-ah)"/>

  <!-- Prescaler -->
  <rect class="blk" id="tm-b-psc" x="268" y="292" width="222" height="134" rx="6"/>
  <text class="h" x="280" y="312">Vorteiler (Prescaler)</text>
  <text class="v" x="280" y="336" id="tm-psc">PSC = –</text>
  <text class="s" x="280" y="354" id="tm-psc-div">teilt durch PSC+1</text>
  <rect class="trk" x="280" y="364" width="198" height="12" rx="3"/>
  <rect class="bar p" id="tm-psc-bar" x="280" y="364" width="0" height="12" rx="3"/>
  <text class="s" x="280" y="394" id="tm-psc-cnt">zählt 0 … PSC</text>
  <text class="s" x="280" y="414" id="tm-psc-note"></text>

  <!-- Zähltakt -->
  <path class="wire" id="tm-w-cnt" d="M490,352 L556,352" marker-end="url(#tm-ah)"/>
  <text class="w" x="494" y="344">Zähltakt</text>
  <text class="s keep" x="494" y="372" id="tm-fcnt"></text>

  <!-- Counter -->
  <rect class="blk" id="tm-b-cnt" x="556" y="288" width="210" height="138" rx="6"/>
  <text class="h" x="568" y="308">Zähler CNT</text>
  <text class="s keep" x="662" y="308" id="tm-dir">aufwärts ↑</text>
  <text class="big" x="568" y="344" id="tm-cnt">–</text>
  <rect class="trk" x="568" y="356" width="186" height="12" rx="3"/>
  <rect class="bar" id="tm-cnt-bar" x="568" y="356" width="0" height="12" rx="3"/>
  <text class="s" x="568" y="386" id="tm-cnt-r">0 … ARR</text>
  <text class="s" x="568" y="404">Reset-Eingang oben, Takt links</text>
  <text class="s" x="568" y="418" id="tm-ccr-hint"></text>

  <!-- CNT zum Vergleicher -->
  <path class="bus" d="M766,330 L875,330 L875,248" fill="none" marker-end="url(#tm-ah)"/>
  <line class="bus" x1="868" y1="296" x2="882" y2="284"/><text class="s" x="886" y="294">16 Bit</text>
</svg>
</div>

<div class="tmgrid">
  <div class="tmcard tmform tmfold" data-ifold="tm-calc">
    <h3><button type="button" class="tmfb" data-info="tm-calc" aria-expanded="false">Was der Timer gerade rechnet</button></h3>
    <div class="f" id="tm-f1">f<sub>CNT</sub> = f<sub>TIM</sub> / (PSC + 1)</div>
    <div class="f" id="tm-f2">T = (PSC + 1) · (ARR + 1) / f<sub>TIM</sub></div>
    <div class="n" id="tm-meas"></div>
    <div class="tmwarn" data-i>Arduino (<b>HardwareTimer</b>) zieht die 1 selbst ab: <b>setPrescaleFactor(n)</b> schreibt PSC = n − 1, <b>setOverflow(n)</b> schreibt ARR = n − 1. Mit <b>setPrescaleFactor(48000)</b> und <b>setOverflow(1000)</b> ergibt sich genau 1 s.</div>
    <div id="tm-cc"></div>
  </div>
  <div class="tmcard tmfold" data-ifold="tm-run">
    <h3><button type="button" class="tmfb" data-info="tm-run" aria-expanded="false">So läuft ein Durchgang ab</button></h3>
    <ol class="tmexpl tmol">
      <li data-i>Der Timertakt (hier 48 MHz) läuft nur weiter, wenn <b>CEN</b> eingeschaltet ist.</li>
      <li data-i>Der <b>Vorteiler</b> ist selbst ein Zähler: Er zählt 0, 1, … PSC und gibt dann einen <b>Zähltakt</b> ab. Also teilt er durch <b>PSC + 1</b>.</li>
      <li data-i>Jeder Zähltakt erhöht <b>CNT</b> um 1.</li>
      <li data-i>Der <b>Vergleicher</b> meldet, wenn CNT den Wert ARR erreicht hat. Beim nächsten Zähltakt beginnt CNT wieder bei 0 – darum dauert ein Durchgang <b>ARR + 1</b> Zähltakte.</li>
      <li data-i>Der Überlauf setzt das Flag <b>UIF</b>. Nur wenn <b>UIE</b> eingeschaltet ist, gelangt die Meldung zum <b>NVIC</b>, und der Interrupt-Handler läuft.</li>
      <li>Der Handler muss UIF wieder löschen, sonst wird er sofort erneut aufgerufen.</li>
    </ol>
  </div>
</div>

<div class="tmgrid">
  <div class="tmcard tmfold tmcalc" data-ifold="tm-c1">
    <h3><button type="button" class="tmfb" data-info="tm-c1" aria-expanded="false">Rechner: Periodendauer → Vorteiler und Überlauf</button></h3>
    <div class="tmin">
      <label>Timertakt <input type="number" id="tc-clk1" value="48" min="0.001" step="any"> MHz</label>
      <label>Periodendauer T <input type="number" id="tc-t" value="1" min="0" step="any"></label>
      <select id="tc-tu"><option value="1">s</option><option value="0.001">ms</option><option value="0.000001">µs</option></select>
    </div>
    <div id="tc-out1"></div>
  </div>
  <div class="tmcard tmfold tmcalc" data-ifold="tm-c2">
    <h3><button type="button" class="tmfb" data-info="tm-c2" aria-expanded="false">Rechner: Frequenz → Vorteiler und Überlauf</button></h3>
    <div class="tmin">
      <label>Timertakt <input type="number" id="tc-clk2" value="48" min="0.001" step="any"> MHz</label>
      <label>Frequenz f <input type="number" id="tc-f" value="1" min="0" step="any"></label>
      <select id="tc-fu"><option value="1">Hz</option><option value="1000">kHz</option><option value="1000000">MHz</option></select>
    </div>
    <div id="tc-out2"></div>
  </div>
</div>
<div class="tmcard tmform tmgap tmfold" data-ifold="tm-form">
  <h3><button type="button" class="tmfb" data-info="tm-form" aria-expanded="false">Formeln und Rechenweg</button></h3>
  <div class="f">T = (PSC + 1) · (ARR + 1) / f<sub>TIM</sub></div>
  <div class="f">f = 1 / T = f<sub>TIM</sub> / ((PSC + 1) · (ARR + 1))</div>
  <div class="tmexpl"><span data-i>Man kann PSC und ARR nicht mit einer einzigen Formel ausrechnen, weil <b>zwei</b> Unbekannte zu bestimmen sind. Darum in Schritten:</span>
    <ol>
      <li data-i><b>Takte pro Periode:</b> N = f<sub>TIM</sub> · T (bei gegebener Frequenz: N = f<sub>TIM</sub> / f). Beispiel 1 s bei 48 MHz: N = 48 000 000.</li>
      <li data-i><b>Aufteilen:</b> N = (PSC + 1) · (ARR + 1). Beide Faktoren dürfen höchstens 65 536 sein (16-Bit-Register).</li>
      <li data-i><b>Vorteiler wählen:</b> PSC + 1 muss mindestens N / 65 536 sein. Am besten ein Teiler von N, der einen „runden“ Zähltakt ergibt: 48 000 → Zähltakt 1 kHz, ein Zählschritt = 1 ms.</li>
      <li data-i><b>ARR ausrechnen:</b> ARR = N / (PSC + 1) − 1. Beispiel: 48 000 000 / 48 000 − 1 = 999.</li>
      <li data-i><b>Probe:</b> T = 48 000 · 1 000 / 48 000 000 Hz = 1 s. Lässt sich N nicht genau aufteilen, nimmt man die nächstgelegene Lösung und prüft die Abweichung.</li>
    </ol>
  </div>
</div>
`;

export const TIMER_JS = String.raw`
  // ---------- Timer-Seite ----------
  // seit 0.20.0: Kästchen „Details“ blendet Zusatzangaben und Erklärklappen ein (Zustand bleibt gemerkt)
  { const box = $('tm-det'); box.checked = !!(vscode.getState() || {}).tmDet;
    const apply = () => { $('sub-timer').classList.toggle('tmdet', box.checked); };
    box.onchange = () => { apply(); saveState({ tmDet: box.checked }); }; apply(); }
  let tmName = (vscode.getState() || {}).tmName || '';
  let tmPrevUpd = -1, tmPrevName = '', tmHotUntil = 0;
  const tmFmt = (n, d) => Number(n).toLocaleString(LOC, { maximumFractionDigits: d == null ? 0 : d });
  function tmHz(f) {
    if (!isFinite(f)) return '–';
    if (f >= 1e6) return tmFmt(f / 1e6, 6) + ' MHz';
    if (f >= 1e3) return tmFmt(f / 1e3, 6) + ' kHz';
    return tmFmt(f, f < 1 ? 6 : 4) + ' Hz';
  }
  function tmHzShort(f) {
    if (!isFinite(f)) return '–';
    const o = { maximumSignificantDigits: 4 };
    if (f >= 1e6) return (f / 1e6).toLocaleString(LOC, o) + ' MHz';
    if (f >= 1e3) return (f / 1e3).toLocaleString(LOC, o) + ' kHz';
    return f.toLocaleString(LOC, o) + ' Hz';
  }
  function tmSec(t) {
    if (!isFinite(t)) return '–';
    if (t >= 1) return tmFmt(t, 6) + ' s';
    if (t >= 1e-3) return tmFmt(t * 1e3, 6) + ' ms';
    if (t >= 1e-6) return tmFmt(t * 1e6, 4) + ' µs';
    return tmFmt(t * 1e9, 2) + ' ns';
  }
  function tmTxt(id, v) { const e = $(id); if (e && e.textContent !== v) e.textContent = v; }
  function tmCls(id, cls, on) { const e = $(id); if (e) e.classList.toggle(cls, !!on); }
  function tmSwitch(id, closed, x1, y1, x2) {
    const l = $(id); if (!l) return;
    l.setAttribute('x2', String(closed ? x2 : x2 + 2));
    l.setAttribute('y2', String(closed ? y1 : y1 - 22));
    l.classList.toggle('on', !!closed);
  }
  function tmWanted() { return !$('tab-dbg').hidden && !$('sub-timer').hidden; }
  function timerShown(on) { post('tmview', !!on); }

  function timerUpdate(s) {
    if (!tmWanted()) return;
    const list = s.timers;
    const sel = $('tm-sel');
    if (!list || !list.length) { tmTxt('tm-state', s.state === 'empty' ? TR('Keine Firmware geladen.') : TR('Warte auf Daten …')); return; }
    if (sel.options.length !== list.length) {
      sel.textContent = '';
      list.forEach((t) => { const o = document.createElement('option'); o.value = t.name; o.textContent = t.name; sel.appendChild(o); });
    }
    list.forEach((t, i) => { const lab = t.touched ? TR('{0} (benutzt)', t.name) : t.name; if (sel.options[i].textContent !== lab) sel.options[i].textContent = lab; });
    let t = list.find((x) => x.name === tmName);
    if (!t) { t = list.find((x) => x.touched) || list.find((x) => x.name === 'TIM3') || list[0]; }
    if (sel.value !== t.name) sel.value = t.name;
    if (tmPrevName !== t.name) { tmPrevName = t.name; tmPrevUpd = t.updates; }
    tmTxt('tm-state', t.touched ? '' : TR('Die Firmware hat {0} bisher nicht benutzt.', t.name));
    const P = t.pscActive + 1, A = t.arrActive + 1;
    const fclk = t.clockHz;
    const run = s.state === 'running' && t.cen && t.clock;
    const steps = t.mode === 'center' ? 2 * t.arrActive : A;
    const fcnt = fclk / P;
    const period = steps * P / fclk;
    // Takt und Schalter
    tmTxt('tm-fclk', t.clock ? tmHz(fclk) : TR('aus (RCC)'));
    tmCls('tm-b-clk', 'on', t.clock);
    tmCls('tm-w-clk', 'on', t.clock);
    tmSwitch('tm-sw-cen', t.cen, 178, 352, 234);
    tmCls('tm-w-psc', 'on', t.clock && t.cen);
    // Vorteiler
    tmTxt('tm-psc', 'PSC = ' + tmFmt(t.pscActive));
    tmTxt('tm-psc-div', TR('teilt durch PSC + 1 = {0}', tmFmt(P)));
    $('tm-psc-bar').setAttribute('width', String(Math.max(0, Math.min(1, (t.pscCount + 1) / P)) * 198));
    tmTxt('tm-psc-cnt', TR('Vorteiler-Zähler: {0} von {1}', tmFmt(t.pscCount), tmFmt(t.pscActive)));
    tmTxt('tm-psc-note', t.psc !== t.pscActive ? TR('geschrieben: {0} (wirkt ab dem nächsten Überlauf)', tmFmt(t.psc)) : '');
    tmCls('tm-b-psc', 'on', t.clock && t.cen);
    tmCls('tm-w-cnt', 'on', t.clock && t.cen);
    tmTxt('tm-fcnt', tmHzShort(fcnt));
    // Zähler
    tmTxt('tm-cnt', tmFmt(t.cnt));
    $('tm-cnt-bar').setAttribute('width', String(Math.max(0, Math.min(1, t.arrActive ? t.cnt / t.arrActive : 0)) * 186));
    tmTxt('tm-dir', t.mode === 'center' ? (t.down ? TR('zentriert ↓') : TR('zentriert ↑')) : t.down ? TR('abwärts ↓') : TR('aufwärts ↑'));
    tmTxt('tm-cnt-r', TR('zählt 0 … {0} ({1} Schritte)', tmFmt(t.arrActive), tmFmt(steps)));
    tmCls('tm-b-cnt', 'on', t.clock && t.cen);
    // ARR
    tmTxt('tm-arr', 'ARR = ' + tmFmt(t.arr));
    tmTxt('tm-arr2', t.arr !== t.arrActive ? TR('wirksam: {0} (neuer Wert ab nächstem Überlauf)', tmFmt(t.arrActive)) : t.arpe ? TR('gepuffert (ARPE = 1)') : TR('wirkt sofort (ARPE = 0)'));
    tmTxt('tm-cmp', t.down ? TR('abwärts: Unterlauf bei 0') : TR('ja → Überlauf'));
    // Überlauf-Ereignis kurz hervorheben
    const now = Date.now();
    if (t.updates > tmPrevUpd && tmPrevUpd >= 0) tmHotUntil = now + (run ? 380 : 900);
    tmPrevUpd = t.updates;
    const hot = now < tmHotUntil;
    tmCls('tm-b-cmp', 'hot', hot); tmCls('tm-w-eq', 'hot', hot); tmCls('tm-w-rst', 'hot', hot);
    // Flag
    const uif = (t.sr & 1) !== 0;
    tmTxt('tm-uif', uif ? '1' : '0');
    tmTxt('tm-uif-t', uif ? TR('gesetzt (Überlauf)') : TR('nicht gesetzt'));
    tmCls('tm-b-uif', 'set', uif);
    const uie = (t.dier & 1) !== 0;
    tmSwitch('tm-sw-uie', uie, 438, 203, 380);
    tmTxt('tm-uie', uie ? TR('ein|Schalter') : TR('aus'));
    tmCls('tm-w-q', 'on', uif);
    tmCls('tm-w-irq', 'on', uif && uie);
    // NVIC und Handler
    tmTxt('tm-nvic-h', 'NVIC · IRQ ' + t.irq);
    tmCls('tm-l-en', 'on', t.nvicEnabled);
    tmCls('tm-l-pend', 'pend', t.nvicPending);
    tmCls('tm-l-act', 'act', t.nvicActive);
    tmCls('tm-b-nvic', 'act', t.nvicActive || t.nvicPending);
    tmCls('tm-w-isr', 'on', t.nvicActive || t.nvicPending);
    tmTxt('tm-isr-n', t.handler || t.irqName + '_IRQHandler');
    tmTxt('tm-isr-c', t.isrEntries === 1 ? TR('1 Aufruf') : TR('{0} Aufrufe', tmFmt(t.isrEntries)));
    tmCls('tm-b-isr', 'act', t.nvicActive);
    // Formeln mit Zahlen
    $('tm-f1').textContent = 'f_CNT = f_TIM / (PSC + 1) = ' + tmHz(fclk) + ' / ' + tmFmt(P) + ' = ' + tmHz(fcnt);
    $('tm-f2').textContent = t.mode === 'center'
      ? 'T = (PSC + 1) · 2 · ARR / f_TIM = ' + tmFmt(P) + ' · ' + tmFmt(steps) + ' / ' + tmHz(fclk) + ' = ' + tmSec(period) + ' ' + TR('(zentriert: 2 Updates je Periode)')
      : 'T = (PSC + 1) · (ARR + 1) / f_TIM = ' + tmFmt(P) + ' · ' + tmFmt(A) + ' / ' + tmHz(fclk) + ' = ' + tmSec(period) + '  →  f = ' + tmHz(1 / period);
    const uc = t.updateCycles;
    let meas = TR('Überläufe bisher: {0}', tmFmt(t.updates));
    if (uc.length >= 2) meas += ' · ' + TR('gemessener Abstand der letzten beiden: {0}', tmSec((uc[uc.length - 1] - uc[uc.length - 2]) / fclk));
    if (t.repCount || t.rcr) meas += ' · ' + TR('Wiederholungszähler RCR = {0}', t.rcr);
    tmTxt('tm-meas', meas);
    // Vergleichskanäle
    const cc = $('tm-cc');
    const used = t.ccr.some((v, i) => v !== 0 || (t.dier >> (i + 1)) & 1);
    tmTxt('tm-ccr-hint', used ? TR('Vergleichskanäle: siehe unten') : '');
    if (used) {
      let h = TR('<b>Vergleichskanäle (CCRx):</b> Erreicht CNT den Wert CCRx, wird das Flag CCxIF gesetzt.') + '<table class="tmcc"><tr><th>' + TR('Kanal') + '</th><th>CCRx</th><th>Flag</th><th>Interrupt</th><th>' + TR('Treffer') + '</th></tr>';
      t.ccr.forEach((v, i) => {
        h += '<tr><td>CC' + (i + 1) + (t.ccOutput[i] ? '' : ' ' + TR('(Eingang)')) + '</td><td>' + tmFmt(t.ccrActive[i]) + '</td><td>' + ((t.sr >> (i + 1)) & 1) + '</td><td>' + (((t.dier >> (i + 1)) & 1) ? TR('ein|Schalter') : TR('aus')) + '</td><td>' + tmFmt(t.ccOutput[i] ? t.ccMatches[i] : t.captures[i]) + '</td></tr>';
      });
      h += '</table>';
      if (t.ccOutput.some((o) => !o)) h += '<p class="hint">' + TR('Eingang (Input Capture): Eine Flanke am Pin speichert CNT in CCRx und setzt CCxIF.') + '</p>';
      cc.innerHTML = h;
    } else if (cc.innerHTML) cc.innerHTML = '';
  }
  $('tm-sel').onchange = (e) => { tmName = e.target.value; saveState({ tmName: tmName }); tmPrevName = ''; if (lastSnap) timerUpdate(lastSnap); };
  $('tm-slow').onchange = (e) => { $('speed').value = e.target.value; post('speed', e.target.value); };

  // ---------- Rechner ----------
  const TM_MAX = 65536;
  function tmSolve(fclk, N) {
    // N = Takte pro Periode. Liefert Lösungen { psc, arr, n, kind }.
    const out = [];
    if (!(N >= 1)) return out;
    const n0 = Math.round(N);
    const exact = Math.abs(N - n0) < 1e-9 * Math.max(1, N);
    if (exact && n0 <= TM_MAX * TM_MAX) {
      // runde Zähltakte: zuerst Zehnerpotenzen (1 kHz → 1 Schritt = 1 ms), höchstens drei; sonst 2·10^k bzw. 5·10^k
      const fits = (fc) => {
        const d = fclk / fc;
        if (Math.abs(d - Math.round(d)) > 1e-9) return 0;
        const di = Math.round(d);
        return di >= 1 && di <= TM_MAX && n0 % di === 0 && n0 / di <= TM_MAX ? di : 0;
      };
      for (let e = 9; e >= -3 && out.length < 3; e--) {
        const di = fits(Math.pow(10, e));
        if (di) out.push({ psc: di - 1, arr: n0 / di - 1, kind: TR('runder Zähltakt') });
      }
      for (let e = 9; e >= -3 && !out.length; e--) {
        for (const m of [5, 2]) { const di = fits(m * Math.pow(10, e)); if (di && !out.length) out.push({ psc: di - 1, arr: n0 / di - 1, kind: TR('runder Zähltakt') }); }
      }
      for (let d = Math.max(1, Math.ceil(n0 / TM_MAX)); d <= TM_MAX; d++) {
        if (n0 % d === 0) {
          if (!out.some((o) => o.psc === d - 1)) out.push({ psc: d - 1, arr: n0 / d - 1, kind: TR('feinste Auflösung') });
          break;
        }
      }
    }
    if (!out.length) {
      const d = Math.max(1, Math.ceil(N / TM_MAX));
      if (d > TM_MAX) return out;
      const a = Math.min(TM_MAX, Math.max(1, Math.round(N / d)));
      out.push({ psc: d - 1, arr: a - 1, kind: TR('nächstgelegen (nicht exakt)') });
      // zweiter Versuch: größerer Vorteiler mit kleinerem Fehler
      let best = null;
      for (let dd = d; dd <= Math.min(TM_MAX, d + 4000); dd++) {
        const aa = Math.round(N / dd);
        if (aa < 1 || aa > TM_MAX) continue;
        const err = Math.abs(dd * aa - N);
        if (!best || err < best.err) best = { err: err, psc: dd - 1, arr: aa - 1 };
        if (err === 0) break;
      }
      if (best && best.psc !== d - 1 && best.err < Math.abs(d * a - N)) out.push({ psc: best.psc, arr: best.arr, kind: TR('kleinste Abweichung') });
    }
    return out;
  }
  function tmCalcHtml(fclk, N, wantT) {
    if (!(fclk > 0)) return '<p class="tmerr">' + TR('Bitte einen Timertakt größer 0 eingeben.') + '</p>';
    if (!(N > 0)) return '<p class="tmerr">' + TR('Bitte einen Wert größer 0 eingeben.') + '</p>';
    if (N < 1) return '<p class="tmerr">' + TR('Zu kurz: Eine Periode muss mindestens einen Timertakt ({0}) dauern.', tmSec(1 / fclk)) + '</p>';
    if (N > TM_MAX * TM_MAX) return '<p class="tmerr">' + TR('Zu lang: Mit 16-Bit-PSC und -ARR sind höchstens 65 536 · 65 536 Takte möglich, also {0} bei {1}.', tmSec(TM_MAX * TM_MAX / fclk), tmHz(fclk)) + '</p>';
    const sol = tmSolve(fclk, N);
    // Angezeigt werden die Werte für STM32duino (HardwareTimer): Vorteiler = PSC + 1, Überlauf = ARR + 1.
    // setPrescaleFactor() und setOverflow() ziehen selbst 1 ab (seit 0.14.1, Wunsch Nutzer). Schreibweise wie in den Sketchen.
    let h = '<div class="tmform"><div class="n">' + TR('Takte pro Periode: N = {0} = {1} = Vorteiler · Überlauf', wantT ? 'f_TIM · T' : 'f_TIM / f', tmFmt(N, 3)) + '</div></div>';
    h += '<table class="tmres"><tr><th>' + TR('Variante') + '</th><th>' + TR('Vorteiler') + '<br><span class="hint">setPrescaleFactor</span></th><th>' + TR('Überlauf|Wert') + '<br><span class="hint">setOverflow</span></th><th>' + TR('Zähltakt|Spalte') + '</th><th>' + TR('Ergebnis') + '</th></tr>';
    sol.forEach((o) => {
      const n = (o.psc + 1) * (o.arr + 1);
      const T = n / fclk;
      const dev = (n - N) / N * 100;
      h += '<tr><td>' + o.kind + '</td><td class="m">' + tmFmt(o.psc + 1) + '</td><td class="m">' + tmFmt(o.arr + 1) + '</td><td>' + tmHz(fclk / (o.psc + 1)) +
        '<br><span class="hint">' + TR('1 Schritt = {0}', tmSec((o.psc + 1) / fclk)) + '</span></td><td>' + (wantT ? tmSec(T) : tmHz(1 / T)) +
        (Math.abs(dev) > 1e-9 ? '<br><span class="tmerr">' + TR('Abweichung {0} %', tmFmt(dev, 5)) + '</span>' : '<br><span class="hint">' + TR('exakt') + '</span>') + '</td></tr>';
    });
    h += '</table>';
    if (sol.length) {
      const o = sol[0];
      const tim = ($('tm-sel') && $('tm-sel').value) || 'TIM3';
      h += '<div class="tmcode">// ' + TR('Variante aus der ersten Zeile (STM32duino)') + '\nHardwareTimer timer(' + tim + ');\n\nvoid setup() {\n  timer.setPrescaleFactor(' + (o.psc + 1) + ');   // ' + tmHz(fclk) + ' / ' + tmFmt(o.psc + 1) + ' = ' + tmHz(fclk / (o.psc + 1)) + '\n  timer.setOverflow(' + (o.arr + 1) + ');   // ' + TR('{0} Schritte', tmFmt(o.arr + 1)) + ' = ' + (wantT ? tmSec((o.psc + 1) * (o.arr + 1) / fclk) : tmHz(fclk / ((o.psc + 1) * (o.arr + 1)))) + '\n  timer.attachInterrupt(isr_meineISR);\n  timer.resume();\n}</div>';
      h += '<p class="hint">' + TR('STM32duino zieht selbst 1 ab: Im Blockschaltbild oben stehen deshalb PSC = {0} und ARR = {1}.', tmFmt(o.psc), tmFmt(o.arr)) + '</p>';
    }
    return h;
  }
  function tmCalc() {
    const c1 = Number($('tc-clk1').value) * 1e6, t = Number($('tc-t').value) * Number($('tc-tu').value);
    $('tc-out1').innerHTML = tmCalcHtml(c1, c1 * t, true);
    const c2 = Number($('tc-clk2').value) * 1e6, f = Number($('tc-f').value) * Number($('tc-fu').value);
    $('tc-out2').innerHTML = tmCalcHtml(c2, f > 0 ? c2 / f : NaN, false);
  }
  ['tc-clk1', 'tc-t', 'tc-tu', 'tc-clk2', 'tc-f', 'tc-fu'].forEach((id) => { $(id).oninput = tmCalc; $(id).onchange = tmCalc; });
  tmCalc();
`;
