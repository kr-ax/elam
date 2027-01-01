#include <Arduino.h>
#include <SPI.h>

// =====================================================================================
// Indicator lights with shift register (scenario “Indicator lights with shift register (SPI)” in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino framework (STM32duino)
// =====================================================================================
//
// Shift register 74HC595 (Texas Instruments datasheet SN74HC595, “Function Table”):
//   rising edge at SRCLK → shift in one bit from SER
//   rising edge at RCLK  → latch all 8 bits to the outputs QA … QH
//
// Pin assignment (from the microcontroller’s point of view):
//
//   PA5  (D13)  SPI clock SCK  → SRCLK of the 74HC595
//   PA7  (D11)  SPI data MOSI  → SER of the 74HC595
//   PB0  (D10)  output         → RCLK of the 74HC595 (latch)
//   PA10 (D2)   input with pull-up: push button “Motor fault” (pressed = LOW)
//   PB3  (D3)   input with pull-up: push button “Acknowledge” (pressed = LOW)
//
// Lights: bit 0 = H1 Operation, bit 1 = H2 Motor fault, bit 2 = H3 Emergency stop, bit 3 = H4 Door open,
//                   bit 4 = H5 Pressure too low, bit 5 = H6 Temperature high, bit 6 = H7 Level min, bit 7 = H8 Maintenance
//
// SAMPLE SOLUTION Indicator lights – corresponds to stage 3 (STUFE 3) in main_meldeleuchten.cpp.
// In the simulator: checkbox “Sample solution” in the scenario (without your own firmware.elf).
//
//  STAGE 1: Complete the function senden(wert): SPI.transfer(wert), then RCLK briefly HIGH.
//                    In loop: send 0b00000001 → H1 “Operation” is on.
//  STAGE 2: Running light: H1 … H8 one after the other for 300 ms each (hint: 1 << i).
//  STAGE 3: H1 is always on. Button “Motor fault” sets bit 1 (bitSet), “Acknowledge” clears it (bitClear).
//  STAGE 4: ★ Like stage 3, but H2 blinks (500 ms) until the fault is acknowledged.
#define STUFE 3

// ---------------- Setup (complete) ----------------
const int P_RCLK = D10;      // PB0
const int P_STOER = D2;      // PA10
const int P_QUITT = D3;      // PB3
byte leuchten = 0;           // state of the 8 lights

void setup() {
  Serial.begin(9600);
  pinMode(P_RCLK, OUTPUT);
  digitalWrite(P_RCLK, LOW);
  pinMode(P_STOER, INPUT_PULLUP);
  pinMode(P_QUITT, INPUT_PULLUP);
  SPI.setMOSI(PA7);
  SPI.setMISO(PA6);
  SPI.setSCLK(PA5);
  SPI.begin();
  SPI.beginTransaction(SPISettings(1000000, MSBFIRST, SPI_MODE0));
}
// -------------------------------------------------------

// Send one byte to the 74HC595 and latch it
void senden(byte wert) {
  SPI.transfer(wert);          // shift out 8 bits (bit 7 first)
  digitalWrite(P_RCLK, HIGH);  // rising edge at RCLK: latch
  digitalWrite(P_RCLK, LOW);
}

#if STUFE == 4
bool stoerung = false;
unsigned long blinkZeit = 0;
#endif

void loop() {
#if STUFE == 1
  senden(0b00000001);
  delay(100);
#elif STUFE == 2
  for (int i = 0; i < 8; i++) {
    senden(1 << i);
    delay(300);
  }
#elif STUFE == 3
  bitSet(leuchten, 0);                                   // H1 Operation always on
  if (digitalRead(P_STOER) == LOW) bitSet(leuchten, 1);  // H2 Motor fault
  if (digitalRead(P_QUITT) == LOW) bitClear(leuchten, 1);
  senden(leuchten);
  delay(20);
#elif STUFE == 4
  if (digitalRead(P_STOER) == LOW) stoerung = true;
  if (digitalRead(P_QUITT) == LOW) stoerung = false;
  bitSet(leuchten, 0);
  if (stoerung) {
    if (millis() - blinkZeit >= 500) { blinkZeit = millis(); leuchten ^= 0b00000010; }   // toggle bit 1
  } else {
    bitClear(leuchten, 1);
  }
  senden(leuchten);
  delay(20);
#endif
}
