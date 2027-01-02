# 5 Versuchsaufbau

Im **Versuchsaufbau** steckst du selbst eine Schaltung zusammen: Bauteile aus einer Bibliothek kommen auf die Zeichenfläche, Drähte verbinden sie mit den Stiften des NUCLEO-C031C6. Machinula rechnet die Schaltung und zeigt im Lauf, was dein Programm bewirkt.

Jeder Versuchsaufbau steht in einer Datei mit der Endung **.machinula**. Machinula findet jede solche Datei im Projektordner und zeigt sie in der Auswahl oben in der Gruppe **Versuchsaufbauten**. Ältere Dateien mit der Endung `.elam` funktionieren genauso (Abschnitt 2.11). Bis Version 0.17.5 hieß der Versuchsaufbau „Eigener Aufbau“.

Am schnellsten öffnest du einen Versuchsaufbau mit einem **Doppelklick auf die .machinula-Datei** im Explorer von VS Code. Im Tab der Datei erscheint eine kleine Karte: „Wie möchtest du den Versuchsaufbau öffnen?“ Mit **Im Machinula-Fenster öffnen** öffnet sich Machinula (oder kommt nach vorn) und wählt den Aufbau; der Tab schließt sich danach. **Als Text bearbeiten** zeigt die Datei im Texteditor. Liegt die Datei außerhalb des Projektordners, fragt Machinula, ob es sie ins Projekt kopieren oder nur öffnen soll.

## 5.1 Ein Beispiel ausprobieren

Im Repository liegen sieben fertige Beispiele:

| Ordner | Inhalt |
|---|---|
| `sketches/aufbau-beispiel` | Zwei LEDs mit Vorwiderstand, ein Taster und ein Poti. LED1 blinkt. Solange S1 gedrückt ist, leuchtet LED2; ihre Helligkeit stellt das Poti ein. |
| `sketches/aufbau-lcd` | Temperatursensor TMP36 und LCD 1602 mit I2C-Modul. Das LCD zeigt die Temperatur, B1 auf dem NUCLEO schaltet die Hintergrundbeleuchtung. |
| `sketches/aufbau-555` | Der Timer TLC555 erzeugt einen Takt. Der Sketch misst ihn mit pulseIn und gibt Frequenz und Tastgrad auf der Konsole aus. |
| `sketches/aufbau-aktoren` | Das Poti stellt Drehzahl und Drehrichtung eines Motors am DRV8833 ein. Ein Schrittmotor zeigt den Wert als Zeiger, ein BC547 schaltet eine LED. |
| `sketches/aufbau-datenlogger` | Alle 10 s speichert der Controller Uhrzeit und Temperatur im EEPROM. Uhr, Sensor, EEPROM und LCD hängen an einem I2C-Bus (Kapitel 5.10). |
| `sketches/aufbau-matrix` | Ein Poti am A/D-Wandler MCP3008 steuert eine LED-Matrix. DIP-Schalter wählen Ansicht und Helligkeit (Kapitel 5.11). |
| `sketches/aufbau-wlan` | Das WLAN-Modul ESP32-C3 sendet die Temperatur über MQTT und schaltet eine LED, auf Wunsch im echten Netz (Kapitel 5.13). |

1. Den Beispielordner in VS Code öffnen und bauen (✓).
2. Doppelklick auf aufbau.machinula und **Im Machinula-Fenster öffnen** – oder Machinula öffnen und oben **Versuchsaufbau: …** wählen.
3. **► Start** drücken. Taster gedrückt halten, auf Poti oder Sensor zeigen und den Wert am Regler einstellen.

![Das Beispiel „LEDs, Taster und Poti“ im Lauf](../bilder/de/5.1-1.webp){w=98}

::: legende
1. **Menüleiste** über dem Aufbau (Kapitel 5.3).
2. **B1** auf der Platine ist bedienbar (PC13 gegen GND, im Sketch INPUT_PULLUP). Solange du die Maustaste hältst, ist der Taster gedrückt. B2 daneben startet den Controller neu.
3. **Ein Bauteil** aus der Bibliothek, hier LED2. Sie leuchtet so hell, wie es der Strom ergibt.
4. **Beschriftung an jedem Stift:** außen und – seit Version 0.18.2 – auch an den inneren Reihen der Morpho-Leisten CN7/CN10 (hier PB4).
5. **LD4 (USER)** auf der Platine leuchtet, wenn PA5 (D13) HIGH ist.
6. **Die Wertanzeige** am Poti. Sie erscheint, wenn du auf das Bauteil zeigst (siehe unten).
7. **Prüfung des Aufbaus:** Hinweise, Warnungen und Fehler, jeweils mit „So behebst du es“ (Kapitel 5.6).
:::

### Werte ablesen und einstellen

Auf der Fläche steht an jedem Bauteil nur sein kurzer Name. Zeigst du auf ein Bauteil, erscheint die Wertanzeige. Sie nennt den Wert, den Typ und bei I2C-Bausteinen die Adresse. Hat ein Bauteil keinen eigenen Wert, steht dort der Strom.

![Die Wertanzeige am Temperatursensor LM75](../bilder/de/5.1-2.webp){w=56}

::: legende
1. Der aktuelle Wert. Ein Klick darauf hält die Anzeige fest: Der Rand wird blau. Ein zweiter Klick löst sie wieder.
2. Name, Typ und I2C-Adresse.
3. Beschreibung des Bauteils öffnen (Kapitel 5.2).
4. Wert um einen Schritt verkleinern. Gedrückt halten wiederholt den Schritt.
5. Regler für den ganzen Bereich. Ist er ausgewählt, geht es auch mit den Pfeiltasten.
6. Wert um einen Schritt vergrößern.
:::

- Mit Regler: Poti, Lichtsensoren, Temperatursensoren und Ultraschallsensor. Der Drehgeber hat zwei Pfeile, jeder Klick dreht um eine Raste.
- Ein Klick auf eines dieser Bauteile hält die Anzeige ebenfalls fest. Es können mehrere Anzeigen offen bleiben, zum Beispiel an der Uhr und am Temperatursensor.
- Du kannst auch auf dem Bauteil nach oben oder unten ziehen. Mausrad und Touchpad gehen ebenfalls, beides ist nicht nötig.

### Pegelfarben

Im Lauf zeigt jede Leitung ihren Pegel: orange = HIGH, blau = LOW, violett = Spannung dazwischen (analog), grau gestrichelt = offen (nirgends angeschlossen). Eine PWM-Leitung ist gestrichelt. Damit du den Pegel auch ohne Farben erkennst, nennt ein Hinweis beim Überfahren einer Leitung den Pegel, den Pin, die Spannung und den Strom; **Pins live** (unten) zeigt dasselbe als Tabelle. Bei einem Kurzschluss steht ⚡ am Stift. Die Zeichenfläche folgt dem Farbschema von VS Code (hell oder dunkel).

### Aufgabe und Pins live

In der Zeile unter dem Aufbau stehen die Prüfung des Aufbaus (Kapitel 5.6), die Konsole, die **Beschreibung** (Aufgabe, Ein- und Ausgänge) und **Pins live** (Modus, Wert und Strom jedes benutzten Pins). Ein Klick klappt sie auf. Machinula merkt sich, welche Felder offen sind. Die Bedienung steht in Kapitel 5.3 und 5.4. Beim Öffnen passt Machinula den ganzen Aufbau ins Fenster ein.

![Pins live (aufgeklappt)](../bilder/de/5.1-3.webp){w=98}

## 5.2 Die Bauteilbibliothek

In der Bibliothek stehen 51 Bauteile in sieben Gruppen. Jedes Bauteil ist in Anhang E beschrieben.

![Die Bauteilbibliothek. Im Fenster ist sie schmaler, dort scrollst du.](../bilder/de/5.2-1.webp){w=72}

Tabelle: Bauteile im Versuchsaufbau

