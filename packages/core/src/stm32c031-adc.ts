/**
 * ADC des STM32C031C6 (12 Bit, SAR, ein Wandler, bis zu 19 externe und 4 interne Kanäle) – seit 0.10.0.
 *
 * Quellen: RM0490 Rev 6, Kapitel 16 (16.4 Funktion, 16.6 Daten, 16.11 Interrupts, 16.12 Register, Tabelle 72 tSAR),
 * Speicherkarte (Basis 0x4001 2400, 1 KB), RCC_APBENR2/RCC_APBRSTR2 Bit 20 (6.4.11/6.4.15), RCC_CCIPR ADCSEL (6.4.20),
 * Vektortabelle Position 12 „ADC“ (Vektor 0x70); DS13867 Rev 4 Tabelle 12 (ADC_INx an den Pins), Tabelle 54
 * (tCAL = 82 Takte, tADCVREG_STUP ≤ 20 µs, tCONV = tSMPL + 12,5 Takte), Tabellen 5/6 (TS_CAL1, VREFINT_CAL),
 * Tabelle 27 (VREFINT 1,212 V typ.), Tabelle 57 (V30 = 0,76 V).
 *
 * Modelliert:
 * - Register ISR, IER, CR, CFGR1, CFGR2, SMPR, AWD1TR/AWD2TR/AWD3TR, CHSELR (beide Modi), DR, AWD2CR, AWD3CR,
 *   CALFACT, CCR mit Reset-Werten. Takt über RCC_APBENR2.ADCEN (aus: Lesen 0, Schreiben ignoriert),
 *   RCC_APBRSTR2.ADCRST hält den ADC im Reset (Kalibrierwert geht verloren).
 * - CR: ADVREGEN (rw), ADCAL/ADEN/ADSTART/ADSTP/ADDIS „rs“ (1 schreiben löst aus, 0 wirkt nicht).
 *   ADCAL nur bei ADEN = 0 und ADVREGEN = 1 → nach 82 ADC-Takten ADCAL = 0, EOCAL = 1, DR[6:0] = CALFACT = Faktor.
 *   ADEN nur bei ADVREGEN = 1, ADCAL = 0 und frühestens 4 ADC-Takte nach Ende der Kalibrierung (RM 16.4.4 „Caution“;
 *   die HAL setzt ADEN deshalb in der Warteschleife erneut) → ADRDY nach tSTAB.
 *   ADDIS nur bei ADEN = 1 und ADSTART = 0 → ADEN und ADDIS werden gelöscht. ADSTP bricht Wandlung und Folge ab.
 * - Kanalwahl: CHSELRMOD = 0 (Bitmaske, SCANDIR auf/ab) und CHSELRMOD = 1 (SQ1…SQ8, 0xF = Ende).
 *   Nach dem Schreiben von CHSELR oder dem Ändern von SCANDIR/CHSELRMOD wird die Einstellung nach 2 ADC-Takten
 *   übernommen (CCRDY = 1). ADSTART vor der Übernahme wird ignoriert (RM 16.4.12).
 * - Ablauf einer Wandlung: Start (Software, EXTEN = 00) → Verzögerung tLATR → Abtastzeit SMP1/SMP2 je Kanal (SMPSELx)
 *   → EOSMP; die Spannung wird im Zyklus am ENDE der Abtastzeit genommen → tSAR (12,5/10,5/8,5/6,5 Takte für
 *   12/10/8/6 Bit) → DR, EOC; nach dem letzten Kanal EOS. Einzel-, Dauer- (CONT) und unterbrochene Wandlung (DISCEN).
 *   ADSTART wird bei Einzelwandlung mit EOS gelöscht (DISCEN: mit EOC).
 * - DR: Auflösung RES (12/10/8/6 Bit), Ausrichtung ALIGN (rechts/links, RM Bild 43). Lesen von DR löscht EOC.
 *   Überlauf: EOC noch gesetzt bei neuem Ergebnis → OVR; OVRMOD = 0 behält den alten Wert, OVRMOD = 1 überschreibt.
 * - ISR-Flags löschen durch Schreiben von 1. Interrupt-Leitung = ISR & IER (pegelgesteuert wie beim Timer).
 * - ADC-Takt: CKMODE = 01/10/11 → PCLK/2, /4, /1 (PCLK = CPU-Takt); CKMODE = 00 → SYSCLK oder HSIKER
 *   (RCC_CCIPR.ADCSEL, HSIKERDIV aus RCC_CR) geteilt durch CCR.PRESC.
 * - Spannung am Pin: von außen gesetzte Analogspannung (`voltage`-Funktion des Simulators/der Szene, stetig in der
 *   Zeit); ohne Analogquelle der digitale Pegel am Pad (getrieben, von außen, Pull außer im Analogmodus) mit
 *   0 V / U_VDDA; ein offener Eingang liefert 0 V (Modellannahme, wie „offene Eingänge lesen 0“ im GPIO-Modell).
 * - Kennlinie (Entscheidung 0.10.0, Formelsammlung der Schüler): x = round(U_e / U_VDDA · (2^n − 1)), begrenzt auf
 *   0 … 2^n − 1. Wahlweise „ideal“: x = floor(U_e / U_LSB) mit U_LSB = U_VDDA / 2^n. Beide weichen höchstens um
 *   1 Stufe voneinander ab.
 * - Interne Kanäle: VIN[9] Temperatursensor 0,76 V (V30, nur mit CCR.TSEN), VIN[10] VREFINT 1,212 V (nur mit
 *   CCR.VREFEN), VIN[15] VDDA, VIN[16] VSSA = 0 V. Kalibrierwerte TS_CAL1 (0x1FFF 7568) und VREFINT_CAL (0x1FFF 756A)
 *   liegen als Nur-Lese-Speicher 0x1FFF 7500 … 0x1FFF 75FF vor, dazu die Flash-Größe (0x1FFF 75A0; übrige Bytes 0).
 * - Regel 0.8.1: Jede Änderung eines lesbaren Werts (Flags, DR, CR-Bits) liegt auf einem geplanten Zeitpunkt, der
 *   als Ereignis gemeldet wird (`ticksToNextEvent` → `cpu.eventSources`), und erhöht `bus.activity`.
 *   Kein Register ist `quietRead` (DR lesen löscht EOC): Abfrageschleifen auf EOC werden nie übersprungen.
 *
 * Modellannahmen (Zeiten, die RM/DS nicht genau nennen): tSTAB (ADEN → ADRDY) = 28 ADC-Takte (DS: „2 conversion
 * cycles“, hier 2 × 14 Takte), Übernahme der Kanalwahl (CCRDY) = 2 Takte, ADDIS und ADSTP wirken nach 2 Takten,
 * tLATR bei CKMODE = 00 = 2,5 Takte (DS: 2 … 3). Der Spannungsregler (ADVREGEN) ist sofort bereit (die
 * Wartezeit tADCVREG_STUP macht die Software selbst).
 *
 * NICHT modelliert: Analog-Watchdogs AWD1–3 (Register nur gespeichert, Flags nie gesetzt), DMA (DMAEN/DMACFG nur
 * gespeichert), Oversampler (OVSE … nur gespeichert, Ergebnis wie ohne), Hardware-Trigger (EXTEN ≠ 00: ADSTART wird
 * gesetzt, die Wandlung startet aber nie), Low-Power (AUTOFF, WAIT nur gespeichert), LFTRIG, Rauschen, Offset,
 * Verstärkungs- und Linearitätsfehler, Ladezeit des Abtastkondensators (Quellwiderstand), Wirkung der
 * Analogspannung auf den digitalen Eingang (IDR), Fehlbedienungen („undefinierter Zustand“ RM 16.4.7).
 */
