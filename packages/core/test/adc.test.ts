import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createStm32c031Bus, attachStm32c031Adc, attachStm32c031Gpio, adcCode, ADC_REG, ADC_ISR, ADC_CR, ADC_CFGR1,
  STM32C031_ADC, ADC_CAL_FACTOR, ADC_VREFINT_CAL, ADC_TS_CAL1, adcChannelOfPin, type AdcOptions,
} from '../src/index.ts';

const B = STM32C031_ADC.BASE;

/** ADC mit fester Zeit t; RCC: ADCEN gesetzt, CKMODE wählt der Test (Standard PCLK/4 = 4 CPU-Takte je ADC-Takt). */
function make(extra: Partial<AdcOptions> = {}, rccOverride: Record<number, number> = {}) {
  const bus = createStm32c031Bus();
  let t = 0;
  const rcc: Record<number, number> = { [STM32C031_ADC.RCC_ENR]: 1 << 20, 0x00: 0x1540, ...rccOverride };
  const irqs: number[] = [];
  let volts: (pin: string, c: number) => number | null = () => null;
  const gpio = attachStm32c031Gpio(bus, { now: () => t });
  const adc = attachStm32c031Adc(bus, gpio, {
    now: () => t, raise: (n) => irqs.push(n), rcc: (o) => rcc[o] ?? 0,
    voltage: (p, c) => volts(p, c), ...extra,
  });
  const w = (reg: number, v: number) => bus.write32(B + reg, v >>> 0);
  const r = (reg: number) => bus.read32(B + reg);
  const at = (c: number) => { t = c; adc.sync(); };
  return { bus, adc, gpio, w, r, at, irqs, rcc, setVolts: (f: typeof volts) => { volts = f; }, now: () => t };
}

/** Ablauf wie die HAL: Regler, Kalibrierung, Einschalten, Kanal wählen. Zeit danach: Zyklus `t`. */
function prepared(opts: { ckmode?: number; cfgr1?: number; smpr?: number; chselr?: number } = {}) {
  const m = make();
  m.w(ADC_REG.CFGR2, (opts.ckmode ?? 2) << 30);
  m.w(ADC_REG.CR, ADC_CR.ADVREGEN);
  m.w(ADC_REG.CR, ADC_CR.ADVREGEN | ADC_CR.ADCAL);
  m.at(1000);
  m.w(ADC_REG.ISR, ADC_ISR.EOCAL);
  m.w(ADC_REG.CFGR1, opts.cfgr1 ?? 0);
  m.w(ADC_REG.SMPR, opts.smpr ?? 0);
  m.w(ADC_REG.CHSELR, opts.chselr ?? 1);
  m.w(ADC_REG.CR, ADC_CR.ADVREGEN | ADC_CR.ADEN);
  m.at(2000);
  return m;
}

test('Kennlinie: Formelsammlung x = round(U_e/U_VCC · (2^n − 1)) und ideal floor(U_e/U_LSB)', () => {
  assert.equal(adcCode(0, 3.3, 12), 0);
  assert.equal(adcCode(3.3, 3.3, 12), 4095);
  assert.equal(adcCode(5, 3.3, 12), 4095, 'über U_VCC begrenzt');
  assert.equal(adcCode(-1, 3.3, 12), 0);
  assert.equal(adcCode(1.65, 3.3, 12), 2048);                  // 2047,5 → 2048
  assert.equal(adcCode(1.0, 3.3, 12), 1241);                   // 1240,9 → 1241
  assert.equal(adcCode(1.0, 3.3, 10), 310);                    // 310,0
  assert.equal(adcCode(1.0, 3.3, 8), 77);                      // 77,27
  assert.equal(adcCode(1.0, 3.3, 12, 'ideal'), 1241);          // 1241,2 → 1241
  assert.equal(adcCode(3.3, 3.3, 12, 'ideal'), 4095);
  assert.equal(adcCode(1.65, 3.3, 8, 'ideal'), 128);
  assert.equal(adcCode(1.65, 3.3, 8), 128);                    // 127,5 → 128
  for (let u = 0; u <= 3.3; u += 0.0137) {
    assert.ok(Math.abs(adcCode(u, 3.3, 12) - adcCode(u, 3.3, 12, 'ideal')) <= 1, 'höchstens 1 Stufe Unterschied');
  }
  assert.equal(adcChannelOfPin('PA0'), 0);
  assert.equal(adcChannelOfPin('PB1'), 18);
  assert.equal(adcChannelOfPin('PC7'), null);
});

