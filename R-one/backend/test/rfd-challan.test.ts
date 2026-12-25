import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkInput, challanNo, challanChanges, makeRfdChallan } from '../src/erp/actions/rfd-challan.ts';
import { erpDoor } from '../src/erp/door.ts';
import { RepeatGuard } from '../src/erp/actions/rfd-challan.ts';
import { fakeTx } from './fake-tx.ts';

const NOW = Date.parse('2026-11-28T10:00:00Z');
const good = () => ({
  requestId: 'req-0001-abcd', date: '2026-11-28', orderNo: 'PO-77', vendor: { code: 'V9', name: 'Sharma Prints' }, note: ' van 12 ',
  lines: [
    { key: 'PO-77__RPC1', sku: 'RPC1', item: 'Cushion', fabric: 'Cotton 60', pcs: 0, metres: 12.345 },
    { key: 'PO-77__RPC2', sku: 'RPC2', fabric: 'Cotton 60', pcs: 0, metres: 8 },
    { key: 'PO-77__RPC2', ruffleOnly: true, sku: 'RPC2', fabric: 'Voile', pcs: 0, metres: 3 },
  ],
  setPrinter: ['PO-77__RPC2'],
});
const depsOf = (db: ReturnType<typeof fakeTx>) => ({ tx: db.tx, now: () => NOW });

test('input checks: each problem gets a plain message', () => {
  assert.equal(checkInput(good()), '');
  assert.match(checkInput({ ...good(), requestId: '' }), /request has no id/);
  assert.match(checkInput({ ...good(), date: '28/11/2026' }), /2026-11-28/);
  assert.match(checkInput({ ...good(), vendor: { code: ' ' } }), /vendor/);
  assert.match(checkInput({ ...good(), lines: [] }), /at least one line/);
  assert.match(checkInput({ ...good(), lines: [{ key: 'a/b', sku: 'X', pcs: 1, metres: 1 }] }), /proper key/);
  assert.match(checkInput({ ...good(), lines: [{ key: 'k', sku: 'X', pcs: 1.5, metres: 1 }] }), /whole number/);
  assert.match(checkInput({ ...good(), lines: [{ key: 'k', sku: 'X', pcs: 0, metres: 0 }] }), /nothing to send/);
  assert.match(checkInput({ ...good(), lines: [{ key: 'k', sku: 'X', ruffleOnly: true, pcs: 0, metres: 0 }] }), /ruffle/);
  assert.match(checkInput({ ...good(), lines: [{ key: 'k', sku: 'X', pcs: 1, metres: 1 }, { key: 'k', sku: 'X', pcs: 1, metres: 1 }] }), /twice/);
  assert.match(checkInput({ ...good(), setPrinter: ['other'] }), /only be set for a line on this challan/);
});

test('numbers look like today: RFD-202611-007, TRFD- for test orders', () => {
  assert.equal(challanNo(false, '2026-11-28', 7), 'RFD-202611-007');
  assert.equal(challanNo(true, '2026-12-01', 12), 'TRFD-202612-012');
});

test('the changes are the same records the page writes today', () => {
  const { challan, changes } = challanChanges(good() as any, 'RFD-202611-001', 'a@x.com', '2026-11-28T10:00:00.000Z');
  assert.deepEqual(changes.map(c => c.p), [
    'pt_flowChallans/RFD-202611-001',
    'pt_ppc/PO-77__RPC2/printer',
    'pt_flowDemand/PO-77__RPC1/fabricReady',
    'pt_flowDemand/PO-77__RPC2/fabricReady',   // the ruffle-only line is on the challan but marks no demand
    'pt_vendorChallans/V9/RFD-202611-001',     // the printer's own copy (24 Dec)
  ]);
  assert.equal((challan as any).note, 'van 12');
  assert.equal((challan as any).lines[0].metres, 12.35);
  assert.equal((challan as any).lines[2].ruffleOnly, true);
  assert.deepEqual((changes[2].v as any).challan, 'RFD-202611-001');
  assert.equal((changes[1].v as any).why, 'set by challan RFD-202611-001');
});

