/**
 * Lernsituationen: Jede beschreibt nur den Hardware-AUFBAU außerhalb des Controllers
 * (Bauteile und die Port-Pins, an denen sie hängen). Der Controller selbst wird nicht gezeichnet.
 * Die Oberfläche (webview.ts) zeichnet die Bauteile anhand von `type`; neue Situationen
 * brauchen daher nur einen weiteren Eintrag in SCENARIOS.
 */

import { codeT, DEC, getLang, setLang, T, type Lang } from './i18n.ts';
import { CROSSING, TRAIN_T, fmt } from './scenes/crossing.ts';
import { CONVEYOR } from './scenes/conveyor.ts';
import { SERVO } from './scenes/servo.ts';
import { SERVOMOTOR, servoDeg } from './scenes/servomotor.ts';
import { STEPPER } from './scenes/stepper.ts';
import { KEYPAD } from './scenes/keypad.ts';
import { RPM } from './scenes/rpm.ts';
import { CINEMA } from './scenes/cinema.ts';
import { BOTTLES } from './scenes/bottles.ts';
import { AWNING } from './scenes/awning.ts';
import { RFID } from './scenes/rfid.ts';
import { WEATHER } from './scenes/weather.ts';
import { SHIFTREG } from './scenes/shiftreg.ts';
import { PCF } from './scenes/pcf8574.ts';
import { TANK } from './scenes/tank.ts';
import { DUSK } from './scenes/dusk.ts';

/** Digitaler Ausgang des Mikrocontrollers, z. B. "PA5". Muss in SimSnapshot.outputs vorkommen. */
export type SignalName = string;

export interface LedPart {
  type: 'led';
  /** Beschriftung des Bauteils */
  label: string;
  /** Port-Pin am Mikrocontroller, der die LED ansteuert (Anode) */
  signal: SignalName;
  /** Zusatzinfo zum Pin, z. B. Arduino-Bezeichnung */
  pinNote: string;
  /** Leuchtfarbe */
  color: string;
}

/** Eine Lampe der Ampel mit ihrem Port-Pin. */
export interface Lamp {
  label: string;
  signal: SignalName;
  pinNote: string;
  color: string;
}

/** Ampel mit mehreren Lampen (von oben nach unten gezeichnet); jede Lampe hängt an einem eigenen Pin. */
export interface TrafficLightPart {
  type: 'traffic';
  label: string;
  lamps: Lamp[];
}

/** Digitaler Eingang, der von der Oberfläche gesetzt wird (z. B. Kontaktschleife). HIGH = aktiv. */
export interface InputSignal {
  label: string;
  signal: SignalName;
  pinNote: string;
}

/**
 * Straße aus der Vogelperspektive: Ampel (Lampen wie bei 'traffic'), Kontaktschleife im Boden vor der Ampel
 * und ein mit der Maus verschiebbares Auto. Steht das Auto auf der Schleife, liegt `loop.signal` auf HIGH.
 */
export interface RoadLightPart {
  type: 'roadlight';
  label: string;
  lamps: Lamp[];
  loop: InputSignal;
  /** Optionale 7-Segment-Anzeige (eine Stelle, gemeinsame Kathode: Segment leuchtet bei HIGH) */
  display?: SevenSegmentDisplay;
}

/** Eine 7-Segment-Stelle; `segments` in der Reihenfolge a, b, c, d, e, f, g (a = Bit 0 … g = Bit 6 des Portwerts). */
export interface SevenSegmentDisplay {
  label: string;
  segments: Lamp[];
}

/**
 * Besucherzähler am Museumseingang: Zähl-Taster und Reset-Taster (gegen Masse geschaltet, gedrückt = LOW,
 * mechanisch prellend), 7-Segment-Anzeige und zwei Lampen („frei“/„voll“). Zeigt außerdem ein Mini-Oszilloskop
 * mit der letzten Flanke des Zähl-Tasters, damit das Prellen sichtbar wird.
 */
export interface CounterPart {
  type: 'counter';
  label: string;
  /** Zähl-Taster (Eingang, gedrückt = LOW) */
  button: InputSignal;
  /** Reset-Taster (Eingang, gedrückt = LOW) */
  reset: InputSignal;
  /** Lampen: zuerst „frei“, dann „voll“ */
  lamps: Lamp[];
  display: SevenSegmentDisplay;
  /** Voreingestellte Prelldauer der Taster in ms (0 = aus) */
  bounceMs: number;
}

/**
 * Bahnübergang mit Zug: Gleis waagrecht, Straße senkrecht, Andreaskreuze mit zwei Lampen, Schranke,
 * Gleiskontakte und Autos. Das Umwelt-Modell rechnet der Simulator (scenes/crossing.ts, Nachricht `scene`).
 */
export interface CrossingPart {
  type: 'crossing';
  label: string;
  /** Lampen links/rechts am Andreaskreuz */
  lamps: [Lamp, Lamp];
  /** Schrankenantrieb (HIGH = senken) */
  barrier: InputSignal;
  contactOn: InputSignal;
  contactOff: InputSignal;
  endDown: InputSignal;
  endUp: InputSignal;
  /** Variante Servo-Schranke (seit 0.9.0): Servo-Steuersignal statt `barrier` (Szene `crossing-servo`) */
  servo?: InputSignal;
}

/**
 * Flaschen-Förderband (seit 0.9.0): Motor an einem PWM-Pin, Lampe „Band läuft“, vier Taster gegen GND
 * (gedrückt = LOW). Das Umwelt-Modell rechnet der Simulator (scenes/conveyor.ts, Szene `conveyor`).
 */
export interface ConveyorPart {
  type: 'conveyor';
  label: string;
  motor: InputSignal;
  lamp: Lamp;
  start: InputSignal;
  stop: InputSignal;
  faster: InputSignal;
  slower: InputSignal;
}

/** Schranke mit Servo (seit 0.9.0, schlicht): nur Schrankenbaum und Servo am PWM-Pin (Szene `servo`). */
export interface ServoPart {
  type: 'servo';
  label: string;
  servo: InputSignal;
}

/** Servomotor (seit 0.11.0): Außenansicht, Innenansicht und Funktionsweise eines Modellbau-Servos (Szene `servomotor`). */
export interface ServomotorPart {
  type: 'servomotor';
  label: string;
  servo: InputSignal;
}

/** Schrittmotor mit H-Brücke (seit 0.11.0): vier GPIOs IN1 … IN4 an einem Treiber mit zwei H-Brücken (Szene `stepper`). */
export interface StepperPart {
  type: 'stepper';
  label: string;
  in1: InputSignal;
  in2: InputSignal;
  in3: InputSignal;
  in4: InputSignal;
}

/** Codeschloss mit Matrixtastatur (seit 0.13.0): 4×4-Tastatur an 8 GPIOs, LEDs und Türöffner (Szene `keypad`). */
export interface KeypadPart {
  type: 'keypad';
  label: string;
}

/** Flaschen-Förderband mit Zähler (seit 0.15.0): START, Lichtschranke, Drehgeber, DIP-Schalter, Motor, Warnleuchte, 7-Segment (Szene `bottles`). */
export interface BottlesPart {
  type: 'bottles';
  label: string;
}

/** Markise mit Windwächter (Entwurf): TASTER, ENDSCHALTER, Anemometer (Capture), DIP-Schalter, Motor, Warnleuchte, 7-Segment (Szene `awning`). */
export interface AwningPart {
  type: 'awning';
  label: string;
}

/** Drehzahlmessung mit Capture-Compare (seit 0.13.0): Lochscheibe, Gabellichtschranke an TIM3_CH1 (Szene `rpm`). */
export interface RpmPart {
  type: 'rpm';
  label: string;
}

/** Wetterstation mit MQTT (Entwurf): vier Sensoren, WLAN-Modul an USART1, Broker und zwei Clients (Szene `weather`). */
export interface WeatherPart {
  type: 'weather';
  label: string;
}

/** Zutritt mit RFID-Karte (seit 0.13.0): RFID-Leser ID-12LA an USART1_RX, LEDs, Türöffner (Szene `rfid`). */
export interface RfidPart {
  type: 'rfid';
  label: string;
}

/** Meldeleuchten mit Schieberegister (seit 0.13.0): 74HC595 an SPI1, 8 Leuchten, 2 Taster (Szene `shiftreg`). */
export interface ShiftRegPart {
  type: 'shiftreg';
  label: string;
}

/** Ampel über I2C-Portexpander (seit 0.13.0): PCF8574 an I2C1, Ampel an P0–P2, Taster an P7 (Szene `pcf8574`). */
export interface PcfPart {
  type: 'pcf8574';
  label: string;
}

/** Analoger Eingang (seit 0.10.0): Pin mit ADC-Kanal, z. B. PA0 = ADC_IN0 */
export interface AnalogSignal extends InputSignal {
  channel: string;
}

/** Wassertank mit Füllstandssensor (seit 0.10.0): Sensor am ADC, Pumpe an einem Ausgang (Szene `tank`). */
export interface TankPart {
  type: 'tank';
  label: string;
  sensor: AnalogSignal;
  pump: InputSignal;
}

/** Dämmerungsschalter (seit 0.10.0): Lichtsensor am ADC, Straßenlampe an einem Ausgang (Szene `dusk`). */
export interface DuskPart {
  type: 'dusk';
  label: string;
  sensor: AnalogSignal;
  lamp: Lamp;
}

/** Kinosaal mit dimmbarem Licht (seit 0.33.0): zwei Taster, D/A-Wandler mit Dimmer (Szene `cinema`). */
export interface CinemaPart {
  type: 'cinema';
  label: string;
}

export type Part = LedPart | TrafficLightPart | RoadLightPart | CounterPart | CrossingPart | ConveyorPart | ServoPart | ServomotorPart | StepperPart | KeypadPart | RpmPart | BottlesPart | AwningPart | WeatherPart | RfidPart | ShiftRegPart | PcfPart | TankPart | DuskPart | CinemaPart;

/** Zeile der Pin-Tabelle in der Beschreibung */
export interface InfoIo { pin: string; arduino: string; dir: 'in' | 'out'; meaning: string; level: string }

/**
 * Sichtbare Beschreibung der UMWELT (Ein-/Ausgänge und Zeitverhalten der Objekte) – nie, was die
 * Firmware tun soll. Wird unter „Sketch → Lernsituation“ unter der Zeichnung aufklappbar angezeigt.
 */
export interface ScenarioInfo {
  io: InfoIo[];
  timing: Array<{ object: string; text: string }>;
  /** Tabelle mit Zeitpunkten (z. B. des Zuges) */
  table?: { caption: string; head: string[]; rows: string[][] };
  /** weitere Tabellen (seit 0.18.0, z. B. Halbschritt-Folge) */
  tables?: Array<{ caption: string; head: string[]; rows: string[][] }>;
  /** kurzer Beispielcode (seit 0.18.0), STM32duino */
  code?: { caption: string; text: string };
  /** kleines Zeitdiagramm (nur Signale der Umwelt), Zeiten in s */
  diagram?: {
    caption: string;
    tMax: number;
    rows: Array<{ label: string; hi?: Array<[number, number]>; line?: Array<[number, number]>; max?: number; unit?: string }>;
    marks: number[];
  };
  /** Prüftabelle (seit 0.9.0 nicht mehr angezeigt: Auswertung auf Wunsch des Nutzers aus der Oberfläche entfernt) */
  checks?: Array<{ id: string; part: string; text: string }>;
  /** Hinweise unter der Beschreibung */
  notes?: string[];
}

