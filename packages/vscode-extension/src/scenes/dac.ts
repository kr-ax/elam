/**
 * Analoger Ausgang einer Szene wie in der Formelsammlung („D/A-Wandler“, seit 0.33.0): Der STM32C031 hat keinen D/A-Wandler,
 * analogWrite erzeugt eine PWM. Ein RC-Glied (10 kΩ, 10 µF) glättet sie zu U_a. Die Oberfläche zeigt den Ausgang als D/A-Wandler
 * (Ausgabewert x → U = x / (2^n − 1) · U_VCC); PWM und U_a stehen bei Bedarf unter „Signale“.
 * U_a wird zwischen zwei Flanken geschlossen gerechnet. Alle Zeiten aus dem Zyklenzähler (nie Wanduhr).
 * NICHT modelliert: Ausgangswiderstand des Pins, Belastung durch den angeschlossenen Eingang.
 */
export const DAC = { pin: 'PA5', arduino: 'D13', vref: 3.3, r: 10000, c: 10e-6 } as const;

export interface DacView {
  /** Spannung nach dem RC-Glied (V) */
  u: number;
  /** Tastgrad der PWM (0 … 1) */
  duty: number;
  /** Ausgabewert x bei `bits` Bit; `exact` = aus dem Tastgrad eindeutig (bei 16 Bit hat die PWM weniger Stufen) */
  x: number;
  bits: number;
  exact: boolean;
  /** Verlauf von U_a seit der letzten Ansicht: [Zyklus, 0, Volt] hintereinander (wie `trace` im Versuchsaufbau) */
  trace: number[];
  traceEpoch: string;
}

/** Verlauf für „Signale“: neuer Punkt ab dieser Änderung (V), höchste Zahl der Punkte zwischen zwei Ansichten */
const TRACE_DV = 0.01, TRACE_MAX = 60000;
let traceRuns = 0;
const P = DAC;

export class DacOutput {
  private readonly clockHz: number;
  private readonly now: () => number;
  /** Auflösung aus dem Programm (analogWriteResolution), null = unbekannt */
  private readonly bits: () => number | null;
  // Spannung u0 zum Zyklus `at`, danach fester Pegel
  private u0 = 0;
  private at = 0;
  private level = false;
  /** letzte Flanke, letzte steigende Flanke, Pulsbreite und Periode (Zyklen) */
  private edgeAt = 0;
  private rise = -1;
  private high = 0;
  private period = 0;
  private trace: number[] = [];
  private traceEpoch = '';
  private last = 0;
  /** noch nicht aufgezeichnete Abschnitte mit festem Pegel */
  private segs: Array<{ c0: number; c1: number; u0: number; high: boolean }> = [];

  constructor(opts: { clockHz: number; now: () => number; bits: () => number | null }) {
    this.clockHz = opts.clockHz;
    this.now = opts.now;
    this.bits = opts.bits;
  }

  reset(): void {
    this.u0 = 0; this.at = this.edgeAt = this.now(); this.level = false;
    this.rise = -1; this.high = this.period = 0;
    this.segs = []; this.last = 0;
    this.trace = [this.at, 0, 0];
    this.traceEpoch = `dac${++traceRuns}`;
  }

  /** U_a zum Zyklus c (nicht vor der letzten Flanke) */
  uAt(c: number): number {
    const goal = this.level ? P.vref : 0;
    return goal + (this.u0 - goal) * Math.exp(-Math.max(0, c - this.at) / this.clockHz / (P.r * P.c));
  }
  /** Abschnitt mit festem Pegel bis Zyklus c abschließen */
  private close(c: number): void {
    if (c <= this.at) return;   // zwei Ansichten im selben Zyklus: kein Abschnitt der Länge 0
    this.segs.push({ c0: this.at, c1: c, u0: this.u0, high: this.level });
    this.u0 = this.uAt(c);
    this.at = c;
  }

  /** Pegelwechsel am Pin */
  edge(level: boolean, cycle: number): void {
    if (level === this.level) return;
    this.close(Math.max(cycle, this.at));
    this.level = level;
    this.edgeAt = cycle;
    if (level) {
      if (this.rise >= 0) this.period = cycle - this.rise;
      this.rise = cycle;
      this.record();
    } else if (this.rise >= 0) this.high = cycle - this.rise;
  }

  /** Seit wann steht der Pin still? Mehr als zwei Perioden (mindestens 3 ms) = keine PWM, also x = 0 oder größter Wert. */
  private still(): boolean { return this.now() - this.edgeAt > Math.max(2 * this.period, this.clockHz * 0.003); }
  private duty(): number {
    if (this.still() || !this.period) return this.level && this.still() ? 1 : 0;
    return Math.min(1, this.high / this.period);
  }

  private point(c: number, v: number): void {
    this.trace.push(Math.round(c), 0, Math.round(v * 10000) / 10000);
    this.last = v;
    if (this.trace.length > TRACE_MAX * 4) this.trace.splice(0, this.trace.length - TRACE_MAX * 3);
  }
  /**
   * Abschnitte einer PWM-Periode aufzeichnen. Welligkeit unter TRACE_DV: nur der Mittelwert (die Linie würde sonst flackern).
   * Darüber der echte Verlauf mit Zwischenpunkten, z. B. bei einem großen Sprung oder langsamer PWM.
   */
  private record(): void {
    const S = this.segs, tau = P.r * P.c * this.clockHz;
    this.segs = [];
    if (!S.length) return;
    const us = [...S.map((s) => s.u0), this.u0], end = S[S.length - 1].c1;
    if (Math.max(...us) - Math.min(...us) < TRACE_DV) {
      const sum = S.reduce((n, s, i) => n + ((us[i] + us[i + 1]) / 2) * (s.c1 - s.c0), 0);
      const mean = sum / Math.max(1, end - S[0].c0);
      if (Math.abs(mean - this.last) >= 0.002) this.point(end, mean);
      return;
    }
    for (const s of S) {
      const goal = s.high ? P.vref : 0, dir = Math.sign(goal - s.u0);
      for (let v = s.u0 + dir * TRACE_DV; dir && (goal - v) * dir > 0; v += dir * TRACE_DV) {
        const c = s.c0 - tau * Math.log((goal - v) / (goal - s.u0));
        if (c >= s.c1) break;
        this.point(c, v);
      }
      this.point(s.c1, goal + (s.u0 - goal) * Math.exp(-(s.c1 - s.c0) / tau));
    }
  }

  /** U_a liegt ab diesem Zyklus dauernd unter `limit`? Zeit des Unterschreitens bei stehendem LOW, sonst null */
  belowSince(limit: number): number | null {
    if (this.level || this.uAt(this.now()) >= limit) return null;
    return this.u0 <= limit ? this.at : this.at + P.r * P.c * this.clockHz * Math.log(this.u0 / limit);
  }

  view(): DacView {
    const c = this.now(), n = this.bits() ?? 12, max = 2 ** n - 1;
    if (this.still()) { this.close(c); this.record(); }   // ohne Flanken schließt sonst niemand den Abschnitt ab
    const duty = this.duty();
    return {
      u: this.uAt(c), duty, x: Math.round(duty * max), bits: n,
      exact: duty === 0 || duty === 1 || Math.min(this.period, 32768) >= max,
      trace: this.trace.splice(0), traceEpoch: this.traceEpoch,
    };
  }
}
