# Anhang D Musterlösungen (Quelltexte)

Alle Musterlösungen wurden mit PlatformIO gebaut (STM32duino 3.x) und in Machinula geprüft. Sie kommen mit den Grundbefehlen aus Anhang B aus; `millis()` und fertige Bibliotheken wie `Keypad.h` werden nicht gebraucht.

- `#include <Arduino.h>` braucht nur PlatformIO.
- Hinter der **Musterlösung** in Machinula (Menü Eigenes Programm ▾) laufen teilweise ältere Fassungen. Sie verhalten sich gleich, benutzen aber manchmal andere Befehle (zum Beispiel millis() oder Keypad.h).

## D.1 Blinkly

```cpp
// MUSTERLÖSUNG: Blinkly
// Aufgabe: Die grüne LED LD4 blinkt: 0,5 s an, 0,5 s aus.
#include <Arduino.h>

const int P_LED = PA5;       // D13, LED LD4 (HIGH = an)

void setup() {
  pinMode(P_LED, OUTPUT);
}

void loop() {
  digitalWrite(P_LED, HIGH);   // LED an
  delay(500);
  digitalWrite(P_LED, LOW);    // LED aus
  delay(500);
}
```

## D.2 Ampel

```cpp
// MUSTERLÖSUNG: Ampel
// Aufgabe: Rot (5 s) → Rot + Gelb (2 s) → Grün (5 s) → Gelb (1 s) → wieder Rot.
#include <Arduino.h>

const int P_ROT   = PA11;
const int P_GELB  = PA1;     // A1
const int P_GRUEN = PA6;     // D12

// Lampen setzen und die Phase eine Zeit lang halten
void zeigePhase(int rot, int gelb, int gruen, int dauer) {
  digitalWrite(P_ROT, rot);
  digitalWrite(P_GELB, gelb);
  digitalWrite(P_GRUEN, gruen);
  delay(dauer);
}

void setup() {
  pinMode(P_ROT, OUTPUT);
  pinMode(P_GELB, OUTPUT);
  pinMode(P_GRUEN, OUTPUT);
}

void loop() {
  zeigePhase(HIGH, LOW,  LOW,  5000);   // Rot
  zeigePhase(HIGH, HIGH, LOW,  2000);   // Rot + Gelb
  zeigePhase(LOW,  LOW,  HIGH, 5000);   // Grün
  zeigePhase(LOW,  HIGH, LOW,  1000);   // Gelb
}
```

## D.3 Ampel mit Kontaktschleife

```cpp
// MUSTERLÖSUNG: Ampel mit Kontaktschleife
// Aufgabe: Ein Auto auf der Schleife startet genau einen Ampelzyklus.
#include <Arduino.h>

const int P_ROT      = PA11;
const int P_GELB     = PA1;    // A1
const int P_GRUEN    = PA6;    // D12
const int P_SCHLEIFE = PA7;    // D11, HIGH = Auto steht auf der Schleife

void zeigePhase(int rot, int gelb, int gruen, int dauer) {
  digitalWrite(P_ROT, rot);
  digitalWrite(P_GELB, gelb);
  digitalWrite(P_GRUEN, gruen);
  delay(dauer);
}

void setup() {
  pinMode(P_SCHLEIFE, INPUT_PULLDOWN);   // ohne Auto sicher LOW
  pinMode(P_ROT, OUTPUT);
  pinMode(P_GELB, OUTPUT);
  pinMode(P_GRUEN, OUTPUT);
  zeigePhase(HIGH, LOW, LOW, 0);         // Ruhezustand: Rot
}

void loop() {
  // 1. Warten, bis ein Auto auf die Schleife fährt
  while (digitalRead(P_SCHLEIFE) == LOW) {
    delay(10);
  }
  // 2. Ein Zyklus
  zeigePhase(HIGH, LOW,  LOW,  5000);    // Rot
  zeigePhase(HIGH, HIGH, LOW,  2000);    // Rot + Gelb
  zeigePhase(LOW,  LOW,  HIGH, 5000);    // Grün
  zeigePhase(LOW,  HIGH, LOW,  1000);    // Gelb
  zeigePhase(HIGH, LOW,  LOW,  0);       // wieder Rot
  // 3. Erst weiter, wenn das Auto die Schleife verlassen hat
  while (digitalRead(P_SCHLEIFE) == HIGH) {
    delay(10);
  }
}
```

## D.4 Ampel mit Kontaktschleife und 7-Segment-Anzeige

```cpp
// MUSTERLÖSUNG: Ampel mit Kontaktschleife und 7-Segment-Anzeige
// Aufgabe: Wie „Ampel mit Kontaktschleife“, dazu zeigt die Anzeige die Restzeit der Phase. Ohne Auto: Minus-Zeichen.
#include <Arduino.h>

const int P_ROT      = PA11;
const int P_GELB     = PA1;    // A1
const int P_GRUEN    = PA6;    // D12
const int P_SCHLEIFE = PA7;    // D11, HIGH = Auto steht auf der Schleife

// Segmentmuster 0…9: PB0 = a, PB1 = b, … PB6 = g (HIGH = Segment an)
unsigned char ziffern[10] = {0x3F, 0x06, 0x5B, 0x4F, 0x66,
                             0x6D, 0x7D, 0x07, 0x7F, 0x6F};
const int MINUS = 0x40;        // nur Segment g

void setzeAmpel(int rot, int gelb, int gruen) {
  digitalWrite(P_ROT, rot);
  digitalWrite(P_GELB, gelb);
  digitalWrite(P_GRUEN, gruen);
}

// Lampen setzen, dann die Sekunden herunterzählen (z. B. 5, 4, 3, 2, 1)
void zeigePhase(int rot, int gelb, int gruen, int sekunden) {
  setzeAmpel(rot, gelb, gruen);
  for (int s = sekunden; s >= 1; s--) {
    GPIOB->ODR = ziffern[s];
    delay(1000);
  }
}

void setup() {
  __HAL_RCC_GPIOB_CLK_ENABLE();          // Takt für Port B einschalten
  GPIOB->MODER = 0x1555;                 // PB0…PB6 als Ausgänge
  pinMode(P_SCHLEIFE, INPUT_PULLDOWN);   // ohne Auto sicher LOW
  pinMode(P_ROT, OUTPUT);
  pinMode(P_GELB, OUTPUT);
  pinMode(P_GRUEN, OUTPUT);
  setzeAmpel(HIGH, LOW, LOW);            // Ruhezustand: Rot
  GPIOB->ODR = MINUS;
}

void loop() {
  // 1. Warten, bis ein Auto auf die Schleife fährt
  while (digitalRead(P_SCHLEIFE) == LOW) {
    delay(10);
  }
  // 2. Ein Zyklus mit Restzeit-Anzeige
  zeigePhase(HIGH, LOW,  LOW,  5);       // Rot
  zeigePhase(HIGH, HIGH, LOW,  2);       // Rot + Gelb
  zeigePhase(LOW,  LOW,  HIGH, 5);       // Grün
  zeigePhase(LOW,  HIGH, LOW,  1);       // Gelb
  setzeAmpel(HIGH, LOW, LOW);            // wieder Rot
  GPIOB->ODR = MINUS;
  // 3. Erst weiter, wenn das Auto die Schleife verlassen hat
  while (digitalRead(P_SCHLEIFE) == HIGH) {
    delay(10);
  }
}
```

