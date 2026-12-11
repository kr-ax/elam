#include <Arduino.h>

// =====================================================================================
// Flaschen-Förderband (Szenario „Flaschen-Förderband (PWM)“ in ELAM)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
// MUSTERLÖSUNG Flaschen-Förderband – entspricht STUFE 3 aus main_foerderband.cpp.
// Im Simulator: Checkbox „Musterlösung“ im Szenario (ohne eigene firmware.elf).
// Aufgabe: Start → 30 %, Stop → 0 %, „schneller“/„langsamer“ in Schritten von 10 % (analogWrite).
//
// Hinweis zum Simulator (ELAM): Er rechnet jeden Befehl nach und schafft etwa 1/5 der echten Geschwindigkeit;
// Wartezeiten (delay) überspringt er. Fragt loop() ohne Pause nur Taster ab, läuft die Simulation langsamer als
// Echtzeit. Abhilfe: am Ende von loop() eine kurze Pause (Abtastzeit), z. B. delay(10).
//
// Ein Gleichstrommotor treibt ein Förderband mit Flaschen. Beschleunigt oder bremst das Band zu stark,
// kippen die Flaschen um. Mit PWM bekommt der Motor nur einen Teil der Spannung: Er läuft langsamer.
//
// Pinbelegung (aus Sicht des Mikrocontrollers):
//
//   PB4  (D5)   Ausgang  Motor (PWM, TIM3 Kanal 1)     HIGH = Motor bekommt Spannung
//   PA6  (D12)  Ausgang  Lampe „Band läuft“            HIGH = an
//   PA7  (D11)  Eingang  Taster Start      ┐
//   PA0  (A0)   Eingang  Taster Stop       │ gegen GND geschaltet: gedrückt = LOW
//   PA1  (A1)   Eingang  Taster schneller  │ losgelassen = offen → INPUT_PULLUP nötig!
//   PA4  (A2)   Eingang  Taster langsamer  ┘ (die Taster prellen im Simulator nicht)
//
// analogWrite(pin, wert): wert 0 … 255 (8 Bit), PWM-Frequenz 1 kHz (Voreinstellung von STM32duino).
//   Tastgrad = wert / 255, z. B. 77 → 30 %.

const uint32_t PIN_MOTOR     = PB4;
const uint32_t PIN_LAMPE     = PA6;
const uint32_t PIN_START     = PA7;
const uint32_t PIN_STOP      = PA0;
const uint32_t PIN_SCHNELLER = PA1;
const uint32_t PIN_LANGSAMER = PA4;

int soll = 0;          // gewünschter Tastgrad in % (0 … 100)
int ist = 0;           // ausgegebener Tastgrad in % (Stufe 4/5: läuft langsam auf soll zu)
uint32_t letzterSchritt = 0;

void pwmStarten() {
  pinMode(PIN_MOTOR, OUTPUT);
  digitalWrite(PIN_MOTOR, LOW);
}
void motorSchreiben(int prozent) {
  analogWrite(PIN_MOTOR, prozent * 255 / 100);  // 0 … 255
}

// Taster: true genau beim Drücken (fallende Flanke, gedrückt = LOW)
int alt[4] = {HIGH, HIGH, HIGH, HIGH};
bool gedrueckt(int nr, uint32_t pin) {
  int jetzt = digitalRead(pin);
  bool flanke = (alt[nr] == HIGH && jetzt == LOW);
  alt[nr] = jetzt;
  return flanke;
}

void setup() {
  pinMode(PIN_LAMPE, OUTPUT);
  digitalWrite(PIN_LAMPE, LOW);
  pinMode(PIN_START, INPUT_PULLUP);
  pinMode(PIN_STOP, INPUT_PULLUP);
  pinMode(PIN_SCHNELLER, INPUT_PULLUP);
  pinMode(PIN_LANGSAMER, INPUT_PULLUP);
  pwmStarten();
}

void loop() {
  if (gedrueckt(0, PIN_START) && soll == 0) soll = 30;
  if (gedrueckt(1, PIN_STOP)) soll = 0;
  if (gedrueckt(2, PIN_SCHNELLER) && soll > 0 && soll < 100) soll += 10;
  if (gedrueckt(3, PIN_LANGSAMER) && soll > 10) soll -= 10;

  if (ist != soll) {
    ist = soll;
    motorSchreiben(ist);
  }

  digitalWrite(PIN_LAMPE, ist > 0 ? HIGH : LOW);   // Lampe: Motor bekommt Spannung
  delay(10);   // Abtastzeit 10 ms für die Taster (im Simulator wichtig, siehe Hinweis oben)
}
