// Machinula – Startseite mit Maskottchen „Machinula“ (seit 0.13.3).
// Figur: eigener Entwurf (Entwurf 2, vom Nutzer abgenommen 29.11.2026; ohne Aufschrift und ohne Namen darunter,
// Wunsch Nutzer 29.11.2026). Kopf = LQFP48-Gehäuse wie in chipview.ts,
// Arme/Beine direkt aus dem Gehäuse, Hände in Steckerform (eigene Gruppe .machinula-hand, austauschbar).
// CSP: nur Klassen, keine style-Attribute; statisches SVG, keine Animation.

/** Ein goldener Stecker als Hand. Zeigt in Richtung +x (Kontaktstifte vorn); Drehung über das umgebende <g>. */
function hand(x: number, y: number, deg: number, id: string): string {
  return `<g class="machinula-hand" id="${id}" transform="translate(${x} ${y}) rotate(${deg})">`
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

/** Machinula als SVG. Blick und rechter Arm zeigen nach rechts (zum Menü). */
export const MACHINULA_SVG = `<svg class="machinula" viewBox="0 0 300 285" role="img" aria-label="Machinula, das Maskottchen">`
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
  + hand(40, 206, 95, 'machinula-hand-l')
  + hand(268, 98, -35, 'machinula-hand-r')
  + `</svg>`;

/** Kleines Gehäuse-Symbol für die Kopfzeile. */
export const MACHINULA_ICON = `<svg class="machinula-icon" viewBox="0 0 24 24" aria-hidden="true">`
  + [5, 9, 13, 17].map((a) => `<rect class="ep" x="${a}" y="0.5" width="2" height="3"/><rect class="ep" x="${a}" y="20.5" width="2" height="3"/>`
    + `<rect class="ep" x="0.5" y="${a}" width="3" height="2"/><rect class="ep" x="20.5" y="${a}" width="3" height="2"/>`).join('')
  + `<rect class="ebody" x="3.5" y="3.5" width="17" height="17" rx="2"/><circle class="epin1" cx="7" cy="7" r="1.3"/></svg>`;

export const MACHINULA_CSS = `
  .brand { display: flex; align-items: center; gap: 8px; }
  .brand .machinula-icon { width: 22px; height: 22px; flex: none; }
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
  svg.machinula-icon .ebody { stroke-width: 1.2; }
  svg.machinula-icon .epin1 { fill: #8b97ab; }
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
  /* ---- Startseite (seit 0.24.0): Machinula in der Werkstatt ---- */
  .startpage { --ttl: #f4f7fc; --fl1: #2d3b52; --fl2: #222b3a; --fll: #3b4c68; --sw: #141b28; --swl: #3b4c68; --swon: #3a4a66; --swt: #aab7cb; --swton: #fff;
    --bub: #f4f7fc; --bubt: #1d2736;
    container-type: inline-size; position: relative; isolation: isolate; overflow: hidden; box-sizing: border-box; padding: 26px 18px 34px;
    flex: 1 0 auto; display: flex; flex-direction: column; align-items: center;
    background: radial-gradient(75% 75% at 50% 42%, #27364f 0, #1f2838 60%, #1b1f28 100%); color: var(--ttl); }
  body.vscode-light .startpage, body.vscode-high-contrast-light .startpage { --ttl: #1d2736; --fl1: #d3dfee; --fl2: #e3ebf5; --fll: #b4c5da; --sw: #fff; --swl: #b9c7d9; --swon: #dbe7f7; --swt: #4b5b73; --swton: #14233a;
    --bub: #fff; background: radial-gradient(75% 75% at 50% 42%, #fff 0, #eef4fc 60%, #e2ebf7 100%); }
  /* Die Werkstatt füllt den ganzen Bereich; der Urheberhinweis steht auf ihrem Boden */
  body:has(#main.on-start) { padding-bottom: 0; display: flex; flex-direction: column; }
  body:has(#main.on-start) .shell { flex: 1 0 auto; align-items: stretch; } body:has(#main.on-start) nav.side { min-height: 0; }
  #main.on-start { padding: 0; display: flex; flex-direction: column; } #main.on-start > #tab-start { flex: 1 0 auto; display: flex; flex-direction: column; }
  body:has(#main.on-start) .credit { z-index: 1; opacity: .8; }
  body.vscode-dark:has(#main.on-start) .credit, body.vscode-high-contrast:has(#main.on-start) .credit { color: #b9c6da; }
  .startpage h3 { margin: 0 0 18px; font-size: 32px; line-height: 1.15; font-weight: 700; text-align: center; }
  .startpage #st-go { margin-top: 16px; padding: 11px 44px; border: 0; border-radius: 25px; font-size: 17px; font-weight: 700; background: #0a6fe0; color: #fff; }
  .startpage #st-go:hover { background: #0a62c4; }
  .startpage button:focus-visible { outline: 2px solid var(--vscode-focusBorder, #4aa3ff); outline-offset: 3px; }
  .toolsw { display: inline-flex; flex-wrap: wrap; justify-content: center; max-width: 100%; box-sizing: border-box; padding: 3px; border-radius: 21px; background: var(--sw); border: 1px solid var(--swl); }
  .toolsw > input { position: absolute; opacity: 0; pointer-events: none; }
  .toolsw > label { display: inline-flex; align-items: center; gap: 7px; padding: 6px 15px 6px 8px; border-radius: 18px; cursor: pointer; font-size: 15px; font-weight: 600; color: var(--swt); user-select: none; white-space: nowrap; }
  .toolsw > input:checked + label { background: var(--swon); color: var(--swton); }
  .toolsw > input:focus-visible + label { outline: 2px solid var(--vscode-focusBorder, #4aa3ff); outline-offset: 1px; }
  .toolsw .tico { display: inline-grid; place-items: center; width: 20px; height: 20px; border-radius: 50%; font-size: 12px; font-weight: 700; color: #fff; }
  .toolsw .tico.pio { background: #f5822a; } .toolsw .tico.ard { background: #00979d; font-size: 14px; }
  /* Szene: Machinula zwischen zwei gleich großen Tafeln */
  .stscene { position: relative; display: flex; align-items: flex-end; justify-content: center; gap: 7%; width: 100%; margin-top: auto; padding-top: 22px;
    --w: min(100cqw, clamp(420px, (100vh - 372px) * 2.05, 1120px)); max-width: var(--w); }
  .stscene > * { min-width: 0; box-sizing: border-box; }
  .stscene svg { display: block; width: 100%; height: auto; overflow: visible; }
  .stthing { flex: 128 1 0; background: none; border: 0; padding: 0 0 26px; border-radius: 12px; cursor: pointer; }
  .startpage .stthing:hover { background: none; }
  .stthing > svg { transition: transform .16s ease-out; transform-origin: 50% 100%; }
  .stthing:hover > svg, .stthing:focus-visible > svg { transform: scale(1.05); }
  @media (prefers-reduced-motion: reduce) { .stthing > svg { transition: none; } }
  .stmachinula { position: relative; left: 1.2%; flex: 393 1 0; padding-bottom: 26px; }
  .stfloor { position: absolute; z-index: -1; left: 50%; bottom: -1400px; width: 3200px; height: calc(1400px + 26px + 17cqw); max-height: 1520px; margin-left: -1600px; border-radius: 50% 50% 0 0 / 70px 70px 0 0;
    background: linear-gradient(var(--fl1) 0, var(--fl2) 190px); border-top: 2px solid var(--fll); }
  .startpage .ston { fill: #5eead4; } .startpage .stoff { fill: #3d4860; }
  /* Sprechblase mit den drei Schritten: rechts oben neben dem Kopf, über der zeigenden Hand; schmal über Machinula */
  .stbub { position: absolute; z-index: 2; left: 94%; bottom: 84%; width: max-content; max-width: min(340px, 50cqw - var(--w) * .232 - 4px); box-sizing: border-box; padding: 12px 18px 12px 12px; border-radius: 16px;
    background: var(--bub); color: var(--bubt); font-size: 14.5px; line-height: 1.45; box-shadow: 0 8px 26px rgba(0,0,0,.28); }
  .stbub::before { content: ''; position: absolute; left: 14px; bottom: -13px; border: 9px solid transparent; border-top: 14px solid var(--bub); border-bottom: 0; }
  .stbub ol { margin: 0; padding-left: 24px; } .stbub li + li { margin-top: 5px; }
  .startpage:not(.ard) .tl-ard, .startpage.ard .tl-pio { display: none; }
  @container (max-width: 860px) {
    .startpage h3 { font-size: 26px; }
    .stscene { gap: 3%; margin-top: 0; }
    .stfloor { height: calc(1400px + 26px + 11cqw); }
    .stbub { position: relative; left: 50%; bottom: auto; width: min(360px, 100cqw); max-width: none; transform: translateX(-50%); margin: 0 0 22px; }
    .stbub::before { left: 50%; margin-left: -9px; }
  }
  .kbd { font-family: var(--vscode-editor-font-family, monospace); font-size: .85em; padding: 0 5px; border-radius: 4px;
    border: 1px solid var(--vscode-panel-border, #444); opacity: .85; white-space: nowrap; }
  .fwsrc { display: inline-block; font-size: .85em; font-weight: 600; padding: 0 8px; border-radius: 9px; margin-right: 8px; color: #fff; opacity: 1; }
  .fwsrc.pio { background: #f5822a; } .fwsrc.ard { background: #00979d; } .fwsrc.sol { background: #6b5bd2; } .fwsrc.own { background: #6b7487; }
`;

// Werkstatt (seit 0.24.0): Machinula zwischen zwei Tafeln ohne Beschriftung, die wie die Figur gebaut sind (Gehäuse, goldene Beine,
// Farbe des Lächelns): links die Ampel, rechts die LED-Matrix für den Versuchsaufbau (Wunsch Nutzer 22.12.2026).
const shade = (x: number, y: number, r: number): string => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${(r * 0.13).toFixed(1)}" fill="#0b0f16" opacity=".28"/>`;
const panel = (inner: string): string => `<svg viewBox="0 0 128 172" aria-hidden="true">` + shade(64, 163, 56)
  + `<path d="M40 124 V160 M88 124 V160" stroke="#d99a2b" stroke-width="7" stroke-linecap="round"/><rect class="ebody" x="3" y="3" width="122" height="122" rx="10"/>` + inner + `</svg>`;
const T_AMPEL = panel([29, 64, 99].map((y, i) => `<circle class="${i === 2 ? 'ston' : 'stoff'}" cx="64" cy="${y}" r="13"/>`).join(''));
const HERZ = [0, 0x66, 0xff, 0xff, 0x7e, 0x3c, 0x18, 0];
const T_MATRIX = panel(HERZ.map((z, r) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => `<circle class="${z >> (7 - k) & 1 ? 'ston' : 'stoff'}" cx="${18.5 + k * 13}" cy="${18.5 + r * 13}" r="4.8"/>`).join('')).join(''));
/** Machinula ohne Leerraum am Rand, gleicher Maßstab wie die anderen Teile */
const MACHINULA_START = MACHINULA_SVG.replace('viewBox="0 0 300 285"', 'viewBox="12 15 280 266"').replace('>', `>` + shade(146, 274, 78));
const thing = (go: string, label: string, svg: string): string => `<button type="button" class="stthing" data-go="${go}" title="${label}" aria-label="${label}">${svg}</button>`;

