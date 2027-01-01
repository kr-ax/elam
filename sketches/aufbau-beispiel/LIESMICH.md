# Machinula – Beispiel „Versuchsaufbau“ (seit Version 0.17.0, bis 0.17.5 „Eigener Aufbau“)

PlatformIO-Projekt mit einer **Aufbau-Datei** `aufbau.machinula`: Bauteile und Drähte an den Pins des NUCLEO-C031C6.
Machinula findet jede `*.machinula`-Datei im geöffneten Ordner und zeigt sie oben in der Auswahl der Lernsituation in der Gruppe
**Versuchsaufbauten**; schneller geht es mit **Doppelklick auf `aufbau.machinula`** und **Im Machinula-Fenster öffnen**. Ändert man die Datei, zeichnet Machinula den Aufbau sofort neu.

## Bedienen (seit Version 0.17.1, Menüleiste seit 0.17.6)

- Über dem Aufbau liegt eine **Menüleiste mit Symbolen**; beim Überfahren erscheint eine kurze Beschreibung.
- **Stift = bearbeiten** (nur angehalten, Haken beendet): links die Bauteilbibliothek (einklappbar, Taste **B**) –
  Bauteil auf die Fläche ziehen. Klicken wählt aus, Ziehen verschiebt, **R** dreht, **Entf** löscht, **Strg+Z** nimmt
  zurück. **Verdrahten (W)**: Pin anklicken, mit Klicks Knickpunkte setzen, Ziel-Pin anklicken (Esc bricht ab).
  **Beschriftung (T)**: Text auf die Fläche setzen. Jede Änderung wird sofort in die Datei geschrieben.
- **Rechtsklick** auf ein Bauteil, einen Draht oder eine Beschriftung öffnet das Kontextmenü mit den Eigenschaften
  (Name, Widerstandswert, Farbe, I2C-Adresse …).
- **Draht ändern**: Draht anklicken – Knickpunkte (weiße Quadrate) ziehen, Doppelklick entfernt einen Knick; die blauen
  Punkte in der Mitte verschieben ein Teilstück rechtwinklig; die gelben Enden auf einen anderen Pin ziehen.
- **Zoom**: Strg + Mausrad oder Lupen; Ansicht verschieben mit mittlerer Maustaste oder (im Lauf) auf freier Fläche.
- **Name, Aufgabe, Löschen**: Etikett-Symbol in der Menüleiste oder Rechtsklick auf eine freie Stelle. Löschen fragt
  nach und verschiebt die Datei in den Papierkorb.
- Bauteile, deren Beine auf Löchern eines **Steckbretts** liegen, rasten ein und stecken dort (unsichtbare Drähte mit
  Farbe `keine`). Löcher a–e und f–j einer Spalte sind je verbunden, die Schienen + und − durchgehend.
- **Pins in Sketch übernehmen** trägt die Pinbelegung als Konstanten in `src/main.cpp` ein (Block zwischen
  `// ---------- Pins (von Machinula aus der Aufbau-Datei) ----------` und `// ---------- Ende Pins ----------`).
- **Stromfluss (Blitz)**: gelbe Punkte wandern in technischer Stromrichtung, je mehr Strom, desto schneller.
- Im Lauf: Taster gedrückt halten, Schalter/Reedkontakt anklicken. Mit dem Zeiger auf einem Bauteil erscheint sein Wert
  (Klick hält ihn fest); Poti und Sensoren dort am Regler oder mit − und + einstellen. Auf der Platine ist **B1** bedienbar (PC13 gegen GND, im Sketch `INPUT_PULLUP`), **B2** startet neu.
- Neue Datei: Befehl **Machinula: Neuen Versuchsaufbau anlegen** oder im Menü der Lernsituationen „＋ Neuen Versuchsaufbau
  anlegen …“; Machinula fragt nach dem Namen und bildet daraus den Dateinamen.

## Inhalt

