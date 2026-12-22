/**
 * Szene „Flaschen-Förderband“ (seit 0.9.0): Umwelt-Modell für den Simulator (ohne DOM, ohne vscode, gut testbar).
 *
 * Ein Gleichstrommotor an PB4 (Arduino D5, TIM3_CH1) treibt ein Förderband. Die Szene liest NUR den Pegel an PB4
 * (nicht die Timer-Register): Hardware-PWM, Software-PWM und digitalWrite wirken gleich.
 *
 * Motor-Modell (zwei Verzögerungsglieder 1. Ordnung, geschlossen gerechnet je Abschnitt mit konstantem Pegel u):
 *   Strom/Antriebskraft:  ū' = (u − ū) / τe      (τe = 10 ms)
 *   Bandtempo (Anteil):   v' = (ū − v) / τm      (τm = 0,5 s), Band v·vmax (vmax = 0,5 m/s)
 *   Beschleunigung:       a  = vmax · (ū − v) / τm
 * Flaschen kippen, wenn |ū − v| > 0,35 (= |a| > 0,35 · vmax/τm): beim zu ruckartigen Anfahren oder Bremsen, oder
 * wenn die PWM so langsam ist, dass das Band ruckelt. Bei PWM ≥ 100 Hz glättet τe die Pulse fast vollständig.
 *
 * Alle 0,25 m Bandweg stellt eine Zuführung eine Flasche an den Anfang; das Band ist 2,0 m lang. Am Ende wird jede
 * Flasche gezählt (befördert oder umgekippt). Die Taster (gegen GND, gedrückt = LOW) bedient die Oberfläche;
 * die Szene erfährt Tastendrücke vom Simulator (`uiInput`). Die Lampe an PA6 zeigt die Szene nur an.
 *
 * Alle Zeiten kommen aus dem Zyklenzähler der CPU (nie aus der Wanduhr). Die Szene treibt keine Pins.
 *
 * NICHT modelliert: Motorspannung/-strom in Volt/Ampere, Gegen-EMK-Bremse, Haftreibung, Drehrichtung, Rutschen des
 * Bandes, unterschiedliche Flaschen, Lichtschranke, Stau am Bandende.
 */
import { DEC, T } from '../i18n.ts';
import type { SimScene, SceneCmd, SceneIO } from './scene.ts';
import type { CheckStatus } from './crossing.ts';

export const CONVEYOR = {
  motor: 'PB4', motorArduino: 'D5', motorChannel: 'TIM3_CH1',
  lamp: 'PA6', lampArduino: 'D12',
  buttons: {
    start: { pin: 'PA7', arduino: 'D11', label: 'Start' },
    stop: { pin: 'PA0', arduino: 'A0', label: 'Stop' },
    faster: { pin: 'PA1', arduino: 'A1', label: 'schneller' },
    slower: { pin: 'PA4', arduino: 'A2', label: 'langsamer' },
  },
  /** Zeitkonstanten (s) und Höchsttempo (m/s) */
  tauE: 0.010, tauM: 0.5, vMax: 0.5,
  /** Kippgrenze: |ū − v| (Anteil) */
  tip: 0.35,
  /** Band und Flaschenabstand (m) */
  bandM: 2.0, gapM: 0.25,
  /** Auswertung */
  startS: 1, stopS: 3, stopQuietS: 0.3, pwmMinHz: 100, holdS: 1, levels: 3, softFrac: 0.8, still: 0.01,
  /** Abtastung für Auswertung (s) */
  sampleS: 0.1,
} as const;

const BTN_PINS: readonly string[] = Object.values(CONVEYOR.buttons).map((b) => b.pin);

export interface ConveyorCheck {
  id: 'A1' | 'A2' | 'A3' | 'B1' | 'B2' | 'C1' | 'C2';
  label: string;
  status: CheckStatus;
  text: string;
  star: boolean;
}

export interface BottleView { id: number; x: number; fallen: boolean }

