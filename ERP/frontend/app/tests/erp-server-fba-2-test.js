/* THE SERVER CHECK OF THE SHOPIFY PRODUCTION LINE (25 Dec): a line given to a printer or taken off, the printing recorded, a quilt's own
 * counters, the quilt team, the hand-over to shipping and the shipping team's receipt (orders/order-console.js,
 * orders/production-to-shipping.js, shopify/bulk-entry.js). The real functions of the page run on made-up orders, SKUs and people; the
 * order lines are worked out by the page's own ordLinesBuild. What must hold:
 *   1. with the check off nothing is asked, and the page writes what it writes
 *   2. with it on the page writes exactly the same, whatever the server does
 *   3. the action (run for real on a copy of the made-up database, by the server's own trial code) agrees with the page: "same" in the log;
 *      a figure that is not the same there is found
 *   4. a second press while the server is waited for never saves twice; a line changed meanwhile is not written over
 *   node tests/erp-server-fba-2-test.js */
process.env.TZ = 'Asia/Kolkata';
const fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process');
const { pathToFileURL } = require('url');
const { whole, line, between, DATE_RULES, appFile } = require('./fgfix-load');
const ERP = path.join(__dirname, '..', '..', '..', '..', 'R-one', 'backend', 'src', 'erp'), PAGE = path.join(__dirname, '..', 'public', 'index.html');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' - ' + String(extra).slice(0, 1500) : '')); } };
const copy = v => (v === undefined || v === null ? null : JSON.parse(JSON.stringify(v)));
const tick = ms => new Promise(r => setTimeout(r, ms || 5));
const plain = v => JSON.stringify(v === undefined ? null : v);
const same = (a, b) => plain(a) === plain(b);
const NAME = 'shopify-production', OC = 'orders/order-console.js', PS = 'orders/production-to-shipping.js', BE = 'shopify/bulk-entry.js', LU = 'core/lookups.js', LA = 'core/look-alike-skus.js', VO = 'vendors/orders/vendor-orders.js';

