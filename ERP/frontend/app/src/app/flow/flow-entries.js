/* ================= PRODUCTION FLOW · THE FACTORY'S OWN ENTRIES, OPENED FOR THE LINE =================
 * Ravi, 10 Oct: the lines move to Cutting by themselves, "then wahan se cutting ki entry ho jise hum abhi individual kar
 * rahe h (abhi ki cutting flow par impact na ho)", the Job Work issue / receive from Raw cutting in store showing the store
 * balance, then QC — then ready for India stock. So each bucket opens THE SAME entry form the factory uses today, filled
 * in for the line (SKU, order, pieces), and the entry is made and saved there exactly as now: same register, same checks,
 * same caps. Nothing here writes a register. A test order has no real entry — it keeps its Simulate buttons.
 * The forms are filled the way the Fabric tab's stage buttons fill theirs (fabEntryOpen): open the tab and the box, set
 * the SKU as typed, draw, set the order, draw again, then the pieces. */

/** Can this account open that screen at all? */
const flowMay = tab => !!(ME.admin || (ME.tabs || []).includes(tab));
/** Open a "+ New …" box on its screen if it is shut (its toggle loads what the form needs). */
async function flowOpenBox(boxId, toggleId) {
  const box = $(boxId), t = $(toggleId);
  if (box && box.classList.contains('hide') && t && typeof t.onclick === 'function') await t.onclick();
}
const flowSay = (t, bad) => { if ($('flMsg')) { $('flMsg').className = bad ? 'err' : 'muted'; $('flMsg').textContent = t; } };

/** The pieces of a line that can be cut today: what is back from the printer (or the embroidery vendor), less what is cut.
 *  A line with scrapped pieces is already counted by flowState (flowCountScrap): its replacements are in s.canCut. */
const flowCutNow = (r, s) => (s.recounted || (s.route === 'emb' && !s.embDept) ? (s.canCut || 0)   // emb: only what came back from the embroidery vendor
  : Math.max(0, Math.min(+r.qty || 0, s.printed ? (s.back || 0) : (+r.qty || 0)) - (s.cut || 0)));   // only what is back to cut
/** Cutting Data → a new cutting entry for the line: SKU, order, the pieces still to cut, the plan's fabric. */
async function flowCutEntry(r, s) {
  if (!flowMay('pcut')) return flowSay('Cutting Data is not open to this account — ask for the Cutting right.', true);
  try {
    /* The page first, then its own form: opening Cutting can land on To cut (the Cutting Desk, 25 Nov), which sets the form aside. */
    showTab('pcut'); flowEmbedOff('pcut'); await flowOpenBox('cwBox', 'cwToggle'); if (typeof ensureCutForm === 'function') await ensureCutForm();
    $('cwSku').value = obUC(r.sku); cutSkuTyped(); renderCutForm();
    $('cwOrd').value = r.orderNo; renderCutForm();
    $('cwPcs').value = flowCutNow(r, s);
    const fab = s.plan && s.plan.fabric && s.plan.fabric.name, sel = $('cwFabric');
    if (fab && sel && [...sel.options].some(o => o.value === fab)) sel.value = fab;
    if (typeof renderCutFab === 'function') renderCutFab();
    /* the printed fabric printed for this line, in the remarks — the Cutting Data form keeps its own fabric list */
    const pf = flowCutFabricOf(r, s.plan); if (pf.code && $('cwRemarks') && !String($('cwRemarks').value || '').trim()) $('cwRemarks').value = 'Printed fabric ' + pf.code;
    if ($('cwBox').scrollIntoView) $('cwBox').scrollIntoView({ block: 'start', behavior: 'smooth' });
  } catch (e) { flowSay('Cutting Data is open — the form could not be filled in by itself (' + (e.message || e) + '); type the line in.', true); }
}
/** The line's Job Work in the Order Console, to issue it to a karigar or take pieces back: the register takes Custom orders only (Ravi, 1 Jan). */
async function flowJobWorkEntry(r) {
  const why = await ojwGo(r.orderNo, r.sku);
  if (why) flowSay(why, true);
}
/** What can go to a karigar now: what is cut (or back from the printer as pieces) less what is issued. A line with scrapped
 *  pieces is already counted by flowState (flowCountScrap), so both give the same figure. */
/*  Whether cutting comes first is the line's state to say (s.cutReq): PPC's "Job Work" route skips it even for an item whose
 *  master says cut (28 Nov: such a custom item showed 0 to issue while PPC showed it in store). */
const flowIssuable = (r, s) => s.recounted ? s.canIssue : Math.max(0, ((s.cutReq != null ? s.cutReq : r.cutReq) ? s.cut : (s.printed ? s.back : +r.qty || 0)) - (s.issuedNet != null ? s.issuedNet : (s.issued || 0)));
/** The store's balance of a SKU's cut pieces (Store Stock Balance, P|SKU); null while the store is not read. */
const flowStorePcs = sku => flowPrintedStock({ kind: 'sku', code: obUC(sku) }, '');