export interface ConveyorView {
  id: 'conveyor';
  t: number;
  motor: {
    level: boolean;
    /** gemessener Tastgrad 0..1 der letzten vollständigen Periode (dauernd an/aus: 1/0) */
    duty: number;
    /** PWM-Frequenz (Hz); 0 = keine Pulse (dauernd an oder aus) */
    hz: number;
    used: boolean;
  };
  /** Antriebskraft ū und Bandtempo v als Anteil 0..1; Tempo in m/s */
  drive: number;
  v: number;
  speed: number;
  /** Beschleunigung als Anteil der Kippgrenze (−…+, |x| > 1 = kippt) */
  load: number;
  /** zurückgelegter Bandweg (m), für die Rollen */
  travel: number;
  lamp: boolean;
  /** von der Oberfläche gedrückte Taster */
  pressed: Record<string, boolean>;
  bottles: BottleView[];
  stats: { delivered: number; fallen: number; tipEvents: number };
  lastTip: { t: number; cause: string } | null;
  checks: ConveyorCheck[];
}

type Ev = { at: number; kind: 'evalStart' | 'evalStop'; press: number };

// i18n-aus: Auswertung, seit 0.9.0 nicht mehr angezeigt
const LABELS: Record<ConveyorCheck['id'], string> = {
  A1: 'Start', A2: 'Stop', A3: 'Lampe', B1: 'PWM', B2: 'Geschwindigkeiten', C1: 'Sanftanlauf', C2: 'Sanftauslauf',
};
// i18n-an

export class ConveyorScene implements SimScene {
  readonly sceneId = 'conveyor' as const;
  readonly ownedPins: readonly string[] = [];
  readonly watchPins: readonly string[] = [CONVEYOR.motor, CONVEYOR.lamp];
  readonly clockHz: number;
  private io: SceneIO | null = null;
  due = Infinity;
  // Motorzustand ab Zyklus `at`
  private at = 0;
  private u = 0;
  private ub = 0;
  private v = 0;
  private x = 0;
  // Pin-Messung
  private level = false;
  private lastRise: number | null = null;
  private lastFall: number | null = null;
  /** zuletzt abgeschlossene Periode (Zyklen) und ihre HIGH-Zeit */
  private measPer = 0;
  private measHigh = 0;
  private lastEdge = 0;
  private lastHighAt = -Infinity;
  private used = false;
  private lamp = false;
  private pressed: Record<string, boolean> = {};
  // Flaschen
  private bottles: Array<{ id: number; at: number; fallen: boolean }> = [];
  private nextK = 0;
  private stats = { delivered: 0, fallen: 0, tipEvents: 0 };
  private lastTip: { t: number; cause: () => string } | null = null;
  // Auswertung
  private queue: Ev[] = [];
  private nextSample = 0;
  private checks = new Map<ConveyorCheck['id'], { status: CheckStatus; text: string }>();
  private stable = -1;
  private stableSince = 0;
  private levelsSeen = new Set<number>();
  private runUp: { tipped: boolean } | null = null;
  private runDown: { tipped: boolean } | null = null;

  constructor(opts: { clockHz: number }) {
    this.clockHz = opts.clockHz;
    this.reset();
  }

  private cyc(s: number): number { return Math.round(s * this.clockHz); }
  private sec(c: number): number { return c / this.clockHz; }
  private now(): number { return this.io ? this.io.now() : 0; }

  attach(io: SceneIO): void { this.io = io; }
  detach(): void { this.io = null; }

  reset(): void {
    const base = this.now();
    this.at = base; this.u = 0; this.ub = 0; this.v = 0; this.x = 0;
    this.level = false; this.lastRise = null; this.lastFall = null; this.measPer = 0; this.measHigh = 0; this.lastEdge = base;
    this.lastHighAt = -Infinity; this.used = false; this.lamp = false; this.pressed = {};
    this.bottles = []; this.nextK = 0;
    this.queue = [];
    this.resetScore();
    this.placeBottles();
    this.nextSample = base + this.cyc(CONVEYOR.sampleS);
    this.updateDue();
  }

  /** Zähler und Auswertung zurücksetzen; das Band läuft weiter. */
  resetScore(): void {
    this.stats = { delivered: 0, fallen: 0, tipEvents: 0 };
    this.lastTip = null;
    this.checks = new Map();
    this.stable = -1;
    this.stableSince = this.now();
    this.levelsSeen = new Set();
    this.runUp = this.v < CONVEYOR.still ? { tipped: false } : null;
    this.runDown = null;
  }

