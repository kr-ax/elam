/**
 * Unabhängiger Watchdog (IWDG) des STM32C031C6 (RM0490 Kapitel 22, seit 0.30.0).
 *
 * - KR: 0xCCCC startet (Zähler ab 0xFFF, nicht mehr abschaltbar), 0x5555 gibt PR, RLR und WINR frei, 0xAAAA lädt den Zähler
 *   mit RLR. Jeder andere Schreibzugriff auf KR sperrt die Register wieder.
 * - Der Zähler läuft mit LSI / (4 · 2^PR), LSI = 32 kHz (Datenblatt: 31 … 33 kHz bei 25 °C). Reset nach (Zähler + 1) Schritten,
 *   das ist die Formel aus der Arduino-Bibliothek IWatchdog.
 * - Fenster: Nachladen bei Zähler > WINR löst einen Reset aus. Ein Schreiben von WINR lädt den Zähler neu.
 * - SR: PVU 5 LSI-Takte, RVU und WVU 5 Schritte des Zählers nach dem Schreiben (RM0490: „up to five“).
 *
 * Nicht modelliert: Start über Option Bytes (IWDG_SW), Anhalten im Debugger. Hält Machinula die CPU an, steht auch der Watchdog.
 *
 * Ereignisse (Regel in bus.ts): Ablauf und Ende der Aktualisierung in SR, siehe `due`.
 */
import { Bus, type AccessSize, type Device } from './bus.ts';

export const STM32C031_IWDG = { BASE: 0x4000_3000, KR: 0x00, PR: 0x04, RLR: 0x08, SR: 0x0c, WINR: 0x10, LSI_HZ: 32_000 } as const;

export interface IwdgOptions {
  now: () => number;
  clockHz: number;
  /** Watchdog abgelaufen (oder außerhalb des Fensters nachgeladen) */
  onReset: () => void;
  /** `due` liegt früher als zuletzt gefragt */
  wake?: () => void;
}

export interface Stm32C031IwdgModel {
  readonly running: boolean;
  /** Zeit bis zum Ablauf nach dem Nachladen, in Sekunden */
  readonly timeout: number;
  readonly due: number;
  tick(): void;
  ticksToNextEvent(): number;
  reset(): void;
}

export function attachStm32c031Iwdg(bus: Bus, opts: IwdgOptions): Stm32C031IwdgModel {
  const R = STM32C031_IWDG, lsi = opts.clockHz / R.LSI_HZ;
  let pr = 0, rlr = 0xfff, winr = 0xfff, open = false, running = false;
  let value = 0xfff, since = 0;                 // Zählerstand `value` zum Takt `since`
  let pvu = 0, rvu = 0, wvu = 0;                // Ende der Aktualisierung (Takt)
  let seen = 0;                                 // Takt des letzten `tick()`

  const step = (): number => lsi * (4 << Math.min(pr, 6));
  const counter = (): number => value - Math.floor((opts.now() - since) / step());
  const start = (v: number): void => { value = v; since = opts.now(); opts.wake?.(); };
  const reload = (): void => {
    if (running && counter() > winr) opts.onReset(); else start(rlr);
  };
  const expiry = (): number => (running ? Math.ceil(since + (value + 1) * step()) : Infinity);
  const due = (): number => {
    let d = expiry();
    const n = opts.now();
    for (const t of [pvu, rvu, wvu]) if (t > n && t < d) d = t;
    return d;
  };

  const dev: Device = {
    quietRead: () => true,                      // alles, was sich ändert, ist ein Ereignis
    read(offset, size) {
      const n = opts.now(), reg = offset & ~3;
      const w = reg === R.PR ? pr : reg === R.RLR ? rlr : reg === R.WINR ? winr
        : reg === R.SR ? (pvu > n ? 1 : 0) | (rvu > n ? 2 : 0) | (wvu > n ? 4 : 0) : 0;
      return (w >>> ((offset & 3) * 8)) & (size === 4 ? 0xffff_ffff : (1 << (size * 8)) - 1);
    },
    write(offset, _size: AccessSize, v) {
      if (offset & 3) return;                   // nur Halbwort- und Wortzugriffe auf das untere Halbwort
      const n = opts.now();
      if (offset === R.KR) {
        open = (v & 0xffff) === 0x5555;
        if ((v & 0xffff) === 0xcccc && !running) { running = true; start(0xfff); }
        else if ((v & 0xffff) === 0xaaaa) reload();
        return;
      }
      if (!open) return;
      if (offset === R.PR && pvu <= n) {
        const c = running ? counter() : value;
        pr = v & 7;
        start(c);
        pvu = Math.ceil(n + 5 * lsi);
      } else if (offset === R.RLR && rvu <= n) { rlr = v & 0xfff; rvu = Math.ceil(n + 5 * step()); }
      else if (offset === R.WINR && wvu <= n) { winr = v & 0xfff; start(rlr); wvu = Math.ceil(n + 5 * step()); }
      opts.wake?.();
    },
  };
  bus.mapDevice('IWDG', R.BASE, 0x400, dev);

  return {
    get running() { return running; },
    get timeout() { return ((rlr + 1) * step()) / opts.clockHz; },
    get due() { return due(); },
    tick() {
      const n = opts.now();
      for (const t of [pvu, rvu, wvu]) if (t > seen && t <= n) bus.activity++;   // SR hat sich geändert: Eine Warteschleife darf darüber nicht hinwegspringen
      seen = n;
      if (n >= expiry()) opts.onReset();
    },
    ticksToNextEvent: () => { const d = due(); return d === Infinity ? Infinity : Math.max(0, d - opts.now()); },
    reset() { pr = 0; rlr = winr = value = 0xfff; open = running = false; pvu = rvu = wvu = 0; },
  };
}
