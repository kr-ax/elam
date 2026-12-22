import * as vscode from 'vscode';
import { randomBytes } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import { M, T, getLang, setLang, type Lang } from './i18n.ts';
import { SimClient } from './simclient.ts';
import { SCENE_IDS } from './scenes/scene.ts';
import { getWebviewHtml } from './webview.ts';
import { SCENARIOS } from './scenarios.ts';
import { PART_DOCS, partInfoBody, partInfoHtml } from './partinfo.ts';
import { elamFileHtml, summarizeElam, type ElamOpen } from './elamfile.ts';
import { ART_DEFS } from './aufbau-art.ts';
import { PART_TYPES, PART_NAMES, type PartType } from './scenes/aufbau-model.ts';
import { loadAufbauText, library, pinBlock, applyPinBlock, newAufbauText, aufbauFileText, aufbauFileBase, type AufbauEntry } from './aufbau-info.ts';

let panel: vscode.WebviewPanel | undefined;
/** Bauteilbeschreibung (seit 0.18.0): ein Fenster für alle Bauteile, wird wiederverwendet */
let infoPanel: vscode.WebviewPanel | undefined;
let infoTyp: PartType | null = null;
let sim: SimClient | undefined;
let watcher: vscode.Disposable | undefined;
let elfFile: string | undefined;
/** true = Datei über „ELF wählen …“ oder m0plus.elfPath festgelegt; false = automatisch gefunden (PlatformIO/Arduino IDE) */
let elfManual = false;
/** Programm frisch geladen und noch nicht gestartet (seit 0.18.2: Plakette „Neu geladen · ▶ Start drücken“) */
let fresh = false;
let speedValue = '1';
let reloadTimer: NodeJS.Timeout | undefined;
let functionsMsg: unknown;
// Musterlösungen (seit 0.12.0): eingebaute ELFs <Erweiterung>/loesungen/<Szenario-ID>.elf.
// Höchstens eine ist aktiv; solutionSeq zählt jede Änderung, damit die Checkbox im Webview nachzieht.
let solutionDir = '';
let solutions: string[] = [];
let solutionId: string | null = null;
let solutionSeq = 0;
// Eigener Aufbau (seit 0.17.0): *.elam-Dateien im Projektordner
let aufbau: AufbauEntry[] = [];
// Versuchsaufbauten ohne Datei im Projekt (kein Projekt geöffnet oder nur geöffnet), seit 0.17.6
interface MemAufbau { key: string; text: string; dirty: boolean; lastFile?: string }
const memAufbau: MemAufbau[] = [];
let fileAufbau: AufbauEntry[] = [];
let fileLoaded = false;
let aufbauWatcher: vscode.Disposable | undefined;
let aufbauTimer: NodeJS.Timeout | undefined;
let aufbauKey: string | null = null;
const aufbauText = new Map<string, string>();
let aufbauSelect: string | null = null;
let panelReady = false;

/** Befehl mit deutschem und englischem Eintrag (<id>.en) in der Befehlspalette; package.json zeigt den zur Sprache passenden */
const command = (id: string, run: () => Promise<void>): vscode.Disposable[] => [id, id + '.en'].map((c) => vscode.commands.registerCommand(c, run));

const configLang = (): Lang => (vscode.workspace.getConfiguration('m0plus').get<string>('language') === 'en' ? 'en' : 'de');
/** offene Karten von .elam-Dateien, nach dem Umschalten neu zeichnen */
const elamCards = new Set<() => void>();

/** Sprache umschalten (seit 0.25.0), ohne die Simulation anzuhalten: Die Schaltung im Simulator bleibt, nur die Texte kommen neu */
function applyLang(l: Lang): void {
  if (l === getLang()) return;
  setLang(l);
  sim?.setLang(l);
  readFileAufbau();
  buildAufbau();
  if (panelReady) void panel?.webview.postMessage({ type: 'lang', lang: l, aufbau: aufbauMessage() });
  push();
  if (infoPanel && infoTyp) fillPartInfo(infoPanel, infoTyp);
  for (const render of elamCards) render();
}

export function activate(context: vscode.ExtensionContext): void {
  setLang(configLang());
  context.subscriptions.push(
    ...command('m0plus.openSimulator', () => openSimulator(context)),
    ...command('m0plus.newAufbau', async () => { if (!panel) await openSimulator(context); await aufbauNew(); }),
    ...command('m0plus.openAufbau', async () => { if (!panel) await openSimulator(context); await aufbauOpen(); }),
    ...command('m0plus.selectElf', async () => {
      await pickElf();
      await openSimulator(context);
    }),
    vscode.workspace.onDidChangeConfiguration((e) => { if (e.affectsConfiguration('m0plus.language')) applyLang(configLang()); }),
    vscode.window.registerCustomEditorProvider('m0plus.elamFile', new ElamFileEditor(context), { webviewOptions: { retainContextWhenHidden: false } }),
    { dispose: () => disposeAll() },
  );
}

