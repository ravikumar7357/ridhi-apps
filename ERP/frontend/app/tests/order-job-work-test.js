/* JOB WORK: CUSTOM ORDERS IN THE REGISTER, EVERY OTHER ORDER IN THE ORDER CONSOLE (Ravi, 1 Jan).
 *   node tests/order-job-work-test.js
 * (orders/order-job-work.js, the rows of production/whatsapp.js, the save of production/job-work-entry.js, the board's issue in
 * orders/shp-board.js, the right to ask in production/job-work-corrections.js; the real code on a small stubbed page, made-up people.)
 * What must hold: the register saves and receives Custom orders only; an ordinary row sends the person to the Order Console; the Order
 * Console's window shows every entry of the order with Receive and the correction; the board's issue saves as an ordinary order and
 * leaves the register's form in Custom mode, also when it is refused; the register opens on every entry. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
const ok = (n, c, d) => { if (c) { pass++; console.log('  PASS ' + n); } else { fail++; console.log('  FAIL ' + n + (d ? ' — ' + d : '')); } };
function piece(file, head, end) {
  const s = read('app/' + file), i = s.indexOf(head);
  if (i < 0) throw new Error(head + ' not found in ' + file);
  return s.slice(i, s.indexOf(end || '\n}', i) + (end || '\n}').length);
}
const W = 'production/whatsapp.js', J = 'production/job-work-entry.js', C = 'production/job-work-corrections.js';
const CODE = [read('app/orders/order-job-work.js'), piece(W, 'function jwFixButtons('), piece(W, 'function jwRecvButton('), piece(W, 'function jwBulkPlan('), piece(W, 'function jwSaid('),
  piece(C, 'const jwMayAsk =', '\n'), piece(C, 'const jwCanAsk =', '\n'), piece(J, 'const BD_CUSTOM_ONLY =', '\n'), piece(J, 'async function bdForOrder('),
  piece(J, "$('bwSave').onclick = ", '\n'), piece('core/look-alike-skus.js', 'const obIsLegacy =', '\n'), piece(W, 'function jwView('), piece(C, "$('bdmDelete').onclick = ", '\n};'),
  piece('core/mobile.js', 'function mobMay('), piece('core/mobile.js', 'function mobCan(')].join('\n');
/* the real save, with the order names it compares */
const SAVE = [piece(J, 'const bdBareOrderNo =', '\n'), piece(J, 'function bdOrderNames('), piece(J, 'function bdCustomRefusal('), piece(J, 'async function bdIssueSave(')].join('\n');

const ORDINARY = { id: 'e1', orderNo: 'AMZ-1', sku: 'S1', empName: 'Ramesh', issueDate: '01/12/2026, 10:00', issuePieces: 10, receivedPieces: 4, rejectionPieces: 0, pendingPieces: 6 };
const DONE = Object.assign({}, ORDINARY, { id: 'e2', issueDate: '05/12/2026, 10:00', receivedPieces: 10, pendingPieces: 0, frozen: true });
const OFF_ORDER = Object.assign({}, ORDINARY, { id: 'e3', sku: 'GONE-SKU' });
const CUSTOM = Object.assign({}, ORDINARY, { id: 'e4', orderNo: '', custOrder: 'ETSY' });
const OTHER = Object.assign({}, ORDINARY, { id: 'e5', orderNo: 'AMZ-2' });

/** What the register answers when this Order ID is typed for this SKU. Karigar type left empty: "Select the employment type" = the Order ID was accepted. */
async function customAnswer(orderId, sku = 'S1', o = {}) {
  const boxes = { bwCustOrd: orderId, bwSku: sku }; let said = '';
  const ctx = { $: id => ({ value: boxes[id] || '' }), obUC: s => String(s || '').trim().toUpperCase(), bdIsCustom: () => true, bdIssueDay: () => '2027-01-01', bdCustAt: () => '', bdCustSub: () => '',
    PTG: Object.assign({ ob: [{}], err: '' }, o.ptg), bdFormMsg: t => { said = t; },
    ordLines: () => [{ orderNo: 'SHP-8252', shopOrderNo: '#8252', sku: 'S1' }, { orderNo: 'ADJ-77', shopOrderNo: '#CPC-9001', sku: 'S1' }, { orderNo: 'AMZ-25082026-01', shopOrderNo: '', sku: 'S1' }] };
  vm.createContext(ctx); vm.runInContext(SAVE, ctx); await ctx.bdIssueSave();
  return said;
}
const accepted = said => /^Select the employment type/.test(said);

