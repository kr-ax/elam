# Machinula – erzeugt aus packages/vscode-extension/loesungen/quellen/loesung_*.cpp fertige PlatformIO-Projekte:
#   <Ziel>/<Szenario-ID>/   je Musterlösung ein eigenes Projekt (src/main.cpp = Lösung) – zum Ansehen, Ändern, Aufspielen
#   <Ziel>/alle-bauen/      ein Projekt mit allen Umgebungen; baut alle Lösungs-ELFs nach elf/<Szenario-ID>.elf
#                           (gleiche Namen wie packages/vscode-extension/loesungen/*.elf)
# Aufruf:  python erzeuge.py [Zielordner]      (Standard: ./machinula-musterloesungen)
import os, sys, shutil

HIER = os.path.dirname(os.path.abspath(__file__))
SK = os.path.dirname(HIER)
VORLAGE = os.path.join(SK, 'vorlage-blinkly')
QUELLEN = os.path.join(os.path.dirname(SK), 'packages', 'vscode-extension', 'loesungen', 'quellen')
ZIEL = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HIER, 'machinula-musterloesungen'))

# Szenario-ID (= Name der eingebauten ELF) → Quelldatei, Titel der Lernsituation (wie in src/scenarios.ts)
LOESUNGEN = [
    ('blinkly', 'loesung_blinkly.cpp', 'Blinkly'),
    ('ampel', 'loesung_ampel.cpp', 'Ampel'),
    ('ampel-schleife', 'loesung_ampel_schleife.cpp', 'Ampel mit Kontaktschleife'),
    ('ampel-schleife-7seg', 'loesung_ampel_schleife_7seg.cpp', 'Ampel mit Kontaktschleife und 7-Segment-Anzeige'),
    ('besucherzaehler', 'loesung_besucherzaehler.cpp', 'Besucherzähler mit Taster (Prellen)'),
    ('schrittmotor', 'loesung_schrittmotor.cpp', 'Schrittmotor mit H-Brücke (GPIO)'),
    ('codeschloss', 'loesung_codeschloss.cpp', 'Codeschloss mit Matrixtastatur (GPIO)'),
    ('bahnuebergang', 'loesung_bahnuebergang.cpp', 'Bahnübergang mit Zug (Timer + GPIO)'),
    ('drehzahl', 'loesung_drehzahl.cpp', 'Drehzahlmessung mit Capture-Compare (Timer)'),
    ('foerderband-zaehler', 'loesung_foerderband_zaehler.cpp', 'Flaschen-Förderband mit Zähler (Interrupt + Timer)'),
    ('servomotor', 'loesung_servomotor.cpp', 'Servomotor (PWM)'),
    ('servo-schranke', 'loesung_servo_schranke.cpp', 'Schranke mit Servo (PWM)'),
    ('foerderband', 'loesung_foerderband.cpp', 'Flaschen-Förderband (PWM)'),
    ('wassertank', 'loesung_wassertank.cpp', 'Wassertank mit Füllstandssensor (ADC)'),
    ('daemmerung', 'loesung_daemmerung.cpp', 'Dämmerungsschalter (ADC)'),
    ('kinosaal', 'loesung_kinosaal.cpp', 'Kinosaal mit dimmbarem Licht (DAC)'),
    ('rfid-zutritt', 'loesung_rfid_zutritt.cpp', 'Zutritt mit RFID-Karte (UART)'),
    ('wetterstation-mqtt', 'loesung_wetterstation.cpp', 'Wetterstation mit MQTT (UART + WLAN-Modul)'),
    ('meldeleuchten', 'loesung_meldeleuchten.cpp', 'Meldeleuchten mit Schieberegister (SPI)'),
    ('i2c-ampel', 'loesung_i2c_ampel.cpp', 'Ampel über I2C-Portexpander (I2C)'),
    ('markise', 'loesung_markise.cpp', 'Markise mit Windwächter (Interrupt + Capture)'),
]

def lies(p):
    with open(p, encoding='utf-8') as f: return f.read()

def schreib(p, text):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'w', encoding='utf-8', newline='\n') as f: f.write(text)

