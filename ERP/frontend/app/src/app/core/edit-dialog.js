/* ================= ONE EDIT DIALOG, USED BY EVERY SCREEN =================
 *
 * Editing always opens in front of the row, never in the "new entry" panel at the top. That is not a
 * style choice: reusing the add-form for editing is exactly what stopped a custom Base Data entry
 * being editable at all, because that form insists the SKU exists in the master database.
 *
 * Every register from here on calls ptOpenDialog with its own fields, so they cannot drift apart —
 * the admin-only box, the delete confirmation and the save/failure handling are written once.
 *
 *   ptOpenDialog({
 *     title, subtitle, note,                  // note = the blue explanation box, optional
 *     fields: [{ key, label, type, value, options, readonly, admin, span }],
 *     onSave(values) -> string|falsy          // a returned string is shown as the refusal
 *     onDelete(), deleteWhat                  // both optional; delete is admin-only
 *     memory: 'formName'                      // optional: my previous entry in grey, Tab fills (core/form-memory.js)
 *   })
 */
let PTD = null;      // the open dialog's config

function ptDlgClose() { PTD = null; $('ptDlg').classList.add('hide'); }
function ptDlgMsg(t, bad) { const m = $('ptDlgMsg'); m.textContent = t || ''; m.className = bad ? 'err' : 'muted'; }

