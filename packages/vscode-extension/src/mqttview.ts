/**
 * Bereich „MQTT“ in der linken Leiste (seit 0.16.0): Protokollanalyse des
 * Szenarios „Wetterstation mit MQTT“. Vier Unterpunkte wie im Prozessor:
 *   Ablauf      Sequenzdiagramm Wetterstation ↔ Broker ↔ Anzeige ↔ App, Zeit aus der Simulation, Klick öffnet das Paket
 *   Pakete      Paketliste wie in Wireshark; das gewählte Paket zerlegt in Fixed Header / Variable Header / Payload
 *               mit Hex-Ansicht (Klick auf ein Feld markiert seine Bytes)
 *   Broker      Clients (online/offline, Keepalive, Last Will), Abonnements, gespeicherte Retain-Nachrichten
 *   AT-Befehle  UART-Zeilen NUCLEO ↔ WLAN-Modul (USART1 an PB6/PB7)
 * Daten NUR aus dem Snapshot (`snapshot.scene.mqtt` der Szene `weather`): packets [{seq, t, from, to, bytes, note?}], at [{seq, t, dir, text}],
 * clients, subs, retained. Die Pakete werden hier aus den Bytes zerlegt (MQTT 3.1.1), nichts wird nachgerechnet.
 * Keine Auswertung. Skript ohne Backticks und ohne Dollar-Klammer-Ausdrücke (Template-String in webview.ts).
 */
export const MQTT_CSS = `
  .mq table { border-collapse: collapse; font-size: .92em; width: 100%; }
  .mq th, .mq td { text-align: left; padding: 3px 8px; border-bottom: 1px solid var(--vscode-panel-border, #444); vertical-align: top; }
  .mq th { color: var(--vscode-descriptionForeground, var(--vscode-foreground)); font-weight: 600; }
  .mq .mono, .mq td.mono { font-family: var(--vscode-editor-font-family, monospace); }
  .mq h3 { font-size: 1em; margin: 14px 0 6px; }
  .mq .empty { opacity: .7; padding: 10px 0; }
  .mq .bar { margin: 0 0 8px; gap: 8px 16px; }
  .mq .bar label { display: flex; gap: 5px; align-items: center; cursor: pointer; }
  .mqflow { border: 1px solid var(--vscode-panel-border, #444); border-radius: 4px; background: var(--vscode-editor-background); overflow-x: auto; }
  .mqflow svg { display: block; width: 100%; height: auto; min-width: 640px; }
  .mqflow .mqscroll { max-height: 520px; overflow-y: auto; min-width: 640px; }
  .mqflow .mqtop { border-bottom: 1px solid var(--vscode-panel-border, #444); }
  .mqflow { color: var(--vscode-foreground); }
  .mqflow text { font-family: var(--vscode-font-family), system-ui, sans-serif; }
  .mqflow .lane { stroke: var(--vscode-panel-border, #555); stroke-width: 2; stroke-dasharray: 2 4; }
  .mqflow .row { cursor: pointer; }
  .mqflow .row:hover rect.hit { fill: rgba(74,163,255,.10); }
  .mqflow .row.sel rect.hit { fill: rgba(74,163,255,.22); }
  .mqflow .gap { opacity: .6; font-style: italic; }
  .mqhead rect { fill: var(--vscode-editor-background); stroke: var(--vscode-panel-border, #555); }
  .mqlist { max-height: 260px; overflow: auto; border: 1px solid var(--vscode-panel-border, #444); border-radius: 4px; }
  .mqlist tr { cursor: pointer; }
  .mqlist tr:hover td { background: rgba(74,163,255,.08); }
  .mqlist tr.sel td { background: rgba(74,163,255,.22); }
  .mqlist thead th { position: sticky; top: 0; z-index: 1; opacity: 1; background: var(--vscode-editor-background); }
  .mqdet { display: flex; flex-wrap: wrap; gap: 14px; margin-top: 10px; align-items: flex-start; }
  .mqtree { flex: 1 1 380px; min-width: 300px; }
  .mqtree .sec { font-weight: 600; margin: 8px 0 2px; }
  .mqtree .f { display: grid; grid-template-columns: 170px 1fr; gap: 0 10px; padding: 2px 6px; border-radius: 3px; cursor: pointer; }
  .mqtree .f:hover { background: rgba(74,163,255,.10); }
  .mqtree .f.hl { background: rgba(255,210,63,.25); }
  .mqtree .f span:first-child { opacity: .75; }
  .mqhex { flex: 0 1 auto; font-family: var(--vscode-editor-font-family, monospace); font-size: .95em; line-height: 1.6; }
  .mqhex .r { white-space: pre; }
  .mqhex .o { opacity: .78; margin-right: 10px; }
  .mqhex b { font-weight: 400; padding: 0 2px; border-radius: 2px; }
  .mqhex b.fh { background: rgba(77,163,255,.22); }
  .mqhex b.vh { background: rgba(180,140,255,.22); }
  .mqhex b.pl { background: rgba(255,154,60,.22); }
  .mqhex b.hl { outline: 2px solid #ffd23f; }
  .mqleg { font-size: .85em; opacity: .85; margin-top: 6px; display: flex; gap: 10px; flex-wrap: wrap; }
  .mqleg b { font-weight: 400; padding: 0 5px; border-radius: 2px; }
  .mqleg b.fh { background: rgba(77,163,255,.22); } .mqleg b.vh { background: rgba(180,140,255,.22); } .mqleg b.pl { background: rgba(255,154,60,.22); }
  .mqbits { font-family: var(--vscode-editor-font-family, monospace); }
  .mq .on { color: #2fa36b; font-weight: 600; } .mq .off { color: #e5484d; font-weight: 600; }
  .mqat { max-height: 560px; overflow: auto; border: 1px solid var(--vscode-panel-border, #444); border-radius: 4px; }
  .mqat td.tx { color: #3d85c6; } .mqat td.rx { color: #d9822b; }
  .mqat tr.recv td { background: rgba(255,154,60,.12); }
  .mq .tcol { width: 82px; font-variant-numeric: tabular-nums; opacity: .8; }
`;

