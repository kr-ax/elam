# ELAM – Educational Lab for Automation and Microcontrollers

VS-Code-Erweiterung von Alexander Kramer (MIT-Lizenz, siehe `LICENSE.md`).

Zeigt ein virtuelles NUCLEO-C031C6 (LED LD4 an PA5) und führt die Firmware aus PlatformIO
(`firmware.elf`) oder aus der Arduino IDE (`<Sketch>.ino.elf`, „Kompilierte Binärdatei exportieren“) im Cortex-M0+-Emulator aus.

## Ansichten
Seit 0.19.0 (Apple HIG, drei Gruppen): oben links die **Lernsituation / Versuchsaufbau**, in der Mitte ▶ ❚❚ ⟲
(Start/Pause/Reset, nur ▶ hervorgehoben) mit dem **Tempo**, rechts der Zustand („● Läuft · 0,73 s“), die Taste
**Eigenes Programm ▾** (Menü: Eigenes Programm, **Musterlösung** mit Häkchen – nur wenn vorhanden –, „Anderes Programm
laden …“, „Automatisch suchen“) und **⤢ Fokus** (Beamermodus, auch Taste F, zurück mit Esc). Nach dem Bauen lädt ELAM
das Programm, startet es aber nicht („Neu geladen · ▶ Start drücken“). Links die Leiste
(einklappbar «): **Start** · die offene **Lernsituation** mit Namen · **Beobachten**: **Signale** (Timing-Diagramm),
**Pins**, **Timer**, **MQTT** (nur Wetterstation) · **Für Fortgeschrittene**: **Prozessor** (Assembler, Codespeicher,
Stack, Pipeline). Oben in jedem Bereich führt „‹ <Lernsituation>“
zurück. Seit 0.19.1 lädt die Taste **◫ ▾** in der Kopfleiste (eigenes Segment hinter dem Tempo) eine zweite Ansicht neben die
Lernsituation (geteilte Ansicht; Menü: Signale, Pins, Timer, MQTT nur bei der Wetterstation, Prozessor – Häkchen an der
offenen Ansicht). Seit 0.20.0 trägt die zweite Hälfte oben eine schmale Leiste mit ihrem Namen und **✕** (schließt sie).
**⇄** daneben erscheint nur bei offener Teilung und tauscht die Seiten (im schmalen Fenster oben und unten); Trennleiste
ziehbar. Die Konsole bleibt eingeklappt, bis man sie öffnet; Zustand, Zeit, Zyklen, PC und Datei stehen eingeklappt unter
„Details“. Seit 0.20.0 zeigt die Oberfläche möglichst wenig Text (Pin-Schilder nur mit Pin und Funktionswort, keine Erklärtexte in den
Zeichnungen, Timer-Zusatzangaben über das Kästchen „Details“); Erklärungen stehen im Handbuch. Gemerkt
werden der Unterpunkt im Prozessor und die eingeklappte Leiste; beim Öffnen erscheint immer die Startseite. Die Abschnitte unten nennen teils noch die früheren Namen (Sketch = Lernsituation,
Timing = Signale, Prozessor → Pinout = Pins, Prozessor → Timer = Timer).

- **Start**: erscheint bei jedem Öffnen. Maskottchen **Elam** mit Begrüßung, drei Schritten je Werkzeug (PlatformIO |
  Arduino IDE) und eingeklappten „Tipps für den Simulator“ (seit 0.19.1 ohne Strukturkarte, Themen-Knöpfe und „Los geht’s“).
- **Sketch**: Lernsituationen mit externen Bauteilen – der Aufbau außerhalb des Controllers (z. B. die LED an PA5);
  darunter Konsole und Zustand.
- **Versuchsaufbau** (seit 0.17.0, bis 0.17.5 „Eigener Aufbau“; Editor seit 0.17.1): Datei `*.elam` im Projektordner,
  erscheint als Gruppe „Versuchsaufbauten“ in der Lernsituations-Auswahl. NUCLEO mit allen Stiften, 19 Bauteile (Grundlagen, Steckbrett,
  Sensoren, Aktoren, Anzeigen, 74HC595/PCF8574/LCD 1602), Bibliothek zum Ziehen, Verdrahten, Beschriftungen,
  Prüfleiste, Pins live, Stromfluss, B1/B2 der Platine bedienbar. Befehl **ELAM: Neuen Versuchsaufbau anlegen**.
  Seit 0.17.6: Menüleiste mit Symbolen (Kurzbeschreibung beim Überfahren), Zoom (Strg + Mausrad), Bibliothek
  einklappbar, Drähte nachträglich ändern, Eigenschaften per Rechtsklick (seit 0.18.0 auch „Eigenschaften …“ in der
  Leiste am Bauteil), Name vergeben, Versuchsaufbau löschen;
  Bedienhilfe und Pins live einklappbar im Beschreibungsfeld.
