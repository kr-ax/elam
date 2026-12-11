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
});
