#include <Arduino.h>
#include <HardwareTimer.h>

// =====================================================================================
// Bahnübergang mit Servo-Schranke (Szenario „Bahnübergang mit Servo-Schranke (PWM)“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
//
// Wie beim Bahnübergang fährt IMMER ein Zug durch. Neu: Die Schranke hängt an einem Modellbau-Servo.
//
// Pinbelegung (aus Sicht des Mikrocontrollers):
//
//   PA1  (A1)   Ausgang  rote Lampe links am Andreaskreuz       HIGH = an
//   PA6  (D12)  Ausgang  rote Lampe rechts am Andreaskreuz      HIGH = an
//   PC7  (D9)   Ausgang  Servo der Schranke (PWM, TIM3 Kanal 2)
//   PA7  (D11)  Eingang  Einschaltkontakt E                     HIGH, solange der Zug darüber ist
//   PA0  (A0)   Eingang  Ausschaltkontakt A                     HIGH, solange der Zug darüber ist
//   PA4  (A2)   Eingang  Endlage „Schranke unten“               HIGH = ganz geschlossen
//   PB1  (A3)   Eingang  Endlage „Schranke oben“                HIGH = ganz offen
//
// Der Servo braucht alle 20 ms (50 Hz) einen Puls:
//   1,0 ms = Schranke oben (0°)   ·   1,5 ms = 45°   ·   2,0 ms = Schranke unten (90°)
// Er fährt 90° in 1 s. Pulse unter 0,5 ms erkennt er nicht.
//
// Zwei Timer, zwei Aufgaben:
//   TIM3  erzeugt das Servosignal (PWM an PC7). Nur TIM3 kann an PC7 ausgeben.
//   TIM16 gibt den Takt für das Blinklicht (Überlauf alle 0,5 s).
//
// Stelle STUFE auf 1 … 4, baue und lade die firmware.elf in den Simulator.
//
//  STUFE 1: Servo ausprobieren: Schranke alle 3 s abwechselnd runter und hoch (ohne Zug-Logik)
//  STUFE 2: nur Schranke: runter bei steigender Flanke an PA7, hoch bei FALLENDER Flanke an PA0
//  STUFE 3: Blinklicht + Vorwarnzeit 3 s + Endlagen (Lampen erst aus, wenn die Schranke oben ist)
//  STUFE 4: ★ wie 3, aber die Schranke senkt sich sanft: alle 40 ms 2° weiter (90° in 1,8 s)
//
// Erwartetes Verhalten (die Auswertung zeigt der Simulator nicht mehr an; sie dient den Tests):
//  1: Servosignal ✔, Schranke bewegt sich, aber nicht passend zum Zug (✘), Lampen grau
//  2: Servosignal ✔, Kontakte ✔, Schranke ✔, Lampen grau
//  3: alles ✔ (13 von 13 Punkten)
//  4: alles ✔ (13 von 13 Punkten), die Schranke senkt sich sichtbar langsamer
//
// Versuch zum Nachdenken: analogWrite(PC7, 128) statt des Servo-Timers. Was zeigt der Simulator unter
// „Servo: Puls … · Periode …“? Warum reagiert der Servo nicht? (Tipp: Standard-Frequenz von analogWrite.)
#define STUFE 3

const uint32_t PIN_LAMPE_LINKS  = PA1;
const uint32_t PIN_LAMPE_RECHTS = PA6;
const uint32_t PIN_SERVO        = PC7;
const uint32_t PIN_KONTAKT_EIN  = PA7;
const uint32_t PIN_KONTAKT_AUS  = PA0;
const uint32_t PIN_UNTEN        = PA4;
const uint32_t PIN_OBEN         = PB1;

const int VORWARN_UEBERLAEUFE = 6;     // 6 · 0,5 s = 3 s

// ------------------------------------------------------------
// Servo an PC7: TIM3 Kanal 2, 50 Hz
// ------------------------------------------------------------
static HardwareTimer servoTimer = HardwareTimer(TIM3);
const uint32_t SERVO_KANAL = 2;        // PC7 = TIM3_CH2 (Datenblatt: Alternativfunktion AF1)

void servoStarten() {
  // 50 Hz, Tastgrad 5 % = 1,0 ms von 20 ms → Schranke oben
  servoTimer.setPWM(SERVO_KANAL, PIN_SERVO, 50, 5);
}

// Winkel 0° (oben) … 90° (unten) in eine Pulsbreite 1000 … 2000 µs umrechnen
void schrankeWinkel(int grad) {
  if (grad < 0) grad = 0;
  if (grad > 90) grad = 90;
  uint32_t mikrosekunden = 1000 + (uint32_t)grad * 1000 / 90;
  servoTimer.setCaptureCompare(SERVO_KANAL, mikrosekunden, MICROSEC_COMPARE_FORMAT);
}

