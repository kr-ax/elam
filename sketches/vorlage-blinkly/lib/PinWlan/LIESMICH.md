# Bibliothek PinWlan

Verbindet den NUCLEO-C031C6 über das WLAN-Modul ESP32-C3 (AT-Firmware von Espressif) mit dem Netz. Anschluss: 5V an 5V, GND an GND,
7 an PB7 (D0), 6 an PB6 (D1).

```cpp
#include <PinWlan.h>
Uart Serial1(PB7, PB6);
PinWlan wlan(Serial1);

void setup() {
  wlan.begin("Schulnetz", "passwort");
  wlan.mqtt("test.mosquitto.org", "klasse-4711-gruppe1");
  wlan.publish("klasse-4711/gruppe1/temp", "21.5");
}
void loop() {}
```

| Funktion | Bedeutung |
|---|---|
| `begin(netz, passwort)` | Modul neu starten und mit dem WLAN verbinden (dauert einige Sekunden) |
| `ip()` | Adresse des Moduls |
| `get(url, antwort)` | Webseite oder Web-Dienst abrufen, höchstens 1500 Zeichen landen in `antwort` |
| `post(url, daten)`, `post(url, daten, antwort)` | Daten hinschicken; beginnt der Text mit `{` oder `[`, als JSON |
| `mqtt(broker, name)`, `mqtt(broker, name, port, benutzer, passwort)` | mit dem Broker verbinden; Port 8883 = verschlüsselt |
| `publish(topic, text)`, `publish(topic, text, true)` | Nachricht senden, mit `true` als Retain-Nachricht |
| `subscribe(topic)` | Topic abonnieren |
| `receive(topic, text)` | `true`, wenn eine neue Nachricht da ist |
| `connect(host, port)`, `connectUdp(host, port)` | freie TCP- oder UDP-Verbindung |
| `send(text)`, `read(text)`, `close()` | senden, empfangen, beenden |
| `server(port)` | eigenen Webserver starten |
| `request(pfad)`, `answer(html)` | Anfrage eines Browsers, z. B. `/an`, und die Antwort darauf; eine Seite höchstens etwa 2500 Zeichen, mit `answer("")` bekommt der Browser den Fehler 404 |

Alle Funktionen mit Ergebnis `bool` liefern `true`, wenn es geklappt hat. Meldet `publish` ein `false`, ist meist der Broker weg: `mqtt` und
`subscribe` noch einmal aufrufen. Ohne diesen Aufruf verbindet sich das Modul nach etwa 10 s von selbst neu und abonniert wieder.
Ist das Modul nicht angeschlossen, meldet `begin` nach 7 s `false`, alle anderen Funktionen sofort.

**Eigene Webseite ansehen:** In Machinula auf das WLAN-Modul klicken, sobald der Webserver läuft. Das geht ohne Netz. Für Handy und andere Rechner
in VS Code am Modul „Echtes Netz“ einschalten (Rechtsklick).

## Grenzen

| Bereich | Grenze |
|---|---|
| Web-Client | Von einer Antwort kommen die ersten 1500 Zeichen an. Die Adresse darf 230 Zeichen lang sein, bei post mit JSON 190. Mit post gehen etwa 3000 Zeichen hinaus. Eigene Kopfzeilen, z. B. für einen API-Schlüssel, gehen nicht. Weiterleitungen (Status 301 und 302) folgt das Modul nicht. Bei einem Fehler wie 404 meldet get false, der Text der Antwort kommt trotzdem an. Bei https wird das Zertifikat nicht geprüft. |
| Webserver | Eine Seite, die mit += wächst, darf etwa 2500 Zeichen lang sein. Mit `seite.reserve(5000)` davor sind es etwa 5000. Bilder passen nicht. Bis zu 4 Browser können gleichzeitig verbunden sein, sie werden nacheinander bedient. Weitere warten in Machinula kurz, das echte Modul weist sie ab. Beim Programm kommt nur der Pfad an, z. B. /led?wert=50, keine Formulardaten mit POST. Anfragen wie PUT und DELETE beantwortet die Bibliothek mit 405. Es gibt nur http, kein https. |
| MQTT | Beim Senden dürfen Topic und Text zusammen 230 Zeichen haben, ein Topic höchstens 128. Empfangen werden Nachrichten bis etwa 1000 Zeichen, längere kommen in mehreren Teilen an. 8 Nachrichten werden gemerkt, danach fällt die älteste weg. Ein Broker, QoS 0. Verschlüsselt geht es mit Port 8883, das Zertifikat des Brokers wird dabei nicht geprüft. |
| TCP und UDP | Eine Verbindung gleichzeitig. read liefert bis zu 1500 Zeichen, der Rest wartet im Modul. |
| WLAN | 2,4 GHz mit Name und Passwort. Netze mit Benutzername (WPA2-Enterprise) oder Anmeldeseite gehen nicht. |
| Speicher | Ein kleiner Webserver belegt 79 % des Flash, mit MQTT, Sensor und Taster sind es 85 %. |
| Wartezeiten | Browser und TCP-Daten warten im Modul. MQTT-Nachrichten schickt es sofort, und der Empfangspuffer fasst nur 256 Zeichen: Bei langem delay() gehen Nachrichten verloren, besser millis() benutzen. |

Bei Adresse und MQTT zählen Umlaute, Komma, Anführungszeichen und \ doppelt. Die Werte sind im Simulator gemessen; braucht dein Programm viel RAM, passt weniger.

Nötig ist die AT-Firmware ab Version 3.3, verglichen ist die Bibliothek mit der Beschreibung von 4.1.1.

**Programme mit dem alten Namen:** Bis Version 1.1.0 hieß die Bibliothek ElamWlan. Programme mit `#include <ElamWlan.h>` und `ElamWlan`
laufen ohne Änderung weiter, die Datei `ElamWlan.h` leitet sie an PinWlan weiter. In einem alten Projekt den Ordner `lib/ElamWlan` durch
`lib/PinWlan` ersetzen oder einfach so lassen.

**Arduino IDE:** `machinula-wlan-arduino.zip` aus dem Ordner `download` über **Sketch → Bibliothek einbinden → .ZIP-Bibliothek hinzufügen …** laden.
Kommen lange Nachrichten nur halb an, neben den Sketch eine Datei `build_opt.h` mit der Zeile `-DSERIAL_RX_BUFFER_SIZE=256` legen.

GNU GPL Version 3 oder später (siehe `LICENSE`), Copyright (c) 2026 Alexander Kramer
