#include <Arduino.h>
#include <SPI.h>

// =====================================================================================
// Testprogramm SPI (Szenario „Meldeleuchten mit Schieberegister“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
// Schieberegister 74HC595:
//   SRCLK (Schiebetakt) = D13 = PA5 (SPI1_SCK)
//   SER   (Daten)       = D11 = PA7 (SPI1_MOSI)
//   RCLK  (Übernahme)   = D10 = PB0 (normaler Ausgang)
// Ablauf: Bytes 0x01, 0x02, 0x04 … 0x80, dann 0xA5, 0x00 – je 1 s, Ausgabe in der Konsole.

const int P_RCLK = D10;

void sende(uint8_t wert) {
  SPI.beginTransaction(SPISettings(1000000, MSBFIRST, SPI_MODE0));
  SPI.transfer(wert);
  SPI.endTransaction();
  digitalWrite(P_RCLK, HIGH);   // Übernahme in das Ausgangsregister
  digitalWrite(P_RCLK, LOW);
  Serial.print(millis());
  Serial.print(" ms: gesendet 0x");
  Serial.println(wert, HEX);
}

void setup() {
  Serial.begin(9600);
  pinMode(P_RCLK, OUTPUT);
  digitalWrite(P_RCLK, LOW);
  SPI.setMOSI(PA7);
  SPI.setMISO(PA6);
  SPI.setSCLK(PA5);
  SPI.begin();
  Serial.println("Test SPI bereit");
}

void loop() {
  for (int i = 0; i < 8; i++) {
    sende(1 << i);
    delay(1000);
  }
  sende(0xA5);
  delay(1000);
  sende(0x00);
  delay(1000);
}
