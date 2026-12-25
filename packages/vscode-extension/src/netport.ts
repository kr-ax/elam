/** Echtes Netz für das WLAN-Modul im Versuchsaufbau (seit 0.35.0), nur in VS Code: läuft im Simulator-Thread. Verbindungen gibt es erst,
 *  wenn jemand am Modul „Echtes Netz“ einschaltet und das Programm sie anfordert. */
import * as net from 'node:net';
import * as tls from 'node:tls';
import * as dgram from 'node:dgram';
import * as dns from 'node:dns';
import * as http from 'node:http';
import * as https from 'node:https';
import { networkInterfaces } from 'node:os';
import type { NetEvents, NetPort, NetSock } from './scenes/esp-net.ts';

/** So lange wartet das Modul auf eine Verbindung und auf eine Webseite (ms); größte Antwort (Bytes) */
const T_OPEN = 8000, T_HTTP = 8000, MAX_BODY = 32768;

/** Adresse dieses Rechners im lokalen Netz */
function lanIp(): string {
  const all = Object.entries(networkInterfaces()).flatMap(([name, l]) => (l ?? []).filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')).map((a) => ({ name, ip: a.address })));
  const echt = all.filter((a) => !/^(docker|br-|veth|virbr|vEthernet|vboxnet|VirtualBox|VMware|tun|tap|wg|tailscale)/i.test(a.name));
  return (echt[0] ?? all[0])?.ip ?? '127.0.0.1';
}

function wrap(s: net.Socket, ev: () => NetEvents | null): NetSock {
  let zu = false;
  s.on('data', (b) => ev()?.data(new Uint8Array(b)));
  s.on('error', () => { /* 'close' folgt */ });
  s.on('close', () => { if (!zu) { zu = true; ev()?.close(); } });
  return {
    write: (b, done) => { if (zu || s.destroyed || !s.writable) done(false); else s.write(b, (e) => done(!e)); },
    close: () => { if (zu) return; zu = true; s.end(); setTimeout(() => s.destroy(), 1000).unref(); },
  };
}

export function nodeNet(): NetPort {
  return {
    ip: lanIp,
    open(proto, host, port, local, ev) {
      if (proto === 'udp') {
        let zu = false;
        const u = dgram.createSocket('udp4');
        const end = (): void => { if (!zu) { zu = true; try { u.close(); } catch { /* schon zu */ } ev.close(); } };
        u.on('message', (b) => { if (!zu) ev.data(new Uint8Array(b)); });
        u.on('error', end);
        u.bind(local ?? 0, () => u.connect(port, host, (e?: Error) => { if (e) end(); else if (!zu) ev.open?.(); }));
        return {
          write: (b, done) => { if (zu) done(false); else u.send(b, (e) => done(!e)); },
          close: () => { if (!zu) { zu = true; try { u.close(); } catch { /* schon zu */ } } },
        };
      }
      // Zertifikate prüft das Modul in der Standardeinstellung nicht (ESP-AT: scheme 2, SSL ohne CA)
      const s = proto === 'ssl' ? tls.connect({ host, port, rejectUnauthorized: false, ...(net.isIP(host) ? {} : { servername: host }) }) : net.connect({ host, port });
      const t = setTimeout(() => s.destroy(), T_OPEN);
      s.once(proto === 'ssl' ? 'secureConnect' : 'connect', () => { clearTimeout(t); s.setNoDelay(true); ev.open?.(); });
      s.once('close', () => clearTimeout(t));
      return wrap(s, () => ev);
    },
    listen(port, ready, conn) {
      const offen = new Set<net.Socket>();
      let fertig = false, zu = false;
      const srv = net.createServer((s) => {
        let ev: NetEvents | null = null;
        s.pause();
        const k = wrap(s, () => ev);
        ev = conn(k);
        if (!ev) { s.destroy(); return; }
        offen.add(s); s.on('close', () => offen.delete(s)); s.setNoDelay(true);
        s.resume();
      });
      // Ports unter 1024 sind unter Linux gesperrt, 80 ist oft belegt: dann 8000 mehr (80 → 8080)
      const ports = port < 1024 ? [port, port === 80 ? 8080 : 8000 + port] : [port];
      srv.on('error', () => { if (fertig || zu) return; const p = ports.shift(); if (p === undefined) { fertig = true; ready(null); } else srv.listen(p); });
      srv.on('listening', () => { if (zu) { srv.close(); return; } fertig = true; ready((srv.address() as net.AddressInfo).port); });
      srv.listen(ports.shift()!);
      return { close: () => { zu = true; try { srv.close(); } catch { /* war nie offen */ } for (const s of offen) s.destroy(); } };
    },
    http(req, done) {
      let fertig = false;
      const end = (b: Uint8Array | null): void => { if (!fertig) { fertig = true; done(b); } };
      try {
        const u = new URL(req.url), lib = u.protocol === 'https:' ? https : http, body = Buffer.from(req.body, 'utf8');
        const r = lib.request(u, { method: req.method, timeout: T_HTTP, ...(lib === https ? { rejectUnauthorized: false } : {}),
          headers: { 'User-Agent': 'ESP32 HTTP Client/1.0', ...Object.fromEntries(req.headers), ...(body.length ? { 'Content-Length': body.length } : {}) } }, (res) => {
          const teile: Buffer[] = [];
          let n = 0;
          res.on('data', (b: Buffer) => { if (n < MAX_BODY) teile.push(b); n += b.length; if (n >= MAX_BODY) res.destroy(); });
          const zu = (): void => end((res.statusCode ?? 500) < 400 ? new Uint8Array(Buffer.concat(teile).subarray(0, MAX_BODY)) : null);
          res.on('end', zu); res.on('close', zu); res.on('error', zu);
        });
        r.on('timeout', () => r.destroy()); r.on('error', () => end(null));
        setTimeout(() => { r.destroy(); end(null); }, 2 * T_HTTP).unref();
        r.end(body);
      } catch { end(null); }
    },
    resolve(host, done) { dns.lookup(host, 4, (e, ip) => done(e ? null : ip)); },
  };
}
