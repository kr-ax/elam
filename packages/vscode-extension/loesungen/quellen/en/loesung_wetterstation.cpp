#include <Arduino.h>

// =====================================================================================
// Weather station with MQTT – sample solution = stage 5 (scenario “Weather station with MQTT (UART + Wi-Fi module)” in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino framework (STM32duino, new core 3.x)
// =====================================================================================
//
// The weather station measures temperature, brightness, wind and rain and sends the values by MQTT to a
// broker. To do so, the controller talks over UART (Serial1) to an ESP32-C3 Wi-Fi module (ESP-AT firmware):
// it sends lines of text (AT commands, ending with CR LF), the module replies with OK or ERROR.
// A display hangs in the house (client “anzeige”), an app runs on the phone (client “app”).
// Both have subscribed to “wetter/#”. The app can send a new measuring interval under “wetter/intervall”.
//
// Pin assignment (from the microcontroller’s point of view):
//
//   PA0  (A0)   input    TMP36: U = 0.5 V + 10 mV/°C · T
//   PA1  (A1)   input    light sensor: 0 … 3.3 V ≙ 0 … 100 %
//   PC7  (D9)   input    anemometer, reed switch to GND: 1 pulse/s ≙ 2.4 km/h      → INPUT_PULLUP
//   PA10 (D2)   input    rain gauge, reed switch to GND: 1 pulse ≙ 0.2794 mm        → INPUT_PULLUP
//   PB6  (D1)   output   TX of USART1 → RX of the Wi-Fi module
//   PB7  (D0)   input    RX of USART1 ← TX of the Wi-Fi module   (115200 baud, 8N1)
//
// Broker: 192.168.1.10, port 1883 (MQTT 3.1.1). Important AT commands (ESP-AT, LinkID always 0):
//   AT+MQTTUSERCFG=0,1,"<client ID>","","",0,0,""                         set the client ID
//   AT+MQTTCONNCFG=0,<keepalive>,0,"<will topic>","<will message>",<QoS>,<retain>   keepalive + last will
//   AT+MQTTCONN=0,"192.168.1.10",1883,1                                  connect to the broker
//   AT+MQTTPUB=0,"<topic>","<message>",<QoS>,<retain>                    publish
//   AT+MQTTSUB=0,"<topic>",<QoS>                                         subscribe
//   Incoming message:  +MQTTSUBRECV:0,"<topic>",<length>,<message>
//
// Set STUFE (stage) to 1 … 5, build and load the firmware.elf into the simulator. Area “MQTT”: look at sequence and packets.
//
//  STAGE 1: Connect to the broker (client ID “wetterstation”) and publish the temperature every 10 s
//                    under “wetter/temperatur” (QoS 0, without retain).
//  STAGE 2: Publish all four readings with separate topics (wetter/temperatur, wetter/wind, wetter/regen,
//                    wetter/helligkeit) – with retain, so that a new subscriber gets the last value immediately.
//  STAGE 3: QoS 1: after connecting, send “online” under “wetter/status” and all readings with QoS 1 (and
//                    retain). Find the acknowledgement PUBACK in the area MQTT → Sequence.
//  STAGE 4: Subscribe to “wetter/intervall” (QoS 1) and take over the measuring interval from the message.
//                    Hint: the app sends it with the button “send to wetter/intervall”.
//  STAGE 5: ★ Last will: keepalive 20 s, will topic “wetter/status” with “offline” (QoS 1, retain).
//                    From 60 km/h wind, send “Sturm” (storm) once under “wetter/warnung” with QoS 2.
//                    Then “Cut power to the Wi-Fi module” and watch when the broker sends the last will.
#define STUFE 5   // sample solution: all stages

// ---------------- Setup (complete) ----------------
// New STM32duino core (3.x): Uart; older cores (up to 2.12): HardwareSerial Serial1(PB7, PB6);
Uart Serial1(PB7, PB6);             // RX = PB7, TX = PB6 → Wi-Fi module
const int P_TEMP  = A0;             // PA0
const int P_LICHT = A1;             // PA1
const int P_WIND  = D9;             // PC7
const int P_REGEN = D2;             // PA10

volatile unsigned long windImpulse = 0;
volatile unsigned long regenImpulse = 0;
void isrWind()  { windImpulse++; }
void isrRegen() { regenImpulse++; }

unsigned long intervallMs = 10000;  // measuring interval in ms

