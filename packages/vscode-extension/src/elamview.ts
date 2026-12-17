// ELAM – Startseite mit Maskottchen „Elam“ (seit 0.13.3).
// Figur: eigener Entwurf (Entwurf 2, vom Nutzer abgenommen 29.11.2026; ohne Aufschrift und ohne Namen darunter,
// Wunsch Nutzer 29.11.2026). Kopf = LQFP48-Gehäuse wie in chipview.ts,
// Arme/Beine direkt aus dem Gehäuse, Hände in Steckerform (eigene Gruppe .elam-hand, austauschbar).
// CSP: nur Klassen, keine style-Attribute; statisches SVG, keine Animation.

/** Ein goldener Stecker als Hand. Zeigt in Richtung +x (Kontaktstifte vorn); Drehung über das umgebende <g>. */
function hand(x: number, y: number, deg: number, id: string): string {
  return `<g class="elam-hand" id="${id}" transform="translate(${x} ${y}) rotate(${deg})">`
    + `<rect class="eh-body" x="-6" y="-9" width="20" height="18" rx="4"/>`
    + `<rect class="eh-grip" x="-6" y="-9" width="6" height="18" rx="3"/>`
    + `<rect class="eh-pin" x="14" y="-6" width="9" height="3.4" rx="1"/>`
    + `<rect class="eh-pin" x="14" y="2.6" width="9" height="3.4" rx="1"/>`
    + `</g>`;
}

/** 12 Pins je Seite wie LQFP48. */
function pins(): string {
  const out: string[] = [];
  const x0 = 70, y0 = 30, size = 150, pitch = size / 13;
  for (let i = 1; i <= 12; i++) {
    const a = x0 + i * pitch - 2.5;
    out.push(`<rect class="ep" x="${a.toFixed(1)}" y="${y0 - 9}" width="5" height="9"/>`);          // oben
    out.push(`<rect class="ep" x="${a.toFixed(1)}" y="${y0 + size}" width="5" height="9"/>`);       // unten
    const b = y0 + i * pitch - 2.5;
    out.push(`<rect class="ep" x="${x0 - 9}" y="${b.toFixed(1)}" width="9" height="5"/>`);          // links
    out.push(`<rect class="ep" x="${x0 + size}" y="${b.toFixed(1)}" width="9" height="5"/>`);       // rechts
  }
  return out.join('');
}

/** Elam als SVG. Blick und rechter Arm zeigen nach rechts (zum Menü). */
export const ELAM_SVG = `<svg class="elam" viewBox="0 0 300 285" role="img" aria-label="Elam, das Maskottchen">`
  // Beine (hinter dem Gehäuse)
  + `<path class="elimb" d="M118 186 L112 262"/><path class="elimb" d="M172 186 L178 262"/>`
  + `<ellipse class="eshoe" cx="104" cy="268" rx="20" ry="9"/><ellipse class="eshoe" cx="186" cy="268" rx="20" ry="9"/>`
  // Arme: links hängt locker, rechts zeigt hoch zum Menü
  + `<path class="elimb" d="M64 128 Q42 160 40 200"/>`
  + `<path class="elimb" d="M226 122 Q250 116 266 100"/>`
  // Gehäuse
  + pins()
  + `<rect class="ebody" x="70" y="30" width="150" height="150" rx="10"/>`
  + `<rect class="ebodyin" x="78" y="38" width="134" height="134" rx="7"/>`
  + `<circle class="epin1" cx="90" cy="50" r="4.5"/>`
  // Gesicht: Augen schauen nach rechts oben (Menü)
  + `<circle class="eeye" cx="122" cy="100" r="17"/><circle class="eeye" cx="170" cy="100" r="17"/>`
  + `<circle class="epupil" cx="129" cy="96" r="7.5"/><circle class="epupil" cx="177" cy="96" r="7.5"/>`
  + `<circle class="eglint" cx="131.5" cy="93" r="2.2"/><circle class="eglint" cx="179.5" cy="93" r="2.2"/>`
  + `<ellipse class="echeek" cx="104" cy="134" rx="9" ry="5.5"/><ellipse class="echeek" cx="188" cy="134" rx="9" ry="5.5"/>`
  + `<path class="esmile" d="M126 134 Q146 154 166 134"/>`
  // Hände (eigene Gruppen, austauschbar)
  + hand(40, 206, 95, 'elam-hand-l')
  + hand(268, 98, -35, 'elam-hand-r')
  + `</svg>`;

