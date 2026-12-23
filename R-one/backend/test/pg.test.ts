/* The direct database link: the real pool with pretend connections, so a dropped line can be played without a database. */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PgDb } from '../src/lib/pg.ts';
import { OutcomeUnknown } from '../src/lib/guard.ts';
import { RegistersCache } from '../src/erp/registers-cache.ts';

type Script = (c: FakeClient, text: string) => any[] | void;

/** One pretend connection. `drop()` = the line is cut: a real one emits 'error', which stops the process if nobody listens. */
class FakeClient extends EventEmitter {
  static script: Script = () => {};
  static said: string[] = [];
  static last: FakeClient;
  static crashes = 0;
  _queryable = true;
  _ending = false;
  connect(cb: () => void) { FakeClient.last = this; setImmediate(cb); }
  end(cb?: () => void) { this._ending = true; if (cb) setImmediate(cb); return Promise.resolve(); }
  async query(text: string) {
    if (!this._queryable) throw new Error('Client has encountered a connection error and is not queryable');
    FakeClient.said.push(text);
    return { rows: FakeClient.script(this, text) || [] };
  }
  drop() {
    this._queryable = false;
    if (this.listenerCount('error') === 0) FakeClient.crashes++;       // the whole server would stop here
    else this.emit('error', new Error('read ECONNRESET'));
  }
}

function fakePg(script: Script = () => {}): PgDb {
  const db = new PgDb('postgres://u:p@localhost:1/x');
  (db.pool as any).Client = FakeClient;
  FakeClient.script = script; FakeClient.said = []; FakeClient.crashes = 0;
  return db;
}

test('tx: the line dropped DURING a query fails that save, not the server; the connection is thrown away', async () => {
  const db = fakePg((c, t) => { if (t === 'select 1') { c.drop(); throw new Error('read ECONNRESET'); } });
  await assert.rejects(db.tx(sql => sql.query('select 1')), (e: any) => /ECONNRESET/.test(e.message) && !(e instanceof OutcomeUnknown));   // before the commit: surely not saved
  assert.equal(FakeClient.crashes, 0);
  assert.equal(db.pool.totalCount, 0);
  FakeClient.script = () => [{ n: 1 }];
  assert.deepEqual(await db.tx(sql => sql.query('select 1')), [{ n: 1 }]);   // the next one gets a new connection
  await db.close();
});

test('tx: the line dropped BETWEEN two queries is safe too', async () => {
  const db = fakePg();
  await assert.rejects(db.tx(async sql => { await sql.query('one'); FakeClient.last.drop(); await sql.query('two'); }), /not queryable/);
  assert.equal(FakeClient.crashes, 0);
  await db.close();
});

test('tx: a good save commits, and leaves only the pool\'s own listener on the connection', async () => {
  const db = fakePg();
  for (let i = 0; i < 3; i++) await db.tx(sql => sql.query('one'));
  assert.equal(FakeClient.said.filter(t => t === 'commit').length, 3);
  assert.equal(FakeClient.last.listenerCount('error'), 1);
  assert.equal(db.pool.totalCount, 1);                                    // the same connection, used again
  await db.close();
});

test('tx: a commit with no clear answer is "unknown"; one the database refused is not', async () => {
  const onCommit = (e: Error, drop = false): Script => (c, t) => { if (t === 'commit') { if (drop) c.drop(); throw e; } };
  const pgError = (severity: string, code: string) => Object.assign(new Error('from the database'), { severity, code });
  const run = async (s: Script) => {
    const db = fakePg(s);
    try { return await db.tx(sql => sql.query('one')).then(() => null, e => e); } finally { await db.close(); }
  };
  assert.ok(await run(onCommit(new Error('Connection terminated unexpectedly'), true)) instanceof OutcomeUnknown);
  assert.equal(FakeClient.crashes, 0);
  assert.ok(await run(onCommit(pgError('FATAL', '57P01'))) instanceof OutcomeUnknown);
  const refused = await run(onCommit(pgError('ERROR', '23505')));
  assert.equal(refused.message, 'from the database');
  assert.ok(!(refused instanceof OutcomeUnknown));
});

test('tx: a COMMIT the database answers with ROLLBACK is never told as saved', async () => {
  const db = fakePg();
  const real = FakeClient.prototype.query;
  FakeClient.prototype.query = async function (text: string) { return { ...(await real.call(this, text)), command: text === 'commit' ? 'ROLLBACK' : 'SELECT' }; };
  try {
    await assert.rejects(db.tx(sql => sql.query('one')), (e: any) => /nothing was saved/.test(e.message) && !(e instanceof OutcomeUnknown));
  } finally { FakeClient.prototype.query = real; await db.close(); }
});

test('tx: an error in the work rolls back and never commits', async () => {
  const db = fakePg();
  await assert.rejects(db.tx(async () => { throw new Error('no such order'); }), /no such order/);
  assert.ok(FakeClient.said.includes('rollback'));
  assert.ok(!FakeClient.said.includes('commit'));
  await db.close();
});

test('registers cache: a dropped line fails that list and the next refresh reads it whole', async () => {
  let cut = true;
  const db = fakePg((c, t) => {
    if (!t.includes('core.rt_upto')) return;
    if (cut) { cut = false; c.drop(); throw new Error('read ECONNRESET'); }
    return [{ u: 5, v: { a: 1 } }];
  });
  const cache = new RegistersCache(db, ['pt_x']);
  assert.deepEqual(await cache.refresh(), ['pt_x']);
  assert.equal(FakeClient.crashes, 0);
  assert.equal(cache.complete, false);
  assert.deepEqual(await cache.refresh(), []);
  assert.deepEqual(cache.data.pt_x, { a: 1 });
  await db.close();
});

test('close() may be called twice; the link keeps itself alive', async () => {
  const db = fakePg();
  await db.tx(sql => sql.query('one'));
  assert.equal((db.pool as any).options.keepAlive, true);
  await Promise.all([db.close(), db.close()]);
  await db.close();
  await assert.rejects(db.tx(sql => sql.query('one')), /after calling end/);
});
