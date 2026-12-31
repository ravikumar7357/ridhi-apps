/* THE GATE PAGE (vendors/portal/gate-page*.js, 31 Dec 2026) and its database change (ERP-DB/changes/015).
 *   node tests/gate-page-test.js      (gate-page-teeth.js runs it against broken copies; GAT_PAGE_SRC / GAT_ENTRY_SRC /
 *   GAT_FORM_SRC / GAT_SQL_SRC point at one)
 * The printer challans come from the app's real reader (vendor-lines.js). All printers, orders and SKUs are made up. */
const fs = require('fs'), path = require('path');
const APP = path.join(__dirname, '../src/app');
const read = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const file = (env, name) => read(process.env[env] || path.join(APP, 'vendors/portal', name));

/** One top-level function or const out of a source file: from its first line to where it reads as complete code. */
function part(src, name) {
  const lines = src.split('\n'), start = lines.findIndex(l => new RegExp(`^(?:async )?(?:function|const|let) ${name}\\b`).test(l));
  if (start < 0) throw new Error('not found in the app: ' + name);
  for (let end = start + 1; end <= lines.length; end++) {
    if (/^\s+(\.|&&|\|\||\?|:)/.test(lines[end] || '')) continue;
    const text = lines.slice(start, end).join('\n');
    try { new Function(text); return text; } catch (e) { /* not closed yet: read on */ }
  }
  throw new Error('never closes: ' + name);
}
const parts = (from, names) => { const src = read(path.join(APP, from)); return names.split(' ').map(n => part(src, n)).join('\n'); };
/* The same functions of the app the reader's own test cuts out. */
const REAL = [
  parts('core/gates.js', 'obUC'), parts('core/database-read.js', 'ptList ptDtMs'), parts('core/helpers.js', 'dToday'), parts('vendors/rfd/rfd-stock-auto.js', 'fabKey'),
  parts('flow/flow-core.js', 'flowKey flowServerNo flowClaim'), parts('flow/flow-ppc.js', 'flowR2'), parts('flow/flow-printorder.js', 'FLOW_RUF'), parts('flow/flow-test-order.js', 'flowIsTest'),
  parts('flow/flow-receive.js', 'flowChUnit flowChSent FLOW_CHX flowChMoved flowChRecv flowChIndex flowDateAskNote flowRecvRows'),
  parts('flow/flow-challan.js', 'flowFlagOff flowSwitchOn flowClothLinesOn flowClothArrived flowClothPrinterSent flowClothPrintedBack flowProgBack'),
  parts('flow/flow-vendor.js', 'flowVpGate flowVpHoldApply'),
  parts('vendors/orders/accept-delivery.js', 'vlOk vlNo vlQtyOf'), parts('vendors/orders/day-by-day.js', 'voDayOf'),
  parts('vendors/orders/vendor-orders.js', 'voLines voRunning voUnit voQty voDels voDone voWant voProm voDue voDays VO_SOON VO_DUE_CTX voFlowCtx voParts voDueOf'),
  parts('vendors/portal/vendor-portal.js', 'voWhenMs vpVisible vpPortalRows vpIsShop vpIsPpcShop vpIsCustom vpLineIsDone vpFullOf vpQty vpDone vpForOrders vpOrderIso vpColour'
    + ' VP_RECV_CNT vpRecvKey vpRecvCnt vpRecvOf vpRecvAll vpVsKey vpVsAll vpVsOf vpVsRound vpVsCounts vpVsWaits vpVsSum vpVsWait vpVsApproved vpOrdOf vpRejAll vpRejOf vpRejSum vpSentKept vpRawCtx vpLineRaw vpPicSku'),
  parts('vendors/portal/printer-cloth.js', 'pclCopies pclLineKeys pclIsHeld pclPrinterSent'),
  parts('vendors/portal/printer-receive.js', 'vprKeys VPR_IX vprDueIndex vprTargets vprOffer vprKeysPending vprPendingAll vprIsoOfDmy'),
  file('VLN_SRC', 'vendor-lines.js'),
].join('\n');
const PAGE = [file('GAT_ENTRY_SRC', 'gate-page-entry.js'), file('GAT_PAGE_SRC', 'gate-page.js'), file('GAT_FORM_SRC', 'gate-page-form.js')].join('\n');
const SQL = read(process.env.GAT_SQL_SRC || path.join(__dirname, '../../ERP-DB/changes/015_gate_and_vendor_issue_rights.sql'));

