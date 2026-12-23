// Baut die Web-Version: node build.mjs [--alle]
//   dist/            statische Seite für einen Webserver (index.html, host.js, worker.js, loesungen/)
//   dist/elam.html   dasselbe in einer einzigen Datei, läuft auch per Doppelklick ohne Webserver
// --alle: alle Lernsituationen statt nur der freigegebenen (für Prüfungen), Ausgabe nach dist-alle/
import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { getWebviewHtml } from '../vscode-extension/src/webview.ts';
import { SCENARIOS } from '../vscode-extension/src/scenarios.ts';

/** Lernsituationen der Web-Version, die erste ist die Vorgabe */
const PROTOTYP = ['ampel'];

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const alle = process.argv.includes('--alle');
const out = here(alle ? './dist-alle/' : './dist/');
const ELF = here('../vscode-extension/loesungen/');
const version = JSON.parse(readFileSync(here('../vscode-extension/package.json'), 'utf8')).version;
const scenarios = alle ? SCENARIOS.map((s) => s.id) : PROTOTYP;
const files = readdirSync(ELF);
const solutions = scenarios.filter((id) => files.includes(id + '.elf'));

rmSync(out, { recursive: true, force: true });
mkdirSync(out + 'loesungen', { recursive: true });
await build({ entryPoints: { host: here('./src/host.ts'), worker: here('./src/worker.ts') }, bundle: true, outdir: out, platform: 'browser', format: 'iife', target: 'es2022', minify: true, legalComments: 'none', logLevel: 'info' });
for (const id of solutions) cpSync(`${ELF}${id}.elf`, `${out}loesungen/${id}.elf`);

const css = `<style nonce="elam">\n${['theme.css', 'touch.css'].map((f) => readFileSync(here('./src/' + f), 'utf8')).join('')}</style>\n`;
const script = (js) => `<script nonce="elam">${js}</script>\n`;
// '<' maskieren, damit eingebettete Daten das <script>-Element nie beenden
const json = (o) => JSON.stringify(o).replace(/</g, '\\u003c');
const page = (start) => getWebviewHtml('elam', "'self'", version, 'de', { scenarios, head: css, start });

writeFileSync(out + 'index.html', page(script(`window.ELAM = ${json({ solutions })};`) + '<script nonce="elam" src="host.js"></script>\n'));
const host = readFileSync(out + 'host.js', 'utf8');
if (/<\/script|<!--/i.test(host)) throw new Error('host.js lässt sich nicht in die Seite einbetten');
writeFileSync(out + 'elam.html', page(
  script(`window.ELAM = ${json({ solutions, worker: readFileSync(out + 'worker.js', 'utf8'), elf: Object.fromEntries(solutions.map((id) => [id, readFileSync(`${ELF}${id}.elf`).toString('base64')])) })};`) + script(host)));
console.log(`Web-Version ${version}: ${scenarios.length} Lernsituation(en) → ${out}`);