- **Prozessor → Pinout** (seit 0.15.0 im Bereich Prozessor, vorher unter Sketch): der STM32C031C6 im Gehäuse LQFP48 mit allen 48 Pins (Pinbelegung nach Datenblatt DS13867).
  Die 45 GPIO-Pins sind nach Zustand gefärbt (Ausgang HIGH/LOW, Eingang, Alternativfunktion, Analog/unbenutzt);
  ein Klick zeigt Pinnummer, Modus, Pegel, Pull, Alternativfunktion mit Namen, Zusatzfunktionen und Hinweise
  (z. B. PA13/PA14 = SWD, PF2 = NRST). Die Port-Takte (RCC) und die vom Aufbau genutzten Pins sind markiert.
  Alternativfunktionen: Timer-Ausgänge (PWM, TIM1/3/14/16/17 Kanal 1–4) treiben ihren Pin im AF-Modus (seit 0.9.0);
  seit 0.13.0 auch Timer-Eingänge (Input Capture), USART1 (TX-Signal, RX-Abtastung), SPI1 (SCK/MOSI, MISO) und
  I2C1 (SCL/SDA, Open-Drain). Übrige Alternativfunktionen (z. B. USART2-Pins) haben keine Pinwirkung.
- **Erklärungen auf Wunsch** (seit 0.14.2): Längere Hinweistexte (Debug-Leiste, Codespeicher, Stack, Pipeline, Timer,
    Timing) stehen hinter einem **ⓘ**; die Timer-Karten „Was der Timer gerade rechnet“, „So läuft ein Durchgang ab“ und
    „Formeln und Rechenweg“ sind eingeklappt. Geöffnetes bleibt gemerkt.
