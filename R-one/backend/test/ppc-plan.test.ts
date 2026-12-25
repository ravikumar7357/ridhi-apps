import { test } from 'node:test';
import assert from 'node:assert/strict';
import { savePpcPlan, checkPpcInput, planPpcLine, ppcKey, NO_PPC_RIGHT } from '../src/erp/actions/ppc-plan.ts';
import { fakeTx } from './fake-tx.ts';

const NOW = Date.parse('2026-12-03T06:00:00Z'), ISO = new Date(NOW).toISOString();

/** A fake database inside one transaction: rt_get / rt_cas / next_no, with writes kept apart until commit. */
function fakeDb(start: Record<string, any>, o: { changedBy?: string; counter?: number } = {}) {
  const store: Record<string, any> = JSON.parse(JSON.stringify(start));
  const counters: Record<string, number> = {};                 // one counter for each kind of number, as in the database
  let commits = 0;
  const tx = async <T>(work: (sql: any) => Promise<T>, email: string) => {
    assert.equal(email, 'ppc@x.com');
    const pending: Record<string, any> = {};
    const read = (p: string) => (p in pending ? pending[p] : store[p] ?? null);
    const sql = { query: async (t: string, p: any[]) => {
      if (t.includes('pg_advisory_xact_lock')) return [{}];
      if (t.includes('rt_get')) return [{ v: JSON.parse(JSON.stringify(read(p[0]))) }];
      if (t.includes('rt_cas')) {
        if (o.changedBy === p[0]) return [{ r: 'changed' }];
        if (JSON.stringify(read(p[0])) !== p[1]) return [{ r: 'changed' }];
        pending[p[0]] = JSON.parse(p[2]); return [{ r: '' }];
      }
      if (t.includes('next_no')) return [{ n: (counters[p[0]] = (counters[p[0]] ?? o.counter ?? 0) + 1) }];
      throw new Error('unexpected ' + t);
    } };
    const out = await work(sql);           // a throw here = rollback: pending is dropped
    Object.assign(store, pending); commits++;
    return out;
  };
  return { tx, store, commits: () => commits };
}
const deps = (db: ReturnType<typeof fakeDb>, perms: any = { tabs: ['flppc'] }) => ({ tx: db.tx as any, perms: async () => perms, now: () => NOW });

const KEY = ppcKey('po-1', 'sku.a');
const plan = (over: object = {}) => ({
  orderNo: 'PO-1', sku: 'SKU.A', qty: 10, route: 'inhouse', emb: null, outVendor: '',
  printer: { code: 'P1', name: 'Printer One', why: '' }, rufflePrinter: null,
  fabric: { name: 'Cotton', perPc: 2.5, metres: 0, how: 'master data' },
  acc: [{ code: 'BTN', what: 'Button', qty: 4 }], extra: [{ what: 'Lace', qty: 1, unit: 'm' }],
  print: { need: true, as: 'fabric' }, dates: { cut: '2026-12-05', qc: '2026-12-09', ready: '2026-12-12' }, note: '', gaps: [], ...over,
});
const line = (over: object = {}) => ({
  key: KEY, orderNo: 'PO-1', sku: 'sku.a', qty: 10, plan: plan(), expectAt: null as string | null,
  cover: { fab: 3, unit: 'm' as const, extra: { 0: 0.5 } }, prints: { body: true }, masterFabric: { name: 'Cotton', perPc: 2.5 }, ...over,
});
const base = { requestId: 'req-12345678' };
const NOVO = { running: [], cut: [] };                          // these items say no metres and no pieces: nothing for a Vendor Order

test('the line key is made as the page makes it', () => {
  assert.equal(KEY, 'PO-1__SKU_A');
});

