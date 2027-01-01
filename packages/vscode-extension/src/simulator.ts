/**
 * VS-Code-unabhängiger Simulator: verbindet Emulator-Kern, Peripherie und ELF-Lader
 * und stellt eine zeitgesteuerte Ausführung bereit. Dadurch ist er ohne VS Code testbar.
 */
import { LOC, M, TK, TM, getLang, type Msg } from './i18n.ts';
import {
  CortexM0Plus,
  createStm32c031Bus,
  loadStm32c031Elf,
  attachStm32c031Gpio,
  attachStm32c031ScbVtor,
  attachStm32c031Flash,
  attachStm32c031Iwdg,
  attachStm32c031Pwr,
  attachStm32c031Rtc,
  attachStm32c031Wwdg,
  STM32C031_RTC,
  STM32C031_WWDG,
  type LowPowerMode,
  type Stm32C031PwrModel,
  STM32C031,
  STM32C031_FLASH,
  attachCortexM0PlusSystem,
  attachStm32c031Crc,
  attachStm32c031Syscfg,
  attachStm32c031Usart,
  attachStm32c031Exti,
  EXTI_IRQ,
  attachStm32c031Timer,
  attachStm32c031Adc,
  ADC_CHANNEL_PINS,
  type Stm32C031AdcModel,
  type AdcConversion,
  connectTimerOutputs,
  connectTimerInputs,
  attachUsartPins,
  attachStm32c031Spi,
  STM32C031_SPI1,
  type Stm32C031SpiModel,
  attachStm32c031I2c,
  STM32C031_I2C1,
  type Stm32C031I2cModel,
  STM32C031_TIMERS,
  EXC_IRQ_BASE,
  EXC_HARDFAULT,
  type Stm32C031TimerModel,
  type TimerView,
  STM32C031_USART1,
  STM32C031_USART2,
  type Stm32C031UsartModel,
  type Stm32C031ExtiModel,
  parseElfSymbols,
  findFunction,
  listFunction,
  disassembleThumb,
  PipelineModel,
  readMemoryWindow,
  buildStackView,
  buildVariables,
  type MemoryWindow,
  type VariableView,
  type StackView,
  type HazardMode,
  type PipelineView,
  type Stm32C031GpioModel,
  type PackagePinState,
  LQFP48_PINS,
  packagePin,
  packagePinStates,
  type ElfSymbols,
  type FunctionListing,
} from '@m0plus/core';
import { describeCrash, describeHang, describeStorm, describeWait, handlerWait, type CrashInfo } from './crash.ts';
import { CrossingScene } from './scenes/crossing.ts';
import { ConveyorScene } from './scenes/conveyor.ts';
import { ServoScene } from './scenes/servo.ts';
import { ServomotorScene } from './scenes/servomotor.ts';
import { StepperScene } from './scenes/stepper.ts';
import { KeypadScene } from './scenes/keypad.ts';
import type { NetPort, WebAnfrage, WebAntwort } from './scenes/esp-net.ts';
import { AufbauScene, type PinConfig } from './scenes/aufbau.ts';
import type { AufbauConfig } from './scenes/aufbau-model.ts';
import { RpmScene, type Tim3Info } from './scenes/rpm.ts';
import { CinemaScene } from './scenes/cinema.ts';
import { BottlesScene } from './scenes/bottles.ts';
import { AwningScene } from './scenes/awning.ts';
import { WeatherScene } from './scenes/weather.ts';
import { RfidScene } from './scenes/rfid.ts';
import { ShiftRegScene } from './scenes/shiftreg.ts';
import { PcfScene } from './scenes/pcf8574.ts';
import { TankScene } from './scenes/tank.ts';
import { DuskScene } from './scenes/dusk.ts';
import { SCENE_IDS, type SimScene, type SceneId, type SceneCmd, type SceneView } from './scenes/scene.ts';

/** Szenen mit eigenem Umwelt-Modell (zyklengenau im Simulator gerechnet). */
export type { SceneId, SceneCmd };
export { SCENE_IDS };

/** Ausgangspegel aller Gehäusepins (alle false, wenn keine Pin-Zustände vorliegen). */
export function pinOutputs(pins: readonly PackagePinState[]): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const p of LQFP48_PINS) out[p.name] = false;
  for (const p of pins) out[p.name] = p.outHigh;
  return out;
}

/** Zeichen der seriellen Schnittstelle: [Folgenummer, USART-Nummer 1|2, Byte]. */
export type ConsoleItem = [seq: number, usart: 1 | 2, byte: number];

/**
 * Konsole (Serial): Zeichen, die die Firmware über USART1/USART2 sendet. `items` enthält nur noch nicht
 * quittierte Zeichen; der Empfänger leert seinen Text, wenn sich `epoch` ändert (Reset, ELF neu geladen).
 */
export interface ConsoleView {
  epoch: number;
  items: ConsoleItem[];
  last: number;
  /** so viele Zeichen hat das Programm über USART1 und USART2 gesendet (seit 0.35.1) */
  count: [number, number];
  /** Zeichen, die wegen des Ringpuffers verloren gingen, bevor sie jemand abgeholt hat */
  dropped: number;
}

/** Pegelwechsel: [Folgenummer, Zyklenzähler, Pinname, Pegel 0/1]. */
export type TimingEventTuple = [seq: number, cycle: number, pin: string, level: 0 | 1];

/**
 * Daten für das Timing-Diagramm. `events` enthält nur noch nicht quittierte Ereignisse
 * (inkrementell); der Empfänger verwirft Doppelte über die Folgenummer und leert seinen Speicher,
 * wenn sich `epoch` ändert (Reset, ELF neu geladen).
 */
export interface TimingView {
  epoch: number;
  clockHz: number;
  events: TimingEventTuple[];
  /** Folgenummer des letzten Ereignisses in `events` (sonst die zuletzt quittierte). */
  last: number;
  /** Vom Protokoll des Kerns verworfene Ereignisse. */
  dropped: number;
  /** Pins mit verworfenen Ereignissen: Folgenummer des letzten verworfenen (seit 0.33.0). Davor ist der Verlauf unbekannt. */
  lost: Record<string, number>;
  /** Im Code verwendete Pins (Modus weicht vom Reset ab), z. B. ["PA2", "PA11"]. */
  used: string[];
  /** Seit 0.13.11: Einstellungen zum Dekodieren der Bussignale in der Ansicht (Takte je Bit; 0 = nicht eingerichtet). */
  bus?: { uartBit: number; spiBit: number; cpol: boolean; cpha: boolean; lsbFirst: boolean };
}

/** Timer für die Lehransicht: Modellzustand plus NVIC-Sicht und Name des Interrupt-Handlers. */
export interface TimerSnapshot extends TimerView {
  nvicEnabled: boolean;
  nvicPending: boolean;
  nvicActive: boolean;
  /** Funktion im Vektor des Update-IRQ (z. B. "TIM3_IRQHandler") */
  handler: string | null;
  /** Anzahl Eintritte in den Handler seit dem Reset */
  isrEntries: number;
}

/**
 * ADC für die Lupe (seit 0.10.0): letzte Wandlung und – falls die Firmware STM32duino-`analogRead` benutzt – die
 * Auflösung, die `analogRead` zurückgibt (aus den Variablen `_readResolution`/`_internalReadResolution` der ELF).
 */
export interface AdcSnapshot {
  enabled: boolean;
  conversions: number;
  adcClockHz: number;
  last: AdcConversion | null;
  /** Auflösung (Bit), die analogRead() liefert; null = unbekannt (keine STM32duino-Variablen) */
  readBits: number | null;
  /** Auflösung (Bit), mit der STM32duino den ADC betreibt; null = unbekannt */
  internalBits: number | null;
  /** Pins der gewählten Kanäle und der letzten Wandlung (für die Chip-Ansicht) */
  pins: string[];
}

export type SimState = 'empty' | 'ready' | 'running' | 'paused' | 'halted' | 'error';

