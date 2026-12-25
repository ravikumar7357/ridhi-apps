/* VENDORS AND PRINTERS LAID BESIDE THE R-ONE SERVER (24 Dec), through srvRead / srvTry of core/erp-server.js:
 *   screens  Vendor Orders, Vendor Order Requests, History (deliveries), Printer allocation, and the RFD cover of the Production flow
 *   save     the vendor master's own window (name, kind, email, cellphone)
 * The real functions are cut out of the source and run on made-up vendors and SKUs; the server side is its own code (R-one/backend/src/erp) on
 * the same made-up database. What must hold:
 *   - off (the live ERP) or without erp-server.js (the other harnesses): nothing is asked, nothing more is worked out, same screen, same write
 *   - on: STILL the same screen and the same write, also when the server fails, refuses or never answers
 *   - the question passes the server's own check; the same work gives "same", another figure "differs"
 *   - what only the page knows (the flow's test orders and receipts) is left out, and nothing is asked while a list is missing or failed
 *   - a second Save while the server is waited for saves nothing twice
 *   node tests/erp-server-vendors-test.js      (it reads the server's .ts files: Node 22.18 or newer, 22.6+ is started again asked to) */
process.env.TZ = 'Asia/Kolkata';
const fs = require('fs'), path = require('path'), cp = require('child_process'), { pathToFileURL } = require('url');
const APP = process.env.APP_DIR || path.join(__dirname, '..', 'src', 'app'), ERP = path.join(__dirname, '..', '..', '..', '..', 'R-one', 'backend', 'src', 'erp');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' - ' + extra : '')); } };
const wait = ms => new Promise(r => setTimeout(r, ms)), copy = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v))), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const read = f => fs.readFileSync(path.join(APP, f), 'utf8').replace(/\r\n/g, '\n');
/** The text from `a` up to `b` (not with it). A mark that moved is said by name. */
const cut = (src, a, b) => { const i = src.indexOf(a), j = i < 0 ? -1 : src.indexOf(b, i + a.length); if (i < 0 || j < 0) throw new Error('not found in the source: ' + (i < 0 ? a : b)); return src.slice(i, j) + '\n'; };
const fn = (src, name) => cut(src, '\nfunction ' + name + '(', '\n}\n') + '}\n';
const line = (src, start) => cut(src, start, '\n');

const SERVER = read('core/erp-server.js'), DB = read('core/database-read.js'), PV = read('vendors/orders/place-vendor-order.js'), VPT = read('vendors/portal/vendor-portal.js');
const FC = read('flow/flow-core.js'), FCH = read('flow/flow-challan.js'), FD = read('flow/flow-demand.js'), RSA = read('vendors/rfd/rfd-stock-auto.js');
/* The vendor screens share most of their small functions, so they stand together, whole, as on the page. */
const VENDORS = fn(DB, 'ptList') + fn(DB, 'ptDtMs') + line(read('core/gates.js'), 'const obUC =') + cut(read('production/whatsapp.js'), 'const ptIsoDate =', 'function bdEdit(')
  + cut(PV, 'const VENDOR_CATS =', '/** A master list where') + line(PV, 'const voServiceOf =') + line(PV, 'const voIsPrinting =') + line(PV, 'const voKind =')
  + line(VPT, 'const vpEmailKey =') + line(VPT, 'const vpPhone =') + cut(read('people-pay/printer-rates.js'), 'const PR_SERVICES = [', '\n];') + '\n];\n'
  + read('vendors/orders/vendor-orders.js') + '\n' + read('vendors/orders/accept-delivery.js') + '\n' + read('vendors/orders/day-by-day.js') + '\n' + read('vendors/orders/vendor-order-requests.js') + '\n';

const ME = 'made.up@example.test', TODAY = '2026-12-23';