## D.5 Besucherzähler mit Taster

```cpp
// MUSTERLÖSUNG: Besucherzähler mit Taster (Prellen)
// Aufgabe: Jeder Druck zählt genau einen Besucher. Entprellt wird mit externem Interrupt und einem Timer als Stoppuhr.
#include <Arduino.h>

const int P_TASTER = PA7;      // D11, gegen GND: gedrückt = LOW
const int P_RESET  = PA0;      // A0,  gegen GND: gedrückt = LOW
const int P_FREI   = PA6;      // D12, Lampe grün
const int P_VOLL   = PA11;     // Lampe rot
const int MAX_BESUCHER = 9;
const int SPERRZEIT = 30;      // ms, muss länger sein als das Prellen

// Segmentmuster 0…9: PB0 = a, … PB6 = g
unsigned char ziffern[10] = {0x3F, 0x06, 0x5B, 0x4F, 0x66,
                             0x6D, 0x7D, 0x07, 0x7F, 0x6F};

volatile int besucher = 0;     // volatile: wird in der ISR geändert

static HardwareTimer stoppuhr = HardwareTimer(TIM3);   // zählt Millisekunden

// Läuft bei JEDER Flanke an PA7, denn der Taster prellt beim Drücken und beim Loslassen.
// Gezählt wird nur, wenn der Taster gedrückt ist UND davor mindestens 30 ms Ruhe war.
void isr_Taster() {
  if (digitalRead(P_TASTER) == LOW && stoppuhr.getCount() >= SPERRZEIT) {
    if (besucher < MAX_BESUCHER) {
      besucher++;
    }
  }
  stoppuhr.setCount(0);        // Stoppuhr bei jeder Flanke neu starten
}

void zeigeAnzahl() {
  GPIOB->ODR = ziffern[besucher];
  if (besucher < MAX_BESUCHER) {
    digitalWrite(P_FREI, HIGH);
    digitalWrite(P_VOLL, LOW);
  } else {
    digitalWrite(P_FREI, LOW);
    digitalWrite(P_VOLL, HIGH);
  }
}

void setup() {
  __HAL_RCC_GPIOB_CLK_ENABLE();      // Takt für Port B einschalten
  GPIOB->MODER = 0x1555;             // PB0…PB6 als Ausgänge
  pinMode(P_TASTER, INPUT_PULLUP);
  pinMode(P_RESET, INPUT_PULLUP);
  pinMode(P_FREI, OUTPUT);
  pinMode(P_VOLL, OUTPUT);
  stoppuhr.setPrescaleFactor(48000); // 48 MHz / 48000 = 1 kHz → 1 Schritt = 1 ms
  stoppuhr.setOverflow(65536);       // volle 16 Bit
  stoppuhr.resume();
  attachInterrupt(digitalPinToInterrupt(P_TASTER), isr_Taster, CHANGE);
}

void loop() {
  if (digitalRead(P_RESET) == LOW) { // Prellen schadet hier nicht
    besucher = 0;
  }
  zeigeAnzahl();
  delay(10);
}
```

## D.6 Schrittmotor mit H-Brücke

```cpp
// MUSTERLÖSUNG: Schrittmotor mit H-Brücke
// Aufgabe: 6 Vollschritte vorwärts, 6 rückwärts (je 300 ms), Schrittzähler auf der Konsole.
#include <Arduino.h>

const int P_IN1 = D3;    // PB3  H-Brücke A → Spule A
const int P_IN2 = D5;    // PB4
const int P_IN3 = D6;    // PB5  H-Brücke B → Spule B
const int P_IN4 = D10;   // PB0

int nummer = 0;          // aktuelle Stellung in der Folge (0…3)
int zaehler = 0;         // vorwärts +1, rückwärts −1

void setzeSpulen(int a1, int a2, int b1, int b2) {
  digitalWrite(P_IN1, a1);
  digitalWrite(P_IN2, a2);
  digitalWrite(P_IN3, b1);
  digitalWrite(P_IN4, b2);
}

void macheSchritt(int n) {
  switch (n) {
    case 0: setzeSpulen(HIGH, LOW, LOW, LOW); break;   // A+
    case 1: setzeSpulen(LOW, LOW, HIGH, LOW); break;   // B+
    case 2: setzeSpulen(LOW, HIGH, LOW, LOW); break;   // A−
    case 3: setzeSpulen(LOW, LOW, LOW, HIGH); break;   // B−
  }
}

void setup() {
  Serial.begin(9600);
  pinMode(P_IN1, OUTPUT);
  pinMode(P_IN2, OUTPUT);
  pinMode(P_IN3, OUTPUT);
  pinMode(P_IN4, OUTPUT);
}

void loop() {
  for (int i = 0; i < 6; i++) {        // vorwärts
    nummer = (nummer + 1) % 4;
    macheSchritt(nummer);
    zaehler++;
    Serial.print("vor: ");
    Serial.println(zaehler);
    delay(300);
  }
  for (int i = 0; i < 6; i++) {        // rückwärts: +3 entspricht −1
    nummer = (nummer + 3) % 4;
    macheSchritt(nummer);
    zaehler--;
    Serial.print("zurueck: ");
    Serial.println(zaehler);
    delay(300);
  }
  delay(1000);
}
```

## D.7 Codeschloss mit Matrixtastatur

```cpp
// MUSTERLÖSUNG: Codeschloss mit Matrixtastatur
// Aufgabe: Code „1234“, mit # bestätigen, * löscht. Richtig: grüne LED + Tür 3 s. Falsch: rote LED 1 s.
#include <Arduino.h>

const int P_GRUEN = D10;       // PB0
const int P_ROT   = D11;       // PA7
const int P_TUER  = D12;       // PA6

int zeilen[4]  = {D9, D8, D7, D6};   // R1…R4: PC7, PA9, PA15, PB5
int spalten[4] = {D5, D4, D3, D2};   // C1…C4: PB4, PB10, PB3, PA10

// Tasten zeilenweise: Index = Zeile · 4 + Spalte
char tasten[16] = {'1', '2', '3', 'A',
                   '4', '5', '6', 'B',
                   '7', '8', '9', 'C',
                   '*', '0', '#', 'D'};

String eingabe = "";
char letzteTaste = 0;

// Liefert die gerade gedrückte Taste oder 0
char leseTaste() {
  char gefunden = 0;
  for (int s = 0; s < 4; s++) {
    pinMode(spalten[s], OUTPUT);           // diese Spalte auf LOW legen
    digitalWrite(spalten[s], LOW);
    for (int z = 0; z < 4; z++) {
      if (digitalRead(zeilen[z]) == LOW) { // Zeile liest LOW → Taste gedrückt
        gefunden = tasten[z * 4 + s];
      }
    }
    pinMode(spalten[s], INPUT);            // Spalte wieder freigeben
  }
  return gefunden;
}

void pruefeCode() {
  if (eingabe.equals("1234")) {
    Serial.println("Code richtig - Tuer auf");
    digitalWrite(P_GRUEN, HIGH);
    digitalWrite(P_TUER, HIGH);
    delay(3000);
    digitalWrite(P_GRUEN, LOW);
    digitalWrite(P_TUER, LOW);
  } else {
    Serial.println("Code falsch");
    digitalWrite(P_ROT, HIGH);
    delay(1000);
    digitalWrite(P_ROT, LOW);
  }
  eingabe = "";
}

void setup() {
  Serial.begin(9600);
  pinMode(P_GRUEN, OUTPUT);
  pinMode(P_ROT, OUTPUT);
  pinMode(P_TUER, OUTPUT);
  for (int i = 0; i < 4; i++) {
    pinMode(zeilen[i], INPUT_PULLUP);
    pinMode(spalten[i], INPUT);
  }
}

void loop() {
  char taste = leseTaste();
  if (taste != 0 && taste != letzteTaste) {   // nur beim Drücken, nicht dauernd
    if (taste == '*') {
      eingabe = "";
      Serial.println("geloescht");
    } else if (taste == '#') {
      pruefeCode();
    } else if (eingabe.length() < 6) {
      eingabe.concat(taste);
      Serial.print("*");                      // Ziffern nicht anzeigen
    }
  }
  letzteTaste = taste;
  delay(20);                                  // Abtastzeit, entprellt zugleich
}
```

