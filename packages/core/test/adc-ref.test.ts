// ADC gegen eine zweite, unabhängig aufgeschriebene Rechnung (seit 0.27.0): zufällige Einstellungen für Takt, Abtastzeit,
// Auflösung, Ausrichtung und Kanalfolge; Zeitpunkte, Ergebnisse, Flags und Interrupt je Freigabebit.
// Quellen: RM0490 Rev 6, 16.4 (Tabellen 70 und 72), 16.12; DS13867 Rev 4 Tabelle 12 (Kanäle an den Pins).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createStm32c031Bus, attachStm32c031Adc, attachStm32c031Gpio, ADC_CHANNEL_PINS, adcChannelOfPin, STM32C031_ADC } from '../src/index.ts';

const B = STM32C031_ADC.BASE, ISR = 0, IER = 4, CR = 8, CFGR1 = 0x0c, CFGR2 = 0x10, SMPR = 0x14, CHSELR = 0x28, DR = 0x40, CCR = 0x308;
const REGLER = 2 ** 28, ADCAL = 2 ** 31, ADEN = 1, ADDIS = 2, ADSTART = 4, ADSTP = 16;
const zufall = (seed: number) => (n: number): number => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return Math.floor((seed >>> 8) / 0x100_0000 * n); };

function geraet(rcc: Record<number, number> = {}) {
  let t = 0;
  const bus = createStm32c031Bus(), irqs: number[] = [];
  const R: Record<number, number> = { 0x40: 1 << 20, 0x00: 0x1540, ...rcc };
  const gpio = attachStm32c031Gpio(bus, { now: () => t });
  // jede Leitung hat eine eigene Spannung, die sich mit der Zeit ändert: so fallen falscher Kanal und falscher Zeitpunkt auf
  const spannung = (pin: string, c: number): number => ((pin.charCodeAt(1) * 7 + Number(pin.slice(2)) * 31 + c * 0.0007) % 33) / 10;
  const adc = attachStm32c031Adc(bus, gpio, { now: () => t, raise: (n) => irqs.push(n), rcc: (o) => R[o] ?? 0, voltage: spannung });
  return {
    bus, adc, irqs, R, spannung, w: (r: number, v: number) => bus.write32(B + r, v >>> 0), r: (r: number) => bus.read32(B + r), zeit: () => t, vor: (n: number) => { t += n; adc.sync(); },
  };
}

test('Kanäle: Tabelle im Modell = „ADC_INx“ der Pinliste aus dem Datenblatt', () => {
  const pins = JSON.parse(readFileSync(new URL('./fixtures/lqfp48-pins.json', import.meta.url), 'utf8')).pins as Array<{ name: string; additional: string[] | null }>;
  const soll: Record<number, string> = {};
  for (const p of pins) for (const a of p.additional ?? []) { const m = /^ADC_IN(\d+)$/.exec(a); if (m) soll[Number(m[1])] = p.name; }
  assert.equal(Object.keys(soll).length, 19);
  assert.deepEqual({ ...ADC_CHANNEL_PINS }, soll);
  for (const [k, p] of Object.entries(soll)) assert.equal(adcChannelOfPin(p), Number(k));
});

test('Systemspeicher: Flash-Größe 32 KiB (RM0490 31.2; die Bibliothek EEPROM rechnet damit die Adresse der letzten Seite aus)', () => {
  const g = geraet(); assert.equal(g.bus.read16(0x1fff_75a0), 32); g.bus.write16(0x1fff_75a0, 1); assert.equal(g.bus.read16(0x1fff_75a0), 32, 'nur lesbar');
});

