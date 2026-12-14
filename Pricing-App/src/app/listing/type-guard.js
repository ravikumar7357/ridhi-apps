/**
 * Create Listing — typing is never interrupted (12 Dec 2026). Every box of Create Listing (step 3's price, measurement and weight boxes,
 * "Fill for all rows", a row's own boxes, block price / qty, the Parent SKU box, the wizard's boxes).
 *
 * The cause it fixes: step 3 was drawn again 400 ms after every key (ffChanged → ffRedraw replaces #ffBox), and other reads finishing
 * (the family's measurements, the category profile, the draft) drew the page again while a box was being typed in. A box that became
 * complete moved into the closed "Filled automatically" fold, so the focus fell to the page, the next keys were lost and the page jumped.
 *
 * The rule, in one place:
 * 1. While a key was pressed in the last TG_IDLE ms, nothing is drawn: every draw asked for waits (tgDraw queues it).
 * 2. The waiting draws run when typing stops for TG_IDLE ms, when the box is left (blur / Tab / a click elsewhere — after the click), or
 *    on Enter.
 * 3. Every draw (clDraw, cwDraw, ffRedraw) goes through tgDraw: the box being typed in gets its focus, its cursor and its place on the
 *    screen back (the page scrolls by what moved above it), so a note appearing above never moves it.
 * 4. A half-typed number ("12.", ".5") is allowed while typing; it is tidied when the box is left or Enter is pressed (12, 0.5).
 * The box being typed in also keeps its place in step 3's panel until it is left (flat-file.js ffFaSplit pin).
 */
const TG_IDLE = 600;
const TG = { lastKey: 0, last: 0, q: new Set(), t: 0, down: false, after: false, chose: 0 };