let PTD_BOXCLS = '';
function ptOpenDialog(cfg) {
  PTD = cfg;
  const admin = !!ME.admin;
  $('ptDlgTitle').textContent = cfg.title || 'Edit';
  $('ptDlgWho').textContent = cfg.subtitle || '';
  $('ptDlgWho').classList.toggle('hide', !cfg.subtitle);
  $('ptDlgNote').innerHTML = cfg.note ? esc(cfg.note) : '';
  $('ptDlgNote').classList.toggle('hide', !cfg.note);

  const fields = (cfg.fields || []).filter(f => !f.admin || admin);
  const one = f => {
    const id = 'ptf_' + f.key;
    const span = f.span ? ' style="grid-column:1/-1"' : '';
    const ro = f.readonly ? ' readonly style="background:var(--hover,#f1f5f9);color:var(--muted)"' : '';
    /* A list field is type-or-pick: every known value is offered, and anything else can still be
     * typed. A select cannot introduce a value that is not already in the data, which is how the
     * rate list ended up unable to accept a new article. */
    const dl = f.list ? ` list="${id}_dl" autocomplete="off"` : '';
    const dlHtml = f.list
      ? `<datalist id="${id}_dl">${[...new Set(f.list.filter(Boolean).map(String))].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()))
          .map(o => `<option value="${esc(o)}">`).join('')}</datalist>`
      : '';
    /* SEVERAL AT ONCE. A checkbox list rather than a multiple-select: a multiple-select hides how
     * many are picked behind a scrollbar, and this is a field where picking four printers instead of
     * three is the whole point. */
    if (f.type === 'multi') {
      const picked = new Set((Array.isArray(f.value) ? f.value : []).map(String));
      return `<label${span}>${esc(f.label)}
        <div class="ptmulti" style="display:flex;flex-wrap:wrap;gap:6px 16px;padding:8px 2px">${
          (f.options || []).map(o => {
            const val = Array.isArray(o) ? o[0] : o, lab = Array.isArray(o) ? o[1] : o;
            return `<label style="display:inline-flex;align-items:center;gap:6px;font-weight:400;cursor:pointer">
              <input type="checkbox" data-multi="${esc(f.key)}" value="${esc(val)}" style="width:auto"${picked.has(String(val)) ? ' checked' : ''}>
              ${esc(lab)}</label>`;
          }).join('')}</div></label>`;
    }
    const body = f.type === 'select'
      /* An option may be a plain string, or [value, label] — the shape ptFillSelect has always used.
       * Without the second form a select could only ever show the value it stores, which is how the
       * printer picker ended up offering VND002 to people who call it Choudhary Hand Block. */
      ? `<select id="${id}">${(f.options || []).map(o => {
          const val = Array.isArray(o) ? o[0] : o, lab = Array.isArray(o) ? o[1] : o;
          return `<option value="${esc(val)}"${String(val) === String(f.value) ? ' selected' : ''}>${esc(lab)}</option>`;
        }).join('')}</select>`
      : `<input id="${id}" type="${esc(f.type || 'text')}"${f.min != null ? ` min="${esc(f.min)}"` : ''}${f.step ? ` step="${esc(f.step)}"` : ''}${dl} value="${esc(f.value == null ? '' : f.value)}"${ro}>${dlHtml}`;
    return `<label${span}>${esc(f.label)}${f.readonly ? ' <span class="muted">(read-only)</span>' : ''}${body}</label>`;
  };
  const plain = fields.filter(f => !f.admin), gated = fields.filter(f => f.admin);
  // Some dialogs are a report, not a form. They hand over their own markup and take no values.
  $('ptDlgBody').innerHTML = (cfg.html || '') + (fields.length ? `<div class="ptgrid">${plain.map(one).join('')}</div>` : '')
    + (gated.length ? `<div class="ptbox"><div class="ptbox-t">Admin only</div>
        <div class="muted" style="font-size:12px;margin-bottom:8px">${esc(cfg.adminNote
          || 'Changing a date can move these pieces into a different period. Only the day changes — the time already on the record is kept.')}</div>
        <div class="ptgrid">${gated.map(one).join('')}</div></div>` : '');

  /* Deleting is admin-only unless the screen says this person holds a right for it (deleteAllowed). */
  $('ptDlgDelete').classList.toggle('hide', !(cfg.onDelete && (admin || cfg.deleteAllowed)));
  // A report has nothing to save; offering the button would only invite a pointless click.
  $('ptDlgSave').classList.toggle('hide', !cfg.onSave);
  $('ptDlgSave').textContent = cfg.saveLabel || 'Save';
  $('ptDlgSave').disabled = false;          // a screen that disabled it (the bucket, nothing ticked) must not leave it so
  // nor a save of an earlier dialog that is still running (Test page only, see ptDlgStill)
  if (typeof srvIsTest === 'function' && srvIsTest()) { $('ptDlgAlt').disabled = false; $('ptDlgDelete').disabled = false; }
  /* Some screens have two ways forward, not one — save a draft or place it, approve it or send it
   * back. The second button behaves exactly like Save: a returned string refuses and is shown. */
  $('ptDlgAlt').classList.toggle('hide', !cfg.alt);
  $('ptDlgAlt').textContent = cfg.alt ? cfg.alt.label : '';
  $('ptDlgCancel').textContent = (cfg.onSave || cfg.alt) ? 'Cancel' : 'Close';
  /* OPT-IN, AND RESET ON EVERY OPEN. One dialog serves every screen; a wide one, a chip beside the
   * title, figures in the footer, or the second button as the main one, are for the dialog that asks
   * for them and must not linger into the next. */
  if ($('ptDlgBox')) $('ptDlgBox').classList.toggle('ptmodal-wide', !!cfg.wide);
  /* A dialog's own look (the vendor order's header band), opt-in and gone again on the next open. */
  if ($('ptDlgBox')) {
    if (PTD_BOXCLS) $('ptDlgBox').classList.remove(PTD_BOXCLS);
    PTD_BOXCLS = cfg.boxClass || '';
    if (PTD_BOXCLS) $('ptDlgBox').classList.add(PTD_BOXCLS);
  }
  if ($('ptDlgTitleX')) $('ptDlgTitleX').innerHTML = cfg.titleExtra || '';
  if ($('ptDlgFootL')) $('ptDlgFootL').innerHTML = cfg.footLeft || '';
  const altMain = !!(cfg.alt && cfg.altPrimary);
  $('ptDlgSave').classList.toggle('ghost', altMain);
  $('ptDlgAlt').classList.toggle('ghost', !altMain);
  /* The main button goes last, where the eye ends up: Cancel · Save draft · Place order. */
  $('ptDlgSave').style.order = altMain ? '1' : '';
  $('ptDlgAlt').style.order = altMain ? '2' : '';
  ptDlgMsg(cfg.msg || '');
  /* MY PREVIOUS ENTRY IN GREY (core/form-memory.js): only a form that names itself in cfg.memory; every other dialog as before */
  frmWire(cfg.memory || '', $('ptDlgBody'));
  $('ptDlg').classList.remove('hide');
}

