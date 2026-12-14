/* INVENTORY GUARD (ads/inv-guard.js, 2 Dec 2026): ad actions from stock, over the real files in one sandbox — the stores the
 * other pages fill (VI.data.stock: the Forecast's viLoad; WDAY: PPC & Organic's wNightly, summed by Product Performance's
 * pxPlan / pxSumAsin; ST.ag / ST.ent: Search Term Analysis's caches; TREND: the Overview's) set to one sample account.
 *   node tests/inv-guard-test.js
 * Covers: velocity (÷ the window's days, cut to the days held), cover with / without FC transfer and inbound, the stock-out date;
 * each card's rule (FC transfer protecting from a pause, ≥ 20 units + 0 impressions, back in stock only for Sellora's own stock
 * pauses), the deal flag, launch campaigns and items in review not pre-ticked, one product in one card, the boxes = the cards'
 * rows, spend at risk, the forecast's days, settings changing the thresholds, stale stock / FC transfer not stored → no action,
 * rows that do not join listed; the Apply calls (expect + undo, the create chain), Apply locked showing the steps, the bulk
 * rows, Demo data refusing Apply / review / the file; and CONSISTENCY with the other pages: stock = the Forecast's store, units
 * and ad figures = Product Performance's sums, the brand's 7 days = the Overview's TREND, states = the entities cache. */
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : '')); } };
// A mismatch names both numbers.
const same = (name, ours, theirs) => ok(name, JSON.stringify(ours) === JSON.stringify(theirs), `Inventory Guard ${JSON.stringify(ours)} ≠ source ${JSON.stringify(theirs)}`);
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const ROOT = path.join(__dirname, '..'), APP = path.join(ROOT, 'src', 'app');
const FILES = ['core/page-kit.js', 'sales/sales-dashboard.js', 'ads/ads-numbers.js', 'ads/deal-calendar.js', 'ads/planner.js', 'ads/completed-deals.js', 'ads/account-trends.js', 'ads/search-terms.js',
  'ads/ppc-history.js', 'ads/ppc-organic.js', 'ads/ppc-new.js', 'sales/sales-insight.js', 'inventory/inventory-age.js', 'ads/inv-guard.js'];
const SRC = FILES.map(f => `/* ${f} */\n` + fs.readFileSync(path.join(APP, f), 'utf8')).join('\n;\n');

function makeEl(id) {
  const cls = new Set(/^pane|^igConf$|^igLegend$|^igDrawer$|^igDemoNote$|^igSel$/.test(id) ? ['hide'] : []);
  return { id, value: '', checked: false, innerHTML: '', textContent: '', dataset: {}, style: { setProperty() {} }, disabled: false, title: '', options: [],
    classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c), toggle: (c, on) => { const v = on === undefined ? !cls.has(c) : !!on; if (v) cls.add(c); else cls.delete(c); return v; } },
    addEventListener() {}, setAttribute() {}, removeAttribute() {}, getAttribute: () => null, querySelector: () => null, querySelectorAll: () => [], focus() {}, closest: () => null,
    insertAdjacentHTML() {}, appendChild() {}, scrollIntoView() {}, getBoundingClientRect: () => ({ width: 0, left: 0 }) };
}
const stub = () => new Proxy(function () {}, { get: (t, k) => (k === 'then' ? undefined : k === Symbol.toPrimitive ? () => '' : stub()), apply: () => stub() });
let STUBS = [];
function app(o) {
  o = o || {};
  for (let tries = 0; tries < 400; tries++) {
    const els = {}, store = {}, posts = [];
    const $ = id => els[id] || (els[id] = makeEl(id));
    const base = {
      __now: Date.parse('2026-12-02T20:00:00Z'), $, els, store, posts, console: { log() {}, warn() {}, error() {}, info() {} }, Intl, Math, JSON, Promise, Set, Map, WeakMap, Number, String, Object,
      Array, isFinite, isNaN, parseFloat, parseInt, Symbol, Proxy, Error, RegExp, TextEncoder, TextDecoder, Uint8Array, Blob: function () {}, URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
      setTimeout: (f, ms) => { if (!(ms > 1000)) Promise.resolve().then(f); return 0; }, clearTimeout() {}, setInterval: () => 0, requestAnimationFrame: () => 0,
      localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
      document: { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], createElement: () => Object.assign(makeEl('a'), { click() {} }), getElementById: () => null },
      window: { addEventListener() {}, matchMedia: () => ({ matches: false }) }, matchMedia: () => ({ matches: false }),
      navigator: { userAgent: '', userAgentData: { platform: 'Windows', brands: [{ brand: 'Google Chrome', version: '158' }] } }, location: { search: '', hash: '' },
      ME: Object.assign({ email: 'asha.verma@example.com', admin: true, tabs: ['st'] }, o.me || {}), auth: { currentUser: { uid: 'u1', getIdToken: async () => 'tok' } },
      API: { url: 'https://backend.example/exec', key: 'k' }, API_ERR: '',
      fetch: async (url, init) => { const body = JSON.parse(init.body); posts.push(body); const a = (o.answer || (() => ({ ok: false, error: 'no backend' })))(body); return { text: async () => JSON.stringify(a) }; },
      db: {}, doc: (d, c, id) => ({ c, id }), collection: (d, c) => ({ c }), query: () => ({}), where: () => ({}), orderBy: () => ({}),
      getDoc: o.getDoc || (async ref => (ref.c === 'config' && ref.id === 'adsApply' ? { exists: () => true, data: () => (o.cfg || {}) } : { exists: () => false, data: () => ({}) })),
      getDocs: async () => { throw Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' }); },
      setDoc: o.setDoc || (async () => { throw new Error('not expected'); }), deleteDoc: async () => {}, runTransaction: async () => { throw new Error('not expected'); }, onSnapshot: () => () => {},
      indexedDB: { open: () => { throw new Error('no IndexedDB here'); } }, baCall: async () => { throw new Error('nothing cached'); },
      BRAND_NAME: { SP: 'Ridhi', CPC: 'CPC' }, PF_MODEL: { oh: 0, sal: 0 }, COST: {}, COST_AT: '', adBrands: () => ['SP', 'CPC'], tBrands: () => ['SP', 'CPC'], HEALTH: {}, H_LOADED: true,
    };
    STUBS.forEach(n => { if (!(n in base)) base[n] = stub(); });
    const ctx = vm.createContext(base);
    vm.runInContext(`(() => { const RD = Date; class FD extends RD { constructor(...a) { if (a.length) super(...a); else super(globalThis.__now); } static now() { return globalThis.__now; } } globalThis.Date = FD; })();`, ctx);
    try {
      vm.runInContext(o.src || SRC, ctx, { filename: 'inv-guard.js' });
      ctx.run = code => vm.runInContext(code, ctx);
      ctx.run(`ST_RL.where = 'local'; STS.where = 'local';`);
      return ctx;
    } catch (e) {
      const m = /^(\w+) is not defined/.exec(e.message);
      if (m && !STUBS.includes(m[1])) { STUBS.push(m[1]); continue; }
      throw e;
    }
  }
  throw new Error('sandbox: too many missing globals');
}

