/* THE REVIEW LIST (ads/search-terms.js, 4 Dec 2026): every kind drawn, a view per page, edit before approving, clashes, the
 * grouped bulk preview; the "Review list (N)" button on every page that sends to it; Inventory Guard's cards full width and its
 * stock refresh saying why it is off. Over the real files in one sandbox (Inventory Guard's, with N-Gram, Placement,
 * Dayparting and PPC History added where src/app/ORDER puts them).
 *   node tests/review-list-test.js
 * Covers: an item of every kind (Search Term Analysis's neg / bid / pause / exact / asinT, N-Gram's, Placement's, Inventory
 * Guard's stock, Dayparting's rule, a kind this release does not know, an item stored before the trail) draws a full row — never
 * an empty list while items exist (the bug: "80 changes waiting" over no rows, as stock and daypart items have no `ev`); the
 * stored list read back and left as it was; the views (chips only for pages with items, each with its open count, each its own
 * tab, the search); each page's button and count; an edit kept in the item's trail; approve / remove acting on the view's
 * ticked rows only; a clash flagged on both rows with a link, and the double approve refused; the bulk preview by page with a
 * "Can't go in the file" row for each item it cannot carry; Details; the cards' CSS; the refresh button's words. */
const fs = require('fs'), path = require('path');
const IGT = require('./inv-guard-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : '')); } };
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const ROOT = path.join(__dirname, '..'), APP = path.join(ROOT, 'src', 'app');
const FILES = ['core/page-kit.js', 'sales/sales-dashboard.js', 'ads/ads-numbers.js', 'ads/deal-calendar.js', 'ads/planner.js', 'ads/completed-deals.js', 'ads/account-trends.js',
  'ads/search-terms.js', 'ads/ngram.js', 'ads/placement.js', 'ads/placement-decide.js', 'ads/daypart.js', 'ads/daypart-cal.js', 'ads/daypart-demo.js',
  'ads/ppc-history.js', 'ads/ppc-organic.js', 'ads/ppc-new.js', 'sales/sales-insight.js', 'inventory/inventory-age.js', 'ads/inv-guard.js', 'sales/sales-charts.js', 'reimb/reimb-core.js'];
const read = f => fs.readFileSync(path.join(APP, f), 'utf8');
const SRC = FILES.map(f => `/* ${f} */\n` + read(f)).join('\n;\n');
const HTML = fs.readFileSync(path.join(ROOT, 'src', 'index.html'), 'utf8');
const CSS = fs.readFileSync(path.join(ROOT, 'src', 'styles.css'), 'utf8');
const TIP = 'Kept in this browser until the adsActions database rule is deployed.';

// One item of every kind, made by the pages' own functions; an unknown kind and one stored before the trail by hand.
const MAKE = `(() => {
  const r = { type: 'term', key: 'k1', pathKey: 'SP|AG1|kw ag1|EXACT', brand: 'SP', term: 'blue napkins', kw: 'kw ag1', mt: 'EXACT', cid: 'CP1', ag: 'AG1', cn: 'Ridhi · CP1', agn: 'Group AG1', c: 30, sp: 12, o: 0, s: 0, kind: 'none' };
  const neg = Object.assign(staNegItem(Object.assign({}, r, { key: 'k2', term: 'red napkins' }), 'negativeExact', 'ag'), { id: 'iNeg' });
  const bid = Object.assign(staBidItem(Object.assign({}, r, { type: 'target', kind: 'scale', acos: 12, tgtUse: 30 }), 'up', 0.8, 1), { id: 'iBid' });
  const pause = Object.assign(staItem(Object.assign({}, r, { key: 'k3', pathKey: 'SP|AG6|kw ag6|EXACT', kw: 'kw ag6', ag: 'AG6', cid: 'CP6', cn: 'Ridhi · CP6', agn: 'Group AG6' }), 'pause', { what: 'Pause', why: '0 orders in 30 clicks' }), { id: 'iPause' });
  const exact = Object.assign(staExactItem(Object.assign({}, r, { key: 'k4', term: 'linen napkins', o: 4, acos: 20 }), 'exact', { ag: 'AG8', cid: 'CP8', cn: 'Ridhi · CP8', agn: 'Group AG8' }, 0.9), { id: 'iExact' });
  const asinT = Object.assign(staExactItem(Object.assign({}, r, { key: 'k5', term: 'b0zzzz1234', o: 3, acos: 18 }), 'asinT', { ag: 'AG8', cid: 'CP8', cn: 'Ridhi · CP8', agn: 'Group AG8' }, 0.7), { id: 'iAsinT' });
  const word = Object.assign(staItem(Object.assign({}, r, { type: 'word', key: 'w1', term: 'cheap', cid: 'CP4', ag: '', cn: 'Ridhi · CP4', agn: '' }), 'neg',
    { wkey: 'w1', neg: { type: 'negativePhrase', level: 'cp' }, what: 'Negative phrase · campaign level', why: 'In 4 terms, 30 clicks, no order' }), { id: 'iWord' });
  const plc = Object.assign(plxItem({ pk: 'tos', key: 'SP|CP6|tos', brand: 'SP', cid: 'CP6', cur: 10, to: 30, c: 50, sp: 40, o: 5, s: 200, why: 'Top of search sells at ACoS 20%',
    camp: { cn: 'Ridhi · CP6', ent: [], strategy: 'LEGACY_FOR_SALES', win: '30' } }), { id: 'iPlc' });
  const p = { ful: 0, fc: 0, inb: 0, v: 5, cover: 0, why: 'No fulfillable units' };
  const stockCp = Object.assign(igItem('SP', { act: 'pause-cp', key: 'stk:pause-cp:CP1', asin: 'B0A1', sku: 'S1', cid: 'CP1', cn: 'Ridhi · CP1', ag: '', agn: '' }, p, 'camp'), { id: 'iStockCp' });
  const stockAd = Object.assign(igItem('SP', { act: 'pause-ad', key: 'stk:pause-ad:AG2:S2', asin: 'B0A2', sku: 'S2', cid: 'CP2', cn: 'Ridhi · CP2', ag: 'AG2', agn: 'Group AG2' }, p, 'out'), { id: 'iStockAd' });
  const stockBid = Object.assign(igItem('SP', { act: 'bid', key: 'stk:bid:AG6', asin: 'B0A6', sku: 'S6', cid: 'CP6', cn: 'Ridhi · CP6', ag: 'AG6', agn: 'Group AG6', kw: 'kw ag6', mt: 'EXACT',
    bid: { from: 1, to: 1.3, id: 'KAG6', kind: 'kw' } }, Object.assign({}, p, { ful: 500, cover: 250 }), 'over'), { id: 'iStockBid' });
  const dp = Object.assign(dpItem({ brand: 'SP', key: '0-4|9|12', name: 'Weekday mornings', days: [0, 1, 2, 3, 4], start: 9, end: 12, v: 20, cids: ['CP7'], cnames: ['Ridhi · CP7'] }, 'review', 'proposal'), { id: 'iDp' });
  const odd = { id: 'iOdd', kind: 'budget', brand: 'SP', status: 'review', term: 'Ridhi · CP9', what: 'Budget $20 → $30', why: 'From a later release', at: Date.now() - 3600000, by: 'Ravi' };
  const old = { id: 'iOld', kind: 'pause', brand: 'SP', status: 'review', key: 'x', what: 'Pause', by: 'Ravi' };
  return [neg, bid, pause, exact, asinT, word, plc, stockCp, stockAd, stockBid, dp, odd, old];
})()`;
const fresh = () => {
  const C = IGT.app({ src: SRC });
  IGT.fixture(C);
  C.run(`$('paneInvguard').classList.remove('hide'); IG.loaded = true; renderInvGuard(); $('paneInvguard').classList.add('hide');`);   // IG_M: the stock read
  C.run(`ST_RL.items = ${MAKE}; ST_RL.where = 'local'; ST_RL.view = 'all'; ST_RL.tabs = {}; ST_RL.tab = 'open'; ST_RL.q = '';`);
  return C;
};
const rowsOf = html => [...String(html).matchAll(/data-rlrow="([^"]*)"/g)].map(m => m[1]);
const rowTxt = (html, id) => { const i = html.indexOf(`data-rlrow="${id}"`); return i < 0 ? '' : strip(html.slice(i, html.indexOf('</tr>', i))); };
const tick = async (C, ids) => C.run(`ST_RL.sel = new Set(${JSON.stringify(ids)}); staRlSelTxt();`);

(async () => {
  console.log('== every kind draws (the bug: "80 changes waiting" over an empty Open tab) ==');
  {
    const C = fresh();
    const all = C.run('ST_RL.items.map(x => x.id)');
    await C.run(`staRlOpen('all')`);
    const H = C.els.stRlTable.innerHTML, ids = rowsOf(H);
    ok('the Open tab draws a row for every open item, whatever its kind', all.every(id => ids.includes(id)) && ids.length === all.length, { all, ids });
    ok('…none fell back to a plain row (each row in full)', !/Shown plainly/.test(H), H.slice(H.indexOf('Shown plainly') - 300, H.indexOf('Shown plainly') + 200));
    ok('"N changes waiting" is the rows on screen', new RegExp(`^${all.length} changes waiting`).test(C.els.stRlSub.textContent), C.els.stRlSub.textContent);
    const names = { iNeg: 'Add negative exact', iBid: 'Raise bid', iPause: 'Pause', iExact: 'Add as exact', iAsinT: 'Target this ASIN', iWord: 'Add negative phrase', iPlc: 'Raise placement',
      iStockCp: 'Pause campaign (stock)', iStockAd: 'Pause product ad (stock)', iStockBid: 'Bid (stock)', iDp: 'Dayparting rule', iOdd: 'Change (budget)', iOld: 'Pause' };
    ok('each row names its change (an unknown kind by its own kind, never "Target this ASIN")', Object.keys(names).every(id => rowTxt(H, id).includes(names[id])), Object.keys(names).filter(id => !rowTxt(H, id).includes(names[id])).map(id => id + ': ' + rowTxt(H, id).slice(0, 80)));
    const pages = { iNeg: 'Search Term Analysis', iWord: 'N-Gram Analysis', iPlc: 'Placement', iStockCp: 'Inventory Guard', iDp: 'Dayparting', iOdd: 'another page' };
    ok('…and the page it came from', Object.keys(pages).every(id => rowTxt(H, id).includes(pages[id])));
    ok('now → after: "Enabled → Paused" (Inventory Guard\'s campaign), "$0.80 → $1.00" (a bid, editable), "+10% → +30%" (placement), "Normal bids → +20% bids" (Dayparting)',
      /Enabled → Paused campaign/.test(rowTxt(H, 'iStockCp')) && /\$0\.80 →/.test(rowTxt(H, 'iBid')) && /data-rledit="iBid" value="1"/.test(H)
      && /\+10% → /.test(rowTxt(H, 'iPlc')) && /data-rledit="iPlc" value="30"/.test(H) && /Normal bids → \+20% bids/.test(rowTxt(H, 'iDp')) && /— → Negative exact ad-group level/.test(rowTxt(H, 'iNeg')),
      [rowTxt(H, 'iStockCp'), rowTxt(H, 'iBid'), rowTxt(H, 'iPlc'), rowTxt(H, 'iDp'), rowTxt(H, 'iNeg')]);
    ok('the product of a stock change the page kit\'s way (ASIN and SKU)', /pk-prod/.test(H.slice(H.indexOf('data-rlrow="iStockAd"'), H.indexOf('</tr>', H.indexOf('data-rlrow="iStockAd"'))))
      && /ASIN B0A2 .*SKU S2/.test(rowTxt(H, 'iStockAd')), rowTxt(H, 'iStockAd'));
    ok('the campaign and ad group', /Ridhi · CP2 Group AG2/.test(rowTxt(H, 'iStockAd')) && /1 campaign Ridhi · CP7/.test(rowTxt(H, 'iDp')), rowTxt(H, 'iDp'));
    ok('the figures it was based on, with their dates: clicks / spend / orders for 30 days as of the day it was added; Inventory Guard\'s stock and when it was read',
      /30 clicks · \$12\.00 · 0 orders · 30 days · as of \d+ \w+/.test(rowTxt(H, 'iNeg')) && /0 fulfillable · 0 FC transfer · 0 inbound · 5 a day · cover 0 days · stock read \d+ \w+ · as of/.test(rowTxt(H, 'iStockAd'))
      && /hourly report, last 30 days · as of/.test(rowTxt(H, 'iDp')), [rowTxt(H, 'iNeg'), rowTxt(H, 'iStockAd')]);
    ok('who sent it and when, its status and Details on every row', ['iNeg', 'iStockCp', 'iDp', 'iOdd'].every(id => / Asha | Ravi /.test(' ' + rowTxt(H, id) + ' ') && /Waiting/.test(rowTxt(H, id)))
      && rowsOf(H).every(id => H.includes(`data-rldr="${id}"`)));
    ok('an item that cannot go in a bulk file says so on its row (a product ad: no Ad ID; a schedule)', /Can't go in a bulk file: A product ad needs its Ad ID/.test(rowTxt(H, 'iStockAd')) && /Can't go in a bulk file: A dayparting rule/.test(rowTxt(H, 'iDp')));
    // a row that cannot be drawn in full still shows
    C.run(`ST_RL.items.push({ id: 'iBad', kind: 'bid', brand: 'SP', status: 'review', bid: { get to() { throw new Error('broken'); } }, term: 'broken one' }); staRlDraw();`);
    ok('a row that cannot be drawn in full shows plainly (tick, term, status) and the rest still draw', /data-rl="iBad"/.test(C.els.stRlTable.innerHTML) && /broken one/.test(rowTxt(C.els.stRlTable.innerHTML, 'iBad'))
      && rowsOf(C.els.stRlTable.innerHTML).length === all.length + 1);
  }

  console.log('== the list kept in this browser, from before: read back, shown, left as it was ==');
  {
    const C = fresh();
    const stored = C.run(`JSON.stringify(ST_RL.items.slice(0, 13).map(x => { const y = Object.assign({}, x); if (y.id === 'iOld') delete y.trail; return y; }))`);
    C.run(`localStorage.setItem('staReview', ${JSON.stringify(stored)}); ST_RL.items = []; ST_RL.where = '';`);
    await C.run(`staRlOpen('all')`);
    ok('opened before the list was read: it reads this browser\'s copy (the rule not deployed) and shows every item', C.run('ST_RL.where') === 'local' && rowsOf(C.els.stRlTable.innerHTML).length === 13, rowsOf(C.els.stRlTable.innerHTML).length);
    C.run(`staRlView('invguard'); staRlDraw(); staRlView('all'); ST_RL.q = 'S2'; staRlDraw(); ST_RL.q = ''; staRlDraw(); staRlBadge();`);
    ok('…and drawing, switching views or searching never rewrites the stored copy', C.store.staReview === stored);
    ok('the note says it is kept in this browser', /Kept in this browser only/.test(C.els.stRlNote.innerHTML));
  }

  console.log('== views: one per page, its count, its own tab, the search ==');
  {
    const C = fresh();
    await C.run(`staRlOpen('all')`);
    const V = strip(C.els.stRlViews.innerHTML);
    ok('chips: All · Search terms · N-Gram · Placement · Inventory Guard · Dayparting · Other, each with its open items', V === 'All 13 Search terms 6 N-Gram 1 Placement 1 Inventory Guard 3 Dayparting 1 Other 1', V);
    C.run(`ST_RL.items = ST_RL.items.filter(x => x.kind !== 'plc' && x.kind !== 'daypart'); staRlDraw();`);
    ok('only pages that have items get a chip', !/Placement|Dayparting/.test(strip(C.els.stRlViews.innerHTML)), strip(C.els.stRlViews.innerHTML));
    const D = fresh();
    await D.run(`staRlOpen('invguard')`);
    ok('Inventory Guard\'s button opens its view: its 3 items only, the chip on, the line says so', JSON.stringify(rowsOf(D.els.stRlTable.innerHTML).sort()) === JSON.stringify(['iStockAd', 'iStockBid', 'iStockCp'])
      && /class="sta-rlview on" data-rlview="invguard"/.test(D.els.stRlViews.innerHTML) && /^3 changes waiting from Inventory Guard · 13 in all/.test(D.els.stRlSub.textContent), D.els.stRlSub.textContent);
    await D.run(`staRlOpen('daypart')`);
    ok('Dayparting\'s: its rule', JSON.stringify(rowsOf(D.els.stRlTable.innerHTML)) === '["iDp"]');
    await D.run(`staRlOpen('st')`);
    ok('Search Term Analysis\'s: its own six, the old stored pause too (not N-Gram\'s word)', rowsOf(D.els.stRlTable.innerHTML).length === 6 && !rowsOf(D.els.stRlTable.innerHTML).includes('iWord'));
    D.run(`staRlView('invguard'); ST_RL.tab = 'removed'; staRlDraw(); staRlView('st'); staRlDraw();`);
    const stTab = D.run('ST_RL.tab');
    D.run(`staRlView('invguard'); staRlDraw();`);
    ok('each view keeps its own tab (Inventory Guard on Removed, Search terms on Open)', stTab === 'open' && D.run('ST_RL.tab') === 'removed' && /Nothing here yet/.test(D.els.stRlTable.innerHTML));
    D.run(`staRlView('all'); ST_RL.tab = 'open'; ST_RL.q = 's2'; staRlDraw();`);
    ok('search by SKU', JSON.stringify(rowsOf(D.els.stRlTable.innerHTML)) === '["iStockAd"]', rowsOf(D.els.stRlTable.innerHTML));
    D.run(`ST_RL.q = 'B0A6'; staRlDraw();`);
    ok('…by ASIN', JSON.stringify(rowsOf(D.els.stRlTable.innerHTML)) === '["iStockBid"]');
    D.run(`ST_RL.q = 'linen'; staRlDraw();`);
    ok('…by term', JSON.stringify(rowsOf(D.els.stRlTable.innerHTML)) === '["iExact"]');
    D.run(`ST_RL.q = 'cp7'; staRlDraw();`);
    ok('…by campaign', JSON.stringify(rowsOf(D.els.stRlTable.innerHTML)) === '["iDp"]');
    D.run(`ST_RL.q = 'nothing like it'; staRlDraw();`);
    ok('…and says when nothing matches', /Nothing here matches/.test(D.els.stRlTable.innerHTML));
  }

  console.log('== the button on every page that sends to the list, with that page\'s count ==');
  {
    const btn = id => { const m = new RegExp(`<button id="${id}"[^>]*>`).exec(HTML); return m ? m[0] : ''; };
    const inPane = (id, pane, next) => { const a = HTML.indexOf(`id="${pane}"`), z = HTML.indexOf(`id="${next}"`, a), i = HTML.indexOf(`id="${id}"`); return a > 0 && i > a && i < z; };
    [['stRlBtn', 'stRlN', 'paneSt', 'staModals'], ['ngRlBtn', 'ngRlN', 'paneNgram', 'panePlc'], ['plxRlBtn', 'plxRlN', 'panePlc', 'paneDaypart'], ['dpRlBtn', 'dpRlN', 'paneDaypart', 'paneInvguard'], ['igRlBtn', 'igRlN', 'paneInvguard', 'igMain']]
      .forEach(([b, n, pane, next]) => ok(`${b}: "Review list" with its count, in ${pane}'s controls, the tooltip "${TIP}"`, btn(b).includes(`title="${TIP}"`) && HTML.includes(`<span id="${n}" class="sta-n hide">0</span>`) && inPane(b, pane, next), btn(b)));
    const wired = [['ads/search-terms.js', "staRlOpen('st')"], ['ads/ngram.js', "staRlOpen('ngram')"], ['ads/placement-decide.js', "staRlOpen('plc')"], ['ads/daypart.js', "staRlOpen('daypart')"], ['ads/inv-guard.js', "staRlOpen('invguard')"]];
    ok('each opens the list on its own page\'s view', wired.every(([f, s]) => read(f).includes(s)));
    const C = fresh();
    C.run(`ST_RL.items.find(x => x.id === 'iStockAd').status = 'approved'; ST_RL.items.find(x => x.id === 'iStockBid').status = 'removed'; staRlBadge();`);
    const n = id => C.els[id].textContent + (C.els[id].classList.contains('hide') ? ' hidden' : '');
    ok('the counts: each page\'s open items (waiting, approved, failed) — Search terms 6, N-Gram 1, Placement 1, Dayparting 1, Inventory Guard 2 (one removed)',
      String(n('stRlN')) === '6' && String(n('ngRlN')) === '1' && String(n('plxRlN')) === '1' && String(n('dpRlN')) === '1' && String(n('igRlN')) === '2', ['stRlN', 'ngRlN', 'plxRlN', 'dpRlN', 'igRlN'].map(n));
    ok('…the tooltip while the list is kept in this browser', C.els.igRlBtn.title === TIP && C.els.dpRlBtn.title === TIP);
    C.run(`ST_RL.items = []; staRlBadge();`);
    ok('…a page with none: the count hidden', n('igRlN') === '0 hidden');
    C.run(`$('paneInvguard').classList.remove('hide'); IG.loaded = true; ST_RL.items = ${MAKE}; renderInvGuard();`);
    ok('Inventory Guard\'s page sets its count as it draws', C.els.igRlN.textContent === 3 || C.els.igRlN.textContent === '3', C.els.igRlN.textContent);
  }

  console.log('== edit a bid or % before approving: kept in the item\'s trail ==');
  {
    const C = fresh();
    await C.run(`staRlOpen('all')`);
    const why = await C.run(`staRlEdit('iBid', '0.95')`);
    const x = C.run(`ST_RL.items.find(x => x.id === 'iBid')`);
    const last = x.trail[x.trail.length - 1];
    ok('a bid: the new bid kept, its words follow', why === '' && x.bid.to === 0.95 && x.bid.dir === 'up' && x.what === '$0.80 → $0.95', [why, x.bid, x.what]);
    ok('…a step "edited" in its trail: what it was and became, who and when', last.act === 'edited' && last.note === 'Bid $1.00 → $0.95' && last.from === 1 && last.to === 0.95 && last.person === 'Asha' && last.t > 0, last);
    ok('…PPC History names the step', C.run('PPCH_VERB.edited') === 'Changed before approving');
    ok('…and the row says so', /Changed before approving: Bid \$1\.00 → \$0\.95 · Asha/.test(rowTxt(C.els.stRlTable.innerHTML, 'iBid')), rowTxt(C.els.stRlTable.innerHTML, 'iBid'));
    await C.run(`staRlEdit('iBid', '0.70')`);
    ok('lowered under the bid it had: now "Lower bid"', C.run(`staKindName(ST_RL.items.find(x => x.id === 'iBid'))`) === 'Lower bid');
    const before = JSON.stringify(C.run(`ST_RL.items.find(x => x.id === 'iExact')`));
    const bad = await C.run(`staRlEdit('iExact', '0.01')`);
    ok('out of range (under $0.02): refused, nothing saved, it says why', bad === 'out of range' && JSON.stringify(C.run(`ST_RL.items.find(x => x.id === 'iExact')`)) === before && /not changed/.test(C.els.stRlSel.innerHTML), C.els.stRlSel.innerHTML);
    await C.run(`staRlEdit('iExact', '1.25')`);
    ok('a new exact keyword\'s bid: its words follow', C.run(`ST_RL.items.find(x => x.id === 'iExact').newBid`) === 1.25 && /at \$1\.25 in Group AG8/.test(C.run(`ST_RL.items.find(x => x.id === 'iExact').what`)));
    await C.run(`staRlEdit('iPlc', '45')`);
    const plc = C.run(`ST_RL.items.find(x => x.id === 'iPlc')`);
    ok('a placement %: kept, its words and its stored call follow', plc.plc.to === 45 && plc.what === 'Top of Search +10% → +45%' && plc.api.body.campaigns[0].dynamicBidding.placementBidding.find(p => p.placement === plc.plc.amz).percentage === 45, [plc.what, plc.api]);
    await C.run(`staRlEdit('iStockBid', '1.1')`);
    ok('Inventory Guard\'s bid: kept, and its bulk row carries it', C.run(`ST_RL.items.find(x => x.id === 'iStockBid').stock.bid.to`) === 1.1 && C.run(`staBulkRow(ST_RL.items.find(x => x.id === 'iStockBid')).row.Bid`) === 1.1);
    ok('no edit for a pause, a negative or a dayparting rule (it applies from its schedule)', !/data-rledit="iPause"|data-rledit="iNeg"|data-rledit="iDp"|data-rledit="iStockCp"/.test(C.els.stRlTable.innerHTML));
    C.run(`ST_RL.items.find(x => x.id === 'iPause').status = 'approved'; ST_RL.items.find(x => x.id === 'iExact').status = 'approved'; staRlDraw();`);
    const r = await C.run(`staRlEdit('iExact', '1.5')`);
    ok('an approved item: no box, and an edit is refused (un-approve it first)', !/data-rledit="iExact"/.test(C.els.stRlTable.innerHTML) && r === 'not waiting' && C.run(`ST_RL.items.find(x => x.id === 'iExact').newBid`) === 1.25);
  }

  console.log('== approve / remove act on the ticked rows of the view on screen ==');
  {
    const C = fresh();
    await C.run(`staRlOpen('invguard')`);
    await tick(C, ['iStockAd', 'iStockCp', 'iNeg']);   // iNeg ticked earlier in another view
    C.run('staRlDraw()');
    ok('a tick from another view is dropped when this view draws', JSON.stringify(C.run('[...ST_RL.sel].sort()')) === '["iStockAd","iStockCp"]');
    await C.run(`staRlSet('approved')`);
    const st = id => C.run(`ST_RL.items.find(x => x.id === '${id}').status`);
    ok('Approve: the two ticked in Inventory Guard\'s view, nothing else', st('iStockAd') === 'approved' && st('iStockCp') === 'approved' && st('iNeg') === 'review' && st('iStockBid') === 'review');
    const ap = C.run(`ST_RL.items.find(x => x.id === 'iStockAd').trail.map(e => e.act).join()`);
    ok('…each with its "approved" step', ap === 'added,approved', ap);
    await C.run(`staRlView('st'); staRlDraw();`);
    await tick(C, ['iPause', 'iExact']);
    await C.run(`staRlSet('removed')`);
    ok('Remove in Search terms\' view: those two only', st('iPause') === 'removed' && st('iExact') === 'removed' && st('iBid') === 'review' && st('iStockBid') === 'review');
    C.run(`ST_RL.tab = 'removed'; staRlDraw();`);
    ok('…and they show on that view\'s Removed tab', JSON.stringify(rowsOf(C.els.stRlTable.innerHTML).sort()) === '["iExact","iPause"]');
    await C.run(`staRlOpen('invguard')`);
    await tick(C, ['iStockAd']);
    await C.run(`staRlSet('review')`);
    ok('Un-approve in Inventory Guard\'s view', st('iStockAd') === 'review' && st('iStockCp') === 'approved');
  }

  console.log('== clashes: flagged on both rows with a link; never approved together ==');
  {
    const C = fresh();
    await C.run(`staRlOpen('all')`);
    const H = C.els.stRlTable.innerHTML;
    ok('Inventory Guard pauses campaign CP1; Search Term Analysis raises a bid in it: both rows flagged, each linking to the other',
      /Clashes with Raise bid · Search Term Analysis/.test(rowTxt(H, 'iStockCp')) && /data-rlgo="iBid"/.test(H.slice(H.indexOf('data-rlrow="iStockCp"'), H.indexOf('</tr>', H.indexOf('data-rlrow="iStockCp"'))))
      && /Clashes with Pause campaign \(stock\) · Inventory Guard/.test(rowTxt(H, 'iBid')) && /data-rlgo="iStockCp"/.test(H.slice(H.indexOf('data-rlrow="iBid"'), H.indexOf('</tr>', H.indexOf('data-rlrow="iBid"'))))
      && /one pauses the campaign, the other raises a bid or adds in it/.test(rowTxt(H, 'iBid')), [rowTxt(H, 'iStockCp'), rowTxt(H, 'iBid')]);
    ok('the same keyword changed by two pages (a pause and Inventory Guard\'s bid on kw ag6): both flagged "both change the same keyword or target"',
      /Clashes with Bid \(stock\).*both change the same keyword or target/.test(rowTxt(H, 'iPause')) && /Clashes with Pause · Search Term Analysis/.test(rowTxt(H, 'iStockBid')), rowTxt(H, 'iPause'));
    ok('…the clashing rows marked, others not', /data-rlrow="iStockCp" class="sta-clash"/.test(H) && /data-rlrow="iBid" class="sta-clash"/.test(H) && !/data-rlrow="iNeg" class="sta-clash"/.test(H));
    C.run(`staRlView('invguard'); staRlDraw(); staRlGo('iBid');`);
    ok('the link opens the other row: All when this view does not hold it, the row marked', C.run('ST_RL.view') === 'all' && /data-rlrow="iBid" class="sta-clash sta-rlhit"/.test(C.els.stRlTable.innerHTML));
    await tick(C, ['iStockCp', 'iBid', 'iNeg']);
    await C.run(`staRlSet('approved')`);
    const st = id => C.run(`ST_RL.items.find(x => x.id === '${id}').status`);
    ok('both ticked together: both refused (the other approved), saying why', st('iStockCp') === 'review' && st('iBid') === 'review' && st('iNeg') === 'approved'
      && /2 not changed/.test(C.els.stRlSel.innerHTML) && /clashes with/.test(C.els.stRlSel.innerHTML) && /ticked too/.test(C.els.stRlSel.innerHTML), C.els.stRlSel.innerHTML);
    await tick(C, ['iStockCp']);
    await C.run(`staRlSet('approved')`);
    await tick(C, ['iBid']);
    await C.run(`staRlSet('approved')`);
    ok('one approved, the other then refused beside it', st('iStockCp') === 'approved' && st('iBid') === 'review' && /clashes with Pause campaign \(stock\) · Inventory Guard · .*\(approved\)/.test(C.els.stRlSel.innerHTML), C.els.stRlSel.innerHTML);
    ok('the old rule still holds: a negative and a new keyword for the same term where it blocks it', (() => {
      C.run(`ST_RL.items.push(Object.assign(staNegItem({ type: 'term', key: 'k9', brand: 'SP', term: 'linen napkins', kw: 'x', mt: 'BROAD', cid: 'CP8', ag: 'AG8', cn: 'c', agn: 'a', c: 1, sp: 1, o: 0, s: 0, kind: 'none' }, 'negativeExact', 'ag'), { id: 'iNeg2', status: 'approved' }));
        ST_RL.items.find(x => x.id === 'iExact').status = 'approved';`);
      return /a negative and a new keyword for the same term/.test(C.run(`staClashOf(ST_RL.items.find(x => x.id === 'iExact'))`));
    })());
  }

  console.log('== the bulk file preview: rows by page; what it cannot carry listed with why ==');
  {
    const C = fresh();
    C.run(`['iNeg', 'iPlc', 'iStockCp', 'iStockAd', 'iDp', 'iOdd', 'iWord'].forEach(id => { ST_RL.items.find(x => x.id === id).status = 'approved'; }); ST_RL.items.find(x => x.id === 'iBid').status = 'removed';`);
    await C.run(`staRlOpen('all')`);
    C.run(`ST_RL.preview = true; staRlDraw();`);
    const H = C.els.stRlTable.innerHTML, T = strip(H);
    const heads = (H.match(/<tr class="sta-batch[^"]*"><td><\/td><td colspan="9"><b>([^<]+)<\/b>/g) || []).map(s => s.replace(/.*<b>/, '').replace('</b>', ''));
    ok('grouped by page: Search Term Analysis, N-Gram Analysis, Placement, Inventory Guard — then "Can\'t go in the file"', JSON.stringify(heads) === JSON.stringify(['Search Term Analysis', 'N-Gram Analysis', 'Placement', 'Inventory Guard', 'Can&#39;t go in the file']), heads);
    ok('a product ad with no Ad ID listed with its reason, never dropped', /Pause product ad \(stock\) · Inventory Guard · S2 A product ad needs its Ad ID in Amazon's bulk sheet/.test(T), T.slice(T.indexOf("Can't go"), T.indexOf("Can't go") + 600));
    ok('…a dayparting rule and a kind not known, each with why', /Dayparting rule · Dayparting · Weekday mornings A dayparting rule changes bids by the hour/.test(T) && /Change \(budget\) · another page · Ridhi · CP9 Sellora cannot write this kind of change \(budget\)/.test(T));
    const nRows = (H.match(/<tr(?: class="sta-clash")?><td><\/td>/g) || []).length, nWait = (H.match(/class="sta-wait"/g) || []).length;
    ok('every approved item is a row or a "can\'t" line (7 = 4 + 3)', nRows === 4 && nWait === 3, [nRows, nWait]);
    ok('the campaign row of Inventory Guard\'s pause shows what it does', /Campaign Update Ridhi · CP1 — \(whole campaign\) the campaign · paused/.test(T), T);
    ok('the line says what cannot go', /3 can't go in the file: listed at the bottom/.test(C.els.stRlSub.textContent) && /3 approved changes can't go in the file and stay approved/.test(C.els.stRlSel.textContent));
    C.run(`ST_RL.preview = false; staRlView('invguard'); ST_RL.preview = true; staRlDraw();`);
    const I = strip(C.els.stRlTable.innerHTML);
    ok('Inventory Guard\'s view: its own only (the campaign row; the product ad it cannot carry)', /Inventory Guard 1 row/.test(I) && !/Search Term Analysis|Placement|Dayparting/.test(I) && /S2 A product ad needs its Ad ID/.test(I), I);
    C.run(`ST_RL.preview = false; staRlView('all'); staRlDraw();`);
    await tick(C, ['iPlc']);
    C.run(`ST_RL.preview = true; staRlDraw();`);
    ok('ticked approved rows: the file takes those only', /Download file · 1 row/.test(C.els.stRlDl.textContent) && /Placement 1 row/.test(strip(C.els.stRlTable.innerHTML)), C.els.stRlDl.textContent);
  }

  console.log('== Details: the page\'s own drawer, else the item\'s; the list comes back when it closes ==');
  {
    const C = fresh();
    C.run(`$('paneInvguard').classList.remove('hide'); IG.loaded = true; renderInvGuard(); ST_RL.items = ${MAKE};`);
    await C.run(`staRlOpen('all')`);
    const a = C.run(`staRlDetails('iStockAd')`);
    ok('a stock change: Inventory Guard\'s drawer on its product, the list stepped aside', a === 'page' && C.run('PK.dr.key') === 'ig:B0A2' && C.els.stRl.classList.contains('hide'), [a, C.run('PK.dr && PK.dr.key')]);
    C.run('pkDrawerClose()');
    await new Promise(r => setTimeout(r, 5));
    ok('…closing it brings the list back', !C.els.stRl.classList.contains('hide'));
    const b = C.run(`staRlDetails('iDp')`);
    const body = strip(C.els.pkDrBody.innerHTML);
    ok('a dayparting rule: the item\'s own details in the same drawer (why, figures, now → after, where, its steps)', b === 'own' && C.run('PK.dr.key') === 'rl:iDp'
      && /Hourly proposal/.test(body) && /Normal bids → \+20% bids/.test(body) && /Ridhi · CP7/.test(body) && /Added to the review list/.test(body), body);
    C.run('pkDrawerClose()');
  }

  console.log('== Inventory Guard: the cards full width; the refresh saying why it is off ==');
  {
    const rule = sel => { const i = CSS.lastIndexOf(sel + '{'); return i < 0 ? '' : CSS.slice(i, CSS.indexOf('}', i)); };
    ok('a recommendation is one full-width column (no column of its own for the action bar), at every width', /grid-template-columns:minmax\(0,1fr\);/.test(rule('  #paneInvguard .ig-item'))
      && !/#paneInvguard \.ig-item[^{]*\{[^}]*minmax\(0,1fr\) auto/.test(CSS) && /grid-template-columns:minmax\(0,1fr\)$/.test(rule('  #paneInvguard .ig-item:not(:has(.ig-ipic))')), rule('  #paneInvguard .ig-item'));
    ok('…its action bar under it, in a row that wraps, no minimum width', /flex-wrap:wrap/.test(rule('  #paneInvguard .ig-iact')) && /min-width:0/.test(rule('  #paneInvguard .ig-iact')) && !/flex-direction:column/.test(rule('  #paneInvguard .ig-iact')));
    ok('tokens only (both themes) and no !important added in these rules', !/#[0-9a-f]{3,6}|!important/i.test(rule('  #paneInvguard .ig-item') + rule('  #paneInvguard .ig-iact') + rule('  .sta-rlbar') + rule('  button.sta-rlview')));
    const SRC2 = SRC + '\n;\n' + ['core/stock-doc.js', 'sales/forecast.js'].map(f => `/* ${f} */\n` + read(f)).join('\n;\n');
    const R = IGT.app({ src: SRC2 });
    IGT.fixture(R, { stockH: 30 });
    R.run(`$('paneInvguard').classList.remove('hide'); IG.loaded = true; renderInvGuard();`);
    const pull = () => { const h = R.run('igRsHtml()'); const m = /<button[^>]*data-igrs="pull"[^>]*>([^<]*)<\/button>/.exec(h); return { h, label: m ? m[1] : '', off: m && /disabled/.test(m[0]) }; };
    let p = pull();
    ok('the test site: the button itself says "Refresh runs on live Sellora only", and under it what to do (refresh on live Sellora, then Read saved stock again)', p.off && p.label === 'Refresh runs on live Sellora only'
      && /refresh on live Sellora\. &quot;Read saved stock again&quot; picks up a refresh/.test(p.h) && /title="Test site: stock refreshes on live Sellora"/.test(p.h), p.h);
    R.run(`location.hostname = 'sellora.web.app'; globalThis.alMay = () => false;`);
    p = pull();
    ok('live, without Listing Health or Inventory Age access: "Refresh needs Listing Health access", ask an admin (Access page) or a colleague', p.off && p.label === 'Refresh needs Listing Health access'
      && /ask an admin to add it on the Access page — or ask a colleague who has it to refresh/.test(p.h), p.h);
    R.run(`IG.rsMsg = 'Stock now read 2 Dec, 18:00.';`);
    p = pull();
    ok('…a message from an earlier read no longer hides why it is off', /Stock now read/.test(p.h) && /ask an admin/.test(p.h));
    R.run(`IG.rsMsg = ''; globalThis.alMay = () => true;`);
    p = pull();
    ok('live, with the access: "Refresh stock now", on', !p.off && p.label === 'Refresh stock now' && !/ig-rsoff/.test(p.h), p.h);
    R.run(`igDemoSet(true)`);
    p = pull();
    ok('Demo data: "Refresh: off in the demo"', p.off && p.label === 'Refresh: off in the demo');
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
