/**
 * Steckleisten des NUCLEO-C031C6 (MB1717) für „Eigener Aufbau“ (seit 0.17.0).
 * Quelle: UM2953 Rev 2, Bild 7 (ST-morpho CN7/CN10) und Tabelle 11 (Arduino CN5/CN6/CN8/CN9).
 *
 * Die Innenreihen der Morpho-Leisten tragen dieselben Signale wie die Arduino-Buchse daneben
 * (CN7 gerade Reihen 5–12 = CN6, 14–19 = CN8; CN10 ungerade Reihen 2–11 = CN5, 12–19 = CN9).
 *
 * Unklar in UM2953 (Signal steht doppelt): CN7-4 (PD2, auch CN7-3), CN10-16 (PB12, auch CN10-14),
 * CN10-34 (PB0, auch CN10-17). Diese drei Stifte gelten hier als „nicht verwendbar“, bis der Schaltplan
 * geklärt ist; jedes GPIO ist trotzdem über einen anderen Stift erreichbar.
 * A4/A5 sind wie im übrigen Machinula PA11/PA12 (Lötbrücken-Variante PB9/PB8 nicht nachgebildet).
 *
 * Koordinaten: Zeichenfläche „Eigener Aufbau“, Platine links oben bei (110, 60), Maßstab 0,8 der Bildpunkte aus UM2953.
 */

// Seit 0.18.0 liegen alle Stifte auf dem Panelraster GRID (18 Zeichenpunkte = 2,54 mm): Platine leicht verschoben,
// Stiftspalten und -reihen auf das Raster gerundet.
export const GRID = 18;
const snap = (v: number): number => Math.round(v / GRID) * GRID;
export const BOARD = { ox: 104.4, oy: 60.4, k: 0.8, w: 590 * 0.8, h: 695 * 0.8 } as const;

/** Signale, die keine Port-Pins sind */
export type SupplySignal = 'GND' | '3V3' | '5V' | 'VIN' | 'E5V' | 'VDD' | 'AVDD' | 'AGND' | 'IOREF' | 'NRST' | '5V-USB-CHG' | 'NC' | 'UNKLAR';

export interface BoardPin {
  /** z. B. "CN10-23" */
  id: string;
  header: 'CN5' | 'CN6' | 'CN7' | 'CN8' | 'CN9' | 'CN10';
  num: number;
  /** Port-Pin ("PA15") oder Versorgung/NC */
  signal: string;
  /** Arduino-Name (nur Arduino-Leisten), z. B. "D7", "A0" */
  arduino?: string;
  /** Aufdruck an der Arduino-Leiste, z. B. "PWM/D3" */
  silk?: string;
  x: number;
  y: number;
}

const X = (rx: number): number => BOARD.ox + BOARD.k * rx;
const Y = (ry: number): number => BOARD.oy + BOARD.k * ry;
/** y einer Morpho-Reihe 1 … 19 */
export const rowY = (r: number): number => snap(Y(262)) + (r - 1) * GRID;
export const COL = { c7o: snap(X(27)), c7i: snap(X(50)), al: snap(X(88)), ar: snap(X(503)), c10i: snap(X(545)), c10o: snap(X(567)) } as const;

const CN7_ODD = ['PD0', 'PD2', 'VDD', 'PA14', 'NC', 'NC', 'PA13', 'NC', 'PC6', 'GND', 'NC', 'PC13', 'PC14', 'NC', 'PF0', 'PF1', 'NC', 'PB11', 'PA2'];
// CN7-4, CN10-16 und CN10-34 nach UM2953 Rev 2, Abb. 7: zweiter Stift für PD2, PB12 bzw. PB0 (bis 0.17.5 „unklar“).
// Bestätigt: ST Community (Okt. 2024, CN7-3/CN7-4 beide PD2); Wokwi-Board st-nucleo-c031c6 (PD2.2, PB12.1/.2, PB0.1/.2).
const CN7_EVEN = ['PD1', 'PD2', 'E5V', 'GND', 'NC', 'IOREF', 'NRST', '3V3', '5V', 'GND', 'GND', 'VIN', 'NC', 'PA0', 'PA1', 'PA4', 'PB1', 'PA11', 'PA12'];
const CN10_ODD = ['PD3', 'PB8', 'PB9', 'AVDD', 'GND', 'PA5', 'PA6', 'PA7', 'PB0', 'PC7', 'PA9', 'PA15', 'PB5', 'PB4', 'PB10', 'PB3', 'PA10', 'PB6', 'PB7'];
const CN10_EVEN = ['NC', 'NC', 'NC', '5V-USB-CHG', 'PA3', 'PC15', 'PB12', 'PB12', 'PB2', 'GND', 'PF3', 'PA8', 'PB15', 'PB14', 'PB13', 'AGND', 'PB0', 'NC', 'NC'];
/** Arduino-Leisten: [Aufdruck, Arduino-Name] in Reihenfolge der Morpho-Reihen */
const CN6 = [['NC', ''], ['IOREF', ''], ['NRST', ''], ['3V3', ''], ['5V', ''], ['GND', ''], ['GND', ''], ['VIN', '']];   // Reihen 5–12
const CN8 = [['A0', 'A0'], ['A1', 'A1'], ['A2', 'A2'], ['A3', 'A3'], ['A4', 'A4'], ['A5', 'A5']];                    // Reihen 14–19
const CN5 = [['SCL/D15', 'D15'], ['SDA/D14', 'D14'], ['AVDD', ''], ['GND', ''], ['SCK/D13', 'D13'], ['MISO/D12', 'D12'], ['PWM/MOSI/D11', 'D11'], ['PWM/CS/D10', 'D10'], ['PWM/D9', 'D9'], ['D8', 'D8']]; // Reihen 2–11
const CN9 = [['D7', 'D7'], ['PWM/D6', 'D6'], ['PWM/D5', 'D5'], ['D4', 'D4'], ['PWM/D3', 'D3'], ['D2', 'D2'], ['TX/D1', 'D1'], ['RX/D0', 'D0']];   // Reihen 12–19

