/* ================= REIMBURSEMENT · WHERE THE DATA COMES FROM: rbLoad, the uploads, the unit costs (24 Nov 2026) =================
 * rbLoad() is the ONLY way the module gets its data. No made-up numbers by default; in this order:
 *   1. the backend caches reimbPaid / reimbLedger / reimbInbound, through the same ?cache= call every Ads screen uses (baCall),
 *      once the backend team writes them (their shapes: THE DATA CONTRACT in reimb-core.js);
 *   2. for a report the backend does not give yet, the reports a person uploaded (Upload Amazon reports, on the page);
 *   3. nothing: source 'none', and the page shows "Connect Amazon's data" with the upload buttons instead of empty boxes.
 * The sample (reimb-sample.js) only with ?sample=1 in the address or "Demo data" pressed (RBX.demo) — always with the yellow
 * banner; uploads are refused then, and the case records stay in this browser (reimbCasesSample).
 * INBOUND SHORTAGES need the units SHIPPED per shipment: the backend's reimbInbound, else the SHIPMENT CONTENTS a person
 * uploads (1 Dec 2026: Seller Central's shipment contents export, or any CSV with its columns — rbParseInbound below; one row
 * per shipment and SKU, grouped into shipments by rbInboundShipments). RECEIVED: the file's own count; without one, the
 * uploaded ledger's Receipts for that shipment and FNSKU (rbItems); with both, the LARGER (rbInboundRecv: Amazon may have
 * received more since the export — "found later"), so every page judges the same shortage. LOST AND DAMAGED need both the
 * ledger and the Reimbursements report of the brand (have.ledgerBrands / payoutBrands): without the payouts Sellora cannot
 * tell what Amazon already paid.
 *
 * THE UPLOADS are kept in Firestore reimbData/{brand}_{report}_{n}, chunked like the Deal Calendar's import: chunk 0 also holds
 * how many there are (of), when (uploadedAt) and who uploaded it (trail, PPC History's step). An upload REPLACES the rows it
 * shares a key with (rbMerge in reimb-core.js), never adds them twice. Until the rule is deployed (firestore.rules reimbData) a
 * read is refused, and the uploads are kept in this browser (IndexedDB) — the page says so in the same note as the review list.
 * UNIT COSTS come from Profit & Margin (audit/costs) and only for an account that may read it (the Profit & Margin right, or
 * Audit); that cost is the LANDED cost, so every value from it shows as "≈ landed". Without the right: units, no $.
 * Main functions: rbLoad, rbUploadsLoad, rbUploadSave, rbCostsLoad, rbKnownBrands, rbDataNote, rbParseInbound,
 * rbInboundShipments, rbInboundRecv. */

const RB_CHUNK = 1500;          // rows per reimbData document (a row is a few hundred bytes: well inside Firestore's 1 MB)
const RB_IDB = { name: 'selloraReimb', store: 'uploads' };
// The uploads: key 'SP_payouts' → { key, brand, report, rows, uploadedAt, of, trail, meta }; where they are kept ('fs' the
// shared copy, 'local' this browser until the rule is deployed, 'mem' this visit only when the browser refuses too).
// demo: the "Demo data" button on the Reimbursement pages (rbDemoSet, reimb-overview.js) — the sample, this visit only.
const RBX = { uploads: {}, where: '', err: '', demo: false };
// The sample: ?sample=1 in the address, or "Demo data" pressed (never remembered: a reload starts on real data).
const rbSampleAsked = () => { if (RBX.demo) return true; try { return /[?&]sample=1(&|$)/.test(location.search || ''); } catch (e) { return false; } };

