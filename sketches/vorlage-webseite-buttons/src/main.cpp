#include <Arduino.h>
#include <ElamWlan.h>

// Webseite mit zwei Buttons: LED an, LED aus

const int P_LED = D7;

Uart Serial1(PB7, PB6);     // RX = PB7 an 7, TX = PB6 an 6 des WLAN-Moduls
ElamWlan wlan(Serial1);
String pfad;

// Die Webseite liegt als Text im Flash. Jeder Button ruft eine Adresse auf.
const char KOPF[] = R"(<!DOCTYPE html><html lang="de"><meta charset="utf-8">
<meta name="viewport" content="width=device-width"><title>LED</title>
<style>
body { font: 20px sans-serif; text-align: center; margin-top: 40px }
a { display: inline-block; margin: 10px; padding: 16px 30px; border-radius: 12px;
    background: #1769e0; color: white; text-decoration: none }
</style>
<h1>Meine LED</h1>
<a href="/an">LED an</a> <a href="/aus">LED aus</a>
)";

void setup() {
  pinMode(P_LED, OUTPUT);
  Serial.begin(9600);
  Serial.println(wlan.begin("Schulnetz", "passwort") ? "WLAN: ok" : "WLAN: Fehler");
  Serial.println(wlan.server(8081) ? "Webserver: ok" : "Webserver: Fehler");
}

void loop() {
  if (wlan.request(pfad)) {                      // ein Browser fragt
    if (pfad == "/an")  digitalWrite(P_LED, HIGH);
    if (pfad == "/aus") digitalWrite(P_LED, LOW);

    String zustand = digitalRead(P_LED) ? "an" : "aus";
    wlan.answer(KOPF + ("<p>Die LED ist <b>" + zustand + "</b>."));
  }
}
