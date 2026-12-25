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
 * - Senden mit echter Dauer (seit 0.28.0; vorher galt jedes Byte sofort als gesendet): Ein Schreiben von TDR (nur bei UE
 *   und TE) legt das Byte (untere 8 Bit) ins freie Schieberegister. Ist es belegt, wartet das Byte in TDR bzw. bei FIFO-
 *   Betrieb (nur USART1) in der FIFO mit 8 Plätzen. Ein Rahmen dauert (1 Startbit + 7/8/9 Datenbits + Stoppbits) Bitzeiten,
 *   die Bitzeit folgt aus BRR, OVER8 und PRESC. TXE/TXFNF (ISR Bit 7), TC (Bit 6), TXFE (Bit 23) und TXFT (Bit 27) folgen
 *   daraus (Bild 255). Mit BRR = 0 läuft kein Bittakt: Es wird nie etwas gesendet, TC kommt nie.
 *   Ein Byte erscheint im Ausgabeprotokoll, sobald sein Startbit beginnt.
 * - Empfangen: `receive(byte)` übergibt ein fertig empfangenes Byte (Ende des Stoppbits) an RDR (RXNE, ISR Bit 5), solange
 *   UE und RE gesetzt sind. Wurde das vorige noch nicht gelesen, geht das neue verloren und ORE (Bit 3) wird gesetzt (seit
 *   0.28.0; bei FIFO-Betrieb erst nach 9 Bytes); mit OVRDIS überschreibt es das alte. `feed(bytes)` schickt Bytes von außen
 *   mit der eingestellten Baudrate nacheinander herein (Eingaben in der Konsole).
 * - Interrupt: IRQ-Anforderung (über `raise(irq)` des NVIC-Modells), wenn eine freigegebene Bedingung wahr ist
 *   (TXEIE/TXFNFIE Bit 7 mit TXE, TCIE Bit 6 mit TC, RXNEIE/RXFNEIE Bit 5 mit RXNE oder ORE, EIE (CR3 Bit 0) mit ORE,
 *   bei FIFO TXFEIE Bit 30 mit TXFE und TXFTIE (CR3 Bit 23, bis 0.26.0 fälschlich Bit 31) mit TXFT). Die Anforderung wird
 *   nach jedem Schreibzugriff und jedem Rahmenende erneuert (der NVIC-Pending-Bit-Mechanismus entspricht der Hardware). Über `irqLine`
 *   fragt der NVIC nach dem Ende des Handlers, ob noch eine Bedingung offen ist (seit 0.27.0).
 * - ICR löscht TC (Bit 6) und ORE (Bit 3); Pegel-Flags wie TXE/TEACK/REACK werden aus dem Zustand abgeleitet.
 * - UE = 0 bricht alles ab und setzt die Flags zurück (RM0490 26.8.1). RQR: RXFRQ leert den Empfang, TXFRQ die FIFO.
 * - Takt: bei ausgeschaltetem RCC-Takt gilt wie bei SYSCFG: Lesen 0, Schreiben ignoriert.
 *
 * Ereignisse (Regel in bus.ts): Rahmenende beim Senden und Ende eines Bytes aus `feed`. Der Simulator ruft `tick()` ab
 * `due` auf; `wake` meldet, dass `due` früher liegt als zuletzt gefragt. Deshalb sind ISR und die Einstellungsregister
 * `quietRead`, und Warteschleifen wie `while (!(USART2->ISR & USART_ISR_TC));` werden übersprungen.
 *
 * Bewusst NICHT modelliert: Leerlaufrahmen nach dem Setzen von TE, Schreibschutz einzelner Bits bei UE = 1, Fehlerflags FE, PE, NF, Break, IDLE und BUSY, DMA,
 * Auto-Baudrate, Smartcard/LIN/IrDA/Synchronbetrieb, Hardware-Flusssteuerung, RS-485, Stop-Modi, Empfangs-FIFO-Schwellen.
 * Pins werden nicht geprüft: Das Byte erscheint im Protokoll, auch wenn die Pins nicht auf die Alternativfunktion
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
  /** true: FIFO und Vorteiler vorhanden (USART1 „FULL“, USART2 „BASIC“, RM0490 Tabelle 124/125) */
  full: boolean;
}

