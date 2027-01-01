# Erzeugt den Stufentest neu aus ../main_*.cpp: je Stufe eine Kopie in src/ (nur '#define STUFE' geändert) und
# platformio.ini mit einer Umgebung je Stufe. Aufruf im Ordner stufentest:  python erzeuge.py
import re, os
HIER = os.path.dirname(os.path.abspath(__file__))
SK = os.path.dirname(HIER); OUT = HIER
os.makedirs(os.path.join(OUT, 'src'), exist_ok=True); os.makedirs(os.path.join(OUT, 'elf'), exist_ok=True)
plan=[('bahnuebergang',range(1,7)),('codeschloss',range(1,5)),('daemmerung',range(1,4)),('drehzahl',range(1,5)),
('foerderband',range(1,6)),('i2c_ampel',range(1,5)),('kinosaal',range(1,5)),('meldeleuchten',range(1,5)),('prellen',range(0,4)),('rfid',range(1,5)),
('schrittmotor',range(1,6)),('servo_schranke',range(1,5)),('servomotor',range(1,5)),('tank',range(1,5)),('wetterstation',range(1,6))]
envs=[]
for name,st in plan:
    src=open(f'{SK}/main_{name}.cpp',encoding='utf-8').read()
    m=re.search(r'^#define STUFE \d+',src,re.M); assert m, name
    for n in st:
        e=f'{name}_s{n}'
        body=src[:m.start()]+f'#define STUFE {n}   // (Stufentest: fest eingestellt)'+src[m.end():]
        open(f'{OUT}/src/{e}.cpp','w',encoding='utf-8',newline='\n').write(f'// Kopie von main_{name}.cpp für den Stufentest – nur STUFE geändert.\n'+body)
        envs.append(e)
ini=['; Machinula – Stufentest: baut alle Stufen aller Schüler-Sketche.',
'; Alles bauen:        pio run',
'; Eine Stufe bauen:   pio run -e servomotor_s1',
'; Die ELFs landen gesammelt im Ordner elf/ (Name = Umgebung, z. B. elf/servomotor_s1.elf).','',
'[platformio]','build_cache_dir = .pio/cache','',
'[env]','; Einstellungen wie im Projekt der Musterlösungen (Board-Datei in boards/).',
'platform = ststm32','board = nucleo_c031c6','framework = arduino',
'board_build.mcu = stm32c031c6tx','board_build.variant = STM32C0xx/C031C(4-6)(T-U)',
'board_build.arduino.variant_h = variant_NUCLEO_C031C6.h','build_flags =','    -DSTM32C031xx',
'lib_deps = chris--a/Keypad@^3.1.1','extra_scripts = post:elf_sammeln.py','']
for e in envs: ini += [f'[env:{e}]', f'build_src_filter = -<*> +<{e}.cpp>','']
open(f'{OUT}/platformio.ini','w',newline='\n').write('\n'.join(ini))
print(len(envs), 'Stufen erzeugt')
