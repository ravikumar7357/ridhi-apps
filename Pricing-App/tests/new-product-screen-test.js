/* New Product screen (src/app/research/new-product.js on top of costing-maths.js) with a pretend page and a
 * pretend Amazon: the Find my cost | Find my price switch and the ₹ | $ switch Ravi asked for on 12 Dec 2026.
 *   node tests/new-product-screen-test.js */
const fs = require('fs'), path = require('path');
const R = f => fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'research', f), 'utf8');
// The download writes its Excel file with Listing content's zip and XML helpers (that file's part 6).
const LISTING = fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'listing', 'listing-content.js'), 'utf8');
const XLSX_HELPERS = LISTING.slice(LISTING.indexOf('/* ====', LISTING.indexOf(' * 5. EXCEL IN')) + 1).replace(/^[^]*?\* 6\. XLSX/, '/* 6. XLSX');
const SRC = R('costing-maths.js') + '\n' + R('new-product-compare.js') + '\n' + R('new-product.js') + '\n' + XLSX_HELPERS
  + '\n' + R('new-product-download.js');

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
    // Compare copies parts of the page; here every box is found by its id anyway, so a copy holds nothing.
    // `samples`: the boxes with a grey sample figure inside this part, which Compare's copy must not keep.
    cloneNode() { return Object.assign(element(this.id), { samples: (this.samples || []).map(box => ({ ...box })) }); },
    querySelectorAll(sel) { return sel === 'input[placeholder]' ? (this.samples || []).filter(box => 'placeholder' in box) : []; },
    append(...kids) { this.children.push(...kids); },
  };
}

