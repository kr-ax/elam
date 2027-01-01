#!/usr/bin/env python3
"""Erzeugt test/unicorn.json: Sollwerte für ALLE 16-Bit-Befehle (und BL) aus einem unabhängigen Emulator.

Unicorn enthält den Prozessorkern von QEMU; hier läuft er als Cortex-M0. Jeder Befehl 0x0000 … 0xE7FF wird mit
VARIANTEN verschiedenen, aus dem Befehl berechneten Startwerten (Register, Flags) einmal ausgeführt. Aus Registern, PC,
Flags und Speicherzugriffen entsteht eine Prüfsumme je 16 Befehle. test/unicorn.test.ts rechnet dieselben Fälle mit dem
Machinula-Kern und vergleicht; die Tests selbst brauchen weder Python noch Unicorn.

Aufruf:  python3 tools/gen_unicorn.py            schreibt test/unicorn.json
         python3 tools/gen_unicorn.py 1840       zeigt die Sollwerte des Befehls 0x1840 (zum Vergleich mit OP=1840 im Test)

Wo Unicorn vom ARMv6-M Architecture Reference Manual abweicht, gilt das Handbuch (soll()):
  - CBZ/CBNZ, IT, SETEND und CPS-Sonderformen gibt es im Cortex-M0+ nicht → Fehler (HardFault)
  - nicht ausgerichtete Zugriffe → Fehler (Unicorn führt sie aus)
  - Bits 1:0 des SP sind immer 0
  - Sprung auf eine gerade Adresse mit BX/BLX → Fehler (kein ARM-Modus)

Voraussetzung: pip install unicorn
"""
import json, pathlib, struct, sys
from unicorn import Uc, UcError, UC_ARCH_ARM, UC_MODE_THUMB, UC_MODE_MCLASS, UC_HOOK_MEM_READ, UC_HOOK_MEM_WRITE, UC_ERR_READ_UNMAPPED, UC_ERR_WRITE_UNMAPPED
from unicorn.arm_const import *

VARIANTEN = 4
BL_FAELLE = 4096
M = 0xffffffff
BASE = 0x08001000


def xs(x):
    x ^= (x << 13) & M
    x ^= x >> 17
    x ^= (x << 5) & M
    return x & M


def inhalt(a):
    """Speicherinhalt (Wort) an der Adresse a; Bit 0 ist immer 1, damit POP {PC} ein Thumb-Ziel bekommt"""
    return xs((((a * 2654435761) & M) ^ 0xdeadbeef) or 1) | 1


SONDER = [0, 1, 0xffffffff, 0x80000000, 0x7fffffff, 32, 31, 33]


def start(op, v):
    """Startwerte: Zeiger ins RAM, kleine Zahlen, Grenzwerte, Zufall – dieselbe Rechnung steht in unicorn.test.ts"""
    s = ((op * 64 + v + 1) * 2654435761) & M or 1

    def z():
        nonlocal s
        s = xs(s)
        return s
    r = []
    for _ in range(13):
        k = z() & 15
        x = z()
        r.append(0x20000800 + (x & 0xffc) if k <= 5 else 0x20000800 + (x & 0xfff) if k == 6 else x if k <= 9 else x & 0xff if k <= 11
                 else SONDER[x & 7] if k == 12 else x & 0x1f if k == 13 else x & 0xffff if k == 14 else (-(x & 0xff)) & M)
    sp = 0x20001000 + (z() & 0x7fc)
    x = z()
    lr = 0x08001000 + (x & 0xffe) if x >> 31 else x
    flags = z() >> 28
    if (op & 0xff00) == 0x4700:
        r = [a | 1 for a in r]
        lr |= 1
    return r, sp, lr, flags


FLASH = b''.join(struct.pack('<I', inhalt(0x08000000 + 4 * i)) for i in range(0x2000))
RAM = b''.join(struct.pack('<I', inhalt(0x20000000 + 4 * i)) for i in range(0xc00))
REGS = [UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3, UC_ARM_REG_R4, UC_ARM_REG_R5, UC_ARM_REG_R6, UC_ARM_REG_R7,
        UC_ARM_REG_R8, UC_ARM_REG_R9, UC_ARM_REG_R10, UC_ARM_REG_R11, UC_ARM_REG_R12, UC_ARM_REG_SP, UC_ARM_REG_LR]


