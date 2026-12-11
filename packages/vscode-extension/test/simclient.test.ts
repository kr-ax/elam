import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SimClient } from '../src/simclient.ts';

const blink = new URL('../../core/test/fixtures/nucleo-c031c6-blink.elf', import.meta.url);
const workerFile = new URL('../dist/worker.js', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');

function until(c: SimClient, pred: () => boolean, ms: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const iv = setInterval(() => {
      if (pred()) { clearInterval(iv); resolve(); }
      else if (Date.now() - t0 > ms) { clearInterval(iv); reject(new Error('Timeout: ' + JSON.stringify(c.snapshot))); }
    }, 10);
  });
}

test('Worker: 1x Echtzeit – LED schaltet nach ~0,5 s echter Zeit, Faktor nahe 1', async () => {
  const c = new SimClient(workerFile, 48_000_000);
  try {
    c.load(new Uint8Array(readFileSync(blink)));
    await until(c, () => c.snapshot.state === 'ready', 2000);
    const t0 = Date.now();
    c.start();
    await until(c, () => c.snapshot.ledOn, 2000);
    await until(c, () => !c.snapshot.ledOn, 3000);
    const wallMs = Date.now() - t0;
    assert.ok(wallMs > 450 && wallMs < 650, `LED-Aus nach ${wallMs} ms echter Zeit`);
    await until(c, () => c.snapshot.realtimeFactor !== null, 2000);
    assert.ok(c.snapshot.realtimeFactor! > 0.9 && c.snapshot.realtimeFactor! < 1.1, String(c.snapshot.realtimeFactor));
  } finally { await c.dispose(); }
});

test('Worker: „max“ rechnet deutlich schneller als Echtzeit', async () => {
  const c = new SimClient(workerFile, 48_000_000);
  try {
    c.load(new Uint8Array(readFileSync(blink)));
    c.setSpeed(Infinity);
    c.start();
    await until(c, () => c.snapshot.simSeconds > 1.5, 5000);
    c.pause();
    await until(c, () => c.snapshot.state === 'paused', 1000);
  } finally { await c.dispose(); }
});
