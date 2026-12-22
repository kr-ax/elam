// MISO-Probe (0.24.0): 74HC165 an SPI (PL = D6, CP = D13, Q7 = D12), Eingaenge D7 ... D0 = 0xB2, DS = GND.
// Liest je Takt 30 ms lang ohne Pause und zaehlt falsche Bytes. Der SysTick-Interrupt faellt dabei in die Uebertragung.
#include <Arduino.h>
#include <SPI.h>

const uint32_t PL = D6;

void lauf(uint32_t hz) {
  uint32_t n = 0, falsch = 0, t = millis();
  SPI.beginTransaction(SPISettings(hz, MSBFIRST, SPI_MODE0));
  while (millis() - t < 30) {
    digitalWrite(PL, LOW);
    digitalWrite(PL, HIGH);
    if (SPI.transfer(0) != 0xB2) falsch++;
    if (SPI.transfer(0) != 0x00) falsch++;
    n++;
  }
  SPI.endTransaction();
  Serial.print(hz); Serial.print(" n="); Serial.print(n); Serial.print(" falsch="); Serial.println(falsch);
}

void setup() {
  Serial.begin(115200);
  pinMode(PL, OUTPUT);
  SPI.begin();
  lauf(1000000);
  lauf(4000000);
  lauf(12000000);
  Serial.println("ende");
}

void loop() {}