test('Ablauf wie HAL: Kalibrierung (82 Takte), ADEN → ADRDY, CCRDY, Start → EOSMP → EOC, DR lesen löscht EOC', () => {
  const m = make();
  m.w(ADC_REG.CFGR2, 2 << 30);                                 // PCLK/4 → 4 CPU-Takte je ADC-Takt (12 MHz)
  assert.equal(m.adc.view().adcClockHz, 12_000_000);
  m.w(ADC_REG.CR, ADC_CR.ADVREGEN);
  assert.equal(m.r(ADC_REG.CR), ADC_CR.ADVREGEN);
  m.w(ADC_REG.CR, ADC_CR.ADVREGEN | ADC_CR.ADCAL);
  assert.equal(m.r(ADC_REG.CR) >>> 0, (ADC_CR.ADVREGEN | ADC_CR.ADCAL) >>> 0);
  assert.equal(m.adc.ticksToNextEvent(), 82 * 4);
  m.at(82 * 4 - 1);
  assert.notEqual(m.r(ADC_REG.CR) & ADC_CR.ADCAL, 0, 'läuft noch');
  m.at(82 * 4);
  assert.equal(m.r(ADC_REG.CR) & ADC_CR.ADCAL, 0, 'fertig');
  assert.equal(m.r(ADC_REG.ISR) & ADC_ISR.EOCAL, ADC_ISR.EOCAL);
  assert.equal(m.r(ADC_REG.DR), ADC_CAL_FACTOR);
  assert.equal(m.r(ADC_REG.CALFACT), ADC_CAL_FACTOR);
  // ADEN innerhalb von 4 ADC-Takten nach der Kalibrierung wirkt nicht (RM 16.4.4)
  m.at(82 * 4 + 8);
  m.w(ADC_REG.CR, ADC_CR.ADVREGEN | ADC_CR.ADEN);
  assert.equal(m.r(ADC_REG.CR) & ADC_CR.ADEN, 0);
  m.at(400);
  m.w(ADC_REG.CR, ADC_CR.ADVREGEN | ADC_CR.ADEN);
  assert.equal(m.r(ADC_REG.CR) & ADC_CR.ADEN, ADC_CR.ADEN);
  m.at(400 + 28 * 4 - 1);
  assert.equal(m.r(ADC_REG.ISR) & ADC_ISR.ADRDY, 0);
  m.at(400 + 28 * 4);
  assert.equal(m.r(ADC_REG.ISR) & ADC_ISR.ADRDY, ADC_ISR.ADRDY);
  // Kanalwahl PA0
  m.at(600);
  m.w(ADC_REG.CHSELR, 1);
  m.w(ADC_REG.CR, ADC_CR.ADVREGEN | ADC_CR.ADSTART);
  assert.equal(m.r(ADC_REG.CR) & ADC_CR.ADSTART, 0, 'ADSTART vor CCRDY wird ignoriert');
  m.at(608);
  assert.equal(m.r(ADC_REG.ISR) & ADC_ISR.CCRDY, ADC_ISR.CCRDY);
  m.setVolts((p) => (p === 'PA0' ? 1.0 : null));
  m.at(700);
  m.w(ADC_REG.CR, ADC_CR.ADVREGEN | ADC_CR.ADSTART);
  // tLATR 3,125 + SMP 1,5 = 4,625 ADC-Takte = 18,5 → EOSMP im Zyklus 719; + 12,5·4 = 50 → EOC 768,5 → 769
  assert.equal(m.adc.ticksToNextEvent(), 19);
  m.at(718);
  assert.equal(m.r(ADC_REG.ISR) & ADC_ISR.EOSMP, 0);
  m.at(719);
  assert.equal(m.r(ADC_REG.ISR) & ADC_ISR.EOSMP, ADC_ISR.EOSMP);
  m.at(768);
  assert.equal(m.r(ADC_REG.ISR) & ADC_ISR.EOC, 0);
  m.at(769);
  assert.equal(m.r(ADC_REG.ISR) & (ADC_ISR.EOC | ADC_ISR.EOS), ADC_ISR.EOC | ADC_ISR.EOS);
  assert.equal(m.r(ADC_REG.CR) & ADC_CR.ADSTART, 0, 'Einzelwandlung: ADSTART mit EOS gelöscht');
  assert.equal(m.r(ADC_REG.DR), 1241);
  assert.equal(m.r(ADC_REG.ISR) & ADC_ISR.EOC, 0, 'DR lesen löscht EOC');
  const last = m.adc.last!;
  assert.equal(last.channel, 0);
  assert.equal(last.pin, 'PA0');
  assert.equal(last.code, 1241);
  assert.equal(last.bits, 12);
  assert.equal(last.sampleCycle, 719);
  assert.equal(last.cycle, 769);
  // Ausschalten
  m.w(ADC_REG.CR, ADC_CR.ADVREGEN | ADC_CR.ADDIS);
  assert.equal(m.r(ADC_REG.CR) & (ADC_CR.ADDIS | ADC_CR.ADEN), ADC_CR.ADDIS | ADC_CR.ADEN);
  m.at(769 + 8);
  assert.equal(m.r(ADC_REG.CR) & (ADC_CR.ADDIS | ADC_CR.ADEN), 0);
});

