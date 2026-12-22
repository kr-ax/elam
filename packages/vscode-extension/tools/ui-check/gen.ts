// Erzeugt Testseiten (dunkel/hell) und Beispielzustände für ui-check.py.
// Aufruf: node tools/ui-check/gen.ts [Ausgabeordner]
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getWebviewHtml } from '../../src/webview.ts';
import { getLang } from '../../src/i18n.ts';
import { Simulator, pinOutputs } from '../../src/simulator.ts';
import { createStm32c031Bus, attachStm32c031Gpio, packagePinStates, GPIO_PORTS, GPIO_REG, STM32C031_GPIO } from '../../../core/src/index.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
const VER = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version;
let html = getWebviewHtml('abc', 'vscode-resource:', VER, getLang());
const stub = `<script nonce="abc">window.__st={};window.acquireVsCodeApi=()=>({postMessage:(m)=>{(window.__posted=window.__posted||[]).push(m)},getState:()=>window.__st,setState:(s)=>{window.__st=s}});</script>`;
html = html.replace('<body>', '<body>' + stub);
// Seit 0.13.3 öffnet die Seite mit der Startseite; die Prüfskripte erwarten den Hardwareaufbau.
// start.py prüft die Startseite über page_start_*.html.
const htmlStart = html;
html = html.replace('</body>', '<script nonce="abc">document.getElementById("nav-sketch").click();</script></body>');
// Seit 0.18.0: body-Klasse wie in VS Code (vscode-dark/vscode-light) und Widget-Farben
const DARK = ":root{--vscode-editorWidget-background:#252526;--vscode-descriptionForeground:#9d9d9d;--vscode-textLink-foreground:#3794ff;--vscode-font-family:'Segoe UI',system-ui,sans-serif;--vscode-foreground:#cccccc;--vscode-editor-background:#1e1e1e;--vscode-button-background:#0e639c;--vscode-button-foreground:#fff;--vscode-button-hoverBackground:#1177bb;--vscode-dropdown-background:#3c3c3c;--vscode-dropdown-foreground:#f0f0f0;--vscode-dropdown-border:#3c3c3c;--vscode-panel-border:#404040;}body{background:#1e1e1e}";
const LIGHT = ":root{--vscode-editorWidget-background:#f3f3f3;--vscode-descriptionForeground:#616161;--vscode-textLink-foreground:#006ab1;--vscode-font-family:'Segoe UI',system-ui,sans-serif;--vscode-foreground:#333;--vscode-editor-background:#fff;--vscode-button-background:#007acc;--vscode-button-foreground:#fff;--vscode-button-hoverBackground:#0062a3;--vscode-dropdown-background:#fff;--vscode-dropdown-foreground:#333;--vscode-dropdown-border:#ccc;--vscode-panel-border:#ddd;}body{background:#fff}";
const th = (h: string, t: string): string => h.replace('<body>', '<body class="vscode-' + t + '">');
writeFileSync(join(OUT, 'page_dark.html'), th(html, 'dark').replace('</head>', '<style nonce="abc">' + DARK + '</style></head>'));
writeFileSync(join(OUT, 'page_light.html'), th(html, 'light').replace('</head>', '<style nonce="abc">' + LIGHT + '</style></head>'));
writeFileSync(join(OUT, 'page_start_dark.html'), th(htmlStart, 'dark').replace('</head>', '<style nonce="abc">' + DARK + '</style></head>'));
writeFileSync(join(OUT, 'page_start_light.html'), th(htmlStart, 'light').replace('</head>', '<style nonce="abc">' + LIGHT + '</style></head>'));

const sim = new Simulator();
const empty = sim.snapshot();
sim.load(new Uint8Array(readFileSync(new URL('../../../core/test/fixtures/nucleo-c031c6-blink.elf', import.meta.url))));
sim.setSpeed(Infinity); sim.start(); sim.tick(Date.now(), 200);
const blink = JSON.parse(JSON.stringify(sim.snapshot()));

// synthetische Konfiguration auf einem eigenen Bus
const bus = createStm32c031Bus(); const gpio = attachStm32c031Gpio(bus);
bus.write32(STM32C031_GPIO.RCC_BASE + STM32C031_GPIO.RCC_IOPENR, 0b101111);
const b = (n: string) => GPIO_PORTS.find((p) => p.name === n)!.base;
const mode = (port: string, pin: number, m: number) => bus.write32(b(port) + GPIO_REG.MODER, (bus.read32(b(port) + GPIO_REG.MODER) & ~(3 << pin * 2)) | (m << pin * 2));
mode('A', 5, 1); bus.write32(b('A') + GPIO_REG.BSRR, 1 << 5);
mode('B', 3, 1); mode('B', 4, 1); bus.write32(b('B') + GPIO_REG.BSRR, 1 << 4);
mode('A', 1, 0); mode('A', 0, 0); gpio.setExternalLevel('A', 0, true);
mode('A', 2, 2); bus.write32(b('A') + GPIO_REG.AFRL, 1 << 8);
mode('A', 3, 2); bus.write32(b('A') + GPIO_REG.AFRL, (1 << 8) | (1 << 12));
mode('C', 13, 0); mode('D', 1, 1); bus.write32(b('D') + GPIO_REG.OTYPER, 1 << 1); bus.write32(b('D') + GPIO_REG.BSRR, 1 << 1);
mode('B', 6, 2); bus.write32(b('B') + GPIO_REG.AFRL, 6 << 24);
mode('A', 8, 2); bus.write32(b('A') + GPIO_REG.AFRH, 15);
const pins = packagePinStates(gpio);
const busy = { ...blink, pins, outputs: pinOutputs(pins) };
writeFileSync(join(OUT, 'snaps.json'), JSON.stringify({ empty, blink, busy }));
console.log('ok', blink.pins.filter((p: any) => p.mode !== 'analog').map((p: any) => p.name + ':' + p.mode + ':' + p.outHigh));
