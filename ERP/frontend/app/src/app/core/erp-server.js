/* ================= THE R-ONE SERVER, CHECKED AGAINST THIS PAGE (23 Dec) =================
 *
 * The R-one server can work out many screens and saves by itself. Before any of them is used, its answer is laid beside what this page
 * does today, on real work, and every difference is kept. That is all this file does:
 *
 *   srvRead(name, …)   after a screen has drawn itself: asks the server for the same rows and compares them
 *   srvTry(name, …)    just before a screen saves: asks the server what IT would write (/erp/dry/<name>, always undone there) and
 *                      compares that with what the page is about to write
 *
 * THE PAGE'S OWN WORK IS NEVER CHANGED BY IT. The page draws its own rows and saves its own save, whatever the server says; an error, a
 * slow answer or no answer here is a line in the log. There is no code here that saves through the server.
 *
 * NEVER ON THE LIVE ERP, and nothing can switch it on there. On the Test page every connection compares (with the test server); one
 * browser can switch one off: Change history → "Server check", or localStorage 'srv:<name>' = 'off'. Never for vendors, in UAT mode
 * (the server cannot see changes kept in this browser) or in the test harnesses.
 * THE LIVE SERVER'S ADDRESS IS NOT HERE ON PURPOSE (24 Dec): four of these reads left it without an answer and it restarted. */
