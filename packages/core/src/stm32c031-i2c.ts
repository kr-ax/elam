/**
 * I2C1 des STM32C031C6 als Master (seit 0.13.0).
 *
 * Quelle: RM0490 Rev 6, Kapitel „Inter-integrated circuit (I2C) interface“: Register CR1 0x00, CR2 0x04, OAR1 0x08,
 * OAR2 0x0C, TIMINGR 0x10, TIMEOUTR 0x14, ISR 0x18, ICR 0x1C, PECR 0x20, RXDR 0x24, TXDR 0x28; „I2C master mode“
 * (NBYTES, RELOAD, AUTOEND, TXIS/RXNE/TC/TCR, NACKF mit automatischem STOP). Basis 0x4000 5400,
 * Takt RCC_APBENR1 (0x3C) Bit 21, IRQ 23. Pins aus der AF-Tabelle: I2C1_SCL/I2C1_SDA (z. B. PB8/PB9 mit AF6).
 *
 * Modelliert (Master, 7-Bit-Adressen):
 * - CR2-Schreiben mit START: START-Bedingung (bzw. wiederholtes START nach TC), Adressbyte SADD[7:1] + RD_WRN,
 *   ACK/NACK vom Baustein. Senden: TXIS, sobald ein Byte gebraucht wird (SCL bleibt LOW, bis TXDR beschrieben ist),
 *   TXE. Empfangen (seit 0.27.0 wie im RM): RXNE nach dem 8. SCL-Puls, das nächste Byte läuft schon, während RXDR
 *   gelesen wird; ist RXDR nach dessen 8. Puls noch voll, bleibt SCL LOW bis zum Lesen. Der Master bestätigt jedes
 *   Byte außer dem letzten von NBYTES (NACK, wenn danach STOP oder wiederholtes START folgt).
 * - START und STOP bleiben gesetzt, bis sie ausgeführt sind (0 schreiben wirkt nicht): START während eines Telegramms
 *   wartet auf dessen Ende (AUTOEND = 0 → wiederholtes START, sonst nach STOP und tBUF), STOP wirkt nach dem laufenden
 *   Byte (seit 0.27.0, vorher ging beides verloren und das Programm blieb beim Warten auf TXIS bzw. STOPF stehen).
 * - Nach NBYTES: RELOAD = 1 → TCR (neues NBYTES schreiben setzt fort), AUTOEND = 1 → STOP, sonst TC (die Firmware
 *   setzt STOP oder START). NACK vom Baustein → NACKF und automatisch STOP. STOP → STOPF, BUSY aus.
 * - ICR löscht ADDR/NACKF/STOPF (Bits 3–5) und die Fehlerbits 8–13, nicht TC/TCR. PE = 0 setzt den Zustand zurück
 *   (Flags, BUSY, START, STOP).
 * - Interrupt-Freigaben CR1: TXIE, RXIE, NACKIE, STOPIE, TCIE, ERRIE → IRQ 23 (Pegel wie in der Hardware).
 * - Takt aus TIMINGR: SCL LOW = (SCLL+1)·(PRESC+1), HIGH = (SCLH+1)·(PRESC+1) I2C-Takte (= CPU-Takte). SCLL bestimmt
 *   auch tBUF und tSU:STA, SCLH auch tHD:STA und tSU:STO (RM0490, Hinweis zu Tabelle „I2C-SMBus specification clock timings“).
 * - Pins: SCL/SDA als Open-Drain-Signal (AF-Ausgang LOW oder losgelassen; den HIGH-Pegel liefert der Pull-up).
 *   Das ACK des Bausteins erscheint im SDA-Signal. Jede Flanke ist ein Ereignis (Regel 0.8.1).
 * - Bausteine am Bus: `attachDevice({ address, write, read, pins })` (z. B. PCF8574 in einer Szene). Mit `pins` antwortet
 *   der Baustein nur, wenn seine Leitungen auch als I2C1_SCL und I2C1_SDA eingestellt sind (seit 0.27.0; vorher
 *   antwortete er auch bei falschen oder nicht eingestellten Pins). Protokoll (`transfers()`) für den Busmonitor.
 *
 * NICHT modelliert: Slave-Betrieb (OAR1/OAR2 nur gespeichert), 10-Bit-Adressen, Clock-Stretching durch den Baustein,
 * Arbitrierung/mehrere Master (ARLO), Busfehler (BERR), Timeouts, SMBus/PEC, Analog-/Digitalfilter, SCLDEL/SDADEL
 * (Datenwechsel am Beginn der LOW-Phase), DMA, Wakeup, Fast-Mode-Plus, Synchronisationszeiten tSYNC1/2 und Anstiegszeit
 * (RM0490: tSCL = tSYNC1 + tSYNC2 + …; der echte Takt ist darum etwas langsamer – STM32duino plant das für 100 kHz ein,
 * im Modell ergeben sich ≈ 110 kHz).
 */
