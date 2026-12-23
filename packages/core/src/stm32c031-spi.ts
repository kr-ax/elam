/**
 * SPI1 des STM32C031C6 als Master (seit 0.13.0).
 *
 * Quelle: RM0490 Rev 6, Kapitel „Serial peripheral interface (SPI)“ (Register CR1, CR2, SR, DR; FIFO, Datenpacken,
 * Taktphase/-polarität), Basisadresse SPI1 0x4001 3000, Takt RCC_APBENR2 Bit 12 (SPI1EN), IRQ 25.
 * Pins aus der AF-Tabelle (DS13867): SPI1_SCK, SPI1_MOSI, SPI1_MISO (z. B. PA5/PA7/PA6 mit AF0).
 *
 * Modelliert:
 * - CR1: CPHA, CPOL, MSTR, BR (Takt = f / 2^(BR+1)), SPE, LSBFIRST, SSI, SSM (gespeichert); CR2: DS (4 … 16 Bit),
 *   FRXTH, RXNEIE, TXEIE (übrige Bits gespeichert).
 * - Senden: Schreiben von DR legt einen Rahmen (8-Bit-Zugriff oder DS > 8) bzw. bei DS ≤ 8 und 16-Bit-Zugriff zwei
 *   Rahmen (Datenpacken) in die TX-FIFO (4 Bytes). Ist SPE = 1 und MSTR = 1, beginnt der nächste Rahmen sofort.
 *   Jeder Rahmen dauert (DS+1) · 2^(BR+1) Takte. SCK und MOSI erscheinen als Pinsignal (Flanken zyklengenau, jede
 *   Flanke ist ein Ereignis, Regel 0.8.1). MISO wird an der Abtastflanke vom Pin gelesen.
 *   Seit 0.24.0: Dauert ein CPU-Schritt länger als ein halbes Bit (Interrupt-Eintritt, LDM/POP, schneller Takt), werden
 *   alle Flanken dazwischen einzeln gemeldet, und `settle` lässt die Szene reagieren, bevor MISO abgetastet wird.
 *   Vorher fielen solche Flanken weg: Der Baustein an MISO verlor einen Takt, das Byte war falsch.
 * - Empfangen: nach jedem Rahmen in die RX-FIFO (4 Bytes); RXNE bei FRXTH = 1 ab 1 Byte (bzw. 1 Rahmen > 8 Bit),
 *   bei FRXTH = 0 ab 2 Bytes. Lesen von DR (8 Bit: ein Rahmen, 16 Bit: zwei Rahmen bei DS ≤ 8) holt aus der FIFO.
 *   Volle RX-FIFO: neuer Rahmen geht verloren, OVR = 1.
 * - SR: RXNE, TXE (TX-FIFO höchstens halb voll), BSY (Rahmen läuft oder TX-FIFO nicht leer), OVR, FRLVL, FTLVL.
 *   OVR löscht man wie in der Hardware durch Lesen von DR und danach SR (seit 0.27.0); sonst hat das Lesen von SR keine
 *   Nebenwirkung (quietRead). OVR löst mit ERRIE (CR2 Bit 5) den Interrupt aus.
 * - Wird SPE eingeschaltet, während Daten in der TX-FIFO warten, beginnt der erste Rahmen sofort (seit 0.27.0).
 * - Takt: wie die übrigen Modelle; bei ausgeschaltetem RCC-Takt Lesen 0, Schreiben ignoriert.
 *
 * Taktphase: Bit k belegt [s + k·P, s + (k+1)·P), P = 2^(BR+1). CPHA = 0: Datenbit gilt ab Bitbeginn, erste
 * (abtastende) Flanke in der Bitmitte, zweite am Bitende. CPHA = 1: erste Flanke am Bitbeginn (Daten wechseln),
 * abgetastet wird in der Bitmitte (zweite Flanke). Ruhepegel SCK = CPOL.
 *
 * NICHT modelliert: Slave-Betrieb, Hardware-NSS (SSOE/NSSP/MODF), CRC, TI-Modus, BIDIMODE/RXONLY, I2S, DMA,
 * Fehlerflags außer OVR, Pause zwischen Rahmen (Rahmen folgen lückenlos).
 */
import { Bus, type AccessSize, type Device } from './bus.ts';
import type { Stm32C031GpioModel, GpioPortName } from './stm32c031-gpio.ts';
import { LQFP48_PINS } from './stm32c031-pins.ts';