const SRV_ADDRESS = Object.freeze({
  test: 'https://erp.ridhiblockprint.info/test-backend',
  pc: 'http://127.0.0.1:8080',
});
/* Every connection, by its server name. A name that is not here is never asked. */
const SRV_READS = Object.freeze({
  'order-lines': 'Order Console', flow: 'Production flow', ppc: 'PPC board', 'quality-control': 'Quality control',
  'sales-orders': 'Sales orders', reserve: 'Reserved stock',
  payouts: 'Payouts', 'payout-lists': 'Payout lists', attendance: 'Attendance', 'production-analysis': 'Production analysis', 'karigar-analysis': 'Karigar analysis',
  'vendor-orders': 'Vendor orders', 'vendor-order-requests': 'Vendor order requests', 'vendor-deliveries': 'Vendor deliveries',
  'printer-allocation': 'Printer allocation', 'rfd-cover': 'RFD fabric cover', 'masters-usage': 'Masters: where used', 'cloth-per-piece': 'Cloth per piece',
  'acc-desk': 'Accessories', 'cutting-issue': 'Cutting', 'fba-dispatch': 'FBA dispatch', 'reports-weekly': 'Weekly reports',
  'customer-orders': 'Customer orders', 'finished-goods': 'Finished goods', 'store-shelf': 'Store shelf (typed part)', 'vendor-pay': 'Vendor rates and payout',
});
const SRV_SAVES = Object.freeze({
  'accept-printer-delivery': 'Accept a printer delivery', 'due-receive': 'Receive what is due', 'approve-sales-order': 'Approve a sales order',
  'approve-vendor-order': 'Approve a vendor order', 'place-vendor-order': 'Place a vendor order', 'freeze-payout': 'Freeze a payout',
  'mark-attendance': 'Mark attendance', 'log-extra-hours': 'Log extra hours', 'edit-extra-hours': 'Edit extra hours',
  'authorise-extra-hours': 'Authorise extra hours', 'decide-printer-rate': 'Decide a printer rate',
  'approve-all-printer-rates': 'Approve all printer rates', 'delete-printer-rate': 'Delete a printer rate',
  'fg-over-review': 'More than ordered: seen', 'fg-release': 'Release held shop stock', 'press-edit': 'Edit a press entry',
  'save-employee': 'Save an employee', 'save-pay-rate': 'Save a pay rate', 'set-advance': 'Set an advance', 'printer-rate-edit': 'Edit printer rates',
  'vendor-master': 'Vendor master', 'sku-codes': 'SKU codes', 'sku-rename': 'Rename a SKU', 'custom-skus': 'Custom SKUs', 'fabric-master': 'Fabric master',
  'master-lists': 'Master lists', recipes: 'Recipes', 'master-database': 'Master Database', 'master-import': 'Import masters', 'asin-consumption': 'Cloth per ASIN',
  'accessory-movement': 'Accessory in or out', 'save-accessory-item': 'Save an accessory', 'import-accessories': 'Import accessories',
  'greige-po': 'Greige order', 'greige-store': 'Greige store', 'greige-cut': 'Greige cutting', 'greige-ledger': 'Greige ledger',
  'fg-transfer-to-store': 'Transfer to store', 'fg-count-transfer': 'Count a transfer', 'fg-opening-stock': 'Opening stock', 'fg-stock-entry': 'Finished goods entry',
  'fg-change': 'Change a stock entry', 'fg-correction': 'Stock correction', 'fg-fba-repeat': 'FBA repeat', 'fg-scan': 'Scan finished goods', 'fg-excel': 'Finished goods from Excel',
  'fg-custom-issue': 'Issue for a website order', 'complete-from-stock': 'Complete from stock', 'report-saves-a': 'Report entries', 'report-saves-b': 'Report entries (2)',
  'fba-list': 'FBA list', 'fba-dispatch': 'FBA dispatch', 'shopify-production': 'Shopify production', 'packing-lists': 'Packing lists',
  'qc-pass': 'QC pass', 'qc-alteration': 'QC alteration', cutting: 'Cutting entry', 'job-work-correction': 'Job work correction', 'issue-job-work': 'Issue job work',
  'issue-custom-job-work': 'Issue custom job work', 'receive-job-work': 'Receive job work', 'edit-job-work': 'Edit job work', 'delete-job-work': 'Delete job work',
  'rfd-challan': 'RFD challan', 'receive-challan': 'Receive a challan', 'ppc-plan': 'PPC plan',
  /* 25 Dec */
  'plan-undo': 'Undo a plan', 'plan-change-printer': 'Change the printer of a planned line', 'plan-challan-correct': 'Correct an RFD challan', 'plan-emb-challan': 'Embroidery challan',
  'challan-record-earlier': 'Record cloth given earlier', 'challan-close-short': 'Close a challan short', 'challan-date-decide': 'Decide a receive date',
  'challan-standing': 'Settle standing cloth', 'challan-printer-move': 'Ask for / refuse a change of printer',
  'flow-fabric-ready': 'Fabric ready', 'flow-acc-reserve': 'Accessories reserved', 'flow-send-back': 'Back to sales', 'flow-cut-done': 'Cut to size: cut done',
  'flow-fg': 'Finished goods from QC', 'printer-reject': 'Printed goods rejected',
  'qc-receive': 'QC accept', 'qc-correct': 'QC correction', 'qc-checked-by': 'QC checked by', 'qc-dept-back': 'QC back from spotting',
  'greige-cut-pieces': 'Greige: cut pieces', 'greige-opening': 'Opening cut stock',
  'close-lines': 'Close or reopen lines', 'delete-requests': 'Deletion requests', 'quantity-changes': 'Quantity changes',
  'vendor-order-edit': 'Change a vendor order', 'vendor-order-request': 'Vendor order request',
  'store-book': 'Store book', 'fg-shoot': 'Photoshoot demand and requests',
  'replen-notes': 'Replenishment: status and hidden SKUs',
  'replen-projection': 'Replenishment: typed projections',
  'replen-po': 'New purchase order',
});
const SRV_READ_MS = 30000, SRV_TRY_MS = 5000, SRV_LOOK_MS = 31000, SRV_PAGE_ROWS = 600, SRV_MAX_PAGES = 10, SRV_KEEP = 200, SRV_REST_MS = 5 * 60 * 1000;
/** Written by whichever side saves, so never the same: not compared. */
const SRV_IGNORE = ['at', 'by', 'ts', 'createdAt', 'createdBy', 'updatedAt', 'updatedBy', 'requestKey', 'requestId', '_key'];
/** Pay, printer rates and vendors' phone and email: the log keeps which field differs, never the figure (it stays in this browser after a sign-out). */
const SRV_QUIET = new Set(['freeze-payout', 'decide-printer-rate', 'approve-all-printer-rates', 'delete-printer-rate',
  'save-employee', 'save-pay-rate', 'set-advance', 'printer-rate-edit', 'payouts', 'payout-lists', 'production-analysis', 'karigar-analysis', 'vendor-master',
  'vendor-pay', 'fabric-master', 'job-work-correction']);
