/* THE ADS AUDIT, 30 Nov 2026 (Batch D, part A): the figures each Ads page shows agree, over the real files.
 *   node tests/ads-audit-test.js
 * Two stub pages: Search Term Analysis's (ppc-history-test.js's setup, with a small account) and the Ads files in one sandbox
 * (sales-dashboard, account-trends, search-terms, ngram, placement, placement-decide, ppc-history, ads-charts, ads-health,
 * ppc-organic, ppc-new, product-why — in src/app/ORDER's order), with every other global stubbed.
 * Covers:
 *   1. Plan my moves: only title, why and keys; a self-talking why cut to its first plain sentence (Claude's, the rules', a kept one)
 *   2. one definition per figure: Burning money = its chips = the plan's first line; each move's share of Burning money, each
 *      term row once, the moves adding up to at most it; Claude's move and the rules' move with the same keys worth the same;
 *      the By target chips carry no $ and say their unit
 *   3. counts in one unit: Suggestions = the All view's action chips (term rows), targets and words apart; Burning money's
 *      chips add up to its "on N term rows"
 *   4. the small terms' own line beside Burning money; 5. "N term rows not judged: no target" first on the page
 *   6. PPC History: a device named by its id, each row with the browser it was recorded with
 *   8. the Overview: a week is complete only when every day has sales; "sales data ends 23 Nov"; Last full week = the last
 *      full one
 *   9. the cards and the bar chart: the same figures over the same days (also with the stretch picked by hand), and no
 *      half-merged store while the nightly run waits
 *  10. "Bringing in last night's figures…" ends: done, an error with its reason, or a timeout
 *  11. the Overview's Money at stake is Search Term Analysis's figure, window (settled, days 8–37) and name
 *  12. Product Performance's Today: order items and units from one snapshot, never more order items than units; "US Pacific"
 *  13. SP sales over 7 / 14 / 30 days: one window in the report → the other two "not available", never a copy
 *  14. discontinued in one unit; "SP ACoS 55%+" one rule;  15. Why did it move: the traffic split keeps each part's sign */
const fs = require('fs'), path = require('path'), vm = require('vm');
const { setup } = require('./ppc-history-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : '')); } };
const strip = html => String(html).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const money0 = v => '$' + Math.round(v).toLocaleString('en-US');
const APP = path.join(__dirname, '..', 'src', 'app');
const tick = () => new Promise(r => setImmediate(r));

/* ---------- Search Term Analysis's stub page, with a small account ---------- */
const nowIst = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 16).replace('T', ' ');
const T = (t, cid, ag, c, sp, o, s, kw, mt) => ({ t, cid, ag, c, sp, o: o || 0, s: s || 0, i: c * 20, kw: kw || 'close-match', mt: mt || 'TARGETING_EXPRESSION_PREDEFINED' });
// Ridhi with a target set (so above break-even is judged), Cotton Print Club with none unless o.cpcTarget; small terms
// (dropped / dropSpend) in Ridhi's settled window.
function stAccount(ST, STS, DEF, o) {
  o = o || {};
  const SP = [
    T('table runner', 'c1', 'a1', 200, 100, 20, 500, 'table runner', 'BROAD'),
    T('plastic table runner', 'c1', 'a1', 90, 27, 0, 0, 'table runner', 'BROAD'),
    T('plastic tablecloth', 'c2', 'a2', 60, 18, 0, 0),
    T('vinyl table runner', 'c1', 'a1', 60, 15, 0, 0, 'table runner', 'BROAD'),
    T('vinyl tablecloth', 'c2', 'a2', 140, 12, 0, 0),
    T('vinyl napkins', 'c3', 'a3', 20, 20, 3, 30, 'vinyl napkins', 'PHRASE'),
    T('linen napkins', 'c2', 'a2', 40, 20, 6, 120),
    T('linen placemats', 'c2', 'a2', 10, 6, 3, 60),
    T('pricey runner', 'c1', 'a1', 60, 60, 3, 60, 'table runner', 'BROAD'),
    T('silk runner', 'c1', 'a1', 50, 50, 3, 50, 'table runner', 'BROAD'),
    T('paper doilies', 'c2', 'a2', 150, 8, 0, 0),
  ];
  const CPC = [T('cotton print club napkins', 'k1', 'b1', 30, 6, 4, 80, 'napkins', 'BROAD'), T('plain napkins', 'k1', 'b1', 40, 12, 1, 20, 'napkins', 'BROAD'),
    T('block print napkins', 'k1', 'b1', 25, 9, 2, 40, 'napkins', 'BROAD')];
  const names = { c1: 'SP - Runner - Broad', c2: 'SP - Napkins - Auto', c3: 'SP - Exact', a1: 'Runner broad', a2: 'Napkins auto', a3: 'Exact napkins', k1: 'CPC - Napkins', b1: 'Napkins' };
  ST.set = { at: nowIst(), d: { SP: { rows: SP, from: '2026-10-14', to: '2026-11-12', names, grams: [], dropped: 40, dropSpend: 100 },
    CPC: { rows: CPC, from: '2026-10-14', to: '2026-11-12', names } } };
  ST.tgts = { SP: { rows: [{ t: 'table runner', mt: 'BROAD', ag: 'a1', cid: 'c1', c: 460, sp: 262, o: 29, s: 670 }, { t: 'close-match', mt: 'TARGETING_EXPRESSION_PREDEFINED', ag: 'a2', cid: 'c2', c: 400, sp: 160, o: 14, s: 300 },
    { t: 'vinyl napkins', mt: 'PHRASE', ag: 'a3', cid: 'c3', c: 20, sp: 20, o: 3, s: 30 }], names },
    CPC: { rows: [{ t: 'napkins', mt: 'BROAD', ag: 'b1', cid: 'k1', c: 95, sp: 27, o: 7, s: 140 }], names } };
  ST.terms = {};
  ST.ag = { SP: { rows: [{ ag: 'a1', a: 'B0RUNNER01', s: 600, sp: 150 }, { ag: 'a2', a: 'B0NAPKIN01', s: 300, sp: 160 }, { ag: 'a3', a: 'B0NAPKIN01', s: 50, sp: 23 }],
    groups: { a1: { a: ['B0RUNNER01'] }, a2: { a: ['B0NAPKIN01'] }, a3: { a: ['B0NAPKIN01'] } }, parent: {} },
  CPC: { rows: [{ ag: 'b1', a: 'B0CPCNAP01', s: 140, sp: 27 }], groups: { b1: { a: ['B0CPCNAP01'] } }, parent: {} } };
  ST.ent = { at: nowIst(), d: { SP: { kw: [], tg: [], neg: [], cp: {}, ag: {} }, CPC: { kw: [], tg: [], neg: [], cp: {}, ag: {} } } };
  ST.loaded = true; ST.extra = true; ST.costs = false;
  const fresh = { ok: true, at: nowIst(), err: {} };
  ST.src = { srchTerm: fresh, targeting: fresh, adGroup: fresh, adEntities: fresh, stSettled: fresh, tgtSettled: fresh };
  STS.SP = Object.assign({}, DEF.SP, { fallbackTgt: 30, fallbackBe: 45 });
  STS.CPC = Object.assign({}, DEF.CPC, o.cpcTarget ? { fallbackTgt: 30, fallbackBe: 45 } : {});
  STS.where = 'fs';
  STS.stamp = (STS.stamp || 0) + 1;
}
const ST_NAMES = ['ST', 'STS', 'STA_SET_DEF', 'staModel', 'staLists', 'staBurnSum', 'staActBar', 'staActOf', 'staActCount', 'staPlanRules', 'staPlanRows', 'staPlanHead',
  'staPlanClean', 'staPlanText', 'staPlanDraw', 'staMoveMoney', 'staSummary', 'staBoxes', 'staSmall', 'staTgtWarn', 'staNoTgtCount', 'staNumbers', 'staStake', 'renderSt',
  'setView: (v, s) => { ST_VIEW = v; ST_SUB = s || ST_SUB; }', 'setPlan: p => { STA_PLAN = p; }', 'ppchDev1', 'ppchDevName', 'ppchDeviceId'];