## D.8 Bahnübergang mit Zug

```cpp
// MUSTERLÖSUNG: Bahnübergang mit Zug
// Aufgabe: Wechselblinken mit Timer, Vorwarnzeit 3 s, dann Schranke senken; Lampen erst aus, wenn die Schranke wieder ganz oben ist.
#include <Arduino.h>

const int P_LAMPE_LINKS  = PA1;    // A1
const int P_LAMPE_RECHTS = PA6;    // D12
const int P_SCHRANKE     = PA11;   // HIGH = senken, LOW = heben
const int P_KONTAKT_EIN  = PA7;    // D11, HIGH = Zug über Kontakt E
const int P_KONTAKT_AUS  = PA0;    // A0,  HIGH = Zug über Kontakt A
const int P_UNTEN        = PA4;    // A2,  HIGH = Schranke ganz unten
const int P_OBEN         = PB1;    // A3,  HIGH = Schranke ganz oben

static HardwareTimer blinkTimer = HardwareTimer(TIM3);

volatile bool halbeSekunde = false;   // setzt die ISR, wertet loop() aus
bool blinken = false;                 // blinkt das Licht gerade?
bool linksAn = false;                 // welche Lampe ist an?
bool warteAufOben = false;            // Lampen erst aus, wenn Schranke oben
int ueberlaeufe = 0;                  // zählt die halben Sekunden (6 = 3 s)
int altEin = LOW;                     // vorige Pegel für die Flankenerkennung
int altAus = LOW;

void isr_HalbeSekunde() {
  halbeSekunde = true;
}

void schreibeLampen() {
  if (linksAn == true) {
    digitalWrite(P_LAMPE_LINKS, HIGH);
    digitalWrite(P_LAMPE_RECHTS, LOW);
  } else {
    digitalWrite(P_LAMPE_LINKS, LOW);
    digitalWrite(P_LAMPE_RECHTS, HIGH);
  }
}

void starteBlinken() {
  blinkTimer.setCount(0);             // erste Hellphase dauert volle 0,5 s
  halbeSekunde = false;
  ueberlaeufe = 0;
  linksAn = true;
  blinken = true;
  schreibeLampen();
}

void beendeBlinken() {
  blinken = false;
  digitalWrite(P_LAMPE_LINKS, LOW);
  digitalWrite(P_LAMPE_RECHTS, LOW);
}

void setup() {
  pinMode(P_LAMPE_LINKS, OUTPUT);
  pinMode(P_LAMPE_RECHTS, OUTPUT);
  pinMode(P_SCHRANKE, OUTPUT);
  pinMode(P_KONTAKT_EIN, INPUT);      // die Anlage treibt HIGH und LOW selbst
  pinMode(P_KONTAKT_AUS, INPUT);
  pinMode(P_UNTEN, INPUT);
  pinMode(P_OBEN, INPUT);
  digitalWrite(P_SCHRANKE, LOW);
  beendeBlinken();

  blinkTimer.setPrescaleFactor(48000);   // 48 MHz / 48000 = 1 kHz → 1 ms
  blinkTimer.setOverflow(500);           // 500 ms
  blinkTimer.attachInterrupt(isr_HalbeSekunde);
  blinkTimer.resume();
}

void loop() {
  int ein = digitalRead(P_KONTAKT_EIN);
  int aus = digitalRead(P_KONTAKT_AUS);

  if (altEin == LOW && ein == HIGH) {    // steigende Flanke: Zug kommt
    starteBlinken();
  }
  if (altAus == HIGH && aus == LOW) {    // FALLENDE Flanke: Zugende ist vorbei
    digitalWrite(P_SCHRANKE, LOW);       // heben, Lampen blinken weiter
    warteAufOben = true;
  }
  altEin = ein;
  altAus = aus;

  if (warteAufOben == true && digitalRead(P_OBEN) == HIGH) {
    warteAufOben = false;
    beendeBlinken();
  }

  if (halbeSekunde == true) {            // alle 0,5 s
    halbeSekunde = false;
    if (blinken == true) {
      linksAn = !linksAn;
      schreibeLampen();
      ueberlaeufe++;
      if (ueberlaeufe == 6) {            // 6 · 0,5 s = 3 s Vorwarnzeit
        digitalWrite(P_SCHRANKE, HIGH);  // senken
      }
    }
  }
}
```

## D.9 Drehzahlmessung mit Capture-Compare

```cpp
// MUSTERLÖSUNG: Drehzahlmessung mit Capture-Compare
// Aufgabe: Drehzahl der Scheibe (1 Impuls je Umdrehung) messen und in 1/min ausgeben.
#include <Arduino.h>

const int P_LICHTSCHRANKE = PB4;       // D5, TIM3 Kanal 1

static HardwareTimer messTimer = HardwareTimer(TIM3);

volatile uint16_t captureAlt = 0;      // volatile: wird in der ISR geändert
volatile uint16_t delta = 0;           // Zählschritte für eine Umdrehung

void isr_Drehzahl() {                  // steigende Flanke: Loch kommt
  uint16_t captureNeu = messTimer.getCaptureCompare(1);
  delta = captureNeu - captureAlt;     // uint16_t: stimmt auch bei einem Überlauf
  captureAlt = captureNeu;
}

void setup() {
  Serial.begin(9600);
  messTimer.setPrescaleFactor(4800);   // 48 MHz / 4800 = 10 kHz → 0,1 ms
  messTimer.setOverflow(65536);        // volle 16 Bit
  messTimer.setMode(1, TIMER_INPUT_CAPTURE_RISING, P_LICHTSCHRANKE);
  messTimer.attachInterrupt(1, isr_Drehzahl);
  messTimer.resume();
}

void loop() {
  long schritte = delta;               // Wert einmal lesen, dann damit rechnen
  Serial.print("Delta = ");
  Serial.print(schritte);
  if (schritte > 0) {
    Serial.print("  n = ");
    Serial.print(600000 / schritte);   // 60 s / (Delta · 0,1 ms) = 600000 / Delta
    Serial.println(" 1/min");
  } else {
    Serial.println("  (noch keine Messung)");
  }
  delay(500);
}
```

