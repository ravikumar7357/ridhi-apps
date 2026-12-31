/* ================= PRINTER'S NEW PAGE · THE SMALL LINKS =================
 * Kept from the Vendor Portal (Ravi, 31 Dec 2026): Change my PIN, asking for RFD fabric, and the printer's own delivery dates.
 * The dates are written one field at a time onto the order as the database holds it now, never the whole order, because the
 * printer's copy of an order can show less than the whole of it. The first date a printer gave is kept (vpPromiseOnto).
 * WHEN A SAVE FAILS: the card says so and keeps what was typed. */
const vpgLinks = () => `<div class="row links">${vpOnPin() ? '<button class="link" data-vpg="pin">Change my PIN</button>' : ''}<button class="link" data-vpg="rfd">RFD fabric request</button><button class="link" data-vpg="dates">My delivery dates</button></div>`;
const vpgCardFoot = (act, words) => `<div class="row" style="justify-content:flex-end;margin-top:20px"><button class="btn" data-vpg="close">Cancel</button><button class="btn go" data-vpg="${act}"${VPG.busy ? ' disabled' : ''}>${VPG.busy ? 'Saving…' : words}</button></div>`;

/* ---- RFD fabric request: the portal's own asks (rfdSubmit, rfdSubmitSize) ---- */
const vpgRfdOrders = () => (VP.rows || []).filter(o => !['Received', 'Cancelled'].includes(o.status || 'Placed') && !flowVoIsFlow(o) && (rfdFabrics(o).length || rfdSizeGroups(o).length));
const vpgRfdOrder = () => vpgRfdOrders().find(o => o.id === VPG.card.order) || vpgRfdOrders()[0];
const vpgRfdChoices = o => [...rfdFabrics(o).map(f => ['m:' + f.fabric, `${f.fabric}, metres`]), ...rfdSizeGroups(o).map(g => ['p:' + g.key, `${g.size || g.key} ${g.what || ''}, pieces`])];
VPG_CARDS.rfd = () => {
  const o = vpgRfdOrder(), head = `<div class="row"><h2 id="vpgDlgTitle">RFD fabric request</h2>${VPG_CLOSE}</div>`;
  if (!o) return head + vpgEmpty('No order to ask against. Cloth for Production flow orders comes on our challan.');
  const f = VPG.card, field = (label, html) => `<h3>${label}</h3>${html}`;
  return head + field('Order', vpgSelect('card:order', 'Order', vpgRfdOrders().map(x => [x.id, x.orderNo || x.id]), o.id, 'full'))
    + field('What do you need?', vpgSelect('card:what', 'What do you need?', [['', 'Choose'], ...vpgRfdChoices(o)], f.what, 'full'))
    + field('How much?', `<input class="inp" inputmode="decimal" data-vpgset="card:q" data-vpgf="card:q" aria-label="How much" value="${esc(f.q)}">`)
    + field('Note (optional)', `<input class="inp" data-vpgset="card:note" data-vpgf="card:note" aria-label="Note" maxlength="300" value="${esc(f.note)}">`)
    + vpgCardFoot('sendRfd', 'Send request');
};
async function vpgSendRfd() {
  if (VPG.busy) return;
  if (!vpgMaySave()) return vpgToast('Only the printer asks for fabric.');
  const o = vpgRfdOrder(), { what, q, note } = VPG.card, [kind, name] = [what.slice(0, 1), what.slice(2)];
  if (!what) return vpgToast('Choose what you need.');
  VPG.busy = true; vpgDraw();
  let refused;
  try { refused = kind === 'm' ? await rfdSubmit(o, name, q, note) : await rfdSubmitSize(o, name, q, note); }
  catch (e) { refused = `The request for ${o.orderNo || o.id} was not saved: ${e.message || e}`; }
  VPG.busy = false;
  if (!refused) VPG.card = null;
  vpgRender();
  vpgToast(refused || `Request sent for ${o.orderNo || o.id}.`);
}