const SRV = { asked: {}, busy: {}, moved: {}, down: 0, downTill: 0 };

/* the live site carries window.__TEST_ERP too, with mode 'live' (shared/erp-data/layer.js): the bare flag says nothing */
const srvIsTest = () => (typeof window !== 'undefined' && !!window.__TEST_ERP && window.__TEST_ERP.mode !== 'live');
/** Where the server is for this page; 'erpBackend' may only pick one of the known addresses, never send a sign-in anywhere else. */
function srvBase() {
  try {
    const own = String(localStorage.getItem('erpBackend') || '').trim().replace(/\/+$/, '');
    if (own && Object.values(SRV_ADDRESS).includes(own)) return own;
  } catch (e) { /* no storage */ }
  return SRV_ADDRESS.test;
}
/** Is this connection compared on this browser? */
function srvOn(name) {
  try {
    if (!Object.prototype.hasOwnProperty.call(SRV_READS, name) && !Object.prototype.hasOwnProperty.call(SRV_SAVES, name)) return false;
    if (typeof AUDIT === 'undefined' || !AUDIT.on) return false;                       // the test harnesses
    if (typeof spIsVendor === 'function' && spIsVendor()) return false;
    if (typeof window !== 'undefined' && window.__UAT && window.__UAT.on) return false;
    return srvIsTest() && localStorage.getItem('srv:' + name) !== 'off';
  } catch (e) { return false; }
}

/** One question to the server. Throws an Error with `kind`: 'none' (no usable answer) or 'refused' (the server's own plain no). */
async function srvPost(path, body, ms) {
  const none = why => Object.assign(new Error(why), { kind: 'none' });
  if (Date.now() < SRV.downTill) throw none('The server did not answer a moment ago; it is asked again in a few minutes.');
  const missed = why => { if (++SRV.down >= 3) { SRV.down = 0; SRV.downTill = Date.now() + SRV_REST_MS; } return none(why); };
  let out = null, status = 0, t = 0;
  const ctl = new AbortController();
  try {
    /* one time limit over everything: the sign-in token, the request and the reading of its answer */
    await Promise.race([(async () => {
      const idToken = auth && auth.currentUser ? await auth.currentUser.getIdToken() : '';
      if (!idToken) throw none('Not signed in.');
      const r = await fetch(srvBase() + path, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(Object.assign({}, body, { idToken })), signal: ctl.signal });
      status = r.status;
      out = await r.json();
    })(), new Promise((res, rej) => { t = setTimeout(() => { rej(none('No answer in ' + Math.round(ms / 1000) + ' s.')); ctl.abort(); }, ms); })]);
  } catch (e) { throw missed(e && e.kind ? e.message : status ? `The server answered ${status}, not data.` : 'The server could not be reached.'); }
  finally { clearTimeout(t); }
  if (status === 404) throw missed('This server does not have it.');
  SRV.down = 0;
  if (!out || out.ok !== true) {
    const text = String((out && out.error) || 'The server gave no reason.').slice(0, 300), code = out && out.code;
    /* only the server's own plain no counts as a refusal: an error inside it, or a figure it was not given, says nothing about its rules */
    if (status !== 200 || (code !== 'refused' && code !== 'not_allowed') || /not switched on|cannot be tried|pieces per pack are not known/.test(text)) throw Object.assign(none(text), { code });
    throw Object.assign(new Error(text), { kind: 'refused' });
  }
  return out;
}

