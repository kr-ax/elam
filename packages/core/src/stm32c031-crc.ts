/**
 * CRC-Berechnungseinheit des STM32C031C6 (Basis 0x40023000).
 *
 * Registerfolge: DR 0x00, IDR 0x04 (8 Bit, frei nutzbar), CR 0x08, INIT 0x10, POL 0x14.
 * Unterstützt Polynomgröße 32/16/8/7, Eingabe-/Ausgabe-Bitumkehr und Zugriffe
 * mit 8/16/32 Bit. Die Taktfreigabe (RCC_AHBENR.CRCEN) wird nicht geprüft.
 */
import { Bus, type AccessSize, type Device } from './bus.ts';

export const STM32C031_CRC = { BASE: 0x4002_3000, SIZE: 0x400 } as const;

export interface Stm32C031CrcModel {
  readonly dr: number;
  reset(): void;
}

function reverseBits(value: number, width: number): number {
  let out = 0;
  for (let i = 0; i < width; i++) if ((value >>> i) & 1) out |= 1 << (width - 1 - i);
  return out >>> 0;
}

export function attachStm32c031Crc(bus: Bus): Stm32C031CrcModel {
  let crc = 0xffff_ffff;
  let init = 0xffff_ffff;
  let pol = 0x04c1_1db7;
  let cr = 0;
  let idr = 0;

  const polyWidth = (): 32 | 16 | 8 | 7 => ([32, 16, 8, 7] as const)[(cr >>> 3) & 3];
  const widthMask = (w: number): number => (w === 32 ? 0xffff_ffff : (1 << w) - 1);

  function feed(value: number, bytes: number): void {
    const w = polyWidth();
    const revIn = (cr >>> 5) & 3;
    let data = value >>> 0;
    const bits = bytes * 8;
    if (revIn === 1) {
      let r = 0;
      for (let b = 0; b < bytes; b++) r |= reverseBits((data >>> (b * 8)) & 0xff, 8) << (b * 8);
      data = r >>> 0;
    } else if (revIn === 2) {
      let r = 0;
      for (let h = 0; h < bytes / 2; h++) r |= reverseBits((data >>> (h * 16)) & 0xffff, 16) << (h * 16);
      data = bytes === 1 ? data : r >>> 0;
    } else if (revIn === 3) {
      data = bytes === 4 ? reverseBits(data, 32) : data;
    }
    // Bitseriell, höchstwertiges Bit der Eingabe zuerst (32-Bit-Wort: Byte 3 zuerst).
    const m = widthMask(w);
    const top = 1 << (w - 1);
    let reg = crc & m;
    for (let i = bits - 1; i >= 0; i--) {
      const inBit = (data >>> i) & 1;
      const fb = ((reg & top) !== 0) !== (inBit === 1);
      reg = (reg << 1) & m;
      if (fb) reg ^= pol & m;
    }
    crc = (crc & ~m) | (reg & m);
    crc >>>= 0;
  }

  function output(): number {
    const w = polyWidth();
    let v = crc & widthMask(w);
    if (cr & 0x80) v = reverseBits(v, w);
    return v >>> 0;
  }

  const device: Device = {
    read(offset: number, size: AccessSize): number {
      const reg = offset & ~3;
      let word = 0;
      if (reg === 0x00) word = output();
      else if (reg === 0x04) word = idr;
      else if (reg === 0x08) word = cr;
      else if (reg === 0x10) word = init;
      else if (reg === 0x14) word = pol;
      const v = word >>> ((offset & 3) * 8);
      return (size === 4 ? v : v & ((1 << (size * 8)) - 1)) >>> 0;
    },
    write(offset: number, size: AccessSize, value: number): void {
      const reg = offset & ~3;
      if (reg === 0x00) {
        feed(size === 4 ? value >>> 0 : value & ((1 << (size * 8)) - 1), size);
      } else if (reg === 0x04) {
        const sh = (offset & 3) * 8, m = ((size === 4 ? 0xffff_ffff : (1 << (size * 8)) - 1) << sh) >>> 0;
        idr = ((idr & ~m) | ((value << sh) & m)) >>> 0;   // RM0490 15.4.2: 32 Bit freier Speicher
      } else if (reg === 0x08) {
        cr = value & 0xf8;         // POLYSIZE (Bits 4:3), REV_IN, REV_OUT; bis 0.26.0 fehlte Bit 4 (CRC-8 und CRC-7 gingen nicht)
        if (value & 1) crc = init; // RESET lädt INIT
      } else if (reg === 0x10) {
        init = value >>> 0;
        crc = init; // INIT-Schreiben lädt DR bei Reset, vereinfacht sofort
      } else if (reg === 0x14) {
        pol = value >>> 0;
      }
    },
  };
  bus.mapDevice('CRC', STM32C031_CRC.BASE, STM32C031_CRC.SIZE, device);
  return {
    get dr() { return output(); },
    reset() { crc = init = 0xffff_ffff; pol = 0x04c1_1db7; cr = 0; idr = 0; },
  };
}
