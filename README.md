# ELAM – Educational Lab for Automation and Microcontrollers

ELAM ist eine Erweiterung für Visual Studio Code, die Programme für das Board **NUCLEO-C031C6**
(STM32C031C6, Arm Cortex-M0+) simuliert, ganz ohne echte Platine. Schülerinnen und Schüler schreiben ihren
Sketch wie gewohnt mit dem Arduino-Framework (STM32duino) – **in PlatformIO oder in der Arduino IDE** –, bauen ihn
und sehen in ELAM, was der Mikrocontroller und die angeschlossene Hardware damit tun.

ELAM ist für den Unterricht am Technischen Gymnasium und an Berufsschulen entwickelt worden.
Die Oberfläche ist auf Deutsch.

> ⬇️ **Download:** [**elam-0.20.0.vsix**](https://github.com/kr-ax/elam/raw/main/download/elam-0.20.0.vsix) (aktuelle Version) –
> alle Dateien im Ordner [**download**](download). Installieren: in VS Code
> **Erweiterungen → ⋯ → Aus VSIX installieren …** ([Anleitung](#installation)). Vorlagen zum direkten Herunterladen:
> [PlatformIO](https://github.com/kr-ax/elam/raw/main/download/elam-vorlage-blinkly.zip) · [Arduino IDE](https://github.com/kr-ax/elam/raw/main/download/elam-vorlage-arduino.zip) ·
> [Versuchsaufbau mit LCD](https://github.com/kr-ax/elam/raw/main/download/elam-aufbau-lcd.zip)
>
> 📖 **Handbuch:** [PDF](docs/ELAM-Handbuch.pdf) zum Lesen und Drucken, [OpenDocument](docs/ELAM-Handbuch.odt) zum Bearbeiten
> (LibreOffice/Word) – Installation, Bedienung, alle Lernsituationen mit Aufgaben und Musterlösungen sowie der
> Versuchsaufbau (früher „Eigener Aufbau“) mit Bauteilbibliothek und allen Bauteilbeschreibungen.
>
> 📝 **Änderungen:** [CHANGELOG.md](CHANGELOG.md)

![Startseite mit dem Maskottchen Elam](docs/bilder/start.png)

## Was ELAM kann

- **Echter Prozessor statt Nachbau der Arduino-Funktionen:** ELAM führt die fertige `firmware.elf` Befehl für
  Befehl auf einem nachgebildeten Cortex-M0+ aus. GPIO, Timer, PWM, ADC, externe Interrupts, USART, SPI und I2C
  sind nach dem Referenzhandbuch des STM32C031 modelliert.
- **Lernsituationen mit anschaulicher Hardware:** Ampel, Bahnübergang, Förderband, Wetterstation und weitere
  Aufbauten reagieren auf das Programm. Eingänge wie Taster, Sensoren und Schalter lassen sich bedienen, bei
  Tastern auf Wunsch mit Prellen.
- **Musterlösungen:** Zu fast jeder Lernsituation gibt es eine eingebaute Musterlösung (im Menü **Eigenes Programm ▾ → Musterlösung**).
  Für die Lernsituation „Markise mit Windwächter“ ist keine Musterlösung veröffentlicht.
- **Klare Menüführung (seit 0.18.0):** Links steht die offene Lernsituation, darunter, was man dazu beobachten kann –
  **Signale** (Timing-Diagramm), **Pins**, **Timer** –; „‹ <Lernsituation>“ führt zurück. Der **Prozessor** (Assembler, Codespeicher, Stack, Pipeline)
  steht unter „Für Fortgeschrittene“. Die **geteilte Ansicht** (◫ ▾ in der Kopfleiste) zeigt z. B. Ampel und Timer
  gleichzeitig; ⇄ daneben tauscht die Hälften, ✕ über der zweiten Hälfte schließt sie. Die Timer-Seite hat
  einen Rechner für `setPrescaleFactor()` und `setOverflow()`.
- **Wenig Text auf der Oberfläche (seit 0.20.0):** Pin-Schilder zeigen nur den Pin, Erklärungen und Bedienhinweise
  stehen im Handbuch; Zusatzangaben lassen sich bei Bedarf einblenden („Details“).
- **MQTT-Protokollanalyse:** In der Wetterstation spricht der Controller über ein WLAN-Modul mit einem
  simulierten Broker. Ablauf, Pakete, Broker-Zustand und AT-Befehle lassen sich Byte für Byte nachverfolgen.

**Geteilte Ansicht** (◫ ▾ in der Kopfleiste, dann „Signale“): die Lernsituation und ihre Signale gleichzeitig – hier die I2C-Ampel mit SCL/SDA und den
entschlüsselten Bytes (Adresse, Daten, ACK/NACK).

![Geteilte Ansicht: I2C-Ampel und ihre Signale mit Bytes-Anzeige](docs/bilder/geteilte-ansicht.png)

**Fokus für den Beamer:** Mit ⤢ (oder Taste F) zeigt ELAM nur die Lernsituation bzw. den Versuchsaufbau –
ohne Kopfleiste, Leiste und Konsole; Esc führt zurück.

![Lernsituation Wetterstation mit MQTT](docs/bilder/wetterstation.png)

| Pins | MQTT-Ablauf |
|---|---|
| ![Pins des STM32C031C6 mit den Details zu PA5](docs/bilder/pins.png) | ![MQTT-Ablaufdiagramm](docs/bilder/mqtt.png) |

### Lernsituationen

| Gruppe | Lernsituationen |
|---|---|
| GPIOs | Blinkly, Ampel, Ampel mit Kontaktschleife, Ampel mit Kontaktschleife und 7-Segment-Anzeige, Besucherzähler mit Taster (Prellen), Schrittmotor mit H-Brücke, Codeschloss mit Matrixtastatur |
| Timer | Bahnübergang mit Zug, Drehzahlmessung mit Capture-Compare, Flaschen-Förderband mit Zähler, Markise mit Windwächter |
| PWM | Servomotor, Schranke mit Servo, Flaschen-Förderband |
| ADC | Wassertank mit Füllstandssensor, Dämmerungsschalter |
| UART | Zutritt mit RFID-Karte |
| MQTT | Wetterstation (UART + WLAN-Modul) |
| SPI | Meldeleuchten mit Schieberegister 74HC595 |
| I2C | Ampel über I2C-Portexpander PCF8574 |

### Versuchsaufbau (seit 0.17.0, bis 0.17.5 „Eigener Aufbau“)

Im Versuchsaufbau steckt man eigene Schaltungen am NUCLEO-C031C6 zusammen – an allen Stiften der Morpho-Leisten CN7/CN10
und an den Arduino-Buchsen. Bauteile: Widerstand, LED, RGB-LED, Taster, Schalter, Poti, Verteiler, Steckbrett,
Lichtsensor (LDR), TMP36, Reedkontakt, Summer, Servo SG90, Relais-Modul, 7-Segment-Anzeige, LED-Balken, 74HC595,
PCF8574 und LCD 1602 (I2C). ELAM zeichnet den Aufbau, rechnet die Schaltung vereinfacht (Netze, Pegel, LED-Strom,
Spannung am ADC) und färbt im Lauf die Leitungen nach ihrem Pegel (gestrichelt bei PWM); beim Überfahren einer Leitung
nennt ein Hinweis Pegel, Spannung und Strom, ⚡ markiert einen Kurzschluss. Alle Stifte der Platine sind beschriftet,
auch die inneren Reihen der Morpho-Leisten. Unter **Signale** sieht man auch hier jedes I2C-Byte.
Die **Prüfung des Aufbaus** meldet Kurzschluss, LED ohne Vorwiderstand, offene Eingänge und fehlende Pull-Widerstände,
sagt, was zu tun ist, und springt mit „Zeigen“ zum Bauteil; bei Warnungen steht ein gelbes Dreieck in der Menüleiste.
Auf Wunsch zeigt ELAM den Stromfluss.

- **Bearbeiten** über die Menüleiste mit Symbolen (Kurzbeschreibung beim Überfahren): Bauteile aus der Bibliothek ziehen,
  verdrahten, Drähte nachträglich ändern, beschriften, drehen, löschen, rückgängig; über dem ausgewählten Bauteil
  eine kleine Leiste (Eigenschaften …, Beschreibung, Drehen, Bezeichnung, Löschen), an einer angeklickten Leitung
  ebenso (Farbe …, Knicke weg, Löschen) – ein Klick auf eine Leitung im Lauf beginnt das Bearbeiten; Bezeichnungen frei
  verschiebbar; alle Anschlüsse rasten auf das Raster ein; Zoom mit Strg + Mausrad; Bibliothek einklappbar.
- **Bauteilbeschreibungen** für alle 19 Bauteile als Blatt im ELAM-Fenster (auf Wunsch in einem eigenen Fenster): Anschlüsse, Daten, Funktionsweise und ein
  kurzes STM32duino-Beispiel, das man in den Editor übernehmen kann (dieselben Texte im Handbuch, Anhang E).
- **Speichern:** Jeder Versuchsaufbau ist eine Textdatei `*.elam`. Ist ein PlatformIO-Projekt geöffnet, speichert ELAM jede
  Änderung sofort im Projektordner. Ohne Projekt bleibt der Aufbau im Speicher („● nicht gespeichert“), bis man
  **Speichern unter …** wählt. Speichern unter fragt immer nach dem Ort, z. B. für eine Vorlage; **Öffnen …** lädt eine
  `.elam`-Datei (auch von außerhalb des Projekts).
- **Pins in Sketch übernehmen** trägt die Pinbelegung als Konstanten in `src/main.cpp` ein.

Beispiele und Dateiformat: [`sketches/aufbau-beispiel`](sketches/aufbau-beispiel), [`sketches/aufbau-lcd`](sketches/aufbau-lcd).

![Versuchsaufbau beim Bearbeiten: Werkzeugleiste, Bauteilbibliothek und das ausgewählte LCD 1602 mit seiner Leiste (Beispiel sketches/aufbau-lcd)](docs/bilder/versuchsaufbau.png)

## Handbuch

Das Handbuch ([PDF](docs/ELAM-Handbuch.pdf), [OpenDocument-Text](docs/ELAM-Handbuch.odt); Ausgabe mit Musterlösungen) erklärt
Installation, Oberfläche, alle Lernsituationen mit Aufgaben, Startgerüsten und Musterlösungen sowie den Versuchsaufbau mit
Bauteilbibliothek, Prüfung des Aufbaus und Stromfluss; Anhang E beschreibt alle Bauteile mit Beispielprogrammen. Die Musterlösung zur Lernsituation „Markise mit Windwächter“ wird Ende Dezember 2026
ergänzt.

Die ältere [Schülerfassung ohne Musterlösungen](docs/ELAM-Handbuch-Schuelerfassung.pdf) (Stand ELAM 0.16) bleibt
für den Unterricht erhalten.

## Installation

Voraussetzung: Visual Studio Code. Gebaut wird wahlweise mit **PlatformIO** oder mit der **Arduino IDE**.

1. Die Datei [elam-0.20.0.vsix](https://github.com/kr-ax/elam/raw/main/download/elam-0.20.0.vsix) aus dem Ordner [`download`](download) herunterladen
   (frühere Versionen: Tags `vX.Y.Z` im Repository).
2. In VS Code links **Erweiterungen** öffnen, oben auf **⋯** klicken und **Aus VSIX installieren …** wählen.
3. Programm bauen und den Ordner in VS Code öffnen, dann im Explorer **Doppelklick auf `aufbau.elam`** (liegt in beiden
   Vorlagen) und **Im ELAM-Fenster öffnen** – oder Befehlspalette → **ELAM: Simulator öffnen**. ELAM findet die Firmware
   selbst und lädt sie nach jedem neuen Bauen automatisch neu; gestartet wird mit **▶** (Start):

| | PlatformIO (Erweiterung **PlatformIO IDE** in VS Code) | Arduino IDE 2 |
|---|---|---|
| Vorlage | [`sketches/vorlage-blinkly`](sketches/vorlage-blinkly) | [`sketches/vorlage-arduino`](sketches/vorlage-arduino) |
| Board | steht in `platformio.ini` | Boardpaket „STM32 MCU based boards“, Board **Nucleo-64**, Board part number **Nucleo C031C6** |
| Bauen | Häkchen ✓ (Build) | **Sketch → Kompilierte Binärdatei exportieren** (Strg+Alt+S) |
| Datei für ELAM | `.pio/build/nucleo_c031c6/firmware.elf` | `build/STMicroelectronics.stm32.Nucleo_64/<Sketch>.ino.elf` |

Mit beiden Wegen entsteht dasselbe Programm (STM32-Core 3.1.0; alle Musterlösungen mit beiden geprüft).

## Aufbau des Repositorys

| Ordner | Inhalt |
|---|---|
| `packages/core` | Simulator-Kern: Cortex-M0+ (ARMv6-M), Bus, Peripherie des STM32C031, ELF-Lader, Disassembler – TypeScript ohne Laufzeit-Abhängigkeiten |
| `packages/vscode-extension` | VS-Code-Erweiterung: Oberfläche, Lernsituationen (`src/scenes`), Musterlösungen (`loesungen/`, Quellen in `loesungen/quellen/`) |
| `sketches` | Vorlagen und Sketche für die Lernsituationen, Quellen der Musterlösungen, PlatformIO-Projekte zum Neuübersetzen der Musterlösungen |

## Selbst bauen

Voraussetzung: Node.js ab Version 22.18 (führt TypeScript direkt aus).

```bash
npm ci                                  # Abhängigkeiten installieren
cd packages/vscode-extension
npm run build                           # erzeugt dist/extension.js und dist/worker.js
npm run package                         # erzeugt die .vsix-Datei (mit @vscode/vsce)
```

Tests:

```bash
cd packages/core && npm test              # Simulator-Kern, ca. 1 Minute
cd packages/vscode-extension && npm test  # Erweiterung, dauert lange (über 50 Minuten)
```

Die Musterlösungen (`.elf`) werden mit PlatformIO gebaut, siehe [`sketches/nachbauen`](sketches/nachbauen).
Einige Tests brauchen die Musterlösung der Lernsituation „Markise“ (`markise.elf`), die nicht veröffentlicht ist;
diese Tests schlagen deshalb fehl.

## Handbücher und Datenblätter

Die Unterlagen von STMicroelectronics gibt es kostenlos bei ST:

| Dokument | Inhalt |
|---|---|
| [UM2953 – Board-Handbuch NUCLEO-C031C6](https://www.st.com/resource/en/user_manual/um2953-stm32-nucleo64-board-mb1717-stmicroelectronics.pdf) | Aufbau des Boards, LEDs, Taster, Arduino- und Morpho-Stecker mit Pinbelegung |
| [DS13867 – Datenblatt STM32C031](https://www.st.com/resource/en/datasheet/stm32c031c6.pdf) | Pinbelegung, Alternativfunktionen, elektrische Daten |
| [RM0490 – Referenzhandbuch STM32C0](https://www.st.com/resource/en/reference_manual/rm0490-stm32c0-series-advanced-armbased-32bit-mcus-stmicroelectronics.pdf) | Alle Register und Peripherie im Detail (GPIO, Timer, ADC, USART, SPI, I2C …) |

Weitere Unterlagen stehen auf der [Produktseite des NUCLEO-C031C6](https://www.st.com/en/evaluation-tools/nucleo-c031c6.html).

## Lizenz

ELAM steht unter der [MIT-Lizenz](LICENSE), Copyright (c) 2026 Alexander Kramer.

Die mitgelieferten Musterlösungen enthalten Code aus dem STM32duino-Core und weiteren Bibliotheken unter eigenen
Lizenzen (u. a. LGPL 2.1). Einzelheiten stehen in
[`packages/vscode-extension/THIRD-PARTY-NOTICES.md`](packages/vscode-extension/THIRD-PARTY-NOTICES.md).

STM32, STM32duino und NUCLEO sind Marken bzw. Projekte von STMicroelectronics; Arm und Cortex sind Marken von
Arm Limited. ELAM ist kein Produkt von STMicroelectronics und steht in keiner Verbindung zu ST. ELAM ist ein
unabhängiges Projekt und steht auch in keiner Verbindung zu Arm. Die Platine ist vereinfacht nachgezeichnet, ohne
Hersteller-Logos.
Referenzhandbuch und Datenblätter sind nicht Teil dieses Repositorys (siehe Links oben).

ELAM wurde mit Unterstützung durch KI (Claude, Anthropic) entwickelt.
