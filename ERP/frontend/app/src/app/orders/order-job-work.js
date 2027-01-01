/* ================= ORDER CONSOLE · JOB WORK OF AN ORDER =================
 * Ravi, 1 Jan: the Job Work Register takes Custom orders only. An ordinary order is issued to a karigar, received back and corrected from
 * the Order Console, and the correction must be there "for all the orders".
 *
 * ONE WINDOW FOR EVERY ORDER, because the SHP / AMZ / B2B / SPY boards do not show them all (Shopify orders from before 28 Oct, older
 * LEG- orders, ready-made lines), and pieces out with a karigar on those must still come back. It opens from "Entries" on a board row, from
 * "Job Work entries" in an order's own window, and from "Order Console" on a row of the register.
 *
 * IT SAVES NOTHING ITSELF: Issue is the board's issue window, Receive is the register's receive window, Edit and Correction are the
 * register's own, so every check and every right is the one already there. The rows are the register's rows (pt_baseData).
 * ERRORS: said by those windows; a screen this account does not have is said where the button was pressed. */

/** An entry made against an order on the book; a Custom order entry carries its own Order ID in custOrder instead. */
const ojwIsOrderWork = r => !!String((r && r.orderNo) || '').trim();
const ojwMay = () => ['ord', 'shopprod'].some(t => (ME.tabs || []).includes(t));   // shopprod: the Order Console with Shopify orders only
const OJW_NO_SCREEN = 'This is issued and received in the Order Console, which is not open to your account. Ask Ravi or Deepak for it.';

/** Every karigar entry of an order, newest first; of one SKU when it is given. */
function ojwEntries(orderNo, sku) {
  const no = obUC(orderNo), only = sku ? obUC(sku) : '';
  return (PT.base || []).filter(r => r && obUC(r.orderNo) === no && (!only || obUC(r.sku) === only))
    .sort((a, b) => ptDtMs(b.issueDate) - ptDtMs(a.issueDate));
}

/** The order's SKUs: its lines on the book, then any SKU that only an entry names (a line since removed, or an entry on a wrong SKU). */
function ojwSkus(orderNo, sku) {
  if (sku) return [obUC(sku)];
  const no = obUC(orderNo);
  return [...new Set(ordLines().filter(l => l.orderNo === no).map(l => l.sku).concat(ojwEntries(no).map(r => obUC(r.sku))))];
}

function ojwEntryRow(r) {
  const n = k => nf(ptNum(r[k])), out = !r.frozen && ptNum(r.pendingPieces) > 0;
  return '<tr>'
    + `<td style="text-align:left">${esc(String(r.issueDate || '').split(',')[0])}</td>`
    + `<td style="text-align:left"><b>${esc(r.empName || '')}</b><div class="muted" style="font-size:11px">${esc(r.remarks || '')}</div></td>`
    + `<td class="num">${n('issuePieces')}</td><td class="num">${n('receivedPieces')}</td><td class="num">${n('rejectionPieces')}</td><td class="num">${n('pendingPieces')}</td>`
    + `<td style="text-align:left">${esc(String(r.receivingDate || '').split(',')[0]) || '<span class="muted">—</span>'}</td>`
    + `<td style="white-space:nowrap">${out && shpbMay('receive') ? `<button type="button" class="jw-btn jw-primary" data-shpb-recv="${esc(r.id)}">Receive</button> ` : ''}${jwFixButtons(r)}</td></tr>`;
}

/** One SKU of the order: what it is, Issue when pieces can go out, and its entries. */
function ojwSkuHtml(orderNo, sku) {
  const line = ordLines().find(l => l.orderNo === obUC(orderNo) && l.sku === sku), rows = ojwEntries(orderNo, sku);
  const canGo = line && line.open && !obIsLegacy(orderNo) ? shpbStages([line]).issW : 0;   // a LEG- order takes no new work: the save refuses it
  const what = line ? [line.articleSubtype || line.articleType || line.itemName, line.color, line.size].filter(Boolean).join(' · ') + ` · ${nf(line.qty)} pcs` : 'not on the order book now';
  const head = ['Issued on', 'Karigar', 'Issued', 'Received', 'Rejected', 'Pending', 'Received on', ''].map((h, i) => `<th${i > 1 && i < 6 ? ' class="num"' : ''}>${h}</th>`).join('');
  return '<div style="border:1px solid var(--line);border-radius:10px;padding:8px 10px;margin:0 0 10px">'
    + `<div style="display:flex;justify-content:space-between;gap:10px;align-items:center;margin-bottom:6px"><div><b>${esc(sku)}</b> <span class="muted">${esc(what)}</span></div>`
    + (canGo > 0 && shpbMay('issue') ? `<button type="button" data-ojw-issue="${esc(shpbKey(orderNo, sku))}" style="width:auto">Issue (${nf(canGo)} can go)</button>` : '') + '</div>'
    + (rows.length ? `<div class="xlwrap"><table class="xl"><thead><tr>${head}</tr></thead><tbody>${rows.map(ojwEntryRow).join('')}</tbody></table></div>`
      : '<div class="muted">Nothing issued to a karigar yet.</div>') + '</div>';
}

