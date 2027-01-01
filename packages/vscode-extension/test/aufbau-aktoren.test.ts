// 0.22.0, Stufe 5: Transistor BC547, Diode 1N4148, Kleinmotor, Motortreiber DRV8833, Schrittmotor 28BYJ-48 mit ULN2003.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAufbau, buildCircuit, checkAufbau, coilPhase, solve, type AufbauConfig } from '../src/scenes/aufbau-model.ts';
import { AufbauScene, type PinConfig } from '../src/scenes/aufbau.ts';
import { aufbauInfo, pinBlock } from '../src/aufbau-info.ts';

const HZ = 48e6;
type Teil = [string, string, object?];
const cfg = (teile: Teil[], draehte: string[][]): AufbauConfig => {
  const r = parseAufbau(JSON.stringify({ bauteile: teile.map(([id, typ, eig]) => ({ id, typ, eig: eig ?? {} })), draehte })); assert.deepEqual(r.errors, []); return r.config!;
};
const texte = (c: AufbauConfig): string => checkAufbau(buildCircuit(c)).map((p) => p.text).join('\n');
const nah = (x: number, y: number, tol: number, was: string): void => assert.ok(Math.abs(x - y) <= tol, `${was}: ${x} statt ${y} ± ${tol}`);
/** Ausgänge in `out`; `setze` meldet eine Flanke wie der Simulator */
function lauf(config: AufbauConfig, out: Record<string, boolean>) {
  let now = 0;
  const pins = (ps: readonly string[]): PinConfig[] => ps.map((p) => (p in out ? { mode: 'output', pull: 'none', driven: true, level: out[p] } : { mode: 'input', pull: 'none', driven: false, level: false }) as PinConfig);
  const sc = new AufbauScene({ clockHz: HZ, config, pins });
  sc.attach({ drive: () => {}, now: () => now });
  sc.reset();
  const l = {
    sc, zeit: () => now / HZ,
    bis(t: number) { const z = Math.round(t * HZ); while (now < z) { now = Math.min(z, sc.due); sc.tick(); } },
    warte(dt: number) { l.bis(now / HZ + dt); },
    setze(pin: string, hi: boolean) { if (out[pin] === hi) return; out[pin] = hi; sc.outputEdge(pin, hi, now); },
    /** PWM mit 1 kHz und Tastgrad d für t Sekunden */
    pwm(pin: string, d: number, t: number) { for (let k = 0; k < t * 1000; k++) { l.setze(pin, true); l.warte(d / 1000); l.setze(pin, false); l.warte((1 - d) / 1000); } },
    v(node: string) { const w = sc.view(); return w.v[w.netOf[node]]; },
  };
  return l;
}
// D7 = PA15, D9 = PC7, D10 = PB0, D2 … D5 = PA10, PB3, PB10, PB4 (aus der Belegung gelesen)
import { findBoardPin } from '../src/scenes/nucleo-board.ts';
const D = (n: number): string => findBoardPin('D' + n)!.signal;

test('Transistor gesättigt: U_BE etwa 0,7 V, U_CE klein, Strom bestimmt der Lastwiderstand', () => {
  const c = cfg([['T1', 'bc547'], ['RB', 'widerstand', { ohm: 1000 }], ['RC', 'widerstand', { ohm: 470 }]],
    [['Platine:D7', 'RB:1'], ['RB:2', 'T1:B'], ['T1:E', 'Platine:GND'], ['Platine:5V', 'RC:1'], ['RC:2', 'T1:C']]);
  const l = lauf(c, { [D(7)]: true });
  nah(l.v('T1:B')!, 0.78, 0.03, 'U_BE bei 2,4 mA'); nah(l.v('T1:C')!, 0.09, 0.02, 'U_CEsat bei 10 mA');
  nah(l.sc.view().partMa.RC, 10.4, 0.2, 'I_C'); assert.equal(l.sc.view().led.T1, 1);
  l.setze(D(7), false); l.warte(0.01); l.sc.view(); l.warte(0.01);
  nah(l.v('T1:C')!, 5, 1e-6, 'gesperrt'); assert.equal(l.sc.view().led.T1, 0);
  assert.equal(texte(c), '');
});

test('Transistor mit zu wenig Basisstrom: I_C = 200 · I_B', () => {
  const c = cfg([['T1', 'bc547'], ['RB', 'widerstand', { ohm: 100000 }], ['RC', 'widerstand', { ohm: 470 }]],
    [['Platine:D7', 'RB:1'], ['RB:2', 'T1:B'], ['T1:E', 'Platine:GND'], ['Platine:5V', 'RC:1'], ['RC:2', 'T1:C']]);
  const l = lauf(c, { [D(7)]: true }), ic = l.sc.view().partMa.RC;
  nah(ic, 200 * (3.3 - 0.69) / 100, 0.05, 'I_C in mA'); nah(l.v('T1:C')!, 5 - 0.47 * ic, 0.02, 'U_CE');
});

