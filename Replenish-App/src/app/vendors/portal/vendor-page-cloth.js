/* ================= PRINTER'S NEW PAGE · RECEIVE CLOTH =================
 * The challans we sent this printer, one row each, with "Cloth received" (or "Confirm" for cloth they already hold), alone or
 * ticked together. No Undo (Ravi, 31 Dec): it asks "Are you sure?" first. The save is the portal's own (pclReceive,
 * printer-cloth.js). WHEN IT FAILS: challans are marked one by one; the first refusal stops, and the screen says what went in. */
const vpgPicked = key => (VPG.chosen.has(key) ? ' picked' : '');
const vpgTickBox = (key, label) => `<input type="checkbox" class="tick" data-vpg="choose" data-v="${esc(key)}" data-vpgf="choose:${esc(key)}" aria-label="Select ${esc(label)}"${VPG.chosen.has(key) ? ' checked' : ''}>`;
const vpgChallansShown = got => VPG.data.challans.filter(c => !!c.got === got && vpgChallanShown(c));
/* Only what is on screen can be ticked, so a search never acts on something hidden. */
const vpgTickable = () => vpgChallansShown(false).map(c => c.no);
const vpgChosen = () => vpgTickable().filter(k => VPG.chosen.has(k));

function vpgChallanBar(rows) {
  const n = vpgChosen().length, every = n === rows.length, lines = rows.filter(c => VPG.chosen.has(c.no)).flatMap(c => c.lines);
  return `<div class="pickall choose"><label><input type="checkbox" class="tick" data-vpg="chooseAll" data-vpgf="chooseAll"${every ? ' checked' : ''}${n && !every ? ' data-some' : ''}> <b>Select all ${vpgPlural(rows.length, 'challan')}</b></label>
    <span class="mu">${n ? `${n} selected, ${vpgRowsQty(lines)}` : 'Tick the challans that have reached you'}</span><span class="acts push"><button class="btn go" data-vpg="askReceiveChosen"${n ? '' : ' disabled'}>Confirm received${n ? ` (${n})` : ''}</button></span></div>`;
}
/* One row per challan, read left to right: challan, order id, design, fabric, quantity, then the rest (Ravi, 30 Dec). */
const VPG_CLOTH_HEADS = '<div class="crow chead"><b>Challan no</b><div class="citem"><b>Order ID</b><b></b><b>Design</b><b>Fabric and size</b><b class="r">Quantity</b><b>Due date</b></div><b class="r">Total</b><b>Status</b><b></b></div>';
function vpgClothItem(x) {
  const l = vpgLine(x.id), p = vpgProduct(l);
  return `<div class="citem"><span class="c-oid"><b>${esc(vpgOrderIds(l))}</b><span class="mu">${esc(l.order)}</span></span>${vpgPic(p)}<b class="c-design">${esc(p.name)}</b><span class="c-fab">${esc(vpgFabricOf(p))}</span><span class="r c-qty">${vpgNum(x.q)} ${esc(x.unit)}</span><span class="c-due ${vpgIsLate(l) ? 'red' : 'mu'}"><span class="phone-only">Due </span>${vpgDate(l.due)}</span></div>`;
}
/** The challan's quantities as sent; its unit can differ from the order's (cloth in metres for pieces). */
const vpgChallanQty = c => ['m', 'pcs'].map(u => [vpgSum(c.lines.filter(x => x.unit === u), x => x.q), u]).filter(([q]) => q > 0).map(([q, u]) => `${vpgNum(q)} ${u}`).join(' and ');
function vpgClothChallan(c) {
  const mark = c.got ? vpgTag('green', `${c.held ? 'Confirmed' : 'Received'} ${vpgDate(c.got)}`) : c.held ? vpgTag('blue', 'Use cloth already with you') : vpgTag('amber', 'On the way');
  const button = c.got ? '<span></span>' : `<button class="btn go" data-vpg="askReceive" data-v="${esc(c.no)}">${c.held ? 'Confirm' : 'Cloth received'}</button>`;
  return `<div class="crow ${vpgPicked(c.no)}"><div class="cid">${c.got ? '' : vpgTickBox(c.no, c.no)}<div><b>${esc(c.no)}</b><span class="mu">Sent ${vpgDate(c.date)}</span></div></div>
    <div>${c.lines.map(vpgClothItem).join('')}</div><b class="r">${vpgChallanQty(c)}</b><span>${mark}</span>${button}</div>`;
}
const vpgClothNotRead = () => (VPG.data.clothRead ? '' : `<div class="info">${PCL.err ? 'Your cloth challans ' + esc(PCL.err) : 'Reading your cloth challans…'} Nothing can be sent until they are read.</div>`);

