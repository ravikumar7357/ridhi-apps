/* ==== L.M.S · RANKING · every person against the ideal for their own work (Ravi, 8 Dec 2026) ====
 * Asked: "Person A makes a Yellow Citrine lampshade in 5 days, Person B an Asparagus Green tablecloth in 6 — check each
 * against the ideal for that article + colour, say A is 50 % and B is 70 %, and compare them with every other angle too."
 *
 * For each department, person, article and colour (a "group"), four parts are measured against the IDEAL for the same
 * department + article + colour, taken from everybody's work in the chosen dates:
 *   Speed    40  stitching: working hours per piece (issue → last hand-in, 9 am–6 pm India time, Sundays off);
 *                printers: days from order to delivery; cutting and QC: pieces per day.   Ideal = best 25 %.
 *   Quality  30  stitching: reject % (good pieces ÷ the ideal's good pieces).
 *   Quantity 20  stitching: pieces per working day; printers: quantity per delivery day.   Ideal = best 25 % of people.
 *   Time     10  printers: deliveries on or before the due date.                           Ideal = 100 %.
 * Each part is 0–100 % of its ideal (never above 100). A part a department does not have is left out and the rest is
 * scaled back to 100 — the screen says which parts counted. Under LRK_MIN_PEERS pieces of work for the article + colour,
 * the ideal comes from the whole article ("article ideal"); under that too, the group is "data kam" and not scored.
 * A person's % is their groups' %, weighted by pieces. Not measured yet: printer quality (QC does not note the printer),
 * cutting waste (the cut list does not carry fabric used per person), QC quality.
 * Errors: as the other tabs — a failed read shows its reason and Try again (reports/labour-time.js).
 */
const LRK_WEIGHTS = { speed: 40, quality: 30, quantity: 20, time: 10 };
const LRK_PART_NAMES = { speed: 'Speed', quality: 'Quality', quantity: 'Quantity', time: 'Time' };
const LRK_MIN_PEERS = 5;           // fewer pieces of work than this for an article + colour: use the article's ideal
const LRK_BEST_SHARE = 0.25;       // the ideal is the best 25 %
const LRK_DAY_OPENS = 9;           // working hours, India time (Ravi, 8 Dec: 9 am – 6 pm, Sunday off)
const LRK_DAY_CLOSES = 18;
const LRK_IST_MS = 5.5 * 3600000;
const LRK_DAY_MS = 86400000;
const LRK_HOUR_MS = 3600000;
const LRK = { jobs: null, busy: false, error: '', pick: '' };   // pick = the person whose working is open beside the board

function lrkRender() {
  const failed = [LRK, LABP, LABPE].find(view => view.error);
  if (failed) return lrkShowError(failed.error);
  if (LRK.jobs === null && !LRK.busy) lrkLoad();
  if (LABP.rows === null && !LABP.busy) labpLoad();
  if (LABPE.rows === null && !LABPE.busy) labpeLoad();
  if (LRK.jobs === null || LABP.rows === null || LABPE.rows === null) return lbrBoardWait('Loading everybody\'s work…');
  $('lbrBoard').innerHTML = lrkBoard(lrkPeople(lrkItems(LRK.jobs, LABP.rows, LABPE.rows)));
  lbrGrowBars();
}

async function lrkLoad() {
  LRK.busy = true; LRK.error = '';
  const asked = labRangeKey();
  try { const jobs = lrkCleanJobs(await labAsk('labour_stitch_jobs', labRange())); if (asked === labRangeKey()) LRK.jobs = jobs; }
  catch (e) { LRK.error = String((e && e.message) || e); console.warn('L.M.S ranking: could not load stitching jobs', e); }
  LRK.busy = false;
  lbrDraw();
}

function lrkCleanJobs(list) {
  return (Array.isArray(list) ? list : []).map(r => ({
    person: String(r.person || 'Not set'), product: String(r.product || 'Not set'), colour: String(r.colour || 'Not set'),
    started: Date.parse(r.started), finished: Date.parse(r.finished), pieces: +r.pieces || 0, rejected: +r.rejected || 0,
  })).filter(j => j.pieces > 0 && j.finished >= j.started);
}