test('Diode: Durchlass 0,72 V bei 10 mA, sperrt in Gegenrichtung', () => {
  const D1 = (a: string, k: string): number | null => {
    const c = buildCircuit(cfg([['D1', 'diode'], ['R1', 'widerstand', { ohm: 258 }]], [['Platine:3V3', 'R1:1'], ['R1:2', 'D1:' + a], ['D1:' + k, 'Platine:GND']]));
    return solve(c, { mcu: new Map(), closed: new Map(), pos: new Map() }).v[c.netOf.get('R1:2')!];
  };
  nah(D1('A', 'K')!, 0.72, 0.005, 'U_F'); nah(D1('K', 'A')!, 3.3, 1e-6, 'gesperrt');
});

const MOTOR: Teil[] = [['IC1', 'drv8833'], ['M1', 'motor']];
const MDRAHT = [['IC1:VCC', 'Platine:5V'], ['IC1:GND', 'Platine:GND'], ['IC1:IN1', 'Platine:D9'], ['IC1:IN2', 'Platine:D10'], ['IC1:OUT1', 'M1:1'], ['IC1:OUT2', 'M1:2']];
const rpm = (l: ReturnType<typeof lauf>): number => { l.sc.view(); l.warte(0.05); return l.sc.view().motor.M1.rpm; };

test('Motor am DRV8833: Richtung, Auslaufen, Bremsen, Anlaufstrom', () => {
  const l = lauf(cfg(MOTOR, MDRAHT), { [D(9)]: false, [D(10)]: false });
  assert.equal(rpm(l), 0);
  l.setze(D(9), true); nah(l.sc.view().partMa.M1, 5000 / 7.86, 10, 'Anlaufstrom'); l.warte(1);
  const voll = rpm(l); assert.ok(voll > 5500 && voll < 7500, String(voll)); assert.ok(l.sc.view().partMa.M1 < 300);
  l.setze(D(9), false); l.warte(0.05); const aus = rpm(l);
  l.setze(D(9), true); l.warte(1); l.setze(D(10), true); l.warte(0.05); const brems = rpm(l);
  assert.ok(brems < aus / 1.5, `bremst schneller: ${brems} gegen ${aus}`);
  l.warte(2); assert.equal(rpm(l), 0);
  l.setze(D(9), false); l.warte(1); nah(rpm(l), -voll, 30, 'links');
});

test('Motor: PWM mit Leerlauf nicht linear, mit Bremsen etwa linear; kleiner Tastgrad läuft nicht an', () => {
  const frei = (d: number): number => { const l = lauf(cfg(MOTOR, MDRAHT), { [D(9)]: false, [D(10)]: false }); l.pwm(D(9), d, 1.5); l.sc.view(); l.pwm(D(9), d, 0.05); return l.sc.view().motor.M1.rpm; };
  const brems = (d: number): number => { const l = lauf(cfg(MOTOR, MDRAHT), { [D(9)]: true, [D(10)]: true }); l.pwm(D(10), 1 - d, 1.5); l.sc.view(); l.pwm(D(10), 1 - d, 0.05); return l.sc.view().motor.M1.rpm; };
  const f = frei(0.5), b = brems(0.5);
  assert.ok(f > 1.25 * b, `Leerlauf ${f}, Bremsen ${b}`); assert.ok(brems(0.75) > 1.3 * b);
  assert.ok(frei(0.06) < 200, 'kleiner Tastgrad');
});

test('DRV8833: Schlafmodus, zu wenig Spannung, zweite Brücke', () => {
  const c = cfg([...MOTOR, ['M2', 'motor']], [...MDRAHT, ['IC1:EEP', 'Platine:D7'], ['IC1:OUT3', 'M2:1'], ['IC1:OUT4', 'M2:2'], ['IC1:IN4', 'Platine:D9']]);
  const l = lauf(c, { [D(9)]: true, [D(10)]: false, [D(7)]: false });
  l.warte(0.5); assert.equal(rpm(l), 0); assert.deepEqual(l.sc.view().chips.IC1, { on: true, latch: 0 });
  l.setze(D(7), true); l.warte(1); assert.ok(rpm(l) > 5000); assert.ok(l.sc.view().motor.M2.rpm < -5000);
  const ohne = lauf(cfg(MOTOR, MDRAHT.slice(1)), { [D(9)]: true, [D(10)]: false });
  ohne.warte(0.5); assert.equal(rpm(ohne), 0); assert.equal(ohne.sc.view().chips.IC1.on, false);
  assert.match(texte(cfg(MOTOR, MDRAHT.slice(1))), /IC1: VCC ist nicht mit 3V3\/5V verbunden/);
  assert.match(pinBlock(c, 'a.machinula'), /PIN_IC1_IN1 = /);
});

