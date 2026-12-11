/**
 * Minimales Modell des Flash-Controllers (FLASH-Registerbereich) des STM32C031C6.
 *
 * Abgebildet ist nur FLASH_ACR (Wartezustände, Prefetch, Instruction-Cache),
 * damit Startup-/Takt-Code der HAL laufen kann. Löschen/Programmieren ist
 * NICHT implementiert: KEYR/CR/SR bleiben inaktiv (SR liest 0 = nicht busy).
 * Die Registeroffsets folgen dem Reference Manual RM0490; Reset-Werte sind
 * nicht gegen echte Hardware geprüft.
 */
import { Bus, type AccessSize, type Device } from './bus.ts';

export const STM32C031_FLASH = {
  BASE: 0x4002_2000,
  SIZE: 0x100,
  ACR: 0x00,
  KEYR: 0x08,
  OPTKEYR: 0x0c,
  SR: 0x10,
  CR: 0x14,
  /** Schreibbare ACR-Bits: LATENCY[2:0], PRFTEN(8), ICEN(9), ICRST(11), DBG_SWEN(18). */
  ACR_WRITE_MASK: 0x0004_0b07,
  ACR_RESET: 0x0000_0600,
} as const;

export interface Stm32C031FlashModel {
  readonly acr: number;
  reset(): void;
}

function laneMask(size: AccessSize): number {
  return size === 4 ? 0xffff_ffff : (1 << (size * 8)) - 1;
}

export function attachStm32c031Flash(bus: Bus): Stm32C031FlashModel {
  let acr: number = STM32C031_FLASH.ACR_RESET;
  const device: Device = {
    read(offset: number, size: AccessSize): number {
      const reg = offset & ~3;
      const word = reg === STM32C031_FLASH.ACR ? acr : 0;
      return (word >>> ((offset & 3) * 8)) & laneMask(size);
    },
    write(offset: number, size: AccessSize, value: number): void {
      if ((offset & ~3) !== STM32C031_FLASH.ACR) return;
      const shift = (offset & 3) * 8;
      const mask = (laneMask(size) << shift) >>> 0;
      const merged = ((acr & ~mask) | ((value << shift) & mask)) >>> 0;
      acr = ((merged & STM32C031_FLASH.ACR_WRITE_MASK) | (acr & ~STM32C031_FLASH.ACR_WRITE_MASK)) >>> 0;
      acr &= ~(1 << 11); // ICRST ist ein Selbstlösch-Bit
    },
  };
  bus.mapDevice('FLASH (Teilmodell: nur ACR)', STM32C031_FLASH.BASE, STM32C031_FLASH.SIZE, device);
  return {
    get acr() { return acr; },
    reset() { acr = STM32C031_FLASH.ACR_RESET; },
  };
}