test('good input saves the plan in the page shape, a print order under the next number and the reservation', async () => {
  const db = fakeDb({});
  const out = await savePpcPlan('ppc@x.com', { ...base, lines: [line({ reserve: { BTN: 40 } })],
    printNew: [{ orderNo: 'PO-1', printer: { code: 'P1', name: 'Printer One' }, items: { [KEY]: { sku: 'SKU.A', unit: 'm', metres: 25 } },
      vo: { channel: 'Amazon', running: [{ kind: 'running', lineId: 'ln_1', flowPart: KEY + '|body', sku: 'FAB', meters: 25, notes: 'PO-1 · SKU.A (PPC PRN-202612-009)' }], cut: [] } }] }, deps(db));
  assert.deepEqual([out.saved, out.printOrders, out.vendorOrders, out.reserved], [[KEY], ['PRN-202612-001'], ['VPO-261203-001'], [KEY]]);
  const r = db.store['pt_ppc/' + KEY];
  assert.deepEqual(r.fabric, { name: 'Cotton', perPc: 2.5, metres: 25, how: 'master data', fromPrinted: 3, printedUnit: 'm' });
  assert.deepEqual(r.extra[0], { what: 'Lace', qty: 1, unit: 'm', fromPrinted: 0.5 });
  assert.deepEqual(r.printer, { code: 'P1', name: 'Printer One', why: '' });
  assert.deepEqual([r.firstAt, r.at, r.lotAt, r.by, r.ruffleNoPrint, r.rufflePrinter], [ISO, ISO, ISO, 'ppc@x.com', false, null]);
  assert.equal('gaps' in r, false);
  assert.equal('changes' in r, false);
  assert.deepEqual(db.store['pt_accReserve/' + KEY], { orderNo: 'PO-1', sku: 'SKU.A', items: { BTN: 40 }, at: ISO, by: 'ppc@x.com', auto: true });
  assert.equal(db.store['pt_flowPrintOrders/PRN-202612-001'].printer.code, 'P1');
});

test('a re-plan records what changed and clears a fabric-ready with no challan', async () => {
  const old = { ...plan(), fabric: { name: 'Silk', perPc: 2.5, metres: 25 }, at: '2026-12-01T00:00:00.000Z', firstAt: '2026-12-01T00:00:00.000Z', by: 'a@x.com' };
  const db = fakeDb({ ['pt_ppc/' + KEY]: old, [`pt_flowDemand/${KEY}/fabricReady`]: { at: 'x' } });
  await savePpcPlan('ppc@x.com', { ...base, lines: [line({ expectAt: old.at })] }, deps(db));
  const r = db.store['pt_ppc/' + KEY];
  assert.deepEqual(r.changes, [{ at: ISO, by: 'ppc@x.com', fabric: ['Silk', 'Cotton'] }]);
  assert.equal(r.firstAt, old.firstAt);
  assert.equal(db.store[`pt_flowDemand/${KEY}/fabricReady`], null);
});

test('a locked line keeps the old fabric, route and printer; the change list is worked out as the page does', () => {
  const old = { ...plan(), fabric: { name: 'Silk', perPc: 2.5, metres: 25 }, at: '2026-12-01T00:00:00.000Z', by: 'a@x.com' };
  const out = planPpcLine(line({ locked: true, expectAt: old.at }), old, 'ppc@x.com', ISO) as any;
  assert.deepEqual(out.rec.fabric, { name: 'Silk', perPc: 2.5, metres: 25 });
  assert.deepEqual(out.rec.changes, [{ at: ISO, by: 'ppc@x.com', fabric: ['Silk', 'Cotton'] }]);
});

