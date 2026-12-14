/* ================= REIMBURSEMENT · SHIPMENTS: shipped vs received per SKU, Find missing units, the case drawer (1 Dec 2026) =================
 * Screen: Reimbursement › Shipments (tab 'reimbShip', pane paneReimbShip; core/nav.js calls ensureReimbShip when it opens). It
 * comes with the Reimbursement right (TAB_INHERIT reimbShip: 'reimb'): no Access box of its own. SELLORA CHANGES NOTHING AT
 * AMAZON: it lines up what was shipped against what Amazon received, writes the case text, keeps the evidence and the case's
 * progress; the person files the case in Seller Central. Nothing here calls Amazon or the backend.
 *
 * REUSED, NOT COPIED: the data (RBD / rbLoadAll, reimb-overview.js, over rbLoad: the backend's reimbInbound, else the uploaded
 * shipment contents, reimb-data.js); received as every page judges it (rbInboundRecv: the larger of the shipment data's count
 * and the ledger's Receipts); what Amazon already paid per SKU (rbItems' inbound netting); the value order (rbValue / rbRates:
 * sourcing → ≈ landed → ≈ Amazon's rate → units only); RB's wait, deadline and items per case; the case records and their
 * trail (RBC / rbCaseSave, the same reimbCases records To Claim writes — no new collection); the case text (rbCaseText); the
 * upload dialog (rbUpOpen, with the shipment contents first); the boxes, pills and notes (rb- classes); the "data as of" bar's
 * look (ads-numbers.js: ads-asof, tDayTxt).
 *
 * THE RULES (the page's "How Sellora decides" says the same):
 *   per SKU      received = the shipment data's count, else the ledger's Receipts for that shipment + FNSKU; found later = what
 *                the ledger shows beyond the export's count; difference = received − shipped (red short, amber over, green
 *                match); missing = short − found later; already reimbursed = Amazon's Inbound payouts for that FNSKU (rbItems);
 *                claimable = missing − already reimbursed, only when
 *                  · Amazon is done counting: the shipment is CLOSED (or its status is unknown) and RB.WAIT.inbound days have
 *                    passed since the start (delivery, else close, else first check-in) — rbClaimState, the one rule To Claim
 *                    and Overview read too (Stage 4: a shipment still Receiving after 15 days was claimable here alone;
 *                    Amazon reconciles a shipment only once it is Closed);
 *                  · the window is open: RB.DEADLINE.inbound days after the start (not confirmed yet), the last day included;
 *                  · no case beyond Draft holds that SKU (the duplicate guard: a second claim reads as abuse).
 *                Overages are shown, never claimed (Amazon may offset them against shortages in the same shipment).
 *   cases        at most RB.MAX_ITEMS SKUs a case: a shipment with more is split into numbered cases ("case 2 of 2"). Part 1
 *                is To Claim's own record reimbCases/{brand}_inbound_{shipment}; part n is {brand}_inbound_{shipment}-part{n}.
 *   stages       Draft → Filed → Waiting on Amazon → Reimbursed / Partly reimbursed / Denied → Reopened (from Partly or
 *                Denied). On the record: stage, and the status To Claim and Overview read (RBSH_STAGE: filed / waiting /
 *                reopened = 'in_case', so Overview's Open cases counts each case once, with its own estimate; reimbursed and
 *                partly = 'paid'; denied = 'archived', reason "Denied by Amazon"; draft = 'draft', which blocks nothing).
 *   evidence     invoices (number, date, supplier, units per SKU) and proofs of delivery / bills of lading. This app does
 *                NOT initialise Firebase Storage (core/setup.js names a bucket but never calls getStorage), so the FILES stay
 *                in this browser (IndexedDB selloraReimbFiles, key reimbCases/<record id>/<file id>) and reimbCases keeps only
 *                each file's name, size, type and the invoice fields; the drawer says so.
 *   products     every SKU line shows its ASIN (linked to Amazon, rbAsinHtml). The search also finds a shipment by an ASIN or a
 *                parent ASIN of one of its SKUs, typed in any case (rbAsinHit); the Parent ASIN filter (after the status chips,
 *                RBSH.par) keeps the shipments holding a product under it. Both narrow the table only, never the boxes.
 *   Excel        "Download Excel" (the page kit's pkExport, registered as 'rbship'): rbshXlSpec — the table as filtered and
 *                sorted (every row), "SKU lines", and a Summary with the period, the sources, the choices and the boxes.
 * Main functions: ensureReimbShip, renderReimbShip, rbshModel, rbshShip, rbshRows, rbshFindList, rbshParts, rbshOpenCases,
 * rbshDrOpen, rbshDrDraw, rbshSave, rbshGo, rbshCaseText, rbshInvWarn, rbshChecklist, rbshMatch, rbshReopenText, rbshCsv,
 * rbshXlSpec, rbshNextStep. */

// par: the Parent ASIN filter ('' = all; drawn after the status chips).
const RBSH = { brand: 'ALL', period: '6', st: [], q: '', find: false, sort: { k: 'created', dir: -1 }, shown: 50, open: new Set(), note: '', par: '' };
const RBSH_PREFS = 'rbShipPrefs';
const RBSH_STEP = 50;       // rows before "Show more"
const RBSH_FOLLOW = 7;      // days with no answer from Amazon before "follow up"
const RBSH_OLD = 7;         // shipment contents uploaded, or a ledger ending, more than this many days ago: red in the bar
const RBSH_MAX_FILE = 15 * 1024 * 1024;   // one invoice or proof file, at most (this browser keeps it)
const RBSH_PERIODS = ['3', '6', '12'];
// Amazon's shipment statuses, in the three groups the status filter shows. Stage 5: Working and Shipped are one "In progress"
// (nothing to claim before Amazon receives); the row still says Amazon's own status, coloured as before.
const RBSH_GROUPS = [['progress', 'In progress', ['WORKING', 'SHIPPED', 'IN_TRANSIT', 'DELIVERED']],
  ['receiving', 'Receiving', ['CHECKED_IN', 'RECEIVING']], ['closed', 'Closed', ['CLOSED']]];
const RBSH_GROUP_CLS = { progress: 'rb-st-case', receiving: 'rb-d-rev', closed: 'rb-st-paid', '': 'rb-st-archived' };
const rbshCls = sh => (sh.status === 'WORKING' ? 'rb-st-wait' : RBSH_GROUP_CLS[sh.group]);
// A choice kept from before Stage 5 ("working", "shipped") reads as In progress.
const rbshStKeys = l => [...new Set((l || []).map(k => (k === 'working' || k === 'shipped' ? 'progress' : k)))].filter(k => RBSH_GROUPS.some(g => g[0] === k));
// A case's stages: words, look, and the status To Claim and Overview read.
const RBSH_STAGE = {
  none: { t: 'No case', cls: 'rb-st-archived' },
  draft: { t: 'Draft', cls: 'rb-st-wait', status: 'draft' },
  filed: { t: 'Filed', cls: 'rb-st-case', status: 'in_case' },
  waiting: { t: 'Waiting on Amazon', short: 'Waiting', cls: 'rb-st-case', status: 'in_case' },
  reimbursed: { t: 'Reimbursed', cls: 'rb-st-paid', status: 'paid' },
  partly: { t: 'Partly reimbursed', short: 'Partly', cls: 'rb-d-act', status: 'paid' },
  denied: { t: 'Denied', cls: 'rb-st-expired', status: 'archived' },
  reopened: { t: 'Reopened', cls: 'rb-st-claim', status: 'in_case' },
  archived: { t: 'Archived', cls: 'rb-st-archived', status: 'archived' },   // archived on To Claim (not a Shipments stage)
};
// Where each stage may go next ('filed' only through "Mark as filed", with the case ID).
const RBSH_NEXT = { none: ['draft', 'filed'], draft: ['draft', 'filed'], filed: ['waiting', 'reimbursed', 'partly', 'denied'],
  waiting: ['reimbursed', 'partly', 'denied'], reopened: ['waiting', 'reimbursed', 'partly', 'denied'], partly: ['reopened', 'reimbursed'],
  denied: ['reopened'], reimbursed: [], archived: [] };
const RBSH_OPEN = ['filed', 'waiting', 'reopened'];
// Filing it in Seller Central. Verify the menu names there the first time.
const RBSH_STEPS = ['Seller Central → Send to Amazon (Shipping queue) → open the shipment',
  'Its Reconcile / "Research missing units" option, for each SKU below',
  'No such option on the shipment: Help → Contact us (Get support) → Fulfillment by Amazon → FBA inbound shipment',
  'Paste the case text; attach the invoices and the proof of delivery or tracking (and the BOL for LTL)',
  'Submit, then "Mark as filed" here with the case ID Amazon gives'];
let RBSH_M = null;    // the model of the last draw
let RBSH_DR = null;   // the open drawer: { key, n, ticks, inv, pods, carrier, tracking, caseId, filedOn, lastReply, note, msg, dirty, ask }

/* ---------- this device's choices ---------- */
(function rbshPrefsLoad() {
  try {
    const p = JSON.parse(localStorage.getItem(RBSH_PREFS) || '{}') || {};
    if (p.brand in RB_BRANDS) RBSH.brand = p.brand;
    if (RBSH_PERIODS.includes(p.period)) RBSH.period = p.period;
    if (Array.isArray(p.st)) RBSH.st = rbshStKeys(p.st);
  } catch (e) { /* the defaults */ }
})();
function rbshPrefsSave() {
  try { localStorage.setItem(RBSH_PREFS, JSON.stringify({ brand: RBSH.brand, period: RBSH.period, st: RBSH.st })); } catch (e) { /* kept for this visit */ }
}

/* ---------- loading: the same data and case records as Overview and To Claim ---------- */
async function ensureReimbShip() {
  if (RBSH_F) RBSH_F.read();
  if (!RBD) {
    renderReimbShip();
    try { await rbLoadAll(); } catch (e) { RB_ERR = String((e && e.message) || e); }
  }
  renderReimbShip();
}
RB_PAGES.push(() => renderReimbShip());

/* ---------- the model: every shipment, per SKU (pure: data, case records, a day) ---------- */
const rbshGroup = st => { const s = String(st || '').toUpperCase(); const g = RBSH_GROUPS.find(x => x[2].includes(s)); return g ? g[0] : ''; };
const rbshRecKey = (brand, id, n) => rbKey(brand, 'inbound', n > 1 ? `${id}-part${n}` : id);
const rbshPartOf = r => Number(r && r.part) || 1;
const rbshPl = (n, w) => `${staInt(n)} ${w}${n === 1 ? '' : 's'}`;
// The case records as a list, each with its id (a Map, or an object by id).
function rbshRecList(recs) {
  const ent = !recs ? [] : typeof recs.get === 'function' ? [...recs.entries()] : Object.entries(recs);
  return ent.map(([k, r]) => (r && !r.id ? Object.assign({ id: k }, r) : r)).filter(Boolean);
}
// A record's stage: its own when it agrees with its status (To Claim may have changed the status since), else from the status.
function rbshStageOf(rec) {
  if (!rec) return 'none';
  const s = rec.stage;
  if (s && RBSH_STAGE[s] && RBSH_STAGE[s].status === rec.status) return s;
  return { draft: 'draft', in_case: 'filed', paid: 'reimbursed', archived: 'archived' }[rec.status] || 'draft';
}
// The SKUs held by a case beyond Draft: all of the shipment's when the record names none (a case made on To Claim).
function rbshCovered(recs) {
  let all = null;
  const m = new Map();
  recs.forEach(r => {
    const st = rbshStageOf(r);
    if (st === 'none' || st === 'draft') return;
    if (!Array.isArray(r.skus) || !r.skus.length) { all = all || r; return; }
    r.skus.forEach(k => { if (!m.has(k)) m.set(k, r); });
  });
  return { all, m };
}
function rbshModel(data, recs, today) {
  const t0 = rbDay(today);
  const inbound = rbInboundRecv((data && data.inbound) || [], (data && data.ledger) || []);
  const items = rbItems(Object.assign({}, data, { inbound }), recs, t0).filter(i => i.type === 'inbound');
  const ctx = { t0, itemOf: new Map(items.map(i => [i.key, i])), rate: rbRates((data && data.payouts) || [], t0), costs: (data && data.costs) || {},
    recs: rbshRecList(recs).filter(r => r.type === 'inbound') };
  return { t0, ships: inbound.map(s => rbshShip(s, ctx)) };
}
// One shipment: its dates, whether Amazon is done counting, the deadline, each SKU's numbers and why it is (not) claimable.
function rbshShip(s, c) {
  const id = s.shipmentId, brand = s.brand, key = rbKey(brand, 'inbound', id);
  const st = String(s.status || '').toUpperCase(), group = rbshGroup(st);
  const del = rbDay(s.deliveredAt), clo = rbDay(s.closedAt), firstIn = rbDay(s.firstRecvAt), lastIn = rbDay(s.lastRecvAt), created = rbDay(s.createdAt);
  const start = del != null ? del : clo != null ? clo : firstIn;
  const startFrom = del != null ? 'delivered' : clo != null ? 'closed' : firstIn != null ? 'checkin' : '';
  const days = start == null ? null : Math.round((c.t0 - start) / RB_DAY);
  // Claim / wait / expired: the one rule of the three pages (rbClaimState) — closed (or status unknown) and RB.WAIT.inbound days.
  const closed = rbInboundClosed(st);
  const deadline = start == null ? null : start + RB.DEADLINE.inbound.days * RB_DAY;
  const daysLeft = deadline == null ? null : rbDaysLeft(deadline, c.t0);
  const state = start == null ? 'wait' : rbClaimState({ type: 'inbound', closed, event: start, deadline }, c.t0);
  const done = closed && days != null && days >= RB.WAIT.inbound;
  const opensIn = !done && closed && days != null ? RB.WAIT.inbound - days : null;
  const counting = ['DELIVERED', 'CHECKED_IN', 'RECEIVING'].includes(st);
  const waitWhy = done ? '' : ['CANCELLED', 'DELETED', 'ERROR'].includes(st) ? 'Cancelled shipment' : st === 'WORKING' ? 'Not shipped yet'
    : start == null ? 'Not delivered or checked in yet'
      : counting ? `Still ${st.toLowerCase().replace(/_/g, ' ')}: Amazon reconciles a shipment once it is Closed — opens when closed`
        : !closed ? `Still ${st.toLowerCase().replace(/_/g, ' ')}: Amazon has not finished`
          : `Amazon may still be counting: opens in ${rbshPl(opensIn, 'day')}`;
  const item = c.itemOf.get(key) || null;
  const paidOf = new Map(((item && item.allSkus) || []).map(k => [k.fnsku || k.sku, k.paid || 0]));
  const recs = c.recs.filter(r => r.brand === brand && (r.id === key || r.shipment === id)).sort((a, z) => rbshPartOf(a) - rbshPartOf(z));
  const cov = rbshCovered(recs);
  const skus = (s.items || []).map(x => {
    const k = x.fnsku || x.sku;
    const exp = x.recvExport != null ? x.recvExport : null, led = x.recvLedger != null ? x.recvLedger : null;
    const received = exp != null ? exp : led;
    const shipped = Number(x.shipped) || 0;
    const diff = received == null ? null : received - shipped;
    const foundLater = Number(x.foundLater) || 0;
    const short = diff != null && diff < 0 ? -diff : 0, over = diff != null && diff > 0 ? diff : 0;
    const missing = Math.max(0, short - foundLater);
    const paid = Math.min(missing, paidOf.get(k) || 0), remaining = missing - paid;
    const v = rbValue(1, c.costs[x.asin], c.rate(brand, x.sku, x.asin));
    const inCase = cov.all || cov.m.get(k) || null;
    let why = '';
    if (received == null) why = 'Received not known: no count in the shipment data and no ledger Receipts, so not judged';
    else if (!short) why = over ? 'Over: never claimed (Amazon may offset it against a shortage in this shipment)' : 'Matches';
    else if (!missing) why = 'Found later: the ledger shows these units received since';
    else if (!remaining) why = 'Already reimbursed by Amazon';
    else if (inCase) why = `In case ${inCase.caseId || '(no case ID yet)'}: ${RBSH_STAGE[rbshStageOf(inCase)].t}`;
    else if (daysLeft != null && daysLeft < 0) why = 'Past the deadline';
    else if (!done) why = waitWhy;
    else if (start == null) why = 'No delivery, close or check-in date: the deadline cannot be told';
    const claimable = why ? 0 : remaining;
    let note = '';
    if (exp != null && led != null && exp !== led) {
      note = led > exp ? `The ledger shows ${staInt(led)} received, ${staInt(led - exp)} more than the export's ${staInt(exp)}: the larger is used (found later)`
        : `The ledger shows ${staInt(led)} received, fewer than the export's ${staInt(exp)} (it may not cover the whole shipment): the export's is used`;
    }
    return { k, sku: x.sku || '', fnsku: x.fnsku || '', asin: x.asin || '', title: x.title || '', shipped, received, recvFrom: exp != null ? 'export' : led != null ? 'ledger' : '',
      recvExport: exp, recvLedger: led, note, diff, short, over, foundLater, missing, paid, remaining, claimable, per: v.per, basis: v.basis, approx: v.approx,
      value: v.per == null ? null : claimable * v.per, missVal: v.per == null ? null : missing * v.per, inCase, why };
  });
  const sum = (l, f) => l.reduce((t, x) => t + (Number(f(x)) || 0), 0);
  const known = skus.filter(x => x.received != null), claim = skus.filter(x => x.claimable > 0);
  const sh = { key, brand, id, name: s.name || id, s, status: st, group, fc: s.fc || '', created, delivered: del, closed: clo, firstIn, lastIn,
    start, startFrom, days, done, state, waitWhy, deadline, daysLeft, opensIn, skus, item, recs, cov,
    shipped: sum(skus, x => x.shipped), received: sum(known, x => x.received + x.foundLater), unknown: skus.length - known.length,
    short: sum(skus, x => x.missing), over: sum(skus, x => x.over), missVal: sum(skus, x => x.missVal), missNoCost: sum(skus.filter(x => x.per == null), x => x.missing),
    claim: sum(claim, x => x.claimable), claimVal: sum(claim, x => x.value), claimN: claim.length, claimNoCost: sum(claim.filter(x => x.per == null), x => x.claimable),
    claimApprox: claim.some(x => x.approx || x.basis === 'amazon') };
  sh.reminders = rbshReminders(sh, c.t0);
  return sh;
}
// "No answer for 9 days: follow up" (a case at Amazon with no reply in RBSH_FOLLOW days), "Deadline in 6 days, not filed".
function rbshReminders(sh, t0) {
  const out = [];
  sh.recs.forEach(r => {
    if (!RBSH_OPEN.includes(rbshStageOf(r))) return;
    const steps = (r.trail || []).map(e => e && e.t).filter(Boolean);
    const last = [rbDay(r.lastReply), rbDay(r.filedOn), steps.length ? rbDay(Math.max(...steps)) : null].filter(v => v != null);
    const since = last.length ? Math.round((t0 - Math.max(...last)) / RB_DAY) : null;
    if (since != null && since >= RBSH_FOLLOW) out.push({ cls: 'act', t: `No answer for ${since} days: follow up${sh.recs.length > 1 ? ` (case ${rbshPartOf(r)})` : ''}` });
  });
  if (sh.claim > 0 && sh.daysLeft != null && sh.daysLeft >= 0 && sh.daysLeft <= RB.EXPIRING) {
    out.push({ cls: 'bad', t: sh.daysLeft === 0 ? 'Deadline today, not filed' : `Deadline in ${rbshPl(sh.daysLeft, 'day')}, not filed` });
  }
  return out;
}

