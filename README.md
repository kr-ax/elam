<p align="center"><img src="docs/bilder/kopf.svg" alt="ELAM – Educational Lab for Automation and Microcontrollers. Programme für den Mikrocontroller schreiben und ohne Platine ausprobieren" width="100%"></p>

<p align="center"><b>🌐 <a href="README.en.md">Read this page in English</a></b></p>

<p align="center">Sketch in <b>PlatformIO</b> oder der <b>Arduino IDE</b> schreiben, bauen und in ELAM ausprobieren.<br>ELAM simuliert das Board <b>NUCLEO-C031C6</b> samt angeschlossener Hardware, auf Deutsch und Englisch.</p>

<p align="center">
  <a href="https://github.com/kr-ax/elam/raw/main/download/elam-0.36.0.vsix"><img src="docs/bilder/knopf-vscode.svg" alt="Download für VS Code" width="250"></a>
  <a href="https://github.com/kr-ax/elam/raw/main/download/elam-html-0.36.0.zip"><img src="docs/bilder/knopf-browser.svg" alt="Download für den Browser" width="250"></a>
  <a href="https://github.com/kr-ax/elam/raw/main/download/elam-handbuch-html-0.36.0.zip"><img src="docs/bilder/knopf-handbuch.svg" alt="Handbuch herunterladen" width="250"></a>
</p>

<p align="center"><img src="docs/bilder/elam-in-aktion.webp" alt="ELAM in Aktion: Am Bahnübergang schließt die Schranke und ein Zug fährt durch, danach geht im Kinosaal das Licht aus und der Film beginnt" width="100%"></p>

<p align="center">
  🎬 <b><a href="https://github.com/kr-ax/elam/raw/main/docs/videos/ELAM-Trailer.mp4">Trailer</a></b> (30 MB) &nbsp;·&nbsp;
  🎓 <b><a href="docs/videos/README.md">Video-Tutorials</a></b> &nbsp;·&nbsp;
  📦 <b><a href="download/README.md">Vorlagen und Beispiele</a></b> &nbsp;·&nbsp;
  📄 <b><a href="docs/ELAM-Handbuch.pdf">Handbuch als PDF</a></b>
</p>

## Was ELAM kann

<table>
<tr>
<td width="50%" valign="top"><img src="docs/bilder/kachel-prozessor.webp" alt="Echter Prozessor" width="100%"><br><b>Echter Prozessor</b><br>Dein Programm läuft Befehl für Befehl auf einem nachgebildeten Cortex-M0+.</td>
<td width="50%" valign="top"><img src="docs/bilder/kachel-signale.webp" alt="Signale sichtbar machen" width="100%"><br><b>Signale sichtbar machen</b><br>Das Timing-Diagramm zeigt jede Flanke und entschlüsselt I2C, SPI und UART.</td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/bilder/kachel-versuchsaufbau.webp" alt="Eigene Schaltungen stecken" width="100%"><br><b>Eigene Schaltungen stecken</b><br>51 Bauteile am NUCLEO, mit Prüfung, Stromfluss und Messspitzen.</td>
<td width="50%" valign="top"><img src="docs/bilder/kachel-wlan.webp" alt="Webseite vom Mikrocontroller" width="100%"><br><b>Webseite vom Mikrocontroller</b><br>Mit dem WLAN-Modul bedienst du deine Schaltung im Browser. In VS Code geht es auch ins echte Netz.</td>
</tr>
</table>

## Lernsituationen

Jede Lernsituation hat anschauliche Hardware, bedienbare Eingänge und eine eingebaute Musterlösung.

<table>
<tr>
<td width="33%" valign="top"><img src="docs/bilder/ls-ampel.webp" alt="Ampel" width="100%"><br><b>Ampel</b></td>
<td width="33%" valign="top"><img src="docs/bilder/ls-bahnuebergang.webp" alt="Bahnübergang" width="100%"><br><b>Bahnübergang</b></td>
<td width="33%" valign="top"><img src="docs/bilder/ls-foerderband.webp" alt="Förderband" width="100%"><br><b>Förderband</b></td>
</tr>
<tr>
<td width="33%" valign="top"><img src="docs/bilder/ls-wassertank.webp" alt="Wassertank" width="100%"><br><b>Wassertank</b></td>
<td width="33%" valign="top"><img src="docs/bilder/ls-kinosaal.webp" alt="Kinosaal" width="100%"><br><b>Kinosaal</b></td>
<td width="33%" valign="top"><img src="docs/bilder/ls-wetterstation.webp" alt="Wetterstation" width="100%"><br><b>Wetterstation</b></td>
</tr>
</table>

