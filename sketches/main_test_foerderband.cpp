#include <Arduino.h>

// =====================================================================================
// Beispiel Flaschen-Förderband (Szenario „Flaschen-Förderband (PWM)“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
//
// Motor an PB4 (Arduino D5). Mit PWM bekommt er nur einen Teil der Spannung → das Band läuft langsamer.
// Taster gegen GND (gedrückt = LOW) → INPUT_PULLUP:
//   Start PA7 (D11) · Stop PA0 (A0) · schneller PA1 (A1) · langsamer PA4 (A2)
// Lampe „Band läuft“ an PA6 (D12).
//
// Rechnung (Formelsammlung: Tastgrad = Pulsweite / Periodendauer):
//   analogWriteFrequency(1000) → Periodendauer T = 1 ms
//   analogWriteResolution(16)  → Pulsweite 0 … 65535 (= 0 … 100 %)
//   z. B. 30 % → 65535 · 0,30 = 19661
//
// Bedienung im Simulator: Taster im Bedienpult mit der Maus gedrückt halten (oder Leertaste).
//   Start → 30 %, schneller/langsamer → ±10 %, Stop → 0 %.
// Achtung Flaschen: Ein Sprung um mehr als etwa 35 % kippt sie um. Darum wird der Tastgrad
// hier sanft verstellt: alle 20 ms um 1 % (0 → 100 % in 2 s).

const int P_MOTOR     = D5;    // PB4
const int P_LAMPE     = D12;   // PA6
const int P_START     = D11;   // PA7
const int P_STOP      = A0;    // PA0
const int P_SCHNELLER = A1;    // PA1
const int P_LANGSAMER = A2;    // PA4

int soll = 0;                  // gewünschter Tastgrad in %
int ist  = 0;                  // ausgegebener Tastgrad in %
unsigned long letzterSchritt = 0;

// Prozent → Pulsweite für 16 Bit
void motor(int prozent) {
  analogWrite(P_MOTOR, (long)prozent * 65535 / 100);
}

// true genau beim Drücken (fallende Flanke)
int alt[4] = {HIGH, HIGH, HIGH, HIGH};
bool gedrueckt(int nr, int pin) {
  int jetzt = digitalRead(pin);
  bool flanke = (alt[nr] == HIGH && jetzt == LOW);
  alt[nr] = jetzt;
  return flanke;
}

void setup() {
  analogWriteFrequency(1000);  // 1 kHz → Periodendauer 1 ms
  analogWriteResolution(16);   // Pulsweite 0 … 65535
  motor(0);
  pinMode(P_LAMPE, OUTPUT);
  pinMode(P_START, INPUT_PULLUP);
  pinMode(P_STOP, INPUT_PULLUP);
  pinMode(P_SCHNELLER, INPUT_PULLUP);
  pinMode(P_LANGSAMER, INPUT_PULLUP);
}

void loop() {
  if (gedrueckt(0, P_START) && soll == 0) soll = 30;
  if (gedrueckt(1, P_STOP)) soll = 0;
  if (gedrueckt(2, P_SCHNELLER) && soll > 0 && soll < 100) soll += 10;
  if (gedrueckt(3, P_LANGSAMER) && soll > 10) soll -= 10;

  // sanft nachführen: alle 20 ms 1 % Richtung Sollwert
  if (ist != soll && millis() - letzterSchritt >= 20) {
    letzterSchritt = millis();
    ist += (soll > ist) ? 1 : -1;
    motor(ist);
  }

  digitalWrite(P_LAMPE, ist > 0 ? HIGH : LOW);
}
