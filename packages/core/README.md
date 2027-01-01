# Machinula – Simulator-Kern (`@m0plus/core`)

Emulator für ARMv6-M (Cortex-M0+) mit der Peripherie des STM32C031C6, in TypeScript ohne Laufzeit-Abhängigkeiten.
Ihn nutzt die VS-Code-Erweiterung in `packages/vscode-extension`.

- **CPU:** alle 16-Bit-Thumb-Befehle von ARMv6-M, BL/MRS/MSR/DSB/DMB/ISB, Ausnahmen und Interrupts, WFI/WFE,
  Breakpoints, Einzelschritt, Zyklenzähler (Näherung nach dem Technical Reference Manual), Disassembler, Pipeline-Ansicht.
- **Peripherie nach RM0490:** RCC, GPIO, EXTI, SYSCFG, TIM (PWM, Capture), ADC, USART, SPI, I2C, CRC, SysTick, NVIC, SCB;
  LQFP48-Pinbelegung nach Datenblatt DS13867.
- **ELF-Lader** für statisch gelinkte ELF32-ARM-Dateien (PlatformIO, Arduino IDE).

## Benutzen

```ts
import { CortexM0Plus, createStm32c031Bus, attachStm32c031Gpio, attachStm32c031ScbVtor, loadStm32c031Elf } from './src/index.ts';

const bus = createStm32c031Bus();
const board = attachStm32c031Gpio(bus);
loadStm32c031Elf(bus, firmwareElfBytes);   // Uint8Array
const cpu = new CortexM0Plus(bus);
attachStm32c031ScbVtor(bus, cpu);
cpu.reset();
cpu.run(1_000_000);                        // 'bkpt' | 'breakpoint' | 'lockup' | 'limit'
console.log(board.ledOn);
```

Schnelltest einer Firmware: `node tools/run_elf.ts firmware.elf [maxSteps]`

## Entwickeln

Node.js ab 22.18. `npm test` (ca. 1 Minute), `npm run typecheck`.
Die Maschinencodes der Assembler-Tests liegen in `test/encodings.json`; neu erzeugen mit `npm run gen:encodings`
(braucht Python mit `keystone-engine`). `tools/decode_check.ts` prüft den Dekoder gegen Capstone.

GNU GPL Version 3 oder später (siehe `LICENSE` im Hauptordner). Geschrieben nach dem ARMv6-M Architecture Reference Manual, nicht aus fremdem Code übernommen.
