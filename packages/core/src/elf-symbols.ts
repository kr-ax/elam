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
  ls: '<<', rs: '>>', nt: '!', cl: '()', pt: '->', pp: '++', mm: '--', de: '*', ad: '&', an: '&', or: '|', eo: '^', rm: '%', dV: '/=', mL: '*=', aa: '&&', oo: '||', nw: ' new', na: ' new[]', dl: ' delete', da: ' delete[]',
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
  const bare = bareName(raw), m = splitMangled(bare);
  return (m && !m.params.startsWith('I') ? m.name : demangleTemplate(bare)?.short) ?? bare;
}

/** Ersetzt alles in spitzen Klammern durch gleich viele „#“; die Stellen davor und danach bleiben, wo sie sind */
function maskAngles(s: string): string {
  let out = '', depth = 0;
  for (const c of s) { if (c === '<') depth++; out += depth > 0 ? '#' : c; if (c === '>' && depth > 0) depth--; }
  return out;
}

/**
 * Entmangelt C++-Namen mit Templates und Abkürzungen (S_, T_ …) nach der Itanium-ABI (seit 0.31.0), z. B.
 * `_Z8begrenzeIiET_S0_S0_S0_` → `begrenze<int>(int, int, int)`. Der Rückgabetyp fällt weg. null = nicht verstanden.
 */
