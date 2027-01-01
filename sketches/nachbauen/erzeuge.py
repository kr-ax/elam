# Erzeugt das Projekt „nachbauen“: alle ELFs, die für die aktuelle Version neu gebaut werden sollen, in einem PlatformIO-Projekt.
# Aufruf im Ordner nachbauen:  python erzeuge.py   (danach in PlatformIO „Build“ = alle Umgebungen)
import re, os, shutil
HIER = os.path.dirname(os.path.abspath(__file__)); SK = os.path.dirname(HIER)
os.makedirs(f'{HIER}/src', exist_ok=True); os.makedirs(f'{HIER}/elf', exist_ok=True); os.makedirs(f'{HIER}/boards', exist_ok=True)
shutil.copyfile(f'{SK}/stufentest/boards/nucleo_c031c6.json', f'{HIER}/boards/nucleo_c031c6.json')
shutil.copyfile(f'{SK}/stufentest/elf_sammeln.py', f'{HIER}/elf_sammeln.py')
# (Umgebung = Name der ELF, Quelle, (#define, Wert) oder None, Grund)
plan = [('rfid-zutritt', '../packages/vscode-extension/loesungen/quellen/loesung_rfid_zutritt.cpp', None, 'Musterlösung RFID – Uart statt HardwareSerial (0.16.0, STM32duino-Kern 3.x)'),
        ('test-uart', 'main_test_uart.cpp', None, 'Test-ELF UART-Empfang – Uart statt HardwareSerial (0.16.0)'),
        ('wetterstation-mqtt', '../packages/vscode-extension/loesungen/quellen/loesung_wetterstation.cpp', None, 'Musterlösung Wetterstation mit MQTT (0.16.0)')]
# Die Schülervorlage baut erst, wenn Aufgabe 1.1 gelöst ist: für die Probe die Pins aus der Musterlösung einsetzen.
PINS = ('const int P_START     = PA10;  // D2\nconst int P_LS        = PA4;   // A2\nconst int P_DREHGEBER = PA6;   // D12\n'
        'const int P_MOTOR     = PA9;   // D8\nconst int P_WARN      = PA15;  // D7\n')
ini = ['; Machinula – Nachbauen: alle ELFs, die für Version 0.16.0 neu gebaut werden (STM32duino-Kern 3.x, Framework 4.30100.0).',
       '; Alles bauen:  PlatformIO-Knopf „Build“ (✓) oder  pio run',
       '; Die ELFs landen gesammelt im Ordner elf/ – den ganzen Ordner zurückschicken.', '',
       '[platformio]', 'build_cache_dir = .pio/cache', '',
       '[env]', 'platform = ststm32', 'board = nucleo_c031c6', 'framework = arduino',
       'board_build.mcu = stm32c031c6tx', 'board_build.variant = STM32C0xx/C031C(4-6)(T-U)',
       'board_build.arduino.variant_h = variant_NUCLEO_C031C6.h', 'build_flags =', '    -DSTM32C031xx',
       'lib_deps = chris--a/Keypad@^3.1.1', 'extra_scripts = post:elf_sammeln.py', '']
for env, quelle, d, grund in plan:
    src = open(f'{SK}/{quelle}', encoding='utf-8').read()
    if d:
        m = re.search(rf'^#define {d[0]} \d+', src, re.M); assert m, env
        src = src[:m.start()] + f'#define {d[0]} {d[1]}   // (Nachbauen: fest eingestellt)' + src[m.end():]
    if env == 'foerderband-zaehler-vorlage':
        marke = '// ---------- TODO Aufgabe 1.1: Pins P_START, P_LS, P_DREHGEBER, P_MOTOR, P_WARN deklarieren ----------\n'
        assert marke in src, env
        src = src.replace(marke, marke + PINS)
    assert 'Serial.begin(9600)' in src, env
    open(f'{HIER}/src/{env}.cpp', 'w', encoding='utf-8', newline='\n').write(f'// Kopie von {quelle} – {grund}.\n' + src)
    ini += [f'[env:{env}]', f'build_src_filter = -<*> +<{env}.cpp>', '']
open(f'{HIER}/platformio.ini', 'w', newline='\n').write('\n'.join(ini))
print(len(plan), 'Umgebungen erzeugt')