/** Doppelklick auf *.elam (seit 0.18.1): Versuchsaufbau im ELAM-Fenster öffnen, im Tab eine Karte zeigen */
class ElamFileEditor implements vscode.CustomTextEditorProvider {
  private readonly context: vscode.ExtensionContext;
  constructor(context: vscode.ExtensionContext) { this.context = context; }
  async resolveCustomTextEditor(doc: vscode.TextDocument, view: vscode.WebviewPanel): Promise<void> {
    view.webview.options = { enableScripts: true };
    let opened: ElamOpen = 'frage';
    const render = (): void => {
      view.webview.html = elamFileHtml(randomBytes(16).toString('hex'), view.webview.cspSource, summarizeElam(doc.getText(), path.basename(doc.uri.fsPath)), opened);
    };
    const sub = vscode.workspace.onDidChangeTextDocument((e) => { if (e.document.uri.toString() === doc.uri.toString()) render(); });
    elamCards.add(render);
    view.onDidDispose(() => { sub.dispose(); elamCards.delete(render); });
    view.webview.onDidReceiveMessage(async (m) => {
      if (m?.cmd === 'show') {
        opened = await openElamFile(this.context, doc.uri.fsPath); render();
        // Abfrage erledigt: Tab schließen (Entscheidung Nutzer 16.12.2026), nur wenn ELAM den Aufbau wirklich zeigt
        if (opened !== 'abbruch') closeTabOf(doc.uri, 'm0plus.elamFile');
      }
      if (m?.cmd === 'text') await vscode.commands.executeCommand('vscode.openWith', doc.uri, 'default');
    });
    render();   // seit 0.18.2 kein automatisches Öffnen mehr – erst der Klick auf „Im ELAM-Fenster öffnen“
  }
}

/** Tab einer Datei mit einem bestimmten Editor schließen */
function closeTabOf(uri: vscode.Uri, viewType: string): void {
  for (const g of vscode.window.tabGroups.all) for (const t of g.tabs) {
    const inp = t.input;
    if (inp instanceof vscode.TabInputCustom && inp.viewType === viewType && inp.uri.toString() === uri.toString()) void vscode.window.tabGroups.close(t);
  }
}

/** ELAM-Fenster öffnen bzw. nach vorn holen und den Versuchsaufbau aus der Datei wählen */
async function openElamFile(context: vscode.ExtensionContext, file: string): Promise<ElamOpen> {
  if (!panel) await openSimulator(context);
  else panel.reveal(vscode.ViewColumn.Beside, false);
  return aufbauOpenFile(file);
}

export function deactivate(): void {
  disposeAll();
}

function disposeAll(): void {
  watcher?.dispose();
  watcher = undefined;
  aufbauWatcher?.dispose();
  aufbauWatcher = undefined;
  panel?.dispose();
  panel = undefined;
  void sim?.dispose();
  sim = undefined;
}

/** Beschreibung eines Bauteils im eigenen Fenster neben dem Aufbau öffnen (seit 0.18.0) */
/** Beispielcode eines Bauteils im Editor öffnen oder kopieren */
async function partCode(t: PartType, cmd: string): Promise<void> {
  const code = PART_DOCS[t]?.code;
  if (!code) return;
  if (cmd === 'openCode') {
    const doc = await vscode.workspace.openTextDocument({ language: 'cpp', content: '#include <Arduino.h>\n\n' + code });
    await vscode.window.showTextDocument(doc, { preview: false, viewColumn: vscode.ViewColumn.Active });
  } else if (cmd === 'copyCode') await vscode.env.clipboard.writeText(code);
}

/** Beschreibung als Blatt im ELAM-Fenster (seit 0.18.2): verdeckt nichts, die geteilte Ansicht bleibt bedienbar */
function showPartSheet(typ: string): void {
  if (!(PART_TYPES as string[]).includes(typ) || !panel) return;
  const t = typ as PartType;
  void panel.webview.postMessage({ type: 'partInfo', typ: t, title: T(PART_NAMES[t]), html: partInfoBody(t, 'ps-') });
}