/* ---- a made-up database ---- */
const parts = p => String(p).split('/').filter(Boolean);
const at = (db, p) => parts(p).reduce((v, k) => (v == null ? undefined : v[k]), db);
const put = (db, p, v) => { const seg = parts(p), last = seg.pop(); let n = db; seg.forEach(k => { if (n[k] == null) n[k] = {}; n = n[k]; }); if (v === null || v === undefined) delete n[last]; else n[last] = copy(v); };
const NOW = Date.UTC(2026, 11, 22, 5, 30), ME = 'lead@example.test';     // 22 Dec 2026, 11:00 in India
class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } }
const ago = d => new Date(NOW - d * 864e5).toISOString();
const ord = (id, orderNo, sku, qty, more) => ({ [id]: Object.assign({ id, orderNo, sku, qty, orderDate: '2026-12-01', openedAt: ago(5) }, /^SHP-/.test(orderNo) ? { src: 'SHP', shopOrderNo: '#' + orderNo.slice(4), brand: 'Shop A', shopImg: 'https://img.example.test/' + id } : {}, more) });
const made = (id, orderNo, sku, n) => ({ id, orderNo, sku, issuePieces: n, receivedPieces: n });
const vline = (orderNo, sku, qty, more) => Object.assign({ lineId: 'ln_shop_' + orderNo + '__' + sku, shopKey: orderNo + '__' + sku, shopOrderNo: orderNo, kind: 'cut', sku, qty, priority: 'P1', dispatchedQty: 0 }, more);
const standing = (code, name, lines) => ({ ['vpo_shop_' + code]: { id: 'vpo_shop_' + code, orderNo: 'VPO-SHOP-' + code, orderType: 'cut', status: 'Placed', orderDate: '01/12/2026', vendorName: name, demandSource: 'shopify', createdAt: ago(20), createdBy: 'x', lines } });
const DB = {
  pt_orderBook: Object.assign({}, ord('a', 'SHP-R1', 'RTC10-60', 3), ord('b', 'SHP-R1', 'QLT5-90', 2), ord('c', 'SHP-R2', 'RPC7-18', 2, { itemName: 'Leaf cover' }),
    ord('d', 'SO-7', 'RTC10-60', 6, { brand: 'Buyer B', itemName: 'Table cover ' }), ord('e', 'SHP-R3', 'RTC11-60', 5, { pcs: 5, color: 'Teal' }), ord('f', 'SHP-R4', 'RTC10-60', 5),
    ord('g', 'SHP-R5', 'RTC10-60', 2), ord('h', 'SHP-R6', 'RTC10-60', 1), ord('i', 'SHP-R8', 'QLT5-90', 1), ord('j', 'SHP-R9', 'RTC10-60', 4), ord('k', 'SHP-R9', 'RTC10-60', 2)),
  /* RPC7-18 has no pack in the master: the page reads a pillow cover as a pair. RTC11-60 is not in it: it looks like RTC10-60. */
  pt_masterDB: { m1: { sku: 'RTC10-60', articleType: 'Tablecloth', subtype: 'Plain', color: 'Red', size: '60x60', brand: 'RBP', packOf: '1' },
    m2: { sku: 'QLT5-90', articleType: 'Quilt', subtype: 'Hand quilt', color: 'Blue', size: '90x90', brand: 'RBP', packOf: '1' }, m3: { sku: 'RPC7-18', articleType: 'Pillow cover', subtype: 'Plain', color: 'Green ', size: '18x18' } },
  pt_customSkus: { c1: { sku: 'RTC11-60', articleType: 'Custom cloth', color: 'Custom colour', packOf: '1' } },
  pt_masters: { vendor: { v1: { code: 'V1', desc: 'Print House', category: 'Printer', active: true }, v2: { code: 'V2', desc: 'Block Two', category: 'Digital printer', active: true },
    v3: { code: 'V3', desc: 'Embro Works', category: 'Embroidery', active: true }, v5: { code: 'V5', name: 'New Printer', category: 'Screen printer' } } },
  /* open Job Work entries, and completed ones, which are kept by day */
  pt_baseData: { b1: made('b1', 'SHP-R1', 'RTC10-60', 2), b9: made('b9', 'SHP-R9', 'RTC10-60', 6) },
  pt_baseDone: { '2026-12-01': { b2: made('b2', 'SHP-R1', 'RTC10-60', 1), b4: made('b4', 'SHP-R4', 'RTC10-60', 3) }, '2026-12-02': { b3: made('b3', 'SHP-R2', 'RPC7-18', 4) } },
  pt_qcChecks: { q1: { id: 'q1', orderNo: 'SHP-R1', sku: 'RTC10-60', ok: 3 }, q3: { id: 'q3', orderNo: 'SHP-R2', sku: 'RPC7-18', ok: 4 }, q4: { id: 'q4', orderNo: 'SHP-R4', sku: 'RTC10-60', ok: 3 }, q9: { id: 'q9', orderNo: 'SHP-R9', sku: 'RTC10-60', ok: 6 } },
  pt_shopProd: {
    'SHP-R2__RPC7-18': { orderNo: 'SHP-R2', sku: 'RPC7-18', handedQty: 1, handLog: [{ qty: 1, at: ago(2), by: 'x' }] },
    'SO-7__RTC10-60': { orderNo: 'SO-7', sku: 'RTC10-60', printer: 'V1', assignedAt: ago(4), assignedBy: 'x', cut: 1 },
    'SHP-R5__RTC10-60': { orderNo: 'SHP-R5', sku: 'RTC10-60', handedAt: ago(1), handedBy: 'x', shortClose: { done: 1, of: 2, why: 'one torn', by: 'x', at: ago(1) } },
    'SHP-R6__RTC10-60': { orderNo: 'SHP-R6', sku: 'RTC10-60', printer: 'V2', assignedAt: ago(4), assignedBy: 'x' },
    'SHP-R8__QLT5-90': { orderNo: 'SHP-R8', sku: 'QLT5-90', quiltAt: ago(3), quiltBy: 'x', cut: 1, issued: 1 } },
  pt_vendorOrders: { V1: standing('V1', 'Print House', [vline('SO-7', 'RTC10-60', 6, { dispatchedQty: 2, deliveries: [{ qty: 2, at: ago(1) }] }), vline('SHP-OLD', 'RTC10-60', 3)]), V2: standing('V2', 'Block Two', [vline('SHP-R6', 'RTC10-60', 1)]) },
};