ini_vorlage = lies(os.path.join(VORLAGE, 'platformio.ini'))
env_teil = ini_vorlage[ini_vorlage.index('platform = '):]           # alles ab „platform = …“

if os.path.exists(ZIEL): shutil.rmtree(ZIEL)

# ---- je Lösung ein Projekt
for sid, datei, titel in LOESUNGEN:
    p = os.path.join(ZIEL, sid)
    shutil.copytree(os.path.join(VORLAGE, 'boards'), os.path.join(p, 'boards'))
    shutil.copytree(os.path.join(VORLAGE, '.vscode'), os.path.join(p, '.vscode'))
    shutil.copy(os.path.join(VORLAGE, '.gitignore'), p)
    schreib(os.path.join(p, 'src', 'main.cpp'), lies(os.path.join(QUELLEN, datei)))
    schreib(os.path.join(p, 'platformio.ini'),
            f'; Machinula – Musterlösung „{titel}“ (Quelle: packages/vscode-extension/loesungen/quellen/{datei})\n'
            '; Den Ordner boards/ nicht löschen: ältere ststm32-Plattformen kennen das Board sonst nicht.\n\n'
            '[env:nucleo_c031c6]\n' + env_teil)
    schreib(os.path.join(p, 'LIESMICH.md'),
            f'# Machinula – Musterlösung „{titel}“\n\n'
            'Bauen: oben rechts auf das Häkchen ✓ klicken → `.pio/build/nucleo_c031c6/firmware.elf`.\n'
            f'Simulator: „Machinula: Simulator öffnen“, Lernsituation „{titel}“ wählen, ▶ Start.\n'
            'Echtes Board: Upload (Pfeil → in der Statusleiste), Serial Monitor mit 9600 Baud.\n')

# ---- Sammelprojekt: alle Lösungen auf einmal
a = os.path.join(ZIEL, 'alle-bauen')
shutil.copytree(os.path.join(VORLAGE, 'boards'), os.path.join(a, 'boards'))
for sid, datei, _ in LOESUNGEN:
    schreib(os.path.join(a, 'src', sid + '.cpp'), lies(os.path.join(QUELLEN, datei)))
ini = ['; Machinula – alle Musterlösungen bauen. ELFs landen in elf/<Szenario-ID>.elf',
       '; (gleiche Namen wie die eingebauten Lösungen in packages/vscode-extension/loesungen/).',
       '; Alles bauen: Häkchen ✓ bzw. im PlatformIO-Terminal  pio run', '',
       '[platformio]', 'build_cache_dir = .pio/cache', '', '[env]', env_teil.rstrip('\n'),
       'extra_scripts = post:elf_sammeln.py', '']
for sid, _, _ in LOESUNGEN:
    ini += [f'[env:{sid}]', f'build_src_filter = -<*> +<{sid}.cpp>', '']
schreib(os.path.join(a, 'platformio.ini'), '\n'.join(ini))
shutil.copy(os.path.join(SK, 'stufentest', 'elf_sammeln.py'), a)
os.makedirs(os.path.join(a, 'elf'), exist_ok=True)

schreib(os.path.join(ZIEL, 'LIESMICH.md'),
        '# Machinula – Musterlösungen als PlatformIO-Projekte\n\n'
        'Je Lernsituation ein eigenes Projekt (Ordner = Szenario-ID, `src/main.cpp` = Musterlösung) – zum Ansehen,\n'
        'Ändern und Aufspielen auf das echte Board. Jedes Projekt einzeln in VS Code öffnen und mit ✓ bauen.\n\n'
        f'`alle-bauen/` baut alle {len(LOESUNGEN)} Lösungen auf einmal; die ELFs liegen danach in `alle-bauen/elf/` mit denselben\n'
        'Namen wie die in Machinula eingebauten Musterlösungen (z. B. `wassertank.elf`).\n\n'
        '| Ordner | Lernsituation |\n|---|---|\n'
        + ''.join(f'| `{sid}` | {titel} |\n' for sid, _, titel in LOESUNGEN)
        + '\nEinstellungen wie `sketches/vorlage-blinkly/` (Board-Datei in `boards/`, Baudrate 9600).\n')
print(len(LOESUNGEN), 'Musterlösungen ->', ZIEL)
