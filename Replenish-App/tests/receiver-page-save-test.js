/* THE RECEIVER'S NEW PAGE: money and stock (vendors/portal/receiver-page-save.js, -requests.js, 31 Dec 2026).
 *   node tests/receiver-page-save-test.js      (teeth: teeth/teeth-receiver-page.js)
 * The real receipt writer runs (vprReceiveFor → flowDueRecvSave) over a database kept in memory. */
const { app, makeDb, checks } = require('./receiver-page-harness');
const { ok, same, done } = checks();

const got = (a, sku) => a.receipts().reduce((t, r) => t + (r.items['AMZ-1__' + sku] || 0), 0);
const rejects = a => Object.values(a.db.pt_vendorOrders.VND001.o1.vRej || {});
/** What the screen would save for typed figures: the plan is made, then saved. */
async function receive(a, typedA, typedB) {
  if (typedA) a.type('A', typedA);
  if (typedB) a.type('B', typedB);
  const plan = a.rcvPlan(['DC-1']);
  if (plan) await a.rcvSaveTakes(plan);
  return plan;
}
const only = sku => (sku === 'A' ? [null, { got: '0' }] : [{ got: '0' }, null]);

(async () => {
  /* ---- asking first ---- */
  {
    const a = await app().open();
    a.rcvAskReceive(['DC-1']);
    ok('Receive asks "Are you sure?" and saves nothing until Yes', a.dialogs.length === 1 && a.dialogs[0].title === 'Are you sure?' && a.writes.length === 0);
    await a.dialogs[0].onSave();
    same('Yes takes it in', [got(a, 'A'), got(a, 'B')], [60, 30]);
  }

  /* ---- a receipt ---- */
  {
    const a = await app().open();
    await receive(a, { got: '40' }, only('A')[1]);
    const r = a.receipts()[0];
    same('a receipt carries the gate number and the delivery challan', [r.gie, r.challan, r.items['AMZ-1__A']], [1, 'DC-1', 40]);
    ok('…and the page says what went in', /Saved: 40 pcs received/.test(a.RCV.said) && !a.RCV.saidBad, a.RCV.said);
    ok('…and the typed figure is cleared', !a.RCV.take['DC-1~o1|0']);
  }

  /* ---- never twice ---- */
  {
    const a = await app().open();
    a.type('B', { got: '0' });
    const plan = a.rcvPlan(['DC-1']);
    await a.rcvSaveTakes(plan);
    await a.rcvSaveTakes(plan);
    ok('pressing the same screen twice saves once', a.receipts().length === 1 && got(a, 'A') === 60, a.receipts().length);
    ok('…and the second press says it changed', a.RCV.saidBad && /changed since you looked/.test(a.RCV.said), a.RCV.said);
  }
  {
    const a = await app().open();
    a.type('B', { got: '0' }); a.type('A', { got: '20' });
    const plan = a.rcvPlan(['DC-1']), before = a.reads.length;
    await Promise.all([a.rcvSaveTakes(plan), a.rcvSaveTakes(plan)]);
    same('a double click saves once', [a.receipts().length, got(a, 'A')], [1, 20]);
    ok('…the second click does nothing at all: one read, nothing said wrong', !a.RCV.saidBad && a.reads.length - before === 1, [a.reads.length - before, a.RCV.said]);
  }
  {
    let lose = true;
    const a = await app({ faults: { patch: () => (lose ? 'lost' : '') } }).open();
    a.type('A', { got: '20' }); a.type('B', { got: '0' });
    const plan = a.rcvPlan(['DC-1']);
    await a.rcvSaveTakes(plan);
    ok('a save whose answer is lost is said as failed', a.RCV.saidBad, a.RCV.said);
    lose = false;
    await a.rcvSaveTakes(plan);
    same('…and trying again reads first, so it is not taken in twice', [a.receipts().length, got(a, 'A')], [1, 20]);
  }

  /* ---- never more than sent less received less rejected ---- */
  {
    const a = await app().open();
    a.type('B', { got: '0' });
    const plan = a.rcvPlan(['DC-1']);
    plan.rows[0].got = 70;
    await a.rcvSaveTakes(plan);
    ok('a figure above what the printer sent is refused at the save', a.receipts().length === 0 && /only 60 pcs/.test(a.RCV.said), a.RCV.said);
  }
  {
    const db = makeDb();
    db.pt_vendorOrders.VND001.o1.vRej = { r0: { lineId: 'l_A', sku: 'A', qty: 10, unit: 'pcs', reason: 'Print fault', at: '2026-12-07T05:00:00Z' } };
    const a = await app({ db }).open();
    same('rejected goods are not on the way until sent again', a.rcvTakesOf(a.rcvDeliveriesToReceive()[0])[0].sent, 50);
    a.type('B', { got: '0' });
    const plan = a.rcvPlan(['DC-1']);
    plan.rows[0].got = 55;
    await a.rcvSaveTakes(plan);
    ok('…and cannot be received', a.receipts().length === 0, a.RCV.said);
  }

  {
    const a = await app().open();
    a.type('B', { got: '0' });
    const plan = a.rcvPlan(['DC-1']);
    Object.assign(plan.rows[0], { got: 55, rej: 10, why: 'Print fault' });
    await a.rcvSaveTakes(plan);
    ok('received and rejected together cannot pass what is on the way: nothing is saved', a.receipts().length === 0 && rejects(a).length === 0, a.RCV.said);
  }

  /* ---- each delivery challan on its own ---- */
  const twoDeliveries = () => {
    const db = makeDb(), o = db.pt_vendorOrders.VND001.o1;
    const sent = (challan, day) => ({ lineId: 'l_A', sku: 'A', qty: 50, at: `2026-12-${day}T04:00:00Z`, unit: 'pcs', challan });
    o.vSent = { d1: sent('DC-OLD', '03'), d2: sent('DC-NEW', '04') };
    db.pt_gateEntries[1].sent = '';
    return db;
  };
  const onWay = (a, no) => a.rcvDeliveriesToReceive().filter(s => s.no === no).flatMap(s => s.lines).filter(x => x.is === 'way').reduce((t, x) => t + x.q, 0);
  {
    const a = await app({ db: twoDeliveries() }).open();
    const plan = a.rcvPlan(['DC-NEW']);
    await a.rcvSaveTakes(plan);
    await a.rcvSaveTakes(plan);
    ok('the newer delivery is received once, the second time is refused', got(a, 'A') === 50 && a.RCV.saidBad, [got(a, 'A'), a.RCV.said]);
    same('…and the older one stays on the way', [onWay(a, 'DC-OLD'), onWay(a, 'DC-NEW')], [50, 0]);
  }
  {
    const a = await app({ db: twoDeliveries() }).open();
    const stale = a.rcvPlan(['DC-NEW']);
    a.db.pt_flowChallans['RFD-1'].receipts.other = { date: '2026-12-08', items: { 'AMZ-1__A': 50 }, challan: 'DC-NEW' };   // another computer
    a.db.pt_vendorOrders.VND001.o1.vSent.d3 = { lineId: 'l_A', sku: 'A', qty: 50, at: '2026-12-08T04:00:00Z', unit: 'pcs', challan: 'DC-THIRD' };
    await a.rcvSaveTakes(stale);
    ok('received elsewhere while the line got more: that delivery is still refused', got(a, 'A') === 50 && /changed since you looked/.test(a.RCV.said), [got(a, 'A'), a.RCV.said]);
  }

  {
    const a = await app().open();
    const plan = a.rcvPlan(['DC-1']);
    a.db.pt_gateEntries[2] = { no: 2, kind: 'printer', status: 'Open', vendorCode: 'VND001', sent: 'DC-1', values: {} };
    await a.rcvSaveTakes(plan);
    ok('a delivery another number has claimed meanwhile is not received', a.receipts().length === 0 && /no longer on this GIE number/.test(a.RCV.said), a.RCV.said);
  }

  /* ---- two older deliveries, with no challan: each is taken in on its own ---- */
  const OLD = 'Older VND001 2026-12-03 09:30', NEW = 'Older VND001 2026-12-04 09:30';
  const twoOlder = () => { const db = twoDeliveries(); Object.values(db.pt_vendorOrders.VND001.o1.vSent).forEach(b => { delete b.challan; }); return db; };
  {
    const a = await app({ db: twoOlder() }).open();
    const plan = a.rcvPlan([NEW]);
    await a.rcvSaveTakes(plan);
    same('receiving the newer of two older deliveries leaves the older one on the way', [onWay(a, OLD), onWay(a, NEW)], [50, 0]);
    await a.rcvSaveTakes(plan);
    ok('…and pressing again takes nothing more in', got(a, 'A') === 50 && a.RCV.saidBad, [got(a, 'A'), a.RCV.said]);
    same('the receipt keeps the delivery\'s own key and no challan', a.receipts().map(r => [r.challan, r.olderKey]), [['', NEW]]);
  }
  {
    const a = await app({ db: twoOlder() }).open();
    a.RCV.take[`${NEW}~o1|0`] = { got: '0', rej: '50', why: 'Print fault' };
    const plan = a.rcvPlan([NEW]);
    await a.rcvSaveTakes(plan);
    same('rejecting the newer of two older deliveries leaves the older one on the way', [onWay(a, OLD), onWay(a, NEW)], [50, 0]);
    await a.rcvSaveTakes(plan);
    same('…and pressing again rejects nothing more', [rejects(a).map(r => [r.qty, r.challan, r.olderKey]), a.RCV.saidBad], [[[50, '', NEW]], true]);
  }

  /* ---- rejecting ---- */
  {
    const a = await app().open();
    await receive(a, { rej: '5', why: 'Other', note: 'torn' }, { got: '0' });
    same('the rest is received', got(a, 'A'), 55);
    same('the reject is on the printer\'s order with the gate number and challan', rejects(a).map(r => [r.qty, r.reason, r.note, r.gie, r.challan]), [[5, 'Other', 'torn', 1, 'DC-1']]);
    ok('…and admins are told', Object.values(a.db.pt_recvRejects || {}).length === 1);
  }
  {
    const a = await app({ faults: { patch: u => (Object.keys(u).some(k => k.includes('/vRej/')) ? 'fail' : '') } }).open();
    await receive(a, { rej: '5', why: 'Print fault' }, { got: '0' });
    ok('a reject that fails after the receipt says what went in', got(a, 'A') === 55 && /Already saved: 55 pcs received/.test(a.RCV.said), a.RCV.said);
    same('…and the row no longer offers what was received', [a.RCV.take['DC-1~o1|0'].got, a.RCV.take['DC-1~o1|0'].rej], ['0', '5']);
  }

  /* ---- several at once ---- */
  {
    const a = await app({ faults: { patch: u => (JSON.stringify(u).includes('AMZ-1__B') ? 'fail' : '') } }).open();
    await receive(a);
    same('Receive all stops at the first failure', [got(a, 'A'), got(a, 'B')], [60, 0]);
    ok('…and says what was saved and that nothing followed', a.RCV.saidBad && /Already saved: 60 pcs received \(VPO-1 Sage\)/.test(a.RCV.said) && /Nothing after that/.test(a.RCV.said), a.RCV.said);
  }

  /* ---- the gate number ---- */
  {
    const a = await app().open();
    a.db.pt_gateEntries[1].status = 'GRN done';
    await receive(a);
    ok('a number finished on another computer takes nothing in', a.receipts().length === 0 && /no longer open/.test(a.RCV.said), a.RCV.said);
  }
  {
    const a = await app().open();
    await receive(a);
    a.rcvAskFinish();
    ok('Finish asks first and says it agrees', a.db.pt_gateEntries[1].status === 'Open' && /agrees with the gate/.test(a.dialogs[0].subtitle), a.dialogs[0].subtitle);
    await a.dialogs[0].onSave();
    same('Finish closes the entry without a flag', [a.db.pt_gateEntries[1].status, a.db.pt_gateEntries[1].flag], ['GRN done', '']);
  }
  {
    const a = await app().open();
    await receive(a, { got: '40' });
    await a.rcvFinish(1);
    ok('a count that differs from the gate is kept as the GIE flag', a.db.pt_gateEntries[1].status === 'GRN done' && /gate wrote 90 pcs, received 70 pcs/.test(a.db.pt_gateEntries[1].flag), a.db.pt_gateEntries[1].flag);
  }
  {
    const faults = {};
    const a = await app({ faults }).open();
    faults.casChanged = true;
    await a.rcvFinish(1);
    ok('an entry somebody changed meanwhile is not written over', a.db.pt_gateEntries[1].status === 'Open' && a.RCV.saidBad, a.RCV.said);
  }

  /* ---- extra quantity ---- */
  const extraDb = () => {
    const db = makeDb();
    db.pt_vendorOrders.VND001.o1.vSent.k3 = { lineId: 'l_A', sku: 'A', qty: 5, at: '2026-12-06T04:00:00Z', unit: 'pcs', ask: true, challan: 'DC-1' };
    return db;
  };
  {
    const a = await app({ db: extraDb(), me: { admin: false, tabs: ['flchl'], email: 'store@example.com' } }).open();
    a.RCV.tab = 'requests';
    ok('only an admin is offered Approve', a.html().includes('An admin approves this') && !a.html().includes('approveExtra'));
    a.rcvAskExtra(['VND001|o1|k3'], true);
    await a.rcvAnswerExtras(['VND001|o1|k3'], true);
    ok('…and nobody else can save one', !a.db.pt_vendorOrders.VND001.o1.vSent.k3.approved && a.dialogs.length === 0);
  }
  {
    const a = await app({ db: extraDb() }).open();
    a.rcvAskExtra(['VND001|o1|k3'], true);
    ok('approving asks first', a.dialogs.length === 1 && !a.db.pt_vendorOrders.VND001.o1.vSent.k3.approved);
    await a.dialogs[0].onSave();
    ok('…then approves, and the goods join what is on the way', !!a.db.pt_vendorOrders.VND001.o1.vSent.k3.approved && a.rcvTakesOf(a.rcvDeliveriesToReceive()[0])[0].sent === 65);
  }

  /* ---- the reply to a cloth issue ---- */
  {
    const a = await app().open();
    a.RCV.answers['VND001/i1'] = { what: 'We will call you', text: 'today' };
    await a.rcvSendReply('VND001/i1');
    const issue = a.db.pt_vendorIssues.VND001.i1;
    same('a reply answers the issue', [issue.status, issue.reply], ['Answered', 'We will call you: today']);
    a.RCV.answers['VND001/i1'] = { what: 'We will send new cloth' };
    await a.rcvSendReply('VND001/i1');
    ok('a second reply does not write over the first', a.db.pt_vendorIssues.VND001.i1.reply === 'We will call you: today' && a.RCV.saidBad, a.RCV.said);
  }
  done();
})().catch(e => { console.log('FAIL: ' + e.stack); process.exit(1); });