| Gruppe | Bauteil | Anschlüsse | Einstellungen |
|---|---|---|---|
| **Grundlagen** | Widerstand | 1, 2 | Widerstandswert |
| **Grundlagen** | LED, RGB-LED | A, K (RGB: R, G, B, K) | Farbe |
| **Grundlagen** | Taster | 1, 2 | prellt ja/nein |
| **Grundlagen** | Schiebeschalter | 1, 2, 3 (Mitte 2) | Start-Stellung |
| **Grundlagen** | DIP-Schalter 8-fach | 1 … 16 (Schalter n: n und 17 − n) | Start-Stellung 0 … 255 |
| **Grundlagen** | Poti | 1, S, 2 | Widerstand, Start-Stellung |
| **Grundlagen** | Drehgeber KY-040 | CLK, DT, SW, +, GND | – |
| **Grundlagen** | Matrixtastatur 4×4 | R1 … R4, C1 … C4 | prellt ja/nein |
| **Grundlagen** | Kondensator | 1, 2 (ab 1 µF: 1 = +) | Kapazität |
| **Grundlagen** | Spule | 1, 2 | Induktivität 100 µH … 100 mH |
| **Grundlagen** | Diode 1N4148 | A, K (Ring = K) | – |
| **Grundlagen** | Transistor BC547 | C, B, E | – |
| **Versorgung** | Verteiler | −, + | Länge |
| **Versorgung** | Steckbrett | Löcher a1 … j30, Schienen | – |
| **Sensoren** | Lichtsensor (LDR) | 1, 2 | Helligkeit am Start |
| **Sensoren** | Lichtsensor BH1750 (I2C) | VCC, GND, SCL, SDA, ADDR | Helligkeit am Start |
| **Sensoren** | Temperatursensor TMP36 | +, U, − | Temperatur am Start |
| **Sensoren** | Temperaturwiderstand NTC 10 kΩ | 1, 2 | Temperatur am Start |
| **Sensoren** | Temperatursensor LM75 (I2C) | VCC, GND, SDA, SCL, OS | Temperatur am Start, Adresse 0x48 … 0x4F |
| **Sensoren** | Reedkontakt | 1, 2 | Magnet am Start |
| **Sensoren** | Endschalter | COM, NO, NC | am Start betätigt |
| **Sensoren** | Gabellichtschranke | VCC, GND, DO | – |
| **Sensoren** | Bewegungsmelder HC-SR501 | VCC, OUT, GND | Haltezeit |
| **Sensoren** | Ultraschallsensor HC-SR04P | VCC, Trig, Echo, GND | Abstand am Start |
| **Sensoren** | RFID-Leser ID-12LA (UART) | VCC, GND, RES, FORM, D0, D1, TIR, READ, CP, ANT1, ANT2 | – |
| **Aktoren** | Summer | +, − | – |
| **Aktoren** | Servo SG90 | GND, V+, PWM | – |
| **Aktoren** | Relais-Modul | S, +, − | – |
| **Aktoren** | Kleinmotor | 1, 2 (+ an 1 = rechts herum) | – |
| **Aktoren** | Motortreiber DRV8833 | IN1 … IN4, OUT1 … OUT4, EEP, ULT, VCC, GND | – |
| **Aktoren** | Schrittmotor 28BYJ-48 mit ULN2003 | IN1 … IN4, −, + | – |
| **Anzeigen** | 7-Segment-Anzeige | a … g, dp, COM | Farbe, gemeinsame Kathode/Anode |
| **Anzeigen** | LED-Balken | A1 … A10, K1 … K10 | – |
| **Anzeigen** | LED-Matrix 8×8 (MAX7219) | DIN, CLK, CS, VCC, GND, DOUT | – |
| **Logik** | NAND 74HC00, UND 74HC08, ODER 74HC32, EXOR 74HC86 | 1A … 4A, 1B … 4B, 1Y … 4Y, VCC, GND | – |
| **Logik** | Schmitt-Trigger 74HC14 | 1A … 6A, 1Y … 6Y, VCC, GND | – |
| **Logik** | D-Flipflop 74HC74 | 1D, 1CP, /1RD, /1SD, 1Q, /1Q, 2D …, VCC, GND | – |
| **Bausteine** | Timer TLC555 | GND, TRIG, OUT, RESET, CONT, THRES, DISCH, VDD | – |
| **Bausteine** | Schieberegister 74HC595 | Q0 … Q7, Q7S, DS, SHCP, STCP, OE, MR, VCC, GND | – |
| **Bausteine** | Portexpander PCF8574 | P0 … P7, A0 … A2, SDA, SCL, INT, VCC, GND | – |
| **Bausteine** | Schieberegister 74HC165 | PL, CP, CE, D0 … D7, DS, Q7, /Q7, VCC, GND | – |
| **Bausteine** | A/D-Wandler MCP3008 (SPI) | CH0 … CH7, CLK, DOUT, DIN, CS, VREF, VDD, AGND, DGND | – |
| **Bausteine** | Pegelwandler 74HCT125 | 1A … 4A, 1Y … 4Y, 1OE … 4OE, VCC, GND | – |
| **Bausteine** | LCD 1602 (I2C-Modul) | GND, VCC, SDA, SCL | Adresse 0x27 / 0x3F |
| **Bausteine** | Echtzeituhr DS3231 (I2C) | 32K, SQW, SCL, SDA, VCC, GND | Startzeit, Temperatur |
| **Bausteine** | EEPROM 24C02 (I2C) | A0 … A2, GND, SDA, SCL, WP, VCC | – |
| **Bausteine** | WLAN-Modul ESP32-C3 (UART) | 5V, GND, 3V3, 0 … 10, 20, 21 | – |

Tabelle: So rechnet Machinula

