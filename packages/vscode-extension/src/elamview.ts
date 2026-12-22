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
  /* ---- Startseite (seit 0.24.0): Elam in der Werkstatt ---- */
  .startpage { --o: #475569; --box: #2b3340; --glass: #1b2433; --lab: #b9c6da; --ttl: #f4f7fc; --fl1: #2d3b52; --fl2: #222b3a; --fll: #3b4c68; --sw: #141b28; --swl: #3b4c68; --swon: #3a4a66; --swt: #aab7cb; --swton: #fff;
    --bub: #f4f7fc; --bubt: #1d2736; --arm: #f1f5f9;
    container-type: inline-size; position: relative; isolation: isolate; overflow: hidden; box-sizing: border-box; padding: 26px 18px 34px;
    flex: 1 0 auto; display: flex; flex-direction: column; align-items: center;
    background: radial-gradient(75% 75% at 50% 42%, #27364f 0, #1f2838 60%, #1b1f28 100%); color: var(--ttl); }
  body.vscode-light .startpage, body.vscode-high-contrast-light .startpage { --o: #64748b; --glass: #fff; --lab: #42526b; --ttl: #1d2736; --fl1: #d3dfee; --fl2: #e3ebf5; --fll: #b4c5da; --sw: #fff; --swl: #b9c7d9; --swon: #dbe7f7; --swt: #4b5b73; --swton: #14233a;
    --bub: #fff; --arm: #fff; background: radial-gradient(75% 75% at 50% 42%, #fff 0, #eef4fc 60%, #e2ebf7 100%); }
  /* Die Werkstatt füllt den ganzen Bereich; der Urheberhinweis steht auf ihrem Boden */
  body:has(#main.on-start) { padding-bottom: 0; display: flex; flex-direction: column; }
  body:has(#main.on-start) .shell { flex: 1 0 auto; align-items: stretch; } body:has(#main.on-start) nav.side { min-height: 0; }
  #main.on-start { padding: 0; display: flex; flex-direction: column; } #main.on-start > #tab-start { flex: 1 0 auto; display: flex; flex-direction: column; }
  body:has(#main.on-start) .credit { z-index: 1; opacity: .7; }
  body.vscode-dark:has(#main.on-start) .credit, body.vscode-high-contrast:has(#main.on-start) .credit { color: #b9c6da; }
  .startpage h3 { margin: 0 0 18px; font-size: 32px; line-height: 1.15; font-weight: 700; text-align: center; }
  .startpage #st-go { margin-top: 16px; padding: 11px 44px; border: 0; border-radius: 25px; font-size: 17px; font-weight: 700; background: #0a6fe0; color: #fff; }
  .startpage #st-go:hover { background: #0a62c4; }
  .startpage button:focus-visible { outline: 2px solid var(--vscode-focusBorder, #4aa3ff); outline-offset: 3px; }
  .toolsw { display: inline-flex; padding: 3px; border-radius: 21px; background: var(--sw); border: 1px solid var(--swl); }
  .toolsw > input { position: absolute; opacity: 0; pointer-events: none; }
  .toolsw > label { display: inline-flex; align-items: center; gap: 7px; padding: 6px 15px 6px 8px; border-radius: 18px; cursor: pointer; font-size: 15px; font-weight: 600; color: var(--swt); user-select: none; white-space: nowrap; }
  .toolsw > input:checked + label { background: var(--swon); color: var(--swton); }
  .toolsw > input:focus-visible + label { outline: 2px solid var(--vscode-focusBorder, #4aa3ff); outline-offset: 1px; }
  .toolsw .tico { display: inline-grid; place-items: center; width: 20px; height: 20px; border-radius: 50%; font-size: 12px; font-weight: 700; color: #fff; }
  .toolsw .tico.pio { background: #f5822a; } .toolsw .tico.ard { background: #00979d; font-size: 14px; }
  /* Szene: Breiten im Verhältnis der Zeichnungen, damit alle denselben Maßstab haben */
  .stscene { position: relative; display: flex; align-items: flex-end; justify-content: center; gap: 1.2%; width: 100%; margin-top: auto; padding-top: 22px;
    max-width: clamp(560px, calc((100vh - 372px) * 2.72), 1500px); }
  .stscene::before { content: ''; flex: 34 1 0; }   /* Ausgleich, damit Elam mittig unter der Überschrift steht */
  .stscene > * { min-width: 0; box-sizing: border-box; }
  .stscene svg { display: block; width: 100%; height: auto; overflow: visible; }
  .stthing { display: flex; flex-direction: column; background: none; border: 0; padding: 0; color: var(--lab); border-radius: 12px; cursor: pointer; font: inherit; }
  .startpage .stthing:hover { background: none; color: var(--ttl); }
  .stthing > span { height: 34px; line-height: 34px; font-size: 15px; font-weight: 600; white-space: nowrap; align-self: center; }
  .stthing > svg { transition: transform .16s ease-out; transform-origin: 50% 100%; }
  .stthing:hover > svg, .stthing:focus-visible > svg { transform: scale(1.05); }
  @media (prefers-reduced-motion: reduce) { .stthing > svg { transition: none; } }
  .stthing.t-ampel { flex: 130 1 0; } .stthing.t-tank { flex: 190 1 0; } .stthing.t-schranke { flex: 190 1 0; } .stthing.t-matrix { flex: 160 1 0; }
  .stelam { position: relative; flex: 393 1 0; padding-bottom: 26px; }
  .stfloor { position: absolute; z-index: -1; left: 50%; bottom: -1400px; width: 3200px; height: calc(1400px + 26px + 17cqw); max-height: 1520px; margin-left: -1600px; border-radius: 50% 50% 0 0 / 70px 70px 0 0;
    background: linear-gradient(var(--fl1) 0, var(--fl2) 190px); border-top: 2px solid var(--fll); }
  .startpage .s-o { stroke: var(--o); } .startpage .f-o { fill: var(--o); } .startpage .f-box { fill: var(--box); } .startpage .f-glass { fill: var(--glass); } .startpage .f-arm { fill: var(--arm); }
  /* Sprechblase mit den drei Schritten: rechts oben neben dem Kopf, über der zeigenden Hand; schmal über Elam */
  .stbub { position: absolute; z-index: 2; left: 86%; bottom: 84%; width: max-content; max-width: min(340px, 34cqw); box-sizing: border-box; padding: 12px 18px 12px 12px; border-radius: 16px;
    background: var(--bub); color: var(--bubt); font-size: 14.5px; line-height: 1.45; box-shadow: 0 8px 26px rgba(0,0,0,.28); }
  .stbub::before { content: ''; position: absolute; left: 14px; bottom: -13px; border: 9px solid transparent; border-top: 14px solid var(--bub); border-bottom: 0; }
  .stbub ol { margin: 0; padding-left: 24px; } .stbub li + li { margin-top: 5px; }
  .startpage:not(.ard) .tl-ard, .startpage.ard .tl-pio { display: none; }
  @container (max-width: 640px) {
    .startpage h3 { font-size: 26px; }
    .stscene { flex-wrap: wrap; max-width: 430px; gap: 0 7%; margin-top: 0; }
    .stscene::before { display: none; }
    .stelam { order: -1; flex: 0 0 100%; padding: 0 16% 18px; }
    .stthing.t-ampel, .stthing.t-tank, .stthing.t-schranke, .stthing.t-matrix { flex: 0 0 auto; }
    .stthing.t-ampel { width: 24%; margin-right: 11%; } .stthing.t-tank { width: 35%; } .stthing.t-schranke { width: 35%; } .stthing.t-matrix { width: 29.5%; margin-left: 5%; }
    .stfloor { height: calc(1400px + 18px + 9cqw); }
    .stbub { position: relative; left: auto; bottom: auto; width: auto; max-width: none; margin: 0 -20% 22px; }
    .stbub::before { left: 50%; margin-left: -9px; }
  }
  .kbd { font-family: var(--vscode-editor-font-family, monospace); font-size: .85em; padding: 0 5px; border-radius: 4px;
    border: 1px solid var(--vscode-panel-border, #444); opacity: .85; white-space: nowrap; }
  .fwsrc { display: inline-block; font-size: .85em; font-weight: 600; padding: 0 8px; border-radius: 9px; margin-right: 8px; color: #fff; opacity: 1; }
  .fwsrc.pio { background: #f5822a; } .fwsrc.ard { background: #00979d; } .fwsrc.sol { background: #6b5bd2; } .fwsrc.own { background: #6b7487; }
`;

// Werkstatt (seit 0.24.0, Entwurf 3 vom Nutzer freigegeben 22.12.2026): Ampel, Wassertank, Schranke und LED-Matrix
// im selben Maßstab; Unterkante der Zeichnungen gemeinsam bei y = 655. Farben, die im hellen Design wechseln, als Klassen.
const shade = (x: number, y: number, r: number): string => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${(r * 0.13).toFixed(1)}" fill="#0b0f16" opacity=".28"/>`;
const T_AMPEL = `<svg viewBox="55 345 130 310" aria-hidden="true"><defs><radialGradient id="st-gl"><stop offset=".45" stop-color="#34d399" stop-opacity=".6"/><stop offset="1" stop-color="#34d399" stop-opacity="0"/></radialGradient></defs>`
  + shade(120, 640, 60) + `<rect class="f-o" x="114" y="520" width="12" height="118" rx="5"/><rect class="f-box s-o" x="82" y="350" width="76" height="184" rx="22" stroke-width="5"/>`
  + `<circle cx="120" cy="388" r="20" fill="#5a2a30"/><circle cx="120" cy="442" r="20" fill="#574a22"/><circle cx="120" cy="496" r="44" fill="url(#st-gl)"/><circle cx="120" cy="496" r="20" fill="#34d399"/></svg>`;
const T_TANK = `<svg viewBox="222 430 190 225" aria-hidden="true">` + shade(305, 642, 72)
  + `<path class="f-glass s-o" d="M247,476 V620 Q247,638 265,638 H345 Q363,638 363,620 V476" stroke-width="6" stroke-linecap="round"/>`
  + `<path d="M251,548 q18,-12 36,0 t36,0 t36,0 V618 Q359,634 343,634 H267 Q251,634 251,618 Z" fill="#3b9bff"/>`
  + `<path class="s-o" d="M325,440 H393 V640" fill="none" stroke-width="11" stroke-linejoin="round"/><path class="s-o" d="M325,436 v24" stroke-width="11"/>`
  + `<path d="M325,470 v68" stroke="#7cc0ff" stroke-width="6" stroke-linecap="round"/><circle cx="279" cy="590" r="6" fill="#8ccaff"/><circle cx="299" cy="608" r="4" fill="#8ccaff"/></svg>`;
const T_SCHRANKE = `<svg viewBox="730 405 190 250" aria-hidden="true">` + shade(806, 642, 70)
  + `<rect x="780" y="560" width="52" height="80" rx="10" fill="#3a7be0" stroke="#24509b" stroke-width="4"/><g transform="rotate(-58 806 566)"><rect class="f-arm s-o" x="788" y="556" width="198" height="19" rx="9.5" stroke-width="1"/>`
  + [0, 1, 2, 3].map((i) => `<rect x="${828 + i * 42}" y="556" width="22" height="19" fill="#ef4444"/>`).join('') + `</g><circle class="s-o" cx="806" cy="566" r="15" fill="#e2e8f0" stroke-width="4"/></svg>`;
const HERZ = [0, 0x66, 0xff, 0xff, 0x7e, 0x3c, 0x18, 0];
const T_MATRIX = `<svg viewBox="905 465 160 190" aria-hidden="true">` + shade(985, 642, 72)
  + `<rect x="917" y="470" width="136" height="136" rx="14" fill="#1d4fa8"/><rect x="925" y="478" width="120" height="120" rx="8" fill="#14171d"/><path d="M951,606 v32 M1019,606 v32" stroke="#d99a2b" stroke-width="9" stroke-linecap="round"/>`
  + HERZ.map((z, r) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => `<circle cx="${936 + k * 14}" cy="${489 + r * 14}" r="5.2" fill="${z >> (7 - k) & 1 ? '#ff5148' : '#2b3038'}"/>`).join('')).join('') + `</svg>`;
/** Elam ohne Leerraum am Rand, gleicher Maßstab wie die anderen Teile */
const ELAM_START = ELAM_SVG.replace('viewBox="0 0 300 285"', 'viewBox="12 15 280 266"').replace('>', `>` + shade(146, 274, 78));
const thing = (cls: string, go: string, label: string, svg: string): string => `<button type="button" class="stthing ${cls}" data-go="${go}">${svg}<span>${label}</span></button>`;

export const START_HTML = `<section id="tab-start" hidden>
<div class="startpage" id="st-page">
  <h3>Hallo, ich bin Elam!</h3>
  <div class="toolsw" role="radiogroup" aria-label="Womit baust du dein Programm?">
    <input type="radio" name="st-tool" id="st-tool-pio" checked><label for="st-tool-pio"><span class="tico pio">🐜</span>PlatformIO</label>
    <input type="radio" name="st-tool" id="st-tool-ard"><label for="st-tool-ard"><span class="tico ard">∞</span>Arduino IDE</label>
  </div>
  <button type="button" id="st-go" aria-expanded="false" aria-controls="st-bub">Los geht’s</button>
  <div class="stscene">
    ${thing('t-ampel', 'ampel', 'Ampel', T_AMPEL)}
    ${thing('t-tank', 'wassertank', 'Wassertank', T_TANK)}
    <div class="stelam"><div class="stfloor"></div>
      <div class="stbub" id="st-bub" role="status" hidden>
        <ol class="tl-pio">
          <li>Arbeitsvorlage öffnen und mit <b>✓ Build</b> bauen.</li>
          <li>Oben eine <b>Lernsituation</b> wählen.</li>
          <li><b>▶ Start</b> drücken.</li>
        </ol>
        <ol class="tl-ard">
          <li>Board <b>Nucleo-64 / Nucleo C031C6</b> wählen.</li>
          <li><b title="Strg+Alt+S">Sketch → Kompilierte Binärdatei exportieren</b>, Ordner in VS Code öffnen.</li>
          <li><b>Lernsituation</b> wählen, <b>▶ Start</b> drücken.</li>
        </ol>
      </div>
      ${ELAM_START}</div>
    ${thing('t-schranke', 'servo-schranke', 'Schranke', T_SCHRANKE)}
    ${thing('t-matrix', 'aufbau', 'Versuchsaufbau', T_MATRIX)}
  </div>
</div>
</section>`;