test('Wandlungszeit in Zyklen für verschiedene Abtastzeiten und Auflösungen (tCONV = tSMPL + tSAR)', () => {
  const smp = [1.5, 3.5, 7.5, 12.5, 19.5, 39.5, 79.5, 160.5];
  const sar = [12.5, 10.5, 8.5, 6.5];
  for (const ck of [1, 2, 3]) {
    const k = [0, 2, 4, 1][ck];
    const lat = [0, 3.25, 3.125, 3.5][ck];
    for (const s of [0, 3, 7]) {
      for (const res of [0, 1, 2, 3]) {
        const m = prepared({ ckmode: ck, smpr: s, cfgr1: res << 3 });
        m.w(ADC_REG.CR, ADC_CR.ADVREGEN | ADC_CR.ADSTART);
        const t0 = m.now();
        const want = Math.ceil(t0 + (lat + smp[s] + sar[res]) * k - 1e-9);
        m.at(want - 1);
        assert.equal(m.r(ADC_REG.ISR) & ADC_ISR.EOC, 0, `ck ${ck} smp ${s} res ${res}`);
        m.at(want);
        assert.equal(m.r(ADC_REG.ISR) & ADC_ISR.EOC, ADC_ISR.EOC, `ck ${ck} smp ${s} res ${res}`);
      }
    }
  }
});

test('Auflösung 12/10/8/6 Bit und Ausrichtung links/rechts (RM Bild 43)', () => {
  const cases: Array<[number, number, number, number]> = [
    // RES, ALIGN, erwartetes DR für 3,3 V, für 1,0 V
    [0, 0, 4095, 1241], [1, 0, 1023, 310], [2, 0, 255, 77], [3, 0, 63, 19],
    [0, 1, 4095 << 4, 1241 << 4], [1, 1, 1023 << 6, 310 << 6], [2, 1, 255 << 8, 77 << 8], [3, 1, 63 << 2, 19 << 2],
  ];
  for (const [res, align, full, one] of cases) {
    for (const [u, want] of [[3.3, full], [1.0, one]] as const) {
      const m = prepared({ cfgr1: (res << 3) | (align ? ADC_CFGR1.ALIGN : 0) });
      m.setVolts(() => u);
      m.w(ADC_REG.CR, ADC_CR.ADVREGEN | ADC_CR.ADSTART);
      m.at(m.now() + 500);
      assert.equal(m.r(ADC_REG.DR), want, `RES ${res} ALIGN ${align} U ${u}`);
    }
  }
});

