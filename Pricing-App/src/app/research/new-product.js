/* ================= RESEARCH · NEW PRODUCT: costing for a product that has no ASIN yet, both ways =================
 * Screens: New Product.
 * Does: fills the form's defaults from Settings (fillNewDefaults, freightHints). Fetch details pulls a
 * reference product from Amazon through callApi and fills the price, weight, size and Amazon's own referral
 * rate from it (kept in NREF). The switches under Fetch details pick what Calculate works out and in which
 * money (Ravi, 12 Dec 2026):
 *   Find my cost  — from the target selling price down to the landed cost, the product cost and the maximum
 *                   factory quote (npFindCost), as the screen always did;
 *   Find my price — the product cost box takes the selling price box's place, and Calculate works up to the
 *                   selling price that carries every expense and the profit asked, plus the .99 price to list
 *                   at and the profit there (npFindPrice).
 *   ₹ | $         — every money box (selling price, product cost, shipping / duty per unit) and every figure
 *                   in the result is in the money chosen; switching converts what is typed. %, weight, size
 *                   and P.M never change. Remembered on this computer.
 * The dollar rate is today's, from Frankfurter (usd-rate.js, asked once after sign-in — npLoadRate); until it
 * comes, or when it can't be had, the USD → INR box in Settings is used. The line beside the switches says
 * which (npShowRate). Each result keeps the rate it was worked out at.
 * Amazon works in $, so inside the screen every amount is $ (npBoxUsd reads a box as $, npMoney shows a $ amount
 * in the money chosen). The fees come from the category picked (referral) and from the reference ASIN or else
 * the size-tier table (FBA, npFbaFee); the maths is costing-maths.js.
 * Errors: a missing or impossible input, or Amazon refusing the reference ASIN, shows in red under Calculate
 * and nothing is costed. Remembering the ₹ | $ choice, and today's dollar rate, fall back quietly (a console
 * line; the rate line says "Settings rate") — the screen works the same without them.
 * Each screen keeps its own figures while the page is open (npTakeSheet / npPutSheet); the reference product is
 * shared by both. Reset beside Calculate empties the screen on show back to the Settings defaults, and the
 * reference product (npResetSheet). Compare (new-product-compare.js) shows both side by side on a copy; the
 * costing and the result card work on any screen's boxes for it (a `box(id)` finder, $ for this screen).
 * Main functions: fillNewDefaults, freightHints, npShowRefInfo, npSetMode, npResetSheet, npSetCurrency, npLoadRate, npFx,
 * npFindCost, npFindPrice, npFbaFee, npShowResult, suggestPrice, and the n_fetch (Fetch details) and nGo
 * (Calculate) handlers. */

/* ---------- New product tab ---------- */
// Same reverse costing as the link tab — the only difference is WHERE the two Amazon fees come from.
// There is no ASIN here, and Amazon's Fees API only quotes against an ASIN/SKU, so referral comes
// from the category table and FBA from the size-tier table (both maintained in Settings).

let NREF = null;   // reference product fetched from Amazon: { asin, title, category, weight, dims, fba, refPct, atPrice }
const NP_CURRENCY_KEY = 'sellora.newProduct.currency';   // where this computer remembers the ₹ | $ choice
let NP_MODE = 'cost';                                    // 'cost' = Find my cost, 'price' = Find my price
let NP_CURRENCY = npRememberedCurrency();                // 'inr' or 'usd'
let NP_LAST = null;                                      // the result on show, redrawn when ₹ | $ changes
const NP_SHEETS = { cost: null, price: null };           // each screen's own figures while the page is open; null = fresh
let NP_RATE = null;                                      // today's dollar rate { inr, date } once Frankfurter answers
let NP_RATE_STATE = 'idle';                              // 'idle' → 'asking' → 'live' or 'failed'

