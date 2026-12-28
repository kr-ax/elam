# Musterlösungen

Je Lernsituation eine eingebaute ELF `<Szenario-ID>.elf` (ID wie in `src/scenarios.ts`), geladen über
**Eigenes Programm ▾ → Musterlösung**. Die Quelltexte liegen in `quellen/` (GNU GPL 3 oder später), gebaut mit PlatformIO und
STM32duino 3.1.0 (framework-arduinoststm32 4.30100.0). Fremdcode und Lizenzen: `../THIRD-PARTY-NOTICES.md`.

Neu bauen: `sketches/musterloesungen/erzeuge.py` legt je Lösung ein PlatformIO-Projekt und ein Sammelprojekt an.
Das Codeschloss braucht `lib_deps = chris--a/Keypad@^3.1.1`. Geprüft werden die ELFs mit `test/loesungen.test.ts`.

Englische Fassung der Quelltexte: `quellen/en/`, gleiche Dateinamen. Verschieden sind nur Kommentare und Ausgaben
(`test/i18n-codes.test.ts`); die ELFs sind aus den deutschen Quelltexten gebaut.

| ELF | Quelle |
|---|---|
| `ampel-schleife-7seg.elf` | `quellen/loesung_ampel_schleife_7seg.cpp` |
| `ampel-schleife.elf` | `quellen/loesung_ampel_schleife.cpp` |
| `ampel.elf` | `quellen/loesung_ampel.cpp` |
| `bahnuebergang.elf` | `quellen/loesung_bahnuebergang.cpp` |
| `besucherzaehler.elf` | `quellen/loesung_besucherzaehler.cpp` |
| `blinkly.elf` | `quellen/loesung_blinkly.cpp` |
| `codeschloss.elf` | `quellen/loesung_codeschloss.cpp` |
| `daemmerung.elf` | `quellen/loesung_daemmerung.cpp` |
| `drehzahl.elf` | `quellen/loesung_drehzahl.cpp` |
| `foerderband-zaehler.elf` | `quellen/loesung_foerderband_zaehler.cpp` |
| `foerderband.elf` | `quellen/loesung_foerderband.cpp` |
| `i2c-ampel.elf` | `quellen/loesung_i2c_ampel.cpp` |
| `kinosaal.elf` | `quellen/loesung_kinosaal.cpp` |
| `markise.elf` | `quellen/loesung_markise.cpp` |
| `meldeleuchten.elf` | `quellen/loesung_meldeleuchten.cpp` |
| `rfid-zutritt.elf` | `quellen/loesung_rfid_zutritt.cpp` |
| `schrittmotor.elf` | `quellen/loesung_schrittmotor.cpp` |
| `servo-schranke.elf` | `quellen/loesung_servo_schranke.cpp` |
| `servomotor.elf` | `quellen/loesung_servomotor.cpp` |
| `wassertank.elf` | `quellen/loesung_wassertank.cpp` |
| `wetterstation-mqtt.elf` | `quellen/loesung_wetterstation.cpp` |