/** One signed-in person. o: me, canEdit, issueWaiting, asked (entry id with a change waiting), refuse */
function page(o = {}) {
  const els = {}, seen = { saved: [], tabs: [] };
  const box = id => els[id] || (els[id] = { value: '', textContent: '', className: '', checked: id === 'bwCustom', clicks: [], addEventListener(kind, fn) { this.clicks.push(fn); } });
  const ctx = {
    console, $: box, esc: s => String(s), nf: String, obUC: s => String(s || '').trim().toUpperCase(), ptNum: v => Number(v) || 0,
    ptDtMs: t => { const [d, m, y] = String(t).split(',')[0].split('/'); return Date.UTC(y, m - 1, d); },
    ME: Object.assign({ tabs: ['ord'], admin: false }, o.me), PT: { base: [ORDINARY, DONE, OFF_ORDER, CUSTOM, OTHER] }, JWC: { rows: [] }, JW_PICK: new Set(['e1', 'e2', 'e4']),
    qcTookOf: () => 0, confirm: () => true, ptDelete: async p => { seen.deleted = p; }, ptUnconsumeZippers: async () => {}, ptUnconsumeRuffle: async () => {}, bdModalMsg: t => { seen.modal = t; }, bdModalClose() {},
    BD_M: o.entry, ptIsoDate: String, jwCorrLoad: async () => {}, jwCorrOfRow: id => id === o.asked, ptCanEdit: () => !!o.canEdit, jwVal: () => 0,
    ordLines: () => [{ orderNo: 'AMZ-1', sku: 'S1', qty: 10, open: true }, { orderNo: 'AMZ-1', sku: 'S2', qty: 5, open: true }],
    shpbStages: () => ({ issW: o.issueWaiting || 0 }), shpbMay: () => o.may !== false, shpbKey: (a, b) => a + '__' + b, shpbDialog: (...a) => { seen.dialog = a; },
    ptOpenDialog: d => { seen.window = ctx.PTD = d; (seen.windows = seen.windows || []).push(d); }, PTD: null, ptDlgClose: () => { seen.closed = true; }, bdEdit: id => { seen.edit = id; }, jwCorrAskOpen: id => { seen.ask = id; },
    showTab: t => seen.tabs.push(t), ensureOrd: async () => { if (o.closesWhileReading) ctx.PTD = null; }, renderOrd: () => { seen.ordDrawn = true; }, renderPbase() {}, renderBdForm() {}, TAB_NOW: o.tab || 'ord',
    bdIsCustom: () => box('bwCustom').checked, bdFormMsg: (t, bad) => { box('bwMsg').textContent = t; box('bwMsg').className = bad ? 'err' : 'ok'; },
    bdIssueSave: async () => { seen.saved.push(box('bwCustom').checked ? 'custom' : 'ordinary'); if (o.breaks) throw new Error('the connection dropped'); },
  };
  vm.createContext(ctx); vm.runInContext(CODE, ctx);
  const click = (host, attr, value) => Promise.all(box(host).clicks.map(fn => fn({ target: { closest: q => (q === `[${attr}]` ? { getAttribute: () => value } : null) } })));
  return { ctx, box, seen, click };
}

