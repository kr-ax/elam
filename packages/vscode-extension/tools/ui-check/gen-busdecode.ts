// Snapshot-Folgen für busdecode.py (seit 0.13.11): RFID-Telegramm an PB7 (rfid_s2.elf, Karte Huber), SPI zu den
// Meldeleuchten (eingebaute Lösung meldeleuchten.elf) und seit 0.13.12 I2C.
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
function seq(elf: URL, scene: string, secs: number, name: string, card?: number): void {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(elf)));
  sim.setScene(scene as never); sim.setSpeed(Infinity); sim.setTimingView(true); sim.start();
  let now = Date.now(), sent = false; const snaps: unknown[] = [];
  while (sim.snapshot().cycles < secs * 48e6) {
    if (card !== undefined && !sent && sim.snapshot().cycles > 0.3 * 48e6) { sim.sceneParam('card', card); sent = true; }
    now += 16; sim.tick(now, 5);
    const s = JSON.parse(JSON.stringify(sim.snapshot()));
    if (s.timing) sim.markTimingSent(s.timing.last);
    snaps.push(s);
  }
  writeFileSync(join(OUT, `${name}-seq.json`), JSON.stringify(snaps));
  console.log('ok', name, snaps.length);
}
seq(new URL('../../../core/test/fixtures/stufen/rfid_s2.elf', import.meta.url), 'rfid', 0.5, 'busdecode-uart', 0);
seq(new URL('../../loesungen/meldeleuchten.elf', import.meta.url), 'shiftreg', 0.6, 'busdecode-spi');
// seit 0.13.12: I2C – test-i2c.elf (0x20 schreiben, 0xFE) und I2C-Ampel Stufe 4 (zuerst falsche Adresse 0x21 → NACK)
seq(new URL('../../../core/test/fixtures/test-i2c.elf', import.meta.url), 'pcf8574', 0.9, 'busdecode-i2c');
seq(new URL('../../../core/test/fixtures/stufen/i2c_ampel_s4.elf', import.meta.url), 'pcf8574', 1.0, 'busdecode-i2c-nack');
