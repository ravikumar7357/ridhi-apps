import { test } from 'node:test';
import assert from 'node:assert/strict';
import { markFabricReady, checkFabricReady, NO_FABRIC_RIGHT } from '../src/erp/actions/flow-fabric-ready.ts';
import { fakeTx } from './fake-tx.ts';

const NOW = Date.parse('2026-12-25T06:00:00Z'), ISO = new Date(NOW).toISOString(), WHO = 'Asha@example.test';
const K = 'PO-1__SKU_A', P = `pt_flowDemand/${K}/fabricReady`;
const deps = (db: any, perms: any = { tabs: ['fldem'] }) => ({ tx: db.tx, perms: async () => perms, now: () => NOW });
const ask = (o: object = {}) => ({ requestId: 'req-12345678', key: K, orderNo: 'PO-1', sku: 'sku.a', what: ' Cotton ', metres: 25, note: 'in store', expectAt: null, ...o });
const plan = { ['pt_ppc/' + K]: { fabric: { name: 'Cotton', metres: 25 } } };

test('the mark is written in the page shape, only by who may, and a repeat writes nothing', async () => {
  const db = fakeTx(plan);
  assert.deepEqual(await markFabricReady(WHO, ask(), deps(db)), { ok: true, repeat: false });
  assert.deepEqual(db.store[P], { at: ISO, by: WHO, what: 'Cotton', metres: 25, note: 'in store' });
  assert.deepEqual(await markFabricReady(WHO, ask(), deps(db)), { ok: true, repeat: true });
  assert.equal(db.calls.filter(c => c.startsWith('rt_cas')).length, 1);
  for (const p of [null, { tabs: ['flacc'] }, { admin: true, vendor: true }]) await assert.rejects(markFabricReady(WHO, ask(), deps(fakeTx(plan), p)), { message: NO_FABRIC_RIGHT });
});

test('fewer metres than the plan raises, a mark somebody else changed, and a write that loses are refused', async () => {
  await assert.rejects(markFabricReady(WHO, ask({ metres: 24 }), deps(fakeTx(plan))), /PPC raised 25 m; 24 m is not all of it/);
  const other = { at: '2026-12-24T00:00:00.000Z', by: 'ravi@example.test', what: 'Cotton', metres: 25, note: 'in store' };
  await assert.rejects(markFabricReady(WHO, ask(), deps(fakeTx({ ...plan, [P]: other }))), /Somebody changed this line/);
  await assert.rejects(markFabricReady(WHO, ask(), deps(fakeTx(plan, { changed: [P] }))), /Somebody changed this line/);
  const db = fakeTx({ ...plan, [P]: other });
  await markFabricReady(WHO, ask({ undo: true, expectAt: other.at }), deps(db));
  assert.equal(db.store[P], null);
  assert.equal((await markFabricReady(WHO, ask({ undo: true, expectAt: other.at }), deps(db))).repeat, true);
});

test('wrong input', () => {
  assert.equal(checkFabricReady(ask()), '');
  for (const o of [{ requestId: 'x' }, { key: 'PO-2__SKU_A' }, { metres: -1 }, { metres: '25' }, { expectAt: undefined }, { sku: '' }]) assert.notEqual(checkFabricReady(ask(o)), '');
});
