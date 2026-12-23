/**
 * USART1 / USART2 des STM32C031C6 (nur Asynchronbetrieb, ohne DMA).
 *
 * Quelle: RM0490 Rev 6, Kapitel 26 (USART), Registerübersicht Tabelle 134.
 * Basisadressen: USART1 0x4001 3800 (IRQ 27, Takt RCC_APBENR2 Bit 14), USART2 0x4000 4400 (IRQ 28,
 * Takt RCC_APBENR1 (0x3C) Bit 17).
 *
 * Register (Offset): CR1 0x00, CR2 0x04, CR3 0x08, BRR 0x0C, GTPR 0x10, RTOR 0x14, RQR 0x18,
 * ISR 0x1C, ICR 0x20, RDR 0x24, TDR 0x28, PRESC 0x2C.
 *
 * Modelliert:
 * - UE/TE/RE mit Bestätigung TEACK (ISR Bit 21) und REACK (Bit 22), sobald UE und TE bzw. RE gesetzt sind.
 * - Senden: Ein Schreiben von TDR (nur bei UE und TE) hängt das Byte (untere 8 Bit) an das Ausgabeprotokoll
 *   an. TXE/TXFNF (ISR Bit 7), TC (Bit 6) und bei FIFO-Betrieb TXFE (Bit 23) und TXFT (Bit 27) sind danach
 *   sofort wieder gesetzt.
 * - Empfangen: `receive(byte)` legt ein Byte in RDR (RXNE, ISR Bit 5), solange UE und RE gesetzt sind; weitere
 *   Bytes werden in einer Warteschlange gehalten (der Simulator hat kein Overrun-Verhalten). Lesen von RDR
 *   holt das nächste Byte.
 * - Interrupt: IRQ-Anforderung (über `raise(irq)` des NVIC-Modells), wenn eine freigegebene Bedingung wahr ist
 *   (TXEIE/TXFNFIE Bit 7 mit TXE, TCIE Bit 6 mit TC, RXNEIE/RXFNEIE Bit 5 mit RXNE, bei FIFO TXFEIE Bit 30 mit
 *   TXFE und TXFTIE (CR3 Bit 23, bis 0.26.0 fälschlich Bit 31) mit TXFT). Die Anforderung wird nach jedem Schreibzugriff erneuert, der eine
 *   Bedingung oder eine Freigabe ändert (der NVIC-Pending-Bit-Mechanismus entspricht der Hardware). Über `irqLine`
 *   fragt der NVIC nach dem Ende des Handlers, ob noch eine Bedingung offen ist (seit 0.27.0).
 * - ICR löscht TC (Bit 6); Pegel-Flags wie TXE/TEACK/REACK werden aus dem Zustand abgeleitet.
 * - Takt: bei ausgeschaltetem RCC-Takt gilt wie bei SYSCFG: Lesen 0, Schreiben ignoriert.
 *
 * Bewusst NICHT modelliert: Übertragungsdauer (das Byte gilt als sofort gesendet; Baudrate/BRR werden nur
 * gespeichert, siehe `baudRate()`), Fehlerflags (ORE, FE, PE, NF), DMA, Auto-Baudrate, Smartcard/LIN/
 * IrDA/Synchronbetrieb, Hardware-Flusssteuerung, RS-485, Stop-Modi, Empfangs-FIFO-Schwellen. Pins werden
 * nicht geprüft: Das Byte erscheint im Protokoll, auch wenn die Pins nicht auf die Alternativfunktion
 * gestellt sind.
 */
import { Bus, type AccessSize, type Device } from './bus.ts';
import type { RccClockSource } from './stm32c031-syscfg.ts';

export interface UsartConfig {
  /** Name im Protokoll und Adressplan, z. B. "USART2" */
  name: string;
  base: number;
  irq: number;
  /** Offset des RCC-Taktfreigaberegisters (APBENR1 = 0x3C, APBENR2 = 0x40) und Bit des Freigabebits */
  rccOffset: number;
  rccBit: number;
}

export const STM32C031_USART1: UsartConfig = { name: 'USART1', base: 0x4001_3800, irq: 27, rccOffset: 0x40, rccBit: 14 };
export const STM32C031_USART2: UsartConfig = { name: 'USART2', base: 0x4000_4400, irq: 28, rccOffset: 0x3c, rccBit: 17 };

