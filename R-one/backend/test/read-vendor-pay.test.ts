/* The vendor rate list and the vendor payout (reads/vendor-pay.ts): worked by hand, and beside the page's own functions run as they are written
 * (finance-hr.js, vendor-payout.js, printer-rates.js and the vendor-order helpers they use), on made-up vendors and also on a few hundred random orders. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import vm from 'node:vm';
import { join } from 'node:path';
import { VendorPayService, vendorPayPaths, checkVendorPayQuery, buildVendorPayRegs, buildVendorRates, buildVendorPayout, MAX_LIMIT, type VendorPayQuery } from '../src/erp/reads/vendor-pay.ts';

type Raw = Record<string, any>;
const back = (date: string, qty: unknown, more: Raw = {}) => ({ date, qty, ok: { qty, by: 'store@example.test', ...more } });
const RATES = {
  r01: { vendor: 'V1', service: 'Block print', kind: 'running', fabric: 'Cambric', print: 'Vertical', colours: '', rate: 22, status: 'Approved', approvedBy: 'lead@example.test' },
  r02: { vendor: 'V1', service: 'Block print', kind: 'running', fabric: 'Voil 92', print: 'Vertical', colours: '1 to 4', rate: '10', status: 'Approved' },
  r03: { vendor: 'V1', service: 'Block print', kind: 'running', fabric: 'Voil  92"', print: 'vertical', colours: '5 or more', rate: 14 },
  r04: { vendor: 'V1', service: 'Block print', kind: 'running', fabric: 'Voil 92', print: 'Vertical', colours: 'Gadd', rate: 99, notes: 'a word, not a count' },
  r05: { vendor: 'V1', service: 'Block print', kind: 'cut', articleType: 'Tablecloth', subtype: 'Rectangle', size: '90x60', colours: '1-4', rate: 31 },
  r06: { vendor: 'V1', service: 'Block print', kind: 'cut', articleType: 'Tablecloth', subtype: 'Rectangle', size: '90x60', colours: '5+', rate: 31 },
  r07: { vendor: 'V2', service: 'Filling', kind: 'cut', articleType: 'Quilt', subtype: 'AC', size: 'Queen', filler: 'Cotton', weight: 1, rate: 450 },
  r08: { vendor: 'V2', service: 'Filling', kind: 'cut', articleType: 'Quilt', subtype: 'AC', size: 'Queen', filler: 'Surgical cotton', weight: 1, rate: 350 },
  r09: { vendor: 'V3', service: 'Cutting', kind: 'cut', articleType: 'Napkin', subtype: 'Border', size: '20x20', rate: 3 },
  r10: { vendor: 'V3', service: 'Stitching', kind: 'cut', articleType: 'Napkin', subtype: 'Border', size: '20x20', rate: 5.5, status: 'Pending', by: 'x@example.test' },
  r11: { vendor: 'V4', service: 'Block print', kind: 'running', fabric: 'Cambric', print: 'Vertical', rate: 8, status: 'Refused' },
  r12: { vendor: 'V9', service: 'Digital print', kind: 'cut', articleType: 'Napkin', subtype: 'Border', size: '20 x 20', colours: 'All', rate: 2.25, notes: 'old card' },
  r13: { vendor: '', service: 'Cutting', rate: 1 },                                   // no vendor: not in the list
  r14: { vendor: 'V1', kind: 'running', fabric: 'Cambric', print: 'Vertical', rate: 1 },  // no work written: shown as Block print, reached by nothing
};
const ORDERS = {
  V1: {
    a1: { id: 'a1', orderNo: 'VPO-1', orderType: 'running', status: 'Placed', lines: [
      { fabricType: 'Cambric', color: 'blue', printDirection: 'Vertical', meters: 200, deliveries: [back('05/11/2026, 10:00', 100.5, { over: 2, rej: 1 }), back('17/11/2026', 40), { date: '18/11/2026', qty: 25 }] },
      { fabricType: 'Voil 92', color: 'red', printDirection: 'Vertical', colours: 3, deliveries: { x: back('14/11/2026', 30) } },
      { fabricType: 'Voil 92', color: 'green', printDirection: 'Vertical', deliveries: [back('06/11/2026', 20)] },
      { fabricType: 'Voil 92', color: 'red', printDirection: 'Vertical', colours: '6', deliveries: [back('2026-11-20T09:00:00.000Z', '7'), back('21/11/2026', 0)] }] },
    a2: { id: 'a2', orderType: 'cut', status: 'Placed', lines: { l1: { sku: 'tsku1', qty: 50, deliveries: [back('16/11/2026', 11)] }, l2: { sku: 'TSKU2', qty: 5, deliveries: [back('15/11/2026', 2)] } } },
    a3: { id: 'a3', orderType: 'running', status: 'Cancelled', lines: [{ fabricType: 'Cambric', color: 'blue', printDirection: 'Vertical', deliveries: [back('10/11/2026', 10)] }] },
    a4: { id: 'a4', orderType: 'cut', status: 'Placed', lines: [{ kind: 'running', fabricType: 'Cambric', printDirection: 'Vertical', deliveries: [back('30/11/2026', 3)] }, { fabricType: 'x', cancelled: true }] },
  },
  V2: { b1: { id: 'b1', orderType: 'cut', status: 'Placed', lines: [{ sku: 'TSKU3', deliveries: [back('02/11/2026', 5)] }] },
    b2: { id: 'b2', orderType: 'cut', status: 'Placed', filler: 'cotton', lines: [{ sku: 'TSKU3', deliveries: [back('02/11/2026', 4)] }] } },
  V3: { c1: { id: 'c1', orderType: 'cut', status: 'Placed', lines: [{ articleType: 'Napkin', articleSubtype: 'Border', size: '20X20', deliveries: [back('09/11/2026', 12)] }, { articleType: 'Napkin', articleSubtype: 'Border', size: '30x30', deliveries: [back('09/11/2026', 1)] }] } },
  V4: { d1: { id: 'd1', orderType: 'running', status: 'Placed', lines: [{ fabricType: 'Cambric', printDirection: 'Vertical', deliveries: [back('09/11/2026', 6)] }] } },
  V9: { e1: { id: 'e1', orderType: 'cut', service: 'Digital print', status: 'Placed', lines: [{ articleType: 'Napkin', articleSubtype: 'Border', size: '20x20', deliveries: [back('09/10/2026', 9), back('09/11/2026', 8)] }] } },
};
const RAW = (more: Raw = {}): Raw => JSON.parse(JSON.stringify({ pt_printerRates: RATES, pt_vendorOrders: ORDERS, pt_vendorMap: { V9: { name: 'Old Printer' } }, pt_payoutFreezes: null,
  pt_masters: { vendor: [{ code: 'V1', desc: 'Made Up Prints', category: 'Printer' }, { code: 'V2', name: 'Fill House', category: 'Filling' }, { code: 'V3', desc: 'Cut And Stitch', category: 'Fabricator' }, { code: 'V4', desc: 'Another Printer', category: 'Printer' }] },
  pt_masterDB: { k1: { sku: 'TSKU1', articleType: 'Tablecloth', subtype: 'Rectangular', size: '60X90', printColours: 3 }, k2: { sku: 'TSKU2', articleType: 'Tablecloth', subtype: 'Rectangle', size: '60x90' }, k3: { sku: 'TSKU3', articleType: 'Quilt', subtype: 'AC', size: 'Queen' } },
  ...more }));
const FROZEN = () => RAW({ pt_payoutFreezes: { 'Vendor|2026-11': { frozen: { 1: true }, periods: { 1: [
  { key: 'V1|running|Cambric · blue · Vertical|20', vendorCode: 'V1', vendor: 'Made Up Prints', run: true, unit: 'm', what: 'Cambric · blue · Vertical', rate: 20, rateNote: 'as it was', service: 'Block print', qty: 100, amount: 2000 },
  { key: 'V1|running|Voil 92 · red · Vertical|14', vendorCode: 'V1', vendor: 'Made Up Prints', run: true, unit: 'm', what: 'Voil 92 · red · Vertical', rate: 14, service: 'Block print', qty: 1, amount: 13.5, dels: [{ kept: 1 }] },
  { key: 'V2|cut|Quilt|no-rate', vendorCode: 'V2', vendor: 'Fill House', run: false, unit: 'pcs', what: 'Quilt', service: 'Filling', qty: 5, amount: 0, why: 'none then' }] } } } });

const ask = (o: Raw): VendorPayQuery => { const c = checkVendorPayQuery(o); if ('error' in c) throw new Error(c.error); return c.q; };
const pay = (raw: Raw, o: Raw = {}) => buildVendorPayout(buildVendorPayRegs(raw), ask({ view: 'vpay', month: '2026-11', ...o }));
const rates = (raw: Raw, o: Raw = {}) => buildVendorRates(buildVendorPayRegs(raw), ask({ view: 'prate', ...o }));
const svc = (raw: Raw) => new VendorPayService({ cache: { data: raw, complete: true, refresh: async () => [] } });
const plain = (x: unknown) => JSON.parse(JSON.stringify(x));

/* ---- the page's own functions ---- */
const PAGE = join(import.meta.dirname, '..', '..', '..', 'ERP', 'frontend', 'app', 'src', 'app');
const skip = !existsSync(join(PAGE, 'people-pay/vendor-payout.js')) && 'page source not beside the backend';
const nf = (v: unknown) => (v == null || v === '' ? '' : Number(v).toLocaleString('en-US'));
function pageOf(raw: Raw) {
  const file = (f: string) => readFileSync(join(PAGE, f), 'utf8').replace(/\r\n/g, '\n');
  const cut = (f: string, from: string, to: string) => { const t = file(f), a = t.indexOf(from), b = t.indexOf(to, a + 1); if (a < 0 || b < 0) throw new Error(`not found in ${f}: ${from}`); return t.slice(a, b + to.length) + '\n'; };
  const mk = () => ({ value: '', innerHTML: '', textContent: '', className: '', style: {}, classList: { toggle() {}, add() {}, remove() {} }, addEventListener() {}, querySelectorAll: () => [] });
  const els: any = new Proxy({}, { get: (t: any, k: string) => (t[k] ??= mk()) }), VO = 'vendors/orders/vendor-orders.js';
  const ctx: any = vm.createContext({ console, __els: els, __raw: raw, document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null }, window: {} });
  const run = (code: string) => vm.runInContext(code, ctx);
  /* Two small helpers the page got on 25 Dec, for a page from before that (main): a text, and a name for a payout row. A newer page's own take their place. */
  run(`globalThis.hrTxt = v => (v == null ? '' : String(v));
    globalThis.vpayLines = all => { const same = new Map(), out = new Map();
      all.forEach(r => { const k = [r.vendorCode, r.run ? 'running' : 'cut', r.what].join('|'); if (!same.has(k)) same.set(k, []); same.get(k).push(r); });
      same.forEach((l, k) => l.sort((a, b) => (a.rate == null ? -1 : a.rate) - (b.rate == null ? -1 : b.rate)).forEach((r, i) => out.set(r, k + '|#' + (i + 1))));
      return out; };`);
  run(`function $(id) { return __els[id]; } function ptEmpty() {} var ME = { admin: true }, QC = {}, PT = { base: [] }; function spIsVendor() { return false; } const ptDebounce = f => f, dToday = () => '2026-11-18';`
    + cut('core/setup.js', 'const nf = ', '\n') + 'const esc = s => String(s == null ? "" : s);' + cut('core/database-read.js', 'function ptList(', '\n}\n') + cut('core/gates.js', 'const obUC = ', '\n')
    + cut('core/lookups.js', 'let MDB_IX = ', '\n') + cut('core/lookups.js', 'function mdbIndex(', '\n}\n') + cut('core/lookups.js', 'const mdbOf = ', '\n')
    + cut(VO, 'const voMasterRow = ', '\n') + cut(VO, 'const voName = ', '\n};\n') + cut(VO, 'const voKnown = ', '\n') + cut(VO, 'const voLines = ', '\n') + cut(VO, 'const voRunning = ', '\n') + cut(VO, 'const voDels = ', '\n')
    + cut('vendors/orders/accept-delivery.js', 'const vlOk = ', '\n') + cut('vendors/orders/day-by-day.js', 'function voDayOf(', '\n}\n') + cut('vendors/orders/day-by-day.js', 'const voDayKey = ', '\n')
    + cut('vendors/orders/place-vendor-order.js', 'const voCatOf = ', '\n};\n'));
  ['finance-hr.js', 'payouts.js', 'vendor-payout.js', 'printer-rates.js'].forEach(f => run(file('people-pay/' + f)));
  run(`var PTG = { masters: __raw.pt_masters || {}, mdb: ptList(__raw.pt_masterDB) }, VO = { rows: [], map: __raw.pt_vendorMap || {}, err: '' };
    Object.entries(__raw.pt_vendorOrders || {}).forEach(([code, orders]) => Object.values(orders || {}).forEach(o => { if (o) VO.rows.push(Object.assign({ vendorCode: code }, o)); }));
    HR.emp = []; HR.prate = prRowsOf(__raw.pt_printerRates); HR.freezes = __raw.pt_payoutFreezes || {}; HR.busy = false; HR.err = '';`);
  const tiles = (): Raw => Object.fromEntries([...String(els.hrKpis.innerHTML).matchAll(/<div class="v"[^>]*>([^<]*)<\/div>\s*<div class="l">([^<]*)<\/div>/g)].map(m => [m[2]!, m[1]!]));
  const show = (view: string, o: Raw) => { els.hrView.value = view; els.hrQ.value = o.q || ''; els.hrMonth.value = o.month || '2026-11'; els.hrPeriod.value = String(o.period || 3); els.hrPrStatus.value = o.status || ''; run('HR.rows = null; renderHr()'); };
  return {
    prate(o: Raw = {}) { show('prate', o);
      return { tiles: tiles(), rows: JSON.parse(run(`JSON.stringify(HR.rows.map(({ r }) => ({ key: r._key, vendorCode: String(r.vendor), vendor: voName(r.vendor), known: voKnown(r.vendor), service: r.service || 'Block print', what: prWhat(r),
        rate: parseFloat(r.rate) || 0, unit: prUnit(r), status: prStatus(r), used: prUsage(r), notes: hrTxt(r.notes) })))`)) }; },
    vpay(o: Raw = {}) { show('vpay', o);
      return { tiles: tiles(), frozen: run(`payFrozen('Vendor', payParts().yr, payParts().mo, payPeriod())`), rows: JSON.parse(run(`(() => { const all = vpayRows(payParts().yr, payParts().mo, payPeriod()), line = new Map([...vpayLines(all)].map(([r, k]) => [r.key, k]));
        return JSON.stringify(HR.rows.map(r => ({ line: line.get(r.key), vendorCode: r.vendorCode, vendor: r.vendor, service: hrTxt(r.service), what: r.what, unit: r.run ? 'm' : 'pcs', qty: r.qty, rate: r.rate, amount: r.amount, over: r.over, rejected: r.rej,
          cancelled: r.gone, why: hrTxt(r.why), rateNote: hrTxt(r.rateNote), frozen: !!r.frozen, deliveries: (r.dels || []).length }))); })()`)) }; },
  };
}
const rs = (v: number) => 'Rs.' + v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function besidePage(raw: Raw, page: ReturnType<typeof pageOf>, view: 'prate' | 'vpay', o: Raw) {
  const says = view + ' ' + JSON.stringify(o);
  if (view === 'prate') {
    const a = rates(raw, o), p = page.prate(o), s = a.summary;
    assert.deepEqual(plain(a.rows), p.rows, says);
    assert.deepEqual(['Rates', 'Vendors', 'Lowest approved', 'Highest approved', 'Waiting for approval', 'Matching no live line'].map(k => p.tiles[k]),
      [nf(s.rates), nf(s.vendors), 'Rs.' + nf(s.lowest), 'Rs.' + nf(s.highest), s.waiting ? nf(s.waiting) : undefined, s.unreached ? nf(s.unreached) : undefined], says);
    return a.rows.length;
  }
  const a = pay(raw, o), p = page.vpay(o), s = a.summary;
  assert.deepEqual(plain(a.rows), p.rows, says); assert.equal(a.frozen, p.frozen, says);
  assert.deepEqual(['Vendors', 'Lines', 'Payable', 'Lines with no rate', 'Taken in over the challan', 'Returned — not paid'].map(k => p.tiles[k]),
    [nf(s.vendors), nf(s.lines), rs(s.payable), s.noRate ? nf(s.noRate) : undefined, s.over ? nf(s.over) : undefined, s.returned ? nf(s.returned) : undefined], says);
  return a.rows.length;
}