let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) pass++; else { fail++; console.log('FAIL: ' + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } };
const same = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), got);

/* ---- a stand-in page: enough of the DOM to draw, find a box and press a button ---- */
function node(tag) {
  const n = { tag, kids: [], attrs: {}, on: {}, className: '', disabled: false, html: '' };
  Object.assign(n, {
    append: (...k) => n.kids.push(...k),
    replaceChildren: (...k) => { n.kids = k; },
    setAttribute: (k, v) => { n.attrs[k] = String(v); if (k === 'class') n.className = String(v); if (k === 'disabled') n.disabled = true; },
    addEventListener: (k, fn) => { n.on[k] = fn; },
    focus() {},
    querySelector: () => all(n).find(x => / gat-err( |$)/.test(' ' + x.className + ' ')),
    classList: { toggle(c, on) { const set = new Set(n.className.split(' ').filter(Boolean)); if (on) set.add(c); else set.delete(c); n.className = [...set].join(' '); } },
  });
  Object.defineProperty(n, 'textContent', { get: () => n.text !== undefined ? n.text : n.kids.map(k => k.textContent).join(''), set: v => { n.kids = [{ tag: '#text', text: String(v), kids: [], textContent: String(v) }]; } });
  Object.defineProperty(n, 'innerHTML', { get: () => n.html, set: v => { n.html = v; } });
  return n;
}
const all = n => [n, ...(n.kids || []).flatMap(all)];
const withClass = (n, c) => all(n).filter(x => (x.className || '').split(' ').includes(c));
const byId = (n, id) => all(n).find(x => x.attrs && x.attrs.id === id);
const textOf = n => n.textContent;
const tick = () => new Promise(r => setImmediate(r));
const settle = async () => { for (let i = 0; i < 30; i++) await tick(); };

/* ---- the app as the Gate finds it ---- */
const cutLine = (sku, qty, more) => Object.assign({ lineId: 'l_' + sku, sku, qty, color: 'Sage', size: '18x18', articleSubtype: 'Pillow', flowPart: 'AMZ-1__' + sku + '|x' }, more);
const runLine = (sku, meters, colour) => ({ lineId: 'l_' + sku, sku, meters, fabricType: 'Cambric', color: colour, printDirection: 'Vertical' });
const order = (id, lines, more) => Object.assign({ id, orderNo: 'VPO-' + id, vendorCode: 'VND001', vendorName: 'Sample Printer', orderType: 'cut', orderDate: '01/12/2026', status: 'Placed', lines }, more);
const sentOn = (challan, sku, qty, unit) => ({ lineId: 'l_' + sku, sku, qty, unit, challan, at: '2026-12-05T04:00:00Z' });
/* Challan DC-1: 40 pcs Sage and 100 m Blue. DC-2: 50 m Blue (same design) and 20 m Rose. */
const ORDERS = () => [
  order('a', [cutLine('A', 100)], { vSent: { k1: sentOn('DC-1', 'A', 40, 'pcs') } }),
  order('r', [runLine('R', 500, 'Blue'), runLine('S', 500, 'Rose')], { orderType: 'running',
    vSent: { k2: sentOn('DC-1', 'R', 100, 'm'), k3: sentOn('DC-2', 'R', 50, 'm'), k4: sentOn('DC-2', 'S', 20.5, 'm') } }),
];
const MASTERS = { greigeRfd: { g01: { order: 1, greige: 'Greige Cambric 48' }, _others: [] }, vendorBook: { v01: { order: 1, type: 'greige', name: 'Sample Mills' }, v02: { order: 2, type: 'rfd', name: 'A Processor' } } };

