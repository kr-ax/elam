// Kopie von loesungen/loesung_wetterstation.cpp – Musterlösung Wetterstation mit MQTT (0.16.0).
#include <Arduino.h>

// =====================================================================================
// Wetterstation mit MQTT – Musterlösung = Stufe 5 (Szenario „Wetterstation mit MQTT (UART + WLAN-Modul)“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino, neuer Kern 3.x)
// =====================================================================================
//
// Die Wetterstation misst Temperatur, Helligkeit, Wind und Regen und schickt die Werte per MQTT an einen
// Broker. Der Controller spricht dazu über UART (Serial1) mit einem WLAN-Modul ESP32-C3 (ESP-AT-Firmware):
// Er sendet Textzeilen (AT-Befehle, Ende mit CR LF), das Modul antwortet mit OK oder ERROR.
// Im Haus hängt eine Anzeige (Client „anzeige“), auf dem Handy läuft eine App (Client „app“).
// Beide haben „wetter/#“ abonniert. Die App kann unter „wetter/intervall“ ein neues Messintervall schicken.
//
// Pinbelegung (aus Sicht des Mikrocontrollers):
//
//   PA0  (A0)   Eingang  TMP36: U = 0,5 V + 10 mV/°C · T
//   PA1  (A1)   Eingang  Lichtsensor: 0 … 3,3 V ≙ 0 … 100 %
//   PC7  (D9)   Eingang  Anemometer, Reedkontakt gegen GND: 1 Impuls/s ≙ 2,4 km/h   → INPUT_PULLUP
//   PA10 (D2)   Eingang  Regenwippe, Reedkontakt gegen GND: 1 Impuls ≙ 0,2794 mm     → INPUT_PULLUP
//   PB6  (D1)   Ausgang  TX von USART1 → RX des WLAN-Moduls
//   PB7  (D0)   Eingang  RX von USART1 ← TX des WLAN-Moduls   (115200 Baud, 8N1)
//
// Broker: 192.168.1.10, Port 1883 (MQTT 3.1.1). Wichtige AT-Befehle (ESP-AT, LinkID immer 0):
//   AT+MQTTUSERCFG=0,1,"<Client-ID>","","",0,0,""                         Client-ID festlegen
//   AT+MQTTCONNCFG=0,<Keepalive>,0,"<Will-Topic>","<Will-Nachricht>",<QoS>,<Retain>   Keepalive + Last Will
//   AT+MQTTCONN=0,"192.168.1.10",1883,1                                  mit dem Broker verbinden
//   AT+MQTTPUB=0,"<Topic>","<Nachricht>",<QoS>,<Retain>                  veröffentlichen
//   AT+MQTTSUB=0,"<Topic>",<QoS>                                         abonnieren
//   Ankommende Nachricht:  +MQTTSUBRECV:0,"<Topic>",<Länge>,<Nachricht>
//
// Stelle STUFE auf 1 … 5, baue und lade die firmware.elf in den Simulator. Bereich „MQTT“: Ablauf und Pakete ansehen.
//
//  STUFE 1: Mit dem Broker verbinden (Client-ID „wetterstation“) und alle 10 s die Temperatur
//           unter „wetter/temperatur“ veröffentlichen (QoS 0, ohne Retain).
//  STUFE 2: Alle vier Messwerte mit eigenen Topics veröffentlichen (wetter/temperatur, wetter/wind, wetter/regen,
//           wetter/helligkeit) – mit Retain, damit ein neuer Abonnent den letzten Wert sofort bekommt.
//  STUFE 3: QoS 1: nach dem Verbinden „online“ unter „wetter/status“ und alle Messwerte mit QoS 1 (und Retain)
//           senden. Im Bereich MQTT → Ablauf die Quittung PUBACK finden.
//  STUFE 4: „wetter/intervall“ abonnieren (QoS 1) und das Messintervall aus der Nachricht übernehmen.
//           Tipp: Die App sendet es über den Knopf „an wetter/intervall senden“.
//  STUFE 5: ★ Last Will: Keepalive 20 s, Will-Topic „wetter/status“ mit „offline“ (QoS 1, Retain).
//           Ab 60 km/h Wind einmal „Sturm“ unter „wetter/warnung“ mit QoS 2 senden.
//           Danach „WLAN-Modul stromlos machen“ und beobachten, wann der Broker den Last Will verschickt.
#define STUFE 5   // Musterlösung: alle Stufen