/* ---- the question ---- */
test('the question is checked; bad input is refused in plain words', () => {
  const err = (x: unknown) => (checkVendorPayQuery(x) as any).error as string;
  assert.match(err(null), /object/); assert.match(err([]), /object/); assert.match(err({}), /view must be/); assert.match(err({ view: 'cc' }), /view must be/);
  assert.match(err({ view: 'prate', month: '2026-11' }), /not by month/); assert.match(err({ view: 'prate', status: 'approved' }), /status must be/); assert.match(err({ view: 'vpay', month: '2026-11', status: 'Pending' }), /rate list only/);
  assert.match(err({ view: 'vpay' }), /month is needed/); assert.match(err({ view: 'vpay', month: '2026-13' }), /2026-11/); assert.match(err({ view: 'vpay', month: '1999-11' }), /2000 to 2100/);
  assert.match(err({ view: 'vpay', month: '2026-11', period: 4 }), /period/); assert.match(err({ view: 'prate', q: 'x'.repeat(201) }), /too long/); assert.match(err({ view: 'prate', q: { a: 1 } }), /text/);
  assert.match(err({ view: 'prate', limit: MAX_LIMIT + 1 }), /limit/); assert.match(err({ view: 'prate', offset: -1 }), /offset/);
  assert.deepEqual(ask({ view: 'vpay', month: ' 2026-11 ', period: '1', q: ' Prints ', offset: 600, limit: 600 }), { view: 'vpay', status: '', month: '2026-11', period: 1, q: 'prints', offset: 600, limit: 600 });
  assert.deepEqual([...vendorPayPaths].sort(), ['pt_masterDB', 'pt_masters', 'pt_payoutFreezes', 'pt_printerRates', 'pt_vendorMap', 'pt_vendorOrders']);
});

