/**
 * Flash-Controller (FLASH-Registerbereich) des STM32C031C6 (RM0490 Kapitel 4).
 *
 * Modelliert (Löschen und Programmieren seit 0.30.0, vorher nur ACR):
 * - ACR (Wartezustände, Prefetch, Instruction-Cache), ohne Wirkung auf die Zyklenzahl.
 * - KEYR entsperrt CR (KEY1, KEY2). Nach einer falschen Folge bleibt CR bis zum nächsten Systemreset gesperrt.
 * - CR: PG, PER, MER1, PNB, STRT, FSTPG, EOPIE, ERRIE, LOCK. SR: EOP, OPERR und die Fehlerflags PROGERR, PGAERR, SIZERR, PGSERR,
 *   CFGBSY (zwischen erstem und zweitem Wort). Löschen: Seite (2 KB) oder alles. Programmieren: nur Doppelwörter in gelöschte
 *   Zellen (oder lauter Nullen); sonst PROGERR.
 * - Dauer: typische Werte aus DS13867 Tabelle 43 (Seite löschen 22 ms, alles 22,1 ms, Doppelwort 85 µs). Solange hält der Bus
 *   die CPU an, weil das Programm selbst im Flash liegt (RM0490 4.3.4); die Peripherie läuft weiter. BSY1 ist deshalb nie zu sehen.
 *
 * Nicht modelliert: Option Bytes, Schreib- und Leseschutz, HardFault nach falschem Schlüssel, Fehler MISSERR und FASTERR,
 * CPU-Stillstand auch dann, wenn das Programm aus dem RAM läuft, Alterung der Zellen.
 */
import { Bus, STM32C031, type AccessSize, type Device } from './bus.ts';

export const STM32C031_FLASH = {
  BASE: 0x4002_2000,
  SIZE: 0x100,
  ACR: 0x00,
  KEYR: 0x08,
  OPTKEYR: 0x0c,
  SR: 0x10,
  CR: 0x14,
  /** Schreibbare ACR-Bits: LATENCY[2:0], PRFTEN(8), ICEN(9), ICRST(11), DBG_SWEN(18). */
  ACR_WRITE_MASK: 0x0004_0b07,
  ACR_RESET: 0x0000_0600,
  IRQ: 3,
  PAGE_SIZE: 2048,
} as const;

const KEY1 = 0x4567_0123, KEY2 = 0xcdef_89ab;
const CR_PG = 1 << 0, CR_PER = 1 << 1, CR_MER1 = 1 << 2, CR_STRT = 1 << 16, CR_FSTPG = 1 << 18, CR_EOPIE = 1 << 24, CR_ERRIE = 1 << 25, CR_LOCK = 0x8000_0000;
/** Beschreibbar: PG, PER, MER1, PNB, FSTPG, EOPIE, ERRIE, RDERRIE */
const CR_WRITE = CR_PG | CR_PER | CR_MER1 | (0x7f << 3) | CR_FSTPG | CR_EOPIE | CR_ERRIE | (1 << 26);
const CR_RESET = 0xc000_0000;
const SR_EOP = 1 << 0, SR_OPERR = 1 << 1, SR_PROGERR = 1 << 3, SR_PGAERR = 1 << 5, SR_SIZERR = 1 << 6, SR_PGSERR = 1 << 7, SR_CFGBSY = 1 << 18;
const SR_ERRORS = 0x3f8, SR_CLEAR = 0xc3fb;
/** Dauer in Sekunden (DS13867 Tabelle 43, typisch) */
const T_PAGE = 22e-3, T_MASS = 22.1e-3, T_DOUBLE = 85e-6, T_FAST = 1.7e-3 / 32;

export interface FlashOptions {
  /** Hält die CPU so viele Takte an (z. B. `cpu.stall`); fehlt sie, ist jede Operation sofort fertig. */
  stall?: (cycles: number) => void;
  clockHz?: number;
  raise?: (irq: number) => void;
}

export interface Stm32C031FlashModel {
  readonly acr: number;
  readonly cr: number;
  readonly sr: number;
  /** Zahl der Löschvorgänge seit dem Laden */
  readonly erases: number;
  /** Register zurücksetzen; der Inhalt des Flash bleibt. */
  reset(): void;
}

const laneMask = (size: AccessSize): number => (size === 4 ? 0xffff_ffff : (1 << (size * 8)) - 1);

