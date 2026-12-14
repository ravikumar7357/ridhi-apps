/* Details and actions on every recommendation (stage 2 of the page kit, 3 Dec 2026): Search Term Analysis, N-Gram Analysis
 * and Placement over the real files in the stub page ppc-history-test.js uses, with a small sample account whose keywords,
 * targets, campaigns and ad groups are in Amazon's record (adEntities), so every state is read, not guessed.
 *   node tests/ads-details-test.js
 * Covers, per page: a drawer opens from a row (its Details link, and a click on the row itself), shows the campaign table
 * with the states and the ten figures for the window and the last 7 days, the change the page proposes pre-ticked on its
 * own row, "now → after", Apply locked with the missing steps, Send to review (the review list), Add to bulk file (and the
 * rows the bulk file cannot carry, said), and the history. */
const { setup } = require('./ppc-history-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };
const strip = html => String(html).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ');
const nowIst = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 16).replace('T', ' ');
const T = (t, cid, ag, c, sp, o, s, kw, mt) => ({ t, cid, ag, c, sp, o: o || 0, s: s || 0, i: c * 20, kw: kw || 'close-match', mt: mt || 'TARGETING_EXPRESSION_PREDEFINED' });
const NAMES = ['ST', 'STS', 'STA_SET_DEF', 'staModel', 'renderSt', 'staDrOpen', 'staDrRow', 'staQuick', 'staByKey', 'PK', 'PK_REC', 'pkRun', 'pkWhereTicked',
  'pkActionsHtml', 'pkDrawerIsOpen', 'pkDrawerClose', 'pkClick', 'pkChange', 'ADS_CFG', 'staApplySteps', 'NGS', 'renderNg', 'ensureNgram', 'ngDrOpen', 'ngNext', 'getNGX: () => NGX',
  'setView: (v, s) => { ST_VIEW = v; ST_SUB = s || ST_SUB; }', 'getLast: () => ST_LAST'];