/* ---- worked by hand ---- */
test('the rate list by hand: names, words, how many live lines each reaches, the tiles', () => {
  const a = rates(RAW()), used = Object.fromEntries(a.rows.map(r => [r.key, r.used]));
  assert.equal(a.rows.length, 13);
  // cancelled orders and lines are not live; the colour count is not asked here; a rate with no work written reaches nothing
  assert.deepEqual(used, { r01: 2, r02: 3, r03: 3, r04: 3, r05: 2, r06: 2, r07: 2, r08: 1, r09: 1, r10: 1, r11: 1, r12: 1, r14: 0 });
  assert.deepEqual(a.summary, { rates: 13, vendors: 5, lowest: 1, highest: 450, waiting: 1, unreached: 1 });
  assert.deepEqual(a.rows.find(r => r.key === 'r12'), { key: 'r12', vendorCode: 'V9', vendor: 'Old Printer', known: true, service: 'Digital print', what: 'Napkin · Border · 20 x 20', rate: 2.25, unit: 'per pc', status: 'Approved', used: 1, notes: 'old card' });
  assert.deepEqual(rates(RAW(), { status: 'Pending' }).summary, { rates: 1, vendors: 1, lowest: 0, highest: 0, waiting: 1, unreached: 0 });
  assert.deepEqual(rates(RAW(), { q: 'fill house' }).rows.map(r => r.key), ['r07', 'r08']);
});

