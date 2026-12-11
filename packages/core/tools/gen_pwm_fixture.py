#!/usr/bin/env python3
"""Erzeugt test/fixtures/pwm-tim3-pb4-pa7.elf: handassembliertes Thumb-Programm "PWM mit TIM3" (seit 0.9.0).

TIM3: PSC 47 (1 MHz), ARR 999 (1 kHz), Kanal 1 PWM-Modus 1 mit Vorladen (OC1PE, ARPE), CCR1 = 250 (25 %).
PB4 (Arduino D5) im AF-Modus mit AF1 = TIM3_CH1 (DS13867 Tabelle 15). PA7 = Taster gegen Masse (Pull-up).
Schleife (Abfrage, ohne Pause): bei jeder fallenden Flanke von PA7 CCR1 += 250; über 1000 wieder 0.
Tastgrad also 25 % → 50 % → 75 % → 100 % → 0 % → 25 % …
"""
import struct, pathlib
out = pathlib.Path(__file__).resolve().parent.parent / 'test' / 'fixtures' / 'pwm-tim3-pb4-pa7.elf'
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
ldr_lit(0, 'RCC'); movs(1, 3); str_(1, 0, 0x34); movs(1, 2); str_(1, 0, 0x3C)   # GPIOA/B takten, TIM3 takten
ldr_lit(0, 'GPIOA'); movs(1, 0); str_(1, 0, 0x00)                       # alle PA = Eingang
ldr_lit(1, 'PUPD'); str_(1, 0, 0x0C)                                    # PA7 Pull-up
ldr_lit(6, 'GPIOB'); ldr_lit(1, 'MODERB'); str_(1, 6, 0x00)             # PB4 = AF
ldr_lit(1, 'AFRLB'); str_(1, 6, 0x20)                                   # AFRL4 = 1 (TIM3_CH1)
ldr_lit(7, 'TIM3'); movs(1, 47); str_(1, 7, 0x28)                       # PSC
ldr_lit(1, 'ARR'); str_(1, 7, 0x2C)                                     # ARR
movs(5, 250); str_(5, 7, 0x34)                                          # CCR1
movs(1, 0x68); str_(1, 7, 0x18)                                         # CCMR1: PWM1 + OC1PE
movs(1, 1); str_(1, 7, 0x20); str_(1, 7, 0x14)                          # CCER: CC1E; EGR: UG
movs(1, 0x81); str_(1, 7, 0x00)                                         # CR1: ARPE + CEN
movs(4, 1)                                                              # r4 = letzter Pegel PA7
label('poll')
ldr(1, 0, 0x10); lsrs(1, 1, 7); movs(3, 1); ands(1, 3)                  # r1 = PA7
cmp_r(1, 4); bcc(0, 'poll')
mov_r(4, 1)
cmp_i(1, 0); bcc(1, 'poll')                                             # nur fallende Flanke
adds(5, 250); ldr_lit(3, 'MAX'); cmp_r(5, 3); bcc(9, 'ok')              # (9 = LS) ≤ 1000 behalten
movs(5, 0)
label('ok')
str_(5, 7, 0x34)                                                        # CCR1 (wirkt ab nächstem Update)
b('poll')
if here() % 4: emit(0xBF00)
lits = {'RCC': 0x40021000, 'GPIOA': 0x50000000, 'GPIOB': 0x50000400, 'PUPD': 0x4000, 'MODERB': 0xFFFFFEFF,
        'AFRLB': 0x10000, 'TIM3': 0x40000400, 'ARR': 999, 'MAX': 1000}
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
vec = [0x20001000, labels['main'] | 1] + [labels['main'] | 1] * 22
mem = bytearray(CODE + 2 * len(code))
for i, w in enumerate(vec): struct.pack_into('<I', mem, 4 * i, w)
for i, h in enumerate(code): struct.pack_into('<H', mem, CODE + 2 * i, h)
ehdr = b'\x7fELF' + bytes([1, 1, 1, 0]) + bytes(8) + struct.pack('<HHIIIIIHHHHHH', 2, 40, 1, labels['main'] | 1 | BASE, 52, 0, 0, 52, 32, 1, 0, 0, 0)
phdr = struct.pack('<IIIIIIII', 1, 0x60, BASE, BASE, len(mem), len(mem), 5, 4)
out.write_bytes(ehdr + phdr + bytes(0x60 - len(ehdr) - len(phdr)) + bytes(mem))
print(out, len(mem))
