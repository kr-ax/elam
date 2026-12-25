# 1 So benutzt du dieses Handbuch

ELAM ist dein Labor für Automatisierung und Mikrocontroller. Der Name steht für **E**ducational **L**ab for **A**utomation and **M**icrocontrollers. Du schreibst ein Programm, und ELAM führt es auf einem **simulierten NUCLEO-C031C6** aus – mit Ampeln, Motoren, Sensoren und Zügen, ganz ohne echte Hardware. Dieses Handbuch ist zum Nachschlagen gedacht.

| Kapitel | Was du dort findest |
|---|---|
| **2** | Installation und Aufbau: PlatformIO und ELAM einrichten, das erste Projekt bauen |
| **3** | Die Bereiche von ELAM, jeweils an einer Beispiel-Lernsituation erklärt |
| **4** | Alle 21 Lernsituationen mit Aufbau, Ein- und Ausgängen, Aufgaben, Tipps und Erläuterungen zur Musterlösung |
| **5** | Versuchsaufbau: eigene Schaltungen mit Bauteilen am NUCLEO zusammenstecken und simulieren |
| **Anhang** | Vorlage, Startgerüste, Pinübersicht, Befehle, Fachbegriffe, die Quelltexte der Musterlösungen und alle Bauteile des Versuchsaufbaus mit Beispielprogrammen |

### Zeichen in diesem Handbuch

In den Bildern zeigen **orange Pfeile mit Nummern** auf wichtige Stellen. Die Erklärung steht darunter, jeweils neben derselben Nummer.

- Schreibmaschinenschrift bedeutet: Programmcode, Befehle oder Dateinamen.
- ★ kennzeichnet Zusatzaufgaben für alle, die mehr wollen.
- **HIGH** (1) bedeutet 3,3 V, **LOW** (0) bedeutet 0 V.
- Eingang und Ausgang sind immer **aus Sicht des Mikrocontrollers** gemeint.

### In welcher Reihenfolge?

Beginne mit **Blinkly** und **Ampel**. Danach hilft dir die Zeile „Das solltest du vorher können“ am Anfang jeder Lernsituation.

Tabelle: Alle Lernsituationen im Überblick

| Nr. | Lernsituation | Gruppe | Schwierigkeit |
|---|---|---|---|
| **4.1** | Blinkly | GPIOs | ●○○○○ |
| **4.2** | Ampel | GPIOs | ●○○○○ |
| **4.3** | Ampel mit Kontaktschleife | GPIOs | ●●○○○ |
| **4.4** | Ampel mit Kontaktschleife und 7-Segment-Anzeige | GPIOs | ●●○○○ |
| **4.5** | Besucherzähler mit Taster | GPIOs | ●●○○○ |
| **4.6** | Schrittmotor mit H-Brücke | GPIOs | ●●○○○ |
| **4.7** | Codeschloss mit Matrixtastatur | GPIOs | ●●●○○ |
| **4.8** | Bahnübergang mit Zug | Timer | ●●●○○ |
| **4.9** | Drehzahlmessung mit Capture-Compare | Timer | ●●●○○ |
| **4.10** | Flaschen-Förderband mit Zähler | Timer | ●●●●○ |
| **4.11** | Markise mit Windwächter | Timer | ●●●●○ |
| **4.12** | Servomotor | PWM | ●●○○○ |
| **4.13** | Schranke mit Servo | PWM | ●○○○○ |
| **4.14** | Flaschen-Förderband | PWM | ●●○○○ |
| **4.15** | Wassertank mit Füllstandssensor | ADC | ●●○○○ |
| **4.16** | Dämmerungsschalter | ADC | ●●○○○ |
| **4.17** | Kinosaal mit dimmbarem Licht | DAC | ●●○○○ |
| **4.18** | Zutritt mit RFID-Karte | UART | ●●●○○ |
| **4.19** | Wetterstation mit MQTT | MQTT | ●●●●● |
| **4.20** | Meldeleuchten mit Schieberegister | SPI | ●●●○○ |
| **4.21** | Ampel über I2C-Portexpander | I2C | ●●●○○ |

::: tipp Zu den Musterlösungen

Zu jeder Lernsituation gibt es am Ende den Abschnitt **„Musterlösung“** mit Erklärungen und typischen Fehlern. Den vollständigen Quelltext findest du in **Anhang D**.

Probiere es zuerst selbst! In ELAM kannst du im Menü **Eigenes Programm ▾** die **Musterlösung** wählen. Dann siehst du, wie sich die fertige Anlage verhält, aber nicht den Quelltext.

:::

**Marken:** STM32, STM32duino und NUCLEO sind Marken bzw. Projekte von STMicroelectronics; Arm und Cortex sind Marken von Arm Limited. ELAM ist kein Produkt von STMicroelectronics und steht in keiner Verbindung zu ST. Die Platine ist vereinfacht nachgezeichnet, ohne Hersteller-Logos.
