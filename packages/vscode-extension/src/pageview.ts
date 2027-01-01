/**
 * Feld „Webseite“ (seit 0.36.0): zeigt im Versuchsaufbau die Webseite, die das Programm über das WLAN-Modul anbietet, in der geteilten
 * Ansicht neben dem Aufbau. Einziger Weg hinein ist ein Klick auf das Modul (aufbauview.ts), schließen mit ✕.
 *
 * Weg einer Anfrage: Seite → PAGE_SHIM → MessagePort → hier → Befehl „web“ → Simulator → UART → Programm und zurück. Die Oberfläche
 * holt nichts selbst, und nichts geht ins Internet.
 *
 * Abschottung:
 * - <iframe sandbox="allow-scripts allow-forms"> ohne allow-same-origin: eigene, undurchsichtige Herkunft, kein Zugriff auf Machinula.
 * - srcdoc erbt die Content-Security-Policy von Machinula; eine zweite in der Seite verbietet zusätzlich jede Verbindung. Auch ein Wechsel auf
 *   eine andere Adresse scheitert daran (frame-src fällt auf default-src 'none' zurück).
 * - Die Regeln für Machinula bleiben unverändert. onclick="…" und style="…" wären mit ihnen gesperrt. Statt 'unsafe-inline' für alles zu erlauben,
 *   werden sie beim Einsetzen umbenannt und von PAGE_SHIM als Skript mit nonce bzw. über el.style gesetzt.
 * - Von der Seite kommen nur Pfade auf dem Controller an (hier und in simcommand.ts geprüft).
 */
export const PAGE_CSS = `
  #main.split.web > #split-head { display: none; }
  #main.split > #tab-web { padding: 0 0 0 8px; display: flex; flex-direction: column; box-sizing: border-box; height: var(--pgh, 70vh); }
  #main.split.swap > #tab-web { padding: 0 8px 0 0; }
  .pg-bar { flex: none; display: flex; align-items: center; gap: 4px; padding: 2px 0 8px; }
  .pg-bar button { flex: none; display: grid; place-items: center; width: 32px; height: 30px; padding: 0; border: 0; border-radius: 7px; background: transparent; color: inherit; font-size: 15px; line-height: 1; }
  .pg-bar button:hover:not(:disabled) { background: var(--vscode-toolbar-hoverBackground, rgba(128,128,128,.2)); }
  .pg-bar svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; }
  #pg-path { flex: 1; min-width: 0; height: 30px; box-sizing: border-box; padding: 0 14px; border: 1px solid transparent; border-radius: 15px; background: color-mix(in srgb, currentColor 9%, transparent); color: inherit; font: inherit; }
  #pg-path:focus { outline: none; border-color: var(--vscode-focusBorder, #4aa3ff); }
  .pg-view { position: relative; flex: 1; min-height: 0; overflow: hidden; border: 1px solid var(--vscode-panel-border, #444); border-radius: 12px; }
  .pg-view iframe { display: block; width: 100%; height: 100%; border: 0; background: #fff; color-scheme: light; }
  .pg-load { position: absolute; z-index: 2; left: 0; right: 0; top: 0; height: 2px; overflow: hidden; }
  .pg-load::before { content: ''; position: absolute; inset: 0 60% 0 0; background: var(--vscode-focusBorder, #4aa3ff); animation: pgload 1s ease-in-out infinite alternate; }
  @keyframes pgload { to { transform: translateX(150%); } }
  @media (prefers-reduced-motion: reduce) { .pg-load::before { inset: 0; animation: none; } }
  .pg-hold { position: absolute; z-index: 3; inset: 0; width: 100%; height: 100%; display: grid; place-items: center; padding: 0; border: 0; border-radius: 0; background: rgba(20,24,32,.24); }
  .pg-hold:hover { background: rgba(20,24,32,.3); }
  .pg-hold span { display: grid; place-items: center; width: 60px; height: 60px; box-sizing: border-box; padding-left: 4px; border-radius: 50%; background: rgba(20,24,32,.8); color: #fff; font-size: 22px; line-height: 1; }
  .pg-hold:focus-visible span { outline: 3px solid var(--vscode-focusBorder, #4aa3ff); outline-offset: 2px; }
  .pg-info { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; padding: 16px; text-align: center; background: var(--vscode-editor-background); }
  .pg-info p { margin: 0; opacity: .85; }
  @media (max-width: 1000px) { #main.split > #tab-web, #main.split.swap > #tab-web { padding: 0; margin-top: 8px; } }
  /* Handy: Werkzeuge und Fußzeile machen Platz, solange die Webseite offen ist */
  @media (max-width: 600px) { #main.split.web #ae-tb, #main.split.web .foot { display: none !important; } #main.split.web .stage.aufbau #stage { min-height: 0; } }
  @media (pointer: coarse) { .pg-bar button { width: 44px; height: 44px; } #pg-path { height: 40px; border-radius: 20px; font-size: 16px; } }
`;