/** Beschreibung in einem eigenen VS-Code-Fenster („↗ In eigenem Fenster“) */
function openPartInfo(typ: string): void {
  if (!(PART_TYPES as string[]).includes(typ)) return;
  const t = typ as PartType;
  infoTyp = t;
  if (!infoPanel) {
    infoPanel = vscode.window.createWebviewPanel('elamPartInfo', '', { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true }, { enableScripts: true, retainContextWhenHidden: false });
    infoPanel.onDidDispose(() => { infoPanel = undefined; infoTyp = null; });
    infoPanel.webview.onDidReceiveMessage((m) => { if (infoTyp) void partCode(infoTyp, String(m?.cmd ?? '')); });
  } else infoPanel.reveal(undefined, true);
  fillPartInfo(infoPanel, t);
}

function fillPartInfo(p: vscode.WebviewPanel, t: PartType): void {
  p.title = T('Bauteil: {0}', T(PART_NAMES[t]));
  p.webview.html = partInfoHtml(t, randomBytes(16).toString('hex'), p.webview.cspSource, ART_DEFS);
}

async function openSimulator(context: vscode.ExtensionContext): Promise<void> {
  if (panel) {
    panel.reveal(vscode.ViewColumn.Beside);
    return;
  }
  const cfg = vscode.workspace.getConfiguration('m0plus');
  sim = new SimClient(path.join(context.extensionPath, 'dist', 'worker.js'), cfg.get<number>('clockHz', 48_000_000));
  sim.onState = () => push();
  sim.onFunctions = (functions) => {
    functionsMsg = { type: 'functions', functions };
    void panel?.webview.postMessage(functionsMsg);
  };
  sim.onListing = (listing, address) => void panel?.webview.postMessage({ type: 'listing', listing, address });
  panelReady = false;
  panel = vscode.window.createWebviewPanel('m0plusSim', 'ELAM', vscode.ViewColumn.Beside, {
    enableScripts: true,
    retainContextWhenHidden: true,
  });
  solutionDir = path.join(context.extensionPath, 'loesungen');
  solutions = (await readdir(solutionDir).catch(() => [] as string[]))
    .filter((f) => f.endsWith('.elf')).map((f) => f.slice(0, -4))
    .filter((id) => SCENARIOS.some((s) => s.id === id));
  solutionId = null;
  const nonce = randomBytes(16).toString('hex');
  panel.webview.html = getWebviewHtml(nonce, panel.webview.cspSource, String(context.extension.packageJSON?.version ?? ''), getLang());

  panel.webview.onDidReceiveMessage(async (m) => {
    if (m?.type !== 'cmd' || !sim) return;
    switch (m.cmd) {
      case 'ready':
        panelReady = true;
        void panel?.webview.postMessage({ type: 'lang', lang: getLang() });
        if (functionsMsg) void panel?.webview.postMessage(functionsMsg);
        postAufbau();
        sim.requestListing(null);
        push();
        break;
      case 'lang': {
        const l: Lang = m.value === 'en' ? 'en' : 'de';
        applyLang(l);
        // merken; schlägt das fehl (z. B. settings.json gesperrt), gilt die Wahl bis zum Schließen von VS Code
        await vscode.workspace.getConfiguration('m0plus').update('language', l, vscode.ConfigurationTarget.Global).then(undefined, () => undefined);
        break;
      }
      case 'debug': sim.setDebug(!!m.value); break;
      case 'step': sim.step(); break;
      case 'stepOver': sim.stepOver(); break;
      case 'pstep': sim.pipelineStep(Math.max(1, Math.min(1000, Number(m.value) || 1)), false); break;
      case 'pinstr': sim.pipelineStep(1, true); break;
      case 'pmode': sim.pipelineMode(m.value === 'none' || m.value === 'stall' ? m.value : 'forward'); break;
      case 'pview': sim.pipelineView(!!m.value); break;
      case 'prefill': sim.pipelineRefill(); break;
      case 'mview': sim.memoryView(m.value === null || m.value === undefined ? null : Number(m.value) >>> 0); break;
      case 'sview': sim.stackView(!!m.value); break;
      case 'bounce': sim.setBounce(Array.isArray(m.value?.pins) ? m.value.pins.slice(0, 16).map(String) : [], Number(m.value?.ms) || 0); break;
      case 'inputs': sim.setInputs(m.value && typeof m.value === 'object' ? m.value : {}); break;
      case 'consolein':
        if (Array.isArray(m.value?.bytes)) {
          sim.consoleInput(m.value.usart === 1 ? 1 : 2, m.value.bytes.slice(0, 256).map((b: unknown) => Number(b) & 0xff));
        }
        break;
      case 'tview': sim.timingView(!!m.value); break;
      case 'tmview': sim.timerView(!!m.value); break;
      case 'aufbauSave': void aufbauSave(String(m.value?.key ?? ''), m.value?.config); break;
      case 'aufbauPins': void aufbauPins(String(m.value?.key ?? '')); break;
      case 'aufbauNew': void aufbauNew(); break;
      case 'aufbauSaveAs': void aufbauSaveAs(String(m.value?.key ?? '')); break;
      case 'aufbauOpen': void aufbauOpen(); break;
      case 'aufbauDelete': void aufbauDelete(String(m.value?.key ?? '')); break;
      case 'partInfo': if (m.value?.window) openPartInfo(String(m.value?.typ ?? '')); else showPartSheet(String(m.value?.typ ?? '')); break;
      case 'partCode': if ((PART_TYPES as string[]).includes(String(m.value?.typ))) void partCode(m.value.typ as PartType, String(m.value?.cmd ?? '')); break;
      case 'scene':
        if (m.value?.id === 'aufbau') {
          const e = aufbau.find((a) => a.key === String(m.value?.key));
          aufbauKey = e?.config ? e.key : null;
          sim.setScene(e?.config ? 'aufbau' : null, undefined, e?.config ?? undefined, e?.key);
        } else {
          aufbauKey = null;
          sim.setScene(SCENE_IDS.includes(m.value?.id) ? m.value.id : null, Number(m.value?.intervalS) || undefined);
        }
        break;
      case 'sceneCmd':
        if (m.value === 'trainNow' || m.value === 'resetScore' || m.value === 'nextStep' || m.value === 'swapBox' || m.value === 'moduleOff' || m.value === 'moduleOn') sim.sceneCmd(m.value);
        break;
      case 'sceneParam':
        if (typeof m.value?.name === 'string' && Number.isFinite(Number(m.value?.value))) sim.sceneParam(m.value.name.slice(0, 16), Number(m.value.value));
        break;
      case 'bp': sim.toggleBreakpoint(Number(m.value)); break;
      case 'listing': sim.requestListing(m.value === null || m.value === undefined ? null : Number(m.value)); break;
      case 'start': fresh = false; sim.start(); break;
      case 'pause': sim.pause(); break;
      case 'reset': fresh = false; sim.reset(); break;
      case 'speed':
        speedValue = String(m.value);
        sim.setSpeed(speedValue === 'max' ? Infinity : Number(speedValue));
        break;
      case 'load':
        if (await pickElf()) { clearSolution(); await loadElf(false); }
        break;
      case 'autoFind': { // seit 0.18.2: zurück zur automatischen Suche (eine gewählte Datei wird vergessen)
        const f = await findElf(true);
        if (f) { elfFile = f; elfManual = false; clearSolution(); setupWatcher(); await loadElf(false); }
        else void vscode.window.showInformationMessage(T('ELAM: Keine gebaute Firmware im Projekt gefunden (.pio/build/…/firmware.elf bzw. build/…/*.ino.elf).'));
        break;
      }
      case 'solution':
        await setSolution(typeof m.value === 'string' ? m.value : null);
        break;
    }
    push();
  }, undefined, context.subscriptions);

  panel.onDidDispose(() => {
    watcher?.dispose();
    watcher = undefined;
    aufbauWatcher?.dispose();
    aufbauWatcher = undefined;
    panel = undefined;
    void sim?.dispose();
    sim = undefined;
    functionsMsg = undefined;
  }, undefined, context.subscriptions);

  elfFile = await findElf();
  if (elfFile) await loadElf(false);
  else {
    sim.fail(M('Keine Firmware gefunden. In PlatformIO bauen oder in der Arduino IDE „Kompilierte Binärdatei exportieren“ – oder über die Taste „Kein Programm ▾“ → „Anderes Programm laden …“ wählen bzw. die Musterlösung ankreuzen.'));
    push();
  }
  setupWatcher();
  await loadAufbau();
  setupAufbauWatcher();
}

