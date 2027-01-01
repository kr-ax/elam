// Beispiel für „Eigener Aufbau“ (Version 0.17.0): LED1 blinkt, Taster S1 schaltet LED2 per PWM, Helligkeit vom Poti
#include <Arduino.h>
const int LED1 = PB2;     // über R1 220 Ω
const int LED2 = PA8;     // über R2 220 Ω, PWM
const int TASTER = PB14;  // gegen GND -> INPUT_PULLUP
const int POTI = PB12;    // Schleifer, analog
void setup() {
  Serial.begin(9600);
  pinMode(LED1, OUTPUT);
  pinMode(TASTER, INPUT_PULLUP);
  analogReadResolution(12);
}
void loop() {
  static uint32_t t0 = 0, t1 = 0;
  static bool an = false;
  if (millis() - t0 >= 500) { t0 = millis(); an = !an; digitalWrite(LED1, an); }
  int x = analogRead(POTI);
  analogWrite(LED2, digitalRead(TASTER) == LOW ? x / 16 : 0);
  if (millis() - t1 >= 500) { t1 = millis(); Serial.print("Poti: "); Serial.println(x); }
  delay(10);
}
