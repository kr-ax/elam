/**
 * Logikbausteine der Reihe 74HC für den Versuchsaufbau (seit 0.34.0): 74HC00, 74HC08, 74HC32, 74HC86 (je vier Gatter mit zwei
 * Eingängen), 74HC14 (sechs Inverter mit Schmitt-Trigger) und 74HC74 (zwei D-Flipflops). Pinbelegung nach den Datenblättern (Nexperia).
 *
 * Eine Runde (`stepLogik`) wertet alle Bausteine mit denselben Netzspannungen aus: zuerst die Flipflops (damit ein Schieberegister aus
 * mehreren Flipflops den alten Wert übernimmt), dann die Gatter der Reihe nach. Liegt ein Eingang an einem Ausgang, der in dieser Runde
 * schon gekippt ist, wartet das Gatter auf die nächste Runde: Ein Speicher aus zwei Gattern findet so einen festen Zustand.
 */
import type { PartType } from './aufbau-model.ts';

/** Versorgung 2 … 6 V, Ausgangswiderstand etwa 50 Ω */
export const HC_VMIN = 2, HC_ROUT = 50;
/** sicheres HIGH an 5 V (V_IH = 0,7 · VCC) */
export const HC_VIH5 = 3.5;
/** kleiner Abstand um die Schaltschwelle ½ VCC, damit ein Eingang an einer langsamen Spannung nicht hin und her springt */
const HC_HYS = 0.01;

const linear = (v: number, y: readonly [number, number, number]): number => (v <= 4.5 ? y[0] + ((v - 2) * (y[1] - y[0])) / 2.5 : y[1] + ((v - 4.5) * (y[2] - y[1])) / 1.5);
/** Schaltschwellen des 74HC14, typische Werte bei 2,0 / 4,5 / 6,0 V, dazwischen linear */
export const hc14Up = (vcc: number): number => linear(vcc, [1.18, 2.38, 3.14]);
export const hc14Dn = (vcc: number): number => linear(vcc, [0.52, 1.4, 1.89]);

interface Gatter { ein: readonly string[]; aus: string }
const Q4: readonly Gatter[] = [1, 2, 3, 4].map((k) => ({ ein: [k + 'A', k + 'B'], aus: k + 'Y' }));
const INV: readonly Gatter[] = [1, 2, 3, 4, 5, 6].map((k) => ({ ein: [k + 'A'], aus: k + 'Y' }));
const GATTER: Partial<Record<PartType, { g: readonly Gatter[]; f: (a: boolean, b: boolean) => boolean }>> = {
  hc00: { g: Q4, f: (a, b) => !(a && b) }, hc08: { g: Q4, f: (a, b) => a && b }, hc32: { g: Q4, f: (a, b) => a || b },
  hc86: { g: Q4, f: (a, b) => a !== b }, hc14: { g: INV, f: (a) => !a },
};
export const LOGIK_TYPES: readonly PartType[] = ['hc00', 'hc08', 'hc32', 'hc86', 'hc14', 'hc74'];
export const LOGIK_NAME: Partial<Record<PartType, string>> = { hc00: '74HC00', hc08: '74HC08', hc32: '74HC32', hc86: '74HC86', hc14: '74HC14', hc74: '74HC74' };
export const logikEin = (typ: PartType): string[] => (typ === 'hc74' ? [1, 2].flatMap((k) => [`/${k}RD`, k + 'D', k + 'CP', `/${k}SD`]) : GATTER[typ]!.g.flatMap((g) => [...g.ein]));
export const logikAus = (typ: PartType): string[] => (typ === 'hc74' ? ['1Q', '/1Q', '2Q', '/2Q'] : GATTER[typ]!.g.map((g) => g.aus));

