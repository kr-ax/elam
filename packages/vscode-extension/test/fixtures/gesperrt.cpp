// Testprogramm für „Programm hängt“ mit gesperrten Interrupts (seit 0.31.0). Ein Zeichen an USART2 wählt.
// fixtures/gesperrt.elf ist damit gebaut: PlatformIO, NUCLEO-C031C6, Arduino-Framework (STM32duino 4.30100.0).
#include <Arduino.h>
#include <SPI.h>
#define EXTRA __attribute__((noinline))   // nicht in loop() einbauen, sonst fehlt der Name der Funktion

volatile bool gedrueckt = false;
void taster() { gedrueckt = true; }

EXTRA void pause() { noInterrupts(); delay(10); interrupts(); }
EXTRA void warteAufTaster() { noInterrupts(); while (!gedrueckt) {} interrupts(); }
EXTRA void langerText() { noInterrupts(); for (int i = 0; i < 20; i++) Serial.print("0123456789"); interrupts(); }
EXTRA void kurzGesperrt() { noInterrupts(); for (int i = 0; i < 50; i++) { digitalWrite(D5, HIGH); delayMicroseconds(1000); digitalWrite(D5, LOW); delayMicroseconds(1000); } interrupts(); }
// seit 0.31.1: Hier wartet das Programm nicht auf einen Interrupt, sondern fragt selbst ab. Das geht auch auf der Platine weiter.
EXTRA void tasterAbfragen() { noInterrupts(); while (digitalRead(D11) == HIGH) {} interrupts(); }
EXTRA void uartAbfragen() { Serial.flush(); noInterrupts(); for (int i = 0; i < 30; i++) { USART2->TDR = 'U'; while (!(USART2->ISR & USART_ISR_TC)) {} } interrupts(); }
EXTRA void spiSenden() { SPI.begin(); SPI.beginTransaction(SPISettings(200000, MSBFIRST, SPI_MODE0)); noInterrupts(); for (int i = 0; i < 200; i++) SPI.transfer(i); interrupts(); SPI.endTransaction(); }
EXTRA void tasterMitPause() { noInterrupts(); while (digitalRead(D11) == HIGH) { delay(5); } interrupts(); }
EXTRA void rechnen() { noInterrupts(); volatile uint32_t s = 0; for (uint32_t i = 0; i < 200000; i++) s += i; interrupts(); }

void setup() {
  Serial.begin(115200);
  pinMode(D5, OUTPUT);
  pinMode(D11, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(D11), taster, FALLING);
  noInterrupts(); uint32_t t = millis(); interrupts();   // richtig benutzt
  (void)t;
}

void loop() {
  int c = Serial.read();
  if (c == 'a') pause();
  if (c == 'b') warteAufTaster();
  if (c == 'c') langerText();
  if (c == 'd') { kurzGesperrt(); Serial.println("gut"); }
  if (c == 'e') { rechnen(); Serial.println("gut"); }
  if (c == 'f') { noInterrupts(); while (1); }           // steht absichtlich
  if (c == 'g') { while (!gedrueckt) {} Serial.println("gut"); }
  if (c == 'h') { tasterAbfragen(); Serial.println("gut"); }
  if (c == 'i') { uartAbfragen(); Serial.println("gut"); }
  if (c == 'j') { spiSenden(); Serial.println("gut"); }
  if (c == 'k') tasterMitPause();
}
