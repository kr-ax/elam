/**
 * Timer des STM32C031C6: TIM1, TIM3, TIM14, TIM16, TIM17 (Zeitbasis und Vergleich).
 *
 * Quelle: RM0490 Rev 6, Kapitel 17 (TIM1), 18 (TIM2/TIM3), 19 (TIM14), 20 (TIM15/16/17);
 * Basisadressen Tabelle 3, Vektortabelle Tabelle 56, RCC_APBENR1/2 (6.4.14/6.4.15).
 *
 * | Timer | Basis       | Takt (RCC)            | IRQ                               | Kanäle | Zählrichtung          |
 * |-------|-------------|-----------------------|-----------------------------------|--------|-----------------------|
 * | TIM1  | 0x4001 2C00 | APBENR2 (0x40) Bit 11 | 13 TIM1_BRK_UP_TRG_COM, 14 TIM1_CC | 4 (+5,6)| auf/ab/zentriert, RCR |
 * | TIM3  | 0x4000 0400 | APBENR1 (0x3C) Bit 1  | 16 TIM3                           | 4      | auf/ab/zentriert      |
 * | TIM14 | 0x4000 2000 | APBENR2 (0x40) Bit 15 | 19 TIM14                          | 1      | nur auf               |
 * | TIM16 | 0x4001 4400 | APBENR2 (0x40) Bit 17 | 21 TIM16                          | 1      | nur auf, RCR          |
 * | TIM17 | 0x4001 4800 | APBENR2 (0x40) Bit 18 | 22 TIM17                          | 1      | nur auf, RCR          |
 *
 * Alle Zähler, PSC, ARR und CCR sind 16 Bit breit (TIM2 mit 32 Bit gibt es beim C031 nicht).
 *
 * Modelliert (Zeitbasis, RM0490 18.3.1–18.3.3):
 * - Vorteiler: eigener Zähler 0..PSC; jeder (PSC+1)-te Timertakt ist ein Zähltakt (CK_CNT = f / (PSC+1)).
 *   PSC ist immer gepuffert: ein neuer Wert wirkt erst ab dem nächsten Update-Ereignis (UEV).
 * - Zähler CNT: aufwärts 0..ARR (Überlauf beim Schritt von ARR auf 0), abwärts ARR..0 (Unterlauf beim
 *   Schritt von 0 auf ARR), zentriert (CMS ≠ 0) 0 → ARR → 0 mit Ereignis an beiden Enden. ARR = 0 hält den Zähler an.
 * - ARR-Puffer (ARPE): ohne ARPE wirkt ein neuer ARR sofort, mit ARPE erst ab dem nächsten UEV.
 * - Update-Ereignis: lädt PSC, ARR (bei ARPE), CCRx (bei OCxPE) und RCR in die wirksamen Register, setzt UIF.
 *   UDIS unterdrückt UEV (der Zähler beginnt trotzdem neu). URS = 1: nur Über-/Unterlauf setzt UIF, nicht UG.
 *   OPM: CEN wird beim UEV gelöscht. RCR (TIM1/16/17): UEV erst nach RCR+1 Überläufen.
 *   Die Schattenregister werden VOR dem Neuladen des Zählers und vor dem Vergleich übernommen (seit 0.27.0), ein neuer
 *   ARR/CCRx gilt also schon für die Periode, die mit dem UEV beginnt (18.3.2 „so that the next period is the expected one“).
 * - EGR.UG: Vorteiler- und Zähler neu (0, abwärts: ARR), UEV wie oben. EGR.CCxG setzt CCxIF.
 * - Vergleich (Kanal als Ausgang, CCxS = 00): CCxIF, sobald CNT den Wert CCRx erreicht; zentriert je nach CMS nur abwärts
 *   (01), nur aufwärts (10) oder beides (11). CCRx > ARR: CCxIF beim Überlauf, abwärts beim Unterlauf (seit 0.27.0).
 * - Interrupt: Leitung = (SR & DIER) für UIF/TIF/CCxIF. Pegelgesteuert wie in der Hardware: Solange
 *   Flag und Freigabe gesetzt sind, wird der IRQ nach dem Ende des Handlers erneut angefordert.
 * - Takt: Timertakt = CPU-Takt (APB-Vorteiler 1). Bei ausgeschaltetem RCC-Takt: Lesen 0, Schreiben
 *   ignoriert, der Zähler steht (Modellannahme wie bei GPIO/USART).
 * - Zeitsprünge (Warteschleifen/WFI überspringen) rechnet das Modell in einem Schritt, ohne jeden Takt
 *   einzeln zu zählen; das Ergebnis ist dasselbe wie beim taktweisen Zählen (Test vergleicht beides).
 *
 * Ausgangsstufe (seit 0.9.0, RM0490 18.3.9–18.3.11 „Output compare mode“, „PWM mode“; TIM1 17.3.x; BDTR.MOE):
 * - OCxREF je Kanal 1–4 nach OCxM (CCMRx Bits 6:4 bzw. 14:12, Bit 16 bzw. 24):
 *   0000 eingefroren, 0001 aktiv bei Gleichheit, 0010 inaktiv bei Gleichheit, 0011 umschalten,
 *   0100 erzwungen inaktiv, 0101 erzwungen aktiv, 0110 PWM-Modus 1, 0111 PWM-Modus 2.
 *   PWM 1 aufwärts: OCxREF = 1 solange CNT < CCRx (CCRx > ARR → immer 1, CCRx = 0 → immer 0);
 *   abwärts: OCxREF = 1 solange CNT ≤ CCRx. PWM 2 ist das Gegenteil. Zentriert gilt je nach momentaner Richtung die
 *   eine oder die andere Regel (Bild 93; bis 0.26.0 galt auch abwärts CNT < CCRx, der Puls war einen Schritt zu kurz).
 * - Pin-Signal OCx = OCxREF XOR CCxP, nur wenn CCxE = 1 und (TIM1/16/17) BDTR.MOE = 1; sonst wird der Pin
 *   nicht getrieben (`outputLevel` = null).
 * - Gegentaktausgang OCxN (seit 0.22.0; TIM1 Kanal 1–3, TIM16/17 Kanal 1, RM0490 Tabelle „Output control bits for
 *   complementary OCx and OCxN channels“, MOE = 1): nur CCxNE = 1 → OCxN = OCxREF XOR CCxNP; CCxE = CCxNE = 1 →
 *   OCxN = nicht OCxREF, XOR CCxNP (ohne Totzeit). `analogWrite` an D10 (PB0) und D11 (PA7) nutzt diese Ausgänge.
 * - Jede Änderung eines Ausgangs meldet das Modell zyklengenau über `onOutput(cycle)` (GPIO protokolliert die
 *   Flanke und erhöht `bus.activity`). Der Zeitpunkt der nächsten möglichen Änderung zählt zu
 *   `ticksToNextIrqEvent` (Ereignisquelle der CPU), damit Warteschleifen nie über eine Flanke springen
 *   (Regel 0.8.1). Solange ein Ausgang eingeschaltet ist, rechnet das Modell Periode für Periode.
 *
 * Eingangserfassung (seit 0.13.0, RM0490 18.3.6 „Input capture mode“, 17.3.x für TIM1):
 * - Kanal als Eingang: CCxS = 01 → ICx von TIx (eigener Pin), CCxS = 10 → von TIy (Nachbarkanal: 1↔2, 3↔4).
 *   CCxS = 11 (TRC) wird nicht ausgewertet.
 * - Flanke nach CCxP/CCxNP: 00 steigend, 01 fallend, 11 beide (10 reserviert, wie steigend behandelt).
 * - ICxPSC: nur jede 1./2./4./8. gültige Flanke löst aus; der Zähler wird mit CCxE = 0 zurückgesetzt.
 * - Erfassung (nur bei CCxE = 1): CCRx = CNT im Zyklus der Flanke, CCxIF = 1; war CCxIF schon gesetzt, auch
 *   CCxOF = 1 (Überfassung). Lesen von CCRx löscht CCxIF (RM0490: „cleared by reading CCRx“). EGR.CCxG im
 *   Eingangsmodus erfasst ebenfalls (Software-Erfassung).
 * - Die Flanke kommt vom GPIO-Pin im AF-Modus mit dem passenden Kanal (`inputEdge`, stm32c031-tim-pins.ts). Pegel-
 *   änderungen von außen meldet die Szene vorher als Ereignis (Regel 0.8.1), der Timer rechnet bis zum Flankenzyklus.
 *
 * NICHT modelliert: Totzeit, Break/Break2, OSSI/OSSR (Pegel im Ruhezustand), OCxCE/ETR-Löschen,
 * OCxM ≥ 1000 (wiederauslösbarer Einzelpuls, kombinierte und asymmetrische PWM – wirken wie „eingefroren“),
 * Eingangsfilter ICxF und Abtasttakt CKD (Flanke wirkt sofort), TI1-XOR (CR2.TI1S), TISEL ≠ 0, Encoder, Slave-/Master-Modus und Trigger (SMCR, CR2 nur gespeichert), DMA, CKD,
 * Taktquelle außer intern, Kanäle 5/6 von TIM1 (CCR5/6 nur gespeichert, keine Pins), Reset über RCC_APBRSTRx.
 */