// Tenths as text: 124 → "12.4", -35 → "-3.5" (saves memory compared with float)
String zehntel(long z) {
  String s = z < 0 ? "-" : "";
  if (z < 0) z = -z;
  return s + String(z / 10) + "." + String(z % 10);
}
// TMP36: U in mV = x · 3300 / 4095 (rounded); T in 1/10 °C = U − 500 mV (10 mV/°C, 500 mV at 0 °C)
long temperaturZehntel() { return (analogRead(P_TEMP) * 3300L + 2047) / 4095 - 500; }
int helligkeitProzent()  { return map(analogRead(P_LICHT), 0, 4095, 0, 100); }
// Wind from the pulses since the last call: v = n / t · 2.4 km/h, in 1/10 km/h
unsigned long windSeit = 0;
long windZehntelKmh() {
  noInterrupts(); unsigned long n = windImpulse; windImpulse = 0; interrupts();
  unsigned long jetzt = millis(), ms = jetzt - windSeit;
  windSeit = jetzt;
  return ms ? (long)(n * 24000UL / ms) : 0;
}
// Rain since the start in 1/10 mm: n · 0.2794 mm
long regenZehntelMm() {
  noInterrupts(); unsigned long n = regenImpulse; interrupts();
  return (long)(n * 2794UL / 1000);
}

void nachricht(String topic, String wert);   // further down: what happens on +MQTTSUBRECV

// Read a line from the Wi-Fi module (without CR LF); true if a complete line is there
String puffer = "";
bool zeileLesen(String &z) {
  while (Serial1.available() > 0) {
    char c = Serial1.read();
    if (c == '\n') { z = puffer; puffer = ""; return true; }
    if (c != '\r') puffer += c;
  }
  return false;
}
// Evaluate messages of the module that arrive without a command: +MQTTSUBRECV:0,"<topic>",<length>,<message>
void meldung(String z) {
  if (z.startsWith("+MQTTSUBRECV:")) {
    int a = z.indexOf('"');
    int b = z.indexOf('"', a + 1);
    int k = z.indexOf(',', b + 2);           // comma after the length
    nachricht(z.substring(a + 1, b), z.substring(k + 1));
  }
}
// Send an AT command and wait for the reply (default: OK). true = reply received.
bool sendeAT(String befehl, String warteAuf = "OK", unsigned long ms = 5000) {
  // First to the console, then to the module: if the console buffer is full (64 characters), println() waits.
  // If the reply arrived during that time, the receive buffer of Serial1 would overflow and characters would be lost.
  Serial.println(befehl);
  Serial1.print(befehl);
  Serial1.print("\r\n");                     // ESP-AT needs CR LF at the end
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
  Serial.println("  -> no reply");
  return false;
}
void wlanVerbinden() {
  sendeAT("AT");
  sendeAT("AT+CWMODE=1");                                   // station: join a Wi-Fi network
  sendeAT("AT+CWJAP=\"Schule\",\"geheim\"", "OK", 15000);   // SSID, password
}
// -------------------------------------------------------

// Publish a message: AT+MQTTPUB=0,"<topic>","<message>",<QoS>,<retain>
bool veroeffentlichen(String topic, String wert, int qos, int retain) {
  return sendeAT("AT+MQTTPUB=0,\"" + topic + "\",\"" + wert + "\"," + String(qos) + "," + String(retain));
}

void mqttStarten() {
  sendeAT("AT+MQTTUSERCFG=0,1,\"wetterstation\",\"\",\"\",0,0,\"\"");
#if STUFE >= 5
  sendeAT("AT+MQTTCONNCFG=0,20,0,\"wetter/status\",\"offline\",1,1");   // keepalive 20 s, last will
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
    Serial.print("New measuring interval: ");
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
  if (w < 500) sturmGemeldet = false;        // report again only after the wind has dropped
#endif
#endif
}

unsigned long letzte = 0;

void setup() {
  Serial.begin(9600);                        // console
  Serial1.begin(115200);                     // Wi-Fi module: 115200 baud, 8N1
  analogReadResolution(12);
  pinMode(P_WIND, INPUT_PULLUP);
  pinMode(P_REGEN, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(P_WIND), isrWind, FALLING);
  attachInterrupt(digitalPinToInterrupt(P_REGEN), isrRegen, FALLING);
  windSeit = millis();
  delay(200);                                // module is ready
  wlanVerbinden();
  mqttStarten();
  letzte = millis() - intervallMs;           // send the first measurement right away
}

void loop() {
  String z;
  while (zeileLesen(z)) meldung(z);          // e.g. +MQTTSUBRECV
  unsigned long jetzt = millis();
  if (jetzt - letzte >= intervallMs) {
    letzte = jetzt;
    messenUndSenden();
  }
  delay(10);                                 // sampling time: makes the simulator faster
}