/* ---------- the sample account (Ridhi), today Wed 2 Dec 2026 (Pacific) ---------- */
const TODAY = '2026-12-02', D = 864e5, day = n => new Date(Date.parse(TODAY + 'T00:00:00Z') - n * D).toISOString().slice(0, 10);
// [asin, sku, fulfillable, fcTransfer, units a day, ad state ('' none), campaign, ad group, impressions 30 d]
const P = [
  ['B0A1', 'S1', 0, 0, 5, 'E', 'CP1', 'AG1', 800],          // out of stock, running → card 1 (and CP1 has only it → campaign safety)
  ['B0A2', 'S2', 12, 0, 4, 'E', 'CP2', 'AG2', 600],         // cover 3 days → low cover
  ['B0A3', 'S3', 2, 40, 4, 'a', 'CP2', 'AG2', 300],         // in FC transfer (42 ÷ 4 = 10.5 days) → keep / enable
  ['B0A4', 'S4', 50, 0, 2, 'a', 'CP4', 'AG4', 0],           // 50 units, 0 impressions, ad paused → ready (enable)
  ['B0A5', 'S5', 30, 0, 1, '', '', '', 0],                  // 30 units, in no campaign → ready (create)
  ['B0A6', 'S6', 500, 0, 2, 'E', 'CP6', 'AG6', 900],        // cover 250 days → overstock
  ['B0A7', 'S7', 60, 0, 2, 'a', 'CP7', 'AG7', 400],         // paused by Sellora for stock, cover 30 → back in stock
  ['B0A8', 'S8', 40, 0, 5, 'E', 'CP8', 'AG8', 500],         // cover 8 → watch
  ['B0A9', 'S9', 0, 0, 3, 'E', 'CP9', 'AG9', 200],          // out of stock in a launch campaign → not pre-ticked
  ['B0A10', 'S10', 0, 0, 3, 'E', 'CP10', 'AG10', 200],      // out of stock, a deal in 3 days → flagged, not pre-ticked
  ['B0A11', 'S11', 0, 0, 2, 'a', 'CP11', 'AG11', 100],      // paused by someone else (an STA pause), cover 0 → never "back in stock"
];
function fixture(C, o) {
  o = o || {};
  const m = {}, rsv = {}, inn = {}, skuOf = {}, rows = {}, weekly = {}, agRows = [], cp = {}, ag = {}, kw = [];
  P.forEach(([a, sku, ful, fc, v, st, cid, agid, imp], i) => {
    m[sku] = ful; rsv[sku] = [fc, 0]; skuOf[a] = [sku];
    const days = {};
    for (let k = 45; k >= 1; k--) days[day(k)] = { u: v, rev: v * 25, clicks: v * 2, spend: v * 2, adOrders: 1, adSales: a === 'B0A6' ? v * 20 : v * 5 };
    rows[a] = { days };
    weekly[a] = { brand: 'SP', parent: a === 'B0A10' ? 'B0P10' : a, weeks: {} };
    if (!st) return;
    cp[cid] = cp[cid] || [cid === 'CP9' ? 'Launch · S9 ranking' : `Ridhi · ${cid}`, 'ENABLED', 20, 'LEGACY_FOR_SALES', 0, 0, 0, 'MANUAL', Date.parse('2026-08-01')];
    ag[agid] = [cid, `Group ${agid}`, 0.75, 'ENABLED'];
    agRows.push({ ag: agid, cid, a, sku, i: imp, c: 20, sp: 40, o: 4, s: 120, st });
    if (!kw.some(k => k[1] === agid)) kw.push([`K${agid}`, agid, cid, `kw ${agid.toLowerCase()}`, 'EXACT', 1, 'ENABLED', 0]);
  });
  inn.S2 = [0, 20, 10];                                       // 30 on the way for S2 (shipped + receiving)
  m.SX = 7;                                                   // a stock SKU with no ASIN in Listing Health
  agRows.push({ ag: 'AG12', cid: 'CP12', a: 'B0AY', sku: 'SY', i: 0, c: 0, sp: 0, o: 0, s: 0, st: 'E' });   // an advertised SKU with no stock record
  const trendD = {};
  for (let k = 1; k <= 10; k++) trendD[day(k)] = [1000, 40, 38, 9000, 300, 150 + k, 3, 600 + k];
  const stockAt = new Date(Date.parse('2026-12-02T20:00:00Z') - (o.stockH || 2) * 3600000).toISOString();
  C.run(`VI.data = { stock: { SP: ${JSON.stringify({ m, in: inn, rsv: o.noFc ? null : rsv, at: stockAt, skuOf })} } };
    WDAY = ${JSON.stringify({ rows, from: day(45), at: TODAY + ' 05:12' })}; WEEKLY.rows = ${JSON.stringify(weekly)}; WEEKLY.weeks = [];
    ST.ag = ${JSON.stringify({ SP: { rows: agRows, stAt: TODAY + ' 05:00' } })}; ST.ent = ${JSON.stringify({ at: TODAY + ' 07:00', d: { SP: { kw, tg: [], neg: [], cp, ag } } })};
    for (const k in STA_ENTX) delete STA_ENTX[k];
    TREND = ${JSON.stringify({ d: { SP: trendD, CPC: {} }, at: TODAY, adAt: '', adFrom: day(60), adTo: day(1), pending: [], adDone: {} })};
    D_EVENTS = {}; D_PLAN = { 'B0P10|2026-11-29': { t: 'LD', v: 20, s: '2026-12-05', d: 3 } };
    STS.SP = Object.assign({}, STA_SET_DEF.SP, { fallbackTgt: 30, fallbackBe: 45 }${o.ig ? `, { ig: ${JSON.stringify(o.ig)} }` : ''});
    ST_RL.items = [
      { id: 'r1', kind: 'stock', brand: 'SP', status: 'applied', at: Date.now() - 6 * 864e5, key: 'stk:pause-ad:AG7:S7', stock: { act: 'pause-ad', asin: 'B0A7', sku: 'S7' }, what: 'Pause product ad · S7', by: 'Asha' },
      { id: 'r2', kind: 'pause', brand: 'SP', status: 'applied', at: Date.now() - 6 * 864e5, key: 'x', what: 'Pause', by: 'Ravi' },
      { id: 'r3', kind: 'stock', brand: 'SP', status: 'review', at: Date.now() - 864e5, key: 'stk:pause-ad:AG2:S2', stock: { act: 'pause-ad', asin: 'B0A2', sku: 'S2' }, what: 'Pause product ad · S2', by: 'Asha' } ];
    PX_MEMO = new Map(); PX_ADEND = null;`);
}
const model = C => C.run(`(() => { PX_MEMO = new Map(); PX_ADEND = null; const S = igSources(); return igModel(S, 'SP'); })()`);
const prod = (M, a) => M.products.find(p => p.asin === a);