export interface SimSnapshot {
  state: SimState;
  ledOn: boolean;
  /** Digitale Ausgänge des Controllers nach Port-Pin, z. B. { PA5: true }: true = Pin wird aktiv auf HIGH getrieben.
   *  Enthält alle 45 GPIO-Pins des LQFP48. */
  outputs: Record<string, boolean>;
  /** Zustand aller 45 GPIO-Pins des LQFP48 in Pinnummern-Reihenfolge; leer, solange keine Firmware geladen ist. */
  pins: PackagePinState[];
  cycles: number;
  simSeconds: number;
  pc: number;
  /** Verhältnis simulierte Zeit zu echter Zeit (1 = Echtzeit); null solange unbekannt. */
  realtimeFactor: number | null;
  speed: number;
  message: string;
  /** Programm abgestürzt (HardFault, seit 0.28.0) oder hängt (kind 'hang', seit 0.30.0): Ort, Art und häufige Ursache; null = läuft */
  crash: (CrashInfo & { seconds: number }) | null;
  /** Tiefschlaf (seit 0.31.0): Stop, Standby oder Shutdown; null = wach oder nur WFI im Sleep-Modus */
  lowPower: LowPowerMode | null;
  /** Debug-Modus eingeschaltet (Einzelschritt, Haltepunkte) */
  debug: boolean;
  /** Registerstand für die Debug-Ansicht */
  cpu: CpuView;
  /** Gesetzte Haltepunkte (Adressen) */
  breakpoints: number[];
  /** Pipeline-Lehrbuchmodell; null, solange die Pipeline-Ansicht nicht geöffnet ist */
  pipeline: PipelineSnapshot | null;
  /** Speicherfenster und Variablen; null, solange die Speicher-Ansicht nicht geöffnet ist */
  memory: MemoryView | null;
  /** Stack-Deutung; null, solange die Stack-Ansicht nicht geöffnet ist */
  stack: StackView | null;
  /** Pegelverlauf für das Timing-Diagramm; null, solange die Ansicht geschlossen ist */
  timing: TimingView | null;
  /** Textausgabe der Firmware (Serial); null, solange nichts gesendet wurde */
  console: ConsoleView | null;
  /** Kennung des Laufs: zählt bei Reset und neuem Programm hoch, −1 ohne Programm. */
  epoch: number;
  /** Timer (TIM1, TIM3, TIM14, TIM16, TIM17); null, solange die Timer-Ansicht geschlossen ist */
  timers: TimerSnapshot[] | null;
  /** Namen der Timer mit eingeschaltetem Takt (RCC), immer gesendet – für die Leiste „Timer · TIM3 aktiv“ (seit 0.18.0) */
  timersOn: string[];
  /** Szene mit Umwelt-Modell (Bahnübergang, Förderband); null, solange keine Szene aktiv ist */
  scene: SceneView | null;
  /** ADC (letzte Wandlung); null, solange die Firmware den ADC nicht benutzt hat */
  adc: AdcSnapshot | null;
}

export interface MemoryView {
  window: MemoryWindow;
  vars: VariableView[];
  sp: number;
  pc: number;
}

export interface CpuView {
  r: number[]; // r0..r12
  sp: number;
  lr: number;
  pc: number;
  n: boolean;
  z: boolean;
  c: boolean;
  v: boolean;
  primask: boolean;
  /** 0 = Thread-Modus, sonst Nummer der laufenden Ausnahme */
  ipsr: number;
  sleeping: boolean;
  /** Funktion, in der der PC gerade steht */
  func: { name: string; address: number; offset: number } | null;
}

export interface FunctionEntry { name: string; address: number; size: number }

export const EMPTY_CPU: CpuView = {
  r: new Array(13).fill(0), sp: 0, lr: 0, pc: 0, n: false, z: false, c: false, v: false,
  primask: false, ipsr: 0, sleeping: false, func: null,
};

/** eventCls: Hervorhebung je Meldung (Stau gelb, verworfen rot); aus dem deutschen Kerntext, die Anzeige kann übersetzt sein */
export type PipelineSnapshot = PipelineView & { eventCls: string[] };
/** Meldungen der Pipeline in der gewählten Sprache (der Kern liefert Deutsch) */
function pipeText(v: PipelineView): PipelineSnapshot {
  const ev = (e: string): string => TK(e.replace(/(wurde nach )([\d.]+)( Zyklen)/, (_m, a, n, z) => a + Number(n.replace(/\./g, '')).toLocaleString(LOC) + z));
  return {
    ...v, stopped: v.stopped === null ? null : TK(v.stopped), events: v.events.map(ev),
    eventCls: v.events.map((e) => (/verworfen|Ausnahme|angehalten|BKPT|Lockup/.test(e) ? 'bad' : /^Stall|Hazard/.test(e) ? 'warn' : '')),
    stages: getLang() === 'de' ? v.stages : v.stages.map((st) => (st.slot ? { ...st, slot: {
      ...st.slot, detail: st.slot.detail.split(' · ').map((x) => TK(x)).join(' · '),
      dp: st.slot.dp.result ? { ...st.slot.dp, result: { ...st.slot.dp.result, label: TK(st.slot.dp.result.label) } } : st.slot.dp,
    } } : st)),
  };
}
/** Deutung der Stack-Wörter und Aufrufkette in der gewählten Sprache */
const stackText = (v: StackView): StackView => (getLang() === 'de' ? v
  : { ...v, words: v.words.map((w) => ({ ...w, label: TK(w.label) })), calls: v.calls.map((c) => ({ ...c, text: TK(c.text) })) });

export class Simulator {
  private cpu!: CortexM0Plus;
  private gpio!: Stm32C031GpioModel;
  private elf: Uint8Array | null = null;
  private state: SimState = 'empty';
  private message: Msg = M('Keine Firmware geladen.');
  private speed = 1;
  private targetCycles = 0;
  private lastWall = 0;
  private factor: number | null = null;
  private factorWallStart = 0;
  private factorCycleStart = 0;
  private symbols: ElfSymbols = { functions: [], dataRanges: [] };
  /** Zähler von HAL_GetTick(), also von millis() und delay(); −1 = nicht im Programm */
  private tickAddress = -1;
  private crash: CrashInfo | null = null;
  /** Zuletzt als harmlos erkannte Endlosschleife (Adresse, Ausnahme), damit sie nicht jedes Mal neu gedeutet wird */
  private loopSeen = '';
  /** Inhalt des Flash für den nächsten Reset (seit 0.30.0) */
  private flashBytes: (() => Uint8Array) | null = null;
  private resetFlags = 0;
  private debug = false;
  private readonly userBreakpoints = new Set<number>();
  private pipe: PipelineModel | null = null;
  private pipeMode: HazardMode = 'forward';
  private pipeWanted = false;
  private memBase: number | null = null;
  private stackWanted = false;
  private minSp: number | null = null;
  private epoch = 0;
  private timingWanted = false;
  private timingSent = 0;
  private consoleLog: ConsoleItem[] = [];
  private consoleSeq = 0;
  private consoleSent = 0;
  private consoleDropped = 0;
  private consoleCount: [number, number] = [0, 0];
  private usarts: Stm32C031UsartModel[] = [];
  private timers: Stm32C031TimerModel[] = [];
  private adc: Stm32C031AdcModel | null = null;
  private timersWanted = false;
  private irqEnabled: () => number = () => 0;
  /** Eintritte in Interrupt-Handler je IRQ-Nummer (für die Timer-Ansicht) */
  private isrCount = new Map<number, number>();
  /** Von der Oberfläche gesetzte Eingangspegel (z. B. "PA7" → true); bleiben über Reset erhalten. */
  private inputs = new Map<string, boolean>();
  /** Pins, deren Pegelwechsel mit Kontaktprellen abgespielt werden (z. B. Taster), und die Prelldauer in ms (0 = aus). */
  private bouncePins = new Set<string>();
  private bounceMs = 0;
  /** Geplante Pegel (Prellfolge), aufsteigend nach Zyklus. `level` null = Pin losgelassen. */
  private bounceQueue: Array<{ at: number; name: string; level: boolean | null }> = [];
  /** Aktive Szene (Bahnübergang) oder null; ihre Eingangspins kann die Oberfläche nicht überschreiben. */
  private scene: SimScene | null = null;
  /** Inhalt der EEPROMs im Versuchsaufbau, bleibt bis zum Schließen von Machinula (seit 0.23.0) */
  private eeproms = new Map<string, Uint8Array>();
  private eepromOf(key: string, size: number): Uint8Array {
    let m = this.eeproms.get(key);
    if (!m) this.eeproms.set(key, m = new Uint8Array(size).fill(0xff));
    return m;
  }
  private echtOf(key: string): Set<string> { let s = this.echt.get(key); if (!s) this.echt.set(key, s = new Set()); return s; }
  /** Bis zu dieser Folgenummer hat die Szene das GPIO-Protokoll gelesen. */
  private sceneSeen = 0;
  /** SPI1 (seit 0.13.0) – für Busmonitor-Szenen */
  spi: Stm32C031SpiModel | null = null;
  /** I2C1 (seit 0.13.0) – Szenen hängen ihre Bausteine an */
  i2c: Stm32C031I2cModel | null = null;

  private lowPower: LowPowerMode | null = null;
  private adcShift = 0;

  readonly clockHz: number;

  /** Zugang zum echten Netz für WLAN-Module (seit 0.35.0; nur VS Code) und Module, die ihn benutzen (bis zum Schließen von Machinula) */
  private readonly netz: NetPort | null;
  private echt = new Map<string, Set<string>>();

  constructor(clockHz = 48_000_000, netz: NetPort | null = null) {
    this.clockHz = clockHz;
    this.netz = netz;
  }

  /** Lädt eine ELF-Datei und setzt die Simulation auf den Reset-Zustand. */
  load(elfBytes: Uint8Array): void {
    this.elf = elfBytes;
    this.symbols = parseElfSymbols(elfBytes);
    this.tickAddress = this.symbols.objects?.find((o) => o.name === 'uwTick')?.address ?? -1;
    this.userBreakpoints.clear();
    this.flashBytes = null;
    this.resetFlags = Simulator.POWER_ON;
    this.resetHardware();
  }

  /** Setzt CPU und Peripherie zurück (Firmware bleibt geladen). */
  reset(): void {
    if (!this.elf) return;
    this.resetFlags = (this.gpioFlags() | Simulator.PIN_RESET) >>> 0;
    this.resetHardware();
  }

  /** Reset-Ursachen in RCC_CSR2 (RM0490 6.4.23) */
  private static readonly PIN_RESET = 1 << 26;
  private static readonly POWER_ON = (1 << 27) | (1 << 26);
  private static readonly SOFTWARE_RESET = 1 << 28;
  private static readonly WATCHDOG_RESET = 1 << 29;
  private static readonly WINDOW_RESET = 1 << 30;
  private gpioFlags(): number {
    return this.gpio?.resetFlags ?? 0;
  }

