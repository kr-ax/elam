#include "ElamWlan.h"

static const unsigned int MAX_TEXT = 1500;    // längere Antworten werden abgeschnitten
static const unsigned int MAX_ZEILE = 1000;   // so lang darf die erste Zeile einer Browser-Anfrage sein

// ---------- Empfang ----------
int ElamWlan::zeichen(uint32_t ms) {
  for (uint32_t t = millis(); millis() - t < ms;) {
    if (s.available()) return s.read();
#ifdef __WFI
    __WFI();                                                  // schlafen bis zum nächsten Interrupt: ein Zeichen oder eine Millisekunde
#endif
  }
  return -1;
}
// Steht etwas an? Zeilenenden zählen nicht, sonst wartet zeile() danach umsonst.
bool ElamWlan::neues() {
  while (s.available() && (s.peek() == '\r' || s.peek() == '\n')) s.read();
  return s.available() > 0;
}
// Meldungen lesen, die schon da sind. Höchstens 20, sonst käme das Programm bei einer Flut von Nachrichten nicht weiter.
void ElamWlan::lies() {
  for (int i = 0; i < 20 && neues() && zeile(100); i++) {}
}
// n Zeichen lesen und an wohin anhängen
void ElamWlan::daten(String* wohin, int n) {
  if (wohin) {
    unsigned int platz = wohin->length() + n;
    wohin->reserve(platz < MAX_TEXT ? platz : MAX_TEXT);
  }
  while (n-- > 0) {
    int c = zeichen(1000);
    if (c < 0) return;
    if (wohin && wohin->length() < MAX_TEXT) *wohin += (char)c;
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
    if (z.length() < 300) z += (char)c;
    if (z == ">") return true;
    if (c != ',') continue;
    if (z.startsWith("+HTTPC") || z.startsWith("+CIPRECVDATA")) {   // +HTTPCLIENT:<Länge>,<Daten>
      gelesen = z.substring(z.indexOf(':') + 1).toInt();
      daten(ziel, gelesen);
      return true;
    }
    if (z.startsWith("+MQTTSUBRECV")) {                       // +MQTTSUBRECV:0,"topic",<Länge>,<Text>
      int a = z.indexOf('"'), b = z.lastIndexOf('"');
      if (b <= a || (int)z.length() < b + 4) continue;
      if (anzahl == MERK) { erste = (erste + 1) % MERK; anzahl--; }   // voll: die älteste fällt weg
      int k = (erste + anzahl++) % MERK;
      topics[k] = z.substring(a + 1, b);
      texte[k] = "";
      daten(&texte[k], z.substring(b + 2).toInt());
      return true;
    }
  }
  if (z.startsWith("+IPD,")) {                                // +IPD,<Verbindung>,<Zeichen, die im Modul warten>
    int nr = z.charAt(5) - '0';
    if (nr >= 0 && nr <= EIGEN) da[nr] = z.substring(7).toInt();
  } else if (z.endsWith(",CONNECT") || z.endsWith(",CLOSED")) {   // <Verbindung>,CONNECT
    int nr = z.charAt(0) - '0';
    if (nr >= 0 && nr <= EIGEN) da[nr] = 0;
    if (nr >= 0 && nr < SRV) {
      pfade[nr] = "";
      zeit[nr] = z.endsWith("T") ? millis() | 1 : 0;
      fertig[nr] = false;
      if (fragt == nr) fragt = -1;
    }
  }
  return true;
}
bool ElamWlan::warte(uint32_t ms) {
  if (stumm) return false;
  while (zeile(ms)) {
    if (z == "OK" || z == "SEND OK") return true;
    if (z == "ERROR" || z == "FAIL" || z == "SEND FAIL") return false;
  }
  stumm = 1;                                                  // keine Antwort: siehe befehl()
  return false;
}
bool ElamWlan::bereit() {                                     // auf „>“ warten
  if (stumm) return false;
  while (zeile(5000)) { if (z == ">") return true; if (z == "ERROR") return false; }
  stumm = 1;
  return false;
}
// Anfang eines Befehls senden. Blieb der letzte ohne Antwort, erst warten, bis das Modul wieder antwortet:
// Sonst gehört jede Antwort zum Befehl davor.
void ElamWlan::befehl(const char* t) {
  for (int i = 0; stumm == 1 && i < 5; i++) {
    for (uint32_t ab = millis(); millis() - ab < 2000 && zeile(300);) {}
    s.print("AT\r\n");
    stumm = 0;
    stumm = !warte(1000);
  }
  s.print("AT+"); s.print(t);
}
void ElamWlan::feld(const char* t) {                          // "Text", Sonderzeichen mit \ davor
  s.write('"');
  for (; *t; t++) { if (*t == '"' || *t == ',' || *t == '\\') s.write('\\'); s.write(*t); }
  s.write('"');
}
void ElamWlan::nummer(int n) { s.print(n); s.print("\r\n"); }

