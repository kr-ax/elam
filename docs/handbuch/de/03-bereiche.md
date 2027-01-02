# 3 Die Bereiche von Machinula

Links in der Leiste wechselst du die Bereiche. Ganz oben steht Start, darunter die Lernsituation (oder der Versuchsaufbau). Unter „Beobachten“ folgen Signale, Pins und Timer – bei der Wetterstation auch MQTT. Unter „Für Fortgeschrittene“ steht der Prozessor. Jeder Bereich wird hier an einer Beispiel-Lernsituation erklärt.

Seit Version 0.20.0 zeigt die Oberfläche möglichst wenig Text: An den Pin-Schildern steht der Pin und darunter ein Funktionswort (seit 0.21.0, z. B. PA9 / Motor), Erklärungen und Bedienhinweise stehen nicht mehr in den Zeichnungen. Was etwas bedeutet und wie du es bedienst, steht in diesem Handbuch und unter Beschreibung der jeweiligen Lernsituation.

| Bereich | Frage, die er beantwortet | Beispiel hier |
|---|---|---|
| **Start** | Wie fange ich an? | – |
| **Lernsituation** | Was macht meine Anlage? | Wassertank |
| **Signale** | Wann schaltet welcher Pin? | Ampel |
| **Pins** | Wie ist jeder Anschluss eingestellt? | Blinkly |
| **Timer** | Was rechnet ein Hardware-Timer? | Bahnübergang |
| **MQTT** | Wer schickt wem welche Nachricht? | Wetterstation |
| **Prozessor** | Was passiert im Mikrocontroller? | Blinkly |

## 3.1 Start

Die Startseite begrüßt dich mit Machinula, dem Maskottchen. Von hier aus startest du dein erstes Programm. Tipps für den Simulator stehen in Kapitel 2.9.

![Die Startseite von Machinula mit geöffneter Sprechblase](../bilder/de/3.1-1.webp){w=68}

::: legende
1. Womit baust du dein Programm? Machinula merkt sich deine Wahl.
2. Los geht’s öffnet die Sprechblase. Ein zweiter Klick oder Esc schließt sie.
3. Die drei Schritte bis zum ersten Start, passend zu deiner Wahl.
4. Diese Tafel öffnet die Lernsituation Ampel.
5. Diese Tafel öffnet den Versuchsaufbau, den du zuletzt benutzt hast, sonst den ersten im Projektordner. Gibt es noch keinen, legst du hier einen neuen an.
:::

## 3.2 Lernsituation – Beispiel Wassertank

Hier siehst und bedienst du deine Anlage. Die Zeichnung zeigt, was dein Programm bewirkt, und du spielst die Umwelt: Taster drücken, Schieber verstellen, Auto fahren.

![Die Lernsituation „Wassertank“ mit Kopfleiste und linker Leiste](../bilder/de/3.2-1.webp){w=98}

