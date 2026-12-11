/**
 * SYSCFG (System configuration controller) des STM32C031C6.
 *
 * Quelle: RM0490 Rev 6, Kapitel 9 (S. 195–214), Registerübersicht Tabelle 41.
 * Basisadresse 0x4001 0000.
 *
 * Modelliert (nur Speichern, mit Reset-Werten und Maskierung reservierter Bits):
 * - CFGR1 (0x00): MEM_MODE[1:0], PA11_RMP, PA12_RMP, IR_POL, IR_MOD[1:0], I2C_Fm+-Bits.
 *   Reset 0 (Boot aus Hauptflash).
 * - CFGR2 (0x18): LOCKUP_LOCK (Bit 0; nur per Software setzbar, nur durch Reset löschbar).
 * - CFGR3 (0x3C): PINMUXn. RM0490 nennt für den STM32C031xx keine Bedingung – die Felder sind
 *   dort reserviert und bleiben 0 (Schreiben ignoriert).
 * - ITLINE0…ITLINE31 (0x80–0xFC): nur lesbar, der Simulator liefert 0.
 *
 * Bewusst NICHT modelliert (Bits werden gespeichert, haben aber keine Wirkung):
 * MEM_MODE-Umschaltung, PA11_RMP/PA12_RMP (Pin-Umleitung), IR-Modulation, Fm+-Treiber,
 * LOCKUP→TIM-Break. `unmodelledEffects()` listet gesetzte Bits dieser Art als Klartext.
 *
 * Takt: Zugriff setzt SYSCFGEN (RCC_APBENR2 bei 0x40, Bit 0) voraus. Bei gestopptem Takt gilt wie
 * bei den GPIO-Ports die Annahme: Lesen 0, Schreiben ignoriert (RM0490 spezifiziert es nicht).
 */
import { Bus, type AccessSize, type Device } from './bus.ts';

export const STM32C031_SYSCFG = {
  BASE: 0x4001_0000,
  SIZE: 0x100,
  CFGR1: 0x00,
  CFGR2: 0x18,
  CFGR3: 0x3c,
  RCC_APBENR2: 0x40,
  RCC_SYSCFGEN: 1 << 0,
} as const;

/** Beschreibbare Bits in CFGR1 (I2C2_FMP, Bit 21, ist beim C031 reserviert). */
const CFGR1_MASK = 0x01df_00fb;
const CFGR2_MASK = 0x0000_0001;

const BITS = {
  MEM_MODE: 0b11,
  PA11_RMP: 1 << 3,
  PA12_RMP: 1 << 4,
  IR: 0b111 << 5,
  FMP_ANY: 0x01df_0000,
} as const;

export interface Stm32C031SyscfgModel {
  readonly cfgr1: number;
  readonly cfgr2: number;
  readonly cfgr3: number;
  /** PA11_RMP gesetzt (PA11 soll PA9 tragen). Wirkt im Simulator nicht. */
  readonly pa11Remapped: boolean;
  readonly pa12Remapped: boolean;
  unmodelledEffects(): string[];
  reset(): void;
}

/** Zugriff auf gespeicherte RCC-Register (liefert z. B. das GPIO-Modell). */
export interface RccClockSource {
  rccRegister(offset: number): number;
}

const laneMask = (size: AccessSize): number => (size === 4 ? 0xffff_ffff : (1 << (size * 8)) - 1);

function mergeLane(word: number, offset: number, size: AccessSize, value: number): number {
  const shift = (offset & 3) * 8;
  const mask = (laneMask(size) << shift) >>> 0;
  return ((word & ~mask) | ((value << shift) & mask)) >>> 0;
}

export function attachStm32c031Syscfg(bus: Bus, rcc: RccClockSource): Stm32C031SyscfgModel {
  let cfgr1 = 0;
  let cfgr2 = 0;
  const cfgr3 = 0;
  const clockOn = (): boolean => (rcc.rccRegister(STM32C031_SYSCFG.RCC_APBENR2) & STM32C031_SYSCFG.RCC_SYSCFGEN) !== 0;

  const device: Device = {
    read(offset: number, size: AccessSize): number {
      if (!clockOn()) return 0;
      const reg = offset & ~3;
      let word = 0;
      if (reg === STM32C031_SYSCFG.CFGR1) word = cfgr1;
      else if (reg === STM32C031_SYSCFG.CFGR2) word = cfgr2;
      else if (reg === STM32C031_SYSCFG.CFGR3) word = cfgr3;
      return ((word >>> ((offset & 3) * 8)) & laneMask(size)) >>> 0;
    },
    write(offset: number, size: AccessSize, value: number): void {
      if (!clockOn()) return;
      const reg = offset & ~3;
      if (reg === STM32C031_SYSCFG.CFGR1) cfgr1 = mergeLane(cfgr1, offset, size, value) & CFGR1_MASK;
      else if (reg === STM32C031_SYSCFG.CFGR2) cfgr2 = (cfgr2 | (mergeLane(0, offset, size, value) & CFGR2_MASK)) >>> 0;
    },
  };
  bus.mapDevice('SYSCFG (Teilmodell)', STM32C031_SYSCFG.BASE, STM32C031_SYSCFG.SIZE, device);

  return {
    get cfgr1(): number { return cfgr1; },
    get cfgr2(): number { return cfgr2; },
    get cfgr3(): number { return cfgr3; },
    get pa11Remapped(): boolean { return (cfgr1 & BITS.PA11_RMP) !== 0; },
    get pa12Remapped(): boolean { return (cfgr1 & BITS.PA12_RMP) !== 0; },
    unmodelledEffects(): string[] {
      const out: string[] = [];
      if (cfgr1 & BITS.PA11_RMP) out.push('PA11_RMP: PA11 würde PA9 tragen (nicht modelliert)');
      if (cfgr1 & BITS.PA12_RMP) out.push('PA12_RMP: PA12 würde PA10 tragen (nicht modelliert)');
      if (cfgr1 & BITS.MEM_MODE) out.push('MEM_MODE ≠ 0: Speicher bei 0x0000 0000 wird nicht umgeschaltet (nicht modelliert)');
      if (cfgr1 & BITS.IR) out.push('IR-Modulation (nicht modelliert)');
      if (cfgr1 & BITS.FMP_ANY) out.push('I²C-Fm+-Treiber (nicht modelliert)');
      if (cfgr2 & 1) out.push('LOCKUP_LOCK: LOCKUP→Timer-Break (nicht modelliert)');
      return out;
    },
    reset(): void {
      cfgr1 = 0;
      cfgr2 = 0;
    },
  };
}
