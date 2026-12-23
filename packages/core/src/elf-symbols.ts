/**
 * Liest Funktionsnamen und Daten-/Code-Markierungen aus der Symboltabelle einer ELF32-Datei.
 * Wird für die Debug-Ansicht gebraucht (Disassembly mit Funktionsnamen).
 */

export interface ElfFunction {
  /** Anzeigename, bei C++ vereinfacht entmangelt: `_Z4loopv` → `loop()` */
  name: string;
  /** Name wie in der Symboltabelle */
  rawName: string;
  /** Startadresse (ohne Thumb-Bit) */
  address: number;
  size: number;
}

export interface ElfObject {
  name: string;
  address: number;
  size: number;
}

export interface ElfSymbols {
  /** Datenobjekte (globale/statische Variablen, Arrays …), nach Adresse sortiert */
  objects?: ElfObject[];
  /** Linker-Marken wie `_estack`, `_sdata`, `_edata`, `_sbss`, `_ebss`, `_end` */
  markers?: Record<string, number>;
  /** nach Adresse sortiert, Dubletten (Aliasnamen) entfernt */
  functions: ElfFunction[];
  /** Bereiche, die laut `$d`-Marke Daten (Literalpools) sind: [start, end) */
  dataRanges: Array<[number, number]>;
}

const TYPES: Record<string, string> = {
  v: 'void', i: 'int', j: 'unsigned', c: 'char', h: 'unsigned char', s: 'short', t: 'unsigned short',
  l: 'long', m: 'unsigned long', b: 'bool', f: 'float', d: 'double', a: 'signed char', x: 'long long', y: 'unsigned long long',
};
const OPERATORS: Record<string, string> = {
  aS: '=', pl: '+', pL: '+=', mi: '-', mI: '-=', ml: '*', dv: '/', ix: '[]', eq: '==', ne: '!=', lt: '<', gt: '>', le: '<=', ge: '>=',
  ls: '<<', rs: '>>', nt: '!', cl: '()', pt: '->', nw: ' new', na: ' new[]', dl: ' delete', da: ' delete[]',
};

/** Liest ab `i` einen Namen „<Länge><Zeichen>“; null, wenn dort keiner steht */
function readSourceName(s: string, i: number): { name: string; next: number } | null {
  const m = /^(\d+)/.exec(s.slice(i, i + 5));
  if (!m) return null;
  const from = i + m[1].length, len = Number(m[1]);
  return from + len <= s.length ? { name: s.slice(from, from + len), next: from + len } : null;
}

/** Zerlegt einen C++-Namen in Klasse/Funktion und die Kodierung der Parameter; null = nicht verstanden */
function splitMangled(raw: string): { name: string; params: string } | null {
  if (!raw.startsWith('_Z')) return null;
  let i = 2;
  if (raw[i] === 'Z') return splitMangled('_Z' + raw.slice(3));   // Lambda oder lokale Klasse: Name der umgebenden Funktion
  if (raw[i] === 'L') i++;                                        // static
  if (raw[i] !== 'N') {
    const n = readSourceName(raw, i);
    if (n) return { name: n.name, params: raw.slice(n.next) };
    const op = OPERATORS[raw.slice(i, i + 2)];
    return op ? { name: 'operator' + op, params: raw.slice(i + 2) } : null;
  }
  i++;
  while (raw[i] === 'K' || raw[i] === 'V' || raw[i] === 'r') i++;  // const/volatile-Methode
  const parts: string[] = [];
  while (i < raw.length && raw[i] !== 'E') {
    if (raw[i] === 'L') i++;
    const n = readSourceName(raw, i);
    if (n) { parts.push(n.name.startsWith('_GLOBAL__N') ? '' : n.name); i = n.next; continue; }
    const two = raw.slice(i, i + 2), cls = parts[parts.length - 1];
    if (/^C[1-5]$/.test(two) && cls) parts.push(cls);
    else if (/^D[0-5]$/.test(two) && cls) parts.push('~' + cls);
    else if (OPERATORS[two]) parts.push('operator' + OPERATORS[two]);
    else if (two === 'St') parts.push('std');
    else return null;                                             // Templates und Abkürzungen
    i += 2;
  }
  const name = parts.filter((p) => p !== '' && p !== 'arduino').join('::');
  return raw[i] === 'E' && name ? { name, params: raw.slice(i + 1) } : null;
}

/** Entfernt Zusätze des Compilers wie `.isra.0` oder `.part.1` */
const bareName = (raw: string): string => raw.replace(/\.(isra|part|constprop|cold|lto_priv)\b.*$/, '');

/** Name ohne Parameter, z. B. `_ZN4Uart5writeEPKhj` → `Uart::write` (seit 0.28.0) */
export function functionName(raw: string): string {
  return splitMangled(bareName(raw))?.name ?? bareName(raw);
}

/** Einfache Entmangelung von C++-Namen (seit 0.28.0 auch Klassen, ohne Templates) */
export function demangle(raw: string): string {
  const m = splitMangled(raw);
  if (!m) return raw;
  const { name, params } = m;
  if (params === '') return name;   // Variable (static oder in einer Klasse): Funktionen haben immer eine Kodierung, mindestens „v“
  const out: string[] = [];
  for (let i = 0; i < params.length; i++) {
    const ch = params[i];
    if (ch === 'P' && params[i + 1] === 'K' && TYPES[params[i + 2]]) { out.push('const ' + TYPES[params[i + 2]] + '*'); i += 2; continue; }
    if (ch === 'P' && TYPES[params[i + 1]]) { out.push(TYPES[params[i + 1]] + '*'); i++; continue; }
    if (ch === 'K' && TYPES[params[i + 1]]) { out.push('const ' + TYPES[params[i + 1]]); i++; continue; }
    if (TYPES[ch]) { out.push(TYPES[ch]); continue; }
    return `${name}(…)`; // unbekannte Parameterkodierung
  }
  if (out.length === 1 && out[0] === 'void') return `${name}()`;
  return `${name}(${out.join(', ')})`;
}