  command(cmd: SceneCmd): boolean {
    if (cmd === 'resetScore') { this.advance(this.now()); this.resetScore(); return true; }
    return false;
  }

  // ---------------------------------------------------------------- Eingänge

  /** Pegelwechsel an PB4 (Motor) oder PA6 (Lampe), zyklengenau aus dem GPIO-Protokoll. */
  outputEdge(pin: string, level: boolean, cycle: number): void {
    if (pin === CONVEYOR.lamp) { this.lamp = level; return; }
    if (pin !== CONVEYOR.motor) return;
    this.advance(cycle);
    if (level === this.level) return;
    this.level = level;
    this.u = level ? 1 : 0;
    this.lastEdge = cycle;
    this.used = true;
    if (level) {
      if (this.lastRise !== null) {
        this.measPer = cycle - this.lastRise;
        this.measHigh = this.lastFall !== null && this.lastFall > this.lastRise ? this.lastFall - this.lastRise : this.measPer;
      }
      this.lastRise = cycle;
    } else { this.lastFall = cycle; this.lastHighAt = cycle; }
    this.sample(cycle);
  }

  /** Taster der Oberfläche: `level` false = gedrückt (gegen GND), null = losgelassen. */
  uiInput(pin: string, level: boolean | null, cycle: number): void {
    if (!BTN_PINS.includes(pin)) return;
    const down = level === false;
    if (!!this.pressed[pin] === down) return;
    this.pressed[pin] = down;
    if (!down) return;
    this.advance(cycle);
    if (pin === CONVEYOR.buttons.start.pin) this.push({ at: cycle + this.cyc(CONVEYOR.startS), kind: 'evalStart', press: cycle });
    if (pin === CONVEYOR.buttons.stop.pin) this.push({ at: cycle + this.cyc(CONVEYOR.stopS), kind: 'evalStop', press: cycle });
    this.updateDue();
  }

  private push(e: Ev): void {
    this.queue.push(e);
    this.queue.sort((a, b) => a.at - b.at);
  }

  tick(): void {
    const now = this.now();
    if (now < this.due) return;
    this.advance(now);
    while (this.queue.length && this.queue[0].at <= now) this.evaluate(this.queue.shift()!);
    if (now >= this.nextSample) {
      this.sample(now);
      this.nextSample = now + this.cyc(CONVEYOR.sampleS);
    }
    this.updateDue();
  }

  nextEventCycles(): number {
    return Math.max(0, this.due - this.now());
  }

  private updateDue(): void {
    this.due = Math.min(this.nextSample, this.queue.length ? this.queue[0].at : Infinity);
  }

  // ---------------------------------------------------------------- Motor (geschlossen gerechnet)

  /** Zustand nach t Sekunden mit konstantem u (ohne Speichern). */
  private solve(t: number): { ub: number; v: number; dx: number } {
    const { tauE: e, tauM: m, vMax } = CONVEYOR;
    const u = this.u, D = this.ub - u, B = (D * e) / (e - m), A = this.v - u - B;
    const ee = Math.exp(-t / e), em = Math.exp(-t / m);
    return {
      ub: u + D * ee,
      v: u + A * em + B * ee,
      dx: vMax * (u * t + A * m * (1 - em) + B * e * (1 - ee)),
    };
  }

  /** Zeitpunkt (s ab jetzt, 0..T) mit dem größten |ū − v| im Abschnitt. */
  private peak(T: number): number {
    const { tauE: e, tauM: m } = CONVEYOR;
    const u = this.u, D = this.ub - u, B = (D * e) / (e - m), A = this.v - u - B;
    const g = (t: number): number => Math.abs((D - B) * Math.exp(-t / e) - A * Math.exp(-t / m));
    let best = 0, gb = g(0);
    const gT = g(T);
    if (gT > gb) { best = T; gb = gT; }
    const r = (A * e) / ((D - B) * m);
    if (r > 0 && Number.isFinite(r)) {
      const ts = Math.log(r) / (1 / m - 1 / e);
      if (ts > 0 && ts < T && g(ts) > gb) best = ts;
    }
    return best;
  }

  private step(t: number): void {
    if (t <= 0) return;
    const s = this.solve(t);
    this.ub = s.ub; this.v = Math.max(0, s.v); this.x += s.dx;
  }

