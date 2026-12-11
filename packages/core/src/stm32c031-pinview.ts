/**
 * Pin-Ansicht des STM32C031C6 im Gehäuse LQFP48: verbindet die Gehäuse-Pinbelegung
 * (stm32c031-pins.ts, Datenblatt DS13867) mit dem Zustand des GPIO-Modells.
 * Reine Lesesicht: verändert weder Register noch Emulatorzustand.
 */
import type { GpioPinState, GpioPortName, GpioPortState, PinMode, PinPull, Stm32C031GpioModel } from './stm32c031-gpio.ts';
import { LQFP48_PINS, type PackagePin } from './stm32c031-pins.ts';

export interface PackagePinState {
  /** Pinnummer am Gehäuse (1–48). */
  readonly pin: number;
  /** Portname, z. B. "PA5". */
  readonly name: string;
  readonly mode: PinMode;
  readonly outputType: 'push-pull' | 'open-drain';
  readonly pull: PinPull;
  readonly odr: boolean;
  /** Gewählte Alternativfunktion 0–15 (auch im Nicht-AF-Modus gespeichert). */
  readonly af: number;
  /** Name der gewählten Funktion laut Datenblatt; `null` = keine Funktion zugeordnet. */
  readonly afName: string | null;
  /** Pegel am Pin. */
  readonly level: boolean;
  /** Der Controller treibt den Pin aktiv. */
  readonly driven: boolean;
  /** Ausgang, der gerade HIGH treibt (das, was eine angeschlossene LED sieht). */
  readonly outHigh: boolean;
  /** Takt des zugehörigen Ports (RCC_IOPENR). */
  readonly clockEnabled: boolean;
  /** Ein Pegel von außen ist gesetzt (`true`/`false`) oder nichts angeschlossen (`null`). */
  readonly external: boolean | null;
}

const BY_NAME = new Map<string, PackagePin>(LQFP48_PINS.map((p) => [p.name, p]));

/** Gehäusepin zu einem Portnamen wie "PA5"; `undefined`, wenn der Pin am LQFP48 nicht herausgeführt ist. */
export function packagePin(name: string): PackagePin | undefined {
  return BY_NAME.get(name);
}

/** Hinweise zu Pins mit besonderer Rolle (Datenblatt DS13867, Tabelle 12, Fußnoten). */
const NOTES: Readonly<Record<string, string>> = {
  PA13: 'SWDIO: Nach dem Reset ist der Pin die SWD-Debugleitung, mit aktivem Pull-up.',
  PA14: 'SWCLK und BOOT0: Nach dem Reset ist der Pin die SWD-Taktleitung, mit aktivem Pull-down.',
  PF2: 'NRST: Der Pin ist der Reset-Eingang des Controllers. Der Simulator führt ihn nur als normalen GPIO-Pin.',
  PA11: 'Kann per SYSCFG_CFGR1 stattdessen PA9 tragen (im Simulator nicht modelliert).',
  PA12: 'Kann per SYSCFG_CFGR1 stattdessen PA10 tragen (im Simulator nicht modelliert).',
};

/** Besonderer Hinweis zu einem Pin oder `null`. */
export function pinNote(name: string): string | null {
  return NOTES[name] ?? null;
}

/** Zustand aller 45 GPIO-Pins des LQFP48 in Pinnummern-Reihenfolge. */
export function packagePinStates(gpio: Pick<Stm32C031GpioModel, 'ports'>): PackagePinState[] {
  const ports = new Map<GpioPortName, GpioPortState>(gpio.ports().map((p) => [p.port, p]));
  return LQFP48_PINS.map((p) => {
    const port = ports.get(p.port)!;
    const s: GpioPinState = port.pins[p.bit];
    return {
      pin: p.pin,
      name: p.name,
      mode: s.mode,
      outputType: s.outputType,
      pull: s.pull,
      odr: s.odr,
      af: s.af,
      afName: p.af[s.af] ?? null,
      level: s.level,
      driven: s.driven,
      outHigh: (s.mode === 'output' || s.mode === 'af') && s.driven && s.level,
      clockEnabled: port.clockEnabled,
      external: s.external,
    };
  });
}