test('the payout by hand: what was kept of accepted deliveries, by the day they came, at the approved rate', () => {
  const a = pay(RAW()), of = (line: string) => a.rows.find(r => r.line === line)!;
  const cam = of('V1|running|Cambric · blue · Vertical|#1');
  assert.deepEqual([cam.qty, cam.rate, cam.amount, cam.over, cam.rejected, cam.cancelled, cam.deliveries], [150.5, 22, 110.5 * 22 + 40 * 22, 2, 1, 10, 3]);      // 25 not accepted are not owed; 10 on a cancelled order are
  assert.equal(cam.rateNote, 'Block print, approved by lead@example.test');
  assert.deepEqual(['#1', '#2'].map(n => { const r = of('V1|running|Voil 92 · red · Vertical|' + n); return [r.rate, r.qty]; }), [[10, 30], [14, 7]]);              // two prices for one work: two lines
  const green = of('V1|running|Voil 92 · green · Vertical|#1');
  assert.deepEqual([green.rate, green.amount], [null, 0]); assert.match(green.why, /colour bands charge different prices \(Rs\.10, Rs\.14\)/);
  assert.deepEqual([of('V1|cut|Tablecloth · Rectangular · 60X90|#1').amount, of('V1|cut|Tablecloth · Rectangle · 60x90|#1').amount], [11 * 31, 2 * 31]);
  assert.equal(of('V1|cut|Tablecloth · Rectangle · 60x90|#1').rateNote, 'Block print, every colour band charges this');                                             // no count on the SKU, but both bands say 31
  const [none, cotton] = ['#1', '#2'].map(n => of('V2|cut|Quilt · AC · Queen|' + n));
  assert.match(none!.why, /two fillers are priced — Cotton and Surgical cotton/); assert.deepEqual([none!.qty, cotton!.qty, cotton!.amount], [5, 4, 1800]);
  assert.deepEqual([of('V3|cut|Napkin · Border · 20X20|#1').amount, of('V3|cut|Napkin · Border · 20X20|#1').service], [36, 'Cutting']);
  assert.equal(of('V3|cut|Napkin · Border · 30x30|#1').why, 'no rate in the Vendor rate list reaches this work');
  assert.equal(of('V4|running|Cambric · Vertical|#1').why, '1 rate(s) match but none is approved yet');
  assert.equal(of('V9|cut|Napkin · Border · 20x20|#1').amount, 18);                                                                                                  // October's nine are another month's
  assert.deepEqual([a.summary.lines, a.summary.vendors, a.summary.noRate, a.summary.noRateQty], [13, 5, 4, 32]); assert.equal(a.frozen, false);
  assert.ok(a.rows.every(r => !/\|(22|10|14|31|450)$/.test(r.line)), 'no rate in a key');
});

