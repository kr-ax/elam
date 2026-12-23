// Testprogramm für EEPROM, Watchdog, Neustart, Schlafmodus und fehlenden Interrupt-Handler (seit 0.30.0). Ein Zeichen an USART2 wählt.
// fixtures/neustart.elf ist damit gebaut: PlatformIO, NUCLEO-C031C6, Arduino-Framework (STM32duino 4.30100.0).
#include <Arduino.h>
#include <EEPROM.h>
#include <IWatchdog.h>

bool fuettern = false;

void setup() {
  Serial.begin(115200);
  pinMode(LED_BUILTIN, OUTPUT);
  digitalWrite(LED_BUILTIN, HIGH);
  Serial.print("Start ");
  Serial.print(IWatchdog.isReset() ? "Watchdog" : LL_RCC_IsActiveFlag_SFTRST() ? "Software" : "Normal");
  LL_RCC_ClearResetFlags();
  Serial.print(" ");
  Serial.println(EEPROM.read(3));
}

void loop() {
  if (fuettern) IWatchdog.reload();
  int c = Serial.read();
  if (c < 0) return;
  uint32_t t = micros();
  if (c == 'w') { EEPROM.write(3, 42); t = micros() - t; Serial.print(EEPROM.read(3)); Serial.print(" us="); Serial.println(t); }
  if (c == 'g') { uint32_t zahl = 123456789; EEPROM.put(100, zahl); uint32_t z = 0; EEPROM.get(100, z); Serial.println(z); }
  if (c == 'l') { Serial.print(EEPROM.read(3)); Serial.print(" "); uint32_t z = 0; EEPROM.get(100, z); Serial.println(z); }
  if (c == 's') { Serial.println("Reset"); Serial.flush(); NVIC_SystemReset(); }
  if (c == 'd') { IWatchdog.begin(500000); uint32_t a = 0; IWatchdog.get(&a); Serial.println(a); Serial.flush(); while (1) {} }
  if (c == 'f') { IWatchdog.begin(500000); fuettern = true; Serial.println("an"); }
  if (c == 'z') { HAL_SuspendTick(); HAL_PWR_EnterSLEEPMode(PWR_MAINREGULATOR_ON, PWR_SLEEPENTRY_WFI); HAL_ResumeTick(); Serial.println("wach"); }
  if (c == 't') { NVIC_EnableIRQ(TIM3_IRQn); RCC->APBENR1 |= RCC_APBENR1_TIM3EN; TIM3->ARR = 1000; TIM3->DIER = TIM_DIER_UIE; TIM3->CR1 = TIM_CR1_CEN; }
  if (c == 'm') { NVIC_EnableIRQ(ADC1_IRQn); NVIC_SetPendingIRQ(ADC1_IRQn); }
  if (c == 'e') { Serial.println("Ende"); Serial.flush(); while (1); }
}
