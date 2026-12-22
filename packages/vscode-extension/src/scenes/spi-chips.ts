/**
 * SPI-Bausteine im Versuchsaufbau (seit 0.24.0). Sie sehen nur Pegel und Spannungen an ihren Anschlüssen, es ist also
 * gleich, ob der Sketch `SPI`, `shiftIn` oder einzelne Pins benutzt.
 *
 * 74HC165 (Nexperia 74HC165, TI SCLS116): PL = LOW lädt D0 … D7 sofort, solange es LOW bleibt. PL = HIGH: Jede steigende
 * Flanke am Takt schiebt um eine Stelle, DS kommt bei Q0 herein, Q7 ist der Ausgang. Der Takt ist CP ODER CE.
 *
 * MCP3008 (Microchip DS21295): Nach CS = LOW ist der erste Takt mit DIN = HIGH das Startbit. Es folgen SGL/DIFF, D2, D1, D0
 * (übernommen bei steigender Flanke). Der Abtastkondensator lädt ab dem 4. Takt nach dem Startbit und wird mit der fallenden
 * Flanke des 5. Takts getrennt; damit erscheint das Nullbit, danach mit jeder fallenden Flanke B9 … B0, dann B1 … B9
 * (LSB zuerst) und Nullen. Ergebnis = 1024 · U_IN / U_REF. CS = HIGH: DOUT hochohmig.
 */
export class Hc165 {
  reg = 0;
  /** Pegel an D7 … D0 */
  d = 0;
  private clk = false;
  get q7(): boolean { return (this.reg & 0x80) !== 0; }
  reset(): void { this.reg = 0; this.clk = false; }
  /** neuer Zustand der Anschlüsse; true = Register geändert */
  step(on: boolean, pl: boolean, clk: boolean, ds: boolean, d: number): boolean {
    const old = this.reg;
    this.d = d;
    if (on) {
      if (!pl) this.reg = d;
      else if (clk && !this.clk) this.reg = ((this.reg << 1) | (ds ? 1 : 0)) & 0xff;
    }
    this.clk = clk;
    return this.reg !== old;
  }
}

export class Mcp3008 {
  /** Pegel an DOUT, null = hochohmig */
  dout: boolean | null = null;
  /** kürzeste Taktperiode der letzten Wandlung (Zyklen, 0 = noch keine) und Zeitpunkt der letzten Wandlung */
  per = 0;
  at = -Infinity;
  private clk = false;
  private n = -1;            // steigende Flanken nach dem Startbit, −1 = wartet auf das Startbit
  private cmd = 0;           // SGL/DIFF, D2, D1, D0
  private code = 0;
  private rise = -1;
  private min = Infinity;
  private last = new Map<string, { v: number; at: number }>();

  reset(): void { this.idle(); this.clk = false; this.per = 0; this.at = -Infinity; this.last.clear(); }
  private idle(): void { this.dout = null; this.n = -1; this.cmd = 0; this.rise = -1; this.min = Infinity; }

  /** neuer Zustand der Anschlüsse; `ch` = Spannung am Kanal, `ref` = VREF (beide gegen AGND); true = DOUT geändert */
  step(on: boolean, cs: boolean, clk: boolean, din: boolean, ch: (k: number) => number, ref: () => number, t: number): boolean {
    const old = this.dout;
    if (!on || cs) this.idle();
    else if (clk && !this.clk) {
      if (this.rise >= 0) this.min = Math.min(this.min, t - this.rise);
      this.rise = t;
      if (this.n < 0) { if (din) { this.n = 0; this.cmd = 0; } }
      else { this.n++; if (this.n <= 4) this.cmd = (this.cmd << 1) | (din ? 1 : 0); }
    } else if (!clk && this.clk && this.n >= 5) {
      const n = this.n;
      if (n === 5) {
        const k = this.cmd & 7, single = (this.cmd & 8) !== 0;
        const u = single ? ch(k) : ch(k) - ch(k ^ 1), r = ref();
        this.code = r > 0 ? Math.max(0, Math.min(1023, Math.floor((1024 * u) / r + 1e-3))) : 0;
        this.at = t;
        this.last.set(single ? 'CH' + k : `CH${k}−CH${k ^ 1}`, { v: this.code, at: t });
        this.dout = false;                                                     // Nullbit
      } else this.dout = n <= 15 ? ((this.code >> (15 - n)) & 1) === 1 : n <= 24 ? ((this.code >> (n - 15)) & 1) === 1 : false;
      if (n === 15) this.per = this.min;                                       // B0: Wandlung vollständig
    }
    this.clk = clk;
    return this.dout !== old;
  }
  /** seit `t` gelesene Kanäle: "CH0 512 · CH1 87" */
  text(t: number): string {
    return [...this.last].filter(([, x]) => x.at >= t).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, x]) => `${k} ${x.v}`).join(' · ');
  }
}
