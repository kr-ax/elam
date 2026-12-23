// Interrupt auf Registerebene (ohne Bibliothek): Taster B1 an PC13, fallende Flanke, EXTI13 → EXTI4_15_IRQHandler.
// Der Handler löscht das Flag nur, wenn `loeschen` gesetzt ist. Für simulator.test.ts (seit 0.27.0).
// arm-none-eabi-gcc -mcpu=cortex-m0plus -mthumb -Os -g0 -nostdlib -nostartfiles -Wl,-n,--section-start=.vektoren=0x08000000,-Ttext=0x08000100,-Tbss=0x20000000,-e,start,--build-id=none -o exti-register.elf exti-register.c
#include <stdint.h>
#define REG(a) (*(volatile uint32_t *)(a))
volatile uint32_t haupt, aufrufe, loeschen;
void start(void);
static void EXTI4_15_IRQHandler(void) { aufrufe++; if (loeschen) REG(0x40021810) = 1u << 13; }      // EXTI_FPR1
__attribute__((section(".vektoren"), used)) void (*const vektoren[16 + 8])(void) = { (void (*)(void))0x20003000, start, [16 + 7] = EXTI4_15_IRQHandler };
void start(void) {
  REG(0x40021034) = 1u << 2;                    // RCC_IOPENR: Port C
  REG(0x50000800) &= ~(3u << 26);               // PC13 Eingang
  REG(0x5000080C) |= 1u << 26;                  // Pull-up
  REG(0x4002186C) = 2u << 8;                    // EXTICR4: Leitung 13 = Port C
  REG(0x40021804) = 1u << 13;                   // FTSR1
  REG(0x40021880) |= 1u << 13;                  // IMR1
  REG(0xE000E100) = 1u << 7;                    // NVIC: IRQ 7
  for (;;) haupt++;
}
