/* FINISHED GOODS, SEND TO FBA: THE AMZ ORDER BUTTON (17 Dec) — src/app/inventory/fg-amz-order.js on top of the real fba-list-link.js.
 *   node tests/fg-amz-order-test.js   (AMO_SRC=<file> to test another copy — a broken copy must fail it)
 * Made-up stand-ins for the rest of the app: the orders, the store's stock and share limits, the lists, the list maker (records what it
 * was asked) and Scan to pack (records which list it was opened on). */
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' - ' + extra : '')); } };
const R = f => fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'inventory', f), 'utf8').replace(/\r\n/g, '\n');
const SRC = R('fba-list-link.js') + '\n' + (process.env.AMO_SRC ? fs.readFileSync(process.env.AMO_SRC, 'utf8') : R('fg-amz-order.js'));
const copy = v => JSON.parse(JSON.stringify(v));
const tick = () => new Promise(r => setTimeout(r, 5));

const sku = (s, ordered, pending) => ({ sku: s, ordered, ready: 0, readyOrder: 0, sent: ordered - pending, pending });
const ORDERS = () => [
  { no: 'AMZ-1', mode: 'AIR', by: '20-12-2026', byIso: '2026-12-20', date: '2026-11-01', pending: 15, skus: [sku('A', 10, 10), sku('B', 5, 5)] },
  { no: 'AMZ-2', mode: 'SEA', by: '', byIso: '', date: '2026-11-02', pending: 4, skus: [sku('C', 4, 4)] },
  { no: 'AMZ-3', mode: '', by: '', byIso: '', date: '2026-11-03', pending: 2, skus: [sku('A', 2, 2)] },
  { no: 'AMZ-4', mode: 'AIR', by: '', byIso: '', date: '2026-11-04', pending: 5, skus: [sku('A', 3, 3), sku('M', 2, 2)] }];   // M is a CPC SKU
const ACCOUNT = { A: 'Ridhi FBA', B: 'Ridhi FBA', C: 'Ridhi FBA', M: 'CPC FBA' };