test('one transaction: number, challan written create-only, then the line marks', async () => {
  const db = fakeTx();
  const r = await makeRfdChallan('a@x.com', good() as any, depsOf(db));
  assert.equal(r.no, 'RFD-202611-001');
  assert.equal(r.repeat, false);
  assert.deepEqual(db.calls, ['lock', 'rt_get:pt_flowChallans', 'rt_get:pt_vendorOrders/V9', 'rt_get:pt_ppc/PO-77__RPC2/printer', 'next_no', 'rt_cas:pt_flowChallans/RFD-202611-001', 'rt_cas:pt_ppc/PO-77__RPC2/printer', 'rt_save']);
  assert.equal(db.commits(), 1);
  assert.ok(db.store['pt_flowChallans/RFD-202611-001'].requestKey);
  assert.ok(db.store['pt_flowDemand/PO-77__RPC1/fabricReady']);
});

test('all or nothing: when the line marks are refused, the challan is not saved either', async () => {
  const db = fakeTx({}, { failSave: 'rt_save: permission denied' });
  await assert.rejects(makeRfdChallan('a@x.com', good() as any, depsOf(db)), /permission denied/);
  assert.deepEqual(Object.keys(db.store), []);
});

test('a line without a printer gets this one only while its plan has none (25 Dec); nothing is saved otherwise', async () => {
  const P = 'pt_ppc/PO-77__RPC2/printer', blank = { code: '', why: 'later' };
  const db = fakeTx({ [P]: blank }); await makeRfdChallan('a@x.com', good() as any, depsOf(db));
  assert.deepEqual(db.store[P], { code: 'V9', name: 'Sharma Prints', why: 'set by challan RFD-202611-001' });
  for (const [d, re] of [[fakeTx({ [P]: { code: 'P2', name: 'Second Prints' } }), /RPC2 is planned for Second Prints now/], [fakeTx({}, { changed: [P] }), /given a printer by someone else/]] as any[]) {
    await assert.rejects(makeRfdChallan('a@x.com', good() as any, depsOf(d)), re);
    assert.equal(d.commits(), 0);
  }
});

test('a number made the old way is skipped, never written over', async () => {
  const db = fakeTx({ 'pt_flowChallans/RFD-202611-001': { no: 'RFD-202611-001' }, 'pt_flowChallans/RFD-202611-002': { no: 'RFD-202611-002' } });
  const r = await makeRfdChallan('a@x.com', good() as any, depsOf(db));
  assert.equal(r.no, 'RFD-202611-003');
  assert.deepEqual(db.store['pt_flowChallans/RFD-202611-001'], { no: 'RFD-202611-001' });
});

test('SAFE TO REPEAT FOR GOOD (3 Dec): the same request again — no memory, as after a restart — makes no second challan', async () => {
  const db = fakeTx();
  const a = await makeRfdChallan('a@x.com', good() as any, depsOf(db));
  const b = await makeRfdChallan('a@x.com', good() as any, depsOf(db));
  assert.deepEqual([b.no, b.repeat], [a.no, true]);
  assert.equal(Object.keys(db.store).filter(k => k.startsWith('pt_flowChallans/')).length, 1);
  const c = await makeRfdChallan('a@x.com', { ...good(), requestId: 'req-0002-other' } as any, depsOf(db));   // a new request is a new challan
  assert.equal(c.no, 'RFD-202611-002');
  const d = await makeRfdChallan('b@x.com', good() as any, depsOf(db));                                        // another person, same id: their own
  assert.equal(d.repeat, false);
});

test('a challan dated after today in India is refused', async () => {
  const db = fakeTx();
  await assert.rejects(makeRfdChallan('a@x.com', { ...good(), date: '2026-11-29' } as any, depsOf(db)), /after today/);
  assert.deepEqual(db.calls, []);
});

