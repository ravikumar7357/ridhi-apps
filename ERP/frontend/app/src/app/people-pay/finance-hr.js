/* ================= FINANCE & HR =================
 *
 * Three lists that payroll is built out of, so the checks here are about not corrupting a payout:
 *
 *   EMPLOYEE LIST — [employment type, name, department, phone]. Deleting somebody who appears in
 *   Base Data or in extra hours is refused: those rows would name a person the list no longer has,
 *   and the payout that reads them would simply skip them.
 *
 *   RATE LIST — [article type, subtype, size, applicable for, rate, commission]. One rate per
 *   article+subtype+size+employment-type; a second is refused rather than silently shadowed, because
 *   `rateFor` picks the FIRST match and the loser would be invisible.
 *
 *   EXTRA HOURS — logged by anyone, AUTHORISED by an admin, and that separation is the point. Hours
 *   are computed from the two times (overnight allowed, capped at 24), the same person cannot be
 *   logged twice on one date, and a frozen month refuses everything.
 *
 * These are arrays in the database, not keyed records, so a change rewrites the whole list — which
 * is also why each write is preceded by the checks rather than followed by them.
 */
let HR = { emp: null, rate: null, eh: null, freeze: null, freezes: null, adv: null, err: '', busy: false, at: '', rows: [] };

/* ---- four lists, one array each, and a save that replaces the lot ----
 *
 * These nodes are stored as a single array, so writing one row means writing all of them. The page
 * reads each list once and every save sends the whole thing back, which means a save is only ever
 * correct while the stored list is still what this page read. It very often is not: nothing here
 * auto-refreshes, so a list read at ten in the morning is what gets written at six in the evening,
 * over the top of everything anybody else did in between.
 *
 * HR_SEEN holds what the database had at the moment we read it. A save checks that first.
 *
 * The real answer is one write per row, which needs these nodes keyed rather than positional — and
 * that has to wait, because Vimal's tool still reads pt_empList and pt_rateList by position and the
 * whole production register still runs through it.
 */
let HR_SEEN = {};

/** Stable text for a value, so two reads of the same data always compare equal. */
const hrCanon = v => JSON.stringify(v === undefined ? null : v, (k, x) =>
  (x && typeof x === 'object' && !Array.isArray(x))
    ? Object.fromEntries(Object.keys(x).sort().map(k2 => [k2, x[k2]]))
    : x);

/**
 * Write one of the four whole-list nodes — but only if nobody has touched it since this page read it.
 *
 * On a clash NOTHING is written. The list is reloaded from the database so the next attempt starts
 * from the truth, and the caller is told, by a throw: every one of these saves already runs inside
 * something that turns a throw into a message on screen.
 */
async function hrPutList(node, value, ask) {
  if (ask) await hrTryList(ask, () => ({ [node]: value }));   // before the read below: the wait must not come between looking and writing
  const stored = await ptGet(node);
  if (HR_SEEN[node] !== undefined && hrCanon(stored) !== HR_SEEN[node]) {
    HR.emp = null;                       // the read guard — this forces every list to be re-read
    try { await ensureHr(); } catch (e) { /* the reload reports itself through HR.err */ }
    renderHr();
    throw new Error('Somebody else changed this list while you had it open, so nothing was saved — '
      + 'saving yours would have deleted theirs. The list has been reloaded from the database. '
      + 'Check it, then make your change again.');
  }
  await ptPut(node, value);
  HR_SEEN[node] = hrCanon(value);
}

/* THE SERVER CHECK of an employee, a pay rate or an advance (core/erp-server.js) is waited for before the save, up to 5 s. The list on
 * screen already carries the change by then, so until the wait is over no other change to these lists is started: it would be saved
 * along with this one. With the check off there is no `ask`, HR.lstAsking is never set and nobody waits. */
