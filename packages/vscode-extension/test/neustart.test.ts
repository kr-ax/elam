// EEPROM, Watchdog, Neustart, Schlafmodus und „Programm hängt“ (seit 0.30.0) mit echter Firmware (fixtures/neustart.cpp, haenger.cpp).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Simulator } from '../src/simulator.ts';

const elf = (n: string): Uint8Array => new Uint8Array(readFileSync(new URL(`./fixtures/${n}.elf`, import.meta.url)));
const NEUSTART = elf('neustart'), HAENGER = elf('haenger');

function start(bytes: Uint8Array) {
  const sim = new Simulator();
  sim.load(bytes); sim.setSpeed(1); sim.start();
  let now = Date.now() + 1, seq = 0, text = '';
  const lauf = (ms: number): string => {
    for (let i = 0; i < ms; i++) { sim.tick(++now, 5000); for (const [n, , b] of sim.snapshot().console?.items ?? []) if (n > seq) { seq = n; text += String.fromCharCode(b); } }
    const t = text; text = ''; return t.replace(/\r/g, '');
  };
  const sende = (z: string, ms = 200): string => { sim.consoleInput(2, [z.charCodeAt(0)]); return lauf(ms); };
  const reset = (): void => { sim.reset(); seq = 0; text = ''; sim.start(); now = Date.now() + 1; };
  return { sim, lauf, sende, reset };
}

test('EEPROM: Wert bleibt nach Neustart, Watchdog und Reset, nicht nach dem Laden', () => {
  const s = start(NEUSTART);
  assert.equal(s.lauf(50), 'Start Normal 255\n');
  assert.match(s.sende('w'), /^42 us=\d+\n$/); assert.equal(s.sende('g'), '123456789\n');
  assert.equal(s.sende('s'), 'Reset\nStart Software 42\n');
  assert.equal(s.sende('d', 700), '500000\nStart Watchdog 42\n');
  s.reset(); assert.equal(s.lauf(50), 'Start Normal 42\n'); assert.equal(s.sende('l'), '42 123456789\n');
  s.reset(); s.reset(); s.lauf(50); assert.equal(s.sende('l'), '42 123456789\n', 'auch nach mehreren Resets');
  s.sim.load(NEUSTART); s.sim.start(); s.lauf(50);
  const t = start(NEUSTART); assert.equal(t.lauf(50), 'Start Normal 255\n');
});

test('EEPROM.write() dauert rund 44 ms, die Zeit im Programm (micros) bleibt dabei zurück', () => {
  const s = start(NEUSTART); s.lauf(50);
  const cpu = (s.sim as unknown as { cpu: { cycles: number; stall(n: number): void } }).cpu, stall = cpu.stall.bind(cpu); let summe = 0;
  cpu.stall = (n) => { summe += n; stall(n); };
  const us = Number(/us=(\d+)/.exec(s.sende('w'))![1]);
  assert.equal(summe, 1_056_000 + 256 * 4080);          // 22 ms + 256 · 85 µs
  assert.ok(us > 20_000 && us < 30_000, `${us} µs`);    // wie auf der Platine: Beim Löschen fallen SysTicks aus
});

test('Watchdog: Reset 0,5 s nach dem letzten Nachladen; die Zeit und die Konsole laufen weiter', () => {
  const s = start(NEUSTART); s.lauf(50);
  assert.equal(s.sende('f', 2000), 'an\n', 'regelmäßig nachgeladen');
  const vorher = s.sim.snapshot();
  assert.equal(s.sende('e', 480), 'Ende\n'); assert.equal(s.lauf(60), 'Start Watchdog 255\n');
  const x = s.sim.snapshot();
  assert.ok(x.simSeconds > vorher.simSeconds + 0.5); assert.equal(x.epoch, vorher.epoch);
  assert.match(x.message, /^Läuft\. Neustart durch den Watchdog bei 2,5\d s\.$/); assert.equal(x.crash, null);
  assert.equal(x.outputs.PA5, true);
});

test('Neustart: Der Ausgang geht kurz aus, das Signale-Diagramm zeigt es', () => {
  const s = start(NEUSTART); s.sim.setTimingView(true); s.lauf(50); s.sende('s');
  assert.deepEqual(s.sim.snapshot().timing!.events.filter((e) => e[2] === 'PA5').map((e) => e[3]), [1, 0, 1]);
});

test('Schlafmodus über die HAL: ein Interrupt weckt, kein Absturz', () => {
  const s = start(NEUSTART); s.lauf(50);
  assert.equal(s.sende('z', 300), ''); assert.equal(s.sim.snapshot().cpu.sleeping, true);
  assert.equal(s.sende('x', 50), 'wach\n'); assert.equal(s.sim.snapshot().crash, null);
});

test('Hängt: falscher Wert an die Bibliothek, Interrupt ohne Funktion, Interrupt ohne Pause', () => {
  const faelle: Array<[Uint8Array, string, string, string[], string]> = [
    [HAENGER, 'a', 'library', ['timerEinrichten', '…', 'HardwareTimer::getChannel'], ''],
    [HAENGER, 'b', 'library', ['pwmEinrichten', 'analogWriteResolution'], ''],
    [HAENGER, 'c', 'library', ['loop', 'pinMode'], ''],
    [NEUSTART, 'm', 'handler', [], 'ADC1'],
    [NEUSTART, 't', 'storm', ['TIM3_IRQHandler'], 'TIM3'],
  ];
  for (const [bytes, z, cause, chain, part] of faelle) {
    const s = start(bytes); s.lauf(50); s.sende(z);
    const c = s.sim.snapshot().crash!;
    assert.ok(c, `${z}: nicht erkannt`);
    assert.deepEqual([c.kind, c.cause, c.chain, c.part], ['hang', cause, chain, part], z);
    s.lauf(100); assert.deepEqual(s.sim.snapshot().crash, c, `${z}: Hinweis bleibt stehen`); assert.equal(s.sim.getState(), 'running');
    s.reset(); s.lauf(20); assert.equal(s.sim.snapshot().crash, null, `${z}: Reset`);
  }
});

test('Kein Hinweis: while (1); im eigenen Programm, richtige Werte', () => {
  const a = start(NEUSTART); a.lauf(50); assert.equal(a.sende('e', 500), 'Ende\n'); assert.equal(a.sim.snapshot().crash, null);
  const b = start(HAENGER); b.lauf(50); assert.equal(b.sende('d', 500), 'gut\n'); assert.equal(b.sim.snapshot().crash, null);
});