export interface Scenario {
  id: string;
  /** Gruppe im Menü, z. B. \"GPIOs\" */
  group: string;
  title: string;
  /** Optionaler Erklärtext; bewusst leer, damit nichts zum Ablauf der Firmware behauptet wird. */
  description: string;
  parts: Part[];
  /** Optionale Beschreibung der Ein-/Ausgänge und des Zeitverhaltens (nur Umwelt) */
  info?: ScenarioInfo;
}

const s1 = (x: number): string => fmt(x, 1);

/** Beschreibung des Bahnübergangs – alle Zahlen aus den Konstanten des Szenen-Modells. */
export function crossingInfo(servo = false): ScenarioInfo {
  const Z = TRAIN_T;
  const P = CROSSING.pins;
  const S = CROSSING.servo;
  const barrierIo: InfoIo = servo
    ? { pin: S.pin, arduino: S.arduino, dir: 'out', meaning: T('Steuersignal des Servos der Schranke (der Pin kann {0} ausgeben)', S.channel), level: T('Pulse, 1,0 ms = oben (0°), 2,0 ms = unten (90°)') }
    : { pin: P.barrier, arduino: 'A4', dir: 'out', meaning: T('Schrankenantrieb|Tabelle'), level: T('HIGH = senken, LOW = heben') };
  const barrierText = servo
    ? T('folgt dem Servo an {0}: Pulsbreite {1} ms = oben (0°), {2} ms = unten (90°), dazwischen gleichmäßig (1,5 ms = 45°); kürzere oder längere Pulse begrenzt der Servo auf 0° bzw. 90°. Pulse unter {3} ms oder über {4} ms erkennt er nicht. Ein neuer Winkel gilt ab dem Ende des Pulses; die Schranke fährt gleichmäßig 90° in {5} s dorthin. Ein üblicher Modellbau-Servo erwartet einen Puls alle 20 ms (50 Hz). Kommen keine Pulse mehr, bleibt die Schranke stehen. {6} ist genau dann HIGH, wenn sie ganz unten ist (90°), {7} genau dann, wenn sie ganz oben ist (0°). Beide Schrankenbäume bewegen sich gemeinsam.', S.pin, fmt(S.upMs, 1), fmt(S.downMs, 1), fmt(S.acceptMinMs, 1), fmt(S.acceptMaxMs, 1), s1(S.moveS), P.endDown, P.endUp)
    : T('folgt {0}: HIGH bewegt sie nach unten, LOW nach oben, gleichmäßig 90° in {1} s. Ein Richtungswechsel wirkt sofort, auch auf halbem Weg. {2} ist genau dann HIGH, wenn sie ganz unten ist (90°), {3} genau dann, wenn sie ganz oben ist (0°). Beide Schrankenbäume bewegen sich gemeinsam.', P.barrier, s1(CROSSING.barrierS), P.endDown, P.endUp);
  return {
    io: [
      { pin: P.lampL, arduino: 'A1', dir: 'out', meaning: T('rote Lampe links am Andreaskreuz'), level: T('HIGH = an') },
      { pin: P.lampR, arduino: 'D12', dir: 'out', meaning: T('rote Lampe rechts am Andreaskreuz'), level: T('HIGH = an') },
      barrierIo,
      { pin: P.contactOn, arduino: 'D11', dir: 'in', meaning: T('Einschaltkontakt E (vor dem Übergang)'), level: T('HIGH, solange der Zug über dem Kontakt ist') },
      { pin: P.contactOff, arduino: 'A0', dir: 'in', meaning: T('Ausschaltkontakt A (hinter dem Übergang)'), level: T('HIGH, solange der Zug über dem Kontakt ist') },
      { pin: P.endDown, arduino: 'A2', dir: 'in', meaning: T('Endlage „Schranke unten“'), level: T('HIGH = ganz geschlossen') },
      { pin: P.endUp, arduino: 'A3', dir: 'in', meaning: T('Endlage „Schranke oben“'), level: T('HIGH = ganz offen') },
    ],
    timing: [
      { object: T('Eingänge'), text: T('Die Anlage treibt alle vier Eingänge ab dem Reset aktiv HIGH oder LOW. Pull-up oder Pull-down sind nicht nötig, pinMode(x, INPUT) genügt. Die Kontakte prellen nicht. Nach dem Reset ist die Schranke oben (PB1 = HIGH, PA4 = LOW), PA7 und PA0 sind LOW.') },
      { object: T('Zug'), text: T('fährt immer von links nach rechts, gleichmäßig mit {0} m/s ({1} km/h). Länge {2} m (Lok und zwei Wagen). Er wartet nie auf die Schranke und hält nie an. Die Zeiten in der Tabelle gelten ab dem Erscheinen der Zugspitze am linken Bildrand.', CROSSING.speed, CROSSING.speed * 3.6, CROSSING.length) },
      { object: T('Zugfolge'), text: T('Der erste Zug erscheint {0} s nach Reset bzw. Start, danach alle {1} s (Start zu Start, einstellbar {2} s). „Nächster Zug jetzt“ geht nur, wenn kein Zug im Bild ist; der nächste automatische Zug kommt dann einen vollen Abstand später.', s1(CROSSING.firstS), CROSSING.defaultIntervalS, CROSSING.intervals.join(' / ')) },
      { object: T('Gleiskontakte'), text: T('{0} ist HIGH von {1} bis {2} s, {3} von {4} bis {5} s nach dem Erscheinen des Zuges, sonst LOW.', P.contactOn, s1(Z.onRise), s1(Z.onFall), P.contactOff, s1(Z.offRise), s1(Z.offFall)) },
      { object: T('Schranke'), text: barrierText },
      { object: T('Lampen'), text: T('zeigen {0} (links) und {1} (rechts) ohne Verzögerung an. Beide Andreaskreuze zeigen dieselben zwei Lampen.', P.lampL, P.lampR) },
      { object: T('Autos'), text: T('Alle {0} s kommt abwechselnd von oben und von unten ein Auto; das Überqueren dauert {1} s. Ein Auto hält vor dem Übergang, solange eine Lampe leuchtet (oder vor weniger als {2} s geleuchtet hat) oder die Schranke nicht ganz oben ist (mehr als {3}°). Ein Auto auf dem Übergang fährt immer zu Ende. Je Richtung warten höchstens {4} Autos. Die Wartezeit wird zusammengezählt.', CROSSING.carEveryS, s1(CROSSING.carCrossS), fmt(CROSSING.carLampHoldS, 2), CROSSING.carBarrierMaxDeg, CROSSING.carQueueMax) },
    ],
    table: {
      caption: T('Zeitpunkte des Zuges (ab Erscheinen am linken Bildrand)'),
      head: [T('Ort'), T('Lage'), T('Zugspitze erreicht ihn'), T('Zugende verlässt ihn')],
      rows: [
        [T('Einschaltkontakt E (PA7)'), `${CROSSING.contactOnM} m`, `${s1(Z.onRise)} s`, `${s1(Z.onFall)} s`],
        [T('Übergang (Straße {0} m breit)', CROSSING.roadToM - CROSSING.roadFromM), `${CROSSING.roadFromM} … ${CROSSING.roadToM} m`, `${s1(Z.roadEnter)} s`, `${s1(Z.roadLeave)} s`],
        [T('Ausschaltkontakt A (PA0)'), `${CROSSING.contactOffM} m`, `${s1(Z.offRise)} s`, `${s1(Z.offFall)} s`],
        [T('rechter Bildrand'), `${CROSSING.rightM} m`, `${s1(Z.frontRight)} s`, T('{0} s (Zug ganz weg)', s1(Z.gone))],
      ],
    },
    diagram: {
      caption: T('Zeitdiagramm der Umwelt für einen Zug (ohne Lampen und Schranke – die steuert die Firmware)'),
      tMax: 30,
      rows: [
        { label: T('Zugspitze'), line: [[0, 0], [Z.frontRight, CROSSING.rightM]], max: CROSSING.rightM, unit: 'm' },
        { label: T('Zug im Bild'), hi: [[0, Z.gone]] },
        { label: 'PA7 (E)', hi: [[Z.onRise, Z.onFall]] },
        { label: 'PA0 (A)', hi: [[Z.offRise, Z.offFall]] },
        { label: T('Übergang besetzt'), hi: [[Z.roadEnter, Z.roadLeave]] },
      ],
      marks: [Z.onRise, Z.onFall, Z.roadEnter, Z.offRise, Z.roadLeave, Z.offFall, Z.gone, Z.evalAt],
    },
  };
}

/** Halbschritt-Folge IN1 … IN4 (seit 0.18.0, auch im Handbuch) */
export const HALFSTEP: ReadonlyArray<readonly [number, number, number, number]> = [[1, 0, 0, 0], [1, 0, 1, 0], [0, 0, 1, 0], [0, 1, 1, 0], [0, 1, 0, 0], [0, 1, 0, 1], [0, 0, 0, 1], [1, 0, 0, 1]];
/** Beispielcode Halbschritt – gebaut mit PlatformIO + Core 3.1.0 und in Machinula geprüft (test/stepper-halfstep.test.ts) */
export const HALFSTEP_CODE = `const uint32_t IN1 = D3;    // PB3
const uint32_t IN2 = D5;    // PB4
const uint32_t IN3 = D6;    // PB5
const uint32_t IN4 = D10;   // PB0

// Halbschritt-Folge: je Zeile IN1, IN2, IN3, IN4
const int HALB[8][4] = {
  {1, 0, 0, 0},   // A+       0°
  {1, 0, 1, 0},   // A+ B+   45°
  {0, 0, 1, 0},   // B+      90°
  {0, 1, 1, 0},   // A- B+  135°
  {0, 1, 0, 0},   // A-     180°
  {0, 1, 0, 1},   // A- B-  225°
  {0, 0, 0, 1},   // B-     270°
  {1, 0, 0, 1},   // A+ B-  315°
};
int nummer = 0;

void setup() {
  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT);
  pinMode(IN4, OUTPUT);
}

void loop() {
  digitalWrite(IN1, HALB[nummer][0]);
  digitalWrite(IN2, HALB[nummer][1]);
  digitalWrite(IN3, HALB[nummer][2]);
  digitalWrite(IN4, HALB[nummer][3]);
  nummer = (nummer + 1) % 8;    // vorwärts; rückwärts: (nummer + 7) % 8
  delay(500);
}
`;

