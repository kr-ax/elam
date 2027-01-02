# Änderungen an Machinula

Kurzfassung je Version. Die Erweiterung gibt es im Ordner `download/` als `machinula-<Version>.vsix` (bis 0.36.1 `elam-<Version>.vsix`, bis 0.18.2 unter den
Releases auf Codeberg).
**Bis 0.36.1 unter dem Namen ELAM**, die Einträge von damals sind unverändert.

## 0.37.2 – 2027-01-02

Fehler aus einem ausführlichen Test behoben:

- **HTML-Version in mehreren Tabs:** Ist Machinula zweimal offen, gehen keine Versuchsaufbauten mehr verloren. Bisher überschrieb ein Tab, was im
  anderen neu oder geändert war. Jetzt zeigen beide dieselben Aufbauten. Haben beide denselben Aufbau gleichzeitig geändert, bleiben beide Fassungen.
- **Programm für einen Controller mit Bootloader:** Der Hinweis „Abgestürzt“ kommt sofort. Bisher reagierte Machinula vorher über 10 Sekunden nicht.
- **Pins in Sketch übernehmen:** Heißt ein Bauteil zum Beispiel `A0`, entsteht `PIN_A0_2`. Den Namen `PIN_A0` vergibt schon der Arduino-Kern, das
  Programm ließ sich damit nicht bauen.
- **Aufbau-Dateien:** VS Code öffnet auch Dateien, die ein Editor als „UTF-8 mit BOM“ gespeichert hat.
- **Werkzeugleiste im Versuchsaufbau:** In schmalen Fenstern ragt kein Tooltip mehr über den Rand.

## 0.37.1 – 2027-01-01

- **Neuer Name:** ELAM heißt jetzt **Machinula** (lateinisch „kleine Maschine“), auch das Maskottchen. Die Figur ist dieselbe. Untertitel:
  „Die Mikrocontroller-Werkstatt“.
- **Erweiterung:** Die neue VSIX ersetzt die alte, Einstellungen bleiben erhalten.
- **Versuchsaufbau:** Neue Dateien haben die Endung `.machinula`. Alte `.elam`-Dateien lassen sich weiter öffnen und bearbeiten und behalten
  dabei ihre Endung. „Speichern unter“ schlägt `.machinula` vor.
- **HTML-Version:** Im Browser gespeicherte Aufbauten und die Sprache werden übernommen. Firefox trennt den Speicher nach Dateien: Dort die
  Aufbauten in der alten HTML-Datei mit „Speichern unter …“ sichern und in der neuen öffnen.
- **WLAN-Bibliothek:** Sie heißt jetzt **PinWlan** (1.2.0), der Code ist gleich. Programme mit `#include <ElamWlan.h>` und `ElamWlan` laufen ohne
  Änderung weiter, mit der alten und mit der neuen Bibliothek.
- **Pins in Sketch übernehmen:** Ein Block, den ELAM eingetragen hat, wird erkannt und ersetzt.
- Vorlagen, Beispiele und Downloads heißen entsprechend. Handbuch und Videos folgen.
- Sonst ist nichts geändert.

## 0.36.1 – 2026-12-28

- **Neue Lizenz:** ELAM steht jetzt unter der GNU GPL Version 3 oder später, mit Handbuch, Vorlagen, Beispielen, Musterlösungen und der
  Bibliothek ElamWlan. Bis 0.36.0 galt die MIT-Lizenz. Die Board-Dateien (Apache License 2.0) und die Bibliotheken in den Musterlösungen
  behalten ihre Lizenzen. Der Lizenztext liegt in jedem Download.
- Sonst ist nichts geändert.

## 0.36.0 – 2026-12-25

- **Webseite des Controllers in ELAM:** Bietet das Programm über das WLAN-Modul eine Webseite an, öffnet ein Klick auf das Modul sie neben dem
  Aufbau. Links, Knöpfe und Regler steuern die Aktoren. Das geht in der HTML-Version und in VS Code, ohne Netz und bei jedem Tempo, in VS Code
  auch mit „Echtes Netz“.
  - Jede Anfrage läuft über die UART zum Programm und ist unter „Signale“ zu sehen.
  - In der Pause wartet die Seite, nach Reset oder neuem Programm lädt sie von selbst neu.
  - Die Seite ist abgeschottet: Sie kann ELAM nicht verändern und nichts ins Internet schicken.
  - Bilder vom Controller, Cookies und `alert()` gehen dort nicht.
- **Webseiten-Vorlagen:** Anleitungen für beide Wege, zuerst ohne Netz, dann mit Netz. In den ZIPs liegt die fertige `firmware.elf` für die
  HTML-Version. Beide gibt es jetzt auch auf Englisch: `template-webpage-buttons` und `template-webpage-room`.
- **Konsole:** Im Versuchsaufbau zeigt sie nur noch Ausgaben, das Eingabefeld für `Serial.read()` gibt es dort nicht mehr. In den
  Lernsituationen bleibt es.
- **Handbücher:** neu in 5.13 der Betrieb ohne und mit Netz mit Vergleich und Anleitungen, warum ein Browser kein Server ist, und die Vorlagen.
- Die Bibliothek ElamWlan ist unverändert, nur ihre Anleitung nennt den neuen Weg.
- **Handbuch als Webseite** (nachgereicht): eine HTML-Datei je Sprache mit Suche, Links zwischen den Abschnitten und Kopierknopf am Quelltext,
  ohne Internet nutzbar, auch auf dem Handy. Das PDF entsteht aus derselben Quelle (`docs/handbuch`), die ODT-Dateien entfallen. Erweiterung und
  HTML-Version sind unverändert.

## 0.35.1 – 2026-12-25

Ergebnis einer ausführlichen Testrunde zum WLAN-Modul im echten Netz mit Chromium, Firefox, WebKit (der Kern von Safari) und dem MQTT-Broker
Mosquitto.

- **Eigener Webserver zuverlässig:**
  - `answer()` trennte manchmal schon die nächste Verbindung des Browsers. Beim Neuladen blieb in Chromium etwa jede zwanzigste Seite leer, in
    WebKit jede sechste. Holte eine Seite mehrere Dateien nacheinander, fehlten einzelne.
  - Von mehr als vier Browsern gleichzeitig bekamen die übrigen keine Antwort. Jetzt bekommt auch eine ganze Klasse ihre Seiten, reihum.
  - Browser warten auch, wenn das Programm mit `delay()` arbeitet. Bisher gingen Anfragen dabei verloren.
  - Eine Seite darf etwa 2500 Zeichen lang sein, mit `reserve(5000)` davor etwa 5000. PUT, DELETE und HEAD bekommen die Antwort 405, bisher keine.
- **MQTT:**
  - Schweigt die Gegenstelle, z. B. wegen einer Firewall oder eines falschen Ports, hing das Modul bis zum Reset. Jetzt meldet `mqtt` nach 5 s
    `false`, und das Programm läuft weiter.
  - Fällt der Broker aus, verbindet sich das Modul nach etwa 10 s von selbst neu und abonniert wieder, wie das echte.
  - `subscribe` liefert alle gespeicherten Nachrichten, bisher höchstens vier. 8 Nachrichten warten auf `receive`.
  - Ein Abo auf `#` an einem vollen öffentlichen Broker füllte den Arbeitsspeicher des Rechners. Jetzt bremst ELAM den Broker.
  - Der eingebaute Broker trennt bei `+` oder `#` im Topic von `publish`, so wie Mosquitto.
