/* FBA LISTS: LINK A LIST TO AN AMAZON ORDER (17 Dec) — every rule and edge case of fba-list-link.js.
 *   node tests/fba-list-link-test.js
 * The file runs on its own with made-up stand-ins for the rest of the app: the orders, the lists node (with the same compare-and-set
 * the app uses) and the list maker, which records what it was asked and keeps the list like the real one does. */
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' - ' + extra : '')); } };
const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'inventory', 'fba-list-link.js'), 'utf8').replace(/\r\n/g, '\n');
const copy = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

const sku = (s, ordered, pending) => ({ sku: s, ordered, ready: ordered, readyOrder: 0, sent: ordered - pending, pending });
const ORDERS = () => [
  { no: 'AMZ-1', mode: 'AIR', by: '20-12-2026', byIso: '2026-12-20', date: '2026-11-01', skus: [sku('A', 10, 10), sku('B', 5, 5)] },
  { no: 'AMZ-2', mode: 'SEA', by: '10-01-2027', byIso: '2027-01-10', date: '2026-11-02', skus: [sku('C', 4, 4), sku('A', 6, 6)] },
  { no: 'AMZ-3', mode: 'AIR', by: '10-12-2026', byIso: '2026-12-10', date: '2026-11-03', skus: [sku('A', 3, 3)] },
  { no: 'AMZ-4', mode: '', by: '', byIso: '', date: '2026-11-04', skus: [sku('A', 2, 2)] }];
const line = (s, qty, packed) => ({ sku: s, qty, packed: packed || 0 });
const list = (over, lines) => Object.assign({ account: 'Ridhi FBA', store: 'SP', lane: 'air', status: 'open', by: 'team@test', at: '2026-12-17T00:00:00Z',
  lines: lines || { A: line('A', 4) } }, over);

/** A world: the lists node, the orders, the user. o: { orders, lists, blocked, refuse (cas), ordersGone, makeFails: [n] }. */
function world(o = {}) {
  const W = { db: { lists: copy(o.lists || {}) }, made: [], casCalls: 0, loads: 0 };
  W.orders = o.orders || ORDERS();
  const ctx = {
    console, nf: n => String(n), esc: s => String(s), $: () => null,
    obUC: s => String(s || '').trim().toUpperCase(), shpHoldKey: s => String(s || '').trim().toUpperCase(), fgiNum: v => Number(v) || 0,
    FBAO_LANE: { AIR: 'air', SEA: 'sea' }, FBL_ALLOTTING: ['open', 'packed', 'shipping'], FBLV_LANE_NAMES: { air: 'Air', sea: 'Sea', awd: 'AWD' },
    FBL_PATH: 'pt_fgiSettings/_fbaLists', FBL_MOVED: 'MOVED', ME: { email: 'me@test' },
    SOX: { rows: [1] }, FGI: { rows: [1], set: {} }, FBAO: { err: '', busy: false },
    fbaoOrders: () => W.orders,
    fbaoLoad: async () => { W.loads++; if (o.readFails) ctx.FBAO.err = 'offline'; if (o.after) o.after(W); },
    fblBlocked: () => o.blocked || '', fblLists: () => W.db.lists, fblKeepAll: l => { W.db.lists = copy(l); },
    fblvReread: async () => o.unread || '',
    ptGetFresh: async p => copy(W.db.lists),
    ptCas: async (p, expect, next) => { W.casCalls++; if (o.refuse) return 'changed'; if (o.before) { const b = o.before; o.before = null; b(W); }
      if (JSON.stringify(W.db.lists) !== JSON.stringify(expect)) return 'changed'; W.db.lists = copy(next); return ''; },
    fgiNewId: p => p + '-N' + (++W.n), ptOpenDialog: () => {},
    fblMake: async v => { W.made.push(copy(v)); if ((o.makeFails || []).includes(W.made.length)) return 'The stock changed.';
      if (!W.db.lists[v.id]) W.db.lists[v.id] = list({ lane: v.lane, orderNo: v.orderNo || undefined }, Object.fromEntries(v.lines.map(l => [l.sku, line(l.sku, l.qty)])));
      return ''; },
  };
  W.n = 0; W.ctx = ctx;
  vm.createContext(ctx);
  vm.runInContext(SRC + '\n;this.__x = { fllPlan, fllPlanText, fllLink, fllMake, fllSaid, fllCandidates, fllRoom, fllSplitWhy, fllOptionsHtml, FLL_AUTO, FLL_LATE, FLL_NO_ORDERS };', ctx);
  W.x = ctx.__x;
  W.plan = (lines, lane, pick, lists, ignore) => W.x.fllPlan(lines, lane, pick, W.orders, lists || W.db.lists, ignore);
  return W;
}
const L = (...a) => a.map(([s, q]) => ({ sku: s, qty: q }));
const total = lists => Object.values(lists).reduce((n, l) => n + Object.values(l.lines).reduce((m, x) => m + x.qty, 0), 0);

