/* New Product costing, both ways (src/app/research/costing-maths.js): Find my cost (selling price → product cost)
 * and Find my price (product cost → selling price), asked for by Ravi on 12 Dec 2026.
 *   node tests/new-product-test.js */
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'research', 'costing-maths.js'), 'utf8');
const M = new Function(SRC + '\n;return { baseDivisor, landedMult, costFromPrice, priceFromCost, priceWithFeeCheck, shareLeftOfPrice, profitAt, nextPrice99 };')();

let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };
const near = (a, b, within = 0.005) => Math.abs(a - b) <= within;

// The serving bowl Ravi costed on 12 Dec: Amazon's FBA fee via B01DF3D6L8, Serving Bowls referral 15%,
// 10% profit, the Settings defaults for the rest, shipping 5% of product cost.
function bowl(change) {
  return Object.assign({
    refPct: 15, fba: 5.06, tacosPct: 16, ohPct: 10, salPct: 10, profitPct: 10, retPct: 3,
    ship: { mode: 'pct', val: 5 }, duty: { mode: 'pct', val: 15 },
    bd: M.baseDivisor({ pm: 1.25, factoh: 10 }),
  }, change);
}

console.log('== Find my cost (today\'s screen, unchanged) ==');
const cost = M.costFromPrice(14.99, bowl());
ok('$14.99 leaves $0.76 for the goods, as the screen showed', near(cost.landed, 0.76, 0.01), cost.landed);
ok('the product cost is $0.66, as the screen showed', near(cost.productUsd, 0.66, 0.01), cost.productUsd);
ok('total expenses are $12.73, as the screen showed', near(cost.totalExp, 12.73, 0.01), cost.totalExp);
ok('the landed cost is product cost + shipping + duty', near(cost.landed, cost.productUsd + cost.shipping + cost.duty, 1e-9));

console.log('== Find my price ==');
const price = M.priceFromCost(cost.productUsd, bowl());
ok('the product cost found at $14.99 gives back $14.99', near(price.price, 14.99, 1e-9), price.price);
ok('the profit at that price is exactly the 10% asked', near(price.profit, 1.499, 1e-9), price.profit);
ok('the breakdown adds up: price = expenses + profit + landed', near(price.price, price.totalExp + price.profit + price.landed, 1e-9));
const dearer = M.priceFromCost(5, bowl());
ok('a dearer product needs a dearer price', dearer.price > price.price, dearer.price);
ok('…and still gives the profit % asked', near(dearer.profit / dearer.price, 0.10, 1e-9));
const fromZero = M.priceFromCost(0, bowl());
ok('a product that costs nothing still has to carry the FBA fee', near(fromZero.price, 5.06 / M.shareLeftOfPrice(bowl()), 1e-9), fromZero.price);

console.log('== flat $ freight ==');
const flat = bowl({ ship: { mode: 'usd', val: 0.4 }, duty: { mode: 'usd', val: 0.25 } });
const flatPrice = M.priceFromCost(2, flat);
ok('flat shipping and duty are added per unit, whatever the cost', flatPrice.shipping === 0.4 && flatPrice.duty === 0.25);
ok('with flat freight the cost comes back the same both ways', near(M.costFromPrice(flatPrice.price, flat).productUsd, 2, 1e-9));
const mixed = bowl({ ship: { mode: 'usd', val: 0.4 } });
ok('flat shipping with duty as a % comes back the same both ways', near(M.costFromPrice(M.priceFromCost(3, mixed).price, mixed).productUsd, 3, 1e-9));

console.log('== when no price works ==');
ok('profit + ads + overheads + salary + referral of 100% leaves nothing of the price', M.shareLeftOfPrice(bowl({ profitPct: 49 })) <= 0);
ok('99% still leaves a little', M.shareLeftOfPrice(bowl({ profitPct: 48 })) > 0);