test('a frozen half is given as it was settled, the month adds the halves, and rows of one work keep their places when searched', () => {
  const one = pay(FROZEN(), { period: 1 });
  assert.equal(one.frozen, true); assert.deepEqual(one.rows.map(r => [r.qty, r.rate, r.amount, r.over, r.frozen, r.deliveries]), [[100, 20, 2000, 0, true, 0], [1, 14, 13.5, 0, true, 1], [5, null, 0, 0, true, 0]]);
  const m = pay(FROZEN());
  assert.equal(m.frozen, false);
  assert.deepEqual(m.rows.filter(r => r.what === 'Cambric · blue · Vertical').map(r => [r.line.slice(-2), r.rate, r.frozen]).sort(), [['#1', 20, true], ['#2', 22, false]]);
  const red = m.rows.find(r => r.what === 'Voil 92 · red · Vertical')!;
  assert.deepEqual([red.qty, red.amount, red.frozen, red.deliveries], [8, 13.5 + 98, false, 2]);                    // the settled amount is kept, not priced again
  assert.deepEqual(pay(FROZEN(), { q: 'cambric' }).rows.map(r => r.line).sort(), ['V1|running|Cambric · blue · Vertical|#1', 'V1|running|Cambric · blue · Vertical|#2', 'V1|running|Cambric · Vertical|#1'].sort());
});

