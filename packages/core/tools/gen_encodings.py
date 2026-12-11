#!/usr/bin/env python3
"""Erzeugt test/encodings.json mit Keystone.

Ablauf (siehe `npm run gen:encodings`):
  1. Tests laufen im Sammelmodus (COLLECT=1) und schreiben fehlende
     Assembler-Texte nach test/.missing.json.
  2. Dieses Skript übersetzt sie (Thumb, Basisadresse wie im Test) und
     ergänzt test/encodings.json.

Voraussetzung: pip install keystone-engine
"""
import json, pathlib, sys
from keystone import Ks, KS_ARCH_ARM, KS_MODE_THUMB, KsError

root = pathlib.Path(__file__).resolve().parent.parent
test = root / "test"
missing_file = test / ".missing.json"
enc_file = test / "encodings.json"

enc = json.loads(enc_file.read_text()) if enc_file.exists() else {}
missing = json.loads(missing_file.read_text()) if missing_file.exists() else {}

ks = Ks(KS_ARCH_ARM, KS_MODE_THUMB)
failed = 0
for key, item in missing.items():
    if key in enc:
        continue
    try:
        code, _ = ks.asm(item["text"], item["base"])
        enc[key] = bytes(code).hex()
    except KsError as e:
        failed += 1
        print(f"FEHLER ({e}) in:\n{item['text']}\n", file=sys.stderr)

enc_file.write_text(json.dumps(dict(sorted(enc.items())), indent=1) + "\n")
if missing_file.exists():
    missing_file.unlink()
print(f"{len(enc)} Kodierungen, {failed} Fehler")
sys.exit(1 if failed else 0)