/* ---- the made-up database: what the page reads and what the server reads ---- */
const DBASE = () => ({
  pt_masters: {
    vendor: {
      r0: { code: 'V1', desc: 'Made Up Prints', category: 'Printer', email: 'one@example.test', phone: '9000000001' },
      r1: { code: 'V2', desc: 'Second Prints', category: 'Digital printer', email: '', phone: '9000000002' },
      r2: { code: 'V3', desc: 'Made Up Fillers', category: 'Filling', email: '', phone: '' },
      r3: { code: 'V4', desc: 'Closed Prints', category: 'Printer', active: false },
    },
    fabricType: { f1: { code: 'CAM', desc: 'Cambric', widthIn: 62 } },
  },
  pt_vendorMap: { V1: { email: 'one@example.test', phone: '9000000001', name: 'Made Up Prints' }, V2: { email: 'old@example.test', phone: '9000000077', name: 'Another firm' }, V9: { email: 'gone@example.test', name: 'Gone Prints' } },
  pt_loginDir: { 9000000001: { email: 'one@example.test', name: 'Made Up Prints' } },
  pt_vendorByEmail: { 'one@example,test': { code: 'V1', name: 'Made Up Prints', phone: '9000000001' } },
  pt_masterDB: {
    m1: { sku: 'CPC-01', brand: 'CPC', articleType: 'Tablecloth', subtype: 'Rectangular Tablecloth', color: 'Agate Green', size: '60x90', fabric: 'Cambric', consumption: 2.4 },
    m2: { sku: 'CPC-02', brand: 'CPC', articleType: 'Napkin', subtype: 'Dinner Napkin', color: 'Olive Green', size: '20x20', fabric: 'Cambric', consumption: 0.25 },
    m3: { sku: 'CPC-03', brand: 'CPC', articleType: 'Napkin', subtype: 'Dinner Napkin', color: 'Navy Blue', size: '20x20', fabric: 'No width cloth', consumption: 0.25 },
  },
  pt_vendorOrders: {
    V1: {
      vo1: { id: 'vo1', orderNo: 'VPO-1', orderType: 'cut', status: 'Placed', service: 'Block print', orderDate: '01/12/2026', notes: 'first', lines: [
        /* accepted short, with a return; then waiting (a one-digit day); the stored figure (30) is not what came (28) */
        { lineId: 'a', sku: 'CPC-01', qty: 48, articleSubtype: 'Rectangular Tablecloth', color: 'Agate Green', size: '60x90', vendorQty: 30, deliveryDate: '2026-12-20', deliveries: [
          { qty: 20, date: '05/12/2026', by: 'one@example.test', at: '2026-12-05T10:00:00.000Z', ok: { qty: 18, rej: 1, by: ME, at: '2026-12-06T10:00:00.000Z' } },
          { qty: 10, date: '6/12/2026', by: 'one@example.test', at: '2026-12-06T11:00:00.000Z' }] },
        /* promised, then moved, and late against the last promise */
        { lineId: 'b', sku: 'CPC-02', qty: 30, color: 'Olive Green', size: '20x20', deliveryDate: '2026-12-10', vendorDate: '2026-12-15', vendorDateFirst: '2026-12-12', deliveries: [
          { qty: 12, date: '31/08//2026', by: 'one@example.test', at: '2026-12-07T10:00:00.000Z', ok: { qty: 14, by: ME, at: '2026-12-08T10:00:00.000Z' } }] },
        { lineId: 'c', sku: 'CPC-03', qty: 9, cancelled: true }] },
      vo2: { id: 'vo2', orderNo: 'VPO-2', orderType: 'cut', status: 'Received', orderDate: '20/11/2026', lines: [
        { lineId: 'd', sku: 'CPC-03', qty: 5, deliveries: [{ qty: 5, date: 'no date', by: 'one@example.test', at: '2026-11-25T10:00:00.000Z', ok: { qty: 5, by: ME } }, { qty: 2, date: '26/11/2026', no: { by: ME, at: '2026-11-27T10:00:00.000Z' } }] }] },
    },
    V2: { vo3: { id: 'vo3', orderNo: 'VPO-3', orderType: 'running', status: 'In process', service: 'Digital print', orderDate: '03/12/2026', lines: { x: { lineId: 'e', kind: 'running', fabricType: 'Cambric', color: 'Navy Blue', printDirection: 'Horizontal', meters: 100, deliveries: { p: { qty: 40.5, date: '2026-12-09', by: 'two' } } } } } },
    V3: { vo4: { id: 'vo4', orderNo: 'VPO-4', orderType: 'cut', status: 'Cancelled', service: 'Filling', orderDate: '04/12/2026', lines: [{ lineId: 'f', sku: 'CPC-01', qty: 7 }] } },
    V9: { vo5: { id: 'vo5', orderNo: 'VPO-5', orderType: 'cut', status: 'Placed', orderDate: '02/12/2026', lines: [{ lineId: 'g', sku: 'CPC-04', qty: 11, vendorQty: 3 }] } },
  },
  pt_vendorOrderReqs: {
    q1: { id: 'q1', reqNo: 'VRQ-1', status: 'pending', vendorCode: 'V1', vendorName: 'Made Up Prints', service: 'Block print', orderType: 'cut', requestedBy: ME, requestedAt: '2026-12-20T05:00:00.000Z', lines: [{ lineId: 'a', sku: 'CPC-01', qty: 10, deliveryDate: '2026-12-30' }, { lineId: 'b', sku: 'CPC-02', qty: 4, cancelled: true }] },
    q2: { id: 'q2', reqNo: 'VRQ-2', status: 'approved', vendorCode: 'V2', vendorName: 'Second Prints', sentTo: 'V1', sentToName: 'Made Up Prints', vendorOrderId: 'vo1', vendorOrderNo: 'VPO-1', service: 'Block print', orderType: 'cut', requestedBy: 'other@example.test', requestedAt: '2026-12-01T05:00:00.000Z', lines: [{ lineId: 'a', sku: 'CPC-01', qty: 48 }] },
    q3: { id: 'q3', reqNo: 'VRQ-3', status: 'approved', vendorCode: 'V1', vendorName: 'Made Up Prints', sentTo: 'V1', vendorOrderId: 'vo2', vendorOrderNo: 'VPO-2', orderType: 'cut', requestedBy: ME, requestedAt: '2026-11-20T05:00:00.000Z', lines: [{ lineId: 'd', sku: 'CPC-03', qty: 5 }] },
    q4: { id: 'q4', reqNo: 'VRQ-4', status: 'rejected', rejectReason: 'too many', vendorCode: 'V3', service: 'Filling', orderType: 'cut', requestedBy: 'other@example.test', requestedAt: '2026-12-02T05:00:00.000Z', lines: [{ lineId: 'z', sku: 'CPC-01', qty: 1 }] },
    q5: { id: 'q5', reqNo: 'VRQ-5', status: 'approved', vendorCode: 'V2', vendorName: 'Second Prints', sentTo: 'V2', vendorOrderId: 'vo_gone', vendorOrderNo: 'VPO-9', service: 'Digital print', orderType: 'running', requestedBy: ME, requestedAt: '2026-12-03T05:00:00.000Z', lines: [{ lineId: 'y', kind: 'running', fabricType: 'Cambric', meters: 12.5 }] },
  },
  pt_printers: {
    p1: { name: 'Made Up Prints', tables: 2, vendorCode: 'V1', groups: ['CPC Green'] },
    p2: { name: 'Second Prints', tables: 4, groups: ['CPC Green', 'Blues'] },            // known by its name only
    p3: { name: 'Third Prints', tables: 0, pcsMonth: 500, groups: ['Blues'], active: false },
  },
  pt_blockHave: { p1: { 'CPC|Agate Green': 3 } }, pt_blockNeed: { map: { 'CPC|Agate Green': 5, 'CPC|Olive Green': 2 } },
  pt_colorGroups: { map: { 'CPC|Agate Green': 'CPC Green', 'CPC|Olive Green': 'CPC Green', 'CPC|Navy Blue': 'Blues' } },
});
/** A test order of the Production flow: in the page's list only, never saved, so never on the server. */
const TEST_ORDER = () => ({ virtual: true, vendorCode: 'V1', id: 'test_1', orderNo: 'TEST-VPO', orderType: 'cut', status: 'Placed', orderDate: '22/12/2026', lines: [{ sku: 'CPC-01', qty: 90, deliveries: [{ qty: 90, date: '22/12/2026', by: 'test' }] }] });
/** The lists of the vendor screens read from the made-up database, the way ensureVo and ensureVrq read them. */
function load(E) {
  const d = copy(E.db), T = E.T;
  T.VO.rows = []; Object.entries(d.pt_vendorOrders).forEach(([code, orders]) => Object.values(orders).forEach(o => T.VO.rows.push(Object.assign({ vendorCode: code }, o))));
  if (E.testOrder) T.VO.rows.push(TEST_ORDER());
  Object.assign(T.VO, { map: d.pt_vendorMap, busy: false, err: '', at: 'made up' });
  Object.assign(T.VRQ, { rows: Object.keys(d.pt_vendorOrderReqs).map(k => Object.assign({ _key: k }, d.pt_vendorOrderReqs[k])), busy: false, err: '', at: 'made up' });
}

