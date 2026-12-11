// Erzeugt Snapshots für die UI-Prüfung der Szene „Bahnübergang“ (vorher gen.ts ausführen).
// - real: echter Simulator mit der TIM3-Ampel-ELF (schaltet PA11 → Schranke bewegt sich)
// - Bilder mit synthetischer Firmware (Stufen der Musterlösung), in einen echten Snapshot eingesetzt
// Aufruf: node tools/ui-check/gen-crossing.ts [Ausgabeordner]
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';
import { stage, harness, NONE } from '../../test/crossing-fw.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });

const sim = new Simulator();
sim.load(new Uint8Array(readFileSync(new URL('../../../core/test/fixtures/timer-ampel-tim3.elf', import.meta.url))));
sim.setScene('crossing');
const ready = JSON.parse(JSON.stringify(sim.snapshot()));
sim.setSpeed(1); sim.start();
let now = Date.now();
while (sim.snapshot().simSeconds < 5 + 17) { now += 16; sim.tick(now, 1000); }
sim.pause();
const real = JSON.parse(JSON.stringify(sim.snapshot()));

/** Snapshot mit der Ansicht einer synthetischen Szene */
function frame(fw: Parameters<typeof harness>[0], atS: number): unknown {
  const h = harness(fw);
  h.run(atS);
  const v = h.scene.view();
  const outputs = { ...real.outputs, PA1: v.outputs.PA1, PA6: v.outputs.PA6, PA11: v.outputs.PA11 };
  return { ...real, state: 'running', message: 'Läuft.', simSeconds: v.t, cycles: Math.round(v.t * 48e6), outputs, scene: v };
}

const frames = {
  // Stufe 6: zweiter Zug beim Senken der Schranke (Vorwarnzeit läuft ab), ein gesicherter Zug ausgewertet
  lowering: frame(stage(6), 5 + 35 + 9.2),
  // Stufe 6: Zug auf dem Übergang, Schranke unten
  passing: frame(stage(6), 5 + 35 * 2 + 17.2),
  // Stufe 1: Dauerblinken – Autos warten, Schranke grau, B1/B4 ✘
  stage1: frame(stage(1), 5 + 35 * 2 + 29),
  // Falle: Abschalten bei steigender Flanke von PA0 – ✘ mit Gründen
  trap: frame(stage(5, { offAtRise: true }), 5 + 35 * 2 + 29),
  // ohne Firmware-Reaktion: Beinahe-Unfall
  nearmiss: frame(NONE, 5 + 18.4),
  // Stufe 4: nur Schranke, Lampen grau
  stage4: frame(stage(4), 5 + 35 + 29),
  // Zugspitze mitten auf dem Übergang (326 m) – Lok und Wagen dürfen nicht gestreckt sein
  onroad: frame(stage(6), 5 + 16.3),
};
// Bildfolge über das Losfahren der Schlange (Stufe 6, nach dem Zug): Farbe je Auto bleibt gleich
const queue: unknown[] = [];
for (let t = 5 + 19; t < 5 + 27; t += 0.25) queue.push(frame(stage(6), t));
writeFileSync(join(OUT, 'crossing-snaps.json'), JSON.stringify({ ready, real, frames, queue }));
console.log('ok', Object.keys(frames).join(', '), '· real t =', real.simSeconds.toFixed(2), 's, Schranke', Math.round(real.scene.barrier), '°');