test('Motor am BC547: dreht mit Warnung, Hinweis bei fehlender Freilaufdiode, Fehler direkt am Pin', () => {
  const T: Teil[] = [['T1', 'bc547'], ['RB', 'widerstand', { ohm: 1000 }], ['M1', 'motor']];
  const W = [['Platine:D7', 'RB:1'], ['RB:2', 'T1:B'], ['T1:E', 'Platine:GND'], ['Platine:5V', 'M1:1'], ['M1:2', 'T1:C']];
  assert.match(texte(cfg(T, W)), /M1: Freilaufdiode fehlt/);
  const c = cfg([...T, ['D1', 'diode']], [...W, ['D1:A', 'T1:C'], ['D1:K', 'Platine:5V']]);
  assert.equal(texte(c), '');
  assert.match(texte(cfg([...T, ['D1', 'diode']], [...W, ['D1:K', 'T1:C'], ['D1:A', 'Platine:5V']])), /Freilaufdiode fehlt/, 'falsch herum');
  const l = lauf(c, { [D(7)]: true }); l.warte(1);
  assert.ok(rpm(l) > 4000); assert.match(l.sc.view().live.map((p) => p.text).join(), /T1: Kollektorstrom \d+ mA .* 100 mA/);
  assert.match(texte(cfg([['M1', 'motor']], [['M1:1', 'Platine:D7'], ['M1:2', 'Platine:GND']])), /M1 hängt direkt an/);
  assert.match(texte(cfg([['T1', 'bc547'], ['R1', 'widerstand']], [['T1:B', 'Platine:D7'], ['T1:E', 'Platine:GND'], ['T1:C', 'R1:1'], ['R1:2', 'Platine:5V']])), /Basis ohne Vorwiderstand/);
  assert.equal(aufbauInfo(c).io.find((r) => r.pin === D(7))!.level, 'HIGH = Transistor leitet');
});

test('Summer am BC547 tönt mit der PWM-Frequenz', () => {
  const l = lauf(cfg([['T1', 'bc547'], ['RB', 'widerstand', { ohm: 1000 }], ['BZ1', 'summer']], [['Platine:D7', 'RB:1'], ['RB:2', 'T1:B'], ['T1:E', 'Platine:GND'], ['Platine:5V', 'BZ1:+'], ['BZ1:-', 'T1:C']]), { [D(7)]: false });
  l.pwm(D(7), 0.5, 0.02); nah(l.sc.view().buzz.BZ1, 1000, 5, 'Frequenz');
});

const HALB = [1, 3, 2, 6, 4, 12, 8, 9];
const SM = cfg([['SM1', 'schrittmotor']], [['SM1:+', 'Platine:5V'], ['SM1:-', 'Platine:GND'], ...[2, 3, 4, 5].map((d, i) => [`SM1:IN${i + 1}`, 'Platine:D' + d])]);
function stepper() {
  const l = lauf(SM, Object.fromEntries([2, 3, 4, 5].map((d) => [D(d), false])));
  let k = 0;
  const pat = (p: number): void => { for (let i = 0; i < 4; i++) { l.setze(D(2 + i), ((p >> i) & 1) === 1); l.warte(3e-6); } };
  return { l, pat, dreh(n: number, dt: number, weite = 1) { for (let i = 0; i < Math.abs(n); i++) { k += Math.sign(n) * weite; pat(HALB[((k % 8) + 8) % 8]); l.warte(dt); } }, grad: () => l.sc.view().step.SM1.deg };
}

test('Schrittmotor: Spulenmuster, Halbschritt und Vollschritt, beide Richtungen, Strom', () => {
  assert.deepEqual(HALB.map(coilPhase), [0, 1, 2, 3, 4, 5, 6, 7]); assert.deepEqual([0, 5, 10, 15].map(coilPhase), [null, null, null, null]);
  const s = stepper(); s.pat(1); s.l.warte(0.01); nah(s.l.sc.view().partMa.SM1, 82, 2, 'eine Spule');
  s.dreh(512, 0.002); nah(s.grad(), 45, 0.1, 'Halbschritt'); s.dreh(-1024, 0.002); nah(s.grad(), -45, 0.1, 'zurück');
  s.pat(0); s.l.warte(0.1); nah(s.grad(), -45, 0.1, 'hält stromlos');
  const v = stepper(); v.pat(1); v.l.warte(0.01); v.dreh(1, 0.01); v.dreh(512, 0.0025, 2); nah(v.grad(), 90 + 360 / 4096, 0.1, 'Vollschritt');
});

test('Schrittmotor: zu schnell aus dem Stand verliert Schritte, mit Beschleunigen geht mehr; ohne 5 V keine Bewegung', () => {
  const s = stepper(); s.pat(1); s.l.warte(0.01); s.dreh(400, 0.0011);
  assert.ok(Math.abs(s.grad()) < 2, String(s.grad())); assert.match(s.l.sc.view().live.map((p) => p.text).join(), /SM1 verliert Schritte: \d+ Schritte je Sekunde/);
  const r = stepper(); r.pat(1); r.l.warte(0.01); r.dreh(20, 0.002); r.dreh(20, 0.0016); r.dreh(20, 0.0013); r.dreh(196, 0.00105); nah(r.grad(), 22.5, 0.2, 'mit Rampe');
  const o = lauf(cfg([['SM1', 'schrittmotor']], [['SM1:-', 'Platine:GND'], ['SM1:IN1', 'Platine:D2']]), { [D(2)]: true }); o.warte(0.01);
  assert.equal(o.sc.view().step.SM1.on, false); assert.equal(o.sc.view().step.SM1.coils, 0);
});
