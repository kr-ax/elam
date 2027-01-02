/**
 * „Eigener Aufbau“ (seit 0.17.0): Aufbau-Datei `*.machinula` (bis 0.36.1 `*.elam` mit dem Schlüssel "elam") lesen und prüfen, Netze bilden und die Schaltung rechnen.
 *
 * Datei (JSON):
 *   { "machinula": 2, "titel": "…", "aufgabe": "…",
 *     "bauteile": [ { "id": "LED1", "typ": "led", "x": 760, "y": 320, "drehung": 0, "eig": { "farbe": "rot" } }, … ],
 *     "draehte":  [ [ "Platine:D7", "R1:1", "gruen", [[x, y], …] ], … ],
 * Seit 0.18.2 (Format 2) schreibt Machinula nur ASCII (Schlüssel "draehte", Farben gruen/weiss/tuerkis, freie Texte als \uXXXX);
 * Format 1 mit "drähte", "grün", "weiß", "türkis" wird weiter gelesen und beim nächsten Speichern umgeschrieben.
 *     "texte":    [ { "text": "Ampel", "x": 600, "y": 80, "groesse": 16, "farbe": "#ffffff" } ] }   (seit 0.17.3)
 * Anschlüsse heißen `Bauteil:Pin`; an der Platine `Platine:<Leistenpin | Arduino-Name | Port-Pin | GND | 3V3 | 5V>`.
 * Draht mit Farbe "keine" wird nicht gezeichnet (Bauteil steckt direkt im Steckbrett, seit 0.17.2).
 *
 * Rechenmodell (bewusst einfach, keine SPICE-Simulation):
 *  - Drähte und geschlossene Kontakte (Taster, Schalter, Reedkontakt) verbinden widerstandslos → Netze/Gruppen.
 *    Steckbrett: Löcher a–e einer Spalte, f–j einer Spalte und jede Versorgungsschiene sind je ein Knoten.
 *  - Feste Spannungen: GND 0 V, 3V3 3,3 V, 5V 5 V. Port-Pin als Ausgang: 3,3 V bzw. 0 V über 40 Ω;
 *    Eingang mit Pull-up/Pull-down: 40 kΩ nach 3,3 V bzw. 0 V; sonst hochohmig.
 *  - Widerstand, Poti, LDR (1 MΩ dunkel … 1 kΩ hell, logarithmisch) als Widerstände; LEDs (auch RGB, 7-Segment,
 *    LED-Balken) als Dioden mit U_F und 15 Ω (iterativ ein-/ausgeschaltet); TMP36: U = 0,5 V + 10 mV/°C, wenn + an
 *    Versorgung und − an GND; Relais-Modul: Eingang S 1 kΩ nach −; I2C-Modul LCD 1602 mit 4,7-kΩ-Pull-ups.
 *  - Bausteine (74HC595, PCF8574, LCD 1602) rechnet die Szene (`aufbau.ts`); sie gibt deren Ausgänge als zusätzliche
 *    Quellen herein (`SolveInput.extra`).
 *  - Kondensator (seit 0.22.0): zeitabhängig mit festem Zeitschritt dt (Rückwärts-Euler): C/dt als Leitwert in Reihe
 *    mit der Spannung des vorigen Schritts (`SolveInput.dt`, `capV`). Ohne dt ist der Kondensator offen.
 *  - Digitaleingang (seit 0.22.0): sicher LOW bis V_IL = 0,3·VDD (0,99 V), sicher HIGH ab V_IH = 0,7·VDD (2,31 V),
 *    dazwischen unbestimmt („mid“); geschaltet wird um VDD/2 mit 200 mV Hysterese (`SolveInput.inPrev`).
 *  - Diode 1N4148 (seit 0.22.0): U_F 0,7 V + 2 Ω. Transistor BC547: Basis-Emitter als Diode (0,68 V + 40 Ω), Kollektor
 *    gesättigt (0,08 V + 1,2 Ω) oder, wenn der Basisstrom dafür nicht reicht, I_C = B · I_B mit B = 200.
 *  - Zweige (`SolveInput.branches`): Spannung + Leitwert zwischen zwei Knoten – Motorwicklung mit Gegenspannung, Schalter
 *    der H-Brücken im DRV8833, Spulen des Schrittmotors. Ohne Induktivität: Spannungsspitzen beim Abschalten fehlen.
 *  - Spule (seit 0.24.0): L mit R_DC, Kernverlusten und Eigenkapazität aus dem Datenblatt, gleiche Zeitrechnung wie beim Kondensator.
 *  - Netz ohne Verbindung zu einer Spannungsquelle → „offen“; feste Quellen mit verschiedener Spannung in einer
 *    Gruppe → „Kurzschluss“; Strom aus einem Port-Pin über 25 mA → „überlastet“.
 *  - Strom je Draht (für die Stromfluss-Anzeige, seit 0.17.3): Ströme der Bauteile an ihren Anschlüssen, im Netz
 *    entlang eines Spannbaums der Drähte und Kontakte verteilt (bei Maschen nur ein Weg).
 */
import { DEC, T } from '../i18n.ts';
import { HC_VIH5, LOGIK_NAME, LOGIK_TYPES, logikAus, logikEin } from './logik.ts';
import { BOARD_PINS, LOCKED, findBoardPin, isPortPin } from './nucleo-board.ts';

export const VDD = 3.3;
export const R_OUT = 40;
export const R_PULL = 40_000;
export const I_MAX_PIN = 0.025;
export const LED_RS = 15;
export const LED_VF: Readonly<Record<string, number>> = { rot: 1.9, gelb: 2.0, gruen: 2.1, blau: 2.9, weiss: 2.9 };
export const LED_I_MAX = 0.02;
/** Eingangsschwellen STM32C031 (DS13867, I/O-Kennwerte): sicher LOW bis V_IL, sicher HIGH ab V_IH */
export const V_IL = 0.3 * VDD;
export const V_IH = 0.7 * VDD;
/** Hysterese des Schmitt-Triggers; Schaltpunkte VDD/2 ± V_HYS/2 */
export const V_HYS = 0.2;
export const V_SW_UP = VDD / 2 + V_HYS / 2;
export const V_SW_DN = VDD / 2 - V_HYS / 2;
/** Schaltschwellen der Dioden-Suche in solve(): leitend ab U_F + V_ON, sperrt erst unter I_ON (deutlich über dem Leck von 1e-12 S je Knoten) */
const V_ON = 5e-4, I_ON = 1e-10;
/** Erster Zeitschritt für Kondensatoren in s; danach passt ihn die Szene an die Kurve an (Szene „Eigener Aufbau“) */
export const CAP_STEP = 1e-4;

// TLC555 (TI SLFS043, Kennwerte bei VDD = 3 V bzw. 5 V, 25 °C, typisch)
/** RESET unter dieser Spannung setzt zurück */
export const T555_RESET = 1.1;
/** kleinste Versorgungsspannung */
export const T555_VMIN = 2;
/** Innenwiderstände: Ausgang LOW (0,07 V bei 1 mA), Entladeschalter (0,03 V bei 1 mA) */
export const T555_ROL = 70;
export const T555_RDIS = 30;
/** Ausgang HIGH: 0,15 V Abfall bei 0,3 mA (3 V) bzw. 0,2 V bei 1 mA (5 V) */
export const t555Roh = (vdd: number): number => (vdd < 4 ? 500 : 200);
/** Teiler aus drei gleichen Widerständen (je etwa 100 kΩ): Leerlauf ⅔ VDD, Innenwiderstand an CONT ⅔ · 100 kΩ */
export const T555_RCONT = 200_000 / 3;
/** Spannungen am TLC555 gegen seinen GND; null = offen */
export interface T555In { vdd: number; reset: number | null; trig: number | null; thres: number | null; cont: number | null }
/**
 * Nächster Zustand des Flipflops (Funktionstabelle im Datenblatt): RESET geht vor, dann TRIG < ½ CONT (setzt), dann
 * THRES > CONT (setzt zurück), sonst unverändert. Offener RESET gilt als LOW: Das Datenblatt verlangt einen festen Pegel.
 */
export function t555Next(q: boolean, u: T555In): boolean {
  const cont = u.cont ?? (2 / 3) * u.vdd;
  if ((u.reset ?? 0) < T555_RESET) return false;
  if (u.trig !== null && u.trig < cont / 2) return true;
  if (u.thres !== null && u.thres > cont) return false;
  return q;
}

// Aktoren (seit 0.22.0)
/** 1N4148: etwa 0,72 V bei 10 mA, 0,9 V bei 100 mA; Dauerstrom höchstens 200 mA */
export const D_VF = 0.7, D_RS = 2, D_IMAX = 0.2;
/** BC547B (onsemi): U_BE 0,7 V bei I_B 0,5 mA, 0,9 V bei 5 mA; U_CEsat 90 mV bei 10 mA, 200 mV bei 100 mA; B ≈ 200; I_C höchstens 100 mA */
export const T_VBE = 0.68, T_RB = 40, T_VCE = 0.08, T_RCE = 1.2, T_B = 200, T_ICMAX = 0.1;
/** Kleinmotor Bauform 130 (Pololu 1117: bei 6 V 11500 1/min und 70 mA im Leerlauf, 800 mA blockiert): R = 7,5 Ω, Gegenspannung je 1/min */
export const MOT_R = 7.5, MOT_KE = (6 - 0.07 * 7.5) / 11500, MOT_I0 = 0.07;
/** angenommen: Losbrechstrom, Last durch den Flügel (A je V² Gegenspannung), Anlauf-Zeitkonstante in s */
export const MOT_ISTART = 0.15, MOT_KF = 0.014, MOT_TAU = 0.1;
/** DRV8833 (TI SLVSAR1): Schalter nach VCC 0,2 Ω, nach GND 0,16 Ω, Pull-down der Eingänge 150 kΩ, Versorgung ab 2,7 V; Pull-up an EEP angenommen */
export const DRV_RH = 0.2, DRV_RL = 0.16, DRV_RPD = 150_000, DRV_VMIN = 2.7, DRV_REEP = 47_000;
/** ULN2003A (TI SLRS027): U_CE 0,9 V bei 100 mA, Eingang 2,7 kΩ + zwei Basis-Emitter-Strecken; schaltet hier ab 2 V */
export const ULN_VCE = 0.9, ULN_RIN = 2700, ULN_VBE = 1.4, ULN_VON = 2;
/** 28BYJ-48: 50 Ω je Spule, 4096 Halbschritte je Umdrehung (5,625°/64); Schritte je s aus dem Stand / nach Beschleunigen (Datenblatt: mindestens) */
export const ST_RCOIL = 50, ST_STEPS = 4096, ST_FSTART = 600, ST_FMAX = 1000;
/** angenommen: So lange (s) muss ein Spulenmuster anliegen, damit der Läufer folgt (Pins werden nacheinander geschaltet) */
export const ST_SETTLE = 2e-4;
/** Stellung des Läufers (0 … 7 Halbschritte) für ein Spulenmuster (Bit 0 = A … Bit 3 = D); null = keine eindeutige Stellung */
export function coilPhase(pat: number): number | null {
  const x = (pat & 1) - ((pat >> 2) & 1), y = ((pat >> 1) & 1) - ((pat >> 3) & 1);
  return x === 0 && y === 0 ? null : (Math.round(Math.atan2(y, x) / (Math.PI / 4)) + 8) % 8;
}

export type PartType =
  | 'widerstand' | 'led' | 'rgb-led' | 'taster' | 'schalter' | 'poti' | 'verteiler'      // 0.17.0
  | 'steckbrett' | 'ldr' | 'tmp36' | 'reed' | 'summer' | 'servo' | 'relais' | 'siebenseg' | 'ledbalken'   // 0.17.2
  | 'hc595' | 'pcf8574' | 'lcd1602'                                                        // 0.17.4
  | 'kondensator' | 'tlc555' | 'dip8' | 'endschalter' | 'gabel' | 'pir' | 'drehgeber' | 'ultraschall'
  | 'bc547' | 'diode' | 'motor' | 'drv8833' | 'schrittmotor'                                 // 0.22.0
  | 'lm75' | 'bh1750' | 'ds3231' | 'at24c02'                                                 // 0.23.0
  | 'hc165' | 'mcp3008' | 'spule' | 'hct125' | 'max7219'                                      // 0.24.0
  | 'tastatur' | 'rfid' | 'ntc' | 'hc00' | 'hc08' | 'hc32' | 'hc86' | 'hc14' | 'hc74'           // 0.34.0
  | 'wlan';                                                                                    // 0.35.0

