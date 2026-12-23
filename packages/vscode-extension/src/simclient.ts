import { Worker } from 'node:worker_threads';
import { SimLink } from './simlink.ts';

/** Simulator-Thread in VS Code (worker_threads) */
export class SimClient extends SimLink {
  private readonly worker: Worker;

  constructor(workerFile: string, clockHz: number) {
    const w = new Worker(workerFile);
    super({ post: (m) => w.postMessage(m), onMessage: (f) => { w.on('message', f); }, onError: (f) => { w.on('error', (e: Error) => f(e.message)); } }, clockHz);
    this.worker = w;
  }

  dispose(): Promise<number> { return this.worker.terminate(); }
}
