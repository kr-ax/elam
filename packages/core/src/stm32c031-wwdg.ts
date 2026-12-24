/**
 * Fenster-Watchdog (WWDG) des STM32C031C6 (RM0490 Kapitel 23, seit 0.31.0).
 *
 * - Der 7-Bit-Zähler T läuft mit PCLK / (4096 · 2^WDGTB) abwärts, auch bevor der Watchdog mit WDGA eingeschaltet ist. Der Vorteiler läuft
 *   frei: Die erste Stufe nach dem Schreiben von CR ist darum kürzer als eine ganze.
 * - Reset beim Schritt von 0x40 auf 0x3F, beim Schreiben von T mit T6 = 0 und beim Nachladen, solange T > W ist.
 * - Bei T = 0x40 setzt der Baustein EWIF (IRQ 0, wenn EWI gesetzt ist).
 * - Ohne Takt (RCC_APBENR1, WWDGEN) liest das Programm 0 und schreibt ins Leere. In Stop steht der Zähler (`now` steht dann).
 *
 * Nicht modelliert: Start über Option Bytes (WWDG_SW), Anhalten im Debugger.
 *
 * Ereignisse (Regel in bus.ts): T = 0x40 und Reset, siehe `due`. CR ist nicht `quietRead`, weil T mitläuft.
 */
import { Bus, type AccessSize, type Device } from './bus.ts';

export const STM32C031_WWDG = { BASE: 0x4000_2c00, CR: 0x00, CFR: 0x04, SR: 0x08, IRQ: 0, RCC_BIT: 11 } as const;

export interface WwdgOptions {
  /** Takt der Peripherie (steht in Stop) */
  now: () => number;
  rcc: (offset: number) => number;
  raise: (irq: number) => void;
  onReset: () => void;
  wake?: () => void;
}
export interface Stm32C031WwdgModel {
  readonly running: boolean;
  /** Pegelleitung zum NVIC */
  readonly irqLine: boolean;
  readonly due: number;
  tick(): void;
  ticksToNextEvent(): number;
  reset(): void;
}

export function attachStm32c031Wwdg(bus: Bus, opts: WwdgOptions): Stm32C031WwdgModel {
  const R = STM32C031_WWDG;
  let on = false, t = 0x7f, at = 0, cfr = 0x7f, ewif = false, ewiDone = false;   // T = t zur Vorteiler-Stufe `at`
  const step = (): number => 4096 << ((cfr >>> 11) & 7);
  const stage = (n = opts.now()): number => Math.floor(n / step());
  const counter = (): number => (t - (stage() - at)) & 0x7f;
  const clocked = (): boolean => ((opts.rcc(0x3c) >>> R.RCC_BIT) & 1) !== 0;
  /** Takt, zu dem T den Wert v erreicht */
  const when = (v: number): number => (at + (t - v)) * step();
  const due = (): number => (!on ? Infinity : ewiDone ? when(0x3f) : when(0x40));

  const dev: Device = {
    read(offset, size) {
      if (!clocked()) return 0;
      const reg = offset & ~3, w = reg === R.CR ? (on ? 0x80 : 0) | counter() : reg === R.CFR ? cfr : reg === R.SR ? (ewif ? 1 : 0) : 0;
      return (w >>> ((offset & 3) * 8)) & (size === 4 ? 0xffff_ffff : (1 << (size * 8)) - 1);
    },
    write(offset, _size: AccessSize, v) {
      if (!clocked() || offset & 3) return;
      if (offset === R.CR) {
        const early = on && counter() > (cfr & 0x7f);
        if (v & 0x80) on = true;
        t = v & 0x7f; at = stage(); ewiDone = false;
        if (on && (early || t < 0x40)) opts.onReset();
      } else if (offset === R.CFR) {
        const c = counter();
        cfr = (v & 0x3a7f) | (cfr & 0x200);      // EWI lässt sich nicht mehr löschen
        t = c; at = stage();
        if (ewif && cfr & 0x200) opts.raise(R.IRQ);
      } else if (offset === R.SR) { if (!(v & 1)) ewif = false; }
      opts.wake?.();
    },
  };
  bus.mapDevice('WWDG', R.BASE, 0x400, dev);

  return {
    get running() { return on; },
    get irqLine() { return ewif && (cfr & 0x200) !== 0; },
    get due() { return due(); },
    tick() {
      const n = opts.now();
      if (on && !ewiDone && n >= when(0x40)) { ewiDone = ewif = true; bus.activity++; if (cfr & 0x200) opts.raise(R.IRQ); }
      if (on && n >= when(0x3f)) opts.onReset();
    },
    ticksToNextEvent: () => { const d = due(); return d === Infinity ? Infinity : Math.max(0, d - opts.now()); },
    reset() { on = ewif = ewiDone = false; t = cfr = 0x7f; at = stage(); },
  };
}
