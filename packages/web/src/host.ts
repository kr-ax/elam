/** Gegenstück zu extension.ts für den Browser: Programme laden, Musterlösung, Sprache, Farbschema, Gemerktes.
 *  Läuft vor dem Skript der Oberfläche und stellt ihr acquireVsCodeApi() bereit. */
import { M, getLang, setLang, type Lang } from '../../vscode-extension/src/i18n.ts';
import { SCENE_IDS } from '../../vscode-extension/src/scenes/scene.ts';
import { SimLink } from '../../vscode-extension/src/simlink.ts';
import { simCommand } from '../../vscode-extension/src/simcommand.ts';
import './touch.ts';
import { aufbauHost } from './aufbau.ts';
import { zusammenfuehren } from './speicher.ts';
import { isAufbauFile, type MemAufbau } from '../../vscode-extension/src/aufbau-info.ts';
import type { FromWorker } from '../../vscode-extension/src/simloop.ts';

declare global {
  interface Window {
    /** von build.mjs: IDs mit Musterlösung; in der Einzeldatei zusätzlich Worker und ELF-Dateien */
    MACHINULA: { solutions: string[]; worker?: string; elf?: Record<string, string> };
    acquireVsCodeApi: () => { postMessage(m: { type: string; cmd: string; value?: any }): void; getState(): any; setState(s: unknown): void };
  }
}

const { solutions, worker: workerText, elf } = window.MACHINULA;

// ---------- Gemerktes (nur in diesem Browser; fehlt der Speicher, läuft alles ohne) ----------
const STORE = 'machinula', STORE_ALT = 'elam';   // bis 0.36.1; bleibt liegen, damit auch die alte HTML-Datei ihre Aufbauten behält
interface Gemerkt { state?: any; lang?: Lang; aufbau?: MemAufbau[] }
let saved: Gemerkt = {};
try { saved = JSON.parse(localStorage.getItem(STORE) ?? localStorage.getItem(STORE_ALT) ?? '{}') ?? {}; } catch { /* leer beginnen */ }
const mem: MemAufbau[] = Array.isArray(saved.aufbau) ? saved.aufbau : [];
saved.aufbau = mem;
const kopie = (l: MemAufbau[]): MemAufbau[] => l.map((m) => ({ ...m }));
/** Aufbauten, wie dieser Tab sie zuletzt im Speicher gesehen hat */
let basis = kopie(mem);

/** Was jetzt im Speicher steht, vielleicht von einem anderen Tab; null = nichts (Lesbares) da */
function gespeichert(): Gemerkt | null {
  try { const g = JSON.parse(localStorage.getItem(STORE) ?? 'null'); return g && typeof g === 'object' ? g : null; } catch { return null; }
}
/** Aufbauten anderer Tabs übernehmen; true = hier hat sich etwas geändert */
function abgleichen(dort: Gemerkt | null): boolean {
  if (!Array.isArray(dort?.aufbau)) return false;
  const neu = zusammenfuehren(basis, mem, dort.aufbau), anders = JSON.stringify(neu) !== JSON.stringify(mem);
  basis = kopie(dort.aufbau);
  if (anders) mem.splice(0, mem.length, ...kopie(neu));
  return anders;
}
/** Merken. Liefert true, wenn dabei Aufbauten eines anderen Tabs dazugekommen sind */
function save(patch: Pick<Gemerkt, 'state' | 'lang'> = {}): boolean {
  const dort = gespeichert(), anders = abgleichen(dort);
  saved = { ...saved, ...patch };
  try { localStorage.setItem(STORE, JSON.stringify({ ...saved, ...dort, ...patch, aufbau: mem })); basis = kopie(mem); } catch { /* gilt dann bis zum Schließen */ }
  return anders;
}

// ---------- Farbschema: wie im System, außer die umgebende Seite legt es mit data-theme fest ----------
const systemDark = matchMedia('(prefers-color-scheme: dark)');
function theme(): void {
  const set = document.documentElement.dataset.theme;
  const dark = set === 'dark' || (set !== 'light' && systemDark.matches);
  document.body.classList.toggle('vscode-dark', dark);
  document.body.classList.toggle('vscode-light', !dark);
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
}
theme();
systemDark.addEventListener('change', theme);
new MutationObserver(theme).observe(document.documentElement, { attributeFilter: ['data-theme'] });

// ---------- Nachrichten an die Oberfläche ----------
// Die Oberfläche hört auf „message“. Nachrichten anderer Fenster (isTrusted) erreichen sie nicht.
window.addEventListener('message', (e) => { if (e.isTrusted) e.stopImmediatePropagation(); });
const toPage = (data: unknown): void => { window.dispatchEvent(new MessageEvent('message', { data })); };

// ---------- Simulator ----------
const w = new Worker(workerText ? URL.createObjectURL(new Blob([workerText], { type: 'text/javascript' })) : 'worker.js');
let ready = false;
const sim = new SimLink({
  post: (m) => w.postMessage(m),
  onMessage: (f) => { w.onmessage = (e: MessageEvent<FromWorker>) => f(e.data); },
  onError: (f) => { w.onerror = (e) => f(e.message); },
}, 48_000_000);
let own: { name: string; bytes: Uint8Array } | null = null;
let solution: string | null = null;
let solutionSeq = 0;
/** zählt jede Wahl eines Programms: Eine langsam geladene Musterlösung darf eine spätere Wahl nicht überschreiben */
let pick = 0;
let fresh = false;
let speedValue = '1';