// Fill a screen's percentages, freight and P.M from SET (loadSettings calls this after sign-in), then the
// freight hints. `box(id)` finds a box of that screen: the main one ($), or one half of Compare.
function fillNewDefaults(box = $) {
  box('n_margin').value = SET.profit;
  box('n_sal').value = SET.salary;
  box('n_ret').value = SET.return;
  box('n_ship').value = SET.ship;
  box('n_duty').value = SET.duty;
  box('n_tacos').value = String(SET.tacos);
  box('n_oh').value = String(SET.oh);
  box('n_pm').value = String(SET.pm);
  freightHints(box);
}
// The little grey hint after each freight label follows its % / per-unit mode and the money chosen.
function freightHints(box = $) {
  const perUnit = `(${npMark()} per unit)`;
  box('n_shipHint').textContent = box('n_shipMode').value === 'usd' ? perUnit : '(% of product cost)';
  box('n_dutyHint').textContent = box('n_dutyMode').value === 'usd' ? perUnit : '(% of base cost)';
}
// Each freight mode dropdown (% / per unit) refreshes its hint.
$('n_shipMode').addEventListener('change', () => freightHints());
$('n_dutyMode').addEventListener('change', () => freightHints());

/**
 * Pull the reference product from Amazon and fill the form from it: category (as Amazon's OWN
 * referral rate, not a table lookup), weight, and the exact FBA fee. Quoted AT the target price,
 * because the referral fee — and some FBA weight/price bands — move with the price.
 */
$('n_fetch').onclick = async () => {
  const linkOrAsin = $('n_ref').value.trim();
  const info = $('n_refInfo');
  // may be blank → we auto-fill it from the product's live price; in Find my price there is no price yet
  const asked = NP_MODE;
  const price = asked === 'cost' ? npPriceUsd() : NaN;
  if (!linkOrAsin) {
    info.className = 'err';
    info.classList.remove('hide');
    info.textContent = 'Paste a reference ASIN or Amazon link first.';
    return;
  }

  // --- busy ---
  $('n_fetch').disabled = true;
  $('n_fetch').innerHTML = '<span class="spin re-spin-ghost"></span>…';
  info.classList.remove('hide');
  info.className = 'muted';
  info.textContent = 'Asking Amazon…';
  // --- ask Amazon and fill the form ---
  try {
    const data = await callApi(linkOrAsin, price);   // price>0 → quote at it; blank → backend quotes at buyBox
    // Auto-fill the target price from the product's live price when the field is blank. It stays a normal
    // input, so the user can overwrite it (Calculate re-checks the fees at the final price).
    NREF = {
      asin: data.asin,
      title: data.title,
      category: data.category,
      weight: data.weight,
      dims: data.dims || null,
      fba: data.fba,
      atPrice: data.price,                 // the price the fees were actually quoted at (buyBox if none was given)
      refPct: data.price > 0 && data.referral > 0 ? (data.referral / data.price) * 100 : null,
    };
    syncCatSelect();                       // adds the Auto option
    // The reference product belongs to both screens; its figures go into the boxes of the screen that asked,
    // and only while that screen is on show (switched meanwhile: that screen's boxes are put aside).
    if (asked === NP_MODE) {
      if (asked === 'cost' && !(price > 0) && data.price > 0) npFillBox($('n_price'), data.price);
      if (data.weight > 0) $('n_wt').value = npRound2(data.weight);
      // Package size — for the seller's reference only (with a ref ASIN the fee comes from Amazon, so the
      // tier table is skipped). Fill L/W/H so the numbers show where dimensions live.
      if (data.dims && data.dims.l > 0) {
        $('n_l').value = npRound2(data.dims.l);
        $('n_w').value = npRound2(data.dims.w);
        $('n_h').value = npRound2(data.dims.h);
      }
      if (NREF.refPct != null) $('n_cat').selectedIndex = 0;   // the Auto option
    }
    npShowRefInfo();
  } catch (e) {
    NREF = null;
    syncCatSelect();
    info.className = 'err';
    info.textContent = String(e.message || e);
  } finally {
    // --- back to normal ---
    $('n_fetch').disabled = NP_MODE === 'compare';
    $('n_fetch').textContent = 'Fetch details';
  }
};
// Editing the ASIN invalidates whatever was fetched for the old one.
$('n_ref').addEventListener('input', () => {
  if (NREF && $('n_ref').value.trim().toUpperCase().indexOf(NREF.asin) < 0) {
    NREF = null;
    syncCatSelect();
    $('n_refInfo').classList.add('hide');
  }
});
// Changing the price makes the fetched fees stale (referral scales, FBA can cross a price band).
$('n_price').addEventListener('input', npShowRefInfo);