export function demangleTemplate(raw: string): { name: string; short: string; params: string[] } | null {
  let i = 2;
  const subs: string[] = [];
  let targs: string[] = [];
  const fail = (): never => { throw new Error('unbekannt'); };
  const STD: Record<string, string> = { a: 'std::allocator', b: 'std::basic_string', s: 'std::string', i: 'std::istream', o: 'std::ostream', d: 'std::iostream' };
  const MORE: Record<string, string> = { ...TYPES, w: 'wchar_t', n: '__int128', o: 'unsigned __int128', e: 'long double', z: '...' };
  const add = (s: string): string => { subs.push(s); return s; };
  const number36 = (): number => { const m = /^([0-9A-Z]*)_/.exec(raw.slice(i, i + 6)); if (!m) return fail(); i += m[0].length; return m[1] === '' ? 0 : parseInt(m[1]!, 36) + 1; };
  const substitution = (): string => {          // hinter „S“
    const c = raw[i]!;
    if (c === 't') { i++; return 'std'; }
    if (STD[c]) { i++; return STD[c]!; }
    return subs[number36()] ?? fail();
  };
  const template = (): string => { i++; return targs[number36()] ?? fail(); };                                     // „T_“
  const source = (): string => { const n = readSourceName(raw, i); if (!n) return fail(); i = n.next; return n.name.startsWith('_GLOBAL__N') || n.name === 'arduino' ? '' : n.name; };
  const args = (): string[] => {                // „I … E“
    i++;
    const out: string[] = [];
    while (raw[i] !== 'E') {
      if (i >= raw.length) fail();
      if (raw[i] === 'J') out.push(args().join(', '));   // Parameterliste variabler Länge zählt als ein Argument
      else if (raw[i] === 'L') {
        i++;
        if (raw.startsWith('_Z', i)) fail();
        const t = type(), m = /^(n?)([0-9a-f]*)E/.exec(raw.slice(i, i + 40)) ?? fail();
        i += m[0].length;
        out.push(t === 'bool' ? (m[2] === '1' ? 'true' : 'false') : INTEGERS.has(t) ? (m[1] ? '-' : '') + m[2] : `(${t})${m[1] ? '-' : ''}${m[2]}`);
      } else out.push(type());
    }
    i++;
    return out;
  };
  const comma = (a: string[]): string => a.filter((x) => x !== '').join(', ');
  const list = (a: string[]): string => `<${comma(a)}>`;
  let last = { short: '', isTemplate: false, isCtor: false };
  const nested = (): string => {                // „N … E“
    i++;
    while (raw[i] === 'K' || raw[i] === 'V' || raw[i] === 'r' || raw[i] === 'R' || raw[i] === 'O') i++;
    let full = '', short = '', cls = '', tpl = false, ctor = false;
    const join = (s: string): void => { full += full && s ? '::' + s : s; short += short && s ? '::' + s : s; cls = s; tpl = false; };
    while (raw[i] !== 'E') {
      const two = raw.slice(i, i + 2);
      if (raw[i] === 'I') { const own = args(); full += list(own); targs = own; tpl = true; }
      else if (raw[i] === 'S') { i++; const s = substitution(); full = s; short = s.replace(/<.*>/, ''); cls = short.split('::').pop()!; tpl = false; if (raw[i] === 'I' || raw[i] !== 'E') continue; }
      else if (raw[i] === 'T') { full = short = template(); cls = full; }
      else if (/^C[1-5]$/.test(two)) { i += 2; const c = cls; join(c); ctor = true; }
      else if (/^D[0-5]$/.test(two)) { i += 2; const c = cls; join('~' + c); cls = c; ctor = true; }
      else if (raw[i] === 'L') { i++; continue; }
      else if (/\d/.test(raw[i]!)) join(source());
      else if (OPERATORS[two]) { i += 2; join('operator' + OPERATORS[two]); }
      else if (two === 'cv') { i += 2; join('operator ' + type()); ctor = true; }
      else fail();
      if (raw[i] !== 'E') add(full);
    }
    i++;
    last = { short, isTemplate: tpl, isCtor: ctor };
    return full;
  };
  const name = (): string => {
    if (raw[i] === 'N') return nested();
    let s: string;
    if (raw[i] === 'S') { i++; s = substitution(); if (s === 'std') { s = 'std::' + source(); if (raw[i] === 'I') add(s); } }
    else {
      if (raw[i] === 'L') i++;
      const op = OPERATORS[raw.slice(i, i + 2)];
      if (/\d/.test(raw[i]!)) s = source(); else if (op) { i += 2; s = 'operator' + op; } else return fail();
      if (raw[i] === 'I') add(s);
    }
    last = { short: s.replace(/<.*>/, ''), isTemplate: false, isCtor: false };
    if (raw[i] === 'I') { const a = args(); targs = a; last = { ...last, isTemplate: true }; return s + (s.endsWith('<') ? ' ' : '') + list(a); }
    return s;
  };
  function type(): string {
    const c = raw[i] ?? fail();
    if (MORE[c]) { i++; return MORE[c]!; }
    if (raw.startsWith('Dn', i)) { i += 2; return 'nullptr_t'; }
    if (raw.startsWith('Dp', i)) { i += 2; return type(); }
    // Funktions- und Feldtypen stehen als „void ()(int)“ da: Stern und & gehören in die leere Klammer. & und && fallen zu & zusammen.
    const wrap = (s: string, sign: string): string => {
      const m = /[)\]]$/.test(s) ? /\(([*&]*(?: const)?&*)\)/.exec(maskAngles(s)) : null, old = m ? m[1]! : /&*$/.exec(s)![0];
      if (sign[0] === '&' && old.endsWith('&')) return sign === '&' && old.endsWith('&&') ? s.replace('&&', '&') : s;
      return m ? `${s.slice(0, m.index)}(${m[1]}${sign})${s.slice(m.index + m[0].length)}` : s + sign;
    };
    if (c === 'P') { i++; return add(wrap(type(), '*')); }
    if (c === 'R') { i++; return add(wrap(type(), '&')); }
    if (c === 'O') { i++; return add(wrap(type(), '&&')); }
    if (c === 'K' || c === 'V') { i++; const t = type(), q = c === 'K' ? 'const' : 'volatile'; return add(/\(\*\)/.test(t) ? t.replace('(*)', `(* ${q})`) : /[*&]$/.test(t) ? `${t} ${q}` : `${q} ${t}`); }
    if (c === 'F') {
      i++; const ret = type(), p: string[] = [];
      while (raw[i] !== 'E') p.push(type());
      i++;
      return add(`${ret} ()(${comma(p) === 'void' ? '' : comma(p)})`);
    }
    if (c === 'Z') { const m = /^Z.*?EUl.*?E\d*_/.exec(raw.slice(i)) ?? fail(); i += m[0].length; return add('lambda'); }
    if (c === 'A') { i++; const m = /^(\d+)_/.exec(raw.slice(i, i + 12)) ?? fail(); i += m[0].length; return add(`${type()} () [${m[1]}]`); }
    if (c === 'T') { const s = add(template()); return raw[i] === 'I' ? add(s + list(args())) : s; }
    if (c === 'S' && raw[i + 1] !== 't') { i++; const s = substitution(); return raw[i] === 'I' ? add(s + list(args())) : s; }
    if (c === 'N' || c === 'S' || /\d/.test(c)) { const keep = targs, was = last, s = name(); targs = keep; last = was; return add(s); }
    return fail();
  }
  try {
    if (!raw.startsWith('_Z')) return null;
    const full = name(), { short, isTemplate, isCtor } = last;
    if (raw[i] === undefined) return { name: full, short, params: [] };
    const plain = (x: string): string => x.replace(/ \(\)\(/g, ' (').replace(/ \(\) \[/g, ' [');   // Funktionstyp ohne Zeiger: „void (int)“
    const params: string[] = [];
    try {
      if (isTemplate && !isCtor) type();        // Rückgabetyp: steht nur bei Templates dabei
      while (i < raw.length) params.push(type());
    } catch { return { name: plain(full), short, params: ['…'] }; }
    const shown = params.map(plain).filter((p) => p !== '');
    return { name: plain(full), short, params: shown.length ? shown : ['void'] };                    // leere Liste variabler Länge: f<>()
  } catch { return null; }
}
/** Zahlentypen, deren Werte ohne Umwandlung geschrieben werden */
const INTEGERS = new Set(['int', 'unsigned', 'char', 'unsigned char', 'short', 'unsigned short', 'long', 'unsigned long', 'signed char', 'long long', 'unsigned long long']);

/**
 * Name innerhalb einer Funktion, „_ZZ<Funktion>E<Name>“ (seit 0.31.1): `_ZZ4loopE7letzter` → `loop()::letzter` (static-Variable),
 * `_ZZ5setupENKUlvE_clEv` → `setup()::lambda`. Bis 0.31.0 hieß beides wie die Funktion, also `loop(…)`. null = nicht verstanden.
 */
function demangleLocal(raw: string): string | null {
  const whole = (enc: string): string | null => {                 // ganz verstandene Funktion mit Klammern, sonst null
    if (enc.startsWith('_ZZ')) return demangleLocal(enc);
    const t = demangleTemplate(enc);
    return t && t.name && !t.params.includes('…') ? `${t.name}(${comma(t.params)})` : null;
  };
  const comma = (a: string[]): string => (a.join(', ') === 'void' ? '' : a.join(', '));
  const inner = (rest: string): string | null => {
    const n = readSourceName(rest, 0);
    if (n) return /^(_\d|__\d+_)?$/.test(rest.slice(n.next)) ? n.name : null;        // gleicher Name mehrmals in der Funktion: _0, _1 …
    if (/^NK?Ul.*?E\d*_(cl|4_FUN)(E.|I)/.test(rest)) return 'lambda';
    return rest[0] === 'N' ? whole('_Z' + rest) : null;                                // Methode einer Klasse, die in der Funktion steht
  };
  for (let k = raw.indexOf('E', 4); k > 0; k = raw.indexOf('E', k + 1)) {
    const name = inner(raw.slice(k + 1)), outer = name === null ? null : whole('_Z' + raw.slice(3, k));
    if (outer !== null) return `${outer}::${name}`;
  }
  return null;
}

/** Einfache Entmangelung von C++-Namen (seit 0.28.0 auch Klassen, seit 0.31.0 Templates) */
export function demangle(raw: string): string {
  const local = raw.startsWith('_ZZ') ? demangleLocal(bareName(raw)) : null;
  if (local !== null) return local;
  const m = splitMangled(raw);
  if (!m || m.params.startsWith('I')) {
    const t = demangleTemplate(bareName(raw));
    return !t ? raw : t.params.length ? `${t.name}(${t.params.join(', ') === 'void' ? '' : t.params.join(', ')})` : t.name;
  }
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