/* ---- the server ---- */
let SERVER = null;      // { DryRun, run, check, deps }, once imported
async function loadServer() {
  const get = f => import(pathToFileURL(path.join(ERP, f)).href);
  const act = await get('actions/shopify-production.ts'), out = { DryRun: (await get('dry-run.ts')).DryRun, run: act.shopifyProduction, check: act.checkShop, deps: {} };
  /* the two page lookups as the server has them: the BUILT page (public/index.html) on the same made-up registers */
  if (fs.existsSync(PAGE)) {
    const { JobWorkPage, jobWorkPageSources } = await get('job-work-page.ts');
    const none = Object.fromEntries(jobWorkPageSources.map(k => [k, null]));      // every register it asks for; the ones not made up are empty
    const jw = new JobWorkPage({ cache: { refresh: async () => [], complete: true, data: Object.assign(none, copy(DB)) }, page: () => ({ path: PAGE }), now: () => NOW });
    await jw.ready();
    out.deps = { orderLine: jw.orderLine, guessOf: jw.guessOf };
  }
  return out;
}
/** The action run for real on a copy of the made-up database, by the server's own trial code (dry-run.ts). */
async function trial(body, db, me) {
  const tx = async work => {
    const d = copy(db);
    return work({ query: async (text, a) => {
      if (/core\.rt_get/.test(text)) {
        const v = at(d, a[0]);      // asked by a field: the first level only, as the real one
        return [{ v: copy(a[1] ? Object.fromEntries(Object.entries(v || {}).filter(([, r]) => r && String(r[a[1]]) === String(JSON.parse(a[2])))) : v) }];
      }
      if (/core\.rt_(cas|save)/.test(text)) throw new Error('a trial sent a save to the database');
      if (/pg_advisory_xact_lock|set_config\('statement_timeout'/.test(text)) return [{}];
      throw new Error('the made-up database does not know: ' + text);
    } });
  };
  const dry = new SERVER.DryRun(tx);
  try { const answer = await SERVER.run(me.email, body, Object.assign({ tx: dry.tx, perms: async () => me, now: () => NOW }, SERVER.deps)); return { ok: true, dryRun: true, answer, changes: dry.changes }; }
  catch (e) { return { ok: false, code: 'refused', error: e.message }; }
}

/* ---- the page ---- */
/* shopify/bulk-entry.js belongs to another lane. Until its own check is in, spQuiltHand is tried with exactly the two lines asked for it. */
const QUILT = (() => {
  const src = whole(BE, 'spQuiltHand');
  if (/spAsk\(/.test(src)) return { src, there: true };
  const a = '  if (!spKeySafe(key)) return \'That order and SKU cannot be made into a database key.\';\n', b = '  try { await ptPut(\'pt_shopProd/\' + key, rec); }\n';
  if (!src.includes(a) || !src.includes(b)) throw new Error('spQuiltHand has changed: its two lines have no place any more');
  return { there: false, src: src.replace(a, () => a + '  if (typeof srvOn === \'function\' && SP_ASKING.has(key)) return SP_WAIT;\n').replace(b, () => `  if (typeof srvOn === 'function' && srvOn('shopify-production')) {
    const no = await spAsk([key], { op: 'quilt', orderNo: rec.orderNo, sku: rec.sku, on: !!on }, () => ({ ['pt_shopProd/' + key]: rec }));
    if (no) return no;
  }
` + b) };
})();
const CODE = [appFile('core/erp-server.js'), DATE_RULES(), line('core/gates.js', 'const obUC'), line('core/database-read.js', 'const ptNum'), whole('core/database-read.js', 'ptList'),
  between(LU, 'let MDB_IX', '/** The master row for a SKU'), line(LU, 'const mdbOf = '), between(LU, 'const obKeyOf', '/** Pieces QC scrapped on a line'), between(LU, 'const obIsShop', '/** How many sets or packs'), whole(LU, 'obShopUnits'),
  between(LA, 'const skuParts', 'function obLines()'), between(LA, 'let CUST_IX', '/** Read the Custom SKUs list once'), line(LA, 'const cutSkuOf'),
  whole('production/job-work-entry.js', 'obPressQty'), between('orders/vendor-holdings.js', 'let ORDCNAME_IX', 'function ordBrandOf('),
  line(VO, 'const voMasterRow'), line(VO, 'const spIsPrinterCode'), between(VO, 'const voName = c =>', 'const voKnown'), between('vendors/orders/place-vendor-order.js', 'const voTodayDMY', '/* ---- the form'),
  whole(OC, 'ordCutReq'), line(OC, 'const ORD_THRESHOLD'), line(OC, 'let ORD_IX'), between(OC, 'const spKey = ', '/**\n * Hand a line to the shipping team'),
  between('orders/order-console-table.js', 'function spIsQuilt(', '/* ---- Shopify work, written into'), between(PS, 'const MTO_DAYS', '/**\n * A date as the registers write it'), whole(PS, 'pdIso'), QUILT.src,
  ';this.T = { srvLog, spSave, spAssign, spPrint, spHandover, shpReceive, shpReceiveWrite, spQuiltHand, ordLines, asking: () => SP_ASKING.size };'].join('\n');
/** One page. o: { on, server: 'real' | 'down' | 'silent' | 'refuses' | 'other' | a function, twist(db): what the server holds instead, me, why (typed at the short close) } */
function page(o) {
  const db = copy(DB), store = {}, nothing = () => {}, S = { db, events: [], sent: [], prompts: 0 }, me = Object.assign({ email: ME }, o.me || { admin: true });
  const write = (w, p, v) => S.events.push({ w, p, v: copy(v) });
  const base = Object.assign({}, db.pt_baseData, ...Object.values(db.pt_baseDone));
  const ctx = {
    console: { warn: nothing, info: nothing, log: nothing }, Date: Clock, nf: v => Number(v).toLocaleString('en-US'), AbortController, clearTimeout,
    setTimeout: (f, ms) => setTimeout(f, Math.min(ms, o.server === 'silent' ? 40 : 20000)), AUDIT: { on: true }, auditId: () => 'mj2k4x9a_q7w3zt', auth: { currentUser: { getIdToken: async () => 'tok' } },
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } }, window: { __TEST_ERP: o.on ? {} : undefined },
    ME: me, VP: {}, ORD: {}, VO: { rows: null }, MDBX: { custom: Object.values(db.pt_customSkus) }, PT: { base: Object.values(base), cut: [] },
    PTG: { ob: Object.values(db.pt_orderBook), mdb: Object.values(db.pt_masterDB), masters: db.pt_masters, press: [], qc: Object.values(db.pt_qcChecks), shopProd: copy(db.pt_shopProd) },
    ptCanEdit: () => !!(me.admin || me.prodEdit), PT_NO_EDIT: 'no right', renderOrd: nothing, wpRefuse: why => why, flowOwnsOrder: () => false, flowOwnsMsg: String,
    obCutQty: () => 0, flowRejOf: () => ({ scrap: 0 }), prompt: () => { S.prompts++; return o.why === undefined ? 'customer cancelled the rest' : o.why; },
    ptGet: async p => { S.events.push({ w: 'get', p }); await tick(1); return copy(at(db, p)); },
    ptPut: async (p, v) => { write('put', p, v); put(db, p, v); }, ptDelete: async p => { write('delete', p, null); put(db, p, null); },
    ptPatch: async m => { write('patch', '', m); Object.keys(m).forEach(p => put(db, p, m[p])); },
    fetch: async (url, init) => {
      const body = JSON.parse(init.body); let a;
      S.events.push({ w: 'ask' }); S.sent.push({ url, body });
      if (typeof o.server === 'function') a = await o.server(body);
      else if (o.server === 'down') throw new Error('Failed to fetch');
      else if (o.server === 'silent') a = await new Promise(() => {});
      else if (o.server === 'refuses') a = { ok: false, code: 'refused', error: 'No.' };
      else if (o.server !== 'real' || !SERVER) a = { ok: true, dryRun: true, changes: [{ k: 'put', p: 'pt_other/1', v: { a: 1 } }] };
      else { const held = copy(db); if (o.twist) o.twist(held); a = await trial(body, held, me); }
      return { status: 200, json: async () => copy(a) };
    },
  };
  vm.createContext(ctx);
  vm.runInContext(CODE, ctx);
  return Object.assign(S, { ctx, T: ctx.T, log: () => ctx.T.srvLog(), last: () => ctx.T.srvLog().slice(-1)[0] || {}, writes: () => S.events.filter(e => !['ask', 'get'].includes(e.w)) });
}
const end = (S, ret) => ({ ret, db: S.db, held: S.ctx.PTG.shopProd, writes: S.writes() });