  private resetHardware(): void {
    const bus = createStm32c031Bus();
    const cpu = new CortexM0Plus(bus);
    let exti: Stm32C031ExtiModel | null = null;
    let pwr: Stm32C031PwrModel | null = null;
    // Takt der Peripherie (seit 0.31.0): In Stop und Standby bleibt er stehen, die Zeit (`cpu.cycles`), RTC und IWDG laufen weiter.
    // Timer, USART, SPI, I2C, ADC und WWDG rechnen mit `core()`; alles, was sie nach außen melden, bekommt `shift` dazu.
    let shift = 0, stoppedAt = -1;
    const core = (): number => (stoppedAt >= 0 ? stoppedAt : cpu.cycles) - shift;
    const awake = (f: () => number) => (): number => (stoppedAt >= 0 ? Infinity : f());
    this.lowPower = null;
    let timerIn: ((port: 'A', pin: number, level: boolean) => void) | null = null;
    let usartPinIn: ((port: 'A', pin: number, level: boolean) => void) | null = null;
    const gpio = attachStm32c031Gpio(bus, { now: () => cpu.cycles, onPinChange: (port, pin, level) => { exti?.pinChanged(port, pin, level); pwr?.pinChanged(port, pin, level); if (stoppedAt >= 0) return; timerIn?.(port as 'A', pin, level); usartPinIn?.(port as 'A', pin, level); } });
    // Abfrageschleifen auf GPIO (digitalRead) dürfen übersprungen werden: Szene und Timer melden jede Pegeländerung vorher als
    // Ereignis, Eingaben der Oberfläche kommen nur zwischen zwei run()-Aufrufen, Prellen begrenzt das Überspringen selbst
    // (fastForwardCeiling). Regel: UEBERGABE-m0plus-v0.8.1-Nachtrag.md. Seit 0.27.0 auch ohne Szene (Ampel, Besucherzähler …).
    gpio.quietReads = true;
    const gpioCore = Object.create(gpio) as typeof gpio;
    gpioCore.peripheralOutputChanged = (c) => gpio.peripheralOutputChanged(c + shift);
    let usartDue = -Infinity;   // vorher ist kein Zeichen fertig gesendet oder angekommen (seit 0.28.0), auch Watchdog und Neustart (seit 0.30.0)
    const usartWake = (): void => { usartDue = -Infinity; };
    let resetCause = 0, resetFrom: LowPowerMode | null = null;
    const askReset = (cause: number, from: LowPowerMode | null = null): void => { resetCause = cause; resetFrom = from; bus.activity++; usartWake(); };
    const scb = attachStm32c031ScbVtor(bus, cpu, () => askReset(Simulator.SOFTWARE_RESET));
    const system = attachCortexM0PlusSystem(bus, cpu);
    const flash = attachStm32c031Flash(bus, { stall: (n) => cpu.stall(n), clockHz: this.clockHz, raise: (n) => system.raise(n) });
    const iwdg = attachStm32c031Iwdg(bus, { now: () => cpu.cycles, clockHz: this.clockHz, onReset: () => askReset(Simulator.WATCHDOG_RESET), wake: usartWake });
    // Tiefschlaf mit Uhr und Fenster-Watchdog (seit 0.31.0)
    const wwdg = attachStm32c031Wwdg(bus, { now: core, rcc: (off) => gpio.rccRegister(off), raise: (n) => system.raise(n), onReset: () => askReset(Simulator.WINDOW_RESET), wake: usartWake });
    const rtc = attachStm32c031Rtc(bus, { now: () => cpu.cycles, clockHz: this.clockHz, rcc: (off) => gpio.rccRegister(off), wake: usartWake,
      raise: (n) => { if (stoppedAt < 0 || (exti!.state().imr >>> STM32C031_RTC.EXTI_LINE) & 1) system.raise(n); } });
    gpio.onRtcReset = () => rtc.reset(true);
    gpio.onRccWrite = (off) => { if (off === 0x5c || off === 0x60) rtc.clockChanged(); };
    const power = pwr = attachStm32c031Pwr(bus, { rcc: (off) => gpio.rccRegister(off), padLevel: (port, pin) => gpio.padLevel(port, pin),
      onWakeup: () => { if (this.lowPower === 'standby') askReset(Simulator.PIN_RESET, 'standby'); else if (this.lowPower === 'shutdown') askReset(Simulator.POWER_ON, 'shutdown'); } });
    cpu.lockupRuns = true;                       // wie auf der Platine: Nach vollem Stack laufen Timer, PWM und Watchdog weiter
    cpu.onDeepWake = () => {
      shift += cpu.cycles - stoppedAt; stoppedAt = -1;
      this.lowPower = null;
      timersDue = usartDue = -Infinity; busActive = true;
      if (rtc.irqLine) system.raise(STM32C031_RTC.IRQ);
    };
    this.crash = null;
    this.loopSeen = '';
    // Nur der erste Fehler zählt: Ein weiterer im HardFault-Handler ist eine Folge davon
    cpu.onFault = (f) => { if (!this.crash || !cpu.active.includes(EXC_HARDFAULT)) this.crash = describeCrash(f, cpu, bus, this.symbols, this.minSp); };
    this.consoleLog = [];
    this.consoleSeq = 0;
    this.consoleSent = 0;
    this.consoleDropped = 0;
    this.consoleCount = [0, 0];
    let usart1Pins: ReturnType<typeof attachUsartPins> | null = null;
    const tx = (n: 1 | 2) => (byte: number, cycle: number): void => {
      if (n === 1) usart1Pins?.txByte(byte, cycle);   // seit 0.13.0: Pinsignal an PB6 (USART1_TX)
      this.consoleSeq++;
      this.consoleCount[n - 1]++;
      this.consoleLog.push([this.consoleSeq, n, byte]);
      // schon angezeigte Zeichen sind nicht verloren (bis 0.35.0 stand nach 16384 Zeichen „Zeichen verloren“ in der Konsole)
      if (this.consoleLog.length > 16384 && this.consoleLog.shift()![0] > this.consoleSent) this.consoleDropped++;
    };
    this.usarts = [
      attachStm32c031Usart(bus, gpio, STM32C031_USART1, { now: core, raise: (n) => system.raise(n), onTx: tx(1), wake: usartWake }),
      attachStm32c031Usart(bus, gpio, STM32C031_USART2, { now: core, raise: (n) => system.raise(n), onTx: tx(2), wake: usartWake }),
    ];
    exti = attachStm32c031Exti(bus, { raise: (n) => system.raise(n), pinLevel: (port, pin) => gpio.pinLevel(port, pin), event: () => cpu.event() });
    const crc = attachStm32c031Crc(bus);
    const syscfg = attachStm32c031Syscfg(bus, gpio);
    const irqBusy = (n: number): boolean =>
      ((system.irqEnabled >>> n) & 1) === 0 || cpu.pending.has(EXC_IRQ_BASE + n) || cpu.active.includes(EXC_IRQ_BASE + n);
    let timersDue = -Infinity;   // vorher hat kein Timer etwas zu tun (seit 0.27.0; fünf Aufrufe je Befehl kosteten ein Viertel der Rechenzeit)
    this.timers = STM32C031_TIMERS.map((cfg) => attachStm32c031Timer(bus, cfg, {
      now: core, raise: (n) => system.raise(n), rcc: (off) => gpio.rccRegister(off), irqBusy, clockHz: this.clockHz,
      onOutput: (c) => gpio.peripheralOutputChanged(c + shift),   // PWM-Flanken: zyklengenau ins GPIO-Protokoll (Timing-Diagramm, Szenen)
      wake: () => { timersDue = -Infinity; },
    }));
    connectTimerOutputs(gpio, this.timers);
    timerIn = connectTimerInputs(gpio, this.timers);   // seit 0.13.0: Input Capture
    // seit 0.13.0: USART1 an den Pins (TX-Signal, RX-Abtastung); USART2 (Konsole) bleibt ohne Pinsignal
    // Ein gemeinsamer Ticker für USART-Pins, SPI und I2C, der im Leerlauf nur ein Flag prüft (sonst kosten drei
    // zusätzliche Aufrufe je Befehl ≈ 10–30 % Tempo). Die Modelle wecken ihn bei Registerzugriffen bzw. RX-Startbit.
    let busActive = false;
    const wake = (): void => { busActive = true; };
    usart1Pins = attachUsartPins(gpioCore, this.usarts[0], { now: core, wake });
    const u1 = usart1Pins;
    usartPinIn = (port, pin, level) => u1.pinChanged(port, pin, level);
    // (nach connectTimerOutputs: attachUsartPins verkettet gpio.afOutput mit den Timer-Ausgängen)
    // seit 0.13.0: SPI1 als Master (Pinsignale SCK/MOSI, MISO-Abtastung); verkettet gpio.afOutput ebenfalls
    const spi = attachStm32c031Spi(bus, gpioCore, { now: core, raise: (n) => system.raise(n), rcc: (off) => gpio.rccRegister(off), wake,
      // seit 0.24.0: Flanken bis zur Abtastung zuerst an die Szene, damit MISO stimmt
      settle: () => { const sc = this.scene; if (sc && gpio.lastEventSeq !== this.sceneSeen) this.feedScene(gpio, sc); } });
    this.spi = spi;
    // seit 0.13.0: I2C1 als Master (SCL/SDA als Open-Drain-Signal, Bausteine der Szene am Bus)
    const i2c = attachStm32c031I2c(bus, gpioCore, { now: core, raise: (n) => system.raise(n), rcc: (off) => gpio.rccRegister(off), wake });
    this.i2c = i2c;
    // Pegelleitungen (seit 0.27.0): Bleibt nach einem Handler ein Flag offen, läuft er erneut (z. B. I2C: RXNE und TC zugleich).
    // Timer und ADC lösen das selbst (irqBusy).
    const [us1, us2] = this.usarts, ex = exti;
    for (const irq of Object.values(EXTI_IRQ)) system.level(irq, () => ex.irqLine(irq));
    system.level(STM32C031_USART1.irq, () => us1.irqLine);
    system.level(STM32C031_USART2.irq, () => us2.irqLine);
    system.level(STM32C031_SPI1.irq, () => spi.irqLine);
    system.level(STM32C031_I2C1.irq, () => i2c.irqLine);
    system.level(STM32C031_RTC.IRQ, () => rtc.irqLine);
    system.level(STM32C031_WWDG.IRQ, () => wwdg.irqLine);
    // ADC (seit 0.10.0): Spannung an den Pins liefert die Szene (stetig in der Zeit, zum Ende der Abtastzeit gefragt)
    const adc = attachStm32c031Adc(bus, gpio, {
      now: core, raise: (n) => system.raise(n), rcc: (off) => gpio.rccRegister(off), irqBusy, clockHz: this.clockHz,
      voltage: (pin, cycle) => {
        this.adcShift = shift;
        const sc = this.scene;
        if (!sc || !sc.analogVoltage) return null;
        if (gpio.lastEventSeq !== this.sceneSeen) this.feedScene(gpio, sc);   // Flanken bis jetzt zuerst an die Szene
        return sc.analogVoltage(pin, cycle + shift);
      },
    });
    this.adc = adc;
    // Ein Aufruf je Befehl für die ganze Peripherie (seit 0.31.0, vorher sechs): Jeder Teil prüft zuerst, ob er etwas zu tun hat.
    const tickBus = (): void => {
      const a = u1.tick(), b = spi.tick(), c = i2c.tick();
      busActive = a || b || c;
    };
    cpu.eventSources.push(awake(() => i2c.ticksToNextEvent()));
    cpu.eventSources.push(awake(() => spi.ticksToNextEvent()));
    cpu.eventSources.push(awake(() => u1.ticksToNextEvent()));
    const tickDue = (): void => {
      if (stoppedAt < 0) { us1.tick(); us2.tick(); wwdg.tick(); }
      iwdg.tick(); rtc.tick();
      if (resetCause) { const c = resetCause; resetCause = 0; restart(c, resetFrom); }
      usartDue = Math.min(iwdg.due, rtc.due);
      if (stoppedAt < 0) usartDue = Math.min(usartDue, Math.min(us1.due, us2.due, wwdg.due) + shift);
    };
    cpu.eventSources.push(() => {
      if (usartDue === Infinity) return Infinity;
      if (resetCause) return 1;
      const n = Math.min(iwdg.ticksToNextEvent(), rtc.ticksToNextEvent());
      return stoppedAt >= 0 ? n : Math.min(n, us1.ticksToNextEvent(), us2.ticksToNextEvent(), wwdg.ticksToNextEvent());
    });
    const coreModules = [us1, us2, u1, spi, i2c, adc, crc, syscfg, flash, ex, system, scb, wwdg];
    // Beginn von Stop, Standby oder Shutdown (WFI bzw. WFE mit SLEEPDEEP, RM0490 Tabelle 28)
    cpu.onDeepSleep = () => {
      const mode = power.mode, e = ex.state();
      if (((e.rpr | e.fpr) & e.imr) !== 0 || (mode !== 'stop' && power.wakeupPending)) { cpu.sleeping = false; return; }   // Weckgrund liegt schon an
      stoppedAt = cpu.cycles; cpu.deepSleep = true;
      this.lowPower = mode;
      bus.activity++; usartWake();
      if (mode === 'stop') return;
      // Der Kern ist stromlos: Register, RAM und Uhr verlieren ihren Inhalt, die Pins sind hochohmig
      if (mode === 'standby') power.setStandbyFlag(); else iwdg.reset();
      for (const t of this.timers) t.reset();
      for (const m of coreModules) m.reset();
      gpio.standby((port) => power.pulls(port));
      rtc.reset(true);
      cpu.pending.clear();
      bus.load(STM32C031.RAM_BASE, Uint8Array.from({ length: STM32C031.RAM_SIZE }, (_, i) => (i * 197 + 91) & 0xff));
    };
    // Systemreset mitten im Lauf (seit 0.30.0): Register zurück auf Anfang, RAM und Flash bleiben, die Zeit läuft weiter.
    const restart = (cause: number, from: LowPowerMode | null): void => {
      const now = cpu.cycles;
      if (stoppedAt >= 0) { shift += now - stoppedAt; stoppedAt = -1; }
      this.lowPower = null;
      gpio.reset(); gpio.resetFlags |= cause | Simulator.PIN_RESET;
      for (const t of this.timers) t.reset();
      for (const m of coreModules) m.reset();
      if (from !== 'standby') iwdg.reset();     // läuft über Standby hinweg weiter (RM0490 6.1.1)
      power.reset(from === 'standby' || from === 'shutdown' ? from : undefined);
      rtc.clockChanged(); rtc.reset();
      cpu.reset();
      cpu.cycles = now;
      this.crash = null; this.loopSeen = ''; this.minSp = null;
      timersDue = -Infinity; busActive = true;
      bus.activity++;
      this.pipe?.invalidate('Neustart: Die Pipeline füllt sich ab dem Reset-Handler neu.');
      const at = (now / this.clockHz).toFixed(2).replace('.', getLang() === 'de' ? ',' : '.');
      if (this.state === 'running') this.message = from === 'standby' ? M('Läuft. Aus Standby aufgewacht bei {0} s.', at) : from ? M('Läuft. Aus Shutdown aufgewacht bei {0} s.', at) : cause === Simulator.WATCHDOG_RESET || cause === Simulator.WINDOW_RESET ? M('Läuft. Neustart durch den Watchdog bei {0} s.', at) : M('Läuft. Neustart durch das Programm bei {0} s.', at);
    };
    cpu.eventSources.push(awake(() => adc.ticksToNextEvent()));
    const timers = this.timers;
    const tickTimers = (): void => {
      timersDue = Infinity;
      for (const t of timers) t.tick();
      for (const t of timers) timersDue = Math.min(timersDue, t.due);
      timersDue += shift;
    };
    for (const t of timers) cpu.eventSources.push(awake(() => t.ticksToNextIrqEvent()));
    // Szene: liest Ausgangsflanken zyklengenau aus dem GPIO-Protokoll und meldet ihr nächstes Ereignis,
    // damit das Überspringen von Warteschleifen keine Kontaktflanke und keinen Zugstart überspringt.
    // Seit 0.13.0: Szenen mit `watchConfig` (Matrixtastatur, Versuchsaufbau) erfahren auch Moduswechsel ohne Pegeländerung,
    // seit 0.27.0 auch einen internen Pull-up oder Pull-down und Pins an Port D und F.
    let lastCfg = -1;
    const tickScene = (sc: SimScene): void => {
      if (gpio.lastEventSeq !== this.sceneSeen) this.feedScene(gpio, sc);
      if (sc.watchConfig && gpio.configSeq !== lastCfg) {
        lastCfg = gpio.configSeq;
        sc.ioChanged?.();
        if (gpio.lastEventSeq !== this.sceneSeen) this.feedScene(gpio, sc);
      }
      if (cpu.cycles >= sc.due) sc.tick();
    };
    cpu.eventSources.push(() => (this.scene ? this.scene.nextEventCycles() : Infinity));
    this.irqEnabled = () => system.irqEnabled;
    this.isrCount = new Map();
    let lastDepth = 0;
    // Interrupt ohne Pause (seit 0.30.0): Zwischen dem Ende eines Handlers und dem nächsten Anlauf kommt das Hauptprogramm 10 ms lang nie dran
    let gap = 1, busySince = 0, repeats = 0;
    const { active } = cpu;
    cpu.tickers.push(() => {
      if (stoppedAt < 0) {
        if (busActive) tickBus();
        if (cpu.cycles >= usartDue) tickDue();
      } else if (cpu.cycles >= usartDue) tickDue();
      if (stoppedAt < 0) {
        adc.tick();
        if (cpu.cycles >= timersDue) tickTimers();
      }
      const sc = this.scene;
      if (sc) tickScene(sc);
      const d = active.length;
      if (d === 0 && lastDepth === 0 && gap > 0) return;     // Hauptprogramm läuft
      if (d === 0) {
        if (lastDepth > 0) gap = 0;
        else if (gap++ === 0) { repeats = 0; if (this.crash?.cause === 'storm') this.crash = null; }
      } else if (lastDepth === 0) {
        if (gap > 0) { repeats = 0; busySince = cpu.cycles; }
        else if (++repeats > 100 && !this.crash && cpu.ipsr >= EXC_IRQ_BASE && cpu.cycles - busySince > this.clockHz / 100) this.crash = describeStorm(cpu.ipsr, cpu, this.symbols);
      }
      if (d > lastDepth) {
        const e = cpu.active[d - 1] - EXC_IRQ_BASE;
        if (e >= 0) this.isrCount.set(e, (this.isrCount.get(e) ?? 0) + 1);
      }
      lastDepth = d;
    });
    this.epoch++;
    this.timingSent = 0;
    try {
      const old = this.flashBytes?.();
      const { segments } = loadStm32c031Elf(bus, this.elf!);
      // Reset: Was das Programm selbst in den Flash geschrieben hat (EEPROM), bleibt in allen Seiten ohne Programmcode stehen (seit 0.30.0)
      if (old) for (let p = 0; p < STM32C031.FLASH_SIZE; p += STM32C031_FLASH.PAGE_SIZE) {
        const a = STM32C031.FLASH_BASE + p, end = a + STM32C031_FLASH.PAGE_SIZE;
        if (!segments.some((s) => s.fileSize > 0 && s.loadAddress < end && s.loadAddress + s.fileSize > a)) bus.load(a, old.subarray(p, p + STM32C031_FLASH.PAGE_SIZE));
      }
      this.flashBytes = () => (flash.erases ? Uint8Array.from({ length: STM32C031.FLASH_SIZE }, (_, i) => bus.peek8(STM32C031.FLASH_BASE + i)) : old ?? new Uint8Array(STM32C031.FLASH_SIZE).fill(0xff));
      gpio.resetFlags = this.resetFlags;
      cpu.reset();
    } catch (e) {
      this.state = 'error';
      this.message = M('ELF konnte nicht geladen werden: {0}', (e as Error).message);
      return;
    }
    cpu.fastForward = true; // Warteschleifen (z. B. delay()) überspringen, Zeitverhalten bleibt gleich
    this.cpu = cpu;
    this.gpio = gpio;
    this.applyInputs();
    if (this.scene) {
      this.scene.detach();
      this.attachScene(this.scene);
    }
    this.pipe = new PipelineModel(cpu, { symbolize: (a) => this.symbolAt(a) });
    this.pipe.setMode(this.pipeMode);
    this.syncBreakpoints();
    this.minSp = null;
    this.state = 'ready';
    this.message = M('Bereit.');
    this.targetCycles = 0;
    this.factor = null;
  }