function app({ entries = {}, orders = ORDERS(), me = { admin: false, email: 'guard@x', tabs: ['flchl'] }, serverNo, taken = [], lostAnswer = false, readError = '' } = {}) {
  const db = JSON.parse(JSON.stringify(entries)), writes = [], pane = node('div'), warnings = [];
  const stored = () => (Object.keys(db).length ? JSON.parse(JSON.stringify(db)) : null);
  const readGate = async () => { if (readError) throw new Error(readError); return stored(); };
  let lost = lostAnswer;
  const ctx = {
    document: { createElement: node, createElementNS: (ns, t) => node(t), createTextNode: t => ({ tag: '#text', text: String(t), kids: [], textContent: String(t) }) },
    $: () => pane, ME: me, console: { warn: (...a) => warnings.push(a) }, localStorage: { getItem: () => null }, nf: String,
    window: serverNo ? { __R1: { rpc: async (fn, args) => serverNo(args) } } : {},
    ptAuthQuery: async () => '?auth=token',
    ptGet: readGate, ptGetFresh: readGate,
    ptCas: async (p, expect, value) => {
      const no = p.split('/')[1];
      if (taken.includes(+no) || db[no]) return 'changed';
      db[no] = value; writes.push([p, value]);
      if (lost) { lost = false; throw new Error('Failed to fetch'); }
      return '';
    },
    PTG: { masters: MASTERS }, ptReadReg: async () => {}, ensureVo: async () => { ctx.VO.rows = orders; }, VO: { rows: null, err: '' },
    FLOW: { ch: null, cloth: null }, VP: { code: '' }, PCL: {}, voName: c => (c === 'VND002' ? 'Other Printer' : 'Sample Printer'),
    spPrinters: () => [{ code: 'VND002' }], fmList: key => Object.entries(MASTERS[key]).filter(([k]) => !k.startsWith('_')).map(([, v]) => v),
    flowDueToTakeIn: () => [], flowRows: () => [], vprReady: () => true, pswOn: () => true,
  };
  const api = 'gatRender, gatShowForm, gatShowHome, gatChoices, gatPickedLine, gatNewLine, gatFormErrors, gatLineTotals, gatSentOf, gatDraft, gatSaveEntry, gatErrorsFor, GAT_KINDS, gatLabel, gatMay, vlnForOffice, GAT';
  const made = new Function(...Object.keys(ctx), `${REAL}\n${PAGE}\nreturn { ${api} };`)(...Object.values(ctx));
  return Object.assign(made, { db, writes, pane, warnings });
}

const open = (no, sent, more) => Object.assign({ no, kind: 'printer', status: 'Open', flag: '', at: '2026-12-30T05:00:00Z', by: 'g@x', vendorCode: 'VND001', sent, values: { printer: 'Sample Printer', invoice: sent, meters: '100', mDesigns: '1' } }, more);
/** A From printer form with the given challans picked, one line each. */
function filled(a, picks, entries = []) {
  const data = a.vlnForOffice(ORDERS()), choices = a.gatChoices(data, entries, 'VND001');
  return { kind: 'printer', values: { printer: 'VND001' }, choices, printers: [{ code: 'VND001', name: 'Sample Printer' }], lines: picks.map(p => a.gatPickedLine(choices, p)), at: '2026-12-31T04:00:00.000Z' };
}