export const STM32C031_USART1: UsartConfig = { name: 'USART1', base: 0x4001_3800, irq: 27, rccOffset: 0x40, rccBit: 14, full: true };
export const STM32C031_USART2: UsartConfig = { name: 'USART2', base: 0x4000_4400, irq: 28, rccOffset: 0x3c, rccBit: 17, full: false };

const R = { CR1: 0x00, CR2: 0x04, CR3: 0x08, BRR: 0x0c, GTPR: 0x10, RTOR: 0x14, RQR: 0x18, ISR: 0x1c, ICR: 0x20, RDR: 0x24, TDR: 0x28, PRESC: 0x2c } as const;

const CR1_UE = 1 << 0;
const CR1_RE = 1 << 2;
const CR1_TE = 1 << 3;
const CR1_TCIE = 1 << 6;
const CR1_TXEIE = 1 << 7;
const CR1_RXNEIE = 1 << 5;
const CR1_M0 = 1 << 12;
const CR1_OVER8 = 1 << 15;
const CR1_M1 = 1 << 28;
const CR1_FIFOEN = 1 << 29;
const CR1_TXFEIE = 1 << 30;
const CR3_EIE = 1 << 0;
const CR3_OVRDIS = 1 << 12;
const CR3_TXFTIE = 1 << 23;

/** Stoppbits nach CR2 Bit 13:12 */
const STOPP = [1, 0.5, 2, 1.5];
/** Teiler nach PRESC (RM0490 26.8.14) */
const VORTEILER = [1, 2, 4, 6, 8, 10, 12, 16, 32, 64, 128, 256];
/** Plätze der Sende-FIFO; beim Empfang kommt RDR dazu (RXFF: „RXFIFO size + 1“) */
const FIFO_PLAETZE = 8;
/** Freie Plätze, ab denen TXFT gesetzt ist, nach TXFTCFG (CR3 Bit 31:29) */
const TXFT_FREI = [1, 2, 4, 6, 7, 8];

const ISR_ORE = 1 << 3;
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
  /** Wird bei jedem gesendeten Zeichen aufgerufen, sobald sein Startbit beginnt (für eine gemeinsame Konsole mehrerer USARTs). */
  onTx?: (byte: number, cycle: number) => void;
  /** Höchstzahl gespeicherter Zeichen (Ringpuffer). Standard 16384. */
  maxBytes?: number;
  /** Das nächste Ereignis (`due`) liegt früher als zuletzt gefragt (seit 0.28.0). */
  wake?: () => void;
}

export interface Stm32C031UsartModel {
  readonly name: string;
  readonly cr1: number;
  readonly cr3: number;
  readonly brr: number;
  /** Dauer eines Bits in CPU-Takten aus BRR, OVER8 und PRESC; 0 bei BRR = 0 (seit 0.28.0) */
  readonly bitCycles: number;
  /** TX und RX an den Pins getauscht (CR2 Bit 15 SWAP, seit 0.35.1) */
  readonly swap: boolean;
  /** Zeichen mit Folgenummer > `seq`. */
  bytesSince(seq: number): UsartTxByte[];
  readonly lastSeq: number;
  /** Gesendete Zeichen, die wegen des Ringpuffers verloren gingen. */
  readonly dropped: number;
  /** Interrupt-Leitung: true, solange eine freigegebene Bedingung wahr ist (seit 0.27.0). */
  readonly irqLine: boolean;
  /** Takt des nächsten Ereignisses (Rahmenende beim Senden oder Empfangen), Infinity im Leerlauf (seit 0.28.0). */
  readonly due: number;
  /** Ereignisse bis jetzt ausführen (nach jedem CPU-Schritt ab `due`). */
  tick(): void;
  /** Takte bis zum nächsten Ereignis (für `cpu.eventSources`). */
  ticksToNextEvent(): number;
  /** Ein fertig empfangenes Zeichen (Ende des Stoppbits), z. B. vom RX-Pin. */
  receive(byte: number): void;
  /** Zeichen von außen, die nacheinander mit der eingestellten Baudrate ankommen (Konsole → Firmware, seit 0.28.0). */
  feed(bytes: readonly number[]): void;
  /** Baudrate bei der angegebenen Takt-Frequenz (nur Anzeige); 0 bei BRR = 0. */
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
  let ore = false;
  let shiftEnd = Infinity;            // Ende des laufenden Rahmens beim Senden
  let shifting = false;               // Schieberegister belegt (bei BRR = 0 für immer)
  let txWait: number[] = [];          // TDR bzw. Sende-FIFO
  let feedQueue: number[] = [];       // von außen, noch unterwegs; das erste endet bei feedEnd
  let feedEnd = Infinity;
  const rxQueue: number[] = [];       // RDR bzw. Empfangs-FIFO
  let seq = 0;
  let dropped = 0;
  const log: UsartTxByte[] = [];

