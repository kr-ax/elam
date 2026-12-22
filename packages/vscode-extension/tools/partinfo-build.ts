// Baut die Beispielcodes der Bauteilbeschreibungen (PART_DOCS) mit PlatformIO + STM32duino-Core 3.1.0 nach
// test/fixtures/partinfo/<typ>.elf. Aufruf: node tools/partinfo-build.ts <PIO-Projektordner (Kopie der Vorlage)> [Typ …]
import { writeFileSync, copyFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { PART_DOCS } from '../src/partinfo.ts';

const proj = process.argv[2];
if (!proj) throw new Error('PIO-Projektordner fehlt');
const out = join(import.meta.dirname, '..', 'test', 'fixtures', 'partinfo');
mkdirSync(out, { recursive: true });
for (const [typ, d] of Object.entries(PART_DOCS)) {
  if (process.argv.length > 3 && !process.argv.slice(3).includes(typ)) continue;
  writeFileSync(join(proj, 'src', 'main.cpp'), '#include <Arduino.h>\n\n' + d!.code);
  execFileSync('pio', ['run', '-s'], { cwd: proj, stdio: 'inherit' });
  copyFileSync(join(proj, '.pio', 'build', 'nucleo_c031c6', 'firmware.elf'), join(out, typ + '.elf'));
  console.log('gebaut:', typ);
}
