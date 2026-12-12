/* New Product screen (src/app/research/new-product.js on top of costing-maths.js) with a pretend page and a
 * pretend Amazon: the Find my cost | Find my price switch and the ₹ | $ switch Ravi asked for on 12 Dec 2026.
 *   node tests/new-product-screen-test.js */
const fs = require('fs'), path = require('path');
const R = f => fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'research', f), 'utf8');
const SRC = R('costing-maths.js') + '\n' + R('new-product.js');

let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };

const FX = 89.6;   // the Settings rate in these tests

// A pretend page element: enough of the real one for this screen.
function element(id) {
  const classes = new Set(id === 'nResult' || id === 'n_costBox' ? ['hide'] : []);
  return {
    id, value: '', textContent: '', innerHTML: '', className: '', disabled: false, selectedIndex: 0, children: [], dataset: {},
    options: [{ textContent: '% of cost' }, { textContent: '$ / unit' }],
    classList: {
      add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c),
      toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)),
    },
    listeners: {},
    addEventListener(ev, fn) { this.listeners[ev] = fn; },
    replaceChildren(...kids) { this.children = kids; },
  };
}

// Load the screen. `amazon(asin, price)` answers callApi; `remembered` is the ₹ | $ choice already on this computer.
function openScreen({ amazon, remembered } = {}) {
  const els = {};
  const el = id => els[id] || (els[id] = element(id));
  const store = remembered ? { 'sellora.newProduct.currency': remembered } : {};
  const asked = [];
  const ctx = {
    $: el,
    SET: { profit: 10, salary: 10, return: 3, ship: 5, duty: 15, tacos: 16, oh: 10, pm: 1.25 },
    readSettings: () => ({ fx: FX, pm: 1.25, factoh: 10, tiers: [] }),
    money: (n, c = '$') => (n < 0 ? '-' : '') + c + Math.abs(n).toFixed(2),
    pct: n => (n * 100).toFixed(1) + '%',
    callApi: async (asin, price) => { asked.push(price); return amazon(asin, price); },
    syncCatSelect: () => {},
    fbaTierFor: () => ({ name: 'Large standard', fee: 5.06 }),
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } },
    document: { createElement: tag => ({ tag, textContent: '' }) },
    fetchUsdRate: async () => { throw new Error('the tests hand npLoadRate a pretend rate'); },
    console,
  };
  const api = new Function(...Object.keys(ctx), SRC + '\n;return { getMode: () => NP_MODE, getRef: () => NREF, npLoadRate };')(...Object.values(ctx));
  return Object.assign(api, { el, store, asked });
}
// The serving bowl Ravi costed: 10% profit, Settings defaults, shipping 5% of product cost, a 0.46 lb box.
function fillBowl(screen) {
  const values = { n_margin: 10, n_tacos: 16, n_oh: 10, n_sal: 10, n_ret: 3, n_ship: 5, n_duty: 15, n_pm: 1.25,
    n_wt: 0.46, n_l: 6.3, n_w: 6.18, n_h: 2.87 };
  for (const [id, value] of Object.entries(values)) screen.el(id).value = String(value);
  screen.el('n_cat').value = '15';
  screen.el('n_shipMode').value = 'pct';
  screen.el('n_dutyMode').value = 'pct';
}
const calculate = screen => screen.el('nGo').onclick();
const click = (screen, id) => screen.el(id).onclick();

