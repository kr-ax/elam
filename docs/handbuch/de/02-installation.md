# 2 Installation und Aufbau

Hier steht das Wichtigste in Kürze. Alle Dateien gibt es kostenlos im Repository **github.com/kr-ax/machinula**.

## 2.1 Das brauchst du

Machinula gibt es als **Erweiterung für VS Code** und als **HTML-Datei für den Browser**. Nimm, was dir besser passt. Abschnitt 2.10 vergleicht beide.

**Im Browser** brauchst du nur die Datei **machinula-html-{{version}}.zip** (auf GitHub im Ordner **download**), keine Installation und kein Internet. Weiter geht es in Abschnitt 2.10.

**In VS Code** brauchst du:

- einen PC mit **Visual Studio Code** (kurz VS Code) – Windows, macOS oder Linux
- eine Internetverbindung – beim ersten Mal lädt PlatformIO einiges herunter
- die Erweiterung **machinula-{{version}}.vsix** (auf GitHub im Ordner **download**)

**Eigene Programme** baust du mit PlatformIO (Abschnitt 2.2 bis 2.4) oder mit der **Arduino IDE** (Abschnitt 2.8), für beide Fassungen gleich. Dafür brauchst du:

- die Arbeitsvorlage als ZIP-Datei, auf GitHub unter **Vorlagen und Beispiele**: **machinula-vorlage-blinkly.zip** für PlatformIO oder **machinula-vorlage-arduino.zip** für die Arduino IDE
- freien Speicherplatz: rund 2,5 GB für PlatformIO oder rund 3 GB für das STM32-Paket der Arduino IDE

## 2.2 PlatformIO installieren

1. VS Code öffnen und links auf **Erweiterungen** (Extensions) klicken.
2. Oben `platformio` eintippen und **PlatformIO IDE** auswählen (das Symbol ist eine orange Ameise).
3. Auf **Installieren** (Install) klicken, dann auf **Herausgeber vertrauen und installieren** (Trust Publisher & Install).
4. Warten, bis links die Ameise erscheint.

Die eigentliche Einrichtung läuft erst, wenn du das erste Projekt öffnest (Abschnitt 2.3).

## 2.3 Arbeitsvorlage öffnen

1. Die Datei **machinula-vorlage-blinkly.zip** entpacken, zum Beispiel in den Ordner **Dokumente**. Darin liegt der Ordner **vorlage-blinkly**.
2. In VS Code: **Datei → Ordner öffnen…** (File → Open Folder…), den Ordner **vorlage-blinkly** auswählen.
3. Oben erscheint ein Balken. Dort auf **Verwalten** (Manage) klicken, dann auf **Vertrauen** (Trust). Sonst kann PlatformIO nicht bauen. Das Fenster danach mit **✕** schließen.
4. Nur beim ersten Projekt: PlatformIO richtet sich jetzt ein. Das dauert einige Minuten. VS Code dabei nicht schließen. Zum Schluss auf **Reload Now** (neu laden) klicken.
5. Bei jedem weiteren Projekt: kurz warten, bis PlatformIO es eingerichtet hat.

Für jedes neue Programm kopierst du den Vorlagen-Ordner und gibst ihm einen eigenen Namen.

Tabelle: Aufbau der Arbeitsvorlage

| Datei | Bedeutung |
|---|---|
| `src/main.cpp` | Hier steht dein Programm. |
| `lib/` | Bibliotheken zur Vorlage, hier PinWlan für das WLAN-Modul (Kapitel 5.13). |
| `aufbau.machinula` | Versuchsaufbau „Blinkly mit LED an D13“. Ein Doppelklick darauf öffnet Machinula. |
| `platformio.ini` | Einstellungen: Board, Framework, Bibliotheken. Normalerweise nicht ändern. |
| `boards/` | Beschreibung des Boards. **Nicht löschen**, sonst lässt sich nichts bauen. |
| `.pio/` | Entsteht beim Bauen. Darin liegt die fertige `firmware.elf`. |

## 2.4 Programm bauen

1. Programm mit **Strg + S** speichern. Ein Punkt im Reiter bedeutet: noch nicht gespeichert.
2. Oben rechts auf das **Häkchen ✓** klicken (Build).
3. Im Terminal erscheint am Ende **[SUCCESS]**. Das allererste Mal dauert länger.

Das Ergebnis ist die Datei `.pio/build/nucleo_c031c6/firmware.elf`. Sie enthält dein Programm in der Sprache des Mikrocontrollers.

## 2.5 Machinula installieren und starten

Dieser Abschnitt gilt für VS Code. Machinula im Browser zeigt Abschnitt 2.10.