// Load the screen. `amazon(asin, price)` answers callApi; `remembered` is the ₹ | $ choice already on this computer.
function openScreen({ amazon, remembered } = {}) {
  const els = {};
  const el = id => els[id] || (els[id] = element(id));
  const store = remembered ? { 'sellora.newProduct.currency': remembered } : {};
  const asked = [];
  const files = [];   // what the download handed the browser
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
    document: { createElement: tag => Object.assign(element(''), { tag, click() { files.push(this); } }) },
    URL: { createObjectURL: blob => { files.blob = blob; return 'blob:excel'; }, revokeObjectURL: () => {} },
    alert: text => { files.alert = text; },
    fetchUsdRate: async () => { throw new Error('the tests hand npLoadRate a pretend rate'); },
    console,
  };
  const api = new Function(...Object.keys(ctx), SRC + '\n;return { getMode: () => NP_MODE, getRef: () => NREF, npLoadRate, npDownloadTabs, npTabRows };')(...Object.values(ctx));
  return Object.assign(api, { el, store, asked, files });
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
  ok('the Find my cost result does not show on Find my price', s.el('nResult').classList.contains('hide'));
  fillBowl(s);
  click(s, 'npCurInr');
  s.el('n_cost').value = (0.6585 * FX).toFixed(2);
  await calculate(s);
  ok('the big box is titled Target selling price', s.el('nHeroLbl').textContent === 'Target selling price');
  ok('…and shows about ₹1,343 (= $14.99) in ₹', Math.abs(parseFloat(s.el('nHeroBig').textContent.slice(1)) - 14.99 * FX) < 1, s.el('nHeroBig').textContent);
  ok('the .99 listing price is in ₹ only', s.el('n_r_sugg').textContent.startsWith('₹') && !/\$/.test(s.el('n_r_sugg').textContent));
  ok('the price found is not written into Find my cost\'s selling price box', s.el('n_price').value === '', s.el('n_price').value);
  s.el('n_cost').value = '';
  await calculate(s);
  ok('no product cost: a red message in the money chosen', s.el('nMsg').className === 'err' && /in ₹/.test(s.el('nMsg').textContent));
  click(s, 'npModeCost');
  ok('back to Find my cost: the price box returns', !s.el('n_priceBox').classList.contains('hide') && s.el('n_costBox').classList.contains('hide'));

  console.log('== switching ₹ → $ → ₹ gives back what was typed ==');
  const t = openScreen({ remembered: 'inr' });
  click(t, 'npModePrice');
  fillBowl(t);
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
  click(a, 'npModePrice');
  fillBowl(a);
  a.el('n_ref').value = 'B01DF3D6L8';
  a.el('n_cost').value = '0.66';
  await calculate(a);
  ok('Amazon is asked at its live price, then again at the price found', a.asked.length === 2 && isNaN(a.asked[0]) && a.asked[1] > 14, a.asked);
  ok('the price uses the fee at the price found', a.el('n_r_fba').textContent === '$5.06', a.el('n_r_fba').textContent);

  console.log('== switching over while Amazon is answering ==');
  let answer;
  const slow = openScreen({ remembered: 'usd', amazon: () => new Promise(resolve => { answer = resolve; }) });
  click(slow, 'npModePrice');
  fillBowl(slow);
  slow.el('n_ref').value = 'B01DF3D6L8';
  slow.el('n_cost').value = '0.66';
  const waiting = calculate(slow);
  click(slow, 'npModeCost');
  answer({ asin: 'B01DF3D6L8', fba: 5.06, price: 14.99 });
  await new Promise(r => setTimeout(r, 0));
  answer({ asin: 'B01DF3D6L8', fba: 5.06, price: 14.99 });
  await waiting;
  ok('the price answer is not painted on Find my cost', slow.el('nResult').classList.contains('hide') && slow.el('nHeroLbl').textContent === '');

  console.log('== each screen keeps its own figures ==');
  const k = openScreen({ remembered: 'inr', amazon: () => ({ asin: 'B0TEST', title: 'Bowl', category: 'Serving Bowls',
    fba: 5.06, price: 14.99, referral: 2.25, weight: 0.46, dims: { l: 6.3, w: 6.18, h: 2.87 } }) });
  fillBowl(k);
  k.el('n_margin').value = '20';
  k.el('n_price').value = '2124.74';
  k.el('n_ref').value = 'B0TEST';
  await click(k, 'n_fetch');
  await calculate(k);
  const costHero = k.el('nHeroBig').textContent;
  click(k, 'npModePrice');
  ok('Find my price keeps the reference product: its ASIN, product and green line', k.el('n_ref').value === 'B0TEST'
    && k.getRef() && k.getRef().asin === 'B0TEST' && !k.el('n_refInfo').classList.contains('hide') && k.el('n_refInfo').className === 'ok');
  ok('…weight and size from the reference product', k.el('n_wt').value === '0.46' && k.el('n_l').value === '6.3'
    && k.el('n_w').value === '6.18' && k.el('n_h').value === '2.87', [k.el('n_wt').value, k.el('n_l').value].join(' / '));
  ok('…margin and %s from Settings', k.el('n_margin').value === 10 && k.el('n_tacos').value === '16');
  ok('…and no result', k.el('nResult').classList.contains('hide'));
  k.el('n_wt').value = '0.9';
  k.el('n_h').value = '';
  click(k, 'npModeCost');
  click(k, 'npModePrice');
  ok('a weight typed over is kept; only an emptied box takes the reference\'s again', k.el('n_wt').value === '0.9' && k.el('n_h').value === '2.87',
    k.el('n_wt').value + ' / ' + k.el('n_h').value);
  click(k, 'npModeCompare');
  ok('Compare\'s halves fill empty weight and size from the reference product too', k.el('npcprice_n_wt').value === '0.9'
    && k.el('npcprice_n_l').value === '6.3' && String(k.el('npccost_n_wt').value) === '0.46', ['npcprice_n_wt', 'npcprice_n_l', 'npccost_n_wt'].map(id => k.el(id).value).join(' / '));
  click(k, 'npModePrice');
  fillBowl(k);
  k.el('n_margin').value = '30';
  k.el('n_cost').value = '100';
  click(k, 'npCurUsd');   // the money changes while Find my cost is put aside
  click(k, 'npModeCost');
  ok('Find my cost comes back as left: its ASIN and fetched product', k.el('n_ref').value === 'B0TEST' && k.getRef() && k.getRef().asin === 'B0TEST');
  ok('…its margin, not the one typed on Find my price', k.el('n_margin').value === '20', k.el('n_margin').value);
  ok('…its selling price, now in $', k.el('n_price').value === (2124.74 / FX).toFixed(2), k.el('n_price').value);
  ok('…and its result, now in $', !k.el('nResult').classList.contains('hide') && k.el('nHeroBig').textContent.startsWith('$'), k.el('nHeroBig').textContent);
  click(k, 'npCurInr');
  ok('…which back in ₹ is the very same figure', k.el('nHeroBig').textContent === costHero && k.el('n_price').value === '2124.74', k.el('nHeroBig').textContent);
  click(k, 'npModePrice');
  ok('Find my price comes back with its own cost and margin', k.el('n_cost').value === (100).toFixed(2) && k.el('n_margin').value === '30', k.el('n_cost').value + ' / ' + k.el('n_margin').value);
  ok('…and the same reference product', k.el('n_ref').value === 'B0TEST' && k.getRef().asin === 'B0TEST');

  let details;
  const late = openScreen({ remembered: 'usd', amazon: () => new Promise(resolve => { details = resolve; }) });
  fillBowl(late);
  late.el('n_ref').value = 'B0TEST';
  const fetching = click(late, 'n_fetch');
  click(late, 'npModePrice');
  details({ asin: 'B0TEST', title: 'Bowl', fba: 5.06, price: 14.99, referral: 2.25, weight: 0.9 });
  await fetching;
  ok('a reference product Amazon sends after a switch shows on both screens', late.getRef() && late.getRef().asin === 'B0TEST');
  ok('…but its weight is not put in the other screen\'s boxes', late.el('n_wt').value === '');
  ok('…and Fetch details is ready again', late.el('n_fetch').disabled === false && late.el('n_fetch').textContent === 'Fetch details');

  console.log('== Reset ==');
  k.el('n_ret').value = '7';
  click(k, 'nReset');
  ok('empties Find my price: cost, weight and size', k.el('n_cost').value === '' && k.el('n_wt').value === '' && k.el('n_h').value === '');
  ok('…puts margin and %s back to Settings', k.el('n_margin').value === 10 && k.el('n_ret').value === 3);
  click(k, 'npModeCost');
  ok('…empties the reference product, on both screens', k.el('n_ref').value === '' && k.getRef() === null && k.el('n_refInfo').classList.contains('hide'));
  ok('…and leaves Find my cost\'s own figures and result as they were', k.el('n_price').value === '2124.74' && k.el('n_margin').value === '20'
    && !k.el('nResult').classList.contains('hide'));
  click(k, 'nReset');
  ok('Reset on Find my cost empties its ASIN, price and result', k.el('n_ref').value === '' && k.getRef() === null
    && k.el('n_price').value === '' && k.el('nResult').classList.contains('hide') && k.el('n_refInfo').classList.contains('hide'));

  console.log('== Compare ==');
  const c = openScreen({ remembered: 'usd' });
  const left = id => c.el('npccost_' + id), right = id => c.el('npcprice_' + id);
  c.el('npFormGrid').samples = [{ placeholder: '1.5', removeAttribute(name) { delete this[name]; } }];
  fillBowl(c);
  c.el('n_price').value = '14.99';
  await calculate(c);
  const costScreenHero = c.el('nHeroBig').textContent;
  click(c, 'npModePrice');
  fillBowl(c);
  c.el('n_margin').value = '20';
  c.el('n_cost').value = '0.66';
  await calculate(c);
  const priceScreenHero = c.el('nHeroBig').textContent;
  click(c, 'npModeCompare');
  ok('Compare hides the single screen and shows both halves', c.el('npForm').classList.contains('hide')
    && !c.el('npCompare').classList.contains('hide') && c.el('nResult').classList.contains('hide'));
  ok('…with Compare lit on the switch', c.el('npModeCompare').classList.contains('on') && !c.el('npModePrice').classList.contains('on'));
  const leftForm = c.el('npccost_half').children[0].children[0];
  ok('Compare\'s boxes have no grey sample figures; the main screen keeps them', leftForm.samples.length === 1
    && !('placeholder' in leftForm.samples[0]) && c.el('npFormGrid').samples[0].placeholder === '1.5');
  ok('…and the shared reference product locked while comparing', c.el('n_ref').disabled && c.el('n_fetch').disabled);
  ok('the left half is Find my cost: its selling price, margin and weight', left('n_price').value === '14.99'
    && left('n_margin').value === '10' && left('n_wt').value === '0.46' && left('n_costBox').classList.contains('hide'));
  ok('…with its result', !left('nResult').classList.contains('hide') && left('nHeroBig').textContent === costScreenHero, left('nHeroBig').textContent);
  ok('the right half is Find my price: its product cost and margin', right('n_cost').value === '0.66'
    && right('n_margin').value === '20' && right('n_priceBox').classList.contains('hide'));
  ok('…with its result', right('nHeroLbl').textContent === 'Target selling price' && right('nHeroBig').textContent === priceScreenHero);

  left('n_margin').value = '25';
  right('n_cost').value = '1';
  await click(c, 'npcGo');
  ok('Calculate both works out the left half again, at its new margin', left('n_r_mar').textContent === '(25%)' && left('nHeroBig').textContent === 'Not viable', left('nHeroBig').textContent);
  ok('…and the right half', right('nHeroBig').textContent !== priceScreenHero && right('n_r_prod').textContent === '$1.00', right('n_r_prod').textContent);
  ok('Calculate both is ready again', c.el('npcGo').disabled === false);

  click(c, 'npCurInr');
  ok('₹ | $ converts the halves\' money boxes', left('n_price').value === (14.99 * FX).toFixed(2) && right('n_cost').value === FX.toFixed(2), left('n_price').value);
  ok('…and their results, but not their %', left('n_r_price').textContent.startsWith('₹') && right('nHeroBig').textContent.startsWith('₹')
    && left('n_margin').value === '25', [left('nHeroBig').textContent, right('nHeroBig').textContent, left('n_margin').value].join(' / '));
  click(c, 'npCurUsd');

  click(c, 'npModeCost');
  ok('leaving Compare: Find my cost is as it was, the copy did not change it', c.el('n_margin').value === '10'
    && c.el('nHeroBig').textContent === costScreenHero && !c.el('n_ref').disabled);
  click(c, 'npModeCompare');
  ok('opening Compare again starts from the screens afresh', left('n_margin').value === '10' && right('n_cost').value === '0.66'
    && left('nHeroBig').textContent === costScreenHero);

  right('n_cost').value = '';
  await click(c, 'npcGo');
  ok('a missing box shows in red in its own half only', right('nMsg').className === 'err' && left('nMsg').className !== 'err'
    && !left('nResult').classList.contains('hide'), right('nMsg').textContent);

  let late2;
  const w = openScreen({ remembered: 'usd', amazon: () => new Promise(resolve => { late2 = resolve; }) });
  fillBowl(w);
  w.el('n_ref').value = 'B0SLOW';
  w.el('n_price').value = '14.99';
  click(w, 'npModeCompare');
  const both = click(w, 'npcGo');
  ok('a half waiting on Amazon says so', w.el('npccost_nMsg').textContent === 'Asking Amazon for the fee…');
  click(w, 'npModeCost');
  late2({ asin: 'B0SLOW', fba: 5.06, price: 14.99 });
  await new Promise(r => setTimeout(r, 0));
  late2({ asin: 'B0SLOW', fba: 5.06, price: 14.99 });
  await both;
  ok('an answer that comes after Compare was left is dropped', w.el('npccost_nResult').classList.contains('hide')
    && w.el('npccost_nHeroBig').textContent === '');

  console.log('== Download Excel ==');
  left('n_margin').value = '25';
  right('n_cost').value = '1';
  right('n_price').value = '9.99';   // a figure left in the box Find my price does not ask for (hidden)
  await click(c, 'npcGo');
  await click(c, 'npcDownload');
  const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  ok('Download in Compare hands the browser one Excel file, named with today\'s date',
    c.files.length === 1 && c.files[0].download === `New Product - no reference - ${day}.xlsx`, c.files[0] && c.files[0].download);
  const book = new TextDecoder().decode(await c.files.blob.arrayBuffer());
  ok('…with three sheets: Find my cost, Find my price, Compare', /<sheet name="Find my cost" sheetId="1"/.test(book)
    && /<sheet name="Find my price" sheetId="2"/.test(book) && /<sheet name="Compare" sheetId="3"/.test(book));
  ok('…and figures go in as numbers Excel can add up', /<c r="B\d+"><v>14\.99<\/v><\/c>/.test(book));
  const sheets = c.npDownloadTabs().map(tab => ({ name: tab.name, rows: c.npTabRows(tab.sides) }));
  const lines = (sheet, label) => sheets.find(one => one.name === sheet).rows.filter(row => row[0] === label);
  ok('the Find my cost sheet is that screen: 10% margin, its selling price, its result',
    lines('Find my cost', 'Target profit margin %')[0][1] === 10 && lines('Find my cost', 'Target selling price ($)')[0][1] === 14.99
    && lines('Find my cost', 'Product cost ($)')[1][1] === 0.66, JSON.stringify(lines('Find my cost', 'Product cost ($)')));
  ok('the Find my price sheet is that screen: 20% margin, its product cost',
    lines('Find my price', 'Target profit margin %')[0][1] === 20 && lines('Find my price', 'Product cost ($)')[0][1] === 0.66);
  ok('the Compare sheet holds what Compare shows: both halves side by side, with the changes made there',
    JSON.stringify(lines('Compare', '')[0]) === '["","Find my cost","Find my price"]'
    && JSON.stringify(lines('Compare', 'Target profit margin %')[0]) === '["Target profit margin %",25,20]');
  ok('…the box a screen does not ask for stays empty, even with a figure left in it, so the rows line up',
    JSON.stringify(lines('Compare', 'Target selling price ($)')[0]) === '["Target selling price ($)",14.99,""]'
    && JSON.stringify(lines('Compare', 'Product cost ($)')[0]) === '["Product cost ($)","",1]');
  ok('…and the result says Not viable where the screen does', lines('Compare', 'Product cost ($)')[1][1] === 'Not viable'
    && lines('Compare', 'Product cost ($)')[1][2] === 1, JSON.stringify(lines('Compare', 'Product cost ($)')[1]));
  ok('every row of the Compare sheet has a label and both halves', sheets[2].rows.every(row => row.length === 1 || row.length === 3));

  const blank = openScreen({ remembered: 'usd' });
  blank.el('n_tacos').value = '18';
  const blankSheets = blank.npDownloadTabs().map(tab => ({ name: tab.name, rows: blank.npTabRows(tab.sides) }));
  const resultLine = sheet => sheet.rows[sheet.rows.findIndex(row => row[0] === 'Result') + 1];
  ok('a screen not calculated lists its boxes with "Not calculated"', resultLine(blankSheets[0])[1] === 'Not calculated'
    && blankSheets[0].rows.find(row => row[0] === 'Target TACOS %')[1] === 18, JSON.stringify(blankSheets[0].rows.find(row => row[0] === 'Target TACOS %')));
  ok('a screen never opened says so', resultLine(blankSheets[1])[1] === 'Not opened yet');
  ok('Compare not opened yet shows the two screens, as opening it would', JSON.stringify(blankSheets[2].rows[0]) === '["","Find my cost","Find my price"]'
    && JSON.stringify(resultLine(blankSheets[2]).slice(1)) === '["Not calculated","Not opened yet"]');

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
  click(r, 'npCurInr');
  await click(r, 'nDownload');
  const refBook = new TextDecoder().decode(await r.files.blob.arrayBuffer());
  ok('the download is named after the reference ASIN', r.files[0].download.startsWith('New Product - B0TEST - '), r.files[0].download);
  ok('Amazon\'s title goes into the Excel file as text, never as markup', refBook.includes('&lt;img src=x onerror=alert(1)&gt;Bowl')
    && !refBook.includes('<img'));
  const refRows = r.npTabRows(r.npDownloadTabs()[0].sides);
  r.el('n_cat').value = '15.010006671114077';   // the Auto category: Amazon's exact referral %
  ok('the category\'s referral % goes in to 2 decimals', r.npTabRows(r.npDownloadTabs()[0].sides)
    .find(row => row[0] === 'Referral % (category chosen)')[1] === 15.01);
  ok('in ₹ the reference product\'s FBA fee is in ₹', JSON.stringify(refRows.find(row => row[0] === 'FBA fee (₹)'))
    === JSON.stringify(['FBA fee (₹)', Math.round(5.06 * FX * 100) / 100]), JSON.stringify(refRows.find(row => row[0] === 'FBA fee (₹)')));
  ok('…and the money line names the rate', refRows.find(row => row[0] === 'Money in')[1] === '₹ (at $1 = ₹' + FX.toFixed(2) + ')',
    refRows.find(row => row[0] === 'Money in')[1]);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
