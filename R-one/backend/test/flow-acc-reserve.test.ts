import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reserveAccessories, checkAccReserve, planItems, leftShare, NO_ACC_RIGHT } from '../src/erp/actions/flow-acc-reserve.ts';
import { fakeTx } from './fake-tx.ts';

const NOW = Date.parse('2026-12-25T06:00:00Z'), ISO = new Date(NOW).toISOString(), WHO = 'Asha@example.test', K = 'PO-1__S1', P = 'pt_accReserve/' + K;
const LINES: Record<string, any> = { 'PO-1|S1': { qty: 100, issued: 0 }, 'PO-1|S2': { qty: 10, issued: 5 }, 'PO-1|S3': { qty: 10, issued: 0, handedAt: 'x', orderDate: '2026-11-01' }, 'PO-1|S4': { qty: 10, issued: 0, cut: 10 } };
const deps = (db: any, o: any = {}) => ({ tx: db.tx, perms: async () => o.perms || { tabs: ['flacc'] }, now: () => NOW, lineOf: 'lineOf' in o ? o.lineOf : async (no: string, sku: string) => LINES[no + '|' + sku] || null });
const ask = (o: object = {}) => ({ requestId: 'req-12345678', op: 'reserve', key: K, orderNo: 'PO-1', sku: 's1', expectAt: null, ...o }) as any;
const held = (sku: string, n: number) => ({ ['pt_accReserve/PO-1__' + sku]: { orderNo: 'PO-1', sku, items: { ZIP18: n }, at: 'x', by: 'y' } });
/* on the shelf 100; held: S2 half of 10 = 5 · S3 (handed over long ago) 0 · S4 (an embroidery vendor's line, all cut) 0 · gone line 0 */
const base = (zips = 95) => ({ ['pt_ppc/' + K]: { acc: [{ code: 'zip18', qty: zips - 5 }, { code: 'ZIP18', qty: 5 }, { code: '', qty: 9 }] }, 'pt_ppc/PO-1__S4': { route: 'emb', emb: { code: 'E1' } },
  'pt_accLedger/a': { itemCode: 'Zip18', txnType: 'OPENING', qty: 120 }, 'pt_accLedger/b': { itemCode: 'ZIP18', txnType: 'OUT', qty: 20 }, ...held('S2', 10), ...held('S3', 50), ...held('S4', 50), ...held('S9', 50) });

test('all of what the plan raises is reserved when it is free, and a repeat writes nothing', async () => {
  const db = fakeTx(base());
  assert.deepEqual(await reserveAccessories(WHO, ask(), deps(db)), { ok: true, repeat: false, items: { ZIP18: 95 } });
  assert.deepEqual(db.store[P], { orderNo: 'PO-1', sku: 'S1', items: { ZIP18: 95 }, at: ISO, by: WHO });
  assert.equal(db.calls[0], 'lock');
  assert.equal((await reserveAccessories(WHO, ask(), deps(db))).repeat, true);
  assert.equal(db.calls.filter(c => c.startsWith('rt_cas')).length, 1);
});

test('one more than is free: refused by name, nothing saved; only what is not issued yet is needed', async () => {
  const db = fakeTx(base(96));
  await assert.rejects(reserveAccessories(WHO, ask(), deps(db)), /Short: ZIP18 needs 96, 95 free/);
  assert.equal(db.commits(), 0);
  await reserveAccessories(WHO, ask(), deps(fakeTx(base(96)), { lineOf: async (no: string, sku: string) => (sku.toUpperCase() === 'S1' ? { qty: 100, issued: 50 } : LINES[no + '|' + sku] || null) }));
});