const ptDlgValues = () => (PTD.fields || []).reduce((v, f) => {
  if (f.type === 'multi') {
    /* Every box that is ticked, as an array — the field has no single element to read. */
    v[f.key] = [...document.querySelectorAll(`[data-multi="${f.key}"]`)].filter(x => x.checked).map(x => x.value);
    return v;
  }
  const el = $('ptf_' + f.key);
  v[f.key] = el ? el.value : f.value;       // an admin-only field absent for this user keeps its stored value
  return v;
}, {});

/* Closed WITHOUT saving — ✕, Cancel or a click outside. A dialog opened from another one (a returns case from the
 * Returns list, 2026-10-14) passes onCancel to go back to where it was opened from; every other dialog has none. */
function ptDlgCancel() { const back = PTD && PTD.onCancel; ptDlgClose(); if (back) setTimeout(back, 0); }
$('ptDlgClose').onclick = ptDlgCancel;
$('ptDlgCancel').onclick = ptDlgCancel;
$('ptDlg').addEventListener('click', e => { if (e.target === $('ptDlg')) ptDlgCancel(); });

/* A SAVE ENDS IN THE DIALOG IT BEGAN IN (25 Dec). When that one was closed and another opened meanwhile, the end of the save must not close
 * the new one or write into it: a refusal is then said at the bottom of the screen instead. True = the dialog is still the same.
 * ON THE TEST PAGE ONLY until the owner decides: the live page goes on exactly as before. */
function ptDlgStill(dlg, err) {
  if (PTD === dlg || typeof srvIsTest !== 'function' || !srvIsTest()) return true;
  if (err && typeof toast === 'function') toast(err);
  return false;
}
$('ptDlgSave').onclick = async () => {
  if (!PTD) return;
  const dlg = PTD;
  $('ptDlgSave').disabled = true;
  ptDlgMsg('Saving…');
  try {
    const err = await dlg.onSave(ptDlgValues());
    if (!ptDlgStill(dlg, err)) return;
    if (err) ptDlgMsg(err, true);
    else { if (PTD.memory) frmRemember(PTD.memory, $('ptDlgBody')); ptDlgClose(); }
  } catch (e) {
    const said = 'Not saved: ' + (e.message || e);
    if (!ptDlgStill(dlg, said)) return;
    ptDlgMsg(said, true);
  }
  $('ptDlgSave').disabled = false;
};

$('ptDlgAlt').onclick = async () => {
  if (!PTD || !PTD.alt) return;
  const dlg = PTD;
  $('ptDlgAlt').disabled = true; $('ptDlgSave').disabled = true;
  ptDlgMsg('Working…');
  try {
    const err = await dlg.alt.run(ptDlgValues());
    if (!ptDlgStill(dlg, err)) return;
    if (err) ptDlgMsg(err, true); else ptDlgClose();
  } catch (e) {
    const said = 'Not done: ' + (e.message || e);
    if (!ptDlgStill(dlg, said)) return;
    ptDlgMsg(said, true);
  }
  $('ptDlgAlt').disabled = false; $('ptDlgSave').disabled = false;
};

$('ptDlgDelete').onclick = async () => {
  if (!PTD || !PTD.onDelete || !(ME.admin || PTD.deleteAllowed)) return;
  const dlg = PTD;
  /* The confirmation says what is going, not "are you sure?" — every count built on this row moves
   * with it, payroll included. */
  if (!confirm(`Delete this entry?\n\n${PTD.deleteWhat || ''}\n\nThis cannot be undone, and every `
    + 'figure counted off this row changes with it.')) return;
  $('ptDlgDelete').disabled = true;
  ptDlgMsg('Deleting…');
  try {
    const err = await dlg.onDelete();
    if (!ptDlgStill(dlg, err)) return;
    if (err) ptDlgMsg(err, true); else ptDlgClose();
  } catch (e) {
    const said = 'Not deleted: ' + (e.message || e);
    if (!ptDlgStill(dlg, said)) return;
    ptDlgMsg(said, true);
  }
  $('ptDlgDelete').disabled = false;
};

