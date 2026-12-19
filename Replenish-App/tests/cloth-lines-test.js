/* CLOTH RECEIVED, LINE BY LINE (Ravi, 17 Dec): "orders which the vendor has sent and we have received in should not show in the
 * transit", and "when the vendor clicks cloth received against the order then the transit should also remove those lines".
 *   - Greige Desk In transit: a line drops when its copy is received, the printer pressed its line, or the printed goods are back
 *     (receipts on the challan); a part-received line and an untouched line stay; a cancelled challan never counts
 *   - the printer's portal: the button marks ONLY that order's lines (plCopyMarkLines); the last line marks the whole copy
 *   - cloth sent for an order the printer has no row for is not shown to him (Ravi, 18 Dec)
 *   - with the switch off (localStorage clothLines), everything is as before: a copy is received as a whole
 * Loads the real flow-challan.js (the rule), printer-ledger-core.js (the save) and printer-cloth.js (the screen) with an
 * in-memory database. Made-up printers, orders and fabrics only.
 *   node tests/cloth-lines-test.js
 *   CH_FILE / PL_FILE / PCL_FILE=<broken copy of that file> node tests/cloth-lines-test.js   (must FAIL: the teeth run) */
const fs = require('fs'), vm = require('vm'), path = require('path');
const APP = path.join(__dirname, '..', 'src', 'app');
const read = (env, rel) => fs.readFileSync(process.env[env] ? path.resolve(process.env[env]) : path.join(APP, rel), 'utf8');
let pass = 0, fail = 0;
const ok = (name, cond, info) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (info ? ' -- ' + info : '')); } };