## D.10 Flaschen-Förderband mit Zähler

```cpp
// MUSTERLÖSUNG: Flaschen-Förderband mit Zähler
// Aufgabe: START startet das Band, die Lichtschranke zählt, bei der Sollmenge hält das Band an und die Warnleuchte blinkt (2 Hz). TIM3 misst die Drehzahl der Walze.
#include <Arduino.h>

const int P_START         = PA10;  // D2,  Taster gegen GND, prellt
const int P_LICHTSCHRANKE = PA4;   // A2,  low-aktiv, prellfrei
const int P_DREHGEBER     = PA6;   // D12, 20 Impulse je Umdrehung, TIM3 Kanal 1
const int P_MOTOR         = PA9;   // D8,  HIGH = Band läuft
const int P_WARN          = PA15;  // D7,  Warnleuchte

volatile int  flaschenAnzahl = 0;
volatile int  sollmenge = 0;
volatile bool startAnforderung = false;
volatile uint16_t captureAlt = 0;
volatile uint16_t periodeUs = 0;       // Periodendauer des Drehgebers in µs

// Segmentmuster 0…9: PB0 = a, … PB6 = g
unsigned char ziffern[10] = {0x3F, 0x06, 0x5B, 0x4F, 0x66,
                             0x6D, 0x7D, 0x07, 0x7F, 0x6F};

static HardwareTimer timerBlink   = HardwareTimer(TIM14);
static HardwareTimer timerCapture = HardwareTimer(TIM3);
static HardwareTimer stoppuhr     = HardwareTimer(TIM16);  // ms, zum Entprellen

void initIO() {
  pinMode(P_START, INPUT_PULLUP);
  pinMode(P_LICHTSCHRANKE, INPUT_PULLUP);
  pinMode(PD0, INPUT_PULLDOWN);        // DIP-Schalter gegen 3,3 V
  pinMode(PD1, INPUT_PULLDOWN);
  pinMode(PD2, INPUT_PULLDOWN);
  pinMode(PD3, INPUT_PULLDOWN);
  pinMode(P_MOTOR, OUTPUT);
  pinMode(P_WARN, OUTPUT);
  digitalWrite(P_MOTOR, LOW);
  digitalWrite(P_WARN, LOW);
  __HAL_RCC_GPIOB_CLK_ENABLE();        // Takt für Port B
  GPIOB->MODER = 0x1555;               // PB0…PB6 als Ausgänge
}

// Jede Flanke startet die Stoppuhr neu. Gültig ist nur: gedrückt nach 30 ms Ruhe.
void isr_Start() {
  if (digitalRead(P_START) == LOW && stoppuhr.getCount() >= 30) {
    startAnforderung = true;
  }
  stoppuhr.setCount(0);
}

void isr_Flasche() {
  flaschenAnzahl++;
  if (flaschenAnzahl >= sollmenge) {
    digitalWrite(P_MOTOR, LOW);        // sofort anhalten
    timerBlink.resume();               // Kiste voll: Warnleuchte blinkt
  }
}

void isr_Blink() {
  digitalWrite(P_WARN, !digitalRead(P_WARN));
}

void isr_Capture() {
  uint16_t captureNeu = timerCapture.getCaptureCompare(1);
  periodeUs = captureNeu - captureAlt;
  captureAlt = captureNeu;
}

void initTimer() {
  timerBlink.setPrescaleFactor(48000);   // 1 ms
  timerBlink.setOverflow(250);           // alle 250 ms umschalten → 2 Hz
  timerBlink.attachInterrupt(isr_Blink);

  timerCapture.setPrescaleFactor(48);    // 48 MHz / 48 = 1 MHz → 1 µs
  timerCapture.setOverflow(65536);       // volle 16 Bit
  timerCapture.setMode(1, TIMER_INPUT_CAPTURE_RISING, P_DREHGEBER);
  timerCapture.attachInterrupt(1, isr_Capture);
  timerCapture.resume();

  stoppuhr.setPrescaleFactor(48000);     // 1 ms
  stoppuhr.setOverflow(65536);
  stoppuhr.resume();
}

void setup() {
  Serial.begin(9600);
  initIO();
  initTimer();
  attachInterrupt(digitalPinToInterrupt(P_START), isr_Start, CHANGE);
  attachInterrupt(digitalPinToInterrupt(P_LICHTSCHRANKE), isr_Flasche, FALLING);
}

int durchlaeufe = 0;

void loop() {
  if (startAnforderung == true) {
    startAnforderung = false;
    timerBlink.pause();
    digitalWrite(P_WARN, LOW);
    flaschenAnzahl = 0;
    sollmenge = GPIOD->IDR;              // DIP-Schalter an PD0…PD3
    digitalWrite(P_MOTOR, HIGH);
  }
  if (flaschenAnzahl <= 9) {
    GPIOB->ODR = ziffern[flaschenAnzahl];
  }

  durchlaeufe++;                         // Ausgabe etwa jede Sekunde (100 · 10 ms)
  if (durchlaeufe >= 100) {
    durchlaeufe = 0;
    long periode = periodeUs;
    Serial.print("Flaschen ");
    Serial.print(flaschenAnzahl);
    Serial.print(" von ");
    Serial.print(sollmenge);
    if (periode > 0) {
      Serial.print(", n = ");
      Serial.print(60000000 / (periode * 20));   // n = 60 s / (20 · T)
      Serial.print(" 1/min");
    }
    Serial.println("");
  }
  delay(10);
}
```

## D.11 Markise mit Windwächter

