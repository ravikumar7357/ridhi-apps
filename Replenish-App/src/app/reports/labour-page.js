/* ==== LABOUR PAGE · Reports & analysis → Labour (Ravi, 7 Dec 2026: "mujhe ek complete page alag chahiye") ====
 * One admin-only page: summary cards on top, four tabs (Articles, Printers, People, Printer score), one Se–Tak
 * date range for all of them, an Excel (CSV) download per tab. The tabs themselves live in labour-time.js (Articles),
 * labour-printers.js, labour-people.js; this file is the page around them, the printer score and the downloads.
 * The figures come from three database doors that only an admin may open (supabase/labour_making_time.sql);
 * hiding the tab is only the front door. Rules behind every figure: docs/labour/PLAN.md.
 *
 * PRINTER SCORE (out of 100), cut and running printers ranked separately:
 *   Speed   40 = 40 × (fastest printer's usual days to deliver ÷ this printer's usual days), same kind.
 *   On time 30 = 30 × (100 − late %) ÷ 100.
 *   Quality 30 = not counted yet: QC does not yet note which printer a reject belongs to. Until it does, the score is
 *               worked out on the 70 points that exist and shown out of 100, with the quality part marked pending.
 *   Fewer than LBR_MIN_DELIVERIES deliveries: "data kam", listed without a rank.
 * Errors: a failed read shows its reason and Try again in the table (see the tabs); the page never shows an empty
 * table that looks like "no work done".
 */
const LBR_MIN_DELIVERIES = 5;     // fewer deliveries than this: the printer's score is "data kam"
const LBR_SPEED_POINTS = 40;
const LBR_ON_TIME_POINTS = 30;
const LBR_DEFAULT_DAYS = 30;
const LBR_TABS = [['art', 'Articles'], ['prn', 'Printers'], ['ppl', 'People'], ['score', 'Printer score']];
const LBR_QUICK = [['week', 'Is hafte'], ['d30', 'Pichle 30 din'], ['month', 'Is mahine'], ['lastmonth', 'Pichle mahine'], ['d90', 'Pichle 90 din']];
const LBR = { tab: 'art', from: '', to: '', built: false };

/** The Labour tab was opened: first time builds the page and asks for the last 30 days; later opens just show it. */
function lbrOpen() {
  if (!LBR.built) {
    const range = lbrQuickRange('d30', lbrToday());
    LBR.from = range.from; LBR.to = range.to;
    $('paneLbr').innerHTML = lbrShell();
    LBR.built = true;
  }
  lbrDraw();
}

/** Today's business date, India time (YYYY-MM-DD). */
function lbrToday() { return new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10); }

function lbrDayMs(day) { return Date.parse(day + 'T00:00:00Z'); }
function lbrDayText(ms) { return new Date(ms).toISOString().slice(0, 10); }

/** The Se–Tak dates a quick button stands for, worked from today's date. */
function lbrQuickRange(kind, today) {
  const t = lbrDayMs(today), dayMs = 86400000, d = new Date(t);
  const monthStart = lbrDayText(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
  if (kind === 'week') return { from: lbrDayText(t - ((d.getUTCDay() + 6) % 7) * dayMs), to: today };
  if (kind === 'month') return { from: monthStart, to: today };
  if (kind === 'lastmonth') return { from: lbrDayText(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)), to: lbrDayText(lbrDayMs(monthStart) - dayMs) };
  const days = kind === 'd90' ? 90 : LBR_DEFAULT_DAYS;
  return { from: lbrDayText(t - (days - 1) * dayMs), to: today };
}