// The green line under the reference ASIN: what Amazon said about the product, in the money chosen — or, in
// Find my cost, a warning when the price typed is not the one the fees were quoted at (rather than quietly
// costing on old numbers; Calculate re-fetches anyway). Built as text: the title comes from Amazon.
function npShowRefInfo() {
  const info = $('n_refInfo');
  if (!NREF) return;
  const price = npPriceUsd();
  if (NP_MODE === 'cost' && price > 0 && NREF.atPrice !== price) {
    info.className = 'warn';
    info.textContent = `⚠️ Fees above were quoted at ${npMoney(NREF.atPrice)} — Calculate will re-check them at the new price.`;
    return;
  }
  const dims = NREF.dims && NREF.dims.l > 0
    ? `${npRound2(NREF.dims.l)}×${npRound2(NREF.dims.w)}×${npRound2(NREF.dims.h)} ${NREF.dims.unit || 'in'}` : 'size unknown';
  const facts = [
    NREF.atPrice > 0 ? 'priced ' + npMoney(NREF.atPrice) : null,
    NREF.category || 'category unknown',
    'referral ' + (NREF.refPct != null ? NREF.refPct.toFixed(1) + '%' : '—'),
    'FBA ' + npMoney(NREF.fba),
    NREF.weight ? npRound2(NREF.weight) + ' lb' : 'weight unknown',
    'pkg ' + dims,
  ].filter(Boolean);
  const title = document.createElement('b');
  title.textContent = '✅ ' + (NREF.title || NREF.asin).slice(0, 70);
  info.className = 'ok';
  info.replaceChildren(title, document.createElement('br'), facts.join('  ·  '));
}

/** Nearest .99 price point to the target — the price you'd actually list at (34.99, not 35.00). */
function suggestPrice(price) {
  const cands = [Math.floor(price) - 1 + 0.99, Math.floor(price) + 0.99].filter(cand => cand >= 0.99);
  if (!cands.length) return 0.99;
  return cands.reduce((best, cand) => Math.abs(cand - price) < Math.abs(best - price) ? cand : best);
}

/* ---------- Find my cost | Find my price | Compare, and ₹ | $ ---------- */
// Switch what the screen shows. Each screen keeps its own figures (Ravi, 12 Dec): the one left is put aside as
// it stands and the one opened comes back as it was left, or fresh from Settings the first time. The reference
// product is the one thing both share: it stays as it is when switching. Compare shows both side by side, on a
// copy (new-product-compare.js).
function npSetMode(mode) {
  if (mode === NP_MODE) return;
  if (NP_MODE !== 'compare') NP_SHEETS[NP_MODE] = npTakeSheet();
  NP_MODE = mode;
  npShowMode(mode);
  if (mode === 'compare') {
    NP_LAST = null;
    return npOpenCompare();
  }
  npShowAsked($, mode);
  npPutSheet(NP_SHEETS[mode]);
  NP_LAST = NP_SHEETS[mode] ? NP_SHEETS[mode].last : null;
}
// The switch, and which part of the page shows. While comparing, the reference product is not changed: it
// belongs to Find my cost and Find my price.
function npShowMode(mode) {
  const comparing = mode === 'compare';
  $('npModeCost').classList.toggle('on', mode === 'cost');
  $('npModePrice').classList.toggle('on', mode === 'price');
  $('npModeCompare').classList.toggle('on', comparing);
  $('npForm').classList.toggle('hide', comparing);
  $('npCompare').classList.toggle('hide', !comparing);
  if (comparing) $('nResult').classList.add('hide');
  $('n_ref').disabled = comparing;
  $('n_fetch').disabled = comparing;
  $('n_ref').title = comparing ? 'Change the reference product on Find my cost or Find my price' : '';
  npShowRefInfo();
}
// In Find my price the selling price is the answer, so the product cost box takes its place.
function npShowAsked(box, mode) {
  box('n_priceBox').classList.toggle('hide', mode === 'price');
  box('n_costBox').classList.toggle('hide', mode === 'cost');
}

