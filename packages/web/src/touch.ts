/** Finger treffen kleine Tasten in den Zeichnungen schlecht: Ein Tipp knapp daneben gilt für die nächste Taste.
 *  Die Zeichnungen bleiben dabei unverändert; die Maus trifft weiter genau. */
const KEYS = '#stage .kp-key, #stage [role=button], #stage [role=switch], #stage .car';
/** so weit darf der Finger danebenliegen (CSS-Pixel); eine Taste ist damit immer mindestens 44 px groß */
const REACH = 22;

function nearest(x: number, y: number): Element | null {
  let best: Element | null = null, d = REACH;
  for (const k of document.querySelectorAll(KEYS)) {
    const r = k.getBoundingClientRect();
    const e = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
    if (r.width && e <= d) { best = k; d = e; }
  }
  return best;
}

/** Taste, für die ein Tipp auf leere Fläche gilt; null, wenn er schon selbst etwas trifft */
function redirect(e: PointerEvent | MouseEvent): Element | null {
  const t = e.target;
  if (!e.isTrusted || !(t instanceof Element) || !t.closest('#stage') || t.closest(KEYS + ', .pintag')) return null;
  return nearest(e.clientX, e.clientY);
}

let touch = false;
/** ein Tipp daneben hält gerade eine Taste */
let held = false;
for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, (e) => { if (e.isTrusted) held = false; }, true);
document.addEventListener('pointerdown', (e) => {
  touch = e.pointerType === 'touch';
  const k = touch && e.isPrimary ? redirect(e) : null;
  if (!k) return;
  held = true;
  e.stopPropagation(); e.preventDefault();
  k.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: e.pointerId, pointerType: 'touch', isPrimary: true, button: 0, buttons: 1, clientX: e.clientX, clientY: e.clientY }));
}, true);
document.addEventListener('click', (e) => {
  const k = touch ? redirect(e) : null;
  if (!k) return;
  e.stopPropagation();
  k.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY }));
}, true);

// ---------- Ziehen statt Scrollen ----------
/** Chromium beachtet touch-action an Teilen einer Zeichnung nicht zuverlässig (das Auto blieb nach dem ersten Stück stehen):
 *  Beginnt die Berührung auf etwas Beweglichem, rollt die Seite nicht mit. Tippen bleibt davon unberührt. */
const DRAG = KEYS + ', #stage-box.aufbau #stage :is(.ae-part, .ae-b1, .ae-b2, .ae-text, .ae-h, .ae-hit, .ae-lab, [data-w], [data-t]), #stage-box.aufbau:not(.ae-edit) #stage, #split-bar';
document.addEventListener('touchmove', (e) => {
  if (e.cancelable && e.touches.length === 1 && e.target instanceof Element && (e.target.closest(DRAG) || held)) e.preventDefault();
}, { passive: false });

// ---------- Versuchsaufbau ----------
const at = (type: string, x: number, y: number, id = 0): PointerEvent =>
  new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', isPrimary: true, button: 0, clientX: x, clientY: y });

/** Übernimmt der Browser die Geste (Liste rollen), kommt kein pointerup: laufendes Ziehen sauber beenden, eine Kachel dabei nicht ablegen */
window.addEventListener('pointercancel', (e) => {
  if (!e.isTrusted || e.pointerType !== 'touch') return;
  const tile = e.target instanceof Element && !!e.target.closest('.ae-tile');
  window.dispatchEvent(tile ? at('pointerup', -1, -1) : at('pointerup', e.clientX || last.x, e.clientY || last.y));
});
const last = { x: -1, y: -1 };
window.addEventListener('pointermove', (e) => { if (e.isTrusted) { last.x = e.clientX; last.y = e.clientY; } }, true);
window.addEventListener('pointerdown', (e) => { if (e.isTrusted) { last.x = e.clientX; last.y = e.clientY; } }, true);

/** Bauteil antippen legt es in die Mitte der Fläche; Ziehen geht weiterhin */
let step = 0;
document.addEventListener('click', (e) => {
  const tile = touch && e.isTrusted && e.target instanceof Element ? e.target.closest('.ae-tile') : null;
  const stage = document.getElementById('stage');
  if (!tile || !stage) return;
  const r = stage.getBoundingClientRect(), d = 26 * (step++ % 5 - 2);   // mehrere nacheinander nicht genau übereinander
  const top = Math.max(r.top, 0), bottom = Math.min(r.bottom, innerHeight);
  const x = r.left + r.width / 2 + d, y = (bottom > top ? (top + bottom) / 2 : r.top + r.height / 2) + d;
  tile.dispatchEvent(at('pointerdown', x, y));
  window.dispatchEvent(at('pointerup', x, y));
});
