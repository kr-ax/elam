# Kopiert nach jedem Build die firmware.elf nach elf/<Umgebung>.elf (Machinula-Stufentest).
import os, shutil
Import("env")

def sammeln(source, target, env):
    ziel = os.path.join(env.subst("$PROJECT_DIR"), "elf")
    os.makedirs(ziel, exist_ok=True)
    datei = os.path.join(ziel, env.subst("$PIOENV") + ".elf")
    shutil.copyfile(target[0].get_abspath(), datei)
    print("Machinula-Stufentest: " + datei)

env.AddPostAction("$BUILD_DIR/${PROGNAME}.elf", sammeln)