export const PAGE_HTML = `<section id="tab-web" hidden aria-label="Webseite des Controllers">
  <div class="pg-bar"><button type="button" id="pg-re" title="Neu laden" aria-label="Neu laden"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13.2 8a5.2 5.2 0 1 1-1.6-3.75M13.4 2.2v3h-3"/></svg></button><input id="pg-path" type="text" inputmode="url" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Pfad auf dem Controller"><button type="button" id="pg-x" title="Schließen" aria-label="Schließen">✕</button></div>
  <div class="pg-view" id="pg-view"><div class="pg-load" id="pg-load" hidden></div><button type="button" class="pg-hold" id="pg-hold" title="Weiter" aria-label="Weiter" hidden><span aria-hidden="true">▶</span></button><div class="pg-info" id="pg-info" hidden><p id="pg-text" role="status"></p></div></div>
</section>`;

/** Läuft in der Seite des Controllers vor allen anderen Skripten (als eigenes <script> mit nonce). Ohne Schrägstrich-script und ohne Backticks. */
export const PAGE_SHIM = String.raw`(function (o) {
  'use strict';
  var port = null, wart = [], nr = 0, offen = {}, zeit = 0, W = window, D = document, BASIS = 'http://' + o.host + o.pfad;
  var send = function (m) { if (port) port.postMessage(m); else wart.push(m); };
  W.addEventListener('message', function an(e) {
    if (e.source !== parent || !e.ports[0]) return;
    e.stopImmediatePropagation(); W.removeEventListener('message', an, true);
    port = e.ports[0];
    port.onmessage = function (q) { var m = q.data; if (m.t === 'zeit') { zeit = m.s; return; } var f = offen[m.nr]; if (f) { delete offen[m.nr]; f(m); } };
    wart.splice(0).forEach(function (m) { port.postMessage(m); });
  }, true);
  // Adresse auf dem Controller → Pfad, sonst null (fremde Seite)
  var pfad = function (u) {
    try { var x = new URL(String(u), BASIS); } catch (e) { return null; }
    return x.protocol === 'http:' && o.hosts.indexOf(x.hostname) >= 0 ? (x.pathname + x.search).replace(/^\/\/+/, '/') : null;
  };
  var frage = function (m, u, text, f) { var p = pfad(u), n = ++nr; if (p === null) { setTimeout(function () { f({ ok: false }); }, 0); return n; } offen[n] = f; send({ t: 'hole', nr: n, methode: m, pfad: p, text: text }); return n; };
  var stopp = function (n) { if (offen[n]) { delete offen[n]; send({ t: 'stopp', nr: n }); } };
  var geh = function (u, m, text) { var p = pfad(u); if (p !== null) send({ t: 'geh', methode: m || 'GET', pfad: p, text: text || '' }); };
  var koerper = function (b) { return b == null ? '' : b instanceof FormData ? new URLSearchParams(b).toString() : String(b); };
  var setze = function (ziel, n, d) { try { Object.defineProperty(ziel, n, d); } catch (e) {} };

  W.fetch = function (u, a) {
    a = a || {};
    var r = typeof Request === 'function' && u instanceof Request ? u : null, m = String(a.method || (r && r.method) || 'GET').toUpperCase(), sig = a.signal || (r && r.signal);
    return new Promise(function (ja, nein) {
      var ab = function () { stopp(n); nein(sig.reason || new DOMException('Aborted', 'AbortError')); };
      if (sig && sig.aborted) { nein(sig.reason); return; }
      var n = frage(m, r ? r.url : u, koerper(a.body), function (e) {
        if (sig) sig.removeEventListener('abort', ab);
        if (!e.ok) { nein(new TypeError('Failed to fetch')); return; }
        ja(new Response([204, 205, 304].indexOf(e.status) >= 0 ? null : e.text, { status: e.status, headers: { 'Content-Type': e.typ || 'text/plain' } }));
      });
      if (sig) sig.addEventListener('abort', ab);
    });
  };
  // Zeitgrenzen zählen echte und simulierte Zeit: In der Pause und bei langsamem Tempo läuft nichts ab
  if (W.AbortSignal) AbortSignal.timeout = function (ms) {
    var c = new AbortController(), w = performance.now(), s = zeit;
    var i = setInterval(function () { if (zeit < s) s = zeit; if (performance.now() - w >= ms && (zeit - s) * 1000 >= ms) { clearInterval(i); c.abort(new DOMException('Timeout', 'TimeoutError')); } }, 100);
    return c.signal;
  };
  W.XMLHttpRequest = class extends EventTarget {
    constructor() { super(); this.readyState = 0; this.status = 0; this.statusText = ''; this.responseText = ''; this.response = ''; this.responseType = ''; this.timeout = 0; }
    open(m, u) { this.m = String(m).toUpperCase(); this.u = u; this.stand(1); }
    setRequestHeader() {}
    getResponseHeader(n) { return /^content-type$/i.test(n) ? this.typ || null : null; }
    getAllResponseHeaders() { return this.typ ? 'content-type: ' + this.typ + '\r\n' : ''; }
    overrideMimeType() {}
    send(b) {
      var t = this;
      t.n = frage(t.m, t.u, koerper(b), function (e) {
        if (e.ok) { t.status = e.status; t.typ = e.typ; t.responseText = e.text; t.response = e.text; if (t.responseType === 'json') try { t.response = JSON.parse(e.text); } catch (x) { t.response = null; } }
        t.stand(4); t.melde(e.ok ? 'load' : 'error'); t.melde('loadend');
      });
    }
    abort() { if (this.n) stopp(this.n); this.melde('abort'); }
    stand(s) { this.readyState = s; this.melde('readystatechange'); }
    melde(n) { var e = new Event(n); if (typeof this['on' + n] === 'function') this['on' + n](e); this.dispatchEvent(e); }
  };
  // Speicher und Adresse gibt es in der abgeschotteten Seite nicht: Ersatz, der bis zum nächsten Laden gilt
  ['localStorage', 'sessionStorage'].forEach(function (n) {
    var d = new Map();
    setze(W, n, { value: { getItem: function (k) { k = String(k); return d.has(k) ? d.get(k) : null; }, setItem: function (k, v) { d.set(String(k), String(v)); }, removeItem: function (k) { d.delete(String(k)); }, clear: function () { d.clear(); }, key: function (i) { return Array.from(d.keys())[i] || null; }, get length() { return d.size; } } });
  });
  var hier = new URL(BASIS), ort = { assign: function (u) { geh(u); }, replace: function (u) { geh(u); }, reload: function () { geh(BASIS); }, toString: function () { return hier.href; } };
  ['href', 'pathname', 'search', 'hash', 'host', 'hostname', 'origin', 'protocol', 'port'].forEach(function (n) { Object.defineProperty(ort, n, { get: function () { return hier[n]; }, set: function (v) { if (n === 'href') geh(v); else { var x = new URL(hier); x[n] = v; geh(x.href); } } }); });
  Object.defineProperty(W, '__machinulaOrt', { get: function () { return ort; }, set: function (v) { geh(v); } });
  // Direktverbindungen kennt die Content-Security-Policy nicht überall
  ['RTCPeerConnection', 'webkitRTCPeerConnection', 'WebTransport'].forEach(function (n) { setze(W, n, { value: undefined }); });

  // Links und Formulare
  D.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href], area[href]');
    if (!a) return;
    var h = a.getAttribute('href');
    if (/^javascript:/i.test(h)) return;
    if (e.defaultPrevented) return;
    e.preventDefault();
    if (h[0] === '#') { var z = D.getElementById(decodeURIComponent(h.slice(1))); if (z) z.scrollIntoView(); return; }
    geh(h);
  });
  var form = function (f, k) {
    var m = ((k && k.getAttribute('formmethod')) || f.getAttribute('method') || 'GET').toUpperCase(), d = new FormData(f), u = new URL((k && k.getAttribute('formaction')) || f.getAttribute('action') || BASIS, BASIS);
    if (k && k.name) d.append(k.name, k.value);
    var t = new URLSearchParams(d).toString();
    if (m === 'POST') geh(u.href, 'POST', t); else { u.search = t; geh(u.href); }
  };
  D.addEventListener('submit', function (e) { if (e.defaultPrevented) return; e.preventDefault(); form(e.target, e.submitter); });
  HTMLFormElement.prototype.submit = function () { form(this, null); };

  // onclick="…" und style="…" (beim Einsetzen umbenannt; später eingefügte Teile ebenso)
  var ortWort = new RegExp(o.ort[0], 'g'), fz = 0;
  W.__machinulaF = {};
  var mach = function (el, n, code) {
    var k = 'f' + ++fz, s = D.createElement('script');
    s.nonce = o.nonce; s.textContent = 'window.__machinulaF.' + k + '=function(event){' + code.replace(ortWort, o.ort[1]) + '\n}';
    (D.head || D.documentElement).appendChild(s); s.remove();
    var f = W.__machinulaF[k]; delete W.__machinulaF[k];
    if (f) el[n] = f;
  };
  var pruefe = function (el) {
    if (el.nodeType !== 1) return;
    Array.from(el.attributes).forEach(function (a) {
      var n = a.name.toLowerCase(), v = a.value, p = n.indexOf('data-machinula-') === 0 ? n.slice(15) : n;
      if (p === 'style') { el.removeAttribute(n); el.style.cssText = v; }
      else if (/^on[a-z]+$/.test(p)) { el.removeAttribute(n); mach(el, p, v); }
    });
  };
  // Firefox verwirft gesperrtes style="…" ganz, deshalb schon vor dem Einsetzen umbenennen
  var um = function (h) { return String(h).replace(/<[a-z][^>]*>/gi, function (t) { return t.replace(/([\s"'])style(\s*=)/gi, '$1data-machinula-style$2'); }); };
  [['innerHTML', Element], ['outerHTML', Element]].forEach(function (x) { var p = Object.getOwnPropertyDescriptor(x[1].prototype, x[0]); setze(x[1].prototype, x[0], { configurable: true, enumerable: true, get: p.get, set: function (h) { p.set.call(this, um(h)); } }); });
  var einf = Element.prototype.insertAdjacentHTML, attr = Element.prototype.setAttribute;
  Element.prototype.insertAdjacentHTML = function (o, h) { einf.call(this, o, um(h)); };
  Element.prototype.setAttribute = function (n, v) { if (String(n).toLowerCase() === 'style' && this.style) this.style.cssText = v; else attr.call(this, n, v); };
  var baum = function (el) { pruefe(el); if (el.querySelectorAll) el.querySelectorAll('*').forEach(pruefe); };
  new MutationObserver(function (l) { l.forEach(function (m) { m.addedNodes.forEach(baum); }); }).observe(D, { childList: true, subtree: true });
  if (o.neu) setTimeout(function () { geh(o.neu[1] || BASIS); }, o.neu[0] * 1000);
})`;

