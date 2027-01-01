#include <Arduino.h>

// =====================================================================================
// Kinosaal mit dimmbarem Licht (Szenario „Kinosaal mit dimmbarem Licht (DAC)“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
//
// Vor dem Film soll das Saallicht langsam ausgehen, danach langsam wieder an. Das Licht hängt an einem Dimmer,
// den eine Spannung steuert: 0 V = dunkel, 3,3 V = volle Helligkeit. Die Spannung liefert der D/A-Wandler.
// Der Film beginnt von selbst, sobald der Saal eine Sekunde lang dunkel ist.
//
// Pinbelegung (aus Sicht des Mikrocontrollers):
//
//   PA10 (D2)   Eingang  Taster „Film ab“    ┐ gegen GND geschaltet: gedrückt = LOW
//   PB3  (D3)   Eingang  Taster „Licht an“   ┘ losgelassen = offen → INPUT_PULLUP nötig!
//   PA5  (D13)  Ausgang  D/A-Wandler         0 V … 3,3 V an den Dimmer
//
// Formelsammlung „Digital – Analog – Wandlung“:
//   analogWriteResolution(12) → n = 12 Bit → Wertebereich 0 … 4095
//   Spannung U_a = x / (2^n − 1) · U_VCC            → umgestellt: x = U_a / U_VCC · (2^n − 1)
//
// Hinweis: Der STM32C031 hat keinen eingebauten D/A-Wandler. analogWrite gibt schnelle Pulse aus (PWM, 1 kHz), ein
// RC-Glied (10 kΩ, 10 µF) glättet sie zur Spannung. Für das Programm macht das keinen Unterschied.
//
// Stelle STUFE auf 1 … 4, baue und lade die firmware.elf in den Simulator.
//
//  STUFE 1: Festes Licht ausgeben: Der Saal soll halb hell sein (50 %).
//  STUFE 2: „Film ab“ schaltet das Licht aus, „Licht an“ schaltet es ein – beides sofort.
//  STUFE 3: ★ Weich dimmen: In kleinen Schritten zum neuen Wert, rund 5,5 s von hell nach dunkel.
//  STUFE 4: ★ Der andere Taster wirkt auch mitten im Dimmen: loop() ändert den Wert je Durchlauf um einen Schritt.
#define STUFE 3

const int P_FILM  = D2;          // PA10, Taster „Film ab“
const int P_LICHT = D3;          // PB3, Taster „Licht an“
const int P_DAC   = D13;         // PA5, D/A-Wandler

int x = 4095;                    // Ausgabewert, 4095 = volle Helligkeit
int ziel = 4095;                 // nur STUFE 4: dahin dimmt loop()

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
#if STUFE == 1
  analogWrite(P_DAC, 2048);      // 1,65 V / 3,3 V · 4095 ≈ 2048
#elif STUFE == 2
  if (digitalRead(P_FILM) == LOW)  analogWrite(P_DAC, 0);
  if (digitalRead(P_LICHT) == LOW) analogWrite(P_DAC, 4095);
#elif STUFE == 3
  if (digitalRead(P_FILM) == LOW)  dimmen(0);
  if (digitalRead(P_LICHT) == LOW) dimmen(4095);
#else
  if (digitalRead(P_FILM) == LOW)  ziel = 0;
  if (digitalRead(P_LICHT) == LOW) ziel = 4095;
  if (x < ziel) x += 15;
  if (x > ziel) x -= 15;
  analogWrite(P_DAC, x);
#endif
  delay(20);                     // Abtastzeit
}
