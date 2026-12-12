#include <Arduino.h>
#if TEIL == 1
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
LiquidCrystal_I2C lcd(0x27, 16, 2);
#else
#include <Servo.h>
Servo servo;
#endif

const uint32_t PIN_DS = D11, PIN_SHCP = D13, PIN_STCP = D10;
const uint32_t PIN_SUMMER = D8, PIN_SERVO = D9, PIN_RELAIS = D4;
const uint32_t PIN_TMP = A1, PIN_LDR = A2;
const uint8_t PCF = 0x20;

uint8_t zaehler = 0;

#if TEIL == 1
void pcfSchreiben(uint8_t w) { Wire.beginTransmission(PCF); Wire.write(w); Wire.endTransmission(); }
uint8_t pcfLesen() { Wire.requestFrom(PCF, (uint8_t)1); return Wire.available() ? Wire.read() : 0xEE; }
#endif

void setup() {
  Serial.begin(9600);
  pinMode(PIN_DS, OUTPUT); pinMode(PIN_SHCP, OUTPUT); pinMode(PIN_STCP, OUTPUT);
  pinMode(PIN_RELAIS, OUTPUT);
  pinMode(PC13, INPUT_PULLUP);
#if TEIL == 1
  Wire.begin();
  lcd.init();
  lcd.backlight();
  lcd.setCursor(0, 0);
  lcd.print("Hallo ELAM");
#else
  servo.attach(PIN_SERVO);
#endif
  Serial.println("Start");
}

void loop() {
#if TEIL != 1
  digitalWrite(PIN_STCP, LOW);
  shiftOut(PIN_DS, PIN_SHCP, MSBFIRST, zaehler);
  digitalWrite(PIN_STCP, HIGH);
#endif
#if TEIL == 1
  pcfSchreiben((zaehler & 1) ? 0xFE : 0xFF);           // P0 LOW = LED an, P7 bleibt Eingang
  uint8_t ein = pcfLesen();
#else
  uint8_t ein = 0;
#endif
  bool b1 = digitalRead(PC13) == LOW;
#if TEIL != 1
  if (b1) tone(PIN_SUMMER, 1000); else noTone(PIN_SUMMER);
#endif
#if TEIL != 1
  servo.write((zaehler % 4) * 60);
#endif
  digitalWrite(PIN_RELAIS, zaehler & 1);
#if TEIL != 1
  int t = analogRead(PIN_TMP), l = analogRead(PIN_LDR);
#else
  int t = zaehler * 7, l = 0;
#endif
#if TEIL == 1
  lcd.setCursor(0, 1);
  lcd.print("Z="); lcd.print(zaehler); lcd.print(" T="); lcd.print(t); lcd.print("  ");
#endif
  Serial.print("Z="); Serial.print(zaehler); Serial.print(" P="); Serial.print(ein, HEX);
  Serial.print(" B1="); Serial.print(b1); Serial.print(" T="); Serial.print(t); Serial.print(" L="); Serial.println(l);
  zaehler++;
  delay(500);
}
