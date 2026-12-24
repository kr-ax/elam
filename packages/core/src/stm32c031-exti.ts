/**
 * EXTI (externe Interrupts) des STM32C031C6, Basisadresse 0x4002 1800.
 *
 * Quelle: RM0490 Rev 6, Kapitel 14 (EXTI), Tabelle 60 (Leitungen), Abschnitte 14.5.1–14.5.16 und
 * Tabelle 4 (Vektortabelle: EXTI0_1 = IRQ 5, EXTI2_3 = IRQ 6, EXTI4_15 = IRQ 7).
 *
 * Register (Offset): RTSR1 0x00, FTSR1 0x04, SWIER1 0x08, RPR1 0x0C, FPR1 0x10,
 * EXTICR1..4 0x60/0x64/0x68/0x6C (je 4 Leitungen, 8 Bit pro Leitung: 0=PA, 1=PB, 2=PC, 3=PD, 5=PF),
 * IMR1 0x80 (Reset 0xFFF8_0000), EMR1 0x84.
 *
 * Modelliert (die konfigurierbaren Leitungen 0–15, also alle GPIO-Pins):
 * - Portauswahl pro Leitung über EXTICR. Es zählt nur der Pin mit der Nummer der Leitung (Leitung 7 = Px7).
 * - Flankenerkennung am Pegel des gewählten Pins (steigend RTSR, fallend FTSR, beide möglich).
 *   Der Pegel gilt auch dann, wenn der Pin ein Ausgang ist (wie bei der Hardware, der Eingang hängt am Pad).
 * - Pending-Bits RPR1/FPR1 (rc_w1, Schreiben von 1 löscht), nur gesetzt, wenn IMR1 die Leitung freigibt
 *   (RM0490 Tabelle 61). Die Flankenerkennung läuft auch bei gesperrter Maske mit, so dass ein späteres
 *   Freigeben keine alte Flanke nachträglich meldet.
 * - SWIER1: Schreiben von 1 löst eine steigende Flanke aus (unabhängig von RTSR/FTSR), liest immer 0.
 * - Interrupt-Anforderung an den NVIC: Leitung 0–1 → IRQ 5, 2–3 → IRQ 6, 4–15 → IRQ 7. Sie steht an, solange ein
 *   freigegebenes Pending-Bit gesetzt ist (RM0490 14.4: erst das Löschen nimmt die Anforderung zurück). `raise` meldet
 *   den Beginn, `irqLine` den Zustand: Ein Handler, der RPR1/FPR1 nicht löscht, läuft darum wie auf der Platine immer
 *   wieder (seit 0.27.0; vorher lief er nur einmal und der Fehler blieb verborgen).
 * - Ändert sich die Portauswahl (EXTICR), wird der neue Pegel der Leitung übernommen; ein dadurch
 *   entstehender Pegelwechsel zählt wie an der Hardware als Flanke (dort ein Glitch).
 *
 * - Ereignisse (EMR1) wecken eine mit WFE schlafende CPU (seit 0.31.0). Aus Stop wecken die Leitungen 0–15 und die RTC (Leitung 19,
 *   Maske in IMR1); das prüft der Simulator.
 *
 * Bewusst NICHT modelliert: die direkten Leitungen von I2C1, USART1 und LSE_CSS, die Leitungen 34/36
 * der Variante STM32C071 (RTSR2 usw., dort „reserved"), Takt/Reset-Gating.
 */
import { Bus, type AccessSize, type Device } from './bus.ts';
import type { GpioPortName } from './stm32c031-gpio.ts';

export const STM32C031_EXTI_BASE = 0x4002_1800;
export const STM32C031_EXTI_SIZE = 0x400;

export const EXTI_REG = {
  RTSR1: 0x00,
  FTSR1: 0x04,
  SWIER1: 0x08,
  RPR1: 0x0c,
  FPR1: 0x10,
  EXTICR1: 0x60,
  EXTICR2: 0x64,
  EXTICR3: 0x68,
  EXTICR4: 0x6c,
  IMR1: 0x80,
  EMR1: 0x84,
} as const;

