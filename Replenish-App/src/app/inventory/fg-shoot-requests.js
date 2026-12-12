/* ================= FINISHED GOODS: PHOTOSHOOT REQUESTS (Ravi, 11 Dec) =================
 * Ravi: photoshoot pieces stay at 0 until somebody asks for them. The photo shoot team (right fgshootreq, "Finished Goods — ask
 * for photoshoot pieces" on the ERP's Access page) asks for pieces of one SKU from its article panel, or of several from the
 * toolbar. The request waits beside the SKU, whose line goes to the top of the stock list, and is counted under To do →
 * Photoshoot requests. Somebody who may enter stock (Can add stock entries, Can edit finished goods, or an admin) opens it and
 * approves it — the pieces are issued to the shoot at once — or rejects it with a reason the asker sees. Receive back returns
 * every piece that went to the shoot; the stock list's Photoshoot column shows the pieces out there until then (In Stock does not
 * count them, they have left the store); back in the store they are shared out again in the usual order (Custom, FBA, Excess).
 *
 * With this switch on, nothing is set aside from stock any more (shootPcs, fg-photoshoot.js; Ravi, 12 Dec: the Photoshoot column
 * is the pieces at the shoot): the automatic allotment, Allot to photoshoot and Issue to photoshoot step aside. The Photoshoot list stays as the cap: a SKU
 * may have at most its cap asked for or at the shoot, and a SKU not on the list cannot be asked for.
 *   pt_fgiSettings/_shootReqs/<id> = { id, sku, pcs, note, by, at, status: pending | approved | rejected,
 *                                      decidedBy, decidedAt, takenBy, issueId, rejectWhy }
 *   Approving writes the shoot ISSUE row (forShoot, shootReq: the request's id). Receive back writes a RECEIVE row
 *   (receivedFrom 'Photo shoot', shootReturnOf: the issue's id) whose id is made from the issue's, so pressing it twice writes once.
 *   Pieces issued to the shoot before this switch came on can be received back the same way.
 *
 * WHEN SOMETHING GOES WRONG:
 *   loud, to the user — a request, a decision or a receive back that cannot be saved (nothing changes); a request above the cap or
 *   for a SKU off the list; approving with too little stock, or when another PC took the pieces first (fg-issue-guard.js); a
 *   request somebody else decided first; pieces already received back.
 *   quiet, with a console line — the switch (storage blocked: off).
 *
 * BEHIND SWITCH shootReq, which needs shootHold on. On by itself on the test website; elsewhere off unless localStorage
 * shootReq = '1' (test website → Ravi's PC → everybody). The way back is '0': the automatic allotment returns. */
const SHR_PATH = 'pt_fgiSettings/_shootReqs';
const SHR_RIGHT = 'fgshootreq';
const SHR_FROM = 'Photo shoot';
const SHR_SAVE_MS = 30 * 1000;
const SHR_REJECTED_DAYS = 30;   // how long a rejected request stays on the list, so the asker sees why
const SHR_DAY_MS = 24 * 60 * 60 * 1000;
const SHR_NO_ASK = 'Only the photo shoot team can ask for photoshoot pieces. Ask an admin to tick "Finished Goods — ask for photoshoot pieces" on the Access page.';

function shrOn() {
  if (typeof shootOn !== 'function' || !shootOn()) return false;
  try { const v = localStorage.getItem('shootReq'); if (v === '1') return true; if (v === '0') return false; }
  catch (e) { console.warn('Photoshoot requests: this browser blocks saved settings, so the switch stays off.'); return false; }
  return shpOnTestSite();
}

const shrCanAsk = () => !spIsVendor() && !!(ME.admin || (ME.tabs || []).includes(SHR_RIGHT));
const shrCanDecide = () => fgiCanEntry();

/* ---- the requests and the pieces at the shoot ---- */
const shrAll = () => Object.values((FGI.set || {})._shootReqs || {}).filter(q => q && q.id);
const shrById = id => shrAll().find(q => q.id === id) || null;
const shrSameSku = (a, b) => shpHoldKey(a) === shpHoldKey(b);
/** A SKU's requests still waiting for a decision, oldest first. None with the switch off. */
function shrPendingOf(sku) {
  if (!shrOn()) return [];
  return shrAll().filter(q => q.status === 'pending' && shrSameSku(q.sku, sku)).sort((a, b) => String(a.at).localeCompare(String(b.at)));
}
/** The pieces a SKU keeps in its Photoshoot column: what is asked for and not yet decided. */
const shrAskedPcs = sku => shrPendingOf(sku).reduce((n, q) => n + fgiNum(q.pcs), 0);
/** For the stock list's order: a SKU with a request waiting comes first. */
const shrAskedFirst = (a, b) => (shrPendingOf(b.sku).length > 0) - (shrPendingOf(a.sku).length > 0);

