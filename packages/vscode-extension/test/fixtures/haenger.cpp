// Testprogramm für „Programm hängt“ (seit 0.30.0): Falsche Werte, bei denen die Bibliothek mit Error_Handler() anhält. Ein Zeichen an USART2 wählt.
// fixtures/haenger.elf ist damit gebaut: PlatformIO, NUCLEO-C031C6, Arduino-Framework (STM32duino 4.30100.0).
#include <Arduino.h>
#define EXTRA __attribute__((noinline))   // nicht in loop() einbauen, sonst fehlt der Name der Funktion

HardwareTimer timer3(TIM3);

EXTRA void timerEinrichten(int kanal) { timer3.setMode(kanal, TIMER_OUTPUT_COMPARE_PWM1, D5); }
EXTRA void pwmEinrichten(int bits) { analogWriteResolution(bits); }

void setup() { Serial.begin(115200); }
void loop() {
  int c = Serial.read();
  if (c == 'a') timerEinrichten(0);      // Kanäle 1 bis 4
  if (c == 'b') pwmEinrichten(0);        // 1 bis 32 Bit
  if (c == 'c') pinMode(D5, (PinMode)9); // gibt es nicht
  if (c == 'd') { timerEinrichten(1); pwmEinrichten(12); Serial.println("gut"); }
}