const R = { CR1: 0x00, CR2: 0x04, CR3: 0x08, BRR: 0x0c, GTPR: 0x10, RTOR: 0x14, RQR: 0x18, ISR: 0x1c, ICR: 0x20, RDR: 0x24, TDR: 0x28, PRESC: 0x2c } as const;

const CR1_UE = 1 << 0;
const CR1_RE = 1 << 2;
const CR1_TE = 1 << 3;
const CR1_TCIE = 1 << 6;
const CR1_TXEIE = 1 << 7;
const CR1_RXNEIE = 1 << 5;
const CR1_FIFOEN = 1 << 29;
const CR1_TXFEIE = 1 << 30;
const CR3_TXFTIE = 1 << 23;

const ISR_RXNE = 1 << 5;
const ISR_TC = 1 << 6;
const ISR_TXE = 1 << 7;
const ISR_TEACK = 1 << 21;
const ISR_REACK = 1 << 22;
const ISR_TXFE = 1 << 23;
const ISR_TXFT = 1 << 27;

/** Ein gesendetes Zeichen. */
export interface UsartTxByte {
  seq: number;
  cycle: number;
  byte: number;
}

export interface UsartOptions {
  /** Liefert den Zyklenzähler der CPU (für den Zeitstempel). */
  now?: () => number;
  /** Meldet eine Interrupt-Anforderung an den NVIC (z. B. `system.raise`). */
  raise?: (irq: number) => void;
  /** Wird bei jedem gesendeten Zeichen aufgerufen (für eine gemeinsame Konsole mehrerer USARTs). */
  onTx?: (byte: number, cycle: number) => void;
  /** Höchstzahl gespeicherter Zeichen (Ringpuffer). Standard 16384. */
  maxBytes?: number;
}

export interface Stm32C031UsartModel {
  readonly name: string;
  readonly cr1: number;
  readonly cr3: number;
  readonly brr: number;
  /** Zeichen mit Folgenummer > `seq`. */
  bytesSince(seq: number): UsartTxByte[];
  readonly lastSeq: number;
  /** Gesendete Zeichen, die wegen des Ringpuffers verloren gingen. */
  readonly dropped: number;
  /** Interrupt-Leitung: true, solange eine freigegebene Bedingung wahr ist (seit 0.27.0). */
  readonly irqLine: boolean;
  /** Empfangenes Zeichen von außen einspeisen (Konsole → Firmware). */
  receive(byte: number): void;
  /** Nominelle Baudrate aus BRR und der angegebenen Takt-Frequenz (nur Anzeige); 0 bei BRR = 0. */
  baudRate(clockHz: number): number;
  reset(): void;
}

const lane = (size: AccessSize): number => (size === 4 ? 0xffff_ffff : (1 << (size * 8)) - 1);
const rd = (w: number, off: number, size: AccessSize): number => (w >>> ((off & 3) * 8)) & lane(size);
function wr(w: number, off: number, size: AccessSize, v: number): number {
  const sh = (off & 3) * 8;
  const m = (lane(size) << sh) >>> 0;
  return ((w & ~m) | ((v << sh) & m)) >>> 0;
}

