/** Passen die Dateien in download/ zum Quelltext? (seit 0.31.1)
 *  Die VSIX von 0.31.0 war fertig, bevor die letzten zwei Korrekturen im Quelltext standen. Deshalb baut dieses Skript Erweiterung und HTML-Datei
 *  neu und vergleicht sie mit den Downloads der aktuellen Version. Vor dem letzten Commit einer Version:
 *    node --no-warnings tools/downloads.ts        (im Ordner packages/vscode-extension, braucht unzip)
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const pfad = (p: string): string => fileURLToPath(new URL(p, import.meta.url));
const ERW = pfad('../'), WEB = pfad('../../web/'), LADEN = pfad('../../../download/');
const version = (JSON.parse(readFileSync(ERW + 'package.json', 'utf8')) as { version: string }).version;
const paket = `machinula-html-${version}`;
const inhalt = (zip: string, name: string): Buffer | undefined => {
  try { return execFileSync('unzip', ['-p', LADEN + zip, name], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return undefined; }
};

for (const ordner of [ERW, WEB]) execFileSync('node', [ordner === ERW ? 'esbuild.mjs' : 'build.mjs'], { cwd: ordner, stdio: 'ignore' });
const vergleich: [zip: string, darin: string, hier: string][] = [
  ...['dist/extension.js', 'dist/worker.js', 'package.json', ...(readdirSync(ERW + 'loesungen', { recursive: true }) as string[]).filter((f) => /\.\w+$/.test(f)).map((f) => 'loesungen/' + f)]
    .map((f): [string, string, string] => [`machinula-${version}.vsix`, 'extension/' + f, ERW + f]),
  [`${paket}.zip`, `${paket}/machinula-${version}.html`, WEB + 'dist/machinula.html'],
];
let fehler = 0;
for (const [zip, darin, hier] of vergleich) {
  const da = inhalt(zip, darin);
  if (da?.equals(readFileSync(hier))) continue;
  fehler++; console.log(`  FEHLER ${zip}: ${darin} ${da ? 'passt nicht zum Quelltext' : 'fehlt'}`);
}
// Das Handbuch gibt es nur als eigenen Download, nicht in der Erweiterung und nicht in der HTML-Version (seit 0.36.0)
for (const zip of [`machinula-${version}.vsix`, `${paket}.zip`]) for (const f of execFileSync('unzip', ['-Z1', LADEN + zip], { encoding: 'utf8' }).split('\n')) {
  if (/handbuch|manual|\.(pdf|odt)$/i.test(f)) { fehler++; console.log(`  FEHLER ${zip}: ${f} gehört nicht hinein`); }
}
console.log(fehler ? `${fehler} von ${vergleich.length} Dateien passen nicht, Downloads neu bauen` : `alles ok (${vergleich.length} Dateien in den Downloads ${version})`);
process.exit(fehler ? 1 : 0);
