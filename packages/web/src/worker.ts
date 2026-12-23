/** Simulator-Thread im Browser (Kern in packages/vscode-extension/src/simloop.ts) */
import { simLoop, type ToWorker } from '../../vscode-extension/src/simloop.ts';

// setImmediate gibt es im Browser nicht, und setTimeout wartet mindestens 4 ms: eine Nachricht an sich selbst kommt sofort dran,
// aber erst nach den schon wartenden Befehlen der Oberfläche.
const { port1, port2 } = new MessageChannel();
let next: (() => void) | null = null;
port1.onmessage = () => { const f = next; next = null; f?.(); };
const receive = simLoop((m) => self.postMessage(m), (f) => { next = f; port2.postMessage(0); });
self.onmessage = (e: MessageEvent<ToWorker>) => receive(e.data);