/** Die drei Schritte in Machinulas Sprechblase */
const STEPS = `        <ol class="tl-pio">
          <li data-i>Arbeitsvorlage öffnen und mit <b>✓ Build</b> bauen.</li>
          <li data-i>Oben eine <b>Lernsituation</b> wählen.</li>
          <li data-i><b>▶ Start</b> drücken.</li>
        </ol>
        <ol class="tl-ard">
          <li data-i>Board <b>Nucleo-64 / Nucleo C031C6</b> wählen.</li>
          <li data-i><b title="Strg+Alt+S">Sketch → Kompilierte Binärdatei exportieren</b>, Ordner in VS Code öffnen.</li>
          <li data-i><b>Lernsituation</b> wählen, <b>▶ Start</b> drücken.</li>
        </ol>
`;
const STEPS_WEB = `        <ol class="tl-pio">
          <li data-i>Arbeitsvorlage öffnen und mit <b>✓ Build</b> bauen.</li>
          <li data-i><b title=".pio/build/…/firmware.elf">firmware.elf</b> ins Fenster ziehen oder über <b>▤</b> laden.</li>
          <li data-i><b>Lernsituation</b> wählen, <b>▶ Start</b> drücken.</li>
        </ol>
        <ol class="tl-ard">
          <li data-i>Board <b>Nucleo-64 / Nucleo C031C6</b> wählen, <b title="Strg+Alt+S">Sketch → Kompilierte Binärdatei exportieren</b>.</li>
          <li data-i><b title="build/…/….ino.elf">.ino.elf</b> ins Fenster ziehen oder über <b>▤</b> laden.</li>
          <li data-i><b>Lernsituation</b> wählen, <b>▶ Start</b> drücken.</li>
        </ol>
`;