1. Wieder links auf **Erweiterungen** (Extensions) klicken, dann oben auf die drei Punkte **⋯** und **Aus VSIX installieren…** (Install from VSIX…) wählen.
2. Die Datei **machinula-{{version}}.vsix** auswählen.
3. Links im Explorer **Doppelklick auf aufbau.machinula**, dann **Im Machinula-Fenster öffnen**. Machinula öffnet sich mit dem Versuchsaufbau der Vorlage. Ohne Versuchsaufbau geht es über die Befehlspalette: **Strg + Umschalt + P**, machinula tippen und **Machinula: Simulator öffnen** wählen.
4. **► Start** drücken: Die LED an D13 blinkt mit LD4. Für eine Lernsituation wählst du sie oben aus.

Machinula findet deine firmware.elf von selbst und lädt sie nach jedem Bauen automatisch neu. Gestartet wird sie erst mit **► Start** – so siehst du auch den Anfang deines Programms. Du musst also nur noch ändern, speichern, bauen und Start drücken. Mit der Weltkugel ganz unten in der linken Leiste schaltest du Machinula auf Englisch um.

## 2.6 Aufbau der Oberfläche

| Teil | Wozu? |
|---|---|
| **Kopfleiste** | In drei Gruppen: links die Auswahl der Lernsituation oder des Versuchsaufbaus, in der Mitte ► Start (im Lauf ❚❚ Pause), ⟲ Reset und das Tempo, daneben ◫ ▾ für die geteilte Ansicht, rechts die Statusplakette (läuft, angehalten oder abgestürzt, mit der simulierten Zeit), die Taste Programm wählen ▾ (darin auch die Musterlösung; mit deinem Programm heißt sie Eigenes Programm ▾) und ⤢ für den Fokus. Ein Klick auf die Statusplakette zeigt Zyklen, PC, Geschwindigkeit und die Programmdatei. |
| **Linke Leiste** | Start und deine Lernsituation; unter „Beobachten“ Signale, Pins und Timer (bei der Wetterstation auch MQTT); unter „Für Fortgeschrittene“ der Prozessor; ganz unten die Weltkugel zum Umschalten zwischen Deutsch und Englisch |
| **Mitte** | zeigt den gewählten Bereich, bei der Lernsituation die Zeichnung. Sie füllt das Fenster, ihre Bedienelemente stehen darunter. Aus Signale, Pins und Timer kommst du mit „Lernsituation“ in der linken Leiste zurück. |
| **Konsole** | zeigt alles, was dein Programm mit Serial.print ausgibt. Sie steht eingeklappt unter der Zeichnung; ein Klick öffnet sie. |

## 2.7 Wenn etwas nicht klappt

| Problem | Lösung |
|---|---|
| **Rote Meldung beim Bauen** | Die **erste** Fehlermeldung lesen. Dort stehen Datei und Zeile. Oft fehlt ein Strichpunkt in der Zeile davor. |
| **„Unknown board ID“** | Der Ordner `boards` fehlt. Vorlage neu kopieren. |
| **Kein Häkchen ✓ zu sehen** | Es ist kein PlatformIO-Ordner geöffnet. Den Ordner **vorlage-blinkly** selbst öffnen, nicht den Ordner darüber. |
| **Machinula zeigt das alte Programm** | Gespeichert? Gebaut? [SUCCESS] gesehen? Steht „Neu geladen“ in der Plakette, ► Start drücken. Sonst **Eigenes Programm ▾ → Anderes Programm laden …** benutzen. |
| **Machinula läuft sehr langsam** | Am Ende von `loop()` ein `delay(10)` einfügen. Mehr dazu in Kapitel 2.9. |
| **Konsole bleibt leer** | Steht `Serial.begin(9600);` in `setup()`? |
| **„Abgestürzt“ in der Plakette** | Dein Programm hat einen Fehler, an dem es nicht weiterkommt. Das Kärtchen darunter nennt Funktion und Grund. Mehr dazu in Kapitel 3.2. |
| **Nichts bewegt sich** | Ist die richtige Lernsituation gewählt? Steht auf der Taste „Musterlösung ▾“? Dann im Menü **Eigenes Programm** wählen. |
| **Machinula findet die .ino.elf nicht** | In VS Code den Sketch-Ordner öffnen (oder den Ordner, in dem die Sketch-Ordner liegen) und in der Arduino IDE noch einmal „Kompilierte Binärdatei exportieren“. Sonst **Programm wählen ▾ → Anderes Programm laden …**. |

## 2.8 Mit der Arduino IDE statt PlatformIO

