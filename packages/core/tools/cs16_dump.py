#!/usr/bin/env python3
"""Schreibt für alle 16-Bit-Opcodes die Capstone-Disassemblierung nach /tmp/cs16.json.
Gegenstück: tools/decode_check.ts (vergleicht den Dekoder des Emulators damit)."""
import json
from capstone import Cs, CS_ARCH_ARM, CS_MODE_THUMB, CS_MODE_MCLASS

md = Cs(CS_ARCH_ARM, CS_MODE_THUMB | CS_MODE_MCLASS)
out = {}
for hw in range(0x10000):
    if (hw >> 11) in (0x1D, 0x1E, 0x1F):  # 32-Bit-Präfixe
        continue
    ins = list(md.disasm(hw.to_bytes(2, "little") + b"\x00\xbf", 0x1000))
    out[hw] = f"{ins[0].mnemonic} {ins[0].op_str}" if ins and ins[0].size == 2 else None
json.dump(out, open("/tmp/cs16.json", "w"))
print(sum(1 for v in out.values() if v), "von", len(out), "Opcodes gültig laut Capstone")