/** 74HC mit vier Gattern (DIP-14, Pin 1 … 14) */
const G4 = ['1A', '1B', '1Y', '2A', '2B', '2Y', 'GND', '3Y', '3A', '3B', '4Y', '4A', '4B', 'VCC'];
const SEG = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'dp'];
const BAR = Array.from({ length: 10 }, (_, i) => i + 1);
/** Anschlüsse je Bauteil (Steckbrett: nur Muster, siehe `validPin`) */
export const PART_PINS: Readonly<Record<PartType, readonly string[]>> = {
  widerstand: ['1', '2'], led: ['A', 'K'], 'rgb-led': ['R', 'G', 'B', 'K'], taster: ['1', '2'],
  schalter: ['1', '2', '3'], poti: ['1', 'S', '2'], verteiler: ['-', '+'],
  steckbrett: [],
  ldr: ['1', '2'], tmp36: ['+', 'U', '-'], reed: ['1', '2'], summer: ['+', '-'], servo: ['GND', 'V+', 'PWM'],
  relais: ['S', '+', '-'], siebenseg: [...SEG, 'COM', 'COM2'], ledbalken: [...BAR.map((i) => 'A' + i), ...BAR.map((i) => 'K' + i)],
  hc595: ['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7', 'GND', 'Q7S', 'MR', 'SHCP', 'STCP', 'OE', 'DS', 'Q0', 'VCC'],
  pcf8574: ['A0', 'A1', 'A2', 'P0', 'P1', 'P2', 'P3', 'GND', 'P4', 'P5', 'P6', 'P7', 'INT', 'SCL', 'SDA', 'VCC'],
  lcd1602: ['GND', 'VCC', 'SDA', 'SCL'],
  kondensator: ['1', '2'],
  tlc555: ['GND', 'TRIG', 'OUT', 'RESET', 'CONT', 'THRES', 'DISCH', 'VDD'],   // DIP-8, Pin 1 … 8
  dip8: Array.from({ length: 16 }, (_, i) => String(i + 1)),   // Schalter n: Pin n ↔ Pin 17 − n
  endschalter: ['COM', 'NO', 'NC'], gabel: ['VCC', 'GND', 'DO'], pir: ['VCC', 'OUT', 'GND'],
  drehgeber: ['CLK', 'DT', 'SW', '+', 'GND'], ultraschall: ['VCC', 'Trig', 'Echo', 'GND'],
  bc547: ['C', 'B', 'E'], diode: ['A', 'K'], motor: ['1', '2'],
  drv8833: ['IN1', 'IN2', 'VCC', 'GND', 'IN3', 'IN4', 'EEP', 'OUT1', 'OUT2', 'OUT3', 'OUT4', 'ULT'],
  schrittmotor: ['IN1', 'IN2', 'IN3', 'IN4', '-', '+'],
  lm75: ['VCC', 'GND', 'SDA', 'SCL', 'OS'], bh1750: ['VCC', 'GND', 'SCL', 'SDA', 'ADDR'],   // Module CJMCU-75 und GY-302
  ds3231: ['32K', 'SQW', 'SCL', 'SDA', 'VCC', 'GND'],            // Modul ZS-042
  at24c02: ['A0', 'A1', 'A2', 'GND', 'SDA', 'SCL', 'WP', 'VCC'],   // DIP-8, Pin 1 … 8
  // DIP-16, Pin 1 … 16; /Q7 = invertierter Ausgang
  hc165: ['PL', 'CP', 'D4', 'D5', 'D6', 'D7', '/Q7', 'GND', 'Q7', 'DS', 'D0', 'D1', 'D2', 'D3', 'CE', 'VCC'],
  mcp3008: ['CH0', 'CH1', 'CH2', 'CH3', 'CH4', 'CH5', 'CH6', 'CH7', 'DGND', 'CS', 'DIN', 'DOUT', 'CLK', 'AGND', 'VREF', 'VDD'],
  spule: ['1', '2'],
  hct125: ['1OE', '1A', '1Y', '2OE', '2A', '2Y', 'GND', '3Y', '3A', '3OE', '4Y', '4A', '4OE', 'VCC'],   // DIP-14, Pin 1 … 14
  // Modul FC-16: Eingang rechts, Ausgang links (…2 = am Ausgang, innen durchverbunden)
  max7219: ['CLK', 'CS', 'DIN', 'GND', 'VCC', 'CLK2', 'CS2', 'DOUT', 'GND2', 'VCC2'],
  tastatur: ['R1', 'R2', 'R3', 'R4', 'C1', 'C2', 'C3', 'C4'],
  rfid: ['VCC', 'READ', 'D0', 'D1', 'FORM', 'TIR', 'GND', 'RES', 'ANT1', 'ANT2', 'CP'],   // ID-12LA auf Adapterplatine: Reihe unten, Reihe oben
  ntc: ['1', '2'],
  wlan: ['5V', 'GND', '3V3', '4', '3', '2', '1', '0', '5', '6', '7', '8', '9', '10', '20', '21'],   // ESP32-C3 SuperMini: Reihe links, Reihe rechts (USB oben)
  hc00: G4, hc08: G4, hc32: G4, hc86: G4,
  hc14: ['1A', '1Y', '2A', '2Y', '3A', '3Y', 'GND', '4Y', '4A', '5Y', '5A', '6Y', '6A', 'VCC'],
  hc74: ['/1RD', '1D', '1CP', '/1SD', '1Q', '/1Q', 'GND', '/2Q', '2Q', '/2SD', '2CP', '2D', '/2RD', 'VCC'],   // / = wirkt bei LOW bzw. invertiert
};
export const PART_NAMES: Readonly<Record<PartType, string>> = {
  widerstand: 'Widerstand', led: 'LED', 'rgb-led': 'RGB-LED', taster: 'Taster', schalter: 'Schiebeschalter', poti: 'Poti', verteiler: 'Verteiler',
  steckbrett: 'Steckbrett', ldr: 'Lichtsensor (LDR)', tmp36: 'Temperatursensor TMP36', reed: 'Reedkontakt', summer: 'Summer',
  servo: 'Servo SG90', relais: 'Relais-Modul', siebenseg: '7-Segment-Anzeige', ledbalken: 'LED-Balken',
  hc595: 'Schieberegister 74HC595', pcf8574: 'Portexpander PCF8574', lcd1602: 'LCD 1602 (I2C)',
  kondensator: 'Kondensator', tlc555: 'Timer TLC555',
  dip8: 'DIP-Schalter 8-fach', endschalter: 'Endschalter', gabel: 'Gabellichtschranke', pir: 'Bewegungsmelder HC-SR501',
  drehgeber: 'Drehgeber KY-040', ultraschall: 'Ultraschallsensor HC-SR04P',
  bc547: 'Transistor BC547', diode: 'Diode 1N4148', motor: 'Kleinmotor', drv8833: 'Motortreiber DRV8833', schrittmotor: 'Schrittmotor 28BYJ-48',
  lm75: 'Temperatursensor LM75 (I2C)', bh1750: 'Lichtsensor BH1750 (I2C)',
  ds3231: 'Echtzeituhr DS3231 (I2C)', at24c02: 'EEPROM 24C02 (I2C)',
  hc165: 'Schieberegister 74HC165 (Eingänge)', mcp3008: 'A/D-Wandler MCP3008 (SPI)', spule: 'Spule',
  hct125: 'Pegelwandler 74HCT125', max7219: 'LED-Matrix 8×8 (MAX7219)',
  tastatur: 'Matrixtastatur 4×4', rfid: 'RFID-Leser ID-12LA (UART)', ntc: 'Temperaturwiderstand NTC 10 kΩ', wlan: 'WLAN-Modul ESP32-C3 (UART)',
  hc00: '4 NAND-Gatter 74HC00', hc08: '4 UND-Gatter 74HC08', hc32: '4 ODER-Gatter 74HC32', hc86: '4 EXOR-Gatter 74HC86',
  hc14: '6 Inverter mit Schmitt-Trigger 74HC14', hc74: '2 D-Flipflops 74HC74',
};
/** alle Typen, die das Rechenmodell kennt (die Datei darf sie enthalten) */
export const MODEL_TYPES = Object.keys(PART_PINS) as PartType[];
/** noch ohne Bild/Bibliothekseintrag (kommt mit der Oberfläche) */
export const HIDDEN_TYPES: readonly PartType[] = [];
/** Typen in der Bauteil-Bibliothek */
export const PART_TYPES = MODEL_TYPES.filter((t) => !HIDDEN_TYPES.includes(t));
/** Pull-up-Widerstände auf den Modulen (Gabellichtschranke DO, Drehgeber CLK/DT) */
export const R_MODUL = 10_000;
/** Ultraschall: Schalllaufzeit hin und zurück bei 343 m/s, Pause vom Trig-Ende bis Echo, Mindestlänge des Trig-Pulses */
export const US_S_PER_CM = 0.02 / 343;
export const US_DELAY = 450e-6;
export const US_TRIG = 10e-6;
export const US_MIN = 2, US_MAX = 400;
export const usCm = (x: unknown): number => Math.min(US_MAX, Math.max(US_MIN, num(x, 20)));
/** DIP-Schalter: Startstellung als Zahl, Bit 0 = Schalter 1 */
export const dipStart = (p: AufbauPart, n: number): boolean => ((num(p.eig.stellung, 0) >> (n - 1)) & 1) === 1;
/**
 * Schaltkontakte der Eingabe-Bauteile (seit 0.22.0): Anschlusspaar und Name des Zustands in `closed`
 * (`inv` = Öffner, geschlossen bei false).
 */
export function partContacts(p: AufbauPart): Array<{ a: string; b: string; key: string; inv?: boolean }> {
  if (p.typ === 'dip8') return Array.from({ length: 8 }, (_, i) => ({ a: String(i + 1), b: String(16 - i), key: `${p.id}:${i + 1}` }));
  if (p.typ === 'endschalter') return [{ a: 'COM', b: 'NO', key: p.id }, { a: 'COM', b: 'NC', key: p.id, inv: true }];
  if (p.typ === 'tastatur') return Array.from({ length: 16 }, (_, k) => ({ a: 'R' + ((k >> 2) + 1), b: 'C' + ((k & 3) + 1), key: `${p.id}:${k}` }));
  if (p.typ === 'drehgeber') return ['CLK', 'DT', 'SW'].map((q) => ({ a: q, b: 'GND', key: `${p.id}:${q}` }));
  return [];
}
/** Bauteile mit I2C-Anschluss SDA/SCL */
export const I2C_TYPES: readonly PartType[] = ['pcf8574', 'lcd1602', 'lm75', 'bh1750', 'ds3231', 'at24c02'];
/** I2C-Adresse aus `eig.adresse` ("0x48" oder Zahl), sonst `def` */
export function i2cAddr(p: AufbauPart, def: number): number {
  const a = String(p.eig.adresse ?? '');
  const n = a.toLowerCase().startsWith('0x') ? parseInt(a, 16) : Number(a);
  return Number.isFinite(n) && n > 0 && n < 128 ? n : def;
}
/** Kapazität in F aus `eig.uf` (µF, Vorgabe 10 µF) */
export const capFarad = (p: AufbauPart): number => Math.max(1e-12, num(p.eig.uf, 10) * 1e-6);
/**
 * Spulen der Reihe Bourns RLB1014 (seit 0.24.0): Induktivität in mH → [R_DC in Ω (höchstens), I_DC in mA (höchstens),
 * Eigenresonanz in MHz (mindestens), Güte Q, Messfrequenz der Güte in kHz].
 */
export const SPULEN: Readonly<Record<string, readonly [number, number, number, number, number]>> = {
  0.1: [0.85, 350, 3.2, 45, 796], 0.22: [1.3, 280, 2.1, 40, 796], 0.47: [2.3, 210, 1.55, 35, 796], 1: [4.1, 160, 0.9, 50, 252], 2.2: [8.4, 110, 0.55, 50, 252],
  4.7: [14, 65, 0.38, 45, 252], 10: [32, 45, 0.3, 50, 79.6], 22: [58, 28, 0.22, 45, 79.6], 47: [150, 20, 0.16, 35, 79.6], 100: [300, 14, 0.1, 30, 79.6],
};
export interface Spule { mH: number; L: number; R: number; Imax: number; /** Eigenkapazität */ C: number; /** Kernverluste als Widerstand parallel */ Rp: number }
/**
 * Kennwerte aus `eig.mh` (Vorgabe 10 mH); andere Werte bekommen die Kennwerte der nächsten Spule der Reihe.
 * Eigenkapazität aus der Eigenresonanz: C = 1 / ((2πf)² · L). Kernverluste aus der Güte: Bei der Messfrequenz ist der gesamte
 * Verlustwiderstand X/Q; was über R_DC hinausgeht, steht als Rp = X² / (X/Q − R_DC) parallel.
 */
export function spule(p: AufbauPart): Spule {
  const mH = Math.min(100, Math.max(0.1, num(p.eig.mh, 10))), L = mH / 1000;
  const d = (k: string): number => Math.abs(Math.log(Number(k) / mH));
  const [R, I, f, Q, fq] = SPULEN[Object.keys(SPULEN).reduce((a, b) => (d(b) < d(a) ? b : a))];
  const X = 2 * Math.PI * fq * 1e3 * L;
  return { mH, L, R, Imax: I / 1000, C: 1 / ((2 * Math.PI * f * 1e6) ** 2 * L), Rp: X * X / Math.max(1e-3, X / Q - R) };
}
/** Maßstab, mit dem Spulenströme neben den Kondensatorspannungen stehen (1 mA ≙ 1 V), für die Fehlergrenze der Zeitrechnung */
export const L_SCALE = 1000;
/** MCP3008 (Microchip DS21295): Versorgung ab 2,7 V, höchster SPI-Takt bei 2,7 V und 5 V; für 3,3 V nennt das Datenblatt keinen Wert */
export const MCP_VMIN = 2.7, MCP_FLOW = 1.35e6, MCP_F5 = 3.6e6;
/** MAX7219: Versorgung ab 4,0 V, HIGH ab 3,5 V, Takt höchstens 10 MHz; 74HCT125: Versorgung ab 4,5 V, HIGH ab 2,0 V */
export const MAX_VMIN = 4, MAX_VIH = 3.5, MAX_FCLK = 10e6, HCT_VMIN = 4.5, HCT_VIH = 2;
/** Strom, den der 5-V-Anschluss der Platine über USB liefert */
export const I_MAX_5V = 0.5;
/** erlaubte Spannung an einem Port-Pin (DS13867): −0,3 V bis 5,5 V (FT-Pins als Digitaleingang) */
export const PIN_VMIN = -0.3, PIN_VMAX = 5.5;
/** Steckbrett: 30 Spalten, Löcher a–j, Schienen o+ o− (oben) und u+ u− (unten) mit je 30 Löchern */
export const BB_COLS = 30;