::: legende
1. **► Start** lässt dein Programm laufen, dieselbe Taste hält es als **❚❚ Pause** wieder an. Beides geht auch mit der Leertaste, solange kein Bedienelement ausgewählt ist. **⟲ Reset** startet neu. Rechts daneben das Tempo (1× = Echtzeit) und ◫ ▾ für die geteilte Ansicht (Kapitel 3.6).
2. **Lernsituation** auswählen. Sie muss zu deinem Programm passen. Hier stehen auch deine Versuchsaufbauten (Kapitel 5).
3. **Statusplakette:** läuft oder angehalten, dazu die simulierte Zeit. Ein Klick zeigt Zyklen, PC, Geschwindigkeit und Programmdatei. Stürzt dein Programm ab, steht hier „Abgestürzt“ (siehe unten). Kann Machinula eine Datei nicht laden, steht hier „Fehler“, und darunter erscheint die Meldung.
4. **Eigenes Programm ▾:** welches Programm geladen ist (Datei und Herkunft stehen im Hinweis beim Überfahren). Im Menü wählst du zwischen **Eigenes Programm** und **Musterlösung** (Häkchen ✓), dazu Anderes Programm laden … und Automatisch suchen (siehe unten).
5. **⤢ Fokus:** zeigt nur noch die Lernsituation, z. B. am Beamer (siehe Tipp unten).
6. **Die linke Leiste:** Start, deine Lernsituation und darunter, was du beobachten kannst.
7. **Die Zeichnung** mit allen Bauteilen. An jedem Schild stehen der Pin und seine Aufgabe, z. B. PA6 und „Pumpe“. Den Arduino-Namen findest du unter Beschreibung.
8. **Bedienelemente** der Lernsituation, hier der Schieber für den Abfluss.
9. **Beschreibung:** öffnet rechts ein Blatt mit den Ein- und Ausgängen und dem genauen Verhalten. ✕ oder Esc schließt es.
10. **Konsole:** die Ausgaben deines Programms. Ein Klick öffnet sie, die Zeichnung macht dann Platz. Läuft dein Programm, schickst du ihm mit dem Feld darunter Text: tippen und die Eingabetaste drücken. Dein Programm liest ihn mit `Serial.read()`. Rechts im Feld wählst du, was am Zeilenende mitgeschickt wird, wie in der Arduino IDE. Mit ↑ holst du frühere Eingaben zurück. Im Versuchsaufbau gibt es das Feld nicht, dort zeigt die Konsole nur Ausgaben.
:::

::: tipp Tipp

Mit dem **Tempo** (1× ▾ rechts neben ⟲ Reset) kannst du die Simulation langsamer laufen lassen. Das hilft, wenn etwas zu schnell geht. Mit **⤢** oder der Taste **F** zeigst du nur die Lernsituation (Fokus, gut für den Beamer); oben rechts bleiben ► Start bzw. ❚❚ Pause und „✕ Fokus beenden“, auch **Esc** führt zurück.

:::

### Die Taste Eigenes Programm ▾

Die Taste **Eigenes Programm ▾** zeigt, welches Programm geladen ist; Datei und Herkunft (PlatformIO, Arduino IDE oder selbst gewählt) stehen im Hinweis und im Menü. Gibt es zur Lernsituation eine Musterlösung, steht sie im Menü unter Eigenes Programm; das Häkchen zeigt, welches der beiden geladen ist, und die Taste heißt dann **Musterlösung ▾**. **Anderes Programm laden …** wählt eine Programmdatei (.elf) von Hand, falls Machinula sie nicht selbst findet. **Automatisch suchen** kehrt danach zur selbst gefundenen firmware.elf bzw. .ino.elf zurück. Nach jedem Bauen lädt Machinula das neue Programm, startet es aber nicht: In der Plakette steht dann „Neu geladen · ▶ Start drücken“. Solange kein Programm geladen ist, heißt die Taste **Programm wählen ▾**.

![Die Taste Eigenes Programm ▾ mit geöffnetem Menü (Eigenes Programm oder Musterlösung)](../bilder/de/3.2-2.webp){w=56}

### Wenn dein Programm abstürzt

Kann der Prozessor einen Befehl nicht ausführen, stürzt das Programm ab (HardFault). Auf der Platine siehst du davon wenig: Die Ausgänge bleiben, wie sie sind, und nichts reagiert mehr. In Machinula wird die Statusplakette rot, und ein Kärtchen nennt die Funktion, den Grund und eine häufige Ursache.

![Das Programm ist abgestürzt: eintragen() hat neben ein Array geschrieben](../bilder/de/3.2-3.webp){w=69}

Ein Klick daneben schließt das Kärtchen, ein Klick auf die Plakette öffnet es wieder. **Stelle im Prozessor zeigen** springt zu dem Befehl, an dem es passiert ist (Kapitel 3.4). Behebe den Fehler, baue neu und drücke ► Start.