export function parseElfSymbols(bytes: Uint8Array): ElfSymbols {
  const empty: ElfSymbols = { functions: [], dataRanges: [], objects: [], markers: {} };
  try {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (bytes.byteLength < 52 || v.getUint32(0, false) !== 0x7f454c46 || v.getUint8(4) !== 1) return empty;
    const shoff = v.getUint32(32, true);
    const shentsize = v.getUint16(46, true);
    const shnum = v.getUint16(48, true);
    if (!shoff || shentsize < 40 || shoff + shentsize * shnum > bytes.byteLength) return empty;
    const sec = (i: number) => {
      const o = shoff + i * shentsize;
      return { type: v.getUint32(o + 4, true), offset: v.getUint32(o + 16, true), size: v.getUint32(o + 20, true), link: v.getUint32(o + 24, true), entsize: v.getUint32(o + 36, true) };
    };
    for (let i = 0; i < shnum; i++) {
      const s = sec(i);
      if (s.type !== 2) continue; // SHT_SYMTAB
      const str = sec(s.link);
      const ent = s.entsize || 16;
      const readName = (off: number): string => {
        let p = str.offset + off;
        let t = '';
        while (p < bytes.byteLength && bytes[p] !== 0) t += String.fromCharCode(bytes[p++]);
        return t;
      };
      const funcs = new Map<number, ElfFunction>();
      const marks: Array<{ a: number; data: boolean }> = [];
      const objects: ElfObject[] = [];
      const markers: Record<string, number> = {};
      for (let k = 0; k < Math.floor(s.size / ent); k++) {
        const o = s.offset + k * ent;
        const nameOff = v.getUint32(o, true);
        const value = v.getUint32(o + 4, true);
        const size = v.getUint32(o + 8, true);
        const type = v.getUint8(o + 12) & 15;
        if (type === 2 && value !== 0) {
          const raw = readName(nameOff);
          const addr = value & ~1;
          const prev = funcs.get(addr);
          // bei mehreren Namen für dieselbe Adresse den „schönsten“ (ohne .part/.isra) behalten
          const ugly = (n: string) => /\.(part|isra|constprop)/.test(n);
          if (!prev || (ugly(prev.rawName) && !ugly(raw)) || (prev.size === 0 && size > 0)) {
            funcs.set(addr, { name: demangle(raw), rawName: raw, address: addr, size });
          }
        } else if (type === 1 && value !== 0 && size > 0) {
          objects.push({ name: demangle(readName(nameOff)), address: value, size });
        } else if (type === 0) {
          const raw = readName(nameOff);
          if (/^(_estack|_sdata|_edata|_sidata|_sbss|_ebss|_end|__bss_start__|__bss_end__|_Min_Heap_Size|_Min_Stack_Size)$/.test(raw)) markers[raw] = value;
          if (raw === '$d' || raw.startsWith('$d.')) marks.push({ a: value, data: true });
          else if (raw === '$t' || raw.startsWith('$t.')) marks.push({ a: value & ~1, data: false });
        }
      }
      const functions = [...funcs.values()].sort((a, b) => a.address - b.address);
      marks.sort((a, b) => a.a - b.a);
      const dataRanges: Array<[number, number]> = [];
      for (let k = 0; k < marks.length; k++) {
        if (!marks[k].data) continue;
        // Daten enden an der nächsten Marke (egal welcher Art) oder am Ende der Tabelle
        const end = k + 1 < marks.length ? marks[k + 1].a : marks[k].a + 4;
        dataRanges.push([marks[k].a, end]);
      }
      objects.sort((a, b) => a.address - b.address);
      return { functions, dataRanges, objects, markers };
    }
  } catch {
    /* unlesbare Symboltabelle: Debug-Ansicht arbeitet dann ohne Namen */
  }
  return empty;
}

/** Findet die Funktion, die `addr` enthält (oder – bei Größe 0 – die zuletzt davor beginnende). */
export function findFunction(functions: readonly ElfFunction[], addr: number): ElfFunction | undefined {
  let lo = 0;
  let hi = functions.length - 1;
  let best = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (functions[mid].address <= addr) { best = mid; lo = mid + 1; } else hi = mid - 1;
  }
  if (best < 0) return undefined;
  const f = functions[best];
  if (f.size > 0) return addr >= f.address + f.size ? undefined : f;
  // Größe unbekannt: bis zur nächsten Funktion, höchstens 256 Byte
  const next = functions[best + 1]?.address ?? Infinity;
  return addr < next && addr < f.address + 256 ? f : undefined;
}

/** Findet das Datenobjekt, das `addr` enthält. */
export function findObject(objects: readonly ElfObject[], addr: number): ElfObject | undefined {
  let lo = 0;
  let hi = objects.length - 1;
  let best = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (objects[mid].address <= addr) { best = mid; lo = mid + 1; } else hi = mid - 1;
  }
  // bei überlappenden Einträgen (Aliasnamen) ein paar Vorgänger prüfen
  for (let k = best; k >= 0 && k > best - 4; k--) {
    const o = objects[k];
    if (addr >= o.address && addr < o.address + o.size) return o;
  }
  return undefined;
}
