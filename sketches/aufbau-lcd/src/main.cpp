// Beispiel für „Eigener Aufbau“ (Version 0.17.4): Temperatur des TMP36 auf dem LCD 1602 (I2C),
// B1 auf dem NUCLEO schaltet die Hintergrundbeleuchtung um.
#include <Arduino.h>
#include <Wire.h>
#include <LiquidCrystal_I2C.h>

const uint32_t PIN_SENSOR = PB12;   // CN10-14, TMP36 Ausgang U (0,5 V + 10 mV/°C)
const uint32_t PIN_B1 = PC13;       // Taster B1 auf dem NUCLEO, gegen GND

LiquidCrystal_I2C lcd(0x27, 16, 2); // I2C-Adresse des Moduls, 16 Zeichen, 2 Zeilen (SDA D14, SCL D15)
bool licht = true;
bool b1Vorher = false;

void setup() {
  pinMode(PIN_B1, INPUT_PULLUP);
  analogReadResolution(12);         // 0 … 4095 für 0 … 3,3 V
  Wire.begin();
  lcd.init();
  lcd.backlight();
  lcd.setCursor(0, 0);
  lcd.print("Temperatur:");
}

void loop() {
  bool b1 = digitalRead(PIN_B1) == LOW;
  if (b1 && !b1Vorher) {            // nur beim Drücken umschalten
    licht = !licht;
    if (licht) lcd.backlight(); else lcd.noBacklight();
  }
  b1Vorher = b1;

  int roh = analogRead(PIN_SENSOR);
  int mv = ((long)roh * 3300 + 2047) / 4095;   // gerundet
  int zehntel = mv - 500;           // (mV - 500) / 10 °C = Zehntelgrad
  lcd.setCursor(0, 1);
  if (zehntel < 0) { lcd.print('-'); zehntel = -zehntel; }
  lcd.print(zehntel / 10);
  lcd.print(',');
  lcd.print(zehntel % 10);
  lcd.print(" C      ");
  delay(200);
}
