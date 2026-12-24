/**
 * System Control Block des Cortex-M0+ (PM0223 4.3): CPUID, ICSR, VTOR, AIRCR, SCR, CCR (bis 0.29.0 nur VTOR).
 * SHPR2/3 liegen in stm32c031-system.ts.
 *
 * - ICSR: PendSV, SysTick und NMI anmelden und abmelden, VECTACTIVE, VECTPENDING, ISRPENDING.
 * - AIRCR: SYSRESETREQ mit Schlüssel 0x05FA meldet einen Neustart (`onSystemReset`), z. B. aus `NVIC_SystemReset()`.
 * - SCR: SLEEPONEXIT und SLEEPDEEP wirken (`cpu.sleepOnExit`, `cpu.sleepDeep`; seit 0.31.0 führt SLEEPDEEP in Stop, Standby oder
 *   Shutdown, siehe stm32c031-pwr.ts). SEVONPEND wird nur gespeichert.
 */
import { Bus, type AccessSize, type Device } from './bus.ts';
import { EXC_NMI, EXC_PENDSV, EXC_SYSTICK, type CortexM0Plus } from './cpu.ts';

export const STM32C031_SCB_VTOR = 0xe000_ed08;
const VTOR_ALIGNMENT_MASK = 0xffff_ff80;
const CPUID = 0x410c_c601;                      // Cortex-M0+ r0p1
const CCR = 0x0000_0208;                        // STKALIGN, UNALIGN_TRP: fest

const maskFor = (size: AccessSize): number => (size === 4 ? 0xffff_ffff : (1 << (size * 8)) - 1);
const lane = (w: number, offset: number, size: AccessSize): number => (w >>> ((offset & 3) * 8)) & maskFor(size);

/** Hängt SCB->VTOR an den Bus, mit `onSystemReset` auch die übrigen Register. */
export function attachStm32c031ScbVtor(bus: Bus, cpu: CortexM0Plus, onSystemReset?: () => void): { reset(): void } {
  let scr = 0;
  const vtor: Device = {
    read: (offset, size) => lane(cpu.vtor, offset, size),
    write(offset, size, value) {
      const shift = (offset & 3) * 8;
      const laneMask = (maskFor(size) << shift) >>> 0;
      const merged = ((cpu.vtor & ~laneMask) | ((value << shift) & laneMask)) >>> 0;
      cpu.vtor = (merged & VTOR_ALIGNMENT_MASK) >>> 0;
    },
  };
  bus.mapDevice('SCB.VTOR', STM32C031_SCB_VTOR, 4, vtor);
  if (onSystemReset) {
    const icsr = (): number => {
      let next = 0, best = Infinity, irq = false;
      for (const e of cpu.pending) {
        const p = cpu.priorityOf(e);
        if (p < best || (p === best && e < next)) { best = p; next = e; }
        if (e >= 16) irq = true;
      }
      return ((cpu.pending.has(EXC_NMI) ? 0x8000_0000 : 0) | (cpu.pending.has(EXC_PENDSV) ? 1 << 28 : 0) | (cpu.pending.has(EXC_SYSTICK) ? 1 << 26 : 0)
        | (irq ? 1 << 22 : 0) | (next << 12) | cpu.ipsr) >>> 0;
    };
    bus.mapDevice('SCB (CPUID, ICSR)', 0xe000_ed00, 8, {
      read: (offset, size) => lane(offset < 4 ? CPUID : icsr(), offset, size),
      write(offset, size, value) {
        if (offset < 4) return;
        const v = ((value & maskFor(size)) << ((offset & 3) * 8)) >>> 0;
        if (v & 0x8000_0000) cpu.pend(EXC_NMI);
        if (v & (1 << 28)) cpu.pend(EXC_PENDSV); else if (v & (1 << 27)) cpu.unpend(EXC_PENDSV);
        if (v & (1 << 26)) cpu.pend(EXC_SYSTICK); else if (v & (1 << 25)) cpu.unpend(EXC_SYSTICK);
      },
    });
    bus.mapDevice('SCB (AIRCR, SCR, CCR)', 0xe000_ed0c, 12, {
      read: (offset, size) => lane(offset < 4 ? 0xfa05_0000 : offset < 8 ? scr : CCR, offset, size),
      write(offset, size, value) {
        if (offset === 0) { if (size === 4 && value >>> 16 === 0x05fa && value & 4) onSystemReset(); }
        else if (offset === 4) { scr = value & 0x16; cpu.sleepOnExit = (scr & 2) !== 0; cpu.sleepDeep = (scr & 4) !== 0; }
      },
    });
  }
  return { reset() { scr = 0; cpu.vtor = 0; cpu.sleepOnExit = cpu.sleepDeep = false; } };
}