/** The shoot issues whose pieces have not come back yet, and how many pieces each SKU has out. The stock list asks for every SKU on
 *  every redraw, so the ledger is read once per copy of it (a reload or a new row makes a new array) and not once per SKU. */
let SHR_OUT = { rows: null, list: [], by: new Map() };
function shrOutNow() {
  const rows = FGI.rows || [];
  if (SHR_OUT.rows === rows) return SHR_OUT;
  const back = new Set(rows.filter(r => r && r.txnType === 'RECEIVE' && r.shootReturnOf).map(r => r.shootReturnOf));
  const list = rows.filter(r => r && r.txnType === 'ISSUE' && r.forShoot === true && !back.has(fgiRowId(r)));
  const by = new Map();
  list.forEach(r => by.set(shpHoldKey(r.sku), (by.get(shpHoldKey(r.sku)) || 0) + fgiNum(r.qty)));
  SHR_OUT = { rows, list, by };
  return SHR_OUT;
}
const shrAtShoot = () => shrOutNow().list;
const shrOutPcs = sku => shrOutNow().by.get(shpHoldKey(sku)) || 0;

/* ---- asking ---- */
/** Why this many pieces of a SKU cannot be asked for, or ''. */
function shrAskWhy(sku, pcs) {
  if (!sku || !fgiMaster(sku).sku) return `${sku || 'That SKU'} is not in the Master Database.`;
  if (!(pcs >= 1)) return `${sku}: ${FGIG_PIECES_WHY}`;
  const cap = shootCap(shpHoldKey(sku), shootListNode(), fgiMaster(sku), Date.now());
  if (cap <= 0) return `${sku} is not on the Photoshoot list, so it cannot be asked for. Ask an admin to add it to the list.`;
  const taken = shrAskedPcs(sku) + shrOutPcs(sku), room = Math.max(0, cap - taken);
  if (pcs <= room) return '';
  return `${sku} may have at most ${nf(cap)} piece(s) for the photo shoot. ${nf(taken)} are already asked for or at the shoot, `
    + `so ${nf(room)} more can be asked for, not ${nf(pcs)}.`;
}

/** Save one request per SKU. asks: [{ sku, pcs }] — a SKU written twice is one request for both counts. '' when saved. */
async function shrAskSave(asks, note) {
  if (!shrCanAsk()) return SHR_NO_ASK;
  const bySku = shrMergeAsks(asks);
  if (!bySku.length) return 'Put in at least one SKU and how many pieces.';
  const refused = bySku.map(a => shrAskWhy(a.sku, a.pcs)).find(Boolean);
  if (refused) return refused;
  const at = new Date().toISOString(), said = String(note || '').trim();
  const recs = bySku.map(a => ({ id: fgiNewId('SHR'), sku: a.sku, pcs: a.pcs, note: said, by: ME.email, at, status: 'pending' }));
  try { await ptPatch(Object.fromEntries(recs.map(q => [SHR_PATH + '/' + q.id, q])), { timeoutMs: SHR_SAVE_MS }); }
  catch (e) { console.warn('Photoshoot request: save failed for ' + bySku.map(a => a.sku).join(', ') + ' —', e); return 'The request could not be saved. Nothing was asked for. Try again.'; }
  shrKeep(recs);
  renderFgi();
  shrSay(`${nf(recs.length)} photoshoot request(s) sent: ${recs.map(q => nf(q.pcs) + ' × ' + q.sku).join(', ')}.`);
  return '';
}
function shrMergeAsks(asks) {
  const by = new Map();
  (asks || []).forEach(a => {
    const sku = obUC(a.sku); if (!sku) return;
    const had = by.get(shpHoldKey(sku)) || { sku, pcs: 0 };
    had.pcs += a.pcs;
    by.set(shpHoldKey(sku), had);
  });
  return [...by.values()];
}
/** Keep saved requests on screen without reading the settings again. */
function shrKeep(recs) {
  const next = Object.assign({}, (FGI.set || {})._shootReqs);
  recs.forEach(q => { next[q.id] = q; });
  FGI.set = Object.assign({}, FGI.set, { _shootReqs: next });
}