```cpp
// MUSTERLÖSUNG: Markise mit Windwächter
// Entprellen: CHANGE, jede Flanke startet 30 ms neu; ein Druck zählt nur bei LOW nach 30 ms Ruhe
// (sonst stoppt das Prellen beim Loslassen den Motor wieder).

// ---------- Pins und Konstanten (gegeben) ----------
const int P_TASTER    = PA10;  // D2
const int P_ENDLAGE   = PA4;   // A2, ENDSCHALTER
const int P_WIND      = PC7;   // D9, ANEMOMETER (TIM3_CH2)
const int P_AUSFAHREN = PA9;   // D8
const int P_EINFAHREN = PA1;   // A1
const int P_WARN      = PA15;  // D7
#define STOPP     0
#define AUSFAHREN 1
#define EINFAHREN 2

// ---------- globale Variablen und Objekte (gegeben) ----------
volatile bool          tasterAnforderung = false;
volatile unsigned long letzterDruck = 0;     // Zeitpunkt in ms
volatile bool          motorLaeuft = false;
volatile uint8_t       letzteRichtung = EINFAHREN;
bool                   sturm = false;        // Sturmbetrieb aktiv
volatile uint16_t      captureAlt = 0;       // letzter Capture-Wert
volatile uint16_t      periodeTicks = 0;     // Periodendauer in Zähltakten

// Segmentmuster 0…9: PB0 = a, PB1 = b, … PB6 = g
unsigned int zahlen[] = {0x3F, 0x06, 0x5B, 0x4F, 0x66,
                         0x6D, 0x7D, 0x07, 0x7F, 0x6F};

static HardwareTimer timerBlink = HardwareTimer(TIM14);
static HardwareTimer timerWind  = HardwareTimer(TIM3);

void isr_Wind(void) {                 // Capture-ISR (gegeben)
  uint16_t neu = timerWind.getCaptureCompare(2);
  periodeTicks = neu - captureAlt;
  captureAlt = neu;
}


// ---------- Operationen der Aufgaben ----------
// ---------- 1.1 ----------
void initIO(void) {
  pinMode(P_TASTER,  INPUT_PULLUP);   // Taster gegen GND
  pinMode(P_ENDLAGE, INPUT);          // Gegentakt-Ausgang, kein Pull-Widerstand nötig
  pinMode(PD0, INPUT_PULLUP);         // DIP-Schalter gegen GND (ON = 0)
  pinMode(PD1, INPUT_PULLUP);
  pinMode(PD2, INPUT_PULLUP);
  pinMode(PD3, INPUT_PULLUP);
  pinMode(P_AUSFAHREN, OUTPUT);
  pinMode(P_EINFAHREN, OUTPUT);
  pinMode(P_WARN,      OUTPUT);
  digitalWrite(P_AUSFAHREN, LOW);
  digitalWrite(P_EINFAHREN, LOW);
  digitalWrite(P_WARN,      LOW);

  __HAL_RCC_GPIOB_CLK_ENABLE();       // Takt Port B
  GPIOB->MODER = (GPIOB->MODER & ~0x00003FFF) | 0x00001555;   // PB0…PB6 = 01 (Ausgang)
}

// ---------- 1.2 ----------
void fahreMotor(uint8_t richtung) {
  digitalWrite(P_AUSFAHREN, LOW);     // erst beide aus – so sind nie beide gleichzeitig HIGH
  digitalWrite(P_EINFAHREN, LOW);
  if (richtung == AUSFAHREN) digitalWrite(P_AUSFAHREN, HIGH);
  else if (richtung == EINFAHREN) digitalWrite(P_EINFAHREN, HIGH);
}

// ---------- 2.1 ----------
void zeigeStufe(uint8_t stufe) {
  unsigned int muster;
  if (sturm == true) muster = 0x79;   // „E“: a, d, e, f, g
  else muster = zahlen[stufe];
  GPIOB->ODR = (GPIOB->ODR & ~0x7F) | muster;   // nur PB0…PB6 ändern
}

// ---------- 2.2 ----------
uint8_t leseGrenze(void) {
  unsigned int schalter = GPIOD->IDR;  // Port D einlesen
  return (~schalter) & 0x0F;           // gegen GND: ON = 0 → invertieren, nur PD0…PD3
}

// ---------- 4.1 (verbesserte Entprellung, siehe oben) ----------
void isr_Taster(void) {
  unsigned long jetzt = millis();
  if (digitalRead(P_TASTER) == LOW && jetzt - letzterDruck >= 30) {
    tasterAnforderung = true;          // gedrückt nach mindestens 30 ms Ruhe
  }
  letzterDruck = jetzt;                // jede Flanke startet die 30 ms neu
}

// ---------- 3.2 ----------
void isr_Endschalter(void) {
  fahreMotor(STOPP);
  motorLaeuft = false;
  timerBlink.pause();
  digitalWrite(P_WARN, LOW);
}

// ---------- 3.1 ----------
void initInterrupts(void) {
  attachInterrupt(digitalPinToInterrupt(P_TASTER),  isr_Taster,      CHANGE);   // jede Flanke (Entprellen)
  attachInterrupt(digitalPinToInterrupt(P_ENDLAGE), isr_Endschalter, RISING);   // HIGH = ganz eingefahren
}

// ---------- 5.2 ----------
void isr_Blink(void) {
  digitalWrite(P_WARN, !digitalRead(P_WARN));
}

// ---------- 5.1 / 5.2 ----------
void initBlinkTimer(void) {
  timerBlink.setPrescaleFactor(48000);  // 48 MHz / 48000 = 1 kHz → 1 ms
  timerBlink.setOverflow(100);          // alle 100 ms umschalten → Periode 200 ms = 5 Hz
  timerBlink.attachInterrupt(isr_Blink);
}

// ---------- 6.2 ----------
void initCapture(void) {
  timerWind.setPrescaleFactor(768);     // 48 MHz / 768 = 62,5 kHz → 16 µs je Zähltakt
  timerWind.setOverflow(65536);         // größter Wert: 16 Bit
  timerWind.setMode(2, TIMER_INPUT_CAPTURE_RISING, P_WIND);
  timerWind.attachInterrupt(2, isr_Wind);
  timerWind.resume();
}

// ---------- 6.4 ----------
// T = ticks · 16 µs,  f = 1 / T,  v = f · 2,4 km/h = 2,4 / (ticks · 0,000016 s) = 150000 / ticks km/h
// Windstufe = v / 10 = 15000 / ticks (höchstens 9)
uint8_t berechneStufe(uint16_t ticks) {
  if (ticks == 0) return 0;             // noch keine Messung
  unsigned long stufe = 15000UL / ticks;
  if (stufe > 9) stufe = 9;
  return stufe;
}

void setup() {
  Serial.begin(9600);   // Konsolenfenster (für eigene Ausgaben)
  initIO();             // Aufgabe 1.1
  initInterrupts();     // Aufgabe 3.1
  initBlinkTimer();     // Aufgabe 5.2
  initCapture();        // Aufgabe 6.2
}

void loop() {
  uint8_t stufe = berechneStufe(periodeTicks);   // Aufgabe 6.4
  if (stufe >= leseGrenze()) {                   // Aufgabe 2.2
    if (sturm == false) {                        // Sturmbetrieb beginnt
      sturm = true;
      if (digitalRead(P_ENDLAGE) == LOW) {       // noch nicht eingefahren
        fahreMotor(EINFAHREN);                   // Aufgabe 1.2
        letzteRichtung = EINFAHREN;
        motorLaeuft = true;
        timerBlink.resume();
      }
    }
  } else {
    sturm = false;
  }
  if (tasterAnforderung == true) {               // gesetzt in isr_Taster()
    tasterAnforderung = false;
    if (sturm == false) {                        // im Sturmbetrieb gesperrt
      if (motorLaeuft == true) {
        fahreMotor(STOPP);
        motorLaeuft = false;
      } else if (letzteRichtung == EINFAHREN) {
        fahreMotor(AUSFAHREN);
        letzteRichtung = AUSFAHREN;
        motorLaeuft = true;
      } else if (digitalRead(P_ENDLAGE) == LOW) {
        fahreMotor(EINFAHREN);
        letzteRichtung = EINFAHREN;
        motorLaeuft = true;
      }
    }
  }
  zeigeStufe(stufe);                             // Aufgabe 2.1
  delay(10);
}
```

## D.12 Servomotor