test('400 zufällige Einstellungen: Zeitpunkt jeder Wandlung, Abtastzeitpunkt, Ergebnis in DR, Flags und ADSTART', () => {
  const z = zufall(31);
  const ABTAST = [3, 7, 15, 25, 39, 79, 159, 321].map((x) => x / 2), SAR = [25, 21, 17, 13].map((x) => x / 2), TEILER = [1, 2, 4, 6, 8, 10, 12, 16, 32, 64, 128, 256];
  let wandlungen = 0;
  for (let n = 0; n < 400; n++) {
    const ck = z(4), presc = z(8), adcsel = z(2) * 2, hsiker = z(3), res = z(4), align = z(2), scandir = z(2), smp1 = z(8), smp2 = z(8), sel = z(2 ** 23);
    const g = geraet({ 0x54: adcsel * 2 ** 30, 0x00: 0x500 | (hsiker << 5) });
    // CPU-Takte je ADC-Takt: PCLK/2, /4, /1 oder SYSCLK bzw. HSIKER (48 MHz / (HSIKERDIV + 1)) durch CCR.PRESC
    const k = ck === 1 ? 2 : ck === 2 ? 4 : ck === 3 ? 1 : (adcsel === 2 ? hsiker + 1 : 1) * TEILER[presc];
    const tLatr = [2.5, 3.25, 3.125, 3.5][ck];
    g.w(CFGR2, ck * 2 ** 30); g.w(CCR, presc << 18);
    g.w(CR, REGLER); g.w(CR, REGLER + ADCAL);
    assert.equal(g.r(CR), REGLER + ADCAL);
    g.vor(Math.ceil(82 * k) - 1); assert.equal(g.r(CR), REGLER + ADCAL, 'Kalibrierung läuft 82 Takte');
    g.vor(1); assert.equal(g.r(CR), REGLER); assert.equal(g.r(ISR) & 0x800, 0x800, 'EOCAL');
    g.vor(Math.ceil(4 * k));
    const einzeln = z(2) === 0;
    // entweder Bitmaske oder Folge SQ1 … SQ8
    let kanaele: number[], ch: number;
    const cfg = (res << 3) | (align << 5) | (scandir << 2);
    if (einzeln) { ch = 0; kanaele = []; for (let i = 0; i <= 22; i++) if (z(5) === 0) { ch |= 1 << i; kanaele.push(i); } if (!kanaele.length) { ch = 1 << 3; kanaele = [3]; } if (scandir) kanaele.reverse(); }
    else { kanaele = Array.from({ length: 1 + z(8) }, () => z(15)); ch = 0; for (let i = 7; i >= 0; i--) ch = ch * 16 + (kanaele[i] ?? 15); }
    g.w(CFGR1, cfg + (einzeln ? 0 : 2 ** 21)); g.w(SMPR, smp1 + smp2 * 16 + sel * 256); g.w(CHSELR, ch);
    g.w(CR, REGLER + ADEN); g.vor(Math.ceil(28 * k));
    assert.equal(g.r(ISR) & 0x2001, 0x2001, 'ADRDY und CCRDY');
    g.w(ISR, 0xffff_ffff); assert.equal(g.r(ISR), 0);
    g.w(CR, REGLER + ADEN + ADSTART);
    assert.equal(g.r(CR), REGLER + ADEN + ADSTART);
    let t = g.zeit() + tLatr * k;                       // rechnet mit Bruchteilen, das Modell rundet nur den Ereigniszeitpunkt auf
    kanaele.forEach((c, i) => {
      const abt = ABTAST[(sel >>> c) & 1 ? smp2 : smp1], ende = t + abt * k, fertig = ende + SAR[res] * k;
      const cE = Math.ceil(ende - 1e-9), cF = Math.ceil(fertig - 1e-9);
      if (cE > g.zeit()) { g.vor(cE - g.zeit() - 1); assert.equal(g.r(ISR) & 2, 0, 'EOSMP zu früh'); g.vor(1); }
      assert.equal(g.r(ISR) & 2, 2, `EOSMP Kanal ${c}`); g.w(ISR, 2);
      g.vor(cF - g.zeit() - 1); assert.equal(g.r(ISR) & 0x0c, 0, `EOC zu früh, Kanal ${c}, k = ${k}`);
      g.vor(1);
      const letzter = i === kanaele.length - 1;
      assert.equal(g.r(ISR) & 0x0c, letzter ? 0x0c : 4, `EOC/EOS nach Kanal ${c}`);
      const pin = ({ 9: 'T', 10: 'R', 15: 'VDDA', 16: 'VSSA' } as Record<number, string>)[c] ?? ADC_CHANNEL_PINS[c];
      const u = pin === 'VDDA' ? 3.3 : pin === 'VSSA' || pin === 'T' || pin === 'R' ? 0 : g.spannung(pin, cE), bits = 12 - 2 * res;
      const x = Math.round(u / 3.3 * (2 ** bits - 1));
      const soll = !align ? x : bits === 6 ? x * 4 : x * 2 ** (16 - bits);
      assert.equal(g.r(DR), soll, `DR Kanal ${c} (${pin}), ${bits} Bit, ${align ? 'links' : 'rechts'}`);
      assert.equal(g.r(ISR) & 4, 0, 'DR lesen löscht EOC');
      assert.equal(g.r(CR) & ADSTART, letzter ? 0 : ADSTART);
      const m = g.adc.last!; assert.deepEqual([m.channel, m.bits, m.code, m.dr, m.sampleCycle, m.cycle, m.discarded], [c, bits, x, soll, cE, cF, false]);
      t = fertig; wandlungen++;
    });
    g.vor(100_000); assert.equal(g.r(ISR) & 6, 0, 'keine weitere Wandlung'); assert.equal(g.adc.ticksToNextEvent(), Infinity);
  }
  assert.ok(wandlungen > 1200);
});

