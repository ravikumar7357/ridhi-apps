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
const LBR_TABS = [['rank', 'Everybody'], ['score', 'Printers']];
const LBR_QUICK = [['week', 'This week'], ['d30', 'Last 30 days'], ['month', 'This month'], ['lastmonth', 'Last month'], ['d90', 'Last 90 days']];
/* The two tabs that are score boards (a bar each, out of 100) instead of a table. */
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
  if (LBR.tab === 'rank') lrkRender(); else lbrScoreRender();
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
  const medal = opt.rank && opt.rank <= 3 ? ' m' + opt.rank : '';
  const print = opt.print ? `<span class="lbr-wm" style="background-image:url(${esc(lbrPrintOf(opt.print.colour))})"></span>
    <span class="lbr-wmcap">${esc(opt.print.name)}</span>` : '';
  return `<button type="button" class="lbr-row${opt.on ? ' on' : ''}${opt.thin ? ' thin' : ''}" ${opt.pick}
    aria-label="${esc(opt.who)}, score ${opt.score === null ? 'not worked out' : opt.score}">
    ${print}
    <span class="lbr-rank${medal}">${opt.rank ? nf(opt.rank) : '—'}</span>
    <span class="lbr-nam"><span class="lbr-who">${esc(opt.who)}</span><span class="lbr-what">${esc(opt.what)}</span></span>
    <span class="lbr-wrap"><span class="lbr-track"><i class="${band}" style="width:0" data-w="${opt.score === null ? 0 : opt.score}"></i></span></span>
    <span class="lbr-score">${opt.score === null ? '<span class="kam">not enough data</span>' : nf(opt.score)}</span></button>`;
}

/* ---- The print behind each printer's bar ----
 * Ravi, 12 Dec 2026: the board should show the print itself, not just a bar. The picture is our own
 * shop photo for that colour; a colour with no photo simply shows no picture (never a broken image).
 * Nothing is fetched unless a row is on screen, and a photo that fails to load leaves the row as it is.
 */
const LBR_SHOP = { a: 'https://cdn.shopify.com/s/files/1/0597/0804/7519/files/',
         b:'https://cdn.shopify.com/s/files/1/0659/8505/2833/files/'};