function build(): BoardPin[] {
  const out: BoardPin[] = [];
  for (let r = 1; r <= 19; r++) {
    out.push({ id: `CN7-${2 * r - 1}`, header: 'CN7', num: 2 * r - 1, signal: CN7_ODD[r - 1], x: COL.c7o, y: rowY(r) });
    out.push({ id: `CN7-${2 * r}`, header: 'CN7', num: 2 * r, signal: CN7_EVEN[r - 1], x: COL.c7i, y: rowY(r) });
    out.push({ id: `CN10-${2 * r - 1}`, header: 'CN10', num: 2 * r - 1, signal: CN10_ODD[r - 1], x: COL.c10i, y: rowY(r) });
    out.push({ id: `CN10-${2 * r}`, header: 'CN10', num: 2 * r, signal: CN10_EVEN[r - 1], x: COL.c10o, y: rowY(r) });
  }
  CN6.forEach(([silk, a], i) => out.push({ id: `CN6-${i + 1}`, header: 'CN6', num: i + 1, signal: CN7_EVEN[4 + i], silk, arduino: a || undefined, x: COL.al, y: rowY(5 + i) }));
  CN8.forEach(([silk, a], i) => out.push({ id: `CN8-${i + 1}`, header: 'CN8', num: i + 1, signal: CN7_EVEN[13 + i], silk, arduino: a, x: COL.al, y: rowY(14 + i) }));
  // CN5 ist laut UM2953 von Pin 10 (D15) oben nach Pin 1 (D8) unten nummeriert
  CN5.forEach(([silk, a], i) => out.push({ id: `CN5-${10 - i}`, header: 'CN5', num: 10 - i, signal: CN10_ODD[1 + i], silk, arduino: a || undefined, x: COL.ar, y: rowY(2 + i) }));
  // CN9: Pin 8 (D7) oben … Pin 1 (D0) unten
  CN9.forEach(([silk, a], i) => out.push({ id: `CN9-${8 - i}`, header: 'CN9', num: 8 - i, signal: CN10_ODD[11 + i], silk, arduino: a, x: COL.ar, y: rowY(12 + i) }));
  return out;
}

export const BOARD_PINS: readonly BoardPin[] = build();

/** Port-Pins, die Machinula selbst braucht (Konsole USART2, Debug SWD) – im eigenen Aufbau gesperrt */
export const LOCKED: Readonly<Record<string, string>> = { PA2: 'Konsole (USART2 TX)', PA3: 'Konsole (USART2 RX)', PA13: 'Debug (SWDIO)', PA14: 'Debug (SWCLK)' };

export const isPortPin = (s: string): boolean => /^P[A-F]\d{1,2}$/.test(s);

/**
 * Stift der Platine zu einem Namen aus der Aufbau-Datei: Leistenpin ("CN10-23"), Arduino-Name ("D7", "A0"),
 * Port-Pin ("PA15", bevorzugt an der Arduino-Leiste) oder Versorgung ("GND", "3V3", "5V").
 */
export function findBoardPin(name: string): BoardPin | undefined {
  const n = name.trim().toUpperCase();
  const byId = BOARD_PINS.find((p) => p.id === n);
  if (byId) return byId;
  const byArduino = BOARD_PINS.find((p) => p.arduino === n);
  if (byArduino) return byArduino;
  const ard = BOARD_PINS.find((p) => p.signal === n && (p.header === 'CN5' || p.header === 'CN6' || p.header === 'CN8' || p.header === 'CN9'));
  if (ard) return ard;
  return BOARD_PINS.find((p) => p.signal === n);
}

/** Alle Stifte mit demselben Signal (z. B. PA15 an CN9-8 und CN10-23) */
export function samePins(signal: string): BoardPin[] {
  return BOARD_PINS.filter((p) => p.signal === signal);
}
