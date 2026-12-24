/* FOUR SCREENS LAID BESIDE THE R-ONE SERVER (23 Dec): Order Console (orders/order-console.js, shopify/bulk-entry.js), Production flow
 * (flow/flow-view.js), PPC (core/ppc-one.js) and Quality Control (production/quality-control.js), through srvRead of core/erp-server.js.
 * The real drawing functions are cut out of the source and run on made-up SKUs and people. What must hold for each:
 *   - off (the live ERP) or without erp-server.js (the other harnesses): nothing is asked, nothing more is worked out, the screen is the same
 *   - on: the screen is STILL the same, also when the server fails, refuses or never answers
 *   - the question passes the server's own check (R-one/backend/src/erp), and the same work gives "same", another figure "differs"
 *   - asked again after a filter, a save or a Refresh; not on a plain redraw, not once per letter typed, not while the data is loading or failed
 *   node tests/erp-server-reads-test.js      (Node 22.18+: it reads the server's .ts files. APP_DIR = a broken copy of src/app, for the teeth check) */
const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');
const APP = process.env.APP_DIR || path.join(__dirname, '..', 'src', 'app'), ERP = path.join(__dirname, '..', '..', '..', '..', 'R-one', 'backend', 'src', 'erp');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };
const wait = ms => new Promise(r => setTimeout(r, ms)), copy = v => JSON.parse(JSON.stringify(v));
const read = f => fs.readFileSync(path.join(APP, f), 'utf8').replace(/\r\n/g, '\n');
/** The text from `a` up to `b` (not with it). A mark that moved is said by name. */
const cut = (src, a, b) => { const i = src.indexOf(a), j = i < 0 ? -1 : src.indexOf(b, i + a.length); if (i < 0 || j < 0) throw new Error('not found in the source: ' + (i < 0 ? a : b)); return src.slice(i, j) + '\n'; };
const fn = (src, name) => cut(src, '\nfunction ' + name + '(', '\n}\n') + '}\n';
const line = (src, start) => cut(src, start, '\n');

const SERVER = read('core/erp-server.js'), OC = read('orders/order-console.js'), BE = read('shopify/bulk-entry.js'), VH = read('orders/vendor-holdings.js');
const FC = read('flow/flow-core.js'), FV = read('flow/flow-view.js'), P1 = read('core/ppc-one.js'), QCS = read('production/quality-control.js');

/** A page holding one screen's code. mode: 'live' | 'test' (the check is on) | 'harness' (erp-server.js is not there at all).
 *  A name the code uses and nobody gave is a function that says '' — but never one of the server check's own names. */
function build(mode, code, ret, given, answer) {
  const E = { store: {}, sent: [], els: {}, calls: 0, spoil: false, down: null };
  const el = () => ({ value: '', innerHTML: '', textContent: '', className: '', title: '', style: {}, parentNode: null, classList: { add() {}, remove() {}, toggle() {} },
    querySelector: () => null, querySelectorAll: () => [], addEventListener() {} });
  const real = E.real = Object.assign({
    $: id => E.els[id] || (E.els[id] = el()), nf: String, esc: s => String(s == null ? '' : s), ME: { admin: true, email: 'made.up@example.test', tabs: [] },
    console: { warn() {}, info() {}, error() {}, log() {} }, document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null },
    window: { __TEST_ERP: mode === 'test' ? {} : undefined }, AUDIT: { on: true }, spIsVendor: () => false, auditId: () => 'made-up-id-1',
    auth: { currentUser: { getIdToken: async () => 'tok' } }, setTimeout: (f, ms) => setTimeout(f, Math.min(ms, 40)),
    localStorage: { getItem: k => (k in E.store ? E.store[k] : null), setItem: (k, v) => { E.store[k] = String(v); }, removeItem: k => { delete E.store[k]; } },
    fetch: async (url, init) => { const body = JSON.parse(init.body); E.sent.push({ url, body });
      if (E.down) return E.down();
      const out = copy(answer(E, body)); if (E.spoil) E.spoil(out);
      return { status: 200, json: async () => out }; },
  }, given(E));
  const G = new Proxy({}, {
    has: (t, k) => typeof k === 'string' && (k in real || (!(k in globalThis) && !/^(srv|SRV)/.test(k))),
    get: (t, k) => (typeof k !== 'string' ? undefined : k in real ? real[k] : () => ''),
    set: (t, k, v) => { real[k] = v; return true; } });
  E.T = new Function('G', 'with (G) {\n' + (mode === 'harness' ? '' : SERVER) + '\n' + code + '\n;return ' + ret + ';\n}')(G);
  E.draw = () => E.T.draw();
  /* a box that was only looked at ($ makes it here) and holds nothing is no part of the screen */
  E.look = () => JSON.stringify(Object.keys(E.els).sort().map(k => { const x = E.els[k]; return [k, x.value, x.innerHTML, x.textContent, x.className, x.title]; }).filter(x => x.slice(1).some(Boolean)));
  E.log = () => JSON.parse(E.store.srvLog || '[]');
  E.last = () => E.log().slice(-1)[0] || {};
  return E;
}