- **Web-Client:** Bei einem Fehler wie 404 meldet `get` weiter `false`, liefert jetzt aber den Text der Antwort. Nach einer sehr langsamen Seite
  gehörte jede weitere Antwort zum Aufruf davor, das ist behoben.
- **Modul nicht angeschlossen oder `begin` vergessen:** Alle Aufrufe melden sofort `false`. Bisher stand das Programm bei jedem Aufruf 5 s und
  länger.
- **RX und TX im Programm vertauscht,** z. B. `Uart Serial1(PB6, PB7)`: Das lief in ELAM, auf der Platine aber nicht. Jetzt verhalten sich beide
  gleich, und ELAM nennt den Grund.
- **Adresse der eigenen Webseite:** ELAM nennt die Netzwerkkarte, über die der Rechner ins Netz geht, nicht mehr eine von VirtualBox, VMware, Docker
  oder VPN. Ist auch Port 8080 belegt, z. B. von einem zweiten ELAM-Fenster, geht es mit 8081 bis 8084 weiter.
- **Konsole:** Der Zähler nennt nur Zeichen, die auch zu sehen sind, und nicht mehr angezeigte Zeichen als verloren.
- **Vorhandene Projekte** laufen weiter. Für die Verbesserungen den Ordner `lib/ElamWlan` durch den aus der neuen Arbeitsvorlage ersetzen, das
  Programm bleibt gleich. Die Bibliothek braucht rund 800 Bytes Flash mehr.
- **Zwei neue Vorlagen mit eigener Webseite:** `vorlage-webseite-buttons` (LED mit zwei Buttons) und `vorlage-webseite-raum` (Temperaturkurve, Licht,
  Steckdose, Klappe), beide mit der neuen Bibliothek.
- **Handbücher:** neue Grenzen in 5.13 und E.51, auch zu Verschlüsselung und Zertifikaten.
- **Tests:** 22 neue, darunter die Bibliothek als fertige Firmware mit 12 Browsern gleichzeitig, 120 Abrufen direkt nacheinander, langsamen und
  schweigenden Gegenstellen.

## 0.35.0 – 2026-12-25

- **Neues Bauteil: WLAN-Modul ESP32-C3 (UART).** Damit kommt ein Programm im Versuchsaufbau ins Netz: Webseiten und Web-Dienste (`http://` und
  `https://`), MQTT, TCP, UDP und ein eigener kleiner Webserver.
  - **Simuliertes Netz** ist die Vorgabe und braucht keine Verbindung. Ein eingebauter MQTT-Broker antwortet unter jeder Adresse mit Port 1883.
  - **Echtes Netz** gibt es in VS Code: Rechtsklick auf das Modul → Echtes Netz. Das Modul benutzt dann die Netzverbindung des Rechners. Von
    selbst schaltet ELAM es nie ein, auch nicht beim Öffnen einer `.elam`-Datei.
  - Die Prüfung des Aufbaus meldet vertauschte Leitungen, falsche Pins, 5 V an 3V3 und den RFID-Leser an derselben UART.
- **Bibliothek ElamWlan** in den Arbeitsvorlagen (`lib/ElamWlan`) und als `elam-wlan-arduino.zip` für die Arduino IDE: `begin`, `get`, `post`,
  `mqtt`, `publish`, `subscribe`, `receive`, `connect`, `send`, `read`, `server`, `request`, `answer`. Sie braucht nur gut 2 KB Flash.
- **Neues Beispiel `sketches/aufbau-wlan`:** Temperatur über MQTT senden, LED über MQTT und über eine eigene Webseite schalten.
- **Wetterstation mit MQTT:** Das WLAN-Modul ist jetzt ebenfalls ein ESP32-C3 statt eines ESP-01S. Programme müssen nicht geändert werden. Ein
  AT-Befehl über 256 Zeichen meldet ERROR, wie beim echten Modul. Nach `AT+RST` reagiert das Modul erst wieder nach `ready`.
- **Handbücher:** neuer Abschnitt 5.13 mit Anleitung für das echte Modul und allen Grenzen (Web-Client, Webserver, MQTT, WLAN), Anhang E.51.
- **Tests:** 8 neue. Einer lässt die Bibliothek als fertige Firmware gegen Webserver, TCP, UDP und MQTT-Broker auf dem Rechner laufen. Dazu eine
  Prüfung der Oberfläche.

## 0.34.0 – 2026-12-25

- **Neun neue Bauteile im Versuchsaufbau**, damit sind es 50:
  - **Matrixtastatur 4×4**, im Lauf mit Maus oder Finger bedienbar, auf Wunsch mit Prellen.
  - **RFID-Leser ID-12LA (UART)** mit denselben Karten wie in der Lernsituation „Zutritt mit RFID-Karte“.
  - **Temperaturwiderstand NTC 10 kΩ** mit der Kennlinie aus dem Datenblatt.
  - **Logikbausteine 74HC00, 74HC08, 74HC32, 74HC86, 74HC14 und 74HC74** in der neuen Gruppe „Logik“. Ihre Beschreibung zeigt auch die
    Innenschaltung.
- Alle neun haben eine Beschreibung mit Beispielprogramm, deutsch und englisch. Die Prüfung des Aufbaus meldet typische Fehler, z. B. offene
  Eingänge an den Logikbausteinen oder fehlendes FORM/RES am RFID-Leser.
- **Fehler im Versuchsaufbau behoben:** Beim Starten aus dem Bearbeiten heraus begann die Schaltung kurz nach dem Start noch einmal von vorn.
  Kondensatoren waren dann wieder leer, und das Programm sah manchmal eine Flanke zu viel.
- **Handbücher:** Anhang E.42 bis E.50 und die Tabellen in 5.2.
- **Tests:** 16 neue, dazu eine Prüfung der Oberfläche. Die Beispiele aus den Beschreibungen laufen als fertig gebaute Programme mit.

## 0.33.0 – 2026-12-25

- **Neue Lernsituation „Kinosaal mit dimmbarem Licht (DAC)“:** „Film ab“ dimmt das Saallicht, „Licht an“ macht es wieder hell. Die Spannung für
  den Dimmer kommt aus dem D/A-Wandler, mit den Befehlen der Formelsammlung (`analogWriteResolution(12)`, `analogWrite(D13, x)`). Mit Musterlösung,
  vier Stufen und Beschreibung, deutsch und englisch.
- **Signale** zeigt im Kinosaal unter der PWM an PA5 auch die Spannung nach dem RC-Glied.
- **Fehler in „Signale“ behoben:** Bei schneller PWM verschwanden nach einiger Zeit die Pegelwechsel der langsamen Pins, z. B. der Taster am
  Flaschen-Förderband, und die Zeile zeigte dauernd LOW. Jetzt hat jeder Pin seinen eigenen Anteil am Speicher. Wo der Verlauf einer schnellen PWM
  nicht mehr gespeichert ist, bleibt eine Lücke.