function stPage(o) {
  const S = setup({ names: ST_NAMES });
  stAccount(S.C.ST, S.C.STS, S.C.STA_SET_DEF, o);
  S.$('stBrand').value = 'ALL';
  return S;
}

/* ---------- the Ads files in one sandbox ---------- */
const FILES = ['core/page-kit.js', 'sales/sales-dashboard.js', 'ads/ads-numbers.js', 'ads/account-trends.js', 'ads/search-terms.js', 'ads/ngram.js', 'ads/placement.js', 'ads/placement-decide.js',
  'ads/ppc-history.js', 'ads/ads-charts.js', 'ads/ads-health.js', 'ads/ppc-organic.js', 'ads/ppc-new.js', 'ads/product-why.js'];
const SRC = FILES.map(f => `/* ${f} */\n` + fs.readFileSync(path.join(APP, f), 'utf8')).join('\n;\n');
function makeEl(id, vals) {
  const cls = new Set(/^pane/.test(id) ? ['hide'] : []);
  return { id, value: vals[id] != null ? vals[id] : '', checked: false, innerHTML: '', textContent: '', hidden: false, title: '', dataset: {}, style: { setProperty() {}, removeProperty() {} }, disabled: false,
    options: [{ value: 'ALL' }, { value: 'SP' }, { value: 'CPC' }], clientWidth: 900, className: '',
    classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c), toggle: (c, on) => { const v = on === undefined ? !cls.has(c) : !!on; if (v) cls.add(c); else cls.delete(c); return v; } },
    addEventListener() {}, setAttribute() {}, removeAttribute() {}, getAttribute: () => null, querySelector: () => null, querySelectorAll: () => [], focus() {}, closest: () => null,
    appendChild() {}, insertAdjacentHTML() {}, scrollIntoView() {}, remove() {}, getBoundingClientRect: () => ({ width: 900, height: 300, left: 0, top: 0 }) };
}
const stub = () => new Proxy(function () {}, { get: (t, k) => (k === 'then' ? undefined : k === Symbol.toPrimitive ? () => '' : stub()), apply: () => stub() });
let STUBS = [];
// o: { now (ISO), vals (element values), baCall, timers ('now': run every timer at once) }.
function ads(o) {
  o = o || {};
  for (let tries = 0; tries < 400; tries++) {
    const els = {};
    const vals = Object.assign({ tBrand: 'ALL', tSpan: '13', stBrand: 'ALL', ppchBrand: 'ALL', plcBrand: 'ALL' }, o.vals || {});
    const $ = id => els[id] || (els[id] = makeEl(id, vals));
    const store = {};
    const base = {
      __now: Date.parse(o.now || '2026-11-30T20:00:00Z'), $, els, console: { log() {}, warn() {}, error() {}, info() {}, table() {} }, Intl, Math, JSON, Promise, Set, Map, WeakMap,
      Number, String, Object, Array, isFinite, isNaN, parseFloat, parseInt, Symbol, Proxy, Error, RegExp, encodeURIComponent, decodeURIComponent,
      setTimeout: o.timers === 'now' ? (f, ms) => { Promise.resolve().then(f); return 0; } : (f, ms) => { if (!(ms > 1000)) Promise.resolve().then(f); return 0; },
      clearTimeout() {}, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, performance: { now: () => 0 },
      localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
      document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, createElement: () => makeEl('x', {}), body: makeEl('body', {}), head: makeEl('head', {}), visibilityState: 'visible' },
      window: { addEventListener() {}, getSelection: () => '' }, navigator: { userAgent: '', userAgentData: null }, CSS: { escape: s => s },
      ResizeObserver: undefined, IntersectionObserver: undefined, MutationObserver: function () { this.observe = () => {}; },
      adBrands: () => ['SP', 'CPC'], tBrands: () => ['SP', 'CPC'], BRAND_NAME: { SP: 'Ridhi', CPC: 'CPC' }, ME: { email: 'x@example.com', admin: true, tabs: ['st', 'trends', 'ppcn', 'weekly'] },
      PF_MODEL: { oh: 0, sal: 0, ref: 15, fba: 0, ret: 0 }, COST: {}, COST_AT: '', pfCostOf: () => null, CP: { costErr: '', stock: {}, loaded: false }, cpLoadBasics: async () => {}, loadCosts: async () => {},
      HEALTH: { SP: { rows: [] }, CPC: { rows: [] } }, PNAME: {}, IML: {}, AMZ: { map: null, snapAt: {} }, TAB_NOW: '', API: { url: '', key: '' },
      auth: { currentUser: { uid: 'u1', getIdToken: async () => 't' } }, db: {}, doc: () => ({}), collection: () => ({}), getDoc: async () => ({ exists: () => false, data: () => ({}) }),
      getDocs: async () => ({ docs: [], forEach() {} }), setDoc: async () => {}, onSnapshot: () => () => {}, query: () => ({}), where: () => ({}), orderBy: () => ({}), serverTimestamp: () => 0,
      runTransaction: async () => {}, baCall: o.baCall || (async () => { throw new Error('nothing cached'); }), showTab() {},
    };
    STUBS.forEach(n => { if (!(n in base)) base[n] = stub(); });
    const ctx = vm.createContext(base);
    vm.runInContext(`(() => { const RD = Date; class FD extends RD { constructor(...a) { if (a.length) super(...a); else super(globalThis.__now); } static now() { return globalThis.__now; } } globalThis.Date = FD; })();`, ctx);
    try {
      vm.runInContext(SRC, ctx, { filename: 'ads.js' });
      ctx.run = code => vm.runInContext(code, ctx);
      return ctx;
    } catch (e) {
      const m = /^(\w+) is not defined/.exec(e.message);
      if (m && !STUBS.includes(m[1])) { STUBS.push(m[1]); continue; }
      throw e;
    }
  }
  throw new Error('sandbox: too many missing globals');
}
const day = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
// The Overview's store: every day from June to `salesTo` with sales, ad figures to `adTo` (both brands), a little pattern.
function trendStore(C, salesTo, adTo) {
  const d = { SP: {}, CPC: {} };
  for (let x = '2026-06-01'; x <= '2026-11-30'; x = day(x, 1)) {
    const i = Date.parse(x) / 864e5 % 17, s = x <= salesTo, a = x <= adTo && x >= '2026-08-20';
    d.SP[x] = [s ? 30000 + i * 311 : 0, s ? 300 : 0, s ? 280 : 0, a ? 50000 : 0, a ? 900 : 0, a ? 5500 + i * 41 : 0, a ? 120 : 0, a ? 17000 + i * 97 : 0];
    d.CPC[x] = [s ? 9000 + i * 77 : 0, s ? 90 : 0, s ? 80 : 0, a ? 20000 : 0, a ? 300 : 0, a ? 1600 + i * 13 : 0, a ? 40 : 0, a ? 5200 + i * 19 : 0];
  }
  C.run(`TREND = { d: ${JSON.stringify(d)}, at: '2026-11-30 06:10', adAt: '', adFrom: '2026-08-20', adTo: '${adTo}', pending: [], adDone: {} }; T_GRAN = 'week';`);
}

