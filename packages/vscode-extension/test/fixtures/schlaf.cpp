// Testprogramm für Stop, Standby, Shutdown und Fenster-Watchdog über HAL und Register (seit 0.31.0). Ein Zeichen an USART2 wählt.
// fixtures/schlaf.elf ist damit gebaut: PlatformIO, NUCLEO-C031C6, Arduino-Framework (STM32duino 4.30100.0).
#include <Arduino.h>

volatile int ewi = 0;
bool fuettern = false;

extern "C" void WWDG_IRQHandler() { WWDG->SR = 0; ewi++; if (fuettern) WWDG->CR = 0xff; }

void setup() {
  Serial.begin(115200);
  pinMode(LED_BUILTIN, OUTPUT);
  digitalWrite(LED_BUILTIN, HIGH);
  __HAL_RCC_PWR_CLK_ENABLE();
  Serial.print("Start");
  if (LL_RCC_IsActiveFlag_PWRRST()) Serial.print(" Strom");
  if (LL_RCC_IsActiveFlag_WWDGRST()) Serial.print(" WWDG");
  if (LL_RCC_IsActiveFlag_IWDGRST()) Serial.print(" IWDG");
  if (LL_RCC_IsActiveFlag_SFTRST()) Serial.print(" Software");
  if (PWR->SR1 & PWR_SR1_SBF) Serial.print(" Standby");
  Serial.print(" WUF="); Serial.print(PWR->SR1 & 0x2f);
  Serial.print(" BKP="); Serial.println(PWR->BKP0R);
  PWR->SCR = 0x12f;
  LL_RCC_ClearResetFlags();
}

void loop() {
  int c = Serial.read();
  if (c < 0) return;
  if (c == 'e') {                                // Stop mit WFE, geweckt vom Ereignis an Leitung 7
    pinMode(D11, INPUT_PULLUP); RCC->APBENR2 |= RCC_APBENR2_SYSCFGEN; EXTI->EXTICR[1] = 0; EXTI->FTSR1 |= 1 << 7; EXTI->IMR1 &= ~(1u << 7); EXTI->EMR1 |= 1 << 7;
    HAL_SuspendTick(); HAL_PWR_EnterSTOPMode(PWR_MAINREGULATOR_ON, PWR_STOPENTRY_WFE); HAL_ResumeTick(); Serial.println("Ereignis"); }
  if (c == 's' || c == 'i') {                    // Standby: Taster an A0 nach GND, der Pull-up kommt aus dem PWR
    PWR->BKP0R = PWR->BKP0R + 1; PWR->PUCRA = 1; PWR->CR3 |= PWR_CR3_APC; PWR->CR4 = 1; PWR->CR3 |= PWR_CR3_EWUP1; PWR->SCR = 0x12f;
    if (c == 'i') { IWDG->KR = 0xcccc; IWDG->KR = 0x5555; IWDG->RLR = 1000; while (IWDG->SR) {} IWDG->KR = 0xaaaa; }
    Serial.println("Standby"); Serial.flush(); HAL_PWR_EnterSTANDBYMode(); }
  if (c == 'h') { PWR->BKP0R = 7; PWR->CR3 |= PWR_CR3_EWUP2; PWR->CR4 = 0; PWR->SCR = 0x12f; Serial.println("Shutdown"); Serial.flush(); HAL_PWREx_EnterSHUTDOWNMode(); }
  if (c == 'w' || c == 'W') {                    // Fenster-Watchdog: 43,7 ms, mit W wird er im Interrupt nachgeladen
    fuettern = c == 'W'; ewi = 0; __HAL_RCC_WWDG_CLK_ENABLE(); NVIC_EnableIRQ(WWDG_IRQn); WWDG->CFR = 0x7f | (3 << WWDG_CFR_WDGTB_Pos) | WWDG_CFR_EWI; WWDG->CR = 0xff;
    if (fuettern) { delay(1000); Serial.print("EWI "); Serial.println(ewi); } }
  if (c == 'F') { __HAL_RCC_WWDG_CLK_ENABLE(); WWDG->CFR = 0x50 | (7 << WWDG_CFR_WDGTB_Pos); WWDG->CR = 0xff; delay(20); WWDG->CR = 0xff; }   // zu früh nachgeladen
}
