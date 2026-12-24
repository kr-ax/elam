/**
 * Echtzeituhr (RTC) des STM32C031C6 (RM0490 Kapitel 24, seit 0.31.0): Kalender mit Sekundenbruchteilen und Alarm A.
 *
 * - Takt aus RCC_CSR1: LSE 32,768 kHz, LSI 32 kHz oder HSE / 32. PREDIV_A und PREDIV_S teilen ihn auf 1 Hz; CALR und SHIFTR wirken.
 * - Schreiben nur mit dem Schlüssel in WPR (0xCA, 0x53), Zeit, Datum und Vorteiler nur im Einstellbetrieb (INIT, INITF).
 *   INITF und RSF kommen 2 Takte der RTC später, ohne Takt gar nicht: Die HAL bricht dann nach 1 s ab.
 * - Lesen von SSR oder TR hält die höheren Werte bis zum Lesen von DR fest (BYPSHAD = 0).
 * - Alarm A mit allen Masken, Wochentag oder Datum, Sekundenbruchteilen. ALRAF und ALRAIE ergeben IRQ 2. Der Alarm weckt auch aus Stop.
 * - Ein Systemreset lässt Uhr, Alarm und RCC_CSR1 weiterlaufen, RTCRST und Standby setzen alles zurück.
 *
 * Nicht modelliert: Zeitstempel, Ausgänge RTC_OUTx (Alarm, Kalibriertakt), Referenztakt. Kalibriert wird gleichmäßig statt über
 * einzelne ausgelassene Takte. Nach Stop sind die Schattenregister sofort aktuell.
 *
 * Ereignisse (Regel in bus.ts): der Alarm, siehe `due`. Alle Lesezugriffe zählen als Aktivität, weil sich fast alles mit der Zeit ändert.
 */
import { Bus, type AccessSize, type Device } from './bus.ts';

export const STM32C031_RTC = {
  BASE: 0x4000_2800, TR: 0x00, DR: 0x04, SSR: 0x08, ICSR: 0x0c, PRER: 0x10, CR: 0x18, WPR: 0x24, CALR: 0x28, SHIFTR: 0x2c,
  ALRMAR: 0x40, ALRMASSR: 0x44, SR: 0x50, MISR: 0x54, SCR: 0x5c, IRQ: 2, EXTI_LINE: 19, RCC_BIT: 10,
} as const;

export interface RtcOptions {
  /** Takte der simulierten Zeit; laufen auch in Stop weiter */
  now: () => number;
  clockHz: number;
  rcc: (offset: number) => number;
  /** Alarm mit freigegebenem Interrupt */
  raise: (irq: number) => void;
  wake?: () => void;
}
export interface Stm32C031RtcModel {
  readonly irqLine: boolean;
  readonly due: number;
  tick(): void;
  ticksToNextEvent(): number;
  /** RCC_CSR1 hat sich geändert (Takt, RTCRST) */
  clockChanged(): void;
  /** Datum und Zeit, z. B. „2026-12-24 08:15:30“ (für Tests) */
  readonly text: string;
  /** Systemreset; `all`: auch die Uhr (Einschalten, RTCRST, Standby) */
  reset(all?: boolean): void;
}

const bcd = (v: number): number => (Math.floor(v / 10) << 4) | v % 10;
const dec = (v: number): number => (v >> 4) * 10 + (v & 15);
const DAY = 86_400;
/** Letzte darstellbare Sekunde: 31.12.2099 23:59:59, dort bleibt der Kalender stehen */
const LAST = Date.UTC(2100, 0, 1) / 1000 - Date.UTC(2000, 0, 1) / 1000 - 1;
const EPOCH = Date.UTC(2000, 0, 1);

