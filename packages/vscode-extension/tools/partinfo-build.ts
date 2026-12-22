// Baut die Beispielcodes der Bauteilbeschreibungen (PART_DOCS) mit PlatformIO + STM32duino-Core 3.1.0 nach
// test/fixtures/partinfo/<typ>.elf. Aufruf: node tools/partinfo-build.ts [--en] <PIO-Projektordner (Kopie der Vorlage)> [Typ …]
// --en baut die englischen Fassungen nur zur Probe (Speicherbedarf); die ELF-Dateien der Tests bleiben die deutschen.
import { writeFileSync, copyFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { PART_DOCS, partCodeText } from '../src/partinfo.ts';
import type { PartType } from '../src/scenes/aufbau-model.ts';
import { setLang } from '../src/i18n.ts';

const args = process.argv.slice(2), en = args[0] === '--en';
if (en) { args.shift(); setLang('en'); }
const proj = args.shift();
if (!proj) throw new Error('PIO-Projektordner fehlt');
const out = join(import.meta.dirname, '..', 'test', 'fixtures', 'partinfo');
mkdirSync(out, { recursive: true });
for (const typ of Object.keys(PART_DOCS)) {
  if (args.length && !args.includes(typ)) continue;
  writeFileSync(join(proj, 'src', 'main.cpp'), '#include <Arduino.h>\n\n' + partCodeText(typ as PartType));
  execFileSync('pio', ['run', '-s'], { cwd: proj, stdio: 'inherit' });
  if (!en) copyFileSync(join(proj, '.pio', 'build', 'nucleo_c031c6', 'firmware.elf'), join(out, typ + '.elf'));
  console.log('gebaut:', typ, en ? '(englisch)' : '');
}