/* ---- Press Inventory: edit ---- */
/* The server check (core/erp-server.js) is waited for before the save, up to 5 s. No other press entry is saved or deleted meanwhile:
 * Save stays live while Delete waits, and an order's cap is counted from rows that do not carry this change yet. With the check off
 * PRESS_ASKING is never set. */
let PRESS_ASKING = false;
const PRESS_WAIT = 'A press entry is still being saved. Try again in a few seconds.';
const PRESS_MOVED = 'Nothing was saved — the window was closed or the entry changed in the meantime. Open the entry again and do it once more.';
/** Answers '' to go on, else why nothing may be saved: the window and the entry must still be as they were, and `room` (the page's own checks) too. */
async function pressTry(r, body, updates, o, room) {
  const dlg = PTD, held = () => JSON.parse(JSON.stringify((PTG.press || []).find(x => x && x.id === r.id) || null)), was = held();
  if (!ptSame(r, was)) return PRESS_MOVED;
  PRESS_ASKING = true;
  try { await srvTry('press-edit', body, updates, o); } finally { PRESS_ASKING = false; }
  return PTD !== dlg || !ptSame(was, held()) ? PRESS_MOVED : (room ? room() : '');
}
function pressEdit(id) {
  const r = (PTG.press || []).find(x => x.id === id);
  if (!r) return;
  if (!ptCanEdit()) { $('ppMsg').className = 'err'; $('ppMsg').textContent = PT_NO_EDIT; return; }
  ptOpenDialog({
    title: 'Edit Press Entry',
    subtitle: `SKU: ${r.sku || '—'}  ·  ${r.orderNo ? 'Order: ' + r.orderNo : 'no Order ID'}`,
    note: 'The SKU is not changed here — a different SKU is a different entry. Pieces stay capped at what the order still allows.',
    msg: `${r.articleType || ''} · ${r.articleSubtype || ''} · ${r.color || ''} · ${r.size || ''}`,
    fields: [
      { key: 'sku', label: 'SKU', value: r.sku, readonly: true },
      { key: 'pieces', label: 'Pieces', type: 'number', min: 1, step: 1, value: ptNum(r.pieces) },
      { key: 'remarks', label: 'Remarks', value: r.remarks || '', span: true },
      { key: 'entryDate', label: 'Entry date', type: 'date', value: ptIsoDate(r.entryDate), admin: true },
    ],
    deleteWhat: `${nf(ptNum(r.pieces))} piece(s) of ${r.sku} pressed`
      + (r.orderNo ? ` against ${r.orderNo}` : '') + ` on ${r.entryDate}`,
    onSave: async v => {
      if (!ptCanEdit()) return PT_NO_EDIT;
      const pcs = parseInt(v.pieces, 10);
      if (!pcs || pcs < 1) return 'Pieces must be at least 1.';
      if (r.orderNo) {
        const g = pressGuard(r.orderNo, r.sku, pcs, r.id);
        if (g) return g;
      }
      const date = v.entryDate || ptIsoDate(r.entryDate);
      if (pressMonthFrozen(date)) return `${ptMonthKey(date)} is frozen — press entries for that month are locked.`;
      const next = Object.assign({}, r, {
        pieces: pcs, remarks: String(v.remarks || '').trim(),
        entryDate: v.entryDate ? ptStampFrom(r.entryDate, v.entryDate) : r.entryDate,
        editedBy: ME.email, editedAt: new Date().toISOString(),
      });
      delete next._key;
      if (PRESS_ASKING) return PRESS_WAIT;
      const changed = pcs !== ptNum(r.pieces) || next.remarks !== String(r.remarks || '').trim() || next.entryDate !== r.entryDate;   // else the server writes nothing
      if (changed && typeof srvOn === 'function' && srvOn('press-edit')) {
        const no = await pressTry(r, () => ({ op: 'edit', id: String(r.id), values: { pieces: v.pieces, remarks: v.remarks, entryDate: v.entryDate } }),
          () => ({ ['pt_pressInventory/' + r.id]: next }), { ignore: ['editedAt'] },
          () => (r.orderNo ? pressGuard(r.orderNo, r.sku, pcs, r.id) : '') || (pressMonthFrozen(date) ? `${ptMonthKey(date)} is frozen — press entries for that month are locked.` : ''));
        if (no) return no;
      }
      await ptPut('pt_pressInventory/' + r.id, next);
      PTG.press = (PTG.press || []).map(x => (x.id === r.id ? Object.assign({ _key: r.id }, next) : x));
      renderPpress();
      $('ppMsg').className = 'muted';
      $('ppMsg').textContent = `Updated ${obUC(r.sku)} — ${nf(pcs)} piece(s) pressed.`;
      return '';
    },
    onDelete: async () => {
      if (PRESS_ASKING) return PRESS_WAIT;
      if (typeof srvOn === 'function' && srvOn('press-edit')) {
        const no = await pressTry(r, () => ({ op: 'delete', id: String(r.id) }), () => ({ ['pt_pressInventory/' + r.id]: null }));
        if (no) return no;
      }
      await ptDelete('pt_pressInventory/' + r.id);
      PTG.press = (PTG.press || []).filter(x => x.id !== r.id);
      renderPpress();
      $('ppMsg').className = 'muted';
      $('ppMsg').textContent = `Deleted a press entry of ${nf(ptNum(r.pieces))} piece(s) of ${obUC(r.sku)}.`;
      return '';
    },
  });
}