// ---------------- Einrichtung (fertig) ----------------
// Neuer STM32duino-Kern (3.x): Uart; ältere Kerne (bis 2.12): HardwareSerial Serial1(PB7, PB6);
Uart Serial1(PB7, PB6);             // RX = PB7, TX = PB6 → WLAN-Modul
const int P_TEMP  = A0;             // PA0
const int P_LICHT = A1;             // PA1
const int P_WIND  = D9;             // PC7
const int P_REGEN = D2;             // PA10

volatile unsigned long windImpulse = 0;
volatile unsigned long regenImpulse = 0;
void isrWind()  { windImpulse++; }
void isrRegen() { regenImpulse++; }

unsigned long intervallMs = 10000;  // Messintervall in ms

// Zehntel als Text: 124 → "12.4", -35 → "-3.5" (spart Speicher gegenüber float)
String zehntel(long z) {
  String s = z < 0 ? "-" : "";
  if (z < 0) z = -z;
  return s + String(z / 10) + "." + String(z % 10);
}
// TMP36: U in mV = x · 3300 / 4095 (gerundet); T in 1/10 °C = U − 500 mV (10 mV/°C, 500 mV bei 0 °C)
long temperaturZehntel() { return (analogRead(P_TEMP) * 3300L + 2047) / 4095 - 500; }
int helligkeitProzent()  { return map(analogRead(P_LICHT), 0, 4095, 0, 100); }
// Wind aus den Impulsen seit dem letzten Aufruf: v = n / t · 2,4 km/h, in 1/10 km/h
unsigned long windSeit = 0;
long windZehntelKmh() {
  noInterrupts(); unsigned long n = windImpulse; windImpulse = 0; interrupts();
  unsigned long jetzt = millis(), ms = jetzt - windSeit;
  windSeit = jetzt;
  return ms ? (long)(n * 24000UL / ms) : 0;
}
// Regen seit dem Start in 1/10 mm: n · 0,2794 mm
long regenZehntelMm() {
  noInterrupts(); unsigned long n = regenImpulse; interrupts();
  return (long)(n * 2794UL / 1000);
}

void nachricht(String topic, String wert);   // weiter unten: was bei +MQTTSUBRECV passiert

// Eine Zeile vom WLAN-Modul lesen (ohne CR LF); true, wenn eine vollständige Zeile da ist
String puffer = "";
bool zeileLesen(String &z) {
  while (Serial1.available() > 0) {
    char c = Serial1.read();
    if (c == '\n') { z = puffer; puffer = ""; return true; }
    if (c != '\r') puffer += c;
  }
  return false;
}
// Meldungen des Moduls auswerten, die ohne Befehl kommen: +MQTTSUBRECV:0,"<Topic>",<Länge>,<Nachricht>
void meldung(String z) {
  if (z.startsWith("+MQTTSUBRECV:")) {
    int a = z.indexOf('"');
    int b = z.indexOf('"', a + 1);
    int k = z.indexOf(',', b + 2);           // Komma hinter der Länge
    nachricht(z.substring(a + 1, b), z.substring(k + 1));
  }
}
// AT-Befehl senden und auf die Antwort warten (Standard: OK). true = Antwort kam.
bool sendeAT(String befehl, String warteAuf = "OK", unsigned long ms = 5000) {
  // Erst auf die Konsole, dann ans Modul: Ist der Puffer der Konsole voll (64 Zeichen), wartet println().
  // Käme die Antwort in dieser Zeit, liefe der Empfangspuffer von Serial1 über und Zeichen gingen verloren.
  Serial.println(befehl);
  Serial1.print(befehl);
  Serial1.print("\r\n");                     // ESP-AT braucht CR LF am Ende
  unsigned long t0 = millis();
  String z;
  while (millis() - t0 < ms) {
    if (zeileLesen(z)) {
      if (z == warteAuf) return true;
      if (z == "ERROR") { Serial.println("  -> ERROR"); return false; }
      meldung(z);
    }
    delay(1);
  }
  Serial.println("  -> keine Antwort");
  return false;
}
void wlanVerbinden() {
  sendeAT("AT");
  sendeAT("AT+CWMODE=1");                                   // Station: in ein WLAN einbuchen
  sendeAT("AT+CWJAP=\"Schule\",\"geheim\"", "OK", 15000);   // SSID, Passwort
}
// -------------------------------------------------------

