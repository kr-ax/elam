#include "ElamWlan.h"

static const unsigned int MAX_TEXT = 1500;    // längere Antworten werden abgeschnitten

// ---------- Empfang ----------
int ElamWlan::zeichen(uint32_t ms) {
  for (uint32_t t = millis(); millis() - t < ms;) if (s.available()) return s.read();
  return -1;
}
void ElamWlan::daten(String* ziel, int n) {
  while (n-- > 0) {
    int c = zeichen(1000);
    if (c < 0) return;
    if (ziel && ziel->length() < MAX_TEXT) *ziel += (char)c;
  }
}
// Eine Zeile oder eine Meldung mit Daten lesen; false = in dieser Zeit kam nichts
bool ElamWlan::zeile(uint32_t ms) {
  z = "";
  for (;;) {
    int c = zeichen(ms);
    if (c < 0) return false;
    if (c == '\r' || (c == '\n' && !z.length())) continue;
    if (c == '\n') break;
    z += (char)c;
    if (z == ">") return true;
    if (c == ':' && z.startsWith("+IPD,")) {                  // +IPD,<Verbindung>,<Länge>:<Daten>
      int nr = z.charAt(5) - '0', n = z.substring(7).toInt();
      if (nr == EIGEN) daten(&tcp, n);
      else if (nr >= 0 && nr < SRV) {
        String a;
        daten(&a, n);
        if (a.startsWith("GET ") || a.startsWith("POST ")) {  // GET /pfad HTTP/1.1
          int i = a.indexOf(' ') + 1;
          pfade[nr] = a.substring(i, a.indexOf(' ', i));
        }
      }
      return true;
    }
    if (c == ',' && z.startsWith("+HTTPC")) {                 // +HTTPCLIENT:<Länge>,<Daten>
      daten(&http, z.substring(z.indexOf(':') + 1).toInt());
      return true;
    }
    if (c == ',' && z.startsWith("+MQTTSUBRECV")) {           // +MQTTSUBRECV:0,"topic",<Länge>,<Text>
      int a = z.indexOf('"'), b = z.lastIndexOf('"');
      if (b <= a || (int)z.length() < b + 4) continue;
      String text;
      daten(&text, z.substring(b + 2).toInt());
      if (anzahl == MERK) { erste = (erste + 1) % MERK; anzahl--; }   // voll: die älteste fällt weg
      int k = (erste + anzahl++) % MERK;
      topics[k] = z.substring(a + 1, b);
      texte[k] = text;
      return true;
    }
  }
  if (z.endsWith(",CLOSED") && z.charAt(0) >= '0' && z.charAt(0) < '0' + SRV) { int k = z.charAt(0) - '0'; pfade[k] = ""; zu |= 1 << k; }
  return true;
}
bool ElamWlan::warte(uint32_t ms) {
  while (zeile(ms)) {
    if (z == "OK" || z == "SEND OK" || z == "ALREADY SUBSCRIBE") return true;
    if (z == "ERROR" || z == "FAIL" || z == "SEND FAIL") return false;
  }
  return false;
}
bool ElamWlan::bereit() {                                     // auf „>“ warten
  while (zeile(2000)) { if (z == ">") return true; if (z == "ERROR") return false; }
  return false;
}
void ElamWlan::feld(const char* t) {                          // "Text", Sonderzeichen mit \ davor
  s.write('"');
  for (; *t; t++) { if (*t == '"' || *t == ',' || *t == '\\') s.write('\\'); s.write(*t); }
  s.write('"');
}

// ---------- WLAN ----------
bool ElamWlan::begin(const char* netz, const char* passwort) {
  s.begin(115200);
  bool da = false;
  for (int i = 0; i < 10 && !da; i++) { s.print("AT\r\n"); da = warte(500); }
  if (!da) return false;
  s.print("AT+RST\r\n");
  while (zeile(3000) && z != "ready") {}
  s.print("ATE0\r\n"); warte(1000);
  s.print("AT+CWMODE=1\r\n"); warte(1000);
  s.print("AT+CIPMUX=1\r\n"); warte(1000);
  s.print("AT+CWJAP="); feld(netz); s.write(','); feld(passwort); s.print("\r\n");
  return warte(20000);
}
String ElamWlan::ip() {
  String a;
  s.print("AT+CIFSR\r\n");
  while (zeile(1000) && z != "OK" && z != "ERROR")
    if (z.startsWith("+CIFSR:STAIP,")) a = z.substring(14, z.length() - 1);
  return a;
}