async function rbLoad() {
  if (rbSampleAsked()) return rbSampleData();
  const out = { sample: false, source: 'none', asOf: '', inbound: [], payouts: [], ledger: [], costs: {}, costNote: '',
    have: { inbound: false, payouts: false, ledger: false }, from: {} };
  // --- 1. the backend caches (a cache not written yet answers "nothing cached": skipped, not an error) ---
  const grab = async n => { try { const r = await baCall({ cache: n }); return (r && r.data && r.data.d) ? r.data : null; } catch (e) { return null; } };
  const rowsOf = c => Object.keys(c.d).flatMap(b => (Array.isArray(c.d[b]) ? c.d[b] : (c.d[b] && c.d[b].rows) || []).map(x => Object.assign({ brand: b }, x)));
  const [paid, ledger, inbound] = await Promise.all(['reimbPaid', 'reimbLedger', 'reimbInbound'].map(grab));
  [[paid, 'payouts'], [ledger, 'ledger'], [inbound, 'inbound']].forEach(([c, k]) => {
    if (!c) return;
    out[k] = rowsOf(c);
    out.have[k] = true;
    out.from[k] = 'backend ' + (c.at || '');
  });
  // --- 2. the uploads, for the reports the backend did not give ---
  await rbUploadsLoad();
  ['payouts', 'ledger'].forEach(k => {
    if (out.have[k]) return;
    const ups = Object.values(RBX.uploads).filter(u => u.report === k);
    if (!ups.length) return;
    out[k] = ups.flatMap(u => u.rows || []);
    out.have[k] = true;
    out.from[k] = 'upload';
    if (k === 'ledger') out.have.ledgerBrands = ups.map(u => u.brand);   // a reversal, lost or damaged item of a brand with no ledger is not judged
    if (k === 'payouts') out.have.payoutBrands = ups.map(u => u.brand);  // nor a lost or damaged one without its payouts (what Amazon already paid)
  });
  // The shipment contents, when the backend gave none: one row per shipment and SKU, grouped into shipments.
  if (!out.have.inbound) {
    const ups = Object.values(RBX.uploads).filter(u => u.report === 'inbound');
    if (ups.length) {
      out.inbound = rbInboundShipments(ups.flatMap(u => u.rows || []));
      out.have.inbound = true;
      out.from.inbound = 'upload';
      out.have.inboundBrands = ups.map(u => u.brand);
    }
  }
  // Received: the larger of the shipment data's count and the ledger's Receipts (every page then judges the same shortage).
  if (out.inbound.length) out.inbound = rbInboundRecv(out.inbound, out.ledger);
  out.source = Object.values(out.from).some(v => /^backend/.test(v)) ? 'backend' : Object.keys(out.from).length ? 'upload' : 'none';
  // The data's day: the newest row of what was read.
  const last = [].concat(out.payouts.map(p => p.date), out.ledger.map(l => l.date), out.inbound.map(x => x.closedAt || x.createdAt))
    .filter(Boolean).map(d => String(d).slice(0, 10)).sort().pop();
  out.asOf = last || '';
  await rbCostsLoad(out);
  return out;
}

/* ---------- unit costs: Profit & Margin's, only with its right ---------- */
async function rbCostsLoad(out) {
  const me = (typeof ME !== 'undefined' && ME) || { tabs: [] };
  if (!(me.admin || (me.tabs || []).includes('profit') || (me.tabs || []).includes('audit'))) { out.costNote = 'Costs need the Profit & Margin right'; return; }
  try { if (typeof loadCosts === 'function') await loadCosts(); } catch (e) { /* read as none below */ }
  const c = (typeof COST !== 'undefined' && COST) || {};
  // Profit & Margin's cost is the landed cost: never a sourcing cost (Underpaid needs that; nobody has entered it yet).
  Object.keys(c).forEach(a => { const v = Number(c[a] && c[a].c); if (v > 0) out.costs[a] = { sourcing: null, landed: v }; });
  if (!Object.keys(out.costs).length) out.costNote = 'No unit costs in Profit & Margin yet';
}