/** Beschreibung des Schrittmotors – alle Zahlen aus den Konstanten des Szenen-Modells. */
export function stepperInfo(): ScenarioInfo {
  const S = STEPPER;
  const io = (n: 'IN1' | 'IN2' | 'IN3' | 'IN4', br: string): InfoIo => ({ pin: S.pins[n], arduino: S.arduino[n], dir: 'out', meaning: T('{0} des Treibers ({1})', n, br), level: T('HIGH = oberer Transistor leitet, LOW = unterer') });
  return {
    io: [io('IN1', T('H-Brücke A, linke Seite')), io('IN2', T('H-Brücke A, rechte Seite')), io('IN3', T('H-Brücke B, linke Seite')), io('IN4', T('H-Brücke B, rechte Seite'))],
    timing: [
      { object: T('Treiber'), text: T('Zwei H-Brücken wie beim L298N-Modul (ENA und ENB fest an). Jeder Eingang schaltet eine Seite einer Brücke: HIGH → der obere Transistor leitet, LOW → der untere. Strom fließt nur, wenn die beiden Eingänge einer Brücke verschieden sind: IN1 = HIGH, IN2 = LOW → Strom durch Spule A in Plus-Richtung, IN1 = LOW, IN2 = HIGH → in Minus-Richtung. Sind beide gleich (LOW/LOW oder HIGH/HIGH), ist die Spule kurzgeschlossen und bekommt keinen Strom. Brücke B mit IN3/IN4 entsprechend für Spule B. Die Transistoren sind vereinfacht als MOSFET gezeichnet (im L298N stecken Bipolartransistoren, das Prinzip ist dasselbe); der Kreis am Gate des unteren Transistors bedeutet „invertierter Eingang“.') },
      { object: T('Motor'), text: T('Vereinfachter Schrittmotor mit zwei Spulen und einem Dauermagneten als Rotor: {0} Vollschritte je Umdrehung ({1}° je Schritt). Spule A in Plus-Richtung zieht den Nordpol des Rotors nach oben (0°), Spule B in Plus-Richtung nach rechts (90°), A minus nach unten (180°), B minus nach links (270°). Sind beide Spulen bestromt, stellt sich der Rotor dazwischen (Halbschritt, 45°).', S.stepsPerRev, 360 / S.stepsPerRev) },
      { object: T('Rotor'), text: T('Der Rotor dreht 90° in {0} ms auf dem kürzesten Weg zur neuen Stellung und bleibt dort. Ohne Strom bleibt er stehen. Kommen die Schritte schneller, als der Rotor folgen kann, verliert er Schritte (er pendelt oder bleibt hängen). Steht das Feld genau gegenüber, bewegt er sich nicht.', S.moveMs) },
      { object: T('Hinweis'), text: T('Übliche Schrittmotoren haben {0} Schritte je Umdrehung ({1}°); das Prinzip ist dasselbe.', S.realStepsPerRev, fmt(360 / S.realStepsPerRev, 1)) },
    ],
    table: {
      caption: T('Vollschritt-Folge (je eine Spule bestromt)'),
      head: [T('Schritt'), 'IN1', 'IN2', 'IN3', 'IN4', T('Strom'), T('Rotor (Nordpol)')],
      rows: [['1', '1', '0', '0', '0', 'A+', T('0° (oben)')], ['2', '0', '0', '1', '0', 'B+', T('90° (rechts)')], ['3', '0', '1', '0', '0', 'A−', T('180° (unten)')], ['4', '0', '0', '0', '1', 'B−', T('270° (links)')]],
    },
    // seit 0.18.0: Halbschritt – wie man ihn programmiert
    tables: [{
      caption: T('Halbschritt-Folge (8 Zustände: zwischen zwei Vollschritten beide Spulen bestromt)'),
      head: [T('Zustand'), 'IN1', 'IN2', 'IN3', 'IN4', T('Strom'), T('Rotor (Nordpol)')],
      rows: HALFSTEP.map((r, i) => [String(i), ...r.map(String), ['A+', 'A+ B+', 'B+', 'A− B+', 'A−', 'A− B−', 'B−', 'A+ B−'][i], `${i * 45}°`]),
    }, {
      caption: T('Vollschritt und Halbschritt im Vergleich'),
      head: ['', T('Vollschritt'), T('Halbschritt')],
      rows: [[T('Zustände je Folge'), '4', '8'], [T('Schrittwinkel (dieser Motor)'), `${360 / S.stepsPerRev}°`, `${360 / S.stepsPerRev / 2}°`],
        [T('Schrittwinkel (üblicher Motor, {0} Schritte)', S.realStepsPerRev), `${fmt(360 / S.realStepsPerRev, 1)}°`, `${fmt(360 / S.realStepsPerRev / 2, 1)}°`],
        [T('bestromte Spulen'), T('immer eine'), T('abwechselnd eine und zwei')], [T('Lauf'), T('gröber'), T('feiner und ruhiger')], [T('für eine Umdrehung'), T('{0} Schritte', S.stepsPerRev), T('{0} Schritte', S.stepsPerRev * 2)]],
    }],
    code: {
      caption: T('Halbschritt programmieren: die 8 Zustände in einer Tabelle, ein Zähler läuft 0 … 7 (rückwärts: nummer = (nummer + 7) % 8)'),
      text: codeT(HALFSTEP_CODE),
    },
  };
}

/** Beschreibung des Codeschlosses – Pins und Zeiten aus den Konstanten des Szenen-Modells. */
export function keypadInfo(): ScenarioInfo {
  const K = KEYPAD;
  const io: InfoIo[] = [
    ...K.rows.map((p, i): InfoIo => ({ pin: p, arduino: K.rowsArduino[i], dir: 'in', meaning: T('Zeile R{0} der Tastatur (Tasten {1})', i + 1, K.keys.slice(i * 4, i * 4 + 4).join(' ')), level: T('Eingang mit externem Pull-up (10 kΩ nach 3,3 V): 1 = keine Verbindung, 0 = Verbindung zu einer Spalte auf LOW') })),
    ...K.cols.map((p, i): InfoIo => ({ pin: p, arduino: K.colsArduino[i], dir: 'out', meaning: T('Spalte C{0} der Tastatur (Tasten {1})', i + 1, [0, 1, 2, 3].map((r) => K.keys[r * 4 + i]).join(' ')), level: T('zum Abfragen kurz Ausgang LOW, sonst Eingang') })),
    { pin: K.green, arduino: K.greenArduino, dir: 'out', meaning: T('LED grün an der Tür'), level: T('HIGH = leuchtet') },
    { pin: K.red, arduino: K.redArduino, dir: 'out', meaning: T('LED rot an der Tür'), level: T('HIGH = leuchtet') },
    { pin: K.door, arduino: K.doorArduino, dir: 'out', meaning: T('Türöffner (Magnet im Schloss)'), level: T('HIGH = Tür entriegelt') },
  ];
  return {
    io,
    timing: [
      { object: T('Tastatur'), text: T('Folientastatur mit 16 Tasten (Parallax 4x4 Matrix Membrane Keypad #27899). Die Tasten sind in 4 Zeilen und 4 Spalten verdrahtet: Jede Taste verbindet beim Drücken genau eine Zeilenleitung mit einer Spaltenleitung. So reichen 8 Leitungen für 16 Tasten. Dioden gibt es keine.') },
      { object: T('Pull-up-Widerstände'), text: T('Jede Zeile R1–R4 hat einen Widerstand mit 10 kΩ nach 3,3 V. Er hält die Zeile auf 1, solange keine Taste sie mit einer Spalte auf LOW verbindet. Ohne ihn wäre ein Eingang ohne Verbindung offen: Er „schwebt“, fängt Störungen ein und liest zufällig 0 oder 1 – die Abfrage fände Tasten, die niemand drückt. Der STM32 hat zwar eingebaute Pull-ups (pinMode(…, INPUT_PULLUP)), doch die Bibliothek Keypad.h schaltet sie mit dem aktuellen STM32-Kern (3.x) nicht ein: Sie ersetzt pinMode() durch eine eigene Nachbildung, die bei INPUT_PULLUP nur „Eingang“ einstellt. Deshalb braucht der Aufbau eigene Widerstände. 10 kΩ sind ein üblicher Wert: klein genug, dass Störungen die Zeile nicht umkippen, groß genug, dass bei gedrückter Taste nur 0,33 mA fließen. Dieselbe Nachbildung setzt jeden Ausgang beim pinMode(…, OUTPUT) zuerst auf HIGH – Ausgänge danach mit digitalWrite(…, LOW) ausschalten. Wer die Tastatur selbst abfragt (ohne Keypad.h), bekommt mit INPUT_PULLUP den eingebauten Pull-up; die externen Widerstände schaden dann nicht.') },
      { object: T('Abfragen'), text: T('Der Controller legt nacheinander je eine Spalte auf LOW (die anderen Spalten sind Eingänge) und liest die 4 Zeilen. Die Zeilen haben je einen externen Pull-up-Widerstand (10 kΩ nach 3,3 V) und lesen deshalb 1. Ist in der Spalte mit LOW eine Taste gedrückt, zieht sie ihre Zeile auf 0. Aus Spalte und Zeile ergibt sich die Taste. Die Bibliothek Keypad.h macht das genauso.') },
      { object: T('Bedienung'), text: T('Tasten mit der Maus drücken (gedrückt halten = Taste gedrückt). Auch ein ganz kurzer Klick hält die Taste mindestens {0} ms. Mit „Tasten prellen“ öffnet und schließt der Kontakt beim Drücken und Loslassen einige Male innerhalb von {1} ms – wie bei einer echten Taste.', K.minHoldMs, K.bounceMs) },
      { object: T('Tür'), text: T('Solange der Türöffner angesteuert wird, ist die Tür entriegelt und steht einen Spalt offen. Die grüne und die rote LED sitzen über der Tastatur.') },
      { object: T('Datenblatt'), text: T('Parallax: „4x4 Matrix Membrane Keypad (#27899)“, Seite 2 „How it Works“ (Prinzip und Belegung des Steckers). Download auf der Produktseite parallax.com/product/27899.') },
    ],
    table: {
      caption: T('Tastenfeld (Zeile × Spalte)'),
      head: ['', 'C1 ' + K.colsArduino[0], 'C2 ' + K.colsArduino[1], 'C3 ' + K.colsArduino[2], 'C4 ' + K.colsArduino[3]],
      rows: [0, 1, 2, 3].map((r) => ['R' + (r + 1) + ' ' + K.rowsArduino[r], ...K.keys.slice(r * 4, r * 4 + 4)]),
    },
    notes: [T('Werden drei Tasten in einem Rechteck gedrückt (z. B. 1, 2 und 4), erkennt die Abfrage auch die vierte Ecke (5) – eine „Geistertaste“, weil die Folie keine Dioden hat.')],
  };
}

/** Beschreibung der Drehzahlmessung – Zahlen aus den Konstanten des Szenen-Modells. */
export function rpmInfo(): ScenarioInfo {
  const R = RPM;
  return {
    io: [{ pin: R.pin, arduino: R.arduino, dir: 'in', meaning: T('Gabellichtschranke an der Lochscheibe (der Pin kann {0} als Eingang nutzen)', R.channel), level: T('HIGH, solange das Loch im Lichtstrahl ist, sonst LOW') }],
    timing: [
      { object: T('Motor'), text: T('Ein Motor dreht eine Scheibe mit genau einem Loch ({0}° breit). Die Drehzahl stellt der Schieber ein (0 … {1} 1/min). Pro Umdrehung kommt das Loch einmal durch die Lichtschranke.', R.holeDeg, R.maxRpm) },
      { object: T('Lichtschranke'), text: T('Gabellichtschranke Omron EE-SX672: Sender und Empfänger stehen sich in einer Gabel gegenüber, die Scheibe läuft dazwischen. Der Ausgang ist ein NPN-Transistor mit offenem Kollektor; ein Pull-up-Widerstand auf 3,3 V macht daraus ein Logiksignal. Betriebsart „Dunkel-EIN“: Ist der Strahl unterbrochen, schaltet der Transistor durch → LOW. Steht das Loch im Strahl, sperrt er → HIGH. Also ein kurzer HIGH-Puls je Umdrehung; die steigende Flanke kommt, wenn das Loch in den Strahl läuft.') },
      { object: T('Capture-Compare'), text: T('Der Timer TIM3 zählt mit seinem Takt hoch. Bei jeder steigenden Flanke an Kanal 1 hält er den aktuellen Zählerstand im Register CCR1 fest und löst einen Interrupt aus. Die Differenz Δ zweier aufeinanderfolgender CCR1-Werte ist die Zeit für eine Umdrehung in Zählschritten. Mit Vorteiler {0} zählt TIM3 mit 48 MHz / {1} = 10 kHz, also 0,1 ms je Schritt: T = Δ · 0,1 ms, n = 60 s / T.', R.sketchPsc, R.sketchPsc) },
      { object: T('Datenblatt'), text: T('Omron „EE-SX47/67 Slot-type Photomicrosensor“: Abschnitte „Output circuit“ (Ausgangsschaltung) und „Timing chart“ (Hell-/Dunkel-EIN). Download auf omron.com (Suche „EE-SX672“).') },
    ],
    table: {
      caption: T('Beispiele (1 Zählschritt = 0,1 ms)'),
      head: [T('Drehzahl'), T('Zeit je Umdrehung T'), T('Δ (Zählschritte)')],
      rows: [[300, 200, 2000], [600, 100, 1000], [1500, 40, 400], [3000, 20, 200]].map((r) => [T('{0} 1/min', r[0]), r[1] + ' ms', String(r[2])]),
    },
    notes: [T('Bei sehr langsamer Drehung kann der 16-Bit-Zähler zwischen zwei Flanken überlaufen (nach 65536 Schritten = 6,55 s). Dann ist CCR1 neu kleiner als CCR1 alt.')],
  };
}