| Bauteil | Verhalten im Simulator |
|---|---|
| **Port-Pin** | Ausgang: 3,3 V bzw. 0 V über 40 Ω. Eingang mit Pull-up/Pull-down: 40 kΩ. Über 25 mA meldet Machinula „überlastet“. Eingang: bis 0,99 V sicher LOW, ab 2,31 V sicher HIGH (Kapitel 5.9). |
| **LED** | Durchlassspannung rot 1,9 V, gelb 2,0 V, grün 2,1 V, blau/weiß 2,9 V. Über 20 mA kommt eine Warnung. |
| **Lichtsensor** | 1 MΩ (dunkel) bis 1 kΩ (hell). Mit 10 kΩ nach GND entsteht ein Spannungsteiler. |
| **TMP36** | U = 0,5 V + 10 mV/°C, wenn + an Versorgung und − an GND liegen. |
| **Servo SG90** | Winkel aus der Pulsbreite wie bei `Servo.write`: 0,544 ms = 0°, 2,4 ms = 180°. Braucht 5 V. |
| **Relais-Modul** | zieht an, wenn S gegenüber − über 1,5 V liegt. Braucht 5 V an +. |
| **Summer** | zeigt die Tonfrequenz, z. B. mit `tone(pin, 1000)`. |
| **Kondensator** | lädt und entlädt sich über die Widerstände im Aufbau (τ = R · C). |
| **Spule** | mit Wicklungswiderstand, Kernverlusten und Eigenkapazität, Werte der Reihe Bourns RLB1014. |
| **TLC555** | Schwellen ⅓ und ⅔ VDD. Die Betriebsart ergibt sich aus der Verdrahtung. |
| **DIP-Schalter, Endschalter** | schalten sauber. Echte Schalter prellen. |
| **Licht­schranke** | unterbrochen = HIGH, frei = LOW. Bei manchen echten Modulen ist es umgekehrt. |
| **HC-SR501** | OUT bleibt nach einer Bewegung für die Haltezeit HIGH. Ohne Einschaltzeit (echt etwa 1 min) und ohne Sperrzeit. Braucht 5 V. |
| **KY-040** | eine Raste = eine volle Folge an CLK und DT in 8 ms, ohne Prellen. |
| **HC-SR04P** | Echo-Puls 58,3 µs je cm. Ohne Streuung und immer mit Echo. |
| **1N4148** | Durchlassspannung 0,7 V. Über 200 mA kommt eine Warnung. |
| **BC547** | Basis-Emitter-Spannung 0,7 V, Stromverstärkung 200, eingeschaltet etwa 0,1 V zwischen C und E. Über 100 mA kommt eine Warnung. |
| **Kleinmotor** | 7,5 Ω und Gegenspannung, bei 5 V etwa 6900 1/min mit Flügel. Spannungsspitzen beim Abschalten rechnet Machinula nicht. |
| **DRV8833** | IN1 HIGH: rechts, IN2 HIGH: links, beide LOW: Leerlauf, beide HIGH: bremsen. Braucht mindestens 2,7 V. |
| **28BYJ-48** | 4096 Halbschritte je Umdrehung. Aus dem Stand bis etwa 600 Schritte je Sekunde, sonst gehen Schritte verloren. Braucht 5 V. |
| **74HC595** | übernimmt bei steigender Flanke an SHCP das Bit an DS, bei steigender Flanke an STCP gehen alle Bits an Q0 … Q7. |
| **PCF8574** | Adresse 0x20 + A2A1A0. 0 zieht kräftig nach GND, 1 ist ein schwacher Pull-up (quasi-bidirektional). |
| **LCD 1602** | I2C-Modul mit PCF8574 und Pull-ups, wie es die Bibliothek `LiquidCrystal_I2C` erwartet. |
| **LM75** | misst alle 100 ms in Schritten von 0,5 °C. Jeder Zugriff bricht die laufende Messung ab. |
| **BH1750** | Rohwert = Beleuchtungsstärke in lx · 1,2. Eine Messung dauert 120 ms, über 54 612 lx bleibt der Rohwert bei 65 535. |
| **DS3231** | läuft mit der Simulationszeit, in der Pause steht die Uhr. Reset verstellt sie nicht. |
| **24C02** | 256 Bytes, Seiten zu 8 Bytes. Nach dem Schreiben antwortet der Baustein 5 ms lang nicht. |
| **74HC165** | übernimmt D0 … D7, solange PL LOW ist. Danach schiebt jede steigende Flanke an CP. Q7 ist immer aktiv. |
| **MCP3008** | 10 Bit gegen VREF. Unter 4,5 V Versorgung warnt Machinula ab 1,35 MHz Takt, die Werte bleiben richtig. |
| **74HCT125** | erkennt HIGH ab 2 V und gibt 5 V aus. Braucht 5 V. |
| **MAX7219** | erkennt HIGH erst ab 3,5 V. Direkt an 3,3-V-Pins bleibt die Matrix dunkel. Braucht 5 V und bis etwa 330 mA. |
| **Matrixtastatur** | verbindet je Taste eine Zeile mit einer Spalte. Prellt auf Wunsch etwa 5 ms lang. |
| **NTC** | 10 kΩ bei 25 °C, 32,6 kΩ bei 0 °C, 0,68 kΩ bei 100 °C, nach der Formel im Datenblatt. |
| **RFID-Leser ID-12LA** | sendet die Kartennummer einmal je Karte mit 9600 Baud. Braucht RES an VCC und FORM an GND. |
| **74HC00, 08, 32, 86** | schalten bei der halben Versorgungsspannung und ohne Laufzeit. |
| **74HC14** | Schwellen an 3,3 V: 1,80 V beim Steigen, 0,98 V beim Fallen. |
| **74HC74** | übernimmt D bei steigender Flanke an CP. /SD und /RD wirken sofort. Nach dem Einschalten ist Q LOW. |
| **WLAN-Modul ESP32-C3** | versteht die AT-Befehle für WLAN, Web, TCP, UDP, MQTT und Server mit 115200 Baud. Das Netz ist simuliert oder echt (Kapitel 5.13). |

::: achtung Beachte

Machinula rechnet bewusst einfach: Widerstände, LEDs und Sensoren haben einfache Modelle. Für eigene Versuche reicht das; Grenzwerte echter Bauteile stehen in ihren Datenblättern. Worin sich echte Bauteile anders verhalten als in Machinula, steht in Anhang E unter „Besonderheiten“.

:::

### Die Beschreibung eines Bauteils

Zu jedem Bauteil gibt es eine Beschreibung: ein Bild mit den Anschlüssen, die wichtigsten Daten, wie es funktioniert, wie du es anschließt, was Machinula dabei rechnet und ein Beispielprogramm für STM32duino. Du öffnest sie mit **Beschreibung** in der Werkzeugleiste am Bauteil (Kapitel 5.4) oder mit einem Rechtsklick → **Beschreibung …**. Beim Bedienen zeigst du auf das Bauteil und klickst in der Wertanzeige auf das i. Die Beschreibung erscheint als **Blatt rechts im Machinula-Fenster**; der Aufbau und eine geteilte Ansicht bleiben bedienbar. <span class="kreuz">✕</span> oder Esc schließt das Blatt, **↗ In eigenem Fenster** öffnet die Beschreibung in einem eigenen VS-Code-Fenster. **Im Editor öffnen** öffnet das Beispiel als neue Datei, **Kopieren** legt es in die Zwischenablage. Alle Beschreibungen stehen auch in Anhang E.

![Die Beschreibung der LED als Blatt im Machinula-Fenster: (1) schließen, (2) in eigenem Fenster](../bilder/de/5.2-2.webp){w=98}

## 5.3 Die Menüleiste

Über dem Aufbau liegt eine Menüleiste mit Symbolen. Fährst du mit der Maus über ein Symbol, erscheint eine kurze Beschreibung. Die Werkzeuge zum Bearbeiten (2 bis 5) erscheinen nur beim Bearbeiten. Was du seltener brauchst, steht rechts im Menü ⋯. Abgeschaltete Symbole sind blass. Eine Taste zum Auswählen gibt es nicht: Auswählen ist der Grundzustand, und Bauteile lässt du in jedem Werkzeug mit der Maus ziehen.

![Die Menüleiste beim Bearbeiten (Bibliothek ausgeblendet)](../bilder/de/5.3-1.webp){w=98}

Tabelle: Symbole der Menüleiste

| Nr. | Symbol | Bedeutung |
|---|---|---|
| **1** | Stift / Haken | Bearbeiten beginnen (hält die Simulation an) bzw. beenden |
| **2** | Draht | Verdrahten (W): Start-Anschluss anklicken, mit Klicks Knickpunkte setzen, Ziel-Anschluss anklicken; Esc bricht ab. Noch einmal anklicken oder Esc schaltet zurück zum Auswählen. |
| **3** | T | Beschriftung setzen (T); Esc schaltet zurück |
| **4** | Pfeil zurück | Rückgängig (Strg + Z); wiederholen mit Strg + Y |
| **5** | Seitenleiste | Bauteilbibliothek ein- und ausblenden (B) |
| **6** | Lupen, Prozent, Rahmen | Verkleinern, 100 % (Originalgröße), Vergrößern, ganzen Aufbau einpassen |
| **7** | Blitz | Stromfluss zeigen (Kapitel 5.6) |
| **8** | ● Speichern … | erscheint, wenn eine Änderung noch nicht gespeichert ist (auch Strg + S, Kapitel 5.5) |
| **9** | ⋯ | Mehr: Name und Aufgabe, Öffnen …, Speichern unter …, Pins in Sketch übernehmen (Kapitel 5.7) und Versuchsaufbau löschen … |

Im Browser wirken die Befehle im Menü ⋯ etwas anders (Kapitel 5.5 und 5.7).