/** A page holding one screen's code. mode: 'live' | 'test' (the check is on) | 'harness' (erp-server.js is not there at all).
 *  A name the code uses and nobody gave is a function that says '' - but never one of the server check's own names. */
function build(mode, S) {
  const E = { store: {}, sent: [], els: {}, calls: 0, spoil: false, down: null, db: DBASE(), testOrder: true, cap: 40 };
  const el = () => ({ value: '', innerHTML: '', textContent: '', className: '', title: '', style: {}, disabled: false, parentNode: null, classList: { add() {}, remove() {}, toggle() {} },
    querySelector: () => null, querySelectorAll: () => [], addEventListener() {} });
  const real = E.real = Object.assign({
    $: id => E.els[id] || (E.els[id] = el()), nf: String, esc: s => String(s == null ? '' : s), ME: { admin: true, email: ME, tabs: [] }, dToday: () => { E.calls++; return TODAY; },
    console: { warn() {}, info() {}, error() {}, log() {} }, document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null },
    window: { __TEST_ERP: mode === 'test' ? {} : undefined }, AUDIT: { on: true }, spIsVendor: () => false, auditId: () => 'made-up-id-1', vlogCanAccept: () => true,
    auth: { currentUser: { getIdToken: async () => 'tok' } }, setTimeout: (f, ms) => setTimeout(f, Math.min(ms, E.cap)),
    localStorage: { getItem: k => (k in E.store ? E.store[k] : null), setItem: (k, v) => { E.store[k] = String(v); }, removeItem: k => { delete E.store[k]; } },
    PTG: { masters: copy(E.db.pt_masters), mdb: Object.values(copy(E.db.pt_masterDB)), ob: [], busy: false, err: '' },
    mdbOf: sku => Object.values(E.db.pt_masterDB).find(m => m.sku === String(sku || '').trim().toUpperCase()),
    fetch: async (url, init) => { const body = JSON.parse(init.body); E.sent.push({ url, body });
      if (E.down) return E.down(body);
      const out = copy(await S.answer(E, body)); if (E.spoil) E.spoil(out);
      return { status: 200, json: async () => out }; },
  }, S.given ? S.given(E) : {});
  const G = new Proxy({}, {
    has: (t, k) => typeof k === 'string' && (k in real || (!(k in globalThis) && !/^(srv|SRV)/.test(k))),
    get: (t, k) => (typeof k !== 'string' ? undefined : k in real ? real[k] : () => ''),
    set: (t, k, v) => { real[k] = v; return true; } });
  E.T = new Function('G', 'with (G) {\n' + (mode === 'harness' ? '' : SERVER) + '\n' + S.code + '\n;return ' + S.ret + ';\n}')(G);
  if (S.init) S.init(E);
  E.draw = () => E.T.draw();
  /* a box that was only looked at ($ makes it here) and holds nothing is no part of the screen */
  E.look = () => JSON.stringify(Object.keys(E.els).sort().map(k => { const x = E.els[k]; return [k, x.value, x.innerHTML, x.textContent, x.className, x.title]; }).filter(x => x.slice(1).some(Boolean)));
  E.log = () => JSON.parse(E.store.srvLog || '[]');
  E.last = () => E.log().slice(-1)[0] || {};
  return E;
}