function lbrShell() {
  const tabs = LBR_TABS.map(([key, name]) => `<button type="button" class="ghost lbr-tab" data-lbr-tab="${key}">${name}</button>`).join(' ');
  const quick = LBR_QUICK.map(([key, name]) => `<button type="button" class="ghost" data-lbr-quick="${key}">${name}</button>`).join(' ');
  return `<div class="card" style="padding:12px 14px">
    <div class="toolbar" style="flex-wrap:wrap;gap:8px;align-items:flex-end">
      <label>Se <input type="date" id="lbrFrom" value="${esc(LBR.from)}"></label>
      <label>Tak <input type="date" id="lbrTo" value="${esc(LBR.to)}"></label>
      ${quick}
      <span style="flex:1"></span>
      <button type="button" id="lbrExport" title="Download this tab as an Excel (CSV) file">Excel download</button>
    </div>
    <div class="muted" style="margin-top:6px">Usual = median · ideal = best 25 % · figures from work entered in these dates · only admins can open this page</div>
  </div>
  <div id="lbrCards" class="kpis" style="margin-top:10px"></div>
  <div class="toolbar" style="margin-top:10px;gap:6px">${tabs}</div>
  <div class="card xlwrap" style="margin-top:12px"><table class="xl" id="${LAB_BODY}"></table></div>`;
}

/** Draws the cards, the tab buttons, the dates and the open tab. Called when the page opens and whenever a read finishes. */
function lbrDraw() {
  if (!LBR.built || !$('lbrCards')) return;
  $('lbrCards').innerHTML = lbrCards();
  if ($('lbrFrom')) { $('lbrFrom').value = LBR.from; $('lbrTo').value = LBR.to; }
  document.querySelectorAll('#paneLbr .lbr-tab').forEach(b => {
    const on = b.getAttribute('data-lbr-tab') === LBR.tab;
    b.classList.toggle('on', on); b.style.fontWeight = on ? '700' : '400';
  });
  if (LBR.tab === 'art') labRender();
  else if (LBR.tab === 'prn') labpRender();
  else if (LBR.tab === 'ppl') labpeRender();
  else lbrScoreRender();
}

/** New dates (only a full, in-order range is asked for): every tab reads again for them. */
function lbrSetRange(from, to) {
  if (!from || !to || to < from) return;
  LBR.from = from; LBR.to = to;
  [LAB, LABP, LABPE].forEach(view => { view.rows = null; view.error = ''; });
  lbrDraw();
}

function lbrCards() {
  const deliveries = LABP.rows ? labpFigures(LABP.rows) : null;
  const people = LABPE.rows ? lbrPeopleTotals(LABPE.rows) : null;
  const fig = v => (v === null || v === undefined ? '…' : nf(v));
  const card = (value, label, bad) => `<div class="metric"><div class="v"${bad ? ' style="color:var(--bad)"' : ''}>${value}</div><div class="l">${label}</div></div>`;
  return `<div class="kpi" style="flex-basis:100%"><div class="metrics">
    ${card(LABP.rows ? nf(new Set(LABP.rows.map(r => r.printer)).size) : '…', 'Printers')}
    ${card(fig(deliveries && deliveries.deliveries), 'Printer deliveries')}
    ${card(fig(deliveries && deliveries.usual), 'Days to deliver (usual)')}
    ${card(fig(deliveries && deliveries.latePct), 'Late %', deliveries && deliveries.latePct > 50)}
    ${card(fig(people && people.people), 'People')}
    ${card(fig(people && people.pieces), 'Pieces handled')}
    ${card(fig(people && people.rejectPct), 'Stitching + QC reject %')}
  </div></div>`;
}

function lbrPeopleTotals(rows) {
  const work = rows.filter(r => r.dept === 'Stitching' || r.dept === 'QC');
  const pieces = work.reduce((s, r) => s + r.pieces, 0), rejected = work.reduce((s, r) => s + r.rejected, 0);
  const base = pieces + work.filter(r => r.dept === 'Stitching').reduce((s, r) => s + r.rejected, 0);
  return { people: new Set(rows.map(r => r.dept + '|' + r.person)).size, pieces: Math.round(rows.reduce((s, r) => s + r.pieces, 0)),
    rejectPct: base ? Math.round(rejected * 1000 / base) / 10 : null };
}

/* ---- Printer score ---- */

