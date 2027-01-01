#!/usr/bin/env python3
"""Zufällige Befehlsfolgen aus einem unabhängigen Emulator (Unicorn/QEMU, Cortex-M0): ganze Programme statt einzelner Befehle (seit 0.31.1).
Jedes Programm hat 40 bis 160 Befehle: Rechnen, Sprünge, Schleifen mit Zähler, Unterprogramme, Stack, Zugriffe auf RAM, Flash und Alias.
Ausgabe: eine Zeile JSON je Programm (Code, Startwerte, Endwerte, Prüfsumme des RAM). tools/folgen.ts rechnet sie mit dem Machinula-Kern nach.

Aufruf (im Ordner packages/core, braucht pip install unicorn):
  python3 tools/gen_folgen.py STARTWERT 10000 > /tmp/folgen.jsonl && node --no-warnings tools/folgen.ts /tmp/folgen.jsonl"""
import json, random, struct, sys, zlib
from unicorn import Uc, UcError, UC_ARCH_ARM, UC_MODE_THUMB, UC_MODE_MCLASS
from unicorn.arm_const import *

seed, n = int(sys.argv[1]), int(sys.argv[2])
rnd = random.Random(seed)
M = 0xffffffff
FL, RAM, CODE = 0x08000000, 0x20000000, 0x08001000
REGS = [UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3, UC_ARM_REG_R4, UC_ARM_REG_R5, UC_ARM_REG_R6, UC_ARM_REG_R7,
        UC_ARM_REG_R8, UC_ARM_REG_R9, UC_ARM_REG_R10, UC_ARM_REG_R11, UC_ARM_REG_R12, UC_ARM_REG_SP, UC_ARM_REG_LR]
flash = bytearray(rnd.randbytes(0x8000))
ram0 = rnd.randbytes(0x3000)
SPECIAL = [0, 1, M, 0x80000000, 0x7fffffff, 31, 32, 33, 0xff, 0x100, 0xffff, 0x10000]


class P:
    """Baut ein Programm; r7 zeigt immer ins RAM, r6 ins Flash oder den Alias, r5 zählt Schleifen"""
    def __init__(self):
        self.c = []
        self.fix = []          # (Stelle, Marke)

    def h(self, x):
        self.c.append(x & 0xffff)

    def free(self):
        return rnd.randrange(5)     # r0..r4

    def alu(self):
        k = rnd.randrange(12)
        d, a, b = self.free(), rnd.randrange(8), rnd.randrange(8)
        if k == 0: self.h((rnd.randrange(3) << 11) | (rnd.randrange(32) << 6) | (a << 3) | d)
        elif k == 1: self.h(0x1800 | (rnd.randrange(4) << 9) | (b << 6) | (a << 3) | d)
        elif k == 2: self.h(0x2000 | (d << 8) | rnd.randrange(256))
        elif k == 3: self.h(0x2800 | (a << 8) | rnd.randrange(256))
        elif k == 4: self.h(0x3000 | (rnd.randrange(2) << 11) | (d << 8) | rnd.randrange(256))
        elif k in (5, 6, 7): self.h(0x4000 | (rnd.randrange(16) << 6) | (a << 3) | d)
        elif k == 8:                                   # ADD/MOV/CMP mit hohen Registern (r8..r12)
            op = rnd.randrange(3); hi = rnd.randrange(8, 13); lo = rnd.randrange(8)
            if op == 1: self.h(0x4500 | (((hi >> 3) & 1) << 7) | (lo << 3) | (hi & 7))
            elif rnd.random() < .5: self.h((0x4400 if op == 0 else 0x4600) | 0x80 | (lo << 3) | (hi & 7))
            else: self.h((0x4400 if op == 0 else 0x4600) | (hi << 3) | d)
        elif k == 9: self.h(0xb200 | (rnd.randrange(4) << 6) | (a << 3) | d)
        elif k == 10: self.h(0xba00 | (rnd.choice([0, 1, 3]) << 6) | (a << 3) | d)
        else: self.h((0xa000 if rnd.random() < .5 else 0xa800) | (d << 8) | rnd.randrange(256))

    def mem(self):
        k = rnd.randrange(9); d = self.free(); o = rnd.choice([x for x in range(5) if x != d]); base = 7 if rnd.random() < .7 else 6
        load = base == 6 or rnd.random() < .55
        if k == 0: self.h((0x6800 if load else 0x6000) | (rnd.randrange(32) << 6) | (base << 3) | d)
        elif k == 1: self.h((0x7800 if load else 0x7000) | (rnd.randrange(32) << 6) | (base << 3) | d)
        elif k == 2: self.h((0x8800 if load else 0x8000) | (rnd.randrange(32) << 6) | (base << 3) | d)
        elif k in (3, 4):                              # Register-Offset, vorher passend gemacht
            typ = rnd.choice([3, 4, 5, 6, 7] if load else [0, 1, 2])
            al = {0: 2, 4: 2, 1: 1, 5: 1, 7: 1}.get(typ, 0)
            self.h(0x2000 | (o << 8) | (rnd.randrange(256) & ~((1 << al) - 1)))
            self.h(0x5000 | (typ << 9) | (o << 6) | (base << 3) | d)
        elif k == 5: self.h((0x9800 if rnd.random() < .5 else 0x9000) | (d << 8) | rnd.randrange(64))
        elif k == 6: self.h(0x4800 | (d << 8) | rnd.randrange(256))   # LDR literal
        elif k == 7:                                   # LDM/STM mit r7-Kopie in o
            self.h(0x1c00 | (7 << 3) | o)              # adds o, r7, #0
            lst = rnd.randrange(1, 32) & 0x1f
            if rnd.random() < .5:
                if lst & (1 << o) and lst & ((1 << o) - 1): lst &= ~(1 << o)      # STM: Basis in der Liste nur als erstes Register
                self.h(0xc000 | (o << 8) | (lst or 1 << ((o + 1) % 5)))
            else: self.h(0xc800 | (o << 8) | lst)
        else:                                          # PUSH, Rechnen, POP
            lst = rnd.randrange(1, 32); lr = rnd.random() < .3
            self.h(0xb400 | (0x100 if lr else 0) | lst)
            for _ in range(rnd.randrange(3)): self.alu()
            m = lst
            self.h(0xbc00 | m)
            if lr: self.h(0xb001)                      # add sp, #4

    def cond(self, body):
        """Bedingter Sprung über einen Block"""
        at = len(self.c); self.h(0); body()
        off = len(self.c) - at - 2
        if off > 127: return self.c.__setitem__(at, 0x46c0)
        self.c[at] = 0xd000 | (rnd.randrange(14) << 8) | (off & 0xff)

    def loop(self, body):
        self.h(0x2500 | rnd.randrange(1, 9))           # movs r5, #n
        s = len(self.c); body(); self.h(0x3d01)        # subs r5, #1
        off = s - len(self.c) - 2
        if off < -128: return
        self.c.append(0xd100 | (off & 0xff))           # bne

    def block(self, tiefe, n, subs):
        for _ in range(n):
            x = rnd.random()
            if x < .5: self.alu()
            elif x < .84: self.mem()
            elif x < .92 and tiefe < 3: self.cond(lambda: self.block(tiefe + 1, rnd.randrange(1, 6), subs))
            elif x < .95 and tiefe == 0: self.loop(lambda: self.block(3, rnd.randrange(1, 8), []))
            elif x < .98 and subs: self.fix.append((len(self.c), rnd.choice(subs))); self.h(0); self.h(0)
            else: self.h(rnd.choice([0xbf00, 0xbf40, 0xb672, 0xb662]))