/** Aufbau-Dateien (*.elam) im Projektordner lesen; sortiert nach Pfad. */
async function loadAufbau(force = false): Promise<void> {
  const found = vscode.workspace.workspaceFolders?.length ? await vscode.workspace.findFiles('**/*.elam', '**/{node_modules,.pio}/**', 30) : [];
  found.sort((a, b) => a.fsPath.localeCompare(b.fsPath));
  const texts = await Promise.all(found.map(async (u) => [u, await readFile(u.fsPath, 'utf8').catch((e: Error) => JSON.stringify({ __fehler: e.message }))] as const));
  const same = texts.length === aufbauText.size && texts.every(([u, t]) => aufbauText.get(u.fsPath) === t);
  if (same && fileLoaded && !force) return;
  fileLoaded = true;
  aufbauText.clear();
  for (const [u, text] of texts) aufbauText.set(u.fsPath, text);
  readFileAufbau();
  publishAufbau();
}

/** Einträge der Projektdateien aus dem gelesenen Text bilden (Befunde in der gewählten Sprache) */
function readFileAufbau(): void {
  const root = workspaceRoot() ?? '';
  fileAufbau = [...aufbauText].map(([file, text]) => loadAufbauText((root ? path.relative(root, file) : file).replace(/\\/g, '/'), file, text));
}

