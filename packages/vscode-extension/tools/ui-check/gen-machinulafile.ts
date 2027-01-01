// Seiten für die UI-Prüfung der Karte im Tab einer .machinula-Datei (seit 0.18.1). Aufruf: node tools/ui-check/gen-machinulafile.ts [Ordner]
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { summarizeMachinula, machinulaFileHtml } from '../../src/machinulafile.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
const text = readFileSync(join(import.meta.dirname, '..', '..', '..', '..', 'sketches', 'vorlage-blinkly', 'aufbau.machinula'), 'utf8');
// acquireVsCodeApi nachbilden: Nachrichten in window.sent sammeln
const shim = '<script nonce="n0">window.sent = []; window.acquireVsCodeApi = function () { return { postMessage: function (m) { window.sent.push(m); } }; };</script>';
const vars = '<style nonce="n0">:root{--vscode-font-family:sans-serif;--vscode-foreground:#333;--vscode-button-background:#007acc;--vscode-button-foreground:#fff;--vscode-button-secondaryBackground:#e5e5e5;--vscode-button-secondaryForeground:#333}</style>';
const page = (h: string) => h.replace('<head>', '<head>' + vars).replace('</head>', shim + '</head>');
writeFileSync(join(OUT, 'machinulafile_ok.html'), page(machinulaFileHtml('n0', 'file:', summarizeMachinula(text, 'aufbau.machinula'), 'projekt')));
writeFileSync(join(OUT, 'machinulafile_bad.html'), page(machinulaFileHtml('n0', 'file:', summarizeMachinula('{ kaputt', 'aufbau.machinula'), 'abbruch')));
console.log('ok');
