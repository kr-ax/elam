/**
 * GPIO-Modell (GPIOA, GPIOB, GPIOC, GPIOD, GPIOF) und RCC-Teilmodell für den STM32C031C6.
 *
 * Quellen: RM0490 (GPIO-Kapitel, RCC_IOPENR/IOPRSTR) und CMSIS-Header stm32c031xx.h
 * (Basisadressen, Bitpositionen).
 *
 * Modelliert: MODER, OTYPER, OSPEEDR, PUPDR, IDR, ODR, BSRR, LCKR (Sperrfolge nach RM0490 8.5.8),
 * AFRL/AFRH (nur gespeichert), BRR; Reset-Werte; Takt über RCC_IOPENR; Reset über
 * RCC_IOPRSTR (als Impuls); Pegel von außen (`setExternalLevel`), Pull-up/-down,
 * Open-Drain.
 *
 * Vereinfachungen (bewusst):
 * - Offene (schwebende) Eingänge ohne Pull lesen 0.
 * - Alternativfunktionen: Seit 0.9.0 treiben Timer-Ausgänge (OCx) einen Pin im AF-Modus, wenn die AF-Nummer
 *   zum Kanal passt (Zuordnung DS13867 Tabellen 13–20 in stm32c031-tim-pins.ts, Abfrage über `afOutput`).
 *   Alle anderen Alternativfunktionen (USART, SPI, I2C …) haben keine Pinwirkung: Der Pin liest wie ein Eingang.
 *   Open-Drain im AF-Modus: Ausgang 0 zieht nach Masse, 1 lässt los.
 * - Das Modell bildet alle 16 Pins je Port ab; welche davon am LQFP48 herausgeführt sind, steht in
 *   stm32c031-pins.ts (45 Pins), die Zusammenführung in stm32c031-pinview.ts.
 * - RCC: nur CR, CFGR, IOPENR, IOPRSTR mit Verhalten; übrige Register werden nur gespeichert.
 *
 * Ereignisprotokoll (Timing-Diagramm): Jede Pegeländerung eines Pins wird als
 * (Zyklus, Pin, Pegel) in einem Ringpuffer festgehalten. Zyklenstempel = `now()` beim Zugriff,
 * also der Zählerstand VOR den Zyklen des zugreifenden Befehls (Abweichung: wenige Zyklen).
 * Das Protokoll liest nur; es verändert weder Register noch Zyklenzähler. „Verwendet“ heißt:
 * MODER eines Pins weicht seit dem letzten Reset vom Reset-Wert ab.
 */
import { Bus, type AccessSize, type Device } from './bus.ts';

export const STM32C031_GPIO = {
  RCC_BASE: 0x4002_1000,
  RCC_SIZE: 0x64,
  RCC_IOPRSTR: 0x24,
  RCC_IOPENR: 0x34,
  RCC_GPIOAEN: 1 << 0,
  GPIOA_BASE: 0x5000_0000,
  GPIOA_SIZE: 0x400,
  GPIOA_MODER: 0x00,
  GPIOA_IDR: 0x10,
  GPIOA_ODR: 0x14,
  GPIOA_BSRR: 0x18,
  GPIOA_BRR: 0x28,
  LED_PIN: 5,
} as const;

/** Ports des STM32C031 (kein GPIOE). */
export type GpioPortName = 'A' | 'B' | 'C' | 'D' | 'F';

export interface GpioPortInfo {
  readonly name: GpioPortName;
  readonly base: number;
  /** Bitposition in RCC_IOPENR / RCC_IOPRSTR. */
  readonly rccBit: number;
}

export const GPIO_PORTS: readonly GpioPortInfo[] = [
  { name: 'A', base: 0x5000_0000, rccBit: 0 },
  { name: 'B', base: 0x5000_0400, rccBit: 1 },
  { name: 'C', base: 0x5000_0800, rccBit: 2 },
  { name: 'D', base: 0x5000_0c00, rccBit: 3 },
  { name: 'F', base: 0x5000_1400, rccBit: 5 },
];

/** Registeroffsets innerhalb eines Ports. */
export const GPIO_REG = {
  MODER: 0x00,
  OTYPER: 0x04,
  OSPEEDR: 0x08,
  PUPDR: 0x0c,
  IDR: 0x10,
  ODR: 0x14,
  BSRR: 0x18,
  LCKR: 0x1c,
  AFRL: 0x20,
  AFRH: 0x24,
  BRR: 0x28,
} as const;

/** Gültige Bits von RCC_IOPENR / RCC_IOPRSTR (A, B, C, D, F). */
const RCC_IOP_MASK = 0b10_1111;

export type PinMode = 'input' | 'output' | 'af' | 'analog';
export type PinPull = 'none' | 'up' | 'down' | 'reserved';