export function attachStm32c031Flash(bus: Bus, opts: FlashOptions = {}): Stm32C031FlashModel {
  const F = STM32C031_FLASH, BASE = STM32C031.FLASH_BASE;
  let acr: number = F.ACR_RESET, cr: number = CR_RESET, sr = 0;
  let key = 0;                      // 0 = gesperrt, 1 = KEY1 erhalten, −1 = bis zum Reset gesperrt
  let first: { addr: number; word: number } | null = null;
  let erases = 0;

  const wait = (seconds: number): void => opts.stall?.(Math.round(seconds * (opts.clockHz ?? 48_000_000)));
  const fail = (flag: number): void => {
    first = null;
    sr |= flag;
    if (cr & CR_ERRIE) { sr |= SR_OPERR; opts.raise?.(F.IRQ); }
  };
  const done = (): void => { if (cr & CR_EOPIE) { sr |= SR_EOP; opts.raise?.(F.IRQ); } };

  function erase(): void {
    const page = (cr & CR_PER) !== 0, mass = (cr & CR_MER1) !== 0;
    if (sr & SR_ERRORS || page === mass || cr & (CR_PG | CR_FSTPG)) return fail(SR_PGSERR);
    const at = page ? ((cr >>> 3) & 0x7f) * F.PAGE_SIZE : 0;
    if (at < STM32C031.FLASH_SIZE) { bus.load(BASE + at, new Uint8Array(page ? F.PAGE_SIZE : STM32C031.FLASH_SIZE).fill(0xff)); erases++; }
    wait(page ? T_PAGE : T_MASS);
    done();
  }

  /** Schreibzugriff des Programms auf eine Adresse im Flash */
  function program(addr: number, size: AccessSize, value: number): void {
    bus.activity++;
    if (!(cr & (CR_PG | CR_FSTPG)) || cr & (CR_PER | CR_MER1) || sr & SR_ERRORS) return fail(SR_PGSERR);
    if (size !== 4) return fail(SR_SIZERR);
    if (!first) {
      if (addr & 7) return fail(SR_PGAERR);
      first = { addr, word: value };
      return;
    }
    const a = first.addr, lo = first.word;
    if (addr !== a + 4) return fail(SR_PGAERR);
    first = null;
    let blank = true;
    for (let i = 0; i < 8; i++) if (bus.peek8(a + i) !== 0xff) blank = false;
    if (!blank && (lo | value) !== 0) return fail(SR_PROGERR);
    const b = new Uint8Array(8), v = new DataView(b.buffer);
    v.setUint32(0, lo, true); v.setUint32(4, value, true);
    bus.load(a, b);
    wait(cr & CR_FSTPG ? T_FAST : T_DOUBLE);
    done();
  }
  bus.onReadOnlyWrite = (addr, size, value) => {
    const a = addr < STM32C031.FLASH_SIZE ? addr + BASE : addr;
    if (a >= BASE && a < BASE + STM32C031.FLASH_SIZE) program(a, size, value);
  };

  const device: Device = {
    read(offset, size) {
      const reg = offset & ~3;
      const word = reg === F.ACR ? acr : reg === F.SR ? sr | (first ? SR_CFGBSY : 0) : reg === F.CR ? cr : 0;
      return (word >>> ((offset & 3) * 8)) & laneMask(size);
    },
    write(offset, size, value) {
      const reg = offset & ~3, shift = (offset & 3) * 8, mask = (laneMask(size) << shift) >>> 0, v = (value << shift) & mask;
      if (reg === F.ACR) {
        const merged = ((acr & ~mask) | v) >>> 0;
        acr = ((merged & F.ACR_WRITE_MASK) | (acr & ~F.ACR_WRITE_MASK)) >>> 0;
        acr &= ~(1 << 11); // ICRST ist ein Selbstlösch-Bit
      } else if (reg === F.KEYR) {
        if (key < 0 || !(cr & CR_LOCK)) return;
        if (key === 0 && v >>> 0 === KEY1) key = 1;
        else if (key === 1 && v >>> 0 === KEY2) { key = 0; cr = (cr & ~CR_LOCK) >>> 0; }
        else key = -1;
      } else if (reg === F.SR) {
        sr &= ~(v & SR_CLEAR);
      } else if (reg === F.CR) {
        if (cr & CR_LOCK) return;
        const merged = ((cr & ~mask) | v) >>> 0;
        cr = ((cr & ~CR_WRITE) | (merged & CR_WRITE)) >>> 0;
        if (merged & CR_LOCK) cr = (cr | CR_LOCK) >>> 0;
        if (v & CR_STRT) erase();                       // STRT löscht die Hardware am Ende selbst
      }
    },
  };
  bus.mapDevice('FLASH', F.BASE, F.SIZE, device);
  return {
    get acr() { return acr; },
    get cr() { return cr; },
    get sr() { return sr; },
    get erases() { return erases; },
    reset() { acr = F.ACR_RESET; cr = CR_RESET; sr = 0; key = 0; first = null; },
  };
}