import { Bus, type AccessSize, type Device } from './bus.ts';

export interface TimerConfig {
  name: string;
  base: number;
  /** RCC-Taktfreigabe: Offset (APBENR1 = 0x3C, APBENR2 = 0x40) und Bit */
  rccOffset: number;
  rccBit: number;
  /** IRQ für Update (und bei den kleinen Timern für alles) */
  irq: number;
  /** IRQ für Capture/Compare (nur TIM1 hat einen eigenen) */
  irqCc: number;
  irqName: string;
  /** Anzahl Vergleichskanäle mit Flag/Interrupt */
  channels: number;
  /** Zählrichtung abwärts / zentriert möglich (TIM1, TIM3) */
  upDown: boolean;
  /** Wiederholungszähler RCR vorhanden (TIM1, TIM16, TIM17) */
  repetition: boolean;
}

export const STM32C031_TIM1: TimerConfig = { name: 'TIM1', base: 0x4001_2c00, rccOffset: 0x40, rccBit: 11, irq: 13, irqCc: 14, irqName: 'TIM1_BRK_UP_TRG_COM', channels: 4, upDown: true, repetition: true };
export const STM32C031_TIM3: TimerConfig = { name: 'TIM3', base: 0x4000_0400, rccOffset: 0x3c, rccBit: 1, irq: 16, irqCc: 16, irqName: 'TIM3', channels: 4, upDown: true, repetition: false };
export const STM32C031_TIM14: TimerConfig = { name: 'TIM14', base: 0x4000_2000, rccOffset: 0x40, rccBit: 15, irq: 19, irqCc: 19, irqName: 'TIM14', channels: 1, upDown: false, repetition: false };
export const STM32C031_TIM16: TimerConfig = { name: 'TIM16', base: 0x4001_4400, rccOffset: 0x40, rccBit: 17, irq: 21, irqCc: 21, irqName: 'TIM16', channels: 1, upDown: false, repetition: true };
export const STM32C031_TIM17: TimerConfig = { name: 'TIM17', base: 0x4001_4800, rccOffset: 0x40, rccBit: 18, irq: 22, irqCc: 22, irqName: 'TIM17', channels: 1, upDown: false, repetition: true };
export const STM32C031_TIMERS: readonly TimerConfig[] = [STM32C031_TIM1, STM32C031_TIM3, STM32C031_TIM14, STM32C031_TIM16, STM32C031_TIM17];

