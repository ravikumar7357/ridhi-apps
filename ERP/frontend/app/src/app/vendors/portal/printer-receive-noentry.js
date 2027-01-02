/* ==== PRINTER'S VIEW · "PRINTER RECEIVE" (28 Dec) ====
 *
 * The same thing as "Not entered by printer" on the board (orders/board-receive-bypass.js), here on the printer's view: a line the
 * printer has not entered as sent only said "Waiting — the printer has not sent it yet", so goods already in hand could not be taken in.
 * "Printer receive" takes them in. The receipt is final and the line goes on as usual (cut, issue).
 *
 * WHERE: under the waiting note of a line the 15 Dec rule holds back, when nothing the printer entered is left to take in.
 * WHO: whoever may receive without the printer's entry (mayBypassPrinter, core/access-owners.js) and can also receive here (vprMay).
 * WHAT IS SAVED: the ordinary receipt, by the ordinary save (flowDueRecvSave), marked noPrinterEntry = { at, by, why }, shared over the
 * line's SKUs the same way Receive shares it. No approval step, unless a day other than today is typed (the usual accounts approval).
 * IF THE PRINTER ENTERS IT LATER: only what it sent less what is already in is offered, so the same goods are not taken in twice.
 * ERRORS: each one is said in the window, and nothing is saved. */

/** The button under the waiting note; '' for anybody who may not do this. */
const vprNoEntryBtn = (v, id) => (vprMay() && mayBypassPrinter() && v.most > 0
  ? `<div style="margin-top:4px"><button type="button" data-vprnoentry="${esc(id)}" style="width:auto;padding:5px 12px;font-size:12.5px;background:#b45309;border-color:#b45309" title="The goods are here but the printer has not entered them as sent. Receive them, so the line goes on.">Printer receive</button></div>`
  : '');

/** The portal line behind a button, with what it offers; null when it is not on screen any more. */
function vprNoEntryLine(id) {
  const [oid, i] = String(id).split('|'), o = (VP.rows || []).find(r => r && r.id === oid), l = o && voLines(o)[+i];
  return l ? { o, l, v: vprOffer(o, l), what: `${o.orderNo || o.id} ${l.sku || ''}`.trim() } : null;
}

/** What is still to come on the line: the figure the window starts with. */
function vprNoEntryLeft(v) {
  const left = flowR2(v.t.reduce((a, p) => a + p.cap * p.x.left / flowMostOf(p.x.unit, p.x.need, p.x.back), 0) || 0);
  return Math.min(v.unit === 'pcs' ? Math.floor(left + 1e-9) : left, v.most);
}

/** Checks what was typed, then saves the receipt. '' when saved, else what is wrong. */
async function vprNoEntrySave(id, f) {
  if (!mayBypassPrinter()) return BYPASS_NOT_YOURS;
  if (!vprMay()) return 'You do not have the right for this step. Ask Ravi or Deepak.';
  if (VPR.saving) return 'Still saving the last receive — wait a moment.';
  const n = vprNoEntryLine(id); if (!n) return 'That line is not on screen any more — press Refresh.';
  const { v, what } = n, q = flowR2(+f.qty || 0), pick = SHPB_BYPASS_WHY.find(w => w[0] === f.why), note = String(f.note || '').trim();
  if (!v.t.length) return `${what}: nothing is still to come on this line.`;
  if (v.pending > 0) return `${what}: the printer has entered it now — close this and use Receive.`;
  if (!(q > 0)) return 'Type how much came.';
  if (v.unit === 'pcs' && q !== Math.round(q)) return `${what}: pieces are whole.`;
  if (!pick) return 'Pick why it is received without the printer\'s entry.';
  if (pick[0] === 'other' && !note) return 'Write the reason in the note.';
  if (!f.date) return 'Put the day the goods came.';
  const got = q > v.most + 1e-9 ? null : vprSplit(q, v.t, v.unit === 'pcs');
  if (!got) return `${what}: ${flowQtyTxt(q, v.unit)} is more than the ${flowQtyTxt(v.most, v.unit)} still to come.`;
  const why = pick[0] === 'other' ? note : pick[1];
  VPR.saving = id;
  try {
    const er = await flowDueRecvSave(v.t[0].x.code || v.t[0].x.printer, got, { date: f.date, deduct: f.deduct !== false, bypass: { why },
      note: 'Received without the printer\'s entry: ' + why + (note && pick[0] !== 'other' ? ' · ' + note : '') });
    if (er) return er;
  } finally { VPR.saving = ''; }
  if (typeof flowVoProgSync === 'function') flowVoProgSync();   // the printer's copy of what came back
  VPR.said = flowDueRecvSave.said + ' Marked: printer had not entered it.';
  return '';
}

function vprNoEntryOpen(id) {
  const n = vprNoEntryLine(id);
  if (!n || !n.v.t.length) return vprSay('Nothing is still to come on that line — press Refresh.');
  const { v, what } = n, notSent = v.t.some(p => p.x.notSent > 0);
  ptOpenDialog({
    title: 'Printer receive — ' + what,
    subtitle: `${VP.name || VP.code} · ${flowQtyTxt(vprNoEntryLeft(v), v.unit)} still to come · the printer has not entered it as sent`,
    note: 'Use this only when the goods are in your hands. The receipt is final.',
    html: notSent ? '<label style="display:flex;gap:6px;align-items:center;margin-bottom:8px"><input id="vprNeDed" type="checkbox" checked style="width:auto"> No RFD challan was made for this cloth: take it off RFD stock</label>' : '',
    fields: [{ key: 'qty', label: `Received now (${v.unit === 'pcs' ? 'pieces' : 'metres'})`, type: 'number', step: v.unit === 'pcs' ? 1 : 0.01, min: 0, value: vprNoEntryLeft(v) },
      { key: 'date', label: 'Date the goods came', type: 'date', value: dToday() },
      { key: 'why', label: 'Why without the printer\'s entry', type: 'select', options: [['', '— pick —']].concat(SHPB_BYPASS_WHY), value: 'here' },
      { key: 'note', label: 'Note (lot, vehicle, quality…)', value: '' }],
    saveLabel: 'Receive',
    onSave: async f => {
      const box = $('vprNeDed'), er = await vprNoEntrySave(id, Object.assign({}, f, { deduct: !(box && !box.checked) }));
      if (er) return er;
      renderVp(); vprSay('');
      return '';
    },
  });
}

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') document.addEventListener('click', e => {
  const t = e.target && e.target.closest && e.target.closest('[data-vprnoentry]'); if (!t) return;
  e.preventDefault(); vprNoEntryOpen(t.getAttribute('data-vprnoentry'));
});