/** Beschreibung des Flaschen-Förderbands mit Zähler – Zahlen aus den Konstanten des Szenen-Modells. */
export function bottlesInfo(): ScenarioInfo {
  const B = BOTTLES;
  const v = (n: number) => (n / 60) * Math.PI * B.rollerD;
  const segs = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  return {
    io: [
      { pin: B.start.pin, arduino: B.start.arduino, dir: 'in', meaning: T('Taster START gegen GND (prellt, abschaltbar)'), level: T('gedrückt = LOW; losgelassen offen – braucht einen Pull-up') },
      { pin: B.ls.pin, arduino: B.ls.arduino, dir: 'in', meaning: T('LICHTSCHRANKE vor dem Bandende (offener Kollektor, prellfrei)'), level: T('Flasche im Strahl = LOW; sonst offen – braucht einen Pull-up') },
      { pin: B.enc.pin, arduino: B.enc.arduino, dir: 'in', meaning: T('DREHGEBER an der Antriebswalze, {0} Impulse je Umdrehung (der Pin kann {1} als Eingang nutzen)', B.slots, B.enc.channel), level: T('Rechteck: ein Drittel jeder Teilung HIGH') },
      ...B.dip.map((pin, i) => ({ pin, arduino: 'CN7 (morpho)', dir: 'in' as const, meaning: T('DIP-Schalter SOLLMENGE, Wertigkeit {0}', 1 << i), level: T('ein = HIGH (gegen 3,3 V); aus offen – braucht einen Pull-down') })),
      { pin: B.motor.pin, arduino: B.motor.arduino, dir: 'out', meaning: T('MOTOR des Förderbands'), level: T('HIGH = Band läuft') },
      { pin: B.warn.pin, arduino: B.warn.arduino, dir: 'out', meaning: T('WARNLEUCHTE'), level: T('HIGH = an') },
      ...B.seg.map((pin, i) => ({ pin, arduino: 'Port B', dir: 'out' as const, meaning: T('7-Segment-ANZEIGE, Segment {0} (gemeinsame Kathode)', segs[i]), level: T('HIGH = Segment leuchtet') })),
    ],
    timing: [
      { object: T('Band'), text: T('Die Antriebswalze (Ø {0} mm) dreht, solange {1} HIGH ist, mit der eingestellten Drehzahl ({2} 1/min, voreingestellt {3} 1/min). Das Band läuft dann mit {4} m/s (bei {5} 1/min). Nach dem Einschalten braucht es {6} s, bis es die volle Geschwindigkeit hat. Wird {7} LOW, läuft es aus und steht nach {8} cm Bandweg.', B.rollerD * 1000, B.motor.pin, B.rpmChoices.join(' / '), B.rpm, fmt(v(B.rpm), 2), B.rpm, fmt(B.upS, 1), B.motor.pin, B.brakeM * 100) },
      { object: T('Flaschen'), text: T('Die Zuführung stellt alle {0} m Bandweg eine Flasche (Ø {1} mm) auf das Band. Am Bandende ({2} m, Mitte der Antriebswalze) fällt sie in die Kiste. Mit „Kiste wechseln“ wird eine leere Kiste hingestellt.', fmt(B.gapM, 1), B.bottleD * 1000, fmt(B.bandM, 1)) },
      { object: T('Lichtschranke'), text: T('Sie sitzt kurz vor dem Bandende, {0} m hinter dem Bandanfang. Solange eine Flasche im Strahl steht (bei {1} 1/min etwa {2} ms), schaltet der Ausgangstransistor nach GND → LOW. Sonst ist der Ausgang offen. Hält das Band an, sobald eine Flasche den Strahl erreicht, fällt diese im Auslauf noch in die Kiste; die nächste erreicht die Lichtschranke nicht.', fmt(B.lsAt, 2), B.rpm, fmt((B.bottleD / v(B.rpm)) * 1000, 0)) },
      { object: T('Drehgeber'), text: T('Eine Schlitzscheibe auf der Walze mit {0} Teilungen: {1} Impulse je Umdrehung. Bei {2} 1/min sind das {3} Hz, die Periodendauer ist {4} ms. Im Hochlauf und im Auslauf sind die Impulse langsamer.', B.slots, B.slots, B.rpm, B.rpm / 60 * B.slots, fmt(60000 / (B.rpm * B.slots), 1)) },
      { object: T('Taster START'), text: T('Ein Kontakt gegen GND. Ist „START prellt“ eingeschaltet, öffnet und schließt er beim Drücken und beim Loslassen einige Male innerhalb von {0} ms. Ein Druck dauert mindestens {1} ms.', B.bounceMs, B.minHoldMs) },
      { object: T('DIP-Schalter'), text: T('Vier Schalter gegen 3,3 V, als Dualzahl gelesen (PD0 = 1, PD1 = 2, PD2 = 4, PD3 = 8). Klick auf einen Schalter schaltet ihn um. Port D hat beim STM32C031C6 im LQFP48 nur diese vier Pins.') },
    ],
    table: {
      caption: T('Drehzahl, Bandtempo und Drehgeber'),
      head: [T('Walze'), T('Band'), T('Impulse'), T('Periodendauer T')],
      rows: B.rpmChoices.map((n) => [T('{0} 1/min', n), fmt(v(n), 2) + ' m/s', fmt(n / 60 * B.slots, 0) + ' Hz', fmt(60000 / (n * B.slots), 2) + ' ms']),
    },
    notes: [T('Offene Eingänge ohne Pull-Widerstand liest der Simulator als 0; auf echter Hardware ist der Pegel dann unbestimmt.')],
  };
}

/** Beschreibung der Markise mit Windwächter – Zahlen aus den Konstanten des Szenen-Modells. */
export function awningInfo(): ScenarioInfo {
  const A = AWNING;
  const segs = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  const winds = [10, 30, 60, 90];
  return {
    io: [
      { pin: A.taster.pin, arduino: A.taster.arduino, dir: 'in', meaning: T('TASTER gegen GND (prellt, abschaltbar)'), level: T('gedrückt = LOW; losgelassen offen – braucht einen Pull-up') },
      { pin: A.end.pin, arduino: A.end.arduino, dir: 'in', meaning: T('ENDSCHALTER an der Kassette (Gegentakt-Ausgang, prellfrei)'), level: T('Markise ganz eingefahren = HIGH, sonst LOW') },
      { pin: A.wind.pin, arduino: A.wind.arduino, dir: 'in', meaning: T('ANEMOMETER (Windmesser), 1 Impuls je Umdrehung (der Pin kann {0} als Eingang nutzen)', A.wind.channel), level: T('Rechteck, halbe Umdrehung HIGH') },
      ...A.dip.map((pin, i) => ({ pin, arduino: 'CN7 (morpho)', dir: 'in' as const, meaning: T('DIP-Schalter GRENZSTUFE, Wertigkeit {0}', 1 << i), level: T('ON = LOW (gegen GND); aus offen – braucht einen Pull-up') })),
      { pin: A.out.pin, arduino: A.out.arduino, dir: 'out', meaning: T('Rohrmotor AUSFAHREN'), level: T('HIGH = fährt aus') },
      { pin: A.in.pin, arduino: A.in.arduino, dir: 'out', meaning: T('Rohrmotor EINFAHREN'), level: T('HIGH = fährt ein') },
      { pin: A.warn.pin, arduino: A.warn.arduino, dir: 'out', meaning: T('WARNLEUCHTE'), level: T('HIGH = an') },
      ...A.seg.map((pin, i) => ({ pin, arduino: 'Port B', dir: 'out' as const, meaning: T('7-Segment-ANZEIGE, Segment {0} (gemeinsame Kathode)', segs[i]), level: T('HIGH = Segment leuchtet') })),
    ],
    timing: [
      { object: T('Markise'), text: T('Ein Rohrmotor in der Kassette fährt die Markise in {0} s ganz aus oder ganz ein. Ganz ausgefahren schaltet der Motor selbst ab (eingebauter Endschalter, nicht am Controller). Die Motor-Eingänge AUSFAHREN und EINFAHREN dürfen nie gleichzeitig HIGH sein – dann sind beide Wicklungen bestromt und der Motor blockiert.', A.travelS) },
      { object: T('Endschalter'), text: T('Er sitzt an der Kassette und meldet HIGH, solange die Markise ganz eingefahren ist. Sobald sie ausfährt, wird er LOW.') },
      { object: T('Anemometer'), text: T('Ein Schalenstern dreht im Wind. Je Umdrehung kommt ein Impuls, die Impulsfrequenz ist f = v / {0} km/h (1 Hz ≙ {1} km/h). Ohne Wind kommen keine Impulse.', fmt(A.kmhPerHz, 1), fmt(A.kmhPerHz, 1)) },
      { object: T('Wind'), text: T('Von Hand einstellbar (0 … {0} km/h, Start {1} km/h) oder als „Gewitter“: Der Wind steigt in 60 s von 10 km/h auf über 70 km/h und flaut wieder ab; danach beginnt der Ablauf von vorn.', A.windMax, A.wind0) },
      { object: T('TASTER'), text: T('Ein Kontakt gegen GND. Ist „TASTER prellt“ eingeschaltet, öffnet und schließt er beim Drücken und beim Loslassen einige Male innerhalb von {0} ms. Ein Druck dauert mindestens {1} ms.', A.bounceMs, A.minHoldMs) },
      { object: T('DIP-Schalter'), text: T('Vier Schalter gegen GND: Ein Schalter auf ON verbindet den Pin mit GND und liefert 0. Port D hat beim STM32C031C6 im LQFP48 nur PD0 … PD3. Klick auf einen Schalter schaltet ihn um.') },
    ],
    table: {
      caption: T('Wind und Anemometer'),
      head: [T('Wind'), T('Impulse'), T('Periodendauer T')],
      rows: winds.map((v) => [v + ' km/h', fmt(v / A.kmhPerHz, 1) + ' Hz', fmt(1000 * A.kmhPerHz / v, 1) + ' ms']),
    },
    notes: [T('Offene Eingänge ohne Pull-Widerstand liest der Simulator als 0; auf echter Hardware ist der Pegel dann unbestimmt.')],
  };
}

