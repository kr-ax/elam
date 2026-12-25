import { T, getLang, type Lang, type Msg } from './i18n.ts';
import type { SceneId } from './scenes/scene.ts';
import type { AufbauConfig } from './scenes/aufbau-model.ts';
import type { SimSnapshot } from './simulator.ts';
import { EMPTY_CPU, pinOutputs } from './simulator.ts';
import type { FunctionListing, HazardMode } from '@m0plus/core';
import type { FromWorker, ToWorker } from './simloop.ts';
import type { WebAnfrage, WebAntwort } from './scenes/esp-net.ts';

const EMPTY: SimSnapshot = {
  state: 'empty', ledOn: false, outputs: pinOutputs([]), pins: [], cycles: 0, simSeconds: 0, pc: 0, realtimeFactor: null, speed: 1,
  message: '', crash: null, lowPower: null, debug: false, cpu: EMPTY_CPU, breakpoints: [], pipeline: null, memory: null, stack: null, timing: null, console: null, epoch: -1, timers: null, timersOn: [], scene: null, adc: null,
};

/** Verbindung zum Simulator-Thread: worker_threads in VS Code (simclient.ts), Web Worker im Browser (packages/web) */
export interface SimPort { post(m: ToWorker): void; onMessage(f: (m: FromWorker) => void): void; onError(f: (message: string) => void): void }

/** Steuert den Simulator-Thread und merkt sich den letzten Zustand. Gemeinsam für VS Code und Web-Version. */
export class SimLink {
  snapshot: SimSnapshot = { ...EMPTY, message: T('Keine Firmware geladen.') };
  onState: (s: SimSnapshot) => void = () => {};
  onListing: (l: FunctionListing | null, address: number | null) => void = () => {};
  onFunctions: (f: Array<{ name: string; address: number; size: number }>) => void = () => {};
  onWeb: (nr: number, antwort: WebAntwort) => void = () => {};
  private readonly port: SimPort;

  constructor(port: SimPort, clockHz: number) {
    this.port = port;
    port.onMessage((m) => {
      if (m.type === 'state') {
        this.snapshot = m.snapshot;
        this.onState(m.snapshot);
      } else if (m.type === 'listing') this.onListing(m.listing, m.address);
      else if (m.type === 'functions') this.onFunctions(m.functions);
      else if (m.type === 'web') this.onWeb(m.nr, m.antwort);
    });
    port.onError((message) => {
      this.snapshot = { ...this.snapshot, state: 'error', message: T('Simulator-Thread abgestürzt: {0}', message) };
      this.onState(this.snapshot);
    });
    this.setLang(getLang());
    this.send({ type: 'init', clockHz });
  }

  send(m: ToWorker): void { this.port.post(m); }
  setLang(lang: Lang): void { this.send({ type: 'lang', lang }); }
  load(bytes: Uint8Array): void { this.send({ type: 'load', bytes }); }
  start(): void { this.send({ type: 'start' }); }
  pause(): void { this.send({ type: 'pause' }); }
  reset(): void { this.send({ type: 'reset' }); }
  setSpeed(v: number): void { this.send({ type: 'speed', value: v }); }
  setDebug(on: boolean): void { this.send({ type: 'debug', on }); }
  step(): void { this.send({ type: 'step' }); }
  stepOver(): void { this.send({ type: 'stepOver' }); }
  toggleBreakpoint(address: number): void { this.send({ type: 'breakpoint', address }); }
  requestListing(address: number | null): void { this.send({ type: 'listing', address }); }
  pipelineStep(count = 1, untilRetire = false): void { this.send({ type: 'pstep', count, untilRetire }); }
  pipelineMode(mode: HazardMode): void { this.send({ type: 'pmode', mode }); }
  pipelineView(on: boolean): void { this.send({ type: 'pview', on }); }
  pipelineRefill(): void { this.send({ type: 'prefill' }); }
  memoryView(base: number | null): void { this.send({ type: 'mview', base }); }
  stackView(on: boolean): void { this.send({ type: 'sview', on }); }
  timingView(on: boolean): void { this.send({ type: 'tview', on }); }
  timerView(on: boolean): void { this.send({ type: 'tmview', on }); }
  setScene(id: SceneId | null, intervalS?: number, aufbau?: AufbauConfig, key?: string): void { this.send({ type: 'scene', id, intervalS, aufbau, key }); }
  sceneCmd(cmd: 'trainNow' | 'resetScore' | 'nextStep' | 'swapBox' | 'moduleOff' | 'moduleOn'): void { this.send({ type: 'sceneCmd', cmd }); }
  sceneParam(name: string, value: number): void { this.send({ type: 'sceneParam', name, value }); }
  setInputs(levels: Record<string, boolean>): void { this.send({ type: 'inputs', levels }); }
  setBounce(pins: string[], ms: number): void { this.send({ type: 'bounce', pins, ms }); }
  consoleInput(usart: 1 | 2, bytes: number[]): void { this.send({ type: 'consolein', usart, bytes }); }
  web(nr: number, teil: string, anfrage: WebAnfrage): void { this.send({ type: 'web', nr, teil, anfrage }); }
  webStop(nr: number): void { this.send({ type: 'webStop', nr }); }
  fail(message: Msg): void { this.send({ type: 'fail', message }); }
  unload(message: Msg): void { this.send({ type: 'unload', message }); }
}