export function attachStm32c031Rtc(bus: Bus, opts: RtcOptions): Stm32C031RtcModel {
  const R = STM32C031_RTC;
  // Stand der Uhr: `pos` Schritte des synchronen Teilers seit 1.1.2000 0 Uhr zum Takt `at`; Wochentag des 1.1.2000 (1 = Montag … 7)
  let pos = 0, at = 0, day0 = 1, hz = 0;
  let predA = 127, predS = 255, cr = 0, calr = 0, alrm = 0, alrmss = 0, alraf = false;
  let key = 0, init = false, initAt = 0, rsfAt = 0, rsf = false, held: number | null = null;
  let alarmAt = Infinity;                       // Takt des nächsten Alarms

  const source = (): number => {
    const c = opts.rcc(0x5c), sel = (c >>> 8) & 3;
    if (!(c & (1 << 15))) return 0;
    if (sel === 1) return c & 2 ? 32_768 : 0;
    if (sel === 2) return 32_000;               // Die RTC fordert den LSI selbst an, auch wenn ein Reset LSION gelöscht hat (RM0490 6.2.10, 6.4.23; seit 0.31.1)
    return sel === 3 ? opts.clockHz / 32 : 0;
  };
  const rate = (): number => {                  // Schritte des synchronen Teilers je Takt der Simulation
    const add = (predA >= 3 && calr & 0x8000 ? 512 : 0) - (calr & 0x1ff);
    return (hz * (1 + add / (2 ** 20 - add))) / (predA + 1) / opts.clockHz;
  };
  const run = (): boolean => hz > 0 && !init;
  const last = (): number => (LAST + 1) * (predS + 1) - 1;
  /** Schritt zum Takt n */
  const posAt = (n: number): number => (run() && n > at ? Math.min(last(), pos + Math.floor((n - at) * rate() + 1e-6)) : pos);
  const settle = (): void => {
    const n = opts.now(), p = posAt(n);
    // Den Rest der angefangenen Stufe behalten, sonst ginge die Uhr mit jedem Zugriff nach
    at = p > pos && rate() > 0 ? at + (p - pos) / rate() : run() ? at : n;
    pos = p;
  };
  const rtcTicks = (n: number): number => (hz > 0 ? Math.ceil((n * opts.clockHz) / hz) : Infinity);

  const secOf = (p: number): number => Math.floor(p / (predS + 1));
  const ssOf = (p: number): number => predS - (p % (predS + 1));
  const weekday = (day: number): number => ((day0 - 1 + day) % 7) + 1;
  const hour = (h: number): number => (cr & 0x40 ? (h >= 12 ? 1 << 6 : 0) | bcd(h % 12 || 12) : bcd(h));   // Bit 6 = PM
  const tr = (s: number): number => { const t = s % DAY; return (hour(Math.floor(t / 3600)) << 16) | (bcd(Math.floor(t / 60) % 60) << 8) | bcd(t % 60); };
  const dr = (s: number): number => {
    const day = Math.floor(s / DAY), d = new Date(EPOCH + day * DAY * 1000);
    return (bcd(d.getUTCFullYear() - 2000) << 16) | (weekday(day) << 13) | (bcd(d.getUTCMonth() + 1) << 8) | bcd(d.getUTCDate());
  };
  const setTime = (v: number): void => {
    let h = dec((v >>> 16) & 0x3f);
    if (cr & 0x40) h = (h % 12) + (v & (1 << 22) ? 12 : 0);
    const t = Math.min(DAY - 1, h * 3600 + dec((v >>> 8) & 0x7f) * 60 + dec(v & 0x7f));
    pos = (Math.floor(secOf(pos) / DAY) * DAY + t) * (predS + 1);
  };
  const setDate = (v: number): void => {
    const day = Math.round((Date.UTC(2000 + dec((v >>> 16) & 0xff), Math.max(1, dec((v >>> 8) & 0x1f)) - 1, Math.max(1, dec(v & 0x3f))) - EPOCH) / 1000 / DAY);
    day0 = ((((((v >>> 13) & 7) || 1) - 1 - day) % 7) + 7) % 7 + 1;
    pos = (day * DAY + (secOf(pos) % DAY)) * (predS + 1);
  };

  /** Erster Sekundenbruchteil ab Schritt `from` der Sekunde, der zum Alarm passt, sonst −1 */
  const matchSub = (from: number): number => {
    const n = (alrmss >>> 24) & 15;
    if (n === 0) return from === 0 ? 0 : -1;
    const m = (1 << n) - 1, want = alrmss & m;
    // ss läuft abwärts: ss = predS − i. Gesucht: kleinstes i ≥ from mit (predS − i) & m = want
    const i = from + ((predS - from - want) & m);
    return i <= predS ? i : -1;
  };
  const dayMatches = (day: number): boolean => {
    if (alrm >>> 31) return true;
    const want = (alrm >>> 24) & 0x3f;
    return alrm & (1 << 30) ? (want & 15) === weekday(day) : want === (dr(day * DAY) & 0x3f);
  };
  /** Nächster Schritt nach `p`, bei dem der Alarm kommt (höchstens gut ein Jahr voraus) */
  const nextAlarm = (p: number): number => {
    const S = predS + 1;
    if (matchSub(0) < 0) return Infinity;
    const [s0, sub0] = [secOf(p + 1), (p + 1) % S];
    const eq = (mask: number, sh: number, w: number, v: number): boolean => ((alrm >>> mask) & 1) !== 0 || ((alrm >>> sh) & w) === v;
    const secOk = (s: number): boolean => { const t = s % DAY; return eq(7, 0, 0x7f, bcd(t % 60)); };
    for (let s = s0, guard = 0; guard < 4000; guard++) {
      if (s > LAST) return Infinity;
      const day = Math.floor(s / DAY), t = s % DAY;
      if (!dayMatches(day)) { s = (day + 1) * DAY; continue; }
      if (!eq(23, 16, 0x7f, hour(Math.floor(t / 3600)))) { s = day * DAY + (Math.floor(t / 3600) + 1) * 3600; continue; }
      if (!eq(15, 8, 0x7f, bcd(Math.floor(t / 60) % 60))) { s = day * DAY + (Math.floor(t / 60) + 1) * 60; continue; }
      if (!secOk(s)) { s++; continue; }
      const i = matchSub(s === s0 ? sub0 : 0);
      if (i >= 0) return s * S + i;
      s++;
    }
    return Infinity;
  };
  const plan = (): void => {
    alarmAt = Infinity;
    if (run() && cr & 0x100) {
      const p = nextAlarm(pos);
      if (p < Infinity) alarmAt = Math.ceil(at + (p - pos) / rate() - 1e-3);
    }
    opts.wake?.();
  };
  const irq = (): boolean => alraf && (cr & 0x1000) !== 0;

  const readReg = (reg: number): number => {
    settle();
    const n = opts.now(), now = pos;
    if (rsfAt && n >= rsfAt) { rsf = true; rsfAt = 0; }
    switch (reg) {
      case R.SSR: if (!(cr & 0x20)) held ??= now; return ssOf(now) & 0xffff;
      case R.TR: { const p = held ?? now; if (!(cr & 0x20)) held ??= now; return tr(secOf(p)); }
      case R.DR: { const p = held ?? now; held = null; return dr(secOf(p)); }
      case R.ICSR: return (init ? 0x80 : 0) | (init && n >= initAt ? 0x40 : 0) | (rsf && !init && !(cr & 0x20) ? 0x20 : 0) | (dr(secOf(now)) >>> 16 ? 0x10 : 0) | 6 | (cr & 0x100 || init ? 0 : 1);   // Bit 2:1 reserviert, Startwert 7
      case R.PRER: return (predA << 16) | predS;
      case R.CR: return cr >>> 0;
      case R.CALR: return calr;
      case R.ALRMAR: return alrm >>> 0;
      case R.ALRMASSR: return alrmss;
      case R.SR: return alraf ? 1 : 0;
      case R.MISR: return irq() ? 1 : 0;
      default: return 0;
    }
  };
  const clocked = (): boolean => ((opts.rcc(0x3c) >>> R.RCC_BIT) & 1) !== 0;
  const dev: Device = {
    read: (offset, size) => (clocked() ? (readReg(offset & ~3) >>> ((offset & 3) * 8)) & (size === 4 ? 0xffff_ffff : (1 << (size * 8)) - 1) : 0),
    write(offset, size: AccessSize, v) {
      if (!clocked() || offset & 3 || (size !== 4 && offset !== R.WPR)) return;   // nur Wortzugriffe; die HAL schreibt auch WPR als Wort
      v >>>= 0;
      if (offset === R.WPR) { key = (v & 0xff) === 0xca ? 1 : key === 1 && (v & 0xff) === 0x53 ? 2 : 0; return; }
      if (offset === R.SCR) { if (v & 1) alraf = false; return; }
      if (key !== 2) return;
      settle();
      const n = opts.now(), set = init && n >= initAt;
      switch (offset) {
        case R.ICSR:
          if (v & 0x80 && !init) { init = true; at = n; initAt = n + rtcTicks(2); rsf = false; rsfAt = 0; }
          else if (!(v & 0x80) && init) { init = false; at = n + (hz > 0 ? rtcTicks(4) : 0); rsf = false; rsfAt = at + (hz > 0 ? rtcTicks(2) : Infinity); }
          else if (!(v & 0x20) && rsf) { rsf = false; rsfAt = n + rtcTicks(2); }
          held = null;
          break;
        case R.TR: if (set) setTime(v); break;
        case R.DR: if (set) setDate(v); break;
        case R.PRER: if (set) { const s = secOf(pos); predA = (v >>> 16) & 0x7f; predS = v & 0x7fff; pos = s * (predS + 1); } break;
        case R.CR: {
          const fixed = set ? 0 : 0x50;         // FMT und REFCKON nur im Einstellbetrieb
          const old = cr;
          cr = ((v & 0xe0fc_9978 & ~fixed) | (old & fixed)) >>> 0;
          const s = secOf(pos);
          if (!init && v & (1 << 16)) pos = Math.min(last(), pos + 3600 * (predS + 1));
          if (!init && v & (1 << 17) && s % DAY >= 3600) pos -= 3600 * (predS + 1);
          if ((old ^ cr) & 0x20) { rsf = false; held = null; rsfAt = cr & 0x20 ? 0 : n + rtcTicks(2); }
          if (irq()) opts.raise(R.IRQ);
          break;
        }
        case R.CALR: calr = v & 0xe1ff; break;
        case R.SHIFTR: pos = Math.max(0, Math.min(last(), pos + (v >>> 31 ? predS + 1 : 0) - (v & 0x7fff))); rsf = false; rsfAt = n + rtcTicks(2); break;
        case R.ALRMAR: if (!(cr & 0x100) || init) alrm = v; break;
        case R.ALRMASSR: if (!(cr & 0x100) || init) alrmss = v & 0x0f00_7fff; break;
      }
      plan();
    },
  };
  bus.mapDevice('RTC', R.BASE, 0x400, dev);

  return {
    get irqLine() { return irq(); },
    get due() { return alarmAt; },
    tick() {
      if (opts.now() < alarmAt) return;
      settle();
      alraf = true; bus.activity++;
      if (irq()) opts.raise(R.IRQ);
      plan();
    },
    ticksToNextEvent: () => (alarmAt === Infinity ? Infinity : Math.max(0, alarmAt - opts.now())),
    clockChanged() {
      const f = source();
      if (f === hz) return;
      settle();
      const was = hz; hz = f; at = opts.now();
      if (was === 0 && !rsf && !init) rsfAt = opts.now() + rtcTicks(2);
      if (was === 0 && init) initAt = opts.now() + rtcTicks(2);
      plan();
    },
    get text() {
      const s = secOf(posAt(opts.now()));
      return new Date(EPOCH + s * 1000).toISOString().slice(0, 19).replace('T', ' ');
    },
    reset(all = false) {
      settle();
      init = rsf = false; held = null;
      rsfAt = hz > 0 ? opts.now() + rtcTicks(2) : 0;
      if (all) {
        pos = 0; at = opts.now(); day0 = 1; hz = 0; rsfAt = 0;
        predA = 127; predS = 255; cr = calr = alrm = alrmss = key = 0; alraf = false;
      }
      plan();
    },
  };
}