/** Beschreibung der Wetterstation mit MQTT (ENTWURF) – Pins und Umrechnungen aus den Konstanten. */
export function weatherInfo(): ScenarioInfo {
  const W = WEATHER;
  return {
    io: [
      { pin: W.temp.pin, arduino: W.temp.arduino, dir: 'in', meaning: T('Temperatursensor TMP36 (analog)'), level: T('U = 0,5 V + 10 mV/°C · T (−20 °C ≙ 0,3 V, +40 °C ≙ 0,9 V)') },
      { pin: W.light.pin, arduino: W.light.arduino, dir: 'in', meaning: T('Lichtsensor im Spannungsteiler (analog)'), level: T('0 … 3,3 V ≙ 0 … 100 % Helligkeit') },
      { pin: W.wind.pin, arduino: W.wind.arduino, dir: 'in', meaning: T('Anemometer, Reedkontakt gegen GND (1 Impuls je Umdrehung)'), level: T('geschlossen = LOW; offen – braucht einen Pull-up') },
      { pin: W.rain.pin, arduino: W.rain.arduino, dir: 'in', meaning: T('Regenwippe, Reedkontakt gegen GND (1 Impuls je Kippen)'), level: T('geschlossen = LOW; offen – braucht einen Pull-up') },
      { pin: W.tx.pin, arduino: W.tx.arduino, dir: 'out', meaning: T('TX an RX des WLAN-Moduls ({0}); im Sketch Uart Serial1(PB7, PB6)', W.tx.fn), level: T('UART, {0} Baud, Ruhepegel HIGH', W.baud) },
      { pin: W.rx.pin, arduino: W.rx.arduino, dir: 'in', meaning: T('RX vom TX des WLAN-Moduls ({0})', W.rx.fn), level: T('UART, {0} Baud, Ruhepegel HIGH', W.baud) },
    ],
    timing: [
      { object: T('WLAN-Modul'), text: T('ESP32-C3 mit ESP-AT-Firmware von Espressif. Der Controller schickt Textzeilen (AT-Befehle) mit CR LF am Ende, das Modul antwortet mit OK oder ERROR. Für MQTT: AT+MQTTUSERCFG (Client-ID), AT+MQTTCONNCFG (Keepalive, Last Will), AT+MQTTCONN (Broker), AT+MQTTPUB (Topic, Nachricht, QoS, Retain), AT+MQTTSUB (Topic abonnieren). Ankommende Nachrichten meldet es mit +MQTTSUBRECV.') },
      { object: T('Broker'), text: T('Mosquitto auf {0}, Port {1} (MQTT 3.1.1, ohne Benutzer/Passwort). Er verteilt jede Nachricht an alle Clients, die das Topic abonniert haben, und speichert Nachrichten mit Retain.', W.broker.ip, W.broker.port) },
      { object: T('Anzeige im Haus'), text: T('Ein Client mit der ID „anzeige“. Abonniert wetter/# mit QoS 1 und zeigt die neuesten Werte. Bekommt sie unter wetter/status „offline“, zeigt sie „Wetterstation offline“.') },
      { object: T('App'), text: T('Ein Client mit der ID „app“. Abonniert wetter/# und sendet auf Knopfdruck das Messintervall unter wetter/intervall (QoS 2, Retain). Zeigt eine Warnung, wenn unter wetter/warnung etwas ankommt.') },
      { object: T('Anemometer'), text: T('Je Umdrehung schließt der Reedkontakt einmal. 1 Impuls pro Sekunde ≙ {0} km/h (Datenblatt SparkFun Weather Meter Kit SEN-15901).', String(W.kmhPerHz).replace('.', DEC)) },
      { object: T('Regenwippe'), text: T('Die Wippe kippt, wenn 0,2794 mm Regen gefallen sind, und schließt dabei kurz den Reedkontakt (SEN-15901).') },
      { object: T('WLAN-Modul stromlos'), text: T('Der Knopf trennt das Modul vom Strom. Es sendet nichts mehr – auch kein PINGREQ. Der Broker wartet 1,5 × Keepalive und verschickt dann den Last Will der Wetterstation.') },
    ],
    table: {
      caption: T('Vorgeschlagene Topics'),
      head: [T('Topic'), T('Inhalt'), T('von'), T('QoS / Retain')],
      rows: [
        ['wetter/temperatur', T('Temperatur in °C, z. B. 12.4'), T('Wetterstation'), T('0 / ja')],
        ['wetter/wind', T('Wind in km/h, z. B. 14.4'), T('Wetterstation'), T('0 / ja')],
        ['wetter/regen', T('Regen in mm seit Start, z. B. 0.8'), T('Wetterstation'), T('0 / ja')],
        ['wetter/helligkeit', T('Helligkeit in %, z. B. 63'), T('Wetterstation'), T('0 / ja')],
        ['wetter/status', T('online bzw. offline (Last Will)'), T('Wetterstation'), T('1 / ja')],
        ['wetter/warnung', T('Sturm (ab 60 km/h)'), T('Wetterstation'), T('2 / nein')],
        ['wetter/intervall', T('Messintervall in s, z. B. 10'), T('App'), T('2 / ja')],
      ],
    },
    notes: [T('Der Simulator ersetzt WLAN, Broker und Clients. Auf echter Hardware läuft derselbe Sketch mit einem ESP32-C3 (AT-Firmware) und einem Broker im Schulnetz.')],
  };
}

/** Beschreibung des Kinosaals – Zahlen aus den Konstanten des Szenen-Modells. */
export function cinemaInfo(): ScenarioInfo {
  const K = CINEMA, btn = (b: { pin: string; arduino: string }, meaning: string): InfoIo => ({ pin: b.pin, arduino: b.arduino, dir: 'in', meaning, level: T('gedrückt = LOW, sonst offen') });
  return {
    io: [
      btn(K.film, T('Taster „Film ab“ (gegen GND geschaltet)')),
      btn(K.light, T('Taster „Licht an“ (gegen GND geschaltet)')),
      { pin: K.dac.pin, arduino: K.dac.arduino, dir: 'out', meaning: T('D/A-Wandler, steuert den Dimmer'), level: T('0 V … 3,3 V') },
    ],
    timing: [
      { object: T('Taster'), text: T('Beide Taster schalten gegen GND und prellen nicht. Losgelassen ist der Eingang offen – ein Pull-up ist nötig, z. B. pinMode(x, INPUT_PULLUP).') },
      { object: T('Dimmer'), text: T('Die Helligkeit folgt der Spannung gleichmäßig: 0 V = dunkel, 1,65 V = 50 %, 3,3 V = 100 %. In echten Anlagen sind 0 bis 10 V üblich.') },
      { object: T('Film'), text: T('Der Film läuft, sobald der Saal {0} s lang dunkel ist (unter {1} %).', K.filmAfterS, K.darkAt * 100) },
      { object: T('D/A-Wandler'), text: T('Wie in der Formelsammlung: analogWriteResolution(12), dann analogWrite({0}, x) mit x = 0 … 4095. Es gilt U_a = x / (2^n − 1) · 3,3 V.', K.dac.arduino) },
      { object: T('RC-Glied'), text: T('Der STM32C031 hat keinen eingebauten D/A-Wandler. analogWrite gibt schnelle Pulse aus (PWM, 1 kHz), das RC-Glied (10 kΩ, 10 µF) glättet sie zur Spannung. „Signale“ zeigt beides: die Pulse an {0} und darunter U_a.', K.dac.pin) },
    ],
    table: {
      caption: T('Helligkeit, Spannung und Ausgabewert bei 12 Bit (Beispiele)'),
      head: [T('Helligkeit'), 'U_a', T('Ausgabewert x')],
      rows: [0, 25, 50, 75, 100].map((p) => [`${p} %`, `${fmt((p / 100) * K.dac.vref, 3)} V`, String(Math.round((p / 100) * 4095))]),
    },
  };
}

/** Beschreibung des RFID-Zutritts – Pins, Karten und Rahmen aus den Konstanten des Szenen-Modells. */
export function rfidInfo(): ScenarioInfo {
  const R = RFID;
  const hx = (b: number) => b.toString(16).toUpperCase().padStart(2, '0') + 'h';
  return {
    io: [
      { pin: R.rx, arduino: R.rxArduino, dir: 'in', meaning: T('RX: Daten vom RFID-Leser (der Pin kann {0}_RX); im Sketch Uart Serial1(PB7, PB6) (STM32duino-Kern 3.x; bis 2.12: HardwareSerial)', R.usart), level: T('UART, {0} Baud, Ruhepegel HIGH', R.baud) },
      { pin: R.green, arduino: R.greenArduino, dir: 'out', meaning: T('LED grün an der Tür'), level: T('HIGH = leuchtet') },
      { pin: R.red, arduino: R.redArduino, dir: 'out', meaning: T('LED rot an der Tür'), level: T('HIGH = leuchtet') },
      { pin: R.door, arduino: R.doorArduino, dir: 'out', meaning: T('Türöffner (Magnet im Schloss)'), level: T('HIGH = Tür entriegelt') },
    ],
    timing: [
      { object: T('RFID-Leser'), text: T('ID Innovations ID-12LA (125 kHz). Hält man eine Karte davor, sendet der Leser die Kartennummer einmal über seine serielle Leitung (UART) an den Controller: {0} Baud, 8 Datenbits, keine Parität, 1 Stoppbit. Der Leser sendet nur, er empfängt nichts.', R.baud) },
      { object: T('UART'), text: T('Jedes Byte beginnt mit einem Startbit (LOW), dann folgen 8 Datenbits (das niederwertigste zuerst) und ein Stoppbit (HIGH). In Ruhe ist die Leitung HIGH. Ein Bit dauert 1 / {0} s ≈ 104 µs. Der Empfänger im Controller (USART1) tastet jedes Bit in der Mitte ab. Stimmt die Baudrate im Programm nicht (z. B. Serial1.begin(4800)), kommen falsche Zeichen an.', R.baud) },
      { object: T('Rahmen'), text: T('Laut Datenblatt (Abschnitt „Data Formats“, ASCII): STX (02h), 10 Zeichen Kartennummer, 2 Zeichen Prüfsumme, CR (0Dh), LF (0Ah), ETX (03h) – zusammen 16 Bytes. Die Kartennummer und die Prüfsumme sind Text (Ziffern 0–9 und Buchstaben A–F).') },
      { object: T('Bedienung'), text: T('Eine Karte anklicken = vor den Leser halten. Mit „Nach jedem Telegramm anhalten“ hält die Simulation nach dem letzten Byte an, damit man den Busmonitor in Ruhe ansehen kann.') },
      { object: T('Datenblatt'), text: T('ID Innovations „ID-3LA, ID-12LA, ID-20LA“: Abschnitt „Data Formats“ (Rahmen und Prüfsumme) und „Pin Description“. Download z. B. auf sparkfun.com (Produkt „RFID Reader ID-12LA“).') },
    ],
    table: {
      caption: T('Karten im Szenario'),
      head: [T('Karte'), T('Kartennummer'), T('Prüfsumme'), T('Rahmen (Hex)')],
      rows: R.cards.map((c) => [T(c.name), c.id, c.check, c.bytes.map(hx).join(' ')]),
    },
  };
}