test('bad input never reaches the database', async () => {
  const db = fakeTx();
  await assert.rejects(makeRfdChallan('a@x.com', { ...good(), lines: [] } as any, depsOf(db)), /at least one line/);
  assert.deepEqual(db.calls, []);
});

/* ---- 24 Dec: what the page has come to write since 28 Nov ---- */
test('the printer\'s copy: its order, unit and total; a held one names the size; none for a test order', () => {
  const x: any = { ...good(), setPrinter: [], orderNo: 'PO-77, PO-78', orders: ['PO-77', 'PO-78'], lines: [
    { key: 'PO-77__RPC1', sku: 'RPC1', fabric: 'Cotton 60', pcs: 0, metres: 12.345, print: { kind: 'fabric' } },
    { key: 'PO-78__CPC1', sku: 'CPC1', orderNo: 'PO-78', fabric: 'Sheeting', pcs: 20, metres: 40, print: { kind: 'sku' }, cutSize: '60x90' },
    { key: 'PO-78__RPC9', sku: 'RPC9', pcs: 0, metres: 0, extras: [{ code: 'LSB', metres: 4 }] }] };
  const last = (y: any, no = 'RFD-202611-001') => challanChanges(y, no, 'a@x.com', '2026-11-28T10:00:00.000Z').changes.at(-1) as any;
  assert.equal(checkInput(x), '');
  assert.deepEqual(last(x).v, { kind: 'cloth', no: 'RFD-202611-001', date: '2026-11-28', vendor: { code: 'V9', name: 'Sharma Prints' }, metres: 52.35, at: '2026-11-28T10:00:00.000Z', by: 'a@x.com', lines: [
    { orderNo: 'PO-77', sku: 'RPC1', fabric: 'Cotton 60', pcs: 0, metres: 12.35, unit: 'm' }, { orderNo: 'PO-78', sku: 'CPC1', fabric: 'Sheeting', pcs: 20, metres: 40, unit: 'pcs' }] });
  const held = last({ ...x, fromPrinterStock: true, lines: [{ ...x.lines[1], sizeKey: '60X90' }] }).v;
  assert.deepEqual([held.kind, held.lines[0].sizeKey, 'unit' in held.lines[0]], ['held', '60X90', false]);
  assert.match(last({ ...x, test: true }, 'TRFD-202611-001').p, /^pt_flowDemand\//);
});

test('where it came from and what a line carries stay on the challan; a hand-placed order\'s line marks no demand', () => {
  const x: any = { ...good(), setPrinter: [], from: 'Greige Desk inventory', fromCut: 'GC-1', fromCutNos: ['GC-1', 'GC-2'],
    lines: [{ key: 'vo|vpo_1|ln_1', vo: true, sku: 'LSB', orderNo: 'VPO-1', fabric: 'Cambric', pcs: 0, metres: 9 }] };
  assert.equal(checkInput(x), '');
  const { challan, changes } = challanChanges(x, 'RFD-202611-001', 'a@x.com', 'T') as any;
  assert.deepEqual([challan.from, challan.fromCut, challan.fromCutNos, challan.lines[0].vo, challan.lines[0].orderNo], ['Greige Desk inventory', 'GC-1', ['GC-1', 'GC-2'], true, 'VPO-1']);
  assert.deepEqual(changes.map((c: any) => c.p), ['pt_flowChallans/RFD-202611-001', 'pt_vendorChallans/V9/RFD-202611-001']);
});

test('the printer\'s hold is lifted on the lines this cloth is for, and on no other', async () => {
  const L = (flowPart: string, more = {}) => ({ flowPart, awaitRfd: true, rfdGate: true, ...more });
  const db = fakeTx({ 'pt_vendorOrders/V9/vpo_1': { id: 'vpo_1', lines: [L('PO-77__OTHER|body+PO-77__RPC1|body'), L('PO-99__X|body'), L('PO-77__RPC2|ruffle'), { flowPart: 'PO-77__RPC2|body' }] },
    ...Object.fromEntries([0, 1, 2].map(i => [`pt_vendorOrders/V9/vpo_1/lines/${i}/awaitRfd`, true])) });
  await makeRfdChallan('a@x.com', good() as any, depsOf(db));
  assert.deepEqual([0, 1, 2].map(i => db.store[`pt_vendorOrders/V9/vpo_1/lines/${i}/awaitRfd`]), [null, true, null]);
  // the order was written again meanwhile: that line stays held, the challan stands
  const db2 = fakeTx({ 'pt_vendorOrders/V9/vpo_1': { id: 'vpo_1', lines: [L('PO-77__RPC1|body')] } }, { changed: ['pt_vendorOrders/V9/vpo_1/lines/0/awaitRfd'] });
  assert.equal((await makeRfdChallan('a@x.com', good() as any, depsOf(db2))).no, 'RFD-202611-001');
});

test('a number taken before (a held challan) is used as it is; taken by another, it is refused and never changed', async () => {
  const x: any = { ...good(), reservedNo: 'RFD-202611-044' };
  const db = fakeTx();
  assert.equal((await makeRfdChallan('a@x.com', x, depsOf(db))).no, 'RFD-202611-044');
  assert.equal(db.calls.includes('next_no'), false);
  const db2 = fakeTx({ 'pt_flowChallans/RFD-202611-044': { no: 'RFD-202611-044' } });
  await assert.rejects(makeRfdChallan('a@x.com', x, depsOf(db2)), /RFD-202611-044 was taken at the same moment/);
  assert.equal(db2.commits(), 0);
  for (const bad of ['RFD-202610-044', 'TRFD-202611-044', 'RFD-202611-044/x', 44]) assert.match(checkInput({ ...good(), reservedNo: bad }), /number looks wrong/);
  assert.equal(checkInput({ ...good(), test: true, reservedNo: 'TRFD-202611-044' }), '');
  assert.match(checkInput({ ...good(), vendor: { code: 'V/9' } }), /vendor code looks wrong/);
});

test('through the door: signed in, made once; the same request again gives the same answer and writes nothing', async () => {
  const db = fakeTx(), repeat = new RepeatGuard(), lines: any[] = [];
  const deps = { verifyIdToken: async () => 'a@x.com', tx: db.tx, repeat, now: () => NOW, log: (l: any) => lines.push(l) };
  const body = JSON.stringify({ idToken: 't', ...good() });
  const a = await erpDoor(deps, 'action/rfd-challan', body);
  const b = await erpDoor(deps, 'action/rfd-challan', body);
  assert.deepEqual(a, { ok: true, no: 'RFD-202611-001', lines: 3, repeat: false });
  assert.deepEqual(b, a);
  assert.equal(db.commits(), 1);
  assert.ok(lines.some(l => l.repeat));
});

test('through the door: a failed try can be sent again (it was not remembered)', async () => {
  const db = fakeTx({}, { failSave: 'refused' }), repeat = new RepeatGuard();
  const deps = { verifyIdToken: async () => 'a@x.com', tx: db.tx, repeat, now: () => NOW };
  const body = JSON.stringify({ idToken: 't', ...good() });
  assert.equal((await erpDoor(deps, 'action/rfd-challan', body)).ok, false);
  assert.equal(repeat.get('a@x.com|rfd-challan|req-0001-abcd', NOW), null);
});

test('through the door: no database link → the action says it is off; no sign-in → nothing at all', async () => {
  const off = await erpDoor({ verifyIdToken: async () => 'a@x.com' }, 'action/rfd-challan', JSON.stringify({ idToken: 't', ...good() }));
  assert.equal(off.ok, false);
  assert.match((off as any).error, /not switched on/);
  const db = fakeTx();
  const out = await erpDoor({ verifyIdToken: async () => null, tx: db.tx }, 'action/rfd-challan', JSON.stringify(good()));
  assert.equal(out.ok, false);
  assert.deepEqual(db.calls, []);
});