Machinula läuft in VS Code oder im Browser (Abschnitt 2.10). Dein Programm kannst du auch in der **Arduino IDE** schreiben und übersetzen. Beide Wege benutzen denselben STM32-Kern; es entsteht dasselbe Programm.

### Einmal einrichten

1. Die Arduino IDE startet auf Englisch. **File → Preferences…** (Datei → Einstellungen…) öffnen und bei **Language** (Sprache) **Deutsch** wählen.
2. Im selben Fenster bei **Additional Boards Manager URLs** (Zusätzliche Boardverwalter-URLs) eintragen: `https://github.com/stm32duino/BoardManagerFiles/raw/main/package_stmicroelectronics_index.json`
3. Mit **OK** bestätigen. Die Arduino IDE startet neu, jetzt auf Deutsch.
4. Links die **Board-Verwaltung** (Boards Manager) öffnen, nach `STM32` suchen und **STM32 MCU based boards** (STMicroelectronics) installieren. Das dauert einige Minuten.
5. **Werkzeuge → Board → STM32 MCU based boards → Nucleo-64** (Tools → Board → …) wählen. Bei **Werkzeuge → Board part number** ist **Nucleo C031C6** schon eingestellt. Sonst wählst du es dort aus.

### Programm bauen und in Machinula laden

1. Die Datei **machinula-vorlage-arduino.zip** entpacken und `Blinkly/Blinkly.ino` öffnen oder einen eigenen Sketch anlegen. Ordner und `.ino`-Datei heißen gleich, z. B. `Ampel/Ampel.ino`.
2. **Sketch → Kompilierte Binärdatei exportieren** (Export Compiled Binary, **Strg + Alt + S**) wählen. Im Sketch-Ordner entsteht `build/STMicroelectronics.stm32.Nucleo_64/Ampel.ino.elf`.
3. In VS Code mit **Datei → Ordner öffnen…** (File → Open Folder…) den Sketch-Ordner öffnen und ihm vertrauen (Abschnitt 2.3, Schritt 3), dann im Explorer **Doppelklick auf aufbau.machinula** und **Im Machinula-Fenster öffnen** (oder Befehlspalette → **Machinula: Simulator öffnen**).
4. Die Schritte zeigt dir auch die Startseite: **Arduino IDE** wählen und **Los geht’s** drücken.

Machinula findet die .ino.elf von selbst und lädt sie nach jedem neuen Export automatisch neu; gestartet wird mit **► Start**.

Auf die echte Platine lädst du wie gewohnt mit **Hochladen** in der Arduino IDE.

## 2.9 Tipps für den Simulator

Mit diesen Tipps läuft dein Programm in Machinula flüssig.

### Kurze Pause am Ende von loop()

Über Pausen springt der Simulator hinweg. Misst oder rechnet ein Programm ohne Pause, läuft es langsamer als in Echtzeit. Fragt es nur Taster ab, braucht es keine Pause.

```cpp
void loop() {
  // Taster abfragen, messen, schalten ...
  delay(10);   // Abtastzeit 10 ms
}
```

Ausnahme: Willst du das Prellen eines Tasters beobachten, frage ihn ohne Pause ab.

### Mit delay() oder millis() warten, nicht mit Zählschleifen

Eine Zählschleife muss der Simulator Befehl für Befehl ausrechnen. Das dauert über 100-mal länger als `delay`. Ohne `volatile` löscht der Compiler die Schleife sogar ganz, dann wartet sie überhaupt nicht.

```cpp
delay(500);                             // gut
for (long i = 0; i < 100000; i++) { }   // schlecht
```

### analogRead() braucht Zeit

Jeder Aufruf dauert etwa 0,3 ms, weil der A/D-Wandler jedes Mal neu eingerichtet wird. Baue auch hier eine Abtastzeit ein.

```cpp
int x = analogRead(A0);
delay(20);
```

### Konsole mit 9600 Baud

Schreibe `Serial.begin(9600);` in `setup()`. Ein Zeichen zu senden dauert etwa 1 ms, in Machinula wie auf der Platine. Gib deshalb nicht in jedem Durchlauf etwas aus: Ist der Sendepuffer voll (64 Zeichen), wartet `Serial.print()`, und so lange steht `loop()` still.

### Nur die Pins der Lernsituation benutzen

PA2 und PA3 (Konsole) sowie PA13 und PA14 (Programmieranschluss) sind belegt. `analogWrite` erzeugt PWM nur an Timer-Pins, am besten an D3, D5, D6, D9, D10 und D11.

### Servo mit 50 Hz ansteuern

Bei den üblichen 1 kHz erkennt der Servo keine Pulse. Benutze die Bibliothek `Servo.h` oder stelle die Frequenz ein:

