/** Kern des Simulator-Threads, gemeinsam für VS Code (worker.ts) und Web-Version (packages/web/src/worker.ts): keine Node- oder Browser-Aufrufe. */
import { Simulator, type SimSnapshot, type FunctionEntry, type SceneId, type SceneCmd } from './simulator.ts';
import { setLang, type Lang, type Msg } from './i18n.ts';
import type { FunctionListing, HazardMode } from '@m0plus/core';
import type { AufbauConfig } from './scenes/aufbau-model.ts';
import type { NetPort, WebAnfrage, WebAntwort } from './scenes/esp-net.ts';

export type ToWorker =
  | { type: 'init'; clockHz: number }
  | { type: 'lang'; lang: Lang }
  | { type: 'load'; bytes: Uint8Array }
  | { type: 'start' | 'pause' | 'reset' }
  | { type: 'speed'; value: number }
  | { type: 'debug'; on: boolean }
  | { type: 'step' | 'stepOver' }
  | { type: 'pstep'; count: number; untilRetire: boolean }
  | { type: 'pmode'; mode: HazardMode }
  | { type: 'pview'; on: boolean }
  | { type: 'prefill' }
  | { type: 'mview'; base: number | null }
  | { type: 'sview'; on: boolean }
  | { type: 'tview'; on: boolean }
  | { type: 'tmview'; on: boolean }
  | { type: 'scene'; id: SceneId | null; intervalS?: number; aufbau?: AufbauConfig; key?: string }
  | { type: 'sceneCmd'; cmd: SceneCmd }
  | { type: 'sceneParam'; name: string; value: number }
  | { type: 'web'; nr: number; teil: string; anfrage: WebAnfrage }
  | { type: 'webStop'; nr: number }
  | { type: 'inputs'; levels: Record<string, boolean> }
  | { type: 'bounce'; pins: string[]; ms: number }
  | { type: 'consolein'; usart: 1 | 2; bytes: number[] }
  | { type: 'breakpoint'; address: number }
  | { type: 'listing'; address: number | null }
  | { type: 'fail'; message: Msg }
  | { type: 'unload'; message: Msg };
export type FromWorker =
  | { type: 'state'; snapshot: SimSnapshot }
  | { type: 'listing'; listing: FunctionListing | null; address: number | null }
  | { type: 'functions'; functions: FunctionEntry[] }
  | { type: 'web'; nr: number; antwort: WebAntwort };

/** `send` schickt an die Oberfläche; `soon` ruft sofort nach den wartenden Nachrichten auf (ohne Mindestpause); `netz` = Zugang zum echten Netz (nur VS Code). Liefert den Empfänger für Nachrichten. */
export function simLoop(send: (m: FromWorker) => void, soon: (f: () => void) => void, netz: NetPort | null = null): (m: ToWorker) => void {
  let sim = new Simulator(undefined, netz);
  let loopActive = false;
  let lastPost = 0;
  /** offene Anfragen aus dem Feld „Webseite“ und wie man sie abbricht */
  const web = new Map<number, () => void>();

  function post(): void {
    lastPost = Date.now();
    const snapshot = sim.snapshot();
    // Ereignisse gelten als zugestellt, sobald sie in dieser Nachricht stehen.
    if (snapshot.timing) sim.markTimingSent(snapshot.timing.last);
    if (snapshot.console) sim.markConsoleSent(snapshot.console.last);
    send({ type: 'state', snapshot } satisfies FromWorker);
  }

  function loop(): void {
    loopActive = false;
    const behind = sim.tick(Date.now(), 10);
    if (Date.now() - lastPost >= 33) post();
    if (sim.getState() === 'running') {
      loopActive = true;
      if (behind) soon(loop);
      else setTimeout(loop, 2);
    } else post();
  }

  return (m) => {
    switch (m.type) {
      case 'init': sim = new Simulator(m.clockHz, netz); break;
      case 'lang': setLang(m.lang); break;
      case 'load':
        sim.load(m.bytes);
        send({ type: 'functions', functions: sim.functions() } satisfies FromWorker);
        break;
      case 'debug': sim.setDebug(m.on); break;
      case 'step': sim.stepInstruction(); break;
      case 'stepOver': sim.stepOver(); break;
      case 'pstep': sim.pipelineStep(m.count, m.untilRetire); break;
      case 'pmode': sim.setPipelineMode(m.mode); break;
      case 'pview': sim.setPipelineView(m.on); break;
      case 'prefill': sim.pipelineRefill(); break;
      case 'mview': sim.setMemoryView(m.base); break;
      case 'sview': sim.setStackView(m.on); break;
      case 'tview': sim.setTimingView(m.on); break;
      case 'tmview': sim.setTimerView(m.on); break;
      case 'scene': sim.setScene(m.id, { intervalS: m.intervalS, aufbau: m.aufbau, key: m.key }); break;
      case 'sceneCmd': sim.sceneCmd(m.cmd); break;
      case 'sceneParam': sim.sceneParam(m.name, m.value); break;
      case 'web': {
        const nr = m.nr;
        if (web.has(nr) || web.size >= 60) { send({ type: 'web', nr, antwort: { ok: false, status: 0, typ: '', text: '' } }); break; }
        let zu = false;
        const stopp = sim.web(m.teil, m.anfrage, (antwort) => { zu = true; web.delete(nr); send({ type: 'web', nr, antwort }); });
        if (!zu) web.set(nr, stopp);
        break;
      }
      case 'webStop': web.get(m.nr)?.(); break;
      case 'inputs': sim.setInputs(m.levels); break;
      case 'bounce': sim.setBounce(m.pins, m.ms); break;
      case 'consolein': sim.consoleInput(m.usart, m.bytes); break;
      case 'breakpoint': sim.toggleBreakpoint(m.address); break;
      case 'listing':
        send({ type: 'listing', listing: sim.listing(m.address ?? undefined), address: m.address } satisfies FromWorker);
        return;
      case 'start': sim.start(); break;
      case 'pause': sim.pause(); break;
      case 'reset': sim.reset(); break;
      case 'speed': sim.setSpeed(m.value); break;
      case 'fail': sim.fail(m.message); break;
      case 'unload': sim.unload(m.message); break;
    }
    post();
    if (!loopActive && sim.getState() === 'running') {
      loopActive = true;
      soon(loop);
    }
  };
}