export interface GpioPinState {
  readonly pin: number;
  readonly mode: PinMode;
  /** Ausgangstyp: push-pull oder open-drain. */
  readonly outputType: 'push-pull' | 'open-drain';
  readonly pull: PinPull;
  /** Wert im Ausgangsregister ODR. */
  readonly odr: boolean;
  /** Alternativfunktion (0–15, AFSELx). */
  readonly af: number;
  /** Pegel am Pin (das, was IDR liest, wenn der Port getaktet ist). */
  readonly level: boolean;
  /** Der Pin wird vom Controller aktiv getrieben (Ausgang, bei Open-Drain nur bei ODR=0). */
  readonly driven: boolean;
  /** Von außen gesetzter Pegel, `null` = nichts angeschlossen. */
  readonly external: boolean | null;
}

export interface GpioPortState {
  readonly port: GpioPortName;
  readonly clockEnabled: boolean;
  readonly pins: readonly GpioPinState[];
}

/** Eine Pegeländerung an einem Pin (Protokoll für das Timing-Diagramm). */
export interface GpioPinEvent {
  /** Fortlaufende Nummer ab 1; wird beim Verwerfen alter Einträge nicht neu vergeben. */
  readonly seq: number;
  readonly cycle: number;
  readonly port: GpioPortName;
  readonly pin: number;
  readonly level: boolean;
}

export interface GpioOptions {
  /** Aktueller Zyklenzähler (z. B. `() => cpu.cycles`); ohne Angabe immer 0. */
  now?: () => number;
  /** Größe des Pegelprotokolls für alle Pins zusammen (Standard 20000). */
  maxEvents?: number;
  /** Wird bei jeder Pegeländerung eines Pins aufgerufen (für das EXTI-Modell). */
  onPinChange?: (port: GpioPortName, pin: number, level: boolean) => void;
}

export interface Stm32C031GpioModel {
  /** Nummer des zuletzt protokollierten Ereignisses (0 = keines). */
  readonly lastEventSeq: number;
  /** Anzahl Ereignisse, die das Protokoll verworfen hat. */
  readonly droppedEvents: number;
  /** Pins, deren ältere Ereignisse verworfen sind, mit der Folgenummer des letzten verworfenen (seit 0.33.0). */
  lostEvents(): Array<{ port: GpioPortName; pin: number; seq: number }>;
  /** Gespeicherte Ereignisse mit seq > afterSeq, aufsteigend, höchstens `limit` (älteste zuerst). */
  eventsSince(afterSeq: number, limit?: number): GpioPinEvent[];
  /** Pins, deren Modus seit dem letzten Reset vom Reset-Wert abweicht. */
  usedPins(): Array<{ port: GpioPortName; pin: number }>;
  /** Gespeichertes RCC-Register lesen (z. B. 0x40 = RCC_APBENR2), für andere Peripheriemodelle. */
  rccRegister(offset: number): number;
  /** Zustand der NUCLEO-C031C6-Benutzer-LED an PA5. */
  readonly ledOn: boolean;
  /** Setzt die modellierten RCC-/GPIO-Register auf ihren Reset-Zustand (externe Pegel bleiben). */
  reset(): void;
  /** Zustand aller Pins aller Ports (Modus, Pull, ODR, Pegel). */
  ports(): GpioPortState[];
  /** Zustand eines Pins; billiger als `ports()` (seit 0.27.0) */
  pinState(port: GpioPortName, pin: number): GpioPinState;
  /** Nummer der Alternativfunktion, wenn der Pin im AF-Modus steht, sonst −1 (seit 0.27.0) */
  pinAf(port: GpioPortName, pin: number): number;
  /**
   * Zählt jede Änderung an MODER, OTYPER, PUPDR, ODR oder AFR irgendeines Ports (seit 0.27.0): Eine Szene mit eigener Schaltung
   * erfährt damit auch Umstellungen ohne Pegelwechsel, z. B. einen internen Pull-up.
   */
  readonly configSeq: number;
  /** Pegel am Pin (unabhängig vom RCC-Takt, wie ein Messgerät am Pin). */
  pinLevel(port: GpioPortName, pin: number): boolean;
  /**
   * Pegel am Pad unabhängig vom Modus (seit 0.10.0, für den ADC): getriebener Ausgang, sonst Pegel von außen,
   * sonst Pull (nicht im Analogmodus), sonst null = offen. Anders als `pinLevel` liefert der Analogmodus hier nicht 0.
   */
  padLevel(port: GpioPortName, pin: number): boolean | null;
  /** Setzt einen externen Pegel (Taster, Schalter); `null` = nichts angeschlossen. */
  setExternalLevel(port: GpioPortName, pin: number, level: boolean | null): void;
  /**
   * Lesen der GPIO-Register zählt NICHT als Aktivität (Standard: false). Dann darf die CPU Abfrageschleifen
   * wie `while (digitalRead(PA7) == LOW) {}` bis zum nächsten gemeldeten Ereignis überspringen.
   * Nur einschalten, wenn JEDE Pegeländerung von außen (Szene, Peripherie mit Pinausgang) vorher als Ereignis
   * in `cpu.eventSources` gemeldet wird oder zwischen zwei `run()`-Aufrufen passiert. Sonst sieht die Firmware
   * eine Änderung zu spät. Das Lesen selbst hat in diesem Modell keine Nebenwirkung (RM0490: GPIO-Register).
   * Seit 0.27.0 gilt dasselbe für Schreibzugriffe, die nichts ändern (`digitalWrite` auf den schon anliegenden Pegel).
   */
  quietReads: boolean;
  /**
   * Peripherie-Ausgang für Pins im AF-Modus (seit 0.9.0: Timer-Kanäle). Liefert den Pegel, den die Peripherie
   * an `port`/`pin` mit Alternativfunktion `af` ausgibt, oder null (keine Pinwirkung).
   */
  afOutput: ((port: GpioPortName, pin: number, af: number) => boolean | null) | null;
  /**
   * Eine Peripherie hat ihren Ausgang im Zyklus `cycle` geändert: Pegel neu bestimmen, Flanken mit diesem Zyklus
   * protokollieren, `bus.activity` erhöhen (Regel 0.8.1: Pegelwechsel außerhalb der CPU zählt als Aktivität).
   */
  peripheralOutputChanged(cycle: number): void;
  /** Wird nach jedem Schreibzugriff auf ein RCC-Register aufgerufen (Offset), z. B. für Peripherie-Resets (seit 0.10.0: ADC). */
  onRccWrite: ((offset: number) => void) | null;
  /** RCC_CSR1.RTCRST hat den RTC-Bereich zurückgesetzt (seit 0.31.0) */
  onRtcReset: (() => void) | null;
  /** Beginn von Standby und Shutdown (seit 0.31.0): Alle Pins sind hochohmig, nur Pulls aus PWR_PUCRx/PDCRx gelten */
  standby(pulls: (port: GpioPortName) => readonly [number, number]): void;
  /** Reset-Ursachen in RCC_CSR2 (Bit 31:25), seit 0.30.0. Ein Reset löscht sie nicht, nur RMVF. */
  resetFlags: number;
}

