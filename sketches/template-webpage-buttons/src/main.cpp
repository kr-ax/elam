#include <Arduino.h>
#include <ElamWlan.h>

// Web page with two buttons: LED on, LED off

const int P_LED = D7;

Uart Serial1(PB7, PB6);     // RX = PB7 to 7, TX = PB6 to 6 of the Wi-Fi module
ElamWlan wlan(Serial1);
String pfad;

// The web page is stored as text in the flash. Each button calls an address.
const char KOPF[] = R"(<!DOCTYPE html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width"><title>LED</title>
<style>
body { font: 20px sans-serif; text-align: center; margin-top: 40px }
a { display: inline-block; margin: 10px; padding: 16px 30px; border-radius: 12px;
    background: #1769e0; color: white; text-decoration: none }
</style>
<h1>My LED</h1>
<a href="/on">LED on</a> <a href="/off">LED off</a>
)";

void setup() {
  pinMode(P_LED, OUTPUT);
  Serial.begin(9600);
  Serial.println(wlan.begin("SchoolNet", "password") ? "Wi-Fi: ok" : "Wi-Fi: error");
  Serial.println(wlan.server(8081) ? "Web server: ok" : "Web server: error");
}

void loop() {
  if (wlan.request(pfad)) {                      // a browser asks
    if (pfad == "/on")  digitalWrite(P_LED, HIGH);
    if (pfad == "/off") digitalWrite(P_LED, LOW);

    String zustand = digitalRead(P_LED) ? "on" : "off";
    wlan.answer(KOPF + ("<p>The LED is <b>" + zustand + "</b>."));
  }
}
