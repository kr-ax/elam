#include <Arduino.h>
#include <stm32c0xx_hal.h>

// Ampel mit Kontaktschleife und 7-Segment-Anzeige (Szenario "...und 7-Segment-Anzeige")
// MUSTERLÖSUNG Ampel mit Kontaktschleife und 7-Segment-Anzeige (= main_7seg.cpp).
// Im Simulator: Checkbox „Musterlösung“ im Szenario (ohne eigene firmware.elf).
// Die Anzeige zeigt, wie viele Sekunden die aktuelle Ampelphase noch dauert.
// Kein Auto auf der Schleife: Minus-Zeichen.

const uint32_t PIN_LED_RED    = PA11;
const uint32_t PIN_LED_YELLOW = PA1;   // Arduino A1 (PA2 ist die UART zum PC)
const uint32_t PIN_LED_GREEN  = PA6;
const uint32_t PIN_LOOP       = PA7;   // Kontaktschleife: HIGH = Auto steht auf der Schleife

// Segmente a..g liegen an PB0..PB6 (a = Bit 0 ... g = Bit 6), gemeinsame Kathode: HIGH = Segment an
const uint8_t ziffern[10] = {
  0x3F,  // 0
  0x06,  // 1
  0x5B,  // 2
  0x4F,  // 3
  0x66,  // 4
  0x6D,  // 5
  0x7D,  // 6
  0x07,  // 7
  0x7F,  // 8
  0x6F   // 9
};
const uint8_t MINUS = 0x40;            // nur Segment g

void anzeige(uint8_t muster) {
  GPIOB->ODR = muster;
}

void ampel(bool rot, bool gelb, bool gruen) {
  digitalWrite(PIN_LED_RED, rot);
  digitalWrite(PIN_LED_YELLOW, gelb);
  digitalWrite(PIN_LED_GREEN, gruen);
}

// Eine Ampelphase: Lampen setzen, dann Sekunden herunterzaehlen (z. B. 5, 4, 3, 2, 1)
void phase(bool rot, bool gelb, bool gruen, int sekunden) {
  ampel(rot, gelb, gruen);
  for (int s = sekunden; s >= 1; s--) {
    anzeige(ziffern[s]);
    delay(1000);
  }
}

void setup() {
  __HAL_RCC_GPIOB_CLK_ENABLE();        // Takt fuer Port B einschalten
  GPIOB->MODER = 0x1555;               // PB0 bis PB6 als Ausgaenge

  pinMode(PIN_LOOP, INPUT_PULLDOWN);   // ohne Auto sicher LOW
  pinMode(PIN_LED_RED, OUTPUT);
  pinMode(PIN_LED_YELLOW, OUTPUT);
  pinMode(PIN_LED_GREEN, OUTPUT);

  ampel(true, false, false);           // Ruhezustand: Rot
  anzeige(MINUS);                      // und Minus-Zeichen
}

void loop() {
  // 1. Warten, bis ein Auto auf die Schleife faehrt (Anzeige: Minus)
  while (digitalRead(PIN_LOOP) == LOW) delay(10);

  // 2. Ein Zyklus mit Restzeit-Anzeige
  phase(true,  false, false, 5);       // Rot        5 s
  phase(true,  true,  false, 2);       // Rot+Gelb   2 s
  phase(false, false, true,  5);       // Gruen      5 s
  phase(false, true,  false, 1);       // Gelb       1 s

  ampel(true, false, false);           // wieder Rot
  anzeige(MINUS);                      // und Minus-Zeichen

  // 3. Erst weiter, wenn das Auto die Schleife verlassen hat (sonst laeuft der Zyklus endlos neu)
  while (digitalRead(PIN_LOOP) == HIGH) delay(10);
}
