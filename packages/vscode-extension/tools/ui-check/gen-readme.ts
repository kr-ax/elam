// Daten für die README-Bilder (seit 0.18.1): Versuchsaufbau „Temperatur auf dem LCD“ und I2C-Ampel mit Signalen.
// Englisch (seit 0.25.0): dritter Wert „en“ und eine LCD_ELF mit englischem Text; schreibt readme-en-*.json für docs/bilder/en.
// Aufruf: node tools/ui-check/gen-readme.ts D LCD_ELF [en]   (LCD_ELF = firmware.elf aus sketches/aufbau-lcd, mit PlatformIO gebaut)
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';
import { loadAufbauText, library } from '../../src/aufbau-info.ts';
import { setLang } from '../../src/i18n.ts';

const OUT = process.argv[2], ELF = process.argv[3], EN = process.argv[4] === 'en', PRE = EN ? 'readme-en-' : 'readme-';
if (EN) setLang('en');
mkdirSync(OUT, { recursive: true });
let text = readFileSync(join(import.meta.dirname, '..', '..', '..', '..', 'sketches', 'aufbau-lcd', 'aufbau.machinula'), 'utf8');
if (EN) for (const [de, en] of [['Temperatur auf dem LCD', 'Temperature on the LCD'], ['Temperaturanzeige mit LCD 1602 (I2C)', 'Temperature display with LCD 1602 (I2C)'],
  [/"[^"]*B1 schaltet das Licht"/, '"LCD at 5 V, TMP36 at 3.3 V – B1 switches the backlight"']] as Array<[string | RegExp, string]>) text = text.replace(de, en);
const e = loadAufbauText('aufbau.machinula', 'aufbau.machinula', text);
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
writeFileSync(join(OUT, PRE + 'lcd.json'), JSON.stringify({ list: [pkg], lib: library(), snap: series[series.length - 1], series }));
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
writeFileSync(join(OUT, PRE + 'i2c.json'), JSON.stringify(i2c));