test('Abtastzeitpunkt: Spannung am ENDE der Abtastzeit zählt (Wert ändert sich während der Abtastung)', () => {
  const m = prepared({ smpr: 7 });                              // 160,5 Takte · 4 = 642 CPU-Takte Abtastzeit
  const t0 = m.now();
  const end = Math.ceil(t0 + (3.125 + 160.5) * 4 - 1e-9);
  m.setVolts((_p, c) => (c < end ? 0.5 : 2.5));               // springt genau am Ende der Abtastung
  m.w(ADC_REG.CR, ADC_CR.ADVREGEN | ADC_CR.ADSTART);
  m.at(t0 + 2000);
  assert.equal(m.adc.last!.sampleCycle, end);
  assert.equal(m.adc.last!.code, adcCode(2.5, 3.3, 12));
  const m2 = prepared({ smpr: 7 });
  const t1 = m2.now();
  const end2 = Math.ceil(t1 + (3.125 + 160.5) * 4 - 1e-9);
  m2.setVolts((_p, c) => (c < end2 + 1 ? 0.5 : 2.5));         // ein Zyklus zu spät → noch 0,5 V
  m2.w(ADC_REG.CR, ADC_CR.ADVREGEN | ADC_CR.ADSTART);
  m2.at(t1 + 2000);
  assert.equal(m2.adc.last!.code, adcCode(0.5, 3.3, 12));
});

test('Dauerwandlung (CONT) und Überlauf: OVRMOD = 0 behält den alten Wert, OVRMOD = 1 überschreibt', () => {
  for (const ovrmod of [0, 1]) {
    const m = prepared({ cfgr1: ADC_CFGR1.CONT | (ovrmod ? ADC_CFGR1.OVRMOD : 0) });
    let u = 1.0;
    m.setVolts(() => u);
    m.w(ADC_REG.CR, ADC_CR.ADVREGEN | ADC_CR.ADSTART);
    const t0 = m.now();
    m.at(t0 + 70);                                             // erste Wandlung fertig (12,5+1,5+3,125)·4 = 68,5
    assert.equal(m.adc.view().conversions, 1);
    u = 2.0;
    m.at(t0 + 70 + 56 * 3);                                    // drei weitere (je 14 Takte · 4)
    assert.equal(m.adc.view().conversions, 4);
    assert.equal(m.r(ADC_REG.ISR) & ADC_ISR.OVR, ADC_ISR.OVR);
    assert.notEqual(m.r(ADC_REG.CR) & ADC_CR.ADSTART, 0, 'CONT: ADSTART bleibt');
    assert.equal(m.r(ADC_REG.DR), ovrmod ? adcCode(2.0, 3.3, 12) : 1241);
    // ADSTP beendet
    m.w(ADC_REG.CR, ADC_CR.ADVREGEN | ADC_CR.ADEN | ADC_CR.ADSTP);
    m.at(m.now() + 8);
    assert.equal(m.r(ADC_REG.CR) & (ADC_CR.ADSTART | ADC_CR.ADSTP), 0);
    const n = m.adc.view().conversions;
    m.at(m.now() + 1000);
    assert.equal(m.adc.view().conversions, n, 'nach ADSTP keine Wandlung mehr');
  }
});

test('Folge: CHSELR-Bitmaske aufwärts/abwärts (SCANDIR), CHSELRMOD mit SQ1…SQ8, DISCEN', () => {
  const volts: Record<string, number> = { PA0: 0.0, PA1: 1.1, PA4: 2.2, PB1: 3.3 };
  const run = (cfg: number, chselr: number, starts = 1) => {
    const m = prepared({ cfgr1: cfg, chselr });
    m.setVolts((p) => volts[p] ?? null);
    for (let i = 0; i < starts; i++) {
      m.w(ADC_REG.CR, ADC_CR.ADVREGEN | ADC_CR.ADSTART);
      m.at(m.now() + 400);
    }
    return m.adc.conversionsSince(0).map((c) => c.channel);
  };
  const mask = (1 << 0) | (1 << 1) | (1 << 4) | (1 << 18);
  assert.deepEqual(run(0, mask), [0, 1, 4, 18]);
  assert.deepEqual(run(ADC_CFGR1.SCANDIR, mask), [18, 4, 1, 0]);
  assert.deepEqual(run(ADC_CFGR1.CHSELRMOD, 0xffff_f041), [1, 4, 0]);   // SQ1 = 1, SQ2 = 4, SQ3 = 0, SQ4 = F
  assert.deepEqual(run(ADC_CFGR1.DISCEN, mask, 1), [0], 'DISCEN: ein Kanal je Start');
  assert.deepEqual(run(ADC_CFGR1.DISCEN, mask, 5), [0, 1, 4, 18, 0]);
});

