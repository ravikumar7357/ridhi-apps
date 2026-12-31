/* ================= RECEIVER'S PAGE · RECEIVE, REJECT AND FINISH THE GATE NUMBER =================
 * MONEY AND STOCK SAFETY (Ravi, 31 Dec 2026):
 *   - the only receipt writer is the one every receive screen uses (vprReceiveFor → flowDueRecvSave), the reject is vprReject;
 *   - everything is read again before saving, and a line is refused when less is on the way than the screen showed, so a
 *     second press, a second computer or a retry after a lost answer cannot take the same goods in twice;
 *   - a receipt is never more than sent − received − rejected;
 *   - several lines are saved one by one and stop at the first failure, saying what went in;
 *   - a gate number is finished by compare-and-set (ptCas).
 * ERRORS: every failure is said in red on the page; nothing fails quietly here. */

/** Ask first (there is no Undo), then run `save`. The save says its own outcome on the page. */
function rcvConfirm(subtitle, saveLabel, save) {
  ptOpenDialog({ title: 'Are you sure?', subtitle, saveLabel, onSave: async () => { await save(); return ''; } });
}

/* ---- taking goods in ---- */
/** What pressing Receive on these deliveries would save, as the rows show it now; null when there is nothing or something is wrong. */
function rcvPlan(nos) {
  const e = rcvGieOpen(), deliveries = nos.map(no => rcvD().sent.find(s => s.no === no));
  if (!e || !rcvMay() || !deliveries.length || deliveries.some(s => !s || !rcvGieHas(e, s))) return null;
  const takes = deliveries.flatMap(rcvTakesOf);
  if (takes.some(t => t.error) || !takes.some(t => t.got + t.rej > 0)) return null;
  const rows = takes.filter(t => t.got + t.rej > 0).map(t => {
    const l = rcvLine(t.id);
    return { key: t.key, id: t.id, delivery: t.delivery.no, challan: t.delivery.older ? '' : t.delivery.no, olderKey: t.delivery.older ? t.delivery.no : '', got: t.got, rej: t.rej, why: t.why,
      note: t.why === 'Other' ? t.note.trim() : '', unit: t.unit, onDelivery: t.sent, seen: rcvSentQty(l, 'way'), what: `${l.order} ${rcvProduct(l).name}` };
  });
  return { gie: e.no, rows, does: rcvDoesText(takes) };
}
/** "Receive 200 m from the fabric the printer already holds" — said before it is received (Vishesh, 4 Dec). */
function rcvHeldWarning(rows) {
  const held = [...new Set(rows.flatMap(r => rcvD().challans.filter(c => c.held && !c.got && c.lines.some(x => x.id === r.id)).map(c => c.no)))];
  return held.length ? ` The printer used fabric it already held (${held.join(', ')}); no new cloth was sent for it.` : '';
}
function rcvAskReceive(nos) {
  const plan = rcvPlan(nos);
  if (!plan || RCV.saving) return;
  const about = `${plan.does}, against ${rcvGieLabel(plan.gie)}. There is no Undo.${rcvHeldWarning(plan.rows)}`;
  rcvConfirm(about, plan.rows.some(r => r.got > 0) ? 'Yes, receive' : 'Yes, reject', () => rcvSaveTakes(plan));
}
/** Save the plan line by line; stops at the first failure and says what went in. */
async function rcvSaveTakes(plan) {
  if (RCV.saving) return;
  RCV.saving = true;
  rcvSay('Saving…');
  rcvDraw();
  const saved = [], done = {};
  let problem = '';
  try {
    problem = (await rcvRead(rcvReadAgain)) ? 'The figures could not be read again, so nothing was saved.' : await rcvGateStillOpen(plan.gie);
    for (const row of plan.rows) {
      if (problem) break;
      problem = await rcvSaveRow(plan.gie, row, done);
      if (!problem) { saved.push(row); delete RCV.take[row.key]; RCV.rejecting.delete(row.key); RCV.chosen.delete(row.delivery); }
    }
  } catch (e) { problem = 'Could not save: ' + ((e && e.message) || e); }
  finally { RCV.saving = false; }
  rcvSayOutcome(saved, problem, done);
  rcvDraw();
}
function rcvSayOutcome(saved, problem, done) {
  const rows = saved.concat(Object.values(done).map(d => d.part).filter(Boolean));
  const said = rows.map(r => [r.got > 0 && `${rcvNum(r.got)} ${r.unit} received`, r.rej > 0 && `${rcvNum(r.rej)} ${r.unit} rejected`].filter(Boolean).join(', ') + ` (${r.what})`).join('; ');
  if (!problem) { rcvSay(`Saved: ${said}.`); return; }
  rcvSay(said ? `Stopped. ${problem} Already saved: ${said}. Nothing after that was saved.` : problem, true);
}
/** '' when the gate number is still open in the database. */
async function rcvGateStillOpen(no) {
  const fresh = await ptGetFresh('pt_gateEntries/' + no);
  return fresh && fresh.status === 'Open' ? '' : `${rcvGieLabel(no)} is no longer open, so nothing was saved.`;
}
/** What is still on the way on this row's own delivery challan: other goods of the same line must not stand in for it. */
function rcvLeftOnDelivery({ delivery, id }) {
  const s = rcvD().sent.find(x => x.no === delivery), row = s && rcvWayLines(s).find(x => x.id === id);
  return row ? row.q : 0;
}
/** Another open entry may have named the delivery since the screen was drawn. */
function rcvStillOnNumber({ delivery }) {
  const e = rcvGieOpen(), s = rcvD().sent.find(x => x.no === delivery);
  return !!(e && s && rcvGieHas(e, s));
}
/** Why this row may not be saved on the figures just read; '' when it may. done: what this press has saved per line. */
function rcvRowProblem(row, done) {
  const p = (vprPendingAll() || []).find(x => x.id === row.id), before = (done[row.id] || {}).qty || 0;
  const pending = p ? flowR2(p.sent - p.got) : 0, total = flowR2(row.got + row.rej);
  if (!rcvStillOnNumber(row)) return `${row.what}: ${row.delivery} is no longer on this GIE number. Check the gate entry with the guard.`;
  const changed = `${row.what}: it changed since you looked (some may already be received). Look at it and do it once more if it is still needed.`;
  if (!p || pending < flowR2(row.seen - before) - 0.001 || rcvLeftOnDelivery(row) < row.onDelivery - 0.001) return changed;
  if (total > pending + 0.001) return `${row.what}: only ${rcvNum(pending)} ${row.unit} is still on the way.`;
  if (row.got > p.v.n + 0.001) return `${row.what}: only ${rcvNum(p.v.n)} ${row.unit} can be received.`;
  return '';
}
/** What the receipt and the reject keep about where the goods came in. A delivery with no challan is named by its own key
 * ('Older <code> <time>'), or the goods would be counted against the oldest delivery of the line (31 Dec). */
