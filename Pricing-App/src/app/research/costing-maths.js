/* ================= RESEARCH · COSTING MATHS: the reverse costing the costing screens share =================
 * Screens: New Product (Calculate, both ways) and Settings (the "Landed = product cost × …" note under the fee
 * tables).
 * Does: turns the Settings percentages into the two multipliers of the costing — baseDivisor (product cost ÷ it
 * = base cost, i.e. P.M × factory overhead) and landedMult (product cost × it = landed cost, i.e. shipping and
 * duty) — and works one product's costing in either direction: costFromPrice (from the selling price down to
 * the product cost, "Find my cost") and priceFromCost (from the product cost up to the selling price, "Find
 * my price"). Both give the same breakdown, so the result card shows either one. priceWithFeeCheck prices when
 * the FBA fee itself depends on the price. profitAt gives the profit at a listing price for a known cost, and
 * nextPrice99 the .99 price point at or above a price.
 * Errors: none raised here — plain maths. The screen checks the inputs and says what is wrong; a fee lookup's
 * { err } is passed back to it unchanged.
 * Main functions: baseDivisor, landedMult, costFromPrice, priceFromCost, priceWithFeeCheck, shareLeftOfPrice,
 * profitAt, nextPrice99. */

/* ---------- the multipliers (mirrors the Apps Script / their sheet) ---------- */
// Shipping is a % of PRODUCT cost, but duty is a % of BASE cost (before ×factory-OH and ×P.M),
// so duty must be re-expressed against product cost before the two can be added. With their
// defaults this gives 1 + .30 + .15/1.375 = 1.409091 — the exact multiplier in their own sheet.
// Divide the product cost by this to get the base (factory) cost: P.M (markup ×, 1 when blank) × (1 + factory
// overhead %). 1 when that is not a positive number.
function baseDivisor(settings) {
  const divisor = (settings.pm || 1) * (1 + settings.factoh / 100);
  return divisor > 0 ? divisor : 1;
}
// Multiply the product cost by this to get the landed cost: 1 + shipping % + duty % (duty re-expressed
// against the product cost, see the note above).
function landedMult(settings) {
  return 1 + settings.ship / 100 + (settings.duty / 100) / baseDivisor(settings);
}

/* ---------- one product's costing, both ways ----------
 * `costing` is what the New Product form holds, all money in $ per unit:
 *   { refPct, fba, tacosPct, ohPct, salPct, profitPct, retPct,   — referral, TACOS, Amazon OH, salary, profit
 *                                                                   are % of the selling price; return loss is
 *                                                                   % of the landed cost
 *     ship: { mode: 'pct' | 'usd', val },                         — % of product cost, or a flat $ per unit
 *     duty: { mode: 'pct' | 'usd', val },                         — % of base cost, or a flat $ per unit
 *     bd }                                                        — baseDivisor of the settings in use
 * Both directions return the same breakdown: { price, referral, fba, tacos, oh, sal, profit, ret, totalExp,
 * landed, shipping, duty, productUsd }. */

// Find my cost: from the selling price, take off every expense and the profit; what is left is the landed
// cost, and taking off shipping and duty gives the product cost.
function costFromPrice(price, costing) {
  const shares = priceShares(price, costing);
  const otherExp = shares.referral + costing.fba + shares.tacos + shares.oh + shares.sal;   // all but return loss
  const base = price - otherExp - shares.profit;
  // Return loss is charged on the landed cost (the goods you actually risk on a return), which is itself
  // what is left after the return loss — so solve the loop: landed = base / (1 + retPct/100). When nothing is
  // left (not viable) there are no goods to lose, so no return loss — rather than a minus figure.
  const landed = base > 0 ? base / (1 + costing.retPct / 100) : base;
  const ret = landed > 0 ? landed * costing.retPct / 100 : 0;
  // Landed = product cost × (1 + the % freight) + the flat $ freight; solve that for the product cost.
  const productUsd = (landed - freightFlat(costing)) / freightMult(costing);
  return { price, ...shares, fba: costing.fba, ret, totalExp: otherExp + ret, landed,
    ...freightOn(productUsd, costing), productUsd };
}

