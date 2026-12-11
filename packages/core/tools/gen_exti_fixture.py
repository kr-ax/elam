#!/usr/bin/env python3
"""Erzeugt test/fixtures/exti-pa7-pa2.elf (von Hand assemblierte Thumb-Firmware, kein Compiler nötig).

Programm: RCC_IOPENR=1 (GPIOA), PA11 und PA6 Ausgang, EXTI: Leitung 7 steigend (PA7), Leitung 2 fallend (PA2),
IMR1 |= 0x84, NVIC ISER = IRQ 6 und 7. Danach `wfi`-Schleife.
EXTI4_15 (IRQ 7): RPR1 Bit 7 löschen, PA11 toggeln.  EXTI2_3 (IRQ 6): FPR1 Bit 2 löschen, PA6 toggeln.
"""
import struct, sys, pathlib

out = pathlib.Path(__file__).resolve().parent.parent / 'test' / 'fixtures' / 'exti-pa7-pa2.elf'
BASE = 0x08000000
CODE = 0x100

code = []           # (addr, halfword)
labels = {}
fix = []            # (index in code, kind, label)

def here(): return CODE + 2 * len(code)
def emit(h): code.append(h & 0xFFFF)
def label(n): labels[n] = here()
def ldr_lit(rt, lab): fix.append((len(code), 'ldr', lab, rt)); emit(0)
def movs(rd, imm): emit(0x2000 | rd << 8 | imm)
def str_(rt, rn, off): emit(0x6000 | (off // 4) << 6 | rn << 3 | rt)
def ldr(rt, rn, off): emit(0x6800 | (off // 4) << 6 | rn << 3 | rt)
def lsls(rd, rm, imm): emit(0x0000 | imm << 6 | rm << 3 | rd)
def orrs(rd, rm): emit(0x4300 | rm << 3 | rd)
def eors(rd, rm): emit(0x4040 | rm << 3 | rd)
def b(lab): fix.append((len(code), 'b', lab, 0)); emit(0)
def wfi(): emit(0xBF30)
def bxlr(): emit(0x4770)

# --- Hauptprogramm
label('main')
ldr_lit(0, 'RCC'); movs(1, 1); str_(1, 0, 0x34)            # IOPENR: GPIOA
ldr_lit(0, 'GPIOA'); ldr_lit(1, 'MODER'); str_(1, 0, 0x00)  # PA11, PA6 Ausgang, Rest Eingang
ldr_lit(0, 'EXTI'); movs(1, 0x80); str_(1, 0, 0x00)         # RTSR1 = Leitung 7
movs(1, 0x04); str_(1, 0, 0x04)                             # FTSR1 = Leitung 2
ldr_lit(2, 'EXTI_IMR'); ldr(3, 2, 0); movs(1, 0x84); orrs(3, 1); str_(3, 2, 0)  # IMR1 |= 0x84
ldr_lit(0, 'NVIC'); movs(1, 0xC0); str_(1, 0, 0)            # ISER: IRQ 6, 7
label('idle'); wfi(); b('idle')
# --- EXTI4_15
label('isr_4_15')
ldr_lit(0, 'EXTI'); movs(1, 0x80); str_(1, 0, 0x0C)         # RPR1 = Bit 7 löschen
ldr_lit(0, 'GPIOA'); ldr(1, 0, 0x14); movs(2, 1); lsls(2, 2, 11); eors(1, 2); str_(1, 0, 0x14); bxlr()
# --- EXTI2_3
label('isr_2_3')
ldr_lit(0, 'EXTI'); movs(1, 0x04); str_(1, 0, 0x10)         # FPR1 = Bit 2 löschen
ldr_lit(0, 'GPIOA'); ldr(1, 0, 0x14); movs(2, 1); lsls(2, 2, 6); eors(1, 2); str_(1, 0, 0x14); bxlr()
label('hang'); b('hang')
if here() % 4: emit(0xBF00)
lits = {'RCC': 0x40021000, 'GPIOA': 0x50000000, 'MODER': (1 << 22) | (1 << 12), 'EXTI': 0x40021800,
        'EXTI_IMR': 0x40021880, 'NVIC': 0xE000E100}
for k, v in lits.items():
    labels['L_' + k] = here(); emit(v & 0xFFFF); emit(v >> 16)

for idx, kind, lab, rt in fix:
    addr = CODE + 2 * idx
    if kind == 'ldr':
        target = labels['L_' + lab]
        base = (addr + 4) & ~3
        assert target >= base and (target - base) % 4 == 0 and (target - base) // 4 < 256, (lab, hex(target), hex(base))
        code[idx] = 0x4800 | rt << 8 | (target - base) // 4
    else:
        off = labels[lab] - (addr + 4)
        assert -2048 <= off <= 2046
        code[idx] = 0xE000 | ((off >> 1) & 0x7FF)

vec = [0x20001000, labels['main'] | 1] + [labels['hang'] | 1] * 22
vec[16 + 6] = labels['isr_2_3'] | 1   # IRQ 6 = EXTI2_3
vec[16 + 7] = labels['isr_4_15'] | 1  # IRQ 7 = EXTI4_15
mem = bytearray(0x130 + 0x200)
mem = bytearray(CODE + 2 * len(code))
for i, w in enumerate(vec): struct.pack_into('<I', mem, 4 * i, w)
for i, h in enumerate(code): struct.pack_into('<H', mem, CODE + 2 * i, h)
ehdr = b'\x7fELF' + bytes([1, 1, 1, 0]) + bytes(8) + struct.pack('<HHIIIIIHHHHHH', 2, 40, 1, labels['main'] | 1 | BASE, 52, 0, 0, 52, 32, 1, 0, 0, 0)
phdr = struct.pack('<IIIIIIII', 1, 0x60, BASE, BASE, len(mem), len(mem), 5, 4)
blob = ehdr + phdr + bytes(0x60 - len(ehdr) - len(phdr)) + bytes(mem)
out.write_bytes(blob)
print(out, len(blob), {k: hex(v) for k, v in labels.items() if not k.startswith('L_')})
