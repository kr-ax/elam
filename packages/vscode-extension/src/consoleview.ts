/**
 * Konsolen-Bereich für die Hardware-Seite der Webview: zeigt die Zeichen, die die Firmware über
 * USART1/USART2 sendet (Arduino `Serial.print`, auf dem Nucleo meist USART2 an PA2/PA3).
 *
 * Datenquelle: `SimSnapshot.console` (inkrementell; bei neuem `epoch` wird der Text geleert).
 * Dieses Modul liefert nur Textbausteine (CSS, HTML, JavaScript) für `webview.ts`. Das Skript darf
 * weder Backticks noch Dollar-Klammer-Ausdrücke enthalten.
 */

export const CONSOLE_CSS = String.raw`
  .con-wrap { margin: 12px 0 4px; max-width: 640px; min-width: 0; }
  .con-head { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 4px; }
  .con-head h3 { margin: 0; font-size: 1em; font-weight: 600; flex: 1; }
  .con-head .con-info { opacity: .7; font-size: .85em; }
  .con { margin: 0; padding: 8px 10px; height: 170px; overflow: auto; white-space: pre-wrap; word-break: break-all;
    font-family: var(--vscode-editor-font-family, monospace); font-size: 12.5px; line-height: 1.45;
    background: #0e121a; color: #d7e0ee; border: 1px solid #33405a; border-radius: 8px; }
  /* seit 0.19.0: eingeklappt, bis die Firmware etwas ausgibt (öffnet sich dann selbst); Klick auf den Titel klappt um */
  .con-head h3 button { background: transparent; border: 0; padding: 0; color: inherit; font: inherit; font-weight: 600; cursor: pointer; }
  .con-head h3 button .tw { display: inline-block; width: 1em; transition: transform .12s; }
  .con-wrap:not(.closed) .con-head h3 button .tw { transform: rotate(90deg); }
  .con-wrap.closed .con, .con-wrap.closed #con-clear { display: none; }
  /* Eingabe (seit 0.30.0): nur in der aufgeklappten Konsole, eine Zeile, das Zeilenende steht unauffällig rechts im Feld */
  .con-in { display: flex; align-items: center; margin-top: 6px; border: 1px solid var(--vscode-input-border, var(--vscode-dropdown-border, #6b7689)); border-radius: 8px; background: var(--vscode-input-background, transparent); }
  .con-in:focus-within { border-color: var(--vscode-focusBorder, #0078d4); }
  .con-in input { flex: 1; min-width: 0; height: 30px; box-sizing: border-box; padding: 0 10px; border: 0; outline: 0; background: transparent; color: var(--vscode-input-foreground, inherit);
    font-family: var(--vscode-editor-font-family, monospace); font-size: 12.5px; }
  .con-in input::placeholder { color: var(--vscode-input-placeholderForeground, inherit); opacity: .75; }
  .con-in select { max-width: 45%; height: 28px; border: 0; background: transparent; color: var(--vscode-input-foreground, inherit); opacity: .8; font: inherit; font-size: .85em; cursor: pointer; }
  .con-in select option { background: var(--vscode-dropdown-background); color: var(--vscode-dropdown-foreground); }
  .con-in.off { opacity: .55; }
  .con-wrap.closed .con-in { display: none; }
  .con:empty::before { content: attr(placeholder); opacity: .5; }
`;

export const CONSOLE_HTML = `
<div class="con-wrap closed" id="con-wrap">
  <div class="con-head"><h3><button type="button" id="con-tog" aria-expanded="false" aria-controls="con-out" title="Konsole ein- oder ausklappen"><span class="tw" aria-hidden="true">▸</span>Konsole (Serial)</button></h3><span class="con-info" id="con-info"></span><button id="con-clear" type="button">Leeren</button></div>
  <pre class="con" id="con-out" tabindex="0" role="log" aria-live="off" aria-label="Konsole: Textausgabe der Firmware" placeholder="Noch keine Ausgabe. Serial.print(...) der Firmware erscheint hier."></pre>
  <div class="con-in off" id="con-in"><input id="con-text" type="text" maxlength="250" autocomplete="off" spellcheck="false" aria-label="Text an das Programm senden" disabled><select id="con-eol" aria-label="Zeilenende" title="Wird an den Text angehängt"><option value="10">Neue Zeile</option><option value="">Kein Zeilenende</option><option value="13">Wagenrücklauf (CR)</option><option value="13,10">CR und LF</option></select></div>
</div>`;

