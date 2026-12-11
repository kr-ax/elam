#!/usr/bin/env python3
"""Erzeugt test/fixtures/counter-naive-pa7-pb.elf: handassembliertes Thumb-Programm "Besucherzähler ohne Entprellen".

PA7 = Eingang mit Pull-up (Taster gegen Masse), PB0..PB6 = Ausgang. Schleife (Abfrage, ohne Pause):
bei jeder fallenden Flanke von PA7 wird der Zähler (0..9) erhöht und das Muster der Ziffer auf GPIOB->ODR ausgegeben.
Ohne Prellen zählt ein Tastendruck 1, mit Prellen mehrfach.
"""
import struct, pathlib
out = pathlib.Path(__file__).resolve().parent.parent / 'test' / 'fixtures' / 'counter-naive-pa7-pb.elf'
BASE, CODE = 0x08000000, 0x100
code, labels, fix = [], {}, []
def here(): return CODE + 2 * len(code)
def emit(h): code.append(h & 0xFFFF)
def label(n): labels[n] = here()
def ldr_lit(rt, lab): fix.append((len(code), 'ldr', lab, rt)); emit(0)
def movs(rd, imm): emit(0x2000 | rd << 8 | imm)
def adds(rd, imm): emit(0x3000 | rd << 8 | imm)
def str_(rt, rn, off): emit(0x6000 | (off // 4) << 6 | rn << 3 | rt)
def ldr(rt, rn, off): emit(0x6800 | (off // 4) << 6 | rn << 3 | rt)
def ldrb_r(rt, rn, rm): emit(0x5C00 | rm << 6 | rn << 3 | rt)
def lsrs(rd, rm, imm): emit(0x0800 | imm << 6 | rm << 3 | rd)
def ands(rd, rm): emit(0x4000 | rm << 3 | rd)
def cmp_r(rn, rm): emit(0x4280 | rm << 3 | rn)
def cmp_i(rn, imm): emit(0x2800 | rn << 8 | imm)
def mov_r(rd, rm): emit(0x0000 | rm << 3 | rd)       # MOVS rd, rm
def bcc(cond, lab): fix.append((len(code), 'bc', lab, cond)); emit(0)
def b(lab): fix.append((len(code), 'b', lab, 0)); emit(0)

label('main')
ldr_lit(0, 'RCC'); movs(1, 3); str_(1, 0, 0x34)                         # GPIOA, GPIOB takten
ldr_lit(0, 'GPIOA'); movs(1, 0); str_(1, 0, 0x00)                       # alle PA = Eingang
ldr_lit(1, 'PUPD'); str_(1, 0, 0x0C)                                    # PA7 Pull-up
ldr_lit(6, 'GPIOB'); ldr_lit(1, 'MODERB'); str_(1, 6, 0x00)             # PB0..PB6 Ausgang
ldr_lit(2, 'TABLE')                                                     # r2 = Ziffernmuster
movs(5, 0); movs(4, 1)                                                  # r5 = Zähler, r4 = letzter Pegel
ldrb_r(3, 2, 5); str_(3, 6, 0x14)                                       # Anzeige 0
label('poll')
ldr(1, 0, 0x10); lsrs(1, 1, 7); movs(3, 1); ands(1, 3)                  # r1 = PA7
cmp_r(1, 4); bcc(0, 'poll')                                             # unverändert -> weiter abfragen
mov_r(4, 1)                                                             # neuen Pegel merken
cmp_i(1, 0); bcc(1, 'poll')                                             # nur fallende Flanke zählen
adds(5, 1); cmp_i(5, 10); bcc(3, 'ok')                                  # (3 = CC/LO: <10) sonst begrenzen
movs(5, 9)
label('ok')
ldrb_r(3, 2, 5); str_(3, 6, 0x14)                                       # Muster -> GPIOB->ODR
b('poll')
if here() % 4: emit(0xBF00)
lits = {'RCC': 0x40021000, 'GPIOA': 0x50000000, 'GPIOB': 0x50000400, 'PUPD': 0x4000, 'MODERB': 0x1555}
for k, v in lits.items():
    labels['L_' + k] = here(); emit(v & 0xFFFF); emit(v >> 16)
labels['TABLE_DATA'] = here()
tbl = bytes([0x3F, 0x06, 0x5B, 0x4F, 0x66, 0x6D, 0x7D, 0x07, 0x7F, 0x6F, 0, 0])
for i in range(0, len(tbl), 2): emit(tbl[i] | tbl[i + 1] << 8)
labels['L_TABLE'] = here(); emit(labels['TABLE_DATA'] + BASE & 0xFFFF); emit((labels['TABLE_DATA'] + BASE) >> 16)
for idx, kind, lab, extra in fix:
    addr = CODE + 2 * idx
    if kind == 'ldr':
        target = labels['L_' + lab]; base = (addr + 4) & ~3
        assert target >= base and (target - base) % 4 == 0 and (target - base) // 4 < 256, (lab, hex(target), hex(base))
        code[idx] = 0x4800 | extra << 8 | (target - base) // 4
    elif kind == 'b':
        off = labels[lab] - (addr + 4); assert -2048 <= off <= 2046
        code[idx] = 0xE000 | ((off >> 1) & 0x7FF)
    else:
        off = labels[lab] - (addr + 4); assert -256 <= off <= 254, off
        code[idx] = 0xD000 | extra << 8 | ((off >> 1) & 0xFF)
vec = [0x20001000, labels['main'] | 1] + [labels['main'] | 1] * 22
mem = bytearray(CODE + 2 * len(code))
for i, w in enumerate(vec): struct.pack_into('<I', mem, 4 * i, w)
for i, h in enumerate(code): struct.pack_into('<H', mem, CODE + 2 * i, h)
ehdr = b'\x7fELF' + bytes([1, 1, 1, 0]) + bytes(8) + struct.pack('<HHIIIIIHHHHHH', 2, 40, 1, labels['main'] | 1 | BASE, 52, 0, 0, 52, 32, 1, 0, 0, 0)
phdr = struct.pack('<IIIIIIII', 1, 0x60, BASE, BASE, len(mem), len(mem), 5, 4)
out.write_bytes(ehdr + phdr + bytes(0x60 - len(ehdr) - len(phdr)) + bytes(mem))
print(out, len(mem))