/** Working hours between two moments: 9 am – 6 pm India time, Monday to Saturday. */
function lrkWorkHours(startMs, endMs) {
  if (!(endMs > startMs)) return 0;
  let worked = 0;
  for (let day = Math.floor((startMs + LRK_IST_MS) / LRK_DAY_MS); day <= Math.floor((endMs + LRK_IST_MS) / LRK_DAY_MS); day++) {
    if (new Date(day * LRK_DAY_MS).getUTCDay() === 0) continue;
    const opens = day * LRK_DAY_MS - LRK_IST_MS + LRK_DAY_OPENS * LRK_HOUR_MS;
    const closes = day * LRK_DAY_MS - LRK_IST_MS + LRK_DAY_CLOSES * LRK_HOUR_MS;
    worked += Math.max(0, Math.min(endMs, closes) - Math.max(startMs, opens));
  }
  return worked / LRK_HOUR_MS;
}

function lrkIndiaDay(ms) { return new Date(ms + LRK_IST_MS).toISOString().slice(0, 10); }

/* ---- One "item" = one piece of measured work: a stitching job, a printer delivery, a cutting or QC day ---- */

function lrkItems(jobs, deliveries, peopleRows) {
  const stitch = jobs.map(j => ({ dept: 'Stitching', person: j.person, product: j.product, colour: j.colour, pieces: j.pieces,
    rejected: j.rejected, day: lrkIndiaDay(j.finished), workHours: lrkWorkHours(j.started, j.finished),
    clockHours: (j.finished - j.started) / LRK_HOUR_MS }));
  const printed = deliveries.map(d => ({ dept: 'Printing', person: d.printer, product: d.product + ' · ' + d.kind, colour: d.colour,
    pieces: d.delivered, day: d.deliveredOn, days: labpDays(d.orderDate, d.deliveredOn), due: d.due }));
  const daily = peopleRows.filter(r => (r.dept === 'Cutting' || r.dept === 'QC') && r.pieces > 0)
    .map(r => ({ dept: r.dept, person: r.person, product: r.product, colour: r.colour, pieces: r.pieces, day: r.day }));
  return stitch.concat(printed, daily);
}

/** What each department's speed figure is, and whether lower or higher is better. */
const LRK_SPEED = {
  Stitching: { unit: 'working hrs/piece', lowerIsBetter: true, ofItem: i => (i.workHours > 0 ? i.workHours / i.pieces : null),
    ofGroup: list => lrkRatio(lrkSum(list.filter(i => i.workHours > 0), 'workHours'), lrkSum(list.filter(i => i.workHours > 0), 'pieces')) },
  Printing: { unit: 'days order → delivery', lowerIsBetter: true, ofItem: i => i.days, ofGroup: list => labpPct(list.map(i => i.days), 0.5) },
  Cutting: { unit: 'pieces/day', lowerIsBetter: false, ofItem: i => i.pieces, ofGroup: list => labpPct(lrkDayTotals(list), 0.5) },
  QC: { unit: 'pieces checked/day', lowerIsBetter: false, ofItem: i => i.pieces, ofGroup: list => labpPct(lrkDayTotals(list), 0.5) },
};

function lrkSum(list, field) { return list.reduce((s, i) => s + (i[field] || 0), 0); }
function lrkRatio(a, b) { return b > 0 ? a / b : null; }
function lrkDayTotals(list) {
  const days = new Map();
  list.forEach(i => days.set(i.day, (days.get(i.day) || 0) + i.pieces));
  return [...days.values()];
}

/** The parts a group has (null = this department does not have that part). */
function lrkGroupFigures(dept, list) {
  const pieces = lrkSum(list, 'pieces'), days = new Set(list.map(i => i.day)).size;
  const withDue = dept === 'Printing' ? list.filter(i => i.due && i.day) : [];
  return {
    speed: LRK_SPEED[dept].ofGroup(list),
    quality: dept === 'Stitching' ? lrkRatio(lrkSum(list, 'rejected') * 100, pieces + lrkSum(list, 'rejected')) : null,
    quantity: dept === 'Stitching' || dept === 'Printing' ? lrkRatio(pieces, days) : null,
    time: withDue.length ? withDue.filter(i => i.day <= i.due).length * 100 / withDue.length : null,
    pieces, work: list.length,
    clockPerPiece: dept === 'Stitching' ? lrkRatio(lrkSum(list, 'clockHours'), pieces) : null,
    daysPerJob: dept === 'Stitching' ? lrkRatio(lrkSum(list, 'clockHours') / 24, list.length) : null,
  };
}