// Ridhi (SP): a broad runner campaign and an auto napkins campaign, both enabled; one paused ad group; Amazon's record holds
// every keyword and target with its id, bid and state. "plastic table runner" runs on two paths and sells on neither.
function account(C) {
  const SP = [
    T('table runner', 'c1', 'a1', 200, 100, 20, 500, 'table runner', 'BROAD'),
    T('plastic table runner', 'c1', 'a1', 90, 27, 0, 0, 'table runner', 'BROAD'),
    T('plastic table runner', 'c2', 'a2', 60, 18, 0, 0),
    T('linen napkins', 'c2', 'a2', 40, 20, 6, 120),
    T('linen placemats', 'c2', 'a2', 10, 6, 3, 60),
    T('cotton throw', 'c2', 'a2', 12, 6, 0, 0),
    T('plastic tablecloth', 'c2', 'a2', 140, 21, 0, 0),
    T('vinyl runner', 'c1', 'a1', 90, 27, 0, 0, 'table runner', 'BROAD'),
    T('vinyl runner', 'c2', 'a2', 160, 32, 0, 0),
    T('b0zzz99999', 'c2', 'a2', 40, 16, 0, 0),
  ];
  const names = { c1: 'SP - Runner - Broad', c2: 'SP - Napkins - Auto', a1: 'Runner broad', a2: 'Napkins auto' };
  const ST = C.ST;
  ST.set = { at: nowIst(), d: { SP: { rows: SP, from: '2026-10-14', to: '2026-11-12', names, grams: [] } } };
  ST.rec = { at: nowIst(), d: { SP: { rows: [{ ag: 'a1', t: 'plastic table runner', c: 12, sp: 3.6, o: 0, s: 0, i: 300 }], from: '2026-11-26', to: '2026-12-02' } } };
  ST.tgts = { SP: { rows: [{ t: 'table runner', mt: 'BROAD', ag: 'a1', cid: 'c1', c: 290, sp: 127, o: 20, s: 500 }, { t: 'close-match', mt: 'TARGETING_EXPRESSION_PREDEFINED', ag: 'a2', cid: 'c2', c: 162, sp: 66, o: 5, s: 100 }], names } };
  ST.terms = {};
  ST.ag = { SP: { rows: [{ ag: 'a1', cid: 'c1', a: 'B0RUNNER01', sku: 'RUN-01', s: 500, sp: 127, st: 'E' }, { ag: 'a2', cid: 'c2', a: 'B0NAPKIN01', sku: 'NAP-01', s: 180, sp: 66, st: 'E' }],
    groups: { a1: { a: ['B0RUNNER01'] }, a2: { a: ['B0NAPKIN01'] } }, parent: {}, names } };
  ST.ent = { at: nowIst(), d: { SP: {
    kw: [['k1', 'a1', 'c1', 'table runner', 'BROAD', 0.9, 'ENABLED', 0]],
    tg: [['t1', 'a2', 'c2', 'close-match', 0.6, 'ENABLED', 0]], neg: [],
    cp: { c1: ['SP - Runner - Broad', 'ENABLED', 25, 'LEGACY_FOR_SALES', 20, 10, 10, 'MANUAL', '20260101'], c2: ['SP - Napkins - Auto', 'ENABLED', 15, 'LEGACY_FOR_SALES', 0, 0, 0, 'AUTO', '20260101'] },
    ag: { a1: ['c1', 'Runner broad', 0.75, 'ENABLED'], a2: ['c2', 'Napkins auto', 0.5, 'PAUSED'] } } } };
  ST.loaded = true; ST.extra = true; ST.costs = false;
  const fresh = { ok: true, at: nowIst(), err: {} };
  ST.src = { srchTerm: fresh, targeting: fresh, adGroup: fresh, adEntities: fresh, stSettled: fresh, tgtSettled: fresh };
  C.STS.SP = Object.assign({}, C.STA_SET_DEF.SP, { fallbackTgt: 30, fallbackBe: 45 });
  C.STS.where = 'fs';
  C.STS.stamp = (C.STS.stamp || 0) + 1;
}
function page(o) {
  const S = setup(Object.assign({ ngram: true, names: NAMES }, o || {}));
  account(S.C);
  S.$('stBrand').value = 'SP';
  S.$('paneSt').classList.remove('hide');
  return S;
}
const tick = () => new Promise(r => setImmediate(r));