```cpp
analogWriteFrequency(50);
```

### Neu bauen, dann Start drücken

Machinula findet die Programmdatei selbst und lädt sie nach jedem Bauen neu: `firmware.elf` bei PlatformIO, `build/…/Sketch.ino.elf` bei der Arduino IDE. Sonst hilft **Programm wählen ▾ → Anderes Programm laden …**.

## 2.10 Machinula im Browser (ohne VS Code)

Die **HTML-Datei** läuft im Browser, ohne Installation und ohne Internet. Lernsituationen, Musterlösungen und Versuchsaufbau sind dieselben wie in VS Code.

### Machinula öffnen

1. Die Datei **machinula-html-{{version}}.zip** herunterladen (auf GitHub im Ordner **download**) und **entpacken**.
2. **Doppelklick auf machinula-{{version}}.html**. Machinula öffnet sich im Browser.

### Musterlösung starten

1. Oben eine Lernsituation wählen. Zur Ampel führt auch die Tafel auf der Startseite (Abb. 1).
2. Auf **Programm wählen ▾** klicken, dann auf **Musterlösung**.
3. **► Start** drücken.

![Machinula im Browser: (1) Tafel zur Ampel, (2) Schritt zum Laden deines Programms, (3) Taste „Programm wählen“](../bilder/de/2.10-1.webp){w=76}

![Die Musterlösung der Ampel läuft: (1) Lernsituation, (2) Programm-Menü, (3) Start](../bilder/de/2.10-2.webp){w=76}

### Eigenes Programm laden

1. Programm mit PlatformIO (Abschnitt 2.4) oder der Arduino IDE (Abschnitt 2.8) bauen. Machinula selbst kann nicht bauen.
2. Die Programmdatei ins Machinula-Fenster ziehen: **firmware.elf** aus `.pio/build/nucleo_c031c6` oder bei der Arduino IDE die **.ino.elf** aus `build/…`. Oder **Programm wählen ▾ → Anderes Programm laden …** benutzen.
3. Passende Lernsituation wählen und **► Start** drücken.

**Nach jedem Bauen** lädst du die Datei noch einmal. Das geht im Browser nicht automatisch. Auch wenn du die Seite neu lädst oder schließt, ist dein Programm weg. Sprache und Versuchsaufbauten merkt sich der Browser.

### Unterschiede zu VS Code

|  | In VS Code | Im Browser |
|---|---|---|
| **Programm laden** | Machinula findet es selbst | hineinziehen oder über ▤ laden |
| **Nach dem Bauen** | lädt automatisch neu | Datei noch einmal laden |
| **Versuchsaufbau speichern** | als Datei im Projekt | im Browser oder als Datei (Kapitel 5.5) |
| **Pins in Sketch übernehmen** | schreibt in den Sketch | kopiert in die Zwischenablage (Kapitel 5.7) |
| **WLAN-Modul im echten Netz** | ja | nein, nur im simulierten Netz (Kapitel 5.13) |
| **Webseite des Controllers** | in Machinula und in jedem Browser im selben Netz | in Machinula (Kapitel 5.13) |
| **Hell oder dunkel** | wie VS Code | wie dein Gerät |

### Mit dem Finger

Auf einem Touchscreen bedienst du Machinula mit dem Finger. Im Versuchsaufbau legt ein Tipp auf ein Bauteil in der Bibliothek es auf die Fläche; mit dem Finger ziehst du es an seinen Platz.

::: tipp Machinula auf dem Tablet

Auf Tablets lassen sich lokale HTML-Dateien oft nicht öffnen. Auf echten Tablets ist Machinula noch nicht getestet.

:::

## 2.11 Bisher ELAM benutzt?

Bis Version 0.36.1 hieß Machinula **ELAM**. Deine Dateien und Programme von damals laufen weiter:

- **Versuchsaufbauten:** Dateien mit der Endung `.elam` öffnest und bearbeitest du wie bisher. Sie behalten ihre Endung. Neue Dateien heißen `.machinula`.
- **Programme mit ElamWlan:** Sie laufen ohne Änderung weiter. Die Bibliothek heißt jetzt PinWlan, und `#include <ElamWlan.h>` funktioniert auch mit ihr.
- **VS Code:** Die neue Erweiterung ersetzt die alte. Deine Einstellungen bleiben erhalten.
- **Browser:** Gespeicherte Versuchsaufbauten und die Sprache übernimmt die neue HTML-Datei. Nur in Firefox nicht: Dort sicherst du die Aufbauten in der alten HTML-Datei mit **Speichern unter …** und öffnest sie in der neuen.