/* ---- Cutting Data: edit ---- */
/** [value, label] for the Order ID box: the entry's own order, and the orders of its SKU with room left to cut. */
function cutOrderOptions(r) {
  const out = [['', r.orderNo ? '— pick the order —' : '— no Order ID yet — pick one —']];
  if (r.orderNo) out.push([r.orderNo, r.orderNo + ' (now)']);
  (typeof cutOrdersFor === 'function' ? cutOrdersFor(r.sku) : []).filter(o => o.orderNo !== r.orderNo && o.left > 0)
    .forEach(o => out.push([o.orderNo, `${o.orderNo} — ${nf(o.left)} left to cut of ${nf(o.ordered)}`]));
  return out;
}
/** THE CUT NEVER DROPS BELOW WHAT KARIGARS WERE GIVEN (Ravi, 26 Nov, PPC test: a cutting entry could be lowered or deleted
 *  after its pieces were issued, leaving more issued than cut). Behind the switch lineHold. '' when the order line keeps at
 *  least what is already issued once this entry has `pcs` good pieces (0 = the entry leaves the line), else why not. A line that
 *  issues without a cut (PPC's route straight to job work, a SKU needing no cutting) is not asked, as the issue form allows it. */
function cutBelowIssued(orderNo, sku, exclId, pcs) {
  if (!orderNo || !lineHoldOn()) return '';
  const m = cutSkuOf(sku);
  const jw = typeof flowPlanRouteOf === 'function' && flowPlanRouteOf(orderNo, sku) === 'jobwork';
  if (jw || (m && m.cuttingRequired === false)) return '';
  const issued = obIssueOfCut(orderNo, sku), press = obPressQty(orderNo, sku);
  const cut = Math.max(obCutQty(orderNo, sku, exclId) + pcs, press), was = Math.max(obCutQty(orderNo, sku), press);
  /* A legacy order with no cut on record is issued on its ordered quantity alone, as the issue form allows. A line that was
   * already below (issued before its cut was entered) may still be put right, as long as the change does not lower it further. */
  if (/^LEG-/.test(obUC(orderNo)) && cut <= 0) return '';
  if (cut >= issued || cut >= was) return '';
  return `${obUC(sku)} on ${orderNo}: ${nf(issued)} piece(s) are already issued to karigars, so the cut on this order cannot go down to ${nf(cut)}. `
    + 'Take the issue back in Job Work first, or correct it there.';
}
/** Good pieces of a cutting entry with `pcs` cut: what was rejected after cutting is not cut the karigars can be given. */
const cutGoodOf = (r, pcs) => Math.max(0, pcs - (r.rejected === true ? (parseInt(r.rejPieces, 10) || 0) : 0));
/* THE SERVER CHECK OF A CUTTING EDIT OR DELETE (core/erp-server.js; the Test page only): the server is asked what it would write, just
 * before the page writes. That can take 5 seconds, so another change of the same entry waits, and when the entry or its order's room
 * changed meanwhile, or the window was closed, nothing is saved. `r`: the entry as the window was opened on it, so a second press does not write
 * an old one back. `room`: the page's own order checks, '' = fine. Answers '' to go on, else why not. */
