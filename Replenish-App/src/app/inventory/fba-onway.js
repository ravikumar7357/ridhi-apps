/* ================= FBA ON THE WAY: STAGES AFTER SHIPPED + THE WEEKLY STRIP =================
 * Ravi, 14 Dec 2026: make FBA shipping work the way the Pillow Tracker does after a shipment leaves — where is it, when is it
 * due, is it late — and show how many pieces each FBA account shipped this week against the weeks before.
 * Nothing in the Accept / Ship / Return flow changes. Two additions on the Dispatches tab, under the figures:
 *   ON THE WAY  one line per shipment (the shipment id the team typed when shipping). Its due day is the day it shipped plus
 *               the lane's days (Air 15, Sea 80; AWD has no agreed days yet, so no due day and never "late"). The stage goes
 *               Shipped → In transit → In customs → Delivered, set by hand from a drop-down; Delivered leaves the list.
 *   WEEKLY      pieces shipped by account (SP, CPC) this week, last week and the week before (weeks start on Monday, India time).
 * SWITCH, three ways to turn it off (the first that answers wins):
 *   1 this PC       localStorage fbaOnway = '1' on, '0' off.
 *   2 everybody     config/flags.fbaOnway: true turns it on, false turns it off; read once at sign-in (core/auth.js) and kept
 *                   in fbaOnwayLast for the NEXT page load. Missing means: on for the test website, off on live.
 *   Off means nothing is drawn, nothing is read and nothing is saved by this file.
 * Stored (optional fields on each shipped movement of the shipment, so old readers ignore them): fbaStage, fbaStageAt, fbaStageBy.
 *
 * WHEN SOMETHING GOES WRONG:
 *   loud, to the user — a stage change that did not save says so on the screen's message line and the drop-down goes back.
 *   quiet fallback — the switch read (a browser that blocks saved settings means off); a shipment whose lane is unknown shows
 *   "—" for its due day instead of a guess. Both leave a console line. */
const FBO_LANE_DAYS = { Air: 15, Sea: 80 };
const FBO_STAGES = ['Shipped', 'In transit', 'In customs', 'Delivered'];
const FBO_FIRST_STAGE = FBO_STAGES[0], FBO_LAST_STAGE = FBO_STAGES[FBO_STAGES.length - 1];
const FBO_WEEKS_SHOWN = 3;
const FBO_DAYS_IN_WEEK = 7;
let FBO = { busy: false, wired: false };

const FBO_FLAG_KEY = 'fbaOnwayLast';
const fboOnTestSite = () => typeof window !== 'undefined' && !!window.__TEST_ERP && window.__TEST_ERP.mode !== 'live';
function fboOn() {
  try {
    const own = localStorage.getItem('fbaOnway'), flag = localStorage.getItem(FBO_FLAG_KEY);
    if (own === '1' || own === '0') return own === '1';
    if (flag === '1' || flag === '0') return flag === '1';
    return fboOnTestSite();
  } catch (e) { console.warn('FBA on the way: this browser blocks saved settings, so it stays off.'); return false; }
}
/** Keep config/flags.fbaOnway for the next page load: '1' on, '0' off, '' not set (the default then decides). */
function fboSaveFlag(state) {
  try { if (state) localStorage.setItem(FBO_FLAG_KEY, state); else localStorage.removeItem(FBO_FLAG_KEY); }
  catch (e) { console.warn('FBA on the way: the switch could not be kept for the next page load; the default stays.'); }
}

/* ---- what a shipment is ---- */
/** The day a dispatch was shipped, YYYY-MM-DD ('' when unknown). fbaShipDate is typed as DD/MM/YYYY; the moment is a fallback. */
const fboShipDayOf = r => pdIso(r.fbaShipDate) || String(r.fbaShippedAt || '').slice(0, 10);

/** The one lane a shipment travelled by ('Air', 'Sea', 'AWD'), or '' when its pieces name none or several. */
function fboLaneOf(r, sales) {
  const lanes = typeof fbvLanesOf === 'function' ? fbvLanesOf(r, sales) : [];
  return lanes.length === 1 && Object.values(FBLV_LANE_NAMES).includes(lanes[0]) ? lanes[0] : '';
}

/** The day a shipment is due: shipped day + the lane's days. '' when either is unknown (AWD has no days yet). */
function fboDueOn(shippedOn, lane) {
  const days = FBO_LANE_DAYS[lane];
  return shippedOn && days ? dAdd(shippedOn, days) : '';
}

/** Days past its due day; 0 when on time, already delivered, or no due day. */
function fboLateDays(dueOn, stage, today) {
  if (!dueOn || stage === FBO_LAST_STAGE) return 0;
  return Math.max(0, dDiff(dueOn, today));
}