/** What must hold for every one of the four. */
async function screen(name, S) {
  console.log(`== ${name} ==`);
  const make = mode => build(mode, S.code, S.ret, S.given, S.answer);
  const H = make('harness'); H.draw(); await wait(5);
  const L = make('live'); L.draw(); await wait(110);
  ok('the screen draws its rows', S.drawn.test(H.look()), H.look().slice(0, 300));
  ok('live ERP: nothing is asked and nothing is kept', !L.sent.length && !L.store.srvLog);
  ok('live ERP: the screen is the same, and nothing more is worked out for it', L.look() === H.look() && L.calls === H.calls, L.calls + ' / ' + H.calls);

  const E = make('test'); E.draw(); const before = E.look(); await wait(110);
  ok('check on: the screen is the same, before and after the answer', before === H.look() && E.look() === H.look());
  ok('check on: one question, to this read', E.sent.length === 1 && E.sent[0].url.endsWith('/erp/read/' + name), JSON.stringify(E.sent.map(s => s.url)));
  const body = Object.assign({}, (E.sent[0] || {}).body), chk = S.check(body);
  ok('the server\'s own check takes the question', !!chk.q && !chk.error, chk.error);
  ok('the same work: "same"', E.last().kind === 'same', JSON.stringify(E.last()));
  E.draw(); E.draw(); await wait(110);
  ok('drawn again with nothing new: not asked again', E.sent.length === 1, String(E.sent.length));
  S.save(E); E.draw(); await wait(110);
  ok('after a save: asked again, and still the same', E.sent.length === 2 && E.last().kind === 'same', E.sent.length + ' ' + JSON.stringify(E.last()));
  S.refresh(E); E.draw(); await wait(110);
  ok('after a Refresh in the same minute: asked again', E.sent.length === 3, String(E.sent.length));
  S.filter(E, 'cpc-01'); E.draw(); await wait(110);
  ok('after a search: asked with it, for those rows only', E.sent.length === 4 && S.asked(E.sent[3].body) === 'cpc-01' && E.last().kind === 'same', JSON.stringify([E.sent.length, E.last()]));
  for (let i = 1; i <= 6; i++) { S.filter(E, 'cpc-0' + i); E.draw(); }
  await wait(110);
  ok('six letters typed while one question is open: one question', E.sent.length === 5, String(E.sent.length));

  const X = make('test'); X.spoil = S.spoil; X.draw(); await wait(110);
  ok('another figure on the server is found, in the row and in the sum', X.last().kind === 'differs' && S.found.every(re => X.last().first.some(d => re.test(d))), JSON.stringify(X.last()));
  ok('…and the screen keeps its own', X.look() === H.look());
  for (const [what, down] of [['cannot be reached', async () => { throw new Error('Failed to fetch'); }], ['refuses', async () => ({ status: 200, json: async () => ({ ok: false, error: 'Not ready yet.' }) })],
    ['sends rows that are no rows', async () => ({ status: 200, json: async () => ({ ok: true, total: 1, rows: null }) })], ['never answers', () => new Promise(() => {})]]) {
    const D = make('test'); D.down = down; let threw = ''; try { D.draw(); } catch (e) { threw = e.message; }
    await wait(what === 'never answers' ? 90 : 15);
    ok(`the server ${what}: the screen is the same`, !threw && D.look() === H.look() && D.last().kind !== 'same' && D.log().length === 1, threw || JSON.stringify(D.log()));
  }
  for (const [what, set] of S.notNow) {
    const D = make('test'); set(D); let threw = ''; try { D.draw(); } catch (e) { threw = e.message; }
    await wait(110); ok(`not asked: ${what}`, !threw && !D.sent.length, threw || String(D.sent.length));
  }
  await S.more(make);
}