Mit den Lupen in der Menüleiste änderst du die Größe. Mit einer Maus geht auch Strg + Mausrad. Beim Öffnen eines Versuchsaufbaus passt Machinula ihn ganz ins Fenster ein, wie der Rahmen in der Menüleiste – auch wenn VS Code das Fenster erst danach vergrößert, bis du selbst zoomst oder scrollst. Beim Herauszoomen wächst die Zeichenfläche mit – so hast du mehr Platz für weitere Bauteile; Platine, Bauteile und Drähte werden dabei gleichmäßig kleiner. Die Ansicht verschiebst du mit den Bildlaufleisten, mit gedrückter mittlerer Maustaste oder – während die Simulation läuft – durch Ziehen auf einer freien Stelle. Ein Bauteil, einen Draht oder eine Beschriftung löschst du mit der Taste Entf, mit Löschen in der Werkzeugleiste am Bauteil oder im Kontextmenü (Rechtsklick).

## 5.4 Aufbau bearbeiten

Mit dem **Stift** in der Menüleiste beginnt das Bearbeiten. Es geht nur bei angehaltener Simulation; drückst du ► Start, ist das Bearbeiten beendet.

![Bearbeiten mit Bauteilbibliothek, eine Leitung ist ausgewählt](../bilder/de/5.4-1.webp){w=92}

::: legende
1. **Bibliothek:** Bauteil mit der Maus auf die Zeichenfläche ziehen. Oben kannst du nach einem Bauteil suchen; mit « klappst du die Bibliothek ein.
2. **Menüleiste** mit den Werkzeugen (Kapitel 5.3).
3. **Stifte der Platine:** Alle Stifte der Morpho-Leisten CN7/CN10 und alle Arduino-Buchsen sind anschließbar. Fährst du mit der Maus darüber, zeigt Machinula Port-Pin und Leistenpin. Gesperrte Stifte (🔒 Konsole, Programmieranschluss) sind grau.
4. **Ausgewählte Leitung** mit Griffen und ihrer Werkzeugleiste: **Farbe …**, **Knicke weg** und **Löschen**. Griffe: Quadrate = Knickpunkte, Punkte in der Mitte = Teilstücke, gelbe Kreise = Enden.
5. **Prüfung des Aufbaus:** Hinweise, Warnungen und Fehler zur Schaltung (Kapitel 5.6).
:::

Tabelle: Bedienung beim Bearbeiten

| Aktion | So geht es |
|---|---|
| **Bauteil setzen** | aus der Bibliothek auf die Fläche ziehen; der Name (z. B. LED3) wird automatisch vergeben |
| **Verschieben** | Bauteil oder Beschriftung anfassen und ziehen – in jedem Werkzeug, auch beim Verdrahten |
| **Eigenschaften** | Bauteil anklicken und in seiner Werkzeugleiste Eigenschaften … wählen – oder Rechtsklick auf das Bauteil: Name, Widerstandswert, Farbe, Startwerte, I2C-Adresse; dazu Drehen und Löschen |
| **Drehen** | Bauteil auswählen, Taste **R** (je 90°) |
| **Löschen** | Bauteil, Draht oder Text auswählen, Taste Entf – oder Löschen in der Werkzeugleiste am Bauteil bzw. im Kontextmenü |
| **Rückgängig, Wiederholen** | Strg + Z, Strg + Y (oder Strg + Umschalt + Z) |
| **Verdrahten** | Taste **W**: Anschluss anklicken, mit Klicks Knickpunkte setzen, Ziel-Anschluss anklicken; **Esc** bricht ab |
| **Draht ändern** | Draht anklicken – das geht auch, während die Simulation läuft: Dann beginnt das Bearbeiten mit diesem Draht. Knickpunkte (Quadrate) ziehen, Doppelklick entfernt einen. Punkt in der Mitte ziehen: Das Teilstück wandert rechtwinklig mit bzw. es entsteht ein neuer Knick. |
| **Drahtfarbe** | Draht anklicken und in seiner Werkzeugleiste Farbe … wählen – oder Rechtsklick auf den Draht; dort auch „Knickpunkte entfernen“ |
| **Messspitze** | Rechtsklick auf den Draht → Messspitze setzen (Kapitel 5.9) |
| **Beschriftung** | Taste **T**, auf die Fläche klicken; Text, Größe und Farbe im Kontextmenü (Rechtsklick) |
| **Steckbrett** | Bauteile, deren Beine auf Löchern liegen, rasten ein und stecken dort |
| **Bezeichnung** | Die Bezeichnung (z. B. R1 220 Ω) mit der Maus ziehen oder in der Werkzeugleiste Bezeichnung wählen. Rechtsklick → „Bezeichnung zurücksetzen“ stellt sie zurück. |
| **Raster** | Bauteile rasten im Raster von 2,54 mm ein – so passen alle Beine auf die Löcher von Steckbrett und Verteiler. |

![Eigenschaften des Widerstands R1 (über „Eigenschaften …“ oder Rechtsklick)](../bilder/de/5.4-2.webp){w=41}

### Die Werkzeugleiste am Bauteil

Klickst du beim Bearbeiten ein Bauteil an, erscheint darüber eine kleine Werkzeugleiste. Sie zeigt nur das Wichtigste; alles Weitere steht unter **Eigenschaften …**.

![Die Werkzeugleiste am ausgewählten Widerstand R1](../bilder/de/5.4-3.webp){w=75}

::: legende
1. **Werkzeugleiste:** **Eigenschaften …** (Name, Wert, Farbe, Startwerte), **Beschreibung** (Kapitel 5.2), **Drehen (R)**, **Bezeichnung** (mit der Maus verschieben) und **Löschen**.
2. **Das ausgewählte Bauteil** ist blau gestrichelt eingerahmt.
:::

Außerhalb des Bearbeitens erscheint statt der Werkzeugleiste die Wertanzeige (Kapitel 5.1). Klickst du eine Leitung an, bekommt sie ihre eigene Leiste (Abbildung „Bearbeiten“, Nummer 4).

### Das Steckbrett

Im Steckbrett sind die Löcher **a bis e** einer Spalte miteinander verbunden, ebenso **f bis j**. Die Mittelrille trennt beide Hälften. Die Schienen **+** und **−** oben und unten sind jeweils durchgehend verbunden.

## 5.5 Neu, Öffnen, Speichern, Löschen

- **Neu:** Befehl **Machinula: Neuen Versuchsaufbau anlegen** oder in der Auswahl „＋ Neuen Versuchsaufbau anlegen …“. Machinula fragt nach dem Namen und bildet daraus den Dateinamen, z. B. „Ampel mit Taster“ → `aufbau-ampel-mit-taster.machinula`.
- **Speichern mit Projekt:** Ist ein PlatformIO-Projekt geöffnet, schreibt Machinula jede Änderung sofort in die .machinula-Datei im Projektordner. Einen Speichern-Knopf brauchst du dann nicht.
- **Ohne Projekt:** Der Versuchsaufbau bleibt im Speicher. Nach einer Änderung zeigt die Menüleiste **● Speichern …**. Ein Klick darauf oder **Strg + S** fragt nach dem Ort.
- **Speichern unter …** (im Menü ⋯) fragt immer nach dem Ort – so legst du z. B. eine eigene Vorlage ab, getrennt vom PlatformIO-Projekt.
- **Öffnen …** (im Menü ⋯ oder Befehl **Machinula: Versuchsaufbau öffnen …**) lädt eine .machinula-Datei. Liegt sie außerhalb des Projekts, kannst du sie in das Projekt kopieren oder nur öffnen.
- **Name und Aufgabe** änderst du im Menü ⋯ oder mit einem Rechtsklick auf eine freie Stelle der Fläche.
- **Versuchsaufbau löschen …** (im Menü ⋯) fragt nach und verschiebt die Datei in den Papierkorb. Liegt der Aufbau nur im Speicher, heißt der Befehl **Versuchsaufbau schließen …**.
- **Im Browser** (Kapitel 2.10) merkt sich Machinula deine Versuchsaufbauten, bis du sie schließt (im Menü ⋯). **Speichern unter …** lädt eine .machinula-Datei herunter. Sichere so alles Wichtige: Löschst du die Browserdaten, sind auch die Aufbauten weg. Zum Öffnen kannst du die Datei auch ins Fenster ziehen.

