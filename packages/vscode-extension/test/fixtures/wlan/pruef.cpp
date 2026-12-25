#include <Arduino.h>
#include <ElamWlan.h>
Uart Serial1(PB7, PB6);
ElamWlan wlan(Serial1);
String c, x, y;
// Testprogramm für test/wlan-bibliothek.test.ts, Projekt wie sketches/aufbau-wlan: ruft die Bibliothek auf Zuruf über die Konsole auf.
// Eine Zeile je Aufruf, Felder mit \x1f getrennt, \x1e steht für LF. Antwort: =1 oder =0, Texte als :<Länge>:<Text>, zuletzt #<Dauer in ms>
String feld(int n) {
  int a = 0;
  while (n-- > 0) { a = c.indexOf('\x1f', a); if (a < 0) return ""; a++; }
  int b = c.indexOf('\x1f', a);
  String s = b < 0 ? c.substring(a) : c.substring(a, b);
  s.replace('\x1e', '\n');
  return s;
}
bool ja(bool ok) { Serial.print(ok ? "=1\n" : "=0\n"); return ok; }
void txt(const String& s) { Serial.print(":"); Serial.print(s.length()); Serial.print(":"); Serial.write((const uint8_t*)s.c_str(), s.length()); Serial.print("\n"); }
void setup() { Serial.begin(115200); Serial.print("bereit\n"); }
void loop() {
  while (Serial.available()) {
    char k = Serial.read();
    if (k != '\n') { c += k; continue; }
    uint32_t t = millis();
    switch (c.charAt(0)) {
      case 'T': Serial1.setRx(PB6); Serial1.setTx(PB7); break;                              // Fehler: RX und TX vertauscht
      case 'B': ja(wlan.begin(feld(1).c_str(), feld(2).c_str())); break;
      case 'G': ja(wlan.get(feld(1).c_str(), x)); txt(x); break;
      case 'P': ja(wlan.post(feld(1).c_str(), feld(2), x)); txt(x); break;
      case 'M': ja(wlan.mqtt(feld(1).c_str(), feld(2).c_str(), feld(3).toInt())); break;
      case 'p': ja(wlan.publish(feld(1).c_str(), feld(2), feld(3) == "1")); break;
      case 's': ja(wlan.subscribe(feld(1).c_str())); break;
      case 'r': if (ja(wlan.receive(x, y))) { txt(x); txt(y); } break;
      case 'c': ja(wlan.connect(feld(1).c_str(), feld(2).toInt())); break;
      case 'u': ja(wlan.connectUdp(feld(1).c_str(), feld(2).toInt())); break;
      case 'S': ja(wlan.send(feld(1))); break;
      case 'R': if (ja(wlan.read(x))) txt(x); break;
      case 'C': wlan.close(); break;
      case 'V': ja(wlan.server(feld(1).toInt())); break;
      case 'q': if (ja(wlan.request(x))) txt(x); break;
      case 'A': ja(wlan.answer(feld(1))); break;
      case 'a': { int n = feld(1).toInt(); x = ""; x.reserve(n); while ((int)x.length() < n) x += (char)('a' + x.length() % 26); ja(wlan.answer(x)); break; }   // Seite mit n Zeichen
      case 'D': delay(feld(1).toInt()); break;
    }
    x = ""; y = ""; c = "";
    Serial.print("#"); Serial.print(millis() - t); Serial.print("\n");
  }
}