test('bad input is refused in plain words, nothing saved', async () => {
  assert.match(checkPpcInput({ ...base, lines: [] }), /Tick at least one line/);
  assert.match(checkPpcInput({ ...base, lines: [line({ key: 'X__Y' })] }), /does not match/);
  assert.match(checkPpcInput({ ...base, voNeeded: true, lines: [line()] }), /Vendor Order/);
  await assert.rejects(savePpcPlan('ppc@x.com', { ...base, lines: [line()], printNew: [{ orderNo: 'PO-1', printer: { code: 'P1', name: 'P' }, items: { [KEY]: { sku: 'SKU.A' } } }] }, deps(fakeDb({}))), /Vendor Order lines of this print order were not sent/);
  assert.match((planPpcLine(line({ plan: plan({ printer: null }) }), null, 'x', ISO) as any).error, /Which printer\?/);
  assert.match((planPpcLine(line({ needDir: true }), null, 'x', ISO) as any).error, /Which way is it printed\?/);
  assert.match((planPpcLine(line({ plan: plan({ route: 'outsource' }) }), null, 'x', ISO) as any).error, /Who makes it\?/);
  assert.match((planPpcLine(line({ plan: plan({ fabric: { name: '', perPc: 1 } }) }), null, 'x', ISO) as any).error, /Which fabric\?/);
  assert.match((planPpcLine(line({ plan: plan({ dates: { ready: '' } }) }), null, 'x', ISO) as any).error, /When is it ready\?/);
  assert.match((planPpcLine(line({ plan: plan({ dates: { cut: '2026-12-10', qc: '2026-12-09', ready: '2026-12-12' } }) }), null, 'x', ISO) as any).error, /QC date 2026-12-09 is before the Cut date 2026-12-10/);
  assert.match((planPpcLine(line({ plan: plan({ fabric: { name: 'Cotton', perPc: -1 } }) }), null, 'x', ISO) as any).error, /Metres \/ piece cannot be below 0/);
  assert.match((planPpcLine(line({ plan: plan({ fabric: { name: 'Cotton', perPc: 400 } }) }), null, 'x', ISO) as any).error, /^Not raised/);
  assert.ok('rec' in planPpcLine(line({ bigOk: true, plan: plan({ fabric: { name: 'Cotton', perPc: 400 } }) }), null, 'x', ISO));
  const db = fakeDb({});
  await assert.rejects(savePpcPlan('ppc@x.com', { ...base, lines: [line({ plan: plan({ dates: {} }) })] }, deps(db)), /When is it ready\?/);
  assert.equal(db.commits(), 0);
});

test('a changed compare-and-set undoes everything: no plan, no print order, no reservation', async () => {
  const db = fakeDb({}, { changedBy: 'pt_accReserve/' + KEY });
  await assert.rejects(savePpcPlan('ppc@x.com', { ...base, lines: [line({ reserve: { BTN: 40 } })],
    printNew: [{ orderNo: 'PO-1', printer: { code: 'P1', name: 'Printer One' }, items: { [KEY]: { sku: 'SKU.A' } }, vo: NOVO }] }, deps(db)), /changed by someone else — nothing was saved/);
  assert.equal(db.commits(), 0);
  assert.deepEqual(db.store, {});
});

test('a plan somebody else saved since the page opened is not written over', async () => {
  const db = fakeDb({ ['pt_ppc/' + KEY]: { ...plan(), at: '2026-12-02T00:00:00.000Z', by: 'b@x.com' } });
  await assert.rejects(savePpcPlan('ppc@x.com', { ...base, lines: [line({ expectAt: null })] }, deps(db)), /changed by someone else/);
  assert.equal(db.commits(), 0);
});

test('the same work sent twice does not double: no second print order, no second change', async () => {
  const db = fakeDb({});
  const x = { ...base, lines: [line({ reserve: { BTN: 40 } })], printNew: [{ orderNo: 'PO-1', printer: { code: 'P1', name: 'Printer One' }, items: { [KEY]: { sku: 'SKU.A' } }, vo: NOVO }] };
  await savePpcPlan('ppc@x.com', x, deps(db));
  const before = JSON.stringify(db.store);
  const again = await savePpcPlan('ppc@x.com', x, deps(db));
  assert.deepEqual([again.saved, again.same, again.printOrders, again.reserved], [[], [KEY], [], []]);
  assert.equal(JSON.stringify(db.store), before);
  assert.equal(db.store['pt_flowPrintOrders/PRN-202612-002'], undefined);
});