export const MQTT_HTML = `
<section id="tab-mqtt" class="mq" hidden>
  <div class="subtabs" role="tablist">
    <button class="tab sub active" id="msub-flow-btn" role="tab" data-msub="flow" title="Wer schickt wem wann welches Paket?">Ablauf</button>
    <button class="tab sub" id="msub-pkts-btn" role="tab" data-msub="pkts" title="Jedes Paket Byte für Byte, wie in Wireshark">Pakete</button>
    <button class="tab sub" id="msub-broker-btn" role="tab" data-msub="broker" title="Was der Broker gerade weiß">Broker</button>
    <button class="tab sub" id="msub-at-btn" role="tab" data-msub="at" title="Zeilen zwischen NUCLEO und WLAN-Modul">AT-Befehle</button>
  </div>
  <p class="empty" id="mq-none">Der Bereich zeigt den MQTT-Verkehr der Lernsituation „Wetterstation mit MQTT“. Wähle sie oben aus und starte die Simulation.</p>
  <section id="msub-flow">
    <div class="bar">
      <label><input type="checkbox" id="mq-ping"> PINGREQ/PINGRESP zeigen</label>
      <label><input type="checkbox" id="mq-follow" checked> Neueste unten verfolgen</label>
      <button type="button" class="ibtn" data-info="mq-flow" title="Erklärung ein-/ausblenden" aria-expanded="false">i</button>
    </div>
    <div class="ibox" data-ibox="mq-flow" hidden><button type="button" class="ix" data-info="mq-flow" title="Ausblenden" aria-label="Erklärung ausblenden">✕</button>
      <p>Jede Zeile ist ein MQTT-Paket. Die Wetterstation spricht nie direkt mit der Anzeige oder der App – alles läuft über den Broker. Er verteilt jede Nachricht an alle, die das Topic abonniert haben.</p>
      <p>Quittungen hängen von der QoS-Stufe ab: QoS 0 ohne Quittung, QoS 1 mit PUBACK, QoS 2 mit PUBREC → PUBREL → PUBCOMP. Ein Klick auf eine Zeile öffnet das Paket unter „Pakete“.</p></div>
    <div class="mqflow" id="mq-flow"></div>
  </section>
  <section id="msub-pkts" hidden>
    <div class="bar">
      <label>Typ <select id="mq-type"><option value="">alle</option></select></label>
      <button type="button" class="ibtn" data-info="mq-pkts" title="Erklärung ein-/ausblenden" aria-expanded="false">i</button>
    </div>
    <div class="ibox" data-ibox="mq-pkts" hidden><button type="button" class="ix" data-info="mq-pkts" title="Ausblenden" aria-label="Erklärung ausblenden">✕</button>
      <p>Jedes MQTT-Paket beginnt mit dem Fixed Header: Byte 1 = Pakettyp (obere 4 Bit) und Flags (untere 4 Bit: DUP, QoS, RETAIN), danach die Remaining Length = Anzahl der restlichen Bytes. Es folgen je nach Typ Variable Header (z. B. Topic, Packet Identifier) und Payload (z. B. der Messwert).</p></div>
    <div class="mqlist" id="mq-list"></div>
    <div class="mqdet" id="mq-det"></div>
  </section>
  <section id="msub-broker" hidden>
    <div class="bar"><span id="mq-binfo"></span>
      <button type="button" class="ibtn" data-info="mq-broker" title="Erklärung ein-/ausblenden" aria-expanded="false">i</button></div>
    <div class="ibox" data-ibox="mq-broker" hidden><button type="button" class="ix" data-info="mq-broker" title="Ausblenden" aria-label="Erklärung ausblenden">✕</button>
      <p>Der Broker merkt sich je Client den Keepalive und den Last Will. Hört er 1,5 × Keepalive nichts vom Client (kein Paket, kein PINGREQ), gilt der Client als getrennt und der Broker veröffentlicht den Last Will. Nach einem sauberen DISCONNECT wird der Last Will nicht gesendet.</p>
      <p>Retain: Der Broker speichert je Topic die letzte Nachricht mit RETAIN = 1 und schickt sie jedem neuen Abonnenten sofort.</p></div>
    <h3>Clients</h3><div id="mq-clients"></div>
    <h3>Abonnements</h3><div id="mq-subs"></div>
    <h3>Gespeicherte Retain-Nachrichten</h3><div id="mq-ret"></div>
  </section>
  <section id="msub-at" hidden>
    <div class="bar"><span>USART1: NUCLEO TX = PB6 → RX Modul · NUCLEO RX = PB7 ← TX Modul · Echo des Moduls ausgeblendet</span>
      <button type="button" class="ibtn" data-info="mq-at" title="Erklärung ein-/ausblenden" aria-expanded="false">i</button></div>
    <div class="ibox" data-ibox="mq-at" hidden><button type="button" class="ix" data-info="mq-at" title="Ausblenden" aria-label="Erklärung ausblenden">✕</button>
      <p>Der Sketch spricht nicht selbst MQTT: Er schickt Textzeilen (AT-Befehle, Ende mit CR LF) über Serial1 an das WLAN-Modul. Das Modul baut daraus die MQTT-Pakete und antwortet mit OK oder ERROR. Nachrichten abonnierter Topics meldet es mit +MQTTSUBRECV.</p>
      <p>Die einzelnen Bytes siehst du im Bereich Signale (Haken „Bytes anzeigen“, Zeilen PB6 und PB7).</p></div>
    <div class="mqat" id="mq-at"></div>
  </section>
</section>`;