/* ---------- each screen's own figures, and Reset ---------- */
const NP_SHEET_BOXES = ['n_price', 'n_cost', 'n_margin', 'n_wt', 'n_l', 'n_w', 'n_h',
  'n_tacos', 'n_oh', 'n_sal', 'n_ret', 'n_ship', 'n_duty', 'n_pm'];
// Everything on a screen now (the main one, or a Compare half with its own result): each box (money boxes as
// their exact $, so a ₹ | $ change meanwhile is no matter), the freight modes, the category, the result and the
// message. Not the reference product: it is shared.
function npTakeSheet(box = $, last = NP_LAST) {
  const money = npMoneyBoxes(box);
  const boxes = {};
  NP_SHEET_BOXES.forEach(id => {
    boxes[id] = money.includes(box(id)) ? { usd: npBoxUsd(box(id)) } : { value: box(id).value };
  });
  return { boxes, shipMode: box('n_shipMode').value, dutyMode: box('n_dutyMode').value, cat: box('n_cat').value,
    last, msg: box('nMsg').textContent, msgClass: box('nMsg').className };
}
// Put figures into a screen (the main one, or a half of Compare) as they were taken, with their result; fresh
// (as Reset) when there are none yet.
function npPutSheet(sheet, box = $) {
  if (!sheet) return npFreshSheet(box);
  box('n_shipMode').value = sheet.shipMode;
  box('n_dutyMode').value = sheet.dutyMode;
  Object.entries(sheet.boxes).forEach(([id, kept]) => {
    if (!('usd' in kept)) return npSetBox(box(id), kept.value);
    if (kept.usd > 0) return npFillBox(box(id), kept.usd);
    npSetBox(box(id), '');
  });
  npShowCategory(sheet.cat, box);
  if (sheet.last) npShowResult(sheet.last, box);
  else box('nResult').classList.add('hide');
  box('nMsg').textContent = sheet.msg;
  box('nMsg').className = sheet.msgClass;
  freightHints(box);
  npFillFromRef(box);
}
// A screen with no figures yet: the boxes empty, %, freight and P.M from Settings, no result. The reference
// product is left as it is.
function npFreshSheet(box = $) {
  NP_SHEET_BOXES.forEach(id => npSetBox(box(id), ''));
  box('n_shipMode').value = 'pct';
  box('n_dutyMode').value = 'pct';
  fillNewDefaults(box);
  npShowCategory('', box);
  box('nResult').classList.add('hide');
  box('nMsg').textContent = '';
  box('nMsg').className = 'muted';
  npFillFromRef(box);
}
// Reset: the main screen back to fresh, and the reference product emptied too (it is the same on both screens).
// The other screen keeps its own figures.
function npResetSheet() {
  npSetBox($('n_ref'), '');
  NREF = null;
  $('n_refInfo').classList.add('hide');
  npFreshSheet();
  NP_LAST = null;
}
// The category a screen had picked (the first one — Auto when there is a reference product — when none), and
// the reference line redrawn.
function npShowCategory(cat, box = $) {
  syncCatSelect(box('n_cat'));
  box('n_cat').value = cat;
  if (!cat || box('n_cat').value !== cat) box('n_cat').selectedIndex = 0;
  npShowRefInfo();
}
// A screen's empty weight and package-size boxes take the reference product's (Ravi, 12 Dec: Fetch details on one
// screen left the other's empty). What was typed is never overwritten.
function npFillFromRef(box) {
  if (!NREF) return;
  const fillEmpty = (id, value) => {
    if (box(id).value === '' && value > 0) box(id).value = String(npRound2(value));
  };
  fillEmpty('n_wt', NREF.weight);
  if (!NREF.dims) return;
  fillEmpty('n_l', NREF.dims.l);
  fillEmpty('n_w', NREF.dims.w);
  fillEmpty('n_h', NREF.dims.h);
}
// To 2 decimals: Amazon's catalog weights and sizes carry float junk (15.15999998…).
function npRound2(x) {
  return Math.round(x * 100) / 100;
}
// A box set to a plain value, with no exact $ amount behind it.
function npSetBox(box, value) {
  box.value = value;
  delete box.dataset.usd;
  delete box.dataset.shown;
}