export const STM32C031_SPI1 = { name: 'SPI1', base: 0x4001_3000, irq: 25, rccOffset: 0x40, rccBit: 12 } as const;

const REG = { CR1: 0x00, CR2: 0x04, SR: 0x08, DR: 0x0c, CRCPR: 0x10, RXCRCR: 0x14, TXCRCR: 0x18, I2SCFGR: 0x1c, I2SPR: 0x20 } as const;

export interface SpiOptions {
  now: () => number;
  raise: (irq: number) => void;
  rcc: (offset: number) => number;
  /** wird bei jedem Registerzugriff aufgerufen (Simulator schaltet den Ticker ein) */
  wake?: () => void;
  /** Seit 0.24.0: vor jeder Abtastung von MISO; meldet die Flanken bis dahin an die Bausteine am Bus */
  settle?: () => void;
}

export interface SpiFrame { cycle: number; bits: number; mosi: number; miso: number }

export interface Stm32C031SpiModel {
  /** nach jedem CPU-Schritt; false = Leerlauf */
  tick(): boolean;
  ticksToNextEvent(): number;
  /** Interrupt-Leitung: true, solange eine freigegebene Bedingung wahr ist (seit 0.27.0) */
  readonly irqLine: boolean;
  /** Rahmen seit dem Reset (neueste zuletzt, höchstens 64) – für den Busmonitor */
  frames(): SpiFrame[];
  readonly framesTotal: number;
  /** Takte je Bit (2^(BR+1)) */
  bitCycles(): number;
  cpol(): boolean;
  cpha(): boolean;
  lsbFirst(): boolean;
  reset(): void;
}

function routes(prefix: string): Array<{ port: GpioPortName; bit: number; af: number }> {
  const out: Array<{ port: GpioPortName; bit: number; af: number }> = [];
  for (const p of LQFP48_PINS) p.af.forEach((n, af) => { if (n && n.split('/')[0] === prefix) out.push({ port: p.port as GpioPortName, bit: p.bit, af }); });
  return out;
}