- **Handbücher:** neuer Abschnitt 4.17 mit Startgerüst und Quelltext, die Abschnitte dahinter rücken um eins weiter.
- **Tests:** 15 neue, darunter ein Zyklenvergleich mit dem Kinosaal, dazu eine Prüfung der Oberfläche.

## 0.32.0 – 2026-12-24

- **`delay()` in einer Interrupt-Funktion:** Dort steht die Zeit still, und das Programm wartet endlos. Bisher stand in der Plakette „Läuft“, jetzt
  „Hängt“, und das Kärtchen nennt den Grund. Das gilt auch, wenn die Funktion auf eine Variable wartet, die ein anderer Interrupt setzen soll.
- **Schmale Fenster** (unter 700 Bildpunkten, z. B. VS Code neben dem Code): Die Leiste links beginnt eingeklappt, damit die Zeichnung mehr Platz
  hat. Mit « und » stellt man sie um, ELAM merkt sich das.
- **Besser lesbar, z. B. am Beamer:** Graue Angaben im Prozessor (Adressen, Maschinencode, Registernamen, Stack, Pipeline) sind kräftiger, farbige
  Hinweise im hellen Farbschema dunkler.
- **Kopfleiste:** Start/Pause bleibt bei jeder Fensterbreite am selben Platz. Bisher sprang die Taste in schmalen und mittelbreiten Fenstern beim
  Drücken zur Seite, und die Leiste wurde höher oder niedriger. Keine Taste überdeckt eine andere oder bricht in zwei Zeilen um.
- **Kleinere Anzeigefehler:** Die Zahlen der Zeitachse in „Signale“ überlappen in schmalen Ansichten nicht mehr. Die Angaben zum Zustand ragen in
  schmalen Fenstern nicht mehr links hinaus. „Pins“ zeigt im Standby alle Pins hochohmig statt als Eingang. In der HTML-Datei steht im
  Programm-Menü „noch keins geladen“ statt eines Hinweises auf PlatformIO.
- **Handbücher:** neue Zeile zu „Hängt“ in 3.2.
- **Tests:** 6 neue, dazu Prüfungen für Kontrast, Zeitachse und Kopfleiste bei allen Fensterbreiten.

## 0.31.1 – 2026-12-24

Fehler aus einem ausführlichen Test. Wer 0.31.0 in VS Code installiert hat, sollte wechseln.

- **Zwei Korrekturen fehlten in der Erweiterung 0.31.0**, weil sie zu früh gebaut war (die HTML-Datei war richtig): Wer im Lauf von „max“ auf 1×
  zurückstellt, hat jetzt auch in VS Code wirklich 1×, und „Hängt“ nennt die richtige Funktion.
- **Kein falscher Hinweis „Hängt“** mehr, wenn ein Programm bei gesperrten Interrupts selbst einen Taster oder ein Flag abfragt, z. B. mit
  `digitalRead()` oder `SPI.transfer()`.
- **Tempo „max“ und Einzelschritt:** ELAM stand mehrere Sekunden still, wenn ein Programm bis zu einem Uhr-Alarm in Tagen oder Wochen schläft.
- **Uhr (RTC) mit LSI** läuft nach einem Neustart durch Programm oder Watchdog weiter.
- **Prozessor:** `static`-Variablen in Funktionen tragen ihren Namen, z. B. `loop()::letzter`. Bisher hießen alle wie die Funktion.
- **Schmale Fenster** (VS Code neben dem Code, Handy): Die Seite läuft nicht mehr quer, und alle Tasten bleiben im Fenster. Im Timer liegen die
  Tabellen der beiden Rechner nicht mehr übereinander.
- **Versuchsaufbau:** Strg + Z nimmt immer eine sichtbare Änderung zurück. Bisher zählte auch ein Bauteil, das wieder an seinem alten Platz einrastete.
- **Kleinere Fehler:** Text am I2C-Dreieck, Namen einiger C++-Funktionen mit Templates, Taster und Schalter für Vorleseprogramme.
- **Tests:** 10 neue, dazu zufällige Bedienung der Oberfläche und des Versuchsaufbaus und ein Abgleich der Downloads mit dem Quelltext.

## 0.31.0 – 2026-12-24

- **Gesperrte Interrupts:** Wartet ein Programm nach `noInterrupts()` endlos, z. B. in `delay()`, zeigt die Plakette „Hängt“ und das Kärtchen
  den Grund. Kurze Sperren und lange Rechnungen meldet ELAM nicht.
- **Voller Stack:** Zeit, PWM und Lernsituation laufen danach weiter wie auf der Platine, und Start und Pause bleiben bedienbar.
- **Tiefschlaf:** Stop, Standby und Shutdown mit Aufwachen durch Pin, Uhr oder Watchdog. Die Plakette zeigt „☾ Schläft“.
- **Uhr (RTC) und Fenster-Watchdog (WWDG)** sind nachgebildet, auch mit den Bibliotheken STM32duino RTC und STM32duino Low Power.
- **Flaschen-Förderband (PWM):** Die vier Taster haben Panels und erscheinen mit Namen in „Signale“.
- **I2C-Pins als Push-Pull:** Ein Dreieck am Panel und ein Satz unter „Pins“ weisen darauf hin.
- **MQTT** hat ein eigenes Zeichen, ⇄ steht nur noch für „Seiten tauschen“.
- **C++-Namen mit Templates** sind im Prozessor lesbar, z. B. `begrenze<int>(int, int, int)`.
- **Schneller:** Rechnende Programme laufen rund 1,5-mal so schnell wie in 0.27.0. Das Tempo, das 0.28.0 gekostet hatte, ist damit wieder da.
- **Fehler behoben:** „Pins“ behauptete bei PWM, I2C, SPI und UART, der Baustein sei nicht nachgebildet. Wer das Tempo im Lauf von „max“ auf 1×
  zurückstellte, blieb bei „max“.
- **Handbücher:** neuer Abschnitt B.5 „Uhr und Tiefschlaf“, Ergänzungen in 3.2 und 3.4.
- **Tests:** 18 neue, dazu vier Zyklenvergleiche mit Tiefschlaf, Uhr, gesperrten Interrupts und vollem Stack.

## 0.30.0 – 2026-12-23

- **Konsole mit Eingabe:** In der aufgeklappten Konsole steht ein Feld, das Text an das Programm schickt (`Serial.read()`). Die Zeichen kommen
  wie auf der Platine mit der eingestellten Baudrate an. Zeilenende wie in der Arduino IDE, ↑ holt frühere Eingaben zurück.
- **Programm hängt:** Kommt ein Programm nicht mehr weiter, zeigt die Plakette „Hängt“ und das Kärtchen den Grund: Die Bibliothek hält wegen
  eines falschen Werts an, z. B. nach `analogWriteResolution(0)`, ein Interrupt hat keine Funktion, oder er läuft ohne Pause, weil sein Flag
  gesetzt bleibt. `while (1);` im eigenen Programm meldet ELAM nicht.
