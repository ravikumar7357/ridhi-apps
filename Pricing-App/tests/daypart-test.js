/* DAYPARTING (ads/daypart.js, 1 Dec 2026): the uploaded hourly report, the heatmap, the schedule, the proposal and Apply to
 * Amazon, over the real files in one sandbox (sales-dashboard, ads-numbers, search-terms, ppc-history, daypart, reimb-core).
 *   node tests/daypart-test.js
 * Covers: header matching (the Ads console's and the API's), a report with no hour refused; re-upload without duplicates; the
 * Pacific hour and weekday as written; the heatmap adds up to the boxes; ACoS colours; weak and strong hours with their caps,
 * the minimum spend, no sales → Paused, only Normal slots, no target → no strong hours; schedule save / discard and its trail;
 * rule grouping (runs of hours, days merged, per brand); the rule body's shape; increases go to Apply, decreases never; the dry
 * run first; Apply locked shows the missing steps; Undo pauses the rule; the tab inherits Search Term Analysis's right. */
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : '')); } };
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const ROOT = path.join(__dirname, '..'), APP = path.join(ROOT, 'src', 'app');
const FILES = ['core/page-kit.js', 'sales/sales-dashboard.js', 'ads/ads-numbers.js', 'ads/deal-calendar.js', 'ads/planner.js', 'ads/completed-deals.js', 'ads/account-trends.js', 'ads/search-terms.js',
  'ads/ppc-history.js', 'ads/daypart.js', 'ads/daypart-cal.js', 'ads/daypart-demo.js', 'sales/sales-charts.js', 'reimb/reimb-core.js'];
const SRC = FILES.map(f => `/* ${f} */\n` + fs.readFileSync(path.join(APP, f), 'utf8')).join('\n;\n');
const tick = () => new Promise(r => setImmediate(r));