export const TIM_REG = {
  CR1: 0x00, CR2: 0x04, SMCR: 0x08, DIER: 0x0c, SR: 0x10, EGR: 0x14, CCMR1: 0x18, CCMR2: 0x1c, CCER: 0x20,
  CNT: 0x24, PSC: 0x28, ARR: 0x2c, RCR: 0x30, CCR1: 0x34, CCR2: 0x38, CCR3: 0x3c, CCR4: 0x40, BDTR: 0x44,
  DCR: 0x48, DMAR: 0x4c, OR1: 0x50, CCMR3: 0x54, CCR5: 0x58, CCR6: 0x5c, AF1: 0x60, AF2: 0x64, TISEL: 0x68,
} as const;

export const CR1_CEN = 1 << 0;
export const CR1_UDIS = 1 << 1;
export const CR1_URS = 1 << 2;
export const CR1_OPM = 1 << 3;
export const CR1_DIR = 1 << 4;
export const CR1_CMS = 3 << 5;
export const CR1_ARPE = 1 << 7;
export const CR1_UIFREMAP = 1 << 11;
export const SR_UIF = 1 << 0;
export const SR_TIF = 1 << 6;
export const DIER_UIE = 1 << 0;
export const EGR_UG = 1 << 0;

/** Zustand eines Timers für die Lehransicht. */
export interface TimerView {
  name: string;
  irq: number;
  irqCc: number;
  irqName: string;
  /** Takt über RCC eingeschaltet */
  clock: boolean;
  /** Seit dem Reset hat die Firmware ein Register beschrieben */
  touched: boolean;
  /** Timertakt (Eingang des Vorteilers) in Hz */
  clockHz: number;
  cen: boolean;
  mode: 'up' | 'down' | 'center';
  /** Aktuelle Zählrichtung (bei zentriert wechselnd) */
  down: boolean;
  opm: boolean;
  arpe: boolean;
  urs: boolean;
  udis: boolean;
  /** PSC, wie zuletzt geschrieben (Vorlade-Register) */
  psc: number;
  /** PSC, der gerade wirkt (Schattenregister) */
  pscActive: number;
  /** Stand des Vorteiler-Zählers 0..pscActive */
  pscCount: number;
  cnt: number;
  arr: number;
  arrActive: number;
  rcr: number;
  repCount: number;
  sr: number;
  dier: number;
  /** CCR1..n (Vorlade-Register) und ob der Kanal als Ausgang (Vergleich) eingestellt ist */
  ccr: number[];
  ccrActive: number[];
  ccOutput: boolean[];
  /** Anzahl Update-Ereignisse seit dem Reset */
  updates: number;
  /** Zyklen der letzten Update-Ereignisse (älteste zuerst, höchstens 8) */
  updateCycles: number[];
  /** Anzahl Vergleichstreffer je Kanal */
  ccMatches: number[];
  /** Ausgang je Kanal: Pegel am Pin-Signal OCx, null = nicht eingeschaltet (CCxE/MOE) */
  outputs: Array<boolean | null>;
  /** Kanal als Eingang (Erfassung, CCxS ≠ 00) – seit 0.13.0 */
  ccInput: boolean[];
  /** Anzahl Erfassungen je Kanal seit dem Reset – seit 0.13.0 */
  captures: number[];
  /** Zyklus, auf den sich der Zustand bezieht */
  cycle: number;
}

export interface TimerOptions {
  /** Zyklenzähler der CPU = Timertakte */
  now: () => number;
  /** Interrupt-Anforderung an den NVIC */
  raise: (irq: number) => void;
  /** Liest ein RCC-Register (Takt-Freigabe) */
  rcc: (offset: number) => number;
  /** true, solange der IRQ im NVIC ansteht oder sein Handler läuft (für Pegel-Verhalten) */
  irqBusy?: (irq: number) => boolean;
  /** Timertakt in Hz (für die Anzeige) */
  clockHz?: number;
  /** Ein Ausgang OCx hat sich geändert (Zyklus der Änderung); für GPIO-Pins im AF-Modus */
  onOutput?: (cycle: number) => void;
  /** `due` kann nach vorn gerückt sein: `tick()` nach diesem Befehl wieder aufrufen (seit 0.27.0) */
  wake?: () => void;
}

export interface Stm32C031TimerModel {
  readonly config: TimerConfig;
  /** Zustand auf den aktuellen Zyklus bringen */
  sync(): void;
  view(): TimerView;
  /** Timertakte bis zum nächsten Ereignis, das einen Interrupt auslösen oder einen Ausgang ändern kann (Infinity = keins) */
  ticksToNextIrqEvent(): number;
  /** Pegel des Ausgangs OCx (Kanal 0..3), null = nicht eingeschaltet. Ohne Nachrechnen (Stand der letzten Meldung). */
  outputLevel(ch: number): boolean | null;
  /** Pegel des Gegentaktausgangs OCxN (Kanal 0..2), null = nicht eingeschaltet oder nicht vorhanden */
  outputLevelN(ch: number): boolean | null;
  /** Prüft nach jedem CPU-Schritt, ob ein Ereignis fällig ist (vom Simulator aufzurufen) */
  tick(): void;
  /** Zyklus, vor dem `tick()` nichts zu tun hat (seit 0.27.0); Infinity = gar nichts. Ändert er sich nach vorn, meldet das `opt.wake`. */
  readonly due: number;
  /**
   * Flanke am Eingang TIx (ti = 0..3, also TI1..TI4) im aktuellen Zyklus (seit 0.13.0, Input Capture).
   * `level` = neuer Pegel (true = steigende Flanke).
   */
  inputEdge(ti: number, level: boolean): void;
  /** true, wenn mindestens ein Kanal als Eingang mit CCxE = 1 eingestellt ist (billige Vorabprüfung) */
  hasInputs(): boolean;
  reset(): void;
}

