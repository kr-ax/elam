// Baut die Web-Version: node build.mjs
//   dist/            statische Seite für einen Webserver (index.html, host.js, worker.js, loesungen/)
//   dist/elam-html-<Version>.zip   die Einzeldatei mit Lizenzen zum Weitergeben (download/)
//   dist/elam.html   dasselbe in einer einzigen Datei, läuft auch per Doppelklick ohne Webserver
import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { getWebviewHtml } from '../vscode-extension/src/webview.ts';
import { SCENARIOS } from '../vscode-extension/src/scenarios.ts';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const out = here('./dist/');
const ELF = here('../vscode-extension/loesungen/');
const version = JSON.parse(readFileSync(here('./package.json'), 'utf8')).version;
const scenarios = SCENARIOS.map((s) => s.id);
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
const paket = `elam-html-${version}`, tmp = out + paket + '/';
mkdirSync(tmp);
cpSync(out + 'elam.html', `${tmp}elam-${version}.html`);
cpSync(here('../../LICENSE'), tmp + 'LICENSE.txt');
cpSync(here('../vscode-extension/lizenzen'), tmp + 'lizenzen', { recursive: true });
cpSync(here('../vscode-extension/THIRD-PARTY-NOTICES.md'), tmp + 'THIRD-PARTY-NOTICES.md');
execFileSync('zip', ['-q', '-9', '-r', `${paket}.zip`, paket], { cwd: out });
rmSync(tmp, { recursive: true });
console.log(`Web-Version ${version}: ${scenarios.length} Lernsituation(en) → ${out}`);