export function validPin(typ: PartType, pin: string): boolean {
  if (typ !== 'steckbrett') return PART_PINS[typ].includes(pin);
  const m = /^([a-j])(\d{1,2})$/.exec(pin) ?? /^([ou][+-])(\d{1,2})$/.exec(pin);
  return !!m && Number(m[2]) >= 1 && Number(m[2]) <= BB_COLS;
}

/** Knoten eines Bauteil-Anschlusses (Steckbrett: Streifen bzw. Schiene) */
export function partNode(id: string, typ: PartType, pin: string): string {
  if (typ === 'siebenseg' && pin === 'COM2') return id + ':COM';   // beide COM-Pins sind innen verbunden
  if (typ === 'max7219' && pin.endsWith('2')) return id + ':' + pin.slice(0, -1);   // Eingang und Ausgang des Moduls sind durchverbunden
  if (typ !== 'steckbrett') return id + ':' + pin;
  const m = /^([a-j])(\d{1,2})$/.exec(pin);
  if (m) return `${id}:S${Number(m[2])}${m[1] <= 'e' ? 'o' : 'u'}`;
  return id + ':' + pin.slice(0, 2);
}

export interface AufbauPart {
  id: string;
  typ: PartType;
  x: number;
  y: number;
  drehung: 0 | 90 | 180 | 270;
  eig: Record<string, string | number | boolean>;
  /** Seit 0.18.0: Bezeichnung verschoben um [dx, dy] gegenüber der Grundlage (über dem Bauteil); fehlt = Grundlage */
  bez?: [number, number];
}
export interface AufbauWire { from: string; to: string; farbe: string; punkte: Array<[number, number]> }
export interface AufbauText { text: string; x: number; y: number; groesse: number; farbe: string }
export interface AufbauConfig { titel: string; aufgabe: string; bauteile: AufbauPart[]; draehte: AufbauWire[]; texte: AufbauText[] }
/**
 * Auffälligkeit im Versuchsaufbau. Seit 0.18.0 mit Bezug zum Bauteil (part, „Platine“ für Stifte der Platine, dann pin
 * = Port-Pin bzw. Signal) und einem Satz „So behebst du es“ (fix), damit der Prüfkasten zum Bauteil springen kann.
 */
export interface Problem { level: 'fehler' | 'warnung' | 'hinweis'; text: string; part?: string; pin?: string; fix?: string }

export function num(v: unknown, d: number): number { const n = Number(v); return Number.isFinite(n) ? n : d; }

/** Koordinate aus der Datei; begrenzt, damit ein Tippfehler die Zeichnung nicht sprengt (seit 0.27.0) */
const koord = (v: unknown): number => Math.max(-1e5, Math.min(1e5, num(v, 0)));

export function normColor(c: unknown): string {
  const s = String(c ?? '').toLowerCase().replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/ä/g, 'ae').replace(/ö/g, 'oe');
  return Object.hasOwn(LED_VF, s) ? s : 'rot';
}

/** Titel einer Datei ohne Titel: gehört zum Format und steht so in der Datei; übersetzt wird er erst beim Anzeigen (`T`) */
export const NO_TITLE = 'Ohne Titel';

/** Liest die Datei. `errors` = Fehler, wegen derer der Aufbau nicht benutzt werden kann. */
/** Manche Editoren setzen beim Speichern ein unsichtbares Zeichen an den Anfang (UTF-8 mit BOM), JSON.parse lehnt es ab */
export const ohneBom = (text: string): string => text.replace(/^\uFEFF/, '');