| Im Kärtchen steht | Das hilft |
|---|---|
| **Dort ist kein Speicher.** | Prüfe den Index vor jedem Zugriff auf ein Array: Ein Array mit 10 Elementen hat die Indizes 0 bis 9. Ein Zeiger braucht einen Wert, bevor du ihn benutzt. |
| **Dort ist kein Programm.** | Prüfe die Arrays in dieser Funktion: Ein zu großer Index überschreibt den Stack, auch die Adresse für den Rücksprung. Einem Funktionszeiger musst du zuerst eine Funktion zuweisen. |
| **Der Stack ist voll.** | Ruft sich eine Funktion selbst auf, braucht sie eine Bedingung zum Aufhören. Große Arrays gehören nicht in eine Funktion, sondern nach oben zu den globalen Variablen. |
| **Für 4 Bytes muss die Adresse durch 4 teilbar sein.** | Wandle keinen Zeiger auf einzelne Bytes in einen Zeiger auf `int` um. Kopiere die Bytes mit `memcpy()`. |
| **führt einen ungültigen Befehl aus.** | Suche in dieser Funktion nach einem Zeiger, der noch keinen Wert hat (`nullptr`). |
| **Oft ist das Programm für ein anderes Board gebaut.** | Stelle das Board NUCLEO-C031C6 ein und baue neu: in PlatformIO mit der Arbeitsvorlage (Kapitel 2.3), in der Arduino IDE unter **Werkzeuge** (Kapitel 2.8). |
| **Diesen Teil des Controllers bildet Machinula nicht nach.** | Das liegt nicht an deinem Programm. Teste es auf der Platine. |

::: tipp Tipp

Die Stelle des Absturzes ist nicht immer die Stelle des Fehlers: Ein zu großer Index überschreibt oft zuerst andere Variablen, und das Programm stürzt später in einer anderen Funktion ab.

Fehlen auf der Konsole die letzten Ausgaben? Sie standen beim Absturz noch im Sendepuffer. `Serial.flush();` nach der Ausgabe wartet, bis alles gesendet ist.

:::

### Wenn dein Programm hängt

Manchmal stürzt ein Programm nicht ab, kommt aber auch nicht mehr weiter. Dann steht in der Plakette „Hängt“, und das Kärtchen nennt den Grund. Eine Schleife wie `while (1);` in deinem eigenen Programm meldet Machinula nicht, denn sie kann Absicht sein.

| Im Kärtchen steht | Das hilft |
|---|---|
| **hält das Programm an.** | Eine Funktion der Bibliothek hat einen falschen Wert bekommen, z. B. `analogWriteResolution(0)`. Prüfe die Werte in den Klammern. |
| **Der Interrupt … ist eingeschaltet, hat aber keine Funktion.** | Schreibe die Funktion mit genau dem Namen, der im Kärtchen steht, z. B. `ADC1_IRQHandler`. In einem Arduino-Programm gehört `extern "C"` davor. |
| **wartet endlos, weil die Interrupts gesperrt sind.** | Nach `noInterrupts()` steht die Zeit für `delay()` und `millis()` still. Rufe zuerst `interrupts()` auf und warte erst danach. Zwischen beiden sollten nur wenige, kurze Befehle stehen. |
| **wartet endlos, weil die Interrupt-Funktion noch läuft.** | In einer Interrupt-Funktion steht die Zeit für `delay()` und `millis()` still, und andere Interrupts müssen warten. Setze dort nur eine Variable, die du mit `volatile` anlegst, und warte erst in `loop()`. |
| **läuft ohne Pause.** | Lösche in der Interrupt-Funktion das Flag, das den Interrupt ausgelöst hat, z. B. `TIM3->SR = 0;`. |

## 3.3 Signale – Beispiel Ampel

Der Bereich Signale arbeitet wie ein **Oszilloskop**: Er zeichnet auf, wann welcher Pin HIGH oder LOW ist. Die Zeit läuft von links nach rechts, ganz rechts ist „jetzt“.

