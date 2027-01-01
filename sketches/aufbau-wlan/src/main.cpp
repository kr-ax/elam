#include <Arduino.h>
#include <PinWlan.h>

// Temperatur und LED über das Netz (Versuchsaufbau aufbau.machinula):
// - alle 5 s schickt das Programm die Temperatur an den Broker,
// - der Taster B1 schickt "an" oder "aus", die LED schaltet erst, wenn die Nachricht vom Broker zurückkommt,
// - der eigene Webserver zeigt die Temperatur und zwei Knöpfe (nur mit „Echtes Netz“ erreichbar).

const char* NETZ     = "Schulnetz";              // Name und Passwort deines WLANs, in Machinula klappt jedes
const char* PASSWORT = "passwort";
const char* BROKER   = "test.mosquitto.org";     // öffentlicher Test-Broker: jeder kann mitlesen
const char* NAME     = "klasse-4711-gruppe1";    // eigener Name je Gruppe
const char* T_TEMP   = "klasse-4711/gruppe1/temp";
const char* T_LICHT  = "klasse-4711/gruppe1/licht";

const int P_TEMP = A0;    // TMP36
const int P_LED  = D7;
const int P_B1   = PC13;  // Taster B1, gedrückt = LOW

Uart Serial1(PB7, PB6);   // RX = PB7 an 7, TX = PB6 an 6 des Moduls
PinWlan wlan(Serial1);

String topic, text, pfad;
unsigned long letzteMessung = 0;
bool b1Vorher = HIGH;

String temperatur() {                               // Text wie "21.5"
  int zehntel = analogRead(P_TEMP) * 3300L / 4095 - 500;    // TMP36: 500 mV + 10 mV je °C, also 1 mV = 0,1 °C
  String vorzeichen = zehntel < 0 ? "-" : "";
  zehntel = abs(zehntel);
  return vorzeichen + zehntel / 10 + "." + zehntel % 10;    // String(float) braucht viel mehr Flash
}

void melde(const char* was, bool ok) {
  Serial.print(was);
  Serial.println(ok ? ": ok" : ": Fehler");
}

void setup() {
  Serial.begin(9600);
  analogReadResolution(12);
  pinMode(P_LED, OUTPUT);
  pinMode(P_B1, INPUT_PULLUP);

  melde("WLAN", wlan.begin(NETZ, PASSWORT));
  melde("Broker", wlan.mqtt(BROKER, NAME));
  melde("Abo", wlan.subscribe(T_LICHT));
  melde("Webserver", wlan.server(80));
}

void loop() {
  if (wlan.receive(topic, text)) {                 // Nachricht vom Broker
    Serial.println(topic + " = " + text);
    digitalWrite(P_LED, text == "an");
  }

  bool b1 = digitalRead(P_B1);
  if (b1 == LOW && b1Vorher == HIGH) {             // B1 gerade gedrückt
    wlan.publish(T_LICHT, digitalRead(P_LED) ? "aus" : "an");
  }
  b1Vorher = b1;

  if (millis() - letzteMessung >= 5000) {
    letzteMessung = millis();
    if (!wlan.publish(T_TEMP, temperatur())) {
      Serial.println("Broker weg, neuer Versuch");
      if (wlan.mqtt(BROKER, NAME)) wlan.subscribe(T_LICHT);
    }
  }

  if (wlan.request(pfad)) {                        // ein Browser fragt
    if (pfad == "/an")  digitalWrite(P_LED, HIGH);
    if (pfad == "/aus") digitalWrite(P_LED, LOW);
    wlan.answer("<h1>" + temperatur() + " &deg;C</h1><a href='/an'>LED an</a> <a href='/aus'>LED aus</a>");
  }
}