/** The shipments among the dispatches: [{ key, shipment, account, lane, shippedOn, dueOn, late, stage, pcs, skus, ids }], oldest ship day first.
 *  Pieces still with Amazon only (returned ones left out). A dispatch with no shipment id is its own shipment. */
function fboShipments(rows, sales, today) {
  const by = new Map();
  rows.forEach(r => {
    const s = fbaState(r);
    if (s.st !== 'shipped' || !(s.open > 0)) return;
    const key = r.fbaShipment ? String(r.fbaShipment).trim() : fgiRowId(r);
    const one = by.get(key) || { key, shipment: r.fbaShipment || '', account: fbvAccountOf(r), lane: '', shippedOn: '', stage: '', pcs: 0, skus: new Set(), ids: [] };
    one.pcs += s.open; one.skus.add(r.sku); one.ids.push(fgiRowId(r));
    one.lane = one.lane || fboLaneOf(r, sales);
    const day = fboShipDayOf(r);
    one.shippedOn = !one.shippedOn || (day && day < one.shippedOn) ? day : one.shippedOn;
    one.stage = one.stage || (FBO_STAGES.includes(r.fbaStage) ? r.fbaStage : '');
    by.set(key, one);
  });
  return [...by.values()].map(o => {
    const stage = o.stage || FBO_FIRST_STAGE, dueOn = fboDueOn(o.shippedOn, o.lane);
    return Object.assign({}, o, { stage, dueOn, late: fboLateDays(dueOn, stage, today), skus: o.skus.size });
  }).sort((a, b) => (a.shippedOn < b.shippedOn ? -1 : a.shippedOn > b.shippedOn ? 1 : 0));
}

/** The writes that move every movement of a shipment to a stage: { path: value }. Empty when the stage is not one of ours. */
function fboStageWrites(ids, stage, at, by) {
  if (!FBO_STAGES.includes(stage)) return {};
  const w = {};
  ids.forEach(id => {
    w[`pt_fgiLedger/${id}/fbaStage`] = stage;
    w[`pt_fgiLedger/${id}/fbaStageAt`] = at;
    w[`pt_fgiLedger/${id}/fbaStageBy`] = by;
  });
  return w;
}

/* ---- the weekly strip ---- */
/** Monday of the week a day (YYYY-MM-DD) is in. */
function fboMondayOf(day) {
  const dow = new Date(day + 'T00:00:00').getDay();   // 0 = Sunday
  return dAdd(day, -((dow + 6) % FBO_DAYS_IN_WEEK));
}

/** Pieces shipped per account for the last FBO_WEEKS_SHOWN weeks, this week first:
 *  [{ from, to, total, by: { SP: n, CPC: n, … } }]. A week counts the days up to its Sunday (this week: up to today as well). */
function fboWeeks(rows, today) {
  const start = fboMondayOf(today);
  const weeks = Array.from({ length: FBO_WEEKS_SHOWN }, (_, i) => {
    const from = dAdd(start, -FBO_DAYS_IN_WEEK * i);
    return { from, to: dAdd(from, FBO_DAYS_IN_WEEK - 1), total: 0, by: {} };
  });
  rows.forEach(r => {
    const s = fbaState(r);
    if (s.st !== 'shipped' || !(s.open > 0)) return;
    const day = fboShipDayOf(r), w = weeks.find(x => day >= x.from && day <= x.to);
    if (!w) return;
    const acct = fbvAccountOf(r);
    w.by[acct] = (w.by[acct] || 0) + s.open; w.total += s.open;
  });
  return weeks;
}

/** This week against last week as words: '+12%', '−5%', 'new' (nothing last week) or '' (nothing either week). */
function fboChangeWords(now, before) {
  if (!now && !before) return '';
  if (!before) return 'new';
  const pct = Math.round((now - before) * 100 / before);
  return (pct > 0 ? '+' : pct < 0 ? '−' : '') + Math.abs(pct) + '%';
}

/* ---- on the screen ---- */
const FBO_WEEK_NAMES = ['This week', 'Last week', 'Week before'];
const fboShortDay = day => day.split('-').reverse().slice(0, 2).join('-');   // 2026-12-14 → 14-12

function fboWeeksHtml(weeks) {
  const accounts = ['SP', 'CPC', FBV_NO_ACCOUNT].filter(a => weeks.some(w => w.by[a]));
  const head = `<tr><th></th>${accounts.map(a => `<th>${esc(a === FBV_NO_ACCOUNT ? 'Not named' : a)}</th>`).join('')}<th>Total</th><th>vs last week</th></tr>`;
  const body = weeks.map((w, i) => `<tr><td>${FBO_WEEK_NAMES[i]} <span class="muted">${fboShortDay(w.from)} to ${fboShortDay(w.to)}</span></td>`
    + accounts.map(a => `<td>${nf(w.by[a] || 0)}</td>`).join('')
    + `<td><b>${nf(w.total)}</b></td><td>${i === 0 ? esc(fboChangeWords(w.total, weeks[1].total)) : ''}</td></tr>`).join('');
  return `<div style="margin-top:10px"><b>Pieces shipped by week</b><table class="xl" style="margin-top:6px;width:auto">${head}${body}</table></div>`;
}

