// Prüfprogramm: Warten in einer Interrupt-Funktion (seit 0.32.0). EXTI, Timer und SysTick haben bei STM32duino dieselbe Priorität:
// Solange eine Interrupt-Funktion läuft, vergeht für delay() und millis() keine Zeit. Ein kleiner Buchstabe in der Konsole wählt den Fall, eine fallende
// Flanke an D11 startet ihn; ein großer Buchstabe startet denselben Fall in einem Timer-Interrupt.
#include <Arduino.h>
#include <IWatchdog.h>
#define EXTRA __attribute__((noinline))   // nicht einbauen, sonst fehlt der Name der Funktion
volatile bool flag = false; volatile char fall = 0; volatile int n = 0;
HardwareTimer uhr(TIM3), anderer(TIM14);

// hängt auf der Platine
EXTRA void entprellen() { delay(50); n++; }
EXTRA void eigenePause() { uint32_t t = millis(); while (millis() - t < 50) {} n++; }
EXTRA void aufFlag() { flag = false; while (!flag) {} n++; }      // flag setzt ein Timer mit derselben Priorität
void timerIsr() { HAL_Delay(20); n++; }
// geht auf der Platine weiter
EXTRA void langerText() { for (int i = 0; i < 20; i++) Serial.print("Interrupt "); }          // voller Sendepuffer: Der USART hat eine höhere Priorität
EXTRA void aufTaste() { while (!Serial.available()) {} Serial.print((char)Serial.read()); }
EXTRA void loslassen() { while (digitalRead(D11) == LOW) {} }
EXTRA void kurzWarten() { delayMicroseconds(20000); }
EXTRA void rechnen() { volatile uint32_t s = 0; for (uint32_t i = 0; i < 100000; i++) s += i; }

void taster() {
  switch (fall) {
    case 'a': entprellen(); break;
    case 'b': eigenePause(); break;
    case 'c': aufFlag(); break;
    case 'd': NVIC_DisableIRQ(USART2_IRQn); aufFlag(); break;    // kein Interrupt mit höherer Priorität mehr
    case 'e': langerText(); break;
    case 'f': aufTaste(); break;
    case 'g': loslassen(); break;
    case 'h': kurzWarten(); break;
    case 'i': rechnen(); break;
    case 'j': langerText(); entprellen(); break;
    case 'k': NVIC_SetPriority(SysTick_IRQn, 0); entprellen(); break;      // SysTick darf unterbrechen: geht
    case 'l': IWatchdog.begin(300000); entprellen(); break;                // der Watchdog startet das Programm neu
  }
  Serial.println("fertig");
}
void setFlag() { flag = true; }
void einmal() { uhr.pause(); taster(); }

void setup() {
  pinMode(D11, INPUT_PULLUP); pinMode(D13, OUTPUT);
  Serial.begin(115200); attachInterrupt(digitalPinToInterrupt(D11), taster, FALLING);
  anderer.setOverflow(200, HERTZ_FORMAT); anderer.attachInterrupt(setFlag);
  analogWrite(D5, 100); Serial.println("bereit");
}
void loop() {
  digitalWrite(D13, (millis() / 100) % 2);
  if (Serial.available()) {
    char c = Serial.read(); fall = tolower(c);
    if (c != fall) { uhr.setOverflow(100, HERTZ_FORMAT); uhr.attachInterrupt(einmal); uhr.refresh(); uhr.resume(); }
    if (fall == 'c' || fall == 'd') anderer.resume();
    if (fall == 't') { uhr.setOverflow(10, HERTZ_FORMAT); uhr.attachInterrupt(timerIsr); uhr.resume(); }
  }
}