/** Liste aus Dateien und Versuchsaufbauten im Speicher bilden, an die Ansicht schicken, Schaltung erneuern */
function publishAufbau(): void {
  buildAufbau();
  postAufbau();
  // gerade aktiver Aufbau: Schaltung im Simulator erneuern
  if (sim && aufbauKey) {
    const e = aufbau.find((a) => a.key === aufbauKey);
    sim.setScene(e?.config ? 'aufbau' : null, undefined, e?.config ?? undefined, e?.key);
  }
}

function buildAufbau(): void {
  aufbau = [...fileAufbau, ...memAufbau.map((m) => loadAufbauText(m.key, '', m.text))];
}

function postAufbau(): void {
  void panel?.webview.postMessage({ type: 'aufbau', select: aufbauSelect, ...aufbauMessage() });
  if (panelReady) aufbauSelect = null;
}

function aufbauMessage(): { lib: unknown; list: unknown[] } {
  return {
    lib: library(),
    list: aufbau.map((a) => {
      const m = memAufbau.find((x) => x.key === a.key);
      return { key: a.key, title: a.title, aufgabe: a.aufgabe, errors: a.errors, checks: a.checks, render: a.render, info: a.info, config: a.config, mem: !!m, dirty: !!m?.dirty, saved: m?.lastFile ? path.basename(m.lastFile) : '' };
    }),
  };
}

/** Editor: ganze Konfiguration speichern (seit 0.17.1); im Speicher, wenn der Aufbau keine Datei im Projekt hat */
async function aufbauSave(key: string, raw: unknown): Promise<void> {
  const e = aufbau.find((a) => a.key === key);
  if (!e || !raw || typeof raw !== 'object') return;
  const text = aufbauFileText(raw as Parameters<typeof aufbauFileText>[0]);
  const m = memAufbau.find((x) => x.key === key);
  if (m) { m.text = text; m.dirty = true; publishAufbau(); return; }
  try { await writeFile(e.file, text, 'utf8'); }
  catch (err) { void vscode.window.showErrorMessage(T('ELAM: Versuchsaufbau konnte nicht gespeichert werden: {0}', (err as Error).message)); return; }
  await loadAufbau();
}

/** Pinbelegung als Konstanten in src/main.cpp neben der Aufbau-Datei eintragen */
async function aufbauPins(key: string): Promise<void> {
  const e = aufbau.find((a) => a.key === key);
  if (!e?.config) { void vscode.window.showWarningMessage(T('ELAM: Die Aufbau-Datei enthält Fehler.')); return; }
  // PlatformIO: src/main.cpp · Arduino IDE: <Ordner>/<Ordner>.ino (seit 0.17.8)
  const sketchIn = (dir: string) => [path.join(dir, 'src', 'main.cpp'), path.join(dir, path.basename(dir) + '.ino')];
  const candidates = e.file ? sketchIn(path.dirname(e.file)) : [];
  const root = workspaceRoot();
  if (root) candidates.push(...sketchIn(root));
  let target: string | undefined;
  for (const c of candidates) { try { await readFile(c); target = c; break; } catch { /* weiter */ } }
  if (!target) { void vscode.window.showWarningMessage(root ? T('ELAM: Kein Sketch gefunden (src/main.cpp bzw. <Ordner>.ino neben der Aufbau-Datei oder im Projektordner).') : T('ELAM: Ohne geöffneten Projekt- oder Sketch-Ordner gibt es keinen Sketch. Ordner öffnen (Datei → Ordner öffnen) und den Versuchsaufbau dorthin speichern.')); return; }
  const doc = await vscode.workspace.openTextDocument(target);
  const next = applyPinBlock(doc.getText(), pinBlock(e.config, e.file ? path.basename(e.file) : `${aufbauFileBase(e.title)}.elam`));
  const edit = new vscode.WorkspaceEdit();
  edit.replace(doc.uri, new vscode.Range(doc.positionAt(0), doc.positionAt(doc.getText().length)), next);
  await vscode.workspace.applyEdit(edit);
  await vscode.window.showTextDocument(doc, { preview: false, viewColumn: vscode.ViewColumn.One });
  void vscode.window.showInformationMessage(T('ELAM: Pinbelegung in {0} eingetragen (noch nicht gespeichert).', path.basename(target)));
}

