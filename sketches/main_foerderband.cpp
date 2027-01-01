#include <Arduino.h>

// =====================================================================================
// Flaschen-Förderband (Szenario „Flaschen-Förderband (PWM)“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
//
// Hinweis zum Simulator (Machinula): Er rechnet jeden Befehl nach und schafft etwa 1/5 der echten Geschwindigkeit;
// Wartezeiten (delay) und Schleifen, die nur Taster abfragen, überspringt er. Misst oder rechnet loop() ohne Pause,
// läuft die Simulation langsamer als Echtzeit. Abhilfe: eine kurze Pause (Abtastzeit), z. B. delay(10).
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
//
// Stelle STUFE auf 1 … 5, baue und lade die firmware.elf in den Simulator.
//
//  STUFE 1: Start → Motor an (digitalWrite HIGH), Stop → aus. Lampe zeigt „Band läuft“.
//  STUFE 2: wie 1, aber mit PWM: Start → 30 % (analogWrite), Stop → 0 %
//  STUFE 3: wie 2, dazu „schneller“/„langsamer“ in Schritten von 10 % (0 … 100 %)
//  STUFE 4: ★ Sanftanlauf und Sanftauslauf: der Tastgrad läuft alle 20 ms um 1 % auf den Sollwert zu
//  STUFE 5: ★★ wie 4, aber die PWM mit TIM3 direkt über Register (PSC, ARR, CCR1) statt analogWrite
//
// Erwartetes Verhalten (die Auswertung zeigt der Simulator nicht mehr an; sie dient den Tests):
//  1: Start ✔, Stop ✔, Lampe ✔, PWM ✘ (nur an/aus), Flaschen kippen beim Start
//  2: wie 1, PWM ✔ (1 kHz, 30 %), keine Flasche kippt
//  3: wie 2, Geschwindigkeiten ✔ nach drei Stufen; bei hohem Tempo kippen sie beim Stop
//  4 und 5: alles ✔, auch Sanftanlauf ★ und Sanftauslauf ★
#define STUFE 4

const uint32_t PIN_MOTOR     = PB4;
const uint32_t PIN_LAMPE     = PA6;
const uint32_t PIN_START     = PA7;
const uint32_t PIN_STOP      = PA0;
const uint32_t PIN_SCHNELLER = PA1;
const uint32_t PIN_LANGSAMER = PA4;

int soll = 0;          // gewünschter Tastgrad in % (0 … 100)
int ist = 0;           // ausgegebener Tastgrad in % (Stufe 4/5: läuft langsam auf soll zu)
uint32_t letzterSchritt = 0;

#if STUFE == 5
// ---- TIM3 direkt: PB4 = TIM3_CH1 (Alternativfunktion AF1, Datenblatt Tabelle 15)
void pwmStarten() {
  RCC->IOPENR  |= RCC_IOPENR_GPIOBEN;           // Takt für GPIOB
  RCC->APBENR1 |= RCC_APBENR1_TIM3EN;           // Takt für TIM3
  GPIOB->MODER  = (GPIOB->MODER & ~(3u << (4 * 2))) | (2u << (4 * 2));   // PB4: Alternativfunktion
  GPIOB->AFR[0] = (GPIOB->AFR[0] & ~(0xFu << (4 * 4))) | (1u << (4 * 4)); // AF1 = TIM3_CH1
  TIM3->PSC   = 47;                             // 48 MHz / 48 = 1 MHz Zähltakt
  TIM3->ARR   = 999;                            // 1000 Schritte → 1 kHz PWM
  TIM3->CCR1  = 0;                              // Tastgrad 0 %
  TIM3->CCMR1 = (TIM3->CCMR1 & ~0xFFu) | (6u << 4) | (1u << 3);  // OC1M = 110 (PWM-Modus 1), OC1PE
  TIM3->CCER |= TIM_CCER_CC1E;                  // Ausgang einschalten
  TIM3->EGR   = TIM_EGR_UG;                     // Register übernehmen
  TIM3->CR1   = TIM_CR1_ARPE | TIM_CR1_CEN;     // Timer starten
}
void motorSchreiben(int prozent) {
  TIM3->CCR1 = (uint32_t)prozent * 10;          // 0 … 1000 (CCR1 > ARR = 100 %)
}
#else
void pwmStarten() {
  pinMode(PIN_MOTOR, OUTPUT);
  digitalWrite(PIN_MOTOR, LOW);
}
void motorSchreiben(int prozent) {
#if STUFE == 1
  digitalWrite(PIN_MOTOR, prozent > 0 ? HIGH : LOW);
#else
  analogWrite(PIN_MOTOR, prozent * 255 / 100);  // 0 … 255
#endif
}
#endif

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
#if STUFE >= 3
  if (gedrueckt(2, PIN_SCHNELLER) && soll > 0 && soll < 100) soll += 10;
  if (gedrueckt(3, PIN_LANGSAMER) && soll > 10) soll -= 10;
#endif

#if STUFE >= 4
  // Rampe: alle 20 ms 1 % Richtung Sollwert (0 → 100 % in 2 s)
  if (ist != soll && millis() - letzterSchritt >= 20) {
    letzterSchritt = millis();
    ist += (soll > ist) ? 1 : -1;
    motorSchreiben(ist);
  }
#else
  if (ist != soll) {
    ist = soll;
    motorSchreiben(ist);
  }
#endif

  digitalWrite(PIN_LAMPE, ist > 0 ? HIGH : LOW);   // Lampe: Motor bekommt Spannung
}