// a box text is typed in (not a tick box, a dropdown or a button)
const tgIsText = a => !!a && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|reset|file|range|color|image|hidden)$/i.test(a.type || 'text')));
/** A Create Listing box text is typed in (inside #clPane). */
function tgMine(a) {
  if (!tgIsText(a) || typeof document === 'undefined' || !document.getElementById) return false;
  const p = document.getElementById('clPane');
  return !!(p && p.contains && p.contains(a));
}
/** A key was pressed in a Create Listing box in the last TG_IDLE ms and the box still has the focus. */
function tgTyping() {
  if (typeof document === 'undefined') return false;
  return Date.now() - TG.last < TG_IDLE - 15 && tgMine(document.activeElement);
}
const tgEsc = v => (typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(v) : String(v).replace(/["\\]/g, '\\$&'));
/** How to find the same box after a draw: its tag and all its data-* attributes (and its id). */
function tgSel(a) {
  const parts = [];
  [...(a.attributes || [])].forEach(at => { if (/^data-/.test(at.name)) parts.push(`[${at.name}="${tgEsc(at.value)}"]`); });
  if (a.id) parts.push('#' + tgEsc(a.id));
  return parts.length ? { tag: a.tagName.toLowerCase(), parts } : null;
}
function tgFind(s) {
  if (!s || !document.querySelector) return null;
  const all = document.querySelectorAll(s.tag + s.parts.join(''));
  if (all.length === 1) return all[0];
  if (all.length > 1) return null;
  // an attribute that changed in the draw (a box now filling two columns): the first attribute that finds exactly one box
  for (const p of s.parts) { const l = document.querySelectorAll(s.tag + p); if (l.length === 1) return l[0]; }
  return null;
}
/** Draw through the guard: held while typing; otherwise drawn with the box being typed in kept as it was (focus, cursor, place). */
function tgDraw(fn) {
  if (tgDraw.in) return fn();
  const dom = typeof document !== 'undefined' && !!document.querySelector;
  if (dom && tgTyping()) { TG.q.add(fn); tgArm(); return null; }
  const a = dom ? document.activeElement : null, st = dom && tgMine(a) ? tgState(a) : null;
  let r;
  tgDraw.in = true;
  try { r = fn(); } finally { tgDraw.in = false; }
  TG.q.delete(fn);
  if (st) tgBack(st);
  return r;
}
function tgState(a) {
  let s = null, e = null, dir = 'none';
  try { s = a.selectionStart; e = a.selectionEnd; dir = a.selectionDirection || 'none'; } catch (x) { /* not text */ }
  // a draw from a click / a choice the person just made ("Use RTC148-001?") may change the box; a draw from typing or a read finishing never
  const ev = typeof window !== 'undefined' ? window.event : null, chose = !!(ev && /^(?:click|change|keydown|submit)$/.test(ev.type)) || TG.chose > TG.lastKey;
  return { sel: tgSel(a), s, e, dir, top: a.getBoundingClientRect ? a.getBoundingClientRect().top : 0, val: a.value, chose };
}
// the box back: focus (no scroll), the value as typed, the cursor, its place on the screen
function tgBack(st) {
  const n = tgFind(st.sel);
  if (!n) return;
  if (n !== document.activeElement) { try { n.focus({ preventScroll: true }); } catch (x) { n.focus(); } }
  // the value as typed — the box being typed in is the person's (an emptied box never gets the automatic value back under the cursor);
  // a value a click / a choice changed on purpose (a button's "Use RTC148-001") is kept, the cursor at its end
  const same = !st.chose || n.value === st.val || n.value.trim() === String(st.val || '').trim();
  if (same && n.value !== st.val) n.value = st.val;
  if (st.s != null) { try { if (same) n.setSelectionRange(st.s, st.e, st.dir); else n.setSelectionRange(n.value.length, n.value.length); } catch (x) { /* not text */ } }
  const dy = n.getBoundingClientRect ? n.getBoundingClientRect().top - st.top : 0;
  if (Math.abs(dy) >= 1 && typeof window !== 'undefined' && window.scrollBy) window.scrollBy(0, dy);
}
/** A draw for when typing stops (TG_IDLE ms), the box is left, or Enter. */
function tgSoon(fn) { TG.q.add(fn); tgArm(); }
function tgArm() { clearTimeout(TG.t); TG.t = setTimeout(tgFlush, Math.max(0, TG_IDLE - (Date.now() - TG.last))); }
function tgFlush() {
  if (!TG.q.size) return;
  if (tgTyping()) return tgArm();
  if (TG.down) { TG.after = true; return; }                         // a click under way: after it (its button is not drawn away)
  // the whole page holds step 3 too: one draw
  const q = [...TG.q], whole = q.find(f => typeof clDraw === 'function' && f === clDraw) || q.find(f => typeof cwDraw === 'function' && f === cwDraw);
  TG.q.clear();
  (whole ? [whole] : q).forEach(f => { try { tgDraw(f); } catch (e) { console.error('Create Listing could not be drawn', e); } });
}
// "12." → "12", ".5" → "0.5" (a number only: digits and one dot)
function tgTidy(a) {
  if (!a || a.tagName !== 'INPUT') return false;
  const v = String(a.value || ''), m = v.match(/^\s*(\d*)\.(\d*)\s*$/);
  if (!m || (!m[1] && !m[2])) return false;
  const t = m[2] ? `${m[1] || '0'}.${m[2]}` : m[1];
  if (t === v) return false;
  a.value = t;
  try { a.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) { /* saved with the next key */ }
  return true;
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('input', e => { if (tgMine(e.target)) TG.last = TG.lastKey = Date.now(); }, true);
  // a click / a choice (a button, a tick box, a dropdown) after the last key: the draw it asks for may change the box
  const chose = e => { if (!tgIsText(e.target)) TG.chose = Date.now() + 1; };
  document.addEventListener('click', chose, true);
  document.addEventListener('change', chose, true);
  document.addEventListener('focusout', e => {
    if (tgDraw.in || !tgMine(e.target)) return;
    tgTidy(e.target);
    TG.last = 0;
    setTimeout(tgFlush, 0);                                         // the next box has the focus by then: it keeps it
  }, true);
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || !tgMine(e.target) || e.target.tagName === 'TEXTAREA') return;
    tgTidy(e.target);
    TG.last = 0;
    setTimeout(tgFlush, 0);
  }, true);
  document.addEventListener('pointerdown', () => { TG.down = true; }, true);
  const up = () => { TG.down = false; if (TG.after) { TG.after = false; setTimeout(tgFlush, 0); } };
  document.addEventListener('pointerup', up, true);
  document.addEventListener('pointercancel', up, true);
}