/* ---- deciding ---- */
/** Approve: the pieces asked for are issued to the shoot at once. takenBy: who takes them. '' when done. */
async function shrApprove(id, takenBy) {
  if (!shrCanDecide()) return FGI_NO_ENTRY;
  const q = shrById(id);
  if (!q || q.status !== 'pending') return 'This request has already been decided. Refresh the screen to see it.';
  const who = String(takenBy || '').trim();
  if (!who) return 'Say who takes the pieces — an issue with nobody on it cannot be traced.';
  const unread = await fgiStockReread(); if (unread) return unread;
  const short = fgiOutCheck(q.sku, fgiNum(q.pcs), 'ISSUE'); if (short) return short;
  const refused = fgaIssueRefusal([{ sku: q.sku, qty: fgiNum(q.pcs), orders: [], shoot: true }]); if (refused) return refused;
  const rec = shrIssueRow(q, who);
  const next = Object.assign({}, q, { status: 'approved', decidedBy: ME.email, decidedAt: rec.createdAt, takenBy: who, issueId: rec._id });
  const claimed = await shrClaim(q, next); if (claimed) return claimed;
  /* The request is claimed in the database, but this screen keeps it waiting until the issue stands: the issue guard judges the
   * Photoshoot column with these pieces still in it. */
  let lost;
  try { lost = await fgigIssue(rec, fgigRowSaves(rec, () => ptPut('pt_fgiLedger/' + rec._id, rec))); }
  catch (e) { console.warn('Photoshoot request ' + q.id + ': the issue of ' + q.sku + ' could not be saved —', e); lost = 'The pieces could not be issued. Nothing was changed.'; }
  if (lost) return lost + await shrUnclaim(q, next);
  FGI.rows = (FGI.rows || []).concat(rec);
  shrKeep([next]);
  renderFgi();
  shrSay(`${nf(rec.qty)} piece(s) of ${q.sku} issued to ${who} for the photo shoot.`);
  return '';
}
function shrIssueRow(q, who) {
  const d = new Date(), out = fgiOutOrderCheck({ sku: q.sku, qty: q.pcs, type: 'ISSUE', order: '__shoot' });
  return { _id: fgiNewId('ISS'), txnType: 'ISSUE', sku: obUC(q.sku), qty: fgiNum(q.pcs), date: shrLedgerDay(d), reason: q.note || 'Photoshoot request',
    ...out.fields, forShoot: true, shootReq: q.id, issuedFor: who, remarks: '', createdAt: d.toISOString(), createdBy: ME.email };
}
const shrLedgerDay = d => [d.getDate(), d.getMonth() + 1].map(n => String(n).padStart(2, '0')).join('/') + '/' + d.getFullYear();

/** Reject, with the reason the asker will see. '' when done. */
async function shrReject(id, why) {
  if (!shrCanDecide()) return FGI_NO_ENTRY;
  const q = shrById(id);
  if (!q || q.status !== 'pending') return 'This request has already been decided. Refresh the screen to see it.';
  const reason = String(why || '').trim();
  if (!reason) return 'Say why the request is rejected — the person who asked will see it.';
  const next = Object.assign({}, q, { status: 'rejected', decidedBy: ME.email, decidedAt: new Date().toISOString(), rejectWhy: reason });
  const claimed = await shrClaim(q, next); if (claimed) return claimed;
  shrKeep([next]);
  renderFgi();
  shrSay(`The photoshoot request for ${q.sku} was rejected.`);
  return '';
}

/** Change a waiting request only if nobody decided it since this screen read it (two approvers, one request). '' when changed. */
async function shrClaim(q, next) {
  let said;
  try { said = await shrCasFresh(SHR_PATH + '/' + q.id, q, next); }
  catch (e) { console.warn('Photoshoot request ' + q.id + ': the decision could not be saved —', e); return 'The decision could not be saved. Nothing was changed. Try again.'; }
  return said ? 'Somebody else decided this request first. Refresh the screen to see what they did.' : '';
}
/** The check-and-write compares the stored record with the one it is given as text, and the database may hand a record back with its
 *  fields in any order (12 Dec: on the test site every approval said "Somebody else decided this first"). So the record is read
 *  again from the database and that copy is what is given; if it no longer says what this screen holds, somebody else decided first. */