import { Bus, STM32C031, type AccessSize, type Device } from './bus.ts';
import type { GpioPortName, Stm32C031GpioModel } from './stm32c031-gpio.ts';

export const STM32C031_ADC = {
  BASE: 0x4001_2400,
  SIZE: 0x400,
  /** RCC_APBENR2, Bit 20 ADCEN */
  RCC_ENR: 0x40,
  /** RCC_APBRSTR2, Bit 20 ADCRST */
  RCC_RSTR: 0x30,
  RCC_BIT: 20,
  /** RCC_CCIPR (ADCSEL Bits 31:30) */
  RCC_CCIPR: 0x54,
  IRQ: 12,
  /** Engineering-Bytes mit Kalibrierwerten (DS13867 Tabellen 5 und 6) */
  CAL_BASE: 0x1fff_7500,
  TS_CAL1: 0x1fff_7568,
  VREFINT_CAL: 0x1fff_756a,
  /** FSIZER: Größe des Flash-Speichers in KiB (RM0490 31.2) */
  FLASH_KB: 0x1fff_75a0,
} as const;

export const ADC_REG = {
  ISR: 0x00, IER: 0x04, CR: 0x08, CFGR1: 0x0c, CFGR2: 0x10, SMPR: 0x14, AWD1TR: 0x20, AWD2TR: 0x24,
  CHSELR: 0x28, AWD3TR: 0x2c, DR: 0x40, AWD2CR: 0xa0, AWD3CR: 0xa4, CALFACT: 0xb4, CCR: 0x308,
} as const;

