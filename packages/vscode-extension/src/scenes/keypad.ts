/**
 * Szene „Codeschloss mit Matrixtastatur“ (seit 0.13.0): 4×4-Folientastatur (Parallax #27899) an 8 GPIOs,
 * dazu grüne LED, rote LED und Türöffner einer Schaltschranktür.
 *   Zeilen R1–R4: PC7 (D9), PA9 (D8), PA15 (D7), PB5 (D6)
 *   Spalten C1–C4: PB4 (D5), PB10 (D4), PB3 (D3), PA10 (D2)
 *   LED grün PB0 (D10), LED rot PA7 (D11), Türöffner PA6 (D12)       – Pins laut UM2953 Tab. 11
 * Tasten: 1 2 3 A / 4 5 6 B / 7 8 9 C / * 0 # D (Zeile × Spalte).
 *
 * Elektrisches Modell: Eine gedrückte Taste verbindet ihre Zeile mit ihrer Spalte. Die Szene bildet daraus
 * zusammenhängende Netze. Treibt der Controller einen Pin eines Netzes als Ausgang (Push-Pull, oder Open-Drain
 * LOW), bekommen alle anderen Pins des Netzes diesen Pegel von außen; LOW gewinnt (Kurzschluss nicht modelliert).
 * Wird ein Netz von keinem Ausgang getrieben, hält die Szene seine Pins schwach auf HIGH.
 *
 * Warum schwach HIGH: Das GPIO-Modell protokolliert nur Pegeländerungen, keine Moduswechsel. `Keypad.h` schaltet eine
 * Spalte zwischen „Ausgang LOW“ und „Eingang“ um. Liegt am Eingang von außen HIGH, ist jeder solche Wechsel eine
 * Flanke – die Szene erfährt davon zyklengenau (Ticker nach jedem Befehl) und rechnet die Netze neu. Die Zeilen
 * haben seit 0.17.8 im Aufbau externe Pull-up-Widerstände (10 kΩ nach 3,3 V): Keypad.h schaltet mit dem STM32-Core 3.x den
 * internen Pull-up nicht ein (pinMode-Nachbildung, INPUT_PULLUP → INPUT). Das schwache HIGH der Szene entspricht damit
 * dem echten Aufbau. NICHT modelliert: schwebender Eingang ohne Pull (liest hier 1).
 *
 * Bedienung: Taste drücken/loslassen über `param('k0' … 'k15', 1/0)`. Eine Taste bleibt mindestens `minHoldMs`
 * gedrückt (auch bei sehr kurzem Klick). Checkbox „Tasten prellen“: `param('bounce', 1/0)` – der Kontakt öffnet und
 * schließt beim Drücken und Loslassen einige Male innerhalb von `bounceMs` (Muster wie beim Besucherzähler).
 * Jeder Kontaktwechsel ist ein eigenes Szenen-Ereignis (`due`), Regel 0.8.1 bleibt erfüllt.
 *
 * NICHT modelliert: Kontaktwiderstand, Kapazität der Leitungen, Kurzschlussstrom, Dioden (die Folie hat keine:
 * mehrere Tasten können „Geistertasten“ erzeugen – das ergibt sich aus dem Netzmodell), Türmechanik (Tür ist
 * entriegelt, solange der Türöffner angesteuert wird).
 */
import type { SimScene, SceneCmd, SceneIO } from './scene.ts';

export const KEYPAD = {
  rows: ['PC7', 'PA9', 'PA15', 'PB5'],
  rowsArduino: ['D9', 'D8', 'D7', 'D6'],
  cols: ['PB4', 'PB10', 'PB3', 'PA10'],
  colsArduino: ['D5', 'D4', 'D3', 'D2'],
  green: 'PB0', greenArduino: 'D10',
  red: 'PA7', redArduino: 'D11',
  door: 'PA6', doorArduino: 'D12',
  keys: ['1', '2', '3', 'A', '4', '5', '6', 'B', '7', '8', '9', 'C', '*', '0', '#', 'D'],
  /** kürzeste Haltezeit einer Taste (ms) */
  minHoldMs: 120,
  /** Prelldauer (ms) */
  bounceMs: 5,
} as const;

/** Anteil der Prelldauer, bei dem der Kontakt wechselt (ungerade Anzahl: am Ende gilt der neue Zustand). */
const BOUNCE_PRESS = [0, 0.08, 0.19, 0.36, 0.52, 0.74, 1];
const BOUNCE_RELEASE = [0, 0.15, 0.38, 0.71, 1];

/** Pegel, die der Controller an den Pins aktiv treibt (null = treibt nicht), in derselben Reihenfolge. */
export type McuLevels = (pins: readonly string[]) => Array<boolean | null>;
/** Pegel am Pin (wie ein Messgerät). */
export type PinLevel = (pin: string) => boolean;

export interface KeypadView {
  id: 'keypad';
  t: number;
  /** Kontakt geschlossen (nach Prellen), Index = Zeile · 4 + Spalte */
  contact: boolean[];
  /** von der Oberfläche gehalten */
  held: boolean[];
  /** Pegel der Zeilen- und Spaltenpins */
  rowLevel: boolean[];
  colLevel: boolean[];
  /** vom Controller getrieben: 'low' | 'high' | null (Eingang) */
  rowDrive: Array<'low' | 'high' | null>;
  colDrive: Array<'low' | 'high' | null>;
  green: boolean;
  red: boolean;
  door: boolean;
  bounce: boolean;
}