/* ---------- which rows ---------- */
// The first day of the period: shipments created in the last 3 / 6 / 12 months (one with no created date always shows).
const rbshFrom = (t0, p) => { const d = new Date(t0); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - Number(p), d.getUTCDate()); };
function rbshHay(sh) {
  return [sh.id, sh.name].concat(...sh.skus.map(x => [x.sku, x.asin, x.fnsku])).filter(Boolean).join(' ').toLowerCase();
}
// A shipment's ASINs (every SKU's).
const rbshAsins = sh => sh.skus.map(x => x.asin);
// The shipments under the choices (o overrides any of them). The search also finds a shipment by a parent ASIN of one of its
// SKUs (any case); par: the Parent ASIN filter (a shipment holding a product under it).
function rbshRows(M, o) {
  o = Object.assign({ brand: RBSH.brand, period: RBSH.period, st: RBSH.st, q: RBSH.q, par: RBSH.par }, o || {});
  const from = rbshFrom(M.t0, o.period), q = String(o.q || '').trim().toLowerCase();
  return M.ships.filter(sh => (o.brand === 'ALL' || !o.brand || sh.brand === o.brand) && (sh.created == null || sh.created >= from)
    && (!o.st.length || o.st.includes(sh.group)) && (!q || rbshHay(sh).includes(q) || rbAsinHit(sh, q, rbshAsins)) && (!o.par || rbAsinHit(sh, o.par, rbshAsins)));
}
// Find missing units: every claimable shipment SKU of those rows, the soonest deadline first, then the biggest value.
function rbshFindList(ships) {
  const out = [];
  ships.forEach(sh => sh.skus.forEach(x => { if (x.claimable > 0) out.push({ sh, x }); }));
  const val = x => (x.value == null ? -1 : x.value);
  return out.sort((a, z) => (a.sh.daysLeft - z.sh.daysLeft) || (val(z.x) - val(a.x)) || (a.sh.id < z.sh.id ? -1 : a.sh.id > z.sh.id ? 1 : 0) || (a.x.k < z.x.k ? -1 : 1));
}
// The columns the list sorts by; an empty value always last.
const RBSH_COLS = {
  id: sh => sh.id, status: sh => sh.status || null, created: sh => sh.created, closed: sh => (sh.closed != null ? sh.closed : sh.lastIn), skus: sh => sh.skus.length,
  shipped: sh => sh.shipped, received: sh => sh.received, diff: sh => (sh.short ? -sh.short : sh.over), value: sh => (sh.short ? sh.missVal : null),
  deadline: sh => sh.daysLeft, case: sh => (sh.recs.length ? Object.keys(RBSH_STAGE).indexOf(rbshStageOf(sh.recs[0])) : null),
};
function rbshSort(list, s) {
  const f = RBSH_COLS[s.k] || RBSH_COLS.created;
  const v = x => { const y = f(x); return y === '' || y == null || (typeof y === 'number' && !isFinite(y)) ? null : y; };
  return list.slice().sort((a, z) => {
    const x = v(a), y = v(z);
    if (x == null || y == null) return x == null && y == null ? (a.id < z.id ? -1 : 1) : x == null ? 1 : -1;
    return ((x < y ? -1 : x > y ? 1 : 0) * s.dir) || (a.id < z.id ? -1 : 1);
  });
}

/* ---------- the cases of a shipment: at most RB.MAX_ITEMS SKUs each ---------- */
// [{ n, rec, skus }]: the saved ones, then the claimable SKUs no case holds yet (the biggest first), RB.MAX_ITEMS a case, numbered
// from the first free number. A case made on To Claim (no SKUs named) holds the whole shipment.
function rbshParts(sh) {
  const out = sh.recs.map(r => ({ n: rbshPartOf(r), rec: r, skus: Array.isArray(r.skus) && r.skus.length ? r.skus.slice() : null }));
  out.forEach(p => { if (!p.skus && rbshStageOf(p.rec) !== 'draft') p.skus = sh.skus.filter(x => x.short > 0).map(x => x.k); });
  const taken = new Set(out.flatMap(p => p.skus || []));
  const val = x => (x.value == null ? -1 : x.value);
  const free = sh.skus.filter(x => x.claimable > 0 && !taken.has(x.k)).sort((a, z) => (val(z) - val(a)) || (a.k < z.k ? -1 : 1)).map(x => x.k);
  out.filter(p => !p.skus).forEach(p => { p.skus = free.splice(0, RB.MAX_ITEMS); });   // a draft with none yet (proof saved on To Claim)
  const used = new Set(out.map(p => p.n));
  let n = 1;
  const next = () => { while (used.has(n)) n++; used.add(n); return n; };
  while (free.length) out.push({ n: next(), rec: null, skus: free.splice(0, RB.MAX_ITEMS) });
  if (!out.length) out.push({ n: 1, rec: null, skus: [] });
  return out.sort((a, z) => a.n - z.n);
}
// The items saved on a case: the SKUs ticked, with their numbers now (a filed case keeps them as they were).
function rbshItems(sh, keys, rem) {
  const ks = new Set(keys);
  return sh.skus.filter(x => ks.has(x.k)).map(x => ({ k: x.k, sku: x.sku, fnsku: x.fnsku, asin: x.asin, title: x.title, shipped: x.shipped,
    received: x.received == null ? null : x.received + x.foundLater, paid: x.paid, units: rem ? x.remaining : x.claimable, per: x.per, basis: x.basis,
    value: x.per == null ? null : Math.round((rem ? x.remaining : x.claimable) * x.per * 100) / 100 }));
}
const rbshNewRec = (sh, n) => ({ id: rbshRecKey(sh.brand, sh.id, n), brand: sh.brand, type: 'inbound', itemKey: n > 1 ? `${sh.id}-part${n}` : sh.id,
  status: 'draft', caseId: '', estimate: 0, checks: {}, note: '', reason: '', trail: [] });
const rbshEstimate = items => Math.round(items.reduce((t, i) => t + (Number(i.value) || 0), 0) * 100) / 100;
// "Open cases for these": one draft case per shipment (split at RB.MAX_ITEMS), for the SKUs found; none a case already holds.
async function rbshOpenCases(list) {
  const by = new Map();
  list.forEach(({ sh }) => by.set(sh.key, sh));
  let made = 0, split = 0;
  for (const sh of by.values()) {
    const keys = new Set(list.filter(e => e.sh === sh).map(e => e.x.k));
    const parts = rbshParts(sh);
    const fresh = parts.filter(p => (!p.rec || (rbshStageOf(p.rec) === 'draft' && !(p.rec.skus || []).length)) && p.skus.some(k => keys.has(k)));
    if (parts.length > 1) split++;
    for (const p of fresh) {
      const items = rbshItems(sh, p.skus);
      await rbCaseSave(p.rec || rbshNewRec(sh, p.n), { kind: 'inbound', shipment: sh.id, part: p.n, parts: parts.length, skus: p.skus, items,
        estimate: rbshEstimate(items), stage: 'draft', status: 'draft' }, 'draft-saved', { part: p.n, items: items.length, from: 'find' });
      made++;
    }
  }
  return { made, ships: by.size, split };
}

/* ---------- the case: its text, its evidence, its payments ---------- */
// The case text, from the ticked items and the evidence: rbCaseText's inbound text, the invoices and tracking named, the BOL,
// and which case of the shipment it is.
function rbshCaseText(sh, items, ev, n, N) {
  ev = ev || {};
  const invs = ev.inv || [], num = invs.filter(i => i.no);
  const it = { type: 'inbound', itemKey: sh.id, shipment: sh.s, startFrom: sh.startFrom, event: sh.start, units: items.reduce((t, i) => t + (i.units || 0), 0),
    skus: items.map(i => ({ sku: i.sku, fnsku: i.fnsku, asin: i.asin, shipped: i.shipped, received: i.received, paid: i.paid, missing: i.units })) };
  const pods = ev.pods || [], pod = pods.some(p => p.kind !== 'bol'), bol = pods.some(p => p.kind === 'bol');
  const proof = { invoiceNo: num.length ? num.map(i => i.no + (i.date ? ` (${rbDate(rbDay(i.date))})` : '')).join(', ') : invs.length ? `(${rbshPl(invs.length, 'file')})` : '',
    supplier: [...new Set(num.map(i => i.supplier).filter(Boolean))].join(', '), carrier: ev.carrier || '', tracking: ev.tracking || [], podAttached: pod || bol };
  let t = rbCaseText(it, proof);
  if (bol) t = t.replace('the proof of delivery.', pod ? 'the proof of delivery and the bill of lading (BOL).' : 'the bill of lading (BOL).');
  if (N > 1) t = t.replace(/\n\nThank you for your help\.$/, `\n\nThis is case ${n} of ${N} for this shipment (Amazon takes at most ${RB.MAX_ITEMS} items in one case).\n\nThank you for your help.`);
  return t;
}
// Invoices that show fewer units of a SKU than are claimed: [{ k, sku, claim, inv }] (only once some invoice carries units).
function rbshInvWarn(items, invoices) {
  const inv = (invoices || []).filter(i => i.units && Object.keys(i.units).some(k => Number(i.units[k]) > 0));
  if (!inv.length) return [];
  return items.map(i => ({ k: i.k, sku: i.sku, claim: i.units, inv: inv.reduce((t, v) => t + (Number(v.units[i.k]) || 0), 0) })).filter(x => x.inv < x.claim);
}
// What Amazon asks for, and whether it is there: proof of ownership, proof of delivery or tracking, the BOL (LTL only).
function rbshChecklist(st, rec) {
  const p = (rec && rec.proof) || {};
  return [
    { k: 'own', t: 'Proof of ownership: the supplier invoice', ok: (st.inv || []).length > 0 || !!(p.invoiceNo || p.invoiceLink) },
    { k: 'pod', t: 'Proof of delivery, or the carrier tracking', ok: (st.pods || []).some(x => x.kind !== 'bol') || (st.tracking || []).length > 0 || !!p.podAttached },
    { k: 'bol', t: 'Bill of lading (BOL), for an LTL / freight shipment', ok: (st.pods || []).some(x => x.kind === 'bol'), opt: true },
  ];
}
// The payouts that answer a case: its case ID, or an Inbound payout of one of its FNSKUs dated on or after it was filed.
// suggest: 'reimbursed' (units paid ≥ claimed) or 'partly'; the person confirms.
function rbshMatch(sh, rec, payouts) {
  if (!rec) return null;
  const fn = new Set(((rec.items && rec.items.length ? rec.items : sh.skus.filter(x => x.short > 0)) || []).map(i => i.fnsku).filter(Boolean));
  const filedStep = (rec.trail || []).find(e => e && (e.act === 'filed' || e.act === 'case-created'));
  const filed = rbDay(rec.filedOn) != null ? rbDay(rec.filedOn) : filedStep ? rbDay(filedStep.t) : null;
  const pays = (payouts || []).filter(p => p.brand === sh.brand && Number(p.amount) > 0 && (
    (rec.caseId && p.caseId && String(p.caseId) === String(rec.caseId))
    || (filed != null && rbDay(p.date) >= filed && RB.PAY_REASON.inbound.test(String(p.reason || '')) && fn.has(p.fnsku))));
  const by = {};
  pays.forEach(p => { by[p.fnsku] = (by[p.fnsku] || 0) + rbUnits(p); });
  const units = pays.reduce((t, p) => t + rbUnits(p), 0), amount = Math.round(pays.reduce((t, p) => t + Number(p.amount), 0) * 100) / 100;
  const claimed = (rec.items || []).reduce((t, i) => t + (Number(i.units) || 0), 0) || sh.short;
  return { pays, units, amount, claimed, by, suggest: !pays.length ? '' : units >= claimed ? 'reimbursed' : 'partly' };
}
// The reply that reopens a case answered Partly or Denied: what was claimed, what was paid, what is still missing, the evidence.
function rbshReopenText(sh, rec, m, ev) {
  const items = (rec && rec.items) || [], by = (m && m.by) || {};
  const claimed = items.reduce((t, i) => t + (Number(i.units) || 0), 0);
  const left = items.reduce((t, i) => t + Math.max(0, (Number(i.units) || 0) - (by[i.fnsku] || 0)), 0);
  const val = items.reduce((t, i) => t + (Number(i.value) || 0), 0);
  ev = ev || {};
  const facts = [(ev.inv || []).filter(i => i.no).length ? `supplier invoice ${(ev.inv || []).filter(i => i.no).map(i => i.no).join(', ')}` : (ev.inv || []).length ? 'the supplier invoice' : '',
    (ev.tracking || []).length ? `${ev.carrier ? ev.carrier + ' ' : ''}tracking ${ev.tracking.join(', ')}` : '',
    (ev.pods || []).some(p => p.kind !== 'bol') ? 'the proof of delivery' : '', (ev.pods || []).some(p => p.kind === 'bol') ? 'the bill of lading (BOL)' : ''].filter(Boolean);
  const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  return ['Hello,', '',
    `We are writing again about case ${(rec && rec.caseId) || '—'} for inbound shipment ${sh.id}${sh.name && sh.name !== sh.id ? ` (${sh.name})` : ''}.`,
    `We asked you to research ${pl(claimed, 'missing unit')}${val > 0 ? ` (${rbMoney(val)} at our cost)` : ''}; ${m && m.units ? `you reimbursed ${pl(m.units, 'unit')}, ${rbMoney(m.amount)} in all` : 'the case was closed without a reimbursement'}:`, '']
    .concat(items.map(i => `- ${i.sku} (FNSKU ${i.fnsku}, ASIN ${i.asin}): claimed ${i.units}, reimbursed ${Math.min(i.units, by[i.fnsku] || 0)}, still missing ${Math.max(0, i.units - (by[i.fnsku] || 0))}`))
    .concat(['', facts.length ? `Our evidence, attached again: ${facts.join(', ')}.` : 'Our proof of ownership (supplier invoice) and the proof of delivery are attached again.', '',
      `Could you please reopen the case and research the ${pl(left, 'unit')} still missing?`, '', 'Thank you for your help.']).join('\n');
}
// A trail step in words (the timeline).
function rbshTrailWhat(e) {
  const S = k => (RBSH_STAGE[k] ? RBSH_STAGE[k].t : k);
  const part = e.part > 1 ? ` (case ${e.part})` : '';
  switch (e.act) {
    case 'draft-saved': return `Draft saved${e.items != null ? `: ${rbshPl(e.items, 'item')}` : ''}${e.from === 'find' ? ' (Find missing units)' : ''}${part}`;
    case 'filed': return `Filed with Amazon, case ${e.caseId || '—'}${part}`;
    case 'stage': return `${S(e.from)} → ${S(e.to)}${part}`;
    case 'payment-confirmed': return `Payment confirmed: ${rbshPl(e.units || 0, 'unit')}, ${rbFmt(e.amount || 0)} → ${S(e.to)}${part}`;
    case 'case-updated': return `Case details saved${e.fields ? `: ${[].concat(e.fields).join(', ')}` : ''}${part}`;
    case 'evidence-added': return `Added ${e.what || 'a file'}: ${e.file || ''}${part}`;
    case 'evidence-removed': return `Removed ${e.what || 'a file'}: ${e.file || ''}${part}`;
    case 'case-created': return `Case created on To Claim: ${e.caseId || ''}`;
    case 'proof-saved': return 'Proof saved on To Claim';
    case 'archived': return `Archived on To Claim${e.reason ? ` (${e.reason})` : ''}`;
    case 'restored': return 'Restored on To Claim';
    default: return String(e.act || 'changed');
  }
}
const rbshCanGo = (from, to) => (RBSH_NEXT[from] || []).includes(to);

