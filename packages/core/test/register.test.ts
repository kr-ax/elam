// Registerzugriffe (seit 0.27.0): 8-, 16- und 32-Bit-Zugriffe auf alle einfachen Lese-Schreib-Register, NVIC für alle 32 IRQs,
// CRC mit den Prüfwerten des CRC-Katalogs („123456789“).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CortexM0Plus, createStm32c031Bus, attachCortexM0PlusSystem, attachStm32c031Adc, attachStm32c031Crc, attachStm32c031Exti, attachStm32c031Flash,
  attachStm32c031Gpio, attachStm32c031I2c, attachStm32c031Pwr, attachStm32c031ScbVtor, attachStm32c031Spi, attachStm32c031Syscfg, attachStm32c031Timer, attachStm32c031Usart,
  STM32C031_TIMERS, STM32C031_USART1, STM32C031_USART2, EXC_IRQ_BASE, EXC_PENDSV, EXC_SVCALL, EXC_SYSTICK,
} from '../src/index.ts';

function rig() {
  const bus = createStm32c031Bus(), cpu = new CortexM0Plus(bus);
  const gpio = attachStm32c031Gpio(bus, { now: () => cpu.cycles }), sys = attachCortexM0PlusSystem(bus, cpu);
  const io = { now: () => cpu.cycles, raise: (n: number) => sys.raise(n), rcc: (o: number) => gpio.rccRegister(o) };
  attachStm32c031Usart(bus, gpio, STM32C031_USART1, io); attachStm32c031Usart(bus, gpio, STM32C031_USART2, io);
  attachStm32c031Spi(bus, gpio, io); attachStm32c031I2c(bus, gpio, io); attachStm32c031Adc(bus, gpio, io);
  for (const c of STM32C031_TIMERS) attachStm32c031Timer(bus, c, io);
  attachStm32c031Exti(bus, { raise: io.raise, pinLevel: (p, n) => gpio.pinLevel(p, n) });
  attachStm32c031Crc(bus); attachStm32c031Flash(bus); attachStm32c031ScbVtor(bus, cpu); attachStm32c031Syscfg(bus, gpio);
  attachStm32c031Pwr(bus, { rcc: io.rcc, padLevel: () => null, onWakeup: () => {} });
  for (const o of [0x34, 0x3c, 0x40]) bus.write32(0x4002_1000 + o, 0xffff_ffff);         // alle Takte ein
  return { bus, cpu, sys };
}