/** What must hold for every screen. */
async function screen(name, S) {
  console.log(`== ${name} ==`);
  const make = mode => build(mode, S);
  const H = make('harness'); await H.draw(); await wait(5);
  const L = make('live'); await L.draw(); await wait(110);
  ok('the screen draws its rows', S.drawn.test(H.look()), H.look().slice(0, 300));
  ok('live ERP: nothing is asked and nothing is kept', !L.sent.length && !L.store.srvLog);
  ok('live ERP: the screen is the same, and nothing more is worked out for it', L.look() === H.look() && L.calls === H.calls, L.calls + ' / ' + H.calls);

  const E = make('test'); await E.draw(); const before = E.look(); await wait(110);
  ok('check on: the screen is the same, before and after the answer', before === H.look() && E.look() === H.look());
  ok('check on: one question, to this read', E.sent.length === 1 && E.sent[0].url.endsWith('/erp/read/' + name), JSON.stringify([E.sent.map(s => s.url), E.log()]));
  const chk = S.check(Object.assign({}, (E.sent[0] || {}).body));
  ok('the server\'s own check takes the question', !!chk.q && !chk.error, chk.error);
  ok('the same work: "same"', E.last().kind === 'same' && /^the same, [1-9]/.test(E.last().text), JSON.stringify(E.last()));
  await E.draw(); await E.draw(); await wait(110);
  ok('drawn again with nothing new: not asked again', E.sent.length === 1, String(E.sent.length));
  S.save(E); await E.draw(); await wait(110);
  ok('after a save: asked again, and still the same', E.sent.length === 2 && E.last().kind === 'same', E.sent.length + ' ' + JSON.stringify(E.last()));
  S.refresh(E); await E.draw(); await wait(110);
  ok('after a Refresh in the same minute: asked again', E.sent.length === 3 && E.last().kind === 'same', E.sent.length + ' ' + JSON.stringify(E.last()));
  if (S.search) {
    const type = q => { E.real.$(S.search).value = q; E.draw(); };
    type('CPC-01'); await wait(110);
    ok('after a search: asked with it, for those rows only', E.sent.length === 4 && E.sent[3].body.q.toUpperCase() === 'CPC-01' && E.last().kind === 'same', JSON.stringify([E.sent.length, E.last()]));
    for (let i = 1; i <= 6; i++) type('CPC-0' + i);
    await wait(110);
    ok('six letters typed while one question is open: one question', E.sent.length === 5, String(E.sent.length));
  }

  const X = make('test'); X.spoil = S.spoil; await X.draw(); await wait(110);
  ok('another figure on the server is found, in the row and in the sum', X.last().kind === 'differs' && S.found.every(re => X.last().first.some(d => re.test(d))), JSON.stringify(X.last()));
  ok('…and the screen keeps its own', X.look() === H.look());
  for (const [what, down] of [['cannot be reached', async () => { throw new Error('Failed to fetch'); }], ['refuses', async () => ({ status: 200, json: async () => ({ ok: false, error: 'Not ready yet.' }) })],
    ['sends rows that are no rows', async () => ({ status: 200, json: async () => ({ ok: true, total: 1, rows: null }) })], ['never answers', () => new Promise(() => {})]]) {
    const D = make('test'); D.down = down; let threw = ''; try { await D.draw(); } catch (e) { threw = e.message; }
    await wait(what === 'never answers' ? 90 : 15);
    ok(`the server ${what}: the screen is the same`, !threw && D.look() === H.look() && D.last().kind === 'none' && D.log().length === 1, threw || JSON.stringify(D.log()));
  }
  for (const [what, set] of S.notNow) {
    const D = make('test'); set(D); let threw = ''; try { await D.draw(); } catch (e) { threw = e.message; }
    await wait(60); ok(`not asked: ${what}`, !threw && !D.sent.length && !D.log().length, threw || JSON.stringify([D.sent.length, D.log()]));
  }
  await S.more(make);
}
/** One more look at a screen with something set first: asked once, and the same. */
async function also(what, make, set, more) {
  const E = make('test'); set(E); await E.draw(); await wait(110);
  ok(what, E.sent.length === 1 && E.last().kind === 'same' && (!more || more(E)), JSON.stringify([E.sent.map(s => s.body), E.last()]));
}