/** Beschreibung der Meldeleuchten – Pins und Leuchten aus den Konstanten des Szenen-Modells. */
export function shiftRegInfo(): ScenarioInfo {
  const S = SHIFTREG;
  return {
    io: [
      { pin: S.sck, arduino: S.sckArduino, dir: 'out', meaning: T('SRCLK des 74HC595 (Schiebetakt) – SPI1_SCK'), level: T('steigende Flanke: ein Bit hineinschieben') },
      { pin: S.ser, arduino: S.serArduino, dir: 'out', meaning: T('SER des 74HC595 (Daten) – SPI1_MOSI'), level: T('Datenbit, MSB zuerst') },
      { pin: S.rclk, arduino: S.rclkArduino, dir: 'out', meaning: T('RCLK des 74HC595 (Übernahme) – normaler Ausgang'), level: T('steigende Flanke: Schieberegister → Ausgänge') },
      { pin: S.b1, arduino: S.b1Arduino, dir: 'in', meaning: T('Taster „Störung Motor“ gegen GND'), level: T('Eingang mit Pull-up: gedrückt = LOW') },
      { pin: S.b2, arduino: S.b2Arduino, dir: 'in', meaning: T('Taster „Quittieren“ gegen GND'), level: T('Eingang mit Pull-up: gedrückt = LOW') },
    ],
    timing: [
      { object: '74HC595', text: T('Schieberegister mit Ausgangsregister (z. B. Texas Instruments SN74HC595), läuft direkt mit 3,3 V. Bei jeder steigenden Flanke an SRCLK schiebt es das Bit an SER in sein Schieberegister (alle Bits rücken eine Stelle weiter). Erst eine steigende Flanke an RCLK übernimmt alle 8 Bits auf einmal in das Ausgangsregister – so flackern die Leuchten beim Schieben nicht. OE liegt fest an GND (Ausgänge an), SRCLR an +3,3 V.') },
      { object: 'SPI', text: T('SPI.transfer(wert) schickt die 8 Bits mit dem Takt an SCK (SRCLK) und den Daten an MOSI (SER), das höchstwertige Bit zuerst. Nach 8 Takten steht Bit 7 an QH und Bit 0 an QA. Danach legt das Programm RCLK kurz auf HIGH.') },
      { object: T('Leuchten'), text: S.lamps.map((n, i) => T('H{0} = Q{1} (Bit {2}): {3}', i + 1, String.fromCharCode(65 + i), i, T(n))).join(' · ') + '.' },
      { object: T('Hinweis'), text: T('Die grüne LED LD4 auf dem NUCLEO hängt auch an PA5 (D13) und flackert deshalb mit dem SPI-Takt.') },
      { object: T('Datenblatt'), text: T('Texas Instruments „SNx4HC595 8-Bit Shift Registers With 3-State Output Registers“: Funktionstabelle (Function Table) und Logikdiagramm. Download auf ti.com (Suche „SN74HC595“).') },
    ],
    table: {
      caption: T('Beispiele'),
      head: [T('Byte'), T('binär (Bit 7 … 0)'), T('leuchtet')],
      rows: [[0x01, T('H1 Betrieb')], [0x03, 'H1, H2'], [0x80, T('H8 Wartung')], [0xa5, 'H1, H3, H6, H8']].map((r) => ['0x' + (r[0] as number).toString(16).toUpperCase().padStart(2, '0'), (r[0] as number).toString(2).padStart(8, '0'), r[1] as string]),
    },
  };
}

/** Beschreibung der I2C-Ampel – Pins und Adresse aus den Konstanten des Szenen-Modells. */
export function pcfInfo(): ScenarioInfo {
  const P = PCF;
  return {
    io: [
      { pin: P.sda, arduino: P.sdaArduino, dir: 'out', meaning: T('SDA (Daten) – I2C1_SDA, Open-Drain, Pull-up auf dem Modul'), level: T('beide Richtungen: Controller und Baustein ziehen nur nach LOW') },
      { pin: P.scl, arduino: P.sclArduino, dir: 'out', meaning: T('SCL (Takt) – I2C1_SCL, Open-Drain, Pull-up auf dem Modul'), level: T('Takt vom Controller (100 kHz mit Wire.begin())') },
    ],
    timing: [
      { object: 'PCF8574', text: T('Portexpander mit 8 Anschlüssen P0 … P7 (Texas Instruments oder NXP), Adresse 0x{0} (A2 = A1 = A0 an GND). Schreiben: Adresse, dann 1 Byte → die 8 Pins schalten (Bit 0 = P0). Lesen: Adresse mit Lesebit, dann 1 Byte → Pegel an P0 … P7. Mehr gibt es nicht – keine Register, keine Einrichtung.', P.address.toString(16)) },
      { object: T('Anschluss'), text: T('P0 = LED rot, P1 = LED gelb, P2 = LED grün, jeweils mit Vorwiderstand an +3,3 V. Der PCF8574 kann nach GND viel Strom ziehen, nach + aber nur sehr wenig (Datenblatt: „quasi-bidirektional“). Darum leuchtet eine LED, wenn ihr Bit 0 ist. P7 = Taster „Einfahrt anfordern“ gegen GND. Damit man ihn lesen kann, muss P7 vorher auf 1 geschrieben werden.') },
      { object: 'I2C', text: T('Jede Übertragung beginnt mit START (SDA fällt, während SCL HIGH ist). Dann kommt die Adresse (7 Bit) und ein Bit für Schreiben (0) oder Lesen (1). Der angesprochene Baustein antwortet mit ACK (zieht SDA im 9. Takt auf LOW). Danach folgen Datenbytes mit je einem ACK. STOP (SDA steigt, während SCL HIGH ist) beendet die Übertragung. Meldet sich niemand (NACK), bricht der Controller ab; Wire.endTransmission() liefert dann einen Wert ≠ 0 (bei STM32duino 3).') },
      { object: T('Bedienung'), text: T('Taster mit der Maus drücken. Mit „Nach jedem Telegramm anhalten“ hält die Simulation nach jedem STOP an.') },
      { object: T('Hinweis'), text: T('Wire.begin() rechnet beim Start einmal die passende Takteinstellung aus (STM32duino probiert dazu viele Möglichkeiten durch). Auf dem echten Board dauert das etwa 0,2 s, im Simulator etwa 3 s – erst danach beginnt das Programm.') },
      { object: T('Datenblatt'), text: T('Texas Instruments „PCF8574 Remote 8-Bit I/O Expander for I2C Bus“: Adressierung (Address Reference), Schreib- und Lesezyklus (Write/Read Mode) und „Quasi-Bidirectional I/Os“. Download auf ti.com (Suche „PCF8574“).') },
    ],
    table: {
      caption: T('Ampelzustände (LED leuchtet bei 0)'),
      head: [T('Zustand'), T('Byte (P7 … P0)'), T('Hex')],
      rows: [[T('rot'), '1111 1110', '0xFE'], [T('rot + gelb'), '1111 1100', '0xFC'], [T('grün'), '1111 1011', '0xFB'], [T('gelb'), '1111 1101', '0xFD'], [T('alles aus'), '1111 1111', '0xFF']],
    },
  };
}

/** Beschreibung des Servomotors – alle Zahlen aus den Konstanten des Szenen-Modells. */
export function servomotorInfo(): ScenarioInfo {
  const S = SERVOMOTOR;
  return {
    io: [
      { pin: S.pin, arduino: S.arduino, dir: 'out', meaning: T('Steuersignal des Servomotors (der Pin kann {0} ausgeben)', S.channel), level: T('Pulse, {0} ms = 0°, {1} ms = 180°', fmt(S.minMs, 1), fmt(S.maxMs, 1)) },
    ],
    timing: [
      { object: T('Steuersignal'), text: T('Ein üblicher Modellbau-Servo erwartet einen Puls alle {0} ms (50 Hz). Die Pulsbreite legt den Sollwinkel fest: {1} ms = 0°, {2} ms = 90°, {3} ms = 180°, dazwischen gleichmäßig. Kürzere oder längere Pulse begrenzt er auf 0° bzw. 180°; Pulse unter {4} ms oder über {5} ms erkennt er nicht. Ein neuer Sollwinkel gilt ab dem Ende des Pulses.', S.periodMs, fmt(S.minMs, 1), fmt((S.minMs + S.maxMs) / 2, 1), fmt(S.maxMs, 1), fmt(S.acceptMinMs, 1), fmt(S.acceptMaxMs, 1)) },
      { object: T('Regelung'), text: T('Im Servo misst ein Potentiometer auf der Abtriebsachse den Istwinkel. Die Elektronik vergleicht Soll und Ist und lässt den Motor in die passende Richtung drehen: bei großer Abweichung mit voller Geschwindigkeit ({0}° in 0,1 s), kurz vor dem Ziel immer langsamer. Bei weniger als {1}° Abweichung steht der Motor.', S.maxSpeed / 10, fmt(S.deadband, 1)) },
      { object: T('Ohne Pulse'), text: T('Kommt {0} ms lang kein erkannter Puls, schaltet die Regelung ab: Der Motor steht und der Hebel bleibt, wo er ist. Nach dem Einschalten steht der Hebel bei {1}°.', S.gapMs, S.startDeg) },
      { object: T('Getriebe'), text: T('Der schnelle Motor treibt über ein Zahnradgetriebe den Abtrieb an: Der Motor dreht viel, der Hebel wenig (Zeichnung vereinfacht 1 : {0}).', S.ratio) },
    ],
    table: {
      caption: T('Pulsbreite und Winkel (Periode {0} ms)', S.periodMs),
      head: [T('Pulsbreite'), T('Tastgrad'), T('Winkel')],
      rows: [0.5, 1.0, 1.5, 2.0, 2.5].map((ms) => [`${fmt(ms, 1)} ms`, `${fmt((ms / S.periodMs) * 100, 1)} %`, `${Math.round(servoDeg(ms))}°`]),
    },
  };
}

/** Beschreibung der Servo-Schranke – alle Zahlen aus den Konstanten des Szenen-Modells. */
export function servoInfo(): ScenarioInfo {
  const S = SERVO;
  return {
    io: [
      { pin: S.pin, arduino: S.arduino, dir: 'out', meaning: T('Steuersignal des Servos der Schranke (der Pin kann {0} ausgeben)', S.channel), level: T('Pulse, 1,0 ms = oben, 2,0 ms = unten') },
    ],
    timing: [
      { object: T('Servo'), text: T('Ein üblicher Modellbau-Servo erwartet einen Puls alle 20 ms (50 Hz). Die Pulsbreite legt den Winkel fest: {0} ms = oben (0°), {1} ms = unten (90°), dazwischen gleichmäßig (1,5 ms = 45°). Kürzere oder längere Pulse begrenzt er auf 0° bzw. 90°; Pulse unter {2} ms oder über {3} ms erkennt er nicht.', fmt(S.upMs, 1), fmt(S.downMs, 1), fmt(S.acceptMinMs, 1), fmt(S.acceptMaxMs, 1)) },
      { object: T('Schranke'), text: T('Ein neuer Winkel gilt ab dem Ende des Pulses. Die Schranke fährt gleichmäßig 90° in {0} s dorthin. Kommen keine Pulse mehr, bleibt sie stehen.', s1(S.moveS)) },
    ],
    table: {
      caption: T('Pulsbreite und Winkel (Periode 20 ms)'),
      head: [T('Pulsbreite'), T('Tastgrad'), T('Winkel'), T('Stellung')],
      rows: [[1.0, T('oben')], [1.5, T('halb')], [2.0, T('unten')]].map(([ms, st]) => [`${fmt(ms as number, 1)} ms`, `${fmt((ms as number) / 20 * 100, 1)} %`, `${Math.round(((ms as number) - 1) * 90)}°`, st as string]),
    },
  };
}