## 5.6 Prüfung des Aufbaus und Stromfluss

Unter der Zeichnung steht die Prüfung des Aufbaus. Zugeklappt zeigt sie nur Symbole mit ihrer Anzahl: grüner Haken (in Ordnung), rotes <span class="kreuz">✕</span> (Fehler), Warndreieck (Warnungen), blaues i (Hinweise). Ein Klick klappt die Meldungen auf, bei einem Fehler öffnen sie sich von selbst. Die Prüfung meldet schon vor dem Start, was an der Schaltung nicht stimmt, und sagt dir gleich, wie du es behebst. Zum Beispiel:

- Kurzschluss zwischen Versorgung und GND
- LED ohne Vorwiderstand
- Taster gegen GND ohne Pull-up → im Sketch `INPUT_PULLUP`
- Modul an 3,3 V, das 5 V braucht (Servo, Relais, LCD)
- offener Eingang an einem Baustein, I2C an einem Pin ohne I2C
- zwei Bausteine mit gleicher I2C-Adresse am selben Bus
- 3,3-V-Signal an der LED-Matrix (HIGH erst ab 3,5 V) → Pegelwandler 74HCT125
- zwei Ausgänge an einer Leitung

Im Lauf kommen Meldungen dazu, etwa ein überlasteter Pin oder ein Eingang ohne Pull-Widerstand, der in der Luft hängt. Auch eine Eingangsspannung zwischen den Pegelgrenzen meldet Machinula (Kapitel 5.9), ebenso einen zu schnellen SPI-Takt und mehr als 500 mA aus dem 5-V-Anschluss.

![Prüfung des Aufbaus: LED1 hat keinen Vorwiderstand](../bilder/de/5.6-1.webp){w=84}

::: legende
1. **Nach „Zeigen“** ist das Bauteil kurz gelb eingerahmt.
2. Kopfzeile: Symbol und Anzahl je Stufe. Ein Klick klappt den Kasten auf und zu.
3. **Eine Meldung:** die Stufe als Wort (Fehler, Warnung oder Hinweis), was nicht stimmt und darunter „So behebst du es“.
4. **Zeigen** springt zum Bauteil und rahmt es ein.
:::

Ist alles in Ordnung, steht dort nur ein grüner Haken; aufgeklappt steht, was geprüft wurde. Ein kleines Warndreieck markiert in der Zeichnung jedes Bauteil mit einer Warnung oder einem Fehler.

Mit dem **Blitz** in der Menüleiste wandern gelbe Punkte über die Drähte – in technischer Stromrichtung von + nach −. Je mehr Strom fließt, desto schneller laufen sie.

![Stromfluss im Beispiel „LEDs, Taster und Poti“: Der Strom fließt von den Pins über die Widerstände und LEDs zur GND-Schiene.](../bilder/de/5.6-2.webp){w=98}

## 5.7 Pins in Sketch übernehmen

Der Befehl **Pins in Sketch übernehmen** (im Menü ⋯ der Menüleiste) schreibt die Pinbelegung deines Aufbaus als Konstanten oben in `src/main.cpp` (bei der Arduino IDE in die Datei `Ordnername.ino`). Die Namen kommen von den Bauteilen. Änderst du den Aufbau, übernimmst du die Pins einfach noch einmal; der Block wird ersetzt.

Im Browser (Kapitel 2.10) heißt der Befehl **Pins für den Sketch kopieren** und legt den Block in die Zwischenablage. Füge ihn oben in deinen Sketch ein und lösche vorher den alten Block.

```cpp
// ---------- Pins (von Machinula aus der Aufbau-Datei) ----------
// Aufbau: aufbau.machinula, „Temperatur auf dem LCD“ – bei Änderungen im Aufbau neu übernehmen
const uint32_t PIN_T1_U = PB12;     // CN10-14, Eingang: T1 TMP36 (U) – U = 0,5 V + 10 mV/°C (analogRead)
const uint32_t PIN_LCD1_SCL = PB8;  // D15, I2C: LCD1 LCD 1602 (SCL) – I2C-Takt
const uint32_t PIN_LCD1_SDA = PB9;  // D14, I2C: LCD1 LCD 1602 (SDA) – I2C-Daten
const uint32_t PIN_B1 = PC13;       // B1, Eingang: Taster B1 USER auf der Platine – gedrückt = LOW (INPUT_PULLUP)
// ---------- Ende Pins ----------
```

## 5.8 Die Versuchsaufbau-Datei

Die Datei ist eine Textdatei im JSON-Format. Meist bearbeitest du sie mit dem Editor; du kannst sie aber auch von Hand schreiben. Machinula zeichnet nach jedem Speichern neu. Seit Version 0.18.2 enthält sie nur international übliche Zeichen (ASCII): Schlüssel **draehte**, Farben **gruen**, **weiss**, **tuerkis**. Umlaute in Titel, Aufgabe und Beschriftungen speichert Machinula als \\u00e4 usw.; beim Lesen erscheinen sie wieder normal. Ältere Dateien mit „drähte“ und „grün“ liest Machinula weiter und schreibt sie beim nächsten Speichern um.

```json
{
  "machinula": 2,
  "titel": "LEDs, Taster und Poti",
  "aufgabe": "steht unter Beschreibung",
  "bauteile": [
    { "id": "R1", "typ": "widerstand", "x": 790, "y": 402.8, "eig": { "ohm": 220 } },
    { "id": "LED1", "typ": "led", "x": 879, "y": 290, "eig": { "farbe": "rot" } }
  ],
  "draehte": [
    ["Platine:CN10-18", "R1:1", "gruen"],
    ["R1:2", "LED1:A", "gruen", [[880, 413.6]]]
  ],
  "texte": [
    { "text": "Ampel", "x": 700, "y": 80, "groesse": 20, "farbe": "#ffffff" }
  ]
}
```

- **bauteile:** `id` (Name), `typ`, `x`/`y` (linke obere Ecke), `drehung` (0, 90, 180, 270) und `eig` (Einstellungen).
- **draehte:** `[von, nach, farbe, knickpunkte]`. Anschlüsse heißen `Bauteil:Pin`, an der Platine `Platine:CN10-23`, `Platine:D7`, `Platine:PB13` oder `Platine:GND`, `Platine:3V3`, `Platine:5V`. Die Farbe `keine` zeichnet den Draht nicht (Bauteil steckt im Steckbrett).
- **texte:** Beschriftungen mit `text`, `x`, `y`, `groesse` und `farbe`.
- Gesperrt (🔒) sind PA2/PA3 (Konsole) und PA13/PA14 (Programmieranschluss).
- CN7-4, CN10-16 und CN10-34 sind zweite Stifte von PD2, PB12 und PB0. An A4/A5 liegen ab Werk PA11/PA12 (Analogeingänge); I2C gibt es dort erst nach Umlöten der Lötbrücken SB7 … SB10, sonst an D14/D15.

Die vollständige Beschreibung steht in `sketches/aufbau-beispiel/LIESMICH.md`.

## 5.9 Messen im Versuchsaufbau

### Messspitzen

Eine Messspitze zeigt die Spannung einer Leitung gegen GND. So siehst du zum Beispiel, wie sich ein Kondensator lädt.

- Setzen: im Lauf mit der rechten Maustaste auf die Leitung klicken. Beim Bearbeiten: Rechtsklick auf die Leitung → Messspitze setzen.
- Ablesen: Das Schild zeigt die Nummer der Messspitze und im Lauf die Spannung. „offen“ heißt, dass die Leitung keine feste Spannung hat.
- Entfernen: im Lauf Rechtsklick auf die Messspitze.
- Höchstens acht Messspitzen je Versuchsaufbau. Sie stehen nicht in der .machinula-Datei und sind nach einem Neustart von Machinula weg.

![Messspitze 1 am Kondensator im Beispiel „Takt mit dem Timer TLC555“](../bilder/de/5.9-1.webp){w=62}

### Kurven und Eingänge in „Signale“