def programm():
    p = P(); subs = ['a', 'b']; marken = {}
    p.block(0, rnd.randrange(20, 90), subs)
    p.h(0xe7fe); ende = len(p.c) - 1
    for m in subs:
        marken[m] = len(p.c)
        if rnd.random() < .5:
            p.h(0xb500 | 0x10); p.block(2, rnd.randrange(2, 10), []); p.h(0xbd00 | 0x10)
        else:
            q = len(p.c); p.block(3, rnd.randrange(2, 8), []); p.h(0x4770)
    for at, m in p.fix:
        off = (marken[m] - at - 2) * 2
        v = off & 0x1ffffff; s = (v >> 24) & 1; i1 = (v >> 23) & 1; i2 = (v >> 22) & 1
        p.c[at] = 0xf000 | (s << 10) | ((v >> 12) & 0x3ff)
        p.c[at + 1] = 0xd000 | ((1 ^ i1 ^ s) << 13) | ((1 ^ i2 ^ s) << 11) | ((v >> 1) & 0x7ff)
    return p.c, ende


uc = Uc(UC_ARCH_ARM, UC_MODE_THUMB | UC_MODE_MCLASS)
uc.ctl_set_cpu_model(UC_CPU_ARM_CORTEX_M0)
for a, s in ((FL, 0x8000), (0, 0x8000), (RAM, 0x3000)): uc.mem_map(a, s)
out, fehler, befehle = sys.stdout, 0, 0
print(json.dumps({'flash': bytes(flash).hex(), 'ram': ram0.hex()}))
zahl = 0
while zahl < n:
    code, ende = programm()
    b = b''.join(struct.pack('<H', x) for x in code)
    im = bytes(flash[:0x1000]) + b + bytes(flash[0x1000 + len(b):])
    im = im[:0x8000]
    uc.mem_write(FL, im); uc.mem_write(0, im); uc.mem_write(RAM, ram0); uc.ctl_remove_cache(CODE, CODE + len(b) + 4)
    r = [rnd.choice([rnd.getrandbits(32), rnd.choice(SPECIAL), rnd.getrandbits(8)]) for _ in range(13)]
    r[7] = RAM + 0x400 + 4 * rnd.randrange(0x100); r[6] = rnd.choice([FL, 0]) + 4 * rnd.randrange(0x380)
    sp, lr, fl = RAM + 0x2000 + 4 * rnd.randrange(0x100), rnd.getrandbits(32), rnd.getrandbits(4)
    uc.reg_write(UC_ARM_REG_XPSR, (fl << 28) | (1 << 24))
    for q, v in zip(REGS, r + [sp, lr]): uc.reg_write(q, v)
    try:
        uc.emu_start(CODE | 1, CODE + 2 * ende, count=20000)
    except UcError as e:
        fehler += 1; uc = Uc(UC_ARCH_ARM, UC_MODE_THUMB | UC_MODE_MCLASS); uc.ctl_set_cpu_model(UC_CPU_ARM_CORTEX_M0)
        for a, s in ((FL, 0x8000), (0, 0x8000), (RAM, 0x3000)): uc.mem_map(a, s)
        continue
    erg = [uc.reg_read(q) & M for q in REGS] + [uc.reg_read(UC_ARM_REG_PC) & M, (uc.reg_read(UC_ARM_REG_APSR) >> 28) & 15]
    if erg[15] != CODE + 2 * ende: fehler += 1; continue
    print(json.dumps({'c': b.hex(), 'e': ende, 'r': r, 'sp': sp, 'lr': lr, 'f': fl, 'x': erg, 'm': zlib.crc32(uc.mem_read(RAM, 0x3000)) & M}))
    zahl += 1
print(f'{n} Programme, {fehler} verworfen', file=sys.stderr)
