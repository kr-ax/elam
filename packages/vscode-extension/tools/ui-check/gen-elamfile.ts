// Seiten für die UI-Prüfung der Karte im Tab einer .elam-Datei (seit 0.18.1). Aufruf: node tools/ui-check/gen-elamfile.ts [Ordner]
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { summarizeElam, elamFileHtml } from '../../src/elamfile.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
const text = readFileSync(join(import.meta.dirname, '..', '..', '..', '..', 'sketches', 'vorlage-blinkly', 'aufbau.elam'), 'utf8');
// acquireVsCodeApi nachbilden: Nachrichten in window.sent sammeln
const shim = '<script nonce="n0">window.sent = []; window.acquireVsCodeApi = function () { return { postMessage: function (m) { window.sent.push(m); } }; };</script>';
const vars = '<style nonce="n0">:root{--vscode-font-family:sans-serif;--vscode-foreground:#333;--vscode-button-background:#007acc;--vscode-button-foreground:#fff;--vscode-button-secondaryBackground:#e5e5e5;--vscode-button-secondaryForeground:#333}</style>';
const page = (h: string) => h.replace('<head>', '<head>' + vars).replace('</head>', shim + '</head>');
writeFileSync(join(OUT, 'elamfile_ok.html'), page(elamFileHtml('n0', 'file:', summarizeElam(text, 'aufbau.elam'), 'projekt')));
writeFileSync(join(OUT, 'elamfile_bad.html'), page(elamFileHtml('n0', 'file:', summarizeElam('{ kaputt', 'aufbau.elam'), 'abbruch')));
console.log('ok');
