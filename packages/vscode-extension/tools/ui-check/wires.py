# Leitungsenden in allen Aufbau-Zeichnungen (seit 0.13.5): jedes Ende einer Leitung muss an einem Bauteil, Schild
# oder einer anderen Leitung anliegen (Abstand <= 1 Einheit der Zeichnung; die Zeichnung ist seit 0.29.0 größer als 1:1). Beabsichtigt offene Enden stehen in ERLAUBT.
# Aufruf: node tools/ui-check/gen.ts /tmp/m0-ui && node tools/ui-check/gen-wires.ts /tmp/m0-ui && M0_UI=/tmp/m0-ui python3 tools/ui-check/wires.py
import json, sys, os, tempfile
OUT = os.environ.get('M0_UI', os.path.join(tempfile.gettempdir(), 'm0-ui'))
from playwright.sync_api import sync_playwright
snaps=json.load(open(os.path.join(OUT, 'wires.json')))
only=list(snaps)
# (Szenario, Anfang des Leitungs-Kennzeichens): beabsichtigt
ERLAUBT = [
  ('besucherzaehler', 'path. M196 '),          # Hebel des offenen Tasters
  ('bahnuebergang', 'line.mk '), ('bahnuebergang', 'path.sg '),  # Zeitdiagramm (Marken, Signalverläufe)
  ('servo-schranke', 'path. M400 44 A'),       # Winkelskala (Viertelkreis)
  ('wassertank', 'path. M200 106 V356'),      # Tankwand (oben offen)
  ('wassertank', 'path. M92 298 V86'),        # Steigrohr: Wasser fällt frei in den Tank
  ('wassertank', 'path. M390 342 H540'),      # Abflussrohr: Wasser läuft frei ab
  ('rfid-zutritt', 'path. M520 210 H'),       # Signalverlauf in der Byte-Lupe
  ('foerderband-zaehler', 'path.sg '),        # Signal des Drehgebers (seit 0.15.0)
  ('foerderband-zaehler', 'path. M350 310 H'),  # Bandmarkierung (läuft mit)
  ('markise', 'path.sg '), ('markise', 'path. M780 '),  # Signal des Anemometers, Windlinien (seit 0.15.3)
  ('markise', 'path. M458 470'), ('markise', 'path. M582 470'), ('markise', 'path. M628 470'), ('markise', 'path. M752 470'),  # Stühle
]
fails = []
JS = r"""
() => {
  const root = document.querySelector('#view-parts');
  const svgs = [...root.querySelectorAll('svg')].filter(s => s.getBoundingClientRect().width > 0);
  const out = [];
  for (const svg of svgs) {
    const els = [...svg.querySelectorAll('line,path,polyline,rect,circle,ellipse,polygon')].filter(e => { const r = e.getBoundingClientRect(); return r.width + r.height > 0 && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden'; });
    const toScreen = (e, x, y) => { const p = svg.createSVGPoint(); p.x = x; p.y = y; const q = p.matrixTransform(e.getScreenCTM()); return [q.x, q.y]; };
    const isWire = (e) => { const cs = getComputedStyle(e); const sw = parseFloat(cs.strokeWidth) || 0;
      if (e.tagName === 'line' || e.tagName === 'polyline') return sw > 0 && cs.stroke !== 'none';
      if (e.tagName === 'path') return sw >= 1.5 && cs.stroke !== 'none' && (cs.fill === 'none' || cs.fillOpacity === '0') && !/[zZ]\s*$/.test(e.getAttribute('d') || '');
      return false; };
    const shapes = els.map(e => { const b = e.getBoundingClientRect(); const sw = (parseFloat(getComputedStyle(e).strokeWidth)||0) * (e.getScreenCTM()?.a || 1); return { e, b, sw }; });
    // Punktproben entlang aller Elemente für „berührt andere Leitung“
    const samples = (e) => { const pts = [];
      if (e.tagName === 'line') { const x1=+e.getAttribute('x1'),y1=+e.getAttribute('y1'),x2=+e.getAttribute('x2'),y2=+e.getAttribute('y2'); for (let i=0;i<=40;i++) pts.push(toScreen(e, x1+(x2-x1)*i/40, y1+(y2-y1)*i/40)); }
      else if (e.getTotalLength) { const L = e.getTotalLength(); const n = Math.max(2, Math.ceil(L/2)); for (let i=0;i<=n;i++){ const p=e.getPointAtLength(L*i/n); pts.push(toScreen(e,p.x,p.y)); } }
      return pts; };
    const ends = (e) => { if (e.tagName === 'line') return [toScreen(e,+e.getAttribute('x1'),+e.getAttribute('y1')), toScreen(e,+e.getAttribute('x2'),+e.getAttribute('y2'))];
      const L = e.getTotalLength(); const a = e.getPointAtLength(0), b = e.getPointAtLength(L); return [toScreen(e,a.x,a.y), toScreen(e,b.x,b.y)]; };
    const wires = els.filter(isWire);
    const wsamp = new Map(wires.map(w => [w, samples(w)]));
    for (const w of wires) {
      const sw = (parseFloat(getComputedStyle(w).strokeWidth)||0) * (w.getScreenCTM()?.a || 1);
      if (w.getBoundingClientRect().width + w.getBoundingClientRect().height < 6) continue;
      for (const [x, y] of ends(w)) {
        let best = 1e9, who = '';
        for (const s of shapes) { if (s.e === w) continue;
          if (isWire(s.e)) { for (const [px,py] of wsamp.get(s.e)) { const d = Math.hypot(px-x,py-y) - (s.sw/2); if (d < best) { best = d; who = s.e.tagName + '.' + (s.e.getAttribute('class')||''); } } continue; }
          const b = s.b; const dx = Math.max(b.left - x, 0, x - b.right), dy = Math.max(b.top - y, 0, y - b.bottom); const d = Math.hypot(dx, dy);
          if (d < best) { best = d; who = s.e.tagName + '.' + (s.e.getAttribute('class')||''); } }
        if (best > Math.max(1, w.getScreenCTM()?.a || 1)) out.push({ svg: svg.id || svg.getAttribute('class') || '', wire: w.tagName + '.' + (w.getAttribute('class')||'') + ' ' + (w.getAttribute('d')||'').slice(0,60) + (w.tagName==='line'?[w.getAttribute('x1'),w.getAttribute('y1'),w.getAttribute('x2'),w.getAttribute('y2')].join(','):''), at: [Math.round(x), Math.round(y)], gap: +best.toFixed(1), nearest: who });
      }
    }
  }
  return out;
}
"""
with sync_playwright() as p:
    b=p.chromium.launch(); res={}
    for i in only:
        pg=b.new_page(viewport={'width':1400,'height':1000})
        pg.goto('file://' + os.path.join(OUT, 'page_light.html'))
        pg.select_option('#scenario',i); pg.wait_for_timeout(80)
        for _ in range(3): pg.evaluate("m=>window.postMessage(m,'*')",{'type':'state','snapshot':snaps[i],'file':'firmware.elf','speedValue':'1'}); pg.wait_for_timeout(120)
        r=[x for x in pg.evaluate(JS) if not any(i == a and x['wire'].startswith(w) for a, w in ERLAUBT)]
        for x in r: fails.append(f"{i}: offenes Leitungsende {x['wire'][:50]} bei {x['at']}, Abstand {x['gap']} px")
        pg.close()
    b.close()
print('\n'.join(fails) if fails else 'FERTIG alles ok')
