/** HTML der Simulator-Oberfläche (Webview). Enthält keine externen Ressourcen. */
import { I18N_JS, SCROLL_KEEP_JS, type Lang } from './i18n.ts';
import { WEB, WEBSEITE } from './i18n/en/index.ts';
import { SCENARIOS, DEFAULT_SCENARIO, scenarioInfos } from './scenarios.ts';
import { MACHINULA_CSS, MACHINULA_ICON, LOAD_TITLE, LOAD_TITLE_WEB, START_HTML, START_WEB_HTML } from './machinulaview.ts';
import { CHIP_CSS, CHIP_HTML, CHIP_JS, chipData } from './chipview.ts';
import { TIMING_CSS, TIMING_HTML, TIMING_JS } from './timingview.ts';
import { CONSOLE_CSS, CONSOLE_HTML, CONSOLE_JS } from './consoleview.ts';
import { CRASH_CSS, CRASH_HTML, CRASH_JS } from './crashview.ts';
import { TIMER_CSS, TIMER_HTML, TIMER_JS } from './timerview.ts';
import { CROSSING_CSS, CROSSING_HTML, CROSSING_JS } from './crossingview.ts';
import { CROSSING } from './scenes/crossing.ts';
import { CONVEYOR } from './scenes/conveyor.ts';
import { CONVEYOR_CSS, CONVEYOR_JS } from './conveyorview.ts';
import { SERVO_JS } from './servoview.ts';
import { SERVOMOTOR_JS, SERVOMOTOR_DATA } from './servomotorview.ts';
import { STEPPER_JS } from './stepperview.ts';
import { ADC_CSS, ADC_JS } from './adcview.ts';
import { KEYPAD_CSS, KEYPAD_JS } from './keypadview.ts';
import { AUFBAU_CSS, AUFBAU_JS } from './aufbauview.ts';
import { RPM_JS } from './rpmview.ts';
import { DAC_JS } from './dacview.ts';
import { CINEMA_JS } from './cinemaview.ts';
import { BOTTLES_JS } from './bottlesview.ts';
import { AWNING_JS } from './awningview.ts';
import { WEATHER_JS } from './weatherview.ts';
import { MQTT_CSS, MQTT_HTML, MQTT_JS } from './mqttview.ts';
import { UI_CSS, UI_JS } from './uiview.ts';
import { PAGE_CSS, PAGE_HTML, PAGE_JS, PAGE_SHIM } from './pageview.ts';
import { WEATHER } from './scenes/weather.ts';
import { RFID_JS } from './rfidview.ts';
import { SHIFTREG_JS } from './shiftregview.ts';
import { PCF_JS } from './pcfview.ts';
import { PCF } from './scenes/pcf8574.ts';
import { SHIFTREG } from './scenes/shiftreg.ts';
import { RFID } from './scenes/rfid.ts';
import { RPM } from './scenes/rpm.ts';
import { DAC } from './scenes/dac.ts';
import { CINEMA } from './scenes/cinema.ts';
import { BOTTLES } from './scenes/bottles.ts';
import { AWNING } from './scenes/awning.ts';
import { KEYPAD } from './scenes/keypad.ts';
import { TANK } from './scenes/tank.ts';
import { DUSK } from './scenes/dusk.ts';

/** Zusätze der Web-Version (packages/web); ohne sie entsteht genau die Seite für VS Code */
export interface WebPage {
  /** angebotene Lernsituationen, die erste ist die Vorgabe */
  scenarios: string[];
  /** am Ende von <head>, z. B. die Farben, die in VS Code das Farbschema liefert */
  head: string;
  /** am Anfang von <body>: stellt acquireVsCodeApi() bereit */
  start: string;
}

/** Zeichen für MQTT (seit 0.31.0): Broker mit drei Clients; ⇄ steht nur noch für „Seiten tauschen“ */
const MQTT_ICON = '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M8 8V3.6M8 8l4.2 3M8 8l-4.2 3" fill="none" stroke="currentColor" stroke-width="1.3"/><g fill="currentColor"><circle cx="8" cy="8" r="2.3"/><circle cx="8" cy="2.6" r="1.6"/><circle cx="13" cy="11.7" r="1.6"/><circle cx="3" cy="11.7" r="1.6"/></g></svg>';