/* ---- comparing ---- */
const srvEmpty = v => v === null || v === undefined || v === '' || (typeof v === 'object' && !Object.keys(v).length);
/** A value with its keys sorted, empty fields and the ignored names left out, so two that mean the same read the same. */
function srvPlain(v, ignore) {
  if (Array.isArray(v)) return v.map(x => { const y = srvPlain(x, ignore); return y === undefined ? null : y; });
  if (v && typeof v === 'object') {
    const o = {};
    Object.keys(v).sort().forEach(k => { if (ignore && ignore.has(k)) return; const y = srvPlain(v[k], ignore); if (!srvEmpty(y)) o[k] = y; });
    return Object.keys(o).length ? o : undefined;
  }
  if (typeof v === 'number' && isFinite(v)) return Math.round(v * 1e6) / 1e6;      // 0.1 + 0.2
  return srvEmpty(v) ? undefined : v;
}
const srvSays = v => { const s = v === undefined ? 'nothing' : JSON.stringify(v); return s.length > 80 ? s.slice(0, 77) + '…' : s; };

/** What two lists of rows disagree on, by key: [text]. `fields`: 'name', or [name, pageRow => value, serverRow => value]. */
function srvRowDiffs(pageRows, serverRows, fields, pageKey, serverKey) {
  const diffs = [], mine = new Map(), theirs = new Map();
  pageRows.forEach(r => mine.set(String(pageKey(r)), r)); serverRows.forEach(r => theirs.set(String(serverKey(r)), r));
  if (mine.size !== pageRows.length || theirs.size !== serverRows.length) diffs.push(`some rows share a key (page ${pageRows.length - mine.size}, server ${serverRows.length - theirs.size}) and were not compared one by one`);
  mine.forEach((m, k) => {
    const s = theirs.get(k);
    if (!s) { diffs.push(`${k}: only on the page`); return; }
    fields.forEach(f => {
      const [name, a, b] = Array.isArray(f) ? f : [f, r => r[f], r => r[f]];
      const x = srvPlain(a(m)), y = srvPlain(b(s));
      if (JSON.stringify(x) !== JSON.stringify(y)) diffs.push(`${k} · ${name}: page ${srvSays(x)} / server ${srvSays(y)}`);
    });
  });
  theirs.forEach((s, k) => { if (!mine.has(k)) diffs.push(`${k}: only on the server`); });
  return diffs;
}

/** Every single value a save writes, by its full path. `whole`: the records written whole, by path. A record under an id made at
 *  the moment of saving (its path matches `ids`) is kept apart, by its content: the two sides can never make the same id. An ignored
 *  name written '/name' is left out on the record itself only, not inside its lists (an order's own number, but not a line's orders).
 *  The paths are kept by record (their first two parts), so a save of a thousand records does not look through all of them each time. */