// Switch the money of every money box on every screen and of the results. What is already typed is converted at
// the dollar rate in use, so it still means the same money; %, weight, size and P.M are not money and stay as
// they are. Each box keeps its exact $ amount, so ₹250 → $2.78 → back gives ₹250.00, not ₹250.20.
function npSetCurrency(currency) {
  if (currency === NP_CURRENCY) return;
  const fx = npFx();
  npScreens().forEach(box => npMoneyBoxes(box).forEach(moneyBox => npConvertBox(moneyBox, currency, fx)));
  NP_CURRENCY = currency;
  try {
    localStorage.setItem(NP_CURRENCY_KEY, currency);
  } catch (e) {
    console.warn('New Product: could not remember the ₹ | $ choice on this computer —', e);
  }
  npShowCurrency();
  npShowRefInfo();
  if (NP_LAST) npShowResult(NP_LAST);
  npRedrawCompare();
}
// One money box, read in the money still chosen, written in `currency`.
function npConvertBox(moneyBox, currency, fx) {
  const usd = npBoxUsd(moneyBox, fx);
  if (!(usd > 0)) return;
  moneyBox.value = (currency === 'usd' ? usd : usd * fx).toFixed(2);
  moneyBox.dataset.usd = String(usd);
  moneyBox.dataset.shown = moneyBox.value;
}
// A screen's boxes that hold money: the selling price, the product cost, and shipping / duty when per unit.
function npMoneyBoxes(box = $) {
  const boxes = [box('n_price'), box('n_cost')];
  if (box('n_shipMode').value === 'usd') boxes.push(box('n_ship'));
  if (box('n_dutyMode').value === 'usd') boxes.push(box('n_duty'));
  return boxes;
}
// The ₹ | $ choice remembered on this computer; ₹ when none (or the browser keeps nothing).
function npRememberedCurrency() {
  try {
    return localStorage.getItem(NP_CURRENCY_KEY) === 'usd' ? 'usd' : 'inr';
  } catch (e) {
    console.warn('New Product: could not read the remembered ₹ | $ choice —', e);
    return 'inr';
  }
}
// Show the money chosen on the switch and on every screen.
function npShowCurrency() {
  $('npCurInr').classList.toggle('on', NP_CURRENCY === 'inr');
  $('npCurUsd').classList.toggle('on', NP_CURRENCY === 'usd');
  npScreens().forEach(npShowCurrencyOn);
}
// A screen's money box labels, per-unit freight choices and freight hints, in the money chosen.
function npShowCurrencyOn(box) {
  const mark = npMark();
  box('n_priceCur').textContent = mark;
  box('n_costCur').textContent = mark;
  box('n_shipMode').options[1].textContent = `${mark} / unit`;
  box('n_dutyMode').options[1].textContent = `${mark} / unit`;
  freightHints(box);
}