/* ---- Ideals: the best 25 % for the same department + article + colour (or + article when too few) ---- */

function lrkIdeals(groups, items) {
  const ideals = new Map();
  const peerItems = (dept, product, colour) => items.filter(i => i.dept === dept && i.product === product && (colour === null || i.colour === colour));
  const peerGroups = (dept, product, colour) => groups.filter(g => g.dept === dept && g.product === product && (colour === null || g.colour === colour));
  groups.forEach(g => {
    const key = g.dept + '|' + g.product + '|' + g.colour;
    if (ideals.has(key)) return;
    let basis = 'colour', mine = peerItems(g.dept, g.product, g.colour), theirs = peerGroups(g.dept, g.product, g.colour);
    if (mine.length < LRK_MIN_PEERS) { basis = 'article'; mine = peerItems(g.dept, g.product, null); theirs = peerGroups(g.dept, g.product, null); }
    if (mine.length < LRK_MIN_PEERS) return ideals.set(key, null);
    const speed = LRK_SPEED[g.dept];
    ideals.set(key, {
      basis,
      speed: labpPct(mine.map(speed.ofItem).filter(v => v !== null), speed.lowerIsBetter ? LRK_BEST_SHARE : 1 - LRK_BEST_SHARE),
      quality: labpPct(theirs.map(t => t.figures.quality).filter(v => v !== null), LRK_BEST_SHARE),
      quantity: labpPct(theirs.map(t => t.figures.quantity).filter(v => v !== null), 1 - LRK_BEST_SHARE),
      time: 100,
    });
  });
  return ideals;
}

/** One part as a % of its ideal, 0–100. */
function lrkPartPct(part, dept, actual, ideal) {
  if (actual === null || actual === undefined || ideal === null || ideal === undefined) return null;
  const pct = part === 'quality' ? (100 - actual) * 100 / Math.max(100 - ideal, 1)
    : part === 'speed' && LRK_SPEED[dept].lowerIsBetter ? (actual > 0 ? ideal * 100 / actual : 100)
      : (ideal > 0 ? actual * 100 / ideal : 100);
  return Math.max(0, Math.min(100, Math.round(pct)));
}

/** Weighted % over the parts that exist; null when none does. */
function lrkFinal(parts) {
  const counted = Object.keys(LRK_WEIGHTS).filter(p => parts[p] !== null && parts[p] !== undefined);
  if (!counted.length) return null;
  const weight = counted.reduce((s, p) => s + LRK_WEIGHTS[p], 0);
  return Math.round(counted.reduce((s, p) => s + parts[p] * LRK_WEIGHTS[p], 0) / weight);
}

/** Department + person rows, best first, each with its article + colour groups. */
function lrkPeople(items) {
  const groupsByKey = new Map();
  items.forEach(i => {
    const key = [i.dept, i.person, i.product, i.colour].join('\u0001');
    if (!groupsByKey.has(key)) groupsByKey.set(key, { dept: i.dept, person: i.person, product: i.product, colour: i.colour, list: [] });
    groupsByKey.get(key).list.push(i);
  });
  const groups = [...groupsByKey.values()].map(g => Object.assign(g, { figures: lrkGroupFigures(g.dept, g.list) }));
  const ideals = lrkIdeals(groups, items);
  groups.forEach(g => {
    g.ideal = ideals.get(g.dept + '|' + g.product + '|' + g.colour);
    g.parts = {};
    Object.keys(LRK_WEIGHTS).forEach(p => { g.parts[p] = g.ideal ? lrkPartPct(p, g.dept, g.figures[p], g.ideal[p]) : null; });
    g.final = lrkFinal(g.parts);
  });
  const people = new Map();
  groups.forEach(g => {
    const key = g.dept + '|' + g.person;
    if (!people.has(key)) people.set(key, { key, dept: g.dept, person: g.person, groups: [] });
    people.get(key).groups.push(g);
  });
  return [...people.values()].map(lrkPersonFigures).sort((a, b) => (b.final === null ? -1 : b.final) - (a.final === null ? -1 : a.final));
}

