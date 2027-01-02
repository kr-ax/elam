# 4 Die Lernsituationen

Jede Lernsituation ist gleich aufgebaut: Zuerst erfährst du, worum es geht und wie die Anlage aussieht. Dann folgen alle Ein- und Ausgänge, die Funktionsweise und deine Aufgabe. Am Ende stehen Tipps und eine Checkliste, mit der du dein Programm selbst prüfst. Darauf folgt die Musterlösung mit Erklärungen und typischen Fehlern.

::: tipp So gehst du am besten vor

1. Lies die Lernsituation und schau dir das Bild an.
2. Setze in Machinula den Haken **Musterlösung** und beobachte, wie es am Ende aussehen soll.
3. Nimm das **Startgerüst** aus Anhang A als Ausgangspunkt.
4. Arbeite die Stufen der Reihe nach ab. Baue und teste nach **jeder** Stufe.
5. Prüfe zum Schluss alles mit der Checkliste. Erst dann lies die Musterlösung.

:::

Bei **Tastern** gilt: Ein Taster gegen GND liefert gedrückt **LOW** und braucht einen Pull-up (`INPUT_PULLUP`). Das kommt in vielen Lernsituationen vor.

Im Bild **„So sieht es unter Signale aus“** siehst du, welche Signale ein richtiges Programm erzeugt. Vergleiche dein eigenes damit.

## 4.1 Blinkly

::: steckbrief
- **Auswahl in Machinula** GPIOs → Blinkly
- **Schwierigkeit** ●○○○○
- **Das lernst du**
  - einen Pin als Ausgang einrichten (`pinMode`)
  - einen Ausgang ein- und ausschalten (`digitalWrite`)
  - mit `delay` warten
  - den Unterschied zwischen `setup()` und `loop()` erklären
- **Das solltest du vorher können** keine Vorkenntnisse nötig – das ist dein Einstieg
:::

### Worum geht es?

Blinkly ist das „Hallo Welt“ der Mikrocontroller: Eine LED blinkt. Wenn das klappt, weißt du, dass PlatformIO, das Bauen und Machinula richtig eingerichtet sind.

### Aufbau

Die LED liegt zwischen dem Pin PA5 und GND. Mehr brauchst du nicht: Es gibt **einen Ausgang** und **keinen Eingang**.

![Aufbau der Lernsituation „Blinkly“](../bilder/de/4.1-1.webp){w=98}

::: legende
1. **LED LD4.** Das ist die grüne LED, die auf dem echten NUCLEO-Board schon eingebaut ist.
2. **Pin PA5** (auf dem Board auch D13). Er ist mit dem Pluspol der LED verbunden.
3. **GND** (Masse, Minuspol). Der Stromkreis schließt sich über GND.
4. **Zustandsanzeige.** Hier steht, ob die LED an oder aus ist und welchen Pegel PA5 hat.
:::

### Ein- und Ausgänge

Diese Lernsituation hat **keine Eingänge**.

Tabelle: Ausgänge (Blinkly)

| Pin | Arduino | Ausgang | Pegel |
|---|---|---|---|
| **PA5** | D13 | grüne LED LD4 | HIGH = an, LOW = aus |

### So funktioniert es

- Legt dein Programm PA5 auf **HIGH** (3,3 V), fließt Strom durch die LED und sie leuchtet.
- Legt es PA5 auf **LOW** (0 V), fließt kein Strom und sie ist dunkel.
- Damit man das Blinken sieht, muss das Programm zwischen den Wechseln **warten**.

### Deine Aufgabe

Die LED blinkt mit 1 Hz: 0,5 s an, 0,5 s aus.

**In Stufen:**

1. Bringe die LED zum Blinken (0,5 s an, 0,5 s aus).
2. Lass sie schneller blinken: 0,1 s an, 0,1 s aus.
3. Gib bei jedem Wechsel „LED an“ bzw. „LED aus“ auf der Konsole aus.
4. ★ Programmiere ein kurzes Doppelblinken wie bei einem Einsatzfahrzeug.

::: tipp Tipps

- `setup()` läuft einmal, `loop()` läuft immer wieder. Überlege, was wohin gehört.
- `delay(500)` wartet 500 Millisekunden, also eine halbe Sekunde.
- Vergiss die zweite Pause nicht: Ohne sie geht die LED nach dem Ausschalten sofort wieder an.

:::

### So sieht es unter Signale aus

![PA5 im Zeitfenster 5 s: Alle 0,5 s wechselt der Pegel.](../bilder/de/4.1-2.webp){w=98}

::: pruefen Fertig? Prüfe dein Programm

- Die LED ist gleich lange an und aus.
- Unter Signale (Zeitfenster 5 s) ist jede Stufe 0,5 s lang.

:::

::: loesung Musterlösung

**So funktioniert die Lösung**

`setup()` macht PA5 mit `pinMode(P_LED, OUTPUT)` zum Ausgang. `loop()` schaltet ein, wartet 500 ms, schaltet aus und wartet noch einmal 500 ms. Das ergibt eine Periodendauer von 1 s, also 1 Hz.

**Typische Fehler und Hinweise**

- Das zweite `delay` fehlt: Die LED scheint dauernd zu leuchten.
- `pinMode` steht in `loop()`: läuft trotzdem, ist aber unnötig.

**Themen:** Portpin: Eingabe und Ausgabe · **Quelltext:** Anhang D.1

:::

## 4.2 Ampel

::: steckbrief
- **Auswahl in Machinula** GPIOs → Ampel
- **Schwierigkeit** ●○○○○
- **Das lernst du**
  - mehrere Ausgänge gleichzeitig steuern
  - einen Ablauf in Phasen zerlegen
  - wiederkehrenden Code in eine eigene Funktion auslagern
- **Das solltest du vorher können** Blinkly
:::

### Worum geht es?

An einer Straße steht eine Verkehrsampel. Dein Programm soll die Lampen genau so schalten, wie du es von echten Ampeln kennst.

### Aufbau

Jede Lampe hängt an einem eigenen Ausgang. Die Minuspole liegen gemeinsam an GND.

Gelb liegt bewusst an PA1 und nicht an PA2: PA2 ist auf dem NUCLEO die Leitung zum PC und darf nicht benutzt werden.

![Aufbau der Lernsituation „Ampel“](../bilder/de/4.2-1.webp){w=98}

::: legende
1. **Die Ampel** mit den drei Lampen Rot, Gelb und Grün.
2. **Die Pins der Lampen:** PA11 (rot), PA1 (gelb) und PA6 (grün).
3. **GND**, der gemeinsame Minuspol aller Lampen.
:::

### Ein- und Ausgänge

Diese Lernsituation hat **keine Eingänge**.

Tabelle: Ausgänge (Ampel)

| Pin | Arduino | Ausgang | Pegel |
|---|---|---|---|
| **PA11** | A4 | Ampel, rote Lampe | HIGH = an |
| **PA1** | A1 | Ampel, gelbe Lampe | HIGH = an |
| **PA6** | D12 | Ampel, grüne Lampe | HIGH = an |

### So funktioniert es

- Eine Lampe leuchtet, solange ihr Pin HIGH ist. Es dürfen auch mehrere gleichzeitig leuchten (Rot + Gelb).
- Die Ampel „weiß“ nichts von Verkehrsregeln. Schaltest du Rot und Grün gleichzeitig ein, leuchten auch beide.

### Deine Aufgabe

Die Ampel durchläuft immer wieder diese Phasen:

Tabelle: Ampelphasen

| Phase | Rot | Gelb | Grün | Dauer |
|---|---|---|---|---|
| **1 Rot** | an | aus | aus | 5 s |
| **2 Rot + Gelb** | an | an | aus | 2 s |
| **3 Grün** | aus | aus | an | 5 s |
| **4 Gelb** | aus | an | aus | 1 s |

**In Stufen:**

1. Lass nur die rote Lampe leuchten.
2. Programmiere alle vier Phasen nacheinander.
3. Schreibe eine Funktion `zeigePhase(rot, gelb, gruen, dauer)` und benutze sie viermal.
4. ★ Nachtbetrieb: Nach drei Durchläufen blinkt nur noch Gelb.

::: tipp Tipps

- In jeder Phase musst du alle drei Lampen festlegen – auch die, die aus sein sollen.
- Schreibe dir die Phasen zuerst als Tabelle auf (siehe oben).

:::

### So sieht es unter Signale aus

![Die drei Lampen im Zeitfenster 20 s. Rot und Gelb überlappen sich 2 s lang.](../bilder/de/4.2-2.webp){w=98}

::: pruefen Fertig? Prüfe dein Programm

- Rot und Grün leuchten nie gleichzeitig.
- Unter Signale (Zeitfenster 20 s) stimmen Reihenfolge und Dauer.

:::

::: loesung Musterlösung

**So funktioniert die Lösung**

Die Funktion `zeigePhase()` setzt alle drei Lampen und wartet danach. So kann keine Lampe vergessen werden. `loop()` besteht nur noch aus vier Aufrufen – die Phasentabelle steht praktisch im Code.

**Typische Fehler und Hinweise**

- Eine Lampe wird nicht ausgeschaltet und leuchtet in der nächsten Phase weiter.
- PA2 statt PA1 gewählt (Leitung zum PC).

**Themen:** Portpin, Operationen mit Übergabewert · **Quelltext:** Anhang D.2

:::

## 4.3 Ampel mit Kontaktschleife

::: steckbrief
- **Auswahl in Machinula** GPIOs → Ampel mit Kontaktschleife
- **Schwierigkeit** ●●○○○
- **Das lernst du**
  - einen Eingang abfragen (`digitalRead`)
  - auf ein Ereignis warten (`while`)
  - einen offenen Eingang mit Pull-down absichern
- **Das solltest du vorher können** Ampel
:::

### Worum geht es?

Nachts fährt kaum jemand. Die Ampel soll deshalb Rot zeigen, bis wirklich ein Auto kommt. In der Straße liegt dafür eine Kontaktschleife, die das Auto erkennt.

### Aufbau

Zu den drei Ausgängen der Ampel kommt ein **Eingang**: die Kontaktschleife an PA7.

![Aufbau der Lernsituation „Ampel mit Kontaktschleife“](../bilder/de/4.3-1.webp){w=98}

::: legende
1. **Das Auto.** Du ziehst es mit der Maus über die Straße.
2. **Die Kontaktschleife** in der Fahrbahn, angeschlossen an PA7.
3. **Die Ampel** für die Autos.
4. **Die Pins der Lampen:** PA11, PA1 und PA6.
:::

### Ein- und Ausgänge

Tabelle: Eingänge (Ampel mit Kontaktschleife)

| Pin | Arduino | Eingang | Pegel |
|---|---|---|---|
| **PA7** | D11 | Kontaktschleife in der Straße | HIGH = Auto steht auf der Schleife, LOW = frei |

Tabelle: Ausgänge (Ampel mit Kontaktschleife)

| Pin | Arduino | Ausgang | Pegel |
|---|---|---|---|
| **PA11** | A4 | Ampel, rote Lampe | HIGH = an |
| **PA1** | A1 | Ampel, gelbe Lampe | HIGH = an |
| **PA6** | D12 | Ampel, grüne Lampe | HIGH = an |

### So funktioniert es

- Steht das Auto auf der Schleife, liegt an PA7 **HIGH**, sonst **LOW**. Der aktuelle Pegel steht in der Zeichnung.
- Das Auto fährt nicht von selbst. Nur du bewegst es.
- Verlässt das Auto die Schleife, wird PA7 sofort wieder LOW.

### So bedienst du die Anlage

- Auto mit der Maus anfassen und auf die Schleife ziehen.
- Alternativ das Auto anklicken und mit den Pfeiltasten bewegen.

### Deine Aufgabe

Die Ampel steht auf Rot. Kommt ein Auto auf die Schleife, läuft **ein** Zyklus ab: Rot 5 s → Rot + Gelb 2 s → Grün 5 s → Gelb 1 s → Rot. Der nächste Zyklus startet erst, wenn das Auto die Schleife verlassen hat und wieder eines kommt.

**In Stufen:**

1. Zeige Rot und gib den Zustand der Schleife auf der Konsole aus.
2. Starte einen Zyklus, sobald ein Auto auf der Schleife steht.
3. Verhindere, dass der Zyklus sofort neu beginnt, wenn das Auto stehen bleibt.
4. ★ Das Auto steht nach der Grünphase noch auf der Schleife: Verlängere Grün um 3 s.

::: tipp Tipps

- Warten auf ein Auto heißt: Solange PA7 LOW ist, tue nichts. Das ist eine `while`-Schleife.
- `INPUT_PULLDOWN` sorgt dafür, dass ohne Auto sicher LOW gelesen wird.

:::

### So sieht es unter Signale aus

![Das Auto steht bis 12 s auf der Schleife (PA7). Danach läuft der Zyklus noch zu Ende und es bleibt Rot.](../bilder/de/4.3-2.webp){w=98}

::: pruefen Fertig? Prüfe dein Programm

- Ohne Auto bleibt die Ampel Rot.
- Bleibt das Auto stehen, läuft genau ein Zyklus.
- Fährt es weg und kommt wieder, läuft ein neuer Zyklus.

:::

::: loesung Musterlösung

**So funktioniert die Lösung**

Der Ablauf besteht aus drei Schritten: warten auf PA7 = HIGH, ein Zyklus, warten auf PA7 = LOW. Die zweite Warteschleife ist entscheidend. Ohne sie startet der Zyklus bei stehendem Auto endlos neu. `INPUT_PULLDOWN` hält den Eingang ohne Auto sicher auf LOW.

**Typische Fehler und Hinweise**

- `if` statt `while`: Der Zyklus läuft nur, wenn das Auto genau im richtigen Moment da ist.
- Der dritte Schritt fehlt.

**Themen:** Portpin, WHILE-Schleife, Operationen mit Übergabewert · **Quelltext:** Anhang D.3

:::

## 4.4 Ampel mit Kontaktschleife und 7-Segment-Anzeige

::: steckbrief
- **Auswahl in Machinula** GPIOs → Ampel mit Kontaktschleife und 7-Segment-Anzeige
- **Schwierigkeit** ●●○○○
- **Das lernst du**
  - eine 7-Segment-Anzeige ansteuern
  - Ziffern als Bitmuster in einem Array speichern
  - einen ganzen Port auf einmal beschreiben (`GPIOB->ODR`)
- **Das solltest du vorher können** Ampel mit Kontaktschleife
:::

### Worum geht es?

Wer an der Ampel wartet, möchte wissen, wie lange es noch dauert. Deshalb bekommt die Ampel eine Restzeit-Anzeige.

### Aufbau

Wie bei „Ampel mit Kontaktschleife“, dazu kommt die Anzeige an **Port B**.

Die Anzeige hat eine **gemeinsame Kathode**: Ein Segment leuchtet, wenn sein Pin HIGH ist.

Die Segmente heißen a (oben), b (rechts oben), c (rechts unten), d (unten), e (links unten), f (links oben) und g (Mitte).

![Aufbau der Lernsituation „Ampel mit Kontaktschleife und 7-Segment-Anzeige“](../bilder/de/4.4-1.webp){w=98}

::: legende
1. **Die 7-Segment-Anzeige** zeigt die Restzeit in Sekunden.
2. **Die sieben Segment-Pins** PB0 (Segment a) bis PB6 (Segment g).
3. **Das Auto**, das du mit der Maus ziehst.
4. **Die Kontaktschleife** an PA7.
5. **Die Ampel.**
6. **Die Pins der Lampen:** PA11, PA1 und PA6.
:::

### Ein- und Ausgänge

Tabelle: Eingänge (Ampel mit Kontaktschleife und 7-Segment-Anzeige)

| Pin | Arduino | Eingang | Pegel |
|---|---|---|---|
| **PA7** | D11 | Kontaktschleife in der Straße | HIGH = Auto steht auf der Schleife, LOW = frei |

Tabelle: Ausgänge (Ampel mit Kontaktschleife und 7-Segment-Anzeige)

| Pin | Arduino | Ausgang | Pegel |
|---|---|---|---|
| **PA11** | A4 | Ampel, rote Lampe | HIGH = an |
| **PA1** | A1 | Ampel, gelbe Lampe | HIGH = an |
| **PA6** | D12 | Ampel, grüne Lampe | HIGH = an |
| **PB0 … PB6** | D10, A3, –, D3, D5, D6, D1 | 7-Segment-Anzeige, Segmente a … g (gemeinsame Kathode) | HIGH = Segment leuchtet |

### So funktioniert es

- Weil die Segmente der Reihe nach an PB0 bis PB6 liegen, kann man eine Ziffer als **eine Zahl** auf den Port schreiben: Bit 0 ist Segment a, Bit 6 ist Segment g.
- Beispiel Ziffer 1: Es leuchten b und c, also Bit 1 und Bit 2 → 0000 0110₂ = 0x06.
- Alles Übrige verhält sich wie bei „Ampel mit Kontaktschleife“.

### So bedienst du die Anlage

- Auto mit der Maus auf die Schleife ziehen, wie in der vorigen Lernsituation.

### Deine Aufgabe

Zusätzlich zum Ampelzyklus zählt die Anzeige in jeder Phase die Restzeit herunter (z. B. 5, 4, 3, 2, 1). Ist kein Auto da, zeigt sie ein Minus-Zeichen.

Tabelle: Zum Ausfüllen: Bitmuster der Ziffern

| Ziffer | g | f | e | d | c | b | a | hex |
|---|---|---|---|---|---|---|---|---|
| **0** | 0 | 1 | 1 | 1 | 1 | 1 | 1 | 0x3F |
| **1** | 0 | 0 | 0 | 0 | 1 | 1 | 0 | 0x06 |
| **2** |  |  |  |  |  |  |  |  |
| **3** |  |  |  |  |  |  |  |  |
| **4** |  |  |  |  |  |  |  |  |
| **5** |  |  |  |  |  |  |  |  |
| **6** |  |  |  |  |  |  |  |  |
| **7** |  |  |  |  |  |  |  |  |
| **8** |  |  |  |  |  |  |  |  |
| **9** |  |  |  |  |  |  |  |  |

**In Stufen:**

1. Zeige die feste Ziffer 8 an.
2. Fülle das Array mit allen Bitmustern von 0 bis 9 und zähle im Sekundentakt durch.
3. Baue den Countdown in den Ampelzyklus ein.
4. Zeige im Ruhezustand ein Minus-Zeichen (nur Segment g).

::: tipp Tipps

- Port B muss zuerst eingeschaltet werden: `__HAL_RCC_GPIOB_CLK_ENABLE();`
- `GPIOB->MODER = 0x1555;` macht PB0 bis PB6 zu Ausgängen.
- Ein Countdown ist eine `for`-Schleife, die rückwärts zählt und in jedem Schritt 1 s wartet.

:::

### So sieht es unter Signale aus

![Lampen, Kontaktschleife und alle sieben Segmente im Zeitfenster 20 s.](../bilder/de/4.4-2.webp){w=98}

::: pruefen Fertig? Prüfe dein Programm

- Die Anzeige passt zur Phase: 5 … 1 bei Rot, 2 … 1 bei Rot + Gelb, 5 … 1 bei Grün, 1 bei Gelb.
- Ohne Auto steht ein Minus in der Anzeige.

:::

::: loesung Musterlösung

**So funktioniert die Lösung**

Die Bitmuster lauten 0x3F, 0x06, 0x5B, 0x4F, 0x66, 0x6D, 0x7D, 0x07, 0x7F, 0x6F; das Minus-Zeichen ist 0x40. `zeigePhase()` zählt mit einer `for`-Schleife von der Dauer bis 1 herunter und wartet jeweils 1 s. `GPIOB->ODR` schreibt alle Segmente gleichzeitig.

**Typische Fehler und Hinweise**

- Takt von Port B nicht eingeschaltet: Die Anzeige bleibt dunkel.
- Reihenfolge a … g vertauscht (Bit 0 ist a).
- Der Countdown endet bei 0 statt bei 1 und dauert dadurch 1 s zu lang.

**Themen:** Portausgabe (MODER, ODR), Portpin, FOR- und WHILE-Schleife · **Quelltext:** Anhang D.4