/** Beschreibung des Förderbands – alle Zahlen aus den Konstanten des Szenen-Modells. */
export function conveyorInfo(): ScenarioInfo {
  const K = CONVEYOR, B = K.buttons;
  const pct = (x: number): string => `${Math.round(x * 100)} %`;
  const btn = (b: { pin: string; arduino: string; label: string }): InfoIo => ({ pin: b.pin, arduino: b.arduino, dir: 'in', meaning: T('Taster „{0}“ (gegen GND geschaltet)', T(b.label)), level: T('gedrückt = LOW, sonst offen') });
  // Anfahren aus dem Stand mit festem Tastgrad: größter Abstand |ū − v| ≈ Tastgrad → kippt ab etwa 35 %
  return {
    io: [
      { pin: K.motor, arduino: K.motorArduino, dir: 'out', meaning: T('Motor des Förderbands (der Pin kann {0} ausgeben)', K.motorChannel), level: T('HIGH = Motor bekommt Spannung') },
      { pin: K.lamp, arduino: K.lampArduino, dir: 'out', meaning: T('Lampe „Band läuft“'), level: T('HIGH = an') },
      btn(B.start), btn(B.stop), btn(B.faster), btn(B.slower),
    ],
    timing: [
      { object: T('Taster'), text: T('Alle vier Taster schalten gegen GND und prellen nicht. Losgelassen ist der Eingang offen (nichts angeschlossen) – ein Pull-up ist nötig, z. B. pinMode(x, INPUT_PULLUP).') },
      { object: T('Motor'), text: T('Der Motor wertet nur den Pegel an {0} aus. Sein Strom folgt dem Pegel verzögert (Zeitkonstante {1} ms): Schnelle Pulse (ab etwa 100 Hz) mittelt er zu einer gleichmäßigen Antriebskraft, die dem Tastgrad entspricht. Langsame Pulse spürt man als Rucken.', K.motor, fmt(K.tauE * 1000, 0)) },
      { object: T('Band'), text: T('Das Bandtempo folgt der Antriebskraft träge (Zeitkonstante {0} s): nach {1} s etwa 63 %, nach {2} s etwa 95 % des Endwerts. Höchsttempo {3} m/s bei Tastgrad 100 %, bei 50 % also {4} m/s. Ohne Antrieb läuft das Band ebenso träge aus.', s1(K.tauM), s1(K.tauM), s1(3 * K.tauM), fmt(K.vMax, 1), fmt(K.vMax / 2, 2)) },
      { object: T('Flaschen'), text: T('Eine Zuführung stellt alle {0} m Bandweg eine Flasche an den Anfang; das Band ist {1} m lang. Am Ende wird jede Flasche gezählt. Beschleunigt oder bremst das Band zu stark, kippen alle stehenden Flaschen um. Die Grenze liegt bei {2} der größten möglichen Beschleunigung: Ein Sprung aus dem Stand auf mehr als etwa {3} Tastgrad kippt die Flaschen, ein Sprung auf {4} nicht. Dasselbe gilt beim Bremsen.', fmt(K.gapM, 2), s1(K.bandM), pct(K.tip), pct(K.tip), pct(0.3)) },
      { object: T('Lampe'), text: T('{0} zeigt die Lampe ohne Verzögerung an.', K.lamp) },
    ],
    table: {
      caption: T('Bandtempo nach einem Sprung des Tastgrads aus dem Stand (ungefähr)'),
      head: [T('Tastgrad'), T('nach {0} s', s1(K.tauM)), T('nach {0} s', s1(3 * K.tauM)), T('Endwert'), T('Flaschen')],
      rows: [0.25, 0.3, 0.5, 1].map((d) => [pct(d), `${fmt(d * K.vMax * 0.63, 2)} m/s`, `${fmt(d * K.vMax * 0.95, 2)} m/s`, `${fmt(d * K.vMax, 2)} m/s`, d > K.tip ? T('kippen') : T('bleiben stehen')]),
    },
  };
}

/** Gemeinsamer Text zum A/D-Wandler (Formelsammlung: U_e, U_VCC, n, Stufen, U_LSB, x). */
function adcTiming(pin: string, arduino: string, channel: string): { object: string; text: string } {
  return {
    object: T('A/D-Wandler'),
    text: T('{0} ({1}) ist mit dem A/D-Wandler verbunden ({2}). U_VCC = 3,3 V (NUCLEO: VREF+ = VDDA = 3,3 V). Der Wandler nimmt die Spannung U_e am Ende der Abtastzeit und liefert den Rohwandelwert x = U_e / U_VCC · (2^n − 1), gerundet; n = Auflösung in Bit (analogReadResolution 8, 10 oder 12; ohne Angabe 10 Bit). Die ADC-Lupe zeigt die letzte Wandlung.', pin, arduino, channel),
  };
}

/** Beschreibung des Wassertanks – alle Zahlen aus den Konstanten des Szenen-Modells. */
export function tankInfo(): ScenarioInfo {
  const K = TANK;
  const fill = (rate: number): string => fmt(100 / rate, 1);
  return {
    io: [
      { pin: K.sensor, arduino: K.sensorArduino, dir: 'in', meaning: T('Füllstandssensor (analog, {0})', K.sensorChannel), level: T('0 V = leer … 3,3 V = voll, linear') },
      { pin: K.pump, arduino: K.pumpArduino, dir: 'out', meaning: T('Pumpe (Zulauf)'), level: T('HIGH = Pumpe an') },
    ],
    timing: [
      { object: T('Sensor'), text: T('Die Spannung steigt gleichmäßig mit dem Füllstand: U_e = Füllstand · 3,3 V (0 % → 0 V, 50 % → 1,65 V, 100 % → 3,3 V). Kein Rauschen.') },
      { object: T('Pumpe'), text: T('Bei HIGH an {0} füllt die Pumpe {1} % je Sekunde nach (leer → voll in {2} s), bei LOW steht sie. Sie läuft sofort an und aus.', K.pump, fmt(K.pumpRate, 0), fill(K.pumpRate)) },
      { object: T('Abfluss'), text: T('Der Schieber unter der Zeichnung stellt den Abfluss ein: 0 % offen = zu, 100 % offen = {0} % je Sekunde (unabhängig vom Füllstand). Es fließt nur ab, solange Wasser im Tank ist.', fmt(K.drainMax, 0)) },
      { object: T('Tank'), text: T('Nach Reset ist der Tank zu {0} % gefüllt. Mehr als 100 % geht nicht: Läuft die Pumpe bei vollem Tank weiter, läuft er über (Anzeige „Überlauf“). Bei 0 % ist er leer.', K.startLevel) },
      adcTiming(K.sensor, K.sensorArduino, K.sensorChannel),
    ],
    table: {
      caption: T('Füllstand, Sensorspannung und Rohwandelwert (Beispiele)'),
      head: [T('Füllstand'), 'U_e', T('x bei 10 Bit'), T('x bei 12 Bit')],
      rows: [0, 25, 40, 50, 60, 100].map((p) => {
        const u = (p / 100) * K.vref;
        return [`${p} %`, `${fmt(u, 3)} V`, String(Math.round((u / K.vref) * 1023)), String(Math.round((u / K.vref) * 4095))];
      }),
    },
  };
}

/** Beschreibung des Dämmerungsschalters – alle Zahlen aus den Konstanten des Szenen-Modells. */
export function duskInfo(): ScenarioInfo {
  const K = DUSK;
  return {
    io: [
      { pin: K.sensor, arduino: K.sensorArduino, dir: 'in', meaning: T('Lichtsensor (LDR im Spannungsteiler, analog, {0})', K.sensorChannel), level: T('0 V = dunkel … 3,3 V = hell') },
      { pin: K.lamp, arduino: K.lampArduino, dir: 'out', meaning: T('Straßenlampe|Tabelle'), level: T('HIGH = an') },
    ],
    timing: [
      { object: T('Lichtsensor'), text: T('Vereinfacht linear: U_e = Helligkeit · 3,3 V (0 % → 0 V, 100 % → 3,3 V). Dazu kommt ein leichtes Rauschen von höchstens ± {0} % (± {1} mV), jede Millisekunde ein neuer Wert. Bei 12 Bit sind das bis zu ± {2} Stufen.', fmt(K.noise * 100, 0), fmt(K.noise * K.vref * 1000, 0), Math.round(K.noise * 4095)) },
      { object: T('Helligkeit'), text: T('Von Hand mit dem Schieber unter der Zeichnung (0 … 100 %, nach Reset {0} %) oder automatisch im Tageslauf: Ein Tag dauert {1} s Simulationszeit. 0 s Mitternacht (0 %), {2} s Morgen (50 %), {3} s Mittag (100 %), {4} s Abend (50 %); dazwischen ändert sich die Helligkeit gleichmäßig weich (Kosinus).', K.startLight, K.dayS, K.dayS / 4, K.dayS / 2, (3 * K.dayS) / 4) },
      { object: T('Lampe'), text: T('{0} zeigt die Straßenlampe ohne Verzögerung an. Das Licht der Lampe fällt nicht auf den Sensor.', K.lamp) },
      adcTiming(K.sensor, K.sensorArduino, K.sensorChannel),
    ],
    table: {
      caption: T('Helligkeit, Sensorspannung und Rohwandelwert ohne Rauschen (Beispiele)'),
      head: [T('Helligkeit'), 'U_e', T('x bei 10 Bit'), T('x bei 12 Bit')],
      rows: [0, 10, 25, 30, 50, 100].map((p) => {
        const u = (p / 100) * K.vref;
        return [`${p} %`, `${fmt(u, 3)} V`, String(Math.round((u / K.vref) * 1023)), String(Math.round((u / K.vref) * 4095))];
      }),
    },
  };
}