![Die Signale der Ampel, angehalten an der letzten Flanke von PA6](../bilder/de/3.3-1.webp){w=98}

::: legende
1. **Zeitfenster:** wie viel Zeit zu sehen ist, von 10 µs bis 60 s.
2. **Letzte Flanke** springt zum letzten Pegelwechsel. Mit **◄** und **►** gehst du von Flanke zu Flanke.
3. **Live** lässt die Anzeige wieder mitlaufen.
4. **Pin-Name:** Ein Klick macht die Zeile aktiv (blau). „Letzte Flanke“ sucht dann nur noch dort.
5. **Das Diagramm:** oben = HIGH, unten = LOW. Ein Klick setzt den **Cursor** (siehe unten).
:::

Oben stehen nur die Tasten, die gerade nützlich sind. **Anzeige halten** friert das Bild ein; dann blätterst du mit dem Regler **Zeitpunkt** zurück. Liegen UART, SPI oder I²C an den Pins, kommt **Bytes anzeigen** dazu: Es übersetzt die Übertragungen in lesbare Werte.

**◫ ▾** in der Kopfleiste zeigt die Anlage und ihre Signale nebeneinander (Kapitel 3.6).

Fährst du mit der Maus über das Diagramm, steht die Zeit direkt an der Maus. Ob ein Pin Eingang oder Ausgang ist, zeigt der Hinweis am Pin-Namen. Pins ohne Pegelwechsel blendet Machinula aus. Die Konsole (Serial = USART2 an PA2/PA3) hat im Simulator kein Pinsignal; ihre Zeichen stehen in der Konsole.

Im Versuchsaufbau zeigt „Signale“ auch Eingänge mit angeschlossenem Bauteil und die Spannung an deinen Messspitzen als Kurve (Kapitel 5.9). Im Kinosaal steht dort die Spannung nach dem RC-Glied (Kapitel 4.17).

Schnelle Pulse merkt sich Machinula nur für einige Sekunden. Weiter zurück fehlt in dieser Zeile die Linie.

### Der Cursor

Der Cursor ist eine **orange Zeitmarke**. Mit ihm suchst du Flanken von einer bestimmten Stelle aus, zum Beispiel mitten in einem langen Verlauf.

![Der Cursor: „Letzte Flanke“ hat die letzte Flanke von PA6 davor gefunden](../bilder/de/3.3-2.webp){w=98}

::: legende
1. **Die Cursor-Linie.** Ein Klick ins Diagramm setzt sie, macht die Zeile darunter aktiv und hält die Anzeige an.
2. **Die Zeit des Cursors** steht unter der Zeitachse.
3. Die gefundene Flanke (blauer Pfeil) mit ihrer genauen Zeit: „Letzte Flanke“ springt zur letzten Flanke der aktiven Zeile vor dem Cursor.
4. ◄ und ► gehen vom Cursor aus zur vorherigen bzw. nächsten Flanke.
:::

- Ein Klick **auf** den Cursor oder auf **Live** löscht ihn wieder.
- Fährst du nur mit der Maus über das Diagramm, steht die Zeit an der Maus; die Pegel liest du am Diagramm ab.
- Der Cursor wird nicht gespeichert. Nach einem Neustart von Machinula ist er weg.

### So misst du eine Zeit

1. Die Zeile des Pins anklicken, z. B. **PA6 · grün**.
2. **Letzte Flanke** anklicken und die Zeit am blauen Pfeil notieren.
3. Mit **◄** zur Flanke davor gehen und deren Zeit notieren.
4. Beide Zeiten voneinander abziehen. Bei der Ampel ergibt das für Grün 5 s.

Liegt die gesuchte Stelle weiter zurück, setze zuerst den **Cursor** kurz dahinter. Dann findet „Letzte Flanke“ die Flanke direkt davor.

