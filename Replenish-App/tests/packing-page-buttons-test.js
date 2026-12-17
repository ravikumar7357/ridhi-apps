/* FBA LISTS PAGE (the Packing list page inside FBA Dispatch): every button on its rows does what its label says.
 *   node tests/packing-page-buttons-test.js
 * Rows drawn: an FBA list nobody has scanned or boxed, a list made from an FBA list with boxes, one with none, a shipped one,
 * and one imported from a file. Each button is pressed and the call it makes is checked. */
const fs = require('fs'), path = require('path'), vm = require('vm');
let S_menus = [];
const SRC = f => fs.readFileSync(path.join(__dirname, '..', 'src', 'app', f), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' - ' + extra : '')); } };

function page() {
  const calls = [], els = {};
  const el = id => els[id] || (els[id] = { id, value: '', textContent: '', className: '', classList: { toggle() {}, add() {}, remove() {} }, innerHTML: '', addEventListener() {} });
  const table = el('pkTable');
  /* querySelectorAll over the drawn html: one object per button of that class, with its data-* and a settable onclick */
  S_menus = [];
  table.wired = {};
  table.querySelectorAll = sel => {
    const cls = sel.replace(/^\./, ''), out = [];
    for (const m of table.innerHTML.matchAll(/<button\b([^>]*)>/g)) {
      const attrs = m[1], c = (attrs.match(/class="([^"]*)"/) || [, ''])[1].split(/\s+/);
      if (!c.includes(cls)) continue;
      const dataset = {};
      for (const d of attrs.matchAll(/data-([a-z]+)="([^"]*)"/g)) dataset[d[1]] = d[2];
      const b = { dataset, onclick: null };
      if (c.includes('pkMore')) {   // the "⋯" button and the menu drawn right after it
        const hidden = { v: true };
        b.nextElementSibling = { hidden, style: {}, offsetHeight: 100, classList: { contains: () => hidden.v, add: () => { hidden.v = true; }, remove: () => { hidden.v = false; } } };
        b.getBoundingClientRect = () => ({ top: 200, bottom: 230, right: 900 });
        S_menus.push(b.nextElementSibling);
      }
      out.push(b);
    }
    table.wired[cls] = out;   // the page hands each one its onclick; the test presses these same objects
    return out;
  };
  table.buttons = cls => table.wired[cls] || [];
  const S = { calls, el, table };
  const ctx = {
    console, TextDecoder, TextEncoder, Date, Math, JSON, Object, Array, Set, Map, String, Number, Promise, RegExp, isFinite, Error,
    $: el, esc: s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'),
    mobOn: () => false,
    fblOn: () => true,
    fblvWaiting: () => Object.entries(S.waiting),
    packFbaIdOf: id => { const q = (S.pk || []).find(x => x.scan && x.scan.fbaListId === id); return q ? q.id : 'PKFBA-' + id; },   // the saved list an FBA list already has
    fblvTitle: l => l.lane + ' · ' + l.account,
    fblvMayCancel: () => true,
    fblvShippable: l => l.status === 'packed',
    fblLists: () => S.waiting,
    packBoxTotals: p => ({ boxes: p.boxes.length }),
    pkvOpenFbaList: async id => { calls.push(['scan', id]); },
    fblvShipAllOpen: async id => { calls.push(['shipAll', id]); },
    fblvShipOpen: async id => { calls.push(['shipOpen', id]); },
    fblPackSave: async (id, pid) => { calls.push(['packSave', id, pid]); return S.packSaveSays || ''; },
    packFbaSession: async id => { calls.push(['session', id]); return S.session || { p: { id: 'PKFBA-' + id } }; },
    FBLV_ACTIONS: { cancel: id => calls.push(['cancel', id]) },
    pkOpen: id => calls.push(['open', id]),
    pkPrintList: p => calls.push(['print', p && p.id]),
    pkLabelsAsk: p => calls.push(['labels', p && p.id]),
    pkAmzAsk: id => calls.push(['amz', id]),
    pkDelete: id => calls.push(['delete', id]),
    savePkOne: async () => {},
    db: {}, collection: () => 'packlist', getDocs: async () => { await 0; return { forEach: fn => [{ id: 'A', date: '2026-12-01' }, { id: 'B', date: '2026-12-02' }].forEach(d => fn({ id: d.id, data: () => ({ date: d.date }) })) }; },
    document: { addEventListener() {}, querySelectorAll: () => S_menus.map(m => ({ classList: { add: () => { m.hidden.v = true; } } })) },
    addEventListener() {}, innerHeight: 800, innerWidth: 1280,
  };
  el('pkStatus').value = 'open';
  ctx.window = ctx;
  S.ctx = ctx;
  const body = SRC('replenishment/packing-list-labels.js');
  /* the page's own file, minus the lines that call out to other files at load */
  vm.runInNewContext(body + '\n;this.__x = { renderPack, pkShip, pkOrderPress, loadPk, PKset: v => { PK = v; }, PKget: () => PK };', ctx);
  S.render = (pk, waiting) => { S.waiting = waiting || {}; S.pk = pk; ctx.__x.PKset(pk); ctx.__x.renderPack(); };
  S.ship = id => ctx.__x.pkShip(id);
  S.view = v => { el('pkStatus').value = v; ctx.__x.renderPack(); };
  return S;
}
const box = (qty) => ({ n: 1, L: 56, W: 43, H: 28, items: [{ sku: 'A', qty, perPcsWt: 0.5 }] });
const pk = (id, over) => Object.assign({ id, date: '2026-12-16', title: id, invoice: '', account: 'Ridhi FBA', status: 'progress', boxes: [], by: 'ravi@x' }, over);
const fbaList = (over) => Object.assign({ lane: 'air', account: 'Ridhi FBA', status: 'open', by: 'ravi@x', at: '2026-12-16T05:00:00Z', lines: { A: { sku: 'A', qty: 10, packed: 0 } } }, over);