Jede Messspitze bekommt in „Signale“ eine eigene Zeile. Sie zeigt die Spannung als Kurve von 0 bis 3,3 V. Ist die Spannung höher oder negativ, passt Machinula den Bereich an. Die Grenzen stehen links an der Zeile, den genauen Wert liest du am Schild ab. Ein Beispiel mit einer Schwingung steht in Kapitel 5.12.

„Signale“ zeigt auch die Eingänge, an denen ein Bauteil angeschlossen ist. Hinter dem Pin stehen die Bauteile an derselben Leitung, zum Beispiel PB14 · S1 für einen Taster.

![Eingang PB2 am Ausgang des TLC555 und darunter die Spannung am Kondensator](../bilder/de/5.9-2.webp){w=98}

::: legende
1. Eingang PB2 mit den Bauteilen IC1 und R3 an derselben Leitung.
2. Messspitze 1: Der Kondensator lädt und entlädt sich zwischen ⅓ und ⅔ der Versorgungsspannung.
:::

### Strom am Bauteil

Zeigst du im Lauf auf einen Widerstand, eine LED oder ein anderes Bauteil ohne Regler, steht sein Strom in der Wertanzeige (Kapitel 5.1), zum Beispiel „5,91 mA“. Den Strom in einer Leitung zeigt der Hinweis an der Leitung.

### Wann ist ein Eingang HIGH, wann LOW?

Ein digitaler Eingang kennt nur zwei Pegel. Bei 3,3 V Versorgung gelten laut Datenblatt diese Grenzen:

| Spannung | Pegel am Eingang |
|---|---|
| **bis 0,99 V** | sicher LOW (30 % der Versorgungsspannung) |
| **0,99 V bis 2,31 V** | nicht sicher: Der Eingang kann HIGH oder LOW lesen. |
| **ab 2,31 V** | sicher HIGH (70 % der Versorgungsspannung) |

Der Eingang hat eine Hysterese von 0,2 V. Machinula schaltet bei steigender Spannung ab 1,75 V auf HIGH und bei fallender Spannung ab 1,55 V auf LOW. Dazwischen behält der Eingang seinen Pegel. Beim echten Controller können die Schaltpunkte an anderer Stelle zwischen 0,99 V und 2,31 V liegen.

Liegt ein digitaler Eingang länger als 1 ms zwischen 0,99 V und 2,31 V, meldet das die Prüfung des Aufbaus. Miss eine solche Spannung mit `analogRead` an einem Analogeingang.

## 5.10 Uhr und Speicher: der Datenlogger

Das Beispiel `sketches/aufbau-datenlogger` speichert alle 10 s Uhrzeit und Temperatur. Vier Bausteine teilen sich einen I2C-Bus an D14 (SDA) und D15 (SCL). Jeder hat eine eigene Adresse.

![Das Beispiel „Datenlogger“ im Lauf](../bilder/de/5.10-1.webp){w=98}

| Baustein | Aufgabe |
|---|---|
| **RTC1 · 0x68** | Uhr DS3231: liefert Stunde, Minute und Sekunde |
| **TS1 · 0x48** | Temperatursensor LM75 |
| **IC1 · 0x50** | EEPROM 24C02: speichert die Messungen |
| **LCD1 · 0x27** | zeigt Uhrzeit, Temperatur und Zahl der Messungen |

### Ausprobieren

- Beispiel bauen, aufbau.machinula öffnen und ► Start drücken.
- Auf TS1 zeigen und die Temperatur am Regler ändern.
- B1 auf dem NUCLEO drücken: Alle gespeicherten Messungen erscheinen auf der Konsole.
- B2 (Reset) drücken: Die Messungen bleiben erhalten, die Zählung geht weiter.

Nach 62 Messungen ist der Speicher voll. Rechtsklick auf das EEPROM → Inhalt löschen und danach B2 beginnen von vorn.

### In das EEPROM schauen

Zeige auf das EEPROM und klicke in der Wertanzeige auf das Tabellensymbol. Oder: Rechtsklick → Inhalt ansehen. Die Tabelle zeigt alle 256 Bytes hexadezimal und läuft mit. An der Titelzeile kannst du sie verschieben, <span class="kreuz">✕</span> oder Esc schließt sie.

![Inhalt des EEPROM nach zwei Messungen](../bilder/de/5.10-2.webp){w=62}

- Links steht die Adresse des ersten Bytes der Zeile. In der Zeile 00 steht also ganz rechts das Byte 0x0F.
- Orange ist, was der Controller zuletzt geschrieben hat. Grau ist leer (0xFF).
- Im Beispiel steht an Adresse 0x00 die Zahl der Messungen: 02. Ab 0x08 folgen je Messung 4 Bytes: Stunde, Minute, Sekunde, Temperatur.
- 0A 00 00 2D bedeutet 10:00:00 Uhr und 22,5 °C, denn 0x2D = 45 Schritte zu 0,5 °C.

Der Inhalt bleibt bei Reset und bei einem neuen Programm erhalten, bis du Machinula schließt.

### Startzeit der Uhr

Womit die Uhr DS3231 beginnt, stellst du beim Bearbeiten ein: Rechtsklick auf die Uhr → Startzeit.

![Startzeit der Uhr RTC1 als feste Zeit](../bilder/de/5.10-3.webp){w=44}

| Einstellung | Wirkung |
|---|---|
| **PC-Zeit** | Die Uhr beginnt mit der Uhrzeit deines Rechners. |
| **feste Zeit** | Die Uhr beginnt immer mit der eingetragenen Zeit. So bleiben Versuche vergleichbar. |
| **nicht gestellt** | Die Uhr beginnt am 01.01.2000 um 00:00:00, wie ein neuer Baustein. Das Programm muss sie stellen. |

Danach läuft die Uhr mit der Simulationszeit: In der Pause steht sie, bei langsamer Simulation geht sie langsamer.

## 5.11 SPI-Bausteine: die Matrixanzeige

Das Beispiel `sketches/aufbau-matrix` zeigt die Stellung eines Potis auf einer LED-Matrix. A/D-Wandler und Matrix teilen sich den SPI-Bus an D11 und D13. Jeder hat eine eigene CS-Leitung.

![Das Beispiel „Matrixanzeige“ im Lauf, Poti auf 60 %](../bilder/de/5.11-1.webp){w=81}

| Baustein | Aufgabe |
|---|---|
| **IC1 · MCP3008** | A/D-Wandler: misst die Spannung am Poti P1, Wert 0 … 1023 |
| **IC2 · 74HC165** | Schieberegister: liest die DIP-Schalter ein |
| **IC3 · 74HCT125** | Pegelwandler: macht aus 3,3 V am Eingang 5 V für die Matrix |
| **MX1 · MAX7219** | LED-Matrix: zeigt den Wert |

### Ausprobieren

- Beispiel bauen, aufbau.machinula öffnen und ► Start drücken.
- Auf P1 zeigen und das Poti am Regler verstellen.
- DIP-Schalter 1 und 2 anklicken: Sie wählen die Ansicht.
- DIP-Schalter 3 und 4 anklicken: Sie stellen die Helligkeit in vier Stufen ein.

![Die vier Ansichten: Balken, Punkt, Zahl und Verlauf](../bilder/de/5.11-2.webp){w=94}

| Schalter 1, 2 | Ansicht |
|---|---|
| **aus, aus** | Balken |
| **aus, ON** | Punkt |
| **ON, aus** | Zahl von 0 bis 99 |
| **ON, ON** | Verlauf, alle 250 ms ein neuer Wert |

### So kommt ein Bild auf die Matrix

Für jede Zeile sendet der Controller zwei Bytes: zuerst die Nummer der Zeile (1 bis 8, von oben), dann das Muster. Jedes Bit steht für eine LED, Bit 7 ist ganz links.

```cpp
matrix(0x03, 0b11111000);   // dritte Zeile: die fünf linken LEDs an
```