  /** Rechnet bis Zyklus c (Pegel u bleibt in dieser Zeit gleich). */
  private advance(c: number): void {
    if (c <= this.at) return;
    const T = this.sec(c - this.at);
    const tp = this.peak(T);
    const s = this.solve(tp);
    if (Math.abs(s.ub - s.v) > CONVEYOR.tip) {
      this.step(tp);
      this.placeBottles();
      this.tipAll(this.at + this.cyc(tp));
      this.step(T - tp);
    } else this.step(T);
    this.at = c;
    this.placeBottles();
    this.track(c);
  }

  private placeBottles(): void {
    while (this.nextK * CONVEYOR.gapM <= this.x + 1e-12) {
      this.bottles.push({ id: this.nextK + 1, at: this.nextK * CONVEYOR.gapM, fallen: false });
      this.nextK++;
    }
    const keep: typeof this.bottles = [];
    for (const b of this.bottles) {
      if (this.x - b.at >= CONVEYOR.bandM) { if (b.fallen) this.stats.fallen++; else this.stats.delivered++; }
      else keep.push(b);
    }
    this.bottles = keep;
  }

  private tipAll(c: number): void {
    const up = this.bottles.filter((b) => !b.fallen);
    if (up.length === 0) return;
    for (const b of up) b.fallen = true;
    this.stats.tipEvents++;
    const m = this.meter(c);
    const accel = this.ub - this.v;
    const slow = m.hz > 0 && m.hz < 50 && m.duty > 0.02 && m.duty < 0.98;
    const cause = (): string => (slow ? T('Band ruckelt (PWM {0} Hz – zu langsam)', fmt1(m.hz)) : accel > 0 ? T('Anfahren zu ruckartig') : T('Bremsen zu ruckartig'));
    this.lastTip = { t: this.sec(c), cause };
    if (this.runUp && accel > 0) this.runUp.tipped = true;
    if (this.runDown && accel < 0) this.runDown.tipped = true;
  }

  // i18n-aus: Auswertung, seit 0.9.0 nicht mehr angezeigt
  /** Anfahren/Auslaufen verfolgen (C1/C2). */
  private track(c: number): void {
    const { still, softFrac } = CONVEYOR;
    if (this.v < still) {
      if (this.runDown) {
        this.set('C2', this.runDown.tipped ? 'open' : 'pass', this.runDown.tipped ? 'Flaschen gekippt beim Bremsen' : `aus voller Fahrt ohne Kippen gestoppt`);
        this.runDown = null;
      }
      if (!this.runUp) this.runUp = { tipped: false };
    } else if (this.v >= softFrac) {
      if (this.runUp) {
        this.set('C1', this.runUp.tipped ? 'open' : 'pass', this.runUp.tipped ? 'Flaschen gekippt beim Anfahren' : `auf ${Math.round(this.v * 100)} % ohne Kippen`);
        this.runUp = null;
      }
      if (!this.runDown) this.runDown = { tipped: false };
    }
    void c;
  }

  // ---------------------------------------------------------------- Messung

  /** Tastgrad und Frequenz am Motorpin zum Zyklus c. */
  private meter(c: number): { duty: number; hz: number } {
    const per = this.measPer;
    if (per > 0 && c - this.lastEdge <= Math.max(this.cyc(0.05), 3 * per)) {
      return { duty: this.measHigh / per, hz: this.clockHz / per };
    }
    return { duty: this.level ? 1 : 0, hz: 0 };
  }

