// Zufällige Programme aus tools/gen_folgen.py gegen den Machinula-Kern: Register, Flags, PC und RAM nach dem ganzen Programm (seit 0.31.1).
// Jedes Programm läuft dreimal: Schritt für Schritt, mit run() und mit Überspringen. Alle drei müssen gleich sein, auch in den Takten.
// Aufruf: siehe gen_folgen.py
import { readFileSync } from 'node:fs';
import { crc32 } from 'node:zlib';
import { createStm32c031Bus, CortexM0Plus } from '../src/index.ts';
const zeilen = readFileSync(process.argv[2]!, 'utf8').trim().split('\n').map((z) => JSON.parse(z));
const kopf = zeilen.shift(), FL = 0x0800_0000, RAM = 0x2000_0000, CODE = FL + 0x1000;
const hex = (s: string): Uint8Array => Uint8Array.from(Buffer.from(s, 'hex'));
const flash = hex(kopf.flash), ram = hex(kopf.ram);
let falsch = 0, befehle = 0;
const bus = createStm32c031Bus();
for (const [i, z] of zeilen.entries()) {
  const erg: string[] = [];
  for (const art of ['step', 'run', 'ff']) {
    const cpu = new CortexM0Plus(bus);
    bus.load(FL, flash); bus.load(CODE, hex(z.c)); bus.load(RAM, ram);
    cpu.r.set(z.r); cpu.r[13] = z.sp; cpu.r[14] = z.lr; cpu.pc = CODE;
    cpu.n = !!(z.f & 8); cpu.z = !!(z.f & 4); cpu.c = !!(z.f & 2); cpu.v = !!(z.f & 1);
    cpu.fastForward = art === 'ff';
    let naechstes = 700; cpu.tickers.push(() => { while (cpu.cycles >= naechstes) naechstes += 700; }); cpu.eventSources.push(() => naechstes - cpu.cycles);
    const ende = CODE + 2 * z.e;
    let n = 0;
    while (cpu.pc !== ende && n < 30000 && !cpu.halted && !cpu.active.length) { if (art === 'step') cpu.step(); else cpu.run(1); n++; }
    if (art === 'step') befehle += n;
    const m = new Uint8Array(0x3000); for (let k = 0; k < m.length; k++) m[k] = bus.peek8(RAM + k);
    const x = [...cpu.r.subarray(0, 15), cpu.pc, (cpu.n ? 8 : 0) | (cpu.z ? 4 : 0) | (cpu.c ? 2 : 0) | (cpu.v ? 1 : 0), crc32(m)];
    const soll = [...z.x, z.m];
    if (x.some((v, k) => v !== soll[k])) { if (falsch++ < 10) console.log(`Programm ${i} (${art}): `, x.map((v, k) => (v === soll[k] ? '' : `#${k}: ${v.toString(16)} statt ${soll[k].toString(16)}`)).filter(Boolean).join(', ')); }
    erg.push(String(cpu.cycles));
  }
  if (new Set(erg).size > 1) { if (falsch++ < 10) console.log(`Programm ${i}: Takte verschieden`, erg); }
}
console.log(`${zeilen.length} Programme, ${befehle} Befehle, ${falsch} Abweichungen`);
process.exit(falsch ? 1 : 0);