export const CONSOLE_JS = String.raw`
  // ---------- Konsole (Serial-Ausgabe der Firmware) ----------
  const CON = { epoch: -1, seq: 0, text: '', last: 0, dec: [null, null, null], chars: 0, user: false, info: null };
  function conOpen(on) { $('con-wrap').classList.toggle('closed', !on); $('con-tog').setAttribute('aria-expanded', on ? 'true' : 'false'); }
  $('con-tog').onclick = () => { CON.user = true; conOpen($('con-wrap').classList.contains('closed')); };
  /** Zahl der Zeichen in der Titelzeile; info = [verloren, gesamt] oder null */
  function conInfo(info) {
    CON.info = info;
    $('con-info').textContent = !info ? '' : (info[0] ? TR('{0} Zeichen verloren', info[0]) + ' · ' : '') + TR('{0} Zeichen', info[1]);
  }
  conOpen(false);   // seit 0.20.0: bleibt eingeklappt, bis man sie öffnet (öffnet sich nicht mehr bei der ersten Ausgabe)
  function conDecoder(n) {
    if (!CON.dec[n]) CON.dec[n] = new TextDecoder('utf-8');
    return CON.dec[n];
  }
  // Eingabe: Text mit der Eingabetaste an das Programm senden (Serial.read), ↑ und ↓ holen frühere Eingaben zurück
  const CIN = { old: [], at: 0, on: null };
  function conInput(on) {
    if (CIN.on === on + LANG) return;
    CIN.on = on + LANG;
    $('con-text').disabled = !on; $('con-in').classList.toggle('off', !on);
    $('con-text').placeholder = on ? TR('Text senden mit der Eingabetaste') : TR('Eingaben gehen, während das Programm läuft');
  }
  $('con-eol').value = (vscode.getState() || {}).conEol ?? '10';
  $('con-eol').onchange = () => { saveState({ conEol: $('con-eol').value }); $('con-text').focus(); };
  $('con-text').onkeydown = (e) => {
    const f = $('con-text');
    if (e.key === 'Enter' && !e.isComposing) {
      const end = $('con-eol').value.split(',').filter(Boolean).map(Number), bytes = [...new TextEncoder().encode(f.value)].slice(0, 254).concat(end);
      if (!bytes.length) return;
      post('consolein', { usart: CON.last === 1 ? 1 : 2, bytes });
      if (f.value && CIN.old[CIN.old.length - 1] !== f.value) CIN.old.push(f.value);
      if (CIN.old.length > 50) CIN.old.shift();
      CIN.at = CIN.old.length; f.value = '';
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      CIN.at = Math.max(0, Math.min(CIN.old.length, CIN.at + (e.key === 'ArrowUp' ? -1 : 1)));
      f.value = CIN.old[CIN.at] || ''; e.preventDefault();
    }
  };
  function consoleUpdate(s) {
    conInput(s.state === 'running');
    // anderes Programm, Reset oder kein Programm: alten Text verwerfen. Ein Programm ohne Ausgabe meldet keine Konsole,
    // deshalb zählt die Kennung des Laufs (bis 0.27.0 blieb der Text der vorigen Lernsituation stehen)
    const ep = typeof s.epoch === 'number' ? s.epoch : s.console ? s.console.epoch : CON.epoch;
    if (ep !== CON.epoch) {
      CON.epoch = ep; CON.seq = 0; CON.text = ''; CON.last = 0; CON.dec = [null, null, null];
      $('con-out').textContent = '';
      conInfo(null);
    }
    const c = s.console;
    if (!c) return;
    // Seit 0.16.0: In der Wetterstation spricht USART1 mit dem WLAN-Modul – diese Zeilen stehen unter MQTT → AT-Befehle. Im Versuchsaufbau
    // mit WLAN-Modul zeigt die Konsole USART1 auch nicht; seit 0.35.1 zählt sie diese Zeichen nicht mit.
    const ohne1 = current && (current.parts.some((p) => p.type === 'weather') || AE.wlanOf && Object.keys(AE.wlanOf).length && current.parts.some((p) => p.type === 'aufbau'));
    let add = '';
    let i = 0;
    while (i < c.items.length) {
      const it = c.items[i];
      if (it[0] <= CON.seq) { i++; continue; }
      // zusammenhängende Zeichen derselben USART gemeinsam dekodieren
      const u = it[1];
      const bytes = [];
      while (i < c.items.length && c.items[i][1] === u) {
        if (c.items[i][0] > CON.seq) { bytes.push(c.items[i][2]); CON.seq = c.items[i][0]; }
        i++;
      }
      if (u === 1 && ohne1) continue;
      if (CON.last && CON.last !== u) add += '\n[USART' + u + '] ';
      CON.last = u;
      add += conDecoder(u).decode(new Uint8Array(bytes), { stream: true });
    }
    if (!add) return;
    const out = $('con-out');
    const atEnd = out.scrollTop + out.clientHeight >= out.scrollHeight - 8;
    CON.text += add;
    if (CON.text.length > 60000) CON.text = CON.text.slice(CON.text.length - 40000);
    out.textContent = CON.text;
    if (atEnd) out.scrollTop = out.scrollHeight;
    conInfo([c.dropped, c.count[1] + (ohne1 ? 0 : c.count[0])]);
  }
  $('con-clear').onclick = () => { CON.text = ''; $('con-out').textContent = ''; conInfo(null); };
`;