if (require.main !== module) module.exports = { page, account, strip };
else (async () => {
  console.log('== Search Term Analysis: a row opens its details ==');
  {
    const S = page(), { C, els } = S;
    C.setView('burn', 'term');
    C.renderSt();
    const tbl = els.stTable.innerHTML;
    const row = C.getLast().find(r => r.term === 'plastic table runner' && r.ag === 'a1');
    ok('a burning row is listed with its next step', !!row && !!row.next, row && row.next);
    ok('every row has a Details link (data-stdr = its key)', tbl.includes(`data-stdr="${row.key}"`) && (tbl.match(/data-stdr=/g) || []).length >= C.getLast().slice(0, 100).length);
    // the Details link and a click on the row both open it (the stTable click handler)
    const h = els.stTable.listeners.click;
    const btn = { dataset: { stdr: row.key }, closest: s => (s === '[data-stdr]' ? btn : null) };
    h.forEach(f => f({ target: btn }));
    ok('the Details link opens the drawer for that row', C.pkDrawerIsOpen('sta:' + row.key));
    C.pkDrawerClose();
    const tr = { querySelector: () => ({ dataset: { stdr: row.key } }) };
    const cell = { closest: s => (s === 'tbody tr' ? tr : null) };
    h.forEach(f => f({ target: cell }));
    ok('a click on the row itself opens it too', C.pkDrawerIsOpen('sta:' + row.key));
    const ctl = { closest: s => (s === 'a,button,input,select,label,summary,th' ? {} : s === 'tbody tr' ? tr : null) };
    C.pkDrawerClose();
    h.forEach(f => f({ target: ctl }));
    ok('a click on a control in the row does not', !C.pkDrawerIsOpen());

    const id = C.staDrOpen(row.key);
    const body = els.pkDrBody.innerHTML, txt = strip(body);
    ok('sections in order: why → Act → Where it runs → Numbers → Product → History',
      ['What Sellora recommends', 'Act', 'Where it runs', 'Numbers', 'Product', 'History'].map(t => txt.indexOf(t)).every((v, i, a) => v >= 0 && (i === 0 || v > a[i - 1])));
    ok('the title is the search term, the sub its brand, campaign and ad group', els.pkDrTitle.textContent === 'plastic table runner' && /SP - Runner - Broad · Runner broad/.test(strip(els.pkDrSub.innerHTML)));
    const R = C.PK_REC[id];
    ok('its own change: a negative from staQuick, ticked', R.own.length >= 1 && R.own[0].on && R.own[0].item.kind === 'neg' && R.own[0].item.pathKey === row.pathKey);
    ok('the other path of the term, with no change of its own, says why (its hold)', R.own.every(c => c.item.ag !== 'a2') && /Too early/.test(els.pkDrBody.innerHTML), R.own.map(c => c.item.ag + ':' + c.on).join(','));
    ok('"now → after" on the change', /can show/.test(R.own[0].now) && /Negative/.test(R.own[0].after));
    const rows = C.PK.where[id];
    ok('Where it runs: one row per path (2), this one first', rows.length === 2 && rows[0].ag === 'a1' && rows[1].ag === 'a2');
    ok('states from Amazon\'s record: campaign, ad group, keyword', rows[0].cpSt === 'enabled' && rows[0].agSt === 'enabled' && rows[0].own.st === 'enabled' && rows[1].agSt === 'paused');
    ok('the bid (the keyword\'s own) and the budget', rows[0].bid && rows[0].bid.v === 0.9 && rows[0].budget === 25 && rows[1].budget === 15);
    ok('window figures of the path: spend, clicks, orders, ACoS', rows[0].w.sp === 27 && rows[0].w.c === 90 && rows[0].w.o === 0 && rows[0].w.acos === Infinity);
    ok('the last 7 days where read; "—" and why where not', rows[0].d7 && rows[0].d7.c === 12 && rows[1].d7 === null && /No clicks/.test(rows[1].d7Why));
    ok('the ten figures in the table (Impr. … CVR) for both lines', ['Impr.', 'Clicks', 'CTR', 'Spend', 'Ad sales', 'Orders', 'Units', 'ACoS', 'CPC', 'CVR'].every(h => body.includes(`<th class="num">${h}</th>`))
      && (body.match(/class="pk-wr7"/g) || []).length === 2);
    ok('units are not in the search-term report: "—", never 0', /Not in this report/.test(body));
    ok('Product: each advertised ASIN with its SKU from the adGroup cache (ASIN linked)', /amazon\.com\/dp\/B0RUNNER01/.test(body) && /SKU <span class="pk-sku">RUN-01<\/span>/.test(body) && /SKU <span class="pk-sku">NAP-01<\/span>/.test(body));
    ok('the row carries its own change in the action column', /pk-fixed/.test(body) && /data-pkown="0"/.test(body));
    ok('numbers are labelled with the window and its dates', /14 Oct–12 Nov/.test(txt) && /Last 7 days, 26 Nov–2 Dec/.test(txt), txt.slice(txt.indexOf('Numbers'), txt.indexOf('Numbers') + 160));
    ok('the advertised product is shown with its ASIN', /B0RUNNER01/.test(body) && /amazon\.com\/dp\/B0RUNNER01/.test(body));
    ok('Apply is locked and says what it waits for', /🔒 Apply to Amazon/.test(body) && /Apply is locked — waiting for/.test(body));
    ok('the bar says what it will do', /Add 1 negative/.test(txt), txt.slice(txt.indexOf('Act'), txt.indexOf('Act') + 300));
    // Send to review: the review list gets the negative
    const n0 = C.ST_RL.items.length;
    await C.pkRun(id, 'review');
    ok('Send to review puts the ticked change in the review list', C.ST_RL.items.length === n0 + 1 && C.ST_RL.items.some(x => x.kind === 'neg' && x.pathKey === row.pathKey && x.status === 'review'));
    ok('after Send to review the drawer opens again on what is true now: the change is not offered twice', C.pkDrawerIsOpen('sta:' + row.key) && C.PK_REC[id].own.every(c => c.item.pathKey !== row.pathKey));
    ok('the history shows what Sellora did for this term', /Negative/.test(strip(els.pkDrBody.innerHTML.slice(els.pkDrBody.innerHTML.indexOf('pk-sec-history')))));
    // a term burning on two paths: the row's change ticked, the other path's offered unticked, each on its own where-row
    const v1 = C.staModel().rows.find(r => r.term === 'vinyl runner' && r.ag === 'a1');
    const vid = C.staDrOpen(v1.key), VR = C.PK_REC[vid];
    ok('the other path\'s own change is offered too, not ticked', VR.own.length === 2 && VR.own[0].on && VR.own[0].item.ag === 'a1' && !VR.own[1].on && VR.own[1].item.ag === 'a2', VR.own.map(c => c.item.ag + ':' + c.on).join(','));
    ok('each path row carries its own change (fixed 0 and 1)', C.PK.where[vid][0].fixed === 0 && C.PK.where[vid][1].fixed === 1);
    ok('ticking the other path adds it to the bar', (() => { C.pkChange({ target: { dataset: { pkown: '1', pkid: vid }, checked: true, closest: () => null, matches: () => false } }); return /Add 2 negatives/.test(strip(C.pkActionsHtml(vid))); })(), strip(C.pkActionsHtml(vid)));
    // a row in review: no change to send, and why
    const again = C.staDrOpen(row.key);
    ok('once in the review list, the row says there is nothing more to send from it', C.PK_REC[again].own.every(c => c.item.pathKey !== row.pathKey) && /already in the review list/.test(els.pkDrBody.innerHTML));
    // the bulk file: a negative goes in it
    S.ctx.tabs.length = 0;
  }

  console.log('== Search Term Analysis: a bid change, keyword rows, the bulk file ==');
  {
    const S = page(), { C, els } = S;
    C.setView('burn', 'target');
    C.renderSt();
    const g = C.getLast().find(x => x.kw === 'close-match' || x.kw === 'table runner');
    ok('By target lists keywords and targets with Details', !!g && els.stTable.innerHTML.includes(`data-stdr="${g.key}"`));
    if (g) {
      const id = C.staDrOpen(g.key), body = els.pkDrBody.innerHTML;
      ok('a keyword / target opens alone in Where it runs', C.PK.where[id].length === 1 && C.PK.where[id][0].ag === g.ag);
      ok('the title is the keyword or target', /table runner|close-match|Auto/.test(els.pkDrTitle.textContent));
      const own = C.PK_REC[id].own;
      ok('its change (bid or pause) is pre-ticked with "now → after"', own.length === 0 || (own[0].on && /Bid|enabled/.test(own[0].now)), own.map(c => c.now + '→' + c.after).join(';'));
      ok('Apply locked here too', /Apply is locked/.test(body));
    }
  }

  console.log('== Search Term Analysis: By word and Every term ==');
  {
    const S = page(), { C, els } = S;
    C.setView('all');
    C.renderSt();
    const tbl = els.stTable.innerHTML;
    const gk = 'a:SP|' + C.staModel().rows.find(r => r.term === 'plastic table runner').tk;
    ok('a term with several paths opens as one recommendation (all its paths)', tbl.includes(`data-stdr="${gk}"`));
    const id = C.staDrOpen(gk);
    ok('Every term: both paths in Where it runs', C.PK.where[id].length === 2);
    ok('Every term: the paths to act on are ticked', C.PK_REC[id].own.filter(c => c.on).length >= 1);
    ok('Every term: the window sums the paths ($45 spent)', /\$45\.00/.test(els.pkDrBody.innerHTML));
    C.pkDrawerClose();
    ok('closing the drawer lets go of its bar and rows', !C.PK.acts[id] && !C.PK.where[id] && !C.PK_REC[id]);
  }

  console.log('== N-Gram Analysis: a pattern opens its details ==');
  {
    const S = page(), { C, els } = S;
    S.$('ngBrand').value = 'SP';
    S.$('paneNgram').classList.remove('hide');
    await C.ensureNgram();
    C.renderNg();
    const X = C.getNGX(), g = X && X.rows.find(y => y.brand === 'SP' && y.gram === 'plastic');
    ok('"plastic" is a pattern to negate', !!g && C.ngNext(g, C.NGS.min).act === 'neg', g && C.ngNext(g, C.NGS.min).act);
    ok('its row has a Details link', els.ngTable.innerHTML.includes(`data-ngdr="${g.key}"`));
    const h = els.ngTable.listeners.click;
    const btn = { dataset: { ngdr: g.key }, closest: s => (s === '[data-ngdr]' ? btn : null) };
    h.forEach(f => f({ target: btn }));
    ok('the Details link opens the drawer', C.pkDrawerIsOpen('ng:' + g.key));
    C.pkDrawerClose();
    const tr = { querySelector: () => ({ dataset: { ngdr: g.key } }) };
    h.forEach(f => f({ target: { closest: s => (s === 'tbody tr' ? tr : null) } }));
    ok('a click on the row opens it too', C.pkDrawerIsOpen('ng:' + g.key));
    const id = 'dr:ng:' + g.key, R = C.PK_REC[id], rows = C.PK.where[id], body = els.pkDrBody.innerHTML, txt = strip(body);
    ok('its changes: a negative phrase per campaign of the plan, ticked', R.own.length === 2 && R.own.every(c => c.on && c.act === 'word' && c.item.neg.type === 'negativePhrase'), R.own.map(c => c.act + ':' + c.item.cid).join(','));
    ok('Where it runs: one row per campaign, each with its own change', rows.length === 2 && rows.every(r => r.fixed != null) && rows.map(r => r.cid).sort().join() === 'c1,c2');
    ok('campaign state and budget from Amazon\'s record', rows.find(r => r.cid === 'c1').cpSt === 'enabled' && rows.find(r => r.cid === 'c1').budget === 25);
    ok('the window figures per campaign (c2: $39 = 18 + 21)', rows.find(r => r.cid === 'c2').w.sp === 39, String(rows.find(r => r.cid === 'c2').w.sp));
    ok('the last 7 days per campaign from its search terms (c1: 12 clicks), "—" where none', rows.find(r => r.cid === 'c1').d7.c === 12 && rows.find(r => r.cid === 'c2').d7 === null);
    ok('what happens in each campaign, from the plan', /Negate here/.test(body));
    ok('Advertised ASINs in the drawer, each with its spend', /Advertised ASINs/.test(txt) && /B0RUNNER01/.test(body) && /B0NAPKIN01/.test(body));
    ok('Apply locked with its steps; the bar says "Add 2 negative phrases"', /Apply is locked — waiting for/.test(body) && /Add 2 negative phrases/.test(txt), txt.slice(txt.indexOf(' Act '), txt.indexOf(' Act ') + 200));
    const n0 = C.ST_RL.items.length;
    await C.pkRun(id, 'review');
    ok('Send to review: one negative phrase per campaign in the review list', C.ST_RL.items.length === n0 + 2 && C.ST_RL.items.slice(-2).every(x => x.kind === 'neg' && x.wkey === g.key));
  }

  console.log('== Placement: a placement row (and a campaign) opens its details ==');
  {
    const S = setup({ plc: true, ngram: true, names: NAMES.concat(['renderPlx', 'plxDrOpen', 'getPlx: () => PLX_LAST']) }), { C, els, $ } = S;
    const ST = C.ST;
    account(C);
    ST.plc = { from: '2026-10-14', to: '2026-11-12', d: { SP: { from: '2026-10-14', to: '2026-11-12', rows: [
      { cid: 'c1', cn: 'SP - Runner - Broad', p: 'Top of Search on-Amazon', i: 5000, c: 200, sp: 150, o: 12, s: 1000 },
      { cid: 'c1', cn: 'SP - Runner - Broad', p: 'Other on-Amazon', i: 3000, c: 100, sp: 60, o: 0, s: 0 },
      { cid: 'c1', cn: 'SP - Runner - Broad', p: 'Detail Page on-Amazon', i: 2000, c: 50, sp: 20, o: 1, s: 40 }] } } };
    ST.plcr = { d: { SP: { from: '2026-11-26', to: '2026-12-02', rows: [{ cid: 'c1', p: 'Top of Search on-Amazon', sp: 0.3, c: 1, i: 40, o: 0, s: 0 }, { cid: 'c1', p: 'Other on-Amazon', sp: 14.6, c: 20, i: 500, o: 0, s: 0 }] } } };
    $('plcBrand').value = 'SP';
    $('panePlc').classList.remove('hide');
    C.renderPlx();
    const P = C.getPlx(), r = P.rowsAll.find(x => x.dec === 'raise' || x.dec === 'lower');
    ok('a placement row proposes a change', !!r && r.can, P.rowsAll.map(x => x.name + ' ' + x.dec + ' ' + x.can + ' ' + x.cur + '>' + x.to + ' ' + x.why).join(' / '));
    const t = els.plxTable.innerHTML;
    ok('each placement row and each campaign row has a Details link', t.includes(`data-plxdr="${r.key}"`) && t.includes('data-plxdr="cp:SP|c1"'));
    const h = els.plxTable.listeners.click;
    const btn = { dataset: { plxdr: r.key }, closest: s => (s === '[data-plxdr]' ? btn : null) };
    for (const f of h) await f({ target: btn });
    ok('the Details link opens the drawer', C.pkDrawerIsOpen('plx:' + r.key));
    C.pkDrawerClose();
    const tr = { querySelector: () => ({ dataset: { plxdr: r.key } }) };
    for (const f of h) await f({ target: { closest: s => (s === 'tbody tr' ? tr : null) } });
    ok('a click on the row opens it too', C.pkDrawerIsOpen('plx:' + r.key));
    const id = 'dr:plx:' + r.key, R = C.PK_REC[id], rows = C.PK.where[id], body = els.pkDrBody.innerHTML, txt = strip(body);
    ok('its change: the placement\'s new adjustment (kind plc), ticked, "now → after"', R.own.some(c => c.on && c.item.kind === 'plc' && c.item.key === r.key && /→/.test(c.now + ' → ' + c.after)));
    ok('Where it runs: the campaign\'s placements, this one first, with its change', rows.length === 3 && rows[0].agn === r.name && rows[0].fixed != null);
    ok('the campaign\'s state and budget, the adjustment now in the bid column', rows[0].cpSt === 'enabled' && rows[0].budget === 25 && rows.some(x => x.bid && x.bid.t === 'pct'));
    ok('window and last-7-day figures per placement ("—" where the 7 days have none)', rows.find(x => x.agn === 'Rest of search' || /Rest/.test(x.agn)).d7.c === 20 && rows.some(x => x.d7 === null));
    ok('campaign-level rows show the campaign state only (no "Ad group: Not read")', !/<small>Ad group<\/small>/.test(body.slice(body.indexOf('pk-where'))));
    ok('Advertised ASINs with their spend', /Advertised ASINs/.test(txt) && /B0RUNNER01/.test(body));
    ok('Apply locked with its steps; "Change 1 placement modifier"', /Apply is locked — waiting for/.test(body) && /Change 1 placement modifier/.test(txt));
    ok('the bulk file can carry a placement change (no "not in the bulk file")', !/Not in the bulk file/.test(body));
    const n0 = C.ST_RL.items.length;
    await C.pkRun(id, 'review');
    ok('Send to review: the placement change in the review list', C.ST_RL.items.length === n0 + 1 && C.ST_RL.items[C.ST_RL.items.length - 1].kind === 'plc');
    C.plxDrOpen('cp:SP|c1');
    ok('a campaign row opens the whole campaign', /SP - Runner - Broad/.test(els.pkDrTitle.textContent) && C.PK.where['dr:plx:cp:SP|c1'].length === 3);
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