(async () => {
  console.log('== the plan: where each piece goes ==');
  {
    const W = world();
    ok('no order picked: one list, no order, as it always was', JSON.stringify(W.plan(L(['A', 4]), 'air', '').groups) === '[{"orderNo":"","lines":[{"sku":"A","qty":4}]}]');
    ok('one order that needs it all: one list for that order', JSON.stringify(W.plan(L(['A', 4], ['B', 2]), 'air', 'AMZ-1').groups) === '[{"orderNo":"AMZ-1","lines":[{"sku":"A","qty":4},{"sku":"B","qty":2}]}]');
    const over = W.plan(L(['A', 15]), 'air', 'AMZ-1');
    ok('more than the order needs: it takes only its pending, the rest is a second list with no order',
      over.groups.length === 2 && over.groups[0].orderNo === 'AMZ-1' && over.groups[0].lines[0].qty === 10 && over.groups[1].orderNo === '' && over.groups[1].lines[0].qty === 5 && /can take only 10 of the 15 A/.test(over.notes.join(' ')), JSON.stringify(over));
    const miss = W.plan(L(['A', 4], ['C', 2]), 'air', 'AMZ-1');
    ok('a SKU the order does not have: it is named and goes on the no-order list', miss.groups.length === 2 && miss.groups[1].lines[0].sku === 'C' && /C is not on AMZ-1/.test(miss.notes.join(' ')));
    ok('nothing of the list fits the order: refused, naming why', /None of these pieces can go on AMZ-1/.test(W.plan(L(['C', 2]), 'air', 'AMZ-1').err || ''));
    ok('a SEA order is refused for an Air list, in words', /AMZ-2 is a SEA order — a Air list cannot be linked/.test(W.plan(L(['A', 2]), 'air', 'AMZ-2').err || ''));
    ok('an AIR order is refused for an AWD list', /AIR order/.test(W.plan(L(['A', 2]), 'awd', 'AMZ-1').err || ''));
    ok('an order with no mode set takes either lane', !!W.plan(L(['A', 2]), 'sea', 'AMZ-4').groups && !!W.plan(L(['A', 2]), 'air', 'AMZ-4').groups);
    ok('an order that is complete or gone is refused', /AMZ-9 has nothing left to send/.test(W.plan(L(['A', 2]), 'air', 'AMZ-9').err || ''));
    ok('orders not read: refused with why, not guessed', /could not be read/.test(W.x.fllPlan(L(['A', 2]), 'air', 'AMZ-1', null, {}).err || ''));
    ok('no pieces: refused', /at least one SKU/.test(W.plan([], 'air', 'AMZ-1').err || '') && /at least one SKU/.test(W.plan(L(['A', 0]), 'air', '').err || ''));
    ok('the same SKU typed twice is added together', W.plan(L(['A', 3], ['a', 2]), 'air', 'AMZ-1').groups[0].lines[0].qty === 5);
  }
  console.log('== the plan: orders that already hold pieces ==');
  {
    const held = { X1: list({ orderNo: 'AMZ-1' }, { A: line('A', 8) }) };
    const W = world({ lists: held });
    const p = W.plan(L(['A', 5]), 'air', 'AMZ-1');
    ok('the order\'s other lists count: 10 pending − 8 held = 2 more, the rest has no order', p.groups[0].lines[0].qty === 2 && p.groups[1].lines[0].qty === 3);
    ok('…but not the list being linked itself', W.plan(L(['A', 5]), 'air', 'AMZ-1', held, new Set(['X1'])).groups.length === 1);
    const done = { X1: list({ orderNo: 'AMZ-1', status: 'shipped' }, { A: line('A', 8) }) };
    ok('a shipped list holds nothing (its pieces are counted as sent)', W.plan(L(['A', 5]), 'air', 'AMZ-1', done).groups.length === 1);
    ok('a list with another order does not count', W.plan(L(['A', 5]), 'air', 'AMZ-1', { X1: list({ orderNo: 'AMZ-3' }, { A: line('A', 8) }) }).groups.length === 1);
    ok('an order whose pieces are all on lists can take no more', /needs no more A/.test(W.plan(L(['A', 5]), 'air', 'AMZ-1', { X1: list({ orderNo: 'AMZ-1' }, { A: line('A', 10) }) }).err || ''));
  }
  console.log('== the plan: split by order ==');
  {
    const W = world();
    const a = W.plan(L(['A', 12]), 'air', W.x.FLL_AUTO);
    ok('the oldest Deliver by first: AMZ-3 (10 Dec) takes 3, then AMZ-1 (20 Dec) takes the other 9; the SEA order is left alone',
      JSON.stringify(a.groups.map(g => [g.orderNo, g.lines[0].qty])) === '[["AMZ-3",3],["AMZ-1",9]]', JSON.stringify(a.groups));
    const b = W.plan(L(['A', 20]), 'air', W.x.FLL_AUTO);
    ok('what no order needs goes on a list with no order', JSON.stringify(b.groups.map(g => [g.orderNo, g.lines[0].qty])) === '[["AMZ-3",3],["AMZ-1",10],["AMZ-4",2],["",5]]', JSON.stringify(b.groups));   // AMZ-4 has no mode set: it takes either lane, and has no Deliver by, so it comes last
    ok('a Sea list is split only among SEA orders', JSON.stringify(W.plan(L(['A', 4]), 'sea', W.x.FLL_AUTO).groups.map(g => g.orderNo)) === '["AMZ-4","AMZ-2"]' || JSON.stringify(W.plan(L(['A', 4]), 'sea', W.x.FLL_AUTO).groups.map(g => g.orderNo)) === '["AMZ-2"]');
    ok('no order needs the SKU: one list with no order, said', JSON.stringify(W.plan(L(['Z', 4]), 'air', W.x.FLL_AUTO).groups.map(g => g.orderNo)) === '[""]');
    ok('the plan is said in words before saving', /2 lists will be made: 3 pcs → AMZ-3 · 9 pcs → AMZ-1/.test(W.x.fllPlanText(a)), W.x.fllPlanText(a));
  }
  console.log('== the pick: which orders are offered ==');
  {
    const W = world();
    const c = W.x.fllCandidates(['A', 'B'], 'air', W.orders, {});
    ok('only orders of the lane with one of the SKUs, the best match first', c.map(x => x.order.no).join() === 'AMZ-1,AMZ-3,AMZ-4' && c[0].matched === 2, c.map(x => x.order.no).join());
    ok('the options start with "no order", and offer Split by order only when asked', /value=""[^>]*>No Amazon order \(Auto\)/.test(W.x.fllOptionsHtml(['A'], 'air', W.orders, {}, null, '', true)) && /__auto__/.test(W.x.fllOptionsHtml(['A'], 'air', W.orders, {}, null, '', true)) && !/__auto__/.test(W.x.fllOptionsHtml(['A'], 'air', W.orders, {}, null, '', false)));
  }
  console.log('== linking a list already made ==');
  {
    const W = world({ lists: { L1: list({}, { A: line('A', 3) }) } });   // 3 pieces: every order below needs at least 3 of A, so nothing is split
    ok('links in place: the order number, who and when — the pieces and status are as they were', (await W.x.fllLink('L1', 'amz-1')) === ''
      && W.db.lists.L1.orderNo === 'AMZ-1' && W.db.lists.L1.linkedBy === 'me@test' && !!W.db.lists.L1.linkedAt && W.db.lists.L1.lines.A.qty === 3 &&W.db.lists.L1.status === 'open' && Object.keys(W.db.lists).length === 1);
    ok('the orders were read again at the moment of saving', W.loads === 1);
    const before = JSON.stringify(W.db.lists);
    ok('the same order again changes nothing', (await W.x.fllLink('L1', 'AMZ-1')) === '' && JSON.stringify(W.db.lists) === before);
    ok('another order replaces it, remembering the one before', (await W.x.fllLink('L1', 'AMZ-3')) === '' && W.db.lists.L1.orderNo === 'AMZ-3' && W.db.lists.L1.linkedFrom === 'AMZ-1');
    ok('taking the order off puts the list back as a list with no order', (await W.x.fllLink('L1', '')) === '' && W.db.lists.L1.orderNo === undefined && W.db.lists.L1.lines.A.qty === 3);
  }
  {
    const W = world({ lists: { L1: list({ status: 'shipping' }) } });
    ok('a list that is being shipped keeps its order — refused', (await W.x.fllLink('L1', 'AMZ-1')) === W.x.FLL_LATE && !W.db.lists.L1.orderNo);
    ok('a list that is gone is said', /gone/.test(await W.x.fllLink('NOPE', 'AMZ-1')));
    const P = world({ lists: { L1: list({ status: 'packed' }, { A: line('A', 4, 4) }) } });
    ok('a packed list can be linked; its packing stays', (await P.x.fllLink('L1', 'AMZ-1')) === '' && P.db.lists.L1.status === 'packed' && P.db.lists.L1.lines.A.packed === 4);
  }
  {
    const W = world({ lists: { L1: list({}, { A: line('A', 15) }) } });
    ok('more than the order needs, nothing packed: the list is split in two (10 for the order, 5 with none); no piece is lost',
      (await W.x.fllLink('L1', 'AMZ-1')) === '' && W.db.lists.L1.orderNo === 'AMZ-1' && W.db.lists.L1.lines.A.qty === 10 && total(W.db.lists) === 15 && Object.keys(W.db.lists).length === 2
      && Object.entries(W.db.lists).some(([id, l]) => id !== 'L1' && !l.orderNo && l.lines.A.qty === 5 && l.splitFrom === 'L1' && l.status === 'open'), JSON.stringify(W.db.lists));
  }
  for (const [name, rec] of [['scans on it', list({ status: 'packed' }, { A: line('A', 15, 3) })], ['boxes on it', list({ box: { boxes: [{ n: 1 }] } }, { A: line('A', 15) })],
    ['a packing document', list({ packId: 'PK-L1' }, { A: line('A', 15) })], ['an admin release used', list({ released: { R1: 3 } }, { A: line('A', 15) })]]) {
    const W = world({ lists: { L1: rec } }), before = JSON.stringify(W.db.lists);
    const why = await W.x.fllLink('L1', 'AMZ-1');
    ok(`over the order's need with ${name}: refused (it cannot be split), nothing saved`, /cannot be divided|cannot be split/.test(why) && JSON.stringify(W.db.lists) === before, why);
  }
  {
    const W = world({ lists: { L1: list({}, { A: line('A', 4) }) } });
    ok('a lane that does not match is refused when linking too', /SEA order/.test(await W.x.fllLink('L1', 'AMZ-2')) && !W.db.lists.L1.orderNo);
    ok('a SKU the order does not have: no piece of it fits, so refused', /None of these pieces/.test(await world({ lists: { L1: list({}, { Z: line('Z', 2) }) } }).x.fllLink('L1', 'AMZ-1')));
    const G = world({ lists: { L1: list({}) }, after: w => { w.orders = w.orders.filter(o => o.no !== 'AMZ-1'); } });
    ok('the order completed while the box was open: refused at the moment of saving', /AMZ-1 has nothing left to send/.test(await G.x.fllLink('L1', 'AMZ-1')) && !G.db.lists.L1.orderNo);
    const R = world({ lists: { L1: list({}) }, readFails: true }), why = await R.x.fllLink('L1', 'AMZ-1');
    ok('orders that cannot be read: refused, in words', why === R.x.FLL_NO_ORDERS && !R.db.lists.L1.orderNo);
    ok('…but taking an order off needs no orders read', (await world({ lists: { L1: list({ orderNo: 'AMZ-1' }) }, readFails: true }).x.fllLink('L1', '')) === '');
    const C = world({ lists: { L1: list({}) }, before: w => { w.db.lists.L1 = list({ status: 'shipping' }); } });
    ok('somebody changed the list at the same time: the second is told to refresh, nothing overwritten', (await C.x.fllLink('L1', 'AMZ-1')) === 'MOVED' && C.db.lists.L1.status === 'shipping' && !C.db.lists.L1.orderNo);
    const T = world({ lists: { L1: list({ orderNo: 'AMZ-1', box: { boxes: [{ n: 1 }] } }) } });
    ok('the order of a list whose boxes are saved on it cannot be taken off', /boxes are saved on its Amazon order/.test(await T.x.fllLink('L1', '')) && T.db.lists.L1.orderNo === 'AMZ-1');
    const B = world({ lists: { L1: list({}) }, blocked: 'Only the FBA team can do this.' });
    ok('someone without the FBA right is refused', (await B.x.fllLink('L1', 'AMZ-1')) === 'Only the FBA team can do this.' && B.casCalls === 0);
    const U = world({ lists: { L1: list({}) } }); U.ctx.ptGetFresh = async () => { throw new Error('no signal'); };
    ok('a read that fails says so and saves nothing', /not linked: no signal/.test(await U.x.fllLink('L1', 'AMZ-1')));
    const H = world({ lists: { L1: list({}, { A: line('A', 8) }), L2: list({ orderNo: 'AMZ-1' }, { A: line('A', 5) }) } });
    ok('pieces the order\'s other lists hold are counted: 10 − 5 = 5 more, the other 3 are split off', (await H.x.fllLink('L1', 'AMZ-1')) === '' && H.db.lists.L1.lines.A.qty === 5 && total(H.db.lists) === 13);
  }
  console.log('== making a list with the pick ==');
  {
    const W = world({ lists: {} });
    ok('an order that needs it all: one list, carrying the order', (await W.x.fllMake('F1', 'Ridhi FBA', 'air', L(['A', 4]), 'AMZ-1')) === '' && W.made.length === 1 && W.made[0].orderNo === 'AMZ-1' && W.made[0].lines[0].qty === 4);
    ok('and says so', /made: 4 pcs for AMZ-1/.test(W.x.fllSaid('F1')), W.x.fllSaid('F1'));
    const S = world({ lists: {} });
    ok('more than the order needs: two lists, one for the order and one with none', (await S.x.fllMake('F2', 'Ridhi FBA', 'air', L(['A', 15]), 'AMZ-1')) === ''
      && S.made.length === 2 && S.made[0].orderNo === 'AMZ-1' && S.made[0].lines[0].qty === 10 && S.made[1].orderNo === '' && S.made[1].lines[0].qty === 5 && S.made[0].id !== S.made[1].id, JSON.stringify(S.made));
    ok('…and the words say both', /lists made: 10 pcs for AMZ-1 · 5 pcs with no order/.test(S.x.fllSaid('F2')), S.x.fllSaid('F2'));
    const P = world({ lists: {}, makeFails: [2] });
    const why = await P.x.fllMake('F3', 'Ridhi FBA', 'air', L(['A', 15]), 'AMZ-1');
    ok('the second list failing is said with what was saved, and how to go on', /Saved: 10 pcs for AMZ-1\. Not saved: The stock changed\. Press "Make the list" again/.test(why), why);
    const firstId = P.made[0].id;
    const again = await P.x.fllMake('F3', 'Ridhi FBA', 'air', L(['A', 15]), 'AMZ-1');
    ok('pressed again: the first list is found by its id (not made twice) and the same split is made, so only the rest is new',
      again === '' && P.made[2].id === firstId && P.made[2].lines[0].qty === 10 && P.made[3].lines[0].qty === 5 && P.made[3].orderNo === '', JSON.stringify(P.made.map(m => [m.id, m.orderNo, m.lines[0].qty])));
    const R = world({ lists: {}, readFails: true });
    ok('orders that cannot be read: nothing is made, in words', (await R.x.fllMake('F4', 'Ridhi FBA', 'air', L(['A', 4]), 'AMZ-1')) === R.x.FLL_NO_ORDERS && R.made.length === 0);
    const M = world({ lists: {} });
    ok('a lane that does not match: nothing is made', /SEA order/.test(await M.x.fllMake('F5', 'Ridhi FBA', 'air', L(['A', 4]), 'AMZ-2')) && M.made.length === 0);
    const A = world({ lists: {} });
    ok('split by order: a list for each order that needs the SKU, oldest first', (await A.x.fllMake('F6', 'Ridhi FBA', 'air', L(['A', 12]), A.x.FLL_AUTO)) === '' && A.made.map(m => m.orderNo).join() === 'AMZ-3,AMZ-1' && A.made.map(m => m.lines[0].qty).join() === '3,9');
    const B = world({ lists: {}, blocked: 'Only the FBA team can do this.' });
    ok('without the FBA right nothing is made', (await B.x.fllMake('F7', 'Ridhi FBA', 'air', L(['A', 4]), 'AMZ-1')) === 'Only the FBA team can do this.' && B.made.length === 0);
  }
  console.log('== the file is wired in ==');
  {
    const app = f => fs.readFileSync(path.join(__dirname, '..', 'src', 'app', f), 'utf8');
    ok('it is in the join order, after the lists and the orders it uses', (a => a.indexOf('inventory/fba-list-link.js') > a.indexOf('inventory/fba-amazon-orders.js') && a.indexOf('inventory/fba-amazon-orders.js') > a.indexOf('inventory/fba-lists-view.js'))(app('ORDER')));
    const view = app('inventory/fba-lists-view.js');
    ok('the Make FBA list box has the pick, only for a list made from ticked SKUs', /id="fblvOrder"/.test(view) && /!forOrder && typeof fllWire/.test(view) && /fllWire\(skus\)/.test(view));
    ok('saving with a pick goes through fllMake; with none it is the same fblMake as before', /pick && typeof fllMake === 'function'/.test(view) && /await fblMake\(\{ id, account/.test(view));
    const pk = app('replenishment/packing-list-labels.js');
    ok('"Link to Amazon order" is in the ⋯ menu of a list, wired', /pkLinkBtn/.test(pk) && /\.pkLink'\)\.forEach\(b => b\.onclick = \(\) => fllLinkOpen/.test(pk));
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