:::

## 4.5 Besucherzähler mit Taster

::: steckbrief
- **Auswahl in Machinula** GPIOs → Besucherzähler mit Taster (Prellen)
- **Schwierigkeit** ●●○○○
- **Das lernst du**
  - erklären, warum Taster prellen
  - einen Taster auf mehrere Arten entprellen
  - einen externen Interrupt benutzen (`attachInterrupt`)
- **Das solltest du vorher können** Ampel mit Kontaktschleife und 7-Segment-Anzeige
:::

### Worum geht es?

Am Eingang eines Museums drückt die Aufsicht für jeden Besucher einen Taster. Es dürfen höchstens 9 Besucher ins Haus. Doch der Zähler spinnt: Ein Druck zählt mehrfach.

### Aufbau

Die Taster verbinden den Pin beim Drücken mit **GND**. Losgelassen hängt der Pin in der Luft und braucht einen **Pull-up** (`INPUT_PULLUP`).

Daraus folgt: **gedrückt = LOW, losgelassen = HIGH.** Das ist genau umgekehrt, als man zuerst denkt.

![Aufbau der Lernsituation „Besucherzähler mit Taster“](../bilder/de/4.5-1.webp){w=98}

::: legende
1. **Taster „Besucher zählen“** an PA7.
2. **Taster „Zähler auf 0“** an PA0.
3. **Lampen** „Platz frei“ (grün, PA6) und „Haus voll“ (rot, PA11).
4. **7-Segment-Anzeige** an PB0 bis PB6.
5. **Schaltbild der Taster.** Beide schalten gegen GND.
6. **Mini-Oszilloskop.** Es zeigt die letzte Flanke an PA7 – hier siehst du das Prellen.
:::

### Ein- und Ausgänge

Tabelle: Eingänge (Besucherzähler mit Taster)

| Pin | Arduino | Eingang | Pegel |
|---|---|---|---|
| **PA7** | D11 | Taster „Besucher zählen“ gegen GND | gedrückt = LOW, braucht Pull-up |
| **PA0** | A0 | Taster „Zähler auf 0“ gegen GND | gedrückt = LOW, braucht Pull-up |

Tabelle: Ausgänge (Besucherzähler mit Taster)

| Pin | Arduino | Ausgang | Pegel |
|---|---|---|---|
| **PA6** | D12 | Lampe „Platz frei“ (grün) | HIGH = an |
| **PA11** | A4 | Lampe „Haus voll“ (rot) | HIGH = an |
| **PB0 … PB6** | D10, A3, –, D3, D5, D6, D1 | 7-Segment-Anzeige, Segmente a … g (gemeinsame Kathode) | HIGH = Segment leuchtet |

### So funktioniert es

- Beim Drücken federt der Kontakt: Er öffnet und schließt in wenigen Millisekunden mehrmals. Das nennt man **Prellen**.
- Der Mikrocontroller ist so schnell, dass er jeden dieser Wechsel einzeln sieht.
- Auch beim **Loslassen** prellt der Taster.
- Über dem Oszilloskop stellst du die Prelldauer ein (1 bis 20 ms) oder schaltest das Prellen ab.

### So bedienst du die Anlage

- Taster mit der Maus drücken und gedrückt halten; der Zähl-Taster reagiert auch auf die Leertaste.
- Prellen mit dem Schalter „Prellen an“ ein- und ausschalten.

### Deine Aufgabe

Jeder Druck zählt genau **einen** Besucher. Die Anzeige zeigt die Anzahl, ab 9 Besuchern leuchtet „Haus voll“ statt „Platz frei“. Der zweite Taster setzt den Zähler auf 0.

**In Stufen:**

1. Zähle ohne Entprellen und beobachte, was passiert. Sieh dir das Prellen unter Signale an.
2. Entprelle mit `delay()`.
3. Richte einen Timer als **Stoppuhr** ein (1 Schritt = 1 ms) und entprelle damit, ohne das Programm anzuhalten.
4. Zähle mit einem externen Interrupt und der Stoppuhr.

::: tipp Tipps

- Gezählt wird nur der **Wechsel** von losgelassen zu gedrückt, nicht der gedrückte Zustand.
- Die Entprellzeit muss länger sein als das Prellen, z. B. 30 ms.
- Stoppuhr: Vorteiler 48 000 ergibt 1 ms je Schritt. Mit `setCount(0)` startest du sie neu, mit `getCount()` liest du sie ab.
- Variablen, die ein Interrupt ändert, brauchen `volatile`.
- Eine Interrupt-Funktion soll kurz sein: kein `delay`, kein `Serial.print`.

:::

### So sieht es unter Signale aus

![So sieht Prellen aus (Zeitfenster 10 ms): Ein einziger Druck erzeugt an PA7 mehrere Flanken.](../bilder/de/4.5-2.webp){w=98}

::: pruefen Fertig? Prüfe dein Programm

- Zehn Mal drücken: Die Anzeige bleibt bei 9 stehen und „Haus voll“ leuchtet.
- Es klappt auch mit 20 ms Prelldauer.
- Langes Drücken zählt nur einmal, auch nicht noch einmal beim Loslassen.

:::

::: loesung Musterlösung

**So funktioniert die Lösung**

TIM3 läuft als **Stoppuhr**: Vorteiler 48 000 → 1 Schritt = 1 ms. Jede Flanke an PA7 startet sie mit `setCount(0)` neu. Der Interrupt reagiert auf **beide** Flanken (`CHANGE`). Gezählt wird nur, wenn der Taster gedrückt ist **und** die Stoppuhr mindestens 30 ms zeigt – der Kontakt davor also 30 ms lang ruhig war. So werden die Prellflanken beim Drücken und beim Loslassen gleichermaßen ignoriert.

`loop()` zeigt nur noch an und liest den Reset-Taster. Bei ihm schadet Prellen nicht, denn „auf 0 setzen“ darf beliebig oft passieren.

**Typische Fehler und Hinweise**

- Nur fallende Flanken ausgewertet: Nach langem Drücken zählt das Prellen beim Loslassen mit.
- `setCount(0)` nur bei gültigem Druck statt bei jeder Flanke: gleicher Fehler.
- `resume()` vergessen: Die Stoppuhr steht, es wird nie gezählt.
- `volatile` fehlt.
- `besucher` wird größer als 9, dann wird hinter das Array gegriffen.

**Themen:** Externer Interrupt, Timer (getCount, setCount), Portausgabe · **Quelltext:** Anhang D.5

:::

## 4.6 Schrittmotor mit H-Brücke

::: steckbrief
- **Auswahl in Machinula** GPIOs → Schrittmotor mit H-Brücke (GPIO)
- **Schwierigkeit** ●●○○○
- **Das lernst du**
  - erklären, wie ein Schrittmotor funktioniert
  - eine H-Brücke ansteuern
  - eine Schrittfolge programmieren und die Richtung umkehren
- **Das solltest du vorher können** Ampel (mehrere Ausgänge)
:::

### Worum geht es?

Drucker, Plotter und 3D-Drucker bewegen sich mit Schrittmotoren, weil man sie sehr genau positionieren kann. Hier siehst du in einen aufgeschnittenen Motor hinein.

### Aufbau

Ein Pin liefert viel zu wenig Strom für einen Motor. Deshalb sitzt dazwischen ein **Treiber mit zwei H-Brücken** (wie das Modul L298N).

Jede H-Brücke hat zwei Eingänge und kann den Strom in beide Richtungen durch ihre Spule schicken.

![Aufbau der Lernsituation „Schrittmotor mit H-Brücke“](../bilder/de/4.6-1.webp){w=98}

::: legende
1. **Die Pins IN1 bis IN4** (PB3, PB4, PB5, PB0).
2. **H-Brücke A** steuert den Strom durch Spule A.
3. **H-Brücke B** steuert den Strom durch Spule B.
4. **Der Motor:** außen die beiden Spulen, innen der drehbare Magnet (Rotor).
5. **Die Schrittfolge** als Tabelle. Die aktive Zeile ist markiert.
:::

### Ein- und Ausgänge

Diese Lernsituation hat **keine Eingänge**.

Tabelle: Ausgänge (Schrittmotor mit H-Brücke)

| Pin | Arduino | Ausgang | Pegel |
|---|---|---|---|
| **PB3** | D3 | IN1 des Treibers (H-Brücke A, linke Seite) | HIGH = oberer Transistor leitet, LOW = unterer |
| **PB4** | D5 | IN2 des Treibers (H-Brücke A, rechte Seite) | HIGH = oberer Transistor leitet, LOW = unterer |
| **PB5** | D6 | IN3 des Treibers (H-Brücke B, linke Seite) | HIGH = oberer Transistor leitet, LOW = unterer |
| **PB0** | D10 | IN4 des Treibers (H-Brücke B, rechte Seite) | HIGH = oberer Transistor leitet, LOW = unterer |

### So funktioniert es

- Sind die zwei Eingänge einer Brücke **verschieden**, fließt Strom. Welcher HIGH ist, bestimmt die Richtung.
- Sind sie **gleich**, fließt kein Strom.
- Die stromdurchflossene Spule zieht den Magneten zu sich. Bestromt man die Spulen reihum, dreht sich der Rotor **Schritt für Schritt** um 90°.
- Dieselbe Folge rückwärts durchlaufen dreht den Motor rückwärts.

Tabelle: Das Verhalten im Detail (Schrittmotor mit H-Brücke)

| Bauteil | Genaues Verhalten |
|---|---|
| **Treiber** | Zwei H-Brücken wie beim L298N-Modul (ENA und ENB fest an). Jeder Eingang schaltet eine Seite einer Brücke: HIGH → der obere Transistor leitet, LOW → der untere. Strom fließt nur, wenn die beiden Eingänge einer Brücke verschieden sind: IN1 = HIGH, IN2 = LOW → Strom durch Spule A in Plus-Richtung, IN1 = LOW, IN2 = HIGH → in Minus-Richtung. Sind beide gleich (LOW/LOW oder HIGH/HIGH), ist die Spule kurzgeschlossen und bekommt keinen Strom. Brücke B mit IN3/IN4 entsprechend für Spule B. Die Transistoren sind vereinfacht als MOSFET gezeichnet (im L298N stecken Bipolartransistoren, das Prinzip ist dasselbe); der Kreis am Gate des unteren Transistors bedeutet „invertierter Eingang“. |
| **Motor** | Vereinfachter Schrittmotor mit zwei Spulen und einem Dauermagneten als Rotor: 4 Vollschritte je Umdrehung (90° je Schritt). Spule A in Plus-Richtung zieht den Nordpol des Rotors nach oben (0°), Spule B in Plus-Richtung nach rechts (90°), A minus nach unten (180°), B minus nach links (270°). Sind beide Spulen bestromt, stellt sich der Rotor dazwischen (Halbschritt, 45°). |
| **Rotor** | Der Rotor dreht 90° in 10 ms auf dem kürzesten Weg zur neuen Stellung und bleibt dort. Ohne Strom bleibt er stehen. Kommen die Schritte schneller, als der Rotor folgen kann, verliert er Schritte (er pendelt oder bleibt hängen). Steht das Feld genau gegenüber, bewegt er sich nicht. |
| **Hinweis** | Übliche Schrittmotoren haben 200 Schritte je Umdrehung (1,8°); das Prinzip ist dasselbe. |

Tabelle: Vollschritt-Folge (je eine Spule bestromt)

| Schritt | IN1 | IN2 | IN3 | IN4 | Strom | Rotor (Nordpol) |
|---|---|---|---|---|---|---|
| **1** | 1 | 0 | 0 | 0 | A+ | 0° (oben) |
| **2** | 0 | 0 | 1 | 0 | B+ | 90° (rechts) |
| **3** | 0 | 1 | 0 | 0 | A− | 180° (unten) |
| **4** | 0 | 0 | 0 | 1 | B− | 270° (links) |

### Halbschritt

Im Halbschritt werden zwischen zwei Vollschritten beide Spulen gleichzeitig bestromt. Dann steht der Rotor genau dazwischen. So entstehen 8 Stellungen je Umdrehung statt 4, der Motor läuft feiner und ruhiger. Machinula zeigt die Zwischenstellungen genauso an.

Tabelle: Halbschritt-Folge (abwechselnd eine und zwei Spulen bestromt)

| Schritt | IN1 | IN2 | IN3 | IN4 | Strom | Rotor (Nordpol) |
|---|---|---|---|---|---|---|
| **1** | 1 | 0 | 0 | 0 | A+ | 0° |
| **2** | 1 | 0 | 1 | 0 | A+ B+ | 45° |
| **3** | 0 | 0 | 1 | 0 | B+ | 90° |
| **4** | 0 | 1 | 1 | 0 | A− B+ | 135° |
| **5** | 0 | 1 | 0 | 0 | A− | 180° |
| **6** | 0 | 1 | 0 | 1 | A− B− | 225° |
| **7** | 0 | 0 | 0 | 1 | B− | 270° |
| **8** | 1 | 0 | 0 | 1 | A+ B− | 315° |

Tabelle: Vollschritt und Halbschritt im Vergleich

|  | Vollschritt | Halbschritt |
|---|---|---|
| **Zustände je Folge** | 4 | 8 |
| **Schrittwinkel (dieser Motor)** | 90° | 45° |
| **Schrittwinkel (üblicher Motor, 200 Schritte)** | 1,8° | 0,9° |
| **bestromte Spulen** | immer eine | abwechselnd eine und zwei |
| **Lauf** | gröber | feiner und ruhiger |
| **für eine Umdrehung** | 4 Schritte | 8 Schritte |

Halbschritt programmieren: Die 8 Zustände stehen in einer Tabelle, ein Zähler läuft 0 … 7. Rückwärts geht es mit `nummer = (nummer + 7) % 8`.

```cpp
const uint32_t IN1 = D3;    // PB3
const uint32_t IN2 = D5;    // PB4
const uint32_t IN3 = D6;    // PB5
const uint32_t IN4 = D10;   // PB0

// Halbschritt-Folge: je Zeile IN1, IN2, IN3, IN4
const int HALB[8][4] = {
  {1, 0, 0, 0},   // A+       0°
  {1, 0, 1, 0},   // A+ B+   45°
  {0, 0, 1, 0},   // B+      90°
  {0, 1, 1, 0},   // A- B+  135°
  {0, 1, 0, 0},   // A-     180°
  {0, 1, 0, 1},   // A- B-  225°
  {0, 0, 0, 1},   // B-     270°
  {1, 0, 0, 1},   // A+ B-  315°
};
int nummer = 0;

void setup() {
  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT);
  pinMode(IN4, OUTPUT);
}

void loop() {
  digitalWrite(IN1, HALB[nummer][0]);
  digitalWrite(IN2, HALB[nummer][1]);
  digitalWrite(IN3, HALB[nummer][2]);
  digitalWrite(IN4, HALB[nummer][3]);
  nummer = (nummer + 1) % 8;    // vorwärts; rückwärts: (nummer + 7) % 8
  delay(500);
}
```

### So bedienst du die Anlage

- „Nächster Schritt“ lässt die Simulation bis zum nächsten Schritt laufen und hält dann an. So kannst du jeden Schritt in Ruhe ansehen.

### Deine Aufgabe

Der Motor macht 6 Schritte vorwärts und 6 Schritte rückwärts, je Schritt 300 ms. Ein Schrittzähler erscheint auf der Konsole.

**In Stufen:**

1. Nur Spule A: 1 s Strom in Plus-Richtung, 1 s aus, 1 s Minus-Richtung, 1 s aus.
2. Vollschritt-Folge vorwärts, ein Schritt alle 500 ms.
3. 6 Schritte vorwärts, 6 rückwärts, mit Schrittzähler auf der Konsole.
4. ★ Halbschritt: 8 Stellungen je Umdrehung.
5. ★ Schrittzeit 2 ms: Was macht der Rotor? Ab welcher Schrittzeit klappt es wieder?

::: tipp Tipps

- Schreibe eine Funktion `setzeSpulen(a1, a2, b1, b2)`, die alle vier Ausgänge auf einmal setzt.
- Nummeriere die Schritte 0 bis 3. Mit `% 4` (Rest der Division) kommst du nach Schritt 3 wieder zu Schritt 0.

:::

### So sieht es unter Signale aus

![Die vier Steuersignale im Zeitfenster 5 s. Es ist immer nur ein Eingang HIGH.](../bilder/de/4.6-2.webp){w=98}

::: pruefen Fertig? Prüfe dein Programm

- Der Rotor dreht sich in 90°-Schritten in eine Richtung und danach zurück.
- Nach einem ganzen Durchlauf steht der Zähler wieder bei 0.

:::

::: loesung Musterlösung

**So funktioniert die Lösung**

`macheSchritt(n)` übersetzt die Schrittnummer 0 … 3 in das Muster der vier Ausgänge (A+, B+, A−, B−). Vorwärts: `(nummer + 1) % 4`. Rückwärts: `(nummer + 3) % 4` – das entspricht −1, ohne negativ zu werden.

**Typische Fehler und Hinweise**

- `(nummer - 1) % 4` wird in C++ negativ. Dann passt kein `case`.
- Alte Spule nicht abgeschaltet: Der Rotor steht auf 45° (Halbschritt).
- Zu kurze Pause: Der Rotor verliert Schritte (er braucht 10 ms für 90°).

**Themen:** Portpin, switch, FOR-Schleife, Operatoren (%) · **Quelltext:** Anhang D.6

:::

## 4.7 Codeschloss mit Matrixtastatur

::: steckbrief
- **Auswahl in Machinula** GPIOs → Codeschloss mit Matrixtastatur (GPIO)
- **Schwierigkeit** ●●●○○
- **Das lernst du**
  - erklären, wie eine Matrixtastatur funktioniert
  - eine Matrixtastatur mit zwei Schleifen abfragen
  - eine Eingabe Zeichen für Zeichen sammeln und vergleichen (`String`)
- **Das solltest du vorher können** Besucherzähler
:::

### Worum geht es?

Ein Schaltschrank ist mit einem Zahlenschloss gesichert. Nur wer den Code kennt, darf hinein.

### Aufbau

16 Tasten bräuchten eigentlich 16 Pins. Die **Matrix** kommt mit 8 aus: 4 Zeilen und 4 Spalten. Jede Taste verbindet genau eine Zeile mit einer Spalte.

![Aufbau der Lernsituation „Codeschloss mit Matrixtastatur“](../bilder/de/4.7-1.webp){w=98}

::: legende
1. **Die vier Zeilen-Pins** R1 bis R4 (PC7, PA9, PA15, PB5).
2. **Die vier Spalten-Pins** C1 bis C4 (PB4, PB10, PB3, PA10).
3. **Die Tastenmatrix:** An jedem Kreuzungspunkt sitzt ein Taster.
4. **Die Tastatur** an der Tür. Hier klickst du.
5. **Ausgänge:** grüne LED (PB0), rote LED (PA7) und Türöffner (PA6).
6. **Pull-up-Widerstände:** je 10 kΩ von 3,3 V an jede Zeile.
:::

**Warum externe Pull-ups?** Jede Zeile R1–R4 hat einen Widerstand mit 10 kΩ nach 3,3 V. Er hält die Zeile auf 1, solange keine Taste sie mit einer Spalte auf LOW verbindet. Ohne ihn wäre ein Eingang ohne Verbindung offen: Er „schwebt“, fängt Störungen ein und liest zufällig 0 oder 1 – die Abfrage fände Tasten, die niemand drückt.

Der STM32 hat zwar eingebaute Pull-ups (`pinMode(…, INPUT_PULLUP)`), doch die Bibliothek `Keypad.h` schaltet sie mit dem aktuellen STM32-Kern (3.x) nicht ein: Sie ersetzt `pinMode()` durch eine eigene Nachbildung, die bei `INPUT_PULLUP` nur „Eingang“ einstellt. Deshalb braucht der Aufbau eigene Widerstände. 10 kΩ sind ein üblicher Wert: klein genug, dass Störungen die Zeile nicht umkippen, groß genug, dass bei gedrückter Taste nur 0,33 mA fließen.