test('an old line all in India stock, or handed over with its date written day first, holds nothing; a recent or made-to-order one does', async () => {
  const run = (line: object, no = 'PO-1', inStore = 10) => {
    const db = fakeTx({ ...base(), ['pt_accReserve/' + no + '__S5']: { orderNo: no, sku: 'S5', items: { ZIP18: 30 }, at: 'x', by: 'y' },
      'pt_fgiLedger/f1': { txnType: 'RECEIVE', orderNo: no, sku: 'S5', qty: inStore } });
    return reserveAccessories(WHO, ask(), deps(db, { lineOf: async (o: string, sku: string) => (sku.toUpperCase() === 'S5' ? { qty: 10, issued: 4, ...line } : LINES[o + '|' + sku] || null) }));
  };
  assert.equal((await run({ orderDate: '2026-11-01' })).ok, true);
  assert.equal((await run({ orderDate: '25-11-2026', handedAt: 'x' }, 'PO-1', 0)).ok, true);
  for (const p of [run({ orderDate: '2026-12-20' }), run({ orderDate: '2026-11-01' }, 'SHP-9'), run({ orderDate: '2026-11-01' }, 'PO-1', 9)]) await assert.rejects(p, /Short: ZIP18/);
});

test('many older reservations: the plans are read once, and nothing at all for lines that are issued in full', async () => {
  const run = async (line: object) => {
    const many = Object.fromEntries(Array.from({ length: 30 }, (_, i) => ['pt_accReserve/PO-2__M' + i, { orderNo: 'PO-2', sku: 'M' + i, items: { ZIP18: 1 }, at: 'x', by: 'y' }]));
    const db = fakeTx({ ['pt_ppc/' + K]: { acc: [{ code: 'ZIP18', qty: 5 }] }, 'pt_accLedger/a': { itemCode: 'ZIP18', txnType: 'OPENING', qty: 120 }, ...many });
    await reserveAccessories(WHO, ask(), deps(db, { lineOf: async (_: string, sku: string) => (sku === 'S1' ? { qty: 5, issued: 0 } : { qty: 10, orderDate: '2026-12-20', ...line }) }));
    return db.calls.filter(c => c.startsWith('rt_get:pt_ppc') || c.startsWith('rt_get:pt_fgi'));
  };
  assert.deepEqual(await run({ cut: 10, issued: 5 }), ['rt_get:pt_ppc/' + K, 'rt_get:pt_ppc']);
  assert.deepEqual(await run({ cut: 10, issued: 10 }), ['rt_get:pt_ppc/' + K]);
});

test('letting go, and what cannot be saved', async () => {
  const mine = { ...base(), [P]: { orderNo: 'PO-1', sku: 'S1', items: { ZIP18: 1 }, at: 'T1', by: 'ravi@example.test' } };
  const db = fakeTx(mine);
  await assert.rejects(reserveAccessories(WHO, ask({ op: 'release' }), deps(db)), /changed by someone else/);
  await reserveAccessories(WHO, ask({ op: 'release', expectAt: 'T1' }), deps(db, { lineOf: undefined }));
  assert.equal(db.store[P], null);
  assert.equal((await reserveAccessories(WHO, ask({ op: 'release', expectAt: 'T1' }), deps(db))).repeat, true);
  await assert.rejects(reserveAccessories(WHO, ask(), deps(fakeTx(mine))), /changed by someone else/);
  await assert.rejects(reserveAccessories(WHO, ask(), deps(fakeTx(base()), { lineOf: undefined })), /not on this server yet/);
  await assert.rejects(reserveAccessories(WHO, ask(), deps(fakeTx(base()), { lineOf: async () => null })), /not on the order book/);
  await assert.rejects(reserveAccessories(WHO, ask(), deps(fakeTx(base()), { perms: { tabs: ['fldem'] } })), { message: NO_ACC_RIGHT });
  await assert.rejects(reserveAccessories(WHO, ask(), deps(fakeTx({ ['pt_ppc/' + K]: { acc: [] } }))), /Nothing to reserve/);
});

test('small rules and input', () => {
  assert.deepEqual(planItems({ acc: [{ code: 'a', qty: '2' }, { code: 'A', qty: 1 }, { code: 'b', qty: 0 }] }), { A: 3 });
  assert.deepEqual([leftShare({ qty: 10, issued: 4 }), leftShare({ qty: 10, issued: 40 }), leftShare({ qty: 0 }), leftShare(null)], [0.6, 0, 0, 0]);
  assert.equal(checkAccReserve(ask()), '');
  for (const o of [{ op: 'x' }, { key: 'PO-2__S1' }, { expectAt: 5 }, { requestId: 'x' }]) assert.notEqual(checkAccReserve(ask(o)), '');
});
