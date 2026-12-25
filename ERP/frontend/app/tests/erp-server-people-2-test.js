/* PEOPLE AND PAY BESIDE THE R-ONE SERVER, PART 2 (25 Dec): the employee list, the advances of a month, the vendor rate list and the vendor payout,
 * compared through srvRead of core/erp-server.js. The page's files are run whole on made-up people and vendors, with the page's own vendor-order
 * helpers; the server's side is the real code of R-one/backend/src/erp/reads (payout-lists.ts, vendor-pay.ts).
 *   - off (the live ERP): nothing is asked; the screen and the reads are the same
 *   - on: still the same, whatever the server does; the question passes the server's own check; the same work says "same", another figure "differs"
 *   - no pay figure gets into the log, not even in the name of a row; what was not read, or exists in this browser only, is not compared
 *   - a rate is saved once, by the page, with the check on as with it off
 *   node tests/erp-server-people-2-test.js      (Node 22.6 or newer: it reads the server's .ts files) */
process.env.TZ = 'Asia/Kolkata';
const fs = require('fs'), path = require('path'), cp = require('child_process'), { pathToFileURL } = require('url');
const APP = path.join(__dirname, '..', 'src', 'app'), READS_DIR = path.join(__dirname, '..', '..', '..', '..', 'R-one', 'backend', 'src', 'erp', 'reads');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' - ' + extra : '')); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), copy = v => (v === undefined || v === null ? null : JSON.parse(JSON.stringify(v)));
const wait = ms => new Promise(r => setTimeout(r, ms));

/* ---- the page's own files ---- */
const src = f => fs.readFileSync(path.join(APP, f), 'utf8').replace(/\r\n/g, '\n');
const cut = (f, from, to) => { const t = src(f), a = t.indexOf(from), b = t.indexOf(to, a + 1); if (a < 0 || b < 0) throw new Error(`not found in ${f}: ${from}`); return t.slice(a, b + to.length) + '\n'; };
const DB = 'core/database-read.js', LK = 'core/lookups.js', VOF = 'vendors/orders/vendor-orders.js', DAY = 'vendors/orders/day-by-day.js';
const CODE = [cut('core/setup.js', 'const nf = ', '\n'), cut(DB, 'const ptNum = ', '\n'), cut(DB, 'function ptList(', '\n}\n'), cut(DB, 'function ptDtMs(', '\n}\n'), cut('core/gates.js', 'const obUC = ', '\n'),
  cut(LK, 'let MDB_IX = ', '\n'), cut(LK, 'function mdbIndex(', '\n}\n'), cut(LK, 'const mdbOf = ', '\n'),
  cut(VOF, 'const voMasterRow = ', '\n'), cut(VOF, 'const voName = ', '\n};\n'), ...['voKnown', 'voLines', 'voRunning', 'voDels'].map(n => cut(VOF, `const ${n} = `, '\n')),
  cut('vendors/orders/accept-delivery.js', 'const vlOk = ', '\n'), cut(DAY, 'function voDayOf(', '\n}\n'), cut(DAY, 'const voDayKey = ', '\n'), cut('vendors/orders/place-vendor-order.js', 'const voCatOf = ', '\n};\n'),
  ...['finance-hr.js', 'payouts.js', 'vendor-payout.js', 'printer-rates.js'].map(f => src('people-pay/' + f))].join('\n');