/* ---- 24 Dec: as the page does it ---- */
test('the plan the page showed, saved again unchanged, is a new save with a new time', async () => {
  const db = fakeDb({});
  await savePpcPlan('ppc@x.com', { ...base, lines: [line()] }, deps(db));
  const later = { ...deps(db), now: () => NOW + 60_000 };
  const out = await savePpcPlan('ppc@x.com', { requestId: 'req-again-0002', lines: [line({ expectAt: ISO })] }, later);
  assert.deepEqual([out.saved, out.same], [[KEY], []]);
  assert.deepEqual([db.store['pt_ppc/' + KEY].at, db.store['pt_ppc/' + KEY].firstAt], [new Date(NOW + 60_000).toISOString(), ISO]);
});

test('the page\'s own "ruffle not printed" is kept; a ruffle printer named beside it wins', () => {
  const r = (p: object) => (planPpcLine(line({ plan: plan(p) }), null, 'x', ISO) as any).rec;
  assert.equal(r({ ruffleNoPrint: true, rufflePrinter: null }).ruffleNoPrint, true);
  assert.equal(r({ rufflePrinter: { code: 'NOPRINT' } }).ruffleNoPrint, true);
  const named = r({ ruffleNoPrint: true, rufflePrinter: { code: 'P2', name: 'Two' } });
  assert.deepEqual([named.ruffleNoPrint, named.rufflePrinter], [false, { code: 'P2', name: 'Two' }]);
});

test('master data is matched as the page does, the printer keeps the reason the page gives, a long note is not cut', () => {
  const how = (master: object, p: object = {}) => (planPpcLine(line({ masterFabric: master, plan: plan(p) }), null, 'x', ISO) as any).rec.fabric.how;
  assert.equal(how({ name: 'cotton ', perPc: 2.503 }), 'master data');
  assert.equal(how({ name: 'Cotton', perPc: 0 }), 'master data');                                  // the master row has no cloth per piece
  assert.equal(how({ name: 'Cotton', perPc: 2.6 }), 'typed by PPC');
  assert.equal(how({ name: 'Silk', perPc: 2.5 }, { route: 'outsource', outVendor: 'Maker' }), 'master data');
  const old = { ...plan(), printer: { code: 'P9', name: 'Nine', why: 'set by challan RFD-1' }, at: 'x' };
  const rec = (planPpcLine(line({ plan: plan({ note: 'n'.repeat(1500) }) }), old, 'x', ISO) as any).rec;
  assert.deepEqual([rec.printer.why, rec.note.length], ['', 1500]);
  assert.match(checkPpcInput({ ...base, lines: [line({ plan: plan({ note: 'n'.repeat(5001) }) })] }), /note is too long/);
});

test('a plan from before routes, not printed, was Cutting: planned on Cutting again nothing has changed', () => {
  const p = { route: 'stitch', printer: null, print: { need: false } }, old: any = { ...plan(p), at: 'x' }; delete old.route;
  const out = planPpcLine(line({ plan: plan(p), prints: {} }), old, 'x', ISO) as any;
  assert.equal('changes' in out.rec, false);
});

test('accessories changed: the old reservation is let go and the new one made in one write, so it can be tried too', async () => {
  const old = { ...plan({ acc: [{ code: 'BTN', what: 'Button', qty: 9 }] }), at: '2026-12-01T00:00:00.000Z', by: 'a@x.com' };
  const start = { ['pt_ppc/' + KEY]: old, ['pt_accReserve/' + KEY]: { orderNo: 'PO-1', items: { BTN: 9 } } };
  const x = (reserve?: object) => ({ ...base, lines: [line({ expectAt: old.at, ...(reserve ? { reserve } : {}) })] });
  const db = fakeTx(start), d = { ...deps(fakeDb({})), tx: db.tx as any };
  assert.deepEqual((await savePpcPlan('ppc@x.com', x({ BTN: 4 }) as any, d)).reserved, [KEY]);
  assert.equal(db.calls.filter(c => c === 'rt_cas:pt_accReserve/' + KEY).length, 1);
  assert.deepEqual(db.store['pt_accReserve/' + KEY].items, { BTN: 4 });
  const none = fakeTx(start);
  await savePpcPlan('ppc@x.com', x() as any, { ...d, tx: none.tx as any });
  assert.equal(none.store['pt_accReserve/' + KEY], null);
});

