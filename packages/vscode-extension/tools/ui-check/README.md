# UI-Prüfung der Webview (Headless-Chromium)

Prüft die Hardware-Ansicht ohne VS Code: Testseiten mit eingesetzten Beispielzuständen, Screenshots und Klick-/Tastaturtests.

```
pip install playwright && python -m playwright install chromium
node tools/ui-check/gen.ts            # erzeugt Seiten und Zustände im Temp-Ordner m0-ui
python tools/ui-check/shot.py         # Screenshots (dunkel, hell, schmal, leer)
python tools/ui-check/interact.py     # Auswahl per Maus/Tastatur, Live-Update, Umschalter, Laufzeit
```
Nur für die Entwicklung; im VSIX nicht enthalten (siehe .vscodeignore).

Seit 0.13.3 öffnet die Webview mit der **Startseite** (Machinula). `gen.ts` schaltet in `page_dark/light.html` nach dem Laden
auf „Hardwareaufbau“ um (die übrigen Skripte erwarten das) und schreibt zusätzlich `page_start_dark/light.html`:
```
node tools/ui-check/gen.ts /tmp/m0-ui && node tools/ui-check/gen-aufbau.ts /tmp/m0-ui && M0_UI=/tmp/m0-ui python3 tools/ui-check/start.py   # Startseite, Kopfzeile, Urheberhinweis
```

Seit 0.14.0 hat die Oberfläche links eine Leiste mit **Start | Sketch | Timing | Prozessor** (IDs `nav-start`, `nav-sketch`,
`nav-timing`, `nav-cpu`), Sketch zeigt nur die Lernsituation (seit 0.15.0 ohne Unterpunkte),
Prozessor die Unterpunkte `sub-chip-btn` (Pinout, seit 0.15.0), `sub-code-btn`, `sub-mem-btn`, `sub-stack-btn`, `sub-pipe-btn`, `sub-timer-btn`. `gen.ts`
schaltet `page_dark/light.html` nach dem Laden auf Sketch. Seit 0.29.0 heißt die Leiste **Start | Lernsituation | Signale | Pins | Timer | Prozessor**
(bei der Wetterstation auch MQTT; neu: `nav-pins`, `nav-timer`, `nav-mqtt`), die Taste `Start/Pause` ist eine einzige, Zahlen stehen unter der
Zustandsplakette. Navigation und Pipeline „Einfach/Ausführlich“:
```
node tools/ui-check/gen.ts /tmp/m0-ui && node tools/ui-check/gen-nav.ts /tmp/m0-ui && M0_UI=/tmp/m0-ui python3 tools/ui-check/nav.py
```

I2C-Sensoren (seit 0.23.0): `gen-sensoren.ts`, dann `sensoren.py`.
Uhr DS3231 und EEPROM 24C02 (seit 0.23.0): `gen-uhr.ts`, dann `uhr.py`.
WLAN-Modul (seit 0.35.0): `gen-wlan.ts`, dann `wlan.py` (Wertanzeige, Umschalter im Kontextmenü, LED).
SPI-Bausteine, LED-Matrix und Spule (seit 0.24.0): `gen-spi.ts`, dann `spi.py`.
Kinosaal mit D/A-Wandler (seit 0.33.0): `gen-cinema.ts`, dann `cinema.py` (Taster, Dimmer, Film, D/A-Wandler bei 8 bis 32 Bit, „Signale“ mit U_a und Lücke in der PWM).
Programm abgestürzt (seit 0.28.0): `gen-absturz.ts`, dann `absturz.py` (Kärtchen, Plakette, Stelle im Prozessor; deutsch und englisch, 900 bis 390 px).

Versuchsaufbau (seit 0.17.0, bis 0.17.5 „Eigener Aufbau“; Menüleiste, Zoom, Kontextmenü, Drahtgriffe, Speichern seit 0.17.6): Gruppe im Menü, Platine mit allen 108 Stiften/Buchsen, Bauteile, Pegelfarben, Bedienung
(Taster/Poti senden `sceneParam`), Prüfleiste, Pins live, kaputte Datei. Snapshots aus einem echten Lauf der
Beispiel-Firmware (`test/fixtures/aufbau/`):
```
node tools/ui-check/gen.ts /tmp/m0-ui && node tools/ui-check/gen-aufbau.ts /tmp/m0-ui && M0_UI=/tmp/m0-ui python3 tools/ui-check/aufbau.py
```

Seit 0.17.1–0.17.4 prüft `aufbau.py` zusätzlich Editor (Bibliothek, Ziehen, Drehen, Verschieben, Verdrahten mit
Knickpunkt, gesperrte Stifte, Drahtfarbe, Löschen/Rückgängig, Beschriftung), Stromfluss, B1/B2, „Pins in Sketch
übernehmen“, „Neuer Aufbau“ und den Bausteine-Aufbau (LCD-Text, PCF8574, 74HC595, Summer, Relais) mit Zuständen aus
`test/fixtures/aufbau/bausteine-teil1/2.elf`. Das Speichern aus dem Editor spielt `aufbau-echo.ts` nach (wie die
Erweiterung: Datei schreiben, neu laden, neu zeichnen).

Handbuch-Bilder (seit 0.18.0): `gen-hb.ts` erzeugt Läufe (Wassertank mit Konsole, Blinkly am Haltepunkt, Bahnübergang
mit TIM3) sowie die Seiten der Bauteilbeschreibungen; `hb-shots.py` macht daraus die Bilder im hellen Theme mit orangen
Nummern (doppelte Auflösung):
```
node tools/ui-check/gen.ts D && for g in adc timing nav timer weather aufbau 555 pk uhr hb hbspi wlan; do node tools/ui-check/gen-$g.ts D; done
M0_UI=D python3 tools/ui-check/hb-shots.py ZIEL
```

Handbuch Kapitel 4 (seit 0.21.0): `gen-kap4.ts` lässt jede Lernsituation mit ihrer Musterlösung aus `loesungen/` laufen,
`kap4-shots.py` nimmt die Zeichenfläche (dunkel, doppelte Auflösung) auf und setzt die Nummern der Legenden:
```
node tools/ui-check/gen.ts D && node tools/ui-check/gen-kap4.ts D && M0_UI=D python3 tools/ui-check/kap4-shots.py ZIEL
```
Signalbilder in Kapitel 4 (seit 0.29.0): `gen-sig.ts` nimmt zu jeder Lernsituation den passenden Zeitausschnitt auf, `sig-shots.py`
macht daraus `sig01.png` bis `sig20.png` (englisch mit `en` als zweitem Wert):
```
node tools/ui-check/gen.ts D && node tools/ui-check/gen-sig.ts D && M0_UI=D python3 tools/ui-check/sig-shots.py ZIEL [en]
```
Wertanzeige mit Regler (seit 0.23.0): `gen-uhr.ts`, dann `werte.py`.

Deutsch/Englisch (seit 0.25.0): `gen.ts`, `gen-aufbau.ts`, `gen-nav.ts`, `gen-kap4.ts`, `gen-beob.ts`, dann `lang.py` (Dauer rund 10 min; `LANG_TEIL=beob` nur Beobachten und Prozessor, `LANG_TEIL=rest` alles andere; 700 und 1280 px, hell und dunkel; `SCOPE` nennt die schon übersetzten Bereiche).

Fertige HTML-Datei im Browser (seit 0.29.0): `packages/web/test/oberflaeche.py` prüft Aufteilung, Bedienung und Tastenkürzel in
mehreren Fenstergrößen (320 bis 1920 px, hell und dunkel; Browser als Werte, z. B. `chromium webkit firefox`).