function makeEl(id) {
  const cls = new Set(/^pane|Dlg$|^dpLegend$/.test(id) ? ['hide'] : []);
  return { id, value: '', checked: false, innerHTML: '', textContent: '', dataset: {}, style: { setProperty() {} }, disabled: false, title: '', options: [],
    classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c), toggle: (c, on) => { const v = on === undefined ? !cls.has(c) : !!on; if (v) cls.add(c); else cls.delete(c); return v; } },
    addEventListener() {}, setAttribute() {}, removeAttribute() {}, getAttribute: () => null, querySelector: () => null, querySelectorAll: () => [], focus() {}, closest: () => null,
    insertAdjacentHTML() {}, appendChild() {}, scrollIntoView() {} };
}
const stub = () => new Proxy(function () {}, { get: (t, k) => (k === 'then' ? undefined : k === Symbol.toPrimitive ? () => '' : stub()), apply: () => stub() });
let STUBS = [];
// o: { cfg (config/adsApply), me, answer (the backend's answer to a POST: fn(body) → object) }. Returns the sandbox with
// posts: every body sent to the backend.
function app(o) {
  o = o || {};
  for (let tries = 0; tries < 300; tries++) {
    const els = {}, store = {}, posts = [];
    const $ = id => els[id] || (els[id] = makeEl(id));
    const base = {
      __now: Date.parse('2026-12-01T20:00:00Z'), $, els, store, posts, console: { log() {}, warn() {}, error() {}, info() {} }, Intl, Math, JSON, Promise, Set, Map, WeakMap, Number, String, Object,
      Array, isFinite, isNaN, parseFloat, parseInt, Symbol, Proxy, Error, RegExp, TextEncoder, TextDecoder, Uint8Array,
      setTimeout: (f, ms) => { if (!(ms > 1000)) Promise.resolve().then(f); return 0; }, clearTimeout() {}, setInterval: () => 0, requestAnimationFrame: () => 0,
      localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
      document: { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], createElement: () => makeEl('a') }, window: { addEventListener() {} },
      navigator: { userAgent: '', userAgentData: { platform: 'Windows', brands: [{ brand: 'Google Chrome', version: '158' }] } }, location: { search: '' },
      ME: Object.assign({ email: 'asha.verma@example.com', admin: true, tabs: ['st'] }, o.me || {}), auth: { currentUser: { uid: 'u1', getIdToken: async () => 'tok' } },
      API: { url: 'https://backend.example/exec', key: 'k' }, API_ERR: '',
      fetch: async (url, init) => { const body = JSON.parse(init.body); posts.push(body); const a = (o.answer || (() => ({ ok: false, error: 'no backend' })))(body); return { text: async () => JSON.stringify(a) }; },
      db: {}, doc: (d, c, id) => ({ c, id }), collection: (d, c) => ({ c }), query: () => ({}), where: () => ({}), orderBy: () => ({}),
      getDoc: async ref => (ref.c === 'config' && ref.id === 'adsApply' ? { exists: () => true, data: () => (o.cfg || {}) } : { exists: () => false, data: () => ({}) }),
      getDocs: async () => { throw Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' }); },
      setDoc: async () => { throw new Error('not expected'); }, deleteDoc: async () => {}, runTransaction: async () => { throw new Error('not expected'); }, onSnapshot: () => () => {},
      indexedDB: { open: () => { throw new Error('no IndexedDB here'); } }, baCall: async () => { throw new Error('nothing cached'); },
      BRAND_NAME: { SP: 'Ridhi', CPC: 'CPC' }, PF_MODEL: { oh: 0, sal: 0 }, COST: {}, COST_AT: '', adBrands: () => ['SP', 'CPC'], tBrands: () => ['SP', 'CPC'],
    };
    STUBS.forEach(n => { if (!(n in base)) base[n] = stub(); });
    const ctx = vm.createContext(base);
    vm.runInContext(`(() => { const RD = Date; class FD extends RD { constructor(...a) { if (a.length) super(...a); else super(globalThis.__now); } static now() { return globalThis.__now; } } globalThis.Date = FD; })();`, ctx);
    try {
      vm.runInContext(SRC, ctx, { filename: 'daypart.js' });
      ctx.run = code => vm.runInContext(code, ctx);
      ctx.run(`ST_RL.where = 'local'; STS.where = 'local'; DPX.where = 'mem'; DPX.loaded = true; ST.ent = { at: '', d: {} };`);
      return ctx;
    } catch (e) {
      const m = /^(\w+) is not defined/.exec(e.message);
      if (m && !STUBS.includes(m[1])) { STUBS.push(m[1]); continue; }
      throw e;
    }
  }
  throw new Error('sandbox: too many missing globals');
}
const csvRows = t => t.trim().split('\n').map(l => l.split(','));
const table = (C, text) => C.run(`(t => { const T = rbParseTable(t); return [T.head].concat(T.rows); })`)(text);
// 30 days of a sample account, 2 Nov – 1 Dec 2026, two campaigns; hour by hour. f(day, weekday, hour) → [clicks, spend, sales, orders].
function sample(f, from) {
  const out = [];
  for (let i = 0; i < 30; i++) {
    const d = new Date(Date.parse((from || '2026-11-02') + 'T00:00:00Z') + i * 864e5).toISOString().slice(0, 10), w = (new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7;
    for (let h = 0; h < 24; h++) {
      const [c, sp, s, o] = f(d, w, h);
      if (c || sp) out.push({ d, h, cid: '111', cn: 'SP - Runner - Broad', i: c * 30, c, sp, s, o, u: o });
    }
  }
  return out;
}

// Required (a preview script): only the sandbox and the sample. Run: the tests.
module.exports = { app, sample, table, strip };
if (require.main === module) (async () => {
  console.log('== 1. the upload: headers, no hour, re-upload, Pacific time ==');
  {
    const C = app();
    const A = 'Date,Hour of Day,Campaign Name,Campaign ID,Impressions,Clicks,Spend,7 Day Total Sales ($),7 Day Total Orders (#),7 Day Total Units (#)\n'
      + '2026-11-29,23,SP - Runner - Broad,111,400,12,6.50,40.00,2,2\n2026-11-30,0,SP - Runner - Broad,111,300,8,"4.25",0,0,0\n2026-11-30,13,SP - Napkins,222,100,3,1.10,22.00,1,1\nTotal,,,,800,23,11.85,62.00,3,3';
    const B = 'startTime,campaignName,campaignId,impressions,clicks,cost,sales7d,purchases7d,unitsSoldClicks7d\n'
      + '2026-11-29T23:00:00,SP - Runner - Broad,111,400,12,6.50,40.00,2,2\n2026-11-30T00:00:00,SP - Runner - Broad,111,300,8,4.25,0,0,0\n2026-11-30T13:00:00,SP - Napkins,222,100,3,1.10,22.00,1,1';
    const ra = C.dpParse(table(C, A), 'SP', new Map()), rb = C.dpParse(table(C, B), 'SP', new Map());
    const pick = r => r.rows.map(x => [x.d, x.h, x.cid, x.cn, x.c, x.sp, x.s, x.o].join('|')).sort().join(';');
    ok('the Ads console\'s headers ("Hour of Day", "7 Day Total Sales ($)") read; the Total line left out', ra.ok && ra.read === 3 && ra.skipped === 1 && ra.campaigns === 2, JSON.stringify(ra).slice(0, 200));
    ok('the API\'s headers (startTime holding the date, cost, sales7d, purchases7d) read the same rows', rb.ok && pick(ra) === pick(rb), `${pick(ra)} / ${rb.ok && pick(rb)}`);
    const no = C.dpParse(table(C, 'Date,Campaign Name,Impressions,Clicks,Spend,7 Day Total Sales,7 Day Total Orders\n2026-11-29,SP - Runner,1,1,1,1,1'), 'SP', new Map());
    ok('no hour column: refused, "This report isn\'t hourly: choose Time unit → Hourly in Report Center"', !no.ok && no.err === 'This report isn\'t hourly: choose Time unit → Hourly in Report Center.', no.err);
    ok('the brand first', !C.dpParse(table(C, A), '', new Map()).ok);
    const other = C.dpParse(table(C, A), 'SP', new Map([['111', 'CPC'], ['222', 'CPC']]));
    ok('a file whose campaigns Sellora knows as the other brand: warned', other.ok && other.other === 3);
    const m1 = C.dpMerge([], ra.rows), m2 = C.dpMerge(m1.rows, rb.rows);
    ok('uploading the same hours again replaces them, never doubles them', m1.rows.length === 3 && m2.rows.length === 3 && m2.replaced === 3 && m2.added === 0);
    const m3 = C.dpMerge(m2.rows, [{ d: '2026-11-30', h: 14, cid: '111', cn: 'x', c: 1, sp: 1, s: 0, o: 0 }]);
    ok('…and a new hour is added', m3.rows.length === 4 && m3.added === 1);
    ok('the hour and the day as Amazon writes them (US Pacific): 29 Nov 23:00 stays Sunday 23', ra.rows.some(x => x.d === '2026-11-29' && x.h === 23) && C.run('dpWeekday')('2026-11-29') === 6 && C.run('dpWeekday')('2026-11-30') === 0);
    ok('hour cells in any form: "1:00 PM" 13, "12:00 AM" 0, "13:00 - 14:00" 13, "2026-11-20 07:00:00" 7', C.dpHourOf('1:00 PM') === 13 && C.dpHourOf('12:00 AM') === 0 && C.dpHourOf('13:00 - 14:00') === 13 && C.dpHourOf('2026-11-20 07:00:00') === 7 && C.dpHourOf('7') === 7 && C.dpHourOf('25') === null);
  }

  console.log('== 2. the heatmap and the boxes ==');
  {
    const C = app();
    C.run(`STS.SP = Object.assign({}, STA_SET_DEF.SP, { fallbackTgt: 30, fallbackBe: 45 }); STS.stamp = 1;`);
    const rows = sample((d, w, h) => [10, 2 + (h % 5), h % 3 ? 20 : 0, h % 3 ? 1 : 0]);
    C.run(`DPX.hourly.SP = { key: 'SP', brand: 'SP', uploadedAt: Date.now(), of: 1, trail: [], rows: ${JSON.stringify(rows)} }; DPX.brand = 'SP'; DPX.period = 30;`);
    const A = C.run(`(() => { const s = dpSpan('SP', 30); return dpAgg(dpRowsOf('SP'), s.from, s.to, dpTicked('SP', dpSched('SP'))); })()`);
    const sum = k => A.slot.reduce((t, r) => t + r.reduce((u, x) => u + x[k], 0), 0);
    ok('the 7 × 24 cells add up to the totals (spend, sales, orders, clicks)', ['sp', 's', 'o', 'c'].every(k => Math.abs(sum(k) - A.tot[k]) < 1e-6) && A.tot.sp > 0);
    C.run(`$('paneDaypart').classList.remove('hide'); renderDaypart();`);
    const main = strip(C.els.dpMain.innerHTML);
    const boxHas = (l, v) => new RegExp(l + '(?: · [^$]*?)? ' + v.replace('$', '\\$')).test(main);   // Stage 4: " · calendar … · brand" after the label
    ok('the boxes show those totals', boxHas('Ad spend', C.run(`staMoney0(${A.tot.sp})`)) && boxHas('Ad sales', C.run(`staMoney0(${A.tot.s})`)), main.slice(0, 200));
    ok('the ACoS box against target and break-even from Lists & settings', /ACoS [\d.]+% target 30\.0% · break-even 45\.0% \(Lists & settings\)/.test(main), main.slice(0, 300));
    ok('the heatmap says US Pacific and is 7 × 24', /US Pacific/.test(main) && (C.els.dpMain.innerHTML.match(/data-dpd="\d" data-dph="\d+"/g) || []).length === 168);
    ok('the data line: the hourly data\'s last day, US Pacific', /Hourly data Ridhi: to 1 Dec/.test(strip(C.els.dpDataLine.innerHTML)) && /US Pacific/.test(C.els.dpDataLine.innerHTML), strip(C.els.dpDataLine.innerHTML));
    const L = { tgt: 30, be: 45 };
    ok('ACoS colours: under target green, between amber, over break-even red, no value grey, no target none',
      C.dpAcosClass(20, L) === 'dp-good' && C.dpAcosClass(38, L) === 'dp-mid' && C.dpAcosClass(50, L) === 'dp-bad' && C.dpAcosClass(null, L) === 'dp-na' && C.dpAcosClass(50, null) === '');
    C.run(`DPX.metric = 'acos'; renderDaypart();`);
    ok('the ACoS heatmap draws its colours', /class="dp-c dp-(good|mid|bad)/.test(C.els.dpMain.innerHTML));
    // Empty state
    const E = app();
    E.run(`$('paneDaypart').classList.remove('hide'); DPX.brand = 'CPC'; renderDaypart();`);
    ok('no upload: "Connect hourly data" with the Report Center steps', /Connect hourly data/.test(E.els.dpMain.innerHTML) && /Time unit → Hourly/.test(E.els.dpMain.innerHTML));
  }

  console.log('== 3. the proposal ==');
  {
    const C = app();
    // Monday: six weak hours (ACoS 60–110% or no sales), five strong ones (CVR 40% against a weekday ~10%, ACoS 10%).
    const rows = sample((d, w, h) => {
      if (w !== 0) return [10, 3, 30, 1];
      if (h === 0) return [10, 5, 0, 0];                       // no sales → Paused
      if (h >= 1 && h <= 5) return [10, 5, 5 / (0.5 + h / 10), 1];   // ACoS 60–100%
      if (h === 6) return [10, 1, 0, 0];                       // $1 a day × 5 Mondays = $5 — under a $10 minimum
      if (h >= 10 && h <= 14) return [10, 2, 20, 4];            // CVR 40%, ACoS 10%
      return [10, 3, 30, 1];
    });
    C.run(`DPX.hourly.SP = { key: 'SP', brand: 'SP', uploadedAt: Date.now(), of: 1, trail: [], rows: ${JSON.stringify(rows)} };`);
    const P = o => C.run(`dpPropose('SP', null, ${JSON.stringify(o.cells || {})}, ${JSON.stringify({ minSpend: o.min || 1.5, lift: o.lift || 25 })}${o.lines !== undefined ? '' : ''})`);
    C.run(`STS.SP = Object.assign({}, STA_SET_DEF.SP, { fallbackTgt: 30, fallbackBe: 45 }); STS.stamp = 2;`);
    const p = P({});
    const mon = p.list.filter(x => x.d === 0), weak = mon.filter(x => x.kind === 'weak'), strong = mon.filter(x => x.kind === 'strong');
    ok('weak hours: at most 4 a weekday, highest ACoS first — no sales (00, 06) first, then 100% (05) and 90% (04); 60–80% left out', weak.length === 4 && weak.map(x => x.h).sort((a, z) => a - z).join(',') === '0,4,5,6', weak.map(x => x.h + ':' + Math.round(x.acos)).join(' '));
    ok('no sales → Paused; ACoS over break-even → −20%', weak.filter(x => x.h === 0 || x.h === 6).every(x => x.ch === 'P') && weak.filter(x => x.h === 4 || x.h === 5).every(x => x.ch === -20));
    ok('strong hours: at most 3 a weekday, +10%, CVR above the weekday by 25%+ and ACoS within target', strong.length === 3 && strong.every(x => x.ch === 10 && x.cvr >= x.dCvr * 1.25 && x.acos <= 30), strong.map(x => x.h).join(','));
    ok('the minimum spend: $5 over the month passes at $1.50, not at $10', p.list.some(x => x.d === 0 && x.h === 6) && !P({ min: 10 }).list.some(x => x.d === 0 && x.h === 6));
    ok('only slots Normal in the saved schedule are proposed', !P({ cells: { '0|0': 'P', '0|1': 10 } }).list.some(x => x.d === 0 && (x.h === 0 || x.h === 1)));
    ok('a lift of 300%: no strong hour', !P({ lift: 300 }).list.some(x => x.kind === 'strong'));
    C.run(`STS.SP = Object.assign({}, STA_SET_DEF.SP); STS.stamp = 3;`);
    const nt = P({});
    ok('no target: no strong hours, and it says why', !nt.list.some(x => x.kind === 'strong') && /No target ACoS for Ridhi/.test(nt.why) && nt.list.some(x => x.ch === 'P'), nt.why);
  }

  console.log('== 4. the schedule: save, discard, trail ==');
  {
    const C = app();
    C.run(`DPX.hourly.SP = { key: 'SP', brand: 'SP', uploadedAt: Date.now(), of: 1, trail: [], rows: ${JSON.stringify(sample(() => [5, 2, 4, 1]))} }; DPX.brand = 'SP';`);
    C.run(`dpSetCell(5, 1, 10); dpSetCell(5, 2, 10);`);
    ok('editing makes a draft; the saved schedule is untouched until Save', Object.keys(C.run('DPX.draft.cells')).length === 2 && Object.keys(C.run(`dpSched('SP').cells`)).length === 0);
    C.run('dpDiscard()');
    ok('Discard drops the draft', C.run('DPX.draft') === null && Object.keys(C.run(`dpCellsNow('SP')`)).length === 0);
    C.run(`dpSetCell(5, 1, 10); dpSetCell(6, 1, 10);`);
    const msg = await C.run('dpSave()');
    const s = C.run(`dpSched('SP')`), last = s.trail[s.trail.length - 1];
    ok('Save keeps the cells, with one trail step: who, device, when', /Saved: 2 hours/.test(msg) && s.cells['5|1'] === 10 && s.cells['6|1'] === 10 && last.act === 'saved'
      && last.email === 'asha.verma@example.com' && /Chrome 158/.test(last.dev.label) && last.t > 0 && C.run('DPX.draft') === null, JSON.stringify(last));
  }

  console.log('== 5. the saved schedule as Amazon rules ==');
  {
    const C = app();
    C.run(`DPX.hourly.SP = { key: 'SP', brand: 'SP', uploadedAt: Date.now(), of: 1, trail: [], rows: ${JSON.stringify(sample(() => [5, 2, 4, 1]))} };`);
    const cells = { '5|1': 10, '5|2': 10, '5|3': 10, '5|4': 10, '6|1': 10, '6|2': 10, '6|3': 10, '6|4': 10, '0|9': 10, '2|9': 10, '0|20': 20, '0|21': -20, '0|22': 'P', '1|22': 'P' };
    const R = C.run(`dpRules('SP', ${JSON.stringify(cells)}, new Set(['111']), 'up')`);
    const sat = R.find(r => r.start === 1);
    ok('runs of hours with the same %: Sat and Sun 01–05 merged into ONE rule', sat && sat.days.join(',') === '5,6' && sat.end === 5 && sat.v === 10, JSON.stringify(R.map(r => [r.days, r.start, r.end, r.v])));
    ok('its name: "Sellora daypart · Ridhi · Sat–Sun 01–05 +10%"', sat && sat.name === 'Sellora daypart · Ridhi · Sat–Sun 01–05 +10%', sat && sat.name);
    const mw = R.find(r => r.start === 9);
    ok('the same hours on days apart: one rule, "Mon, Wed"', mw && mw.days.join(',') === '0,2' && / Mon, Wed 09–10 \+10%$/.test(mw.name), mw && mw.name);
    ok('another % is another rule; only increases with "up"', R.length === 3 && R.some(r => r.v === 20) && R.every(r => r.v > 0));
    const D = C.run(`dpRules('SP', ${JSON.stringify(cells)}, new Set(['111']), 'down')`);
    ok('"down": −20% and Paused (Mon, Tue 22–23 Paused merged)', D.length === 2 && D.some(r => r.v === -20) && D.some(r => r.v === 'P' && r.days.join(',') === '0,1'));
    ok('per brand: the brand and its campaigns on every rule', R.every(r => r.brand === 'SP' && r.cids.join() === '111') && C.run(`dpRules('CPC', ${JSON.stringify(cells)}, new Set(['999']), 'up')`).every(r => r.brand === 'CPC' && / · Cotton Print Club · /.test(r.name)));
    const body = C.dpRuleBody(sat), r0 = body.optimizationRules[0];
    ok('the rule body: BID / SCHEDULE / ENABLED, weekly Sat–Sun 01:00–05:00, +10%, the name and the campaigns', r0.ruleCategory === 'BID' && r0.ruleSubCategory === 'SCHEDULE' && r0.status === 'ENABLED'
      && r0.recurrence.type === 'WEEKLY' && r0.recurrence.daysOfWeek.join() === 'SATURDAY,SUNDAY' && r0.recurrence.intraDaySchedule[0].startTime === '01:00' && r0.recurrence.intraDaySchedule[0].endTime === '05:00'
      && r0.action.actionDetails.value === 10 && r0.action.actionDetails.actionOperator === 'INCREMENT' && r0.ruleName === sat.name && r0.campaignIds.join() === '111', JSON.stringify(body));
    const call = C.dpRuleCall(sat);
    ok('the call: POST /sp/rules/optimization, application/vnd.spoptimizationrules.v2+json; its undo pauses the rule', call.method === 'POST' && call.path === '/sp/rules/optimization'
      && call.ct === 'application/vnd.spoptimizationrules.v2+json' && call.undo.method === 'PUT' && call.undo.set.status === 'PAUSED');
    ok('the body is built in ONE function, marked to verify against the Ads API docs', /VERIFY AGAINST THE ADS API DOCS BEFORE THE FIRST LIVE RUN[\s\S]{0,900}function dpRuleBody/.test(fs.readFileSync(path.join(APP, 'ads', 'daypart.js'), 'utf8')));
  }

  console.log('== 6. Apply to Amazon ==');
  {
    // Locked: no switch.
    const L = app({ cfg: { on: false }, me: { admin: false, adsApply: false } });
    L.run(`DPX.hourly.SP = { key: 'SP', brand: 'SP', uploadedAt: Date.now(), of: 1, trail: [], rows: ${JSON.stringify(sample(() => [5, 2, 4, 1]))} }; DPX.brand = 'SP';
      DPX.sched.SP = { key: 'SP', brand: 'SP', cells: { '5|1': 10, '5|2': 10, '0|3': -20 }, cids: null, mode: 'review', status: 'saved', trail: [] };`);
    await L.run('staApplyCfg()');
    L.run(`$('paneDaypart').classList.remove('hide'); renderDaypart();`);
    const amz = L.els.dpMain.innerHTML;
    ok('Apply locked: the button disabled, and every missing step named (Search Term Analysis\'s staApplySteps)', /data-dpamz="1" disabled/.test(amz) && /Apply to Amazon is locked/.test(amz)
      && /Apply switched on \(config\/adsApply\)/.test(amz) && /Your Apply right \(Access screen\)/.test(amz) && /Amazon lets Sellora edit ads/.test(amz));
    const lr = await L.run(`dpApply(dpRules('SP', dpSched('SP').cells, dpTicked('SP', dpSched('SP')), 'up'), true)`);
    ok('…and dpApply sends nothing', /Apply is not switched on yet/.test(lr.msg) && L.posts.length === 0, lr.msg);
    ok('the steps to set it by hand work with no switch: days, hours (Pacific), %, campaigns', /Sat 01:00 to 03:00|Sat · from 01:00 to 03:00/.test(strip(amz)) || /Days: Sat · from 01:00 to 03:00/.test(amz), strip(amz).slice(strip(amz).indexOf('Set it in Amazon'), strip(amz).indexOf('Set it in Amazon') + 300));
    // Unlocked: dry run first, then for real.
    const ans = body => ({ ok: true, results: body.calls.map((c, i) => ({ ids: c.ids, ok: true, would: body.dryRun ? 'create 1 rule' : '', amz: body.dryRun ? null : { ruleId: 'R' + (i + 1) } })) });
    const U = app({ cfg: { on: true, dryRun: false, editor: true, route: true }, answer: b => (b.ads === 'undo' ? { ok: true, results: [{ ids: b.calls[0].ids, ok: true }] } : ans(b)) });
    U.run(`DPX.hourly.SP = { key: 'SP', brand: 'SP', uploadedAt: Date.now(), of: 1, trail: [], rows: ${JSON.stringify(sample(() => [5, 2, 4, 1]))} }; DPX.brand = 'SP';
      DPX.sched.SP = { key: 'SP', brand: 'SP', cells: { '5|1': 10, '5|2': 10, '6|1': 10, '6|2': 10, '0|3': -20, '0|4': 'P' }, cids: null, mode: 'review', status: 'saved', trail: [] };`);
    await U.run('staApplyCfg()');
    U.run(`$('paneDaypart').classList.remove('hide'); dpWire(); dpApOpen();`);
    ok('the confirm dialog lists every rule (days, hours, %, campaigns); "Apply for real" waits for the dry run', /Sellora daypart · Ridhi · Sat–Sun 01–03 \+10%/.test(U.els.dpApBody.innerHTML) && /SP - Runner - Broad/.test(U.els.dpApBody.innerHTML)
      && U.els.dpApReal.disabled === true && U.els.dpApDry.disabled === false);
    ok('it lists the campaigns Amazon may refuse (rule-based bidding conditions, unconfirmed for schedule rules)', /Amazon may refuse/.test(U.els.dpApBody.innerHTML) && /unconfirmed/.test(U.els.dpApBody.innerHTML));
    await U.run('dpApRun(true)');
    const dry = U.posts[0];
    ok('dry run first: ads "apply", dryRun true, ONLY the increase rule — no decrease, no pause', dry && dry.ads === 'apply' && dry.dryRun === true && dry.calls.length === 1
      && dry.calls[0].call.path === '/sp/rules/optimization' && dry.calls[0].call.body.optimizationRules[0].action.actionDetails.value === 10, JSON.stringify(dry && dry.calls.map(c => c.call.body)));
    ok('…shows "would", and then "Apply for real" opens', /would: create 1 rule/.test(U.els.dpApBody.innerHTML) && U.els.dpApReal.disabled === false && /Dry run: 1 rule would be created/.test(U.els.dpApNote.textContent));
    const it0 = U.run(`ST_RL.items.find(x => x.kind === 'daypart')`);
    ok('the rule is a review item (kind daypart) with its trail: added, approved, apply-started, dry-run', it0 && it0.status === 'approved' && it0.trail.map(e => e.act).join() === 'added,approved,apply-started,dry-run', it0 && it0.trail.map(e => e.act).join());
    await U.run('dpApRun(false)');
    const real = U.posts[1], it1 = U.run(`ST_RL.items.find(x => x.kind === 'daypart')`);
    ok('for real: dryRun false, the same item applied with Amazon\'s rule id', real.dryRun === false && real.calls[0].ids[0] === it0.id && it1.status === 'applied' && it1.amz.ruleId === 'R1' && U.run(`ST_RL.items.filter(x => x.kind === 'daypart').length`) === 1);
    ok('decreases are never sent: every call is a +% rule', U.posts.every(p => p.calls.every(c => c.call.body.optimizationRules[0].action.actionDetails.value > 0)));
    ok('the undo on record pauses that rule by its id', it1.undoCall.method === 'PUT' && it1.undoCall.body.optimizationRules[0].ruleId === 'R1' && it1.undoCall.body.optimizationRules[0].status === 'PAUSED');
    const um = await U.run(`dpUndo('${it1.id}')`);
    const up = U.posts[2], it2 = U.run(`ST_RL.items.find(x => x.kind === 'daypart')`);
    ok('Undo: ads "undo" with the pause call, and the item undone (Search Term Analysis\'s staUnapply)', up.ads === 'undo' && up.calls[0].call.body.optimizationRules[0].status === 'PAUSED' && it2.status === 'undone' && /Undone at Amazon/.test(um), um);
    ok('the trail ends applied, undone — PPC History reads it', it2.trail.map(e => e.act).slice(-3).join() === 'apply-started,applied,undone', it2.trail.map(e => e.act).join());
    // Decreases: approved for the hourly job, nothing sent.
    const n0 = U.posts.length, am = await U.run('dpApprove()');
    ok('decreases: "Approve for the hourly job" saves approved with a trail step, sends nothing', /approved — waiting for Sellora's hourly job/.test(am) && U.posts.length === n0
      && U.run(`dpSched('SP').status`) === 'approved' && U.run(`dpSched('SP').trail.slice(-1)[0].act`) === 'approved');
    U.run('renderDaypart()');
    ok('…and the page says "Waiting for Sellora\'s hourly job (new server)"', /Waiting for Sellora's hourly job \(new server\)/.test(U.els.dpMain.innerHTML));
    // A switch set to dry run only: "Apply for real" stays shut.
    const Y = app({ cfg: { on: true, dryRun: true }, answer: ans });
    Y.run(`DPX.hourly.SP = { key: 'SP', brand: 'SP', uploadedAt: Date.now(), of: 1, trail: [], rows: ${JSON.stringify(sample(() => [5, 2, 4, 1]))} }; DPX.brand = 'SP';
      DPX.sched.SP = { key: 'SP', brand: 'SP', cells: { '5|1': 10 }, cids: null, mode: 'review', status: 'saved', trail: [] };`);
    await Y.run('staApplyCfg()');
    Y.run('dpApOpen()');
    await Y.run('dpApRun(true)');
    ok('the switch set to dry run: "Apply for real" stays shut, and says why', Y.els.dpApReal.disabled === true && /dry run/.test(Y.els.dpApReal.title));
    // Observe mode: nothing can be changed.
    U.run(`DPX.sched.SP.mode = 'observe'; renderDaypart();`);
    ok('Observe: Save, Apply to schedule, Send to review, Apply to Amazon and Approve all shut', /data-dpprop="apply" disabled/.test(U.els.dpMain.innerHTML) && /data-dpamz="1" disabled/.test(U.els.dpMain.innerHTML) && /data-dpappr="1" disabled/.test(U.els.dpMain.innerHTML));
    ok('Auto is locked: "Needs Sellora\'s hourly job on the new server."', /data-dpmode="auto"[^>]*disabled title="Needs Sellora's hourly job on the new server\."/.test(U.els.dpModeSeg.innerHTML));
    // Send to review: one item per rule of the proposal.
    const R2 = app();
    R2.run(`STS.SP = Object.assign({}, STA_SET_DEF.SP, { fallbackTgt: 30, fallbackBe: 45 }); STS.stamp = 4;
      DPX.hourly.SP = { key: 'SP', brand: 'SP', uploadedAt: Date.now(), of: 1, trail: [], rows: ${JSON.stringify(sample((d, w, h) => (h === 3 ? [10, 5, 0, 0] : [10, 3, 30, 1])))} }; DPX.brand = 'SP';
      DPX.prop = dpPropose('SP', null, {}, { minSpend: 1.5, lift: 25 });`);
    const rm = await R2.run('dpPropToReview()');
    const its = R2.run(`ST_RL.items.filter(x => x.kind === 'daypart')`);
    ok('Send to review: the proposal as review items of kind daypart (Mon–Sun 03–04 Paused as one rule)', its.length === 1 && its[0].status === 'review' && its[0].dp.v === 'P' && its[0].dp.days.length === 7 && /1 rule sent/.test(rm), rm);
    const again = await R2.run('dpPropToReview()');
    ok('…not twice', R2.run(`ST_RL.items.filter(x => x.kind === 'daypart').length`) === 1 && /0 rules sent .*1 already there/.test(again), again);
  }

  console.log('== 7. wiring ==');
  {
    const NAV = fs.readFileSync(path.join(APP, 'core', 'nav.js'), 'utf8'), HTML = fs.readFileSync(path.join(ROOT, 'src', 'index.html'), 'utf8');
    const ORDER = fs.readFileSync(path.join(APP, 'ORDER'), 'utf8').split(/\r?\n/), RULES = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
    const inherit = new Function(NAV.slice(NAV.indexOf('const TAB_INHERIT'), NAV.indexOf(';', NAV.indexOf('const TAB_INHERIT')) + 1) + '\nreturn TAB_INHERIT;')();
    ok('Dayparting inherits Search Term Analysis\'s right (TAB_INHERIT daypart: \'st\')', inherit.daypart === 'st');
    ok('TABS: daypart right after plc; TAB_TITLE "Advertising · Dayparting"; showTab → ensureDaypart', /'plc', 'daypart', 'ppch'/.test(NAV) && /daypart: 'Advertising · Dayparting'/.test(NAV) && /which === 'daypart'\) ensureDaypart\(\)/.test(NAV));
    ok('the menu: Dayparting after Placement; the pane hidden, sta-scope', /id="tabPlc"[^\n]*\n\s*<button id="tabDaypart" class="nav">Dayparting<\/button>/.test(HTML) && /<div id="paneDaypart" class="hide sta-scope">/.test(HTML) && /,plc,daypart,ppch,/.test(HTML));
    ok('ORDER: ads/daypart.js after the Placement files', ORDER.indexOf('ads/daypart.js') === ORDER.indexOf('ads/placement-decide.js') + 1 && ORDER.indexOf('ads/placement.js') < ORDER.indexOf('ads/daypart.js'));
    ok('firestore.rules: adsDaypart and adsHourly, read and write with st or audit, never deleted', /match \/adsDaypart\/\{id\} \{\s*allow read, create, update: if can\('st'\) \|\| can\('audit'\);\s*allow delete: if false;/.test(RULES)
      && /match \/adsHourly\/\{id\} \{\s*allow read, create, update: if can\('st'\) \|\| can\('audit'\);\s*allow delete: if false;/.test(RULES));
    ok('daypart.js is LF', !/\r/.test(fs.readFileSync(path.join(APP, 'ads', 'daypart.js'), 'utf8')));
  }

  console.log('== 8. Sales calendar · Amazon (ads/daypart-cal.js) ==');
  {
    // TREND as the Overview holds it: per brand, per day [sales, units, orders, impr, clicks, spend, adOrders, adSales].
    // Today is Tue 1 Dec 2026 (Amazon's day). Ridhi: Sun $2,000, Thu $500, other days $1,000; CPC: $300 every day.
    const C = app();
    const day = i => new Date(Date.parse('2026-08-02T00:00:00Z') + i * 864e5).toISOString().slice(0, 10);
    const sp = {}, cpc = {};
    for (let i = 0; ; i++) {
      const d = day(i);
      if (d > '2026-11-30') break;
      const w = new Date(d + 'T00:00:00Z').getUTCDay();
      const s = w === 0 ? 2000 : w === 4 ? 500 : 1000;
      sp[d] = [s, s / 25, Math.round(s / 30), 5000, 100, s * 0.1, 3, s * 0.3];
      cpc[d] = [300, 12, 10, 900, 20, 30, 1, 90];
    }
    sp['2026-11-18'][0] = 3500; sp['2026-11-18'][1] = 140;              // a Wednesday spike (3.5× the usual Wednesday)
    delete sp['2026-11-10'];                                              // a gap: no data, never zero
    delete cpc['2026-11-24'];                                             // CPC missing a day: Both has no data that day
    const T = { d: { SP: sp, CPC: cpc }, at: '2026-11-30 06:00', adAt: '', adFrom: '2026-09-01', adTo: '2026-11-30', pending: [], adDone: {} };
    C.run(`TREND = ${JSON.stringify(T)}; D_EVENTS = { 'Black Friday and Cyber Monday': { start: '2026-11-27', end: '2026-11-30' } }; D_PLAN = {};`);
    const model = o => C.run('dscModel')(Object.assign({ T: C.run('TREND'), brand: 'SP', metric: 'sales', weeks: 13, today: '2026-12-01', events: new Map() }, o));
    const M = model({});
    const flat = M.rows.flatMap(r => r.days), at = d => flat.find(x => x.d === d);
    ok('13 weeks of Sun–Sat, the last holding today (Tue 1 Dec); 26 and 52 weeks too', M.rows.length === 13 && M.rows[12].start === '2026-11-29' && M.rows[0].start === '2026-09-06'
      && M.rows.every(r => new Date(r.start + 'T00:00:00Z').getUTCDay() === 0 && r.days.length === 7) && model({ weeks: 26 }).rows.length === 26 && model({ weeks: 52 }).rows.length === 52);
    ok('future days are empty, today is today', at('2026-12-02').future && at('2026-12-02').v === null && at('2026-12-01').today);
    const r = M.rows[10];   // 15–21 Nov: the spike week
    ok('a week\'s total is its days\' sum ($10,000 with the $3,500 Wednesday), against the week before ($6,500: the week with the gap): ▲ 54%',
      r.start === '2026-11-15' && r.tot === 2000 + 1000 + 1000 + 3500 + 500 + 1000 + 1000 && r.prev === 6500 && Math.round(r.chg) === 54, [r.start, r.tot, r.prev, r.chg]);
    ok('a missing day is "no data", never zero: no value, left out of its week\'s total', at('2026-11-10').x === null && at('2026-11-10').v === null && M.rows[9].tot === 6500
      && /no data — Amazon's sales for this day are not in Sellora \(never read as zero\)/.test(C.run('dscTipText')(at('2026-11-10'), M, 'SP', 'sales', '2026-12-01')));
    ok('weekday averages over the finished days: Sun $2,000, Thu $500, Mon $1,000 (today and the future left out)', M.avg[0] === 2000 && M.avg[4] === 500 && M.avg[1] === 1000, M.avg);
    ok('…best weekday Sun (green), weakest Thu (amber)', M.best === 0 && M.weak === 4);
    ok('…the weekend share: Sat + Sun over every day', Math.round(M.share) === Math.round((2000 + 1000) / (2000 + 1000 * 5 + 500) * 100), M.share);
    ok('the weakest-weekday line: "Thu sells about 75% less than Sun: check Thu\'s hours in the heatmap above"', C.run('dscWeakText')(M.weakLine) === 'Thu sells about 75% less than Sun: check Thu\'s hours in the heatmap above', M.weakLine);
    ok('…no line when the weakest is at least 70% of the best', model({ brand: 'CPC' }).weakLine === null);
    const wedAvg = M.avg[3];
    ok('a spike: the Wednesday above 2× its weekday\'s average gets ★, said in the tooltip', at('2026-11-18').spike && !at('2026-11-11').spike
      && /★ spike: above 2× the usual Wednesday/.test(C.run('dscTipText')(at('2026-11-18'), M, 'SP', 'sales', '2026-12-01')));
    ok('"vs usual Wednesday": the day against its weekday\'s average', Math.round(at('2026-11-11').vs) === Math.round((1000 - wedAvg) / wedAvg * 100)
      && /vs usual Wednesday: −\d+% \(Sales \$\)/.test(C.run('dscTipText')(at('2026-11-11'), M, 'SP', 'sales', '2026-12-01')));
    ok('the legend: five steps with their real values, the top one the biggest day', M.steps.length === 5 && M.steps[4].v === M.max && M.max === 3500 && M.steps[0].v === 700);
    const B = model({ brand: 'ALL' }), bat = d => B.rows.flatMap(x => x.days).find(x => x.d === d);
    ok('Both adds the brands: Ridhi $1,000 + CPC $300 = $1,300 on a Monday', bat('2026-11-23').v === 1300 && model({ brand: 'CPC' }).rows.flatMap(x => x.days).find(x => x.d === '2026-11-23').v === 300);
    ok('…a day one brand is missing is "no data" for Both, naming who has it', bat('2026-11-24').x === null
      && /Ridhi: \$1,000 · CPC: no data/.test(C.run('dscTipText')(bat('2026-11-24'), B, 'ALL', 'sales', '2026-12-01')));
    const tip = C.run('dscTipText')(at('2026-11-23'), M, 'SP', 'sales', '2026-12-01');
    ok('the tooltip: full date, brand, sales / units / orders, average price, ad spend, ad sales, ACoS, TACoS (the Sales page\'s day line reused)',
      /^Monday, 23 Nov 2026 · Ridhi\nMon, Nov 23 · \$1,000 · 40 units · 33 orders\nAverage price \$25\.00\nAd spend \$100 · ad sales \$300 · ACoS 33\.3% · TACoS 10\.0%/.test(tip), tip);
    ok('…ad figures only inside the ad window', /Ad figures: not held/.test(C.run('dscTipText')(at('2026-08-31') || model({ weeks: 26 }).rows.flatMap(x => x.days).find(x => x.d === '2026-08-31'), M, 'SP', 'sales', '2026-12-01')));
    const tac = model({ metric: 'tacos' });
    ok('TACoS = ad spend ÷ total Amazon sales (10% every day here)', Math.round(tac.rows[11].days[1].v) === 10 && Math.round(tac.avg[1]) === 10);
    const ev = C.run('dscEvents')('2026-11-01', '2026-12-05', 'SP', C.run('dscEventSrc()'));
    ok('Deal Calendar events: Black Friday and Cyber Monday on 27–30 Nov', ev.get('2026-11-28').join() === 'Black Friday and Cyber Monday' && !ev.has('2026-11-26'));
    const late = model({ T: Object.assign({}, T, { d: { SP: Object.fromEntries(Object.entries(sp).filter(([d]) => d <= '2026-11-23')), CPC: cpc } }) });
    ok('the newest days missing: "behind", the last day with data named', late.behind && late.last === '2026-11-23' && !M.behind);
    // The section on the page: with no hourly upload at all.
    C.run(`$('paneDaypart').classList.remove('hide'); DPX.brand = 'SP'; DSC.ready = true; renderDaypart();`);
    const H = C.els.dpCal.innerHTML, S = strip(H);
    ok('drawn with no hourly upload: "Sales calendar · Amazon" and its subtitle, below "Connect hourly data"', /Connect hourly data/.test(C.els.dpMain.innerHTML) && /Sales calendar · Amazon/.test(S)
      && /Daily Amazon sales by weekday: the day-level pattern next to the hourly one above\./.test(S));
    ok('controls: Ridhi · CPC · Both, Sales $ · Units · Orders · Ad sales · Ad spend · TACoS, 13 · 26 · 52 weeks, Export', ['data-dscb="ALL"', 'data-dscm="tacos"', 'data-dscm="adSales"', 'data-dscw="52"', 'data-dsccsv'].every(k => H.includes(k)));
    ok('labels: day numbers, the month where it starts (a line), week rows, Week total, Weekday average, the summary line',
      /class="dsc-n">1</.test(H) && /dsc-mo">Nov</.test(H) && /is-m1/.test(H) && /Week total/.test(H) && /Weekday average/.test(H) && /Best day: Sun \(avg \$2,000\) · Weakest: Thu \(avg \$500\) · Weekend share \d+%/.test(S));
    ok('no data hatched, today outlined, a spike starred, an event dotted, the legend in five steps', /dsc-c is-na/.test(H) && /is-today/.test(H) && /dsc-star/.test(H) && /dsc-ev/.test(H) && (H.match(/class="dsc-step"/g) || []).length === 5);
    ok('the weakest-weekday link scrolls to the heatmap on that weekday', /data-dscgo="4"/.test(H));
    C.run(`dscGoHours(4)`);
    ok('…and sets the heatmap to Thursday (Mon = 0 there)', C.run('DPX.sel.d') === 3);
    C.run(`DSC.sel = '2026-11-23'; dscPaint();`);
    ok('a day clicked: the strip shows it per brand', /Monday, 23 Nov 2026/.test(strip(C.els.dpCal.innerHTML)) && /Ridhi \$1,000/.test(strip(C.els.dpCal.innerHTML)) && /CPC \$300/.test(strip(C.els.dpCal.innerHTML)));
    ok('"How Sellora decides" names the source, the brands, "no data", the spike rule and the weekday average',
      C.run('dscLegendHtml()').map(x => x.join(' ')).join(' ').match(/audit\/trends|Both|never read as zero|★|average/g).length >= 5);
    // The Sales page's calendar still lays out and says a day as before (the shared pieces).
    ok('the shared pieces: sdcCalWeeks (Sun–Sat, ending this week) and the day line "Wed, Sep 30 · $14,855 · 376 units"',
      C.run('sdcCalWeeks')('2026-12-01', 2).map(w => w.start).join() === '2026-11-22,2026-11-29' && C.run('sdcCalHead')('2026-09-30') === 'Wed, Sep 30'
      && C.run('sdcCalLine')(14855, 376, '2026-09-30', '2026-12-01') === '$14,855 · 376 units');
    // DEMO DATA (ads/daypart-demo.js): the page on made-up figures; nothing saved, uploaded, sent to review or to Amazon.
    {
      const D = app({ cfg: { on: true, dryRun: false, editor: true, route: true }, answer: () => ({ ok: true, results: [] }) });
      let writes = 0;
      D.setDoc = async () => { writes++; };
      D.run(`DPX.where = 'fs'; DPX.loaded = true; TREND = ${JSON.stringify(T)};`);
      const realRows = sample(() => [5, 2, 10, 1]);
      D.run(`DPX.hourly.SP = { key: 'SP', brand: 'SP', uploadedAt: 1, of: 1, trail: [], rows: ${JSON.stringify(realRows)} }; DPX.sched.SP = { key: 'SP', brand: 'SP', cells: { '0|3': -20 }, cids: null, mode: 'review', status: 'saved', trail: [] };`);
      const trendBefore = JSON.stringify(D.run('TREND'));
      D.run(`$('paneDaypart').classList.remove('hide'); DSC.ready = true;`);
      await D.run('dpDemoSet(true)');
      ok('Demo data: both brands\' made-up hours (campaigns "Demo · …", ids DEMO-), the heatmap drawn, the banner and "Back to real data"',
        D.run('DPX.demo') === true && ['SP', 'CPC'].every(b => D.run(`dpRowsOf('${b}').length`) > 1000) && D.run(`dpRowsOf('SP').every(r => /^DEMO-/.test(r.cid) && /^Demo · /.test(r.cn))`)
        && /dp-heat/.test(D.els.dpMain.innerHTML) && !D.els.dpDemoNote.classList.contains('hide') && /nothing is saved, uploaded, sent to the review list or to Amazon/.test(D.els.dpDemoNote.innerHTML)
        && D.els.dpDemoBtn.textContent === 'Back to real data' && D.els.dpUpBtn.disabled === true);
      D.run(`dpSetCell(5, 19, 10); dpSetCell(1, 3, 'P');`);
      await D.run('dpSave()');
      await D.run('dpSaveSched(DPX.brand, { mode: "observe" }, "mode", { mode: "observe" })');
      ok('…the schedule saves and changes mode in this page\'s memory only: no write to Firestore (or this browser)', writes === 0 && D.run(`DPX.sched.SP.cells['4|19']`) === undefined
        && D.run(`DPX.sched.SP.cells['5|19']`) === 10 && D.run('DPX.sched.SP.mode') === 'observe' && D.run('DPX.sched.SP.trail.length') === 2);
      const ap = await D.run('dpApply([{ v: 10, cids: ["DEMO-SP-1"], brand: "SP", days: [5], start: 18, end: 21, key: "x", name: "x", cnames: [] }], false)');
      ok('…Apply to Amazon refused, nothing posted to the backend', /Apply to Amazon is off while the demo is on/.test(ap.msg) && D.run('posts').length === 0 && !D.run('ST_RL.items.length'));
      ok('…Send to review and Undo refused (the shared review list untouched)', /Send to review/.test(await D.run('dpPropToReview()')) && /Undo/.test(await D.run('dpUndo("x")')) && !D.run('ST_RL.items.length') && writes === 0);
      D.run('dpUpOpen(); dpApOpen();');
      ok('…the upload and Apply dialogs do not open; the banner says why', D.run("$('dpUpDlg').classList.contains('hide') && $('dpApDlg').classList.contains('hide')") && /Apply to Amazon is off/.test(D.els.dpDemoNote.innerHTML));
      // DETAILS (3 Dec 2026, the page kit): a proposal row opens the drawer — the rule, the campaigns it covers, the figures.
      D.run(`DPX.sched.SP.mode = 'review'; renderDaypart();`);
      const px = D.run('DPX.prop.list[0]');
      ok('Details: every proposal row has a Details link', !!px && (D.els.dpMain.innerHTML.match(/data-dpdr="\d\|\d+"/g) || []).length === D.run('DPX.prop.list.length'));
      const did = D.run(`dpDrOpen('${px.d}|${px.h}')`), body = D.els.pkDrBody.innerHTML, dtxt = strip(body);
      ok('…the drawer opens on that hour: its change, "now → after"', D.run(`pkDrawerIsOpen('dp:SP|${px.d}|${px.h}')`) && D.run(`PK_REC['${did}'].own.length`) === 1
        && /Bids as set → /.test(dtxt) && D.els.pkDrTitle.textContent.includes(D.run(`DP_DAYS[${px.d}]`)), D.els.pkDrTitle.textContent);
      const wr = D.run(`PK.where['${did}']`);
      ok('…Where it runs: every campaign of the saved schedule, each covered by the rule, with that hour\'s figures', wr.length === D.run(`dpTicked('SP', dpSched('SP')).size`) && wr.every(r => r.covered && /In the rule/.test(r.covered))
        && wr.some(r => r.w && r.w.sp > 0), wr.length);
      ok('…the ten figures, the window and the last 7 days labelled with their dates', ['Impr.', 'Clicks', 'CTR', 'Spend', 'Ad sales', 'Orders', 'Units', 'ACoS', 'CPC', 'CVR'].every(h => body.includes(`<th class="num">${h}</th>`))
        && /30 days of the upload, /.test(dtxt) && /Last 7 days of the upload, /.test(dtxt));
      ok('…the bulk file cannot carry it, and says so', /Amazon&#39;s bulk sheet has no hour schedule|Amazon's bulk sheet has no hour schedule/.test(body) && /data-pkact="bulk"[^>]*disabled/.test(body));
      ok('…Advertised ASINs listed (the demo campaigns hold none read: said, not blank)', /Advertised ASINs/.test(dtxt));
      const dmsg = await D.run(`pkRun('${did}', 'review')`);
      ok('…demo: Send to review is refused, nothing written', /off while the demo is on/.test(dmsg) && !D.run('ST_RL.items.length') && writes === 0, dmsg);
      D.run('pkDrawerClose()');
      const DM = D.run('dscModelNow()');
      ok('…the Sales calendar on made-up days (a no-data gap, ad figures), the real TREND never written', DM.last && DM.rows.flatMap(r => r.days).some(x => !x.future && !x.x)
        && JSON.stringify(D.run('TREND')) === trendBefore && /Sales calendar · Amazon/.test(D.els.dpCal.innerHTML));
      await D.run('dpDemoSet(false)');
      ok('"Back to real data": the real hours and schedule back exactly as they were, the demo gone', D.run('DPX.demo') === false && D.run(`dpRowsOf('SP').length`) === realRows.length
        && D.run(`JSON.stringify(DPX.sched.SP.cells)`) === '{"0|3":-20}' && !D.run('DPX.hourly.CPC') && D.els.dpDemoNote.classList.contains('hide') && D.els.dpDemoBtn.textContent === 'Demo data'
        && D.run('DSC.demoT') === null && writes === 0);
      ok('…never remembered: nothing about the demo is put in this browser\'s storage', !Object.keys(D.store).some(k => /demo/i.test(k + D.store[k])));
    }
    ok('daypart-cal.js is LF and reads TREND (never the Sales page\'s sdDays)', !/\r/.test(fs.readFileSync(path.join(APP, 'ads', 'daypart-cal.js'), 'utf8'))
      && !/sdDays\(/.test(fs.readFileSync(path.join(APP, 'ads', 'daypart-cal.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')));
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) process.exitCode = 1;
})().catch(e => { console.error(e); process.exitCode = 1; });
