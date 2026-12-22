/**
 * Verbindet die Timer-Ausgänge OCx mit den GPIO-Pins im AF-Modus (seit 0.9.0).
 *
 * Die Zuordnung (Pin + AF-Nummer → Timer + Kanal) wird aus der Alternativfunktions-Tabelle in
 * stm32c031-pins.ts abgeleitet (DS13867 Rev 4, Tabellen 13–20): jeder Eintrag „TIMn_CHk“, seit 0.22.0 auch
 * die Gegentaktausgänge „TIMn_CHkN“ (`n` = true).
 * So gibt es nur eine Quelle für die Pinbelegung.
 *
 * NICHT modelliert: BKIN/ETR (Eingänge), Pins, die nicht am LQFP48 liegen.
 */
import type { Stm32C031GpioModel, GpioPortName } from './stm32c031-gpio.ts';
import type { Stm32C031TimerModel } from './stm32c031-tim.ts';
import { LQFP48_PINS } from './stm32c031-pins.ts';

export interface TimerPinRoute {
  /** z. B. "PB4" */
  pin: string;
  port: GpioPortName;
  bit: number;
  af: number;
  /** z. B. "TIM3" */
  timer: string;
  /** Kanal 1..4 */
  channel: number;
  /** Gegentaktausgang TIMn_CHkN (seit 0.22.0) */
  n: boolean;
}

/** Alle Pin/AF-Kombinationen, an denen ein Timer-Kanal OCx herauskommt. */
export const TIMER_PIN_ROUTES: readonly TimerPinRoute[] = (() => {
  const out: TimerPinRoute[] = [];
  for (const p of LQFP48_PINS) {
    p.af.forEach((name, af) => {
      const m = name ? /^(TIM(?:1|3|14|16|17))_CH([1-4])(N?)$/.exec(name) : null;
      if (m) out.push({ pin: p.name, port: p.port as GpioPortName, bit: p.bit, af, timer: m[1], channel: Number(m[2]), n: m[3] === 'N' });
    });
  }
  return out;
})();

/** Setzt `gpio.afOutput` so, dass Pins im AF-Modus den passenden Timer-Ausgang zeigen. */
export function connectTimerOutputs(gpio: Stm32C031GpioModel, timers: readonly Stm32C031TimerModel[]): void {
  const byName = new Map(timers.map((t) => [t.config.name, t]));
  const map = new Map<string, { t: Stm32C031TimerModel; ch: number; n: boolean }>();
  for (const r of TIMER_PIN_ROUTES) {
    const t = byName.get(r.timer);
    if (t && r.channel <= t.config.channels) map.set(`${r.port}${r.bit}:${r.af}`, { t, ch: r.channel - 1, n: r.n });
  }
  gpio.afOutput = (port, pin, af) => {
    const e = map.get(`${port}${pin}:${af}`);
    return e ? (e.n ? e.t.outputLevelN(e.ch) : e.t.outputLevel(e.ch)) : null;
  };
}

/**
 * Eingänge TIx der Timer (seit 0.13.0, Input Capture): Liefert eine Funktion für `onPinChange` der GPIO.
 * Steht der Pin im AF-Modus mit einer AF „TIMn_CHk“, geht die Flanke an `inputEdge(k − 1)` dieses Timers
 * (TISEL = 0: TIx = Kanal-Pin). Pins im Ausgangsbetrieb (PWM) melden ihre eigenen Flanken ebenfalls; der Timer
 * wertet sie nur aus, wenn der Kanal als Eingang eingestellt ist.
 */
export function connectTimerInputs(gpio: Stm32C031GpioModel, timers: readonly Stm32C031TimerModel[]): (port: GpioPortName, pin: number, level: boolean) => void {
  const byName = new Map(timers.map((t) => [t.config.name, t]));
  const map = new Map<string, { t: Stm32C031TimerModel; ch: number }>();
  for (const r of TIMER_PIN_ROUTES) {
    const t = byName.get(r.timer);
    if (t && !r.n && r.channel <= t.config.channels) map.set(`${r.port}${r.bit}:${r.af}`, { t, ch: r.channel - 1 });
  }
  const pinsWithTimer = new Set(TIMER_PIN_ROUTES.filter((r) => !r.n).map((r) => `${r.port}${r.bit}`));
  return (port, pin, level) => {
    if (!timers.some((t) => t.hasInputs())) return;   // billig: kein Timer erfasst → nichts nachsehen
    if (!pinsWithTimer.has(`${port}${pin}`)) return;
    const st = gpio.ports().find((p) => p.port === port)?.pins[pin];
    if (!st || st.mode !== 'af') return;
    const e = map.get(`${port}${pin}:${st.af}`);
    if (e) e.t.inputEdge(e.ch, level);
  };
}
