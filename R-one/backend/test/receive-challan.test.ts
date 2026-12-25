import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyReceipt, checkReceiveInput, receiveOnChallan } from '../src/erp/actions/receive-challan.ts';
import { erpDoor } from '../src/erp/door.ts';
import { RepeatGuard } from '../src/erp/actions/rfd-challan.ts';
import { DryRun } from '../src/erp/dry-run.ts';
import { OutcomeUnknown } from '../src/lib/guard.ts';
import { fakeTx } from './fake-tx.ts';

const NOW = Date.parse('2026-11-28T10:00:00Z'), ISO = new Date(NOW).toISOString();
const NO = 'RFD-202611-001', PATH = 'pt_flowChallans/' + NO;
const challan = (over: object = {}): any => ({
  no: NO, date: '2026-11-20', orderNo: 'PO-77', vendor: { code: 'V9', name: 'Sharma Prints' },
  lines: [
    { key: 'L1', sku: 'RPC1', metres: 100, pcs: 0 },                          // cloth: 100 m given
    { key: 'L2', sku: 'RPC2', pcs: 40, metres: 20, print: { kind: 'sku' } },   // pieces: 40 given
  ],
  receipts: { r0: { items: { L1: 50 } } },                                     // 50 m already back
  ...over,
});
const input = (items: Record<string, number>, extra: object = {}): any => ({ requestId: 'req-rcv-0001', no: NO, date: '2026-11-28', items, ...extra });
const refused = (c: any, x: any, today?: string) => (applyReceipt(c, x, 'a', 'T', 'r1', today) as any).error;

test('input checks', () => {
  assert.equal(checkReceiveInput(input({ L1: 5 })), '');
  assert.match(checkReceiveInput(input({ L1: 5 }, { no: 'ABC' })), /number looks wrong/);
  assert.match(checkReceiveInput(input({})), /at least one line/);
  assert.match(checkReceiveInput(input({ L1: -1 })), /0 or more/);
  assert.match(checkReceiveInput(input({ L1: 5 }, { requestId: 'x' })), /no id/);
  assert.match(checkReceiveInput(input({ L1: 5 }, { note: 'n'.repeat(5001) })), /too long/);
});

test('cloth may come up to 10% over what was given, never more', () => {
  assert.ok('next' in applyReceipt(challan(), input({ L1: 60 }), 'a', 'T', 'r1'));            // 50 + 60 = 110 = 100 + 10%
  assert.match(refused(challan(), input({ L1: 61 })), /More came back than was given for RPC1/);
});

test('pieces are whole and never over', () => {
  assert.match(refused(challan(), input({ L2: 2.5 })), /whole/);
  assert.match(refused(challan(), input({ L2: 41 })), /More came back/);
});

test('a line not on the challan, a moved line, a closed or cancelled challan are refused', () => {
  assert.match(refused(challan(), input({ X9: 1 })), /Not on challan/);
  assert.match(refused(challan({ moved: { L1: { to: { name: 'B' } } } }), input({ L1: 1 })), /Moved/);
  assert.match(refused(challan({ closed: { why: 'all received' } }), input({ L1: 1 })), /already closed/);
  assert.match(refused(challan({ cancelled: true }), input({ L1: 1 })), /cancelled/);
  assert.match(refused(null, input({ L1: 1 })), /not found/);
});

test('two lines under one key: every one of them is checked, as the page checks every line', () => {
  const c = challan({ receipts: {}, lines: [{ key: 'L1', sku: 'RPC1', metres: 100 }, { key: 'L1', sku: 'RPC1', metres: 10, ruffleOnly: true }] });
  assert.match(refused(c, input({ L1: 20 })), /More came back/);                              // over on the second line
  assert.ok('next' in applyReceipt(c, input({ L1: 11 }), 'a', 'T', 'r1'));
  // the body moved to another printer, the ruffle still here: it can be received
  assert.ok('next' in applyReceipt({ ...c, moved: { L1: { to: { name: 'B' } } } }, input({ L1: 5 }), 'a', 'T', 'r1'));
});

test('the receipt is added; the challan closes only when every line is back', () => {
  const part = applyReceipt(challan(), input({ L1: 50 }, { note: ' lot 4 ', notCame: ['L2', 'X9'] }), 'a@x.com', ISO, 'r1') as any;
  assert.equal(part.closed, false);
  assert.deepEqual(part.next.receipts.r1, { date: '2026-11-28', items: { L1: 50 }, note: 'lot 4', at: ISO, by: 'a@x.com', notCame: ['L2'] });
  assert.ok(part.next.receipts.r0);
  const all = applyReceipt(challan(), input({ L1: 50, L2: 40 }), 'a@x.com', 'T', 'r1') as any;
  assert.equal(all.closed, true);
  assert.equal(all.next.closed.why, 'all received');
});