function push(): void {
  if (!ready) return;
  toPage({ type: 'state', snapshot: sim.snapshot, file: solution ? '' : own?.name ?? '', speedValue, ownFile: own?.name ?? '', ownAuto: false, fresh, solutions, solution, solutionSeq });
}
sim.onState = push;
sim.onFunctions = (functions) => toPage({ type: 'functions', functions });
sim.onWeb = (nr, antwort) => toPage({ type: 'web', nr, antwort });
sim.onListing = (listing, address) => toPage({ type: 'listing', listing, address });

// ---------- Programme ----------
function loadOwn(): void {
  if (own) { sim.load(own.bytes); fresh = true; }
  else sim.unload(M('Musterlösung beendet. Keine eigene Firmware geladen.'));
}

async function openFile(file: File | undefined): Promise<void> {
  if (!file) return;
  if (isAufbauFile(file.name)) { aufbau.openText(await file.text(), file.name); return; }
  const n = ++pick;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (n !== pick) return;
    own = { name: file.name, bytes };
    solution = null; solutionSeq++;
    loadOwn();
  } catch (e) { sim.fail(M('ELF nicht lesbar: {0}', (e as Error).message)); }
  push();
}

async function readSolution(id: string): Promise<Uint8Array> {
  if (elf) return Uint8Array.from(atob(elf[id]), (c) => c.charCodeAt(0));
  const r = await fetch(`loesungen/${id}.elf`);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
}

/** Musterlösung laden (wartet auf ▶ Start) bzw. beenden: dann wieder das eigene Programm */
async function setSolution(id: string | null): Promise<void> {
  const n = ++pick;
  if (id !== null && solutions.includes(id)) {
    try {
      const bytes = await readSolution(id);
      if (n !== pick) return;
      sim.load(bytes); fresh = true; solution = id;
    } catch (e) {
      if (n !== pick) return;
      solution = null; sim.fail(M('Musterlösung nicht lesbar: {0}', (e as Error).message));
    }
  } else if (solution !== null) { solution = null; loadOwn(); }
  solutionSeq++;
  push();
}

const input = document.createElement('input');
input.type = 'file';
// Tablets kennen die Endung .elf nicht und würden die Datei sperren
input.onchange = () => { void openFile(input.files?.[0]); input.value = ''; };

const pickFile = (ext: string): void => { if (matchMedia('(pointer: fine)').matches) input.accept = ext; input.click(); };
const aufbau = aufbauHost(sim, toPage, mem, () => { save(); }, () => pickFile('.machinula,.elam'));

// Ein anderer Tab hat etwas geändert: gleich übernehmen. Beim Wechsel in diesen Tab noch einmal, falls der Browser das Ereignis nicht meldet (file://)
const nachsehen = (): void => { if (ready && abgleichen(gespeichert())) { aufbau.publish(); push(); } };
window.addEventListener('storage', (e) => { if (e.key === STORE) nachsehen(); });
window.addEventListener('focus', nachsehen);
document.addEventListener('visibilitychange', () => { if (!document.hidden) nachsehen(); });

const hasFile = (e: DragEvent): boolean => !!e.dataTransfer?.types.includes('Files');
const dropping = (on: boolean): void => { document.body.classList.toggle('dropping', on); };
window.addEventListener('dragover', (e) => { if (hasFile(e)) { e.preventDefault(); e.dataTransfer!.dropEffect = 'copy'; dropping(true); } });
window.addEventListener('dragleave', (e) => { if (!e.relatedTarget) dropping(false); });
window.addEventListener('drop', (e) => { if (hasFile(e)) { e.preventDefault(); dropping(false); void openFile(e.dataTransfer!.files[0]); } });

// ---------- Befehle der Oberfläche ----------
function applyLang(l: Lang): void {
  setLang(l);
  sim.setLang(l);
  aufbau.rebuild();
  toPage({ type: 'lang', lang: l, aufbau: aufbau.message() });
}

function onCommand(m: { cmd: string; value?: any }): void {
  if (!simCommand(sim, m) && !aufbau.command(m)) switch (m.cmd) {
    case 'ready': ready = true; applyLang(saved.lang === 'en' ? 'en' : 'de'); aufbau.publish(); sim.requestListing(null); break;   // erster Start immer Deutsch
    case 'lang': { const l: Lang = m.value === 'en' ? 'en' : 'de'; if (l !== getLang()) { save({ lang: l }); applyLang(l); } break; }
    case 'scene': sim.setScene(SCENE_IDS.includes(m.value?.id) ? m.value.id : null, Number(m.value?.intervalS) || undefined); break;
    case 'start': fresh = false; sim.start(); break;
    case 'reset': fresh = false; sim.reset(); break;
    case 'speed': speedValue = String(m.value); sim.setSpeed(speedValue === 'max' ? Infinity : Number(speedValue)); break;
    case 'load': pickFile('.elf'); break;
    case 'solution': void setSolution(typeof m.value === 'string' ? m.value : null); break;
  }
  push();
}

window.acquireVsCodeApi = () => ({
  // wie in VS Code erst nach dem laufenden Skript der Oberfläche; Dateiauswahl, Speichern und Kopieren sofort, das erlaubt der Browser nur direkt beim Klick
  postMessage: (m) => { if (['load', 'aufbauOpen', 'aufbauSaveAs', 'aufbauPins', 'partCode'].includes(m.cmd)) onCommand(m); else queueMicrotask(() => onCommand(m)); },
  getState: () => saved.state,
  setState: (state) => { if (save({ state }) && ready) queueMicrotask(aufbau.publish); },
});
