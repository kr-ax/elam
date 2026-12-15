// Daten für die README-Bilder (seit 0.18.1): Versuchsaufbau „Temperatur auf dem LCD“ und I2C-Ampel mit Signalen.
// Aufruf: node tools/ui-check/gen-readme.ts D LCD_ELF   (LCD_ELF = firmware.elf aus sketches/aufbau-lcd, mit PlatformIO gebaut)
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';
import { loadAufbauText, library } from '../../src/aufbau-info.ts';

const OUT = process.argv[2]; const ELF = process.argv[3];
mkdirSync(OUT, { recursive: true });
const text = readFileSync(join(import.meta.dirname, '..', '..', '..', '..', 'sketches', 'aufbau-lcd', 'aufbau.elam'), 'utf8');
const e = loadAufbauText('aufbau.elam', 'aufbau.elam', text);
const pkg = { key: e.key, title: e.title, aufgabe: e.aufgabe, errors: e.errors, checks: e.checks, render: e.render, info: e.info, config: e.config };
const sim = new Simulator();
sim.load(new Uint8Array(readFileSync(ELF)));
sim.setScene('aufbau', { aufbau: e.config! }); sim.setInputs({}); sim.setSpeed(Infinity); sim.setTimingView(true); sim.start();
let now = Date.now() + 1;
const series: unknown[] = [];
while (sim.snapshot().cycles < 2.6 * 48e6) {
  now += 16; sim.tick(now, 5);
  const s = sim.snapshot();
  if (s.timing) sim.markTimingSent(s.timing.last);
  series.push(JSON.parse(JSON.stringify(s)));
}
writeFileSync(join(OUT, 'readme-lcd.json'), JSON.stringify({ list: [pkg], lib: library(), snap: series[series.length - 1], series }));
console.log('ok', e.errors.length, e.checks.length);

// I2C-Ampel (Musterlösung) mit Signalen für das Bild „Nebeneinander“
now = Date.now();
const a = new Simulator();
a.load(new Uint8Array(readFileSync(join(import.meta.dirname, '..', '..', 'loesungen', 'i2c-ampel.elf'))));
a.setScene('pcf8574' as never); a.setSpeed(Infinity); a.setTimingView(true); a.start();
const i2c: unknown[] = [];
while (a.snapshot().cycles < 1.2 * 48e6) {
  now += 16; a.tick(now, 5);
  const s = a.snapshot();
  if (s.timing) a.markTimingSent(s.timing.last);
  i2c.push(JSON.parse(JSON.stringify(s)));
}
writeFileSync(join(OUT, 'readme-i2c.json'), JSON.stringify(i2c));