(async () => {
  console.log('== a list nobody scanned (yellow row) ==');
  {
    const S = page();
    S.render([], { L1: fbaList() });
    const t = S.table;
    ok('row is drawn with Scan to pack, Fill boxes, Ship, Cancel list', ['pkScan', 'pkBoxes', 'pkShipAll', 'pkCancelList'].every(c => t.buttons(c).length === 1));
    ok('no "Ship without scanning" any more', !/Ship without scanning/.test(t.innerHTML));
    t.buttons('pkScan')[0].onclick(); await 0;
    ok('Scan to pack opens the scan of that list', JSON.stringify(S.calls.pop()) === '["scan","L1"]');
    t.buttons('pkShipAll')[0].onclick();
    ok('Ship ships the whole list as listed', JSON.stringify(S.calls.pop()) === '["shipAll","L1"]');
    t.buttons('pkCancelList')[0].onclick();
    ok('Cancel list asks to cancel that list', JSON.stringify(S.calls.pop()) === '["cancel","L1"]');
    await t.buttons('pkBoxes')[0].onclick();
    ok('Fill boxes makes its packing list, then opens it', JSON.stringify(S.calls.splice(0)) === '[["session","L1"],["open","PKFBA-L1"]]');
    S.session = { err: 'No right to save packing lists.' };
    await t.buttons('pkBoxes')[0].onclick();
    ok('Fill boxes refused: says why, opens nothing', S.calls.length === 1 && S.el('pkMsg').textContent === 'No right to save packing lists.' && S.el('pkMsg').className === 'err');
  }

  console.log('== saved lists ==');
  {
    const S = page();
    S.render([pk('P-BOXED', { scan: { fbaListId: 'L2' }, boxes: [box(10)] }), pk('P-EMPTY', { scan: { fbaListId: 'L3' } }),
      pk('P-SHIPPED', { scan: { fbaListId: 'L4' }, status: 'done', boxes: [box(5)] }), pk('P-FILE', { boxes: [box(20)] })],
      { L2: fbaList({ status: 'open' }), L3: fbaList({ status: 'open' }) });
    S.view('');   // All: shipped and imported rows too
    const html = S.table.innerHTML, rows = html.split('<tr').filter(r => r.includes('P-')).length;
    ok('four saved rows are drawn', rows >= 4, rows);
    const byId = (cls, id) => S.table.buttons(cls).filter(b => b.dataset.id === id || b.dataset.lid === id);
    ok('a list made from an FBA list has Scan to pack and Ship', byId('pkScan', 'L2').length === 1 && byId('pkShip', 'P-BOXED').length === 1);
    ok('its Open button is called Fill boxes', /Fill boxes<\/button>/.test(html));
    ok('a shipped list shows Shipped, not Scan or Ship', byId('pkScan', 'L4').length === 0 && byId('pkShip', 'P-SHIPPED').length === 0 && /pk-pill pk-s">Shipped/.test(html));
    ok('a file-imported list has no Scan to pack and no Ship', byId('pkShip', 'P-FILE').length === 0);
    ok('every list has Packing list, Labels, FBA file and Delete', ['pkPrint', 'pkLbl', 'pkAmz', 'pkDel'].every(c => S.table.buttons(c).length === 4));
    for (const [cls, id, name, want] of [['pkOpen', 'P-FILE', 'open', ['open', 'P-FILE']], ['pkPrint', 'P-FILE', 'print', ['print', 'P-FILE']],
      ['pkLbl', 'P-FILE', 'labels', ['labels', 'P-FILE']], ['pkAmz', 'P-FILE', 'amz', ['amz', 'P-FILE']], ['pkDel', 'P-FILE', 'delete', ['delete', 'P-FILE']]]) {
      byId(cls, id)[0].onclick();
      ok(cls + ' calls ' + name + ' for its own list', JSON.stringify(S.calls.pop()) === JSON.stringify(want));
    }
  }

  console.log('== what each row says, and the views ==');
  {
    const S = page();
    const lists = { L2: fbaList({ status: 'open' }), L3: fbaList({ status: 'open' }), L7: fbaList({ status: 'open', lines: { A: { sku: 'A', qty: 10, packed: 3 } } }), L5: fbaList({ status: 'packed' }), L6: fbaList({ status: 'open' }) };
    S.render([pk('P-NEW', { scan: { fbaListId: 'L2' } }), pk('P-PACKING', { scan: { fbaListId: 'L3' }, boxes: [box(4)] }), pk('P-SCANNING', { scan: { fbaListId: 'L7' } }),
      pk('P-READY', { scan: { fbaListId: 'L5' }, boxes: [box(10)] }), pk('P-SHIPPED', { scan: { fbaListId: 'L4' }, status: 'done', boxes: [box(5)] }),
      pk('P-FILE', { boxes: [box(20)] }), pk('P-FILE2', { boxes: [box(8)] }), pk('P-CLOSED', { scan: { fbaListId: 'GONE' } })], lists);
    const pills = () => (S.table.innerHTML.match(/pk-pill pk-[a-z]">[^<]*/g) || []).map(x => x.replace(/.*">/, ''));
    ok('To ship shows what is still to ship, yellow row first, and no imported document or shipped list',
      JSON.stringify(pills()) === JSON.stringify(['Not scanned', 'Not scanned', 'Packing', 'Packing', 'Packed \u00b7 ready to ship', 'FBA list closed']), JSON.stringify(pills()));
    ok('a list with pieces in boxes, or scanned but not boxed, counts as packing; it shows how far: 4 of 10 pcs in boxes', /pk-bar"><i style="width:40%"/.test(S.table.innerHTML) && /4 of 10 pcs in boxes/.test(S.table.innerHTML));
    const chips = () => S.el('pkChips').innerHTML;
    ok('the chips count each kind (not scanned 2, packing 2, ready 1, to ship 6, documents 2)',
      /<b>6<\/b> to ship/.test(chips()) && /<b>2<\/b> not scanned/.test(chips()) && /<b>2<\/b> packing/.test(chips()) && /<b>1<\/b> ready to ship/.test(chips()) && /<b>2<\/b> imported documents/.test(chips()));
    ok('"to ship" is the chip pressed at first', /pk-chip on" data-chip="active"/.test(chips()));
    const press = key => S.el('pkChips').onclick({ target: { closest: () => ({ dataset: { chip: key } }) } });
    press('packing');
    ok('the packing chip shows only lists being packed', JSON.stringify(pills()) === '["Packing","Packing"]' && /pk-chip on" data-chip="packing"/.test(chips()));
    press('new');
    ok('the not-scanned chip shows the yellow row and the unscanned saved list', JSON.stringify(pills()) === '["Not scanned","Not scanned"]');
    press('ready');
    ok('the ready chip shows only lists ready to ship', JSON.stringify(pills()) === '["Packed \u00b7 ready to ship"]');
    press('doc');
    ok('the documents chip shows only imported sheets, and sets the box to Imported documents', JSON.stringify(pills()) === '["Imported document","Imported document"]' && S.el('pkStatus').value === 'doc');
    S.view('done');
    ok('Shipped shows the shipped list, and the chip is let go', JSON.stringify(pills()) === '["Shipped"]' && !/pk-chip on/.test(chips()));
    S.view('open');
    ok('back on To ship the packing chip does not come back by itself', pills().length === 6);
    press('packing'); S.view('');
    S.view('open');
    ok('leaving To ship drops the chip', pills().length === 6);
    ok('an imported document has Packing list as its main button, and no Scan or Ship', (() => { S.view('doc'); return S.table.buttons('pkScan').length === 0 && S.table.buttons('pkShip').length === 0 && S.table.buttons('pkPrint').length === 2; })());
    S.view('open');
    const rowOf = id => S.table.innerHTML.split('<tr').find(r => r.includes('data-id="' + id + '"') && r.includes('pk-act')) || '';
    const main = id => { const r = rowOf(id); return r.slice(r.indexOf('<div class="pk-act">'), r.indexOf('<span class="pk-more">') > 0 ? r.indexOf('<span class="pk-more">') : r.length).match(/>([^<>]+)<\/button>/g).map(x => x.slice(1, -9)).join(','); };
    ok('main buttons: not scanned → Scan to pack, Ship', main('P-NEW') === 'Scan to pack,Ship', main('P-NEW'));
    ok('main buttons: packing → Continue scan only', main('P-PACKING') === 'Continue scan', main('P-PACKING'));
    ok('main buttons: ready → Ship only', main('P-READY') === 'Ship', main('P-READY'));
    ok('Delete is only under "⋯", never beside the main button', /pkDel/.test(rowOf('P-READY')) && !/pkDel/.test(rowOf('P-READY').split('pk-more')[0]));
  }

  console.log('== the "⋯" menu ==');
  {
    const S = page();
    S.render([pk('P-READY', { scan: { fbaListId: 'L5' }, boxes: [box(10)] }), pk('P-READY2', { scan: { fbaListId: 'L6' }, boxes: [box(10)] })], { L5: fbaList({ status: 'packed' }), L6: fbaList({ status: 'packed' }) });
    const more = S.table.buttons('pkMore'), menus = S_menus;
    ok('every saved row has a ⋯ and a closed menu', more.length === 2 && menus.length === 2 && menus.every(m => m.hidden.v));
    let stopped = 0;
    more[0].onclick({ stopPropagation: () => { stopped++; } });
    ok('pressing ⋯ opens that row\'s menu, placed on screen under the button, and stops the click reaching the page', !menus[0].hidden.v && menus[1].hidden.v && menus[0].style.top === '234px' && menus[0].style.right === '380px' && stopped === 1);
    more[1].onclick({ stopPropagation() {} });
    ok('opening another closes the first', menus[0].hidden.v && !menus[1].hidden.v);
    more[1].onclick({ stopPropagation() {} });
    ok('pressing ⋯ again closes it', menus[1].hidden.v);
  }

  console.log('== reading the saved lists ==');
  {
    const S = page();
    await Promise.all([S.ctx.__x.loadPk(), S.ctx.__x.loadPk()]);   // the page, the board and the tab each start a read
    const ids = S.ctx.__x.PKget().map(p => p.id);
    ok('two reads at once give each saved list once, newest first', JSON.stringify(ids) === '["B","A"]', JSON.stringify(ids));
  }

  console.log('== the Ship button on a saved list ==');
  {
    const S = page();
    S.render([pk('P-EMPTY', { scan: { fbaListId: 'L3' } }), pk('P-BOXED', { scan: { fbaListId: 'L2' }, boxes: [box(10)] }), pk('P-PACKED', { scan: { fbaListId: 'L5' }, boxes: [box(10)] }), pk('P-FILE')],
      { L2: fbaList({ status: 'open' }), L3: fbaList({ status: 'open' }), L5: fbaList({ status: 'packed' }) });
    await S.ship('P-EMPTY');
    ok('no boxes and no scans: the whole list ships as listed', JSON.stringify(S.calls.splice(0)) === '[["shipAll","L3"]]');
    await S.ship('P-BOXED');
    ok('boxes filled by hand on an unscanned list: packed from the boxes, then the Ship box opens', JSON.stringify(S.calls.splice(0)) === '[["packSave","L2","P-BOXED"],["shipOpen","L2"]]');
    S.packSaveSays = 'More pieces in the boxes than on the list.';
    await S.ship('P-BOXED');
    ok('boxes that cannot be saved: says why and does not open Ship', JSON.stringify(S.calls.splice(0)) === '[["packSave","L2","P-BOXED"]]' && S.el('pkMsg').textContent === 'More pieces in the boxes than on the list.');
    S.packSaveSays = '';
    await S.ship('P-PACKED');
    ok('a list already packed by scan goes straight to the Ship box, no re-pack', JSON.stringify(S.calls.splice(0)) === '[["shipOpen","L5"]]');
    await S.ship('P-FILE');
    ok('a list imported from a file cannot be shipped, and says so', S.calls.length === 0 && /imported from a file/.test(S.el('pkMsg').textContent));
    await S.ship('P-GONE-LIST');
    ok('a list that is not on the page does nothing quiet', S.calls.length === 0);
  }

  console.log('== the Amazon orders view (orders + their SKUs) ==');
  {
    const S = page(), c = S.ctx, key = (k, v) => ({ target: { closest: () => ({ dataset: { [k]: v } }) } });
    c.nf = n => String(n); c.obUC = s => String(s || '').toUpperCase();
    c.SOX = { rows: [1] }; c.FGI = { rows: [1], busy: false }; c.FBAO = { mode: '', busy: false, err: '' };
    c.FBAO_MODE_PILL = { AIR: 'pill-air', SEA: 'pill-sea' };
    c.fbaoPendingCell = x => 'PEND' + x.pending; c.fbaoCompleteCell = () => 'CMPL'; c.fbaoStatusCell = (no, s) => 'ST-' + s.sku;
    const sku = (s, o, p) => ({ sku: s, ordered: o, ready: o, sent: 0, pending: p });
    const orders = [
      { no: 'AMZ-1', mode: 'AIR', month: 'Dec 2026', by: '20-12-2026', skus: [sku('A', 10, 10), sku('B', 5, 5)], ordered: 15, ready: 15, sent: 0, pending: 15 },
      { no: 'AMZ-2', mode: 'SEA', month: 'Jan 2027', by: '', skus: [sku('C', 4, 4)], ordered: 4, ready: 4, sent: 0, pending: 4 }];
    let loads = 0;
    c.fbaoOrders = () => orders; c.fbaoLoad = () => { loads++; }; c.fbaoMake = async no => { S.calls.push(['make', no]); };
    c.fblvMayList = () => true;
    c.PK_ORDERS_VIEW = true;   // the orders view inside this page is hidden by default (orders have their own tab); these checks are of the switch itself
    S.render([], { L9: fbaList({ orderNo: 'amz-1', lines: { A: { sku: 'A', qty: 10, packed: 0 } } }) });
    ok('the page opens on the packing lists, as before', /pk-waiting/.test(S.table.innerHTML) && /data-pkview="orders"/.test(S.el('pkChips').innerHTML));
    S.el('pkChips').onclick(key('pkview', 'orders'));
    const t = S.table, html = () => t.innerHTML;
    ok('Amazon orders: one row per order, no packing-list row', /AMZ-1/.test(html()) && /AMZ-2/.test(html()) && !/pk-waiting/.test(html()));
    ok('the SKUs are folded away until the arrow is pressed', !/ST-A/.test(html()) && t.buttons('pkOrdTog').length === 2);
    ok('an order with an FBA list gets that list\'s Scan to pack, Fill boxes and Ship', t.buttons('pkScan').length === 1 && t.buttons('pkScan')[0].dataset.lid === 'L9' && t.buttons('pkBoxes').length === 1 && t.buttons('pkShipOrd').length === 1);
    ok('every order that still has pieces off any list can make one', t.buttons('pkOrdMake').length === 2 && /Make another list/.test(html()) && /Make FBA list/.test(html()));
    t.buttons('pkOrdTog')[0].onclick();
    ok('the arrow opens the SKUs of that order only', /ST-A/.test(html()) && /ST-B/.test(html()) && !/ST-C/.test(html()));
    t.buttons('pkOrdTog')[0].onclick();
    ok('pressed again it folds them', !/ST-A/.test(html()));
    t.buttons('pkScan')[0].onclick();
    t.buttons('pkOrdMake')[1].onclick(); await new Promise(r => setTimeout(r, 5));
    ok('Scan to pack opens that list; Make FBA list makes one for that order', JSON.stringify(S.calls.splice(0)) === '[["scan","L9"],["make","AMZ-2"]]');
    await t.buttons('pkShipOrd')[0].onclick();
    ok('Ship on an order row reads the boxes back from the list first (packFbaSession), then goes the one Ship road', S.calls.splice(0).some(x => x[0] === 'session' && x[1] === 'L9'));
    S.el('pkChips').onclick(key('pkmode', 'AIR'));
    ok('AIR shows only the air orders', /AMZ-1/.test(html()) && !/AMZ-2/.test(html()));
    S.el('pkChips').onclick(key('pkmode', ''));
    c.FBAO.err = 'boom'; S.el('pkChips').onclick(key('pkmode', ''));
    ok('orders that cannot be read: says why, no table of nothing', /could not be read: boom/.test(html()) && loads === 0);
    c.FBAO.err = '';
    S.el('pkChips').onclick(key('pkview', 'lists'));
    ok('back to the packing lists', /pk-waiting/.test(html()) && !/AMZ-2/.test(html()));
    c.PK_ORDERS_VIEW = false;
    S.render([], { L9: fbaList({ orderNo: 'amz-1', lines: { A: { sku: 'A', qty: 10, packed: 0 } } }) });
    ok('default: the page is the packing lists, with no orders switch (the orders have their own tab)',
      /pk-waiting/.test(html()) && !/data-pkview/.test(S.el('pkChips').innerHTML) && !/data-pkmode/.test(S.el('pkChips').innerHTML));
    S.el('pkChips').onclick(key('pkview', 'orders'));
    ok('and a press that asks for the orders view cannot bring it back', /pk-waiting/.test(html()) && !/ST-A/.test(html()));
    ok('each packing list names its Amazon order, as a button that opens the order', /Amazon order/.test(html()) && t.buttons('pkGoOrder').length === 1 && t.buttons('pkGoOrder')[0].dataset.ord === 'amz-1');
    const boxed = fbaList({ orderNo: 'AMZ-7', lines: { A: { sku: 'A', qty: 10, packed: 0 } }, box: { boxes: [{ n: 1, L: 40, W: 30, H: 20, items: [{ sku: 'A', qty: 4, perPcsWt: 0.5 }] }] } });
    S.render([], { L9: boxed });
    ok('a list with boxes typed on its order reads "Packing" with its box count, not "0 boxes"', /Packing/.test(html()) && !/Not scanned/.test(html()) && />1<\/td>/.test(html()) && /Continue scan/.test(html()));
    ok('and its Ship reads the boxes back from the list (an order list), not "as listed"', t.buttons('pkShipOrd').length === 1 && t.buttons('pkShipAll').length === 0);
    ok('a list with no order still ships as listed', (S.render([], { L8: fbaList({}) }), t.buttons('pkShipAll').length === 1 && t.buttons('pkShipOrd').length === 0));
    S.render([], { L9: boxed, L8: fbaList({ orderNo: 'AMZ-8' }) });
    ok('the search finds a list by its Amazon order', (S.el('pkSearch').value = 'amz-8', S.ctx.__x.renderPack(), /AMZ-8/.test(html()) && !/AMZ-7/.test(html())));
    S.el('pkSearch').value = '';
  }

  console.log('== the buttons on an order row of "Amazon orders to send" ==');
  {
    const S = page(), press = (cls, data) => S.ctx.__x.pkOrderPress({ classList: { contains: c => c === cls }, dataset: data }, { stopPropagation() {} });
    S.render([], { L9: fbaList({ orderNo: 'AMZ-1' }) });
    S.ctx.loadPkWt = async () => {};
    S.ctx.pkvOpenFbaList = async id => { S.calls.push(['scan', id]); };
    const handled = [press('pkScan', { lid: 'L9' }), press('pkShipOrd', { lid: 'L9' }), press('pkBoxes', { lid: 'L9' }), press('pkCancelList', { lid: 'L9' }), press('pkOrdMake', { ord: 'AMZ-1' })];
    S.ctx.fbaoMake = async no => { S.calls.push(['make', no]); };
    await new Promise(r => setTimeout(r, 10));
    ok('Scan to pack, Ship, Fill boxes, Cancel list and Make FBA list on an order row are answered', handled.every(Boolean));
    ok('a button that is not one of ours is left alone', press('somethingElse', {}) === false);
    const said = S.calls.map(c => c[0]);
    ok('each goes the road of the packing page: scan, session (Ship and Fill boxes read the boxes from the list), cancel', said.includes('scan') && said.filter(x => x === 'session').length === 2 && said.includes('cancel'), JSON.stringify(said));
  }

  console.log('== Link to Amazon order (⋯ menu of a list) ==');
  {
    const S = page(), t = S.table;
    S.render([], { L9: fbaList({}) });
    ok('without the link code on the page there is no such button', t.buttons('pkLink').length === 0);
    S.ctx.fllMayLink = l => l.status === 'open'; S.ctx.fllLinkOpen = id => { S.calls.push(['link', id]); };
    S.render([], { L9: fbaList({}) });
    ok('a list that may be linked has it, wired to its own list', t.buttons('pkLink').length === 1 && /Link to Amazon order/.test(t.innerHTML));
    t.buttons('pkLink')[0].onclick();
    ok('pressing it opens the link box for that list', JSON.stringify(S.calls.splice(0)) === '[["link","L9"]]');
    S.render([], { L9: fbaList({ orderNo: 'AMZ-1' }) });
    ok('a list that has an order offers to change it', /Change Amazon order/.test(t.innerHTML));
    S.render([], { L9: fbaList({ status: 'shipping' }) });
    ok('a list that is being shipped has none', t.buttons('pkLink').length === 0);
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
