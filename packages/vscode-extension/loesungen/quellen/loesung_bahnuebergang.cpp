#include <Arduino.h>
#include <HardwareTimer.h>

// =====================================================================================
// Bahnübergang mit Zug (Szenario „Bahnübergang mit Zug (Timer + GPIO)“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
// MUSTERLÖSUNG Bahnübergang – entspricht STUFE 6 aus main_bahnuebergang.cpp.
// Im Simulator: Checkbox „Musterlösung“ im Szenario (ohne eigene firmware.elf).
// Aufgabe: Blinklicht mit Timer, Vorwarnzeit 3 s, dann Schranke senken; Lampen erst aus, wenn die Schranke
//          wieder ganz oben ist (Endlage PB1).
//
// Ein Zug fährt IMMER in festen Abständen durch. Er wartet nicht auf die Schranke!
//
// Pinbelegung (aus Sicht des Mikrocontrollers):
//
//   PA1  (A1)   Ausgang  rote Lampe links am Andreaskreuz      HIGH = an
//   PA6  (D12)  Ausgang  rote Lampe rechts am Andreaskreuz     HIGH = an
//   PA11 (A4)   Ausgang  Schrankenantrieb                      HIGH = senken, LOW = heben
//   PA7  (D11)  Eingang  Einschaltkontakt E (vor dem Übergang)   HIGH, solange der Zug darüber ist
//   PA0  (A0)   Eingang  Ausschaltkontakt A (hinter dem Übergang) HIGH, solange der Zug darüber ist
//   PA4  (A2)   Eingang  Endlage „Schranke unten“              HIGH = ganz geschlossen
//   PB1  (A3)   Eingang  Endlage „Schranke oben“               HIGH = ganz offen
//
//   Nicht benutzen: PA2/PA3 (Serial zum ST-LINK), PA13/PA14 (Debugger SWD).
//
// Zeitverhalten des Zuges (ab Erscheinen am linken Bildrand):
//   PA7 HIGH von 4,0 s bis 7,0 s   ·  Übergang besetzt von 16,0 s bis 19,5 s
//   PA0 HIGH von 17,5 s bis 20,5 s ·  Die Schranke braucht 4 s von oben nach unten.

const uint32_t PIN_LAMPE_LINKS  = PA1;
const uint32_t PIN_LAMPE_RECHTS = PA6;
const uint32_t PIN_SCHRANKE     = PA11;
const uint32_t PIN_KONTAKT_EIN  = PA7;
const uint32_t PIN_KONTAKT_AUS  = PA0;
const uint32_t PIN_UNTEN        = PA4;
const uint32_t PIN_OBEN         = PB1;

// Vorwarnzeit in halben Sekunden: 6 Überläufe zu je 0,5 s = 3 s
const int VORWARN_UEBERLAEUFE = 6;

// ------------------------------------------------------------
// Timer TIM3: Überlauf alle 0,5 s
// ------------------------------------------------------------
static HardwareTimer timer3 = HardwareTimer(TIM3);

// Die ISR setzt nur dieses Flag. loop() wertet es aus und setzt es zurück.
// volatile, weil die ISR den Wert „von außen“ ändert.
volatile bool halbeSekunde = false;

void isrHalbeSekunde() {
  halbeSekunde = true;
}

void timerStarten() {
  // 48 MHz / 48 000 = 1 000 Timer-Schritte pro Sekunde.
  // 500 Schritte = 0,5 s bis zum Überlauf.
  // Die Arduino-Funktionen ziehen die 1 SELBST ab:
  // setPrescaleFactor(48000) -> PSC = 47999, setOverflow(500) -> ARR = 499.
  timer3.setPrescaleFactor(48000);
  timer3.setOverflow(500);
  timer3.attachInterrupt(isrHalbeSekunde);
  timer3.resume();
}

// ------------------------------------------------------------
// Zustand des Blinklichts
// ------------------------------------------------------------
bool blinkAktiv = false;     // blinkt das Licht gerade?
bool phase = false;          // true: linke Lampe an, false: rechte Lampe an
int ueberlaeufe = 0;         // Anzahl Überläufe seit Blinkbeginn (für die Vorwarnzeit)
bool warteAufOben = false;   // Stufe 6: Lampen erst aus, wenn die Schranke oben ist

// vorige Pegel der Eingänge (für die Flankenerkennung)
int altEin = LOW;
int altAus = LOW;

void lampenSchreiben() {
  digitalWrite(PIN_LAMPE_LINKS, phase ? HIGH : LOW);
  digitalWrite(PIN_LAMPE_RECHTS, phase ? LOW : HIGH);
}

void lampenAus() {
  digitalWrite(PIN_LAMPE_LINKS, LOW);
  digitalWrite(PIN_LAMPE_RECHTS, LOW);
}

void blinkenStarten() {
  // Timer-Zähler auf 0: Der erste Wechsel kommt genau 0,5 s nach dem Einschalten.
  // So ist die erste Hellphase so lang wie alle anderen (Tastverhältnis 50 %).
  timer3.setCount(0);
  halbeSekunde = false;
  ueberlaeufe = 0;
  phase = true;
  blinkAktiv = true;
  lampenSchreiben();
}

void blinkenBeenden() {
  blinkAktiv = false;
  lampenAus();
}

void setup() {
  pinMode(PIN_LAMPE_LINKS, OUTPUT);
  pinMode(PIN_LAMPE_RECHTS, OUTPUT);
  pinMode(PIN_SCHRANKE, OUTPUT);
  digitalWrite(PIN_SCHRANKE, LOW);       // Schranke oben lassen
  lampenAus();

  // Die Anlage treibt die Eingänge aktiv HIGH oder LOW: kein Pull-up nötig.
  pinMode(PIN_KONTAKT_EIN, INPUT);
  pinMode(PIN_KONTAKT_AUS, INPUT);
  pinMode(PIN_UNTEN, INPUT);
  pinMode(PIN_OBEN, INPUT);

  timerStarten();

}

void loop() {
  int ein = digitalRead(PIN_KONTAKT_EIN);
  int aus = digitalRead(PIN_KONTAKT_AUS);
  bool einSteigt = (altEin == LOW && ein == HIGH);   // Zugspitze erreicht den Einschaltkontakt
  bool ausFaellt = (altAus == HIGH && aus == LOW);   // Zugende hat den Ausschaltkontakt verlassen
  altEin = ein;
  altAus = aus;
  // Achtung Falle: Die STEIGENDE Flanke an PA0 kommt schon bei 17,5 s – dann ist der Zug
  // noch auf dem Übergang (bis 19,5 s)! Erst die FALLENDE Flanke (20,5 s) bedeutet „Zug vorbei“.

  if (einSteigt) blinkenStarten();

  if (ausFaellt) {
    digitalWrite(PIN_SCHRANKE, LOW);                 // heben, Lampen blinken weiter
    warteAufOben = true;
  }
  if (warteAufOben && digitalRead(PIN_OBEN) == HIGH) {
    warteAufOben = false;                            // Schranke ganz oben: jetzt Lampen aus
    blinkenBeenden();
  }

  // Takt: alle 0,5 s die Lampen umschalten
  if (halbeSekunde) {
    halbeSekunde = false;
    if (blinkAktiv) {
      phase = !phase;
      lampenSchreiben();
      ueberlaeufe++;
      if (ueberlaeufe == VORWARN_UEBERLAEUFE) {
        digitalWrite(PIN_SCHRANKE, HIGH);            // nach 3 s Vorwarnzeit: senken
      }
    }
  }
}