- **`EEPROM.write()` speichert:** ELAM bildet das Löschen und Schreiben des Flash nach, auch die Dauer (rund 44 ms je Aufruf). Die Werte
  überstehen Reset, Neustart und Watchdog. Beim Laden eines Programms ist der Speicher wieder leer.
- **Watchdog und Neustart:** `IWatchdog` und `NVIC_SystemReset()` starten das Programm neu, ohne dass Zeit und Konsole von vorn beginnen.
  `IWatchdog.isReset()` erkennt die Ursache.
- **Schlafmodus:** `HAL_PWR_EnterSLEEPMode()` läuft. Stop und Standby bildet ELAM weiterhin nicht nach, das Kärtchen sagt es.
- **Handbücher:** neuer Teil „Wenn dein Programm hängt“ (3.2), neuer Abschnitt B.4 „EEPROM, Watchdog und Neustart“, Eingabe in der Konsole (3.2, B.2).
- **Tests:** 18 neue, dazu ein Zyklenvergleich mit EEPROM, Neustart und Watchdog.

## 0.29.0 – 2026-12-23

Neue Oberfläche: übersichtlicher, größer und mit weniger doppelten Angaben. Die Lernsituationen selbst sind unverändert.

- **Die Zeichnung füllt das Fenster**, auch im Fokus. Alles Weitere steht darunter in einer Zeile, und die Seite rollt nicht mehr.
- **Start und Pause sind eine Taste** an einem festen Platz; die Leertaste geht auch. Ist noch kein Programm geladen, führt „Programm wählen“ weiter.
- **Einzelheiten auf Klick:** Zyklen, PC, Geschwindigkeit und Datei zeigt die Zustandsanzeige, die Beschreibung öffnet sich rechts neben der Zeichnung.
- **Signale:** Jede Zeile trägt einen Namen, z. B. „PC7 · Servo“, auch die Eingänge der Lernsituationen erscheinen. Das Diagramm passt sich dem
  Fenster an, und es sind nur die Tasten zu sehen, die gerade etwas bewirken.
- **Versuchsaufbau:** 11 statt 16 Symbole beim Bearbeiten. Name, Öffnen, Speichern unter, Pins in Sketch übernehmen und Löschen stehen im
  Menü ⋯. Neu sind Strg + Y (Wiederholen), Strg + S und die Taste „● Speichern …“, sobald etwas nicht gespeichert ist. Bei einem Fehler
  klappt die Prüfung des Aufbaus von selbst auf.
- **Besser lesbar:** größere Schrift in den Zeichnungen und mehr Kontrast im hellen Design.
- **Geteilte Ansicht im schmalen Fenster:** Zeichnung und Diagramm stehen gleichzeitig im Fenster.
- **Fehler behoben:** Die Konsole behielt beim Wechsel den Text der vorigen Lernsituation. In „Signale“ fehlten Eingänge (Codeschloss,
  Bahnübergang, Förderband mit Zähler, Markise, Wetterstation). In „Pins“ blieb nach dem Wechsel ein unbenutzter Pin ausgewählt. Im Timer
  ragten zwei Texte aus ihren Kästen. Neue Beschriftungen im Versuchsaufbau waren im hellen Design kaum zu sehen.
- **Handbücher:** Kapitel 2.6, 3 und 5 angepasst, Bilder der Oberfläche und alle Signalbilder in Kapitel 4 neu.

## 0.28.0 – 2026-12-23

- **Programm abgestürzt:** Bei einem HardFault wird die Plakette in der Kopfleiste rot, und ein Kärtchen nennt die Funktion, den Grund und
  eine häufige Ursache, z. B. „`eintragen()` greift auf 0x200060B4 zu. Dort ist kein Speicher. Oft ist ein Array-Index zu groß.“ Ein Knopf
  springt zum Befehl im Prozessor. Auch ein Programm für ein anderes Board und Teile des Controllers, die ELAM nicht nachbildet, erkennt es.
- **`Serial` dauert so lange wie auf der Platine:** 960 Zeichen je Sekunde bei 9600 Baud. Ist der Sendepuffer voll (64 Zeichen), wartet
  `Serial.print()`. Programme, die in jeder Runde etwas ausgeben, laufen deshalb jetzt in Echtzeit (vorher zum Teil mit einem Zehntel).
- **UART nach dem Referenzhandbuch:** Sendepuffer, FIFO und ihre Flags, Überlauf beim Empfang (ORE), Dauer aus Baudrate, Daten- und Stoppbits.
- **Wetterstation, Fehler behoben:** Die Musterlösung gibt jeden AT-Befehl zuerst auf der Konsole aus und sendet ihn dann ans Modul.
  In der alten Reihenfolge konnte die Antwort verloren gehen („keine Antwort“), wenn die Konsole auf ihren vollen Puffer wartete.
- **Prozessor:** Namen von C++-Funktionen sind lesbar, z. B. `HardwareSerial::write(unsigned char)`.
- **Tempo „max“ und Einzelschritt, Fehler behoben:** Schläft die CPU (`wfi`) und läuft kein Timer, sprang die simulierte Zeit auf unendlich.
  Betroffen waren nur Programme ohne Arduino-Framework.
- **Handbücher:** neuer Teil „Wenn dein Programm abstürzt“ in Kapitel 3.2, Tipps zur Konsole (2.9, B.3) und zur Wetterstation (4.18, D.18).
- **Tests:** über 20 neue, darunter ein unabhängiges Zeitmodell für die serielle Übertragung und 14 typische Programmierfehler.

## 0.27.0 – 2026-12-23

Die Erweiterung für VS Code und die HTML-Datei haben ab jetzt dieselbe Versionsnummer. Diese Version behebt Fehler aus einem ausführlichen Test.

- **Versuchsaufbau, Fehler behoben:** LEDs und Dioden in Reihe leiten, ebenso ein BC547 mit Last am Emitter. Interne Pull-ups und Pull-downs
  wirken auch, wenn ein Bauteil den Pegel schon festlegt (z. B. `INPUT_PULLUP` mit LDR gegen GND). Schnelle RC-Glieder (τ unter 50 µs)
  schalten den Eingang zur richtigen Zeit. Die Leiste am ausgewählten Bauteil verschwindet beim Wechsel der Ansicht (vorher löschte sie
  dort weiter). Beschädigte `.elam`-Dateien bringen ELAM nicht mehr zum Absturz.
- **Programmierfehler zeigen sich wie auf der Platine:** I2C-Bausteine antworten nur, wenn SDA und SCL eingestellt und nicht vertauscht sind.
  Ein externer Interrupt auf Registerebene, der sein Flag nicht löscht, läuft endlos. Ein gesperrter Interrupt läuft nicht mehr an.
- **Programme bleiben nicht mehr hängen:** I2C mit einem neuen START oder STOP mitten im Telegramm, `Wire.requestFrom(adresse, anzahl, false)`
  und `EEPROM.read()`.
- **Schneller:** Programme, die ohne Pause nur Taster abfragen, laufen in Echtzeit (vorher mit etwa einem Fünftel). Programme mit `analogRead()`
  in jeder Runde laufen etwa 1,6-mal so schnell, ununterbrochener SPI-Betrieb etwa 3-mal.
