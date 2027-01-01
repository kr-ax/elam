/** Echtes Netz für das WLAN-Modul im Versuchsaufbau (seit 0.35.0), nur in VS Code: läuft im Simulator-Thread. Verbindungen gibt es erst,
 *  wenn jemand am Modul „Echtes Netz“ einschaltet und das Programm sie anfordert. */
import * as net from 'node:net';
import * as tls from 'node:tls';
import * as dgram from 'node:dgram';
import * as dns from 'node:dns';
import * as http from 'node:http';
import * as https from 'node:https';
import { networkInterfaces, type NetworkInterfaceInfo } from 'node:os';
import type { NetEvents, NetPort, NetSock } from './scenes/esp-net.ts';

/** So lange wartet das Modul auf eine Verbindung, auf das nächste Stück einer Webseite und auf die ganze Seite (ms); größte Antwort (Bytes) */
const T_OPEN = 8000, T_HTTP = 8000, T_SEITE = 14000, MAX_BODY = 32768;

/** Netzwerkkarten, die nur auf diesem Rechner gelten: VirtualBox, VMware, Hyper-V und WSL, Docker, VPN. Unter Windows heißt der Adapter von
 *  VirtualBox oft nur „Ethernet 3“, deshalb zählt auch der Anfang der MAC-Adresse. */
const VIRTUELL = /^(docker|br-|veth|virbr|vEthernet|vboxnet|VirtualBox|VMware|vmnet|tun|tap|utun|wg|ppp|tailscale|zt)/i;
const VIRTUELLE_MAC = /^(0a:00:27|00:50:56|00:15:5d|02:42)/i;
/** Adresse dieses Rechners im lokalen Netz; `weg` = eigene Adresse der Karte, über die es ins Netz geht (wenn bekannt) */
export function lanIp(karten: NodeJS.Dict<NetworkInterfaceInfo[]>, weg: string | null): string {
  const all = Object.entries(karten).flatMap(([name, l]) => (l ?? []).filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')).map((a) => ({ name, ip: a.address, mac: a.mac })));
  const echt = all.filter((a) => !VIRTUELL.test(a.name) && !VIRTUELLE_MAC.test(a.mac));
  return (echt.find((a) => a.ip === weg) ?? echt[0] ?? all.find((a) => a.ip === weg) ?? all[0])?.ip ?? '127.0.0.1';
}
/** Über welche Karte ginge es ins Internet? Ein UDP-Socket bekommt seine Adresse beim Verbinden, gesendet wird dabei nichts. */
function weg(done: (ip: string | null) => void): void {
  let fertig = false;
  const u = dgram.createSocket('udp4');
  const end = (ip: string | null): void => { if (fertig) return; fertig = true; try { u.close(); } catch { /* schon zu */ } done(ip); };
  u.on('error', () => end(null));
  try { u.connect(53, '192.0.2.1', () => { try { end(u.address().address); } catch { end(null); } }); } catch { end(null); }
  setTimeout(() => end(null), 500).unref();
}

function wrap(s: net.Socket, ev: () => NetEvents | null): NetSock {
  let zu = false;
  s.on('data', (b) => ev()?.data(new Uint8Array(b)));
  s.on('error', () => { /* 'close' folgt */ });
  s.on('close', () => { if (!zu) { zu = true; ev()?.close(); } });
  return {
    write: (b, done) => { if (zu || s.destroyed || !s.writable) done(false); else s.write(b, (e) => done(!e)); },
    close: () => { if (zu) return; zu = true; s.resume(); s.end(); setTimeout(() => s.destroy(), 1000).unref(); },
    halt: (an) => { if (zu) return; if (an) s.pause(); else s.resume(); },
  };
}

export function nodeNet(): NetPort {
  let karte: string | null = null;
  return {
    ip: () => lanIp(networkInterfaces(), karte),
    open(proto, host, port, local, ev) {
      if (proto === 'udp') {
        let zu = false, voll = false;
        const u = dgram.createSocket('udp4');
        const end = (): void => { if (!zu) { zu = true; try { u.close(); } catch { /* schon zu */ } ev.close(); } };
        u.on('message', (b) => { if (!zu && !voll) ev.data(new Uint8Array(b)); });
        u.on('error', end);
        u.bind(local ?? 0, () => u.connect(port, host, (e?: Error) => { if (e) end(); else if (!zu) ev.open?.(); }));
        return {
          write: (b, done) => { if (zu) done(false); else u.send(b, (e) => done(!e)); },
          close: () => { if (!zu) { zu = true; try { u.close(); } catch { /* schon zu */ } } },
          halt: (an) => { voll = an; },       // UDP lässt sich nicht bremsen, da geht etwas verloren wie beim Modul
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
      const srv = net.createServer({ pauseOnConnect: true }, (s) => {
        let ev: NetEvents | null = null;
        const k = wrap(s, () => ev);
        offen.add(s); s.on('close', () => offen.delete(s)); s.setNoDelay(true);
        s.resume();
        ev = conn(k);
      });
      // Ports unter 1024 sind unter Linux gesperrt, 80 ist oft belegt, z. B. von einem zweiten Machinula-Fenster: dann 8080, 8081 …
      const ports = port === 80 ? [80, 8080, 8081, 8082, 8083, 8084] : port < 1024 ? [port, 8000 + port] : [port];
      srv.on('error', () => { if (fertig || zu) return; const p = ports.shift(); if (p === undefined) { fertig = true; ready(null); } else srv.listen(p); });
      srv.on('listening', () => {
        if (zu) { srv.close(); return; }
        fertig = true;
        weg((ip) => { karte = ip; if (!zu) ready((srv.address() as net.AddressInfo).port); });
      });
      srv.listen(ports.shift()!);
      return { close: () => { zu = true; try { srv.close(); } catch { /* war nie offen */ } for (const s of offen) s.destroy(); } };
    },
    http(req, done) {
      let fertig = false;
      const end = (b: Uint8Array | null, ok: boolean): void => { if (!fertig) { fertig = true; clearTimeout(t); done(b, ok); } };
      let t: NodeJS.Timeout | undefined;
      try {
        const u = new URL(req.url), lib = u.protocol === 'https:' ? https : http, body = Buffer.from(req.body, 'utf8');
        const teile: Buffer[] = [];
        let status = 0;
        const zu = (): void => { if (status) end(new Uint8Array(Buffer.concat(teile).subarray(0, MAX_BODY)), status < 400); else end(null, false); };
        const r = lib.request(u, { method: req.method, timeout: T_HTTP, ...(lib === https ? { rejectUnauthorized: false } : {}),
          headers: { 'User-Agent': 'ESP32 HTTP Client/1.0', ...Object.fromEntries(req.headers), ...(body.length ? { 'Content-Length': body.length } : {}) } }, (res) => {
          let n = 0;
          status = res.statusCode ?? 500;
          res.on('data', (b: Buffer) => { if (n < MAX_BODY) teile.push(b); n += b.length; if (n >= MAX_BODY) res.destroy(); });
          res.on('end', zu); res.on('close', zu); res.on('error', zu);
        });
        r.on('timeout', () => r.destroy()); r.on('error', () => end(null, false));
        t = setTimeout(() => { r.destroy(); end(null, false); }, T_SEITE);
        t.unref();
        r.end(body);
      } catch { end(null, false); }
    },
    resolve(host, done) {
      let fertig = false;
      const end = (ip: string | null): void => { if (!fertig) { fertig = true; done(ip); } };
      dns.lookup(host, 4, (e, ip) => end(e ? null : ip));
      setTimeout(() => end(null), T_OPEN).unref();
    },
  };
}