export const ADC_ISR = { ADRDY: 1 << 0, EOSMP: 1 << 1, EOC: 1 << 2, EOS: 1 << 3, OVR: 1 << 4, AWD1: 1 << 7, AWD2: 1 << 8, AWD3: 1 << 9, EOCAL: 1 << 11, CCRDY: 1 << 13 } as const;
export const ADC_CR = { ADEN: 1 << 0, ADDIS: 1 << 1, ADSTART: 1 << 2, ADSTP: 1 << 4, ADVREGEN: 1 << 28, ADCAL: 1 << 31 } as const;
export const ADC_CFGR1 = { DMAEN: 1 << 0, DMACFG: 1 << 1, SCANDIR: 1 << 2, RES_SHIFT: 3, ALIGN: 1 << 5, EXTEN_SHIFT: 10, OVRMOD: 1 << 12, CONT: 1 << 13, WAIT: 1 << 14, AUTOFF: 1 << 15, DISCEN: 1 << 16, CHSELRMOD: 1 << 21 } as const;

/** Externe Kanäle → Pin (DS13867 Tabelle 12, „Additional functions“). */
export const ADC_CHANNEL_PINS: Readonly<Record<number, string>> = {
  0: 'PA0', 1: 'PA1', 2: 'PA2', 3: 'PA3', 4: 'PA4', 5: 'PA5', 6: 'PA6', 7: 'PA7', 8: 'PA8',
  11: 'PA11', 12: 'PA12', 13: 'PA13', 14: 'PA14', 17: 'PB0', 18: 'PB1', 19: 'PB2', 20: 'PB10', 21: 'PB11', 22: 'PB12',
};
/** Interne Kanäle (RM0490 16.4.8). */
export const ADC_INTERNAL_CHANNELS: Readonly<Record<number, string>> = { 9: 'Temperatursensor', 10: 'VREFINT', 15: 'VDDA', 16: 'VSSA' };

/** Kanalnummer eines Pins (z. B. "PA0" → 0) oder null. */
export function adcChannelOfPin(pin: string): number | null {
  for (const [ch, p] of Object.entries(ADC_CHANNEL_PINS)) if (p === pin) return Number(ch);
  return null;
}

/** Abtastzeiten SMPx = 0…7 in ADC-Takten (RM0490 16.12.6). */
export const ADC_SAMPLING_CYCLES = [1.5, 3.5, 7.5, 12.5, 19.5, 39.5, 79.5, 160.5] as const;
/** tSAR je RES = 0…3 (12/10/8/6 Bit) in ADC-Takten (RM0490 Tabelle 72). */
export const ADC_SAR_CYCLES = [12.5, 10.5, 8.5, 6.5] as const;
const PRESC_DIV = [1, 2, 4, 6, 8, 10, 12, 16, 32, 64, 128, 256];

export type AdcCharacteristic = 'formel' | 'ideal';

/** Interne Spannungen (DS13867): VREFINT typ. 1,212 V; Temperatursensor bei 30 °C 0,76 V. */
export const ADC_VREFINT_V = 1.212;
export const ADC_TS_V30 = 0.76;
/** Kalibrierwerte, gemessen bei VDDA = 3,0 V (DS13867 Tabellen 5/6) – im Modell aus den typischen Spannungen. */
export const ADC_VREFINT_CAL = Math.round(ADC_VREFINT_V / 3.0 * 4095);
export const ADC_TS_CAL1 = Math.round(ADC_TS_V30 / 3.0 * 4095);
/** Kalibrierfaktor, den die Kalibrierung im Modell liefert (DR[6:0], CALFACT; plausibel, fest). */
export const ADC_CAL_FACTOR = 0x3f;

/**
 * Rohwandelwert x für die Spannung `u` (Volt) bei Referenz `vref` und `bits` Bit.
 * 'formel': x = round(U_e / U_VCC · (2^n − 1)) (Formelsammlung); 'ideal': x = floor(U_e / U_LSB), U_LSB = U_VCC / 2^n.
 */
export function adcCode(u: number, vref: number, bits: number, characteristic: AdcCharacteristic = 'formel'): number {
  const max = (1 << bits) - 1;
  if (!(u > 0) || !(vref > 0)) return 0;
  const r = Math.min(u, vref) / vref;
  const x = characteristic === 'ideal' ? Math.floor(r * (1 << bits)) : Math.round(r * max);
  return Math.max(0, Math.min(max, x));
}