class Emulator:
    def __init__(self):
        self.schreiben, self.schief = [], False
        self.neu()

    def neu(self):
        """Nach einer Ausnahme im Gastprogramm ist die Instanz unbrauchbar – dann eine neue anlegen"""
        u = self.u = Uc(UC_ARCH_ARM, UC_MODE_THUMB | UC_MODE_MCLASS)
        u.ctl_set_cpu_model(UC_CPU_ARM_CORTEX_M0)
        for a, n in ((0x08000000, 0x8000), (0, 0x8000), (0x20000000, 0x3000)):
            u.mem_map(a, n)
        u.mem_write(0x08000000, FLASH); u.mem_write(0, FLASH); u.mem_write(0x20000000, RAM)
        u.hook_add(UC_HOOK_MEM_WRITE, self._w); u.hook_add(UC_HOOK_MEM_READ, self._r)
        u.reg_write(UC_ARM_REG_XPSR, 1 << 24)
        self.leer = u.context_save()

    def _w(self, u, art, a, n, wert, _):
        self.schief |= a % n != 0
        self.schreiben.append((a, n, wert & ((1 << 8 * n) - 1)))

    def _r(self, u, art, a, n, wert, _):
        self.schief |= a % n != 0

    def lauf(self, code, r, sp, lr, flags):
        u = self.u
        u.mem_write(BASE, code)
        u.ctl_remove_cache(BASE, BASE + 8)
        u.context_restore(self.leer)
        u.reg_write_batch(list(zip(REGS, r + [sp, lr])))
        u.reg_write(UC_ARM_REG_XPSR, (flags << 28) | (1 << 24))
        self.schreiben, self.schief = [], False
        try:
            u.emu_start(BASE | 1, 0xfffffffe, count=1)
            fehler = 0
        except UcError as e:
            fehler = e.errno
        erg = [x & M for x in u.reg_read_batch(REGS + [UC_ARM_REG_PC, UC_ARM_REG_APSR])]
        w = [x for x in self.schreiben if 0x20000000 <= x[0] < 0x20003000]
        if fehler and fehler not in (UC_ERR_READ_UNMAPPED, UC_ERR_WRITE_UNMAPPED):
            self.neu()
        else:
            for a, n, _ in self.schreiben:                       # Speicher wiederherstellen
                quelle, b = (RAM, 0x20000000) if a >= 0x20000000 else (FLASH, 0x08000000 if a >= 0x08000000 else 0)
                if 0 <= a - b < len(quelle):
                    u.mem_write(a, quelle[a - b:a - b + n])
            u.mem_write(BASE, FLASH[0x1000:0x1008])
        return fehler, self.schief, erg, w


def soll(emu, op, v):
    """Ergebnis als Liste von 32-Bit-Wörtern; [1] = Fehler (HardFault); None = nicht geprüft (SVC, BKPT)"""
    hi, rd = op >> 8, ((op >> 4) & 8) | (op & 7)
    if hi in (0xdf, 0xbe):
        return None
    r, sp, lr, flags = start(op, v)
    if hi == 0xbf and op & 15 == 0:                              # Hinweise: NOP, YIELD, WFE, WFI, SEV, nicht belegte = NOP
        return r + [sp, lr, BASE + 2, flags << 28, 0]
    if (hi in (0xb1, 0xb3, 0xb9, 0xbb) or (hi == 0xb6 and op not in (0xb662, 0xb672)) or hi == 0xbf
            or (hi == 0x47 and (op & 7 or op in (0x4768, 0x4778, 0x47e8, 0x47f8)))):
        return [1]
    fehler, schief, erg, w = emu.lauf(struct.pack('<H', op), r, sp, lr, flags)
    sprung = (hi in (0x44, 0x46) and rd == 15) or hi in (0x47, 0xbd)   # Fehler erst beim Holen am (zufälligen) Ziel
    if schief or (fehler and not sprung):
        return [1]
    if hi in (0x44, 0x46) and rd == 13:
        erg[13] &= ~3
    out = erg + [len(w)]
    for x in w:
        out += x
    return out


def fnv(h, woerter):
    for x in woerter:
        h = ((h ^ x) * 16777619) & M
    return h


def bl(emu, i):
    s = xs((i * 2654435761 + 12345) & M or 1)
    h1, h2 = 0xf000 | (s & 0x7ff), 0xd000 | ((s >> 11) & 0x2fff)
    fehler, _, erg, _ = emu.lauf(struct.pack('<HH', h1, h2), [0] * 13, 0x20001000, 0, 0)
    return [erg[14], erg[15]]


if __name__ == '__main__':
    emu = Emulator()
    if len(sys.argv) > 1:
        op = int(sys.argv[1], 16)
        for v in range(VARIANTEN):
            print(f'{op:04x} v{v}:', ' '.join(f'{x:x}' for x in soll(emu, op, v) or ['–']))
        sys.exit()
    bloecke = []
    for b in range(0, 0xe800, 16):
        h = 2166136261
        for op in range(b, b + 16):
            for v in range(VARIANTEN):
                h = fnv(h, soll(emu, op, v) or [])
        bloecke.append(f'{h:08x}')
    h = 2166136261
    for i in range(BL_FAELLE):
        h = fnv(h, bl(emu, i))
    ziel = pathlib.Path(__file__).resolve().parent.parent / 'test' / 'unicorn.json'
    ziel.write_text(json.dumps({'varianten': VARIANTEN, 'blFaelle': BL_FAELLE, 'bl': f'{h:08x}', 'bloecke': ''.join(bloecke)}) + '\n')
    print(f'{len(bloecke)} Blöcke, {0xe800 * VARIANTEN} Fälle, {ziel.stat().st_size} Bytes')
