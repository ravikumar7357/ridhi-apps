/* REIMBURSEMENT · SHIPMENTS (reimb/reimb-ship.js, 1 Dec 2026): the shipment contents upload, received per SKU, Find missing
 * units, the cases (split, stages, trail, payments, Reopen) and the wiring, over the real files in one sandbox (sales-dashboard,
 * ads-numbers, search-terms, ppc-history, reimb-core, -sample, -data, -overview, -claim, -ship).
 *   node tests/reimb-ship-test.js
 * Covers: header matching (Seller Central's words and an API-style CSV); a file without the units shipped refused; re-upload
 * without duplicates, and rbLoad grouping the uploads into shipments; received from the ledger's Receipts when the column is
 * missing; the larger of two received counts; difference and overage; Find missing units (wait not over, deadline passed,
 * reimbursed, open case → excluded; found later → reduced); the split at RB.MAX_ITEMS; the value source per SKU; the deadline
 * countdown; the case text; the invoice-units warning; the stages and the trail; a payment matched; Partly → Reopen text;
 * Overview's open cases count each case once and To Claim sees them; the evidence kept as meta only when the browser refuses
 * the file; reimbShip inherits reimb; ?sample=1 has a short shipment and an overage; the empty state; the page's ids. */
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : '')); } };
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const ROOT = path.join(__dirname, '..'), APP = path.join(ROOT, 'src', 'app');
const read = p => fs.readFileSync(path.join(APP, p), 'utf8');
const FILES = ['sales/sales-dashboard.js', 'ads/ads-numbers.js', 'ads/search-terms.js', 'ads/ppc-history.js', 'reimb/reimb-core.js', 'reimb/reimb-sample.js',
  'reimb/reimb-data.js', 'reimb/reimb-overview.js', 'reimb/reimb-claim.js', 'reimb/reimb-ship.js'];
const SRC = FILES.map(f => `/* ${f} */\n` + read(f)).join('\n;\n');
const SHIP = read('reimb/reimb-ship.js');