/** Eine abgeschlossene Wandlung (für Lupe, Szenen und Tests). */
export interface AdcConversion {
  /** fortlaufende Nummer ab 1 */
  seq: number;
  channel: number;
  /** Pin des Kanals (z. B. "PA0") oder null (interner Kanal) */
  pin: string | null;
  /** Spannung U_e am Ende der Abtastzeit in Volt */
  voltage: number;
  /** Referenz U_VDDA in Volt */
  vref: number;
  /** Auflösung n in Bit (RES) */
  bits: number;
  /** Rohwandelwert x (rechtsbündig, 0 … 2^n − 1) */
  code: number;
  /** Wert, wie er in DR steht (mit ALIGN) */
  dr: number;
  align: 'right' | 'left';
  /** Zyklus am Ende der Abtastzeit (Abtastzeitpunkt) */
  sampleCycle: number;
  /** Zyklus von EOC */
  cycle: number;
  /** Ergebnis wegen Überlauf (OVRMOD = 0) verworfen */
  discarded: boolean;
  characteristic: AdcCharacteristic;
}

export interface AdcView {
  clock: boolean;
  touched: boolean;
  regulator: boolean;
  calibrating: boolean;
  enabled: boolean;
  ready: boolean;
  converting: boolean;
  isr: number;
  ier: number;
  cr: number;
  cfgr1: number;
  cfgr2: number;
  smpr: number;
  chselr: number;
  dr: number;
  calfact: number;
  ccr: number;
  bits: number;
  align: 'right' | 'left';
  /** Kanäle der Folge in Wandlungsreihenfolge */
  sequence: number[];
  /** ADC-Takt in Hz */
  adcClockHz: number;
  conversions: number;
  last: AdcConversion | null;
  characteristic: AdcCharacteristic;
  cycle: number;
}

export interface AdcOptions {
  now: () => number;
  raise: (irq: number) => void;
  /** RCC-Register lesen (APBENR2, APBRSTR2, CCIPR, CR) */
  rcc: (offset: number) => number;
  irqBusy?: (irq: number) => boolean;
  /** CPU-/APB-Takt in Hz (Standard 48 MHz) */
  clockHz?: number;
  /** Analogspannung am Pin (z. B. "PA0") im Zyklus `cycle`; null = keine Analogquelle (dann digitaler Pegel) */
  voltage?: (pin: string, cycle: number) => number | null;
  /** U_VDDA = U_VREF+ in Volt (NUCLEO: 3,3 V) */
  vdda?: number;
  characteristic?: AdcCharacteristic;
  /** Jede abgeschlossene Wandlung (auch verworfene) */
  onConversion?: (c: AdcConversion) => void;
}

export interface Stm32C031AdcModel {
  sync(): void;
  tick(): void;
  /** CPU-Zyklen bis zur nächsten geplanten Änderung (Flag, DR, CR-Bit); Infinity = keine */
  ticksToNextEvent(): number;
  view(): AdcView;
  /** Letzte Wandlung oder null */
  readonly last: AdcConversion | null;
  /** Gespeicherte Wandlungen mit seq > after (höchstens die letzten 256) */
  conversionsSince(after: number): AdcConversion[];
  characteristic: AdcCharacteristic;
  /** Rückruf je abgeschlossener Wandlung (überschreibt `opt.onConversion`; null = keiner) */
  onConversion: ((c: AdcConversion) => void) | null;
  reset(): void;
}

type EvKind = 'rdy' | 'cal' | 'ccr' | 'dis' | 'stp' | 'smp' | 'eoc';
interface Ev { at: number; kind: EvKind }
interface Conv { ch: number; smpEnd: number; eoc: number; code: number; voltage: number; bits: number }

const lane = (size: AccessSize): number => (size === 4 ? 0xffff_ffff : (1 << (size * 8)) - 1);
const IER_MASK = 0x2b9f;
const ISR_MASK = 0x2b9f;
const CFGR1_MASK = 0x7ce1_fdff;
const CFGR2_MASK = 0xe000_03fd;
const SMPR_MASK = 0x7fff_ff77;
const CCR_MASK = 0x00fc_0000;
const T_STAB = 28, T_CAL = 82, T_CCRDY = 2, T_DIS = 2, T_STP = 2, T_CAL_LOCK = 4;