```cpp
// MUSTERLÖSUNG: Servomotor
// Aufgabe: Langsam schwenken: 0° → 180° → 0°, 1° alle 20 ms.
#include <Arduino.h>

const int P_SERVO = D9;        // PC7

// Periodendauer 20 ms, 16 Bit → 100 % = 65535
//   0° → 0,5 ms / 20 ms =  2,5 % → 65535 · 0,025 = 1638
// 180° → 2,5 ms / 20 ms = 12,5 % → 65535 · 0,125 = 8192
void stelleWinkel(int winkel) {
  int wert = map(winkel, 0, 180, 1638, 8192);
  analogWrite(P_SERVO, wert);
}

void setup() {
  analogWriteFrequency(50);    // 50 Hz → Periodendauer 20 ms
  analogWriteResolution(16);   // Werte 0 … 65535
}

void loop() {
  for (int winkel = 0; winkel <= 180; winkel++) {
    stelleWinkel(winkel);
    delay(20);
  }
  for (int winkel = 180; winkel >= 0; winkel--) {
    stelleWinkel(winkel);
    delay(20);
  }
}
```

## D.13 Schranke mit Servo

```cpp
// MUSTERLÖSUNG: Schranke mit Servo
// Aufgabe: Die Schranke ist 3 s oben und 3 s unten, immer im Wechsel.
#include <Arduino.h>

const int P_SERVO = D9;        // PC7
// Periodendauer 20 ms, 16 Bit → 100 % = 65535
const int OBEN  = 3277;        // 1,0 ms / 20 ms =  5 % → 65535 · 0,05
const int UNTEN = 6554;        // 2,0 ms / 20 ms = 10 % → 65535 · 0,10

void setup() {
  Serial.begin(9600);
  analogWriteFrequency(50);    // 50 Hz → Periodendauer 20 ms
  analogWriteResolution(16);   // Werte 0 … 65535
}

void loop() {
  Serial.println("Schranke hoch");
  analogWrite(P_SERVO, OBEN);
  delay(3000);
  Serial.println("Schranke runter");
  analogWrite(P_SERVO, UNTEN);
  delay(3000);
}
```

## D.14 Flaschen-Förderband

```cpp
// MUSTERLÖSUNG: Flaschen-Förderband (PWM)
// Aufgabe: Start → 30 %, Stop → 0 %, „schneller“ und „langsamer“ in Schritten von 10 %.
#include <Arduino.h>

const int P_MOTOR     = PB4;   // D5, PWM
const int P_LAMPE     = PA6;   // D12
const int P_START     = PA7;   // D11, alle Taster gegen GND: gedrückt = LOW
const int P_STOP      = PA0;   // A0
const int P_SCHNELLER = PA1;   // A1
const int P_LANGSAMER = PA4;   // A2

int soll = 0;                  // Tastgrad in %
int altStart = HIGH;           // vorige Pegel: ein Druck wirkt nur einmal
int altSchneller = HIGH;
int altLangsamer = HIGH;

void setup() {
  pinMode(P_LAMPE, OUTPUT);
  pinMode(P_START, INPUT_PULLUP);
  pinMode(P_STOP, INPUT_PULLUP);
  pinMode(P_SCHNELLER, INPUT_PULLUP);
  pinMode(P_LANGSAMER, INPUT_PULLUP);
  analogWriteFrequency(1000);  // 1 kHz
  analogWriteResolution(8);    // Werte 0 … 255
  analogWrite(P_MOTOR, 0);
}

void loop() {
  int start     = digitalRead(P_START);
  int schneller = digitalRead(P_SCHNELLER);
  int langsamer = digitalRead(P_LANGSAMER);

  if (altStart == HIGH && start == LOW && soll == 0) {
    soll = 30;
  }
  if (altSchneller == HIGH && schneller == LOW && soll > 0 && soll < 100) {
    soll += 10;
  }
  if (altLangsamer == HIGH && langsamer == LOW && soll > 10) {
    soll -= 10;
  }
  if (digitalRead(P_STOP) == LOW) {
    soll = 0;
  }
  altStart = start;
  altSchneller = schneller;
  altLangsamer = langsamer;

  analogWrite(P_MOTOR, map(soll, 0, 100, 0, 255));
  if (soll > 0) {
    digitalWrite(P_LAMPE, HIGH);
  } else {
    digitalWrite(P_LAMPE, LOW);
  }
  delay(10);
}
```

## D.15 Wassertank mit Füllstandssensor

```cpp
// MUSTERLÖSUNG: Wassertank mit Füllstandssensor
// Aufgabe: Pumpe an unter 40 %, aus über 60 % (Hysterese). Ausgabe alle 500 ms.
#include <Arduino.h>

const int P_SENSOR = A0;       // PA0, 0 V = leer, 3,3 V = voll
const int P_PUMPE  = D12;      // PA6, HIGH = Pumpe an

int durchlaeufe = 0;

void setup() {
  Serial.begin(9600);
  analogReadResolution(12);    // 12 Bit → 0 … 4095
  pinMode(P_PUMPE, OUTPUT);
  digitalWrite(P_PUMPE, LOW);
}

void loop() {
  int sensorValue = analogRead(P_SENSOR);
  float spannung = sensorValue * 3.3 / 4095;      // U_e = x · U_VCC / (2^n − 1)
  int prozent = map(sensorValue, 0, 4095, 0, 100);

  if (prozent < 40) {
    digitalWrite(P_PUMPE, HIGH);                  // untere Schwelle: an
  }
  if (prozent > 60) {
    digitalWrite(P_PUMPE, LOW);                   // obere Schwelle: aus
  }                                               // dazwischen: bleibt, wie sie ist

  durchlaeufe++;
  if (durchlaeufe >= 25) {                        // 25 · 20 ms = 500 ms
    durchlaeufe = 0;
    Serial.print("x = ");
    Serial.print(sensorValue);
    Serial.print("   U = ");
    Serial.print(spannung);
    Serial.print(" V   Fuellstand ");
    Serial.print(prozent);
    Serial.println(" %");
  }
  delay(20);                                      // alle 20 ms messen
}
```

## D.16 Dämmerungsschalter

```cpp
// MUSTERLÖSUNG: Dämmerungsschalter
// Aufgabe: Lampe an, wenn die Spannung unter 1,0 V liegt, sonst aus (Stufe 2, flackert in der Dämmerung).
#include <Arduino.h>

const int P_SENSOR = A0;       // PA0, 0 V = dunkel, 3,3 V = hell
const int P_LAMPE  = D12;      // PA6, HIGH = an
const int SCHWELLE = 1241;     // x = 1,0 V / 3,3 V · 4095

int durchlaeufe = 0;

void setup() {
  Serial.begin(9600);
  analogReadResolution(12);    // 12 Bit → 0 … 4095
  pinMode(P_LAMPE, OUTPUT);
}

void loop() {
  int sensorValue = analogRead(P_SENSOR);

  if (sensorValue < SCHWELLE) {
    digitalWrite(P_LAMPE, HIGH);   // dunkel → an
  } else {
    digitalWrite(P_LAMPE, LOW);    // hell → aus
  }

  durchlaeufe++;
  if (durchlaeufe >= 25) {         // 25 · 20 ms = 500 ms
    durchlaeufe = 0;
    Serial.print("x = ");
    Serial.print(sensorValue);
    Serial.print("   U = ");
    Serial.print(sensorValue * 3.3 / 4095);
    Serial.println(" V");
  }
  delay(20);                       // alle 20 ms messen
}
```