Tabelle: Welches Zeitfenster passt?

| Das möchtest du sehen | passendes Zeitfenster |
|---|---|
| **Ampelphasen, Blinken** | 5 s bis 20 s |
| **Servo-Pulse (alle 20 ms)** | 50 ms |
| **Prellen eines Tasters** | 10 ms |
| **ein UART-Telegramm (9600 Baud)** | 20 ms |
| **PWM mit 1 kHz** | 5 ms |
| **ein I²C-Telegramm** | 200 µs |
| **ein SPI-Byte** | 20 µs |

## 3.4 Pins, Timer und Prozessor – Beispiel Blinkly

Hier schaust du in den Mikrocontroller hinein. **Pins** und **Timer** stehen in der Leiste unter „Beobachten“. Der Bereich **Prozessor** unter „Für Fortgeschrittene“ hat vier Unterpunkte: Assembler, Codespeicher, Stack und Pipeline.

### Pins

Der Bereich **Pins** zeigt den Chip mit allen 48 Anschlüssen. Die Farbe verrät den Zustand: Gelb steht zum Beispiel für „Ausgang HIGH“. Bei Blinkly wechselt PA5 im Takt der LED die Farbe. Ein gelbes Dreieck an einem Panel der Lernsituation zeigt einen falsch eingestellten I2C-Pin: Er braucht Open-Drain statt Push-Pull.

![Pins: PA5 ist ausgewählt](../bilder/de/3.4-1.webp){w=98}

::: legende
1. **Pins** in der Leiste.
2. **PA5**, der Pin der LED. Klicke auf einen Pin, um ihn auszuwählen.
3. **Pin-Details:** Modus, Pegel, Pull-Widerstand und wo der Pin angeschlossen ist.
:::

### Assembler und Haltepunkte

Der Prozessor versteht kein C++. Der Compiler übersetzt dein Programm in **Maschinenbefehle**. Im **Assembler** siehst du sie, und mit **Einzelschritt** gehst du sie einzeln durch.

![Assembler: Die Funktion loop() von Blinkly, angehalten am Haltepunkt](../bilder/de/3.4-2.webp){w=98}

::: legende
1. **Haltepunkte beachten:** Ist das Kästchen aus, läuft die Simulation über Haltepunkte hinweg. Einzelschritt schaltet es selbst ein.
2. **Einzelschritt** führt genau einen Maschinenbefehl aus.
3. **Aufruf am Stück** führt eine aufgerufene Funktion ganz aus, z. B. digitalWrite oder delay.
4. **Haltepunkt** (roter Punkt): Klicke links neben einen Befehl. Das Programm hält dort an.
5. **Markierte Zeile:** der Befehl, der als Nächstes kommt. Rot: der Befehl, an dem das Programm abgestürzt ist (Kapitel 3.2).
6. **Register:** die schnellen Zwischenspeicher des Prozessors. Geänderte Werte sind hervorgehoben.
:::

1. Blinkly starten, **Prozessor → Assembler** öffnen und die Funktion `loop` auswählen.
2. **Einen Haltepunkt am Anfang von loop setzen. Haltepunkte beachten muss an sein.**
3. Mit **Einzelschritt** weitergehen und beobachten, wie sich die Register ändern.
4. Bei `bl … <digitalWrite>` auf **Aufruf am Stück** klicken. Danach ist die LED an.

### Codespeicher

Im Flash-Speicher liegt dein Programm als lange Folge von Bytes. Jeder Befehl belegt 2 oder 4 Bytes.

![Codespeicher von Blinkly](../bilder/de/3.4-3.webp){w=98}

::: legende
1. **→ PC** springt zu der Stelle, an der der Prozessor gerade arbeitet (PC = Programmzähler).
2. **Die Bytes** in hexadezimaler Schreibweise. Der gelbe Rahmen markiert den nächsten Befehl, die Farben zeigen, was zu welcher Funktion gehört.
:::

