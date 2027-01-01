# Machinula – Nachbauen (nach Version 0.14.2)

Ein PlatformIO-Projekt mit den zuletzt neu gebauten ELFs (0.15.0 und 0.15.3; seit 06.12.2026 baut Claude sie selbst):

| ELF | Warum |
|---|---|
| `foerderband-zaehler.elf` | Musterlösung „Flaschen-Förderband mit Zähler“ (Musterlösung + Serial-Ausgabe) – wird in Machinula eingebaut und geprüft |
| `foerderband-zaehler-vorlage.elf` | Schülervorlage mit eingesetzten Pins (Aufgabe 1.1) – prüft nur, dass die Vorlage baut |
| `markise-vorlage.elf` | Schülervorlage `main_markise.cpp` – prüft nur, dass sie baut |

## So geht's

1. `python erzeuge.py` im Ordner `nachbauen` ausführen (legt `src/` und `platformio.ini` an).
2. Ordner `nachbauen` in VS Code öffnen (Datei → Ordner öffnen).
3. Unten in der Statusleiste auf **✓ (Build)** klicken – baut alle Umgebungen.
4. Den Ordner **`elf/`** (4 Dateien) zurückschicken.

Einstellungen wie im Stufentest (`boards/nucleo_c031c6.json` liegt bei).
Bricht eine Umgebung mit einem Fehler ab (z. B. wegen `PD0` oder `HardwareTimer`): die Fehlermeldung mitschicken.
