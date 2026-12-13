# Änderungen an ELAM

Kurzfassung je Version. Die Erweiterung gibt es unter **Releases** als `elam-<Version>.vsix`.

## 0.17.9 – 13.12.2026

- Handbuch ohne Versionsgeschichte (Anhang E entfällt; Änderungen stehen nur noch hier).
- **Codeschloss mit externen Pull-up-Widerständen** (10 kΩ nach 3,3 V an den Zeilen R1–R4): Mit dem STM32-Core 3.x
  schaltet `Keypad.h` den eingebauten Pull-up nicht ein – auf der echten Platine würden die Zeilen sonst schweben.
  Lösung und Schüler-Sketch schalten außerdem Rot und Tür nach dem Start aus (`Keypad.h` setzt jeden Ausgang beim
  `pinMode()` zuerst auf HIGH). Musterlösung mit Core 3.1.0 neu gebaut.
- Handbuch: neuer Abschnitt 2.8 „Mit der Arduino IDE statt PlatformIO“, Bilder zu Startseite und Codeschloss erneuert.

## 0.17.8 – 13.12.2026

- **Arduino IDE als zweiter Weg neben PlatformIO:** Die Startseite zeigt unter „So geht’s“ einen Umschalter
  *PlatformIO | Arduino IDE* mit den passenden Schritten (die Auswahl bleibt gemerkt).
- ELAM findet die Datei aus **„Sketch → Kompilierte Binärdatei exportieren“** (`build/…/<Sketch>.ino.elf`) selbst und
  lädt sie nach jedem Export neu – im Sketch-Ordner oder im Sketchbook-Ordner (dann der zuletzt exportierte Sketch).
- Unten in der Firmware-Zeile zeigt ein Etikett, woher das Programm kommt: PlatformIO, Arduino IDE, Musterlösung oder
  eigene Datei.
- „Pins in Sketch übernehmen“ im Versuchsaufbau schreibt auch in einen Arduino-Sketch (`<Ordner>/<Ordner>.ino`).
- Neue Vorlage [`sketches/vorlage-arduino`](sketches/vorlage-arduino) (Blinkly als `.ino`).

## 0.17.7 – 12.12.2026

- **Mehr Platz im Versuchsaufbau:** Die Zeichenfläche füllt das ganze Fenster und wächst beim Herauszoomen mit;
  Platine, Bauteile und Drähte werden gleichmäßig kleiner. Zoom mit festem Maßstab (100 % = Originalgröße, bis 20 %),
  beim ersten Öffnen eingepasst.
- Öffnen eines Versuchsaufbaus nur noch über das Ordner-Symbol der Menüleiste bzw. den Befehl (Eintrag in der Auswahl entfernt).

## 0.17.6 – 12.12.2026

- **„Eigener Aufbau“ heißt jetzt „Versuchsaufbau“** (Menügruppe „Versuchsaufbauten“, Befehle „ELAM: Neuen Versuchsaufbau
  anlegen“ und neu „ELAM: Versuchsaufbau öffnen …“).
- **Menüleiste mit Symbolen** über dem Aufbau; beim Überfahren erscheint eine kurze Beschreibung.
- **Zoom** (Strg + Mausrad, Lupen, Einpassen) und Verschieben der Ansicht; **Bauteilbibliothek einklappbar**.
- **Drähte nachträglich ändern:** Knickpunkte ziehen oder per Doppelklick entfernen, Teilstücke rechtwinklig verschieben,
  Enden auf einen anderen Pin umstecken.
- **Kontextmenü (Rechtsklick)** für Eigenschaften von Bauteilen, Drähten (Farbe) und Beschriftungen.
- **Name und Aufgabe** des Versuchsaufbaus änderbar; **Öffnen …**, **Speichern unter …** (z. B. als Vorlage) und
  **Löschen** (Papierkorb). Ohne geöffnetes Projekt bleibt ein Versuchsaufbau im Speicher, bis man ihn speichert.
- „Pins live“ und die Bedienhilfe stehen einklappbar im Beschreibungsfeld; unter dem Aufbau bleibt nur die Prüfleiste.
- Taster **B1/B2** auf dem NUCLEO deutlicher gezeichnet, mit sichtbarem Drücken.
- Stifte CN7-4, CN10-16 und CN10-34 sind als zweite Anschlüsse von PD2, PB12 und PB0 nutzbar (vorher „unklar“);
  Hinweis zu A4/A5 (ab Werk PA11/PA12).
- Handbuch: Kapitel 5 „Versuchsaufbau“ überarbeitet, dazu diese Versionsgeschichte.

## 0.17.5 – 12.12.2026

- Handbuch für alle Nutzer (Ausgabe mit Musterlösungen, ohne die Lösung zur Markise) als OpenDocument-Text.
- Drähte enden sichtbar in den Löchern des Verteilers.
- Zwei Tests zeitlich fest gemacht (Wetterstation, Wassertank).

## 0.17.0 bis 0.17.4 – 12.12.2026

- **Eigener Aufbau** (heute Versuchsaufbau): Aufbau-Datei `*.elam`, NUCLEO mit allen Stiften, Prüfleiste, Pins live.
- Editor mit Bauteilbibliothek, Verdrahten, Drehen, Löschen, Rückgängig, „Pins in Sketch übernehmen“.
- Bauteile: Widerstand, LED, RGB-LED, Taster, Schiebeschalter, Poti, Verteiler, Steckbrett, Lichtsensor, TMP36,
  Reedkontakt, Summer, Servo SG90, Relais-Modul, 7-Segment-Anzeige, LED-Balken, 74HC595, PCF8574, LCD 1602 (I2C).
- Beschriftungen, Anzeige des Stromflusses, B1 und B2 der Platine bedienbar.

## 0.16.1 – 11.12.2026

- Erste Veröffentlichung auf Codeberg: Simulator für das NUCLEO-C031C6 mit Lernsituationen zu GPIO, Timer, PWM, ADC,
  UART, SPI, I2C und MQTT, Timing-Diagramm, Prozessoransicht (Pinout, Assembler, Codespeicher, Stack, Pipeline, Timer)
  und Handbuch zu den Lernsituationen.