/** Kleines Gehäuse-Symbol für die Kopfzeile. */
export const ELAM_ICON = `<svg class="elam-icon" viewBox="0 0 24 24" aria-hidden="true">`
  + [5, 9, 13, 17].map((a) => `<rect class="ep" x="${a}" y="0.5" width="2" height="3"/><rect class="ep" x="${a}" y="20.5" width="2" height="3"/>`
    + `<rect class="ep" x="0.5" y="${a}" width="3" height="2"/><rect class="ep" x="20.5" y="${a}" width="3" height="2"/>`).join('')
  + `<rect class="ebody" x="3.5" y="3.5" width="17" height="17" rx="2"/><circle class="epin1" cx="7" cy="7" r="1.3"/></svg>`;

export const ELAM_CSS = `
  .brand { display: flex; align-items: center; gap: 8px; }
  .brand .elam-icon { width: 22px; height: 22px; flex: none; }
  .brand h2 { margin: 0; font-weight: 700; font-size: 1.15em; letter-spacing: .06em; }
  .brand .long { opacity: .6; font-size: .92em; }
  /* Urheber/Version unten rechts am Seitenkörper (mind. Fensterhöhe), Platz per padding-bottom reserviert –
     steht nie über Inhalten (position: fixed hätte beim Scrollen verdeckt). */
  body { min-height: 100vh; box-sizing: border-box; position: relative; padding-bottom: 34px; }
  .credit { position: absolute; right: 14px; bottom: 8px; font-size: 11px; opacity: .45; user-select: none; }
  svg .ebody { fill: #2b3240; stroke: #46526b; stroke-width: 3; }
  svg .ebodyin { fill: none; stroke: #3a4458; stroke-width: 1.2; }
  svg .ep { fill: #d99a2b; }
  svg .epin1 { fill: #46526b; }
  svg.elam-icon .ebody { stroke-width: 1.2; }
  svg.elam-icon .epin1 { fill: #8b97ab; }
  svg .elimb { fill: none; stroke: #46526b; stroke-width: 14; stroke-linecap: round; }
  svg .eshoe { fill: #4aa3ff; }
  svg .eeye { fill: #fff; }
  svg .epupil { fill: #1b2230; }
  svg .eglint { fill: #fff; }
  svg .echeek { fill: #ff8fb1; opacity: .55; }
  svg .esmile { fill: none; stroke: #5eead4; stroke-width: 5; stroke-linecap: round; }
  svg .eh-body { fill: #ffd27a; stroke: #d99a2b; stroke-width: 2; }
  svg .eh-grip { fill: #d99a2b; }
  svg .eh-pin { fill: #d99a2b; }
  .startpage { display: flex; flex-wrap: wrap; gap: 8px 28px; align-items: flex-start; max-width: 980px; }
  .startpage .elam { width: 250px; height: auto; flex: none; }
  .startpage .menu { flex: 1 1 380px; min-width: 300px; }
  .startpage h3 { margin: 6px 0 4px; font-size: 1.25em; }
  .startpage .sub { margin: 0 0 12px; opacity: .7; }
  .startpage h4 { margin: 14px 0 6px; font-size: 1em; }
  .startpage ol { margin: 0; padding-left: 22px; line-height: 1.6; }
  .startpage .area { border: 1px solid var(--vscode-panel-border, #444); border-radius: 8px; padding: 8px 12px; margin: 6px 0; }
  .startpage .area b { display: block; margin-bottom: 4px; }
  .startpage .chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 4px 0 2px; }
  .startpage .chips button { padding: 2px 10px; border-radius: 12px; }
  .startpage .small { opacity: .75; font-size: .92em; margin: 4px 0 0; }
  .startpage .stfold { margin: 12px 0 0; border-radius: 8px; }
  .startpage .stfold > h3 { font-size: 1em; margin: 0; }
  .startpage .stfold.open > h3 { margin: 0 0 8px; }
  .startpage .stfold .area:first-of-type { margin-top: 0; }
  .startpage ol.sttips { margin: 0; padding-left: 22px; line-height: 1.5; }
  .startpage ol.sttips li { margin: 0 0 10px; }
  .startpage ol.sttips li > b { display: inline; }
  .startpage ol.sttips .tmcode { margin: 4px 0 2px; }
  .startpage ol.sttips .small { display: block; margin: 2px 0 0; }
  .startpage .go { margin-top: 14px; }
  .toolsw { display: flex; flex-wrap: wrap; gap: 0; }
  .toolsw > input { position: absolute; opacity: 0; pointer-events: none; }
  .toolsw > label { display: inline-flex; align-items: center; gap: 6px; padding: 4px 14px; cursor: pointer;
    border: 1px solid var(--vscode-panel-border, #444); font-size: .95em; user-select: none; }
  .toolsw > label[for="st-tool-pio"] { border-radius: 14px 0 0 14px; }
  .toolsw > label[for="st-tool-ard"] { border-radius: 0 14px 14px 0; border-left: none; }
  .toolsw > input:checked + label { background: var(--vscode-button-background); color: var(--vscode-button-foreground); border-color: var(--vscode-button-background); }
  .toolsw > input:focus-visible + label { outline: 1px solid var(--vscode-focusBorder, #4aa3ff); outline-offset: 2px; }
  .toolsw .tico { display: inline-grid; place-items: center; width: 18px; height: 18px; border-radius: 50%; font-size: 12px; font-weight: 700; }
  .toolsw .tico.pio { background: #f5822a; color: #fff; }
  .toolsw .tico.ard { background: #00979d; color: #fff; font-size: 14px; }
  .toolsw > ol.tl, .toolsw > .tl-note { flex: 0 0 100%; box-sizing: border-box; min-width: 0; }
  .toolsw > ol.tl { margin-top: 8px; }
  .toolsw > .tl-ard, #st-tool-ard:checked ~ .tl-pio { display: none; }
  #st-tool-ard:checked ~ .tl-ard { display: block; }
  .startpage .nw { white-space: nowrap; }
  .kbd { font-family: var(--vscode-editor-font-family, monospace); font-size: .85em; padding: 0 5px; border-radius: 4px;
    border: 1px solid var(--vscode-panel-border, #444); opacity: .85; white-space: nowrap; }
  .stmap { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin: 14px 0 12px; }
  .stmap > div { border: 1px solid var(--vscode-panel-border, #444); border-radius: 8px; padding: 8px 10px; font-size: .92em; line-height: 1.35; }
  .stmap > div b { display: block; margin-bottom: 2px; }
  .stmap > div.k { grid-column: 1 / -1; border-color: var(--vscode-focusBorder, #4aa3ff); background: rgba(74,163,255,.08); }
  .stmap .chips { margin-top: 6px; }
  .stmap > p { grid-column: 1 / -1; margin: 0; }
  @media (max-width: 620px) { .stmap { grid-template-columns: 1fr; } }
  .fwsrc { display: inline-block; font-size: .85em; font-weight: 600; padding: 0 8px; border-radius: 9px; margin-right: 8px; color: #fff; opacity: 1; }
  .fwsrc.pio { background: #f5822a; } .fwsrc.ard { background: #00979d; } .fwsrc.sol { background: #6b5bd2; } .fwsrc.own { background: #6b7487; }
`;