/* ---- the made-up work: [what is done, its op, the person's act, who does it] ---- */
const ASSIGN = { shopAssign: true }, SHIP = { tabs: ['shopify'] }, EDIT = { prodEdit: true };
const rec = (no, sku, qty) => ({ orderNo: no, sku, qty });
const SAVES = [
  ['a line given to a printer who has others', 'assign', S => S.T.spAssign('SHP-R1', 'RTC10-60', 'V1'), ASSIGN],
  ['a pair of pillow covers given to a printer with nothing yet, its pack written nowhere', 'assign', S => S.T.spAssign('SHP-R2', 'RPC7-18', 'V5'), ASSIGN],
  ['a SKU the master does not have, given to a printer', 'assign', S => S.T.spAssign('SHP-R3', 'RTC11-60', 'V1'), ASSIGN],
  ['an order-book line moved from one printer to another', 'assign', S => S.T.spAssign('SO-7', 'RTC10-60', 'V2'), { b2bAssign: true }],
  ['the last line of a printer taken off', 'assign', S => S.T.spAssign('SHP-R6', 'RTC10-60', ''), ASSIGN],
  ['the printing recorded by an admin', 'printed', S => S.T.spPrint('SO-7', 'RTC10-60', '6')],
  ['a quilt\'s counters', 'progress', S => S.T.spSave('SHP-R1', 'QLT5-90', { cut: '2', issued: '2', received: '2', pressed: '1', remarks: ' in a hurry ' }), EDIT],
  ['a quilt to the quilt team', 'quilt', S => S.T.spQuiltHand('SHP-R1', 'QLT5-90', true), EDIT],
  ['a quilt taken back from the quilt team', 'quilt', S => S.T.spQuiltHand('SHP-R8', 'QLT5-90', false), EDIT],
  ['a finished line handed over, one of its entries completed long ago', 'handover', S => S.T.spHandover('SHP-R1', 'RTC10-60', true), EDIT],
  ['a line of two order rows handed over', 'handover', S => S.T.spHandover('SHP-R9', 'RTC10-60', true), EDIT],
  ['a line closed short by an admin, with a reason', 'handover', S => S.T.spHandover('SHP-R4', 'RTC10-60', true)],
  ['a hand-over undone, its short-close note goes', 'handover', S => S.T.spHandover('SHP-R5', 'RTC10-60', false), EDIT],
  ['a part of a line received by shipping', 'accept', S => S.T.shpReceive([rec('SHP-R1', 'RTC10-60', 2)]), SHIP],
  ['two lines received in full, one of them in packs', 'accept', S => S.T.shpReceive([rec('SHP-R1', 'RTC10-60', 3), rec('SHP-R2', 'RPC7-18', 3)]), SHIP],
];
const find = what => { const i = SAVES.findIndex(s => s[0].startsWith(what)); if (i < 0) throw new Error('no such work: ' + what); return SAVES[i]; };
async function run(job, more) { const S = page(Object.assign({ me: job[3] }, more)); let ret; try { ret = await job[2](S); } catch (e) { ret = 'threw: ' + e.message; } S.end = end(S, ret); return S; }
function gate() { let open; const wait = new Promise(r => { open = r; }); return { open, server: async () => { await wait; return { ok: true, dryRun: true, changes: [] }; } }; }
async function asked(S) { for (let i = 0; i < 200 && !S.sent.length; i++) await tick(5); return S.sent.length === 1; }

