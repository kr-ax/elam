# ELAM – Cortex-M0+ Emulator-Kern (STM32C031C6)

> Beschreibung des Simulator-Kerns aus der Anfangszeit des Projekts. Den aktuellen Stand von ELAM beschreibt die README im Hauptordner.

(Interner Paketname weiterhin `@m0plus/core`.)

Erster Baustein für eine „CPUlator + Wokwi“-Umgebung für den Unterricht:
ein Emulator für ARMv6-M (Cortex-M0+), geschrieben in TypeScript ohne Laufzeit-Abhängigkeiten.
Er soll später von einer VS-Code-Erweiterung (PlatformIO) und optional einer Web-App genutzt werden.

## Was schon geht (`packages/core`)

| Bereich | Stand |
|---|---|
| 16-Bit-Thumb-Befehle | alle von ARMv6-M |
| 32-Bit-Befehle | BL, MRS, MSR, DSB, DMB, ISB |
| Register/Flags | r0–r12, SP (MSP/PSP), LR, PC, N/Z/C/V, PRIMASK, CONTROL |
| Ausnahmen | Reset, SVC, HardFault, Interrupts mit Prioritäten, Tail-Preemption, Stacking/Unstacking, 8-Byte-Ausrichtung, Lockup |
| Schlaf | WFI/WFE (die CPU wartet, bis eine Ausnahme ansteht) |
| Debug | Breakpoints (Adresse), BKPT, Einzelschritt, Zyklenzähler, Disassembler (Thumb, ARMv6-M), ELF-Funktionsnamen |
| Speicher | Flash 32 KiB (mit Alias bei 0x0, schreibgeschützt), SRAM 12 KiB, Geräte-Schnittstelle |
| GPIO/RCC | GPIOA/B/C/D/F nach RM0490 (alle Register, Reset-Werte, LCKR), RCC_IOPENR/IOPRSTR; LQFP48-Pinbelegung nach Datenblatt (`stm32c031-pins.ts`) und Pin-Ansicht (`packagePinStates`) |
| ELF | ELF32-Little-Endian-ARM-ET_EXEC-Loader für PT_LOAD-Segmente in Flash/RAM |
| SCB | Teilmodell für VTOR; andere SCB-Register sind noch nicht abgebildet |

**Noch nicht enthalten:** vollständiges RCC/GPIO-Modell, externe Pin-Eingänge, SysTick, NVIC,
übrige SCB-Register, USART, GDB-Stub, Disassembler/Assembler-Ansicht, VS-Code-Erweiterung.

Zyklenzahlen sind Näherungen nach dem Cortex-M0+ Technical Reference Manual (Flash-Wartezyklen des C031 sind nicht modelliert).

## Benutzen

```ts
import { CortexM0Plus, createStm32c031Bus, attachStm32c031Gpio, attachStm32c031ScbVtor, loadStm32c031Elf } from './src/index.ts';

const bus = createStm32c031Bus();
const board = attachStm32c031Gpio(bus);                 // RCC + GPIOA, LED-Zustand an PA5
const image = loadStm32c031Elf(bus, firmwareElfBytes);  // Uint8Array aus der .elf-Datei
const cpu = new CortexM0Plus(bus);
attachStm32c031ScbVtor(bus, cpu);                       // bildet SCB->VTOR auf cpu.vtor ab
cpu.reset();                                             // SP und PC aus der Vektortabelle
cpu.breakpoints.add(0x08000124);
const why = cpu.run(1_000_000);                          // 'bkpt' | 'breakpoint' | 'lockup' | 'limit'
console.log(image.entry, cpu.snapshot(), board.ledOn);
```

Der ELF-Lader akzeptiert statisch gelinkte ELF32-Little-Endian-Dateien für ARM (ET_EXEC). Er lädt PT_LOAD-Dateidaten an die physische Ladeadresse (LMA, `p_paddr`, falls angegeben), setzt den nicht dateigestützten Speicheranteil an der virtuellen Adresse (VMA) auf null und begrenzt Segmente auf Flash/RAM des STM32C031C6. Er lädt keine Relocatable Objects oder ELF64-Dateien. Der PlatformIO-Build muss als Datei `firmware.elf` bereitgestellt und als `Uint8Array` eingelesen werden; der Loader startet die CPU nicht selbst.