test('Interrupt: jede Bedingung nur mit ihrem Freigabebit; ADSTP bricht ab, ADDIS schaltet aus; Reihenfolge der Bits in CR', () => {
  const bereit = (ier: number): ReturnType<typeof geraet> => {
    const g = geraet(); g.w(CFGR2, 3 * 2 ** 30); g.w(CR, REGLER); g.w(IER, ier); g.w(CR, REGLER + ADCAL); g.vor(200);
    return g;
  };
  const FAELLE: Array<[string, number, (g: ReturnType<typeof geraet>) => void]> = [
    ['EOCAL', 11, () => {}],
    ['CCRDY', 13, (g) => { g.w(CHSELR, 1); g.vor(10); }],
    ['ADRDY', 0, (g) => { g.w(CR, REGLER + ADEN); g.vor(100); }],
    ['EOSMP', 1, (g) => { g.w(CHSELR, 1); g.w(CR, REGLER + ADEN); g.vor(100); g.w(CR, REGLER + ADEN + ADSTART); g.vor(6); }],
    ['EOC', 2, (g) => { g.w(CHSELR, 3); g.w(CR, REGLER + ADEN); g.vor(100); g.w(CR, REGLER + ADEN + ADSTART); g.vor(18); }],
    ['EOS', 3, (g) => { g.w(CHSELR, 1); g.w(CR, REGLER + ADEN); g.vor(100); g.w(CR, REGLER + ADEN + ADSTART); g.vor(30); }],
    ['OVR', 4, (g) => { g.w(CHSELR, 7); g.w(CR, REGLER + ADEN); g.vor(100); g.w(CR, REGLER + ADEN + ADSTART); g.vor(100); }],
  ];
  const ALLE = 0x2b9f;
  for (const [name, bit, tun] of FAELLE) {
    const mit = bereit(1 << bit); tun(mit); assert.equal((mit.r(ISR) >>> bit) & 1, 1, name); assert.deepEqual(mit.irqs, [12], name + ' mit Freigabe: genau eine Anforderung');
    mit.w(ISR, 1 << bit); assert.equal((mit.r(ISR) >>> bit) & 1, 0, name + ' gelöscht');
    const ohne = bereit(0); tun(ohne); assert.deepEqual(ohne.irqs, [], name + ' ohne Freigabe'); assert.equal((ohne.r(ISR) >>> bit) & 1, 1);
    // Freigabe nachträglich: die Bedingung steht noch an
    ohne.w(IER, 1 << bit); assert.deepEqual(ohne.irqs, [12], name + ' nachträglich freigegeben');
  }
  const g = bereit(0); g.w(IER, 0xffff_ffff); assert.equal(g.r(IER), ALLE);
  // ADSTP mitten in der Folge, danach neu starten; ADDIS nur ohne laufende Wandlung
  const h = bereit(0); h.w(CHSELR, 0b110); h.w(SMPR, 7); h.w(CR, REGLER + ADEN); h.vor(100); h.w(ISR, ALLE);
  h.w(CR, REGLER + ADEN + ADSTART); h.vor(50); h.w(CR, REGLER + ADDIS); assert.equal(h.r(CR) & ADDIS, 0, 'ADDIS während der Wandlung ohne Wirkung');
  h.w(CR, REGLER + ADSTP); assert.equal(h.r(CR), REGLER + ADEN + ADSTART + ADSTP); h.vor(2); assert.equal(h.r(CR), REGLER + ADEN);
  h.vor(2000); assert.equal(h.r(ISR) & 0xe, 0, 'abgebrochen');
  h.w(CR, REGLER + ADSTART); h.vor(200); assert.equal(h.adc.last!.channel, 1, 'beginnt wieder beim ersten Kanal'); h.vor(400);
  h.w(CR, REGLER + ADDIS); assert.equal(h.r(CR), REGLER + ADEN + ADDIS); h.vor(2); assert.equal(h.r(CR), REGLER, 'ausgeschaltet');
  h.w(CR, REGLER + ADSTART); assert.equal(h.r(CR), REGLER, 'ohne ADEN kein Start');
  // Bytezugriff auf CR lässt den Spannungsregler an
  h.bus.write8(B + CR, ADEN); assert.equal(h.r(CR), REGLER + ADEN);
});

test('Gemeldetes nächstes Ereignis: davor ändert sich kein lesbares Register (Dauerwandlung mit Folge)', () => {
  const z = zufall(9);
  for (let n = 0; n < 40; n++) {
    const g = geraet(); g.w(CFGR2, (1 + z(3)) * 2 ** 30); g.w(CR, REGLER); g.w(CR, REGLER + ADCAL);
    const bild = (): string => [ISR, CR, CFGR1, CHSELR].map((r) => g.r(r)).join() + ',' + g.adc.view().dr;
    let vorher = bild(), stufe = 0;
    for (let c = 0; c < 3000; c++) {
      const d = g.adc.ticksToNextEvent();
      g.vor(1);
      const jetzt = bild();
      if (d > 1) assert.equal(jetzt, vorher, `Änderung ${d} Takte zu früh`);
      if (stufe === 0 && !(g.r(CR) >= ADCAL)) { stufe = 1; g.w(CFGR1, 2 ** 13 + z(2) * 2 ** 12); g.w(SMPR, z(6)); g.w(CHSELR, 1 + z(500)); }
      else if (stufe === 1) { g.w(CR, REGLER + ADEN); if (g.r(CR) & ADEN) stufe = 2; }
      else if (stufe === 2 && g.r(ISR) & 1) { stufe = 3; g.w(CR, REGLER + ADEN + ADSTART); }
      else if (stufe === 3 && z(50) === 0) { g.r(DR); g.w(ISR, 1 << z(5)); }
      vorher = bild();
    }
    assert.equal(stufe, 3); assert.ok(g.adc.view().conversions > 5);
  }
});