const HR_WAIT = 'Another change to these lists is still being saved. Try again in a few seconds.';
async function hrTryList(ask, updates) {
  const seen = HR_SEEN;
  HR.lstAsking = true;
  try { await srvTry(ask.name, ask.body, updates, { ignore: ask.ignore }); } finally { HR.lstAsking = false; }
  /* Reloaded meanwhile (Refresh): the screen now holds the database's rows, and this change was made to the old ones. */
  if (HR_SEEN !== seen) throw new Error('The list was reloaded while this was being saved, so nothing was saved. Make the change again.');
}
/** What the server is asked for a save of one of these lists, or null when it is not checked. Pay rates and advances: the server lets
 *  only an admin change them, this page everybody who has the screen. Who is right is for the owner to decide, so it is only noted. */
function hrAsk(name, body, ignore) {
  if (typeof srvOn !== 'function' || !srvOn(name)) return null;
  if (name !== 'save-employee' && !ME.admin) { srvNote(name, 'none', 'not an admin: the server lets only an admin change pay, this page everybody with the screen (open question)'); return null; }
  return { name, body, ignore };
}

/* THE SAME SCREENS ASKED OF THE SERVER, after they have drawn (compare only, never on the live ERP). */
/** Can pay be compared? Only when every register behind it was really read: ensureHr goes on without the Job Work Register or the
 *  corrections when one of them could not be read, and marks it. */
const hrPayWhole = () => !!PT.base && HR.baseCut !== PT.base && !HR.jwCut;
/** Goes up when a list behind these screens is read again, saved or changed: then the server is asked again. */
const hrGen = name => srvGen(name, [PT.base, HR.emp, HR.rate, HR.eh, HR.adv, HR.freeze, HR.freezes, HR.jwAdj, HR_SEEN.pt_empList, HR_SEEN.pt_rateList]);
const hrTxt = v => (v == null ? '' : String(v));
/** The vendor rate list and the vendor payout. Asked only when everything behind them was really read: the vendor orders (ensureVo marks a
 *  failed read) and the two masters. Not with the production flow's test orders among them: those exist in this browser only. */
function hrVendorAsk(o) {
  if (typeof srvOn !== 'function' || !srvOn('vendor-pay') || !SRV_QUIET.has('vendor-pay')) return;      // pay: never asked unless its figures stay out of the log
  const masters = ptPeek('masters'), mdb = ptPeek('mdb');
  if (!Array.isArray(VO.rows) || VO.err || VO.rows.some(x => x && x.virtual) || PTG.err || !masters || !mdb) return;
  srvRead('vendor-pay', Object.assign({}, o, { key: o.key.concat(srvGen('vendor-pay', [HR.prate, PR_SNAP, VO.rows, VO.map, masters, mdb, HR.freezes])) }));
}

/** An array node can come back as an array or, if it ever goes sparse, as keyed values. */
const hrRow = r => (Array.isArray(r) ? r : (r && Array.isArray(r.value) ? r.value : []));

