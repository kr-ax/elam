/** Minimale Abbildung des SCB-VTOR-Registers für den STM32C031C6. */
import { Bus, type AccessSize, type Device } from './bus.ts';
import type { CortexM0Plus } from './cpu.ts';

export const STM32C031_SCB_VTOR = 0xe000_ed08;
const VTOR_ALIGNMENT_MASK = 0xffff_ff80;

function maskFor(size: AccessSize): number {
  return size === 4 ? 0xffff_ffff : (1 << (size * 8)) - 1;
}

/** Hängt ausschließlich SCB->VTOR an den Bus; andere SCB-Register bleiben nicht abgebildet. */
export function attachStm32c031ScbVtor(bus: Bus, cpu: CortexM0Plus): void {
  const device: Device = {
    read(offset: number, size: AccessSize): number {
      return (cpu.vtor >>> ((offset & 3) * 8)) & maskFor(size);
    },
    write(offset: number, size: AccessSize, value: number): void {
      const shift = (offset & 3) * 8;
      const laneMask = (maskFor(size) << shift) >>> 0;
      const merged = ((cpu.vtor & ~laneMask) | ((value << shift) & laneMask)) >>> 0;
      cpu.vtor = (merged & VTOR_ALIGNMENT_MASK) >>> 0;
    },
  };
  bus.mapDevice('SCB.VTOR (Teilmodell)', STM32C031_SCB_VTOR, 4, device);
}