/** Reset-Wert von EXTI_IMR1 (direkte Leitungen freigegeben, GPIO-Leitungen gesperrt). */
export const EXTI_IMR1_RESET = 0xfff8_0000;

/** IRQ-Nummern (NVIC-Position) für die Leitungsgruppen. */
export const EXTI_IRQ = { LINES_0_1: 5, LINES_2_3: 6, LINES_4_15: 7 } as const;

const PORT_OF_CODE: Readonly<Record<number, GpioPortName>> = { 0: 'A', 1: 'B', 2: 'C', 3: 'D', 5: 'F' };

export function extiIrqOfLine(line: number): number {
  return line <= 1 ? EXTI_IRQ.LINES_0_1 : line <= 3 ? EXTI_IRQ.LINES_2_3 : EXTI_IRQ.LINES_4_15;
}

export interface ExtiOptions {
  /** Meldet eine Interrupt-Anforderung an den NVIC (z. B. `system.raise`). */
  raise?: (irq: number) => void;
  /** Ereignis für WFE: Flanke an einer in EMR1 freigegebenen Leitung (seit 0.31.0) */
  event?: () => void;
  /** Liefert den aktuellen Pegel eines Pins (z. B. `gpio.pinLevel`). */
  pinLevel: (port: GpioPortName, pin: number) => boolean;
}

export interface Stm32C031ExtiModel {
  /** Von der GPIO-Seite aufzurufen, wenn sich der Pegel eines Pins geändert hat. */
  pinChanged(port: GpioPortName, pin: number, level: boolean): void;
  /** Gewählter Port einer Leitung (0–15), `null` bei reserviertem Code. */
  linePort(line: number): GpioPortName | null;
  /** Interrupt-Leitung zum NVIC (IRQ 5, 6 oder 7): true, solange ein freigegebenes Pending-Bit gesetzt ist (seit 0.27.0). */
  irqLine(irq: number): boolean;
  /** Register-Schnappschuss für Tests und Anzeige. */
  state(): { rtsr: number; ftsr: number; rpr: number; fpr: number; imr: number; emr: number; exticr: number[] };
  reset(): void;
}

function readLane(word: number, offset: number, size: AccessSize): number {
  const mask = size === 4 ? 0xffff_ffff : (1 << (size * 8)) - 1;
  return (word >>> ((offset & 3) * 8)) & mask;
}

function mergeLane(word: number, offset: number, size: AccessSize, value: number): number {
  const shift = (offset & 3) * 8;
  const mask = ((size === 4 ? 0xffff_ffff : (1 << (size * 8)) - 1) << shift) >>> 0;
  return ((word & ~mask) | ((value << shift) & mask)) >>> 0;
}

