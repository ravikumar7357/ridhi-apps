/* ================= LISTING · CREATE LISTING — SEND TO AMAZON AS JSON (1 Dec 2026) =================
 * Step 3, under "Check and download": the same rows, sent to Amazon as JSON instead of uploading the spreadsheet (Pricing-API ListingFeed.gs).
 *   • The JSON is built from the very cells the flat file holds (flat-file.js ffCells): every column's field code is the attribute's path
 *     (item_name[marketplace_id=…][language_tag=en_US]#1.value → item_name: [{ value, language_tag, marketplace_id }]). The values go as
 *     the template words them; the BACKEND converts every one with Amazon's Product Type Definitions schema before anything reaches Amazon
 *     ("Not Applicable" → not_applicable, "No" → false, "India" → IN) and stops a row whose value the schema does not allow — Amazon never
 *     gets the label text. The person sees, per row, the exact JSON that is (or would be) sent.
 *   • A row with an ASIN on Partial Update → PATCH (only the filled attributes change); a new row, or a Full Update the person chose → PUT.
 *   • 20 rows or fewer → Amazon's Listings Items API one row at a time; more → one JSON_LISTINGS_FEED (its status and report here).
 *   • ALWAYS "Check with Amazon" first (VALIDATION_PREVIEW — nothing changes), only after Check rows has no error; then "Send N rows" with a
 *     second "Yes — send" naming the rows, the brand, Partial vs Full (the rows must be the ones Amazon checked). A long check that reaches
 *     the backend's time limit goes on from where it stopped. Rows Amazon did not accept: "Resend the N rows" — only those, fixed, checked again.
 *   • The test site never sends: "Would send N rows (test site)" and the JSON of one row.
 *   • "Sent listings": the backend's send log (who, when, rows, Partial / Full, the result per row).
 * Every name starts with jf / JF. */

const JF_ITEMS_MAX = 20;
let JF = { res: null, key: '', busy: '', confirm: false, feed: null, msg: '', only: null, log: null, logBusy: false };
const jfEsc = s => String(s == null ? '' : s).replace(/[<>&"]/g, ch => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[ch]));
const jfTest = () => typeof sqIsTest === 'function' && sqIsTest();

/* ----- a field code → where its value goes in the JSON ----- */
// "purchasable_offer[marketplace_id=X][audience=ALL]#1.our_price#1.schedule#1.value_with_tax" →
// [{ name: 'purchasable_offer', sel: { marketplace_id: 'X', audience: 'ALL' }, idx: 1 }, { name: 'our_price', idx: 1 }, …, { name: 'value_with_tax' }]
function jfSegs(code) {
  const parts = String(code || '').trim().split('.');
  const out = [];
  for (const p of parts) {
    const m = p.match(/^([a-z][a-z0-9_]*)((?:\[[^\]]*\])*)(?:#(\d+))?$/);
    if (!m) return null;
    const sel = {};
    (m[2].match(/\[[^\]]*\]/g) || []).forEach(b => { const kv = b.slice(1, -1).split('='); if (kv.length === 2) sel[kv[0]] = kv[1]; });
    out.push({ name: m[1], sel, idx: m[3] ? Number(m[3]) : 0 });
  }
  return out.length ? out : null;
}
// put one value at its path (arrays for #n, the selectors as fields of the entry they qualify)
const JF_AT = new WeakMap();                       // an array → its entries by selectors + #n
function jfPut(root, segs, value) {
  let node = root;
  segs.forEach((sg, i) => {
    const last = i === segs.length - 1;
    if (sg.idx) {
      const arr = node[sg.name] = Array.isArray(node[sg.name]) ? node[sg.name] : [];
      if (last) { arr[sg.idx - 1] = value; return; }
      // (2 Dec 2026) an entry with selectors is its own entry per selector set: the US offer (audience ALL) and the Business offer (audience
      // B2B, the Business price) are two offers, never one — #n counts among the entries of the same selectors
      if (Object.keys(sg.sel).length) {
        const at = JF_AT.get(arr) || new Map(), k = JSON.stringify(sg.sel) + '#' + sg.idx;
        JF_AT.set(arr, at);
        let e = at.get(k);
        if (!e) { e = Object.assign({}, sg.sel); arr.push(e); at.set(k, e); }
        node = e;
        return;
      }
      arr[sg.idx - 1] = Object.assign(arr[sg.idx - 1] && typeof arr[sg.idx - 1] === 'object' ? arr[sg.idx - 1] : {}, sg.sel);
      node = arr[sg.idx - 1];
    } else {
      if (last) { node[sg.name] = value; return; }
      node[sg.name] = Object.assign(node[sg.name] && typeof node[sg.name] === 'object' ? node[sg.name] : {}, sg.sel);
      node = node[sg.name];
    }
  });
}
const jfCompact = v => (Array.isArray(v) ? v.filter(x => x != null).map(jfCompact) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, jfCompact(x)])) : v);

