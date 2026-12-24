/**
 * Energieverwaltung (PWR) des STM32C031C6 (RM0490 Kapitel 5, seit 0.31.0): Register, Weck-Pins und Merker für Stop, Standby und Shutdown.
 * Das Schlafen selbst steuert der Simulator (`simulator.ts`), weil dabei fast alle Bausteine stehen bleiben.
 *
 * - CR1.LPMS wählt die Betriebsart: 000 Stop, 011 Standby, 1xx Shutdown.
 * - CR3 (EWUP, APC), CR4 (WP), SR1 (SBF, WUF), PUCRx/PDCRx und BKPxR überstehen Standby.
 * - WUFx setzt sich bei der eingestellten Flanke, auch wenn der Pegel beim Freigeben schon anliegt (Hinweis der HAL zu EWUPx).
 * - Ohne Takt (RCC_APBENR1, PWREN) liest das Programm 0 und schreibt ins Leere.
 *
 * Nicht modelliert: Stromverbrauch, Aufwachzeit, Abschalten des Flash (FPD_x), interne Weckleitung (EIWUL wird gespeichert).
 */
import { Bus, type AccessSize, type Device } from './bus.ts';
import type { GpioPortName } from './stm32c031-gpio.ts';

export const STM32C031_PWR = { BASE: 0x4000_7000, CR1: 0x00, CR3: 0x08, CR4: 0x0c, SR1: 0x10, SR2: 0x14, SCR: 0x18, PUCRA: 0x20, BKP0R: 0x70, RCC_BIT: 28 } as const;
/** Weck-Pins (Datenblatt, Tabelle der Pins): [Bit in CR3/CR4/SR1, Port, Pin] */
export const WAKEUP_PINS: ReadonlyArray<readonly [number, GpioPortName, number]> = [[0, 'A', 0], [1, 'C', 13], [2, 'B', 6], [3, 'A', 2], [5, 'B', 5]];
export type LowPowerMode = 'stop' | 'standby' | 'shutdown';

export interface PwrOptions {
  rcc: (offset: number) => number;
  /** Pegel am Pad, auch bei analogem Pin; null = offen */
  padLevel: (port: GpioPortName, pin: number) => boolean | null;
  /** Ein Weck-Pin hat sein Merkbit gesetzt */
  onWakeup: () => void;
}
export interface Stm32C031PwrModel {
  readonly mode: LowPowerMode;
  /** Ein Merkbit WUFx ist gesetzt: Standby und Shutdown beginnen dann nicht */
  readonly wakeupPending: boolean;
  /** Pull-ups und Pull-downs, die im Standby gelten (APC gesetzt), je Port [up, down] */
  pulls(port: GpioPortName): readonly [number, number];
  setStandbyFlag(): void;
  pinChanged(port: GpioPortName, pin: number, level: boolean): void;
  /** Ende von Standby: nur CR1 zurück; sonst alles außer SBF, beim Ende von Shutdown auch SBF */
  reset(kind?: 'standby' | 'shutdown'): void;
}

const PORT_INDEX: Readonly<Record<GpioPortName, number>> = { A: 0, B: 1, C: 2, D: 3, F: 5 };

export function attachStm32c031Pwr(bus: Bus, opts: PwrOptions): Stm32C031PwrModel {
  const R = STM32C031_PWR;
  let cr1 = 0x208, cr3 = 0x8000, cr4 = 0, sr1 = 0;
  const pulls = new Uint16Array(12), bkp = new Uint16Array(4);
  const clocked = (): boolean => ((opts.rcc(0x3c) >>> R.RCC_BIT) & 1) !== 0;
  const active = (bit: number, level: boolean): boolean => ((cr3 >>> bit) & 1) !== 0 && level === (((cr4 >>> bit) & 1) === 0);
  const pullReg = (reg: number): number => (reg >= R.PUCRA && reg < R.PUCRA + 48 && reg !== 0x40 && reg !== 0x44 ? (reg - R.PUCRA) >> 2 : -1);

  const readReg = (reg: number): number => {
    if (pullReg(reg) >= 0) return pulls[pullReg(reg)]!;
    if (reg >= R.BKP0R && reg < R.BKP0R + 16) return bkp[(reg - R.BKP0R) >> 2]!;
    return reg === R.CR1 ? cr1 : reg === R.CR3 ? cr3 : reg === R.CR4 ? cr4 : reg === R.SR1 ? sr1 : reg === R.SR2 ? 0x80 : 0;   // Flash immer bereit
  };
  const dev: Device = {
    quietRead: () => true,                      // SR1 ändert sich nur mit einer Pin-Flanke, die zählt als Aktivität
    read: (offset, size) => (clocked() ? (readReg(offset & ~3) >>> ((offset & 3) * 8)) & (size === 4 ? 0xffff_ffff : (1 << (size * 8)) - 1) : 0),
    write(offset, size: AccessSize, value) {
      if (!clocked()) return;
      const reg = offset & ~3, sh = (offset & 3) * 8, m = ((size === 4 ? 0xffff_ffff : (1 << (size * 8)) - 1) << sh) >>> 0;
      const v = ((readReg(reg) & ~m) | ((value << sh) & m)) >>> 0;
      if (pullReg(reg) >= 0) pulls[pullReg(reg)] = v;
      else if (reg >= R.BKP0R && reg < R.BKP0R + 16) bkp[(reg - R.BKP0R) >> 2] = v;
      else if (reg === R.CR1) cr1 = (v & 0x2f) | 0x200;
      else if (reg === R.CR3 || reg === R.CR4) {
        const level = (p: GpioPortName, n: number): boolean => opts.padLevel(p, n) ?? (cr3 & 0x400 ? (pulls[2 * PORT_INDEX[p]]! >>> n) & 1 : 0) !== 0;
        const before = WAKEUP_PINS.map(([b, p, n]) => active(b, level(p, n)));
        if (reg === R.CR3) cr3 = v & 0x842f; else cr4 = v & 0x2f;
        WAKEUP_PINS.forEach(([b, p, n], i) => { if (!before[i] && active(b, level(p, n))) sr1 |= 1 << b; });
      } else if (reg === R.SCR) sr1 &= ~(((value << sh) & m) & 0x12f);
    },
  };
  bus.mapDevice('PWR', R.BASE, 0x400, dev);

  return {
    get mode() { const m = cr1 & 7; return m & 4 ? 'shutdown' : m === 3 ? 'standby' : 'stop'; },
    get wakeupPending() { return (sr1 & 0x2f) !== 0; },
    pulls: (port) => (cr3 & 0x400 ? [pulls[2 * PORT_INDEX[port]]!, pulls[2 * PORT_INDEX[port] + 1]!] : [0, 0]),
    setStandbyFlag() { sr1 |= 0x100; },
    pinChanged(port, pin, level) {
      for (const [b, p, n] of WAKEUP_PINS) if (p === port && n === pin && active(b, level)) { sr1 |= 1 << b; bus.activity++; opts.onWakeup(); }
    },
    reset(kind) {
      cr1 = 0x208;
      if (kind === 'standby') return;
      cr3 = 0x8000; cr4 = 0; sr1 &= kind === 'shutdown' ? 0x2f : 0x100;
      pulls.fill(0);
      if (kind === 'shutdown') bkp.fill(0);
    },
  };
}
