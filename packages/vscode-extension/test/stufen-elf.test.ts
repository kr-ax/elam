// Stufen der Schüler-Sketche als echte ELFs (PlatformIO, vom Nutzer gebaut am 29.11.2026 mit sketches/stufentest/).
// Dateien: packages/core/test/fixtures/stufen/<sketch>_s<n>.elf. Jede Stufe läuft in ihrer Szene und wird über die
// Szene bedient (Tasten, Karte, Licht, Drehzahl, Taster); geprüft wird das in der Stufe beschriebene Verhalten.
// Bahnübergang (crossing-elf.test.ts, Kopien bahnuebergang-stufeN.elf) und Besucherzähler (inputs.test.ts, Kopien
// besucher-stufeN-pa7-pa0-pb.elf) werden dort geprüft.
// Bewusst „falsche“ Stufen sind als solche geprüft: Servomotor 4 (1 kHz → kein Servo-Puls), Schrittmotor 5
// (2 ms → Rotor folgt nicht), Wassertank 3 (ohne Hysterese → häufiges Schalten), Dämmerung 2 (Flackern),
// Drehzahl 3 (Überlauf → zeitweise n = 0), I2C-Ampel 4 (falsche Adresse → STM32duino meldet 3).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Simulator } from '../src/simulator.ts';
import { KEYPAD } from '../src/scenes/keypad.ts';

const file = (n: string) => fileURLToPath(new URL(`../../core/test/fixtures/stufen/${n}.elf`, import.meta.url));

function rig(name: string, scene: string) {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(file(name))));
  sim.setScene(scene as never); sim.setSpeed(1); sim.start();
  let now = 0, con = '';
  const ms = () => sim.snapshot().cycles / 48e3;
  const dec = new TextDecoder();
  const bytes: number[] = [];
  const pump = () => { const s: any = sim.snapshot(); if (s.console) { for (const it of s.console.items) bytes.push(it[2]); sim.markConsoleSent(s.console.last); } };
  const r = {
    run(dt: number) { const end = ms() + dt; while (ms() < end - 1e-6) { now += Math.min(5, end - ms()); sim.tick(now, 2000); } pump(); },
    out(p: string): boolean { return !!(sim.snapshot() as any).pins.find((q: any) => q.name === p)?.level; },
    view(): any { return (sim.snapshot() as any).scene; },
    param(n: string, v: number) { assert.ok(sim.sceneParam(n, v), n); },
    cmd(c: string) { sim.sceneCmd(c as never); },
    inputs(o: Record<string, boolean>) { sim.setInputs(o); },
    con(): string { pump(); con = dec.decode(new Uint8Array(bytes.splice(0))); return con; },
    ok() { const s = sim.snapshot(); assert.equal(s.state, 'running', s.message); },
  };
  return r;
}
type Rig = ReturnType<typeof rig>;
const t = (name: string, scene: string, fn: (r: Rig) => void) =>
  test(name, { skip: existsSync(file(name)) ? false : `${name}.elf fehlt` }, () => { const r = rig(name, scene); fn(r); r.ok(); });

// ---------- Codeschloss (keypad)
const key = (r: Rig, k: string) => { const i = KEYPAD.keys.indexOf(k as never); r.param('k' + i, 1); r.run(120); r.param('k' + i, 0); r.run(150); };
t('codeschloss_s1', 'keypad', (r) => {
  r.run(300); assert.equal(r.view().green, false);
  r.param('k0', 1); r.run(100); assert.equal(r.view().green, true, 'Taste 1 → grün');
  r.param('k0', 0); r.run(300); assert.equal(r.view().green, false);
});
for (const s of ['codeschloss_s2', 'codeschloss_s4']) t(s, 'keypad', (r) => {
  r.run(300); r.con(); for (const k of '159#*0D') key(r, k);
  assert.equal(r.con(), [...'159#*0D'].map((k) => `Taste: ${k}\r\n`).join(''));
});
t('codeschloss_s3', 'keypad', (r) => {
  r.run(300); for (const k of '9999#') key(r, k); assert.equal(r.view().red, true, 'falscher Code → rot');
  r.run(1500); for (const k of '*1234#') key(r, k); const v = r.view();
  assert.equal(v.green, true); assert.equal(v.door, true);
  assert.match(r.con(), /Code richtig/);
});