/* ---------- today's dollar rate ---------- */
// Ask Frankfurter for today's rate, once per visit (loadSettings calls this after sign-in). Until it answers
// the Settings rate is used; a result already on show keeps the rate it was worked out at.
async function npLoadRate(fetchRate = fetchUsdRate) {
  if (NP_RATE_STATE !== 'idle') return;
  NP_RATE_STATE = 'asking';
  npShowRate();
  NP_RATE = await fetchRate();
  NP_RATE_STATE = NP_RATE ? 'live' : 'failed';
  npShowRate();
}
// The dollar rate in use: today's when Frankfurter has answered, else the USD → INR box in Settings.
function npFx() {
  return NP_RATE ? NP_RATE.inr : readSettings().fx;
}
// The line beside the switches: the rate in use and where it came from.
function npShowRate() {
  const rate = `$1 = ${money(npFx(), '₹')}`;
  const where = {
    idle: 'Settings rate',
    asking: 'Settings rate (getting today\'s rate…)',
    live: `today's rate, ${npRateDay(NP_RATE && NP_RATE.date)}`,
    failed: 'Settings rate (today\'s rate could not be fetched)',
  }[NP_RATE_STATE];
  $('npRate').textContent = `${rate} · ${where}`;
}
// "2026-12-11" → "11 Dec" (the bank's publishing day; its rates come out on working days only).
function npRateDay(isoDate) {
  const parts = String(isoDate || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return 'date unknown';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${parts[2]} ${months[parts[1] - 1]}`;
}

$('npModeCost').onclick = () => npSetMode('cost');
$('npModePrice').onclick = () => npSetMode('price');
$('npCurInr').onclick = () => npSetCurrency('inr');
$('npCurUsd').onclick = () => npSetCurrency('usd');
$('nReset').onclick = npResetSheet;
npShowCurrency();

/* ---------- Calculate ---------- */
// A screen to cost is { box, onAsk }: `box(id)` finds its boxes, `onAsk` is told when Amazon is asked for a fee.
// The main screen shows the wait on its Calculate button too.
const NP_MAIN = { box: $, onAsk: () => {
  npTellAsking($);
  $('nGo').innerHTML = '<span class="spin"></span>…';
} };

$('nGo').onclick = async () => {
  $('nGo').disabled = true;
  try {
    const asked = NP_MODE;
    const result = asked === 'price' ? await npFindPrice(NP_MAIN) : await npFindCost(NP_MAIN);
    if (asked !== NP_MODE) return;   // switched over while Amazon was answering: that answer is for the other question
    if (result.err) return npShowError(result.err);
    NP_LAST = result;
    npShowResult(result);
  } finally {
    $('nGo').disabled = false;
    $('nGo').textContent = 'Calculate';
  }
};

// Find my cost: from the target selling price to the product and factory cost.
async function npFindCost(screen) {
  const price = npPriceUsd(screen.box);
  if (!(price > 0)) return { err: 'Enter a target selling price.' };
  const settings = npSettings(screen.box);
  const costing = npCostingFromForm(settings, screen.box);
  if (!(costing.refPct >= 0)) return { err: 'Pick a category (add one in Settings if the list is empty).' };
  const fee = await npFbaFee(price, settings, screen);
  if (fee.err) return fee;
  costing.fba = fee.fee;
  return { mode: 'cost', fx: settings.fx, bd: costing.bd, profitPct: costing.profitPct, fbaSrc: fee.src,
    listPrice: suggestPrice(price), ...costFromPrice(price, costing) };
}

// Find my price: from the product cost typed in to the selling price that carries every expense and the profit
// asked, and the .99 price to list at with the profit there (priceWithFeeCheck re-asks Amazon for the FBA fee
// when the price found is not the one it was quoted at).
async function npFindPrice(screen) {
  const settings = npSettings(screen.box);
  const productUsd = npBoxUsd(screen.box('n_cost'), settings.fx);
  if (!(productUsd > 0)) return { err: `Enter the product cost in ${npMark()}.` };
  const costing = npCostingFromForm(settings, screen.box);
  if (!(costing.refPct >= 0)) return { err: 'Pick a category (add one in Settings if the list is empty).' };
  if (shareLeftOfPrice(costing) <= 0) {
    return { err: `Referral, TACOS, Amazon overheads, salary and profit come to `
      + `${Math.round((1 - shareLeftOfPrice(costing)) * 100)}% of the price, so no price can carry them. `
      + `Lower the profit or TACOS.` };
  }
  const priced = await priceWithFeeCheck(productUsd, costing, price => npFbaFee(price, settings, screen));
  if (priced.err) return priced;
  const listPrice = nextPrice99(priced.result.price);
  return { mode: 'price', fx: settings.fx, bd: costing.bd, profitPct: costing.profitPct, fbaSrc: priced.fee.src,
    listPrice, listProfit: profitAt(listPrice, productUsd, { ...costing, fba: priced.fee.fee }), ...priced.result };
}

// The Settings in use, with the P.M typed on the screen and the dollar rate in use.
function npSettings(box) {
  const settings = { ...readSettings() };
  settings.pm = parseFloat(box('n_pm').value) || settings.pm;
  settings.fx = npFx();
  return settings;
}
// A screen's boxes as a costing in $ (see costing-maths.js); the FBA fee is filled in by the caller. Referral
// always comes from the category picked — not from the reference product, which may well sit in a different
// category.
function npCostingFromForm(settings, box) {
  const num = id => parseFloat(box(id).value) || 0;
  // A freight box holds a % or, per unit, money in the ₹ | $ chosen.
  const freight = (valueId, modeId) => {
    const mode = box(modeId).value;
    return { mode, val: mode === 'usd' ? npBoxUsd(box(valueId), settings.fx) || 0 : num(valueId) };
  };
  return {
    refPct: parseFloat(box('n_cat').value), fba: 0,
    tacosPct: num('n_tacos'), ohPct: num('n_oh'), salPct: num('n_sal'), profitPct: num('n_margin'), retPct: num('n_ret'),
    ship: freight('n_ship', 'n_shipMode'),
    duty: freight('n_duty', 'n_dutyMode'),
    bd: baseDivisor(settings),
  };
}

// The FBA fee at a $ `price`: { fee, src, atPrice } or { err } to show. A reference ASIN (the one both screens
// share) wins — it is Amazon's own quote for a product of that size, surcharges and all, so it beats any
// hand-kept rate table; the size-tier table is the fallback when there is no comparable product. A price that is
// not a number takes the fee Fetch details already has, or else Amazon's quote at the product's live price.
async function npFbaFee(price, settings, screen) {
  const refAsin = $('n_ref').value.trim();
  if (!refAsin) return npTierFee(settings, screen.box);
  // Reuse what Fetch details pulled, but only if it was quoted at this price: FBA fees have price bands, so a fee
  // fetched at $20 can be wrong at $60.
  let ref = NREF && (!(price > 0) || NREF.atPrice === price) ? NREF : null;
  if (!ref) {
    screen.onAsk();
    try {
      const data = await callApi(refAsin, price);
      ref = { asin: data.asin, fba: data.fba, atPrice: data.price };
    } catch (e) {
      return { err: 'Reference ASIN: ' + (e.message || e) };
    }
  }
  if (!(ref.fba > 0)) {
    return { err: `Amazon returned no FBA fee for ${ref.asin} — is it an FBA product? Try another reference ASIN.` };
  }
  return { fee: ref.fba, src: `Amazon, via ${ref.asin}`, atPrice: ref.atPrice > 0 ? ref.atPrice : null };
}
// The FBA fee from the size-tier table in Settings, for the weight and package size typed on the screen.
function npTierFee(settings, box) {
  const wt = parseFloat(box('n_wt').value);
  const dims = [parseFloat(box('n_l').value), parseFloat(box('n_w').value), parseFloat(box('n_h').value)];
  if (!(wt > 0)) return { err: 'Enter the weight, or give a reference ASIN.' };
  if (dims.some(dim => !(dim > 0))) return { err: 'Enter all three package dimensions, or give a reference ASIN.' };
  const tier = fbaTierFor(settings.tiers, wt, dims);
  if (!tier) return { err: `No size tier fits ${dims.join('×')}" at ${wt} lb — add a bigger tier in Settings.` };
  if (!(tier.fee > 0)) {
    return { err: `The "${tier.name}" tier has no fee yet — either fill it in from Amazon's rate card (Settings), `
      + `or give a reference ASIN above and skip the table entirely.` };
  }
  return { fee: tier.fee, src: `tier: ${tier.name}` };
}

/* ---------- the result card ---------- */
// The grey "asking Amazon" line under a screen's Calculate.
function npTellAsking(box) {
  box('nMsg').textContent = 'Asking Amazon for the fee…';
  box('nMsg').className = 'muted';
}
// A red message under a screen's Calculate.
function npShowError(text, box = $) {
  box('nMsg').textContent = text;
  box('nMsg').className = 'err';
}

// Fill a screen's result card from either way's result, every figure in the ₹ | $ chosen.
function npShowResult(result, box = $) {
  const show = usd => npMoney(usd, result.fx);
  box('nMsg').textContent = '';
  box('nMsg').className = 'muted';
  box('nResult').classList.remove('hide');
  if (result.mode === 'price') npShowPriceHero(result, box);
  else npShowCostHero(result, box);

  // --- the left card ---
  box('n_r_sugg').textContent = show(result.listPrice);
  box('n_r_suggNote').textContent = result.mode === 'price'
    ? `rounded up to a .99 dollar price · profit there ${show(result.listProfit)} (${pct(result.listProfit / result.listPrice)})`
    : 'your target, at a .99 price point';
  box('n_r_ref').textContent = show(result.referral);
  box('n_r_refpct').textContent = `(${pct(result.referral / result.price)})`;
  box('n_r_fba').textContent = show(result.fba);
  box('n_r_tier').textContent = `(${result.fbaSrc})`;
  box('n_r_prod').textContent = show(result.productUsd);
  box('n_r_fact').textContent = show(result.productUsd / result.bd);

  // --- where the money goes ---
  box('n_r_price').textContent = show(result.price);
  box('n_r_ref2').textContent = show(result.referral);
  box('n_r_fba2').textContent = show(result.fba);
  box('n_r_tacos').textContent = show(result.tacos);
  box('n_r_ret').textContent = show(result.ret);
  box('n_r_oh').textContent = show(result.oh);
  box('n_r_sal').textContent = show(result.sal);
  box('n_r_exp').textContent = show(result.totalExp);
  box('n_r_profit').textContent = show(result.profit);
  box('n_r_mar').textContent = `(${result.profitPct}%)`;
  box('n_r_landed').textContent = show(result.landed);
  box('n_r_ship').textContent = show(result.shipping);
  box('n_r_duty').textContent = show(result.duty);
  box('n_r_roi').textContent = result.landed > 0 ? pct(result.profit / result.landed) : '—';
}
// Find my cost's big figure: the product cost, or "Not viable" when the price leaves nothing for the goods.
function npShowCostHero(result, box) {
  const viable = result.productUsd > 0;
  box('nHero').className = 'hero' + (viable ? '' : ' bad');
  box('nHeroLbl').textContent = 'Product cost';
  box('nHeroBig').textContent = viable ? npMoney(result.productUsd, result.fx) : 'Not viable';
  box('nHeroSub').textContent = viable
    ? `max factory quote ${npMoney(result.productUsd / result.bd, result.fx)}`
    : `At ${npMoney(result.price, result.fx)} this cannot carry the fees + ${result.profitPct}% profit.`;
}
// Find my price's big figure: the exact target selling price, then the .99 price to list at and the profit there.
function npShowPriceHero(result, box) {
  box('nHero').className = 'hero';
  box('nHeroLbl').textContent = 'Target selling price';
  box('nHeroBig').textContent = npMoney(result.price, result.fx);
  box('nHeroSub').textContent = `list at ${npMoney(result.listPrice, result.fx)} → profit `
    + `${npMoney(result.listProfit, result.fx)} (${pct(result.listProfit / result.listPrice)})`;
}

/* ---------- the money chosen ---------- */
// The mark of the money chosen.
function npMark() {
  return NP_CURRENCY === 'inr' ? '₹' : '$';
}
// A money box's value in $ (the box holds the money chosen); NaN when blank. While the box still shows what the
// last ₹ | $ switch put there, its exact $ amount is used rather than the rounded figure on show.
function npBoxUsd(box, fx = npFx()) {
  if (box.dataset.shown === box.value) return Number(box.dataset.usd);
  const typed = parseFloat(box.value);
  return NP_CURRENCY === 'inr' ? typed / fx : typed;
}
// A screen's target selling price in $, to the cent (Amazon quotes fees at a price in cents); NaN when blank.
function npPriceUsd(box = $) {
  return Math.round(npBoxUsd(box('n_price')) * 100) / 100;
}
// Put a $ amount in a money box, in the money chosen, keeping the exact $ amount behind it (see npBoxUsd).
function npFillBox(box, usd, fx = npFx()) {
  box.value = (NP_CURRENCY === 'inr' ? usd * fx : usd).toFixed(2);
  box.dataset.usd = String(usd);
  box.dataset.shown = box.value;
}
// A $ amount shown in the money chosen.
function npMoney(usd, fx = npFx()) {
  return NP_CURRENCY === 'inr' ? money(usd * fx, '₹') : money(usd);
}