console.log('== not viable at a price ==');
const tooCheap = M.costFromPrice(14.99, bowl({ profitPct: 20 }));
ok('at 20% profit $14.99 leaves less than nothing for the goods', tooCheap.landed < 0, tooCheap.landed);
ok('…and then shows no return loss rather than a minus one', tooCheap.ret === 0, tooCheap.ret);

console.log('== the .99 price point ==');
ok('14.20 lists at 14.99', near(M.nextPrice99(14.2), 14.99, 1e-9));
ok('14.99 stays 14.99', near(M.nextPrice99(14.99), 14.99, 1e-9));
ok('14.990000001 (float junk) stays 14.99', near(M.nextPrice99(14.990000001), 14.99, 1e-9));
ok('15.00 lists at 15.99', near(M.nextPrice99(15), 15.99, 1e-9));
ok('a price under a dollar lists at 0.99', near(M.nextPrice99(0.3), 0.99, 1e-9));

console.log('== profit at the listing price ==');
const exact = M.priceFromCost(1, bowl());
const listAt = M.nextPrice99(exact.price);
const listProfit = M.profitAt(listAt, 1, bowl());
ok('at the exact price the profit is the 10% asked', near(M.profitAt(exact.price, 1, bowl()), exact.profit, 1e-9));
ok('at the .99 price above it the profit is not less', listProfit >= exact.profit - 1e-9, listProfit + ' vs ' + exact.profit);

// A pretend Amazon for the FBA fee: answers from `answers` in turn and remembers the prices it was asked at.
function amazonFee(answers) {
  const asked = [];
  const feeAt = async price => { asked.push(price); return answers[asked.length - 1]; };
  return { feeAt, asked };
}

(async () => {
  console.log('== Find my price when the FBA fee depends on the price ==');
  const cost = 1;   // $1 product cost

  const tier = amazonFee([{ fee: 5.06, atPrice: null }]);
  const fromTier = await M.priceWithFeeCheck(cost, bowl(), tier.feeAt);
  ok('a size-tier fee (no price) is asked for once', tier.asked.length === 1, tier.asked);
  ok('…and prices with it', near(fromTier.result.price, M.priceFromCost(cost, bowl({ fba: 5.06 })).price, 1e-9));

  const exactFirst = M.priceFromCost(cost, bowl({ fba: 5.06 })).price;
  const same = amazonFee([{ fee: 5.06, atPrice: Math.round(exactFirst * 100) / 100 }]);
  await M.priceWithFeeCheck(cost, bowl(), same.feeAt);
  ok('a fee already quoted at the price found is not asked for again', same.asked.length === 1, same.asked);

  const moved = amazonFee([{ fee: 5.06, atPrice: 9.99 }, { fee: 5.5, atPrice: 15.84 }]);
  const handedIn = bowl({ fba: 0 });
  const repriced = await M.priceWithFeeCheck(cost, handedIn, moved.feeAt);
  ok('a fee quoted at another price is asked for again — once', moved.asked.length === 2, moved.asked);
  ok('…at the price found, in cents', near(moved.asked[1], Math.round(exactFirst * 100) / 100, 1e-9), moved.asked[1]);
  ok('…and the price uses the new fee', near(repriced.result.price, M.priceFromCost(cost, bowl({ fba: 5.5 })).price, 1e-9)
    && repriced.result.fba === 5.5 && repriced.fee.fee === 5.5);
  ok('the costing handed in is not changed', handedIn.fba === 0, handedIn.fba);

  const firstFails = amazonFee([{ err: 'Reference ASIN: not found' }]);
  ok('a failed first lookup comes back as the error', (await M.priceWithFeeCheck(cost, bowl(), firstFails.feeAt)).err === 'Reference ASIN: not found');
  const secondFails = amazonFee([{ fee: 5.06, atPrice: 9.99 }, { err: 'Reference ASIN: Amazon is busy' }]);
  ok('a failed second lookup comes back as the error', (await M.priceWithFeeCheck(cost, bowl(), secondFails.feeAt)).err === 'Reference ASIN: Amazon is busy');

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