- **Genauer nach dem Referenzhandbuch:** zentrierte PWM, Flags und Vorladung der Timer, SysTick (auch mit HCLK/8), Zyklenzahlen der Befehle,
  Überlauf und Fehler-Interrupt des SPI, CRC-8 und CRC-7, Empfangs-Interrupt des UART.
- **Wetterstation:** „°C“ und Umlaute kommen richtig an, `ATE0` und `ATE1` funktionieren, `AT+MQTTSUB?` zeigt die eingestellte QoS.
- **Tests:** rund 90 neue, darunter Vergleiche mit einem unabhängigen Emulator, alle 148 Pinfunktionen und Zufallsschaltungen.
- **Handbücher und Musterlösungen:** Tipps zum Tempo angepasst.

## 0.26.0 – 2026-12-23 (Browser)

- **ELAM im Browser:** eine einzelne HTML-Datei ohne Installation, ohne VS Code und ohne Internet (`download/elam-html-0.26.0.zip`), mit allen
  Lernsituationen, Musterlösungen und dem Versuchsaufbau, auf Deutsch und Englisch, hell und dunkel, auch mit dem Finger bedienbar.
  Eigene Programme (`.elf`) und Aufbauten (`.elam`) zieht man ins Fenster.
- **Handbücher** (deutsch und englisch): neuer Abschnitt 2.10 „ELAM im Browser (ohne VS Code)“, Hinweise in 2.1, 2.5, 2.8, 5.3, 5.5 und 5.7.
- Die Erweiterung für VS Code bleibt bei 0.25.0.

## 0.25.0 – 2026-12-23

- **Deutsch und Englisch:** Der Knopf mit der Weltkugel unten in der linken Leiste schaltet die ganze Oberfläche um: Lernsituationen,
  Beobachten, Prozessor, Versuchsaufbau, Bauteilbeschreibungen und Befehlspalette. Die Simulation läuft dabei weiter. ELAM startet
  auf Deutsch und merkt sich die Wahl (Einstellung `m0plus.language`).
- **Codes auf Englisch:** Beispielcodes der Bauteile, Quelltexte der Musterlösungen (`loesungen/quellen/en`) und Vorlagen
  (`sketches/template-blinkly`, `sketches/template-arduino`). Übersetzt sind Kommentare und Ausgaben, die Variablennamen bleiben.
- **Englisches Handbuch** `docs/ELAM-Manual.pdf` (Quelle `docs/ELAM-Manual.odt`) mit englischen Bildern und ein **englisches README**.
- Deutsches Handbuch: Hinweis auf den Sprachknopf, Bilder erneuert.
- **Fehler behoben:** Beim Wechsel zu einem Aufbau mit LM75 oder BH1750, während ein anderer lief, brach das Zeichnen ab. In der linken
  Leiste blieb der alte Name stehen. Im Bereich MQTT schien in der Paketliste die Zeit durch die Kopfzeile.
- Markierte Felder in Codespeicher, Stack und MQTT-Paket bleiben stehen, solange sich der Stand nicht ändert.

## 0.24.0 – 2026-12-22

- **5 neue Bauteile im Versuchsaufbau** (jetzt 41): Schieberegister 74HC165 (8 Eingänge), A/D-Wandler MCP3008,
  LED-Matrix 8×8 mit MAX7219, Pegelwandler 74HCT125 und Spule (100 µH bis 100 mH), jeweils mit Beschreibung,
  Besonderheiten und Beispielcode.
- **Schwingkreise:** Die Spule wird mit Wicklungswiderstand, Kernverlusten und Eigenkapazität gerechnet. Messspitzen
  zeigen in „Signale“ auch negative Spannungen und Spannungen über 3,3 V.
- **Neue Startseite:** Elam mit zwei Tafeln. Sie öffnen die Ampel und den zuletzt benutzten Versuchsaufbau.
  „Los geht’s“ zeigt die ersten drei Schritte. Die Tipps für den Simulator stehen jetzt im Handbuch.
- **Neues Beispiel** `sketches/aufbau-matrix`: Ein Poti am MCP3008 steuert die LED-Matrix, DIP-Schalter wählen Ansicht
  und Helligkeit.
- **Prüfung des Aufbaus** meldet zusätzlich: 3,3-V-Signale an der LED-Matrix, zwei Ausgänge an einer Leitung, fehlende
  Freilaufdiode an der Spule, zu schnellen SPI-Takt und mehr als 500 mA aus dem 5-V-Anschluss.
- **Schneller:** Versuchsaufbauten mit SPI laufen etwa doppelt so schnell.
- **Fehler behoben (Simulator-Kern):** Über SPI gelesene Bytes waren manchmal falsch, wenn während der Übertragung ein
  Interrupt kam.
- **Handbuch:** neue Kapitel 2.9 „Tipps für den Simulator“, 5.11 „SPI-Bausteine: die Matrixanzeige“ und 5.12
  „Schwingkreis mit Spule und Kondensator“, Anhang E.37 bis E.41.

## 0.23.0 – 2026-12-22

- **4 neue I2C-Bauteile im Versuchsaufbau** (jetzt 36): Temperatursensor LM75, Lichtsensor BH1750, Echtzeituhr DS3231
  und EEPROM 24C02, jeweils mit Beschreibung, Besonderheiten und Beispielcode nur mit `Wire`.
- **Wertanzeige am Bauteil:** Auf der Fläche steht im Lauf nur noch der kurze Name. Wert, I2C-Adresse und Strom erscheinen,
  wenn der Zeiger auf dem Bauteil steht. Ein Klick hält die Anzeige fest.
- **Bedienung ohne Mausrad:** Poti und Sensoren stellt man am Regler oder mit − und + ein, den Drehgeber mit zwei Pfeilen.
  Ziehen und Mausrad gehen weiterhin.
- **EEPROM:** „Inhalt ansehen“ zeigt alle 256 Bytes als Hex-Tabelle, die im Lauf mitläuft. Der Inhalt bleibt bei Reset und
  neuem Programm erhalten, bis ELAM geschlossen wird.
- **Uhr DS3231:** Startzeit wählbar (PC-Zeit, feste Zeit oder nicht gestellt). Sie läuft mit der Simulationszeit, Alarme
  und Rechtecksignal wirken auf den Ausgang SQW.
- **Prüfung des Aufbaus** meldet gleiche I2C-Adressen am selben Bus.
- **Neues Beispiel** `sketches/aufbau-datenlogger`: Uhrzeit und Temperatur alle 10 s im EEPROM speichern.
- **Fehler behoben (Simulator-Kern):** Das Lesen von zwei oder mehr Bytes über I2C blieb nach dem ersten Byte stehen.
- **Handbuch:** Kapitel 5.1 „Werte ablesen und einstellen“, neues Kapitel 5.10 „Uhr und Speicher: der Datenlogger“,
  Anhang E.33 bis E.36, Bilder des Versuchsaufbaus neu.

## 0.22.0 – 2026-12-22