const startHtml = (web: boolean): string => `<section id="tab-start" hidden>
<div class="startpage" id="st-page">
  <h3>Hallo, ich bin Machinula!</h3>
  <div class="toolsw" role="radiogroup" aria-label="Womit baust du dein Programm?">
    <input type="radio" name="st-tool" id="st-tool-pio" checked><label for="st-tool-pio"><span class="tico pio">🐜</span>PlatformIO</label>
    <input type="radio" name="st-tool" id="st-tool-ard"><label for="st-tool-ard"><span class="tico ard">∞</span>Arduino IDE</label>
  </div>
  <button type="button" id="st-go" aria-expanded="false" aria-controls="st-bub">Los geht’s</button>
  <div class="stscene">
    ${thing('ampel', 'Ampel', T_AMPEL)}
    <div class="stmachinula"><div class="stfloor"></div>
      <div class="stbub" id="st-bub" role="status" hidden>
${web ? STEPS_WEB : STEPS}      </div>
      ${MACHINULA_START}</div>
    ${thing('aufbau', 'Versuchsaufbau', T_MATRIX)}
  </div>
</div>
</section>`;
export const START_HTML = startHtml(false);
/** Web-Version: Die Firmware wird geladen statt im Projekt gefunden */
export const START_WEB_HTML = startHtml(true);

/** Menü „Programm“: Hinweis an „Anderes Programm laden …“ */
export const LOAD_TITLE = 'Eine andere .elf-Datei laden (sonst findet Machinula firmware.elf bzw. .ino.elf selbst)';
export const LOAD_TITLE_WEB = 'Eine .elf-Datei laden (oder ins Fenster ziehen)';