  setSpeed(speed: number): void {
    this.speed = speed > 0 ? speed : 1;
    // Vorsprung der CPU vor dem Zeitziel verwerfen (seit 0.9.0): Befehle laufen in Blöcken, die CPU steht oft
    // einige tausend Takte vor dem Ziel. In der Zeitlupe (z. B. 24 Takte je Bild) stand die Anzeige sonst sekundenlang.
    if (this.cpu && this.state === 'running') {
      // Nach „max“ steht das Ziel auf unendlich: hier neu ansetzen, sonst rechnet Machinula auch mit 1× weiter so schnell es geht (seit 0.31.0)
      this.targetCycles = Number.isFinite(this.targetCycles) ? Math.max(this.targetCycles, this.cpu.cycles) : this.cpu.cycles;
    }
  }

  start(): void {
    if (this.state !== 'ready' && this.state !== 'paused') return;
    this.state = 'running';
    this.message = M('Läuft.');
    this.pipe?.invalidate('Die Simulation läuft in Echtzeit – die Pipeline füllt sich beim nächsten Pipeline-Takt neu.');
    this.lastWall = Date.now();
    this.factorWallStart = this.lastWall;
    this.factorCycleStart = this.cpu.cycles;
    this.targetCycles = this.cpu.cycles;
  }

