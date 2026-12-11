// Erzeugt Snapshots für die UI-Prüfung der ADC-Szenen (seit 0.10.0): Wassertank und Dämmerungsschalter.
// Vorher gen.ts ausführen. Aufruf: node tools/ui-check/gen-adc.ts [Ausgabeordner]
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
const ELF = new Uint8Array(readFileSync(new URL('../../../core/test/fixtures/adc-pa0-pa6.elf', import.meta.url)));
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

function make(id: 'tank' | 'dusk', params: Record<string, number>) {
  const sim = new Simulator();
  sim.load(ELF);
  sim.setScene(id);
  for (const [k, v] of Object.entries(params)) sim.sceneParam(k, v);
  const ready = clone(sim.snapshot());
  sim.setSpeed(Infinity); sim.start();
  let now = Date.now();
  const runFor = (s: number): any => { const end = sim.snapshot().simSeconds + s; while (sim.snapshot().simSeconds < end) { now += 16; sim.tick(now, 200); } return clone(sim.snapshot()); };
  const scene = (sim as unknown as { scene: { setLevel(l: number): void } }).scene;
  return { sim, ready, runFor, scene };
}

// ---- Wassertank (Register-Firmware: PA6 = x ≥ 2048, also Pumpe ab 50 %)
const t = make('tank', { drain: 50 });
const tank: Record<string, unknown> = { ready: t.ready };
tank.real = t.runFor(0.3);                                   // 20 % → fällt, Pumpe aus
t.scene.setLevel(62); tank.fill = t.runFor(0.3);             // Pumpe an, steigt
t.sim.sceneParam('drain', 0);
t.scene.setLevel(99.5); tank.overflow = t.runFor(0.3);       // voll, Pumpe läuft → Überlauf
t.sim.sceneParam('drain', 100);
t.scene.setLevel(0); tank.empty = t.runFor(0.05);
// analogRead mit 10 Bit (STM32duino-Variablen) – Anzeige der Rückgabe neben dem ADC-Wert
const r10 = clone(tank.real) as any;
r10.adc.readBits = 10; r10.adc.internalBits = 12;
tank.read10 = r10;
const hw10 = clone(tank.fill) as any;                        // ADC selbst mit 10 Bit
hw10.adc.last.bits = 10; hw10.adc.last.code = Math.round(hw10.adc.last.voltage / 3.3 * 1023); hw10.adc.last.dr = hw10.adc.last.code;
tank.hw10 = hw10;

// ---- echte ELF des Nutzers (analogRead, 12 Bit) im Tank bei 20 %
{
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(new URL('../../../core/test/fixtures/test-adc-12bit.elf', import.meta.url))));
  sim.setScene('tank'); sim.sceneParam('drain', 0); sim.setSpeed(Infinity); sim.start();
  let now = Date.now();
  while (sim.snapshot().simSeconds < 0.7) { now += 16; sim.tick(now, 200); }
  tank.elf12 = clone(sim.snapshot());
}

// ---- Dämmerung (dieselbe Firmware; Lampe für die Bilder wie bei einem richtigen Dämmerungsschalter gesetzt)
const d = make('dusk', { light: 80 });
const dusk: Record<string, unknown> = { ready: d.ready };
const bright = d.runFor(0.05); bright.scene.lamp = false; dusk.bright = bright;
d.sim.sceneParam('light', 8);
const dark = d.runFor(0.05); dark.scene.lamp = true; dusk.dark = dark;
d.sim.sceneParam('light', 30);
const twilight = d.runFor(0.05); twilight.scene.lamp = true; dusk.twilight = twilight;
d.sim.sceneParam('auto', 1);
const auto = d.runFor(0.05); dusk.auto = auto;
writeFileSync(join(OUT, 'adc-snaps.json'), JSON.stringify({ tank, dusk }));
console.log('ok · Tank', (tank.real as any).scene.level.toFixed(2), '% x =', (tank.real as any).adc.last.code, '· Überlauf', (tank.overflow as any).scene.overflow);