async function shrCasFresh(path, seen, next) {
  const fresh = await ptGetFresh(path);
  if (!fresh || !ptSame(fresh, seen)) return 'changed';
  return ptCas(path, fresh, next);
}
/** Put a claimed request back to waiting after its issue failed. '' when back; else what an admin has to do. */
async function shrUnclaim(q, claimed) {
  try { await ptPatch({ [SHR_PATH + '/' + q.id]: q }, { timeoutMs: SHR_SAVE_MS }); return ' The request still waits.'; }
  catch (e) {
    console.warn('Photoshoot request ' + q.id + ': could not be put back to waiting —', e);
    shrKeep([claimed]);
    return ' The request shows as approved but no pieces went out: ask an admin to check it.';
  }
}

/* ---- receiving back ---- */
/** Every piece of one shoot issue comes back into the store. '' when done. */
async function shrReceiveBack(issueId) {
  if (!shrCanDecide()) return FGI_NO_ENTRY;
  const unread = await fgiStockReread(); if (unread) return unread;
  const issue = shrAtShoot().find(r => fgiRowId(r) === issueId);
  if (!issue) return 'These pieces are already back in the store, or the issue was removed. Refresh the screen to see it.';
  const rec = shrReturnRow(issue);
  try { await ptPut('pt_fgiLedger/' + rec._id, rec); }
  catch (e) { console.warn('Photoshoot: receiving back ' + issueId + ' failed —', e); return 'The pieces could not be received back. Nothing was changed. Try again.'; }
  FGI.rows = (FGI.rows || []).concat(rec);
  renderFgi();
  shrSay(`${nf(rec.qty)} piece(s) of ${rec.sku} are back in the store from the photo shoot.`);
  return '';
}
function shrReturnRow(issue) {
  const d = new Date();
  return { _id: 'RCP-' + fgiRowId(issue), txnType: 'RECEIVE', sku: obUC(issue.sku), qty: fgiNum(issue.qty), date: shrLedgerDay(d),
    receivedFrom: SHR_FROM, shootReturnOf: fgiRowId(issue), remarks: 'Back from the photo shoot', createdAt: d.toISOString(), createdBy: ME.email };
}

/* ---- boxes ---- */
const shrSay = (text, bad) => { $('fgMsg').className = bad ? 'err' : 'muted'; $('fgMsg').textContent = text; };
const shrWho = email => String(email || '').split('@')[0];
const shrWhen = at => String(at || '').slice(0, 16).replace('T', ' ');

/** The Photoshoot request box: one SKU (from its article panel), or several pasted as "SKU, pieces" lines (from the toolbar). */
function shrOpenAsk(sku) {
  if (!shrCanAsk()) return shrSay(SHR_NO_ASK, true);
  const one = obUC(sku);
  ptOpenDialog({
    title: 'Photoshoot request',
    note: 'Ask for pieces for the photo shoot. Store staff approve and hand them out; you see here if they say no, and why. '
      + 'A SKU may have at most its Photoshoot list cap asked for or at the shoot.',
    html: one ? '' : '<label style="display:block;margin-bottom:8px">SKUs and pieces, one per line (SKU, a tab or comma, pieces)'
      + '<textarea id="shrText" rows="8" style="width:100%;font-family:ui-monospace,monospace" placeholder="RCNE508\t2"></textarea></label>',
    fields: (one ? [{ key: 'sku', label: 'SKU', value: one, readonly: true }, { key: 'pcs', label: 'Pieces', type: 'number', min: 1, step: 1, value: '1' }] : [])
      .concat([{ key: 'note', label: 'Which shoot (optional)', span: true }]),
    saveLabel: 'Send the request',
    onSave: v => (one ? shrAskSave([{ sku: one, pcs: fgigPieces(v.pcs) }], v.note) : shrAskPasted($('shrText').value, v.note)),
  });
}
/** Lines pasted in the toolbar's box: every one must be read, or nothing is asked for. */
function shrAskPasted(text, note) {
  const lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const asks = lines.map(l => { const [sku, pcs] = l.split(/[\t,;]+/).map(s => s.trim()); return { sku, pcs: fgigPieces(pcs), line: l }; });
  const bad = asks.find(a => !a.sku || /\s/.test(a.sku) || a.pcs < 1);
  if (bad) return `Could not read "${bad.line}". A line is a SKU, a tab or comma, and a whole number of pieces.`;
  return shrAskSave(asks, note);
}