export const MQTT_JS = String.raw`
  // ---------- Bereich MQTT (Entwurf) ----------
  const MQ = { sub: 'flow', sel: null, last: null, shown: false, ping: false, follow: true, type: '' };
  const MQT = ['', 'CONNECT', 'CONNACK', 'PUBLISH', 'PUBACK', 'PUBREC', 'PUBREL', 'PUBCOMP', 'SUBSCRIBE', 'SUBACK', 'UNSUBSCRIBE', 'UNSUBACK', 'PINGREQ', 'PINGRESP', 'DISCONNECT'];
  const MQCOL = { CONNECT: '#3d85c6', CONNACK: '#3d85c6', DISCONNECT: '#3d85c6', SUBSCRIBE: '#8a5cd6', SUBACK: '#8a5cd6', PUBLISH: '#d9822b', PUBACK: '#2fa36b', PUBREC: '#2fa36b', PUBREL: '#2fa36b', PUBCOMP: '#2fa36b', PINGREQ: '#7d8799', PINGRESP: '#7d8799' };
  const mqName = (id) => ({ wetterstation: TR('Wetterstation'), broker: 'Broker', anzeige: TR('Anzeige'), app: 'App' }[id] || id);
  const MQLANE = ['wetterstation', 'broker', 'anzeige', 'app'];
  const mqHx = (b) => b.toString(16).toUpperCase().padStart(2, '0');
  const mqTs = (t) => t.toFixed(3).replace('.', DEC) + ' s';
  const mqBytes = (n) => TR('{0} Bytes', n);
  function mqDecode(bytes) {
    const f = [];
    const b0 = bytes[0], type = b0 >> 4, name = MQT[type] || TR('Typ {0}', type);
    const dup = (b0 >> 3) & 1, qos = (b0 >> 1) & 3, ret = b0 & 1;
    let i = 1, rl = 0, mul = 1;
    do { rl += (bytes[i] & 127) * mul; mul *= 128; i++; } while (bytes[i - 1] & 128 && i < 5);
    const bits = b0.toString(2).padStart(8, '0');
    f.push({ sec: 'Fixed Header', label: TR('Pakettyp (Bit 7–4)'), value: bits.slice(0, 4) + '₂ = ' + type + ' → ' + name, a: 0, b: 1, part: 'fh' });
    f.push({ sec: 'Fixed Header', label: TR('Flags (Bit 3–0)'), value: bits.slice(4) + '₂' + (type === 3 ? ' → DUP ' + dup + ' · QoS ' + qos + ' · RETAIN ' + ret : (type === 6 || type === 8) ? ' ' + TR('(vorgeschrieben 0010)') : ''), a: 0, b: 1, part: 'fh' });
    f.push({ sec: 'Fixed Header', label: 'Remaining Length', value: TR('{0} Bytes folgen', rl), a: 1, b: i, part: 'fh' });
    const s16 = (k) => (bytes[k] << 8) | bytes[k + 1];
    const str = (k) => { const n = s16(k); return { n: n, s: new TextDecoder().decode(new Uint8Array(bytes.slice(k + 2, k + 2 + n))), end: k + 2 + n }; };
    let topic = '', payload = '', pid = null, info = '';
    const V = 'Variable Header', PL = 'Payload';
    if (type === 1) {
      const pn = str(i); f.push({ sec: V, label: TR('Protokollname'), value: pn.s, a: i, b: pn.end, part: 'vh' });
      f.push({ sec: V, label: TR('Protokollstufe'), value: bytes[pn.end] + ' (= MQTT 3.1.1)', a: pn.end, b: pn.end + 1, part: 'vh' });
      const cf = bytes[pn.end + 1];
      const will = (cf >> 2) & 1;
      f.push({ sec: V, label: 'Connect Flags', value: cf.toString(2).padStart(8, '0') + '₂ → Clean Session ' + ((cf >> 1) & 1) + ' · Will ' + will + (will ? ' · Will-QoS ' + ((cf >> 3) & 3) + ' · Will-Retain ' + ((cf >> 5) & 1) : ''), a: pn.end + 1, b: pn.end + 2, part: 'vh' });
      const ka = s16(pn.end + 2); f.push({ sec: V, label: 'Keepalive', value: ka + ' s', a: pn.end + 2, b: pn.end + 4, part: 'vh' });
      const id = str(pn.end + 4); f.push({ sec: PL, label: TR('Client-ID'), value: id.s, a: pn.end + 4, b: id.end, part: 'pl' });
      info = TR('Client-ID') + ' ' + id.s + ' · Keepalive ' + ka + ' s';
      if (will) {
        const wt = str(id.end), wm = str(wt.end);
        f.push({ sec: PL, label: TR('Will-Topic'), value: wt.s, a: id.end, b: wt.end, part: 'pl' });
        f.push({ sec: PL, label: TR('Will-Nachricht'), value: wm.s, a: wt.end, b: wm.end, part: 'pl' });
        info += ' · Last Will ' + wt.s + ' = ' + wm.s;
      }
    } else if (type === 2) {
      f.push({ sec: V, label: 'Session Present', value: String(bytes[i] & 1), a: i, b: i + 1, part: 'vh' });
      f.push({ sec: V, label: TR('Rückgabecode'), value: bytes[i + 1] + ' = ' + (bytes[i + 1] === 0 ? TR('angenommen') : TR('abgelehnt')), a: i + 1, b: i + 2, part: 'vh' });
      info = bytes[i + 1] === 0 ? TR('angenommen') : TR('abgelehnt') + ' (' + bytes[i + 1] + ')';
    } else if (type === 3) {
      const tp = str(i); topic = tp.s;
      f.push({ sec: V, label: TR('Topic-Länge'), value: mqBytes(tp.n), a: i, b: i + 2, part: 'vh' });
      f.push({ sec: V, label: 'Topic', value: tp.s, a: i + 2, b: tp.end, part: 'vh' });
      let k = tp.end;
      if (qos > 0) { pid = s16(k); f.push({ sec: V, label: 'Packet Identifier', value: String(pid), a: k, b: k + 2, part: 'vh' }); k += 2; }
      payload = new TextDecoder().decode(new Uint8Array(bytes.slice(k)));
      f.push({ sec: PL, label: TR('Nachricht'), value: TR('„{0}“', payload) + ' (' + mqBytes(bytes.length - k) + ')', a: k, b: bytes.length, part: 'pl' });
      info = topic + ' = ' + TR('„{0}“', payload) + ' · QoS ' + qos + (ret ? ' · Retain' : '') + (pid != null ? ' · Id ' + pid : '');
    } else if (type >= 4 && type <= 7) {
      pid = s16(i); f.push({ sec: V, label: 'Packet Identifier', value: String(pid), a: i, b: i + 2, part: 'vh' });
      info = 'Id ' + pid;
    } else if (type === 8) {
      pid = s16(i); f.push({ sec: V, label: 'Packet Identifier', value: String(pid), a: i, b: i + 2, part: 'vh' });
      let k = i + 2; const tl = [];
      while (k < bytes.length) { const tp = str(k); f.push({ sec: PL, label: TR('Topic-Filter'), value: tp.s, a: k, b: tp.end, part: 'pl' }); f.push({ sec: PL, label: TR('gewünschte QoS'), value: String(bytes[tp.end]), a: tp.end, b: tp.end + 1, part: 'pl' }); tl.push(tp.s + ' (QoS ' + bytes[tp.end] + ')'); k = tp.end + 1; }
      info = tl.join(', ') + ' · Id ' + pid;
    } else if (type === 9) {
      pid = s16(i); f.push({ sec: V, label: 'Packet Identifier', value: String(pid), a: i, b: i + 2, part: 'vh' });
      for (let k = i + 2; k < bytes.length; k++) f.push({ sec: PL, label: TR('Rückgabe'), value: bytes[k] === 128 ? '128 = ' + TR('abgelehnt') : TR('QoS {0} erteilt', bytes[k]), a: k, b: k + 1, part: 'pl' });
      info = 'Id ' + pid;
    }
    return { type: type, name: name, dup: dup, qos: qos, retain: ret, rl: rl, fields: f, topic: topic, payload: payload, pid: pid, info: info };
  }
  function mqShow(sub) {
    MQ.sub = sub;
    ['flow', 'pkts', 'broker', 'at'].forEach((k) => { $('msub-' + k).hidden = k !== sub; $('msub-' + k + '-btn').classList.toggle('active', k === sub); });
    saveState({ msub: sub });
    if (lastSnap) mqttUpdate(lastSnap, true);
  }
  document.querySelectorAll('.tab[data-msub]').forEach((b) => { b.onclick = () => mqShow(b.dataset.msub); });
  $('mq-ping').onchange = (e) => { MQ.ping = e.target.checked; saveState({ mqPing: MQ.ping }); if (lastSnap) mqttUpdate(lastSnap, true); };
  $('mq-follow').onchange = (e) => { MQ.follow = e.target.checked; };
  $('mq-type').onchange = (e) => { MQ.type = e.target.value; if (lastSnap) mqttUpdate(lastSnap, true); };
  [3, 4, 5, 6, 7, 1, 2, 8, 9, 12, 13, 14].forEach((t) => { const o = document.createElement('option'); o.value = MQT[t]; o.textContent = MQT[t]; $('mq-type').appendChild(o); });
  { const st = vscode.getState() || {}; if (st.msub) MQ.sub = st.msub; MQ.ping = !!st.mqPing; $('mq-ping').checked = MQ.ping; }
  function mqSelect(seq, open) { MQ.sel = seq; MQ.selMoved = !!open; if (open) mqShow('pkts'); else if (lastSnap) mqttUpdate(lastSnap, true); }
  function mqEl(tag, attrs, parent) { return el(tag, attrs, parent); }
  function mqFlow(m) {
    const box = $('mq-flow');
    const list = m.packets.filter((p) => MQ.ping || !/^(PINGREQ|PINGRESP)$/.test(MQT[p.bytes[0] >> 4]));
    const X = { wetterstation: 110, broker: 380, anzeige: 620, app: 830 };
    const RH = 30, TOP = 44;
    const rows = [];
    let prev = null;
    list.forEach((p) => { if (prev && p.t - prev.t > 0.5) rows.push({ gap: p.t - prev.t }); rows.push({ p: p }); prev = p; });
    const H = TOP + rows.length * RH + 20;
    const head = mqEl('svg', { viewBox: '0 0 940 40', class: 'mqtop' });
    const hd = mqEl('g', { class: 'mqhead' }, head);
    MQLANE.forEach((k) => { mqEl('rect', { x: X[k] - 62, y: 5, width: 124, height: 30, rx: 6 }, hd); text(hd, X[k], 25, mqName(k), 13, 'currentColor', 700); });
    const svg = mqEl('svg', { viewBox: '0 18 940 ' + (H - 18), role: 'img', 'aria-label': TR('MQTT-Ablauf') });
    MQLANE.forEach((k) => mqEl('path', { class: 'lane', d: 'M' + X[k] + ' 18 V' + (H - 6) }, svg));
    rows.forEach((r, i) => {
      const y = TOP + i * RH;
      if (r.gap) { const t = text(svg, 470, y + 4, '· · ·  ' + TR('{0} s später', r.gap.toFixed(1).replace('.', DEC)) + '  · · ·', 11, 'currentColor', 500); t.setAttribute('class', 'gap'); return; }
      const p = r.p, d = mqDecode(p.bytes);
      const col = p.note ? '#e5484d' : (MQCOL[d.name] || '#7d8799');
      const gr = mqEl('g', { class: 'row' + (MQ.sel === p.seq ? ' sel' : ''), 'data-seq': p.seq }, svg);
      mqEl('rect', { class: 'hit', x: 0, y: y - 15, width: 940, height: RH, fill: 'transparent' }, gr);
      text(gr, 8, y + 4, mqTs(p.t), 10.5, 'currentColor', 400, 'start');
      const x0 = X[p.from], x1 = X[p.to], dir = x1 > x0 ? 1 : -1;
      mqEl('path', { d: 'M' + x0 + ' ' + (y + 6) + ' H' + (x1 - dir * 8), stroke: col, 'stroke-width': 2, fill: 'none' }, gr);
      mqEl('path', { d: 'M' + x1 + ' ' + (y + 6) + ' l' + (-dir * 9) + ' -5 v10 Z', fill: col }, gr);
      let lab = d.name;
      if (d.type === 3) lab += ' ' + d.topic + ' = ' + d.payload + '  Q' + d.qos + (d.retain ? ' R' : '');
      else if (d.type === 8) lab += ' ' + d.info.split(' · ')[0];
      else if (d.pid != null) lab += ' (Id ' + d.pid + ')';
      if (p.note) lab += '  ← ' + p.note;
      const lt = text(gr, (x0 + x1) / 2, y + 1, lab, 10.5, col, 600);
      gr.addEventListener('click', () => mqSelect(p.seq, true));
    });
    const keep = box.querySelector('.mqscroll') ? box.querySelector('.mqscroll').scrollTop : 0;
    box.textContent = '';
    const sc = document.createElement('div'); sc.className = 'mqscroll';
    box.appendChild(head); sc.appendChild(svg); box.appendChild(sc);
    sc.scrollTop = MQ.follow && !MQ.hold ? sc.scrollHeight : keep;
  }
  function mqList(m) {
    const list = m.packets.filter((p) => !MQ.type || MQT[p.bytes[0] >> 4] === MQ.type);
    if (MQ.sel == null && list.length) MQ.sel = list[list.length - 1].seq;
    const tb = document.createElement('table');
    tb.innerHTML = '<thead><tr><th>' + TR('Nr.') + '</th><th class="tcol">' + TR('Zeit') + '</th><th>' + TR('Von|Absender') + '</th><th>' + TR('An|Empfänger') + '</th><th>' + TR('Typ') + '</th><th>' + TR('Länge') + '</th><th>Info</th></tr></thead>';
    const body = document.createElement('tbody'); tb.appendChild(body);
    list.forEach((p) => {
      const d = mqDecode(p.bytes);
      const tr = document.createElement('tr'); if (p.seq === MQ.sel) tr.className = 'sel';
      [p.seq, mqTs(p.t), mqName(p.from), mqName(p.to), d.name, p.bytes.length, (p.note ? p.note + ' · ' : '') + d.info].forEach((v, k) => { const td = document.createElement('td'); td.textContent = String(v); if (k === 1) td.className = 'tcol'; tr.appendChild(td); });
      tr.onclick = () => mqSelect(p.seq, false);
      body.appendChild(tr);
    });
    const box = $('mq-list'); const keep = box.scrollTop; box.textContent = ''; box.appendChild(tb); box.scrollTop = keep;
    if (MQ.selMoved) { MQ.selMoved = false; const r = tb.querySelector('tr.sel'); if (r) box.scrollTop = Math.max(0, r.offsetTop - box.clientHeight / 2); }
    const det = $('mq-det'); det.textContent = '';
    const p = m.packets.find((x) => x.seq === MQ.sel);
    if (!p) return;
    const d = mqDecode(p.bytes);
    const tree = document.createElement('div'); tree.className = 'mqtree';
    const h = document.createElement('div'); h.className = 'sec'; h.textContent = TR('Paket {0}: {1} von {2} an {3}', p.seq, d.name, mqName(p.from), mqName(p.to)) + ' · ' + mqBytes(p.bytes.length); tree.appendChild(h);
    const hex = document.createElement('div'); hex.className = 'mqhex';
    const cells = [];
    const partOf = (k) => { const fl = d.fields.find((x) => k >= x.a && k < x.b); return fl ? fl.part : 'pl'; };
    for (let r = 0; r < p.bytes.length; r += 8) {
      const row = document.createElement('div'); row.className = 'r';
      const o = document.createElement('span'); o.className = 'o'; o.textContent = r.toString(16).padStart(4, '0'); row.appendChild(o);
      for (let k = r; k < Math.min(r + 8, p.bytes.length); k++) { const c = document.createElement('b'); c.className = partOf(k); c.textContent = mqHx(p.bytes[k]); row.appendChild(c); row.appendChild(document.createTextNode(' ')); cells[k] = c; }
      for (let k = p.bytes.length; k < r + 8; k++) row.appendChild(document.createTextNode('   '));
      const asc = document.createElement('span'); asc.className = 'o';
      asc.textContent = '   ' + p.bytes.slice(r, r + 8).map((x) => (x >= 32 && x < 127 ? String.fromCharCode(x) : '.')).join('');
      row.appendChild(asc); hex.appendChild(row);
    }
    let sec = '';
    d.fields.forEach((fl, i) => {
      if (fl.sec !== sec) { sec = fl.sec; const s = document.createElement('div'); s.className = 'sec'; s.textContent = sec; tree.appendChild(s); }
      const row = document.createElement('div'); row.className = 'f';
      const a = document.createElement('span'); a.textContent = fl.label;
      const b = document.createElement('span'); b.className = 'mono'; b.textContent = fl.value;
      row.appendChild(a); row.appendChild(b);
      row.onclick = () => {
        MQ.fld = { seq: p.seq, i: i };
        tree.querySelectorAll('.f.hl').forEach((x) => x.classList.remove('hl')); row.classList.add('hl');
        cells.forEach((c) => c && c.classList.remove('hl'));
        for (let k = fl.a; k < fl.b; k++) if (cells[k]) cells[k].classList.add('hl');
      };
      tree.appendChild(row);
    });
    const leg = document.createElement('div'); leg.className = 'mqleg';
    leg.innerHTML = '<b class="fh">Fixed Header</b><b class="vh">Variable Header</b><b class="pl">Payload</b><span>' + TR('Klick auf ein Feld markiert seine Bytes') + '</span>';
    const hw = document.createElement('div'); hw.appendChild(hex); hw.appendChild(leg);
    det.appendChild(tree); det.appendChild(hw);
    const fs = tree.querySelectorAll('.f'), f0 = fs[MQ.fld && MQ.fld.seq === p.seq ? MQ.fld.i : 0]; if (f0) f0.click();
  }
  function mqTable(rows, head) {
    if (!rows.length) { const p = document.createElement('p'); p.className = 'empty'; p.textContent = TR('keine|Einträge'); return p; }
    const tb = document.createElement('table');
    const tr0 = document.createElement('tr'); head.forEach((h) => { const th = document.createElement('th'); th.textContent = h; tr0.appendChild(th); }); tb.appendChild(tr0);
    rows.forEach((r) => { const tr = document.createElement('tr'); r.forEach((v) => { const td = document.createElement('td'); if (v && v.cls) { td.className = v.cls; td.textContent = v.t; } else td.textContent = String(v); tr.appendChild(td); }); tb.appendChild(tr); });
    return tb;
  }
  function mqBroker(m) {
    $('mq-binfo').textContent = TR('Simulierter Broker {0} · Zeit {1}', DATA.weather.broker.ip + ':' + DATA.weather.broker.port, mqTs(m.t));
    const put = (id, node) => { const b = $(id); b.textContent = ''; b.appendChild(node); };
    put('mq-clients', mqTable(m.clients.map((c) => [c.name, c.id, { cls: c.online ? 'on' : 'off', t: c.online ? 'online' : 'offline' }, c.keepalive + ' s',
      c.online ? TR('vor {0} s', (m.t - c.lastSeen).toFixed(1).replace('.', DEC)) : c.reason + ' (' + mqTs(c.since) + ')',
      c.will ? c.will.topic + ' = ' + TR('„{0}“', c.will.msg) + ' · QoS ' + c.will.qos + (c.will.retain ? ' · Retain' : '') : '–']),
      ['Client', TR('Client-ID'), TR('Zustand'), 'Keepalive', TR('zuletzt gehört'), 'Last Will']));
    put('mq-subs', mqTable(m.subs.map((s) => [mqName(s.client), { cls: 'mono', t: s.filter }, 'QoS ' + s.qos]), ['Client', TR('Topic-Filter'), 'QoS']));
    put('mq-ret', mqTable(m.retained.slice().sort((a, b) => a.topic < b.topic ? -1 : 1).map((r) => [{ cls: 'mono', t: r.topic }, TR('„{0}“', r.payload), 'QoS ' + r.qos, mqName(r.from), mqTs(r.t)]), ['Topic', TR('Nachricht'), 'QoS', TR('von|Absender'), TR('gespeichert')]));
  }
  function mqAt(m) {
    const rows = m.at.map((a) => [mqTs(a.t), a.dir === 'tx' ? TR('NUCLEO → Modul') : TR('Modul → NUCLEO'), a.text]);
    const tb = mqTable(rows, [TR('Zeit'), TR('Richtung'), TR('Zeile (ohne CR LF)')]);
    if (tb.tagName === 'TABLE') [].forEach.call(tb.querySelectorAll('tr'), (tr, i) => {
      if (!i) return; const a = m.at[i - 1];
      tr.children[0].className = 'tcol'; tr.children[2].className = 'mono ' + a.dir;
      tr.children[1].className = a.dir;
      if (/^\+MQTTSUBRECV/.test(a.text)) tr.className = 'recv';
    });
    const box = $('mq-at'), keep = box.scrollTop; box.textContent = ''; box.appendChild(tb); box.scrollTop = MQ.hold ? keep : box.scrollHeight;
  }
  function mqttUpdate(s, force) {
    if ($('tab-mqtt').hidden) return;
    const m = s && s.scene && s.scene.id === 'weather' ? s.scene.mqtt : null;
    $('mq-none').hidden = !!m;
    ['flow', 'pkts', 'broker', 'at'].forEach((k) => { $('msub-' + k).hidden = !m || k !== MQ.sub; $('msub-' + k + '-btn').classList.toggle('active', k === MQ.sub); });
    if (!m) return;
    const base = MQ.sub + ':' + m.packets.length + ':' + m.at.length + ':' + m.t.toFixed(1);
    const key = base + LANG + m.clients.map((c) => c.name + c.reason).join();   // Namen und Gründe kommen übersetzt vom Simulator
    if (!force && key === MQ.last) return;
    MQ.hold = !force && base === MQ.base;   // nur die Sprache ist neu: Rollstand behalten
    MQ.last = key; MQ.base = base;
    if (MQ.sub === 'flow') mqFlow(m);
    else if (MQ.sub === 'pkts') mqList(m);
    else if (MQ.sub === 'broker') mqBroker(m);
    else mqAt(m);
  }
`;