- **13 neue Bauteile im Versuchsaufbau** (jetzt 32): Kondensator, Timer TLC555, DIP-Schalter 8-fach, Endschalter,
  Gabellichtschranke, Bewegungsmelder HC-SR501, Drehgeber KY-040, Ultraschallsensor HC-SR04P, Diode 1N4148,
  Transistor BC547, Kleinmotor, Motortreiber DRV8833 und Schrittmotor 28BYJ-48 mit ULN2003.
- **Zeitabhängige Schaltungsrechnung:** Kondensatoren laden und entladen sich über die Widerstände im Aufbau (τ = R · C).
- **Messspitzen:** Rechtsklick auf eine Leitung setzt im Lauf eine Messspitze mit Spannungsanzeige. „Signale“ zeigt ihren
  Verlauf als Kurve von 0 bis 3,3 V.
- **Signale** zeigt im Versuchsaufbau auch Eingänge, beschriftet mit dem angeschlossenen Bauteil. Der Tooltip am Bauteil
  nennt den Strom.
- **Digitaleingänge** schalten mit Hysterese (1,75 V / 1,55 V). Liegt die Spannung länger zwischen 0,99 V und 2,31 V,
  warnt die Prüfung des Aufbaus.
- **PWM an D10 und D11:** `analogWrite` gibt dort jetzt PWM aus (Gegentaktausgänge TIM1_CH2N und TIM1_CH1N).
- **Bauteilbeschreibungen** haben den Abschnitt „Besonderheiten“ (neue Bauteile und RGB-LED): Unterschiede zum echten
  Bauteil und Fallen beim Programmieren.
- **Zwei neue Beispiele:** `sketches/aufbau-555` (Takt mit dem TLC555 messen) und `sketches/aufbau-aktoren`
  (Motor mit Zeigerinstrument).
- **Handbuch:** neues Kapitel 5.9 „Messen im Versuchsaufbau“, Anhang E.20 bis E.32 für die neuen Bauteile, Hinweise zu
  `pulseIn` und zu gemeinsamen Timer-Kanälen.

## Handbuch – 2026-12-21

- Kapitel 4: alle Bilder der Lernsituationen neu (aktuelle Pin-Schilder, Signale ohne zweite Zeile „Ausgang“).
- Die Schülerfassung (Stand 0.16) ist entfernt.
- Die Quelle `docs/ELAM-Handbuch.odt` liegt wieder im Repo (zum Bearbeiten, das PDF wird daraus erzeugt).

## 0.21.0 – 2026-12-20

- **Pin-Schilder** in den Lernsituationen zeigen unter dem Pin ein Funktionswort, z. B. **PA9** / **Motor**,
  **PA11** / **Rot**, **PC7** / **Wind** – kein Nachschlagen mehr. GND bleibt ohne Wort.
- **Versuchsaufbau öffnet eingepasst:** Der ganze Aufbau füllt die Fläche, auch wenn VS Code das Fenster erst nach dem
  Öffnen auf seine Größe bringt (vorher klein oben links). Das gilt auch beim erneuten Öffnen, bis man selbst zoomt,
  scrollt oder klickt.
- **Bauteile ziehen im Bearbeiten-Modus** geht jetzt in jedem Werkzeug, auch bei **Verdrahten** (ein Klick auf einen
  Anschluss beginnt weiter einen Draht). Die Taste „Auswählen und verschieben“ entfällt; Verdrahten bzw. Text noch
  einmal anklicken oder Esc schaltet zurück.
- **Prüfung des Aufbaus** zeigt zugeklappt nur Symbole mit Anzahl: ✓ in Ordnung, ✕ Fehler, ⚠ Warnungen, ⓘ Hinweise
  (Text im Tooltip). Aufgeklappt stehen die Meldungen wie bisher. Das Warndreieck in der Menüleiste und in der Kopfleiste
  entfällt (stand doppelt); in der Zeichnung bleibt das kleine Dreieck am betroffenen Bauteil.
- **Wetterstation:** RX/TX stehen nur noch an den Pin-Schildern, nicht zusätzlich am WLAN-Modul.
- **Musterlösung „Markise mit Windwächter“** ist jetzt veröffentlicht: eingebaut (Menü Eigenes Programm ▾ → Musterlösung),
  Quelltext `sketches/loesungen/loesung_markise.cpp`, im Handbuch Abschnitt „Musterlösung“ in 4.11 und Anhang D.11.
  Damit laufen auch die Markise-Tests.

## 0.20.0 – 2026-12-17

So wenig Text wie möglich auf der Oberfläche – Erklärungen und Bedienhinweise stehen im Handbuch.

- **Geteilte Ansicht:** Die zweite Hälfte hat oben eine schmale Leiste mit ihrem Namen und **✕**; das ✕ schließt sie,
  die Lernsituation bzw. der Versuchsaufbau bleibt. „Geteilte Ansicht beenden“ im Menü ◫ ▾ entfällt.
- **Versuchsaufbau:** Die Arbeitsfläche ist randlos (ohne Rahmen und Schatten). Beim Öffnen wird der ganze Aufbau
  eingepasst. Die Aufgabe steht nicht mehr über der Fläche, sondern unter **▸ Beschreibung**. In der Menüleiste
  entfallen der Hinweistext rechts und der Papierkorb (Löschen über die Leiste am Bauteil, das Kontextmenü oder Entf);
  neu ist die Taste **Versuchsaufbau löschen …** hinter 💾. Das Etikett-Menü enthält nur noch Name und Aufgabe.
  Die Liste „Bedienung“ steht nur noch im Handbuch.
- **Leiste:** Die Unterzeilen (benutzte Pins, „n Pins im Einsatz“, „TIMx aktiv“) entfallen.
- **Lernsituationen:** Pin-Schilder zeigen nur den Pin (z. B. **PA11** statt „PA11 · Port A · rot“). Erklärtexte und
  Bedienhinweise in den Zeichnungen entfallen; Messwerte und Statuszeilen bleiben. In der Wetterstation stehen
  UART-Protokoll, Client-IDs, Abonnements und Retain-Nachrichten nur noch im Bereich **MQTT**.
- **Signale:** Die graue Infozeile, das ⓘ, der Hinweis zu Serial/USART2 und „Ausgang/Eingang“ unter den Pin-Namen
  entfallen (Tooltip am Pin-Namen); beim Überfahren steht die Zeit am Mauszeiger.
- **Konsole** bleibt eingeklappt, bis man sie öffnet. **Zustand, Zeit, Zyklen, PC, Geschwindigkeit und Datei** stehen
  eingeklappt unter **▸ Details**.
- **Timer:** Das Blockschaltbild zeigt nur Überschriften und Werte. Das Kästchen **Details** blendet Zusatzangaben und
  die Erklärklappen ein; beide Rechner sind eingeklappt.

## 0.19.1 – 2026-12-17