export function parseAufbau(text: string): { config: AufbauConfig | null; errors: string[] } {
  let raw: any;
  try { raw = JSON.parse(ohneBom(text)); } catch (e) { return { config: null, errors: [T('Datei ist kein gültiges JSON: {0}', (e as Error).message)] }; }
  if (!raw || typeof raw !== 'object') return { config: null, errors: [T('Datei enthält kein JSON-Objekt.')] };
  const errors: string[] = [];
  const bauteile: AufbauPart[] = [];
  const ids = new Set<string>();
  for (const [i, p] of (Array.isArray(raw.bauteile) ? raw.bauteile : []).entries()) {
    const id = String(p?.id ?? '').trim();
    const typ = String(p?.typ ?? '').trim().toLowerCase() as PartType;
    if (!id || !/^[A-Za-z][A-Za-z0-9_]{0,11}$/.test(id)) { errors.push(T('Bauteil {0}: ungültige id „{1}“ (Buchstabe, dann Buchstaben/Ziffern, höchstens 12 Zeichen).', i + 1, id)); continue; }
    if (id.toLowerCase() === 'platine') { errors.push(T('Die id „Platine“ ist für das NUCLEO reserviert.')); continue; }
    if (ids.has(id)) { errors.push(T('Bauteil-id „{0}“ kommt doppelt vor.', id)); continue; }
    if (!MODEL_TYPES.includes(typ)) { errors.push(T('Bauteil {0}: unbekannter Typ „{1}“ (möglich: {2}).', id, p?.typ ?? '', PART_TYPES.join(', '))); continue; }
    ids.add(id);
    const d = num(p.drehung, 0);
    const bez = Array.isArray(p.bez) && p.bez.length === 2 && p.bez.every((v: unknown) => Number.isFinite(Number(v))) ? [koord(p.bez[0]), koord(p.bez[1])] as [number, number] : undefined;
    bauteile.push({ id, typ, x: koord(p.x), y: koord(p.y), drehung: (d === 90 || d === 180 || d === 270 ? d : 0), eig: p.eig && typeof p.eig === 'object' ? { ...p.eig } : {}, ...(bez ? { bez } : {}) });
  }
  const draehte: AufbauWire[] = [];
  const list = Array.isArray(raw['drähte']) ? raw['drähte'] : Array.isArray(raw.draehte) ? raw.draehte : [];
  for (const [i, w] of list.entries()) {
    if (!Array.isArray(w) || w.length < 2) { errors.push(T('Draht {0}: erwartet [von, nach, farbe, punkte].', i + 1)); continue; }
    const from = String(w[0] ?? '').trim(), to = String(w[1] ?? '').trim();
    const pts: Array<[number, number]> = Array.isArray(w[3]) ? w[3].filter((q: unknown) => Array.isArray(q) && q.length === 2).map((q: number[]) => [koord(q[0]), koord(q[1])] as [number, number]) : [];
    let ok = true;
    for (const t of [from, to]) {
      const msg = checkTerminal(t, bauteile);
      if (msg) { errors.push(T('Draht {0} ({1} → {2}): {3}', i + 1, from, to, msg)); ok = false; }
    }
    if (ok) draehte.push({ from, to, farbe: String(w[2] ?? ''), punkte: pts });
  }
  const texte: AufbauText[] = (Array.isArray(raw.texte) ? raw.texte : [])
    .filter((t: any) => t && typeof t === 'object' && String(t.text ?? '').trim())
    .map((t: any) => ({ text: String(t.text).slice(0, 200), x: koord(t.x), y: koord(t.y), groesse: Math.min(48, Math.max(8, num(t.groesse, 14))), farbe: /^#[0-9a-f]{6}$/i.test(String(t.farbe ?? '')) ? String(t.farbe) : '#e5e7eb' }));
  const config: AufbauConfig = {
    titel: String(raw.titel ?? '').trim() || NO_TITLE,
    aufgabe: String(raw.aufgabe ?? '').trim(),
    bauteile, draehte, texte,
  };
  return { config, errors };
}

function checkTerminal(t: string, parts: AufbauPart[]): string | null {
  const k = t.indexOf(':');
  if (k < 0) return T('Anschluss „{0}“ ohne Doppelpunkt (Bauteil:Pin).', t);
  const who = t.slice(0, k), pin = t.slice(k + 1);
  if (who.toLowerCase() === 'platine') {
    const bp = findBoardPin(pin);
    if (!bp) return T('Die Platine hat keinen Anschluss „{0}“.', pin);
    if (bp.signal === 'NC') return T('{0} ist nicht angeschlossen (NC).', bp.id);
    if (bp.signal === 'UNKLAR') return T('{0} ist nicht verwendbar (Belegung im Handbuch UM2953 unklar).', bp.id);
    if (LOCKED[bp.signal]) return T('{0} ist belegt: {1}.', bp.signal, T(LOCKED[bp.signal]));
    return null;
  }
  const p = parts.find((x) => x.id === who);
  if (!p) return T('Bauteil „{0}“ gibt es nicht.', who);
  if (!validPin(p.typ, pin)) {
    return p.typ === 'steckbrett'
      ? T('Steckbrett {0} hat kein Loch „{1}“ (a1 … j{2}, Schienen o+1, o-1, u+1, u-1 … {3}).', who, pin, BB_COLS, BB_COLS)
      : T('{0} {1} hat keinen Anschluss „{2}“ (möglich: {3}).', T(PART_NAMES[p.typ]), who, pin, PART_PINS[p.typ].join(', '));
  }
  return null;
}

/** Knoten-Name eines Anschlusses: Port-Pin "MCU:PA15", Versorgung "GND"/"3V3"/"5V", Steckbrett-Streifen, sonst "R1:1". */
export function terminalNode(t: string, parts?: readonly AufbauPart[]): string {
  const k = t.indexOf(':');
  const who = t.slice(0, k), pin = t.slice(k + 1);
  if (who.toLowerCase() === 'platine') {
    const bp = findBoardPin(pin)!;
    if (isPortPin(bp.signal)) return 'MCU:' + bp.signal;
    if (bp.signal === 'AGND') return 'GND';
    if (bp.signal === 'VDD' || bp.signal === 'IOREF' || bp.signal === 'AVDD') return '3V3';
    if (bp.signal === 'E5V' || bp.signal === '5V-USB-CHG') return '5V';
    return bp.signal;
  }
  const p = parts?.find((x) => x.id === who);
  return p ? partNode(who, p.typ, pin) : who + ':' + pin;
}

// ------------------------------------------------------------------------- Netze

export interface Circuit {
  config: AufbauConfig;
  /** alle Knoten → Netz-Nummer */
  netOf: Map<string, number>;
  netCount: number;
  /** Port-Pins im Aufbau, sortiert */
  mcuPins: string[];
  fixedNet: { gnd: number | null; v33: number | null; v5: number | null };
  /** Knoten je Draht (von, nach) */
  wireNodes: Array<[string, string]>;
}

class UF {
  p: number[];
  constructor(n: number) { this.p = Array.from({ length: n }, (_, i) => i); }
  f(a: number): number { while (this.p[a] !== a) { this.p[a] = this.p[this.p[a]]; a = this.p[a]; } return a; }
  u(a: number, b: number): void { this.p[this.f(a)] = this.f(b); }
}

export function buildCircuit(config: AufbauConfig): Circuit {
  const nodes: string[] = [];
  const idx = new Map<string, number>();
  const add = (n: string): number => { let i = idx.get(n); if (i === undefined) { i = nodes.length; nodes.push(n); idx.set(n, i); } return i; };
  for (const p of config.bauteile) for (const pin of PART_PINS[p.typ]) add(partNode(p.id, p.typ, pin));
  const wireNodes: Array<[string, string]> = config.draehte.map((w) => [terminalNode(w.from, config.bauteile), terminalNode(w.to, config.bauteile)]);
  for (const [a, b] of wireNodes) { add(a); add(b); }
  // B1 USER der Platine (PC13 gegen GND, seit 0.17.3) ist immer da
  add('MCU:PC13'); add('GND');
  const uf = new UF(nodes.length);
  for (const [a, b] of wireNodes) uf.u(idx.get(a)!, idx.get(b)!);
  const roots = new Map<number, number>();
  const netOf = new Map<string, number>();
  nodes.forEach((n, i) => { const r = uf.f(i); if (!roots.has(r)) roots.set(r, roots.size); netOf.set(n, roots.get(r)!); });
  const mcuPins = nodes.filter((n) => n.startsWith('MCU:')).map((n) => n.slice(4)).sort();
  return {
    config, netOf, netCount: roots.size, mcuPins, wireNodes,
    fixedNet: { gnd: netOf.get('GND') ?? null, v33: netOf.get('3V3') ?? null, v5: netOf.get('5V') ?? null },
  };
}

// ------------------------------------------------------------------------- Rechnen

/** Zustand eines Port-Pins aus Sicht der Schaltung */
export interface McuPinState {
  /** der Controller treibt den Pin aktiv (Push-Pull-Ausgang, Open-Drain LOW, Alternativfunktion) */
  driven: boolean;
  level: boolean;
  pull: 'none' | 'up' | 'down';
}
/** zusätzliche Quelle an einem Knoten (Ausgang eines Bausteins): Spannung V über Leitwert G */
export interface ExtraSource { node: string; V: number; G: number }

/** Zweig a → b: I = (U_a − U_b − u) · G (Motorwicklung, Schalter einer H-Brücke, Spule), seit 0.22.0 */
export interface Branch { id: string; a: string; b: string; u: number; G: number }

export interface SolveInput {
  branches?: Branch[];
  mcu: Map<string, McuPinState>;
  /** Kontakt geschlossen: Taster, Reedkontakt; Schalter: true = Stellung 2–3 */
  closed: Map<string, boolean>;
  /** Poti-Stellung 0 … 1 */
  pos: Map<string, number>;
  /** Helligkeit am LDR 0 … 1 */
  light?: Map<string, number>;
  /** Temperatur am TMP36 in °C */
  temp?: Map<string, number>;
  extra?: ExtraSource[];
  /** Zeitschritt in s seit dem letzten Stand von `capV` (fehlt = Kondensatoren offen) */
  dt?: number;
  /** Spannung je Kondensator (Anschluss 1 − 2) am Ende des vorigen Schritts; je Spule "L1#" = Strom · L_SCALE und "L1~" = Spannung */
  capV?: Map<string, number>;
  /** vorher gelesener Pegel je Eingang (für die Hysterese) */
  inPrev?: Map<string, boolean | null>;
  /** nur Spannungen, LED- und Kondensatorströme rechnen (Zwischenschritte der Zeitrechnung) */
  lite?: boolean;
}

export type NetState = 'high' | 'low' | 'mid' | 'offen' | 'kurz';
export interface SolveResult {
  /** Strom je Halbleiter (A): Diode "D1", Transistor "T1:B" (Basis), "T1:C" (Kollektor) */
  semi: Map<string, number>;
  /** Strom je Zweig (A, a → b) */
  branchI: Map<string, number>;
  /** Spannung je Netz (null = offen) */
  v: Array<number | null>;
  state: NetState[];
  /** Strom je LED (A → K, in A); RGB-LED "id:R", 7-Segment "id:a", LED-Balken "id:3" */
  led: Map<string, number>;
  /** Strom aus jedem treibenden Port-Pin (A, positiv = Pin liefert) */
  pinCurrent: Map<string, number>;
  /** Pegel, den die Schaltung an nicht getriebenen Port-Pins anlegt (null = offen) */
  external: Map<string, boolean | null>;
  /** Spannung an jedem Port-Pin (für den ADC), null = offen */
  pinVoltage: Map<string, number | null>;
  /** Strom je Draht (A, positiv = von „von“ nach „nach“) */
  wireCurrent: number[];
  /** Spannung je Kondensator (1 − 2) am Ende dieses Schritts */
  capV: Map<string, number>;
  /** Strom durch jedes Bauteil (A, Betrag; größter Strom an einem seiner Anschlüsse), seit 0.22.0 */
  partCurrent: Map<string, number>;
  /** Strom je Kondensator (A, positiv = von 1 nach 2, lädt) */
  capI: Map<string, number>;
}

interface Diode { key: string; a: number; k: number; vf: number; rs: number; semi: boolean; aNode: string; kNode: string }
const BAR_VF = (i: number): number => (i <= 6 ? 2.1 : i <= 8 ? 2.0 : 1.9);

/** Dioden (LEDs) der Schaltung */
function diodes(c: Circuit): Diode[] {
  const out: Diode[] = [];
  const d = (key: string, a: string, k: string, vf: number, rs = LED_RS, semi = false): void => { out.push({ key, a: c.netOf.get(a)!, k: c.netOf.get(k)!, vf, rs, semi, aNode: a, kNode: k }); };
  for (const p of c.config.bauteile) {
    const n = (pin: string): string => p.id + ':' + pin;
    if (p.typ === 'led') d(p.id, n('A'), n('K'), LED_VF[normColor(p.eig.farbe)]);
    if (p.typ === 'rgb-led') for (const [col, vf] of [['R', 1.9], ['G', 2.9], ['B', 2.9]] as const) d(p.id + ':' + col, n(col), n('K'), vf);
    if (p.typ === 'siebenseg') {
      const anode = String(p.eig.gemeinsam ?? 'kathode').toLowerCase().startsWith('a');
      const vf = LED_VF[normColor(p.eig.farbe)];
      for (const s of SEG) anode ? d(p.id + ':' + s, n('COM'), n(s), vf) : d(p.id + ':' + s, n(s), n('COM'), vf);
    }
    if (p.typ === 'diode') d(p.id, n('A'), n('K'), D_VF, D_RS, true);
    if (p.typ === 'bc547') d(p.id + ':B', n('B'), n('E'), T_VBE, T_RB, true);
    if (p.typ === 'schrittmotor') for (const i of [1, 2, 3, 4]) d(p.id + ':IN' + i, n('IN' + i), n('-'), ULN_VBE, ULN_RIN, true);
    if (p.typ === 'ledbalken') for (const i of BAR) d(p.id + ':' + i, n('A' + i), n('K' + i), BAR_VF(i));
  }
  return out;
}

/** LDR-Widerstand bei Helligkeit x (0 dunkel … 1 hell): 1 MΩ … 1 kΩ, logarithmisch */
export const ldrOhm = (x: number): number => 1e6 * Math.pow(1e-3, Math.min(1, Math.max(0, x)));

/** Beschriftung der Tasten 0 … 15 der Matrixtastatur, Zeile für Zeile */
export const TASTEN = '123A456B789C*0#D';
/**
 * NTC 10 kΩ (Vishay NTCLE100E3103, B25/85 = 3977 K): Widerstand bei der Temperatur in °C nach der Formel im Datenblatt,
 * R = R25 · exp(A + B/T + C/T² + D/T³) mit T in Kelvin.
 */
export const NTC_R25 = 10_000;
export const ntcOhm = (grad: number): number => {
  const T = Math.min(125, Math.max(-40, grad)) + 273.15;
  return NTC_R25 * Math.exp(-14.6337 + 4791.842 / T - 115334 / (T * T) - 3.730535e6 / (T * T * T));
};

interface Elem { kind: 'cond'; a: string; b: string; G: number }

export function solve(c: Circuit, inp: SolveInput, ledOnHint?: Set<string>): SolveResult & { ledOn: Set<string> } {
  const N = c.netCount;
  const NN = (node: string): number => c.netOf.get(node)!;
  // 1. widerstandslose Kontakte → Gruppen
  const uf = new UF(N);
  const contacts: Array<[string, string]> = [];
  for (const p of c.config.bauteile) {
    const n = (pin: string): string => p.id + ':' + pin;
    if ((p.typ === 'taster' || p.typ === 'reed') && inp.closed.get(p.id)) contacts.push([n('1'), n('2')]);
    if (p.typ === 'schalter') contacts.push(inp.closed.get(p.id) ? [n('2'), n('3')] : [n('1'), n('2')]);
    for (const k of partContacts(p)) if (!!inp.closed.get(k.key) !== !!k.inv) contacts.push([n(k.a), n(k.b)]);
  }
  if (inp.closed.get('B1')) contacts.push(['MCU:PC13', 'GND']);
  for (const [a, b] of contacts) uf.u(NN(a), NN(b));
  const g = (net: number): number => uf.f(net);
  const gn = (node: string): number => g(NN(node));
  // 2. feste Spannungen je Gruppe
  const fixedV = new Map<number, number>();
  const short = new Set<number>();
  for (const [net, V] of [[c.fixedNet.gnd, 0], [c.fixedNet.v33, VDD], [c.fixedNet.v5, 5]] as const) {
    if (net === null) continue;
    const gr = g(net);
    if (fixedV.has(gr) && fixedV.get(gr) !== V) short.add(gr);
    else fixedV.set(gr, V);
  }
  // 3. Leitwerte und Quellen
  const elems: Elem[] = [];
  const cond = (a: string, b: string, R: number): void => { elems.push({ kind: 'cond', a, b, G: 1 / Math.max(1, R) }); };
  type Src = { node: string; V: number; G: number; pin?: string };
  const srcs: Src[] = [];
  for (const p of c.config.bauteile) {
    const n = (pin: string): string => p.id + ':' + pin;
    if (p.typ === 'widerstand') cond(n('1'), n('2'), num(p.eig.ohm, 220));
    if (p.typ === 'poti') {
      const R = Math.max(10, num(p.eig.ohm, 10_000));
      const x = Math.min(1, Math.max(0, inp.pos.get(p.id) ?? num(p.eig.start, 50) / 100));
      cond(n('1'), n('S'), R * x); cond(n('S'), n('2'), R * (1 - x));
    }
    if (p.typ === 'ldr') cond(n('1'), n('2'), ldrOhm(inp.light?.get(p.id) ?? num(p.eig.hell, 50) / 100));
    if (p.typ === 'ntc') cond(n('1'), n('2'), ntcOhm(inp.temp?.get(p.id) ?? num(p.eig.temperatur, 20)));
    if (p.typ === 'drehgeber') { cond(n('CLK'), n('+'), R_MODUL); cond(n('DT'), n('+'), R_MODUL); }
    if (p.typ === 'relais') cond(n('S'), n('-'), 1000);
    if (p.typ === 'drv8833') { for (const i of [1, 2, 3, 4]) cond(n('IN' + i), n('GND'), DRV_RPD); cond(n('EEP'), n('VCC'), DRV_REEP); }
    if (p.typ === 'summer') cond(n('+'), n('-'), 2000);
    if (p.typ === 'lm75') { cond(n('SDA'), n('VCC'), 10_000); cond(n('SCL'), n('VCC'), 10_000); cond(n('OS'), n('VCC'), 200_000); }
    if (p.typ === 'ds3231') for (const q of ['SDA', 'SCL', 'SQW', '32K']) cond(n(q), n('VCC'), 4_700);
    if (p.typ === 'bh1750') {   // GY-302: Pull-ups an den 3,3 V des Reglers auf dem Modul
      cond(n('ADDR'), n('GND'), 10_000);
      const vp = fixedV.get(gn(n('VCC')));
      if (vp !== undefined && vp >= 2 && fixedV.get(gn(n('GND'))) === 0 && !short.has(gn(n('VCC')))) for (const q of ['SDA', 'SCL']) srcs.push({ node: n(q), V: Math.min(VDD, vp), G: 1 / 4700 });
    }
    if (p.typ === 'lcd1602') { cond(n('SDA'), n('VCC'), 4700); cond(n('SCL'), n('VCC'), 4700); }
    if (p.typ === 'tmp36') {
      const gp = gn(n('+')), gm = gn(n('-'));
      const vp = fixedV.get(gp), vm = fixedV.get(gm);
      if (vp !== undefined && vm === 0 && vp >= 2.7 && !short.has(gp)) {
        const T = Math.min(125, Math.max(-40, inp.temp?.get(p.id) ?? num(p.eig.temperatur, 20)));
        srcs.push({ node: n('U'), V: 0.5 + 0.01 * T, G: 1 / 50 });
      }
    }
  }
  for (const pin of c.mcuPins) {
    const st = inp.mcu.get(pin);
    if (!st) continue;
    const node = 'MCU:' + pin;
    if (st.driven) srcs.push({ node, V: st.level ? VDD : 0, G: 1 / R_OUT, pin });
    else if (st.pull === 'up') srcs.push({ node, V: VDD, G: 1 / R_PULL });
    else if (st.pull === 'down') srcs.push({ node, V: 0, G: 1 / R_PULL });
  }
  for (const e of inp.extra ?? []) if (c.netOf.has(e.node)) srcs.push({ ...e });
  const caps: Array<{ id: string; a: string; b: string; G: number; v0: number }> = [];
  const dt = inp.dt;
  if (dt !== undefined && dt > 0) for (const p of c.config.bauteile) {
    if (p.typ !== 'kondensator') continue;
    caps.push({ id: p.id, a: p.id + ':1', b: p.id + ':2', G: capFarad(p) / dt, v0: inp.capV?.get(p.id) ?? 0 });
  }
  const br = (inp.branches ?? []).filter((b) => c.netOf.has(b.a) && c.netOf.has(b.b));
  // Spule (seit 0.24.0): L und R_DC in Reihe als Zweig, dessen Quellspannung den Strom des vorigen Schritts trägt; Eigenkapazität parallel
  const coils: string[] = [];
  for (const p of c.config.bauteile) {
    if (p.typ !== 'spule') continue;
    const s = spule(p), a = p.id + ':1', b = p.id + ':2';
    cond(a, b, s.Rp);
    if (dt === undefined || !(dt > 0)) { br.push({ id: p.id, a, b, u: 0, G: 1 / s.R }); continue; }
    coils.push(p.id);
    br.push({ id: p.id, a, b, u: (-s.L / dt) * (inp.capV?.get(p.id + '#') ?? 0) / L_SCALE, G: 1 / (s.R + s.L / dt) });
    caps.push({ id: p.id + '~', a, b, G: s.C / dt, v0: inp.capV?.get(p.id + '~') ?? 0 });
  }
  const ds = diodes(c);
  const ts = c.config.bauteile.filter((p) => p.typ === 'bc547').map((p) => ({ id: p.id, C: gn(p.id + ':C'), B: gn(p.id + ':B'), E: gn(p.id + ':E') }));
  let on = new Set<string>(ledOnHint ?? []);
  const run = (): Map<number, number> & { driven?: Set<number> } => {
    const res = linearSolve(
      elems.map((e) => ({ a: gn(e.a), b: gn(e.b), G: e.G })),
      srcs.map((s) => ({ gr: gn(s.node), V: s.V, G: s.G })),
      [...ds.filter((d) => on.has(d.key)).map((d) => ({ a: g(d.a), k: g(d.k), vf: d.vf, G: 1 / d.rs })),
        ...ts.filter((t) => on.has(t.id + ':B') && !on.has(t.id + ':act') && !on.has(t.id + ':cut')).map((t) => ({ a: t.C, k: t.E, vf: T_VCE, G: 1 / T_RCE })),
        ...br.map((b) => ({ a: gn(b.a), k: gn(b.b), vf: b.u, G: b.G })),
        ...caps.map((k) => ({ a: gn(k.a), k: gn(k.b), vf: k.v0, G: k.G }))],
      fixedV, short,
      ts.filter((t) => on.has(t.id + ':act')).map((t) => ({ c: t.C, b: t.B, e: t.E, gm: T_B / T_RB, vf: T_VBE })),
    );
    const m = res.V as Map<number, number> & { driven?: Set<number> };
    m.driven = res.driven;
    return m;
  };
  let V = run();
  const dg = ds.map((d) => ({ key: d.key, a: g(d.a), k: g(d.k), vf: d.vf }));
  /**
   * Knoten ohne Verbindung zu einer Quelle, z. B. zwischen zwei LEDs in Reihe, haben keine Spannung, solange alles sperrt; Dioden daran
   * würden nie einschalten (so war es bis 0.26.0). Gesucht wird deshalb der Weg mit dem größten Spannungsüberschuss: von einem Knoten mit
   * Spannung durch Dioden (je −U_F) und stromlose Widerstände zu einem anderen. Ist er positiv, leiten die Dioden dieses Weges.
   */
  const openPath = (): string[] => {
    if (!dg.some((d) => !V.has(d.a) && dg.some((e) => e.k === d.a))
      && !(elems.length + br.length + caps.length > 0 && dg.some((d) => !V.has(d.a)) && dg.some((d) => !V.has(d.k)))) return [];
    const edges: Array<{ p: number; q: number; drop: number; key: string | null }> = [];
    for (const d of dg) if (d.a !== d.k && !(V.has(d.a) && V.has(d.k))) edges.push({ p: d.a, q: d.k, drop: d.vf, key: d.key });
    const both = (x: string, y: string, u: number): void => {
      const p = gn(x), q = gn(y);
      if (p !== q && !V.has(p) && !V.has(q)) edges.push({ p, q, drop: u, key: null }, { p: q, q: p, drop: -u, key: null });
    };
    for (const e of elems) both(e.a, e.b, 0);
    for (const b of br) both(b.a, b.b, b.u);
    for (const k of caps) both(k.a, k.b, k.v0);
    const lo = new Map<number, { u: number; via: (typeof edges)[number] }>();
    const at = (x: number): number | undefined => V.get(x) ?? lo.get(x)?.u;
    for (let round = 0, ch = true; ch && round <= edges.length; round++) {
      ch = false;
      for (const e of edges) {
        const u = at(e.p);
        if (u === undefined || V.has(e.q)) continue;
        const old = lo.get(e.q);
        if (!old || u - e.drop > old.u + 1e-9) { lo.set(e.q, { u: u - e.drop, via: e }); ch = true; }
      }
    }
    let best: (typeof edges)[number] | null = null, over = V_ON;
    for (const e of edges) if (!V.has(e.p) && V.has(e.q) && lo.has(e.p)) { const o = lo.get(e.p)!.u - e.drop - V.get(e.q)!; if (o > over) { over = o; best = e; } }
    const keys: string[] = [];
    for (let e = best, n = 0; e && n <= edges.length; n++) { if (e.key) keys.push(e.key); e = V.has(e.p) ? null : lo.get(e.p)!.via; }
    return keys;
  };
  // Schaltzustände suchen, bis Spannungen und Zustände zusammenpassen. Springt die Suche im Kreis, wird je Runde nur noch ein unpassendes
  // Bauteil umgeschaltet, zuerst einschalten (seit 0.27.0; vorher blieb nach 32 Runden ein zufälliger Zustand stehen).
  const states = (key: string): string[] => (key.endsWith(':B') ? [key, key.slice(0, -1) + 'act', key.slice(0, -1) + 'cut'] : [key]);
  const seen = new Set<string>();
  let single = false;
  for (let iter = 0; iter < 200; iter++) {
    let next = new Set<string>();
    for (const [i, d] of dg.entries()) {
      const va = V.get(d.a), vk = V.get(d.k);
      if (va === undefined || vk === undefined) continue;
      if (on.has(d.key) ? (va - vk - d.vf) / ds[i].rs > I_ON : va - vk > d.vf + V_ON) next.add(d.key);
    }
    const path = openPath();
    for (const k of path) next.add(k);
    for (const t of ts) {
      if (!next.has(t.id + ':B')) continue;
      // Zuerst Verstärkerbetrieb: „gesättigt“ hebt bei einer Last am Emitter dessen Spannung über die Basis (bis 0.26.0 leitete der Emitterfolger nie)
      if (!on.has(t.id + ':B')) { next.add(t.id + ':act'); continue; }
      const vb = V.get(t.B), vc = V.get(t.C), ve = V.get(t.E);
      if (vb === undefined || vc === undefined || ve === undefined) continue;
      const ib = Math.max(0, (vb - ve - T_VBE) / T_RB), sat = (vc - ve - T_VCE) / T_RCE;
      if (on.has(t.id + ':act')) { if (vc - ve >= T_VCE + T_RCE * T_B * ib - 1e-6) next.add(t.id + ':act'); }
      else if (on.has(t.id + ':cut')) { if (sat < 1e-6) next.add(t.id + ':cut'); }
      else if (sat > T_B * ib + 1e-7) next.add(t.id + ':act');
      else if (sat < -1e-6) next.add(t.id + ':cut');
    }
    if (next.size === on.size && [...next].every((k) => on.has(k))) break;
    if (!single && iter > 6) { const s = [...on].sort().join(); single = seen.has(s); seen.add(s); }
    if (single) {
      const diff = path.length ? path : [dg.find((d) => next.has(d.key) && !on.has(d.key)) ?? dg.find((d) => states(d.key).some((k) => on.has(k) !== next.has(k)))!].map((d) => d.key);
      const one = new Set(on);
      for (const key of diff) for (const k of states(key)) if (next.has(k)) one.add(k); else one.delete(k);
      next = one;
    }
    on = next;
    V = run();
  }
  const driven = V.driven!;
  const v: Array<number | null> = [];
  const state: NetState[] = [];
  for (let net = 0; net < N; net++) {
    const gr = g(net);
    if (short.has(gr)) { v.push(null); state.push('kurz'); continue; }
    const x = V.get(gr);
    if (x === undefined || !driven.has(gr)) { v.push(null); state.push('offen'); continue; }
    v.push(x);
    state.push(x >= 0.7 * VDD ? 'high' : x <= 0.3 * VDD ? 'low' : 'mid');
  }
  const VN = (node: string): number => V.get(gn(node)) ?? 0;
  const led = new Map<string, number>();
  const semi = new Map<string, number>(), branchI = new Map<string, number>();
  for (const d of ds) (d.semi ? semi : led).set(d.key, on.has(d.key) ? Math.max(0, (VN(d.aNode) - VN(d.kNode) - d.vf) / d.rs) : 0);
  for (const t of ts) semi.set(t.id + ':C', !on.has(t.id + ':B') || on.has(t.id + ':cut') || !driven.has(t.C) ? 0
    : on.has(t.id + ':act') ? T_B * semi.get(t.id + ':B')! : Math.max(0, (VN(t.id + ':C') - VN(t.id + ':E') - T_VCE) / T_RCE));
  for (const b of br) branchI.set(b.id, driven.has(gn(b.a)) && driven.has(gn(b.b)) ? (VN(b.a) - VN(b.b) - b.u) * b.G : 0);
  const capV = new Map<string, number>(), capI = new Map<string, number>();
  for (const k of caps) { const u = VN(k.a) - VN(k.b); capV.set(k.id, u); capI.set(k.id, (u - k.v0) * k.G); }
  for (const id of coils) capV.set(id + '#', branchI.get(id)! * L_SCALE);
  if (inp.lite) return { semi, branchI, v, state, led, pinCurrent: new Map(), external: new Map(), pinVoltage: new Map(), wireCurrent: [], capV, capI, partCurrent: new Map(), ledOn: on };
  const pinCurrent = new Map<string, number>();
  for (const s of srcs) if (s.pin) pinCurrent.set(s.pin, (s.V - (short.has(gn(s.node)) ? 0 : VN(s.node))) * s.G);
  const external = new Map<string, boolean | null>();
  const pinVoltage = new Map<string, number | null>();
  for (const pin of c.mcuPins) {
    const net = NN('MCU:' + pin);
    pinVoltage.set(pin, v[net]);
    if (inp.mcu.get(pin)?.driven) continue;
    const x = v[net] ?? 0, prev = inp.inPrev?.get(pin);
    external.set(pin, state[net] === 'offen' ? null : state[net] === 'kurz' ? false
      : x >= V_SW_UP ? true : x <= V_SW_DN ? false : typeof prev === 'boolean' ? prev : x >= VDD / 2);
  }
  if (dt === undefined || !(dt > 0)) for (const p of c.config.bauteile) if (p.typ === 'kondensator') {
    // ohne Zeitschritt offen: Spannung aus den Netzen, sonst bleibt der alte Stand
    const a = NN(p.id + ':1'), b = NN(p.id + ':2');
    capV.set(p.id, v[a] !== null && v[b] !== null ? v[a]! - v[b]! : inp.capV?.get(p.id) ?? 0); capI.set(p.id, 0);
  }
  /** Strom durch zweipolige Teile a → b (Dioden, Transistor, Zweige) */
  const two = (): Array<[string, string, number]> => [...ds.map((d) => [d.aNode, d.kNode, (d.semi ? semi : led).get(d.key)!] as [string, string, number]),
    ...ts.map((t) => [t.id + ':C', t.id + ':E', semi.get(t.id + ':C')!] as [string, string, number]), ...br.map((b) => [b.a, b.b, branchI.get(b.id)!] as [string, string, number])];
  // Ströme je Draht und je Bauteil braucht nur die Ansicht: erst beim Abrufen rechnen (seit 0.24.0)
  let wires: number[] | undefined, parts: Map<string, number> | undefined;
  const wireFlow = (): number[] => {
    // Ströme an den Knoten (Strom, der aus Bauteilen/Quellen in den Knoten fließt) → Strom je Draht
    const inj = new Map<string, number>();
    const addInj = (node: string, i: number): void => { inj.set(node, (inj.get(node) ?? 0) + i); };
    for (const e of elems) { const i = (VN(e.a) - VN(e.b)) * e.G; addInj(e.a, -i); addInj(e.b, i); }
    for (const s of srcs) if (!short.has(gn(s.node))) addInj(s.node, (s.V - VN(s.node)) * s.G);
    for (const [a, b, i] of two()) if (i !== 0) { addInj(a, -i); addInj(b, i); }
    for (const k of caps) { const i = capI.get(k.id)!; addInj(k.a, -i); addInj(k.b, i); }
    return flowOnWires(c, contacts, inj);
  };
  const partFlow = (): Map<string, number> => {
    // Strom je Bauteil: an jedem Anschluss aufsummieren, der größte Betrag zählt (Poti: zwei Teilwiderstände)
    const pinI = new Map<string, number>();
    const addPin = (node: string, i: number): void => { pinI.set(node, (pinI.get(node) ?? 0) + i); };
    for (const e of elems) { const i = (VN(e.a) - VN(e.b)) * e.G; addPin(e.a, i); addPin(e.b, -i); }
    for (const [a, b, i] of two()) { addPin(a, i); addPin(b, -i); }
    for (const k of caps) { const i = capI.get(k.id)!; addPin(k.a, i); addPin(k.b, -i); }
    const partCurrent = new Map<string, number>();
    for (const [node, i] of pinI) {
      const id = node.slice(0, node.indexOf(':'));
      if (!id || id === 'MCU') continue;
      partCurrent.set(id, Math.max(partCurrent.get(id) ?? 0, Math.abs(i)));
    }
    return partCurrent;
  };
  return { semi, branchI, v, state, led, pinCurrent, external, pinVoltage, capV, capI, ledOn: on,
    get wireCurrent() { return (wires ??= wireFlow()); }, get partCurrent() { return (parts ??= partFlow()); } };
}

/** Ströme auf Drähten und Kontakten aus den Knotenströmen (Spannbaum je Netz; feste Quellen gleichen aus). */
function flowOnWires(c: Circuit, contacts: Array<[string, string]>, inj: Map<string, number>): number[] {
  const edges: Array<{ a: string; b: string; wire: number }> = c.wireNodes.map(([a, b], i) => ({ a, b, wire: i }));
  for (const [a, b] of contacts) edges.push({ a, b, wire: -1 });
  const adj = new Map<string, Array<{ to: string; e: number }>>();
  edges.forEach((e, i) => {
    if (e.a === e.b) return;
    (adj.get(e.a) ?? adj.set(e.a, []).get(e.a)!).push({ to: e.b, e: i });
    (adj.get(e.b) ?? adj.set(e.b, []).get(e.b)!).push({ to: e.a, e: i });
  });
  const out = new Array<number>(c.wireNodes.length).fill(0);
  const seen = new Set<string>();
  const fixed = (n: string): boolean => n === 'GND' || n === '3V3' || n === '5V';
  const nodes = [...adj.keys()].sort((x, y) => Number(fixed(y)) - Number(fixed(x)));
  for (const root of nodes) {
    if (seen.has(root)) continue;
    // Baum aufbauen (BFS), dann von den Blättern her aufsummieren
    const order: string[] = [];
    const parent = new Map<string, { node: string; e: number }>();
    seen.add(root); order.push(root);
    for (let k = 0; k < order.length; k++) {
      for (const { to, e } of adj.get(order[k]) ?? []) {
        if (seen.has(to)) continue;
        seen.add(to); parent.set(to, { node: order[k], e }); order.push(to);
      }
    }
    const sum = new Map<string, number>();
    for (let k = order.length - 1; k > 0; k--) {
      const n = order[k];
      const s = (sum.get(n) ?? 0) + (fixed(n) ? 0 : inj.get(n) ?? 0);
      const p = parent.get(n)!;
      const e = edges[p.e];
      // Strom fließt vom Unterbaum (n) zum Elternknoten
      if (e.wire >= 0) out[e.wire] = e.a === n ? s : -s;
      sum.set(p.node, (sum.get(p.node) ?? 0) + s);
    }
  }
  return out;
}

const MATRIX = new Map<number, Float64Array[]>();
/** Knotenanalyse über die Gruppen; liefert Spannungen der von Quellen erreichbaren Gruppen. */
function linearSolve(
  conds: Array<{ a: number; b: number; G: number }>,
  srcs: Array<{ gr: number; V: number; G: number }>,
  ledsOn: Array<{ a: number; k: number; vf: number; G: number }>,
  fixedV: Map<number, number>, short: Set<number>,
  /** gesteuerte Stromquellen c → e: I = gm · (U_b − U_e − vf) (Transistor im Verstärkerbetrieb) */
  gms: Array<{ c: number; b: number; e: number; gm: number; vf: number }> = [],
): { V: Map<number, number>; driven: Set<number> } {
  const adj = new Map<number, number[]>();
  const link = (a: number, b: number): void => {
    if (a === b) return;
    (adj.get(a) ?? adj.set(a, []).get(a)!).push(b);
    (adj.get(b) ?? adj.set(b, []).get(b)!).push(a);
  };
  for (const c of conds) link(c.a, c.b);
  for (const d of ledsOn) link(d.a, d.k);
  for (const t of gms) link(t.c, t.e);
  const driven = new Set<number>();
  const stack: number[] = [...fixedV.keys(), ...short, ...srcs.map((s) => s.gr)];
  while (stack.length) { const x = stack.pop()!; if (driven.has(x)) continue; driven.add(x); for (const y of adj.get(x) ?? []) stack.push(y); }
  const fixed = (gr: number): number | undefined => (short.has(gr) ? 0 : fixedV.get(gr));
  const unknown = [...driven].filter((gr) => fixed(gr) === undefined);
  const col = new Map<number, number>(unknown.map((gr, i) => [gr, i]));
  const n = unknown.length;
  // Zeilen wiederverwenden: Bei jeder Taktflanke neu anlegen kostete mehr Zeit als das Rechnen
  let rows = MATRIX.get(n);
  if (!rows) MATRIX.set(n, rows = Array.from({ length: n }, () => new Float64Array(n + 1)));
  const A = rows.map((x) => x.fill(0));
  const stamp = (a: number, b: number, G: number): void => {
    const ia = col.get(a), ib = col.get(b);
    const fa = fixed(a), fb = fixed(b);
    if (ia !== undefined) { A[ia][ia] += G; if (ib !== undefined) A[ia][ib] -= G; else if (fb !== undefined) A[ia][n] += G * fb; }
    if (ib !== undefined) { A[ib][ib] += G; if (ia !== undefined) A[ib][ia] -= G; else if (fa !== undefined) A[ib][n] += G * fa; }
  };
  for (const c of conds) if (c.a !== c.b) stamp(c.a, c.b, c.G);
  for (const s of srcs) { const i = col.get(s.gr); if (i !== undefined) { A[i][i] += s.G; A[i][n] += s.G * s.V; } }
  for (const d of ledsOn) {
    if (d.a === d.k) continue;
    const G = d.G;
    stamp(d.a, d.k, G);
    const ia = col.get(d.a), ik = col.get(d.k);
    if (ia !== undefined) A[ia][n] += G * d.vf;
    if (ik !== undefined) A[ik][n] -= G * d.vf;
  }
  for (const t of gms) for (const [gr, sg] of [[t.c, 1], [t.e, -1]] as const) {
    const i = col.get(gr);
    if (i === undefined || t.c === t.e) continue;
    for (const [q, w] of [[t.b, t.gm], [t.e, -t.gm]] as const) { const j = col.get(q); if (j !== undefined) A[i][j] += sg * w; else A[i][n] -= sg * w * (fixed(q) ?? 0); }
    A[i][n] += sg * t.gm * t.vf;
  }
  for (let i = 0; i < n; i++) A[i][i] += 1e-12;
  for (let i = 0; i < n; i++) {
    let piv = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[piv][i])) piv = r;
    [A[i], A[piv]] = [A[piv], A[i]];
    const d = A[i][i];
    if (Math.abs(d) < 1e-15) continue;
    for (let r = 0; r < n; r++) {
      if (r === i) continue;
      const f = A[r][i] / d;
      if (f === 0) continue;
      for (let k = i; k <= n; k++) A[r][k] -= f * A[i][k];
    }
  }
  const V = new Map<number, number>();
  for (const [gr, x] of fixedV) V.set(gr, x);
  for (const gr of short) V.set(gr, 0);
  unknown.forEach((gr, i) => V.set(gr, A[i][i] !== 0 ? A[i][n] / A[i][i] : 0));
  return { V, driven };
}

// ------------------------------------------------------------------------- Prüfungen (ohne Firmware)

/** Port-Pins mit I2C1-Funktion (STM32C031, LQFP48) */
export const I2C_SDA = ['PA10', 'PB7', 'PB9', 'PC14'];
export const I2C_SCL = ['PA9', 'PB6', 'PB7', 'PB8'];

/** Port-Pins mit USART1_RX (USART2 gehört der Konsole) */
export const UART_RX = ['PA1', 'PA8', 'PA10', 'PB2', 'PB7'];
/** Pins, an denen USART1 senden kann */
export const UART_TX = ['PA0', 'PA9', 'PB6', 'PC14'];

/** Prüfungen am Aufbau selbst: Kurzschluss der Versorgung, LED ohne Vorwiderstand, fehlende Pull-Widerstände … */
export function checkAufbau(c: Circuit): Problem[] {
  const out: Problem[] = [];
  const { gnd, v33, v5 } = c.fixedNet;
  if (gnd !== null && (gnd === v33 || gnd === v5)) out.push({ level: 'fehler', text: T('Kurzschluss: Versorgung (3V3/5V) ist direkt mit GND verbunden.'), part: 'Platine', pin: 'GND', fix: T('Den Draht entfernen, der 3V3 oder 5V direkt mit GND verbindet.') });
  if (v33 !== null && v33 === v5) out.push({ level: 'fehler', text: T('Kurzschluss: 3V3 und 5V sind direkt verbunden.'), part: 'Platine', pin: '3V3', fix: T('Die Verbindung zwischen 3V3 und 5V entfernen.') });
  const nodesIn = (net: number): string[] => [...c.netOf].filter(([, x]) => x === net).map(([n]) => n);
  const partsIn = (net: number): string[] => nodesIn(net).filter((n) => n.includes(':') && !n.startsWith('MCU:'));
  const typeOf = (node: string): PartType | undefined => c.config.bauteile.find((p) => p.id === node.split(':')[0])?.typ;
  const hasType = (net: number, typ: PartType): boolean => partsIn(net).some((n) => typeOf(n) === typ);
  const mcuIn = (net: number): string[] => c.mcuPins.filter((p) => c.netOf.get('MCU:' + p) === net);
  const isSource = (net: number): boolean => net === v33 || net === v5 || mcuIn(net).length > 0;
  const isSink = (net: number): boolean => net === gnd || mcuIn(net).length > 0;
  const powered = (net: number | undefined): boolean => net !== undefined && (net === v33 || net === v5);
  const net = (p: AufbauPart, pin: string): number => c.netOf.get(partNode(p.id, p.typ, pin))!;
  // LEDs ohne Vorwiderstand
  for (const p of c.config.bauteile) {
    const legs: Array<[string, string, string]> = p.typ === 'led' ? [['A', 'K', '']]
      : p.typ === 'rgb-led' ? [['R', 'K', ' (R)'], ['G', 'K', ' (G)'], ['B', 'K', ' (B)']]
      : p.typ === 'siebenseg' ? SEG.map((s) => String(p.eig.gemeinsam ?? '').toLowerCase().startsWith('a') ? ['COM', s, ` (${s})`] as [string, string, string] : [s, 'COM', ` (${s})`] as [string, string, string])
      : p.typ === 'ledbalken' ? BAR.map((i) => ['A' + i, 'K' + i, ` (${i})`] as [string, string, string]) : [];
    const bad: string[] = [];
    for (const [a, k, lab] of legs) if (isSource(net(p, a)) && isSink(net(p, k))) bad.push(lab);
    if (bad.length) out.push({ level: 'warnung', text: T('{0}{1}: LED ohne Vorwiderstand – in Wirklichkeit fließt zu viel Strom.', p.id, bad.length < legs.length ? bad.join(',') : ''), part: p.id, fix: T('Einen Widerstand (z. B. 220 Ω) zwischen Pin und LED setzen.') });
  }
  // Taster/Schalter/Reed an Port-Pins ohne Pull-Widerstand
  for (const pin of c.mcuPins) {
    const pn = c.netOf.get('MCU:' + pin)!;
    for (const p of c.config.bauteile) {
      if (p.typ !== 'taster' && p.typ !== 'schalter' && p.typ !== 'reed') continue;
      const pins = PART_PINS[p.typ].map((q) => net(p, q));
      if (!pins.includes(pn)) continue;
      const others = pins.filter((x) => x !== pn);
      const toGnd = others.includes(gnd ?? -1), toVcc = others.includes(v33 ?? -1) || others.includes(v5 ?? -1);
      const pullR = hasType(pn, 'widerstand');
      if (toGnd && !pullR) out.push({ level: 'hinweis', text: T('{0} an {1} schaltet gegen GND ohne Pull-up-Widerstand → im Sketch INPUT_PULLUP.', p.id, pin), part: p.id, fix: T('Im Sketch pinMode(…, INPUT_PULLUP) für {0} schreiben.', pin) });
      if (toVcc && !pullR) out.push({ level: 'hinweis', text: T('{0} an {1} schaltet gegen 3,3 V ohne Pull-down-Widerstand → im Sketch INPUT_PULLDOWN.', p.id, pin), part: p.id, fix: T('Im Sketch pinMode(…, INPUT_PULLDOWN) für {0} schreiben.', pin) });
      if (others.includes(v5 ?? -1)) out.push({ level: 'warnung', text: T('{0} legt 5 V an {1} – besser 3,3 V verwenden.', p.id, pin), part: p.id, fix: T('{0} an 3V3 statt an 5V anschließen.', p.id) });
    }
  }
  // DIP-Schalter, Endschalter, Taster des Drehgebers (seit 0.22.0): je Bauteil ein Hinweis mit allen betroffenen Pins
  for (const p of c.config.bauteile) {
    const up = new Set<string>(), down = new Set<string>(), five = new Set<string>();
    for (const k of partContacts(p)) {
      if (p.typ === 'tastatur') continue;   // Zeilen und Spalten hängen am Controller: offene Eingänge meldet der Lauf
      if (p.typ === 'drehgeber' && k.a !== 'SW') continue;   // CLK/DT haben Pull-ups auf dem Modul
      const na = net(p, k.a), nb = net(p, k.b);
      for (const [x, y] of [[na, nb], [nb, na]]) for (const m of mcuIn(x)) {
        if (y === v5) five.add(m);
        if (hasType(x, 'widerstand')) continue;
        if (y === gnd) up.add(m); else if (y === v33 || y === v5) down.add(m);
      }
    }
    const l = (s: Set<string>): string => [...s].join(', ');
    if (up.size) out.push({ level: 'hinweis', text: T('{0} an {1} schaltet gegen GND ohne Pull-up-Widerstand → im Sketch INPUT_PULLUP.', p.id, l(up)), part: p.id, fix: T('Im Sketch pinMode(…, INPUT_PULLUP) für {0} schreiben.', l(up)) });
    if (down.size) out.push({ level: 'hinweis', text: T('{0} an {1} schaltet gegen 3,3 V ohne Pull-down-Widerstand → im Sketch INPUT_PULLDOWN.', p.id, l(down)), part: p.id, fix: T('Im Sketch pinMode(…, INPUT_PULLDOWN) für {0} schreiben.', l(down)) });
    if (five.size) out.push({ level: 'warnung', text: T('{0} legt 5 V an {1} – besser 3,3 V verwenden.', p.id, l(five)), part: p.id, fix: T('{0} an 3V3 statt an 5V anschließen.', p.id) });
  }
  // Verteiler-Schienen ohne Versorgung
  for (const p of c.config.bauteile) {
    if (p.typ !== 'verteiler') continue;
    const nm = net(p, '-'), np = net(p, '+');
    const used = (n: number): boolean => partsIn(n).some((x) => !x.startsWith(p.id + ':'));
    if (used(nm) && nm !== gnd) out.push({ level: 'hinweis', text: T('Verteiler {0}: Schiene − ist nicht mit GND der Platine verbunden.', p.id), part: p.id, fix: T('Einen Draht von GND der Platine zur blauen Schiene (−) ziehen.') });
    if (used(np) && np !== v33 && np !== v5) out.push({ level: 'hinweis', text: T('Verteiler {0}: Schiene + ist nicht mit 3V3 der Platine verbunden.', p.id), part: p.id, fix: T('Einen Draht von 3V3 der Platine zur roten Schiene (+) ziehen.') });
  }
  // Versorgung der Module und Bausteine
  const needs = (p: AufbauPart, plus: string, minus: string, what: string, want5 = false): void => {
    const np = net(p, plus), nm = net(p, minus);
    if (nm !== gnd) out.push({ level: 'hinweis', text: T('{0}: {1} ist nicht mit GND verbunden – {2} arbeitet nicht.', p.id, minus, what), part: p.id, fix: T('{0} mit GND verbinden (z. B. blaue Schiene des Verteilers).', minus) });
    if (!powered(np)) out.push({ level: 'hinweis', text: T('{0}: {1} ist nicht mit 3V3/5V verbunden – {2} arbeitet nicht.', p.id, plus, what), part: p.id, fix: T('{0} mit {1} der Platine verbinden.', plus, want5 ? '5V' : '3V3') });
    else if (want5 && np !== v5) out.push({ level: 'warnung', text: T('{0}: {1} braucht 5 V an {2} (liegt an 3,3 V).', p.id, what, plus), part: p.id, fix: T('{0} an 5V statt an 3V3 anschließen.', plus) });
  };
  // Freilaufdiode: Anode am geschalteten Ende (Kollektor), Kathode am anderen
  const freilauf = (p: AufbauPart): void => {
    const n1 = net(p, '1'), n2 = net(p, '2');
    const free = (k: number, o: number): boolean => c.config.bauteile.some((d) => d.typ === 'diode' && net(d, 'A') === k && net(d, 'K') === o);
    for (const [k, o] of [[n1, n2], [n2, n1]]) if (k !== o && partsIn(k).some((x) => typeOf(x) === 'bc547' && x.endsWith(':C')) && !free(k, o)) out.push({ level: 'hinweis', text: p.typ === 'motor' ? T('{0}: Freilaufdiode fehlt – beim Abschalten entsteht in Wirklichkeit eine hohe Spannungsspitze am Transistor.', p.id) : T('{0}: Freilaufdiode fehlt – beim Abschalten entsteht eine hohe Spannungsspitze am Transistor.', p.id), part: p.id, fix: p.typ === 'motor' ? T('Eine Diode parallel zum Motor setzen: Kathode (Ring) an die Versorgung, Anode an den Kollektor.') : T('Eine Diode parallel zur Spule setzen: Kathode (Ring) an die Versorgung, Anode an den Kollektor.') });
  };
  const KONTAKT = ['taster', 'reed', 'dip8', 'schalter', 'endschalter', 'tastatur'];
  /** Eingänge eines Bausteins ohne Pull-Widerstände: offen oder nur über einen Kontakt angeschlossen */
  const offenEin = (p: AufbauPart, D: string[], fix: string): void => {
    const offen = D.filter((q) => { const n = net(p, q); return partsIn(n).length <= 1 && !isSource(n) && n !== gnd; });
    if (offen.length) out.push({ level: 'warnung', text: offen.length > 1 ? T('{0}: Eingänge {1} sind nicht angeschlossen.', p.id, offen.join(', ')) : T('{0}: Eingang {1} ist nicht angeschlossen.', p.id, offen[0]), part: p.id, fix });
    // nur Kontakte am Eingang: offener Kontakt = offener Eingang, der Baustein hat keine Pull-Widerstände
    const lose = D.filter((q) => {
      const n = net(p, q), rest = partsIn(n).filter((x) => !x.startsWith(p.id + ':'));
      const um = rest.some((x) => (typeOf(x) === 'schalter' && x.endsWith(':2')) || (typeOf(x) === 'endschalter' && x.endsWith(':COM')));
      return rest.length > 0 && !isSource(n) && n !== gnd && !um && rest.some((x) => KONTAKT.includes(typeOf(x)!)) && rest.every((x) => typeOf(x) === 'steckbrett' || KONTAKT.includes(typeOf(x)!));
    });
    if (lose.length) out.push({ level: 'warnung', text: T('{0}: {1} ohne Pull-Widerstand – bei offenem Kontakt ist der Pegel zufällig.', p.id, lose.join(', ')), part: p.id, fix: T('Je Eingang einen Widerstand (z. B. 10 kΩ) nach 3V3 setzen, den Kontakt nach GND.') });
  };
  // Ausgänge der Logikbausteine, die an einer Leitung liegen (seit 0.34.0)
  const logAus = c.config.bauteile.filter((p) => LOGIK_TYPES.includes(p.typ)).flatMap((p) => logikAus(p.typ).map((q) => ({ p, q, n: net(p, q) })));
  logAus.forEach((x, i) => { const y = logAus.slice(0, i).find((z) => z.n === x.n); if (y) out.push({ level: 'fehler', text: T('{0} und {1} liegen an einer Leitung – die Ausgänge stören sich.', `${y.p.id} ${y.q}`, `${x.p.id} ${x.q}`), part: x.p.id, fix: T('Jeden Ausgang an eine eigene Leitung legen oder mit einem ODER-Gatter zusammenfassen.') }); });
  for (const p of c.config.bauteile) {
    if (p.typ === 'spule') freilauf(p);
    if (LOGIK_TYPES.includes(p.typ)) {
      needs(p, 'VCC', 'GND', T('der Baustein {0}', LOGIK_NAME[p.typ]!));
      const five = v5 !== null && net(p, 'VCC') === v5, E = logikEin(p.typ);
      const o = [...new Set(logikAus(p.typ).flatMap((q) => mcuIn(net(p, q))))], low = E.filter((q) => mcuIn(net(p, q)).length > 0 || net(p, q) === v33);
      if (five && o.length) out.push({ level: 'warnung', text: T('{0} legt 5 V an {1} – besser 3,3 V verwenden.', p.id, o.join('/')), part: p.id, fix: T('VCC an 3V3 statt an 5V anschließen.') });
      else if (five && low.length) out.push({ level: 'warnung', text: low.length > 1 ? T('{0}: {1} bekommen 3,3 V. Bei VCC = 5 V gilt HIGH erst ab {2} V sicher.', p.id, low.join(', '), HC_VIH5.toFixed(1).replace('.', DEC)) : T('{0}: {1} bekommt 3,3 V. Bei VCC = 5 V gilt HIGH erst ab {2} V sicher.', p.id, low[0], HC_VIH5.toFixed(1).replace('.', DEC)), part: p.id, fix: T('VCC an 3V3 statt an 5V anschließen.') });
      offenEin(p, E, T('Unbenutzte Eingänge mit GND oder VCC verbinden.'));
    }
    if (p.typ === 'rfid') {
      needs(p, 'VCC', 'GND', T('der RFID-Leser'));
      const vcc = net(p, 'VCC'), d0 = mcuIn(net(p, 'D0')), d1 = mcuIn(net(p, 'D1')), five = v5 !== null && vcc === v5;
      if (net(p, 'RES') !== vcc) out.push({ level: 'warnung', text: T('{0}: RES ist nicht mit VCC verbunden – der Leser arbeitet nicht.', p.id), part: p.id, fix: T('RES mit VCC des Lesers verbinden.') });
      if (net(p, 'FORM') !== gnd) out.push({ level: 'warnung', text: T('{0}: FORM ist nicht mit GND verbunden – nur dann sendet der Leser Text (ASCII).', p.id), part: p.id, fix: T('FORM mit GND verbinden.') });
      if (d0.length && !d0.some((x) => UART_RX.includes(x))) out.push({ level: 'warnung', text: T('{0}: D0 hängt an {1} – dort kann keine UART empfangen.', p.id, d0.join('/')), part: p.id, fix: T('D0 des Lesers mit PB7 (D0) oder PA10 (D2) des NUCLEO verbinden.') });
      if (d1.length) out.push({ level: 'hinweis', text: T('{0}: D1 liefert die Daten invertiert, eine UART kann sie so nicht lesen.', p.id), part: p.id, fix: T('D0 statt D1 mit dem Controller verbinden.') });
      const o = ['D0', 'D1', 'TIR', 'READ'].flatMap((q) => mcuIn(net(p, q)));
      if (five && o.length) out.push({ level: 'warnung', text: T('{0} legt 5 V an {1} – besser 3,3 V verwenden.', p.id, o.join('/')), part: p.id, fix: T('VCC an 3V3 statt an 5V anschließen.') });
    }
    if (p.typ === 'wlan') {
      const n5 = net(p, '5V'), n3 = net(p, '3V3'), tx = mcuIn(net(p, '7')), rx = mcuIn(net(p, '6'));
      if (n5 !== v5 && n3 !== v33) needs(p, '5V', 'GND', T('das WLAN-Modul'), true);
      else if (net(p, 'GND') !== gnd) out.push({ level: 'hinweis', text: T('{0}: {1} ist nicht mit GND verbunden – {2} arbeitet nicht.', p.id, 'GND', T('das WLAN-Modul')), part: p.id, fix: T('{0} mit GND verbinden (z. B. blaue Schiene des Verteilers).', 'GND') });
      if (v5 !== null && n3 === v5) out.push({ level: 'fehler', text: T('{0}: 5 V an 3V3 – das Modul wird zerstört.', p.id), part: p.id, fix: T('5 V nur an den Anschluss 5V legen.') });
      const vertauscht = tx.length > 0 && rx.length > 0 && !tx.some((x) => UART_RX.includes(x)) && !rx.some((x) => UART_TX.includes(x)) && tx.some((x) => UART_TX.includes(x)) && rx.some((x) => UART_RX.includes(x));
      if (vertauscht) out.push({ level: 'warnung', text: T('{0}: 6 und 7 sind vertauscht – Senden muss an Empfangen.', p.id), part: p.id, fix: T('7 mit PB7 (D0) und 6 mit PB6 (D1) verbinden.') });
      else {
        if (!tx.length) out.push({ level: 'hinweis', text: T('{0}: 7 ist nicht mit dem Controller verbunden – er bekommt keine Antwort.', p.id), part: p.id, fix: T('7 mit PB7 (D0) verbinden.') });
        else if (!tx.some((x) => UART_RX.includes(x))) out.push({ level: 'warnung', text: T('{0}: 7 hängt an {1} – dort kann keine UART empfangen.', p.id, tx.join('/')), part: p.id, fix: T('7 mit PB7 (D0) verbinden.') });
        if (!rx.length) out.push({ level: 'hinweis', text: T('{0}: 6 ist nicht mit dem Controller verbunden – das Modul bekommt keine Befehle.', p.id), part: p.id, fix: T('6 mit PB6 (D1) verbinden.') });
        else if (!rx.some((x) => UART_TX.includes(x))) out.push({ level: 'warnung', text: T('{0}: 6 hängt an {1} – dort kann keine UART senden.', p.id, rx.join('/')), part: p.id, fix: T('6 mit PB6 (D1) verbinden.') });
      }
      const mit = c.config.bauteile.find((q) => (q.typ === 'rfid' && net(q, 'D0') === net(p, '7')) || (q.typ === 'wlan' && q !== p && net(q, '7') === net(p, '7') && c.config.bauteile.indexOf(q) < c.config.bauteile.indexOf(p)));
      if (mit) out.push({ level: 'fehler', text: T('{0} und {1} liegen an einer Leitung – die Ausgänge stören sich.', mit.typ === 'rfid' ? mit.id + ' D0' : mit.id + ' 7', p.id + ' 7'), part: p.id, fix: T('Nur ein Bauteil an die UART anschließen.') });
      const falsch = ['4', '3', '2', '1', '0', '5', '8', '9', '10', '20', '21'].filter((q) => partsIn(net(p, q)).length > 1 || mcuIn(net(p, q)).length > 0);
      if (falsch.length) out.push({ level: 'hinweis', text: T('{0}: {1} ohne Funktion – die AT-Firmware benutzt nur 6 und 7.', p.id, falsch.join(', ')), part: p.id });
    }
    if (p.typ === 'hc165') {
      needs(p, 'VCC', 'GND', T('der Baustein {0}', '74HC165'));
      const o = [...mcuIn(net(p, 'Q7')), ...mcuIn(net(p, '/Q7'))];
      if (v5 !== null && net(p, 'VCC') === v5 && o.length) out.push({ level: 'warnung', text: T('{0} legt 5 V an {1} – besser 3,3 V verwenden.', p.id, o.join('/')), part: p.id, fix: T('VCC an 3V3 statt an 5V anschließen.') });
      offenEin(p, Array.from({ length: 8 }, (_, i) => 'D' + i), T('Unbenutzte Eingänge mit GND verbinden.'));
      // Q7 hat keinen Tri-State-Ausgang
      for (const q of ['Q7', '/Q7']) {
        const x = partsIn(net(p, q)).filter((y) => y !== `${p.id}:${q}` && ((typeOf(y) === 'mcp3008' && y.endsWith(':DOUT')) || (typeOf(y) === 'hc165' && /:\/?Q7$/.test(y) && c.config.bauteile.findIndex((z) => z.id === y.split(':')[0]) >= c.config.bauteile.indexOf(p)) || (typeOf(y) === 'hc595' && /:Q/.test(y))));
        if (x.length) out.push({ level: 'fehler', text: T('{0}: {1} ist immer aktiv und liegt mit {2} an einer Leitung – die Ausgänge stören sich.', p.id, q, x.map((y) => y.replace(':', ' ')).join(', ')), part: p.id, fix: T('{0} mit shiftIn an eigenen Pins lesen ({1} und CP nicht an den SPI-Pins).', p.id, q) });
      }
    }
    if (p.typ === 'mcp3008') {
      needs(p, 'VDD', 'DGND', T('der Baustein {0}', 'MCP3008'));
      const o = mcuIn(net(p, 'DOUT'));
      if (v5 !== null && net(p, 'VDD') === v5 && o.length) out.push({ level: 'warnung', text: T('{0} legt 5 V an {1} – besser 3,3 V verwenden.', p.id, o.join('/')), part: p.id, fix: T('VDD und VREF an 3V3 statt an 5V anschließen.') });
      if (v5 !== null && net(p, 'VREF') === v5 && net(p, 'VDD') === v33) out.push({ level: 'warnung', text: T('{0}: VREF liegt über VDD – erlaubt ist höchstens VDD.', p.id), part: p.id, fix: T('VREF mit 3V3 verbinden.') });
      if (net(p, 'AGND') !== gnd) out.push({ level: 'warnung', text: T('{0}: AGND ist nicht mit GND verbunden.', p.id), part: p.id, fix: T('AGND mit GND verbinden.') });
      if (partsIn(net(p, 'VREF')).length <= 1 && !isSource(net(p, 'VREF'))) out.push({ level: 'warnung', text: T('{0}: VREF ist nicht angeschlossen.', p.id), part: p.id, fix: T('VREF mit 3V3 verbinden.') });
      for (const q of c.config.bauteile.slice(0, c.config.bauteile.indexOf(p))) if (q.typ === 'mcp3008' && net(p, 'DOUT') === net(q, 'DOUT') && net(p, 'CS') === net(q, 'CS')) out.push({ level: 'fehler', text: T('{0} und {1} haben dieselbe CS-Leitung – beide antworten gleichzeitig.', q.id, p.id), part: p.id, fix: T('CS von {0} an einen eigenen Pin des Controllers anschließen.', p.id) });
    }
    if (p.typ === 'max7219') {
      needs(p, 'VCC', 'GND', T('die LED-Matrix'), true);
      // 3,3-V-Signal direkt am Eingang; ein Pull-up nach 5 V (Open-Drain-Ausgang) ist in Ordnung
      const up5 = (n: number): boolean => v5 !== null && partsIn(n).some((x) => typeOf(x) === 'widerstand' && net(c.config.bauteile.find((y) => y.id === x.split(':')[0])!, x.endsWith(':1') ? '2' : '1') === v5);
      const low = ['DIN', 'CS', 'CLK'].filter((q) => { const n = net(p, q); return (mcuIn(n).length > 0 || n === v33) && !up5(n); });
      if (low.length) out.push({ level: 'warnung', text: low.length > 1 ? T('{0}: {1} liegen an 3,3 V – HIGH gilt erst ab 3,5 V, die Matrix bleibt dunkel.', p.id, low.join(', ')) : T('{0}: {1} liegt an 3,3 V – HIGH gilt erst ab 3,5 V, die Matrix bleibt dunkel.', p.id, low[0]), part: p.id, fix: T('Den Pegelwandler 74HCT125 (an 5V) zwischen Controller und Matrix setzen.') });
      const o = mcuIn(net(p, 'DOUT'));
      if (o.length && net(p, 'VCC') === v5) out.push({ level: 'warnung', text: T('{0} legt 5 V an {1} – besser nicht verbinden.', p.id, o.join('/')), part: p.id, fix: T('DOUT nur mit DIN der nächsten Matrix verbinden.') });
    }
    if (p.typ === 'hct125') {
      needs(p, 'VCC', 'GND', T('der Pegelwandler 74HCT125'), true);
      const Y = [1, 2, 3, 4].map((k) => k + 'Y'), o = [...new Set(Y.flatMap((q) => mcuIn(net(p, q))))];
      if (o.length && net(p, 'VCC') === v5) out.push({ level: 'warnung', text: T('{0} legt 5 V an {1} – der 74HCT125 wandelt nur von 3,3 V nach 5 V.', p.id, o.join('/')), part: p.id, fix: T('Den Ausgang Y nicht mit einem Pin des Controllers verbinden.') });
      const E = [1, 2, 3, 4].flatMap((k) => [k + 'OE', k + 'A']);
      const offen = E.filter((q) => { const n = net(p, q); return partsIn(n).length <= 1 && !isSource(n) && n !== gnd; });
      if (offen.length) out.push({ level: 'warnung', text: offen.length > 1 ? T('{0}: Eingänge {1} sind nicht angeschlossen.', p.id, offen.join(', ')) : T('{0}: Eingang {1} ist nicht angeschlossen.', p.id, offen[0]), part: p.id, fix: T('Unbenutzte Eingänge mit GND oder 5V verbinden.') });
      for (const [i, q] of Y.entries()) for (const r of Y.slice(0, i)) if (net(p, q) === net(p, r) && net(p, q[0] + 'OE') === gnd && net(p, r[0] + 'OE') === gnd) out.push({ level: 'fehler', text: T('{0}: {1} und {2} liegen an einer Leitung – die Ausgänge stören sich.', p.id, r, q), part: p.id, fix: T('Einen der beiden Ausgänge abschalten ({0}OE an 5V).', q[0]) });
    }
    if (p.typ === 'tmp36') needs(p, '+', '-', T('der Sensor'));
    if (p.typ === 'bh1750') needs(p, 'VCC', 'GND', T('der Sensor'));
    if (p.typ === 'servo') needs(p, 'V+', 'GND', T('der Servo'), true);
    if (p.typ === 'relais') needs(p, '+', '-', T('das Relais-Modul'), true);
    if (p.typ === 'lcd1602') needs(p, 'VCC', 'GND', T('die Anzeige'), true);
    if (p.typ === 'schrittmotor') needs(p, '+', '-', T('der Schrittmotor'), true);
    if (p.typ === 'drv8833') needs(p, 'VCC', 'GND', T('der Motortreiber'));
    if (p.typ === 'bc547') {
      const b = net(p, 'B'), m = mcuIn(b);
      if (m.length && isSink(net(p, 'E'))) out.push({ level: 'warnung', text: T('{0}: Basis ohne Vorwiderstand an {1} – in Wirklichkeit fließt zu viel Strom.', p.id, m.join('/')), part: p.id, fix: T('Einen Widerstand (z. B. 1 kΩ) zwischen Pin und Basis setzen.') });
      for (const q of ['C', 'B', 'E']) if (partsIn(net(p, q)).length <= 1 && !isSource(net(p, q)) && net(p, q) !== gnd) out.push({ level: 'warnung', text: T('{0}: Anschluss {1} ist nicht angeschlossen.', p.id, q), part: p.id, fix: q === 'E' ? T('E mit GND verbinden.') : q === 'B' ? T('B über einen Widerstand (z. B. 1 kΩ) mit einem Pin des Controllers verbinden.') : T('Den Verbraucher zwischen Versorgung und C anschließen.') });
    }
    if (p.typ === 'motor') {
      const n1 = net(p, '1'), n2 = net(p, '2'), m = [...new Set([...mcuIn(n1), ...mcuIn(n2)])];
      if (m.length) out.push({ level: 'fehler', text: T('{0} hängt direkt an {1} – der Pin liefert höchstens {2} mA, der Motor braucht viel mehr.', p.id, m.join('/'), I_MAX_PIN * 1000), part: p.id, fix: T('Den Motor über einen Motortreiber DRV8833 anschließen.') });
      freilauf(p);
    }
    if (p.typ === 'pir') needs(p, 'VCC', 'GND', T('der Bewegungsmelder'), true);
    const mod = p.typ === 'gabel' ? ['VCC', T('die Lichtschranke'), 'DO'] : p.typ === 'drehgeber' ? ['+', T('der Drehgeber'), 'CLK', 'DT'] : p.typ === 'ultraschall' ? ['VCC', T('der Sensor'), 'Echo'] : p.typ === 'lm75' ? ['VCC', T('der Sensor'), 'OS'] : p.typ === 'ds3231' ? ['VCC', T('die Uhr'), 'SQW'] : null;
    if (mod) {
      needs(p, mod[0], 'GND', mod[1]);
      const o = mod.slice(2).flatMap((q) => mcuIn(net(p, q)));
      if (v5 !== null && net(p, mod[0]) === v5 && o.length) out.push({ level: 'warnung', text: T('{0} legt 5 V an {1} – besser 3,3 V verwenden.', p.id, o.join('/')), part: p.id, fix: T('{0} an 3V3 statt an 5V anschließen.', mod[0]) });
    }
    if (p.typ === 'tlc555') {
      needs(p, 'VDD', 'GND', T('der Timer TLC555'));
      const o = mcuIn(net(p, 'OUT'));
      if (v5 !== null && net(p, 'VDD') === v5 && o.length) out.push({ level: 'warnung', text: T('{0} legt 5 V an {1} – besser 3,3 V verwenden.', p.id, o.join('/')), part: p.id, fix: T('VDD an 3V3 statt an 5V anschließen.') });
    }
    if (p.typ === 'hc595' || p.typ === 'pcf8574' || p.typ === 'at24c02') needs(p, 'VCC', 'GND', T('der Baustein {0}', p.typ === 'hc595' ? '74HC595' : p.typ === 'pcf8574' ? 'PCF8574' : '24C02'));
    if (p.typ === 'ds3231' && mcuIn(net(p, '32K')).length) out.push({ level: 'hinweis', text: T('{0}: Der Ausgang 32K liefert in Machinula keinen Takt.', p.id), part: p.id, fix: T('Den Ausgang SQW verwenden (1 Hz bis 8,192 kHz).') });
    // offene Eingänge an Bausteinen
    const inputs = p.typ === 'max7219' ? ['DIN', 'CS', 'CLK'] : p.typ === 'hc165' ? ['PL', 'CP', 'CE', 'DS'] : p.typ === 'mcp3008' ? ['CS', 'CLK', 'DIN'] : p.typ === 'hc595' ? ['DS', 'SHCP', 'STCP', 'OE', 'MR'] : p.typ === 'pcf8574' ? ['A0', 'A1', 'A2', 'SDA', 'SCL'] : p.typ === 'at24c02' ? ['A0', 'A1', 'A2', 'WP', 'SDA', 'SCL'] : p.typ === 'tlc555' ? ['TRIG', 'THRES', 'RESET'] : p.typ === 'ultraschall' ? ['Trig'] : p.typ === 'schrittmotor' ? ['IN1', 'IN2', 'IN3', 'IN4']
      : p.typ === 'bh1750' || p.typ === 'ds3231' || (p.typ === 'lm75' && partsIn(net(p, 'OS')).length <= 1 && !mcuIn(net(p, 'OS')).length) ? ['SDA', 'SCL'] : [];   // LM75 allein als Thermostat (nur OS) ist erlaubt
    for (const q of inputs) {
      const n = net(p, q);
      if (partsIn(n).length <= 1 && !mcuIn(n).length && n !== gnd && n !== v33 && n !== v5) out.push({ level: 'warnung', text: T('{0}: Eingang {1} ist nicht angeschlossen.', p.id, q), part: p.id, fix: T('{0} mit einem Pin des Controllers, mit GND oder mit 3V3 verbinden.', q) });
    }
    if (I2C_TYPES.includes(p.typ)) {
      const sda = net(p, 'SDA'), scl = net(p, 'SCL');
      const mSda = mcuIn(sda), mScl = mcuIn(scl);
      if (mSda.length && !mSda.some((x) => I2C_SDA.includes(x))) out.push({ level: 'warnung', text: T('{0}: SDA hängt an {1} – dort gibt es kein I2C (SDA geht an PB9/D14, PB7, PA10).', p.id, mSda.join('/')), part: p.id, fix: T('SDA an PB9 (D14), PB7 oder PA10 anschließen.') });
      if (mScl.length && !mScl.some((x) => I2C_SCL.includes(x))) out.push({ level: 'warnung', text: T('{0}: SCL hängt an {1} – dort gibt es kein I2C (SCL geht an PB8/D15, PB6, PA9).', p.id, mScl.join('/')), part: p.id, fix: T('SCL an PB8 (D15), PB6 oder PA9 anschließen.') });
      if (p.typ === 'pcf8574' || p.typ === 'at24c02') {
        const pulled = (n: number): boolean => partsIn(n).some((x) => typeOf(x) === 'widerstand' || (typeOf(x) !== 'pcf8574' && typeOf(x) !== 'at24c02' && I2C_TYPES.includes(typeOf(x)!)));
        if (!pulled(sda) || !pulled(scl)) out.push({ level: 'hinweis', text: T('{0}: I2C braucht Pull-up-Widerstände (z. B. 4,7 kΩ nach 3V3) an SDA und SCL.', p.id), part: p.id, fix: T('Je einen Widerstand 4,7 kΩ von SDA und von SCL nach 3V3 setzen.') });
      }
    }
  }
  // Doppelte I2C-Adressen am selben Bus (seit 0.23.0); null = Adresse steht erst im Lauf fest
  const addrOf = (p: AufbauPart): number | null => {
    if (p.typ === 'ds3231') return 0x68;
    if (p.typ === 'lcd1602' || p.typ === 'lm75') return i2cAddr(p, p.typ === 'lm75' ? 0x48 : 0x27);
    const bits = (p.typ === 'bh1750' ? ['ADDR'] : ['A0', 'A1', 'A2']).map((q) => {
      const n = net(p, q);
      return powered(n) ? 1 : n === gnd || (partsIn(n).length <= 1 && !mcuIn(n).length) ? 0 : null;
    });
    if (bits.includes(null)) return null;
    return p.typ === 'bh1750' ? (bits[0] ? 0x5c : 0x23) : (p.typ === 'at24c02' ? 0x50 : 0x20) | bits[0]! | (bits[1]! << 1) | (bits[2]! << 2);
  };
  const byAddr = new Map<string, AufbauPart[]>();
  for (const p of c.config.bauteile) {
    if (!I2C_TYPES.includes(p.typ)) continue;
    const a = addrOf(p), sda = net(p, 'SDA'), scl = net(p, 'SCL');
    if (a === null || !mcuIn(sda).length || !mcuIn(scl).length) continue;
    const add = (x: number): void => { const k = `${sda}/${scl}/${x}`; byAddr.set(k, [...(byAddr.get(k) ?? []), p]); };
    add(a);
    if (p.typ === 'ds3231') add(0x57);   // AT24C32 auf dem Modul
  }
  for (const [k, ps] of byAddr) {
    if (ps.length < 2 || (k.endsWith('/87') && ps.every((q) => q.typ === 'ds3231'))) continue;   // zwei Uhren: 0x68 genügt als Meldung
    if (ps[ps.length - 1].typ === 'ds3231' && ps[0].typ !== 'ds3231') ps.reverse();   // Adresse der Uhr ist fest, der andere Baustein muss ausweichen
    const p = ps[ps.length - 1];
    out.push({ level: 'warnung', text: T('{0} und {1} haben dieselbe I2C-Adresse 0x{2}.', ps.slice(0, -1).map((q) => q.id).join(', '), p.id, Number(k.split('/')[2]).toString(16).toUpperCase()), part: p.id,
      fix: p.typ === 'bh1750' ? T('ADDR an einem Sensor mit 3V3 verbinden (Adresse 0x5C), am anderen offen lassen oder an GND.') : p.typ === 'ds3231' ? T('Die Adresse des DS3231 ist fest: nur eine Uhr je Bus.') : p.typ === 'pcf8574' || p.typ === 'at24c02' ? T('A0 … A2 von {0} anders beschalten.', p.id) : T('Bei {0} im Kontextmenü eine andere Adresse wählen.', p.id) });
  }
  return out;
}

/** Arduino-Name eines Port-Pins (erste Arduino-Leiste), sonst Morpho-Leistenpin */
export function pinLabel(signal: string): string {
  const a = BOARD_PINS.find((p) => p.signal === signal && p.arduino);
  if (a) return a.arduino!;
  const m = BOARD_PINS.find((p) => p.signal === signal);
  return m ? m.id : '–';
}