/** The approver's box for one waiting request: Approve hands the pieces out, Reject needs a reason. */
function shrOpenDecide(id) {
  const q = shrById(id);
  if (!q || q.status !== 'pending') return shrSay('This request has already been decided. Refresh the screen to see it.', true);
  if (!shrCanDecide()) return shrSay(FGI_NO_ENTRY, true);
  const cap = shootCap(shpHoldKey(q.sku), shootListNode(), fgiMaster(q.sku), Date.now());
  ptOpenDialog({
    title: 'Photoshoot request · ' + q.sku,
    note: `${shrWho(q.by)} asked for ${nf(q.pcs)} piece(s) on ${shrWhen(q.at)}${q.note ? ' for ' + q.note : ''}. `
      + `In stock now ${nf(Math.max(0, fgiOf(q.sku).current))} · at the shoot already ${nf(shrOutPcs(q.sku))} · photoshoot cap ${nf(cap)}. `
      + 'Approve issues the pieces to the shoot at once. To reject, write why — the person who asked will see it.',
    fields: [{ key: 'who', label: 'Taken by', value: shrWho(q.by) }, { key: 'why', label: 'Reason, only if you reject', span: true }],
    saveLabel: `Approve and hand out ${nf(q.pcs)}`,
    onSave: v => shrApprove(q.id, v.who),
    alt: { label: 'Reject', run: v => shrReject(q.id, v.why) },
  });
}

/** Ask before receiving pieces back: it is stock, so the count is shown first. */
function shrOpenBack(issueId) {
  const issue = shrAtShoot().find(r => fgiRowId(r) === issueId);
  if (!issue) return shrSay('These pieces are already back in the store. Refresh the screen to see it.', true);
  if (!shrCanDecide()) return shrSay(FGI_NO_ENTRY, true);
  ptOpenDialog({
    title: 'Receive back from the photo shoot',
    note: `${nf(fgiNum(issue.qty))} piece(s) of ${obUC(issue.sku)} went to ${issue.issuedFor || 'the shoot'} on ${shrWhen(issue.createdAt)}. `
      + 'All of them come back into the store, and are shared out again: Custom first, then FBA, then Excess.',
    saveLabel: `Receive back ${nf(fgiNum(issue.qty))}`,
    onSave: () => shrReceiveBack(issueId),
  });
}

/* ---- on the screen ---- */
/** A SKU whose last pieces are all at the shoot has none in the store, and still belongs in the list. */
const shrOutAlone = sku => shrOn() && shrOutPcs(sku) > 0;

/** The mark beside a SKU with a request waiting: approvers open it, everybody else reads it. '' when nothing waits. */
function shrSkuTag(sku) {
  const waiting = shrPendingOf(sku);
  if (!waiting.length) return '';
  const pcs = waiting.reduce((n, q) => n + fgiNum(q.pcs), 0), text = `Photoshoot: ${nf(pcs)} asked`;
  const title = waiting.map(q => `${nf(q.pcs)} by ${shrWho(q.by)}${q.note ? ' for ' + q.note : ''}`).join(' · ');
  return shrCanDecide()
    ? ` <button type="button" class="pill pill-low" data-shropen="${esc(waiting[0].id)}" title="${esc(title)} — open it">${text}</button>`
    : ` <span class="pill pill-low" title="${esc(title)}">${text}</span>`;
}

/** The article panel's Photoshoot part: what waits, what is at the shoot, and the request button. '' with the switch off. */
function shrPanelHtml(sku) {
  if (!shrOn()) return '';
  const waiting = shrPendingOf(sku).map(q => `<div>${nf(q.pcs)} asked by ${esc(shrWho(q.by))}${q.note ? ' for ' + esc(q.note) : ''} `
    + (shrCanDecide() ? `<button type="button" class="ghost" data-shropen="${esc(q.id)}">Open</button>` : '<span class="muted">waiting</span>') + '</div>');
  const out = shrAtShoot().filter(r => shrSameSku(r.sku, sku)).map(r => `<div>${nf(fgiNum(r.qty))} at the shoot with ${esc(r.issuedFor || '')} `
    + (shrCanDecide() ? `<button type="button" class="ghost" data-shrback="${esc(fgiRowId(r))}">Receive back</button>` : '') + '</div>');
  const ask = shrCanAsk() ? `<button type="button" class="ghost" data-shrask="${esc(sku)}">Photoshoot request</button>` : '';
  return `<h4>Photoshoot</h4>${waiting.concat(out).join('') || '<div class="muted">Nothing asked for or at the shoot.</div>'}${ask}`;
}

