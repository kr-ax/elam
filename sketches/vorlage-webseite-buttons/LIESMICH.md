# Machinula – Vorlage „Webseite mit zwei Buttons“ (ab Version 0.36.0)

Der NUCLEO-C031C6 bietet über das WLAN-Modul ESP32-C3 eine eigene Webseite an. Zwei Buttons schalten die LED an D7.

![Aufbau und Webseite](vorschau.png)

## Ohne Netz: Webseite in Machinula

Geht in der HTML-Version und in VS Code, ohne Internet, ohne Freigabe und bei jedem Tempo.

**HTML-Version, sofort ausprobieren:**

1. Machinula im Browser öffnen und die Datei `aufbau.machinula` aus diesem Ordner auf das Fenster ziehen.
2. Ebenso die Datei `firmware.elf`. Das ist das Programm, schon fertig gebaut.
3. **▶** drücken. Nach etwa 3 s steht in der Konsole `Webserver: ok`.
4. **Auf das WLAN-Modul klicken** oder tippen. Die Webseite erscheint neben dem Aufbau, und die zwei Buttons schalten die LED.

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

## So funktioniert es

Die Webseite steht als Text `KOPF` in `src/main.cpp` und liegt damit im Flash. Jeder Button ruft eine Adresse auf, das Programm schaltet
den Pin und schickt die Seite noch einmal.

| Button | ruft auf | Programm |
|---|---|---|
| LED an | `/an` | `digitalWrite(P_LED, HIGH)` |
| LED aus | `/aus` | `digitalWrite(P_LED, LOW)` |

## Einen eigenen Button ergänzen

Beispiel „Umschalten“:

1. In `KOPF` unter die beiden Links: `<a href="/um">Umschalten</a>`
2. In `loop()` unter die Zeile mit `/aus`: `if (pfad == "/um") digitalWrite(P_LED, !digitalRead(P_LED));`
3. Bauen und **▶** drücken. Die Seite in Machinula lädt neu, sobald der Webserver wieder läuft, ein anderer Browser mit F5.

**Zum Weitermachen:** Schließe eine zweite LED an D8 an und schalte sie mit zwei weiteren Buttons.

Eine Seite darf höchstens etwa 2500 Zeichen lang sein. Alle Funktionen und Grenzen: `lib/PinWlan/LIESMICH.md`. Mit Reglern, Relais, Servo und
Temperaturkurve geht es in der Vorlage `vorlage-webseite-raum` weiter.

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
