/**
 * USART an den Pins (seit 0.13.0): Pinsignal für TX und Abtasten von RX, zusätzlich zum USART-Registermodell.
 *
 * Quelle: RM0490 Rev 6, Kapitel 26 „USART“ (Zeichenrahmen 26.5.3, Empfänger 26.5.6, Baudrate 26.5.8);
 * Pins laut DS13867 Alternativfunktionen (USART1_TX PB6 AF0, USART1_RX PB7 AF0 usw. – aus stm32c031-pins.ts).
 *
 * Rahmen: 1 Startbit (LOW), 8 Datenbits (LSB zuerst), 1 Stoppbit (HIGH); Ruhepegel HIGH.
 * Bitzeit in CPU-Takten = `usart.bitCycles` (BRR, OVER8, PRESC; Takt der USART = CPU-Takt wie im übrigen Modell).
 *
 * TX: Jedes Byte, das das Registermodell sendet (`txByte` zu Beginn seines Startbits), erscheint als Pinsignal am TX-Pin,
 * sofern dieser im AF-Modus mit der USART-TX-Funktion steht. Jede Flanke meldet das Modell zyklengenau
 * an die GPIO (`peripheralOutputChanged`), die nächste Flanke ist ein Ereignis (`ticksToNextEvent`, Regel 0.8.1).
 *
 * RX: Eine fallende Flanke am RX-Pin (AF-Modus, UE und RE gesetzt) im Ruhezustand startet den Empfang. Abgetastet
 * wird in der Mitte jedes Bits (Startbit bei 0,5, Datenbits bei 1,5 … 8,5, Stoppbit bei 9,5 Bitzeiten). Ist das
 * Startbit in der Mitte HIGH, gilt es als Störung (verworfen). Das Byte geht nach dem Stoppbit an `receive()`.
 * Eine falsche Baudrate ergibt so wie in der Hardware falsche Zeichen. Die Abtastzeitpunkte sind Ereignisse.
 *
 * SWAP (CR2 Bit 15, seit 0.35.1): Senden geht dann am RX-Pin hinaus, empfangen wird am TX-Pin. Der Arduino-Kern setzt das Bit von selbst,
 * wenn die Pins in `Uart Serial1(…)` vertauscht sind.
 *
 * NICHT modelliert: 7/9 Datenbits und Parität (das Signal zeigt 8N1, die Dauer des Rahmens stimmt), Rauschfilter (3 Abtastungen je Bit),
 * Fehlerflags FE/NE/PE (ein Byte mit falschem Stoppbit wird trotzdem übergeben), Invertierung (TXINV/RXINV),
 * Halbduplex, Flusssteuerung, USART2-Pins (die Konsole läuft über das Registermodell, ohne Pinsignal).
 */
import type { Stm32C031GpioModel, GpioPortName } from './stm32c031-gpio.ts';
import type { Stm32C031UsartModel } from './stm32c031-usart.ts';
import { LQFP48_PINS } from './stm32c031-pins.ts';

export interface UsartPinsOptions {
  now: () => number;
  /** wird aufgerufen, sobald das Modell etwas zu tun hat (Simulator schaltet dann den Ticker ein) */
  wake?: () => void;
}

export interface UsartPinsModel {
  /** Vom Registermodell gesendetes Byte (onTx) – erscheint als Pinsignal */
  txByte(byte: number, cycle: number): void;
  /** Pegeländerung eines GPIO-Pins (onPinChange der GPIO) */
  pinChanged(port: GpioPortName, pin: number, level: boolean): void;
  /** Nach jedem CPU-Schritt; liefert false, wenn nichts mehr zu tun ist (Leerlauf) */
  tick(): boolean;
  /** Takte bis zur nächsten TX-Flanke oder RX-Abtastung */
  ticksToNextEvent(): number;
  /** Pegel am TX-Ausgang (Ruhe = HIGH) */
  txLevel(): boolean;
  reset(): void;
}

/** Pins mit Alternativfunktion `name` (z. B. "USART1_TX") als { port, bit, af } */
function routes(name: string): Array<{ port: GpioPortName; bit: number; af: number }> {
  const out: Array<{ port: GpioPortName; bit: number; af: number }> = [];
  for (const p of LQFP48_PINS) p.af.forEach((n, af) => { if (n === name) out.push({ port: p.port as GpioPortName, bit: p.bit, af }); });
  return out;
}