// ---------- Drehzahl (rpm)
const nVals = (c: string) => [...c.matchAll(/n = (\d+)/g)].map((m) => +m[1]);
t('drehzahl_s1', 'rpm', (r) => { r.param('rpm', 1500); r.run(2000); assert.match(r.con(), /CCR1 = \d+/); });
t('drehzahl_s2', 'rpm', (r) => { r.param('rpm', 1500); r.run(2000); assert.match(r.con(), /T = 40\.00 ms/); r.param('rpm', 600); r.run(2000); assert.match(r.con(), /T = 100\.00 ms/); });
t('drehzahl_s3', 'rpm', (r) => {
  r.param('rpm', 600); r.run(2000); assert.ok(nVals(r.con()).includes(600));
  r.param('rpm', 20); r.run(40000); assert.ok(nVals(r.con()).includes(0), 'Überlauf zwischen zwei Flanken → Unsinn (gewollt)');
});
t('drehzahl_s4', 'rpm', (r) => {
  r.param('rpm', 20); r.run(9500); r.con(); r.run(36000); // erste Messung nach dem Umschalten ist ein halber Takt
  assert.deepEqual([...new Set(nVals(r.con()))], [20], 'mit & 0xFFFF auch über den Überlauf richtig');
});

// ---------- RFID (Karte 0 Huber, 1 Kaya, 2 fremd)
const cards = (r: Rig) => { r.run(300); r.con(); const res: string[] = []; for (const k of [0, 1, 2]) { r.param('card', k); r.run(250); const v = r.view(); res.push(`${+v.green}${+v.red}${+v.door}`); r.run(3500); } return res; };
t('rfid_s1', 'rfid', (r) => { cards(r); assert.match(r.con(), /0x02\r\n0x30\r\n0x41\r\n/); });
t('rfid_s2', 'rfid', (r) => { cards(r); const c = r.con(); for (const n of ['0A003F9C21', '0A003F7B5E', '1F00A3C407']) assert.ok(c.includes('Karte: ' + n), n); assert.ok(!c.includes('Karte: \r\n'), 'keine leere Zeile (ETX verworfen, seit 0.13.10)'); });
t('rfid_s3', 'rfid', (r) => { assert.deepEqual(cards(r), ['101', '010', '010']); assert.match(r.con(), /Zutritt erlaubt/); });
t('rfid_s4', 'rfid', (r) => { assert.deepEqual(cards(r), ['101', '101', '010']); });

// ---------- Meldeleuchten (shiftreg; out = H1…H8 als Bits)
t('meldeleuchten_s1', 'shiftreg', (r) => { r.run(500); assert.notEqual(r.view().out, 0); });
t('meldeleuchten_s2', 'shiftreg', (r) => { const seq: number[] = []; for (let i = 0; i < 9; i++) { r.run(300); seq.push(r.view().out); } assert.ok([1, 2, 4, 8, 16, 32, 64, 128].every((b) => seq.includes(b)), seq.join(',')); });
for (const s of ['meldeleuchten_s3', 'meldeleuchten_s4']) t(s, 'shiftreg', (r) => {
  r.run(500); assert.equal(r.view().out, 1, 'H1 immer an');
  r.param('b1', 1); r.run(200); r.param('b1', 0); const b: number[] = []; for (let i = 0; i < 6; i++) { r.run(250); b.push(r.view().out); }
  assert.ok(b.includes(3), 'Störung → H2'); if (s.endsWith('4')) assert.ok(b.includes(1), 'H2 blinkt');
  r.param('b2', 1); r.run(200); r.param('b2', 0); r.run(500); assert.equal(r.view().out, 1, 'quittiert');
});

