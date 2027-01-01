#include <Arduino.h>
#include <Wire.h>

// =====================================================================================
// Traffic light via I2C port expander (scenario “Traffic light via I2C port expander (I2C)” in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino framework (STM32duino)
// =====================================================================================
//
// Port expander PCF8574 (Texas Instruments datasheet “PCF8574”), address 0x20 (A2 = A1 = A0 = GND).
//   Write: address, then 1 byte  → switch P0 … P7
//   Read:  address, then 1 byte  ← levels at P0 … P7
//
// Pin assignment:
//   PB9  (D14)  SDA (data)    ┐ I2C1, pull-ups on the module
//   PB8  (D15)  SCL (clock)   ┘
//   PCF8574 P0 = red LED, P1 = yellow LED, P2 = green LED  (LEDs to +3.3 V → on when bit = 0 !)
//   PCF8574 P7 = push button “Request entry” to GND  (can only be read if P7 was written as 1)
//
//   Byte (P7 … P0)   1111 1110 = 0xFE red      1111 1100 = 0xFC red+yellow   1111 1011 = 0xFB green
//                                     1111 1101 = 0xFD yellow   1111 1111 = 0xFF all off
//
// SAMPLE SOLUTION I2C traffic light – corresponds to stage 3 (STUFE 3) in main_i2c_ampel.cpp.
// In the simulator: checkbox “Sample solution” in the scenario (without your own firmware.elf).
//
//  STAGE 1: Send one byte to the PCF8574 (function schreibe): the traffic light shows red.
//  STAGE 2: Cycle red (3 s) → red+yellow (1 s) → green (3 s) → yellow (1 s) → …
//  STAGE 3: The traffic light stays red until the button is pressed (read P7 with Wire.requestFrom),
//                    then once red+yellow → green (3 s) → yellow → red.
//  STAGE 4: ★ Try the wrong address 0x21: print the return value of Wire.endTransmission() on the console
//                    (0 = all good, ≠ 0 = error; STM32duino reports 3 here) and find the NACK in the bus monitor.
#define STUFE 3

// ---------------- Setup (complete) ----------------
const uint8_t ADRESSE = 0x20;
const uint8_t ROT = 0xFE, ROTGELB = 0xFC, GRUEN = 0xFB, GELB = 0xFD;

void setup() {
  Serial.begin(9600);
  Wire.begin();          // SDA = PB9, SCL = PB8, 100 kHz
}
// -------------------------------------------------------

// Write one byte to the PCF8574; returns the return value of endTransmission (0 = ok)
uint8_t schreibe(uint8_t adresse, uint8_t wert) {
  Wire.beginTransmission(adresse);   // START + address + write
  Wire.write(wert);                  // 1 data byte
  return Wire.endTransmission();     // STOP
}

#if STUFE == 3
// Read P7: true = button pressed
bool tasterGedrueckt() {
  Wire.requestFrom(ADRESSE, (uint8_t)1);   // START + address + read, 1 byte, STOP
  if (Wire.available()) {
    uint8_t b = Wire.read();
    return (b & 0x80) == 0;                // P7 = 0 → pressed
  }
  return false;
}
#endif

void loop() {
#if STUFE == 1
  schreibe(ADRESSE, ROT);
  delay(100);
#elif STUFE == 2
  schreibe(ADRESSE, ROT);     delay(3000);
  schreibe(ADRESSE, ROTGELB); delay(1000);
  schreibe(ADRESSE, GRUEN);   delay(3000);
  schreibe(ADRESSE, GELB);    delay(1000);
#elif STUFE == 3
  schreibe(ADRESSE, ROT);                  // P7 stays 1 → button can be read
  if (tasterGedrueckt()) {
    Serial.println("Entry requested");
    schreibe(ADRESSE, ROTGELB); delay(1000);
    schreibe(ADRESSE, GRUEN);   delay(3000);
    schreibe(ADRESSE, GELB);    delay(1000);
  }
  delay(20);                               // sampling time
#elif STUFE == 4
  uint8_t fehler = schreibe(0x21, ROT);    // wrong address
  Serial.print("endTransmission to 0x21: ");
  Serial.println(fehler);
  fehler = schreibe(ADRESSE, ROT);         // correct address
  Serial.print("endTransmission to 0x20: ");
  Serial.println(fehler);
  delay(2000);
#endif
}
