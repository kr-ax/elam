// Nutzung: node tools/run_elf.ts firmware.elf [maxSteps]
import { readFileSync } from 'node:fs';
import { CortexM0Plus, createStm32c031Bus, loadStm32c031Elf, attachStm32c031Gpio, attachStm32c031ScbVtor, attachStm32c031Flash, attachCortexM0PlusSystem, attachStm32c031Crc, attachStm32c031Syscfg } from '../src/index.ts';

const file = process.argv[2];
const max = Number(process.argv[3] ?? 200000);
const bus = createStm32c031Bus();
const cpu = new CortexM0Plus(bus);
const cpuRef = cpu;
const gpio = attachStm32c031Gpio(bus, { now: () => cpuRef.cycles });
attachStm32c031ScbVtor(bus, cpu);
attachStm32c031Flash(bus);
attachCortexM0PlusSystem(bus, cpu);
attachStm32c031Crc(bus);
const syscfg = attachStm32c031Syscfg(bus, gpio);
const info = loadStm32c031Elf(bus, new Uint8Array(readFileSync(file)));
console.log('ELF geladen, Entry:', (info as any).entry?.toString(16));
const seen = new Set<string>();
const b: any = bus;
const orig = b.find.bind(b);
b.find = (addr: number, size: number) => {
  try { return orig(addr, size); } catch (e) {
    const k = (addr >>> 0).toString(16);
    if (!seen.has(k)) { seen.add(k); console.log('Nicht abgebildeter Zugriff: 0x' + k.padStart(8, '0'), 'PC=0x' + cpu.snapshot().pc.toString(16)); }
    throw e;
  }
};
cpu.reset();
syscfg.reset();
const r = cpu.run(max);
const s = cpu.snapshot();
console.log('Ergebnis:', r, 'PC=0x' + s.pc.toString(16), 'IPSR=', cpu.ipsr, 'LED PA5:', gpio.ledOn);