// ---------- I2C-Ampel (pcf8574)
const amp = (v: any) => (v.red ? 'R' : '') + (v.yellow ? 'Y' : '') + (v.green ? 'G' : '') || '-';
t('i2c_ampel_s1', 'pcf8574', (r) => { r.run(500); assert.equal(amp(r.view()), 'R'); });
t('i2c_ampel_s2', 'pcf8574', (r) => { const s: string[] = []; for (let i = 0; i < 18; i++) { r.run(500); s.push(amp(r.view())); } assert.match(s.join(','), /R,RY,RY,G/); assert.match(s.join(','), /G,Y,Y,R/); });
t('i2c_ampel_s3', 'pcf8574', (r) => {
  for (let i = 0; i < 6; i++) { r.run(500); assert.equal(amp(r.view()), 'R', 'ohne Taster rot'); }
  r.param('btn', 1); r.run(200); r.param('btn', 0); const s: string[] = []; for (let i = 0; i < 18; i++) { r.run(500); s.push(amp(r.view())); }
  assert.ok(s.includes('G') && s[s.length - 1] === 'R', s.join(','));
});
t('i2c_ampel_s4', 'pcf8574', (r) => { r.run(1500); const c = r.con(); assert.match(c, /0x21: 3/); assert.match(c, /0x20: 0/); });

// ---------- Schrittmotor (stepper)
t('schrittmotor_s1', 'stepper', (r) => { const a = new Set<number>(); for (let i = 0; i < 8; i++) { r.run(500); a.add(r.view().coilA); } assert.deepEqual([...a].sort(), [-1, 0, 1]); });
t('schrittmotor_s2', 'stepper', (r) => { r.run(300); const s0 = r.view().steps; r.run(3000); assert.ok(r.view().steps - s0 >= 5); assert.equal(r.view().lost, 0); });
t('schrittmotor_s3', 'stepper', (r) => { r.run(8000); const c = r.con(); assert.match(c, /vor: 6/); assert.match(c, /zurueck: 0/); assert.equal(r.view().lost, 0); });
t('schrittmotor_s4', 'stepper', (r) => { const f = new Set<string>(); for (let i = 0; i < 20; i++) { r.run(250); const v = r.view(); f.add(`${v.coilA}/${v.coilB}`); } assert.equal(f.size, 8, 'Halbschritt: 8 Spulenzustände'); });
t('schrittmotor_s5', 'stepper', (r) => {
  r.run(200); let maxRotor = 0; for (let i = 0; i < 10; i++) { r.run(37); maxRotor = Math.max(maxRotor, r.view().rotor); }
  assert.ok(r.view().steps > 200 && maxRotor < 90, `2 ms je Schritt: Rotor folgt nicht (max ${maxRotor}°)`);
});

// ---------- Servomotor
t('servomotor_s1', 'servomotor', (r) => { const a: number[] = []; for (let i = 0; i < 7; i++) { r.run(500); a.push(Math.round(r.view().angle)); } for (const w of [0, 90, 180]) assert.ok(a.some((x) => Math.abs(x - w) < 3), `${w}°: ${a}`); });
t('servomotor_s2', 'servomotor', (r) => { const a: number[] = []; for (let i = 0; i < 11; i++) { r.run(500); a.push(Math.round(r.view().angle)); } for (const w of [0, 45, 90, 135, 180]) assert.ok(a.some((x) => Math.abs(x - w) < 3), `${w}°: ${a}`); });
t('servomotor_s3', 'servomotor', (r) => { const a: number[] = []; for (let i = 0; i < 10; i++) { r.run(800); a.push(Math.round(r.view().angle)); } assert.ok(Math.max(...a) > 150 && new Set(a).size > 6, a.join(',')); });
t('servomotor_s4', 'servomotor', (r) => { r.run(2000); assert.equal(r.view().pulse.recognized, false, '1 kHz ist kein Servo-Signal'); });