export function attachStm32c031Usart(
  bus: Bus,
  rcc: RccClockSource,
  cfg: UsartConfig,
  opts: UsartOptions = {},
): Stm32C031UsartModel {
  const now = opts.now ?? (() => 0);
  const maxBytes = opts.maxBytes ?? 16384;
  let cr1 = 0, cr2 = 0, cr3 = 0, brr = 0, gtpr = 0, rtor = 0, presc = 0;
  let tcFlag = true;
  const rxQueue: number[] = [];
  let seq = 0;
  let dropped = 0;
  const log: UsartTxByte[] = [];

  const clockOn = (): boolean => ((rcc.rccRegister(cfg.rccOffset) >>> cfg.rccBit) & 1) === 1;
  const fifo = (): boolean => (cr1 & CR1_FIFOEN) !== 0;
  const txReady = (): boolean => (cr1 & CR1_UE) !== 0 && (cr1 & CR1_TE) !== 0;

  function isr(): number {
    const ue = (cr1 & CR1_UE) !== 0;
    let v = 0;
    if (ue && (cr1 & CR1_TE)) v |= ISR_TEACK;
    if (ue && (cr1 & CR1_RE)) v |= ISR_REACK;
    // Sender: ohne TE/UE ist nichts "leer" im Sinn einer Sendefähigkeit, aber TXE ist laut RM0490 nach Reset 1.
    v |= ISR_TXE;
    if (tcFlag) v |= ISR_TC;
    if (fifo()) v |= ISR_TXFE | ISR_TXFT;
    if (rxQueue.length > 0) v |= ISR_RXNE;
    return v >>> 0;
  }

  function wantsIrq(): boolean {
    const s = isr();
    if ((cr1 & CR1_TXEIE) && (s & ISR_TXE)) return true;
    if ((cr1 & CR1_TCIE) && (s & ISR_TC)) return true;
    if ((cr1 & CR1_RXNEIE) && (s & ISR_RXNE)) return true;
    if (fifo()) {
      if ((cr1 & CR1_TXFEIE) && (s & ISR_TXFE)) return true;
      if ((cr3 & CR3_TXFTIE) && (s & ISR_TXFT)) return true;
    }
    return false;
  }
  const irqLine = (): boolean => (cr1 & CR1_UE) !== 0 && clockOn() && wantsIrq();
  function update(): void {
    if (irqLine()) opts.raise?.(cfg.irq);
  }

  function resetState(): void {
    cr1 = cr2 = cr3 = brr = gtpr = rtor = presc = 0;
    tcFlag = true;
    rxQueue.length = 0;
  }

  const dev: Device = {
    read(offset, size) {
      if (!clockOn()) return 0;
      const reg = offset & ~3;
      let w = 0;
      switch (reg) {
        case R.CR1: w = cr1; break;
        case R.CR2: w = cr2; break;
        case R.CR3: w = cr3; break;
        case R.BRR: w = brr; break;
        case R.GTPR: w = gtpr; break;
        case R.RTOR: w = rtor; break;
        case R.RQR: w = 0; break;
        case R.ISR: w = isr(); break;
        case R.ICR: w = 0; break;
        case R.RDR:
          if ((cr1 & CR1_UE) && (cr1 & CR1_RE) && rxQueue.length > 0) {
            w = rxQueue.shift()!;
          }
          break;
        case R.TDR: w = 0; break;
        case R.PRESC: w = presc; break;
        default: w = 0;
      }
      return rd(w, offset, size);
    },
    write(offset, size, value) {
      if (!clockOn()) return;
      const reg = offset & ~3;
      switch (reg) {
        case R.CR1:
          cr1 = wr(cr1, offset, size, value) & 0x7fff_ffff;
          if (!(cr1 & CR1_UE)) tcFlag = true;
          break;
        case R.CR2: cr2 = wr(cr2, offset, size, value); break;
        case R.CR3: cr3 = wr(cr3, offset, size, value); break;
        case R.BRR: brr = wr(brr, offset, size, value) & 0xffff; break;
        case R.GTPR: gtpr = wr(gtpr, offset, size, value) & 0xffff; break;
        case R.RTOR: rtor = wr(rtor, offset, size, value); break;
        case R.RQR:
          // RXFRQ (Bit 3) leert den Empfang; TXFRQ (Bit 4) leert die Sende-FIFO (hier immer leer).
          if (wr(0, offset, size, value) & (1 << 3)) rxQueue.length = 0;
          break;
        case R.ICR:
          if (wr(0, offset, size, value) & ISR_TC) tcFlag = false;
          break;
        case R.TDR:
          if (txReady()) {
            const byte = wr(0, offset, size, value) & 0xff;
            seq++;
            log.push({ seq, cycle: now(), byte });
            if (log.length > maxBytes) { log.shift(); dropped++; }
            opts.onTx?.(byte, now());
            tcFlag = true; // Übertragung gilt sofort als abgeschlossen
          }
          break;
        case R.PRESC: presc = wr(presc, offset, size, value) & 0xf; break;
        default: break;
      }
      update();
    },
  };
  bus.mapDevice(cfg.name, cfg.base, 0x400, dev);

  return {
    name: cfg.name,
    get cr1() { return cr1; },
    get cr3() { return cr3; },
    get brr() { return brr; },
    get lastSeq() { return seq; },
    get dropped() { return dropped; },
    get irqLine() { return irqLine(); },
    bytesSince(s: number) {
      if (log.length === 0 || log[log.length - 1].seq <= s) return [];
      const first = log.findIndex((e) => e.seq > s);
      return log.slice(first);
    },
    receive(byte: number) {
      if (!clockOn() || !(cr1 & CR1_UE) || !(cr1 & CR1_RE)) return;
      rxQueue.push(byte & 0xff);
      update();
    },
    baudRate(clockHz: number) {
      return brr > 0 ? Math.round(clockHz / brr) : 0;
    },
    reset() { resetState(); },
  };
}