async function eachSave() {
  for (const job of SAVES) {
    const [what, op] = job;
    console.log(`== ${op}: ${what} ==`);
    const off = await run(job, { server: 'other' });
    ok('off: the page saves, nothing is asked, nothing is logged', off.end.ret === '' && off.end.writes.length > 0 && !off.sent.length && !off.log().length, plain([off.end.ret, off.end.writes, off.sent]));
    const on = await run(job, { on: true, server: 'real' });
    ok('on: the same writes in the same order, the same answer', same(on.end, off.end), plain(on.end.writes) + ' / ' + plain(off.end.writes));
    const i = on.events.findIndex(e => e.w === 'ask'), before = on.events.slice(0, i).filter(e => e.w !== 'get').length, body = (on.sent[0] || {}).body || {};
    ok('asked once, at the trial address, before the first write', on.sent.length === 1 && on.sent[0].url.endsWith('/erp/dry/' + NAME) && before === 0 && body.op === op, plain(on.events.map(e => e.w)) + plain(body));
    if (SERVER) {
      ok('it passes the action\'s own check', SERVER.check(body) === '', SERVER.check(body));
      if (/pack written nowhere|in packs|the master does not have/.test(what) && !SERVER.deps.orderLine) console.log('  NOT CHECKED: public/index.html is not built, so the server cannot ask it for the pack or the look-alike.');
      else ok('the action, run for real, writes the same', on.last().kind === 'same', plain(on.last()));
    }
    for (const server of ['down', 'silent', 'refuses', 'other']) {
      const S = await run(job, { on: true, server });
      ok(`the server ${{ down: 'is down', silent: 'never answers', refuses: 'says no', other: 'would write something else' }[server]}: the page saves the same`,
        same(S.end, off.end) && S.last().kind === (server === 'down' || server === 'silent' ? 'none' : 'differs') && S.T.asking() === 0, plain([S.end.ret, S.last()]));
    }
  }
  const pack = await run(find('a pair of pillow covers'), { server: 'other' });
  ok('(the pair really counts as pieces: 2 packs, 4 pieces on the printer\'s line)', at(pack.db, 'pt_vendorOrders/V5/vpo_shop_V5').lines[0].qty === 4);
}