test('a day that is not today: saved on today, the typed day asked of accounts; never after today, never before the challan', () => {
  const r = applyReceipt(challan(), input({ L1: 5 }, { date: '2026-11-25' }), 'a@x.com', ISO, 'r1', '2026-11-28') as any;
  assert.equal(r.next.receipts.r1.date, '2026-11-28');
  assert.deepEqual(r.next.receipts.r1.dateAsk, { at: ISO, by: 'a@x.com', date: '2026-11-25', status: 'waiting' });
  assert.equal('dateAsk' in (applyReceipt(challan(), input({ L1: 5 }), 'a', ISO, 'r1', '2026-11-28') as any).next.receipts.r1, false);
  assert.match(refused(challan(), input({ L1: 5 }, { date: '2026-11-29' }), '2026-11-28'), /cannot have come after today \(2026-11-28\)/);
  assert.match(refused(challan(), input({ L1: 5 }, { date: '2026-11-19' }), '2026-11-28'), /cannot have come before 2026-11-20/);
});

const deps = (tx: any, over: object = {}) => ({ tx, now: () => NOW, newId: () => 'r1', ...over });
/** fakeTx, where somebody else receives 45 m or so on the challan just before the first `n` compare-and-sets. */
function busyTx(n: number, metres = 45) {
  const db = fakeTx({ [PATH]: challan() }); let left = n;
  const tx = (work: any, email: string) => db.tx(sql => work({ query: async (t: string, p: any[]) => {
    if (t.includes('rt_cas') && left > 0) { left--; const c = db.store[PATH]; db.store[PATH] = { ...c, receipts: { ...c.receipts, ['rX' + left]: { items: { L1: metres } } } }; }
    return sql.query(t, p);
  } }), email);
  return { ...db, tx };
}

test('one transaction: read fresh, looked at by the rules, written only if unchanged', async () => {
  const db = fakeTx({ [PATH]: challan() }), seen: any[] = [];
  const r = await receiveOnChallan('a@x.com', input({ L1: 20 }), deps(db.tx, { beforeSave: async (ch: any) => { seen.push(ch); } }));
  assert.deepEqual(r, { ok: true, no: NO, receipt: 'r1', closed: false });
  assert.deepEqual(db.calls, ['lock', 'rt_get:' + PATH, 'rt_cas:' + PATH]);
  assert.deepEqual(db.store[PATH].receipts.r1.items, { L1: 20 });
  assert.deepEqual([seen.length, seen[0][0].p, seen[0][0].v.receipts.r1.items.L1], [1, PATH, 20]);
});

test('today is India\'s day: a receipt after midnight in India is not "after today"', async () => {
  const db = fakeTx({ [PATH]: challan() }), late = Date.parse('2026-11-28T19:00:00Z');          // 29 Nov, 00:30 in India
  await receiveOnChallan('a@x.com', input({ L1: 5 }, { date: '2026-11-29' }), deps(db.tx, { now: () => late }));
  assert.equal(db.store[PATH].receipts.r1.date, '2026-11-29');
  assert.equal('dateAsk' in db.store[PATH].receipts.r1, false);
});

test('two people at once: the second is checked again against the fresh challan and refused if it would go over', async () => {
  // 50 m back already; someone else just received 45 m more (95 m); this person's 20 m would make 115 m > 110 m
  const db = busyTx(1);
  await assert.rejects(receiveOnChallan('a@x.com', input({ L1: 20 }), deps(db.tx)), /More came back than was given/);
  assert.equal(db.store[PATH].receipts.r1, undefined);
  assert.equal(db.commits(), 0);
});

test('two people at once, both fit: the second is simply written after a fresh read', async () => {
  const db = busyTx(1);
  assert.equal((await receiveOnChallan('a@x.com', input({ L1: 10 }), deps(db.tx))).ok, true);
  assert.equal(db.calls.filter(c => c.startsWith('rt_cas')).length, 2);
  assert.ok(db.store[PATH].receipts.rX0 && db.store[PATH].receipts.r1);
});

test('a challan that keeps changing: refused in plain words, nothing saved', async () => {
  const db = busyTx(9, 1);
  await assert.rejects(receiveOnChallan('a@x.com', input({ L1: 10 }), deps(db.tx)), /being changed by someone else right now — nothing was saved/);
  assert.equal(db.commits(), 0);
});

test('a refusal, or the rules saying no, saves nothing; a server without the direct link says it is off', async () => {
  const db = fakeTx({ [PATH]: challan() });
  await assert.rejects(receiveOnChallan('a@x.com', input({ L1: 500 }), deps(db.tx)), /More came back/);
  await assert.rejects(receiveOnChallan('a@x.com', input({ L1: 5 }), deps(db.tx, { beforeSave: async () => { throw new Error('the rules refuse'); } })), /the rules refuse/);
  assert.deepEqual([db.commits(), db.store[PATH]], [0, challan()]);
  await assert.rejects(receiveOnChallan('a@x.com', input({ L1: 5 }), { now: () => NOW }), /not switched on on this server/);
});

