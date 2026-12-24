// Testprogramm für Uhr, Alarm und Tiefschlaf mit den Bibliotheken von STM32duino (seit 0.31.0). Ein Zeichen an USART2 wählt.
// fixtures/uhr.elf ist damit gebaut: PlatformIO, NUCLEO-C031C6, Arduino-Framework (STM32duino 4.30100.0),
// STM32duino RTC 2.0.2 und STM32duino Low Power 2.0.0.
#include <Arduino.h>
#include <STM32LowPower.h>
#include <STM32RTC.h>

STM32RTC &uhr = STM32RTC::getInstance();
volatile int geweckt = 0, alarme = 0;

void taster() { geweckt++; }
void alarm(void *) { alarme++; }

void zwei(int v) { if (v < 10) Serial.print('0'); Serial.print(v); }
void zeigeUhr() {
  zwei(uhr.getDay()); Serial.print('.'); zwei(uhr.getMonth()); Serial.print('.'); zwei(uhr.getYear()); Serial.print(' ');
  zwei(uhr.getHours()); Serial.print(':'); zwei(uhr.getMinutes()); Serial.print(':'); zwei(uhr.getSeconds()); Serial.println();
}

void setup() { Serial.begin(115200); pinMode(LED_BUILTIN, OUTPUT); digitalWrite(LED_BUILTIN, HIGH); Serial.println(LL_RCC_IsActiveFlag_SFTRST() ? "Software" : "Start"); LL_RCC_ClearResetFlags(); }

void loop() {
  int c = Serial.read();
  if (c < 0) return;
  if (c == 'u') { uhr.begin(); uhr.setTime(23, 59, 58); uhr.setDate(4, 31, 12, 26); zeigeUhr(); delay(3100); zeigeUhr(); }
  if (c == 'z') zeigeUhr();
  if (c == 'a') { uhr.attachInterrupt(alarm); uhr.setAlarmTime(uhr.getHours(), uhr.getMinutes(), (uhr.getSeconds() + 2) % 60); uhr.enableAlarm(uhr.MATCH_SS); uint32_t t = millis(); while (!alarme) {} Serial.print("Alarm "); Serial.println((millis() - t) / 100); }
  if (c == 't') {                                // Tiefschlaf 2 s, die RTC weckt
    LowPower.begin(); analogWrite(D5, 128); uint32_t t = millis(); LowPower.deepSleep(2000); t = millis() - t;
    Serial.print("wach nach "); Serial.print(t); Serial.println(" ms"); }
  if (c == 'k') {                                // Tiefschlaf, bis der Taster an D11 gedrückt wird
    LowPower.begin(); pinMode(D11, INPUT_PULLUP); LowPower.attachInterruptWakeup(D11, taster, FALLING, DEEP_SLEEP_MODE); LowPower.deepSleep(); Serial.print("Taster "); Serial.println(geweckt); }
  if (c == 'n') { Serial.flush(); NVIC_SystemReset(); }
  if (c == 'l') { uhr.setClockSource(STM32RTC::LSE_CLOCK); uhr.begin(); uhr.setTime(8, 0, 0); zeigeUhr(); }
  if (c == 'b') { uhr.begin(false); zeigeUhr(); }
}