- **Geteilte Ansicht über die Kopfleiste:** Die Taste **◫ ▾** (eigenes Segment hinter ▶ ❚❚ ⟲ und dem Tempo) öffnet ein
  Menü, welche Ansicht in die zweite Hälfte kommt – Signale, Pins, Timer, MQTT (nur Wetterstation) oder Prozessor;
  die offene trägt ein Häkchen, darunter „Geteilte Ansicht beenden“ (behält die linke Hälfte). **⇄ Seiten tauschen**
  steht direkt daneben und erscheint nur bei offener Teilung; im schmalen Fenster tauscht es oben und unten. Vorher
  sahen ⇆ (öffnen) und ⇄ (tauschen) in der Titelzeile fast gleich aus. In der geteilten Ansicht entfällt die Titelzeile.
- **Startseite entlastet:** Die Karte „So ist ELAM aufgebaut“ mit den Gruppen-Knöpfen, der Hinweisabsatz, der Knopf
  „Los geht’s →“ und die Zeile „Keine Firmware geladen.“ entfallen. „So geht’s“ hat je Werkzeug drei kurze Schritte, der
  Untertitel ist kürzer, die Tipps heißen „Tipps für den Simulator“ und bleiben eingeklappt.

## 0.19.0 – 2026-12-17

Oberfläche entlastet nach den Apple Human Interface Guidelines – weniger Text und Knöpfe, gleiche Funktionen.

- **Kopfleiste in drei Gruppen:** links die Lernsituation (ohne Überschrift darüber), in der Mitte ▶ ❚❚ ⟲ und das
  Tempo ohne Rahmen – nur **▶ Start** ist hervorgehoben –, rechts Zustand, **Eigenes Programm ▾** und **⤢ Fokus**.
- **Musterlösung im Programm-Menü:** „Eigenes Programm“ und „Musterlösung“ stehen als Menüpunkte mit Häkchen
  untereinander (das Kästchen entfällt); die Taste zeigt, welches gerade geladen ist.
- **Ort nur einmal:** In Signale, Pins, Timer, MQTT und Prozessor steht oben „‹ <Lernsituation>“ als Rückweg und der
  Bereich als Titel (statt Rückweg-Knopf plus Pfadzeile). Geteilte Ansicht mit Symbolen: ⇆ öffnen, ⇄ tauschen, ✕ beenden.
- **Hinweise nur bei Bedarf:** Die Chips „Dazu ansehen“ entfallen (die Leiste zeigt mit grünem Punkt, was benutzt wird);
  feste Untertitel in der Leiste entfallen; die **Konsole** ist eingeklappt, bis die Firmware etwas ausgibt, und öffnet
  sich dann selbst.
- **Kürzere Texte:** „Beschreibung“ statt „Beschreibung: Ein-/Ausgänge und Zeitverhalten“, „«“ statt „Leiste einklappen“;
  Erklärungen in den Tooltips.
- **Neu: Fokus-/Beamermodus** (⤢ oder Taste F): nur die Lernsituation bzw. der Versuchsaufbau; oben rechts eine kleine
  Leiste mit ▶ ❚❚, Zustand und „✕ Fokus beenden“ (auch Esc), die nach 3 s ohne Mausbewegung blass wird.
- Das Projekt liegt jetzt auf **GitHub** (`kr-ax/elam`); Downloads im Ordner `download/`.

## 0.18.2 – 2026-12-16

- **Fehler behoben: I2C im Versuchsaufbau.** Bei LCD 1602 und PCF8574 zeigte „Signale“ je Übertragung nur den START,
  danach blieben SCL/SDA LOW. Ursache: Der Versuchsaufbau nahm den Pull-up der Leitung weg, solange der Controller sie
  LOW zog; ließ der Open-Drain-Ausgang los, kam keine Flanke und damit keine Neuberechnung. Jetzt erscheinen alle Bits
  und Bytes (Adresse, Daten, ACK/NACK) wie in der Lernsituation I2C-Ampel. I2C-Leitungen gelten nicht mehr als PWM.
  Neuer Test `test/aufbau-i2c.test.ts`.
- **Kopfleiste nach den Apple Human Interface Guidelines, eine Zeile:** ▶ ❚❚ ⟲ als Symbole (mit Tooltip) und das
  **Tempo** als Pop-up in derselben Gruppe; das Programm hat eine eigene Taste **Eigenes Programm ▾** (Datei und
  Herkunft im Tooltip, Menü „Anderes Programm laden …“ und „Automatisch suchen“); das Kästchen **Musterlösung**
  bleibt daneben (angehakt: Programm-Taste ausgegraut). Das Menü „Tempo ▾“ entfällt.
- **Nach dem Bauen nicht mehr automatisch starten:** Neue Firmware (PlatformIO/Arduino IDE) und die Musterlösung werden
  nur geladen; die Plakette zeigt „Neu geladen · ▶ Start drücken“.
- **Geteilte Ansicht** (bisher „Nebeneinander“): Knopf „⇆ Geteilte Ansicht“, neu **„⇄ Seiten tauschen“** (wird
  gemerkt); **„✕ Geteilte Ansicht beenden“ behält jetzt die linke Hälfte** (bisher die rechte).
- **Bauteilbeschreibung als Blatt im ELAM-Fenster** (✕ oder Esc schließt, „↗ In eigenem Fenster“ wie bisher). Das
  zweite VS-Code-Fenster verdeckte in der geteilten Ansicht die rechte Hälfte, und der Versuchsaufbau ließ sich nicht
  mehr scrollen.
- **Doppelklick auf `.elam`:** nur noch die Abfrage im Tab („Wie möchtest du den Versuchsaufbau öffnen?“); ELAM öffnet
  sich erst mit **Im ELAM-Fenster öffnen**, danach schließt sich der Tab (bisher zwei Fenster auf einmal).
- **`.elam`-Dateien nur mit ASCII-Zeichen (Format 2):** Schlüssel `draehte`, Farben `gruen`, `weiss`, `tuerkis`; Umlaute
  in Titel, Aufgabe und Beschriftungen als `\u00e4` usw. Ältere Dateien (`"drähte"`, `"grün"`) werden weiter gelesen und
  beim nächsten Speichern umgeschrieben. Vorlagen und Beispiele umgestellt.
- **Platine im Versuchsaufbau:** Innenreihen von CN7/CN10 vollständig beschriftet (Port-Pin bzw. GND/5V/NC …).
  Das nachgebildete „ST“-Logo ist entfernt, der Kreis „STM32“ ist neutral grau. Markenhinweis ergänzt: ELAM ist kein
  Produkt von STMicroelectronics und steht in keiner Verbindung zu ST.
- **Pegel-Kürzel H/L/PWM/~ an den Stiften entfernt** (Leitungsfarbe und Strichelung zeigen den Pegel); ⚡ bei
  Kurzschluss bleibt. Neu: Tooltip an jeder Leitung mit Pegel, Pin, Spannung und Strom.
- README, Handbuch, Vorlagen-LIESMICH und Bilder angepasst; UI-Checks `nav18.py`, `split.py`, `aufbau.py` erweitert.

## 0.18.1 – 2026-12-15