<details>
<summary><b>Alle Lernsituationen anzeigen</b></summary>

| Gruppe | Lernsituationen |
|---|---|
| GPIOs | Blinkly, Ampel, Ampel mit Kontaktschleife (auch mit 7-Segment-Anzeige), Besucherzähler mit Taster, Schrittmotor mit H-Brücke, Codeschloss mit Matrixtastatur |
| Timer | Bahnübergang mit Zug, Drehzahlmessung mit Capture-Compare, Flaschen-Förderband mit Zähler, Markise mit Windwächter |
| PWM | Servomotor, Schranke mit Servo, Flaschen-Förderband |
| ADC | Wassertank mit Füllstandssensor, Dämmerungsschalter |
| DAC | Kinosaal mit dimmbarem Licht |
| UART / MQTT | Zutritt mit RFID-Karte, Wetterstation mit WLAN-Modul |
| SPI / I2C | Meldeleuchten mit 74HC595, Ampel über PCF8574 |

</details>

## Installation

<details>
<summary><b>In VS Code</b></summary>

1. Oben **Für VS Code** herunterladen.
2. In VS Code **Erweiterungen → ⋯ → Aus VSIX installieren …** wählen.
3. Vorlage öffnen, Programm bauen, dann `aufbau.elam` doppelklicken (oder **ELAM: Simulator öffnen**) und **▶** drücken.
   ELAM findet die Firmware selbst und lädt sie nach jedem Bauen neu.

| | PlatformIO | Arduino IDE 2 |
|---|---|---|
| Vorlage | [elam-vorlage-blinkly.zip](https://github.com/kr-ax/elam/raw/main/download/elam-vorlage-blinkly.zip) | [elam-vorlage-arduino.zip](https://github.com/kr-ax/elam/raw/main/download/elam-vorlage-arduino.zip) (Board **Nucleo-64 → Nucleo C031C6**) |
| Bauen | Häkchen ✓ | **Sketch → Kompilierte Binärdatei exportieren** |

</details>

<details>
<summary><b>Im Browser, ohne VS Code</b></summary>

1. Oben **Für den Browser** herunterladen und entpacken.
2. `elam-0.36.0.html` doppelklicken. Es braucht keine Installation und kein Internet.
3. Lernsituation wählen und die Musterlösung starten. Oder das eigene Programm bauen, die `firmware.elf`
   (Arduino IDE: `.ino.elf`) ins Fenster ziehen und **▶** drücken.

Nach jedem Bauen die Datei neu hineinziehen. Versuchsaufbauten merkt sich der Browser, als `.elam`-Datei sichert man sie mit
„Speichern unter …“.

</details>

## Zum Nachschlagen

<details>
<summary><b>Unterlagen von ST zum Board und zum Mikrocontroller</b></summary>

- [UM2953 Board-Handbuch](https://www.st.com/resource/en/user_manual/um2953-stm32-nucleo64-board-mb1717-stmicroelectronics.pdf)
- [DS13867 Datenblatt](https://www.st.com/resource/en/datasheet/stm32c031c6.pdf)
- [RM0490 Referenzhandbuch](https://www.st.com/resource/en/reference_manual/rm0490-stm32c0-series-advanced-armbased-32bit-mcus-stmicroelectronics.pdf)

</details>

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

## Fragen, Fehler, Ideen?

Schreib ein [Issue](https://github.com/kr-ax/elam/issues). Dafür brauchst du ein kostenloses GitHub-Konto.
Bitte keine persönlichen Daten angeben, Issues sind öffentlich.

## Lizenz

[MIT](LICENSE), Copyright (c) 2026 Alexander Kramer. Die Musterlösungen enthalten Code aus STM32duino und weiteren
Bibliotheken (u. a. LGPL 2.1), siehe [THIRD-PARTY-NOTICES](packages/vscode-extension/THIRD-PARTY-NOTICES.md).
STM32, STM32duino und NUCLEO sind Marken von STMicroelectronics, Arm und Cortex Marken von Arm Limited;
ELAM ist ein unabhängiges Projekt ohne Verbindung zu ST oder Arm. Entwickelt mit Unterstützung durch KI (Claude, Anthropic).
