/* THE PRINTER'S NEW PAGE, SAVING (vendors/portal/vendor-page*.js, 31 Dec 2026): send, cancel, cloth received, issue, dates, UAT.
 *   node tests/vendor-page-send-test.js      (teeth/teeth-vendor-page.js runs it against broken copies) */
const { app, checks, order, cutLine, cloth, arrived } = require('./vendor-page-app');
const t = checks();

const sent = a => Object.values((a.db.tree.pt_vendorOrders.VND001.a || {}).vSent || {});
const ownChallans = a => Object.values(a.db.tree.pt_vendorChallans.VND001).filter(c => !c.kind);
const type = (a, figures) => Object.entries(figures).forEach(([id, v]) => a.vpgSetValue('draft:' + id, v));
const capped = more => app(Object.assign({ orders: [order('a', [cutLine('A', 10), cutLine('B', 10)])], challans: { 'RFD-1': cloth('RFD-1', 'A', 6, arrived) } }, more));

(async () => {
  {
    const a = capped();
    type(a, { 'a|0': '8' }); await a.vpgSendNow();
    t.same('more than the confirmed cloth is not sent', a.db.patches.length, 0);
    type(a, { 'a|0': '6', 'a|1': '13' }); await a.vpgSendNow();
    t.same('one update saves the challan and its batches together', [a.db.patches.length, Object.keys(a.db.patches[0]).filter(k => k.includes('pt_vendorChallans')).length, Object.keys(a.db.patches[0]).length], [1, 1, 4]);
    const batches = sent(a).map(b => [b.sku, b.qty, !!b.ask]).sort();
    t.same('what is over the order waits for approval as its own batch', batches, [['A', 6, false], ['B', 10, false], ['B', 3, true]]);
    const c = ownChallans(a)[0];
    t.ok('every batch carries the challan number, and the challan its lines', sent(a).every(b => b.challan === c.no) && /^DC-VND001-\d{8}-01$/.test(c.no));
    t.same('the challan lines are the daily challan shape', c.lines.map(l => [l.orderNo, l.voId, l.sku, l.article, l.size, l.qty, l.unit, l.nio]), [['VPO-a', 'a', 'A', 'Pillow', '18x18', 6, 'pcs', false], ['VPO-a', 'a', 'B', 'Pillow', '18x18', 13, 'pcs', false]]);
    t.same('the draft is cleared and the challan opens', [Object.keys(a.VPG.draft).length, a.VPG.card], [0, { kind: 'slip', no: c.no }]);
  }
  {
    const a = capped();
    type(a, { 'a|1': '4' }); a.db.failNext = 'refused'; await a.vpgSendNow();
    t.ok('a refused save says so and keeps what was typed', a.said().includes('not saved') && a.VPG.draft['a|1'] === '4' && !a.VPG.busy && sent(a).length === 0);
    const no = a.VPG.pending.no;
    await a.vpgSendNow();
    t.same('the retry keeps the same number', ownChallans(a).map(c => c.no), [no]);
  }
  {
    const a = capped();
    type(a, { 'a|1': '4' }); a.db.failNext = 'lost'; await a.vpgSendNow();
    await a.vpgSendNow();
    t.same('a save whose answer was lost is not saved twice', [a.db.patches.length, sent(a).length, ownChallans(a).length, Object.keys(a.VPG.draft).length], [1, 1, 1, 0]);
  }
  {
    const a = capped();
    type(a, { 'a|1': '4' }); a.db.failNext = 'refused';
    const patch = a.db.patch; let slow;
    a.db.patch = p => { slow = slow || p; return patch(p); };
    await a.vpgSendNow(); await a.vpgSendNow();
    Object.entries(slow).forEach(([p, v]) => a.db.put(p, v));
    t.same('a first try that arrives late lands on the retry, not beside it', [sent(a).length, ownChallans(a).length], [1, 1]);
  }
  {
    const a = capped();
    type(a, { 'a|1': '4' }); a.db.failNext = 'lost'; await a.vpgSendNow();
    type(a, { 'a|0': '5' }); await a.vpgSendNow();
    const first = ownChallans(a)[0].no;
    t.same('a line added after a lost answer is not thrown away', [a.db.patches.length, a.VPG.draft, a.VPG.card], [1, { 'a|0': '5' }, { kind: 'slip', no: first }]);
    t.ok('and the printer is told it is not sent', a.said().includes('NOT sent') && !a.said().includes('Thank you'), a.said());
    await a.vpgSendNow();
    t.same('asked again, only the new line is sent', [ownChallans(a).length, sent(a).map(b => [b.sku, b.qty]).sort()], [2, [['A', 5], ['B', 4]]]);
  }
  {
    const a = capped();
    type(a, { 'a|1': '4' }); a.db.failNext = 'lost'; await a.vpgSendNow();
    type(a, { 'a|1': '6' }); await a.vpgSendNow();
    t.same('a figure raised after a lost answer keeps the difference typed', [a.db.patches.length, a.VPG.draft], [1, { 'a|1': '2' }]);
  }
  {
    const a = capped();
    type(a, { 'a|1': '4', 'a|0': '2' }); a.db.failNext = 'lost'; await a.vpgSendNow();
    a.VPG.draft = {}; type(a, { 'a|0': '2', 'a|1': '4' }); await a.vpgSendNow();
    t.ok('the same figures typed in another order count as unchanged', Object.keys(a.VPG.draft).length === 0 && a.said().includes('Thank you'), a.said());
  }
  {
    const a = capped();
    type(a, { 'a|1': '4' }); a.db.failNext = 'lost'; await a.vpgSendNow();
    await a.vpgCancelNow(ownChallans(a)[0].no);
    await a.vpgSendNow();
    t.same('a lost save that was then cancelled is sent afresh', [ownChallans(a).length, sent(a).filter(b => !b.removed).length], [2, 1]);
  }
  {
    const a = capped();
    type(a, { 'a|1': '4' });
    await Promise.all([a.vpgSendNow(), a.vpgSendNow()]);
    t.same('a double press saves once', [a.db.patches.length, sent(a).length], [1, 1]);
  }
  {
    const a = capped();
    type(a, { 'a|0': '6' });
    a.db.put('pt_vendorOrders/VND001/a/vSent/other', { lineId: 'l_A', sku: 'A', qty: 4, unit: 'pcs', at: '2026-12-05T04:00:00Z' });
    await a.vpgSendNow();
    t.ok('a screen that is behind is judged on a fresh read', a.db.patches.length === 0 && a.said().includes('Nothing was sent'), a.said());
  }
  {
    const a = capped();
    type(a, { 'a|1': '4' }); await a.vpgSendNow();
    const no = ownChallans(a)[0].no;
    await a.vpgCancelNow(no);
    t.ok('cancelling strikes the batches off and keeps them', sent(a).length === 1 && !!sent(a)[0].removed && !!ownChallans(a)[0].cancelled, a.said());
    t.ok('the goods come back to the Send list', a.vpgLeftToSend(a.vpgLine('a|1')) === 10);
  }
  for (const [name, change] of [['received', a => a.db.put('pt_vendorOrders/VND001/a/lines/1/deliveries', [{ date: '10/12/2026', qty: 1 }])],
    ['approved', a => Object.keys(a.db.tree.pt_vendorOrders.VND001.a.vSent).forEach(k => a.db.put(`pt_vendorOrders/VND001/a/vSent/${k}/approved`, { at: 'x' }))]]) {
    const a = capped();
    type(a, { 'a|1': '12' }); await a.vpgSendNow();
    change(a); const before = a.db.patches.length;
    await a.vpgCancelNow(ownChallans(a)[0].no);
    t.ok(`a delivery with something ${name} is not cancelled`, a.db.patches.length === before && a.said().includes('was not cancelled'), a.said());
  }
  {
    const a = capped({ who: 'admin' });
    type(a, { 'a|1': '4' }); await a.vpgSendNow(); await a.vpgReceiveCloth(['RFD-1']);
    t.ok('an admin looking as a printer saves nothing', a.db.patches.length === 0 && !a.vpgMaySave());
    const off = capped({ who: 'admin', uat: { on: false } }); off.VPG.actAs = 'VND001';
    t.ok('outside UAT an admin can never act as a printer', !off.vpgActing() && !off.vpgMaySave());
    const on = capped({ who: 'admin', uat: { on: true } });
    t.ok('in UAT nothing is allowed until the admin picks the printer', !on.vpgMaySave());
    on.VPG.actAs = 'VND001'; type(on, { 'a|1': '4' }); await on.vpgSendNow();
    t.same('in UAT, acting, the buttons work', on.db.patches.length, 1);
    on.els.vpgPane.classes.add('hide');
    t.ok('in UAT the Vendor tab hands an acting admin the printer\'s page', on.pswShowVend() === true && !on.els.vpgPane.classes.has('hide') && on.els.rcvPane.classes.has('hide'));
    t.ok('without the UAT flag the hand-over is left as written', capped({ who: 'admin' }).pswShowVend() === false);
    const printer = capped({ uat: { on: true } });
    t.ok('the act-as bar is only for admins', !printer.vpgActing());
  }
  {
    const a = app({ orders: [order('a', [cutLine('A', 10)])], challans: { 'RFD-1': cloth('RFD-1', 'A', 6), 'RFD-3': cloth('RFD-3', 'A', 1) } });
    a.VPG_ACTIONS.askReceive('RFD-1');
    t.ok('cloth received asks first', a.VPG.card.kind === 'receive' && a.VPG_CARDS.receive().includes('Are you sure') && !a.db.tree.pt_vendorChallans.VND001['RFD-1'].received);
    await a.vpgReceiveCloth(['RFD-1', 'RFD-2', 'RFD-3']);
    const c = a.db.tree.pt_vendorChallans.VND001;
    t.ok('cloth is marked one by one and stops at the first refusal', !!c['RFD-1'].received && !c['RFD-3'].received && a.said().includes('RFD-1 is marked as received') && a.said().includes('RFD-2'), a.said());
  }
  {
    const a = app({ orders: [order('a', [cutLine('A', 10)])], challans: { 'RFD-1': cloth('RFD-1', 'A', 6, arrived) } });
    a.VPG.card = { kind: 'issue', id: 'vi_1', day: '2026-12-03', order: '', pick: 'RFD-1|a|0', type: 'Wrong width', text: '', q: '7', photos: ['data:image/jpeg;base64,AA'] };
    await a.vpgSendIssue();
    t.same('more than was received cannot be reported', a.db.patches.length, 0);
    a.VPG.card.q = '2'; await a.vpgSendIssue();
    const patch = a.db.patches[0], issue = patch['pt_vendorIssues/VND001/vi_1'];
    t.same('the report and its photos are one save', Object.keys(patch), ['pt_vendorIssues/VND001/vi_1', 'pt_vendorIssuePhotos/VND001/vi_1_1']);
    t.same('the report record', [issue.about, issue.recvDate, issue.status, issue.photos, issue.items[0].type, issue.items[0].q, issue.items[0].of], ['RFD-1', '2026-12-03', 'Open', ['vi_1_1'], 'Wrong width', 2, 6]);
  }
  {
    const report = () => { const a = app({ orders: [order('a', [cutLine('A', 10)])], challans: { 'RFD-1': cloth('RFD-1', 'A', 6, arrived) } });
      a.VPG.card = { kind: 'issue', id: 'vi_1', day: '2026-12-03', order: '', pick: 'RFD-1|a|0', type: 'Wrong width', text: '', q: '2', photos: ['data:image/jpeg;base64,AA'] }; return a; };
    const a = report();
    a.db.failNext = 'lost'; await a.vpgSendIssue();
    a.db.failNext = 'refused'; await a.vpgSendIssue();   // the database refuses a second write of the same report
    t.ok('a report whose answer was lost counts as sent', a.VPG.card === null && a.said().includes('has been sent') && a.db.patches.length === 1, a.said());
    const b = report();
    b.db.failNext = 'lost'; await b.vpgSendIssue();
    b.VPG.card.q = '3'; await b.vpgSendIssue();
    t.ok('a change made after a lost answer is not thrown away', b.db.patches.length === 1 && b.VPG.card.q === '3' && b.said().includes('NOT sent'), b.said());
    await b.vpgSendIssue();
    t.same('it goes as another report', Object.values(b.db.tree.pt_vendorIssues.VND001).map(i => i.items[0].q).sort(), [2, 3]);
    const c = report();
    c.db.put('pt_vendorIssuePhotos/VND001/vi_1_1', { data: 'data:image/jpeg;base64,AA' });
    await c.vpgSendIssue();
    t.ok('photos left without a report are not written over', !Object.keys(c.db.patches[0]).includes('pt_vendorIssuePhotos/VND001/vi_1_1') && Object.keys(c.db.patches[0]).length === 2, Object.keys(c.db.patches[0]));
  }
  {
    const a = capped();
    type(a, { 'a|1': '12' }); await a.vpgSendNow();
    const slip = a.VPG_CARDS.slip(), paper = a.vpgChallanPaper(a.vpgSentEntry(a.VPG.card.no));
    t.same('on the challan only the extra line says it is extra', [slip.split('Extra, waiting for approval').length - 1, paper.rows.map(x => x.order)], [1, ['VPO-a', 'VPO-a (extra)']]);
  }
  {
    const a = app({ orders: [order('a', [cutLine('A', 10)])] });
    const tick = () => new Promise(done => setImmediate(done));
    const reply = text => a.db.put('pt_vendorIssues/VND001/vi_9', { id: 'vi_9', at: '2026-12-30T04:00:00Z', items: [{ type: 'Wrong width' }], reply: text, replyAt: '2026-12-31T04:00:00Z' });
    await tick();
    reply('We will send more'); a.VPG_ACTIONS.pop('notes'); await tick();
    t.ok('opening the notifications reads a new reply', a.vpgNotes().some(n => n.text === 'We will send more'));
    reply('Sent today'); a.VPG_ACTIONS.clothTab('issues'); await tick();
    t.ok('so does opening the list of issues', a.VPG_PAGES.cloth().includes('Sent today'));
    reply('Changed again'); a.VPG_ACTIONS.tab('bulk'); a.VPG_ACTIONS.tab('cloth'); await tick();
    t.ok('and coming back to it', a.VPG_PAGES.cloth().includes('Changed again'));
  }
  {
    const a = app({ orders: [order('a', [cutLine('A', 100, { rfdGate: true, vendorDate: '2026-12-10', vendorDateFirst: '2026-12-10' })], { flowProg: { items: { 'AMZ-1__A': { given: 40, back: 0 } } } })] });
    await a.vpgSaveOrderDates('a', [{ index: 0, lineId: 'l_A', sku: 'A', date: '2026-12-28' }]);
    const line = a.db.tree.pt_vendorOrders.VND001.a.lines[0];
    t.same('a new date is written without touching the order\'s quantity, and the first promise stays', [line.qty, line.vendorDate, line.vendorDateFirst, line.vendorDateLog.map(x => [x.from, x.to])], [100, '2026-12-28', '2026-12-10', [['2026-12-10', '2026-12-28']]]);
    t.ok('only date fields are written', Object.keys(a.db.patches[0]).every(k => /\/lines\/0\/vendorDate\w*$/.test(k)), Object.keys(a.db.patches[0]));
  }
  t.done();
})();
