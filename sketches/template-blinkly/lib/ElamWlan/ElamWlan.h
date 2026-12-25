#pragma once
#include <Arduino.h>
/*
 * ElamWlan – easy use of the Wi-Fi module ESP32-C3 with AT firmware (ESP-AT) on a UART.
 * Copyright (c) 2026 Alexander Kramer, MIT License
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
  static const int EIGEN = 4, SRV = 4, MERK = 4;             // connection 4 = own, 0 … 3 = browser
  HardwareSerial& s;
  String z, tcp, http, topics[MERK], texte[MERK], pfade[SRV];
  uint8_t erste = 0, anzahl = 0;
  int8_t fragt = -1;
  int zeichen(uint32_t ms);
  void daten(String* ziel, int n);
  bool zeile(uint32_t ms);
  bool warte(uint32_t ms);
  bool bereit();
  void feld(const char* t);
  bool start(const char* art, const char* host, uint16_t port);
  bool sende(int nr, const String& text);
};