const key = (o, s) => (String(o).toUpperCase() + '__' + String(s).toUpperCase()).replace(/[.#$\[\]\/]/g, '_');
const P1 = { code: 'P1', name: 'Bagru Prints' }, NO = 'RFD-202612-100', COPY = `pt_vendorChallans/P1/${NO}`, STAMP = { at: '2026-12-10T10:00:00Z', by: 'p1@test' };
const lineA = { orderNo: 'SHP-1', sku: 'AAA', fabric: 'Sheeting 62', pcs: 1, metres: 2.8, unit: 'pcs' };
const lineB = { orderNo: 'SHP-2', sku: 'BBB', fabric: 'Sheeting 62', pcs: 2, metres: 5.6, unit: 'pcs' };
const copy = extra => Object.assign({ kind: 'cloth', no: NO, date: '2026-12-04', vendor: P1, lines: [lineA, lineB], metres: 8.4 }, extra);
/** Our challan record for the same lines, with what staff have booked back so far: back = { <key>: pieces }. */
const ourChallan = back => ({ no: NO, lines: [{ key: key('SHP-1', 'AAA'), pcs: 1, unit: 'pcs' }, { key: key('SHP-2', 'BBB'), pcs: 2, unit: 'pcs' }], receipts: { r0: { items: back } } });

function makeWorld(switchOn, stored) {
  const db = { [COPY]: stored || copy() }, w = { db, cas: 0, beforeCas: null, drawn: 0 };
  const ctx = {
    console: { warn() {}, log() {}, error() {} }, ME: { admin: false, email: 'p1@test' }, NAV_IS_VENDOR: true, VP: { code: 'P1', rows: [] }, document: undefined,
    localStorage: { getItem: k => (k === 'clothLines' ? (switchOn ? '1' : '0') : null) },
    esc: s => String(s == null ? '' : s), nf: n => String(+n || 0), toast() {}, renderVp() { w.drawn++; }, ptList: o => Object.values(o || {}),
    flowKey: key, flowFabKey: s => String(s || '').trim().toUpperCase(), voLines: o => o.lines || [],
    FLOW: { ch: {}, cloth: { P1: { [NO]: stored || copy() } } },
    flowChSent: l => (l.unit === 'pcs' ? +l.pcs || 0 : +l.metres || 0),
    flowChRecv: c => { const out = {}; Object.values(c.receipts || {}).forEach(r => Object.entries(r.items || {}).forEach(([k, q]) => { out[k] = (out[k] || 0) + q; })); return out; },
    ptGet: async p => (db[p] === undefined ? null : JSON.parse(JSON.stringify(db[p]))),
    ptCas: async (p, expect, next) => {
      w.cas++; if (w.beforeCas) { const f = w.beforeCas; w.beforeCas = null; f(p); }
      if (JSON.stringify(db[p] === undefined ? null : db[p]) !== JSON.stringify(expect == null ? null : expect)) return 'changed';
      db[p] = JSON.parse(JSON.stringify(next)); return '';
    },
  };
  vm.createContext(ctx);
  const ch = read('CH_FILE', 'flow/flow-challan.js');
  vm.runInContext(read('PL_FILE', 'inventory/printer-ledger-core.js') + '\n' + read('CH_FILE', 'flow/flow-challan.js') + '\n' + read('PCL_FILE', 'vendors/portal/printer-cloth.js')
    + '\n;globalThis.__X = { plCopyMarkLines, flowClothInTransit, flowClothArrived, pclReceive, pclLineHtml, pclLineNote, pclSection, PCL, flowSwitchOn, flowClothSaveFlags };', Object.assign(ctx, { ptGet: ctx.ptGet }));
  w.X = ctx.__X; w.ctx = ctx;
  return w;
}
const transitNos = (w, fab) => w.X.flowClothInTransit(fab || 'Sheeting 62', '2026-12-01').map(x => x.orderNo + '/' + x.sku).join();

(async () => {
  console.log('== Greige Desk: In transit to printers, line by line ==');
  {
    const w = makeWorld(true); w.ctx.FLOW.ch[NO] = ourChallan({});
    ok('nothing marked, nothing back: both lines are in transit', transitNos(w) === 'SHP-1/AAA,SHP-2/BBB', transitNos(w));
  }
  {
    const w = makeWorld(true); w.ctx.FLOW.ch[NO] = ourChallan({ [key('SHP-1', 'AAA')]: 1 });
    ok('the printed piece of one line is back with us: that line leaves, the other stays', transitNos(w) === 'SHP-2/BBB', transitNos(w));
  }
  {
    const w = makeWorld(true); w.ctx.FLOW.ch[NO] = ourChallan({ [key('SHP-2', 'BBB')]: 1 });
    ok('only part of a line is back (1 of 2 pieces): it stays in transit', /SHP-2\/BBB/.test(transitNos(w)), transitNos(w));
  }
  {
    const w = makeWorld(true, copy({ receivedLines: { [key('SHP-1', 'AAA')]: STAMP } })); w.ctx.FLOW.ch[NO] = ourChallan({});
    ok('the printer pressed Cloth received on one order\'s line: only that line leaves', transitNos(w) === 'SHP-2/BBB', transitNos(w));
  }
  {
    const w = makeWorld(true, copy({ received: STAMP })); w.ctx.FLOW.ch[NO] = ourChallan({});
    ok('the whole copy received: nothing in transit (as always)', transitNos(w) === '');
  }
  {
    const w = makeWorld(true); w.ctx.FLOW.ch[NO] = Object.assign(ourChallan({}), { cancelled: { at: 'x' } });
    ok('a cancelled challan is not in transit', transitNos(w) === '');
  }
  {
    const w = makeWorld(true); w.ctx.FLOW.ch = {};
    ok('our challans not read (printer sign-in): goods-back cannot be told, the line stays in transit rather than vanish', transitNos(w) === 'SHP-1/AAA,SHP-2/BBB');
  }
  {
    const w = makeWorld(false); w.ctx.FLOW.ch[NO] = ourChallan({ [key('SHP-1', 'AAA')]: 1 });
    ok('SWITCH OFF: goods back does not clear the line (as before)', transitNos(w) === 'SHP-1/AAA,SHP-2/BBB', transitNos(w));
  }
  {
    const w = makeWorld(false, copy({ receivedLines: { [key('SHP-1', 'AAA')]: STAMP } }));
    ok('SWITCH OFF: a line mark is ignored; only the whole copy counts', transitNos(w) === 'SHP-1/AAA,SHP-2/BBB');
  }

  {
    const w = makeWorld(true); w.ctx.FLOW.ch[NO] = ourChallan({});
    w.ctx.flowVsOfKey = (k, ruffle, unit) => (k === key('SHP-1', 'AAA') && unit === 'pcs' ? 1 : null);   // the printer put 1 piece as sent
    ok('the printer has recorded the printed goods as sent (Vendor sent): that line leaves, though we have not received it', transitNos(w) === 'SHP-2/BBB', transitNos(w));
    w.ctx.flowVsOfKey = () => 0;
    ok('…the printer has recorded nothing: it stays', transitNos(w) === 'SHP-1/AAA,SHP-2/BBB');
  }
  {
    const w = makeWorld(false); w.ctx.flowVsOfKey = () => 5;
    ok('SWITCH OFF: what the printer sent does not clear the line (as before)', transitNos(w) === 'SHP-1/AAA,SHP-2/BBB');
  }

  console.log('\n== The save: plCopyMarkLines ==');
  {
    const w = makeWorld(true);
    ok('one line marked: stored under receivedLines, the copy itself is not yet received', await w.X.plCopyMarkLines('P1', NO, [key('SHP-1', 'AAA')], STAMP) === ''
      && !!w.db[COPY].receivedLines[key('SHP-1', 'AAA')] && !w.db[COPY].receivedLines[key('SHP-2', 'BBB')] && !w.db[COPY].received);
    ok('the last line marked: the whole copy is received too (old readers see it)', await w.X.plCopyMarkLines('P1', NO, [key('SHP-2', 'BBB')], { at: 'later', by: 'p1@test' }) === '' && !!w.db[COPY].received);
    const before = w.cas;
    ok('pressing again is the same result and writes nothing', await w.X.plCopyMarkLines('P1', NO, [key('SHP-1', 'AAA')], STAMP) === '' && w.cas === before);
  }
  {
    const w = makeWorld(true, copy({ cancelled: STAMP }));
    const er = await w.X.plCopyMarkLines('P1', NO, [key('SHP-1', 'AAA')], STAMP);
    ok('a cancelled copy refuses, in words, and nothing is written', /was cancelled/.test(er) && !w.db[COPY].receivedLines);
  }
  {
    const w = makeWorld(true);
    w.beforeCas = p => { w.db[p].receivedLines = { [key('SHP-2', 'BBB')]: STAMP }; };   // someone else marks the other line first
    ok('two presses at the same moment both land (retry on a fresh read)', await w.X.plCopyMarkLines('P1', NO, [key('SHP-1', 'AAA')], STAMP) === ''
      && !!w.db[COPY].receivedLines[key('SHP-1', 'AAA')] && !!w.db[COPY].receivedLines[key('SHP-2', 'BBB')] && !!w.db[COPY].received, JSON.stringify(w.db[COPY]));
  }
  {
    const w = makeWorld(true);
    ok('a copy that never saved says so', /not in your list/.test(await w.X.plCopyMarkLines('P1', 'RFD-NOPE', [key('SHP-1', 'AAA')], STAMP)));
  }

  console.log('\n== The printer\'s portal ==');
  const rowFor = (order, sku, extra) => Object.assign({ id: 'o-' + order, lines: [{ flowPart: `${key(order, sku)}|sku` }] }, extra);
  {
    const w = makeWorld(true), X = w.X;
    w.ctx.VP.rows = [rowFor('SHP-1', 'AAA'), rowFor('SHP-2', 'BBB')]; X.PCL.rows = [copy()]; X.PCL.code = 'P1';
    const htmlA = X.pclLineHtml(w.ctx.VP.rows[0], w.ctx.VP.rows[0].lines[0]);
    ok('each order\'s row has its own button, which names only its own line', /data-pclkeys="SHP-1__AAA"/.test(htmlA) && !/SHP-2__BBB/.test(htmlA), htmlA);
    ok('pressing it answers ok and marks that line only', await X.pclReceive(NO, [key('SHP-1', 'AAA')]) === '' && !!w.db[COPY].receivedLines[key('SHP-1', 'AAA')] && !w.db[COPY].receivedLines[key('SHP-2', 'BBB')]);
    const after = X.pclLineHtml(w.ctx.VP.rows[0], w.ctx.VP.rows[0].lines[0]), other = X.pclLineHtml(w.ctx.VP.rows[1], w.ctx.VP.rows[1].lines[0]);
    ok('that row now says received, with no button; the other row still says in transit with its button', /✓ 1 pcs received/.test(after) && !/data-pclrecv/.test(after) && /in transit/.test(other) && /data-pclrecv/.test(other), after + other);
    ok('the Greige Desk\'s own copy of the cloth list is updated at once', w.ctx.FLOW.cloth.P1[NO].receivedLines && transitNos(w) === 'SHP-2/BBB', transitNos(w));
    ok('the other line pressed too: the copy is received', await X.pclReceive(NO, [key('SHP-2', 'BBB')]) === '' && !!w.db[COPY].received && transitNos(w) === '');
  }
  {
    const w = makeWorld(true), X = w.X, row = rowFor('SHP-1', 'AAA', { flowProg: { items: { [key('SHP-1', 'AAA')]: { given: 1, back: 1 } } } });
    w.ctx.VP.rows = [row]; X.PCL.rows = [copy()]; X.PCL.code = 'P1';
    const html = X.pclLineHtml(row, row.lines[0]);
    ok('goods already back on the printer\'s order progress: the row says received and offers no button', /✓ 1 pcs received/.test(html) && !/data-pclrecv/.test(html), html);
    const half = rowFor('SHP-1', 'AAA', { flowProg: { items: { [key('SHP-1', 'AAA')]: { given: 2, back: 1 } } } });
    ok('…but only part back: still in transit, button stays', /in transit/.test(X.pclLineHtml(half, half.lines[0])));
  }
  {
    const w = makeWorld(false), X = w.X, row = rowFor('SHP-1', 'AAA');
    w.ctx.VP.rows = [row]; X.PCL.rows = [copy()]; X.PCL.code = 'P1';
    const html = X.pclLineHtml(row, row.lines[0]);
    ok('SWITCH OFF: the button has no line keys, and the press marks the whole copy as before', !/data-pclkeys/.test(html) && await X.pclReceive(NO, [key('SHP-1', 'AAA')]) === '' && !!w.db[COPY].received && !w.db[COPY].receivedLines);
  }

  {
    const w = makeWorld(true), X = w.X, row = rowFor('SHP-1', 'AAA', { vSent: { b1: { qty: 1 } } });
    w.ctx.vpVsOf = o => Object.values(o.vSent || {}); w.ctx.vpVsSum = list => list.reduce((a, b) => a + (+b.qty || 0), 0);
    w.ctx.VP.rows = [row]; X.PCL.rows = [copy()]; X.PCL.code = 'P1';
    const html = X.pclLineHtml(row, row.lines[0]);
    ok('the printer has put the goods as sent: its row says received, with no button', /✓ 1 pcs received/.test(html) && !/data-pclrecv/.test(html), html);
    const none = rowFor('SHP-1', 'AAA');
    ok('…nothing sent yet: still in transit with the button', /in transit/.test(X.pclLineHtml(none, none.lines[0])));
  }

  console.log('\n== Every order table shows the line\'s cloth (Ravi, 18 Dec) ==');
  for (const on of [true, false]) {
    const w = makeWorld(on), X = w.X, row = rowFor('SHP-1', 'AAA');
    w.ctx.VP.rows = [row]; X.PCL.rows = [copy()]; X.PCL.code = 'P1';
    const note = X.pclLineNote(row, row.lines[0]);
    ok(on ? 'SWITCH ON: the note is the line\'s cloth, in transit with its button' : 'SWITCH OFF: no note, the tables stay as they were',
      on ? note === X.pclLineHtml(row, row.lines[0]) && /in transit/.test(note) : note === '', note);
  }
  {
    const body = (env, rel, name) => { const s = read(env, rel), i = s.indexOf('function ' + name + '('); return i < 0 ? '' : s.slice(i, s.indexOf('\nfunction ', i + 1)); };
    ok('the Custom orders table puts the note under the order number', /pclLineNote\(o, l\)/.test(body('VP_FILE', 'vendors/portal/vendor-portal.js', 'vpCustomSheet')));
    ok('the office\'s Printer\'s view puts it there too', /pclLineNote\(o, l\)/.test(body('PR_FILE', 'vendors/portal/printer-receive.js', 'vprGridLine')));
  }

  console.log('\n== Cloth for an order not on the printer\'s list is not shown to him (Ravi, 18 Dec) ==');
  {
    const w = makeWorld(true), X = w.X;
    w.ctx.VP.code = 'P1'; w.ctx.VP.rows = [rowFor('SHP-1', 'AAA')]; X.PCL.rows = [copy()]; X.PCL.code = 'P1';   // no row for SHP-2/BBB
    const html = X.pclSection('');
    ok('the portal lists no cloth for an order he does not have', !/SHP-2/.test(html) && !/no order on your list/.test(html), html);
    ok('…and his own order still shows its cloth under it', /in transit/.test(X.pclLineHtml(w.ctx.VP.rows[0], w.ctx.VP.rows[0].lines[0])));
  }

  console.log('\n== The cloth switches are on for everybody unless switched off (Ravi, 18 Dec: "put it live now with switch on") ==');
  {
    const w = makeWorld(true), store = {};
    w.ctx.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
    const on = name => w.X.flowSwitchOn(name);
    ok('nothing set on this PC and nothing in config/flags: on', on('clothLines') && on('closedRecv') && on('chGuard'));
    w.X.flowClothSaveFlags({ chGuard: false });
    ok('config/flags chGuard = false: off from the next page load, the other two stay on', !on('chGuard') && on('clothLines') && on('closedRecv'));
    store.chGuard = '1';
    ok('…one PC can still force it on for itself', on('chGuard'));
    delete store.chGuard; store.clothLines = '0';
    ok('one PC can switch one off for itself', !on('clothLines'));
    w.X.flowClothSaveFlags({ chGuard: true });
    ok('config/flags set back to true (or removed): on again', on('chGuard') && !('chGuardFlag' in store));
    w.X.flowClothSaveFlags({ closedRecv: 'off', clothLines: 0 });
    ok('"off" and 0 in config/flags also mean off', !on('closedRecv') && store.clothLinesFlag === '0');
    w.ctx.localStorage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
    let threw = false; try { w.X.flowClothSaveFlags({ chGuard: false }); } catch (e) { threw = true; }
    ok('a browser that blocks saved settings: on, and nothing throws', on('chGuard') && !threw);
    const auth = fs.readFileSync(path.join(APP, 'core', 'auth.js'), 'utf8');
    ok('sign-in passes config/flags to the cloth switches', /flowClothSaveFlags\(d\)/.test(auth));
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  FAIL threw ' + (e.stack || e)); process.exit(1); });
