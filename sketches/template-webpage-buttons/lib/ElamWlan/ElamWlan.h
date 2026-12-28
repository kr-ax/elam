#pragma once
#include <Arduino.h>
/*
 * ElamWlan – easy use of the Wi-Fi module ESP32-C3 with AT firmware (ESP-AT) on a UART.
 * Copyright (c) 2026 Alexander Kramer, GNU GPL version 3 or later (GPL-3.0-or-later)
 *
 *   Uart Serial1(PB7, PB6);        // RX = PB7 to 7, TX = PB6 to 6 of the module
 *   ElamWlan wlan(Serial1);
 *
 * All functions with bool return true if it worked.
 */
class ElamWlan {
 public:
  explicit ElamWlan(HardwareSerial& uart) : s(uart) {}

  bool begin(const char* netz, const char* passwort);        // restart the module and connect to the Wi-Fi
  String ip();                                               // address of the module

  // web pages and web services (http:// and https://)
  bool get(const char* url, String& antwort);                // fetch
  bool post(const char* url, const String& daten, String& antwort);   // send data
  bool post(const char* url, const String& daten) { String a; return post(url, daten, a); }

  // MQTT
  bool mqtt(const char* broker, const char* name, uint16_t port = 1883, const char* benutzer = "", const char* passwort = "");
  bool publish(const char* topic, const String& text, bool retain = false);
  bool subscribe(const char* topic);
  bool receive(String& topic, String& text);                 // true = new message

  // free connection to an address
  bool connect(const char* host, uint16_t port) { return start("TCP", host, port); }
  bool connectUdp(const char* host, uint16_t port) { return start("UDP", host, port); }
  bool send(const String& text);
  bool read(String& text);                                   // true = text has arrived
  void close();

  // your own web server
  bool server(uint16_t port = 80);
  bool request(String& pfad);                                // true = a browser asks, e.g. for "/on"
  bool answer(const String& html);                           // answer to this browser

 private:
  static const int EIGEN = 4, SRV = 4, MERK = 8;             // connection 4 = own, 0 … 3 = browser
  HardwareSerial& s;
  String z, topics[MERK], texte[MERK], pfade[SRV];
  String* ziel = nullptr;                                    // data from the network goes there
  uint32_t zeit[SRV] = {};                                   // connected or answered at …, 0 = nobody
  bool fertig[SRV] = {};
  uint8_t stumm = 2;                                         // 0 = module answers, 1 = last answer missing, 2 = begin() missing
  int da[EIGEN + 1] = {}, gelesen = 0;                       // this many characters are waiting in the module
  uint8_t erste = 0, anzahl = 0;
  int8_t fragt = -1, zuletzt = 0;                            // browser asking right now, and the last one
  int zeichen(uint32_t ms);
  bool neues();
  void lies();
  void daten(String* wohin, int n);
  bool zeile(uint32_t ms);
  bool warte(uint32_t ms);
  bool bereit();
  void befehl(const char* t);
  void feld(const char* t);
  void nummer(int n);
  bool hole(String& wohin);
  bool start(const char* art, const char* host, uint16_t port);
  bool sende(int nr, const String& kopf, const String& text);
  void abholen(int nr, String* wohin, int n);
  bool antworte(const char* status, const String& html);
};