(async () => {
  console.log('== opening the screen ==');
  const fresh = openScreen();
  ok('with nothing remembered it opens in ₹', fresh.el('npCurInr').classList.contains('on') && fresh.el('n_priceCur').textContent === '₹');
  ok('…and the per-unit freight choice reads ₹ / unit', fresh.el('n_shipMode').options[1].textContent === '₹ / unit');
  const remembered = openScreen({ remembered: 'usd' });
  ok('a remembered $ choice opens in $', remembered.el('npCurUsd').classList.contains('on') && remembered.el('n_costCur').textContent === '$');

  console.log('== Find my cost, in $ then ₹ ==');
  const s = openScreen({ remembered: 'usd' });
  fillBowl(s);
  s.el('n_price').value = '14.99';
  await calculate(s);
  ok('$14.99 gives a $0.66 product cost', s.el('nHeroBig').textContent === '$0.66', s.el('nHeroBig').textContent);
  click(s, 'npCurInr');
  ok('switching to ₹ converts the selling price typed', s.el('n_price').value === (14.99 * FX).toFixed(2), s.el('n_price').value);
  ok('…leaves the profit %, weight, size, % freight and P.M alone',
    s.el('n_margin').value === '10' && s.el('n_wt').value === '0.46' && s.el('n_l').value === '6.3'
    && s.el('n_ship').value === '5' && s.el('n_pm').value === '1.25');
  ok('…redraws the result in ₹', s.el('nHeroBig').textContent === '₹' + (0.6585 * FX).toFixed(2).slice(0, -1) + s.el('nHeroBig').textContent.slice(-1)
    && s.el('n_r_price').textContent.startsWith('₹') && !/\$/.test(s.el('n_r_landed').textContent), s.el('nHeroBig').textContent);
  ok('…and is remembered on this computer', s.store['sellora.newProduct.currency'] === 'inr');
  await calculate(s);
  ok('calculating again in ₹ gives the same product cost', Math.abs(parseFloat(s.el('nHeroBig').textContent.slice(1)) - 0.6585 * FX) < 0.5, s.el('nHeroBig').textContent);
  ok('every figure is in ₹, the selling price too', ['n_r_sugg', 'n_r_ref', 'n_r_fba', 'n_r_prod', 'n_r_fact', 'n_r_price', 'n_r_exp', 'n_r_profit']
    .every(id => s.el(id).textContent.startsWith('₹')));

  console.log('== shipping and duty per unit are money ==');
  s.el('n_shipMode').value = 'usd';
  s.el('n_ship').value = '35.84';   // ₹35.84 per unit = $0.40
  click(s, 'npCurUsd');
  ok('shipping per unit converts ₹ → $', s.el('n_ship').value === '0.40', s.el('n_ship').value);
  ok('duty as a % of base stays as it is', s.el('n_duty').value === '15');
  ok('the hint says $ per unit', s.el('n_shipHint').textContent === '($ per unit)', s.el('n_shipHint').textContent);
  await calculate(s);
  ok('the flat shipping is costed in $', s.el('n_r_ship').textContent === '$0.40', s.el('n_r_ship').textContent);
  s.el('n_shipMode').value = 'pct';
  s.el('n_ship').value = '5';

  console.log('== Find my price ==');
  click(s, 'npModePrice');
  ok('the product cost box takes the selling price box\'s place',
    s.el('n_priceBox').classList.contains('hide') && !s.el('n_costBox').classList.contains('hide'));
  ok('the old result goes', s.el('nResult').classList.contains('hide'));
  click(s, 'npCurInr');
  s.el('n_cost').value = (0.6585 * FX).toFixed(2);
  await calculate(s);
  ok('the big box is titled Target selling price', s.el('nHeroLbl').textContent === 'Target selling price');
  ok('…and shows about ₹1,343 (= $14.99) in ₹', Math.abs(parseFloat(s.el('nHeroBig').textContent.slice(1)) - 14.99 * FX) < 1, s.el('nHeroBig').textContent);
  ok('the .99 listing price is in ₹ only', s.el('n_r_sugg').textContent.startsWith('₹') && !/\$/.test(s.el('n_r_sugg').textContent));
  ok('the hidden price box gets the listing price, in ₹', s.el('n_price').value === (14.99 * FX).toFixed(2), s.el('n_price').value);
  s.el('n_cost').value = '';
  await calculate(s);
  ok('no product cost: a red message in the money chosen', s.el('nMsg').className === 'err' && /in ₹/.test(s.el('nMsg').textContent));
  click(s, 'npModeCost');
  ok('back to Find my cost: the price box returns', !s.el('n_priceBox').classList.contains('hide') && s.el('n_costBox').classList.contains('hide'));

  console.log('== switching ₹ → $ → ₹ gives back what was typed ==');
  const t = openScreen({ remembered: 'inr' });
  fillBowl(t);
  click(t, 'npModePrice');
  t.el('n_cost').value = '250';
  click(t, 'npCurUsd');
  ok('₹250 shows as $2.79', t.el('n_cost').value === (250 / FX).toFixed(2), t.el('n_cost').value);
  click(t, 'npCurInr');
  ok('…and back as ₹250.00, not a few paise off', t.el('n_cost').value === '250.00', t.el('n_cost').value);
  click(t, 'npCurUsd');
  await calculate(t);
  const inUsd = t.el('nHeroBig').textContent;
  click(t, 'npCurInr');
  await calculate(t);
  ok('calculating in $ then in ₹ prices the very same cost', Math.abs(parseFloat(t.el('nHeroBig').textContent.replace(/[₹,]/g, '')) / FX
    - parseFloat(inUsd.slice(1))) < 0.006, inUsd + ' vs ' + t.el('nHeroBig').textContent);
  click(t, 'npCurUsd');
  t.el('n_cost').value = '3';   // typed over after the switch: that is the amount now
  await calculate(t);
  ok('a value typed over after a switch is read as typed', t.el('n_r_prod').textContent === '$3.00', t.el('n_r_prod').textContent);

  console.log('== today\'s dollar rate ==');
  const LIVE = 92.42;
  const d = openScreen({ remembered: 'usd' });
  fillBowl(d);
  let rateAsks = 0;
  let giveRate;
  const loading = d.npLoadRate(() => { rateAsks++; return new Promise(resolve => { giveRate = resolve; }); });
  ok('while asking, the line says the Settings rate is in use', /\$1 = ₹89\.60 · Settings rate \(getting today's rate…\)/.test(d.el('npRate').textContent), d.el('npRate').textContent);
  d.npLoadRate(() => { rateAsks++; return Promise.resolve(null); });
  ok('asks only once per visit', rateAsks === 1, rateAsks);
  giveRate({ inr: LIVE, date: '2026-12-11' });
  await loading;
  ok('once it comes, the line shows today\'s rate and its day', d.el('npRate').textContent === '$1 = ₹92.42 · today\'s rate, 11 Dec', d.el('npRate').textContent);
  d.el('n_price').value = '14.99';
  click(d, 'npCurInr');
  ok('switching to ₹ converts at today\'s rate', d.el('n_price').value === (14.99 * LIVE).toFixed(2), d.el('n_price').value);
  await calculate(d);
  ok('the result is worked out at today\'s rate', Math.abs(parseFloat(d.el('n_r_price').textContent.slice(1)) - 14.99 * LIVE) < 0.02, d.el('n_r_price').textContent);
  const down = openScreen({ remembered: 'inr' });
  fillBowl(down);
  await down.npLoadRate(async () => null);
  ok('when it can\'t be had, the line says so and the Settings rate is used', down.el('npRate').textContent === '$1 = ₹89.60 · Settings rate (today\'s rate could not be fetched)', down.el('npRate').textContent);
  down.el('n_price').value = (14.99 * FX).toFixed(2);
  await calculate(down);
  ok('…and the result uses the Settings rate', Math.abs(parseFloat(down.el('n_r_price').textContent.slice(1)) - 14.99 * FX) < 0.02, down.el('n_r_price').textContent);

  console.log('== Find my price with a reference ASIN (pretend Amazon) ==');
  const a = openScreen({ remembered: 'usd', amazon: (asin, price) => ({ asin: 'B01DF3D6L8', fba: price > 0 ? 5.06 : 4.8, price: price > 0 ? price : 9.99 }) });
  fillBowl(a);
  a.el('n_ref').value = 'B01DF3D6L8';
  click(a, 'npModePrice');
  a.el('n_cost').value = '0.66';
  await calculate(a);
  ok('Amazon is asked at its live price, then again at the price found', a.asked.length === 2 && isNaN(a.asked[0]) && a.asked[1] > 14, a.asked);
  ok('the price uses the fee at the price found', a.el('n_r_fba').textContent === '$5.06', a.el('n_r_fba').textContent);

  console.log('== switching over while Amazon is answering ==');
  let answer;
  const slow = openScreen({ remembered: 'usd', amazon: () => new Promise(resolve => { answer = resolve; }) });
  fillBowl(slow);
  slow.el('n_ref').value = 'B01DF3D6L8';
  click(slow, 'npModePrice');
  slow.el('n_cost').value = '0.66';
  const waiting = calculate(slow);
  click(slow, 'npModeCost');
  answer({ asin: 'B01DF3D6L8', fba: 5.06, price: 14.99 });
  await new Promise(r => setTimeout(r, 0));
  answer({ asin: 'B01DF3D6L8', fba: 5.06, price: 14.99 });
  await waiting;
  ok('the price answer is not painted on Find my cost', slow.el('nResult').classList.contains('hide') && slow.el('nHeroLbl').textContent === '');

  console.log('== the reference product line ==');
  const r = openScreen({ remembered: 'inr', amazon: () => ({ asin: 'B0TEST', title: '<img src=x onerror=alert(1)>Bowl', category: 'Serving Bowls',
    fba: 5.06, price: 14.99, referral: 2.25, weight: 0.46, dims: { l: 6.3, w: 6.18, h: 2.87 } }) });
  fillBowl(r);
  r.el('n_ref').value = 'B0TEST';
  await click(r, 'n_fetch');
  const line = r.el('n_refInfo');
  ok('Amazon\'s title goes in as text, never as page code', line.children[0].textContent.includes('<img') && !line.innerHTML.includes('<img'));
  ok('the price and FBA fee show in ₹', /priced ₹1343\.10/.test(line.children[2]) && /FBA ₹453\.38/.test(line.children[2]), line.children[2]);
  ok('the blank selling price is filled with the live price, in ₹', r.el('n_price').value === (14.99 * FX).toFixed(2), r.el('n_price').value);
  click(r, 'npCurUsd');
  ok('switching to $ redraws the line in $', /priced \$14\.99/.test(r.el('n_refInfo').children[2]), r.el('n_refInfo').children[2]);
  ok('…and the converted price is still the one the fees were quoted at (no warning)', r.el('n_refInfo').className === 'ok');
  r.el('n_price').value = '19.99';
  r.el('n_price').listeners.input();
  ok('a new price typed warns the fees were quoted at another price', r.el('n_refInfo').className === 'warn');

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
