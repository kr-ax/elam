// Snapshots aller Lernsituationen mit ihrer Musterlösung (2,5 s) für wires.py (seit 0.13.5).
import { writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';
const M: Record<string, string | null> = { blinkly: null, ampel: null, 'ampel-schleife': null, 'ampel-schleife-7seg': null, besucherzaehler: null,
  schrittmotor: 'stepper', codeschloss: 'keypad', bahnuebergang: 'crossing', drehzahl: 'rpm', servomotor: 'servomotor',
  'servo-schranke': 'crossing-servo', foerderband: 'conveyor', wassertank: 'tank', daemmerung: 'dusk', 'rfid-zutritt': 'rfid',
  meldeleuchten: 'shiftreg', 'i2c-ampel': 'pcf8574', 'foerderband-zaehler': 'bottles', markise: 'awning', kinosaal: 'cinema' };
const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
const out: Record<string, unknown> = {};
for (const [id, scene] of Object.entries(M)) {
  const sim = new Simulator();
  // seit 0.15.0: ohne Lösungs-ELF (noch nicht gebaut) läuft die Blink-ELF
  const sol = new URL(`../../loesungen/${id}.elf`, import.meta.url);
  sim.load(new Uint8Array(readFileSync(existsSync(sol) ? sol : new URL('../../../core/test/fixtures/nucleo-c031c6-blink.elf', import.meta.url))));
  sim.setScene(scene as any); sim.setSpeed(1); sim.start();
  if (scene === 'crossing' || scene === 'crossing-servo') sim.sceneCmd('trainNow');
  let now = Date.now();
  while (sim.snapshot().cycles < 2.5 * 48e6) { now += 16; sim.tick(now, 1000); }
  out[id] = JSON.parse(JSON.stringify(sim.snapshot()));
}
writeFileSync(join(OUT, 'wires.json'), JSON.stringify(out));
console.log('ok', Object.keys(out).length);
