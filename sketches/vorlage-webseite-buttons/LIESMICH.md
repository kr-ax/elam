# ELAM – Vorlage „Webseite mit zwei Buttons“ (ab ELAM 0.35.0)

Der NUCLEO-C031C6 bietet über das WLAN-Modul ESP32-C3 eine eigene Webseite an. Zwei Buttons schalten die LED an D7.

![Aufbau und Webseite](vorschau.png)

## So startest du

1. Den Ordner in VS Code öffnen und das Programm bauen (Häkchen ✓ unten in der Leiste von PlatformIO).
2. Doppelklick auf `aufbau.elam`, dann **Im ELAM-Fenster öffnen**.
3. **Rechtsklick auf das WLAN-Modul → Echtes Netz.** Das gibt es nur in VS Code. Im simulierten Netz kann niemand die Seite aufrufen.
4. Tempo **1×** lassen und **▶** drücken. In der Konsole steht nach etwa 3 s `Webserver: ok`.
5. Im Browser desselben Rechners **http://localhost:8081** öffnen.

Für Handy oder Nachbar-PC steht die Adresse am Modul: Zeiger darauf setzen, z. B. `http://192.168.1.23:8081`. Beide Geräte müssen im selben
Netz sein und die Firewall muss den Port durchlassen.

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
3. Bauen, **▶** drücken und die Seite im Browser neu laden.

**Zum Weitermachen:** Schließe eine zweite LED an D8 an und schalte sie mit zwei weiteren Buttons.

Eine Seite darf höchstens etwa 2000 Zeichen lang sein. Alle Funktionen und Grenzen: `lib/ElamWlan/LIESMICH.md`. Mit Reglern, Relais, Servo und
Temperaturkurve geht es in der Vorlage `vorlage-webseite-raum` weiter.

## Wenn etwas nicht klappt

| Beobachtung | Ursache |
|---|---|
| `Webserver: Fehler` in der Konsole | Der Port ist belegt, z. B. durch ein zweites ELAM. Andere Zahl nehmen, z. B. 8082. |
| Seite lädt nicht | „Echtes Netz“ ist nicht eingeschaltet oder das Programm läuft nicht. |
| Am selben Rechner geht es, am Handy nicht | anderes Netz oder Firewall |
| Klicks wirken erst spät oder gar nicht | langes `delay()` in `loop()`, besser `millis()` benutzen |

Es gibt kein Passwort: Jeder im selben Netz kann die Seite bedienen.

## Lizenz

Vorlage, Sketch und Bibliothek ElamWlan: MIT-Lizenz, Copyright (c) 2026 Alexander Kramer. Die Board-Datei steht unter der
Apache License 2.0 (siehe `boards/LIESMICH.md`).
