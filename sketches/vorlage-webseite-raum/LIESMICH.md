# Machinula – Vorlage „Raum mit eigener Webseite“ (ab Version 0.36.0)

Der NUCLEO-C031C6 bietet über das WLAN-Modul ESP32-C3 eine Webseite an: Temperatur mit Verlauf ansehen, Licht dimmen, Steckdose (Relais)
schalten, Klappe (Servo) stellen. Wer noch keine Webseite auf dem Controller hatte, beginnt mit `vorlage-webseite-buttons`.

![Aufbau und Webseite](vorschau.png)

## Ohne Netz: Webseite in Machinula

Geht in der HTML-Version und in VS Code, ohne Internet, ohne Freigabe und bei jedem Tempo.

**HTML-Version, sofort ausprobieren:**

1. Machinula im Browser öffnen und die Datei `aufbau.machinula` aus diesem Ordner auf das Fenster ziehen.
2. Ebenso die Datei `firmware.elf`. Das ist das Programm, schon fertig gebaut.
3. **▶** drücken. Nach etwa 3 s steht in der Konsole `Webserver: ok`.
4. **Auf das WLAN-Modul klicken** oder tippen. Die Webseite erscheint neben dem Aufbau, und Regler und Schalter bewegen Licht, Relais und Servo.

Ohne Ziehen, z. B. auf dem Tablet: **Versuchsaufbau → ⋯ → Öffnen …** für den Aufbau, **▤ → Anderes Programm laden …** für das Programm.

**VS Code, mit eigenen Änderungen:**

1. Den Ordner öffnen und das Programm bauen (Häkchen ✓ unten in der Leiste von PlatformIO).
2. Doppelklick auf `aufbau.machinula`, dann **Im Machinula-Fenster öffnen**.
3. **▶** drücken und auf das WLAN-Modul klicken.

Die Seite sieht nur, wer vor diesem Machinula-Fenster sitzt. Machinula zeigt sie selbst an, denn ein Browser kann kein Server für andere sein.

## Mit Netz: Webseite für Handy und andere Rechner

Geht nur in VS Code.

1. Bauen und den Aufbau öffnen wie oben.
2. **Rechtsklick auf das WLAN-Modul → Echtes Netz.**
3. Tempo **1×** lassen und **▶** drücken.
4. Im Browser desselben Rechners **http://localhost:8081** öffnen.
5. Für Handy oder Nachbar-PC steht die Adresse am Modul: Zeiger darauf setzen, z. B. `http://192.168.1.23:8081`. Beide Geräte müssen im selben
   Netz sein, und die Firewall muss den Port durchlassen.

Der Klick auf das Modul zeigt die Seite weiterhin auch in Machinula. Es gibt kein Passwort: Jeder im selben Netz kann die Seite bedienen.

## Dateien

| Datei | Zweck |
|---|---|
| `src/main.cpp` | Programm: Sensor, Aktoren, Antworten an den Browser |
| `src/seite.h` | die Webseite in zwei Texten: `SEITE` (Inhalt und Aussehen) und `SKRIPT` (Verhalten) |
| `firmware.elf` | das fertig gebaute Programm, für die HTML-Version |
| `raum.html` | dieselbe Seite als Datei zum Gestalten, mit erfundenen Werten |
| `aufbau.machinula` | WLAN-Modul an D0/D1, TMP36 an A0, LED an D3, Relais an D8, Servo an D9 |

## So funktioniert es

Der Browser lädt die Seite einmal. Danach fragt das Skript jede Sekunde nach den Werten, Kurve und Regler zeichnet der Browser.

| Adresse | Wirkung |
|---|---|
| `/` und `/js` | Seite und Skript, getrennt wegen der Grenze von etwa 2500 Zeichen je Antwort |
| `/werte` | Temperatur;Licht;Relais;Klappe, z. B. `21.5;80;1;90` |
| `/l?80` | Licht 0 … 100 % |
| `/r?1` | Relais 0 oder 1 |
| `/s?120` | Klappe 0 … 180° |

## Einen weiteren Schalter ergänzen

Beispiel „Heizung“ an D4 (im Aufbau ein zweites Relais-Modul oder eine LED mit Vorwiderstand):

1. `SEITE`, unter die Zeile mit „Steckdose“:
   `<section>Heizung<button id="h" aria-label="Heizung"></button></section>`
2. `SKRIPT`:
   - aus `zeige([t,l,r,s])` wird `zeige([t,l,r,s,h])`
   - vor `text()` in dieser Funktion: `if(!('h' in neu))$('h').className=h==1?'on':''`
   - vor der letzten Zeile: `$('h').onclick=()=>{let an=!$('h').className;$('h').className=an?'on':'';neu.h=+an;hole()}`
3. `main.cpp`:
   - oben `const int P_HEIZUNG = 4;` und `int heizung = 0;`, in `setup()` `pinMode(P_HEIZUNG, OUTPUT);`
   - in `loop()` unter die Zeile mit `/s?`: `if (pfad.startsWith("/h?")) digitalWrite(P_HEIZUNG, heizung = wert);`
   - am Ende von `werte()` hinter `servo`: `+ ";" + heizung`

Das Programm belegt 86 % des Flash. `-flto` in `platformio.ini` muss bleiben, sonst passt es nicht hinein.

## Mehrere Controller auf einem PC

Den Ordner kopieren, in `src/main.cpp` `NAME` und `PORT` ändern (8081, 8082, …), bauen und jeden Ordner in einem eigenen VS-Code-Fenster öffnen
(**Datei → Neues Fenster**).

## Wenn etwas nicht klappt

| Beobachtung | Ursache |
|---|---|
| Klick auf das Modul öffnet nichts | Der Webserver läuft noch nicht. Warten, bis in der Konsole `Webserver: ok` steht. |
| `Webserver: Fehler` in der Konsole | nur mit echtem Netz: Der Port ist belegt, z. B. durch ein zweites Machinula. Andere Zahl nehmen, z. B. 8082. |
| Seite lädt im Browser nicht | „Echtes Netz“ ist nicht eingeschaltet oder das Programm läuft nicht. |
| Am selben Rechner geht es, am Handy nicht | anderes Netz oder Firewall |
| Klicks wirken erst spät oder gar nicht | langes `delay()` in `loop()`, besser `millis()` benutzen |

## Lizenz

Vorlage, Sketch und Bibliothek PinWlan: GNU GPL Version 3 oder später (siehe `LICENSE`), Copyright (c) 2026 Alexander Kramer. Die Board-Datei steht unter der
Apache License 2.0 (siehe `boards/LIESMICH.md`).