// Required (a preview script): only the sandbox and the sample. Run: the tests.
module.exports = { app, fixture, model };
if (require.main === module) (async () => {
  console.log('== 1. the numbers ==');
  const C = app();
  fixture(C);
  const M = model(C);
  const a2 = prod(M, 'B0A2'), a3 = prod(M, 'B0A3');
  ok('velocity = units in the 30-day window ÷ 30 (no daily stock history: days at 0 cannot be taken out)', a2.v === 4 && a2.win.days === 30 && a2.win.u === 120, a2.win);
  ok('…the 7-day velocity too', a2.v7 === 4);
  C.run(`STS.SP.ig = { win: 60 };`);
  const M60 = model(C);
  ok('a 60-day window is cut to the 45 days held, and says so', prod(M60, 'B0A2').win.days === 45 && prod(M60, 'B0A2').win.cut === true);
  C.run(`STS.SP.ig = null;`);
  ok('cover = (fulfillable + FC transfer) ÷ velocity: 12 ÷ 4 = 3 days; with inbound (30 more) 10.5', a2.cover === 3 && a2.coverIn === 10.5 && a2.inb === 30, [a2.cover, a2.coverIn]);
  ok('…FC transfer counts: (2 + 40) ÷ 4 = 10.5', a3.cover === 10.5 && a3.fc === 40);
  ok('the stock-out date = today + cover: 3 days → 5 Dec', a2.outDate === '2026-12-05');
  ok('spend at risk (next 7 days) = 7-day ad spend ÷ 7 × days out: S2 $56 ÷ 7 × 4 = $32', a2.spend7 === 56 && Math.round(a2.risk7) === 32, [a2.spend7, a2.risk7]);

  console.log('== 2. the cards ==');
  const cardOf = a => (prod(M, a) || {}).card;
  ok('out of stock and still advertised → card 1 (pause)', cardOf('B0A1') === 'oos' && M.cards.oos.find(c => c.p.asin === 'B0A1').rows.every(r => r.act === 'pause-ad' && r.tick));
  ok('low cover (3 days < 5) → card 2, pause ticked, the −30% bids only where it is the only product (none here: AG2 has two)', cardOf('B0A2') === 'low'
    && !M.cards.low.find(c => c.p.asin === 'B0A2').rows.some(r => r.act === 'bid'));
  ok('in FC transfer covering the low-cover days → card 3: never paused, the paused ad ticked to enable', cardOf('B0A3') === 'fc'
    && M.cards.fc[0].rows.every(r => r.act === 'enable-ad' && r.tick));
  ok('≥ 20 units and 0 impressions → ready: enable the paused ad; in no campaign → "Create campaign" (review first)', cardOf('B0A4') === 'ready' && cardOf('B0A5') === 'ready'
    && M.cards.ready.find(c => c.p.asin === 'B0A5').rows[0].act === 'create' && /in no campaign/.test(prod(M, 'B0A5').why));
  ok('overstock (250 days > 90) → card 6 with +15% bids, its ACoS (10%) under the 30% target', cardOf('B0A6') === 'over' && M.cards.over[0].rows.some(r => r.act === 'bid' && r.bid.to === 1.15));
  ok('back in stock: only Sellora\'s own stock pause (S7), never someone else\'s pause (S11)', cardOf('B0A7') === 'back' && M.cards.back[0].rows[0].act === 'enable-ad' && cardOf('B0A11') !== 'back');
  ok('cover 8 days → the watch list (no action)', cardOf('B0A8') === 'watch' && !Object.values(M.cards).some(l => l.some(c => c.p && c.p.asin === 'B0A8')));
  ok('campaign safety: CP1 (every product out of stock) → pause the campaign', M.cards.camp.some(c => c.cid === 'CP1' && c.rows[0].act === 'pause-cp' && c.rows[0].tick));
  const r9 = M.cards.oos.find(c => c.p.asin === 'B0A9').rows[0], r10 = M.cards.oos.find(c => c.p.asin === 'B0A10').rows[0];
  ok('a launch campaign is not pre-ticked, and says why', !r9.tick && /Launch \/ ranking/.test(r9.note));
  ok('a deal in the next 7 days is flagged and not pre-ticked: "deal starts 5 Dec: check stock before pausing"', !r10.tick && /Deal starts 5 Dec: check stock before pausing/.test(r10.note), r10.note);
  ok('an item already in the review list is not pre-ticked (S2\'s pause)', M.cards.low.find(c => c.p.asin === 'B0A2').rows.some(r => r.act === 'pause-ad' && !r.tick && /review list/.test(r.note)));
  const seen = new Map();
  Object.entries(M.cards).forEach(([k, l]) => l.forEach(c => { if (c.p) seen.set(c.p.asin, (seen.get(c.p.asin) || 0) + 1); }));
  ok('one product in one card', [...seen.values()].every(n => n === 1), [...seen]);
  ok('the boxes are the cards\' own counts; spend at risk their sum', M.boxes.oos === M.cards.oos.length && M.boxes.low === M.cards.low.length && M.boxes.fc === M.cards.fc.length
    && M.boxes.ready === M.cards.ready.length && M.boxes.back === M.cards.back.length && M.boxes.over === M.cards.over.length
    && Math.abs(M.boxes.risk - M.products.reduce((t, p) => t + (p.risk7 || 0), 0)) < 1e-9);
  ok('the forecast (14 days): S2 runs out on day 3, with its spend and sales at risk', M.forecast[3].out.includes('B0A2') && M.forecast[3].spend > 0 && M.forecast[3].sales > 0 && M.forecast.length === 14);
  ok('rows that do not join are listed, never dropped: a stock SKU with no ASIN (SX), an ad SKU with no stock (SY)', M.lost.stockNoAsin.join() === 'SX' && M.lost.adNoStock.join() === 'SY');
  const C2 = app();
  fixture(C2, { ig: { low: 2, watch: 4 } });
  ok('settings change the thresholds: low-cover 2 days → S2 (3 days) leaves Low cover for the watch list', prod(model(C2), 'B0A2').card === 'watch');
  const C3 = app();
  fixture(C3, { stockH: 30 });
  const M3 = model(C3);
  ok('stock 30 h old: the pause cards offer no action ("no pause from stale stock")', M3.cards.oos.every(c => c.rows.every(r => r.blocked && !r.tick)) && /30 h old/.test(M3.cards.oos[0].block));
  const C4 = app();
  fixture(C4, { noFc: true });
  const M4 = model(C4);
  ok('FC transfer not stored: shown "—" (never 0), and the cards needing it offer no action', prod(M4, 'B0A1').fc === null && M4.cards.oos.every(c => c.rows.every(r => r.blocked))
    && /FC transfer is not stored/.test(M4.cards.oos[0].block) && !M4.fcKnown);

  console.log('== 3. consistency with the other pages (any mismatch names both numbers) ==');
  const vi = C.run('VI.data.stock.SP');
  P.forEach(([a, sku]) => same(`${sku}: fulfillable = the Forecast's store (VI.data.stock)`, prod(M, a).ful, vi.m[sku]));
  same('S2: inbound = the Forecast\'s store (shipped + receiving)', a2.inb, vi.in.S2[1] + vi.in.S2[2]);
  same('S3: FC transfer = the stock document\'s rsv', a3.fc, vi.rsv.S3[0]);
  ['B0A2', 'B0A6'].forEach(a => {
    const px = C.run(`(() => { PX_MEMO = new Map(); return pxSumAsin('${a}', pxPlan('${day(30)}', '${day(1)}')); })()`);
    same(`${a}: 30-day units = Product Performance's pxSumAsin for the same dates`, prod(M, a).win.u, px.u);
    const p7 = C.run(`(() => { PX_MEMO = new Map(); return pxSumAsin('${a}', pxPlan('${day(7)}', '${day(1)}')); })()`);
    same(`${a}: 7-day ad spend = Product Performance's`, prod(M, a).spend7, p7.spend);
    same(`${a}: 7-day ad sales = Product Performance's`, prod(M, a).sales7, p7.adSales);
  });
  const t7 = C.run(`igTrend7(TREND, 'SP', '${TODAY}')`), T = C.run('TREND.d.SP');
  let sp = 0, sa = 0;
  for (let k = 1; k <= 7; k++) { sp += T[day(k)][5]; sa += T[day(k)][7]; }
  same('the brand\'s 7-day ad spend = the Overview\'s TREND', t7.spend, Math.round(sp * 100) / 100);
  same('the brand\'s 7-day ad sales = the Overview\'s TREND', t7.sales, Math.round(sa * 100) / 100);
  const E = C.run(`staEnt('SP')`);
  same('campaign states on the rows = the entities cache', M.cards.oos.flatMap(c => c.rows).map(r => r.cpSt), M.cards.oos.flatMap(c => c.rows).map(r => E.cp[r.cid][1]));
  same('product-ad states = the adGroup cache rows', prod(M, 'B0A3').ads.map(r => r.st), C.run(`ST.ag.SP.rows.filter(r => r.a === 'B0A3').map(r => r.st)`));

  console.log('== 4. actions ==');
  const A = app({ cfg: { on: true, dryRun: false, editor: true, route: true }, answer: b => ({ ok: true, results: b.calls.map(c => ({ ids: c.ids, ok: true, would: 'ok' })) }) });
  fixture(A);
  A.run(`IG.brand = 'SP'; IG_M = (() => { PX_MEMO = new Map(); return igModel(igSources(), 'SP'); })();`);
  const list = A.run('igTicked()');
  ok('ticked by default: every row not blocked, protected, flagged or in review', list.length > 5 && list.every(o => !o.r.blocked && o.r.tick));
  const pick = acts => list.filter(o => acts.includes(o.r.act)).slice(0, 1);
  const res = await A.run('igApply')(pick(['pause-ad']).concat(pick(['pause-cp'])).concat(pick(['create'])).concat(A.run(`IG_M.cards.over[0].rows.filter(r => r.act === 'bid').map(r => ({ card: 'over', r, p: IG_M.cards.over[0].p }))`)), true);
  const calls = A.run('posts')[0].calls.map(c => c.call);
  const byPath = p => calls.find(c => c.path === p || (c.steps && c.steps[0].path === p));
  const ad = byPath('/sp/productAds'), cp = byPath('/sp/campaigns'), bid = byPath('/sp/keywords'), mk = calls.find(c => c.method === 'CHAIN');
  ok('dry run first: posted as dryRun with every call', A.run('posts')[0].dryRun === true && A.run('posts')[0].ads === 'apply' && /Dry run/.test(res.msg));
  ok('pause a product ad: PUT /sp/productAds found by campaign + ad group + SKU, expect ENABLED, undo ENABLED', ad && ad.method === 'PUT' && ad.find.sku === 'S1' && ad.body.productAds[0].state === 'PAUSED'
    && ad.expect.was.state === 'ENABLED' && ad.undo.body.productAds[0].state === 'ENABLED');
  ok('pause a campaign: PUT /sp/campaigns with expect and undo', cp && cp.method === 'PUT' && cp.body.campaigns[0].state === 'PAUSED' && cp.expect.kind === 'cp' && cp.undo.body.campaigns[0].state === 'ENABLED');
  ok('a bid: Search Term Analysis\'s own call (PUT /sp/keywords, expect the old bid, undo to it)', bid && bid.body.keywords[0].bid === 1.15 && bid.expect.was.bid === 1 && bid.undo.body.keywords[0].bid === 1);
  ok('create: one chain — campaign, ad group (its campaignId from step 1), product ad (both ids) — undo pauses the new campaign', mk && mk.steps.map(s => s.path).join() === '/sp/campaigns,/sp/adGroups,/sp/productAds'
    && mk.steps[1].body.adGroups[0].campaignId.$from === 0 && mk.steps[2].body.productAds[0].adGroupId.$from === 1 && mk.undo.set.state === 'PAUSED' && mk.steps[0].body.campaigns[0].targetingType === 'AUTO');
  ok('each change is a review item (kind stock, reason stock) with its trail, in PPC History', A.run(`ST_RL.items.filter(x => x.kind === 'stock' && x.reason === 'stock' && x.trail.length >= 3).length`) >= 4
    && A.run(`ppchKindName(ST_RL.items.find(x => x.kind === 'stock' && x.stock.act === 'pause-cp'))`) === 'Pause campaign (stock)');
  ok('Search Term Analysis\'s own Apply and file take stock items (staApiCall / staBulkRow → Inventory Guard)', A.run(`staApiCall(ST_RL.items.find(x => x.kind === 'stock' && x.stock.act === 'pause-cp')).path`) === '/sp/campaigns'
    && A.run(`staBulkRow(ST_RL.items.find(x => x.kind === 'stock' && x.stock.act === 'pause-cp')).row.Entity`) === 'Campaign');
  const L = app({ cfg: { on: false } });
  fixture(L);
  await L.run('staApplyCfg()');
  L.run(`$('paneInvguard').classList.remove('hide'); IG.loaded = true; renderInvGuard();`);
  ok('Apply locked: the button disabled, the missing steps shown (never hidden)', /disabled[^>]*title="Locked — waiting for:/.test(L.els.igSel.innerHTML) && /Apply locked: .*the Apply switch/.test(L.els.igSel.innerHTML), strip(L.els.igSel.innerHTML).slice(0, 200));
  ok('…and nothing is sent', /not switched on/.test((await L.run('igApply')(L.run('igTicked()'), true)).msg) && !L.run('posts').length);
  const bulkOf = act => A.run(`igBulkRow(igItem('SP', IG_M.cards.${act === 'create' ? 'ready' : act === 'pause-cp' ? 'camp' : 'oos'}.flatMap(c => c.rows).find(r => r.act === '${act}'), null, 'x'))`);
  ok('bulk file: a campaign row (Campaign · Update · paused)', bulkOf('pause-cp').row.Entity === 'Campaign' && bulkOf('pause-cp').row.State === 'paused');
  ok('…a new campaign as three rows (Campaign, Ad Group, Product Ad · Create)', bulkOf('create').rows.map(r => r.Entity).join() === 'Campaign,Ad Group,Product Ad');
  ok('…a product ad left out, saying why (Amazon\'s sheet needs the Ad ID, which Sellora does not hold)', /Ad ID/.test(bulkOf('pause-ad').skip));
  const Dm = app({ cfg: { on: true, dryRun: false, editor: true, route: true }, answer: () => ({ ok: true, results: [] }) });
  Dm.run(`$('paneInvguard').classList.remove('hide'); IG.loaded = true; igDemoSet(true);`);
  ok('Demo data: the page on made-up stores, its cards drawn', Dm.run('IG_M.products.length') === 8 && /Out of stock, still advertised/.test(Dm.els.igMain.innerHTML) && !Dm.els.igDemoNote.classList.contains('hide'));
  const dl = Dm.run('igTicked()');
  ok('…Apply, Send to review and the bulk file refused; nothing posted or saved', /off while the demo is on/.test((await Dm.run('igApply')(dl, true)).msg) && /off while the demo is on/.test(await Dm.run('igSend')(dl))
    && /off while the demo is on/.test(await Dm.run('igBulk')(dl)) && !Dm.run('posts').length && !Dm.run('ST_RL.items.length'));
  // the details on Demo data: Where it runs reads the demo's own product ads and campaign record, not the (real) caches
  const did = Dm.run(`igDrawerOpen('B0DEMO02'), 'dr:ig:B0DEMO02'`), dw = Dm.run(`PK.where['${did}']`) || [];
  ok('…Demo data details: Where it runs lists the demo campaign, its states and budget', dw.length === 1 && dw[0].cn === 'Demo · DEMO-TC-02 · Exact' && dw[0].cpSt === 'enabled' && dw[0].budget === 25 && dw[0].sku === 'DEMO-TC-02',
    JSON.stringify(dw.map(r => [r.cn, r.cpSt, r.budget, r.sku])));
  Dm.run(`igDrawerOpen('cp:DEMO-CP-1')`);
  ok('…a campaign (Campaign safety) on Demo data: its ad group and Advertised ASINs from the demo', (Dm.run(`PK.where['dr:ig:cp:DEMO-CP-1']`) || []).length >= 1 && /B0DEMO01/.test(Dm.els.pkDrBody.innerHTML), strip(Dm.els.pkDrBody.innerHTML).slice(0, 300));
  Dm.run('pkDrawerClose()');
  Dm.run('igDemoSet(false)');
  ok('…"Back to real data" drops the demo stores', Dm.run('IG.demoS') === null && Dm.run('IG.demo') === false);

  console.log('== 5. the page and its wiring ==');
  const R = app();
  fixture(R);
  R.run(`$('paneInvguard').classList.remove('hide'); IG.loaded = true; renderInvGuard();`);
  const H = R.els.igMain.innerHTML;
  ok('boxes, the seven cards, the forecast, the product table', ['Out of stock &amp; advertised', 'Low cover', 'In FC transfer', 'Ready to advertise', 'Back in stock', 'Overstock', 'Spend at risk'].every(w => H.includes(w))
    && /Campaign safety/.test(H) && /Next 14 days/.test(H) && /data-igsort="cover"/.test(H));
  // (redesign) each recommendation carries its own buttons; the selection bar only after the person ticks something
  ok('each recommendation has its own buttons: Send to review, 🔒 Apply (locked, saying why), Bulk file, with what they do ("Pause 1 ad")',
    // (3 Dec: the page kit's action bar) 🔒 Apply to Amazon · Send to review · Add to bulk file, what it will do, the lock said
    /data-pkact="review" data-pkid="ig:oos\|B0A1"/.test(H) && /data-pkact="apply" data-pkid="ig:oos\|B0A1" disabled>🔒 Apply to Amazon/.test(H) && /🔒 Apply locked: waiting for/.test(H)
    && /data-pkact="bulk" data-pkid="ig:oos\|B0A1"/.test(H) && /pk-what">Pause 1 ad/.test(H));
  ok('changes there but none ticked (S10: a deal in 3 days): "Choose changes" opens them, saying why', /data-igchoose="oos\|B0A10"/.test(H) && /Deal starts 5 Dec: check stock before pausing/.test(H));
  R.run(`IG.open['oos|B0A10'] = true; renderInvGuard();`);
  ok('…its change list opens (and stays open when the page draws again)', /<details class="ig-dd" open data-igdd="oos\|B0A10"/.test(R.els.igMain.innerHTML));
  ok('the selection bar stays hidden with the default ticks (no "820 ticked")', R.els.igSel.classList.contains('hide'));
  R.run(`IG.ticks['stk:pause-ad:AG1:S1'] = false; IG.touched = true; renderInvGuard();`);
  ok('…and shows once the person ticks or unticks a change', !R.els.igSel.classList.contains('hide') && /ticked/.test(R.els.igSel.innerHTML));
  ok('a recommendation\'s buttons act on its own ticked changes only; a card\'s on that card', R.run(`igTicked('oos', 'B0A1').length`) === 0
    && R.run(`igTicked('fc', 'B0A3').length`) === 1 && R.run(`igTicked('fc').length`) === R.run(`igTicked('fc', 'B0A3').length`));
  R.run(`IG.ticks = {}; IG.touched = false;`);
  const vis = () => R.run(`(() => { const V = igVisible(IG_M); return Object.values(V).flatMap(v => v.items.concat(v.idle)).map(c => c.p ? c.p.asin : c.cid); })()`);
  R.run(`IG.f.ads = 'none'; renderInvGuard();`);
  ok('filter Ads "In no campaign": only the product in no campaign (S5)', vis().join() === 'B0A5', vis());
  R.run(`IG.f.ads = ''; IG.f.cover = 'over'; renderInvGuard();`);
  ok('filter Cover "> 90 d": only the overstock (S6)', vis().filter(x => /^B0/.test(x)).join() === 'B0A6', vis());
  R.run(`IG.f.cover = ''; IG.f.deal = true; renderInvGuard();`);
  ok('filter "Deal in 7 days": only S10', vis().filter(x => /^B0/.test(x)).join() === 'B0A10', vis());
  R.run(`IG.f = Object.assign({}, IG_F_DEF); IG.box = 'watch'; renderInvGuard();`);
  ok('Show "Watch": no cards, the table on the watch list (S8)', !/data-igcard=/.test(R.els.igMain.innerHTML) && /data-igopen="B0A8"/.test(R.els.igMain.innerHTML) && !/data-igopen="B0A2"/.test(R.els.igMain.innerHTML));
  R.run(`IG.box = ''; renderInvGuard();`);
  ok('the filter row: Show chips with counts, Ads, Cover, Selling, Actionable only, Deal in 7 days, Sort', ['data-igshow="oos"', 'data-igfads="none"', 'data-igfcover="over"', 'data-igfsell="no"', 'data-igfact', 'data-igfdeal', 'data-igfsort'].every(k => R.els.igFilters.innerHTML.includes(k)));
  const C5 = app();
  fixture(C5, { stockH: 30 });
  C5.run(`$('paneInvguard').classList.remove('hide'); IG.loaded = true; renderInvGuard();`);
  ok('a card offering no action: one banner saying why and what fixes it ("Refresh the stock in Listing Health"), its products folded', /No action offered here now:<\/b> Stock data is 30 h old/.test(C5.els.igMain.innerHTML)
    && /data-iggo="health"/.test(C5.els.igMain.innerHTML) && /waiting for the fix above/.test(C5.els.igMain.innerHTML));
  const C6 = app();
  fixture(C6);
  C6.run(`VI.data.stock.SP.at = ''; $('paneInvguard').classList.remove('hide'); IG.loaded = true; renderInvGuard();`);
  ok('stock read but its time unknown: said so ("read · its time unknown"), and no pause until it is known', /read · its time unknown/.test(C6.els.igAsOf.innerHTML) && /time is unknown: no pause until it is known/.test(C6.els.igMain.innerHTML));
  ok('the stock time is read in any form it arrives (Timestamp, { seconds }, ms, ISO); none → unknown, never now', C6.run(`viStockAt({ toDate: () => new Date(Date.UTC(2026, 11, 2)) })`) === '2026-12-02T00:00:00.000Z'
    && C6.run(`viStockAt({ seconds: 1764633600 })`) === new Date(1764633600 * 1000).toISOString() && C6.run(`viStockAt(1764633600000)`) === new Date(1764633600000).toISOString() && C6.run(`viStockAt(null)`) === '');
  const many = app();
  fixture(many);
  many.run(`for (let i = 0; i < 12; i++) IG_M = null; const base = ST.ag.SP.rows.find(r => r.a === 'B0A1');
    for (let i = 0; i < 12; i++) { const a = 'B0Z' + i, s = 'SZ' + i; VI.data.stock.SP.m[s] = 0; VI.data.stock.SP.rsv[s] = [0, 0]; VI.data.stock.SP.skuOf[a] = [s]; WDAY.rows[a] = WDAY.rows.B0A1; WEEKLY.rows[a] = { brand: 'SP', weeks: {} };
      ST.ag.SP.rows.push(Object.assign({}, base, { a, sku: s, ag: 'AGZ' + i, cid: 'CPZ' + i })); ST.ent.d.SP.cp['CPZ' + i] = ['Ridhi · Z' + i, 'ENABLED', 10]; ST.ent.d.SP.ag['AGZ' + i] = ['CPZ' + i, 'g', 0.5, 'ENABLED']; }
    for (const k in STA_ENTX) delete STA_ENTX[k]; $('paneInvguard').classList.remove('hide'); IG.loaded = true; renderInvGuard();`);
  ok('a long card shows 8, then "Show more" (paged, never 600 at once)', ((many.els.igMain.innerHTML.match(/data-pkact="bulk" data-pkid="ig:oos\|/g) || []).length + (many.els.igMain.innerHTML.match(/data-igchoose="oos\|/g) || []).length) === 8 && /data-igmore="oos"/.test(many.els.igMain.innerHTML));
  const Q = app();
  Q.run(`location.search = '?demo=1'; $('paneInvguard').classList.remove('hide'); ensureInvGuard();`);
  ok('the test link ?demo=1 opens the page on its demo data', Q.run('IG.demo') === true);
  ok('the page\'s markup is balanced (every card closes: none nests in the one before)', (H.match(/<div\b/g) || []).length === (H.match(/<\/div>/g) || []).length,
    `${(H.match(/<div\b/g) || []).length} opened, ${(H.match(/<\/div>/g) || []).length} closed`);
  ok('…and a campaign pause is flagged, not pre-ticked, when one of its products has a deal in 7 days (CP10)', model(R).cards.camp.some(c => c.cid === 'CP10' && !c.rows[0].tick && /Deal starts 5 Dec/.test(c.rows[0].note)));
  ok('campaign safety never takes a campaign whose product is back in stock (S7\'s CP7: card 5 enables it instead)', !model(R).cards.camp.some(c => c.cid === 'CP7'));
  ok('"data as of": the stock time, the units / ads dates, the Overview\'s brand 7 days', /Stock/.test(R.els.igAsOf.innerHTML) && /Units &amp; ad figures/.test(R.els.igAsOf.innerHTML) && /\(Overview\)/.test(R.els.igAsOf.innerHTML));
  R.run(`igDrawerOpen('B0A2')`);
  // (3 Dec: the page kit's drawer: pkDrBody)
  ok('the drawer: the why, the stock breakdown, 60 days of units, the product ads, the history', /Covers 3\.0 days/.test(R.els.pkDrBody.innerHTML) && /FC transfer/.test(R.els.pkDrBody.innerHTML)
    && (R.els.pkDrBody.innerHTML.match(/<i class="/g) || []).length === 60 && /Pause product ad · S2/.test(R.els.pkDrBody.innerHTML));
  const E2 = app();
  E2.run(`VI.data = { stock: {} }; $('paneInvguard').classList.remove('hide'); IG.loaded = true; renderInvGuard();`);
  ok('no stock readable: the empty state, with Demo data', /needs the stock data/.test(E2.els.igMain.innerHTML) && /data-igdemo="1"/.test(E2.els.igMain.innerHTML));
  ok('How Sellora decides names the sources, the formulas, what is never automatic and why stock pauses are kept', ['viLoad', 'pxSumAsin', 'Velocity', 'Never automatic', 'Why Sellora remembers stock pauses'].every(w => R.run('igLegendHtml()').includes(w)));
  const html = fs.readFileSync(path.join(ROOT, 'src', 'index.html'), 'utf8'), nav = fs.readFileSync(path.join(APP, 'core', 'nav.js'), 'utf8');
  const inherit = new Function(nav.slice(nav.indexOf('const TAB_INHERIT'), nav.indexOf(';', nav.indexOf('const TAB_INHERIT')) + 1) + '\nreturn TAB_INHERIT;')();
  ok('invguard inherits Search Term Analysis\'s right; its title; its loader', inherit.invguard === 'st' && /invguard: 'Advertising · Inventory Guard'/.test(nav) && /which === 'invguard'\) ensureInvGuard\(\)/.test(nav));
  ok('the menu: 3 · Plan holds Inventory Guard, then Deal Calendar', /<div class="navcol-h num">Plan<\/div>\r\n\s*<button id="tabInvguard" class="nav">Inventory Guard<\/button>\r\n\s*<button id="tabDeals" class="nav">Deal Calendar<\/button><\/div>/.test(html));
  const ORDER = fs.readFileSync(path.join(APP, 'ORDER'), 'utf8').split(/\r?\n/);
  ok('ORDER: ads/inv-guard.js after the Dayparting files; LF; the name in one constant', ORDER.indexOf('ads/inv-guard.js') === ORDER.indexOf('ads/daypart-demo.js') + 1
    && !/\r/.test(fs.readFileSync(path.join(APP, 'ads', 'inv-guard.js'), 'utf8')) && /const IG_NAME = 'Inventory Guard';/.test(fs.readFileSync(path.join(APP, 'ads', 'inv-guard.js'), 'utf8')));
  const ids = [...new Set([...fs.readFileSync(path.join(APP, 'ads', 'inv-guard.js'), 'utf8').matchAll(/\$\('([A-Za-z0-9]+)'\)/g)].map(m => m[1]))];
  ok('every element the page reaches for is in src/index.html', !ids.filter(id => !html.includes(`id="${id}"`)).length, ids.filter(id => !html.includes(`id="${id}"`)).join());
  const code = fs.readFileSync(path.join(APP, 'ads', 'inv-guard.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  ok('no new backend call and no second parser: no baCall or fetch in the file', !/\bbaCall\(|\bfetch\(/.test(code));

  console.log('== 3 Dec: details and actions on every recommendation (the page kit), and four fixes ==');
  const K = app();
  fixture(K);
  K.run(`$('paneInvguard').classList.remove('hide'); IG.loaded = true; renderInvGuard();`);
  const KH = K.els.igMain.innerHTML;
  ok('each recommendation opens its details: a "Details" link, and a click on the item itself (data-igitem)', /data-igitem="B0A2"/.test(KH) && /data-igopen="B0A2">Details</.test(KH) && /data-igitem="cp:CP1"/.test(KH));
  ok('…and shows its product the one way: ASIN linked to amazon.com/dp, SKU, copy buttons', /href="https:\/\/www\.amazon\.com\/dp\/B0A2" target="_blank"/.test(KH) && /data-pkcopy="S2"/.test(KH));
  K.run(`igDrawerOpen('B0A2')`);
  const KD = K.els.pkDrBody.innerHTML;
  ok('the drawer\'s sections in order: why, Act, Where it runs, Numbers, Product, History', [...KD.matchAll(/data-pksec="(\w+)"/g)].map(m => m[1]).join() === 'why,act,where,numbers,product,history');
  ok('Where it runs: the campaign table — campaign, ad group and product ad states, bid, budget — and the 10 figures for the window and the last 7 days',
    /Ridhi · CP2/.test(KD) && /<small>Campaign<\/small> <span class="pk-t pk-good">Enabled/.test(KD) && /<small>Product ad<\/small> <span class="pk-t pk-good">Enabled/.test(KD)
    && ['Impr.', 'Clicks', 'CTR', 'Spend', 'Ad sales', 'Orders', 'Units', 'ACoS', 'CPC', 'CVR'].every(h => KD.includes(`<th class="num">${h}</th>`)) && /Window \(advertised-product report, 30 d\)/.test(KD) && /Last 7 days/.test(KD));
  ok('low cover with the ad running → Pause product ad, pre-filled (editable) and ticked; the bar on it, Apply locked with its steps', /<option value="pause-ad" selected>/.test(KD) && /data-pkwtick="0" data-pkid="dr:ig:B0A2" checked/.test(KD)
    && /data-pkact="apply" data-pkid="dr:ig:B0A2" disabled>🔒 Apply to Amazon/.test(KD) && /Apply is locked — waiting for:/.test(KD));
  ok('…the bulk file cannot carry a product ad: said on that row and the button off', /Not in the bulk file: Amazon asks for the Ad ID/.test(KD) && /data-pkact="bulk" data-pkid="dr:ig:B0A2" disabled/.test(KD));
  ok('Numbers: the window and the last 7 days with their dates; total sales, units and TACoS for the window', /Ads · 30 d · 2 Nov–1 Dec/.test(KD) && /Ads · 7 d · 25 Nov–1 Dec/.test(KD) && /Total sales \(ads \+ organic\)/.test(KD) && /TACoS/.test(KD), (KD.match(/Ads · [^<]+/g) || []).join(' | '));
  const n0 = K.run('ST_RL.items.length');
  await K.run(`pkRun('dr:ig:B0A2', 'review')`);
  ok('Send to review from the drawer: one review item (kind stock), as the cards make them', K.run('ST_RL.items.length') === n0 + 1 && K.run(`ST_RL.items.some(x => x.kind === 'stock' && x.stock.act === 'pause-ad' && x.stock.sku === 'S2' && x.key === 'stk:pause-ad:AG2:S2')`));
  K.run(`igDrawerOpen('B0A7')`);
  ok('back in stock, paused by Sellora → Enable product ad, saying why', /<option value="enable-ad" selected>/.test(K.els.pkDrBody.innerHTML) && /Sellora paused it for stock/.test(K.els.pkDrBody.innerHTML));
  K.run(`igDrawerOpen('B0A5')`);
  ok('in no campaign: said, nothing guessed', /In no campaign that Sellora has read/.test(K.els.pkDrBody.innerHTML));
  K.run(`igDrawerOpen('cp:CP1')`);
  ok('a campaign (campaign safety): its ad groups, its own Pause campaign, and its Advertised ASINs', /Advertised ASINs/.test(K.els.pkDrBody.innerHTML) && /dp\/B0A1/.test(K.els.pkDrBody.innerHTML) && /Pause campaign/.test(K.els.pkDrBody.innerHTML));
  const KM = model(K);
  ok('out of stock: "Out now" — never a run-out date in the past', prod(KM, 'B0A1').outNow === true && prod(KM, 'B0A1').outDate === '' && /data-igitem="B0A1"[^]*?Out now/.test(KH) && !/data-igitem="B0A1"(?:(?!data-igitem)[^])*Runs out/.test(KH));
  ok('Ready to advertise shows units a day and organic sales (window sales − ad sales: 30 × ($50 − $10) = $1,200)', /data-igitem="B0A4"(?:(?!data-igitem)[^])*A day<\/small>2\.0(?:(?!data-igitem)[^])*Organic sales 30 d<\/small>\$1,200/.test(KH));
  const Z = app();
  fixture(Z);
  Z.run(`Object.keys(WDAY.rows.B0A9.days).forEach(d => { WDAY.rows.B0A9.days[d].spend = 0; WDAY.rows.B0A9.days[d].adSales = 0; });
    Object.keys(WDAY.rows.B0A1.days).forEach(d => { WDAY.rows.B0A1.days[d].u = 0; WDAY.rows.B0A1.days[d].rev = 0; });
    WDAY.rows.B0A10.days[Object.keys(WDAY.rows.B0A10.days).pop()].spend = 50; PX_MEMO = new Map(); $('paneInvguard').classList.remove('hide'); IG.loaded = true; renderInvGuard();`);
  const ZH = Z.els.igMain.innerHTML, oosCard = ZH.slice(ZH.indexOf('data-igcard="oos"'), ZH.indexOf('data-igcard=', ZH.indexOf('data-igcard="oos"') + 5));
  const order = [...oosCard.matchAll(/data-igitem="(B0A\d+)"/g)].map(m => m[1]);
  ok('card 1 sorted by 7-day ad spend (S10 $64 before S1 $0 spend… S1 has spend, S9 none)', order.indexOf('B0A10') < order.indexOf('B0A1'), order);
  ok('…a product with no ad spend in 7 days folds at the bottom: "No recent spend: pausing saves nothing now"', /No recent spend: pausing saves nothing now/.test(oosCard) && order[order.length - 1] === 'B0A9'
    && oosCard.indexOf('ig-nospend') < oosCard.indexOf('data-igitem="B0A9"'), order);
  ok('velocity 0 is "no sales in 30 d" (dead stock), not a stock-out risk number', /data-igitem="B0A1"(?:(?!data-igitem)[^])*no sales in 30 d/.test(oosCard) && !/data-igitem="B0A1"(?:(?!data-igitem)[^])*A day<\/small>0\.0/.test(oosCard));

  console.log('== 3 Dec: fixes from the screens — the table, the drawer\'s Numbers, stale stock and the refresh ==');
  // 1. THE TABLE: out of stock says "Out now" in Runs out and leaves Cover empty (as the cards); every row opens its details
  const T1 = app();
  fixture(T1);
  T1.run(`$('paneInvguard').classList.remove('hide'); IG.loaded = true; renderInvGuard();`);
  const TH = T1.els.igMain.innerHTML;
  const rowOf = a => { const i = TH.indexOf(`<tr class="rb-row ig-tr" data-igopen="${a}"`); return i < 0 ? '' : TH.slice(i, TH.indexOf('</tr>', i)); };
  const tAsins = [...TH.matchAll(/<tr class="rb-row ig-tr" data-igopen="([^"]+)"/g)].map(m => m[1]);
  ok('table: an out-of-stock row — "Out now" in Runs out, Cover empty, as the cards', /<td class="num ig-nocover"[^>]*><\/td><td><b class="ig-c-low"[^>]*>Out now<\/b><\/td>/.test(rowOf('B0A1')) && !/ days?<\/b>/.test(rowOf('B0A1')), rowOf('B0A1').slice(-400));
  ok('…every out-of-stock row so (B0A1, B0A9, B0A10, B0A11), and no row in stock', ['B0A1', 'B0A9', 'B0A10', 'B0A11'].every(a => /ig-nocover/.test(rowOf(a)) && />Out now</.test(rowOf(a)))
    && tAsins.filter(a => !['B0A1', 'B0A9', 'B0A10', 'B0A11'].includes(a)).every(a => !/Out now|ig-nocover/.test(rowOf(a))), tAsins);
  ok('…"since" is not shown: Sellora keeps no daily stock history (said in the cell\'s tip)', !/since/i.test(strip(rowOf('B0A1'))) && /keeps no daily stock history/.test(rowOf('B0A1')));
  ok('every row opens the drawer: the row (data-igopen) and a "Details" link in its first column', tAsins.length > 5 && tAsins.every(a => { const r = rowOf(a), td = r.slice(0, r.indexOf('</td>')); return new RegExp(`class="sta-linkbtn ig-tdet" data-igopen="${a}"[^>]*>Details</button>`).test(td); }), tAsins.length);
  T1.run(`igDrawerOpen('B0A1')`);
  ok('…and the drawer it opens is that product\'s (Out now in its Product section too)', T1.run('PK.dr.key') === 'ig:B0A1' && /Runs out<\/small><b>Out now/.test(T1.els.pkDrBody.innerHTML));
  ok('sorted by Runs out: out of stock first (it runs out today), then the soonest date', T1.run(`IG.sort = { k: 'out', dir: 1 }; igTableRows(IG_M).slice(0, 4).every(p => p.outNow)`) && T1.run(`(() => { const l = igTableRows(IG_M).filter(p => !p.outNow && p.outDate).map(p => p.outDate); return l.join() === l.slice().sort().join(); })()`));
  ok('the status is a button that shows its card', /<button type="button" class="rb-st ig-st-low ig-stbtn" data-igshow="low"/.test(rowOf('B0A2')));

  // 2. THE DRAWER'S NUMBERS: each block its source and dates; on the same dates Numbers = Where it runs' rows added up
  const N1 = app();
  fixture(N1);
  // B0A2 advertised in a second campaign too (393 impressions, 13 clicks), and the report's dates = PPC & Organic's 30 days
  N1.run(`ST.ag.SP.rows.push({ ag: 'AG2B', cid: 'CP2B', a: 'B0A2', sku: 'S2', i: 393, c: 13, sp: 9.5, o: 1, s: 30, st: 'E' });
    ST.terms = { SP: { from: '${day(30)}', to: '${day(1)}' } }; $('paneInvguard').classList.remove('hide'); IG.loaded = true; renderInvGuard(); igDrawerOpen('B0A2');`);
  const nb = N1.els.pkDrBody.innerHTML, numSec = nb.slice(nb.indexOf('data-pksec="numbers"'), nb.indexOf('data-pksec="product"'));
  const firstRow = numSec.slice(numSec.indexOf('pk-figrow'), numSec.indexOf('</div></div>', numSec.indexOf('pk-figrow')) + 12);
  const want = N1.run(`(() => { const m = pkFigs(pkSumFigs(PK.where['dr:ig:B0A2'].map(r => r.w))); return PK_FIGS.filter(f => ['i', 'c', 'sp', 's', 'o', 'ctr', 'acos', 'cpc', 'cvr'].includes(f[0])).map(([k, l, t]) => [l, pkCell(t, m[k])]); })()`);
  ok('same dates (2 Nov–1 Dec both): ONE window block, from the report', (numSec.match(/<h5 class="pk-h5">Ads · 30 d · /g) || []).length === 1 && /Ads · 30 d · 2 Nov–1 Dec · Amazon&#39;s advertised-product report \(Where it runs, added up\)/.test(numSec), (numSec.match(/<h5 class="pk-h5">[^<]+/g) || []).join(' | '));
  ok('…Numbers = the sum of Where it runs\' rows, figure by figure (impressions 600 + 393, clicks 20 + 13, spend, ad sales, orders and their ratios)', N1.run(`PK.where['dr:ig:B0A2'].length`) === 2
    && want.every(([l, v]) => firstRow.includes(`<small>${l}</small><b>${v}</b>`)) && firstRow.includes('<small>Impr.</small><b>993</b>') && firstRow.includes('<small>Clicks</small><b>33</b>'), firstRow.slice(0, 500));
  ok('…no note: nothing on screen says the dates differ', !/Different dates/.test(numSec));
  // different dates: the report one day earlier → two blocks, each with its source and dates, said on screen
  N1.run(`ST.terms = { SP: { from: '${day(31)}', to: '${day(2)}' } }; igDrawerOpen('B0A2');`);
  const nd = N1.els.pkDrBody.innerHTML, ds = nd.slice(nd.indexOf('data-pksec="numbers"'), nd.indexOf('data-pksec="product"'));
  const heads = (ds.match(/<h5 class="pk-h5">[^<]+/g) || []).map(h => h.replace('<h5 class="pk-h5">', ''));
  ok('different dates: two blocks — the report (1 Nov–30 Nov) and PPC & Organic\'s daily figures (2 Nov–1 Dec)', /^Ads · 1 Nov–30 Nov · Amazon&#39;s advertised-product report/.test(heads[0]) && /^Ads · 30 d · 2 Nov–1 Dec · PPC &amp; Organic&#39;s daily figures$/.test(heads[1]), heads);
  ok('…said on screen, and no figure mixes the two: the report\'s 993 impressions / 33 clicks, the daily figures\' 240 clicks (8 a day × 30) and no impressions', /<b>Different dates:<\/b> the report covers 1 Nov–30 Nov, PPC &amp; Organic&#39;s daily figures 2 Nov–1 Dec/.test(ds)
    && (() => { const rows = ds.split('pk-figrow').slice(1); return /<small>Impr\.<\/small><b>993<\/b>/.test(rows[0]) && /<small>Clicks<\/small><b>33<\/b>/.test(rows[0]) && /<small>Clicks<\/small><b>240<\/b>/.test(rows[1]) && /<small>Impr\.<\/small><b><span class="pk-t pk-na" title="The daily figures hold no impressions"/.test(rows[1]); })(), ds.slice(0, 600));
  ok('…every block names its source and its dates (window, last 7 days, all sales)', heads.length === 4 && heads.every(h => /\d+ (Nov|Dec)/.test(h) && /report|daily figures/.test(h)), heads);
  ok('clicks and orders from Product Performance\'s sums (cl, adO), not "—" as before', N1.run(`IG_M.products.find(p => p.asin === 'B0A2').win.c`) === 240 && N1.run(`IG_M.products.find(p => p.asin === 'B0A2').win.o`) === 30);
  ok('…the report\'s dates on Where it runs\' window line too', /Window \(advertised-product report, 30 d\) · 1 Nov–30 Nov/.test(nd));
  const N2 = app();
  fixture(N2);
  N2.run(`$('paneInvguard').classList.remove('hide'); IG.loaded = true; renderInvGuard(); igDrawerOpen('B0A2');`);
  ok('the report\'s dates not known (no search-term report read with it): two blocks, "its dates are not stored", never merged', /Ads · its dates are not stored · Amazon&#39;s advertised-product report/.test(N2.els.pkDrBody.innerHTML) && /Dates not matched:<\/b> the report's dates are not stored with it, PPC &amp; Organic&#39;s daily figures cover 2 Nov–1 Dec/.test(N2.els.pkDrBody.innerHTML));
  N2.run(`igDemoSet(true); igDrawerOpen('B0DEMO02');`);
  ok('Demo data: the demo\'s report carries its own dates (the demo\'s 30 days) → one block from its rows', /Ads · 30 d · [^<]* · Amazon&#39;s advertised-product report \(Where it runs, added up\)/.test(N2.els.pkDrBody.innerHTML) && !/Different dates|Dates not matched/.test(N2.els.pkDrBody.innerHTML));

  // 3. STALE STOCK: when it was read, and the app's own refresh right there
  const R1 = app();
  fixture(R1, { stockH: 30 });
  R1.run(`$('paneInvguard').classList.remove('hide'); IG.loaded = true; renderInvGuard();`);
  const RB = R1.els.igMain.innerHTML, RA = R1.els.igAsOf.innerHTML;
  ok('a card blocked by old stock says when it was read and the rule ("read 1 Dec, 14:00; a pause needs it under 24 h")', /Stock data is 30 h old \(read \d+ Dec, \d\d:\d\d; a pause needs it under 24 h\): no pause from stale stock/.test(RB), (RB.match(/Stock data is[^<]+/) || [''])[0]);
  ok('…and how to fix it: Refresh stock now, Read saved stock again, the Forecast and Listing Health', /data-igrs="pull"/.test(RB) && /data-igrs="read"/.test(RB) && /data-iggo="fcast"/.test(RB) && /data-iggo="health"/.test(RB));
  ok('…the data line too: "Stock data is 30 hours old (read …)", with the same buttons', /Stock data is 30 hours old \(read \d+ Dec, \d\d:\d\d\): no pause is offered until it is under 24 h old/.test(RA) && /data-igrs="pull"/.test(RA));
  ok('…the refresh off where it cannot run, saying why (this sandbox has no Forecast loaded)', /data-igrs="pull" disabled title="The Forecast&#39;s stock refresh is not loaded"/.test(RB));
  R1.run(`igDrawerOpen('B0A1')`);
  ok('…the drawer of a blocked product offers it too (its links the kit\'s, as the drawer sits outside the page)', /data-igrs="pull"/.test(R1.els.pkDrBody.innerHTML) && /data-pkgo="fcast"/.test(R1.els.pkDrBody.innerHTML));

  // "check that the refresh really updates the time Inventory Guard reads": the Forecast's Refresh stock and Listing Health's /
  // Parent Listing Review's save (saveStockDoc), run for real over the sandbox's stores
  const SRC2 = SRC + '\n;\n' + ['core/stock-doc.js', 'sales/forecast.js'].map(f => `/* ${f} */\n` + fs.readFileSync(path.join(APP, f), 'utf8')).join('\n;\n');
  const written = [];
  const F1 = app({ src: SRC2, setDoc: async (ref, v) => { written.push([ref.c, ref.id, Object.keys(v).sort().join()]); } });
  fixture(F1, { stockH: 30 });
  F1.run(`location.hostname = 'sellora.web.app'; FO_RS.confirm = 0; globalThis.alWho = () => 'Asha'; globalThis.serverTimestamp = () => ({ server: true });
    globalThis.pollReport = async q => ({ rows: [{ sku: 'S1', available: 25 }, { sku: 'S2', available: 12 }, { sku: 'S9', available: 0 }] });
    $('paneInvguard').classList.remove('hide'); IG.loaded = true; renderInvGuard();`);
  const at0 = F1.run('VI.data.stock.SP.at');
  ok('live site, a person with Listing Health: "Refresh stock now" is on', /data-igrs="pull" title=/.test(F1.els.igMain.innerHTML) && !/data-igrs="pull" disabled/.test(F1.els.igMain.innerHTML));
  await F1.run(`igRsGo('pull')`);
  const at1 = F1.run('VI.data.stock.SP.at');
  ok('Refresh stock now: the FBA report saved (stock/SP) and the time Inventory Guard reads moves to now', written.some(w => w[0] === 'stock' && w[1] === 'SP') && at1 !== at0 && Math.abs(Date.parse(at1) - F1.run('Date.now()')) < 5000, [at0, at1, written]);
  ok('…the page then: no "Stock data is … h old" block, the new figures (S1: 25 fulfillable), and it says so', !/Stock data is \d+ h old/.test(F1.els.igMain.innerHTML) && F1.run(`IG_M.products.find(p => p.asin === 'B0A1').ful`) === 25 && /Stock now read/.test(F1.run('IG.rsMsg')), F1.run('IG.rsMsg'));
  const F2 = app({ src: SRC2, setDoc: async () => {} });
  fixture(F2, { stockH: 30 });
  F2.run(`globalThis.serverTimestamp = () => ({ server: true }); $('paneInvguard').classList.remove('hide'); IG.loaded = true; renderInvGuard();`);
  await F2.run(`saveStockDoc('SP', { S1: 3, S2: 12 }, null)`);
  F2.run('renderInvGuard()');
  ok('Listing Health\'s / Parent Listing Review\'s refresh (saveStockDoc): the copy Inventory Guard reads takes the new time at once', Math.abs(Date.parse(F2.run('VI.data.stock.SP.at')) - F2.run('Date.now()')) < 5000
    && !/Stock data is \d+ h old/.test(F2.els.igMain.innerHTML) && /\(0 h\)/.test(F2.els.igAsOf.innerHTML), F2.els.igAsOf.innerHTML.slice(0, 300));
  const F3 = app({ src: SRC2, getDoc: async ref => (ref.c === 'stock' && ref.id === 'SP' ? { exists: () => true, data: () => ({ m: { S1: 4 }, at: { toDate: () => new Date(F3.run('Date.now()') - 3600000) } }) } : { exists: () => false, data: () => ({}) }) });
  fixture(F3, { stockH: 30 });
  F3.run(`$('paneInvguard').classList.remove('hide'); IG.loaded = true; renderInvGuard();`);
  await F3.run(`igRsGo('read')`);
  ok('Read saved stock again: a refresh made elsewhere (1 h ago) is read, the page fresh, and it says when', /Stock now read/.test(F3.run('IG.rsMsg')) && !/Stock data is \d+ h old/.test(F3.els.igMain.innerHTML) && F3.run(`IG_M.products.find(p => p.asin === 'B0A1').ful`) === 4, F3.run('IG.rsMsg'));
  const F4 = app({ src: SRC2 });
  fixture(F4, { stockH: 30 });
  F4.run(`$('paneInvguard').classList.remove('hide'); IG.loaded = true; renderInvGuard();`);
  ok('the test site: the pull is off and says so (stock refreshes on live Sellora); the read stays on', /data-igrs="pull" disabled title="Test site: stock refreshes on live Sellora"/.test(F4.els.igMain.innerHTML) && /data-igrs="read" title=/.test(F4.els.igMain.innerHTML));
  F4.run('igDemoSet(true)');
  ok('Demo data: both off', /data-igrs="pull" disabled title="Off while the demo is on"/.test(F4.run('igRsHtml()')));
  const F5 = app({ src: SRC2 });
  fixture(F5);
  F5.run(`$('paneInvguard').classList.remove('hide'); IG.loaded = true; renderInvGuard(); igDrawerOpen('B0A6')`);
  ok('the drawer\'s Product section: "Open its forecast" (where the Forecast is loaded) and, overstocked, "Plan a deal"', /data-igfo="B0A6">Open its forecast/.test(F5.els.pkDrBody.innerHTML) && /data-pkgo="deals">Plan a deal/.test(F5.els.pkDrBody.innerHTML));
  F5.run(`igDrawerOpen('B0A2')`);
  ok('…a product not overstocked: no deal link; and none of it in the demo', !/Plan a deal/.test(F5.els.pkDrBody.innerHTML) && (() => { F5.run(`igDemoSet(true); igDrawerOpen('B0DEMO06')`); return !/data-igfo=/.test(F5.els.pkDrBody.innerHTML); })());
  console.log('== Stage 5: Cover as a number range; Both brands ==');
  {
    const G = app();
    fixture(G);
    G.run(`$('paneInvguard').classList.remove('hide'); IG.loaded = true; renderInvGuard();`);
    const shown = () => G.run(`(() => { const V = igVisible(IG_M); return Object.values(V).flatMap(v => v.items.concat(v.idle)).filter(c => c.p).map(c => c.p.asin).sort(); })()`);
    G.run(`IG.f.cover = 'over'; renderInvGuard();`);
    const over = shown();
    ok('the "> 90 d" preset fills the range: "more than 90" in the first box, the second empty', /data-igfcmin="1" value="90"/.test(G.els.igFilters.innerHTML) && /data-igfcmax="1" value=""/.test(G.els.igFilters.innerHTML), G.els.igFilters.innerHTML.match(/ig-crange.{0,400}/));
    G.run(`IG.f.cover = ''; IG.f.cmin = '90'; IG.f.cmax = ''; renderInvGuard();`);
    ok('…typing "more than 90" shows the same products as the preset', shown().join() === over.join() && over.length > 0, shown().join() + ' / ' + over.join());
    G.run(`IG.f.cmin = ''; IG.f.cmax = String(IG_M.set.low); renderInvGuard();`);
    const lt14 = shown();
    G.run(`IG.f.cmax = ''; IG.f.cover = 'low'; renderInvGuard();`);
    ok('…"under 5" (this account\'s low-cover line) = the "< 5 d" preset', G.run('IG_M.set.low') === 5 && shown().join() === lt14.join() && lt14.length > 0, lt14.join());
    G.run(`IG.f.cover = ''; IG.f.cmin = '10'; IG.f.cmax = '200'; renderInvGuard();`);
    const cov = G.run(`IG_M.products.filter(p => igPass(p, IG_M)).map(p => p.cover)`);
    ok('…a range both ways: every product shown has cover more than 10 and under 200 days', cov.length > 0 && cov.every(c => c > 10 && c < 200), cov.join());
    ok('…its Excel filter line says it ("more than 10 and under 200 d")', G.run(`JSON.stringify(igXlSpec().filters)`).includes('["Cover","more than 10 and under 200 d"]'));
    ok('…no preset on while typed days are in', !/data-igfcover="(low|watch|over)" aria-pressed="true"/.test(G.els.igFilters.innerHTML) && !/class="segbtn on" type="button" data-igfcover/.test(G.els.igFilters.innerHTML));
    G.run(`IG.f = Object.assign({}, IG_F_DEF); renderInvGuard();`);
    // Both brands: the same products under Cotton Print Club too (a copy of Ridhi's stock, ads and settings).
    G.run(`VI.data.stock.CPC = JSON.parse(JSON.stringify(VI.data.stock.SP)); ST.ag.CPC = JSON.parse(JSON.stringify(ST.ag.SP)); ST.ent.d.CPC = JSON.parse(JSON.stringify(ST.ent.d.SP));
      STS.CPC = Object.assign({}, STS.SP); Object.keys(WEEKLY.rows).forEach(a => { WEEKLY.rows[a].brand = WEEKLY.rows[a].brand; });`);
    const one = b => G.run(`(() => { const S = igSources(); const M = igModel(S, '${b}'); return { boxes: M.boxes, n: M.products.length }; })()`);
    const sp = one('SP'), cpc = one('CPC');
    G.run(`IG.brand = 'ALL'; renderInvGuard();`);
    const main = G.els.igMain.innerHTML;
    ok('"Both brands": Ridhi\'s part, then Cotton Print Club\'s, each with its own boxes and table', /<section class="ig-bsec" data-igb="SP"><h3 class="ig-bh">Ridhi<\/h3>/.test(main) && /<section class="ig-bsec" data-igb="CPC"><h3 class="ig-bh">Cotton Print Club<\/h3>/.test(main)
      && main.indexOf('data-igb="SP"') < main.indexOf('data-igb="CPC"') && (main.match(/ig-bsec/g) || []).length === 2);
    ok('…the filter row counts both (the boxes added up, every product)', G.run(`IG_M.b`) === 'ALL' && G.run(`IG_M.boxes.oos`) === sp.boxes.oos + cpc.boxes.oos && G.run(`IG_M.boxes.risk`) === sp.boxes.risk + cpc.boxes.risk
      && G.run(`IG_M.products.length`) === sp.n + cpc.n, JSON.stringify([G.run('IG_M.boxes'), sp.boxes, cpc.boxes]));
    ok('…nothing ticked or offered for both at once (each brand acts in its own account)', G.run(`igTicked().length`) >= 0 && /0 ticked/.test(G.els.igSel.innerHTML) || G.els.igSel.classList.contains('hide'));
    const sec = { dataset: { igb: 'CPC' } };
    const ev = el => ({ target: { closest: s => (s === '[data-igb]' ? sec : s === 'button,input,select,[data-igitem],[data-igopen]' ? el : null) } });
    ok('…a button inside Cotton Print Club\'s part opens Cotton Print Club, saying so', G.run(`igBothRoute`)(ev({})) === true && G.run('IG.brand') === 'CPC' && /Showing Cotton Print Club to act on it/.test(G.run('IG.msg')));
    G.run(`IG.brand = 'ALL'; IG.msg = ''; renderInvGuard();`);
    const evBox = { target: { closest: s => (s === '[data-igb]' ? sec : /data-igbox/.test(s) ? {} : null) } };
    ok('…a box, the sort or the forecast days work across both (no switch)', G.run(`igBothRoute`)(evBox) === false && G.run('IG.brand') === 'ALL');
    const X = G.run(`igXlSpec()`);
    ok('…Download Excel holds both brands: "Ridhi + Cotton Print Club", every product row of each', X && X.brand === 'Ridhi + Cotton Print Club'
      && X.sheets.find(s => s.name === 'Products').rows.length === (() => { G.run(`IG.brand = 'SP'; renderInvGuard();`); const a = G.run(`igXlSpec()`).sheets.find(s => s.name === 'Products').rows.length; G.run(`IG.brand = 'CPC'; renderInvGuard();`); const c = G.run(`igXlSpec()`).sheets.find(s => s.name === 'Products').rows.length; G.run(`IG.brand = 'ALL'; renderInvGuard();`); return a + c; })(),
      X && X.sheets.map(s => s.name + ':' + s.rows.length).join());
  }  {
    // Stage 5: Inventory Guard's filters in the address and as a saved view.
    const G = app();
    fixture(G);
    G.URLSearchParams = URLSearchParams; G.decodeURIComponent = decodeURIComponent;
    G.run(`globalThis.TAB_NOW = 'invguard'; location.pathname = '/'; globalThis.history = { state: null, replaceState(s, t, u) { location.hash = u.slice(u.indexOf('#')); } };`);
    G.run(`$('paneInvguard').classList.remove('hide'); IG.loaded = true; IG.f.cover = 'low'; IG.f.act = false; IG.q = 'runner'; renderInvGuard();`);
    ok('Stage 5 · the address holds the filters that differ from the defaults ("#invguard?q=runner&cover=low&act=0")', G.run('location.hash') === '#invguard?q=runner&cover=low&act=0', G.run('location.hash'));
    G.run(`pkViewSave('invguard', 'Low, all'); location.hash = '#invguard?brand=CPC&cmin=30&deal=1'; IG_F.read();`);
    ok('…read back on opening: brand, cover range, deal soon; the rest kept', G.run('IG.brand') === 'CPC' && G.run('IG.f.cmin') === '30' && G.run('IG.f.deal') === true && G.run('IG.f.cover') === 'low');
    G.run(`IG.brand = 'SP'; pkViewPick('invguard', 'v:Low, all')`);
    ok('…the saved view picked: exactly its filters (deal and the range back to the defaults)', G.run('IG.f.cover') === 'low' && G.run('IG.f.act') === false && G.run('IG.q') === 'runner' && G.run('IG.f.deal') === false && G.run('IG.f.cmin') === '' && G.run('IG.brand') === 'SP');
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