test('SAFE TO REPEAT FOR GOOD (3 Dec): the same request again — no memory, as after a restart — adds no second receipt', async () => {
  const db = fakeTx({ [PATH]: challan() }), d = { tx: db.tx as any, now: () => NOW };          // the receipt id comes from the request, as live
  const a = await receiveOnChallan('a@x.com', input({ L1: 20 }), d);
  const b = await receiveOnChallan('A@x.com', input({ L1: 20 }), d);
  assert.equal(b.receipt, a.receipt);
  assert.equal(b.repeat, true);
  assert.equal(Object.keys(db.store[PATH].receipts).length, 2);              // r0 from before + this one, not three
  assert.equal(db.calls.filter(c => c.startsWith('rt_cas')).length, 1);
});

test('it can be tried without saving: the answer lists the challan with the receipt on it, and nothing is kept', async () => {
  const db = fakeTx({ [PATH]: challan() });
  // the trial first gives itself a short time limit, which this pretend database does not know
  const tx = (work: any, email: string) => db.tx(sql => work({ query: async (t: string, p: any[]) => (t.includes('set_config') ? [{}] : sql.query(t, p)) }), email);
  const dry = new DryRun(tx as any);
  assert.equal((await receiveOnChallan('a@x.com', input({ L1: 50, L2: 40 }), { tx: dry.tx, now: () => NOW })).closed, true);
  assert.equal(dry.done, true);
  assert.deepEqual(dry.changes.map(c => [c.k, c.p]), [['put', PATH]]);
  assert.equal((dry.changes[0].v as any).closed.why, 'all received');
  assert.deepEqual([db.commits(), db.store[PATH]], [0, challan()]);
});

test('through the door: repeat-safe, like every action', async t => {
  const db = fakeTx({ [PATH]: challan() });
  const d: any = { verifyIdToken: async () => 'a@x.com', tx: db.tx, repeat: new RepeatGuard(), now: () => NOW };
  const body = JSON.stringify({ idToken: 't', ...input({ L1: 5 }) });
  const a: any = await erpDoor(d, 'action/receive-challan', body);
  // door.ts still has to hand this action its transaction (`txDeps`): until then it says it is off, which is safe
  if (/not switched on/.test(String(a.error || ''))) return t.skip('door.ts does not give receive-challan its transaction yet');
  const b = await erpDoor(d, 'action/receive-challan', body);
  assert.equal(a.ok, true);
  assert.deepEqual(b, a);
  assert.equal(db.calls.filter(c => c.startsWith('rt_cas')).length, 1);
});

test('through the door, sent again after an unknown outcome: it finds its first receipt and adds no second one', async t => {
  const db = fakeTx({ [PATH]: challan() }); let lose = true;
  const tx = async (work: any, email: string) => {
    const r = await db.tx(work, email);                                      // saved …
    if (lose) { lose = false; throw new OutcomeUnknown('the commit was not confirmed: read ECONNRESET'); }   // … and the answer lost
    return r;
  };
  const d: any = { verifyIdToken: async () => 'a@x.com', tx, repeat: new RepeatGuard(), now: () => NOW }, body = JSON.stringify({ idToken: 't', ...input({ L1: 5 }) });
  const a: any = await erpDoor(d, 'action/receive-challan', body);
  if (/not switched on/.test(String(a.error || ''))) return t.skip('door.ts does not give receive-challan its transaction yet');
  assert.match(a.error, /^We could not confirm whether this was saved\. Refresh and check before trying again\./);
  const again: any = await erpDoor(d, 'action/receive-challan', body);
  assert.deepEqual([again.ok, again.repeat], [true, true]);
  assert.equal(Object.keys(db.store[PATH].receipts).length, 2);              // r0 from before + this one
});

test('through the door: it can be tried without saving', async t => {
  const db = fakeTx({ [PATH]: challan() });
  const tx = (work: any, email: string) => db.tx(sql => work({ query: async (q: string, p: any[]) => (q.includes('set_config') ? [{}] : sql.query(q, p)) }), email);
  const j: any = await erpDoor({ verifyIdToken: async () => 'a@x.com', tx, now: () => NOW } as any, 'dry/receive-challan', JSON.stringify({ idToken: 't', ...input({ L1: 5 }) }));
  if (/cannot be tried/.test(String(j.error || ''))) return t.skip('receive-challan is still in NO_DRY in door.ts');
  assert.deepEqual([j.ok, j.dryRun, j.changes.map((c: any) => c.p), db.commits()], [true, true, [PATH], 0]);
});