/** A person's parts and final: their scored groups' figures weighted by pieces. */
function lrkPersonFigures(person) {
  const scored = person.groups.filter(g => g.final !== null);
  const avg = pick => {
    const has = scored.filter(g => pick(g) !== null);
    const weight = has.reduce((s, g) => s + g.figures.pieces, 0);
    return weight ? Math.round(has.reduce((s, g) => s + pick(g) * g.figures.pieces, 0) / weight) : null;
  };
  const parts = {};
  Object.keys(LRK_WEIGHTS).forEach(p => { parts[p] = avg(g => g.parts[p]); });
  person.groups.sort((a, b) => b.figures.pieces - a.figures.pieces);
  return Object.assign(person, { parts, final: avg(g => g.final), main: person.groups[0],
    work: person.groups.reduce((s, g) => s + g.figures.work, 0), pieces: person.groups.reduce((s, g) => s + g.figures.pieces, 0) });
}

/* ---- Screen ---- */

/** Everybody on one board: a bar out of 100 each, best first, the working on a card beside it. */
function lrkBoard(people) {
  const rows = people.length ? people.map(lrkPersonRow).join('')
    : `<div class="muted" style="padding:14px 0">No work between ${esc(lbrDayWords(LBR.from))} and ${esc(lbrDayWords(LBR.to))}.</div>`;
  const picked = people.find(p => p.key === LRK.pick);
  const board = `<div class="card">
    <div class="lbr-bhead">${lbrLegend()}</div>
    ${lbrBoardHead('Department \u00b7 person')}${rows}
    <div class="lbr-note">Each % is against the ideal (best 25 %) for the same department, article and colour in these dates;
      never above 100. Score = Speed 40 \u00b7 Quality 30 \u00b7 Quantity 20 \u00b7 Time 10, over the parts the department has, scaled
      back to 100. Stitching speed is working hours per piece, 9 am\u20136 pm, Sundays off. Click a name: every article they
      worked on, and how each part was marked, opens beside the board.</div>
  </div>`;
  return `<div class="lbr-folio"><span class="no">01 / Score board</span><h2>Everybody ranked</h2>
      <span class="dates">${esc(lbrRangeText())}</span></div>
    <div class="lbr-split"><div class="lbr-boardcol">${board}</div>${picked ? lrkPersonCard(picked) : ''}</div>`;
}

/** The print behind a person's bar: the article and colour they did most of in these dates.
 *  Nothing is shown for a colour we have no photo of (reports/labour-page.js holds the photos). */
function lrkMostWorkPrint(person) {
  const main = person.main;
  if (!main || !lbrPrintOf(main.colour)) return null;
  return { colour: main.colour, name: 'Most work \u00b7 ' + main.product + ' \u00b7 ' + main.colour };
}

function lrkPersonRow(p, i) {
  const what = [p.main ? p.main.product + ' \u00b7 ' + p.main.colour : '', nf(p.work) + ' jobs / days',
    nf(Math.round(p.pieces)) + ' pcs'].filter(Boolean).join(' \u00b7 ');
  return lbrBoardRow({ who: p.dept + ' \u00b7 ' + p.person, what, score: p.final, rank: p.final === null ? null : i + 1,
    print: lrkMostWorkPrint(p), thin: p.final === null, on: LRK.pick === p.key, pick: `data-lrk="${esc(p.key)}"` });
}

