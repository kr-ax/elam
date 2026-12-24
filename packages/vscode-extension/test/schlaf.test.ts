// Tiefschlaf, Uhr, Fenster-Watchdog, gesperrte Interrupts und voller Stack (seit 0.31.0) mit echter Firmware
// (fixtures/schlaf.cpp, uhr.cpp, gesperrt.cpp, absturz.cpp).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Simulator } from '../src/simulator.ts';
import { describeWait } from '../src/crash.ts';
import type { CortexM0Plus, ElfSymbols } from '@m0plus/core';

const elf = (n: string): Uint8Array => new Uint8Array(readFileSync(new URL(`./fixtures/${n}.elf`, import.meta.url)));
const SCHLAF = elf('schlaf'), UHR = elf('uhr'), GESPERRT = elf('gesperrt'), ABSTURZ = elf('absturz');

function start(bytes: Uint8Array) {
  const sim = new Simulator();
  sim.load(bytes); sim.setTimingView(true); sim.setSpeed(1); sim.start();
  let now = Date.now() + 1, seq = 0, text = '';
  const lauf = (ms: number): string => {
    for (let i = 0; i < ms; i++) { sim.tick(++now, 5000); for (const [n, , b] of sim.snapshot().console?.items ?? []) if (n > seq) { seq = n; text += String.fromCharCode(b); } }
    const t = text; text = ''; return t.replace(/\r/g, '');
  };
  const sende = (z: string, ms = 200): string => { sim.consoleInput(2, [z.charCodeAt(0)]); return lauf(ms); };
  const flanken = (pin: string): Array<[number, number]> => sim.snapshot().timing!.events.filter((e) => e[2] === pin).map((e) => [e[1] / 48e6, e[3]]);
  return { sim, lauf, sende, flanken };
}

test('Stop: Die RTC weckt nach 2 s, millis() bleibt stehen, die PWM setzt aus und läuft danach weiter', () => {
  const s = start(UHR); s.lauf(50);
  assert.equal(s.sende('t', 500), ''); assert.equal(s.sim.snapshot().lowPower, 'stop'); assert.equal(s.sim.snapshot().state, 'running');
  s.sim.consoleInput(2, [122]);                             // im Tiefschlaf ohne Takt: geht verloren
  assert.match(s.lauf(2000), /^wach nach 1\d ms\n$/);       // nur das HAL_Delay(10) der Bibliothek
  assert.equal(s.sim.snapshot().lowPower, null);
  const f = s.flanken('PB4'), luecke = Math.max(...f.slice(1).map((e, i) => e[0] - f[i]![0]));
  assert.ok(luecke > 1 && luecke <= 2.01, `Lücke ${luecke} s`);
  const nach = f.filter((e) => e[0] > f.at(-1)![0] - 0.05), p = nach.filter((e) => e[1] === 1);
  assert.ok(Math.abs(p.at(-1)![0] - p.at(-2)![0] - 0.001) < 1e-9, 'Periode danach wieder 1 ms');
});

test('Stop: Ein Taster weckt über den Interrupt, mit WFE auch über ein Ereignis ohne Interrupt', () => {
  const s = start(UHR); s.lauf(50); s.sende('k', 3000); assert.equal(s.sim.snapshot().lowPower, 'stop');
  s.sim.setInputs({ PA7: false }); assert.equal(s.lauf(50), 'Taster 1\n'); assert.equal(s.sim.snapshot().lowPower, null);
  const e = start(SCHLAF); e.lauf(50); e.sende('e', 1000); assert.equal(e.sim.snapshot().lowPower, 'stop');
  e.sim.setInputs({ PA7: false }); assert.equal(e.lauf(50), 'Ereignis\n');
});