// ---------- WLAN ----------
bool ElamWlan::begin(const char* netz, const char* passwort) {
  s.begin(115200);
  stumm = 1;
  befehl("RST\r\n");
  if (stumm) { stumm = 2; return false; }                     // nicht angeschlossen: Alle Aufrufe melden sofort false
  while (zeile(3000) && z != "ready") {}
  for (int k = 0; k <= EIGEN; k++) { da[k] = 0; if (k < SRV) { zeit[k] = 0; pfade[k] = ""; } }
  fragt = -1;
  s.print("ATE0\r\n"); warte(1000);
  befehl("CWMODE=1\r\n"); warte(1000);
  befehl("CIPMUX=1\r\n"); warte(1000);
  befehl("CIPRECVTYPE=5,1\r\n"); warte(1000);                 // Daten bleiben im Modul, bis das Programm sie abholt
  befehl("CWJAP="); feld(netz); s.write(','); feld(passwort); s.print("\r\n");
  return warte(20000);
}
String ElamWlan::ip() {
  String a;
  befehl("CIFSR\r\n");
  while (zeile(1000) && z != "OK" && z != "ERROR")
    if (z.startsWith("+CIFSR:STAIP,")) a = z.substring(14, z.length() - 1);
  return a;
}

// ---------- Web ----------
bool ElamWlan::get(const char* url, String& antwort) {
  befehl("HTTPCLIENT=2,0,"); feld(url); s.print(strncmp(url, "https", 5) ? ",,,1\r\n" : ",,,2\r\n");
  return hole(antwort);
}
bool ElamWlan::post(const char* url, const String& text, String& antwort) {
  befehl("HTTPCPOST="); feld(url); s.write(','); s.print(text.length());
  if (text.startsWith("{") || text.startsWith("[")) s.print(",1,\"Content-Type: application/json\"");
  s.print("\r\n");
  if (!bereit()) return false;
  s.print(text);
  return hole(antwort);
}
bool ElamWlan::hole(String& wohin) {                          // auf die Antwort warten, Daten nach wohin
  wohin = "";
  ziel = &wohin;
  bool ok = warte(20000);
  ziel = nullptr;
  return ok;
}

// ---------- MQTT ----------
bool ElamWlan::mqtt(const char* broker, const char* name, uint16_t port, const char* benutzer, const char* passwort) {
  befehl("MQTTCLEAN=0\r\n"); warte(5000);
  befehl("MQTTUSERCFG=0,"); s.print(port == 8883 ? "2," : "1,");   // 8883 = verschlüsselt
  feld(name); s.write(','); feld(benutzer); s.write(','); feld(passwort); s.print(",0,0,\"\"\r\n");
  if (!warte(1000)) return false;
  befehl("MQTTCONN=0,"); feld(broker); s.write(','); s.print(port); s.print(",1\r\n");
  return warte(20000);
}
bool ElamWlan::publish(const char* topic, const String& text, bool retain) {
  befehl("MQTTPUB=0,"); feld(topic); s.write(','); feld(text.c_str()); s.print(retain ? ",0,1\r\n" : ",0,0\r\n");
  return warte(12000);
}
bool ElamWlan::subscribe(const char* topic) {
  befehl("MQTTSUB=0,"); feld(topic); s.print(",0\r\n");
  return warte(12000);
}
bool ElamWlan::receive(String& topic, String& text) {
  for (int i = 0; i < 20 && anzahl < MERK && neues() && zeile(100); i++) {}
  if (!anzahl) return false;
  topic = (String&&)topics[erste];                            // übernehmen statt kopieren, das spart RAM
  text = (String&&)texte[erste];
  erste = (erste + 1) % MERK; anzahl--;
  return true;
}

