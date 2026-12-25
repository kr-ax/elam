#include "ElamWlan.h"

static const unsigned int MAX_TEXT = 1500;    // longer answers are cut off
static const unsigned int MAX_ZEILE = 1000;   // the first line of a browser request may be this long

// ---------- Receiving ----------
int ElamWlan::zeichen(uint32_t ms) {
  for (uint32_t t = millis(); millis() - t < ms;) {
    if (s.available()) return s.read();
#ifdef __WFI
    __WFI();                                                  // sleep until the next interrupt: a character or a millisecond
#endif
  }
  return -1;
}
// Is anything waiting? Line ends do not count, otherwise zeile() would wait in vain afterwards.
bool ElamWlan::neues() {
  while (s.available() && (s.peek() == '\r' || s.peek() == '\n')) s.read();
  return s.available() > 0;
}
// Read messages that are already there. At most 20, otherwise a flood of messages would hold up the program.
void ElamWlan::lies() {
  for (int i = 0; i < 20 && neues() && zeile(100); i++) {}
}
// Read n characters and append them to wohin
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
// Read a line or a message with data; false = nothing arrived in this time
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
    if (z.startsWith("+HTTPC") || z.startsWith("+CIPRECVDATA")) {   // +HTTPCLIENT:<length>,<data>
      gelesen = z.substring(z.indexOf(':') + 1).toInt();
      daten(ziel, gelesen);
      return true;
    }
    if (z.startsWith("+MQTTSUBRECV")) {                       // +MQTTSUBRECV:0,"topic",<length>,<text>
      int a = z.indexOf('"'), b = z.lastIndexOf('"');
      if (b <= a || (int)z.length() < b + 4) continue;
      if (anzahl == MERK) { erste = (erste + 1) % MERK; anzahl--; }   // full: drop the oldest one
      int k = (erste + anzahl++) % MERK;
      topics[k] = z.substring(a + 1, b);
      texte[k] = "";
      daten(&texte[k], z.substring(b + 2).toInt());
      return true;
    }
  }
  if (z.startsWith("+IPD,")) {                                // +IPD,<connection>,<characters waiting in the module>
    int nr = z.charAt(5) - '0';
    if (nr >= 0 && nr <= EIGEN) da[nr] = z.substring(7).toInt();
  } else if (z.endsWith(",CONNECT") || z.endsWith(",CLOSED")) {   // <connection>,CONNECT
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
  stumm = 1;                                                  // no answer: see befehl()
  return false;
}
bool ElamWlan::bereit() {                                     // wait for ">"
  if (stumm) return false;
  while (zeile(5000)) { if (z == ">") return true; if (z == "ERROR") return false; }
  stumm = 1;
  return false;
}
// Send the beginning of a command. If the last one got no answer, first wait until the module answers again:
// Otherwise every answer belongs to the command before.
void ElamWlan::befehl(const char* t) {
  for (int i = 0; stumm == 1 && i < 5; i++) {
    for (uint32_t ab = millis(); millis() - ab < 2000 && zeile(300);) {}
    s.print("AT\r\n");
    stumm = 0;
    stumm = !warte(1000);
  }
  s.print("AT+"); s.print(t);
}
void ElamWlan::feld(const char* t) {                          // "text", special characters with a backslash in front
  s.write('"');
  for (; *t; t++) { if (*t == '"' || *t == ',' || *t == '\\') s.write('\\'); s.write(*t); }
  s.write('"');
}
void ElamWlan::nummer(int n) { s.print(n); s.print("\r\n"); }