## D.17 Kinosaal mit dimmbarem Licht

```cpp
// MUSTERLÖSUNG: Kinosaal mit dimmbarem Licht
// Aufgabe: „Film ab“ dimmt das Saallicht weich auf dunkel, „Licht an“ weich auf hell.
#include <Arduino.h>

const int P_FILM  = D2;          // PA10, Taster „Film ab“
const int P_LICHT = D3;          // PB3, Taster „Licht an“
const int P_DAC   = D13;         // PA5, D/A-Wandler

int x = 4095;                    // Ausgabewert, 4095 = volle Helligkeit

// Weich auf den neuen Wert: 4095 / 15 = 273 Schritte zu je 20 ms
void dimmen(int ziel) {
  while (x != ziel) {
    if (x < ziel) x += 15;
    else          x -= 15;
    analogWrite(P_DAC, x);
    delay(20);
  }
}

void setup() {
  pinMode(P_FILM, INPUT_PULLUP);
  pinMode(P_LICHT, INPUT_PULLUP);
  analogWriteResolution(12);     // n = 12 Bit
  analogWrite(P_DAC, x);         // Licht an
}

void loop() {
  if (digitalRead(P_FILM) == LOW)  dimmen(0);
  if (digitalRead(P_LICHT) == LOW) dimmen(4095);
  delay(20);                     // Abtastzeit
}
```

## D.18 Zutritt mit RFID-Karte

```cpp
// MUSTERLÖSUNG: Zutritt mit RFID-Karte
// Aufgabe: Karte von Meister Huber: grüne LED + Tür 3 s. Andere Karte: rote LED 1 s.
#include <Arduino.h>

const int P_RX    = PB7;       // D0
const int P_TX    = PB6;       // D1
const int P_GRUEN = D10;       // PB0
const int P_ROT   = D11;       // PA7
const int P_TUER  = D12;       // PA6

Uart Serial1(P_RX, P_TX);

// Telegramm: STX (0x02), 10 Zeichen Nummer, 2 Zeichen Prüfsumme, CR, LF, ETX (0x03)
const int STX = 0x02;
const int ETX = 0x03;
String telegramm = "";

void pruefeKarte() {
  telegramm.remove(10);        // nur die ersten 10 Zeichen behalten
  Serial.print("Karte: ");
  Serial.println(telegramm);
  if (telegramm.equals("0A003F9C21")) {      // Meister Huber
    Serial.println("Zutritt erlaubt");
    digitalWrite(P_GRUEN, HIGH);
    digitalWrite(P_TUER, HIGH);
    delay(3000);
    digitalWrite(P_GRUEN, LOW);
    digitalWrite(P_TUER, LOW);
  } else {
    Serial.println("Zutritt verweigert");
    digitalWrite(P_ROT, HIGH);
    delay(1000);
    digitalWrite(P_ROT, LOW);
  }
}

void setup() {
  Serial.begin(9600);          // Konsole
  Serial1.begin(9600);         // RFID-Leser
  pinMode(P_GRUEN, OUTPUT);
  pinMode(P_ROT, OUTPUT);
  pinMode(P_TUER, OUTPUT);
}

void loop() {
  if (Serial1.available()) {
    char zeichen = Serial1.read();
    if (zeichen == STX) {          // Anfang: neu beginnen
      telegramm = "";
    } else if (zeichen == ETX) {   // Ende: auswerten
      pruefeKarte();
    } else {
      telegramm.concat(zeichen);   // Zeichen anhängen
    }
  } else {
    delay(10);
  }
}
```

## D.19 Wetterstation mit MQTT

