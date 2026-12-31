/* THE PRINTER'S NEW PAGE, LOOKING (vendors/portal/vendor-page*.js, 31 Dec 2026): what is pending and late, the cap, the tabs.
 *   node tests/vendor-page-test.js      (teeth/teeth-vendor-page.js runs it against broken copies) */
const { app, checks, order, cutLine, cloth, arrived, read, PAGE_FILES } = require('./vendor-page-app');
const t = checks();

{
  const a = app({ orders: [order('a', [cutLine('CAP', 10), cutLine('OLD', 10), cutLine('NODATE', 10, { deliveryDate: '' }), cutLine('WAIT', 10, { awaitRfd: true }),
    cutLine('DONE', 10, { deliveries: [{ date: '09/12/2025', qty: 10 }] })])], challans: { 'RFD-1': cloth('RFD-1', 'CAP', 6, arrived) } });
  const line = sku => a.vpgLine(['CAP', 'OLD', 'NODATE', 'WAIT', 'DONE'].map((s, i) => [s, 'a|' + i]).find(x => x[0] === sku)[1]);
  t.same('late needs a due date and cloth with the printer', ['CAP', 'OLD', 'NODATE', 'WAIT'].map(s => a.vpgIsLate(line(s))), [true, true, false, false]);
  t.same('past due without our cloth is our delay', ['WAIT', 'CAP'].map(s => a.vpgIsPastWaiting(line(s))), [true, false]);
  t.same('a finished line is never pending', [a.vpgPending(line('DONE')), a.vpgLeftToSend(line('DONE'))], [0, 0]);
  t.same('a line marked finished is not pending, however little came', [a.vpgPending(Object.assign({}, line('OLD'), { done: true })), a.vpgLeftToSend(Object.assign({}, line('OLD'), { done: true }))], [0, 0]);
  t.same('an older order may still send more than its cloth figure', a.vpgReadSend(line('OLD'), '15'), { q: 15 });
  t.same('the cap: only the cloth confirmed, and only where there is a printer copy', ['CAP', 'OLD'].map(s => a.vpgReadSend(line(s), '8')), [{ error: 'You have cloth for only 6 pcs' }, { q: 8 }]);
  t.same('pieces are whole, and nothing goes without cloth', [a.vpgReadSend(line('OLD'), '2.5'), a.vpgReadSend(line('WAIT'), '1'), a.vpgReadSend(line('OLD'), '-1'), a.vpgReadSend(line('OLD'), '')],
    [{ error: 'Please enter whole pieces' }, { error: 'Waiting for cloth' }, { error: 'Please enter a number' }, { q: 0 }]);
  a.VPG.tab = 'bulk';
  t.same('no due date comes after the dated ones', (a.VPG.sort = 'due', a.vpgShownLines().map(l => l.id).pop()), 'a|2');
  a.VPG.dateOn = 'due'; a.VPG.to = '2026-12-31';
  t.ok('a date range leaves out a line with no date', !a.vpgShownLines().some(l => l.id === 'a|2'));
}
{
  const nasty = '<img src=x onerror=alert(1)>';
  const a = app({ orders: [order('a', [cutLine('A', 10, { color: nasty }), cutLine('B', 10, { color: nasty })], { orderNo: nasty })], challans: { 'RFD-1': cloth('RFD-1', 'A', 6) } });
  const pages = [];
  for (const tab of ['cloth', 'bulk', 'send']) {
    a.VPG.tab = tab; a.VPG.opened.add(nasty); a.VPG.openCards.add(`${nasty}|${a.VPG.data.lines[0].product}`); a.VPG.design = nasty; a.VPG.draft = { 'a|1': '"><u>typed' };
    pages.push(a.VPG_PAGES[tab]());
  }
  t.ok('names and typed words go on the page as text, never markup', pages.every(p => !p.includes('<img src=x') && !p.includes('"><u>typed')) && pages[0].includes('&lt;img') && pages[2].includes('value="&quot;&gt;&lt;u&gt;typed"'));
  t.ok('a challan waiting to be received has its button', pages[0].includes('data-vpg="askReceive" data-v="RFD-1"'));
  t.ok('the cloth notice names the challan', a.vpgNotes().some(n => n.title === 'Cloth sent to you' && n.text.startsWith('RFD-1')));
  t.ok('the three kept links are there, the PIN one only for a PIN sign-in', pages[0].includes('data-vpg="rfd"') && pages[0].includes('data-vpg="dates"') && !pages[0].includes('data-vpg="pin"'));
}
{
  const odd = '<u>unit';
  const sheet = (no, more) => Object.assign(cloth(no, 'A', 6), { lines: [{ orderNo: 'AMZ-1', sku: 'A', pcs: 6, metres: 6, unit: odd }] }, more);
  const a = app({ orders: [order('a', [cutLine('A', 10, { deliveryDate: '2026-12-20<u>due' })])], challans: { 'RFD-1': sheet('RFD-1'), 'RFD-2': sheet('RFD-2', arrived) } });
  a.VPG.card = { kind: 'issue', day: '2026-12-03', order: '', pick: '', type: '', text: '', q: '', photos: [] };
  const list = a.VPG_PAGES.cloth(), card = a.VPG_CARDS.issue();
  t.ok('a unit typed by the office goes on the page as text', [list, card].every(p => !p.includes(odd) && p.includes('&lt;u&gt;unit')));
  t.ok('a date that is not a date is not printed', !list.includes('<u>due'));
}
{
  const a = app({ orders: [order('a', [cutLine('A', 10)])] });
  a.PCL.err = 'could not be read.'; a.PCL.read = ''; a.vpgRender(); a.VPG.sendTab = 'goods';
  t.ok('while our challans are not read nothing is offered to send, and it says why', a.vpgClothLeft(a.vpgLine('a|0')) === 0 && a.VPG_PAGES.send().includes('Nothing can be sent until they are read'));
}
{
  const a = app({ orders: [order('a', [cutLine('A', 10)])] });
  const bytes = a.vpgXlFile(a.vpgOrdersSheet('', a.VPG.data.lines));
  t.ok('the Excel file is a real workbook', bytes[0] === 0x50 && bytes[1] === 0x4b && bytes.length > 2000);
  t.ok('the PDF is a real PDF with the total', (p => p.startsWith('%PDF-1.4') && p.includes('(4 pcs)'))(a.vpgChallanPdf(a.vpgChallanPaper({ no: 'DC-1', at: '2026-12-09 10:00', lines: [{ id: 'a|0', q: 4 }] }))));
}
{
  const text = PAGE_FILES.map(read).join('\n');
  t.ok('the page never asks for a second copy of a name the app has', !/^(?:const|let|function|async function) (?!vpg|VPG|vpIs)/m.test(text));
}
t.done();