test('Standby: Pins hochohmig, RAM weg, der Weck-Pin startet das Programm neu; SBF, WUF1 und BKP0R bleiben', () => {
  const s = start(SCHLAF); assert.equal(s.lauf(50), 'Start Strom WUF=0 BKP=0\n');
  assert.equal(s.sende('s', 1000), 'Standby\n'); assert.equal(s.sim.snapshot().lowPower, 'standby'); assert.equal(s.sim.snapshot().outputs.PA5, false);
  assert.deepEqual([...new Set(s.sim.snapshot().pins.map((p) => p.mode))], ['analog'], 'Pins zeigt alle hochohmig');
  s.sim.setInputs({ PA0: false }); assert.equal(s.lauf(50), 'Start Standby WUF=1 BKP=1\n'); assert.equal(s.sim.snapshot().pins.find((p) => p.name === 'PA5')!.mode, 'output');
  assert.match(s.sim.snapshot().message, /^Läuft\. Aus Standby aufgewacht bei 1,\d\d s\.$/); assert.equal(s.sim.snapshot().outputs.PA5, true); assert.equal(s.sim.snapshot().crash, null);
  s.sim.setInputs({}); s.lauf(50); s.sende('s', 100); s.sim.setInputs({ PA0: false }); assert.equal(s.lauf(50), 'Start Standby WUF=1 BKP=2\n');
});

test('Standby: Der Watchdog läuft weiter und weckt; Shutdown verliert auch BKP0R', () => {
  const s = start(SCHLAF); s.lauf(50); assert.equal(s.sende('i', 400), 'Standby\nStart IWDG Standby WUF=0 BKP=1\n');
  const h = start(SCHLAF); h.lauf(50); h.sende('h', 300); assert.equal(h.sim.snapshot().lowPower, 'shutdown');
  h.sim.setInputs({ PC13: true }); assert.equal(h.lauf(50), 'Start Strom WUF=2 BKP=0\n'); assert.match(h.sim.snapshot().message, /Shutdown/);
});

test('Fenster-Watchdog: Reset nach 43,7 ms, Nachladen im Interrupt, zu frühes Nachladen', () => {
  const s = start(SCHLAF); s.lauf(50); assert.equal(s.sende('w'), 'Start WWDG WUF=0 BKP=0\n');
  const aus = s.flanken('PA5'); assert.deepEqual(aus.map((e) => e[1]), [1, 0, 1]);
  assert.ok(aus[1]![0] > 0.05 + 0.0430 && aus[1]![0] < 0.05 + 0.0445, `${aus[1]![0]} s`);
  const w = start(SCHLAF); w.lauf(50); assert.match(w.sende('W', 1100), /^EWI 2[2-4]\n$/);       // alle 42,99 ms
  const f = start(SCHLAF); f.lauf(50); assert.equal(f.sende('F'), 'Start WWDG WUF=0 BKP=0\n');
});

test('Uhr: Jahreswechsel und Alarm; ein Neustart des Programms stellt sie nicht zurück', () => {
  const s = start(UHR); s.lauf(50); assert.equal(s.sende('u', 3300), '31.12.26 23:59:58\n01.01.27 00:00:01\n');
  assert.match(s.sende('a', 2500), /^Alarm 1\d|Alarm 20\n$/);
  assert.equal(s.sende('n', 200), 'Software\n'); assert.match(s.sende('b'), /^01\.01\.27 00:00:0\d\n$/);
  const l = start(UHR); l.lauf(50); assert.match(l.sende('l', 1200), / 08:00:00\n$/); assert.match(l.sende('z'), / 08:00:01\n$/, 'auch mit LSE');
});

