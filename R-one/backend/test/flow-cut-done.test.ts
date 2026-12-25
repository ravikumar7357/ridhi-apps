import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cutPieceDone, checkCutDone, NO_CUT_RIGHT } from '../src/erp/actions/flow-cut-done.ts';
import { fakeTx } from './fake-tx.ts';

const NOW = Date.parse('2026-12-25T06:00:00Z'), ISO = new Date(NOW).toISOString(), WHO = 'Asha@example.test', K = 'PO-1__S1', P = `pt_flowDemand/${K}/cutPc`;
const deps = (db: any, perms: any = { tabs: ['fldem'] }) => ({ tx: db.tx, perms: async () => perms, now: () => NOW });
const ask = (o: object = {}) => ({ requestId: 'req-12345678', key: K, no: 'GC-7', ...o });
const rec = { no: 'GC-7', status: 'wait', pcs: 20, size: '18x18' };

test('a waiting piece is cut, the rest of its record stays; a repeat writes nothing', async () => {
  for (const status of ['wait', 'ready']) {
    const db = fakeTx({ [P]: { ...rec, status } });
    assert.equal((await cutPieceDone(WHO, ask(), deps(db))).repeat, false);
    assert.deepEqual(db.store[P], { ...rec, status: 'cut', cutAt: { at: ISO, by: WHO } });
    assert.equal((await cutPieceDone(WHO, ask(), deps(db))).repeat, true);
  }
});

test('gone, on another slip, moved on, somebody else first, no right, wrong input', async () => {
  for (const v of [null, { ...rec, no: 'GC-8' }, { ...rec, status: 'sent' }, { ...rec, status: 'cut', cutAt: { by: 'ravi@example.test' } }])
    await assert.rejects(cutPieceDone(WHO, ask(), deps(fakeTx(v ? { [P]: v } : {}))), /moved on/);
  await assert.rejects(cutPieceDone(WHO, ask(), deps(fakeTx({ [P]: rec }, { changed: [P] }))), /Somebody changed/);
  await assert.rejects(cutPieceDone(WHO, ask(), deps(fakeTx({ [P]: rec }), { tabs: ['flcut'] })), { message: NO_CUT_RIGHT });
  assert.equal(checkCutDone(ask()), '');
  for (const o of [{ requestId: '' }, { key: 'a/b' }, { no: 7 }]) assert.notEqual(checkCutDone(ask(o)), '');
});
