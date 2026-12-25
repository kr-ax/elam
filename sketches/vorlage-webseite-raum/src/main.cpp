#include <Arduino.h>
#include <ElamWlan.h>

// Webseite auf dem Controller: Temperatur ansehen, Licht dimmen, Relais schalten, Servo stellen.
// Mehrere Controller auf einem PC: Jeder bekommt einen eigenen Namen und einen eigenen Port.
#define NAME "Raum 1"
const int PORT = 8081;
#include "seite.h"

const int P_TEMP   = A0;    // TMP36
const int P_LICHT  = D3;    // LED, PWM (TIM1)
const int P_RELAIS = D8;
const int P_SERVO  = D9;    // Servo, PWM (TIM3)

Uart Serial1(PB7, PB6);     // RX = PB7 an 7, TX = PB6 an 6 des Moduls
ElamWlan wlan(Serial1);

int licht = 0, relais = 0, servo = 90;
String pfad;

void setzeLicht(int prozent) {
  licht = constrain(prozent, 0, 100);
  analogWriteFrequency(1000);
  analogWrite(P_LICHT, licht * 4095 / 100);
}
void setzeRelais(int an) {
  relais = an ? 1 : 0;
  digitalWrite(P_RELAIS, relais);
}
void setzeServo(int grad) {
  servo = constrain(grad, 0, 180);
  long us = 544 + servo * 1856L / 180;              // 0 ... 180 Grad = 544 ... 2400 us
  analogWriteFrequency(50);                         // alle 20 ms ein Puls
  analogWrite(P_SERVO, us * 4095 / 20000);
}

String werte() {                                    // z. B. "21.5;80;1;90"
  int z = (analogRead(P_TEMP) * 3300L + 2047) / 4095 - 500;  // Zehntelgrad, gerundet
  String t = z < 0 ? "-" : "";
  z = abs(z);
  return t + z / 10 + "." + z % 10 + ";" + licht + ";" + relais + ";" + servo;
}

void setup() {
  Serial.begin(9600);
  analogReadResolution(12);
  analogWriteResolution(12);
  pinMode(P_RELAIS, OUTPUT);
  setzeLicht(0);
  setzeServo(90);
  Serial.println(wlan.begin("Schulnetz", "passwort") ? "WLAN: ok" : "WLAN: Fehler");
  Serial.println(wlan.server(PORT) ? "Webserver: ok" : "Webserver: Fehler");
}

void loop() {
  if (!wlan.request(pfad)) return;                  // kein Browser fragt

  int wert = pfad.substring(3).toInt();             // "/l?80" -> 80
  if (pfad == "/")    { wlan.answer(SEITE);  return; }
  if (pfad == "/js")  { wlan.answer(SKRIPT); return; }
  if (pfad.startsWith("/l?")) setzeLicht(wert);
  if (pfad.startsWith("/r?")) setzeRelais(wert);
  if (pfad.startsWith("/s?")) setzeServo(wert);
  wlan.answer(werte());                             // immer mit den neuen Werten antworten
}