Das GPIO/RCC-Modell bildet GPIOA/B/C/D/F und `RCC_IOPENR`/`RCC_IOPRSTR` nach RM0490 ab (GPIOE gibt es beim C031 nicht: Busfehler). Die LED gilt als eingeschaltet, wenn GPIOA getaktet, PA5 Ausgang und das ODR-Bit gesetzt ist. `packagePinStates(...)` liefert die 45 GPIO-Pins des LQFP48 mit Modus, Pegel, Pull und Alternativfunktion für Anzeigen; externe Pegel setzt `setExternalLevel`. Von den Alternativfunktionen sind seit 0.9.0 die Timer-Ausgänge modelliert (PWM und Vergleichsmodi, Zuordnung aus DS13867 in `stm32c031-tim-pins.ts`); die übrigen Alternativfunktionen und elektrische Eigenschaften sind nicht modelliert. Seit 0.10.0 gibt es den A/D-Wandler (`stm32c031-adc.ts`, RM0490 Kapitel 16): Kalibrierung, Ein-/Ausschalten, Kanalwahl, Einzel-/Dauer-/unterbrochene Wandlung, 12/10/8/6 Bit, Ausrichtung, Überlauf, Interrupt; die Spannung an einem Pin liefert eine Funktion `voltage(pin, cycle)` (Szene), Kennlinie x = round(U_e/U_VCC · (2^n − 1)) wie in der Formelsammlung.

Weitere Peripherie kannst du als `Device` an den Bus hängen (`bus.mapDevice(name, base, size, device)`) und Interrupts mit `cpu.pend(16 + irqNummer)` auslösen.

## Entwickeln

Voraussetzung: Node.js ≥ 22.18 (führt TypeScript direkt aus), für die Test-Kodierungen zusätzlich Python mit `keystone-engine` und `capstone`.

```bash
cd packages/core
npm install
npm test                 # 234 Tests, laufen ohne Python
npm run typecheck
npm run gen:encodings    # nur nötig, wenn du Assembler-Text in Tests änderst
python3 tools/cs16_dump.py && node tools/decode_check.ts   # Dekoder gegen Capstone
```

### Wie die Tests arbeiten
- Tests schreiben echten Thumb-Assembler (`movs r0, #5` …). Die Maschinencodes erzeugt **Keystone** einmalig und liegen in `test/encodings.json`. Die Tests selbst brauchen keinen Assembler.
- Flag-Tests prüfen gegen die Definition der Arithmetik (vorzeichenbehaftet/-los), nicht gegen dieselbe Logik wie der Emulator.
- `tools/decode_check.ts` testet alle 65 536 16-Bit-Opcodes gegen Capstone. Die verbleibenden Abweichungen sind dokumentiert (UDF, CPS mit F-Bit, leere Registerlisten).
- MRS/MSR mit Systemregistern kennt Keystone nicht; `test/helpers.ts` schreibt sie als `.short` (Kodierung mit Capstone bestätigt).

## Lizenz
MIT. Der Emulator wurde nach der ARMv6-M Architecture Reference Manual geschrieben, nicht aus fremdem Code übernommen.


## Firmware-Test (ELF)

```
node packages/core/tools/run_elf.ts pfad/zur/firmware.elf [maxSteps]
```

Lädt eine PlatformIO-ELF, führt sie aus und meldet nicht abgebildete Peripherie-Zugriffe sowie den PA5-LED-Zustand.

Modellierte Peripherie (jeweils Teilmodelle): RCC (CR/CFGR/IOPENR, übrige Register nur gespeichert), GPIOA (PA5), FLASH (nur ACR), CRC, SysTick, NVIC, SCB (VTOR, SHPR2/3).