(async () => {
  let TS;
  try { const get = f => import(pathToFileURL(path.join(ERP, f)).href);
    const [ol, fl, pp, qc] = [await get('order-lines.ts'), await get('reads/flow.ts'), await get('reads/ppc.ts'), await get('reads/quality-control.ts')]; TS = { ol, fl, pp, qc };
  } catch (e) { console.log('  FAIL the server\'s files could not be read (Node 22.18 or newer is needed): ' + e.message); process.exit(1); }

  /* ---------------- Order Console ---------------- */
  const oLine = (orderNo, sku, qty, more) => Object.assign({ orderNo, sku, qty, cut: 0, issued: 0, received: 0, rejected: 0, pressed: 0, pendingCut: qty, pendingMake: qty, madeToPress: 0, overRecv: 0,
    unrecorded: 0, cutReq: true, cutDone: false, cutPct: 0, printer: '', printed: 0, orderDate: '2026-12-01', handedAt: '', shopDoneAt: '', mtoDue: '', open: true, addedMs: 1, articleType: 'Napkin', color: 'Blue', size: '20x20' }, more);
  const oQc = sku => (sku === 'CPC-01' ? { checked: 10, ok: 9, rej: 1, alt: 0, worked: 0 } : null);
  const oFg = sku => (sku === 'CPC-01' ? { in: 5, out: 0, fba: 0, fbaOpen: 0, fbaShip: 0, issued: 0, worked: 0, docs: [], store: 5 } : null);
  const SUMS = ['cut', 'issued', 'received', 'overRecv', 'pressed', 'pendingMake', 'madeToPress', 'unrecorded'];
  await screen('order-lines', {
    code: cut(VH, "let ORD_KPI = '';", 'const ordPct =') + fn(VH, 'ordOrphans') + cut(OC, 'const ORD_SRV_FIELDS =', '/** v: the view, f: the filters') + fn(OC, 'ordSrvCheck') + fn(BE, 'renderOrd'),
    ret: '{ draw: () => renderOrd(), kpi: k => { ORD_KPI = k; } }',
    given: E => { E.D = { q: '', lines: [oLine('AMZ-1', 'CPC-01', 48, { cut: 20, pendingCut: 28, addedMs: 9 }), oLine('AMZ-1', 'CPC-02', 30), oLine('B2B-1', 'CPC-03', 12, { open: false, received: 12, pendingMake: 0 })] };
      return { ORD: { busy: false, at: '23 Dec, 10:00', rows: [], pick: new Set() }, ORD_CAP: 600, PTG: { ob: [], press: [], qc: [], err: '', busy: false }, PT: { base: [{ orderNo: '' }, { orderNo: 'AMZ-1' }], cut: [] },
        QC: { checks: [] }, FGI: { rows: [], err: '' }, VO: { rows: [], err: '' }, SOX: { rows: [] }, ODR: { rows: [] }, MDBX: { custom: [], err: '' }, FLOW: { ppc: {}, ch: {} },
        ordView: () => E.els.odView && E.els.odView.value || 'book', SHOP_ONLY: () => false, ordLines: () => { E.calls++; return E.D.lines; }, ordNewest: rows => rows.slice().sort((a, b) => b.addedMs - a.addedMs),
        ordFilters: () => ({ ord: '', art: '', sub: '', col: '', sz: '', st: '', src: '', brand: '', type: '', q: E.D.q, d1: '', d2: '' }), ordApply: (rows, f) => rows.filter(r => !f.q || r.sku.toLowerCase().includes(f.q)),
        ordQcOf: (no, sku) => oQc(sku), ordFgAt: (no, sku) => oFg(sku), ordVendorOf: () => null, ordVendorShown: () => null, ordQtyAdj: () => [], ordQtyUnseen: () => [], ordQtyUnseenAll: () => [], odrPendingOf: () => null,
        ordOrderCell: r => `<td>${r.orderNo}</td>`, ordItemCell: r => `<td>${r.sku}</td>` }; },
    answer: (E, b) => { const all = E.D.lines.filter(r => (b.view === 'bookdone' ? !r.open : r.open)).filter(r => !b.filters.q || r.sku.toLowerCase().includes(b.filters.q)), list = b.kpi ? all.filter(r => r[b.kpi] > 0) : all;
      const sum = k => all.reduce((a, r) => a + r[k], 0), tiles = { orders: new Set(all.map(r => r.orderNo)).size, lines: all.length, ordered: sum('qty'), qtyChanged: 0 }; SUMS.forEach(k => { tiles[k] = sum(k); });
      return { ok: true, total: list.length, tiles, orphans: { base: 1, cut: 0, press: 0 }, rows: list.slice(b.offset, b.offset + b.limit).map(r => Object.assign({}, r, { cols: { qc: oQc(r.sku), fg: oFg(r.sku), vendor: null, qtyAdj: [], qtyUnseen: 0, odrPending: null } })) }; },
    check: b => (b.book === true && ['book', 'bookdone'].includes(b.view) && ['new', 'old'].includes(b.sort) ? TS.ol.checkQuery(b) : { error: 'not the whole book view' }),
    drawn: /AMZ-1<\/td><td>CPC-01/, asked: b => b.filters.q, filter: (E, q) => { E.D.q = q; },
    save: E => { E.D.lines = E.D.lines.map((r, i) => (i ? r : Object.assign({}, r, { cut: 25, pendingCut: 23 }))); }, refresh: E => { E.real.FGI.rows = []; },
    spoil: out => { out.rows[0].cut = 19; out.tiles.cut = 19; }, found: [/^AMZ-1\|CPC-01 · cut: page 20 \/ server 19/, /^tile cut: page 20 \/ server 19/],
    notNow: [['the book is still read', E => { E.real.ORD.busy = true; }], ['the book could not be read', E => { E.real.PTG.err = 'no'; }], ['a background read is under way', E => { E.real.PTG.busy = true; }],
      ['the sales orders could not be read', E => { E.real.ORD.adjErr = 'no'; }], ['the custom SKUs could not be read', E => { E.real.MDBX.err = 'no'; }], ['Finished Goods could not be read', E => { E.real.FGI.err = 'no'; }],
      ['the QC checks came back empty beside a full list', E => { E.real.PTG.qc = [{ id: 'q1' }]; }], ['another view of the console', E => { E.real.$('odView').value = 'demand'; }]],
    more: async make => { let E = make('test'); E.real.$('odView').value = 'bookdone'; E.draw(); await wait(110);
      ok('complete & handed over: its own rows', E.sent.length === 1 && E.sent[0].body.view === 'bookdone' && E.last().kind === 'same', JSON.stringify(E.last()));
      E = make('test'); E.T.kpi('cut'); E.draw(); await wait(110);
      ok('a picked tile: the rows behind it, the tiles over all', E.sent.length === 1 && E.sent[0].body.kpi === 'cut' && E.last().kind === 'same', JSON.stringify(E.last()));
      E = make('test'); E.spoil = out => { out.rows[0].cols.qc.ok = 8; out.rows[1].cols.qtyUnseen = 2; }; E.draw(); await wait(110);
      ok('the columns from other registers are compared too', E.last().n === 2 && E.last().first.some(d => /CPC-01 · qc/.test(d)) && E.last().first.some(d => /CPC-02 · quantity changes/.test(d)), JSON.stringify(E.last())); } });

  /* ---------------- Production flow ---------------- */
  const fRow = (no, sku, bucket, more) => ({ r: { orderNo: no, sku, qty: 48, orderDate: '2026-12-01', color: 'Blue', size: '20x20', src: 'SO' }, recent: false,
    s: Object.assign({ key: no + '__' + sku, bucket, route: bucket === 'ppc' ? '' : 'inhouse', plan: bucket === 'ppc' ? null : { route: 'inhouse' }, isNew: true, given: 0, back: 0, cut: 0, issuedNet: 0, received: 0, made: 0, india: 0, canCut: 0, canIssue: 0, needFab: false, needAcc: false, fabNeed: 0, fabSent: 0 }, more) });
  await screen('flow', {
    code: cut(FC, 'const FLOW_BUCKETS = [', 'const FLOW_TABS =') + line(FC, 'const FLOW_DEMAND =') + line(FC, 'const flowScreenAllowed =') + cut(FC, 'const flowInView =', 'const flowKey =')
      + fn(FV, 'flowCounts') + line(FV, 'const flowDays =') + cut(FV, "const FLOW_FILT = [['src'", 'function flowFacet(x) {') + fn(FV, 'flowFacet') + cut(FV, 'const flowFiltPass =', '/** The dropdowns hold')
      + fn(FV, 'renderFlow') + cut(FV, 'const FLOW_SRV_FIELDS =', 'function flowSrvCheck(') + fn(FV, 'flowSrvCheck'),
    ret: '{ draw: () => renderFlow(), flowInView, flowFiltPass, flowSrcOf, flowFacet, flowCounts }',
    given: E => { E.D = { rows: [fRow('AMZ-1', 'CPC-01', 'ppc'), fRow('B2B-1', 'CPC-02', 'ppc'), fRow('AMZ-1', 'CPC-03', 'cut', { cutReq: true, back: 48, canCut: 48 })] };
      return { FLOW_VIEW: 'ppc', FLOW_ANGLE: {}, FLOW_C: { rows: null }, FLOW: { ppc: {}, ch: {}, po: {}, at: 1, busy: null, err: '', readErr: [] }, PTG: { err: '', busy: false }, FGI: { rows: [], err: '' }, QC: { checks: [] },
        flowRows: () => { E.calls++; return E.D.rows; }, flowTestOnly: () => false, flowTestsOn: () => false, dToday: () => '2026-12-23', ptIsoDate: v => String(v || '').slice(0, 10), cutSkuOf: () => ({ fabric: 'Cambric' }),
        flowSuggest: () => ({ fabric: { name: 'Cambric' }, print: { need: false }, printer: { name: '' } }), flowTable: (v, rows) => rows.map(x => x.r.orderNo + ' ' + x.r.sku).join('; ') }; },
    answer: (E, b) => { const { counts, rows } = TS.fl.flowSelect({ has: n => typeof E.T[n] === 'function', call: (n, ...a) => E.T[n](...a) }, E.D.rows, TS.fl.checkFlowQuery(b).q);
      return { ok: true, view: b.view, counts, total: rows.length, rows: rows.slice(b.offset, b.offset + b.limit) }; },
    check: b => TS.fl.checkFlowQuery(b), drawn: /AMZ-1 CPC-01; B2B-1 CPC-02/, asked: b => b.q, filter: (E, q) => { E.real.$('flQ').value = q; },
    save: E => { E.D.rows = E.D.rows.map(x => (x.r.sku === 'CPC-02' ? fRow('B2B-1', 'CPC-02', 'wip') : x)); }, refresh: E => { E.D.rows = E.D.rows.slice(); E.real.FLOW.at++; },
    spoil: out => { out.rows[0].s.bucket = 'cut'; out.counts.ppc = 3; }, found: [/^AMZ-1__CPC-01 · bucket: page "ppc" \/ server "cut"/, /^count ppc: page 2 \/ server 3/],
    notNow: [['the plans are still read', E => { E.real.FLOW.busy = Promise.resolve(); }], ['nothing was read yet', E => { delete E.real.FLOW.readErr; }], ['the plans could not be read', E => { E.real.FLOW.err = 'no'; }],
      ['one of the lists could not be read', E => { E.real.FLOW.readErr = ['store stock (no)']; }], ['the order book could not be read', E => { E.real.PTG.err = 'no'; }], ['the QC checks are not in', E => { E.real.QC.checks = null; }]],
    more: async make => { const E = make('test'); E.real.$('flSrc').value = 'AMZ'; E.draw(); await wait(110);
      ok('a platform picked: the same rows and counts', E.sent.length === 1 && E.sent[0].body.filters.src === 'AMZ' && E.last().kind === 'same', JSON.stringify(E.last()));
      ok('the Demand sum of this screen is not looked for on the server', !E.last().first.some(d => /demand/.test(d))); } });

  /* ---------------- PPC ---------------- */
  const STG = ['plan', 'rfd', 'prn', 'cut', 'iss', 'kar', 'qc', 'alt', 'rdy', 'ship'];
  const lot = (gk, sku, stage, w, more) => { const stg = {}; STG.forEach(k => { stg[k] = { w: k === stage ? w : 0, m: 0, na: false, done: false }; });
    return Object.assign({ gk, lot: { id: '2612-' + gk, no: gk, mon: 'Dec', month: '2026-12', end: 'GR' }, sku, what: 'Napkin · Blue', ordered: w, notPlanned: 0, isNew: false, orders: new Set(['B2B-1', 'AMZ-1']), lines: [{ r: { orderNo: 'AMZ-1', sku }, s: {} }],
      ln: [], wl: [], holds: [], stg, D: { [stage]: { days: 3, who: [] } }, at: stage, due: '2026-12-30', over: 0, stuck: 3, chans: ['Amazon', 'B2B'], printers: ['Made Up Prints'], kars: [], find: `${gk} ${sku} AMZ-1` }, more); };
  await screen('ppc', {
    code: cut(P1, 'const P1_COLS =', 'const P1_COL_OF =') + cut(P1, 'const P1_NOW =', '/* SPY is') + line(P1, 'const p1QtyTxt =') + fn(P1, 'p1StageCell') + line(P1, 'const p1Urgent =') + fn(P1, 'p1PendingOrder')
      + fn(P1, 'p1DrawInv') + cut(P1, 'const p1SrvNames =', '/** tabs: the four counts') + fn(P1, 'p1SrvCheck'),
    ret: '{ draw: () => p1DrawInv() }',
    given: E => ({ P1: { shown: true, built: true, loading: false, more: null, q: '', ch: '', prn: '', kar: '', due: '', tab: '', stage: '', lim: 300, inv: '', hist: '', at: '10:00', err: '', escOn: true }, P1_LOT_FROM: {},
      P1_BOARDC: { out: [lot('002-GR', 'CPC-02', 'cut', 30), lot('001-GR', 'CPC-01', 'prn', 48, { over: 5, due: '2026-12-18' })] },
      P1_DONEC: { out: [{ gk: '000-CT', lot: { id: '2612-000-CT', no: '000-CT' }, sku: 'CPC-09', what: 'Napkin', ordered: 12, orders: new Set(['AMZ-9']), day: '2026-12-02', printer: '', chans: new Set(['Amazon']) }] },
      p1Board: () => { E.calls++; return E.real.P1_BOARDC.out; }, p1DoneRead: () => E.real.P1_DONEC.out, p1Local: (ms = Date.now()) => new Date(ms + 5.5 * 3600e3).toISOString().slice(0, 10), p1N: String, p1Day: String, p1LotTxt: l => (l ? l.no : ''),
      PTG: { err: '' }, FLOW: { err: '', readErr: [] }, VO: { err: '' }, FGI: { rows: [], err: '' }, QC: { checks: [] } }),
    answer: (E, b) => { const q = TS.pp.checkPpcQuery(b).q, sel = TS.pp.ppcSelect(E.real.P1_BOARDC.out, E.real.P1_DONEC.out, q, Date.now()), list = q.tab === 'done' ? sel.doneRows.map(TS.pp.slimDone) : sel.rows.map(TS.pp.slimLot);
      return { ok: true, tiles: sel.tiles, tabs: sel.tabs, total: list.length, rows: list.slice(b.offset, b.offset + b.limit) }; },
    check: b => TS.pp.checkPpcQuery(b), drawn: /001-GR[\s\S]*002-GR/, asked: b => b.q.toLowerCase(), filter: (E, q) => { E.real.P1.q = q; },
    save: E => { E.real.P1_BOARDC = { out: [lot('001-GR', 'CPC-01', 'cut', 48), E.real.P1_BOARDC.out[0]] }; }, refresh: E => { E.real.P1_BOARDC = { out: E.real.P1_BOARDC.out.slice() }; },
    spoil: out => { out.rows[0].stg.prn.w = 47; out.tiles.prn.pcs = 47; }, found: [/^001-GR · At printer: page .*48.* \/ server .*47/, /^box At printer, pcs: page 48 \/ server 47/],
    notNow: [['the page is still read', E => { E.real.P1.loading = true; }], ['the vendor orders are still coming', E => { E.real.P1.more = Promise.resolve(); }], ['the rest was never read', E => { delete E.real.FLOW.readErr; }],
      ['a list could not be read', E => { E.real.P1.err = 'no'; }], ['the vendor orders could not be read', E => { E.real.VO.err = 'no'; }]],
    more: async make => { let E = make('test'); E.draw(); E.real.P1.more = Promise.resolve(); await wait(110);   // p1Load: draws, then sets P1.more in the same turn
      ok('the first draw after a read, before the vendor orders: not asked', !E.sent.length);
      E.real.P1.more = null; E.draw(); await wait(110); ok('…and asked when they are in', E.sent.length === 1 && E.last().kind === 'same', JSON.stringify(E.last()));
      E = make('test'); E.draw(); E.real.P1.q = 'cpc-01'; E.draw(); await wait(110);
      ok('drawn twice in one turn: the last draw is compared, with its own question', E.sent.length === 1 && E.sent[0].body.q === 'CPC-01' && E.last().kind === 'same', JSON.stringify(E.last()));
      E = make('test'); E.real.P1.tab = 'done'; E.draw(); await wait(110);
      ok('Complete: the finished lots', E.sent.length === 1 && E.sent[0].body.tab === 'done' && E.last().kind === 'same', JSON.stringify(E.last()));
      E = make('test'); E.real.P1.stage = 'cut'; E.draw(); await wait(110);
      ok('one stage: its lots, the boxes over all', E.sent.length === 1 && E.sent[0].body.stage === 'cut' && E.last().kind === 'same', JSON.stringify(E.last())); } });

  /* ---------------- Quality Control ---------------- */
  const at = d => Date.parse(d + 'T10:00:00+05:30');
  const qRow = (id, sku, more) => Object.assign({ r: { id, sku, orderNo: 'AMZ-1', empName: 'Made Up', articleType: 'Napkin', color: 'Blue', size: '20x20' }, since: 20, accepted: 0, wait: 20, last: at('2026-12-10'),
    passed: 0, alteration: 0, spotting: 0, touching: 0, rejected: 0, by: '', ms: 0, remarks: '', received: false, receivedBy: '', receivedMs: 0, passOpensAt: 0, done: false }, more);
  const TILES = ['since', 'wait', 'passed', 'alteration', 'spotting', 'touching', 'rejected'];
  const qc = view => ({
    code: cut(QCS, 'const QC_LISTS = {', '/** Where one row\'s pieces are') + fn(QCS, 'qcRangeMs') + line(QCS, 'const qcInRangeMs =') + fn(QCS, 'qcListRows') + line(QCS, 'const QC_INBOX_COLS =')
      + fn(QCS, 'renderQcInbox') + cut(QCS, 'const qcSrvLast =', 'function qcSrvCheck(') + fn(QCS, 'qcSrvCheck'),
    ret: `{ draw: () => renderQcInbox('${view}') }`,
    given: E => { E.D = { rows: [qRow('b1', 'CPC-01'), qRow('b2', 'CPC-02', { accepted: 5, wait: 15, passed: 5, ms: at('2026-12-12'), by: 'made.up', received: true }),
        qRow('b3', 'CPC-01', { accepted: 20, wait: 0, passed: 19, rejected: 1, ms: at('2026-12-13'), by: 'made.up', received: true, done: true })] };
      return { QC: { checks: [], issue: [], ret: [], busy: false, err: '', at: '23 Dec, 10:00' }, PT: { base: [], cut: [] }, PTG: { busy: false, err: '' }, qcInboxStatuses: () => { E.calls++; return E.D.rows.map(x => Object.assign({}, x)); },
        ptRangeOf: (a, b) => [E.real.$(a).value, E.real.$(b).value] }; },
    answer: (E, b) => { const rows = TS.qc.qcListFilter(E.D.srv || E.D.rows, TS.qc.checkQcQuery(b).q), tiles = { rows: rows.length, waitingRows: rows.filter(x => x.wait > 0).length }; TILES.forEach(k => { tiles[k] = rows.reduce((a, x) => a + x[k], 0); });
      return { ok: true, view: b.view, tiles, total: rows.length, rows: rows.slice(b.offset, b.offset + b.limit) }; },
    check: b => TS.qc.checkQcQuery(b), drawn: /CPC-01/, asked: b => b.q, filter: (E, q) => { E.real.$('qcQ').value = q; },
    save: E => { E.real.QC.checks = [{ id: 'q9' }]; E.D.rows = E.D.rows.map(x => (x.r.id === 'b1' ? Object.assign({}, x, { accepted: 4, wait: 16, passed: 4 }) : x)); }, refresh: E => { E.real.QC.ret = []; },
    spoil: out => { out.rows[0].since = 21; out.tiles.since++; }, found: [/^b\d · since: page 20 \/ server 21/, /^total since: page \d+ \/ server \d+/],
    notNow: [['the lists are still read', E => { E.real.QC.busy = true; }], ['the lists could not be read', E => { E.real.QC.err = 'no'; }], ['the returns are not in', E => { E.real.QC.ret = null; }], ['Job Work could not be read', E => { E.real.PTG.err = 'no'; }]],
    more: async make => { let E = make('test'); E.draw(); await wait(110); E.real.PT.base.push({ id: 'new' }); E.draw(); await wait(110);
      ok('a row put into a list in place: asked again', E.sent.length === 2, String(E.sent.length));
      if (view !== 'inbox') return;
      E = make('test'); E.real.$('qcD1').value = '2026-12-11'; E.draw(); await wait(110);
      ok('a date picked is sent as the server wants it', E.sent.length === 1 && E.sent[0].body.d1 === '2026-12-11' && !!TS.qc.checkQcQuery(E.sent[0].body).q);
      E = make('test'); const now = Date.now(), mk = (ms, from) => { const x = qRow('c1', 'CPC-04', { last: ms }); x.r.fromCut = from; return x; };
      E.D.rows = [mk(now, true)]; E.D.srv = [mk(now - 20000, true)]; E.draw(); await wait(110);
      ok('a cutting entry with no date is "now" on both sides: no difference', E.last().kind === 'same', JSON.stringify(E.last()));
      E = make('test'); E.D.rows = [mk(now, false)]; E.D.srv = [mk(now - 20000, false)]; E.draw(); await wait(110);
      ok('…but another time on a karigar\'s receipt is found', E.last().kind === 'differs' && /last received/.test(E.last().first[0]), JSON.stringify(E.last())); } });
  await screen('quality-control', qc('inbox'));
  await screen('quality-control', qc('passed'));

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  FAIL the test itself stopped: ' + (e.stack || e)); process.exit(1); });
