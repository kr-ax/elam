#include <Arduino.h>
#include <Wire.h>

// =====================================================================================
// Testprogramm I2C (Szenario „Ampel über I2C-Portexpander“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
// Portexpander PCF8574, Adresse 0x20 (A0–A2 an GND). SDA = D14 = PB9, SCL = D15 = PB8.
//   P0 = LED rot, P1 = LED gelb, P2 = LED grün (LEDs gegen +3,3 V → leuchten bei Bit 0)
//   P7 = Taster „Einfahrt anfordern“ gegen GND (vorher 1 schreiben, dann lesen)
// Ablauf je 1 s: rot, rot-gelb, grün, gelb; dann Lesen (P7) und Schreiben an 0x21 (falsche
// Adresse → NACK). Ausgabe: Rückgabewert von endTransmission() und gelesenes Byte.

const uint8_t ADRESSE = 0x20;

void schreibe(uint8_t adresse, uint8_t wert) {
  Wire.beginTransmission(adresse);
  Wire.write(wert);
  uint8_t fehler = Wire.endTransmission();
  Serial.print(millis());
  Serial.print(" ms: an 0x");
  Serial.print(adresse, HEX);
  Serial.print(" Byte 0x");
  Serial.print(wert, HEX);
  Serial.print(" -> endTransmission = ");
  Serial.println(fehler);       // 0 = ok, 2 = NACK bei Adresse
}

void setup() {
  Serial.begin(9600);
  Wire.begin();                 // 100 kHz
  Serial.println("Test I2C bereit");
}

void loop() {
  schreibe(ADRESSE, 0b11111110);   // rot (P0 = 0), P7 = 1 (Eingang)
  delay(1000);
  schreibe(ADRESSE, 0b11111100);   // rot + gelb
  delay(1000);
  schreibe(ADRESSE, 0b11111011);   // grün
  delay(1000);
  schreibe(ADRESSE, 0b11111101);   // gelb
  delay(1000);

  uint8_t n = Wire.requestFrom(ADRESSE, (uint8_t)1);
  Serial.print("requestFrom: ");
  Serial.print(n);
  if (n == 1) {
    uint8_t b = Wire.read();
    Serial.print(" Byte 0b");
    Serial.print(b, BIN);
    Serial.print(" Taster P7 ");
    Serial.println((b & 0x80) ? "nicht gedrückt" : "GEDRÜCKT");
  } else {
    Serial.println(" (keine Antwort)");
  }

  schreibe(0x21, 0xFF);            // falsche Adresse → NACK erwartet
  delay(1000);
}