export function attachStm32c031Exti(bus: Bus, opts: ExtiOptions): Stm32C031ExtiModel {
  let rtsr = 0;
  let ftsr = 0;
  let rpr = 0;
  let fpr = 0;
  let imr = EXTI_IMR1_RESET;
  let emr = 0;
  let exticr = [0, 0, 0, 0];
  /** Zuletzt gesehener Pegel jeder Leitung (Ausgang des Multiplexers). */
  let lineLevel = 0;

  const portOf = (line: number): GpioPortName | null => {
    const code = (exticr[line >> 2]! >>> ((line & 3) * 8)) & 0xff;
    return PORT_OF_CODE[code] ?? null;
  };

  const GROUPS: ReadonlyArray<readonly [irq: number, mask: number]> = [[EXTI_IRQ.LINES_0_1, 0x0003], [EXTI_IRQ.LINES_2_3, 0x000c], [EXTI_IRQ.LINES_4_15, 0xfff0]];
  /** Leitungen, deren Anforderung ansteht */
  const active = (): number => (rpr | fpr) & imr & 0xffff;
  let lastActive = 0;
  /** Beginnt eine der drei Anforderungen, den NVIC wecken. */
  const update = (): void => {
    const a = active(), before = lastActive;
    lastActive = a;
    if (a === before) return;
    for (const [irq, mask] of GROUPS) if ((a & mask) !== 0 && (before & mask) === 0) opts.raise?.(irq);
  };

  /** Flanke an einer Leitung: Pending nur bei freigegebener Maske. */
  const edge = (line: number, rising: boolean): void => {
    const bit = 1 << line;
    if ((emr >>> line) & 1) opts.event?.();
    if (!((imr >>> line) & 1)) return;
    if (rising) rpr = (rpr | bit) >>> 0;
    else fpr = (fpr | bit) >>> 0;
  };

  /** Neuen Pegel einer Leitung verarbeiten. */
  const setLine = (line: number, level: boolean): void => {
    const bit = 1 << line;
    const old = (lineLevel & bit) !== 0;
    if (old === level) return;
    lineLevel = level ? (lineLevel | bit) >>> 0 : (lineLevel & ~bit) >>> 0;
    if (level && (rtsr & bit)) edge(line, true);
    else if (!level && (ftsr & bit)) edge(line, false);
  };

  /** Pegel aller Leitungen neu aus dem Multiplexer lesen (nach EXTICR-Änderung). */
  const resample = (): void => {
    for (let line = 0; line < 16; line++) {
      const port = portOf(line);
      setLine(line, port ? opts.pinLevel(port, line) : false);
    }
  };

  const readReg = (reg: number): number => {
    switch (reg) {
      case EXTI_REG.RTSR1: return rtsr;
      case EXTI_REG.FTSR1: return ftsr;
      case EXTI_REG.SWIER1: return 0;
      case EXTI_REG.RPR1: return rpr;
      case EXTI_REG.FPR1: return fpr;
      case EXTI_REG.EXTICR1: return exticr[0]!;
      case EXTI_REG.EXTICR2: return exticr[1]!;
      case EXTI_REG.EXTICR3: return exticr[2]!;
      case EXTI_REG.EXTICR4: return exticr[3]!;
      case EXTI_REG.IMR1: return imr;
      case EXTI_REG.EMR1: return emr;
      default: return 0;
    }
  };

  const dev: Device = {
    read(offset: number, size: AccessSize): number {
      return readLane(readReg(offset & ~3), offset, size) >>> 0;
    },
    write(offset: number, size: AccessSize, value: number): void {
      const reg = offset & ~3;
      const merged = (): number => mergeLane(readReg(reg), offset, size, value);
      switch (reg) {
        case EXTI_REG.RTSR1: rtsr = merged() & 0xffff; break;
        case EXTI_REG.FTSR1: ftsr = merged() & 0xffff; break;
        case EXTI_REG.SWIER1: {
          const v = mergeLane(0, offset, size, value) & 0xffff;
          for (let line = 0; line < 16; line++) if ((v >>> line) & 1) edge(line, true);
          break;
        }
        case EXTI_REG.RPR1: rpr = (rpr & ~(mergeLane(0, offset, size, value) & 0xffff)) >>> 0; break;
        case EXTI_REG.FPR1: fpr = (fpr & ~(mergeLane(0, offset, size, value) & 0xffff)) >>> 0; break;
        case EXTI_REG.EXTICR1:
        case EXTI_REG.EXTICR2:
        case EXTI_REG.EXTICR3:
        case EXTI_REG.EXTICR4: {
          const i = (reg - EXTI_REG.EXTICR1) >> 2;
          exticr[i] = merged();
          resample();
          break;
        }
        case EXTI_REG.IMR1: imr = merged(); break;
        case EXTI_REG.EMR1: emr = merged(); break;
        default: break;
      }
      update();
    },
  };
  resample();
  bus.mapDevice('EXTI', STM32C031_EXTI_BASE, STM32C031_EXTI_SIZE, dev);

  return {
    pinChanged(port: GpioPortName, pin: number, level: boolean): void {
      if (pin < 0 || pin > 15 || portOf(pin) !== port) return;
      setLine(pin, level);
      update();
    },
    linePort: portOf,
    irqLine: (irq) => GROUPS.some(([n, mask]) => n === irq && (active() & mask) !== 0),
    state() {
      return { rtsr, ftsr, rpr, fpr, imr, emr, exticr: [...exticr] };
    },
    reset(): void {
      rtsr = ftsr = rpr = fpr = emr = 0;
      imr = EXTI_IMR1_RESET;
      exticr = [0, 0, 0, 0];
      lineLevel = 0;
      lastActive = 0;
      resample();
    },
  };
}