/** freier Schlüssel für einen Versuchsaufbau im Speicher */
function memKey(title: string): string {
  const base = aufbauFileBase(title);
  for (let n = 1; ; n++) { const k = `(nicht gespeichert)/${base}${n > 1 ? '-' + n : ''}.elam`; if (!aufbau.some((a) => a.key === k) && !memAufbau.some((a) => a.key === k)) return k; }
}

/** Neuen Versuchsaufbau anlegen: mit Projekt als Datei im Projektordner, sonst nur im Speicher (seit 0.17.6) */
async function aufbauNew(): Promise<void> {
  const root = workspaceRoot();
  const title = (await vscode.window.showInputBox({
    title: T('ELAM: Neuen Versuchsaufbau anlegen'),
    prompt: root ? T('Name des Versuchsaufbaus') : T('Name des Versuchsaufbaus – kein Projekt geöffnet: gespeichert wird erst mit „Speichern unter …“'),
    value: T('Mein Versuchsaufbau'),
    validateInput: (v) => (v.trim() ? null : T('Bitte einen Namen eingeben.')),
  }))?.trim();
  if (!title) return;
  if (!root) {
    const key = memKey(title);
    memAufbau.push({ key, text: newAufbauText(title), dirty: true });
    aufbauSelect = key;
    publishAufbau();
    return;
  }
  const base = aufbauFileBase(title);
  let name = `${base}.elam`;
  for (let n = 2; ; n++) { try { await readFile(path.join(root, name)); name = `${base}-${n}.elam`; } catch { break; } }
  const file = path.join(root, name);
  await writeFile(file, newAufbauText(title), 'utf8');
  aufbauSelect = name;
  await loadAufbau();
}

const inWorkspace = (file: string): boolean => {
  const root = workspaceRoot();
  if (!root) return false;
  const rel = path.relative(root, file);
  return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel);
};

/** Speichern unter: fragt immer nach dem Ort – Kopie im Projekt oder anderswo, z. B. als Vorlage (seit 0.17.6) */
async function aufbauSaveAs(key: string): Promise<void> {
  const e = aufbau.find((a) => a.key === key);
  if (!e) return;
  const m = memAufbau.find((x) => x.key === key);
  const text = m ? m.text : aufbauText.get(e.file) ?? (await readFile(e.file, 'utf8'));
  const base = aufbauFileBase(e.title);
  const dir = m?.lastFile ? path.dirname(m.lastFile) : e.file ? path.dirname(e.file) : workspaceRoot() ?? path.join(os.homedir(), 'Documents');
  const target = await vscode.window.showSaveDialog({
    title: T('ELAM: Versuchsaufbau speichern unter'),
    saveLabel: T('Speichern'),
    defaultUri: vscode.Uri.file(path.join(dir, m ? (m.lastFile ? path.basename(m.lastFile) : `${base}.elam`) : `${base}${T('-kopie')}.elam`)),
    filters: { [T('ELAM-Versuchsaufbau')]: ['elam'] },
  });
  if (!target) return;
  const file = target.fsPath.toLowerCase().endsWith('.elam') ? target.fsPath : target.fsPath + '.elam';
  try { await writeFile(file, text, 'utf8'); }
  catch (err) { void vscode.window.showErrorMessage(T('ELAM: Speichern fehlgeschlagen: {0}', (err as Error).message)); return; }
  if (m && inWorkspace(file)) {
    // ab jetzt eine Datei im Projekt: der Speicher-Eintrag entfällt, gespeichert wird wieder automatisch
    memAufbau.splice(memAufbau.indexOf(m), 1);
    const saved = aufbauSelect = path.relative(workspaceRoot()!, file).replace(/\\/g, '/');
    await loadAufbau(true);
    void vscode.window.showInformationMessage(T('ELAM: Versuchsaufbau gespeichert ({0}). Änderungen werden ab jetzt automatisch gespeichert.', saved));
    return;
  }
  if (m) { m.dirty = false; m.lastFile = file; publishAufbau(); }
  void vscode.window.showInformationMessage(inWorkspace(file)
    ? T('ELAM: Kopie gespeichert ({0}) – sie erscheint im Menü unter „Versuchsaufbauten“.', path.relative(workspaceRoot()!, file))
    : T('ELAM: Versuchsaufbau gespeichert unter {0}.', file));
}

/** Versuchsaufbau aus einer Datei öffnen, z. B. eine Vorlage (seit 0.17.6) */
async function aufbauOpen(): Promise<void> {
  const pick = await vscode.window.showOpenDialog({ title: T('ELAM: Versuchsaufbau öffnen'), canSelectMany: false, filters: { [T('ELAM-Versuchsaufbau')]: ['elam'] } });
  if (!pick?.length) return;
  await aufbauOpenFile(pick[0].fsPath);
}