// Find my price: from the product cost, add shipping and duty to get the landed cost, then find the price whose
// fees, ads, overheads, salary and profit leave exactly that landed cost plus its return loss:
//   price × shareLeftOfPrice = FBA + landed × (1 + return loss %).
// Only call it when shareLeftOfPrice is above 0 — otherwise no price can carry those percentages.
function priceFromCost(productUsd, costing) {
  const freight = freightOn(productUsd, costing);
  const landed = productUsd + freight.shipping + freight.duty;
  const price = (costing.fba + landed * (1 + costing.retPct / 100)) / shareLeftOfPrice(costing);
  return costFromPrice(price, costing);   // the same breakdown at that price, so both ways read alike
}

// Find my price when the FBA fee depends on the price (Amazon's FBA fees have price bands): price with the fee
// on hand, and if it was quoted at another price, ask again at the price found and price once more with that
// fee. `feeAt(price)` gives { fee, atPrice } or { err } — a price that is not a number means "the fee you have
// now"; atPrice null means the fee does not depend on a price (the size-tier table). Returns { fee, result }
// (result = priceFromCost's breakdown) or the lookup's { err }.
async function priceWithFeeCheck(productUsd, costing, feeAt) {
  let fee = await feeAt(NaN);
  if (fee.err) return fee;
  let result = priceFromCost(productUsd, { ...costing, fba: fee.fee });
  if (fee.atPrice != null && Math.abs(fee.atPrice - result.price) >= 0.01) {
    fee = await feeAt(Math.round(result.price * 100) / 100);
    if (fee.err) return fee;
    result = priceFromCost(productUsd, { ...costing, fba: fee.fee });
  }
  return { fee, result };
}

// The part of every selling-price dollar NOT taken by referral, TACOS, Amazon OH, salary and profit. At 0 or
// below, those percentages alone eat the whole price and no price works.
function shareLeftOfPrice(costing) {
  return 1 - (costing.refPct + costing.tacosPct + costing.ohPct + costing.salPct + costing.profitPct) / 100;
}

// The profit per unit when a product of known cost is listed at `price` (e.g. the .99 price point above the
// exact price): the price less its fees, ads, overheads, salary, the FBA fee and the landed cost with its
// return loss.
function profitAt(price, productUsd, costing) {
  const shares = priceShares(price, costing);
  const freight = freightOn(productUsd, costing);
  const landed = productUsd + freight.shipping + freight.duty;
  return price - shares.referral - shares.tacos - shares.oh - shares.sal - costing.fba
    - landed * (1 + costing.retPct / 100);
}

// The .99 price point at or above `price` — the price you would list at so the profit is not less than asked
// (14.20 → 14.99, 14.99 → 14.99, 15.00 → 15.99). Rounded to cents first so float junk cannot skip a step.
function nextPrice99(price) {
  const cents = Math.round(price * 100);
  return Math.max(Math.ceil((cents - 99) / 100), 0) + 0.99;
}

// The expenses (and the profit) that are a % of the selling price.
function priceShares(price, costing) {
  return {
    referral: price * costing.refPct / 100,
    tacos: price * costing.tacosPct / 100,     // advertising (TACoS)
    oh: price * costing.ohPct / 100,           // Amazon OH (overheads)
    sal: price * costing.salPct / 100,         // employee salaries
    profit: price * costing.profitPct / 100,   // the profit wanted
  };
}
// Shipping and duty in $ for a product cost: each a % (of product cost / of base cost) or a flat $ per unit.
function freightOn(productUsd, costing) {
  return {
    shipping: costing.ship.mode === 'usd' ? costing.ship.val : productUsd * costing.ship.val / 100,
    duty: costing.duty.mode === 'usd' ? costing.duty.val : productUsd * (costing.duty.val / 100) / costing.bd,
  };
}
// Landed cost per $ of product cost, from the freight given as a % (duty re-expressed against product cost).
function freightMult(costing) {
  return 1 + (costing.ship.mode === 'pct' ? costing.ship.val / 100 : 0)
    + (costing.duty.mode === 'pct' ? (costing.duty.val / 100) / costing.bd : 0);
}
// The freight given as a flat $ per unit.
function freightFlat(costing) {
  return (costing.ship.mode === 'usd' ? costing.ship.val : 0) + (costing.duty.mode === 'usd' ? costing.duty.val : 0);
}
