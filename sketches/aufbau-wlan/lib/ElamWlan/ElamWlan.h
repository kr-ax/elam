#pragma once
#include <Arduino.h>
/*
 * ElamWlan – WLAN-Modul ESP32-C3 mit AT-Firmware (ESP-AT) an einer UART einfach benutzen.
 * Copyright (c) 2026 Alexander Kramer, GNU GPL Version 3 oder später (GPL-3.0-or-later)
 *
 *   Uart Serial1(PB7, PB6);        // RX = PB7 an 7, TX = PB6 an 6 des Moduls
 *   ElamWlan wlan(Serial1);
 *
 * Alle Funktionen mit bool liefern true, wenn es geklappt hat.
 */
class ElamWlan {
 public:
  explicit ElamWlan(HardwareSerial& uart) : s(uart) {}

  bool begin(const char* netz, const char* passwort);        // Modul neu starten und mit dem WLAN verbinden
  String ip();                                               // Adresse des Moduls

  // Webseiten und Web-Dienste (http:// und https://)
  bool get(const char* url, String& antwort);                // abrufen
  bool post(const char* url, const String& daten, String& antwort);   // Daten hinschicken
  bool post(const char* url, const String& daten) { String a; return post(url, daten, a); }

  // MQTT
  bool mqtt(const char* broker, const char* name, uint16_t port = 1883, const char* benutzer = "", const char* passwort = "");
  bool publish(const char* topic, const String& text, bool retain = false);
  bool subscribe(const char* topic);
  bool receive(String& topic, String& text);                 // true = neue Nachricht

  // freie Verbindung zu einer Adresse
  bool connect(const char* host, uint16_t port) { return start("TCP", host, port); }
  bool connectUdp(const char* host, uint16_t port) { return start("UDP", host, port); }
  bool send(const String& text);
  bool read(String& text);                                   // true = es ist Text angekommen
  void close();

  // eigener Webserver
  bool server(uint16_t port = 80);
  bool request(String& pfad);                                // true = ein Browser fragt, z. B. nach "/an"
  bool answer(const String& html);                           // Antwort an diesen Browser

 private:
  static const int EIGEN = 4, SRV = 4, MERK = 8;             // Verbindung 4 = eigene, 0 … 3 = Browser
  HardwareSerial& s;
  String z, topics[MERK], texte[MERK], pfade[SRV];
  String* ziel = nullptr;                                    // dorthin kommen Daten aus dem Netz
  uint32_t zeit[SRV] = {};                                   // verbunden oder beantwortet um …, 0 = niemand
  bool fertig[SRV] = {};
  uint8_t stumm = 2;                                         // 0 = Modul antwortet, 1 = letzte Antwort fehlt, 2 = begin() fehlt
  int da[EIGEN + 1] = {}, gelesen = 0;                       // so viele Zeichen warten im Modul
  uint8_t erste = 0, anzahl = 0;
  int8_t fragt = -1, zuletzt = 0;                            // Browser, der gerade fragt, und der letzte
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