const LBR_PRINTS = {'Autumn Vine':LBR_SHOP.a + '2_1_3d886453-6295-48d8-86d3-80ad9649a005.jpg?v=1762842242',
  'Oak Brown':LBR_SHOP.b + '1_1_991ad6d5-7bac-4b94-a2b1-f6a572533e49.jpg?v=1784477273',
  'Harvest Bloom':LBR_SHOP.a + '4_1_4e4c1e74-5c73-493a-a959-60f15cedce1e.jpg?v=1749442309',
  'Bubblegum Pink':LBR_SHOP.b + '1_5ad723bc-0a68-4fd6-b245-d5b311c01b0f.jpg?v=1786087059',
  'Apatite Blue':LBR_SHOP.a + '7_1_8ebc16e5-50f8-4999-9231-024e13385514.jpg?v=1749437998',
  'Indigo Blue':LBR_SHOP.a + '5_1_33f5e33e-3be7-45cb-a99b-7e7bcc5880b7.jpg?v=1749440051',
  'Blush Pink Pomegranate':LBR_SHOP.b + '8_1_f4eb2cbb-49a4-40f0-bf8b-a68bf289b791.jpg?v=1784479891',
  'Yellow Citrine':LBR_SHOP.a + '9_1_bc75a065-bc05-4389-bb09-5f245202dbcf.jpg?v=1749439875',
  'Agate Green':LBR_SHOP.a + '4_1_411510f5-2bdd-4c22-8fea-5482836b39c0.jpg?v=1749440874',
  'Emerald Green':LBR_SHOP.a + '6_1_7835233b-a002-460c-a2d5-a64dc16cd056.jpg?v=1749440371',
  'Coral Pink':LBR_SHOP.a + '1_1_c40e212a-6e8f-444f-83fd-89aa65febc65.jpg?v=1749441000',
  'Pink Sapphire':LBR_SHOP.a + '3_1_f474f2e1-71a1-45ae-83bc-0c289f9bbc09.jpg?v=1749440217',
  'Pink Tourmaline':LBR_SHOP.a + '2_1_c81501d8-7828-42e6-8878-ac7eec4996f5.jpg?v=1749441528',
  'Poppy Pink':LBR_SHOP.a + '10_1_5036db64-0dd0-4956-a280-e5124163bd79.jpg?v=1749441341',
  'Olive Green':LBR_SHOP.a + '3_1_d5c33dda-1551-46ed-8c0a-9e345afb74d2.jpg?v=1749441632',
  'Labra Gray':LBR_SHOP.a + '5_1_525c5eb3-1ab3-4a5a-a8e6-67277e339da0.jpg?v=1749441719',
  'Fall Green':LBR_SHOP.a + '1_1_2e874158-bcc3-4c14-b6ca-cc067ef93ba0.jpg?v=1749442440',
  'Meadow Vine':LBR_SHOP.a + '12_1.jpg?v=1762843420',
  'Ocean Vine':LBR_SHOP.a + '3_1_aca5ac14-4bd0-4259-9083-8772172f74f4.jpg?v=1762843789',
  'Olive Bloom':LBR_SHOP.a + '7_1_046dd852-bacd-428c-b720-e8020bbc2bcf.jpg?v=1762843765',
  'Azure Regal':LBR_SHOP.a + '8_1_258ed9ef-949c-415a-8229-4bd9dbc64673.jpg?v=1762842406',
  'Sandstone Regal':LBR_SHOP.a + '10_1_1c023d2e-6b8f-4de1-af91-128ed1bcd223.jpg?v=1762844233',
  'Mocha Regal':LBR_SHOP.a + '6_1_2d82f0ba-9de0-4617-bc56-b21f9851320a.jpg?v=1789457875',
  'Five Call Golden':LBR_SHOP.b + 'YASH_70.jpg?v=1784481578',
  'Green Jal':LBR_SHOP.b + 'YASH_72.jpg?v=1784481583',
  'Royal Blue':LBR_SHOP.b + 'YASH_76.jpg?v=1784481597',
  'Saffron Yellow':LBR_SHOP.b + 'YASH_52.jpg?v=1784480881',
  'Cerulean Blue':LBR_SHOP.b + 'YASH_51.jpg?v=1782478199',
  'Hunter Green':LBR_SHOP.b + 'YASH_71.jpg?v=1784481580',
  'Turquoise':LBR_SHOP.b + 'YASH_89.jpg?v=1784481797',
  'Taupe':LBR_SHOP.b + '2_1_c105eab1-fdd8-41b0-a546-9380509bfd85.jpg?v=1784479569',
  'Strawberry Pink':LBR_SHOP.b + '7_1_bfdd52c2-994b-4d0b-b676-97806da9fb59.jpg?v=1784479836',
  'Ruby Red Stripe':LBR_SHOP.b + '2_1_f4a2e2bd-b04f-441c-a553-0cc9e703e114.jpg?v=1784479718',
  'Brown Meadow Vine':LBR_SHOP.b + '2_1_0318a1b4-e4ce-49fb-b841-b533fdbada0d.jpg?v=1784480582',
  'Blue Lattice Bloom':LBR_SHOP.b + '1_1_4e4ac5ac-add8-4fe2-a668-908fdb7aaf8f.jpg?v=1784479779',
  'Dark Blue':LBR_SHOP.b + 'YASH_68.jpg?v=1784481574',
  'Dark Salmon Pink':LBR_SHOP.b + 'DarkSalmonPink_12.png?v=1774246832',
  'Harbor Blue':LBR_SHOP.b + '8_1_d1e8fd55-fcb1-4f27-8dfe-5b3f811bbde4.jpg?v=1786956930',
  'Columbia Blue':LBR_SHOP.b + 'YASH_53.jpg?v=1784480961',
  'Jade Green':'https://cottonprintclub.com/cdn/shop/files/JadeGreenStripe_hero_1st_1x1_edaaa99e-5d67-4724-aaba-f502179c5f0c.png?format=webp&v=1788800921&width=1200',
  'Asparagus Green':LBR_SHOP.b + '6_1_3aca9922-e235-4d31-b1c4-bdf6ea8b73d2.jpg?v=1786956365',
  'Red Garnet':LBR_SHOP.b + 'marmaladeredbeauty.png?v=1774250581',
  'Indigo Floral':LBR_SHOP.a + '5_1_33f5e33e-3be7-45cb-a99b-7e7bcc5880b7.jpg?v=1749440051',
  'Light Steel Blue':LBR_SHOP.b + 'sprucecarolinablue_e62e145d-edf1-49c2-af64-95d7bc6fab85.png?v=1774249621',
  'Mughal Buta Blue':LBR_SHOP.b + 'YASH_74.jpg?v=1784481590'};

/** The picture for a colour, or '' when we have no photo of it. */
function lbrPrintOf(colour) { return LBR_PRINTS[String(colour || '').trim()] || ''; }

/** The print a printer runs best: of the fabric + colour it delivers often, the one least late.
 *  Under LBR_MIN_DELIVERIES deliveries anywhere, the one it made most pieces of. */
function lbrBestPrint(rows) {
  const by = new Map();
  rows.forEach(r => {
    const name = 'Best print \u00b7 ' + [r.fabric, r.colour].filter(Boolean).join(' \u00b7 ');
    if (!by.has(name)) by.set(name, { name, colour: r.colour, n: 0, qty: 0, late: 0 });
    const a = by.get(name);
    a.n++; a.qty += (r.delivered || 0);
    if (r.due && r.deliveredOn && r.deliveredOn > r.due) a.late++;
  });
  const all = [...by.values()].filter(a => lbrPrintOf(a.colour));
  if (!all.length) return null;
  const often = all.filter(a => a.n >= LBR_MIN_DELIVERIES);
  return (often.length ? often.sort((a, b) => a.late / a.n - b.late / b.n || b.qty - a.qty)
                       : all.sort((a, b) => b.qty - a.qty))[0];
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
    print: lbrBestPrint(LABP.rows.filter(r => r.printer === s.printer)),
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
  if (!LABP.rows) return toast('Labour: the printer score is still loading — try again in a moment.');
  const file = lbrExportScores(lbrScoreList(lbrScores(LABP.rows), LBR.scoreKind));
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
  if (LBR.tab === 'rank') lrkClick(e); else lbrScoreClick(e);
});
$('paneLbr').addEventListener('change', e => {
  if (e.target && (e.target.id === 'lbrFrom' || e.target.id === 'lbrTo')) lbrSetRange($('lbrFrom').value, $('lbrTo').value);
});