  /** Geschwindigkeitsstufen (B2) und PWM-Erkennung (B1) – nach jeder Flanke und regelmäßig. */
  private sample(c: number): void {
    const m = this.meter(c);
    if (m.hz > 0) {
      if (m.hz >= CONVEYOR.pwmMinHz && m.duty > 0.01 && m.duty < 0.99) this.set('B1', 'pass', `PWM ${fmtHz(m.hz)}, Tastgrad ${Math.round(m.duty * 100)} %`);
      else if (this.checks.get('B1')?.status !== 'pass') this.set('B1', 'fail', m.hz < CONVEYOR.pwmMinHz ? `PWM ${fmtHz(m.hz)} – zu langsam (soll ≥ ${CONVEYOR.pwmMinHz} Hz)` : `Tastgrad ${Math.round(m.duty * 100)} %`);
    }
    const d = m.duty;
    if (Math.abs(d - this.stable) > 0.02) { this.stable = d; this.stableSince = c; }
    else if (d > 0.02 && c - this.stableSince >= this.cyc(CONVEYOR.holdS)) {
      const lv = Math.round(d * 20) * 5;
      if (!this.levelsSeen.has(lv)) {
        this.levelsSeen.add(lv);
        const list = [...this.levelsSeen].sort((a, b) => a - b).map((x) => `${x} %`).join(', ');
        this.set('B2', this.levelsSeen.size >= CONVEYOR.levels ? 'pass' : 'open', `${this.levelsSeen.size} von ${CONVEYOR.levels}: ${list}`);
      }
    }
  }

  private evaluate(e: Ev): void {
    const T = e.at;
    const hadHigh = this.level || this.lastHighAt >= e.press;
    if (e.kind === 'evalStart') {
      if (hadHigh) this.set('A1', 'pass', 'Motor läuft nach Start');
      else this.set('A1', 'fail', `Motor ${CONVEYOR.startS} s nach Start noch aus`);
      if (hadHigh) this.set('A3', this.lamp ? 'pass' : 'fail', this.lamp ? 'Lampe an, Band läuft' : `Lampe ${CONVEYOR.lamp} aus, obwohl das Band läuft`);
    } else {
      const quiet = !this.level && this.lastHighAt < T - this.cyc(CONVEYOR.stopQuietS);
      if (quiet) this.set('A2', 'pass', 'Motor aus nach Stop');
      else this.set('A2', 'fail', `Motor ${CONVEYOR.stopS} s nach Stop noch an`);
      if (quiet) this.set('A3', this.lamp ? 'fail' : 'pass', this.lamp ? `Lampe ${CONVEYOR.lamp} an, obwohl das Band steht` : 'Lampe aus, Band steht');
    }
  }

  // i18n-an
  private set(id: ConveyorCheck['id'], status: CheckStatus, text: string): void {
    this.checks.set(id, { status, text });
  }

  // ---------------------------------------------------------------- Ansicht

  view(): ConveyorView {
    const now = this.now();
    this.advance(now);
    const m = this.meter(now);
    const ids: ConveyorCheck['id'][] = ['A1', 'A2', 'A3', 'B1', 'B2', 'C1', 'C2'];
    const checks = ids.map((id): ConveyorCheck => {
      const c = this.checks.get(id);
      const star = id === 'C1' || id === 'C2';
      if (c) return { id, label: LABELS[id], status: c.status, text: c.text, star };
      // i18n-aus: Auswertung, seit 0.9.0 nicht mehr angezeigt
      const idle: Record<string, string> = {
        A1: 'Start drücken', A2: 'Stop drücken', A3: 'wird bei Start/Stop geprüft', B1: this.used ? 'keine Pulse' : 'Motor noch nicht angesteuert',
        B2: `0 von ${CONVEYOR.levels}`, C1: 'aus dem Stand auf ≥ 80 %', C2: 'aus ≥ 80 % bis zum Stillstand',
      };
      // i18n-an
      return { id, label: LABELS[id], status: star || id === 'B2' ? 'open' : 'off', text: idle[id], star };
    });
    return {
      id: 'conveyor', t: this.sec(now),
      motor: { level: this.level, duty: m.duty, hz: m.hz, used: this.used },
      drive: this.ub, v: this.v, speed: this.v * CONVEYOR.vMax,
      load: (this.ub - this.v) / CONVEYOR.tip,
      travel: this.x, lamp: this.lamp, pressed: { ...this.pressed },
      bottles: this.bottles.map((b) => ({ id: b.id, x: this.x - b.at, fallen: b.fallen })),
      stats: { ...this.stats }, lastTip: this.lastTip && { t: this.lastTip.t, cause: this.lastTip.cause() }, checks,
    };
  }
}

function fmt1(x: number): string { return x.toFixed(1).replace('.', DEC); }
function fmtHz(hz: number): string { return hz >= 1000 ? `${fmt1(hz / 1000)} kHz` : hz >= 10 ? `${Math.round(hz)} Hz` : `${fmt1(hz)} Hz`; }
