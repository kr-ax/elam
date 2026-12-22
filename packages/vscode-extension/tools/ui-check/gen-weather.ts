// Snapshots für weather.py (seit 0.16.0, Wetterstation mit MQTT) aus der eingebauten Musterlösung
// loesungen/wetterstation-mqtt.elf (= Stufe 5).
// Aufruf: node tools/ui-check/gen-weather.ts /tmp/m0-ui [firmware.elf]
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
const sim = new Simulator();
sim.load(new Uint8Array(readFileSync(process.argv[3] ?? new URL('../../loesungen/wetterstation-mqtt.elf', import.meta.url))));
sim.setScene('weather'); sim.setSpeed(Infinity); sim.start();
let now = Date.now();
const runTo = (s: number) => { while (sim.snapshot().cycles < s * 48e6) { now += 16; sim.tick(now, 2); const x = sim.snapshot(); if (x.console) sim.markConsoleSent(x.console.last); } };
const snap = () => JSON.parse(JSON.stringify(sim.snapshot()));
for (const [k, v] of [['temp', 12], ['light', 60], ['wind', 14], ['rain', 0]] as const) sim.sceneParam(k, v);
runTo(12.5);
const run = snap();
sim.sceneParam('wind', 70); sim.sceneParam('rain', 30); sim.sceneParam('temp', 11);
runTo(22.5);
sim.sceneParam('ival', 30);
runTo(23.6);   // Antwort auf „wetter/intervall“ kommt gut 0,5 s später
const storm = snap();
sim.sceneCmd('moduleOff');
runTo(24.4);
const off = snap();
const last = storm.scene.mqtt.clients.find((c: { id: string }) => c.id === 'wetterstation').lastSeen;
runTo(last + 31);
const will = snap();
writeFileSync(join(OUT, 'weather-snaps.json'), JSON.stringify({ run, storm, off, will }));
console.log('ok', [run, storm, off, will].map((s) => s.simSeconds.toFixed(1) + 's/' + s.scene.mqtt.packets.length + 'P/' + s.scene.display.online).join(' '));