(async () => {
  /* ---- what is asked and checked ---- */
  {
    const a = app();
    const errors = a.gatErrorsFor(a.GAT_KINDS.greige.fields(), { invoice: ' ', rolls: '2.5', meters: '10.555' });
    same('a greige form says what to fix on each box', [errors.invoice, errors.supplier, errors.rolls, errors.meters],
      ['Please fill this in.', 'Please fill this in.', 'Enter a whole number, more than 0.', 'Enter meters, more than 0 (up to 2 decimals).']);
    ok('0 is not a quantity', !!a.gatErrorsFor(a.GAT_KINDS.accessory.fields(), { item: 'Zipper', quantity: '0' }).quantity);
    same('fabrics and mills are the ones on Master data', a.GAT_KINDS.greige.fields().filter(f => f.key === 'fabricType' || f.key === 'supplier').map(f => f.options), [['Greige Cambric 48'], ['Sample Mills']]);
    ok('a number reads as GIE 0004', a.gatLabel(4) === 'GIE 0004');
  }

  /* ---- the printer's challans ---- */
  {
    const a = app(), data = a.vlnForOffice(ORDERS()), choices = a.gatChoices(data, [], 'VND001');
    const one = choices.find(c => c.no === 'DC-1'), two = choices.find(c => c.no === 'DC-2');
    same('metres and pieces stay apart, each with its designs', [one.parts.meters.q, one.parts.meters.names, one.parts.pieces.q, one.parts.pieces.names], [100, ['Blue'], 40, ['Sage']]);
    same('a challan of running cloth has no pieces', [two.parts.meters.q, two.parts.pieces.q], [70.5, 0]);
    same('another printer sees none of them', a.gatChoices(data, [], 'VND002'), []);
    same('a challan on an open entry is not offered again; a finished one frees it', [
      a.gatChoices(data, [open(1, 'DC-1')], 'VND001').map(c => c.no), a.gatChoices(data, [open(1, 'DC-1', { status: 'GRN done' })], 'VND001').length], [['DC-2'], 2]);
    const byHand = open(1, '', { values: { invoice: 'DC-1, BOOK-9' } });
    same('a challan picked on one line is taken even when another line was by hand', a.gatChoices(data, [byHand], 'VND001').map(c => c.no), ['DC-2']);
    same('another printer’s entry takes none of them', a.gatChoices(data, [Object.assign(byHand, { vendorCode: 'VND002' })], 'VND001').length, 2);
    const line = a.gatPickedLine(choices, 'DC-1');
    same('choosing a challan fills its figures', [line.challan, line.meters, line.mDesigns, line.pieces, line.pDesigns, line.filled.meters], ['DC-1', '100', '1', '40', '1', '100']);
    same('choosing by hand fills nothing', a.gatPickedLine(choices, 'hand').filled, {});
  }

  /* ---- what the printer entry says ---- */
  {
    const a = app(), both = filled(a, ['DC-1', 'DC-2']);
    same('the totals of two challans', a.gatLineTotals(both), { invoice: 'DC-1, DC-2', meters: '170.5', mDesigns: '2', pieces: '40', pDesigns: '1' });
    const blue = ORDERS();
    delete blue[1].vSent.k4;   // DC-2 now carries Blue only, as DC-1 does
    const choices = a.gatChoices(a.vlnForOffice(blue), [], 'VND001');
    ok('a design on two challans is one design', a.gatLineTotals({ choices, lines: ['DC-1', 'DC-2'].map(no => a.gatPickedLine(choices, no)) }).mDesigns === '1');
    const taken = ORDERS();
    taken[0].lines[0].deliveries = [{ qty: 40, date: '06/12/2026' }];
    same('goods already received are no longer offered', a.gatChoices(a.vlnForOffice(taken), [], 'VND001').find(c => c.no === 'DC-1').parts.pieces, { q: 0, names: [] });
    both.lines[1].mDesigns = '5';
    ok('a count the guard typed over is added as typed', a.gatLineTotals(both).mDesigns === '6');
    ok('the challans are kept for the receiver', a.gatSentOf(both.lines) === 'DC-1,DC-2');
    const mixed = filled(a, ['DC-1', 'hand']);
    Object.assign(mixed.lines[1], { challan: 'BOOK-9', pieces: '10', pDesigns: '2' });
    same('any line by hand: no challans are named', [a.gatSentOf(mixed.lines), a.gatFormErrors(mixed)], ['', {}]);
    const empty = filled(a, ['', 'hand']);
    same('a line without a challan, and a hand line with nothing on it, are refused', Object.keys(a.gatFormErrors(empty)), ['0.pick', '1.challan', '1.meters']);
    same('the printer must be picked first', a.gatFormErrors({ kind: 'printer', values: {}, lines: [] }), { printer: 'Please fill this in.' });
    same('the stored entry has exactly the plan’s shape', a.gatDraft(filled(a, ['DC-1'])), { kind: 'printer', status: 'Open', flag: '', at: '2026-12-31T04:00:00.000Z', by: 'guard@x',
      vendorCode: 'VND001', sent: 'DC-1', values: { printer: 'Sample Printer', invoice: 'DC-1', meters: '100', mDesigns: '1', pieces: '40', pDesigns: '1' } });
    same('goods with no challan from a mill', a.gatDraft({ kind: 'accessory', values: { item: 'Zipper', quantity: ' 12 ' }, at: 'x' }),
      { kind: 'accessory', status: 'Open', flag: '', at: 'x', by: 'guard@x', vendorCode: '', sent: '', values: { item: 'Zipper', quantity: '12' } });
  }

  /* ---- the GIE number and saving ---- */
  const draft = more => Object.assign({ kind: 'accessory', status: 'Open', flag: '', at: 'T1', by: 'guard@x', vendorCode: '', sent: '', values: { item: 'Zipper', quantity: '1' } }, more);
  {
    const a = app({ entries: { 7: open(7, '') } });
    const saved = await a.gatSaveEntry(draft());
    same('the next number after the last one, saved as pt_gateEntries/<no>', [saved.no, a.writes.map(w => w[0]), a.db[8].no], [8, ['pt_gateEntries/8'], 8]);
    const b = app({ serverNo: () => 41 });
    ok('the server’s number is used', (await b.gatSaveEntry(draft())).no === 41);
    const c = app({ taken: [1, 2] });
    ok('a number another PC took is skipped, never written over', (await c.gatSaveEntry(draft())).no === 3);
    const d = app({ serverNo: () => 1, taken: [1] });
    ok('…also when the server keeps offering the taken one', (await d.gatSaveEntry(draft())).no === 2);
    const full = app({ taken: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] });
    ok('no free number is said aloud', await full.gatSaveEntry(draft()).then(() => false, e => /no free GIE number/.test(e.message)) && full.writes.length === 0);
    const e = app({ lostAnswer: true });
    const first = await e.gatSaveEntry(draft()).then(() => 'saved', () => 'failed');
    const again = await e.gatSaveEntry(draft());
    same('a second try after a lost answer finds the first entry and writes nothing more', [first, again.no, e.writes.length], ['failed', 1, 1]);
    const f = app({ entries: { 3: open(3, 'DC-1') } });
    const printerDraft = (sent, invoice) => draft({ kind: 'printer', vendorCode: 'VND001', sent, values: { invoice } });
    const refused = (made, entry) => made.gatSaveEntry(entry).then(() => false, err => /DC-1 is already on GIE 0003/.test(err.message) && made.writes.length === 0);
    ok('a challan another PC put on an open entry is refused', await refused(f, printerDraft('DC-2,DC-1', 'DC-2, DC-1')));
    ok('…also when a line by hand leaves the new entry naming none', await refused(f, printerDraft('', 'DC-1, BOOK-9')));
    ok('…and when the open entry had a line by hand', await refused(app({ entries: { 3: open(3, '', { values: { invoice: 'DC-1, BOOK-9' } }) } }), printerDraft('DC-1', 'DC-1')));
    const g = app({ entries: { 3: open(3, '', { kind: 'greige', vendorCode: '', values: { invoice: '17' } }) } });
    ok('two mills may use the same invoice number', (await g.gatSaveEntry(draft({ kind: 'greige', values: { invoice: '17' } }))).no === 4);
  }

  /* ---- the screens ---- */
  {
    const a = app({ entries: { 1: open(1, 'DC-1', { values: { printer: '<img src=x onerror=alert(1)>', invoice: 'DC-1', meters: '100', mDesigns: '1' } }),
      2: open(2, 'DC-2', { status: 'GRN done', flag: 'Running: gate wrote 100 m, received 90 m' }) } });
    a.gatRender(); await settle();
    same('the three kinds of goods', withClass(a.pane, 'gat-kind').map(textOf), ['Greige fabric', 'From printer', 'Accessories']);
    const rows = withClass(a.pane, 'gat-tr').slice(1).map(textOf);
    ok('newest first, with number and status', rows[0].startsWith('GIE 0002') && rows[0].includes('GIE flag') && rows[0].includes('received 90 m') && rows[1].includes('Waiting'), rows);
    ok('typed words reach the page as text, never as HTML', rows[1].includes('<img src=x') && !all(a.pane).some(x => x.tag === 'img') && all(a.pane).every(x => !x.html || x.tag === 'svg'));
    ok('the waiting count', textOf(a.pane).includes('1 waiting for the store'));
    ok('no price and no Receive button on the page', !/₹|rate|price|amount/i.test(textOf(a.pane)) && !all(a.pane).some(x => x.tag === 'button' && /^receive/i.test(textOf(x))));
    const none = app(); none.gatRender(); await settle();
    ok('an empty gate says so', textOf(none.pane).includes('No entry yet'));
    const bad = app({ readError: 'permission denied' }); bad.gatRender(); await settle();
    ok('a list that cannot be read says so, with a way to try again', textOf(bad.pane).includes('permission denied') && textOf(bad.pane).includes('Try again'));
  }
  {
    const a = app();
    await a.gatShowForm('printer'); await settle();
    const printer = byId(a.pane, 'gat-f-printer');
    same('printers from Masters and from the vendor orders', printer.kids.map(textOf), ['Choose…', 'Other Printer', 'Sample Printer']);
    printer.on.change({ target: { value: 'VND001' } });
    const pick = byId(a.pane, 'gat-f-pick-0');
    ok('the challan drop-down says what is on each', pick.kids.map(textOf).includes('DC-1 · 100 m and 40 pcs · Sage, Blue'), pick.kids.map(textOf));
    pick.on.change({ target: { value: 'DC-1' } });
    same('running and cutting prints are kept apart', all(a.pane).filter(x => x.tag === 'legend').map(textOf), ['Running prints', 'Cutting prints']);
    const meters = byId(a.pane, 'gat-f-meters-0');
    ok('a figure from the challan shows grey', meters.attrs.value === '100' && meters.className === 'gat-filled');
    meters.on.input({ target: Object.assign(meters, { value: '90' }) });
    ok('…until the guard types over it', meters.className === '');
    const button = withClass(a.pane, 'gat-btn')[0];
    const first = button.on.click(), second = button.on.click();
    ok('the button is off while saving', button.disabled === true);
    await first; await second; await settle();
    same('a double click saves once', a.writes.map(w => [w[0], w[1].values.meters, w[1].sent]), [['pt_gateEntries/1', '90', 'DC-1']]);
    ok('then the number is shown to write on the challan', textOf(a.pane).includes('GIE 0001') && textOf(a.pane).includes('Write this number on the challan.'));
  }
  {
    const a = app({ lostAnswer: true });
    await a.gatShowForm('accessory'); await settle();
    const button = withClass(a.pane, 'gat-btn')[0];
    await button.on.click();
    ok('an unfinished form is refused box by box and nothing is written', a.writes.length === 0 && withClass(a.pane, 'gat-err').length === 2);
    byId(a.pane, 'gat-f-item').on.change({ target: { value: 'Label' } });
    byId(a.pane, 'gat-f-quantity').on.input({ target: Object.assign(byId(a.pane, 'gat-f-quantity'), { value: '5' }) });
    await button.on.click();
    ok('a failed save says why and lets the guard press again', textOf(a.pane).includes('Not saved: Failed to fetch') && button.disabled === false);
    a.gatRender();
    ok('coming back to the tab keeps the form', !!byId(a.pane, 'gat-f-quantity'));
    await button.on.click(); await settle();
    ok('the second press saves nothing again', a.writes.length === 1 && textOf(a.pane).includes('GIE 0001'));
  }
  {
    ok('admins and Printed fabric in only', app({ me: { admin: true, tabs: [] } }).gatMay() && app().gatMay() && !app({ me: { admin: false, tabs: ['vend'] } }).gatMay());
  }

  /* ---- the database change (read only here: it is never run by a test) ---- */
  {
    const piece = name => SQL.slice(SQL.indexOf(`  ${name} := 'elsif`), SQL.indexOf("nl || '    ';", SQL.indexOf(`  ${name} := 'elsif`)));
    const save = piece('ins_save'), readRule = piece('ins_read');
    ok('only admins and Printed fabric in save a gate entry', SQL.includes("writers := staff || ' and (' || admin || ' or ' || chl || ')';") && /pt_gateEntries'' then' \|\| nl\s*\|\| '      if ' \|\| writers/.test(save));
    ok('the view-only box may read, never save', readRule.includes('readers') && !save.includes('readers'));
    const creates = SQL.slice(SQL.indexOf('  creates := '), SQL.indexOf('  ins_read := '));
    ok('a printer saves only by creating, under its own code', save.includes("if ' || own_code || ' and ' || creates || ' then"));
    ok('creating means a whole record where none exists', ['n = 3 and', "jsonb_typeof(p_new) = ''object''", "rt_value(array_to_string(s[1:3], ''/'')) is null"].every(x => creates.includes(x)), creates);
    ok('a new issue is Open and carries no reply', creates.includes("p_new ->> ''status'' = ''Open'' and not p_new ?| array[''reply'', ''replyAt'', ''replyBy'']"));
    ok('the change checks itself that a printer cannot overwrite or delete', SQL.includes("(null::jsonb)) v(r)") && SQL.includes("is distinct from false") && SQL.includes("sqlerrm <> 'undo 015 test record'"));
    ok('a printer reads only under its own code', readRule.includes("if n > 1 and ' || own_code"));
    ok('all three lists are told to the save engine', ["('pt_gateEntries', 'core.sync_raw', 2,", "('pt_vendorIssues', 'core.sync_raw', 3,", "('pt_vendorIssuePhotos', 'core.sync_raw', 3,"].every(t => SQL.replace(/''/g, "'").includes(t)));
    ok('the old rules are backed up first and the result is checked', SQL.indexOf('insert into core.rt_rights_backup') < SQL.indexOf('execute read_new') && SQL.includes('self-check FAILED'));
    const testRecord = /begin   -- a made-up record[\s\S]*?raise exception 'undo 015 test record';/;
    ok('it changes no stored data: the made-up record is raised away again', testRecord.test(SQL) && !/\b(insert into core\.sync|delete from|update |truncate|drop )/i.test(SQL.replace(testRecord, '').replace(/^--.*$/gm, '')));
  }

  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL: the suite stopped  -> ' + (e.stack || e)); process.exit(1); });
