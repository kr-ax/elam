import * as vscode from 'vscode';
import { randomBytes } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import * as path from 'node:path';
import { SimClient } from './simclient.ts';
import { SCENE_IDS } from './scenes/scene.ts';
import { getWebviewHtml } from './webview.ts';
import { SCENARIOS } from './scenarios.ts';
import { loadAufbauText, type AufbauEntry } from './aufbau-info.ts';

let panel: vscode.WebviewPanel | undefined;
let sim: SimClient | undefined;
let watcher: vscode.Disposable | undefined;
let elfFile: string | undefined;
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
let aufbauWatcher: vscode.Disposable | undefined;
let aufbauTimer: NodeJS.Timeout | undefined;
let aufbauKey: string | null = null;

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand('m0plus.openSimulator', () => openSimulator(context)),
    vscode.commands.registerCommand('m0plus.selectElf', async () => {
      await pickElf();
      await openSimulator(context);
    }),
    { dispose: () => disposeAll() },
  );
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
  panel.webview.html = getWebviewHtml(nonce, panel.webview.cspSource, String(context.extension.packageJSON?.version ?? ''));

  panel.webview.onDidReceiveMessage(async (m) => {
    if (m?.type !== 'cmd' || !sim) return;
    switch (m.cmd) {
      case 'ready':
        if (functionsMsg) void panel?.webview.postMessage(functionsMsg);
        postAufbau();
        sim.requestListing(null);
        push();
        break;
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
      case 'scene':
        if (m.value?.id === 'aufbau') {
          const e = aufbau.find((a) => a.key === String(m.value?.key));
          aufbauKey = e?.config ? e.key : null;
          sim.setScene(e?.config ? 'aufbau' : null, undefined, e?.config ?? undefined);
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
      case 'start': sim.start(); break;
      case 'pause': sim.pause(); break;
      case 'reset': sim.reset(); break;
      case 'speed':
        speedValue = String(m.value);
        sim.setSpeed(speedValue === 'max' ? Infinity : Number(speedValue));
        break;
      case 'load':
        if (await pickElf()) { clearSolution(); await loadElf(false); }
        break;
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
    sim.fail('Keine Firmware gefunden. Zuerst in PlatformIO bauen, „ELF wählen …" verwenden oder die Musterlösung ankreuzen.');
    push();
  }
  setupWatcher();
  await loadAufbau();
  setupAufbauWatcher();
}

/** Aufbau-Dateien (*.elam) im Projektordner lesen; sortiert nach Pfad. */
async function loadAufbau(): Promise<void> {
  const found = await vscode.workspace.findFiles('**/*.elam', '**/{node_modules,.pio}/**', 30);
  found.sort((a, b) => a.fsPath.localeCompare(b.fsPath));
  const root = workspaceRoot() ?? '';
  aufbau = await Promise.all(found.map(async (u) => {
    const rel = root ? path.relative(root, u.fsPath) : u.fsPath;
    const text = await readFile(u.fsPath, 'utf8').catch((e: Error) => `{"__fehler": "${e.message}"}`);
    return loadAufbauText(rel.replace(/\\/g, '/'), rel, text);
  }));
  postAufbau();
  // gerade aktiver Aufbau: Schaltung im Simulator erneuern
  if (sim && aufbauKey) {
    const e = aufbau.find((a) => a.key === aufbauKey);
    sim.setScene(e?.config ? 'aufbau' : null, undefined, e?.config ?? undefined);
  }
}

function postAufbau(): void {
  void panel?.webview.postMessage({
    type: 'aufbau',
    list: aufbau.map((a) => ({ key: a.key, title: a.title, aufgabe: a.aufgabe, errors: a.errors, checks: a.checks, render: a.render, info: a.info })),
  });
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
    file: solutionId ? 'Musterlösung: ' + (SCENARIOS.find((s) => s.id === solutionId)?.title ?? solutionId) + ' (eingebaut)' : elfFile ?? '',
    speedValue,
    solutions,
    solution: solutionId,
    solutionSeq,
  });
}

function workspaceRoot(): string | undefined {
  return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
}

async function findElf(): Promise<string | undefined> {
  const configured = vscode.workspace.getConfiguration('m0plus').get<string>('elfPath', '').trim();
  const root = workspaceRoot();
  if (configured) return path.isAbsolute(configured) || !root ? configured : path.join(root, configured);
  const found = await vscode.workspace.findFiles('.pio/build/*/firmware.elf', '**/node_modules/**', 5);
  if (found.length === 0) return undefined;
  // jüngste Datei bevorzugen
  const stats = await Promise.all(found.map(async (u) => ({ u, t: (await vscode.workspace.fs.stat(u)).mtime })));
  stats.sort((a, b) => b.t - a.t);
  return stats[0].u.fsPath;
}

async function pickElf(): Promise<boolean> {
  const picked = await vscode.window.showOpenDialog({
    canSelectMany: false,
    filters: { 'ELF-Firmware': ['elf'], Alle: ['*'] },
    defaultUri: workspaceRoot() ? vscode.Uri.file(workspaceRoot()!) : undefined,
    title: 'Firmware-ELF auswählen',
  });
  if (!picked?.[0]) return false;
  elfFile = picked[0].fsPath;
  setupWatcher();
  return true;
}

async function loadElf(autoStart: boolean): Promise<void> {
  if (!sim || !elfFile) return;
  try {
    const bytes = await readFile(elfFile);
    sim.load(new Uint8Array(bytes));
    if (autoStart) sim.start();
  } catch (e) {
    sim.fail(`ELF nicht lesbar: ${(e as Error).message}`);
  }
  push();
}

function setupWatcher(): void {
  watcher?.dispose();
  watcher = undefined;
  if (!elfFile || !vscode.workspace.getConfiguration('m0plus').get<boolean>('autoReload', true)) return;
  const fsw = vscode.workspace.createFileSystemWatcher(
    new vscode.RelativePattern(path.dirname(elfFile), path.basename(elfFile)),
  );
  const onChange = () => {
    // PlatformIO schreibt die Datei evtl. in mehreren Schritten: kurz warten.
    if (reloadTimer) clearTimeout(reloadTimer);
    // eigene Firmware neu gebaut: eine laufende Musterlösung endet, die eigene Firmware startet
    reloadTimer = setTimeout(() => { clearSolution(); void loadElf(true); }, 400);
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

/** Musterlösung eines Szenarios laden und starten (id) bzw. beenden (null): dann die eigene Firmware laden, gestoppt. */
async function setSolution(id: string | null): Promise<void> {
  if (!sim) return;
  if (id !== null && !solutions.includes(id)) id = null;   // nur bekannte Szenarien (keine fremden Pfade)
  if (id !== null) {
    try {
      const bytes = await readFile(path.join(solutionDir, id + '.elf'));
      sim.load(new Uint8Array(bytes));
      sim.start();
      solutionId = id;
    } catch (e) {
      solutionId = null;
      sim.fail(`Musterlösung nicht lesbar: ${(e as Error).message}`);
    }
    solutionSeq++;
    return;
  }
  if (solutionId === null) { solutionSeq++; return; }
  solutionId = null;
  solutionSeq++;
  if (elfFile) await loadElf(false);
  else sim.unload('Musterlösung beendet. Keine eigene Firmware geladen.');
}
