#!/usr/bin/env python3
"""Erzeugt test/fixtures/adc-pa0-pa6.elf: handassembliertes Thumb-Programm "ADC über Register" (seit 0.10.0).

Ablauf wie die HAL (RM0490 16.4): GPIOA und ADC takten (RCC_IOPENR Bit 0, RCC_APBENR2 Bit 20), PA5 und PA6 = Ausgang,
PA0 bleibt Analog (Reset). ADC_CFGR2.CKMODE = 10 (PCLK/4 = 12 MHz), ADVREGEN, ca. 25 µs warten, ADCAL → warten bis
ADCAL = 0, ADEN in der Warteschleife wiederholen bis ADRDY (wie HAL_ADC_Enable), SMPR = 12,5 Takte, CHSELR = Kanal 0
(PA0), auf CCRDY warten. Schleife: ADSTART, auf EOC warten, DR lesen (12 Bit) → RAM 0x2000 0000,
PA6 = HIGH bei x ≥ 2048 (U_e ≥ 1,65 V), sonst LOW (Zweipunkt ohne Hysterese, BSRR).
Alle 256 Wandlungen wird PA5 (LED) umgeschaltet – sichtbares Lebenszeichen, auch ohne Analogquelle.
"""
import struct, pathlib
out = pathlib.Path(__file__).resolve().parent.parent / 'test' / 'fixtures' / 'adc-pa0-pa6.elf'
BASE, CODE = 0x08000000, 0x100
code, labels, fix = [], {}, []
def here(): return CODE + 2 * len(code)
def emit(h): code.append(h & 0xFFFF)
def label(n): labels[n] = here()
def ldr_lit(rt, lab): fix.append((len(code), 'ldr', lab, rt)); emit(0)
def movs(rd, imm): emit(0x2000 | rd << 8 | imm)
def subs(rd, imm): emit(0x3800 | rd << 8 | imm)
def str_(rt, rn, off): emit(0x6000 | (off // 4) << 6 | rn << 3 | rt)
def ldr(rt, rn, off): emit(0x6800 | (off // 4) << 6 | rn << 3 | rt)
def lsrs(rd, rm, imm): emit(0x0800 | imm << 6 | rm << 3 | rd)
def lsls(rd, rm, imm): emit(0x0000 | imm << 6 | rm << 3 | rd)
def tst(rn, rm): emit(0x4200 | rm << 3 | rn)
def orrs(rd, rm): emit(0x4300 | rm << 3 | rd)
def eors(rd, rm): emit(0x4040 | rm << 3 | rd)
def adds(rd, imm): emit(0x3000 | rd << 8 | imm)
def cmp_r(rn, rm): emit(0x4280 | rm << 3 | rn)
def bcc(cond, lab): fix.append((len(code), 'bc', lab, cond)); emit(0)
def b(lab): fix.append((len(code), 'b', lab, 0)); emit(0)
EQ, NE, CS, CC = 0, 1, 2, 3

label('main')
ldr_lit(0, 'RCC'); movs(1, 1); str_(1, 0, 0x34)                          # IOPENR: GPIOA
movs(1, 1); lsls(1, 1, 20); str_(1, 0, 0x40)                             # APBENR2: ADCEN
ldr_lit(6, 'GPIOA'); ldr_lit(1, 'MODERA'); str_(1, 6, 0x00)             # PA5, PA6 = Ausgang, Rest unverändert
ldr_lit(7, 'ADC')
movs(1, 2); lsls(1, 1, 30); str_(1, 7, 0x10)                             # CFGR2: CKMODE = 10
movs(5, 1); lsls(5, 5, 28); str_(5, 7, 0x08)                             # CR = ADVREGEN   (r5 = ADVREGEN)
movs(2, 255)
label('dly1'); subs(2, 1); bcc(NE, 'dly1')                               # ≈ 3 Takte · 255
movs(2, 255)
label('dly2'); subs(2, 1); bcc(NE, 'dly2')
movs(1, 1); lsls(1, 1, 31); orrs(1, 5); str_(1, 7, 0x08)                 # CR = ADVREGEN | ADCAL
label('cal'); ldr(1, 7, 0x08); lsrs(1, 1, 31); bcc(NE, 'cal')            # warten bis ADCAL = 0
movs(4, 1); orrs(4, 5)                                                   # r4 = ADVREGEN | ADEN
label('rdy'); str_(4, 7, 0x08); ldr(1, 7, 0x00); movs(3, 1); tst(1, 3); bcc(EQ, 'rdy')   # ADEN wiederholen bis ADRDY
movs(1, 3); str_(1, 7, 0x14)                                             # SMPR: SMP1 = 12,5 Takte
movs(1, 1); str_(1, 7, 0x28)                                             # CHSELR: Kanal 0 (PA0)
movs(3, 1); lsls(3, 3, 13)
label('ccr'); ldr(1, 7, 0x00); tst(1, 3); bcc(EQ, 'ccr')                 # warten auf CCRDY
movs(4, 4); orrs(4, 5)                                                   # r4 = ADVREGEN | ADSTART
movs(5, 0)                                                               # r5 = Zähler der Wandlungen
ldr_lit(0, 'RAM')
label('loop')
str_(4, 7, 0x08)                                                         # ADSTART
movs(3, 4)
label('eoc'); ldr(1, 7, 0x00); tst(1, 3); bcc(EQ, 'eoc')                 # warten auf EOC
ldr(2, 7, 0x40); str_(2, 0, 0)                                           # x = DR → RAM
adds(5, 1); lsls(1, 5, 24); bcc(NE, 'noled')                             # alle 256 Wandlungen:
ldr(1, 6, 0x14); movs(3, 32); eors(1, 3); str_(1, 6, 0x14)               #   PA5 (LED) umschalten
label('noled')
movs(1, 1); lsls(1, 1, 11); cmp_r(2, 1); bcc(CS, 'high')                 # x ≥ 2048?
movs(1, 1); lsls(1, 1, 22); str_(1, 6, 0x18); b('loop')                 # BSRR: PA6 LOW
label('high'); movs(1, 1); lsls(1, 1, 6); str_(1, 6, 0x18); b('loop')   # BSRR: PA6 HIGH
if here() % 4: emit(0xBF00)
lits = {'RCC': 0x40021000, 'GPIOA': 0x50000000, 'MODERA': 0xEBFFD7FF, 'ADC': 0x40012400, 'RAM': 0x20000000}
for k, v in lits.items():
    labels['L_' + k] = here(); emit(v & 0xFFFF); emit(v >> 16)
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
vec = [0x20001000, labels['main'] | 1] + [labels['main'] | 1] * 30
mem = bytearray(CODE + 2 * len(code))
for i, w in enumerate(vec): struct.pack_into('<I', mem, 4 * i, w)
for i, h in enumerate(code): struct.pack_into('<H', mem, CODE + 2 * i, h)
ehdr = b'\x7fELF' + bytes([1, 1, 1, 0]) + bytes(8) + struct.pack('<HHIIIIIHHHHHH', 2, 40, 1, labels['main'] | 1 | BASE, 52, 0, 0, 52, 32, 1, 0, 0, 0)
phdr = struct.pack('<IIIIIIII', 1, 0x60, BASE, BASE, len(mem), len(mem), 5, 4)
out.write_bytes(ehdr + phdr + bytes(0x60 - len(ehdr) - len(phdr)) + bytes(mem))
print(out, len(mem))