/* ---- equal to the page's own functions ---- */
for (const [what, mk] of [['live', RAW], ['one half frozen', FROZEN]] as const) test(`the same as the page's own renderHr and renderVpay (${what})`, { skip }, () => {
  const raw = mk(), page = pageOf(raw); let seen = 0;
  for (const o of [{}, { status: 'Approved' }, { status: 'Pending' }, { status: 'Refused' }, { q: 'V1' }, { q: 'napkin', status: 'Approved' }, { q: 'gadd' }, { q: 'nothing like it' }]) seen += besidePage(raw, page, 'prate', o);
  for (const o of [{}, { period: 1 }, { period: 2 }, { q: 'prints' }, { q: 'filling' }, { q: 'v3', period: 1 }, { month: '2026-10' }, { month: '2026-02' }, { q: 'nothing like it' }]) seen += besidePage(raw, page, 'vpay', { month: '2026-11', ...o });
  assert.ok(seen > 50, String(seen));          // the page and the server did have rows to compare
});
test('an array of rates and empty registers are read as the page reads them', { skip }, () => {
  const list = RAW({ pt_printerRates: [null, ...Object.values(RATES), 'x'] }), none = { pt_printerRates: null, pt_vendorOrders: null, pt_vendorMap: null, pt_masters: null, pt_masterDB: null, pt_payoutFreezes: null };
  for (const raw of [list, none]) { const page = pageOf(raw); besidePage(raw, page, 'prate', {}); besidePage(raw, page, 'vpay', { month: '2026-11' }); }
  assert.deepEqual([rates(list).rows.length, rates(none).rows.length, pay(none).rows.length], [13, 0, 0]);
});
test('the same as the page on 400 random orders and 150 random rates', { skip }, () => {
  let seed = 7; const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; }, any = <T>(l: T[]) => l[rnd(l.length)]!;
  const V = ['V1', 'V2', 'V3', 'V4', 'V9', 'V8'], S = ['Block print', 'digital print', 'Cutting', 'Stitching', 'Filling', 'Embroidery', '', 'Printer'], F = ['Cambric', 'Voil 92', 'voil 92"'], P = ['Vertical', 'Horizontal'], A = ['Quilt', 'Napkin', ''], B = ['Rectangular', 'Rectangle', 'AC'],
    Z = ['60x90', '90X60', '90 Round', '90', 'Queen'], C = ['', '', '1-4', '5+', '3', 'All', 'Gadd', '0', '2 to 6'], L = ['', '', 'Cotton', 'cotton', 'Surgical cotton'];
  const day = () => String(1 + rnd(30)).padStart(2, '0') + '/' + any(['11', '11', '11', '10']) + '/2026';
  const pt_printerRates: Raw = {}, pt_vendorOrders: Raw = {};
  for (let i = 0; i < 150; i++) pt_printerRates['p' + i] = { vendor: any(V), service: any(S), kind: any(['running', 'cut']), fabric: any(F), print: any(P), articleType: any(A), subtype: any(B), size: any(Z), colours: any(C), filler: any(L), weight: any(['', 1]),
    rate: any([10, '12.5', 14, 14, 'x', 7.1]), status: any(['Approved', 'Approved', undefined, 'Pending', 'rejected']), approvedBy: any(['', 'lead@example.test']) };
  for (let i = 0; i < 400; i++) (pt_vendorOrders[any(V)] ??= {})['o' + i] = { id: 'o' + i, orderType: any(['running', 'cut']), service: any(S.concat(['', '', ''])), status: any(['Placed', 'Placed', 'Cancelled']), filler: any(L),
    lines: Array.from({ length: 1 + rnd(3) }, () => ({ kind: any(['', '', 'running', 'custom']), sku: any(['TSKU1', 'tsku2', 'TSKU3', 'NOPE']), fabricType: any(F), color: any(['', 'red']), printDirection: any(P), articleType: any(A), articleSubtype: any(['', ...B]), size: any(['', ...Z]),
      colours: any([undefined, '', 3, '5', 0]), cancelled: rnd(9) === 0, filler: any(['', '', 'Cotton']),
      deliveries: Array.from({ length: rnd(4) }, () => ({ date: day(), qty: 5, ...(rnd(5) ? { ok: { qty: any([5, '4.1', 0, 7.3]), over: any([0, 2]), rej: any([0, '1']) } } : {}) })) })) };
  const raw = RAW({ pt_printerRates, pt_vendorOrders }), page = pageOf(raw); let seen = 0;
  for (const o of [{}, { status: 'Approved', q: 'v' }]) seen += besidePage(raw, page, 'prate', o);
  for (const o of [{}, { period: 1 }, { period: 2, q: 'quilt' }]) seen += besidePage(raw, page, 'vpay', { month: '2026-11', ...o });
  assert.ok(seen > 400, String(seen));
});

