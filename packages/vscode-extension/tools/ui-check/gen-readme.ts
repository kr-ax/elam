// Daten für die README-Bilder (seit 0.18.1): Versuchsaufbau „Temperatur auf dem LCD“ im Lauf.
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
sim.setSpeed(1); sim.setScene('aufbau', { aufbau: e.config! }); sim.setInputs({}); sim.start();
let now = Date.now() + 1;
for (let t = 0; t < 1500; t += 10) { now += 10; sim.tick(now, 5000); }
writeFileSync(join(OUT, 'readme-lcd.json'), JSON.stringify({ list: [pkg], lib: library(), snap: sim.snapshot() }));
console.log('ok', e.errors.length, e.checks.length);