export interface Takt { lastRise: number; lastFall: number; period: number; high: number }
export class Logik {
  /** Versorgungsspannung, null = aus */
  vcc: number | null = null;
  /** gelesener Pegel je Eingang */
  lvl = new Map<string, boolean>();
  out = new Map<string, boolean>();
  /** Takt je Ausgang (für Summer und Servo) */
  takt = new Map<string, Takt>();
  readonly typ: PartType;
  readonly ein: readonly string[];
  constructor(typ: PartType) { this.typ = typ; this.ein = logikEin(typ); this.reset(); }
  reset(): void {
    this.vcc = null; this.lvl.clear(); this.takt.clear();
    for (const q of logikAus(this.typ)) this.out.set(q, this.typ === 'hc74' ? q[0] === '/' : GATTER[this.typ]!.f(false, false));
  }
  /** Abstand zur nächsten Schaltschwelle in V, positiv = überschritten */
  margin(pin: string, x: number | null): number {
    if (this.vcc === null || x === null) return -1;
    const s = this.typ === 'hc14', h = this.lvl.get(pin);
    return h ? (s ? hc14Dn(this.vcc) : this.vcc / 2 - HC_HYS) - x : x - (s ? hc14Up(this.vcc) : this.vcc / 2 + HC_HYS);
  }
  private read(pin: string, x: number | null): boolean {
    if (x === null) this.lvl.set(pin, false);   // offener Eingang: hier LOW, in Wirklichkeit zufällig (die Prüfung warnt)
    else if (this.margin(pin, x) > 0) this.lvl.set(pin, !this.lvl.get(pin));
    return !!this.lvl.get(pin);
  }
  private set(pin: string, on: boolean, t: number): boolean {
    if (this.out.get(pin) === on) return false;
    this.out.set(pin, on);
    const w = this.takt.get(pin) ?? { lastRise: -1, lastFall: -1, period: 0, high: 0 };
    this.takt.set(pin, w);
    if (on) { if (w.lastRise >= 0) w.period = t - w.lastRise; w.lastRise = t; } else { if (w.lastRise >= 0) w.high = t - w.lastRise; w.lastFall = t; }
    return true;
  }
  /** Versorgung übernehmen; beim Einschalten gelten die anliegenden Pegel, ohne dass eine Flanke entsteht */
  power(vcc: number | null, u: (pin: string) => number | null): void {
    if (vcc === null) { if (this.vcc !== null) this.reset(); return; }
    const neu = this.vcc === null;
    this.vcc = vcc;
    if (neu) for (const q of this.ein) this.lvl.set(q, (u(q) ?? 0) >= vcc / 2);
  }
  /** D-Flipflops: steigende Flanke an CP übernimmt D; /SD und /RD wirken sofort. Liefert die gekippten Ausgänge. */
  flipflops(u: (pin: string) => number | null, t: number): string[] {
    const chg: string[] = [];
    if (this.typ !== 'hc74' || this.vcc === null) return chg;
    for (const k of [1, 2]) {
      const alt = !!this.lvl.get(k + 'CP'), cp = this.read(k + 'CP', u(k + 'CP'));
      const d = this.read(k + 'D', u(k + 'D')), s = !this.read(`/${k}SD`, u(`/${k}SD`)), r = !this.read(`/${k}RD`, u(`/${k}RD`));
      let q = !!this.out.get(k + 'Q'), nq = !!this.out.get(`/${k}Q`);
      if (s || r) { q = s; nq = r; }   // beide LOW: beide Ausgänge HIGH
      else if (cp && !alt) { q = d; nq = !d; } else if (q && nq) nq = false;   // nach dem verbotenen Zustand
      if (this.set(k + 'Q', q, t)) chg.push(k + 'Q');
      if (this.set(`/${k}Q`, nq, t)) chg.push(`/${k}Q`);
    }
    return chg;
  }
  /** Gatter; `warten` = Eingang hängt an einem Ausgang, der in dieser Runde schon gekippt ist */
  gatter(u: (pin: string) => number | null, t: number, warten: (pin: string) => boolean, gekippt: (pin: string) => void): boolean {
    const G = GATTER[this.typ];
    let chg = false;
    if (!G || this.vcc === null) return chg;
    for (const g of G.g) {
      if (g.ein.some(warten)) { chg = true; continue; }
      const [a, b] = g.ein.map((q) => this.read(q, u(q)));
      if (this.set(g.aus, G.f(a, !!b), t)) { chg = true; gekippt(g.aus); }
    }
    return chg;
  }
}
