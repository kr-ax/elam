/**
 * Vergleicht, welche 16-Bit-Opcodes der Emulator als „undefiniert“ (→ HardFault) behandelt,
 * mit Capstone (unabhängiger Dekoder). Ausführen:
 *   python3 tools/cs16_dump.py && node tools/decode_check.ts
 *
 * Bekannte, gewollte Abweichungen:
 *  - UDF (0xDExx): Capstone kennt es, der Emulator löst absichtlich HardFault aus.
 *  - CPSIE/CPSID mit F-Bit (0xB660/61/63/70/71/73): in ARMv6-M ohne Bedeutung → undefiniert.
 *  - Leere Registerlisten bei PUSH/POP/STM/LDM: UNPREDICTABLE → HardFault.
 *  - Register-Offset-Laden/Speichern: hier nur wegen der Testregister (Adresse unbelegt) auffällig.
 */
import { readFileSync } from 'node:fs';
import { CortexM0Plus, createStm32c031Bus } from '../src/index.ts';

const cs: Record<string, string | null> = JSON.parse(readFileSync('/tmp/cs16.json', 'utf8'));
const bus = createStm32c031Bus();
const cpu = new CortexM0Plus(bus);
const vt = new DataView(new ArrayBuffer(16));
vt.setUint32(0, 0x20003000, true);
vt.setUint32(4, 0x08000101, true);
vt.setUint32(12, 0x08000201, true);
bus.load(0x08000000, new Uint8Array(vt.buffer));
bus.load(0x08000200, new Uint8Array([0, 0xbe]));

const V6 = new Set([
  'lsls', 'lsrs', 'asrs', 'adds', 'subs', 'movs', 'cmp', 'cmn', 'ands', 'eors', 'adcs', 'sbcs', 'rors', 'tst',
  'rsbs', 'orrs', 'muls', 'bics', 'mvns', 'add', 'mov', 'bx', 'blx', 'ldr', 'str', 'strh', 'strb', 'ldrsb',
  'ldrh', 'ldrb', 'ldrsh', 'adr', 'sxth', 'sxtb', 'uxth', 'uxtb', 'push', 'pop', 'cpsie', 'cpsid', 'rev',
  'rev16', 'revsh', 'bkpt', 'nop', 'yield', 'wfe', 'wfi', 'sev', 'stm', 'ldm', 'svc', 'udf', 'b', 'sub',
]);
const mism: Record<string, number[]> = {};
for (const [k, text] of Object.entries(cs)) {
  const hw = Number(k);
  const mn = text ? text.split(' ')[0] : null;
  let valid = mn !== null && (V6.has(mn) || /^b(eq|ne|hs|lo|cs|cc|mi|pl|vs|vc|hi|ls|ge|lt|gt|le)$/.test(mn));
  if (mn && /^(it|cbz|cbnz)/.test(mn)) valid = false;
  if (mn === 'bx' || mn === 'blx' || (mn === 'pop' && hw & 0x100)) continue; // Ergebnis hängt vom Speicherinhalt ab
  if ((mn === 'mov' || mn === 'add') && (((hw >> 4) & 8) | (hw & 7)) === 15) continue;
  cpu.reset();
  for (let i = 0; i < 8; i++) cpu.r[i] = 0x20000100 + i * 0x10;
  cpu.r[13] = 0x20001000;
  bus.load(0x08000100, new Uint8Array([hw & 255, hw >> 8]));
  cpu.step();
  const undefd = cpu.active[0] === 3;
  if (undefd === valid) (mism[mn ?? 'ungültig'] ??= []).push(hw);
}
for (const [m, l] of Object.entries(mism)) console.log(m.padEnd(10), String(l.length).padStart(4), l.slice(0, 6).map((x) => x.toString(16)).join(' '));
console.log('fertig');