Dieselbe Nachbildung setzt jeden Ausgang beim `pinMode(…, OUTPUT)` zuerst auf HIGH – schalte Ausgänge danach mit `digitalWrite(…, LOW)` aus. Fragst du die Tastatur selbst ab (wie in der Musterlösung, ohne `Keypad.h`), bekommst du mit `INPUT_PULLUP` den eingebauten Pull-up; die externen Widerstände schaden dann nicht.

### Ein- und Ausgänge

Tabelle: Eingänge (Codeschloss mit Matrixtastatur)

| Pin | Arduino | Eingang | Pegel |
|---|---|---|---|
| **PC7** | D9 | Zeile R1 der Tastatur (Tasten 1 2 3 A) | Eingang mit externem Pull-up (10 kΩ nach 3,3 V): 1 = keine Verbindung, 0 = Verbindung zu einer Spalte auf LOW |
| **PA9** | D8 | Zeile R2 der Tastatur (Tasten 4 5 6 B) | Eingang mit externem Pull-up (10 kΩ nach 3,3 V): 1 = keine Verbindung, 0 = Verbindung zu einer Spalte auf LOW |
| **PA15** | D7 | Zeile R3 der Tastatur (Tasten 7 8 9 C) | Eingang mit externem Pull-up (10 kΩ nach 3,3 V): 1 = keine Verbindung, 0 = Verbindung zu einer Spalte auf LOW |
| **PB5** | D6 | Zeile R4 der Tastatur (Tasten \* 0 # D) | Eingang mit externem Pull-up (10 kΩ nach 3,3 V): 1 = keine Verbindung, 0 = Verbindung zu einer Spalte auf LOW |

Tabelle: Ausgänge (Codeschloss mit Matrixtastatur)

| Pin | Arduino | Ausgang | Pegel |
|---|---|---|---|
| **PB4** | D5 | Spalte C1 der Tastatur (Tasten 1 4 7 \*) | zum Abfragen kurz Ausgang LOW, sonst Eingang |
| **PB10** | D4 | Spalte C2 der Tastatur (Tasten 2 5 8 0) | zum Abfragen kurz Ausgang LOW, sonst Eingang |
| **PB3** | D3 | Spalte C3 der Tastatur (Tasten 3 6 9 #) | zum Abfragen kurz Ausgang LOW, sonst Eingang |
| **PA10** | D2 | Spalte C4 der Tastatur (Tasten A B C D) | zum Abfragen kurz Ausgang LOW, sonst Eingang |
| **PB0** | D10 | LED grün an der Tür | HIGH = leuchtet |
| **PA7** | D11 | LED rot an der Tür | HIGH = leuchtet |
| **PA6** | D12 | Türöffner (Magnet im Schloss) | HIGH = Tür entriegelt |

### So funktioniert es

- Das Programm legt **eine** Spalte auf LOW und liest die vier Zeilen. Durch den Pull-up sind sie normalerweise HIGH.
- Ist in dieser Spalte eine Taste gedrückt, liest ihre Zeile LOW. Spalte und Zeile zusammen verraten die Taste.
- Danach kommt die nächste Spalte an die Reihe. Das geht so schnell, dass man es nicht merkt.
- Solange PA6 HIGH ist, ist die Tür entriegelt.

Tabelle: Das Verhalten im Detail (Codeschloss mit Matrixtastatur)

| Bauteil | Genaues Verhalten |
|---|---|
| **Tastatur** | Folientastatur mit 16 Tasten (Parallax 4x4 Matrix Membrane Keypad #27899). Die Tasten sind in 4 Zeilen und 4 Spalten verdrahtet: Jede Taste verbindet beim Drücken genau eine Zeilenleitung mit einer Spaltenleitung. So reichen 8 Leitungen für 16 Tasten. Dioden gibt es keine. |
| **Abfragen** | Der Controller legt nacheinander je eine Spalte auf LOW (die anderen Spalten sind Eingänge) und liest die 4 Zeilen. Die Zeilen haben einen Pull-up und lesen deshalb 1. Ist in der Spalte mit LOW eine Taste gedrückt, zieht sie ihre Zeile auf 0. Aus Spalte und Zeile ergibt sich die Taste. Die Bibliothek `Keypad.h` macht das genauso. |
| **Tür** | Solange der Türöffner angesteuert wird, ist die Tür entriegelt und steht einen Spalt offen. Die grüne und die rote LED sitzen über der Tastatur. |
| **Datenblatt** | Parallax: „4x4 Matrix Membrane Keypad (#27899)“, Seite 2 „How it Works“ (Prinzip und Belegung des Steckers). Download auf der Produktseite parallax.com/product/27899. |

Tabelle: Tastenfeld (Zeile × Spalte)

|  | C1 D5 | C2 D4 | C3 D3 | C4 D2 |
|---|---|---|---|---|
| **R1 D9** | 1 | 2 | 3 | A |
| **R2 D8** | 4 | 5 | 6 | B |
| **R3 D7** | 7 | 8 | 9 | C |
| **R4 D6** | \* | 0 | # | D |

::: achtung Beachte

Werden drei Tasten in einem Rechteck gedrückt (z. B. 1, 2 und 4), erkennt die Abfrage auch die vierte Ecke (5) – eine „Geistertaste“, weil die Folie keine Dioden hat.

:::

### So bedienst du die Anlage

- Tasten mit der Maus anklicken.
- Mit „Tasten prellen“ prellen die Kontakte 5 ms lang wie bei einer echten Tastatur.

### Deine Aufgabe

Der Code lautet **1234**. Er wird mit **#** bestätigt, \* löscht die Eingabe. Richtig: grüne LED und Türöffner für 3 s. Falsch: rote LED für 1 s.

**In Stufen:**

1. Nur Taste „1“: Lege Spalte C1 auf LOW und lies Zeile R1. Gedrückt → grüne LED an.
2. Lies alle Tasten mit zwei Schleifen (Spalten, Zeilen) und gib sie auf der Konsole aus.
3. Programmiere das Codeschloss.
4. ★ Wie Stufe 2, aber mit der fertigen Bibliothek `Keypad.h`. Vergleiche den Aufwand.

::: tipp Tipps

- Äußere Schleife: eine Spalte auf `OUTPUT` und LOW. Innere Schleife: alle vier Zeilen lesen. Danach die Spalte wieder auf `INPUT`.
- Die Taste in Zeile z und Spalte s steht im Feld an der Stelle `z * 4 + s`.
- Merke dir die letzte Taste. Reagiere nur, wenn sich etwas **geändert** hat – sonst zählt ein Druck mehrfach.
- Sammle die Zeichen in einem `String` mit `concat()` und vergleiche mit `equals("1234")`.
- Für die ★-Stufe ist die Bibliothek in der Arbeitsvorlage schon eingetragen (`lib_deps` in der `platformio.ini`).

:::

::: pruefen Fertig? Prüfe dein Programm

- 1 2 3 4 # öffnet die Tür für 3 s.
- Ein falscher Code lässt die rote LED leuchten.
- Nach \* beginnt die Eingabe von vorn.
- Auch zehn Ziffern hintereinander bringen das Programm nicht durcheinander.

:::

::: loesung Musterlösung

**So funktioniert die Lösung**

`leseTaste()` legt die Spalten nacheinander auf LOW und liest die vier Zeilen. Liest eine Zeile LOW, steht die Taste im Feld an der Stelle `z * 4 + s`. `letzteTaste` sorgt dafür, dass ein Druck nur einmal zählt. Die Abtastzeit von 20 ms entprellt zugleich. Ziffern werden mit `concat()` an `eingabe` gehängt (höchstens 6). Bei # vergleicht `equals("1234")`. Die Lösung kommt ohne die Bibliothek `Keypad.h` aus.

**Typische Fehler und Hinweise**

- Spalte nach dem Lesen nicht wieder auf `INPUT`: Dann sind mehrere Spalten gleichzeitig LOW, die Taste ist nicht mehr eindeutig.
- Änderung nicht geprüft: Ein langer Druck liefert 1111…
- `eingabe` nach der Prüfung nicht geleert.
- Während `delay(3000)` werden keine Tasten gelesen. Das ist hier gewollt.
- Geistertasten: 1, 2 und 4 gleichzeitig melden auch 5.

**Themen:** Portpin, FOR-Schleife, String-Klasse (concat, equals) · **Quelltext:** Anhang D.7

:::

## 4.8 Bahnübergang mit Zug

::: steckbrief
- **Auswahl in Machinula** Timer → Bahnübergang mit Zug (Timer + GPIO)
- **Schwierigkeit** ●●●○○
- **Das lernst du**
  - einen Hardware-Timer einrichten
  - Vorteiler und Überlauf berechnen
  - Flanken erkennen
  - mehrere Vorgänge gleichzeitig ablaufen lassen
- **Das solltest du vorher können** Ampel mit Kontaktschleife, Besucherzähler (Interrupt)
:::

### Worum geht es?

Ein Zug fährt in regelmäßigen Abständen über eine Straße. Dein Programm muss rechtzeitig warnen und die Schranke schließen. Der Zug wartet nicht auf dich!

### Aufbau

Drei Ausgänge (zwei Lampen, Schrankenantrieb) und vier Eingänge (zwei Gleiskontakte, zwei Endlagen).

Alle Eingänge werden von der Anlage aktiv auf HIGH oder LOW gelegt. Du brauchst keine Pull-up-Widerstände und kein Entprellen.

![Aufbau der Lernsituation „Bahnübergang mit Zug“](../bilder/de/4.8-1.webp){w=98}

::: legende
1. **Einschaltkontakt E** (PA7) am Gleis vor dem Übergang.
2. **Ausschaltkontakt A** (PA0) hinter dem Übergang.
3. **Andreaskreuz** mit zwei roten Lampen (PA1 links, PA6 rechts).
4. **Die Schranke.**
5. **Endlagen-Meldungen:** Schranke unten (PA4) und oben (PB1).
6. **Schrankenantrieb** PA11: HIGH = senken, LOW = heben.
7. **Der Zug.** Er fährt immer von links nach rechts.
:::

### Ein- und Ausgänge

Tabelle: Eingänge (Bahnübergang mit Zug)

| Pin | Arduino | Eingang | Pegel |
|---|---|---|---|
| **PA7** | D11 | Einschaltkontakt E (vor dem Übergang) | HIGH, solange der Zug über dem Kontakt ist |
| **PA0** | A0 | Ausschaltkontakt A (hinter dem Übergang) | HIGH, solange der Zug über dem Kontakt ist |
| **PA4** | A2 | Endlage „Schranke unten“ | HIGH = ganz geschlossen |
| **PB1** | A3 | Endlage „Schranke oben“ | HIGH = ganz offen |

Tabelle: Ausgänge (Bahnübergang mit Zug)

| Pin | Arduino | Ausgang | Pegel |
|---|---|---|---|
| **PA1** | A1 | rote Lampe links am Andreaskreuz | HIGH = an |
| **PA6** | D12 | rote Lampe rechts am Andreaskreuz | HIGH = an |
| **PA11** | A4 | Schrankenantrieb | HIGH = senken, LOW = heben |

### So funktioniert es

- Der Zug schließt nacheinander Kontakt E und Kontakt A. Ein Kontakt ist HIGH, **solange** der Zug darüber ist.
- Die Schranke braucht **4 s** von ganz oben nach ganz unten.
- Die Autos halten, sobald eine Lampe leuchtet oder die Schranke nicht ganz oben ist.
- **Achtung Falle:** Kontakt A wird schon HIGH, wenn der Zug noch auf dem Übergang ist. Erst wenn A wieder LOW wird, ist der Zug vorbei.

Tabelle: Das Verhalten im Detail (Bahnübergang mit Zug)

| Bauteil | Genaues Verhalten |
|---|---|
| **Eingänge** | Die Anlage treibt alle vier Eingänge ab dem Reset aktiv HIGH oder LOW. Pull-up oder Pull-down sind nicht nötig, `pinMode(x, INPUT)` genügt. Die Kontakte prellen nicht. Nach dem Reset ist die Schranke oben (PB1 = HIGH, PA4 = LOW), PA7 und PA0 sind LOW. |
| **Zug** | fährt immer von links nach rechts, gleichmäßig mit 20 m/s (72 km/h). Länge 60 m (Lok und zwei Wagen). Er wartet nie auf die Schranke und hält nie an. Die Zeiten in der Tabelle gelten ab dem Erscheinen der Zugspitze am linken Bildrand. |
| **Zugfolge** | Der erste Zug erscheint 5,0 s nach Reset bzw. Start, danach alle 35 s (Start zu Start, einstellbar 30 / 35 / 45 / 60 s). „Nächster Zug jetzt“ geht nur, wenn kein Zug im Bild ist; der nächste automatische Zug kommt dann einen vollen Abstand später. |
| **Gleiskontakte** | PA7 ist HIGH von 4,0 bis 7,0 s, PA0 von 17,5 bis 20,5 s nach dem Erscheinen des Zuges, sonst LOW. |
| **Schranke** | folgt PA11: HIGH bewegt sie nach unten, LOW nach oben, gleichmäßig 90° in 4,0 s. Ein Richtungswechsel wirkt sofort, auch auf halbem Weg. PA4 ist genau dann HIGH, wenn sie ganz unten ist (90°), PB1 genau dann, wenn sie ganz oben ist (0°). Beide Schrankenbäume bewegen sich gemeinsam. |
| **Lampen** | zeigen PA1 (links) und PA6 (rechts) ohne Verzögerung an. Beide Andreaskreuze zeigen dieselben zwei Lampen. |
| **Autos** | Alle 6 s kommt abwechselnd von oben und von unten ein Auto; das Überqueren dauert 2,0 s. Ein Auto hält vor dem Übergang, solange eine Lampe leuchtet (oder vor weniger als 0,75 s geleuchtet hat) oder die Schranke nicht ganz oben ist (mehr als 2°). Ein Auto auf dem Übergang fährt immer zu Ende. Je Richtung warten höchstens 4 Autos. Die Wartezeit wird zusammengezählt. |

Tabelle: Zeitpunkte des Zuges (ab Erscheinen am linken Bildrand)

| Ort | Lage | Zugspitze erreicht ihn | Zugende verlässt ihn |
|---|---|---|---|
| **Einschaltkontakt E (PA7)** | 80 m | 4,0 s | 7,0 s |
| **Übergang (Straße 10 m breit)** | 320 … 330 m | 16,0 s | 19,5 s |
| **Ausschaltkontakt A (PA0)** | 350 m | 17,5 s | 20,5 s |
| **rechter Bildrand** | 470 m | 23,5 s | 26,5 s (Zug ganz weg) |

### So bedienst du die Anlage

- „Nächster Zug jetzt“ lässt sofort einen Zug kommen.
- Der Zugabstand ist einstellbar (30 bis 60 s).

### Deine Aufgabe

Fährt der Zug über E, blinken die Lampen abwechselnd im Takt von 0,5 s. Nach 3 s Vorwarnzeit senkt sich die Schranke. Ist der Zug vorbei, hebt sie sich. Die Lampen gehen erst aus, wenn die Schranke ganz oben ist.

**In Stufen:**

1. Eine Lampe (PA1) blinkt dauernd mit 1 Hz, gesteuert von Timer TIM3.
2. Beide Lampen blinken abwechselnd.
3. Blinken beginnt mit der steigenden Flanke an PA7 und endet mit der fallenden Flanke an PA0.
4. Nur Schranke: senken bei PA7, heben bei fallender Flanke an PA0.
5. Blinken, Vorwarnzeit 3 s und Schranke zusammen.
6. Lampen erst aus, wenn die Schranke ganz oben ist (PB1 = HIGH).

::: tipp Tipps

- Rechne zuerst: Der Takt beträgt 48 MHz. Welcher Vorteiler ergibt 1000 Schritte je Sekunde? Wie viele Schritte sind dann 0,5 s?
- Die Interrupt-Funktion setzt nur ein Merkzeichen (`volatile bool`). Die Arbeit macht `loop()`.
- Eine Flanke erkennst du, indem du den alten mit dem neuen Pegel vergleichst.
- Die Vorwarnzeit kannst du durch Zählen der Timer-Überläufe messen.
- Sieh dir den Timer im Bereich Timer an.

:::

### So sieht es unter Signale aus

![Ein Zug im Zeitfenster 60 s: Die Lampen blinken abwechselnd, 3 s später senkt PA11 die Schranke.](../bilder/de/4.8-2.webp){w=88}

::: pruefen Fertig? Prüfe dein Programm

- Die Lampen leuchten nie gleichzeitig.
- Die Schranke ist ganz unten, bevor der Zug den Übergang erreicht.
- Sie hebt sich erst, wenn der Zug ganz vorbei ist.
- Am Ende sind beide Lampen aus.

:::

::: loesung Musterlösung

**So funktioniert die Lösung**

Timer: 48 MHz / 48 000 = 1 kHz, 500 Schritte = 0,5 s. `setPrescaleFactor` und `setOverflow` ziehen die 1 selbst ab (PSC = 47 999, ARR = 499). Die ISR setzt nur `halbeSekunde`. `loop()` schaltet die Lampen um und zählt die Überläufe: 6 × 0,5 s = 3 s Vorwarnzeit. Beim Start wird der Zähler mit `setCount(0)` auf 0 gesetzt, damit die erste Hellphase volle 0,5 s dauert. Gehoben wird bei der **fallenden** Flanke an PA0. Die Lampen enden erst mit PB1 = HIGH (`warteAufOben`).

**Typische Fehler und Hinweise**

- Steigende statt fallende Flanke an PA0: Die Schranke hebt sich 2 s zu früh, der Zug ist noch auf dem Übergang.
- `delay(3000)` für die Vorwarnzeit: Die Lampen hören auf zu blinken.
- Vorteiler 47 999 statt 48 000 übergeben (doppelt −1).

**Themen:** Timer (Überlauf-Interrupt, setCount), Portpin · **Quelltext:** Anhang D.8

:::

## 4.9 Drehzahlmessung mit Capture-Compare

::: steckbrief
- **Auswahl in Machinula** Timer → Drehzahlmessung mit Capture-Compare (Timer)
- **Schwierigkeit** ●●●○○
- **Das lernst du**
  - Input Capture erklären und einrichten
  - aus zwei Zeitstempeln eine Periodendauer berechnen
  - daraus die Drehzahl bestimmen
- **Das solltest du vorher können** Bahnübergang (Timer)
:::

### Worum geht es?

Wie schnell dreht sich ein Motor? Eine Lichtschranke sieht bei jeder Umdrehung einmal das Loch in einer Scheibe. Dein Programm misst die Zeit dazwischen.

### Aufbau

Es gibt nur **einen Eingang**. Die Lichtschranke hat einen offenen Kollektor mit Pull-up.

PB4 ist ein besonderer Pin: Er kann direkt mit dem Timer TIM3 verbunden werden.

![Aufbau der Lernsituation „Drehzahlmessung mit Capture-Compare“](../bilder/de/4.9-1.webp){w=98}

::: legende
1. **Die Lochscheibe** auf der Motorwelle. Sie hat genau ein Loch.
2. **Die Gabellichtschranke.**
3. **Pin PB4**, der Eingang für das Signal (TIM3, Kanal 1).
4. **Das Signal:** ein kurzer Puls je Umdrehung.
5. **Der Zähler CNT** des Timers.
6. **Die Rechnung** des Simulators zum Vergleichen.
:::

### Ein- und Ausgänge

Tabelle: Eingänge (Drehzahlmessung mit Capture-Compare)

| Pin | Arduino | Eingang | Pegel |
|---|---|---|---|
| **PB4** | D5 | Gabellichtschranke an der Lochscheibe (der Pin kann TIM3_CH1 als Eingang nutzen) | HIGH, solange das Loch im Lichtstrahl ist, sonst LOW |

Diese Lernsituation hat **keine Ausgänge** – die Ergebnisse erscheinen auf der Konsole.

### So funktioniert es

- Der Timer zählt ständig hoch wie eine Stoppuhr. Bei jeder steigenden Flanke hält die Hardware den Zählerstand im Register **CCR1** fest. Das heißt **Input Capture**.
- Die Differenz zweier Werte ist die Zeit für eine Umdrehung.
- Vorteil: Die Hardware misst auf den Takt genau, egal was das Programm gerade macht.

Tabelle: Das Verhalten im Detail (Drehzahlmessung mit Capture-Compare)

| Bauteil | Genaues Verhalten |
|---|---|
| **Motor** | Ein Motor dreht eine Scheibe mit genau einem Loch (20° breit). Die Drehzahl stellt der Schieber ein (0 … 3000 1/min). Pro Umdrehung kommt das Loch einmal durch die Lichtschranke. |
| **Lichtschranke** | Gabellichtschranke Omron EE-SX672: Sender und Empfänger stehen sich in einer Gabel gegenüber, die Scheibe läuft dazwischen. Der Ausgang ist ein NPN-Transistor mit offenem Kollektor; ein Pull-up-Widerstand auf 3,3 V macht daraus ein Logiksignal. Betriebsart „Dunkel-EIN“: Ist der Strahl unterbrochen, schaltet der Transistor durch → LOW. Steht das Loch im Strahl, sperrt er → HIGH. Also ein kurzer HIGH-Puls je Umdrehung; die steigende Flanke kommt, wenn das Loch in den Strahl läuft. |
| **Capture-Compare** | Der Timer TIM3 zählt mit seinem Takt hoch. Bei jeder steigenden Flanke an Kanal 1 hält er den aktuellen Zählerstand im Register CCR1 fest und löst einen Interrupt aus. Die Differenz Δ zweier aufeinanderfolgender CCR1-Werte ist die Zeit für eine Umdrehung in Zählschritten. Mit Vorteiler 4800 zählt TIM3 mit 48 MHz / 4800 = 10 kHz, also 0,1 ms je Schritt: T = Δ · 0,1 ms, n = 60 s / T. |
| **Datenblatt** | Omron „EE-SX47/67 Slot-type Photomicrosensor“: Abschnitte „Output circuit“ (Ausgangsschaltung) und „Timing chart“ (Hell-/Dunkel-EIN). Download auf omron.com (Suche „EE-SX672“). |

Tabelle: Beispiele (1 Zählschritt = 0,1 ms)

| Drehzahl | Zeit je Umdrehung T | Δ (Zählschritte) |
|---|---|---|
| **300 1/min** | 200 ms | 2000 |
| **600 1/min** | 100 ms | 1000 |
| **1500 1/min** | 40 ms | 400 |
| **3000 1/min** | 20 ms | 200 |

::: achtung Beachte

Bei sehr langsamer Drehung kann der 16-Bit-Zähler zwischen zwei Flanken überlaufen (nach 65536 Schritten = 6,55 s). Dann ist CCR1 neu kleiner als CCR1 alt.

:::

### So bedienst du die Anlage

- Mit dem Schieber unter der Zeichnung stellst du die Drehzahl ein (0 bis 3000 1/min).

### Deine Aufgabe

Das Programm gibt alle 500 ms die Drehzahl in 1/min auf der Konsole aus.

**In Stufen:**

1. Gib den letzten Capture-Wert (CCR1) aus.
2. Berechne die Differenz Δ und die Zeit T für eine Umdrehung in ms.
3. Gib die Drehzahl n in 1/min aus.
4. ★ Was passiert bei sehr langsamer Drehung? Behandle den Überlauf des 16-Bit-Zählers.

::: tipp Tipps

- Der Timer läuft mit 10 kHz (Vorteiler 4800): 1 Zählschritt = 0,1 ms.
- Eine Minute hat 60 s. Wie oft passt T hinein?
- Durch null darfst du nicht teilen: Fange den Fall „noch keine Messung“ ab.
- Für die ★-Stufe: Wie groß ist der größte Wert, der in ein `uint16_t` passt?

:::

### So sieht es unter Signale aus

![Das Signal an PB4 bei 1500 1/min im Zeitfenster 100 ms: Alle 40 ms kommt ein Puls.](../bilder/de/4.9-2.webp){w=88}

::: pruefen Fertig? Prüfe dein Programm

- Bei 1500 1/min ist Δ = 400, bei 3000 1/min ist Δ = 200.
- Die Konsole zeigt dieselbe Drehzahl wie der Schieber.

:::

::: loesung Musterlösung

**So funktioniert die Lösung**

Δ = CCR1 neu − CCR1 alt; n = 60 s / (Δ · 0,1 ms) = 600 000 / Δ. Die Differenz bildet schon die ISR. `loop()` liest dann nur **einen** Wert und kann nicht zwischen zwei Lesezugriffen unterbrochen werden.

Die ★-Stufe ist gleich mit gelöst: Im Datentyp `uint16_t` stimmt die Differenz auch, wenn der Zähler dazwischen einmal überläuft. Unter 9,2 1/min dauert eine Umdrehung länger als 6,55 s – dann ist die Messung grundsätzlich mehrdeutig.

**Typische Fehler und Hinweise**

- Division durch 0 vor der ersten Messung.
- ms und 0,1 ms verwechselt (Faktor 10).
- Werte ohne `volatile`.

**Themen:** Timer CaptureCompare, Datentypen (uint16_t) · **Quelltext:** Anhang D.9

:::

## 4.10 Flaschen-Förderband mit Zähler

::: steckbrief
- **Auswahl in Machinula** Timer → Flaschen-Förderband mit Zähler (Interrupt + Timer)
- **Schwierigkeit** ●●●●○
- **Das lernst du**
  - externe Interrupts, Timer und Capture in einem Programm verbinden
  - einen DIP-Schalter als Dualzahl einlesen
  - Aufgaben auf ISR und Hauptprogramm verteilen
- **Das solltest du vorher können** Besucherzähler, Bahnübergang, Drehzahlmessung
:::

### Worum geht es?

In einer Getränkeabfüllung bringt ein Förderband Flaschen zu einer Kiste. Ist die eingestellte Menge erreicht, hält das Band an und eine Warnleuchte blinkt.

### Aufbau

Der Taster und die Lichtschranke schalten gegen **GND** (LOW = aktiv) und brauchen einen **Pull-up**.

Die DIP-Schalter schalten gegen **3,3 V** (HIGH = ein) und brauchen einen **Pull-down**.

Der Drehgeber liefert 20 Impulse je Umdrehung der Walze.

![Aufbau der Lernsituation „Flaschen-Förderband mit Zähler“](../bilder/de/4.10-1.webp){w=98}

::: legende
1. **Taster START** (PA10).
2. **DIP-Schalter SOLLMENGE** (PD0 bis PD3).
3. **Warnleuchte** (PA15).
4. **7-Segment-Anzeige** für die Anzahl (PB0 bis PB6).
5. **Lichtschranke** (PA4) kurz vor dem Bandende.
6. **Antriebswalze** mit Motor (PA9) und Drehgeber (PA6).
7. **Die Kiste.** Der Simulator zählt, wie viele Flaschen wirklich darin liegen.
:::

### Ein- und Ausgänge

Tabelle: Eingänge (Flaschen-Förderband mit Zähler)

| Pin | Arduino | Eingang | Pegel |
|---|---|---|---|
| **PA10** | D2 | Taster START gegen GND (prellt, abschaltbar) | gedrückt = LOW; losgelassen offen – braucht einen Pull-up |
| **PA4** | A2 | LICHTSCHRANKE vor dem Bandende (offener Kollektor, prellfrei) | Flasche im Strahl = LOW; sonst offen – braucht einen Pull-up |
| **PA6** | D12 | DREHGEBER an der Antriebswalze, 20 Impulse je Umdrehung (der Pin kann TIM3_CH1 als Eingang nutzen) | Rechteck: ein Drittel jeder Teilung HIGH |
| **PD0** | CN7 (morpho) | DIP-Schalter SOLLMENGE, Wertigkeit 1 | ein = HIGH (gegen 3,3 V); aus offen – braucht einen Pull-down |
| **PD1** | CN7 (morpho) | DIP-Schalter SOLLMENGE, Wertigkeit 2 | ein = HIGH (gegen 3,3 V); aus offen – braucht einen Pull-down |
| **PD2** | CN7 (morpho) | DIP-Schalter SOLLMENGE, Wertigkeit 4 | ein = HIGH (gegen 3,3 V); aus offen – braucht einen Pull-down |
| **PD3** | CN7 (morpho) | DIP-Schalter SOLLMENGE, Wertigkeit 8 | ein = HIGH (gegen 3,3 V); aus offen – braucht einen Pull-down |

Tabelle: Ausgänge (Flaschen-Förderband mit Zähler)

| Pin | Arduino | Ausgang | Pegel |
|---|---|---|---|
| **PA9** | D8 | MOTOR des Förderbands | HIGH = Band läuft |
| **PA15** | D7 | WARNLEUCHTE | HIGH = an |
| **PB0 … PB6** | D10, A3, –, D3, D5, D6, D1 | 7-Segment-ANZEIGE, Segmente a … g (gemeinsame Kathode) | HIGH = Segment leuchtet |

### So funktioniert es

- Solange PA9 HIGH ist, läuft das Band. Nach dem Ausschalten rollt es noch etwa 9 cm aus.
- Jede Flasche unterbricht den Lichtstrahl: Die **fallende Flanke** an PA4 bedeutet „eine Flasche mehr“.
- Stoppst du das Band genau bei der letzten Flasche, fällt diese im Auslauf noch in die Kiste und die nächste bleibt davor stehen.

Tabelle: Das Verhalten im Detail (Flaschen-Förderband mit Zähler)

| Bauteil | Genaues Verhalten |
|---|---|
| **Band** | Die Antriebswalze (Ø 50 mm) dreht, solange PA9 HIGH ist, mit der eingestellten Drehzahl (120 / 240 / 360 1/min, voreingestellt 240 1/min). Das Band läuft dann mit 0,63 m/s (bei 240 1/min). Nach dem Einschalten braucht es 0,3 s, bis es die volle Geschwindigkeit hat. Wird PA9 LOW, läuft es aus und steht nach 9 cm Bandweg. |
| **Flaschen** | Die Zuführung stellt alle 0,2 m Bandweg eine Flasche (Ø 60 mm) auf das Band. Am Bandende (1,5 m, Mitte der Antriebswalze) fällt sie in die Kiste. Mit „Kiste wechseln“ wird eine leere Kiste hingestellt. |
| **Lichtschranke** | Sie sitzt kurz vor dem Bandende, 1,45 m hinter dem Bandanfang. Solange eine Flasche im Strahl steht (bei 240 1/min etwa 95 ms), schaltet der Ausgangstransistor nach GND → LOW. Sonst ist der Ausgang offen. Hält das Band an, sobald eine Flasche den Strahl erreicht, fällt diese im Auslauf noch in die Kiste; die nächste erreicht die Lichtschranke nicht. |
| **Drehgeber** | Eine Schlitzscheibe auf der Walze mit 20 Teilungen: 20 Impulse je Umdrehung. Bei 240 1/min sind das 80 Hz, die Periodendauer ist 12,5 ms. Im Hochlauf und im Auslauf sind die Impulse langsamer. |
| **Taster START** | Ein Kontakt gegen GND. Ist „START prellt“ eingeschaltet, öffnet und schließt er beim Drücken und beim Loslassen einige Male innerhalb von 5 ms. Ein Druck dauert mindestens 100 ms. |
| **DIP-Schalter** | Vier Schalter gegen 3,3 V, als Dualzahl gelesen (PD0 = 1, PD1 = 2, PD2 = 4, PD3 = 8). Klick auf einen Schalter schaltet ihn um. Port D hat beim STM32C031C6 im LQFP48 nur diese vier Pins. |

Tabelle: Drehzahl, Bandtempo und Drehgeber

| Walze | Band | Impulse | Periodendauer T |
|---|---|---|---|
| **120 1/min** | 0,31 m/s | 40 Hz | 25,00 ms |
| **240 1/min** | 0,63 m/s | 80 Hz | 12,50 ms |
| **360 1/min** | 0,94 m/s | 120 Hz | 8,33 ms |

::: achtung Beachte

Offene Eingänge ohne Pull-Widerstand liest der Simulator als 0; auf echter Hardware ist der Pegel dann unbestimmt.

:::

### So bedienst du die Anlage

- START mit der Maus drücken. „START prellt“ ist abschaltbar.
- DIP-Schalter anklicken. Eingestellt ist zu Beginn 0101₂ = 5.
- Walzendrehzahl wählen (120 / 240 / 360 1/min).
- „Kiste wechseln“ stellt eine leere Kiste hin.

### Deine Aufgabe

START setzt den Zähler auf 0, liest die Sollmenge und schaltet das Band ein. Jede Flasche wird gezählt und angezeigt. Ist die Sollmenge erreicht, stoppt das Band und die Warnleuchte blinkt mit 2 Hz bis zum nächsten START. Zusätzlich misst TIM3 die Periodendauer des Drehgebers.

**In Stufen:**

1. Pins einrichten: Band mit START einschalten.
2. Ziffer anzeigen und DIP-Schalter über Port D einlesen.
3. Externe Interrupts für START und Lichtschranke; Flaschen zählen und bei der Sollmenge anhalten.
4. START entprellen.
5. Warnleuchte mit Timer TIM14 blinken lassen (2 Hz).
6. Drehgeber mit TIM3 messen und die Drehzahl berechnen.

::: tipp Tipps

- Interrupt-Funktionen merken sich nur etwas (z. B. `startAnforderung = true`). Den Rest macht `loop()`.
- Das Anhalten muss sofort passieren. Das darf ausnahmsweise die ISR erledigen.
- 2 Hz Blinken heißt: zwei Mal an **und** zwei Mal aus je Sekunde. Wie oft muss umgeschaltet werden?
- Port D hat nur PD0 bis PD3. Das Register `GPIOD->IDR` liefert direkt die eingestellte Zahl.
- Zum Entprellen brauchst du wieder eine Stoppuhr wie beim Besucherzähler. Nimm dafür TIM16.

:::

### So sieht es unter Signale aus

![Ein Durchgang mit Sollmenge 5: PA9 (Motor) geht aus, PA15 (Warnleuchte) beginnt zu blinken.](../bilder/de/4.10-2.webp){w=98}

::: pruefen Fertig? Prüfe dein Programm

- In der Kiste liegen genau so viele Flaschen wie eingestellt.
- Die Warnleuchte blinkt und geht beim nächsten START aus.
- Bei 240 1/min beträgt die Periodendauer 12,5 ms.
- Auch mit Sollmenge 1 und 9 klappt es.

:::

::: loesung Musterlösung

**So funktioniert die Lösung**

Die ISR der Lichtschranke zählt und stoppt den Motor sofort. START setzt nur `startAnforderung`, `loop()` erledigt Rücksetzen, Einlesen und Einschalten.

Blinken mit 2 Hz bedeutet alle 250 ms umschalten: Vorteiler 48 000 (1 ms), Überlauf 250. Capture: Vorteiler 48 → 1 µs je Schritt. Bei 240 1/min ergibt sich `periodeUs` = 12 500 und n = 60 s / (20 · T).

START wird wie beim Besucherzähler mit einem Timer als Stoppuhr entprellt (TIM16, `CHANGE`, 30 ms Ruhe). Auch langes Drücken startet das Band nur einmal.

**Typische Fehler und Hinweise**

- Nur fallende Flanken mit Sperrzeit: Das Prellen beim Loslassen löst einen neuen Start aus, es liegen zu viele Flaschen in der Kiste.
- Pull-up und Pull-down verwechselt (Taster gegen GND, DIP gegen 3,3 V).
- Sollmenge über 9 lässt sich nicht anzeigen. Die Anzeige bleibt dann bei 9 stehen.

**Themen:** Externer Interrupt, Timer (Überlauf, Capture, getCount/setCount), Portein- und -ausgabe · **Quelltext:** Anhang D.10

:::

## 4.11 Markise mit Windwächter

::: steckbrief
- **Auswahl in Machinula** Timer → Markise mit Windwächter (Interrupt + Capture)
- **Schwierigkeit** ●●●●○
- **Das lernst du**
  - einen Ablauf mit Zuständen programmieren
  - eine Windgeschwindigkeit mit Capture messen
  - Sicherheitsfunktionen mit Vorrang einbauen
- **Das solltest du vorher können** Besucherzähler, Bahnübergang, Drehzahlmessung
:::

### Worum geht es?

Ein Café fährt die Markise seiner Terrasse elektrisch aus und ein. Wird der Wind zu stark, muss sie von selbst einfahren, sonst geht sie kaputt.

### Aufbau

Der TASTER schaltet gegen GND und braucht einen **Pull-up**. Er prellt.

Die DIP-Schalter schalten ebenfalls gegen **GND**: Schalter auf ON liefert **0**. Das ist anders als beim Förderband!

Der Motor hat zwei Eingänge: AUSFAHREN (PA9) und EINFAHREN (PA1).

![Aufbau der Lernsituation „Markise mit Windwächter“](../bilder/de/4.11-1.webp){w=98}

::: legende
1. **TASTER** am Bedienpult (PA10).
2. **DIP-Schalter GRENZSTUFE** (PD0 bis PD3).
3. **7-Segment-Anzeige** für die Windstufe (PB0 bis PB6).
4. **Warnleuchte** (PA15).
5. **Kassette** mit Rohrmotor (PA9, PA1) und Endschalter (PA4).
6. **Die Markise.**
7. **Das Anemometer** (Windmesser, PC7).
8. **Das Signal** des Anemometers in der letzten Sekunde.
:::

### Ein- und Ausgänge

Tabelle: Eingänge (Markise mit Windwächter)

| Pin | Arduino | Eingang | Pegel |
|---|---|---|---|
| **PA10** | D2 | TASTER gegen GND (prellt, abschaltbar) | gedrückt = LOW; losgelassen offen – braucht einen Pull-up |
| **PA4** | A2 | ENDSCHALTER an der Kassette (Gegentakt-Ausgang, prellfrei) | Markise ganz eingefahren = HIGH, sonst LOW |
| **PC7** | D9 | ANEMOMETER (Windmesser), 1 Impuls je Umdrehung (der Pin kann TIM3_CH2 als Eingang nutzen) | Rechteck, halbe Umdrehung HIGH |
| **PD0** | CN7 (morpho) | DIP-Schalter GRENZSTUFE, Wertigkeit 1 | ON = LOW (gegen GND); aus offen – braucht einen Pull-up |
| **PD1** | CN7 (morpho) | DIP-Schalter GRENZSTUFE, Wertigkeit 2 | ON = LOW (gegen GND); aus offen – braucht einen Pull-up |
| **PD2** | CN7 (morpho) | DIP-Schalter GRENZSTUFE, Wertigkeit 4 | ON = LOW (gegen GND); aus offen – braucht einen Pull-up |
| **PD3** | CN7 (morpho) | DIP-Schalter GRENZSTUFE, Wertigkeit 8 | ON = LOW (gegen GND); aus offen – braucht einen Pull-up |

Tabelle: Ausgänge (Markise mit Windwächter)

| Pin | Arduino | Ausgang | Pegel |
|---|---|---|---|
| **PA9** | D8 | Rohrmotor AUSFAHREN | HIGH = fährt aus |
| **PA1** | A1 | Rohrmotor EINFAHREN | HIGH = fährt ein |
| **PA15** | D7 | WARNLEUCHTE | HIGH = an |
| **PB0 … PB6** | D10, A3, –, D3, D5, D6, D1 | 7-Segment-ANZEIGE, Segmente a … g (gemeinsame Kathode) | HIGH = Segment leuchtet |

### So funktioniert es

- Die Markise braucht 6 s für den ganzen Weg. Ganz ausgefahren schaltet der Motor selbst ab.
- Beim Einfahren meldet der Endschalter an PA4 **HIGH**, sobald sie ganz drin ist. Dann muss dein Programm den Motor ausschalten.
- **PA9 und PA1 dürfen nie gleichzeitig HIGH sein** – sonst blockiert der Motor.
- Das Anemometer liefert je Umdrehung einen Impuls: 1 Hz entspricht 2,4 km/h. Windstufe = km/h geteilt durch 10, höchstens 9.

Tabelle: Das Verhalten im Detail (Markise mit Windwächter)

| Bauteil | Genaues Verhalten |
|---|---|
| **Markise** | Ein Rohrmotor in der Kassette fährt die Markise in 6 s ganz aus oder ganz ein. Ganz ausgefahren schaltet der Motor selbst ab (eingebauter Endschalter, nicht am Controller). Die Motor-Eingänge AUSFAHREN und EINFAHREN dürfen nie gleichzeitig HIGH sein – dann sind beide Wicklungen bestromt und der Motor blockiert. |
| **Endschalter** | Er sitzt an der Kassette und meldet HIGH, solange die Markise ganz eingefahren ist. Sobald sie ausfährt, wird er LOW. |
| **Anemometer** | Ein Schalenstern dreht im Wind. Je Umdrehung kommt ein Impuls, die Impulsfrequenz ist f = v / 2,4 km/h (1 Hz ≙ 2,4 km/h). Ohne Wind kommen keine Impulse. |
| **Wind** | Von Hand einstellbar (0 … 100 km/h, Start 10 km/h) oder als „Gewitter“: Der Wind steigt in 60 s von 10 km/h auf über 70 km/h und flaut wieder ab; danach beginnt der Ablauf von vorn. |
| **TASTER** | Ein Kontakt gegen GND. Ist „TASTER prellt“ eingeschaltet, öffnet und schließt er beim Drücken und beim Loslassen einige Male innerhalb von 5 ms. Ein Druck dauert mindestens 100 ms. |
| **DIP-Schalter** | Vier Schalter gegen GND: Ein Schalter auf ON verbindet den Pin mit GND und liefert 0. Port D hat beim STM32C031C6 im LQFP48 nur PD0 … PD3. Klick auf einen Schalter schaltet ihn um. |

Tabelle: Wind und Anemometer

| Wind | Impulse | Periodendauer T |
|---|---|---|
| **10 km/h** | 4,2 Hz | 240,0 ms |
| **30 km/h** | 12,5 Hz | 80,0 ms |
| **60 km/h** | 25,0 Hz | 40,0 ms |
| **90 km/h** | 37,5 Hz | 26,7 ms |

::: achtung Beachte

Offene Eingänge ohne Pull-Widerstand liest der Simulator als 0; auf echter Hardware ist der Pegel dann unbestimmt.

:::

### So bedienst du die Anlage

- TASTER mit der Maus drücken. „TASTER prellt“ ist abschaltbar.
- Wind mit dem Schieber einstellen (0 bis 100 km/h) oder „Gewitter“ wählen. Dann steigt der Wind von selbst auf über 70 km/h.
- DIP-Schalter anklicken. Eingestellt ist zu Beginn Grenzstufe 5.

### Deine Aufgabe

Jeder Druck auf den TASTER schaltet weiter: ausfahren → Stopp → einfahren → Stopp. Der Endschalter stoppt den Motor. Die Anzeige zeigt die Windstufe. Erreicht sie die Grenzstufe, fährt die Markise ein, die Warnleuchte blinkt mit 5 Hz, die Anzeige zeigt „E“ und der TASTER ist gesperrt.

**In Stufen:**

1. Pins einrichten; Funktion `fahreMotor()` für STOPP, AUSFAHREN und EINFAHREN.
2. Windstufe anzeigen und Grenzstufe einlesen.
3. Externe Interrupts für TASTER und Endschalter.
4. TASTER entprellen.
5. Warnleuchte mit Timer blinken lassen (5 Hz).
6. Windgeschwindigkeit mit TIM3 messen und die Windstufe berechnen.

::: tipp Tipps

- Schalte in `fahreMotor()` immer zuerst **beide** Ausgänge aus.
- Die DIP-Schalter sind „verkehrt herum“: Wie kommst du von 1010₂ zurück auf 0101₂?
- Überlege dir, welche Zustände es gibt, und zeichne sie mit Pfeilen auf.
- Achte beim Entprellen auch auf das **Loslassen** des Tasters.

:::

### So sieht es unter Signale aus

![Bei 4 s wird der TASTER gedrückt (PA9 fährt aus). Bei 14 s kommt Sturm: PA9 aus, PA1 fährt ein, PA15 blinkt.](../bilder/de/4.11-2.webp){w=98}

::: pruefen Fertig? Prüfe dein Programm

- Taster: ausfahren, anhalten, einfahren, anhalten.
- Ganz eingefahren bleibt der Motor stehen.
- Bei 60 km/h fährt die Markise von selbst ein und die Warnleuchte blinkt.
- Im Sturm bewirkt der Taster nichts. Flaut der Wind ab, lässt sie sich wieder ausfahren.

:::

::: loesung Musterlösung

**So funktioniert die Lösung**

`fahreMotor()` schaltet immer zuerst beide Ausgänge aus, dann höchstens einen ein. Die ISR des Endschalters stoppt den Motor, hält den Blinktimer an und schaltet die Warnleuchte aus. Der TASTER setzt nur `tasterAnforderung`; `loop()` schaltet weiter.

Die DIP-Schalter liegen gegen GND (`INPUT_PULLUP`, ON = 0): Grenzstufe = `(~GPIOD->IDR) & 0x0F`. Die Anzeige bekommt im Sturmbetrieb „E“ (0x79), sonst die Ziffer; nur PB0…PB6 werden geändert.

Blinken mit 5 Hz bedeutet alle 100 ms umschalten: Vorteiler 48 000 (1 ms), Überlauf 100. Capture: Vorteiler 768 → 16 µs je Schritt. v = 2,4 km/h / (ticks · 16 µs) = 150 000 / ticks km/h, Windstufe = 15 000 / ticks (höchstens 9).

Entprellen: Der Interrupt meldet jede Flanke (`CHANGE`), jede Flanke startet die 30 ms neu. Ein Druck zählt nur, wenn der Pin LOW ist und davor 30 ms Ruhe war. So stoppt das Prellen beim Loslassen den Motor nicht wieder.

**Typische Fehler und Hinweise**

Nur fallende Flanken mit Sperrzeit: War der TASTER länger gedrückt, kommt das Prellen beim Loslassen als neuer Druck an – der Motor bleibt sofort wieder stehen.

DIP-Schalter nicht invertiert: Grenzstufe 5 wird als 10 gelesen, der Sturmbetrieb kommt nie.

AUSFAHREN und EINFAHREN gleichzeitig HIGH: Der Motor blockiert.

**Themen:** Externer Interrupt, Timer (Überlauf, Capture), Portein- und -ausgabe · **Quelltext:** Anhang D.11

:::

## 4.12 Servomotor

::: steckbrief
- **Auswahl in Machinula** PWM → Servomotor (PWM)
- **Schwierigkeit** ●●○○○
- **Das lernst du**
  - Pulsweitenmodulation (PWM) erklären
  - Tastgrad und Pulsbreite berechnen
  - einen Servo mit `analogWrite` steuern
- **Das solltest du vorher können** Blinkly; Prozentrechnung
:::

### Worum geht es?

Ein Servo ist ein kleiner Motor, der einen Hebel auf einen genauen Winkel stellt – im Modellbau, in Robotern und in Lüftungsklappen.

### Aufbau

Ein Servo hat drei Leitungen: +5 V (rot), GND (braun) und das Signal (orange). Nur das **Signal** kommt vom Mikrocontroller.

![Aufbau der Lernsituation „Servomotor“](../bilder/de/4.12-1.webp){w=98}

::: legende
1. **Der Servo von außen** mit Hebel und Winkelskala.
2. **Steuersignal an PC7.**
3. **Motor und Getriebe** im Inneren.
4. **Das Potentiometer** misst den wirklichen Winkel (Istwert).
5. **Die Regelelektronik** vergleicht Soll und Ist.
6. **Das Signal** und seine Pulsbreite.
7. **Tabelle:** Pulsbreite, Tastgrad, Winkel und passender `analogWrite`-Wert.
:::

### Ein- und Ausgänge

Diese Lernsituation hat **keine Eingänge**.

Tabelle: Ausgänge (Servomotor)

| Pin | Arduino | Ausgang | Pegel |
|---|---|---|---|
| **PC7** | D9 | Steuersignal des Servomotors (der Pin kann TIM3_CH2 ausgeben) | Pulse, 0,5 ms = 0°, 2,5 ms = 180° |

### So funktioniert es

- Der Servo erwartet alle **20 ms** einen Puls (50 Hz).
- Die **Länge** des Pulses bestimmt den Winkel: 0,5 ms = 0°, 1,5 ms = 90°, 2,5 ms = 180°.
- Im Servo steckt ein **Regelkreis**: Die Elektronik vergleicht Soll- und Istwinkel und dreht, bis beide gleich sind.
- Kommen keine Pulse mehr, bleibt der Hebel stehen.

Tabelle: Das Verhalten im Detail (Servomotor)

| Bauteil | Genaues Verhalten |
|---|---|
| **Steuersignal** | Ein üblicher Modellbau-Servo erwartet einen Puls alle 20 ms (50 Hz). Die Pulsbreite legt den Sollwinkel fest: 0,5 ms = 0°, 1,5 ms = 90°, 2,5 ms = 180°, dazwischen gleichmäßig. Kürzere oder längere Pulse begrenzt er auf 0° bzw. 180°; Pulse unter 0,3 ms oder über 2,7 ms erkennt er nicht. Ein neuer Sollwinkel gilt ab dem Ende des Pulses. |
| **Regelung** | Im Servo misst ein Potentiometer auf der Abtriebsachse den Istwinkel. Die Elektronik vergleicht Soll und Ist und lässt den Motor in die passende Richtung drehen: bei großer Abweichung mit voller Geschwindigkeit (60° in 0,1 s), kurz vor dem Ziel immer langsamer. Bei weniger als 0,4° Abweichung steht der Motor. |
| **Ohne Pulse** | Kommt 60 ms lang kein erkannter Puls, schaltet die Regelung ab: Der Motor steht und der Hebel bleibt, wo er ist. Nach dem Einschalten steht der Hebel bei 0°. |
| **Getriebe** | Der schnelle Motor treibt über ein Zahnradgetriebe den Abtrieb an: Der Motor dreht viel, der Hebel wenig (Zeichnung vereinfacht 1 : 12). |

Tabelle: Pulsbreite und Winkel (Periode 20 ms)

| Pulsbreite | Tastgrad | Winkel |
|---|---|---|
| **0,5 ms** | 2,5 % | 0° |
| **1,0 ms** | 5,0 % | 45° |
| **1,5 ms** | 7,5 % | 90° |
| **2,0 ms** | 10,0 % | 135° |
| **2,5 ms** | 12,5 % | 180° |

### Deine Aufgabe

Der Servo schwenkt langsam von 0° nach 180° und zurück, 1° alle 20 ms.

**In Stufen:**

1. Drei feste Winkel 0° → 90° → 180° im Sekundentakt. Die Werte stehen in der Tabelle im Simulator.
2. Berechne den Wert selbst: Winkel → Pulsbreite → Tastgrad → `analogWrite`-Wert.
3. Langsam schwenken.
4. ★ Stelle die Frequenz auf 1000 Hz. Warum reagiert der Servo nicht mehr?

::: tipp Tipps

- Tastgrad = Pulsbreite geteilt durch Periodendauer. Beispiel: 1,5 ms / 20 ms = 7,5 %.
- Bei 16 Bit Auflösung entspricht 100 % dem Wert 65 535.
- Vergiss `analogWriteFrequency(50)` nicht. Voreingestellt sind 1000 Hz.

:::

### So sieht es unter Signale aus

![Das Servosignal im Zeitfenster 50 ms: Alle 20 ms ein kurzer Puls.](../bilder/de/4.12-2.webp){w=98}

::: pruefen Fertig? Prüfe dein Programm

- Der Hebel bewegt sich gleichmäßig über den ganzen Bereich.
- Unter Signale (Zeitfenster 50 ms) liegen die Pulse 20 ms auseinander.

:::

::: loesung Musterlösung

**So funktioniert die Lösung**

0° → 0,5 ms / 20 ms = 2,5 % → 65 535 · 0,025 = 1638; 180° → 2,5 ms / 20 ms = 12,5 % → 8192. Dazwischen rechnet `map(winkel, 0, 180, 1638, 8192)` um. Beim Schwenken folgt der Servo mit kleiner Regelabweichung. Das sieht man gut in der Innenansicht.

**Typische Fehler und Hinweise**

- Wer selbst rechnet: Die Ganzzahldivision `winkel / 180` ergibt fast immer 0. Es muss `180.0` heißen.
- Frequenz nicht auf 50 Hz gestellt.
- Auflösung und Maximalwert passen nicht zusammen (255 statt 65 535).

**Themen:** PWM, map-Funktion, FOR-Schleife · **Quelltext:** Anhang D.12

:::

## 4.13 Schranke mit Servo

::: steckbrief
- **Auswahl in Machinula** PWM → Schranke mit Servo (PWM)
- **Schwierigkeit** ●○○○○
- **Das lernst du**
  - PWM-Werte für zwei Stellungen berechnen
  - einen Servo in einer Anwendung einsetzen
- **Das solltest du vorher können** Servomotor
:::

### Worum geht es?

Eine Parkhaus-Schranke wird von einem Servo bewegt. Sie kennt nur zwei wichtige Stellungen: oben und unten.

### Aufbau

Der Schrankenbaum sitzt direkt auf dem Servo. Es gibt nur **einen Ausgang**.

![Aufbau der Lernsituation „Schranke mit Servo“](../bilder/de/4.13-1.webp){w=98}

::: legende
1. **Der Servo.**
2. **Der Schrankenbaum.**
3. **Steuersignal an PC7.**
4. **Die Endstellungen:** 0° = oben, 90° = unten.
:::

### Ein- und Ausgänge

Diese Lernsituation hat **keine Eingänge**.

Tabelle: Ausgänge (Schranke mit Servo)

| Pin | Arduino | Ausgang | Pegel |
|---|---|---|---|
| **PC7** | D9 | Steuersignal des Servos der Schranke (der Pin kann TIM3_CH2 ausgeben) | Pulse, 1,0 ms = oben, 2,0 ms = unten |

### So funktioniert es

- Ein Puls von **1,0 ms** stellt die Schranke nach oben, **2,0 ms** nach unten. 1,5 ms wäre die Mitte (45°).
- Für den ganzen Weg braucht sie 1 s. Ohne Pulse bleibt sie stehen.

Tabelle: Das Verhalten im Detail (Schranke mit Servo)

| Bauteil | Genaues Verhalten |
|---|---|
| **Servo** | Ein üblicher Modellbau-Servo erwartet einen Puls alle 20 ms (50 Hz). Die Pulsbreite legt den Winkel fest: 1,0 ms = oben (0°), 2,0 ms = unten (90°), dazwischen gleichmäßig (1,5 ms = 45°). Kürzere oder längere Pulse begrenzt er auf 0° bzw. 90°; Pulse unter 0,5 ms oder über 2,5 ms erkennt er nicht. |
| **Schranke** | Ein neuer Winkel gilt ab dem Ende des Pulses. Die Schranke fährt gleichmäßig 90° in 1,0 s dorthin. Kommen keine Pulse mehr, bleibt sie stehen. |

Tabelle: Pulsbreite und Winkel (Periode 20 ms)

| Pulsbreite | Tastgrad | Winkel | Stellung |
|---|---|---|---|
| **1,0 ms** | 5,0 % | 0° | oben |
| **1,5 ms** | 7,5 % | 45° | halb |
| **2,0 ms** | 10,0 % | 90° | unten |

### Deine Aufgabe

Die Schranke ist immer abwechselnd 3 s oben und 3 s unten.

**In Stufen:**

1. Berechne die beiden `analogWrite`-Werte (50 Hz, 16 Bit).
2. Bewege die Schranke im 3-Sekunden-Takt.
3. Gib auf der Konsole „Schranke hoch“ und „Schranke runter“ aus.
4. ★ Bewege die Schranke sanft in kleinen Schritten.

::: tipp Tipps

- Rechne zuerst den Tastgrad aus: 1,0 ms von 20 ms sind wie viel Prozent?
- Achtung: Dieser Servo arbeitet mit 1 bis 2 ms, der in „Servomotor“ mit 0,5 bis 2,5 ms.

:::

### So sieht es unter Signale aus

![Das Steuersignal im Zeitfenster 50 ms.](../bilder/de/4.13-2.webp){w=98}

::: pruefen Fertig? Prüfe dein Programm

- Die Schranke erreicht beide Endstellungen genau.
- Oben in der Zeichnung steht die gemessene Pulsbreite. Stimmt sie?

:::

::: loesung Musterlösung

**So funktioniert die Lösung**

1,0 ms / 20 ms = 5 % → 65 535 · 0,05 = 3277. 2,0 ms / 20 ms = 10 % → 6554. Während `delay(3000)` läuft die PWM weiter, denn sie wird vom Timer erzeugt.

**Typische Fehler und Hinweise**

- Werte aus der Lernsituation „Servomotor“ übernommen (anderer Pulsbereich).

**Themen:** PWM · **Quelltext:** Anhang D.13

:::

## 4.14 Flaschen-Förderband

::: steckbrief
- **Auswahl in Machinula** PWM → Flaschen-Förderband (PWM)
- **Schwierigkeit** ●●○○○
- **Das lernst du**
  - mit PWM die Geschwindigkeit eines Motors steuern
  - mehrere Taster auswerten
  - Flanken statt Pegel abfragen
- **Das solltest du vorher können** Servomotor oder Schranke mit Servo, Taster
:::

### Worum geht es?

Ein Förderband transportiert Flaschen. Fährt es zu ruckartig an, kippen sie um. Mit PWM lässt sich das Tempo fein einstellen.

### Aufbau

Vier Taster gegen GND (gedrückt = LOW, Pull-up nötig). Sie prellen in dieser Lernsituation **nicht**.

Zwei Ausgänge: der Motor und eine Lampe.

![Aufbau der Lernsituation „Flaschen-Förderband“](../bilder/de/4.14-1.webp){w=98}

::: legende
1. **Bedienpult** mit Start, Stop, langsamer und schneller.
2. **Das Band** mit den Flaschen.
3. **Der Motor** an PB4 (PWM).
4. **Lampe „Band läuft“** (PA6).
5. **Anzeigen** für Bandtempo und Beschleunigung. Der rote Strich ist die Kippgrenze.
6. **Das PWM-Signal** mit Tastgrad.
7. **Zähler:** beförderte und umgekippte Flaschen.
:::

### Ein- und Ausgänge

Tabelle: Eingänge (Flaschen-Förderband)

| Pin | Arduino | Eingang | Pegel |
|---|---|---|---|
| **PA7** | D11 | Taster „Start“ (gegen GND geschaltet) | gedrückt = LOW, sonst offen |
| **PA0** | A0 | Taster „Stop“ (gegen GND geschaltet) | gedrückt = LOW, sonst offen |
| **PA1** | A1 | Taster „schneller“ (gegen GND geschaltet) | gedrückt = LOW, sonst offen |
| **PA4** | A2 | Taster „langsamer“ (gegen GND geschaltet) | gedrückt = LOW, sonst offen |

Tabelle: Ausgänge (Flaschen-Förderband)

| Pin | Arduino | Ausgang | Pegel |
|---|---|---|---|
| **PB4** | D5 | Motor des Förderbands (der Pin kann TIM3_CH1 ausgeben) | HIGH = Motor bekommt Spannung |
| **PA6** | D12 | Lampe „Band läuft“ | HIGH = an |

### So funktioniert es

- Der Motor bekommt entweder volle Spannung oder keine. Schaltet man sehr schnell hin und her, wirkt das wie eine **mittlere** Spannung. Der Anteil der Einschaltzeit heißt **Tastgrad**.
- 100 % ergeben 0,5 m/s, 50 % die Hälfte.
- Das Band reagiert träge. Wird es zu stark beschleunigt oder gebremst, **kippen alle Flaschen um**. Ein Sprung aus dem Stand auf 30 % geht gut, auf mehr als etwa 35 % nicht.

Tabelle: Das Verhalten im Detail (Flaschen-Förderband)

| Bauteil | Genaues Verhalten |
|---|---|
| **Taster** | Alle vier Taster schalten gegen GND und prellen nicht. Losgelassen ist der Eingang offen (nichts angeschlossen) – ein Pull-up ist nötig, z. B. `pinMode(x, INPUT_PULLUP)`. |
| **Motor** | Der Motor wertet nur den Pegel an PB4 aus. Sein Strom folgt dem Pegel verzögert (Zeitkonstante 10 ms): Schnelle Pulse (ab etwa 100 Hz) mittelt er zu einer gleichmäßigen Antriebskraft, die dem Tastgrad entspricht. Langsame Pulse spürt man als Rucken. |
| **Band** | Das Bandtempo folgt der Antriebskraft träge (Zeitkonstante 0,5 s): nach 0,5 s etwa 63 %, nach 1,5 s etwa 95 % des Endwerts. Höchsttempo 0,5 m/s bei Tastgrad 100 %, bei 50 % also 0,25 m/s. Ohne Antrieb läuft das Band ebenso träge aus. |
| **Flaschen** | Eine Zuführung stellt alle 0,25 m Bandweg eine Flasche an den Anfang; das Band ist 2,0 m lang. Am Ende wird jede Flasche gezählt. Beschleunigt oder bremst das Band zu stark, kippen alle stehenden Flaschen um. Die Grenze liegt bei 35 % der größten möglichen Beschleunigung: Ein Sprung aus dem Stand auf mehr als etwa 35 % Tastgrad kippt die Flaschen, ein Sprung auf 30 % nicht. Dasselbe gilt beim Bremsen. |
| **Lampe** | PA6 zeigt die Lampe ohne Verzögerung an. |

Tabelle: Bandtempo nach einem Sprung des Tastgrads aus dem Stand (ungefähr)

| Tastgrad | nach 0,5 s | nach 1,5 s | Endwert | Flaschen |
|---|---|---|---|---|
| **25 %** | 0,08 m/s | 0,12 m/s | 0,13 m/s | bleiben stehen |
| **30 %** | 0,09 m/s | 0,14 m/s | 0,15 m/s | bleiben stehen |
| **50 %** | 0,16 m/s | 0,24 m/s | 0,25 m/s | kippen |
| **100 %** | 0,32 m/s | 0,47 m/s | 0,50 m/s | kippen |

### So bedienst du die Anlage

- Taster mit der Maus drücken (oder anklicken und Leertaste).
- „Zähler zurücksetzen“ setzt die Flaschenzähler auf 0.

### Deine Aufgabe

Start schaltet den Motor auf 30 %, Stop schaltet ihn aus. „schneller“ und „langsamer“ ändern den Tastgrad in Schritten von 10 %. Die Lampe zeigt, ob das Band läuft.

**In Stufen:**

1. Start → Motor voll an, Stop → aus (`digitalWrite`). Was passiert mit den Flaschen?
2. Mit PWM: Start → 30 %, Stop → 0 %.
3. Dazu „schneller“ und „langsamer“.
4. ★ Sanftanlauf und Sanftauslauf: Der Tastgrad läuft alle 20 ms um 1 % auf den Sollwert zu.

::: tipp Tipps

- `analogWrite(pin, wert)` erwartet 0 bis 255. Wie rechnest du Prozent um?
- Ein Druck soll nur **einmal** wirken. Reagiere also auf den Wechsel von HIGH nach LOW.
- Steht `analogWrite()` in jeder Runde von `loop()`, hält ein `delay(10)` Machinula in Echtzeit.

:::

### So sieht es unter Signale aus

![Die PWM an PB4 mit 30 % Tastgrad im Zeitfenster 5 ms (1 kHz).](../bilder/de/4.14-2.webp){w=98}

::: pruefen Fertig? Prüfe dein Programm

- Die Flaschen bleiben beim Anfahren mit 30 % stehen.
- Ein Tastendruck ändert den Tastgrad um genau 10 %.
- Der Tastgrad bleibt zwischen 0 und 100 %.

:::

::: loesung Musterlösung

**So funktioniert die Lösung**

Für jeden Taster wird der vorige Pegel gemerkt. Nur der Wechsel von HIGH nach LOW wirkt. Umrechnung: `map(soll, 0, 100, 0, 255)`. Stop braucht keine Flanke, denn „auf 0 setzen“ darf beliebig oft passieren.

Stufe 4 (Sanftanlauf): Eine zweite Variable `ist` läuft in jedem Durchlauf mit `delay(20)` um 1 auf `soll` zu. Ausgegeben wird `ist`.

**Typische Fehler und Hinweise**

- Pegel statt Flanke abgefragt: Ein Druck erhöht sofort auf 100 %.
- Rechnung `prozent / 100 * 255` ergibt durch Ganzzahldivision 0.
- Stop aus hohem Tempo lässt die Flaschen auch bei richtigem Programm kippen. Erst der Sanftauslauf hilft.

**Themen:** PWM, Portpin, map-Funktion · **Quelltext:** Anhang D.14

:::

## 4.15 Wassertank mit Füllstandssensor

::: steckbrief
- **Auswahl in Machinula** ADC → Wassertank mit Füllstandssensor (ADC)
- **Schwierigkeit** ●●○○○
- **Das lernst du**
  - eine analoge Spannung einlesen (`analogRead`)
  - Rohwerte in Volt und Prozent umrechnen
  - eine Zweipunktregelung mit Hysterese programmieren
- **Das solltest du vorher können** Ampel mit Kontaktschleife; Dreisatz
:::

### Worum geht es?

Ein Wassertank soll nie leer werden und nie überlaufen. Ein Sensor misst den Füllstand, eine Pumpe füllt nach.

### Aufbau

Der Sensor liefert eine **Spannung** zwischen 0 V (leer) und 3,3 V (voll). Das ist ein **analoges** Signal: Es kann jeden Wert dazwischen annehmen.

Die Pumpe ist ein normaler digitaler Ausgang.

![Aufbau der Lernsituation „Wassertank mit Füllstandssensor“](../bilder/de/4.15-1.webp){w=98}

::: legende
1. **Die Pumpe** im Zulauf (PA6).
2. **Der Tank** mit Skala.
3. **Der Füllstandssensor** an PA0 (A0). Darunter steht die Spannung.
4. **Der Abfluss** mit einstellbarem Schieber.
5. **Die ADC-Lupe:** Hier siehst du, wie aus der Spannung eine Zahl wird.
:::

### Ein- und Ausgänge

Tabelle: Eingänge (Wassertank mit Füllstandssensor)

| Pin | Arduino | Eingang | Pegel |
|---|---|---|---|
| **PA0** | A0 | Füllstandssensor (analog, ADC_IN0) | 0 V = leer … 3,3 V = voll, linear |

Tabelle: Ausgänge (Wassertank mit Füllstandssensor)

| Pin | Arduino | Ausgang | Pegel |
|---|---|---|---|
| **PA6** | D12 | Pumpe (Zulauf) | HIGH = Pumpe an |

### So funktioniert es

- Der **A/D-Wandler** teilt den Bereich 0 bis 3,3 V in Stufen. Bei 12 Bit sind es 4096 (Werte 0 bis 4095).
- Halb voll bedeutet 1,65 V und ergibt ungefähr 2048.
- Die Pumpe füllt 5 % je Sekunde nach, der Abfluss nimmt bis zu 3 % je Sekunde weg.
- Zu Beginn ist der Tank zu 20 % gefüllt. Läuft die Pumpe zu lange, läuft er über.

Tabelle: Das Verhalten im Detail (Wassertank mit Füllstandssensor)

| Bauteil | Genaues Verhalten |
|---|---|
| **Sensor** | Die Spannung steigt gleichmäßig mit dem Füllstand: U_e = Füllstand · 3,3 V (0 % → 0 V, 50 % → 1,65 V, 100 % → 3,3 V). Kein Rauschen. |
| **Pumpe** | Bei HIGH an PA6 füllt die Pumpe 5 % je Sekunde nach (leer → voll in 20,0 s), bei LOW steht sie. Sie läuft sofort an und aus. |
| **Abfluss** | Der Schieber unter der Zeichnung stellt den Abfluss ein: 0 % offen = zu, 100 % offen = 3 % je Sekunde (unabhängig vom Füllstand). Es fließt nur ab, solange Wasser im Tank ist. |
| **Tank** | Nach Reset ist der Tank zu 20 % gefüllt. Mehr als 100 % geht nicht: Läuft die Pumpe bei vollem Tank weiter, läuft er über (Anzeige „Überlauf“). Bei 0 % ist er leer. |
| **A/D-Wandler** | PA0 (A0) ist mit dem A/D-Wandler verbunden (ADC_IN0). U_VCC = 3,3 V (NUCLEO: VREF+ = VDDA = 3,3 V). Der Wandler nimmt die Spannung U_e am Ende der Abtastzeit und liefert den Rohwandelwert x = U_e / U_VCC · (2^n − 1), gerundet; n = Auflösung in Bit (`analogReadResolution` 8, 10 oder 12; ohne Angabe 10 Bit). Die ADC-Lupe zeigt die letzte Wandlung. |

Tabelle: Füllstand, Sensorspannung und Rohwandelwert (Beispiele)

| Füllstand | U_e | x bei 10 Bit | x bei 12 Bit |
|---|---|---|---|
| **0 %** | 0,000 V | 0 | 0 |
| **25 %** | 0,825 V | 256 | 1024 |
| **40 %** | 1,320 V | 409 | 1638 |
| **50 %** | 1,650 V | 512 | 2048 |
| **60 %** | 1,980 V | 614 | 2457 |
| **100 %** | 3,300 V | 1023 | 4095 |

### So bedienst du die Anlage

- Mit dem Schieber unter der Zeichnung stellst du den Abfluss ein (0 bis 100 %).

### Deine Aufgabe

Die Pumpe hält den Füllstand zwischen 40 % und 60 %. Rohwert, Spannung und Füllstand erscheinen alle 500 ms auf der Konsole.

**In Stufen:**

1. Lies den Rohwert und gib ihn alle 500 ms aus.
2. Gib zusätzlich die Spannung in Volt und den Füllstand in Prozent aus.
3. Pumpe an unter 50 %, aus ab 50 %. Beobachte PA6 unter Signale: Was stört dich?
4. ★ Mit Hysterese: an unter 40 %, aus über 60 %.

::: tipp Tipps

- `analogReadResolution(12)` gehört in `setup()`.
- Umrechnen geht mit `map(x, 0, 4095, 0, 100)`.
- Hysterese heißt: Zwischen den beiden Schwellen bleibt alles, wie es ist. Du brauchst also **zwei** `if` und kein `else`.
- Miss nur alle 20 ms (`delay(20)`), das reicht völlig.

:::

### So sieht es unter Signale aus

![Die Pumpe (PA6) im Zeitfenster 60 s: Dank Hysterese schaltet sie nur wenige Male.](../bilder/de/4.15-2.webp){w=88}

::: pruefen Fertig? Prüfe dein Programm

- Der Füllstand pendelt zwischen etwa 40 % und 60 %.
- Die Pumpe schaltet nur selten um.
- Der Wert auf der Konsole passt zur ADC-Lupe.

:::

::: loesung Musterlösung

**So funktioniert die Lösung**

Zwei getrennte `if`-Abfragen ohne `else`: unter 40 % ein, über 60 % aus. Dazwischen bleibt die Pumpe, wie sie ist. U_e = x · 3,3 V / 4095; Füllstand mit `map()`. Für die Ausgabe werden die Durchläufe gezählt (25 · 20 ms = 500 ms). So blockiert sie die Regelung nicht.

**Typische Fehler und Hinweise**

- `if … else` statt zweier Schwellen: keine Hysterese.
- Auflösung nicht gesetzt: Voreingestellt sind 10 Bit (0 … 1023).
- Ganzzahlrechnung bei der Spannung.

**Themen:** Analog-Digital-Wandlung, map-Funktion, Portpin · **Quelltext:** Anhang D.15

:::

## 4.16 Dämmerungsschalter

::: steckbrief
- **Auswahl in Machinula** ADC → Dämmerungsschalter (ADC)
- **Schwierigkeit** ●●○○○
- **Das lernst du**
  - einen Schwellwert festlegen und berechnen
  - den Einfluss von Rauschen erkennen
  - Flackern durch Hysterese verhindern
- **Das solltest du vorher können** Wassertank
:::

### Worum geht es?

Straßenlampen gehen von selbst an, wenn es dunkel wird. Dafür misst ein Lichtsensor die Helligkeit.

### Aufbau

Ein LDR ist ein Widerstand, der sich mit dem Licht ändert. In einem **Spannungsteiler** wird daraus eine Spannung: 0 V = dunkel, 3,3 V = hell.

![Aufbau der Lernsituation „Dämmerungsschalter“](../bilder/de/4.16-1.webp){w=98}

::: legende
1. **Der Lichtsensor** (LDR).
2. **PA0 (A0)**, der analoge Eingang.
3. **Die Straßenlampe.**
4. **PA6**, der Ausgang für die Lampe.
5. **Die ADC-Lupe** zeigt die letzte Wandlung.
:::

### Ein- und Ausgänge

Tabelle: Eingänge (Dämmerungsschalter)

| Pin | Arduino | Eingang | Pegel |
|---|---|---|---|
| **PA0** | A0 | Lichtsensor (LDR im Spannungsteiler, analog, ADC_IN0) | 0 V = dunkel … 3,3 V = hell |

Tabelle: Ausgänge (Dämmerungsschalter)

| Pin | Arduino | Ausgang | Pegel |
|---|---|---|---|
| **PA6** | D12 | Straßenlampe | HIGH = an |

### So funktioniert es

- Die Spannung steigt gleichmäßig mit der Helligkeit, **rauscht** aber ein wenig: bis zu ± 1 %, bei 12 Bit etwa ± 41 Stufen.
- Liegt der Messwert genau an der Schwelle, springt er ständig darüber und darunter. Die Lampe **flackert**.
- Das Licht der Lampe fällt nicht auf den Sensor.

Tabelle: Das Verhalten im Detail (Dämmerungsschalter)

| Bauteil | Genaues Verhalten |
|---|---|
| **Lichtsensor** | Vereinfacht linear: U_e = Helligkeit · 3,3 V (0 % → 0 V, 100 % → 3,3 V). Dazu kommt ein leichtes Rauschen von höchstens ± 1 % (± 33 mV), jede Millisekunde ein neuer Wert. Bei 12 Bit sind das bis zu ± 41 Stufen. |
| **Helligkeit** | Von Hand mit dem Schieber unter der Zeichnung (0 … 100 %, nach Reset 80 %) oder automatisch im Tageslauf: Ein Tag dauert 60 s Simulationszeit. 0 s Mitternacht (0 %), 15 s Morgen (50 %), 30 s Mittag (100 %), 45 s Abend (50 %); dazwischen ändert sich die Helligkeit gleichmäßig weich (Kosinus). |
| **Lampe** | PA6 zeigt die Straßenlampe ohne Verzögerung an. Das Licht der Lampe fällt nicht auf den Sensor. |
| **A/D-Wandler** | PA0 (A0) ist mit dem A/D-Wandler verbunden (ADC_IN0). U_VCC = 3,3 V (NUCLEO: VREF+ = VDDA = 3,3 V). Der Wandler nimmt die Spannung U_e am Ende der Abtastzeit und liefert den Rohwandelwert x = U_e / U_VCC · (2^n − 1), gerundet; n = Auflösung in Bit (`analogReadResolution` 8, 10 oder 12; ohne Angabe 10 Bit). Die ADC-Lupe zeigt die letzte Wandlung. |

Tabelle: Helligkeit, Sensorspannung und Rohwandelwert ohne Rauschen (Beispiele)

| Helligkeit | U_e | x bei 10 Bit | x bei 12 Bit |
|---|---|---|---|
| **0 %** | 0,000 V | 0 | 0 |
| **10 %** | 0,330 V | 102 | 410 |
| **25 %** | 0,825 V | 256 | 1024 |
| **30 %** | 0,990 V | 307 | 1229 |
| **50 %** | 1,650 V | 512 | 2048 |
| **100 %** | 3,300 V | 1023 | 4095 |

### So bedienst du die Anlage

- Helligkeit mit dem Schieber einstellen oder „Tageslauf automatisch“ einschalten. Ein Tag dauert dann 60 s.

### Deine Aufgabe

Die Straßenlampe geht an, wenn die Sensorspannung unter 1,0 V sinkt. In der Dämmerung soll sie nicht flackern.

**In Stufen:**

1. Gib den Rohwert alle 500 ms auf der Konsole aus.
2. Lampe an, wenn die Spannung unter 1,0 V liegt, sonst aus. Beobachte PA6 in der Dämmerung.
3. ★ Baue eine Hysterese ein, sodass nichts mehr flackert.

::: tipp Tipps

- Welcher Rohwert gehört zu 1,0 V? Dreisatz: 3,3 V entsprechen 4095.
- Der Abstand der beiden Schwellen muss größer sein als das Rauschen.
- Stelle das Zeitfenster unter Signale klein und springe mit „Letzte Flanke“ zum Umschalten. Dann siehst du das Flackern.

:::

### So sieht es unter Signale aus

![Ein Tag mit dem einfachen Schwellwert (Stufe 2) im Zeitfenster 60 s: Die dicken Striche beim Umschalten sind das Flackern.](../bilder/de/4.16-2.webp){w=98}

::: pruefen Fertig? Prüfe dein Programm

- Im Tageslauf geht die Lampe abends an und morgens aus.
- Stufe 3: An PA6 gibt es je Tag genau zwei Wechsel.

:::

::: loesung Musterlösung

**So funktioniert die Lösung**

1,0 V / 3,3 V · 4095 ≈ 1241. Die eingebaute Musterlösung entspricht Stufe 2 und flackert deshalb absichtlich. Stufe 3: an unter 1100 (≈ 0,89 V), aus über 1400 (≈ 1,13 V) – zwei `if` ohne `else`.

**Typische Fehler und Hinweise**

- Schwellen zu dicht beieinander (weniger als 82 Stufen): Es flackert weiter.
- „kleiner“ und „größer“ vertauscht: Die Lampe brennt am Tag.

**Themen:** Analog-Digital-Wandlung, Portpin · **Quelltext:** Anhang D.16

:::

## 4.17 Kinosaal mit dimmbarem Licht

::: steckbrief
- **Auswahl in Machinula** DAC → Kinosaal mit dimmbarem Licht (DAC)
- **Schwierigkeit** ●●○○○
- **Das lernst du**
  - mit analogWrite eine Spannung ausgeben
  - den Ausgabewert zu einer Spannung berechnen
  - einen Wert in kleinen Schritten ändern
- **Das solltest du vorher können** Ampel mit Kontaktschleife; Dreisatz
:::

### Worum geht es?

Vor dem Film soll das Saallicht langsam ausgehen, danach langsam wieder an. Das Licht hängt an einem Dimmer, und den steuert eine Spannung.

### Aufbau

Der **Dimmer** macht aus der Spannung eine Helligkeit: 0 V = dunkel, 3,3 V = volle Helligkeit. Die Spannung kommt vom **D/A-Wandler** (DAC). Dein Programm gibt ihm nur eine Zahl.

![Aufbau der Lernsituation „Kinosaal mit dimmbarem Licht“](../bilder/de/4.17-1.webp){w=98}

::: legende
1. **Der Taster „Film ab“** an PA10 (D2).
2. **Der Taster „Licht an“** an PB3 (D3).
3. **Der Saal mit der Leinwand.**
4. **Der D/A-Wandler** mit Ausgabewert, Spannung und Bitmuster.
5. **PA5 (D13)**, der analoge Ausgang. Dahinter sitzt das RC-Glied.
6. **Der Dimmer** mit der Helligkeit.
:::

### Ein- und Ausgänge

Tabelle: Eingänge (Kinosaal mit dimmbarem Licht)

| Pin | Arduino | Eingang | Pegel |
|---|---|---|---|
| **PA10** | D2 | Taster „Film ab“ (gegen GND geschaltet) | gedrückt = LOW, sonst offen |
| **PB3** | D3 | Taster „Licht an“ (gegen GND geschaltet) | gedrückt = LOW, sonst offen |

Tabelle: Ausgänge (Kinosaal mit dimmbarem Licht)

| Pin | Arduino | Ausgang | Spannung |
|---|---|---|---|
| **PA5** | D13 | D/A-Wandler, steuert den Dimmer | 0 V = dunkel … 3,3 V = volle Helligkeit |

### So funktioniert es

- `analogWriteResolution(12)` stellt 12 Bit ein, also Ausgabewerte von 0 bis 4095. `analogWrite(P_DAC, x)` gibt den Wert x aus: U_a = x / 4095 · 3,3 V.
- Der STM32C031 hat keinen eingebauten D/A-Wandler. `analogWrite` gibt schnelle Pulse aus (PWM), und ein **RC-Glied** glättet sie zu einer Spannung. Für dein Programm macht das keinen Unterschied.
- Der Film beginnt von selbst, sobald der Saal eine Sekunde lang dunkel ist.

Tabelle: Das Verhalten im Detail (Kinosaal mit dimmbarem Licht)

| Bauteil | Genaues Verhalten |
|---|---|
| **Beide Taster** | Sie schalten gegen GND und prellen nicht. Losgelassen ist der Eingang offen – ein Pull-up ist nötig, z. B. `pinMode(x, INPUT_PULLUP)`. |
| **Dimmer** | Die Helligkeit folgt der Spannung gleichmäßig: 0 V = dunkel, 1,65 V = 50 %, 3,3 V = 100 %. In echten Anlagen sind 0 bis 10 V üblich. |
| **Film** | Der Film läuft, sobald der Saal 1 s lang dunkel ist (unter 5 %). |
| **RC-Glied** | R = 10 kΩ, C = 10 µF, also τ = R · C = 100 ms. Nach einem Sprung erreicht U_a in etwa 0,5 s den neuen Wert. Die Pulse an PA5 haben 1 kHz. |

Tabelle: Helligkeit, Spannung, Ausgabewert und Bitmuster bei 12 Bit (Beispiele)

| Helligkeit | U_a | Ausgabewert x | Bitmuster |
|---|---|---|---|
| **0 %** | 0,000 V | 0 | 000000000000 |
| **25 %** | 0,825 V | 1024 | 010000000000 |
| **50 %** | 1,650 V | 2048 | 100000000000 |
| **75 %** | 2,475 V | 3071 | 101111111111 |
| **100 %** | 3,300 V | 4095 | 111111111111 |

### So bedienst du die Anlage

- „Film ab“ oder „Licht an“ anklicken oder antippen. Ein kurzer Klick reicht.

### Deine Aufgabe

„Film ab“ dimmt das Saallicht weich auf dunkel, „Licht an“ dimmt es weich auf volle Helligkeit.

**In Stufen:**

1. Gib eine feste Spannung aus: Der Saal soll halb hell sein (50 %).
2. „Film ab“ schaltet das Licht aus, „Licht an“ schaltet es ein, beides sofort.
3. ★ Dimme weich: in kleinen Schritten zum neuen Wert, von hell nach dunkel in rund 5,5 s.
4. ★ Der andere Taster soll auch mitten im Dimmen wirken: Das Licht kehrt dann sofort um.

::: tipp Tipps

- Welcher Ausgabewert gehört zu 1,65 V? Dreisatz: 3,3 V entsprechen 4095.
- Merke dir den aktuellen Ausgabewert in einer Variablen. Dort beginnt das Dimmen.
- Wähle eine Schrittweite, die 4095 ohne Rest teilt, z. B. 15. Dann triffst du 0 und 4095 genau.

:::

### So sieht es unter Signale aus

![Musterlösung im Zeitfenster 20 s: U_a fällt nach „Film ab“ und steigt nach „Licht an“ gleichmäßig. Die Pulse an PA5 liegen so dicht, dass sie eine Fläche bilden.](../bilder/de/4.17-2.webp){w=98}

![Dasselbe mitten im Dimmen im Zeitfenster 5 ms: PA5 zeigt die Pulse, U_a ihren Mittelwert.](../bilder/de/4.17-3.webp){w=98}

::: pruefen Fertig? Prüfe dein Programm

- Nach dem Start ist der Saal hell: Ausgabewert 4095, Spannung 3,30 V.
- Nach „Film ab“ wird es gleichmäßig dunkel, und der Film beginnt.
- Nach „Licht an“ wird es gleichmäßig wieder hell.

:::

::: loesung Musterlösung

**So funktioniert die Lösung**

`x` ist der aktuelle Ausgabewert. `dimmen()` ändert ihn alle 20 ms um 15, bis das Ziel erreicht ist: 4095 / 15 = 273 Schritte · 20 ms ≈ 5,5 s.

**Typische Fehler und Hinweise**

- `analogWriteResolution(12)` vergessen: Dann gelten 8 Bit, und mit Werten über 255 wird das Licht mehrmals heller und dunkler.
- `delay` im Dimmen vergessen: Das Licht geht sofort aus.
- Während `dimmen()` läuft, fragt das Programm die Taster nicht ab. Für Stufe 4 änderst du `x` in jedem Durchlauf von `loop()` nur um einen Schritt.

**Themen:** Digital-Analog-Wandlung, Portpin · **Quelltext:** Anhang D.17

:::

## 4.18 Zutritt mit RFID-Karte

::: steckbrief
- **Auswahl in Machinula** UART → Zutritt mit RFID-Karte (UART)
- **Schwierigkeit** ●●●○○
- **Das lernst du**
  - die serielle Schnittstelle UART erklären
  - Daten von einem Baustein empfangen (`Serial1`)
  - aus einem Datenrahmen die wichtigen Zeichen herausschneiden
- **Das solltest du vorher können** Codeschloss
:::

### Worum geht es?

Statt mit einem Code öffnet sich die Tür jetzt mit einer Karte. Ein RFID-Leser funkt die Karte an und schickt ihre Nummer an den Mikrocontroller.

### Aufbau

Der Leser hängt mit **einer** Datenleitung an PB7. Er sendet nur, er empfängt nichts.

Die Schnittstelle heißt im Programm `Serial1`. `Serial` (ohne 1) ist weiterhin die Konsole.

![Aufbau der Lernsituation „Zutritt mit RFID-Karte“](../bilder/de/4.18-1.webp){w=98}

::: legende
1. **Der RFID-Leser** ID-12LA.
2. **Drei Karten:** Meister Huber, Azubi Kaya und eine fremde Karte.
3. **Ausgänge:** grüne LED (PB0), rote LED (PA7) und Türöffner (PA6).
4. **PB7**, der Empfangspin (RX).
5. **Busmonitor:** alle 16 Zeichen des Rahmens.
6. **Lupe:** die einzelnen Bits eines Zeichens.
:::

### Ein- und Ausgänge

Tabelle: Eingänge (Zutritt mit RFID-Karte)

| Pin | Arduino | Eingang | Pegel |
|---|---|---|---|
| **PB7** | D0 | RX: Daten vom RFID-Leser (USART1, im Programm Serial1) | UART, 9600 Baud, Ruhepegel HIGH |

Tabelle: Ausgänge (Zutritt mit RFID-Karte)

| Pin | Arduino | Ausgang | Pegel |
|---|---|---|---|
| **PB0** | D10 | LED grün an der Tür | HIGH = leuchtet |
| **PA7** | D11 | LED rot an der Tür | HIGH = leuchtet |
| **PA6** | D12 | Türöffner (Magnet im Schloss) | HIGH = Tür entriegelt |

### So funktioniert es

- UART überträgt jedes Zeichen einzeln: ein **Startbit** (LOW), acht **Datenbits** und ein **Stoppbit** (HIGH).
- Sender und Empfänger müssen dieselbe Geschwindigkeit benutzen, hier **9600 Baud**.
- Hält man eine Karte davor, kommt ein **Rahmen** aus 16 Zeichen: STX, 10 Zeichen Kartennummer, 2 Zeichen Prüfsumme, CR, LF, ETX.

Tabelle: Das Verhalten im Detail (Zutritt mit RFID-Karte)

| Bauteil | Genaues Verhalten |
|---|---|
| **RFID-Leser** | ID Innovations ID-12LA (125 kHz). Hält man eine Karte davor, sendet der Leser die Kartennummer einmal über seine serielle Leitung (UART) an den Controller: 9600 Baud, 8 Datenbits, keine Parität, 1 Stoppbit. Der Leser sendet nur, er empfängt nichts. |
| **UART** | Jedes Byte beginnt mit einem Startbit (LOW), dann folgen 8 Datenbits (das niederwertigste zuerst) und ein Stoppbit (HIGH). In Ruhe ist die Leitung HIGH. Ein Bit dauert 1 / 9600 s ≈ 104 µs. Der Empfänger im Controller (USART1) tastet jedes Bit in der Mitte ab. Stimmt die Baudrate im Programm nicht (z. B. `Serial1.begin(4800)`), kommen falsche Zeichen an. |
| **Rahmen** | Laut Datenblatt (Abschnitt „Data Formats“, ASCII): STX (02h), 10 Zeichen Kartennummer, 2 Zeichen Prüfsumme, CR (0Dh), LF (0Ah), ETX (03h) – zusammen 16 Bytes. Die Kartennummer und die Prüfsumme sind Text (Ziffern 0–9 und Buchstaben A–F). |
| **Datenblatt** | ID Innovations „ID-3LA, ID-12LA, ID-20LA“: Abschnitt „Data Formats“ (Rahmen und Prüfsumme) und „Pin Description“. Download z. B. auf sparkfun.com (Produkt „RFID Reader ID-12LA“). |

Tabelle: Karten im Szenario

| Karte | Kartennummer | Prüfsumme | Rahmen (Hex) |
|---|---|---|---|
| **Meister Huber** | 0A003F9C21 | 88 | 02h 30h 41h 30h 30h 33h 46h 39h 43h 32h 31h 38h 38h 0Dh 0Ah 03h |
| **Azubi Kaya** | 0A003F7B5E | 10 | 02h 30h 41h 30h 30h 33h 46h 37h 42h 35h 45h 31h 30h 0Dh 0Ah 03h |
| **fremde Karte** | 1F00A3C407 | 7F | 02h 31h 46h 30h 30h 41h 33h 43h 34h 30h 37h 37h 46h 0Dh 0Ah 03h |

### So bedienst du die Anlage

- Eine Karte anklicken heißt: vor den Leser halten.
- Mit „Nach jedem Telegramm anhalten“ bleibt die Simulation danach stehen. So kannst du den Busmonitor in Ruhe ansehen.
- Klick im Busmonitor auf ein Zeichen, um seine Bits zu sehen.

### Deine Aufgabe

Die Karte von Meister Huber öffnet die Tür: grüne LED und Türöffner für 3 s. Alle anderen Karten lassen die rote LED 1 s leuchten.

**In Stufen:**

1. Gib jedes empfangene Zeichen auf der Konsole aus.
2. Sammle die Zeichen einer Karte und gib nur die Kartennummer aus.
3. Vergleiche die Nummer und steuere Tür und LEDs.
4. ★ Erlaube mehrere Karten (zum Beispiel auch Azubi Kaya).

::: tipp Tipps

- `Serial1.available()` sagt, ob Zeichen angekommen sind. `Serial1.read()` holt **ein** Zeichen ab.
- Das erste Zeichen ist das unsichtbare STX (0x02): Dann beginnst du mit einem leeren `String`. Das letzte ist ETX (0x03): Dann ist die Karte vollständig. Alle anderen Zeichen hängst du mit `concat()` an.
- `remove(10)` löscht alles ab Stelle 10. Übrig bleiben die zehn Zeichen der Kartennummer. Vergleichen geht mit `equals()`.
- Die Kartennummern stehen in der Tabelle oben.

:::

### So sieht es unter Signale aus

![Der Rahmen von Meister Hubers Karte an PB7, mit „Bytes anzeigen“. Nach dem letzten Zeichen öffnet PA6 die Tür.](../bilder/de/4.18-2.webp){w=98}

::: pruefen Fertig? Prüfe dein Programm

- Meister Huber kommt hinein.
- Azubi Kaya und die fremde Karte werden abgewiesen.
- Es klappt auch beim zweiten und dritten Mal.

:::

::: loesung Musterlösung

**So funktioniert die Lösung**

STX leert den String, jedes weitere Zeichen wird mit `concat()` angehängt, ETX startet die Auswertung. `remove(10)` lässt nur die Kartennummer übrig (Prüfsumme, CR und LF fallen weg), `equals()` vergleicht. Weil jede Karte mit STX neu beginnt, können sich keine Zeichenreste in die nächste Karte schieben.

Stufe 4: Bedingung erweitern mit `|| telegramm.equals("0A003F7B5E")`.

**Typische Fehler und Hinweise**

- `HardwareSerial` statt `Uart`: Mit dem STM32duino-Kern 3.x baut das Programm nicht.
- Falsche Baudrate: Es kommen unsinnige Zeichen an.
- String nicht geleert: Die zweite Karte wird nicht erkannt.

**Themen:** UART, String-Klasse (concat, remove, equals) · **Quelltext:** Anhang D.18

:::

## 4.19 Wetterstation mit MQTT

::: steckbrief
- **Auswahl in Machinula** MQTT → Wetterstation mit MQTT (UART + WLAN-Modul)
- **Schwierigkeit** ●●●●●
- **Das lernst du**
  - das Prinzip von MQTT erklären (Broker, Topic, publish, subscribe)
  - ein WLAN-Modul mit AT-Befehlen steuern
  - QoS, Retain und Last Will anwenden
  - Netzwerkpakete analysieren
- **Das solltest du vorher können** Zutritt mit RFID-Karte (UART), Wassertank (ADC), Besucherzähler (Interrupt)
:::

### Worum geht es?

Im Garten steht eine Wetterstation. Ihre Messwerte sollen auf einer Anzeige im Haus und in einer Handy-App erscheinen. Dafür schickt sie Nachrichten über das Netzwerk – mit MQTT, dem Protokoll des „Internets der Dinge“.

### Aufbau

Temperatur und Licht sind **analoge** Eingänge. Wind und Regen sind **Kontakte gegen GND**, die Impulse liefern (Pull-up nötig).

Der Controller selbst kann kein WLAN. Er schickt **Textbefehle** (AT-Befehle) an das WLAN-Modul, und dieses spricht MQTT mit dem Broker.

Alles läuft im Simulator, ein echtes Netzwerk ist nicht nötig.

![Aufbau der Lernsituation „Wetterstation mit MQTT“](../bilder/de/4.19-1.webp){w=98}

::: legende
1. **Die vier Sensoren:** Licht (PA1), Wind (PC7), Regen (PA10) und Temperatur (PA0).
2. **Das WLAN-Modul** ESP32-C3, verbunden über UART (PB6 und PB7).
3. **Der Broker** verteilt alle Nachrichten.
4. **Client 1:** die Anzeige im Haus.
5. **Client 2:** die App auf dem Handy.
:::

### Ein- und Ausgänge

Tabelle: Eingänge (Wetterstation mit MQTT)

| Pin | Arduino | Eingang | Pegel |
|---|---|---|---|
| **PA0** | A0 | Temperatursensor TMP36 (analog) | U = 0,5 V + 10 mV/°C · T (−20 °C ≙ 0,3 V, +40 °C ≙ 0,9 V) |
| **PA1** | A1 | Lichtsensor im Spannungsteiler (analog) | 0 … 3,3 V ≙ 0 … 100 % Helligkeit |
| **PC7** | D9 | Anemometer, Reedkontakt gegen GND (1 Impuls je Umdrehung) | geschlossen = LOW; offen – braucht einen Pull-up |
| **PA10** | D2 | Regenwippe, Reedkontakt gegen GND (1 Impuls je Kippen) | geschlossen = LOW; offen – braucht einen Pull-up |
| **PB7** | D0 | RX vom TX des WLAN-Moduls (USART1_RX) | UART, 115200 Baud, Ruhepegel HIGH |

Tabelle: Ausgänge (Wetterstation mit MQTT)

| Pin | Arduino | Ausgang | Pegel |
|---|---|---|---|
| **PB6** | D1 | TX an RX des WLAN-Moduls (USART1_TX); im Sketch `Uart Serial1(PB7, PB6)` | UART, 115200 Baud, Ruhepegel HIGH |

### So funktioniert es

- **Broker:** die Verteilstelle für Nachrichten, wie ein Postamt. Die Geräte reden nie direkt miteinander.
- **Topic:** die Betreffzeile einer Nachricht, z. B. `wetter/temperatur`.
- **publish:** eine Nachricht veröffentlichen. **subscribe:** ein Topic abonnieren.
- **QoS** (Dienstgüte): 0 = einfach abschicken, 1 = mit Bestätigung, 2 = genau einmal.
- **Retain:** Der Broker merkt sich die letzte Nachricht für später dazukommende Geräte.
- **Last Will:** eine Nachricht, die der Broker verschickt, wenn ein Gerät ausfällt.
- **Keepalive:** So oft muss sich ein Gerät mindestens melden. Nach dem 1,5-Fachen gilt es als ausgefallen.

Tabelle: Das Verhalten im Detail (Wetterstation mit MQTT)

| Bauteil | Genaues Verhalten |
|---|---|
| **WLAN-Modul** | ESP32-C3 mit ESP-AT-Firmware von Espressif. Der Controller schickt Textzeilen (AT-Befehle) mit CR LF am Ende, das Modul antwortet mit OK oder ERROR. Für MQTT: AT+MQTTUSERCFG (Client-ID), AT+MQTTCONNCFG (Keepalive, Last Will), AT+MQTTCONN (Broker), AT+MQTTPUB (Topic, Nachricht, QoS, Retain), AT+MQTTSUB (Topic abonnieren). Ankommende Nachrichten meldet es mit +MQTTSUBRECV. |
| **Broker** | Mosquitto auf 192.168.1.10, Port 1883 (MQTT 3.1.1, ohne Benutzer/Passwort). Er verteilt jede Nachricht an alle Clients, die das Topic abonniert haben, und speichert Nachrichten mit Retain. |
| **Anzeige im Haus** | Ein Client mit der ID „anzeige“. Abonniert `wetter/#` mit QoS 1 und zeigt die neuesten Werte. Bekommt sie unter `wetter/status` „offline“, zeigt sie „Wetterstation offline“. |
| **App** | Ein Client mit der ID „app“. Abonniert `wetter/#` und sendet auf Knopfdruck das Messintervall unter `wetter/intervall` (QoS 2, Retain). Zeigt eine Warnung, wenn unter `wetter/warnung` etwas ankommt. |
| **Anemometer** | Je Umdrehung schließt der Reedkontakt einmal. 1 Impuls pro Sekunde ≙ 2,4 km/h (Datenblatt SparkFun Weather Meter Kit SEN-15901). |
| **Regenwippe** | Die Wippe kippt, wenn 0,2794 mm Regen gefallen sind, und schließt dabei kurz den Reedkontakt (SEN-15901). |
| **WLAN-Modul stromlos** | Der Knopf trennt das Modul vom Strom. Es sendet nichts mehr – auch kein PINGREQ. Der Broker wartet 1,5 × Keepalive und verschickt dann den Last Will der Wetterstation. |

Tabelle: Vorgeschlagene Topics

| Topic | Inhalt | von | QoS / Retain |
|---|---|---|---|
| `wetter/temperatur` | Temperatur in °C, z. B. 12.4 | Wetterstation | 0 / ja |
| `wetter/wind` | Wind in km/h, z. B. 14.4 | Wetterstation | 0 / ja |
| `wetter/regen` | Regen in mm seit Start, z. B. 0.8 | Wetterstation | 0 / ja |
| `wetter/helligkeit` | Helligkeit in %, z. B. 63 | Wetterstation | 0 / ja |
| `wetter/status` | online bzw. offline (Last Will) | Wetterstation | 1 / ja |
| `wetter/warnung` | Sturm (ab 60 km/h) | Wetterstation | 2 / nein |
| `wetter/intervall` | Messintervall in s, z. B. 10 | App | 2 / ja |

::: achtung Beachte

Der Simulator ersetzt WLAN, Broker und Clients. Auf echter Hardware läuft derselbe Sketch mit einem ESP32-C3 (AT-Firmware) und einem Broker im eigenen Netz.

:::

### So bedienst du die Anlage

- Temperatur, Helligkeit, Wind und Regen mit den Reglern einstellen.
- „an wetter/intervall senden“: Die App verschickt ein neues Messintervall.
- „WLAN-Modul stromlos machen“ simuliert einen Ausfall.
- Im Bereich **MQTT** siehst du jedes Paket (siehe Kapitel 3).

### Deine Aufgabe

Die Wetterstation misst alle 10 s und veröffentlicht die vier Werte. Sie meldet sich mit „online“ an und lässt sich das Messintervall von der App vorgeben. Fällt sie aus, erscheint „offline“.

**In Stufen:**

1. Mit dem Broker verbinden und alle 10 s die Temperatur unter `wetter/temperatur` veröffentlichen (QoS 0, ohne Retain).
2. Alle vier Messwerte mit eigenen Topics veröffentlichen, mit Retain.
3. QoS 1: nach dem Verbinden „online“ unter `wetter/status` und alle Messwerte mit QoS 1 senden. Finde im Ablauf die Quittung PUBACK.
4. `wetter/intervall` abonnieren und das Messintervall übernehmen.
5. ★ Last Will „offline“ mit Keepalive 20 s einrichten. Ab 60 km/h Wind einmal „Sturm“ unter `wetter/warnung` mit QoS 2 senden.

::: tipp Tipps

- Baue die Stufen nacheinander auf und prüfe jede im Bereich MQTT.
- Jeder AT-Befehl endet mit **CR LF**. `Serial1.println()` sendet beides automatisch mit.
- Anführungszeichen innerhalb eines Textes schreibst du als `\"`.
- Beachte die Reihenfolge: Client-ID festlegen → (Last Will) → verbinden → abonnieren → veröffentlichen.

:::

::: pruefen Fertig? Prüfe dein Programm

- Anzeige und App zeigen die Messwerte.
- Die App kann das Messintervall ändern.
- Bei starkem Wind erscheint in der App die Sturmwarnung.
- Modul stromlos: Spätestens nach 30 s ohne Nachricht melden beide „offline“.

:::

::: loesung Musterlösung

**So funktioniert die Lösung**

`sendeBefehl()` schickt eine Zeile mit CR LF und wartet auf OK. Meldungen, die dazwischen ankommen, werden gleich ausgewertet. `verbinde()` bucht sich ins WLAN ein, legt Client-ID und Last Will fest, verbindet, meldet „online“ und abonniert das Intervall.

TIM3 läuft als Uhr (0,1 s je Überlauf). Wind: Impulse zählen, v = n / t · 2,4 km/h. Regen: 0,2794 mm je Impuls. Gerechnet wird in Zehnteln ohne `float`, das spart Speicher.

Empfang: Nur ein Topic ist abonniert, deshalb genügt die Zahl hinter dem letzten Komma (`lastIndexOf`, `charAt`, `toInt`). Die Sturmwarnung wird nur einmal gesendet und erst unter 50 km/h wieder scharf gestellt (Hysterese). Der Last Will kommt nach 1,5 · 20 s = 30 s ohne Paket.

Die Musterlösung ist Stufe 5. Für Stufe 1 bis 4 einfach die späteren Teile weglassen.

**Typische Fehler und Hinweise**

- Last Will nach dem Verbinden gesetzt: Er wirkt nicht mehr.
- Nur LF statt CR LF: Das Modul wartet.
- Beim Warten auf die Antwort länger als 1 ms gewartet: Bei 115 200 Baud läuft der Empfangspuffer über.
- Erst den Befehl gesendet, dann auf der Konsole ausgegeben: Ist der Puffer der Konsole voll, wartet `Serial.println()`, und die Antwort des Moduls geht verloren. Deshalb erst die Konsole, dann das Modul.
- WLAN-Name und Passwort im Quelltext („Schule“/„geheim“) sind Platzhalter; der Simulator nimmt jeden Namen an.

**Themen:** UART, String-Klasse, Externer Interrupt, Timer, Analog-Digital-Wandlung, map-Funktion · **Quelltext:** Anhang D.19

:::

## 4.20 Meldeleuchten mit Schieberegister

::: steckbrief
- **Auswahl in Machinula** SPI → Meldeleuchten mit Schieberegister (SPI)
- **Schwierigkeit** ●●●○○
- **Das lernst du**
  - den SPI-Bus erklären
  - ein Schieberegister (74HC595) ansteuern
  - acht Leuchten mit einem Bitmuster schalten
- **Das solltest du vorher können** Ampel mit 7-Segment-Anzeige (Bitmuster)
:::

### Worum geht es?

Ein Schaltschrank hat acht Meldeleuchten. Acht Pins wären Verschwendung: Mit einem Schieberegister genügen drei.

### Aufbau

Der Baustein **74HC595** hat acht Ausgänge, braucht aber nur drei Leitungen: **SCK** (Takt), **MOSI** (Daten) und **RCLK** (Übernahme).

Die Taster schalten gegen GND: gedrückt = LOW, Pull-up nötig.

![Aufbau der Lernsituation „Meldeleuchten mit Schieberegister“](../bilder/de/4.20-1.webp){w=98}

::: legende
1. **Die acht Meldeleuchten** H1 bis H8.
2. **Die Taster** „Störung Motor“ (PA10) und „Quittieren“ (PB3).
3. **Das Schieberegister:** Hier wandern die Bits hindurch.
4. **Das Ausgangsregister:** Hier liegen die fertigen Bits an den Leuchten an.
5. **Busmonitor:** die letzte Übertragung mit Takt, Daten und Übernahme.
:::

### Ein- und Ausgänge

Tabelle: Eingänge (Meldeleuchten mit Schieberegister)

| Pin | Arduino | Eingang | Pegel |
|---|---|---|---|
| **PA10** | D2 | Taster „Störung Motor“ gegen GND | Eingang mit Pull-up: gedrückt = LOW |
| **PB3** | D3 | Taster „Quittieren“ gegen GND | Eingang mit Pull-up: gedrückt = LOW |

Tabelle: Ausgänge (Meldeleuchten mit Schieberegister)

| Pin | Arduino | Ausgang | Pegel |
|---|---|---|---|
| **PA5** | D13 | SRCLK des 74HC595 (Schiebetakt) – SPI1_SCK | steigende Flanke: ein Bit hineinschieben |
| **PA7** | D11 | SER des 74HC595 (Daten) – SPI1_MOSI | Datenbit, MSB zuerst |
| **PB0** | D10 | RCLK des 74HC595 (Übernahme) – normaler Ausgang | steigende Flanke: Schieberegister → Ausgänge |

### So funktioniert es

- Bei jedem Takt an SCK rückt ein Bit von MOSI in das Schieberegister, alle anderen rücken eine Stelle weiter. Nach 8 Takten ist ein ganzes Byte drin.
- Erst ein kurzer Puls an **RCLK** überträgt alle acht Bits gleichzeitig zu den Leuchten. Darum flackert beim Schieben nichts.
- Jede Leuchte ist ein Bit: H1 = Bit 0, H8 = Bit 7.

Tabelle: Das Verhalten im Detail (Meldeleuchten mit Schieberegister)

| Bauteil | Genaues Verhalten |
|---|---|
| **74HC595** | Schieberegister mit Ausgangsregister (z. B. Texas Instruments SN74HC595), läuft direkt mit 3,3 V. Bei jeder steigenden Flanke an SRCLK schiebt es das Bit an SER in sein Schieberegister (alle Bits rücken eine Stelle weiter). Erst eine steigende Flanke an RCLK übernimmt alle 8 Bits auf einmal in das Ausgangsregister – so flackern die Leuchten beim Schieben nicht. OE liegt fest an GND (Ausgänge an), SRCLR an +3,3 V. |
| **SPI** | `SPI.transfer(wert)` schickt die 8 Bits mit dem Takt an SCK (SRCLK) und den Daten an MOSI (SER), das höchstwertige Bit zuerst. Nach 8 Takten steht Bit 7 an QH und Bit 0 an QA. Danach legt das Programm RCLK kurz auf HIGH. |
| **Leuchten** | H1 = QA (Bit 0): Betrieb · H2 = QB (Bit 1): Störung Motor · H3 = QC (Bit 2): Not-Halt · H4 = QD (Bit 3): Tür offen · H5 = QE (Bit 4): Druck zu niedrig · H6 = QF (Bit 5): Temperatur hoch · H7 = QG (Bit 6): Füllstand min · H8 = QH (Bit 7): Wartung. |
| **Hinweis** | Die grüne LED LD4 auf dem NUCLEO hängt auch an PA5 (D13) und flackert deshalb mit dem SPI-Takt. |
| **Datenblatt** | Texas Instruments „SNx4HC595 8-Bit Shift Registers With 3-State Output Registers“: Funktionstabelle (Function Table) und Logikdiagramm. Download auf ti.com (Suche „SN74HC595“). |

Tabelle: Beispiele

| Byte | binär (Bit 7 … 0) | leuchtet |
|---|---|---|
| **0x01** | 00000001 | H1 Betrieb |
| **0x03** | 00000011 | H1, H2 |
| **0x80** | 10000000 | H8 Wartung |
| **0xA5** | 10100101 | H1, H3, H6, H8 |

### So bedienst du die Anlage

- Taster mit der Maus drücken.
- „Nach jedem Telegramm anhalten“ stoppt nach jeder Übernahme.

### Deine Aufgabe

H1 „Betrieb“ leuchtet immer. Der Taster „Störung Motor“ schaltet H2 ein, „Quittieren“ schaltet H2 wieder aus.

**In Stufen:**

1. Schreibe die Funktion `sende(bitmuster)` und lass H1 leuchten.
2. Lauflicht: H1 bis H8 nacheinander je 300 ms.
3. Störung melden und quittieren.
4. ★ H2 blinkt (500 ms), solange die Störung nicht quittiert ist.

::: tipp Tipps

- `SPI.transfer(bitmuster)` erledigt die acht Takte für dich.
- RCLK behandelst du wie einen CS-Pin: vorher LOW, nachher HIGH. Die steigende Flanke übernimmt das Byte.
- `1 << i` ergibt eine Zahl, in der nur Bit i gesetzt ist.
- Es gibt nur zwei Muster: nur H1 (`0b00000001`) oder H1 und H2 (`0b00000011`).

:::

### So sieht es unter Signale aus

![Eine Übertragung im Zeitfenster 20 µs: 8 Takte an PA5, die Daten an PA7, dann der Übernahmepuls an PB0.](../bilder/de/4.20-2.webp){w=98}

::: pruefen Fertig? Prüfe dein Programm

- H1 leuchtet nach dem Start.
- Ein kurzer Druck auf „Störung Motor“ genügt; H2 bleibt an.
- „Quittieren“ löscht nur H2, H1 leuchtet weiter.

:::

::: loesung Musterlösung

**So funktioniert die Lösung**

`sende()` überträgt das Byte und erzeugt dann die steigende Flanke an RCLK. Die Variable `leuchten` speichert das Bitmuster. Weil H1 immer leuchtet, gibt es nur zwei Muster – eine Maske ist nicht nötig. Entprellen ist nicht nötig, weil mehrfaches Setzen nichts ändert.

Lauflicht (Stufe 2): `sende(1 << i)` in einer `for`-Schleife von 0 bis 7.

**Typische Fehler und Hinweise**

- RCLK-Flanke vergessen: Im Schieberegister stehen die Bits, an den Leuchten passiert nichts.
- H1 im Muster vergessen (`0b00000010`): H1 geht bei einer Störung aus.
- LD4 auf dem NUCLEO flackert mit (hängt ebenfalls an PA5). Das ist kein Fehler.

**Themen:** SPI, Portpin · **Quelltext:** Anhang D.20

:::

## 4.21 Ampel über I2C-Portexpander

::: steckbrief
- **Auswahl in Machinula** I2C → Ampel über I2C-Portexpander (I2C)
- **Schwierigkeit** ●●●○○
- **Das lernst du**
  - den I²C-Bus erklären (Adresse, ACK, Start, Stopp)
  - mit `Wire` schreiben und lesen
  - mit invertierter Logik umgehen
- **Das solltest du vorher können** Ampel, Meldeleuchten (Bitmuster)
:::

### Worum geht es?

An der Einfahrt einer Lagerhalle steht eine Ampel. Sie ist weit vom Controller entfernt und soll über nur zwei Leitungen gesteuert werden.

### Aufbau

Die Lampen hängen nicht am Controller, sondern an einem **Portexpander PCF8574**: P0 = rot, P1 = gelb, P2 = grün, P7 = Taster.

Der Baustein hat die **Adresse 0x20**.

Die LEDs liegen gegen **+3,3 V**. Deshalb leuchtet eine LED, wenn ihr Bit **0** ist – genau umgekehrt wie sonst!

![Aufbau der Lernsituation „Ampel über I2C-Portexpander“](../bilder/de/4.21-1.webp){w=98}

::: legende
1. **Die Ampel** an der Einfahrt.
2. **Taster „Einfahrt anfordern“**, angeschlossen an P7 des Bausteins.
3. **Die zwei Busleitungen** SDA (PB9) und SCL (PB8).
4. **Der Portexpander PCF8574** mit seinen acht Anschlüssen.
5. **Busmonitor:** die letzte Übertragung.
:::

### Ein- und Ausgänge

Tabelle: Busleitungen (Ampel über I2C-Portexpander)

| Pin | Arduino | Leitung | Pegel |
|---|---|---|---|
| **PB9** | D14 | SDA (Daten) – I2C1_SDA, Open-Drain, Pull-up auf dem Modul | beide Richtungen: Controller und Baustein ziehen nur nach LOW |
| **PB8** | D15 | SCL (Takt) – I2C1_SCL, Open-Drain, Pull-up auf dem Modul | Takt vom Controller (100 kHz mit `Wire.begin()`) |

Einen eigenen Eingangs-Pin gibt es nicht: Der Taster hängt am Baustein (P7) und wird über den Bus gelesen. SDA arbeitet deshalb in **beide** Richtungen.

### So funktioniert es

- Jede Übertragung beginnt mit **START**, dann kommt die Adresse des Bausteins und ob geschrieben oder gelesen wird.
- Der angesprochene Baustein antwortet mit **ACK** („verstanden“). Dann folgt das Datenbyte und zum Schluss **STOPP**.
- Meldet sich niemand, heißt das **NACK**. Dann stimmt meist die Adresse nicht.
- Nach dem Start dauert es im Simulator etwa 3 s, bis `Wire.begin()` fertig ist. Das ist normal.

Tabelle: Das Verhalten im Detail (Ampel über I2C-Portexpander)

| Bauteil | Genaues Verhalten |
|---|---|
| **PCF8574** | Portexpander mit 8 Anschlüssen P0 … P7 (Texas Instruments oder NXP), Adresse 0x20 (A2 = A1 = A0 an GND). Schreiben: Adresse, dann 1 Byte → die 8 Pins schalten (Bit 0 = P0). Lesen: Adresse mit Lesebit, dann 1 Byte → Pegel an P0 … P7. Mehr gibt es nicht – keine Register, keine Einrichtung. |
| **Anschluss** | P0 = LED rot, P1 = LED gelb, P2 = LED grün, jeweils mit Vorwiderstand an +3,3 V. Der PCF8574 kann nach GND viel Strom ziehen, nach + aber nur sehr wenig (Datenblatt: „quasi-bidirektional“). Darum leuchtet eine LED, wenn ihr Bit 0 ist. P7 = Taster „Einfahrt anfordern“ gegen GND. Damit man ihn lesen kann, muss P7 vorher auf 1 geschrieben werden. |
| **I2C** | Jede Übertragung beginnt mit START (SDA fällt, während SCL HIGH ist). Dann kommt die Adresse (7 Bit) und ein Bit für Schreiben (0) oder Lesen (1). Der angesprochene Baustein antwortet mit ACK (zieht SDA im 9. Takt auf LOW). Danach folgen Datenbytes mit je einem ACK. STOP (SDA steigt, während SCL HIGH ist) beendet die Übertragung. Meldet sich niemand (NACK), bricht der Controller ab; `Wire.endTransmission()` liefert dann einen Wert ≠ 0 (bei STM32duino 3). |
| **Hinweis** | `Wire.begin()` rechnet beim Start einmal die passende Takteinstellung aus (STM32duino probiert dazu viele Möglichkeiten durch). Auf dem echten Board dauert das etwa 0,2 s, im Simulator etwa 3 s – erst danach beginnt das Programm. |
| **Datenblatt** | Texas Instruments „PCF8574 Remote 8-Bit I/O Expander for I2C Bus“: Adressierung (Address Reference), Schreib- und Lesezyklus (Write/Read Mode) und „Quasi-Bidirectional I/Os“. Download auf ti.com (Suche „PCF8574“). |

Tabelle: Ampelzustände (LED leuchtet bei 0)

| Zustand | Byte (P7 … P0) | Hex |
|---|---|---|
| **rot** | 1111 1110 | 0xFE |
| **rot + gelb** | 1111 1100 | 0xFC |
| **grün** | 1111 1011 | 0xFB |
| **gelb** | 1111 1101 | 0xFD |
| **alles aus** | 1111 1111 | 0xFF |

### So bedienst du die Anlage

- Taster „Einfahrt anfordern“ mit der Maus drücken.
- „Nach jedem Telegramm anhalten“ stoppt nach jedem STOPP.

### Deine Aufgabe

Die Ampel zeigt Rot. Wird „Einfahrt anfordern“ gedrückt, läuft einmal ab: Rot + Gelb 1 s → Grün 3 s → Gelb 1 s → Rot.

**In Stufen:**

1. Sende ein Byte, sodass Rot leuchtet.
2. Ampelzyklus: Rot 3 s → Rot + Gelb 1 s → Grün 3 s → Gelb 1 s.
3. Nur auf Tastendruck (P7 lesen).
4. ★ Probiere die falsche Adresse 0x21 aus. Was liefert `Wire.endTransmission()`? Suche das NACK im Busmonitor.

::: tipp Tipps

- Schreiben: `Wire.beginTransmission(adresse)`, `Wire.write(wert)`, `Wire.endTransmission()`.
- Lesen: `Wire.requestFrom(adresse, 1)`, dann `Wire.read()`.
- P7 muss immer auf 1 geschrieben werden, sonst lässt sich der Taster nicht lesen.
- P7 ist das höchste Bit und zählt 128. Gedrückt (P7 = 0) heißt also: Der gelesene Wert ist **kleiner als 128**.

:::

### So sieht es unter Signale aus

![Eine Übertragung im Zeitfenster 200 µs, mit „Bytes anzeigen“: START, Adresse 0x20, ACK, Datenbyte 0xFB (Grün), ACK, STOPP.](../bilder/de/4.21-2.webp){w=98}

::: pruefen Fertig? Prüfe dein Programm

- Nach dem Start leuchtet nur Rot.
- Ein Druck auf den Taster löst genau einen Zyklus aus.
- Im Busmonitor sind alle Übertragungen mit ACK bestätigt.

:::

::: loesung Musterlösung

**So funktioniert die Lösung**

`schreibe()` kapselt die drei `Wire`-Aufrufe. Alle Farbwerte haben Bit 7 = 1, damit P7 als Eingang lesbar bleibt. `istGedrueckt()` liest ein Byte. Ist P7 = 0, ist der Wert kleiner als 128 – ganz ohne Maske.

Stufe 4: `int fehler = Wire.endTransmission();` ausgeben (0 = in Ordnung).

**Typische Fehler und Hinweise**

- Logik nicht invertiert: Es leuchten genau die falschen Lampen.
- Bit 7 auf 0 geschrieben: Der Taster gilt dauernd als gedrückt.
- Adresse 0x40 statt 0x20 (das ist die Adresse einschließlich Schreibbit).

**Themen:** I²C, PCF8574 · **Quelltext:** Anhang D.21

:::