/** einfache Lese-Schreib-Register: Name, Adresse, beschreibbare Bits laut RM0490 / ARMv6-M (Auswahl ohne Nebenwirkung) */
const REGISTER: Array<[string, number, number]> = [
  ...(['A', 'B', 'C', 'D', 'F'] as const).flatMap((p, i): Array<[string, number, number]> => {
    const b = [0x5000_0000, 0x5000_0400, 0x5000_0800, 0x5000_0c00, 0x5000_1400][i];
    return [[`GPIO${p}_MODER`, b, 0xffff_ffff], [`GPIO${p}_OTYPER`, b + 4, 0xffff], [`GPIO${p}_OSPEEDR`, b + 8, 0xffff_ffff], [`GPIO${p}_PUPDR`, b + 12, 0xffff_ffff],
      [`GPIO${p}_ODR`, b + 0x14, 0xffff], [`GPIO${p}_AFRL`, b + 0x20, 0xffff_ffff], [`GPIO${p}_AFRH`, b + 0x24, 0xffff_ffff]];
  }),
  ['USART2_CR2', 0x4000_4404, 0xffff_ffff], ['USART2_CR3', 0x4000_4408, 0xffff_ffff], ['USART1_BRR', 0x4001_380c, 0xffff], ['USART1_GTPR', 0x4001_3810, 0xffff], ['USART1_RTOR', 0x4001_3814, 0xffff_ffff],
  ['I2C1_OAR1', 0x4000_5408, 0xffff_ffff], ['I2C1_OAR2', 0x4000_540c, 0xffff_ffff], ['I2C1_TIMINGR', 0x4000_5410, 0xffff_ffff], ['I2C1_TIMEOUTR', 0x4000_5414, 0xffff_ffff],
  ['SPI1_CR1', 0x4001_3000, 0xffff], ['SPI1_CRCPR', 0x4001_3010, 0xffff],
  ['TIM3_ARR', 0x4000_042c, 0xffff], ['TIM3_PSC', 0x4000_0428, 0xffff], ['TIM3_CCR2', 0x4000_0438, 0xffff], ['TIM3_CCMR1', 0x4000_0418, 0xffff_ffff], ['TIM3_CCER', 0x4000_0420, 0xffff], ['TIM1_BDTR', 0x4001_2c44, 0xffff_ffff], ['TIM16_CNT', 0x4001_4424, 0xffff],
  ['ADC_SMPR', 0x4001_2414, 0x7fff_ff77], ['ADC_CFGR2', 0x4001_2410, 0xe000_03fd], ['ADC_AWD1TR', 0x4001_2420, 0x0fff_0fff], ['ADC_CHSELR', 0x4001_2428, 0xffff_ffff], ['ADC_CCR', 0x4001_2708, 0x00fc_0000],
  ['EXTI_RTSR1', 0x4002_1800, 0xffff], ['EXTI_FTSR1', 0x4002_1804, 0xffff], ['EXTI_EXTICR2', 0x4002_1864, 0xffff_ffff], ['EXTI_IMR1', 0x4002_1880, 0xffff_ffff], ['EXTI_EMR1', 0x4002_1884, 0xffff_ffff],
  ['CRC_IDR', 0x4002_3004, 0xffff_ffff], ['SysTick_LOAD', 0xe000_e014, 0x00ff_ffff], ['SCB_VTOR', 0xe000_ed08, 0xffff_ff80], ['SCB_SHPR3', 0xe000_ed20, 0xc0c0_0000],
  ['PWR_CR3', 0x4000_7008, 0x842f], ['PWR_CR4', 0x4000_700c, 0x2f], ...[0x20, 0x24, 0x28, 0x2c, 0x30, 0x34, 0x38, 0x3c, 0x48, 0x4c].map((o): [string, number, number] => [`PWR_P${o & 4 ? 'D' : 'U'}CR ${o.toString(16)}`, 0x4000_7000 + o, 0xffff]),
  ...Array.from({ length: 4 }, (_, i): [string, number, number] => [`PWR_BKP${i}R`, 0x4000_7070 + 4 * i, 0xffff]),
  ...Array.from({ length: 8 }, (_, i): [string, number, number] => [`NVIC_IPR${i}`, 0xe000_e400 + 4 * i, 0xc0c0_c0c0]),
];

test('Register: Wort-, Halbwort- und Bytezugriffe treffen genau ihre Bits', () => {
  for (const [name, a, maske] of REGISTER) {
    const { bus } = rig();
    let soll = bus.read32(a), s = (a * 2654435761) >>> 0;
    const z = (): number => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s; };
    for (let k = 0; k < 40; k++) {
      const n = ([1, 2, 4] as const)[z() % 3], o = (z() % (4 / n)) * n, v = z(), m = (n === 4 ? 0xffff_ffff : ((1 << (8 * n)) - 1) << (8 * o)) >>> 0;
      if (n === 1) bus.write8(a + o, v); else if (n === 2) bus.write16(a + o, v); else bus.write32(a, v);
      soll = ((soll & ~(m & maske)) | ((v << (8 * o)) & m & maske)) >>> 0;
      assert.equal(bus.read32(a), soll, `${name}: Schreiben ${n} Byte an +${o}`);
      for (let i = 0; i < 4; i++) assert.equal(bus.read8(a + i), (soll >>> (8 * i)) & 0xff, `${name}: Byte ${i}`);
      assert.equal(bus.read16(a), soll & 0xffff, name); assert.equal(bus.read16(a + 2), soll >>> 16, name);
    }
  }
});

test('Register: Kein Register spiegelt sich in ein anderes derselben Baugruppe (alle beschreiben, dann alle lesen)', () => {
  const { bus } = rig(), liste = REGISTER.filter(([n]) => /^(PWR_P|PWR_BKP|NVIC_IPR|GPIO._AFR)/.test(n));
  liste.forEach(([, a, maske], i) => bus.write32(a, (Math.imul(i + 1, 0x9e37_79b1) & maske) >>> 0));
  liste.forEach(([n, a, maske], i) => assert.equal(bus.read32(a), (Math.imul(i + 1, 0x9e37_79b1) & maske) >>> 0, n));
});

