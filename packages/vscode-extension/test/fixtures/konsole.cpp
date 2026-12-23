// Testprogramm für die Dauer der seriellen Übertragung (seit 0.28.0). fixtures/konsole.elf ist damit gebaut:
// PlatformIO, NUCLEO-C031C6, Arduino-Framework (STM32duino 4.30100.0).
#include <Arduino.h>

void zeit(const char *was, unsigned long t0) {
  unsigned long dauer = micros() - t0;
  Serial.flush();
  Serial.print(was); Serial.print('='); Serial.println(dauer);
  Serial.flush();
}
String rest() {
  String s = "";
  while (Serial.available()) s += (char)Serial.read();
  return s;
}
void messen() {
  unsigned long t = micros();
  Serial.print("0123456789");                              // passt in den Sendepuffer (64 Zeichen)
  zeit("\nkurz", t);
  t = micros();
  for (int i = 0; i < 10; i++) Serial.print("0123456789");  // 100 Zeichen: muss auf Platz warten
  zeit("\nlang", t);
  t = micros();
  Serial.print("0123456789"); Serial.flush();              // bis das letzte Stoppbit gesendet ist
  zeit("\nflush", t);
}
void setup() {
  Serial.begin(9600);
  messen();
}
void loop() {
  if (!Serial.available()) return;
  int a = Serial.read();
  if (a == '?') {                                          // zu früh weitergelesen: −1
    int b = Serial.read();
    delay(20);
    int c = Serial.read();
    Serial.print("gleich="); Serial.print(b); Serial.print(" spaeter="); Serial.println(c);
  } else if (a == 's') {                                   // Interrupts gesperrt: Zeichen gehen verloren
    noInterrupts(); delayMicroseconds(6000); interrupts();
    delay(30);
    Serial.print("nach Sperre="); Serial.println(rest());
  } else if (a == 'w') {                                   // zu lange gewartet: Der Empfangspuffer (64 Zeichen) läuft über
    delay(150);
    String s = rest();
    Serial.print("nach Warten="); Serial.print(s.length()); Serial.print(' '); Serial.println(s.substring(0, 5));
  } else if (a == 'z') {                                   // parseInt() wartet auf die Ziffern
    Serial.print("Zahl="); Serial.println(Serial.parseInt());
  } else if (a == 'd') {                                   // 1 s lang ohne Pause messen und ausgeben
    unsigned long t = millis();
    while (millis() - t < 1000) Serial.println(analogRead(A0));
  } else if (a == 'b') {                                   // andere Baudrate
    Serial.end(); Serial.begin(115200);
    messen();
  }
}