function laneMask(size: AccessSize): number {
  return size === 4 ? 0xffff_ffff : (1 << (size * 8)) - 1;
}

function readLane(word: number, offset: number, size: AccessSize): number {
  return (word >>> ((offset & 3) * 8)) & laneMask(size);
}

function mergeLane(word: number, offset: number, size: AccessSize, value: number): number {
  const shift = (offset & 3) * 8;
  const mask = (laneMask(size) << shift) >>> 0;
  return ((word & ~mask) | ((value << shift) & mask)) >>> 0;
}

/** Ein GPIO-Port mit Registern und Pegellogik. */
class GpioPort {
  moder = 0;
  otyper = 0;
  ospeedr = 0;
  pupdr = 0;
  odr = 0;
  lckr = 0;
  /** Fortschritt der LOCK-Schreibfolge (0 = keine, 1 = erster, 2 = zweiter Schritt erledigt). */
  lockStep = 0;
  /** Pins, die bei der Sperrfolge gewählt wurden (LCK[15:0] der Folge). */
  lockSeqMask = 0;
  /** Sperre aktiv: LCKK = 1 bis zum nächsten Reset. */
  lockActive = false;
  afrl = 0;
  afrh = 0;
  /** Abfrage eines Peripherie-Ausgangs für einen Pin im AF-Modus (null = keiner). */
  afOut: ((port: GpioPortName, pin: number, af: number) => boolean | null) | null = null;
  /** Bit gesetzt = von außen auf 1/0 getrieben (siehe `extValue`). */
  extDriven = 0;
  extValue = 0;

  readonly info: GpioPortInfo;

  constructor(info: GpioPortInfo) {
    this.info = info;
    this.reset();
  }

  reset(): void {
    const a = this.info.name === 'A';
    // RM0490: GPIOA hat wegen SWD (PA13/PA14) und PA15 andere Reset-Werte.
    this.moder = a ? 0xebff_ffff : 0xffff_ffff;
    this.otyper = 0;
    this.ospeedr = a ? 0x0c00_0000 : 0;
    this.pupdr = a ? 0x2400_0000 : 0;
    this.odr = 0;
    this.lckr = 0;
    this.lockStep = 0;
    this.lockSeqMask = 0;
    this.lockActive = false;
    this.afrl = 0;
    this.afrh = 0;
  }

  mode(pin: number): number {
    return (this.moder >>> (pin * 2)) & 0b11;
  }

  pull(pin: number): number {
    return (this.pupdr >>> (pin * 2)) & 0b11;
  }

  af(pin: number): number {
    return ((pin < 8 ? this.afrl : this.afrh) >>> ((pin & 7) * 4)) & 0xf;
  }