/** How one person was marked: each part, then every article and colour behind it. */
function lrkPersonCard(p) {
  const part = (key) => {
    const got = p.parts[key];
    return `<div class="lbr-part"><span class="k">${LRK_PART_NAMES[key]}</span>
      <span class="v">${got === null || got === undefined ? '<span class="lbr-what">not measured here</span>'
        : '<b>' + nf(got) + '</b> % \u00b7 ' + LRK_WEIGHTS[key] + ' marks'}</span></div>`;
  };
  return `<aside class="lbr-side" role="dialog" aria-label="How ${esc(p.person)} was marked">
    <div class="lbr-side-head"><div><h3>${esc(p.person)}</h3>
      <p>${esc(p.dept)} \u00b7 ${nf(p.work)} jobs / days \u00b7 ${nf(Math.round(p.pieces))} pieces</p></div>
      <span style="flex:1"></span><button type="button" class="x" data-lrk-close aria-label="Close">\u2715</button></div>
    <div class="lbr-hero">${lbrRing(p.final)}<div>${lbrBandWord(p.final)}
      <div class="lbr-what" style="margin-top:6px">${p.main ? esc(p.main.product) + ' \u00b7 ' + esc(p.main.colour) : ''}</div></div></div>
    <div class="lbr-blk"><h4>How the score was worked out</h4>
      ${Object.keys(LRK_WEIGHTS).map(part).join('')}
      <div class="lbr-part sum"><span class="k">Score</span>
        <span class="v">${p.final === null ? 'not enough data' : '<b>' + nf(p.final) + '</b> / 100'}</span></div></div>
    <div class="lbr-blk"><h4>Every article they worked on</h4>${p.groups.map(lrkGroupLine).join('')}</div></aside>`;
}

/** One article and colour inside the card: what they did, the ideal it was measured against, and the parts. */
function lrkGroupLine(g) {
  const speed = LRK_SPEED[g.dept], fig = v => (v === null || v === undefined ? '\u2014' : nf(Math.round(v * 10) / 10));
  const ideal = g.ideal ? `ideal ${fig(g.ideal.speed)}${g.ideal.basis === 'article' ? ' (article ideal)' : ''}` : 'not enough data';
  const marks = Object.keys(LRK_WEIGHTS).filter(k => g.parts[k] !== null && g.parts[k] !== undefined)
    .map(k => LRK_PART_NAMES[k] + ' ' + nf(g.parts[k]) + ' %').join(' \u00b7 ');
  return `<div class="lbr-part"><span class="k">${esc(g.product)} \u00b7 ${esc(g.colour)}
      <br><span class="lbr-what">${fig(g.figures.speed)} ${esc(speed.unit)} \u00b7 ${esc(ideal)}
      \u00b7 ${nf(Math.round(g.figures.pieces))} pcs</span>${marks ? '<br><span class="lbr-what">' + marks + '</span>' : ''}</span>
    <span class="v">${g.final === null ? '<span class="lbr-what">not enough data</span>' : '<b>' + nf(g.final) + '</b>'}</span></div>`;
}

function lrkShowError(reason) {
  $('lbrBoard').innerHTML = `<div class="card"><div class="err">Could not load the L.M.S ranking: ${esc(reason)}</div>
    <button type="button" id="lrkRetry" style="margin-top:10px">Try again</button></div>`;
}

/** Click on the table while Ranking is open (passed on by reports/labour-page.js). */
function lrkClick(e) {
  if (e.target.closest('#lrkRetry')) { [LRK, LABP, LABPE].forEach(v => { v.error = ''; }); LRK.jobs = null; LABP.rows = null; LABPE.rows = null; return lbrDraw(); }
  if (e.target.closest('[data-lrk-close]')) { LRK.pick = ''; return lrkRender(); }
  const row = e.target.closest('[data-lrk]');
  if (!row) return;
  const key = row.getAttribute('data-lrk');
  LRK.pick = LRK.pick === key ? '' : key;
  lrkRender();
}

/** Excel rows: one per person + article + colour. */
function lrkExport(people) {
  const fig = v => (v === null || v === undefined ? '' : Math.round(v * 10) / 10);
  return { name: 'lms-ranking', cols: ['Department', 'Person', 'Article', 'Colour', 'Jobs / days', 'Pieces', 'Speed', 'Speed unit', 'Ideal speed', 'Ideal from',
    'Speed %', 'Quality %', 'Quantity %', 'Time %', 'Final %', 'Person final %'],
  rows: people.flatMap(p => p.groups.map(g => [p.dept, p.person, g.product, g.colour, g.figures.work, Math.round(g.figures.pieces),
    fig(g.figures.speed), LRK_SPEED[g.dept].unit, g.ideal ? fig(g.ideal.speed) : '', g.ideal ? g.ideal.basis : 'data kam',
    g.parts.speed, g.parts.quality, g.parts.quantity, g.parts.time, g.final, p.final])) };
}