### Stack

Ruft ein Programm eine Funktion auf, muss es sich merken, wohin es danach zurückkehren soll. Dafür gibt es den **Stack** (Stapel). Er wächst bei jedem Aufruf und schrumpft bei der Rückkehr.

![Stack: angehalten am Anfang der Funktion delay()](../bilder/de/3.4-4.webp){w=98}

::: legende
1. **Der Stapel** mit Adressen, Werten und ihrer Bedeutung. Die rote Zeile ist der Stackpointer SP.
2. **Die Aufrufkette:** `delay` wurde von `loop` aufgerufen, `loop` von `main`, `main` vom `Reset_Handler`.
:::

### Pipeline

Die **Pipeline** ist das Fließband des Prozessors: Während ein Befehl ausgeführt wird, wird der nächste schon vorbereitet. Machinula zeigt das Lehrbuchmodell mit fünf Stufen. Der echte Cortex-M0+ hat nur zwei.

![Pipeline: oben das Mehrtaktdiagramm, darunter das Schaltbild](../bilder/de/3.4-5.webp){w=98}

::: legende
1. **Takt** rückt jeden Befehl um eine Stufe weiter.
2. **Einfach / Ausführlich** schaltet zwischen dem vereinfachten und dem vollständigen Schaltbild um.
:::

### Timer – Beispiel Bahnübergang

Den Bereich Timer findest du in der Leiste unter „Beobachten“.

Das Blockschaltbild zeigt, was ein Hardware-Timer gerade rechnet. Beim Bahnübergang sorgt TIM3 dafür, dass die Lampen genau alle 0,5 s umschalten.

![Der Timer TIM3 beim Bahnübergang](../bilder/de/3.4-6.webp){w=98}

::: legende
1. **Vorteiler (Prescaler):** Er teilt den Takt von 48 MHz durch PSC + 1, hier durch 48 000. Übrig bleiben 1000 Schritte je Sekunde.
2. **Zähler CNT:** Er zählt bei jedem Schritt um 1 hoch.
3. **Überlaufwert ARR:** Nach 499 beginnt der Zähler wieder bei 0. Das sind 500 Schritte, also 0,5 s. Dabei löst er einen **Interrupt** aus.
:::

::: achtung Merke

Zeit bis zum Überlauf = Vorteiler · Überlauf / 48 MHz. Beispiel: 48 000 · 500 / 48 000 000 Hz = 0,5 s.

In deinem Programm schreibst du `setPrescaleFactor(48000)` und `setOverflow(500)`. Die Funktionen ziehen die 1 selbst ab.

:::

Das Blockschaltbild zeigt nur Namen und Werte. Das Kästchen Details oben blendet die Registernamen (z. B. TIMx_SR Bit 0), die Hinweise an den Leitungen und die Erklärungen „Was der Timer gerade rechnet“, „So läuft ein Durchgang ab“ und „Formeln und Rechenweg“ ein. Unter dem Blockschaltbild stehen zwei eingeklappte Rechner; ein Klick öffnet sie. Sie rechnen dir zu einer gewünschten Zeit oder Frequenz die passenden Werte aus.

## 3.5 MQTT – Beispiel Wetterstation

Dieser Bereich zeigt den Nachrichtenverkehr der Lernsituation „Wetterstation mit MQTT“. In der Leiste steht er nur bei dieser Lernsituation. Was Broker, Topic und QoS bedeuten, steht in Kapitel 4 bei der Wetterstation.

### Ablauf

![Ablauf: Die Wetterstation meldet sich beim Broker an](../bilder/de/3.5-1.webp){w=98}