- **Timing** (eigener Bereich seit 0.14.0, darunter die Konsole) – **Timing-Diagramm**: Pegelverlauf der genutzten Pins (zyklengenau). Zeitfenster 10 µs … 60 s; Pins im AF-Modus
    tragen den Namen der Funktion (z. B. „PB8 · I2C1_SCL“). **Aktive Zeile** (seit 0.14.2): Klick auf eine Zeile markiert sie blau;
    „Letzte Flanke“ sowie ◀/▶ (vorherige/nächste Flanke) suchen dann nur auf diesem Pin, ohne aktive Zeile sucht
    „Letzte Flanke“ auf allen Pins. **Cursor** (seit 0.14.2): Klick ins Diagramm setzt eine orange Zeitmarke und macht
    die Zeile aktiv; „Letzte Flanke“ springt dann zur letzten Flanke vor dem Cursor, ◀/▶ gehen von dort aus
    (Klick auf den Cursor oder „Live“ löscht ihn). Bussignale mit „Letzte Flanke“ suchen: SPI 10–50 µs, I2C 100–500 µs,
    UART 2–20 ms. Haken **„Bytes anzeigen“** (seit 0.13.11, I2C seit 0.13.12): unter UART-, SPI- und I2C-Leitungen die Bytes
    mit Bitfeldern und Wert (UART Start-/Stoppbit, I2C Start/Stopp, Adresse mit R/W, ACK grün/NACK rot). Die Konsole (USART2) hat kein Pinsignal und wird ausgeblendet.
  - **Schrittmotor mit H-Brücke (GPIO)** (seit 0.11.0): bipolarer Schrittmotor (Spulen A/B, Rotor = Dauermagnet,
    4 Vollschritte je Umdrehung) an einem Treiber wie L298N: IN1 PB3 (D3), IN2 PB4 (D5) → H-Brücke A,
    IN3 PB5 (D6), IN4 PB0 (D10) → H-Brücke B. Gezeichnet: Pin-Schilder mit Pegel, zwei H-Brücken mit je vier
    MOSFET-Symbolen (unterer Transistor mit invertiertem Eingang), Stromweg mit Pfeilen, Stator mit N/S je
    Stromrichtung, Rotor, Schrittzähler, Vollschritt-Folge. Rotor 90° in 10 ms; schnellere Schritte → Schrittverlust.
    Knopf **„Nächster Schritt“** (seit 0.12.1): läuft bis zur nächsten Änderung der Spulenströme, hält 12 ms danach an.
  - **Codeschloss mit Matrixtastatur (GPIO)** (seit 0.13.0): 4×4-Folientastatur (Parallax #27899), Zeilen PC7/PA9/
    PA15/PB5 (D9–D6, Pull-up), Spalten PB4/PB10/PB3/PA10 (D5–D2), LED grün PB0, LED rot PA7, Türöffner PA6.
    Tasten mit der Maus drücken; Matrix mit abgefragter Spalte und Stromweg, Schaltschranktür; Checkbox
    **„Tasten prellen“**. Funktioniert mit `Keypad.h` (Spalten wechseln zwischen Ausgang LOW und Eingang).
  - **Bahnübergang mit Zug (Timer + GPIO)**: Ein Zug fährt immer in festen Abständen (30/35/45/60 s) durch.
    Blinklicht (PA1/PA6), Schranke (PA11), Gleiskontakte (PA7/PA0) und Endlagen (PA4/PB1) sind unabhängige
    Teilaufgaben. Nach jeder Zugfahrt zeigt eine Ergebniskarte je Prüfung ✔/✘ mit Grund und Messwert;
    nicht benutzte Teile sind grau. Autos warten vor dem Übergang (Wartezeit wird summiert). Zug, Kontakte und
    Schranke rechnet der Simulator zyklengenau (Pause, Zeitlupe und Einzelschritt gelten auch für den Zug).
    Die aufklappbare **Beschreibung** unter der Zeichnung nennt Ein-/Ausgänge und Zeitverhalten der Anlage.
    Mit aktiver Szene werden auch Abfrageschleifen wie `while (digitalRead(PA7) == LOW)` übersprungen
    (zyklengenau gleiches Ergebnis, ca. 10× schneller als Echtzeit statt 0,2×).
  - **Drehzahlmessung mit Capture-Compare (Timer)** (seit 0.13.0): Lochscheibe (1 Loch) mit Gabellichtschranke
    Omron EE-SX672 an PB4 (D5, TIM3_CH1). Drehzahl per Schieber; Vorder- und Seitenansicht der Lichtschranke,
    Signal mit Erfassungen, Zählerbalken CNT mit CCR1 alt/neu, Rechnung Δ → T → n. `HardwareTimer::setMode(…,
    TIMER_INPUT_CAPTURE_RISING, PB4)` und `getCaptureCompare()` funktionieren.
  - **Musterlösung** (seit 0.12.0; seit 0.19.0 Menüpunkt mit Häkchen unter **Eigenes Programm ▾**): lädt die
    eingebaute Lösung des Szenarios (`loesungen/<Szenario-ID>.elf`, Quellen `sketches/loesungen/loesung_*.cpp`) –
    ohne eigene firmware.elf, mit allen Debug-Bereichen; gestartet wird mit ▶. Szenariowechsel oder „Eigenes Programm“:
    Lösung stoppt, die eigene Firmware wird geladen (nicht gestartet). Eigene Firmware neu gebaut: Lösung endet.
  - Menügruppe **PWM** (seit 0.11.0): Servomotor, Schranke mit Servo, Förderband.
  - **Servomotor (PWM)** (seit 0.11.0): Modellbau-Servo an PC7 (D9, TIM3_CH2), 0,5 ms = 0°, 1,5 ms = 90°, 2,5 ms = 180°.
    Außenansicht (Hebel, Skala, Soll/Ist), Innenansicht (Motor, Getriebe 1 : 12 vereinfacht, Potentiometer,
    Regelelektronik Soll − Ist → Motor), Funktionsweise (Pulsfolge, Skala Pulsbreite → Winkel, Merktabelle mit
    Tastgrad und analogWrite-Wert bei 16 Bit). Regelung: höchstens 600°/s, kurz vor dem Ziel langsamer;
    ohne erkannte Pulse (60 ms) kraftlos; Pulse < 0,3 ms / > 2,7 ms (z. B. 1 kHz) werden nicht erkannt.
  - **Schranke mit Servo (PWM)** (seit 0.9.0): nur ein Schrankenbaum an einem Modellbau-Servo an PC7 (D9, TIM3_CH2):
    50 Hz, Puls 1,0 ms = oben, 2,0 ms = unten, 90° in 1 s. Angezeigt werden Winkel, gemessene Pulsbreite, Periode
    und Sollwinkel. Funktioniert mit `analogWriteFrequency(50)`, `analogWriteResolution(16)`, `analogWrite(D9, …)`.
  - **Flaschen-Förderband (PWM)** (seit 0.9.0): Motor an PB4 (D5, TIM3_CH1), Lampe PA6, vier Taster gegen GND
    (Start, Stop, schneller, langsamer). Das Band folgt dem Mittelwert der PWM träge; zu ruckartiges Anfahren oder
    Bremsen (oder zu langsame PWM) kippt die Flaschen. Mini-Oszilloskop mit gemessenem Tastgrad und Frequenz,
    Tempo- und Beschleunigungsanzeige, laufende Prüfliste (Start, Stop, Lampe, PWM, Geschwindigkeiten,
    Sanftanlauf ★, Sanftauslauf ★).
  - PWM-Signale erscheinen zyklengenau im **Timing-Diagramm**.
  - **Wassertank mit Füllstandssensor (ADC)** (seit 0.10.0): Sensor an PA0 (A0, ADC_IN0; 0 V = leer, 3,3 V = voll),
    Pumpe an PA6 (D12, 5 %/s), Abfluss mit Schieber (0 … 3 %/s), Überlauf bei 100 %.
  - **Dämmerungsschalter (ADC)** (seit 0.10.0): Lichtsensor an PA0 (0 V = dunkel, 3,3 V = hell, ± 1 % Rauschen),
    Straßenlampe an PA6; Helligkeit von Hand (Schieber) oder als Tageslauf (1 Tag = 60 s).
  - Beide ADC-Szenen zeigen eine **ADC-Lupe** mit den Begriffen der Formelsammlung: U_e auf der Skala 0 … U_VCC,
    die benachbarten Stufen (Breite U_LSB), n, 2^n Stufen, Rohwandelwert x dezimal und als Bitmuster und die Formel
    x = U_e / U_VCC · (2^n − 1) mit eingesetzten Zahlen. Funktioniert mit `analogRead`, `analogReadResolution`.
    Unter **Pinout** sind Pins, die der ADC wandelt, als „Analog · A/D-Wandler ADC_INx“ markiert.
  - **Zutritt mit RFID-Karte (UART)** (seit 0.13.0): RFID-Leser ID-12LA (9600 Baud, Rahmen STX · 10 Zeichen ·
    Prüfsumme · CR LF · ETX) an PB7 (D0, USART1_RX), LEDs und Türöffner wie beim Codeschloss; Karten anklicken.
    **Busmonitor** mit allen Bytes des Rahmens und Lupe auf ein Byte (Startbit, D0 … D7, Stoppbit).
  - **Meldeleuchten mit Schieberegister (SPI)** (seit 0.13.0): 74HC595 an SPI1 (SCK PA5, MOSI PA7) und RCLK PB0,
    acht Meldeleuchten, zwei Taster. Schieberegister und Ausgangsregister getrennt dargestellt; Busmonitor SCK/SER/RCLK.
  - **Ampel über I2C-Portexpander (I2C)** (seit 0.13.0): PCF8574 (Adresse 0x20) an I2C1 (SDA PB9, SCL PB8),
    Ampel an P0–P2 (leuchtet bei 0), Taster an P7. Busmonitor SCL/SDA mit START, Adresse, ACK/NACK, Daten, STOP.
  - Die Bus-Szenen haben eine Checkbox **„Nach jedem Telegramm anhalten“**.
  - **Wetterstation mit MQTT (UART + WLAN-Modul)** (seit 0.16.0, Gruppe MQTT): TMP36 (PA0), Lichtsensor (PA1),
    Anemometer (PC7) und Regenwippe (PA10); WLAN-Modul ESP-01S mit ESP-AT-Firmware an USART1 (PB6/PB7, 115200 Baud),
    simulierter Broker (192.168.1.10:1883) und zwei Clients (Anzeige im Haus, App). QoS 0/1/2, Retain, Abonnieren,
    Last Will („WLAN-Modul stromlos machen“). Im Sketch: `Uart Serial1(PB7, PB6);` (STM32duino-Kern 3.x).
- **MQTT** (seit 0.16.0) mit den Unterpunkten Ablauf · Pakete · Broker · AT-Befehle: Sequenzdiagramm aller MQTT-Pakete,
  jedes Paket Byte für Byte zerlegt (Fixed Header, Variable Header, Payload), Clients/Abonnements/Retain des Brokers und
  die AT-Zeilen zwischen Controller und WLAN-Modul.
- **Prozessor** mit den Unterpunkten Pinout · Assembler · Codespeicher · Stack · Pipeline · Timer (Debug-Modus, Einzelschritt und
  Schritt über stehen über den Unterpunkten):
  - **Assembler**: Disassembly mit Funktionsnamen, Register mit Änderungsmarkierung, Haltepunkte.
    Ein Haltepunkt bleibt auch auf der gelben PC-Zeile sichtbar (roter Punkt und Rahmen); darunter steht die Liste aller Haltepunkte.
  - **Pipeline** (Lehrbuchmodell): oben das Mehrtaktdiagramm, darunter das Schaltbild mit Auswahl **Einfach** (seit 0.14.0:
    fünf Stufen nebeneinander, PC, Programmspeicher, Befehlsdekoder, Registerdatei, ALU, Datenspeicher, Zurückschreiben)
    oder **Ausführlich** (mit Multiplexern, Pipeline-Registern und allen Forwarding-Pfaden). Gelb = aktiver Weg im Takt,
    grün = Forwarding, rot = Sprung/verworfen. Darunter Stufenübersicht, Datenhazards mit Stall oder Forwarding (umschaltbar), Sprung-Flush.
    Die Registerdatei zeigt den Stand nach WB; Werte, die schon berechnet, aber noch nicht zurückgeschrieben sind, stehen als „→ Wert“ daneben
    (z. B. der SP nach einem push). Der echte Cortex-M0+ hat nur 2 Stufen; das Modell ändert das Simulationsergebnis nie.
  - **Codespeicher** (öffnet mit dem Flash): Hexdump (256 Byte, Little Endian) für Flash und SRAM mit Sprungzielen (SRAM, Flash, SP, PC, Adresse),
    Markierung von SP/PC, Änderungen und Variablen/Funktionen aus dem ELF; Variablentabelle mit aktuellem Wert.
    Peripherie-Register werden bewusst nicht gelesen (Lesen kann Zustand ändern).
  - **Stack**: Stackinhalt vom Stack-Anfang bis zum SP mit Deutung (Rücksprungadressen, Zeiger, Ausnahme-Frames),
    RAM-Balken, freier Platz bis zu den Variablen, Überlaufwarnung und eine aus dem Stack geschätzte Aufrufkette.
  - **Timer**: Blockschaltbild eines Hardware-Timers (TIM1, TIM3, TIM14, TIM16, TIM17) mit Live-Werten: Timertakt,
    CEN-Schalter, Vorteiler als Zähler, CNT, ARR, Vergleicher, Update-Flag UIF, Interrupt-Freigabe UIE, NVIC und
    Interrupt-Handler; Zeitlupe bis 0,00001×; Rechner Periodendauer bzw. Frequenz → PSC und ARR mit Formeln.

## Entwickeln / ausprobieren
```powershell
# im Wurzelordner m0plus-core
npm install
cd packages\vscode-extension
npm run build
code .          # dann F5 → „Erweiterung starten"
```
Im neuen VS-Code-Fenster (Extension Development Host) euer PlatformIO-Projekt öffnen,
bauen, dann `Strg+Umschalt+P` → **ELAM: Simulator öffnen** → **▶** (oder Doppelklick auf eine `.elam`-Datei und
„Im ELAM-Fenster öffnen“).

## Installieren (VSIX)
```powershell
npm run package         # erzeugt eine VSIX; ausgeliefert als elam-<Version>.vsix
code --install-extension elam-0.13.12.vsix
```

## Einstellungen
`m0plus.elfPath`, `m0plus.clockHz` (48 MHz), `m0plus.autoReload` (neu laden nach Build).

## Marken

STM32, STM32duino und NUCLEO sind Marken bzw. Projekte von STMicroelectronics; Arm und Cortex sind Marken von Arm Limited.
ELAM ist kein Produkt von STMicroelectronics und steht in keiner Verbindung zu ST.