- **Doppelklick auf eine `.elam`-Datei öffnet ELAM** mit diesem Versuchsaufbau (ELAM ist in VS Code das Standard-Programm
  für `*.elam`). Ist ELAM schon offen, kommt das Fenster nach vorn. Im Tab der Datei steht eine Karte mit Titel, Aufgabe,
  Bauteilen und den Knöpfen „Im ELAM-Fenster zeigen“ und „Als Text bearbeiten“ (Text weiter auch über „Öffnen mit …“).
  Dateien außerhalb des Projekts: dieselbe Rückfrage wie beim Öffnen über die Menüleiste (kopieren oder nur öffnen).
- **Vorlagen mit Versuchsaufbau:** `vorlage-blinkly/aufbau.elam` und `vorlage-arduino/Blinkly/aufbau.elam` –
  „Blinkly mit LED an D13“ (LED mit 220 Ω an PA5, blinkt mit LD4). So startet ELAM ganz ohne Befehlspalette.
- Fehlermeldung ohne Firmware nennt jetzt „Programm laden …“ im Menü Tempo ▾ (statt „ELF wählen …“).
- LIESMICH der Vorlagen, README und Handbuch (2.3, 2.5, 2.8, 5.1) angepasst.

## 0.18.0 – 15.12.2026

Neue Oberfläche nach den Apple Human Interface Guidelines: weniger auf einmal, Funktionen am Objekt, Information nie
nur über Farbe, Fehlermeldungen mit Handlungsanweisung.

- **Menüführung:** Links steht die offene Lernsituation (bzw. der Versuchsaufbau) mit Namen – „Sketch“ entfällt.
  Darunter **Beobachten:** *Signale* (bisher Timing), *Pins* (bisher Prozessor › Pinout), *Timer* (bisher
  Prozessor › Timer) und *MQTT* (nur bei der Wetterstation); unter **Für Fortgeschrittene** der *Prozessor*
  (Assembler, Codespeicher, Stack, Pipeline). Ein grüner Punkt mit Text zeigt, was das Programm benutzt
  („TIM3 aktiv“, „3 Pins im Einsatz“).
- **Dazu ansehen:** Über der Lernsituation führen Knöpfe direkt zu Timer, Signalen und Pins (mit Vorauswahl);
  „‹ Zurück zur Lernsituation“ führt zurück. Ein Klick auf ein Pinschild der Anlage öffnet *Pins* mit diesem Pin.
- **Nebeneinander:** „⇆ Neben die Lernsituation“ (im Pfad oben oder als „⇆“ bei „Dazu ansehen“) zeigt links die
  Lernsituation und rechts Signale, Pins, Timer, MQTT oder den Prozessor – beide laufen gleichzeitig, die
  Lernsituation bleibt bedienbar. Die Trennleiste lässt sich ziehen (30 … 70 %, Doppelklick = halbe-halbe); bei
  schmalem Fenster stehen beide Hälften untereinander. Timer-Rechner und Pin-Details ordnen sich dabei untereinander an.
- **Kopfleiste in einer Zeile:** Lernsituation, Start/Pause/Reset als Gruppe, Zustand als Plakette mit Zeichen,
  Wort und Zeit („● Läuft · 0,73 s“). Tempo und „Programm laden …“ (bisher „ELF wählen …“) im Menü *Tempo ▾*;
  „Musterlösung“ erscheint nur, wenn es eine gibt. Fehlermeldungen stehen als eigene Zeile darunter.
- **Startseite:** Karte der Struktur in denselben Begriffen wie die Leiste (ersetzt „Was du hier findest“).
- **Prozessor:** „Einzelschritt“ und „Aufruf am Stück“ (bisher „Schritt über“) gehen ohne vorheriges Einschalten;
  das Kästchen heißt jetzt „Haltepunkte beachten“.
- **Versuchsaufbau – Prüfung des Aufbaus:** aufklappbarer Kasten unter der Zeichnung. Jede Zeile nennt die Stufe mit
  Zeichen und Wort (✖ Fehler, ! Warnung, i Hinweis), sagt „So behebst du es: …“ und springt mit „Zeigen“ zum Bauteil
  (gelber Rahmen). Bei Warnungen oder Fehlern zeigt ein gelbes Dreieck mit Anzahl in der Menüleiste und in der
  Kopfleiste darauf; betroffene Bauteile tragen ein kleines Dreieck.
- **Versuchsaufbau – Werkzeuge am Bauteil:** Über dem ausgewählten Bauteil erscheint eine Leiste mit
  „Eigenschaften …“ (öffnet alle Einstellungen wie das Kontextmenü), Beschreibung, Drehen, Bezeichnung und Löschen;
  im Lauf beim Überfahren „Beschreibung“. Eine angeklickte Leitung bekommt ihre eigene Leiste (Farbe …, Knicke weg,
  Löschen); ein Klick auf eine Leitung während des Laufs beginnt das Bearbeiten mit dieser Leitung. Bauteilbezeichnungen lassen sich mit der
  Maus verschieben (gespeichert als `bez` in der `.elam`-Datei) und im Kontextmenü zurücksetzen.
- **Bauteilbeschreibungen** im eigenen Fenster neben dem Aufbau: Bild mit beschrifteten Anschlüssen, Daten,
  Funktionsweise, Anschließen, Bedienung in ELAM und Beispielcode (STM32duino) mit „Im Editor öffnen“ und
  „Kopieren“ – für alle 19 Bauteile. Die Beispiele sind mit PlatformIO und Core 3.1.0 gebaut und in ELAM geprüft.
- **Versuchsaufbau – Darstellung:** Zeichenfläche und Bibliothek folgen dem hellen Theme; Pegel-Kürzel H, L, PWM, ~
  (⚡ bei Kurzschluss) an den Leitungsenden der Platine; deutlichere USER-LED „LD4 USER“ mit Leuchtschein; kräftigere
  Schrift und Symbole.
- **Raster:** Alle Stifte der Platine, Beinchen der Bauteile und Löcher von Steckbrett und Verteiler liegen auf dem
  Raster 2,54 mm (18 Zeichenpunkte), auch nach dem Drehen; alte Dateien rasten beim Laden ein. Leitungen zwischen
  Punkten gleicher Höhe sind waagrecht; die Leitungen zu 3,3 V und GND im neuen Aufbau laufen rechtwinklig.
- **Bezeichnungen** stehen in jeder Drehlage über den Beinchen (z. B. LED-Balken, 7-Segment-Anzeige).
- **Behoben:** Der blaue Taster B1 blieb bei gehaltener Maus nicht gedrückt (Versuchsaufbau und Platine der
  Lernsituationen); jetzt gedrückt bis zum Loslassen.
- **Schrittmotor:** Die Beschreibung erklärt den Halbschritt (Folge mit 8 Zuständen, Vergleich mit dem Vollschritt,
  Beispielcode).
- **Handbuch:** neue Begriffe und Bilder (Kapitel 2, 3 und 5), neuer Abschnitt 3.6 „Zwei Bereiche nebeneinander“,
  Halbschritt in 4.6, in Kapitel 5 Prüfung des Aufbaus, Werkzeugleiste am Bauteil und Bauteilbeschreibung, neuer
  Anhang E „Bauteile des Versuchsaufbaus“ mit allen Beschreibungen und Beispielprogrammen. Das Handbuch gibt es
  jetzt auch als PDF (`docs/ELAM-Handbuch.pdf`).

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