// ---------- Wi-Fi ----------
bool ElamWlan::begin(const char* netz, const char* passwort) {
  s.begin(115200);
  stumm = 1;
  befehl("RST\r\n");
  if (stumm) { stumm = 2; return false; }                     // not connected: all calls return false at once
  while (zeile(3000) && z != "ready") {}
  for (int k = 0; k <= EIGEN; k++) { da[k] = 0; if (k < SRV) { zeit[k] = 0; pfade[k] = ""; } }
  fragt = -1;
  s.print("ATE0\r\n"); warte(1000);
  befehl("CWMODE=1\r\n"); warte(1000);
  befehl("CIPMUX=1\r\n"); warte(1000);
  befehl("CIPRECVTYPE=5,1\r\n"); warte(1000);                 // data stays in the module until the program fetches it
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
bool ElamWlan::hole(String& wohin) {                          // wait for the answer, data goes to wohin
  wohin = "";
  ziel = &wohin;
  bool ok = warte(20000);
  ziel = nullptr;
  return ok;
}

// ---------- MQTT ----------
bool ElamWlan::mqtt(const char* broker, const char* name, uint16_t port, const char* benutzer, const char* passwort) {
  befehl("MQTTCLEAN=0\r\n"); warte(5000);
  befehl("MQTTUSERCFG=0,"); s.print(port == 8883 ? "2," : "1,");   // 8883 = encrypted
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
  topic = (String&&)topics[erste];                            // move instead of copy, this saves RAM
  text = (String&&)texte[erste];
  erste = (erste + 1) % MERK; anzahl--;
  return true;
}

// ---------- TCP and UDP ----------
bool ElamWlan::start(const char* art, const char* host, uint16_t port) {
  close();                                                    // an old connection would block the number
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
// Fetch at most n characters waiting in the module; without wohin they are dropped
void ElamWlan::abholen(int nr, String* wohin, int n) {
  befehl("CIPRECVDATA="); s.print(nr); s.write(','); nummer(n);
  gelesen = 0;
  ziel = wohin;
  bool ok = warte(2000);
  ziel = nullptr;
  da[nr] = ok && gelesen < da[nr] ? da[nr] - gelesen : 0;     // the module reports the rest again right away
}
bool ElamWlan::read(String& text) {
  text = "";
  lies();
  if (da[EIGEN]) abholen(EIGEN, &text, MAX_TEXT);
  return text.length() > 0;
}
void ElamWlan::close() { befehl("CIPCLOSE="); nummer(EIGEN); warte(2000); }

// ---------- Web server ----------
bool ElamWlan::server(uint16_t port) {
  befehl("CIPSERVERMAXCONN=4\r\n"); warte(2000);              // connection 4 is kept for connect()
  befehl("CIPSERVER=1,"); nummer(port);
  return warte(2000);
}
bool ElamWlan::request(String& pfad) {
  if (fragt >= 0) answer("");                                 // the last request was not answered
  lies();
  // Drop the rest of the answered requests. Only then does the module report that the browser has hung up, and the number is free.
  // Closing with an unread rest would reset the connection on the real module, and the answer could get lost.
  for (int k = 0; k < SRV; k++) {
    if (!fertig[k] || !da[k]) continue;
    abholen(k, nullptr, 2000);
    if (fertig[k]) zeit[k] = millis() | 1;                    // "CLOSED" is on its way now, so do not hang up right away
  }
  for (int i = 1; i <= SRV; i++) {
    int k = (zuletzt + i) % SRV;                              // in turn, so that every browser gets its chance
    if (!zeit[k]) continue;                                   // nobody is connected here
    // Answered: the browser needs a moment to read. Connected, but no request: be patient for 5 s.
    if (fertig[k] || !da[k]) {
      if (!da[k] && (long)(millis() - zeit[k]) > (fertig[k] ? 500 : 5000)) { zeit[k] = 0; befehl("CIPCLOSE="); nummer(k); warte(2000); }
      continue;
    }
    String& a = pfade[k];                                     // GET /path HTTP/1.1
    while (da[k] && a.indexOf('\n') < 0 && a.length() < MAX_ZEILE) abholen(k, &a, 128);
    if (a.indexOf('\n') < 0 && a.length() < MAX_ZEILE) continue;   // the rest is still to come
    int ab = a.indexOf(' ') + 1;
    pfad = a.substring(ab, a.indexOf(' ', ab));
    bool geht = a.startsWith("GET ") || a.startsWith("POST ");
    a = "";
    fertig[k] = true;
    fragt = zuletzt = k;
    if (!geht) antworte("405 Method Not Allowed", "");
    else if (pfad == "/favicon.ico") answer("");              // icon of the page: does not exist
    else return true;
  }
  return false;
}
bool ElamWlan::answer(const String& html) {
  return antworte(html.length() ? "200 OK\r\nContent-Type: text/html; charset=utf-8" : "404 Not Found", html);
}
bool ElamWlan::antworte(const char* status, const String& html) {
  lies();                                                     // Has the browser hung up already?
  if (fragt < 0) return false;
  int k = fragt;
  fragt = -1;
  String kopf = "HTTP/1.1 ";
  kopf += status; kopf += "\r\nConnection: close\r\nContent-Length: "; kopf += html.length(); kopf += "\r\n\r\n";
  bool ok = sende(k, kopf, html);
  if (fertig[k]) zeit[k] = millis() | 1;                      // false: already closed, there is another browser here now
  return ok;
}