function rcvStamp(gie, { challan, olderKey }) {
  return Object.assign({ gie, challan }, olderKey ? { olderKey } : {});
}
/** Receive, then reject, one line of one delivery; '' when both are saved, else what went wrong. */
async function rcvSaveRow(gie, row, done) {
  const wrong = rcvRowProblem(row, done);
  if (wrong) return wrong;
  const stamp = rcvStamp(gie, row);
  const entry = done[row.id] || (done[row.id] = { qty: 0 });
  if (row.got > 0) {
    const er = await vprReceiveFor(row.id, row.got, stamp);
    if (er) return er;
    entry.qty = flowR2(entry.qty + row.got);
  }
  if (row.rej > 0) {
    const er = await rcvReject(row, stamp);
    if (er) {
      if (row.got > 0) {   // received but not rejected: the box must not offer what just went in
        entry.part = Object.assign({}, row, { rej: 0 });
        RCV.take[row.key] = { got: '0', rej: String(row.rej), why: row.why, note: row.note };
      }
      return er;
    }
    entry.qty = flowR2(entry.qty + row.rej);
  }
  return '';
}
function rcvReject(row, stamp) {
  const { o } = rcvRaw(row.id);
  if (!o) return `${row.what}: that order is not on the list any more.`;
  return vprReject(row.id, row.rej, row.why, row.note, { code: o.vendorCode, name: o.vendorName || voName(o.vendorCode), rows: VO.rows, stamp });
}

/* ---- finishing the gate number ---- */
/* The store says when it is through; only then is a difference from the gate's count known. A difference never stops the finish:
 * it is kept on the entry as the GIE flag. */
function rcvAskFinish() {
  const e = rcvGieOpen();
  if (!e || !rcvMay()) return;
  const differs = rcvGieDifference(e, rcvGieTally(rcvGieRowsCame(e.no)));
  rcvConfirm(`Finish ${rcvGieLabel(e.no)}. ${differs ? `It will be flagged: ${differs}.` : 'It agrees with the gate.'} Goods that come later need their own GIE number.`,
    'Yes, finish', () => rcvFinish(e.no));
}
async function rcvFinish(no) {
  if (RCV.saving) return;
  RCV.saving = true;
  try {
    const unread = await rcvRead(rcvReadAgain);
    const problem = unread ? 'The figures could not be read again, so it was not finished.' : await rcvWriteFinish(no);
    if (problem) rcvSay(problem, true);
  } catch (e) { rcvSay('Could not save: ' + ((e && e.message) || e), true); }
  finally { RCV.saving = false; }
  rcvDraw();
}
/** Mark the entry done if nobody changed it meanwhile; '' when written (and said). */
async function rcvWriteFinish(no) {
  const path = 'pt_gateEntries/' + no, fresh = await ptGetFresh(path), name = rcvGieLabel(no);
  if (!fresh || fresh.status !== 'Open') return `${name} is already finished.`;
  const flag = rcvGieDifference(fresh, rcvGieTally(rcvGieRowsCame(no))), next = Object.assign({}, fresh, { status: 'GRN done', flag });
  if (await ptCas(path, fresh, next)) return `${name} was changed by somebody else just now. Look at it and finish it again.`;
  RCV.gates = RCV.gates.map(e => (e.no === no ? next : e));
  rcvGieClose();
  rcvSay(flag ? `${name} finished with a GIE flag: ${flag}` : `${name} finished. It agrees with the gate.`);
  return '';
}