export const SCENARIOS: Scenario[] = [
  {
    id: 'blinkly',
    group: 'GPIOs',
    title: 'Blinkly',
    description: '',
    parts: [
      { type: 'led', label: 'LED (LD4)', signal: 'PA5', pinNote: 'Arduino D13', color: '#3ddc6a' },
    ],
  },
  {
    id: 'ampel',
    group: 'GPIOs',
    title: 'Ampel',
    description: '',
    parts: [
      {
        type: 'traffic',
        label: 'Ampel',
        lamps: [
          { label: 'rot', signal: 'PA11', pinNote: 'Port A', color: '#ff5a5f' },
          { label: 'gelb', signal: 'PA1', pinNote: 'Arduino A1', color: '#ffd23f' },
          { label: 'grün', signal: 'PA6', pinNote: 'Port A', color: '#3ddc6a' },
        ],
      },
    ],
  },
  {
    id: 'ampel-schleife',
    group: 'GPIOs',
    title: 'Ampel mit Kontaktschleife',
    description: '',
    parts: [
      {
        type: 'roadlight',
        label: 'Straße mit Ampel',
        lamps: [
          { label: 'rot', signal: 'PA11', pinNote: 'Port A', color: '#ff5a5f' },
          { label: 'gelb', signal: 'PA1', pinNote: 'Arduino A1', color: '#ffd23f' },
          { label: 'grün', signal: 'PA6', pinNote: 'Port A', color: '#3ddc6a' },
        ],
        loop: { label: 'Kontaktschleife', signal: 'PA7', pinNote: 'Port A' },
      },
    ],
  },
  {
    id: 'ampel-schleife-7seg',
    group: 'GPIOs',
    title: 'Ampel mit Kontaktschleife und 7-Segment-Anzeige',
    description: '',
    parts: [
      {
        type: 'roadlight',
        label: 'Straße mit Ampel und Restzeit-Anzeige',
        lamps: [
          { label: 'rot', signal: 'PA11', pinNote: 'Port A', color: '#ff5a5f' },
          { label: 'gelb', signal: 'PA1', pinNote: 'Arduino A1', color: '#ffd23f' },
          { label: 'grün', signal: 'PA6', pinNote: 'Port A', color: '#3ddc6a' },
        ],
        loop: { label: 'Kontaktschleife', signal: 'PA7', pinNote: 'Port A' },
        display: {
          label: '7-Segment-Anzeige',
          segments: [
            { label: 'Segment a', signal: 'PB0', pinNote: 'Port B', color: '#ff4d4d' },
            { label: 'Segment b', signal: 'PB1', pinNote: 'Port B', color: '#ff4d4d' },
            { label: 'Segment c', signal: 'PB2', pinNote: 'Port B', color: '#ff4d4d' },
            { label: 'Segment d', signal: 'PB3', pinNote: 'Port B', color: '#ff4d4d' },
            { label: 'Segment e', signal: 'PB4', pinNote: 'Port B', color: '#ff4d4d' },
            { label: 'Segment f', signal: 'PB5', pinNote: 'Port B', color: '#ff4d4d' },
            { label: 'Segment g', signal: 'PB6', pinNote: 'Port B', color: '#ff4d4d' },
          ],
        },
      },
    ],
  },
  {
    id: 'besucherzaehler',
    group: 'GPIOs',
    title: 'Besucherzähler mit Taster (Prellen)',
    description: '',
    parts: [
      {
        type: 'counter',
        label: 'Museumseingang: Besucherzähler',
        button: { label: 'Zähl-Taster', signal: 'PA7', pinNote: 'Arduino D11 · gegen GND' },
        reset: { label: 'Reset-Taster', signal: 'PA0', pinNote: 'Arduino A0 · gegen GND' },
        lamps: [
          { label: 'Platz frei', signal: 'PA6', pinNote: 'Port A', color: '#3ddc6a' },
          { label: 'voll', signal: 'PA11', pinNote: 'Port A', color: '#ff5a5f' },
        ],
        display: {
          label: 'Besucher im Haus',
          segments: [
            { label: 'Segment a', signal: 'PB0', pinNote: 'Port B', color: '#ff4d4d' },
            { label: 'Segment b', signal: 'PB1', pinNote: 'Port B', color: '#ff4d4d' },
            { label: 'Segment c', signal: 'PB2', pinNote: 'Port B', color: '#ff4d4d' },
            { label: 'Segment d', signal: 'PB3', pinNote: 'Port B', color: '#ff4d4d' },
            { label: 'Segment e', signal: 'PB4', pinNote: 'Port B', color: '#ff4d4d' },
            { label: 'Segment f', signal: 'PB5', pinNote: 'Port B', color: '#ff4d4d' },
            { label: 'Segment g', signal: 'PB6', pinNote: 'Port B', color: '#ff4d4d' },
          ],
        },
        bounceMs: 5,
      },
    ],
  },
  {
    id: 'schrittmotor',
    group: 'GPIOs',
    title: 'Schrittmotor mit H-Brücke (GPIO)',
    description: '',
    parts: [
      {
        type: 'stepper',
        label: 'Schrittmotor mit H-Brücke',
        in1: { label: 'IN1', signal: STEPPER.pins.IN1, pinNote: 'Arduino ' + STEPPER.arduino.IN1 },
        in2: { label: 'IN2', signal: STEPPER.pins.IN2, pinNote: 'Arduino ' + STEPPER.arduino.IN2 },
        in3: { label: 'IN3', signal: STEPPER.pins.IN3, pinNote: 'Arduino ' + STEPPER.arduino.IN3 },
        in4: { label: 'IN4', signal: STEPPER.pins.IN4, pinNote: 'Arduino ' + STEPPER.arduino.IN4 },
      },
    ],
    info: stepperInfo(),
  },
  {
    id: 'codeschloss',
    group: 'GPIOs',
    title: 'Codeschloss mit Matrixtastatur (GPIO)',
    description: '',
    parts: [{ type: 'keypad', label: 'Codeschloss mit Matrixtastatur' }],
    info: keypadInfo(),
  },




  {
    id: 'bahnuebergang',
    group: 'Timer',
    title: 'Bahnübergang mit Zug (Timer + GPIO)',
    description: '',
    parts: [
      {
        type: 'crossing',
        label: 'Bahnübergang',
        lamps: [
          { label: 'Lampe links', signal: 'PA1', pinNote: 'Arduino A1', color: '#ff4040' },
          { label: 'Lampe rechts', signal: 'PA6', pinNote: 'Arduino D12', color: '#ff4040' },
        ],
        barrier: { label: 'Schrankenantrieb', signal: 'PA11', pinNote: 'Arduino A4' },
        contactOn: { label: 'Einschaltkontakt E', signal: 'PA7', pinNote: 'Arduino D11' },
        contactOff: { label: 'Ausschaltkontakt A', signal: 'PA0', pinNote: 'Arduino A0' },
        endDown: { label: 'Schranke unten', signal: 'PA4', pinNote: 'Arduino A2' },
        endUp: { label: 'Schranke oben', signal: 'PB1', pinNote: 'Arduino A3' },
      },
    ],
    info: crossingInfo(),
  },  {
    id: 'drehzahl',
    group: 'Timer',
    title: 'Drehzahlmessung mit Capture-Compare (Timer)',
    description: '',
    parts: [{ type: 'rpm', label: 'Drehzahlmessung mit Capture-Compare' }],
    info: rpmInfo(),
  },
  {
    id: 'foerderband-zaehler',
    group: 'Timer',
    title: 'Flaschen-Förderband mit Zähler (Interrupt + Timer)',
    description: '',
    parts: [{ type: 'bottles', label: 'Flaschen-Förderband mit Zähler' }],
    info: bottlesInfo(),
  },
  {
    id: 'markise',
    group: 'Timer',
    title: 'Markise mit Windwächter (Interrupt + Capture)',
    description: '',
    parts: [{ type: 'awning', label: 'Markise mit Windwächter' }],
    info: awningInfo(),
  },
  {
    id: 'servomotor',
    group: 'PWM',
    title: 'Servomotor (PWM)',
    description: '',
    parts: [
      { type: 'servomotor', label: 'Servomotor', servo: { label: 'Servomotor', signal: SERVOMOTOR.pin, pinNote: 'Arduino ' + SERVOMOTOR.arduino } },
    ],
    info: servomotorInfo(),
  },
  {
    id: 'servo-schranke',
    group: 'PWM',
    title: 'Schranke mit Servo (PWM)',
    description: '',
    parts: [
      { type: 'servo', label: 'Schranke mit Servo', servo: { label: 'Servo der Schranke', signal: SERVO.pin, pinNote: 'Arduino ' + SERVO.arduino } },
    ],
    info: servoInfo(),
  },
  {
    id: 'foerderband',
    group: 'PWM',
    title: 'Flaschen-Förderband (PWM)',
    description: '',
    parts: [
      {
        type: 'conveyor',
        label: 'Flaschen-Förderband',
        motor: { label: 'Motor', signal: CONVEYOR.motor, pinNote: 'Arduino ' + CONVEYOR.motorArduino },
        lamp: { label: 'Band läuft', signal: CONVEYOR.lamp, pinNote: 'Arduino ' + CONVEYOR.lampArduino, color: '#3ddc6a' },
        start: { label: CONVEYOR.buttons.start.label, signal: CONVEYOR.buttons.start.pin, pinNote: 'Arduino ' + CONVEYOR.buttons.start.arduino },
        stop: { label: CONVEYOR.buttons.stop.label, signal: CONVEYOR.buttons.stop.pin, pinNote: 'Arduino ' + CONVEYOR.buttons.stop.arduino },
        faster: { label: CONVEYOR.buttons.faster.label, signal: CONVEYOR.buttons.faster.pin, pinNote: 'Arduino ' + CONVEYOR.buttons.faster.arduino },
        slower: { label: CONVEYOR.buttons.slower.label, signal: CONVEYOR.buttons.slower.pin, pinNote: 'Arduino ' + CONVEYOR.buttons.slower.arduino },
      },
    ],
    info: conveyorInfo(),
  },
  {
    id: 'wassertank',
    group: 'ADC',
    title: 'Wassertank mit Füllstandssensor (ADC)',
    description: '',
    parts: [
      {
        type: 'tank',
        label: 'Wassertank',
        sensor: { label: 'Füllstandssensor', signal: TANK.sensor, pinNote: 'Arduino ' + TANK.sensorArduino, channel: TANK.sensorChannel },
        pump: { label: 'Pumpe', signal: TANK.pump, pinNote: 'Arduino ' + TANK.pumpArduino },
      },
    ],
    info: tankInfo(),
  },
  {
    id: 'daemmerung',
    group: 'ADC',
    title: 'Dämmerungsschalter (ADC)',
    description: '',
    parts: [
      {
        type: 'dusk',
        label: 'Dämmerungsschalter',
        sensor: { label: 'Lichtsensor', signal: DUSK.sensor, pinNote: 'Arduino ' + DUSK.sensorArduino, channel: DUSK.sensorChannel },
        lamp: { label: 'Straßenlampe', signal: DUSK.lamp, pinNote: 'Arduino ' + DUSK.lampArduino, color: '#ffd23f' },
      },
    ],
    info: duskInfo(),
  },
  {
    id: 'kinosaal',
    group: 'DAC',
    title: 'Kinosaal mit dimmbarem Licht (DAC)',
    description: '',
    parts: [{ type: 'cinema', label: 'Kinosaal' }],
    info: cinemaInfo(),
  },
  {
    id: 'rfid-zutritt',
    group: 'UART',
    title: 'Zutritt mit RFID-Karte (UART)',
    description: '',
    parts: [{ type: 'rfid', label: 'Zutritt mit RFID-Karte' }],
    info: rfidInfo(),
  },  {
    id: 'wetterstation-mqtt',
    group: 'MQTT',
    title: 'Wetterstation mit MQTT (UART + WLAN-Modul)',
    description: '',
    parts: [{ type: 'weather', label: 'Wetterstation mit MQTT' }],
    info: weatherInfo(),
  },  {
    id: 'meldeleuchten',
    group: 'SPI',
    title: 'Meldeleuchten mit Schieberegister (SPI)',
    description: '',
    parts: [{ type: 'shiftreg', label: 'Meldeleuchten mit Schieberegister 74HC595' }],
    info: shiftRegInfo(),
  },  {
    id: 'i2c-ampel',
    group: 'I2C',
    title: 'Ampel über I2C-Portexpander (I2C)',
    description: '',
    parts: [{ type: 'pcf8574', label: 'Ampel über I2C-Portexpander PCF8574' }],
    info: pcfInfo(),
  },];

/** Beschreibungen in der Sprache l (SCENARIOS trägt die deutschen); die Webview bekommt die englischen dazu. */
const INFOS: Readonly<Record<string, () => ScenarioInfo>> = {
  schrittmotor: stepperInfo,
  codeschloss: keypadInfo,
  bahnuebergang: crossingInfo,
  drehzahl: rpmInfo,
  'foerderband-zaehler': bottlesInfo,
  markise: awningInfo,
  servomotor: servomotorInfo,
  'servo-schranke': servoInfo,
  foerderband: conveyorInfo,
  wassertank: tankInfo,
  daemmerung: duskInfo,
  kinosaal: cinemaInfo,
  'rfid-zutritt': rfidInfo,
  'wetterstation-mqtt': weatherInfo,
  meldeleuchten: shiftRegInfo,
  'i2c-ampel': pcfInfo,
};
export function scenarioInfos(l: Lang): Record<string, ScenarioInfo> {
  const before = getLang();
  setLang(l);
  try { return Object.fromEntries(Object.entries(INFOS).map(([id, f]) => [id, f()])); } finally { setLang(before); }
}

export const DEFAULT_SCENARIO = 'blinkly';