  /** Pegel des Peripherie-Ausgangs im AF-Modus, null = keiner (Pin verhält sich wie ein Eingang). */
  afLevel(pin: number): boolean | null {
    if (this.mode(pin) !== 0b10 || !this.afOut) return null;
    return this.afOut(this.info.name, pin, this.af(pin));
  }

  /** Wird der Pin vom Controller aktiv getrieben? */
  driven(pin: number): boolean {
    const mode = this.mode(pin);
    const openDrain = ((this.otyper >>> pin) & 1) !== 0;
    if (mode === 0b10) {
      const a = this.afLevel(pin);
      return a === null ? false : openDrain ? !a : true;
    }
    if (mode !== 0b01) return false;
    const odr = ((this.odr >>> pin) & 1) !== 0;
    return openDrain ? !odr : true;
  }

  /** Pegel am Pin. */
  level(pin: number): boolean {
    const mode = this.mode(pin);
    if (mode === 0b11) return false; // Analogmodus: digitaler Eingang abgeschaltet, IDR = 0
    const odr = ((this.odr >>> pin) & 1) !== 0;
    const openDrain = ((this.otyper >>> pin) & 1) !== 0;
    if (mode === 0b01) {
      if (!openDrain) return odr; // Push-pull treibt immer
      if (!odr) return false; // Open-drain zieht nach Masse
    } else if (mode === 0b10) {
      const a = this.afLevel(pin);
      if (a !== null) {
        if (!openDrain) return a;
        if (!a) return false;
      }
    }
    // Pin wird nicht aktiv getrieben: außen oder Pull entscheidet.
    if ((this.extDriven >>> pin) & 1) return ((this.extValue >>> pin) & 1) !== 0;
    const pull = this.pull(pin);
    return pull === 0b01; // Pull-up -> 1, Pull-down/keiner -> 0
  }

  /**
   * Pegel am Pad unabhängig vom Modus (seit 0.10.0, für den ADC): aktiv getriebener Ausgang, sonst Pegel von außen,
   * sonst Pull-Widerstand (nicht im Analogmodus – dort sind die Pulls abgeschaltet), sonst null (offen).
   */
  padLevel(pin: number): boolean | null {
    const mode = this.mode(pin);
    const openDrain = ((this.otyper >>> pin) & 1) !== 0;
    if (mode === 0b01) {
      const odr = ((this.odr >>> pin) & 1) !== 0;
      if (!openDrain || !odr) return odr;
    } else if (mode === 0b10) {
      const a = this.afLevel(pin);
      if (a !== null && (!openDrain || !a)) return a;
    }
    if ((this.extDriven >>> pin) & 1) return ((this.extValue >>> pin) & 1) !== 0;
    if (mode === 0b11) return null;
    const pull = this.pull(pin);
    return pull === 0b01 ? true : pull === 0b10 ? false : null;
  }

  idr(): number {
    let word = 0;
    for (let pin = 0; pin < 16; pin++) if (this.level(pin)) word |= 1 << pin;
    return word >>> 0;
  }

  /** Bitmaske der gesperrten Pins (LCK[15:0]), nur wenn die Sperre aktiv ist. */
  private frozenPins(): number {
    return this.lockActive ? this.lckr & 0xffff : 0;
  }

  /** Schreibt ein Konfigurationsregister; gesperrte Pins behalten ihren Wert. `width` = Bits pro Pin. */
  private writeLocked(old: number, merged: number, width: 1 | 2 | 4, firstPin = 0): number {
    const frozen = this.frozenPins();
    if (frozen === 0) return merged >>> 0;
    let keep = 0;
    const field = (1 << width) - 1;
    const count = Math.min(16, 32 / width);
    for (let i = 0; i < count; i++) {
      if ((frozen >>> (firstPin + i)) & 1) keep |= field << (i * width);
    }
    keep >>>= 0;
    return ((old & keep) | (merged & ~keep)) >>> 0;
  }

  /** LCKR-Schreibzugriff: nur 32-Bit-Zugriffe können die Sperrfolge bedienen (RM0490 8.5.8). */
  private writeLckr(offset: number, size: AccessSize, value: number): void {
    if (this.lockActive) return; // LCKK = 1: LCKR bleibt bis zum Reset eingefroren
    if (size !== 4 || (offset & 3) !== 0) {
      this.lockStep = 0; // Teilzugriff bricht eine laufende Folge ab
      this.lckr = mergeLane(this.lckr, offset, size, value) & 0xffff;
      return;
    }
    const lck = value & 0xffff;
    const key = (value >>> 16) & 1;
    const abort = (): void => {
      this.lockStep = 0;
      this.lckr = lck;
    };
    if (this.lockStep === 0) {
      if (key === 1) {
        this.lockStep = 1;
        this.lockSeqMask = lck;
        this.lckr = lck;
      } else {
        this.lckr = lck;
      }
    } else if (this.lockStep === 1) {
      if (key === 0 && lck === this.lockSeqMask) {
        this.lockStep = 2;
        this.lckr = lck;
      } else abort();
    } else if (key === 1 && lck === this.lockSeqMask) {
      this.lockStep = 0;
      this.lckr = lck;
      this.lockActive = true;
    } else abort();
  }

