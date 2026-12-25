<p align="center"><img src="docs/bilder/kopf.svg" alt="ELAM – Educational Lab for Automation and Microcontrollers. Programme für den Mikrocontroller schreiben und ohne Platine ausprobieren" width="100%"></p>

<p align="center"><b>🌐 <a href="README.en.md">Read this page in English</a></b></p>

ELAM simuliert das Board **NUCLEO-C031C6** (STM32C031C6, Arm Cortex-M0+), ganz ohne echte Platine. Den Sketch schreibt man
mit dem Arduino-Framework (STM32duino) in **PlatformIO** oder in der **Arduino IDE**, baut ihn und sieht in ELAM, was der
Mikrocontroller und die angeschlossene Hardware damit tun.

ELAM gibt es in **zwei Versionen**, beide auf Deutsch und Englisch:

- als **Erweiterung für Visual Studio Code** (0.36.0), die jedes neu gebaute Programm selbst findet und lädt
- als **HTML-Datei für den Browser** (0.36.0), ohne Installation und ohne Internet

<p align="center">
  <a href="https://github.com/kr-ax/elam/raw/main/download/elam-0.36.0.vsix"><img src="docs/bilder/knopf-vscode.svg" alt="Download für VS Code" width="250"></a>
  <a href="https://github.com/kr-ax/elam/raw/main/download/elam-html-0.36.0.zip"><img src="docs/bilder/knopf-browser.svg" alt="Download für den Browser" width="250"></a>
  <a href="https://github.com/kr-ax/elam/raw/main/download/elam-handbuch-html-0.36.0.zip"><img src="docs/bilder/knopf-handbuch.svg" alt="Handbuch herunterladen" width="250"></a>
</p>

