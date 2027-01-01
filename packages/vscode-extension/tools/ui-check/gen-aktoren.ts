// Daten für die UI-Prüfung des Aktoren (seit 0.22.0): Beispiel sketches/aufbau-aktoren im echten Lauf.
// Vorher gen.ts ausführen. Aufruf: node tools/ui-check/gen-555.ts [Ausgabeordner], danach aktoren.py
import { writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';
import { loadAufbauText, library } from '../../src/aufbau-info.ts';
import { partInfoSvg } from '../../src/partinfo.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
const root = join(import.meta.dirname, '..', '..');
const e = loadAufbauText('aufbau.machinula', 'aufbau.machinula', readFileSync(join(root, '..', '..', 'sketches', 'aufbau-aktoren', 'aufbau.machinula'), 'utf8'));
const sim = new Simulator();
sim.load(new Uint8Array(readFileSync(join(root, 'test', 'fixtures', 'aufbau', 'aufbau-aktoren.elf'))));
sim.setSpeed(1); sim.setScene('aufbau', { aufbau: e.config! }); sim.setInputs({});
sim.setTimingView(true); sim.start();
let now = Date.now() + 1;
for (let t = 0; t < 6000; t += 10) { now += 10; sim.tick(now, 5000); }
sim.pause();
writeFileSync(join(OUT, 'aufbau-aktoren.json'), JSON.stringify({ list: [{ ...e, config: e.config }], lib: library(), snap: sim.snapshot(), svg: Object.fromEntries((["bc547", "diode", "motor", "drv8833", "schrittmotor"] as const).map((t) => [t, partInfoSvg(t)])) }));
console.log('ok');
