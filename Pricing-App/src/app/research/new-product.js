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
 * Main functions: fillNewDefaults, freightHints, npShowRefInfo, npSetMode, npSetCurrency, npLoadRate, npFx,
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
let NP_RATE = null;                                      // today's dollar rate { inr, date } once Frankfurter answers
let NP_RATE_STATE = 'idle';                              // 'idle' → 'asking' → 'live' or 'failed'

// Fill the form's percentages, freight and P.M from SET (loadSettings calls this after sign-in), then the
// freight hints.
function fillNewDefaults() {
  $('n_margin').value = SET.profit;
  $('n_sal').value = SET.salary;
  $('n_ret').value = SET.return;
  $('n_ship').value = SET.ship;
  $('n_duty').value = SET.duty;
  $('n_tacos').value = String(SET.tacos);
  $('n_oh').value = String(SET.oh);
  $('n_pm').value = String(SET.pm);
  freightHints();
}
// The little grey hint after each freight label follows its % / per-unit mode and the money chosen.
function freightHints() {
  const perUnit = `(${npMark()} per unit)`;
  $('n_shipHint').textContent = $('n_shipMode').value === 'usd' ? perUnit : '(% of product cost)';
  $('n_dutyHint').textContent = $('n_dutyMode').value === 'usd' ? perUnit : '(% of base cost)';
}
// Each freight mode dropdown (% / per unit) refreshes its hint.
$('n_shipMode').addEventListener('change', freightHints);
$('n_dutyMode').addEventListener('change', freightHints);

/**
 * Pull the reference product from Amazon and fill the form from it: category (as Amazon's OWN
 * referral rate, not a table lookup), weight, and the exact FBA fee. Quoted AT the target price,
 * because the referral fee — and some FBA weight/price bands — move with the price.
 */