  const clockOn = (): boolean => ((rcc.rccRegister(cfg.rccOffset) >>> cfg.rccBit) & 1) === 1;
  const fifo = (): boolean => cfg.full && (cr1 & CR1_FIFOEN) !== 0;
  const txReady = (): boolean => (cr1 & CR1_UE) !== 0 && (cr1 & CR1_TE) !== 0;
  const rxReady = (): boolean => (cr1 & CR1_UE) !== 0 && (cr1 & CR1_RE) !== 0;
  const txPlaetze = (): number => (fifo() ? FIFO_PLAETZE : 1);

  /** Dauer eines Bits in CPU-Takten (RM0490 26.5.7, 26.8.14); 0 ohne Bittakt (BRR = 0) */
  function bitCycles(): number {
    const div = cr1 & CR1_OVER8 ? ((brr & 0xfff0) | ((brr & 7) << 1)) / 2 : brr;
    return div * (cfg.full ? VORTEILER[presc] ?? 256 : 1);
  }
  /** Dauer eines Rahmens in CPU-Takten (RM0490 26.5.3); Infinity ohne Bittakt */
  function frameCycles(): number {
    const daten = cr1 & CR1_M0 ? 9 : cr1 & CR1_M1 ? 7 : 8;
    return bitCycles() > 0 ? Math.round((1 + daten + STOPP[(cr2 >>> 12) & 3]) * bitCycles()) : Infinity;
  }

  function isr(): number {
    const ue = (cr1 & CR1_UE) !== 0;
    let v = 0;
    if (ue && (cr1 & CR1_TE)) v |= ISR_TEACK;
    if (ue && (cr1 & CR1_RE)) v |= ISR_REACK;
    // Sender: ohne TE/UE ist nichts "leer" im Sinn einer Sendefähigkeit, aber TXE ist laut RM0490 nach Reset 1.
    if (txWait.length < txPlaetze()) v |= ISR_TXE;
    if (tcFlag) v |= ISR_TC;
    if (fifo()) {
      if (txWait.length === 0) v |= ISR_TXFE;
      if (FIFO_PLAETZE - txWait.length >= (TXFT_FREI[cr3 >>> 29] ?? FIFO_PLAETZE)) v |= ISR_TXFT;
    }
    if (rxQueue.length > 0) v |= ISR_RXNE;
    if (ore) v |= ISR_ORE;
    return v >>> 0;
  }