const CUT_ASKING = new Set();
const CUT_WAIT = 'This cutting entry is still being saved. Try again in a few seconds.';
const CUT_MOVED = 'Nothing was saved — the entry changed in the meantime. Close this window, open the entry again and do it once more.';
async function cutTry(r, body, next, room) {
  const id = r.id, held = () => JSON.parse(JSON.stringify((PT.cut || []).find(x => x && x.id === id) || null)), was = held(), shut = jwWindow('pcMsg');
  if (!ptSame(r, was)) return CUT_MOVED;
  CUT_ASKING.add(id);
  try { await srvTry('cutting', body, () => ({ ['pt_cuttingData/' + id]: next }), { ignore: ['editedAt', 'orderSetAt'] }); } finally { CUT_ASKING.delete(id); }
  return shut() || (ptSame(was, held()) ? room() : CUT_MOVED);
}
function cutEdit(id) {
  const r = (PT.cut || []).find(x => x.id === id);
  if (!r) return;
  if (!ptCanEdit()) { $('pcMsg').className = 'err'; $('pcMsg').textContent = PT_NO_EDIT; return; }
  ptOpenDialog({
    title: 'Edit Cutting Entry',
    subtitle: `SKU: ${r.sku || '—'}  ·  ${r.orderNo ? 'Order: ' + r.orderNo : 'no Order ID'}`,
    note: 'Pieces stay capped at what the order still allows, with this entry excluded from its own cap.',
    msg: `${r.articleType || ''} · ${r.articleSubtype || ''} · ${r.color || ''} · ${r.size || ''}`,
    fields: [
      { key: 'sku', label: 'SKU', value: r.sku, readonly: true },
      /* THE ORDER CAN BE PUT RIGHT HERE (Ravi, 24 Oct: the 23 cuttings that went onto LEG-17102026-01 were taken off it —
       * "hum unko unke open order me assign karenge"). The orders of this SKU with room to cut, and the one it is on now. */
      { key: 'orderNo', label: 'Order ID', type: 'select', value: r.orderNo || '', options: cutOrderOptions(r) },
      { key: 'pieces', label: 'Pieces', type: 'number', min: 1, step: 1, value: ptNum(r.pieces) },
      { key: 'fabricWidth', label: 'Fabric', value: r.fabricWidth || '' },
      { key: 'fabricUsed', label: 'Fabric used (m)', type: 'number', step: '0.01', min: 0, value: r.fabricUsed == null ? '' : r.fabricUsed },
      { key: 'fabricWaste', label: 'Waste (m)', type: 'number', step: '0.01', min: 0, value: r.fabricWaste == null ? '' : r.fabricWaste },
      { key: 'fabricWasteWidth', label: 'Waste width (in)', type: 'number', step: '0.25', min: 0, value: r.fabricWasteWidth == null ? '' : r.fabricWasteWidth },
      { key: 'remarks', label: 'Remarks', value: r.remarks || '', span: true },
      { key: 'cutDate', label: 'Cut date', type: 'date', value: ptIsoDate(r.cutDate), admin: true },
    ],
    deleteWhat: `${nf(ptNum(r.pieces))} piece(s) of ${r.sku} cut`
      + (r.orderNo ? ` against ${r.orderNo}` : '') + ` on ${r.cutDate}`,
    onSave: async v => {
      if (!ptCanEdit()) return PT_NO_EDIT;
      if (typeof srvOn === 'function' && CUT_ASKING.has(r.id)) return CUT_WAIT;
      const pcs = parseInt(v.pieces, 10);
      if (!pcs || pcs < 1) return 'Pieces must be at least 1.';
      if (!String(v.fabricWidth || '').trim()) return 'Enter the fabric.';
      const ord = String(v.orderNo == null ? (r.orderNo || '') : v.orderNo).trim();
      if (!ord && r.orderNo) return 'Pick the Order ID these pieces were cut for.';
      if (ord) {
        /* a new order checks its own room; the order it already is on, its room with this entry left out */
        const g = cutGuard(ord, r.sku, pcs, ord === r.orderNo ? r.id : undefined);
        if (g) return g;
      }
      /* the order it is on keeps at least what was issued: with fewer pieces, or with none if the entry moves away */
      const below = cutBelowIssued(r.orderNo, r.sku, r.id, ord === r.orderNo ? cutGoodOf(r, pcs) : 0);
      if (below) return below;
      const date = v.cutDate || ptIsoDate(r.cutDate);
      if (cutMonthFrozen(date)) return `${ptMonthKey(date)} is frozen — cutting entries for that month are locked.`;
      const next = Object.assign({}, r, {
        orderNo: ord, ...(ord !== (r.orderNo || '') ? { orderWas: r.orderNo || '', orderSetBy: ME.email, orderSetAt: new Date().toISOString() } : {}),
        pieces: pcs, fabricWidth: String(v.fabricWidth || '').trim(),
        remarks: String(v.remarks || '').trim(),
        cutDate: v.cutDate ? ptStampFrom(r.cutDate, v.cutDate) : r.cutDate,
        editedBy: ME.email, editedAt: new Date().toISOString(),
      });
      /* THE CLOTH FIGURES, and a box emptied here empties the field rather than leaving the old number:
       * a blank and a nought are different, and so are a blank and "what it used to say". */
      [['fabricUsed', v.fabricUsed], ['fabricWaste', v.fabricWaste], ['fabricWasteWidth', v.fabricWasteWidth]].forEach(([k, raw]) => {
        const txt = String(raw == null ? '' : raw).trim();
        if (txt === '') { delete next[k]; return; }
        const n = mdbNum(txt);
        if (Number.isFinite(n) && n >= 0) next[k] = n;
      });
      delete next._key;
      if (typeof srvOn === 'function' && srvOn('cutting')) {
        const no = await cutTry(r, () => ({ op: 'edit', id: String(r.id), orderNo: ord, pieces: pcs, fabric: String(v.fabricWidth), fabricUsed: v.fabricUsed, fabricWaste: v.fabricWaste,
          fabricWasteWidth: v.fabricWasteWidth, remarks: String(v.remarks || ''), cutDate: v.cutDate ? String(v.cutDate) : '' }), next,
        () => (ord ? cutGuard(ord, r.sku, pcs, ord === r.orderNo ? r.id : undefined) : '') || cutBelowIssued(r.orderNo, r.sku, r.id, ord === r.orderNo ? cutGoodOf(r, pcs) : 0));
        if (no) return no;
      }
      await ptPut('pt_cuttingData/' + r.id, next);
      PT.cut = (PT.cut || []).map(x => (x.id === r.id ? Object.assign({ _key: r.id }, next) : x));
      renderPcut();
      $('pcMsg').className = 'muted';
      $('pcMsg').textContent = `Updated ${obUC(r.sku)} — ${nf(pcs)} piece(s) cut.`;
      return '';
    },
    onDelete: async () => {
      const below = cutBelowIssued(r.orderNo, r.sku, r.id, 0);
      if (below) return 'Not deleted — ' + below;
      if (typeof srvOn === 'function' && CUT_ASKING.has(r.id)) return CUT_WAIT;
      if (typeof srvOn === 'function' && srvOn('cutting')) {
        const no = await cutTry(r, () => ({ op: 'delete', id: String(r.id) }), null, () => cutBelowIssued(r.orderNo, r.sku, r.id, 0));
        if (no) return 'Not deleted — ' + no;
      }
      await ptDelete('pt_cuttingData/' + r.id);
      PT.cut = (PT.cut || []).filter(x => x.id !== r.id);
      renderPcut();
      $('pcMsg').className = 'muted';
      $('pcMsg').textContent = `Deleted a cutting entry of ${nf(ptNum(r.pieces))} piece(s) of ${obUC(r.sku)}.`;
      return '';
    },
  });
}