/** One score row per printer and kind (cut / running), from the printer delivery rows. Ranked inside each kind. */
function lbrScores(rows) {
  const entries = [];
  labpGroup(rows, 'printer').forEach(([printer, list]) => labpGroup(list, 'kind').forEach(([kind, own]) => {
    const f = labpFigures(own);
    entries.push({ printer, kind, deliveries: f.deliveries, usual: f.usual, latePct: f.latePct, few: f.deliveries < LBR_MIN_DELIVERIES });
  }));
  const fastest = {};
  entries.filter(e => !e.few && e.usual !== null).forEach(e => {
    fastest[e.kind] = Math.min(fastest[e.kind] === undefined ? Infinity : fastest[e.kind], Math.max(e.usual, 0.5));
  });
  const scored = entries.map(e => lbrScoreOne(e, fastest[e.kind]));
  const kinds = [...new Set(scored.map(e => e.kind))];
  return kinds.flatMap(kind => {
    const ranked = scored.filter(e => e.kind === kind && e.score !== null).sort((a, b) => b.score - a.score);
    ranked.forEach((e, i) => { e.rank = i + 1; });
    return ranked.concat(scored.filter(e => e.kind === kind && e.score === null));
  });
}

/** Points for one printer. The score is out of 100 on the points that can be measured (quality is pending). */
function lbrScoreOne(entry, fastestUsual) {
  const out = Object.assign({ speedPts: null, onTimePts: null, available: 0, score: null, rank: null }, entry);
  if (entry.few) return out;
  if (entry.usual !== null && fastestUsual) { out.speedPts = Math.round(LBR_SPEED_POINTS * fastestUsual / Math.max(entry.usual, 0.5) * 10) / 10; out.available += LBR_SPEED_POINTS; }
  if (entry.latePct !== null) { out.onTimePts = Math.round(LBR_ON_TIME_POINTS * (100 - entry.latePct)) / 100; out.available += LBR_ON_TIME_POINTS; }
  if (!out.available) return out;
  out.score = Math.round(((out.speedPts || 0) + (out.onTimePts || 0)) * 100 / out.available);
  return out;
}

function lbrScoreRender() {
  if (LABP.busy) return ptEmpty(LAB_BODY, 'Loading printer deliveries…');
  if (LABP.error) return labpShowError();
  if (LABP.rows === null) { labpLoad(); return ptEmpty(LAB_BODY, 'Loading printer deliveries…'); }
  $(LAB_BODY).innerHTML = lbrScoreTable(lbrScores(LABP.rows));
}

function lbrScoreTable(scores) {
  const head = '<thead><tr>' + ['Rank', 'Printer', 'Kind', 'Deliveries', 'Usual days', 'Late %', 'Speed /40', 'On time /30', 'Quality /30', 'Score /100']
    .map((h, i) => `<th${i === 1 || i === 2 ? '' : ' class="num"'}>${h}</th>`).join('') + '</tr></thead><tbody>';
  if (!scores.length) return head + `<tr><td colspan="10" class="muted">No printer deliveries between ${esc(LBR.from)} and ${esc(LBR.to)}.</td></tr></tbody>`;
  const fig = v => (v === null ? '—' : nf(v));
  return head + scores.map(s => `<tr${s.few ? ' style="opacity:.55"' : ''}>
    <td class="num">${s.rank === null ? '' : s.rank}</td><td style="font-weight:700">${esc(s.printer)}</td><td>${esc(s.kind)}</td>
    <td class="num">${nf(s.deliveries)}</td><td class="num">${fig(s.usual)}</td>
    <td class="num"${s.latePct > 50 ? ' style="color:var(--bad)"' : ''}>${fig(s.latePct)}</td>
    ${s.few ? `<td colspan="3" class="muted">data kam (under ${LBR_MIN_DELIVERIES} deliveries)</td><td></td>`
      : `<td class="num">${fig(s.speedPts)}</td><td class="num">${fig(s.onTimePts)}</td><td class="muted num">pending</td>
         <td class="num" style="font-weight:700">${fig(s.score)}</td>`}</tr>`).join('')
    + `<tr><td colspan="10" class="muted" style="padding-top:12px">Score is worked out on the 70 points that can be measured today and shown out of 100.
      Quality (30) joins when QC notes which printer a reject belongs to. Cut and running are ranked separately.</td></tr></tbody>`;
}

