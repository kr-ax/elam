import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Bus, CortexM0Plus, createStm32c031Bus, type Device, type RunResult } from '../src/index.ts';

/**
 * Test-Hilfen.
 *
 * Assembler-Text wird NICHT zur Laufzeit übersetzt, sondern aus `encodings.json`
 * gelesen. Die Datei erzeugt `tools/gen_encodings.py` mit Keystone (siehe README).
 * So brauchen die Tests selbst keinen Assembler.
 */

const dir = fileURLToPath(new URL('.', import.meta.url));
const encPath = dir + 'encodings.json';
const missPath = dir + '.missing.json';
const table: Record<string, string> = existsSync(encPath) ? JSON.parse(readFileSync(encPath, 'utf8')) : {};

export const FLASH = 0x0800_0000;
export const MAIN = FLASH + 0x100;
export const RAM_TOP = 0x2000_3000;
export const DEV = 0x4000_0000;

export function handlerAddr(exc: number): number {
  return FLASH + 0x200 + exc * 0x40;
}

const SYSM: Record<string, number> = {
  apsr: 0, iapsr: 1, eapsr: 2, xpsr: 3, ipsr: 5, epsr: 6, iepsr: 7,
  msp: 8, psp: 9, primask: 16, control: 20,
};

/**
 * Keystone kennt MRS/MSR mit Systemregistern von ARMv6-M nicht. Die 32-Bit-Befehle werden
 * hier als `.short` ausgeschrieben (Kodierung nach ARMv6-M ARM, mit Capstone gegengeprüft):
 *   MRS Rd, sysm : F3EF  8000 | Rd<<8 | sysm
 *   MSR sysm, Rn : F380 | Rn  8800 | sysm
 */
export function preprocess(text: string): string {
  const hex = (n: number): string => '0x' + n.toString(16);
  return text
    .replace(/^(\s*)mrs\s+r(\d+)\s*,\s*(\w+)\s*$/gim, (_m, ws: string, rd: string, name: string) =>
      `${ws}.short ${hex(0xf3ef)}, ${hex(0x8000 | (Number(rd) << 8) | SYSM[name.toLowerCase()])}`)
    .replace(/^(\s*)msr\s+(\w+)\s*,\s*r(\d+)\s*$/gim, (_m, ws: string, name: string, rn: string) =>
      `${ws}.short ${hex(0xf380 | Number(rn))}, ${hex(0x8800 | SYSM[name.toLowerCase()])}`);
}

/** Assembler-Text → Bytes (Thumb, an Adresse `base`). */
export function asmAt(base: number, source: string): Uint8Array {
  const text = preprocess(source);
  const key = `${base.toString(16)}|${text.trim()}`;
  const hex = table[key];
  if (hex === undefined) {
    if (process.env.COLLECT) {
      // Mehrere Testdateien laufen in getrennten Prozessen: erst mit der Datei zusammenführen.
      const all = existsSync(missPath) ? JSON.parse(readFileSync(missPath, 'utf8')) : {};
      all[key] = { base, text: text.trim() };
      writeFileSync(missPath, JSON.stringify(all, null, 1));
      return new Uint8Array(8);
    }
    throw new Error(`Keine Kodierung für:\n${text}\nBitte „npm run gen:encodings“ ausführen.`);
  }
  return Uint8Array.from(Buffer.from(hex, 'hex'));
}

/** Test-Gerät bei 0x40000000: Schreiben von n löst Ausnahme n aus, ruft optional einen Hook auf. */
export class PendDevice implements Device {
  log: number[] = [];
  private readonly cpu: () => CortexM0Plus;
  constructor(cpu: () => CortexM0Plus) {
    this.cpu = cpu;
  }
  read(): number {
    return 0;
  }
  write(offset: number, _size: number, value: number): void {
    this.log.push(value);
    if (offset === 0) this.cpu().pend(value);
    if (offset === 4) this.cpu().unpend(value);
  }
}

export interface Machine {
  cpu: CortexM0Plus;
  bus: Bus;
  dev: PendDevice;
}

/** Baut Flash mit Vektortabelle + Programm, setzt die CPU zurück. */
export function boot(main: string, handlers: Record<number, string> = {}): Machine {
  const bus = createStm32c031Bus();
  const cpu = new CortexM0Plus(bus);
  const dev = new PendDevice(() => cpu);
  bus.mapDevice('test', DEV, 0x100, dev);

  const vt = new DataView(new ArrayBuffer(0xc0));
  vt.setUint32(0, RAM_TOP, true);
  vt.setUint32(4, MAIN | 1, true);
  bus.load(MAIN, asmAt(MAIN, main));
  for (const [k, text] of Object.entries(handlers)) {
    const exc = Number(k);
    vt.setUint32(exc * 4, handlerAddr(exc) | 1, true);
    bus.load(handlerAddr(exc), asmAt(handlerAddr(exc), text));
  }
  bus.load(FLASH, new Uint8Array(vt.buffer));
  cpu.reset();
  return { cpu, bus, dev };
}

/** Läuft bis BKPT; Test schlägt fehl, wenn etwas anderes passiert. */
export function runToBkpt(m: Machine, max = 100_000): RunResult {
  const res = m.cpu.run(process.env.COLLECT ? 50 : max);
  if (process.env.COLLECT) return res;
  if (res !== 'bkpt') throw new Error(`Erwartet bkpt, bekommen ${res} (pc=0x${m.cpu.pc.toString(16)})`);
  return res;
}

/** Programm ausführen und die CPU zurückgeben. */
export function exec(
  main: string,
  handlers: Record<number, string> = {},
  setup?: (m: Machine) => void,
): Machine {
  const m = boot(main, handlers);
  setup?.(m);
  runToBkpt(m);
  return m;
}

export const u32 = (n: number): number => n >>> 0;