export const START_HTML = `<section id="tab-start" hidden>
<div class="startpage">
  ${ELAM_SVG}
  <div class="menu">
    <h3>Hallo, ich bin Elam!</h3>
    <p class="sub">ELAM ist dein Labor für Automatisierung und Mikrocontroller. Hier läuft dein Programm auf einem
      simulierten NUCLEO-C031C6 – ganz ohne echte Platine.</p>
    <h4>So geht’s</h4>
    <div class="toolsw" role="radiogroup" aria-label="Womit baust du dein Programm?">
      <input type="radio" name="st-tool" id="st-tool-pio" checked><label for="st-tool-pio"><span class="tico pio">🐜</span>PlatformIO</label>
      <input type="radio" name="st-tool" id="st-tool-ard"><label for="st-tool-ard"><span class="tico ard">∞</span>Arduino IDE</label>
      <ol class="tl tl-pio">
        <li>Arbeitsvorlage in VS Code öffnen und mit <b>✓ Build</b> bauen.</li>
        <li>ELAM findet die <code>firmware.elf</code> selbst.</li>
        <li>Oben eine <b>Lernsituation</b> wählen.</li>
        <li><b>▶ Start</b> drücken und beobachten.</li>
      </ol>
      <ol class="tl tl-ard">
        <li>Sketch in der Arduino IDE schreiben. Board: <b>Nucleo-64</b>, Board part number: <b>Nucleo C031C6</b>.</li>
        <li><b>Sketch → Kompilierte Binärdatei exportieren</b> <span class="kbd">Strg+Alt+S</span>.</li>
        <li>Den Sketch-Ordner in VS Code öffnen. ELAM findet die <code>.ino.elf</code> im Ordner <code>build</code> selbst.</li>
        <li>Oben eine <b>Lernsituation</b> wählen und <b>▶ Start</b> drücken.</li>
      </ol>
      <p class="small tl-note">Nach jedem neuen Bauen oder Exportieren lädt ELAM dein Programm automatisch neu – starten musst du es mit <b>▶ Start</b>.
        Liegt die Datei woanders: <b class="nw">Eigenes Programm ▾</b> → <b class="nw">Anderes Programm laden …</b></p>
    </div>
    <!-- seit 0.18.0: Karte der Struktur, gleiche Begriffe wie die Leiste links -->
    <div class="stmap" aria-label="So ist ELAM aufgebaut">
      <div class="k"><b>Lernsituation</b>Oben wählen. Links steht dann ihr Name – dort siehst und bedienst du sie.
        <div class="chips" id="start-groups"></div></div>
      <div><b>∿ Signale</b>Wann welcher Pin HIGH oder LOW ist – auch UART, SPI und I2C.</div>
      <div><b>⌗ Pins</b>Wie jeder Anschluss des Controllers eingestellt ist.</div>
      <div><b>◷ Timer</b>Zähler, Takt, PWM und Interrupts der Timer.</div>
      <p class="small">Ein grüner Punkt in der Leiste zeigt, was deine Lernsituation gerade benutzt. Ein Klick darauf führt hin,
        „‹“ mit dem Namen der Lernsituation wieder zurück. Mit <b>⤢</b> (oder Taste F) zeigst du nur die Lernsituation – gut für den Beamer. <b>Prozessor</b> (Assembler, Codespeicher, Stack, Pipeline)
        ist für Fortgeschrittene, <b>MQTT</b> erscheint bei der Wetterstation.</p>
    </div>
    <div class="tmcard tmfold stfold" data-ifold="st-tips">
      <h3><button type="button" class="tmfb" data-info="st-tips" aria-expanded="false">So läuft dein Sketch gut im Simulator</button></h3>
      <ol class="sttips">
        <li><b>Kurze Pause am Ende von loop().</b> Der Simulator springt über Pausen hinweg – ein Programm, das ohne
          Pause nur Taster abfragt oder misst, läuft bloß mit etwa einem Fünftel der echten Geschwindigkeit.
          <div class="tmcode">void loop() {
  // Taster abfragen, messen, schalten …
  delay(10);   // Abtastzeit 10 ms
}</div>
          <span class="small">Ausnahme: Wenn du das Prellen eines Tasters beobachten willst, frag ohne Pause ab.</span></li>
        <li><b>Warten mit delay() oder millis(), nicht mit Zählschleifen.</b> Eine Zählschleife muss der Simulator Befehl
          für Befehl ausrechnen (über 100-mal langsamer als delay) – und ohne <code>volatile</code> löscht der Compiler sie
          ganz, dann wartet sie überhaupt nicht.
          <div class="tmcode">delay(500);                             // gut
for (long i = 0; i &lt; 100000; i++) { }   // schlecht</div></li>
        <li><b>analogRead() braucht Zeit.</b> Jeder Aufruf dauert etwa 0,3 ms, weil der ADC jedes Mal neu eingerichtet
          wird – also auch hier eine Abtastzeit einbauen.
          <div class="tmcode">int x = analogRead(A0);
delay(20);</div></li>
        <li><b>Serial mit 9600 Baud.</b> Ausgaben erscheinen in der Konsole; gib nicht in jedem Durchlauf ohne Pause aus.
          <div class="tmcode">Serial.begin(9600);   // in setup()</div></li>
        <li><b>Nur die Pins der Lernsituation benutzen.</b> PA2/PA3 (Serial zum PC) und PA13/PA14 (Programmier­anschluss)
          sind belegt. <code>analogWrite</code> erzeugt PWM nur an Timer-Pins, am besten D3, D5, D6, D9, D10, D11.</li>
        <li><b>Servo mit 50 Hz.</b> Bei den üblichen 1 kHz erkennt der Servo keine Pulse.
          <div class="tmcode">analogWriteFrequency(50);   // oder Servo.h benutzen</div></li>
        <li><b>Bauen und laden.</b> <i>PlatformIO:</i> mit der Arbeitsvorlage <code>vorlage-blinkly</code> starten und
          bauen. <i>Arduino IDE:</i> Board „Nucleo-64 / Nucleo C031C6“ wählen und „Kompilierte Binärdatei exportieren“.
          ELAM findet <code>firmware.elf</code> bzw. <code>build/…/Sketch.ino.elf</code> selbst (sonst „Eigenes Programm ▾ → Anderes Programm laden …“)
          und lädt sie nach jedem neuen Bauen automatisch neu (danach ▶ Start drücken).</li>
      </ol>
    </div>
    <button class="go" id="start-go">Los geht’s →</button>
  </div>
</div>
</section>`;