// ---------- Wassertank
t('tank_s1', 'tank', (r) => { r.run(1600); assert.match(r.con(), /x = \d+/); });
t('tank_s2', 'tank', (r) => { r.run(1600); assert.match(r.con(), /U_e = [\d.]+ V   Füllstand \d+ %/); });
for (const [s, lo, hi, minSw] of [['tank_s3', 45, 55, 20], ['tank_s4', 37, 63, 2]] as const) t(s, 'tank', (r) => {
  r.run(20000); let sw = 0, last = r.view().pump, mn = 100, mx = 0;
  for (let i = 0; i < 80; i++) { r.run(500); const v = r.view(); mn = Math.min(mn, v.level); mx = Math.max(mx, v.level); if (v.pump !== last) sw++; last = v.pump; }
  assert.ok(mn > lo && mx < hi, `${mn} … ${mx}`); assert.ok(sw >= minSw, `${sw} Schaltvorgänge`);
  if (s === 'tank_s4') assert.ok(mn < 45 && mx > 55, 'Hysterese 40–60 % sichtbar');
});

// ---------- Dämmerungsschalter
t('daemmerung_s1', 'dusk', (r) => { r.run(1600); assert.match(r.con(), /x = \d+/); });
for (const s of ['daemmerung_s2', 'daemmerung_s3']) t(s, 'dusk', (r) => {
  r.param('light', 80); r.run(800); assert.equal(r.view().lamp, false);
  r.param('light', 10); r.run(800); assert.equal(r.view().lamp, true);
  r.param('light', 30); r.run(500); let sw = 0, last = r.view().lamp; for (let i = 0; i < 300; i++) { r.run(20); if (r.view().lamp !== last) sw++; last = r.view().lamp; }
  if (s.endsWith('2')) assert.ok(sw > 5, 'ohne Hysterese flackert die Lampe an der Schwelle'); else assert.equal(sw, 0, 'Hysterese: kein Flackern');
});

// ---------- Förderband (PA7 Start, PA0 Stop, PA1 schneller, PA4 langsamer)
const tip = (r: Rig, p: string) => { r.inputs({ [p]: true }); r.run(150); r.inputs({ [p]: false }); r.run(150); };
const duty = (r: Rig) => Math.round((r.view().motor.duty ?? 0) * 100);
for (const n of [1, 2, 3, 4, 5]) t(`foerderband_s${n}`, 'conveyor', (r) => {
  r.run(300); assert.equal(duty(r), 0);
  tip(r, 'PA7'); r.run(1500); assert.equal(duty(r), n === 1 ? 100 : 30); assert.equal(r.view().lamp, true);
  if (n >= 3) { tip(r, 'PA1'); tip(r, 'PA1'); r.run(1500); assert.equal(duty(r), 50); tip(r, 'PA4'); r.run(1500); assert.equal(duty(r), 40); }
  tip(r, 'PA0');
  if (n >= 4) { r.run(100); const d = duty(r); assert.ok(d > 0 && d < 40, `Sanftauslauf: ${d} %`); r.run(1000); }
  else r.run(300);
  assert.equal(duty(r), 0);
});

// ---------- Schranke mit Servo (crossing-servo)
t('servo_schranke_s1', 'crossing-servo', (r) => { const b: number[] = []; for (let i = 0; i < 10; i++) { r.run(1000); b.push(r.view().barrier); } assert.ok(Math.max(...b) > 85 && Math.min(...b) < 5, b.join(',')); });
const train = (r: Rig) => { r.run(500); r.cmd('trainNow'); let blink = false, last = r.out('PA1'); for (let i = 0; i < 300; i++) { r.run(100); const L = r.out('PA1'); if (L !== last) blink = true; last = L; } const res = r.view().results; return { blink, checks: Object.fromEntries(res[res.length - 1].checks.map((c: any) => [c.id, c.status])) }; };
t('servo_schranke_s2', 'crossing-servo', (r) => { const { blink, checks } = train(r); assert.equal(blink, false); for (const id of ['B1', 'B2', 'B3', 'B4', 'C1', 'C2', 'C3']) assert.equal(checks[id], 'pass', id); });
for (const s of ['servo_schranke_s3', 'servo_schranke_s4']) t(s, 'crossing-servo', (r) => { const { blink, checks } = train(r); assert.equal(blink, true); for (const [id, st] of Object.entries(checks)) assert.equal(st, 'pass', id); });