// ---------- TCP und UDP ----------
bool ElamWlan::start(const char* art, const char* host, uint16_t port) {
  close();                                                    // eine alte Verbindung blockiert sonst die Nummer
  befehl("CIPSTART=4,\""); s.print(art); s.print("\","); feld(host); s.write(','); nummer(port);
  return warte(20000);
}
bool ElamWlan::sende(int nr, const String& kopf, const String& text) {
  befehl("CIPSEND="); s.print(nr); s.write(','); nummer(kopf.length() + text.length());
  if (!bereit()) return false;
  s.print(kopf); s.print(text);
  return warte(12000);
}
bool ElamWlan::send(const String& text) { return text.length() && sende(EIGEN, text, ""); }
// Höchstens n Zeichen abholen, die im Modul warten; ohne wohin werden sie verworfen
void ElamWlan::abholen(int nr, String* wohin, int n) {
  befehl("CIPRECVDATA="); s.print(nr); s.write(','); nummer(n);
  gelesen = 0;
  ziel = wohin;
  bool ok = warte(2000);
  ziel = nullptr;
  da[nr] = ok && gelesen < da[nr] ? da[nr] - gelesen : 0;     // den Rest meldet das Modul gleich noch einmal
}
bool ElamWlan::read(String& text) {
  text = "";
  lies();
  if (da[EIGEN]) abholen(EIGEN, &text, MAX_TEXT);
  return text.length() > 0;
}
void ElamWlan::close() { befehl("CIPCLOSE="); nummer(EIGEN); warte(2000); }

// ---------- Webserver ----------
bool ElamWlan::server(uint16_t port) {
  befehl("CIPSERVERMAXCONN=4\r\n"); warte(2000);              // Verbindung 4 bleibt für connect()
  befehl("CIPSERVER=1,"); nummer(port);
  return warte(2000);
}
bool ElamWlan::request(String& pfad) {
  if (fragt >= 0) answer("");                                 // die letzte Frage blieb ohne Antwort
  lies();
  // Rest der beantworteten Anfragen verwerfen. Erst dann meldet das Modul, dass der Browser aufgelegt hat, und die Nummer ist frei.
  // Mit ungelesenem Rest aufzulegen würde auf dem echten Modul die Verbindung abbrechen, und die Antwort könnte verloren gehen.
  for (int k = 0; k < SRV; k++) {
    if (!fertig[k] || !da[k]) continue;
    abholen(k, nullptr, 2000);
    if (fertig[k]) zeit[k] = millis() | 1;                    // jetzt ist „CLOSED“ unterwegs, also nicht gleich auflegen
  }
  for (int i = 1; i <= SRV; i++) {
    int k = (zuletzt + i) % SRV;                              // reihum, damit jeder Browser an die Reihe kommt
    if (!zeit[k]) continue;                                   // hier ist niemand verbunden
    // Beantwortet: Der Browser braucht einen Moment zum Lesen. Verbunden, aber keine Anfrage: 5 s Geduld.
    if (fertig[k] || !da[k]) {
      if (!da[k] && (long)(millis() - zeit[k]) > (fertig[k] ? 500 : 5000)) { zeit[k] = 0; befehl("CIPCLOSE="); nummer(k); warte(2000); }
      continue;
    }
    String& a = pfade[k];                                     // GET /pfad HTTP/1.1
    while (da[k] && a.indexOf('\n') < 0 && a.length() < MAX_ZEILE) abholen(k, &a, 128);
    if (a.indexOf('\n') < 0 && a.length() < MAX_ZEILE) continue;   // der Rest kommt noch
    int ab = a.indexOf(' ') + 1;
    pfad = a.substring(ab, a.indexOf(' ', ab));
    bool geht = a.startsWith("GET ") || a.startsWith("POST ");
    a = "";
    fertig[k] = true;
    fragt = zuletzt = k;
    if (!geht) antworte("405 Method Not Allowed", "");
    else if (pfad == "/favicon.ico") answer("");              // Symbol der Seite: gibt es nicht
    else return true;
  }
  return false;
}
bool ElamWlan::answer(const String& html) {
  return antworte(html.length() ? "200 OK\r\nContent-Type: text/html; charset=utf-8" : "404 Not Found", html);
}
bool ElamWlan::antworte(const char* status, const String& html) {
  lies();                                                     // Hat der Browser schon aufgelegt?
  if (fragt < 0) return false;
  int k = fragt;
  fragt = -1;
  String kopf = "HTTP/1.1 ";
  kopf += status; kopf += "\r\nConnection: close\r\nContent-Length: "; kopf += html.length(); kopf += "\r\n\r\n";
  bool ok = sende(k, kopf, html);
  if (fertig[k]) zeit[k] = millis() | 1;                      // false: schon aufgelegt, hier ist jetzt ein anderer Browser
  return ok;
}