/* ---- the printer's own delivery dates ---- */
const vpgDateLines = () => VPG.data.lines.filter(l => vpgLeftToSend(l) > 0).sort(VPG_SORTS.due.by);
VPG_CARDS.dates = () => {
  const row = l => { const p = vpgProduct(l), value = VPG.card.dates[l.id] === undefined ? l.promised : VPG.card.dates[l.id];
    return `<tr><td>${esc(l.order)}</td><td>${esc(p.name)}<br><span class="mu">${esc(vpgFabricOf(p))}</span></td><td class="r">${vpgNum(vpgLeftToSend(l))} ${vpgUnit(l)}</td><td class="nw">${vpgDate(l.due)}</td><td><input class="inp" type="date" data-vpgdate="${esc(l.id)}" aria-label="Your date, ${esc(p.name)}, ${esc(l.order)}" value="${esc(value)}"></td></tr>`; };
  const lines = vpgDateLines();
  return `<div class="row"><h2 id="vpgDlgTitle">My delivery dates</h2>${VPG_CLOSE}</div>${lines.length
    ? `<div class="scroll"><table><thead><tr><th>Order</th><th>Product</th><th class="r">Left to send</th><th>Due date</th><th>Your date</th></tr></thead><tbody>${lines.map(row).join('')}</tbody></table></div>${vpgCardFoot('saveDates', 'Save dates')}`
    : vpgEmpty('Nothing left to send.')}`;
};
/** The dates that differ from what is saved, by order: { orderId: [{ index, lineId, sku, date }] }. */
function vpgChangedDates() {
  const byOrder = {};
  Object.entries(VPG.card.dates).forEach(([id, date]) => {
    const l = vpgLine(id), [orderId, index] = id.split('|'), { l: line } = vpgOrderLine(VP.rows, id);
    if (!l || !line || !date || date === l.promised) return;
    (byOrder[orderId] = byOrder[orderId] || []).push({ index: +index, lineId: line.lineId || '', sku: line.sku || '', date });
  });
  return byOrder;
}
/** Write one order's new dates onto its lines as they stand now. Returns the fields written. */
async function vpgSaveOrderDates(orderId, changes) {
  const path = `pt_vendorOrders/${VP.code}/${orderId}`, order = await ptGet(path), now = new Date().toISOString();
  const keys = Object.keys((order && order.lines) || {}).filter(k => order.lines[k]), patch = {};
  changes.forEach(c => {
    const key = keys[c.index], line = key !== undefined && order.lines[key];
    if (!line || (line.lineId || '') !== c.lineId || (line.sku || '') !== c.sku) throw new Error('the order has changed, close and open the dates again');
    Object.entries(vpPromiseOnto(line, c.date, now)).forEach(([field, v]) => { patch[`${path}/lines/${key}/${field}`] = v; });
  });
  await ptPatch(patch);
}
const vpgWithDates = (o, changes) => Object.assign({}, o, { lines: voLines(o).map((l, i) => {
  const c = changes.find(x => x.index === i);
  return c ? Object.assign({}, l, vpPromiseOnto(l, c.date, new Date().toISOString())) : l;
}) });
async function vpgSaveDates() {
  if (VPG.busy) return;
  if (!vpgMaySave()) return vpgToast('Only the printer gives delivery dates.');
  const byOrder = vpgChangedDates(), ids = Object.keys(byOrder), failed = [];
  if (!ids.length) return vpgToast('Those are already your dates.');
  VPG.busy = true; vpgDraw();
  for (const id of ids) {
    try {
      await vpgSaveOrderDates(id, byOrder[id]);
      VP.rows = VP.rows.map(o => (o.id === id ? vpgWithDates(o, byOrder[id]) : o));
    } catch (e) { const o = VP.rows.find(x => x.id === id); failed.push(`${(o && o.orderNo) || id}: ${e.message || e}`); }
  }
  VPG.busy = false;
  if (!failed.length) VPG.card = null;
  vpgRender();
  vpgToast(failed.length ? `Dates not saved for ${failed.join('; ')}.` : 'Your dates are saved.');
}
Object.assign(VPG_ACTIONS, {
  pin: () => pinOpenChange(),
  rfd: () => { VPG.card = { kind: 'rfd', order: '', what: '', q: '', note: '' }; },
  sendRfd: () => { vpgSendRfd(); },
  dates: () => { VPG.card = { kind: 'dates', dates: {} }; },
  saveDates: () => { vpgSaveDates(); },
});