(async () => {
  console.log('== the register ==');
  { const p = page(); await p.box('bwSave').onclick();
    ok('a Custom order is saved', p.seen.saved.join() === 'custom');
    p.box('bwCustom').checked = false; await p.box('bwSave').onclick();
    ok('an ordinary order is refused, and says where it is issued', p.seen.saved.length === 1 && /Order Console/.test(p.box('bwMsg').textContent)); }
  { const { ctx } = page();
    ok('Receive is on a Custom row only; an ordinary one opens the Order Console', /data-bd-recv="e4"/.test(ctx.jwRecvButton(CUSTOM)) && /data-ojw-go="e1"/.test(ctx.jwRecvButton(ORDINARY)) && !/data-bd-recv/.test(ctx.jwRecvButton(ORDINARY)));
    const plan = ctx.jwBulkPlan();
    ok('receiving many at once takes the Custom rows only', plan.rows.length === 3 && plan.open.map(r => r.id).join() === 'e4'); }
  { const html = read('index.html'), job = read('app/production/job-work.js');
    ok('the form opens with Custom on, and the tick is out of sight', /id="bwCustom" class="hide" checked/.test(html));
    ok('the register opens on every entry, not on the open ones', /let PT_BD_KPI = '';/.test(job)); }
  for (const t of ['SHP-8252', 'shp 8252', '8252', '#8252', 'SHOPIFY 8252', 'Shopify #8252', '#CPC-9001', 'cpc9001', 'Shopify CPC-9001', 'ADJ-77', 'AMZ-25082026-01', 'Amazon 25082026-01']) {
    const said = await customAnswer(t);
    ok(`"${t}" is an order on the book: refused, and sent to the Order Console`, /^S1 is on order (SHP-8252|ADJ-77|AMZ-25082026-01)\. Issue it from the Order Console/.test(said), said); }
  for (const t of ['ETSY', 'SHOPIFY', 'B2B', 'ONLINE', 'etsy-4471', 'SHOPIFY 8253', '825', 'Etsy 8252', '#']) {
    const said = await customAnswer(t);
    ok(`"${t}" is not on the book: accepted`, accepted(said), said); }
  ok('an order number whose order does not have that SKU is accepted', accepted(await customAnswer('8252', 'S9')));
  for (const ptg of [{ ob: null }, { err: 'the connection dropped' }]) {
    const said = await customAnswer('ETSY', 'S1', { ptg });
    ok(`order book ${ptg.err ? 'read failed' : 'not read'}: nothing is saved, and it says why`, /order book could not be read/.test(said), said); }

  console.log('== the board issues through the same form ==');
  { const p = page(); await p.ctx.bdForOrder(() => p.ctx.bdIssueSave());
    ok('the register form does not keep the board\'s message', (p.ctx.bdFormMsg('Issued'), await p.ctx.bdForOrder(async () => p.ctx.bdFormMsg('Issued on AMZ-1')), p.box('bwMsg').textContent === ''));
    p.seen.saved.length = 0; await p.ctx.bdForOrder(() => p.ctx.bdIssueSave());
    ok('it saves as an ordinary order, and the form is back on Custom', p.seen.saved.join() === 'ordinary' && p.box('bwCustom').checked === true);
    const broken = page({ breaks: true }), er = await broken.ctx.bdForOrder(() => broken.ctx.bdIssueSave()).catch(e => e.message);
    ok('also back on Custom when the save fails', /dropped/.test(er) && broken.box('bwCustom').checked === true); }
  ok('the board\'s own issue goes that way', /return bdForOrder\(async \(\) => \{/.test(piece('orders/shp-board.js', 'async function shpbIssueSave(')));

  console.log('== the Order Console\'s window ==');
  { const p = page({ issueWaiting: 3 }); await p.ctx.ojwOpen('AMZ-1'); const h = p.seen.window.html;
    ok('every entry of the order is there: open, completed, and one on a SKU no longer ordered', ['e1', 'e2', 'e3'].every(id => h.includes(`"${id}"`)) && /GONE-SKU/.test(h) && /not on the order book now/.test(h));
    ok('nothing of another order, nor a Custom one', !/"e4"|"e5"/.test(h));
    ok('the newest entry is first', h.indexOf('"e2"') < h.indexOf('"e1"'));
    ok('Receive on what is still out, not on a completed entry', /data-shpb-recv="e1"/.test(h) && !/data-shpb-recv="e2"/.test(h));
    ok('a line with nothing issued is shown too, with Issue', /S2/.test(h) && /data-ojw-issue="AMZ-1__S2"/.test(h));
    ok('the correction is on every entry for somebody with the Order Console only', ['e1', 'e2', 'e3'].every(id => h.includes(`data-jw-ask="${id}"`)));
    await p.ctx.ojwOpen('AMZ-1', 'S2');
    ok('opened for one SKU it shows that SKU', !/"e1"/.test(p.seen.window.html)); }
  { const p = page({ me: { admin: true } }); await p.ctx.ojwOpen('AMZ-1');
    ok('an admin gets Edit, also on a completed entry', /data-bd-edit="e1"/.test(p.seen.window.html) && /data-bd-edit="e2"/.test(p.seen.window.html) && !/data-jw-ask/.test(p.seen.window.html)); }
  { const p = page({ may: false, issueWaiting: 3 }); await p.ctx.ojwOpen('AMZ-1');
    ok('without the board\'s rights: no Issue and no Receive', !/data-ojw-issue|data-shpb-recv/.test(p.seen.window.html)); }
  { const p = page({ asked: 'e1' }); await p.ctx.ojwOpen('AMZ-1');
    ok('an entry with a change waiting says so instead of asking twice', /Change asked/.test(p.seen.window.html) && !/data-jw-ask="e1"/.test(p.seen.window.html)); }
  { const p = page(); await p.click('ptDlgBody', 'data-bd-edit', 'e1'); await p.click('ptDlgBody', 'data-jw-ask', 'e2'); await p.click('ptDlgBody', 'data-ojw-issue', 'AMZ-1__S2');
    ok('the buttons open the register\'s own correction and the board\'s own issue', p.seen.edit === 'e1' && p.seen.closed && p.seen.ask === 'e2' && p.seen.dialog.join() === 'issue,AMZ-1__S2'); }

  { const p = page({ issueWaiting: 3 }), line = { orderNo: 'LEG-17102026', sku: 'S1', qty: 10, open: true };
    p.ctx.ordLines = () => [line]; await p.ctx.ojwOpen('LEG-17102026');
    ok('no Issue on a LEG- order, whose save would refuse it', /S1/.test(p.seen.window.html) && !/data-ojw-issue/.test(p.seen.window.html)); }
  { const p = page({ me: { tabs: ['flwip', 'flraw', 'pbase'] }, issueWaiting: 3 });
    ok('without the Order Console: no button in the order\'s own window', vm.runInContext("ojwBtn('AMZ-1')", p.ctx) === '' && /data-ojw="AMZ-1"/.test(vm.runInContext("ojwBtn('AMZ-1')", page().ctx)));
    p.ctx.JWC.rows = null; await p.click('ptDlgBody', 'data-ojw', 'AMZ-1');
    ok('…and pressed all the same it is refused at once, with nothing to issue or receive', p.seen.windows.length === 1 && /not open to your account/.test(p.seen.window.html) && !/<button/.test(p.seen.window.html)); }

  console.log('== deleting an entry ==');
  { const p = page({ me: { admin: true }, entry: ORDINARY }); await p.box('bdmDelete').onclick();
    ok('deleted from the Order Console: said there, and the board is drawn again', p.seen.deleted === 'pt_baseData/e1' && /^Deleted/.test(p.box('odMsg').textContent) && p.seen.ordDrawn && !p.ctx.PT.base.some(r => r.id === 'e1')); }

  console.log('== on the phone ==');
  { const p = page({ me: { tabs: ['pbase'] } }); p.ctx.jwView('e2');
    ok('a tap on an entry offers the correction, also on a completed one', /data-jw-ask="e2"/.test(p.seen.window.html));
    await p.click('ptDlgBody', 'data-jw-ask', 'e2'); ok('…and it opens', p.seen.ask === 'e2');
    const nobody = page({ me: { tabs: ['qc'] } }); nobody.ctx.jwView('e1');
    ok('nobody else is offered it', !/<button/.test(nobody.seen.window.html));
    ok('the register alone makes and receives Custom entries', p.ctx.mobCan('jw') === true && nobody.ctx.mobCan('jw') === false && page({ canEdit: true, me: { tabs: ['ord'] } }).ctx.mobCan('jw') === false); }

  console.log('== from the register to the Order Console ==');
  { const p = page({ me: { tabs: ['pbase', 'ord'] } }); await p.click('pbTable', 'data-ojw-go', 'e1');
    ok('it opens there, on that SKU', p.seen.tabs.join() === 'ord' && /AMZ-1 · S1/.test(p.seen.window.title));
    ok('it says at once that it is reading, then shows the entries', /Reading/.test(p.seen.windows[0].html) && p.seen.windows.length === 2 && !/Reading/.test(p.seen.window.html));
    const first = page(); first.ctx.JWC.rows = null; first.ctx.jwCorrLoad = async () => { first.ctx.JWC.rows = {}; }; await first.ctx.ojwOpen('AMZ-1');
    ok('the same when it is the correction requests that are being read', /Reading/.test(first.seen.windows[0].html) && /AMZ-1/.test(first.seen.window.title) && first.seen.windows.length === 2 && first.ctx.JWC.rows !== null);
    const shut = page({ me: { tabs: ['pbase', 'ord'] }, closesWhileReading: true }); await shut.click('pbTable', 'data-ojw-go', 'e1');
    ok('closed while it was reading: it does not come back by itself', shut.seen.windows.length === 1);
    const q = page({ me: { tabs: ['pbase'] } }); await q.click('pbTable', 'data-ojw-go', 'e1');
    ok('somebody without the Order Console is told, and stays where they are', !q.seen.tabs.length && !q.seen.window && /not open to your account/.test(q.box('pbMsg').textContent)); }
  { const p = page(); p.ctx.jwSaid('Saved.');
    ok('what was saved is said on the Order Console, and the board is drawn again', p.box('odMsg').textContent === 'Saved.' && p.seen.ordDrawn);
    const q = page({ tab: 'pbase' }); q.ctx.jwSaid('Saved.');
    ok('in the register only the register says it', q.box('pbMsg').textContent === 'Saved.' && !q.seen.ordDrawn); }
  ok('no Job Work and no Order Console: no correction', !vm.runInContext('jwCanAsk()', page({ me: { tabs: ['qc'] } }).ctx));

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