So entsteht der Balken in der Abbildung oben. Die Register für Helligkeit und Betrieb stehen in Anhang E.40.

### Warum ein Pegelwandler?

Die Matrix erkennt HIGH erst ab 3,5 V. Die Pins des Controllers liefern nur 3,3 V. Der 74HCT125 erkennt HIGH schon ab 2 V und gibt 5 V aus. Ohne ihn bleibt die Matrix in Machinula dunkel, und die Prüfung meldet den Grund.

### Warum hat der 74HC165 eigene Pins?

Sein Ausgang Q7 ist immer aktiv. An D12 (MISO) würde er den A/D-Wandler stören. Deshalb liest ihn das Programm mit `shiftIn` über D4, D5 und D6.

## 5.12 Schwingkreis mit Spule und Kondensator

Spule und Kondensator bilden einen Schwingkreis. Nach einem Spannungssprung pendelt die Energie zwischen beiden hin und her. Mit Messspitzen siehst du die Schwingung.

![Schwingkreis mit zwei Messspitzen im Lauf](../bilder/de/5.12-1.webp){w=94}

### Aufbauen

| Bauteil | Verbindung |
|---|---|
| **R1, 220 Ω** | von D7 zum Knoten vor der Spule |
| **R2, 220 Ω** | vom Knoten nach 3V3 |
| **R3, 220 Ω** | vom Knoten nach GND |
| **L1, 100 mH** | vom Knoten zum Kondensator |
| **C1, 100 nF** | von der Spule nach GND |

Mit R2 und R3 springt die Spannung am Knoten nur zwischen etwa 1,2 V und 2,1 V. So bleibt die Schwingung zwischen 0 V und 3,3 V.

```cpp
const uint32_t SPRUNG = D7;

void setup() {
  pinMode(SPRUNG, OUTPUT);
}

void loop() {
  digitalWrite(SPRUNG, HIGH);
  delay(500);
  digitalWrite(SPRUNG, LOW);
  delay(500);
}
```

### Messen

- Programm bauen, laden und **► Start** drücken.
- Rechtsklick auf die Leitung vor der Spule: Messspitze 1.
- Rechtsklick auf die Leitung zwischen Spule und Kondensator: Messspitze 2.
- **Signale** öffnen und das Zeitfenster 2 ms wählen.
- Die Zeile PA15 (das ist D7) anklicken und **Letzte Flanke** drücken.

![Nach dem Sprung an PA15 schwingt die Spannung am Kondensator (Messspitze 2)](../bilder/de/5.12-2.webp){w=98}

### Auswerten

Die Frequenz hängt fast nur von Spule und Kondensator ab:

```cpp
f₀ = 1 / (2π · √(L · C)) = 1 / (2π · √(0,1 H · 100 nF)) = 1592 Hz
T  = 1 / f₀ = 0,63 ms
```

- Im Diagramm liest du von einem Tal zum nächsten etwa 0,6 ms ab. Das passt zur Rechnung.
- Die Schwingung klingt ab. Die Widerstände und die Wicklung der Spule (300 Ω) wandeln die Energie in Wärme um.
- Wähle beim Bearbeiten mit Rechtsklick auf die Spule 10 mH. Jetzt schwingt der Kreis etwa dreimal so schnell, mit 5 kHz.

Wie du die Schwingung mit analogRead misst, zeigt das Beispiel in Anhang E.41.

## 5.13 Ins Netz mit dem WLAN-Modul

Mit dem WLAN-Modul ESP32-C3 kommt dein Programm ins Netz: Es ruft Webseiten ab, schickt Nachrichten über MQTT, spricht mit jeder TCP- oder UDP-Adresse und zeigt eine eigene Webseite. Die siehst du auch ohne Netz: Ein Klick auf das Modul öffnet sie in Machinula. Das Beispiel sketches/aufbau-wlan sendet die Temperatur und schaltet eine LED.

![Das Beispiel im Lauf mit echtem Netz](../bilder/de/5.13-1.webp){w=94}

::: legende
1. **Das WLAN-Modul:** 5V an 5V, GND an GND, 7 an PB7 (D0) und 6 an PB6 (D1). Die blaue LED leuchtet, sobald das WLAN steht.
2. **Die Wertanzeige** nennt den Zustand und im echten Netz die Adresse der eigenen Webseite.
3. **Der Umschalter** im Kontextmenü (Rechtsklick auf das Modul).
:::

### Ohne Netz oder mit Netz

Machinula startet immer ohne Netz: Das Netz hinter dem Modul ist simuliert. In VS Code schaltest du auf das echte Netz um.

|  | Ohne Netz (simuliert) | Mit Netz („Echtes Netz“) |
|---|---|---|
| **Wo** | HTML-Version und VS Code | nur VS Code |
| **Eigene Webseite** | in Machinula, Klick auf das Modul | in Machinula und in jedem Browser im selben Netz |
| **MQTT** | eingebauter Broker, jede Adresse mit Port 1883 | echter Broker |
| **Andere Webseiten, TCP, UDP** | keine Antwort | ja |
| **Mehrere Controller** | einer je Browser-Tab oder VS-Code-Fenster, voneinander getrennt | einer je VS-Code-Fenster, jeder mit eigenem Port |
| **Tempo** | beliebig | 1× |
| **Voraussetzung** | keine | Netz, für andere Geräte eine Freigabe in der Firewall |
| **Wer kommt heran?** | nur du | jeder im selben Netz, ohne Passwort |

### Eigene Webseite ohne Netz

Das geht in der HTML-Version und in VS Code. Am schnellsten mit einer der beiden Vorlagen weiter unten.

- Den Aufbau öffnen und das Programm laden: in VS Code bauen, in der HTML-Version firmware.elf ins Fenster ziehen.
- ► Start drücken und warten, bis in der Konsole „Webserver: ok“ steht.
- Auf das WLAN-Modul klicken. Die Webseite erscheint neben dem Aufbau, auf schmalen Bildschirmen darunter.
- Links, Knöpfe und Regler bedienen. Jede Anfrage läuft über die UART zum Programm, du siehst sie unter „Signale“ an PB6 und PB7.
- In der Zeile darüber steht der Pfad, z. B. /an. Du kannst ihn ändern und mit der Eingabetaste aufrufen. Links daneben lädst du neu, rechts schließt du die Webseite.

![Die Vorlage „Raum“ mit ihrer Webseite in Machinula, ganz ohne Netz](../bilder/de/5.13-2.webp){w=100}

In der Pause wartet die Seite, und ► auf der Seite lässt das Programm weiterlaufen. Nach einem Reset oder einem neuen Programm lädt sie von selbst neu, sobald der Webserver wieder läuft. Machinula schottet die Seite ab: Sie kann Machinula nicht verändern und nichts ins Internet schicken. Links ins Internet tun deshalb nichts. Bilder vom Controller, Cookies und Fenster wie alert() gehen nicht, localStorage gilt nur bis zum nächsten Laden.

### Warum ein Browser kein Server ist

Ein Server wartet an einer Adresse darauf, dass sich jemand meldet. Ein Browser ist das Gegenstück: Er meldet sich selbst bei Servern, darf aber aus Sicherheitsgründen keine Verbindungen annehmen. Sonst könnte jede besuchte Seite auf deinem Rechner einen Dienst öffnen. Machinula als HTML-Datei läuft im Browser und hat deshalb keine Adresse, die ein anderer Browser aufrufen könnte, auch nicht am selben Rechner.

Stattdessen zeigt Machinula die Webseite selbst an. Soll sie auf dem Handy oder am Nachbar-PC erscheinen, nimm die Erweiterung für VS Code mit „Echtes Netz“: VS Code ist ein Programm und darf Verbindungen annehmen.

### Eigene Webseite mit Netz

- In VS Code den Aufbau öffnen und das Programm bauen.
- Rechtsklick auf das Modul → Echtes Netz.
- Tempo 1× lassen und ► Start drücken.
- Am selben Rechner http://localhost:8081 öffnen. Die Zahl ist der Port aus server(8081).
- Am Handy oder Nachbar-PC die Adresse öffnen, die am Modul steht, z. B. http://192.168.1.23:8081. Beide Geräte müssen im selben Netz sein, und die Firewall muss den Port durchlassen.