export function attachStm32c031Adc(bus: Bus, gpio: Stm32C031GpioModel | null, opt: AdcOptions): Stm32C031AdcModel {
  const clockHz = opt.clockHz ?? 48_000_000;
  const vdda = opt.vdda ?? 3.3;
  let characteristic: AdcCharacteristic = opt.characteristic ?? 'formel';
  const now = (): number => opt.now();

  // Register und Zustand
  let isr = 0, ier = 0, cfgr1 = 0, cfgr2 = 0, smpr = 0, chselr = 0, dr = 0, calfact = 0, ccr = 0;
  let awd1tr = 0x0fff_0000, awd2tr = 0x0fff_0000, awd3tr = 0x0fff_0000, awd2cr = 0, awd3cr = 0;
  let advregen = false, adcal = false, aden = false, addis = false, adstart = false, adstp = false;
  let ready = false;            // ADRDY-Zustand (unabhängig vom Flag, das die Software löschen kann)
  let readyAt = 0;              // Zyklus, ab dem der ADC bereit ist (geplant)
  let configPending = false;    // Kanalwahl noch nicht übernommen (CCRDY)
  let calLockUntil = -Infinity; // ADEN bis hierhin wirkungslos (4 Takte nach Kalibrierung)
  let touched = false;
  let events: Ev[] = [];
  let conv: Conv | null = null;
  let seq: number[] = [];
  let seqPos = 0;
  let line = false;
  let inReset = false;
  let nConv = 0;
  let log: AdcConversion[] = [];
  let last: AdcConversion | null = null;
  let onConv: ((c: AdcConversion) => void) | null = opt.onConversion ?? null;

  const clockOn = (): boolean => ((opt.rcc(STM32C031_ADC.RCC_ENR) >>> STM32C031_ADC.RCC_BIT) & 1) !== 0;
  const resetHeld = (): boolean => ((opt.rcc(STM32C031_ADC.RCC_RSTR) >>> STM32C031_ADC.RCC_BIT) & 1) !== 0;

  /** CPU-Takte je ADC-Takt */
  const cpuPerAdc = (): number => {
    const ck = cfgr2 >>> 30;
    if (ck === 1) return 2;
    if (ck === 2) return 4;
    if (ck === 3) return 1;
    const sel = opt.rcc(STM32C031_ADC.RCC_CCIPR) >>> 30;
    let src = clockHz;
    if (sel === 2) src = 48_000_000 / (((opt.rcc(0x00) >>> 5) & 7) + 1);   // HSIKER = HSI48 / HSIKERDIV
    const p = PRESC_DIV[(ccr >>> 18) & 0xf] ?? 1;
    return (clockHz / src) * p;
  };
  const latency = (): number => [2.5, 3.25, 3.125, 3.5][cfgr2 >>> 30];
  const resBits = (): number => [12, 10, 8, 6][(cfgr1 >>> 3) & 3];
  const sampling = (ch: number): number => {
    const sel = ch <= 22 ? (smpr >>> (8 + ch)) & 1 : 0;
    return ADC_SAMPLING_CYCLES[sel ? (smpr >>> 4) & 7 : smpr & 7];
  };

  const schedule = (at: number, kind: EvKind): void => {
    const e = { at: Math.ceil(at - 1e-9), kind };
    let i = events.length;
    while (i > 0 && events[i - 1].at > e.at) i--;
    events.splice(i, 0, e);
  };
  const cancel = (...kinds: EvKind[]): void => { events = events.filter((e) => !kinds.includes(e.kind)); };

  const updateLine = (): void => {
    const l = (isr & ier & ISR_MASK) !== 0;
    if (l && !line) opt.raise(STM32C031_ADC.IRQ);
    line = l;
  };

  /** Kanalfolge aus CHSELR/SCANDIR/CHSELRMOD */
  const buildSequence = (): number[] => {
    const out: number[] = [];
    if (cfgr1 & ADC_CFGR1.CHSELRMOD) {
      for (let i = 0; i < 8; i++) {
        const c = (chselr >>> (i * 4)) & 0xf;
        if (c === 0xf) break;
        out.push(c);
      }
    } else {
      for (let c = 0; c <= 22; c++) if ((chselr >>> c) & 1) out.push(c);
      if (cfgr1 & ADC_CFGR1.SCANDIR) out.reverse();
    }
    return out;
  };

  /** Spannung des Kanals im Zyklus `cycle` */
  const channelVoltage = (ch: number, cycle: number): number => {
    if (ch === 9) return (ccr & (1 << 23)) ? ADC_TS_V30 : 0;
    if (ch === 10) return (ccr & (1 << 22)) ? ADC_VREFINT_V : 0;
    if (ch === 15) return vdda;
    if (ch === 16) return 0;
    const pin = ADC_CHANNEL_PINS[ch];
    if (!pin) return 0;
    const a = opt.voltage?.(pin, cycle);
    if (a !== null && a !== undefined && Number.isFinite(a)) return Math.max(0, Math.min(vdda, a));
    if (!gpio) return 0;
    const lv = gpio.padLevel(pin[1] as GpioPortName, Number(pin.slice(2)));
    return lv === true ? vdda : 0;
  };

  const startConversion = (t: number): void => {
    const ch = seq[seqPos];
    const k = cpuPerAdc();
    const smpEnd = t + sampling(ch) * k;
    const eoc = smpEnd + ADC_SAR_CYCLES[(cfgr1 >>> 3) & 3] * k;
    conv = { ch, smpEnd, eoc, code: 0, voltage: 0, bits: resBits() };
    schedule(smpEnd, 'smp');
    schedule(eoc, 'eoc');
  };

  const beginSequence = (t: number): void => {
    seq = buildSequence();
    if (seqPos >= seq.length) seqPos = 0;
    if (seq.length === 0) return;                  // keine Kanäle: ADSTART bleibt gesetzt, nichts passiert
    startConversion(t);
  };

  const formatDr = (code: number, bits: number): number => {
    if (!(cfgr1 & ADC_CFGR1.ALIGN)) return code;
    return (code << (bits === 6 ? 2 : 16 - bits)) & 0xffff;
  };

  const process = (e: Ev): void => {
    bus.activity++;
    switch (e.kind) {
      case 'rdy':
        if (aden && !addis) { ready = true; isr |= ADC_ISR.ADRDY; }
        break;
      case 'cal':
        adcal = false;
        isr |= ADC_ISR.EOCAL;
        dr = ADC_CAL_FACTOR;
        calfact = ADC_CAL_FACTOR;
        calLockUntil = e.at + T_CAL_LOCK * cpuPerAdc();
        break;
      case 'ccr':
        configPending = false;
        isr |= ADC_ISR.CCRDY;
        break;
      case 'dis':
        aden = false; addis = false; ready = false;
        break;
      case 'stp':
        adstp = false; adstart = false; seqPos = 0;
        break;
      case 'smp': {
        if (!conv) break;
        isr |= ADC_ISR.EOSMP;
        conv.voltage = channelVoltage(conv.ch, e.at);
        conv.code = adcCode(conv.voltage, vdda, conv.bits, characteristic);
        break;
      }
      case 'eoc': {
        if (!conv) break;
        const c = conv;
        conv = null;
        if (isr & ADC_ISR.EOC) isr |= ADC_ISR.OVR;
        const discarded = !(cfgr1 & ADC_CFGR1.OVRMOD) && (isr & ADC_ISR.OVR) !== 0;   // OVRMOD = 0: bei OVR alter Wert bleibt
        const word = formatDr(c.code, c.bits);
        if (!discarded) { dr = word; isr |= ADC_ISR.EOC; }
        const rec: AdcConversion = {
          seq: ++nConv, channel: c.ch, pin: ADC_CHANNEL_PINS[c.ch] ?? null, voltage: c.voltage, vref: vdda,
          bits: c.bits, code: c.code, dr: word, align: (cfgr1 & ADC_CFGR1.ALIGN) ? 'left' : 'right',
          sampleCycle: Math.ceil(c.smpEnd - 1e-9), cycle: e.at, discarded, characteristic,
        };
        last = rec;
        log.push(rec);
        if (log.length > 256) log = log.slice(-256);
        onConv?.(rec);
        seqPos++;
        const endSeq = seqPos >= seq.length;
        if (endSeq) { isr |= ADC_ISR.EOS; seqPos = 0; }
        if (cfgr1 & ADC_CFGR1.DISCEN) {
          adstart = false;                          // unterbrochen: eine Wandlung je Start
        } else if (endSeq) {
          if (cfgr1 & ADC_CFGR1.CONT) beginSequence(c.eoc);
          else adstart = false;
        } else {
          startConversion(c.eoc);
        }
        break;
      }
    }
  };

  const fullReset = (): void => {
    isr = ier = cfgr1 = cfgr2 = smpr = chselr = dr = calfact = ccr = 0;
    awd1tr = awd2tr = awd3tr = 0x0fff_0000;
    awd2cr = awd3cr = 0;
    advregen = adcal = aden = addis = adstart = adstp = false;
    ready = false; readyAt = 0; configPending = false; calLockUntil = -Infinity;
    events = []; conv = null; seq = []; seqPos = 0;
    if (line) line = false;
    touched = false;
  };

  const sync = (): void => {
    if (resetHeld()) {
      if (!inReset) { fullReset(); inReset = true; bus.activity++; }
      return;
    }
    inReset = false;
    const n = now();
    while (events.length > 0 && events[0].at <= n) process(events.shift()!);
    updateLine();
  };

  const crValue = (): number =>
    ((adcal ? ADC_CR.ADCAL : 0) | (advregen ? ADC_CR.ADVREGEN : 0) | (adstp ? ADC_CR.ADSTP : 0) |
     (adstart ? ADC_CR.ADSTART : 0) | (addis ? ADC_CR.ADDIS : 0) | (aden ? ADC_CR.ADEN : 0)) >>> 0;

  const readReg = (reg: number, sideEffects: boolean): number => {
    switch (reg) {
      case ADC_REG.ISR: return isr;
      case ADC_REG.IER: return ier;
      case ADC_REG.CR: return crValue();
      case ADC_REG.CFGR1: return cfgr1;
      case ADC_REG.CFGR2: return cfgr2;
      case ADC_REG.SMPR: return smpr;
      case ADC_REG.AWD1TR: return awd1tr;
      case ADC_REG.AWD2TR: return awd2tr;
      case ADC_REG.AWD3TR: return awd3tr;
      case ADC_REG.CHSELR: return chselr;
      case ADC_REG.DR:
        if (sideEffects) isr &= ~ADC_ISR.EOC;      // RM 16.12.1: Lesen von DR löscht EOC
        return dr;
      case ADC_REG.AWD2CR: return awd2cr;
      case ADC_REG.AWD3CR: return awd3cr;
      case ADC_REG.CALFACT: return calfact;
      case ADC_REG.CCR: return ccr;
      default: return 0;
    }
  };

  const writeCr = (v: number): void => {
    const t = now();
    const k = cpuPerAdc();
    if (!aden && !adcal) advregen = (v & ADC_CR.ADVREGEN) !== 0;     // ADVREGEN nur bei ausgeschaltetem ADC
    if ((v & ADC_CR.ADCAL) && !adcal && !aden && advregen && !(cfgr1 & ADC_CFGR1.AUTOFF)) {
      adcal = true;
      schedule(t + T_CAL * k, 'cal');
    }
    if ((v & ADC_CR.ADEN) && !aden && !adcal && advregen && t >= calLockUntil) {
      aden = true;
      ready = false;
      readyAt = t + T_STAB * k;
      schedule(readyAt, 'rdy');
    }
    if ((v & ADC_CR.ADSTART) && aden && !addis && !adstart && !configPending) {
      adstart = true;
      const ext = (cfgr1 >>> ADC_CFGR1.EXTEN_SHIFT) & 3;
      if (ext === 0) beginSequence(Math.max(t, readyAt) + latency() * k);
      // EXTEN ≠ 00: Hardware-Trigger NICHT modelliert – die Wandlung startet nie.
    }
    if ((v & ADC_CR.ADSTP) && adstart && !addis && !adstp) {
      adstp = true;
      conv = null;
      cancel('smp', 'eoc');
      schedule(t + T_STP * k, 'stp');
    }
    if ((v & ADC_CR.ADDIS) && aden && !adstart && !addis) {
      addis = true;
      cancel('rdy');
      schedule(t + T_DIS * k, 'dis');
    }
  };

  const configChanged = (): void => {
    configPending = true;
    cancel('ccr');
    schedule(now() + T_CCRDY * cpuPerAdc(), 'ccr');
  };

  const writeReg = (reg: number, v: number): void => {
    touched = true;
    switch (reg) {
      case ADC_REG.ISR: isr &= ~(v & ISR_MASK); break;              // rc_w1
      case ADC_REG.IER: ier = v & IER_MASK; break;
      case ADC_REG.CR: writeCr(v >>> 0); break;
      case ADC_REG.CFGR1: {
        const old = cfgr1;
        cfgr1 = (v & CFGR1_MASK) >>> 0;
        if ((old ^ cfgr1) & (ADC_CFGR1.SCANDIR | ADC_CFGR1.CHSELRMOD)) configChanged();
        break;
      }
      case ADC_REG.CFGR2: cfgr2 = (v & CFGR2_MASK) >>> 0; break;
      case ADC_REG.SMPR: smpr = (v & SMPR_MASK) >>> 0; break;
      case ADC_REG.AWD1TR: awd1tr = v & 0x0fff_0fff; break;
      case ADC_REG.AWD2TR: awd2tr = v & 0x0fff_0fff; break;
      case ADC_REG.AWD3TR: awd3tr = v & 0x0fff_0fff; break;
      case ADC_REG.CHSELR: chselr = v >>> 0; configChanged(); break;
      case ADC_REG.AWD2CR: awd2cr = v & 0x7f_ffff; break;
      case ADC_REG.AWD3CR: awd3cr = v & 0x7f_ffff; break;
      case ADC_REG.CALFACT: calfact = v & 0x7f; break;
      case ADC_REG.CCR: ccr = (v & CCR_MASK) >>> 0; break;
      default: break;
    }
  };

  const dev: Device = {
    read(offset, size) {
      sync();
      if (!clockOn() || inReset) return 0;
      const reg = offset & ~3;
      const w = readReg(reg, true);
      if (reg === ADC_REG.DR) updateLine();
      return (w >>> ((offset & 3) * 8)) & lane(size);
    },
    write(offset, size, value) {
      sync();
      if (!clockOn() || inReset) return;
      const reg = offset & ~3;
      const sh = (offset & 3) * 8;
      const m = (lane(size) << sh) >>> 0;
      // ISR (rc_w1) und CR (rs): nicht geschriebene Bytes dürfen nichts auslösen
      const base = reg === ADC_REG.ISR || reg === ADC_REG.CR ? 0 : readReg(reg, false);
      let word = ((base & ~m) | ((value << sh) & m)) >>> 0;
      if (reg === ADC_REG.CR && size !== 4 && !(m & ADC_CR.ADVREGEN)) word |= advregen ? ADC_CR.ADVREGEN : 0;
      writeReg(reg, word);
      updateLine();
    },
  };
  bus.mapDevice('ADC', STM32C031_ADC.BASE, STM32C031_ADC.SIZE, dev);
  // RCC_APBRSTR2.ADCRST: auch ein kurzer Reset-Impuls ohne ADC-Zugriff dazwischen setzt den ADC zurück
  if (gpio) {
    const prev = gpio.onRccWrite;
    gpio.onRccWrite = (off) => { prev?.(off); if (off === STM32C031_ADC.RCC_RSTR) sync(); };
  }

  // Engineering-Bytes mit TS_CAL1 und VREFINT_CAL (nur lesbar)
  const cal = new Uint8Array(0x100);
  const put16 = (addr: number, v: number): void => { const o = addr - STM32C031_ADC.CAL_BASE; cal[o] = v & 0xff; cal[o + 1] = v >>> 8; };
  put16(STM32C031_ADC.TS_CAL1, ADC_TS_CAL1);
  put16(STM32C031_ADC.VREFINT_CAL, ADC_VREFINT_CAL);
  put16(STM32C031_ADC.FLASH_KB, STM32C031.FLASH_SIZE / 1024);   // seit 0.27.0: vorher 0, EEPROM.read() griff dann daneben (HardFault)
  bus.mapMemory('Systemspeicher (Kalibrierwerte)', STM32C031_ADC.CAL_BASE, cal, true);

  return {
    sync,
    tick() {
      if (events.length > 0 && now() >= events[0].at) sync();
      if (line && opt.irqBusy && !opt.irqBusy(STM32C031_ADC.IRQ)) opt.raise(STM32C031_ADC.IRQ);
    },
    ticksToNextEvent() {
      sync();
      if (events.length === 0) return Infinity;
      return Math.max(1, events[0].at - now());
    },
    get last() { return last; },
    conversionsSince(after: number) { return log.filter((c) => c.seq > after); },
    get onConversion() { return onConv; },
    set onConversion(f) { onConv = f; },
    get characteristic() { return characteristic; },
    set characteristic(v: AdcCharacteristic) { characteristic = v === 'ideal' ? 'ideal' : 'formel'; },
    view(): AdcView {
      sync();
      return {
        clock: clockOn(), touched, regulator: advregen, calibrating: adcal, enabled: aden, ready, converting: adstart,
        isr, ier, cr: crValue(), cfgr1, cfgr2, smpr, chselr, dr, calfact, ccr,
        bits: resBits(), align: (cfgr1 & ADC_CFGR1.ALIGN) ? 'left' : 'right',
        sequence: buildSequence(), adcClockHz: clockHz / cpuPerAdc(), conversions: nConv, last, characteristic,
        cycle: now(),
      };
    },
    reset() { fullReset(); nConv = 0; log = []; last = null; inReset = false; },
  };
}
