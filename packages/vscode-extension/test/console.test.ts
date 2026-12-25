import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { Simulator } from '../src/simulator.ts';

const elf = new URL('../../core/test/fixtures/ampel-serial-pa11-pa1-pa6.elf', import.meta.url);

function drain(sim: Simulator, seconds: number, state: { text: string }): void {
  let now = 1_000_000;
  while (sim.snapshot().simSeconds < seconds && sim.snapshot().state === 'running') {
    now += 16;
    sim.tick(now, 50);
    const c = sim.snapshot().console;
    if (c) { sim.markConsoleSent(c.last); state.text += Buffer.from(c.items.map((x) => x[2])).toString('utf8'); }
  }
}

test('Serial-Firmware (Ampel mit Kontaktschleife): Meldungen und Zeitstempel in der Konsole', { skip: !existsSync(elf) }, () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(elf)));
  sim.setSpeed(20);
  sim.start();
  const st = { text: '' };
  drain(sim, 1, st);
  assert.ok(st.text.includes('Ampel: Rot (Ruhezustand)'), st.text);
  assert.ok(st.text.includes('Warte auf Auto'), st.text);
  assert.ok(!st.text.includes('Auto erkannt'));
  assert.equal(sim.snapshot().state, 'running');
  sim.setInputs({ PA7: true });
  drain(sim, 16, st);
  const lines = st.text.split('\n');
  const ms = (name: string): number => Number(lines.find((l) => l.includes('Ampel: ' + name + '\r') || l.endsWith('Ampel: ' + name))!.match(/t=(\d+) ms/)![1]);
  assert.ok(st.text.includes('Auto erkannt: Zyklus startet'));
  const rot = ms('Rot'), rg = ms('Rot+Gelb'), gr = ms('Gruen'), ge = ms('Gelb');
  assert.ok(Math.abs(rg - rot - 5000) <= 2 && Math.abs(gr - rg - 2000) <= 2 && Math.abs(ge - gr - 5000) <= 2, `Zeiten ${rot} ${rg} ${gr} ${ge}`);
  assert.ok(st.text.includes('Zyklus beendet'));
  sim.setInputs({ PA7: false });
  drain(sim, 18, st);
  assert.ok(st.text.includes('Schleife frei'));
  assert.equal(sim.snapshot().state, 'running');
});

test('Konsole: leer ohne Ausgabe; Reset beginnt neue Epoche', () => {
  const sim = new Simulator();
  assert.equal(sim.snapshot().console, null);
  // Die Konsole leert ihren Text, sobald sich `epoch` ändert (seit 0.29.0 in jeder Meldung, auch ohne neue Zeichen)
  assert.equal(sim.snapshot().epoch, -1, 'ohne Programm');
  sim.load(new Uint8Array(readFileSync(new URL('./fixtures/konsole.elf', import.meta.url))));
  const e = sim.snapshot().epoch; assert.ok(e >= 0, 'geladen');
  sim.start(); sim.tick(Date.now() + 5, 50); sim.pause(); assert.equal(sim.snapshot().epoch, e, 'Start und Pause bleiben im selben Lauf');
  sim.reset(); const r = sim.snapshot().epoch; assert.notEqual(r, e, 'Reset beginnt einen neuen Lauf');
  sim.load(new Uint8Array(readFileSync(new URL('./fixtures/konsole.elf', import.meta.url)))); assert.notEqual(sim.snapshot().epoch, r, 'neu geladen: neuer Lauf');
});

/** fixtures/konsole.elf (Quelle: konsole.cpp): läuft in Echtzeit-Schritten, liefert die neuen Zeichen */
function konsole() {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(new URL('./fixtures/konsole.elf', import.meta.url))));
  sim.setSpeed(1); sim.start();
  let now = Date.now() + 1;
  return {
    sim,
    /** läuft `ms` Millisekunden weiter und liefert, was in dieser Zeit ausgegeben wurde */
    lauf(ms: number): string {
      let t = '';
      for (let i = 0; i < ms; i++) { now++; sim.tick(now, 5000); const c = sim.snapshot().console; if (c) { sim.markConsoleSent(c.last); t += String.fromCharCode(...c.items.map((x) => x[2])); } }
      return t;
    },
    sende(t: string): void { sim.consoleInput(2, [...t].map((c) => c.charCodeAt(0))); },
  };
}
const wert = (t: string, name: string): number => Number(new RegExp(name + '=(\\d+)').exec(t)![1]);

