/**
 * Minimale Cortex-M0+-Systemperipherie: SysTick, NVIC und SCB->SHPR2/3.
 *
 * Vereinfachungen:
 * - SysTick zählt mit den verbrauchten CPU-Zyklen herunter (die Zyklenwerte der CPU sind Näherungen): CLKSOURCE = 1
 *   jeden Takt, CLKSOURCE = 0 jeden achten (HCLK/8, RM0490 6.2 und PM0223 4.4.1; seit 0.27.0, vorher nicht unterschieden).
 * - NVIC: nur 32 IRQs, ISER/ICER/ISPR/ICPR/IPR. Ein Peripheriemodell löst
 *   über `raise(irq)` eine Unterbrechung aus; sie wird nur gepended, wenn aktiviert.
 *   Wird ein anstehender IRQ gesperrt (ICER), läuft er nicht an, bleibt aber gemerkt (seit 0.27.0).
 * - Pegelleitungen (seit 0.27.0): `level(irq, aktiv)` meldet die Leitung eines Peripheriemodells an. Ist sie nach dem
 *   Ende des Handlers noch aktiv, steht der IRQ sofort wieder an – wie in der Hardware (z. B. I2C: RXNE und TC zugleich).
 * - SysTick: Periode = LOAD + 1 Takte, das Nachladen nach dem Erreichen von 0 kostet einen Takt (seit 0.27.0 genau).
 * - Es werden nur die oberen 2 Prioritätsbits gespeichert (wie beim Cortex-M0+).
 */
import { Bus, type AccessSize, type Device } from './bus.ts';
import type { CortexM0Plus } from './cpu.ts';
import { EXC_SVCALL, EXC_PENDSV, EXC_SYSTICK, EXC_IRQ_BASE } from './cpu.ts';

export const CORTEX_M0P_SYSTEM = {
  SYSTICK_BASE: 0xe000_e010,
  NVIC_BASE: 0xe000_e100,
  NVIC_SIZE: 0x400,
  SHPR_BASE: 0xe000_ed1c,
} as const;

export interface CortexM0PlusSystemModel {
  /** Aktivierte IRQs (Bitmaske, Bit n = IRQ n). */
  readonly irqEnabled: number;
  /** Peripherie meldet IRQ n (0..31). Wird nur wirksam, wenn der IRQ aktiviert ist. */
  raise(irq: number): void;
  /** Pegelleitung eines IRQ: `active()` sagt, ob die Peripherie ihn gerade noch anfordert (seit 0.27.0). */
  level(irq: number, active: () => boolean): void;
  reset(): void;
}

const lane = (size: AccessSize): number => (size === 4 ? 0xffff_ffff : (1 << (size * 8)) - 1);
const rd = (w: number, off: number, size: AccessSize): number => (w >>> ((off & 3) * 8)) & lane(size);
function wr(w: number, off: number, size: AccessSize, v: number): number {
  const sh = (off & 3) * 8;
  const m = (lane(size) << sh) >>> 0;
  return ((w & ~m) | ((v << sh) & m)) >>> 0;
}