| Datei | Zweck |
|---|---|
| `aufbau.machinula` | Aufbau: Poti P1, LED1 mit R1, LED2 mit R2, Taster S1, Verteiler |
| `src/main.cpp` | LED1 blinkt; solange S1 gedrückt ist, leuchtet LED2 per PWM, Helligkeit vom Poti |
| `platformio.ini`, `boards/` | wie in der Arbeitsvorlage Blinkly |

## Aufbau-Datei

Die Datei enthält seit Version 0.18.2 nur international übliche Zeichen (ASCII): Schlüssel `draehte`, Farben `gruen`, `weiss`, `tuerkis`; Umlaute in Titel, Aufgabe und Beschriftungen speichert Machinula als `\u00e4` usw. Ältere Dateien (`"drähte"`, `"grün"`) liest Machinula weiter und schreibt sie beim nächsten Speichern um.

Bis Version 0.36.1 hieß Machinula ELAM. Dateien mit der Endung `.elam` lassen sich weiter öffnen und bearbeiten, Endung und erster Schlüssel (`"elam"`) bleiben dabei erhalten.

```json
{
  "machinula": 2,
  "titel": "LEDs, Taster und Poti",
  "aufgabe": "Text oberhalb der Zeichnung",
  "bauteile": [
    { "id": "R1", "typ": "widerstand", "x": 760, "y": 404.6, "eig": { "ohm": 220 } },
    { "id": "LED1", "typ": "led", "x": 837.4, "y": 323, "eig": { "farbe": "rot" } }
  ],
  "draehte": [
    ["Platine:CN10-18", "R1:1", "gruen"],
    ["R1:2", "LED1:A", "gruen", [[850, 413.6]]]
  ],
  "texte": [
    { "text": "Ampel", "x": 700, "y": 80, "groesse": 20, "farbe": "#ffffff" }
  ]
}
```

- **Bauteile** (`typ`, Anschlüsse, Eigenschaften `eig`):
  `widerstand` (1, 2; `ohm`), `led` (A, K; `farbe` rot/grün/gelb/blau/weiß), `rgb-led` (R, G, B, K – gemeinsame
  Kathode), `taster` (1, 2; `prellt` true/false), `schalter` (1, 2, 3 – Mitte 2; `stellung` 0/1), `poti` (1, S, 2;
  `ohm`, `start` 0 … 100), `verteiler` (−, +; `laenge`).
  Seit 0.17.2: `steckbrett` (Löcher `a1` … `j30`, Schienen `o+1` … `o+30`, `o-…`, `u+…`, `u-…`), `ldr` (1, 2;
  `hell` 0 … 100), `tmp36` (+, U, −; `temperatur` in °C), `reed` (1, 2; `magnet` true/false), `summer` (+, −),
  `servo` (GND, V+, PWM – Servo SG90 an 5 V), `relais` (S, +, − – Relais-Modul an 5 V), `siebenseg` (a … g, dp, COM,
  COM2; `farbe`, `gemeinsam` kathode/anode), `ledbalken` (A1 … A10, K1 … K10).
  Seit 0.17.4: `hc595` (Schieberegister: Q0 … Q7, Q7S, DS, SHCP, STCP, OE, MR, VCC, GND), `pcf8574` (Portexpander:
  P0 … P7, A0 … A2, SDA, SCL, INT, VCC, GND – Adresse 0x20 + A2A1A0), `lcd1602` (I2C-Anzeige mit PCF8574-Modul: GND,
  VCC, SDA, SCL; `adresse` 0x27 oder 0x3F – im Sketch `LiquidCrystal_I2C`).
  Seit 0.22.0: `kondensator` (1, 2; `uf` Kapazität in µF), `tlc555` (GND, TRIG, OUT, RESET, CONT, THRES, DISCH, VDD),
  `dip8` (1 … 16; `stellung` 0 … 255), `endschalter` (COM, NO, NC; `betaetigt` true/false), `gabel`
  (Gabellichtschranke: VCC, GND, DO), `pir` (HC-SR501: VCC, OUT, GND; `halte` in s), `drehgeber` (KY-040: CLK, DT, SW,
  +, GND), `ultraschall` (HC-SR04P: VCC, Trig, Echo, GND; `abstand` in cm), `diode` (1N4148: A, K), `bc547` (C, B, E),
  `motor` (1, 2), `drv8833` (IN1 … IN4, OUT1 … OUT4, EEP, ULT, VCC, GND), `schrittmotor` (28BYJ-48 mit ULN2003:
  IN1 … IN4, −, +).
  Seit 0.23.0: `lm75` (Temperatursensor CJMCU-75: VCC, GND, SDA, SCL, OS; `temperatur` in °C, `adresse` 0x48 … 0x4F),
  `bh1750` (Lichtsensor GY-302: VCC, GND, SCL, SDA, ADDR; `lux` 0 … 100000), `ds3231` (Uhr ZS-042: 32K, SQW, SCL, SDA,
  VCC, GND; `startzeit` `pc`, `ungestellt` oder `JJJJ-MM-TTThh:mm:ss`, `temperatur` in °C), `at24c02` (EEPROM: A0 … A2,
  GND, SDA, SCL, WP, VCC – Adresse 0x50 + A2A1A0).
  Seit 0.24.0: `hc165` (Schieberegister für 8 Eingänge: PL, CP, CE, D0 … D7, DS, Q7, /Q7, VCC, GND), `mcp3008`
  (A/D-Wandler: CH0 … CH7, CLK, DOUT, DIN, CS, VREF, VDD, AGND, DGND), `hct125` (Pegelwandler 74HCT125: 1A … 4A,
  1Y … 4Y, 1OE … 4OE, VCC, GND), `max7219` (LED-Matrix 8×8, Modul FC-16: CLK, CS, DIN, GND, VCC, am Ausgang CLK2, CS2,
  DOUT, GND2, VCC2), `spule` (1, 2; `mh` Induktivität in mH, 0.1 … 100).
  `x`, `y` = linke obere Ecke, `drehung` 0/90/180/270.
