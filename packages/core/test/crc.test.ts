// CRC-Einheit (seit 0.27.0): zlib als zweite Rechnung, Bitumkehr der Eingabe nach RM0490 Kapitel 15.3.3. Die Prüfwerte des CRC-Katalogs für 32, 16, 8 und 7 Bit
// stehen in register.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crc32 } from 'node:zlib';
import { createStm32c031Bus, attachStm32c031Crc } from '../src/index.ts';

const C = 0x4002_3000, DR = C, IDR = C + 4, CR = C + 8, INIT = C + 0x10, POL = C + 0x14;
const make = () => { const bus = createStm32c031Bus(); return { bus, crc: attachStm32c031Crc(bus) }; };
const rnd = (() => { let s = 0x1234_5678; return (n: number): number => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s % n; }; })();

test('CRC-32 wie zlib, gleich ob byteweise, mit 16 oder mit 32 Bit geschrieben (REV_IN = 01, 10, 11)', () => {
  for (let k = 0; k < 200; k++) {
    const n = 4 * (1 + rnd(12)), daten = Uint8Array.from({ length: n }, () => rnd(256)), v = new DataView(daten.buffer), soll = crc32(daten) >>> 0;
    const { bus } = make();
    for (const [revIn, breite] of [[1, 1], [2, 2], [3, 4]]) {
      bus.write32(CR, (revIn << 5) | 0x80 | 1);
      for (let i = 0; i < n; i += breite) if (breite === 1) bus.write8(DR, daten[i]); else if (breite === 2) bus.write16(DR, v.getUint16(i, true)); else bus.write32(DR, v.getUint32(i, true));
      assert.equal(~bus.read32(DR) >>> 0, soll, `${breite} Byte je Zugriff`);
    }
  }
});

test('Bitumkehr der Eingabe: Beispiel aus RM0490 (0x1A2B3C4D), alle Breiten; IDR frei, reset() setzt alles zurück', () => {
  const roh = (cr: number, wert: number): number => { const { bus } = make(); bus.write32(CR, cr | 1); bus.write32(DR, wert); return bus.read32(DR); };
  for (const breite of [0, 8, 16, 24]) for (const [revIn, umgekehrt] of [[0, 0x1a2b_3c4d], [1, 0x58d4_3cb2], [2, 0xd458_b23c], [3, 0xb23c_d458]]) assert.equal(roh(breite | (revIn << 5), 0x1a2b_3c4d), roh(breite, umgekehrt), `REV_IN ${revIn}, Breite ${breite}`);
  const { bus, crc } = make();
  bus.write32(IDR, 0xdead_beef); bus.write32(DR, 5); assert.equal(bus.read32(IDR), 0xdead_beef); bus.write8(IDR + 1, 0x55); assert.equal(bus.read32(IDR), 0xdead_55ef);
  assert.equal(bus.read16(IDR + 2), 0xdead); assert.equal(bus.read8(IDR), 0xef);
  bus.write32(INIT, 0x1234); assert.equal(bus.read32(DR), 0x1234, 'INIT schreiben lädt DR'); bus.write32(POL, 7); bus.write32(CR, 0xf9);
  assert.deepEqual([CR, INIT, POL].map((a) => bus.read32(a)), [0xf8, 0x1234, 7], 'RESET liest 0');
  crc.reset(); assert.deepEqual([DR, IDR, CR, INIT, POL].map((a) => bus.read32(a)), [0xffff_ffff, 0, 0, 0xffff_ffff, 0x04c1_1db7]);
});
