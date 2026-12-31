/* SALES ORDERS BY DELIVERY DATE, AND THE NUMBER MADE FROM IT (Ravi, 31 Dec 2026).
 *   node tests/so-delivery-test.js
 * The number: CHANNEL-MMDDYYYY-NN(-AIR|-SEA) from the delivery date, for new orders only — an order that has a number keeps it.
 * The list: Late, Due in 15 days, Later, No delivery date, All made; the real date on every row. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', 'src', 'app', f), 'utf8').replace(/\r\n/g, '\n');
const RAISE = read('orders/raise-sales-order.js'), LIST = read('orders/sales-orders.js');
let pass = 0, fail = 0;
const ok = (n, c, d) => { if (c) { pass++; console.log('  PASS ' + n); } else { fail++; console.log('  FAIL ' + n + (d ? ' — ' + d : '')); } };
const els = {}, writes = [], db = {};
const $ = id => (els[id] = els[id] || { id, value: '', innerHTML: '', textContent: '', className: '', title: '', style: {}, attrs: {}, on: {},
  classList: { add() {}, remove() {}, toggle() {} }, addEventListener(t, f) { (this.on[t] = this.on[t] || []).push(f); }, fire(t, e) { (this.on[t] || []).forEach(f => f(e)); } });
const box = { $, console: { info() {}, warn() {}, log() {}, error() {} }, document: { querySelectorAll: () => [], addEventListener() {} }, WeakMap, Date, Math, JSON, setTimeout,
  esc: s => String(s == null ? '' : s), nf: n => Number(n).toLocaleString('en-US'), obUC: s => String(s == null ? '' : s).trim().toUpperCase(), csvCell: String, ptIsoDate: s => s,
  apxOn: () => true, ME: { admin: true, email: 'a@x.test', tabs: ['so'] }, dToday: () => '2026-12-31', confirm: () => true,
  PT: { cut: [], base: [] }, PTG: { ob: [], mdb: [{ sku: 'A-1' }, { sku: 'B-2' }], masters: {} }, ordLines: () => box.LINES || [], ptEmpty() {}, ptDebounce() {},
  ptRangeOf: () => ['', ''], ptInRange: () => true, ptStamp: () => '11:58', soCanEditX: 1, spIsVendor: () => false, ptDateErr: () => '', ptNumErr: () => '', ptNumBig: () => '',
  ptGet: async k => db[k] || null, ptPatch: async p => { writes.push(p); }, odrBadge() {}, ptOpenDialog: c => { box.DLG = c; }, flowBackCard: () => '', mdbOf: () => null, ptImgOf: () => '', ptDlgMsg() {} };
vm.createContext(box);
vm.runInContext(LIST + '\n' + RAISE + '\nfunction __so(v) { SOX = Object.assign({ busy: false, err: "", at: "11:58", shown: [] }, v); } function __form(v) { SOF = v; }'
  + '\nthis.__api = { soGenId, soNumDate, soNumberFor, soFormSave, soIdPreview, soFormOpen, renderSox, soDue, soDates, set: __so, form: __form, rows: () => SOX.rows, shown: () => SOX.shown };', box);
const T = box.__api;
const line = (sku, d, qty) => ({ sku, qty: qty || 5, deliveryDate: d || '', orderTypeKey: 'regular', priority: '' });
const fill = (o) => { $('sof_channel').value = o.ch; $('sof_date').value = '2026-12-31'; $('sof_type').value = 'regular'; $('sof_mode').value = o.mode || ''; $('sof_delivery').value = o.del || ''; $('sof_legacy').value = ''; $('sof_smonth').value = '';
  T.form({ id: o.id || null, page: 0, lines: o.lines || [line('A-1')] }); };
const save = async o => { writes.length = 0; fill(o); return T.soFormSave(!!o.place); };

(async () => {
  console.log('== the number ==');
  T.set({ rows: [] });
  ok('Ravi\'s own example: 20 Feb 2027 by SEA', T.soGenId('AMZ', '2027-02-20', '', 'SEA') === 'AMZ-02202027-01-SEA', T.soGenId('AMZ', '2027-02-20', '', 'SEA'));
  ok('saved: made from the delivery date, not the order date', await save({ ch: 'AMZ', mode: 'SEA', del: '2027-02-20' }) === '' && T.rows()[0]._id === 'AMZ-02202027-01-SEA' && T.rows()[0].numBy === 'delivery', JSON.stringify(T.rows().map(o => o._id)));
  ok('the next one for that date is 02, whatever the mode', await save({ ch: 'AMZ', mode: 'AIR', del: '2027-02-20' }) === '' && !!T.rows().find(o => o._id === 'AMZ-02202027-02-AIR'));
  ok('every channel has it', await save({ ch: 'B2B', del: '2027-03-09' }) === '' && !!T.rows().find(o => o._id === 'B2B-03092027-01'), JSON.stringify(T.rows().map(o => o._id)));
  ok('dates on the lines: the earliest', await save({ ch: 'SPY', lines: [line('A-1', '2027-04-10'), line('B-2', '2027-04-02')] }) === '' && !!T.rows().find(o => o._id === 'SPY-04022027-01'));
  ok('a line with no date takes the order\'s', T.soNumDate([line('A-1', '2027-04-10'), line('B-2')], '2027-03-01') === '2027-03-01');
  ok('an empty line has no say', T.soNumDate([line('A-1', '2027-04-10'), line('')], '2027-03-01') === '2027-04-10');
  ok('no delivery date anywhere: says so, writes nothing', /delivery date/.test(await save({ ch: 'SPY' })) && writes.length === 0);
  db['pt_salesOrders/SPY-05012027-01'] = { status: 'draft' };
  ok('a number somebody else has just taken is stepped past', await save({ ch: 'SPY', del: '2027-05-01' }) === '' && !!T.rows().find(o => o._id === 'SPY-05012027-02' && o.lines));

  console.log('== an order that has a number ==');
  const old = (id, x) => Object.assign({ _id: id, channel: id.split('-')[0], status: 'draft', orderDate: '2026-12-08', lines: [line('A-1', '2027-01-15')] }, x);
  T.set({ rows: [old('B2B-08122026-01', { status: 'returned' }), old('AMZ-28122026-05-SEA', { shipMode: 'SEA' })] });
  ok('an old number stays when its delivery date is changed', await save({ ch: 'B2B', id: 'B2B-08122026-01', lines: [line('A-1', '2027-02-02')] }) === '' && !!T.rows().find(o => o._id === 'B2B-08122026-01' && !o.numBy));
  ok('…and when the order has no delivery date', await save({ ch: 'B2B', id: 'B2B-08122026-01' }) === '' && T.rows().length === 2);
  ok('AIR for SEA on a draft: a new number, the new way', await save({ ch: 'AMZ', mode: 'AIR', id: 'AMZ-28122026-05-SEA', del: '2027-02-20' }) === '' && !!T.rows().find(o => o._id === 'AMZ-02202027-01-AIR') && writes[0]['pt_salesOrders/AMZ-28122026-05-SEA'] === null);
  ok('a new-style draft follows its delivery date', await save({ ch: 'AMZ', mode: 'AIR', id: 'AMZ-02202027-01-AIR', del: '2027-03-05' }) === '' && !!T.rows().find(o => o._id === 'AMZ-03052027-01-AIR') && !T.rows().find(o => o._id === 'AMZ-02202027-01-AIR'));
  ok('…saved again unchanged, it keeps the number', await save({ ch: 'AMZ', mode: 'AIR', id: 'AMZ-03052027-01-AIR', del: '2027-03-05' }) === '' && T.rows().filter(o => /AMZ/.test(o._id)).length === 1);
  box.PTG.ob = [{ orderNo: 'AMZ-03052027-01-AIR', sku: 'A-1', qty: 5 }];
  ok('on the order book: another delivery date saves, the number stays', await save({ ch: 'AMZ', mode: 'AIR', id: 'AMZ-03052027-01-AIR', del: '2027-03-20' }) === '' && !!T.rows().find(o => o._id === 'AMZ-03052027-01-AIR' && o.deliveryDate === '2027-03-20'));
  ok('…another mode is refused', /already on the order book/.test(await save({ ch: 'AMZ', mode: 'SEA', id: 'AMZ-03052027-01-AIR', del: '2027-03-20' })));
  box.PTG.ob = []; T.rows()[1].status = 'submitted';
  ok('placed: the number never moves', await save({ ch: 'AMZ', mode: 'SEA', id: 'AMZ-03052027-01-AIR', del: '2027-06-01' }) === '' && !!T.rows().find(o => o._id === 'AMZ-03052027-01-AIR'));

  console.log('== the chip on the form ==');
  const chip = o => { fill(o); T.soIdPreview(); return $('sof_id').textContent; };
  T.set({ rows: [] });
  ok('shows the number as it will be saved', chip({ ch: 'AMZ', mode: 'SEA', del: '2027-02-20' }) === 'AMZ-02202027-01-SEA');
  ok('asks for AIR or SEA, then for the date', /AIR or SEA/.test(chip({ ch: 'AMZ' })) && /delivery date/.test(chip({ ch: 'AMZ', mode: 'AIR' })));

  console.log('== the list ==');
  const O = (id, d, x) => Object.assign({ _id: id, channel: id.split('-')[0] === 'SHP' ? 'SPY' : id.split('-')[0], status: 'approved', orderDate: '2026-12-01', lines: [line('A-1', d, 10)] }, x);
  T.set({ rows: [O('AMZ-LATER-SEA', '2027-02-20', { saleMonth: '2027-05' }), O('AMZ-LATE-SEA', '2026-12-30'), O('AMZ-TODAY-AIR', '2026-12-31'), O('AMZ-15-SEA', '2027-01-15'), O('AMZ-16-SEA', '2027-01-16'),
    O('AMZ-MADE-SEA', '2026-12-16'), O('SHP-1', ''), O('B2B-WAIT', '2027-03-01', { status: 'submitted' }), O('B2B-TWO', '', { deliveryMode: 'partial', lines: [line('A-1', '2027-03-04'), line('B-2', '2027-02-03')] })] });
  box.LINES = [{ orderNo: 'AMZ-MADE-SEA', sku: 'A-1', pressed: 10 }];
  T.renderSox(); let h = $('sxTable').innerHTML;
  ok('the groups, most urgent first', T.shown().map(x => x.due.group).join() === 'late,soon,soon,later,later,later,later,none,made' && [...h.matchAll(/<tr class="sx-g (\w+)"/g)].map(m => m[1]).join() === 'late,soon,later,none,made', T.shown().map(x => x.o._id + ':' + x.due.group).join());
  ok('inside a group, by delivery date', T.shown().slice(3, 7).map(x => x.o._id).join() === 'AMZ-16-SEA,B2B-TWO,AMZ-LATER-SEA,B2B-WAIT', T.shown().map(x => x.o._id).join());
  ok('the real date and the days, never "per line"', /20 Feb 2027/.test(h) && /51 days left/.test(h) && /1 day late/.test(h) && />today</.test(h) && !/per line/.test(h));
  ok('two dates on one order: the first, and the last named', /3 Feb 2027<small class="muted">to 4 Mar 2027/.test(h));
  ok('an order with no date is not late', T.shown().find(x => x.o._id === 'SHP-1').due.group === 'none');
  ok('made: 100% and not late', /made<\/b>/.test(h) && /width:100%/.test(h));
  ok('waiting for approval: says so and offers Review', /Awaiting approval/.test(h) && /data-so-review="B2B-WAIT"/.test(h));
  const press = (id, attr, v) => $(id).fire('click', { target: { closest: s => (s === '[' + attr + ']' ? { getAttribute: () => v } : null) } });
  press('sxChips', 'data-sx-chip', 'late'); ok('Late chip: only the late one', T.shown().map(x => x.o._id).join() === 'AMZ-LATE-SEA' && /data-sx-chip="late" class="bad on"/.test($('sxChips').innerHTML), $('sxChips').innerHTML);
  press('sxChips', 'data-sx-chip', 'soon'); ok('Due in 15 days: today up to the 15th day', T.shown().map(x => x.o._id).join() === 'AMZ-TODAY-AIR,AMZ-15-SEA');
  press('sxChips', 'data-sx-chip', 'all'); ok('All brings every order back', T.shown().length === 9);
  press('sxTabs', 'data-sx-chan', 'B2B'); ok('a channel tab: only its orders, with Raised by', T.shown().length === 2 && /Raised by/.test($('sxTable').innerHTML) && /data-sx-chan="B2B" class="on"/.test($('sxTabs').innerHTML));
  press('sxChips', 'data-sx-chip', 'submitted'); ok('Awaiting approval chip', T.shown().map(x => x.o._id).join() === 'B2B-WAIT');
  $('sxClear').onclick(); ok('Clear lets go of all of it', T.shown().length === 9 && $('sxChan').value === '' && $('sxStatus').value === '');
  $('sxQ').value = 'nothing-like-it'; T.renderSox(); ok('nothing found says so', /No order matches/.test($('sxTable').innerHTML));
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  FAIL crashed: ' + (e.stack || e)); process.exit(1); });
