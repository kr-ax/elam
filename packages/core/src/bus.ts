/**
 * Speicherbus des Emulators.
 *
 * - RAM/Flash werden als Byte-Arrays abgebildet.
 * - Peripheriegeräte implementieren das Interface `Device` und werden
 *   an einen Adressbereich gehängt.
 * - Falsch ausgerichtete oder nicht abgebildete Zugriffe lösen einen
 *   `BusError` aus. Die CPU macht daraus einen HardFault.
 */

export type AccessSize = 1 | 2 | 4;

export class BusError extends Error {
  readonly address: number;
  readonly kind: 'unmapped' | 'unaligned';
  constructor(kind: 'unmapped' | 'unaligned', address: number) {
    super(`Busfehler (${kind}) bei 0x${(address >>> 0).toString(16).padStart(8, '0')}`);
    this.name = 'BusError';
    this.kind = kind;
    this.address = address >>> 0;
  }
}

/** Ein speicherabgebildetes Peripheriegerät. `offset` ist relativ zur Basisadresse. */
export interface Device {
  read(offset: number, size: AccessSize): number;
  write(offset: number, size: AccessSize, value: number): void;
  /**
   * Optional: true, wenn ein Lesezugriff an `offset` keine Nebenwirkung hat UND nicht als Aktivität zählen soll.
   * Dann darf die CPU eine Warteschleife, die dieses Register nur liest, überspringen. Das ist nur korrekt, wenn
   * jede Änderung des gelesenen Werts außerhalb der CPU als Ereignis gemeldet wird (`cpu.eventSources`) –
   * siehe UEBERGABE-m0plus-v0.8.1-Nachtrag.md, Abschnitt „Regel“. Fehlt die Funktion, zählt jeder Zugriff.
   */
  quietRead?(offset: number): boolean;
  /**
   * Optional (seit 0.27.0): true, wenn dieser Schreibzugriff nichts ändert (z. B. `digitalWrite` auf den Pegel, der schon
   * anliegt). Dann zählt er nicht als Aktivität, und Schleifen wie `digitalWrite(LED, digitalRead(TASTER))` dürfen
   * übersprungen werden. Wird VOR `write` gefragt. Fehlt die Funktion, zählt jeder Schreibzugriff.
   */
  quietWrite?(offset: number, size: AccessSize, value: number): boolean;
}

interface Region {
  base: number;
  size: number;
  mem?: Uint8Array;
  view?: DataView;
  /** Schreibzugriffe der CPU werden ignoriert (Flash). */
  readOnly?: boolean;
  dev?: Device;
  name: string;
}

export class Bus {
  private readonly regions: Region[] = [];
  /** Schreibzugriff der CPU auf Speicher, der sich so nicht ändern lässt (Flash, seit 0.30.0): Der Flash-Controller programmiert damit. */
  onReadOnlyWrite: ((addr: number, size: AccessSize, value: number) => void) | null = null;
  /**
   * Zähler für „sichtbare“ Aktivität: jeder Gerätezugriff und jeder Speicherschreibzugriff,
   * der einen Wert wirklich ändert. Die CPU erkennt damit Warteschleifen ohne Wirkung.
   */
  activity = 0;
  /** Zähler für Lesezugriffe auf ein Gerät, die keine Aktivität sind (`quietRead`, z. B. GPIO_IDR, USART_ISR; seit 0.31.1) */
  quiet = 0;

  /**
   * Schreibprotokoll für die Warteschleifen-Erkennung: Solange es läuft, zählen geänderte
   * Speicherbytes nicht als Aktivität; stattdessen merkt sich der Bus den alten Wert jedes Bytes.
   * `journalClean()` sagt, ob alle seither geänderten Bytes wieder ihren alten Wert haben
   * (z. B. Rücksprungadressen, die zwei Funktionen abwechselnd an dieselbe Stack-Stelle legen).
   */
  private journalOn = false;
  private journalOverflow = false;
  private readonly journal = new Map<number, { mem: Uint8Array; i: number; old: number }>();
  private static readonly JOURNAL_MAX = 256;

