// Kopie von main_test_uart.cpp – Test-ELF UART-Empfang – Uart statt HardwareSerial (0.16.0).
#include <Arduino.h>

// =====================================================================================
// Testprogramm UART (Szenario „Zutritt mit RFID-Karte“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
// RFID-Leser ID Innovations ID-12LA: 9600 Baud, 8N1. Sein TX-Ausgang (D0 des Lesers) an
// D0 = PB7 = USART1_RX des NUCLEO. TX des NUCLEO (D1 = PB6) wird vom Leser nicht gebraucht,
// sendet hier aber zum Test alle 2 s "TX-Test" (sichtbar im Busmonitor/Timing-Diagramm).
// Jedes empfangene Byte erscheint in der Konsole als Hex-Zahl und Zeichen.

// Neuer STM32duino-Kern (3.x, Framework 4.30100.0): Uart; ältere Kerne (bis 2.12): HardwareSerial Serial1(PB7, PB6);
Uart Serial1(PB7, PB6);   // RX, TX

unsigned long letzteSendung = 0;

void setup() {
  Serial.begin(9600);       // Konsole (USART2, PA2/PA3 zum ST-LINK)
  Serial1.begin(9600);      // RFID-Leser
  Serial.println("Test UART bereit");
}

void loop() {
  while (Serial1.available() > 0) {
    int b = Serial1.read();
    Serial.print("0x");
    if (b < 16) Serial.print('0');
    Serial.print(b, HEX);
    if (b >= 32 && b < 127) {
      Serial.print("  '");
      Serial.print((char)b);
      Serial.print("'");
    }
    Serial.println();
  }
  if (millis() - letzteSendung >= 2000) {
    letzteSendung = millis();
    Serial1.print("TX-Test\r\n");
  }
  delay(10);
}
