/** Versuchsaufbau im Browser: Jeder Aufbau liegt im Speicher und wird im Browser gemerkt, bis er geschlossen wird.
 *  Als Datei gesichert wird er mit „Speichern unter …“ (.machinula, dasselbe Format wie in VS Code); .elam-Dateien bis 0.36.1 lassen sich öffnen. */
import { T } from '../../vscode-extension/src/i18n.ts';
import type { SimLink } from '../../vscode-extension/src/simlink.ts';
import { aufbauFileBase, aufbauFileText, aufbauListe, loadAufbauText, memAufbauKey, newAufbauText, pinBlock, textForFile, type AufbauEntry, type MemAufbau } from '../../vscode-extension/src/aufbau-info.ts';
import { partCodeText, partInfoBody } from '../../vscode-extension/src/partinfo.ts';
import { PART_NAMES, PART_TYPES, type PartType } from '../../vscode-extension/src/scenes/aufbau-model.ts';
import { confirmBox, copyText, download, toast } from './dialog.ts';

export interface AufbauHost {
  command(m: { cmd: string; value?: any }): boolean;
  /** Datei aus Auswahl oder Hineinziehen; dieselbe Datei öffnet einen eigenen, neuen Aufbau */
  openText(text: string, name: string): void;
  message(): ReturnType<typeof aufbauListe>;
  /** neu berechnen, z. B. Befunde nach dem Umschalten der Sprache */
  rebuild(): void;
  publish(): void;
}

export function aufbauHost(sim: SimLink, toPage: (m: unknown) => void, start: MemAufbau[], keep: () => void, pickFile: () => void): AufbauHost {
  const mem = start;
  let list: AufbauEntry[] = [];
  let active: string | null = null;
  let select: string | null = null;

  const rebuild = (): void => { list = mem.map((m) => loadAufbauText(m.key, '', m.text)); };
  const scene = (): void => {
    const e = list.find((a) => a.key === active);
    if (active) sim.setScene(e?.config ? 'aufbau' : null, undefined, e?.config ?? undefined, e?.key);
  };
  function publish(): void {
    keep(); rebuild();   // keep kann Aufbauten aus einem anderen Tab ergänzen
    toPage({ type: 'aufbau', select, ...aufbauListe(list, mem) });
    select = null;
    scene();
  }
  function add(title: string, text: string, m: Partial<MemAufbau>): void {
    const key = memAufbauKey(title, mem);
    mem.push({ key, text, dirty: false, ...m });
    select = key;
    publish();
  }

  async function close(key: string): Promise<void> {
    const m = mem.find((x) => x.key === key), e = list.find((x) => x.key === key);
    if (!m || !e) return;
    const detail = m.dirty ? T('Er ist nicht gespeichert – die Änderungen gehen verloren.') : T('Die gespeicherte Datei bleibt erhalten.');
    if (!(await confirmBox(T('Versuchsaufbau „{0}“ schließen?', e.title), detail, T('Schließen')))) return;
    mem.splice(mem.indexOf(m), 1);
    if (active === key) { active = null; sim.setScene(null); }
    publish();
  }

  function command(m: { cmd: string; value?: any }): boolean {
    const key = String(m.value?.key ?? ''), typ = String(m.value?.typ ?? '') as PartType;
    const entry = mem.find((x) => x.key === key), e = list.find((x) => x.key === key);
    switch (m.cmd) {
      case 'scene':
        if (m.value?.id !== 'aufbau') { active = null; return false; }
        active = e?.config ? key : null;
        sim.setScene(active ? 'aufbau' : null, undefined, e?.config ?? undefined, e?.key);
        return true;
      case 'aufbauNew': { const t = T('Mein Versuchsaufbau'); add(t, newAufbauText(t), { dirty: true }); return true; }
      case 'aufbauOpen': pickFile(); return true;
      case 'aufbauSave':
        if (entry && m.value?.config) { entry.text = aufbauFileText(m.value.config); entry.dirty = true; publish(); }
        return true;
      case 'aufbauSaveAs':
        if (entry && e) {
          const name = entry.lastFile?.replace(/\.elam$/i, '.machinula') ?? `${aufbauFileBase(e.title)}.machinula`;
          entry.text = textForFile(entry.text, name);
          download(name, entry.text);
          entry.dirty = false; entry.lastFile = name; publish();
        }
        return true;
      case 'aufbauPins':
        if (!e?.config) toast(T('Machinula: Die Aufbau-Datei enthält Fehler.'));
        else void copyText(pinBlock(e.config, `${aufbauFileBase(e.title)}.machinula`)).then((ok) => { if (ok) toast(T('kopiert')); });
        return true;
      case 'aufbauDelete': void close(key); return true;
      case 'partInfo':
        if ((PART_TYPES as string[]).includes(typ)) toPage({ type: 'partInfo', typ, title: T(PART_NAMES[typ]), html: partInfoBody(typ, 'ps-') });
        return true;
      case 'partCode':
        if (m.value?.cmd === 'copyCode' && (PART_TYPES as string[]).includes(typ)) void copyText(partCodeText(typ) ?? '');
        return true;
    }
    return false;
  }

  function openText(text: string, name: string): void {
    const e = loadAufbauText('x', name, text);
    add(e.title, text, { lastFile: name });
  }

  rebuild();
  return { command, openText, message: () => aufbauListe(list, mem), rebuild, publish };
}