test('a print order number that already exists is skipped, never written over', async () => {
  const db = fakeDb({ 'pt_flowPrintOrders/PRN-202612-001': { no: 'PRN-202612-001', old: true } });
  const out = await savePpcPlan('ppc@x.com', { ...base, lines: [line()], printNew: [{ orderNo: 'PO-1', printer: { code: 'P1', name: 'P' }, items: { [KEY]: { sku: 'SKU.A' } }, vo: NOVO }] }, deps(db));
  assert.deepEqual(out.printOrders, ['PRN-202612-002']);
  assert.deepEqual(db.store['pt_flowPrintOrders/PRN-202612-001'], { no: 'PRN-202612-001', old: true });
});

test('the same request twice with no memory writes once (print order for items that are not lines of this plan)', async () => {
  const db = fakeTx({});
  const d = { tx: db.tx as any, perms: async () => ({ tabs: ['flppc'] }), now: () => NOW };
  const x = { ...base, lines: [line()], printNew: [{ orderNo: 'PO-1', printer: { code: 'P1', name: 'P' }, items: { 'PO-1__OTHER': { sku: 'OTHER' } }, vo: NOVO }] };
  const a = await savePpcPlan('ppc@x.com', x, d);
  const before = JSON.stringify(db.store);
  const b = await savePpcPlan('ppc@x.com', x, d);
  assert.deepEqual([a.printOrders, b.printOrders, b.saved], [['PRN-202612-001'], ['PRN-202612-001'], []]);
  assert.equal(JSON.stringify(db.store), before);
});

test('rights: a vendor login or an account without the PPC page is refused before anything is read', async () => {
  const db = fakeDb({});
  await assert.rejects(savePpcPlan('ppc@x.com', { ...base, lines: [line()] }, deps(db, { vendor: true })), (e: any) => e.message === NO_PPC_RIGHT);
  await assert.rejects(savePpcPlan('ppc@x.com', { ...base, lines: [line()] }, deps(db, { tabs: ['qc'] })), (e: any) => e.message === NO_PPC_RIGHT);
  await assert.rejects(savePpcPlan('ppc@x.com', { ...base, lines: [line()] }, deps(db, {})), (e: any) => e.message === NO_PPC_RIGHT);   // no section at all: refused (was: allowed)
  await assert.rejects(savePpcPlan('ppc@x.com', { ...base, lines: [line()] }, deps(db, { mdbEdit: true })), (e: any) => e.message === NO_PPC_RIGHT);   // the master right alone is not the PPC page
  await assert.rejects(savePpcPlan('ppc@x.com', { ...base, lines: [line()] }, deps(db, null)), (e: any) => e.message === NO_PPC_RIGHT);
  assert.equal(db.commits(), 0);
});

test('master data: blank fields only, and only with the Master Database right', async () => {
  const start = { 'pt_masterDB/R1/fabric': 'Old', 'pt_masterDB/R1/consumption': '' };
  const m = [{ path: 'pt_masterDB/R1', fields: { fabric: 'Cotton', consumption: 2.5 } }];
  const db = fakeDb(start);
  assert.equal((await savePpcPlan('ppc@x.com', { ...base, lines: [line()], master: m }, deps(db))).master, 'no right');
  const db2 = fakeDb(start);
  assert.equal((await savePpcPlan('ppc@x.com', { ...base, lines: [line()], master: m }, deps(db2, { tabs: ['flppc'], mdbEdit: true }))).master, 'saved');
  assert.deepEqual([db2.store['pt_masterDB/R1/fabric'], db2.store['pt_masterDB/R1/consumption'], db2.store['pt_masterDB/R1/updatedBy']], ['Old', 2.5, 'ppc@x.com · PPC']);
});
