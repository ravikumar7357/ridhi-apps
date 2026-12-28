/* REORDER PLAN — how the page gets its data and where it saves (26 Dec 2026).
 *
 * The page is shown inside the ERP (src/app/replenishment/reorder-plan.js), same site. It has no sign-in and reads no
 * database of its own: it says "ready" to the ERP page, the ERP page answers with the rows of the Replenishment snapshot
 * (the same ones the Replenishment tab shows), the hidden list, the MSLs, who may edit, and what was saved before.
 * Then app.js starts.
 *
 * WHAT IS SAVED, AND WHERE (all through the ERP page, which is the one signed in):
 *   - typed projections ('reorder.hand') and the Trend multipliers ('reorder.mult')  → Firestore repl/reorderplan,
 *     one small change at a time (only what changed), so two people do not overwrite each other;
 *   - SKUs hidden for part of every year ('reorder.hs')  → the same document, key hs;
 *   - a SKU hidden / unhidden  → the Replenishment tab's own hidden list (repl/prodstatus.hidden);
 *   - which columns and rows are shown, "use auto trend"  → this browser only.
 * Without "Edit projections" nothing is sent. */
(function () {
  const P = window.parent, O = location.origin, $ = id => document.getElementById(id);
  const say = t => { const m = $('bootMsg'); if (m) m.textContent = t; };
  if (P === window) { say('Open this page from the ERP: Replenishment & planning → Reorder plan.'); return; }

  /* A name can hold a dot or a slash ("4.5x4.5x5", "2/3 pcs"); a saved key cannot, so those are written as %2E, %2F. */
  const enc = k => String(k).replace(/[%\/.\[\]*~`$#]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0'));
  const dec = k => { try { return decodeURIComponent(k); } catch (e) { return k; } };
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  /** What was saved, as the page uses it: names back as typed, cleared entries (null) and empty groups gone. */
  const clean = o => { const out = {}; for (const k of Object.keys(o || {})) { const v = o[k]; if (v == null) continue; if (isObj(v)) { const c = clean(v); if (Object.keys(c).length) out[dec(k)] = c; } else out[dec(k)] = v; } return out; };
  /** Only what changed between two states; a removed entry is null (the ERP's way of clearing one key). */
  const diff = (a, b) => { const out = {}; a = a || {}; b = b || {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (!(k in b) || b[k] == null) { if (isObj(a[k])) { const d = diff(a[k], {}); if (Object.keys(d).length) out[enc(k)] = d; } else if (k in a && a[k] != null) out[enc(k)] = null; }   // a group emptied: each of ITS entries is cleared, never the group (somebody else may have added to it)
      else if (isObj(b[k])) { if (isObj(a[k])) { const d = diff(a[k], b[k]); if (Object.keys(d).length) out[enc(k)] = d; } else { const d = diff({}, b[k]); out[enc(k)] = Object.keys(d).length ? d : null; } }
      else if (a[k] !== b[k]) out[enc(k)] = b[k];
    }
    return out; };

  const S = { hand: {}, mult: {}, hs: {} };            // what the ERP holds, as last read or last sent
  const KEY = { 'reorder.hand': 'hand', 'reorder.mult': 'mult', 'reorder.hs': 'hs' };
  let canEdit = false, hideQ = null, hideT = 0;
  const status = (t, bad) => { const s = $('svS'); if (s) { s.textContent = t || ''; s.style.color = bad ? '#b3261e' : ''; } };
  const real = (() => { try { return window.localStorage; } catch (e) { return null; } })();

  window.RLS = {
    getItem(k) {
      if (k === 'reorder.acc') return canEdit ? 'edit' : 'view';
      if (k === 'reorder.hide') return null;
      if (KEY[k]) { const v = JSON.parse(JSON.stringify(S[KEY[k]]));
        if (k === 'reorder.mult') { for (const d of ['a', 'c', 's']) v[d] = v[d] || {}; v.m = v.m || {}; for (const d of ['a', 'c', 's']) v.m[d] = v.m[d] || {}; }
        return JSON.stringify(v); }
      try { return real ? real.getItem('rplan.' + k) : null; } catch (e) { return null; }
    },
    setItem(k, val) {
      if (k === 'reorder.acc' || k === 'reorder.hide') return;
      if (KEY[k]) {
        if (!canEdit) return;
        let next; try { next = clean(JSON.parse(val)); } catch (e) { return; }
        const patch = diff(S[KEY[k]], next); S[KEY[k]] = next;
        if (!Object.keys(patch).length) return;
        status('Saving…'); P.postMessage({ type: 'rplan-save', key: KEY[k], patch }, O);
        return;
      }
      try { if (real) real.setItem('rplan.' + k, val); } catch (e) { /* a full or blocked store: the choice lasts this visit */ }
    },
    /** One SKU hidden (on) or unhidden: sent together when several are pasted at once. */
    hide(k, on) {
      if (!canEdit) return;
      hideQ = hideQ || {}; hideQ[enc(k)] = on ? 1 : null;
      clearTimeout(hideT); hideT = setTimeout(() => { const patch = hideQ; hideQ = null; status('Saving…'); P.postMessage({ type: 'rplan-hide', patch }, O); }, 250);
    },
  };

  /** The rows of the list as a file: the ERP page writes the .xlsx and saves it. */
  window.RLS.xlsx = sheet => { status('Making the Excel…'); P.postMessage({ type: 'rplan-xlsx', sheet }, O); };

  /** One month locked (q = { SKU: units }) or unlocked (null). done(lock) runs only when the ERP has saved it. */
  let lockDone = null;
  window.RLS.lock = (key, q, done) => {
    if (!canEdit) return;
    if (lockDone) { status('Still saving the last lock…'); return; }
    lockDone = done; status('Saving…'); P.postMessage({ type: 'rplan-lock', key, q: q ? JSON.stringify(q) : null }, O);
  };

  let started = false;
  window.addEventListener('message', e => {
    if (e.origin !== O || e.source !== P || !e.data) return;
    const d = e.data;
    if (d.type === 'rplan-saved') { status(d.ok ? 'Saved ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'NOT saved: ' + (d.error || 'the ERP refused it') + ' — reload and try again', !d.ok); return; }
    if (d.type === 'rplan-locked') { const f = lockDone; lockDone = null; status(d.ok ? (d.lock ? 'Month locked' : 'Month unlocked') : 'NOT saved: ' + (d.error || 'the ERP refused it'), !d.ok); if (d.ok && f) f(d.lock); return; }
    if (d.type === 'rplan-xlsx-done') { status(d.ok ? 'Downloaded ' + d.n + ' SKUs' : 'Export failed: ' + (d.error || ''), !d.ok); return; }
    if (d.type === 'rplan-wait') { say(d.text || 'Reading the Replenishment data…'); return; }
    if (d.type === 'rplan-error') { say('Could not open the plan: ' + (d.error || 'unknown')); return; }
    if (d.type !== 'rplan-data' || started || !d.rd) return;
    started = true;
    const st = window.RD_STATIC || {};
    canEdit = !!d.rd.canEdit;
    $('acc').value = canEdit ? 'edit' : 'view';
    S.hand = clean((d.rd.saved || {}).hand); S.mult = clean((d.rd.saved || {}).mult); S.hs = clean((d.rd.saved || {}).hs);
    window.RD = Object.assign({}, d.rd, { V: st.V || '', T: { tg: st.tg || {} } });
    const s = document.createElement('script'); s.src = 'app.js?v=12';      // v: past the copies browsers kept for an hour before firebase.json said no-cache (27 Dec)
    s.onload = () => { $('bootMsg').remove(); $('wrapAll').style.display = ''; window.dispatchEvent(new Event('resize')); };
    s.onerror = () => say('The page could not load its program (app.js). Reload the ERP.');
    /* app.js draws while the page is still hidden, so the table is ready when it shows */
    document.body.appendChild(s);
  });
  P.postMessage({ type: 'rplan-ready' }, O);
})();
