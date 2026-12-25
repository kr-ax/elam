/** Simulator-Thread in VS Code: rechnet die Simulation, ohne VS Code zu blockieren (Kern in simloop.ts). */
import { parentPort } from 'node:worker_threads';
import { simLoop } from './simloop.ts';
import { nodeNet } from './netport.ts';

const port = parentPort!;
port.on('message', simLoop((m) => port.postMessage(m), setImmediate, nodeNet()));