import { Bus, type AccessSize, type Device } from './bus.ts';
import type { Stm32C031GpioModel, GpioPortName } from './stm32c031-gpio.ts';
import { LQFP48_PINS } from './stm32c031-pins.ts';

export const STM32C031_I2C1 = { name: 'I2C1', base: 0x4000_5400, irq: 23, rccOffset: 0x3c, rccBit: 21 } as const;

const R = { CR1: 0x00, CR2: 0x04, OAR1: 0x08, OAR2: 0x0c, TIMINGR: 0x10, TIMEOUTR: 0x14, ISR: 0x18, ICR: 0x1c, PECR: 0x20, RXDR: 0x24, TXDR: 0x28 } as const;
const ISR = { TXE: 1 << 0, TXIS: 1 << 1, RXNE: 1 << 2, ADDR: 1 << 3, NACKF: 1 << 4, STOPF: 1 << 5, TC: 1 << 6, TCR: 1 << 7, BUSY: 1 << 15, DIR: 1 << 16 } as const;

export interface I2cDevice {
  /** 7-Bit-Adresse */
  address: number;
  /** Byte vom Master; Rückgabe true = ACK */
  write(byte: number): boolean;
  /** Byte an den Master */
  read(): number;
  /** START mit dieser Adresse erkannt (rd = Lesen) – optional */
  start?(rd: boolean): void;
  /** STOP – optional */
  stop?(): void;
  /**
   * Controller-Pins, an denen der Baustein hängt (z. B. scl: ['PB8'], sda: ['PB9']). Er sieht das Telegramm nur, wenn
   * je einer davon beim START im AF-Modus auf I2C1_SCL bzw. I2C1_SDA steht. Ohne Angabe antwortet er immer.
   */
  pins?: { scl: readonly string[]; sda: readonly string[] };
}

export interface I2cByte { value: number; ack: boolean }
export interface I2cTransfer {
  /** Zyklus der START-Bedingung */
  start: number;
  address: number;
  read: boolean;
  /** Adresse bestätigt? */
  addrAck: boolean;
  bytes: I2cByte[];
  /** Zyklus der STOP-Bedingung, null = noch offen (oder wiederholtes START folgt) */
  stop: number | null;
  /** Takte je SCL-Periode */
  period: number;
}

export interface I2cOptions {
  now: () => number;
  raise: (irq: number) => void;
  rcc: (offset: number) => number;
  /** wird bei jedem Registerzugriff aufgerufen (Simulator schaltet den Ticker ein) */
  wake?: () => void;
}

export interface Stm32C031I2cModel {
  attachDevice(d: I2cDevice): void;
  detachDevice(d: I2cDevice): void;
  /** nach jedem CPU-Schritt; false = Leerlauf */
  tick(): boolean;
  ticksToNextEvent(): number;
  transfers(): I2cTransfer[];
  readonly transfersTotal: number;
  /** Interrupt-Leitung: true, solange eine freigegebene Bedingung wahr ist (seit 0.27.0) */
  readonly irqLine: boolean;
  /** Wird nach jeder STOP-Bedingung mit der abgeschlossenen Übertragung aufgerufen (Busmonitor, Anhalten). */
  onStop: ((t: I2cTransfer) => void) | null;
  reset(): void;
}

function routes(name: string): Array<{ port: GpioPortName; bit: number; af: number }> {
  const out: Array<{ port: GpioPortName; bit: number; af: number }> = [];
  for (const p of LQFP48_PINS) p.af.forEach((n, af) => { if (n === name) out.push({ port: p.port as GpioPortName, bit: p.bit, af }); });
  return out;
}