export class KeypadScene implements SimScene {
  readonly sceneId = 'keypad' as const;
  readonly ownedPins: readonly string[] = [...KEYPAD.rows, ...KEYPAD.cols];
  readonly watchPins: readonly string[] = [...KEYPAD.rows, ...KEYPAD.cols, KEYPAD.green, KEYPAD.red, KEYPAD.door];
  due = Infinity;
  readonly watchConfig = true;
  readonly clockHz: number;
  private io: SceneIO | null = null;
  private readonly mcu: McuLevels;
  private readonly pinLevel: PinLevel;
  private contact: boolean[] = new Array(16).fill(false);
  private held: boolean[] = new Array(16).fill(false);
  private pressedAt: number[] = new Array(16).fill(-Infinity);
  private bounce = false;
  /** geplante Kontaktwechsel (aufsteigend nach `at`) */
  private queue: Array<{ at: number; key: number; on: boolean }> = [];
  /** zuletzt von außen gesetzter Pegel je Pin (um unnötige Aufrufe zu sparen) */
  private ext = new Map<string, boolean>();

  constructor(opts: { clockHz: number; mcuLevels: McuLevels; pinLevel: PinLevel }) {
    this.clockHz = opts.clockHz;
    this.mcu = opts.mcuLevels;
    this.pinLevel = opts.pinLevel;
  }

  private now(): number { return this.io ? this.io.now() : 0; }
  private ms(x: number): number { return Math.round((x / 1000) * this.clockHz); }

  attach(io: SceneIO): void { this.io = io; }
  detach(): void { this.io = null; }

  reset(): void {
    this.contact.fill(false);
    this.held.fill(false);
    this.pressedAt.fill(-Infinity);
    this.queue = [];
    this.due = Infinity;
    this.ext.clear();
    this.solve();
  }

  command(_cmd: SceneCmd): boolean { return false; }

  param(name: string, value: number, cycle: number): boolean {
    if (name === 'bounce') { this.bounce = value !== 0; return true; }
    const m = /^k(\d{1,2})$/.exec(name);
    if (!m) return false;
    const k = Number(m[1]);
    if (k < 0 || k > 15) return false;
    const on = value !== 0;
    if (on === this.held[k]) return true;
    this.held[k] = on;
    let t0 = cycle;
    if (on) this.pressedAt[k] = cycle;
    else t0 = Math.max(cycle, this.pressedAt[k] + this.ms(KEYPAD.minHoldMs));
    // alte, noch nicht abgespielte Wechsel dieser Taste verwerfen
    this.queue = this.queue.filter((e) => e.key !== k);
    if (this.bounce) {
      const frac = on ? BOUNCE_PRESS : BOUNCE_RELEASE;
      frac.forEach((f, i) => this.queue.push({ at: t0 + this.ms(f * KEYPAD.bounceMs), key: k, on: i % 2 === 0 ? on : !on }));
    } else {
      this.queue.push({ at: t0, key: k, on });
    }
    this.queue.sort((a, b) => a.at - b.at);
    this.due = this.queue.length ? this.queue[0].at : Infinity;
    // sofort fällige Wechsel (Drücken ohne Prellen) gleich anwenden
    if (this.now() >= this.due) this.tick();
    return true;
  }

  tick(): void {
    const now = this.now();
    let changed = false;
    while (this.queue.length && this.queue[0].at <= now) {
      const e = this.queue.shift()!;
      if (this.contact[e.key] !== e.on) { this.contact[e.key] = e.on; changed = true; }
    }
    this.due = this.queue.length ? this.queue[0].at : Infinity;
    if (changed) this.solve();
  }

  nextEventCycles(): number { return Math.max(0, this.due - this.now()); }

  outputEdge(pin: string, _level: boolean, _cycle: number): void {
    if (pin === KEYPAD.green || pin === KEYPAD.red || pin === KEYPAD.door) return;
    this.solve();
  }

  /** Moduswechsel/ODR an einem Port (auch ohne Pegeländerung): Netze neu rechnen. */
  ioChanged(): void { this.solve(); }

  /** Netze aus gedrückten Tasten bilden und die nicht getriebenen Pins setzen. */
  private solve(): void {
    if (!this.io) return;
    const pins = [...KEYPAD.rows, ...KEYPAD.cols];
    const parent = pins.map((_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      if (this.contact[r * 4 + c]) parent[find(r)] = find(4 + c);
    }
    const drive = this.mcu(pins);
    const netLevel = new Map<number, boolean>();
    pins.forEach((_, i) => {
      const d = drive[i];
      if (d === null) return;
      const root = find(i);
      const cur = netLevel.get(root);
      netLevel.set(root, cur === undefined ? d : cur && d);   // LOW gewinnt
    });
    pins.forEach((p, i) => {
      const v = drive[i] !== null ? true : (netLevel.get(find(i)) ?? true);
      if (this.ext.get(p) === v) return;
      this.ext.set(p, v);
      this.io!.drive(p, v);
    });
  }

  view(): KeypadView {
    const lv = (p: string) => (this.io ? this.pinLevel(p) : false);
    const d = this.io ? this.mcu([...KEYPAD.rows, ...KEYPAD.cols]) : new Array(8).fill(null);
    const drv = (x: boolean | null): 'low' | 'high' | null => (x === null ? null : x ? 'high' : 'low');
    return {
      id: 'keypad',
      t: this.now() / this.clockHz,
      contact: [...this.contact],
      held: [...this.held],
      rowLevel: KEYPAD.rows.map(lv),
      colLevel: KEYPAD.cols.map(lv),
      rowDrive: d.slice(0, 4).map(drv),
      colDrive: d.slice(4, 8).map(drv),
      green: lv(KEYPAD.green),
      red: lv(KEYPAD.red),
      door: lv(KEYPAD.door),
      bounce: this.bounce,
    };
  }
}