function makeEl(id) {
  const cls = new Set(/^pane|Dlg$|^rbshDrawer$|^rbshLegend$/.test(id) ? ['hide'] : []);
  return { id, value: '', checked: false, innerHTML: '', textContent: '', dataset: {}, style: { setProperty() {} }, disabled: false, title: '', options: [],
    classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c), toggle: (c, on) => { const v = on === undefined ? !cls.has(c) : !!on; if (v) cls.add(c); else cls.delete(c); return v; } },
    addEventListener() {}, setAttribute() {}, removeAttribute() {}, getAttribute: () => null, querySelector: () => null, querySelectorAll: () => [], focus() {}, closest: () => null,
    insertAdjacentHTML() {}, appendChild() {}, scrollIntoView() {} };
}
const stub = () => new Proxy(function () {}, { get: (t, k) => (k === 'then' ? undefined : k === Symbol.toPrimitive ? () => '' : stub()), apply: () => stub() });
let STUBS = [];
function app(o) {
  o = o || {};
  for (let tries = 0; tries < 300; tries++) {
    const els = {}, store = {};
    const $ = id => els[id] || (els[id] = makeEl(id));
    const base = {
      __now: Date.parse('2026-11-24T12:00:00Z'), $, els, store, console: { log() {}, warn() {}, error() {}, info() {} }, Intl, Math, JSON, Promise, Set, Map, WeakMap, Number, String, Object,
      Array, isFinite, isNaN, parseFloat, parseInt, Symbol, Proxy, Error, RegExp, TextEncoder, TextDecoder, Uint8Array,
      setTimeout: (f, ms) => { if (!(ms > 1000)) Promise.resolve().then(f); return 0; }, clearTimeout() {}, setInterval: () => 0, requestAnimationFrame: () => 0,
      localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
      document: { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], createElement: () => makeEl('a') }, window: { addEventListener() {}, open() {} },
      navigator: { userAgent: '', userAgentData: { platform: 'Windows', brands: [{ brand: 'Google Chrome', version: '158' }] } }, location: { search: o.search || '', pathname: '/', hash: '#reimbShip', href: 'http://localhost:5000/' + (o.search || '') + '#reimbShip' }, URL,
      history: { state: null, replaceState(st, t, u) { this.last = u; base.location.search = (String(u).match(/\?[^#]*/) || [''])[0]; } },   // as a browser does
      ME: { email: 'asha.verma@example.com', admin: true, tabs: ['reimb'] }, auth: { currentUser: { uid: 'u1', getIdToken: async () => 'tok' } },
      fetch: async () => { throw new Error('nothing may call out'); }, db: {}, doc: (d, c, id) => ({ c, id }), collection: (d, c) => ({ c }),
      getDoc: async () => ({ exists: () => false, data: () => ({}) }), getDocs: async () => { throw Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' }); },
      setDoc: async () => { throw new Error('not expected'); }, deleteDoc: async () => {}, onSnapshot: () => () => {},
      indexedDB: { open: () => { throw new Error('no IndexedDB here'); } }, baCall: async () => { throw new Error('nothing cached'); }, COST: {},
    };
    STUBS.forEach(n => { if (!(n in base)) base[n] = stub(); });
    const ctx = vm.createContext(base);
    vm.runInContext(`(() => { const RD = Date; class FD extends RD { constructor(...a) { if (a.length) super(...a); else super(globalThis.__now); } static now() { return globalThis.__now; } } globalThis.Date = FD; })();`, ctx);
    try {
      vm.runInContext(SRC, ctx, { filename: 'reimb-ship.js' });
      ctx.run = code => vm.runInContext(code, ctx);
      ctx.run(`RBC.where = 'local'; RBC.recs = new Map();`);
      return ctx;
    } catch (e) {
      const m = /^(\w+) is not defined/.exec(e.message);
      if (m && !STUBS.includes(m[1])) { STUBS.push(m[1]); continue; }
      throw e;
    }
  }
  throw new Error('sandbox: too many missing globals');
}

// A hand-made account, today 24 Nov 2026: costs (A1 sourcing, A2 landed only, A3 none but a payout of its own, A4 none at all).
const TODAY = '2026-11-24', D = 864e5, t0 = Date.parse(TODAY + 'T00:00:00Z');
const ago = n => new Date(t0 - n * D).toISOString().slice(0, 10);
const COSTS = { A1: { sourcing: 5, landed: 7 }, A2: { sourcing: null, landed: 8 }, A3: { sourcing: null, landed: null }, A4: { sourcing: null, landed: null } };
const item = (a, s, r, x) => Object.assign({ sku: 'S-' + a, asin: a.replace(/-.*/, ''), fnsku: 'F' + a, title: 'Title ' + a, shipped: s, received: r }, x || {});
const ship = (id, status, d, items, x) => Object.assign({ brand: 'SP', shipmentId: id, name: id + ' name', status, createdAt: ago((d || 0) + 10), deliveredAt: d == null ? null : ago(d),
  closedAt: status === 'CLOSED' && d != null ? ago(Math.max(0, d - 3)) : null, items }, x || {});
const pay = (id, d, a, reason, units, amount, caseId) => ({ brand: 'SP', date: ago(d), reimbId: id, caseId: caseId || null, orderId: null, sku: 'S-' + a, asin: a.replace(/-.*/, ''),
  fnsku: 'F' + a, title: 'T', reason, cashUnits: units, invUnits: 0, amount, original: null });
const rcpt = (ship, a, n, d) => ({ brand: 'SP', date: ago(d), fnsku: 'F' + a, sku: 'S-' + a, asin: a, title: 'T', kind: 'receipt', units: n, qty: n, txnId: ship });
const acct = o => Object.assign({ sample: false, source: 'upload', asOf: TODAY, inbound: [], payouts: [], ledger: [], costs: COSTS, have: { inbound: true, payouts: true, ledger: true }, from: { inbound: 'upload' } }, o);
const shipOf = (M, id) => M.ships.find(s => s.id === id);
const skuOf = (sh, a) => sh.skus.find(x => x.asin === a || x.k === 'F' + a);

// Required (a preview script): only the sandbox and the account helpers. Run: the tests.
module.exports = { app, strip, acct, ship, item, pay, rcpt, ago, TODAY };
if (require.main === module) (async () => {
  console.log('== 1. the upload: two header styles, a file refused, re-upload, rbLoad ==');
  {
    const C = app();
    const A = 'Shipment ID,Shipment name,Status,Created,Closed,Merchant SKU,FNSKU,ASIN,Title,Units expected,Units located,Carrier,Tracking number\n'
      + 'FBA1,Restock 1,Closed,11/01/2026,11/10/2026,S-A1,FA1,A1,"Tablecloth, navy",100,90,UPS,1ZAAA\nFBA1,Restock 1,Closed,11/01/2026,11/10/2026,S-A2,FA2,A2,Runner,50,52,UPS,1ZBBB\nTotal,,,,,,,,,150,142,,';
    const B = 'shipment_id,shipment_name,shipment_status,created_date,closed_date,sku,fnsku,asin,product_name,quantity_shipped,quantity_received,carrier,tracking_number\n'
      + 'FBA1,Restock 1,CLOSED,2026-11-01,2026-11-10,S-A1,FA1,A1,"Tablecloth, navy",100,90,UPS,1ZAAA\nFBA1,Restock 1,CLOSED,2026-11-01,2026-11-10,S-A2,FA2,A2,Runner,50,52,UPS,1ZBBB';
    const ra = C.rbParseInbound(A, 'SP', new Map()), rb = C.rbParseInbound(B, 'SP', new Map());
    const pick = r => r.rows.map(x => [x.shipmentId, x.name, x.status, x.createdAt, x.closedAt, x.sku, x.fnsku, x.asin, x.title, x.shipped, x.received, x.carrier, x.tracking.join()].join('|')).join(';');
    ok('Seller Central\'s words ("Shipment ID", "Merchant SKU", "Units expected", "Units located") read; the Total line left out', ra.ok && ra.kept === 2 && ra.skipped === 1 && ra.shipments === 1, JSON.stringify(ra).slice(0, 300));
    ok('an API-style CSV (shipment_id, quantity_shipped, quantity_received) reads the same rows', rb.ok && pick(ra) === pick(rb), pick(ra) + ' / ' + (rb.ok && pick(rb)));
    ok('…the summary names the columns found, with the file\'s own header', ra.found.some(f => /units shipped \("Units expected"\)/.test(f)) && ra.found.some(f => /units received \("Units located"\)/.test(f)) && !ra.noReceived);
    const no = C.rbParseInbound('Shipment ID,SKU,Units located\nFBA1,S-A1,3', 'SP', new Map());
    ok('no units-shipped column: refused, naming it', !no.ok && /"units shipped"/.test(no.err), no.err);
    ok('the brand first', !C.rbParseInbound(A, '', new Map()).ok);
    const m1 = C.rbMerge('inbound', [], ra.rows), m2 = C.rbMerge('inbound', m1.rows, rb.rows);
    ok('uploading the same shipment again replaces its rows, never doubles them', m2.rows.length === 2 && m2.replaced === 2 && m2.added === 0);
    const nr = C.rbParseInbound('Shipment ID,SKU,FNSKU,ASIN,Units shipped\nFBA9,S-A1,FA1,A1,40', 'SP', new Map());
    ok('no units-received column: read, received empty, and the summary says the ledger gives it', nr.ok && nr.noReceived && nr.rows[0].received === null);
    // rbLoad: the uploads grouped into shipments, received reconciled with the ledger.
    C.run(`RBX.where = 'mem'; RBX.uploads = { SP_inbound: { key: 'SP_inbound', brand: 'SP', report: 'inbound', uploadedAt: 1, of: 1, trail: [], meta: {}, rows: ${JSON.stringify(m2.rows.concat(nr.rows))} },
      SP_ledger: { key: 'SP_ledger', brand: 'SP', report: 'ledger', uploadedAt: 1, of: 1, trail: [], meta: {}, rows: ${JSON.stringify([rcpt('FBA1', 'A1', 95, 12), rcpt('FBA9', 'A1', 37, 5)])} } };`);
    const L = await C.run('rbLoad()');
    const f1 = L.inbound.find(s => s.shipmentId === 'FBA1'), f9 = L.inbound.find(s => s.shipmentId === 'FBA9');
    ok('rbLoad: the uploads grouped into shipments (carrier and tracking kept), have.inbound', L.have.inbound && L.inbound.length === 2 && f1.items.length === 2 && f1.carrier === 'UPS' && f1.tracking.join() === '1ZAAA,1ZBBB');
    ok('…received: the larger of the export (90) and the ledger (95), found later 5', f1.items[0].recvExport === 90 && f1.items[0].recvLedger === 95 && f1.items[0].received === 95 && f1.items[0].foundLater === 5);
    ok('…no count in the file: left empty for the ledger (37 from its Receipts)', f9.items[0].received === null && f9.items[0].recvLedger === 37);
    const it = C.rbItems(L, null, TODAY).find(i => i.itemKey === 'FBA9');
    ok('…and To Claim judges the same (received 37 from the ledger)', it && it.received === 37 && it.recvFrom.join() === 'ledger');
  }

  console.log('== 2. received, difference, overage, value ==');
  {
    const C = app();
    const d = acct({
      inbound: [ship('X1', 'CLOSED', 30, [item('A1', 100, 90), item('A2', 50, 52), item('A3', 20, 20), item('A4', 10, 6)]),
        ship('X2', 'CLOSED', 30, [item('A1-2', 60, 55)]), ship('X3', 'CLOSED', 30, [item('A1-3', 40, null)])],
      ledger: [rcpt('X1', 'A1', 95, 25), rcpt('X2', 'A1-2', 50, 25), rcpt('X3', 'A1-3', 38, 25)],
      payouts: [pay('P3', 40, 'A4x', 'Lost_Warehouse', 1, 1), pay('PR', 40, 'A3', 'Lost_Warehouse', 2, 13)],
    });
    // A3's own Lost_Warehouse payout gives Amazon's rate; A4 has none.
    d.inbound[0].items[3].asin = 'A4';
    const M = C.rbshModel(d, new Map(), TODAY), x1 = shipOf(M, 'X1');
    const a1 = skuOf(x1, 'A1'), a2 = skuOf(x1, 'A2'), a3 = skuOf(x1, 'A3'), a4 = skuOf(x1, 'A4');
    ok('received from the export (90), the ledger\'s 95 as found later: missing 10 − 5 = 5, all claimable', a1.received === 90 && a1.foundLater === 5 && a1.missing === 5 && a1.claimable === 5 && /larger is used/.test(a1.note), a1);
    const x2 = shipOf(M, 'X2'), b = x2.skus[0];
    ok('the ledger shows fewer (50) than the export (55): the export\'s used, both shown', b.received === 55 && b.recvLedger === 50 && b.foundLater === 0 && b.missing === 5 && /export's is used/.test(b.note));
    const c3 = shipOf(M, 'X3').skus[0];
    ok('no received column: the ledger\'s Receipts (38 of 40), short 2', c3.received === 38 && c3.recvFrom === 'ledger' && c3.claimable === 2);
    ok('difference: short −10 (red), over +2 (amber, never claimed), a match', a1.diff === -10 && a2.diff === 2 && a2.over === 2 && a2.claimable === 0 && /Over: never claimed/.test(a2.why) && a3.diff === 0 && a3.why === 'Matches');
    ok('…the row: short 5 + 4, over 2, colours', x1.short === 9 && x1.over === 2 && /rbsh-short">−9/.test(C.run('rbshDiffHtml')(9, 2, true)) && /rbsh-over">\+2/.test(C.run('rbshDiffHtml')(9, 2, true)) && /rbsh-match/.test(C.run('rbshDiffHtml')(0, 0, true)));
    ok('the value source per SKU: sourcing $5, ≈ landed $8, Amazon\'s rate $6.50, units only', a1.basis === 'sourcing' && a1.per === 5 && a1.value === 25      && a2.basis === 'landed' && a2.per === 8 && a3.basis === 'amazon' && a3.per === 6.5 && a4.basis === '' && a4.per === null && a4.value === null && a4.claimable === 4, [a1.basis, a2.basis, a3.basis, a4.basis]);
    ok('…the row\'s claimable value leaves the no-cost units out of the $ and counts them apart', x1.claim === 9 && x1.claimVal === 25 && x1.claimNoCost === 4);
  }

  console.log('== 3. Find missing units ==');
  {
    const C = app();
    const d = acct({
      inbound: [ship('OK', 'CLOSED', 20, [item('A1', 10, 6)]), ship('WAIT', 'RECEIVING', 10, [item('A1', 10, 6)]), ship('RCV20', 'RECEIVING', 20, [item('A1', 10, 6)]),
        ship('SHIP', 'IN_TRANSIT', null, [item('A1', 10, 0)]), ship('EXP', 'CLOSED', 61, [item('A1', 10, 6)]), ship('PAID', 'CLOSED', 40, [item('A2', 10, 6)]),
        ship('FOUND', 'CLOSED', 30, [item('A1', 10, 6)]), ship('CASE', 'CLOSED', 30, [item('A1', 10, 6)]), ship('DRAFT', 'CLOSED', 30, [item('A1', 10, 6)]),
        ship('SOON', 'CLOSED', 50, [item('A1', 10, 9)])],
      ledger: [rcpt('FOUND', 'A1', 9, 20)],
      payouts: [pay('IN1', 30, 'A2', 'Lost_Inbound', 4, 20)],
    });
    const recs = new Map([[C.run('rbKey')('SP', 'inbound', 'CASE'), { id: C.run('rbKey')('SP', 'inbound', 'CASE'), brand: 'SP', type: 'inbound', itemKey: 'CASE', status: 'in_case', caseId: '111', trail: [] }],
      [C.run('rbKey')('SP', 'inbound', 'DRAFT'), { id: C.run('rbKey')('SP', 'inbound', 'DRAFT'), brand: 'SP', type: 'inbound', itemKey: 'DRAFT', status: 'draft', trail: [] }]]);
    const M = C.rbshModel(d, recs, TODAY), s = id => shipOf(M, id), w = id => s(id).skus[0].why;
    ok('closed, 20 days after delivery: claimable (4)', s('OK').claim === 4);
    // Stage 4: ONE claim rule for the three pages (rbClaimState): a shipment still receiving waits for "Closed" here too (it was
    // claimable after 15 days on this page alone). Was: WAIT "opens in 5 days", RCV20 claimable (4).
    const itOf = id => C.rbItems(Object.assign({}, d, { inbound: C.rbInboundRecv(d.inbound, d.ledger) }), recs, TODAY).find(i => i.itemKey === id);
    ok('receiving, 10 days after delivery: excluded, waiting for Amazon to close it (as To Claim says)', s('WAIT').claim === 0 && /opens when closed/.test(w('WAIT')) && s('WAIT').state === 'wait' && itOf('WAIT').status === 'wait', w('WAIT'));
    ok('receiving for 20 days: still waiting for "closed", the same on To Claim (one rule)', s('RCV20').claim === 0 && s('RCV20').state === 'wait' && itOf('RCV20').status === 'wait' && /opens when closed/.test(w('RCV20')), w('RCV20'));
    ok('closed 20 days after delivery: claimable here and on To Claim alike', s('OK').state === 'claim' && itOf('OK').status === 'claim');
    ok('in transit, no delivery: excluded', s('SHIP').claim === 0 && /Not delivered/.test(w('SHIP')), w('SHIP'));
    ok('61 days after delivery: past the deadline, excluded', s('EXP').claim === 0 && w('EXP') === 'Past the deadline' && s('EXP').daysLeft === -1);
    ok('already reimbursed by Amazon (an Inbound payout of 4 units for the FNSKU): excluded', s('PAID').claim === 0 && w('PAID') === 'Already reimbursed by Amazon' && s('PAID').skus[0].paid === 4);
    ok('found later in the ledger (9 of 10 received since): reduced to 1', s('FOUND').claim === 1 && s('FOUND').skus[0].foundLater === 3);
    ok('an open case for the shipment: excluded, saying which; a draft does not block', s('CASE').claim === 0 && /In case 111/.test(w('CASE')) && s('DRAFT').claim === 4);
    const L = C.rbshFindList(M.ships);
    ok('the list: deadline soonest first (10 days left), then value (RCV20 waits for "closed" now: 4)', L.length === 4 && L[0].sh.id === 'SOON' && L.map(e => e.sh.daysLeft).every((v, i, a) => !i || a[i - 1] <= v), L.map(e => e.sh.id + ':' + e.sh.daysLeft).join());
    ok('the deadline countdown: 10 days left in red, "60 days after delivery (or the first check-in)", not confirmed',
      s('SOON').daysLeft === 10 && /rb-d-bad/.test(C.rbshDeadlineHtml(s('SOON'))) && /not confirmed/.test(C.rbshDeadlineHtml(s('SOON'))) && /rb-d-n|rb-d-rev/.test(C.rbshDeadlineHtml(s('OK'))));
    ok('reminder on the row: "Deadline in 10 days, not filed"', s('SOON').reminders.some(r => r.t === 'Deadline in 10 days, not filed'));
  }

  console.log('== 4. cases: split, stages, trail, payments, Reopen, Overview and To Claim ==');
  {
    const C = app();
    const many = Array.from({ length: 12 }, (_, i) => item('A1-' + i, 10, 8));
    const d = acct({ inbound: [ship('BIG', 'CLOSED', 25, many, { carrier: 'UPS', tracking: ['1ZTRACK'] })] });
    C.run(`RBD = ${JSON.stringify(d)}; $('paneReimbShip').classList.remove('hide');`);
    C.run('renderReimbShip()');
    const sh = () => C.run('RBSH_M').ships[0];
    ok('12 short SKUs: two cases (10 and 2), the biggest first', C.rbshParts(sh()).map(p => p.skus.length).join() === '10,2');
    C.run('RBSH.find = true; renderReimbShip();');
    ok('Find missing units shows the count and value, and "Open cases for these (2)"', /12 SKUs in 1 shipment to claim: 24 units, \$120 /.test(strip(C.els.rbshFind.innerHTML)) && /Open cases for these \(2\)/.test(C.els.rbshFind.innerHTML), strip(C.els.rbshFind.innerHTML));
    const r = await C.rbshOpenCases(C.rbshFindList(C.run('RBSH_M').ships));
    const recs = () => [...C.run('RBC.recs').values()];
    const k1 = C.run('rbKey')('SP', 'inbound', 'BIG'), k2 = C.run('rbKey')('SP', 'inbound', 'BIG-part2');
    ok('"Open cases for these": one draft per case, To Claim\'s key for case 1, -part2 for case 2', r.made === 2 && r.split === 1 && recs().length === 2
      && C.run('RBC.recs').get(k1).skus.length === 10 && C.run('RBC.recs').get(k2).skus.length === 2 && C.run('RBC.recs').get(k2).part === 2
      && recs().every(x => x.type === 'inbound' && x.kind === 'inbound' && x.status === 'draft' && x.stage === 'draft' && x.brand === 'SP' && x.shipment === 'BIG' && x.trail.length === 1));
    ok('…again: nothing new (no duplicate drafts)', (await C.rbshOpenCases(C.rbshFindList((C.run('renderReimbShip()'), C.run('RBSH_M')).ships))).made === 0 && recs().length === 2);
    // The drawer on case 1: the evidence, the case text, Mark as filed.
    C.run(`renderReimbShip(); rbshDrOpen(${JSON.stringify(k1)}, 1);`);
    ok('the drawer opens on case 1 of 2, the ten SKUs ticked, carrier and tracking from the shipment', C.run('RBSH_DR.n') === 1 && C.run('RBSH_DR.ticks.size') === 10 && C.run('RBSH_DR.carrier') === 'UPS'
      && /BIG · case 1 of 2/.test(C.els.rbshDrTitle.textContent) && !C.els.rbshDrawer.classList.contains('hide'));
    await C.run(`rbshAddFiles('inv', [{ name: 'INV-77.pdf', type: 'application/pdf', size: 52000 }])`);
    await C.run(`rbshAddFiles('pod', [{ name: 'pod.jpg', type: 'image/jpeg', size: 9000 }, { name: 'virus.exe', type: 'application/x-msdownload', size: 10 }])`);
    const ev = C.run('RBC.recs').get(k1).evidence;
    ok('an invoice and a proof of delivery: the browser refused the file, so only the name, size and fields are kept (no file in the record)',
      ev.invoices.length === 1 && ev.invoices[0].name === 'INV-77.pdf' && ev.invoices[0].size === 52000 && ev.invoices[0].kept === 'name' && !('blob' in ev.invoices[0])
      && ev.pods.length === 1 && /only its name is kept/.test(C.els.rbshDrBody.innerHTML) && /kept in this browser only/.test(C.els.rbshDrBody.innerHTML));
    ok('…a file that is not a PDF or an image is refused, saying why', /virus\.exe: not a PDF or an image/.test(C.els.rbshDrNote.innerHTML));
    ok('…each saved with a trail step', C.run('RBC.recs').get(k1).trail.filter(e => e.act === 'evidence-added').length === 2);
    C.run(`RBSH_DR.inv[0].no = 'INV-77'; RBSH_DR.inv[0].date = '2026-10-20'; RBSH_DR.inv[0].supplier = 'Mills'; RBSH_DR.inv[0].units = { 'FA1-0': 10, 'FA1-1': 1 }; rbshDrDraw();`);
    const items = C.run('rbshDrItems(rbshDrCtx()).list');
    const warn = C.rbshInvWarn(items, C.run('RBSH_DR.inv'));
    ok('invoice units below the units claimed: warned per SKU (1 on the invoice, 2 claimed; the rest not on it)', warn.length === 9 && warn.some(w => w.k === 'FA1-1' && w.inv === 1 && w.claim === 2)
      && !warn.some(w => w.k === 'FA1-0') && /the invoices show 1 unit, 2 claimed/.test(C.els.rbshDrBody.innerHTML));
    const text = C.els.rbshDrBody.innerHTML;
    ok('the case text: the shipment, FNSKU / SKU / ASIN, shipped / received / missing, the invoice, the tracking, the proof of delivery, case 1 of 2',
      /inbound shipment BIG \(BIG name\)/.test(text) && /S-A1-0 \(FNSKU FA1-0, ASIN A1\): shipped 10, received 8, missing 2/.test(text)
      && /supplier invoice INV-77 \(20 Oct 2026\) from Mills/.test(text) && /UPS tracking 1ZTRACK/.test(text) && /the proof of delivery\./.test(text) && /This is case 1 of 2/.test(text), strip(text).slice(0, 400));
    ok('the Seller Central steps and the checklist (invoice ✓, proof of delivery ✓, BOL for LTL optional)', /Research missing units/.test(text) && /FBA inbound shipment/.test(text)
      && C.rbshChecklist(C.run('RBSH_DR'), null).map(x => x.ok).join() === 'true,true,false' && C.rbshChecklist(C.run('RBSH_DR'), null)[2].opt);
    // Stages.
    ok('Mark as filed asks for the case ID first', !(await C.run(`rbshGo('filed')`)) && /Put the case ID/.test(C.els.rbshDrNote.innerHTML) && C.run('RBC.recs').get(k1).stage === 'draft');
    C.run(`RBSH_DR.caseId = '1234567890'; RBSH_DR.ticks.delete('FA1-7');`);
    await C.run(`rbshGo('filed')`);
    const f1 = C.run('RBC.recs').get(k1);
    ok('filed: stage Filed, status in_case, the case ID, filed today, the unticked SKU dropped from the case', f1.stage === 'filed' && f1.status === 'in_case' && f1.caseId === '1234567890'
      && f1.filedOn === TODAY && f1.items.length === 9 && f1.skus.length === 9 && f1.estimate === 90);
    const step = f1.trail.slice(-1)[0];
    ok('…a trail step: who, which device, when, what changed', step.act === 'filed' && step.caseId === '1234567890' && step.email === 'asha.verma@example.com' && step.dev && step.t > 0 && step.from === 'draft' && step.to === 'filed'
      && C.rbshTrailWhat(step) === 'Filed with Amazon, case 1234567890');
    ok('…the unticked SKU is free again: a third case', C.rbshParts(sh()).length === 3 && C.rbshParts(sh()).find(p => p.n === 3).skus.join() === 'FA1-7');
    ok('…a filed case cannot jump to Reopened', !(await C.run(`rbshGo('reopened')`)) && /cannot go to Reopened/.test(C.els.rbshDrNote.innerHTML));
    await C.run(`rbshGo('waiting')`);
    ok('Filed → Waiting on Amazon', C.run('RBC.recs').get(k1).stage === 'waiting' && C.run('RBC.recs').get(k1).status === 'in_case');
    // Overview and To Claim.
    const it = C.rbItems(C.run('RBD'), C.run('RBC.recs'), TODAY).find(i => i.itemKey === 'BIG');
    ok('To Claim sees the shipment "In a case" (the duplicate guard)', it.status === 'in_case' && /Already in case 1234567890/.test(it.block));
    C.run(`rbshDrOpen(${JSON.stringify(k1)}, 2); RBSH_DR.caseId = '222'; RBSH_DR.inv = [];`);
    await C.run(`rbshGo('filed')`);
    const o = C.rbOverview(C.rbItems(C.run('RBD'), C.run('RBC.recs'), TODAY), C.run('RBD'), C.run('RBC.recs'), C.rbPeriod('30', TODAY), TODAY, 'ALL');
    ok('Overview: two open cases, each once, their estimates adding up to the claimed value ($90 + $20), nothing owed twice', o.open.n === 2 && o.open.v === 110 && o.owed.n === 0, JSON.stringify(o.open).slice(0, 120));
    // A payment: the case ID on a Reimbursements line.
    C.run(`RBD.payouts = [${JSON.stringify(pay('RB1', 1, 'A1-0', 'Lost_Inbound', 2, 10, '1234567890'))}, ${JSON.stringify(pay('RB2', 0, 'A1-1', 'Lost_Inbound', 2, 10))}]; renderReimbShip(); rbshDrOpen(${JSON.stringify(k1)}, 1);`);
    const m = C.rbshMatch(sh(), C.run('RBC.recs').get(k1), C.run('RBD.payouts'));
    ok('auto-match: the case ID, and an Inbound payout of one of its FNSKUs after filing; 4 of 18 units → suggests Partly', m.pays.length === 2 && m.units === 4 && m.amount === 20 && m.claimed === 18 && m.suggest === 'partly');
    ok('…shown in the drawer with "Confirm: Partly reimbursed", and in the timeline', /Confirm: Partly reimbursed/.test(C.els.rbshDrBody.innerHTML) && /Amazon paid 2 units, \$10\.00 \(RB1, case 1234567890\)/.test(C.els.rbshDrBody.innerHTML));
    ok('…all claimed paid → suggests Reimbursed', C.rbshMatch(sh(), { caseId: 'X', items: [{ fnsku: 'FA1-0', units: 2 }], filedOn: ago(3) }, [pay('RB9', 1, 'A1-0', 'Lost_Inbound', 2, 10)]).suggest === 'reimbursed');
    await C.run(`rbshGo('partly', { payouts: ['RB1', 'RB2'], units: 4, amount: 20 })`);
    const p1 = C.run('RBC.recs').get(k1);
    ok('confirmed Partly: status paid (To Claim: no second claim), the payment on the trail', p1.stage === 'partly' && p1.status === 'paid' && p1.trail.slice(-1)[0].act === 'payment-confirmed' && p1.trail.slice(-1)[0].amount === 20);
    const reo = C.run('$("rbshReopen")');
    const rt = C.rbshReopenText(sh(), p1, C.rbshMatch(sh(), p1, C.run('RBD.payouts')), C.run('rbshEv()'));
    ok('Partly → the Reopen reply: the case, claimed vs reimbursed per SKU, still missing, the evidence, with Copy', /case 1234567890 for inbound shipment BIG/.test(rt) && /you reimbursed 4 units, \$20\.00/.test(rt)
      && /S-A1-0 \(FNSKU FA1-0, ASIN A1\): claimed 2, reimbursed 2, still missing 0/.test(rt) && /research the 14 units still missing/.test(rt) && /supplier invoice INV-77/.test(rt)
      && /data-rbshcopy="rbshReopen"/.test(C.els.rbshDrBody.innerHTML) && reo);
    await C.run(`rbshGo('reopened')`);
    ok('Partly → Reopened: in_case again, and back in Overview\'s open cases', C.run('RBC.recs').get(k1).stage === 'reopened' && C.run('RBC.recs').get(k1).status === 'in_case');
    await C.run(`rbshGo('denied')`);
    ok('Denied: archived on the record with the reason, so To Claim never offers a second case', C.run('RBC.recs').get(k1).status === 'archived' && C.run('RBC.recs').get(k1).reason === 'Denied by Amazon'
      && C.rbItems(C.run('RBD'), C.run('RBC.recs'), TODAY).find(i => i.itemKey === 'BIG').status === 'archived');
    ok('the stages\' steps: Draft → Filed → Waiting → Reimbursed / Partly / Denied → Reopened', C.run('rbshCanGo')('draft', 'filed') && C.run('rbshCanGo')('filed', 'waiting') && C.run('rbshCanGo')('waiting', 'partly')
      && C.run('rbshCanGo')('partly', 'reopened') && C.run('rbshCanGo')('denied', 'reopened') && !C.run('rbshCanGo')('reimbursed', 'reopened') && !C.run('rbshCanGo')('draft', 'waiting'));
    // Follow up after 7 days with no answer.
    const fu = C.rbshReminders({ recs: [{ part: 1, status: 'in_case', stage: 'waiting', filedOn: ago(9), trail: [{ t: t0 - 9 * D }] }], claim: 0 }, t0);
    ok('reminder: "No answer for 9 days: follow up"', fu.length === 1 && fu[0].t === 'No answer for 9 days: follow up');
  }

  console.log('== 4b. Demo data: the sample for this visit, and back ==');
  {
    const D = app();
    D.run(`$('paneReimbShip').classList.remove('hide');`);
    await D.run('ensureReimbShip()');
    ok('real data, nothing uploaded: "Connect shipment data", the button says "Demo data"', !D.run('RBD.sample') && /Connect shipment data/.test(D.els.rbshConnect.innerHTML) && D.els.rbshDemoBtn.textContent === 'Demo data');
    await D.run('rbDemoSet(true)');
    ok('"Demo data": the sample, its banner, "Back to real data"; the upload button hidden', D.run('RBD.sample') === true && !D.els.rbshSampleNote.classList.contains('hide')
      && D.els.rbshDemoBtn.textContent === 'Back to real data' && D.els.rbshUpBtn.classList.contains('hide') && D.run('RBSH_M.ships.length') === 14);
    ok('…its case records stay in this browser (never the shared list)', D.run('RBC.where') === 'sample');
    let refused = '';
    try { await D.run("rbUploadSave('SP', 'inbound', [{ shipmentId: 'X', sku: 'S' }], {})"); } catch (e) { refused = e.message; }
    ok('…an upload is refused while it is on (nothing reaches the shared copy)', /demo data is on: uploads are off/.test(refused) && !Object.keys(D.run('RBX.uploads')).length);
    await D.run('rbDemoSet(false)');
    ok('"Back to real data": real again (nothing uploaded: "Connect shipment data"), the records from the real list', D.run('RBD.sample') === false && D.run('RBC.where') === 'local'
      && /Connect shipment data/.test(D.els.rbshConnect.innerHTML) && D.els.rbshDemoBtn.textContent === 'Demo data');
    const Q = app({ search: '?sample=1' });
    Q.run(`$('paneReimbShip').classList.remove('hide');`);
    await Q.run('ensureReimbShip()');
    await Q.run('rbDemoSet(false)');
    ok('opened with ?sample=1: "Back to real data" takes it out of the address too', Q.run('RBD.sample') === false && Q.run('history.last') === '/#reimbShip', Q.run('history.last'));
    ok('never remembered: the demo is not put in this browser\'s storage', !Object.keys(D.store).some(k => /demo/i.test(k)));
  }

  console.log('== 5. the page: empty state, list, sort, export, sample, wiring ==');
  {
    const E = app();
    E.run(`RBD = { sample: false, source: 'none', asOf: '', inbound: [], payouts: [], ledger: [], costs: {}, have: { inbound: false }, from: {} }; $('paneReimbShip').classList.remove('hide'); renderReimbShip();`);
    ok('nothing uploaded: "Connect shipment data", the Seller Central steps and what each unlocks', /Connect shipment data/.test(E.els.rbshConnect.innerHTML) && /Send to Amazon/.test(E.els.rbshConnect.innerHTML)
      && /Find missing units/.test(E.els.rbshConnect.innerHTML) && !E.els.rbshConnect.classList.contains('hide') && E.els.rbshMain.classList.contains('hide'));
    const C = app({ search: '?sample=1' });
    C.run(`RBD = rbSampleData(); $('paneReimbShip').classList.remove('hide'); renderReimbShip();`);
    const M = C.run('RBSH_M');
    ok('?sample=1: a short shipment and an overage (FBA19SAMPLE04: 2 over)', M.ships.some(s => s.short > 0) && M.ships.some(s => s.over > 0) && shipOf(M, 'FBA19SAMPLE04').over === 2);
    ok('the list draws every column, the case chips and the "data as of" bar', /Shortage value/.test(C.els.rbshTable.innerHTML) && /data-rbshsort="deadline"/.test(C.els.rbshTable.innerHTML)
      && /No case|Draft|Filed/.test(C.els.rbshTable.innerHTML) && /ads-asof/.test(C.els.rbshAsOf.innerHTML));
    ok('five boxes: Shipments, Units shipped, Units received, Missing units, Claimable now (and how many close within 14 days)', ['Shipments', 'Units shipped', 'Units received', 'Missing units', 'Claimable now', 'close within 14 days'].every(w => C.els.rbshBoxes.innerHTML.includes(w)));
    // Every sample shipment is short: one with no shortage (an empty value) is added to see where it lands, both ways.
    const all = C.rbshRows(M, { period: '12' }).concat([{ id: 'ZZ-NONE', short: 0, skus: [], recs: [] }]);
    const dn = C.rbshSort(all, { k: 'value', dir: -1 }), upw = C.rbshSort(all, { k: 'value', dir: 1 });
    ok('sort by any column, empty values last (both ways)', dn.length > 3 && dn[0].missVal >= dn[1].missVal && dn[dn.length - 1].id === 'ZZ-NONE'
      && upw[0].missVal <= upw[1].missVal && upw[upw.length - 1].id === 'ZZ-NONE');
    C.run(`RBSH.open.add(${JSON.stringify(shipOf(M, 'FBA19SAMPLE04').key)}); renderReimbShip();`);
    ok('▸ opens the per-SKU table: found later, already reimbursed, claimable, unit value and its source; the overage note', /Already reimbursed/.test(C.els.rbshTable.innerHTML) && /Claimable value/.test(C.els.rbshTable.innerHTML)
      && /never claimed. Amazon may offset overages/.test(C.els.rbshTable.innerHTML) && /sourcing/.test(C.els.rbshTable.innerHTML));
    const csv = C.rbshCsvLines([shipOf(M, 'FBA19SAMPLE04')]);
    ok('Export: one line per SKU with the shipment, both received counts, the value source and the case', csv.length === 3 && /^Brand,Shipment ID,Name,Status/.test(csv[0]) && /Value source/.test(csv[0]) && /FBA19SAMPLE04/.test(csv[1]));
    ok('"How Sellora decides": the wait, the deadline (not confirmed), missing, found later, reimbursed, overages, the value order, nothing sent to Amazon',
      ['15 days', 'not confirmed yet', 'Found later', 'Already reimbursed', 'Overages', 'sourcing', 'Nothing here is sent to Amazon'].every(w => C.rbshLegendHtml().includes(w)));
    // The wiring.
    const html = fs.readFileSync(path.join(ROOT, 'src', 'index.html'), 'utf8'), nav = read('core/nav.js');
    ok('the Shipments button after To Claim, in the Reimbursement group; the pane with its comment header', /<button id="tabRbclaim" class="nav">To Claim<\/button>\s*<button id="tabReimbShip" class="nav">Shipments<\/button>/.test(html)
      && /data-grp="reimb" data-tabs="reimb,rbclaim,reimbShip"/.test(html) && /<!-- =+ Reimbursement · Shipments/.test(html) && /<div id="paneReimbShip" class="hide sta-scope rb-scope">/.test(html));
    ok('nav: \'reimbShip\' after \'rbclaim\', its title, inherits reimb, its loader', /'rbclaim', 'reimbShip'/.test(nav) && /reimbShip: 'Reimbursement · Shipments'/.test(nav)
      && /TAB_INHERIT = \{[^}]*reimbShip: 'reimb'/.test(nav) && /if \(which === 'reimbShip'\) ensureReimbShip\(\);/.test(nav));
    const order = read('ORDER').split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#'));
    ok('ORDER: reimb-ship.js right after reimb-claim.js, once', order.filter(x => x === 'reimb/reimb-ship.js').length === 1 && order.indexOf('reimb/reimb-ship.js') === order.indexOf('reimb/reimb-claim.js') + 1);
    const ids = [...new Set([...SHIP.matchAll(/\$\('([A-Za-z0-9]+)'\)/g)].map(m => m[1]))];
    const missing = ids.filter(id => !html.includes(`id="${id}"`) && !SHIP.includes(`id="${id}"`));
    ok('every element the page reaches for is in src/index.html (or drawn by the drawer)', ids.length > 20 && !missing.length, missing.join(', '));
    const rules = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
    ok('no new collection: the cases in reimbCases, the uploads in reimbData (firestore.rules unchanged for it)', !/reimbShip|rbsh/i.test(rules) && /rbCaseSave\(/.test(SHIP) && !/collection\(db/.test(SHIP));
    const code = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    ok('nothing on Shipments calls out (no fetch, no baCall), and no !important', !/\bfetch\(|baCall\(/.test(code(SHIP)) && !/!important/.test(SHIP));
    ok('reuses the engine, not copies: rbItems, rbValue, rbRates, rbCaseText, rbCaseSave, rbUpOpen', ['rbItems(', 'rbValue(', 'rbRates(', 'rbCaseText(', 'rbCaseSave(', 'rbUpOpen('].every(f => SHIP.includes(f))
      && !/function (rbItems|rbCaseText|rbCaseSave|rbValue|rbUpOpen)\b/.test(SHIP));
    ok('LF line endings in the new file', !/\r/.test(SHIP));
  }

  console.log('== Stage 4: one claim rule — the counts per type match on Overview, To Claim and Shipments ==');
  {
    // The three pages' own model functions over one account: Overview counts rbItems (every type), To Claim rbqMine (the claim
    // types), Shipments rbshModel (inbound, per shipment). Per type and state the counts must be the same.
    const COUNT = `(() => {
      const today = rbToday(), items = rbItems(RBD, RBC.recs, today), M = rbshModel(RBD, RBC.recs, today), mine = rbqMine(items);
      const types = ['inbound', 'lost', 'damaged', 'reversal', 'underpaid'], sts = ['claim', 'wait', 'expired'];
      const cnt = (l, t, st) => l.filter(i => i.type === t && i.status === st).length;
      const ov = {}, q = {}, sh = {};
      types.forEach(t => sts.forEach(st => { ov[t + ':' + st] = cnt(items, t, st); if (RB.CLAIM_TYPES.includes(t)) q[t + ':' + st] = cnt(mine, t, st); }));
      const itemOf = new Map(items.filter(i => i.type === 'inbound').map(i => [i.itemKey, i]));
      const open = s => { const it = itemOf.get(s.id); return it && sts.includes(it.status); };
      sts.forEach(st => { sh['inbound:' + st] = M.ships.filter(s => open(s) && s.state === st).length; });
      return { ov, q, sh, mism: M.ships.filter(s => open(s) && itemOf.get(s.id).status !== s.state).map(s => s.id + ':' + s.state + '≠' + itemOf.get(s.id).status),
        claimShips: M.ships.filter(s => s.claim > 0).map(s => s.id).sort().join(), claimItems: items.filter(i => i.type === 'inbound' && i.status === 'claim' && !(i.rec && i.rec.status === 'draft')).map(i => i.itemKey).sort().join() };
    })()`;
    const check = (name, R) => {
      const keys = Object.keys(R.q);
      ok(`${name}: To Claim counts the same items as Overview, per type and state (${keys.filter(k => R.q[k]).map(k => k + ' ' + R.q[k]).join(', ')})`, keys.length === 12 && keys.every(k => R.q[k] === R.ov[k]), R);
      ok(`${name}: inbound on Shipments — claimable ${R.sh['inbound:claim']}, waiting ${R.sh['inbound:wait']}, expired ${R.sh['inbound:expired']} — the same as Overview and To Claim`,
        ['claim', 'wait', 'expired'].every(st => R.sh['inbound:' + st] === R.ov['inbound:' + st] && R.ov['inbound:' + st] === R.q['inbound:' + st]) && !R.mism.length, R);
      ok(`${name}: the shipments with units to claim are exactly the claim-now inbound items`, R.claimShips === R.claimItems, R.claimShips + ' | ' + R.claimItems);
    };
    const C1 = app({ search: '?sample=1' });
    C1.run('RBD = rbSampleData();');
    const R1 = C1.run(COUNT);
    check('the sample', R1);
    ok('…and the sample has something in each state to compare (claim and wait at least)', Object.keys(R1.ov).some(k => /:claim$/.test(k) && R1.ov[k] > 0) && Object.keys(R1.ov).some(k => /:wait$/.test(k) && R1.ov[k] > 0), R1.ov);
    const C2 = app();
    const d2 = acct({ inbound: [ship('OK', 'CLOSED', 20, [item('A1', 10, 6)]), ship('WAIT', 'RECEIVING', 10, [item('A1', 10, 6)]), ship('RCV20', 'RECEIVING', 20, [item('A1', 10, 6)]),
      ship('C10', 'CLOSED', 10, [item('A1', 10, 6)]), ship('UNK', '', 20, [item('A1', 10, 6)]), ship('EXP', 'CLOSED', 61, [item('A1', 10, 6)]), ship('SOON', 'CLOSED', 50, [item('A1', 10, 9)])] });
    C2.run(`RBD = ${JSON.stringify(d2)};`);
    const R2 = C2.run(COUNT);
    check('every edge (closed 20 / 10 days, receiving 10 / 20, status unknown, past the deadline)', R2);
    ok('…closed 20, unknown 20 and 50 days: claimable; receiving 10 / 20 and closed 10: waiting; 61 days: expired', R2.ov['inbound:claim'] === 3 && R2.ov['inbound:wait'] === 3 && R2.ov['inbound:expired'] === 1, R2.ov);
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
