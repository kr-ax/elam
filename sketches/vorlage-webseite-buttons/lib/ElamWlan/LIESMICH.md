# Bibliothek ElamWlan

Verbindet den NUCLEO-C031C6 über das WLAN-Modul ESP32-C3 (AT-Firmware von Espressif) mit dem Netz. Anschluss: 5V an 5V, GND an GND,
7 an PB7 (D0), 6 an PB6 (D1).

```cpp
#include <ElamWlan.h>
Uart Serial1(PB7, PB6);
ElamWlan wlan(Serial1);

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
| `post(url, daten)`, `post(url, daten, antwort)` | Daten hinschicken; beginnt der Text mit `{`, als JSON |
| `mqtt(broker, name)`, `mqtt(broker, name, port, benutzer, passwort)` | mit dem Broker verbinden; Port 8883 = verschlüsselt |
| `publish(topic, text)`, `publish(topic, text, true)` | Nachricht senden, mit `true` als Retain-Nachricht |
| `subscribe(topic)` | Topic abonnieren |
| `receive(topic, text)` | `true`, wenn eine neue Nachricht da ist |
| `connect(host, port)`, `connectUdp(host, port)` | freie TCP- oder UDP-Verbindung |
| `send(text)`, `read(text)`, `close()` | senden, empfangen, beenden |
| `server(port)` | eigenen Webserver starten |
| `request(pfad)`, `answer(html)` | Anfrage eines Browsers, z. B. `/an`, und die Antwort darauf; eine Seite höchstens etwa 2000 Zeichen |

Alle Funktionen mit Ergebnis `bool` liefern `true`, wenn es geklappt hat. Meldet `publish` ein `false`, ist meist der Broker weg: `mqtt` und
`subscribe` noch einmal aufrufen.

## Grenzen

| Bereich | Grenze |
|---|---|
| Web-Client | Von einer Antwort kommen die ersten 1500 Zeichen an. Die Adresse darf 230 Zeichen lang sein, bei post mit JSON 190. Mit post gehen etwa 3000 Zeichen hinaus. Eigene Kopfzeilen, z. B. für einen API-Schlüssel, gehen nicht. Bei https wird das Zertifikat nicht geprüft. |
| Webserver | Eine Seite darf etwa 2000 Zeichen lang sein, Bilder passen nicht. Bis zu 4 Browser können gleichzeitig verbunden sein, sie werden nacheinander bedient. Beim Programm kommt nur der Pfad an, z. B. /led?wert=50, keine Formulardaten mit POST. Es gibt nur http, kein https. |
| MQTT | Beim Senden dürfen Topic und Text zusammen 230 Zeichen haben, empfangen werden bis zu 1500. 4 Nachrichten werden gemerkt, danach fällt die älteste weg. Ein Broker, QoS 0. |
| TCP und UDP | Eine Verbindung gleichzeitig, bis zu 1500 Zeichen auf einmal empfangen. |
| WLAN | 2,4 GHz mit Name und Passwort. Netze mit Benutzername (WPA2-Enterprise) oder Anmeldeseite gehen nicht. |
| Speicher | Ein kleiner Webserver belegt 76 % des Flash, mit MQTT, Sensor und Taster sind es 82 %. |
| Wartezeiten | Der Empfangspuffer fasst 256 Zeichen. Bei langem delay() gehen Daten verloren, besser millis() benutzen. |

Bei Adresse und MQTT zählen Umlaute, Komma, Anführungszeichen und \ doppelt. Die Werte sind im Simulator gemessen; braucht dein Programm viel RAM, passt weniger.

**Arduino IDE:** `elam-wlan-arduino.zip` aus dem Ordner `download` über **Sketch → Bibliothek einbinden → .ZIP-Bibliothek hinzufügen …** laden.
Kommen lange Nachrichten nur halb an, neben den Sketch eine Datei `build_opt.h` mit der Zeile `-DSERIAL_RX_BUFFER_SIZE=256` legen.

MIT-Lizenz, Copyright (c) 2026 Alexander Kramer