// ---------- Web ----------
bool ElamWlan::get(const char* url, String& antwort) {
  http = "";
  s.print("AT+HTTPCLIENT=2,0,"); feld(url); s.print(strncmp(url, "https", 5) ? ",,,1\r\n" : ",,,2\r\n");
  bool ok = warte(15000);
  antwort = http; http = "";
  return ok;
}
bool ElamWlan::post(const char* url, const String& daten, String& antwort) {
  http = "";
  s.print("AT+HTTPCPOST="); feld(url); s.write(','); s.print(daten.length());
  if (daten.startsWith("{")) s.print(",1,\"Content-Type: application/json\"");
  s.print("\r\n");
  if (!bereit()) return false;
  s.print(daten);
  bool ok = warte(15000);
  antwort = http; http = "";
  return ok;
}

// ---------- MQTT ----------
bool ElamWlan::mqtt(const char* broker, const char* name, uint16_t port, const char* benutzer, const char* passwort) {
  s.print("AT+MQTTCLEAN=0\r\n"); warte(2000);
  s.print("AT+MQTTUSERCFG=0,"); s.print(port == 8883 ? "2," : "1,");   // 8883 = verschlüsselt
  feld(name); s.write(','); feld(benutzer); s.write(','); feld(passwort); s.print(",0,0,\"\"\r\n");
  if (!warte(1000)) return false;
  s.print("AT+MQTTCONN=0,"); feld(broker); s.write(','); s.print(port); s.print(",1\r\n");
  return warte(15000);
}
bool ElamWlan::publish(const char* topic, const String& text, bool retain) {
  s.print("AT+MQTTPUB=0,"); feld(topic); s.write(','); feld(text.c_str()); s.print(retain ? ",0,1\r\n" : ",0,0\r\n");
  return warte(5000);
}
bool ElamWlan::subscribe(const char* topic) {
  s.print("AT+MQTTSUB=0,"); feld(topic); s.print(",0\r\n");
  return warte(5000);
}
bool ElamWlan::receive(String& topic, String& text) {
  while (!anzahl && s.available()) if (!zeile(100)) break;
  if (!anzahl) return false;
  topic = topics[erste]; text = texte[erste];
  topics[erste] = ""; texte[erste] = "";
  erste = (erste + 1) % MERK; anzahl--;
  return true;
}

// ---------- TCP und UDP ----------
bool ElamWlan::start(const char* art, const char* host, uint16_t port) {
  tcp = "";
  s.print("AT+CIPSTART=4,\""); s.print(art); s.print("\","); feld(host); s.write(','); s.print(port); s.print("\r\n");
  return warte(15000);
}
bool ElamWlan::sende(int nr, const String& text) {
  s.print("AT+CIPSEND="); s.print(nr); s.write(','); s.print(text.length()); s.print("\r\n");
  if (!bereit()) return false;
  s.print(text);
  return warte(10000);
}
bool ElamWlan::send(const String& text) { return text.length() && sende(EIGEN, text); }
bool ElamWlan::read(String& text) {
  while (!tcp.length() && s.available()) if (!zeile(100)) break;
  text = tcp; tcp = "";
  return text.length() > 0;
}
void ElamWlan::close() { s.print("AT+CIPCLOSE=4\r\n"); warte(2000); }

// ---------- Webserver ----------
bool ElamWlan::server(uint16_t port) {
  s.print("AT+CIPSERVER=1,"); s.print(port); s.print("\r\n");
  return warte(2000);
}
bool ElamWlan::request(String& pfad) {
  if (fragt >= 0) answer("");                                 // die letzte Frage blieb ohne Antwort
  while (s.available()) if (!zeile(100)) break;
  for (int k = 0; k < SRV; k++) if (pfade[k].length()) {
    pfad = pfade[k]; pfade[k] = ""; fragt = k;
    if (pfad == "/favicon.ico") { answer(""); continue; }     // Symbol der Seite: gibt es nicht
    return true;
  }
  return false;
}
bool ElamWlan::answer(const String& html) {
  if (fragt < 0) return false;
  int k = fragt;
  fragt = -1;
  String a = html.length() ? "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\n" : "HTTP/1.1 404 Not Found\r\n";
  a += "Connection: close\r\nContent-Length: ";
  a += String(html.length()) + "\r\n\r\n" + html;
  zu &= ~(1 << k);
  bool ok = sende(k, a);
  // Der Browser schließt selbst. Sofort AT+CIPCLOSE träfe sonst manchmal schon seine nächste Verbindung mit derselben Nummer.
  for (uint32_t t = millis(); !(zu >> k & 1) && millis() - t < 300;) if (s.available()) zeile(100);
  if (!(zu >> k & 1)) { s.print("AT+CIPCLOSE="); s.print(k); s.print("\r\n"); warte(2000); }
  return ok;
}
