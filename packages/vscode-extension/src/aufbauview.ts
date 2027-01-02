/**
 * „Eigener Aufbau“ unter „Sketch → Lernsituation“ (seit 0.17.0; Editor seit 0.17.1, alle Bauteile 0.17.2,
 * Beschriftung und Stromfluss 0.17.3, Bausteine 0.17.4).
 *
 * Das Zeichenpaket kommt fertig aus der Erweiterung (`aufbau-art.ts`, Nachricht `aufbau`). Hier wird eingesetzt,
 * nach dem Snapshot (`scene.id === 'aufbau'`) eingefärbt und bedient:
 *  - Lauf: Leitungen in Pegelfarben, Stromfluss (wandernde Punkte, Schalter „Stromfluss zeigen“), LEDs/Segmente
 *    leuchten, Servo dreht, Summer tönt, Relais zieht an, LCD zeigt Text; Taster/Schalter/Poti/LDR/TMP36/Reed und
 *    B1/B2 der Platine sind bedienbar (sceneParam bzw. reset).
 *  - Bearbeiten (nur angehalten): Bibliothek links, Bauteile ziehen, verdrahten (Pin → Knickpunkte → Pin),
 *    auswählen, drehen (R), löschen (Entf), Eigenschaften, Beschriftungen, Rückgängig. Jede Änderung schickt die
 *    ganze Konfiguration als `aufbauSave` an die Erweiterung; sie schreibt die Datei und zeichnet neu.
 *  - „Pins in Sketch übernehmen“ (`aufbauPins`), „Neuer Aufbau“ (`aufbauNew`, Menüeintrag).
 * Seit 0.17.6: Menüleiste mit Symbolen und Kurzbeschreibung beim Überfahren, Zoom (Strg + Mausrad, Lupen, Einpassen)
 * und Verschieben der Ansicht, Bibliothek einklappbar, Drähte nachträglich ändern (Griffe an Knickpunkten, Mitten und
 * Enden), Eigenschaften im Kontextmenü (Rechtsklick), Bedienhilfe und „Pins live“ einklappbar im Beschreibungsfeld.
 * Das Skript darf weder Backticks noch Dollar-Klammer-Ausdrücke enthalten (Template-String in webview.ts).
 */
export const AUFBAU_CSS = String.raw`
  /* seit 0.20.0 randlos: kein Rahmen, kein Schatten, keine Einrückung (wirkte schwebend) */
  .stage.aufbau { max-width: 1500px; padding: 0; border: 0; border-radius: 0; box-shadow: none; background: transparent; display: grid; grid-template-columns: auto minmax(0, 1fr); grid-template-areas: "tb tb" "lib st"; gap: 6px 8px; align-items: start; }
  .stage.aufbau svg { max-height: none; max-width: none; margin: 0; }
  .stage.aufbau #stage { grid-area: st; min-width: 0; overflow: auto; height: calc(100vh - 160px); min-height: 360px; border-radius: 8px; background: var(--ae-bg); }
  /* Zeichenfläche folgt dem Theme (seit 0.18.0): dunkel wie bisher, hell mit dunkler Schrift; Hochkontrast mit kräftigen Linien */
  .stage.aufbau { --ae-bg: #0f1522; --ae-dot: #2c3850; --ae-lab: #cbd5e1; --ae-valt: #fde68a; --ae-lib: #111827; --ae-libb: #2b3446; --ae-tile: #1a2130; --ae-tileb: #303a4c; --ae-tilet: #d5dbe5; --ae-libt: #cbd5e1; }
  body.vscode-light .stage.aufbau, body.vscode-high-contrast-light .stage.aufbau { --ae-bg: #f4f5f7; --ae-dot: #c3c9d2; --ae-lab: #1f2937; --ae-valt: #92400e; --ae-lib: #ffffff; --ae-libb: #d6d9de; --ae-tile: #f3f4f6; --ae-tileb: #d1d5db; --ae-tilet: #1f2937; --ae-libt: #374151; }
  .stage.aufbau .ae-bgr { fill: var(--ae-bg); } .stage.aufbau .ae-dot { fill: var(--ae-dot); }
  .stage.aufbau text.ae-lab { fill: var(--ae-lab); } .stage.aufbau text.ae-valt { fill: var(--ae-valt); }
  body.vscode-light .stage.aufbau text.ae-o, body.vscode-high-contrast-light .stage.aufbau text.ae-o { fill: #1f2937; }
  body.vscode-light .stage.aufbau text.ae-o-nc, body.vscode-high-contrast-light .stage.aufbau text.ae-o-nc { fill: #6b7280; }
  body.vscode-light .stage.aufbau text.ae-o-gnd, body.vscode-high-contrast-light .stage.aufbau text.ae-o-gnd { fill: #374151; }
  body.vscode-light .stage.aufbau text.ae-o-vdd { fill: #b91c1c; }
  body.vscode-high-contrast .stage.aufbau polyline[stroke-width="3"] { stroke-width: 4; }
  /* Pegel-Kürzel an den Leitungsenden (seit 0.18.0): Information nicht nur über Farbe */
  .ae-lvb rect { stroke: #fff; stroke-width: .9; } .ae-lvb text { font: 700 9px system-ui, sans-serif; fill: #fff; }
  .stage.aufbau #stage.ae-pan { cursor: grabbing; }
  #ae-tb { grid-area: tb; display: flex; flex-wrap: wrap; align-items: center; gap: 2px; padding: 3px 4px; border-radius: 8px; background: var(--vscode-editorWidget-background, #1f2430); border: 1px solid var(--vscode-panel-border, #333); }
  #ae-tb .ae-sep { width: 1px; align-self: stretch; margin: 3px 5px; background: var(--vscode-panel-border, #444); }
  #ae-tb button { position: relative; display: inline-flex; align-items: center; justify-content: center; min-width: 32px; height: 30px; padding: 0 6px; margin: 0; border-radius: 6px; border: 1px solid transparent; background: transparent; color: var(--vscode-foreground, #ddd); cursor: pointer; }
  #ae-tb button:hover { background: var(--vscode-toolbar-hoverBackground, rgba(128,128,128,.2)); }
  #ae-tb button.on { background: rgba(78,161,243,.22); border-color: #4ea1f3; color: #8cc4ff; }
  #ae-tb button.ae-main { background: var(--vscode-button-background, #0e639c); color: var(--vscode-button-foreground, #fff); }
  #ae-tb button.ae-main:hover { background: var(--vscode-button-hoverBackground, #1177bb); }
  #ae-tb button:disabled { opacity: .55; cursor: default; }
  #ae-tb button svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; pointer-events: none; }
  #ae-tb .ae-delbtn svg .x { stroke: #e5534b; }
  #ae-tb .ae-zoom { min-width: 54px; font-size: 12px; font-variant-numeric: tabular-nums; }
  #ae-tb button[data-tip]:hover::after { content: attr(data-tip); position: absolute; top: calc(100% + 7px); left: 50%; transform: translateX(calc(-50% + var(--tipx, 0px))); z-index: 30; white-space: nowrap; pointer-events: none; padding: 4px 8px; border-radius: 5px; font-size: 12px; line-height: 1.3; background: var(--vscode-editorHoverWidget-background, #252a36); color: var(--vscode-editorHoverWidget-foreground, #e5e7eb); border: 1px solid var(--vscode-editorHoverWidget-border, #454c5c); box-shadow: 0 2px 8px rgba(0,0,0,.35); }
  body:has(#ae-ctx) #ae-tb button[data-tip]:hover::after { display: none; }
  #ae-tb button.tip-r[data-tip]:hover::after { left: auto; right: 0; transform: none; }
  #ae-tb .ae-unsaved { margin-left: auto; padding: 1px 8px; border-radius: 10px; font-size: 12px; color: #9fe3b6; border: 1px solid #22603c; }
  #ae-tb .ae-unsaved.dirty { color: #fdba74; border-color: #9a5b13; }
  #ae-lib { grid-area: lib; width: 252px; max-height: calc(100vh - 150px); overflow-y: auto; background: var(--ae-lib); border: 1px solid var(--ae-libb); border-radius: 8px; padding: 8px; box-sizing: border-box; }
  #ae-lib .ae-libhead { display: flex; align-items: center; justify-content: space-between; color: var(--ae-libt); font-weight: 600; font-size: .88em; margin: 0 0 6px; }
  #ae-lib .ae-libhead button { background: transparent; border: 0; color: var(--ae-libt); cursor: pointer; font-size: 15px; padding: 0 4px; }
  @media (max-width: 860px) {
    .stage.aufbau { grid-template-columns: minmax(0, 1fr); grid-template-areas: "tb" "lib" "st"; }
    #ae-lib { width: auto; max-height: 230px; }
    #ae-lib .ae-tiles { grid-template-columns: repeat(auto-fill, minmax(76px, 1fr)); }
  }
  .ae-h { fill: #fff; stroke: #2563eb; stroke-width: 2; cursor: move; }
  .ae-h-mid { fill: #4ea1f3; stroke: #fff; stroke-width: 1.5; }
  .ae-h-end { fill: #fde68a; stroke: #b45309; cursor: crosshair; }
  #ae-ftb { position: fixed; z-index: 45; display: flex; width: max-content; max-width: calc(100vw - 16px); gap: 2px; padding: 4px; border-radius: 11px; background: var(--vscode-editorWidget-background, var(--vscode-editor-background, #252a36));
    border: 1px solid var(--vscode-widget-border, var(--vscode-panel-border, #454c5c)); box-shadow: 0 6px 20px rgba(0,0,0,.35); }
  #ae-ftb[hidden] { display: none; }
  .ae-bub { position: fixed; z-index: 44; box-sizing: border-box; min-width: 120px; padding: 7px 8px 7px 13px; border-radius: 12px; background: var(--vscode-editorWidget-background, #252a36); color: var(--vscode-foreground, #e5e7eb); border: 1px solid var(--vscode-widget-border, rgba(128,128,128,.35)); box-shadow: 0 6px 22px rgba(0,0,0,.4); user-select: none; }
  .ae-bub[hidden] { display: none; }
  .ae-bub.pin { border-color: #4ea1f3; }
  .ae-bub .bh { display: flex; align-items: center; gap: 4px; }
  .ae-bub .bv { flex: 1; min-width: 0; padding: 0 8px 0 0; border: 0; background: none; color: inherit; text-align: left; font: inherit; cursor: pointer; }
  .ae-bub .bv b { display: block; font-size: 18px; font-weight: 600; line-height: 1.2; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .ae-bub .bv.lang b { font-size: 13px; }
  .ae-bub .bv small { display: block; font-size: 11px; opacity: .7; white-space: nowrap; }
  .ae-bub .bi { flex: none; display: grid; place-items: center; width: 28px; height: 28px; padding: 0; border: 0; border-radius: 8px; background: none; color: inherit; font-size: 18px; line-height: 1; cursor: pointer; }
  .ae-bub .bi:hover { background: var(--vscode-toolbar-hoverBackground, rgba(128,128,128,.25)); }
  .ae-bub .bi svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
  .ae-bub .bs { display: flex; align-items: center; gap: 4px; margin: 5px 0 0 -7px; }
  .ae-bub .bs input { flex: 1; width: 130px; height: 28px; margin: 0; accent-color: #4ea1f3; cursor: pointer; }
  #ae-ftb button { display: flex; flex-direction: column; align-items: center; gap: 2px; min-width: 62px; padding: 4px 6px; border: 0; border-radius: 8px;
    background: transparent; color: var(--vscode-foreground); font-size: 11px; }
  #ae-ftb button:hover { background: var(--vscode-toolbar-hoverBackground, rgba(128,128,128,.2)); }
  #ae-ftb button svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
  #ae-ftb button.dg { color: #e5534b; }
  .ae-edit .ae-lab { cursor: move; }
  .stage.aufbau:not(.ae-edit) [data-w] { cursor: pointer; }
  .ae-lab-hl { fill: #f2b705; font-weight: 700; }
  #ae-ctx { position: fixed; z-index: 50; min-width: 210px; max-width: 340px; padding: 6px 0; border-radius: 8px; background: var(--vscode-menu-background, #252a36); color: var(--vscode-menu-foreground, #e5e7eb); border: 1px solid var(--vscode-menu-border, #454c5c); box-shadow: 0 6px 22px rgba(0,0,0,.45); font-size: 13px; }
  #ae-ctx .ae-ch { padding: 3px 12px 6px; font-weight: 600; border-bottom: 1px solid var(--vscode-menu-separatorBackground, #454c5c); margin-bottom: 4px; }
  #ae-ctx .ae-ch small { display: block; font-weight: 400; opacity: .7; }
  #ae-ctx label { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 3px 12px; }
  #ae-ctx input[type=text] { width: 9em; } #ae-ctx input[type=number] { width: 5.5em; }
  #ae-ctx .ae-cs { height: 1px; margin: 5px 0; background: var(--vscode-menu-separatorBackground, #454c5c); }
  #ae-ctx .ae-ci { display: flex; justify-content: space-between; gap: 16px; padding: 4px 12px; cursor: pointer; }
  #ae-ctx .ae-ci:hover { background: var(--vscode-menu-selectionBackground, #04395e); color: var(--vscode-menu-selectionForeground, #fff); }
  #ae-ctx .ae-ci kbd { opacity: .65; font-family: inherit; }
  #ae-ctx label.ae-col { flex-direction: column; align-items: stretch; gap: 3px; }
  #ae-ctx textarea { width: 100%; box-sizing: border-box; resize: vertical; font: inherit; }
  #ae-ctx input.ae-name { width: 14em; }
  #ae-ctx .ae-ci.ae-danger { color: #f87171; }
  #ae-ctx .ae-cn { padding: 3px 12px; opacity: .85; }
  #ae-hex { position: fixed; z-index: 45; padding: 0 10px 8px; border-radius: 8px; background: var(--vscode-menu-background, #252a36); color: var(--vscode-menu-foreground, #e5e7eb); border: 1px solid var(--vscode-menu-border, #454c5c); box-shadow: 0 6px 22px rgba(0,0,0,.45); font-size: 13px; }
  #ae-hex .ae-hh { display: flex; justify-content: space-between; align-items: center; padding: 5px 0; font-weight: 600; cursor: move; touch-action: none; }
  #ae-hex button { padding: 1px 7px; }
  #ae-hex table { border-collapse: collapse; font: 12px var(--vscode-editor-font-family, Consolas), 'DejaVu Sans Mono', monospace; }
  #ae-hex td, #ae-hex th { padding: 1px 3px; font-weight: 400; } #ae-hex th { padding-right: 8px; opacity: .7; }
  #ae-hex .ae-hf { opacity: .4; } #ae-hex .ae-hm { background: #b45309; color: #fff; }
  #info details + details { margin-top: 8px; }
  #ae-lib h4 { margin: 8px 0 4px; font-size: .8em; letter-spacing: .5px; opacity: .85; color: var(--ae-libt); }
  #ae-lib .ae-tiles { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; }
  #ae-lib .ae-tile { background: var(--ae-tile); border: 1px solid var(--ae-tileb); border-radius: 6px; padding: 2px 2px 4px; text-align: center; cursor: grab; user-select: none; color: var(--ae-tilet); font-size: 10.5px; line-height: 1.15; overflow-wrap: anywhere; hyphens: auto; }
  html[lang=en] #ae-lib .ae-tile { padding: 2px 0 4px; }   /* „Potentiometer“ passt in eine Zeile */
  #ae-lib .ae-tile:hover { border-color: #4ea1f3; }
  #ae-lib .ae-tile svg { display: block; margin: 0 auto; width: 64px; height: 46px; pointer-events: none; }
  #ae-lib input { width: 100%; box-sizing: border-box; margin-bottom: 4px; }
  .ae-part { cursor: default; }
  .ae-part.ae-click, .ae-hit.ae-click { cursor: pointer; touch-action: none; }
  .ae-editing .ae-part, .ae-editing .ae-text { cursor: move; }
  .ae-editing .ae-hit { cursor: crosshair; }
  .ae-pin { cursor: help; }
  .ae-tools { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin: 6px 0; }
  .ae-tools button.on { outline: 2px solid #4ea1f3; }
  .ae-tools label { display: inline-flex; gap: 4px; align-items: center; }
  .ae-props { border: 1px solid var(--vscode-panel-border, #333); border-radius: 6px; padding: 6px 9px; margin: 6px 0; display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; }
  .ae-props label { display: inline-flex; gap: 5px; align-items: center; }
  .ae-props input[type=text] { width: 9em; }
  .ae-props input[type=number] { width: 6em; }
  /* Prüfkasten (seit 0.18.0): aufklappbar wie die i-Kästen, je Zeile Stufe (Zeichen + Wort), „So behebst du es“, „Zeigen“ */
  .ae-pk { margin: 8px 0 6px; border: 1.5px solid var(--vscode-panel-border, #444); border-radius: 9px; overflow: hidden; }
  .ae-pk.has-w { border-color: #d29922; } .ae-pk.has-f { border-color: #e5534b; }
  .ae-pk > summary { list-style: none; display: flex; align-items: center; gap: 8px; padding: 7px 12px; cursor: pointer; font-weight: 600; }
  .ae-pk > summary::-webkit-details-marker { display: none; }
  .ae-pk > summary .ch { margin-left: auto; font-weight: 400; font-size: .85em; opacity: .7; }
  .ae-pk.has-w > summary { background: rgba(210,153,34,.15); } .ae-pk.has-f > summary { background: rgba(229,83,75,.15); }
  .ae-pk.ok > summary { color: #1f9d55; } body.vscode-dark .ae-pk.ok > summary { color: #5ee08f; }
  .ae-pk .tri { width: 18px; height: 18px; flex: none; }
  /* seit 0.21.0: zugeklappt nur Symbole mit Anzahl, schmal */
  .ae-pk:not([open]) { display: inline-block; }
  .ae-pk .pk-i { display: inline-flex; align-items: center; gap: 4px; }
  .ae-okrow { padding: 8px 12px; border-top: 1px solid var(--vscode-panel-border, #444); font-size: .95em; }
  .ae-pr { display: grid; grid-template-columns: 64px minmax(0, 1fr) auto; gap: 4px 10px; padding: 8px 12px; border-top: 1px solid var(--vscode-panel-border, #444); align-items: start; font-size: .95em; }
  .ae-pr .lv { text-align: center; border-radius: 5px; font-weight: 700; font-size: .8em; color: #fff; padding: 2px 0; }
  .ae-pr .lv.fehler { background: #c53030; } .ae-pr .lv.warnung { background: #a8650c; } .ae-pr .lv.hinweis { background: #2b6cb0; }
  .ae-pr .fx { display: block; opacity: .82; font-size: .93em; margin-top: 2px; }
  .ae-pr button.ae-go { color: var(--vscode-textLink-foreground, #3794ff); background: transparent; border: 1px solid currentColor; border-radius: 7px; padding: 2px 10px; font-weight: 600; white-space: nowrap; }
  #ae-tb button.ae-warn { gap: 4px; min-width: auto; padding: 0 8px; border: 1.5px solid #d29922; background: rgba(210,153,34,.16); font-weight: 600; font-size: 12.5px; }
  #ae-tb button.ae-warn svg, .hwarn svg { stroke: none; width: 17px; height: 17px; }
  .hwarn { display: inline-flex; align-items: center; gap: 5px; border: 1.5px solid #d29922 !important; background: rgba(210,153,34,.16) !important; color: var(--vscode-foreground) !important; font-weight: 600; border-radius: 7px; padding: 4px 10px; }
  .hwarn[hidden] { display: none; }
  @keyframes aeHl { 0%, 100% { stroke-opacity: 1; } 50% { stroke-opacity: .35; } }
  .ae-hl { animation: aeHl .9s ease-in-out 4; }
  @media (prefers-reduced-motion: reduce) { .ae-hl { animation: none; } }
  .ae-msg { border-radius: 6px; padding: 6px 9px; font-size: .92em; border: 1px solid; }
  .ae-ok { background: #13261b; border-color: #22603c; color: #9fe3b6; }
  .ae-hinweis { background: #132036; border-color: #2f5ea8; color: #a9c8f5; }
  .ae-warnung { background: #2b2412; border-color: #8a6d1d; color: #f5d27a; }
  .ae-fehler { background: #2a1416; border-color: #9b2c2c; color: #fca5a5; }
  .ae-help { font-size: .88em; opacity: .8; margin: 2px 0 6px; }
  table.ae-pins { border-collapse: collapse; margin-top: 4px; font-size: .92em; }
  table.ae-pins td, table.ae-pins th { padding: 3px 10px 3px 0; text-align: left; border-bottom: 1px solid var(--vscode-panel-border, #333); }
  table.ae-pins th { opacity: .75; font-weight: 600; }
  .ae-legend span { margin-right: 12px; display: inline-block; }
  .ae-c-hi { color: #f97316; } .ae-c-lo { color: #3b82f6; } .ae-c-mid { color: #a855f7; } .ae-c-off { color: #6b7280; } .ae-c-flow { color: #eab308; }
`;