  /** Startet das Schreibprotokoll neu (vorherige Einträge werden verworfen). */
  startJournal(): void {
    this.journal.clear();
    this.journalOverflow = false;
    this.journalOn = true;
  }

  /** true, wenn jedes seit `startJournal()` geänderte Speicherbyte wieder seinen alten Wert hat. */
  journalClean(): boolean {
    if (!this.journalOn || this.journalOverflow) return this.journal.size === 0 && !this.journalOverflow;
    for (const e of this.journal.values()) if (e.mem[e.i] !== e.old) return false;
    return true;
  }

  private noteWrite(r: Region, addr: number, size: number): void {
    if (!this.journalOn || this.journalOverflow) { this.activity++; return; }
    const off = addr - r.base;
    for (let b = 0; b < size; b++) {
      const key = addr + b;
      if (!this.journal.has(key)) this.journal.set(key, { mem: r.mem!, i: off + b, old: r.mem![off + b] });
    }
    if (this.journal.size > Bus.JOURNAL_MAX) { this.journalOverflow = true; this.activity++; }
  }

  /** Fügt Speicher hinzu. Wird dasselbe `mem` zweimal abgebildet, entsteht ein Alias. */
  mapMemory(name: string, base: number, mem: Uint8Array, readOnly = false): void {
    this.add({
      name,
      base: base >>> 0,
      size: mem.length,
      mem,
      view: new DataView(mem.buffer, mem.byteOffset, mem.byteLength),
      readOnly,
    });
  }

  mapDevice(name: string, base: number, size: number, dev: Device): void {
    this.add({ name, base: base >>> 0, size, dev });
  }

  private add(r: Region): void {
    for (const o of this.regions) {
      if (r.base < o.base + o.size && o.base < r.base + r.size) {
        throw new Error(`Adressbereich „${r.name}“ überlappt mit „${o.name}“`);
      }
    }
    this.regions.push(r);
  }

  /** Zuletzt benutzte Bereiche (seit 0.31.0): einer für 16-Bit-Lesen, das sind fast immer Befehle, einer für alles andere */
  private code: Region | null = null;
  private data: Region | null = null;

  private find(addr: number, size: number): Region {
    const d = this.data;
    if (d !== null && addr >= d.base && addr + size <= d.base + d.size) return d;
    for (const r of this.regions) {
      if (addr >= r.base && addr + size <= r.base + r.size) return (this.data = r);
    }
    throw new BusError('unmapped', addr);
  }

  read8(addr: number): number {
    addr >>>= 0;
    const r = this.find(addr, 1);
    if (r.mem) return r.mem[addr - r.base];
    if (r.dev!.quietRead?.(addr - r.base)) this.quiet++; else this.activity++;
    return r.dev!.read(addr - r.base, 1) & 0xff;
  }

  read16(addr: number): number {
    addr >>>= 0;
    if (addr & 1) throw new BusError('unaligned', addr);
    const c = this.code;
    if (c !== null && addr >= c.base && addr + 2 <= c.base + c.size) return c.view!.getUint16(addr - c.base, true);
    const r = this.find(addr, 2);
    if (r.view) { if (r.readOnly) this.code = r; return r.view.getUint16(addr - r.base, true); }
    if (r.dev!.quietRead?.(addr - r.base)) this.quiet++; else this.activity++;
    return r.dev!.read(addr - r.base, 2) & 0xffff;
  }

  read32(addr: number): number {
    addr >>>= 0;
    if (addr & 3) throw new BusError('unaligned', addr);
    const r = this.find(addr, 4);
    if (r.view) return r.view.getUint32(addr - r.base, true);
    if (r.dev!.quietRead?.(addr - r.base)) this.quiet++; else this.activity++;
    return r.dev!.read(addr - r.base, 4) >>> 0;
  }

