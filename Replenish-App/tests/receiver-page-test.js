/* THE RECEIVER'S NEW PAGE: what it shows (vendors/portal/receiver-page*.js, 31 Dec 2026).
 *   node tests/receiver-page-test.js      (saves: receiver-page-save-test.js; teeth: teeth/teeth-receiver-page.js) */
const { app, makeDb, checks } = require('./receiver-page-harness');
const { ok, same, done } = checks();

(async () => {
  /* ---- the screen opens on the orders, for the printer a link names (Ravi, 1 Jan 2027) ---- */
  {
    const a = app();
    await a.rcvRead(a.rcvReadAgain);
    ok('the page opens on Orders with printers', a.RCV.tab === 'orders' && a.html().includes('still to come from printers'));
  }
  {
    const a = app({ viewAs: { code: 'VND001', name: 'Sample Printer' } });
    a.rcvRender();
    ok('a link naming a printer opens that printer\'s orders', a.RCV.tab === 'orders' && a.RCV.printer === 'VND001', [a.RCV.tab, a.RCV.printer]);
  }

  /* ---- goods only against a gate number ---- */
  {
    const a = app();
    await a.rcvRead(a.rcvReadAgain);
    a.RCV.tab = 'receive';
    const closed = a.html();
    ok('before a GIE number is opened there is nothing to receive', closed.includes('GIE 0001') && !closed.includes('data-rcv-act="receive"'));
    const said = t => a.rcvGieJudge(t).problem || 'ok';
    ok('a number that is not in the register is refused', /GIE 0009 is not in the gate register/.test(said('9')), said('9'));
    ok('no number typed is asked for', /Please type/.test(said('abc')));
    a.RCV.gates[0].status = 'GRN done';
    ok('a finished number cannot be used again', /already finished/.test(said('1')));
    a.RCV.gates[0] = Object.assign({}, a.RCV.gates[0], { status: 'Open', kind: 'greige' });
    ok('a greige entry is not for printed goods', /not for goods from a printer/.test(said('1')));
  }
  {
    const a = await app().open();
    const page = a.html();
    ok('the delivery on the number is offered in full', page.includes('Receive 90 pcs') && page.includes('DC-1'), page.slice(0, 300));
    a.RCV.gates[0].sent = 'DC-9';
    ok('a challan the guard did not pick is not offered', !a.html().includes('data-v="DC-1"'));
    a.RCV.gates[0].sent = '';
    ok('a hand-written entry offers any of that printer\'s deliveries', a.html().includes('data-v="DC-1"'));
  }

  {
    const a = await app().open(), offered = () => a.html().includes('data-v="DC-1"');
    const other = more => Object.assign({ no: 2, kind: 'printer', status: 'Open', vendorCode: 'VND001', sent: '', values: {} }, more);
    const mine = a.RCV.gates[0];
    mine.sent = '';
    for (const [how, more] of [['picked', { sent: 'DC-1' }], ['written', { values: { invoice: 'X-7, DC-1' } }]]) {
      a.RCV.gates = [mine, other(more)];
      ok(`a challan ${how} on another open number is not offered under this one`, !offered());
    }
    a.RCV.gates = [mine, other({ sent: 'DC-1', status: 'GRN done' })];
    ok('…a finished number does not hold it', offered());
    a.RCV.gates = [mine, other({ sent: 'DC-1', vendorCode: 'VND002' })];
    ok('…nor does another printer\'s number', offered());
  }

  /* ---- what is typed on a row ---- */
  {
    const a = await app().open(), row = () => a.rcvTakesOf(a.rcvDeliveriesToReceive()[0])[0];
    same('nothing typed takes in all that was sent', [row().got, row().rej, row().left], [60, 0, 0]);
    a.type('A', { rej: '5', why: 'Print fault' });
    same('a rejection comes out of what is received', [row().got, row().rej, row().error], [55, 5, '']);
    a.type('A', { got: '61' });
    ok('more than the printer sent is refused', /sent 60/.test(row().error), row().error);
    a.type('A', { got: '10.5' });
    ok('pieces are whole', /whole pieces/.test(row().error));
    a.type('A', { rej: '5' });
    ok('a rejection needs a reason', /reason/.test(row().error));
    a.type('A', { rej: '5', why: 'Other', note: '  ' });
    ok('…and Other needs it written', /reason/.test(row().error));
    a.type('A', { got: '20' });
    ok('what did not come stays on the way', row().left === 40 && a.html().includes('40 pcs did not come'));
  }

  /* ---- only the right people ---- */
  {
    const a = await app({ me: { admin: false, tabs: ['vend'] } }).open();
    const page = a.html();
    ok('the view-only account sees the delivery and no way to receive', page.includes('DC-1') && !/data-rcv-act="(receive|gieFinish|gieReceiveAll|rejecting)"/.test(page) && !page.includes('data-rcv-set="take"'));
    ok('…and cannot make a save plan', a.rcvPlan(['DC-1']) === null);
  }

  /* ---- words from the data are only ever words ---- */
  {
    const db = makeDb(), o = db.pt_vendorOrders.VND001.o1;
    o.lines[0].color = '<img src=x onerror=alert(1)>';
    db.pt_vendorIssues.VND001.i1.items[0].note = '<script>x</script>';
    db.pt_gateEntries[1].flag = '<b>flag</b>';
    const a = await app({ db }).open();
    let all = a.html();
    a.RCV.tab = 'orders'; all += a.html();
    a.RCV.tab = 'requests'; a.RCV.reqTab = 'issues'; all += a.html();
    ok('nothing typed by anyone becomes part of the page', !all.includes('<img src=x') && !all.includes('<script>') && !all.includes('<b>flag</b>') && all.includes('&lt;img src=x'));
  }

  {
    const db = makeDb(), o = db.pt_vendorOrders.VND001.o1, bad = '<img src=x onerror=alert(1)>';
    o.lines[0].vendorDate = '2026-12-20' + bad;
    o.vRej = { r1: { lineId: 'l_A', sku: 'A', qty: 1, unit: bad, reason: 'Print fault', at: '2026-12-07T05:00:00Z' } };
    db.pt_vendorIssues.VND001.i1.recvDate = '2026-12-01' + bad;
    const a = await app({ db }).open();
    a.RCV.tab = 'history'; let all = a.html();
    a.RCV.tab = 'orders'; all += a.html();
    a.RCV.tab = 'requests'; a.RCV.reqTab = 'issues'; all += a.html();
    ok('a unit or a date a printer wrote never becomes part of the page', !all.includes('<img src=x') && all.includes('cloth came 01/12/26'));
  }

  {
    const db = makeDb();
    Object.assign(db.pt_vendorIssues.VND001.i1.items[0], { q: 2, of: 120, unit: 'pcs' });
    db.pt_vendorOrders.VND001.o1.vRej = { r1: { lineId: 'l_A', sku: 'A', qty: 1, unit: 'pcs', reason: 'Print fault', at: '2026-12-07T05:00:00Z' } };
    db.pt_flowChallans['RFD-1'].receipts.r1 = { date: '2026-12-07', items: { 'AMZ-1__A': 5 }, challan: 'DC-1' };
    const a = await app({ db }).open();
    a.RCV.tab = 'requests'; a.RCV.reqTab = 'issues';
    ok('a cloth issue says how much has the problem, out of how much', /2 pcs<\/b> <span class="mu">with the problem<\/span> <span class="mu">of 120 pcs/.test(a.html()), a.html().slice(-900));
    same('received and rejected rows show the same order number', a.rcvHistoryRows().map(r => [r.result, r.orderNo]).sort(), [['got', 'VPO-1'], ['rej', 'VPO-1']]);
  }

  /* ---- orders, late and the reminder ---- */
  {
    const db = makeDb();
    db.pt_vendorOrders.VND001.o1.lines[0].deliveryDate = '2026-01-10';
    const a = await app({ db }).open();
    ok('a line past its due date with cloth is late', a.rcvIsLate(a.rcvLine('o1|0')) && !a.rcvIsLate(a.rcvLine('o1|1')));
    a.RCV.tab = 'orders';
    ok('the boxes count what is still to come', a.html().includes('200 pcs'));
    const text = a.rcvReminderText('VND001');
    ok('the reminder lists only the late line, with what is left to send', text.includes('Sage') && !text.includes('Teal') && text.includes('40 pcs'), text);
    same('metres and pieces are never added together', a.rcvQtyText([{ product: a.rcvLine('o1|0').product, q: 3 }], x => x.q), '3 pcs');
    a.RCV.box = 'late';
    ok('the late box shows that line alone', a.html().includes('1 line across 1 order'));
    a.ctx.FLOW_VP_AS = null;
  }

  {
    const db = makeDb();
    Object.assign(db.pt_vendorOrders.VND001.o1.lines[1], { deliveryDate: '2026-01-10', awaitRfd: true });
    const a = await app({ db }).open();
    ok('a line past due with no cloth of ours is our delay, not late', !a.rcvIsLate(a.rcvLine('o1|1')));
  }

  /* ---- a failed read ---- */
  {
    const a = app();
    a.ctx.flowLoad = async () => {};
    a.ctx.FLOW.err = 'offline';
    await a.rcvRead(async () => 'offline');
    ok('a read that fails is said and nothing is offered', !a.rcvReady() && a.RCV.err === 'offline');
  }
  done();
})().catch(e => { console.log('FAIL: ' + e.stack); process.exit(1); });
