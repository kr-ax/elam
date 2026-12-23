// Hinweis „Abgestürzt“ (seit 0.28.0) mit echter Firmware (Quelle: fixtures/absturz.cpp): 14 typische Fehler, per Konsole gewählt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Simulator } from '../src/simulator.ts';

const ELF = new Uint8Array(readFileSync(new URL('./fixtures/absturz.elf', import.meta.url)));

function start(elf = ELF) {
  const sim = new Simulator();
  sim.load(elf); sim.setSpeed(1); sim.start();
  let now = Date.now() + 1;
  const lauf = (ms: number): void => { for (let i = 0; i < ms; i++) { now++; sim.tick(now, 5000); } };
  const waehle = (zeichen: string): NonNullable<ReturnType<Simulator['snapshot']>['crash']> | null => { lauf(20); sim.consoleInput(2, [zeichen.charCodeAt(0)]); lauf(60); return sim.snapshot().crash; };
  return { sim, lauf, waehle };
}

/** Zeichen, Art, häufige Ursache, Aufrufkette, Adresse (null = beliebig) */
const FAELLE: Array<[string, string, string, string[], ((a: number) => boolean) | null]> = [
  ['1', 'memory', 'index', ['eintragen'], (a) => a > 0x2000_3000 && a < 0x2000_8000],
  ['2', 'stack', 'recursion', ['fakultaet'], null],
  ['3', 'stack', 'recursion', ['ungerade'], null],
  ['4', 'stack', 'local', ['grossesFeld'], null],
  ['5', 'align', 'cast', ['lies'], (a) => (a & 3) !== 0],
  ['6', 'align', 'cast', ['liesKurz'], (a) => (a & 1) !== 0],
  ['7', 'jump', 'smash', ['messreihe'], (a) => a === 0x200],
  ['8', 'jump', 'callback', ['loop'], (a) => a === 0],
  ['9', 'memory', 'pointer', ['kopieren', 'memcpy'], (a) => a === 0x6000_0000],
  ['a', 'memory', 'pointer', ['anhaengen', '…', 'String::concat'], (a) => a >= 0x6000_0000 && a < 0x6000_0020],
  ['b', 'opcode', 'pointer', ['ohneZiel'], null],
  ['c', 'missing', 'elam', ['wachhund'], (a) => a === 0x4000_3000],
  ['d', 'jump', 'callback', ['imRam'], (a) => a >= 0x2000_0000 && a < 0x2000_3000],
  ['e', 'memory', 'index', ['eintragen'], null],   // in einer Interrupt-Funktion
];

test('14 typische Fehler: Art, häufige Ursache, Funktion und Adresse', () => {
  for (const [z, kind, cause, chain, adresse] of FAELLE) {
    const s = start(), f = s.sim.functions(), c = s.waehle(z)!;
    assert.ok(c, `${z}: kein Absturz gemeldet`);
    assert.deepEqual([c.kind, c.cause, c.chain], [kind, cause, chain], z);
    if (adresse) assert.ok(adresse(c.address), `${z}: 0x${c.address.toString(16)}`);
    const fn = f.find((x) => x.address === c.func)!;
    assert.ok(fn && c.pc >= fn.address && c.pc < fn.address + fn.size, `${z}: Stelle liegt in der Funktion`);
    assert.ok(fn.name.startsWith(chain[chain.length - 1]!), `${z}: ${fn.name}`);
    assert.ok(c.seconds > 0.0195 && c.seconds < 0.04, `${z}: ${c.seconds} s`);   // Zeichen nach 20 ms
    assert.equal(c.width, z === '5' ? 4 : z === '6' ? 2 : 0); assert.equal(c.part, z === 'c' ? 'IWDG' : '');
  }
});

test('Reset löscht den Hinweis; danach zählt der nächste Fehler', () => {
  const s = start();
  for (const z of '1258') {
    assert.equal(s.waehle(z)!.kind, FAELLE[Number(z) - 1]![1], z);
    s.sim.reset(); assert.equal(s.sim.snapshot().crash, null);
    s.sim.start(); s.lauf(5); assert.equal(s.sim.snapshot().crash, null);
  }
});

test('Der Hinweis bleibt nach dem Absturz unverändert stehen; die Ausgänge bleiben wie auf der Platine', () => {
  const s = start(), a = s.waehle('1');
  assert.equal(s.sim.snapshot().outputs.PA5, true, 'LED bleibt an');
  s.lauf(300); assert.deepEqual(s.sim.snapshot().crash, a);
  assert.equal(s.sim.getState(), 'running', 'die Zeit läuft weiter (Szenen, PWM)');
  s.sim.pause(); assert.deepEqual(s.sim.snapshot().crash, a, 'auch in der Pause');
  s.sim.load(ELF); assert.equal(s.sim.snapshot().crash, null, 'neues Programm');
});

test('Ohne Absturz kein Hinweis; ohne Symboltabelle fehlen nur die Namen', () => {
  const s = start(); s.lauf(100); assert.equal(s.sim.snapshot().crash, null);
  assert.equal(new Simulator().snapshot().crash, null);
  const ohne = ELF.slice(), v = new DataView(ohne.buffer); v.setUint16(48, 0, true);   // e_shnum = 0
  const t = start(ohne), c = t.waehle('5')!;
  assert.deepEqual([c.kind, c.cause, c.chain, c.func, c.width], ['align', 'cast', [], null, 4]);
  t.sim.reset(); t.sim.start(); assert.deepEqual([t.waehle('8')!.kind, t.sim.snapshot().crash!.cause], ['jump', 'callback']);
});

test('Ausgaben vor dem Absturz: Was noch im Sendepuffer steht, kommt nicht mehr an; mit Serial.flush() davor schon (wie auf der Platine)', () => {
  const text = (z: string): string => { const s = start(); assert.equal(s.waehle(z)!.kind, 'memory'); return String.fromCharCode(...(s.sim.snapshot().console?.items ?? []).map((x) => x[2])); };
  assert.equal(text('f'), 'vo', 'ein Zeichen im Schieberegister, eins im Datenregister – mehr holt der Interrupt nicht mehr nach');
  assert.equal(text('g'), 'vor dem Absturz\r\n');
});
