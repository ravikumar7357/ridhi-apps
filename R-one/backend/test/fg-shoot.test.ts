import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fgShoot, checkFgShoot, DEMAND_PATH as D, REQUEST_PATH as R } from '../src/erp/actions/fg-shoot.ts';
import { DryRun } from '../src/erp/dry-run.ts';
import { fakeTxDb } from './fake-tx-db.ts';

const NOW = Date.parse('2026-12-21T19:30:00Z'), ME = 'm@x.com', G = 'pt_fgiLedger/';       // 22 Dec, 1:00 at night in India
const START = () => ({
  'pt_masterDB/a': { sku: 'A1' },
  [D + 'd1']: { id: 'd1', sku: 'A1', pcs: 3, needBy: '', why: 'spring', by: 'sales@x.com', at: '2026-12-10T05:00:00.000Z', status: 'open', orderNo: 'AMZ-1-PHOTO' },
  [D + 'd2']: { id: 'd2', sku: 'A1', pcs: 1, by: ME, status: 'done', closedBy: 'other@x.com' },
  [R + 'q1']: { id: 'q1', sku: 'A1', pcs: 2, note: '', by: 'photo@x.com', status: 'pending' }, [R + 'q2']: { id: 'q2', sku: 'A1', pcs: 2, status: 'approved' },
  [G + 'ISS-1']: { _id: 'ISS-1', txnType: 'ISSUE', sku: 'a1', qty: '2', forShoot: true, issuedFor: 'photo' }, [G + 'ISS-2']: { _id: 'ISS-2', txnType: 'ISSUE', sku: 'A1', qty: 2 },
  [G + 'ISS-3']: { _id: 'ISS-3', txnType: 'ISSUE', sku: 'A1', qty: 4, forShoot: true }, [G + 'RCP-ISS-3']: { _id: 'RCP-ISS-3', txnType: 'RECEIVE', sku: 'A1', qty: 4, shootReturnOf: 'ISS-3', createdBy: 'other@x.com' },
});
const run = (db: any, op: string, o: any = {}, perms: any = { admin: true }, id = 'req-12345678') => fgShoot(ME, { requestId: id, op: op as any, ...o }, { tx: db.tx, perms: async () => perms, now: () => NOW });
const refused = async (op: string, o: any, re: RegExp, perms?: any, dbo?: any) => { const db = fakeTxDb(START(), dbo); await assert.rejects(run(db, op, o, perms), re); assert.equal(db.writes(), 0, JSON.stringify([op, o])); };
const ADD = { sku: ' a1 ', pcs: '3', needBy: '2026-12-30', why: ' Winter ' };

test('the question is checked in plain words', () => {
  const bad = (x: any, re: RegExp) => assert.match(checkFgShoot(x && { requestId: 'req-12345678', ...x }), re, JSON.stringify(x));
  bad(null, /Nothing/); bad({ requestId: 'x', op: 'reject' }, /no id/); bad({ op: 'approve' }, /Say what/); bad({ op: 'demand-add', pcs: 1 }, /which SKU/); bad({ op: 'demand-add', sku: 'A', pcs: 1.5 }, /whole number/); bad({ op: 'demand-add', sku: 'A', pcs: '' }, /whole number/);
  bad({ op: 'demand-add', sku: 'A', pcs: 1, needBy: '2026-13-45' }, /not a date/); bad({ op: 'demand-close', status: 'done' }, /Which demand/); bad({ op: 'demand-close', id: 'd1', status: 'open' }, /done or cancelled/); bad({ op: 'reject', id: 'q1' }, /Say why/); bad({ op: 'receive-back', id: 'a/b' }, /Which shoot issue/); bad({ op: 'reject', id: 'q1', why: {} }, /must be text/);
});

test('demand-add: one open demand; a repeat writes nothing; the SKU must be in the master; the right', async () => {
  const db = fakeTxDb(START()), a = await run(db, 'demand-add', ADD, { tabs: ['fgshootdemand'] });
  assert.deepEqual(db.store[D + a.id], { id: a.id, sku: 'A1', pcs: 3, needBy: '2026-12-30', why: 'Winter', by: ME, at: new Date(NOW).toISOString(), status: 'open' });
  assert.equal((await run(db, 'demand-add', ADD)).repeat, true); assert.equal(db.writes(), 1);
  await refused('demand-add', { ...ADD, sku: 'NOPE' }, /not in the Master Database/);
  for (const p of [null, {}, { fgiEntry: true }, { tabs: ['fgshootdemand'], vendor: true }]) await refused('demand-add', ADD, /sales team/, p);
});