test('Hängt: Interrupts gesperrt und danach delay(), Warten auf eine Variable oder lange Ausgabe', () => {
  for (const [z, chain] of [['a', ['pause', 'delay']], ['b', ['warteAufTaster']], ['c', ['langerText', 'Print::print']]] as Array<[string, string[]]>) {
    const s = start(GESPERRT); s.lauf(50); s.sende(z, 100); const c = s.sim.snapshot().crash!;
    assert.ok(c, z); assert.deepEqual([c.kind, c.cause, c.chain], ['hang', 'masked', chain], z); assert.equal(s.sim.getState(), 'running');
    // An jeder Stelle der Warteschleife derselbe Grund (LR enthält dort oft eine alte Adresse)
    const { cpu, symbols } = s.sim as unknown as { cpu: CortexM0Plus; symbols: ElfSymbols }, ketten = new Set<string>();
    for (let i = 0; i < 3000; i++) { cpu.step(); ketten.add(describeWait('masked', cpu, cpu.bus, symbols).chain.join(' → ')); }
    assert.deepEqual([...ketten], [chain.join(' → ')], z);
    s.lauf(100); assert.deepEqual(s.sim.snapshot().crash, c); s.sim.reset(); assert.equal(s.sim.snapshot().crash, null);
  }
});

test('Kein Hinweis: Interrupts kurz gesperrt, lange Rechnung, while (1);, Warten mit freigegebenen Interrupts', () => {
  for (const [z, text] of [['d', 'gut\n'], ['e', 'gut\n'], ['f', ''], ['g', '']] as const) {
    const s = start(GESPERRT); s.lauf(50); assert.equal(s.sende(z, 700), text, z); assert.equal(s.sim.snapshot().crash, null, z);
  }
});

test('Kein Hinweis: Mit gesperrten Interrupts selbst abfragen (Taster, Flag des USART, SPI.transfer) geht weiter (seit 0.31.1)', () => {
  // Der Tick steht dabei an, aber die Schleife wartet nicht auf ihn. Bis 0.31.0 blieb „Hängt“ bis zum Reset stehen.
  const h = start(GESPERRT); h.lauf(50); assert.equal(h.sende('h', 500), ''); assert.equal(h.sim.snapshot().crash, null, 'Taster noch nicht gedrückt');
  h.sim.setInputs({ PA7: false }); assert.equal(h.lauf(50), 'gut\n'); assert.equal(h.sim.snapshot().crash, null);
  for (const [z, text] of [['i', 'U'.repeat(30) + 'gut\n'], ['j', 'gut\n']] as const) {
    const s = start(GESPERRT); s.lauf(50); assert.equal(s.sende(z, 100), text, z); assert.equal(s.sim.snapshot().crash, null, z);
  }
  const k = start(GESPERRT); k.lauf(50); k.sende('k', 100); const c = k.sim.snapshot().crash!;       // hier steht delay() in der Schleife: hängt wirklich
  assert.deepEqual([c.kind, c.cause, c.chain], ['hang', 'masked', ['tasterMitPause', 'delay']]);
});

test('Voller Stack: Die Zeit und die PWM laufen weiter, die Start-Taste bleibt bedienbar', () => {
  const s = start(ABSTURZ); s.lauf(20); s.sende('2', 100); const a = s.sim.snapshot();
  assert.equal(a.crash!.kind, 'stack'); assert.equal(a.state, 'running');
  s.lauf(500); const b = s.sim.snapshot(); assert.ok(b.simSeconds > a.simSeconds + 0.49); assert.deepEqual(b.crash, a.crash);
  s.sim.pause(); assert.equal(s.sim.getState(), 'paused'); s.sim.start(); assert.equal(s.sim.getState(), 'running');
  s.sim.setDebug(true); s.sim.stepInstruction(); assert.equal(s.sim.snapshot().message, 'CPU-Lockup (HardFault im Handler).');
  s.sim.pipelineStep(); assert.notEqual(s.sim.getState(), 'error');
});

test('Tempo: Von „max“ im Lauf zurück auf 1× läuft die Simulation wieder in Echtzeit', () => {
  const s = start(GESPERRT); s.lauf(20); let now = Date.now() + 1000;
  s.sim.setSpeed(Infinity); s.sim.tick(now, 5); s.sim.setSpeed(1);
  const a = s.sim.snapshot().simSeconds; for (let i = 0; i < 100; i++) s.sim.tick(now += 1, 5000);
  assert.ok(Math.abs(s.sim.snapshot().simSeconds - a - 0.1) < 0.002);
});