// Nachricht veröffentlichen: AT+MQTTPUB=0,"<Topic>","<Nachricht>",<QoS>,<Retain>
bool veroeffentlichen(String topic, String wert, int qos, int retain) {
  return sendeAT("AT+MQTTPUB=0,\"" + topic + "\",\"" + wert + "\"," + String(qos) + "," + String(retain));
}

void mqttStarten() {
  sendeAT("AT+MQTTUSERCFG=0,1,\"wetterstation\",\"\",\"\",0,0,\"\"");
#if STUFE >= 5
  sendeAT("AT+MQTTCONNCFG=0,20,0,\"wetter/status\",\"offline\",1,1");   // Keepalive 20 s, Last Will
#endif
  sendeAT("AT+MQTTCONN=0,\"192.168.1.10\",1883,1");
#if STUFE >= 3
  veroeffentlichen("wetter/status", "online", 1, 1);
#endif
#if STUFE >= 4
  sendeAT("AT+MQTTSUB=0,\"wetter/intervall\",1");
#endif
}

void nachricht(String topic, String wert) {
#if STUFE >= 4
  if (topic == "wetter/intervall") {
    long s = wert.toInt();
    if (s >= 2 && s <= 3600) intervallMs = s * 1000UL;
    Serial.print("Neues Messintervall: ");
    Serial.print(s);
    Serial.println(" s");
  }
#endif
}

bool sturmGemeldet = false;

void messenUndSenden() {
  long t = temperaturZehntel();
#if STUFE == 1
  veroeffentlichen("wetter/temperatur", zehntel(t), 0, 0);
#else
  long w = windZehntelKmh();
  long r = regenZehntelMm();
  int h = helligkeitProzent();
#if STUFE == 2
  const int QOS = 0;
#else
  const int QOS = 1;
#endif
  veroeffentlichen("wetter/temperatur", zehntel(t), QOS, 1);
  veroeffentlichen("wetter/wind", zehntel(w), QOS, 1);
  veroeffentlichen("wetter/regen", zehntel(r), QOS, 1);
  veroeffentlichen("wetter/helligkeit", String(h), QOS, 1);
#if STUFE >= 5
  if (w >= 600 && !sturmGemeldet) { veroeffentlichen("wetter/warnung", "Sturm", 2, 0); sturmGemeldet = true; }
  if (w < 500) sturmGemeldet = false;        // erst nach Abflauen wieder melden
#endif
#endif
}

unsigned long letzte = 0;

void setup() {
  Serial.begin(9600);                        // Konsole
  Serial1.begin(115200);                     // WLAN-Modul: 115200 Baud, 8N1
  analogReadResolution(12);
  pinMode(P_WIND, INPUT_PULLUP);
  pinMode(P_REGEN, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(P_WIND), isrWind, FALLING);
  attachInterrupt(digitalPinToInterrupt(P_REGEN), isrRegen, FALLING);
  windSeit = millis();
  delay(200);                                // Modul ist bereit
  wlanVerbinden();
  mqttStarten();
  letzte = millis() - intervallMs;           // gleich die erste Messung senden
}

void loop() {
  String z;
  while (zeileLesen(z)) meldung(z);          // z. B. +MQTTSUBRECV
  unsigned long jetzt = millis();
  if (jetzt - letzte >= intervallMs) {
    letzte = jetzt;
    messenUndSenden();
  }
  delay(10);                                 // Abtastzeit: macht den Simulator schneller
}