/** Versuchsaufbau aus einer Datei wählen (Dialog oder Doppelklick, seit 0.18.1 eigene Funktion) */
async function aufbauOpenFile(file: string): Promise<ElamOpen> {
  if (inWorkspace(file)) { aufbauSelect = path.relative(workspaceRoot()!, file).replace(/\\/g, '/'); await loadAufbau(true); return 'projekt'; }
  const had = memAufbau.find((m) => m.lastFile === file);
  if (had) { aufbauSelect = had.key; publishAufbau(); return 'speicher'; }
  let text: string;
  try { text = await readFile(file, 'utf8'); } catch (err) { void vscode.window.showErrorMessage(T('ELAM: Datei nicht lesbar: {0}', (err as Error).message)); return 'abbruch'; }
  const title = loadAufbauText('x', file, text).title;
  const root = workspaceRoot();
  if (root) {
    const copy = T('In das Projekt kopieren');
    const how = await vscode.window.showInformationMessage(T('Versuchsaufbau „{0}“ liegt außerhalb des Projekts.', title), { modal: true, detail: T('In das Projekt kopieren: Änderungen werden dort automatisch gespeichert.\nNur öffnen: Änderungen bleiben im Speicher, bis du „Speichern unter …“ wählst.') }, copy, T('Nur öffnen'));
    if (!how) return 'abbruch';
    if (how === copy) {
      let name = path.basename(file);
      for (let n = 2; ; n++) { try { await readFile(path.join(root, name)); name = `${path.basename(file, '.elam')}-${n}.elam`; } catch { break; } }
      await writeFile(path.join(root, name), text, 'utf8');
      aufbauSelect = name; await loadAufbau(true); return 'kopie';
    }
  }
  const key = memKey(title);
  memAufbau.push({ key, text, dirty: false, lastFile: file });
  aufbauSelect = key;
  publishAufbau();
  return 'speicher';
}

/** Aufbau-Datei nach Rückfrage in den Papierkorb verschieben; Aufbau im Speicher verwerfen (seit 0.17.6) */
async function aufbauDelete(key: string): Promise<void> {
  const e = aufbau.find((a) => a.key === key);
  if (!e) return;
  const m = memAufbau.find((x) => x.key === key);
  const ok = await vscode.window.showWarningMessage(
    m ? T('Versuchsaufbau „{0}“ schließen?', e.title) : T('Versuchsaufbau „{0}“ löschen?', e.title),
    { modal: true, detail: m ? (m.dirty ? T('Er ist nicht gespeichert – die Änderungen gehen verloren.') : T('Die gespeicherte Datei bleibt erhalten.')) : T('Die Datei {0} wird in den Papierkorb verschoben.', key) },
    m ? T('Schließen') : T('Löschen'),
  );
  if (!ok) return;
  if (m) memAufbau.splice(memAufbau.indexOf(m), 1);
  else {
    try { await vscode.workspace.fs.delete(vscode.Uri.file(e.file), { useTrash: true }); }
    catch (err) { void vscode.window.showErrorMessage(T('ELAM: Versuchsaufbau konnte nicht gelöscht werden: {0}', (err as Error).message)); return; }
  }
  if (aufbauKey === key) { aufbauKey = null; sim?.setScene(null); }
  if (m) publishAufbau(); else await loadAufbau(true);
}

function setupAufbauWatcher(): void {
  aufbauWatcher?.dispose();
  const fsw = vscode.workspace.createFileSystemWatcher('**/*.elam');
  const again = (): void => {
    if (aufbauTimer) clearTimeout(aufbauTimer);
    aufbauTimer = setTimeout(() => void loadAufbau(), 300);
  };
  fsw.onDidChange(again); fsw.onDidCreate(again); fsw.onDidDelete(again);
  aufbauWatcher = fsw;
}

function push(): void {
  if (!panel || !sim) return;
  void panel.webview.postMessage({
    type: 'state',
    snapshot: sim.snapshot,
    file: solutionId ? '' : elfFile ?? '',
    speedValue,
    ownFile: elfFile ?? '',
    ownAuto: !elfManual,
    fresh,
    solutions,
    solution: solutionId,
    solutionSeq,
  });
}

function workspaceRoot(): string | undefined {
  return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
}

/** Suchmuster für automatisch gefundene Firmware (seit 0.17.8 auch Export der Arduino IDE):
 *  PlatformIO: .pio/build/<env>/firmware.elf · Arduino IDE 2: <Sketch>/build/<FQBN>/<Sketch>.ino.elf
 *  (Sketch-Ordner selbst geöffnet oder der Sketchbook-Ordner mit Sketchen eine Ebene darunter). */