  readReg(offset: number): number {
    switch (offset) {
      case GPIO_REG.MODER: return this.moder;
      case GPIO_REG.OTYPER: return this.otyper;
      case GPIO_REG.OSPEEDR: return this.ospeedr;
      case GPIO_REG.PUPDR: return this.pupdr;
      case GPIO_REG.IDR: return this.idr();
      case GPIO_REG.ODR: return this.odr;
      case GPIO_REG.LCKR: return this.lockActive ? this.lckr | 0x1_0000 : this.lckr;
      case GPIO_REG.AFRL: return this.afrl;
      case GPIO_REG.AFRH: return this.afrh;
      default: return 0; // BSRR/BRR sind Schreibregister, Rest reserviert
    }
  }

  /** Lässt dieser Schreibzugriff alle Register und Pegel, wie sie sind? (LCKR nie: Die Sperrfolge hat einen Zustand.) */
  writeIsNoop(offset: number, size: AccessSize, value: number): boolean {
    const reg = offset & ~3;
    switch (reg) {
      case GPIO_REG.BSRR: { const w = mergeLane(0, offset, size, value); return (((this.odr & ~(w >>> 16)) | w) & 0xffff) === this.odr; }
      case GPIO_REG.BRR: return (this.odr & mergeLane(0, offset, size, value)) === 0;
      case GPIO_REG.MODER: case GPIO_REG.OTYPER: case GPIO_REG.OSPEEDR: case GPIO_REG.PUPDR: case GPIO_REG.ODR: case GPIO_REG.AFRL: case GPIO_REG.AFRH: {
        const old = this.readReg(reg), used = reg === GPIO_REG.ODR || reg === GPIO_REG.OTYPER ? 0xffff : 0xffff_ffff;
        return ((mergeLane(old, offset, size, value) & used) >>> 0) === old;
      }
      default: return false;
    }
  }

  writeReg(offset: number, size: AccessSize, value: number): void {
    const reg = offset & ~3;
    const merge = (old: number): number => mergeLane(old, offset, size, value);
    switch (reg) {
      case GPIO_REG.MODER: this.moder = this.writeLocked(this.moder, merge(this.moder), 2); break;
      case GPIO_REG.OTYPER: this.otyper = this.writeLocked(this.otyper, merge(this.otyper) & 0xffff, 1); break;
      case GPIO_REG.OSPEEDR: this.ospeedr = this.writeLocked(this.ospeedr, merge(this.ospeedr), 2); break;
      case GPIO_REG.PUPDR: this.pupdr = this.writeLocked(this.pupdr, merge(this.pupdr), 2); break;
      case GPIO_REG.ODR: this.odr = merge(this.odr) & 0xffff; break;
      case GPIO_REG.LCKR: this.writeLckr(offset, size, value); break;
      case GPIO_REG.AFRL: this.afrl = this.writeLocked(this.afrl, merge(this.afrl), 4); break;
      case GPIO_REG.AFRH: this.afrh = this.writeLocked(this.afrh, merge(this.afrh), 4, 8); break;
      case GPIO_REG.BSRR: {
        // Teilzugriffe (8/16/32 Bit) sind erlaubt; der Wert wird in seine Spur geschoben.
        const word = ((value & laneMask(size)) << ((offset & 3) * 8)) >>> 0;
        const set = word & 0xffff;
        const clear = (word >>> 16) & 0xffff;
        // Setzen hat Vorrang vor Löschen (RM0490: BSx gewinnt gegen BRx).
        this.odr = ((this.odr & ~clear) | set) & 0xffff;
        break;
      }
      case GPIO_REG.BRR: {
        const word = ((value & laneMask(size)) << ((offset & 3) * 8)) >>> 0;
        this.odr &= ~(word & 0xffff);
        break;
      }
      default: break; // IDR (schreibgeschützt) und reservierte Bereiche
    }
  }
}