async function ensureHr() {
  if (HR.emp === null) {
    HR.busy = true; renderHr();
    try {
      /* Seven reads, seven names. One short here would hand every later list the value of the one
       * before it, and nothing on screen would look wrong until a payout did. */
      /* An employee-list-only account needs the list, and extra hours to count where a name is used.
       * Rates, freezes and advances are not read for it at all. */
      const only = hrEmpOnly(), skip = node => (only ? Promise.resolve(null) : ptGet(node));
      const [e, r, pr, h, f, pf, ad, jc] = await Promise.all([
        ptGet('pt_empList'), skip('pt_rateList'), skip('pt_printerRates'), ptGet('pt_extraHours'), skip('pt_ehFreezes'),
        skip('pt_payoutFreezes'), skip('pt_advances'), only ? Promise.resolve(null) : ptGet('pt_jwCorrReqs').then(v => { HR.jwCut = false; return v; }, () => { HR.jwCut = true; return null; })]);   // jwCut: only the server check reads it
      /* the pay put right by closed correction requests (production/job-work-corrections.js, jwCorrClose) */
      HR.jwAdj = Object.values(jc || {}).filter(q => q && q.status === 'closed' && q.debit && q.debit.amount);
      /* What the DATABASE held, before any filtering — a save is compared against this, and it has
       * to be what was actually stored rather than what we chose to keep of it. */
      HR_SEEN = { pt_empList: hrCanon(e), pt_rateList: hrCanon(r), pt_printerRates: hrCanon(pr),
        pt_advances: hrCanon(ad) };
      HR.emp = ptList(e).map(hrRow).filter(x => x.length && x[1]);
      HR.rate = ptList(r).map(hrRow).filter(x => x.length && x[1]);
      /* Objects, not positional rows — this node is new and holds two different shapes of rate. */
      HR.prate = prRowsOf(pr);
      prSnapTake(HR.prate);
      HR.eh = ptList(h);
      HR.freeze = f || {};
      HR.freezes = pf || {};   // payout freezes — a paid fortnight must not move
      HR.adv = ptList(ad);
      HR.err = '';
    } catch (err) { HR.err = err.message || String(err); HR.emp = HR.emp || []; HR.rate = HR.rate || []; HR.prate = HR.prate || []; HR.eh = HR.eh || []; HR.freeze = {}; HR.freezes = HR.freezes || {}; HR.adv = HR.adv || [];
      /* A read that failed saw nothing, so it may not vouch for anything. Without this, a save after
       * a failed refresh would compare against a stale snapshot and pass. */
      HR_SEEN = {}; }
    HR.at = ptStamp(); HR.busy = false;
    if (!PT.base) { try { PT.base = ptList(await ptGet('pt_baseData')); } catch (e) { PT.base = PT.base || []; HR.baseCut = PT.base; } }   // baseCut: only the server check reads it
    /* The printer rates are read against the vendor orders — the usage count and the pickers are
     * both built from them, and without them every rate would read as matching nothing. */
    if (VO.rows === null && !hrEmpOnly()) { try { await ensureVo(); } catch (e) { /* the rates still list */ } }
    try { await ptNeed(PTG_MASTER, { why: 'finance-hr', has: 'mdb' }); } catch (e) { /* a cut rate falls back to the line */ }
  }
  renderHr();
}

const hrN = s => String(s == null ? '' : s).trim().toLowerCase();
const ehMonthKey = d => String(d || '').slice(0, 7);
const ehFrozen = d => !!(HR.freeze && HR.freeze[ehMonthKey(d)]);

/** Hours between two clock times. Overnight is real work, so it counts rather than going negative. */
function ehHours(from, to) {
  const m = s => { const p = String(s || '').match(/^(\d{1,2}):(\d{2})$/); return p ? (+p[1]) * 60 + (+p[2]) : null; };
  const a = m(from), b = m(to);
  if (a == null || b == null) return null;
  let d = b - a;
  if (d <= 0) d += 24 * 60;
  return Math.round((d / 60) * 100) / 100;
}

/** The old tool's rate lookup, fallbacks and all — exact, then without the article, then without size. */
function rateFor(at, sub, size, applicableFor) {
  const L = HR.rate || [];
  let r = L.find(x => hrN(x[0]) === hrN(at) && hrN(x[1]) === hrN(sub) && hrN(x[2]) === hrN(size) && hrN(x[3]) === hrN(applicableFor));
  if (!r) r = L.find(x => hrN(x[1]) === hrN(sub) && hrN(x[2]) === hrN(size) && hrN(x[3]) === hrN(applicableFor));
  if (!r) r = L.find(x => hrN(x[1]) === hrN(sub) && hrN(x[3]) === hrN(applicableFor));
  return r ? (parseFloat(r[4]) || 0) : 0;
}

/* WHO MAY DELETE AN EMPLOYEE. Adding and editing stay open to everyone who reaches the list, as they
 * always were. Deleting was admin-only; now it is also perms.empEdit ("Can add and delete employees").
 * That right on its own opens ONLY the employee list — ME.hrEmpOnly — so the person who keeps the
 * list is not also shown everybody's pay. */
const hrCanEmpDelete = () => !spIsVendor() && !!(ME.admin || ME.empEdit);
const hrEmpOnly = () => !!(ME.hrEmpOnly && !ME.admin);

/** Where a person's name appears, so a deletion cannot orphan their work. */
function hrEmpUsage(name) {
  const n = hrN(name);
  return {
    base: (PT.base || []).filter(r => hrN(r.empName) === n).length,
    hours: (HR.eh || []).filter(r => hrN(r.empName) === n).length,
    qc: (QC.issue || []).filter(r => hrN(r.employee) === n).length,
  };
}

/* ---- the screen ---- */

