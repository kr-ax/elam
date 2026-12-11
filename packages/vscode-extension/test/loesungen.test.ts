// Musterlösungen (seit 0.12.0): jede eingebaute ELF gehört zu einem Szenario und läuft mit dessen Szene fehlerfrei.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { SCENARIOS } from '../src/scenarios.ts';
import { SCENE_IDS, type SceneId } from '../src/scenes/scene.ts';
import { Simulator } from '../src/simulator.ts';

const DIR = new URL('../loesungen/', import.meta.url);
const files = readdirSync(DIR).filter((f) => f.endsWith('.elf'));
/** Lösungen, die ohne Eingaben (Taster, Auto) nur warten: hier zählt nur fehlerfreies Laufen */
// codeschloss wartet auf Tasten; i2c-ampel schaltet die LEDs über den PCF8574, nicht über µC-Pins
const WAIT_FOR_INPUT = ['foerderband', 'ampel-schleife', 'codeschloss', 'i2c-ampel'];

/** Szene eines Szenarios (Bauteiltyp → Szenen-ID), null = keine Szene */
function sceneOf(id: string): SceneId | null {
  const sc = SCENARIOS.find((s) => s.id === id)!;
  for (const p of sc.parts) {
    const t = p.type === 'crossing' ? ((p as { servo?: unknown }).servo ? 'crossing-servo' : 'crossing') : p.type;
    if ((SCENE_IDS as readonly string[]).includes(t)) return t as SceneId;
  }
  return null;
}

test('Musterlösungen: Dateinamen = Szenario-IDs', () => {
  assert.ok(files.length >= 2, 'mindestens Bahnübergang und Besucherzähler');
  for (const f of files) assert.ok(SCENARIOS.some((s) => s.id === f.slice(0, -4)), f + ' gehört zu keinem Szenario');
});

for (const f of files) {
  const id = f.slice(0, -4);
  test(`Musterlösung ${id}: läuft 12 s mit der Szene, Pins schalten`, () => {
    const sim = new Simulator();
    const scene = sceneOf(id);
    if (scene) sim.setScene(scene);
    sim.load(new Uint8Array(readFileSync(new URL(f, DIR))));
    sim.setSpeed(1);
    sim.start();
    let now = Date.now() + 1;
    const seen = new Set<string>();
    while (sim.snapshot().simSeconds < 12) {
      now += 4; sim.tick(now, 5000);
      const s = sim.snapshot();
      assert.notEqual(s.state, 'error', s.message);
      for (const [pin, v] of Object.entries(s.outputs ?? {})) if (v) seen.add(pin);
      if (s.console) { if (s.console.items.length) seen.add('Konsole'); sim.markConsoleSent(s.console.last); }
    }
    assert.equal(sim.snapshot().state, 'running');
    if (!WAIT_FOR_INPUT.includes(id)) assert.ok(seen.size > 0, 'mindestens ein Ausgang war HIGH oder die Konsole zeigte Text');
    if (scene) assert.equal((sim.snapshot().scene as { id?: string } | null)?.id, scene === 'crossing-servo' ? 'crossing' : scene);
  });
}

test('Musterlösung abwählen ohne eigene Firmware: Start bleibt gesperrt (0.13.0)', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(new URL('ampel.elf', DIR))));
  sim.start(); sim.reset();
  sim.unload('Musterlösung beendet. Keine eigene Firmware geladen.');
  sim.start();
  assert.equal(sim.snapshot().state, 'empty');
  sim.reset();
  assert.equal(sim.snapshot().state, 'empty');
});