| Außerdem | |
|---|---|
| Handbuch als Webseite, deutsch und englisch | [elam-handbuch-html-0.36.0.zip](https://github.com/kr-ax/elam/raw/main/download/elam-handbuch-html-0.36.0.zip), entpacken und `ELAM-Handbuch.html` doppelklicken |
| Handbuch als PDF | [ELAM-Handbuch.pdf](docs/ELAM-Handbuch.pdf) |
| Vorlage für PlatformIO | [elam-vorlage-blinkly.zip](https://github.com/kr-ax/elam/raw/main/download/elam-vorlage-blinkly.zip) |
| Vorlage für die Arduino IDE | [elam-vorlage-arduino.zip](https://github.com/kr-ax/elam/raw/main/download/elam-vorlage-arduino.zip) |
| Versuchsaufbau mit LCD | [elam-aufbau-lcd.zip](https://github.com/kr-ax/elam/raw/main/download/elam-aufbau-lcd.zip) |
| Versuchsaufbau mit WLAN-Modul | [elam-aufbau-wlan.zip](https://github.com/kr-ax/elam/raw/main/download/elam-aufbau-wlan.zip) |
| Vorlage: Webseite mit zwei Buttons | [elam-vorlage-webseite-buttons.zip](https://github.com/kr-ax/elam/raw/main/download/elam-vorlage-webseite-buttons.zip) |
| Vorlage: Raum mit eigener Webseite | [elam-vorlage-webseite-raum.zip](https://github.com/kr-ax/elam/raw/main/download/elam-vorlage-webseite-raum.zip) |
| WLAN-Bibliothek für die Arduino IDE | [elam-wlan-arduino.zip](https://github.com/kr-ax/elam/raw/main/download/elam-wlan-arduino.zip) |
| Was ist neu? | [Änderungen](CHANGELOG.md) |

## Was ELAM kann

- ⚙️ **Echter Prozessor:** ELAM führt die fertige `.elf` Befehl für Befehl auf einem nachgebildeten Cortex-M0+ aus.
  GPIO, Timer, PWM, ADC, Interrupts, USART, SPI und I2C sind nach dem Referenzhandbuch des STM32C031 modelliert.
  Stürzt ein Programm ab oder hängt es, nennt ELAM die Funktion und den Grund.
- 🚦 **Lernsituationen** mit anschaulicher Hardware, bedienbaren Eingängen und eingebauter Musterlösung.
- 📈 **Beobachten:** Signale (Timing-Diagramm mit entschlüsselten Bus-Bytes), Pins, Timer, MQTT-Pakete und für
  Fortgeschrittene der Prozessor (Assembler, Speicher, Stack, Pipeline).
- 🔌 **Versuchsaufbau:** eigene Schaltungen mit 51 Bauteilen am NUCLEO zusammenstecken, mit Prüfung,
  Stromfluss und Messspitzen. Mit dem WLAN-Modul bietet dein Programm eine
  eigene Webseite an: ein Klick auf das Modul öffnet sie in ELAM, auch ohne Netz. In VS Code geht es zusätzlich ins echte Netz
  (MQTT, Web, TCP).

![Geteilte Ansicht: I2C-Ampel und ihre Signale](docs/bilder/geteilte-ansicht.png)

## Lernsituationen

| Gruppe | Lernsituationen |
|---|---|
| GPIOs | Blinkly, Ampel, Ampel mit Kontaktschleife (auch mit 7-Segment-Anzeige), Besucherzähler mit Taster, Schrittmotor mit H-Brücke, Codeschloss mit Matrixtastatur |
| Timer | Bahnübergang mit Zug, Drehzahlmessung mit Capture-Compare, Flaschen-Förderband mit Zähler, Markise mit Windwächter |
| PWM | Servomotor, Schranke mit Servo, Flaschen-Förderband |
| ADC | Wassertank mit Füllstandssensor, Dämmerungsschalter |
| DAC | Kinosaal mit dimmbarem Licht |
| UART / MQTT | Zutritt mit RFID-Karte, Wetterstation mit WLAN-Modul |
| SPI / I2C | Meldeleuchten mit 74HC595, Ampel über PCF8574 |

![Versuchsaufbau mit LCD 1602](docs/bilder/versuchsaufbau.png)

## Installation

### In VS Code

1. [elam-0.36.0.vsix](https://github.com/kr-ax/elam/raw/main/download/elam-0.36.0.vsix) herunterladen.
2. In VS Code **Erweiterungen → ⋯ → Aus VSIX installieren …** wählen.
3. Vorlage öffnen, Programm bauen, dann `aufbau.elam` doppelklicken (oder **ELAM: Simulator öffnen**) und **▶** drücken.
   ELAM findet die Firmware selbst und lädt sie nach jedem Bauen neu.

| | PlatformIO | Arduino IDE 2 |
|---|---|---|
| Vorlage | [`sketches/vorlage-blinkly`](sketches/vorlage-blinkly) | [`sketches/vorlage-arduino`](sketches/vorlage-arduino) (Board **Nucleo-64 → Nucleo C031C6**) |
| Bauen | Häkchen ✓ | **Sketch → Kompilierte Binärdatei exportieren** |

Einzelheiten stehen im [Handbuch](docs/ELAM-Handbuch.pdf).

### Im Browser, ohne VS Code

1. [elam-html-0.36.0.zip](https://github.com/kr-ax/elam/raw/main/download/elam-html-0.36.0.zip) herunterladen und entpacken.
2. `elam-0.36.0.html` doppelklicken. Es braucht keine Installation und kein Internet.
3. Programm bauen, die `firmware.elf` (Arduino IDE: `.ino.elf`) ins Fenster ziehen und **▶** drücken.

Nach jedem Bauen die Datei neu hineinziehen. Versuchsaufbauten merkt sich der Browser, als `.elam`-Datei sichert man sie mit
„Speichern unter …“. Mehr dazu steht im [Handbuch](docs/ELAM-Handbuch.pdf), Abschnitt 2.10.

## Für Entwickler

<details>
<summary><b>ELAM selbst bauen</b></summary>

Voraussetzung: Node.js ab 22.18.

```bash
npm ci
cd packages/vscode-extension
npm run build && npm run package     # erzeugt die .vsix
npm test                             # Tests (Kern: cd packages/core && npm test)
```

| Ordner | Inhalt |
|---|---|
| [`packages/core`](packages/core) | Simulator-Kern |
| [`packages/vscode-extension`](packages/vscode-extension) | Erweiterung für VS Code |
| [`packages/web`](packages/web) | HTML-Datei für den Browser |
| [`docs/handbuch`](docs/handbuch) | Texte und Bilder des Handbuchs; `bauen.py` macht daraus Webseite und PDF |
| [`sketches`](sketches) | Sketche und Vorlagen |

</details>

## Unterlagen von ST

- [UM2953 Board-Handbuch](https://www.st.com/resource/en/user_manual/um2953-stm32-nucleo64-board-mb1717-stmicroelectronics.pdf)
- [DS13867 Datenblatt](https://www.st.com/resource/en/datasheet/stm32c031c6.pdf)
- [RM0490 Referenzhandbuch](https://www.st.com/resource/en/reference_manual/rm0490-stm32c0-series-advanced-armbased-32bit-mcus-stmicroelectronics.pdf)

## Lizenz

[MIT](LICENSE), Copyright (c) 2026 Alexander Kramer. Die Musterlösungen enthalten Code aus STM32duino und weiteren
Bibliotheken (u. a. LGPL 2.1), siehe [THIRD-PARTY-NOTICES](packages/vscode-extension/THIRD-PARTY-NOTICES.md).
STM32, STM32duino und NUCLEO sind Marken von STMicroelectronics, Arm und Cortex Marken von Arm Limited;
ELAM ist ein unabhängiges Projekt ohne Verbindung zu ST oder Arm. Entwickelt mit Unterstützung durch KI (Claude, Anthropic).