  pause(): void {
    if (this.state === 'running') {
      this.state = 'paused';
      this.message = M('Pausiert.');
    }
  }

  /**
   * Führt die Simulation passend zur vergangenen Echtzeit aus.
   * @param maxWallMs maximale Rechenzeit dieses Aufrufs (hält VS Code reaktionsfähig)
   */
  tick(nowMs: number = Date.now(), maxWallMs = 12): boolean {
    if (this.state !== 'running') return false;
    const dt = Math.max(0, nowMs - this.lastWall);
    this.lastWall = nowMs;
    if (Number.isFinite(this.speed)) {
      this.targetCycles += (dt / 1000) * this.clockHz * this.speed;
    } else {
      this.targetCycles = Infinity;
    }
    this.cpu.fastForwardCeiling = this.targetCycles;
    const deadline = performance.now() + maxWallMs;
    try {
      while (this.cpu.cycles < this.targetCycles) {
        // höchstens so viele Befehle, wie bis zum Ziel noch Takte fehlen (jeder Befehl braucht ≥ 1 Takt):
        // wichtig für die Zeitlupe, sonst läuft die CPU tausende Takte über das Ziel hinaus.
        let chunk = Math.max(1, Math.min(1000, Math.ceil(this.targetCycles - this.cpu.cycles)));
        if (this.bounceQueue.length > 0) {
          this.runBounce();
          const next = this.bounceQueue.length > 0 ? this.bounceQueue[0].at : Infinity;
          this.cpu.fastForwardCeiling = Math.min(this.targetCycles, next);   // Warteschleifen nicht über den nächsten Prellwechsel hinweg überspringen
          chunk = Math.min(chunk, 8);                                         // kleine Schritte, damit der Wechsel zyklengenau liegt (Überschuss nur wenige Zyklen)
        } else {
          this.cpu.fastForwardCeiling = this.targetCycles;
        }
        const r = this.cpu.run(chunk);
        this.trackSp();
        this.watchHang();
        const pm = this.scene?.takePause?.();
        if (pm) {
          this.state = 'paused';
          this.message = pm;
          this.targetCycles = this.cpu.cycles;
          return false;
        }
        if (r === 'breakpoint') {
          this.state = 'paused';
          this.message = M('Haltepunkt bei {0}.', this.where(this.cpu.pc));
          return false;
        }
        if (r === 'bkpt' || r === 'lockup') {
          this.state = 'halted';
          this.message = r === 'bkpt' ? M('Angehalten (BKPT).') : M('CPU-Lockup (HardFault im Handler).');
          return false;
        }
        if (performance.now() >= deadline) break;
      }
    } catch (e) {
      this.state = 'error';
      this.message = M('{0} (PC=0x{1})', (e as Error).message, this.cpu.snapshot().pc.toString(16));
      return false;
    }
    const behind = this.cpu.cycles < this.targetCycles;
    // Rückstand von mehr als 0,5 s verwerfen, statt ewig aufzuholen.
    if (Number.isFinite(this.targetCycles) && this.targetCycles - this.cpu.cycles > this.clockHz * 0.5) {
      this.targetCycles = this.cpu.cycles;
    }
    const wallSpan = nowMs - this.factorWallStart;
    if (wallSpan >= 500) {
      this.factor = (this.cpu.cycles - this.factorCycleStart) / this.clockHz / (wallSpan / 1000);
      this.factorWallStart = nowMs;
      this.factorCycleStart = this.cpu.cycles;
    }
    /** true = hinkt hinterher (nicht schlafen legen, sofort weiterrechnen) */
    return behind;
  }

  // ------------------------------------------------------------ Debug

  /** Debug an: Haltepunkte wirken, Einzelschritt ist möglich. Aus: Simulation läuft ungestört durch. */
  setDebug(on: boolean): void {
    this.debug = on;
    this.syncBreakpoints();
    if (!on && this.state === 'paused' && this.message[0] === 'Haltepunkt bei {0}.') this.message = M('Pausiert.');
  }

  toggleBreakpoint(address: number): void {
    const a = address & ~1;
    if (!this.userBreakpoints.delete(a)) this.userBreakpoints.add(a);
    this.syncBreakpoints();
  }

  private syncBreakpoints(): void {
    if (!this.cpu) return;
    this.cpu.breakpoints.clear();
    if (this.debug) for (const a of this.userBreakpoints) this.cpu.breakpoints.add(a);
  }

  private symbolAt(addr: number): string | undefined {
    const f = findFunction(this.symbols.functions, addr);
    if (!f) return undefined;
    return addr === f.address ? f.name : `${f.name}+${addr - f.address}`;
  }

  // ------------------------------------------------------------ Externe Eingänge

  /**
   * Ersetzt die Menge der von außen getriebenen Eingänge, z. B. { PA7: true }. Nicht genannte Pins werden
   * wieder losgelassen. Ungültige Namen (kein herausgeführter Pin) werden ignoriert.
   */
  setInputs(levels: Record<string, boolean>): void {
    const next = new Map<string, boolean>();
    for (const [name, v] of Object.entries(levels ?? {})) {
      if (/^P[A-F]\d{1,2}$/.test(name) && packagePin(name)) next.set(name, !!v);
    }
    const old = this.inputs;
    this.inputs = next;
    if (!this.cpu) return;
    for (const name of new Set([...old.keys(), ...next.keys()])) {
      const was = old.has(name) ? old.get(name)! : null;
      const will = next.has(name) ? next.get(name)! : null;
      if (was === will) continue;
      if (this.owned(name)) continue;   // gehört der Szene
      this.scene?.uiInput?.(name, will, this.cpu.cycles);
      this.bounceQueue = this.bounceQueue.filter((e) => e.name !== name);
      if (this.bounceMs > 0 && this.bouncePins.has(name) && this.state === 'running') this.scheduleBounce(name, was, will);
      else this.drive(name, will);
    }
  }

