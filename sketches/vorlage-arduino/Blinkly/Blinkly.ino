// =====================================================================================
// Blinkly – Arbeitsvorlage für Machinula
// Board: NUCLEO-C031C6, Arduino IDE (Boardpaket „STM32 MCU based boards“ von STMicroelectronics)
// =====================================================================================
//
// Name:    ____________________     Klasse: ________     Datum: __________
//
// Aufgabe: Die grüne LED LD4 auf dem NUCLEO blinkt: 0,5 s an, 0,5 s aus (1 Hz).
//          Die Konsole zeigt bei jedem Wechsel „LED an“ bzw. „LED aus“.
//
// Pinbelegung (aus Sicht des Mikrocontrollers):
//
//   PA5  (D13)  Ausgang  LED LD4      HIGH = an
//
// So testest du im Simulator Machinula:
//   1. Werkzeuge → Board: „Nucleo-64“, Board part number: „Nucleo C031C6“.
//   2. Sketch → Kompilierte Binärdatei exportieren (Strg+Alt+S).
//      Es entsteht build/STMicroelectronics.stm32.Nucleo_64/Blinkly.ino.elf.
//   3. In VS Code diesen Sketch-Ordner öffnen und Machinula starten (Befehlspalette: „Machinula: Simulator öffnen“) –
//      die .ino.elf wird automatisch gefunden und nach jedem neuen Export neu geladen.
//   4. Lernsituation „Blinkly“ wählen und ▶ Start drücken.

// ---------- Pins ----------
const uint32_t PIN_LED = PA5;      // D13, LED LD4

// ---------- Einstellungen ----------
const uint32_t HALBE_PERIODE_MS = 500;   // 0,5 s an, 0,5 s aus

void setup() {
  Serial.begin(9600);              // Konsole (im Simulator: Bereich „Konsole (Serial)“)
  pinMode(PIN_LED, OUTPUT);
  Serial.println("Blinkly startet");
}

void loop() {
  digitalWrite(PIN_LED, HIGH);     // LED an
  Serial.println("LED an");
  delay(HALBE_PERIODE_MS);

  digitalWrite(PIN_LED, LOW);      // LED aus
  Serial.println("LED aus");
  delay(HALBE_PERIODE_MS);
}