export function attachStm32c031Spi(bus: Bus, gpio: Stm32C031GpioModel, opt: SpiOptions): Stm32C031SpiModel {
  const cfg = STM32C031_SPI1;
  const now = opt.now;
  let cr1 = 0, cr2 = 0x0700, crcpr = 7, i2scfgr = 0, i2spr = 2;
  let tx: number[] = [];                 // Rahmen in der TX-FIFO
  let rx: number[] = [];                 // Rahmen in der RX-FIFO
  let ovr = false, ovrArm = false;       // ovrArm: DR wurde nach dem Überlauf gelesen, das nächste Lesen von SR löscht OVR
  // laufender Rahmen
  let cur: { s: number; bits: number; data: number; P: number; miso: number; sampled: number } | null = null;
  let log: SpiFrame[] = [];
  let total = 0;
  let sckLast = false, mosiLast = false;
  let pos = 0;                      // bis zu diesem Zyklus sind Flanken und Abtastungen abgearbeitet
  let at: number | null = null;     // Zyklus der Flanke, die gerade gemeldet wird (null = jetzt)
  const sckR = routes('SPI1_SCK'), mosiR = routes('SPI1_MOSI'), misoR = routes('SPI1_MISO');

  const clockOn = (): boolean => ((opt.rcc(cfg.rccOffset) >>> cfg.rccBit) & 1) !== 0;
  const ds = (): number => Math.max(4, ((cr2 >>> 8) & 0xf) + 1);
  const P = (): number => 2 ** (((cr1 >>> 3) & 7) + 1);
  const cpol = (): boolean => (cr1 & 2) !== 0;
  const cpha = (): boolean => (cr1 & 1) !== 0;
  const lsb = (): boolean => (cr1 & 0x80) !== 0;
  const enabled = (): boolean => (cr1 & 0x40) !== 0 && (cr1 & 4) !== 0;
  const bytesOf = (frames: number): number => frames * (ds() > 8 ? 2 : 1);
  const rxne = (): boolean => ((cr2 & (1 << 12)) !== 0 || ds() > 8 ? rx.length >= 1 : rx.length >= 2);
  const txe = (): boolean => bytesOf(tx.length) <= 2;
  const bsy = (): boolean => cur !== null || tx.length > 0;

  /** Bitindex (0 = erstes gesendetes Bit) → Datenbit des Rahmens */
  const bitOf = (data: number, bits: number, k: number): boolean => (((data >>> (lsb() ? k : bits - 1 - k)) & 1) !== 0);

  /** Pegel von SCK und MOSI zum Zyklus c */
  const levels = (c: number): { sck: boolean; mosi: boolean } => {
    const idle = cpol();
    if (!cur || c < cur.s) return { sck: idle, mosi: mosiLast };
    const { s, bits, data, P: p } = cur;
    const k = Math.floor((c - s) / p);
    if (k >= bits) return { sck: idle, mosi: bitOf(data, bits, bits - 1) };
    const inBit = c - s - k * p;
    const half = p / 2;
    let sck: boolean, mosi: boolean;
    if (!cpha()) { sck = inBit >= half ? !idle : idle; mosi = bitOf(data, bits, k); }
    else { sck = inBit < half ? !idle : idle; mosi = bitOf(data, bits, k); }
    return { sck, mosi };
  };
  /** nächster Zyklus > c, an dem sich SCK/MOSI ändern oder der Rahmen endet */
  const nextChange = (c: number): number => {
    if (!cur) return Infinity;
    const { s, bits, P: p } = cur;
    const end = s + bits * p;
    if (c >= end) return end;
    const half = p / 2;
    const k = Math.floor((c - s) / half) + 1;
    return Math.min(end, s + k * half);
  };

  const prevAf = gpio.afOutput;
  const key = (port: string, pin: number, af: number): number => ((port.charCodeAt(0) - 65) * 16 + pin) * 16 + af;
  const sckK = new Set(sckR.map((r) => key(r.port, r.bit, r.af))), mosiK = new Set(mosiR.map((r) => key(r.port, r.bit, r.af)));
  gpio.afOutput = (port, pin, af) => {
    const k = key(port, pin, af);
    if (sckK.has(k)) return clockOn() && (cr1 & 0x40) ? levels(at ?? now()).sck : null;
    if (mosiK.has(k)) return clockOn() && (cr1 & 0x40) ? levels(at ?? now()).mosi : null;
    return prevAf ? prevAf(port, pin, af) : null;
  };
  const misoLevel = (): boolean => {
    for (const r of misoR) {
      const st = gpio.ports().find((p) => p.port === r.port)?.pins[r.bit];
      if (st && st.mode === 'af' && st.af === r.af) return gpio.pinLevel(r.port, r.bit);
    }
    return false;
  };

  let idlePending = false;   // nach einem Registerzugriff einmal voll rechnen (Ruhepegel SCK/MOSI melden)
  let lastIrq = false;
  const irqLine = (): boolean => ((cr2 & 0x40) !== 0 && rxne()) || ((cr2 & 0x80) !== 0 && txe()) || ((cr2 & 0x20) !== 0 && ovr);
  const updateIrq = (): void => {
    const want = irqLine();
    if (want && !lastIrq) opt.raise(cfg.irq);
    lastIrq = want;
  };

  /** Pegel zum Zyklus c melden, wenn sie sich geändert haben */
  const emit = (c: number): void => {
    const lv = levels(c);
    if (lv.sck === sckLast && lv.mosi === mosiLast) return;
    sckLast = lv.sck; mosiLast = lv.mosi;
    gpio.peripheralOutputChanged(c);
  };

  const startNext = (c: number): void => {
    if (cur || !enabled() || tx.length === 0) return;
    const data = tx.shift()!;
    cur = { s: c, bits: ds(), data, P: P(), miso: 0, sampled: 0 };
    pos = c;
  };

  /** Rechnet bis zum Zyklus n, Flanke für Flanke: Abtastung, Rahmenende, nächster Rahmen, Pegel melden. */
  const advance = (n: number): void => {
    let guard = 0;
    try {
      while (cur && guard++ < 100_000) {
        const { s, bits, P: p } = cur, end = s + bits * p;
        const t = nextChange(pos);
        if (t > n) break;
        // Abtastung in der Bitmitte (CPHA 0: erste Flanke, CPHA 1: zweite Flanke), mit dem Pegel vor dieser Flanke
        if (cur.sampled < bits && t === s + cur.sampled * p + p / 2) {
          at = pos;
          opt.settle?.();
          const k = cur.sampled++;
          if (misoLevel()) cur.miso |= lsb() ? 1 << k : 1 << (bits - 1 - k);
        }
        pos = t; at = t;
        if (t >= end) {
          // Rahmen fertig
          log.push({ cycle: s, bits, mosi: cur.data, miso: cur.miso }); if (log.length > 64) log = log.slice(-64);
          total++;
          if (bytesOf(rx.length + 1) <= 4) rx.push(cur.miso & ((1 << bits) - 1)); else ovr = true;
          cur = null;
          startNext(end);
        }
        emit(t);
      }
    } finally { at = null; }
  };

  const sync = (): void => {
    if (!clockOn()) return;
    advance(now());
  };

  const dev: Device = {
    quietRead(offset: number) { return ((offset & ~3) === REG.SR && !ovrArm) || (offset & ~3) === REG.CR1 || (offset & ~3) === REG.CR2; },
    read(offset: number, size: AccessSize) {
      if (!clockOn()) return 0;
      sync();
      const reg = offset & ~3;
      let w = 0;
      switch (reg) {
        case REG.CR1: w = cr1; break;
        case REG.CR2: w = cr2; break;
        case REG.SR: {
          const frlvl = Math.min(3, bytesOf(rx.length)), ftlvl = Math.min(3, bytesOf(tx.length));
          w = (rxne() ? 1 : 0) | (txe() ? 2 : 0) | (ovr ? 0x40 : 0) | (bsy() ? 0x80 : 0) | (frlvl << 9) | (ftlvl << 11);
          if (ovrArm) { ovr = ovrArm = false; updateIrq(); }
          break;
        }
        case REG.DR: {
          let v = 0;
          if (ovr) ovrArm = true;
          if (size === 2 && ds() <= 8) { const a = rx.shift() ?? 0, b = rx.shift() ?? 0; v = a | (b << 8); }
          else v = rx.shift() ?? 0;
          updateIrq();
          return v & (size === 1 ? 0xff : 0xffff);
        }
        case REG.CRCPR: w = crcpr; break;
        case REG.I2SCFGR: w = i2scfgr; break;
        case REG.I2SPR: w = i2spr; break;
        default: w = 0;
      }
      return (w >>> ((offset & 3) * 8)) & (size === 4 ? 0xffff_ffff : (1 << (size * 8)) - 1);
    },
    write(offset: number, size: AccessSize, value: number) {
      if (!clockOn()) return;
      sync();
      const reg = offset & ~3;
      const sh = (offset & 3) * 8;
      const m = ((size === 4 ? 0xffff_ffff : (1 << (size * 8)) - 1) << sh) >>> 0;
      const merge = (old: number): number => ((old & ~m) | ((value << sh) & m)) >>> 0;
      switch (reg) {
        case REG.CR1: cr1 = merge(cr1) & 0xffff; startNext(now()); break;   // SPE aus: laufender Rahmen läuft noch zu Ende (vereinfacht)
        case REG.CR2: cr2 = merge(cr2) & 0x7fff; if (((cr2 >>> 8) & 0xf) < 3) cr2 = (cr2 & ~0x0f00) | 0x0700; break;
        case REG.DR: {
          const v = value & (size === 1 ? 0xff : 0xffff);
          const frames = size === 2 && ds() <= 8 ? [v & 0xff, (v >>> 8) & 0xff] : [v & ((1 << ds()) - 1)];
          if (txe()) tx.push(...frames);        // mehr als halb voll gilt als voll: 8-Bit-Rahmen passen höchstens drei hinein (RM0490, 27.5.9; seit 0.27.0)
          startNext(now());
          break;
        }
        case REG.CRCPR: crcpr = merge(crcpr) & 0xffff; break;
        case REG.I2SCFGR: i2scfgr = merge(i2scfgr); break;
        case REG.I2SPR: i2spr = merge(i2spr); break;
        default: break;
      }
      updateIrq();
      idlePending = true;
      opt.wake?.();
      model.tick();
    },
  };
  bus.mapDevice(cfg.name, cfg.base, 0x400, dev);

  const model: Stm32C031SpiModel = {
    tick() {
      if (!cur && !idlePending) return false;         // Leerlauf: nur nach Registerzugriffen rechnen
      idlePending = false;
      if (!clockOn()) return false;
      const n = now();
      advance(n);
      emit(n);
      updateIrq();
      return cur !== null;
    },
    ticksToNextEvent() {
      if (!clockOn() || !cur) return Infinity;
      const n = now();
      return Math.max(0, nextChange(n) - n);
    },
    frames: () => log.slice(),
    get framesTotal() { return total; },
    get irqLine() { return clockOn() && irqLine(); },
    bitCycles: () => P(),
    cpol, cpha, lsbFirst: lsb,
    reset() { cr1 = 0; cr2 = 0x0700; tx = []; rx = []; ovr = ovrArm = false; cur = null; log = []; total = 0; lastIrq = false; },
  };
  return model;
}