$('n_fetch').onclick = async () => {
  const linkOrAsin = $('n_ref').value.trim();
  const info = $('n_refInfo');
  // may be blank → we auto-fill it from the product's live price; in Find my price there is no price yet
  const price = NP_MODE === 'cost' ? npPriceUsd() : NaN;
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
    const round2 = x => Math.round(x * 100) / 100;   // Amazon's catalog dims carry float junk (15.15999998…) — clamp to 2dp
    // Auto-fill the target price from the product's live price when the field is blank. It stays a normal
    // input, so the user can overwrite it (Calculate re-checks the fees at the final price).
    if (!(price > 0) && data.price > 0) npFillBox($('n_price'), data.price);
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
    if (data.weight > 0) $('n_wt').value = round2(data.weight);
    // Package size — for the seller's reference only (with a ref ASIN the fee comes from Amazon, so the
    // tier table is skipped). Fill L/W/H so the numbers show where dimensions live.
    if (data.dims && data.dims.l > 0) {
      $('n_l').value = round2(data.dims.l);
      $('n_w').value = round2(data.dims.w);
      $('n_h').value = round2(data.dims.h);
    }
    syncCatSelect();                       // adds + selects the Auto option
    if (NREF.refPct != null) $('n_cat').selectedIndex = 0;
    npShowRefInfo();
  } catch (e) {
    NREF = null;
    syncCatSelect();
    info.className = 'err';
    info.textContent = String(e.message || e);
  }
  // --- back to normal ---
  $('n_fetch').disabled = false;
  $('n_fetch').textContent = 'Fetch details';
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
  const round2 = x => Math.round(x * 100) / 100;
  const dims = NREF.dims && NREF.dims.l > 0
    ? `${round2(NREF.dims.l)}×${round2(NREF.dims.w)}×${round2(NREF.dims.h)} ${NREF.dims.unit || 'in'}` : 'size unknown';
  const facts = [
    NREF.atPrice > 0 ? 'priced ' + npMoney(NREF.atPrice) : null,
    NREF.category || 'category unknown',
    'referral ' + (NREF.refPct != null ? NREF.refPct.toFixed(1) + '%' : '—'),
    'FBA ' + npMoney(NREF.fba),
    NREF.weight ? round2(NREF.weight) + ' lb' : 'weight unknown',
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

/* ---------- Find my cost | Find my price, and ₹ | $ ---------- */
// Switch what Calculate works out. In Find my price the selling price is the answer, so the product cost box
// takes its place. The result on show answered the other question, so it goes.
function npSetMode(mode) {
  NP_MODE = mode;
  $('npModeCost').classList.toggle('on', mode === 'cost');
  $('npModePrice').classList.toggle('on', mode === 'price');
  $('n_priceBox').classList.toggle('hide', mode === 'price');
  $('n_costBox').classList.toggle('hide', mode === 'cost');
  $('nResult').classList.add('hide');
  $('nMsg').textContent = '';
  NP_LAST = null;
  npShowRefInfo();
}

// Switch the money of every money box and of the result. What is already typed is converted at the dollar rate
// in use, so it still means the same money; %, weight, size and P.M are not money and stay as they are. Each box
// keeps its exact $ amount, so ₹250 → $2.78 → back gives ₹250.00, not ₹250.20.
function npSetCurrency(currency) {
  if (currency === NP_CURRENCY) return;
  const fx = npFx();
  npMoneyBoxes().forEach(box => {
    const usd = npBoxUsd(box, fx);   // read in the money still chosen
    if (!(usd > 0)) return;
    box.value = (currency === 'usd' ? usd : usd * fx).toFixed(2);
    box.dataset.usd = String(usd);
    box.dataset.shown = box.value;
  });
  NP_CURRENCY = currency;
  try {
    localStorage.setItem(NP_CURRENCY_KEY, currency);
  } catch (e) {
    console.warn('New Product: could not remember the ₹ | $ choice on this computer —', e);
  }
  npShowCurrency();
  npShowRefInfo();
  if (NP_LAST) npShowResult(NP_LAST);
}
// The boxes that hold money: the selling price, the product cost, and shipping / duty when they are per unit.
function npMoneyBoxes() {
  const boxes = [$('n_price'), $('n_cost')];
  if ($('n_shipMode').value === 'usd') boxes.push($('n_ship'));
  if ($('n_dutyMode').value === 'usd') boxes.push($('n_duty'));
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
// Show the money chosen on the switch, the money boxes' labels and the per-unit freight choices.
function npShowCurrency() {
  const mark = npMark();
  $('npCurInr').classList.toggle('on', NP_CURRENCY === 'inr');
  $('npCurUsd').classList.toggle('on', NP_CURRENCY === 'usd');
  $('n_priceCur').textContent = mark;
  $('n_costCur').textContent = mark;
  $('n_shipMode').options[1].textContent = `${mark} / unit`;
  $('n_dutyMode').options[1].textContent = `${mark} / unit`;
  freightHints();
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
npShowCurrency();

/* ---------- Calculate ---------- */
$('nGo').onclick = async () => {
  $('nGo').disabled = true;
  try {
    const asked = NP_MODE;
    const result = asked === 'price' ? await npFindPrice() : await npFindCost();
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
async function npFindCost() {
  const price = npPriceUsd();
  if (!(price > 0)) return { err: 'Enter a target selling price.' };
  const settings = npSettings();
  const costing = npCostingFromForm(settings);
  if (!(costing.refPct >= 0)) return { err: 'Pick a category (add one in Settings if the list is empty).' };
  const fee = await npFbaFee(price, settings);
  if (fee.err) return fee;
  costing.fba = fee.fee;
  return { mode: 'cost', fx: settings.fx, bd: costing.bd, profitPct: costing.profitPct, fbaSrc: fee.src,
    listPrice: suggestPrice(price), ...costFromPrice(price, costing) };
}

// Find my price: from the product cost typed in to the selling price that carries every expense and the profit
// asked, and the .99 price to list at with the profit there (priceWithFeeCheck re-asks Amazon for the FBA fee
// when the price found is not the one it was quoted at).
async function npFindPrice() {
  const settings = npSettings();
  const productUsd = npBoxUsd($('n_cost'), settings.fx);
  if (!(productUsd > 0)) return { err: `Enter the product cost in ${npMark()}.` };
  const costing = npCostingFromForm(settings);
  if (!(costing.refPct >= 0)) return { err: 'Pick a category (add one in Settings if the list is empty).' };
  if (shareLeftOfPrice(costing) <= 0) {
    return { err: `Referral, TACOS, Amazon overheads, salary and profit come to `
      + `${Math.round((1 - shareLeftOfPrice(costing)) * 100)}% of the price, so no price can carry them. `
      + `Lower the profit or TACOS.` };
  }
  const priced = await priceWithFeeCheck(productUsd, costing, price => npFbaFee(price, settings));
  if (priced.err) return priced;
  const listPrice = nextPrice99(priced.result.price);
  return { mode: 'price', fx: settings.fx, bd: costing.bd, profitPct: costing.profitPct, fbaSrc: priced.fee.src,
    listPrice, listProfit: profitAt(listPrice, productUsd, { ...costing, fba: priced.fee.fee }), ...priced.result };
}

// The Settings in use, with the P.M typed on this screen and the dollar rate in use.
function npSettings() {
  const settings = { ...readSettings() };
  settings.pm = parseFloat($('n_pm').value) || settings.pm;
  settings.fx = npFx();
  return settings;
}
// The form as a costing in $ (see costing-maths.js); the FBA fee is filled in by the caller. Referral always
// comes from the category picked — not from the reference product, which may well sit in a different category.
function npCostingFromForm(settings) {
  const num = id => parseFloat($(id).value) || 0;
  // A freight box holds a % or, per unit, money in the ₹ | $ chosen.
  const freight = (valueId, modeId) => {
    const mode = $(modeId).value;
    return { mode, val: mode === 'usd' ? npBoxUsd($(valueId), settings.fx) || 0 : num(valueId) };
  };
  return {
    refPct: parseFloat($('n_cat').value), fba: 0,
    tacosPct: num('n_tacos'), ohPct: num('n_oh'), salPct: num('n_sal'), profitPct: num('n_margin'), retPct: num('n_ret'),
    ship: freight('n_ship', 'n_shipMode'),
    duty: freight('n_duty', 'n_dutyMode'),
    bd: baseDivisor(settings),
  };
}

// The FBA fee at a $ `price`: { fee, src, atPrice } or { err } to show. A reference ASIN wins — it is Amazon's
// own quote for a product of that size, surcharges and all, so it beats any hand-kept rate table; the size-tier
// table is the fallback when there is no comparable product. A price that is not a number takes the fee Fetch
// details already has, or else Amazon's quote at the product's live price.
async function npFbaFee(price, settings) {
  const refAsin = $('n_ref').value.trim();
  if (!refAsin) return npTierFee(settings);
  // Reuse what Fetch details pulled, but only if it was quoted at this price: FBA fees have price bands, so a fee
  // fetched at $20 can be wrong at $60.
  let ref = NREF && (!(price > 0) || NREF.atPrice === price) ? NREF : null;
  if (!ref) {
    $('nMsg').textContent = 'Asking Amazon for the fee…';
    $('nMsg').className = 'muted';
    $('nGo').innerHTML = '<span class="spin"></span>…';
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
// The FBA fee from the size-tier table in Settings, for the weight and package size typed in.
function npTierFee(settings) {
  const wt = parseFloat($('n_wt').value);
  const dims = [parseFloat($('n_l').value), parseFloat($('n_w').value), parseFloat($('n_h').value)];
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
// A red message under Calculate.
function npShowError(text) {
  $('nMsg').textContent = text;
  $('nMsg').className = 'err';
}

// Fill the result card from either way's result, every figure in the ₹ | $ chosen.
function npShowResult(result) {
  const show = usd => npMoney(usd, result.fx);
  $('nMsg').textContent = '';
  $('nMsg').className = 'muted';
  $('nResult').classList.remove('hide');
  if (result.mode === 'price') {
    npFillBox($('n_price'), result.listPrice, result.fx);   // the price to list at, ready for Find my cost
    npShowPriceHero(result);
  } else {
    npShowCostHero(result);
  }

  // --- the left card ---
  $('n_r_sugg').textContent = show(result.listPrice);
  $('n_r_suggNote').textContent = result.mode === 'price'
    ? `rounded up to a .99 dollar price · profit there ${show(result.listProfit)} (${pct(result.listProfit / result.listPrice)})`
    : 'your target, at a .99 price point';
  $('n_r_ref').textContent = show(result.referral);
  $('n_r_refpct').textContent = `(${pct(result.referral / result.price)})`;
  $('n_r_fba').textContent = show(result.fba);
  $('n_r_tier').textContent = `(${result.fbaSrc})`;
  $('n_r_prod').textContent = show(result.productUsd);
  $('n_r_fact').textContent = show(result.productUsd / result.bd);

  // --- where the money goes ---
  $('n_r_price').textContent = show(result.price);
  $('n_r_ref2').textContent = show(result.referral);
  $('n_r_fba2').textContent = show(result.fba);
  $('n_r_tacos').textContent = show(result.tacos);
  $('n_r_ret').textContent = show(result.ret);
  $('n_r_oh').textContent = show(result.oh);
  $('n_r_sal').textContent = show(result.sal);
  $('n_r_exp').textContent = show(result.totalExp);
  $('n_r_profit').textContent = show(result.profit);
  $('n_r_mar').textContent = `(${result.profitPct}%)`;
  $('n_r_landed').textContent = show(result.landed);
  $('n_r_ship').textContent = show(result.shipping);
  $('n_r_duty').textContent = show(result.duty);
  $('n_r_roi').textContent = result.landed > 0 ? pct(result.profit / result.landed) : '—';
}
// Find my cost's big figure: the product cost, or "Not viable" when the price leaves nothing for the goods.
function npShowCostHero(result) {
  const viable = result.productUsd > 0;
  $('nHero').className = 'hero' + (viable ? '' : ' bad');
  $('nHeroLbl').textContent = 'Product cost';
  $('nHeroBig').textContent = viable ? npMoney(result.productUsd, result.fx) : 'Not viable';
  $('nHeroSub').textContent = viable
    ? `max factory quote ${npMoney(result.productUsd / result.bd, result.fx)}`
    : `At ${npMoney(result.price, result.fx)} this cannot carry the fees + ${result.profitPct}% profit.`;
}
// Find my price's big figure: the exact target selling price, then the .99 price to list at and the profit there.
function npShowPriceHero(result) {
  $('nHero').className = 'hero';
  $('nHeroLbl').textContent = 'Target selling price';
  $('nHeroBig').textContent = npMoney(result.price, result.fx);
  $('nHeroSub').textContent = `list at ${npMoney(result.listPrice, result.fx)} → profit `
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
// The target selling price box in $, to the cent (Amazon quotes fees at a price in cents); NaN when blank.
function npPriceUsd() {
  return Math.round(npBoxUsd($('n_price')) * 100) / 100;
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