async function otherFigures() {
  console.log('== the server holds another figure: it is found, and the page saves its own ==');
  if (!SERVER) return;
  const differs = async (what, job, twist, says) => {
    const S = await run(job, { on: true, server: 'real', twist }), off = await run(job, { server: 'other' });
    ok(what, S.last().kind === 'differs' && says.test(plain(S.last())) && same(S.end, off.end), plain(S.last()));
  };
  await differs('another line of the printer has another quantity there', find('a line given to a printer'), db => { db.pt_vendorOrders.V1.vpo_shop_V1.lines[1].qty = 9; }, /lines.*qty.*page 3 \/ server 9/);
  await differs('the line is of another size there', find('a line given to a printer'), db => { db.pt_orderBook.a.qty = 8; }, /qty.*page 3 \/ server 8/);
  await differs('the printer is no printer there', find('a line given to a printer'), db => { db.pt_masters.vendor.v1.category = 'Embroidery'; }, /not a printer/);
  await differs('the completed entry is not there: one piece fewer came back', find('a finished line handed over'), db => { db.pt_baseDone = {}; db.pt_qcChecks.q1.ok = 2; }, /only 2 of 3/);
  await differs('QC passed fewer there', find('a finished line handed over'), db => { db.pt_qcChecks.q1.ok = 1; }, /2 piece\(s\) have not passed QC/);
  await differs('a piece more was received there already', find('a part of a line received'), db => { db.pt_shopProd['SHP-R1__RTC10-60'] = { orderNo: 'SHP-R1', sku: 'RTC10-60', handedQty: 1 }; }, /handedBy|handedQty/);
  await differs('the line is closed there already', find('a part of a line received'), db => { db.pt_shopProd['SHP-R1__RTC10-60'] = { handedAt: ago(1) }; }, /already handed over/);
  await differs('more was cut there than is printed', find('the printing recorded'), db => { db.pt_shopProd['SO-7__RTC10-60'].cut = 9; }, /already been cut/);
  await differs('a quilt counter is refused there', find('a quilt\'s counters'), db => { db.pt_shopProd['SHP-R1__QLT5-90'] = { printer: 'V1', printed: 1 }; }, /only 1 printed/);
  /* the known one: the page writes the line again, the server says it is done */
  const again = await run(['', '', S => S.T.spAssign('SO-7', 'RTC10-60', 'V1'), { b2bAssign: true }], { on: true, server: 'real' });
  ok('known difference: the printer who has the line is chosen again, only the page writes', again.end.ret === '' && again.last().kind === 'differs', plain(again.last()));
}

