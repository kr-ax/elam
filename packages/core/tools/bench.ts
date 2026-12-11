// Geschwindigkeitstest des Emulator-Kerns.
// Nutzung (im Ordner packages/core):  node tools/bench.ts [firmware.elf]
import { readFileSync } from 'node:fs';
import { CortexM0Plus, createStm32c031Bus, loadStm32c031Elf, attachStm32c031Gpio, attachStm32c031ScbVtor, attachStm32c031Flash, attachCortexM0PlusSystem, attachStm32c031Crc } from '../src/index.ts';

const file = process.argv[2] ?? new URL('../test/fixtures/nucleo-c031c6-blink.elf', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const bus = createStm32c031Bus();
const cpu = new CortexM0Plus(bus);
attachStm32c031Gpio(bus);
attachStm32c031ScbVtor(bus, cpu);
attachStm32c031Flash(bus);
attachCortexM0PlusSystem(bus, cpu);
attachStm32c031Crc(bus);
loadStm32c031Elf(bus, new Uint8Array(readFileSync(file)));
cpu.fastForward = process.env.FF === "1";
cpu.reset();
for (let round = 1; round <= 4; round++) {
  const c0 = cpu.cycles;
  const t0 = performance.now();
  while (performance.now() - t0 < 1000) cpu.run(1000);
  const mhz = (cpu.cycles - c0) / ((performance.now() - t0) / 1000) / 1e6;
  console.log(`Runde ${round}: ${mhz.toFixed(1)} Mio. Zyklen/s  (= ${(mhz / 48).toFixed(2)}× Echtzeit bei 48 MHz)`);
}
console.log('Node', process.version, process.versions.v8);