test('demand-close: only an open one, its order number stays, by whoever added it or the store', async () => {
  const db = fakeTxDb(START()); await run(db, 'demand-close', { id: 'd1', status: 'done' }, { fgiEntry: true });
  assert.deepEqual([db.store[D + 'd1'].status, db.store[D + 'd1'].closedBy, db.store[D + 'd1'].orderNo], ['done', ME, 'AMZ-1-PHOTO']);
  assert.equal((await run(db, 'demand-close', { id: 'd1', status: 'done' }, { fgiEntry: true })).repeat, true); assert.equal(db.writes(), 1);
  await refused('demand-close', { id: 'd1', status: 'done' }, /Only the person who added it/, {});
  await refused('demand-close', { id: 'd2', status: 'done' }, /already closed/); await refused('demand-close', { id: 'zz', status: 'done' }, /not on the list/);
  await refused('demand-close', { id: 'd1', status: 'done' }, /same moment/, undefined, { casChanged: true });
  const own = fakeTxDb({ ...START(), [D + 'd1']: { ...START()[D + 'd1'] as any, by: ME } }); assert.equal((await run(own, 'demand-close', { id: 'd1', status: 'cancelled' }, {})).ok, true);
});

test('reject: only a waiting request, with the reason; the store only', async () => {
  const db = fakeTxDb(START()); await run(db, 'reject', { id: 'q1', why: ' none left ' }, { fgiEdit: true });
  assert.deepEqual([db.store[R + 'q1'].status, db.store[R + 'q1'].rejectWhy, db.store[R + 'q1'].decidedBy], ['rejected', 'none left', ME]);
  assert.equal((await run(db, 'reject', { id: 'q1', why: 'none left' })).repeat, true); assert.equal(db.writes(), 1);
  await refused('reject', { id: 'q2', why: 'x' }, /already been decided/); await refused('reject', { id: 'q1', why: 'x' }, /decided this request first/, undefined, { casChanged: true });
  for (const p of [null, {}, { tabs: ['fgshootdemand'] }, { vendor: true, admin: true }]) await refused('reject', { id: 'q1', why: 'x' }, /enter stock/, p);
});

test('receive-back: every piece once, dated the day in India; never an issue that is no shoot, nor twice', async () => {
  const db = fakeTxDb(START()), a = await run(db, 'receive-back', { id: 'ISS-1' });
  assert.deepEqual(db.store[G + 'RCP-ISS-1'], { _id: 'RCP-ISS-1', txnType: 'RECEIVE', sku: 'A1', qty: 2, date: '22/12/2026', receivedFrom: 'Photo shoot', shootReturnOf: 'ISS-1', remarks: 'Back from the photo shoot', createdAt: new Date(NOW).toISOString(), createdBy: ME });
  assert.equal(a.pieces, 2); assert.equal((await run(db, 'receive-back', { id: 'ISS-1' }, undefined, 'req-another-1')).repeat, true); assert.equal(db.writes(), 1);
  for (const id of ['ISS-2', 'ISS-3', 'ISS-9']) await refused('receive-back', { id }, /already back in the store/);
  await refused('receive-back', { id: 'ISS-1' }, /enter stock/, {});
});

test('every op can be tried without saving', async () => {
  for (const [op, o] of [['demand-add', ADD], ['demand-close', { id: 'd1', status: 'done' }], ['reject', { id: 'q1', why: 'x' }], ['receive-back', { id: 'ISS-1' }]] as any[]) {
    const db = fakeTxDb(START()), dry = new DryRun((work, email) => db.tx(async sql => work({ query: async (t: string, a: any[]) => (/statement_timeout/.test(t) ? [{}] : sql.query(t, a)) } as any), email));
    await run({ tx: dry.tx }, op, o); assert.equal(dry.changes.length, 1, op); assert.equal(db.writes(), 0, op);
  }
});