/** o: { stock: { SKU: pieces the store can give }, lists, orders, readFails, unread, may, refuse, openFails } */
function world(o = {}) {
  const els = {}, W = { made: [], opened: [], said: [], dialogs: [], msgs: [], n: 0, els, stock: Object.assign({ A: 50, B: 50, C: 50, M: 50 }, o.stock || {}), lists: copy(o.lists || {}) };
  W.orders = o.orders || ORDERS();
  const el = id => els[id] = els[id] || { id, value: '', textContent: '', innerHTML: '', className: '', disabled: false, onclick: null, onchange: null };
  const ctx = {
    console, setTimeout, nf: n => String(n), esc: s => String(s), $: el, obUC: s => String(s || '').trim().toUpperCase(),
    shpHoldKey: s => String(s || '').trim().toUpperCase(), fgiNum: v => Number(v) || 0,
    FBAO_LANE: { AIR: 'air', SEA: 'sea' }, FBL_ALLOTTING: ['open', 'packed', 'shipping'], FBLV_LANE_NAMES: { air: 'Air', sea: 'Sea', awd: 'AWD' },
    FBL_PATH: 'x', FBL_MOVED: 'MOVED', ME: { email: 'me@test' }, SOX: { rows: [1] }, FGI: { rows: [1] }, FBAO: { err: '' },
    fbaoOrders: () => W.orders, fbaoLoad: async () => { W.loads = (W.loads || 0) + 1; if (!o.readFails) ctx.SOX.rows = [1]; if (o.onLoad) o.onLoad(W); if (o.readFails) ctx.FBAO.err = 'offline'; },
    fblLists: () => W.lists, fblvReread: async () => o.unread || '', fblvMayList: () => o.may !== false,
    fgaBook: () => ({}), fgiOf: s => ({ current: W.stock[s] || 0 }), fgiFbaAcctFor: s => ACCOUNT[s] || '',
    fblvCap: (s, account, lane) => W.stock[s] || 0,   // what the store may give of the SKU to a list of this account and lane
    fgiNewId: p => p + '-N' + (++W.n), renderFgi: () => { W.redrawn = (W.redrawn || 0) + 1; },
    fblvSay: (line, text, bad) => W.said.push({ line, text, bad: !!bad }),
    fblMake: async v => { W.disabledDuring = W.button && W.button.disabled; W.made.push(copy(v)); if (o.refuse) return o.refuse; W.lists[v.id] = { account: v.account, lane: v.lane, status: 'open', orderNo: v.orderNo, lines: Object.fromEntries(v.lines.map(l => [l.sku, { sku: l.sku, qty: Number(l.qty), packed: 0 }])) }; return ''; },
    pkvOpenFbaList: async id => { if (o.openFails) throw new Error('camera'); W.opened.push(id); },
    ptOpenDialog: cfg => { W.dialogs.push(cfg); },
    ptDlgMsg: (t, bad) => W.msgs.push({ t, bad: !!bad }), ptDlgClose: () => { W.closed = (W.closed || 0) + 1; },
  };
  vm.createContext(ctx);
  vm.runInContext(SRC + '\n;this.__x = { amoCheck, amoSummary, amoOpen, amoMake, amoCheckNow, amoLabel };', ctx);
  W.x = ctx.__x; W.ctx = ctx;
  /** The card's rows: { no: { tone, pill, tip, button } } read from the markup the card drew. */
  W.rows = () => Object.fromEntries([...W.dialogs[W.dialogs.length - 1].html.matchAll(/<b>([^<]+)<\/b>.*?<span class="pill ([^"]*)"[^>]*title="([^"]*)">([^<]*)<\/span>(<button[^>]*data-amo-make="([^"]*)")?/g)]
    .map(m => [m[1], { tone: m[2], tip: m[3], pill: m[4], button: !!m[5] }]));
  /** Press Make packing list on a row, as a click on the card would. */
  W.press = async no => { W.button = { disabled: false, getAttribute: () => no }; els.ptDlgBody.onclick({ target: { closest: () => W.button } }); await tick(); await tick(); };
  W.check = no => W.x.amoCheckNow(W.orders.find(x => x.no === no), {});
  return W;
}

(async () => {
  console.log('== one order against the store ==');
  {
    const W = world({ stock: { B: 2 } });
    const c = W.check('AMZ-1');
    ok('SKUs the store cannot give in full are counted, with what is needed and what it can give', c.short.length === 1 && JSON.stringify(c.short[0]) === '{"sku":"B","need":5,"can":2}', JSON.stringify(c.short));
    ok('the order lists its whole remaining need, as the list would carry it', JSON.stringify(c.lines) === '[{"sku":"A","qty":10},{"sku":"B","qty":5}]');
    ok('lane and account come from the order and its SKUs', c.lane === 'air' && c.account === 'Ridhi FBA' && c.why === '');
    const s = W.x.amoSummary(c);
    ok('the pill says how many SKUs are not in store, red', s.pill === '1 SKU not in store' && s.tone === 'pill-out', s.pill);
    ok('stock exactly equal to the need counts as there', world({ stock: { B: 5 } }).check('AMZ-1').short.length === 0);
    ok('no stock at all: both SKUs are short, plural pill', world({ stock: { A: 0, B: 0 } }).x.amoSummary(world({ stock: { A: 0, B: 0 } }).check('AMZ-1')).pill === '2 SKUs not in store');
  }
  {
    const W = world(), c = W.check('AMZ-1'), s = W.x.amoSummary(c);
    ok('all SKUs there: green pill, and the sentence says what the button will do', c.short.length === 0 && s.tone === 'pill-ok' && s.pill === 'All 2 SKUs in store' && /15 pcs on one Air FBA list for AMZ-1/.test(s.say), s.say);
  }
  console.log('== when no list can be made ==');
  {
    const W = world();
    ok('an order with SKUs of both brands: refused in words (one list is one account)', /both Ridhi FBA and CPC FBA/.test(W.check('AMZ-4').why));
    ok('an order with no AIR or SEA mode: refused in words', /no AIR or SEA mode/.test(W.check('AMZ-3').why));
    const held = world({ lists: { X1: { account: 'Ridhi FBA', lane: 'sea', status: 'open', orderNo: 'AMZ-2', lines: { C: { sku: 'C', qty: 4 } } } } });
    ok('an order already fully on open lists has nothing to make, and says so', /already fully on FBA lists/.test(held.check('AMZ-2').why) && held.check('AMZ-2').lines.length === 0);
    const part = world({ lists: { X1: { account: 'Ridhi FBA', lane: 'air', status: 'open', orderNo: 'AMZ-1', lines: { A: { sku: 'A', qty: 6 } } } } });
    ok('pieces already on the order\'s other lists are not needed again', JSON.stringify(part.check('AMZ-1').lines) === '[{"sku":"A","qty":4},{"sku":"B","qty":5}]');
    ok('a shipped or cancelled list holds nothing', world({ lists: { X1: { status: 'shipped', orderNo: 'AMZ-1', lines: { A: { sku: 'A', qty: 10 } } } } }).check('AMZ-1').lines.length === 2);
  }
  console.log('== the card ==');
  {
    const W = world({ stock: { B: 2 } });
    await W.x.amoOpen();
    const d = W.dialogs[0], rows = W.rows();
    ok('one card, titled AMZ order, holding the list: no dropdown, no table', d && d.title === 'AMZ order' && !/<select|<table|<option/.test(d.html));
    ok('every running order is a row, in the page\'s order, with mode, SKUs and pieces', Object.keys(rows).join() === 'AMZ-1,AMZ-2,AMZ-3,AMZ-4' && /AIR · 2 SKU\(s\) · 15 pcs to send/.test(d.html));
    ok('a short order: red pill beside it saying how many SKUs are not in store, no button', rows['AMZ-1'].tone === 'pill-out' && rows['AMZ-1'].pill === '1 SKU not in store' && rows['AMZ-1'].button === false);
    ok('the pill\'s tooltip names the short SKU, what the order needs and what the store can give', /B: order needs 5, store can give 2/.test(rows['AMZ-1'].tip));
    ok('an order with everything in store: green pill and its Make packing list button', rows['AMZ-2'].tone === 'pill-ok' && rows['AMZ-2'].pill === 'All 1 SKU in store' && rows['AMZ-2'].button === true);
    ok('an order that cannot make a list: grey pill, no button, the reason in the tooltip', rows['AMZ-3'].button === false && /no AIR or SEA mode/.test(rows['AMZ-3'].tip) && rows['AMZ-4'].button === false && /both Ridhi/.test(rows['AMZ-4'].tip));
    ok('the card has no Save button of its own (a list, Close only)', !d.onSave);
  }
  {
    const E = world({ stock: { B: 5 } }); await E.x.amoOpen();
    ok('stock exactly equal to the need counts as in store', E.rows()['AMZ-1'].tone === 'pill-ok' && E.rows()['AMZ-1'].button === true);
    const H = world({ lists: { X1: { account: 'Ridhi FBA', lane: 'sea', status: 'open', orderNo: 'AMZ-2', lines: { C: { sku: 'C', qty: 4 } } } } }); await H.x.amoOpen();
    ok('an order already fully on an FBA list says so and has no button', H.rows()['AMZ-2'].pill === 'Already on an FBA list' && H.rows()['AMZ-2'].button === false);
    const M = world({ may: false }); await M.x.amoOpen();
    ok('a person who may not make FBA lists gets no card', M.dialogs.length === 0);
    const U = world({ unread: 'The FBA lists could not be read.' }); await U.x.amoOpen();
    ok('lists that could not be read: said, no card', U.dialogs.length === 0 && U.said[0].bad && /could not be read/.test(U.said[0].text));
    const F = world({ readFails: true, orders: [] }); F.ctx.SOX.rows = null; await F.x.amoOpen();
    ok('orders that could not be read: said in words, no card', F.dialogs.length === 0 && /could not be read/.test(F.said[0].text));
    const L = world(); L.ctx.SOX.rows = null; await L.x.amoOpen();
    ok('orders not yet read are read once, when the card opens', L.loads === 1 && L.dialogs.length === 1);
    const N = world({ orders: [] }); await N.x.amoOpen();
    ok('no running order: said, no card', N.dialogs.length === 0 && /No Amazon order is running/.test(N.said[0].text));
  }
  console.log('== a row\'s Make packing list button ==');
  {
    const W = world(); await W.x.amoOpen(); await W.press('AMZ-1');
    ok('it makes the order\'s list and opens Scan to pack on it, and the card closes', W.made.length === 1 && W.made[0].orderNo === 'AMZ-1' && W.opened.length === 1 && W.closed === 1);
    ok('the button is off while the list is being made (a double click makes nothing twice)', W.disabledDuring === true);
    const S = world(); await S.x.amoOpen(); S.stock.C = 0; await S.press('AMZ-2');
    ok('a SKU that fell short since the card opened: said on the card in red, nothing made, card stays open, button back on', S.made.length === 0 && S.msgs.length === 1 && S.msgs[0].bad && /not in the store in full now/.test(S.msgs[0].t) && S.button.disabled === false);
    const X = world({ refuse: 'The stock changed.' }); await X.x.amoOpen(); await X.press('AMZ-1');
    ok('the list maker\'s refusal is shown on the card as it is; Scan to pack does not open', X.msgs[0].t === 'The stock changed.' && X.opened.length === 0 && !X.closed);
    const P = world(); await P.x.amoOpen(); P.ctx.fblMake = async () => { throw new Error('offline'); }; await P.press('AMZ-1');
    ok('an error while making is said on the card, never lost', /The packing list was not made: offline/.test(P.msgs[0].t) && P.button.disabled === false);
  }
  console.log('== Make packing list ==');
  {
    const W = world(); await W.x.amoOpen(); const ids = {};
    const why = await W.x.amoMake('AMZ-1', ids);
    ok('it makes one list for the order with the full remaining need, its lane and account', why === '' && W.made.length === 1
      && JSON.stringify(W.made[0].lines) === '[{"sku":"A","qty":"10"},{"sku":"B","qty":"5"}]' && W.made[0].orderNo === 'AMZ-1' && W.made[0].lane === 'air' && W.made[0].account === 'Ridhi FBA', JSON.stringify(W.made));
    await tick();
    ok('then Scan to pack opens on that very list', W.opened.length === 1 && W.opened[0] === W.made[0].id);
    ok('the page behind is redrawn and says what was made', W.redrawn === 1 && /FBA list made for AMZ-1: 2 SKU\(s\), 15 pcs/.test(W.said[W.said.length - 1].text));
    const again = await W.x.amoMake('AMZ-1', ids);
    ok('a second press in the same window makes nothing twice and opens the same list again', again === '' && W.made.length === 1 && (await tick(), W.opened.length === 2 && W.opened[1] === W.made[0].id), JSON.stringify(W.opened));
    ok('another order gets its own list id', (await W.x.amoMake('AMZ-2', ids)) === '' && W.made[1].id !== W.made[0].id && W.made[1].lane === 'sea');
  }
  {
    const W = world({ stock: { B: 2 } });
    const why = await W.x.amoMake('AMZ-1', {});
    ok('a SKU short at the moment of the press: refused naming it, nothing made, Scan to pack not opened', /1 SKU\(s\) of AMZ-1 are not in the store in full now \(B\)/.test(why) && W.made.length === 0 && W.opened.length === 0, why);
    ok('an order with no lane / both brands: refused, nothing made', /both Ridhi/.test(await W.x.amoMake('AMZ-4', {})) && /no AIR or SEA mode/.test(await W.x.amoMake('AMZ-3', {})) && W.made.length === 0);
  }
  {
    const W = world();
    W.orders = W.orders.filter(x => x.no !== 'AMZ-1');
    ok('an order completed since the window opened: refused in words', /AMZ-1 has nothing left to send/.test(await W.x.amoMake('AMZ-1', {})) && W.made.length === 0);
    const G = world({ onLoad: w => { w.orders = w.orders.filter(x => x.no !== 'AMZ-1'); } });
    ok('the orders are read again at the press: one completed meanwhile is refused', /AMZ-1 has nothing left to send/.test(await G.x.amoMake('AMZ-1', {})) && G.made.length === 0 && G.loads === 1);
    const N = world({ readFails: true }); N.ctx.FBAO.err = 'offline';
    ok('orders that cannot be read at the press: refused, nothing made', /could not be read/.test(await N.x.amoMake('AMZ-1', {})) && N.made.length === 0);
    const U = world({ unread: 'Reading the lists failed.' });
    ok('lists that cannot be read at the press: refused, nothing made', (await U.x.amoMake('AMZ-1', {})) === 'Reading the lists failed.' && U.made.length === 0);
    const X = world({ refuse: 'The stock changed.' });
    ok('the list maker\'s own refusal is shown as it is, and Scan to pack does not open', (await X.x.amoMake('AMZ-1', {})) === 'The stock changed.' && (await tick(), X.opened.length === 0));
    const O = world({ openFails: true }); await O.x.amoMake('AMZ-1', {}); await tick();
    ok('a list made but Scan to pack failing to open is said, not lost', O.made.length === 1 && O.said.some(s => s.bad && /list is made, but Scan to pack did not open/.test(s.text)));
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
