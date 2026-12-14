/* ONE SET OF NUMBERS ACROSS THE ADS PAGES (30 Nov 2026, Batch D part B): ads/ads-numbers.js and the "Data as of" bar.
 *   node tests/ads-numbers-test.js
 * From ONE set of sample caches (Search Term Analysis's account, the Overview's store and last night's run), every Ads page is
 * drawn by the real files in one sandbox (ads-audit-test.js's), and what each shows is read back off the page:
 *   1. Overview, Search Term Analysis, N-Gram and Product Performance show the same Burning money, Money at stake, window dates
 *      and brand totals — each page's own figure (Search Term Analysis's boxes and strip, the Overview's Money at stake, N-Gram's
 *      window) and the shared bar on every page;
 *   2. the figures are the ones recorded before the move to ads-numbers.js (nothing changed silently);
 *   3. the "Data as of" bar: the same on all six pages, per brand the last day of sales and of ad figures, red with "Sales
 *      data ends 23 Nov — the nightly job may be stuck" when a day is more than 2 days old, and handed over by the Overview's
 *      nightly merge instead of read twice;
 *   4. the module holds each figure's ONE definition (moved, not copied): no Ads page declares them again. */
const fs = require('fs'), path = require('path');
const H = require('./ads-audit-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : '')); } };
const strip = H.strip;
const ADS = path.join(__dirname, '..', 'src', 'app', 'ads');

// Last night's run: sales to `salesTo`, ad figures to `adsTo`, both brands.
function nightly(salesTo, adsTo) {
  const daily = { SP: {}, CPC: {} }, ads = { SP: {}, CPC: {} };
  for (let x = '2026-10-01'; x <= salesTo; x = H.day(x, 1)) { daily.SP[x] = [30000, 300, 280]; daily.CPC[x] = [9000, 90, 80]; }
  for (let x = '2026-10-01'; x <= adsTo; x = H.day(x, 1)) { ads.SP[x] = [50000, 900, 5500, 120, 17000]; ads.CPC[x] = [20000, 300, 1600, 40, 5200]; }
  return async p => {
    if (p.cache === 'daily') return { data: { at: '2026-11-30 05:10', d: daily } };
    if (p.cache === 'ads') return { data: { at: '2026-11-30 05:40', d: ads } };
    throw new Error('nothing cached');
  };
}
// Every Ads page, drawn from the same caches. Returns the sandbox.
async function pages(o) {
  const C = H.ads({ baCall: nightly(o.salesTo, o.adsTo) });
  C.run('ST.set = null');
  H.stAccount(C.run('ST'), C.run('STS'), C.run('STA_SET_DEF'));
  H.trendStore(C, '2026-11-29', '2026-11-28');
  C.run(`PX.brand = 'ALL'; WDAY = { from: '2026-10-01', at: '2026-11-30 06:10', rows: { B0RUNNER01: { days: { '2026-11-20': { u: 3, rev: 90 } } } } };
    WEEKLY.rows = { B0RUNNER01: { brand: 'SP', weeks: {} } };`);
  const show = id => C.run(`$('${id}').classList.remove('hide')`);
  show('paneSt'); C.run(`ST_VIEW = 'burn'; ST_SUB = 'term'; renderSt();`);
  show('paneNgram'); C.run('renderNg()');
  show('panePlc'); C.run('try { plxRender ? 0 : 0; } catch (e) {} try { renderPlx(); } catch (e) {}');
  show('panePpch'); C.run('renderPpch()');
  show('paneTrends'); C.run('STM = null; renderTrends(); ADSH.draw();');
  show('panePpcn'); C.run('pxRender()');
  for (let i = 0; i < 40; i++) await H.tick();
  C.run('ADSH.draw(); renderSt(); renderNg(); renderPpch(); renderTrends(); pxRender();');
  for (let i = 0; i < 20; i++) await H.tick();
  return C;
}
// The shared bar's figures, as one page shows them.
function barFigs(C, id) {
  const h = (C.els[id] || {}).innerHTML || '';
  const g = cls => strip((new RegExp(`class="${cls}">([\\s\\S]*?)</b>`).exec(h) || [])[1] || '');
  return { days: g('ads-asof-days'), stake: g('ads-asof-stake'), burn: g('ads-asof-burn'), tot: g('ads-asof-tot'), asof: strip(h.replace(/<span class="ads-asof-f"[\s\S]*$/, '')), late: /class="ads-asof is-late"/.test(h) };
}

(async () => {
  console.log('== 1. the same figures on every page, from one set of caches ==');
  const C = await pages({ salesTo: '2026-11-29', adsTo: '2026-11-28' });
  const N = C.run(`staNumbers('ALL')`);
  const $121 = '$' + Math.round(N.stake).toLocaleString('en-US');
  // Each page's own figure.
  const stSum = strip(C.els.stSum.innerHTML), stBox = strip(C.els.stBoxes.innerHTML), stSub = strip(C.els.stSumSub.textContent || C.els.stSumSub.innerHTML);
  const ov = strip(C.els.tStake.innerHTML), ng = strip(C.els.ngSub.innerHTML || C.els.ngSub.textContent);
  const own = {
    'Search Term Analysis · Money at stake': (/Money at stake(?: · [^$]*?)? (\$[\d,]+)/.exec(stSum) || [])[1],
    'Search Term Analysis · Burning money': (/Burning money(?: · [^$]*?)?(?: i)? (\$[\d,]+) on (\d+) term rows?/.exec(stBox) || []).slice(1).join(' on '),
    'Search Term Analysis · window': (/settled (\d+ \w+ – \d+ \w+)/.exec(stSub) || [])[1],
    'Search Term Analysis · ad spend (brands added up)': (/Ad spend(?: · [^$]*?)? (\$[\d,]+)/.exec(stSum) || [])[1],
    'Overview · Money at stake': (/Money at stake(?: · [^$]*?)? i (\$[\d,]+)/.exec(ov) || [])[1],
    'Overview · Burning money': (/Burning money (\$[\d,]+) on (\d+) term rows?/.exec(ov) || []).slice(1).join(' on '),
    'Overview · window': (/settled, days 8–37 · (\d+ \w+ – \d+ \w+)/.exec(ov) || [])[1],
    'N-Gram · window': (/settled (\d+ \w+ – \d+ \w+)/.exec(ng) || [])[1],
  };
  const want = { stake: $121, burn: `$${Math.round(N.burn)} on ${N.burnN}`, win: '14 Oct – 12 Nov', spend: '$' + Math.round(N.tot.all.sp).toLocaleString('en-US') };
  ok('Search Term Analysis\'s own strip, box and window = the module\'s', own['Search Term Analysis · Money at stake'] === want.stake && own['Search Term Analysis · Burning money'] === want.burn
    && own['Search Term Analysis · window'] === want.win && own['Search Term Analysis · ad spend (brands added up)'] === want.spend, own);
  ok('the Overview\'s Money at stake, Burning money and window = Search Term Analysis\'s', own['Overview · Money at stake'] === want.stake && own['Overview · Burning money'] === want.burn && own['Overview · window'] === want.win, own);
  ok('N-Gram\'s window = Search Term Analysis\'s', own['N-Gram · window'] === want.win, own['N-Gram · window']);
  // The shared bar on each page.
  const bars = { 'Search Term Analysis': 'stAsOf', 'N-Gram': 'ngAsOf', Overview: 'tAsOf', 'Product Performance': 'pxAsOf', 'PPC History': 'ppchAsOf' };
  const seen = Object.fromEntries(Object.entries(bars).map(([p, id]) => [p, barFigs(C, id)]));
  const ref = seen['Search Term Analysis'];
  ok('the bar\'s figures on Search Term Analysis = the module\'s (window, Money at stake, Burning money, ad spend per brand)', ref.days === want.win && ref.stake === want.stake
    && ref.burn === '$' + Math.round(N.burn) && ref.tot === `Ridhi $${Math.round(N.tot.SP.sp)} · Cotton Print Club $${Math.round(N.tot.CPC.sp)}`, ref);
  ['N-Gram', 'Overview', 'Product Performance', 'PPC History'].forEach(p => {
    const x = seen[p];
    ok(`${p}: the same Burning money, Money at stake, window dates and brand totals`, x.days === ref.days && x.stake === ref.stake && x.burn === ref.burn && x.tot === ref.tot, x);
  });
  ok('brand totals add up to Search Term Analysis\'s ad spend', Math.round(N.tot.SP.sp + N.tot.CPC.sp) === Math.round(N.tot.all.sp) && want.spend === own['Search Term Analysis · ad spend (brands added up)']);

  console.log('== 2. the figures recorded before the move are the same after it ==');
  // Recorded from these sample caches at the Part A commit (6a4309d7), before ads-numbers.js.
  const BEFORE = { stake: 121, prov: 0, burn: 121, burnN: 6, from: '2026-10-14', to: '2026-11-12', settled: true, win: 'settled, days 8–37',
    stSum: 'Money at stake $121 each term counted once Ad spend $469 Ad sales $1,140 ACoS 41.1% Orders 53 Clicks 975 Term rows 14',
    box: 'Burning money $121 on 6 term rows 3 with no sales, 3 above break-even.', chips: 'Next step · term rows All 6 · $121 Negative 2 · $39 Lower bid 4 · $82',
    tgt: 'Target ACoS: Ridhi 30% · Cotton Print Club no target →' };
  ok('staNumbers: every field as before the move', ['stake', 'prov', 'burn', 'burnN', 'from', 'to', 'settled', 'win'].every(k => N[k] === BEFORE[k]), JSON.stringify(N));
  const unscope = t => t.replace(/ · (?:settled|calendar|last 30 days|today)[^$]*?(?= (?:i )?\$)/g, '').replace(/ i (?=\$)/g, ' ');
  const small = ' · + $100 in small terms not judged yet';   // Stage 4: the small terms beside Money at stake
  ok('Search Term Analysis\'s strip, box, chips and target line: as before the move', unscope(stSum).startsWith(BEFORE.stSum.replace('each term counted once', 'each term counted once' + small)) && unscope(stBox).startsWith(BEFORE.box)
    && strip(C.els.stActBar.innerHTML) === BEFORE.chips && strip(C.els.stCpTarget.textContent || '') === BEFORE.tgt, `${stSum.slice(0, 120)} | ${stBox.slice(0, 80)} | ${strip(C.els.stActBar.innerHTML)} | ${C.els.stCpTarget.textContent}`);

  console.log('== 3. the "Data as of" bar ==');
  ok('every Ads page has it, the same', Object.values(seen).every(x => x.asof === ref.asof) && /Data as of Ridhi sales to 29 Nov · ads to 28 Nov Cotton Print Club sales to 29 Nov · ads to 28 Nov/.test(ref.asof), Object.values(seen).map(x => x.asof));
  ok('…and Placement draws the same bar through its own render', /function plxBar[\s\S]{0,600}adsAsOfPaint\('plcAsOf'/.test(fs.readFileSync(path.join(ADS, 'placement-decide.js'), 'utf8')));
  ok('up to date: not red', !Object.values(seen).some(x => x.late));
  const S = await pages({ salesTo: '2026-11-23', adsTo: '2026-11-28' });
  const late = Object.fromEntries(Object.entries(bars).map(([p, id]) => [p, barFigs(S, id)]));
  ok('sales to 23 Nov (7 days old): red on every page, "Sales data ends 23 Nov — the nightly job may be stuck"', Object.values(late).every(x => x.late && /Sales data ends 23 Nov — the nightly job may be stuck/.test(x.asof)), late['Product Performance'].asof);
  const A = await pages({ salesTo: '2026-11-29', adsTo: '2026-11-26' });
  const adLate = barFigs(A, 'stAsOf');
  ok('ad figures to 26 Nov (4 days old): red, "Ad data ends 26 Nov"', adLate.late && /Ad data ends 26 Nov — the nightly job may be stuck/.test(adLate.asof), adLate.asof);
  const E = await pages({ salesTo: '2026-11-28', adsTo: '2026-11-28' });
  ok('2 days old is not late (more than 2 is)', !barFigs(E, 'stAsOf').late);
  // The Overview's nightly merge hands its two caches over: the bar does not read them again.
  const calls = [];
  const O = H.ads({ baCall: async p => { calls.push(p.cache || p.daily); return nightly('2026-11-29', '2026-11-28')(p); } });
  H.trendStore(O, '2026-11-29', '2026-11-28');
  await O.run('tNightly()');
  O.run(`adsAsOfPaint('tAsOf', ['SP', 'CPC'], 'ALL')`);
  for (let i = 0; i < 5; i++) await H.tick();
  ok('the Overview\'s nightly merge hands the caches to the bar: each read once', calls.filter(c => c === 'daily').length === 1 && calls.filter(c => c === 'ads').length === 1
    && /Ridhi sales to 29 Nov · ads to 28 Nov/.test(strip(O.els.tAsOf.innerHTML)), calls.join(','));

  console.log('== 4. one definition each, in ads-numbers.js ==');
  const SRC = name => fs.readFileSync(path.join(ADS, name), 'utf8');
  const NUM = SRC('ads-numbers.js');
  const defs = ['function staBurnSum', 'function staStake', 'function staSmall', 'function staNumbers', 'function staWindowTxt', 'function staFb', 'function staTgtOf',
    'const staNoTgtBrands', 'function staNoTgtCount', 'function adsBrandTotals', 'function tSalesEnd', 'function tSalesBehind', 'const tDayTxt', 'const ADS_UNITS', 'function adsAsOfPaint'];
  const pagesSrc = fs.readdirSync(ADS).filter(f => f !== 'ads-numbers.js' && f.endsWith('.js')).map(f => [f, SRC(f)]);
  ok('each shared figure is defined in ads-numbers.js', defs.every(d => NUM.includes(d + (d.startsWith('const') ? ' =' : '('))), defs.filter(d => !NUM.includes(d)));
  const again = defs.flatMap(d => pagesSrc.filter(([, s]) => new RegExp('^' + d.replace(/ /g, '\\s+') + '\\b', 'm').test(s)).map(([f]) => f + ': ' + d));
  ok('…and nowhere else (moved, not written twice)', !again.length, again);
  const ORDER = fs.readFileSync(path.join(ADS, '..', 'ORDER'), 'utf8').split(/\r?\n/);
  const at = f => ORDER.indexOf(f);
  ok('in src/app/ORDER before every Ads page', at('ads/ads-numbers.js') > 0 && fs.readdirSync(ADS).filter(f => f !== 'ads-numbers.js').every(f => at('ads/' + f) > at('ads/ads-numbers.js')));
  ok('the file is LF', !/\r/.test(NUM));
  ok('its header gives each figure\'s one definition', /THE FIGURES, ONE DEFINITION EACH/.test(NUM) && ['Burning money', 'Money at stake', 'Small-term spend', 'The window and its dates', 'Target / break-even', 'Brand totals', 'Unit labels', 'Where the data ends'].every(t => NUM.includes(t)));

  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) process.exitCode = 1;
})().catch(e => { console.error(e); process.exitCode = 1; });