async function twoPresses() {
  console.log('== a second press while the server is waited for ==');
  for (const start of ['a line given to a printer', 'the printing recorded', 'a quilt\'s counters', 'a quilt to the quilt team', 'a line closed short', 'a hand-over undone', 'two lines received']) {
    const job = find(start), off = await run(job, { server: 'other' }), g = gate(), S = page({ me: job[3], on: true, server: g.server });
    const p1 = job[2](S), hasAsked = await asked(S), p2 = await job[2](S);
    g.open();
    const ret = await p1;
    ok(`${job[0]}: the second is told to wait, saved once`, hasAsked && /still being saved/.test(p2) && ret === '' && S.sent.length === 1 && S.prompts === off.prompts && same(end(S, ret), off.end), plain([p2, ret, S.prompts, S.writes()]));
    ok('…and the line is free again afterwards', S.T.asking() === 0);
  }
  {
    /* two lines of ONE printer: their standing order is written whole, so the second must not save beside the first */
    const g = gate(), S = page({ me: ASSIGN, on: true, server: g.server }), p1 = S.T.spAssign('SHP-R1', 'RTC10-60', 'V1');
    await asked(S);
    const p2 = S.T.spAssign('SHP-R3', 'RTC11-60', 'V1'), p3 = S.T.spAssign('SHP-R6', 'RTC10-60', 'V1'), p4 = S.T.spAssign('SHP-R2', 'RPC7-18', 'V5');
    await tick(30); g.open();
    const said = await Promise.all([p1, p2, p3, p4]), keys = () => at(S.db, 'pt_vendorOrders/V1/vpo_shop_V1').lines.map(l => l.shopKey).join();
    ok('two lines for the same printer: the second waits, another printer\'s line does not', said[0] === '' && [said[1], said[2]].every(x => /this printer is still being saved/.test(x)) && said[3] === '' && S.T.asking() === 0, plain(said));
    const later = await S.T.spAssign('SHP-R3', 'RTC11-60', 'V1');
    ok('…and pressed again both lines are on the printer\'s order', later === '' && keys() === 'SO-7__RTC10-60,SHP-OLD__RTC10-60,SHP-R1__RTC10-60,SHP-R3__RTC11-60', later + keys());
  }
  const g = gate(), S = page({ on: true, server: g.server }), p1 = S.T.spHandover('SHP-R1', 'RTC10-60', true);
  await asked(S);
  const others = [await S.T.shpReceive([rec('SHP-R1', 'RTC10-60', 1)]), await S.T.spAssign('SHP-R1', 'RTC10-60', 'V1')];
  g.open();
  ok('a receipt or a printer for the same line waits for the hand-over too', others.every(x => /still being saved/.test(x)) && await p1 === '' && S.writes().length === 1, plain(others));
}

async function meanwhile() {
  console.log('== somebody else acts while the server is waited for ==');
  const waiting = async (job, other) => { const g = gate(), S = page({ me: job[3], on: true, server: g.server }), p = job[2](S); await asked(S); await other(S); g.open(); return { S, said: await p }; };
  for (const start of ['a line given to a printer', 'a finished line handed over', 'a part of a line received', 'the printing recorded']) {
    const job = find(start), key = /printing/.test(start) ? 'SO-7__RTC10-60' : 'SHP-R1__RTC10-60';
    const { S, said } = await waiting(job, S => { S.ctx.PTG.shopProd = Object.assign({}, S.ctx.PTG.shopProd, { [key]: { orderNo: key.split('__')[0], sku: 'RTC10-60', handedQty: 1, remarks: 'theirs' } }); });
    ok(`${job[0]}: the line changed meanwhile, nothing is written over it`, /changed in the meantime/.test(said) && S.writes().length === 0 && S.ctx.PTG.shopProd[key].remarks === 'theirs', said + plain(S.writes()));
  }
  {
    const job = find('the printing recorded'), { S, said } = await waiting(job, S => { const r = S.ctx.PTG.shopProd['SO-7__RTC10-60']; S.ctx.PTG.shopProd = Object.assign({}, S.ctx.PTG.shopProd, { 'SO-7__RTC10-60': Object.fromEntries(Object.entries(copy(r)).reverse()) }); });
    ok('the same record read again meanwhile is no change: saved', said === '' && S.writes().length === 1, said);
  }
  {
    /* Finished Goods has written its issue row when it hands the pieces over: it neither asks nor waits, and a receipt being asked about gives way */
    const g = gate(), S = page({ on: true, server: g.server }), p = S.T.shpReceive([rec('SHP-R1', 'RTC10-60', 2)]);
    await asked(S);
    const fg = await S.T.shpReceiveWrite([rec('SHP-R1', 'RTC10-60', 2)]); g.open(); const said = await p;
    ok('pieces issued by Finished Goods go through at once; the receipt says the line changed; 2 pieces counted, not 4', fg === '' && /changed in the meantime/.test(said) && S.sent.length === 1 && S.db.pt_shopProd['SHP-R1__RTC10-60'].handedQty === 2, plain([fg, said]));
  }
}

