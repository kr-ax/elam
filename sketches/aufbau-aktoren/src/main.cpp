// Beispiel für den Versuchsaufbau (Version 0.22.0): Das Poti stellt Drehzahl und Drehrichtung eines Motors ein,
// der Schrittmotor zeigt den Wert als Zeiger an, eine LED am Transistor meldet „Motor ein“.
#include <Arduino.h>

const uint32_t PIN_POTI = A0;
const uint32_t PIN_IN1 = D9;                    // DRV8833: zwei PWM-Pins mit eigenem Timer-Kanal
const uint32_t PIN_IN2 = D5;
const uint32_t PIN_LED = D12;                   // über 1 kΩ an die Basis des BC547
const uint32_t PIN_SPULE[4] = {D4, D3, D2, D1}; // ULN2003: IN1 … IN4

const byte HALBSCHRITT[8] = {0b0001, 0b0011, 0b0010, 0b0110, 0b0100, 0b1100, 0b1000, 0b1001};
const int SCHRITTE_90_GRAD = 1024;              // 4096 Halbschritte je Umdrehung

int zeiger = 0;                                 // Stellung des Zeigers in Halbschritten
unsigned long letzterSchritt = 0;
unsigned long letzteAusgabe = 0;

// v = -255 … 255, negativ = links herum; in den Pausen bremst der Motor
void motor(int v) {
  if (v >= 0) {
    analogWrite(PIN_IN1, 255);
    analogWrite(PIN_IN2, 255 - v);
  } else {
    analogWrite(PIN_IN1, 255 + v);
    analogWrite(PIN_IN2, 255);
  }
}

// ein Halbschritt in Richtung Ziel
void zeigerSchritt(int ziel) {
  if (zeiger == ziel) {
    return;
  }
  zeiger += (ziel > zeiger) ? 1 : -1;
  byte muster = HALBSCHRITT[zeiger & 7];
  for (int i = 0; i < 4; i++) {
    digitalWrite(PIN_SPULE[i], bitRead(muster, i));
  }
}

void setup() {
  Serial.begin(9600);
  pinMode(PIN_IN1, OUTPUT);
  pinMode(PIN_IN2, OUTPUT);
  pinMode(PIN_LED, OUTPUT);
  for (int i = 0; i < 4; i++) {
    pinMode(PIN_SPULE[i], OUTPUT);
  }
}

void loop() {
  int v = map(analogRead(PIN_POTI), 0, 1023, -255, 255);
  if (abs(v) < 40) {                            // Mitte: Motor steht
    v = 0;
  }
  motor(v);
  digitalWrite(PIN_LED, v != 0);

  if (millis() - letzterSchritt >= 2) {         // höchstens 500 Schritte je Sekunde
    letzterSchritt = millis();
    zeigerSchritt((long)v * SCHRITTE_90_GRAD / 255);
  }
  if (millis() - letzteAusgabe >= 1000) {
    letzteAusgabe = millis();
    Serial.print("Sollwert: ");
    Serial.println(v);
  }
}