/* ---- the service ---- */
test('paging over the filtered rows, the tiles over all of them', async () => {
  const s = svc(RAW()), a: any = await s.query({ view: 'prate', offset: 2, limit: 3 }), b: any = await s.query({ view: 'vpay', month: '2026-11', offset: 11, limit: 600 });
  assert.deepEqual([a.ok, a.total, a.all, a.offset, a.rows.map((r: any) => r.key), a.summary.rates], [true, 13, 13, 2, ['r03', 'r04', 'r05'], 13]);
  assert.deepEqual([b.ok, b.total, b.rows.length, b.summary.lines, b.period, b.month], [true, 13, 2, 13, 3, '2026-11']);
});
test('what cannot be worked out is refused whole, never guessed; a failure never throws', async () => {
  const bad = async (raw: Raw, q: Raw, re: RegExp) => { const r: any = await svc(raw).query(q); assert.equal(r.ok, false); assert.match(r.error, re); assert.equal(r.rows, undefined); }, month = { view: 'vpay', month: '2026-11' };
  const half = (rows: unknown) => RAW({ pt_payoutFreezes: { 'Vendor|2026-11': { frozen: { 1: true }, periods: { 1: rows } } } });
  await bad(half({ oops: 1 }), month, /not a list/); await bad(half([{ key: 'k', vendorCode: 'V1', what: 'x', qty: 1, rate: 1, amount: 'abc' }]), month, /not a number/);
  await bad(RAW({ pt_printerRates: { a: { vendor: 'V1', rate: 'Infinity' } } }), { view: 'prate' }, /not a number/);
  await bad(RAW(), { view: 'nope' }, /view must be/);
  const read = async (cache: any) => (await new VendorPayService({ cache }).query({ view: 'prate' })) as any;
  assert.match((await read({ data: {}, complete: true, refresh: async () => ['pt_vendorOrders'] })).error, /could not be read.*pt_vendorOrders/); assert.match((await read({ data: {}, complete: false, refresh: async () => [] })).error, /incomplete/);
  assert.match((await read({ data: {}, complete: true, refresh: async () => { throw new Error('db down'); } })).error, /db down/);
});