/* ----- the rows as JSON ----- */
/** One row → { sku, op: patch | put, requirements, replace, attributes }. cells: flat-file.js ffCells (the very cells of the file). */
function jfRow(row, tpl, cells) {
  const attrs = {};
  let idType = '', idValue = '';
  tpl.cols.forEach((col, j) => {
    const v = String(cells[j] == null ? '' : cells[j]).trim();
    if (!v) return;
    const cc = ffConcept(col.name);
    if (/^(sku|pt|action)$/.test(cc.k)) return;                        // the SKU, the product type and the action are the row itself
    if (/^amzn1\./.test(col.name)) { if (cc.k === 'upcType') idType = v; else if (cc.k === 'upc') idValue = v; return; }
    const segs = jfSegs(col.name);
    if (segs) jfPut(attrs, segs, v);
  });
  const patch = !!(row.imp && row.asin && row.action !== 'full');
  const mk = (typeof FF_US !== 'undefined' && FF_US) || 'ATVPDKIKX0DER';
  // the product id (Amazon's newer pair): an ASIN (a new SKU on that ASIN), the GTIN exemption, or a UPC / EAN / GTIN
  if (idType && !patch) {
    if (/^asin$/i.test(idType) && idValue) attrs.merchant_suggested_asin = [{ value: idValue, marketplace_id: mk }];
    else if (/exempt/i.test(idType)) attrs.supplier_declared_has_product_identifier_exemption = [{ value: 'Yes', marketplace_id: mk }];
    else if (idValue) attrs.externally_assigned_product_identifier = [{ type: idType, value: idValue, marketplace_id: mk }];
  }
  // what the flat file says in its column headings and the JSON must say itself: the offer's currency, the stock's channel
  (attrs.purchasable_offer || []).forEach(o => { if (o && !o.currency && (!o.marketplace_id || o.marketplace_id === mk)) o.currency = 'USD'; });
  (attrs.fulfillment_availability || []).forEach(o => { if (o && o.quantity != null && !o.fulfillment_channel_code) o.fulfillment_channel_code = 'DEFAULT'; });
  // a child names its parent AND how it is one (the real template has no column for it: always a variation)
  (attrs.child_parent_sku_relationship || []).forEach(o => { if (o && o.parent_sku && !o.child_relationship_type) o.child_relationship_type = 'variation'; });
  return { sku: row.sku, op: patch ? 'patch' : 'put', requirements: row.parent ? 'LISTING_PRODUCT_ONLY' : 'LISTING', replace: !!(row.imp && row.asin && row.action === 'full'), attributes: jfCompact(attrs) };
}
/** Every row of step 3 → { productType, rows, way: items | feed, error }. */
function jfBuild() {
  const tpl = FF.tpl[ffPt()];
  if (!tpl) return { error: "Upload Amazon's template first (step 1)." };
  // the older templates (item_sku, color_name …) do not name Amazon's attributes: only the newer ones' field codes are the JSON's paths
  if (!tpl.cols.some(c => /#\d/.test(c.name))) return { error: "Sending needs Amazon's newer template (field codes like item_name[…]#1.value) — this one can only be downloaded." };
  const rows = ffRows();
  if (!rows.length) return { error: 'No rows yet.' };
  const plain = ffAttrPlain(), parentSku = typeof ffParentOf === 'function' ? ffParentOf(rows) : rows[0] && rows[0].parent ? rows[0].sku : '';
  let out = rows.map(r => jfRow(r, tpl, ffCells(r, tpl, plain, parentSku))).filter(r => Object.keys(r.attributes).length);
  if (JF.only && JF.only.size) out = out.filter(r => JF.only.has(r.sku));                 // a resend: only the rows Amazon did not accept
  return { productType: String(tpl.pt || ffPt()).toUpperCase(), rows: out, way: out.length > JF_ITEMS_MAX ? 'feed' : 'items' };
}
const jfKeyOf = b => JSON.stringify([CL.brand, b.productType, b.rows]);

/* ----- check, send, status ----- */
async function jfSend(apply) {
  JF.msg = '';
  if (jfTest()) { JF.msg = 'Test site — nothing is sent to Amazon from here.'; return jfRedraw(); }
  const chk = typeof ffCheckFresh === 'function' && ffCheckFresh() ? FF.checked : ffCheck();
  if (chk.errs.length) { JF.msg = `Check rows found ${chk.errs.length} error${chk.errs.length === 1 ? '' : 's'} — fix them first.`; return jfRedraw(); }
  const b = jfBuild();
  if (b.error) { JF.msg = b.error; return jfRedraw(); }
  const key = jfKeyOf(b);
  if (apply && !(JF.res && JF.res.previewOnly && JF.res.ok && JF.key === key)) { JF.confirm = false; JF.msg = 'The rows changed since Amazon checked them — Check with Amazon again.'; return jfRedraw(); }
  JF.busy = apply ? 'send' : 'check'; JF.confirm = false;
  jfRedraw();
  let r;
  const by = (typeof ME !== 'undefined' && ME && ME.email) || '';
  try {
    r = await imPost({ lfeed: 'send', brand: CL.brand, productType: b.productType, rows: b.rows, apply: !!apply, by });
    // a check that reached the backend's time limit: on from that row (nothing has been sent), the answers joined
    for (let guard = 0; r && r.resume && !apply && guard < 20; guard++) {
      const more = await imPost({ lfeed: 'send', brand: CL.brand, productType: b.productType, rows: b.rows, apply: false, from: r.resume, by });
      r = Object.assign({}, more, { rows: (r.rows || []).concat((more && more.rows) || []), ok: !!(r.ok && more && more.ok) });
    }
  } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
  JF.busy = '';
  JF.res = r || { ok: false, error: 'No answer.' };
  JF.key = key;
  if (r && r.feedId) JF.feed = { id: r.feedId, at: Date.now(), status: 'SUBMITTED', skus: (r.rows || []).map(x => x.sku), report: null };
  if (r && r.sent) JF.msg = r.feedId ? `Sent as one JSON_LISTINGS_FEED (${(r.rows || []).length} rows) — feed ${r.feedId}. Amazon is processing it.` : r.ok ? `Sent — Amazon accepted all ${(r.rows || []).length} rows.` : (r.error || 'Not every row was accepted.');
  return jfRedraw();
}
async function jfStatus() {
  if (!JF.feed || jfTest()) return null;
  JF.busy = 'status'; jfRedraw();
  let r;
  try { r = await baCall({ lfeed: 'status', brand: CL.brand, feedId: JF.feed.id }); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
  JF.busy = '';
  if (r && r.ok) Object.assign(JF.feed, { status: r.status, done: r.done, report: r.done ? { summary: r.summary || {}, issues: r.issues || [] } : null, error: r.error || '' });
  else JF.feed.error = (r && r.error) || 'No answer.';
  return jfRedraw();
}
function jfRedraw() { return typeof ffRedraw === 'function' ? ffRedraw() : null; }

/* ----- the card ----- */
function jfHtml() {
  const b = jfBuild();
  const chk = FF.checked && typeof ffCheckFresh === 'function' && ffCheckFresh() ? FF.checked : null;
  const head = '<div class="cn-sh">Send to Amazon <span class="muted" style="font-weight:400">as JSON — no spreadsheet to upload; Amazon checks every row first</span></div>';
  if (b.error) return `<div class="cn-step jf" id="jfBox">${head}<div class="muted" style="font-size:12px">${jfEsc(b.error)}</div></div>`;
  const n = b.rows.length, np = b.rows.filter(r => r.op === 'patch').length;
  const fresh = JF.res && JF.key === jfKeyOf(b);
  const canCheck = !jfTest() && chk && !chk.errs.length && !JF.busy;
  const checkedOk = fresh && JF.res.previewOnly && JF.res.ok;
  const how = `${n} row${n === 1 ? '' : 's'} → ${b.way === 'feed' ? 'one JSON_LISTINGS_FEED (more than 20 rows)' : "Amazon's Listings API, one row at a time (20 or fewer)"} · ${np} Partial update (PATCH — only the filled columns change) · ${n - np} new or Full update (PUT)`;
  const one = b.rows.find(r => r.requirements !== 'LISTING_PRODUCT_ONLY') || b.rows[0];
  const btns = jfTest() ? `<div class="cw-warn" data-jf-test>Would send ${n} row${n === 1 ? '' : 's'} (test site) — nothing is sent to Amazon from here.</div>`
      + (one ? `<details class="jf-json" open><summary>The JSON of one row (${jfEsc(one.sku)} · ${one.op === 'patch' ? 'PATCH' : 'PUT'}) — the backend turns the words into Amazon's values first</summary><pre>${jfEsc(JSON.stringify({ sku: one.sku, productType: b.productType, op: one.op, requirements: one.requirements, attributes: one.attributes }, null, 1))}</pre></details>` : '')
    : `<div class="cn-row"><button type="button" class="${canCheck && !checkedOk ? 'sp-main' : 'ghost im-b'}" data-jf="check" style="width:auto;padding:4px 14px"${canCheck ? '' : ' disabled'}${chk ? '' : ' title="Check rows first"'}>${JF.busy === 'check' ? 'Amazon is checking…' : 'Check with Amazon (nothing changes)'}</button>`
      + (checkedOk && !JF.confirm ? `<button type="button" class="sp-main" data-jf="ask" style="width:auto;padding:4px 14px"${JF.busy ? ' disabled' : ''}>Send ${n} row${n === 1 ? '' : 's'} to Amazon</button>` : '')
      + (checkedOk && JF.confirm ? `<span class="jf-confirm" data-jf-confirm><b>Send ${n} row${n === 1 ? '' : 's'} to Amazon now?</b> Brand ${jfEsc(CL.brandName || CL.brand)} · ${np} Partial update (only the filled columns change) · ${n - np} new or Full update (the whole listing). <button type="button" class="sp-main" data-jf="send" style="width:auto;padding:4px 14px">${JF.busy === 'send' ? 'Sending…' : `Yes — send ${n}`}</button><button type="button" class="ghost im-b" data-jf="cancel">Cancel</button></span>` : '')
      + (!chk ? '<span class="muted">Check rows first</span>' : chk.errs.length ? '<span class="err">Fix the errors of Check rows first</span>' : '') + '</div>';
  const res = fresh ? jfResHtml(JF.res) : JF.res ? '<div class="muted" style="font-size:12px">The rows changed since Amazon checked them — check again.</div>' : '';
  const only = JF.only && JF.only.size ? `<div class="cw-warn" data-jf-only>Only the ${JF.only.size} row${JF.only.size === 1 ? '' : 's'} Amazon did not accept (${jfEsc([...JF.only].slice(0, 6).join(', '))}${JF.only.size > 6 ? ' …' : ''}) — fix them above, then Check with Amazon and Send. <button type="button" class="ghost im-b" data-jf="all">All rows again</button></div>` : '';
  return `<div class="cn-step jf" id="jfBox">${head}<div class="cn-help muted">${jfEsc(how)}</div>${only}${btns}`
    + (JF.msg ? `<div class="${/^Sent —/.test(JF.msg) ? 'cw-found' : 'cw-warn'}" data-jf-msg>${jfEsc(JF.msg)}</div>` : '') + res + jfFeedHtml() + jfLogHtml() + '</div>';
}
function jfResHtml(r) {
  if (!r) return '';
  const rows = r.rows || [];
  const head = r.sent ? (r.feedId ? '' : `<div class="${r.ok ? 'cw-found' : 'cw-warn'}">${r.ok ? '✓ Amazon accepted every row.' : jfEsc(r.error || '')}</div>`)
    : r.previewOnly ? `<div class="${r.ok ? 'cw-found' : 'cw-warn'}" data-jf-check>${r.ok ? `✓ Amazon's check: every row would be accepted (${rows.length}). Nothing has changed yet.` : jfEsc(r.error || 'Amazon would not accept every row.')}</div>`
      : `<div class="cw-warn">${jfEsc(r.error || 'No answer.')}</div>`;
  const line = x => {
    const msgs = (x.problems || []).map(p => ['err', p]).concat(x.error ? [['err', x.error]] : [], (x.issues || []).map(i => [i.severity === 'ERROR' ? 'err' : 'ff-warn', i.message]), x.sent && x.sent.error ? [['err', x.sent.error]] : [], ((x.sent && x.sent.sentIssues) || []).map(i => [i.severity === 'ERROR' ? 'err' : 'ff-warn', i.message]));
    const st = x.sent ? (x.sent.ok ? '✓ ' + (x.sent.sentStatus || 'ACCEPTED') : '✕ ' + (x.sent.sentStatus || 'not sent')) : x.ok ? '✓' : '✕';
    return `<li><b class="${x.ok && (!x.sent || x.sent.ok) ? 'ff-ok' : 'err'}">${jfEsc(st)}</b> <span class="ui-mono">${jfEsc(x.sku)}</span> <span class="muted">${x.op === 'patch' ? 'PATCH' : 'PUT'}${x.status ? ' · ' + jfEsc(x.status) : ''}</span>`
      + (msgs.length ? `<ul class="jf-msgs">${msgs.slice(0, 6).map(([c, m]) => `<li class="${c}">${jfEsc(m)}</li>`).join('')}</ul>` : '')
      + (x.json ? `<details class="jf-json"><summary>The JSON ${r.sent ? 'sent' : 'Amazon checked'}</summary><pre>${jfEsc(JSON.stringify(x.json, null, 1))}</pre></details>` : '') + '</li>';
  };
  const failed = r.sent ? rows.filter(x => x.sent && !x.sent.ok).map(x => x.sku) : [];
  const again = failed.length ? `<div class="cn-row"><button type="button" class="sp-main" data-jf="resend" data-jf-skus="${jfEsc(failed.join(','))}" style="width:auto;padding:4px 14px">Fix and resend the ${failed.length} row${failed.length === 1 ? '' : 's'} Amazon did not accept</button></div>` : '';
  return head + (rows.length ? `<ul class="ff-list jf-rows">${rows.map(line).join('')}</ul>` : '') + again;
}
function jfFeedHtml() {
  const f = JF.feed;
  if (!f) return '';
  const rep = f.report;
  const sum = rep ? Object.entries(rep.summary || {}).map(([k, v]) => `${k} ${v}`).join(' · ') : '';
  const issues = rep ? rep.issues.slice(0, 40).map(i => `<li class="${i.severity === 'ERROR' ? 'err' : 'ff-warn'}"><span class="ui-mono">${jfEsc(f.skus[(i.messageId || 0) - 1] || '#' + i.messageId)}</span> ${jfEsc(i.message)}</li>`).join('') : '';
  return `<div class="jf-feed" data-jf-feed><b>Feed ${jfEsc(f.id)}</b> — ${jfEsc(f.status)}${f.done ? '' : ' (Amazon is processing it)'} <button type="button" class="ghost im-b" data-jf="status"${JF.busy ? ' disabled' : ''}>${JF.busy === 'status' ? 'Reading…' : 'Check status'}</button>`
    + (f.error ? `<div class="err">${jfEsc(f.error)}</div>` : '') + (sum ? `<div class="muted">${jfEsc(sum)}</div>` : '') + (issues ? `<ul class="jf-msgs">${issues}</ul>` : '') + '</div>';
}
/* ----- "Sent listings": the backend's send log (Pricing-API ListingFeed.gs, its "Sent" sheet) ----- */
async function jfLogLoad() {
  JF.logBusy = true; jfRedraw();
  let r;
  try { r = await baCall({ lfeed: 'log', brand: CL.brand }); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
  JF.logBusy = false;
  JF.log = r && r.ok ? { rows: r.rows || [], at: Date.now() } : { rows: [], error: (r && r.error) || 'The log could not be read (the backend is not updated yet?).' };
  return jfRedraw();
}
function jfLogHtml() {
  const L = JF.log;
  const when = s => { const d = new Date(s); return isNaN(d) ? s : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };
  const row = x => `<li><b>${jfEsc(when(x.at))}</b> · ${jfEsc(String(x.by).split('@')[0] || '—')} · ${jfEsc(x.brand)} ${jfEsc(x.pt)} · ${x.n} row${x.n === 1 ? '' : 's'} (${x.partial} Partial, ${x.full} Full / new) · ${jfEsc(x.way === 'feed' ? 'one feed' : x.way === 'items' ? 'one by one' : x.way)}`
    + ` — <span class="${/^ACCEPTED|DONE/.test(x.result) ? 'ff-ok' : /NOT SENT|FATAL|of/.test(x.result) ? 'err' : 'muted'}">${jfEsc(x.result)}</span>${x.feedId ? ` · feed ${jfEsc(x.feedId)}` : ''}`
    + ((x.each || []).length ? `<ul class="jf-msgs">${x.each.slice(0, 30).map(e => `<li class="${e.ok === false ? 'err' : ''}"><span class="ui-mono">${jfEsc(e.sku)}</span> ${e.op === 'patch' ? 'Partial' : 'Full / new'}${e.status ? ' · ' + jfEsc(e.status) : ''}${e.msg ? ' — ' + jfEsc(e.msg) : ''}</li>`).join('')}</ul>` : '') + '</li>';
  return `<details class="jf-log" data-jf-log${L ? ' open' : ''}><summary>Sent listings — who sent what, when, and Amazon's answer</summary>`
    + (L ? (L.error ? `<div class="cw-warn">${jfEsc(L.error)}</div>` : L.rows.length ? `<ul class="ff-list">${L.rows.slice(0, 40).map(row).join('')}</ul>` : '<div class="muted">Nothing sent yet.</div>') : '')
    + `<button type="button" class="ghost im-b" data-jf="log"${JF.logBusy ? ' disabled' : ''}>${JF.logBusy ? 'Reading…' : L ? 'Read again' : 'Show the log'}</button></details>`;
}
function jfClick(el) {
  const a = el.dataset.jf;
  if (a === 'check') return jfSend(false);
  if (a === 'ask') { JF.confirm = true; return jfRedraw(); }
  if (a === 'cancel') { JF.confirm = false; return jfRedraw(); }
  if (a === 'send') return jfSend(true);
  if (a === 'status') return jfStatus();
  if (a === 'resend') { JF.only = new Set(String(el.dataset.jfSkus || '').split(',').filter(Boolean)); JF.res = null; JF.confirm = false; JF.msg = ''; return jfRedraw(); }
  if (a === 'all') { JF.only = null; JF.res = null; JF.confirm = false; JF.msg = ''; return jfRedraw(); }
  if (a === 'log') return jfLogLoad();
  return null;
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('click', e => { const el = e.target && e.target.closest ? e.target.closest('[data-jf]') : null; if (el && !el.disabled) jfClick(el); });
}
