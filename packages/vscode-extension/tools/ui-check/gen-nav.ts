// Zustände für nav.py (seit 0.14.0): Navigation, Prozessor-Bereich und Pipeline „Einfach/Ausführlich“.
// Ampel-Musterlösung angehalten am Haltepunkt in loop() (Listing, Register, Stack, Flash) und Pipeline-Takte mit
// Forwarding und Sprung; Bahnübergang-Musterlösung als Folge von Snapshots für Sketch und Timing.
// Aufruf: node tools/ui-check/gen-nav.ts /tmp/m0-ui
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
const elf = (n: string) => new Uint8Array(readFileSync(new URL('../../loesungen/' + n, import.meta.url)));
const copy = (x: unknown) => JSON.parse(JSON.stringify(x));

// Ampel bis zum Haltepunkt in loop()
const a = new Simulator();
a.load(elf('ampel.elf'));
a.setSpeed(1); a.start();
a.setTimerView(true); a.setStackView(true); a.setPipelineView(true); a.setMemoryView(0x08000000);
let now = 0;
while (a.snapshot().cycles < 48e3 * 2600) { now += 4; a.tick(now, 2000); }
a.setDebug(true);
const loop = a.functions().find((f) => f.name === 'loop')!;
a.toggleBreakpoint(loop.address + 4);
for (let i = 0; i < 4000 && a.snapshot().state === 'running'; i++) { now += 4; a.tick(now, 2000); }
const halted = copy(a.snapshot());
const functions = a.functions();
const listing = a.listing();
// Pipeline: einige Takte; je Takt einen Snapshot (Forwarding und Sprung suchen)
const pipe: unknown[] = [];
let fwd = -1, br = -1, mem = -1;
for (let i = 0; i < 80; i++) {
  a.pipelineStep(1, false);
  const s: any = copy(a.snapshot());
  pipe.push(s);
  const p = s.pipeline;
  const ex = p.stages[2].slot;
  if (fwd < 0 && ex && ex.dp && ex.dp.executed && (ex.dp.fwdA || ex.dp.fwdB)) fwd = i;
  if (br < 0 && p.redirect !== null && p.redirect !== undefined) br = i;
  const m = p.stages[3].slot;
  if (mem < 0 && m && m.dp && m.dp.executed && m.dp.mem) mem = i;
}

// Bahnübergang: Folge von Snapshots (Timing-Diagramm braucht die Ereignisse)
const c = new Simulator();
c.load(elf('bahnuebergang.elf'));
c.setScene('crossing'); c.setTimingView(true); c.setSpeed(1); c.start();
c.sceneCmd('trainNow');
const series: unknown[] = []; now = 0;
while (c.snapshot().cycles < 48e3 * 9000) { now += 4; c.tick(now, 2000); if (now % 100 === 0) series.push(copy(c.snapshot())); }

writeFileSync(join(OUT, 'nav-snaps.json'), JSON.stringify({ halted, functions, listing, pipe, fwd, br, mem, crossing: series }));
console.log('ok', halted.message, 'Pipeline-Takte', pipe.length, 'Forwarding bei', fwd, 'Sprung bei', br, 'Speicher bei', mem, 'Bahnübergang', series.length);