export const AUFBAU_JS = String.raw`
  // ---------- Eigener Aufbau ----------
  let AUFBAU = {};
  let AE_LIB = [];
  const AE = { edit: false, key: null, tool: 'select', sel: null, hist: {}, redo: {}, flow: false, raf: 0, wasRunning: false, zoom: 0, libOpen: true, dims: null, bgEls: [], scroll: [0, 0], ctx: null, autoFit: false, stageInit: false, b1Held: false, b1Up: null, probes: {}, pinned: {} };
  try { const st0 = vscode.getState() || {}; AE.flow = !!st0.aeFlow; if (st0.aeZoom2) AE.zoom = Math.max(0.2, Math.min(4, Number(st0.aeZoom2) || 0)); if (st0.aeLib === false) AE.libOpen = false; } catch (x) {}
  const AE_HI = '#f97316', AE_LO = '#3b82f6', AE_MID = '#a855f7', AE_OFF = '#6b7280', AE_SHORT = '#ef4444';
  const AE_PREFIX = { widerstand: 'R', led: 'LED', 'rgb-led': 'RGB', taster: 'S', schalter: 'SW', poti: 'P', verteiler: 'V', steckbrett: 'BB', ldr: 'LDR', tmp36: 'TMP', reed: 'REED', summer: 'BZ', servo: 'M', relais: 'K', siebenseg: 'SEG', ledbalken: 'BAR', hc595: 'IC', hc165: 'IC', mcp3008: 'IC', hct125: 'IC', max7219: 'MX', spule: 'L', pcf8574: 'IC', tlc555: 'IC', wlan: 'WLAN', kondensator: 'C', dip8: 'S', endschalter: 'ES', gabel: 'GL', pir: 'BM', drehgeber: 'DG', ultraschall: 'US', lcd1602: 'LCD', bc547: 'T', diode: 'D', motor: 'M', drv8833: 'IC', schrittmotor: 'SM', lm75: 'TS', bh1750: 'LS', ds3231: 'RTC', at24c02: 'IC', tastatur: 'KEY', rfid: 'RF', ntc: 'NTC', hc00: 'IC', hc08: 'IC', hc32: 'IC', hc86: 'IC', hc14: 'IC', hc74: 'IC' };
  // Namen neuer Bauteile auf Englisch, wo die deutsche Abkürzung nicht passt (Verteiler: wie newAufbauText)
  const AE_PREFIX_EN = { verteiler: 'PR', endschalter: 'LSW', gabel: 'OPT', pir: 'PIR', drehgeber: 'ENC' };
  const AE_DEFAULT = { widerstand: { ohm: 220 }, led: { farbe: 'rot' }, poti: { ohm: 10000, start: 50 }, verteiler: { laenge: 600 }, ldr: { hell: 50 }, tmp36: { temperatur: 20 }, ntc: { temperatur: 20 }, siebenseg: { farbe: 'rot', gemeinsam: 'kathode' }, lcd1602: { adresse: '0x27' }, kondensator: { uf: 10 }, spule: { mh: 10 }, pir: { halte: 3 }, ultraschall: { abstand: 20 }, lm75: { temperatur: 20, adresse: '0x48' }, bh1750: { lux: 300 }, ds3231: { startzeit: 'pc' } };
  const aeMode = (m) => ({ input: TR('Eingang'), output: TR('Ausgang'), af: TR('Alternativfunktion'), analog: TR('Analog') })[m];
  // Kennungen im Zustand der Bauteile (data-val), nirgends angezeigt
  const AE_NV = 'nicht versorgt', AE_NB = 'nicht am I2C-Bus';
  function aeNum(x, d) { const n = Number(x); return isFinite(n) ? n : d; }
  const aeNetWord = (st) => ({ high: 'HIGH', low: 'LOW', mid: TR('Zwischenpegel'), kurz: TR('Kurzschluss!'), offen: TR('offen (kein fester Pegel)') })[st] || st;
  function aeLevelText(p) {
    if (p.pwm) return 'PWM ' + (p.pwm.hz >= 1000 ? (p.pwm.hz / 1000).toFixed(2).replace('.', DEC) + ' kHz' : Math.round(p.pwm.hz) + ' Hz') + ' · ' + Math.round(p.pwm.duty * 100) + ' %';
    if (p.mode === 'analog') return p.v === null ? TR('offen') : p.v.toFixed(2).replace('.', DEC) + ' V';
    return p.level ? 'HIGH' : 'LOW';
  }
  function aeClone(o) { return JSON.parse(JSON.stringify(o)); }
  /** Konfiguration im Dateiformat */
  function aeFileCfg(cfg) {
    return { machinula: 2, titel: cfg.titel, aufgabe: cfg.aufgabe, bauteile: cfg.bauteile.map((p) => { const o = { id: p.id, typ: p.typ, x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 }; if (p.drehung) o.drehung = p.drehung; if (p.eig && Object.keys(p.eig).length) o.eig = p.eig; if (p.bez) o.bez = [Math.round(p.bez[0]), Math.round(p.bez[1])]; return o; }), draehte: cfg.draehte.map((w) => { const a = [w.from, w.to, w.farbe || '']; if (w.punkte && w.punkte.length) a.push(w.punkte.map((q) => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10])); return a; }), texte: cfg.texte };
  }
  function aeSave(key, cfg, keepHist) {
    const A = AUFBAU[key];
    // seit 0.31.1: nur echte Änderungen, z. B. nicht ein Bauteil, das wieder an seinen alten Platz einrastet; sonst täte Strg + Z einmal scheinbar nichts
    if (!keepHist && JSON.stringify(aeFileCfg(cfg)) !== JSON.stringify(aeFileCfg(A.config))) { (AE.hist[key] = AE.hist[key] || []).push(aeClone(A.config)); if (AE.hist[key].length > 60) AE.hist[key].shift(); AE.redo[key] = []; }
    A.config = cfg;
    post('aufbauSave', { key: key, config: aeFileCfg(cfg) });
  }
  function aeLibEntry(typ) { return AE_LIB.find((l) => l.typ === typ); }
  /** Seit 0.18.0: ersten Anschluss (Steckbrett: Loch o-1) auf das Panelraster 18 legen – wie gridAlign in aufbau-art.ts */
  function aeGrid(p) {
    const L = aeLibEntry(p.typ); if (!L) return;
    const names = Object.keys(L.pins);
    const a = p.typ === 'steckbrett' ? [30, 14] : names.length ? L.pins[names[0]] : null;
    if (!a) return;
    const q = aePinPos(p, a[0], a[1]);
    p.x += Math.round(q[0] / 18) * 18 - q[0]; p.y += Math.round(q[1] / 18) * 18 - q[1];
  }
  /** Anschluss-Position eines Bauteils (wie placePin in aufbau-art.ts) */
  function aePinPos(p, px, py) {
    const L = aeLibEntry(p.typ); if (!L) return [p.x, p.y];
    const k = L.scale, cx = L.w / 2, cy = L.h / 2, r = (p.drehung || 0) * Math.PI / 180;
    const dx = px - cx, dy = py - cy;
    return [p.x + k * (cx + dx * Math.cos(r) - dy * Math.sin(r)), p.y + k * (cy + dx * Math.sin(r) + dy * Math.cos(r))];
  }

  // Symbole der Menüleiste (24er-Raster, Linien in currentColor)
  /** helle Grautöne (Vorgabe neuer Beschriftungen) sind auf heller Fläche unlesbar und folgen dort dem Farbschema */
  const aeHell = (c) => { const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(c || '')); if (!m) return false; const v = [1, 2, 3].map((i) => parseInt(m[i], 16)); return Math.min(...v) >= 130 && Math.max(...v) - Math.min(...v) <= 24; };
  const AE_ICON = {
    more: '<circle cx="5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="19" cy="12" r="1.4" fill="currentColor"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    done: '<path d="M4.5 12.5l5 5 10-11"/>',
    select: '<path d="M6 3.5l12.5 7.5-5.6 1.5-2.6 5.5z"/>',
    wire: '<circle cx="4" cy="18" r="2"/><circle cx="20" cy="6" r="2"/><path d="M6 18h5V6h7"/>',
    text: '<path d="M5 6V4.5h14V6M12 4.5v15M9 19.5h6"/>',
    rotate: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 3.5v4.5H15"/>',
    del: '<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    lib: '<rect x="3.5" y="4" width="17" height="16" rx="2"/><path d="M9.5 4v16M5.5 8h2M5.5 11h2M5.5 14h2"/>',
    zin: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5l5 5M7.5 10.5h6M10.5 7.5v6"/>',
    zout: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5l5 5M7.5 10.5h6"/>',
    fit: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
    flow: '<path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z"/>',
    open: '<path d="M3.5 19V5.5h6l2 2.5h8.5v3"/><path d="M3.5 19l3-8h15l-3 8z"/>',
    saveas: '<path d="M5 3.5h11l3.5 3.5V20.5H5z"/><path d="M8 3.5v5h7v-5M8.5 20.5v-6h7v6"/><path d="M17 13.5l3.5 3.5-3.5 3.5"/>',
    tag: '<path d="M3.5 12.5V3.5h9l8.5 8.5-8.5 8.5z"/><circle cx="8.5" cy="8.5" r="1.6"/>',
    pins: '<path d="M6 3h8.5L19 7.5V21H6z"/><path d="M14 3v5h5M9 12.5h6M9 16h6"/>',
    // seit 0.20.0: Versuchsaufbau löschen (Dokument mit rotem ✕; nicht der Papierkorb – der löscht nur ein Bauteil)
    delaufbau: '<path d="M6 2.5h8l4 4V21.5H6z"/><path d="M14 2.5v4h4"/><path class="x" d="M9.5 11.5l5 5m0-5-5 5"/>',
  };
  function aeStageInit() {
    if (AE.stageInit) return;
    AE.stageInit = true;
    const st = $('stage');
    const active = () => $('stage-box').classList.contains('aufbau');
    st.addEventListener('wheel', (e) => {
      if (!active() || !(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      aeSetZoom(AE.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX, e.clientY);
    }, { passive: false });
    st.addEventListener('scroll', () => { if (active()) AE.scroll = [st.scrollLeft, st.scrollTop]; if (AE.ftbPlace && $('ae-ftb')) AE.ftbPlace(); if (AE.bubPlace) AE.bubPlace(); });
    // seit 0.21.0: Beim Öffnen bleibt der Aufbau eingepasst, auch wenn VS Code die Fläche erst danach auf ihre Größe bringt
    // (vorher: einmal beim Öffnen gerechnet → klein oben links). Endet, sobald der Nutzer zoomt, scrollt oder klickt.
    const userView = () => { AE.autoFit = false; };
    st.addEventListener('wheel', userView, { passive: true });
    st.addEventListener('pointerdown', userView, true);
    st.addEventListener('keydown', userView, true);
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (active() && AE.autoFit) aeApplyZoom(); }).observe(st);
    // Strg+S speichert den Versuchsaufbau, sonst öffnet der Browser seinen eigenen Dialog. Eine offene Eingabe wird zuerst übernommen.
    window.addEventListener('keydown', (e) => {
      if (!active() || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || (e.key !== 's' && e.key !== 'S')) return;
      e.preventDefault();
      const a = document.activeElement; if (a && a !== document.body && a.blur) a.blur();
      setTimeout(() => { if (AE.saveNow) AE.saveNow(); }, 60);
    });
    // Verschieben der Ansicht: mittlere Maustaste, im Lauf auch linke Taste auf leerer Fläche
    st.addEventListener('pointerdown', (e) => {
      if (!active()) return;
      const t = e.target;
      const empty = !(t.closest && t.closest('.ae-part, .ae-b1, .ae-b2, .ae-text, .ae-h, [data-w]'));
      if (!(e.button === 1 || (e.button === 0 && !AE.edit && empty))) return;
      e.preventDefault();
      const x0 = e.clientX, y0 = e.clientY, l0 = st.scrollLeft, t0 = st.scrollTop;
      st.classList.add('ae-pan');
      const mv = (ev) => { st.scrollLeft = l0 - (ev.clientX - x0); st.scrollTop = t0 - (ev.clientY - y0); };
      const up = () => { st.classList.remove('ae-pan'); window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
    });
    // Kontextmenü schließen
    document.addEventListener('pointerdown', (e) => { const m = $('ae-ctx'); if (m && !m.contains(e.target)) aeCloseCtx(); }, true);
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ($('ae-ctx') || $('ae-hex'))) { if ($('ae-ctx')) aeCloseCtx(); else hexClose(); e.stopPropagation(); } }, true);
    window.addEventListener('resize', () => { aeCloseCtx(); if (active()) aeApplyZoom(); });
  }
  function hexClose() { AE.hex = null; const d = $('ae-hex'); if (d) d.remove(); }
  function aeCloseCtx() { AE.ctx = null; const m = $('ae-ctx'); if (m) m.remove(); }
  // Zoom (seit 0.17.6 fester Maßstab): 100 % = 1 Zeichenpunkt je Bildschirmpunkt. Die Zeichenfläche füllt immer das ganze
  // Fenster; beim Herauszoomen wächst sie (mehr Platz zum Platzieren), Platine, Bauteile und Drähte werden kleiner.
  const AE_ZMIN = 0.2, AE_ZMAX = 4;
  function aeFitZoom() {
    const st = $('stage'); if (!st || !AE.dims) return 1;
    return Math.max(AE_ZMIN, Math.min(AE_ZMAX, Math.min((st.clientWidth - 2) / AE.dims.w, (st.clientHeight - 4) / AE.dims.h)));
  }
  function aeApplyZoom() {
    const st = $('stage'), s = st && st.querySelector('svg');
    if (AE.autoFit && st && AE.dims && st.clientWidth > 50 && st.clientHeight > 50) { AE.zoom = aeFitZoom(); st.scrollLeft = 0; st.scrollTop = 0; AE.scroll = [0, 0]; }
    if (!AE.zoom) AE.zoom = aeFitZoom();
    const k = AE.zoom;
    if (s && AE.dims && st) {
      const vw = Math.max(AE.dims.w, (st.clientWidth - 2) / k), vh = Math.max(AE.dims.h, (st.clientHeight - 4) / k);
      s.setAttribute('viewBox', '0 0 ' + vw.toFixed(1) + ' ' + vh.toFixed(1));
      s.style.width = Math.round(vw * k) + 'px'; s.style.height = Math.round(vh * k) + 'px';
      AE.area = [vw, vh - 10];
      AE.bgEls.forEach((b) => { b.setAttribute('width', vw.toFixed(1)); b.setAttribute('height', (vh - 10).toFixed(1)); });
    }
    const z = $('ae-zoomlbl'); if (z) z.textContent = Math.round(k * 100) + ' %';
    if (AE.ftbPlace && $('ae-ftb')) AE.ftbPlace(); if (AE.bubPlace) AE.bubPlace();
  }
  function aeSetZoom(z, cx, cy) {
    const st = $('stage'); if (!st) return;
    const old = AE.zoom || aeFitZoom();
    z = Math.max(AE_ZMIN, Math.min(AE_ZMAX, z));
    if (Math.abs(z - old) < 0.001) return;
    const r = st.getBoundingClientRect();
    const fx = cx === undefined ? r.width / 2 : cx - r.left, fy = cy === undefined ? r.height / 2 : cy - r.top;
    const ux = (st.scrollLeft + fx) / old, uy = (st.scrollTop + fy) / old;
    AE.autoFit = false; AE.zoom = z; aeApplyZoom();
    st.scrollLeft = ux * z - fx; st.scrollTop = uy * z - fy;
    AE.scroll = [st.scrollLeft, st.scrollTop];
    saveState({ aeZoom2: z });
  }
  function aeFit() {
    const st = $('stage'); if (!st) return;
    AE.zoom = aeFitZoom();
    aeApplyZoom(); st.scrollLeft = 0; st.scrollTop = 0; AE.scroll = [0, 0];
    saveState({ aeZoom2: AE.zoom });
  }

  function drawAufbau(g, part) {
    const A = AUFBAU[part.key];
    const ui = $('scene-ui');
    ui.textContent = '';
    ui.hidden = true;
    const box = $('stage-box');
    ['ae-lib', 'ae-tb'].forEach((id) => { const o = $(id); if (o) o.remove(); });
    const oldCtx = $('ae-ctx'); if (oldCtx) oldCtx.remove();
    { const o = $('ae-ftb'); if (o) o.remove(); } { const o = $('ae-bubs'); if (o) o.remove(); }
    if (AE.raf) { cancelAnimationFrame(AE.raf); AE.raf = 0; }
    // seit 0.20.0: beim Öffnen eines Versuchsaufbaus wie „Ganzen Aufbau einpassen“ (seit 0.21.0 AE.autoFit, siehe aeStageInit)
    if (AE.key !== part.key) { AE.key = part.key; AE.sel = null; AE.tool = 'select'; AE.ctx = null; AE.scroll = [0, 0]; AE.autoFit = true; AE.pk = undefined; }
    aeStageInit();
    const keepScroll = AE.scroll.slice();
    if (!A || !A.render) {
      box.classList.remove('ae-edit');
      text(g, 500, 60, TR('Aufbau-Datei nicht lesbar'), 18, '#fca5a5', 700);
      (A && A.errors || []).slice(0, 14).forEach((e, i) => text(g, 20, 100 + i * 22, e, 13, '#e8edf5', 400, 'start'));
      return { update() {}, init() { post('scene', { id: null }); } };
    }
    const R = A.render;
    const editing = () => AE.edit && AE.key === part.key;
    box.classList.toggle('ae-edit', editing());
    const svgRoot = () => g.ownerSVGElement;
    const defs = el('defs', {}, g); defs.innerHTML = R.defs;
    AE.dims = { w: R.width, h: R.height + 20 };
    const bg = el('rect', { x: 0, y: 0, width: R.width, height: R.height, fill: '#0f1522', rx: 8, class: 'ae-bgr' }, g);
    const grid = el('rect', { x: 0, y: 0, width: R.width, height: R.height, fill: 'url(#ae-grid)', rx: 8, 'pointer-events': 'none' }, g);
    AE.bgEls = [bg, grid];
    const board = el('g', { filter: 'url(#ae-sh)' }, g); board.innerHTML = R.board;
    const ld4 = board.querySelector('.ae-ld4'), ld4g = board.querySelector('.ae-ld4-glow');
    const b1 = board.querySelector('.ae-b1'), b2 = board.querySelector('.ae-b2');
    const partG = el('g', { filter: 'url(#ae-psh)' }, g);
    const labelG = el('g', {}, g);
    const parts = {};
    const cfgPart = (id) => A.config.bauteile.find((x) => x.id === id);
    // grid: kleinster Schritt (1), log: beim Ziehen ändert sich der Wert verhältnisgleich, gerundet auf zwei Stellen
    function wheelOf(pg, name, idx, cur, step, lo, hi, grid, log) {
      const g1 = grid || 1;
      const setV = (x) => { const v = Math.max(lo, Math.min(hi, Math.round(x / g1) * g1)); post('sceneParam', { name: name + idx, value: v }); return v; };
      const go = (up) => { const d = typeof step === 'function' ? step(cur(), up) : step; setV(cur() + (up ? d : -d)); };
      // verhältnisgleich, gerundet auf zwei Stellen
      const lg = (v) => { const k = Math.pow(10, Math.max(0, Math.floor(Math.log10(Math.max(1, v))) - 1)); return Math.round(v / k) * k; };
      const id = pg.getAttribute('data-id');
      parts[id].ctl = { go: go, get: () => (log ? Math.log(cur() + 1) / Math.log(hi + 1) : (cur() - lo) / (hi - lo)), set: (x) => setV(log ? lg(Math.pow(hi + 1, x) - 1) : lo + x * (hi - lo)) };
      wheelStep(pg, (up) => { go(up); bubShow(id); });
      let drag = null;
      pg.addEventListener('pointerdown', (e) => { if (editing() || e.button !== 0) return; e.preventDefault(); try { pg.setPointerCapture(e.pointerId); } catch (x) {} drag = { y: e.clientY, v: cur(), on: false }; });
      pg.addEventListener('pointermove', (e) => { if (!drag) return;
        if (!drag.on) { if (Math.abs(drag.y - e.clientY) < 4) return; drag.on = true; bubShow(id); }
        const d = (drag.y - e.clientY) / 200;
        setV(log ? lg((drag.v + 1) * Math.pow(hi + 1, d) - 1) : drag.v + d * (hi - lo));
      });
      pg.addEventListener('pointerup', () => { if (drag && !drag.on) bubPin(id); drag = null; });
      pg.addEventListener('pointercancel', () => { drag = null; });
    }
    /** Ein Schritt je Raste des Mausrads; auf dem Touchpad (viele kleine Werte) ein Schritt je 50 Punkte */
    function wheelStep(pg, fn) {
      let acc = 0;
      pg.addEventListener('wheel', (e) => {
        if (editing() || e.ctrlKey || e.metaKey || !e.deltaY) return;
        e.preventDefault();
        if (acc * e.deltaY < 0) acc = 0;
        acc += e.deltaMode ? 50 * Math.sign(e.deltaY) : e.deltaY;
        if (Math.abs(acc) < 50) return;
        acc = 0; fn(e.deltaY < 0);
      }, { passive: false });
    }
    // Wert eines Bauteils im Lauf (seit 0.23.0): erscheint beim Überfahren, Klick auf den Wert hält ihn fest
    const pinned = AE.pinned[part.key] = AE.pinned[part.key] || {};
    let bubHov = null;
    const bubEl = (id) => { const c = $('ae-bubs'); return c ? c.querySelector('[data-b="' + id + '"]') : null; };
    function bubShow(id) {
      clearTimeout(AE.bubT);
      if (editing()) return;
      if (bubHov && bubHov !== id) bubDrop(bubHov);
      bubHov = id; bubMake(id);
    }
    function bubDrop(id) { if (bubHov === id) bubHov = null; if (!pinned[id]) { const d = bubEl(id); if (d) { d.remove(); if (parts[id].lab) parts[id].lab.style.display = ''; } } }
    function bubLeave(id) { clearTimeout(AE.bubT); AE.bubT = setTimeout(() => bubDrop(id), 400); }
    function bubPin(id) { if (pinned[id]) delete pinned[id]; else pinned[id] = true; bubShow(id); bubEl(id).classList.toggle('pin', !!pinned[id]); }
    function bubMake(id) {
      if (bubEl(id)) return;
      const P = parts[id], p = P.p;
      let c = $('ae-bubs'); if (!c) { c = document.createElement('div'); c.id = 'ae-bubs'; $('stage-box').appendChild(c); }
      const d = document.createElement('div'); d.className = 'ae-bub' + (pinned[id] ? ' pin' : ''); d.setAttribute('data-b', id);
      const btn = (cls, label, html, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.setAttribute('aria-label', label); b.title = label; b.innerHTML = html; if (fn) b.onclick = fn; return b; };
      const h = document.createElement('div'); h.className = 'bh'; d.appendChild(h);
      h.appendChild(btn('bv', TR('Festhalten'), '<b></b><small></small>', () => bubPin(id)));
      if (p.typ === 'at24c02') h.appendChild(btn('bi', TR('Inhalt ansehen'), '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 10h16M4 14.5h16M10 10v9"/></svg>', () => { const r = P.g.getBoundingClientRect(); AE.hex = { key: part.key, id: id, x: r.left, y: r.top }; hexShow(); }));
      h.appendChild(btn('bi', TR('Beschreibung'), FTB_ICON.info, () => post('partInfo', { typ: p.typ })));
      // Taste gedrückt halten wiederholt den Schritt
      const rep = (label, sign, up) => {
        const b = btn('bi', label, sign); let t = 0;
        const stop = () => { clearTimeout(t); t = 0; };
        b.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; P.ctl.go(up); const again = () => { P.ctl.go(up); t = setTimeout(again, 120); }; t = setTimeout(again, 450); });
        ['pointerup', 'pointerleave', 'pointercancel'].forEach((n) => b.addEventListener(n, stop));
        b.onclick = (e) => { if (e.detail === 0) P.ctl.go(up); };   // Tastatur
        return b;
      };
      if (P.ctl) {
        const r = document.createElement('div'); r.className = 'bs';
        r.appendChild(rep(P.ctl.turn ? TR('Links drehen') : TR('Kleiner'), P.ctl.turn ? '↺' : '−', false));
        if (!P.ctl.turn) {
          const x = document.createElement('input'); x.type = 'range'; x.min = 0; x.max = 1000; x.step = 1; x.setAttribute('aria-label', TR('Wert'));
          x.oninput = () => P.ctl.set(x.value / 1000);
          x.onkeydown = (e) => { const up = e.key === 'ArrowUp' || e.key === 'ArrowRight'; if (up || e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); P.ctl.go(up); } };
          x.onpointerdown = () => { P.slide = true; }; x.onpointerup = x.onpointercancel = () => { P.slide = false; if (!d.matches(':hover')) bubLeave(id); };
          r.appendChild(x);
        }
        r.appendChild(rep(P.ctl.turn ? TR('Rechts drehen') : TR('Größer'), P.ctl.turn ? '↻' : '+', true));
        d.appendChild(r);
      }
      d.addEventListener('pointerenter', () => { if (bubHov === id) clearTimeout(AE.bubT); });
      d.addEventListener('pointerleave', () => { if (!P.slide) bubLeave(id); });
      c.appendChild(d);
      if (P.lab) P.lab.style.display = 'none';   // der Name steht in der Anzeige
      bubFill(id);
    }
    /** Text aus dem Zustand: Adresse und Name klein, der Rest ist der Wert */
    function bubFill(id) {
      const d = bubEl(id), P = parts[id]; if (!d) return;
      const w = (P.g.getAttribute('data-val') || '').split(' · ').filter((t) => t && t !== AE_NV && t !== AE_NB);
      const adr = w.filter((t) => /^(I2C )?0x/.test(t)).map((t) => '0x' + t.replace(/^.*0x/, '').toUpperCase()), v = w.filter((t) => !/^(I2C )?0x/.test(t)).join(' · ').replace(/^(🌡|☀|🕒|♪) /u, '');
      const nm = (P.p.label || id).replace(id + ' ', '');
      const b = d.querySelector('.bv'); b.classList.toggle('lang', v.length > 14);
      const set = (q, t) => { const e = d.querySelector(q); if (e.textContent !== t) e.textContent = t; };
      const ma = P.ctl ? '' : P.ma || '', top = v || ma;   // ohne eigenen Wert steht der Strom groß
      set('.bv b', top || nm); set('.bv small', [id].concat(top && nm !== id ? nm : [], adr, v && ma && !adr.length ? ma : []).join(' · '));
      const x = d.querySelector('input'); if (x && !P.slide) x.value = Math.round(P.ctl.get() * 1000);
      bubPlace(id);
    }
    function bubPlace(id) {
      const d = bubEl(id); if (!d) return;
      const r = parts[id].g.getBoundingClientRect(), sr = $('stage').getBoundingClientRect(), w = d.offsetWidth, h = d.offsetHeight;
      let y = r.top - h - 8; if (y < sr.top + 2) y = r.bottom + 8;
      d.style.left = Math.max(sr.left + 2, Math.min(r.left + r.width / 2 - w / 2, sr.right - w - 2)) + 'px'; d.style.top = y + 'px';
      d.hidden = r.bottom < sr.top || r.top > sr.bottom || r.right < sr.left || r.left > sr.right;
    }
    AE.bubPlace = () => Object.keys(parts).forEach(bubPlace);
    R.parts.forEach((p) => {
      const pg = el('g', { transform: p.transform, class: 'ae-part', 'data-id': p.id }, partG);
      pg.innerHTML = p.svg;
      const P = { g: pg, p: p, glows: pg.querySelectorAll('.ae-glow'), dome: pg.querySelector('.ae-dome'), cap: pg.querySelector('.ae-cap'), hl: pg.querySelector('.ae-hl'), ptr: pg.querySelector('.ae-ptr'), sl: pg.querySelector('.ae-sl'), segs: pg.querySelectorAll('.ae-seg'), px: pg.querySelectorAll('.ae-px'), mag: pg.querySelector('.ae-mag'), wave: pg.querySelector('.ae-wave'), relon: pg.querySelectorAll('.ae-relon'), lcd: pg.querySelectorAll('.ae-lcd'), bl: pg.querySelector('.ae-bl'), val: pg.querySelector('.ae-val'), pos: null, closed: false, valT: null };
      parts[p.id] = P;
      if (P.val) { P.val.remove(); P.val = { textContent: '' }; }   // Werte stehen nicht mehr auf der Fläche (seit 0.23.0)
      pg.addEventListener('pointerenter', () => { if (editing() || p.typ === 'verteiler' || p.typ === 'steckbrett') return; clearTimeout(AE.bubT); AE.bubT = setTimeout(() => bubShow(p.id), 300); });
      pg.addEventListener('pointerleave', () => { if (!editing()) bubLeave(p.id); });
      if (p.label) {
        // seit 0.18.0: Bezeichnung beim Bearbeiten mit der Maus verschiebbar (gespeichert als „bez“ relativ zur Grundlage)
        const lt = text(labelG, p.lx, p.ly, editing() ? p.label : p.id, 10.5, '#cbd5e1', 400);
        lt.setAttribute('class', 'ae-lab'); lt.setAttribute('data-id', p.id); P.lab = lt;
        lt.addEventListener('pointerdown', (e) => labelDrag(e, p.id, lt));
      }
      P.valT = { textContent: '' };
      if (p.typ === 'dip8') pg.querySelectorAll('.ae-hit').forEach((h) => {
        h.classList.add('ae-click');
        const k = Number(h.getAttribute('data-k'));
        h.addEventListener('click', () => { if (!editing()) post('sceneParam', { name: 'd' + p.idx, value: 2 * k + (P.dip && P.dip[k] ? 0 : 1) }); });
        el('title', {}, h).textContent = TR('Schalter {0}: klicken zum Umschalten', k);
      });
      // Matrixtastatur (seit 0.34.0): jede Taste einzeln, gedrückt bis zum Loslassen
      if (p.typ === 'tastatur') pg.querySelectorAll('.ae-key').forEach((h) => {
        h.classList.add('ae-click');
        const k = Number(h.getAttribute('data-k')), press = (on) => { if (!editing()) post('sceneParam', { name: 'k' + p.idx, value: 2 * k + (on ? 1 : 0) }); };
        h.addEventListener('pointerdown', (e) => { if (editing() || e.button !== 0) return; e.preventDefault(); try { h.setPointerCapture(e.pointerId); } catch (x) {} press(true); });
        h.addEventListener('pointerup', (e) => { if (e.button === 0) press(false); });
        h.addEventListener('pointercancel', () => press(false));
      });
      // RFID-Leser: Karte anklicken = davorhalten, noch einmal = wegnehmen
      if (p.typ === 'rfid') pg.querySelectorAll('.ae-card').forEach((h) => {
        h.classList.add('ae-hit', 'ae-click');
        const k = Number(h.getAttribute('data-k'));
        h.addEventListener('click', () => { if (!editing()) post('sceneParam', { name: 'c' + p.idx, value: P.pos === k ? 0 : k }); });
        el('title', {}, h).textContent = TR('Karte {0}: klicken zum Vorhalten oder Wegnehmen', k);
      });
      if (p.typ === 'endschalter' || p.typ === 'gabel') {
        pg.classList.add('ae-click');
        pg.addEventListener('click', () => { if (!editing()) post('sceneParam', { name: (p.typ === 'gabel' ? 'm' : 's') + p.idx, value: P.closed ? 0 : 1 }); });
      }
      // Einziger Weg zur Webseite des Controllers (seit 0.36.0, pageview.ts)
      if (p.typ === 'wlan') pg.addEventListener('click', () => { if (!editing() && P.web) AE.webOpen(p.id); });
      if (p.typ === 'pir') {
        pg.classList.add('ae-click');
        pg.addEventListener('click', () => { if (!editing()) post('sceneParam', { name: 'm' + p.idx, value: 1 }); });
      }
      if (p.typ === 'drehgeber') {
        pg.classList.add('ae-click');
        const press = (on) => { if (!editing()) post('sceneParam', { name: 'b' + p.idx, value: on ? 1 : 0 }); };
        P.ctl = { turn: true, go: (up) => post('sceneParam', { name: 'e' + p.idx, value: up ? 1 : -1 }) };
        wheelStep(pg, P.ctl.go);
        pg.addEventListener('pointerdown', (e) => { if (editing() || e.button !== 0) return; e.preventDefault(); try { pg.setPointerCapture(e.pointerId); } catch (x) {} press(true); });
        pg.addEventListener('pointerup', (e) => { if (e.button === 0) press(false); });
        pg.addEventListener('pointercancel', () => press(false));
      }
      if (p.typ === 'ultraschall') { pg.classList.add('ae-click'); wheelOf(pg, 'p', p.idx, () => (P.pos === null ? 20 : P.pos), (v, up) => (up ? v < 20 : v <= 20) ? 1 : (up ? v < 100 : v <= 100) ? 5 : 20, 2, 400); }
      if (p.typ === 'taster') {
        pg.classList.add('ae-click');
        const press = (on) => { if (!editing()) post('sceneParam', { name: 'b' + p.idx, value: on ? 1 : 0 }); };
        pg.addEventListener('pointerdown', (e) => { if (editing() || e.button !== 0) return; e.preventDefault(); try { pg.setPointerCapture(e.pointerId); } catch (x) {} press(true); });
        pg.addEventListener('pointerup', (e) => { if (e.button === 0) press(false); });
        pg.addEventListener('pointercancel', () => press(false));
      }
      if (p.typ === 'schalter' || p.typ === 'reed') {
        pg.classList.add('ae-click');
        pg.addEventListener('click', () => { if (!editing()) post('sceneParam', { name: (p.typ === 'reed' ? 'm' : 's') + p.idx, value: P.closed ? 0 : 1 }); });
      }
      if (p.typ === 'poti') { pg.classList.add('ae-click'); wheelOf(pg, 'p', p.idx, () => (P.pos === null ? 50 : P.pos * 100), 5, 0, 100); }
      if (p.typ === 'ldr') { pg.classList.add('ae-click'); wheelOf(pg, 'l', p.idx, () => (P.pos === null ? 50 : P.pos * 100), 5, 0, 100); }
      if (p.typ === 'tmp36' || p.typ === 'ntc') { pg.classList.add('ae-click'); wheelOf(pg, 't', p.idx, () => (P.pos === null ? 20 : P.pos), 1, -40, 125); }
      if (p.typ === 'lm75') { pg.classList.add('ae-click'); wheelOf(pg, 't', p.idx, () => (P.pos === null ? 20 : P.pos), 0.5, -55, 125, 0.5); }
      if (p.typ === 'bh1750') {
        pg.classList.add('ae-click');
        const st = (v, up) => { const i = [10, 100, 1000, 10000].filter((q) => (up ? v >= q : v > q)).length; return [1, 5, 50, 500, 5000][i]; };
        wheelOf(pg, 'l', p.idx, () => (P.pos === null ? 300 : P.pos), st, 0, 100000, 1, true);
      }
    });
    // Beschriftungen
    const textG = el('g', {}, g);
    const texts = R.texts.map((t, i) => { const e = text(textG, t.x, t.y, t.text, t.size, t.color, 600, 'start'); e.classList.add('ae-text'); if (aeHell(t.color)) e.classList.add('ae-hell'); e.setAttribute('data-i', i); return e; });
    // Drähte
    const wireG = el('g', {}, g);
    const flowG = el('g', { 'pointer-events': 'none' }, g);
    const ptsAttr = (pts) => pts.map((q) => q[0] + ',' + q[1]).join(' ');
    // Warnkästchen ⚡ (Kurzschluss) am Ende jeder Leitung, die an einem Stift der Platine beginnt (seit 0.18.0 mit H/L/PWM/~,
    // seit 0.18.2 nur noch ⚡), je Stift nur einmal
    const lvbG = el('g', { 'pointer-events': 'none' }, g);
    const boardAt = {};
    Object.keys(R.pins).forEach((k) => { if (k.indexOf('Platine:') === 0) boardAt[R.pins[k][0].toFixed(1) + ',' + R.pins[k][1].toFixed(1)] = 1; });
    const lvbSeen = {};
    function lvBadge(pts) {
      for (const end of [0, pts.length - 1]) {
        const p0 = pts[end], p1 = pts[end === 0 ? 1 : pts.length - 2];
        const key = p0[0].toFixed(1) + ',' + p0[1].toFixed(1);
        if (!p1 || !boardAt[key] || lvbSeen[key]) continue;
        lvbSeen[key] = 1;
        const hz = Math.abs(p1[1] - p0[1]) < 0.5, sx = Math.sign(p1[0] - p0[0]) || 1, sy = Math.sign(p1[1] - p0[1]) || 1;
        const cx = hz ? p0[0] + sx * 15 : p0[0] + 11, cy = hz ? p0[1] : p0[1] + sy * 13;
        const bg = el('g', { class: 'ae-lvb', opacity: 0, transform: 'translate(' + cx + ',' + cy + ')' }, lvbG);
        const r = el('rect', { x: -7, y: -6.5, width: 14, height: 13, rx: 3, fill: AE_OFF }, bg);
        const t = text(bg, 0, 3.2, '', 9, '#fff', 700);
        return { g: bg, r: r, t: t, hz: hz, sx: sx };
      }
      return null;
    }
    const wires = R.wires.map((w, i) => {
      const pts = ptsAttr(w.points);
      const W = { w: w, i: i, hidden: w.hidden };
      if (w.hidden) return W;
      W.hit = el('polyline', { points: pts, fill: 'none', stroke: 'transparent', 'stroke-width': 10, 'data-w': i }, wireG);
      W.halo = el('polyline', { points: pts, fill: 'none', stroke: '#9ca3af', 'stroke-width': 5.4, 'stroke-linejoin': 'round', opacity: w.color === '#111827' ? 1 : 0, 'pointer-events': 'none' }, wireG);
      W.glow = el('polyline', { points: pts, fill: 'none', stroke: AE_HI, 'stroke-width': 8, 'stroke-linejoin': 'round', opacity: 0, 'pointer-events': 'none' }, wireG);
      W.line = el('polyline', { points: pts, fill: 'none', stroke: w.color, 'stroke-width': 3, 'stroke-linejoin': 'round', 'pointer-events': 'none' }, wireG);
      W.dash = el('polyline', { points: pts, fill: 'none', stroke: AE_HI, 'stroke-width': 3, 'stroke-dasharray': '6 6', opacity: 0, 'pointer-events': 'none' }, wireG);
      W.ends = [w.points[0], w.points[w.points.length - 1]].map((q) => el('circle', { cx: q[0], cy: q[1], r: 2.4, fill: '#e5e7eb', 'pointer-events': 'none' }, wireG));
      W.flow = el('polyline', { points: pts, fill: 'none', stroke: '#fde047', 'stroke-width': 3.6, 'stroke-linecap': 'round', 'stroke-dasharray': '0.1 14', opacity: 0 }, flowG);
      W.off = 0; W.speed = 0;
      W.lvb = lvBadge(w.points);
      return W;
    });
    // Platine: B1 (PC13 gegen GND), B2 (Reset); gedrückt = Kappe etwas kleiner und dunkler
    function aeBtnDown(bg, on) {
      const cap = bg.querySelector('.ae-bcap'), dn = bg.querySelector('.ae-bdown'), hl = bg.querySelector('.ae-bhl');
      if (cap) { const cx = cap.getAttribute('data-cx'), cy = cap.getAttribute('data-cy'); cap.setAttribute('transform', on ? 'translate(' + cx + ',' + cy + ') scale(0.9) translate(' + (-cx) + ',' + (-cy) + ')' : ''); }
      if (dn) dn.setAttribute('opacity', on ? 0.28 : 0);
      if (hl) hl.setAttribute('opacity', on ? 0.2 : 0.45);
    }
    if (b1) {
      b1.style.cursor = 'pointer';
      const t1 = document.createElementNS('http://www.w3.org/2000/svg', 'title'); t1.textContent = TR('B1 USER: gedrückt = PC13 an GND (im Sketch INPUT_PULLUP)'); b1.appendChild(t1);
      // Seit 0.18.0: gedrückt bleibt B1, bis die Maustaste irgendwo losgelassen wird (window-pointerup). Zustandsmeldungen
      // oder ein Neuaufbau der Zeichnung während des Haltens ändern daran nichts (AE.b1Held überlebt den Neuaufbau).
      const press = (on) => {
        if (editing() && on) return;
        if (AE.b1Held === on) return;
        AE.b1Held = on; aeBtnDown(b1, on); post('sceneParam', { name: 'B1', value: on ? 1 : 0 });
      };
      if (AE.b1Held) aeBtnDown(b1, true);
      b1.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return; e.preventDefault(); press(true);
        if (AE.b1Up) window.removeEventListener('pointerup', AE.b1Up);
        AE.b1Up = () => { window.removeEventListener('pointerup', AE.b1Up); window.removeEventListener('blur', AE.b1Up); AE.b1Up = null; press(false); };
        window.addEventListener('pointerup', AE.b1Up); window.addEventListener('blur', AE.b1Up);
      });
    }
    if (b2) {
      b2.style.cursor = 'pointer';
      const t2 = document.createElementNS('http://www.w3.org/2000/svg', 'title'); t2.textContent = TR('B2 RESET: Controller neu starten'); b2.appendChild(t2);
      b2.addEventListener('click', () => { if (!editing()) post('reset'); });
      b2.addEventListener('pointerdown', (e) => { if (e.button === 0 && !editing()) aeBtnDown(b2, true); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach((t) => b2.addEventListener(t, () => aeBtnDown(b2, false)));
    }

    // ---------- Menüleiste über dem Aufbau ----------
    let running = false;
    const tb = document.createElement('div'); tb.id = 'ae-tb'; tb.setAttribute('role', 'toolbar');
    // Tooltip im Fenster halten (seit 0.37.2): Breite aus der Textlänge geschätzt, 12 px Schrift
    tb.addEventListener('pointerover', (e) => {
      const b = e.target.closest && e.target.closest('button[data-tip]'); if (!b) return;
      const r = b.getBoundingClientRect(), c = r.left + r.width / 2, w = b.getAttribute('data-tip').length * 3.6 + 12;
      b.style.setProperty('--tipx', Math.round(Math.max(Math.min(0, innerWidth - 6 - c - w), 6 - c + w)) + 'px');
    });
    box.insertBefore(tb, box.firstChild);
    const sep = () => { const s = document.createElement('span'); s.className = 'ae-sep'; tb.appendChild(s); };
    const tbBtn = (icon, tip, fn, cls) => {
      const b = document.createElement('button');
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + AE_ICON[icon] + '</svg>';
      b.setAttribute('data-tip', tip); b.setAttribute('aria-label', tip);
      if (cls) b.className = cls;
      b.onclick = fn; tb.appendChild(b); return b;
    };
    const editBtn = tbBtn(editing() ? 'done' : 'edit', editing() ? TR('Bearbeiten beenden') : TR('Versuchsaufbau bearbeiten (hält die Simulation an)'), () => {
      if (!editing() && running) post('pause');
      AE.edit = !editing(); AE.sel = null; AE.tool = 'select'; AE.ctx = null;
      choose(curScenario);
    }, 'ae-editbtn ae-main');
    let selBtn = null, wireBtn = null, textBtn = null, rotBtn = null, delBtn = null, undoBtn = null, libBtn = null;
    if (editing()) {
      sep();
      // seit 0.21.0 keine Taste „Auswählen und verschieben“ mehr: Auswählen ist der Grundzustand, Bauteile lassen sich in
      // jedem Werkzeug ziehen; Verdrahten/Text noch einmal anklicken oder Esc schaltet zurück
      wireBtn = tbBtn('wire', TR('Verdrahten (W, Esc beendet)'), () => setTool(AE.tool === 'wire' ? 'select' : 'wire'));
      textBtn = tbBtn('text', TR('Beschriftung setzen (T, Esc beendet)'), () => setTool(AE.tool === 'text' ? 'select' : 'text'));
      // Drehen steht an der Leiste des Bauteils, im Kontextmenü und auf Taste R
      // seit 0.20.0 kein Papierkorb mehr in der Menüleiste: Löschen über die Leiste am Bauteil, das Kontextmenü oder Entf
      undoBtn = tbBtn('undo', TR('Rückgängig (Strg+Z), Wiederholen (Strg+Y)'), () => undo());
      libBtn = tbBtn('lib', TR('Bauteilbibliothek ein-/ausblenden (B)'), () => toggleLib());
      libBtn.classList.toggle('on', AE.libOpen);
    }
    sep();
    tbBtn('zout', TR('Verkleinern (Strg + Mausrad)'), () => aeSetZoom(AE.zoom / 1.25));
    const zl = tbBtn('fit', '', () => aeSetZoom(1), 'ae-zoom'); zl.id = 'ae-zoomlbl'; zl.setAttribute('data-tip', TR('Zoom 100 % (Originalgröße)')); zl.textContent = Math.round((AE.zoom || 1) * 100) + ' %';
    tbBtn('zin', TR('Vergrößern (Strg + Mausrad)'), () => aeSetZoom(AE.zoom * 1.25));
    tbBtn('fit', TR('Ganzen Aufbau einpassen'), () => aeFit());
    const flowBtn = tbBtn('flow', TR('Stromfluss zeigen (gelbe Punkte)'), () => { AE.flow = !AE.flow; flowBtn.classList.toggle('on', AE.flow); saveState({ aeFlow: AE.flow }); if (lastS) update(lastOut, lastS); }, 'ae-flowbtn');
    flowBtn.classList.toggle('on', AE.flow);
    const docBtn = tbBtn('more', TR('Mehr'), () => { const r = docBtn.getBoundingClientRect(); AE.ctx = { kind: 'aufbau', ref: part.key, x: r.right - 260, y: r.bottom + 4 }; openCtx(); }, 'tip-r ae-docbtn');
    const end = document.createElement('span'); end.className = 'ae-end'; tb.appendChild(end); end.appendChild(docBtn);   // rechts; bricht in schmalen Fenstern zusammen um
    // seit 0.20.0 ohne Hinweistext rechts in der Menüleiste (Bedienung steht im Handbuch); das Element bleibt unsichtbar
    const status = document.createElement('span'); status.className = 'ae-status';
    AE.saveNow = A.mem && A.dirty ? () => post('aufbauSaveAs', { key: part.key }) : null;   // Strg+S (siehe aeStageInit)
    // ohne Projekt bzw. außerhalb des Projekts: nur im Speicher, gespeichert wird mit „Speichern unter …“ (seit 0.17.6)
    if (A.mem) {
      // ungespeichert: Taste, die direkt speichert (in der Browser-Version der einzige Weg, den Aufbau zu sichern); der Zustand in Worten steht in der Auswahl oben
      const un = document.createElement(A.dirty ? 'button' : 'span'); un.className = 'ae-unsaved' + (A.dirty ? ' dirty' : '');
      if (A.dirty) { un.type = 'button'; un.onclick = AE.saveNow; }
      un.textContent = A.dirty ? TR('● Speichern …') : A.saved ? TR('✓ gespeichert in {0}', A.saved) : TR('✓ gespeichert');
      if (!DATA.web) un.title = TR('Dieser Versuchsaufbau liegt nicht im geöffneten Projekt. Gespeichert wird nur mit „Speichern unter …“.');
      end.insertBefore(un, docBtn);
    }

    // ---------- Prüfleiste (unter dem Aufbau), Pins live und Bedienung (im Beschreibungsfeld) ----------
    const markG = el('g', { 'pointer-events': 'none' }, g);   // Dreiecke an Bauteilen mit Warnung/Fehler (seit 0.18.0)
    const hlG = el('g', { 'pointer-events': 'none' }, g);     // „Zeigen“-Rahmen
    const info = $('info'); info.hidden = false;
    const detOpen = Object.assign({ pins: false }, (vscode.getState() || {}).aeDet || {});
    const bar = document.createElement('details'); bar.className = 'ae-pk ae-bar'; bar.open = AE.pk === true; FOOT.querySelectorAll('.ae-bar').forEach((o) => o.remove()); FOOT.insertBefore(bar, FOOT.firstChild);   // in der Fußzeile neben Konsole und Beschreibung
    // Fehler (Kurzschluss, Pin überlastet …) klappen die Prüfung von selbst auf, Warnungen und Hinweise bleiben beim Symbol mit Anzahl und dem Dreieck am Bauteil.
    // AE.pk: undefined = von selbst, true/false = vom Nutzer auf- bzw. zugeklappt
    bar.addEventListener('click', (e) => { if (e.target.closest('summary')) AE.pk = !bar.open; });
    // seit 0.21.0 kein Warndreieck mehr in Menü- und Kopfleiste (Nutzer: doppelt) – nur die Prüfung unter der Zeichnung
    const mkDet = (key, title) => {
      const d = document.createElement('details'); d.className = 'ae-det ae-det-' + key; d.open = !!detOpen[key];
      d.addEventListener('toggle', () => { detOpen[key] = d.open; saveState({ aeDet: Object.assign({}, detOpen) }); });
      const s = document.createElement('summary'); s.textContent = title; d.appendChild(s);
      info.appendChild(d); return d;
    };
    const pinsBox = mkDet('pins', TR('Pins live'));
    // seit 0.20.0: „Bedienung“ steht nur noch im Handbuch (Kapitel 5)
    let lastBar = '', lastPins = '';
    const AE_TRI = '<svg class="tri" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 1.5 21h21z" fill="#f2b705" stroke="#8a5a00" stroke-width="1.2" stroke-linejoin="round"/><path d="M12 9v5.5" stroke="#3b2a00" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="17.6" r="1.3" fill="#3b2a00"/></svg>';
    const AE_OK = '<svg class="tri" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#1f9d55"/><path d="M7 12.5l3.2 3.2L17 9" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const AE_ERR = '<svg class="tri" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#e5534b"/><path d="M8.5 8.5l7 7m0-7-7 7" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>';
    const AE_INF = '<svg class="tri" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#3b82f6"/><path d="M12 11v6" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="7.4" r="1.4" fill="#fff"/></svg>';
    const LV = { fehler: '✖ ' + TR('Fehler'), warnung: '! ' + TR('Warnung'), hinweis: 'i ' + TR('Hinweis') };
    function showBar(probs) {
      const key = JSON.stringify(probs);
      if (key === lastBar) return;
      lastBar = key;
      bar.textContent = '';
      const n = { fehler: 0, warnung: 0, hinweis: 0 };
      probs.forEach((p) => { n[p.level] = (n[p.level] || 0) + 1; });
      const bad = n.fehler + n.warnung;
      bar.classList.toggle('has-f', n.fehler > 0); bar.classList.toggle('has-w', !n.fehler && n.warnung > 0); bar.classList.toggle('ok', !probs.length);
      // seit 0.21.0: zugeklappt nur Symbole mit Anzahl (✓ bzw. ✕ Fehler, ⚠ Warnungen, ⓘ Hinweise); Text im Tooltip, Details aufgeklappt
      const sum = document.createElement('summary');
      const parts = [];
      if (n.fehler) parts.push(n.fehler === 1 ? TR('1 Fehler') : TR('{0} Fehler', n.fehler));
      if (n.warnung) parts.push(n.warnung === 1 ? TR('1 Warnung') : TR('{0} Warnungen', n.warnung));
      if (n.hinweis) parts.push(n.hinweis === 1 ? TR('1 Hinweis') : TR('{0} Hinweise', n.hinweis));
      const label = TR('Prüfung des Aufbaus: {0}', probs.length ? parts.join(', ') : TR('in Ordnung'));
      sum.title = label; sum.setAttribute('aria-label', label);
      const ico = (svg, num, cls) => { const sp = document.createElement('span'); sp.className = 'pk-i ' + cls; sp.innerHTML = svg; if (num !== null) sp.appendChild(document.createTextNode(String(num))); sum.appendChild(sp); };
      if (!probs.length) ico(AE_OK, null, 'ok');
      if (n.fehler) ico(AE_ERR, n.fehler, 'f');
      if (n.warnung) ico(AE_TRI, n.warnung, 'w');
      if (n.hinweis) ico(AE_INF, n.hinweis, 'h');
      bar.appendChild(sum);
      if (!probs.length) { const row = document.createElement('div'); row.className = 'ae-okrow'; row.textContent = TR('Aufbau in Ordnung: kein Kurzschluss, LEDs mit Vorwiderstand, keine belegten Pins.'); bar.appendChild(row); }
      probs.forEach((p) => {
        const row = document.createElement('div'); row.className = 'ae-pr lv-' + p.level;
        const lv = document.createElement('span'); lv.className = 'lv ' + p.level; lv.textContent = LV[p.level] || ''; row.appendChild(lv);
        const tx = document.createElement('div'); tx.textContent = p.text;
        if (p.fix) { const fx = document.createElement('span'); fx.className = 'fx'; fx.textContent = TR('So behebst du es: {0}', p.fix); tx.appendChild(fx); }
        row.appendChild(tx);
        if (p.part) { const go = document.createElement('button'); go.type = 'button'; go.className = 'ae-go'; go.textContent = TR('Zeigen ›'); go.title = TR('{0} in der Zeichnung zeigen', p.part === 'Platine' ? p.pin || TR('Platine') : p.part); go.onclick = () => aeShow(p); row.appendChild(go); }
        else row.appendChild(document.createElement('span'));
        bar.appendChild(row);
      });
      { const hw = $('hx-warn'); if (hw) hw.hidden = true; }
      if (!probs.length && AE.pk === false) AE.pk = undefined;
      if (n.fehler && AE.pk !== false) bar.open = true;
      // Dreieck an jedem betroffenen Bauteil
      markG.textContent = '';
      const seen = {};
      probs.forEach((p) => {
        if (!(p.level === 'fehler' || p.level === 'warnung') || !p.part || p.part === 'Platine' || seen[p.part]) return;
        const rp = R.parts.find((x) => x.id === p.part); if (!rp) return;
        seen[p.part] = 1;
        const tg = el('g', { transform: 'translate(' + (rp.box[2] - 4) + ',' + (rp.box[1] - 4) + ')' }, markG);
        el('path', { d: 'M0,-9 L9,7 L-9,7 Z', fill: '#f2b705', stroke: '#8a5a00', 'stroke-width': 1, 'stroke-linejoin': 'round' }, tg);
        text(tg, 0, 5, '!', 10, '#3b2a00', 800);
      });
    }
    /** „Zeigen“: Bauteil bzw. Stift der Platine in die Mitte holen und 4 s gelb einrahmen */
    function aeShow(p) {
      hlG.textContent = '';
      let box = null, target = null;
      if (p.part && p.part !== 'Platine') {
        const rp = R.parts.find((x) => x.id === p.part); if (rp) box = rp.box;
        target = g.querySelector('.ae-part[data-id="' + p.part + '"]');
      } else if (p.pin) {
        const pinEl = [].find.call(g.querySelectorAll('[data-pin]'), (e) => { const t = e.querySelector('title'); return t && new RegExp('^' + p.pin + '([^0-9A-Z]|$)').test(t.textContent); });
        if (pinEl) { const k = 'Platine:' + pinEl.getAttribute('data-pin'); const q = R.pins[k]; if (q) box = [q[0] - 6, q[1] - 6, q[0] + 6, q[1] + 6]; target = pinEl; }
      }
      if (!box) return;
      const st = $('stage');
      if (target) {
        const r = target.getBoundingClientRect(), sr = st.getBoundingClientRect();
        st.scrollLeft += (r.left + r.width / 2) - (sr.left + sr.width / 2);
        st.scrollTop += (r.top + r.height / 2) - (sr.top + sr.height / 2);
      }
      st.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      el('rect', { x: box[0] - 10, y: box[1] - 10, width: box[2] - box[0] + 20, height: box[3] - box[1] + 20, rx: 10, fill: 'none', stroke: 'rgba(242,183,5,.35)', 'stroke-width': 9 }, hlG);
      el('rect', { x: box[0] - 10, y: box[1] - 10, width: box[2] - box[0] + 20, height: box[3] - box[1] + 20, rx: 10, fill: 'none', stroke: '#f2b705', 'stroke-width': 3, class: 'ae-hl' }, hlG);
      clearTimeout(AE.hlT); AE.hlT = setTimeout(() => { hlG.textContent = ''; }, 4000);
    }
    const pinsBody = document.createElement('div'); pinsBox.appendChild(pinsBody);
    function showPins(sc) {
      const rows = (sc ? sc.pins : []).map((p) => [p.pin + ' · ' + (p.arduino || ''), aeMode(p.mode) + (p.mode === 'input' && p.pull !== 'none' ? ', Pull-' + (p.pull === 'up' ? 'up' : 'down') : ''), aeLevelText(p), p.ma === null ? '' : Math.abs(p.ma).toFixed(1).replace('.', DEC) + ' mA']);
      const key = JSON.stringify(rows);
      if (key === lastPins) return;
      lastPins = key;
      pinsBody.innerHTML = '';
      const h = document.createElement('div'); h.className = 'ae-legend';
      h.innerHTML = '<span class="ae-c-hi">━ H = HIGH</span><span class="ae-c-lo">━ L = LOW</span><span class="ae-c-hi">╍ PWM</span><span class="ae-c-mid">━ ~ = ' + TR('dazwischen/analog') + '</span><span class="ae-c-off">┄ ' + TR('offen') + '</span><span class="ae-c-flow">• ' + TR('Strom') + '</span>';
      pinsBody.appendChild(h);
      if (!rows.length) { const n = document.createElement('p'); n.textContent = TR('Werte erscheinen, sobald die Simulation läuft.'); pinsBody.appendChild(n); return; }
      const t = document.createElement('table'); t.className = 'ae-pins';
      const hr = document.createElement('tr'); [TR('Pin'), TR('Modus'), TR('Wert'), TR('Strom')].forEach((x) => { const th = document.createElement('th'); th.textContent = x; hr.appendChild(th); }); t.appendChild(hr);
      rows.forEach((r) => { const tr = document.createElement('tr'); r.forEach((x) => { const td = document.createElement('td'); td.textContent = x; tr.appendChild(td); }); t.appendChild(tr); });
      pinsBody.appendChild(t);
    }
    showBar(A.checks || []);
    showPins(null);

    // ---------- Bearbeiten ----------
    const hitG = el('g', {}, g);
    const ghostG = el('g', { 'pointer-events': 'none' }, g);
    const selG = el('g', { 'pointer-events': 'none' }, g);
    const handleG = el('g', {}, g);
    // ---------- Messspitzen (seit 0.22.0) ----------
    // je Aufbau gemerkt (nur in dieser Sitzung): Netz-Knoten der Leitung + Klickpunkt; Nummer = Reihenfolge
    const probeG = el('g', {}, g);
    const probeList = () => AE.probes[part.key] || (AE.probes[part.key] = []);
    const PROBE_COL = '#f472b6';
    function probeNear(q, pts) {
      let best = null;
      for (let k = 0; k + 1 < pts.length; k++) {
        const a = pts[k], b = pts[k + 1], dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
        const u = L ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L)) : 0;
        const x = a[0] + u * dx, y = a[1] + u * dy, d = Math.hypot(q[0] - x, q[1] - y);
        if (!best || d < best.d) best = { d: d, p: [x, y] };
      }
      return best;
    }
    function probeAdd(wi, q) {
      const W = wires[wi]; if (!W || W.hidden) return;
      const pts = W.w.points, list = probeList();
      if (!q) q = pts[Math.floor(pts.length / 2)];
      if (list.length >= 8 || list.some((p) => p.node === W.w.node)) return;
      list.push({ node: W.w.node, x: q[0], y: q[1] });
      probeDraw(); probeSync();
    }
    function probeDel(k) { probeList().splice(k, 1); probeDraw(); probeSync(); }
    function probeSync() { if (typeof T !== 'undefined') T.dirty = true; if (lastS) update(lastOut, lastS); }
    function probeDraw() {
      probeG.textContent = '';
      const list = probeList();
      // Spitzen ohne Leitung (gelöscht) fallen weg
      for (let k = list.length - 1; k >= 0; k--) if (!wires.some((W) => !W.hidden && W.w.node === list[k].node)) list.splice(k, 1);
      list.forEach((pr, k) => {
        let best = null;
        wires.forEach((W) => { if (W.hidden || W.w.node !== pr.node) return; const c = probeNear([pr.x, pr.y], W.w.points); if (c && (!best || c.d < best.d)) best = c; });
        const G = el('g', { class: 'ae-probe', transform: 'translate(' + best.p[0].toFixed(1) + ',' + best.p[1].toFixed(1) + ')' }, probeG);
        el('line', { x1: 0, y1: 0, x2: 9, y2: -13, stroke: PROBE_COL, 'stroke-width': 1.8 }, G);
        el('circle', { r: 3.6, fill: PROBE_COL, stroke: '#111827', 'stroke-width': 1 }, G);
        const r = el('rect', { x: 9, y: -27, width: 62, height: 16, rx: 3, fill: '#1f2937', stroke: PROBE_COL, 'stroke-width': 1.2 }, G);
        const t = text(G, 15, -15.5, String(k + 1), 10.5, PROBE_COL, 700, 'start');
        const v = text(G, 26, -15.5, '', 10.5, '#f9fafb', 600, 'start');
        el('title', {}, G).textContent = TR('Messspitze {0} · Rechtsklick: entfernen', k + 1);
        G.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); probeDel(k); });
        G.addEventListener('pointerdown', (e) => { if (e.button === 0) e.stopPropagation(); });
        pr.r = r; pr.v = v; pr.t = t;
      });
    }
    function probeShow(sc, live) {
      probeList().forEach((pr) => {
        if (!pr.v) return;
        const net = sc ? sc.netOf[pr.node] : undefined;
        const v = net === undefined ? null : sc.v[net];
        const st = net === undefined ? 'offen' : sc.nets[net];
        const s = !live ? '' : st === 'kurz' ? '⚡' : v === null || v === undefined ? TR('offen') : v.toFixed(2).replace('.', DEC) + ' V';
        pr.v.textContent = s;
        pr.r.setAttribute('width', s ? 22 + s.length * 6.2 : 17);
      });
    }
    probeDraw();
    if (editing()) probeG.setAttribute('pointer-events', 'none');
    function unfocus() { const a = document.activeElement; if (a && a !== document.body && a.blur) a.blur(); }
    function svgPt(e) {
      const m = g.getScreenCTM(); if (!m) return [0, 0];
      const p = svgRoot().createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
      const q = p.matrixTransform(m.inverse());
      return [q.x, q.y];
    }
    function helpText() {
      [selBtn, wireBtn, textBtn].forEach((b) => { if (b) b.classList.remove('on'); });
      if (!editing()) { status.textContent = running ? '' : TR('Rechtsklick auf ein Bauteil: Infos'); return; }
      const on = AE.tool === 'wire' ? wireBtn : AE.tool === 'text' ? textBtn : selBtn;
      if (on) on.classList.add('on');
      status.textContent = AE.tool === 'wire' ? (wiring ? TR('Knickpunkte setzen, Ziel-Pin anklicken · Esc bricht ab') : TR('Start-Pin anklicken'))
        : AE.tool === 'text' ? TR('Auf die Fläche klicken, um einen Text zu setzen')
        : AE.sel && AE.sel.kind === 'wire' ? TR('Punkte ziehen · Doppelklick entfernt Knick · Rechtsklick: Farbe')
        : TR('Ziehen = verschieben · Rechtsklick = Eigenschaften');
    }
    function setTool(t) { AE.tool = t; wiring = null; ghostG.textContent = ''; if (t !== 'select') { AE.sel = null; showSel(); } helpText(); hitG.style.display = t === 'wire' ? '' : 'none'; }
    function toggleLib() { AE.libOpen = !AE.libOpen; saveState({ aeLib: AE.libOpen }); const l = $('ae-lib'); if (l) l.hidden = !AE.libOpen; if (libBtn) libBtn.classList.toggle('on', AE.libOpen); }
    function newId(typ) {
      const pre = (LANG === 'en' && AE_PREFIX_EN[typ]) || AE_PREFIX[typ] || 'X';
      for (let n = 1; ; n++) { const id = pre + n; if (!A.config.bauteile.some((p) => p.id === id)) return id; }
    }
    /** Beine, die auf Steckbrett-Löchern liegen, mit unsichtbaren Drähten verbinden */
    function plug(cfg, p) {
      aeGrid(p);
      cfg.draehte = cfg.draehte.filter((w) => !(w.farbe === 'keine' && (w.from.indexOf(p.id + ':') === 0 || w.to.indexOf(p.id + ':') === 0)));
      if (p.typ === 'steckbrett' || p.typ === 'verteiler') return;
      const L = aeLibEntry(p.typ); if (!L) return;
      const boards = cfg.bauteile.filter((q) => q.typ === 'steckbrett' && q.id !== p.id);
      if (!boards.length) return;
      const holes = [];
      boards.forEach((bb) => { Object.keys(R.pins).forEach((k) => { if (k.indexOf(bb.id + ':') === 0) holes.push([k, R.pins[k]]); }); });
      // erst einrasten: nächstes Loch zum ersten Bein
      const names = Object.keys(L.pins);
      let best = null;
      names.forEach((n) => { const q = aePinPos(p, L.pins[n][0], L.pins[n][1]); holes.forEach((h) => { const d = Math.hypot(h[1][0] - q[0], h[1][1] - q[1]); if (d < 9 && (!best || d < best.d)) best = { d: d, dx: h[1][0] - q[0], dy: h[1][1] - q[1] }; }); });
      if (!best) return;
      p.x += best.dx; p.y += best.dy;
      names.forEach((n) => {
        const q = aePinPos(p, L.pins[n][0], L.pins[n][1]);
        const h = holes.find((hh) => Math.hypot(hh[1][0] - q[0], hh[1][1] - q[1]) < 3);
        if (h) cfg.draehte.push({ from: p.id + ':' + n, to: h[0], farbe: 'keine', punkte: [] });
      });
    }
    function commit(cfg) { aeSave(part.key, cfg); }
    function rotateSel(id) {
      id = id || (AE.sel && AE.sel.kind === 'part' ? AE.sel.id : null); if (!id) return;
      const cfg = aeClone(A.config); const p = cfg.bauteile.find((x) => x.id === id); if (!p) return;
      p.drehung = ((p.drehung || 0) + 90) % 360; plug(cfg, p); commit(cfg);
    }
    function deleteSel(s) {
      s = s || AE.sel; if (!s) return;
      const cfg = aeClone(A.config);
      if (s.kind === 'part') { const id = s.id; cfg.bauteile = cfg.bauteile.filter((p) => p.id !== id); cfg.draehte = cfg.draehte.filter((w) => w.from.indexOf(id + ':') !== 0 && w.to.indexOf(id + ':') !== 0); }
      if (s.kind === 'wire') cfg.draehte.splice(s.i, 1);
      if (s.kind === 'text') cfg.texte.splice(s.i, 1);
      AE.sel = null; aeCloseCtx(); commit(cfg);
    }
    function undo() {
      const h = AE.hist[part.key]; if (!h || !h.length) return;
      (AE.redo[part.key] = AE.redo[part.key] || []).push(aeClone(A.config));
      AE.sel = null; aeCloseCtx(); aeSave(part.key, h.pop(), true);
    }
    /** Wiederholen: nimmt das letzte Rückgängig zurück; jede neue Änderung leert den Stapel */
    function redo() {
      const r = AE.redo[part.key]; if (!r || !r.length) return;
      (AE.hist[part.key] = AE.hist[part.key] || []).push(aeClone(A.config));
      AE.sel = null; aeCloseCtx(); aeSave(part.key, r.pop(), true);
    }
    // ---------- Werkzeuge am Bauteil (seit 0.18.0): schwebende Leiste über dem ausgewählten Bauteil ----------
    const FTB_ICON = {
      info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
      rot: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v5h-5"/></svg>',
      lab: '<svg viewBox="0 0 24 24"><path d="M4 18 9 6h1l5 12M6 14h7"/><path d="M17 9l3 3-3 3"/></svg>',
      del: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
      prop: '<svg viewBox="0 0 24 24"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>',
      bend: '<svg viewBox="0 0 24 24"><path d="M4 18h6V8h10"/><path d="M4 6l16 12" stroke-dasharray="2 3"/></svg>',
    };
    /** Kontextmenü (Eigenschaften) direkt unter der Leiste öffnen */
    function ftbProps(kind, ref) {
      const f = $('ae-ftb'); const r = f ? f.getBoundingClientRect() : { left: 200, bottom: 200 };
      AE.ctx = { kind: kind, ref: ref, x: r.left, y: r.bottom + 6 }; openCtx();
    }
    function ftbClose() { const o = $('ae-ftb'); if (o) o.remove(); clearTimeout(AE.ftbT); }
    function ftbShow(id, items, elx) {
      ftbClose();
      const rpG = elx || (parts[id] && parts[id].g); if (!rpG) return;
      const f = document.createElement('div'); f.id = 'ae-ftb'; f.setAttribute('role', 'toolbar'); f.setAttribute('aria-label', TR('Werkzeuge für {0}', id));
      items.forEach((it) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = it[3] || ''; b.title = it[1];
        b.innerHTML = FTB_ICON[it[0]]; const sp = document.createElement('span'); sp.textContent = it[1]; b.appendChild(sp);
        b.addEventListener('pointerdown', (e) => e.stopPropagation());
        b.onclick = (e) => { e.stopPropagation(); it[2](); };
        f.appendChild(b);
      });
      f.addEventListener('pointerenter', () => clearTimeout(AE.ftbT));
      f.addEventListener('pointerleave', () => { if (!editing()) AE.ftbT = setTimeout(ftbClose, 350); });
      $('stage-box').appendChild(f);   // verschwindet mit der Ansicht (bis 0.26.0 blieb die Leiste über Signale, Pins usw. stehen)
      AE.ftbPlace = () => ftbPlace(id, elx);
      ftbPlace(id, elx); requestAnimationFrame(() => ftbPlace(id, elx));
    }
    function ftbPlace(id, elx) {
      const f = $('ae-ftb'); const rpG = elx || (parts[id] && parts[id].g); if (!f || !rpG) return;
      const r = rpG.getBoundingClientRect(), sr = $('stage').getBoundingClientRect();
      const fw = f.offsetWidth || 70 * f.childElementCount, fh = f.offsetHeight || 60;
      let x = r.left + r.width / 2 - fw / 2, y = r.top - fh - 12;
      if (y < sr.top + 2) y = r.bottom + 12;
      x = Math.max(sr.left + 2, Math.min(x, sr.right - fw - 2));
      f.style.left = x + 'px'; f.style.top = y + 'px';
      f.hidden = r.bottom < sr.top || r.top > sr.bottom;
    }
    function labelHint(id) {
      const lt = parts[id] && parts[id].lab; if (!lt) return;
      AE.sel = { kind: 'part', id: id }; showSel();
      lt.classList.add('ae-lab-hl');
      status.textContent = TR('Bezeichnung von {0} mit der Maus an die gewünschte Stelle ziehen', id);
    }
    function labelDrag(e, id, lt) {
      if (!editing() || AE.tool !== 'select' || e.button !== 0) return;
      e.preventDefault(); e.stopPropagation(); unfocus();
      const q0 = svgPt(e); let moved = false;
      const move = (ev) => { const q = svgPt(ev); const dx = q[0] - q0[0], dy = q[1] - q0[1]; if (Math.abs(dx) + Math.abs(dy) > 2) moved = true; lt.setAttribute('transform', 'translate(' + dx + ',' + dy + ')'); };
      const up = (ev) => {
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
        if (!moved) { lt.removeAttribute('transform'); AE.sel = { kind: 'part', id: id }; showSel(); return; }
        const q = svgPt(ev); const cfg = aeClone(A.config); const p = cfg.bauteile.find((x) => x.id === id); if (!p) return;
        const b0 = p.bez || [0, 0]; p.bez = [Math.round(b0[0] + q[0] - q0[0]), Math.round(b0[1] + q[1] - q0[1])];
        AE.sel = { kind: 'part', id: id }; commit(cfg);
      };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    }
    function showSel() {
      selG.textContent = ''; handleG.textContent = '';
      if (editing() && AE.sel && AE.sel.kind === 'part' && parts[AE.sel.id]) {
        const id = AE.sel.id;
        ftbShow(id, [['prop', TR('Eigenschaften …'), () => ftbProps('part', id)], ['info', TR('Beschreibung'), () => { const p = cfgPart(id); if (p) post('partInfo', { typ: p.typ }); }],
          ['rot', TR('Drehen (R)'), () => rotateSel(id)], ['lab', TR('Bezeichnung'), () => labelHint(id)], ['del', TR('Löschen'), () => deleteSel({ kind: 'part', id: id }), 'dg']]);
      } else if (editing() && AE.sel && AE.sel.kind === 'wire' && wires[AE.sel.i] && wires[AE.sel.i].line) {
        const wi = AE.sel.i;
        const items = [['prop', TR('Farbe …'), () => ftbProps('wire', wi)]];
        if ((A.config.draehte[wi].punkte || []).length) items.push(['bend', TR('Knicke weg'), () => { const cfg = aeClone(A.config); cfg.draehte[wi].punkte = []; commit(cfg); }]);
        items.push(['del', TR('Löschen'), () => deleteSel({ kind: 'wire', i: wi }), 'dg']);
        ftbShow('wire' + wi, items, wires[wi].line);
      } else if (editing() || !$('ae-ftb') || !AE.ftbHover) ftbClose();
      if (!editing() || !AE.sel) { helpText(); return; }
      if (AE.sel.kind === 'part') {
        const rp = R.parts.find((x) => x.id === AE.sel.id); if (!rp) { AE.sel = null; return; }
        el('rect', { x: rp.box[0] - 5, y: rp.box[1] - 5, width: rp.box[2] - rp.box[0] + 10, height: rp.box[3] - rp.box[1] + 10, rx: 6, fill: 'none', stroke: '#4ea1f3', 'stroke-width': 2, 'stroke-dasharray': '5 3' }, selG);
      } else if (AE.sel.kind === 'wire') {
        const W = wires[AE.sel.i]; if (!W || !W.line) { AE.sel = null; return; }
        W.selLine = el('polyline', { points: W.line.getAttribute('points'), fill: 'none', stroke: '#4ea1f3', 'stroke-width': 8, opacity: 0.45, 'stroke-linejoin': 'round' }, selG);
        wireHandles(W);
      } else if (AE.sel.kind === 'text') {
        const t = texts[AE.sel.i]; if (!t) { AE.sel = null; return; }
        const bb = t.getBBox();
        el('rect', { x: bb.x - 4, y: bb.y - 3, width: bb.width + 8, height: bb.height + 6, rx: 4, fill: 'none', stroke: '#4ea1f3', 'stroke-width': 2, 'stroke-dasharray': '5 3' }, selG);
      }
      helpText();
    }

    // ---------- Draht nachträglich ändern (Griffe) ----------
    const snap6 = (q) => [Math.round(q[0] / 6) * 6, Math.round(q[1] / 6) * 6];
    /** doppelte und auf einer Geraden liegende Knickpunkte entfernen (Enden bleiben) */
    function tidy(pts) {
      let a = pts.filter((q, k) => k === 0 || Math.abs(q[0] - pts[k - 1][0]) + Math.abs(q[1] - pts[k - 1][1]) > 0.5);
      let changed = true;
      while (changed && a.length > 2) {
        changed = false;
        for (let k = 1; k < a.length - 1; k++) {
          const p = a[k - 1], q = a[k], r = a[k + 1];
          if ((Math.abs(p[0] - q[0]) < 0.5 && Math.abs(q[0] - r[0]) < 0.5) || (Math.abs(p[1] - q[1]) < 0.5 && Math.abs(q[1] - r[1]) < 0.5)) { a.splice(k, 1); changed = true; break; }
        }
      }
      return a;
    }
    function previewWire(W, pts) {
      const s = ptsAttr(pts);
      [W.line, W.halo, W.hit, W.dash, W.glow, W.flow].forEach((x) => { if (x) x.setAttribute('points', s); });
      if (W.selLine) W.selLine.setAttribute('points', s);
    }
    function wireHandles(W) {
      const pts = W.w.points.map((q) => q.slice());
      const n = pts.length;
      for (let k = 0; k < n - 1; k++) {
        const a = pts[k], b = pts[k + 1];
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 20) continue;
        const h = el('circle', { class: 'ae-h ae-h-mid', cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2, r: 4 }, handleG);
        el('title', {}, h).textContent = TR('Ziehen: Knick einfügen bzw. Teilstück verschieben');
        h.addEventListener('pointerdown', (e) => handleDrag(e, W, pts, 'seg', k));
        ctxOn(h, 'wire', () => W.i);
      }
      pts.forEach((q, k) => {
        const end = k === 0 || k === n - 1;
        let h;
        if (end) { h = el('circle', { class: 'ae-h ae-h-end', cx: q[0], cy: q[1], r: 5.5 }, handleG); el('title', {}, h).textContent = TR('Ende auf einen anderen Pin ziehen'); }
        else {
          h = el('rect', { class: 'ae-h ae-h-pt', x: q[0] - 4.5, y: q[1] - 4.5, width: 9, height: 9, rx: 1.5 }, handleG);
          el('title', {}, h).textContent = TR('Knickpunkt ziehen · Doppelklick entfernt ihn');
          h.addEventListener('dblclick', (e) => { e.stopPropagation(); const np = pts.slice(); np.splice(k, 1); saveWirePts(W.i, tidy(np)); });
        }
        h.addEventListener('pointerdown', (e) => handleDrag(e, W, pts, end ? (k === 0 ? 'from' : 'to') : 'pt', k));
        ctxOn(h, 'wire', () => W.i);
      });
    }
    function saveWirePts(i, pts, from, to) {
      const cfg = aeClone(A.config); const w = cfg.draehte[i]; if (!w) return;
      w.punkte = pts.slice(1, -1).map((q) => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10]);
      if (from) w.from = from; if (to) w.to = to;
      AE.sel = { kind: 'wire', i: i }; commit(cfg);
    }
    function handleDrag(e0, W, pts, mode, k) {
      if (e0.button !== 0 || e0.detail > 1) return;
      e0.preventDefault(); e0.stopPropagation(); unfocus();
      const q0 = svgPt(e0);
      let np = pts, moved = false;
      if (mode === 'from' || mode === 'to') hitG.style.display = '';
      const hTarget = e0.target;
      const move = (e) => {
        const raw = svgPt(e), q = snap6(raw);
        if (!moved && Math.hypot(raw[0] - q0[0], raw[1] - q0[1]) < 3) return;
        if (!moved) hTarget.setAttribute('pointer-events', 'none');
        moved = true;
        np = pts.map((p) => p.slice());
        if (mode === 'pt') np[k] = q;
        else if (mode === 'seg') {
          // waagrechtes/senkrechtes Teilstück parallel verschieben (rechtwinklig bleiben); an einem Ende neuer Knick
          const a = pts[k], b = pts[k + 1], hz = Math.abs(a[1] - b[1]) < 0.5, vt = Math.abs(a[0] - b[0]) < 0.5;
          if (hz || vt) {
            const na = hz ? [a[0], q[1]] : [q[0], a[1]], nb = hz ? [b[0], q[1]] : [q[0], b[1]];
            const head = np.slice(0, k + 1), tail = np.slice(k + 1);
            if (k === 0) head.push(na); else head[head.length - 1] = na;
            if (k + 1 === np.length - 1) tail.unshift(nb); else tail[0] = nb;
            np = head.concat(tail);
          } else np.splice(k + 1, 0, q);
        } else if (mode === 'from') np[0] = raw;
        else np[np.length - 1] = raw;
        previewWire(W, np);
        e0.target.setAttribute(e0.target.tagName === 'rect' ? 'x' : 'cx', (mode === 'pt' ? q[0] - 4.5 : raw[0]));
      };
      const up = (e) => {
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
        hTarget.removeAttribute('pointer-events');
        const hit = moved && (mode === 'from' || mode === 'to') ? document.elementsFromPoint(e.clientX, e.clientY).find((x) => x.getAttribute && x.getAttribute('data-t')) : null;
        if (mode === 'from' || mode === 'to') hitG.style.display = AE.tool === 'wire' ? '' : 'none';
        if (!moved) return;
        if (mode === 'from' || mode === 'to') {
          const w = A.config.draehte[W.i];
          const t = hit ? hit.getAttribute('data-t') : null;
          const other = mode === 'from' ? w.to : w.from;
          if (!t || t === other) { previewWire(W, pts); showSel(); return; }
          const keep = pts.map((p) => p.slice()); keep[mode === 'from' ? 0 : keep.length - 1] = R.pins[t] || svgPt(e);
          saveWirePts(W.i, tidy(keep), mode === 'from' ? t : null, mode === 'to' ? t : null);
          return;
        }
        saveWirePts(W.i, tidy(np));
      };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    }

    // ---------- Kontextmenü (Rechtsklick): Eigenschaften und Befehle ----------
    function ctxField(m, label, input) { const l = document.createElement('label'); l.appendChild(document.createTextNode(label)); l.appendChild(input); m.appendChild(l); return input; }
    function inputEl(type, value) { const i = document.createElement('input'); i.type = type; if (type === 'checkbox') i.checked = !!value; else i.value = value; return i; }
    function selectEl(opts, value) { const s = document.createElement('select'); opts.forEach((o) => { const op = document.createElement('option'); op.value = o[0]; op.textContent = o[1].replace(/(\d),(\d)/g, '$1' + DEC + '$2'); s.appendChild(op); }); s.value = value; return s; }
    function ctxItem(m, label, key, fn) { const d = document.createElement('div'); d.className = 'ae-ci'; d.setAttribute('role', 'menuitem'); const s = document.createElement('span'); s.textContent = label; d.appendChild(s); if (key) { const k = document.createElement('kbd'); k.textContent = key; d.appendChild(k); } d.onclick = () => fn(); m.appendChild(d); return d; }
    function ctxSep(m) { const d = document.createElement('div'); d.className = 'ae-cs'; m.appendChild(d); }
    function ctxHead(m, title, sub) { const d = document.createElement('div'); d.className = 'ae-ch'; d.textContent = title; if (sub) { const s = document.createElement('small'); s.textContent = sub; d.appendChild(s); } m.appendChild(d); }
    function partProps(m, p) {
      const idIn = ctxField(m, TR('Name'), inputEl('text', p.id));
      idIn.onchange = () => {
        const nid = idIn.value.trim();
        if (!/^[A-Za-z][A-Za-z0-9_]{0,11}$/.test(nid) || nid.toLowerCase() === 'platine' || A.config.bauteile.some((q) => q.id === nid)) { idIn.value = p.id; return; }
        const cfg = aeClone(A.config); const q = cfg.bauteile.find((x) => x.id === p.id); q.id = nid;
        cfg.draehte.forEach((w) => { if (w.from.indexOf(p.id + ':') === 0) w.from = nid + w.from.slice(p.id.length); if (w.to.indexOf(p.id + ':') === 0) w.to = nid + w.to.slice(p.id.length); });
        AE.sel = { kind: 'part', id: nid }; if (AE.ctx) AE.ctx.ref = nid; commit(cfg);
      };
      const set = (k, v) => { const cfg = aeClone(A.config); const q = cfg.bauteile.find((x) => x.id === p.id); q.eig = q.eig || {}; q.eig[k] = v; commit(cfg); };
      const e = p.eig || {};
      if (p.typ === 'widerstand') { const s = ctxField(m, TR('Widerstand'), selectEl([[100, '100 Ω'], [150, '150 Ω'], [220, '220 Ω'], [330, '330 Ω'], [470, '470 Ω'], [680, '680 Ω'], [1000, '1 kΩ'], [2200, '2,2 kΩ'], [4700, '4,7 kΩ'], [10000, '10 kΩ'], [22000, '22 kΩ'], [47000, '47 kΩ'], [100000, '100 kΩ']], String(aeNum(e.ohm, 220)))); s.onchange = () => set('ohm', Number(s.value)); }
      if (p.typ === 'kondensator') {
        const C = [[0.001, '1 nF'], [0.0047, '4,7 nF'], [0.01, '10 nF'], [0.047, '47 nF'], [0.1, '100 nF'], [0.47, '470 nF'], [1, '1 µF'], [4.7, '4,7 µF'], [10, '10 µF'], [47, '47 µF'], [100, '100 µF'], [470, '470 µF'], [1000, '1000 µF']], v = aeNum(e.uf, 10);
        if (!C.some((c) => c[0] === v)) C.push([v, String(v).replace('.', DEC) + ' µF']);
        const s = ctxField(m, TR('Kapazität'), selectEl(C, String(v))); s.onchange = () => set('uf', Number(s.value));
      }
      if (p.typ === 'spule') {
        const s = ctxField(m, TR('Induktivität'), selectEl([[0.1, '100 µH'], [0.22, '220 µH'], [0.47, '470 µH'], [1, '1 mH'], [2.2, '2,2 mH'], [4.7, '4,7 mH'], [10, '10 mH'], [22, '22 mH'], [47, '47 mH'], [100, '100 mH']], String(aeNum(e.mh, 10)))); s.onchange = () => set('mh', Number(s.value));
      }
      if (p.typ === 'led' || p.typ === 'siebenseg') { const s = ctxField(m, TR('Farbe'), selectEl([['rot', TR('rot')], ['gruen', TR('grün')], ['gelb', TR('gelb')], ['blau', TR('blau')], ['weiss', TR('weiß')]], String(e.farbe || 'rot').replace('ü', 'ue').replace('ß', 'ss'))); s.onchange = () => set('farbe', s.value); }
      if (p.typ === 'siebenseg') { const s = ctxField(m, TR('Gemeinsamer Anschluss'), selectEl([['kathode', TR('Kathode (COM an GND)')], ['anode', TR('Anode (COM an 3,3 V)')]], String(e.gemeinsam || 'kathode'))); s.onchange = () => set('gemeinsam', s.value); }
      if (p.typ === 'taster' || p.typ === 'tastatur') { const c = ctxField(m, TR('prellt'), inputEl('checkbox', e.prellt)); c.onchange = () => set('prellt', c.checked); }
      if (p.typ === 'schalter') { const s = ctxField(m, TR('Start-Stellung'), selectEl([['0', TR('1–2 verbunden')], ['1', TR('2–3 verbunden')]], String(aeNum(e.stellung, 0)))); s.onchange = () => set('stellung', Number(s.value)); }
      if (p.typ === 'reed') { const c = ctxField(m, TR('Magnet am Start'), inputEl('checkbox', e.magnet)); c.onchange = () => set('magnet', c.checked); }
      if (p.typ === 'dip8') { const n = ctxField(m, TR('Start-Stellung (0 … 255, Schalter 1 = 1)'), inputEl('number', aeNum(e.stellung, 0))); n.min = 0; n.max = 255; n.onchange = () => set('stellung', Math.max(0, Math.min(255, Math.round(Number(n.value) || 0)))); }
      if (p.typ === 'endschalter') { const c = ctxField(m, TR('Am Start betätigt'), inputEl('checkbox', e.betaetigt)); c.onchange = () => set('betaetigt', c.checked); }
      if (p.typ === 'pir') { const n = ctxField(m, TR('Haltezeit s'), inputEl('number', aeNum(e.halte, 3))); n.min = 0.3; n.max = 300; n.step = 0.1; n.onchange = () => set('halte', Math.max(0.3, Math.min(300, Number(n.value) || 3))); }
      if (p.typ === 'ultraschall') { const n = ctxField(m, TR('Abstand am Start cm'), inputEl('number', aeNum(e.abstand, 20))); n.min = 2; n.max = 400; n.onchange = () => set('abstand', Math.max(2, Math.min(400, Number(n.value) || 20))); }
      if (p.typ === 'poti') {
        const s = ctxField(m, TR('Widerstand'), selectEl([[1000, '1 kΩ'], [10000, '10 kΩ'], [100000, '100 kΩ']], String(aeNum(e.ohm, 10000)))); s.onchange = () => set('ohm', Number(s.value));
        const n = ctxField(m, TR('Start-Stellung %'), inputEl('number', aeNum(e.start, 50))); n.min = 0; n.max = 100; n.onchange = () => set('start', Math.max(0, Math.min(100, Number(n.value) || 0)));
      }
      if (p.typ === 'ldr') { const n = ctxField(m, TR('Helligkeit am Start %'), inputEl('number', aeNum(e.hell, 50))); n.min = 0; n.max = 100; n.onchange = () => set('hell', Math.max(0, Math.min(100, Number(n.value) || 0))); }
      if (p.typ === 'tmp36' || p.typ === 'ntc') { const n = ctxField(m, TR('Temperatur am Start °C'), inputEl('number', aeNum(e.temperatur, 20))); n.min = -40; n.max = 125; n.onchange = () => set('temperatur', Math.max(-40, Math.min(125, Number(n.value) || 0))); }
      if (p.typ === 'lm75') {
        const n = ctxField(m, TR('Temperatur am Start °C'), inputEl('number', aeNum(e.temperatur, 20))); n.min = -55; n.max = 125; n.step = 0.5; n.onchange = () => set('temperatur', Math.max(-55, Math.min(125, Number(n.value) || 0)));
        const s = ctxField(m, TR('I2C-Adresse'), selectEl([0, 1, 2, 3, 4, 5, 6, 7].map((k) => ['0x4' + (8 + k).toString(16).toUpperCase(), '0x4' + (8 + k).toString(16).toUpperCase() + ' (A2 A1 A0 = ' + k.toString(2).padStart(3, '0') + ')']), String(e.adresse || '0x48'))); s.onchange = () => set('adresse', s.value);
      }
      if (p.typ === 'bh1750') { const n = ctxField(m, TR('Helligkeit am Start lx'), inputEl('number', aeNum(e.lux, 300))); n.min = 0; n.max = 100000; n.onchange = () => set('lux', Math.max(0, Math.min(100000, Number(n.value) || 0))); }
      if (p.typ === 'ds3231') {
        const v = String(e.startzeit || 'pc'), fest = /^\d/.test(v);
        const s = ctxField(m, TR('Startzeit'), selectEl([['pc', TR('PC-Zeit')], ['fest', TR('feste Zeit')], ['ungestellt', TR('nicht gestellt')]], fest ? 'fest' : v));
        s.onchange = () => { set('startzeit', s.value === 'fest' ? new Date().getFullYear() + '-01-01T08:00:00' : s.value); openCtx(); };
        if (fest) { const d = inputEl('datetime-local', v); d.step = 1; d.min = '2000-01-01T00:00:00'; d.max = '2099-12-31T23:59:59'; ctxField(m, TR('Zeit'), d); d.onchange = () => { if (d.value && d.checkValidity()) set('startzeit', d.value); else d.value = v; }; }
        const n = ctxField(m, TR('Temperatur °C'), inputEl('number', aeNum(e.temperatur, 20))); n.min = -40; n.max = 85; n.step = 0.25; n.onchange = () => set('temperatur', Math.max(-40, Math.min(85, Number(n.value) || 0)));
      }
      if (p.typ === 'verteiler') { const n = ctxField(m, TR('Länge (px)'), inputEl('number', aeNum(e.laenge, 600))); n.min = 120; n.step = 18; n.onchange = () => set('laenge', Math.max(120, Number(n.value) || 600)); }
      if (p.typ === 'lcd1602') { const s = ctxField(m, TR('I2C-Adresse'), selectEl([['0x27', '0x27'], ['0x3F', '0x3F']], String(e.adresse || '0x27'))); s.onchange = () => set('adresse', s.value); }
    }
    const wireColors = () => [['', TR('automatisch')], ['schwarz', TR('schwarz')], ['rot', TR('rot')], ['gruen', TR('grün')], ['gelb', TR('gelb')], ['blau', TR('blau')], ['orange', 'orange'], ['weiss', TR('weiß')], ['violett', TR('violett')], ['pink', 'pink'], ['grau', TR('grau')], ['braun', TR('braun')], ['tuerkis', TR('türkis')]]; // Werte seit 0.18.2 ASCII
    function openCtx() {
      const c = AE.ctx; if (!c) return;
      const old = $('ae-ctx'); if (old) old.remove();
      const m = document.createElement('div'); m.id = 'ae-ctx'; m.setAttribute('role', 'menu');
      m.addEventListener('contextmenu', (e) => e.preventDefault());
      if (c.kind === 'aufbau') {
        ctxHead(m, TR('Versuchsaufbau'), A.mem ? (A.dirty ? TR('nicht gespeichert') : TR('außerhalb des Projekts') + (A.saved ? ': ' + A.saved : '')) : String(part.key));
        const nm = ctxField(m, TR('Name'), inputEl('text', A.title));
        nm.className = 'ae-name'; nm.maxLength = 60;
        nm.onchange = () => { const v = nm.value.trim(); if (!v) { nm.value = A.title; return; } const cfg = aeClone(A.config); cfg.titel = v; commit(cfg); };
        const au = document.createElement('textarea'); au.className = 'ae-aufgabe'; au.rows = 3; au.value = A.config.aufgabe || '';
        const al = document.createElement('label'); al.className = 'ae-col'; al.appendChild(document.createTextNode(TR('Aufgabe'))); al.appendChild(au); m.appendChild(al);
        au.onchange = () => { const cfg = aeClone(A.config); cfg.aufgabe = au.value.trim(); commit(cfg); };
        if (running && !editing()) { nm.disabled = true; au.disabled = true; const n = document.createElement('div'); n.className = 'ae-cn'; n.textContent = TR('Zum Ändern die Simulation anhalten.'); m.appendChild(n); }
        ctxSep(m);
        ctxItem(m, TR('Öffnen …'), '', () => { aeCloseCtx(); post('aufbauOpen'); }).classList.add('ae-openbtn');
        ctxItem(m, TR('Speichern unter …'), A.mem ? TR('Strg+S') : '', () => { aeCloseCtx(); post('aufbauSaveAs', { key: part.key }); }).classList.add('ae-saveasbtn');
        ctxItem(m, DATA.web ? TR('Pins für den Sketch kopieren') : TR('Pins in Sketch übernehmen'), '', () => { aeCloseCtx(); post('aufbauPins', { key: part.key }); }).classList.add('ae-pinsbtn');
        ctxSep(m);
        ctxItem(m, A.mem ? TR('Versuchsaufbau schließen …') : TR('Versuchsaufbau löschen …'), '', () => { aeCloseCtx(); post('aufbauDelete', { key: part.key }); }).classList.add('ae-delbtn', 'ae-danger');
      } else if (c.kind === 'part') {
        const p = cfgPart(c.ref); if (!p) { AE.ctx = null; return; }
        const lib = (aeLibEntry(p.typ) || {}).name || p.typ;
        ctxHead(m, p.id, lib);
        if (p.typ === 'at24c02' && AE.memOf && AE.memOf[p.id]) {
          ctxItem(m, TR('Inhalt ansehen'), '', () => { const x = c.x, y = c.y; aeCloseCtx(); AE.hex = { key: part.key, id: p.id, x: x, y: y }; hexShow(); });
          ctxItem(m, TR('Inhalt löschen'), '', () => { aeCloseCtx(); post('sceneParam', { name: 'x' + A.config.bauteile.findIndex((q) => q.id === p.id), value: 0 }); });
          ctxSep(m);
        }
        if (p.typ === 'wlan' && AE.wlanOf && AE.wlanOf[p.id] && AE.wlanOf[p.id].kann) {
          const w = AE.wlanOf[p.id], netz = (on) => () => { aeCloseCtx(); post('sceneParam', { name: 'n' + A.config.bauteile.findIndex((q) => q.id === p.id), value: on ? 1 : 0 }); };
          ctxItem(m, TR('Simuliertes Netz'), w.echt ? '' : '✓', netz(false)).classList.add('ae-netsim');
          ctxItem(m, TR('Echtes Netz'), w.echt ? '✓' : '', netz(true)).classList.add('ae-netecht');
          ctxSep(m);
        }
        if (editing()) {
          partProps(m, p);
          ctxSep(m);
          ctxItem(m, TR('Beschreibung …'), '', () => { aeCloseCtx(); post('partInfo', { typ: p.typ }); });
          ctxItem(m, TR('Drehen um 90°'), 'R', () => rotateSel(p.id));
          ctxItem(m, TR('Bezeichnung verschieben'), '', () => { aeCloseCtx(); labelHint(p.id); });
          if (p.bez) ctxItem(m, TR('Bezeichnung zurücksetzen'), '', () => { aeCloseCtx(); const cfg = aeClone(A.config); delete cfg.bauteile.find((x) => x.id === p.id).bez; commit(cfg); });
          ctxItem(m, TR('Löschen'), TR('Entf'), () => deleteSel({ kind: 'part', id: p.id }));
        } else {
          ctxItem(m, TR('Beschreibung …'), '', () => { aeCloseCtx(); post('partInfo', { typ: p.typ }); });
          const n = document.createElement('div'); n.className = 'ae-cn'; n.textContent = TR('Eigenschaften ändern: erst bearbeiten.'); m.appendChild(n);
          ctxSep(m);
          ctxItem(m, TR('Versuchsaufbau bearbeiten'), '', () => { if (running) post('pause'); AE.edit = true; AE.sel = { kind: 'part', id: p.id }; choose(curScenario); });
        }
      } else if (c.kind === 'wire') {
        const w = A.config.draehte[c.ref]; if (!w) { AE.ctx = null; return; }
        ctxHead(m, TR('Draht'), (w.from + ' → ' + w.to).replace(/Platine:/g, TR('Platine') + ':'));
        const s = ctxField(m, TR('Farbe'), selectEl(wireColors(), (w.farbe || '').replace(/ü/g, 'ue').replace(/ß/g, 'ss')));
        s.onchange = () => { const cfg = aeClone(A.config); cfg.draehte[c.ref].farbe = s.value; commit(cfg); };
        if (AE.lastWireMa && AE.lastWireMa[c.ref] !== undefined) { const n = document.createElement('div'); n.className = 'ae-cn'; n.textContent = TR('Strom zuletzt: {0} mA', Math.abs(AE.lastWireMa[c.ref]).toFixed(2).replace('.', DEC)); m.appendChild(n); }
        ctxSep(m);
        ctxItem(m, TR('Messspitze setzen'), '', () => { aeCloseCtx(); probeAdd(c.ref, AE.ctxPt || null); });
        ctxItem(m, TR('Knickpunkte entfernen'), '', () => { const cfg = aeClone(A.config); cfg.draehte[c.ref].punkte = []; commit(cfg); });
        ctxItem(m, TR('Löschen'), TR('Entf'), () => deleteSel({ kind: 'wire', i: c.ref }));
      } else if (c.kind === 'text') {
        const t = A.config.texte[c.ref]; if (!t) { AE.ctx = null; return; }
        ctxHead(m, TR('Beschriftung'));
        const tx = ctxField(m, TR('Text'), inputEl('text', t.text));
        tx.onchange = () => { const v = tx.value.trim(); const cfg = aeClone(A.config); if (v) cfg.texte[c.ref].text = v; else { cfg.texte.splice(c.ref, 1); AE.sel = null; aeCloseCtx(); } commit(cfg); };
        const sz = ctxField(m, TR('Größe'), selectEl([[10, '10'], [12, '12'], [14, '14'], [16, '16'], [20, '20'], [24, '24'], [32, '32']], String(t.groesse))); sz.onchange = () => { const cfg = aeClone(A.config); cfg.texte[c.ref].groesse = Number(sz.value); commit(cfg); };
        const col = ctxField(m, TR('Farbe'), inputEl('color', t.farbe)); col.onchange = () => { const cfg = aeClone(A.config); cfg.texte[c.ref].farbe = col.value; commit(cfg); };
        ctxSep(m);
        ctxItem(m, TR('Löschen'), TR('Entf'), () => deleteSel({ kind: 'text', i: c.ref }));
      }
      document.body.appendChild(m);
      const W = window.innerWidth, H = window.innerHeight;
      m.style.left = Math.max(4, Math.min(c.x, W - m.offsetWidth - 6)) + 'px';
      m.style.top = Math.max(4, Math.min(c.y, H - m.offsetHeight - 6)) + 'px';
    }
    // Inhalt des 24C02 als Hex-Tabelle (seit 0.23.0), läuft mit
    function hexShow() {
      const h = AE.hex, c = h && h.key === part.key && AE.memOf ? AE.memOf[h.id] : null;
      let d = $('ae-hex'), fresh = false;
      if (!c) { if (d) d.remove(); return; }
      if (!d) {
        d = document.createElement('div'); d.id = 'ae-hex'; d.setAttribute('role', 'dialog');
        const hd = document.createElement('div'); hd.className = 'ae-hh';
        const t = document.createElement('span'); hd.appendChild(t);
        const x = document.createElement('button'); x.className = 'secondary'; x.textContent = '✕'; x.title = TR('Schließen'); x.setAttribute('aria-label', TR('Schließen')); x.onclick = hexClose; hd.appendChild(x);
        d.appendChild(hd);
        const tb = document.createElement('table'); tb.title = TR('orange = zuletzt geschrieben, grau = leer (FF)');
        for (let r = 0; r < 16; r++) { const tr = tb.insertRow(); const th = document.createElement('th'); th.textContent = (r * 16).toString(16).toUpperCase().padStart(2, '0'); tr.appendChild(th); for (let k = 0; k < 16; k++) tr.insertCell(); }
        d.appendChild(tb); $('stage-box').appendChild(d);   // verschwindet mit der Ansicht
        fresh = true;
        hd.addEventListener('pointerdown', (e) => {
          if (e.target === x) return;
          const ox = e.clientX - d.offsetLeft, oy = e.clientY - d.offsetTop; hd.setPointerCapture(e.pointerId);
          hd.onpointermove = (q) => { h.x = Math.max(0, Math.min(window.innerWidth - 60, q.clientX - ox)); h.y = Math.max(0, Math.min(window.innerHeight - 30, q.clientY - oy)); d.style.left = h.x + 'px'; d.style.top = h.y + 'px'; };
          hd.onpointerup = () => { hd.onpointermove = null; };
        });
      }
      d.querySelector('span').textContent = h.id + ' · 24C02';
      const key = c.mem + c.mark; if (d.dataset.k === key) return; d.dataset.k = key;
      d.querySelectorAll('td').forEach((q, i) => { const v = c.mem.substr(2 * i, 2); q.textContent = v; q.className = c.mark.includes(i) ? 'ae-hm' : v === 'FF' ? 'ae-hf' : ''; });
      if (!fresh) return;
      if (!h.set) { h.set = true; const w = d.offsetWidth + 90; h.x = h.x > w ? h.x - w : h.x + 90; }   // neben den Baustein, nicht darüber
        d.style.left = Math.max(4, Math.min(h.x, window.innerWidth - d.offsetWidth - 6)) + 'px'; d.style.top = Math.max(4, Math.min(h.y, window.innerHeight - d.offsetHeight - 6)) + 'px';
    }
    function ctxOn(target, kind, refFn) {
      target.addEventListener('contextmenu', (e) => {
        e.preventDefault(); e.stopPropagation();
        // seit 0.22.0: im Lauf setzt der Rechtsklick auf eine Leitung eine Messspitze
        if (kind === 'wire' && !editing()) { if (!wiring) probeAdd(refFn(), svgPt(e)); return; }
        if (kind !== 'part' && !editing()) return;
        if (wiring) return;
        const ref = refFn();
        AE.ctxPt = svgPt(e);
        if (editing()) { AE.sel = kind === 'part' ? { kind: 'part', id: ref } : kind === 'wire' ? { kind: 'wire', i: ref } : { kind: 'text', i: ref }; showSel(); }
        AE.ctx = { kind: kind, ref: ref, x: e.clientX, y: e.clientY };
        openCtx();
      });
    }

    // Trefferflächen der Anschlüsse (Verdrahten)
    let wiring = null;
    const blocked = new Set(R.blocked || []);
    const pinNames = Object.keys(R.pins).filter((k) => !blocked.has(k));
    if (editing()) {
      pinNames.forEach((k) => { const q = R.pins[k]; el('circle', { class: 'ae-hit', cx: q[0], cy: q[1], r: 5.5, fill: 'transparent', 'data-t': k }, hitG); });
      A.config.bauteile.filter((p) => p.typ === 'verteiler').forEach((p) => {
        const rp = R.parts.find((x) => x.id === p.id); if (!rp) return;
        ['-', '+'].forEach((s, j) => el('rect', { class: 'ae-hit', x: rp.box[0] + 20, y: rp.box[1] + (j ? 28 : 8), width: rp.box[2] - rp.box[0] - 30, height: 12, fill: 'transparent', 'data-t': p.id + ':' + s }, hitG));
      });
      hitG.style.display = AE.tool === 'wire' ? '' : 'none';
      // Bibliothek (einklappbar)
      const lib = document.createElement('div'); lib.id = 'ae-lib'; lib.hidden = !AE.libOpen;
      const lh = document.createElement('div'); lh.className = 'ae-libhead';
      const lt = document.createElement('span'); lt.textContent = TR('Bauteilbibliothek'); lh.appendChild(lt);
      const lc = document.createElement('button'); lc.textContent = '«'; lc.title = TR('Bibliothek einklappen (B)'); lc.onclick = () => toggleLib(); lh.appendChild(lc);
      lib.appendChild(lh);
      const search = document.createElement('input'); search.type = 'search'; search.placeholder = TR('🔍 Bauteil suchen …'); lib.appendChild(search);
      const groups = {};
      AE_LIB.forEach((L) => {
        if (!groups[L.group]) { const h = document.createElement('h4'); h.textContent = L.group.toUpperCase(); lib.appendChild(h); groups[L.group] = document.createElement('div'); groups[L.group].className = 'ae-tiles'; lib.appendChild(groups[L.group]); }
        const t = document.createElement('div'); t.className = 'ae-tile'; t.title = TR('{0} – auf die Fläche ziehen', L.name); t.dataset.typ = L.typ; t.dataset.alt = L.alt || '';
        const sv = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        const pad = 6, bx = Object.values(L.pins).reduce((a, q) => [Math.min(a[0], q[0]), Math.min(a[1], q[1]), Math.max(a[2], q[0]), Math.max(a[3], q[1])], [0, 0, L.w, L.h]);
        sv.setAttribute('viewBox', (bx[0] - pad) + ' ' + (bx[1] - pad - 8) + ' ' + (bx[2] - bx[0] + 2 * pad) + ' ' + (bx[3] - bx[1] + 2 * pad + 8));
        // eigene IDs für die Kacheln: sonst zeigen url(#ae-…) der Fläche in die (ggf. eingeklappte) Bibliothek
        const libIds = (x) => x.split('id="ae-').join('id="aelib-').split('url(#ae-').join('url(#aelib-').split('href="#ae-').join('href="#aelib-');
        sv.innerHTML = '<defs>' + libIds(R.defs) + '</defs>' + libIds(L.svg);
        t.appendChild(sv);
        const nm = document.createElement('div'); nm.textContent = L.name.replace(/ \(.*\)$/, ''); t.appendChild(nm);
        t.addEventListener('pointerdown', (e) => { e.preventDefault(); startDrop(L, e); });
        groups[L.group].appendChild(t);
      });
      search.oninput = () => {
        const q = search.value.toLowerCase(), tiles = [].slice.call(lib.querySelectorAll('.ae-tile'));
        let hit = (t) => t.title.toLowerCase().indexOf(q) >= 0;
        // seit 0.25.0: ohne Treffer gilt der Name in der anderen Sprache (Suchtext bleibt beim Umschalten stehen)
        if (!tiles.some(hit)) hit = (t) => (t.dataset.alt || '').toLowerCase().indexOf(q) >= 0;
        tiles.forEach((t) => { t.hidden = !!q && !hit(t); });
      };
      box.insertBefore(lib, tb.nextSibling);
      g.classList.add('ae-editing');
    }
    function startDrop(L, e0) {
      unfocus(); aeCloseCtx();
      const ghost = el('g', { opacity: 0.7 }, ghostG);
      ghost.innerHTML = L.svg;
      const move = (e) => { const q = svgPt(e); ghost.setAttribute('transform', 'translate(' + (q[0] - L.w * L.scale / 2) + ',' + (q[1] - L.h * L.scale / 2) + ') scale(' + L.scale + ')'); };
      const up = (e) => {
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
        ghostG.textContent = '';
        const st = $('stage').getBoundingClientRect();
        if (e.clientX < st.left || e.clientX > st.right || e.clientY < st.top || e.clientY > st.bottom) return;
        const q = svgPt(e);
        const area = AE.area || [R.width, R.height];
        if (q[0] < 0 || q[1] < 0 || q[0] > area[0] || q[1] > area[1]) return;
        const cfg = aeClone(A.config);
        const p = { id: newId(L.typ), typ: L.typ, x: Math.round(q[0] - L.w * L.scale / 2), y: Math.round(q[1] - L.h * L.scale / 2), drehung: 0, eig: aeClone(AE_DEFAULT[L.typ] || {}) };
        cfg.bauteile.push(p); plug(cfg, p);
        AE.sel = { kind: 'part', id: p.id };
        commit(cfg);
      };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
      move(e0);
    }
    // Bauteile und Texte verschieben, auswählen
    function dragStart(e, kind, id, i) {
      // seit 0.21.0: Bauteile lassen sich in jedem Werkzeug ziehen, auch bei „Verdrahten“ (nur nicht mitten in einem Draht;
      // Anschlüsse liegen darüber und starten weiter einen Draht)
      if (!editing() || e.button !== 0 || (AE.tool === 'wire' && (wiring || kind !== 'part'))) return false;
      const wireTool = AE.tool === 'wire';
      e.preventDefault(); e.stopPropagation(); unfocus();
      const q0 = svgPt(e);
      let moved = false;
      const elx = kind === 'part' ? parts[id].g : texts[i];
      const base = kind === 'part' ? parts[id].p.transform : null;
      const move = (ev) => { const q = svgPt(ev); const dx = q[0] - q0[0], ddy = q[1] - q0[1]; if (Math.abs(dx) + Math.abs(ddy) > 3) moved = true; if (kind === 'part') elx.setAttribute('transform', 'translate(' + dx + ',' + ddy + ') ' + base); else elx.setAttribute('transform', 'translate(' + dx + ',' + ddy + ')'); };
      const up = (ev) => {
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
        const q = svgPt(ev);
        if (!moved) { if (wireTool) return; AE.sel = kind === 'part' ? { kind: 'part', id: id } : { kind: 'text', i: i }; showSel(); return; }
        const cfg = aeClone(A.config);
        if (kind === 'part') { const p = cfg.bauteile.find((x) => x.id === id); p.x = Math.round(p.x + q[0] - q0[0]); p.y = Math.round(p.y + q[1] - q0[1]); plug(cfg, p); if (!wireTool) AE.sel = { kind: 'part', id: id }; }
        else { const t = cfg.texte[i]; t.x = Math.round(t.x + q[0] - q0[0]); t.y = Math.round(t.y + q[1] - q0[1]); AE.sel = { kind: 'text', i: i }; }
        commit(cfg);
      };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
      return true;
    }
    Object.keys(parts).forEach((id) => {
      parts[id].g.addEventListener('pointerdown', (e) => dragStart(e, 'part', id), true);
      parts[id].g.addEventListener('dblclick', (e) => { if (!editing()) return; AE.sel = { kind: 'part', id: id }; showSel(); AE.ctx = { kind: 'part', ref: id, x: e.clientX, y: e.clientY }; openCtx(); });
      ctxOn(parts[id].g, 'part', () => id);
    });
    texts.forEach((t, i) => { t.addEventListener('pointerdown', (e) => dragStart(e, 'text', null, i)); ctxOn(t, 'text', () => i); });
    wires.forEach((W) => {
      if (!W.hit) return;
      W.hit.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        // seit 0.18.0: Klick auf eine Leitung im Lauf startet das Bearbeiten mit genau dieser Leitung
        if (!editing()) { e.stopPropagation(); e.preventDefault(); if (running) post('pause'); AE.edit = true; AE.tool = 'select'; AE.ctx = null; AE.sel = { kind: 'wire', i: W.i }; choose(curScenario); return; }
        if (AE.tool === 'wire') return;
        e.stopPropagation(); unfocus(); AE.sel = { kind: 'wire', i: W.i }; showSel();
      });
      W.hit.appendChild(Object.assign(document.createElementNS('http://www.w3.org/2000/svg', 'title'), { textContent: TR('Klicken: Leitung bearbeiten (Knickpunkte, Farbe, Löschen)') }));
      ctxOn(W.hit, 'wire', () => W.i);
    });
    // Verdrahten
    function snapPt(q, prev) {
      const s = [Math.round(q[0] / 6) * 6, Math.round(q[1] / 6) * 6];
      if (!prev) return s;
      return Math.abs(s[0] - prev[0]) >= Math.abs(s[1] - prev[1]) ? [s[0], prev[1]] : [prev[0], s[1]];
    }
    function drawWiring(cur) {
      ghostG.textContent = '';
      helpText();
      if (!wiring) return;
      const pts = wiring.pts.concat(cur ? [cur] : []);
      el('polyline', { points: ptsAttr(pts), fill: 'none', stroke: '#4ea1f3', 'stroke-width': 3, 'stroke-dasharray': '6 4' }, ghostG);
      el('circle', { cx: pts[0][0], cy: pts[0][1], r: 5, fill: 'none', stroke: '#4ea1f3', 'stroke-width': 2 }, ghostG);
    }
    hitG.addEventListener('pointerdown', (e) => {
      if (!editing() || AE.tool !== 'wire' || e.button !== 0) return;
      const t = e.target.getAttribute && e.target.getAttribute('data-t'); if (!t) return;
      e.stopPropagation(); e.preventDefault(); unfocus();
      const q = svgPt(e);
      const at = R.pins[t] || [q[0], q[1]];
      if (!wiring) { wiring = { from: t, pts: [at] }; drawWiring(null); return; }
      if (t === wiring.from) { wiring = null; drawWiring(null); return; }
      const cfg = aeClone(A.config);
      cfg.draehte.push({ from: wiring.from, to: t, farbe: '', punkte: wiring.pts.slice(1) });
      wiring = null; ghostG.textContent = '';
      AE.sel = { kind: 'wire', i: cfg.draehte.length - 1 };
      commit(cfg);
    });
    bg.addEventListener('pointerdown', (e) => {
      if (!editing() || e.button !== 0) return;
      unfocus();
      const q = svgPt(e);
      if (AE.tool === 'wire' && wiring) { wiring.pts.push(snapPt(q, wiring.pts[wiring.pts.length - 1])); drawWiring(null); return; }
      if (AE.tool === 'text') {
        const cfg = aeClone(A.config);
        cfg.texte.push({ text: TR('Beschriftung'), x: Math.round(q[0]), y: Math.round(q[1]), groesse: 16, farbe: '#e5e7eb' });
        AE.sel = { kind: 'text', i: cfg.texte.length - 1 }; AE.tool = 'select';
        AE.ctx = { kind: 'text', ref: cfg.texte.length - 1, x: e.clientX + 8, y: e.clientY + 8 };
        commit(cfg); return;
      }
      AE.sel = null; showSel();
    });
    bg.addEventListener('contextmenu', (e) => { e.preventDefault(); if (wiring) return; AE.ctx = { kind: 'aufbau', ref: part.key, x: e.clientX, y: e.clientY }; openCtx(); });
    const svgEl = () => g.ownerSVGElement;
    function onMove(e) { if (wiring) drawWiring(snapPt(svgPt(e), wiring.pts[wiring.pts.length - 1])); }
    function onKey(e) {
      if (!editing() || !document.body.contains(g)) { window.removeEventListener('keydown', onKey); return; }
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key === 'Escape') { if (wiring) { wiring = null; drawWiring(null); } else setTool('select'); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSel(); }
      else if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || e.key === 'Y')) { e.preventDefault(); redo(); }
      else if (e.ctrlKey || e.metaKey || e.altKey) return;
      else if (e.key === 'r' || e.key === 'R') rotateSel();
      else if (e.key === 'w' || e.key === 'W') setTool(AE.tool === 'wire' ? 'select' : 'wire');
      else if (e.key === 't' || e.key === 'T') setTool(AE.tool === 'text' ? 'select' : 'text');
      else if (e.key === 'b' || e.key === 'B') toggleLib();
    }
    if (editing()) {
      setTimeout(() => { const s = svgEl(); if (s) s.addEventListener('pointermove', onMove); }, 0);
      if (AE.keyHandler) window.removeEventListener('keydown', AE.keyHandler);
      AE.keyHandler = onKey; window.addEventListener('keydown', onKey);
    }
    helpText();

    // ---------- Anzeige im Lauf ----------
    function aeRot(P, angle) {
      if (!P.ptr) return;
      P.ptr.setAttribute('transform', 'rotate(' + angle.toFixed(1) + ' ' + P.ptr.getAttribute('data-cx') + ' ' + P.ptr.getAttribute('data-cy') + ')');
    }
    // Richtungspfeil: Betrag = Deckkraft, negativ = an der Mittelachse gespiegelt
    function aeDir(e, d) { if (!e) return; e.setAttribute('opacity', d ? Math.max(0.3, Math.min(1, Math.abs(d))).toFixed(2) : 0); e.setAttribute('transform', d < 0 ? 'translate(' + 2 * Number(e.getAttribute('data-cx')) + ',0) scale(-1,1)' : ''); }
    function aeMap(P, x) { const a0 = Number(P.ptr.getAttribute('data-a0')), a1 = Number(P.ptr.getAttribute('data-a1')); return a0 + (a1 - a0) * x; }
    let lastSc = null, liveNow = false, lastS = null, lastOut = null;
    function flowTick(ts) {
      AE.raf = 0;
      if (!document.body.contains(g)) return;
      const dt = AE.lastTs ? Math.min(0.1, (ts - AE.lastTs) / 1000) : 0; AE.lastTs = ts;
      let any = false;
      wires.forEach((W) => {
        if (!W.flow) return;
        if (!W.speed) { W.flow.setAttribute('opacity', 0); return; }
        any = true;
        W.off -= W.speed * dt;
        W.flow.setAttribute('stroke-dashoffset', W.off.toFixed(1));
        W.flow.setAttribute('opacity', 1);
      });
      if (any) AE.raf = requestAnimationFrame(flowTick); else AE.lastTs = 0;
    }
    function update(out, s) {
      lastS = s; lastOut = out;
      const sc = s && s.scene && s.scene.id === 'aufbau' ? s.scene : null;
      const wasRun = running;
      running = !!s && s.state === 'running';
      const started = running && !AE.wasRunning;
      AE.wasRunning = running;
      if (started && editing()) { AE.edit = false; AE.sel = null; AE.ctx = null; setTimeout(() => choose(curScenario), 0); return; }   // Start beendet das Bearbeiten
      if (wasRun !== running) helpText();
      const live = !!sc && s && (s.state === 'running' || s.state === 'paused');
      liveNow = live; lastSc = sc;
      if (sc) { AE.lastWireMa = sc.wireMa; AE.memOf = {}; AE.wlanOf = {}; Object.keys(sc.chips).forEach((id) => { if (sc.chips[id].mem) AE.memOf[id] = sc.chips[id]; if (sc.chips[id].wlan) AE.wlanOf[id] = sc.chips[id].wlan; }); hexShow(); }
      editBtn.disabled = false;
      wires.forEach((W) => {
        if (W.hidden) return;
        let col = W.w.color, dashOn = false, glowOn = false, dashArr = null;
        if (live && !editing()) {
          const net = sc.netOf[W.w.node];
          const st = net === undefined ? 'offen' : sc.nets[net];
          col = st === 'high' ? AE_HI : st === 'low' ? AE_LO : st === 'mid' ? AE_MID : st === 'kurz' ? AE_SHORT : AE_OFF;
          if (st === 'offen') dashArr = '3 4';
          dashOn = net !== undefined && sc.pwmNet[net];
          glowOn = st === 'high' && !dashOn;
          if (dashOn) col = AE_LO;
        }
        W.line.setAttribute('stroke', col);
        if (W.lvb) {
          const st = live && !editing() ? (sc.netOf[W.w.node] === undefined ? 'offen' : sc.nets[sc.netOf[W.w.node]]) : null;
          // seit 0.18.2 nur noch ⚡ (Kurzschluss); Pegel zeigen Farbe/Strichelung der Leitung und der Tooltip
          const lab = st === 'kurz' ? '⚡' : '';
          W.lvb.g.setAttribute('opacity', lab ? 1 : 0);
          if (lab) {
            const w2 = lab.length > 1 ? 26 : 14;
            W.lvb.r.setAttribute('width', w2); W.lvb.r.setAttribute('x', W.lvb.hz && W.lvb.sx < 0 ? -w2 + 7 : -7);
            W.lvb.t.setAttribute('x', W.lvb.hz && W.lvb.sx < 0 ? -w2 / 2 + 7 : w2 / 2 - 7);
            W.lvb.r.setAttribute('fill', dashOn ? '#c2410c' : col); W.lvb.t.textContent = lab;
          }
        }
        { // Tooltip der Leitung (seit 0.18.2, ersetzt die Pegel-Kürzel): Pegel und die Controller-Pins an diesem Netz
          let tip = '';
          if (live && !editing()) {
            const net = sc.netOf[W.w.node];
            const st = net === undefined ? 'offen' : sc.nets[net];
            tip = TR('Leitung: {0}', dashOn ? 'PWM' : aeNetWord(st));
            (sc.pins || []).forEach((p) => { if (net !== undefined && sc.netOf['MCU:' + p.pin] === net) tip += ' · ' + p.pin + (p.arduino ? ' (' + p.arduino + ')' : '') + ': ' + aeMode(p.mode) + ', ' + aeLevelText(p) + (p.v !== null && p.mode !== 'analog' ? ', ' + p.v.toFixed(2).replace('.', DEC) + ' V' : '') + (p.ma === null ? '' : ', ' + Math.abs(p.ma).toFixed(1).replace('.', DEC) + ' mA'); });
          }
          if (W.tipText !== tip) {
            W.tipText = tip;
            if (!W.tip) { W.tip = document.createElementNS('http://www.w3.org/2000/svg', 'title'); W.hit.appendChild(W.tip); }
            W.tip.textContent = tip;
          }
        }
        if (dashArr) W.line.setAttribute('stroke-dasharray', dashArr); else W.line.removeAttribute('stroke-dasharray');
        W.halo.setAttribute('opacity', col === '#111827' ? 1 : 0);
        W.dash.setAttribute('opacity', dashOn ? 1 : 0);
        W.glow.setAttribute('opacity', glowOn ? 0.25 : 0);
        // Stromfluss: Geschwindigkeit ~ log(Strom), Richtung = Vorzeichen (technische Stromrichtung)
        const ma = live && AE.flow && !editing() && sc.wireMa ? (sc.wireMa[W.i] || 0) : 0;
        W.speed = Math.abs(ma) < 0.02 ? 0 : Math.sign(ma) * (14 + 26 * Math.log10(1 + Math.abs(ma) * 10));
        W.flow.setAttribute('stroke-width', (2.4 + Math.min(3, Math.log10(1 + Math.abs(ma)) * 2)).toFixed(1));
        if (!W.speed) W.flow.setAttribute('opacity', 0);
      });
      if (wires.some((W) => W.speed) && !AE.raf) AE.raf = requestAnimationFrame(flowTick);
      probeShow(sc, live && !editing());
      // Strom des Bauteils (seit 0.22.0), seit 0.23.0 in der Wertanzeige
      Object.keys(parts).forEach((id) => {
        const ma = live && !editing() && sc.partMa ? sc.partMa[id] : undefined;
        parts[id].ma = ma === undefined ? '' : (ma < 0.01 ? '0' : ma < 10 ? ma.toFixed(2).replace('.', DEC) : ma.toFixed(0)) + ' mA';
      });
      Object.keys(parts).forEach((id) => {
        const P = parts[id], typ = P.p.typ;
        const L = (k) => (live ? (sc.led[k] || 0) : 0);
        if (typ === 'led' || typ === 'rgb-led') {
          P.glows.forEach((gl) => { const k = gl.getAttribute('data-k'); const b = L(k ? id + ':' + k : id); gl.setAttribute('opacity', ((gl.getAttribute('data-hl') ? 0.45 : 0.6) * b).toFixed(2)); });
          if (P.dome) P.dome.setAttribute('opacity', (0.78 + 0.2 * L(id)).toFixed(2));
        }
        if (typ === 'siebenseg' || typ === 'ledbalken') P.segs.forEach((sg) => { sg.setAttribute('opacity', (0.12 + 0.88 * L(id + ':' + sg.getAttribute('data-k'))).toFixed(2)); });
        if (typ === 'taster' && P.cap) { const on = !!(sc && sc.closed[id]); P.cap.setAttribute('r', on ? 12.8 : 14); if (P.hl) P.hl.setAttribute('opacity', on ? 0.05 : 0.18); P.closed = on; }
        if (typ === 'schalter' && P.sl) { P.closed = !!(sc && sc.closed[id]); P.sl.setAttribute('transform', P.closed ? 'translate(20,0)' : ''); }
        if (typ === 'reed') { P.closed = !!(sc && sc.closed[id]); if (P.mag) P.mag.setAttribute('opacity', P.closed ? 1 : 0); }
        if (typ === 'dip8' && sc && sc.closed[id + ':1'] !== undefined) {
          P.dip = P.dip || {};
          P.g.querySelectorAll('.ae-sl').forEach((e) => { const k = e.getAttribute('data-k'), on = !!sc.closed[id + ':' + k]; P.dip[k] = on; e.setAttribute('transform', on ? 'translate(0,-8.4)' : ''); });
        }
        if (typ === 'endschalter' && sc && sc.closed[id] !== undefined) { P.closed = sc.closed[id]; P.g.querySelector('.ae-lever').setAttribute('transform', P.closed ? 'rotate(10 8 22)' : ''); }
        if (typ === 'gabel' || typ === 'pir' || typ === 'ultraschall') {
          const c = live && sc.chips[id], on = !!(c && c.on);
          if (P.valT) P.valT.textContent = c && !c.on ? AE_NV : '';
          if (typ === 'gabel') {
            P.closed = !!(sc && sc.closed[id]);
            P.mag.setAttribute('opacity', P.closed ? 1 : 0);
            P.g.querySelector('.ae-beam').setAttribute('opacity', on && !P.closed ? 1 : 0);
            P.relon.forEach((r) => r.setAttribute('opacity', on && !P.closed ? 1 : 0));
          }
          if (typ === 'pir') { const mv = on && !!sc.closed[id]; P.mag.setAttribute('opacity', mv ? 1 : 0); P.relon.forEach((r) => r.setAttribute('opacity', mv ? 0.35 : 0)); }
          if (typ === 'ultraschall' && sc && sc.pos[id] !== undefined) {
            P.pos = sc.pos[id];
            const y = -12 - 38 * Math.sqrt((P.pos - 2) / 398);   // wie obstY/obstArrow in aufbau-parts-ein.ts
            P.g.querySelector('.ae-obst').setAttribute('transform', 'translate(0,' + y.toFixed(1) + ')');
            P.g.querySelector('.ae-obarr').setAttribute('d', y > -16 ? '' : 'M72,-1 V' + (y + 7).toFixed(1) + ' M69.5,' + (y + 10).toFixed(1) + ' L72,' + (y + 7).toFixed(1) + ' L74.5,' + (y + 10).toFixed(1) + ' M69.5,-4 L72,-1 L74.5,-4');
            if (on) P.valT.textContent = P.pos + ' cm';
          }
        }
        if (typ === 'drehgeber' && sc && sc.pos[id] !== undefined) { aeRot(P, sc.pos[id] * 18); if (P.cap) P.cap.setAttribute('r', sc.closed[id + ':SW'] ? 12.8 : 14); }
        if (typ === 'poti' && sc && sc.pos[id] !== undefined) { P.pos = sc.pos[id]; aeRot(P, aeMap(P, P.pos)); P.valT.textContent = Math.round(P.pos * 100) + ' %'; }
        if (typ === 'ldr' && sc && sc.light[id] !== undefined) { P.pos = sc.light[id]; if (P.valT) P.valT.textContent = '☀ ' + Math.round(P.pos * 100) + ' %'; }
        if ((typ === 'tmp36' || typ === 'ntc') && sc && sc.temp[id] !== undefined) { P.pos = sc.temp[id]; if (P.valT) P.valT.textContent = '🌡 ' + String(P.pos).replace('.', DEC) + ' °C'; }
        if ((typ === 'lm75' || typ === 'bh1750') && sc) {
          const c = live && sc.chips[id], v = typ === 'lm75' ? sc.temp[id] : sc.light[id];
          if (v !== undefined) P.pos = v;
          // beim Wechsel zwischen zwei Aufbauten kommt noch ein Stand des vorigen: dann gibt es hier keinen Wert (bis 0.24.0 Abbruch)
          const w = P.pos === null ? '' : typ === 'lm75' ? '🌡 ' + P.pos.toFixed(1).replace('.', DEC) + ' °C' : '☀ ' + String(P.pos).replace(/(\d)(?=\d{3}$)/, '$1 ') + ' lx';
          P.valT.textContent = c && !c.on ? AE_NV : w + (c && c.addr ? ' · 0x' + c.addr.toString(16).toUpperCase() : '');
          P.relon.forEach((r, i) => r.setAttribute('opacity', c && c.out ? (i ? 1 : 0.55) : 0));
        }
        if (typ === 'ds3231' || typ === 'at24c02') {
          const c = live && sc.chips[id], a = c && c.addr ? '0x' + c.addr.toString(16).toUpperCase() : '';
          P.valT.textContent = !c ? '' : !c.on ? AE_NV : (typ === 'ds3231' ? '🕒 ' + c.time + (a ? ' · ' : '') : '') + a;
          P.relon.forEach((r, i) => r.setAttribute('opacity', c && c.on ? (i ? 1 : 0.55) : 0));
        }
        if (typ === 'servo') { const a = live ? sc.servo[id] : null; if (a !== null && a !== undefined) aeRot(P, aeMap(P, a / 180)); if (P.val) P.val.textContent = a === null || a === undefined ? '' : Math.round(a) + '°'; }
        if (typ === 'summer') { const hz = live ? (sc.buzz[id] || 0) : 0; if (P.wave) P.wave.setAttribute('opacity', hz ? 1 : 0); if (P.valT) P.valT.textContent = hz ? '♪ ' + Math.round(hz) + ' Hz' : ''; }
        if (typ === 'bc547' || typ === 'diode') P.relon.forEach((r) => r.setAttribute('opacity', L(id).toFixed(2)));
        if (typ === 'motor') {
          const m = live && sc.motor ? sc.motor[id] : null, n = m ? Math.abs(m.rpm) : 0, s = Math.min(1, n / 6000);
          if (m) aeRot(P, m.deg);
          P.g.querySelector('.ae-blade').setAttribute('opacity', (1 - 0.55 * s).toFixed(2));
          P.g.querySelector('.ae-blur').setAttribute('opacity', (0.28 * s).toFixed(2));
          aeDir(P.g.querySelector('.ae-dir'), n ? Math.sign(m.rpm) : 0);
          if (P.val) P.val.textContent = m ? n + TR(' 1/min') : '';
        }
        if (typ === 'drv8833') {
          const c = live && sc.chips[id];
          P.g.querySelectorAll('.ae-dir').forEach((d, i) => { const a = L(id + ':R' + (i + 1)), b = L(id + ':L' + (i + 1)); aeDir(d, a >= b ? a : -b); });
          if (P.valT) P.valT.textContent = !c ? '' : !c.on ? AE_NV : c.latch ? '' : TR('Schlafmodus');
        }
        if (typ === 'schrittmotor') {
          const m = live && sc.step ? sc.step[id] : null;
          if (m) aeRot(P, m.deg);
          P.segs.forEach((sg) => sg.setAttribute('opacity', (0.12 + 0.88 * L(id + ':' + sg.getAttribute('data-k'))).toFixed(2)));
          if (P.val) P.val.textContent = m ? m.deg.toFixed(1).replace('.', DEC) + '°' : '';
          if (P.valT) P.valT.textContent = m && !m.on ? AE_NV : '';
        }
        if (typ === 'relais') { const on = live && !!sc.relay[id]; P.relon.forEach((r) => r.setAttribute('opacity', on ? 1 : 0)); }
        if (typ === 'hc595' && P.valT) { const c = live && sc.chips[id]; P.valT.textContent = c ? (c.on ? 'Q7…Q0 = ' + c.out.toString(2).padStart(8, '0') : AE_NV) : ''; }
        if (typ === 'hc165') { const c = live && sc.chips[id]; P.valT.textContent = c ? (c.on ? 'D7…D0 = ' + c.inp.toString(2).padStart(8, '0') : AE_NV) : ''; }
        if (typ === 'tastatur' && sc && sc.closed[id + ':0'] !== undefined) {
          let w = '';
          P.g.querySelectorAll('.ae-key').forEach((e) => {
            const on = !!sc.closed[id + ':' + e.getAttribute('data-k')], f = e.querySelector('.ae-keyon');
            f.setAttribute('fill-opacity', on ? 0.28 : 0); f.setAttribute('stroke-opacity', on ? 1 : 0);
            if (on) w += (w ? ' ' : '') + e.querySelector('text').textContent;
          });
          P.valT.textContent = w;
        }
        if (typ === 'wlan') {
          P.web = !!(live && sc.chips[id] && sc.chips[id].on && sc.chips[id].wlan.server); P.g.classList.toggle('ae-click', P.web && !editing());
          const c = live && sc.chips[id], w = c && c.on ? c.wlan : null;
          P.valT.textContent = !c ? '' : !c.on ? AE_NV : [w.echt ? TR('Echtes Netz') : '', w.url || (w.server && !w.mqtt ? '' : w.mqtt ? TR('mit Broker verbunden') : w.wifi ? TR('WLAN verbunden') : TR('kein WLAN')), w.server && !w.url ? TR('Webseite bereit') : ''].filter(Boolean).join(' · ');
          P.g.querySelector('.ae-wled').setAttribute('fill', w && w.wifi ? '#6bb6ff' : '#28405c');
          P.g.querySelector('.ae-wglow').setAttribute('opacity', w && w.wifi ? 0.35 : 0);
        }
        if (typ === 'rfid') {
          const c = live && sc.chips[id];
          P.pos = sc && sc.pos[id] !== undefined ? sc.pos[id] : 0;
          P.g.querySelector('.ae-cards').setAttribute('display', live && !editing() ? 'inline' : 'none');
          P.g.querySelectorAll('.ae-card').forEach((e) => {   // Lage wie in aufbau-parts-logik.ts
            const k = Number(e.getAttribute('data-k')), on = P.pos === k;
            e.setAttribute('transform', on ? 'translate(35,44)' : 'translate(132,' + (9 + (k - 1) * 36) + ')');
            e.querySelector('.ae-cardf').setAttribute('stroke-opacity', on ? 1 : 0);
          });
          P.valT.textContent = c && !c.on ? AE_NV : P.pos ? TR('Karte {0}', P.pos) : '';
        }
        if (typ === 'hct125' || /^hc(00|08|32|86|14|74)$/.test(typ)) { const c = live && sc.chips[id]; P.valT.textContent = c && !c.on ? AE_NV : ''; }
        if (typ === 'max7219') {
          const c = live && sc.chips[id], k = c ? c.rows.join() + '/' + c.hell : '';
          P.valT.textContent = c ? (c.on ? c.mode : AE_NV) : '';
          if (P.pxKey !== k) { P.pxKey = k; P.px.forEach((e) => e.setAttribute('opacity', c && (c.rows[e.getAttribute('data-r')] >> e.getAttribute('data-b')) & 1 ? c.hell : 0)); }
        }
        if (typ === 'mcp3008') { const c = live && sc.chips[id]; P.valT.textContent = c ? (c.on ? c.ad : AE_NV) : ''; }
        if (typ === 'tlc555' && P.valT) { const c = live && sc.chips[id]; P.valT.textContent = c && !c.on ? AE_NV : ''; }
        if (typ === 'pcf8574' && P.valT) { const c = live && sc.chips[id]; P.valT.textContent = c ? (c.on ? '0x' + c.addr.toString(16) + ' · P7…P0 = ' + c.latch.toString(2).padStart(8, '0') : AE_NB) : ''; }
        if (typ === 'lcd1602') {
          const c = live && sc.chips[id];
          P.lcd.forEach((t) => { const r = Number(t.getAttribute('data-row')); t.textContent = c && c.display ? c.lines[r] : ''; });
          if (P.bl) P.bl.setAttribute('fill', c && c.light ? '#9ad14b' : c && c.display ? '#6f8a2c' : '#3d4a22');
          if (P.valT) P.valT.textContent = c ? (c.on ? 'I2C 0x' + c.addr.toString(16) : AE_NB) : '';
        }
        const w = [P.val && P.val.textContent, P.valT.textContent].filter(Boolean).join(' · ');
        if (P.g.getAttribute('data-val') !== w) P.g.setAttribute('data-val', w);
        if (!editing()) { if (pinned[id]) bubMake(id); bubFill(id); }
      });
      if (ld4) { const on = !!(out && out.PA5); ld4.setAttribute('fill', on ? '#4ade80' : '#14532d'); if (ld4g) ld4g.setAttribute('opacity', on ? 0.45 : 0); }
      if (b1) {
        // Gehaltene Taste hat Vorrang vor älteren Zustandsmeldungen; meldet der Simulator B1 = 0, obwohl gehalten wird
        // (z. B. nach Reset oder neuem Programm), wird B1 = 1 erneut gesendet.
        if (AE.b1Held) { aeBtnDown(b1, true); if (sc && !sc.b1 && running && Date.now() - (AE.b1Re || 0) > 300) { AE.b1Re = Date.now(); post('sceneParam', { name: 'B1', value: 1 }); } }
        else aeBtnDown(b1, !!(sc && sc.b1));
      }
      if (sc) {
        showBar((A.checks || []).concat(live ? sc.live : []));
        showPins(live ? sc : null);
      }
    }
    showSel();
    return {
      update: update,
      init() {
        post('scene', { id: 'aufbau', key: part.key });
        setTimeout(() => {
          aeApplyZoom();
          const st = $('stage'); if (st) { st.scrollLeft = keepScroll[0]; st.scrollTop = keepScroll[1]; }
          if (AE.ctx) openCtx();
        }, 0);
      },
      // Sprache umgeschaltet (seit 0.25.0): Suche, Rollstand der Bibliothek, angefangener Draht und Wertanzeige bleiben
      keep() {
        const l = $('ae-lib');
        return { q: l ? l.querySelector('input').value : '', top: l ? l.scrollTop : 0, wiring: wiring, hov: bubHov };
      },
      restore(k) {
        const l = $('ae-lib');
        if (l) { const x = l.querySelector('input'); x.value = k.q; if (k.q) x.oninput(); l.scrollTop = k.top; }
        if (k.wiring) { wiring = k.wiring; drawWiring(null); }
        if (k.hov && parts[k.hov]) bubShow(k.hov);
        if ($('ae-hex')) { $('ae-hex').remove(); hexShow(); }
      },
    };
  }
`;
