// Zustände für die Handbuch-Bilder in Kapitel 4 (Aufbau je Lernsituation, seit 0.21.0): jede Lernsituation läuft mit
// ihrer Musterlösung aus loesungen/ einige Sekunden; gespeichert wird der letzte Zustand (kap4-snaps.json).
// Aufruf: node tools/ui-check/gen-kap4.ts D      danach: M0_UI=D python3 tools/ui-check/kap4-shots.py ZIEL
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';

const OUT = process.argv[2]; mkdirSync(OUT, { recursive: true });
type Step = { at: number; param?: [string, number]; inputs?: Record<string, boolean> };
// Lernsituation → Szene (null = nur GPIO), Laufzeit in s, Eingaben unterwegs
const LS: Record<string, { scene: string | null; s: number; steps?: Step[]; inputs?: Record<string, boolean> }> = {
  'blinkly': { scene: null, s: 2.2 },
  'ampel': { scene: null, s: 11 },
  'ampel-schleife': { scene: null, s: 2, inputs: { PA7: false } },
  'ampel-schleife-7seg': { scene: null, s: 2, inputs: { PA7: false } },
  'besucherzaehler': { scene: null, s: 2, inputs: { PA7: true, PA0: true } },
  'schrittmotor': { scene: 'stepper', s: 1.3 },
  'codeschloss': { scene: 'keypad', s: 1.5 },
  'bahnuebergang': { scene: 'crossing', s: 12.5 },
  'drehzahl': { scene: 'rpm', s: 2 },
  'foerderband-zaehler': { scene: 'bottles', s: 1.5 },
  'markise': { scene: 'awning', s: 5.5, steps: [{ at: 0, param: ['wind', 10] }, { at: 0.5, param: ['taster', 1] }, { at: 0.65, param: ['taster', 0] }] },
  'servomotor': { scene: 'servomotor', s: 2.5 },
  'servo-schranke': { scene: 'servo', s: 2 },
  'foerderband': { scene: 'conveyor', s: 9, inputs: { PA7: true, PA0: true, PA4: true, PA1: true }, steps: [{ at: 0.3, inputs: { PA7: false, PA0: true, PA4: true, PA1: true } }, { at: 0.5, inputs: { PA7: true, PA0: true, PA4: true, PA1: true } }] },
  'wassertank': { scene: 'tank', s: 8 },
  'daemmerung': { scene: 'dusk', s: 3, steps: [{ at: 0, param: ['auto', 0] }, { at: 0, param: ['light', 25] }] },
  'kinosaal': { scene: 'cinema', s: 3.6, steps: [{ at: 1, param: ['film', 1] }, { at: 1.2, param: ['film', 0] }] },   // halb gedimmt
  'rfid-zutritt': { scene: 'rfid', s: 1.2, steps: [{ at: 0.3, param: ['card', 0] }] },
  'wetterstation-mqtt': { scene: 'weather', s: 12 },
  'meldeleuchten': { scene: 'shiftreg', s: 1.5 },
  'i2c-ampel': { scene: 'pcf8574', s: 6 },
};
const res: Record<string, unknown> = {};
for (const [id, c] of Object.entries(LS)) {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(join(import.meta.dirname, '..', '..', 'loesungen', id + '.elf'))));
  sim.setScene((c.scene ?? null) as never);
  if (c.inputs) sim.setInputs(c.inputs);
  sim.setSpeed(1); sim.start();
  let now = Date.now();
  const steps = [...(c.steps ?? [])];
  while (sim.snapshot().cycles < c.s * 48e6) {
    const t = sim.snapshot().cycles / 48e6;
    while (steps.length && steps[0].at <= t) { const st = steps.shift()!; if (st.param) sim.sceneParam(...st.param); if (st.inputs) sim.setInputs(st.inputs); }
    now += 16; sim.tick(now, 1000);
  }
  res[id] = JSON.parse(JSON.stringify(sim.snapshot()));
  console.log('ok', id, (sim.snapshot().cycles / 48e6).toFixed(2));
}
writeFileSync(join(OUT, 'kap4-snaps.json'), JSON.stringify(res));
