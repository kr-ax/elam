/**
 * Pinbelegung des STM32C031C6T6 im Gehäuse LQFP48 (GENERIERT von tools/gen_pins.py – nicht von Hand ändern).
 * Quelle: Datenblatt DS13867 Rev 4, Tabellen 12–20 (Spalte LQFP48).
 */
import type { GpioPortName } from './stm32c031-gpio.ts';

/** I/O-Struktur laut Datenblatt: FT = 5-V-tolerant, _a = mit Analogschalter, _f = Fm+-fähig, RST/FT = NRST-Pin. */
export type PinIoStructure = 'FT' | 'FT_a' | 'FT_f' | 'RST/FT';

export interface PackagePin {
  /** Pinnummer am Gehäuse (1–48). */
  readonly pin: number;
  /** Portname, z. B. "PA5". */
  readonly name: string;
  readonly port: GpioPortName;
  /** Pinnummer im Port (0–15). */
  readonly bit: number;
  readonly io: PinIoStructure;
  /** Alternativfunktionen AF0…AF15; `null` = keine Funktion zugeordnet. */
  readonly af: readonly (string | null)[];
  /** Zusatzfunktionen (analog, Wake-up, Oszillator …). */
  readonly additional: readonly string[];
}

/** Alle 45 GPIO-Pins des LQFP48 in Pinnummern-Reihenfolge. */
export const LQFP48_PINS: readonly PackagePin[] = [
  { pin: 1, name: 'PC13', port: 'C', bit: 13, io: 'FT', af: [null, "TIM1_ETR", "TIM1_BKIN", null, null, null, null, null, null, null, null, null, null, null, null, null], additional: ["RTC_TS", "RTC_OUT1", "WKUP2"] },
  { pin: 2, name: 'PC14', port: 'C', bit: 14, io: 'FT_f', af: ["USART1_TX", "TIM1_ETR", "TIM1_BKIN2", null, null, null, null, null, "IR_OUT", "USART2_RTS_DE_CK", "TIM17_CH1", "TIM3_CH2", null, null, "I2C1_SDA", "EVENTOUT"], additional: ["OSCX_IN"] },
  { pin: 3, name: 'PC15', port: 'C', bit: 15, io: 'FT', af: ["OSC32_EN", "OSC_EN", "TIM1_ETR", "TIM3_CH3", null, null, null, null, null, null, null, null, null, null, null, null], additional: ["OSCX_OUT"] },
  { pin: 4, name: 'PF3', port: 'F', bit: 3, io: 'FT', af: [null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null], additional: [] },
  { pin: 8, name: 'PF0', port: 'F', bit: 0, io: 'FT', af: [null, null, "TIM14_CH1", null, null, null, null, null, null, null, null, null, null, null, null, null], additional: ["OSC_IN"] },
  { pin: 9, name: 'PF1', port: 'F', bit: 1, io: 'FT', af: ["OSC_EN", null, null, null, null, null, null, null, null, null, null, null, null, null, null, null], additional: ["OSC_OUT"] },
  { pin: 10, name: 'PF2', port: 'F', bit: 2, io: 'RST/FT', af: ["MCO", "TIM1_CH4", null, null, null, null, null, null, null, null, null, null, null, null, null, null], additional: ["NRST"] },
  { pin: 11, name: 'PA0', port: 'A', bit: 0, io: 'FT_a', af: [null, "USART2_CTS", "TIM16_CH1", null, "USART1_TX", "TIM1_CH1", null, null, null, null, null, null, null, null, null, null], additional: ["ADC_IN0", "WKUP1"] },
  { pin: 12, name: 'PA1', port: 'A', bit: 1, io: 'FT_a', af: ["SPI1_SCK/I2S1_CK", "USART2_RTS_DE_CK", "TIM17_CH1", null, "USART1_RX", "TIM1_CH2", "I2C1_SMBA", "EVENTOUT", null, null, null, null, null, null, null, null], additional: ["ADC_IN1"] },
  { pin: 13, name: 'PA2', port: 'A', bit: 2, io: 'FT_a', af: ["SPI1_MOSI/I2S1_SD", "USART2_TX", "TIM16_CH1N", "TIM3_ETR", null, "TIM1_CH3", null, null, null, null, null, null, null, null, null, null], additional: ["ADC_IN2", "WKUP4", "LSCO"] },
  { pin: 14, name: 'PA3', port: 'A', bit: 3, io: 'FT_a', af: [null, "USART2_RX", "TIM1_CH1N", null, null, "TIM1_CH4", null, "EVENTOUT", null, null, null, null, null, null, null, null], additional: ["ADC_IN3"] },
  { pin: 15, name: 'PA4', port: 'A', bit: 4, io: 'FT_a', af: ["SPI1_NSS/I2S1_WS", "USART2_TX", "TIM1_CH2N", null, "TIM14_CH1", "TIM17_CH1N", null, "EVENTOUT", null, null, null, null, null, null, null, null], additional: ["ADC_IN4", "RTC_OUT2"] },
  { pin: 16, name: 'PA5', port: 'A', bit: 5, io: 'FT_a', af: ["SPI1_SCK/I2S1_CK", "USART2_RX", "TIM1_CH3N", null, null, "TIM1_CH1", null, "EVENTOUT", null, null, null, null, null, null, null, null], additional: ["ADC_IN5"] },
  { pin: 17, name: 'PA6', port: 'A', bit: 6, io: 'FT_a', af: ["SPI1_MISO/I2S1_MCK", "TIM3_CH1", "TIM1_BKIN", null, null, "TIM16_CH1", null, null, null, null, null, null, null, null, null, null], additional: ["ADC_IN6"] },
  { pin: 18, name: 'PA7', port: 'A', bit: 7, io: 'FT_a', af: ["SPI1_MOSI/I2S1_SD", "TIM3_CH2", "TIM1_CH1N", null, "TIM14_CH1", "TIM17_CH1", null, null, null, null, null, null, null, null, null, null], additional: ["ADC_IN7"] },
  { pin: 19, name: 'PB0', port: 'B', bit: 0, io: 'FT_a', af: ["SPI1_NSS/I2S1_WS", "TIM3_CH3", "TIM1_CH2N", null, null, null, null, null, null, null, null, null, null, null, null, null], additional: ["ADC_IN17"] },
  { pin: 20, name: 'PB1', port: 'B', bit: 1, io: 'FT_a', af: ["TIM14_CH1", "TIM3_CH4", "TIM1_CH3N", null, null, "TIM1_CH2N", null, "EVENTOUT", null, null, null, null, null, null, null, null], additional: ["ADC_IN18"] },
  { pin: 21, name: 'PB2', port: 'B', bit: 2, io: 'FT_a', af: ["USART1_RX", null, null, "MCO2", null, null, null, "EVENTOUT", null, null, null, null, null, null, null, null], additional: ["ADC_IN19"] },
  { pin: 22, name: 'PB10', port: 'B', bit: 10, io: 'FT_a', af: [null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null], additional: ["ADC_IN20"] },
  { pin: 23, name: 'PB11', port: 'B', bit: 11, io: 'FT_a', af: [null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null], additional: ["ADC_IN21"] },
  { pin: 24, name: 'PB12', port: 'B', bit: 12, io: 'FT_a', af: [null, "TIM1_BKIN2", "TIM1_BKIN", null, null, null, null, "EVENTOUT", null, null, null, null, null, null, null, null], additional: ["ADC_IN22"] },
  { pin: 25, name: 'PB13', port: 'B', bit: 13, io: 'FT', af: [null, null, "TIM1_CH1N", null, null, null, null, "EVENTOUT", null, null, null, null, null, null, null, null], additional: [] },
  { pin: 26, name: 'PB14', port: 'B', bit: 14, io: 'FT', af: [null, null, "TIM1_CH2N", null, null, null, null, "EVENTOUT", null, null, null, null, null, null, null, null], additional: [] },
  { pin: 27, name: 'PB15', port: 'B', bit: 15, io: 'FT', af: [null, null, "TIM1_CH3N", null, null, null, null, "EVENTOUT", null, null, null, null, null, null, null, null], additional: ["RTC_REFIN"] },
  { pin: 28, name: 'PA8', port: 'A', bit: 8, io: 'FT_a', af: ["MCO", "USART2_TX", "TIM1_CH1", null, null, null, null, "EVENTOUT", "SPI1_NSS/I2S1_WS", "TIM1_CH2N", "TIM1_CH3N", "TIM3_CH3", "TIM3_CH4", "TIM14_CH1", "USART1_RX", "MCO2"], additional: ["ADC_IN8"] },
  { pin: 29, name: 'PA9', port: 'A', bit: 9, io: 'FT_f', af: ["MCO", "USART1_TX", "TIM1_CH2", "TIM3_ETR", null, null, "I2C1_SCL", "EVENTOUT", null, null, null, null, null, null, null, null], additional: [] },
  { pin: 30, name: 'PC6', port: 'C', bit: 6, io: 'FT', af: [null, "TIM3_CH1", null, null, null, null, null, null, null, null, null, null, null, null, null, null], additional: [] },
  { pin: 31, name: 'PC7', port: 'C', bit: 7, io: 'FT', af: [null, "TIM3_CH2", null, null, null, null, null, null, null, null, null, null, null, null, null, null], additional: [] },
  { pin: 32, name: 'PA10', port: 'A', bit: 10, io: 'FT_f', af: [null, "USART1_RX", "TIM1_CH3", "MCO2", null, "TIM17_BKIN", "I2C1_SDA", "EVENTOUT", null, null, null, null, null, null, null, null], additional: [] },
  { pin: 33, name: 'PA11', port: 'A', bit: 11, io: 'FT_a', af: ["SPI1_MISO/I2S1_MCK", "USART1_CTS", "TIM1_CH4", null, null, "TIM1_BKIN2", null, null, null, null, null, null, null, null, null, null], additional: ["ADC_IN11"] },
  { pin: 34, name: 'PA12', port: 'A', bit: 12, io: 'FT_a', af: ["SPI1_MOSI/I2S1_SD", "USART1_RTS_DE_CK", "TIM1_ETR", null, null, "I2S_CKIN", null, null, null, null, null, null, null, null, null, null], additional: ["ADC_IN12"] },
  { pin: 35, name: 'PA13', port: 'A', bit: 13, io: 'FT_a', af: ["SWDIO", "IR_OUT", null, "TIM3_ETR", "USART2_RX", null, null, "EVENTOUT", null, null, null, null, null, null, null, null], additional: ["ADC_IN13"] },
  { pin: 36, name: 'PA14', port: 'A', bit: 14, io: 'FT_a', af: ["SWCLK", "USART2_TX", null, null, null, null, null, "EVENTOUT", "SPI1_NSS/I2S1_WS", "USART2_RX", "TIM1_CH1", "MCO2", "USART1_RTS_DE_CK", null, null, null], additional: ["ADC_IN14", "BOOT0"] },
  { pin: 37, name: 'PA15', port: 'A', bit: 15, io: 'FT', af: ["SPI1_NSS/I2S1_WS", "USART2_RX", "TIM1_CH1", "MCO2", "USART1_RTS_DE_CK", null, null, "EVENTOUT", null, null, null, null, null, null, null, null], additional: [] },
  { pin: 38, name: 'PD0', port: 'D', bit: 0, io: 'FT', af: ["EVENTOUT", null, "TIM16_CH1", null, null, null, null, null, null, null, null, null, null, null, null, null], additional: [] },
  { pin: 39, name: 'PD1', port: 'D', bit: 1, io: 'FT', af: ["EVENTOUT", null, "TIM17_CH1", null, null, null, null, null, null, null, null, null, null, null, null, null], additional: [] },
  { pin: 40, name: 'PD2', port: 'D', bit: 2, io: 'FT', af: [null, "TIM3_ETR", "TIM1_CH1N", null, null, null, null, null, null, null, null, null, null, null, null, null], additional: [] },
  { pin: 41, name: 'PD3', port: 'D', bit: 3, io: 'FT', af: ["USART2_CTS", null, "TIM1_CH2N", null, null, null, null, null, null, null, null, null, null, null, null, null], additional: [] },
  { pin: 42, name: 'PB3', port: 'B', bit: 3, io: 'FT', af: ["SPI1_SCK/I2S1_CK", "TIM1_CH2", null, "TIM3_CH2", "USART1_RTS_DE_CK", null, null, "EVENTOUT", null, null, null, null, null, null, null, null], additional: [] },
  { pin: 43, name: 'PB4', port: 'B', bit: 4, io: 'FT', af: ["SPI1_MISO/I2S1_MCK", "TIM3_CH1", null, null, "USART1_CTS", "TIM17_BKIN", null, "EVENTOUT", null, null, null, null, null, null, null, null], additional: [] },
  { pin: 44, name: 'PB5', port: 'B', bit: 5, io: 'FT', af: ["SPI1_MOSI/I2S1_SD", "TIM3_CH2", "TIM16_BKIN", "TIM3_CH3", null, null, "I2C1_SMBA", null, null, null, null, null, null, null, null, null], additional: ["WKUP6"] },
  { pin: 45, name: 'PB6', port: 'B', bit: 6, io: 'FT_f', af: ["USART1_TX", "TIM1_CH3", "TIM16_CH1N", "TIM3_CH3", "USART1_RTS_DE_CK", "USART1_CTS", "I2C1_SCL", "I2C1_SMBA", "SPI1_MOSI/I2S1_SD", "SPI1_MISO/I2S1_MCK", "SPI1_SCK/I2S1_CK", "TIM1_CH2", "TIM3_CH1", "TIM3_CH2", "TIM16_BKIN", "TIM17_BKIN"], additional: ["WKUP3"] },
  { pin: 46, name: 'PB7', port: 'B', bit: 7, io: 'FT_f', af: ["USART1_RX", "TIM1_CH4", "TIM17_CH1N", "TIM3_CH4", null, null, "I2C1_SDA", "EVENTOUT", null, "USART2_CTS", "TIM16_CH1", "TIM3_CH1", null, null, "I2C1_SCL", null], additional: [] },
  { pin: 47, name: 'PB8', port: 'B', bit: 8, io: 'FT_f', af: [null, "USART2_CTS", "TIM16_CH1", "TIM3_CH1", null, null, "I2C1_SCL", "EVENTOUT", null, null, null, null, null, null, null, null], additional: [] },
  { pin: 48, name: 'PB9', port: 'B', bit: 9, io: 'FT_f', af: ["IR_OUT", "USART2_RTS_DE_CK", "TIM17_CH1", "TIM3_CH2", null, null, "I2C1_SDA", "EVENTOUT", null, null, null, null, null, null, null, null], additional: [] },
];

/** Versorgungspins des LQFP48 (Pinnummer → Name). */
export const LQFP48_POWER: Readonly<Record<number, string>> = { 5: 'VREF+', 6: 'VDD/VDDA', 7: 'VSS/VSSA' };