test('Senden dauert so lange wie auf der Platine (seit 0.28.0): kurze Texte in den Puffer, lange warten, flush() bis zum letzten Stoppbit', () => {
  const k = konsole();
  let t = k.lauf(400);
  // Ein Zeichen dauert 10 Bit / 9600 Baud = 1041,7 µs
  assert.ok(wert(t, 'kurz') < 100, t);
  assert.ok(wert(t, 'lang') > 36 * 1041.7 && wert(t, 'lang') < 100 * 1041.7, 'von 100 Zeichen passen höchstens 64 in den Puffer: ' + wert(t, 'lang'));
  assert.ok(Math.abs(wert(t, 'flush') - 10 * 1041.7) < 60, '10 Zeichen: ' + wert(t, 'flush'));
  k.sende('b'); t = k.lauf(200);                        // Serial.end(); Serial.begin(115200);
  assert.ok(Math.abs(wert(t, 'flush') - 10 * 86.9) < 60, '10 Zeichen mit 115200 Baud: ' + wert(t, 'flush'));
  assert.ok(wert(t, 'lang') > 36 * 86.8 && wert(t, 'lang') < 100 * 86.9);
});

test('Ausgabe ohne Pause: 960 Zeichen je Sekunde bei 9600 Baud; das Warten auf den Sendepuffer wird übersprungen', () => {
  const k = konsole(), cpu = (k.sim as unknown as { cpu: { tickers: Array<() => void>; cycles: number } }).cpu;
  k.lauf(400);
  let befehle = 0; cpu.tickers.push(() => { befehle++; });
  k.sende('d'); k.lauf(200);
  const c0 = cpu.cycles, b0 = befehle, t = k.lauf(700), sek = (cpu.cycles - c0) / 48e6;
  assert.ok(Math.abs(t.length / sek - 960) < 5, `${(t.length / sek).toFixed(1)} Zeichen/s`);
  assert.ok((befehle - b0) / sek < 6e6, `${((befehle - b0) / sek / 1e6).toFixed(1)} Mio. Schritte je simulierter Sekunde`);
});

test('Eingaben kommen Zeichen für Zeichen an (seit 0.28.0): zu frühes Lesen liefert −1, gesperrte Interrupts und ein voller Puffer verlieren Zeichen', () => {
  const k = konsole();
  k.lauf(400);
  k.sende('?A'); assert.equal(k.lauf(100), 'gleich=-1 spaeter=65\r\n');
  k.sende('z1234\n'); assert.equal(k.lauf(100), 'Zahl=1234\r\n', 'parseInt() wartet bis zum Zeilenende');
  // 6 ms gesperrt: A bleibt in RDR, B bis E sind verloren (Überlauf), F bis J kommen danach an
  k.sende('sABCDEFGHIJ'); assert.equal(k.lauf(100), 'nach Sperre=AFGHIJ\r\n');
  k.sende('w' + 'ABCDEFGHIJ'.repeat(10)); assert.equal(k.lauf(400), 'nach Warten=63 ABCDE\r\n', 'Empfangspuffer: 63 Zeichen');
  k.sende('?B'); assert.equal(k.lauf(100), 'gleich=-1 spaeter=66\r\n', 'danach geht es normal weiter');
  assert.equal(k.sim.snapshot().state, 'running');
});

test('Zähler der Konsole (seit 0.35.1): Zeichen je USART, angezeigte Zeichen gelten nicht als verloren', () => {
  const k = konsole(), t = k.lauf(400), c = k.sim.snapshot().console!;
  assert.deepEqual(c.count, [0, Buffer.from(t, 'latin1').length]);
  // Der Ringpuffer fasst 16384 Zeichen. Bis 0.35.0 zählte ab da jedes Zeichen als verloren, auch wenn es längst angezeigt war.
  const s = k.sim as unknown as { consoleLog: Array<[number, 1 | 2, number]>; consoleSeq: number }, voll = (ab: number): void => { s.consoleLog = Array.from({ length: 16384 }, (_, i) => [ab + i, 2, 65]); s.consoleSeq = ab + 16383; };
  voll(1); k.sim.markConsoleSent(16384); k.sende('?'); assert.match(k.lauf(300), /gleich=/); assert.equal(k.sim.snapshot().console!.dropped, 0);
  voll(s.consoleSeq + 1); k.sende('?'); for (let i = 0, z = Date.now() + 10_000; i < 300; i++) k.sim.tick(z++, 5000);
  assert.ok(k.sim.snapshot().console!.dropped > 0, 'nicht abgeholt und verdrängt');
});