  write8(addr: number, value: number): void {
    addr >>>= 0;
    const r = this.find(addr, 1);
    if (r.mem) {
      if (r.readOnly) this.onReadOnlyWrite?.(addr, 1, value & 0xff);
      else if (r.mem[addr - r.base] !== (value & 0xff)) {
        this.noteWrite(r, addr, 1);
        r.mem[addr - r.base] = value;
      }
    } else {
      if (!r.dev!.quietWrite?.(addr - r.base, 1, value & 0xff)) this.activity++;
      r.dev!.write(addr - r.base, 1, value & 0xff);
    }
  }

  write16(addr: number, value: number): void {
    addr >>>= 0;
    if (addr & 1) throw new BusError('unaligned', addr);
    const r = this.find(addr, 2);
    if (r.view) {
      if (r.readOnly) this.onReadOnlyWrite?.(addr, 2, value & 0xffff);
      else if (r.view.getUint16(addr - r.base, true) !== (value & 0xffff)) {
        this.noteWrite(r, addr, 2);
        r.view.setUint16(addr - r.base, value, true);
      }
    } else {
      if (!r.dev!.quietWrite?.(addr - r.base, 2, value & 0xffff)) this.activity++;
      r.dev!.write(addr - r.base, 2, value & 0xffff);
    }
  }

  write32(addr: number, value: number): void {
    addr >>>= 0;
    if (addr & 3) throw new BusError('unaligned', addr);
    const r = this.find(addr, 4);
    if (r.view) {
      if (r.readOnly) this.onReadOnlyWrite?.(addr, 4, value >>> 0);
      else if (r.view.getUint32(addr - r.base, true) !== value >>> 0) {
        this.noteWrite(r, addr, 4);
        r.view.setUint32(addr - r.base, value >>> 0, true);
      }
    } else {
      if (!r.dev!.quietWrite?.(addr - r.base, 4, value >>> 0)) this.activity++;
      r.dev!.write(addr - r.base, 4, value >>> 0);
    }
  }

  /**
   * Liest ein Byte OHNE Nebenwirkung (für Speicheransicht/Debugger). Geräteregister und
   * nicht abgebildete Adressen liefern -1: Lesen von Peripherie kann Zustand ändern.
   */
  peek8(addr: number): number {
    addr >>>= 0;
    for (const r of this.regions) {
      if (addr >= r.base && addr < r.base + r.size) return r.mem ? r.mem[addr - r.base] : -1;
    }
    return -1;
  }

  /** Name des Speicherbereichs (z. B. „SRAM“, „Flash“, Gerätename) oder null. */
  regionName(addr: number): string | null {
    addr >>>= 0;
    for (const r of this.regions) if (addr >= r.base && addr < r.base + r.size) return r.name;
    return null;
  }

  /**
   * Schreibt Bytes direkt in den Speicher, auch in Flash (Programm laden).
   * Umgeht das Schreibverbot und die Geräte.
   */
  load(addr: number, data: ArrayLike<number>): void {
    addr >>>= 0;
    const r = this.find(addr, Math.max(1, data.length));
    if (!r.mem) throw new Error('load() geht nur in Speicherbereiche, nicht in Geräte');
    r.mem.set(data as ArrayLike<number>, addr - r.base);
  }
}

/** Speicherlayout des STM32C031C6 (32 KiB Flash, 12 KiB RAM). */
export const STM32C031 = {
  FLASH_BASE: 0x0800_0000,
  FLASH_SIZE: 32 * 1024,
  RAM_BASE: 0x2000_0000,
  RAM_SIZE: 12 * 1024,
} as const;

/** Erzeugt einen Bus mit Flash (inkl. Alias bei 0x0), und RAM wie beim STM32C031C6. */
export function createStm32c031Bus(): Bus {
  const bus = new Bus();
  const flash = new Uint8Array(STM32C031.FLASH_SIZE).fill(0xff);
  const ram = new Uint8Array(STM32C031.RAM_SIZE);
  bus.mapMemory('Flash', STM32C031.FLASH_BASE, flash, true);
  bus.mapMemory('Flash-Alias', 0x0000_0000, flash, true);
  bus.mapMemory('SRAM', STM32C031.RAM_BASE, ram);
  return bus;
}