// ------------------------------------------------------------
// Blinktakt: TIM16, Überlauf alle 0,5 s
// ------------------------------------------------------------
static HardwareTimer blinkTimer = HardwareTimer(TIM16);
volatile bool halbeSekunde = false;
void isrHalbeSekunde() { halbeSekunde = true; }

void blinkTimerStarten() {
  blinkTimer.setPrescaleFactor(48000);   // 48 MHz / 48 000 = 1 000 Schritte pro Sekunde
  blinkTimer.setOverflow(500);           // 500 Schritte = 0,5 s
  blinkTimer.attachInterrupt(isrHalbeSekunde);
  blinkTimer.resume();
}

// ------------------------------------------------------------
// Zustand
// ------------------------------------------------------------
bool blinkAktiv = false;
bool phase = false;
int ueberlaeufe = 0;
bool warteAufOben = false;
int winkel = 0;            // Stufe 4: aktueller Sollwinkel
int zielWinkel = 0;        // Stufe 4: dorthin soll die Schranke
uint32_t letzterSchritt = 0;
int altEin = LOW, altAus = LOW;

void lampenSchreiben() {
  digitalWrite(PIN_LAMPE_LINKS, phase ? HIGH : LOW);
  digitalWrite(PIN_LAMPE_RECHTS, phase ? LOW : HIGH);
}
void lampenAus() {
  digitalWrite(PIN_LAMPE_LINKS, LOW);
  digitalWrite(PIN_LAMPE_RECHTS, LOW);
}
void blinkenStarten() {
  blinkTimer.setCount(0);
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

void schrankeRunter() {
#if STUFE == 4
  zielWinkel = 90;                     // sanft: loop() fährt in kleinen Schritten
#else
  schrankeWinkel(90);
#endif
}
void schrankeHoch() {
#if STUFE == 4
  zielWinkel = 0;
#else
  schrankeWinkel(0);
#endif
}

void setup() {
  pinMode(PIN_LAMPE_LINKS, OUTPUT);
  pinMode(PIN_LAMPE_RECHTS, OUTPUT);
  lampenAus();
  pinMode(PIN_KONTAKT_EIN, INPUT);     // die Anlage treibt die Eingänge: kein Pull-up nötig
  pinMode(PIN_KONTAKT_AUS, INPUT);
  pinMode(PIN_UNTEN, INPUT);
  pinMode(PIN_OBEN, INPUT);
  servoStarten();
  blinkTimerStarten();
}

void loop() {
#if STUFE == 1
  // alle 3 s umschalten (6 Überläufe des Blinktakts)
  if (halbeSekunde) {
    halbeSekunde = false;
    if (++ueberlaeufe == 6) {
      ueberlaeufe = 0;
      winkel = (winkel == 0) ? 90 : 0;
      schrankeWinkel(winkel);
    }
  }
#else
  int ein = digitalRead(PIN_KONTAKT_EIN);
  int aus = digitalRead(PIN_KONTAKT_AUS);
  bool einSteigt = (altEin == LOW && ein == HIGH);
  bool ausFaellt = (altAus == HIGH && aus == LOW);     // erst die FALLENDE Flanke heißt „Zug vorbei“
  altEin = ein;
  altAus = aus;

#if STUFE == 2
  if (einSteigt) schrankeRunter();
  if (ausFaellt) schrankeHoch();
#else
  if (einSteigt) blinkenStarten();
  if (ausFaellt) {
    schrankeHoch();                                    // Lampen blinken weiter …
    warteAufOben = true;
  }
  if (warteAufOben && digitalRead(PIN_OBEN) == HIGH) { // … bis die Schranke ganz oben ist
    warteAufOben = false;
    blinkenBeenden();
  }
  if (halbeSekunde) {
    halbeSekunde = false;
    if (blinkAktiv) {
      phase = !phase;
      lampenSchreiben();
      if (++ueberlaeufe == VORWARN_UEBERLAEUFE) schrankeRunter();   // nach 3 s Vorwarnzeit
    }
  }
#endif

#if STUFE == 4
  // sanft fahren: alle 40 ms 2° Richtung Ziel
  if (winkel != zielWinkel && millis() - letzterSchritt >= 40) {
    letzterSchritt = millis();
    winkel += (zielWinkel > winkel) ? 2 : -2;
    schrankeWinkel(winkel);
  }
#endif
#endif
}