test('Interrupt ADC (IRQ 12): EOCIE → Anforderung bei EOC; Flag löschen nimmt die Leitung zurück', () => {
  const m = prepared();
  m.w(ADC_REG.IER, 1 << 2);
  m.w(ADC_REG.CR, ADC_CR.ADVREGEN | ADC_CR.ADSTART);
  assert.deepEqual(m.irqs, []);
  m.at(m.now() + 200);
  assert.deepEqual(m.irqs, [12]);
  m.r(ADC_REG.DR);                                             // löscht EOC → Leitung fällt
  m.w(ADC_REG.CR, ADC_CR.ADVREGEN | ADC_CR.ADSTART);
  m.at(m.now() + 200);
  assert.deepEqual(m.irqs, [12, 12], 'neue steigende Flanke der Leitung');
});

test('Ohne RCC-Takt: Lesen 0, Schreiben ohne Wirkung; ADCRST hält im Reset (Kalibrierwert weg)', () => {
  const m = make({}, { [STM32C031_ADC.RCC_ENR]: 0 });
  m.w(ADC_REG.CR, ADC_CR.ADVREGEN);
  assert.equal(m.r(ADC_REG.CR), 0);
  m.rcc[STM32C031_ADC.RCC_ENR] = 1 << 20;
  assert.equal(m.r(ADC_REG.CR), 0, 'Schreiben ohne Takt wirkte nicht');
  const p = prepared();
  assert.equal(p.r(ADC_REG.CALFACT), ADC_CAL_FACTOR);
  p.rcc[STM32C031_ADC.RCC_RSTR] = 1 << 20;
  assert.equal(p.r(ADC_REG.CR), 0);
  p.rcc[STM32C031_ADC.RCC_RSTR] = 0;
  assert.equal(p.r(ADC_REG.CALFACT), 0);
  assert.equal(p.r(ADC_REG.AWD1TR), 0x0fff_0000, 'Reset-Wert');
});

test('Interne Kanäle (VREFINT mit VREFEN, VDDA) und Kalibrierwerte im Systemspeicher', () => {
  const m = prepared({ chselr: 1 << 10 });
  m.w(ADC_REG.CR, ADC_CR.ADVREGEN | ADC_CR.ADSTART);
  m.at(m.now() + 300);
  assert.equal(m.r(ADC_REG.DR), 0, 'ohne VREFEN 0 V');
  const v = prepared({ chselr: 1 << 10 });
  v.w(ADC_REG.CCR, 1 << 22);
  v.w(ADC_REG.CR, ADC_CR.ADVREGEN | ADC_CR.ADSTART);
  v.at(v.now() + 300);
  assert.equal(v.r(ADC_REG.DR), adcCode(1.212, 3.3, 12));
  const d = prepared({ chselr: 1 << 15 });
  d.w(ADC_REG.CR, ADC_CR.ADVREGEN | ADC_CR.ADSTART);
  d.at(d.now() + 300);
  assert.equal(d.r(ADC_REG.DR), 4095);
  assert.equal(d.bus.read16(STM32C031_ADC.VREFINT_CAL), ADC_VREFINT_CAL);
  assert.equal(d.bus.read16(STM32C031_ADC.TS_CAL1), ADC_TS_CAL1);
});

test('Ohne Analogquelle: digitaler Pegel am Pad (Pull-up 3,3 V, offen 0 V, von außen getrieben)', () => {
  const m = prepared();
  m.w(ADC_REG.CR, ADC_CR.ADVREGEN | ADC_CR.ADSTART);
  m.at(m.now() + 300);
  assert.equal(m.r(ADC_REG.DR), 0, 'offen (Analogmodus nach Reset) → 0 V');
  m.gpio.setExternalLevel('A', 0, true);
  m.w(ADC_REG.CR, ADC_CR.ADVREGEN | ADC_CR.ADSTART);
  m.at(m.now() + 300);
  assert.equal(m.r(ADC_REG.DR), 4095, 'von außen HIGH → U_VDDA');
});

test('Nächstes Ereignis: ticksToNextEvent meldet jede geplante Änderung, sonst Infinity', () => {
  const m = prepared();
  assert.equal(m.adc.ticksToNextEvent(), Infinity);
  m.w(ADC_REG.CR, ADC_CR.ADVREGEN | ADC_CR.ADSTART);
  const t0 = m.now();
  assert.equal(m.adc.ticksToNextEvent(), Math.ceil(t0 + 18.5) - t0);
  const a = m.bus.activity;
  m.at(t0 + 300);
  assert.ok(m.bus.activity >= a + 2, 'jede Änderung erhöht bus.activity');
  assert.equal(m.adc.ticksToNextEvent(), Infinity);
});