/** To do → Photoshoot requests: waiting first, then pieces at the shoot, then recent rejections. */
function shrRender() {
  const cutoff = Date.now() - SHR_REJECTED_DAYS * SHR_DAY_MS;
  const waiting = shrAll().filter(q => q.status === 'pending').sort((a, b) => String(a.at).localeCompare(String(b.at)));
  const rejected = shrAll().filter(q => q.status === 'rejected' && Date.parse(q.decidedAt) >= cutoff)
    .sort((a, b) => String(b.decidedAt).localeCompare(String(a.decidedAt)));
  const out = shrAtShoot().sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  const decide = shrCanDecide();
  const line = (when, sku, pcs, who, what, status, button) => '<tr>'
    + `<td class="frz">${esc(shrWhen(when))}</td><td style="font-family:ui-monospace,monospace;text-align:left">${esc(obUC(sku))}</td>`
    + ptImgCell(sku) + `<td class="num">${nf(fgiNum(pcs))}</td><td>${esc(who)}</td>`
    + `<td style="text-align:left;white-space:normal;max-width:260px">${esc(what)}</td><td>${status}</td><td>${button}</td></tr>`;
  const rows = waiting.map(q => line(q.at, q.sku, q.pcs, shrWho(q.by), q.note || '', '<span class="pill pill-out">waiting</span>',
    decide ? `<button class="ghost" data-shropen="${esc(q.id)}" style="padding:2px 9px;font-size:12px">Open</button>` : ''))
    .concat(out.map(r => line(r.createdAt, r.sku, r.qty, r.issuedFor || '', r.reason || '', '<span class="pill pill-low">at the shoot</span>',
      decide ? `<button class="ghost" data-shrback="${esc(fgiRowId(r))}" style="padding:2px 9px;font-size:12px">Receive back</button>` : '')))
    .concat(rejected.map(q => line(q.at, q.sku, q.pcs, shrWho(q.by), q.note || '',
      `<span class="pill">rejected</span><div class="muted" style="font-size:11px;white-space:normal">${esc(q.rejectWhy || '')} — ${esc(shrWho(q.decidedBy))}</div>`, '')));
  const head = '<thead><tr>' + ['When', 'SKU', 'Image', 'Pieces', 'Asked by / taken by', 'For', 'Status', '']
    .map((h, i) => `<th${i === 0 ? ' class="frz"' : (i === 3 ? ' class="num"' : '')}>${h}</th>`).join('') + '</tr></thead>';
  $('fgTable').innerHTML = head + '<tbody>' + (rows.join('')
    || '<tr><td colspan="8" class="muted" style="padding:16px">No photoshoot request is waiting and no pieces are at the shoot.</td></tr>') + '</tbody>';
  FGI.shown = waiting.concat(out, rejected);
  shrSay(`${nf(waiting.length)} request(s) waiting · ${nf(out.reduce((n, r) => n + fgiNum(r.qty), 0))} piece(s) at the shoot`
    + ` · rejected requests stay here for ${SHR_REJECTED_DAYS} days`);
  ptImgFill(FGI.shown.map(r => r.sku), false, ptImgPatch);
}

/** On every redraw: the buttons, the list choice and the count follow the switch and the rights. */
function shrSync() {
  const on = shrOn(), opt = $('shrOpt');
  if (opt) { opt.hidden = !on; opt.disabled = !on; }
  if (!on && $('fgView').value === 'shoot') $('fgView').value = 'stock';
  if ($('fgShootReq')) $('fgShootReq').classList.toggle('hide', !(on && shrCanAsk()));
  ['fgShootAllot', 'fgShootIssue'].forEach(id => { if ($(id)) $(id).classList.toggle('hide', on); });
  const n = on && shrCanDecide() ? shrAll().filter(q => q.status === 'pending').length : 0;
  if ($('shrBadge')) { $('shrBadge').textContent = n ? String(n) : ''; $('shrBadge').classList.toggle('hide', !n); }
}

/** A press on a request, a Receive back or a request button, in the list or the article panel. */
function shrClick(e) {
  const hit = attr => { const b = e.target && e.target.closest ? e.target.closest(`[${attr}]`) : null; return b ? b.getAttribute(attr) : null; };
  const open = hit('data-shropen'); if (open) return shrOpenDecide(open);
  const back = hit('data-shrback'); if (back) return shrOpenBack(back);
  const ask = hit('data-shrask'); if (ask) return shrOpenAsk(ask);
}

if ($('fgShootReq')) $('fgShootReq').onclick = () => shrOpenAsk('');
['fgTable', 'fgtPanel'].forEach(id => { if ($(id) && $(id).addEventListener) $(id).addEventListener('click', shrClick); });
