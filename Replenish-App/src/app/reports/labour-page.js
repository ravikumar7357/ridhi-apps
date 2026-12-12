/* ==== LABOUR PAGE · Reports & analysis → Labour (Ravi, 7 Dec 2026: "mujhe ek complete page alag chahiye") ====
 * One admin-only page: summary cards on top, five tabs (Ranking, Articles, Printers, People, Printer score), one Se–Tak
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
const LBR_TABS = [['rank', 'Ranking'], ['art', 'Articles'], ['prn', 'Printers'], ['ppl', 'People'], ['score', 'Printer score']];
const LBR_QUICK = [['week', 'This week'], ['d30', 'Last 30 days'], ['month', 'This month'], ['lastmonth', 'Last month'], ['d90', 'Last 90 days']];
/* The two tabs that are score boards (a bar each, out of 100) instead of a table. */
const LBR_BOARD_TABS = ['rank', 'score'];
const LBR = { tab: 'rank', from: '', to: '', built: false, scoreKind: 'total', scorePick: '' };
/* Printer score filter (Ravi, 9 Dec: "pehle cutting aur running ka total, phir filter"): Total first. */
const LBR_SCORE_KINDS = [['total', 'Total'], ['cut', 'Cutting'], ['running', 'Running']];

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
  const tabs = LBR_TABS.map(([key, name]) => `<button type="button" class="lbr-pill lbr-tab" data-lbr-tab="${key}">${name}</button>`).join('');
  const quick = LBR_QUICK.map(([key, name]) => `<button type="button" class="lbr-pill" data-lbr-quick="${key}">${name}</button>`).join('');
  return `<div class="card" style="padding:13px 16px">
    <div class="lbr-tools">
      <div class="lbr-fld"><label for="lbrFrom">From</label><input type="date" id="lbrFrom" value="${esc(LBR.from)}"></div>
      <div class="lbr-fld"><label for="lbrTo">To</label><input type="date" id="lbrTo" value="${esc(LBR.to)}"></div>
      <span class="lbr-range" id="lbrRange"></span>
      ${quick}
      <span style="flex:1"></span>
      <button type="button" id="lbrExport" title="Download this tab as an Excel (CSV) file">Excel download</button>
    </div>
    <div class="muted" style="margin-top:8px">Usual = median · ideal = best 25 % · figures from work entered in these dates · only admins can open this page</div>
  </div>
  <div id="lbrCards" class="lbr-figs"></div>
  <div class="lbr-tabs">${tabs}</div>
  <div class="card xlwrap" id="lbrTableCard"><table class="xl" id="${LAB_BODY}"></table></div>
  <div id="lbrBoard"></div>`;
}