function fboStageSelect(o, can) {
  if (!can) return esc(o.stage);
  return `<select data-fbo-key="${esc(o.key)}" aria-label="Stage of shipment ${esc(o.shipment || o.key)}">`
    + FBO_STAGES.map(s => `<option${s === o.stage ? ' selected' : ''}>${s}</option>`).join('') + '</select>';
}

function fboShipmentRow(o, can) {
  const due = o.dueOn ? `${esc(fboShortDay(o.dueOn))}${o.late ? ` <span style="color:var(--bad);font-weight:600">${nf(o.late)} day(s) late</span>` : ''}` : '—';
  return `<tr><td class="mono">${esc(o.shipment || '(no shipment id)')}</td><td>${esc(o.account === FBV_NO_ACCOUNT ? 'Not named' : o.account)}</td>`
    + `<td>${esc(o.lane || '—')}</td><td>${esc(o.shippedOn ? fboShortDay(o.shippedOn) : '—')}</td><td>${due}</td>`
    + `<td>${nf(o.pcs)} <span class="muted">· ${nf(o.skus)} SKU(s)</span></td><td>${fboStageSelect(o, can)}</td></tr>`;
}

function fboHtml(ships, weeks, can) {
  const open = ships.filter(o => o.stage !== FBO_LAST_STAGE), late = open.filter(o => o.late).length;
  const table = open.length
    ? `<table class="xl" style="margin-top:6px"><tr><th>Shipment</th><th>Account</th><th>Lane</th><th>Shipped</th><th>Due</th><th>Pieces</th><th>Stage</th></tr>${open.map(o => fboShipmentRow(o, can)).join('')}</table>`
    : '<div class="muted" style="margin-top:6px">Nothing is on the way — every shipped shipment has been marked Delivered.</div>';
  return `<div><b>On the way</b> <span class="muted">· ${nf(open.length)} shipment(s)${late ? ` · <span style="color:var(--bad)">${nf(late)} late</span>` : ''}`
    + ` · Air due in ${FBO_LANE_DAYS.Air} days, Sea in ${FBO_LANE_DAYS.Sea}</span></div>${table}${fboWeeksHtml(weeks)}`;
}

function fboRender() {
  const box = $('fbaOnway');
  if (!box) return;
  const show = fboOn() && !FGI.err && FGI.rows !== null;
  box.classList.toggle('hide', !show);
  if (!show) return;
  if (!FBO.wired) { box.addEventListener('change', fboChange); FBO.wired = true; }
  const today = dTodayIndia(), sales = typeof fbvSalesByNo === 'function' && fbvOn() ? fbvSalesByNo() : new Map();
  box.innerHTML = fboHtml(fboShipments(fbaAll(), sales, today), fboWeeks(fbaAll(), today), fbaCan());
}

/** A stage picked in a drop-down: one write for every movement of the shipment, then the rows in memory follow. */
async function fboChange(e) {
  const pick = e.target;
  const key = pick && pick.dataset ? pick.dataset.fboKey : '';
  if (!key || FBO.busy) return;
  const ship = fboShipments(fbaAll(), new Map(), dTodayIndia()).find(o => o.key === key);
  const writes = ship ? fboStageWrites(ship.ids, pick.value, new Date().toISOString(), ME.email) : {};
  if (!Object.keys(writes).length) { fboRender(); return; }
  FBO.busy = true; pick.disabled = true;
  try {
    await ptPatch(writes);
    const fields = { fbaStage: pick.value, fbaStageAt: writes[`pt_fgiLedger/${ship.ids[0]}/fbaStageAt`], fbaStageBy: ME.email };
    FGI.rows = FGI.rows.map(r => (ship.ids.includes(fgiRowId(r)) ? Object.assign({}, r, fields) : r));
    $('fbaMsg').className = 'muted'; $('fbaMsg').textContent = `Shipment ${ship.shipment || key} is now ${pick.value}.`;
  } catch (err) {
    console.warn('FBA on the way: stage not saved for ' + key, err);
    $('fbaMsg').className = 'err'; $('fbaMsg').textContent = `Shipment ${ship.shipment || key}: the stage was not saved (${err && err.message ? err.message : 'no signal'}) — try again.`;
  } finally { FBO.busy = false; }
  fboRender();
}