type Wait = 'none' | 'txdata' | 'rxread' | 'tc' | 'tcr';
const CR2 = { START: 1 << 13, STOP: 1 << 14, NACK: 1 << 15, RELOAD: 1 << 24, AUTOEND: 1 << 25 } as const;

export function attachStm32c031I2c(bus: Bus, gpio: Stm32C031GpioModel, opt: I2cOptions): Stm32C031I2cModel {
  const cfg = STM32C031_I2C1;
  const now = opt.now;
  let cr1 = 0, cr2 = 0, oar1 = 0, oar2 = 0, timingr = 0, timeoutr = 0, isr = ISR.TXE, rxdr = 0, txdr = 0;
  const devices: I2cDevice[] = [];
  // Signal: Änderungen (Zyklus, SCL, SDA) – true = losgelassen (Pull-up), false = LOW
  let sig: Array<[number, boolean, boolean]> = [];
  let scl = true, sda = true;        // Stand am Ende der geplanten Änderungen
  let tEnd = 0;                      // Zyklus, bis zu dem geplant ist
  // Ablauf
  let busy = false;
  let wait: Wait = 'none';
  let action: { at: number; run: () => void } | null = null;
  let left = 0;                      // noch zu übertragende Bytes von NBYTES
  let rd = false;
  let shift = 0;                     // empfangenes Byte, solange RXDR noch voll ist
  let dev: I2cDevice | null = null;
  let txFull = false;                // TXDR beschrieben, noch nicht übernommen
  let cur: I2cTransfer | null = null;
  let log: I2cTransfer[] = [];
  let total = 0;
  let lastScl = true, lastSda = true;
  const sclR = routes('I2C1_SCL'), sdaR = routes('I2C1_SDA');

  const clockOn = (): boolean => ((opt.rcc(cfg.rccOffset) >>> cfg.rccBit) & 1) !== 0;
  const pe = (): boolean => (cr1 & 1) !== 0;
  const presc = (): number => ((timingr >>> 28) & 0xf) + 1;
  const tLow = (): number => Math.max(2, ((timingr & 0xff) + 1) * presc());
  const tHigh = (): number => Math.max(2, (((timingr >>> 8) & 0xff) + 1) * presc());

  const levelAt = (c: number): [boolean, boolean] => {
    let a = true, b = true;
    for (const [at, x, y] of sig) { if (at <= c) { a = x; b = y; } else break; }
    return [a, b];
  };
  const put = (at: number, x: boolean, y: boolean): void => { sig.push([at, x, y]); scl = x; sda = y; tEnd = Math.max(tEnd, at); };

  const prevAf = gpio.afOutput;
  const key = (port: string, pin: number, af: number): number => ((port.charCodeAt(0) - 65) * 16 + pin) * 16 + af;
  const sclK = new Set(sclR.map((r) => key(r.port, r.bit, r.af))), sdaK = new Set(sdaR.map((r) => key(r.port, r.bit, r.af)));
  gpio.afOutput = (port, pin, af) => {
    const k = key(port, pin, af);
    if (sclK.has(k)) return pe() ? levelAt(now())[0] : true;
    if (sdaK.has(k)) return pe() ? levelAt(now())[1] : true;
    return prevAf ? prevAf(port, pin, af) : null;
  };

  let lastIrq = false;
  const irqLine = (): boolean => {
    const en = (f: number, bit: number): boolean => (isr & f) !== 0 && (cr1 & (1 << bit)) !== 0;
    return en(ISR.TXIS, 1) || en(ISR.RXNE, 2) || en(ISR.NACKF, 4) || en(ISR.STOPF, 5) || en(ISR.TC | ISR.TCR, 6);
  };
  const updateIrq = (): void => {
    const want = irqLine();
    if (want && !lastIrq) opt.raise(cfg.irq);
    lastIrq = want;
  };

  /** 9 Bits (8 Daten MSB zuerst + Bestätigung) ab Zyklus t0 (SCL ist LOW); liefert Zyklus am Ende (SCL LOW) */
  const nineBits = (t0: number, byte: number, ack: boolean): number => bits(t0, (byte << 1) | (ack ? 0 : 1), 9);
  /** `n` Bits von `v` (höchstes zuerst) ab Zyklus t0; liefert das Ende des letzten SCL-Pulses */
  const bits = (t0: number, v: number, n: number): number => {
    const T = tLow() + tHigh();
    for (let k = 0; k < n; k++) {
      const b = ((v >> (n - 1 - k)) & 1) === 1;
      const s = t0 + k * T;
      put(s, false, b);
      put(s + tLow(), true, b);
      put(s + T, false, b);
    }
    return t0 + n * T;
  };

  const schedule = (at: number, run: () => void): void => { action = { at, run }; };

  /** Führt der Controller SCL/SDA an einem Pin heraus, an dem der Baustein hängt? */
  const routed = (names: readonly string[], list: Array<{ port: GpioPortName; bit: number; af: number }>): boolean => names.some((n) => {
    const r = list.filter((x) => 'P' + x.port + x.bit === n);
    const st = r.length ? gpio.ports().find((p) => p.port === r[0].port)?.pins[r[0].bit] : undefined;
    return !!st && st.mode === 'af' && r.some((x) => x.af === st.af);
  });
  const reaches = (d: I2cDevice): boolean => !d.pins || (routed(d.pins.scl, sclR) && routed(d.pins.sda, sdaR));

  const finishStop = (): void => {
    isr |= ISR.STOPF;
    isr &= ~ISR.BUSY;
    busy = false;
    cr2 &= ~CR2.STOP;
    const done = cur;
    if (cur) { cur.stop = now(); cur = null; }
    dev?.stop?.();
    if (done) model.onStop?.(done);
    dev = null;
    wait = 'none';
    updateIrq();
    if (cr2 & CR2.START) schedule(now() + tLow(), doStart);   // wartendes START: tBUF nach dem Ende von BUSY
  };
  const doStop = (from: number): void => {
    const t = Math.max(from, tEnd);
    put(t, false, false);
    put(t + tLow(), true, false);
    put(t + tLow() + tHigh(), true, true);
    schedule(tEnd, finishStop);
  };

  /** Zwischen zwei Bytes (SCL LOW): angefordertes STOP ausführen */
  const stopNow = (t: number): boolean => {
    if (!(cr2 & CR2.STOP)) return false;
    isr &= ~(ISR.TC | ISR.TCR | ISR.TXIS);
    wait = 'none';
    updateIrq();
    doStop(t);
    return true;
  };

  /** Ende von NBYTES: STOP / RELOAD / AUTOEND / wartendes START / TC */
  const endOfBytes = (t: number): void => {
    if (stopNow(t)) return;
    if (cr2 & CR2.RELOAD) { isr |= ISR.TCR; wait = 'tcr'; updateIrq(); return; }
    if (cr2 & CR2.AUTOEND) { doStop(t); return; }
    if (cr2 & CR2.START) { doStart(); return; }
    isr |= ISR.TC; wait = 'tc'; updateIrq();
  };

  /** nächstes Byte beim Senden: TXIS setzen und warten */
  const needTx = (): void => {
    if (stopNow(now())) return;
    if (txFull) { sendByte(now()); return; }
    isr |= ISR.TXIS; wait = 'txdata'; updateIrq();
  };
  const sendByte = (t: number): void => {
    const b = txdr & 0xff;
    txFull = false;
    isr |= ISR.TXE;
    isr &= ~ISR.TXIS;
    wait = 'none';
    const ack = dev ? dev.write(b) : false;
    const end = nineBits(Math.max(t, tEnd), b, ack);
    cur?.bytes.push({ value: b, ack });
    left--;
    schedule(end, () => {
      if (!ack) { isr |= ISR.NACKF; updateIrq(); doStop(end); return; }
      if (left > 0) needTx(); else endOfBytes(end);
    });
  };
  const recvByte = (t: number): void => {
    shift = dev ? dev.read() & 0xff : 0xff;
    const end = bits(Math.max(t, tEnd), shift, 8);
    schedule(end, () => { if (isr & ISR.RXNE) wait = 'rxread'; else takeByte(end); });   // RXDR noch voll: SCL bleibt LOW
  };
  /** 8 Bits da und RXDR frei: übernehmen, dann der 9. Puls mit der Bestätigung */
  const takeByte = (t: number): void => {
    wait = 'none';
    rxdr = shift;
    isr |= ISR.RXNE;
    left--;
    // Bestätigung: ACK außer beim letzten Byte vor STOP/TC (dort NACK); bei RELOAD auch das letzte bestätigen
    const ack = (cr2 & CR2.STOP) !== 0 ? false : left > 0 || (cr2 & CR2.RELOAD) !== 0;
    const end = bits(Math.max(t, tEnd), ack ? 0 : 1, 1);
    cur?.bytes.push({ value: shift, ack });
    updateIrq();
    schedule(end, () => { if (stopNow(end)) return; if (left > 0) recvByte(end); else endOfBytes(end); });
  };

  /** START (oder wiederholtes START) mit Adressphase */
  const doStart = (): void => {
    const n = now();
    let t = Math.max(n, tEnd);
    if (busy) {
      // wiederholtes START: SDA HIGH, SCL HIGH, SDA LOW, SCL LOW
      put(t, false, true);
      put(t + tLow(), true, true);
      put(t + 2 * tLow(), true, false);
      t = t + 2 * tLow() + tHigh();
      put(t, false, false);
      if (cur) cur.stop = null;
    } else {
      put(t, true, false);
      t += tHigh();
      put(t, false, false);
    }
    busy = true;
    isr |= ISR.BUSY;
    isr &= ~(ISR.TC | ISR.TCR);
    rd = (cr2 & (1 << 10)) !== 0;
    const a7 = (cr2 >>> 1) & 0x7f;
    left = (cr2 >>> 16) & 0xff;
    dev = devices.find((d) => d.address === a7 && reaches(d)) ?? null;
    const ack = !!dev;
    if (ack) dev!.start?.(rd);
    if (rd) isr |= ISR.DIR; else isr &= ~ISR.DIR;
    cur = { start: n, address: a7, read: rd, addrAck: ack, bytes: [], stop: null, period: tLow() + tHigh() };
    log.push(cur); if (log.length > 16) log = log.slice(-16);
    total++;
    const end = nineBits(t, (a7 << 1) | (rd ? 1 : 0), ack);
    schedule(end, () => {
      cr2 &= ~CR2.START;                            // START löscht die Hardware nach dem Adressbyte
      if (!ack) { isr |= ISR.NACKF; updateIrq(); doStop(end); return; }
      if (left === 0) { endOfBytes(end); return; }
      if (stopNow(end)) return;
      if (rd) recvByte(end); else needTx();
    });
  };

  const resetState = (): void => {
    isr = ISR.TXE; busy = false; wait = 'none'; action = null; left = 0; dev = null; txFull = false; cur = null;
    sig = []; tEnd = 0; scl = sda = true; cr2 &= ~(CR2.START | CR2.STOP | CR2.NACK);
    updateIrq();
  };

  const runDue = (): void => {
    let guard = 0;
    while (action && action.at <= now() && guard++ < 64) {
      const a = action; action = null;
      a.run();
    }
    // vergangene Signaländerungen ausdünnen (letzte gültige behalten)
    if (sig.length > 64) {
      const n = now();
      let i = 0; while (i < sig.length - 1 && sig[i + 1][0] <= n) i++;
      sig = sig.slice(i);
    }
  };

  const dev_: Device = {
    quietRead(offset: number) { const r = offset & ~3; return r === R.ISR || r === R.CR1 || r === R.CR2 || r === R.TIMINGR; },
    read(offset: number, size: AccessSize) {
      if (!clockOn()) return 0;
      runDue();
      const reg = offset & ~3;
      let w = 0;
      switch (reg) {
        case R.CR1: w = cr1; break;
        case R.CR2: w = cr2; break;
        case R.OAR1: w = oar1; break;
        case R.OAR2: w = oar2; break;
        case R.TIMINGR: w = timingr; break;
        case R.TIMEOUTR: w = timeoutr; break;
        case R.ISR: w = isr; break;
        case R.RXDR: {
          w = rxdr;
          if (isr & ISR.RXNE) {
            isr &= ~ISR.RXNE;
            updateIrq();
            // wecken (seit 0.23.0): Der gemeinsame Ticker schläft zwischen zwei Bytes, sonst kam das zweite Byte nie an
            if (wait === 'rxread') { takeByte(now()); opt.wake?.(); }
            updateIrq();
          }
          break;
        }
        case R.TXDR: w = txdr; break;
        default: w = 0;
      }
      return (w >>> ((offset & 3) * 8)) & (size === 4 ? 0xffff_ffff : (1 << (size * 8)) - 1);
    },
    write(offset: number, size: AccessSize, value: number) {
      if (!clockOn()) return;
      runDue();
      const reg = offset & ~3;
      const sh = (offset & 3) * 8;
      const m = ((size === 4 ? 0xffff_ffff : (1 << (size * 8)) - 1) << sh) >>> 0;
      const merge = (old: number): number => ((old & ~m) | ((value << sh) & m)) >>> 0;
      switch (reg) {
        case R.CR1: {
          const was = pe();
          cr1 = merge(cr1) & 0x00ff_dfff;
          if (was && !pe()) resetState();
          break;
        }
        case R.CR2: {
          // START, STOP und NACK kann die Software nur setzen; gelöscht werden sie von der Hardware
          cr2 = (merge(cr2) | (cr2 & (CR2.START | CR2.STOP | CR2.NACK))) >>> 0;
          if (!pe()) { cr2 = (cr2 & ~(CR2.START | CR2.STOP | CR2.NACK)) >>> 0; break; }
          if (!busy && !(cr2 & CR2.START)) cr2 = (cr2 & ~CR2.STOP) >>> 0;   // STOP ohne laufendes Telegramm: ohne Wirkung
          if (wait !== 'none' && stopNow(now())) break;
          if (wait === 'tcr' && (cr2 >>> 16) & 0xff) {
            // RELOAD: neues NBYTES setzt fort
            left = (cr2 >>> 16) & 0xff; isr &= ~ISR.TCR; wait = 'none';
            if (rd) recvByte(now()); else needTx();
          }
          if ((cr2 & CR2.START) && (busy ? wait === 'tc' : !action)) { wait = 'none'; doStart(); }
          break;
        }
        case R.OAR1: oar1 = merge(oar1); break;
        case R.OAR2: oar2 = merge(oar2); break;
        case R.TIMINGR: if (!pe()) timingr = merge(timingr); break;
        case R.TIMEOUTR: timeoutr = merge(timeoutr); break;
        case R.ISR: if (merge(0) & ISR.TXE) { isr |= ISR.TXE; txFull = false; } break;   // TXE = 1 schreiben leert TXDR
        case R.ICR: isr &= ~(merge(0) & 0x3f38); break;
        case R.TXDR: {
          txdr = value & 0xff;
          txFull = true;
          isr &= ~ISR.TXE;
          isr &= ~ISR.TXIS;
          if (wait === 'txdata') sendByte(now());
          break;
        }
        default: break;
      }
      updateIrq();
      opt.wake?.();
      model.tick();
    },
  };
  bus.mapDevice(cfg.name, cfg.base, 0x400, dev_);

  const model: Stm32C031I2cModel = {
    attachDevice(d) { if (!devices.includes(d)) devices.push(d); },
    detachDevice(d) { const i = devices.indexOf(d); if (i >= 0) devices.splice(i, 1); },
    tick() {
      if (!action && now() >= tEnd && lastScl === scl && lastSda === sda) return false;   // Leerlauf
      if (!clockOn()) return false;
      runDue();
      const [a, b] = levelAt(now());
      if (a !== lastScl || b !== lastSda) {
        lastScl = a; lastSda = b;
        gpio.peripheralOutputChanged(now());
      }
      updateIrq();
      return action !== null || now() < tEnd || lastScl !== scl || lastSda !== sda;
    },
    ticksToNextEvent() {
      if (!clockOn()) return Infinity;
      const n = now();
      let best = action ? action.at : Infinity;
      for (const [at] of sig) if (at > n) { best = Math.min(best, at); break; }
      return Number.isFinite(best) ? Math.max(0, best - n) : Infinity;
    },
    transfers: () => log.map((t) => ({ ...t, bytes: t.bytes.map((b) => ({ ...b })) })),
    get transfersTotal() { return total; },
    get irqLine() { return clockOn() && irqLine(); },
    onStop: null,
    reset() { cr1 = cr2 = oar1 = oar2 = timingr = timeoutr = 0; rxdr = txdr = 0; log = []; total = 0; resetState(); },
  };
  return model;
}