const ELF_GLOB = '{.pio/build/*/firmware.elf,build/*/*.ino.elf,*/build/*/*.ino.elf}';

async function findElf(ignoreSetting = false): Promise<string | undefined> {
  const configured = ignoreSetting ? '' : vscode.workspace.getConfiguration('m0plus').get<string>('elfPath', '').trim();
  const root = workspaceRoot();
  elfManual = !!configured;
  if (configured) return path.isAbsolute(configured) || !root ? configured : path.join(root, configured);
  if (!root) return undefined;
  const found = await vscode.workspace.findFiles(new vscode.RelativePattern(root, ELF_GLOB), '**/node_modules/**', 20);
  if (found.length === 0) return undefined;
  // jüngste Datei bevorzugen
  const stats = await Promise.all(found.map(async (u) => ({ u, t: (await vscode.workspace.fs.stat(u)).mtime })));
  stats.sort((a, b) => b.t - a.t);
  return stats[0].u.fsPath;
}

async function pickElf(): Promise<boolean> {
  const picked = await vscode.window.showOpenDialog({
    canSelectMany: false,
    filters: { [T('ELF-Firmware')]: ['elf'], [T('Alle|Dateien')]: ['*'] },
    defaultUri: workspaceRoot() ? vscode.Uri.file(workspaceRoot()!) : undefined,
    title: T('Firmware-ELF auswählen'),
  });
  if (!picked?.[0]) return false;
  elfFile = picked[0].fsPath;
  elfManual = true;
  setupWatcher();
  return true;
}

async function loadElf(autoStart: boolean): Promise<void> {
  if (!sim || !elfFile) return;
  try {
    const bytes = await readFile(elfFile);
    sim.load(new Uint8Array(bytes));
    fresh = !autoStart;
    if (autoStart) sim.start();
  } catch (e) {
    sim.fail(M('ELF nicht lesbar: {0}', (e as Error).message));
  }
  push();
}

function setupWatcher(): void {
  watcher?.dispose();
  watcher = undefined;
  if (!vscode.workspace.getConfiguration('m0plus').get<boolean>('autoReload', true)) return;
  const root = workspaceRoot();
  // Festgelegte Datei: nur sie beobachten. Automatisch: alle Fundorte beobachten (PlatformIO-Build und Arduino-Export);
  // die zuletzt gebaute bzw. exportierte Datei wird geladen.
  let pattern: vscode.RelativePattern;
  if (elfManual || !root) {
    if (!elfFile) return;
    pattern = new vscode.RelativePattern(path.dirname(elfFile), path.basename(elfFile));
  } else pattern = new vscode.RelativePattern(root, ELF_GLOB);
  const fsw = vscode.workspace.createFileSystemWatcher(pattern);
  const onChange = (u: vscode.Uri) => {
    // PlatformIO bzw. die Arduino IDE schreiben die Datei evtl. in mehreren Schritten: kurz warten.
    if (reloadTimer) clearTimeout(reloadTimer);
    // eigene Firmware neu gebaut: eine laufende Musterlösung endet, die eigene Firmware wird geladen und wartet auf ▶ Start
    // (seit 0.18.2; bis 0.18.1 startete sie sofort)
    reloadTimer = setTimeout(() => { elfFile = u.fsPath; clearSolution(); void loadElf(false); }, 400);
  };
  fsw.onDidChange(onChange);
  fsw.onDidCreate(onChange);
  watcher = fsw;
}

function clearSolution(): void {
  if (solutionId === null) return;
  solutionId = null;
  solutionSeq++;
}

/** Musterlösung eines Szenarios laden (id; seit 0.18.2 ohne Start – ▶ Start drücken) bzw. beenden (null): dann die eigene Firmware laden, gestoppt. */
async function setSolution(id: string | null): Promise<void> {
  if (!sim) return;
  if (id !== null && !solutions.includes(id)) id = null;   // nur bekannte Szenarien (keine fremden Pfade)
  if (id !== null) {
    try {
      const bytes = await readFile(path.join(solutionDir, id + '.elf'));
      sim.load(new Uint8Array(bytes));
      fresh = true;
      solutionId = id;
    } catch (e) {
      solutionId = null;
      sim.fail(M('Musterlösung nicht lesbar: {0}', (e as Error).message));
    }
    solutionSeq++;
    return;
  }
  if (solutionId === null) { solutionSeq++; return; }
  solutionId = null;
  solutionSeq++;
  if (elfFile) await loadElf(false);
  else sim.unload(M('Musterlösung beendet. Keine eigene Firmware geladen.'));
}