  function wantsIrq(): boolean {
    const s = isr();
    if ((cr1 & CR1_TXEIE) && (s & ISR_TXE)) return true;
    if ((cr1 & CR1_TCIE) && (s & ISR_TC)) return true;
    if ((cr1 & CR1_RXNEIE) && (s & (ISR_RXNE | ISR_ORE))) return true;
    if ((cr3 & CR3_EIE) && (s & ISR_ORE)) return true;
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

  const due = (): number => Math.min(shiftEnd, feedEnd);

  /** Rahmen beginnt zum Takt `at`: Das Byte steht im Schieberegister. */
  function startFrame(byte: number, at: number): void {
    const dauer = frameCycles();
    shifting = true;
    shiftEnd = at + dauer;
    tcFlag = false;
    if (dauer === Infinity) return;   // kein Bittakt: am Pin erscheint nichts
    seq++;
    log.push({ seq, cycle: at, byte });
    if (log.length > maxBytes) { log.shift(); dropped++; }
    opts.onTx?.(byte, at);
    opts.wake?.();
  }

  function feedNext(at: number): void {
    const dauer = feedQueue.length > 0 && rxReady() && clockOn() ? frameCycles() : Infinity;
    if (dauer === Infinity) { feedQueue = []; feedEnd = Infinity; return; }   // Empfänger aus: Die Zeichen gehen verloren
    feedEnd = at + dauer;
    opts.wake?.();
  }

  function receive(byte: number): void {
    if (!clockOn() || !rxReady()) return;
    if (rxQueue.length < (fifo() ? FIFO_PLAETZE + 1 : 1)) rxQueue.push(byte & 0xff);
    else if (cr3 & CR3_OVRDIS) rxQueue[rxQueue.length - 1] = byte & 0xff;
    else ore = true;                  // Überlauf: Das neue Byte ist verloren (RM0490 26.5.6)
    bus.activity++;
    update();
  }

  /** Alle Ereignisse bis jetzt, in zeitlicher Reihenfolge */
  function advance(): void {
    const n = now();
    while (due() <= n && due() !== Infinity) {
      if (shiftEnd <= feedEnd) {
        const at = shiftEnd;
        shifting = false; shiftEnd = Infinity;
        if (txWait.length > 0) startFrame(txWait.shift()!, at); else tcFlag = true;
        bus.activity++;
        update();
      } else {
        const at = feedEnd;
        receive(feedQueue.shift()!);
        feedNext(at);
      }
    }
  }

  /** UE = 0: laufende Übertragungen abbrechen, Flags zurücksetzen (RM0490 26.8.1, Bit UE) */
  function abort(): void {
    shifting = false; shiftEnd = Infinity; txWait = [];
    feedQueue = []; feedEnd = Infinity;
    tcFlag = true; ore = false;
    rxQueue.length = 0;
  }

  function resetState(): void {
    cr1 = cr2 = cr3 = brr = gtpr = rtor = presc = 0;
    abort();
  }

  const dev: Device = {
    // Nur RDR hat beim Lesen eine Wirkung. Alles, was ISR ändert, ist ein Ereignis (Rahmenende, `feed`, RX-Pin).
    quietRead: (offset) => (offset & ~3) !== R.RDR,
    read(offset, size) {
      if (!clockOn()) return 0;
      advance();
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
      advance();
      const reg = offset & ~3;
      switch (reg) {
        case R.CR1:
          cr1 = wr(cr1, offset, size, value) & 0x7fff_ffff;
          if (!(cr1 & CR1_UE)) abort();
          else if (!(cr1 & CR1_TE) && !shifting) tcFlag = true;   // RM0490 26.8.10, TC: „If TE bit is reset …“
          break;
        case R.CR2: cr2 = wr(cr2, offset, size, value); break;
        case R.CR3: cr3 = wr(cr3, offset, size, value); break;
        case R.BRR: brr = wr(brr, offset, size, value) & 0xffff; break;
        case R.GTPR: gtpr = wr(gtpr, offset, size, value) & 0xffff; break;
        case R.RTOR: rtor = wr(rtor, offset, size, value); break;
        case R.RQR:
          // RXFRQ (Bit 3) leert den Empfang; TXFRQ (Bit 4) leert die Sende-FIFO (ohne FIFO nur im Smartcard-Betrieb erlaubt).
          if (wr(0, offset, size, value) & (1 << 3)) rxQueue.length = 0;
          if (fifo() && (wr(0, offset, size, value) & (1 << 4))) txWait = [];
          break;
        case R.ICR:
          if (wr(0, offset, size, value) & ISR_TC) tcFlag = false;
          if (wr(0, offset, size, value) & ISR_ORE) ore = false;
          break;
        case R.TDR:
          if (txReady()) {
            const byte = wr(0, offset, size, value) & 0xff;
            tcFlag = false;
            if (!shifting) startFrame(byte, now());
            else if (txWait.length < txPlaetze()) txWait.push(byte);
            else if (!fifo()) txWait[0] = byte;   // TDR war noch voll: Das wartende Byte ist überschrieben. Volle FIFO: verworfen.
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
    get bitCycles() { return bitCycles(); },
    get swap() { return (cr2 & 0x8000) !== 0; },
    get lastSeq() { return seq; },
    get dropped() { return dropped; },
    get irqLine() { return irqLine(); },
    bytesSince(s: number) {
      if (log.length === 0 || log[log.length - 1].seq <= s) return [];
      const first = log.findIndex((e) => e.seq > s);
      return log.slice(first);
    },
    get due() { return due(); },
    tick: advance,
    ticksToNextEvent: () => { const d = due(); return d === Infinity ? Infinity : Math.max(0, d - now()); },
    receive,
    feed(bytes) {
      const leer = feedQueue.length === 0;
      for (const b of bytes) feedQueue.push(b & 0xff);
      if (leer) feedNext(now());
    },
    baudRate(clockHz: number) {
      return bitCycles() > 0 ? Math.round(clockHz / bitCycles()) : 0;
    },
    reset() { resetState(); },
  };
}
