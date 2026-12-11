/**
 * Konsolen-Bereich für die Hardware-Seite der Webview: zeigt die Zeichen, die die Firmware über
 * USART1/USART2 sendet (Arduino `Serial.print`, auf dem Nucleo meist USART2 an PA2/PA3).
 *
 * Datenquelle: `SimSnapshot.console` (inkrementell; bei neuem `epoch` wird der Text geleert).
 * Dieses Modul liefert nur Textbausteine (CSS, HTML, JavaScript) für `webview.ts`. Das Skript darf
 * weder Backticks noch Dollar-Klammer-Ausdrücke enthalten.
 */

export const CONSOLE_CSS = String.raw`
  .con-wrap { margin: 12px 0 4px; max-width: 640px; }
  .con-head { display: flex; align-items: center; gap: 10px; margin-bottom: 4px; }
  .con-head h3 { margin: 0; font-size: 1em; font-weight: 600; flex: 1; }
  .con-head .con-info { opacity: .7; font-size: .85em; }
  .con { margin: 0; padding: 8px 10px; height: 190px; overflow: auto; white-space: pre-wrap; word-break: break-all;
    font-family: var(--vscode-editor-font-family, monospace); font-size: 12.5px; line-height: 1.45;
    background: #0e121a; color: #d7e0ee; border: 1px solid #33405a; border-radius: 8px; }
  .con:empty::before { content: 'Noch keine Ausgabe. Serial.print(...) der Firmware erscheint hier.'; opacity: .5; }
`;

export const CONSOLE_HTML = `
<div class="con-wrap" id="con-wrap">
  <div class="con-head"><h3>Konsole (Serial)</h3><span class="con-info" id="con-info"></span><button id="con-clear" type="button">Leeren</button></div>
  <pre class="con" id="con-out" tabindex="0" aria-live="off" aria-label="Konsole: Textausgabe der Firmware"></pre>
</div>`;

export const CONSOLE_JS = String.raw`
  // ---------- Konsole (Serial-Ausgabe der Firmware) ----------
  const CON = { epoch: -1, seq: 0, text: '', last: 0, dec: [null, null, null], chars: 0 };
  function conDecoder(n) {
    if (!CON.dec[n]) CON.dec[n] = new TextDecoder('utf-8');
    return CON.dec[n];
  }
  function consoleUpdate(s) {
    const c = s.console;
    if (!c) return;
    if (c.epoch !== CON.epoch) {
      CON.epoch = c.epoch; CON.seq = 0; CON.text = ''; CON.last = 0; CON.dec = [null, null, null];
      $('con-out').textContent = '';
    }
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
      // Seit 0.16.0: In der Wetterstation spricht USART1 mit dem WLAN-Modul – diese Zeilen stehen unter MQTT → AT-Befehle.
      if (u === 1 && current && current.parts.some((p) => p.type === 'weather')) continue;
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
    $('con-info').textContent = (c.dropped ? c.dropped + ' Zeichen verloren · ' : '') + c.last + ' Zeichen';
  }
  $('con-clear').onclick = () => { CON.text = ''; $('con-out').textContent = ''; $('con-info').textContent = ''; };
`;