// Required (ads-numbers-test.js, a preview script): only the stub pages. Run: the tests.
module.exports = { stPage, stAccount, ads, trendStore, strip, money0, tick, day, T, nowIst };
if (require.main === module) (async () => {
  /* ================= 1. Plan my moves: title, why, keys only ================= */
  console.log('== 1. Plan my moves shows only title, why and keys ==');
  {
    const { C, $ } = stPage();
    const why = '…wait, none of these are our own brand terms. Negate 3 search terms that spent $120 with no order. Actually let me re-check the CPC rows?';
    ok('a self-talking why: only its first plain sentence', C.staPlanText(why, 300) === 'Negate 3 search terms that spent $120 with no order.', C.staPlanText(why, 300));
    ok('a plain why is kept as it is', C.staPlanText('Block "plastic" in 2 campaigns — $45 spent with no order.', 300) === 'Block "plastic" in 2 campaigns — $45 spent with no order.');
    ok('a quoted search term never trips it ("wait staff apron")', C.staPlanText('Negate "wait staff apron" — $30 with no order.', 300) === 'Negate "wait staff apron" — $30 with no order.');
    ok('all self-talk: nothing shown', C.staPlanText('Hmm… let me think about this?', 300) === '');
    const m = C.staPlanClean({ id: 'ai0', kind: 'ai', title: 'Hmm, wait. Cut plastic', why, keys: ['k1'], thinking: 'secret', money: 999, note: 'x' }, 0);
    ok('only id, kind, title, why and keys are kept (no thinking, no money, no note)', JSON.stringify(Object.keys(m)) === '["id","kind","title","why","keys"]' && m.title === 'Cut plastic', JSON.stringify(m));
    ok('a title that is all self-talk becomes "Move n"', C.staPlanClean({ title: 'Wait… hmm?', keys: ['a'] }, 2).title === 'Move 3');
    // Drawn: a plan kept from earlier today (before this change) with self-talk and its own old money is drawn clean.
    const L = C.staLists(), rk = C.staPlanRules(L);
    C.setPlan({ at: Date.now(), src: 'ai', model: 'Claude', brand: 'ALL', view: '', note: '', moves: [{ id: 'ai0', kind: 'ai', title: rk[0].title, why, keys: rk[0].keys, money: 3634, thinking: 'no' }] });
    C.staPlanDraw(false);
    const body = $('stPlanBody').innerHTML;
    ok('the drawn plan shows none of the self-talk and no old "at stake" figure', !/wait|Actually|re-check/i.test(strip(body)) && !/\$3,634/.test(body) && /Negate 3 search terms that spent \$120 with no order\./.test(body), strip(body).slice(0, 400));
    ok('the fallback (rules) plan goes through the same cleaning', rk.every(x => JSON.stringify(Object.keys(x)) === '["id","kind","title","why","keys"]'));
  }

  /* ================= 2. one definition per figure ================= */
  console.log('== 2. Burning money, the chips and the plan: one definition, one window ==');
  {
    const { C, $ } = stPage();
    $('paneSt').classList.remove('hide');
    C.setView('burn', 'term');
    C.renderSt();
    const L = C.staLists(), B = C.staBurnSum(L.burn);
    const chips = $('stActBar').innerHTML;
    const chipSum = Object.values(B.by).reduce((t, x) => t + x.sp, 0);
    ok('Burning money box = its chips added up (term rows, same window and filters)', L.burn.length > 0 && Math.abs(chipSum - B.sp) < 0.005 && $('stBoxes').innerHTML.includes(money0(B.sp)) && chips.includes(`<span>${L.burn.length} · ${money0(B.sp)}</span>`), `${B.sp} / ${chipSum}`);
    const R = C.staPlanRules(L), H = C.staPlanHead(L, R);
    ok('the plan\'s first line is the same sum', Math.abs(H.sp - B.sp) < 0.005 && H.html.includes(money0(B.sp)));
    ok('the moves add up to at most Burning money, each term row once', H.cover <= B.sp + 0.005 && H.money.reduce((t, x) => t + x.n, 0) <= L.burn.length, `${H.cover} / ${B.sp}`);
    // A move's figure is exactly the burned $ of the term rows of Burning money it reaches.
    const burnKeys = new Map(L.burn.map(r => [r.key, r]));
    const m0 = R[0], mm = C.staMoveMoney(L, m0.keys);
    ok('a move\'s figure = the burned $ of Burning money\'s term rows it reaches', mm.sp <= B.sp + 0.005 && mm.sp >= 0 && (m0.keys.filter(k => burnKeys.has(k)).length === 0 || mm.sp > 0), JSON.stringify(mm));
    ok('a word or keyword move\'s reach outside Burning money is said apart, never added (beyond)', R.every((m, i) => H.money[i].sp <= B.sp + 0.005) && typeof mm.beyond === 'number');
    // Claude's move with the same keys as the rules' move: the same figure (one function, the same rows).
    C.setPlan({ at: Date.now(), src: 'ai', model: 'Claude', brand: 'ALL', view: '', note: '', moves: [{ id: 'ai0', kind: 'ai', title: 'Same move', why: 'Same rows.', keys: m0.keys.slice() }] });
    C.staPlanDraw(false);
    const aiBody = $('stPlanBody').innerHTML;
    ok('Claude\'s move and the rules\' move with the same keys are worth the same', aiBody.includes(`<b>${money0(mm.sp)}</b> of Burning money`), strip(aiBody).slice(0, 300));
    // By target: keywords, not term rows, and no $.
    C.setView('burn', 'target');
    C.staActBar(L.burnTgt);
    const tb = $('stActBar').innerHTML;
    ok('By target: the chips count keywords and targets, with no $, and say so', /Next step · keywords and targets/.test(tb) && /not term rows/.test(tb) && !/\$\d/.test(strip(tb)), strip(tb));
  }

  /* ================= 3. counts in one unit ================= */
  console.log('== 3. Suggestions and the action chips count the same unit ==');
  {
    const { C, $ } = stPage();
    $('paneSt').classList.remove('hide');
    C.setView('all', 'term');
    C.renderSt();
    const L = C.staLists(), A = C.staActCount(L);
    C.staActBar(L.all);
    const bar = $('stActBar').innerHTML;
    const chip = k => { const m = new RegExp(`data-a="${k}"[^>]*>[^<]*<span>(\\d+)`).exec(bar); return m ? Number(m[1]) : 0; };
    const acts = ['neg', 'reduce', 'pause', 'exact', 'raise'].reduce((t, k) => t + chip(k), 0);
    const sum = strip($('stSum').innerHTML);
    ok('Suggestions = the action chips added up (term rows)', A.rows === acts && new RegExp(`Suggestions ${A.rows} term rows`).test(sum), `${A.rows} / ${acts} · ${sum.slice(sum.indexOf('Suggestions'), sum.indexOf('Suggestions') + 60)}`);
    const sugTip = (/title="(Term rows \(a search term in one ad group\) with a next step[^"]*)"/.exec($('stSum').innerHTML) || [])[1] || '';
    ok('keyword / target and word suggestions said apart (on its hover), never added in', A.tgts > 0
      && new RegExp(`Besides them: ${A.tgts} keyword / target suggestions? \\(Burning money → By target\\) and ${A.words} word suggestions? \\(By word\\), each in its own unit, never added in`).test(sugTip), sugTip.slice(0, 260));
    C.setView('burn', 'term');
    C.renderSt();
    const bb = $('stActBar').innerHTML;
    const n = [...bb.matchAll(/data-a="(\w+)"[^>]*>[^<]*<span>(\d+)/g)].reduce((t, m) => t + Number(m[2]), 0);
    ok('Burning money\'s chips add up to its "on N term rows"', n === L.burn.length && new RegExp(`on ${L.burn.length} term rows?`).test(strip($('stBoxes').innerHTML)), `${n} / ${L.burn.length}`);
  }

  /* ================= 4 and 5: small terms, no target ================= */
  console.log('== 4. the small terms beside Burning money · 5. the no-target warning counts ==');
  {
    const { C, $ } = stPage();
    $('paneSt').classList.remove('hide');
    C.renderSt();
    const bx = strip($('stBoxes').innerHTML);
    ok('4. the small terms\' own line: $100 (21.3% of ad spend) on 40 search terms, not judged yet, not in Burning money',
      /Small terms: \$100 \(21\.3% of ad spend\) on 40 search terms — not judged yet ?: needs per-campaign clicks from the backend\. Not in Burning money's \$/.test(bx), bx.slice(bx.indexOf('Small terms'), bx.indexOf('Small terms') + 200));
    const w = strip($('stTgtWarn').innerHTML), M = C.staModel('ALL'), n = C.staNoTgtCount(M);
    // Cotton Print Club: 3 term rows with orders; "cotton print club napkins" is its brand term, judged against the brand limit.
    ok('5. Cotton Print Club: "2 term rows not judged: no target" (its brand term is judged), first on the page', n.CPC === 2 && n.SP === 0
      && /Cotton Print Club: no target ACoS\. 2 term rows not judged: no target\./.test(w) && !/Ridhi: no target/.test(w), w.slice(0, 200));
  }

  /* ================= 6. PPC History: the device ================= */
  console.log('== 6. PPC History names a device by its id, with the browser of each row ==');
  {
    const { C, $ } = stPage();
    const id = C.ppchDeviceId();
    const e157 = { act: 'added', t: 1, dev: { id, label: 'Windows · Chrome 157', name: '' } }, e158 = { act: 'approved', t: 2, dev: { id, label: 'Windows · Chrome 158', name: '' } };
    const h1 = strip(C.ppchDev1(e157)), h2 = strip(C.ppchDev1(e158));
    ok('both rows: the same device by its id, "this device", each with its own browser version', h1 === `Device ${id.slice(-6)} · this device recorded with Windows · Chrome 157` && h2 === `Device ${id.slice(-6)} · this device recorded with Windows · Chrome 158`, `${h1} | ${h2}`);
    ok('another device: its id, no "this device"', strip(C.ppchDev1({ dev: { id: 'dzzzzzzzabc123', label: 'macOS · Safari 18', name: '' } })) === 'Device abc123 recorded with macOS · Safari 18');
    ok('a named device keeps its name; an old step "not recorded"', strip(C.ppchDev1({ dev: { id: 'dq', label: 'Windows · Edge 131', name: 'Office PC' } })) === 'Office PC recorded with Windows · Edge 131'
      && C.ppchDevName({ dev: { label: 'not recorded' } }) === 'not recorded');
  }

  /* ================= 8. the Overview: complete weeks ================= */
  console.log('== 8. the Overview: a week is complete only when every day has sales ==');
  {
    const C = ads({ vals: { tSpan: '1' } });
    trendStore(C, '2026-11-23', '2026-11-21');
    C.run('T_SPAN_TOUCHED = true; renderTrends()');
    const keys = C.run('tSeries().keys');
    ok('Last full week = 15–21 Nov (the week of 22–28 Nov has sales on 22 and 23 Nov only)', JSON.stringify(keys) === '["2026-11-15"]', JSON.stringify(keys));
    ok('the card says "sales data ends 23 Nov"', /sales data ends 23 Nov/.test(strip(C.els.tKpis.innerHTML)), strip(C.els.tKpis.innerHTML).slice(0, 200));
    C.run(`$('tSpan').value = '13'; renderTrends()`);
    const meta = strip(C.els.tBoxes.innerHTML);
    ok('the boxes\' change compares 15–21 Nov with 8–14 Nov, never the part week', /the last complete week against the one before \(Nov 15-21 against Nov 8-14\)/.test(meta) && /every one of its days has sales data/.test(meta), meta.slice(0, 260));
    const pill = /Sales i \$[\d,]+ (▲|▼) ([\d.]+)%/.exec(meta);
    ok('…so no ▼60%-style fall from a part week', pill && Number(pill[2]) < 20, pill ? pill[0] : meta.slice(0, 300));
    // Up to date: no note.
    const D = ads({ vals: { tSpan: '1' } });
    trendStore(D, '2026-11-29', '2026-11-28');
    D.run('T_SPAN_TOUCHED = true; renderTrends()');
    ok('sales to yesterday: Last full week is 22–28 Nov, and no "sales data ends"', JSON.stringify(D.run('tSeries().keys')) === '["2026-11-22"]' && !/sales data ends/.test(D.els.tKpis.innerHTML));
  }

  /* ================= 9. the cards and the bar chart ================= */
  console.log('== 9. the top cards and the bar chart: one figure over the same days ==');
  {
    const fig = C => {
      const b = strip(C.els.tBoxes.innerHTML), o = strip((C.els.tBarsOverall || {}).innerHTML || '');
      const g = (s, re) => (re.exec(s) || [])[1];
      return { bS: g(b, /Sales i (\$[\d,]+)/), bA: g(b, /Ad Spend[^$]*(\$[\d,]+)/), bC: g(b, /ACOS[^%]*? ([\d.]+%)/), oS: g(o, /Sales (\$[\d,]+)/), oA: g(o, /Ad spend (\$[\d,]+)/), oC: g(o, /ACoS ([\d.]+%)/), o };
    };
    const C = ads();
    trendStore(C, '2026-11-29', '2026-11-28');
    C.run('renderTrends()');
    let f = fig(C);
    ok('the same stretch: Sales, Ad spend and ACoS the same on both', f.bS && f.bS === f.oS && f.bA === f.oA && f.bC === f.oC, JSON.stringify(f));
    ok('the chart names its days', /Overall [\d]+ [A-Z][a-z]{2} – [\d]+ [A-Z][a-z]{2}/.test(f.o), f.o.slice(0, 80));
    // The stretch picked by hand: the chart follows it (it used to stay on the stretch the page opened on).
    C.run(`T_SPAN_AUTO = { n: 26, weeks: 30 }; T_SPAN_TOUCHED = true; $('tSpan').value = '13'; renderTrends()`);
    f = fig(C);
    ok('the stretch picked by hand: still the same figures', f.bS === f.oS && f.bA === f.oA && f.bC === f.oC, JSON.stringify(f));
    // While the nightly run waits, nothing is half merged: TREND is untouched until every call is back.
    let release;
    const gate = new Promise(r => { release = r; });
    const calls = [];
    const N = ads({ baCall: async p => {
      calls.push(p.cache || p.daily);
      if (p.cache === 'ads') return { data: { d: { SP: { '2026-11-20': [1, 1, 99999, 1, 1] } } } };
      if (p.cache === 'matchAds') { await gate; return { data: { d: {} } }; }
      throw new Error('nothing cached');
    } });
    trendStore(N, '2026-11-29', '2026-11-28');
    const before = N.run(`TREND.d.SP['2026-11-20'][T_I.spend]`);
    const run = N.run('tNightly()');
    for (let i = 0; i < 5; i++) await tick();
    ok('the ads cache is back but Amazon\'s totals are not: TREND not touched yet (no half-merged store to draw)', N.run(`TREND.d.SP['2026-11-20'][T_I.spend]`) === before && calls.includes('ads'), String(N.run(`TREND.d.SP['2026-11-20'][T_I.spend]`)));
    release();
    await run;
    ok('…then merged in one go', N.run(`TREND.d.SP['2026-11-20'][T_I.spend]`) === 99999);
  }

  /* ================= 10. the loader always ends ================= */
  console.log('== 10. "Bringing in last night\'s figures…" ends ==');
  {
    const hang = ads({ timers: 'now', baCall: () => new Promise(() => {}) });
    trendStore(hang, '2026-11-29', '2026-11-28');
    hang.run(`$('paneTrends').classList.remove('hide')`);
    await hang.run('tNightlyShow()');
    ok('a call that never answers: a timeout, said in red, with what is shown', /taking over 90 seconds/.test(hang.els.tMsg.textContent) && hang.els.tMsg.className === 'err', hang.els.tMsg.textContent);
    const bad = ads({ baCall: async () => { throw new Error('Script timed out'); } });
    trendStore(bad, '2026-11-29', '2026-11-28');
    await bad.run('tNightlyShow()');
    ok('calls that fail: the reason is said', /Could not be read: daily sales: Script timed out/.test(bad.els.tMsg.textContent) && !/Bringing in/.test(bad.els.tMsg.textContent), bad.els.tMsg.textContent);
    const good = ads({ baCall: async p => (p.cache === 'daily' ? { data: { at: '2026-11-30 05:10', d: { SP: { '2026-11-29': [100, 1, 1] } } } } : Promise.reject(new Error('nothing cached'))) });
    trendStore(good, '2026-11-29', '2026-11-28');
    await good.run('tNightlyShow()');
    ok('done: "Up to date …"', /^Up to date — nightly run of 2026-11-30 05:10/.test(good.els.tMsg.textContent), good.els.tMsg.textContent);
    const stuck = ads({ baCall: async () => { throw new Error('nothing cached'); } });
    trendStore(stuck, '2026-11-23', '2026-11-21');
    await stuck.run('tNightlyShow()');
    ok('nothing new, sales stopping early: said, with the day', /Nothing new from last night's run/.test(stuck.els.tMsg.textContent) && /Sales data ends 23 Nov — the nightly job may be stuck/.test(stuck.els.tMsg.textContent), stuck.els.tMsg.textContent);
  }

  /* ================= 11. the Overview's Money at stake is Search Term Analysis's ================= */
  console.log('== 11. Money at stake: Search Term Analysis\'s figure and window, on the Overview ==');
  {
    const S = stPage();
    S.$('paneSt').classList.remove('hide');
    S.C.renderSt();
    const sum = strip(S.$('stSum').innerHTML);
    const stake = (/Money at stake(?: · [^$]*?)? (\$[\d,]+)/.exec(sum) || [])[1];
    const N = S.C.staNumbers('ALL');
    ok('staNumbers = the Money at stake Search Term Analysis shows (no filters)', stake === money0(N.stake), `${stake} / ${N.stake}`);
    ok('…over its settled window, days 8–37 (14 Oct – 12 Nov here)', N.settled && N.win === 'settled, days 8–37' && N.from === '2026-10-14' && N.to === '2026-11-12');
    // The Overview's strip, drawn by the real ads-health.js with the same account loaded.
    const C = ads();
    C.run('ST.set = null');
    stAccount(C.run('ST'), C.run('STS'), C.run('STA_SET_DEF'));
    trendStore(C, '2026-11-29', '2026-11-28');
    C.run(`STM = null; renderTrends(); ADSH.draw()`);
    for (let i = 0; i < 20; i++) await tick();
    C.run('ADSH.draw()');
    for (let i = 0; i < 20; i++) await tick();
    const sk = strip(C.els.tStake.innerHTML);
    const N2 = C.run(`staNumbers('ALL')`);
    ok('the Overview\'s big figure = Search Term Analysis\'s Money at stake', Math.abs(N2.stake - N.stake) < 0.005 && new RegExp(`Money at stake(?: · [^$]*?)? i ${money0(N.stake).replace('$', '\\$')}`).test(sk), sk.slice(0, 300));
    ok('…named and dated as there: "Search Term Analysis · settled, days 8–37 · 14 Oct – 12 Nov"', /Search Term Analysis · settled, days 8–37 · 14 Oct – 12 Nov/.test(sk), sk.slice(0, 300));
    ok('the Recommendation\'s own figure stays, under its own name and dates', /Named by the suggestions below ·/.test(sk));
    // DETAILS (3 Dec 2026, the page kit): every suggestion row Sellora knows the campaign or product of has "Details", and
    // the suggestion itself "Details and actions"; each opens the drawer with Where it runs and the action bar.
    const O = ads();
    O.run('ST.set = null');
    stAccount(O.run('ST'), O.run('STS'), O.run('STA_SET_DEF'));
    // two more campaigns: one spending with no order (pause), one over its ACoS band with orders (lower bids)
    O.run(`ST.ag.SP.rows.push({ ag: 'a9', cid: 'c9', a: 'B0DEAD0001', sku: 'DEAD-1', c: 90, sp: 70, s: 0, o: 0, st: 'E' }, { ag: 'a8', cid: 'c8', a: 'B0HIGH0001', sku: 'HIGH-1', c: 400, sp: 300, s: 320, o: 8, st: 'E' });
      ST.ag.SP.names = Object.assign(ST.ag.SP.names || {}, { c9: 'SP - Dead - Auto', c8: 'SP - High - Broad' });
      ST.ent.d.SP.cp = { c9: ['SP - Dead - Auto', 'ENABLED', 20, 'LEGACY_FOR_SALES', 0, 0, 0, 'AUTO', '20250101'], c8: ['SP - High - Broad', 'ENABLED', 30, 'LEGACY_FOR_SALES', 0, 0, 0, 'MANUAL', '20250101'] };
      ST.ent.d.SP.ag = { a9: ['c9', 'Dead auto', 0.6, 'ENABLED'], a8: ['c8', 'High broad', 0.9, 'ENABLED'] }; Object.keys(STA_ENTX).forEach(k => delete STA_ENTX[k]);`);
    trendStore(O, '2026-11-29', '2026-11-28');
    O.run('STM = null; renderTrends(); ADSH.draw()');
    for (let i = 0; i < 20; i++) await tick();
    O.run('ADSH.draw()');
    for (let i = 0; i < 20; i++) await tick();
    const found = O.run('ADSH.list()').filter(f => f.st === 'found' && f.ev && f.ev.rows && f.ev.rows.some(r => r.d));
    const hh = O.els.tHealth.innerHTML;
    ok('Details: suggestions with rows have a Details link per row and "Details and actions"', found.length > 0 && found.every(f => hh.includes(`data-adhdr="${f.id}|0"`) && hh.includes(`data-adhdr="${f.id}|*"`)),
      found.map(f => f.id).join(',') + ' / ' + O.run('ADSH.list()').map(f => f.id + ':' + f.st + ':' + !!(f.ev && f.ev.rows)).join(','));
    for (const f of found) {
      O.run(`ADSH.drOpen('${f.id}', '0')`);
      const body = O.els.pkDrBody.innerHTML, t = strip(body);
      ok(`…${f.id}: its first row opens the drawer — why, Act (Apply locked, its steps), Where it runs, Numbers`, O.run('PK.dr') && /What Sellora recommends/.test(t) && /Apply is locked|🔒 Apply/.test(body) && /Where it runs/.test(t) && /Numbers/.test(t), t.slice(0, 200));
      O.run(`ADSH.drOpen('${f.id}', '*')`);
      ok(`…${f.id}: the whole suggestion opens too`, O.run('PK.dr') && O.run('PK.dr.key') === `adh:${f.id}|*` || /sta:/.test(O.run('PK.dr.key')), O.run('PK.dr.key'));
      O.run('pkDrawerClose()');
      O.run('pkDrawerClose()');
    }
    const pf = found.find(f => f.id === 'pause');
    ok('…pause: the suggestion’s own change is "Pause campaign", ticked, campaign enabled → paused', !!pf && (() => { O.run("ADSH.drOpen('pause', '0')"); const R = O.run("PK_REC['dr:adh:pause|0']"); return R && R.own.length === 1 && R.own[0].act === 'pause-cp' && R.own[0].on && /enabled/.test(R.own[0].now) && /paused/.test(R.own[0].after); })());
    ok('…its Where it runs: the campaign’s ad groups with their states and figures, from the Ad Console’s copy of the report', (() => { const W = O.run("PK.where['dr:adh:pause|0']"); return W && W.length === 1 && W[0].cpSt === 'enabled' && W[0].agSt === 'enabled' && W[0].w && W[0].w.sp === 70; })());
    ok('…and Advertised ASINs, each with its spend', /Advertised ASINs/.test(O.els.pkDrBody.innerHTML) && /B0DEAD0001/.test(O.els.pkDrBody.innerHTML));
  }

  /* ================= 12 and 13. Product Performance ================= */
  console.log('== 12. Today: order items and units from one snapshot · 13. one attribution window ==');
  {
    const C = ads({ now: '2026-11-30T03:00:00Z' });                        // 29 Nov, 19:00 US Pacific
    const today = C.run('pxToday()');
    // The nightly per-day store (dailyAsin) read this morning: 571 units; the second worker read later: 784 order items, 802 units.
    C.run(`WDAY = { from: '2026-10-01', at: '2026-11-29 06:10', rows: { B0A: { days: { '${today}': { u: 571, rev: 12000 } } } } };
      WEEKLY.rows = { B0A: { brand: 'SP', weeks: {} } };
      PXN = { wk: {}, day: { B0A: { '${today}': [784, null, 802] } }, acct: {}, miss: [], cov: { oWk: '2026-01-04', oDay: '2026-10-01', ad: '2026-09-01' }, oAt: '2026-11-29 15:40', run: 1 };
      PX.brand = 'ALL'; PX_MEMO = new Map();`);
    const card = C.run(`pxCards(['B0A'])`);
    const tc = strip(card.slice(0, card.indexOf('</button>')));
    const m = /Order items \/ Units ([\d,]+) \/ ([\d,]+)/.exec(tc);
    ok('Today: 784 order items beside the same read\'s 802 units — never more order items than units', m && m[1] === '784' && m[2] === '802', tc);
    ok('…and the line says the two reads differ while the day runs', /same read of the Orders workbooks \(read 11-29 15:40\)[^"]*571 units then/.test(card.slice(0, card.indexOf('</button>'))));
    ok('"Today" stays US Pacific and says so', new RegExp(`Today ${C.run(`pxFmtRange('${today}', '${today}')`).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}, US Pacific`).test(tc), tc.slice(0, 60));
    // DETAILS (3 Dec 2026, the page kit): a recommendation's row opens the drawer — its campaigns, the right action, numbers.
    C.run(`ST.ag = { SP: { rows: [{ ag: 'a1', cid: 'c1', a: 'B0A', sku: 'A-1', sp: 40, s: 0, o: 0, c: 60, st: 'E' }], names: { c1: 'SP - A - Auto', a1: 'A auto' } } };
      PX.recLast = { plan: pxPlan('${today}', '${today}'), dTxt: 'Today', found: [{ id: 'nosale', sev: 'high', cat: 'Ads', title: '1 product with ad spend and no ad sales',
        act: 'Pause or rework these ads.', why: 'Ads spent money and Amazon credits no sale to them.', rows: [{ e: { key: 'B0A', brand: 'SP', asins: ['B0A'], title: 'Runner A', sku: 'A-1' }, cells: [] }] }] };`);
    const pid = C.run(`pxDrOpen('nosale', '0')`), pb = C.els.pkDrBody.innerHTML, pt = strip(pb);
    ok('Product Performance: a recommendation row opens the drawer with the product (ASIN, SKU) and its campaign', pid === 'dr:px:nosale|0' && /amazon\.com\/dp\/B0A/.test(C.els.pkDrBody.innerHTML + C.run('PK.dr.o.head'))
      && C.run(`PK.where['${pid}'].length`) === 1 && C.run(`PK.where['${pid}'][0].cn`) === 'SP - A - Auto', pt.slice(0, 200));
    ok('…Numbers: the dates in view and the last 7 days, with total sales, units and TACoS', /Today · this product/.test(pt) && /Last 7 days, /.test(pt) && /Total sales/.test(pt) && /Units \(ads \+ organic\)/.test(pt) && /TACoS/.test(pt));
    ok('…Apply locked, its steps said; Act lists nothing pre-ticked for a running ad (the choice is the person\u2019s)', /Apply is locked/.test(pb) && /Nothing ticked/.test(pt));
    ok('…the card has "Details" per row and "Details and actions"', /data-pxdr="\$\{f\.id\}\|\$\{k\}"/.test(fs.readFileSync(path.join(APP, 'ads', 'ppc-new.js'), 'utf8')) && /data-pxdr="\$\{f\.id\}\|\*"/.test(fs.readFileSync(path.join(APP, 'ads', 'ppc-new.js'), 'utf8')));
    C.run('pkDrawerClose()');
    // A finished day where both reads agree: unchanged.
    C.run(`PXN.day.B0A['${today}'] = [500, null, 571]; PX_MEMO = new Map();`);
    const same = strip(C.run(`pxCards(['B0A'])`));
    ok('the two reads agree: order items / units as before', /Order items \/ Units 500 \/ 571/.test(same));
    // 13. One window: 7, 14 and 30 days the same → the other two "not available".
    const one = C.run('pxSpWindows([1, 2, 3, 156313, 3484, 156313, 3484, 156313, 3484, 3])');
    ok('13. the same figure in all three windows: 14- and 30-day "not available", never the copy', /14-day and 30-day .*not available/.test(one) && (one.match(/156,313/g) || []).length === 0, one);
    const three = C.run('pxSpWindows([1, 2, 3, 156313, 3484, 162000, 3550, 168400, 3610, 3])');
    ok('13. three real windows: each its own', /14-day \$162,000 \/ 3,550 · 30-day \$168,400 \/ 3,610/.test(three), three);
    // 14. One rule for SP ACoS 55%+: $4 of spend at 60% is in neither.
    ok('14. "SP ACoS 55%+" = $50+ of spend at 55%+, for the filter and the Recommendation alike', C.run('pxAcosHigh({ spend: 4, acos: 60 })') === false && C.run('pxAcosHigh({ spend: 80, acos: 56 })') === true
      && C.run('PX_FILTERS.cut[1] === pxAcosHigh'));
    ok('14. discontinued in one unit: ASINs and families', C.run('pxDiscTxt(6, 2)') === '6 ASINs in 2 families' && C.run('pxDiscTxt(1, 1)') === '1 ASIN in 1 family');
    // 15. Sessions fell 12% while ad clicks fell more: organic sessions rose, and Traffic says so.
    const z = C.run('pwSplit({ rev: 1000, u: 100, se: 1000, cl: 300, bb: null }, { rev: 900, u: 90, se: 880, cl: 150, bb: null }, false)');
    const total = Object.values(z).reduce((t, v) => t + v, 0);
    ok('15. ad clicks fell more than sessions: Ad spend takes the clicks\' part, Traffic shows the organic rise', z.ads < 0 && z.traffic > 0 && Math.abs(total - (-100)) < 0.01, JSON.stringify(z));
  }

  /* ================= fixes from the screens (3 Dec 2026): a product drawer's title and Numbers ================= */
  console.log('== the details drawer of a product: its full title, its Numbers = Where it runs ==');
  {
    const FULL = 'Ridhi White with White Scalloped 100% Cotton Throw Pillow Cover, 18 x 18 Inch, Hidden Zipper, Set of 2';
    const O = ads();
    O.run('ST.set = null');
    stAccount(O.run('ST'), O.run('STS'), O.run('STA_SET_DEF'));
    O.run(`ST.ag.SP.rows.push({ ag: 'a9', cid: 'c9', a: 'B0DEAD0001', sku: 'DEAD-1', i: 1200, c: 90, sp: 70, s: 0, o: 0, st: 'E' }, { ag: 'a7', cid: 'c7', a: 'B0DEAD0001', sku: 'DEAD-1', i: 393, c: 13, sp: 9.5, s: 30, o: 1, st: 'a' });
      ST.ag.SP.names = Object.assign(ST.ag.SP.names || {}, { c9: 'SP - Dead - Auto', c7: 'SP - Dead - Exact' });
      HEALTH.SP.rows = [{ asin: 'B0DEAD0001', sku: 'DEAD-1', title: '${FULL}', parent: 'B0PARENT01' }];`);
    trendStore(O, '2026-11-29', '2026-11-28');
    O.run('STM = null; renderTrends(); ADSH.draw()');
    for (let i = 0; i < 20; i++) await tick();
    // one product suggestion as the Overview builds them (its running ads of one SKU: the c9 row)
    O.run(`(() => { const L = ADSH.list(); for (let i = L.length - 1; i >= 0; i--) if (L[i].id === 'sup') L.splice(i, 1);
      L.push({ id: 'sup', st: 'found', sev: 'high', cat: 'Fix listing', title: 'Ads are spending on 1 listing Amazon has taken out of search', act: 'Fix the listing.', why: 'Why.',
        ev: { rows: [{ d: { brand: 'SP', sku: 'DEAD-1', a: 'B0DEAD0001', o: 0, s: 0, sp: 70, camps: new Set(['SP - Dead - Auto']), per: { 'SP|c9': 70 }, wk: null, amzSt: 'BUYABLE' } }] } }); })();
      ADSH.drOpen('sup', '0');`);
    const body = O.els.pkDrBody.innerHTML, num = body.slice(body.indexOf('data-pksec="numbers"'), body.indexOf('data-pksec="product"') > 0 ? body.indexOf('data-pksec="product"') : body.indexOf('data-pksec="history"'));
    ok('Overview: a product suggestion\'s drawer is titled with the product\'s full title (was its SKU), the SKU in the line under it', O.els.pkDrTitle.textContent === FULL && /SKU DEAD-1/.test(O.els.pkDrSub.innerHTML), O.els.pkDrTitle.textContent);
    const want = O.run(`(() => { const m = pkFigs(pkSumFigs(PK.where['dr:adh:sup|0'].map(r => r.w))); return [['Impr.', pkCell('int', m.i)], ['Clicks', pkCell('int', m.c)], ['Spend', pkCell('money', m.sp)], ['Ad sales', pkCell('money', m.s)], ['Orders', pkCell('int', m.o)]]; })()`);
    const row0 = num.slice(num.indexOf('pk-figrow'), num.indexOf('pk-figrow', num.indexOf('pk-figrow') + 9) > 0 ? num.indexOf('pk-figrow', num.indexOf('pk-figrow') + 9) : undefined);
    ok('…its Numbers = the sum of Where it runs\' rows (both campaigns: 1,200 + 393 impressions, 90 + 13 clicks, $79.50), from Amazon\'s advertised-product report, said', O.run(`PK.where['dr:adh:sup|0'].length`) === 2
      && want.every(([l, v]) => row0.includes(`<small>${l}</small><b>${v}</b>`)) && /<small>Impr\.<\/small><b>1,593<\/b>/.test(row0) && /<small>Clicks<\/small><b>103<\/b>/.test(row0) && /Amazon&#39;s advertised-product report \(Where it runs, added up\)/.test(num), row0.slice(0, 400));
    ok('…and the suggestion\'s own sums (its running ads only) said under it, not mixed in', /The suggestion itself counts only the running ads of DEAD-1: spend \$70/.test(num), (num.match(/pk-nnote[^]*?<\/p>/) || [''])[0]);
    ok('…the 7 days block names its dates and source', /Last 7 days · \d+ \w+–\d+ \w+ · the product, all its campaigns · PPC &amp; Organic&#39;s daily figures/.test(num), (num.match(/Last 7 days[^<]*/) || [''])[0]);

    // Product Performance: a family row titled with its hand-typed name ("Hidden Zipp") shows its size's full title instead
    const C = ads({ now: '2026-11-30T03:00:00Z' });
    const today = C.run('pxToday()');
    C.run(`HEALTH.SP.rows = [{ asin: 'B0A', sku: 'A-1', title: '${FULL}', parent: 'B0PAR' }];
      ST.ag = { SP: { rows: [{ ag: 'a1', cid: 'c1', a: 'B0A', sku: 'A-1', i: 393, c: 13, sp: 40, s: 0, o: 0, st: 'E' }], names: { c1: 'SP - A - Auto', a1: 'A auto' } } };
      PX.recLast = { plan: pxPlan('${today}', '${today}'), dTxt: 'Today', found: [{ id: 'nosale', sev: 'high', cat: 'Ads', title: '1 product with ad spend and no ad sales',
        act: 'Pause or rework these ads.', why: 'Why.', rows: [{ e: { key: 'B0PAR', brand: 'SP', asins: ['B0A'], title: 'Hidden Zipp', sku: '' }, cells: [] }] }] };`);
    C.run(`pxDrOpen('nosale', '0')`);
    ok('Product Performance: a family\'s drawer is titled with its size\'s full title (was its typed name "Hidden Zipp"), wrapped', C.els.pkDrTitle.textContent === FULL && /pk-ptitle" title="[^"]*">Ridhi White with White Scalloped/.test(C.run('PK.dr.o.head')), C.els.pkDrTitle.textContent);
    ok('…the family\'s own name kept, in the line under it', /family name “Hidden Zipp”/.test(C.els.pkDrSub.innerHTML), C.els.pkDrSub.innerHTML);
    ok('…its Numbers: Amazon\'s report (393 impressions) and PPC & Organic\'s daily figures, each with its source and dates', /Amazon&#39;s advertised-product report \(Where it runs, added up\)/.test(C.els.pkDrBody.innerHTML) && /<small>Impr\.<\/small><b>393<\/b>/.test(C.els.pkDrBody.innerHTML)
      && /Ads · Today · this product · [^<]*PPC &amp; Organic&#39;s daily figures \(Sponsored Products\)/.test(C.els.pkDrBody.innerHTML), (C.els.pkDrBody.innerHTML.match(/<h5 class="pk-h5">[^<]+/g) || []).join(' | '));
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) process.exitCode = 1;
})().catch(e => { console.error(e); process.exitCode = 1; });