/* ---------- the uploads ---------- */
// This browser's copy (IndexedDB): op 'all' → every upload, 'put' → one. Rejects when the browser refuses.
function rbIdb(op, val) {
  return new Promise((res, rej) => {
    try {
      const rq = indexedDB.open(RB_IDB.name, 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore(RB_IDB.store, { keyPath: 'key' });
      rq.onerror = () => rej(rq.error);
      rq.onsuccess = () => {
        const d = rq.result, tx = d.transaction(RB_IDB.store, op === 'all' ? 'readonly' : 'readwrite'), st = tx.objectStore(RB_IDB.store);
        const r = op === 'all' ? st.getAll() : st.put(val);
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
        tx.oncomplete = () => d.close();
      };
    } catch (e) { rej(e); }
  });
}
// Every upload: the shared copy (each report's chunks of its newest upload, in order), else this browser's.
async function rbUploadsLoad() {
  const mem = RBX.where === 'mem' ? RBX.uploads : {};   // kept for this visit only: not lost when the page reads again
  RBX.uploads = {};
  try {
    const s = await getDocs(collection(db, 'reimbData'));
    const by = {};
    s.docs.forEach(d => { const v = d.data() || {}; const k = v.brand + '_' + v.report; (by[k] = by[k] || []).push(v); });
    Object.keys(by).forEach(k => {
      const head = by[k].find(p => p.n === 0);
      if (!head) return;
      const parts = by[k].filter(p => p.uploadedAt === head.uploadedAt && p.n < head.of).sort((a, z) => a.n - z.n);
      if (parts.length !== head.of) return;   // an upload still being written, or broken off: the page reads the last whole one next time
      RBX.uploads[k] = { key: k, brand: head.brand, report: head.report, uploadedAt: head.uploadedAt, of: head.of, trail: head.trail || [], meta: head.meta || {},
        rows: parts.flatMap(p => p.rows || []) };
    });
    RBX.where = 'fs';
    RBX.err = '';
  } catch (e) {
    RBX.err = String((e && (e.code || e.message)) || e);
    try {
      (await rbIdb('all') || []).forEach(v => { RBX.uploads[v.key] = v; });
      RBX.where = 'local';
    } catch (x) { RBX.where = 'mem'; RBX.uploads = mem; }
  }
}
// Save one report of one brand (its rows already merged with what was kept): the chunks, then any chunk left over from a
// longer upload is removed. One trail step per upload (who, which device, when, how many rows).
async function rbUploadSave(brand, report, rows, meta) {
  if (rbSampleAsked()) throw new Error('demo data is on: uploads are off — Back to real data first');   // never into the shared copy
  await ppchNeedPerson();
  const key = brand + '_' + report, prev = RBX.uploads[key], at = Date.now();
  const trail = ((prev && prev.trail) || []).concat(ppchEvent('uploaded', { report, rows: rows.length })).slice(-30);
  const of = Math.max(1, Math.ceil(rows.length / RB_CHUNK));
  const clean = JSON.parse(JSON.stringify(rows));
  const rec = { key, brand, report, uploadedAt: at, of, trail, meta: meta || {}, rows: clean };
  if (RBX.where === 'fs') {
    for (let i = 0; i < of; i++) {
      await setDoc(doc(db, 'reimbData', `${key}_${i}`), Object.assign({ brand, report, n: i, of, uploadedAt: at, rows: clean.slice(i * RB_CHUNK, (i + 1) * RB_CHUNK) },
        i === 0 ? { trail, meta: rec.meta } : {}));
    }
    for (let i = of; i < ((prev && prev.of) || 0); i++) { try { await deleteDoc(doc(db, 'reimbData', `${key}_${i}`)); } catch (e) { /* read past: chunk 0 says how many */ } }
  } else if (RBX.where === 'local') await rbIdb('put', rec);
  RBX.uploads[key] = rec;
  return rec;
}
// What Sellora already knows of the brands — the other brand's uploads, the ad groups, Product Performance's products —
// as sku / asin → brand, for the "most of this file belongs to the other brand" warning.
function rbKnownBrands() {
  const m = new Map();
  const put = (k, b) => { if (k && b && !m.has(k)) m.set(k, b); };
  Object.values(RBX.uploads).forEach(u => (u.rows || []).forEach(x => { put(x.sku, u.brand); put(x.asin, u.brand); }));
  try { ['SP', 'CPC'].forEach(b => (((ST.ag || {})[b] || {}).rows || []).forEach(x => { put(x.sku, b); put(x.a, b); })); } catch (e) { /* not loaded */ }
  try { Object.keys(WEEKLY.rows || {}).forEach(a => put(a, WEEKLY.rows[a] && WEEKLY.rows[a].brand)); } catch (e) { /* not loaded */ }
  return m;
}
// Where the uploads are kept, for the bar's small note ('' when shared).
function rbDataNote() {
  if (!Object.keys(RBX.uploads).length) return '';
  if (RBX.where === 'local') return '<span class="sta-bad">The uploaded reports are kept in this browser only.</span> <span>The shared copy needs its database rule (Ravi: reimbData in firestore.rules). Until then nobody else sees them.</span>';
  if (RBX.where === 'mem') return '<span class="sta-bad">The uploaded reports are kept for this visit only</span> <span>(this browser refused to store them, and the shared copy needs its database rule).</span>';
  return '';
}

/* ---------- the shipment contents (the inbound upload, 1 Dec 2026) ---------- */
// Where to find it and what it unlocks (the upload dialog's words, as for the two reports in RB.REPORTS).
RB.REPORTS.inbound = { t: 'Shipment contents',
  where: 'Seller Central → Send to Amazon (Shipping queue) → open a shipment → Contents → export it, or any CSV with a Shipment ID, a SKU and the units shipped on each row (verify the menu names in Seller Central)',
  unlocks: 'Reimbursement › Shipments, and the inbound shortages on To Claim and Overview' };
// Its columns: the data contract's name → the headers it may come under (compared by rbHead: no case, spaces, underscores or
// hyphens). Seller Central's own words ("Shipment ID", "Merchant SKU", "Units expected", "Units located") and an API-style or
// hand-made CSV ("shipment_id", "quantity_shipped", "quantity_received") both read. Each header is used once, first come.
const RB_INBOUND_COLS = {
  shipmentId: ['shipment id', 'fba shipment id', 'shipment'],
  title: ['title', 'product name', 'product title', 'item name', 'product'],
  name: ['shipment name', 'name'],
  status: ['status', 'shipment status'],
  createdAt: ['created', 'created date', 'date created', 'creation date', 'created at', 'created on'],
  closedAt: ['closed', 'closed date', 'date closed', 'closed at', 'closed on'],
  deliveredAt: ['delivered', 'delivered date', 'delivery date', 'date delivered', 'delivered on'],
  updatedAt: ['last updated', 'updated', 'last updated date', 'updated date'],
  sku: ['sku', 'merchant sku', 'msku', 'seller sku'],
  fnsku: ['fnsku', 'fulfillment network sku'],
  asin: ['asin'],
  shipped: ['units shipped', 'shipped', 'quantity shipped', 'shipped quantity', 'units expected', 'expected', 'expected quantity', 'quantity', 'units'],
  received: ['units received', 'received', 'quantity received', 'received quantity', 'units located', 'located'],
  carrier: ['carrier', 'carrier name'],
  tracking: ['tracking', 'tracking number', 'tracking numbers', 'tracking id', 'tracking ids', 'pro number'],
  fc: ['fc', 'fulfillment center', 'fulfillment centre', 'destination', 'destination fc', 'destination fulfillment center', 'ship to'],
};
const RB_INBOUND_LAB = { shipmentId: 'Shipment ID', title: 'title', name: 'shipment name', status: 'status', createdAt: 'created', closedAt: 'closed',
  deliveredAt: 'delivered', updatedAt: 'last updated', sku: 'SKU', fnsku: 'FNSKU', asin: 'ASIN', shipped: 'units shipped', received: 'units received',
  carrier: 'carrier', tracking: 'tracking', fc: 'fulfillment center' };
/**
 * The shipment contents file → { ok: true, kind: 'inbound', rows (one per shipment and SKU: { brand, shipmentId, name, status,
 * createdAt, closedAt, deliveredAt, date, sku, fnsku, asin, title, shipped, received (null: no count), carrier, tracking, fc }),
 * kept, read, skipped, dupes, from, to, shipments, found (the columns found, with the file's own header), noReceived,
 * otherBrand } or { ok: false, err, missing }. Needed: a Shipment ID, the units shipped, and a SKU or an FNSKU — refused,
 * naming what is missing, never guessed. No units-received column: received comes from the ledger's Receipts (rbItems). A
 * CLOSED shipment with no closed date takes its "last updated" day.
 */
function rbParseInbound(text, brand, known) {
  const R = RB.REPORTS.inbound;
  if (brand !== 'SP' && brand !== 'CPC') return { ok: false, err: 'Pick the brand first' };
  const T = rbParseTable(text);
  if (!T.head.length) return { ok: false, err: 'The file is empty' };
  const col = {}, used = new Set();
  Object.keys(RB_INBOUND_COLS).forEach(f => {
    for (const a of RB_INBOUND_COLS[f]) {
      const i = T.head.findIndex((h, j) => !used.has(j) && rbHead(h) === rbHead(a));
      if (i >= 0) { col[f] = i; used.add(i); break; }
    }
  });
  const missing = ['shipmentId', 'shipped'].filter(f => !(f in col)).map(f => RB_INBOUND_LAB[f]);
  if (!('sku' in col) && !('fnsku' in col)) missing.push('SKU (or FNSKU)');
  if (missing.length) {
    return { ok: false, missing, err: `Not read: this file has no ${missing.map(n => `"${n}"`).join(', ')} column${missing.length === 1 ? '' : 's'}, so it is not a shipment contents file. ${R.where}.` };
  }
  const g = (r, f) => (f in col ? String(r[col[f]] == null ? '' : r[col[f]]).trim() : '');
  const out = new Map();
  let skipped = 0;
  T.rows.forEach(r => {
    const id = g(r, 'shipmentId'), sku = g(r, 'sku'), fnsku = g(r, 'fnsku');
    if (!id || (!sku && !fnsku) || /^totals?$/i.test(id)) { skipped++; return; }
    const st = g(r, 'status').toUpperCase().replace(/[\s-]+/g, '_');
    const rc = g(r, 'received');
    const x = { brand, shipmentId: id, name: g(r, 'name') || id, status: st, createdAt: rbParseDate(g(r, 'createdAt')),
      closedAt: rbParseDate(g(r, 'closedAt')) || (st === 'CLOSED' ? rbParseDate(g(r, 'updatedAt')) : ''), deliveredAt: rbParseDate(g(r, 'deliveredAt')),
      date: '', sku, fnsku, asin: g(r, 'asin'), title: g(r, 'title'), shipped: rbNum(g(r, 'shipped')), received: 'received' in col && rc !== '' ? rbNum(rc) : null,
      carrier: g(r, 'carrier'), tracking: rbTrackList(g(r, 'tracking')), fc: g(r, 'fc') };
    x.date = x.createdAt || x.closedAt || '';
    out.set(rbRowKey('inbound', x), x);
  });
  const rows = [...out.values()], dates = rows.map(x => x.date).filter(Boolean).sort();
  return { ok: true, kind: 'inbound', brand, rows, kept: rows.length, read: T.rows.length, skipped, dupes: T.rows.length - skipped - rows.length,
    from: dates[0] || '', to: dates[dates.length - 1] || '', shipments: new Set(rows.map(x => x.shipmentId)).size,
    found: Object.keys(col).map(f => `${RB_INBOUND_LAB[f]} ("${T.head[col[f]]}")`), noReceived: !('received' in col),
    other: 0, otherCodes: {}, notUsd: 0, badDate: 0, otherBrand: rbOtherBrand(rows, brand, known) };
}
// The uploaded rows → shipments in the data contract's shape: each shipment's own fields from the first row that has them,
// its SKUs as items, the tracking numbers of every row (each once).
function rbInboundShipments(rows) {
  const m = new Map();
  (rows || []).forEach(x => {
    const k = x.brand + '|' + x.shipmentId;
    let s = m.get(k);
    if (!s) m.set(k, (s = { brand: x.brand, shipmentId: x.shipmentId, name: '', status: '', createdAt: null, deliveredAt: null, closedAt: null, carrier: '', tracking: [], fc: '', items: [] }));
    ['name', 'status', 'createdAt', 'deliveredAt', 'closedAt', 'carrier', 'fc'].forEach(f => { if (!s[f] && x[f]) s[f] = x[f]; });
    s.tracking = rbTrackList(s.tracking.concat(x.tracking || []));
    s.items.push({ sku: x.sku, fnsku: x.fnsku, asin: x.asin, title: x.title, shipped: x.shipped, received: x.received });
  });
  return [...m.values()];
}
/* Received, as every page judges it: per SKU the shipment data's own count (recvExport) and the ledger's Receipts for that
 * shipment and FNSKU, else SKU (recvLedger, summed as rbItems does). With both, received = the LARGER and foundLater = how many
 * more the ledger shows (Amazon received them after the export); the export's alone stands; with the ledger's alone (or
 * neither) received stays empty and rbItems reads the ledger itself (its "ledger" tag). Also each shipment's first and last
 * Receipt day. Copies, never changes what it is given; running it twice gives the same (recvExport is kept). */
function rbInboundRecv(inbound, ledger) {
  const rc = new Map();
  (ledger || []).forEach(l => {
    if (l.kind !== 'receipt' || !l.txnId) return;
    const k = l.brand + '|' + l.txnId;
    (rc.get(k) || rc.set(k, []).get(k)).push(l);
  });
  return (inbound || []).map(s => {
    const rr = rc.get(s.brand + '|' + s.shipmentId) || [];
    const days = rr.map(l => rbDay(l.date)).filter(v => v != null);
    const items = (s.items || []).map(x => {
      const exp = 'recvExport' in x ? x.recvExport : x.received == null || x.received === '' ? null : Number(x.received) || 0;
      const mine = rr.filter(l => (x.fnsku ? l.fnsku === x.fnsku : !!x.sku && l.sku === x.sku));
      const led = mine.length ? mine.reduce((t, l) => t + (Number(l.qty != null ? l.qty : l.units) || 0), 0) : null;
      const more = exp != null && led != null && led > exp ? led - exp : 0;
      return Object.assign({}, x, { recvExport: exp, recvLedger: led, received: exp == null ? null : exp + more, foundLater: more });
    });
    return Object.assign({}, s, { items, firstRecvAt: days.length ? rbIso(Math.min(...days)) : s.firstRecvAt || null,
      lastRecvAt: days.length ? rbIso(Math.max(...days)) : s.lastRecvAt || null });
  });
}