  /**
   * Legt fest, welche Eingänge wie ein mechanischer Kontakt prellen: bei jedem Wechsel springt der Pegel
   * `ms` Millisekunden lang (simulierte Zeit) zwischen altem und neuem Zustand hin und her, bevor er stabil bleibt.
   * `ms` = 0 schaltet das Prellen aus. Die Folge ist fest vorgegeben (kein Zufall), damit sie wiederholbar ist.
   */
  setBounce(pins: string[], ms: number): void {
    this.bouncePins = new Set((pins ?? []).filter((n) => typeof n === 'string' && /^P[A-F]\d{1,2}$/.test(n)));
    const v = Number(ms);
    this.bounceMs = Number.isFinite(v) ? Math.max(0, Math.min(50, v)) : 0;
    if (this.bounceMs === 0) this.flushBounce();
  }

  /** Beendet laufende Prellfolgen sofort mit dem endgültigen Pegel. */
  private flushBounce(): void {
    const last = new Map<string, boolean | null>();
    for (const e of this.bounceQueue) last.set(e.name, e.level);
    this.bounceQueue = [];
    for (const [name, level] of last) this.drive(name, level);
  }

  /** Anteil der Prelldauer, bei dem der Pegel wechselt; ungerade Anzahl, damit am Ende der neue Zustand gilt. */
  private static readonly BOUNCE_PRESS = [0, 0.08, 0.19, 0.36, 0.52, 0.74, 1];
  private static readonly BOUNCE_RELEASE = [0, 0.15, 0.38, 0.71, 1];

  private scheduleBounce(name: string, was: boolean | null, will: boolean | null): void {
    const frac = will === false ? Simulator.BOUNCE_PRESS : Simulator.BOUNCE_RELEASE;
    const t0 = this.cpu.cycles;
    frac.forEach((f, i) => {
      this.bounceQueue.push({ at: t0 + Math.round(f * this.bounceMs * this.clockHz / 1000), name, level: i % 2 === 0 ? will : was });
    });
    this.bounceQueue.sort((a, b) => a.at - b.at);
  }

  /** Spielt fällige Prellwechsel ab (Zyklus <= aktueller Zyklus). */
  private runBounce(): void {
    while (this.bounceQueue.length > 0 && this.bounceQueue[0].at <= this.cpu.cycles) {
      const e = this.bounceQueue.shift()!;
      this.drive(e.name, e.level);
    }
  }

  private applyInputs(): void {
    if (!this.gpio) return;
    this.bounceQueue = [];
    for (const [name, v] of this.inputs) if (!this.owned(name)) this.drive(name, v);
  }

  private owned(name: string): boolean {
    return !!this.scene && this.scene.ownedPins.includes(name);
  }

  // ------------------------------------------------------------ Szenen (Bahnübergang, Förderband)

  /** Schlüssel und Inhalt des eingesetzten Versuchsaufbaus */
  private aufbauKey: string | null = null;
  /**
   * Schaltet eine Szene ein oder aus (`null`). Ist dieselbe Szene schon aktiv, wird nur die Einstellung
   * übernommen (Bahnübergang: Zugabstand). Eine neue Szene beginnt bei der aktuellen Simulationszeit
   * (Bahnübergang: erster Zug nach 5 s; `firstS` nur für Tests).
   */
  setScene(id: SceneId | null, opts: { intervalS?: number; firstS?: number; aufbau?: AufbauConfig; key?: string } = {}): void {
    const valid = id !== null && SCENE_IDS.includes(id) && (id !== 'aufbau' || !!opts.aufbau);
    if (this.scene && valid && this.scene.sceneId === id && id !== 'aufbau') {
      if (opts.intervalS !== undefined) this.scene.setOption?.(opts.intervalS);
      return;
    }
    // Start beendet das Bearbeiten, die Ansicht schickt den Aufbau dann noch einmal (bis 0.33.0 begann er dadurch kurz nach dem Start
    // neu: Kondensatoren wieder leer, zusätzliche Flanke an den Eingängen). Unverändert und im Lauf bleibt er stehen.
    const aufbauKey = id === 'aufbau' && valid ? JSON.stringify([opts.key, opts.aufbau]) : null;
    if (this.scene && aufbauKey !== null && aufbauKey === this.aufbauKey && this.state === 'running') return;
    this.aufbauKey = aufbauKey;
    if (this.scene) {
      const old = this.scene;
      old.detach();
      this.scene = null;
      if (this.gpio) for (const p of old.ownedPins) this.drive(p, this.inputs.has(p) ? this.inputs.get(p)! : null);
    }
    if (!valid) return;
    const sc: SimScene = id === 'aufbau'
      ? new AufbauScene({ clockHz: this.clockHz, config: opts.aufbau!, pins: (pins) => this.pinConfigs(pins), i2c: () => this.i2c, eeprom: (part, size) => this.eepromOf(`${opts.key ?? ''}|${part}|${size}`, size), netz: this.netz, echt: this.echtOf(opts.key ?? '') })
      : id === 'conveyor'
      ? new ConveyorScene({ clockHz: this.clockHz })
      : id === 'tank'
      ? new TankScene({ clockHz: this.clockHz })
      : id === 'dusk'
      ? new DuskScene({ clockHz: this.clockHz })
      : id === 'stepper'
      ? new StepperScene({ clockHz: this.clockHz })
      : id === 'pcf8574'
      ? new PcfScene({ clockHz: this.clockHz, i2c: () => this.i2c })
      : id === 'shiftreg'
      ? new ShiftRegScene({ clockHz: this.clockHz })
      : id === 'rfid'
      ? new RfidScene({ clockHz: this.clockHz, pinLevel: (pin) => this.gpio.pinLevel(pin[1] as 'A', Number(pin.slice(2))) })
      : id === 'cinema'
      ? new CinemaScene({ clockHz: this.clockHz, bits: () => { const b = this.ramWord('_writeResolution'); return b !== null && b >= 1 && b <= 32 ? b : null; } })
      : id === 'bottles'
      ? new BottlesScene({ clockHz: this.clockHz })
      : id === 'awning'
      ? new AwningScene({ clockHz: this.clockHz })
      : id === 'weather'
      ? new WeatherScene({ clockHz: this.clockHz })
      : id === 'rpm'
      ? new RpmScene({ clockHz: this.clockHz, tim3: () => this.tim3Info() })
      : id === 'keypad'
      ? new KeypadScene({ clockHz: this.clockHz, mcuLevels: (pins) => this.mcuLevels(pins), pinLevel: (pin) => this.gpio.pinLevel(pin[1] as 'A', Number(pin.slice(2))) })
      : id === 'servomotor'
      ? new ServomotorScene({ clockHz: this.clockHz })
      : id === 'servo'
      ? new ServoScene({ clockHz: this.clockHz })
      : new CrossingScene({ clockHz: this.clockHz, intervalS: opts.intervalS, firstS: opts.firstS, servo: id === 'crossing-servo' });
    this.scene = sc;
    this.bounceQueue = this.bounceQueue.filter((e) => !sc.ownedPins.includes(e.name));
    if (this.cpu) this.attachScene(sc);
  }

  /**
   * Einstellwert der Szene (seit 0.10.0): Schieber/Umschalter der Oberfläche, z. B. Wassertank „drain“ 0 … 100,
   * Dämmerung „light“ 0 … 100 und „auto“ 0/1. Wirkt ab dem aktuellen Zyklus (zwischen zwei run()-Aufrufen).
   */
  sceneParam(name: string, value: number): boolean {
    if (!this.scene || !this.scene.param) return false;
    return this.scene.param(String(name), Number(value), this.cpu ? this.cpu.cycles : 0);
  }

  /** Feld „Webseite“ (seit 0.36.0): Anfrage an den Webserver des Programms; liefert eine Funktion zum Abbrechen */
  web(teil: string, r: WebAnfrage, fertig: (a: WebAntwort) => void): () => void {
    if (this.scene instanceof AufbauScene && this.cpu) return this.scene.web(teil, r, fertig);
    fertig({ ok: false, status: 0, typ: '', text: '' });
    return () => {};
  }

  /** Bedienung der Szene: „Nächster Zug jetzt“, „Auswertung zurücksetzen“. */
  sceneCmd(cmd: SceneCmd): boolean {
    if (!this.scene || !this.cpu) return false;
    const ok = this.scene.command(cmd);
    // „Nächster Schritt“ (Schrittmotor): läuft bis zum Haltewunsch der Szene, auch aus der Pause heraus
    if (ok && cmd === 'nextStep' && (this.state === 'paused' || this.state === 'ready')) this.start();
    return ok;
  }

  private attachScene(sc: SimScene): void {
    const cpu = this.cpu, gpio = this.gpio;
    sc.attach({ now: () => cpu.cycles, drive: (pin, level) => this.drive(pin, level) });
    sc.reset();
    this.sceneSeen = gpio.lastEventSeq;
    // Ausgänge, die schon HIGH sind (Szene mitten im Lauf eingeschaltet)
    for (const name of sc.watchPins) {
      if (gpio.pinLevel(name[1] as 'A', Number(name.slice(2)))) sc.outputEdge(name, true, cpu.cycles);
    }
  }

