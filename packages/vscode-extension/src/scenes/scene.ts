/**
 * Gemeinsame Schnittstelle der Szenen mit Umwelt-Modell (seit 0.9.0): Bahnübergang (PA11 oder Servo) und
 * Flaschen-Förderband. Der Simulator ruft sie zyklengenau auf; Zeit kommt nur aus dem Zyklenzähler.
 */
import type { CrossingView, SceneIO } from './crossing.ts';
import type { ConveyorView } from './conveyor.ts';
import type { ServoBarrierView } from './servo.ts';
import type { TankView } from './tank.ts';
import type { DuskView } from './dusk.ts';
import type { ServomotorView } from './servomotor.ts';
import type { StepperView } from './stepper.ts';
import type { KeypadView } from './keypad.ts';
import type { RpmView } from './rpm.ts';
import type { RfidView } from './rfid.ts';
import type { ShiftRegView } from './shiftreg.ts';
import type { PcfView } from './pcf8574.ts';
import type { CinemaView } from './cinema.ts';
import type { BottlesView } from './bottles.ts';
import type { AwningView } from './awning.ts';
import type { WeatherView } from './weather.ts';
import type { AufbauView } from './aufbau.ts';
import type { Msg } from '../i18n.ts';

export type { SceneIO };

/** `crossing-servo` (Bahnübergang mit Servo) gibt es noch im Modell und in Tests, aber nicht mehr im Menü. */
export type SceneId = 'crossing' | 'crossing-servo' | 'conveyor' | 'servo' | 'tank' | 'dusk' | 'servomotor' | 'stepper' | 'keypad' | 'rpm' | 'rfid' | 'shiftreg' | 'pcf8574' | 'bottles' | 'awning' | 'weather' | 'cinema' | 'aufbau';
export const SCENE_IDS: readonly SceneId[] = ['crossing', 'crossing-servo', 'conveyor', 'servo', 'tank', 'dusk', 'servomotor', 'stepper', 'keypad', 'rpm', 'rfid', 'shiftreg', 'pcf8574', 'bottles', 'awning', 'weather', 'cinema', 'aufbau'];
export type SceneCmd = 'trainNow' | 'resetScore' | 'nextStep' | 'swapBox' | 'moduleOff' | 'moduleOn';
export type SceneView = CrossingView | ConveyorView | ServoBarrierView | TankView | DuskView | ServomotorView | StepperView | KeypadView | RpmView | RfidView | ShiftRegView | PcfView | BottlesView | AwningView | WeatherView | CinemaView | AufbauView;

export interface SimScene {
  readonly sceneId: SceneId;
  /** Eingänge des Controllers, die die Szene treibt (die Oberfläche kann sie nicht überschreiben) */
  readonly ownedPins: readonly string[];
  /** Ausgänge, deren Flanken die Szene braucht (z. B. "PA1", "PC7") */
  readonly watchPins: readonly string[];
  /** nächstes fälliges eigenes Ereignis (Zyklus) */
  readonly due: number;
  attach(io: SceneIO): void;
  detach(): void;
  reset(): void;
  outputEdge(pin: string, level: boolean, cycle: number): void;
  tick(): void;
  nextEventCycles(): number;
  view(): SceneView;
  /** Einstellwert (Bahnübergang: Zugabstand in s) */
  setOption?(value: number): void;
  command(cmd: SceneCmd): boolean;
  /** Haltewunsch der Szene (seit 0.12.1, Schrittmotor „Nächster Schritt“): Meldung oder null; liest und löscht ihn */
  takePause?(): Msg | null;
  /** Eingabe der Oberfläche (Taster): `level` false = gegen GND gedrückt, null = losgelassen */
  uiInput?(pin: string, level: boolean | null, cycle: number): void;
  /**
   * Analogspannung (V) an einem Pin zum Zyklus `cycle` für den ADC (seit 0.10.0); null = keine Analogquelle.
   * `cycle` kann wenige Zyklen hinter dem aktuellen Stand liegen (Ende der Abtastzeit).
   */
  analogVoltage?(pin: string, cycle: number): number | null;
  /**
   * Seit 0.13.0 (Matrixtastatur): Die Szene will auch Moduswechsel der GPIOs ohne Pegeländerung erfahren
   * (z. B. Analog → Ausgang LOW). Der Simulator prüft dann nach jedem Buszugriff MODER/OTYPER/ODR der Ports
   * und ruft `ioChanged()`, wenn sich etwas geändert hat.
   */
  readonly watchConfig?: boolean;
  ioChanged?(): void;
  /** Einstellwert der Oberfläche (Schieber, Umschalter), wirkt ab Zyklus `cycle` (seit 0.10.0) */
  param?(name: string, value: number, cycle: number): boolean;
}