export function attachCortexM0PlusSystem(bus: Bus, cpu: CortexM0Plus): CortexM0PlusSystemModel {
  // ---- SysTick
  let ctrl = 0;
  let load = 0;
  let val = 0;
  let countFlag = false;
  let pre = 0;                                   // CLKSOURCE = 0: Takte seit dem letzten Zählschritt (0 … 7)

  const systick: Device = {
    read(offset, size) {
      const reg = offset & ~3;
      let w = 0;
      if (reg === 0x0) {
        w = (ctrl & 0b111) | (countFlag ? 1 << 16 : 0);
        countFlag = false;
      } else if (reg === 0x4) w = load;
      else if (reg === 0x8) w = val;
      else if (reg === 0xc) w = 0x4000_03e8; // SKEW = 1, TENMS = 1000 (RM0490 13.2)
      return rd(w, offset, size);
    },
    write(offset, size, value) {
      const reg = offset & ~3;
      if (reg === 0x0) ctrl = wr(ctrl, offset, size, value) & 0b111;
      else if (reg === 0x4) load = wr(load, offset, size, value) & 0xff_ffff;
      else if (reg === 0x8) {
        val = 0;
        countFlag = false;
      }
    },
  };
  bus.mapDevice('SysTick', CORTEX_M0P_SYSTEM.SYSTICK_BASE, 0x10, systick);

  cpu.tickers.push((cycles: number) => {
    if ((ctrl & 1) === 0 || cpu.deepSleep) return;     // in Stop und Standby steht der Takt (seit 0.31.0)
    if (cycles < val && ctrl & 4) { val -= cycles; return; }     // der häufigste Fall
    let left = cycles;
    if ((ctrl & 4) === 0) { const n = pre + cycles; left = Math.floor(n / 8); pre = n % 8; }
    if (left < val) { val -= left; return; }
    // Erreicht die 0, danach volle Perioden aus LOAD + 1 Takten (Nachladen: ein Takt). Ausgerechnet statt gezählt (seit 0.31.1):
    // Schläft das Programm ohne Tick-Interrupt bis zu einem RTC-Alarm in Wochen, waren das Milliarden Perioden.
    let zero = val > 0;
    left -= val;
    val = 0;
    if (load > 0) {
      if (left > load) { zero = true; left %= load + 1; }
      if (left > 0) val = load - (left - 1);
    }
    if (zero) { countFlag = true; if (ctrl & 2) cpu.pend(EXC_SYSTICK); }
  });

  cpu.eventSources.push(() => {
    if (cpu.deepSleep || (ctrl & 3) !== 3 || (val === 0 && load === 0)) return Infinity;
    const n = val !== 0 ? val : load + 1;
    return ctrl & 4 ? n : 8 * n - pre;
  });

  // ---- NVIC
  let enabled = 0;
  /** Nur für gesperrte IRQs: die Anforderung bleibt gemerkt und wird beim Freigeben (ISER) wirksam. */
  let latched = 0;
  /** Pending-Maske für ISPR/ICPR-Lesen: gemerkte (gesperrte) IRQs plus die in der CPU anstehenden. */
  const pendingMask = (): number => {
    let m = latched;
    for (let i = 0; i < 32; i++) if (cpu.pending.has(EXC_IRQ_BASE + i)) m |= 1 << i;
    return m >>> 0;
  };
  const request = (i: number): void => {
    if ((enabled >>> i) & 1) cpu.pend(EXC_IRQ_BASE + i);
    else latched = (latched | (1 << i)) >>> 0;
  };
  /** Pegelleitungen der Peripherie: nach dem Ende des Handlers (und nach ICPR) zählt der Zustand der Leitung. */
  const lines: Array<(() => boolean) | undefined> = [];
  cpu.onExceptionReturn = (exc) => {
    const i = exc - EXC_IRQ_BASE;
    if (i >= 0 && lines[i]?.()) request(i);
  };
  const iprBytes = new Uint8Array(32);
  const syncPriorities = (): void => {
    for (let i = 0; i < 32; i++) cpu.priorities.set(EXC_IRQ_BASE + i, iprBytes[i]);
  };

  const nvic: Device = {
    read(offset, size) {
      const reg = offset & ~3;
      if (reg === 0x000 || reg === 0x080) return rd(enabled, offset, size);
      if (reg === 0x100 || reg === 0x180) return rd(pendingMask(), offset, size);
      if (reg >= 0x300 && reg < 0x320) {
        const i = reg - 0x300;
        const w = (iprBytes[i] | (iprBytes[i + 1] << 8) | (iprBytes[i + 2] << 16) | (iprBytes[i + 3] << 24)) >>> 0;
        return rd(w, offset, size);
      }
      return 0;
    },
    write(offset, size, value) {
      const reg = offset & ~3;
      const v = wr(0, offset, size, value);
      if (reg === 0x000) {
        enabled = (enabled | v) >>> 0;
        // Eine bereits gemerkte Anforderung wird mit der Freigabe wirksam (wie die Hardware).
        for (let i = 0; i < 32; i++) if ((v >>> i) & 1 && (latched >>> i) & 1) cpu.pend(EXC_IRQ_BASE + i);
        latched = (latched & ~v) >>> 0;
      } else if (reg === 0x080) {
        enabled = (enabled & ~v) >>> 0;
        // Ein schon anstehender IRQ wird durch das Sperren nicht ausgeführt, bleibt aber gemerkt (ISPR) bis zur Freigabe.
        for (let i = 0; i < 32; i++) if ((v >>> i) & 1 && cpu.pending.has(EXC_IRQ_BASE + i)) { cpu.unpend(EXC_IRQ_BASE + i); latched = (latched | (1 << i)) >>> 0; }
      }
      else if (reg === 0x100) {
        for (let i = 0; i < 32; i++) if ((v >>> i) & 1) request(i);
      } else if (reg === 0x180) {
        latched = (latched & ~v) >>> 0;
        for (let i = 0; i < 32; i++) if ((v >>> i) & 1) { cpu.unpend(EXC_IRQ_BASE + i); if (lines[i]?.()) request(i); }
      } else if (reg >= 0x300 && reg < 0x320) {
        const i = reg - 0x300;
        const sh = (offset & 3) * 8;
        const bytes = size === 4 ? 4 : size;
        for (let b = 0; b < bytes; b++) iprBytes[i + (sh >> 3) + b] = ((value >>> (b * 8)) & 0xff) & 0xc0;
        syncPriorities();
      }
    },
  };
  bus.mapDevice('NVIC (Teilmodell)', CORTEX_M0P_SYSTEM.NVIC_BASE, 0x400, nvic);

  // ---- SHPR2 (SVCall) und SHPR3 (PendSV, SysTick)
  const shpr = new Uint32Array(2);
  const shprDev: Device = {
    read(offset, size) {
      return rd(shpr[(offset >> 2) & 1], offset, size);
    },
    write(offset, size, value) {
      const i = (offset >> 2) & 1;
      shpr[i] = wr(shpr[i], offset, size, value) & (i === 0 ? 0xc000_0000 : 0xc0c0_0000);
      cpu.priorities.set(EXC_SVCALL, shpr[0] >>> 24);
      cpu.priorities.set(EXC_PENDSV, (shpr[1] >>> 16) & 0xff);
      cpu.priorities.set(EXC_SYSTICK, shpr[1] >>> 24);
    },
  };
  bus.mapDevice('SCB.SHPR2/3', CORTEX_M0P_SYSTEM.SHPR_BASE, 8, shprDev);

  return {
    get irqEnabled() { return enabled; },
    raise(irq: number) {
      request(irq);
    },
    level(irq: number, active: () => boolean) {
      lines[irq] = active;
    },
    reset() {
      ctrl = load = val = pre = 0;
      countFlag = false;
      enabled = latched = 0;
      iprBytes.fill(0);
      shpr.fill(0);
      syncPriorities();
      for (const e of [EXC_SVCALL, EXC_PENDSV, EXC_SYSTICK]) cpu.priorities.set(e, 0);
    },
  };
}
