// Aufnahmen für die 20 Signalbilder in Kapitel 4 des Handbuchs (seit 0.29.0): Jede Lernsituation läuft mit ihrer Musterlösung
// (Dämmerungsschalter: Stufe 2) bis zum Zeitpunkt der Aufnahme; gespeichert wird der letzte Zustand mit allen Flanken (sig-snaps.json).
// Aufruf: node tools/ui-check/gen-sig.ts D      danach: M0_UI=D python3 tools/ui-check/sig-shots.py ZIEL [en]
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';

const OUT = process.argv[2]; mkdirSync(OUT, { recursive: true });
type Step = [number, 'param', string, number] | [number, 'in', Record<string, boolean>] | [number, 'prellen', string[], number];
/** Reihenfolge = sig01 … sig20. s: Ende der Aufnahme in Sekunden */
const LS: Array<{ id: string; scene: string | null; s: number; steps?: Step[]; elf?: string; name?: string }> = [
  { id: 'blinkly', scene: null, s: 3.96 },
  { id: 'ampel', scene: null, s: 32 },
  { id: 'ampel-schleife', scene: null, s: 24, steps: [[0, 'in', { PA7: false }], [3, 'in', { PA7: true }], [12, 'in', { PA7: false }]] },
  { id: 'ampel-schleife-7seg', scene: null, s: 24, steps: [[0, 'in', { PA7: false }], [3, 'in', { PA7: true }], [12, 'in', { PA7: false }]] },
  { id: 'besucherzaehler', scene: null, s: 3.2, steps: [[0, 'in', { PA7: true, PA0: true }], [0, 'prellen', ['PA7', 'PA0'], 5], [2.95, 'in', { PA7: false, PA0: true }]] },
  { id: 'schrittmotor', scene: 'stepper', s: 4.15 },
  { id: 'bahnuebergang', scene: 'crossing', s: 36 },
  { id: 'drehzahl', scene: 'rpm', s: 2.95 },
  { id: 'foerderband-zaehler', scene: 'bottles', s: 13, steps: [[0, 'param', 'dip', 5], [2.95, 'param', 'start', 1], [3.1, 'param', 'start', 0]] },
  { id: 'markise', scene: 'awning', s: 20, steps: [[0, 'param', 'wind', 10], [4, 'param', 'taster', 1], [4.15, 'param', 'taster', 0], [14, 'param', 'wind', 60]] },
  { id: 'servomotor', scene: 'servomotor', s: 1.95 },
  { id: 'servo-schranke', scene: 'servo', s: 3.95 },
  { id: 'foerderband', scene: 'conveyor', s: 5.95, steps: [[0, 'in', { PA7: true, PA0: true, PA4: true, PA1: true }], [0.3, 'in', { PA7: false, PA0: true, PA4: true, PA1: true }], [0.5, 'in', { PA7: true, PA0: true, PA4: true, PA1: true }]] },
  { id: 'wassertank', scene: 'tank', s: 60 },
  { id: 'daemmerung', scene: 'dusk', s: 62, steps: [[0, 'param', 'auto', 1]], elf: '../../../core/test/fixtures/stufen/daemmerung_s2.elf' },
  { id: 'rfid-zutritt', scene: 'rfid', s: 4.2, steps: [[3.948, 'param', 'card', 0]] },
  { id: 'meldeleuchten', scene: 'shiftreg', s: 4.95 },
  { id: 'i2c-ampel', scene: 'pcf8574', s: 5.2, steps: [[3.9, 'param', 'btn', 1], [4.1, 'param', 'btn', 0]] }   /* nach 1 s Rot + Gelb schreibt das Programm Grün (0xFB) */,
  // sig19, sig20: PWM und U_a im langen und im kurzen Zeitfenster (hinten angehängt, damit die übrigen Nummern bleiben)
  ...['kinosaal', 'kinosaal-pwm'].map((name) => ({ id: 'kinosaal', name, scene: 'cinema', s: name === 'kinosaal' ? 16.5 : 4.3, steps: [[1.5, 'param', 'film', 1], [1.7, 'param', 'film', 0], [9.5, 'param', 'light', 1], [9.7, 'param', 'light', 0]].filter((x) => (x[0] as number) < (name === 'kinosaal' ? 16.5 : 4.3)) as Step[] })),
];
const res: Array<{ id: string; name?: string; snap: unknown }> = [];
for (const c of LS) {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(new URL(c.elf ?? `../../loesungen/${c.id}.elf`, import.meta.url))));
  sim.setScene((c.scene ?? null) as never); sim.setTimingView(true); sim.setSpeed(1); sim.start();
  const steps = [...(c.steps ?? [])], trace: number[] = []; let now = 0;
  /** Jede Ansicht liefert nur den neuen Abschnitt von U_a (Kinosaal), hier gesammelt */
  const view = () => { const s = sim.snapshot(), t = (s.scene as { trace?: number[] } | null)?.trace; if (t) trace.push(...t); return s; };
  const ms = () => view().cycles / 48e3;
  const bis = (t: number) => { while (ms() < t - 1e-6) { now += Math.min(5, t - ms()); sim.tick(now, 2000); } };
  for (const st of steps) {
    bis(st[0] * 1000);
    if (st[1] === 'param') sim.sceneParam(st[2], st[3]); else if (st[1] === 'in') sim.setInputs(st[2]); else sim.setBounce(st[2], st[3]);
  }
  bis(c.s * 1000);
  const snap = JSON.parse(JSON.stringify(view())); if (trace.length) snap.scene.trace = trace;
  res.push({ id: c.id, ...(c.name ? { name: c.name } : {}), snap });
  console.log('ok', c.id, (ms() / 1000).toFixed(3), 's,', snap.timing.events.length, 'Flanken');
  if (snap.timing.dropped) throw new Error(c.id + ': Verlauf unvollständig');
}
writeFileSync(join(OUT, 'sig-snaps.json'), JSON.stringify(res));