```cpp
// MUSTERLÖSUNG: Wetterstation mit MQTT
// Aufgabe: Vier Messwerte per MQTT senden (QoS 1, Retain), Messintervall empfangen, Last Will und Sturmwarnung (Stufe 5).
#include <Arduino.h>

const int P_RX    = PB7;       // D0 ← TX des WLAN-Moduls
const int P_TX    = PB6;       // D1 → RX des WLAN-Moduls
const int P_TEMP  = A0;        // PA0,  TMP36: 0,5 V + 10 mV je °C
const int P_LICHT = A1;        // PA1,  0 … 3,3 V entspricht 0 … 100 %
const int P_WIND  = D9;        // PC7,  1 Impuls je Sekunde entspricht 2,4 km/h
const int P_REGEN = D2;        // PA10, 1 Impuls entspricht 0,2794 mm

Uart Serial1(P_RX, P_TX);
static HardwareTimer uhr = HardwareTimer(TIM3);

volatile int zehntel = 0;      // Uhr in 1/10 s; volatile: werden in den ISRs geändert
volatile int windImpulse = 0;
volatile int regenImpulse = 0;

int intervall = 10;            // Messintervall in s
bool sturmGemeldet = false;
String puffer = "";            // Zeichen der Zeile, die gerade ankommt

void isr_Uhr()     { zehntel++; }
void isr_Wind()    { windImpulse++; }
void isr_Regen()   { regenImpulse++; }

// ---------- Text ----------
// Zehntel als Text: 124 → "12.4", -35 → "-3.5"
String zehntelText(int wert) {
  String text = "";
  if (wert < 0) {
    text = "-";
    wert = -wert;
  }
  return text + String(wert / 10) + "." + String(wert % 10);
}

// ---------- WLAN-Modul ----------
// Liest die angekommenen Zeichen. Rückgabe: fertige Zeile oder "" (noch nichts da)
String leseZeile() {
  while (Serial1.available()) {
    char zeichen = Serial1.read();
    if (zeichen == '\n') {               // Zeilenende: Zeile ist fertig
      String zeile = puffer;
      puffer = "";
      return zeile;
    }
    if (zeichen != '\r') {
      puffer.concat(zeichen);
    }
  }
  return "";
}

// Nachricht vom Broker: +MQTTSUBRECV:0,"wetter/intervall",<Länge>,<Nachricht>
// Abonniert ist nur wetter/intervall → die Zahl hinter dem letzten Komma zählt.
void pruefeMeldung(String zeile) {
  if (zeile.startsWith("+MQTTSUBRECV")) {
    String zahl = "";
    for (int i = zeile.lastIndexOf(',') + 1; i < zeile.length(); i++) {
      zahl.concat(zeile.charAt(i));
    }
    int neu = zahl.toInt();
    if (neu >= 2 && neu <= 3600) {
      intervall = neu;
      Serial.print("Neues Messintervall: ");
      Serial.println(intervall);
    }
  }
}

// AT-Befehl senden und auf OK warten (höchstens 15 s). Rückgabe true = OK
bool sendeBefehl(String befehl) {
  Serial.println(befehl);                // erst die Konsole: Sie wartet bei vollem Puffer
  Serial1.println(befehl);               // println sendet CR LF am Ende
  for (int ms = 0; ms < 15000; ms++) {
    String zeile = leseZeile();
    if (zeile.equals("OK")) {
      return true;
    }
    if (zeile.equals("ERROR")) {
      Serial.println("  -> ERROR");
      return false;
    }
    pruefeMeldung(zeile);
    delay(1);
  }
  Serial.println("  -> keine Antwort");
  return false;
}

// AT+MQTTPUB=0,"<Topic>","<Nachricht>",<QoS>,<Retain>
void veroeffentliche(String topic, String wert, int qos, int retain) {
  sendeBefehl("AT+MQTTPUB=0,\"" + topic + "\",\"" + wert + "\"," + String(qos) + "," + String(retain));
}

void verbinde() {
  sendeBefehl("AT");
  sendeBefehl("AT+CWMODE=1");                            // in ein WLAN einbuchen
  sendeBefehl("AT+CWJAP=\"Schule\",\"geheim\"");         // Name, Passwort
  sendeBefehl("AT+MQTTUSERCFG=0,1,\"wetterstation\",\"\",\"\",0,0,\"\"");
  sendeBefehl("AT+MQTTCONNCFG=0,20,0,\"wetter/status\",\"offline\",1,1");  // Keepalive 20 s, Last Will
  sendeBefehl("AT+MQTTCONN=0,\"192.168.1.10\",1883,1");
  veroeffentliche("wetter/status", "online", 1, 1);
  sendeBefehl("AT+MQTTSUB=0,\"wetter/intervall\",1");
}

// ---------- Messen und senden ----------
void messeUndSende() {
  int dauer = zehntel;                   // 1/10 s seit der letzten Messung
  int impulse = windImpulse;
  uhr.setCount(0);                       // Uhr und Zähler neu starten
  zehntel = 0;
  windImpulse = 0;

  int millivolt  = map(analogRead(P_TEMP), 0, 4095, 0, 3300);
  int temperatur = millivolt - 500;      // in 1/10 °C (10 mV je °C, 500 mV bei 0 °C)
  int helligkeit = map(analogRead(P_LICHT), 0, 4095, 0, 100);
  int wind  = impulse * 240 / dauer;     // in 1/10 km/h (2,4 km/h je Impuls/s)
  int regen = regenImpulse * 2794 / 1000;   // in 1/10 mm

  veroeffentliche("wetter/temperatur", zehntelText(temperatur), 1, 1);
  veroeffentliche("wetter/wind", zehntelText(wind), 1, 1);
  veroeffentliche("wetter/regen", zehntelText(regen), 1, 1);
  veroeffentliche("wetter/helligkeit", String(helligkeit), 1, 1);

  if (wind >= 600 && sturmGemeldet == false) {   // ab 60 km/h einmal melden
    veroeffentliche("wetter/warnung", "Sturm", 2, 0);
    sturmGemeldet = true;
  }
  if (wind < 500) {                      // erst unter 50 km/h wieder scharf
    sturmGemeldet = false;
  }
}

void setup() {
  Serial.begin(9600);                    // Konsole
  Serial1.begin(115200);                 // WLAN-Modul
  analogReadResolution(12);
  pinMode(P_WIND, INPUT_PULLUP);
  pinMode(P_REGEN, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(P_WIND), isr_Wind, FALLING);
  attachInterrupt(digitalPinToInterrupt(P_REGEN), isr_Regen, FALLING);

  uhr.setPrescaleFactor(48000);          // 1 ms
  uhr.setOverflow(100);                  // 100 ms = 1/10 s
  uhr.attachInterrupt(isr_Uhr);
  uhr.resume();

  delay(1000);                           // Modul ist bereit, schon Wind messen
  verbinde();
  messeUndSende();                       // gleich die erste Messung senden
}

void loop() {
  pruefeMeldung(leseZeile());            // z. B. neues Messintervall
  if (zehntel >= intervall * 10) {
    messeUndSende();
  }
  delay(1);
}
```

## D.20 Meldeleuchten mit Schieberegister

```cpp
// MUSTERLÖSUNG: Meldeleuchten mit Schieberegister
// Aufgabe: H1 leuchtet immer. „Störung Motor“ schaltet H2 ein, „Quittieren“ wieder aus.
#include <Arduino.h>
#include <SPI.h>

const int P_RCLK       = D10;  // PB0, Übernahme im 74HC595 (wie ein CS-Pin)
const int P_STOERUNG   = D2;   // PA10, gegen GND: gedrückt = LOW
const int P_QUITTIEREN = D3;   // PB3,  gegen GND: gedrückt = LOW

unsigned char leuchten = 0b00000001;     // Bit 0 = H1 … Bit 7 = H8

void sende(unsigned char bitmuster) {
  digitalWrite(P_RCLK, LOW);
  SPI.transfer(bitmuster);               // 8 Bits hinausschieben
  digitalWrite(P_RCLK, HIGH);            // steigende Flanke: Ausgänge übernehmen
}

void setup() {
  pinMode(P_RCLK, OUTPUT);
  pinMode(P_STOERUNG, INPUT_PULLUP);
  pinMode(P_QUITTIEREN, INPUT_PULLUP);
  SPI.setMOSI(D11);                      // PA7 → SER
  SPI.setMISO(D12);
  SPI.setSCLK(D13);                      // PA5 → SRCLK
  SPI.begin();
  SPI.beginTransaction(SPISettings(1000000, MSBFIRST, SPI_MODE0));
}

void loop() {
  if (digitalRead(P_STOERUNG) == LOW) {
    leuchten = 0b00000011;               // H1 Betrieb + H2 Störung Motor
  }
  if (digitalRead(P_QUITTIEREN) == LOW) {
    leuchten = 0b00000001;               // nur H1 Betrieb
  }
  sende(leuchten);
  delay(20);
}
```

## D.21 Ampel über I2C-Portexpander

```cpp
// MUSTERLÖSUNG: Ampel über I2C-Portexpander
// Aufgabe: Die Ampel bleibt rot, bis der Taster gedrückt wird. Dann einmal Rot + Gelb → Grün (3 s) → Gelb → Rot.
#include <Arduino.h>
#include <Wire.h>

const int ADRESSE = 0x20;      // PCF8574 mit A2 = A1 = A0 = GND

// P0 = rot, P1 = gelb, P2 = grün (LED leuchtet bei 0). P7 = Taster → muss 1 bleiben
const int ROT     = 0b11111110;
const int ROTGELB = 0b11111100;
const int GRUEN   = 0b11111011;
const int GELB    = 0b11111101;

void schreibe(int bitmuster) {
  Wire.beginTransmission(ADRESSE);
  Wire.write(bitmuster);
  Wire.endTransmission();
}

// Liest P0…P7. Taster gedrückt: P7 = 0 → der Wert ist kleiner als 128
bool istGedrueckt() {
  Wire.requestFrom(ADRESSE, 1);
  int wert = Wire.read();
  if (wert < 128) {
    return true;
  }
  return false;
}

void setup() {
  Serial.begin(9600);
  Wire.setSCL(PB8);            // D15
  Wire.setSDA(PB9);            // D14
  Wire.begin();
  Wire.setClock(100000);
}

void loop() {
  schreibe(ROT);
  if (istGedrueckt()) {
    Serial.println("Einfahrt angefordert");
    schreibe(ROTGELB);
    delay(1000);
    schreibe(GRUEN);
    delay(3000);
    schreibe(GELB);
    delay(1000);
  }
  delay(20);
}
```