/* ---- Excel (CSV) downloads: one list of columns and rows per tab ---- */

function lbrExportArticles(rows) {
  return { name: 'labour-articles', cols: ['Product', 'Colour', 'Stage', 'Pieces', 'Days', 'Usual', 'Ideal', 'Unit', 'Reject / waste %'],
    rows: rows.map(r => [r.product, r.colour, r.stage, r.pieces, r.days, r.median, r.ideal, r.unit, r.rejectPct]) };
}

function lbrExportPrinters(rows) {
  const groups = new Map();
  rows.forEach(r => { const k = [r.printer, r.kind, r.fabric, r.colour].join('\u0001'); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); });
  return { name: 'labour-printers', cols: ['Printer', 'Running / cut', 'Fabric', 'Colour', 'Deliveries', 'Qty (pcs or m)', 'Days to deliver (usual)', 'Ideal', 'Late %', 'Taken in %', 'Days to take in'],
    rows: [...groups].map(([k, list]) => { const f = labpFigures(list); return k.split('\u0001').concat([f.deliveries, Math.round(f.qty), f.usual, f.ideal, f.latePct, f.takenPct, f.daysToTake]); }) };
}

function lbrExportPeople(rows) {
  const groups = new Map();
  rows.forEach(r => { const k = [r.dept, r.person, r.product, r.colour].join('\u0001'); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); });
  return { name: 'labour-people', cols: ['Department', 'Person', 'Product', 'Colour', 'Days', 'Pieces', 'Pieces/day', 'Best/day', 'Min/piece', 'Ideal min', 'Reject %', 'Waste'],
    rows: [...groups].map(([k, list]) => { const f = labpeFigures(list); return k.split('\u0001').concat([f.days, Math.round(f.pieces), f.usualPerDay, f.bestPerDay, f.minUsual, f.minIdeal, f.rejectPct, f.waste]); }) };
}

function lbrExportScores(scores) {
  return { name: 'labour-printer-score', cols: ['Rank', 'Printer', 'Kind', 'Deliveries', 'Usual days', 'Late %', 'Speed /40', 'On time /30', 'Score /100', 'Note'],
    rows: scores.map(s => [s.rank, s.printer, s.kind, s.deliveries, s.usual, s.latePct, s.speedPts, s.onTimePts, s.score, s.few ? 'data kam' : 'quality pending']) };
}

/** The open tab as a download; says so when there is nothing loaded yet. */
function lbrExport() {
  const source = { art: [LAB, lbrExportArticles], prn: [LABP, lbrExportPrinters], ppl: [LABPE, lbrExportPeople], score: [LABP, rows => lbrExportScores(lbrScores(rows))] }[LBR.tab];
  if (!source[0].rows) return toast('Labour: this tab is still loading — try again in a moment.');
  const file = source[1](source[0].rows);
  csvDownload(file.name + '-' + LBR.from + '-to-' + LBR.to, file.cols, file.rows);
}

/* ---- Clicks on the page: one listener, the page's own buttons first, then the open tab's rows ---- */
$('paneLbr').addEventListener('click', e => {
  const tab = e.target.closest('[data-lbr-tab]'), quick = e.target.closest('[data-lbr-quick]');
  if (tab) { LBR.tab = tab.getAttribute('data-lbr-tab'); return lbrDraw(); }
  if (quick) { const r = lbrQuickRange(quick.getAttribute('data-lbr-quick'), lbrToday()); return lbrSetRange(r.from, r.to); }
  if (e.target.closest('#lbrExport')) return lbrExport();
  if (LBR.tab === 'art') labClick(e);
  else if (LBR.tab === 'prn') labpClick(e);
  else if (LBR.tab === 'ppl') labpeClick(e);
});
$('paneLbr').addEventListener('change', e => {
  if (e.target && (e.target.id === 'lbrFrom' || e.target.id === 'lbrTo')) lbrSetRange($('lbrFrom').value, $('lbrTo').value);
});