const srvRec = p => p.split('/', 2).join('/');
function srvLeaves(list, ignore, ids) {
  const leaf = new Map(), made = [], whole = new Set(), byRec = new Map(), off = n => ignore.has(n) || ignore.has('/' + n);
  const under = w => (w.includes('/') ? [...(byRec.get(srvRec(w)) || [])] : [...leaf.keys()]).filter(k => k === w || k.startsWith(w + '/'));
  const walk = (p, v) => {
    if (off(p.slice(p.lastIndexOf('/') + 1))) return;
    if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length) { Object.keys(v).forEach(k => walk(p + '/' + k, v[k])); return; }
    leaf.set(p, srvPlain(v, ignore));
    const r = srvRec(p); if (!byRec.has(r)) byRec.set(r, new Set()); byRec.get(r).add(p);
  };
  list.forEach(c => {
    const p = String(c.p || '').split('/').filter(Boolean).join('/');
    if (!p || /^pt_(sync|syncAudit|audit|trash|dataMeter)(\/|$)/.test(p)) return;   // bookkeeping each side does its own way
    under(p).forEach(k => { leaf.delete(k); byRec.get(srvRec(k)).delete(k); });   // the last write to a place counts
    if (ids && ids.test(p)) {
      const v = c.v && typeof c.v === 'object' && !Array.isArray(c.v) ? Object.fromEntries(Object.entries(c.v).filter(([k]) => !off(k))) : c.v;
      made.push({ at: p.replace(ids, '#'), v: srvPlain(v, ignore) }); return;
    }
    if (c.v && typeof c.v === 'object') whole.add(p);
    walk(p, c.v);
  });
  return { leaf, made, whole, under };
}
/** Two values field by field, into lists too: [text]. */
function srvFieldDiffs(p, a, b) {
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  const box = v => v && typeof v === 'object';
  if (box(a) && box(b) && Array.isArray(a) === Array.isArray(b)) return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap(k => srvFieldDiffs(p + '/' + k, a[k], b[k]));
  return [`${p}: page ${srvSays(a)} / server ${srvSays(b)}`];
}
/** What the page's save and the server's trial disagree on: { diffs, unsure }.
 *  One side may write a record whole where the other writes only its changed fields. Then the whole write also repeats fields nobody
 *  changed, and drops the ones it does not carry. With `before(path)` both are judged: it gives the record as the screen holds it, null
 *  when there was none (a new one repeats and drops nothing), undefined when the screen does not know. Not known is only counted (`unsure`). */
function srvSaveDiffs(pageList, serverList, o) {
  o = o || {};
  const ignore = new Set(SRV_IGNORE.concat(o.ignore || [])), a = srvLeaves(pageList, ignore, o.ids), b = srvLeaves(serverList, ignore, o.ids);
  const diffs = []; let unsure = 0;
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const wholeOver = (p, side) => { for (let i = p.lastIndexOf('/'); i > 0; i = p.lastIndexOf('/', i - 1)) if (side.whole.has(p.slice(0, i))) return p.slice(0, i); return ''; };
  const touches = (side, w) => side.under(w).length > 0;
  const was = w => { if (!o.before) return undefined; try { return o.before(w); } catch (e) { return undefined; } };
  const check = (mine, other, side) => {
    mine.leaf.forEach((v, p) => {
      if (other.leaf.has(p)) { if (side === 'page' && !same(v, other.leaf.get(p))) diffs.push(...srvFieldDiffs(p, v, other.leaf.get(p))); return; }
      const w = wholeOver(p, mine);
      if (v === undefined) { if (!w && !wholeOver(p, other)) diffs.push(`${p}: only the ${side} removes it`); return; }
      if (w && !other.whole.has(w) && touches(other, w)) {               // a whole write beside a write of single fields: new, or just repeated?
        const old = was(w);
        if (old === undefined) { unsure++; return; }
        if (old !== null && same(srvPlain(p.slice(w.length + 1).split('/').reduce((x, k) => (x == null ? undefined : x[k]), old), ignore), v)) return;
      }
      diffs.push(`${p}: only the ${side} writes ${srvSays(v)}`);
    });
    mine.whole.forEach(w => {                                            // what this whole write would wipe out of the record
      if (other.whole.has(w) || !touches(other, w)) return;
      const old = was(w); if (old === undefined) { unsure++; return; } if (!old || typeof old !== 'object') return;   // not known: what it wipes cannot be told
      srvLeaves([{ p: w, v: old }], ignore).leaf.forEach((v, p) => { if (v !== undefined && mine.leaf.get(p) === undefined && !other.leaf.has(p)) diffs.push(`${p}: the ${side} drops ${srvSays(v)}`); });
    });
  };
  check(a, b, 'page'); check(b, a, 'server');
  /* New records: the same ones go out in pairs; when one is left on each side at the same place, they are the same record worked out twice,
   * so the fields that differ are named. */
  const say = m => m.at + ' = ' + JSON.stringify(m.v === undefined ? null : m.v), left = b.made.slice(), mine = [];
  a.made.forEach(m => { const i = left.findIndex(x => say(x) === say(m)); if (i >= 0) left.splice(i, 1); else mine.push(m); });
  mine.forEach(m => {
    const t = left.filter(x => x.at === m.at);
    if (t.length !== 1 || mine.filter(x => x.at === m.at).length !== 1) { diffs.push('new record, only from the page: ' + say(m).slice(0, 200)); return; }
    left.splice(left.indexOf(t[0]), 1);
    diffs.push(...srvFieldDiffs('new record ' + m.at, m.v, t[0].v));
  });
  left.forEach(m => diffs.push('new record, only from the server: ' + say(m).slice(0, 200)));
  return { diffs, unsure };
}

