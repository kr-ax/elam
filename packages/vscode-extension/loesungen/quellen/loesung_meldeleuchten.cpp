#include <Arduino.h>
#include <SPI.h>

// =====================================================================================
// Meldeleuchten mit Schieberegister (Szenario „Meldeleuchten mit Schieberegister (SPI)“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
//
// Schieberegister 74HC595 (Datenblatt Texas Instruments SN74HC595, „Function Table“):
//   steigende Flanke an SRCLK → ein Bit von SER hineinschieben
//   steigende Flanke an RCLK  → alle 8 Bits auf die Ausgänge QA … QH übernehmen
//
// Pinbelegung (aus Sicht des Mikrocontrollers):
//
//   PA5  (D13)  SPI-Takt SCK  → SRCLK des 74HC595
//   PA7  (D11)  SPI-Daten MOSI → SER des 74HC595
//   PB0  (D10)  Ausgang         → RCLK des 74HC595 (Übernahme)
//   PA10 (D2)   Eingang mit Pull-up: Taster „Störung Motor“ (gedrückt = LOW)
//   PB3  (D3)   Eingang mit Pull-up: Taster „Quittieren“   (gedrückt = LOW)
//
// Leuchten: Bit 0 = H1 Betrieb, Bit 1 = H2 Störung Motor, Bit 2 = H3 Not-Halt, Bit 3 = H4 Tür offen,
//           Bit 4 = H5 Druck zu niedrig, Bit 5 = H6 Temperatur hoch, Bit 6 = H7 Füllstand min, Bit 7 = H8 Wartung
//
// MUSTERLÖSUNG Meldeleuchten – entspricht STUFE 3 aus main_meldeleuchten.cpp.
// Im Simulator: Checkbox „Musterlösung“ im Szenario (ohne eigene firmware.elf).
//
//  STUFE 1: Funktion senden(wert) fertigstellen: SPI.transfer(wert), dann RCLK kurz HIGH.
//           Im loop: 0b00000001 senden → H1 „Betrieb“ leuchtet.
//  STUFE 2: Lauflicht: H1 … H8 nacheinander je 300 ms (Tipp: 1 << i).
//  STUFE 3: H1 leuchtet immer. Taster „Störung Motor“ setzt Bit 1 (bitSet), „Quittieren“ löscht es (bitClear).
//  STUFE 4: ★ Wie Stufe 3, aber H2 blinkt (500 ms), solange die Störung nicht quittiert ist.
#define STUFE 3

// ---------------- Einrichtung (fertig) ----------------
const int P_RCLK = D10;      // PB0
const int P_STOER = D2;      // PA10
const int P_QUITT = D3;      // PB3
byte leuchten = 0;           // Zustand der 8 Leuchten

void setup() {
  Serial.begin(9600);
  pinMode(P_RCLK, OUTPUT);
  digitalWrite(P_RCLK, LOW);
  pinMode(P_STOER, INPUT_PULLUP);
  pinMode(P_QUITT, INPUT_PULLUP);
  SPI.setMOSI(PA7);
  SPI.setMISO(PA6);
  SPI.setSCLK(PA5);
  SPI.begin();
  SPI.beginTransaction(SPISettings(1000000, MSBFIRST, SPI_MODE0));
}
// -------------------------------------------------------

// Ein Byte an den 74HC595 senden und übernehmen
void senden(byte wert) {
  SPI.transfer(wert);          // 8 Bits hinausschieben (Bit 7 zuerst)
  digitalWrite(P_RCLK, HIGH);  // steigende Flanke an RCLK: übernehmen
  digitalWrite(P_RCLK, LOW);
}

#if STUFE == 4
bool stoerung = false;
unsigned long blinkZeit = 0;
#endif

void loop() {
#if STUFE == 1
  senden(0b00000001);
  delay(100);
#elif STUFE == 2
  for (int i = 0; i < 8; i++) {
    senden(1 << i);
    delay(300);
  }
#elif STUFE == 3
  bitSet(leuchten, 0);                                   // H1 Betrieb immer an
  if (digitalRead(P_STOER) == LOW) bitSet(leuchten, 1);  // H2 Störung Motor
  if (digitalRead(P_QUITT) == LOW) bitClear(leuchten, 1);
  senden(leuchten);
  delay(20);
#elif STUFE == 4
  if (digitalRead(P_STOER) == LOW) stoerung = true;
  if (digitalRead(P_QUITT) == LOW) stoerung = false;
  bitSet(leuchten, 0);
  if (stoerung) {
    if (millis() - blinkZeit >= 500) { blinkZeit = millis(); leuchten ^= 0b00000010; }   // Bit 1 umschalten
  } else {
    bitClear(leuchten, 1);
  }
  senden(leuchten);
  delay(20);
#endif
}
