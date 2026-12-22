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
 *
 * MAX7219 (Maxim 19-4452): Jede steigende Flanke an CLK schiebt DIN in ein 16-Bit-Register, unabhängig von LOAD. Die steigende
 * Flanke an LOAD (CS) übernimmt: D11 … D8 = Register, D7 … D0 = Wert. DOUT ändert sich mit der fallenden Flanke (16,5 Takte nach
 * DIN). Nach dem Einschalten sind die Steuerregister 0, der Baustein ist abgeschaltet.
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

/** Zeichensatz „Code B“ für D3 … D0, Bits wie im Register: D6 = A … D0 = G */
const CODE_B = [0x7e, 0x30, 0x6d, 0x79, 0x33, 0x5b, 0x5f, 0x70, 0x7f, 0x7b, 0x01, 0x4f, 0x37, 0x0e, 0x67, 0x00];
/** Segmentstrom und Eigenverbrauch laut Datenblatt (R_SET = 9,53 kΩ), in A */
const MAX_ISEG = 0.04, MAX_I0 = 0.008, MAX_ISHDN = 150e-6;

export class Max7219 {
  /** Pegel an DOUT */
  dout = false;
  /** Zeilenregister DIG0 … DIG7 */
  dig = new Uint8Array(8);
  decode = 0; intensity = 0; limit = 0;
  /** true = normaler Betrieb, false = abgeschaltet (Shutdown) */
  run = false;
  test = false;
  /** kürzeste Taktperiode des letzten Telegramms (Zyklen, 0 = noch keines) und Zeitpunkt der Übernahme */
  per = 0;
  at = -Infinity;
  private sr = 0;
  private clk = false;
  private load = false;
  private on = false;
  private rise = -1;
  private min = Infinity;

  reset(): void {
    this.dout = false; this.dig.fill(0); this.decode = this.intensity = this.limit = 0; this.run = this.test = false;
    this.per = 0; this.at = -Infinity; this.sr = 0; this.clk = this.load = this.on = false; this.rise = -1; this.min = Infinity;
  }
  /** neuer Zustand der Anschlüsse; true = Ausgang oder Anzeige geändert */
  step(on: boolean, clk: boolean, load: boolean, din: boolean, t: number): boolean {
    if (!on) { const chg = this.on; if (chg) this.reset(); this.clk = clk; this.load = load; return chg; }
    let changed = !this.on;
    this.on = true;
    if (clk && !this.clk) {
      this.sr = ((this.sr << 1) | (din ? 1 : 0)) & 0xffff;
      if (this.rise >= 0) this.min = Math.min(this.min, t - this.rise);
      this.rise = t;
    } else if (!clk && this.clk) {
      const q = (this.sr & 0x8000) !== 0;
      if (q !== this.dout) { this.dout = q; changed = true; }
    }
    if (load && !this.load) {
      this.write((this.sr >> 8) & 15, this.sr & 0xff);
      if (this.min !== Infinity) this.per = this.min;
      this.at = t; this.min = Infinity; this.rise = -1; changed = true;
    }
    this.clk = clk; this.load = load;
    return changed;
  }
  private write(reg: number, x: number): void {
    if (reg >= 1 && reg <= 8) this.dig[reg - 1] = x;
    else if (reg === 9) this.decode = x;
    else if (reg === 10) this.intensity = x & 15;
    else if (reg === 11) this.limit = x & 7;
    else if (reg === 12) this.run = (x & 1) === 1;
    else if (reg === 15) this.test = (x & 1) === 1;
  }
  /** leuchtende LEDs je Zeile (Bit 7 = DP) */
  rows(): number[] {
    if (this.test) return Array(8).fill(0xff);
    return Array.from(this.dig, (x, i) => (!this.run || i > this.limit ? 0 : (this.decode >> i) & 1 ? (x & 0x80) | CODE_B[x & 15] : x));
  }
  /** Anteil der Zeit, in der eine leuchtende LED Strom führt: Helligkeit (1/32 … 31/32) geteilt durch die Zahl der Zeilen */
  duty(): number { return this.test ? 31 / 32 / 8 : (2 * this.intensity + 1) / 32 / (this.limit + 1); }
  /** mittlerer Strom aus der Versorgung in A */
  current(): number {
    if (!this.run && !this.test) return MAX_ISHDN;
    let n = 0;
    for (let x of this.rows()) for (; x; x &= x - 1) n++;
    return MAX_I0 + n * MAX_ISEG * this.duty();
  }
}
