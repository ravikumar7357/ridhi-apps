/* ==== RECEIVE WITHOUT THE PRINTER'S ENTRY (24 Dec) ====
 *
 * Since 15 Dec a line on a print order can be received only once the printer has entered it as sent (flowVsCheck). When the goods were
 * already here and the printer had not entered them, the order got stuck: not received, so not cut and not issued. The button "Not
 * entered by printer" on the board's Printer receive cell takes those goods in. Cut and Issue then open by themselves, because they
 * follow what has come back from the printer.
 *
 * WHERE: only on lines that rule holds back. A line it does not cover (a print order from before 15 Dec, or none known), or one the
 * printer has entered in full, has the ordinary Receive button alone.
 * WHO: the people who already receive, cut or issue on the boards (shpbMay). No new right. Never a vendor.
 * WHAT IS SAVED: the ordinary receipt, by the ordinary save (flowDueRecvSave) — on the line's challan, or a record challan when no
 * RFD challan went. Only the "printer has not said it sent" check is skipped: whole pieces, never more than is still to come, the date
 * rules and the two-people-at-once guard all hold. The receipt carries noPrinterEntry = { at, by, why }, and its note says it too.
 * IF THE PRINTER ENTERS IT LATER: what is offered is what it sent less what is already in, so the same goods are not offered twice.
 * ERRORS: each one is said in the window or on the line above the board, and nothing is saved. */

const SHPB_BYPASS_WHY = [['here', 'Goods are here, the printer has not entered them'], ['portal', 'The printer cannot use the portal'],
  ['urgent', 'Urgent order, cannot wait for the entry'], ['other', 'Other (write it in the note)']];

const shpbMayBypass = () => !(typeof spIsVendor === 'function' && spIsVendor()) && ['prcv', 'cut', 'issue'].some(shpbMay);

/** Does the 15 Dec rule hold this line back? Read from the line's flow state, which the board already has. If it cannot be read the
 *  button stays: the window checks again before anything is saved. */
function shpbHeldByRule(r) {
  try {
    const s = shpbFlowState(r); if (!s) return false;
    const pv = flowVsPending(s.key, false, s.fabUnit || 'm', s.po);
    return !pv.free && pv.pending < flowR2((+s.fabNeed || 0) - (s.challan ? +s.challan.recv || 0 : 0)) - 0.005;
  } catch (e) { console.warn('[board] the printer\'s entry was not read:', r && r.sku, (e && e.message) || e); return true; }
}

/** The second button of a Printer receive cell; '' when nothing waits there, the rule does not hold it, or the person does none of these steps. */
function shpbBypassBtn(r, key, waiting) {
  if (!(waiting > 0) || !shpbMayBypass() || !shpbHeldByRule(r)) return '';
  return '<div><button type="button" class="ghost" data-shpb-act="bypass" data-key="' + esc(key) + '" style="width:auto;padding:0 7px;font-size:10.5px;line-height:18px;color:#b45309"'
    + ' title="The goods are here but the printer has not entered them as sent. Receive them, so the line can be cut and issued.">Not entered by printer</button></div>';
}

/** What this line's printer still owes, as the receive screens have it; null when nothing is. */
function shpbBypassRow(r) {
  const k = flowKey(r.orderNo, r.sku);
  return flowDueToTakeIn().find(x => x.l.key === k) || null;
}

/** Checks what was typed, then saves the receipt. '' when saved, else what is wrong. */
async function shpbBypassSave(r, v) {
  if (!shpbMayBypass()) return 'You do not have the right for this step. Ask an admin.';
  const x = shpbBypassRow(r); if (!x) return 'Nothing is still to come from the printer on this line. Press Refresh.';
  const q = +v.qty || 0, pick = SHPB_BYPASS_WHY.find(w => w[0] === v.why), note = String(v.note || '').trim();
  if (!(q > 0)) return 'Type how much came.';
  if (!pick) return 'Pick why it is received without the printer\'s entry.';
  if (pick[0] === 'other' && !note) return 'Write the reason in the note.';
  if (!v.date) return 'Put the day the goods came.';
  const why = pick[0] === 'other' ? note : pick[1];
  return flowDueRecvSave(x.code || x.printer, { [x.l.key]: q }, { date: v.date, deduct: v.deduct !== false, bypass: { why },
    note: 'Received without the printer\'s entry: ' + why + (note && pick[0] !== 'other' ? ' · ' + note : '') });
}

function shpbBypassOpen(key) {
  const say = (t, bad) => { $('odMsg').className = bad ? 'err' : 'muted'; $('odMsg').textContent = t; };
  const r = shpbLineOf(key); if (!r) return;
  if (!shpbMayBypass()) return say('You do not have the right for this step. Ask an admin.', true);
  if (typeof FLOW === 'undefined' || !FLOW.ppc) return say('The printers\' orders are still being read. Try again in a moment.', true);
  const x = shpbBypassRow(r), who = (r.shopOrderNo || r.orderNo) + ' · ' + r.sku;
  if (!x) return say(who + ' has nothing still to come from a printer.', true);
  const sent = flowVsPending(x.l.key, false, x.unit, x.po);
  if (sent.free) return say('This line does not need the printer\'s entry. Use the Receive button, or ask the person who receives.', true);
  if (sent.pending >= x.left - 0.005) return say('The printer has entered this line as sent. Use the Receive button, or ask the person who receives.', true);
  ptOpenDialog({
    title: 'Receive without the printer\'s entry — ' + who,
    subtitle: `${x.printer} · ${flowQtyTxt(x.left, x.unit)} still to come · `
      + (sent.pending > 0 ? `the printer has entered only ${flowQtyTxt(sent.pending, x.unit)}` : 'the printer has not entered it as sent'),
    note: 'Use this only when the goods are in your hands. After saving, this line can be cut and issued.',
    /* the same question the ordinary receive window asks, only where it matters */
    html: x.notSent > 0 ? '<label style="display:flex;gap:6px;align-items:center;margin-bottom:8px"><input id="shpbBpDed" type="checkbox" checked style="width:auto"> No RFD challan was made for this cloth: take it off RFD stock</label>' : '',
    fields: [{ key: 'qty', label: `Received now (${x.unit === 'pcs' ? 'pieces' : 'metres'})`, type: 'number', step: x.unit === 'pcs' ? 1 : 0.01, min: 0, value: x.left },
      { key: 'date', label: 'Date the goods came', type: 'date', value: dToday() },
      { key: 'why', label: 'Why without the printer\'s entry', type: 'select', options: [['', '— pick —']].concat(SHPB_BYPASS_WHY), value: '' },
      { key: 'note', label: 'Note (lot, vehicle, quality…)', value: '' }],
    saveLabel: 'Receive',
    onSave: async v => {
      const box = $('shpbBpDed'), er = await shpbBypassSave(r, Object.assign({}, v, { deduct: !(box && x.notSent > 0 && !box.checked) }));
      if (er) return er;
      shpbAfter(); say(flowDueRecvSave.said + ' Marked: printer had not entered it.');
      return '';
    },
  });
}