(async () => {
  let TS;
  try {
    const get = f => import(pathToFileURL(path.join(ERP, f)).href);
    TS = { vo: await get('reads/vendor-orders.ts'), vr: await get('reads/vendor-order-requests.ts'), vd: await get('reads/vendor-deliveries.ts'), pa: await get('reads/printer-allocation.ts'),
      rc: await get('reads/rfd-cover.ts'), vm: await get('actions/vendor-master.ts'), DryRun: (await get('dry-run.ts')).DryRun };
  } catch (e) {
    const [major, minor] = process.versions.node.split('.').map(Number);
    if (!process.env.ERP_TS_ASKED && (major > 22 || (major === 22 && minor >= 6))) {   // Node 22.6 to 22.17 reads .ts only when asked to
      const r = cp.spawnSync(process.execPath, ['--experimental-strip-types', __filename], { stdio: 'inherit', env: Object.assign({}, process.env, { ERP_TS_ASKED: '1' }) });
      process.exit(r.status === null ? 1 : r.status);
    }
    console.log('  FAIL the server\'s files could not be read (Node 22.6 or newer is needed): ' + e.message); process.exit(1);
  }
  const page = (a, b) => ({ rows: a.rows.slice(b.offset, b.offset + b.limit) });
  const notRead = [['the vendor orders are still read', E => { E.T.VO.busy = true; }], ['the vendor orders could not be read', E => { E.T.VO.err = 'no'; }], ['the logins are not in', E => { E.T.VO.map = null; }],
    ['the vendor master is not in', E => { E.real.PTG.masters = null; }], ['the vendor master could not be read', E => { E.real.PTG.err = 'no'; }], ['the masters are still read', E => { E.real.PTG.busy = true; }]];
  const VRET = '{ VO, VRQ, kpi: k => { VRQ_KPI = k; }, draw: () => ';
  /* a delivery comes in on CPC-02: the page gets a new order object in its list, as after every save there */
  const save = E => { E.db.pt_vendorOrders.V1.vo1.lines[1].deliveries.push({ qty: 6, date: '22/12/2026', by: 'one@example.test', at: '2026-12-22T10:00:00.000Z' });
    E.T.VO.rows = E.T.VO.rows.map(o => (o.id === 'vo1' ? Object.assign({ vendorCode: 'V1' }, copy(E.db.pt_vendorOrders.V1.vo1)) : o)); };

  /* ---------------- Vendor Orders ---------------- */
  const orders = (E, b) => { const a = TS.vo.buildVendorOrders(TS.vo.buildVendorOrdersView(copy(E.db)), TS.vo.checkVendorOrdersQuery(b).q, TODAY); return Object.assign({ ok: true }, a, { total: a.rows.length }, page(a, b)); };
  await screen('vendor-orders', {
    code: VENDORS, ret: VRET + 'renderVo() }', init: load, answer: orders, check: b => TS.vo.checkVendorOrdersQuery(b), search: 'voQ', save, refresh: load,
    drawn: /Made Up Prints[\s\S]*TEST-VPO[\s\S]*VPO-1/,
    spoil: out => { out.rows.find(r => r.key === 'V1/vo1').summary.late += 1; out.totals.pcs.owed += 4; }, found: [/^V1\/vo1 · late: page \d+ \/ server \d+/, /^pieces owed: page \d+ \/ server \d+/],
    notNow: notRead,
    more: async make => {
      let E = make('test'); await E.draw(); await wait(110);
      ok('the flow\'s test order is on the screen, and not in the comparison', /TEST-VPO/.test(E.look()) && E.T.VO.rows.length === 6 && /^the same, 4 row/.test(E.last().text), E.last().text);
      await also('the cards: the same question', make, D => { D.real.$('voView').value = 'cards'; });
      await also('cancelled orders asked for by name', make, D => { D.real.$('voStatus').value = 'Cancelled'; }, D => /1 row/.test(D.last().text));
      await also('one vendor, running cloth: metres apart from pieces', make, D => { D.real.$('voVendor').value = 'V2'; D.real.$('voType').value = 'running'; }, D => /1 row/.test(D.last().text));
      E = make('test'); E.spoil = out => { out.totals.m.delivered = 41; }; await E.draw(); await wait(110);
      ok('another sum of metres is found', E.last().n === 1 && /^metres delivered: page 40.5 \/ server 41/.test(E.last().first[0]), JSON.stringify(E.last()));
    } });

  /* ---------------- Vendor Order Requests ---------------- */
  await screen('vendor-order-requests', {
    code: VENDORS, ret: VRET + 'renderVrq() }', init: load, check: b => TS.vr.checkVrqQuery(b), search: 'vrqQ', save, refresh: load, drawn: /VRQ-1[\s\S]*VRQ-2/,
    answer: (E, b) => { const a = TS.vr.buildVrq(TS.vr.buildVrqView(copy(E.db)), TS.vr.checkVrqQuery(b).q, ME, TODAY); return Object.assign({ ok: true }, a, { total: a.rows.length }, page(a, b)); },
    spoil: out => { out.rows.find(r => r.id === 'q2').progress.owed += 1; out.counts.open += 1; }, found: [/^q2 · vendor order: page /, /^tile open: page 2 \/ server 3/],
    notNow: [...notRead, ['the requests are still read', E => { E.T.VRQ.busy = true; }], ['the requests could not be read', E => { E.T.VRQ.err = 'no'; }]],
    more: async make => {
      await also('a picked tile: the rows behind it, the counts over all', make, D => D.T.kpi('done'), D => D.sent[0].body.kpi === 'done' && /1 row/.test(D.last().text));
      await also('only mine', make, D => { D.real.$('vrqWho').value = 'me'; }, D => /3 row/.test(D.last().text));
      await also('a stage, a kind of work and a vendor', make, D => { D.real.$('vrqStatus').value = 'open'; D.real.$('vrqWork').value = 'Block print'; D.real.$('vrqVendor').value = 'V1'; }, D => /1 row/.test(D.last().text));
    } });

  /* ---------------- History: what came in ---------------- */
  /* what the Production flow puts in by itself: a receipt on its RFD challan */
  const flowRow = { flow: true, day: '21/12/2026', key: '20261221', raw: '21/12/2026', li: 0, di: 0, del: { qty: 5 }, ok: null, key2: 'V1/fl/0/0', vendorCode: 'V1', vendor: 'Made Up Prints', orderNo: 'RFD-1', id: 'fl', run: false, unit: 'pcs', sku: 'CPC-01', fabric: '', colour: '', what: 'flow', qty: 5, by: '', at: '' };
  await screen('vendor-deliveries', {
    code: VENDORS, ret: VRET + 'renderVlog() }', init: load, given: E => ({ flowVlogRows: () => { E.calls++; return [flowRow]; } }), check: b => TS.vd.checkVdQuery(b), search: 'vlQ', save, refresh: load, drawn: /RFD-1[\s\S]*VPO-1/,
    answer: (E, b) => { const a = TS.vd.buildVd(TS.vd.buildVdView(copy(E.db)), TS.vd.checkVdQuery(b).q); return Object.assign({ ok: true }, a, page(a, b)); },
    spoil: out => { out.rows.find(r => r.key === 'V1/vo1/0/0').accepted.qty = 19; out.tiles.returned += 1; }, found: [/^V1\/vo1\/0\/0 · kept: page 18 \/ server 19/, /^tile returned: page 1 \/ server 2/],
    notNow: [...notRead, ['the Master Database is not in (the square metres)', E => { E.real.PTG.mdb = null; }]],
    more: async make => {
      const E = make('test'); await E.draw(); await wait(110);
      ok('the flow\'s receipt and the test order are on the screen, and not in the comparison', /TEST-VPO/.test(E.look()) && /^the same, 6 row/.test(E.last().text), E.last().text);
      await also('a window with nothing in it: also compared', make, D => { D.real.$('vlFrom').value = '2027-01-01'; }, D => /^the same, 0 row/.test(D.last().text));
      await also('dates, as the server wants them', make, D => { D.real.$('vlFrom').value = '2026-12-05'; D.real.$('vlTo').value = '2026-12-09'; }, D => D.sent[0].body.from === '2026-12-05' && /3 row/.test(D.last().text));
      for (const [state, n] of [['pending', 2], ['accepted', 3], ['short', 1], ['returned', 1], ['never', 1]]) await also(`only "${state}"`, make, D => { D.real.$('vlState').value = state; }, D => D.last().text.startsWith(`the same, ${n} row`));
    } });

  /* ---------------- Printer allocation ---------------- */
  const now = new Date(), thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
  const work = () => [{ sku: 'CPC-01', qty: 5000, pendingMake: 4100, printer: 'Second Prints' }, { sku: 'CPC-02', qty: 900, pendingMake: 900, printer: '' }, { sku: 'CPC-03', qty: 70, pendingMake: 70, printer: 'Made Up Prints' }];
  const loadPal = E => { const d = copy(E.db); load(E);
    Object.assign(E.T.PAL, { groups: Object.assign({ live: {} }, d.pt_colorGroups), need: Object.assign({ info: {} }, d.pt_blockNeed), have: d.pt_blockHave, printers: Object.entries(d.pt_printers).map(([key, v]) => Object.assign({ key }, v)), busy: false, err: '' }); };
  await screen('printer-allocation', {
    code: VENDORS + read('vendors/printing/printer-allocation.js') + '\n' + read('vendors/printing/printer-capacity.js'),
    ret: `{ VO, VRQ, PAL, draw: () => ensurePal(), plan: () => palPlan(palDesigns().filter(d => d.live)) }`,
    given: E => ({ ordLines: () => { E.calls++; return E.work; }, ptHas: () => true, PT_NONE: [], REPL: {},
      renderPal: () => { const p = E.T.plan(); E.real.$('palTable').innerHTML = JSON.stringify([p.rows.map(r => [r.group.name, r.short, r.picks]), [...p.load], [...p.cap]]); } }),
    init: E => { E.work = work(); E.testOrder = false;
      E.db.pt_vendorOrders.V1.old = { id: 'old', orderType: 'cut', status: 'Received', lines: [{ sku: 'CPC-01', qty: 1000, deliveries: [{ qty: 1000, date: '10/10/2026' }] }] };
      E.db.pt_vendorOrders.V2.now = { id: 'now', orderType: 'cut', status: 'Placed', lines: [{ sku: 'CPC-02', qty: 800, deliveries: [{ qty: 300, date: thisMonth }, { qty: 500, date: '2026-10-02' }] }] };
      loadPal(E); },
    answer: (E, b) => TS.pa.buildPrinterAllocation(TS.pa.readRegisters(copy(E.db)), TS.pa.checkQuery(b).q, new Date()), check: b => TS.pa.checkQuery(b),
    drawn: /CPC Green[\s\S]*Made Up Prints/,
    save: E => { E.db.pt_printers.p1.tables = 3; loadPal(E); }, refresh: loadPal,
    spoil: out => { out.rows[0].cap.pcs += 1; out.plan[0].picks[0].pcs -= 7; out.totals.load -= 7; }, found: [/^p1 · capacity pcs: page \d+ \/ server \d+/, /^group CPC Green: page .* \/ server /, /^total load: page \d+ \/ server \d+/],
    notNow: [...notRead, ['the printers could not be read', E => { E.T.PAL.err = 'no'; }], ['the order book is not in', E => { E.real.ptHas = () => false; }],
      ['a test order has deliveries (they raise the page\'s capacity only)', E => { E.testOrder = true; loadPal(E); }], ['no colour group at all', E => { E.work = []; E.real.PTG.mdb = []; }]],
    more: async make => {
      const E = make('test'); await E.draw(); await wait(110); const b = E.sent[0].body;
      ok('the groups go with the question, and every printer comes back', b.paged === true && b.groups.length === 2 && b.groups.every(g => g.designs.length && Array.isArray(g.now)) && /^the same, 3 row/.test(E.last().text), JSON.stringify([b, E.last()]));
      await also('a design that was stopped is no work on either side', make, D => { D.T.PAL.groups.live['CPC|Navy Blue'] = false; }, D => D.sent[0].body.groups.length === 1);
      await also('a group nobody was given', make, D => { D.db.pt_printers.p2.groups = ['CPC Green']; loadPal(D); });
    } });

  /* ---------------- RFD cover: the function is there; the one line that calls it belongs in flow/flow-view.js ---------------- */
  const SH = 'Sheeting 72', plan = (metres, qty) => ({ qty, fabric: { name: SH, metres } });
  const fl = (key, orderNo, orderDate, s) => ({ r: { orderNo, orderDate, sku: 'CPC-0' + key.length, qty: 99 }, s: Object.assign({ key, bucket: 'demand', needFab: true, route: 'stitch' }, s) });
  const last = metres => fl('L460', 'ORD-0460', '2026-11-15', { plan: plan(metres, 50) });
  await screen('rfd-cover', {
    code: cut(read('production/whatsapp.js'), 'const ptIsoDate =', 'function bdEdit(') + cut(FC, 'const flowInView =', 'const flowKey =') + line(FC, 'const flowPrinted =') + line(FC, 'function flowTestsOn()') +fn(FC, 'flowRemFrac') + line(read('flow/flow-ppc.js'), 'const flowR2 =')
      + fn(FCH, 'flowFabOwed') + fn(FCH, 'flowToPrint') + line(FCH, 'const flowChFromShelf =') + cut(FD, 'const flowFabKey =', '/* ---- SEND TO CUTTING') + line(RSA, 'const fabKey =') + line(RSA, 'let FAB_AUTO =') + fn(RSA, 'fabRfdStart') + fn(read('vendors/rfd/rfd-requirements.js'), 'rfdSrvCheck'),
    ret: `{ FAB_AUTO, draw: () => { $('flTable').innerHTML = JSON.stringify(flowRfdCover()); if (typeof srvOn === 'function' && srvOn('rfd-cover')) rfdSrvCheck(); } }`,
    given: E => { E.D = { rows: [{ r: { orderNo: 'H-1', orderDate: '2026-01-01' }, s: { key: 'H1', bucket: 'cut', route: 'stitch', plan: plan(80, 10), demand: { fabricReady: { what: SH, metres: 80 } } } },
        last(150), fl('L450', 'ORD-0450', '2026-11-10', { route: 'inhouse', plan: plan(300, 100), fabSent: 100 }), fl('L1001', 'SHP-1001', '2026-11-28', { plan: plan(96, 40) })] };
      return { FLOW_ON: true, FLOW: { ppc: {}, dem: {}, ch: { C1: { no: 'C1', date: '2026-11-05', lines: [{ fabric: 'sheeting 72 ', metres: 120 }] } }, at: 1, busy: null, err: '', readErr: [] }, FGI: { rows: [], err: '' }, QC: { checks: [] }, RFD: { decisions: {} },
        GD: { state: () => 'ok', rfdShelf: () => 0, rfdOpened: () => '' }, FAB: { rows: [{ txnType: 'OPENING_RFD', fabricType: SH, qty: 620, createdAt: '2026-10-01T05:00:00.000Z' }], busy: false, err: '' },
        fabStockOf: (f, state) => (state === 'RFD' ? 620 : 0), flowRows: () => { E.calls++; return E.D.rows; } }; },
    answer: (E, b) => TS.rc.buildRfdCover({ rows: copy(E.D.rows), challans: copy(E.real.FLOW.ch), demand: copy(E.real.FLOW.dem), stock: { deskRead: true, ledgerRfd: { 'sheeting 72': 620 }, ledgerStartDay: { 'SHEETING 72': '2026-10-01' } } }, TS.rc.checkQuery(b).q),
    check: b => TS.rc.checkQuery(b), drawn: /L460\W+name\W+Sheeting 72\W+need\W+150\W+avail\W+124\W+short\W+26\W/,
    save: E => { E.D.rows = E.D.rows.map(x => (x.s.key === 'L460' ? last(170) : x)); }, refresh: E => { E.real.FLOW.at++; },
    spoil: out => { out.rows.find(l => l.key === 'L460').short = 30; out.fabrics[0].short = 30; }, found: [/^L460 · short: page 26 \/ server 30/, /^SHEETING 72 short: page 26 \/ server 30/],
    notNow: [['the flow is still read', E => { E.real.FLOW.busy = Promise.resolve(); }], ['the rest was never read', E => { delete E.real.FLOW.readErr; }], ['one of the lists could not be read', E => { E.real.FLOW.readErr = ['store stock (no)']; }],
      ['the order book could not be read', E => { E.real.PTG.err = 'no'; }], ['the fabric ledger is empty (it may have failed to read)', E => { E.real.FAB.rows = []; }], ['the RFD office could not be read', E => { E.T.FAB_AUTO.err = 'no'; }],
      ['the Greige Desk is not read on this computer', E => { E.real.GD.state = () => 'busy'; }], ['test lines are shown', E => { E.store.flowTests = '1'; }]],
    more: async make => {
      let E = make('test'); E.spoil = out => { out.stockKnown = false; out.stockNote = 'desk not read'; }; await E.draw(); await wait(110);
      ok('the server without the stock says that, and no figures', E.last().n === 1 && E.last().first[0] === 'the server does not know the stock: desk not read', JSON.stringify(E.last()));
      E = make('test'); E.spoil = out => { out.fabrics.push({ name: 'Voil 92', stock: 1 }); }; await E.draw(); await wait(110);
      ok('a fabric only the server has is found', E.last().n === 1 && E.last().first[0] === 'VOIL 92: only on the server', JSON.stringify(E.last()));
    } });

  /* ---------------- the save: Vendor master ---------------- */
  console.log('== vendor-master ==');
  const at = (db, p) => String(p).split('/').filter(Boolean).reduce((v, k) => (v == null ? undefined : v[k]), db);
  const put = (db, p, v) => { const seg = String(p).split('/'), end = seg.pop(); let n = db; seg.forEach(k => { if (n[k] == null) n[k] = {}; n = n[k]; }); if (v == null) delete n[end]; else n[end] = copy(v); };
  /** The action run for real on a copy of the made-up database, by the server's own trial code (dry-run.ts). */
  const trial = async (E, body) => {
    if (!body.op) return { ok: false, error: 'only the save is asked here' };      // after a save the page draws Vendor Orders again, which asks its own read
    const dry = new TS.DryRun(async todo => { const d = copy(E.db); return todo({ query: async (text, a) => {
      if (/core\.rt_get/.test(text)) return [{ v: copy(at(d, a[0])) }];
      if (/core\.rt_(cas|save)/.test(text)) throw new Error('a trial sent a save to the database');
      if (/pg_advisory_xact_lock|set_config\('statement_timeout'/.test(text)) return [{}];
      throw new Error('the made-up database does not know: ' + text);
    } }); });
    try { const answer = await TS.vm.vendorMaster(ME, body, { tx: dry.tx, perms: async () => ({ admin: true }), now: () => Date.now() }); return { ok: true, dryRun: true, answer, changes: dry.changes }; }
    catch (e) { return { ok: false, code: 'refused', error: e.message }; }
  };
  const VM = { code: VENDORS + 'let PTD = null;\n' + cut(read('vendors/orders/change-remove.js'), 'let VO_ASKING = false;', '/** The question for one change of one order') + read('vendors/portal/vendor-master.js'), ret: '{ VO, VRQ, save: () => vmSave(), WAIT: VM_WAIT }', init: load, answer: trial,
    given: E => { E.writes = []; E.boxes = {};
      Object.entries(E.db.pt_masters.vendor).forEach(([k, v]) => { if (v.active !== false) ['desc', 'category', 'email', 'phone'].forEach(f => { E.boxes[f + '|' + k] = { value: v[f] || '' }; }); });
      return { PTG: { masters: { vendor: Object.fromEntries(Object.entries(copy(E.db.pt_masters.vendor)).map(([k, v]) => [k, Object.assign({ _key: k }, v)])) }, busy: false, err: '' },
        document: { addEventListener() {}, querySelectorAll: () => [], querySelector: q => { const m = q.match(/^\[data-vm="(\w+)"\]\[data-k="(\w+)"\]$/); return (m && E.boxes[m[1] + '|' + m[2]]) || null; } },
        ptPatch: async up => { if (E.failWrite) throw new Error('offline'); E.writes.push(copy(up)); Object.keys(up).forEach(p => put(E.db, p, up[p])); } }; } };
  const SAVES = [
    ['a vendor renamed, with its own login rows', B => { B['desc|r0'].value = ' Made Up Printers '; }, ['pt_masters/vendor/r0/desc', 'pt_vendorMap/V1/name', 'pt_loginDir/9000000001/name', 'pt_vendorByEmail/one@example,test/name']],
    ['a vendor renamed whose login rows are another firm\'s', B => { B['desc|r1'].value = 'Second Printers'; }, ['pt_masters/vendor/r1/desc']],
    ['kind, email and cellphone of two vendors', B => { B['category|r2'].value = 'Embroidery'; B['email|r2'].value = 'Three@Example.test'; B['phone|r2'].value = '+91 90000 00003'; B['email|r1'].value = 'two@example.test'; },
      ['pt_masters/vendor/r1/email', 'pt_masters/vendor/r2/category', 'pt_masters/vendor/r2/email', 'pt_masters/vendor/r2/phone']],
    ['a cellphone and an email cleared', B => { B['phone|r0'].value = ''; B['email|r0'].value = ''; }, ['pt_masters/vendor/r0/email', 'pt_masters/vendor/r0/phone']],
  ];
  /* the page stamps the moment of saving, the only thing that may differ between two runs */
  const noTime = w => w.map(up => Object.fromEntries(Object.entries(up).filter(([p]) => !p.endsWith('/modifiedAt'))));
  const run = async (mode, set, more) => { const E = build(mode, VM); if (more) more(E); set(E.boxes); try { E.ret = await E.T.save(); } catch (e) { E.ret = 'threw: ' + e.message; } E.end = [E.ret, noTime(E.writes), E.real.$('voMsg').textContent]; return E; };
  const asks = E => E.sent.filter(x => x.url.includes('/erp/dry/')), said = E => E.log().filter(l => l.name === 'vendor-master').slice(-1)[0] || {};
  const answers = { 'is down': async () => { throw new Error('Failed to fetch'); }, 'never answers': () => new Promise(() => {}), 'says no': async () => ({ status: 200, json: async () => ({ ok: false, code: 'refused', error: 'No.' }) }),
    'would write something else': async () => ({ status: 200, json: async () => ({ ok: true, dryRun: true, changes: [{ k: 'put', p: 'pt_other/1', v: { a: 1 } }] }) }) };
  for (const [what, set, paths] of SAVES) {
    const H = await run('harness', set), off = await run('live', set), on = await run('test', set);
    const wrote = Object.keys(off.writes[0] || {}).filter(p => !/\/modified(At|By)$/.test(p)).sort();
    ok(`${what}: off, one write of these places, nothing asked`, off.ret === '' && off.writes.length === 1 && same(wrote, paths.slice().sort()) && !off.sent.length && !off.log().length && same(H.end, off.end), JSON.stringify([off.end, H.end]));
    ok('on: the same write and the same words', same(on.end, off.end), JSON.stringify([on.end, off.end]));
    const body = Object.assign({}, (asks(on)[0] || {}).body);
    ok('asked once, at the trial address, and the action\'s own check takes it', asks(on).length === 1 && asks(on)[0].url.endsWith('/erp/dry/vendor-master') && body.op === 'save' && TS.vm.checkVm(body) === '', JSON.stringify(body) + TS.vm.checkVm(body));
    ok('the action, run for real, writes the same', said(on).kind === 'same', JSON.stringify(said(on)));
    for (const [how, down] of Object.entries(answers)) {
      const D = await run('test', set, E => { E.down = down; });
      ok(`the server ${how}: the page saves the same`, same(D.end, off.end) && said(D).kind === (/down|never/.test(how) ? 'none' : 'differs'), JSON.stringify([D.end, said(D)]));
    }
  }
  {
    const E = await run('test', B => { B['email|r0'].value = 'not an address'; }), N = await run('test', () => {});
    ok('a box the page refuses, or nothing changed: nothing asked, nothing written', /is not an email address/.test(E.ret) && N.ret === 'Nothing was changed.' && !E.sent.length && !E.writes.length && !N.sent.length && !N.writes.length, JSON.stringify([E.ret, N.ret]));
    const X = await run('test', SAVES[0][1], D => { D.spoil = out => { out.changes[0].v = 'Another name'; }; });
    ok('another value on the server is found', said(X).kind === 'differs' && X.writes.length === 1, JSON.stringify(said(X)));
  }
  {
    let open; const gate = new Promise(r => { open = r; });
    const E = build('test', VM); E.cap = 5000; E.down = async () => { await gate; return { status: 200, json: async () => ({ ok: true, dryRun: true, changes: [] }) }; };
    E.boxes['desc|r0'].value = 'First name'; const a = E.T.save(); await wait(10);
    E.boxes['desc|r0'].value = 'Second name'; const b = await E.T.save();             // the window closed, opened again and saved
    ok('a second Save during the wait is told to wait and writes nothing', b === E.T.WAIT && !E.writes.length && asks(E).length === 1, JSON.stringify([b, E.writes]));
    open(); const r = await a;
    ok('…the first is saved, once', r === '' && E.writes.length === 1 && E.writes[0]['pt_masters/vendor/r0/desc'] === 'First name', JSON.stringify([r, E.writes]));
    ok('…and the next Save goes through', (await E.T.save()) === '' && E.writes.length === 2 && E.db.pt_masters.vendor.r0.desc === 'Second name');
  }
  {
    const bad = E => { E.failWrite = true; }, a = await run('live', SAVES[0][1], bad), b = await run('test', SAVES[0][1], bad);
    b.failWrite = false; const again = await b.T.save();
    ok('a write that fails says so as before, and can be saved again', a.ret === 'threw: offline' && b.ret === a.ret && again === '' && b.writes.length === 1, JSON.stringify([a.ret, b.ret, again]));
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  FAIL the test itself stopped: ' + (e.stack || e)); process.exit(1); });