/* 'vendor-pay' is asked only once core/erp-server.js knows it, as a read and as a quiet one: put in here until it is there */
const server = (quiet = true) => { let t = src('core/erp-server.js');
  if (!/'vendor-pay': '/.test(t)) t = t.replace('const SRV_READS = Object.freeze({', "const SRV_READS = Object.freeze({ 'vendor-pay': 'Vendor rates and payout',");
  t = t.replace(/(SRV_QUIET = new Set\(\[)([^\]]*)\]/, (m, a, list) => a + list.replace(/,?\s*'vendor-pay'/, '') + (quiet ? ", 'vendor-pay']" : ']'));
  return t; };
const RET = "{ ensureHr, renderHr, prEdit, srvLog: typeof srvLog === 'function' ? srvLog : () => [], HR: () => HR }";

/* ---- made-up people, vendors and work ---- */
const NOW = Date.UTC(2026, 10, 18, 6, 30), ME = 'lead@example.test', CC = 'Company Contractor', EC = 'External Contractor';
class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } }
const job = (id, empName, articleType, articleSubtype, size, receivingDate, receivedPieces) => ({ id, empName, empType: CC, articleType, articleSubtype, size, issueDate: '01/11/2026', issuePieces: 90, receivingDate, receivedPieces, rejectionPieces: 0 });
const back = (date, qty, more) => ({ date, qty, ok: Object.assign({ qty, by: ME }, more) });
const rate = (vendor, service, kind, r, o) => Object.assign({ vendor, service, kind, fabric: '', print: '', articleType: '', subtype: '', size: '', filler: '', weight: '', colours: '', rate: r, notes: '', at: '2026-11-01T00:00:00.000Z', by: ME, status: 'Approved', approvedBy: ME, approvedAt: '2026-11-01T00:00:00.000Z' }, o);
const DATA = () => ({
  pt_empList: [[CC, 'Asha Rao', 'Stitching', '90000 00001'], [CC, 'Binu Das', 'Stitching', ''], [EC, 'Team Four', 'Outside', ''], ['', '', 'Nobody', ''], ['Company Role', 'Sal Kumar', ' ', '90000 00004']],
  pt_rateList: [['Quilt', 'AC', 'Queen', CC, 12.5, 'NA'], ['Sheet', 'Plain', 'Twin', CC, 7.25, '5']],
  pt_baseData: { b1: job('b1', 'Asha Rao', 'Quilt', 'AC', 'Queen', '17/11/2026, 12:00', 60), b2: job('b2', 'Binu Das', 'Sheet', 'Plain', 'Twin', '03/11/2026, 18:00', 40), b3: job('b3', 'Binu Das', 'Sheet', 'Plain', 'Twin', '20/11/2026', 3) },
  pt_baseDone: null, pt_jwCorrReqs: {}, pt_extraHours: {}, pt_ehFreezes: {},
  pt_advances: [{ id: 'a1', empName: 'Asha Rao', ym: '2026-11', amount: 150.5 }, { id: 'a2', empName: 'Sal Kumar', ym: '2026-11', amount: '90' }, { id: 'a3', empName: 'Asha Rao', ym: '2026-10', amount: 5 }],
  pt_payoutFreezes: { 'Vendor|2026-11': { frozen: { 1: true }, periods: { 1: [{ key: 'V1|running|Cambric · blue · Vertical|20', vendorCode: 'V1', vendor: 'Made Up Prints', run: true, unit: 'm', what: 'Cambric · blue · Vertical', rate: 20, service: 'Block print', qty: 100, amount: 2000 }] } } },
  pt_masters: { vendor: { v1: { code: 'V1', desc: 'Made Up Prints', category: 'Printer' }, v2: { code: 'V2', desc: 'Fill House', category: 'Filling' } } }, pt_vendorMap: { V3: { name: 'Old Printer' } },
  pt_masterDB: { k1: { sku: 'TSKU1', articleType: 'Quilt', subtype: 'AC', size: 'Queen' }, k2: { sku: 'TSKU2', articleType: 'Tablecloth', subtype: 'Rectangular', size: '60X90', printColours: 3 } },
  pt_printerRates: { pr_a: rate('V1', 'Block print', 'running', 22, { fabric: 'Cambric', print: 'Vertical' }), pr_b: rate('V1', 'Block print', 'cut', 31, { articleType: 'Tablecloth', subtype: 'Rectangle', size: '90x60', colours: '1-4' }),
    pr_c: rate('V2', 'Filling', 'cut', 451, { articleType: 'Quilt', subtype: 'AC', size: 'Queen', filler: 'Cotton', weight: '1' }), pr_d: rate('V2', 'Filling', 'cut', 351, { articleType: 'Quilt', subtype: 'AC', size: 'Queen', filler: 'Surgical', weight: '1', status: 'Pending', approvedBy: '' }),
    pr_e: rate('V3', 'Block print', 'running', 17.75, { fabric: 'Voil 92', print: 'Vertical', colours: 'Gadd', notes: 'old card' }) },
  pt_vendorOrders: {
    V1: { o1: { id: 'o1', orderNo: 'VPO-1', orderType: 'running', status: 'Placed', lines: [{ fabricType: 'Cambric', color: 'blue', printDirection: 'Vertical', meters: 300, deliveries: [back('05/11/2026', 100), back('17/11/2026, 10:00', 40.5, { over: 2, rej: 1 }), { date: '18/11/2026', qty: 9 }] }] },
      o2: { id: 'o2', orderNo: 'VPO-2', orderType: 'cut', status: 'Cancelled', lines: { l1: { sku: 'TSKU2', qty: 9, deliveries: { d: back('19/11/2026', 9) } } } } },
    V2: { o3: { id: 'o3', orderType: 'cut', status: 'Placed', lines: [{ sku: 'TSKU1', qty: 9, deliveries: [back('20/11/2026', 6)] }] } },
    V3: { o4: { id: 'o4', orderType: 'running', status: 'Placed', lines: [{ fabricType: 'Voil 92', color: 'red', printDirection: 'Vertical', deliveries: [back('21/11/2026', 13)] }] } },
  },
});
const parts = p => String(p).split('/').filter(Boolean), at = (db, p) => parts(p).reduce((v, k) => (v == null ? undefined : v[k]), db);
const put = (db, p, v) => { const seg = parts(p), last = seg.pop(); let n = db; seg.forEach(k => { if (n[k] == null) n[k] = {}; n = n[k]; }); if (v == null) delete n[last]; else n[last] = copy(v); };

/* ---- the server's side ---- */
let TS = null;
async function loadServer() {
  const get = f => import(pathToFileURL(path.join(READS_DIR, f)).href), [lists, pay] = [await get('payout-lists.ts'), await get('vendor-pay.ts')];
  return { 'payout-lists': [lists.PayoutListsService, lists.checkListsQuery, lists.payoutListsPaths], 'vendor-pay': [pay.VendorPayService, pay.checkVendorPayQuery, pay.vendorPayPaths] };
}
/* the server is given only the registers the read says it needs, as in the real one */
const readIt = (name, body, db) => new TS[name][0]({ cache: { data: copy(Object.fromEntries(TS[name][2].map(p => [p, db[p]]))), complete: true, refresh: async () => [] }, now: () => NOW }).query(body);

/* ---- one page. o: { mode: 'harness' (erp-server.js is not there) | 'live' | 'test' (the check is on), server, spoil(db) for the server's copy, lost: nodes that cannot be read, wait, me, test: a test order is among the vendor orders, loud } */
function page(o) {
  const db = DATA(), els = {}, events = [], store = {}, S = { db, sent: [], dlg: null }, nothing = () => {};
  const el = () => ({ value: '', innerHTML: '', textContent: '', className: '', disabled: false, style: {}, classList: { add: nothing, remove: nothing, toggle: nothing }, addEventListener: nothing, querySelectorAll: () => [], querySelector: () => null, click: nothing });
  const box = S.box = id => els[id] || (els[id] = el()), lost = p => (o.lost || []).includes(p);
  const get = async p => { events.push({ w: 'get', p }); if (lost(p)) throw new Error('offline'); return copy(at(db, p)); };
  const write = (w, p, v) => { events.push({ w, p, v: copy(v) }); };
  const real = {
    $: box, Date: Clock, Math: Object.assign(Object.create(Math), { random: () => 0.123456789 }), console: { warn: nothing, info: nothing, log: nothing, error: nothing }, esc: s => String(s == null ? '' : s),
    document: { addEventListener: nothing, querySelectorAll: () => [], querySelector: () => null }, window: { __TEST_ERP: o.mode === 'test' ? {} : undefined }, AUDIT: { on: true }, spIsVendor: () => false, auditId: () => 'made-up-id-1',
    auth: { currentUser: { getIdToken: async () => 'tok' } }, setTimeout: (f, ms) => setTimeout(f, Math.min(ms, o.wait || 30)), confirm: () => true,
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    fetch: async (url, init) => { const body = JSON.parse(init.body), name = url.split('/').pop(), dry = url.includes('/erp/dry/');
      S.sent.push({ url, name, body, dry });
      if (o.server === 'down') throw new Error('Failed to fetch');
      if (o.server === 'silent') await new Promise(nothing);
      if (o.gate && dry) await o.gate;
      let a; if (o.server === 'refuses' || dry) a = { ok: false, code: 'refused', error: 'No.' };
      else { const d = copy(db); if (o.spoil) o.spoil(d); a = await readIt(name, body, d); }
      return { status: 200, json: async () => copy(a) }; },
    ME: Object.assign({ email: ME, admin: true, tabs: [] }, o.me), PT: { base: null }, PTG: { masters: null, mdb: null, err: '' }, PTG_MASTER: ['masters', 'mdb'], VO: { rows: null, map: null, err: '' }, QC: { issue: [] }, ptPeek: k => real.PTG[k],
    ptGet: get, ptPut: async (p, v) => { write('put', p, v); put(db, p, v); }, ptPatch: async m => { write('patch', '', m); Object.keys(m).forEach(p => put(db, p, m[p])); },
    ptNeed: async () => { try { const [m, d] = [await get('pt_masters'), await get('pt_masterDB')]; real.PTG = { masters: m, mdb: Object.values(d || {}), err: '' }; } catch (e) { real.PTG.err = e.message; } },
    ensureVo: async () => { try { const v = await get('pt_vendorOrders'); real.VO.rows = []; Object.entries(v || {}).forEach(([code, l]) => Object.values(l || {}).forEach(x => real.VO.rows.push(Object.assign({ vendorCode: code }, x)))); real.VO.map = await get('pt_vendorMap');
      if (o.test) real.VO.rows.push({ id: 'tvpo_1', vendorCode: 'V1', orderType: 'running', status: 'Placed', virtual: true, test: true, lines: [{ fabricType: 'Cambric', printDirection: 'Vertical' }] }); } catch (e) { real.VO.err = e.message; real.VO.rows = []; real.VO.map = {}; } },
    ptStamp: () => '18 Nov, 12:00', dToday: () => '2026-11-18', voAllVendors: () => Object.values(copy(db.pt_masters.vendor)), ptOpenDialog: c => { S.dlg = c; },
  };
  /* a name the code uses and nobody gave is a function that says '', but never one of the server check's own */
  const G = new Proxy({}, { has: (t, k) => typeof k === 'string' && (k in real || (!(k in globalThis) && !/^(srv|SRV)/.test(k))), get: (t, k) => (typeof k !== 'string' ? undefined : k in real ? real[k] : () => ''), set: (t, k, v) => { real[k] = v; return true; } });
  Object.entries(Object.assign({ hrView: 'emp', hrPeriod: '3', hrMonth: '2026-11' }, o.boxes)).forEach(([k, v]) => { box(k).value = v; });
  S.T = new Function('G', 'with (G) {\n' + (o.mode === 'harness' ? '' : server(!o.loud)) + '\n' + CODE + '\n;return ' + RET + ';\n}')(G);
  S.look = () => JSON.stringify(Object.keys(els).sort().map(k => { const x = els[k]; return [k, x.value, x.innerHTML, x.textContent, x.className]; }).filter(x => x.slice(1).some(Boolean)));
  S.log = name => S.T.srvLog().filter(l => !name || l.name === name); S.last = name => S.log(name).slice(-1)[0] || {};
  S.asked = name => S.sent.filter(x => x.name === name); S.writes = () => events.filter(e => e.w !== 'get'); S.steps = () => events.slice();
  return S;
}

/* ---- the screens: [what, read, boxes, the rows it must find, another figure on the server, what the log must say] ---- */
const price = (k, v) => d => { d.pt_printerRates[k].rate = v; }, kept = v => d => { d.pt_vendorOrders.V1.o1.lines[0].deliveries[1].ok.qty = v; };
const READS = [
  ['the employees', 'payout-lists', { hrView: 'emp' }, 4, d => { d.pt_empList[1][3] = '90000 00002'; }, /^1 · phone/],
  ['…searched', 'payout-lists', { hrView: 'emp', hrQ: ' ASHA ' }, 1, d => { d.pt_empList[2][2] = 'Stitching'; }, /^tile departments/],
  ['advances of the month', 'payout-lists', { hrView: 'adv' }, 3, d => { d.pt_advances[0].amount = 151; }, /^Asha Rao · advance/],
  ['…searched', 'payout-lists', { hrView: 'adv', hrQ: 'binu' }, 1, d => { d.pt_baseData.b2.receivedPieces = 41; }, /^Binu Das · pay/],
  ['the vendor rate list', 'vendor-pay', { hrView: 'prate' }, 5, price('pr_a', 23), /^pr_a · rate/],
  ['…the live lines each rate reaches', 'vendor-pay', { hrView: 'prate' }, 5, d => { d.pt_vendorOrders.V2.o3.status = 'Cancelled'; }, /^pr_c · on live orders/],
  ['…those waiting', 'vendor-pay', { hrView: 'prate', hrPrStatus: 'Pending' }, 1, price('pr_d', 352), /^pr_d · rate/],
  ['…a search that finds nothing', 'vendor-pay', { hrView: 'prate', hrQ: 'nothing like it' }, 0, d => { d.pt_printerRates.pr_e.status = 'Pending'; }, /^tile waiting/],
  ['the vendor payout, one half frozen', 'vendor-pay', { hrView: 'vpay' }, 5, kept(41), /^V1\|running\|Cambric · blue · Vertical\|#2 · received/],
  ['…the second half', 'vendor-pay', { hrView: 'vpay', hrPeriod: '2' }, 4, price('pr_b', 32), /^V1\|cut\|Tablecloth.*\|#1 · rate/],
  ['…the frozen half', 'vendor-pay', { hrView: 'vpay', hrPeriod: '1' }, 1, d => { d.pt_payoutFreezes['Vendor|2026-11'].periods[1][0].amount = 2001; }, /#1 · amount/],
  ['…one vendor searched', 'vendor-pay', { hrView: 'vpay', hrQ: 'old printer' }, 1, d => { d.pt_printerRates.pr_e.colours = ''; }, /#1 · why no rate/],
  ['…a month with nothing in it', 'vendor-pay', { hrView: 'vpay', hrMonth: '2026-08' }, 0, d => { d.pt_payoutFreezes['Vendor|2026-08'] = { frozen: { 1: true, 2: true }, periods: { 1: [], 2: [] } }; }, /^frozen/],
];

(async () => {
  try { TS = await loadServer(); }
  catch (e) {
    const [major, minor] = process.versions.node.split('.').map(Number);
    if (!process.env.ERP_TS_ASKED && (major > 22 || (major === 22 && minor >= 6))) {      // Node 22.6 to 22.17 reads .ts only when asked to
      const r = cp.spawnSync(process.execPath, ['--experimental-strip-types', __filename], { stdio: 'inherit', env: Object.assign({}, process.env, { ERP_TS_ASKED: '1' }) });
      process.exit(r.status === null ? 1 : r.status);
    }
    console.log('  FAIL the server\'s files could not be read (Node 22.6 or newer is needed): ' + e.message); process.exit(1);
  }

  for (const [what, name, boxes, count, spoil, found] of READS) {
    console.log(`== ${name}: ${what} ==`);
    const go = async o => { const S = page(Object.assign({ boxes }, o)); await S.T.ensureHr(); S.drawn = S.look(); await wait(o.pause || 60); return S; };
    const H = await go({ mode: 'harness', pause: 1 }), L = await go({ mode: 'live', pause: 5 });
    ok('off: nothing is asked or kept, the screen and the reads are the same', !L.sent.length && !L.log().length && L.look() === H.look() && same(L.steps(), H.steps()), JSON.stringify(L.sent));
    const E = await go({ mode: 'test' }), q = E.asked(name);
    ok('on: the screen and the reads are the same, nothing is written', E.drawn === H.look() && E.look() === H.look() && same(E.steps(), H.steps()) && !E.writes().length);
    ok('one question, to this read, that passes its own check', E.sent.length === 1 && q.length === 1 && q[0].url.endsWith('/erp/read/' + name) && !TS[name][1](q[0].body).error, JSON.stringify(E.sent));
    ok(`the real server gives the same ${count} row(s)`, E.last(name).kind === 'same' && E.last(name).text === `the same, ${count} row(s)`, JSON.stringify(E.last(name)));
    const X = await go({ mode: 'test', spoil, pause: 130 });
    ok('another figure on the server is found', X.last(name).kind === 'differs' && X.last(name).first.some(d => found.test(d)) && X.look() === H.look(), JSON.stringify(X.last(name)));
    ok('…and no figure is kept in the log', X.last(name).first.length > 0 && X.log(name).every(l => l.first.every(d => /: (not the same|only on the (page|server))$/.test(d) && !/\|(20|22|31|32|351|451)\b/.test(d))), JSON.stringify(X.last(name)));
    for (const s of ['down', 'refuses', 'silent']) { const D = await go({ mode: 'test', server: s }); ok(`the server ${{ down: 'is down', refuses: 'says no', silent: 'never answers' }[s]}: the screen is the same`, D.look() === H.look() && D.last(name).kind === 'none', JSON.stringify(D.last(name))); }
  }

  console.log('== asked again only when there is something new ==');
  { const S = page({ mode: 'test', boxes: { hrView: 'vpay' } }); await S.T.ensureHr(); await wait(40); S.T.renderHr(); S.T.renderHr(); await wait(40); ok('a plain redraw asks nothing', S.asked('vendor-pay').length === 1);
    S.box('hrPeriod').value = '2'; S.T.renderHr(); await wait(40); ok('another period is asked', S.asked('vendor-pay').length === 2 && S.last('vendor-pay').kind === 'same');
    S.T.HR().emp = null; await S.T.ensureHr(); await wait(40); ok('a Refresh asks again', S.asked('vendor-pay').length === 3 && S.last('vendor-pay').kind === 'same'); }

  console.log('== not compared, and the screen is the same ==');
  for (const [what, o, name] of [['the vendor orders could not be read: no rate list', { boxes: { hrView: 'prate' }, lost: ['pt_vendorOrders'] }, 'vendor-pay'], ['…and no payout', { boxes: { hrView: 'vpay' }, lost: ['pt_vendorOrders'] }, 'vendor-pay'],
    ['the masters could not be read', { boxes: { hrView: 'vpay' }, lost: ['pt_masterDB'] }, 'vendor-pay'], ['the vendor rates could not be read', { boxes: { hrView: 'prate' }, lost: ['pt_printerRates'] }, 'vendor-pay'],
    ['a test order of the production flow is among them', { boxes: { hrView: 'prate' }, test: true }, 'vendor-pay'], ['a log that would keep the figures', { boxes: { hrView: 'vpay' }, loud: true }, 'vendor-pay'],
    ['the Job Work Register could not be read: no advances', { boxes: { hrView: 'adv' }, lost: ['pt_baseData'] }, 'payout-lists'], ['an account with the employee list only', { me: { admin: false, hrEmpOnly: true } }, 'payout-lists']]) {
    const S = page(Object.assign({ mode: 'test' }, o)), H = page(Object.assign({ mode: 'harness' }, o)); await S.T.ensureHr(); await H.T.ensureHr(); await wait(40);
    ok(what, !S.asked(name).length && S.look() === H.look() && same(S.steps(), H.steps()), JSON.stringify(S.sent));
  }

  console.log('== a rate saved while these screens are compared ==');
  const form = r => ({ vendor: 'V1', service: 'Block print', kind: 'running', fabric: 'Cambric', print: 'Vertical', at: '', sub: '', size: '', colours: '', filler: '', weight: '', rate: r, notes: '' });
  const save = async mode => { const S = page({ mode, boxes: { hrView: 'prate' } }); await S.T.ensureHr(); await wait(40); S.T.prEdit(0); S.ret = await S.dlg.onSave(form('23.5')); await wait(60); return S; };
  { const H = await save('harness'), L = await save('live'), E = await save('test');
    ok('off and on: the same one write', !H.ret && H.writes().length === 1 && same(L.writes(), H.writes()) && same(E.writes(), H.writes()) && !L.sent.length && L.look() === H.look() && E.look() === H.look(), JSON.stringify([H.ret, E.writes()]));
    ok('after the save the list is asked again, and agrees', E.asked('vendor-pay').length === 2 && E.last('vendor-pay').kind === 'same', JSON.stringify(E.last('vendor-pay'))); }
  { let open; const S = page({ mode: 'test', boxes: { hrView: 'prate' }, wait: 5000, gate: new Promise(r => { open = r; }) }); await S.T.ensureHr(); await wait(40); S.T.prEdit(0); const first = S.dlg, a = first.onSave(form('23.5')); await wait(5);
    const b = await first.onSave(form('24')); open(); const r = await a; ok('pressed twice while the server is waited for: saved once', !r && /still being saved/.test(b) && S.writes().length === 1 && S.db.pt_printerRates.pr_a.rate === 23.5, JSON.stringify([r, b])); }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  FAIL the test itself stopped: ' + (e.stack || e)); process.exit(1); });