async function limits() {
  console.log('== a long sheet, a slow read, the page\'s own no ==');
  {
    const S = page({ on: true, server: 'other' }), said = [];
    for (let i = 1; i <= 32; i++) said.push(await S.T.spPrint('SO-7', 'RTC10-60', String(i % 18 + 1)));
    const log = S.log();
    ok('32 saves in a minute: all saved, 30 compared, said once', said.every(x => x === '') && S.writes().length === 32 && S.sent.length === 30 && log.filter(l => /more than 30/.test(l.text)).length === 1, plain([S.sent.length, S.writes().length, log.length]));
  }
  {
    const job = find('a line given to a printer'), S = page({ me: ASSIGN, on: true, server: 'other' }); let n = 0;
    const real = S.ctx.ptGet; S.ctx.ptGet = async p => { if (!n++) throw new Error('read 500'); return real(p); };
    const ret = await job[2](S);
    ok('the printer\'s order cannot be read for the question: not compared, saved all the same', ret === '' && !S.sent.length && S.last().kind === 'none' && S.writes().length === 2, plain([ret, S.last(), S.writes()]));
  }
  const no = async (what, act, says, more) => { const S = page(Object.assign({ on: true, server: 'other' }, more)), said = await act(S); ok(what, says.test(said) && !S.sent.length && !S.writes().length, said + plain(S.sent)); };
  await no('no right to give a line out', S => S.T.spAssign('SHP-R1', 'RTC10-60', 'V1'), /needs permission/, { me: EDIT });
  await no('not a printer', S => S.T.spAssign('SHP-R1', 'RTC10-60', 'V3'), /not a printer/);
  await no('more received than is still to come', S => S.T.shpReceive([rec('SHP-R1', 'RTC10-60', 1), rec('SHP-R2', 'RPC7-18', 4)]), /4 typed, 3 still to come/);
  await no('nothing was made', S => S.T.spHandover('SHP-R3', 'RTC11-60', true), /nothing to hand over/);
  await no('closed short without a reason', S => S.T.spHandover('SHP-R4', 'RTC10-60', true), /no reason was given/, { why: '' });
}

(async () => {
  try { SERVER = await loadServer(); }
  catch (e) {
    /* Node 22.6 to 22.17 reads .ts only when asked to: once more, asked */
    const [major, minor] = process.versions.node.split('.').map(Number), able = major > 22 || (major === 22 && minor >= 6);
    if (!process.env.ERP_TS_ASKED && able) {
      const r = cp.spawnSync(process.execPath, ['--experimental-strip-types', __filename], { stdio: 'inherit', env: Object.assign({}, process.env, { ERP_TS_ASKED: '1' }) });
      process.exit(r.status === null ? 1 : r.status);
    }
    if (able) ok('the server\'s action can be loaded', false, e.stack || e.message);
    else console.log(`  NOT CHECKED: this Node (${process.version}) cannot read the server's .ts files; the server's own action is not compared.`);
  }
  if (!QUILT.there) console.log('  NOTE: shopify/bulk-entry.js does not ask about the quilt team yet; spQuiltHand is tried here with its two lines put in.');
  await eachSave();
  await otherFigures();
  await twoPresses();
  await meanwhile();
  await limits();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