- **Drähte**: `[von, nach, farbe, knickpunkte]`. Anschlüsse heißen `Bauteil:Pin`. An der Platine:
  Leistenpin (`Platine:CN10-23`), Arduino-Name (`Platine:D7`, `Platine:A0`), Port-Pin (`Platine:PB13`) oder
  `Platine:GND`, `Platine:3V3`, `Platine:5V`. Farben: schwarz, rot, grün, gelb, blau, orange, weiß, violett, pink,
  grau, braun, türkis oder `#rrggbb`; ohne Farbe wählt Machinula sie selbst; `keine` = nicht zeichnen (Bauteil steckt im
  Steckbrett). Knickpunkte sind optional.
- **Texte** (seit 0.17.3): Beschriftungen mit `text`, `x`, `y` (linker Rand, Grundlinie), `groesse`, `farbe`.
- I2C: SDA an PB9 (D14), PB7 oder PA10 (D2), SCL an PB8 (D15), PB6 oder PA9 (D8). LCD, LM75, BH1750 und DS3231
  haben Pull-ups auf dem Modul. Sind am Bus nur PCF8574 oder 24C02, gehören 4,7 kΩ nach 3V3 an SDA und SCL.
- Koordinaten: Zeichenfläche wie in Machinula, Platine links oben bei (110, 60). Fährt man mit der Maus über einen Stift,
  zeigt Machinula Port-Pin und Leistenpin.
- Gesperrt (🔒): PA2/PA3 (Konsole), PA13/PA14 (Debug). CN7-4, CN10-16 und CN10-34 sind
  laut UM2953 (Abb. 7) zweite Stifte für PD2, PB12 und PB0.

## Lizenz

Beispiel und Sketch: GNU GPL Version 3 oder später (siehe `LICENSE` im Hauptordner), Copyright (c) 2026 Alexander Kramer. Die Board-Datei steht unter der Apache License 2.0
(siehe `boards/LIESMICH.md`).