export const PAGE_JS = String.raw`
  // ---------- Webseite des Controllers (seit 0.36.0) ----------
  const PG = { id: null, frame: null, port: null, seq: 0, lauf: 0, wait: new Map(), path: '/', pfad: null, server: false, t: 0, laedt: false, fehler: false, host: '', nonce: document.currentScript.nonce };
  const PG_OK = (p) => p.length <= 900 && /^\/(?!\/)[\x21-\x7e]*$/.test(p);
  // „location“ in Skripten: Die Seite darf ihre Adresse nicht selbst ändern, deshalb übernimmt Machinula es. Nur die üblichen Schreibweisen.
  const PG_ORT = ['(^|[^\\w$.\'"-])(?:(?:window|document|self)\\.)?location(?=\\s*(?:=(?!=)|\\.(?:href|assign|replace|reload|pathname|search|hash|host|hostname|origin)\\b))', '$1__machinulaOrt'];
  const pgOrt = (s) => s.replace(new RegExp(PG_ORT[0], 'g'), PG_ORT[1]);
  /** eine Anfrage an das Programm; fertig(antwort) kommt genau einmal */
  function pgFrage(methode, pfad, text, fertig) {
    const nr = ++PG.seq; PG.wait.set(nr, fertig);
    post('web', { nr: nr, teil: PG.id, methode: methode, pfad: pfad, text: text || '' });
    return nr;
  }
  const pgHole = (pfad) => new Promise((ja) => pgFrage('GET', pfad, '', ja));
  function pgAntwort(m) { const f = PG.wait.get(m.nr); if (f) { PG.wait.delete(m.nr); f(m.antwort); } }
  /** alles Laufende vergessen, das Feld leeren */
  function pgLeer() {
    PG.lauf++; PG.wait.forEach((f, nr) => post('webStop', nr)); PG.wait.clear();
    if (PG.port) { PG.port.onmessage = null; PG.port.close(); PG.port = null; }
    if (PG.frame) { PG.frame.remove(); PG.frame = null; }
    PG.laedt = false;
  }
  async function pgLade(pfad, methode, text) {
    if (!PG_OK(pfad)) pfad = '/';
    PG.lauf++; const lauf = PG.lauf;
    PG.wait.forEach((f, nr) => post('webStop', nr)); PG.wait.clear();   // Anfragen der alten Seite
    PG.path = pfad; PG.laedt = true; PG.fehler = false; if (document.activeElement !== $('pg-path')) $('pg-path').value = pfad;
    pgShow();
    const a = await new Promise((ja) => pgFrage(methode || 'GET', pfad, text, ja));
    if (lauf !== PG.lauf) return;
    const html = a.ok ? await pgSeite(a, pfad, lauf) : null;
    if (lauf !== PG.lauf) return;
    PG.laedt = false;
    if (html === null) { PG.fehler = true; if (PG.port) { PG.port.close(); PG.port = null; } if (PG.frame) { PG.frame.remove(); PG.frame = null; } pgShow(); return; }
    pgZeige(html);
  }
  /** Seite einsetzbar machen: Skripte und Farben vom Controller holen, nonce ergänzen, Fremdes weglassen */
  async function pgSeite(a, pfad, lauf) {
    const text = !/html/i.test(a.typ || 'text/html') || !a.text.trim(), d = new DOMParser().parseFromString(text ? '<!DOCTYPE html><pre></pre>' : a.text, 'text/html');
    if (text) d.querySelector('pre').textContent = a.text.trim() ? a.text : 'HTTP ' + a.status;
    const basis = 'http://' + PG.host + pfad, hosts = [PG.host, '192.168.1.50', 'localhost', '127.0.0.1'];
    const weg = (u) => { try { const x = new URL(u, basis); return x.protocol === 'http:' && hosts.indexOf(x.hostname) >= 0 && PG_OK(x.pathname + x.search) ? x.pathname + x.search : null; } catch (e) { return null; } };
    let neu = null;
    d.querySelectorAll('meta[http-equiv]').forEach((m) => {
      const r = /^refresh$/i.test(m.httpEquiv) && /^\s*(\d+(?:\.\d+)?)\s*(?:[;,]\s*(?:url\s*=\s*)?['"]?([^'"]*))?/i.exec(m.content);
      if (r) neu = [Math.max(0.2, Number(r[1])), r[2] ? r[2].trim() : ''];
      m.remove();
    });
    d.querySelectorAll('base, iframe, frame, object, embed, link:not([rel~="stylesheet" i])').forEach((e) => e.remove());
    const hol = async (e, u, tag) => {
      const p = weg(u), r = p === null ? null : await pgHole(p), n = d.createElement(tag);
      [].forEach.call(e.attributes, (x) => { if (['src', 'href', 'rel', 'defer', 'async', 'integrity', 'crossorigin'].indexOf(x.name) < 0) n.setAttribute(x.name, x.value); });
      n.textContent = r && r.ok && r.status < 400 ? r.text : '';
      if (tag === 'script' && (e.hasAttribute('defer') || e.hasAttribute('async')) && d.body) { e.remove(); d.body.appendChild(n); } else e.replaceWith(n);
    };
    await Promise.all([].map.call(d.querySelectorAll('script[src]'), (e) => hol(e, e.getAttribute('src'), 'script')).concat([].map.call(d.querySelectorAll('link[href]'), (e) => hol(e, e.getAttribute('href'), 'style'))));
    if (lauf !== PG.lauf) return null;
    d.querySelectorAll('script, style').forEach((e) => {
      e.setAttribute('nonce', PG.nonce);
      if (e.localName === 'script') e.textContent = pgOrt(e.textContent).replace(/<(?=\/script)/gi, '\\x3c').replace(/<!-{2}/g, '\\x3c!--');
      else e.textContent = e.textContent.replace(/<(?=\/style)/gi, '');
    });
    d.querySelectorAll('*').forEach((e) => { [].slice.call(e.attributes).forEach((x) => { if (x.name === 'style' || /^on[a-z]+$/.test(x.name)) { e.setAttribute('data-machinula-' + x.name, x.value); e.removeAttribute(x.name); } else if (x.name === 'ping') e.removeAttribute(x.name); }); });
    const o = { host: PG.host, hosts: hosts, pfad: pfad, nonce: PG.nonce, ort: PG_ORT, neu: neu }, n = PG.nonce;
    const kopf = '<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'nonce-' + n + '\'; style-src \'nonce-' + n + '\'; img-src data:; form-action \'none\'; base-uri \'none\'"><script nonce="' + n + '">' + DATA.pageShim + '(' + JSON.stringify(o).replace(/</g, '\\u003c') + ')<\/script>';
    d.head.insertAdjacentHTML('afterbegin', '<meta name="machinula-kopf">');
    return (d.doctype ? '<!DOCTYPE html>' : '') + d.documentElement.outerHTML.replace('<meta name="machinula-kopf">', () => kopf);
  }
  function pgZeige(html) {
    const alt = PG.frame, f = document.createElement('iframe'), lauf = PG.lauf;
    if (PG.port) { PG.port.onmessage = null; PG.port.close(); PG.port = null; }
    f.setAttribute('sandbox', 'allow-scripts allow-forms'); f.setAttribute('referrerpolicy', 'no-referrer'); f.title = TR('Webseite des Controllers');
    f.addEventListener('load', () => {
      if (PG.frame !== f || PG.port) return;
      const c = new MessageChannel(), eigen = new Map(); PG.port = c.port1;
      c.port1.onmessage = (e) => {
        const m = e.data; if (PG.frame !== f || !m || typeof m !== 'object') return;
        if (m.t === 'stopp') { const nr = eigen.get(m.nr); if (nr) { eigen.delete(m.nr); PG.wait.delete(nr); post('webStop', nr); } return; }
        const gut = typeof m.pfad === 'string' && PG_OK(m.pfad), art = String(m.methode || 'GET'), text = String(m.text || '').slice(0, 2000);
        if (m.t === 'geh') { if (gut && lauf === PG.lauf) pgLade(m.pfad, art, text); return; }
        if (m.t !== 'hole' || typeof m.nr !== 'number') return;
        const ab = (a) => { eigen.delete(m.nr); if (PG.port === c.port1) c.port1.postMessage({ nr: m.nr, ok: a.ok, status: a.status, typ: a.typ, text: a.text }); };
        if (!gut || eigen.size >= 40) { ab({ ok: false }); return; }
        eigen.set(m.nr, pgFrage(art, m.pfad, text, ab));
      };
      c.port1.postMessage({ t: 'zeit', s: PG.t });
      f.contentWindow.postMessage('machinula', '*', [c.port2]);
    }, { once: true });
    f.srcdoc = html;
    PG.frame = f; $('pg-view').insertBefore(f, $('pg-view').firstChild); if (alt) alt.remove();
    pgShow();
  }
  function pgShow() {
    const s = lastStateSnap, st = s ? s.state : 'empty', still = st === 'paused' || st === 'halted' || st === 'ready', tot = st === 'empty' || st === 'error' || !!(s && s.crash);
    const text = tot ? TR('Das Programm läuft nicht.')   : !PG.server ? still ? '' : TR('Warten auf den Webserver …') : PG.fehler ? TR('Keine Antwort vom Programm.') : '';
    $('pg-info').hidden = !text && PG.server; if ($('pg-text').textContent !== text) $('pg-text').textContent = text;
    $('pg-load').hidden = !(PG.laedt && PG.server && !still);
    $('pg-hold').hidden = tot || !still;
    $('pg-re').disabled = !PG.server || tot;
  }
  /** Solange die Webseite offen ist, passt sich der Aufbau in seinen Teil ein (die Aktoren sollen zu sehen sein), danach gilt wieder die alte Ansicht */
  function pgSicht(an) {
    if (an) { if (!PG.sicht) PG.sicht = { z: AE.zoom, s: AE.scroll, a: AE.autoFit }; AE.autoFit = true; aeApplyZoom(); return; }
    const v = PG.sicht, st = $('stage'); PG.sicht = null; if (!v || !AE.autoFit) return;
    AE.autoFit = v.a; AE.zoom = v.z; aeApplyZoom(); if (v.s && st && !v.a) { st.scrollLeft = v.s[0]; st.scrollTop = v.s[1]; AE.scroll = v.s; }
  }
  /** Klick auf das Modul (aufbauview.ts) */
  function pgOpen(id) { if (PG.id !== id || curArea !== 'web' || !PG.frame) { pgLeer(); PG.id = id; PG.path = '/'; PG.server = false; } showArea('web'); stageFit(); pgSicht(true); if (lastStateSnap) pageUpdate(lastStateSnap); }
  function pgClose() { pgLeer(); PG.id = null; PG.server = false; if (curArea === 'web') showArea('sketch'); stageFit(); pgSicht(false); }
  AE.webOpen = pgOpen;
  function pageUpdate(s) {
    if (PG.id === null) return;
    if (curArea !== 'web') { pgClose(); return; }
    const c = s.scene && s.scene.chips && s.scene.chips[PG.id], w = c && c.on ? c.wlan : null;
    if (!current || !isAe(current) || (s.scene && s.scene.chips && !c)) { pgClose(); return; }
    const neu = s.simSeconds < PG.t - 1e-9, da = !!(w && w.server);   // Reset oder neues Programm
    PG.t = s.simSeconds;
    PG.host = w && w.url ? w.url.replace(/^http:\/\/|:\d+$/g, '') : '192.168.1.50';
    if (PG.port) PG.port.postMessage({ t: 'zeit', s: PG.t });
    if (PG.server && (!da || neu)) { PG.server = false; pgLeer(); PG.fehler = false; PG.path = '/'; $('pg-path').value = '/'; }
    if (da && !PG.server) { PG.server = true; pgLade(PG.path); } else pgShow();
  }
  $('pg-re').onclick = () => pgLade(PG.path);
  $('pg-x').onclick = pgClose;
  $('pg-hold').onclick = () => { if (!$('start').disabled) $('start').click(); };
  $('pg-path').addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { $('pg-path').value = PG.path; $('pg-path').blur(); return; }
    if (e.key !== 'Enter') return;
    e.preventDefault();
    let p = $('pg-path').value.trim().replace(/^https?:\/\/[^\/]*/i, ''); if (p[0] !== '/') p = '/' + p;
    try { p = encodeURI(decodeURI(p)); } catch (x) { p = encodeURI(p); }
    $('pg-path').blur(); $('pg-path').value = PG_OK(p) ? p : PG.path; if (PG_OK(p) && PG.server) pgLade(p);
  });
  /** Höhe: so hoch wie der Aufbau samt Leisten, untereinander der Rest des Fensters */
  function pageFit() {
    if (curArea !== 'web') return;
    const t = $('tab-web').getBoundingClientRect().top + window.scrollY;
    document.documentElement.style.setProperty('--pgh', Math.max(window.innerWidth <= 1000 ? 320 : 260, Math.floor(window.innerHeight - t - 36)) + 'px');
  }
  RELANG.push(() => { if (PG.id !== null) pgShow(); });
`;