function renderHr() {
  if (hrEmpOnly()) $('hrView').value = 'emp';
  $('hrView').classList.toggle('hide', hrEmpOnly());
  const view = $('hrView').value;
  ['hrEmpAdd', 'hrRateAdd', 'hrEhAdd', 'hrPrAdd'].forEach((id, i) =>
    $(id).classList.toggle('hide', view !== ['emp', 'rate', 'eh', 'prate'][i]));
  /* The approval picker and the bulk button belong to the rate list, and the bulk button belongs to
   * somebody who can actually approve — a button that does nothing reads as a broken app. */
  $('hrPrStatus').classList.toggle('hide', view !== 'prate');
  $('hrPrOkAll').classList.toggle('hide', !(view === 'prate' && prCanApprove()));
  const money = ['cc', 'ec', 'adv', 'slip', 'vpay'].includes(view);
  $('hrMonth').classList.toggle('hide', !money);
  const payView = view === 'cc' || view === 'ec';
  /* The vendor payout is read by fortnight like the others, but it has no freeze — there is nothing
   * on it that means settled, and a Freeze button that locked nothing would say there were. */
  $('hrPeriod').classList.toggle('hide', !(payView || view === 'vpay'));
  $('hrPayEmp').classList.toggle('hide', view !== 'cc');   // an EC line is the firm's, not a person's
  $('hrFreeze').classList.toggle('hide', !(payView || view === 'vpay'));
  $('hrSlipEmp').classList.toggle('hide', view !== 'slip');
  $('hrSlipPrint').classList.toggle('hide', view !== 'slip');
  $('hrEhStatus').classList.toggle('hide', view !== 'eh');
  $('hrSlip').classList.toggle('hide', view !== 'slip');
  if (money && !$('hrMonth').value) $('hrMonth').value = dToday().slice(0, 7);   // local month, not UTC (last month until 05:30 IST on the 1st)

  if (HR.busy) { $('hrMsg').className = 'muted'; $('hrMsg').textContent = 'Reading the production database…'; ptEmpty('hrTable', 'Loading…'); return; }
  if (HR.err) { $('hrMsg').className = 'err'; $('hrMsg').textContent = 'Could not read it: ' + HR.err; ptEmpty('hrTable', 'Nothing to show.'); $('hrKpis').innerHTML = ''; return; }

  if (view === 'cc' || view === 'ec') return renderPayout(view);
  if (view === 'vpay') return renderVpay();
  if (view === 'adv') return renderAdvance();
  if (view === 'slip') return renderSlip();

  const q = $('hrQ').value.trim().toLowerCase();
  const kpi = (name, metrics) => `<div class="kpi" style="flex-basis:100%">
    <div class="kpihead"><span class="kpiname">${esc(name)}</span>
      <span class="kpiwhen">read live${HR.at ? ' · ' + esc(HR.at) : ''}</span></div>
    <div class="metrics">${metrics}</div></div>`;
  const met = (v, l, col) => `<div class="metric"><div class="v"${col ? ` style="color:${col}"` : ''}>${v}</div><div class="l">${esc(l)}</div></div>`;

  if (view === 'emp') {
    const rows = (HR.emp || []).filter(e => !q || [e[0], e[1], e[2], e[3]].join(' ').toLowerCase().includes(q))
      .map((e, i) => ({ e, i: (HR.emp || []).indexOf(e) }));
    HR.rows = rows;
    const depts = new Set((HR.emp || []).map(e => String(e[2] || '').trim()).filter(Boolean));
    $('hrKpis').innerHTML = kpi('Employee list',
      met(nf(rows.length), 'People') + met(nf(depts.size), 'Departments')
      + met(nf(new Set((HR.emp || []).map(e => String(e[0] || '').trim()).filter(Boolean)).size), 'Employment types')
      + met(nf((HR.emp || []).filter(e => !String(e[3] || '').trim()).length), 'No phone number'));
    const head = '<thead><tr>' + ['Name', 'Employment type', 'Department', 'Phone', 'Edit']
      .map((h, i) => `<th${i === 0 ? ' class="frz"' : ''}>${h}</th>`).join('') + '</tr></thead>';
    $('hrTable').innerHTML = head + '<tbody>' + rows.map(({ e, i }) => '<tr>'
      + `<td class="frz" style="text-align:left">${esc(e[1])}</td>`
      + `<td>${esc(e[0])}</td><td>${esc(e[2])}</td>`
      + `<td style="text-align:left">${esc(e[3]) || '<span class="muted">—</span>'}</td>`
      + `<td><button class="ghost" data-hr-emp="${i}" style="padding:3px 10px;font-size:12px">Edit</button></td></tr>`).join('')
      + '</tbody>';
    $('hrMsg').className = 'muted';
    $('hrMsg').textContent = `${nf(rows.length)} of ${nf((HR.emp || []).length)} employee(s)`
      + (hrCanEmpDelete() ? '' : ' · removing an employee needs "Can add and delete employees"');
    /* an employee-list-only account may not read the pay registers this server read also needs: it would only be refused */
    if (typeof srvOn === 'function' && srvOn('payout-lists') && !hrEmpOnly()) srvRead('payout-lists', {
      key: ['emp', q, hrGen('payout-lists')], body: { view: 'emp', q }, rows: () => rows, keyOf: x => x.i, serverKeyOf: s => s.index,
      fields: [['name', x => hrTxt(x.e[1]), s => s.name], ['type', x => hrTxt(x.e[0]), s => s.type], ['department', x => hrTxt(x.e[2]), s => s.department], ['phone', x => hrTxt(x.e[3]), s => s.phone]],
      extra: out => srvFigures('tile', { people: rows.length, departments: depts.size, types: new Set((HR.emp || []).map(e => String(e[0] || '').trim()).filter(Boolean)).size,
        noPhone: (HR.emp || []).filter(e => !String(e[3] || '').trim()).length }, out.summary) });
    return;
  }

  if (view === 'rate') {
    const rows = (HR.rate || []).filter(r => !q || [r[0], r[1], r[2], r[3]].join(' ').toLowerCase().includes(q))
      .map(r => ({ r, i: (HR.rate || []).indexOf(r) }));
    HR.rows = rows;
    const vals = rows.map(({ r }) => parseFloat(r[4]) || 0);
    $('hrKpis').innerHTML = kpi('Rate list',
      met(nf(rows.length), 'Rates') + met(nf(new Set(rows.map(({ r }) => r[1]).filter(Boolean)).size), 'Subtypes')
      + met('Rs.' + (vals.length ? nf(Math.min(...vals)) : 0), 'Lowest')
      + met('Rs.' + (vals.length ? nf(Math.max(...vals)) : 0), 'Highest'));
    const head = '<thead><tr>' + ['Article type', 'Subtype', 'Size', 'Applicable for', 'Rate', 'Commission', 'Edit']
      .map((h, i) => `<th${i === 0 ? ' class="frz"' : (i === 4 ? ' class="num"' : '')}>${h}</th>`).join('') + '</tr></thead>';
    $('hrTable').innerHTML = head + '<tbody>' + rows.map(({ r, i }) => '<tr>'
      + `<td class="frz" style="text-align:left">${esc(r[0])}</td>`
      + `<td>${esc(r[1])}</td><td>${esc(r[2])}</td><td>${esc(r[3])}</td>`
      + `<td class="num" style="font-weight:700">Rs.${nf(parseFloat(r[4]) || 0)}</td>`
      + `<td>${String(r[5]) === 'NA' || !r[5] ? '<span class="muted">—</span>' : esc(r[5])}</td>`
      + `<td><button class="ghost" data-hr-rate="${i}" style="padding:3px 10px;font-size:12px">Edit</button></td></tr>`).join('')
      + '</tbody>';
    $('hrMsg').className = 'muted';
    $('hrMsg').textContent = `${nf(rows.length)} of ${nf((HR.rate || []).length)} rate(s)`;
    if (typeof srvOn === 'function' && srvOn('payout-lists')) srvRead('payout-lists', {
      key: ['rate', q, hrGen('payout-lists')], body: { view: 'rate', q }, rows: () => rows, keyOf: x => x.i, serverKeyOf: s => s.index,
      fields: [['article', x => hrTxt(x.r[0]), s => s.articleType], ['subtype', x => hrTxt(x.r[1]), s => s.subtype], ['size', x => hrTxt(x.r[2]), s => s.size],
        ['for', x => hrTxt(x.r[3]), s => s.applicableFor], ['rate', x => parseFloat(x.r[4]) || 0, s => s.rate],
        ['commission', x => (String(x.r[5]) === 'NA' || !x.r[5] ? null : String(x.r[5])), s => s.commission]],
      extra: out => srvFigures('tile', { rates: rows.length, subtypes: new Set(rows.map(({ r }) => r[1]).filter(Boolean)).size,
        lowest: vals.length ? Math.min(...vals) : 0, highest: vals.length ? Math.max(...vals) : 0 }, out.summary) });
    return;
  }

  if (view === 'prate') {
    const all = HR.prate || [];
    const sf = $('hrPrStatus').value;
    const rows = all.map((r, i) => ({ r, i }))
      .filter(({ r }) => !sf || prStatus(r) === sf)
      .filter(({ r }) => !q || [voName(r.vendor), r.vendor, r.service, prWhat(r), r.notes].join(' ').toLowerCase().includes(q));
    HR.rows = rows;
    /* Lowest and highest are what the factory PAYS, so they are read off the approved rates only —
     * a proposal of Rs.9,000 is not the highest rate in the list, it is a proposal. */
    const vals = rows.filter(({ r }) => prApproved(r)).map(({ r }) => parseFloat(r.rate) || 0);
    const unreached = rows.filter(({ r }) => prUsage(r) === 0).length;
    const waiting = all.filter(r => prStatus(r) === 'Pending').length;
    $('hrKpis').innerHTML = kpi('Vendor rate list',
      met(nf(rows.length), 'Rates') + met(nf(new Set(rows.map(({ r }) => r.vendor)).size), 'Vendors')
      + met('Rs.' + (vals.length ? nf(Math.min(...vals)) : 0), 'Lowest approved')
      + met('Rs.' + (vals.length ? nf(Math.max(...vals)) : 0), 'Highest approved')
      + (waiting ? met(nf(waiting), 'Waiting for approval', '#7f6000') : '')
      + (unreached ? met(nf(unreached), 'Matching no live line', '#7f6000') : ''));
    const beside = () => hrVendorAsk({
      key: ['prate', sf, q], body: { view: 'prate', status: sf, q }, rows: () => rows, keyOf: x => x.r._key, serverKeyOf: s => s.key,
      fields: [['vendor', x => hrTxt(voName(x.r.vendor)), s => s.vendor], ['known', x => voKnown(x.r.vendor), s => s.known], ['work', x => hrTxt(x.r.service || 'Block print'), s => s.service],
        ['what', x => prWhat(x.r), s => s.what], ['rate', x => parseFloat(x.r.rate) || 0, s => s.rate], ['unit', x => prUnit(x.r), s => s.unit],
        ['approval', x => prStatus(x.r), s => s.status], ['on live orders', x => prUsage(x.r), s => s.used], ['notes', x => hrTxt(x.r.notes), s => s.notes]],
      extra: out => srvFigures('tile', { rates: rows.length, vendors: new Set(rows.map(({ r }) => r.vendor)).size, lowest: vals.length ? Math.min(...vals) : 0,
        highest: vals.length ? Math.max(...vals) : 0, waiting, unreached }, out.summary) });

    if (!rows.length) {
      ptEmpty('hrTable', all.length ? (sf ? `No rate is ${sf.toLowerCase()}${q ? ' and matches that search' : ''}.` : 'No rate matches that search.')
        : 'No vendor rates yet. "+ New rate" adds the first one, or upload a file.');
      $('hrMsg').className = 'muted';
      $('hrMsg').textContent = all.length ? ''
        : 'Printing is priced by the metre; embroidery, cutting, stitching and filling by the piece. '
          + 'A filling rate also carries the filler and its weight, because the same quilt costs '
          + 'differently in surgical cotton and in cotton.';
      beside();
      return;
    }

    /* VENDOR NAME WISE, which is how Ravi asked for it and how a rate is argued about: one printer at
     * a time, everything they charge under their own name. */
    const byV = new Map();
    rows.forEach(x => { if (!byV.has(x.r.vendor)) byV.set(x.r.vendor, []); byV.get(x.r.vendor).push(x); });
    const vendors = [...byV.keys()].sort((a, b) => voName(a).toLowerCase().localeCompare(voName(b).toLowerCase()));
    const head = '<thead><tr>' + ['Vendor', 'Work', 'What', 'Rate', 'Unit', 'Approval', 'On live orders', 'Notes', 'Edit']
      .map((h, i) => `<th${i === 0 ? ' class="frz"' : (i === 3 || i === 6 ? ' class="num"' : '')}>${h}</th>`).join('') + '</tr></thead>';
    const body = vendors.map(vc => {
      const list = byV.get(vc).slice().sort((a, b) => (a.r.kind || '').localeCompare(b.r.kind || '')
        || prWhat(a.r).toLowerCase().localeCompare(prWhat(b.r).toLowerCase()));
      const bar = '<tr style="background:var(--hover,#f1f5f9)">'
        + `<td class="frz" style="text-align:left;font-weight:700;background:var(--hover,#f1f5f9)">${esc(voName(vc))}`
        + `${voKnown(vc) ? '' : ' <span class="pill pill-out">unknown code</span>'}</td>`
        + `<td colspan="8" class="muted" style="text-align:left">${voCatOf(vc) ? esc(voCatOf(vc)) + ' · ' : ''}${nf(list.length)} rate(s)</td></tr>`;
      return bar + list.map(({ r, i }) => {
        const used = prUsage(r);
        return '<tr>'
          + '<td class="frz"></td>'
          + `<td style="text-align:left">${esc(r.service || (r.kind === 'running' ? 'Block print' : 'Block print'))}</td>`
          + `<td style="text-align:left">${esc(prWhat(r))}</td>`
          + `<td class="num" style="font-weight:700">Rs.${nf(parseFloat(r.rate) || 0)}</td>`
          + `<td class="muted">${esc(prUnit(r))}</td>`
          + `<td>${prRateCell(r, i)}</td>`
          /* A rate nothing matches is not wrong, but it will never be reached — and there is no way
           * to tell that by looking at the number. */
          + `<td class="num"${used ? '' : ' style="color:#7f6000"'} title="${used
            ? (prApproved(r) ? 'Live order lines this rate prices.' : 'Live order lines this rate WOULD price, once it is approved. Today they are priced by nothing.')
            : 'No live order line matches this rate, so it would never be used. Check the size or the subtype.'}">`
          + `${used ? nf(used) : 'none'}</td>`
          + `<td style="text-align:left;font-size:12px" class="muted">${esc(r.notes) || ''}</td>`
          + `<td>${(prCanApprove() || prStatus(r) === 'Pending')
            ? `<button class="ghost" data-hr-prate="${i}" style="padding:3px 10px;font-size:12px">Edit</button>`
            : '<span class="muted" title="An approved rate is what the factory pays. Changing one is granted separately.">—</span>'}</td>`
          + '</tr>';
      }).join('');
    }).join('');
    $('hrTable').innerHTML = head + '<tbody>' + body + '</tbody>';
    $('hrMsg').className = 'muted';
    $('hrMsg').textContent = `${nf(rows.length)} of ${nf(all.length)} rate(s) across ${nf(vendors.length)} printer(s)`
      + (unreached ? ` · ${nf(unreached)} match no live order line` : '');
    beside();
    return;
  }

  const st = $('hrEhStatus').value;
  const rows = (HR.eh || [])
    .filter(r => !st || (r.status || 'pending') === st)
    .filter(r => !q || [r.empName, r.department, r.remarks].join(' ').toLowerCase().includes(q))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.id || '').localeCompare(String(a.id || '')));
  HR.rows = rows;
  const hrs = s => rows.filter(r => (r.status || 'pending') === s).reduce((a, r) => a + ptNum(r.hours), 0);
  $('hrKpis').innerHTML = kpi('Extra hours',
    met(nf(rows.length), 'Entries') + met(nf(rows.reduce((a, r) => a + ptNum(r.hours), 0)), 'Hours')
    + met(nf(hrs('pending')), 'Hours awaiting authorisation', '#7f6000')
    + met(nf(hrs('authorized')), 'Hours authorised', '#166534')
    + met(nf(new Set(rows.map(r => r.empName).filter(Boolean)).size), 'People'));
  const head = '<thead><tr>' + ['Date', 'Employee', 'Department', 'From', 'To', 'Hours', 'Status', 'Authorise', 'Entered by', 'Remarks', 'Edit']
    .map((h, i) => `<th${i === 0 ? ' class="frz"' : (i === 5 ? ' class="num"' : '')}>${h}</th>`).join('') + '</tr></thead>';
  $('hrTable').innerHTML = head + '<tbody>' + rows.slice(0, 600).map(r => {
    const s = r.status || 'pending';
    const pill = s === 'authorized' ? '<span class="pill pill-ok">Authorised</span>' : '<span class="pill pill-low">Pending</span>';
    return '<tr>'
      + `<td class="frz" style="text-align:left">${esc(r.date)}</td>`
      + `<td style="text-align:left">${esc(r.empName)}</td><td>${esc(r.department)}</td>`
      + `<td>${esc(r.fromTime)}</td><td>${esc(r.toTime)}</td>`
      + `<td class="num" style="font-weight:700">${esc(r.hours)}</td>`
      + `<td>${pill}</td>`
      /* The action lives where the status is, not inside an edit dialog — that is where it was, and
       * nobody found it. Frozen months say so instead of offering a button that refuses. */
      + `<td>${!ME.admin ? '<span class="muted">—</span>'
        : ehFrozen(r.date) ? '<span class="muted">frozen</span>'
        : s === 'authorized'
          ? `<button class="ghost" data-eh-auth="${esc(r.id)}" data-on="0" style="padding:3px 10px;font-size:12px">Undo</button>`
          : `<button data-eh-auth="${esc(r.id)}" data-on="1" style="padding:3px 12px;font-size:12px">Authorise</button>`}</td>`
      + `<td style="text-align:left">${esc(String(r.enteredByName || r.enteredBy || '').split('@')[0])}</td>`
      + `<td style="text-align:left;white-space:normal;max-width:200px">${esc(r.remarks) || '<span class="muted">—</span>'}</td>`
      + `<td><button class="ghost" data-hr-eh="${esc(r.id)}" style="padding:3px 10px;font-size:12px">Edit</button></td></tr>`;
  }).join('') + '</tbody>';
  $('hrMsg').className = 'muted';
  $('hrMsg').textContent = `${nf(rows.length)} of ${nf((HR.eh || []).length)} entr${(HR.eh || []).length === 1 ? 'y' : 'ies'}`
    + (rows.length > 600 ? ' · showing the first 600' : '');
  /* This list has no month, so the server is asked for all of them. */
  if (typeof srvOn === 'function' && srvOn('payout-lists')) srvRead('payout-lists', {
    key: ['eh', st, q, hrGen('payout-lists')], body: { view: 'eh', month: 'all', status: st, q }, rows: () => rows, keyOf: r => r.id, serverKeyOf: s => s.id,
    fields: [['date', r => hrTxt(r.date), s => s.date], ['name', r => hrTxt(r.empName), s => s.empName], ['department', r => hrTxt(r.department), s => s.department],
      ['from', r => hrTxt(r.fromTime), s => s.fromTime], ['to', r => hrTxt(r.toTime), s => s.toTime], ['hours', r => ptNum(r.hours), s => s.hours],
      ['status', r => String(r.status || 'pending'), s => s.status], ['frozen', r => ehFrozen(r.date), s => s.frozen], ['remarks', r => hrTxt(r.remarks), s => s.remarks]],
    extra: out => srvFigures('tile', { entries: rows.length, hours: rows.reduce((a, r) => a + ptNum(r.hours), 0), pendingHours: hrs('pending'),
      authorisedHours: hrs('authorized'), people: new Set(rows.map(r => r.empName).filter(Boolean)).size }, out.summary) });
}

/* ---- writing ---- */

const hrSaveEmp = ask => hrPutList('pt_empList', HR.emp, ask);
const hrSaveRate = ask => hrPutList('pt_rateList', HR.rate, ask);