import { readFileSync } from 'node:fs';
import { CortexM0Plus, loadStm32c031Elf, attachStm32c031ScbVtor, attachStm32c031Flash, attachCortexM0PlusSystem, EXC_IRQ_BASE } from '../src/index.ts';

/** Fixture adc-pa0-pa6.elf (tools/gen_adc_fixture.py) mit CPU, GPIO, System und ADC; Spannung an PA0 als Funktion der Zyklen. */
function runFixture(fast: boolean, volts: (c: number) => number, until: number) {
  const bus = createStm32c031Bus();
  const cpu = new CortexM0Plus(bus);
  const gpio = attachStm32c031Gpio(bus, { now: () => cpu.cycles });
  attachStm32c031ScbVtor(bus, cpu); attachStm32c031Flash(bus);
  const sys = attachCortexM0PlusSystem(bus, cpu);
  const adc = attachStm32c031Adc(bus, gpio, {
    now: () => cpu.cycles, raise: (n) => sys.raise(n), rcc: (o) => gpio.rccRegister(o),
    irqBusy: (n) => cpu.pending.has(EXC_IRQ_BASE + n) || cpu.active.includes(EXC_IRQ_BASE + n),
    voltage: (p, c) => (p === 'PA0' ? volts(c) : null),
  });
  cpu.tickers.push(() => adc.tick());
  cpu.eventSources.push(() => adc.ticksToNextEvent());
  loadStm32c031Elf(bus, new Uint8Array(readFileSync(new URL('./fixtures/adc-pa0-pa6.elf', import.meta.url))));
  cpu.fastForward = fast;
  cpu.reset();
  while (cpu.cycles < until) cpu.run(500);
  const edges = gpio.eventsSince(0).filter((e) => e.port === 'A' && e.pin === 6).map((e) => [e.cycle, e.level] as const);
  return { edges, ram: bus.read32(0x2000_0000), adc, cpu };
}

test('Fixture adc-pa0-pa6: Wandlung über Register wie die HAL, PA6 folgt der Schwelle 2048; gleich mit/ohne Überspringen', () => {
  const volts = (c: number) => (c < 200_000 ? 1.0 : c < 400_000 ? 2.5 : 0.3);
  const a = runFixture(false, volts, 600_000);
  const b = runFixture(true, volts, 600_000);
  assert.equal(a.adc.view().calibrating, false);
  assert.equal(a.adc.view().enabled, true);
  assert.ok(a.adc.view().conversions > 1000, `Wandlungen: ${a.adc.view().conversions}`);
  assert.equal(a.ram, adcCode(0.3, 3.3, 12));
  assert.deepEqual(a.edges.map((e) => e[1]), [true, false]);
  assert.ok(a.edges[0][0] > 200_000 && a.edges[0][0] < 200_400, `Flanke ${a.edges[0][0]}`);
  assert.deepEqual(b.edges, a.edges, 'zyklengenau gleich');
});

test('RCC-Reset als kurzer Impuls (setzen, gleich wieder löschen) setzt den ADC zurück (HAL_ADC_MspDeInit)', () => {
  const bus = createStm32c031Bus();
  const gpio = attachStm32c031Gpio(bus, { now: () => 0 });
  const adc = attachStm32c031Adc(bus, gpio, { now: () => 0, raise: () => {}, rcc: (o) => gpio.rccRegister(o) });
  bus.write32(0x4002_1040, 1 << 20);                            // ADCEN
  bus.write32(B + ADC_REG.CFGR1, ADC_CFGR1.CONT);
  bus.write32(B + ADC_REG.CR, ADC_CR.ADVREGEN);
  bus.write32(0x4002_1030, 1 << 20);                            // ADCRST setzen …
  bus.write32(0x4002_1030, 0);                                  // … und sofort lösen
  assert.equal(bus.read32(B + ADC_REG.CFGR1), 0);
  assert.equal(bus.read32(B + ADC_REG.CR), 0);
  assert.equal(adc.view().regulator, false);
});