/** Says at once that the order is being read (the first read can take seconds, and the button would look dead), then reads it.
 *  False when the person closed that window meanwhile, or opened another: it is not put back in front of them. */
async function ojwReading(orderNo, read) {
  const reading = { title: 'Job Work — ' + obUC(orderNo), html: '<div class="muted">Reading the order and its entries…</div>' };
  ptOpenDialog(reading);
  await read();
  return PTD === reading;
}

/** Opens the window: a whole order, or one SKU of it. Correction requests are read first, so a change already asked for shows as asked. */
async function ojwOpen(orderNo, sku) {
  if (!ojwMay()) return ptOpenDialog({ title: 'Job Work — ' + obUC(orderNo), html: `<div class="muted">${esc(OJW_NO_SCREEN)}</div>` });
  if (JWC.rows === null && !(await ojwReading(orderNo, jwCorrLoad))) return;
  const skus = ojwSkus(orderNo, sku), rows = ojwEntries(orderNo, sku), sum = k => nf(rows.reduce((a, r) => a + ptNum(r[k]), 0));
  ptOpenDialog({
    title: 'Job Work — ' + obUC(orderNo) + (sku ? ' · ' + obUC(sku) : ''), wide: true,
    subtitle: `${nf(rows.length)} entr${rows.length === 1 ? 'y' : 'ies'} · ${sum('issuePieces')} issued · ${sum('receivedPieces')} received · ${sum('pendingPieces')} still out`,
    html: skus.map(s => ojwSkuHtml(orderNo, s)).join('') || '<div class="muted">This order has no line and no karigar entry.</div>',
  });
}

/** From another screen: the Order Console comes to the front with the order's window open. '' when it opened, else the sentence to show. */
async function ojwGo(orderNo, sku) {
  if (!ojwMay()) return OJW_NO_SCREEN;
  showTab('ord');
  if (await ojwReading(orderNo, ensureOrd)) await ojwOpen(orderNo, sku);
  return '';
}

/** From a screen that knows the SKU and not the order: the Order Console, searched for it. */
function ojwFindSku(sku) {
  if (!ojwMay()) return OJW_NO_SCREEN;
  showTab('ord');
  $('odQ').value = obUC(sku); renderOrd();
  return '';
}

/** The button that opens the window from an order's own window. None without the Order Console: other screens open that window too. */
const ojwBtn = orderNo => !ojwMay() ? '' : `<div style="margin-bottom:10px"><button type="button" class="ghost" data-ojw="${esc(orderNo)}" style="width:auto">Job Work entries: issue, receive, correct</button></div>`;

if ($('ptDlgBody')) $('ptDlgBody').addEventListener('click', e => {
  const hit = name => { const b = e.target.closest && e.target.closest('[' + name + ']'); return b ? b.getAttribute(name) : ''; };
  const order = hit('data-ojw'), issue = hit('data-ojw-issue'), edit = hit('data-bd-edit'), ask = hit('data-jw-ask');
  if (order) return ojwOpen(order);
  if (issue) return shpbDialog('issue', issue);
  if (edit) { ptDlgClose(); return bdEdit(edit); }
  if (ask) return jwCorrAskOpen(ask);
});
if ($('pbTable')) $('pbTable').addEventListener('click', async e => {
  const b = e.target.closest && e.target.closest('[data-ojw-go]'); if (!b) return;
  const r = (PT.base || []).find(x => x && x.id === b.getAttribute('data-ojw-go')); if (!r) return;
  const why = await ojwGo(r.orderNo, r.sku);
  if (why) { $('pbMsg').className = 'err'; $('pbMsg').textContent = why; }
});