/* ---------- drawing ---------- */
function renderReimbShip() {
  if (!$('paneReimbShip') || $('paneReimbShip').classList.contains('hide')) return;
  rbCard('rbshBarInfo', rbshDrawBar);
  if (RBSH_F) RBSH_F.write();
  if (!RBD) {
    if (RB_ERR) {
      $('rbshMsg').innerHTML = `<span class="sta-bad">✗ The reimbursement data could not be read: ${rbEsc(RB_ERR)}</span> <button type="button" class="sta-btn sm" data-rbshretry="1">Try again</button>`;
      $('rbshBoxes').innerHTML = '';
    } else {
      $('rbshBoxes').innerHTML = Array.from({ length: 5 }, () => '<div class="adx-box rb-box rb-skel" aria-hidden="true"><div class="ui-loading rb-sk1"></div><div class="ui-loading rb-sk2"></div><div class="ui-loading rb-sk3"></div></div>').join('');
      $('rbshTable').innerHTML = '<tbody><tr><td class="muted" style="padding:14px">Loading the shipments…</td></tr></tbody>';
    }
    return;
  }
  const M = rbshModel(RBD, RBC.recs, rbToday());
  RBSH_M = M;
  $('rbshSampleNote').classList.toggle('hide', !RBD.sample);
  const notes = [rbDataNote(), rbStoreNote(), RBD.costNote ? `<span class="sta-dash">${rbEsc(RBD.costNote)}: values at Amazon's rate where it paid for the product, else units only.</span>` : ''].filter(Boolean);
  $('rbshMsg').innerHTML = notes.join(' ') + (RBSH.note ? ` <span class="rb-saved">${RBSH.note}</span>` : '');
  rbCard('rbshAsOf', () => { $('rbshAsOf').innerHTML = rbshAsOfHtml(); });
  const none = !RBD.sample && !(RBD.have && RBD.have.inbound);
  $('rbshConnect').classList.toggle('hide', !none);
  $('rbshMain').classList.toggle('hide', none);
  if (none) { rbCard('rbshConnect', rbshDrawConnect); return; }
  rbCard('rbshSt', () => rbshDrawChips(M));
  rbCard('rbshBoxes', () => rbshDrawBoxes(M));
  rbCard('rbshFind', () => rbshDrawFind(M));
  rbCard('rbshBody', () => rbshDrawTable(M));
}
function rbshDrawBar() {
  $('rbshBrand').value = RBSH.brand;
  $('rbshPeriod').querySelectorAll('[data-p]').forEach(b => { const on = b.dataset.p === RBSH.period; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  // Each "Created in" chip says its own days (shipments created from that day to today).
  if (typeof rbChipDays === 'function') rbChipDays('rbshPeriod', k => { const t0 = rbToday(); return { from: rbshFrom(t0, k), to: t0 }; }, () => true);
  if ($('rbshQ').value !== RBSH.q) $('rbshQ').value = RBSH.q;
  $('rbshFindBtn').classList.toggle('on', RBSH.find);
  $('rbshFindBtn').setAttribute('aria-pressed', String(RBSH.find));
  $('rbshFindBtn').textContent = RBSH.find ? 'Show every shipment' : 'Find missing units';
  $('rbshSampleBadge').classList.toggle('hide', !(RBD && RBD.sample));
  $('rbshUpBtn').classList.toggle('hide', !!(RBD && RBD.sample));   // no uploads on the sample (rbUploadSave refuses them too)
  rbDemoBtn('rbshDemoBtn');
}
// The "data as of" bar, in the Ads pages' look: the shipment data, the Inventory Ledger and the Reimbursements report, each with
// its last day and where it came from; red when the shipment contents were uploaded, or the ledger ends, over RBSH_OLD days ago.
function rbshAsOfHtml() {
  if (!RBD) return '';
  if (RBD.sample) return `<div class="ads-asof" role="status"><span class="ads-asof-h">Data as of</span><span class="ads-asof-i"><i class="pk-dot" aria-hidden="true"></i><b>Sample data</b> ${adsEsc(tDayTxt(rbIso(rbDay(RBD.asOf))))}</span></div>`;
  const t0 = rbToday(), inB = x => RBSH.brand === 'ALL' || x.brand === RBSH.brand;
  const newest = l => l.filter(Boolean).map(d => String(d).slice(0, 10)).sort().pop() || '';
  const up = k => Object.values(RBX.uploads).filter(u => u.report === k && inB(u)).map(u => u.uploadedAt).filter(Boolean).sort().pop();
  const from = k => (/^backend/.test(RBD.from[k] || '') ? 'backend' : RBD.from[k] ? 'uploaded' : '');
  const late = [];
  const part = (lab, k, day, at, lateIf) => {
    if (!RBD.have[k]) return `<span class="ads-asof-i is-none"><i class="pk-dot" aria-hidden="true"></i><b>${lab}</b> <em class="sta-dash">not connected</em></span>`;
    const old = lateIf && ((at && (t0 - rbDay(at)) / RB_DAY > RBSH_OLD) || (!at && day && (t0 - rbDay(day)) / RB_DAY > RBSH_OLD));
    if (old) late.push(lab);
    return `<span class="ads-asof-i${old ? ' is-late' : ''}"><i class="pk-dot" aria-hidden="true"></i><b>${lab}</b> to <em${old ? ' class="ads-asof-old"' : ''}>${day ? adsEsc(tDayTxt(day)) : '—'}</em>`
      + `${from(k) ? ` · ${from(k)}${at ? ' ' + adsEsc(tDayTxt(rbIso(rbDay(at)))) : ''}` : ''}</span>`;
  };
  const ships = (RBD.inbound || []).filter(inB);
  const html = part('Shipments', 'inbound', newest(ships.map(s => s.lastRecvAt || s.closedAt || s.createdAt)), up('inbound'), true)
    + part('Inventory Ledger', 'ledger', newest((RBD.ledger || []).filter(inB).map(l => l.date)), up('ledger'), true)
    + part('Reimbursements', 'payouts', newest((RBD.payouts || []).filter(inB).map(p => p.date)), up('payouts'), false);
  return `<div class="ads-asof${late.length ? ' is-late' : ''}" role="status"><span class="ads-asof-h">Data as of</span>${html}`
    + (late.length ? `<span class="ads-asof-w">${adsEsc(late.join(' and '))} over ${RBSH_OLD} days old: upload a newer one</span>` : '') + '</div>';
}
// Nothing to show: "Connect shipment data", the Seller Central steps, and what each upload unlocks.
function rbshDrawConnect() {
  const row = (n, t, where, unlocks, state) => `<li><span class="rb-cn">${n}</span><div><b>${t}</b><small>${rbEsc(where)}</small><small>Unlocks: ${rbEsc(unlocks)}</small></div>${state}</li>`;
  const H = RBD.have || {}, st = on => (on ? '<span class="rb-st rb-st-paid">Uploaded</span>' : '<span class="rb-st rb-st-wait">Not uploaded</span>');
  const I = RB.REPORTS.inbound, L = RB.REPORTS.ledger, P = RB.REPORTS.payouts;
  $('rbshConnect').innerHTML = '<div class="adx-ch-head"><div class="adx-ch-tt"><h3 class="ui-card-title">Connect shipment data</h3>'
    + '<div class="ui-note">Sellora shows no made-up numbers. Upload the shipment contents (one file per shipment or many shipments in one CSV); the ledger and the Reimbursements report make it sharper.</div></div>'
    + '<button type="button" data-rbshup="1">Upload</button></div>'
    + '<ol class="rb-conn">'
    + row(1, `${rbEsc(I.t)} <small>needed</small>`, I.where, 'every shipment, units shipped vs received per SKU, the shortages and Find missing units', st(H.inbound))
    + row(2, rbEsc(L.t), L.where, 'units received when the export has no count, and units Amazon received later ("found later")', st(H.ledger))
    + row(3, rbEsc(P.t), P.where, 'what Amazon already reimbursed per shipment, and the payment that answers a case, matched by itself', st(H.payouts))
    + '</ol>'
    + `<p class="rb-muted">${RBD.costNote ? rbEsc(RBD.costNote) + ': values will show as units only. ' : ''}Want to see the page first? <a href="?sample=1#reimbShip">Open it with sample data</a>.</p>`;
}
function rbshDrawChips(M) {
  // The Parent ASIN filter: the parents of the brand's shipments in the period; one no longer there goes back to All.
  const pars = rbParSet(rbshRows(M, { st: [], q: '', par: '' }), rbshAsins);
  if (RBSH.par && !pars.has(RBSH.par)) RBSH.par = '';
  const base = rbshRows(M, { st: [] });
  $('rbshSt').innerHTML = RBSH_GROUPS.map(([k, t]) => {
    const on = RBSH.st.includes(k), n = base.filter(sh => sh.group === k).length;
    return `<button type="button" class="sta-chip rbq-st${on ? ' on' : ''}" data-rbshst="${k}" aria-pressed="${on}">${rbEsc(t)}<span>${staInt(n)}</span></button>`;
  }).join('') + `<span class="rb-sep" aria-hidden="true"></span>${rbParSel('data-rbshpar="1"', pars, RBSH.par)}`;
}
const RBSH_IC = {
  ships: '<path d="M2 6h12v10H2z"/><path d="M14 9h4l3 3v4h-7"/><circle cx="6" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
  out: '<path d="M3 7l9-4 9 4-9 4z"/><path d="M3 7v10l9 4 9-4V7"/><path d="M12 11v10"/>',
  in: '<path d="M4 4h16v6H4z"/><path d="M12 10v10"/><path d="M8 16l4 4 4-4"/>',
  miss: '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',
};
function rbshDrawBoxes(M) {
  const list = rbshRows(M, { st: [], q: '', par: '' });
  const sum = (l, f) => l.reduce((t, x) => t + (Number(f(x)) || 0), 0);
  const claim = list.filter(sh => sh.claim > 0), soon = claim.filter(sh => sh.daysLeft <= RB.EXPIRING);
  const per = `created in the last ${RBSH.period} months`;
  // Window and scope after each money tile's label (Stage 4); Claimable now's i opens why the three claimable figures differ.
  const box = (k, c, ic, label, tip, big, q, act, extra, scope) => `
    <button type="button" class="adx-box sta-box rb-box${act ? '' : ' rb-box-na rb-box-n'}${RBSH.find && k === 'claim' ? ' on' : ''}${extra || ''}"${act ? ` data-rbshbox="${k}"` : ''} style="--c:var(${c})" aria-label="${rbEsc(label + ': ' + String(big).replace(/<[^>]+>/g, '') + '. ' + tip)}">
      <div class="adx-l"><span class="adx-ic"><svg viewBox="0 0 24 24" aria-hidden="true">${ic}</svg></span><span>${label}${scope || ''}</span>${rbInfo(tip, k === 'claim' ? () => rbClaimWhyHtml(RBSH.brand) : null, 'rbsh-why-' + k)}</div>
      <div class="sta-big"><b>${big}</b></div>
      <div class="sta-q">${q}</div>
      ${act ? `<div class="sta-go"><span>${act} →</span></div>` : ''}
    </button>`;
  const missN = sum(list, sh => sh.short), missV = sum(list, sh => sh.missVal), missNo = sum(list, sh => sh.missNoCost);
  const cU = sum(claim, sh => sh.claim), cV = sum(claim, sh => sh.claimVal), cNo = sum(claim, sh => sh.claimNoCost);
  // Counted per SHIPMENT (Stage 4: "13 short · 1 over" read as units): "14 shipments · 13 short, 1 over"; a shipment with a
  // short SKU and an over one counts in both, said; the rest matched (or not counted yet).
  const nS = list.filter(sh => sh.short > 0).length, nO = list.filter(sh => sh.over > 0).length, nB = list.filter(sh => sh.short > 0 && sh.over > 0).length;
  const nM = list.filter(sh => !(sh.short > 0) && !(sh.over > 0) && !sh.unknown).length, nU = list.filter(sh => !(sh.short > 0) && !(sh.over > 0) && sh.unknown).length;
  const shipQ = `${rbshPl(list.length, 'shipment')} · ${staInt(nS)} short, ${staInt(nO)} over` + (nB ? ` (${staInt(nB)} both)` : '')
    + (nM ? `, ${staInt(nM)} matched` : '') + (nU ? `, ${staInt(nU)} not counted yet` : '');
  // Window and scope on each tile (pkScope): the shipments created in the period picked, the brand(s) picked.
  const from = rbshFrom(M.t0, RBSH.period), sc = rbKit(() => pkScope(`created ${pkRange(rbIso(from), rbIso(M.t0))}`, pkBrandsTxt(RBSH.brand)));
  $('rbshBoxes').innerHTML =
    box('ships', '--violet-ink', RBSH_IC.ships, 'Shipments', `Shipments ${per}, for the brand picked (the status filter and the search narrow the list only). Short and over are counted per shipment: one with a short SKU and an over SKU counts in both.`,
      staInt(list.length), shipQ, '', '', sc)
    + box('out', '--brand-ink', RBSH_IC.out, 'Units shipped', 'Every SKU of those shipments.', staInt(sum(list, sh => sh.shipped)),
      `${rbshPl(sum(list, sh => sh.skus.length), 'shipment SKU')}`, '')
    + box('in', '--accent', RBSH_IC.in, 'Units received', 'The shipment data\'s count, else the ledger\'s Receipts; with both, the larger (units found later included). SKUs with neither are not counted.',
      staInt(sum(list, sh => sh.received)), sum(list, sh => sh.unknown) ? `${rbshPl(sum(list, sh => sh.unknown), 'SKU')} not known` : 'every SKU known', '')
    + box('miss', '--bad', RBSH_IC.miss, 'Missing units', 'Shipped − received − units found later, per SKU (overages never offset it). Valued at our cost, else ≈ landed, else ≈ Amazon\'s rate.',
      `${staInt(missN)}`, `${rbM0(missV)}${missNo ? ` · ${staInt(missNo)} with no cost` : ''}`, missN ? 'Sort by value' : '', '', sc)
    + box('claim', '--brand', RB_IC.owed, 'Claimable now', `Missing, not reimbursed, in no case, Amazon done counting, and the window open. The deadline (${RB.DEADLINE.inbound.days} days) is not confirmed yet.`,
      `${claim.some(sh => sh.claimApprox) ? '≈ ' : ''}${rbM0(cV)}`, `${rbshPl(cU, 'unit')}${cNo ? ` (${staInt(cNo)} no cost)` : ''} · ${rbshPl(claim.length, 'shipment')}`
        + ` · <b class="${soon.length ? 'rb-red' : ''}">${staInt(soon.length)} close within ${RB.EXPIRING} days</b>`, cU ? (RBSH.find ? 'Showing them' : 'Find missing units') : '', '', rbKit(() => pkScope('today', `created ${pkRange(rbIso(from), rbIso(M.t0))}`, pkBrandsTxt(RBSH.brand))));
}
// Find missing units: what was found, its count and value, and "Open cases for these" (one draft case per shipment).
function rbshDrawFind(M) {
  const el = $('rbshFind');
  el.classList.toggle('hide', !RBSH.find);
  if (!RBSH.find) { el.innerHTML = ''; return; }
  const rows = rbshRows(M), list = rbshFindList(rows);
  if (!list.length) {
    const why = {};
    rows.forEach(sh => sh.skus.forEach(x => { if (x.missing > 0 && x.why) { const k = x.why.replace(/:.*$/, ''); why[k] = (why[k] || 0) + 1; } }));
    el.innerHTML = `<div class="rbsh-findbar"><span><span class="rb-tick" aria-hidden="true">✓</span><b>Nothing to claim with these choices.</b>`
      + `${Object.keys(why).length ? ` Missing but not claimable: ${Object.entries(why).map(([k, n]) => `${rbEsc(k)} ${staInt(n)}`).join(' · ')}.` : ''}</span></div>`;
    return;
  }
  const ships = new Set(list.map(e => e.sh.key));
  const units = list.reduce((t, e) => t + e.x.claimable, 0), val = list.reduce((t, e) => t + (e.x.value || 0), 0);
  const cases = [...ships].reduce((t, k) => t + rbshParts(list.find(e => e.sh.key === k).sh).filter(p => !p.rec || (rbshStageOf(p.rec) === 'draft' && !(p.rec.skus || []).length)).length, 0);
  el.innerHTML = `<div class="rbsh-findbar"><span><b>${rbshPl(list.length, 'SKU')} in ${rbshPl(ships.size, 'shipment')} to claim: ${rbshPl(units, 'unit')}, `
    + `${list.some(e => e.x.approx || e.x.basis === 'amazon') ? '≈ ' : ''}${rbM2(val)}</b> · the soonest deadline first, then the biggest.</span>`
    + `<button type="button" data-rbshopenall="1"${cases ? '' : ' disabled'} title="One draft case per shipment, at most ${RB.MAX_ITEMS} SKUs each (more: numbered cases). Nothing is sent to Amazon.">Open cases for these${cases ? ` (${staInt(cases)})` : ''}</button></div>`;
}
const rbshDiffHtml = (short, over, known) => (!known ? '<span class="sta-dash">—</span>'
  : (short ? `<b class="rbsh-short">−${staInt(short)}</b>` : '') + (short && over ? ' ' : '') + (over ? `<span class="rbsh-over">+${staInt(over)}</span>` : '')
    || '<span class="rbsh-match">0 ✓</span>');
const rbshDay = ms => (ms == null ? '<span class="sta-dash">—</span>' : rbDate(ms));
function rbshDeadlineHtml(sh) {
  if (sh.daysLeft == null) return '<span class="sta-dash">—</span>';
  const d = sh.daysLeft, cls = d < 0 || d <= RB.EXPIRING ? 'bad' : d <= 30 ? 'rev' : 'n';
  const t = d < 0 ? 'expired' : d === 0 ? 'last day' : rbshPl(d, 'day');
  return `<span class="rb-days rb-d-${cls}" title="${rbEsc(`${RB.DEADLINE.inbound.t}: ${rbDate(sh.deadline)} (not confirmed yet: check it in Seller Central)`)}">${t}</span><small class="sta-s">${rbDate(sh.deadline)}</small>`;
}
const rbshStagePill = st => `<span class="rb-st ${RBSH_STAGE[st].cls}">${rbEsc(RBSH_STAGE[st].short || RBSH_STAGE[st].t)}</span>`;
function rbshCaseHtml(sh) {
  const chips = sh.recs.length ? sh.recs.slice(0, 2).map(r => rbshStagePill(rbshStageOf(r))).join(' ') + (sh.recs.length > 2 ? ` <small>+${sh.recs.length - 2}</small>` : '') : rbshStagePill('none');
  const rem = sh.reminders.map(r => `<span class="rb-tag rbsh-rem is-${r.cls}">${rbEsc(r.t)}</span>`).join('');
  return `<div>${chips}</div>${rem ? `<div class="rb-tags rbsh-tags">${rem}</div>` : ''}`;
}
const RBSH_HEAD = [['id', 'Shipment', 'The shipment ID and name; ▸ opens one line per SKU'], ['status', 'Status', 'Amazon\'s shipment status'],
  ['created', 'Created', ''], ['closed', 'Closed / last received', 'The close date, else the last Receipt in the Inventory Ledger'], ['skus', 'SKUs', '', 'num'],
  ['shipped', 'Shipped', '', 'num'], ['received', 'Received', 'Units received in all (units found later included)', 'num'],
  ['diff', 'Difference', 'Red: short (after units found later). Amber: over (never claimed). Green: matches', 'num'],
  ['value', 'Shortage value', 'Missing units × our cost (else ≈ landed, else ≈ Amazon\'s rate)', 'num'],
  ['deadline', 'Deadline', `${RB.DEADLINE.inbound.t}; red ${RB.EXPIRING} days or fewer (not confirmed yet)`], ['case', 'Case', 'No case, Draft, Filed, Waiting, Reimbursed, Partly, Denied or Reopened']];
function rbshHeadHtml() {
  return '<th class="rbq-ck"><span class="rbq-sr">Open</span></th>' + RBSH_HEAD.map(([k, t, tip, cls]) => {
    const on = RBSH.sort.k === k, dir = on ? (RBSH.sort.dir > 0 ? 'ascending' : 'descending') : 'none';
    return `<th${cls ? ` class="${cls}"` : ''} aria-sort="${dir}"${tip ? ` title="${rbEsc(tip)}"` : ''}><button type="button" class="rbsh-sort${on ? ' on' : ''}" data-rbshsort="${k}">${t}${on ? (RBSH.sort.dir > 0 ? ' ▲' : ' ▼') : ''}</button></th>`;
  }).join('') + '<th><span class="rbq-sr">Action</span></th>';
}
function rbshRowHtml(sh) {
  const open = RBSH.open.has(sh.key);
  const brand = RBSH.brand === 'ALL' ? ' ' + staBadge(RB_BRANDS[sh.brand], 'brand-' + sh.brand) : '';
  const cl = sh.closed != null ? `${rbDate(sh.closed)}<small class="sta-s">closed</small>` : sh.lastIn != null ? `${rbDate(sh.lastIn)}<small class="sta-s">last received</small>` : '<span class="sta-dash">—</span>';
  const val = sh.short ? rbValHtml(sh.missVal, sh.skus.some(x => x.missing && x.approx), sh.missNoCost, sh.skus.some(x => x.missing && x.basis === 'amazon')) : '<span class="sta-dash">—</span>';
  const row = `<tr class="rb-row rbsh-row" data-rbshrow="${rbEsc(sh.key)}">
    <td class="rbq-ck"><button type="button" class="rbq-tog" data-rbshopen="${rbEsc(sh.key)}" aria-expanded="${open}" aria-label="${open ? 'Hide' : 'Show'} the SKUs of ${rbEsc(sh.id)}">${open ? '▾' : '▸'}</button></td>
    <td class="rb-item"><div class="sta-term">${rbEsc(sh.id)}${brand}</div><small class="sta-s">${rbEsc(sh.name)}</small></td>
    <td><span class="rb-st ${rbshCls(sh)}">${rbEsc(sh.status ? sh.status.toLowerCase().replace(/_/g, ' ') : 'not known')}</span></td>
    <td>${rbshDay(sh.created)}</td><td>${cl}</td><td class="num">${staInt(sh.skus.length)}</td>
    <td class="num">${staInt(sh.shipped)}</td><td class="num">${staInt(sh.received)}${sh.unknown ? `<div class="rb-tags"><span class="rb-tag">${staInt(sh.unknown)} not known</span></div>` : ''}</td>
    <td class="num">${rbshDiffHtml(sh.short, sh.over, sh.skus.length > sh.unknown)}</td><td class="num">${val}</td>
    <td>${rbshDeadlineHtml(sh)}</td><td>${rbshCaseHtml(sh)}</td>
    <td class="rb-actcell"><button type="button" class="sta-btn sm" data-rbshcase="${rbEsc(sh.key)}">Case</button></td></tr>`;
  return open ? row + `<tr class="rbq-sub"><td></td><td colspan="12">${rbshSkusHtml(sh, sh.skus)}</td></tr>` : row;
}
const RBSH_BASIS = { sourcing: 'sourcing', landed: '≈ landed', amazon: '≈ Amazon\'s rate', '': 'units only' };
// The per-SKU table of a shipment (its ▸).
function rbshSkusHtml(sh, list) {
  const over = list.filter(x => x.over > 0);
  return '<table class="xl rbq-skus"><thead><tr><th>SKU</th><th>ASIN · FNSKU</th><th class="num">Shipped</th><th class="num">Received</th><th class="num">Difference</th>'
    + '<th class="num" title="Units the ledger shows received after the export">Found later</th><th class="num" title="Amazon\'s Inbound payouts for this FNSKU">Already reimbursed</th>'
    + '<th class="num">Claimable</th><th class="num">Unit value</th><th class="num">Claimable value</th><th>Why</th></tr></thead><tbody>'
    + list.map(x => `<tr${x.claimable > 0 ? '' : ' class="is-off"'}><td><div class="sta-dcn">${rbEsc(x.sku)}</div><small>${rbEsc(x.title)}</small></td>`
      + `<td>${rbAsinHtml(x.asin)}<small>${rbEsc(x.fnsku)}</small></td><td class="num">${staInt(x.shipped)}</td>`
      + `<td class="num"${x.note ? ` title="${rbEsc(x.note)}"` : ''}>${x.received == null ? '<span class="sta-dash">not known</span>' : staInt(x.received)}`
        + `${x.recvFrom === 'ledger' ? '<div class="rb-tags"><span class="rb-tag">ledger</span></div>' : ''}${x.note ? '<div class="rb-tags"><span class="rb-tag">ledger differs</span></div>' : ''}</td>`
      + `<td class="num">${rbshDiffHtml(x.short, x.over, x.received != null)}</td><td class="num">${x.foundLater ? staInt(x.foundLater) : '<span class="sta-dash">—</span>'}</td>`
      + `<td class="num">${x.paid ? staInt(x.paid) : '<span class="sta-dash">—</span>'}</td><td class="num"><b>${x.claimable ? staInt(x.claimable) : '<span class="sta-dash">—</span>'}</b></td>`
      + `<td class="num">${x.per == null ? '<span class="sta-dash">—</span>' : rbM2(x.per)}<small>${rbEsc(RBSH_BASIS[x.basis])}</small></td>`
      + `<td class="num">${x.claimable ? rbValHtml(x.value, x.approx, x.per == null ? x.claimable : 0, x.basis === 'amazon') : '<span class="sta-dash">—</span>'}</td>`
      + `<td><span class="rb-why">${rbEsc(x.why || 'Claimable')}</span></td></tr>`).join('')
    + '</tbody></table>'
    + (over.length ? `<p class="rb-muted">${rbshPl(over.reduce((t, x) => t + x.over, 0), 'unit')} over on ${rbshPl(over.length, 'SKU')}: never claimed. Amazon may offset overages against the shortages of the same shipment.</p>` : '');
}
function rbshDrawTable(M) {
  const rows = rbshRows(M);
  if (RBSH.find) {
    const list = rbshFindList(rows);
    $('rbshTitle').textContent = 'Missing units to claim';
    $('rbshN').textContent = staInt(list.length);
    $('rbshSub').textContent = 'Received < shipped, Amazon done counting, the window open, not reimbursed, in no case. The soonest deadline first, then the biggest.';
    const cap = rbPgCap(), PG = rbPg(RBSH, JSON.stringify(['find', list.length]), list.length, RBSH.shown >= cap);
    const shown = PG.on ? list.slice(PG.from, PG.to) : list.slice(0, Math.min(RBSH.shown, cap));
    $('rbshTable').innerHTML = '<thead><tr><th>Shipment</th><th>SKU</th><th>ASIN · FNSKU</th><th class="num">Shipped</th><th class="num">Received</th><th class="num">Found later</th>'
      + '<th class="num">Already reimbursed</th><th class="num">Claimable</th><th class="num">Value</th><th>Deadline</th><th><span class="rbq-sr">Action</span></th></tr></thead><tbody>'
      + (shown.map(({ sh, x }) => `<tr class="rb-row rbsh-row" data-rbshrow="${rbEsc(sh.key)}"><td class="rb-item"><div class="sta-term">${rbEsc(sh.id)}${RBSH.brand === 'ALL' ? ' ' + staBadge(RB_BRANDS[sh.brand], 'brand-' + sh.brand) : ''}</div><small class="sta-s">${rbEsc(sh.name)}</small></td>`
        + `<td><div class="sta-dcn">${rbEsc(x.sku)}</div><small class="sta-s">${rbEsc(x.title)}</small></td><td>${rbAsinHtml(x.asin)}<small class="sta-s">${rbEsc(x.fnsku)}</small></td>`
        + `<td class="num">${staInt(x.shipped)}</td><td class="num">${staInt(x.received)}</td><td class="num">${x.foundLater ? staInt(x.foundLater) : '<span class="sta-dash">—</span>'}</td>`
        + `<td class="num">${x.paid ? staInt(x.paid) : '<span class="sta-dash">—</span>'}</td><td class="num"><b>${staInt(x.claimable)}</b></td>`
        + `<td class="num">${rbValHtml(x.value, x.approx, x.per == null ? x.claimable : 0, x.basis === 'amazon')}</td><td>${rbshDeadlineHtml(sh)}</td>`
        + `<td class="rb-actcell"><button type="button" class="sta-btn sm" data-rbshcase="${rbEsc(sh.key)}">Case</button></td></tr>`).join('')
        || '<tr><td colspan="11" class="rb-empty">Nothing to claim with these choices.</td></tr>') + '</tbody>';
    $('rbshFoot').innerHTML = PG.on ? pkPager(list.length, PG.page, 'rows')
      : list.length > shown.length ? `<span>Showing ${staInt(shown.length)} of ${staInt(list.length)} rows</span><button type="button" class="ghost" data-rbshmore="1">Show more</button>` : '';
    if (typeof pkTableKit === 'function') pkTableKit('rbshTable', { page: 'rbship-find', act: ['Action'], picker: 'rbshCols' });   // Stage 6: the frame
    return;
  }
  const list = rbshSort(rows, RBSH.sort), cap = rbPgCap();
  const PG = rbPg(RBSH, JSON.stringify([RBSH.sort, list.length]), list.length, RBSH.shown >= cap);
  const shown = PG.on ? list.slice(PG.from, PG.to) : list.slice(0, Math.min(RBSH.shown, cap));
  $('rbshTitle').textContent = 'Shipments';
  $('rbshN').textContent = staInt(list.length);
  $('rbshSub').textContent = 'One row per shipment; ▸ shows its SKUs, a click opens its case. Sort by any column (empty values last).';
  $('rbshTable').innerHTML = `<thead><tr>${rbshHeadHtml()}</tr></thead><tbody>`
    + (shown.map(rbshRowHtml).join('') || `<tr><td colspan="13" class="rb-empty">${RBSH.q || RBSH.st.length || RBSH.par ? 'Nothing here with these choices.' : `No shipments created in the last ${RBSH.period} months.`}</td></tr>`) + '</tbody>';
  $('rbshFoot').innerHTML = PG.on ? pkPager(list.length, PG.page, 'shipments') : list.length > shown.length
    ? `<span>Showing ${staInt(shown.length)} of ${staInt(list.length)} shipments</span><button type="button" class="ghost" data-rbshmore="1">Show more (${staInt(Math.min(RBSH_STEP, Math.min(list.length, cap) - shown.length))})</button>`
    : list.length ? `<span>${rbshPl(list.length, 'shipment')}</span>` : '';
  // the frame: Open (▸) first, Shipment pinned after it, Action on the right
  if (typeof pkTableKit === 'function') pkTableKit('rbshTable', { page: 'rbship', act: ['Shipment', 'Action'], picker: 'rbshCols' });
}

/* ---------- the case drawer ---------- */
const rbshShipOf = key => (RBSH_M ? RBSH_M.ships.find(s => s.key === key) || null : null);
function rbshDrCtx() {
  if (!RBSH_DR) return null;
  const sh = rbshShipOf(RBSH_DR.key);
  if (!sh) return null;
  const parts = rbshParts(sh), part = parts.find(p => p.n === RBSH_DR.n) || parts[0];
  return { sh, parts, part, rec: part.rec, stage: part.rec ? rbshStageOf(part.rec) : 'none' };
}
// Open the drawer on one shipment (n: its case, the first by default), its fields from the saved record or the shipment.
function rbshDrOpen(key, n) {
  const sh = rbshShipOf(key);
  if (!sh) return;
  const parts = rbshParts(sh), part = parts.find(p => p.n === n) || parts.find(p => p.rec && RBSH_OPEN.includes(rbshStageOf(p.rec))) || parts[0];
  const rec = part.rec, ev = (rec && rec.evidence) || {}, p = (rec && rec.proof) || {};
  const claimable = new Set(sh.skus.filter(x => x.claimable > 0).map(x => x.k));
  RBSH_DR = { key, n: part.n, ticks: new Set(rec && Array.isArray(rec.items) && rec.items.length ? rec.items.map(i => i.k) : part.skus.filter(k => claimable.has(k))),
    inv: (ev.invoices || []).map(x => Object.assign({}, x, { units: Object.assign({}, x.units) })), pods: (ev.pods || []).map(x => Object.assign({}, x)),
    carrier: String(p.carrier || sh.s.carrier || ''), tracking: rbTrackList(p.tracking && p.tracking.length ? p.tracking : sh.s.tracking),
    caseId: String((rec && rec.caseId) || ''), filedOn: String((rec && rec.filedOn) || ''), lastReply: String((rec && rec.lastReply) || ''), note: String((rec && rec.note) || ''),
    msg: '', dirty: false, ask: false };
  rbshDrDraw();
  $('rbshDrawer').classList.remove('hide');
  setTimeout(() => { try { $('rbshDrX').focus(); } catch (e) { /* not on screen */ } }, 0);
}
function rbshDrClose(force) {
  if (RBSH_DR && RBSH_DR.dirty && !force && !RBSH_DR.ask) {
    RBSH_DR.ask = true;
    $('rbshDrNote').innerHTML = '<span class="sta-bad">Unsaved changes: Save draft, or close again to drop them.</span>';
    return;
  }
  RBSH_DR = null;
  $('rbshDrawer').classList.add('hide');
}
// The items of the open case: a filed one keeps what it was filed with; a draft is the shipment's numbers now.
function rbshDrItems(c) {
  const locked = !['none', 'draft'].includes(c.stage);
  if (locked) {
    // A case made on To Claim names no SKUs: it holds every short SKU, with what is still missing.
    const list = c.rec && Array.isArray(c.rec.items) && c.rec.items.length ? c.rec.items : rbshItems(c.sh, c.part.skus, true).filter(i => i.units > 0);
    return { locked, list, cand: list };
  }
  const cand = rbshItems(c.sh, c.part.skus.length ? c.part.skus : c.sh.skus.filter(x => x.short > 0).map(x => x.k));
  const all = new Map(c.sh.skus.map(x => [x.k, x]));
  cand.forEach(i => { const x = all.get(i.k); i.why = x ? x.why : ''; });
  return { locked, list: cand.filter(i => RBSH_DR.ticks.has(i.k) && i.units > 0), cand };
}
const rbshEv = () => ({ inv: RBSH_DR.inv, pods: RBSH_DR.pods, carrier: RBSH_DR.carrier, tracking: RBSH_DR.tracking });
function rbshDrDraw() {
  const c = rbshDrCtx();
  if (!c) { rbshDrClose(true); return; }
  const { sh, parts, part, rec, stage } = c, st = RBSH_DR, I = rbshDrItems(c);
  const fig = (l, v) => `<div><small>${l}</small><b>${v}</b></div>`;
  $('rbshDrTitle').textContent = `${sh.id}${parts.length > 1 ? ` · case ${part.n} of ${parts.length}` : ''}`;
  $('rbshDrSub').innerHTML = `${rbEsc(RB_BRANDS[sh.brand])} · ${rbEsc(sh.name)} · <span class="rb-st ${rbshCls(sh)}">${rbEsc(sh.status ? sh.status.toLowerCase().replace(/_/g, ' ') : 'status not known')}</span> ${rbshStagePill(stage)}`;
  // a) the shipment: dates, FC, the deadline, carrier and tracking.
  const head = `<section class="rbsh-sec">${parts.length > 1 ? `<div class="seg rbsh-parts" role="group" aria-label="The cases of this shipment">${parts.map(p => `<button type="button" class="segbtn${p.n === part.n ? ' on' : ''}" data-rbshpart="${p.n}" aria-pressed="${p.n === part.n}">Case ${p.n} · ${rbEsc((RBSH_STAGE[p.rec ? rbshStageOf(p.rec) : 'none'].short) || RBSH_STAGE[p.rec ? rbshStageOf(p.rec) : 'none'].t)}</button>`).join('')}</div>` : ''}`
    + `<div class="sta-figs rb-figs">${fig('Created', rbshDay(sh.created))}${fig(sh.delivered != null ? 'Delivered' : 'Closed', rbshDay(sh.delivered != null ? sh.delivered : sh.closed))}`
    + `${fig('Last received', rbshDay(sh.lastIn))}${fig('FC', rbEsc(sh.fc || '—'))}${fig('Deadline', sh.deadline == null ? '—' : `${rbDate(sh.deadline)} · ${sh.daysLeft < 0 ? 'expired' : sh.daysLeft === 0 ? 'last day' : rbshPl(sh.daysLeft, 'day') + ' left'}`)}</div>`
    + (sh.reminders.length ? sh.reminders.map(r => `<div class="rb-note is-${r.cls === 'bad' ? 'bad' : 'act'}" role="alert"><b>${rbEsc(r.t)}</b></div>`).join('') : '')
    + (!RB.DEADLINE.inbound.confirmed ? `<div class="rb-note">Deadline: ${rbEsc(RB.DEADLINE.inbound.t)}. <b>Not confirmed yet</b>: check it on the shipment in Seller Central.</div>` : '')
    + `<div class="rb-pfgrid"><label class="sta-f rb-pf" for="rbshCarrier"><span class="rb-lab">Carrier <small>${sh.s.carrier ? 'from the shipment data' : ''}</small></span><input id="rbshCarrier" maxlength="40" autocomplete="off" value="${rbEsc(st.carrier)}"></label>`
    + `<label class="sta-f rb-pf rb-pf-wide" for="rbshTrack"><span class="rb-lab">Tracking <small>${(sh.s.tracking || []).length ? 'from the shipment data · ' : ''}commas between them</small></span><input id="rbshTrack" maxlength="600" autocomplete="off" value="${rbEsc(st.tracking.join(', '))}"></label></div></section>`;
  // b) the items to claim.
  const tot = I.list.reduce((t, i) => t + i.units, 0), totV = I.list.reduce((t, i) => t + (i.value || 0), 0);
  const items = `<section class="rbsh-sec"><h4 class="rb-h4">Items to claim <small>${I.locked ? `as filed${rec && rec.caseId ? ` in case ${rbEsc(rec.caseId)}` : ''}` : 'ticked when claimable · untick any'}</small></h4>`
    + `<div class="sta-dcp rb-dtable"><table class="xl"><thead><tr><th class="rbq-ck"><span class="rbq-sr">Tick</span></th><th>SKU</th><th>FNSKU · ASIN</th><th class="num">Shipped</th><th class="num">Received</th><th class="num">Already reimbursed</th><th class="num">Missing</th><th class="num">Value</th></tr></thead><tbody>`
    + (I.cand.map(i => {
      const can = !I.locked && i.units > 0, on = I.locked || st.ticks.has(i.k);
      return `<tr${can || I.locked ? '' : ' class="is-off"'}><td class="rbq-ck"><input type="checkbox" class="sta-cb" data-rbshtick="${rbEsc(i.k)}"${on && (can || I.locked) ? ' checked' : ''}${can ? '' : ' disabled'} aria-label="Claim ${rbEsc(i.sku)}"${!can && i.why ? ` title="${rbEsc(i.why)}"` : ''}></td>`
        + `<td><div class="sta-dcn">${rbEsc(i.sku)}</div><small>${rbEsc(i.title)}</small></td><td>${rbEsc(i.fnsku)}<small>${rbAsinHtml(i.asin)}</small></td>`
        + `<td class="num">${staInt(i.shipped)}</td><td class="num">${i.received == null ? '—' : staInt(i.received)}</td><td class="num">${i.paid ? staInt(i.paid) : '—'}</td>`
        + `<td class="num"><b>${staInt(i.units)}</b>${!can && !I.locked && i.why ? `<div class="rb-tags"><span class="rb-tag" title="${rbEsc(i.why)}">${rbEsc(i.why.replace(/:.*$/, ''))}</span></div>` : ''}</td>`
        + `<td class="num">${i.value == null ? '<span class="sta-dash">—</span>' : rbM2(i.value)}<small>${rbEsc(RBSH_BASIS[i.basis || ''])}</small></td></tr>`;
    }).join('') || '<tr><td colspan="8" class="rb-empty">Nothing missing on this shipment.</td></tr>')
    + `</tbody></table></div><p class="rbsh-tot">Claimed: <b>${rbshPl(tot, 'unit')}</b> on ${rbshPl(I.list.length, 'SKU')} · <b>${I.list.some(i => i.basis === 'landed' || i.basis === 'amazon') ? '≈ ' : ''}${rbM2(totV)}</b>`
    + `${I.list.some(i => i.per == null) ? ` · ${staInt(I.list.filter(i => i.per == null).reduce((t, i) => t + i.units, 0))} units with no cost` : ''}</p></section>`;
  // c) the evidence.
  const checks = rbshChecklist(st, rec), warn = rbshInvWarn(I.list, st.inv);
  const kept = f => (f.kept === 'browser' ? 'kept in this browser' : 'only its name is kept');
  const fileHead = (f, i, what) => `<div class="rbsh-fh"><b title="${rbEsc(f.name)}">${rbEsc(f.name)}</b><small>${rbEsc(rbshSize(f.size))} · ${kept(f)}</small>`
    + `${f.kept === 'browser' ? `<button type="button" class="sta-btn sm dim" data-rbshfile="${rbEsc(f.id)}">Open</button>` : ''}<button type="button" class="sta-btn sm dim" data-rbshdel="${what}:${i}">Remove</button></div>`;
  const ev = `<section class="rbsh-sec"><h4 class="rb-h4">Evidence <small>what Amazon asks for</small></h4>`
    + `<div class="sta-checks">${checks.map(x => `<div class="${x.ok ? 'ck-ok' : x.opt ? 'ck-warn' : 'ck-bad'}"><i>${x.ok ? '✓' : x.opt ? '–' : '✗'}</i><span>${rbEsc(x.t)}</span></div>`).join('')}</div>`
    + `<div class="rb-row2"><label class="rb-file">Upload invoice<input type="file" multiple accept=".pdf,application/pdf,image/*" data-rbshup="inv"></label>`
    + `<label class="rb-file">Upload proof of delivery / BOL<input type="file" multiple accept=".pdf,application/pdf,image/*" data-rbshup="pod"></label></div>`
    + st.inv.map((f, i) => `<div class="rbsh-file">${fileHead(f, i, 'inv')}<div class="rb-pfgrid">`
      + `<label class="sta-f rb-pf"><span class="rb-lab">Invoice number</span><input data-rbshinv="${i}" data-f="no" maxlength="60" autocomplete="off" value="${rbEsc(f.no || '')}"></label>`
      + `<label class="sta-f rb-pf"><span class="rb-lab">Date</span><input type="date" data-rbshinv="${i}" data-f="date" value="${rbEsc(f.date || '')}"></label>`
      + `<label class="sta-f rb-pf"><span class="rb-lab">Supplier</span><input data-rbshinv="${i}" data-f="supplier" maxlength="80" autocomplete="off" value="${rbEsc(f.supplier || '')}"></label></div>`
      + `<div class="rbsh-units"><span class="rb-lab">Units per SKU on this invoice <small>blank: not on it</small></span>${I.cand.map(x => `<label class="rbsh-u"><span>${rbEsc(x.sku)}</span>`
        + `<input type="number" min="0" step="1" inputmode="numeric" data-rbshinvu="${i}" data-k="${rbEsc(x.k)}" value="${f.units && f.units[x.k] != null ? rbEsc(f.units[x.k]) : ''}" aria-label="Units of ${rbEsc(x.sku)} on ${rbEsc(f.name)}"></label>`).join('')}</div></div>`).join('')
    + st.pods.map((f, i) => `<div class="rbsh-file">${fileHead(f, i, 'pod')}<label class="sta-f rb-pf rbsh-kind"><span class="rb-lab">It is</span><select data-rbshpod="${i}">`
      + `<option value="pod"${f.kind !== 'bol' ? ' selected' : ''}>Proof of delivery</option><option value="bol"${f.kind === 'bol' ? ' selected' : ''}>Bill of lading (BOL)</option></select></label></div>`).join('')
    + warn.map(w => `<div class="rb-note is-act"><b>${rbEsc(w.sku)}:</b> the invoices show ${rbshPl(w.inv, 'unit')}, ${staInt(w.claim)} claimed. Amazon may pay only what the invoices prove.</div>`).join('')
    + `<p class="rb-muted">${RBSH_FILES_NOTE}</p></section>`;
  // d) the case text, the steps, what is still missing.
  const text = I.list.length ? rbshCaseText(sh, I.list, rbshEv(), part.n, parts.length) : '';
  const miss = checks.filter(x => !x.ok && !x.opt);
  const txt = `<section class="rbsh-sec"><h4 class="rb-h4">The case text <small>from the ticked items and the evidence · edit it if you like, then copy</small></h4>`
    + (text ? `<textarea id="rbshText" class="rb-text" rows="11" spellcheck="true" aria-label="The case text">${rbEsc(text)}</textarea>`
      + `<div class="rb-row2"><button type="button" class="sta-btn" data-rbshcopy="rbshText">Copy the text</button><a class="sta-btn dim rb-link" href="${rbEsc(RB_LINKS.shipments)}" target="_blank" rel="noopener">Open Seller Central ↗</a></div>`
      : '<p class="rb-muted">Tick at least one item to write the case text.</p>')
    + `<div class="rb-cols"><section><h4 class="rb-h4">File it in Seller Central <small>verify the menu names the first time</small></h4><ol class="rb-steps">${RBSH_STEPS.map(s => `<li>${rbEsc(s)}</li>`).join('')}</ol></section>`
    + `<section><h4 class="rb-h4">Still missing</h4>${miss.length ? `<ul class="rb-steps">${miss.map(x => `<li>${rbEsc(x.t)}</li>`).join('')}</ul>` : '<p class="rb-muted">Nothing: the invoice and the proof of delivery (or tracking) are there.</p>'}</section></div></section>`;
  $('rbshDrBody').innerHTML = head + items + ev + txt + rbshTrackHtml(c);
  $('rbshDrNote').innerHTML = st.msg || (RBC.where === 'fs' ? 'Saved to the shared case list (reimbCases), with who and when.' : RBC.where === 'sample' ? 'Sample data: kept in this browser only.' : 'Kept in this browser only until the shared case list is switched on.');
  $('rbshDrSave').textContent = I.locked ? 'Save' : 'Save draft';
  $('rbshDrFile').classList.toggle('hide', I.locked);
  $('rbshDrFile').disabled = !I.list.length;
}
const rbshSize = n => (!(n > 0) ? '' : n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`);
const RBSH_FILES_NOTE = 'The files are kept in this browser only (this app has no file storage switched on): the shared case record keeps each file\'s name, size and the invoice fields. Open a file from the browser it was added in.';
// e) the case's progress: the stages, the reminders, the payment Amazon made, the case fields, Reopen, the timeline.
function rbshTrackHtml(c) {
  const { sh, rec, stage } = c, st = RBSH_DR;
  const path = ['draft', 'filed', 'waiting', 'answer', 'reopened'];
  const at = stage === 'none' ? -1 : ['reimbursed', 'partly', 'denied'].includes(stage) ? 3 : path.indexOf(stage);
  const ans = ['reimbursed', 'partly', 'denied'].includes(stage) ? RBSH_STAGE[stage].t : 'Reimbursed / Partly / Denied';
  const steps = `<ol class="rbsh-steps">${path.map((k, i) => `<li class="${i < at ? 'done' : i === at ? 'on' : ''}">${rbEsc(k === 'answer' ? ans : RBSH_STAGE[k].t)}</li>`).join('')}</ol>`;
  const m = rec && RBSH_OPEN.includes(stage) ? rbshMatch(sh, rec, RBD.payouts) : null;
  const match = m && m.suggest ? `<div class="rb-note is-ok">Amazon paid <b>${rbshPl(m.units, 'unit')}, ${rbM2(m.amount)}</b> for this case (${rbEsc(m.pays.map(p => p.reimbId).join(', '))}); ${staInt(m.claimed)} claimed.`
    + ` <button type="button" class="sta-btn sm" data-rbshpay="${m.suggest}">Confirm: ${rbEsc(RBSH_STAGE[m.suggest].t)}</button></div>` : '';
  const next = (RBSH_NEXT[stage] || []).filter(k => !['draft', 'filed', 'reopened'].includes(k));
  const btns = next.length ? `<div class="rb-row2">${next.map(k => `<button type="button" class="sta-btn" data-rbshgo="${k}">${rbEsc(RBSH_STAGE[k].t)}</button>`).join('')}</div>` : '';
  const reopen = ['partly', 'denied'].includes(stage) ? `<h4 class="rb-h4">Reopen <small>the reply: what was paid against what was claimed, and the evidence</small></h4>`
    + `<textarea id="rbshReopen" class="rb-text" rows="10" aria-label="The reply that reopens the case">${rbEsc(rbshReopenText(sh, rec, rbshMatch(sh, rec, RBD.payouts), rbshEv()))}</textarea>`
    + '<div class="rb-row2"><button type="button" class="sta-btn" data-rbshcopy="rbshReopen">Copy the reply</button><button type="button" data-rbshgo="reopened">Mark as reopened</button></div>' : '';
  const fields = `<div class="rb-pfgrid"><label class="sta-f rb-pf" for="rbshCaseId"><span class="rb-lab">Amazon case ID</span><input id="rbshCaseId" maxlength="40" autocomplete="off" placeholder="The case ID Amazon gave" value="${rbEsc(st.caseId)}"></label>`
    + `<label class="sta-f rb-pf" for="rbshFiled"><span class="rb-lab">Filed on</span><input id="rbshFiled" type="date" value="${rbEsc(st.filedOn)}"></label>`
    + `<label class="sta-f rb-pf" for="rbshReply"><span class="rb-lab">Last reply from Amazon</span><input id="rbshReply" type="date" value="${rbEsc(st.lastReply)}"></label></div>`
    + `<label class="sta-f rbsh-notef" for="rbshNote"><span class="rb-lab">Notes</span><textarea id="rbshNote" class="rb-text rbsh-note" rows="3" maxlength="2000">${rbEsc(st.note)}</textarea></label>`;
  // The timeline: every step of every case of the shipment, and the payments that match them; the newest first.
  const tl = [];
  sh.recs.forEach(r => (r.trail || []).forEach(e => { if (e && e.t) tl.push({ t: e.t, what: rbshTrailWhat(Object.assign({ part: rbshPartOf(r) > 1 ? rbshPartOf(r) : e.part }, e)), who: e.person || e.email || '', dev: e.dev ? e.dev.name || e.dev.label || '' : '' }); }));
  sh.recs.forEach(r => {
    const mm = RBSH_OPEN.concat(['reimbursed', 'partly']).includes(rbshStageOf(r)) ? rbshMatch(sh, r, RBD.payouts) : null;
    (mm ? mm.pays : []).forEach(p => tl.push({ t: rbDay(p.date), what: `Amazon paid ${rbshPl(rbUnits(p), 'unit')}, ${rbM2(Number(p.amount))} (${p.reimbId}${p.caseId ? `, case ${p.caseId}` : ''})`, who: 'Reimbursements report', dev: '', pay: true }));
  });
  tl.sort((a, z) => z.t - a.t);
  const when = t => { try { return RB_ASOF.format(t); } catch (e) { return rbDate(rbDay(t)); } };
  const tlHtml = `<h4 class="rb-h4">Timeline <small>who, which device, when, what changed</small></h4>` + (tl.length ? `<ul class="rbsh-tl">${tl.map(e => `<li${e.pay ? ' class="is-pay"' : ''}><b>${rbEsc(e.what)}</b><small>${rbEsc([e.who, e.dev, when(e.t)].filter(Boolean).join(' · '))}</small></li>`).join('')}</ul>` : '<p class="rb-muted">Nothing saved yet.</p>');
  return `<section class="rbsh-sec"><h4 class="rb-h4">Case tracking</h4>${steps}${match}${btns}${fields}${reopen}${tlHtml}</section>`;
}

/* ---------- saving the case ---------- */
// One save of the open case: its items (a filed case keeps its own), the evidence's meta, the proof To Claim reads, the
// fields, and the stage; one trail step (act). o: { to (the next stage), extra (more for the trail step) }.
async function rbshSave(act, o) {
  o = o || {};
  const c = rbshDrCtx();
  if (!c) return false;
  const { sh, parts, part } = c, st = RBSH_DR;
  const rec = part.rec || rbshNewRec(sh, part.n);
  const from = part.rec ? rbshStageOf(part.rec) : 'none', to = o.to || (from === 'none' ? 'draft' : from);
  const I = rbshDrItems(c), items = I.list;
  const old = (rec && rec.proof) || {}, num = st.inv.filter(i => i.no);
  const proof = { invoiceNo: num.length ? num.map(i => i.no).join(', ').slice(0, 60) : String(old.invoiceNo || ''), supplier: (num.find(i => i.supplier) || {}).supplier || String(old.supplier || ''),
    invoiceLink: String(old.invoiceLink || ''), carrier: st.carrier.slice(0, 40), tracking: st.tracking, deliveredOn: String(old.deliveredOn || (sh.delivered != null ? rbIso(sh.delivered) : '')),
    podAttached: st.pods.length > 0 || !!old.podAttached };
  const meta = f => { const x = Object.assign({}, f); delete x.blob; return x; };
  const patch = { kind: 'inbound', shipment: sh.id, part: part.n, parts: parts.length, skus: to === 'filed' ? items.map(i => i.k) : I.locked ? (rec.skus || items.map(i => i.k)) : part.skus,
    items, estimate: rbshEstimate(items), evidence: { invoices: st.inv.map(meta), pods: st.pods.map(meta) }, proof, stage: to, status: RBSH_STAGE[to].status,
    caseId: st.caseId.trim().replace(/\s+/g, ' ').slice(0, 40), filedOn: to === 'filed' && !st.filedOn ? rbIso(rbToday()) : st.filedOn, lastReply: st.lastReply, note: st.note.slice(0, 2000) };
  if (to === 'denied') patch.reason = 'Denied by Amazon';
  else if (rec.status === 'archived') patch.reason = '';
  const extra = Object.assign({ part: part.n }, ['stage', 'filed', 'payment-confirmed'].includes(act) ? { from: from === 'none' ? 'draft' : from, to } : {},
    act === 'draft-saved' ? { items: items.length } : {}, act === 'filed' ? { caseId: patch.caseId } : {}, o.extra || {});
  try { await rbCaseSave(rec, patch, act, extra); }
  catch (e) { st.msg = `<span class="sta-bad">Not saved: ${rbEsc((e && e.message) || e)}</span>`; rbshDrDraw(); return false; }
  const n = part.n, key = sh.key;
  RBSH.note = `Saved: ${rbEsc(sh.id)}${parts.length > 1 ? ` case ${n}` : ''} · ${rbEsc(RBSH_STAGE[to].t)}.`;
  rbRedrawAll();
  if (RBSH_DR) { rbshDrOpen(key, n); RBSH_DR.msg = '<span class="rb-saved">Saved ✓</span>'; rbshDrDraw(); }
  return true;
}
// Move the open case on (rbshCanGo says where it may go). Filed needs the case ID and at least one item.
async function rbshGo(to, extra) {
  const c = rbshDrCtx();
  if (!c) return false;
  if (!rbshCanGo(c.stage, to)) { RBSH_DR.msg = `<span class="sta-bad">${rbEsc(RBSH_STAGE[c.stage].t)} cannot go to ${rbEsc(RBSH_STAGE[to].t)}.</span>`; rbshDrDraw(); return false; }
  if (to === 'filed') {
    if (!rbshDrItems(c).list.length) { RBSH_DR.msg = '<span class="sta-bad">Tick at least one item first.</span>'; rbshDrDraw(); return false; }
    if (!RBSH_DR.caseId.trim()) {
      RBSH_DR.msg = '<span class="sta-bad">Put the case ID Amazon gave (Case tracking, below), then Mark as filed.</span>';
      rbshDrDraw();
      try { $('rbshCaseId').focus(); $('rbshCaseId').scrollIntoView({ block: 'center' }); } catch (e) { /* */ }
      return false;
    }
    return rbshSave('filed', { to });
  }
  return rbshSave(extra ? 'payment-confirmed' : 'stage', { to, extra });
}
// Save without moving: a draft's ticks, or a filed case's details.
function rbshDrSave() {
  const c = rbshDrCtx();
  if (!c) return;
  if (['none', 'draft'].includes(c.stage)) return rbshSave('draft-saved');
  const f = c.rec || {}, st = RBSH_DR, ch = [];
  if (st.caseId !== String(f.caseId || '')) ch.push('case ID');
  if (st.filedOn !== String(f.filedOn || '')) ch.push('filed on');
  if (st.lastReply !== String(f.lastReply || '')) ch.push('last reply');
  if (st.note !== String(f.note || '')) ch.push('notes');
  return rbshSave('case-updated', { extra: { fields: ch.length ? ch : ['evidence'] } });
}

/* ---------- the evidence files: this browser's IndexedDB (no file storage in this app) ---------- */
const RBSH_IDB = { name: 'selloraReimbFiles', store: 'files' };
function rbshIdb(op, key, val) {
  return new Promise((res, rej) => {
    try {
      const rq = indexedDB.open(RBSH_IDB.name, 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore(RBSH_IDB.store);
      rq.onerror = () => rej(rq.error);
      rq.onsuccess = () => {
        const d = rq.result, tx = d.transaction(RBSH_IDB.store, op === 'get' ? 'readonly' : 'readwrite'), s = tx.objectStore(RBSH_IDB.store);
        const r = op === 'get' ? s.get(key) : op === 'del' ? s.delete(key) : s.put(val, key);
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
        tx.oncomplete = () => d.close();
      };
    } catch (e) { rej(e); }
  });
}
const rbshFileKey = id => (RBSH_DR ? `reimbCases/${rbshRecKey(rbshShipOf(RBSH_DR.key).brand, rbshShipOf(RBSH_DR.key).id, RBSH_DR.n)}/${id}` : id);
// Files chosen: PDF or an image, at most RBSH_MAX_FILE each; each kept in this browser when it lets us, its meta on the case.
async function rbshAddFiles(what, files) {
  if (!RBSH_DR) return;
  const bad = [];
  for (const f of [...(files || [])]) {
    if (!/^(application\/pdf|image\/)/.test(f.type || '') && !/\.(pdf|png|jpe?g|gif|webp|heic)$/i.test(f.name || '')) { bad.push(`${f.name}: not a PDF or an image`); continue; }
    if (f.size > RBSH_MAX_FILE) { bad.push(`${f.name}: over ${rbshSize(RBSH_MAX_FILE)}`); continue; }
    const id = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    let kept = 'name';
    try { await rbshIdb('put', rbshFileKey(id), f); kept = 'browser'; } catch (e) { kept = 'name'; }
    const meta = { id, name: String(f.name || 'file').slice(0, 120), size: Number(f.size) || 0, type: String(f.type || ''), at: Date.now(), kept, path: kept === 'browser' ? rbshFileKey(id) : '' };
    if (what === 'inv') RBSH_DR.inv.push(Object.assign(meta, { no: '', date: '', supplier: '', units: {} }));
    else RBSH_DR.pods.push(Object.assign(meta, { kind: /bol|lading/i.test(meta.name) ? 'bol' : 'pod' }));
    await rbshSave('evidence-added', { extra: { what: what === 'inv' ? 'an invoice' : 'a proof of delivery / BOL', file: meta.name } });
  }
  if (bad.length && RBSH_DR) { RBSH_DR.msg = `<span class="sta-bad">Not added: ${rbEsc(bad.join('; '))}.</span>`; rbshDrDraw(); }
}
async function rbshDelFile(what, i) {
  const list = what === 'inv' ? RBSH_DR.inv : RBSH_DR.pods, f = list[i];
  if (!f) return;
  list.splice(i, 1);
  if (f.kept === 'browser') { try { await rbshIdb('del', f.path || rbshFileKey(f.id)); } catch (e) { /* gone already */ } }
  await rbshSave('evidence-removed', { extra: { what: what === 'inv' ? 'an invoice' : 'a proof of delivery / BOL', file: f.name } });
}
async function rbshOpenFile(id) {
  const f = RBSH_DR && RBSH_DR.inv.concat(RBSH_DR.pods).find(x => x.id === id);
  if (!f) return;
  let blob = null;
  try { blob = await rbshIdb('get', f.path || rbshFileKey(f.id)); } catch (e) { blob = null; }
  if (!blob) { RBSH_DR.msg = '<span class="sta-bad">This file is not in this browser: it was added in another one (only its name is shared).</span>'; rbshDrDraw(); return; }
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/* ---------- "How Sellora decides", Export ---------- */
function rbshLegendHtml() {
  const D = RB.DEADLINE.inbound;
  return '<h4>The numbers, per SKU</h4><ul>'
    + '<li><b>Shipped</b> and <b>received</b>: Amazon\'s shipment data (the backend\'s <i>reimbInbound</i>, else the shipment contents uploaded). No received count: the Inventory Ledger\'s Receipts for that shipment and FNSKU. Both there and different: both are shown and the <b>larger</b> is used (Amazon may have received more since the export).</li>'
    + '<li><b>Difference</b> = received − shipped: red short, amber over, green match. <b>Found later</b>: the units the ledger shows beyond the export\'s count; they come off the shortage.</li>'
    + '<li><b>Already reimbursed</b>: Amazon\'s Inbound payouts for that FNSKU (Reimbursements report), dated on or after the start, given to the oldest shipment first.</li>'
    + '<li><b>Overages</b> are shown, never claimed. Amazon may offset them against the shortages of the same shipment.</li></ul>'
    + '<h4>Claimable (Find missing units)</h4><ul>'
    + `<li>Received &lt; shipped, after units found later and already reimbursed.</li>`
    + `<li>Amazon is done counting: the shipment is <b>Closed</b> (or its status is not known) and <b>${RB.WAIT.inbound} days</b> have passed since the start (the delivery date, else the close date, else the first check-in in the ledger). Amazon reconciles a shipment only once it is Closed; one still delivered, checked in or receiving waits. The same rule as To Claim and Overview, so a shipment is claimable, waiting or expired on all three pages alike.</li>`
    + `<li>The window is open: ${rbEsc(D.t)} <span class="rb-tag">not confirmed yet — check it in Seller Central</span> (the last day still counts).</li>`
    + '<li>No case beyond Draft holds the SKU: a second claim for the same units reads as abuse to Amazon.</li>'
    + '<li>The soonest deadline first, then the biggest value. To Claim waits for a shipment to be closed and 15 days past its start; this page also counts a shipment receiving for 15 days, as Amazon allows.</li></ul>'
    + '<h4>The value, in this order</h4><ul><li>Units × our <b>sourcing</b> cost; else the landed cost (<span class="rb-tag">≈ landed</span>); else Amazon\'s rate, what it last paid per unit for the SKU or ASIN (<span class="rb-tag">≈ Amazon\'s rate</span>); else units only, left out of every $.</li></ul>'
    + `<h4>Cases</h4><ul><li>One shipment per case, at most <b>${RB.MAX_ITEMS} SKUs</b> a case; more are split into numbered cases. "Open cases for these" makes the drafts; nothing is sent to Amazon.</li>`
    + '<li>Draft → Filed (with the case ID) → Waiting on Amazon → Reimbursed / Partly reimbursed / Denied → Reopened (from Partly or Denied). A payment in the Reimbursements report with the case ID, or an Inbound payment of one of its FNSKUs after it was filed, is shown and suggests Reimbursed or Partly: you confirm.</li>'
    + `<li>Reminders: no answer for ${RBSH_FOLLOW} days → follow up; the deadline within ${RB.EXPIRING} days and nothing filed.</li>`
    + '<li>The same case records as To Claim and Overview: Filed, Waiting and Reopened count as open cases there (each case once, with its own estimate); Reimbursed and Partly as paid; Denied as archived.</li></ul>'
    + `<h4>Evidence</h4><ul><li>${RBSH_FILES_NOTE}</li><li>A warning when the invoices show fewer units of a SKU than are claimed.</li></ul>`
    + '<p class="rb-note"><b>Nothing here is sent to Amazon.</b> Sellora writes the case and keeps its record; you file it in Seller Central.</p>'
    + (RBD && RBD.sample ? '<p class="rb-note">These numbers are sample data.</p>' : '');
}
function rbshCsvLines(ships) {
  const cell = v => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const head = ['Brand', 'Shipment ID', 'Name', 'Status', 'Created', 'Closed', 'Last received', 'SKU', 'ASIN', 'FNSKU', 'Title', 'Shipped', 'Received', 'Received (export)',
    'Received (ledger)', 'Found later', 'Difference', 'Already reimbursed', 'Claimable', 'Unit value $', 'Value source', 'Claimable value $', 'Deadline', 'Days left', 'Case', 'Case ID', 'Why'];
  const lines = [head.map(cell).join(',')];
  ships.forEach(sh => sh.skus.forEach(x => {
    const r = x.inCase || sh.recs[0] || null;
    lines.push([sh.brand, sh.id, sh.name, sh.status, rbIso(sh.created), rbIso(sh.closed), rbIso(sh.lastIn), x.sku, x.asin, x.fnsku, x.title, x.shipped, x.received, x.recvExport,
      x.recvLedger, x.foundLater, x.diff, x.paid, x.claimable, x.per == null ? '' : x.per.toFixed(2), RBSH_BASIS[x.basis], x.value == null ? '' : x.value.toFixed(2),
      rbIso(sh.deadline), sh.daysLeft, RBSH_STAGE[rbshStageOf(r)].t, r ? r.caseId : '', x.why].map(cell).join(','));
  }));
  return lines;
}
function rbshCsv() {
  if (!RBSH_M) return;
  const rows = RBSH.find ? [...new Set(rbshFindList(rbshRows(RBSH_M)).map(e => e.sh))] : rbshSort(rbshRows(RBSH_M), RBSH.sort);
  const blob = new Blob(['﻿' + rbshCsvLines(rows).join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `reimbursement-shipments-${RBSH.brand}${RBD && RBD.sample ? '-SAMPLE' : ''}-${rbIso(rbToday())}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}
// What to do about a shipment now, in words (the Excel's "Next step"): a case at Amazon, one to open, or why there is none.
function rbshNextStep(sh) {
  const open = sh.recs.filter(r => RBSH_OPEN.includes(rbshStageOf(r)));
  const late = sh.reminders.filter(r => r.cls === 'act').map(r => r.t);
  if (sh.claim > 0) {
    const draft = sh.recs.some(r => rbshStageOf(r) === 'draft');
    return `${draft ? 'Finish the draft case and file it' : 'Open a case'}: ${rbshPl(sh.claim, 'unit')} on ${rbshPl(sh.claimN, 'SKU')}, by ${rbDate(sh.deadline)}`
      + `${sh.daysLeft != null ? ` (${sh.daysLeft === 0 ? 'last day' : rbshPl(sh.daysLeft, 'day') + ' left'})` : ''}${late.length ? ` — and ${late.join('; ')}` : ''}`;
  }
  if (late.length) return late.join('; ');
  if (open.length) return `Wait for Amazon's answer (case ${open.map(r => r.caseId || 'with no ID yet').join(', ')})`;
  if (sh.short > 0) { const w = sh.skus.find(x => x.missing > 0 && x.why); return `Nothing to claim now: ${w ? w.why : 'already handled'}`; }
  if (!sh.done && sh.waitWhy) return sh.waitWhy;
  if (sh.unknown) return `Received not known for ${rbshPl(sh.unknown, 'SKU')}: upload the Inventory Ledger`;
  if (sh.over > 0) return 'Nothing to claim: over only (never claimed)';
  return 'Nothing to do: shipped and received match';
}
// The case of a shipment SKU (its own, else the shipment's first), as the CSV gives it.
const rbshXlRec = (sh, x) => (x && x.inCase) || sh.recs[0] || null;
// One row per shipment SKU ({ sh, x }): the shipment and its dates first, then the product, the numbers, the case and the why.
function rbshXlSkuCols() {
  const yes = v => (v ? 'yes' : '');
  return [['Shipment ID', 'text', e => e.sh.id], ['Shipment name', 'text', e => e.sh.name], ['Created', 'date', e => rbIso(e.sh.created)],
    ['Closed', 'date', e => rbIso(e.sh.closed)], ['Last received', 'date', e => rbIso(e.sh.lastIn)], ['Start date', 'date', e => rbIso(e.sh.start)]].concat(
    pkProdCols(e => ({ asin: e.x.asin, parent: rbParentOf(e.x.asin, e.sh.brand), sku: e.x.sku, title: e.x.title, brand: e.sh.brand })),
    [['FNSKU', 'text', e => e.x.fnsku], ['Brand', 'text', e => RB_BRANDS[e.sh.brand] || e.sh.brand], ['Shipment status', 'text', e => e.sh.status || 'not known'],
      ['Shipped', 'int', e => e.x.shipped], ['Received', 'int', e => e.x.received], ['Received (export)', 'int', e => e.x.recvExport], ['Received (ledger)', 'int', e => e.x.recvLedger],
      ['Received from', 'text', e => ({ export: 'the shipment data', ledger: "the Inventory Ledger's Receipts" })[e.x.recvFrom] || 'not known: not judged'],
      ['Found later', 'int', e => e.x.foundLater], ['Difference', 'int', e => e.x.diff], ['Missing', 'int', e => e.x.missing], ['Over', 'int', e => e.x.over],
      ['Already reimbursed (units)', 'int', e => e.x.paid], ['Claimable', 'int', e => e.x.claimable],
      ['Unit value $', 'money', e => rbXlC(e.x.per)], ['Value source', 'text', e => RBSH_BASIS[e.x.basis]], ['Approximate value', 'text', e => yes(e.x.approx || e.x.basis === 'amazon')],
      ['Claimable value $', 'money', e => rbXlC(e.x.value)], ['Missing value $', 'money', e => rbXlC(e.x.missVal)],
      ['Deadline', 'date', e => rbIso(e.sh.deadline)], ['Days left', 'int', e => e.sh.daysLeft],
      ['Case', 'text', e => RBSH_STAGE[rbshStageOf(rbshXlRec(e.sh, e.x))].t], ['Case ID', 'text', e => (rbshXlRec(e.sh, e.x) || {}).caseId],
      ['Why', 'text', e => e.x.why || 'Claimable'], ['Ledger note', 'text', e => e.x.note]]);
}
// One row per shipment, as the table shows it: the shipment and its dates first, then its products (every SKU's, joined), the
// totals, the deadline, the cases and the next step.
function rbshXlShipCols() {
  const yes = v => (v ? 'yes' : '');
  const FROM = { delivered: 'delivery', closed: 'close', checkin: 'first check-in' };
  const prod = sh => ({ asin: [...new Set(rbshAsins(sh).filter(Boolean).map(a => String(a).toUpperCase()))].join(', '),
    parent: [...new Set(rbshAsins(sh).map(a => rbParentOf(a, sh.brand)).filter(Boolean))].join(', '), sku: sh.skus.map(x => x.sku),
    title: sh.skus.length === 1 ? sh.skus[0].title : sh.skus.length ? `${sh.skus.length} SKUs · ${sh.skus[0].title || ''}` : '', brand: sh.brand });
  return [['Shipment ID', 'text', sh => sh.id], ['Shipment name', 'text', sh => sh.name], ['Created', 'date', sh => rbIso(sh.created)],
    ['Delivered', 'date', sh => rbIso(sh.delivered)], ['Closed', 'date', sh => rbIso(sh.closed)], ['First received', 'date', sh => rbIso(sh.firstIn)],
    ['Last received', 'date', sh => rbIso(sh.lastIn)], ['Start date', 'date', sh => rbIso(sh.start)], ['Start from', 'text', sh => FROM[sh.startFrom]]].concat(
    pkProdCols(prod),
    [['Brand', 'text', sh => RB_BRANDS[sh.brand] || sh.brand], ['Status', 'text', sh => sh.status || 'not known'],
      ['Status group', 'text', sh => (RBSH_GROUPS.find(g => g[0] === sh.group) || [])[1]], ['Fulfillment center', 'text', sh => sh.fc],
      ['SKUs', 'int', sh => sh.skus.length], ['SKUs received not known', 'int', sh => sh.unknown], ['Shipped', 'int', sh => sh.shipped], ['Received', 'int', sh => sh.received],
      ['Missing', 'int', sh => sh.short], ['Over', 'int', sh => sh.over], ['Shortage value $', 'money', sh => (sh.short ? rbXlC(sh.missVal) : null)],
      ['Missing units with no cost', 'int', sh => sh.missNoCost], ['Days since start', 'int', sh => sh.days], ['Amazon done counting', 'text', sh => yes(sh.done)],
      ['Waiting because', 'text', sh => sh.waitWhy], ['Claimable units', 'int', sh => sh.claim], ['Claimable SKUs', 'int', sh => sh.claimN],
      ['Claimable value $', 'money', sh => (sh.claim ? rbXlC(sh.claimVal) : null)], ['Claimable units with no cost', 'int', sh => sh.claimNoCost],
      ['Approximate value', 'text', sh => yes(sh.claimApprox)], ['Deadline', 'date', sh => rbIso(sh.deadline)], ['Days left', 'int', sh => sh.daysLeft],
      ['Cases', 'int', sh => sh.recs.length], ['Case', 'text', sh => (sh.recs.length ? sh.recs.map(r => RBSH_STAGE[rbshStageOf(r)].t).join(', ') : RBSH_STAGE.none.t)],
      ['Case ID', 'text', sh => sh.recs.map(r => r.caseId).filter(Boolean).join(', ')], ['Reminders', 'text', sh => sh.reminders.map(r => r.t).join('; ')],
      ['Next step', 'text', rbshNextStep]]);
}
/**
 * Shipments' workbook (its "Download Excel"): the table exactly as filtered and sorted (every row, not only the first 50) with
 * every column, and "SKU lines" (each of those shipments' SKUs, as the CSV gives them). With Find missing units on, the first
 * sheet is that list (one row per claimable SKU, the soonest deadline first). The Summary: the period's dates, the sources, the
 * choices (status, search, parent ASIN, find, sort), the five boxes (the brand and period: the filters narrow the list only) and
 * the table's totals.
 */
function rbshXlSpec() {
  if (!RBD) return null;
  const M = rbshModel(RBD, RBC.recs, rbToday());
  const rows = rbshRows(M), box = rbshRows(M, { st: [], q: '', par: '' });
  const sum = (l, f) => l.reduce((t, x) => t + (Number(f(x)) || 0), 0);
  const claim = box.filter(sh => sh.claim > 0), soon = claim.filter(sh => sh.daysLeft <= RB.EXPIRING);
  const head = RBSH_HEAD.find(h => h[0] === RBSH.sort.k);
  const sheets = [];
  let tbl;
  if (RBSH.find) {
    const list = rbshFindList(rows), ships = [...new Set(list.map(e => e.sh))];
    sheets.push(pkSheet('Missing units to claim', rbshXlSkuCols(), list));
    sheets.push(pkSheet('SKU lines', rbshXlSkuCols(), ships.flatMap(sh => sh.skus.map(x => ({ sh, x })))));
    tbl = [['Table · SKUs to claim', list.length, 'int'], ['Table · shipments', ships.length, 'int'], ['Table · claimable units', sum(list, e => e.x.claimable), 'int'],
      ['Table · claimable value $', rbXlC(sum(list, e => e.x.value)), 'money']];
  } else {
    const list = rbshSort(rows, RBSH.sort);
    sheets.push(pkSheet('Shipments', rbshXlShipCols(), list));
    sheets.push(pkSheet('SKU lines', rbshXlSkuCols(), list.flatMap(sh => sh.skus.map(x => ({ sh, x })))));
    tbl = [['Table · shipments', list.length, 'int'], ['Table · units shipped', sum(list, sh => sh.shipped), 'int'], ['Table · units received', sum(list, sh => sh.received), 'int'],
      ['Table · missing units', sum(list, sh => sh.short), 'int'], ['Table · shortage value $', rbXlC(sum(list, sh => sh.missVal)), 'money'],
      ['Table · claimable units', sum(list, sh => sh.claim), 'int'], ['Table · claimable value $', rbXlC(sum(list, sh => sh.claimVal)), 'money']];
  }
  return {
    page: 'Reimbursement · Shipments', brand: rbXlBrand(RBSH.brand), from: rbIso(rbshFrom(M.t0, RBSH.period)), to: rbIso(M.t0), demo: !!RBD.sample,
    winNote: `shipments created in the last ${RBSH.period} months (one with no created date always shows)`, sources: rbXlSources(RBSH.brand),
    filters: [['Status', RBSH.st.map(k => (RBSH_GROUPS.find(g => g[0] === k) || [k, k])[1]).join(', ')], ['Search', String(RBSH.q || '').trim()], ['Parent ASIN', RBSH.par],
      ['Find missing units', RBSH.find ? 'on' : ''], ['Sorted by', RBSH.find ? 'the soonest deadline, then the biggest value' : head ? `${head[1]} ${RBSH.sort.dir > 0 ? 'ascending' : 'descending'}` : '']],
    totals: [['Shipments', box.length, 'int'], ['Shipments short', box.filter(sh => sh.short > 0).length, 'int'], ['Shipments over', box.filter(sh => sh.over > 0).length, 'int'],
      ['Units shipped', sum(box, sh => sh.shipped), 'int'], ['Shipment SKUs', sum(box, sh => sh.skus.length), 'int'], ['Units received', sum(box, sh => sh.received), 'int'],
      ['SKUs received not known', sum(box, sh => sh.unknown), 'int'], ['Missing units', sum(box, sh => sh.short), 'int'], ['Missing value $', rbXlC(sum(box, sh => sh.missVal)), 'money'],
      ['Missing units with no cost', sum(box, sh => sh.missNoCost), 'int'], ['Claimable now $', rbXlC(sum(claim, sh => sh.claimVal)), 'money'],
      ['Claimable now · units', sum(claim, sh => sh.claim), 'int'], ['Claimable now · shipments', claim.length, 'int'],
      [`Claimable now · closing within ${RB.EXPIRING} days`, soon.length, 'int']].concat(tbl),
    note: 'The boxes count the brand\'s shipments in the period; the status filter, the search and the parent ASIN narrow the table only. Every row is here (the screen shows 50 at a time).'
      + ` The deadline (${RB.DEADLINE.inbound.days} days from the start) is not confirmed yet: check it in Seller Central.`
      + (RBD.costNote ? ` ${RBD.costNote}: values at Amazon's rate where it paid for the product, else units only.` : ''),
    sheets,
  };
}

/* ---------- wiring ---------- */
const rbshRedraw = () => renderReimbShip();
// Stage 5: the filters in the address ("#reimbShip?period=12&st=closed") and as saved views.
const RBSH_F = (typeof pkFilters === 'function') ? pkFilters('reimbShip', {
  get: () => ({ brand: RBSH.brand, period: RBSH.period, st: RBSH.st.join(','), q: RBSH.q, par: RBSH.par, find: RBSH.find ? '1' : '' }),
  set: (o, reset) => {
    if ('brand' in o || reset) RBSH.brand = o.brand in RB_BRANDS ? o.brand : 'ALL';
    if ('period' in o || reset) RBSH.period = RBSH_PERIODS.includes(o.period) ? o.period : '6';
    if ('st' in o || reset) RBSH.st = rbshStKeys(String(o.st || '').split(',').filter(Boolean));
    if ('q' in o || reset) RBSH.q = String(o.q || '');
    if ('par' in o || reset) RBSH.par = String(o.par || '').toUpperCase();
    if ('find' in o || reset) RBSH.find = o.find === '1';
    RBSH.shown = RBSH_STEP;
  },
  def: { brand: 'ALL', period: '6' }, views: 'rbshViews', redraw: rbshRedraw,
}) : null;
$('rbshBrand').addEventListener('change', () => { RBSH.brand = $('rbshBrand').value in RB_BRANDS ? $('rbshBrand').value : 'ALL'; RBSH.shown = RBSH_STEP; rbshPrefsSave(); rbshRedraw(); });
$('rbshPeriod').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (!b) return; RBSH.period = b.dataset.p; RBSH.shown = RBSH_STEP; rbshPrefsSave(); rbshRedraw(); });
$('rbshSt').addEventListener('click', e => {
  const b = e.target.closest('[data-rbshst]');
  if (!b) return;
  const k = b.dataset.rbshst;
  RBSH.st = RBSH.st.includes(k) ? RBSH.st.filter(x => x !== k) : RBSH.st.concat(k);
  RBSH.shown = RBSH_STEP;
  rbshPrefsSave();
  rbshRedraw();
});
// The Parent ASIN filter (drawn after the status chips): not kept between visits, like the search.
$('rbshSt').addEventListener('change', e => {
  const s = e.target.closest('[data-rbshpar]');
  if (!s) return;
  RBSH.par = s.value;
  RBSH.shown = RBSH_STEP;
  rbshRedraw();
});
{
  let t = 0;
  $('rbshQ').addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { RBSH.q = $('rbshQ').value; RBSH.shown = RBSH_STEP; rbshRedraw(); }, 150); });
}
$('rbshFindBtn').addEventListener('click', () => { RBSH.find = !RBSH.find; RBSH.shown = RBSH_STEP; rbshRedraw(); });
$('rbshBoxes').addEventListener('click', e => {
  const b = e.target.closest('[data-rbshbox]');
  if (!b) return;
  if (b.dataset.rbshbox === 'claim') RBSH.find = !RBSH.find;
  else if (b.dataset.rbshbox === 'miss') { RBSH.find = false; RBSH.sort = { k: 'value', dir: -1 }; }
  RBSH.shown = RBSH_STEP;
  rbshRedraw();
});
$('rbshFind').addEventListener('click', async e => {
  const b = e.target.closest('[data-rbshopenall]');
  if (!b || !RBSH_M) return;
  b.disabled = true;
  try {
    const r = await rbshOpenCases(rbshFindList(rbshRows(RBSH_M)));
    RBSH.note = `${rbshPl(r.made, 'draft case')} made for ${rbshPl(r.ships, 'shipment')}${r.split ? ` (${staInt(r.split)} split at ${RB.MAX_ITEMS} SKUs a case)` : ''}. Open each to add the evidence and file it.`;
  } catch (x) { RBSH.note = `<span class="sta-bad">Not all saved: ${rbEsc((x && x.message) || x)}</span>`; }
  rbRedrawAll();
});
$('rbshTable').addEventListener('click', e => {
  const s = e.target.closest('[data-rbshsort]'), o = e.target.closest('[data-rbshopen]'), c = e.target.closest('[data-rbshcase]');
  if (s) { const k = s.dataset.rbshsort; RBSH.sort = RBSH.sort.k === k ? { k, dir: -RBSH.sort.dir } : { k, dir: ['id', 'status', 'deadline'].includes(k) ? 1 : -1 }; rbCard('rbshBody', () => rbshDrawTable(RBSH_M)); return; }
  if (o) { const k = o.dataset.rbshopen; if (RBSH.open.has(k)) RBSH.open.delete(k); else RBSH.open.add(k); rbCard('rbshBody', () => rbshDrawTable(RBSH_M)); return; }
  if (c) { rbshDrOpen(c.dataset.rbshcase); return; }
  const r = e.target.closest('[data-rbshrow]');
  if (r && !e.target.closest('button, a, input, select, label, .rbq-sub')) rbshDrOpen(r.dataset.rbshrow);
});
$('rbshFoot').addEventListener('click', e => { if (rbPgClick(e, RBSH, () => rbCard('rbshBody', () => rbshDrawTable(RBSH_M)))) return; if (e.target.closest('[data-rbshmore]')) { RBSH.shown += RBSH_STEP; rbCard('rbshBody', () => rbshDrawTable(RBSH_M)); } });
$('rbshMsg').addEventListener('click', e => { if (e.target.closest('[data-rbshretry]')) { RB_ERR = ''; ensureReimbShip(); } });
$('rbshConnect').addEventListener('click', e => { if (e.target.closest('[data-rbshup]')) rbUpOpen(RBSH.brand, ['inbound', 'ledger', 'payouts']); });
$('rbshUpBtn').addEventListener('click', () => rbUpOpen(RBSH.brand, ['inbound', 'ledger', 'payouts']));
$('rbshLegendBtn').addEventListener('click', () => { $('rbshLegendBody').innerHTML = rbshLegendHtml(); $('rbshLegend').classList.remove('hide'); });
$('rbshLegendX').addEventListener('click', () => $('rbshLegend').classList.add('hide'));
$('rbshLegend').addEventListener('click', e => { if (e.target === $('rbshLegend')) $('rbshLegend').classList.add('hide'); });
$('rbshLegend').addEventListener('keydown', e => { if (e.key === 'Escape') $('rbshLegend').classList.add('hide'); });
$('rbshCsv').addEventListener('click', rbshCsv);
// "Download Excel" (index.html: data-pkxl="rbship", beside Export): the page kit runs rbshXlSpec when it is clicked.
if (typeof pkExportReg === 'function') pkExportReg('rbship', rbshXlSpec);
$('rbshDemoBtn').addEventListener('click', () => rbDemoSet(!(RBD && RBD.sample)));
// The drawer.
$('rbshDrawer').addEventListener('click', async e => {
  if (e.target.closest('[data-rbshshade]')) { rbshDrClose(); return; }
  const p = e.target.closest('[data-rbshpart]');
  if (p) { rbshDrOpen(RBSH_DR.key, Number(p.dataset.rbshpart)); return; }
  const cp = e.target.closest('[data-rbshcopy]');
  if (cp) { const el = $(cp.dataset.rbshcopy); await staCopyText(el ? el.value : '', cp); const t = cp.textContent; cp.textContent = 'Copied ✓'; setTimeout(() => { cp.textContent = t; }, 1600); return; }
  const g = e.target.closest('[data-rbshgo]');
  if (g) { rbshGo(g.dataset.rbshgo); return; }
  const pay = e.target.closest('[data-rbshpay]');
  if (pay) {
    const c = rbshDrCtx(), m = c && rbshMatch(c.sh, c.rec, RBD.payouts);
    if (m) rbshGo(pay.dataset.rbshpay, { payouts: m.pays.map(x => x.reimbId), units: m.units, amount: m.amount });
    return;
  }
  const f = e.target.closest('[data-rbshfile]');
  if (f) { rbshOpenFile(f.dataset.rbshfile); return; }
  const d = e.target.closest('[data-rbshdel]');
  if (d) { const [w, i] = d.dataset.rbshdel.split(':'); rbshDelFile(w, Number(i)); }
});
// Every field typed goes into the drawer's state at once (nothing is lost when it redraws).
$('rbshDrawer').addEventListener('input', e => {
  const t = e.target, st = RBSH_DR;
  if (!st) return;
  const id = t.id, v = String(t.value == null ? '' : t.value);
  if (id === 'rbshCarrier') st.carrier = v.trim();
  else if (id === 'rbshTrack') st.tracking = rbTrackList(v);
  else if (id === 'rbshCaseId') st.caseId = v;
  else if (id === 'rbshFiled') st.filedOn = /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
  else if (id === 'rbshReply') st.lastReply = /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
  else if (id === 'rbshNote') st.note = v;
  else if (t.dataset && t.dataset.rbshinv != null) { const inv = st.inv[Number(t.dataset.rbshinv)]; if (inv) inv[t.dataset.f] = v.trim(); }
  else if (t.dataset && t.dataset.rbshinvu != null) {
    const inv = st.inv[Number(t.dataset.rbshinvu)];
    if (inv) { inv.units = inv.units || {}; if (v === '') delete inv.units[t.dataset.k]; else inv.units[t.dataset.k] = Math.max(0, Math.round(Number(v) || 0)); }
  } else return;
  st.dirty = true;
  st.ask = false;
});
$('rbshDrawer').addEventListener('change', e => {
  const t = e.target, st = RBSH_DR;
  if (!st) return;
  if (t.dataset && t.dataset.rbshtick != null) { if (t.checked) st.ticks.add(t.dataset.rbshtick); else st.ticks.delete(t.dataset.rbshtick); st.dirty = true; rbshDrDraw(); return; }
  if (t.dataset && t.dataset.rbshpod != null) { const p = st.pods[Number(t.dataset.rbshpod)]; if (p) { p.kind = t.value === 'bol' ? 'bol' : 'pod'; st.dirty = true; rbshDrDraw(); } return; }
  if (t.dataset && t.dataset.rbshup && t.files && t.files.length) { rbshAddFiles(t.dataset.rbshup, t.files); return; }
  // The invoice units and the tracking change the warning and the case text: redraw once the field is left.
  if ((t.dataset && (t.dataset.rbshinvu != null || t.dataset.rbshinv != null)) || t.id === 'rbshTrack' || t.id === 'rbshCarrier') rbshDrDraw();
});
$('rbshDrawer').addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); rbshDrClose(); } });
$('rbshDrX').addEventListener('click', () => rbshDrClose());
$('rbshDrClose').addEventListener('click', () => rbshDrClose());
$('rbshDrSave').addEventListener('click', () => rbshDrSave());
$('rbshDrFile').addEventListener('click', () => rbshGo('filed'));