export function getWebviewHtml(nonce: string, cspSource: string, version = '', lang: Lang = 'de', web?: WebPage): string {
  const ver = String(version).replace(/[^0-9A-Za-z.+-]/g, '');
  // '<' maskieren, damit die JSON-Daten das <script>-Element nie vorzeitig beenden können
  const scenarioJson = JSON.stringify({ ...(web ? { web: true } : {}), en: web ? { ...WEB, ...WEBSEITE } : WEB, scenarios: web ? SCENARIOS.filter((s) => web.scenarios.includes(s.id)) : SCENARIOS, infoEn: scenarioInfos('en'), pageShim: PAGE_SHIM, fallback: web ? web.scenarios[0] : DEFAULT_SCENARIO, chip: chipData(), crossing: CROSSING, conveyor: CONVEYOR, tank: TANK, dusk: DUSK, servomotor: SERVOMOTOR_DATA, keypad: KEYPAD, rpm: RPM, bottles: BOTTLES, dac: DAC, cinema: CINEMA, awning: AWNING, weather: WEATHER, rfid: RFID, shiftreg: SHIFTREG, pcf: PCF }).replace(/</g, '\\u003c');
  return /* html */ `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; img-src ${cspSource} data:;${web ? " worker-src 'self' blob:; connect-src 'self';" : ''}">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Machinula</title>
<style nonce="${nonce}">
  :root { --card: #1b2230; --card2: #232c3d; --ink: #e8edf5; --muted: #8b97ab; --accent: #4aa3ff; --t-rot: #ff7b80; --t-gelb: #ffae1f; --t-gruen: #4cc38a; --t-blau: #6aa9ff; --t-braun: #d9a441; }
  /* Farbige Hinweise als Text (seit 0.32.0): hell dunkler. Auch graue Texte haben mindestens 4,5 : 1, packages/web/test/kontrast.py misst nach */
  body.vscode-light, body.vscode-high-contrast-light { --t-rot: #b42318; --t-gelb: #7a4a00; --t-gruen: #17703d; --t-blau: #005fb8; --t-braun: #7a4a00; }
  body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); padding: 14px; margin: 0; }
  .top { display: flex; flex-wrap: wrap; gap: 10px 16px; align-items: center; justify-content: space-between; margin-bottom: 10px; }
  .top h2 { margin: 0; font-weight: 600; font-size: 1.15em; }
  .pick { display: flex; align-items: center; gap: 8px; }
  .pick label { opacity: .75; }
  .pick .solbox { display: flex; align-items: center; gap: 4px; opacity: 1; cursor: pointer; white-space: nowrap; }
  .pick .solbox.off { opacity: .45; cursor: default; }
  .bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 8px 0 14px; }
  button, select { font: inherit; padding: 4px 12px; color: var(--vscode-button-foreground);
    background: var(--vscode-button-background); border: 1px solid transparent; border-radius: 3px; cursor: pointer; }
  button:hover { background: var(--vscode-button-hoverBackground); }
  button.secondary, select { color: var(--vscode-dropdown-foreground); background: var(--vscode-dropdown-background);
    border-color: var(--vscode-dropdown-border); }
  button:disabled { opacity: .5; cursor: default; }
  #desc { margin: 0 0 10px; opacity: .85; }
  .stage { max-width: 640px; border-radius: 12px; padding: 18px 12px 10px;
    background: radial-gradient(120% 90% at 50% 0%, var(--card2), var(--card)); border: 1px solid #33405a;
    box-shadow: 0 6px 22px rgba(0,0,0,.28); }
  .stage svg { display: block; margin: 0 auto; width: 100%; height: auto; max-height: 380px; }
  .stage .xn { display: none; }
  .stage text { font-family: var(--vscode-font-family), system-ui, sans-serif; }
  .car { cursor: grab; touch-action: none; }
  .pbtn { cursor: pointer; touch-action: none; }
  .pbtn:focus-visible { outline: 2px solid var(--vscode-focusBorder); }
  .clk { cursor: pointer; }
  .clk:focus-visible { outline: 2px solid var(--vscode-focusBorder); }
  .car.drag { cursor: grabbing; }
  .car:focus-visible { outline: 2px solid var(--vscode-focusBorder); }
  .glow { transition: opacity .06s linear; }
  .stats { display: grid; grid-template-columns: max-content 1fr; gap: 2px 16px; margin-top: 14px; font-variant-numeric: tabular-nums; font-size: .92em; }
  .stats dt { opacity: .78; } .stats dd { margin: 0; }
  /* ---- Kopfleiste (seit 0.18.0) ---- */
  .hx { align-items: center; gap: 8px 14px; }   /* Anordnung in uiview.ts */
  .hx .brand { display: flex; align-items: center; gap: 6px; }
  .hx .brand h2 { margin: 0; font-size: 1.05em; font-weight: 700; letter-spacing: .02em; }
  .hx .brand svg { width: 22px; height: 22px; }
  .hx .pick { display: flex; flex-direction: column; align-items: stretch; gap: 1px; }
  .hx #scenario { font-size: 1.05em; font-weight: 600; padding: 4px 8px; min-width: 260px; max-width: 460px; }
  /* seit 0.19.0: Ablauf ohne Rahmen, nur ▶ Start hervorgehoben (einzige Hauptaktion) */
  .hx .hmid { display: flex; align-items: center; }
  .hx .seg { display: inline-flex; align-items: center; gap: 2px; }
  .hx .seg button.secondary, .hx .seg select, .hicon { background: transparent; border: 0; color: var(--vscode-foreground); border-radius: 6px; }
  .hx .seg button.secondary:hover:not(:disabled), .hx .seg select:hover, .hicon:hover { background: var(--vscode-toolbar-hoverBackground, rgba(128,128,128,.18)); }
  .hx .seg #start { border-radius: 6px; padding: 6px 16px; }
  .hx .seg button:disabled { opacity: .4; }
  .hicon { font-size: 17px; line-height: 1; padding: 5px 8px; }
  .pill { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 4px; font-size: .92em; white-space: nowrap; }
  .pill b { font-weight: 600; } .pill #st-time { opacity: .8; font-variant-numeric: tabular-nums; }
  .pill.s-running { color: #1f9d55; } body.vscode-dark .pill.s-running, body.vscode-high-contrast .pill.s-running { color: #5ee08f; }
  .pill.s-paused, .pill.s-halted, .pill.s-ready, .pill.s-empty { color: var(--vscode-descriptionForeground, #8b97ab); }
  .pill.s-error { color: var(--t-rot); }
  .hx .pick { min-width: 0; flex: 0 1 auto; } .hx #scenario { min-width: 180px; max-width: 440px; width: 100%; contain: paint; }   /* contain: In Safari machte ein langer Name die Seite breiter als das Fenster */
  .hx .seg { flex: none; } .hx .seg button { padding: 6px 11px; font-size: 14px; line-height: 1; }
  .hx .seg select { padding: 5px 4px 5px 8px; font-weight: 600; min-width: 0; width: 4.4em; }
  .hx .pill { flex: none; } .hx .pgrp { display: flex; align-items: center; gap: 12px; }
  .prog { position: relative; }
  #more-btn { white-space: nowrap; } #more-btn:disabled { opacity: .45; }
  .moremenu button.mi[hidden] { display: none; }
  /* Fokus-/Beamermodus (seit 0.19.0): nur die Lernsituation bzw. der Versuchsaufbau, kleine Leiste oben rechts */
  body.focus .hx, body.focus #side, body.focus #crumb, body.focus #con-wrap, body.focus #sim-det, body.focus #split-head, body.focus #view-parts details { display: none !important; }
  body.focus .stage { max-width: none; }
  #fbar { position: fixed; top: 10px; right: 14px; z-index: 70; display: flex; align-items: center; gap: 6px; padding: 5px 8px; border-radius: 10px;
    background: var(--vscode-editorWidget-background, #252526); border: 1px solid var(--vscode-editorWidget-border, #454545); box-shadow: 0 4px 16px rgba(0,0,0,.3); transition: opacity .3s; }
  #fbar[hidden] { display: none; }
  #fbar.dim:not(:hover):not(:focus-within) { opacity: .35; }
  #fbar #f-state { opacity: .75; font-size: .92em; padding: 0 4px; white-space: nowrap; font-variant-numeric: tabular-nums; }
  #fbar button { padding: 5px 11px; }
  .moremenu .mh { font-size: .82em; opacity: .78; padding: 0 8px; }
  .moremenu .mi { display: flex; align-items: flex-start; gap: 6px; text-align: left; width: 100%; padding: 6px 8px; border: 0; border-radius: 6px; background: transparent; color: inherit; font: inherit; }
  .moremenu button.mi:hover, .moremenu button.mi:focus-visible { background: var(--vscode-list-activeSelectionBackground, #0a64d6); color: var(--vscode-list-activeSelectionForeground, #fff); }
  .moremenu .mi .ck { width: 14px; flex: none; } .moremenu .mi small { display: block; color: color-mix(in srgb, currentColor 78%, transparent); font-size: .85em; overflow-wrap: anywhere; }
  .moremenu .msep { height: 1px; background: var(--vscode-menu-separatorBackground, #454545); margin: 2px 6px; }
  .more { position: relative; }
  .psheet { position: fixed; z-index: 80; top: 64px; right: 12px; bottom: 12px; width: min(460px, calc(100vw - 40px)); display: flex; flex-direction: column;
    background: var(--vscode-editorWidget-background, #252526); color: var(--vscode-editorWidget-foreground, inherit); border: 1px solid var(--vscode-editorWidget-border, #454545);
    border-radius: 12px; box-shadow: -10px 0 36px rgba(0,0,0,.4); animation: psin .18s ease-out; }
  @keyframes psin { from { transform: translateX(24px); opacity: 0; } to { transform: none; opacity: 1; } }
  @media (prefers-reduced-motion: reduce) { .psheet { animation: none; } }
  .psheet > header { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-bottom: 1px solid var(--vscode-panel-border, #444); }
  .psheet > header b { flex: 1; font-size: 1.05em; }
  .psheet .ps-body { overflow: auto; padding: 4px 16px 20px; line-height: 1.5; }
  .psheet .ps-body h1 { display: none; } .psheet .ps-body .kurz { margin: 10px 0 12px; }
  .psheet .ps-body section { border-top: 1px solid var(--vscode-panel-border, #444); padding: 10px 0 4px; } .psheet .ps-body h2 { font-size: 1em; margin: 0 0 6px; }
  .psheet .ps-body section p { margin: 0 0 8px; } .psheet .ps-body ul { margin: 0 0 6px; padding-left: 20px; }
  .psheet .pins { display: flex; flex-wrap: wrap; gap: 10px 18px; align-items: center; }
  .psheet .pi-img { width: 220px; max-width: 100%; height: auto; background: #f4f5f7; color: #1f2937; border-radius: 8px; padding: 6px; box-sizing: border-box; }
  .psheet table { border-collapse: collapse; flex: 1 1 200px; } .psheet th { text-align: left; padding: 3px 10px 3px 0; vertical-align: top; white-space: nowrap; } .psheet td { padding: 3px 0; vertical-align: top; }
  .psheet pre { background: var(--vscode-textCodeBlock-background, rgba(128,128,128,.12)); padding: 10px 12px; border-radius: 6px; overflow-x: auto; font-size: 12.5px; }
  .psheet .cbar { display: flex; gap: 8px; align-items: center; margin-bottom: 8px; }
  .moremenu { position: absolute; right: 0; top: calc(100% + 6px); z-index: 60; min-width: 330px; padding: 6px; display: flex; flex-direction: column; gap: 2px;
    border-radius: 8px; background: var(--vscode-menu-background, var(--vscode-editorWidget-background, #252526)); color: var(--vscode-menu-foreground, inherit);
    border: 1px solid var(--vscode-menu-border, var(--vscode-panel-border, #454545)); box-shadow: 0 6px 22px rgba(0,0,0,.35); }
  .moremenu label { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .moremenu .small { margin: 0; font-size: .85em; opacity: .75; word-break: break-all; }
  #msg { margin: 0 0 8px; }
  #msg:empty { display: none; }
  #msg.error { color: var(--t-rot); border-left: 3px solid var(--vscode-errorForeground); padding: 4px 10px; background: rgba(241,76,76,.08); }
  /* Rückweg und Querverweise (seit 0.18.0) */
  #crumb { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; margin: 0 0 12px; }
  #crumb .path { opacity: .75; } #crumb .path b { opacity: 1; font-size: 1.2em; }
  #crumb-back { color: var(--vscode-textLink-foreground, #3794ff); background: transparent; border: 0; border-radius: 6px; padding: 3px 4px; font-weight: 600; }
  #crumb-back:hover { background: rgba(55,148,255,.1); }
  /* Geteilte Ansicht (seit 0.18.0, bis 0.18.1 „Nebeneinander“): links die Lernsituation, rechts Signale/Pins/Timer/MQTT/Prozessor;
     Breite ziehbar, Seiten tauschbar (0.18.2). Unter 1000 px untereinander, beide Teile scrollbar. */
  /* seit 0.19.1: Taste ◫ ▾ in der Kopfleiste (eigenes Segment hinter dem Ablauf), ⇄ nur bei offener Teilung; keine Titelzeile in der Teilung */
  .hx .sv { display: inline-flex; align-items: center; gap: 2px; position: relative; margin-left: 10px; padding-left: 10px; border-left: 1px solid var(--vscode-panel-border, #555); }
  .hx .sv .hicon { display: inline-flex; align-items: center; gap: 3px; }
  .hx .sv svg { width: 17px; height: 17px; }
  .hx .sv .car { font-size: 10px; opacity: .75; }
  .hx .sv #split-btn.on { background: var(--vscode-toolbar-activeBackground, rgba(128,128,128,.28)); }
  .hx .sv .moremenu { left: 0; right: auto; min-width: 220px; }
  .hx .sv .moremenu .mi { align-items: center; white-space: nowrap; }
  .hx .sv .moremenu .mi .ic { width: 16px; opacity: .8; text-align: center; flex: none; }
  #main.split > #crumb { display: none !important; }
  /* seit 0.20.0: schmale Leiste über der zweiten Hälfte mit Bereichsname und ✕ (schließt die Teilung, die Lernsituation bleibt) */
  #split-head { display: none; }
  #main.split > #split-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; grid-column: 3; grid-row: 1 / span 40; align-self: start; position: relative; z-index: 2;
    min-height: 30px; padding: 0 2px 0 6px; margin-bottom: 8px; border-bottom: 1px solid var(--vscode-panel-border, #444); }
  #split-head b { font-weight: 600; font-size: .92em; opacity: .85; }
  #split-close { background: transparent; color: inherit; border: 0; border-radius: 5px; width: 28px; height: 26px; padding: 0; font-size: 15px; line-height: 1; }
  #split-close:hover { background: var(--vscode-toolbar-hoverBackground, rgba(128,128,128,.25)); }
  /* Seiten getauscht (seit 0.18.2): die Lernsituation steht rechts */
  #main.split.swap #view-parts, #main.split.swap #con-wrap { grid-column: 3; }
  #main.split.swap > #split-head { grid-column: 1; }
  #main.split.swap #view-timing, #main.split.swap > #tab-dbg, #main.split.swap > #tab-mqtt, #main.split.swap > #tab-web { grid-column: 1; }
  #main.split.swapping #view-parts, #main.split.swapping #view-timing, #main.split.swapping > #tab-dbg, #main.split.swapping > #tab-mqtt, #main.split.swapping > #tab-web { animation: swapin .22s ease-out; }
  @keyframes swapin { from { opacity: .25; transform: translateY(4px); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { #main.split.swapping * { animation: none !important; } }
  #main.split { display: grid; grid-template-columns: minmax(0, var(--slx, var(--sl, 46%))) 12px minmax(0, 1fr); align-items: start; }
  #main.split > #tab-hw { display: contents !important; }
  #main.split #view-parts, #main.split #con-wrap { grid-column: 1; min-width: 0; }
  #main.split #view-timing, #main.split > #tab-dbg, #main.split > #tab-mqtt, #main.split > #tab-web { grid-column: 3; grid-row: 1 / span 40; min-width: 0; padding-top: 40px; }
  #main.split > #split-bar { display: block; grid-column: 2; grid-row: 1 / span 40; align-self: stretch; min-height: 300px; cursor: col-resize; position: relative; }
  #main.split > #split-bar::before { content: ''; position: absolute; left: 5px; top: 0; bottom: 0; width: 2px; border-radius: 1px; background: var(--vscode-panel-border, #444); }
  #main.split > #split-bar:hover::before, #main.split > #split-bar:focus-visible::before { background: var(--vscode-focusBorder, #4aa3ff); width: 3px; }
  #main.split > #sim-det { grid-column: 1 / -1; }
  #main.split .stage { max-width: none; }
  #main.split .tmgrid { grid-template-columns: minmax(0, 1fr); }
  #main.split svg.tmd { min-width: 560px; }
  #main.split .chipcard { grid-template-columns: minmax(0, 1fr); }
  #main.split .chipcard .pdet { border-left: 0; border-top: 1px solid var(--cc-line); }
  @media (max-width: 1000px) {
    /* seit 0.19.1: ⇄ tauscht im schmalen Fenster oben und unten; seit 0.20.0 steht die Leiste mit ✕ über der zweiten Ansicht */
    #main.split { display: flex; flex-direction: column; } #main.split > #split-bar { display: none; }
    #main.split > #split-head { order: 1; margin-top: 10px; } #main.split #view-timing, #main.split > #tab-dbg, #main.split > #tab-mqtt, #main.split > #tab-web { order: 2; padding-top: 0; }
    #main.split > #sim-det { order: 3; }
    #main.split.swap > #split-head { order: -2; margin-top: 0; } #main.split.swap #view-timing, #main.split.swap > #tab-dbg, #main.split.swap > #tab-mqtt, #main.split.swap > #tab-web { order: -1; }
    #main.split.swap #view-parts { border-top: 1px solid var(--vscode-panel-border, #444); padding-top: 10px; margin-top: 10px; }
  }
    background: transparent; border: 1px solid var(--vscode-panel-border, #555); }
  .pintag { cursor: pointer; }
  .pintag:hover rect { stroke-width: 2.5; }
  .ic > svg { vertical-align: -2px; }
  .pintag.bad > rect { stroke: #f5a524; }
  #main.on-start > #sim-det { display: none; }
  #file { color: color-mix(in srgb, currentColor 78%, transparent); font-size: .88em; margin-top: 8px; word-break: break-all; }
  /* seit 0.20.0: Zustand, Zeit, Zyklen, PC, Geschwindigkeit und Datei eingeklappt unter „Details“ */
  #sim-det { margin-top: 12px; }
  #sim-det > summary { cursor: pointer; font-size: .88em; opacity: .78; width: max-content; list-style: none; }
  #sim-det > summary::-webkit-details-marker { display: none; }
  #sim-det > summary::before { content: '▸ '; } #sim-det[open] > summary::before { content: '▾ '; }
  #sim-det .stats { margin-top: 6px; }
  .tabs { display: flex; gap: 2px; margin: 4px 0 12px; border-bottom: 1px solid var(--vscode-panel-border, #444); }
  .tab { background: transparent; color: var(--vscode-foreground); border: 0; border-bottom: 2px solid transparent; border-radius: 0; padding: 6px 14px; opacity: .7; }
  .tab:hover { background: var(--vscode-toolbar-hoverBackground, rgba(128,128,128,.15)); }
  .tab.active { opacity: 1; border-bottom-color: var(--vscode-focusBorder, #4aa3ff); font-weight: 600; }
  [hidden] { display: none !important; }
  .subtabs { display: flex; flex-wrap: wrap; gap: 2px; margin: 4px 0 12px; border-bottom: 1px solid var(--vscode-panel-border, #444); }
  /* seit 0.18.0: Pins und Timer sind eigene Bereiche; der Prozessor zeigt nur Assembler, Codespeicher, Stack, Pipeline */
  #tab-dbg.m-pins .subtabs, #tab-dbg.m-pins .dbgbar, #tab-dbg.m-pins .ibox[data-ibox="dbg"],
  #tab-dbg.m-timer .subtabs, #tab-dbg.m-timer .dbgbar, #tab-dbg.m-timer .ibox[data-ibox="dbg"] { display: none !important; }
  #tab-dbg.m-cpu #sub-chip-btn, #tab-dbg.m-cpu #sub-timer-btn { display: none; }
  .tab.sub { padding: 4px 12px; font-size: .95em; }
  /* ---- Navigation (seit 0.14.0): links Bereiche, oben Unterpunkte ---- */
  .bar2 { display: flex; flex-wrap: wrap; gap: 8px 20px; align-items: center; margin: -6px 0 4px; }
  .bar2 .pick { flex-wrap: wrap; }
  .shell { display: flex; align-items: flex-start; gap: 0; border-top: 1px solid var(--vscode-panel-border, #444); margin: 4px -14px 0; }
  nav.side { position: sticky; top: 0; flex: 0 0 188px; align-self: stretch; box-sizing: border-box; padding: 10px 6px; display: flex; flex-direction: column; gap: 2px;
    border-right: 1px solid var(--vscode-panel-border, #444); background: rgba(128,128,128,.06); min-height: calc(100vh - 40px); }
  nav.side button { display: flex; align-items: center; gap: 10px; width: 100%; text-align: left; background: transparent; color: var(--vscode-foreground);
    border: 0; border-left: 3px solid transparent; border-radius: 3px; padding: 8px 10px; }
  nav.side button:hover { background: var(--vscode-toolbar-hoverBackground, rgba(128,128,128,.15)); }
  nav.side button.active { border-left-color: var(--vscode-focusBorder, #4aa3ff); font-weight: 600; background: rgba(74,163,255,.16); }
  nav.side .ic { width: 18px; text-align: center; font-size: 1.1em; opacity: .85; flex: 0 0 18px; align-self: flex-start; }
  nav.side .lbl { display: flex; flex-direction: column; min-width: 0; line-height: 1.25; }
  nav.side .lbl small { font-size: .8em; opacity: .72; font-weight: 400; margin-top: 1px; }
  nav.side .lbl small:empty { display: none; }
  nav.side .grp { font-size: .78em; font-weight: 600; opacity: .65; margin: 12px 8px 2px; }
  nav.side button.adv:not(.active) { opacity: .78; } nav.side button.adv .ic, nav.side .fold .ic { opacity: 1; }
  #nav-ls-name { overflow-wrap: anywhere; }
  nav.side .fold { white-space: nowrap; margin-top: 10px; opacity: .78; font-size: .88em; border-top: 1px solid var(--vscode-panel-border, #444); border-radius: 0; padding-top: 10px; }
  nav.side .lang + .fold { margin-top: 0; border-top: 0; padding-top: 8px; }
  nav.side .lang .ic svg { display: block; width: 16px; height: 16px; margin: 0 auto; }
  .shell.mini nav.side { flex-basis: 44px; }
  .shell.mini nav.side .lbl, .shell.mini nav.side .grp { display: none; }
  .shell.mini nav.side button { justify-content: center; gap: 0; padding: 8px 0; }
  .main { flex: 1 1 auto; min-width: 0; padding: 10px 14px 4px; }
  .main > section > .subtabs:first-child { margin-top: 0; }
  .pbar { position: sticky; top: 0; z-index: 5; padding: 6px 0; background: var(--vscode-editor-background); border-bottom: 1px solid var(--vscode-panel-border, #444); }
  .bplist { margin-top: 6px; font-size: .9em; display: flex; flex-wrap: wrap; gap: 4px 8px; align-items: center; }
  .bplist .bpc { display: inline-flex; gap: 5px; align-items: center; padding: 1px 8px; border-radius: 10px; border: 1px solid rgba(229,72,77,.6); background: rgba(229,72,77,.12); cursor: pointer; font-family: var(--vscode-editor-font-family, monospace); }
  .bplist .bpc.here { background: rgba(229,72,77,.35); font-weight: 600; }
  .bplist .bpc::before { content: '●'; color: #e5484d; }
  .bplist .bpc:hover { text-decoration: line-through; }
  .dbgbar { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center; margin-bottom: 8px; }
  .dbgbar label.chk { display: flex; gap: 6px; align-items: center; cursor: pointer; }
  .hint { opacity: .7; font-size: .9em; margin: 0 0 10px; }
  /* Erklärungen erst auf Wunsch (seit 0.14.2): i-Knopf blendet .ibox mit gleichem Schlüssel ein */
  .ibtn { display: inline-flex; align-items: center; justify-content: center; gap: 5px; width: 20px; height: 20px; min-width: 20px; padding: 0; margin: 0 0 0 2px;
    border-radius: 10px; border: 1.5px solid; background: transparent; color: var(--vscode-textLink-foreground, #4aa3ff); font: italic 700 13px Georgia, 'Times New Roman', serif; line-height: 1; vertical-align: middle; flex: none; }
  .ibtn:hover, .ibtn.on { background: var(--vscode-button-background, #4aa3ff); border-color: var(--vscode-button-background, #4aa3ff); color: var(--vscode-button-foreground, #fff); }
  .ibtn.wide { width: auto; padding: 0 8px 0 7px; font: inherit; font-size: .85em; }
  .ibtn.wide b { font: italic 700 13px Georgia, 'Times New Roman', serif; }
  .ibox { position: relative; border-left: 3px solid #4aa3ff; background: rgba(74,163,255,.10); padding: 6px 30px 6px 10px; margin: 0 0 10px; border-radius: 3px; font-size: .92em; }
  .ibox[hidden] { display: none; }
  .ibox p { opacity: 1; margin: 0; font-size: 1em; max-width: none; }
  .ibox p + p { margin-top: 6px; }
  .ibox .ix { position: absolute; right: 3px; top: 3px; background: none; border: 0; color: inherit; opacity: .78; padding: 2px 6px; font-size: 13px; }
  .ibox .ix:hover { opacity: 1; background: none; }
  .dbg { display: flex; flex-wrap: wrap; gap: 14px; align-items: flex-start; }
  .code { flex: 1 1 520px; min-width: min(360px, 100%); }   /* schmale Fenster (seit 0.31.1): der Kasten rollt in sich, nicht die ganze Seite */
  .side { flex: 0 0 250px; max-width: 100%; }
  .fhead { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 6px; }
  .fhead select { max-width: min(280px, 100%); }
  .fmeta { opacity: .78; font-size: .88em; }
  .listing { font-family: var(--vscode-editor-font-family, monospace); font-size: var(--vscode-editor-font-size, 13px);
    border: 1px solid var(--vscode-panel-border, #444); border-radius: 4px; max-height: 430px; overflow: auto; background: var(--vscode-editor-background); }
  .ln { display: grid; grid-template-columns: 38px 92px 92px minmax(150px, 1fr); gap: 0 8px; padding: 1px 6px 1px 0; white-space: pre; align-items: center; }
  .ln .g { cursor: pointer; text-align: center; height: 1.4em; line-height: 1.4em; }
  .ln .g:hover::before { content: '●'; color: #e5484d; opacity: .35; }
  .ln.bp .g::before { content: '●'; color: #e5484d; opacity: 1; }
  .ln .a { opacity: .78; } .ln .h { opacity: .74; }
  .ln .c { opacity: .74; font-style: italic; }
  .ln.pc .a, .ln.pc .h, .ln.pc .c { opacity: .92; }
  .ln .t b { font-weight: 600; }
  .ln.data .t { opacity: .78; }
  .ln.pc { background: var(--vscode-editor-stackFrameHighlightBackground, rgba(255,230,0,.22)); outline: 1px solid rgba(255,200,0,.5); }
  .ln .g::before { content: ''; display: inline-block; width: 1.1em; }
  .ln.pc .g::after { content: '▶'; color: #f5c000; display: inline-block; width: 1.1em; }
  .ln.pc.bp .g::after { color: #fff; }
  .ln.pc.bp { outline: 2px solid #e5484d; background: linear-gradient(90deg, rgba(229,72,77,.30), var(--vscode-editor-stackFrameHighlightBackground, rgba(255,230,0,.22)) 60%); }
  .ln.pc.bp .g { font-weight: 700; }
  .regs { display: grid; grid-template-columns: repeat(2, 1fr); gap: 3px 10px; font-family: var(--vscode-editor-font-family, monospace); font-size: .92em; }
  .reg { display: flex; justify-content: space-between; gap: 6px; padding: 1px 6px; border-radius: 3px; background: rgba(128,128,128,.10); }
  .reg:not(.chg) span:first-child { opacity: .78; }
  .reg.chg { background: rgba(245,192,0,.28); }
  .flags { display: flex; gap: 6px; margin: 10px 0 6px; }
  .flag { padding: 1px 9px; border-radius: 10px; background: rgba(128,128,128,.14); opacity: .78; font-weight: 600; }
  .flag.on { background: #2f7d4f; color: #fff; opacity: 1; }
  .cpuinfo { font-size: .9em; opacity: .85; line-height: 1.6; margin-top: 6px; }
  h3 { margin: 12px 0 6px; font-size: 1em; }
  h3.h0 { margin-top: 0; }
  /* ---- Pipeline-Ansicht ---- */
  .pnote { border-left: 3px solid #4aa3ff; background: rgba(74,163,255,.10); padding: 6px 10px; margin: 0 0 10px; border-radius: 3px; font-size: .92em; }
  .pstages { display: grid; grid-template-columns: repeat(5, minmax(120px, 1fr)); gap: 8px; margin: 8px 0 4px; overflow-x: auto; }
  .pstg { border: 1px solid var(--vscode-panel-border, #444); border-radius: 6px; overflow: hidden; background: rgba(128,128,128,.06); }
  .pstg h4 { margin: 0; padding: 4px 8px; font-size: .95em; display: flex; justify-content: space-between; align-items: baseline; color: #fff; }
  .pstg h4 small { font-weight: 400; font-size: .78em; }
  .pstg[data-i="0"] h4 { background: #3b6fb6; } .pstg[data-i="1"] h4 { background: #7b57b4; }
  .pstg[data-i="2"] h4 { background: #2d8451; } .pstg[data-i="3"] h4 { background: #a2681c; }
  .pstg[data-i="4"] h4 { background: #1d8188; }
  .pcard { padding: 8px; min-height: 118px; font-size: .9em; }
  .pcard .pa { opacity: .78; font-family: var(--vscode-editor-font-family, monospace); font-size: .85em; }
  .pcard .pt { font-family: var(--vscode-editor-font-family, monospace); margin: 2px 0; word-break: break-word; }
  .pcard .pt b { font-weight: 700; }
  .pcard .pc { opacity: .78; font-style: italic; font-size: .85em; }
  .pcard .pd { margin-top: 4px; opacity: .9; }
  .pcard.stalled { background: rgba(245,160,0,.20); outline: 2px solid #f5a000; outline-offset: -2px; }
  .pcard.flushed { background: rgba(229,72,77,.14); } .pcard.flushed .pt { text-decoration: line-through; opacity: .8; }
  .pcard.flushed .pd { color: var(--t-rot); }
  .pcard.bubble { display: flex; align-items: center; justify-content: center; text-align: center; opacity: .9; font-weight: 600; border: 2px dashed; margin: 6px; border-radius: 6px; min-height: 100px; }
  .pcard.bubble.stall { color: var(--t-gelb); } .pcard.bubble.flush { color: var(--t-rot); }
  .pcard.empty { opacity: .78; display: flex; align-items: center; justify-content: center; }
  .fwdtag { display: inline-block; margin: 4px 4px 0 0; padding: 0 7px; border-radius: 9px; background: #2f7d4f; color: #fff; font-size: .82em; }
  .real2 { display: grid; grid-template-columns: 1fr 4fr; gap: 8px; margin: 0 0 12px; font-size: .85em; }
  .real2 div { text-align: center; padding: 3px 6px; border-radius: 4px; border: 1px dashed var(--vscode-panel-border, #666); opacity: .85; }
  .pstats { display: flex; flex-wrap: wrap; gap: 6px 22px; margin: 6px 0 10px; font-variant-numeric: tabular-nums; font-size: .92em; }
  .pstats span b { font-weight: 600; }
  .prow { display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-start; }
  .pev { flex: 1 1 340px; min-width: 260px; }
  .pev ul { margin: 4px 0 0; padding-left: 18px; line-height: 1.5; } .pev li.warn { color: var(--t-gelb); } .pev li.bad { color: var(--t-rot); }
  .pregs { flex: 0 0 250px; }
  .diagwrap { overflow-x: auto; margin-top: 4px; }
  table.diag { border-collapse: collapse; font-size: .88em; }
  table.diag th, table.diag td { border: 1px solid var(--vscode-panel-border, #444); padding: 2px 6px; text-align: center; min-width: 38px; }
  table.diag th { font-weight: 600; opacity: .8; } table.diag th.cur { background: rgba(245,192,0,.25); opacity: 1; }
  table.diag td.lbl { text-align: left; white-space: pre; font-family: var(--vscode-editor-font-family, monospace); min-width: 170px; }
  td.c-IF { background: #3b6fb6; color: #fff; } td.c-ID { background: #7b57b4; color: #fff; } td.c-EX { background: #2d8451; color: #fff; }
  td.c-MEM { background: #a2681c; color: #fff; } td.c-WB { background: #1d8188; color: #fff; }
  td.c-stall { background: repeating-linear-gradient(45deg, #f5a000, #f5a000 4px, #c47f00 4px, #c47f00 8px); color: #000; font-weight: 600; }
  td.c-x { background: rgba(229,72,77,.22); color: var(--t-rot); text-decoration: line-through; }
  td.c-fwd::after { content: ' ⇢'; }
  /* ---- Speicher- und Stack-Ansicht ---- */
  .mono { font-family: var(--vscode-editor-font-family, monospace); font-size: var(--vscode-editor-font-size, 13px); }
  .mbar { display: flex; flex-wrap: wrap; gap: 6px 8px; align-items: center; margin-bottom: 8px; }
  .mbar input[type=text] { font: inherit; width: 110px; padding: 3px 6px; color: var(--vscode-input-foreground); background: var(--vscode-input-background); border: 1px solid var(--vscode-input-border, #555); border-radius: 3px; }
  .mem { display: flex; flex-wrap: wrap; gap: 14px; align-items: flex-start; } .mem > div:first-child { max-width: 100%; }
  .hexbox { flex: 0 1 auto; border: 1px solid var(--vscode-panel-border, #444); border-radius: 4px; background: var(--vscode-editor-background); padding: 6px 8px; overflow-x: auto; }
  .hrow { display: flex; gap: 10px; white-space: pre; align-items: center; }
  .hrow .ha { opacity: .78; }
  .hrow .hb { display: flex; gap: 0; }
  .hrow .hb span { display: inline-block; width: 2.3ch; text-align: center; border-radius: 2px; margin-right: 1px; }
  .hrow .hb span:nth-child(4n) { margin-right: 6px; }
  .hrow .hc { opacity: .78; letter-spacing: 1px; }
  .hb span.na { opacity: .74; }
  .hb span.v0 { background: rgba(74,163,255,.20); } .hb span.v1 { background: rgba(120,200,120,.20); }
  .hb span.f0 { background: rgba(190,120,220,.20); } .hb span.f1 { background: rgba(220,160,90,.20); }
  .hb span.sp { outline: 1px solid #e5484d; background: rgba(229,72,77,.28); }
  .hb span.pcb { outline: 1px solid #f5c000; background: rgba(245,192,0,.28); }
  .hb span.chg { background: rgba(245,192,0,.55); color: #000; }
  .hnote { font-size: .88em; opacity: .75; margin: 6px 0 0; }
  .ibox.hbox { margin: 6px 0 0; }
  .vars { flex: 1 1 320px; min-width: min(300px, 100%); max-height: 330px; overflow: auto; border: 1px solid var(--vscode-panel-border, #444); border-radius: 4px; }
  table.vt { border-collapse: collapse; width: 100%; font-size: .9em; }
  table.vt th { text-align: left; position: sticky; top: 0; background: var(--vscode-editor-background); padding: 3px 8px; border-bottom: 1px solid var(--vscode-panel-border, #444); }
  table.vt td { padding: 2px 8px; border-bottom: 1px solid rgba(128,128,128,.12); }
  table.vt tr.vrow { cursor: pointer; } table.vt tr.vrow:hover { background: var(--vscode-list-hoverBackground, rgba(128,128,128,.15)); }
  table.vt td.chg { background: rgba(245,192,0,.35); }
  .ramsum { display: flex; flex-wrap: wrap; gap: 6px 22px; margin: 6px 0 8px; font-variant-numeric: tabular-nums; font-size: .92em; }
  .rambar { display: flex; height: 22px; border-radius: 4px; overflow: hidden; border: 1px solid var(--vscode-panel-border, #555); margin: 4px 0 2px; max-width: 760px; }
  .rambar div { height: 100%; } .rb-data { background: #3b6fb6; } .rb-free { background: rgba(128,128,128,.15); } .rb-leg { border: 1px solid #777; } .rb-stack { background: #c9473f; }
  .rblegend { display: flex; flex-wrap: wrap; gap: 4px 16px; align-items: center; font-size: .84em; margin-bottom: 10px; }
  .rblegend span { opacity: .85; }
  .rblegend i { display: inline-block; width: 10px; height: 10px; margin-right: 5px; border-radius: 2px; vertical-align: -1px; }
  .stk { display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-start; }
  .stkbox { flex: 1 1 560px; min-width: min(420px, 100%); overflow-x: auto; }
  .callbox { flex: 0 0 300px; max-width: 100%; }
  table.st { border-collapse: collapse; width: 100%; }
  table.st th { text-align: left; padding: 3px 8px; font-size: .88em; opacity: .75; border-bottom: 1px solid var(--vscode-panel-border, #444); }
  table.st td { padding: 1px 8px; white-space: pre; }
  table.st td.o { opacity: .78; text-align: right; }
  table.st td.l { white-space: normal; font-family: var(--vscode-font-family); font-size: .92em; }
  table.st tr.spr { background: rgba(229,72,77,.22); outline: 1px solid rgba(229,72,77,.6); }
  table.st tr.k-return td.l { color: var(--t-gruen); font-weight: 600; }
  table.st tr.k-code td.l, table.st tr.k-ram td.l { color: var(--t-blau); }
  table.st tr.k-frame { background: rgba(190,120,220,.14); } table.st tr.k-frame td:first-child { border-left: 3px solid #b878dc; }
  table.st tr.k-excret td.l { color: var(--t-braun); }
  table.st tr.k-data td.l { opacity: .85; }
  table.st td.chg { background: rgba(245,192,0,.35); }
  table.st tr.cut td { text-align: center; opacity: .78; font-style: italic; }
  .stwarn { border-left: 3px solid #e5484d; background: rgba(229,72,77,.12); padding: 6px 10px; margin: 0 0 10px; border-radius: 3px; }
  ol.calls { margin: 0; padding-left: 22px; font-size: .92em; line-height: 1.55; }
  ol.calls li small { display: block; opacity: .78; line-height: 1.3; margin-bottom: 4px; }
  /* ---- Blockdiagramm ---- */
  .dpwrap { overflow-x: auto; border: 1px solid var(--vscode-panel-border, #444); border-radius: 6px; background: var(--vscode-editor-background); margin: 8px 0; }
  svg.dp { display: block; width: 100%; min-width: 760px; height: auto; }
  svg.dp text { font-family: var(--vscode-font-family), system-ui, sans-serif; font-size: 13px; fill: var(--vscode-foreground); }
  svg.dp text.m { font-family: var(--vscode-editor-font-family, monospace); }
  svg.dp text.small { font-size: 12px; } svg.dp text.tiny { font-size: 10.5px; }
  svg.dp text.bold { font-weight: 700; } svg.dp text.hd { font-size: 14px; font-weight: 600; }
  svg.dp text.dim { opacity: .78; } svg.dp text.bad { fill: var(--t-rot); } svg.dp text.warn { fill: var(--t-gelb); }
  svg.dp text.chip { fill: #fff; font-weight: 600; font-size: 13px; }
  svg.dp text.pend { fill: var(--t-gelb); }
  svg.dp .bx { fill: var(--vscode-editor-background); stroke: var(--vscode-foreground); stroke-opacity: .5; stroke-width: 1.4; }
  svg.dp .bx.on { stroke: #f5c000; stroke-opacity: 1; stroke-width: 2.4; }
  svg.dp .bx.pr { fill: rgba(128,128,128,.22); }
  svg.dp .bx.pr.on { fill: rgba(245,192,0,.20); }
  svg.dp .w { fill: none; stroke: var(--vscode-foreground); stroke-opacity: .42; stroke-width: 1.6; }
  svg.dp .w.dash { stroke-dasharray: 6 4; }
  svg.dp .w.s1 { stroke: #f5c000; stroke-opacity: 1; stroke-width: 3; }
  svg.dp .w.s2 { stroke: #2f9e5f; stroke-opacity: 1; stroke-width: 3; }
  svg.dp .w.s3 { stroke: #e5484d; stroke-opacity: 1; stroke-width: 3; }
  svg.dp .ahc0 { fill: var(--vscode-foreground); fill-opacity: .5; } svg.dp .ahc1 { fill: #f5c000; }
  svg.dp .ahc2 { fill: #2f9e5f; } svg.dp .ahc3 { fill: #e5484d; }
  svg.dp .w.fw.s0 { stroke-opacity: .2; }
  svg.dp .w.hid { stroke-opacity: 0; }
  /* ---- Pipeline: Schaltbild einfach (seit 0.14.0) ---- */
  .pseg { display: inline-flex; padding: 3px; gap: 2px; border-radius: 999px; background: rgba(128,128,128,.16); }
  .pseg button { background: transparent; color: var(--vscode-foreground); border: 0; border-radius: 999px; padding: 3px 14px; opacity: .85; }
  .pseg button:hover { background: rgba(128,128,128,.18); opacity: 1; }
  .pseg button.active { background: var(--vscode-button-background); color: var(--vscode-button-foreground); opacity: 1; }
  .phead { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; margin: 14px 0 4px; }
  .phead h3 { margin: 0; }
  svg.sdp { min-width: 820px; }
  svg.sdp text.ins { font-family: var(--vscode-editor-font-family, monospace); font-size: 14px; font-weight: 600; }
  svg.sdp text.m { font-size: 13px; }
  svg.sdp text.m.tiny { font-size: 11.5px; }
  svg.sdp text.fwt { fill: var(--t-gruen); font-weight: 600; }
  svg.sdp circle.jn { fill: var(--vscode-foreground); fill-opacity: .55; }
  svg.sdp circle.jn.on { fill: #f5c000; fill-opacity: 1; }
  svg.sdp text.ins.dim { opacity: .78; }
  svg.dp text.hd { paint-order: stroke; stroke-width: 8px; stroke-linejoin: round; }
  @supports (fill: color-mix(in srgb, red 9%, blue)) {
    svg.dp .band0 { fill: color-mix(in srgb, #3b6fb6 11%, var(--vscode-editor-background)); fill-opacity: 1; }
    svg.dp .band1 { fill: color-mix(in srgb, #7b57b4 11%, var(--vscode-editor-background)); fill-opacity: 1; }
    svg.dp .band2 { fill: color-mix(in srgb, #2d8451 11%, var(--vscode-editor-background)); fill-opacity: 1; }
    svg.dp .band3 { fill: color-mix(in srgb, #a2681c 11%, var(--vscode-editor-background)); fill-opacity: 1; }
    svg.dp .band4 { fill: color-mix(in srgb, #1d8188 11%, var(--vscode-editor-background)); fill-opacity: 1; }
    svg.dp text.hd0 { stroke: color-mix(in srgb, #3b6fb6 11%, var(--vscode-editor-background)); }
    svg.dp text.hd1 { stroke: color-mix(in srgb, #7b57b4 11%, var(--vscode-editor-background)); }
    svg.dp text.hd2 { stroke: color-mix(in srgb, #2d8451 11%, var(--vscode-editor-background)); }
    svg.dp text.hd3 { stroke: color-mix(in srgb, #a2681c 11%, var(--vscode-editor-background)); }
    svg.dp text.hd4 { stroke: color-mix(in srgb, #1d8188 11%, var(--vscode-editor-background)); }
  }
  svg.dp .rfr { fill: rgba(128,128,128,.10); stroke: none; }
  svg.dp .rfr.rd { fill: rgba(74,163,255,.32); } svg.dp .rfr.wr { fill: rgba(47,158,95,.38); }
  svg.dp .rfr.chg { stroke: #f5c000; stroke-width: 1.4; }
  svg.dp .rfr.pend { stroke: #d99a00; stroke-width: 1.4; stroke-dasharray: 4 2; }
${CHIP_CSS}${TIMING_CSS}${CONSOLE_CSS}${CRASH_CSS}${TIMER_CSS}${CROSSING_CSS}${CONVEYOR_CSS}${ADC_CSS}${KEYPAD_CSS}${AUFBAU_CSS}${MACHINULA_CSS}${MQTT_CSS}${UI_CSS}${PAGE_CSS}</style>
${web ? web.head : ''}</head>
<body>
${web ? web.start : ''}<!-- Kopfleiste seit 0.18.0: eine Zeile – Lernsituation, Start/Pause/Reset, Zustand, Weiteres unter „Mehr“ -->
<header class="hx" id="hx">
  <div class="hleft">
  <div class="brand" title="Machinula – Die Mikrocontroller-Werkstatt">${MACHINULA_ICON}<h2>Machinula</h2></div>
  <div class="pick">
    <select id="scenario" aria-label="Lernsituation oder Versuchsaufbau" title="Lernsituation oder Versuchsaufbau wählen"></select>
  </div>
  </div>
  <!-- seit 0.19.0 (Apple HIG: höchstens drei Gruppen): links Lernsituation | Mitte Ablauf | rechts Zustand, Programm, Fokus -->
  <div class="hmid">
  <!-- seit 0.18.2: ▶ ❚❚ ⟲ als Symbole und das Tempo (Pop-up) in einer Gruppe; Programm eigene Taste (Apple HIG: Pop-up für Werte, Pull-down für Befehle) -->
  <div class="seg" role="group" aria-label="Simulation">
    <button id="start" title="Start – Simulation starten" aria-label="Start">▶</button><button id="pause" class="secondary" title="Pause – Simulation anhalten" aria-label="Pause">❚❚</button><button id="reset" class="secondary" title="Reset – Controller neu starten (wie der Reset-Taster)" aria-label="Reset">⟲</button><select id="speed" aria-label="Tempo" title="Tempo der Simulation (1× = Echtzeit)">
      <option value="0.00001">0,00001×</option>
      <option value="0.0001">0,0001×</option>
      <option value="0.001">0,001×</option>
      <option value="0.01">0,01×</option>
      <option value="0.1">0,1×</option>
      <option value="0.5">0,5×</option>
      <option value="1" selected>1×</option>
      <option value="2">2×</option>
      <option value="10">10×</option>
      <option value="max">max</option>
    </select>
  </div>
  <div class="sv" id="sv" role="group" aria-label="Geteilte Ansicht">
    <button type="button" class="hicon" id="split-btn" aria-haspopup="true" aria-expanded="false" title="Geteilte Ansicht: eine zweite Ansicht neben die Lernsituation laden – beide laufen gleichzeitig" aria-label="Geteilte Ansicht"><svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="2.5" width="13" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.3"/><rect x="8" y="3.2" width="5.8" height="9.6" rx="1.2" fill="currentColor" opacity=".45"/><line x1="8" y1="3" x2="8" y2="13" stroke="currentColor" stroke-width="1.3"/></svg><span class="car" aria-hidden="true">▾</span></button><button type="button" class="hicon" id="swap-btn" hidden title="Seiten tauschen: die beiden Hälften tauschen" aria-label="Seiten tauschen">⇄</button>
    <div class="moremenu" id="split-menu" role="menu" aria-label="In die zweite Hälfte laden" hidden>
      <button class="mi" role="menuitemradio" aria-checked="false" data-split="timing"><span class="ck"></span><span class="ic" aria-hidden="true">∿</span>Signale</button>
      <button class="mi" role="menuitemradio" aria-checked="false" data-split="pins"><span class="ck"></span><span class="ic" aria-hidden="true">⌗</span>Pins</button>
      <button class="mi" role="menuitemradio" aria-checked="false" data-split="timer"><span class="ck"></span><span class="ic" aria-hidden="true">◷</span>Timer</button>
      <button class="mi" role="menuitemradio" aria-checked="false" data-split="mqtt" id="split-mqtt" hidden><span class="ck"></span><span class="ic" aria-hidden="true">${MQTT_ICON}</span>MQTT</button>
      <button class="mi" role="menuitemradio" aria-checked="false" data-split="cpu"><span class="ck"></span><span class="ic" aria-hidden="true">▦</span>Prozessor</button>
    </div>
  </div>
  </div>
  <button type="button" class="hwarn" id="hx-warn" hidden></button>
  <div class="pgrp">
  <!-- Zustandsanzeige: Klick zeigt Zyklen, PC und Datei (#st-pop), nach einem Absturz das Kärtchen (crashview.ts) -->
  <div class="pwrap" id="st-wrap"><button type="button" class="pill" id="st-pill" aria-haspopup="true" aria-expanded="false" aria-controls="st-pop"><span class="pd" aria-hidden="true">○</span><b id="st-word" role="status" aria-live="polite">Kein Programm</b><span id="st-time"></span></button>${CRASH_HTML}
  <div class="moremenu" id="st-pop" hidden><dl class="stats">
  <dt>Simulierte Zeit</dt><dd id="s-time">–</dd>
  <dt>Zyklen</dt><dd id="s-cycles">–</dd>
  <dt>PC</dt><dd id="s-pc">–</dd>
  <dt>Geschwindigkeit</dt><dd id="s-factor">–</dd>
</dl><div id="file">Keine Firmware geladen.</div></div></div>
  <div class="prog" id="hx-more">
    <button type="button" class="secondary" id="more-btn" aria-haspopup="true" aria-expanded="false" title="Programm"><span aria-hidden="true">▤</span> <span id="prog-name">Eigenes Programm</span> ▾</button>
    <div class="moremenu" id="more-menu" role="menu" hidden>
      <div class="mh">Programm</div>
      <button class="mi cur" id="prog-own" role="menuitemradio" aria-checked="true" title="Das eigene Programm verwenden (firmware.elf bzw. .ino.elf)"><span class="ck">✓</span><span>Eigenes Programm<small id="more-file"></small></span></button>
      <button class="mi" id="solution" role="menuitemradio" aria-checked="false" hidden title="Musterlösung dieser Lernsituation laden (danach ▶ Start drücken; die eigene firmware.elf bleibt unverändert)"><span class="ck"></span><span>Musterlösung</span></button>
      <div class="msep"></div>
      <button id="load" class="mi" role="menuitem" title="${web ? LOAD_TITLE_WEB : LOAD_TITLE}"><span class="ck"></span>Anderes Programm laden …</button>
      <button id="auto" class="mi" role="menuitem" title="Wieder automatisch die zuletzt gebaute firmware.elf bzw. .ino.elf im Projekt verwenden"${web ? ' hidden' : ''}><span class="ck"></span>Automatisch suchen</button>
    </div>
  </div>
  <button type="button" class="hicon" id="focus-btn" title="Fokus: nur die Lernsituation zeigen, z. B. am Beamer (Taste F, zurück mit Esc)" aria-label="Fokus">⤢</button>
  </div>
</header>
<div id="fbar" role="toolbar" aria-label="Fokus" hidden><button type="button" id="f-start" title="Start" aria-label="Start">▶</button><button type="button" class="secondary hicon" id="f-pause" title="Pause" aria-label="Pause">❚❚</button><span id="f-state"></span><button type="button" class="secondary" id="f-exit" title="Fokus beenden (Esc)">✕ Fokus beenden</button></div>
<div id="msg"></div>
<!-- Bauteil-Beschreibung als Blatt im Machinula-Fenster (seit 0.18.2; vorher eigenes VS-Code-Fenster daneben) -->
<aside id="psheet" class="psheet" role="dialog" aria-modal="false" aria-labelledby="ps-title" hidden>
  <header><b id="ps-title"></b><button type="button" class="secondary" id="ps-win"${web ? ' hidden' : ''} title="Beschreibung in einem eigenen VS-Code-Fenster öffnen">↗ In eigenem Fenster</button><button type="button" class="secondary" id="ps-close" title="Schließen (Esc)" aria-label="Schließen">✕</button></header>
  <div class="ps-body" id="ps-body"></div>
</aside>
<div class="shell" id="shell">
<nav class="side" id="side" aria-label="Bereiche">
  <button class="nav" id="nav-start" data-area="start" title="Start"><span class="ic">⌂</span><span class="lbl">Start</span></button>
  <div class="grp" id="grp-ls">Lernsituation</div>
  <button class="nav" id="nav-sketch" data-area="sketch" title="Lernsituation ansehen und bedienen"><span class="ic">▣</span><span class="lbl"><span id="nav-ls-name">Lernsituation</span></span></button>
  <div class="grp">Beobachten</div>
  <button class="nav" id="nav-timing" data-area="timing" title="Signale: Pegel der Pins über der Zeit (Timing-Diagramm)"><span class="ic">∿</span><span class="lbl">Signale</span></button>
  <button class="nav" id="nav-pins" data-area="pins" title="Pins: wie jeder Anschluss des Controllers eingestellt ist"><span class="ic">⌗</span><span class="lbl">Pins</span></button>
  <button class="nav" id="nav-timer" data-area="timer" title="Timer: Zähler, Takt, PWM und Interrupts"><span class="ic">◷</span><span class="lbl">Timer</span></button>
  <button class="nav" id="nav-mqtt" data-area="mqtt" title="MQTT: Ablauf, Pakete, Broker, AT-Befehle" hidden><span class="ic">${MQTT_ICON}</span><span class="lbl">MQTT</span></button>
  <div class="grp">Für Fortgeschrittene</div>
  <button class="nav adv" id="nav-cpu" data-area="cpu" title="Prozessor: Assembler, Codespeicher, Stack, Pipeline – Schritt für Schritt"><span class="ic">▦</span><span class="lbl">Prozessor</span></button>
  <button class="fold lang" id="nav-lang"><span class="ic"><svg viewBox="0 0 16 16" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.2"><circle cx="8" cy="8" r="6.4"/><ellipse cx="8" cy="8" rx="2.9" ry="6.4"/><path d="M1.6 8h12.8M2.5 4.8h11M2.5 11.2h11"/></g></svg></span><span class="lbl" id="nav-lang-name"></span></button>
  <button class="fold" id="nav-fold" title="Leiste einklappen" aria-label="Leiste einklappen" aria-expanded="true"><span class="ic">«</span></button>
</nav>
<div class="main" id="main">
<div id="crumb" hidden><button type="button" id="crumb-back" title="Zurück zur Lernsituation">‹ Lernsituation</button><span class="path"><b id="crumb-here"></b></span></div>
<div id="split-bar" hidden role="separator" aria-orientation="vertical" aria-label="Breite der beiden Hälften ändern" tabindex="0" title="Ziehen: Breite ändern · Doppelklick: halbe-halbe"></div>
<div id="split-head" hidden><b id="split-name"></b><button type="button" id="split-close" title="Geteilte Ansicht schließen" aria-label="Geteilte Ansicht schließen">✕</button></div>
${web ? START_WEB_HTML : START_HTML}
<section id="tab-hw" hidden>
<div id="view-parts"><p id="desc"></p><div class="stage" id="stage-box"><div id="stage"></div></div>${CROSSING_HTML}</div>
<div id="view-timing" hidden>${TIMING_HTML}</div>
${CONSOLE_HTML}
</section>
<section id="tab-dbg" hidden>
  <div class="dbgbar">
    <label class="chk" title="Ist das Kästchen aus, läuft die Simulation über Haltepunkte hinweg. Einzelschritt schaltet es selbst ein."><input type="checkbox" id="dbg-on"> Haltepunkte beachten</label>
    <button id="step" class="secondary" title="Genau einen Befehl ausführen">⤵ Einzelschritt</button>
    <button id="stepover" class="secondary" title="Unterprogrammaufruf (bl) am Stück ausführen, z. B. delay()">⤼ Aufruf am Stück</button>
    <button type="button" class="ibtn" data-info="dbg" title="Erklärung ein-/ausblenden" aria-expanded="false">i</button>
  </div>
  <div class="ibox" data-ibox="dbg" hidden><button type="button" class="ix" data-info="dbg" title="Ausblenden" aria-label="Erklärung ausblenden">✕</button><p class="hint" id="dbg-hint"></p></div>
  <div class="subtabs" role="tablist">
    <button class="tab sub" id="sub-chip-btn" role="tab" data-sub="chip" title="Alle Pins des Controllers im Gehäuse LQFP48">Pinout</button>
    <button class="tab sub active" id="sub-code-btn" role="tab" data-sub="code">Assembler</button>
    <button class="tab sub" id="sub-mem-btn" role="tab" data-sub="mem">Codespeicher</button>
    <button class="tab sub" id="sub-stack-btn" role="tab" data-sub="stack">Stack</button>
    <button class="tab sub" id="sub-pipe-btn" role="tab" data-sub="pipe">Pipeline</button>
    <button class="tab sub" id="sub-timer-btn" role="tab" data-sub="timer">Timer</button>
  </div>
  <section id="sub-chip" hidden><div id="view-chip">${CHIP_HTML}</div></section>
  <section id="sub-code">
  <div class="dbg">
    <div class="code">
      <div class="fhead">
        <label for="fsel">Funktion</label>
        <select id="fsel"></select>
        <button id="topc" class="secondary">Zum PC</button>
        <span class="fmeta" id="fmeta"></span>
      </div>
      <div class="listing" id="listing"></div>
      <div class="bplist" id="bplist"></div>
    </div>
    <div class="side">
      <h3 class="h0">Register</h3>
      <div class="regs" id="regs"></div>
      <div class="flags" id="flags"></div>
      <div class="cpuinfo" id="cpuinfo"></div>
    </div>
  </div>
</section>
<section id="sub-pipe" hidden>
  <div class="dbgbar pbar">
    <button id="p-clk" title="Alle Befehle eine Stufe weiter">⏭ Takt</button>
    <button id="p-ins" class="secondary" title="So viele Takte, bis ein weiterer Befehl in WB fertig ist">⤵ bis Befehl fertig</button>
    <button id="p-play" class="secondary">▶ Abspielen</button>
    <label>Tempo
      <select id="p-speed"><option value="1">1 Takt/s</option><option value="2" selected>2 Takte/s</option><option value="4">4 Takte/s</option><option value="10">10 Takte/s</option></select>
    </label>
    <label>Hazards
      <select id="p-mode">
        <option value="forward">Stall + Forwarding</option>
        <option value="stall">nur Stall (ohne Forwarding)</option>
        <option value="none">ideal (Hazards ausgeblendet)</option>
      </select>
    </label>
    <button id="p-refill" class="secondary" title="Pipeline leeren und ab dem PC neu füllen">⟲ Pipeline leeren</button>
    <button type="button" class="ibtn" data-info="pipe" title="Erklärung ein-/ausblenden" aria-expanded="false">i</button>
  </div>
  <div class="ibox" data-ibox="pipe" hidden><button type="button" class="ix" data-info="pipe" title="Ausblenden" aria-label="Erklärung ausblenden">✕</button><p data-i><b>Lehrbuchmodell:</b> klassische 5-stufige Pipeline (IF, ID, EX, MEM, WB). Der echte Cortex-M0+ im STM32C031 hat nur <b>2 Stufen</b> (Fetch und Decode/Execute). Das Modell ändert nichts am Ergebnis der Simulation, es macht nur das Fließband-Prinzip sichtbar.</p><p class="hint" id="p-hint"></p></div>
  <h3>Mehrtaktdiagramm</h3>
  <div class="diagwrap"><table class="diag" id="p-diag"></table></div>
  <div class="phead">
    <h3>Schaltbild</h3>
    <div class="pseg" role="group" aria-label="Schaltbild">
      <button id="p-simple" class="active" title="Fünf Stufen nebeneinander, nur die wichtigsten Blöcke">Einfach</button>
      <button id="p-full" title="Vollständiger Datenpfad mit Multiplexern und Pipeline-Registern">Ausführlich</button>
    </div>
    <button type="button" class="ibtn wide" data-info="pcol" title="Erklärung ein-/ausblenden" aria-expanded="false"><b>i</b>Farben</button>
  </div>
  <div id="p-simple-box">
    <div class="dpwrap"><svg id="sdp" class="dp sdp" viewBox="0 0 1100 480" role="img" aria-label="Vereinfachter Datenpfad der Pipeline"></svg></div>
    <div class="ibox" data-ibox="pcol" hidden><button type="button" class="ix" data-info="pcol" title="Ausblenden" aria-label="Erklärung ausblenden">✕</button><p class="hint">In jeder Stufe steht der Befehl, der gerade dort bearbeitet wird. Gelb = aktiver Weg in diesem Takt, grün = Forwarding (Ergebnis wird direkt weitergereicht), rot gestrichelt = Sprung.</p></div>
  </div>
  <div id="p-full-box" hidden>
    <div class="dpwrap"><svg id="dp" class="dp" viewBox="0 0 900 1090" role="img" aria-label="Blockdiagramm der Pipeline"></svg></div>
    <div class="ibox" data-ibox="pcol" hidden><button type="button" class="ix" data-info="pcol" title="Ausblenden" aria-label="Erklärung ausblenden">✕</button><p class="hint">Blockdiagramm: Die Pipeline-Register (IF/ID, ID/EX, EX/MEM, MEM/WB) enthalten den Zwischenstand des Befehls in der jeweils nächsten Stufe. Gelb = aktiver Weg in diesem Takt, grün = Forwarding, rot = Sprung bzw. verworfene Befehle.</p></div>
  </div>
  <h3>Stufen im aktuellen Takt</h3>
  <div class="pstages" id="p-stages"></div>
  <div class="real2"><div>Echter M0+: Stufe 1 · Fetch</div><div>Echter M0+: Stufe 2 · Decode + Execute (entspricht ID, EX, MEM und WB zusammen)</div></div>
  <div class="pstats" id="p-stats"></div>
  <div class="prow">
    <div class="pev"><h3 class="h0">Was passiert in diesem Takt?</h3><ul id="p-events"></ul></div>
    <div class="pregs"><h3 class="h0">Registerdatei (Stand nach WB)</h3><div class="regs" id="p-regs"></div><div class="flags" id="p-flags"></div></div>
  </div>
</section>
<section id="sub-mem" hidden>
  <div class="mbar">
    <button id="m-sram" class="secondary" title="Anfang des RAM (0x20000000)">SRAM</button>
    <button id="m-flash" class="secondary" title="Anfang des Flash (0x08000000)">Flash</button>
    <button id="m-sp" class="secondary" title="Zum Stackpointer springen">→ SP</button>
    <button id="m-pc" class="secondary" title="Zum Programmzähler springen">→ PC</button>
    <label>Adresse <input type="text" id="m-addr" placeholder="0x20000000" spellcheck="false"></label>
    <button id="m-go" class="secondary">Gehe zu</button>
    <button id="m-prev" class="secondary" title="256 Byte zurück">◀</button>
    <button id="m-next" class="secondary" title="256 Byte vor">▶</button>
    <label class="chk"><input type="checkbox" id="m-follow"> SP folgen</label>
    <span class="fmeta" id="m-region"></span>
    <button type="button" class="ibtn" data-info="mem" title="Erklärung ein-/ausblenden" aria-expanded="false">i</button><button type="button" class="ibtn wide" data-info="memcol" title="Erklärung ein-/ausblenden" aria-expanded="false"><b>i</b>Farben</button>
  </div>
  <div class="ibox" data-ibox="mem" hidden><button type="button" class="ix" data-info="mem" title="Ausblenden" aria-label="Erklärung ausblenden">✕</button><p class="hint">Die Bytes stehen so im Speicher, wie der Cortex-M0+ sie sieht (Little Endian: das niedrigste Byte steht an der niedrigsten Adresse). Peripherie-Register werden nicht gelesen, weil schon das Lesen Zustand ändern kann; sie erscheinen als „--“.</p></div>
  <div class="mem">
    <div>
      <div class="hexbox mono" id="m-hex"></div>
      <div class="ibox hbox" data-ibox="memcol" hidden><button type="button" class="ix" data-info="memcol" title="Ausblenden" aria-label="Erklärung ausblenden">✕</button><p class="hnote">Rot: Stackpointer (4 Byte) · Gelb umrandet: Programmzähler (Befehl) · Gelb gefüllt: seit dem letzten Halt geändert · Blau/Grün/Lila/Orange: zusammengehörige Variable bzw. Funktion (Mauszeiger darüber zeigt den Namen)</p></div>
    </div>
    <div class="vars"><table class="vt mono" id="m-vars"></table></div>
  </div>
</section>
<section id="sub-stack" hidden>
  <div id="s-warn" class="stwarn" hidden></div>
  <div class="ramsum" id="s-sum"></div>
  <div class="rambar" id="s-bar"></div>
  <div class="rblegend"><span><i class="rb-data"></i>globale Variablen / Heap</span><span><i class="rb-free rb-leg"></i>frei</span><span><i class="rb-stack"></i>Stack (belegt)</span><button type="button" class="ibtn" data-info="stack" title="Erklärung ein-/ausblenden" aria-expanded="false">i</button></div>
  <div class="ibox" data-ibox="stack" hidden><button type="button" class="ix" data-info="stack" title="Ausblenden" aria-label="Erklärung ausblenden">✕</button><p class="hint" data-i>Der Stack wächst bei ARM nach unten: <b>push</b> verkleinert den SP, <b>pop</b> vergrößert ihn. Oben steht der Stack-Anfang (höchste Adresse), unten der aktuelle SP. Die Deutung der Wörter ist eine Schätzung aus dem Programmablauf – der Prozessor kennt keine „Funktionsrahmen“.</p></div>
  <div class="stk">
    <div class="stkbox mono"><table class="st" id="s-tab"></table></div>
    <div class="callbox">
      <h3 class="h0">Aufrufkette (geschätzt)</h3>
      <ol class="calls" id="s-calls"></ol>
    </div>
  </div>
</section>
<section id="sub-timer" hidden>
  ${TIMER_HTML}
</section>
</section>
${MQTT_HTML}
${PAGE_HTML}
</div>
</div>
<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  const DATA = ${scenarioJson};
  const $ = (id) => document.getElementById(id);
  // relang: Beim Umschalten der Sprache wird nur neu gezeichnet; Schaltung, Szene und Eingänge im Simulator bleiben unberührt
  let relang = false;
  const SIM_CMDS = ['scene', 'sceneParam', 'sceneCmd', 'inputs', 'bounce'];
  const post = (cmd, value) => { if (!relang || SIM_CMDS.indexOf(cmd) < 0) vscode.postMessage({ type: 'cmd', cmd, value }); };
  const NS = 'http://www.w3.org/2000/svg';
  const LANG0 = '${lang}';
${I18N_JS}
  // ---------- Zeichnen der Bauteile (nur der Aufbau, ohne Controller) ----------
  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function text(parent, x, y, str, size, fill, weight, anchor) {
    const t = el('text', { x, y, 'font-size': size, fill, 'font-weight': weight || 400, 'text-anchor': anchor || 'middle' }, parent);
    t.textContent = str;
    return t;
  }
  // seit 0.20.0: Erklärtexte und Zusatzangaben in den Zeichnungen ausgeblendet (stehen im Handbuch)
  function xn(t) { t.classList.add('xn'); return t; }
  // Pin-Schild: seit 0.20.0 nur der Pin-Name (z. B. PA11), ohne „Port A · rot“; Größe bleibt, damit die Leitungen passen
  function pinTag(parent, cx, y, title, sub, fill) {
    // seit 0.21.0: sub = Funktionswort (z. B. „Motor“), zweite Zeile in der Farbe des Schilds; leer bei GND
    const w = 112, h = 46;
    el('rect', { x: cx - w / 2, y, width: w, height: h, rx: 8, fill: '#10151f', stroke: fill, 'stroke-width': 1.6 }, parent);
    text(parent, cx, sub ? y + 21 : y + h / 2 + 6, title, 16, fill, 700);
    if (sub) text(parent, cx, y + 38, sub, 12, fill, 600);
  }
  /** Gibt { update(outputs) } zurück. Jede Bauteilart legt sich in ein <g>. */
  const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  function drawLed(g, part, id) {
    const c = part.color;
    const defs = el('defs', {}, g);
    const glass = el('radialGradient', { id: 'glass' + id, cx: '38%', cy: '30%', r: '75%' }, defs);
    el('stop', { offset: '0', 'stop-color': '#5b6678' }, glass);
    el('stop', { offset: '1', 'stop-color': '#262d3b' }, glass);
    const lit = el('radialGradient', { id: 'lit' + id, cx: '40%', cy: '32%', r: '78%' }, defs);
    el('stop', { offset: '0', 'stop-color': '#ffffff' }, lit);
    el('stop', { offset: '0.35', 'stop-color': c }, lit);
    el('stop', { offset: '1', 'stop-color': c, 'stop-opacity': '0.78' }, lit);
    const halo = el('radialGradient', { id: 'halo' + id }, defs);
    el('stop', { offset: '0', 'stop-color': c, 'stop-opacity': '0.65' }, halo);
    el('stop', { offset: '1', 'stop-color': c, 'stop-opacity': '0' }, halo);

    text(g, 0, 18, TR(part.label), 18, '#e8edf5', 600);

    // Zuleitungen
    el('path', { d: 'M-18 180 V212 L-60 253', stroke: '#c9ced8', 'stroke-width': 4, 'stroke-linecap': 'round', fill: 'none' }, g);
    el('path', { d: 'M18 180 V212 L60 253', stroke: '#c9ced8', 'stroke-width': 4, 'stroke-linecap': 'round', fill: 'none' }, g);

    // Halo (leuchtet nur bei AN)
    const glow = el('circle', { class: 'glow', cx: 0, cy: 128, r: 118, fill: 'url(#halo' + id + ')', opacity: 0 }, g);

    // Gehäuse: Kuppel + Rand
    el('path', { d: 'M-52 168 V108 A52 52 0 0 1 52 108 V168 Z', fill: 'url(#glass' + id + ')', stroke: '#6c7890', 'stroke-width': 2 }, g);
    const litBody = el('path', { class: 'glow', d: 'M-52 168 V108 A52 52 0 0 1 52 108 V168 Z', fill: 'url(#lit' + id + ')', opacity: 0 }, g);
    el('rect', { x: -60, y: 166, width: 120, height: 14, rx: 4, fill: '#8a93a6', stroke: '#5c667a', 'stroke-width': 1.5 }, g);
    // Glanzlicht
    el('path', { d: 'M-34 112 A34 34 0 0 1 -12 80', stroke: '#ffffff', 'stroke-opacity': 0.5, 'stroke-width': 5, 'stroke-linecap': 'round', fill: 'none' }, g);
    // Innenleben (Anode/Kathode), nur schematisch
    el('path', { d: 'M-18 168 V132 M18 168 V120 H-4', stroke: '#333c4c', 'stroke-width': 2.5, fill: 'none', 'stroke-linecap': 'round', opacity: 0.8 }, g);

    // Anschlüsse mit Pin-Beschriftung
    pinTag(g, -60, 252, part.signal, 'LED', '#ffcf5a');
    pinTag(g, 60, 252, 'GND', '', '#8fa3c0');

    const state = text(g, 0, 42, TR('AUS'), 14, '#9aa7bd', 700);
    return {
      update(out) {
        const on = !!out[part.signal];
        glow.setAttribute('opacity', on ? 1 : 0);
        litBody.setAttribute('opacity', on ? 1 : 0);
        state.textContent = on ? TR('AN  ·  {0} = HIGH', part.signal) : TR('AUS  ·  {0} = LOW', part.signal);
        state.setAttribute('fill', on ? part.color : '#9aa7bd');
      },
    };
  }
  /** Ampel: Gehäuse mit Lampen von oben nach unten; jede Lampe trägt ihr Pin-Schild und leuchtet bei HIGH. */
  function drawTraffic(g, part, id) {
    const hx = -70;
    text(g, 0, 18, TR(part.label), 18, '#e8edf5', 600);
    el('rect', { x: hx - 3, y: 234, width: 6, height: 18, fill: '#c9ced8' }, g);
    el('rect', { x: hx - 62, y: 26, width: 124, height: 210, rx: 18, fill: '#1b2230', stroke: '#6c7890', 'stroke-width': 2 }, g);
    const ups = [];
    part.lamps.forEach((lamp, i) => {
      const cy = 60 + i * 64;
      const defs = el('defs', {}, g);
      const halo = el('radialGradient', { id: 'th' + id + i }, defs);
      el('stop', { offset: '0', 'stop-color': lamp.color, 'stop-opacity': '0.7' }, halo);
      el('stop', { offset: '1', 'stop-color': lamp.color, 'stop-opacity': '0' }, halo);
      const glow = el('circle', { cx: hx, cy: cy, r: 62, fill: 'url(#th' + id + i + ')', opacity: 0 }, g);
      el('circle', { cx: hx, cy: cy, r: 29, fill: '#10151f', stroke: '#4a566c', 'stroke-width': 2 }, g);
      const dim = el('circle', { cx: hx, cy: cy, r: 24, fill: lamp.color, opacity: 0.16 }, g);
      const lit = el('circle', { cx: hx, cy: cy, r: 24, fill: lamp.color, opacity: 0 }, g);
      const shine = el('circle', { cx: hx - 7, cy: cy - 8, r: 6, fill: '#ffffff', opacity: 0 }, g);
      el('path', { d: 'M' + (hx + 62) + ' ' + cy + ' H' + (hx + 100), stroke: '#c9ced8', 'stroke-width': 4, 'stroke-linecap': 'round', fill: 'none' }, g);
      pinTag(g, hx + 156, cy - 23, lamp.signal, cap1(TR(lamp.label)), lamp.color);
      ups.push(function (out) {
        const on = !!out[lamp.signal];
        glow.setAttribute('opacity', on ? 1 : 0);
        lit.setAttribute('opacity', on ? 1 : 0);
        shine.setAttribute('opacity', on ? 0.55 : 0);
        dim.setAttribute('opacity', on ? 0 : 0.16);
      });
    });
    pinTag(g, hx, 250, 'GND', '', '#8fa3c0');
    return { update(out) { ups.forEach((u) => u(out)); } };
  }
  // ---------- Externe Eingänge (von der Oberfläche getrieben) ----------
  let inputLevels = {};
  function sendInputs() { post('inputs', inputLevels); }
  /** Straße aus der Vogelperspektive: Ampel, Kontaktschleife im Boden und ein ziehbares Auto. */
  function drawRoadLight(g, part, id) {
    const hx = 550;
    const loop = part.loop;
    const disp = part.display || null;
    const dy = disp ? 130 : 0;
    const top = g;
    text(top, 400, 18, TR(part.label), 18, '#e8edf5', 600);

    // 7-Segment-Anzeige (oben links), Segmente a bis g = PB0 bis PB6
    const segUps = [];
    if (disp) {
      const dx0 = 20, dy0 = 34;
      el('rect', { x: dx0, y: dy0, width: 78, height: 96, rx: 10, fill: '#0b0e14', stroke: '#6c7890', 'stroke-width': 2 }, top);
      const T = 8, L = 40, X = dx0 + 15, Y = dy0 + 10;
      const H = function (cy) { return (X + 3) + ',' + cy + ' ' + (X + 3 + T / 2) + ',' + (cy - T / 2) + ' ' + (X + 3 + L - T / 2) + ',' + (cy - T / 2) + ' ' + (X + 3 + L) + ',' + cy + ' ' + (X + 3 + L - T / 2) + ',' + (cy + T / 2) + ' ' + (X + 3 + T / 2) + ',' + (cy + T / 2); };
      const V = function (cx, y0) { return cx + ',' + (y0 + 3) + ' ' + (cx + T / 2) + ',' + (y0 + 3 + T / 2) + ' ' + (cx + T / 2) + ',' + (y0 + 3 + L / 2 + 6) + ' ' + cx + ',' + (y0 + 3 + L / 2 + 6 + 3) + ' ' + (cx - T / 2) + ',' + (y0 + 3 + L / 2 + 6) + ' ' + (cx - T / 2) + ',' + (y0 + 3 + T / 2); };
      const pts = [
        H(Y), V(X + L + 3, Y), V(X + L + 3, Y + 38), H(Y + 76), V(X + 3, Y + 38), V(X + 3, Y), H(Y + 38),
      ];
      disp.segments.forEach(function (seg, i) {
        const dim = el('polygon', { points: pts[i], fill: seg.color, opacity: 0.13 }, top);
        const lit = el('polygon', { points: pts[i], fill: seg.color, opacity: 0 }, top);
        segUps.push(function (out) { const on = !!out[seg.signal]; lit.setAttribute('opacity', on ? 1 : 0); dim.setAttribute('opacity', on ? 0 : 0.13); });
        // kleines Pin-Schild: Pin und Segmentname
        const tx = 132 + i * 58;
        el('rect', { x: tx - 27, y: 60, width: 54, height: 44, rx: 7, fill: '#10151f', stroke: seg.color, 'stroke-width': 1.5 }, top);
        text(top, tx, 77, seg.signal, 13, seg.color, 700);
        text(top, tx, 95, TR('Seg. {0}', seg.label.slice(-1)), 11, seg.color, 600);
      });
      // Sammelleitung: je Segment eine Leitung von der Anzeige zum Pin-Schild (unter den Schildern zusammengefasst)
      const busY = 116, lastX = 132 + (disp.segments.length - 1) * 58;
      let bus = 'M' + (dx0 + 78) + ' ' + busY + ' H' + lastX;
      disp.segments.forEach(function (seg, i) { bus += ' M' + (132 + i * 58) + ' ' + busY + ' V103'; });
      el('path', { d: bus, stroke: '#c9ced8', 'stroke-width': 3, 'stroke-linecap': 'round', fill: 'none' }, top);
      text(top, 330, 52, TR(disp.label), 12, '#9aa7bd');
    }

    g = el('g', { transform: 'translate(0,' + dy + ')' }, top);
    const road = { x: 0, y: 125, w: 470, h: 120 };
    const lane = { y: road.y + road.h / 2, h: road.h / 2 };       // rechte Fahrspur (Fahrtrichtung nach rechts = untere Hälfte)
    const lp = { x: 250, y: lane.y + 6, w: 90, h: lane.h - 12 };

    // Ampel (Anzeige wie im Szenario "Ampel")
    el('rect', { x: hx - 3, y: 234, width: 6, height: 18, fill: '#c9ced8' }, g);
    el('rect', { x: hx - 62, y: 26, width: 124, height: 210, rx: 18, fill: '#1b2230', stroke: '#6c7890', 'stroke-width': 2 }, g);
    const ups = segUps.map(function (u) { return { update: u }; });
    part.lamps.forEach((lamp, i) => {
      const cy = 60 + i * 64;
      const defs = el('defs', {}, g);
      const halo = el('radialGradient', { id: 'rh' + id + i }, defs);
      el('stop', { offset: '0', 'stop-color': lamp.color, 'stop-opacity': '0.7' }, halo);
      el('stop', { offset: '1', 'stop-color': lamp.color, 'stop-opacity': '0' }, halo);
      const glow = el('circle', { cx: hx, cy: cy, r: 62, fill: 'url(#rh' + id + i + ')', opacity: 0 }, g);
      el('circle', { cx: hx, cy: cy, r: 29, fill: '#10151f', stroke: '#4a566c', 'stroke-width': 2 }, g);
      const dim = el('circle', { cx: hx, cy: cy, r: 24, fill: lamp.color, opacity: 0.16 }, g);
      const lit = el('circle', { cx: hx, cy: cy, r: 24, fill: lamp.color, opacity: 0 }, g);
      const shine = el('circle', { cx: hx - 7, cy: cy - 8, r: 6, fill: '#ffffff', opacity: 0 }, g);
      el('path', { d: 'M' + (hx + 62) + ' ' + cy + ' H' + (hx + 100), stroke: '#c9ced8', 'stroke-width': 4, 'stroke-linecap': 'round', fill: 'none' }, g);
      pinTag(g, hx + 156, cy - 23, lamp.signal, cap1(TR(lamp.label)), lamp.color);
      ups.push({ update: function (out) {
        const on = !!out[lamp.signal];
        glow.setAttribute('opacity', on ? 1 : 0);
        lit.setAttribute('opacity', on ? 1 : 0);
        shine.setAttribute('opacity', on ? 0.55 : 0);
        dim.setAttribute('opacity', on ? 0 : 0.16);
      } });
    });
    pinTag(g, hx, 250, 'GND', '', '#8fa3c0');

    // Straße: Mittellinie teilt in zwei Fahrspuren, Haltelinie nur in der rechten (unteren) Spur
    el('rect', { x: road.x, y: road.y, width: road.w, height: road.h, fill: '#2b3242' }, g);
    el('path', { d: 'M0 ' + road.y + ' H' + road.w + ' M0 ' + (road.y + road.h) + ' H' + road.w, stroke: '#8a93a6', 'stroke-width': 3, fill: 'none' }, g);
    el('path', { d: 'M0 ' + lane.y + ' H' + road.w, stroke: '#e8edf5', 'stroke-opacity': 0.55, 'stroke-width': 2.5, 'stroke-dasharray': '16 14', fill: 'none' }, g);
    el('rect', { x: 448, y: lane.y + 2, width: 8, height: lane.h - 2, fill: '#e8edf5', opacity: 0.85 }, g);
    // Fahrtrichtungspfeil in der Gegenspur (nur zur Orientierung)
    el('path', { d: 'M60 ' + (road.y + 30) + ' H40 M48 ' + (road.y + 24) + ' L40 ' + (road.y + 30) + ' L48 ' + (road.y + 36), stroke: '#566075', 'stroke-width': 2.5, 'stroke-linecap': 'round', fill: 'none' }, g);

    // Kontaktschleife in der rechten Spur (im Boden, sichtbar) mit Anschluss zum Pin
    const loopRect = el('rect', { x: lp.x, y: lp.y, width: lp.w, height: lp.h, rx: 6, fill: '#ffcf5a', 'fill-opacity': 0.06, stroke: '#ffcf5a', 'stroke-width': 2.5, 'stroke-dasharray': '7 5' }, g);
    el('path', { d: 'M' + (lp.x + 12) + ' ' + (lp.y + 12) + ' H' + (lp.x + lp.w - 12) + ' V' + (lp.y + lp.h / 2) + ' H' + (lp.x + 12) + ' V' + (lp.y + lp.h - 12) + ' H' + (lp.x + lp.w - 12), stroke: '#ffcf5a', 'stroke-opacity': 0.5, 'stroke-width': 2, fill: 'none' }, g);
    // Anschluss beginnt an der Schleife selbst (nicht am Fahrbahnrand) und endet im Pin-Schild
    el('path', { d: 'M' + (lp.x + lp.w / 2) + ' ' + (lp.y + lp.h) + ' V264', stroke: '#c9ced8', 'stroke-width': 4, 'stroke-linecap': 'round', fill: 'none' }, g);
    pinTag(g, lp.x + lp.w / 2, 262, loop.signal, TR('Schleife'), '#ffcf5a');
    const stateTxt = text(g, 150, 100, TR('Schleife frei'), 14, '#9aa7bd', 700);
    xn(text(g, 150, 82, TR('Auto mit der Maus ziehen (bleibt in seiner Spur)'), 12, '#9aa7bd'));

    // Auto (von oben, fährt nach rechts) – bleibt in der rechten Spur
    const CW = 88, CH = 40;
    const car = el('g', { tabindex: 0, role: 'slider', 'aria-label': TR('Auto verschieben (Pfeiltasten)'), 'aria-valuemin': 0, 'aria-valuemax': 100, class: 'car' }, g);
    el('rect', { x: 0, y: 0, width: CW, height: CH, rx: 11, fill: '#4aa3ff', stroke: '#1d4f86', 'stroke-width': 2 }, car);
    el('rect', { x: 53, y: 5, width: 17, height: CH - 10, rx: 5, fill: '#bfe0ff', opacity: 0.9 }, car);
    el('rect', { x: 18, y: 5, width: 28, height: CH - 10, rx: 6, fill: '#2f7fd1' }, car);
    el('rect', { x: 9, y: 5, width: 7, height: CH - 10, rx: 4, fill: '#bfe0ff', opacity: 0.7 }, car);
    el('rect', { x: 81, y: 5, width: 5, height: 9, rx: 2, fill: '#fff3b0' }, car);
    el('rect', { x: 81, y: CH - 14, width: 5, height: 9, rx: 2, fill: '#fff3b0' }, car);
    [[13, -3], [59, -3], [13, CH - 5], [59, CH - 5]].forEach((w) => { el('rect', { x: w[0], y: w[1], width: 18, height: 8, rx: 3, fill: '#10151f' }, car); });
    const minX = 4, maxX = road.w - CW - 4;
    const minY = lane.y + 4, maxY = road.y + road.h - CH - 4;      // nur die rechte Spur
    const pos = { x: 40, y: (minY + maxY) / 2 };
    function onLoop() {
      const cx = pos.x + CW / 2, cy = pos.y + CH / 2;
      return cx >= lp.x && cx <= lp.x + lp.w && cy >= lp.y && cy <= lp.y + lp.h;
    }
    function place(sendNow) {
      pos.x = Math.max(minX, Math.min(maxX, pos.x));
      pos.y = Math.max(minY, Math.min(maxY, pos.y));
      car.setAttribute('transform', 'translate(' + pos.x + ',' + pos.y + ')');
      car.setAttribute('aria-valuenow', Math.round(((pos.x - minX) / (maxX - minX)) * 100));
      const on = onLoop();
      loopRect.setAttribute('fill-opacity', on ? 0.35 : 0.06);
      loopRect.setAttribute('stroke-width', on ? 4 : 2.5);
      stateTxt.textContent = on ? TR('Schleife besetzt · {0} = HIGH', loop.signal) : TR('Schleife frei · {0} = LOW', loop.signal);
      stateTxt.setAttribute('fill', on ? '#ffcf5a' : '#9aa7bd');
      if (inputLevels[loop.signal] !== on) {
        inputLevels[loop.signal] = on;
        if (sendNow) sendInputs();
      }
    }
    let drag = null;
    function toSvg(ev) {
      const s = g.ownerSVGElement;
      const pt = s.createSVGPoint();
      pt.x = ev.clientX; pt.y = ev.clientY;
      return pt.matrixTransform(g.getScreenCTM().inverse());
    }
    car.addEventListener('pointerdown', function (ev) {
      const p = toSvg(ev);
      drag = { dx: p.x - pos.x, dy: p.y - pos.y };
      car.setPointerCapture(ev.pointerId);
      car.classList.add('drag');
      ev.preventDefault();
    });
    car.addEventListener('pointermove', function (ev) {
      if (!drag) return;
      const p = toSvg(ev);
      pos.x = p.x - drag.dx; pos.y = p.y - drag.dy;
      place(true);
    });
    const endDrag = function () { drag = null; car.classList.remove('drag'); };
    car.addEventListener('pointerup', endDrag);
    car.addEventListener('pointercancel', endDrag);
    car.addEventListener('keydown', function (ev) {
      const step = ev.shiftKey ? 40 : 12;
      if (ev.key === 'ArrowLeft') pos.x -= step;
      else if (ev.key === 'ArrowRight') pos.x += step;
      else if (ev.key === 'ArrowUp') pos.y -= step;
      else if (ev.key === 'ArrowDown') pos.y += step;
      else return;
      ev.preventDefault();
      place(true);
    });
    place(false);
    return { update(out) { ups.forEach((u) => u.update(out)); }, keep: () => pos, restore(p) { pos.x = p.x; pos.y = p.y; place(false); } };
  }

  /** Besucherzähler: Museumseingang, Drucktaster (prellt), Reset-Taster, 7-Segment-Anzeige, Lampen und Mini-Oszilloskop. */
  function drawCounter(g, part, id) {
    const btn = part.button, rst = part.reset, disp = part.display;
    const lampFree = part.lamps[0], lampFull = part.lamps[1];
    const st = vscode.getState() || {};
    const bounce = { on: st.bounceOn !== undefined ? !!st.bounceOn : part.bounceMs > 0, ms: Number(st.bounceMs) || part.bounceMs || 5 };
    function sendBounce() {
      post('bounce', { pins: [btn.signal, rst.signal], ms: bounce.on ? bounce.ms : 0 });
      saveState({ bounceOn: bounce.on, bounceMs: bounce.ms });
    }
    text(g, 450, 18, TR(part.label), 18, '#e8edf5', 600);
    const defs = el('defs', {}, g);
    const defsGrad = function (gid, c0, c1) {
      const gr = el('linearGradient', { id: gid + id, x1: '0', y1: '0', x2: '0', y2: '1' }, defs);
      el('stop', { offset: '0', 'stop-color': c0 }, gr);
      el('stop', { offset: '1', 'stop-color': c1 }, gr);
    };
    defsGrad('wall', '#d9dfeb', '#aab4c8');
    defsGrad('cap', '#ff7a7e', '#c4232a');
    defsGrad('capd', '#c4232a', '#8e1218');
    defsGrad('rcap', '#7fb2ff', '#2f64c4');
    defsGrad('rcapd', '#2f64c4', '#1d3f80');
    const warm = el('radialGradient', { id: 'warm' + id, cx: '50%', cy: '70%', r: '70%' }, defs);
    el('stop', { offset: '0', 'stop-color': '#ffe3a0' }, warm);
    el('stop', { offset: '1', 'stop-color': '#c98a2b' }, warm);

    // ---- Museum (links)
    el('rect', { x: 0, y: 292, width: 330, height: 5, rx: 2, fill: '#3a4358' }, g);
    el('polygon', { points: '28,128 150,64 272,128', fill: 'url(#wall' + id + ')', stroke: '#6c7890', 'stroke-width': 2 }, g);
    el('polygon', { points: '56,124 150,76 244,124', fill: 'none', stroke: '#8a93a6', 'stroke-width': 1.5 }, g);
    el('rect', { x: 28, y: 128, width: 244, height: 20, rx: 3, fill: '#c3cbdb', stroke: '#6c7890', 'stroke-width': 2 }, g);
    text(g, 150, 143, 'M U S E U M', 13, '#2b3242', 800);
    [44, 92, 194, 242].forEach(function (cx) {
      el('rect', { x: cx - 2, y: 148, width: 28, height: 116, fill: '#e6ebf4', stroke: '#8a93a6', 'stroke-width': 1.5 }, g);
      el('rect', { x: cx - 5, y: 148, width: 34, height: 7, rx: 2, fill: '#c3cbdb', stroke: '#8a93a6', 'stroke-width': 1 }, g);
      el('rect', { x: cx - 5, y: 258, width: 34, height: 7, rx: 2, fill: '#c3cbdb', stroke: '#8a93a6', 'stroke-width': 1 }, g);
      el('path', { d: 'M' + (cx + 6) + ' 158 V256 M' + (cx + 14) + ' 158 V256', stroke: '#b9c2d3', 'stroke-width': 1.5, fill: 'none' }, g);
    });
    el('path', { d: 'M126 264 V196 A24 24 0 0 1 174 196 V264 Z', fill: 'url(#warm' + id + ')', stroke: '#6c7890', 'stroke-width': 2 }, g);
    el('path', { d: 'M150 172 V264', stroke: '#8a5a1a', 'stroke-width': 2 }, g);
    el('rect', { x: 14, y: 264, width: 272, height: 10, rx: 2, fill: '#b9c2d3', stroke: '#6c7890', 'stroke-width': 1.5 }, g);
    el('rect', { x: 2, y: 274, width: 296, height: 12, rx: 2, fill: '#aab4c8', stroke: '#6c7890', 'stroke-width': 1.5 }, g);
    // Besucher auf der Treppe
    [[70, '#4aa3ff'], [112, '#ff8a4a'], [188, '#9a6bff'], [226, '#3ddc6a']].forEach(function (v) {
      el('circle', { cx: v[0], cy: 236, r: 7, fill: '#f1d2b3', stroke: '#8a6a4a', 'stroke-width': 1 }, g);
      el('path', { d: 'M' + (v[0] - 9) + ' 266 V248 Q' + v[0] + ' 238 ' + (v[0] + 9) + ' 248 V266 Z', fill: v[1], stroke: '#10151f', 'stroke-width': 1, 'stroke-opacity': 0.5 }, g);
    });

    // ---- Anzeigetafel mit zwei Lampen über dem Taster
    el('rect', { x: 336, y: 38, width: 150, height: 64, rx: 10, fill: '#1b2230', stroke: '#6c7890', 'stroke-width': 2 }, g);
    const lampUps = [];
    [[lampFree, 376, 'frei'], [lampFull, 446, 'voll']].forEach(function (l, i) {
      const lamp = l[0], cx = l[1], cy = 64;
      const halo = el('radialGradient', { id: 'cl' + id + i }, defs);
      el('stop', { offset: '0', 'stop-color': lamp.color, 'stop-opacity': '0.7' }, halo);
      el('stop', { offset: '1', 'stop-color': lamp.color, 'stop-opacity': '0' }, halo);
      const glow = el('circle', { cx: cx, cy: cy, r: 46, fill: 'url(#cl' + id + i + ')', opacity: 0 }, g);
      el('circle', { cx: cx, cy: cy, r: 20, fill: '#10151f', stroke: '#4a566c', 'stroke-width': 2 }, g);
      const dim = el('circle', { cx: cx, cy: cy, r: 16, fill: lamp.color, opacity: 0.16 }, g);
      const lit = el('circle', { cx: cx, cy: cy, r: 16, fill: lamp.color, opacity: 0 }, g);
      const shine = el('circle', { cx: cx - 5, cy: cy - 6, r: 4, fill: '#ffffff', opacity: 0 }, g);
      text(g, cx, 96, l[2] === 'frei' ? TR('Platz frei') : TR('Haus voll'), 11.5, '#9aa7bd', 600);
      lampUps.push(function (out) {
        const on = !!out[lamp.signal];
        glow.setAttribute('opacity', on ? 1 : 0); lit.setAttribute('opacity', on ? 1 : 0);
        shine.setAttribute('opacity', on ? 0.55 : 0); dim.setAttribute('opacity', on ? 0 : 0.16);
      });
    });

    // ---- Zähl-Taster (Drucktaster auf Gehäuse)
    function makeButton(cx, cy, r, cLo, cHi, caption, sig, big) {
      const grp = el('g', { tabindex: 0, role: 'button', 'aria-label': TR('{0} (gedrückt halten, auch Leertaste)', caption), class: 'pbtn' }, g);
      el('rect', { x: cx - r - 14, y: cy - 12, width: 2 * (r + 14), height: r + 34 + (big ? 6 : 0), rx: 12, fill: '#2b3242', stroke: '#6c7890', 'stroke-width': 2 }, grp);
      el('ellipse', { cx: cx, cy: cy + 4, rx: r + 5, ry: r - 2, fill: '#10151f' }, grp);
      el('circle', { cx: cx, cy: cy + 10, r: r + 2, fill: '#10151f' }, grp);
      const cap = el('g', {}, grp);
      const body = el('circle', { cx: cx, cy: cy, r: r, fill: 'url(#' + cHi + id + ')', stroke: '#10151f', 'stroke-width': 2 }, cap);
      el('circle', { cx: cx - r * 0.3, cy: cy - r * 0.35, r: r * 0.28, fill: '#ffffff', opacity: 0.35 }, cap);
      text(grp, cx, cy + r + 22, caption, big ? 13 : 12, '#e8edf5', 700);
      const bottom = cy - 12 + r + 34 + (big ? 6 : 0);
      el('rect', { x: cx - 6, y: bottom, width: 12, height: 292 - bottom, fill: '#8a93a6', stroke: '#5c667a', 'stroke-width': 1.5 }, g);
      return { grp: grp, cap: cap, body: body, cLo: cLo, cHi: cHi };
    }
    const b1 = makeButton(400, 142, 30, 'capd', 'cap', TR('Besucher zählen'), btn.signal, true);
    const b2 = makeButton(540, 142, 20, 'rcapd', 'rcap', TR('Zähler auf 0'), rst.signal, false);
    const pressed = {};
    function applyPress(b, sig, on) {
      if (!!pressed[sig] === on) return;
      pressed[sig] = on;
      b.cap.setAttribute('transform', on ? 'translate(0,7)' : 'translate(0,0)');
      b.body.setAttribute('fill', 'url(#' + (on ? b.cLo : b.cHi) + id + ')');
      if (on) inputLevels[sig] = false; else delete inputLevels[sig];
      sendInputs();
      drawWire();
    }
    [[b1, btn.signal], [b2, rst.signal]].forEach(function (pair) {
      const b = pair[0], sig = pair[1];
      // Seit 0.18.0: Loslassen nur über window-pointerup (bzw. Fenster verlässt den Fokus); blur zählt nur bei der Tastatur.
      let byKey = false;
      const up = function () { window.removeEventListener('pointerup', up); window.removeEventListener('blur', up); applyPress(b, sig, false); };
      b.grp.addEventListener('pointerdown', function (ev) { if (ev.button !== 0) return; ev.preventDefault(); byKey = false; applyPress(b, sig, true); window.addEventListener('pointerup', up); window.addEventListener('blur', up); });
      b.grp.addEventListener('keydown', function (ev) { if ((ev.key === ' ' || ev.key === 'Enter') && !ev.repeat) { ev.preventDefault(); byKey = true; applyPress(b, sig, true); } });
      b.grp.addEventListener('keyup', function (ev) { if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); byKey = false; applyPress(b, sig, false); } });
      b.grp.addEventListener('blur', function () { if (byKey) { byKey = false; applyPress(b, sig, false); } });
    });
    xn(text(g, 400, 112, TR('Maus gedrückt halten oder Leertaste'), 11, '#9aa7bd'));

    // ---- 7-Segment-Anzeige (rechts)
    const dx0 = 618, dy0 = 40;
    text(g, dx0 + 70, 34, TR(disp.label), 13, '#9aa7bd', 600);
    el('rect', { x: dx0, y: dy0, width: 140, height: 212, rx: 14, fill: '#0b0e14', stroke: '#6c7890', 'stroke-width': 2.5 }, g);
    const T2 = 18, L2 = 86, X = dx0 + 24, Y = dy0 + 23;
    const Hh = function (cy) { return (X + 3) + ',' + cy + ' ' + (X + 3 + T2 / 2) + ',' + (cy - T2 / 2) + ' ' + (X + 3 + L2 - T2 / 2) + ',' + (cy - T2 / 2) + ' ' + (X + 3 + L2) + ',' + cy + ' ' + (X + 3 + L2 - T2 / 2) + ',' + (cy + T2 / 2) + ' ' + (X + 3 + T2 / 2) + ',' + (cy + T2 / 2); };
    const half = 83;
    const Vv = function (cx, y0) { const len = half - 6; return cx + ',' + (y0 + 3) + ' ' + (cx + T2 / 2) + ',' + (y0 + 3 + T2 / 2) + ' ' + (cx + T2 / 2) + ',' + (y0 + 3 + len - T2 / 2) + ' ' + cx + ',' + (y0 + 3 + len) + ' ' + (cx - T2 / 2) + ',' + (y0 + 3 + len - T2 / 2) + ' ' + (cx - T2 / 2) + ',' + (y0 + 3 + T2 / 2); };
    const spts = [Hh(Y), Vv(X + L2 + 3, Y), Vv(X + L2 + 3, Y + half), Hh(Y + 2 * half), Vv(X + 3, Y + half), Vv(X + 3, Y), Hh(Y + half)];
    const segUps = [];
    const segOn = [0, 0, 0, 0, 0, 0, 0];
    disp.segments.forEach(function (seg, i) {
      const dim = el('polygon', { points: spts[i], fill: seg.color, opacity: 0.12 }, g);
      const lit = el('polygon', { points: spts[i], fill: seg.color, opacity: 0 }, g);
      segUps.push(function (out) { const on = !!out[seg.signal]; segOn[i] = on ? 1 : 0; lit.setAttribute('opacity', on ? 1 : 0); dim.setAttribute('opacity', on ? 0 : 0.12); });
      const ty = dy0 + 6 + i * 30;
      el('rect', { x: 788, y: ty, width: 104, height: 26, rx: 6, fill: '#10151f', stroke: seg.color, 'stroke-width': 1.4 }, g);
      text(g, 840, ty + 18, seg.signal, 12.5, seg.color, 700);
      el('path', { d: 'M' + (dx0 + 140) + ' ' + (ty + 13) + ' H788', stroke: '#c9ced8', 'stroke-opacity': 0.55, 'stroke-width': 1.5, fill: 'none' }, g);
    });
    const DIGITS = { 63: '0', 6: '1', 91: '2', 79: '3', 102: '4', 109: '5', 125: '6', 7: '7', 127: '8', 111: '9', 64: '–', 0: TR('(aus)') };
    const digitTxt = text(g, dx0 + 70, 274, TR('Anzeige: –'), 13, '#e8edf5', 700);
    xn(text(g, dx0 + 70, 290, TR('gemeinsame Kathode: Segment an bei HIGH'), 10.5, '#9aa7bd'));

    // ---- Verdrahtung (unten links): Taster gegen Masse
    const wire = el('g', {}, g);
    const levelTxt = {};
    function drawWire() {
      wire.textContent = '';
      [[btn, 322, b1, TR('Zählen')], [rst, 400, b2, TR('Reset')]].forEach(function (row) {
        const sg = row[0], y = row[1], isDown = !!pressed[sg.signal];
        pinTag(wire, 62, y, sg.signal, row[3], '#ffcf5a');
        el('path', { d: 'M118 ' + (y + 23) + ' H196', stroke: '#c9ced8', 'stroke-width': 3, 'stroke-linecap': 'round', fill: 'none' }, wire);
        el('circle', { cx: 196, cy: y + 23, r: 4, fill: '#c9ced8' }, wire);
        el('path', { d: 'M196 ' + (y + 23) + (isDown ? ' L262 ' + (y + 23) : ' L258 ' + (y + 3)), stroke: isDown ? '#ffcf5a' : '#e8edf5', 'stroke-width': 4, 'stroke-linecap': 'round', fill: 'none' }, wire);
        el('circle', { cx: 266, cy: y + 23, r: 4, fill: '#c9ced8' }, wire);
        el('path', { d: 'M266 ' + (y + 23) + ' H298', stroke: '#c9ced8', 'stroke-width': 3, 'stroke-linecap': 'round', fill: 'none' }, wire);
        pinTag(wire, 354, y, 'GND', '', '#8fa3c0');
        text(wire, 231, y + 52, isDown ? TR('Taster geschlossen') : TR('Taster offen'), 11.5, isDown ? '#ffcf5a' : '#9aa7bd', 600);
        const lv = text(wire, 80, y + 64, '', 11.5, '#9aa7bd', 700);
        levelTxt[sg.signal] = lv;
      });
      xn(text(wire, 190, 482, TR('Pull-up im Controller: pinMode(…, INPUT_PULLUP)'), 11, '#9aa7bd'));
    }
    drawWire();

    // ---- Mini-Oszilloskop (unten rechts)
    const SX = 444, SY = 306, SW = 446, SH = 198;
    el('rect', { x: SX, y: SY, width: SW, height: SH, rx: 12, fill: '#0b0e14', stroke: '#6c7890', 'stroke-width': 2 }, g);
    text(g, SX + 14, SY + 22, TR('Oszilloskop {0} · letzte Flanke', btn.signal), 13, '#e8edf5', 700).setAttribute('text-anchor', 'start');
    const px0 = SX + 44, px1 = SX + SW - 26, py0 = SY + 118, py1 = SY + 156;
    const scope = el('g', {}, g);
    const info1 = text(g, SX + 14, SY + 76, '', 12, '#ffcf5a', 700); info1.setAttribute('text-anchor', 'start');
    const info2 = xn(text(g, SX + 14, SY + 92, '', 11, '#9aa7bd')); info2.setAttribute('text-anchor', 'start');
    // Bedienung: Prellen an/aus und Dauer
    const ctl = el('g', {}, g);
    function drawCtl() {
      ctl.textContent = '';
      const tg = el('g', { class: 'clk', role: 'switch', tabindex: 0, 'aria-checked': bounce.on ? 'true' : 'false', 'aria-label': TR('Prellen der Taster') }, ctl);
      el('title', {}, tg).textContent = TR('Schaltet das Prellen der Taster im Simulator an oder aus');
      el('rect', { x: SX + SW - 150, y: SY + 8, width: 40, height: 20, rx: 10, fill: bounce.on ? '#3ddc6a' : '#4a566c' }, tg);
      el('circle', { cx: SX + SW - 150 + (bounce.on ? 30 : 10), cy: SY + 18, r: 8, fill: '#ffffff' }, tg);
      text(ctl, SX + SW - 102, SY + 23, bounce.on ? TR('Prellen an') : TR('Prellen aus'), 12, '#e8edf5', 700).setAttribute('text-anchor', 'start');
      const toggle = function () { bounce.on = !bounce.on; sendBounce(); drawCtl(); };
      tg.addEventListener('click', toggle);
      tg.addEventListener('keydown', function (ev) { if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); toggle(); } });
      text(ctl, SX + 14, SY + 52, TR('Prelldauer des Tasters:'), 11.5, bounce.on ? '#e8edf5' : '#9aa7bd', 600).setAttribute('text-anchor', 'start');
      [1, 2, 5, 10, 20].forEach(function (ms, i) {
        const cx = SX + 160 + i * 46;
        const chip = el('g', { class: 'clk', role: 'button', tabindex: 0, 'aria-label': TR('Prelldauer {0} Millisekunden', ms) }, ctl);
        el('title', {}, chip).textContent = TR('So lange ({0} ms) springt der Pegel beim Drücken und Loslassen hin und her, bevor er ruhig ist', ms);
        const sel = bounce.ms === ms;
        el('rect', { x: cx, y: SY + 38, width: 42, height: 18, rx: 9, fill: sel && bounce.on ? '#ffcf5a' : 'none', stroke: bounce.on ? '#ffcf5a' : '#4a566c', 'stroke-width': 1.4, opacity: bounce.on ? 1 : 0.5 }, chip);
        text(chip, cx + 21, SY + 51, ms + ' ms', 11, sel && bounce.on ? '#10151f' : '#e8edf5', 700);
        const pick = function () { bounce.ms = ms; if (!bounce.on) bounce.on = true; sendBounce(); drawCtl(); };
        chip.addEventListener('click', pick);
        chip.addEventListener('keydown', function (ev) { if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); pick(); } });
      });
    }
    drawCtl();
    let scopeKey = '';
    function drawScope() {
      const a = (typeof T !== 'undefined' && T.ev[btn.signal]) || [];
      const clk = (typeof T !== 'undefined' && T.clockHz) || 48000000;
      const key = a.length + ':' + (a.length ? a[a.length - 2] : 0) + ':' + (a.length ? a[a.length - 1] : 0);
      if (key === scopeKey) return;
      scopeKey = key;
      scope.textContent = '';
      // Raster
      el('rect', { x: px0, y: py0 - 14, width: px1 - px0, height: py1 - py0 + 28, fill: 'none', stroke: '#2b3242', 'stroke-width': 1 }, scope);
      el('path', { d: 'M' + px0 + ' ' + py0 + ' H' + px1 + ' M' + px0 + ' ' + py1 + ' H' + px1, stroke: '#566075', 'stroke-width': 1, 'stroke-dasharray': '3 4', fill: 'none' }, scope);
      text(scope, px0 - 6, py0 + 4, 'HIGH', 10, '#9aa7bd').setAttribute('text-anchor', 'end');
      text(scope, px0 - 6, py1 + 4, 'LOW', 10, '#9aa7bd').setAttribute('text-anchor', 'end');
      if (a.length < 4) {
        info1.textContent = TR('Noch keine Flanke aufgezeichnet');
        info2.textContent = TR('Taster drücken – hier erscheint die Pegelfolge am Pin.');
        info1.setAttribute('fill', '#9aa7bd');
        return;
      }
      const lastT = a[a.length - 2] / clk;
      let first = lastT;
      for (let k = a.length / 2 - 1; k >= 0; k--) { const t = a[k * 2] / clk; if (first - t < 0.05) first = t; else break; }
      let n = 0, falls = 0;
      for (let k = 0; k < a.length / 2; k++) { const t = a[k * 2] / clk; if (t >= first - 1e-9) { n++; if (!a[k * 2 + 1]) falls++; } }
      const span = lastT - first;
      const nice = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1];
      let win = 0.1;
      for (let i = 0; i < nice.length; i++) if (nice[i] >= Math.max(span * 1.35, 0.0005) / 0.85) { win = nice[i]; break; }
      const t0 = first - 0.1 * win, t1 = t0 + win;
      const X = function (t) { return px0 + ((t - t0) / win) * (px1 - px0); };
      const lvlAt = function (c) { let l = 1; for (let k = 0; k < a.length / 2; k++) { if (a[k * 2] <= c) l = a[k * 2 + 1]; else break; } return l; };
      let lvl = lvlAt(t0 * clk);
      let d = 'M' + X(t0).toFixed(1) + ' ' + (lvl ? py0 : py1);
      for (let k = 0; k < a.length / 2; k++) {
        const t = a[k * 2] / clk;
        if (t <= t0 || t > t1) continue;
        const x = X(t).toFixed(1), nl = a[k * 2 + 1];
        d += ' L' + x + ' ' + (lvl ? py0 : py1) + ' L' + x + ' ' + (nl ? py0 : py1);
        lvl = nl;
      }
      d += ' L' + X(t1).toFixed(1) + ' ' + (lvl ? py0 : py1);
      // Zeitachse in ms ab erster Flanke
      const tick = win / 5;
      for (let i = -1; i <= 6; i++) {
        const tt = first + i * tick;
        if (tt < t0 - 1e-12 || tt > t1 + 1e-12) continue;
        el('path', { d: 'M' + X(tt).toFixed(1) + ' ' + (py0 - 14) + ' V' + (py1 + 14), stroke: '#2b3242', 'stroke-width': 1 }, scope);
        const ms = i * tick * 1000;
        text(scope, X(tt), py1 + 28, (ms === 0 ? '0' : (ms > 0 ? '+' : '') + ms.toFixed(tick * 1000 >= 1 ? 0 : 1).replace('.', DEC)) + (i === 5 || i === 4 ? ' ms' : ''), 10, '#9aa7bd');
      }
      el('path', { d: d, fill: 'none', stroke: '#2b3242', 'stroke-width': 6, 'stroke-linejoin': 'miter' }, scope);
      el('path', { d: d, fill: 'none', stroke: n > 2 ? '#ff8a4a' : '#ffcf5a', 'stroke-width': 2.4, 'stroke-linejoin': 'miter' }, scope);
      info1.textContent = n === 1 ? TR('Eine saubere Flanke') : TR('{0} Pegelwechsel in {1} ms', n, (span * 1000).toFixed(span < 0.01 ? 2 : 1).replace('.', DEC));
      info1.setAttribute('fill', n > 2 ? '#ff8a4a' : '#ffcf5a');
      info2.textContent = n === 1 ? TR('So sieht ein idealer Taster aus.') : (lvl ? (falls > 0 ? TR('Loslassen: {0} × HIGH→LOW – zählt ein naives Programm mit!', falls) : TR('Prellen beim Loslassen: Hin und Her, dann Ruhe.')) : TR('{0} × HIGH→LOW bei 1 Druck!', falls));
    }

    return {
      update(out) {
        lampUps.forEach(function (u) { u(out); });
        segUps.forEach(function (u) { u(out); });
        let m = 0; for (let i = 0; i < 7; i++) m |= segOn[i] << i;
        digitTxt.textContent = TR('Anzeige: {0}', DIGITS[m] !== undefined ? DIGITS[m] : '?');
        if (typeof T !== 'undefined') {
          [btn, rst].forEach(function (sg) {
            const a = T.ev[sg.signal], lv = levelTxt[sg.signal];
            if (!lv) return;
            const v = a && a.length ? a[a.length - 1] : 1;
            lv.textContent = TR('Pegel am Pin: {0}', v ? 'HIGH (1)' : 'LOW (0)');
            lv.setAttribute('fill', v ? '#9aa7bd' : '#ffcf5a');
          });
        }
        drawScope();
      },
      init() { sendBounce(); },
    };
  }
${CROSSING_JS}
${CONVEYOR_JS}
${SERVO_JS}
${SERVOMOTOR_JS}
${STEPPER_JS}
${KEYPAD_JS}
${RPM_JS}
${BOTTLES_JS}
${DAC_JS}
${CINEMA_JS}
${AWNING_JS}
${WEATHER_JS}
${MQTT_JS}
${RFID_JS}
${SHIFTREG_JS}
${PCF_JS}
${ADC_JS}
${AUFBAU_JS}
  const DRAWERS = { led: drawLed, traffic: drawTraffic, roadlight: drawRoadLight, counter: drawCounter, crossing: drawCrossing, conveyor: drawConveyor, servo: drawServo, servomotor: drawServomotor, stepper: drawStepper, keypad: drawKeypad, rpm: drawRpm, bottles: drawBottles, cinema: drawCinema, awning: drawAwning, weather: drawWeather, rfid: drawRfid, shiftreg: drawShiftReg, pcf8574: drawPcf, tank: drawTank, dusk: drawDusk, aufbau: drawAufbau };
  const SCENE_TYPES = ['crossing', 'conveyor', 'servo', 'servomotor', 'stepper', 'keypad', 'rpm', 'bottles', 'cinema', 'awning', 'weather', 'rfid', 'shiftreg', 'pcf8574', 'tank', 'dusk', 'aufbau'];
${CHIP_JS}
${TIMING_JS}
${TIMER_JS}
${CONSOLE_JS}

  let updaters = [];
  let current = null;
  let lastStateSnap = null;
  // Titel einer Lernsituation bzw. eines Versuchsaufbaus (Namen aus Dateien des Nutzers bleiben, wie sie sind)
  const isAe = (s) => s.id.indexOf('aufbau:') === 0;
  const scTitle = (s) => (isAe(s) ? TR('Versuchsaufbau: {0}', s.title) + (s.mem && (s.dirty || !DATA.web) ? ' ' + (s.dirty ? TR('● nicht gespeichert') : TR('(außerhalb des Projekts)')) : '') : TR(s.title));
  function render(scenario) {
    current = scenario;
    // seit 0.20.0: im Versuchsaufbau steht die Aufgabe nicht mehr über der Fläche, sondern unter „Beschreibung“
    const isAufbau = scenario.parts.some((p) => p.type === 'aufbau');
    $('desc').textContent = isAufbau ? '' : TR(scenario.description || '');
    $('desc').hidden = isAufbau || !scenario.description;
    const stage = $('stage');
    stage.textContent = '';
    updaters = [];
    const hasScene = scenario.parts.some((part) => SCENE_TYPES.indexOf(part.type) >= 0);
    $('stage-box').classList.toggle('wide', hasScene);
    if (!hasScene) { $('scene-ui').textContent = ''; $('scene-ui').hidden = true; post('scene', { id: null }); }
    renderInfo(scenario);
    const aeR = (part) => (AUFBAU[part.key] && AUFBAU[part.key].render) || null;
    const slotOf = (part) => (part.type === 'aufbau' ? (aeR(part) ? aeR(part).width : 1010) : SCENE_TYPES.indexOf(part.type) >= 0 ? 1100 : part.type === 'counter' ? 900 : part.type === 'roadlight' ? 800 : part.type === 'traffic' ? 400 : 260);
    inputLevels = {};
    const total = scenario.parts.reduce((a, part) => a + slotOf(part), 0);
    const aePart = scenario.parts.find((part) => part.type === 'aufbau');
    $('stage-box').classList.toggle('aufbau', !!aePart);
    if (!aePart) { document.querySelectorAll('.foot > .ae-bar').forEach((o) => o.remove()); $('stage-box').classList.remove('ae-edit'); ['ae-lib', 'ae-tb', 'ae-ctx', 'ae-hex', 'ae-bubs', 'ae-ftb'].forEach((id) => { const o = $(id); if (o) o.remove(); }); AE.hex = null; }
    const tallH = aePart ? (aeR(aePart) ? aeR(aePart).height + 20 : 400) : scenario.parts.some((part) => part.type === 'stepper') ? 530 : scenario.parts.some((part) => part.type === 'keypad') ? 490 : scenario.parts.some((part) => part.type === 'rpm') ? 640 : scenario.parts.some((part) => part.type === 'cinema') ? 490 : scenario.parts.some((part) => part.type === 'bottles') ? 540 : scenario.parts.some((part) => part.type === 'awning') ? 560 : scenario.parts.some((part) => part.type === 'weather') ? 560 : scenario.parts.some((part) => part.type === 'rfid') ? 560 : scenario.parts.some((part) => part.type === 'shiftreg') ? 520 : scenario.parts.some((part) => part.type === 'pcf8574') ? 510 : scenario.parts.some((part) => part.type === 'servomotor') ? 625 : scenario.parts.some((part) => part.type === 'servo') ? 380 : scenario.parts.some((part) => part.type === 'tank' || part.type === 'dusk') ? 450 : hasScene ? 440 : scenario.parts.some((part) => part.type === 'counter') ? 520 : scenario.parts.some((part) => part.type === 'roadlight') ? (scenario.parts.some((part) => part.display) ? 450 : 320) : 310;
    const svg = el('svg', { viewBox: '0 0 ' + total + ' ' + tallH, role: 'group', 'aria-label': scTitle(scenario) });   // nicht img: Die Taster darin sollen Vorleseprogramme finden
    let acc = 0;
    scenario.parts.forEach((part, i) => {
      const w = slotOf(part);
      const g = el('g', { transform: 'translate(' + (part.type === 'roadlight' || part.type === 'counter' || SCENE_TYPES.indexOf(part.type) >= 0 ? acc : acc + w / 2 - (part.type === 'traffic' ? 40 : 0)) + ',10)' }, svg);
      acc += w;
      const draw = DRAWERS[part.type];
      if (draw) { const u = draw(g, part, i); updaters.push(u); if (u.init) u.init(); }
    });
    T.forced = scenario.parts.some((part) => part.type === 'counter');
    if (!T.forced) post('bounce', { pins: [], ms: 0 });
    timingSync();
    stage.appendChild(svg); if (uiReady) { infoBlatt(); setTimeout(stageFit, 0); }
    updaters.forEach((u) => u.update(lastOutputs, lastStateSnap));
    chipScenario(scenario);
    sendInputs();
  }

  // ---------- Menü ----------
  let lastOutputs = {};
  function saveState(patch) { vscode.setState(Object.assign({}, vscode.getState() || {}, patch)); }

  // ---------- Startseite: PlatformIO oder Arduino IDE (seit 0.17.8), Auswahl bleibt gemerkt ----------
  const stTool = (t) => $('st-page').classList.toggle('ard', t === 'ard');
  if ((vscode.getState() || {}).tool === 'ard') { $('st-tool-ard').checked = true; stTool('ard'); }
  for (const id of ['st-tool-pio', 'st-tool-ard']) $(id).addEventListener('change', () => { const t = id === 'st-tool-ard' ? 'ard' : 'pio'; stTool(t); saveState({ tool: t }); });
  // Seit 0.24.0: „Los geht’s“ öffnet Machinulas Sprechblase mit den drei Schritten; die Tafeln öffnen die Ampel
  // bzw. den Versuchsaufbau. Versuchsaufbau = zuletzt benutzter, sonst der erste, sonst ein neuer.
  function stBub(on) { $('st-bub').hidden = !on; $('st-go').setAttribute('aria-expanded', on ? 'true' : 'false'); }
  $('st-go').onclick = () => stBub($('st-bub').hidden);
  $('st-page').addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('st-bub').hidden) { e.preventDefault(); stBub(false); $('st-go').focus(); } });
  document.querySelectorAll('#st-page [data-go]').forEach((b) => b.addEventListener('click', () => {
    let id = b.dataset.go;
    if (id === 'aufbau') {
      const all = DATA.scenarios.filter((s) => s.id.indexOf('aufbau:') === 0), last = (vscode.getState() || {}).aufbau;
      if (!all.length) { post('aufbauNew'); return; }
      id = (all.find((s) => s.id === last) || all[0]).id;
    }
    if (id !== curScenario) choose(id);
    showArea('sketch');
  }));

  // ---------- Erklärungen auf Wunsch (seit 0.14.2) ----------
  // Knöpfe mit data-info="k" schalten alle .ibox[data-ibox="k"] und Karten [data-ifold="k"]; offene Schlüssel bleiben im Zustand.
  const infoOpen = Object.assign({}, (vscode.getState() || {}).info || {});
  function infoShow(key, on) {
    if (on) infoOpen[key] = true; else delete infoOpen[key];
    document.querySelectorAll('[data-ibox="' + key + '"]').forEach((e) => { e.hidden = !on; });
    document.querySelectorAll('[data-ifold="' + key + '"]').forEach((e) => { e.classList.toggle('open', on); });
    document.querySelectorAll('[data-info="' + key + '"]').forEach((b) => {
      if (b.classList.contains('ibtn')) b.classList.toggle('on', on);
      if (!b.classList.contains('ix')) b.setAttribute('aria-expanded', on ? 'true' : 'false');
    });
    saveState({ info: Object.assign({}, infoOpen) });
  }
  document.querySelectorAll('[data-info]').forEach((b) => {
    b.addEventListener('click', () => infoShow(b.dataset.info, !infoOpen[b.dataset.info]));
  });
  Object.keys(infoOpen).forEach((k) => infoShow(k, true));
  const sel = $('scenario');
  const groups = {};
  DATA.scenarios.forEach((s) => {
    let og = groups[s.group];
    if (!og) { og = document.createElement('optgroup'); og.label = s.group; groups[s.group] = og; sel.appendChild(og); }
    const o = document.createElement('option');
    o.value = s.id; o.textContent = scTitle(s); og.appendChild(o);
  });
  // Musterlösung (seit 0.12.0): gilt nur für das gewählte Szenario; beim Wechsel aus (die Erweiterung stoppt sie
  // und lädt die eigene Firmware, ohne zu starten). Die Erweiterung meldet solutions/solution/solutionSeq im Zustand.
  // Seit 0.19.0 Menüpunkt mit Häkchen im Programm-Menü (vorher Kästchen in der Kopfleiste)
  let solOn = false;
  let solutions = [];
  let solSeq = -1;
  let curScenario = null;
  function solSync() {
    const ok = solutions.indexOf(curScenario) >= 0;
    $('solution').hidden = !ok;   // nur, wenn es zu dieser Lernsituation eine Musterlösung gibt
    const sol = solOn && ok;
    $('solution').classList.toggle('cur', sol); $('solution').setAttribute('aria-checked', sol ? 'true' : 'false'); $('solution').querySelector('.ck').textContent = sol ? '✓' : '';
    $('prog-own').classList.toggle('cur', !sol); $('prog-own').setAttribute('aria-checked', sol ? 'false' : 'true'); $('prog-own').querySelector('.ck').textContent = sol ? '' : '✓';
    $('prog-name').textContent = progName(sol);
  }
  let hasOwn = false;
  const progName = (sol) => (sol ? TR('Musterlösung') : hasOwn ? TR('Eigenes Programm') : TR('Programm wählen'));
  $('solution').onclick = () => { closeProg(); if (!solOn) { solOn = true; solSync(); post('solution', curScenario); } };
  $('prog-own').onclick = () => { closeProg(); if (solOn) { solOn = false; solSync(); post('solution', null); } };
  function choose(id) {
    const s = DATA.scenarios.find((x) => x.id === id) || DATA.scenarios.find((x) => x.id === DATA.fallback);
    if (solOn && s.id !== curScenario) { solOn = false; post('solution', null); }
    // seit 0.21.0: Versuchsaufbau beim (erneuten) Öffnen immer eingepasst; erneutes Zeichnen desselben bleibt wie es ist
    if (s.id !== curScenario && s.id.indexOf('aufbau:') === 0) AE.key = null;
    curScenario = s.id;
    sel.value = s.id;
    solSync();
    saveState(s.id.indexOf('aufbau:') === 0 ? { scenario: s.id, aufbau: s.id } : { scenario: s.id });
    render(s);
    navScenario(s);
  }
  // Seit 0.18.0: Die Leiste trägt den Namen der offenen Lernsituation; MQTT nur, wenn die Lernsituation es benutzt.
  function navScenario(s) {
    const ae = isAe(s);
    $('con-in').hidden = ae;   // seit 0.36.0: im Versuchsaufbau zeigt die Konsole nur Ausgaben
    $('grp-ls').textContent = ae ? TR('Versuchsaufbau') : TR('Lernsituation');
    const full = ae ? s.title : scTitle(s);
    $('nav-ls-name').textContent = ae ? TR('Versuchsaufbau') : TR('Lernsituation'); $('nav-sketch').title = full;
    // seit 0.19.0: Ort nur einmal – Rückweg trägt den kurzen Namen (wie die Zurück-Taste in iOS), der Bereich ist der Titel
    const short = full.replace(/ *\\([^)]*\\) *$/, '');
    $('crumb-back').textContent = '‹ ' + short;
    $('crumb-back').title = ae ? TR('Zurück zum Versuchsaufbau') : TR('Zurück zur Lernsituation');
    if (!ae) $('hx-warn').hidden = true;   // Warndreieck gibt es nur im Versuchsaufbau
    const mq = (s.parts || []).some((x) => x.type === 'weather');
    $('nav-mqtt').hidden = !mq; $('split-mqtt').hidden = !mq;
    if (!mq && $('nav-mqtt').classList.contains('active')) showArea('sketch');
    setTimeout(() => { markPinTags(); }, 0);
  }
  // Hinweis auf falsch eingestellte I2C-Pins (seit 0.31.0): Dreieck am Panel in der Lernsituation, der Satz dazu steht unter „Pins“
  const pinI2cBad = (p) => p.mode === 'af' && p.outputType === 'push-pull' && /^I2C1_S(CL|DA)/.test(p.afName || '');
  let pinWarnKey = '';
  function pinWarn(s) {
    const bad = s && s.pins ? s.pins.filter(pinI2cBad).map((p) => p.name) : [], key = bad.join();
    if (key === pinWarnKey) return;
    pinWarnKey = key;
    $('stage').querySelectorAll('.pintag').forEach((g) => {
      const name = g.querySelector('text').textContent.trim(), on = bad.indexOf(name) >= 0, old = g.querySelector('.pinwarn');
      g.classList.toggle('bad', on);
      if (old) old.remove();
      g.querySelector('title').textContent = on ? TR('I2C braucht Open-Drain. Eingestellt ist Push-Pull.') : TR('{0} unter „Pins“ ansehen', name);
      if (!on) return;
      const r = g.querySelector('rect'), x = +r.getAttribute('x') + +r.getAttribute('width') - 12, y = +r.getAttribute('y') + 4;
      const w = el('g', { class: 'pinwarn' }, g);
      el('path', { d: 'M' + x + ' ' + (y - 9) + ' l10 17 h-20 Z', fill: '#f5a524', stroke: '#10151f', 'stroke-width': 1.5, 'stroke-linejoin': 'round' }, w);
      el('path', { d: 'M' + x + ' ' + (y - 3) + ' v5 M' + x + ' ' + (y + 4.5) + ' v.6', stroke: '#10151f', 'stroke-width': 2, 'stroke-linecap': 'round' }, w);
    });
  }
  // Pinschilder der Lernsituation (z. B. „PA11 · A4“): Klick öffnet „Pins“ mit diesem Pin
  function markPinTags() {
    T.tags = {}; T.dirty = true;
    if ($('stage-box').classList.contains('aufbau')) return;
    pinWarnKey = '';
    const NS = 'http://www.w3.org/2000/svg';
    $('stage').querySelectorAll('text').forEach((t) => {
      const name = (t.textContent || '').trim();
      if (!/^P[A-F][0-9]{1,2}$/.test(name) || (t.parentNode && t.parentNode.classList && t.parentNode.classList.contains('pintag'))) return;
      // Schild = Rechteck direkt davor, das die Schrift enthält (pinTag/tag der Szenen); Unterzeile gehört dazu
      const r = t.previousElementSibling;
      if (!r || r.tagName !== 'rect') return;
      const rx = +r.getAttribute('x'), ry = +r.getAttribute('y'), rw = +r.getAttribute('width'), rh = +r.getAttribute('height');
      const tx = +t.getAttribute('x'), ty = +t.getAttribute('y');
      if (!(rw > 0 && rw <= 160 && rh <= 60 && tx > rx && tx < rx + rw && ty > ry && ty < ry + rh)) return;
      const g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'pintag');
      r.parentNode.insertBefore(g, r);
      const sub = t.nextElementSibling;
      g.appendChild(r); g.appendChild(t);
      if (sub && sub.tagName === 'text' && +sub.getAttribute('y') < ry + rh && +sub.getAttribute('y') > ry) g.appendChild(sub);
      const tt = document.createElementNS(NS, 'title'); tt.textContent = TR('{0} unter „Pins“ ansehen', name); g.appendChild(tt);
      if (sub && sub.parentNode === g) T.tags[name] = sub.textContent;   // Name für die Zeile in „Signale“
      g.addEventListener('click', (e) => { e.stopPropagation(); showArea('pins'); if (typeof chipSelect === 'function') chipSelect(name); });
    });
    pinWarn(lastStateSnap);
  }
  // Eigener Aufbau (seit 0.17.0): Aufbau-Dateien aus dem Projektordner als eigene Gruppe im Menü
  let aeGroup = null;
  function aufbauList(list, select) {
    AUFBAU = {};
    DATA.scenarios = DATA.scenarios.filter((s) => !isAe(s));
    if (aeGroup) { aeGroup.remove(); aeGroup = null; }
    list.forEach((a) => {
      AUFBAU[a.key] = a;
      DATA.scenarios.push({ id: 'aufbau:' + a.key, title: a.title, mem: a.mem, dirty: a.dirty, description: a.aufgabe || '', parts: [{ type: 'aufbau', key: a.key, label: a.title }], info: a.info });
    });
    aeGroup = document.createElement('optgroup'); aeGroup.label = TR('Versuchsaufbauten');
    DATA.scenarios.filter(isAe).forEach((s) => { const o = document.createElement('option'); o.value = s.id; o.textContent = scTitle(s); aeGroup.appendChild(o); });
    const neu = document.createElement('option'); neu.value = 'aufbau:+'; neu.textContent = TR('＋ Neuen Versuchsaufbau anlegen …'); aeGroup.appendChild(neu);
    sel.appendChild(aeGroup);
    if (select && list.some((a) => a.key === select)) { AE.edit = true; AE.key = null; choose('aufbau:' + select); if (curArea === 'start') showArea('sketch'); return; }
    const want = (vscode.getState() || {}).scenario;
    if (curScenario && curScenario.indexOf('aufbau:') === 0) choose(DATA.scenarios.some((s) => s.id === curScenario) ? curScenario : DATA.fallback);
    else if (want && want.indexOf('aufbau:') === 0 && DATA.scenarios.some((s) => s.id === want)) choose(want);
  }
  sel.onchange = () => {
    if (sel.value === 'aufbau:+') { sel.value = curScenario; post('aufbauNew'); return; }
    choose(sel.value);
    if (curArea === 'start') showArea('sketch');   // seit 0.24.0: Auswahl oben führt von der Startseite zur Lernsituation
  };
  const want0 = (vscode.getState() || {}).scenario;
  choose(want0 && want0.indexOf('aufbau:') === 0 ? DATA.fallback : want0 || DATA.fallback);
  if (want0 && want0.indexOf('aufbau:') === 0) saveState({ scenario: want0 });
  // ---------- Navigation (seit 0.14.0) ----------
  // Links die Bereiche Start | Sketch | Timing | Prozessor, oben die Unterpunkte des Bereichs.
  // Intern bleiben die Abschnitte tab-start, tab-hw (Sketch und Timing) und tab-dbg (Prozessor) mit ihren Unterreitern,
  // damit alle Ansichten wie bisher melden können, ob sie sichtbar sind (tview, pview, sview, mview, tmview).
  const TABS = ['start', 'hw', 'dbg', 'mqtt', 'web'];
  const SUBS = ['chip', 'code', 'pipe', 'mem', 'stack', 'timer'];
  const AREAS = ['start', 'sketch', 'timing', 'pins', 'timer', 'mqtt', 'cpu', 'web'];   // web: Webseite des Controllers, nur über das WLAN-Modul erreichbar (pageview.ts)
  const areaName = (a) => ({ timing: TR('Signale'), pins: 'Pins', timer: 'Timer', mqtt: 'MQTT', cpu: TR('Prozessor'), web: TR('Webseite') }[a]);
  /** geteilt? Die Webseite steht immer neben dem Aufbau, auch wenn die geteilte Ansicht sonst aus ist */
  const splitOn = () => SPLIT.on || curArea === 'web';
  const areaText = () => { const n = areaName(curArea); if (n) $('crumb-here').textContent = $('split-name').textContent = n; };
  const CPU_SUBS = ['code', 'mem', 'stack', 'pipe'];
  let cpuSub = 'code';
  let curTab = 'start';
  let curSub = 'code';
  let curArea = 'start';
  function showTab(name, sub) {
    curTab = name;
    if (sub && SUBS.indexOf(sub) >= 0) curSub = sub;
    TABS.forEach((t) => { $('tab-' + t).hidden = name !== t; });
    SUBS.forEach((t) => {
      $('sub-' + t).hidden = curSub !== t;
      $('sub-' + t + '-btn').classList.toggle('active', curSub === t);
    });
    timingHw(curTab === 'hw');
    const dbg = curTab === 'dbg';
    post('pview', dbg && curSub === 'pipe');
    post('sview', dbg && curSub === 'stack');
    timerShown(dbg && curSub === 'timer');
    post('mview', dbg && curSub === 'mem' ? memBase : null);
    if (!(dbg && curSub === 'pipe')) stopPlay();
    if (dbg && curSub === 'code') { lastReq = 0; refreshListing(true); }
    if (lastSnap) { updatePipeline(lastSnap); updateMemory(lastSnap); updateStack(lastSnap); timerUpdate(lastSnap); }
  }
  function showArea(area, sub) {
    if (AREAS.indexOf(area) < 0) area = 'start';
    curArea = area;
    AREAS.forEach((a) => {
      const b = $('nav-' + a); if (!b) return;
      b.classList.toggle('active', a === area);
      if (a === area) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    // Seit 0.18.0: Pins und Timer sind eigene Bereiche (intern weiter Unterreiter chip/timer von tab-dbg);
    // der Prozessor zeigt Assembler, Codespeicher, Stack und Pipeline.
    if (area === 'sketch') showView('parts');
    else if (area === 'timing') showView('timing');
    if (area === 'cpu' && CPU_SUBS.indexOf(sub) >= 0) cpuSub = sub;
    const dsub = area === 'pins' ? 'chip' : area === 'timer' ? 'timer' : area === 'cpu' ? cpuSub : undefined;
    const dbgTab = $('tab-dbg');
    ['m-pins', 'm-timer', 'm-cpu'].forEach((c) => dbgTab.classList.toggle(c, c === 'm-' + area));
    showTab(dsub ? 'dbg' : area === 'start' ? 'start' : area === 'mqtt' || area === 'web' ? area : 'hw', dsub);
    if (area === 'mqtt' && typeof mqShow === 'function') mqShow(MQ.sub);
    $('main').classList.toggle('on-start', area === 'start');   // seit 0.19.1: „Keine Firmware geladen.“ nicht auf der Startseite (steht in der Plakette)
    const cr = $('crumb');
    cr.hidden = !areaName(area);
    areaText();
    // Geteilte Ansicht: zusätzlich die Lernsituation (sie läuft aus demselben Zustand weiter und bleibt bedienbar),
    // links oder – nach „⇄ Seiten tauschen“ – rechts
    const split = splitOn() && !!areaName(area);
    $('main').classList.toggle('web', area === 'web'); splitVar();
    $('main').classList.toggle('split', split);
    $('main').classList.toggle('swap', split && SPLIT.swap);
    $('swap-btn').hidden = !split;
    $('split-btn').classList.toggle('on', split);
    $('split-head').hidden = !split;
    document.querySelectorAll('#split-menu [data-split]').forEach((b) => {
      const on = split && b.dataset.split === area;
      b.setAttribute('aria-checked', on ? 'true' : 'false'); b.querySelector('.ck').textContent = on ? '✓' : '';
    });
    $('split-bar').hidden = !split;
    if (split) {
      $('tab-hw').hidden = false; $('view-parts').hidden = false;
      $('view-timing').hidden = area !== 'timing';
      timingHw(true);
      $('nav-sketch').classList.add('active');
    }
    if ((area === 'sketch' || split) && AE.ftbPlace && $('ae-ftb')) AE.ftbPlace();   // Leiste am ausgewählten Bauteil wieder an ihren Platz
    saveState({ area: curArea, sub: cpuSub });
    if (uiReady) uiArea();
  }
  const SPLIT = { on: !!(vscode.getState() || {}).split, left: Number((vscode.getState() || {}).splitL) || 46, swap: !!(vscode.getState() || {}).splitSwap };
  // Die Webseite ist schmal wie auf dem Handy und merkt sich ihre Breite getrennt
  SPLIT.webL = Number((vscode.getState() || {}).splitW) || 68;
  function splitVar() { $('main').style.setProperty('--sl', SPLIT.left + '%'); if (curArea === 'web') $('main').style.setProperty('--slx', SPLIT.webL + '%'); else $('main').style.removeProperty('--slx'); }
  splitVar();
  // Beenden behält die linke Hälfte (seit 0.18.2; vorher blieb immer die rechte): normal die Lernsituation, getauscht die andere Ansicht
  function splitSet(on) {
    const keepOther = !on && SPLIT.swap;
    SPLIT.on = on; saveState({ split: on });
    if (on) showArea(curArea === 'sketch' || curArea === 'start' ? 'timer' : curArea);
    else showArea(keepOther ? curArea : 'sketch');
  }
  // seit 0.19.1: ◫ ▾ öffnet ein Menü, welche Ansicht in die zweite Hälfte kommt; ⇄ tauscht die Seiten
  const splitMenu = (open) => { $('split-menu').hidden = !open; $('split-btn').setAttribute('aria-expanded', open ? 'true' : 'false'); };
  $('split-btn').onclick = (e) => { e.stopPropagation(); splitMenu($('split-menu').hidden); if (!$('split-menu').hidden) { const f = $('split-menu').querySelector('[aria-checked="true"]') || $('split-menu').querySelector('.mi:not([hidden])'); if (f) f.focus(); } };
  document.querySelectorAll('#split-menu [data-split]').forEach((b) => { b.onclick = () => { splitMenu(false); SPLIT.on = true; saveState({ split: true }); showArea(b.dataset.split); }; });
  // seit 0.20.0: ✕ in der Leiste der zweiten Hälfte schließt sie; die Lernsituation bleibt (auch wenn sie rechts steht)
  $('split-close').onclick = () => { SPLIT.on = false; saveState({ split: false }); showArea('sketch'); };
  document.addEventListener('pointerdown', (e) => { if (!$('split-menu').hidden && !$('sv').contains(e.target)) splitMenu(false); });
  $('split-menu').addEventListener('keydown', (e) => {
    const items = [].filter.call($('split-menu').querySelectorAll('.mi'), (x) => !x.hidden);
    const i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
  });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('split-menu').hidden) { splitMenu(false); $('split-btn').focus(); } });
  $('swap-btn').onclick = () => {
    SPLIT.swap = !SPLIT.swap; saveState({ splitSwap: SPLIT.swap });
    SPLIT.left = 100 - SPLIT.left; SPLIT.webL = 100 - SPLIT.webL; splitVar(); saveState({ splitL: SPLIT.left, splitW: SPLIT.webL });
    const m = $('main'); m.classList.remove('swapping'); void m.offsetWidth; m.classList.add('swapping'); setTimeout(() => m.classList.remove('swapping'), 300);
    showArea(curArea); window.dispatchEvent(new Event('resize'));
  };
  { // Trennleiste ziehen (30 … 70 %), Doppelklick = halbe-halbe, Pfeiltasten in 2-%-Schritten
    const bar = $('split-bar');
    const setL = (v) => { v = Math.max(30, Math.min(70, Math.round(v))); if (curArea === 'web') { SPLIT.webL = v; saveState({ splitW: v }); } else { SPLIT.left = v; saveState({ splitL: v }); } splitVar(); window.dispatchEvent(new Event('resize')); };
    bar.addEventListener('pointerdown', (e) => {
      e.preventDefault(); const m = $('main').getBoundingClientRect();
      const mv = (ev) => setL((ev.clientX - m.left) / m.width * 100);
      const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
    });
    bar.addEventListener('dblclick', () => setL(50));
    bar.addEventListener('keydown', (e) => { const v = curArea === 'web' ? SPLIT.webL : SPLIT.left; if (e.key === 'ArrowLeft') setL(v - 2); if (e.key === 'ArrowRight') setL(v + 2); });
  }
  document.querySelectorAll('nav.side button[data-area]').forEach((b) => { b.onclick = () => showArea(b.dataset.area); });
  document.querySelectorAll('.tab[data-sub]').forEach((b) => { b.onclick = () => showArea(b.dataset.sub === 'chip' ? 'pins' : b.dataset.sub === 'timer' ? 'timer' : 'cpu', b.dataset.sub); });
  $('crumb-back').onclick = () => showArea('sketch');
  function foldText() { const t = $('shell').classList.contains('mini') ? TR('Leiste ausklappen') : TR('Leiste einklappen'); $('nav-fold').title = t; $('nav-fold').setAttribute('aria-label', t); }
  function navMini(on) {
    $('shell').classList.toggle('mini', on);
    $('nav-fold').querySelector('.ic').textContent = on ? '»' : '«';
    foldText();
    $('nav-fold').setAttribute('aria-expanded', on ? 'false' : 'true');
  }
  // Seit 0.32.0: Ohne eigene Wahl richtet sich die Leiste nach der Breite (VS Code neben dem Code: oft 400 bis 700 px, Handy). « und » legen sie fest.
  let navOwn = null;
  function navFit() { const m = navOwn === null ? innerWidth < 700 : navOwn; if (m !== $('shell').classList.contains('mini')) navMini(m); }
  // Vor den anderen (capture): Zeichnung und Versuchsaufbau richten sich nach der Leiste. Ein verstecktes Fenster meldet kurz fast 0 Pixel, das zählt nicht.
  window.addEventListener('resize', () => { if (innerWidth > 99) navFit(); }, true);
  $('nav-fold').onclick = () => { navOwn = !$('shell').classList.contains('mini'); saveState({ navFold: navOwn }); navFit(); };
  // ---------- Sprache (seit 0.25.0) ----------
  // Der Knopf trägt den Namen der anderen Sprache. Die Erweiterung schaltet um und antwortet mit der Nachricht „lang“.
  function langText() {
    const b = $('nav-lang'), en = LANG === 'en', t = en ? 'Auf Deutsch umschalten' : 'Switch to English';
    $('nav-lang-name').textContent = en ? 'Deutsch' : 'English';
    b.lang = en ? 'de' : 'en'; b.title = t; b.setAttribute('aria-label', t);
  }
  $('nav-lang').onclick = () => post('lang', LANG === 'en' ? 'de' : 'en');
  langText();
  // Ansichten mit Merker (…Sig, key) tragen hier ein, wie sie ihren Merker löschen, damit sie neu zeichnen
  const RELANG = [chipRelang, timingRelang, tmCalc, () => conInfo(CON.info), () => { MQ.last = null; }, () => { $('bplist').dataset.key = ''; },
    () => { const y = $('listing').scrollTop; renderListing(); $('listing').scrollTop = y; }, () => { buildDatapath(); buildSimple(); buildStages(); playText(); }];
  function langMsg(m) {
    if (m.lang === LANG) return;
    const x = window.scrollX, y = window.scrollY;
    langSet(m.lang); langText(); foldText(); areaText();
    for (const o of sel.querySelectorAll('option')) { const s = DATA.scenarios.find((q) => q.id === o.value); if (s) o.textContent = scTitle(s); }
    relang = true;
    try {
      const inputs = inputLevels, keep = updaters.map((u) => (u.keep ? u.keep() : null));
      if (m.aufbau) { AE_LIB = m.aufbau.lib || AE_LIB; aufbauList(m.aufbau.list || [], null); }
      const s = DATA.scenarios.find((q) => q.id === curScenario);
      if (!isAe(s)) { render(s); navScenario(s); }
      updaters.forEach((u, i) => { if (keep[i] && u.restore) u.restore(keep[i]); });
      inputLevels = inputs;
      RELANG.forEach((f) => f());
      T.dirty = true;
      if (lastMsg) onState(lastMsg);
    } finally { relang = false; }
    if (psTyp) post('partInfo', { typ: psTyp });
    window.scrollTo(x, y);
  }
  // Fokus-/Beamermodus (seit 0.19.0): Kopfleiste, Leiste, Konsole und Details weg; kleine Leiste oben rechts mit ▶ ❚❚ und
  // Zustand; zurück mit Esc oder „✕ Fokus beenden“, Taste F schaltet um. Die Leiste wird nach 3 s ohne Mausbewegung blass.
  const FOCUS = { on: false, back: null, dim: 0 };
  function focusSet(on) {
    if (on === FOCUS.on) return;
    FOCUS.on = on;
    if (on) { FOCUS.back = curArea; if (curArea !== 'sketch' && !(splitOn() && areaName(curArea))) showArea('sketch'); }
    document.body.classList.toggle('focus', on);
    $('fbar').hidden = !on;
    if (on) { focusWake(); $('f-exit').focus(); }
    else { if (FOCUS.back && FOCUS.back !== curArea) showArea(FOCUS.back); $('focus-btn').focus(); }
    window.dispatchEvent(new Event('resize'));
  }
  function focusWake() { $('fbar').classList.remove('dim'); clearTimeout(FOCUS.dim); FOCUS.dim = setTimeout(() => $('fbar').classList.add('dim'), 3000); }
  $('focus-btn').onclick = () => focusSet(true);
  $('f-exit').onclick = () => focusSet(false);
  $('f-start').onclick = () => $('start').click();
  $('f-pause').onclick = () => $('pause').click();
  window.addEventListener('pointermove', () => { if (FOCUS.on) focusWake(); });
  window.addEventListener('keydown', (e) => {
    const t = e.target, typing = t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
    if (e.key === 'Escape' && FOCUS.on && $('psheet').hidden && $('more-menu').hidden && $('split-menu').hidden) { e.preventDefault(); focusSet(false); }
    else if ((e.key === 'f' || e.key === 'F') && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) focusSet(!FOCUS.on);
  });

  // ---------- Debug-Ansicht ----------
  let funcs = [], listing = null, follow = true, lastReq = 0, wantAddr = null;
  let rows = new Map(), pcRow = null, bpKey = '', regBase = null, regCur = null, lastSnap = null;
  const hex8 = (n) => '0x' + (n >>> 0).toString(16).padStart(8, '0');
  const byteN = (n) => (n === 1 ? TR('1 Byte') : TR('{0} Byte', n));   // n: Zahl oder fertig formatierter Text
  const REGN = ['r0','r1','r2','r3','r4','r5','r6','r7','r8','r9','r10','r11','r12'];

  function fillFunctions() {
    const fs = $('fsel');
    fs.textContent = '';
    funcs.forEach((f, i) => {
      const o = document.createElement('option');
      o.value = String(f.address);
      o.textContent = f.name;
      fs.appendChild(o);
    });
    if (listing) fs.value = String(listing.address);
  }
  function renderListing() {
    const box = $('listing');
    box.textContent = '';
    rows = new Map(); pcRow = null; bpKey = '';
    if (!listing) {
      const d = document.createElement('div');
      d.style.padding = '10px'; d.style.opacity = '.7';
      d.textContent = lastSnap && lastSnap.state === 'empty' ? TR('Keine Firmware geladen.') : TR('Für diese Adresse gibt es keine Funktionsinformation (ELF ohne Symbole oder PC im RAM).');
      box.appendChild(d);
      $('fmeta').textContent = '';
      return;
    }
    $('fsel').value = String(listing.address);
    $('fmeta').textContent = hex8(listing.address) + ' · ' + byteN(listing.size);
    const frag = document.createDocumentFragment();
    listing.lines.forEach((l) => {
      const r = document.createElement('div');
      r.className = 'ln' + (l.data ? ' data' : '');
      const g = document.createElement('span'); g.className = 'g'; g.title = TR('Haltepunkt setzen/entfernen');
      g.onclick = () => post('bp', l.address);
      const a = document.createElement('span'); a.className = 'a'; a.textContent = hex8(l.address);
      const h = document.createElement('span'); h.className = 'h'; h.textContent = l.hex;
      const t = document.createElement('span'); t.className = 't';
      const sp = l.text.indexOf(' ');
      if (sp < 0) { const b = document.createElement('b'); b.textContent = l.text; t.appendChild(b); }
      else {
        const b = document.createElement('b'); b.textContent = l.text.slice(0, sp); t.appendChild(b);
        t.appendChild(document.createTextNode(l.text.slice(sp)));
      }
      if (l.comment) { const c = document.createElement('span'); c.className = 'c'; c.textContent = '   ; ' + l.comment; t.appendChild(c); }
      r.appendChild(g); r.appendChild(a); r.appendChild(h); r.appendChild(t);
      rows.set(l.address, r);
      frag.appendChild(r);
    });
    box.appendChild(frag);
    markPc(true);
    markBreakpoints();
    crashMark(!!CR.jump); CR.jump = false;
  }
  function markPc(scroll) {
    if (!lastSnap) return;
    const pc = lastSnap.cpu.pc;
    const r = rows.get(pc) || null;
    if (r === pcRow) { if (scroll && r) r.scrollIntoView({ block: 'nearest' }); return; }
    if (pcRow) pcRow.classList.remove('pc');
    pcRow = r;
    if (r) { r.classList.add('pc'); if (scroll) r.scrollIntoView({ block: 'nearest' }); }
  }
  function markBreakpoints() {
    if (!lastSnap) return;
    const key = lastSnap.breakpoints.join(',');
    if (key === bpKey) return;
    bpKey = key;
    const set = new Set(lastSnap.breakpoints);
    rows.forEach((r, addr) => r.classList.toggle('bp', set.has(addr)));
  }
  /** Fragt die Funktion am PC an, wenn „folgen“ aktiv ist und sie nicht schon angezeigt wird. */
  function refreshListing(force) {
    if (!lastSnap || $('tab-dbg').hidden) return;
    const f = lastSnap.cpu.func;
    if (!follow && !force) return;
    if (follow && f && listing && listing.address === f.address) return;
    if (follow && !f && !listing && !force) return;
    const now = Date.now();
    if (!force && now - lastReq < 250) return;
    lastReq = now;
    post('listing', follow ? null : wantAddr);
  }
  $('fsel').onchange = (e) => { follow = false; wantAddr = Number(e.target.value); post('listing', wantAddr); };
  $('topc').onclick = () => { follow = true; wantAddr = null; post('listing', null); };
  $('dbg-on').onchange = (e) => post('debug', e.target.checked);
  // Seit 0.18.0: Einzelschritt und „Aufruf am Stück“ schalten „Haltepunkte beachten“ selbst ein (kein Debug-Kästchen vorher nötig)
  $('step').onclick = () => { follow = true; if (!$('dbg-on').checked) post('debug', true); post('step'); };
  $('stepover').onclick = () => { follow = true; if (!$('dbg-on').checked) post('debug', true); post('stepOver'); };

${CRASH_JS}
  const EXC = { 2: 'NMI', 3: 'HardFault', 11: 'SVCall', 14: 'PendSV', 15: 'SysTick' };
  function updateRegs(s) {
    const c = s.cpu;
    const vals = c.r.concat([c.sp, c.lr, c.pc]);
    const names = REGN.concat(['SP', 'LR', 'PC']);
    const box = $('regs');
    if (box.childElementCount !== names.length) {
      box.textContent = '';
      names.forEach((n) => {
        const d = document.createElement('div'); d.className = 'reg';
        d.appendChild(document.createElement('span')).textContent = n;
        d.appendChild(document.createElement('span'));
        box.appendChild(d);
      });
    }
    const still = s.state !== 'running';
    // regBase = Stand vor der letzten Änderung, regCur = aktueller Stand. Die Markierung bleibt
    // stehen, auch wenn derselbe Stand mehrfach gemeldet wird (z. B. im Leerlauf).
    if (!still || regCur === null) { regBase = null; regCur = vals.slice(); }
    else if (vals.some((v, i) => v !== regCur[i])) { regBase = regCur; regCur = vals.slice(); }
    names.forEach((n, i) => {
      const d = box.children[i];
      d.children[1].textContent = hex8(vals[i]);
      d.classList.toggle('chg', still && regBase !== null && regBase[i] !== vals[i]);
    });
    const fl = $('flags');
    if (fl.childElementCount !== 4) {
      fl.textContent = '';
      ['N', 'Z', 'C', 'V'].forEach((n) => { const e = document.createElement('span'); e.className = 'flag'; e.textContent = n; fl.appendChild(e); });
    }
    [c.n, c.z, c.c, c.v].forEach((v, i) => fl.children[i].classList.toggle('on', v));
    const where = c.func ? c.func.name + (c.func.offset ? ' + ' + c.func.offset : '') : '–';
    const mode = c.ipsr === 0 ? TR('Thread-Modus') : TR('in Ausnahme {0}', EXC[c.ipsr] || (c.ipsr >= 16 ? 'IRQ ' + (c.ipsr - 16) : c.ipsr));
    $('cpuinfo').textContent = '';
    [[TR('Funktion'), where], [TR('Modus'), mode], ['PRIMASK', c.primask ? TR('1 (Interrupts gesperrt)') : '0'], [TR('Schlaf'), c.sleeping ? TR('ja (wartet auf Interrupt)') : TR('nein')]]
      .forEach((p) => { const d = document.createElement('div'); d.textContent = p[0] + ': ' + p[1]; $('cpuinfo').appendChild(d); });
  }
  function updateDebug(s) {
    lastSnap = s;
    $('dbg-on').checked = !!s.debug;
    const can = s.state === 'ready' || s.state === 'paused' || s.state === 'running';
    $('step').disabled = !can;
    $('stepover').disabled = !can;
    $('dbg-hint').textContent = s.debug
      ? TR('Einzelschritt hält die laufende Simulation an. Mit dem Punkt links neben einem Befehl setzt du einen Haltepunkt; Start führt ab hier weiter aus.')
      : TR('Die Simulation läuft ungestört in Echtzeit und über Haltepunkte hinweg. Einzelschritt hält an und schaltet „Haltepunkte beachten“ ein.');
    updateRegs(s);
    markPc(s.state !== 'running');
    markBreakpoints();
    updateBpList(s);
    refreshListing(false);
  }
  function updateBpList(s) {
    const box = $('bplist');
    const key = s.breakpoints.join(',') + '|' + s.pc;
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    box.textContent = '';
    if (!s.breakpoints.length) { box.textContent = TR('Keine Haltepunkte gesetzt.'); return; }
    const h = document.createElement('span'); h.textContent = TR('Haltepunkte (Klick entfernt):'); box.appendChild(h);
    s.breakpoints.slice().sort((a, b) => a - b).forEach((a) => {
      const f = funcs.find((x) => a >= x.address && a < x.address + x.size);
      const c = document.createElement('span');
      c.className = 'bpc' + (a === (s.pc >>> 0) ? ' here' : '');
      c.textContent = hex8(a) + (f ? ' (' + f.name + (a > f.address ? ' + ' + (a - f.address) : '') + ')' : '') + (a === (s.pc >>> 0) ? ' · ' + TR('hier angehalten') : '');
      c.title = TR('Haltepunkt entfernen');
      c.onclick = () => post('bp', a);
      box.appendChild(c);
    });
  }

  // ---------- Blockdiagramm der Pipeline ----------
  const STG = ['IF', 'ID', 'EX', 'MEM', 'WB'];
  const DPCOL = ['#3b6fb6', '#7b57b4', '#2d8451', '#a2681c', '#1d8188'];
  const stgSub = () => [TR('Befehl holen'), TR('Dekodieren'), TR('Ausführen'), TR('Speicher'), TR('Zurückschreiben')];
  const dpName = (i) => STG[i] + ' · ' + stgSub()[i];
  const DP = { t: {}, w: {}, b: {}, rows: [] };
  // Nach dem Umschalten der Sprache neu aufgebaut; den Inhalt setzt updateDatapath() aus dem Pipeline-Stand
  function buildDatapath() {
    const svg = $('dp'); svg.textContent = ''; DP.rows.length = 0;
    const defs = el('defs', {}, svg);
    for (let k = 0; k < 4; k++) {
      const m = el('marker', { id: 'ah' + k, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 10, markerHeight: 10, markerUnits: 'userSpaceOnUse', orient: 'auto' }, defs);
      el('path', { d: 'M0 0 L10 5 L0 10 z', class: 'ahc' + k }, m);
    }
    const gBg = el('g', {}, svg), gW = el('g', {}, svg), gB = el('g', {}, svg), gT = el('g', {}, svg);
    const wire = (name, d, dash) => {
      const p = el('path', { d: d, class: 'w s0' + (dash ? ' dash' : ''), 'marker-end': 'url(#ah0)' }, gW);
      DP.w[name] = p; p.dataset.dash = dash ? '1' : ''; p.dataset.fw = /^f[AB]/.test(name) ? '1' : ''; p.dataset.hide = /^rp/.test(name) ? '1' : '';
    };
    const box = (name, x, y, w, h, cls) => { DP.b[name] = el('rect', { x: x, y: y, width: w, height: h, rx: 4, class: 'bx ' + (cls || '') }, gB); };
    const tx = (name, x, y, str, cls, anchor) => {
      const t = el('text', { x: x, y: y, class: cls || '', 'text-anchor': anchor || 'start' }, gT);
      t.textContent = str; if (name) DP.t[name] = t; return t;
    };

    // Bänder und Beschriftung der Stufen
    for (let i = 0; i < 5; i++) {
      const top = i * 224;
      el('rect', { x: 0, y: top, width: 900, height: 190, class: 'band band' + i, fill: DPCOL[i], 'fill-opacity': 0.09 }, gBg);
      el('rect', { x: 24, y: top + 8, width: 176, height: 24, rx: 4, fill: DPCOL[i] }, gB);
      el('text', { x: 112, y: top + 25, 'text-anchor': 'middle', class: 'chip' }, gT).textContent = dpName(i);
      tx('h' + i, 212, top + 25, '–', 'm hd hd' + i);
    }
    // Pipeline-Register
    const bars = ['IF/ID', 'ID/EX', 'EX/MEM', 'MEM/WB'];
    bars.forEach((n, i) => {
      const y = i * 224 + 196;
      DP.b['bar' + i] = el('rect', { x: 24, y: y, width: 626, height: 22, rx: 3, class: 'bx pr' }, gB);
      tx(null, 32, y + 15, n, 'bold');
      tx('bar' + i, 100, y + 15, '–', 'm small');
    });

    // ---- IF (oben = 0)
    wire('pc_fl', 'M300 71 H420');
    wire('pc_ad', 'M245 94 V118');
    wire('ad_mx', 'M190 130 H106');
    wire('mx_pc', 'M78 108 V71 H190');
    wire('red', 'M34 528 H14 V150 H50');
    wire('fl_b0', 'M545 128 V196');
    box('pc', 190, 48, 110, 46); tx(null, 245, 65, 'PC', 'dim small', 'middle'); tx('pc', 245, 85, '–', 'm', 'middle');
    box('mx', 50, 108, 56, 62); tx(null, 78, 134, 'MUX', 'small', 'middle');
    tx(null, 112, 123, 'PC+n', 'dim tiny'); tx(null, LANG === 'en' ? 16 : 20, 146, TR('Ziel|Sprung'), 'dim tiny'); tx('mxs', 78, 161, '', 'tiny', 'middle');
    box('ad', 190, 118, 110, 34); tx('add', 245, 133, 'PC + 2', 'small', 'middle'); tx('addv', 245, 147, '', 'm tiny', 'middle');
    box('fl', 420, 44, 250, 84); tx(null, 545, 62, TR('Programmspeicher (Flash)'), 'bold small', 'middle');
    tx(null, 432, 86, TR('Adresse'), 'dim small'); tx('fla', 658, 86, '–', 'm', 'end');
    tx(null, 432, 110, TR('Befehl'), 'dim small'); tx('flb', 658, 110, '–', 'm', 'end');
    tx('rdt', 20, 183, '', 'bad tiny');
    // Legende
    tx(null, 696, 54, TR('Legende'), 'bold small');
    [['s1', TR('aktiver Weg im Takt')], ['s2', 'Forwarding'], ['s3', TR('Sprung / verworfen')]].forEach((x, i) => {
      el('path', { d: 'M696 ' + (70 + i * 18) + ' h30', class: 'w ' + x[0] }, gW);
      tx(null, 734, 74 + i * 18, x[1], 'small');
    });
    tx(null, 696, 134, TR('Echter Cortex-M0+: nur 2 Stufen,'), 'dim tiny');
    tx(null, 696, 146, TR('IF = Fetch, ID bis WB zusammen'), 'dim tiny');
    tx(null, 696, 158, '= Decode + Execute.', 'dim tiny');

    // ---- ID (oben = 224)
    wire('b0_dec', 'M175 218 V272');
    wire('dec_b1', 'M175 364 V420');
    wire('imm_b1', 'M395 376 V420');
    wire('rpA', 'M290 294 H676 V266 H686');
    wire('rpB', 'M290 322 H664 V266 H686');
    box('dec', 60, 272, 230, 92); tx(null, 175, 290, TR('Befehlsdekoder'), 'bold small', 'middle');
    tx(null, 72, 312, TR('Operation'), 'dim small'); tx('dop', 282, 312, '–', 'm', 'end');
    tx(null, 72, 332, TR('liest'), 'dim small'); tx('drd', 282, 332, '–', 'm', 'end');
    tx(null, 72, 352, TR('schreibt'), 'dim small'); tx('dwr', 282, 352, '–', 'm', 'end');
    box('imm', 330, 336, 130, 40); tx(null, 395, 352, TR('Konstante'), 'dim small', 'middle'); tx('dimm', 395, 369, '–', 'm', 'middle');
    tx('rpAt', 300, 288, '', 'm small'); tx('rpBt', 300, 316, '', 'm small');
    tx('dstall', 480, 392, '', 'warn bold small');

    // ---- EX (oben = 448)
    wire('b1_mA', 'M256 442 V504');
    wire('b1_mB', 'M326 442 V504');
    wire('b1_br', 'M112 442 V496');
    wire('mA_alu', 'M256 544 V560');
    wire('mB_alu', 'M326 544 V560');
    wire('alu_val', 'M347 572 H420');
    wire('alu_b2', 'M291 612 V644');
    wire('fA1', 'M216 644 V518 H230');
    wire('fA2', 'M206 868 V532 H230');
    wire('fB1', 'M372 644 V518 H352');
    wire('fB2', 'M384 868 V532 H352');
    box('br', 34, 496, 156, 64); tx(null, 112, 514, TR('Sprung-Logik'), 'bold small', 'middle'); tx('brt', 112, 538, TR('kein Sprung'), 'm small', 'middle');
    box('mA', 230, 504, 52, 40); tx(null, 256, 519, 'A', 'bold small', 'middle'); tx('mAs', 256, 535, 'ID/EX', 'tiny', 'middle');
    box('mB', 300, 504, 52, 40); tx(null, 326, 519, 'B', 'bold small', 'middle'); tx('mBs', 326, 535, 'ID/EX', 'tiny', 'middle');
    DP.b.alu = el('polygon', { points: '232,560 270,560 291,574 312,560 350,560 336,612 246,612', class: 'bx' }, gB);
    tx(null, 291, 589, 'ALU', 'dim tiny', 'middle'); tx('aluop', 291, 605, '–', 'm bold small', 'middle');
    box('vals', 420, 496, 230, 128); tx(null, 535, 513, TR('ALU-Werte'), 'bold small', 'middle');
    tx('la', 430, 536, 'A', 'dim small'); tx('va', 642, 536, '–', 'm', 'end');
    tx('lb', 430, 560, 'B', 'dim small'); tx('vb', 642, 560, '–', 'm', 'end');
    tx('lr', 430, 584, TR('Ergebnis'), 'dim small'); tx('vr', 642, 584, '–', 'm', 'end');
    tx(null, 430, 608, TR('Flags NZCV'), 'dim small'); tx('vf', 642, 608, '–', 'm', 'end');

    // ---- MEM (oben = 672)
    wire('b2_ad', 'M109 666 V728');
    wire('b2_sr', 'M430 666 V716');
    wire('ad_sr', 'M184 756 H300');
    wire('sr_b3', 'M560 772 H620 V868');
    wire('byp', 'M640 666 V868', true);
    box('mad', 34, 728, 150, 56); tx('mal', 109, 746, TR('Adresse'), 'dim small', 'middle'); tx('ma', 109, 771, '–', 'm', 'middle');
    box('sr', 300, 716, 260, 118); tx('srt', 430, 734, TR('Datenspeicher'), 'bold small', 'middle');
    tx('srm', 430, 752, TR('kein Zugriff'), 'small', 'middle');
    for (let k = 0; k < 4; k++) tx('srw' + k, 312, 774 + k * 16, '', 'm small');
    tx('bypt', 646, 760, TR('ALU-Ergebnis'), 'dim tiny'); tx(null, 646, 771, TR('ohne Speicher'), 'dim tiny');

    // ---- WB (oben = 896)
    wire('b3_mx', 'M150 890 V956');
    wire('mx_wb', 'M180 981 H210');
    wire('wr', 'M470 996 H792 V604');
    box('wmx', 120, 956, 60, 50); tx(null, 150, 978, 'MUX', 'small', 'middle'); tx('wms', 150, 996, '', 'tiny', 'middle');
    box('wb', 210, 948, 260, 100); tx(null, 340, 966, TR('Zurückschreiben'), 'bold small', 'middle');
    for (let k = 0; k < 4; k++) tx('wbw' + k, 224, 988 + k * 16, '', 'm');
    tx('wbs', 340, 1040, '', 'dim tiny', 'middle');

    // ---- Registerdatei (rechts, über ID bis EX)
    box('rf', 686, 236, 212, 364, ''); tx(null, 792, 254, TR('Registerdatei'), 'bold small', 'middle');
    for (let i = 0; i < 15; i++) {
      const y = 266 + i * 22;
      const rect = el('rect', { x: 690, y: y, width: 204, height: 20, rx: 3, class: 'rfr' }, gB);
      const nm = el('text', { x: 696, y: y + 14, class: 'm small' }, gT);
      const vl = el('text', { x: 728, y: y + 14, class: 'm small' }, gT);
      const pe = el('text', { x: 800, y: y + 14, class: 'm small pend' }, gT);
      const tg = el('text', { x: 891, y: y + 14, class: 'tiny bold', 'text-anchor': 'end' }, gT);
      DP.rows.push({ rect: rect, nm: nm, vl: vl, pe: pe, tg: tg });
    }
    // Erklärung über der Registerdatei (seit 0.14.1): unten läuft die Rückschreib-Leitung von WB herein
    tx(null, 690, 186, TR('Gelb: Wert ist berechnet, aber noch'), 'dim tiny');
    tx(null, 690, 198, TR('nicht in WB zurückgeschrieben (→).'), 'dim tiny');
    tx(null, 690, 214, TR('L = gelesen (ID), S = geschrieben (WB)'), 'dim tiny');
  }
  buildDatapath();

  function dpSetW(name, st) {
    const p = DP.w[name];
    p.setAttribute('class', 'w s' + st + (p.dataset.dash ? ' dash' : '') + (p.dataset.fw ? ' fw' : ''));
    if (p.dataset.hide && st === 0) { p.setAttribute('class', 'w s0 hid'); p.removeAttribute('marker-end'); return; }
    p.setAttribute('marker-end', 'url(#ah' + st + ')');
  }
  const memKind = (a) => (a >= 0x20000000 && a < 0x40000000 ? 'SRAM' : a >= 0x08000000 && a < 0x10000000 ? 'Flash' : a >= 0x40000000 ? TR('Peripherie') : TR('Speicher'));
  /** Zugriff im Datenspeicher, z. B. „LESEN · 4 Byte“ */
  const memAcc = (m) => (m.load ? TR('LESEN') : TR('SCHREIBEN')) + ' · ' + (m.words.length > 1 ? TR('{0} Wörter', m.words.length) : byteN(m.size));
  function dpT(name, str) { DP.t[name].textContent = str; }
  function dpBox(name, on) { DP.b[name].classList.toggle('on', !!on); }
  const regRow = (label) => {
    if (label === 'sp') return 13;
    if (label === 'lr') return 14;
    const m = /^r([0-9]+)$/.exec(label);
    return m ? Number(m[1]) : -1;
  };
  const hexN = (v, bytes) => '0x' + (v >>> 0).toString(16).padStart(bytes * 2, '0');
  const flagTxt = (f) => (f.n ? 1 : 0) + ' ' + (f.z ? 1 : 0) + ' ' + (f.c ? 1 : 0) + ' ' + (f.v ? 1 : 0);

  function updateDatapath(p) {
    Object.keys(DP.w).forEach((k) => dpSetW(k, 0));
    Object.keys(DP.b).forEach((k) => dpBox(k, false));
    const S = p.stages.map((st) => st.slot);
    const live = (sl) => !!sl && sl.state !== 'flushed';
    const rdRows = new Set(), wrRows = new Set();

    // Kopfzeilen: welcher Befehl ist in der Stufe?
    p.stages.forEach((st, i) => {
      const sl = st.slot, t = DP.t['h' + i];
      if (!sl) dpT('h' + i, st.bubble === 'stall' ? TR('Bubble (Wartetakt)') : st.bubble === 'flush' ? TR('Bubble (verworfen)') : TR('leer'));
      else dpT('h' + i, hex8(sl.addr) + '   ' + sl.text + (sl.state === 'flushed' ? '   (' + TR('verworfen') + ')' : sl.state === 'stalled' ? '   (' + TR('wartet') + ')' : ''));
      t.setAttribute('class', 'm hd hd' + i + (sl && sl.state === 'flushed' ? ' bad' : sl && sl.state === 'stalled' ? ' warn' : (!sl ? ' dim' : '')));
    });

    // ---- IF
    {
      const sl = S[0], on = live(sl);
      const red = p.redirect !== null && p.redirect !== undefined;
      dpT('pc', sl ? hex8(sl.addr) : '–');
      dpT('fla', sl ? hex8(sl.addr) : '–');
      dpT('flb', sl && sl.hex ? sl.hex : '–');
      const sz = sl && sl.hex && sl.hex.replace(/[^0-9a-fA-F]/g, '').length >= 8 ? 4 : 2;
      dpT('add', 'PC + ' + sz);
      dpT('addv', sl ? '= ' + hex8(sl.addr + sz) : '');
      dpT('mxs', red ? TR('Ziel|Sprung') : sl && sl.state === 'stalled' ? TR('PC hält') : sl ? 'PC+n' : '');
      dpT('rdt', red ? 'PC ← ' + TR('{0} (Sprung/Ausnahme in EX)', hex8(p.redirect)) : '');
      dpBox('pc', on); dpBox('fl', on); dpBox('ad', on); dpBox('mx', on || red);
      if (on) {
        dpSetW('pc_fl', 1); dpSetW('pc_ad', 1); dpSetW('fl_b0', 1);
        if (sl.state !== 'stalled') { dpSetW('ad_mx', red ? 0 : 1); dpSetW('mx_pc', red ? 0 : 1); }
      }
      if (red) { dpSetW('red', 3); dpSetW('mx_pc', 3); }
    }

    // ---- ID
    {
      const sl = S[1], on = live(sl);
      const dp = sl ? sl.dp : null;
      dpT('dop', dp ? dp.op : '–');
      dpT('drd', dp && dp.reads.length ? dp.reads.map((r) => r.label).join(', ') : '–');
      dpT('dwr', dp && dp.dests.length ? dp.dests.join(', ') : '–');
      dpT('dimm', dp && dp.imm !== undefined ? '#' + dp.imm : '–');
      dpT('rpAt', ''); dpT('rpBt', '');
      dpT('dstall', sl && sl.state === 'stalled' ? TR('⏸ Wartetakt (Hazard): ID hält den Befehl fest') : '');
      dpBox('dec', on); dpBox('imm', on && dp.imm !== undefined);
      if (on) {
        dpSetW('b0_dec', 1); dpSetW('dec_b1', 1);
        if (dp.imm !== undefined) dpSetW('imm_b1', 1);
        [['rpA', 'rpAt', 676, 294], ['rpB', 'rpBt', 664, 322]].forEach((pt, k) => {
          const r = dp.reads[k]; if (!r) return;
          const row = regRow(r.label);
          dpT(pt[1], TR('Lesen {0}:', k + 1) + ' ' + r.label + ' = ' + hex8(r.value));
          if (row >= 0) {
            rdRows.add(row);
            DP.w[pt[0]].setAttribute('d', 'M290 ' + pt[3] + ' H' + pt[2] + ' V' + (276 + row * 22) + ' H686');
            dpSetW(pt[0], 1);
          }
        });
      }
    }

    // ---- EX
    {
      const sl = S[2], on = live(sl) && sl.dp.executed;
      const dp = sl ? sl.dp : null;
      dpT('aluop', on ? dp.op : '–');
      dpT('la', 'A'); dpT('lb', 'B'); dpT('lr', TR('Ergebnis'));
      dpT('va', '–'); dpT('vb', '–'); dpT('vr', '–'); dpT('vf', '–');
      dpT('mAs', 'ID/EX'); dpT('mBs', 'ID/EX');
      dpT('brt', on && sl.kind === 'branch' ? (dp.taken ? TR('genommen → {0}', hex8(dp.target)) : TR('nicht genommen')) : TR('kein Sprung'));
      if (on) {
        dpBox('alu', true); dpBox('vals', true); dpBox('br', sl.kind === 'branch');
        if (dp.opA) { dpT('la', 'A (' + dp.opA.label + ')'); dpT('va', hex8(dp.opA.value)); dpBox('mA', true); dpSetW('mA_alu', 1); }
        if (dp.opB) { dpT('lb', 'B (' + dp.opB.label + ')'); dpT('vb', hex8(dp.opB.value)); dpBox('mB', true); dpSetW('mB_alu', 1); }
        if (dp.result) { dpT('lr', TR('Ergebnis') + ' (' + dp.result.label + ')'); dpT('vr', hex8(dp.result.value)); dpSetW('alu_val', 1); }
        if (dp.flagsOut) dpT('vf', flagTxt(dp.flagsOut) + ' ' + TR('(neu)')); else dpT('vf', TR('unverändert'));
        dpSetW('alu_b2', 1);
        if (dp.opA) dpSetW('b1_mA', dp.fwdA ? 0 : 1);
        if (dp.opB) dpSetW('b1_mB', dp.fwdB ? 0 : 1);
        if (dp.fwdA) { dpT('mAs', dp.fwdA); dpSetW(dp.fwdA === 'EX/MEM' ? 'fA1' : 'fA2', 2); }
        if (dp.fwdB) { dpT('mBs', dp.fwdB); dpSetW(dp.fwdB === 'EX/MEM' ? 'fB1' : 'fB2', 2); }
        if (sl.kind === 'branch') { dpSetW('b1_br', 1); if (dp.taken) dpSetW('red', 3); }
      }
    }

    // ---- MEM
    {
      const sl = S[3], on = live(sl) && sl.dp.executed;
      const m = on ? sl.dp.mem : null;
      for (let k = 0; k < 4; k++) dpT('srw' + k, '');
      dpT('ma', '–'); dpT('mal', TR('Adresse'));
      dpT('srt', TR('Datenspeicher')); dpT('srm', on ? TR('kein Speicherzugriff') : '–');
      if (m) {
        const reg = memKind(m.addr);
        dpT('srt', TR('Datenspeicher') + ' (' + reg + ')');
        dpT('ma', hex8(m.addr)); dpT('mal', m.viaSp ? TR('Adresse (aus SP)') : TR('Adresse'));
        dpT('srm', memAcc(m));
        m.words.slice(0, 4).forEach((w, k) => {
          if (m.words.length > 4 && k === 3) { dpT('srw3', TR('… +{0} weitere', m.words.length - 3)); return; }
          dpT('srw' + k, hex8(m.addr + 4 * k) + '  ' + w.label + ' = ' + hexN(w.value, m.size));
        });
        dpBox('mad', true); dpBox('sr', true);
        dpSetW('b2_ad', 1); dpSetW('ad_sr', 1);
        if (m.load) dpSetW('sr_b3', 1); else dpSetW('b2_sr', 1);
      } else if (on) {
        dpSetW('byp', 1);
      }
    }

    // ---- WB
    {
      const sl = S[4], on = live(sl) && sl.dp.executed;
      for (let k = 0; k < 4; k++) dpT('wbw' + k, '');
      dpT('wbs', ''); dpT('wms', '');
      if (on) {
        const w = sl.dp.writes.map((x) => x.label + ' ← ' + hex8(x.value));
        if (sl.dp.flagsOut) w.push(TR('Flags NZCV') + ' ← ' + flagTxt(sl.dp.flagsOut));
        if (!w.length) dpT('wbw0', TR('schreibt kein Register'));
        w.slice(0, 4).forEach((x, k) => dpT('wbw' + k, x));
        const fromMem = sl.kind === 'load';
        dpT('wbs', w.length ? (fromMem ? TR('Quelle: Lesewert aus dem Speicher') : TR('Quelle: ALU-Ergebnis')) : '');
        dpT('wms', w.length ? (fromMem ? TR('Speicher') : 'ALU') : '');
        dpBox('wb', true); dpBox('wmx', w.length > 0);
        if (w.length) { dpSetW('b3_mx', 1); dpSetW('mx_wb', 1); dpSetW('wr', 1); }
        sl.dp.writes.forEach((x) => { const r = regRow(x.label); if (r >= 0) wrRows.add(r); });
      }
    }

    // ---- Pipeline-Register
    {
      const a = S[1], b = S[2], c = S[3], d = S[4];
      dpT('bar0', live(a) ? TR('Befehl') + ' ' + a.hex + ' (' + a.text + ') · PC ' + hex8(a.addr) : '–');
      dpBox('bar0', live(a));
      const ex = live(b) && b.dp.executed ? b.dp : null;
      dpT('bar1', ex ? 'A = ' + (ex.opA ? hex8(ex.opA.value) : '–') + ' · B = ' + (ex.opB ? hex8(ex.opB.value) : '–') + ' · ' + TR('Ziel: {0}', ex.dests.length ? ex.dests.join(', ') : TR('kein Register')) : '–');
      dpBox('bar1', !!ex);
      const me = live(c) && c.dp.executed ? c.dp : null;
      dpT('bar2', me ? (me.result ? me.result.label + ' = ' + hex8(me.result.value) : TR('kein ALU-Ergebnis')) + (me.mem && !me.mem.load ? ' · ' + TR('Schreibdaten: {0}', me.mem.words.map((x) => x.label).join(', ')) : '') : '–');
      dpBox('bar2', !!me);
      const wb = live(d) && d.dp.executed ? d.dp : null;
      dpT('bar3', wb ? (wb.writes.length ? wb.writes.map((x) => x.label + ' = ' + hex8(x.value)).join(', ') : TR('nichts zu schreiben')) : '–');
      dpBox('bar3', !!wb);
    }

    // ---- Registerdatei
    p.regs.forEach((r, i) => {
      const row = DP.rows[i]; if (!row) return;
      row.nm.textContent = r.name; row.vl.textContent = hex8(r.value);
      row.pe.textContent = r.pending !== undefined ? '→' + hex8(r.pending) : '';
      row.tg.textContent = (rdRows.has(i) ? TR('L|gelesen') : '') + (wrRows.has(i) ? TR('S|geschrieben') : '');
      row.rect.setAttribute('class', 'rfr' + (rdRows.has(i) ? ' rd' : '') + (wrRows.has(i) ? ' wr' : '') + (r.changed ? ' chg' : '') + (r.pending !== undefined ? ' pend' : ''));
      row.nm.setAttribute('class', 'm small' + (r.name === 'SP' ? ' bold' : ''));
    });
  }

  // ---------- Schaltbild „Einfach“ (seit 0.14.0) ----------
  // Fünf Stufen nebeneinander, 7 Blöcke, ohne Multiplexer und Pipeline-Register. Daten wie im ausführlichen Bild.
  const SD = { t: {}, w: {}, b: {} };
  function buildSimple() {
    const svg = $('sdp'); svg.textContent = '';
    const defs = el('defs', {}, svg);
    for (let k = 0; k < 4; k++) {
      const m = el('marker', { id: 'sah' + k, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 11, markerHeight: 11, markerUnits: 'userSpaceOnUse', orient: 'auto' }, defs);
      el('path', { d: 'M0 0 L10 5 L0 10 z', class: 'ahc' + k }, m);
    }
    const gBg = el('g', {}, svg), gW = el('g', {}, svg), gB = el('g', {}, svg), gT = el('g', {}, svg);
    const COLX = [0, 205, 425, 665, 870], COLW = [200, 215, 235, 200, 230];
    for (let i = 0; i < 5; i++) {
      const cx = COLX[i] + COLW[i] / 2;
      el('rect', { x: COLX[i], y: 0, width: COLW[i], height: 480, rx: 6, class: 'band band' + i, fill: DPCOL[i], 'fill-opacity': 0.09 }, gBg);
      el('rect', { x: COLX[i] + 10, y: 10, width: COLW[i] - 20, height: 28, rx: 5, fill: DPCOL[i] }, gB);
      el('text', { x: cx, y: 29, 'text-anchor': 'middle', class: 'chip' }, gT).textContent = dpName(i);
      SD.t['h' + i] = el('text', { x: cx, y: 62, 'text-anchor': 'middle', class: 'ins' }, gT);
      SD.t['hs' + i] = el('text', { x: cx, y: 80, 'text-anchor': 'middle', class: 'small' }, gT);
    }
    const wire = (name, d, opt) => {
      const p = el('path', { d: d, class: 'w s0', 'marker-end': 'url(#sah0)' }, gW);
      SD.w[name] = p; p.dataset.dash = opt && opt.dash ? '1' : ''; p.dataset.hide = opt && opt.hide ? '1' : '';
      p.dataset.nohead = opt && opt.nohead ? '1' : '';
    };
    const box = (name, x, y, w, h) => { SD.b[name] = el('rect', { x: x, y: y, width: w, height: h, rx: 6, class: 'bx' }, gB); };
    const tx = (name, x, y, str, cls) => {
      const t = el('text', { x: x, y: y, class: cls || '', 'text-anchor': 'middle' }, gT);
      t.textContent = str; if (name) SD.t[name] = t; return t;
    };
    // Leitungen. ALU-Eingänge: oben Operand 2 (Register oder Konstante), unten Operand 1 (Register); Forwarding von unten.
    // Die Führung ist kreuzungsfrei: Operand 2 senkrecht bei x = 440, Operand 1 bei x = 455, Konstante mündet bei (440, 240).
    wire('pc_fl', 'M100 174 V228');
    wire('pc_add', 'M170 136 H195 V104 H140 V116');
    wire('fl_dec', 'M180 270 H223');
    wire('dec_rf', 'M312 312 V338');
    wire('imm', 'M400 240 H440 V220 H468');
    wire('rfB', 'M400 372 H440 V220 H468');
    wire('rfA', 'M400 404 H455 V300 H468');
    wire('alu_out', 'M600 260 H645', { nohead: true });
    wire('alu_mem', 'M645 260 H688');
    wire('mem_wb', 'M840 260 H893');
    wire('byp', 'M645 260 V350 H885 V292 H893', { dash: true });
    wire('wb_rf', 'M985 312 V462 H312 V452');
    wire('fw', 'M930 312 V430 H520 V310', { hide: true });
    wire('br', 'M535 202 V92 H60 V116', { dash: true, hide: true });
    // Blöcke
    box('pc', 30, 118, 140, 56); tx(null, 100, 140, 'PC', 'bold small'); tx('pcv', 100, 162, '–', 'm');
    tx('addl', 182, 129, '+2', 'tiny');
    box('fl', 20, 230, 160, 82); tx(null, 100, 252, TR('Programmspeicher'), 'bold small'); tx(null, 100, 270, '(Flash)', 'dim small'); tx('flv', 100, 296, '–', 'm');
    box('dec', 225, 230, 175, 82); tx(null, 312, 252, TR('Befehlsdekoder'), 'bold small'); tx('dop', 312, 274, '–', 'm'); tx('dinf', 312, 298, '', 'dim small');
    tx(null, 416, 211, TR('Konstante'), 'dim tiny');
    SD.jn = el('circle', { cx: 440, cy: 240, r: 3, class: 'jn' }, gW);
    box('rf', 225, 340, 175, 110); tx(null, 312, 360, TR('Registerdatei'), 'bold small'); tx(null, 312, 377, 'r0 … r12, SP, LR, PC', 'dim tiny');
    tx('rf1', 312, 398, '', 'm tiny'); tx('rf2', 312, 415, '', 'm tiny'); tx('rf3', 312, 436, '', 'm tiny');
    SD.b.alu = el('polygon', { points: '470,200 600,232 600,288 470,320 470,276 486,260 470,244', class: 'bx' }, gB);
    tx(null, 530, 234, 'ALU', 'bold small'); tx('aop', 532, 252, '–', 'm tiny'); tx('ar1', 532, 269, '', 'm tiny'); tx('ar2', 532, 285, '', 'm tiny');
    box('mem', 690, 210, 150, 100); tx('mt', 765, 236, TR('Datenspeicher'), 'bold small'); tx('mr', 765, 254, '', 'dim small');
    tx('m1', 765, 278, '–', 'small'); tx('m2', 765, 296, '', 'm tiny');
    box('wb', 895, 210, 180, 100); tx(null, 985, 236, TR('Zurückschreiben'), 'bold small');
    tx('w1', 985, 262, '', 'm tiny'); tx('w2', 985, 280, '', 'm tiny'); tx('w3', 985, 298, '', 'dim small');
    tx('bypl', 800, 344, TR('Ergebnis ohne Speicher'), 'dim tiny');
    tx('fwl', 700, 424, '', 'small');
    tx('brl', 545, 150, '', 'bad small'); tx('brl2', 545, 166, '', 'bad small');
    SD.t.brl.setAttribute('text-anchor', 'start'); SD.t.brl2.setAttribute('text-anchor', 'start');
  }
  buildSimple();
  function sdW(name, st) {
    const p = SD.w[name];
    if (p.dataset.hide && st === 0) { p.setAttribute('class', 'w s0 hid'); p.removeAttribute('marker-end'); return; }
    p.setAttribute('class', 'w s' + st + (p.dataset.dash ? ' dash' : ''));
    if (st > 0) p.parentNode.appendChild(p); // aktive Leitung oben, gemeinsame Abschnitte bleiben farbig
    if (p.dataset.nohead) p.removeAttribute('marker-end'); else p.setAttribute('marker-end', 'url(#sah' + st + ')');
  }
  function sdT(name, str) { SD.t[name].textContent = str; }
  function sdBox(name, on) { SD.b[name].classList.toggle('on', !!on); }
  const cut = (str, n) => (str.length > n ? str.slice(0, n - 1) + '…' : str);
  function updateSimple(p) {
    Object.keys(SD.w).forEach((k) => sdW(k, 0));
    Object.keys(SD.b).forEach((k) => sdBox(k, false));
    SD.jn.setAttribute('class', 'jn');
    ['rf1', 'rf2', 'rf3', 'ar1', 'ar2', 'm2', 'w1', 'w2', 'w3', 'fwl', 'brl', 'brl2', 'dinf', 'mr'].forEach((k) => sdT(k, ''));
    const S = p.stages.map((st) => st.slot);
    const live = (sl) => !!sl && sl.state !== 'flushed';
    p.stages.forEach((st, i) => {
      const sl = st.slot;
      sdT('h' + i, sl ? cut(sl.text, i === 2 ? 26 : 24) : st.bubble ? 'Bubble' : TR('leer'));
      sdT('hs' + i, !sl ? (st.bubble === 'stall' ? TR('Wartetakt') : st.bubble === 'flush' ? TR('verworfen') : '') : sl.state === 'flushed' ? TR('verworfen') : sl.state === 'stalled' ? TR('wartet') : '');
      const cls = sl && sl.state === 'flushed' ? ' bad' : (sl && sl.state === 'stalled') || st.bubble === 'stall' ? ' warn' : !sl ? ' dim' : '';
      SD.t['h' + i].setAttribute('class', 'ins' + cls);
      SD.t['hs' + i].setAttribute('class', 'small' + (cls || ' dim'));
    });
    // IF
    {
      const sl = S[0], on = live(sl);
      sdT('pcv', sl ? hex8(sl.addr) : '–');
      sdT('flv', sl && sl.hex ? sl.hex : '–');
      sdT('addl', sl && sl.hex && sl.hex.replace(/[^0-9a-fA-F]/g, '').length >= 8 ? '+4' : '+2');
      sdBox('pc', on); sdBox('fl', on);
      if (on) { sdW('pc_fl', 1); sdW('fl_dec', 1); if (sl.state !== 'stalled') sdW('pc_add', 1); }
    }
    // ID
    {
      const sl = S[1], on = live(sl), dp = sl ? sl.dp : null;
      sdT('dop', dp ? dp.op : '–');
      if (dp) sdT('dinf', dp.dests.length ? TR('Ziel {0}', dp.dests.join(', ')) + (dp.imm !== undefined ? ' · #' + dp.imm : '') : dp.imm !== undefined ? TR('Konstante') + ' #' + dp.imm : '');
      sdBox('dec', on);
      if (on) {
        sdW('dec_rf', dp.reads.length ? 1 : 0);
        dp.reads.slice(0, 2).forEach((r, k) => sdT('rf' + (k + 1), TR('liest') + ' ' + r.label + ' = ' + hex8(r.value)));
        if (dp.reads.length) sdBox('rf', true);
      }
    }
    // EX
    {
      const sl = S[2], on = live(sl) && sl.dp.executed, dp = sl ? sl.dp : null;
      sdT('aop', on ? dp.op : '–');
      if (on) {
        sdBox('alu', true);
        const isImm = (o) => !!o && /^#/.test(o.label);
        // Operand 1 unten, Operand 2 oben; eine Konstante läuft über den oberen Eingang
        if (dp.opA) sdW(isImm(dp.opA) ? 'imm' : 'rfA', dp.fwdA && !isImm(dp.opA) ? 0 : 1);
        if (dp.opB) sdW(isImm(dp.opB) ? 'imm' : 'rfB', dp.fwdB && !isImm(dp.opB) ? 0 : 1);
        SD.jn.setAttribute('class', 'jn' + ((dp.opA && isImm(dp.opA)) || (dp.opB && isImm(dp.opB)) ? ' on' : ''));
        if (sl.kind === 'branch') {
          sdT('ar1', dp.taken ? TR('Sprung') : TR('kein Sprung'));
          if (dp.taken) sdT('ar2', '→ ' + hex8(dp.target));
        } else if (dp.result) {
          sdT('ar1', dp.result.label + ' =');
          sdT('ar2', hex8(dp.result.value));
        }
        const f = dp.fwdA || dp.fwdB;
        if (f) {
          const fromMem = f === 'EX/MEM';
          SD.w.fw.setAttribute('d', 'M' + (fromMem ? 765 : 930) + ' 312 V430 H520 V310');
          sdW('fw', 2);
          const lbl = dp.fwdA ? dp.opA.label : dp.opB.label;
          sdT('fwl', TR('Forwarding aus {0}: {1} ist schon fertig', fromMem ? 'MEM' : 'WB', lbl));
          SD.t.fwl.setAttribute('class', 'small fwt');
        }
      }
    }
    if (p.redirect !== null && p.redirect !== undefined) {
      sdW('br', 3); sdT('brl', TR('Sprungziel')); sdT('brl2', '→ ' + hex8(p.redirect));
    }
    // MEM
    {
      const sl = S[3], on = live(sl) && sl.dp.executed;
      const m = on ? sl.dp.mem : null;
      sdT('m1', on ? TR('nicht benutzt') : '–'); sdT('mt', TR('Datenspeicher'));
      SD.t.m1.setAttribute('class', 'small' + (on && !m ? ' dim' : ''));
      if (m) {
        const reg = memKind(m.addr);
        sdT('mr', '(' + reg + ')');
        sdT('m1', memAcc(m));
        sdT('m2', hex8(m.addr));
        sdBox('mem', true); sdW('alu_out', 1); sdW('alu_mem', 1);
        if (m.load) sdW('mem_wb', 1);
      } else if (on) {
        sdW('alu_out', 1); sdW('byp', 1);
      }
    }
    // WB
    {
      const sl = S[4], on = live(sl) && sl.dp.executed;
      if (on) {
        const w = sl.dp.writes.map((x) => x.label + ' ← ' + hex8(x.value));
        if (sl.dp.flagsOut) w.push('NZCV ← ' + flagTxt(sl.dp.flagsOut));
        sdT('w1', w[0] || TR('schreibt nichts'));
        if (w[1]) sdT('w2', w.length > 2 ? w[1] + ' …' : w[1]);
        sdT('w3', sl.dp.writes.length ? TR('in die Registerdatei') : '');
        sdBox('wb', true);
        if (sl.dp.writes.length) {
          sdW('wb_rf', 1); sdBox('rf', true);
          const x = sl.dp.writes[0];
          sdT('rf3', 'WB: ' + x.label + ' = ' + hex8(x.value));
        }
      }
    }
  }
  function pDetail(full) {
    $('p-simple').classList.toggle('active', !full);
    $('p-full').classList.toggle('active', full);
    $('p-simple-box').hidden = full; $('p-full-box').hidden = !full;
    saveState({ pfull: full });
    if (lastSnap && lastSnap.pipeline) { if (full) updateDatapath(lastSnap.pipeline); else updateSimple(lastSnap.pipeline); }
  }
  $('p-simple').onclick = () => pDetail(false);
  $('p-full').onclick = () => pDetail(true);
  pDetail(!!(vscode.getState() || {}).pfull);

  // ---------- Pipeline-Ansicht (Lehrbuchmodell) ----------
  const pstageBox = [];
  function buildStages() {
    const box = $('p-stages'), sub = stgSub(); box.textContent = ''; pstageBox.length = 0;
    STG.forEach((n, i) => {
      const d = document.createElement('div'); d.className = 'pstg'; d.dataset.i = String(i);
      const h = document.createElement('h4'); h.textContent = n;
      const sm = document.createElement('small'); sm.textContent = sub[i]; h.appendChild(sm);
      const c = document.createElement('div'); c.className = 'pcard empty';
      d.appendChild(h); d.appendChild(c); box.appendChild(d); pstageBox.push(c);
    });
  }
  buildStages();
  let playTimer = null;
  function playText() { $('p-play').textContent = playTimer ? TR('⏸ Anhalten') : TR('▶ Abspielen'); }
  function stopPlay() {
    if (playTimer) { clearInterval(playTimer); playTimer = null; }
    playText();
  }
  function startPlay() {
    stopPlay();
    const per = Number($('p-speed').value) || 2;
    playTimer = setInterval(() => post('pstep', 1), Math.round(1000 / per));
    playText();
  }
  $('p-clk').onclick = () => post('pstep', 1);
  $('p-ins').onclick = () => post('pinstr');
  $('p-refill').onclick = () => post('prefill');
  $('p-play').onclick = () => { if (playTimer) stopPlay(); else startPlay(); };
  $('p-speed').onchange = () => { if (playTimer) startPlay(); };
  $('p-mode').onchange = (e) => { saveState({ pmode: e.target.value }); post('pmode', e.target.value); };

  function fillCard(card, st) {
    card.textContent = '';
    const sl = st.slot;
    if (!sl) {
      if (st.bubble) {
        card.className = 'pcard bubble ' + st.bubble;
        card.textContent = st.bubble === 'stall' ? TR('Bubble (Wartetakt)') : TR('Bubble (verworfen)');
      } else { card.className = 'pcard empty'; card.textContent = '–'; }
      return;
    }
    card.className = 'pcard ' + (sl.state === 'ok' ? '' : sl.state);
    const a = document.createElement('div'); a.className = 'pa'; a.textContent = hex8(sl.addr);
    const t = document.createElement('div'); t.className = 'pt';
    const sp = sl.text.indexOf(' ');
    const b = document.createElement('b'); b.textContent = sp < 0 ? sl.text : sl.text.slice(0, sp);
    t.appendChild(b); if (sp >= 0) t.appendChild(document.createTextNode(sl.text.slice(sp)));
    card.appendChild(a); card.appendChild(t);
    if (sl.comment) { const c = document.createElement('div'); c.className = 'pc'; c.textContent = sl.comment; card.appendChild(c); }
    const d = document.createElement('div'); d.className = 'pd'; d.textContent = sl.detail; card.appendChild(d);
    sl.fwd.forEach((f) => { const g = document.createElement('span'); g.className = 'fwdtag'; g.textContent = '⇢ ' + f; card.appendChild(g); });
  }
  function cellInfo(code) {
    if (!code) return { cls: '', txt: '' };
    if (code === 'EXf') return { cls: 'c-EX c-fwd', txt: 'EX' };
    if (code[0] === 's') return { cls: 'c-stall', txt: code.slice(1) };
    if (code[0] === 'x') return { cls: 'c-x', txt: code.slice(1) };
    return { cls: 'c-' + code, txt: code };
  }
  function updatePipeline(s) {
    const tabOpen = !$('tab-dbg').hidden && !$('sub-pipe').hidden;
    const can = s.state === 'ready' || s.state === 'paused' || s.state === 'running';
    ['p-clk', 'p-ins', 'p-refill'].forEach((id) => { $(id).disabled = !can; });
    if (!can && playTimer) stopPlay();
    if (!tabOpen) return;
    const p = s.pipeline;
    if (p) $('p-mode').value = p.mode;
    $('p-hint').textContent = s.state === 'running'
      ? TR('Die Simulation läuft in Echtzeit. „Takt“ hält sie an und führt ab dem aktuellen Stand im Lehrbuchmodell weiter.')
      : TR('Jeder Takt schiebt alle Befehle eine Stufe weiter. Der Befehl wird beim Eintritt in EX vom echten Emulator ausgeführt. Die Registerdatei im Diagramm zeigt, was bis WB geschrieben ist; gelb markierte Werte (→) sind schon berechnet, aber noch nicht zurückgeschrieben. Deshalb ist der SP im Assembler dem Modell bis zu 2 Takte voraus.');
    if (!p) return;
    if ($('p-full-box').hidden) updateSimple(p); else updateDatapath(p);
    p.stages.forEach((st, i) => fillCard(pstageBox[i], st));
    const stats = $('p-stats'); stats.textContent = '';
    [[TR('Takt'), String(p.cycle)], [TR('Befehle fertig (WB)'), String(p.retired)],
     [TR('Takte pro Befehl'), p.cpi == null ? '–' : p.cpi.toFixed(2).replace('.', DEC)],
     [TR('Wartetakte (Stall)'), String(p.stallCycles)], [TR('verworfene Befehle'), String(p.flushedInsns)],
     [TR('nächster Fetch'), hex8(p.fetchPc)], [TR('echte M0+-Zyklen'), s.cycles.toLocaleString(LOC)]]
      .forEach((x) => { const e = document.createElement('span'); e.textContent = x[0] + ': '; const b = document.createElement('b'); b.textContent = x[1]; e.appendChild(b); stats.appendChild(e); });
    const ev = $('p-events'); ev.textContent = '';
    const lines = p.events.length ? p.events : [p.cycle === 0 ? TR('Noch kein Takt ausgeführt. „Takt“ startet das Fließband.') : TR('Nichts Besonderes: jeder Befehl rückt eine Stufe weiter.')];
    lines.forEach((l, i) => {
      const li = document.createElement('li'); li.textContent = l;
      li.className = (p.events.length && p.eventCls[i]) || '';
      ev.appendChild(li);
    });
    // Registerdatei
    const rb = $('p-regs');
    if (rb.childElementCount !== p.regs.length) {
      rb.textContent = '';
      p.regs.forEach((r) => { const d = document.createElement('div'); d.className = 'reg'; d.appendChild(document.createElement('span')).textContent = r.name; d.appendChild(document.createElement('span')); rb.appendChild(d); });
    }
    p.regs.forEach((r, i) => { rb.children[i].children[1].textContent = hex8(r.value); rb.children[i].classList.toggle('chg', r.changed); });
    const fb = $('p-flags');
    if (fb.childElementCount !== 4) { fb.textContent = ''; ['N', 'Z', 'C', 'V'].forEach((n) => { const e = document.createElement('span'); e.className = 'flag'; e.textContent = n; fb.appendChild(e); }); }
    [p.flags.n, p.flags.z, p.flags.c, p.flags.v].forEach((v, i) => fb.children[i].classList.toggle('on', v));
    // Mehrtaktdiagramm
    const tb = $('p-diag'); tb.textContent = '';
    const head = document.createElement('tr');
    const h0 = document.createElement('th'); h0.textContent = TR('Takt'); head.appendChild(h0);
    p.columns.forEach((c, i) => { const h = document.createElement('th'); h.textContent = String(c); if (i === p.columns.length - 1) h.className = 'cur'; head.appendChild(h); });
    tb.appendChild(head);
    p.rows.forEach((r) => {
      const tr = document.createElement('tr');
      const l = document.createElement('td'); l.className = 'lbl'; l.textContent = hex8(r.addr) + '  ' + r.text; tr.appendChild(l);
      r.cells.forEach((code) => { const ci = cellInfo(code); const td = document.createElement('td'); td.className = ci.cls; td.textContent = ci.txt; tr.appendChild(td); });
      tb.appendChild(tr);
    });
  }


  // ---------- Speicher-Ansicht ----------
  let memBase = 0x08000000; // Codespeicher öffnet mit dem Flash (seit 0.14.0)
  let memPrev = null; // { base, bytes, vars }
  let memSeen = null; // { key, prev }: Kommt derselbe Stand noch einmal (z. B. nach dem Umschalten der Sprache), bleiben die Markierungen
  const hexRows = [];
  (function buildHex() {
    const box = $('m-hex');
    for (let r = 0; r < 16; r++) {
      const row = document.createElement('div'); row.className = 'hrow';
      const a = document.createElement('span'); a.className = 'ha';
      const b = document.createElement('span'); b.className = 'hb';
      const cells = [];
      for (let i = 0; i < 16; i++) { const c = document.createElement('span'); c.textContent = '--'; b.appendChild(c); cells.push(c); }
      const t = document.createElement('span'); t.className = 'hc';
      row.appendChild(a); row.appendChild(b); row.appendChild(t); box.appendChild(row);
      hexRows.push({ a, cells, t });
    }
  })();
  function gotoMem(addr) {
    memBase = (Math.max(0, Math.min(0xffffff00, addr)) & ~15) >>> 0;
    memPrev = null; memSeen = null;
    post('mview', memBase);
  }
  $('m-sram').onclick = () => { $('m-follow').checked = false; gotoMem(0x20000000); };
  $('m-flash').onclick = () => { $('m-follow').checked = false; gotoMem(0x08000000); };
  $('m-sp').onclick = () => { if (lastSnap) gotoMem(lastSnap.cpu.sp & ~255); };
  $('m-pc').onclick = () => { $('m-follow').checked = false; if (lastSnap) gotoMem(lastSnap.cpu.pc & ~255); };
  $('m-prev').onclick = () => { $('m-follow').checked = false; gotoMem(memBase - 256); };
  $('m-next').onclick = () => { $('m-follow').checked = false; gotoMem(memBase + 256); };
  function goInput() {
    const t = $('m-addr').value.trim().replace(/^0x/i, '');
    if (!/^[0-9a-fA-F]{1,8}$/.test(t)) { $('m-region').textContent = TR('Ungültige Adresse – bitte hexadezimal, z. B. 0x20000000'); return; }
    $('m-follow').checked = false;
    gotoMem(parseInt(t, 16));
  }
  $('m-go').onclick = goInput;
  $('m-addr').onkeydown = (e) => { if (e.key === 'Enter') goInput(); };
  const hx2 = (n) => n.toString(16).padStart(2, '0');
  function updateMemory(s) {
    if ($('tab-dbg').hidden || $('sub-mem').hidden || !s.memory) return;
    const m = s.memory, w = m.window;
    if ($('m-follow').checked) {
      const want = (m.sp & ~255) >>> 0;
      if (want !== memBase) { gotoMem(want); return; }
    }
    if (w.base !== memBase) return; // Antwort für eine ältere Anfrage
    const still = s.state !== 'running';
    const key = still ? JSON.stringify([w.base, w.bytes, m.vars.map(td_text)]) : '';
    if (still && memSeen && memSeen.key === key) memPrev = memSeen.prev; else memSeen = still ? { key: key, prev: memPrev } : null;
    const same = memPrev && memPrev.base === w.base;
    const owner = new Array(w.length).fill(-1);
    // engere (kleinere) Bereiche gewinnen; Variablen vor Funktionen
    const order = w.ranges.map((r, i) => i).sort((a, b) => (w.ranges[b].size - w.ranges[a].size));
    order.forEach((ri) => { const r = w.ranges[ri]; for (let k = Math.max(r.address, w.base); k < Math.min(r.address + r.size, w.base + w.length); k++) owner[k - w.base] = ri; });
    for (let r = 0; r < 16; r++) {
      const row = hexRows[r];
      row.a.textContent = hex8(w.base + r * 16);
      let ascii = '';
      for (let i = 0; i < 16; i++) {
        const k = r * 16 + i, b = w.bytes[k], addr = w.base + k, c = row.cells[i];
        c.textContent = b < 0 ? '--' : hx2(b);
        ascii += b >= 0x20 && b < 0x7f ? String.fromCharCode(b) : '·';
        let cls = b < 0 ? 'na' : '';
        const ri = owner[k];
        if (ri >= 0) { const rg = w.ranges[ri]; cls += ' ' + (rg.kind === 'variable' ? 'v' : 'f') + (ri % 2); c.title = rg.name + ' (' + hex8(rg.address) + ' + ' + (addr - rg.address) + ')'; } else c.title = hex8(addr);
        if (addr >= m.sp && addr < m.sp + 4) cls += ' sp';
        if (addr >= (m.pc & ~1) && addr < (m.pc & ~1) + 2) cls += ' pcb';
        if (still && same && memPrev.bytes[k] !== b) cls += ' chg';
        c.className = cls.trim();
      }
      row.t.textContent = ascii;
    }
    $('m-region').textContent = w.region ? w.region + ' · ' + hex8(w.base) + ' – ' + hex8(w.base + w.length - 1) : TR('nicht abgebildeter Adressbereich (Zugriff würde einen HardFault auslösen)');
    // Variablen
    const vt = $('m-vars');
    vt.textContent = '';
    const head = document.createElement('tr');
    ['Variable', TR('Adresse'), TR('Größe'), TR('Wert')].forEach((h) => { const th = document.createElement('th'); th.textContent = h; head.appendChild(th); });
    vt.appendChild(head);
    const pv = memPrev && memPrev.vars;
    if (!m.vars.length) {
      const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 4; td.style.opacity = '.7';
      td.textContent = TR('Keine Variablen im ELF gefunden.'); tr.appendChild(td); vt.appendChild(tr);
    }
    m.vars.forEach((v) => {
      const tr = document.createElement('tr'); tr.className = 'vrow'; tr.title = TR('Zur Variable springen');
      tr.onclick = () => { $('m-follow').checked = false; gotoMem(v.address); };
      const cells = [v.name, hex8(v.address), v.size + ' B'];
      cells.forEach((t) => { const td = document.createElement('td'); td.textContent = t; tr.appendChild(td); });
      const td = document.createElement('td');
      const txt = td_text(v);
      td.textContent = txt;
      const old = pv ? pv.get(v.address) : undefined;
      if (still && old !== undefined && old !== txt) td.className = 'chg';
      tr.appendChild(td); vt.appendChild(tr);
    });
    const map = new Map(); m.vars.forEach((v) => map.set(v.address, td_text(v)));
    memPrev = { base: w.base, bytes: w.bytes.slice(), vars: still ? map : (memPrev && memPrev.vars) || map };
  }
  function td_text(v) {
    if (v.value !== null) return '0x' + v.value.toString(16).padStart(v.size * 2, '0') + '  (' + v.value + ')';
    return v.bytes.map((b) => (b < 0 ? '--' : hx2(b))).join(' ') + (v.size > v.bytes.length ? ' …' : '');
  }

  // ---------- Stack-Ansicht ----------
  let stkPrev = null, stkSeen = null;   // stkSeen wie memSeen
  function updateStack(s) {
    if ($('tab-dbg').hidden || $('sub-stack').hidden || !s.stack) return;
    const k = s.stack;
    const still = s.state !== 'running';
    const key = still ? JSON.stringify([k.sp, k.words.map((w) => w.value)]) : '';
    if (still && stkSeen && stkSeen.key === key) stkPrev = stkSeen.prev; else stkSeen = still ? { key: key, prev: stkPrev } : null;
    const warn = $('s-warn');
    if (k.state === 'overflow') { warn.hidden = false; warn.textContent = TR('Stack-Überlauf: Der SP liegt unter dem Ende der globalen Variablen ({0}). Der Stack überschreibt Variablen oder den Heap.', hex8(k.dataEnd)); }
    else if (k.state === 'outside') { warn.hidden = false; warn.textContent = TR('Der SP ({0}) zeigt nicht ins RAM (oder ist nicht durch 4 teilbar). Ein Zugriff über den Stack würde einen HardFault auslösen.', hex8(k.sp)); }
    else warn.hidden = true;
    const sum = $('s-sum'); sum.textContent = '';
    const dec = (n) => n.toLocaleString(LOC);
    [['SP', hex8(k.sp)], [TR('Stack-Anfang'), hex8(k.top)], [TR('belegt'), byteN(dec(k.usedBytes))],
     [TR('frei bis Variablen/Heap'), k.freeBytes === null ? '–' : byteN(dec(k.freeBytes))],
     [TR('tiefster beobachteter SP'), k.deepestSp === null ? '–' : hex8(k.deepestSp) + ' (' + byteN(dec(k.top - k.deepestSp)) + ')']]
      .forEach((x) => { const e = document.createElement('span'); e.textContent = x[0] + ': '; const b = document.createElement('b'); b.textContent = x[1]; e.appendChild(b); sum.appendChild(e); });
    // RAM-Balken
    const bar = $('s-bar'); bar.textContent = '';
    const total = k.ramEnd - k.ramBase;
    const dataPart = k.dataEnd === null ? 0 : Math.max(0, Math.min(k.dataEnd, k.ramEnd) - k.ramBase);
    const spC = Math.max(k.ramBase, Math.min(k.sp, k.ramEnd));
    const stackPart = Math.max(0, k.top - spC);
    const freePart = Math.max(0, total - dataPart - stackPart - Math.max(0, k.ramEnd - k.top));
    [['rb-data', dataPart, TR('globale Variablen / Heap') + ': ' + byteN(dec(dataPart))], ['rb-free', freePart, TR('frei') + ': ' + byteN(dec(freePart))], ['rb-stack', stackPart, 'Stack: ' + byteN(dec(stackPart))]]
      .forEach((x) => { const d = document.createElement('div'); d.className = x[0]; d.style.width = (100 * x[1] / total) + '%'; d.title = x[2]; bar.appendChild(d); });
    // Wörter, hohe Adressen oben
    const tb = $('s-tab'); tb.textContent = '';
    const hr = document.createElement('tr');
    [TR('Adresse'), 'SP +', TR('Wert'), TR('Deutung')].forEach((h) => { const th = document.createElement('th'); th.textContent = h; hr.appendChild(th); });
    tb.appendChild(hr);
    if (k.truncated) {
      const tr = document.createElement('tr'); tr.className = 'cut'; const td = document.createElement('td'); td.colSpan = 4;
      td.textContent = TR('… weiter oben liegen ältere Einträge (bis {0}) …', hex8(k.top)); tr.appendChild(td); tb.appendChild(tr);
    }
    if (!k.words.length) {
      const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 4; td.style.opacity = '.7';
      td.textContent = k.state === 'empty' ? TR('Der Stack ist leer (SP = Stack-Anfang).') : TR('Keine lesbaren Stack-Einträge.'); tr.appendChild(td); tb.appendChild(tr);
    }
    const prev = stkPrev && stkPrev.sp === k.sp ? stkPrev.map : null;
    const cur = new Map();
    for (let i = k.words.length - 1; i >= 0; i--) {
      const w = k.words[i];
      const tr = document.createElement('tr'); tr.className = 'k-' + w.kind + (w.offset === 0 ? ' spr' : '');
      const a = document.createElement('td'); a.textContent = hex8(w.address);
      const o = document.createElement('td'); o.className = 'o'; o.textContent = String(w.offset);
      const v = document.createElement('td'); v.textContent = hex8(w.value);
      if (still && prev && prev.get(w.address) !== w.value) v.className = 'chg';
      cur.set(w.address, w.value);
      const l = document.createElement('td'); l.className = 'l'; l.textContent = (w.offset === 0 ? '◀ SP   ' : '') + w.label;
      tr.appendChild(a); tr.appendChild(o); tr.appendChild(v); tr.appendChild(l); tb.appendChild(tr);
    }
    stkPrev = { sp: k.sp, map: still ? cur : (stkPrev ? stkPrev.map : cur) };
    const ol = $('s-calls'); ol.textContent = '';
    k.calls.forEach((c) => {
      const li = document.createElement('li');
      const b = document.createElement('b'); b.textContent = c.where; li.appendChild(b);
      const sm = document.createElement('small'); sm.textContent = c.text; li.appendChild(sm);
      ol.appendChild(li);
    });
  }

  // ---------- Steuerung & Status ----------
  $('start').onclick = () => post(simRun ? 'pause' : 'start');   // eine Taste: ▶ startet, ❚❚ hält an
  $('pause').onclick = () => post('pause');
  $('reset').onclick = () => post('reset');
  // Beschreibung als Blatt (seit 0.18.2): ✕ oder Esc schließt, „↗ In eigenem Fenster“ öffnet das VS-Code-Fenster wie bis 0.18.1
  let psTyp = null;
${SCROLL_KEEP_JS}  function psOpen(m) {
    const sh = $('psheet'), body = $('ps-body'), was = !sh.hidden, top = () => body.getBoundingClientRect().top;
    const at = was && psTyp === m.typ ? scrollAt(top(), body.firstElementChild) : null;   // gleiche Beschreibung in der anderen Sprache: Stelle behalten
    psTyp = m.typ; $('ps-title').textContent = m.title; body.innerHTML = '<div>' + m.html + '</div>'; sh.hidden = false;
    body.scrollTop = 0; if (at) body.scrollTop = scrollBack(top(), body.firstElementChild, at);
    const o = $('ps-open'), c = $('ps-copy'), d = $('ps-done');
    if (o) o.onclick = () => post('partCode', { typ: psTyp, cmd: 'openCode' });
    if (c) c.onclick = () => { post('partCode', { typ: psTyp, cmd: 'copyCode' }); d.textContent = TR('kopiert'); setTimeout(() => { d.textContent = ''; }, 1500); };
    if (!was) $('ps-close').focus();
  }
  function psClose() { $('psheet').hidden = true; psTyp = null; }
  $('ps-close').onclick = psClose;
  $('ps-win').onclick = () => { const t = psTyp; psClose(); if (t) post('partInfo', { typ: t, window: true }); };
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('psheet').hidden) psClose(); });
  const closeProg = () => { $('more-menu').hidden = true; $('more-btn').setAttribute('aria-expanded', 'false'); };
  $('load').onclick = () => { closeProg(); post('load'); };
  $('auto').onclick = () => { closeProg(); post('autoFind'); };
  $('more-btn').onclick = (e) => { e.stopPropagation(); const m = $('more-menu'); m.hidden = !m.hidden; $('more-btn').setAttribute('aria-expanded', m.hidden ? 'false' : 'true'); };
  document.addEventListener('pointerdown', (e) => { const m = $('more-menu'); if (!m.hidden && !$('hx-more').contains(e.target)) { m.hidden = true; $('more-btn').setAttribute('aria-expanded', 'false'); } });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('more-menu').hidden) { $('more-menu').hidden = true; $('more-btn').setAttribute('aria-expanded', 'false'); $('more-btn').focus(); } });
  $('speed').onchange = (e) => { post('speed', e.target.value); const tsl = $('tm-slow'); if ([].some.call(tsl.options, (o) => o.value === e.target.value)) tsl.value = e.target.value; };
  const stateWord = (st) => ({ empty: TR('Kein Programm'), ready: TR('Bereit'), running: TR('Läuft'), paused: TR('Angehalten'), halted: TR('Angehalten'), error: TR('Fehler') }[st] || st);
  let lastMsg = null, simRun = false;
  window.addEventListener('message', (ev) => {
    const m = ev.data;
    // Eingebettete Seiten (Webseite des Controllers) haben hier nichts zu melden; sie sprechen nur über ihren MessagePort. Abgeschottete Seiten
    // haben die Herkunft „null“. Mit window.parent zu vergleichen geht nicht: VS Code überschreibt es in seinen Fenstern.
    if (ev.origin === 'null' && ev.source !== window) return;
    if (m.type === 'web') { pgAntwort(m); return; }
    if (m.type === 'functions') { funcs = m.functions; fillFunctions(); return; }
    if (m.type === 'listing') { listing = m.listing; renderListing(); return; }
    if (m.type === 'partInfo') { psOpen(m); return; }
    if (m.type === 'aufbau') { AE_LIB = m.lib || AE_LIB; aufbauList(m.list || [], m.select || null); return; }
    if (m.type === 'lang') { langMsg(m); return; }
    if (m.type === 'state') onState(m);
  });
  function onState(m) {
    lastMsg = m;
    const s = m.snapshot;
    lastOutputs = s.outputs || {};
    lastStateSnap = s;
    timingUpdate(s);
    updaters.forEach((u) => u.update(lastOutputs, s));
    chipUpdate(s);
    pinWarn(s);
    consoleUpdate(s);
    mqttUpdate(s);
    pageUpdate(s);
    { const f = m.file || ''; const el = $('file'), sol = m.solution && DATA.scenarios.find((x) => x.id === m.solution); el.textContent = sol ? scTitle(sol) : f || TR('Keine Firmware geladen.');
      const src = sol ? ['sol', TR('Musterlösung')] : !f ? null : f.toLowerCase().endsWith('.ino.elf') ? ['ard', 'Arduino IDE'] : f.includes('.pio') ? ['pio', 'PlatformIO'] : ['own', TR('Eigene Datei')];
      if (src) { const b = document.createElement('span'); b.className = 'fwsrc ' + src[0]; b.textContent = src[1]; el.prepend(b); } }
    if (Array.isArray(m.solutions)) { solutions = m.solutions; solSync(); }
    if (typeof m.solutionSeq === 'number' && m.solutionSeq !== solSeq) { solSeq = m.solutionSeq; solOn = !!m.solution && m.solution === curScenario; solSync(); }
    const crash = s.crash || null, word = crash ? (crash.kind === 'hang' ? TR('Hängt') : TR('Abgestürzt')) : s.lowPower && s.state === 'running' ? TR('Schläft') : stateWord(s.state);
    $('s-time').textContent = s.simSeconds.toFixed(3).replace('.', DEC) + ' s';
    $('s-cycles').textContent = s.cycles.toLocaleString(LOC);
    $('s-pc').textContent = '0x' + (s.pc >>> 0).toString(16).padStart(8, '0');
    $('s-factor').textContent = s.realtimeFactor == null ? '–' : TR('{0}× Echtzeit', s.realtimeFactor.toFixed(2).replace('.', DEC));
    const msg = $('msg'); msg.textContent = s.state === 'error' ? s.message : ''; msg.className = s.state === 'error' ? 'error' : '';
    { // Zustand als Plakette: Zeichen + Wort + Zeit, nie nur Farbe (seit 0.18.0)
      const pill = $('st-pill');
      pill.className = 'pill s-' + (crash ? 'crash' : s.state);
      pill.title = crash ? TR('Was ist passiert?') : s.lowPower ? TR('Betriebsart {0}', s.lowPower.charAt(0).toUpperCase() + s.lowPower.slice(1)) : s.message || '';
      pill.querySelector('.pd').textContent = crash ? '⚠' : s.lowPower && s.state === 'running' ? '☾' : { running: '●', paused: '❚❚', halted: '❚❚', ready: '○', empty: '○', error: '⚠' }[s.state] || '○';
      $('st-word').textContent = word;
      // Nach einem Absturz bleibt seine Zeit stehen (seit 0.28.0)
      $('st-time').textContent = s.state === 'empty' ? '' : '· ' + (crash ? crash.seconds : s.simSeconds).toFixed(2).replace('.', DEC) + ' s';
      crashUpdate(crash);
      $('f-state').classList.toggle('crashed', !!crash);
    }
    const running = s.state === 'running';
    simRun = running;
    ['start', 'f-start'].forEach((id) => { const b = $(id), t = running ? TR('Pause – Simulation anhalten') : TR('Start – Simulation starten'); if (b.title !== t || !b.dataset.on) { b.dataset.on = '1'; b.textContent = running ? '❚❚' : '▶'; b.title = t; b.setAttribute('aria-label', running ? TR('Pause') : TR('Start')); } });
    $('hx').classList.toggle('leer', s.state === 'empty');
    $('start').disabled = !(s.state === 'ready' || s.state === 'paused' || running);
    $('pause').disabled = !running;
    $('f-start').disabled = $('start').disabled; $('f-pause').disabled = $('pause').disabled;
    $('reset').disabled = s.state === 'empty';
    { // Programm-Taste (seit 0.18.2): „Eigenes Programm“, Datei und Herkunft im Tooltip und im Menü; seit 0.19.0 mit Menüpunkt Musterlösung
      const own = m.ownFile || '';
      const org = !own ? '' : own.toLowerCase().endsWith('.ino.elf') ? 'Arduino IDE' : own.indexOf('.pio') >= 0 ? 'PlatformIO' : TR('selbst gewählt');
      const base = own.split(/[\\/]/).pop();
      hasOwn = !!own;
      $('prog-name').textContent = progName(solOn);
      $('more-file').textContent = own ? base + ' · ' + org + (m.ownAuto ? ' ' + TR('(automatisch gefunden)') : '') : DATA.web ? TR('noch keins geladen') : TR('noch keins gefunden – in PlatformIO bauen oder laden');
      $('more-btn').title = solOn ? TR('Musterlösung dieser Lernsituation (Programm wechseln im Menü)') : own ? TR('Eigenes Programm: {0} ({1})', own, org) : TR('Kein eigenes Programm geladen');
    }
    if (m.fresh && s.state === 'ready') { $('st-word').textContent = TR('Neu geladen'); $('st-time').textContent = TR('· ▶ Start drücken'); $('st-pill').title = TR('Neues Programm geladen – ▶ Start drücken'); }
    $('f-state').textContent = $('st-word').textContent + ' ' + $('st-time').textContent;
    if (m.speedValue && [].some.call($('speed').options, (o) => o.value === m.speedValue)) { $('speed').value = m.speedValue; const tsl = $('tm-slow'); if ([].some.call(tsl.options, (o) => o.value === m.speedValue)) tsl.value = m.speedValue; }
    updateDebug(s);
    updatePipeline(s);
    updateMemory(s);
    updateStack(s);
    timerUpdate(s);
  }
  { // Beim Öffnen immer die Startseite (Entscheidung Nutzer 29.11.2026). Gemerkt bleiben Unterpunkt im Prozessor,
    // und die eingeklappte Leiste (seit 0.15.0 liegt Pinout im Prozessor). Alte Stände (bis 0.13.x) kannten tab/sub bzw. pipe/mem/stack als Reiter.
    const st = vscode.getState() || {};
    let sub = st.sub;
    if (SUBS.indexOf(st.tab) >= 0) sub = st.tab;
    curSub = SUBS.indexOf(sub) >= 0 ? sub : 'code';
    if (CPU_SUBS.indexOf(curSub) >= 0) cpuSub = curSub; else curSub = 'code';
    navOwn = typeof st.navFold === 'boolean' ? st.navFold : st.navMini && innerWidth >= 700 ? true : null;   // navMini: bis 0.31.1, auch ohne Klick gespeichert
    navMini(false); navFit();
    showArea('start');
  }
  { const pm = (vscode.getState() || {}).pmode; if (pm) { $('p-mode').value = pm; post('pmode', pm); } }
${PAGE_JS}${UI_JS}  post('ready');
  sendInputs();
</script>
<div class="credit">Alexander Kramer${ver ? ' · v' + ver : ''}</div>
</body>
</html>`;
}