/** The dates on screen as words, e.g. "10 Nov 2026 – 9 Dec 2026 · 30 days". */
function lbrRangeText() {
  const days = Math.round((lbrDayMs(LBR.to) - lbrDayMs(LBR.from)) / 86400000) + 1;
  return `${lbrDayWords(LBR.from)} – ${lbrDayWords(LBR.to)} · ${nf(days)} day${days === 1 ? '' : 's'}`;
}
const LBR_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function lbrDayWords(day) {
  const d = new Date(lbrDayMs(day));
  return `${d.getUTCDate()} ${LBR_MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** Draws the cards, the tab buttons, the dates and the open tab. Called when the page opens and whenever a read finishes. */
function lbrDraw() {
  if (!LBR.built || !$('lbrCards')) return;
  $('lbrCards').innerHTML = lbrCards();
  if ($('lbrFrom')) { $('lbrFrom').value = LBR.from; $('lbrTo').value = LBR.to; }
  if ($('lbrRange')) $('lbrRange').textContent = lbrRangeText();
  document.querySelectorAll('#paneLbr .lbr-tab').forEach(b => {
    b.classList.toggle('on', b.getAttribute('data-lbr-tab') === LBR.tab);
  });
  /* a board tab draws into #lbrBoard, a table tab into the table card; only one is on screen */
  const board = LBR_BOARD_TABS.indexOf(LBR.tab) >= 0;
  $('lbrTableCard').hidden = board; $('lbrBoard').hidden = !board;
  if (LBR.tab === 'rank') lrkRender();
  else if (LBR.tab === 'art') labRender();
  else if (LBR.tab === 'prn') labpRender();
  else if (LBR.tab === 'ppl') labpeRender();
  else lbrScoreRender();
}

/** New dates (only a full, in-order range is asked for): every tab reads again for them. */
function lbrSetRange(from, to) {
  if (!from || !to || to < from) return;
  LBR.from = from; LBR.to = to;
  [LAB, LABP, LABPE].forEach(view => { view.rows = null; view.error = ''; });
  LRK.jobs = null; LRK.error = '';
  lbrDraw();
}

function lbrCards() {
  const deliveries = LABP.rows ? labpFigures(LABP.rows) : null;
  const people = LABPE.rows ? lbrPeopleTotals(LABPE.rows) : null;
  const fig = v => (v === null || v === undefined ? '…' : nf(v));
  const card = (value, label, bad) => `<div class="lbr-fig${bad ? ' bad' : ''}"><div class="v">${value}</div><div class="l">${label}</div></div>`;
  return [
    card(LABP.rows ? nf(new Set(LABP.rows.map(r => r.printer)).size) : '…', 'Printers'),
    card(fig(deliveries && deliveries.deliveries), 'Printer deliveries'),
    card(fig(deliveries && deliveries.usual), 'Days to deliver (usual)'),
    card(fig(deliveries && deliveries.latePct), 'Late %', !!deliveries && deliveries.latePct > 50),
    card(fig(people && people.people), 'People'),
    card(fig(people && people.pieces), 'Pieces handled'),
    card(fig(people && people.rejectPct), 'Stitching + QC reject %'),
  ].join('');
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
  const out = Object.assign({ speedPts: null, onTimePts: null, available: 0, score: null, rank: null, fastest: fastestUsual || null }, entry);
  if (entry.few) return out;
  if (entry.usual !== null && fastestUsual) { out.speedPts = Math.round(LBR_SPEED_POINTS * fastestUsual / Math.max(entry.usual, 0.5) * 10) / 10; out.available += LBR_SPEED_POINTS; }
  if (entry.latePct !== null) { out.onTimePts = Math.round(LBR_ON_TIME_POINTS * (100 - entry.latePct)) / 100; out.available += LBR_ON_TIME_POINTS; }
  if (!out.available) return out;
  out.score = Math.round(((out.speedPts || 0) + (out.onTimePts || 0)) * 100 / out.available);
  return out;
}

function lbrScoreRender() {
  if (LABP.error) return lbrBoardError('printer deliveries', LABP.error, 'labpRetry');
  if (LABP.rows === null) { if (!LABP.busy) labpLoad(); return lbrBoardWait('Loading printer deliveries…'); }
  $('lbrBoard').innerHTML = lbrScoreBars(lbrScoreList(lbrScores(LABP.rows), LBR.scoreKind));
  lbrGrowBars();
}

/** The board while a read is still running. */
function lbrBoardWait(what) { $('lbrBoard').innerHTML = `<div class="card"><div class="muted">${esc(what)}</div></div>`; }

/** The board when a read failed: the reason, and Try again. Never an empty board that reads as "no work". */
function lbrBoardError(what, why, retryId) {
  $('lbrBoard').innerHTML = `<div class="card"><div class="err">Could not load ${esc(what)}: ${esc(why)}</div>
    <button type="button" id="${esc(retryId)}" style="margin-top:10px">Try again</button></div>`;
}

/** The bars start at nought and grow once they are on screen, so the board reads as a race. */
function lbrGrowBars() {
  requestAnimationFrame(() => document.querySelectorAll('#lbrBoard .lbr-track i[data-w]')
    .forEach(el => { el.style.width = el.getAttribute('data-w') + '%'; }));
}

/** The head of a score board: the 0-100 ruler over the bars. */
function lbrBoardHead(whoColumn) {
  const ruler = [0, 25, 50, 75, 100].map(v => `<span style="left:${v}%">${v}</span>`).join('');
  return `<div class="lbr-colhead"><div style="text-align:right">Rank</div><div>${esc(whoColumn)}</div>
    <div class="lbr-ruler">${ruler}</div><div style="text-align:right">Score</div></div>`;
}

/** One bar row, the same shape for a printer and for a karigar. */
function lbrBoardRow(opt) {
  const band = opt.score === null ? 'low' : opt.score >= 70 ? 'good' : opt.score >= 40 ? 'watch' : 'low';
  return `<button type="button" class="lbr-row${opt.on ? ' on' : ''}${opt.thin ? ' thin' : ''}" ${opt.pick}
    aria-label="${esc(opt.who)}, score ${opt.score === null ? 'not worked out' : opt.score}">
    <span class="lbr-rank">${opt.rank === null || opt.rank === undefined || !opt.rank ? '—' : nf(opt.rank)}</span>
    <span><span class="lbr-who">${esc(opt.who)}</span><span class="lbr-what">${esc(opt.what)}</span></span>
    <span class="lbr-track"><i class="${band}" style="width:0" data-w="${opt.score === null ? 0 : opt.score}"></i></span>
    <span class="lbr-score">${opt.score === null ? '<span class="kam">not enough data</span>' : nf(opt.score)}</span></button>`;
}

/** The three colours, said in words, under every board. */
function lbrLegend() {
  return `<div class="lbr-legend"><span><i class="lbr-dot" style="background:var(--accent)"></i>70–100 good</span>
    <span><i class="lbr-dot" style="background:var(--warn-ink)"></i>40–69 watch</span>
    <span><i class="lbr-dot" style="background:var(--bad)"></i>under 40</span></div>`;
}

/** The ring behind a score on a card. */
function lbrRing(score) {
  if (score === null) return '<div class="lbr-ring" style="background:var(--chip)"><i></i><b>—</b></div>';
  const colour = score >= 70 ? 'var(--accent)' : score >= 40 ? 'var(--warn-ink)' : 'var(--bad)';
  return `<div class="lbr-ring" style="background:conic-gradient(${colour} ${score * 3.6}deg,var(--chip) 0)"><i></i><b>${nf(score)}</b></div>`;
}
function lbrBandWord(score) {
  if (score === null) return '<span class="lbr-band low">not enough data</span>';
  const band = score >= 70 ? 'good' : score >= 40 ? 'watch' : 'low';
  return `<span class="lbr-band ${band}">${band}</span>`;
}

/** One printer per row for the chosen filter: 'total' joins cut and running, otherwise that kind only. Best first. */
function lbrScoreList(scores, kind) {
  if (kind !== 'total') return scores.filter(s => s.kind === kind);
  const totals = labpGroup(scores, 'printer').map(([printer, parts]) => lbrScoreTotal(printer, parts));
  const ranked = totals.filter(t => t.score !== null).sort((a, b) => b.score - a.score);
  ranked.forEach((t, i) => { t.rank = i + 1; });
  return ranked.concat(totals.filter(t => t.score === null));
}

/** Cut and running together, weighted by deliveries (Ravi, 9 Dec): the kind a printer does more of counts more. */
function lbrScoreTotal(printer, parts) {
  const scored = parts.filter(p => p.score !== null);
  const weight = scored.reduce((s, p) => s + p.deliveries, 0);
  const mix = field => (weight ? Math.round(scored.reduce((s, p) => s + (p[field] || 0) * p.deliveries, 0) * 10 / weight) / 10 : null);
  return { printer, kind: 'total', parts, deliveries: parts.reduce((s, p) => s + p.deliveries, 0), few: !scored.length,
    score: weight ? Math.round(mix('score')) : null, speedPts: mix('speedPts'), onTimePts: mix('onTimePts'),
    latePct: mix('latePct'), usual: null, rank: null };
}

function lbrScoreBars(list) {
  const filter = LBR_SCORE_KINDS.map(([key, name]) => `<button type="button" class="lbr-pill${key === LBR.scoreKind ? ' on' : ''}"
    data-lbr-skind="${key}">${name}</button>`).join('');
  const rows = list.length ? list.map(lbrScoreBar).join('')
    : `<div class="muted" style="padding:14px 0">No printer deliveries between ${esc(lbrDayWords(LBR.from))} and ${esc(lbrDayWords(LBR.to))}.</div>`;
  const picked = list.find(s => s.printer + '|' + s.kind === LBR.scorePick);
  const board = `<div class="card">
    <div class="lbr-bhead">${filter}${lbrLegend()}</div>
    ${lbrBoardHead('Printer')}${rows}
    <div class="lbr-note">Score out of 100 = Speed (40) + On time (30) on the 70 points measured today; Quality (30) joins when QC
      notes which printer a reject belongs to. Total = cutting and running together, weighted by deliveries. Under
      ${LBR_MIN_DELIVERIES} deliveries reads “not enough data” and is not ranked. Click a printer: the full working opens beside the board.</div>
  </div>`;
  return `<div class="lbr-folio"><span class="no">01 / Score board</span><h2>Printer score</h2>
      <span class="dates">${esc(lbrRangeText())}</span></div>
    <div class="lbr-split"><div class="lbr-boardcol">${board}</div>${picked ? lbrScoreCard(picked) : ''}</div>`;
}

function lbrScoreBar(s) {
  const key = s.printer + '|' + s.kind;
  const what = [nf(s.deliveries) + ' deliveries', s.usual !== null && s.usual !== undefined ? nf(s.usual) + ' usual days' : '',
    s.latePct !== null && s.latePct !== undefined ? nf(s.latePct) + ' % late' : ''].filter(Boolean).join(' · ');
  return lbrBoardRow({ who: s.printer, what, score: s.score, rank: s.rank, thin: s.few,
    on: LBR.scorePick === key, pick: `data-lbr-printer="${esc(key)}"` });
}

/** The card that slides in on the right when a printer's name is clicked (Ravi, 9 Dec: side card, list makes room). */
function lbrScoreCard(s) {
  const kind = s.kind === 'cut' ? 'Cutting' : s.kind === 'running' ? 'Running' : 'Cutting and running together';
  return `<aside class="lbr-side" role="dialog" aria-label="How ${esc(s.printer)} was scored">
    <div class="lbr-side-head"><div><h3>${esc(s.printer)}</h3>
      <p>${kind} · ${nf(s.deliveries)} deliveries · ${esc(lbrRangeText())}</p></div>
      <span style="flex:1"></span><button type="button" class="x" data-lbr-close aria-label="Close">✕</button></div>
    <div class="lbr-hero">${lbrRing(s.score)}<div>${lbrBandWord(s.score)}
      <div class="lbr-what" style="margin-top:6px">${s.usual === null || s.usual === undefined ? '' : nf(s.usual) + ' usual days · '}${s.latePct === null || s.latePct === undefined ? '' : nf(s.latePct) + ' % late'}</div></div></div>
    ${lbrScoreDetail(s)}</aside>`;
}

/** How the score was worked out, step by step, for one printer (one kind, or the total of both). */
function lbrScoreDetail(s) {
  const parts = s.kind === 'total' ? s.parts : [s];
  const lines = parts.map(lbrScoreKindLines).join('');
  const scored = parts.filter(p => p.score !== null);
  const total = s.kind === 'total' && scored.length > 1
    ? `<div class="lbr-blk"><h4>Cutting and running joined</h4><div class="lbr-part sum"><span class="k">Weighted by deliveries</span>
       <span class="v"><b>${nf(s.score)}</b> / 100</span></div></div>` : '';
  return lines + total;
}

function lbrScoreKindLines(p) {
  const name = p.kind === 'cut' ? 'Cutting' : p.kind === 'running' ? 'Running' : p.kind;
  const head = `<div class="lbr-blk"><h4>${esc(name)} · ${nf(p.deliveries)} deliveries</h4>`;
  if (p.few) return head + `<div class="lbr-part"><span class="k">Not enough data</span>
    <span class="v">under ${LBR_MIN_DELIVERIES} deliveries — not scored</span></div></div>`;
  const part = (label, said, value) => `<div class="lbr-part"><span class="k">${label}<br><span class="lbr-what">${said}</span></span>
    <span class="v">${value}</span></div>`;
  const speed = p.speedPts === null ? part('Speed', 'no order or delivery dates', '—')
    : part('Speed', `usually ${nf(p.usual)} days; the fastest takes ${nf(p.fastest)}`, `<b>${nf(p.speedPts)}</b> / 40`);
  const time = p.onTimePts === null ? part('On time', 'no due dates', '—')
    : part('On time', `${nf(p.latePct)} % came after the due date`, `<b>${nf(p.onTimePts)}</b> / 30`);
  return head + speed + time
    + part('Quality', 'QC does not yet note which printer a reject belongs to', 'pending')
    + `<div class="lbr-part sum"><span class="k">Score</span><span class="v"><b>${nf(p.score)}</b> / 100</span></div></div>`;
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
  return { name: 'labour-printer-score-' + LBR.scoreKind, cols: ['Rank', 'Printer', 'Kind', 'Deliveries', 'Usual days', 'Late %', 'Speed /40', 'On time /30', 'Score /100', 'Note'],
    rows: scores.map(s => [s.rank, s.printer, s.kind, s.deliveries, s.usual, s.latePct, s.speedPts, s.onTimePts, s.score, s.few ? 'not enough data' : 'quality pending']) };
}

/** Ranking needs all three reads (stitching jobs, printer deliveries, people). */
function lbrExportRanking() {
  if (!LRK.jobs || !LABP.rows || !LABPE.rows) return toast('L.M.S: the ranking is still loading — try again in a moment.');
  const file = lrkExport(lrkPeople(lrkItems(LRK.jobs, LABP.rows, LABPE.rows)));
  csvDownload(file.name + '-' + LBR.from + '-to-' + LBR.to, file.cols, file.rows);
}

/** The open tab as a download; says so when there is nothing loaded yet. */
function lbrExport() {
  if (LBR.tab === 'rank') return lbrExportRanking();
  const source = { art: [LAB, lbrExportArticles], prn: [LABP, lbrExportPrinters], ppl: [LABPE, lbrExportPeople], score: [LABP, rows => lbrExportScores(lbrScoreList(lbrScores(rows), LBR.scoreKind))] }[LBR.tab];
  if (!source[0].rows) return toast('Labour: this tab is still loading — try again in a moment.');
  const file = source[1](source[0].rows);
  csvDownload(file.name + '-' + LBR.from + '-to-' + LBR.to, file.cols, file.rows);
}

/** Printer score: the Total / Cutting / Running filter, or a name opening how it was scored. */
function lbrScoreClick(e) {
  if (e.target.closest('#labpRetry')) { LABP.error = ''; LABP.rows = null; return lbrScoreRender(); }
  const kind = e.target.closest('[data-lbr-skind]'), name = e.target.closest('[data-lbr-printer]');
  if (kind) { LBR.scoreKind = kind.getAttribute('data-lbr-skind'); LBR.scorePick = ''; return lbrScoreRender(); }
  if (e.target.closest('[data-lbr-close]')) { LBR.scorePick = ''; return lbrScoreRender(); }
  if (!name) return;
  const key = name.getAttribute('data-lbr-printer');
  LBR.scorePick = LBR.scorePick === key ? '' : key;
  lbrScoreRender();
}

/* ---- Clicks on the page: one listener, the page's own buttons first, then the open tab's rows ---- */
$('paneLbr').addEventListener('click', e => {
  const tab = e.target.closest('[data-lbr-tab]'), quick = e.target.closest('[data-lbr-quick]');
  if (tab) { LBR.tab = tab.getAttribute('data-lbr-tab'); return lbrDraw(); }
  if (quick) { const r = lbrQuickRange(quick.getAttribute('data-lbr-quick'), lbrToday()); return lbrSetRange(r.from, r.to); }
  if (e.target.closest('#lbrExport')) return lbrExport();
  if (LBR.tab === 'score') return lbrScoreClick(e);
  if (LBR.tab === 'rank') lrkClick(e);
  else if (LBR.tab === 'art') labClick(e);
  else if (LBR.tab === 'prn') labpClick(e);
  else if (LBR.tab === 'ppl') labpeClick(e);
});
$('paneLbr').addEventListener('change', e => {
  if (e.target && (e.target.id === 'lbrFrom' || e.target.id === 'lbrTo')) lbrSetRange($('lbrFrom').value, $('lbrTo').value);
});
