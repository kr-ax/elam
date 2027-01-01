#include <Arduino.h>
#include <HardwareTimer.h>

// =====================================================================================
// Bahnübergang mit Zug (Szenario „Bahnübergang mit Zug (Timer + GPIO)“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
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
//
// Stelle STUFE auf 1 … 6, baue und lade die firmware.elf in den Simulator.
//
//  STUFE 1: PA1 blinkt dauernd mit 1 Hz (Timer TIM3, Überlauf alle 0,5 s)
//  STUFE 2: Wechselblinker PA1/PA6 dauernd
//  STUFE 3: Blinken ab steigender Flanke an PA7, Ende bei FALLENDER Flanke an PA0
//  STUFE 4: nur Schranke: PA11 HIGH bei steigender Flanke an PA7, LOW bei fallender Flanke an PA0
//  STUFE 5: 3 + 4 + Vorwarnzeit: erst 3 s blinken (6 Timer-Überläufe zählen), dann Schranke senken
//  STUFE 6: 5 + Endlagen: Lampen erst aus, wenn die Schranke ganz oben ist (PB1 = HIGH)
//
// Erwartetes Verhalten (die Auswertung zeigt der Simulator seit 0.9.0 nicht mehr an; sie dient den Tests):
//  1: Blinklicht ✔, Takt ✔, Wechselblinker grau, Einschalten ✘ „läuft ohne Zug“, Ruhe ✘, Schranke grau
//  2: wie 1, zusätzlich Wechselblinker ✔
//  3: Blinklicht ✔, Kontakte ✔, Schranke grau
//  4: Blinklicht grau, Kontakte ✔, Schranke ✔
//  5: alles ✔, Vorwarnzeit ★ ✔, Endlagen ★ „noch offen“
//  6: alles ✔ einschließlich Endlagen ★
#define STUFE 6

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
#if STUFE == 1
  digitalWrite(PIN_LAMPE_LINKS, phase ? HIGH : LOW);
#else
  digitalWrite(PIN_LAMPE_LINKS, phase ? HIGH : LOW);
  digitalWrite(PIN_LAMPE_RECHTS, phase ? LOW : HIGH);
#endif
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

#if STUFE <= 2
  blinkAktiv = true;                      // Stufe 1 und 2: dauernd blinken
  phase = true;
  lampenSchreiben();
#endif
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

#if STUFE == 3 || STUFE == 5 || STUFE == 6
  if (einSteigt) blinkenStarten();
#endif

#if STUFE == 4
  if (einSteigt) digitalWrite(PIN_SCHRANKE, HIGH);   // senken
  if (ausFaellt) digitalWrite(PIN_SCHRANKE, LOW);    // heben
#endif

#if STUFE == 3 || STUFE == 5
  if (ausFaellt) {
    blinkenBeenden();
#if STUFE == 5
    digitalWrite(PIN_SCHRANKE, LOW);                 // heben
#endif
  }
#endif

#if STUFE == 6
  if (ausFaellt) {
    digitalWrite(PIN_SCHRANKE, LOW);                 // heben, Lampen blinken weiter
    warteAufOben = true;
  }
  if (warteAufOben && digitalRead(PIN_OBEN) == HIGH) {
    warteAufOben = false;                            // Schranke ganz oben: jetzt Lampen aus
    blinkenBeenden();
  }
#endif

  // Takt: alle 0,5 s die Lampen umschalten
  if (halbeSekunde) {
    halbeSekunde = false;
    if (blinkAktiv) {
      phase = !phase;
      lampenSchreiben();
      ueberlaeufe++;
#if STUFE == 5 || STUFE == 6
      if (ueberlaeufe == VORWARN_UEBERLAEUFE) {
        digitalWrite(PIN_SCHRANKE, HIGH);            // nach 3 s Vorwarnzeit: senken
      }
#endif
    }
  }
}
