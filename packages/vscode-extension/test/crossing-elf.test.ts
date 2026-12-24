// Musterlösung main_bahnuebergang.cpp, Stufen 1–6 als echte ELF (PlatformIO, vom Nutzer gebaut).
// Die Dateien gehören nach packages/core/test/fixtures/bahnuebergang-stufeN.elf. Fehlt eine, wird ihr Test
// übersprungen. Ein Zug wird sofort gestartet („Nächster Zug jetzt“) und nach 28,5 s ausgewertet.
// Die Sketche fragen PA7/PA0 in loop() ab. Seit 0.8.1 werden solche Schleifen mit aktiver Szene übersprungen
// (gpio.quietReads); vorher dauerte ein Test mehrere Minuten.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Simulator } from '../src/simulator.ts';
import type { CheckStatus } from '../src/scenes/crossing.ts';
import type { CrossingView } from '../src/scenes/crossing.ts';

type Want = Partial<Record<string, CheckStatus>>;
const P: CheckStatus = 'pass', F: CheckStatus = 'fail', O: CheckStatus = 'off', OPEN: CheckStatus = 'open';
const EXPECT: Record<number, Want> = {
  1: { A1: P, A2: P, A3: O, B1: F, B4: F, C1: O, C2: O, C3: O, D1: O, E1: O },
  2: { A1: P, A2: P, A3: P, B1: F, B4: F, C1: O, D1: O },
  3: { A1: P, A2: P, A3: P, B1: P, B2: P, B3: P, B4: P, C1: O, C2: O, C3: O, D1: O, E1: O },
  4: { A1: O, A2: O, A3: O, B1: P, B2: P, B3: P, B4: P, C1: P, C2: P, C3: P, D1: O, E1: O },
  5: { A1: P, A2: P, A3: P, B1: P, B2: P, B3: P, B4: P, C1: P, C2: P, C3: P, D1: P, E1: OPEN },
  6: { A1: P, A2: P, A3: P, B1: P, B2: P, B3: P, B4: P, C1: P, C2: P, C3: P, D1: P, E1: P },
};

for (let n = 1; n <= 6; n++) {
  const file = fileURLToPath(new URL(`../../core/test/fixtures/bahnuebergang-stufe${n}.elf`, import.meta.url));
  test(`Musterlösung Stufe ${n} (echte ELF)`, { skip: existsSync(file) ? false : `bahnuebergang-stufe${n}.elf fehlt` }, () => {
    const sim = new Simulator();
    sim.load(new Uint8Array(readFileSync(file)));
    sim.setScene('crossing');
    sim.setSpeed(1);                             // setup() im Echtzeittempo: Mit „max“ kann ein Aufruf schon über den ersten Zug hinausrechnen
    sim.start();
    let now = Date.now();
    while (sim.snapshot().simSeconds < 0.05) { now += 16; sim.tick(now, 200); }
    sim.setSpeed(Infinity);
    assert.equal(sim.sceneCmd('trainNow'), true);
    while (((sim.snapshot().scene as CrossingView | null)?.results.length ?? 0) < 1) {
      now += 16; sim.tick(now, 500);
      assert.equal(sim.getState(), 'running', sim.snapshot().message);
    }
    const r = (sim.snapshot().scene as CrossingView).results[0];
    const got = Object.fromEntries(r.checks.map((c) => [c.id, c.status]));
    for (const [id, want] of Object.entries(EXPECT[n])) {
      const c = r.checks.find((x) => x.id === id)!;
      assert.equal(got[id], want, `Stufe ${n} ${id}: ${c.status} – ${c.text}`);
    }
  });
}