/** Hängt RCC (IOPENR/IOPRSTR) und alle GPIO-Ports an den STM32C031-Bus an. */
export function attachStm32c031Gpio(bus: Bus, options: GpioOptions = {}): Stm32C031GpioModel {
  let ioPenr = 0;
  const ports = GPIO_PORTS.map((info) => new GpioPort(info));
  const now = options.now ?? ((): number => 0);
  const maxEvents = Math.max(16, options.maxEvents ?? 20_000);

  // ---- Ereignisprotokoll (rein lesend)
  let events: GpioPinEvent[] = [];
  let seq = 0;
  let dropped = 0;
  /** je Pin (Port · 16 + Pin): Folgenummer des letzten verworfenen Ereignisses, 0 = keines */
  const lost = new Float64Array(96);
  const pinKey = (e: GpioPinEvent): number => (e.port.charCodeAt(0) - 65) * 16 + e.pin;
  /**
   * Protokoll auf `maxEvents` kürzen. Jeder Pin hat seinen eigenen Anteil (seit 0.33.0): Ruhige Pins behalten ihren ganzen
   * Verlauf, gekürzt wird bei denen, die am häufigsten schalten. Vorher verdrängte eine PWM die Flanken von Tastern.
   */
  const prune = (): void => {
    const count = new Int32Array(96);
    for (const e of events) count[pinKey(e)]++;
    const busy = [...count].filter((n) => n > 0).sort((a, b) => a - b);
    let rest = maxEvents, share = Infinity;
    for (let i = 0; i < busy.length; i++) {
      const each = Math.floor(rest / (busy.length - i));
      if (busy[i] > each) { share = each; break; }
      rest -= busy[i];
    }
    const keep: GpioPinEvent[] = [];
    for (const e of events) {
      const k = pinKey(e);
      if (count[k] > share) { count[k]--; lost[k] = e.seq; dropped++; } else keep.push(e);
    }
    events = keep;
  };
  const lastIdr = new Map<GpioPort, number>();
  const usedMask = new Map<GpioPort, number>();
  const resetMode = new Map<GpioPort, number>();
  for (const p of ports) {
    resetMode.set(p, new GpioPort(p.info).moder);
    lastIdr.set(p, 0);
    usedMask.set(p, 0);
  }
  const push = (port: GpioPort, pin: number, level: boolean, cycle = now()): void => {
    events.push({ seq: ++seq, cycle, port: port.info.name, pin, level });
    if (events.length > maxEvents * 1.25) prune();
  };
  const lastModer = new Map<GpioPort, number>();
  const record = (port: GpioPort, cycle?: number): void => {
    const cur = port.idr();
    const diff = (cur ^ (lastIdr.get(port) ?? 0)) >>> 0;
    if (diff !== 0) {
      lastIdr.set(port, cur);
      for (let pin = 0; pin < 16; pin++) {
        if (!((diff >>> pin) & 1)) continue;
        const level = ((cur >>> pin) & 1) !== 0;
        push(port, pin, level, cycle);
        options.onPinChange?.(port.info.name, pin, level);
      }
    }
    if (lastModer.get(port) === port.moder) return;
    lastModer.set(port, port.moder);
    const mdiff = (port.moder ^ (resetMode.get(port) ?? 0)) >>> 0;
    let used = usedMask.get(port) ?? 0;
    for (let pin = 0; pin < 16; pin++) if ((mdiff >>> (pin * 2)) & 0b11) used |= 1 << pin;
    usedMask.set(port, used >>> 0);
  };
  const recordAll = (): void => { for (const p of ports) record(p); };
  /** Startpegel (z. B. Pull-up an PA13) als Ereignisse bei now() festhalten. */
  const seedInitial = (): void => {
    for (const p of ports) {
      const cur = p.idr();
      for (let pin = 0; pin < 16; pin++) if ((cur >>> pin) & 1) push(p, pin, true);
      lastIdr.set(p, cur);
    }
  };
  seedInitial();
  const byName = new Map<GpioPortName, GpioPort>(ports.map((p) => [p.info.name, p]));

  const clockOn = (p: GpioPort): boolean => ((ioPenr >>> p.info.rccBit) & 1) !== 0;
  const find = (name: GpioPortName): GpioPort => {
    const p = byName.get(name);
    if (!p) throw new RangeError(`Unbekannter GPIO-Port ${String(name)}`);
    return p;
  };
  const checkPin = (pin: number): void => {
    if (!Number.isInteger(pin) || pin < 0 || pin > 15) throw new RangeError(`Ungültiger Pin ${pin}`);
  };

  let quietReads = false;
  let configSeq = 0;
  let afOutput: ((port: GpioPortName, pin: number, af: number) => boolean | null) | null = null;
  for (const port of ports) {
    const dev: Device = {
      quietRead: (): boolean => quietReads,
      quietWrite: (offset, size, value): boolean => quietReads && (!clockOn(port) || port.writeIsNoop(offset, size, value)),
      read(offset: number, size: AccessSize): number {
        if (!clockOn(port)) return 0;
        return readLane(port.readReg(offset & ~3), offset, size) >>> 0;
      },
      write(offset: number, size: AccessSize, value: number): void {
        if (!clockOn(port)) return;
        const { moder, otyper, pupdr, odr, afrl, afrh } = port;
        port.writeReg(offset, size, value);
        if (moder !== port.moder || otyper !== port.otyper || pupdr !== port.pupdr || odr !== port.odr || afrl !== port.afrl || afrh !== port.afrh) configSeq++;
        record(port);
      },
    };
    bus.mapDevice(`GPIO${port.info.name}`, port.info.base, STM32C031_GPIO.GPIOA_SIZE, dev);
  }

  // Übrige RCC-Register werden nur gespeichert (kein Verhalten), außer CR/CFGR/IOPENR/IOPRSTR:
  // CR: HSION->HSIRDY, HSEON->HSERDY (sofort bereit); CFGR: SW[2:0] -> SWS[5:3].
  const RCC_CR = 0x00;
  const RCC_CFGR = 0x08;
  const RCC_CSR1 = 0x5c;
  const RCC_CSR2 = 0x60;
  let resetFlags = 0;
  const rccRegisters = new Uint32Array(STM32C031_GPIO.RCC_SIZE >>> 2);
  let onRccWrite: ((offset: number) => void) | null = null;
  let onRtcReset: (() => void) | null = null;
  const rccReset = (): void => {
    const csr1 = rccRegisters[RCC_CSR1 >>> 2]!;
    rccRegisters.fill(0);
    rccRegisters[RCC_CSR1 >>> 2] = csr1;            // Takt der RTC: bleibt bei einem Systemreset (RM0490 6.1.3)
    rccRegisters[RCC_CR >>> 2] = 0x0000_1540; // RM0490 6.4.1: Power-on-Reset-Wert 0x0000 1540
  };
  rccReset();

  const rcc: Device = {
    read(offset: number, size: AccessSize): number {
      const registerOffset = offset & ~3;
      const word =
        registerOffset === STM32C031_GPIO.RCC_IOPENR ? ioPenr : ((rccRegisters[registerOffset >>> 2] ?? 0) | (registerOffset === RCC_CSR2 ? resetFlags : 0)) >>> 0;
      return readLane(word, offset, size) >>> 0;
    },
    write(offset: number, size: AccessSize, value: number): void {
      const registerOffset = offset & ~3;
      if (registerOffset === STM32C031_GPIO.RCC_IOPENR) {
        ioPenr = mergeLane(ioPenr, offset, size, value) & RCC_IOP_MASK;
      } else if (registerOffset === STM32C031_GPIO.RCC_IOPRSTR) {
        // Modell: jedes gesetzte Bit setzt den Port einmalig zurück (Impuls, Wert wird nicht gehalten).
        const word = mergeLane(0, offset, size, value) & RCC_IOP_MASK;
        for (const port of ports) if ((word >>> port.info.rccBit) & 1) port.reset();
        configSeq++;
        recordAll();
      } else if (registerOffset < STM32C031_GPIO.RCC_SIZE) {
        const index = registerOffset >>> 2;
        let word = mergeLane(rccRegisters[index], offset, size, value);
        if (registerOffset === RCC_CR) {
          word &= ~((1 << 10) | (1 << 17));
          if (word & (1 << 8)) word |= 1 << 10; // HSIRDY
          if (word & (1 << 16)) word |= 1 << 17; // HSERDY
        } else if (registerOffset === RCC_CFGR) {
          word = ((word & ~(0b111 << 3)) | ((word & 0b111) << 3)) >>> 0;
        } else if (registerOffset === RCC_CSR1) {
          // LSEON -> LSERDY (sofort bereit); RTCSEL lässt sich erst nach RTCRST wieder ändern
          const old = rccRegisters[index]!;
          if (old & 0x300) word = (word & ~0x300) | (old & 0x300);
          word = (word & ~2) | ((word & 1) << 1);
          if (word & (1 << 16)) { word = (1 << 16) | (word & (3 << 24)); if (!(old & (1 << 16))) onRtcReset?.(); }
        } else if (registerOffset === RCC_CSR2) {
          word = (word & 1) * 3 | (word & (1 << 23));   // LSION -> LSIRDY (sofort bereit), RMVF
          if (word & (1 << 23)) resetFlags = 0;
        }
        rccRegisters[index] = word;
      }
      onRccWrite?.(registerOffset);
    },
  };
  bus.mapDevice('RCC (GPIO-Takt, Teilmodell)', STM32C031_GPIO.RCC_BASE, STM32C031_GPIO.RCC_SIZE, rcc);

  const stateOf = (p: GpioPort, pin: number): GpioPinState => {
    const mode = p.mode(pin);
    const pull = p.pull(pin);
    return {
      pin,
      mode: mode === 0 ? 'input' : mode === 1 ? 'output' : mode === 2 ? 'af' : 'analog',
      outputType: ((p.otyper >>> pin) & 1) !== 0 ? 'open-drain' : 'push-pull',
      pull: pull === 0 ? 'none' : pull === 1 ? 'up' : pull === 2 ? 'down' : 'reserved',
      odr: ((p.odr >>> pin) & 1) !== 0,
      af: p.af(pin),
      level: p.level(pin),
      driven: p.driven(pin),
      external: ((p.extDriven >>> pin) & 1) !== 0 ? ((p.extValue >>> pin) & 1) !== 0 : null,
    };
  };

  const portA = find('A');
  const LED = STM32C031_GPIO.LED_PIN;

  return {
    get ledOn(): boolean {
      return clockOn(portA) && portA.mode(LED) === 0b01 && ((portA.odr >>> LED) & 1) !== 0;
    },
    get lastEventSeq(): number { return seq; },
    get quietReads(): boolean { return quietReads; },
    set quietReads(v: boolean) { quietReads = !!v; },
    get resetFlags(): number { return resetFlags; },
    set resetFlags(v: number) { resetFlags = v >>> 0; },
    get onRccWrite() { return onRccWrite; },
    set onRccWrite(f) { onRccWrite = f; },
    get onRtcReset() { return onRtcReset; },
    set onRtcReset(f) { onRtcReset = f; },
    standby(pulls): void {
      rccRegisters[RCC_CSR1 >>> 2] = 0;             // der RTC-Bereich ist stromlos
      this.reset();
      for (const p of ports) {
        p.moder = 0;                                // die Weck-Pins lesen den Pegel am Pad, auch wenn der Pin vorher analog war
        const [up, down] = pulls(p.info.name);
        for (let pin = 0; pin < 16; pin++) p.pupdr = (p.pupdr & ~(3 << (2 * pin))) | (((up >>> pin) & 1 ? 1 : (down >>> pin) & 1 ? 2 : 0) << (2 * pin));
        p.pupdr >>>= 0;
      }
      configSeq++;
      recordAll();
    },
    get afOutput() { return afOutput; },
    set afOutput(f) {
      afOutput = f;
      for (const p of ports) p.afOut = f;
      recordAll();
    },
    get configSeq(): number { return configSeq; },
    peripheralOutputChanged(cycle: number): void {
      bus.activity++;
      for (const p of ports) if ((p.moder >>> 1) & ~p.moder & 0x5555_5555) record(p, cycle);   // nur Ports mit einem Pin im AF-Modus (MODER = 10)
    },
    get droppedEvents(): number { return dropped; },
    lostEvents(): Array<{ port: GpioPortName; pin: number; seq: number }> {
      const out: Array<{ port: GpioPortName; pin: number; seq: number }> = [];
      lost.forEach((s, k) => { if (s) out.push({ port: String.fromCharCode(65 + (k >> 4)) as GpioPortName, pin: k & 15, seq: s }); });
      return out;
    },
    eventsSince(afterSeq: number, limit = Infinity): GpioPinEvent[] {
      let lo = 0;
      let hi = events.length;
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (events[mid].seq > afterSeq) hi = mid; else lo = mid + 1;
      }
      return events.slice(lo, Number.isFinite(limit) ? lo + limit : undefined);
    },
    usedPins(): Array<{ port: GpioPortName; pin: number }> {
      const out: Array<{ port: GpioPortName; pin: number }> = [];
      for (const p of ports) {
        const m = usedMask.get(p) ?? 0;
        for (let pin = 0; pin < 16; pin++) if ((m >>> pin) & 1) out.push({ port: p.info.name, pin });
      }
      return out;
    },
    rccRegister(offset: number): number {
      const reg = offset & ~3;
      if (reg === STM32C031_GPIO.RCC_IOPENR) return ioPenr;
      return reg < STM32C031_GPIO.RCC_SIZE ? rccRegisters[reg >>> 2] ?? 0 : 0;
    },
    reset(): void {
      ioPenr = 0;
      rccReset();
      for (const p of ports) p.reset();
      for (const p of ports) usedMask.set(p, 0);
      lastModer.clear();
      configSeq++;
      recordAll();
    },
    ports(): GpioPortState[] {
      return ports.map((p) => ({
        port: p.info.name,
        clockEnabled: clockOn(p),
        pins: Array.from({ length: 16 }, (_, pin) => stateOf(p, pin)),
      }));
    },
    pinState(port: GpioPortName, pin: number): GpioPinState {
      checkPin(pin);
      return stateOf(find(port), pin);
    },
    pinAf(port: GpioPortName, pin: number): number {
      const p = find(port);
      return p.mode(pin) === 0b10 ? p.af(pin) : -1;
    },
    pinLevel(port: GpioPortName, pin: number): boolean {
      checkPin(pin);
      return find(port).level(pin);
    },
    padLevel(port: GpioPortName, pin: number): boolean | null {
      checkPin(pin);
      return find(port).padLevel(pin);
    },
    setExternalLevel(port: GpioPortName, pin: number, level: boolean | null): void {
      checkPin(pin);
      const p = find(port);
      const bit = 1 << pin;
      if (level === null) {
        p.extDriven &= ~bit;
        p.extValue &= ~bit;
      } else {
        p.extDriven |= bit;
        p.extValue = level ? p.extValue | bit : p.extValue & ~bit;
      }
      // Ein Pegelwechsel von außen zählt als Aktivität (seit 0.8.1): Eine Warteschleifen-Runde, in die er fällt,
      // gilt damit nie als „unverändert“ – auch wenn die Firmware den Pin in dieser Runde noch vor dem Wechsel las.
      bus.activity++;
      record(p);
    },
  };
}
