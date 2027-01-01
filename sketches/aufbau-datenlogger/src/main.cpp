// Beispiel Datenlogger (Version 0.23): Alle 10 s speichert der Controller Uhrzeit und Temperatur im EEPROM.
// Das LCD zeigt die aktuellen Werte, B1 auf dem NUCLEO gibt alle gespeicherten Werte auf der Konsole aus.
#include <Arduino.h>
#include <Wire.h>
#include <LiquidCrystal_I2C.h>

const uint8_t UHR = 0x68;           // DS3231
const uint8_t EEPROM = 0x50;        // 24C02, A2 = A1 = A0 = GND
const uint8_t SENSOR = 0x48;        // LM75
const uint32_t PIN_B1 = PC13;       // Taster B1 auf dem NUCLEO, gegen GND

// Aufteilung des EEPROM: Adresse 0 = Anzahl, ab Adresse 8 je Messung 4 Bytes (Stunde, Minute, Sekunde, Temperatur).
// Zwei Messungen füllen genau eine Seite (8 Bytes), keine Messung liegt auf einer Seitengrenze.
const uint8_t START = 8;
const uint8_t MAX_ANZAHL = 62;      // (256 - 8) / 4

LiquidCrystal_I2C lcd(0x27, 16, 2);
uint8_t anzahl = 0;                 // gespeicherte Messungen
uint8_t letzteSekunde = 255;
bool b1Vorher = false;

// n Bytes ab einer Register- oder Speicheradresse lesen
void lesen(uint8_t geraet, uint8_t adresse, uint8_t *daten, uint8_t n) {
  Wire.beginTransmission(geraet);
  Wire.write(adresse);
  Wire.endTransmission();
  Wire.requestFrom(geraet, n);
  for (uint8_t i = 0; i < n; i++) daten[i] = Wire.read();
}

// n Bytes ins EEPROM schreiben und warten, bis es fertig ist
void speichern(uint8_t adresse, const uint8_t *daten, uint8_t n) {
  Wire.beginTransmission(EEPROM);
  Wire.write(adresse);
  Wire.write(daten, n);
  Wire.endTransmission();
  delay(6);                         // Schreibzeit höchstens 5 ms
}

uint8_t vonBcd(uint8_t x) { return (x >> 4) * 10 + (x & 0x0F); }

void zweistellig(Print &ziel, uint8_t x) {
  if (x < 10) ziel.print('0');
  ziel.print(x);
}

// Eine Messung auf LCD oder Konsole ausgeben: "12:34:50  22,5"
void ausgeben(Print &ziel, const uint8_t *m) {
  int8_t halbe = m[3];              // Temperatur in Schritten zu 0,5 °C
  zweistellig(ziel, m[0]); ziel.print(':');
  zweistellig(ziel, m[1]); ziel.print(':');
  zweistellig(ziel, m[2]); ziel.print("  ");
  if (halbe < 0) { ziel.print('-'); halbe = -halbe; }
  ziel.print(halbe / 2);
  ziel.print(halbe % 2 ? ",5" : ",0");
}

void setup() {
  pinMode(PIN_B1, INPUT_PULLUP);
  Serial.begin(9600);
  Wire.begin();                     // SDA = D14, SCL = D15
  lcd.init();
  lcd.backlight();
  lesen(EEPROM, 0, &anzahl, 1);
  if (anzahl > MAX_ANZAHL) anzahl = 0;   // neues EEPROM: überall 0xFF
}

void loop() {
  uint8_t m[4], r[3];

  bool b1 = digitalRead(PIN_B1) == LOW;
  if (b1 && !b1Vorher) {            // alle Messungen ausgeben
    for (uint8_t i = 0; i < anzahl; i++) {
      lesen(EEPROM, START + i * 4, m, 4);
      ausgeben(Serial, m);
      Serial.println();
    }
  }
  b1Vorher = b1;

  lesen(UHR, 0x00, r, 3);           // Sekunde, Minute, Stunde in BCD
  uint8_t sekunde = vonBcd(r[0]);
  if (sekunde != letzteSekunde) {
    letzteSekunde = sekunde;
    m[0] = vonBcd(r[2] & 0x3F);
    m[1] = vonBcd(r[1]);
    m[2] = sekunde;
    lesen(SENSOR, 0x00, r, 2);      // obere 8 Bit in 1 °C, darunter ein Bit mit 0,5 °C
    m[3] = (r[0] << 1) | (r[1] >> 7);
    if (sekunde % 10 == 0 && anzahl < MAX_ANZAHL) {
      speichern(START + anzahl * 4, m, 4);
      anzahl++;
      speichern(0, &anzahl, 1);
    }
    lcd.setCursor(0, 0);
    ausgeben(lcd, m);
    lcd.print("  ");
    lcd.setCursor(0, 1);
    lcd.print("Werte: ");
    lcd.print(anzahl);
    lcd.print("  ");
  }
  delay(20);
}
