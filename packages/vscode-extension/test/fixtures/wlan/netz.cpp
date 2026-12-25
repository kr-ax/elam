#include <Arduino.h>
#include <ElamWlan.h>
Uart Serial1(PB7, PB6);
ElamWlan wlan(Serial1);
String wert, topic, text, pfad;
// Testprogramm für test/wlan.test.ts, Projekt wie sketches/aufbau-wlan; die Gegenstellen öffnet der Test auf diesem Rechner
#ifndef HOST
#define HOST "127.0.0.1"
#endif
void z(const char* n, bool ok) { Serial.print(n); Serial.println(ok ? " ok" : " FEHLER"); }
void setup() {
  Serial.begin(9600);
  z("begin", wlan.begin("Schulnetz", "pass,wort\"1"));
  Serial.println(wlan.ip());
  z("get", wlan.get("http://" HOST ":18080/wert?a=1,2", wert)); Serial.println(wert);
  z("get404", wlan.get("http://" HOST ":18080/weg", wert));
  z("post", wlan.post("http://" HOST ":18080/post", "{\"t\": 21.5}", wert)); Serial.println(wert);
  z("gross", wlan.get("http://" HOST ":18080/gross", wert)); Serial.println(wert.length());
  z("tcp", wlan.connect(HOST, 15000)); z("send", wlan.send("Hallo\nWelt"));
  for (uint32_t t = millis(); millis() - t < 2000;) if (wlan.read(text)) { Serial.print("tcp: "); Serial.println(text); break; }
  wlan.close();
  z("udp", wlan.connectUdp(HOST, 15001)); z("send", wlan.send("Ping"));
  for (uint32_t t = millis(); millis() - t < 2000;) if (wlan.read(text)) { Serial.print("udp: "); Serial.println(text); break; }
  wlan.close();
  z("zu", wlan.connect(HOST, 15999));
  z("mqtt", wlan.mqtt(HOST, "gruppe1", 18883));
  z("sub", wlan.subscribe("k/licht"));
  z("server", wlan.server(18081));
}
void loop() {
  static uint32_t t = 0; static int n = 0;
  if (wlan.receive(topic, text)) { Serial.print(topic); Serial.print(" = "); Serial.println(text); }
  if (wlan.request(pfad)) { Serial.print("Seite "); Serial.println(pfad); wlan.answer("<h1>Pfad " + pfad + "</h1>"); }
  if (millis() - t >= 500) { t = millis(); if (!wlan.publish("k/temp", "21,\"" + String(n++) + "\" °C")) Serial.println("pub FEHLER"); }
}