::: legende
1. **CONNECT:** Die Wetterstation meldet sich beim Broker an. Er antwortet mit CONNACK.
2. **PUBLISH:** Sie veröffentlicht „online“ unter `wetter/status`.
3. Der Broker schickt die Nachricht **weiter** an die Anzeige.
4. **SUBSCRIBE:** Die Wetterstation abonniert selbst das Topic `wetter/intervall`.
5. Jede Zeile ist ein Paket, die Zeit läuft von oben nach unten. Soll die Anzeige stehen bleiben, nimm den Haken bei „Neueste unten verfolgen“ weg. **Ein Klick auf eine Zeile öffnet das Paket.**
:::

### Pakete

![Ein PUBLISH-Paket, Byte für Byte zerlegt](../bilder/de/3.5-2.webp){w=98}

::: legende
1. **Typ:** nur bestimmte Pakete anzeigen.
2. **Pakettyp:** die oberen 4 Bit des ersten Bytes. 3 bedeutet PUBLISH.
3. **Flags:** die unteren 4 Bit. Hier QoS 1 mit Retain.
4. **Topic:** die Betreffzeile der Nachricht.
5. **Nachricht** (Payload): der eigentliche Inhalt, hier 12.0.
6. **Die Bytes** des Pakets. Ein Klick auf ein Feld markiert seine Bytes gelb.
:::

### Broker

![Broker: was er gerade weiß](../bilder/de/3.5-3.webp){w=98}

::: legende
1. **Clients:** Wer ist angemeldet? Mit Keepalive und Last Will.
2. **Abonnements:** Wer möchte welche Topics bekommen? `wetter/#` heißt „alles unter wetter/“.
3. **Retain-Nachrichten:** die zuletzt gespeicherten Werte.
:::

### AT-Befehle

![AT-Befehle zwischen NUCLEO und WLAN-Modul](../bilder/de/3.5-4.webp){w=98}

::: legende
1. `AT+CWJAP` verbindet mit dem **WLAN**.
2. `AT+MQTTCONN` verbindet mit dem **Broker**.
3. `AT+MQTTPUB` veröffentlicht einen Messwert.
4. `+MQTTSUBRECV` ist eine ankommende Nachricht.
:::

## 3.6 Geteilte Ansicht

Oft willst du die Anlage und ein Diagramm gleichzeitig sehen, zum Beispiel die Ampel und ihre Signale. Dafür gibt es die geteilte Ansicht (wie „Split View“ bei Apple). Du öffnest sie mit **◫ ▾** in der Kopfleiste (rechts neben dem Tempo) und wählst im Menü, was in die zweite Hälfte kommt: **Signale**, **Pins**, **Timer**, **Prozessor** oder – bei der Wetterstation – **MQTT**. Die Lernsituation bleibt daneben und lässt sich weiter bedienen.

![Geteilte Ansicht: links die Ampel, rechts ihre Signale](../bilder/de/3.6-1.webp){w=98}

::: legende
1. **◫ ▾** öffnet das Menü: Ein Häkchen zeigt, was gerade in der zweiten Hälfte steht; ein Klick auf einen anderen Bereich wechselt sie.
2. **Trennlinie:** Ziehen ändert die Breite, ein Doppelklick teilt wieder halbe-halbe.
3. **⇄** tauscht die Seiten: Die beiden Hälften wechseln die Seite, z. B. Signale links und die Ampel rechts. Die Taste erscheint nur, solange die Ansicht geteilt ist. Machinula merkt sich die Reihenfolge.
4. **✕** in der schmalen Leiste über der zweiten Hälfte schließt sie. Die Lernsituation bzw. der Versuchsaufbau bleibt, auch wenn die Seiten getauscht sind.
:::

Machinula merkt sich die Aufteilung. Ist das Fenster schmal (unter etwa 1000 Bildpunkten), stehen beide Bereiche untereinander; ⇄ tauscht dann oben und unten. Auf einem kleinen Bildschirm hilft es, die Leiste mit **«** schmal zu machen. In Fenstern unter 700 Bildpunkten, z. B. neben dem Code, macht Machinula das selbst. Am Beamer zeigt **⤢** (Taste F) nur die Lernsituation.