  private feedScene(gpio: Stm32C031GpioModel, sc: SimScene): void {
    for (const e of gpio.eventsSince(this.sceneSeen)) {
      const name = `P${e.port}${e.pin}`;
      if (sc.watchPins.includes(name)) sc.outputEdge(name, e.level, e.cycle);
    }
    this.sceneSeen = gpio.lastEventSeq;
  }

  /** TIM3-Zustand für die Drehzahl-Szene (seit 0.13.0); null = kein Takt oder nie beschrieben. */
  private tim3Info(): Tim3Info | null {
    const t = this.timers?.find((x) => x.config.name === 'TIM3');
    if (!t) return null;
    const v = t.view();
    if (!v.clock || !v.touched) return null;
    return { cen: v.cen, cnt: v.cnt, arr: v.arrActive, psc: v.pscActive, ccr1: v.ccr[0], captures: v.captures[0], input: v.ccInput[0] };
  }

  /**
   * Pegel, die der Controller an den Pins aktiv treibt (seit 0.13.0, Matrixtastatur): Push-Pull-Ausgang → ODR,
   * Open-Drain-Ausgang → LOW bei ODR = 0, sonst null (Eingang, Analog, Alternativfunktion).
   */
  private mcuLevels(pins: readonly string[]): Array<boolean | null> {
    return pins.map((name) => {
      const st = this.gpio.pinState(name[1] as 'A', Number(name.slice(2)));
      if (st.mode !== 'output') return null;
      if (st.outputType === 'open-drain') return st.odr ? null : false;
      return st.odr;
    });
  }

  /** Modus, Pull und Pegel der Port-Pins für „Eigener Aufbau“ (seit 0.17.0) */
  private pinConfigs(pins: readonly string[]): PinConfig[] {
    return pins.map((name) => {
      const st = this.gpio.pinState(name[1] as 'A', Number(name.slice(2)));
      return { mode: st.mode, pull: st.pull, driven: st.driven, level: st.level, od: st.outputType === 'open-drain' };
    });
  }

  private drive(name: string, level: boolean | null): void {
    this.gpio.setExternalLevel(name[1] as 'A', Number(name.slice(2)), level);
  }

  // ------------------------------------------------------------ Timing-Diagramm

  /** Timing-Daten nur senden, solange die Ansicht offen ist; beim Öffnen wird der ganze Verlauf gesendet. */
  setTimingView(on: boolean): void {
    this.timingWanted = on;
    if (on) this.timingSent = 0;
  }

  /** Quittiert Ereignisse bis einschließlich `seq`. */
  markTimingSent(seq: number): void {
    if (seq > this.timingSent) this.timingSent = seq;
  }

  /** Quittiert Konsolenzeichen bis einschließlich `seq`. */
  markConsoleSent(seq: number): void {
    if (seq > this.consoleSent) this.consoleSent = seq;
  }

  /** Zeichen von außen an die Firmware senden (Konsole → RX), eins nach dem anderen mit der eingestellten Baudrate (seit 0.28.0). `usart` 1 oder 2. */
  consoleInput(usart: 1 | 2, bytes: number[]): void {
    if (this.cpu?.deepSleep) return;             // Der USART hat keinen Takt, die Zeichen gehen verloren
    this.usarts[usart - 1]?.feed(bytes);
  }

  private consoleView(): ConsoleView | null {
    if (this.consoleSeq === 0) return null;
    const items = this.consoleLog.filter((e) => e[0] > this.consoleSent);
    return { epoch: this.epoch, items, last: this.consoleSeq, count: [...this.consoleCount], dropped: this.consoleDropped };
  }

  private timingView(): TimingView {
    const evs = this.gpio.eventsSince(this.timingSent);
    const events: TimingEventTuple[] = [];
    for (const e of evs) {
      const name = `P${e.port}${e.pin}`;
      if (packagePin(name)) events.push([e.seq, e.cycle, name, e.level ? 1 : 0]);
    }
    return {
      epoch: this.epoch,
      clockHz: this.clockHz,
      events,
      last: evs.length ? evs[evs.length - 1].seq : this.timingSent,
      dropped: this.gpio.droppedEvents,
      lost: Object.fromEntries(this.gpio.lostEvents().map((l) => [`P${l.port}${l.pin}`, l.seq])),
      used: this.gpio.usedPins().map((p) => `P${p.port}${p.pin}`).filter((n) => !!packagePin(n)),
      bus: this.timingBus(),
    };
  }

  /** Bitzeit von USART1 und SPI1-Einstellungen für die Byte-Anzeige im Timing-Diagramm (nur lesen). */
  private timingBus(): NonNullable<TimingView['bus']> {
    const spi = this.spi;
    return {
      uartBit: this.usarts[0]?.bitCycles ?? 0,
      spiBit: spi ? spi.bitCycles() : 0,
      cpol: spi ? spi.cpol() : false, cpha: spi ? spi.cpha() : false, lsbFirst: spi ? spi.lsbFirst() : false,
    };
  }

  /** Aktueller Zustand ohne den Aufwand eines Snapshots. */
  getState(): SimState {
    return this.state;
  }

  // ------------------------------------------------------------ Timer

  /** Timer-Daten nur senden, solange die Timer-Ansicht offen ist. */
  setTimerView(on: boolean): void {
    this.timersWanted = on;
  }

  private timerViews(): TimerSnapshot[] {
    const en = this.irqEnabled();
    const vtor = this.cpu.vtor >>> 0;
    return this.timers.map((t) => {
      const v = t.view();
      const exc = EXC_IRQ_BASE + v.irq;
      let handler: string | null = null;
      try {
        const addr = this.cpu.bus.read32((vtor + exc * 4) >>> 0) & ~1;
        handler = findFunction(this.symbols.functions, addr)?.name ?? null;
      } catch { handler = null; }
      return {
        ...v,
        nvicEnabled: ((en >>> v.irq) & 1) !== 0,
        nvicPending: this.cpu.pending.has(exc),
        nvicActive: this.cpu.active.includes(exc),
        handler,
        isrEntries: this.isrCount.get(v.irq) ?? 0,
      };
    });
  }

  // ------------------------------------------------------------ ADC

  /** Wert einer 32-Bit-Variablen der ELF (Symbolname) aus dem RAM, ohne Nebenwirkung; null = nicht vorhanden. */
  private ramWord(name: string): number | null {
    const o = this.symbols.objects?.find((x) => x.name === name);
    if (!o || o.size < 4) return null;
    let v = 0;
    for (let i = 3; i >= 0; i--) {
      const b = this.cpu.bus.peek8(o.address + i);
      if (b < 0) return null;
      v = (v << 8) | b;
    }
    return v | 0;
  }

  private adcView(): AdcSnapshot | null {
    if (!this.adc) return null;
    const v = this.adc.view();
    if (!v.touched && v.conversions === 0) return null;
    const rb = this.ramWord('_readResolution');
    const ib = this.ramWord('_internalReadResolution');
    const ok = (b: number | null): number | null => (b !== null && b >= 1 && b <= 32 ? b : null);
    const pins = new Set<string>();
    for (const ch of v.sequence) { const p = ADC_CHANNEL_PINS[ch]; if (p) pins.add(p); }
    if (v.last?.pin) pins.add(v.last.pin);
    return { enabled: v.enabled, conversions: v.conversions, adcClockHz: v.adcClockHz, last: v.last && this.adcShift ? { ...v.last, cycle: v.last.cycle + this.adcShift, sampleCycle: v.last.sampleCycle + this.adcShift } : v.last, readBits: ok(rb), internalBits: ok(ib), pins: [...pins] };
  }

  // ------------------------------------------------------------ Speicher und Stack

  /** Startadresse des angezeigten Speicherfensters; null = Ansicht geschlossen. */
  setMemoryView(base: number | null): void {
    this.memBase = base === null ? null : base >>> 0;
  }

  setStackView(on: boolean): void {
    this.stackWanted = on;
  }

  /** Merkt sich den tiefsten SP, der zwischen Rechenschritten beobachtet wurde (nur Näherung). */
  private trackSp(): void {
    const sp = this.cpu.sp >>> 0;
    if (sp >= 0x2000_0000 && sp <= 0x2000_3000 && (this.minSp === null || sp < this.minSp)) this.minSp = sp;
  }

  // ------------------------------------------------------------ Pipeline-Lehrbuchmodell

  /** Pipeline-Daten nur senden, solange die Ansicht offen ist. */
  setPipelineView(on: boolean): void {
    this.pipeWanted = on;
  }

  setPipelineMode(mode: HazardMode): void {
    this.pipeMode = mode;
    this.pipe?.setMode(mode);
  }

  /** Füllt die Pipeline neu ab dem aktuellen PC. */
  pipelineRefill(): void {
    this.pipe?.invalidate('Pipeline geleert: Sie füllt sich ab dem PC neu.');
  }

  /** `count` Takte weiter; mit untilRetire bis ein Befehl fertig ist (WB). */
  pipelineStep(count = 1, untilRetire = false): void {
    if (!this.cpu || !this.pipe) return;
    if (this.state !== 'ready' && this.state !== 'paused' && this.state !== 'running') return;
    if (!this.debug) this.setDebug(true);
    this.state = 'paused';
    const pipe = this.pipe;
    try {
      this.cpu.fastForwardCeiling = Infinity;
      if (untilRetire) pipe.clockUntilRetire();
      else for (let i = 0; i < count && !pipe.stopped; i++) pipe.clock();
    } catch (e) {
      this.state = 'error';
      this.message = M('{0} (PC=0x{1})', (e as Error).message, this.cpu.pc.toString(16));
      return;
    }
    if (this.cpu.halted) {
      this.state = 'halted';
      this.message = this.cpu.halted === 'bkpt' ? M('Angehalten (BKPT).') : M('CPU-Lockup (HardFault im Handler).');
    } else if (pipe.stopped) {
      this.message = pipe.stopped;
    } else {
      this.message = M('Pipeline-Takt {0}.', pipe.cycle);
    }
  }