export function attachUsartPins(gpio: Stm32C031GpioModel, usart: Stm32C031UsartModel, opts: UsartPinsOptions): UsartPinsModel {
  const now = opts.now;
  const txRoutes = routes(usart.name + '_TX');
  const rxRoutes = routes(usart.name + '_RX');
  const isAf = (port: GpioPortName, bit: number, af: number): boolean => gpio.pinAf(port, bit) === af;
  const enabled = (re: boolean): boolean => (usart.cr1 & 1) !== 0 && (usart.cr1 & (re ? 4 : 8)) !== 0 && usart.bitCycles > 0;

  // ---------------- TX: Rahmen als Liste von (Zyklus, Pegel)
  let txEdges: Array<[number, boolean]> = [];   // ab Zyklus gilt Pegel
  let txEnd = 0;
  let txLast = true;
  const txLevelAt = (c: number): boolean => {
    let v = true;
    for (const [at, lv] of txEdges) { if (at <= c) v = lv; else break; }
    return v;
  };

  // ---------------- RX
  let rxStart = -1;        // Zyklus der Startflanke, -1 = Ruhe
  let rxBit = 0;           // nächstes abzutastendes Bit (0 = Start, 1..8 Daten, 9 = Stopp)
  let rxByte = 0;
  let rxBitCycles = 0;
  let rxPin: { port: GpioPortName; bit: number } | null = null;
  const rxNext = (): number => (rxStart < 0 ? Infinity : rxStart + Math.round((rxBit + 0.5) * rxBitCycles));

  const txNext = (): number => {
    const n = now();
    for (const [at] of txEdges) if (at > n) return at;
    return Infinity;
  };

  // gpio.afOutput verketten (Timer-Ausgänge bleiben erhalten); Nachschlagen über Zahlenschlüssel (wird bei jedem
  // IDR-Lesen für alle AF-Pins gefragt – muss billig sein)
  const prev = gpio.afOutput;
  const key = (port: string, pin: number, af: number): number => ((port.charCodeAt(0) - 65) * 16 + pin) * 16 + af;
  const txKeys = new Set(txRoutes.map((r) => key(r.port, r.bit, r.af))), rxKeys = new Set(rxRoutes.map((r) => key(r.port, r.bit, r.af)));
  gpio.afOutput = (port, pin, af) => {
    if ((usart.swap ? rxKeys : txKeys).has(key(port, pin, af))) return txLevelAt(now());
    return prev ? prev(port, pin, af) : null;
  };

  const model: UsartPinsModel = {
    txByte(byte, cycle) {
      const bitC = usart.bitCycles;
      if (bitC <= 0) return;
      const start = Math.max(cycle, txEnd);
      // vorhandene vergangene Flanken entfernen (bis auf die letzte gültige)
      const n = now();
      const keep: Array<[number, boolean]> = [];
      let lastPast: [number, boolean] | null = null;
      for (const e of txEdges) { if (e[0] <= n) lastPast = e; else keep.push(e); }
      txEdges = lastPast ? [lastPast, ...keep] : keep;
      const bits = [false];
      for (let i = 0; i < 8; i++) bits.push(((byte >> i) & 1) !== 0);
      bits.push(true);
      bits.forEach((b, i) => txEdges.push([start + Math.round(i * bitC), b]));
      txEnd = start + Math.round(10 * bitC);
      opts.wake?.();
      model.tick();
    },
    pinChanged(port, pin, level) {
      if (level || rxStart >= 0) return;
      const r = (usart.swap ? txRoutes : rxRoutes).find((x) => x.port === port && x.bit === pin);
      if (!r || !enabled(true)) return;
      if (!isAf(port, pin, r.af)) return;
      rxPin = { port, bit: pin };
      rxStart = now();
      rxBit = 0;
      rxByte = 0;
      rxBitCycles = usart.bitCycles;
      opts.wake?.();
    },
    tick() {
      if (txEdges.length === 0 && rxStart < 0) return false;   // Leerlauf: nichts zu tun
      const n = now();
      // TX-Flanken melden
      const lv = txLevelAt(n);
      if (lv !== txLast) {
        txLast = lv;
        let at = 0;
        for (const [c] of txEdges) if (c <= n) at = c;
        gpio.peripheralOutputChanged(at);
      }
      if (n >= txEnd && lv) txEdges = [];               // Rahmen fertig, Leitung in Ruhe
      // RX abtasten
      while (rxStart >= 0 && n >= rxNext() && rxPin) {
        const v = gpio.pinLevel(rxPin.port, rxPin.bit);
        if (rxBit === 0) {
          if (v) { rxStart = -1; break; }            // Störung: kein gültiges Startbit
        } else if (rxBit <= 8) {
          if (v) rxByte |= 1 << (rxBit - 1);
        } else {
          rxStart = -1;
          usart.receive(rxByte);
          // Leitung schon wieder LOW (nächstes Startbit ohne Ruhe)? → sofort neu beginnen
          if (!v) { /* Stoppbit LOW = Rahmenfehler; nicht modelliert */ }
          break;
        }
        rxBit++;
      }
      return txEdges.length > 0 || rxStart >= 0;
    },
    ticksToNextEvent() {
      const t = Math.min(txNext(), rxNext());
      return Number.isFinite(t) ? Math.max(0, t - now()) : Infinity;
    },
    txLevel: () => txLevelAt(now()),
    reset() { txEdges = []; txEnd = 0; txLast = true; rxStart = -1; },
  };
  return model;
}
