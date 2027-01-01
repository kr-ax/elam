#include <Arduino.h>
#include <Wire.h>

// =====================================================================================
// Ampel über I2C-Portexpander (Szenario „Ampel über I2C-Portexpander (I2C)“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
//
// Portexpander PCF8574 (Datenblatt Texas Instruments „PCF8574“), Adresse 0x20 (A2 = A1 = A0 = GND).
//   Schreiben: Adresse, dann 1 Byte  → P0 … P7 schalten
//   Lesen:     Adresse, dann 1 Byte  ← Pegel an P0 … P7
//
// Pinbelegung:
//   PB9  (D14)  SDA (Daten)   ┐ I2C1, Pull-ups auf dem Modul
//   PB8  (D15)  SCL (Takt)    ┘
//   PCF8574 P0 = LED rot, P1 = LED gelb, P2 = LED grün  (LED an +3,3 V → leuchtet bei Bit = 0 !)
//   PCF8574 P7 = Taster „Einfahrt anfordern“ gegen GND  (nur lesbar, wenn P7 auf 1 geschrieben wurde)
//
//   Byte (P7 … P0)   1111 1110 = 0xFE rot   1111 1100 = 0xFC rot+gelb   1111 1011 = 0xFB grün
//                    1111 1101 = 0xFD gelb  1111 1111 = 0xFF alles aus
//
// MUSTERLÖSUNG I2C-Ampel – entspricht STUFE 3 aus main_i2c_ampel.cpp.
// Im Simulator: Checkbox „Musterlösung“ im Szenario (ohne eigene firmware.elf).
//
//  STUFE 1: Ein Byte an den PCF8574 senden (Funktion schreibe): Ampel zeigt rot.
//  STUFE 2: Ampelzyklus rot (3 s) → rot+gelb (1 s) → grün (3 s) → gelb (1 s) → …
//  STUFE 3: Die Ampel bleibt rot, bis der Taster gedrückt wird (P7 lesen mit Wire.requestFrom),
//           dann einmal rot+gelb → grün (3 s) → gelb → rot.
//  STUFE 4: ★ Falsche Adresse 0x21 ausprobieren: Rückgabewert von Wire.endTransmission() auf der Konsole
//           ausgeben (0 = alles gut, ≠ 0 = Fehler; STM32duino meldet hier 3) und im Busmonitor das NACK suchen.
#define STUFE 3

// ---------------- Einrichtung (fertig) ----------------
const uint8_t ADRESSE = 0x20;
const uint8_t ROT = 0xFE, ROTGELB = 0xFC, GRUEN = 0xFB, GELB = 0xFD;

void setup() {
  Serial.begin(9600);
  Wire.begin();          // SDA = PB9, SCL = PB8, 100 kHz
}
// -------------------------------------------------------

// Ein Byte an den PCF8574 schreiben; liefert den Rückgabewert von endTransmission (0 = ok)
uint8_t schreibe(uint8_t adresse, uint8_t wert) {
  Wire.beginTransmission(adresse);   // START + Adresse + Schreiben
  Wire.write(wert);                  // 1 Datenbyte
  return Wire.endTransmission();     // STOP
}

#if STUFE == 3
// P7 lesen: true = Taster gedrückt
bool tasterGedrueckt() {
  Wire.requestFrom(ADRESSE, (uint8_t)1);   // START + Adresse + Lesen, 1 Byte, STOP
  if (Wire.available()) {
    uint8_t b = Wire.read();
    return (b & 0x80) == 0;                // P7 = 0 → gedrückt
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
  schreibe(ADRESSE, ROT);                  // P7 bleibt 1 → Taster lesbar
  if (tasterGedrueckt()) {
    Serial.println("Einfahrt angefordert");
    schreibe(ADRESSE, ROTGELB); delay(1000);
    schreibe(ADRESSE, GRUEN);   delay(3000);
    schreibe(ADRESSE, GELB);    delay(1000);
  }
  delay(20);                               // Abtastzeit
#elif STUFE == 4
  uint8_t fehler = schreibe(0x21, ROT);    // falsche Adresse
  Serial.print("endTransmission an 0x21: ");
  Serial.println(fehler);
  fehler = schreibe(ADRESSE, ROT);         // richtige Adresse
  Serial.print("endTransmission an 0x20: ");
  Serial.println(fehler);
  delay(2000);
#endif
}