function vpgClothList() {
  if (VPG.clothTab === 'issues') return vpgIssueList();
  const rows = vpgChallansShown(VPG.clothTab === 'got');
  if (!rows.length) return vpgEmpty(VPG.from || VPG.to ? 'No challan matches your dates' : 'No cloth is waiting to be received');
  return (VPG.clothTab === 'due' && rows.length > 1 ? vpgChallanBar(rows) : '') + `<section class="group">${VPG_CLOTH_HEADS}${rows.map(vpgClothChallan).join('')}</section>`;
}
VPG_PAGES.cloth = () => {
  const tab = (k, t) => `<button class="btn ${VPG.clothTab === k ? 'sel' : ''}" data-vpg="clothTab" data-v="${k}">${t}</button>`;
  return `<div class="panel">${vpgTopBar()}<div class="row tools">${vpgSearchCardBox()}<button class="btn warn" data-vpg="issue">Report issue</button>${vpgDateBox({ ordered: 'Date the cloth was sent' })}</div></div>
    <main class="panel list">${vpgClothNotRead()}<div class="row head seg">${tab('due', `To receive (${vpgDueChallans().length})`)}${tab('got', 'Received')}${tab('issues', `Issues sent (${vpgIssues().length})`)}<span class="mu wide-only">${VPG.clothTab === 'due' ? 'Please press Cloth received when the cloth reaches you' : ''}</span>${vpgOnlyNote()}</div>${vpgClothList()}</main>`;
};

/* ---- cloth received ---- */
VPG_CARDS.receive = () => {
  const nos = VPG.card.nos, one = nos.length === 1 ? nos[0] : '';
  return `<h2 id="vpgDlgTitle">Are you sure?</h2><p>${one ? `Has the cloth of ${esc(one)} reached you?` : `Have these ${nos.length} challans reached you? ${esc(nos.join(', '))}`} This cannot be undone.</p>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-vpg="close">Not yet</button><button class="btn go" data-vpg="receive"${VPG.busy ? ' disabled' : ''}>${VPG.busy ? 'Saving…' : 'Yes, received'}</button></div>`;
};
async function vpgReceiveCloth(nos) {
  if (VPG.busy) return;
  if (!vpgMaySave()) return vpgToast('Only the printer marks cloth received.');
  VPG.busy = true; vpgDrawIfShown();
  const done = [];
  let refused = '';
  for (const no of nos) {
    refused = await vpgMarkReceived(no);
    if (refused) break;
    done.push(no); VPG.chosen.delete(no);
  }
  VPG.busy = false; VPG.card = null;
  const thanks = done.length > 1 ? `Thank you. ${done.length} challans are marked as received.` : done.length ? `Thank you. ${done[0]} is marked as received.` : '';
  vpgRender();
  vpgToast([thanks, refused].filter(Boolean).join(' '));
}
/** One challan; '' when marked, else why not. */
async function vpgMarkReceived(no) {
  try { return await pclReceive(no); }
  catch (e) { return `Challan ${no} was not marked received: ${e.message || e}. Try again.`; }
}
Object.assign(VPG_ACTIONS, {
  clothTab: v => { VPG.clothTab = v; if (v === 'issues') vpgIssuesRead(); },
  chooseAll: () => { const keys = vpgTickable(), all = vpgChosen().length === keys.length; keys.forEach(k => { if (all) VPG.chosen.delete(k); else VPG.chosen.add(k); }); },
  askReceive: no => { VPG.card = { kind: 'receive', nos: [no] }; },
  askReceiveChosen: () => { VPG.card = { kind: 'receive', nos: vpgChosen() }; },
  receive: () => { vpgReceiveCloth(VPG.card.nos); },
});
