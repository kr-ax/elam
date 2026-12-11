// Erzeugt Snapshots für die UI-Prüfung der PWM-Szenen (seit 0.9.0): Bahnübergang mit Servo-Schranke und
// Flaschen-Förderband. Vorher gen.ts ausführen. Aufruf: node tools/ui-check/gen-pwm.ts [Ausgabeordner]
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';
import { rig } from '../../test/conveyor-fw.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
const ELF = new Uint8Array(readFileSync(new URL('../../../core/test/fixtures/pwm-tim3-pb4-pa7.elf', import.meta.url)));
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

// ---- echter Simulator: PWM-Firmware mit Förderband (25 %, dann Taster PA7 → 50 %), Timing-Diagramm offen
const sim = new Simulator();
sim.load(ELF);
sim.setScene('conveyor');
sim.setTimingView(true);
const ready = clone(sim.snapshot());
sim.setSpeed(1); sim.start();
let now = Date.now();
const runTo = (s: number): void => { while (sim.snapshot().simSeconds < s) { now += 16; sim.tick(now, 1000); } };
runTo(3);
const real25 = clone(sim.snapshot());
sim.setInputs({ PA7: false });
runTo(6);
sim.pause();
const real50 = clone(sim.snapshot());
// Timing-Diagramm: nur die letzten Ereignisse genügen (PWM 1 kHz)
if (real50.timing) real50.timing.events = real50.timing.events.slice(-400);

/** Förderband-Bild aus dem PWM-Erzeuger, in einen echten Snapshot eingesetzt */
function cv(build: (r: ReturnType<typeof rig>) => void): unknown {
  const r = rig();
  build(r);
  const v = r.scene.view();
  return { ...real25, state: 'running', message: 'Läuft.', simSeconds: v.t, cycles: Math.round(v.t * 48e6), scene: v, timing: null };
}
const conveyor = {
  ramp: cv((r) => { r.lamp(true); r.pwm(1.8, (t) => t / 2.5); }),                       // Sanftanlauf, Band beschleunigt
  full: cv((r) => { r.lamp(true); r.pwm(3, (t) => t / 2.5); r.pwm(9, () => 1); }),        // volle Fahrt, Flaschen am Ausgang
  tipped: cv((r) => { r.lamp(true); r.pwm(1.2, () => 0.8); }),                            // harter Start: gekippt
  jerky: cv((r) => { r.lamp(true); r.pwm(1.5, (t) => Math.min(0.3, t / 2)); r.pwm(5, () => 0.3, 5); }),  // 5 Hz
};

// ---- Schranke mit Servo: echte ELF (analogWrite 50 Hz, 16 Bit; oben → 45° → unten → 45° → oben, je 2 s)
const sv2 = new Simulator();
sv2.load(new Uint8Array(readFileSync(new URL('../../../core/test/fixtures/servo-test-analogwrite-pc7.elf', import.meta.url))));
sv2.setScene('servo');
const servoReady = clone(sv2.snapshot());
sv2.setSpeed(1); sv2.start();
let n2 = Date.now();
const at2 = (s: number): unknown => { while (sv2.snapshot().simSeconds < s) { n2 += 16; sv2.tick(n2, 1000); } return clone(sv2.snapshot()); };
const servo = { up: at2(1.5), half: at2(3.5), moving: at2(4.3), down: at2(5.8), ready: servoReady };
// 1 kHz (analogWrite ohne analogWriteFrequency): Nachbau der Ansicht mit nicht erkanntem Puls
const khz = clone(servo.up) as any;
khz.scene.servo = { ...khz.scene.servo, widthMs: 0.25, periodMs: 1, recognized: false };
(servo as any).khz = khz;
writeFileSync(join(OUT, 'pwm-snaps.json'), JSON.stringify({ ready, real25, real50, conveyor, servo }));
console.log('ok · Förderband echt: Tastgrad', (real25 as any).scene.motor.duty, '→', (real50 as any).scene.motor.duty);