  private where(addr: number): string {
    const f = findFunction(this.symbols.functions, addr);
    const hex = '0x' + (addr >>> 0).toString(16).padStart(8, '0');
    return f ? `${hex} (${f.name})` : hex;
  }

  private canStep(): boolean {
    return this.debug && !!this.cpu && (this.state === 'ready' || this.state === 'paused' || this.state === 'running');
  }

  /** Ein Befehl. Läuft die Echtzeitsimulation, wird sie dafür angehalten. */
  stepInstruction(): void {
    if (!this.canStep()) return;
    this.state = 'paused';
    this.pipe?.invalidate('Einzelschritt außerhalb des Modells: Die Pipeline füllt sich neu ab dem PC.');
    this.guardedStep(() => {
      this.cpu.fastForwardCeiling = Infinity;
      do this.cpu.step(); while (this.cpu.waiting);   // Löschen und Schreiben des Flash gehört zum Befehl
    });
  }

  /**
   * Wie Einzelschritt, aber ein Unterprogrammaufruf (bl/blx) wird komplett ausgeführt,
   * z. B. delay(500): danach steht der PC hinter dem Aufruf.
   */
  stepOver(): void {
    if (!this.canStep()) return;
    this.state = 'paused';
    this.pipe?.invalidate('Schritt über außerhalb des Modells: Die Pipeline füllt sich neu ab dem PC.');
    const pc = this.cpu.pc;
    let d;
    try {
      d = disassembleThumb((a) => this.cpu.bus.read16(a), pc);
    } catch {
      return this.stepInstruction();
    }
    if (!d.isCall || this.cpu.sleeping) return this.stepInstruction();
    const target = (pc + d.size) >>> 0;
    const had = this.cpu.breakpoints.has(target);
    this.cpu.breakpoints.add(target);
    const depth = this.cpu.active.length;
    const sp = this.cpu.sp;
    const deadline = performance.now() + 3000;
    this.guardedStep(() => {
      this.cpu.fastForwardCeiling = Infinity;
      let result = this.cpu.run(2000);
      while (performance.now() < deadline) {
        const atTarget = this.cpu.pc === target && this.cpu.sp >= sp && this.cpu.active.length === depth;
        if (result === 'breakpoint' && this.cpu.pc === target && !atTarget) { result = this.cpu.run(2000); continue; }
        if (result !== 'limit') break;
        result = this.cpu.run(2000);
      }
      if (result === 'limit') this.message = M('Schritt über dauert sehr lange – angehalten.');
      else if (result === 'breakpoint' && this.cpu.pc !== target) this.message = M('Haltepunkt bei {0}.', this.where(this.cpu.pc));
    });
    if (!had) this.cpu.breakpoints.delete(target);
  }

  private guardedStep(fn: () => void): void {
    this.message = M('Einzelschritt.');
    try {
      fn();
    } catch (e) {
      this.state = 'error';
      this.message = M('{0} (PC=0x{1})', (e as Error).message, this.cpu.pc.toString(16));
      return;
    }
    if (this.cpu.halted) {
      this.state = 'halted';
      this.message = this.cpu.halted === 'bkpt' ? M('Angehalten (BKPT).') : M('CPU-Lockup (HardFault im Handler).');
    } else if (this.cpu.locked) {
      this.message = M('CPU-Lockup (HardFault im Handler).');
    } else if (this.cpu.sleeping) {
      this.message = M('Einzelschritt – CPU schläft (WFI) und wartet auf einen Interrupt.');
    }
  }

  /** Liste der Funktionen für die Auswahl in der Debug-Ansicht. */
  functions(): FunctionEntry[] {
    return this.symbols.functions.map((f) => ({ name: f.name, address: f.address, size: f.size }));
  }

  /** Disassembly der Funktion, die `address` enthält (Standard: Funktion am PC). */
  listing(address?: number): FunctionListing | null {
    if (!this.cpu) return null;
    const a = (address ?? this.cpu.pc) >>> 0;
    const fn = findFunction(this.symbols.functions, a);
    if (!fn) return null;
    return listFunction((x) => this.cpu.bus.read16(x), this.symbols, fn);
  }

  private cpuView(): CpuView {
    const c = this.cpu.snapshot();
    const f = findFunction(this.symbols.functions, c.pc);
    return {
      r: c.r.slice(0, 13), sp: c.sp, lr: c.lr, pc: c.pc, n: c.n, z: c.z, c: c.c, v: c.v,
      primask: c.primask, ipsr: c.ipsr, sleeping: this.cpu.sleeping,
      func: f ? { name: f.name, address: f.address, offset: c.pc - f.address } : null,
    };
  }

  snapshot(): SimSnapshot {
    const has = this.state !== 'empty' && this.cpu;
    if (has) this.trackSp();
    let pins = has ? packagePinStates(this.gpio) : [];
    // Standby und Shutdown: Alle Pins sind hochohmig. Das Modell führt sie als Eingang, damit die Weck-Pins den Pegel sehen (Anzeige seit 0.32.0)
    if (has && this.cpu.deepSleep && this.lowPower !== null && this.lowPower !== 'stop') pins = pins.map((p) => ({ ...p, mode: 'analog', level: false }));
    return {
      state: this.state,
      ledOn: has ? this.gpio.ledOn : false,
      outputs: pinOutputs(pins),
      pins,
      cycles: has ? this.cpu.cycles : 0,
      simSeconds: has ? this.cpu.cycles / this.clockHz : 0,
      pc: has ? this.cpu.snapshot().pc : 0,
      realtimeFactor: this.factor,
      speed: this.speed,
      message: TM(this.message),
      crash: this.crashView(),
      lowPower: has && this.cpu.deepSleep ? this.lowPower : null,
      debug: this.debug,
      cpu: has ? this.cpuView() : EMPTY_CPU,
      breakpoints: [...this.userBreakpoints],
      pipeline: has && this.pipeWanted && this.pipe ? pipeText(this.pipe.view()) : null,
      memory: has && this.memBase !== null ? {
        window: readMemoryWindow(this.cpu.bus, this.memBase, 256, this.symbols),
        vars: buildVariables(this.cpu.bus, this.symbols),
        sp: this.cpu.sp >>> 0,
        pc: this.cpu.pc >>> 0,
      } : null,
      stack: has && this.stackWanted ? stackText(buildStackView(this.cpu.bus, this.cpu, this.symbols, this.minSp)) : null,
      timing: has && this.timingWanted ? this.timingView() : null,
      console: has ? this.consoleView() : null,
      epoch: has ? this.epoch : -1,
      timers: has && this.timersWanted ? this.timerViews() : null,
      // Takt des Timers eingeschaltet (RCC) – ohne den Timer selbst abzufragen (view()/Registerlesen rechnet ihn nach)
      timersOn: has && this.gpio ? this.timers.filter((t) => ((this.gpio.rccRegister(t.config.rccOffset) >>> t.config.rccBit) & 1) !== 0).map((t) => t.config.name) : [],
      scene: has && this.scene ? this.scene.view() : null,
      adc: has ? this.adcView() : null,
    };
  }

  /** Steht das Programm in einer Endlosschleife, aus der es nicht mehr herauskommt? (seit 0.30.0) */
  private watchHang(): void {
    const { cpu } = this, pc = cpu.pc >>> 0;
    if (!this.crash) {
      const cause = cpu.stuckMasked ? 'masked' : handlerWait(cpu, this.tickAddress, this.irqEnabled());
      if (cause) this.crash = describeWait(cause, cpu, cpu.bus, this.symbols);
    }
    if (this.crash || (cpu.bus.peek8(pc) | (cpu.bus.peek8(pc + 1) << 8)) !== 0xe7fe) return;   // B auf sich selbst
    const key = `${pc}/${cpu.ipsr}`;
    if (key === this.loopSeen) return;
    this.crash = describeHang(cpu, cpu.bus, this.symbols);
    this.loopSeen = key;
  }

  /** Vorbei ist ein Absturz erst nach Reset (oder wenn ein eigener HardFault-Handler zurückkehrt). */
  private crashView(): SimSnapshot['crash'] {
    if (this.crash && this.crash.kind !== 'hang' && !this.cpu?.halted && !this.cpu?.locked && !this.cpu?.active.includes(EXC_HARDFAULT)) this.crash = null;
    return this.crash && this.state !== 'empty' ? { ...this.crash, seconds: this.crash.cycle / this.clockHz } : null;
  }

  /** Nur für Fehlermeldungen von außen (z. B. ELF nicht lesbar). */
  fail(message: Msg): void {
    this.state = this.elf ? this.state : 'empty';
    this.message = message;
  }

  /** Firmware entfernen (seit 0.13.0: Musterlösung abwählen ohne eigene Firmware) – Start ist danach gesperrt. */
  unload(message: Msg): void {
    this.elf = null;
    this.state = 'empty';
    this.message = message;
  }
}