const M16 = 0xffff;
const lane = (size: AccessSize): number => (size === 4 ? 0xffff_ffff : (1 << (size * 8)) - 1);

export function attachStm32c031Timer(bus: Bus, cfg: TimerConfig, opt: TimerOptions): Stm32C031TimerModel {
  const nch = cfg.channels;
  let cr1 = 0, cr2 = 0, smcr = 0, dier = 0, sr = 0, ccmr1 = 0, ccmr2 = 0, ccmr3 = 0, ccer = 0;
  let cnt = 0, psc = 0, pscActive = 0, pscCnt = 0, arr = M16, arrActive = M16, rcr = 0, rcrActive = 0, repCnt = 0;
  let bdtr = 0, dcr = 0, or1 = 0, af1 = 0, af2 = 0, tisel = 0;
  const ccr = [0, 0, 0, 0, 0, 0];
  const ccrActive = [0, 0, 0, 0, 0, 0];
  let down = false;          // aktuelle Richtung im zentrierten Betrieb
  let last = opt.now();      // Zyklus, bis zu dem gerechnet ist
  let touched = false;
  let updates = 0;
  let updateCycles: number[] = [];
  const ccMatches = [0, 0, 0, 0];
  const captures = [0, 0, 0, 0];
  const icCount = [0, 0, 0, 0];        // Flanken für den Eingangs-Vorteiler ICxPSC
  let lineUp = false;
  let lineCc = false;
  let nextCheck = Infinity;
  const ref = [false, false, false, false];            // OCxREF für Modi außer PWM
  const outCache: Array<boolean | null> = [null, null, null, null];
  const outCacheN: Array<boolean | null> = [null, null, null];
  const hasMoe = cfg.repetition;                       // TIM1, TIM16, TIM17 haben BDTR.MOE

  const clockOn = (): boolean => ((opt.rcc(cfg.rccOffset) >>> cfg.rccBit) & 1) !== 0;
  const center = (): boolean => cfg.upDown && (cr1 & CR1_CMS) !== 0;
  const dirDown = (): boolean => (center() ? down : cfg.upDown && (cr1 & CR1_DIR) !== 0);
  const isOutput = (ch: number): boolean => {
    const m = ch < 2 ? ccmr1 : ch < 4 ? ccmr2 : ccmr3;
    return ((m >>> ((ch & 1) * 8)) & 3) === 0;
  };
  /** CCxS des Kanals (0 = Ausgang, 1 = TIx, 2 = TIy, 3 = TRC) */
  const ccSel = (ch: number): number => {
    const m = ch < 2 ? ccmr1 : ch < 4 ? ccmr2 : ccmr3;
    return (m >>> ((ch & 1) * 8)) & 3;
  };
  /** Erfassung: CCRx = CNT, CCxIF; Überfassung CCxOF, wenn CCxIF noch gesetzt ist */
  const capture = (ch: number): void => {
    const f = 1 << (ch + 1);
    if (sr & f) sr |= 1 << (ch + 9);
    sr |= f;
    ccr[ch] = cnt;
    ccrActive[ch] = cnt;
    captures[ch]++;
  };
  const preloadCcr = (ch: number): boolean => {
    const m = ch < 2 ? ccmr1 : ch < 4 ? ccmr2 : ccmr3;
    return ((m >>> ((ch & 1) * 8 + 3)) & 1) !== 0;
  };
  const ccIrqMask = (): number => ((1 << nch) - 1) << 1;
  const ocMode = (ch: number): number => {
    const m = ch < 2 ? ccmr1 : ccmr2;
    const sh = (ch & 1) * 8;
    return ((m >>> (sh + 4)) & 7) | (((m >>> (sh + 16)) & 1) << 3);
  };
  const outEnabled = (ch: number): boolean =>
    ch < nch && ((ccer >>> (ch * 4)) & 1) !== 0 && (!hasMoe || (bdtr & 0x8000) !== 0);
  /** Kanäle mit Gegentaktausgang: TIM1 1–3, TIM16/17 1 */
  const nchN = hasMoe ? Math.min(3, nch) : 0;
  const outEnabledN = (ch: number): boolean => ch < nchN && ((ccer >>> (ch * 4 + 2)) & 1) !== 0 && (bdtr & 0x8000) !== 0;
  const outActive = (ch: number): boolean => (outEnabled(ch) || outEnabledN(ch)) && isOutput(ch);
  const anyOutput = (): boolean => { for (let ch = 0; ch < nch; ch++) if (outActive(ch)) return true; return false; };
  /** OCxREF des Kanals beim aktuellen Zählerstand */
  const refNow = (ch: number): boolean => {
    const m = ocMode(ch);
    if (m === 6 || m === 7) {
      const c = ccrActive[ch];
      const r = dirDown() ? cnt <= c : cnt < c;
      return m === 6 ? r : !r;
    }
    return ref[ch];
  };
  const outNow = (ch: number): boolean | null => {
    if (!outEnabled(ch) || !isOutput(ch)) return null;
    const pol = ((ccer >>> (ch * 4 + 1)) & 1) !== 0;
    return refNow(ch) !== pol;
  };
  const outNowN = (ch: number): boolean | null => {
    if (!outEnabledN(ch) || !isOutput(ch)) return null;
    const np = ((ccer >>> (ch * 4 + 3)) & 1) !== 0;
    return (refNow(ch) !== outEnabled(ch)) !== np;       // mit eingeschaltetem OCx das Gegenteil von OCxREF
  };
  /** Vergleicht die Ausgänge mit dem zuletzt gemeldeten Stand und meldet eine Änderung mit dem Zyklus `at`. */
  const emitOutputs = (at: number): void => {
    let changed = false;
    for (let ch = 0; ch < 4; ch++) {
      const v = ch < nch ? outNow(ch) : null;
      if (v !== outCache[ch]) { outCache[ch] = v; changed = true; }
    }
    for (let ch = 0; ch < nchN; ch++) {
      const v = outNowN(ch);
      if (v !== outCacheN[ch]) { outCacheN[ch] = v; changed = true; }
    }
    if (changed) opt.onOutput?.(at);
  };

  // ---------------------------------------------------------------- Interrupt-Leitung
  const updateLines = (): void => {
    const act = sr & dier;
    const up = (act & (SR_UIF | SR_TIF | (cfg.irqCc === cfg.irq ? ccIrqMask() : 0))) !== 0;
    const cc = cfg.irqCc !== cfg.irq && (act & ccIrqMask()) !== 0;
    if (up && !lineUp) opt.raise(cfg.irq);
    if (cc && !lineCc) opt.raise(cfg.irqCc);
    if (up !== lineUp || cc !== lineCc) opt.wake?.();
    lineUp = up;
    lineCc = cc;
  };

  const now = (): number => opt.now();

  // ---------------------------------------------------------------- Zählwerk
  /** Zählschritte bis zum nächsten Über-/Unterlauf (der Schritt, der ihn auslöst, zählt mit). */
  const stepsToOverflow = (): number => {
    const a = arrActive;
    if (center()) return down ? Math.max(1, cnt) : (cnt < a ? a - cnt : 1);
    if (dirDown()) return cnt + 1;
    return cnt <= a ? a - cnt + 1 : (0x10000 - cnt) + a + 1;
  };

  /** Setzt der Vergleich in der momentanen Zählrichtung CCxIF? (zentriert: CMS = 01 nur abwärts, 10 nur aufwärts) */
  const flagsNow = (): boolean => !center() || ((cr1 >>> (down ? 5 : 6)) & 1) !== 0;
  const setCcFlag = (ch: number): void => { sr |= 1 << (ch + 1); ccMatches[ch]++; };

  /** Vergleich: ein erreichter Zählerstand v (Bereich lo..hi inklusive) */
  const matchRange = (lo: number, hi: number): void => {
    for (let ch = 0; ch < nch; ch++) {
      if (!isOutput(ch)) continue;
      const c = ccrActive[ch];
      if (c >= lo && c <= hi) {
        if (flagsNow()) setCcFlag(ch);
        const m = ocMode(ch);
        if (m === 1) ref[ch] = true; else if (m === 2) ref[ch] = false; else if (m === 3) ref[ch] = !ref[ch];
      }
    }
  };

  /** n Zählschritte ohne Über-/Unterlauf (n < stepsToOverflow). */
  const advance = (n: number): void => {
    if (n <= 0) return;
    if (dirDown()) {
      matchRange(cnt - n, cnt - 1);
      cnt -= n;
    } else {
      matchRange(cnt + 1, cnt + n);
      cnt = (cnt + n) & M16;
    }
  };

  const loadShadows = (): void => {
    pscActive = psc;
    arrActive = arr;
    rcrActive = rcr;
    for (let ch = 0; ch < 6; ch++) if (preloadCcr(ch)) ccrActive[ch] = ccr[ch];
  };

  const recordUpdate = (cycle: number): void => {
    updates++;
    updateCycles.push(cycle);
    if (updateCycles.length > 8) updateCycles = updateCycles.slice(-8);
  };

  /** Über-/Unterlauf: Zähler springt, ggf. Update-Ereignis. */
  const overflow = (cycle: number): void => {
    // CCRx > ARR wird nie erreicht: CCxIF kommt dann beim Überlauf, bei reinem Abwärtszählen beim Unterlauf
    if (!center() || !down) for (let ch = 0; ch < nch; ch++) if (isOutput(ch) && ccrActive[ch] > arrActive) setCcFlag(ch);
    let uev = true;
    if (cfg.repetition) {
      if (repCnt > 0) { repCnt--; uev = false; } else repCnt = rcrActive;
    }
    if (uev && (cr1 & CR1_UDIS) === 0) {
      loadShadows();
      if (cfg.repetition) repCnt = rcrActive;
      sr |= SR_UIF;
      recordUpdate(cycle);
      if (cr1 & CR1_OPM) cr1 &= ~CR1_CEN;
    }
    // Zähler neu laden und vergleichen – mit den eben übernommenen Schattenregistern
    if (center()) {
      if (down) { cnt = 0; down = false; } else { cnt = arrActive; down = true; }
    } else cnt = dirDown() ? arrActive : 0;
    matchRange(cnt, cnt);
  };

  /** Rechnet `ticks` Timertakte ab dem Stand `last`. */
  const run = (ticks: number): void => {
    let t = ticks;
    let at = last;
    while (t > 0) {
      if ((cr1 & CR1_CEN) === 0 || arrActive === 0) return;
      const P = pscActive + 1;
      const toStep = P - pscCnt;
      if (t < toStep) { pscCnt += t; return; }
      const s = 1 + Math.floor((t - toStep) / P);
      const u = stepsToOverflow();
      if (s < u) {
        const used = toStep + (s - 1) * P;
        advance(s);
        t -= used;
        pscCnt = t;
        return;
      }
      const used = toStep + (u - 1) * P;
      advance(u - 1);
      t -= used;
      at += used;
      pscCnt = 0;
      overflow(at);
      // Volle Perioden in einem Stück (Parameter sind nach dem Überlauf fest, solange kein OPM-Stopp).
      if ((cr1 & CR1_CEN) === 0 || t <= 0) continue;
      const P2 = pscActive + 1;
      const per = stepsToOverflow();          // Schritte bis zum nächsten Überlauf ab dem Neustart
      const cyc = center() ? 2 * arrActive : arrActive + 1;   // Schritte je voller Periode
      if (per !== (center() ? arrActive : arrActive + 1)) continue;
      const k = Math.floor(t / (cyc * P2)) - 1;               // letzte Periode taktweise
      if (k < 1 || (cr1 & CR1_OPM) !== 0 || anyOutput()) continue;   // mit Ausgang: Periode für Periode
      const events = center() ? 2 * k : k;
      for (let ch = 0; ch < nch; ch++) {
        if (!isOutput(ch)) continue;
        const c = ccrActive[ch], cms = (cr1 & CR1_CMS) >>> 5, mid = c > 0 && c < arrActive;
        // Flags und Gleichheiten je Periode (zentriert: 0 und ARR werden nur einmal erreicht, 0 gilt als aufwärts, ARR als abwärts)
        const flags = !center() || c > arrActive ? 1 : mid ? (cms === 3 ? 2 : 1) : (c === 0 ? cms !== 1 : cms !== 2) ? 1 : 0;
        if (flags > 0) { sr |= 1 << (ch + 1); ccMatches[ch] += flags * k; }
        const hits = c > arrActive ? 0 : (center() && mid ? 2 : 1) * k, m = ocMode(ch);
        if (hits > 0) { if (m === 1) ref[ch] = true; else if (m === 2) ref[ch] = false; else if (m === 3 && hits & 1) ref[ch] = !ref[ch]; }
      }
      let ue = events;
      const R = cfg.repetition ? rcrActive + 1 : 1;
      const r = cfg.repetition ? repCnt : 0;
      if (cfg.repetition) {
        ue = events >= r + 1 ? 1 + Math.floor((events - (r + 1)) / R) : 0;
        repCnt = ue === 0 ? r - events : R - 1 - ((events - (r + 1)) % R);
      }
      const span = k * cyc * P2;
      if (ue > 0 && (cr1 & CR1_UDIS) === 0) {
        sr |= SR_UIF;
        const n0 = Math.min(ue, 8);
        updates += ue - n0;
        // Zeitpunkte der letzten Ereignisse nachtragen: das j-te Update kommt beim (r + 1 + j·R)-ten Überlauf
        for (let j = ue - n0; j < ue; j++) recordUpdate(at + (r + 1 + j * R) * (span / events));
      }
      t -= span;
      at += span;
    }
  };

  const sync = (): void => {
    const n = now();
    if (clockOn()) {
      // bis zu jeder möglichen Ausgangsänderung einzeln rechnen, damit jede Flanke ihren genauen Zyklus bekommt
      for (;;) {
        const t = ticksToNextOutput();
        if (!Number.isFinite(t) || last + t > n) break;
        run(t);
        last += t;
        emitOutputs(last);
      }
      const d = n - last;
      if (d > 0) run(d);
    }
    last = n;
    emitOutputs(n);
    updateLines();
    planNext();
  };

  /** Timertakte bis zum nächsten Ereignis, das den Interrupt auslösen kann. */
  const ticksToNextIrqEvent = (): number => {
    if ((cr1 & CR1_CEN) === 0 || arrActive === 0 || !clockOn()) return Infinity;
    const P = pscActive + 1;
    const toStep = P - pscCnt;
    let best = Infinity;
    if (dier & DIER_UIE) best = toStep + (stepsToOverflow() - 1) * P;
    const ccEn = (dier >>> 1) & ((1 << nch) - 1);
    if (ccEn) {
      // höchstens bis zum nächsten Überlauf; ein Treffer davor wird über die Distanz im Aufwärtsbetrieb bestimmt
      const u = stepsToOverflow();
      let s = u;
      for (let ch = 0; ch < nch; ch++) {
        if (!((ccEn >>> ch) & 1) || !isOutput(ch)) continue;
        const c = ccrActive[ch];
        const dist = dirDown() ? cnt - c : c - cnt;
        if (dist >= 1 && dist < s) s = dist;
      }
      best = Math.min(best, toStep + (s - 1) * P);
    }
    return best;
  };

  /**
   * Timertakte bis zum nächsten Zählschritt, an dem sich ein eingeschalteter Ausgang ändern KANN:
   * CNT erreicht CCRx oder CCRx−1 (PWM abwärts/zentriert) oder Über-/Unterlauf. Infinity = kein Ausgang an.
   */
  const ticksToNextOutput = (): number => {
    if ((cr1 & CR1_CEN) === 0 || arrActive === 0 || !anyOutput()) return Infinity;
    const P = pscActive + 1;
    const toStep = P - pscCnt;
    let s = stepsToOverflow();
    for (let ch = 0; ch < nch; ch++) {
      if (!outActive(ch)) continue;
      const m = ocMode(ch);
      if (m === 0 || m === 4 || m === 5 || m > 7) continue;
      for (const v of [ccrActive[ch], ccrActive[ch] - 1]) {
        const dist = dirDown() ? cnt - v : v - cnt;
        if (dist >= 1 && dist < s) s = dist;
      }
    }
    return toStep + (s - 1) * P;
  };

  const planNext = (): void => {
    const t = Math.min(ticksToNextIrqEvent(), clockOn() ? ticksToNextOutput() : Infinity);
    const old = nextCheck;
    nextCheck = Number.isFinite(t) ? last + t : Infinity;
    if (nextCheck < old) opt.wake?.();
  };

  const reinit = (): void => {
    pscCnt = 0;
    down = false;
    cnt = dirDown() && !center() ? arrActive : 0;
  };

  // ---------------------------------------------------------------- Register
  const readReg = (reg: number): number => {
    switch (reg) {
      case TIM_REG.CR1: return center() ? (cr1 & ~CR1_DIR) | (down ? CR1_DIR : 0) : cr1;
      case TIM_REG.CR2: return cr2;
      case TIM_REG.SMCR: return smcr;
      case TIM_REG.DIER: return dier;
      case TIM_REG.SR: return sr;
      case TIM_REG.EGR: return 0;
      case TIM_REG.CCMR1: return ccmr1;
      case TIM_REG.CCMR2: return nch > 2 ? ccmr2 : 0;
      case TIM_REG.CCER: return ccer;
      case TIM_REG.CNT: return ((cr1 & CR1_UIFREMAP) && (sr & SR_UIF) ? 0x8000_0000 : 0) | cnt;
      case TIM_REG.PSC: return psc;
      case TIM_REG.ARR: return arr;
      case TIM_REG.RCR: return cfg.repetition ? rcr : 0;
      case TIM_REG.CCR1: case TIM_REG.CCR2: case TIM_REG.CCR3: case TIM_REG.CCR4: {
        const ch = (reg - TIM_REG.CCR1) >> 2;
        return ch < nch ? ccr[ch] : 0;
      }
      // (Löschen von CCxIF beim Lesen im Eingangsmodus: siehe dev.read)
      case TIM_REG.BDTR: return bdtr;
      case TIM_REG.DCR: return dcr;
      case TIM_REG.OR1: return or1;
      case TIM_REG.CCMR3: return ccmr3;
      case TIM_REG.CCR5: return ccr[4];
      case TIM_REG.CCR6: return ccr[5];
      case TIM_REG.AF1: return af1;
      case TIM_REG.AF2: return af2;
      case TIM_REG.TISEL: return tisel;
      default: return 0;
    }
  };

  /** Erzwungene Modi wirken sofort; beim Wechsel aus PWM bleibt OCxREF auf dem letzten PWM-Wert. */
  const forceRefs = (): void => {
    for (let ch = 0; ch < nch; ch++) {
      const m = ocMode(ch);
      if (m === 4) ref[ch] = false;
      else if (m === 5) ref[ch] = true;
      else if (m !== 6 && m !== 7 && outCache[ch] !== null) ref[ch] = outCache[ch] !== (((ccer >>> (ch * 4 + 1)) & 1) !== 0);
      else if (m !== 6 && m !== 7 && ch < nchN && outCacheN[ch] !== null) ref[ch] = outCacheN[ch] !== (((ccer >>> (ch * 4 + 3)) & 1) !== 0);
    }
  };

  const writeReg = (reg: number, v: number): void => {
    touched = true;
    switch (reg) {
      case TIM_REG.CR1: {
        const keep = cfg.upDown ? 0x0bff : 0x0b8f;
        const wasCen = cr1 & CR1_CEN;
        cr1 = v & keep;
        if (center()) cr1 &= ~CR1_DIR;                          // DIR ist im zentrierten Betrieb nur lesbar
        if (!wasCen && (cr1 & CR1_CEN)) pscCnt = Math.min(pscCnt, pscActive);
        break;
      }
      case TIM_REG.CR2: cr2 = v & 0xffff_ffff; break;
      case TIM_REG.SMCR: smcr = v >>> 0; break;
      case TIM_REG.DIER: dier = v & (0x5f | 0x5f00); break;
      case TIM_REG.SR: sr = (sr & v) & 0x3fff; break;           // rc_w0: 0 löscht, 1 lässt
      case TIM_REG.EGR: {
        if (v & EGR_UG) {
          reinit();
          if ((cr1 & CR1_UDIS) === 0) {
            loadShadows();
            if (cfg.repetition) repCnt = rcrActive;
            cnt = dirDown() && !center() ? arrActive : 0;
            if ((cr1 & CR1_URS) === 0) { sr |= SR_UIF; recordUpdate(now()); }
          }
        }
        for (let ch = 0; ch < nch; ch++) if (v & (1 << (ch + 1))) { if (isOutput(ch)) sr |= 1 << (ch + 1); else capture(ch); }
        if (v & (1 << 6)) sr |= SR_TIF;
        break;
      }
      case TIM_REG.CCMR1: ccmr1 = v >>> 0; forceRefs(); break;
      case TIM_REG.CCMR2: if (nch > 2) { ccmr2 = v >>> 0; forceRefs(); } break;
      case TIM_REG.CCER:
        ccer = v & 0xffff;
        for (let ch = 0; ch < 4; ch++) if (((ccer >>> (ch * 4)) & 1) === 0) icCount[ch] = 0;
        break;
      case TIM_REG.CNT: cnt = v & M16; break;
      case TIM_REG.PSC: psc = v & M16; break;                    // wirkt erst ab dem nächsten UEV
      case TIM_REG.ARR:
        arr = v & M16;
        if ((cr1 & CR1_ARPE) === 0) arrActive = arr;
        break;
      case TIM_REG.RCR: if (cfg.repetition) rcr = v & (cfg.name === 'TIM1' ? 0xffff : 0xff); break;
      case TIM_REG.CCR1: case TIM_REG.CCR2: case TIM_REG.CCR3: case TIM_REG.CCR4: {
        const ch = (reg - TIM_REG.CCR1) >> 2;
        if (ch < nch && isOutput(ch)) { ccr[ch] = v & M16; if (!preloadCcr(ch)) ccrActive[ch] = ccr[ch]; }   // Eingang: nur lesbar
        break;
      }
      case TIM_REG.BDTR: bdtr = v >>> 0; break;
      case TIM_REG.DCR: dcr = v & 0x1f1f; break;
      case TIM_REG.OR1: or1 = v >>> 0; break;
      case TIM_REG.CCMR3: ccmr3 = v >>> 0; break;
      case TIM_REG.CCR5: ccr[4] = v >>> 0; ccrActive[4] = ccr[4]; break;
      case TIM_REG.CCR6: ccr[5] = v & M16; ccrActive[5] = ccr[5]; break;
      case TIM_REG.AF1: af1 = v >>> 0; break;
      case TIM_REG.AF2: af2 = v >>> 0; break;
      case TIM_REG.TISEL: tisel = v >>> 0; break;
      default: break;
    }
  };

  const dev: Device = {
    read(offset, size) {
      if (!clockOn()) return 0;
      sync();
      const w = readReg(offset & ~3);
      const r = offset & ~3;
      if (r >= TIM_REG.CCR1 && r <= TIM_REG.CCR4) {
        const ch = (r - TIM_REG.CCR1) >> 2;
        if (ch < nch && !isOutput(ch) && (sr & (1 << (ch + 1)))) { sr &= ~(1 << (ch + 1)); updateLines(); }
      }
      return (w >>> ((offset & 3) * 8)) & lane(size);
    },
    write(offset, size, value) {
      if (!clockOn()) return;
      sync();
      const reg = offset & ~3;
      const sh = (offset & 3) * 8;
      const m = (lane(size) << sh) >>> 0;
      // SR/EGR: nicht geschriebene Bytes dürfen nichts löschen bzw. auslösen
      const base = reg === TIM_REG.SR ? 0xffff_ffff : reg === TIM_REG.EGR ? 0 : readReg(reg);
      const word = ((base & ~m) | ((value << sh) & m)) >>> 0;
      writeReg(reg, word);
      emitOutputs(now());
      updateLines();
      planNext();
    },
  };
  bus.mapDevice(cfg.name, cfg.base, 0x400, dev);

  const reset = (): void => {
    cr1 = cr2 = smcr = dier = sr = ccmr1 = ccmr2 = ccmr3 = ccer = 0;
    cnt = psc = pscActive = pscCnt = rcr = rcrActive = repCnt = 0;
    arr = arrActive = M16;
    bdtr = dcr = or1 = af1 = af2 = tisel = 0;
    ccr.fill(0); ccrActive.fill(0); ccMatches.fill(0); captures.fill(0); icCount.fill(0);
    down = false;
    last = now();
    touched = false;
    updates = 0; updateCycles = [];
    lineUp = lineCc = false;
    nextCheck = Infinity;
    ref.fill(false);
    const had = outCache.some((v) => v !== null) || outCacheN.some((v) => v !== null);
    outCache.fill(null); outCacheN.fill(null);
    if (had) opt.onOutput?.(now());
  };

  return {
    config: cfg,
    sync,
    ticksToNextIrqEvent: () => {
      sync();
      return Math.min(ticksToNextIrqEvent(), clockOn() ? ticksToNextOutput() : Infinity);
    },
    outputLevelN: (ch: number) => (ch >= 0 && ch < 3 ? outCacheN[ch] : null),
    outputLevel: (ch: number) => (ch >= 0 && ch < 4 ? outCache[ch] : null),
    hasInputs(): boolean {
      for (let ch = 0; ch < nch; ch++) if (ccSel(ch) !== 0 && ((ccer >>> (ch * 4)) & 1) !== 0) return true;
      return false;
    },
    inputEdge(ti: number, level: boolean): void {
      if (!clockOn()) return;
      sync();
      let any = false;
      for (let ch = 0; ch < nch; ch++) {
        const sel = ccSel(ch);
        const src = sel === 1 ? ch : sel === 2 ? ch ^ 1 : -1;
        if (src !== ti || ((ccer >>> (ch * 4)) & 1) === 0) continue;
        const p = (ccer >>> (ch * 4 + 1)) & 1, np = (ccer >>> (ch * 4 + 3)) & 1;
        const ok = p && np ? true : p ? !level : level;
        if (!ok) continue;
        const m = ch < 2 ? ccmr1 : ccmr2;
        const div = 1 << ((m >>> ((ch & 1) * 8 + 2)) & 3);
        icCount[ch] = (icCount[ch] + 1) % div;
        if (icCount[ch] !== 0) continue;
        capture(ch);
        any = true;
      }
      if (any) { updateLines(); planNext(); }
    },
    tick() {
      if (now() >= nextCheck) sync();
      // Pegelverhalten: Leitung noch aktiv, IRQ weder anstehend noch aktiv → erneut anfordern
      // (irqBusy liefert auch true, solange der IRQ im NVIC gesperrt ist; dann merkt sich der NVIC die Anforderung selbst)
      if (lineUp && opt.irqBusy && !opt.irqBusy(cfg.irq)) opt.raise(cfg.irq);
      if (lineCc && opt.irqBusy && !opt.irqBusy(cfg.irqCc)) opt.raise(cfg.irqCc);
    },
    get due() { return lineUp || lineCc ? -Infinity : nextCheck; },
    view(): TimerView {
      sync();
      const clk = clockOn();
      return {
        name: cfg.name, irq: cfg.irq, irqCc: cfg.irqCc, irqName: cfg.irqName,
        clock: clk, touched, clockHz: opt.clockHz ?? 48_000_000,
        cen: (cr1 & CR1_CEN) !== 0,
        mode: center() ? 'center' : dirDown() ? 'down' : 'up',
        down: dirDown(),
        opm: (cr1 & CR1_OPM) !== 0, arpe: (cr1 & CR1_ARPE) !== 0, urs: (cr1 & CR1_URS) !== 0, udis: (cr1 & CR1_UDIS) !== 0,
        psc, pscActive, pscCount: pscCnt, cnt, arr, arrActive, rcr, repCount: repCnt, sr, dier,
        ccr: ccr.slice(0, nch), ccrActive: ccrActive.slice(0, nch),
        ccOutput: Array.from({ length: nch }, (_, ch) => isOutput(ch)),
        updates, updateCycles: updateCycles.slice(), ccMatches: ccMatches.slice(0, nch),
        outputs: outCache.slice(0, nch),
        ccInput: Array.from({ length: nch }, (_, ch) => !isOutput(ch)),
        captures: captures.slice(0, nch),
        cycle: last,
      };
    },
    reset,
  };
}