/* ---- the log of what was found, in this browser only ---- */
function srvLog() { try { const l = JSON.parse(localStorage.getItem('srvLog') || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
/** kind: 'same' | 'differs' | 'unsure' (nothing found, but a part could not be judged: not counted as the same) | 'none' (not compared) */
function srvNote(name, kind, text, diffs) {
  if (SRV_QUIET.has(name)) diffs = (diffs || []).map(d => String(d).replace(/(: page |: only the \S+ writes |: the \S+ drops | = ).*$/, m => (/drops/.test(m) ? ': dropped' : ': not the same')));
  const line = { at: new Date().toISOString(), name, kind, text: String(text || '').slice(0, 300), n: (diffs || []).length, first: (diffs || []).slice(0, 5).map(d => String(d).slice(0, 200)) };
  try { const l = srvLog(); l.push(line); localStorage.setItem('srvLog', JSON.stringify(l.slice(-SRV_KEEP))); } catch (e) { /* storage full or off: the console has it */ }
  if (kind === 'differs') console.warn(`[server check] ${name}: ${line.text}`, (diffs || []).slice(0, 50));
  return line;
}

/* ---- the two questions a screen asks ---- */
/** AFTER A SCREEN HAS DRAWN: ask the server for the same rows. Never throws, never waits, changes nothing on the screen.
 *  o = { key    what was asked and when the page's data was read, so a filter, a Refresh or a save asks again
 *        body   the server's question (filters …), without paging
 *        rows   () => the page's rows, all of them (called once, now)     keyOf(row), serverKeyOf(row)     fields (see srvRowDiffs)
 *  The server's copy may be half a minute older than the page's (right after a save it is). So when something differs the server is asked once
 *  more, after its copy has been renewed, and only what differs both times is kept. If the screen has moved on by then, it is not compared.
 *        total  the page's row count        extra(out) → [text]  more to compare (tiles …)        done(line)  called with the result } */
function srvRead(name, o) {
  if (!srvOn(name)) return;
  try {
    const key = JSON.stringify(o.key);
    if (SRV.busy[name]) { SRV.moved[name] = SRV.asked[name] !== key; return; }      // the screen moved on while it is asked: the older question is not judged a second time
    if (SRV.asked[name] === key) return;
    SRV.asked[name] = key; SRV.busy[name] = true; SRV.moved[name] = false;
    const mine = JSON.parse(JSON.stringify(o.rows().map(r => ({ k: String(o.keyOf(r)), v: o.fields.map(f => { const y = srvPlain(Array.isArray(f) ? f[1](r) : r[f]); return y === undefined ? null : y; }) }))));
    const total = o.total == null ? mine.length : o.total;
    (async () => {
      let line;
      try {
        const look = async () => {
          const ask = offset => srvPost('/erp/read/' + name, Object.assign({}, o.body, { offset, limit: SRV_PAGE_ROWS }), SRV_READ_MS);
          const first = await ask(0), rows = first.rows.slice(), want = Math.min(Number(first.total) || 0, SRV_PAGE_ROWS * SRV_MAX_PAGES);
          for (let i = 1; i < SRV_MAX_PAGES && rows.length < want; i++) { const p = await ask(i * SRV_PAGE_ROWS); if (!p.rows.length) break; rows.push(...p.rows); }
          const all = rows.length >= (Number(first.total) || 0), seen = new Set(rows.map(r => String(o.serverKeyOf(r))));
          const fields = o.fields.map((f, i) => Array.isArray(f) ? [f[0], m => m.v[i], f[2]] : [f, m => m.v[i], r => r[f]]);
          const diffs = srvRowDiffs(all ? mine : mine.filter(m => seen.has(m.k)), rows, fields, m => m.k, o.serverKeyOf);
          if (Number(first.total) !== total) diffs.unshift(`rows: page ${total} / server ${first.total}`);
          if (o.extra) diffs.push(...(o.extra(first) || []));
          return { diffs, what: `${rows.length} row(s)${all ? '' : ` of ${first.total}`}${first.stale ? ', the server used an older copy' : ''}` };
        };
        let { diffs, what } = await look();
        if (diffs.length) {
          SRV.busy[name] = false;                                          // the screen may ask something else meanwhile
          await new Promise(res => setTimeout(res, SRV_LOOK_MS));
          if (SRV.asked[name] !== key || SRV.moved[name] || !srvOn(name)) throw new Error('something differed, but the screen changed before a second look');
          SRV.busy[name] = true;
          const again = await look(), both = new Set(again.diffs);
          diffs = diffs.filter(d => both.has(d)); what = again.what + (diffs.length ? ', seen twice' : ', at the second look');
        }
        line = srvNote(name, diffs.length ? 'differs' : 'same', diffs.length ? `${diffs.length} difference(s) in ${what}` : `the same, ${what}`, diffs);
      } catch (e) { line = srvNote(name, 'none', e.message || String(e)); }
      finally { if (SRV.asked[name] === key) SRV.busy[name] = false; }
      if (o.done) { try { o.done(line); } catch (e) { /* the screen is gone */ } }
    })();
  } catch (e) { SRV.busy[name] = false; srvNote(name, 'none', 'the page could not ask: ' + (e.message || e)); }
}

const SRV_GEN = {};
/** A number that goes up when any of a screen's lists was read again, replaced by a save or added to: so the server is asked again then,
 *  and not on every draw. */
function srvGen(name, lists) {
  const now = lists.concat(lists.map(l => (Array.isArray(l) ? l.length : 0))), g = SRV_GEN[name] || (SRV_GEN[name] = { n: 0, was: [] });
  if (now.length !== g.was.length || now.some((x, i) => x !== g.was[i])) { g.n++; g.was = now; }
  return g.n;
}
/** The page's figures (tiles, counts) the server does not agree with: [text]. */
const srvFigures = (what, page, server) => Object.keys(page).filter(k => !(Math.abs((+page[k] || 0) - (+(server || {})[k] || 0)) < 1e-6))
  .map(k => `${what} ${k}: page ${page[k]} / server ${server && server[k] != null ? server[k] : 'nothing'}`);

/** JUST BEFORE A SCREEN SAVES: what would the server write? Call it as
 *      if (srvOn(name)) await srvTry(name, () => body, () => updates, { ids, ignore, before });
 *  right before the page's own ptPatch / ptPut, when every check of the page has passed. It must come BEFORE the write: afterwards the
 *  server would be looking at a record that is already saved. It waits at most SRV_TRY_MS and never throws, so the save always goes on.
 *  updates: { path: value } as ptPatch takes it (null = removed). */
async function srvTry(name, body, updates, o) {
  try {
    if (!srvOn(name)) return;
    const ask = JSON.parse(JSON.stringify(Object.assign({ requestId: 'try-' + auditId() }, body()))), up = JSON.parse(JSON.stringify(updates()));
    const page = Object.keys(up).map(p => ({ p, v: up[p] }));
    const out = await srvPost('/erp/dry/' + name, ask, SRV_TRY_MS);
    if (out.dryRun !== true || !Array.isArray(out.changes)) throw new Error('The answer was not a trial.');
    const d = srvSaveDiffs(page, out.changes, o);
    const left = d.unsure ? ` (${d.unsure} repeated value(s) not judged)` : '';
    srvNote(name, d.diffs.length ? 'differs' : d.unsure ? 'unsure' : 'same', (d.diffs.length ? `${d.diffs.length} difference(s)` : `the same, ${page.length} place(s) written`) + left, d.diffs);
  } catch (e) {
    let text = (e && e.message) || String(e);
    if (SRV_QUIET.has(name)) text = text.replace(/\d[\d,.]*/g, '#');                  // a refusal may name a figure too
    if (e && e.kind === 'refused') srvNote(name, 'differs', 'the page saves it, the server refuses: ' + text, ['server: ' + text]);
    else srvNote(name, 'none', text);
  }
}

/* ---- Change history → "Server check" (admins) ---- */
function srvPanel() {
  const log = srvLog(), rows = [...Object.entries(SRV_READS).map(([k, l]) => [k, l, 'screen']), ...Object.entries(SRV_SAVES).map(([k, l]) => [k, l, 'save'])];
  const when = s => { const d = new Date(s); return isNaN(d) ? '' : d.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); };
  const say = { same: 'Same', differs: 'Differs', unsure: 'Not sure', none: 'Not compared' };
  $('audBody').innerHTML = '<table><thead><tr>' + ['What', 'Kind', 'Check', 'Same', 'Differs', 'Last result', 'When'].map(h => `<th style="text-align:left">${h}</th>`).join('') + '</tr></thead><tbody>'
    + rows.map(([name, label, kind]) => {
      const mine = log.filter(x => x.name === name), last = mine[mine.length - 1];
      return `<tr><td>${esc(label)}</td><td>${kind}</td><td><select data-srv="${esc(name)}" aria-label="Check ${esc(label)}"><option value="off">Off</option><option value="compare"${srvOn(name) ? ' selected' : ''}>Compare</option></select></td>`
        + `<td>${mine.filter(x => x.kind === 'same').length}</td><td>${mine.filter(x => x.kind === 'differs').length}</td>`
        + `<td style="text-align:left;white-space:normal">${last ? `<b>${say[last.kind] || ''}</b> ${esc(last.text)}${(last.first || []).map(d => '<br>' + esc(d)).join('')}` : '<span class="muted">Not compared yet</span>'}</td><td style="white-space:nowrap">${last ? esc(when(last.at)) : ''}</td></tr>`;
    }).join('') + '</tbody></table>'
    + (srvIsTest() ? `<p><button type="button" class="ghost" id="srvCopy">Copy the results</button> <button type="button" class="ghost" id="srvWhere">${srvBase() === SRV_ADDRESS.pc ? 'Use the test server' : 'Use the server on this PC'}</button></p>` : '');
  $('audBody').querySelectorAll('[data-srv]').forEach(s => { s.onchange = () => { try { localStorage.setItem('srv:' + s.getAttribute('data-srv'), s.value); } catch (e) { /* no storage */ } srvPanel(); }; });
  if ($('srvCopy')) $('srvCopy').onclick = async () => { try { await navigator.clipboard.writeText(JSON.stringify(srvLog())); $('srvCopy').textContent = 'Copied'; } catch (e) { $('srvCopy').textContent = 'Could not copy'; } };
  /* between the two known addresses only (srvBase); everything is asked again, from the other server */
  if ($('srvWhere')) $('srvWhere').onclick = () => {
    try { if (srvBase() === SRV_ADDRESS.pc) localStorage.removeItem('erpBackend'); else localStorage.setItem('erpBackend', SRV_ADDRESS.pc); } catch (e) { /* no storage */ }
    SRV.asked = {}; SRV.down = 0; SRV.downTill = 0; srvPanel();
  };
  $('audMsg').className = 'muted';
  $('audMsg').textContent = !srvIsTest() ? 'This check runs on the Test page only. On the live ERP it is off and cannot be switched on.' : 'The R-one server\'s answers beside this page\'s own, as seen in this browser (the last ' + SRV_KEEP + '). The page always uses its own. Server: ' + srvBase();
}