test('NVIC: jeder der 32 IRQs einzeln über ISER, ISPR, ICPR, ICER und Priorität', () => {
  const { bus, cpu, sys } = rig();
  for (let i = 0; i < 32; i++) {
    const bit = (1 << i) >>> 0, e = EXC_IRQ_BASE + i;
    cpu.pending.clear();
    bus.write32(0xe000_e100, bit); assert.equal(sys.irqEnabled, bit);
    bus.write32(0xe000_e200, bit); assert.deepEqual([...cpu.pending], [e], `ISPR ${i}`); assert.equal(bus.read32(0xe000_e200), bit); assert.equal(bus.read32(0xe000_e280), bit);
    bus.write32(0xe000_e280, bit); assert.equal(cpu.pending.size, 0); assert.equal(bus.read32(0xe000_e200), 0);
    sys.raise(i); assert.deepEqual([...cpu.pending], [e]);
    bus.write32(0xe000_e180, bit); assert.equal(sys.irqEnabled, 0); assert.equal(cpu.pending.size, 0); assert.equal(bus.read32(0xe000_e200), bit, 'gemerkt');
    bus.write32(0xe000_e280, bit); assert.equal(bus.read32(0xe000_e200), 0, 'ICPR löscht auch die gemerkte Anforderung');
    bus.write8(0xe000_e400 + i, 0x7f); assert.equal(cpu.priorityOf(e), 0x40, 'nur die oberen zwei Bits');
  }
  bus.write8(0xe000_ed1f, 0x80); assert.equal(cpu.priorityOf(EXC_SVCALL), 0x80);
  bus.write16(0xe000_ed22, 0xc040); assert.equal(cpu.priorityOf(EXC_PENDSV), 0x40); assert.equal(cpu.priorityOf(EXC_SYSTICK), 0xc0);
});

// CRC-Katalog (reveng): Name, Breite, Polynom, Startwert, Eingabe/Ausgabe gespiegelt, XOR am Ende, Prüfwert
const CRC: Array<[string, 32 | 16 | 8 | 7, number, number, boolean, number, number]> = [
  ['CRC-32/ISO-HDLC', 32, 0x04c1_1db7, 0xffff_ffff, true, 0xffff_ffff, 0xcbf4_3926], ['CRC-32/MPEG-2', 32, 0x04c1_1db7, 0xffff_ffff, false, 0, 0x0376_e6e7], ['CRC-32/ISCSI', 32, 0x1edc_6f41, 0xffff_ffff, true, 0xffff_ffff, 0xe306_9283],
  ['CRC-16/IBM-3740', 16, 0x1021, 0xffff, false, 0, 0x29b1], ['CRC-16/ARC', 16, 0x8005, 0, true, 0, 0xbb3d], ['CRC-16/MODBUS', 16, 0x8005, 0xffff, true, 0, 0x4b37], ['CRC-16/XMODEM', 16, 0x1021, 0, false, 0, 0x31c3],
  ['CRC-8/SMBUS', 8, 0x07, 0, false, 0, 0xf4], ['CRC-8/MAXIM-DOW', 8, 0x31, 0, true, 0, 0xa1], ['CRC-8/AUTOSAR', 8, 0x2f, 0xff, false, 0xff, 0xdf], ['CRC-7/MMC', 7, 0x09, 0, false, 0, 0x75],
];

test('CRC: Prüfwerte des Katalogs für 32, 16, 8 und 7 Bit, gespiegelt und nicht', () => {
  const { bus } = rig(), B = 0x4002_3000;
  for (const [name, breite, poly, init, gespiegelt, xor, soll] of CRC) {
    bus.write32(B + 0x14, poly); bus.write32(B + 0x10, init);
    const cr = ([32, 16, 8, 7].indexOf(breite) << 3) | (gespiegelt ? (1 << 5) | (1 << 7) : 0);
    bus.write32(B + 8, cr | 1);
    assert.equal(bus.read32(B + 8), cr, `${name}: CR lesen, RESET löscht sich selbst`);
    for (const ch of '123456789') bus.write8(B, ch.charCodeAt(0));
    assert.equal((bus.read32(B) ^ xor) >>> 0, soll, name);
    bus.write32(B + 8, cr | 1);
    if (!gespiegelt) { bus.write32(B, 0x3132_3334); bus.write16(B, 0x3536); bus.write16(B, 0x3738); bus.write8(B, 0x39); assert.equal((bus.read32(B) ^ xor) >>> 0, soll, `${name}: Wort und Halbwort`); }
  }
});
