# ELAM – Educational Lab for Automation and Microcontrollers

ELAM ist eine Erweiterung für Visual Studio Code, die Programme für das Board **NUCLEO-C031C6**
(STM32C031C6, Arm Cortex-M0+) simuliert, ganz ohne echte Platine. Den Sketch schreibt man mit dem Arduino-Framework
(STM32duino) in **PlatformIO** oder in der **Arduino IDE**, baut ihn und sieht in ELAM, was der Mikrocontroller und die
angeschlossene Hardware damit tun. Entwickelt für den Unterricht an Technischen Gymnasien und Berufsschulen; Oberfläche auf Deutsch.

> ⬇️ **Download:** [**elam-0.21.0.vsix**](https://github.com/kr-ax/elam/raw/main/download/elam-0.21.0.vsix) ·
> Vorlagen: [PlatformIO](https://github.com/kr-ax/elam/raw/main/download/elam-vorlage-blinkly.zip) ·
> [Arduino IDE](https://github.com/kr-ax/elam/raw/main/download/elam-vorlage-arduino.zip) ·
> [Versuchsaufbau mit LCD](https://github.com/kr-ax/elam/raw/main/download/elam-aufbau-lcd.zip)
>
> 📖 **Handbuch:** [ELAM-Handbuch.pdf](docs/ELAM-Handbuch.pdf) – Installation, Bedienung, alle Lernsituationen mit
> Aufgaben und Musterlösungen, Versuchsaufbau und Bauteile ·
> [Schülerfassung ohne Lösungen](docs/ELAM-Handbuch-Schuelerfassung.pdf) (Stand 0.16) · 📝 [Änderungen](CHANGELOG.md)

![Startseite mit dem Maskottchen Elam](docs/bilder/start.png)

## Was ELAM kann

- **Echter Prozessor:** ELAM führt die fertige `.elf` Befehl für Befehl auf einem nachgebildeten Cortex-M0+ aus.
  GPIO, Timer, PWM, ADC, Interrupts, USART, SPI und I2C sind nach dem Referenzhandbuch des STM32C031 modelliert.
- **Lernsituationen** mit anschaulicher Hardware, bedienbaren Eingängen und eingebauter Musterlösung.
- **Beobachten:** Signale (Timing-Diagramm mit entschlüsselten Bus-Bytes), Pins, Timer, MQTT-Pakete und für
  Fortgeschrittene der Prozessor (Assembler, Speicher, Stack, Pipeline).
- **Versuchsaufbau:** eigene Schaltungen mit 19 Bauteilen am NUCLEO zusammenstecken, mit Prüfung und Stromfluss.

![Geteilte Ansicht: I2C-Ampel und ihre Signale](docs/bilder/geteilte-ansicht.png)

| Gruppe | Lernsituationen |
|---|---|
| GPIOs | Blinkly, Ampel, Ampel mit Kontaktschleife (auch mit 7-Segment-Anzeige), Besucherzähler mit Taster, Schrittmotor mit H-Brücke, Codeschloss mit Matrixtastatur |
| Timer | Bahnübergang mit Zug, Drehzahlmessung mit Capture-Compare, Flaschen-Förderband mit Zähler, Markise mit Windwächter |
| PWM | Servomotor, Schranke mit Servo, Flaschen-Förderband |
| ADC | Wassertank mit Füllstandssensor, Dämmerungsschalter |
| UART / MQTT | Zutritt mit RFID-Karte, Wetterstation mit WLAN-Modul |
| SPI / I2C | Meldeleuchten mit 74HC595, Ampel über PCF8574 |

![Versuchsaufbau mit LCD 1602](docs/bilder/versuchsaufbau.png)

## Installation

1. [elam-0.21.0.vsix](https://github.com/kr-ax/elam/raw/main/download/elam-0.21.0.vsix) herunterladen.
2. In VS Code **Erweiterungen → ⋯ → Aus VSIX installieren …** wählen.
3. Vorlage öffnen, Programm bauen, dann `aufbau.elam` doppelklicken (oder **ELAM: Simulator öffnen**) und **▶** drücken.
   ELAM findet die Firmware selbst und lädt sie nach jedem Bauen neu.

| | PlatformIO | Arduino IDE 2 |
|---|---|---|
| Vorlage | [`sketches/vorlage-blinkly`](sketches/vorlage-blinkly) | [`sketches/vorlage-arduino`](sketches/vorlage-arduino) (Board **Nucleo-64 → Nucleo C031C6**) |
| Bauen | Häkchen ✓ | **Sketch → Kompilierte Binärdatei exportieren** |

Einzelheiten stehen im Handbuch.

## Selbst bauen

Voraussetzung: Node.js ab 22.18.

```bash
npm ci
cd packages/vscode-extension
npm run build && npm run package     # erzeugt die .vsix
npm test                             # Tests (Kern: cd packages/core && npm test)
```

Kern: `packages/core` · Erweiterung: `packages/vscode-extension` · Sketche und Vorlagen: `sketches`.

## Unterlagen von ST

[UM2953 Board-Handbuch](https://www.st.com/resource/en/user_manual/um2953-stm32-nucleo64-board-mb1717-stmicroelectronics.pdf) ·
[DS13867 Datenblatt](https://www.st.com/resource/en/datasheet/stm32c031c6.pdf) ·
[RM0490 Referenzhandbuch](https://www.st.com/resource/en/reference_manual/rm0490-stm32c0-series-advanced-armbased-32bit-mcus-stmicroelectronics.pdf)

## Lizenz

[MIT](LICENSE), Copyright (c) 2026 Alexander Kramer. Die Musterlösungen enthalten Code aus STM32duino und weiteren
Bibliotheken (u. a. LGPL 2.1), siehe [THIRD-PARTY-NOTICES](packages/vscode-extension/THIRD-PARTY-NOTICES.md).
STM32, STM32duino und NUCLEO sind Marken von STMicroelectronics, Arm und Cortex Marken von Arm Limited;
ELAM ist ein unabhängiges Projekt ohne Verbindung zu ST oder Arm. Entwickelt mit Unterstützung durch KI (Claude, Anthropic).