### Zwei Vorlagen mit eigener Webseite

- vorlage-webseite-buttons: Zwei Buttons schalten eine LED. Der einfachste Einstieg.
- vorlage-webseite-raum: Temperatur mit Verlauf, Licht dimmen, Steckdose schalten, Klappe stellen.

Beide liegen als ZIP im Ordner download, mit Anleitung und fertig gebauter firmware.elf für die HTML-Version.

### MQTT ohne Netz

Im simulierten Netz klappt jedes WLAN, und jede Broker-Adresse mit Port 1883 führt zu einem eingebauten Broker. So probierst du das Beispiel aus:

- Beispiel bauen, aufbau.machinula öffnen und ► Start drücken.
- B1 drücken: Das Programm schickt „an“ an den Broker. Die LED geht erst an, wenn die Nachricht zurückkommt.
- Noch einmal B1: Die Nachricht heißt „aus“.

### MQTT und Webseite mit echtem Netz

Das geht nur in VS Code. Das Modul benutzt dann die Netzverbindung des Rechners. Machinula vergisst die Einstellung beim Schließen.

- Rechtsklick auf das Modul → Echtes Netz. Das Modul startet dabei neu, also danach ⟲ drücken oder erst dann starten.
- Tempo 1× benutzen. In der Pause antwortet das Programm nicht, und der Broker trennt die Verbindung nach einiger Zeit.
- Name und Topics im Programm ändern, damit ihr niemandem in die Quere kommt. Zwei Geräte mit demselben Namen werfen sich gegenseitig hinaus.
- In einer MQTT-App denselben Broker eintragen und an das Topic mit /licht „an“ oder „aus“ senden.
- Auf das Modul zeigen und die Adresse im Browser öffnen, z. B. http://192.168.1.23:8080. Dort stehen die Temperatur und zwei Links für die LED.

Klappt die Verbindung nicht, sperrt vielleicht die Firewall. In der Windows PowerShell zeigt dieser Befehl, ob der Weg zum Broker frei ist (TcpTestSucceeded : True):

```sh
Test-NetConnection test.mosquitto.org -Port 1883
```

Auf einem öffentlichen Broker kann jeder mitlesen und auch selbst senden. Schickt dort nichts Persönliches und lasst keine Motoren oder Relais ungeprüft auf Nachrichten reagieren.

### Die Bibliothek PinWlan

Sie liegt in der Arbeitsvorlage unter lib/PinWlan. Für die Arduino IDE gibt es sie als machinula-wlan-arduino.zip im Ordner download. Programme mit der früheren Bibliothek ElamWlan laufen weiter (Abschnitt 2.11).

| Funktion | Bedeutung |
|---|---|
| **begin(netz, passwort)** | Modul starten und mit dem WLAN verbinden |
| **get(url, antwort)** | Webseite abrufen, höchstens 1500 Zeichen |
| **post(url, daten, antwort)** | Daten an eine Webseite schicken |
| **mqtt(broker, name)** | mit dem Broker verbinden |
| **publish(topic, text)** | Nachricht senden |
| **subscribe(topic)** | Topic abonnieren |
| **receive(topic, text)** | true, wenn eine Nachricht angekommen ist |
| **connect(host, port)** | TCP-Verbindung, für UDP connectUdp |
| **send(text), read(text), close()** | senden, empfangen, beenden |
| **server(port)** | eigenen Webserver starten |
| **request(pfad), answer(html)** | Anfrage eines Browsers und die Antwort darauf, höchstens etwa 2500 Zeichen |

Alle Funktionen außer close sagen mit true oder false, ob es geklappt hat. Meldet publish ein false, ist meist der Broker weg: mqtt und subscribe noch einmal aufrufen. Ohne diesen Aufruf verbindet sich das Modul nach etwa 10 s von selbst neu und abonniert wieder. Ist das Modul nicht angeschlossen, meldet begin nach 7 s ein false, alle anderen Funktionen sofort.

### Grenzen

| Bereich | Grenze |
|---|---|
| **Web-Client** | Von einer Antwort kommen die ersten 1500 Zeichen an. Die Adresse darf 230 Zeichen lang sein, bei post mit JSON 190. Mit post gehen etwa 3000 Zeichen hinaus. Eigene Kopfzeilen, z. B. für einen API-Schlüssel, gehen nicht. Weiterleitungen (Status 301 und 302) folgt das Modul nicht. Bei einem Fehler wie 404 meldet get false, der Text der Antwort kommt trotzdem an. Bei https wird das Zertifikat nicht geprüft. |
| **Webserver** | Eine Seite, die mit += wächst, darf etwa 2500 Zeichen lang sein. Mit seite.reserve(5000) davor sind es etwa 5000. Bilder passen nicht. Bis zu 4 Browser können gleichzeitig verbunden sein, sie werden nacheinander bedient. Weitere warten in Machinula kurz, das echte Modul weist sie ab. Beim Programm kommt nur der Pfad an, z. B. /led?wert=50, keine Formulardaten mit POST. Anfragen wie PUT und DELETE beantwortet die Bibliothek mit 405. Es gibt nur http, kein https. |
| **MQTT** | Beim Senden dürfen Topic und Text zusammen 230 Zeichen haben, ein Topic höchstens 128. Empfangen werden Nachrichten bis etwa 1000 Zeichen, längere kommen in mehreren Teilen an. 8 Nachrichten werden gemerkt, danach fällt die älteste weg. Ein Broker, QoS 0. Verschlüsselt geht es mit Port 8883: mqtt(broker, name, 8883, benutzer, passwort). Das Zertifikat des Brokers wird dabei nicht geprüft. |
| **TCP und UDP** | Eine Verbindung gleichzeitig. read liefert bis zu 1500 Zeichen, der Rest wartet im Modul. |
| **WLAN** | 2,4 GHz mit Name und Passwort. Netze mit Benutzername (WPA2-Enterprise) oder Anmeldeseite gehen nicht. |
| **Speicher** | Ein kleiner Webserver belegt 79 % des Flash, mit MQTT, Sensor und Taster sind es 85 %. |
| **Wartezeiten** | Browser und TCP-Daten warten im Modul. MQTT-Nachrichten schickt es sofort, und der Empfangspuffer fasst nur 256 Zeichen: Bei langem delay() gehen Nachrichten verloren, besser millis() benutzen. |

Bei Adresse und MQTT zählen Umlaute, Komma, Anführungszeichen und \\ doppelt. Die Werte sind im Simulator gemessen; braucht dein Programm viel RAM, passt weniger.

### Das echte Modul vorbereiten

Ein neues Board ESP32-C3 SuperMini enthält die AT-Firmware normalerweise nicht. Du spielst sie einmal über USB auf. Der Ablauf folgt der Anleitung von Espressif. Mit dem SuperMini ist er noch nicht erprobt, also zuerst mit einem Board testen.

- Auf docs.espressif.com im „ESP-AT User Guide“ für ESP32-C3 die Seite „Released Firmware“ öffnen, das Paket ESP32-C3-MINI-1-AT-V4.1.1.0.zip laden und entpacken. Neuere Fassungen gibt es dort nur über ein Formular, nötig sind sie nicht.
- Python installieren und das Werkzeug holen: pip install esptool
- Das Modul mit dem USB-Kabel anschließen, noch ohne NUCLEO. Wird es nicht gefunden: BOOT gedrückt halten, RST kurz drücken, BOOT loslassen.
- Im entpackten Ordner den Befehl unten ausführen.
- USB-Kabel abziehen, erst dann 5V, GND, 6 und 7 mit dem NUCLEO verbinden.

```sh
esptool --chip esp32c3 write-flash 0x0 factory/factory_MINI-1_unfilled.bin
```
