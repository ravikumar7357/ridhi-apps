/* Fix all titles (src/app/listing/title-fix.js) over the real Listing Rules, Workspace, Fix all, send path and Listing History, in a stub page.
 *   node tests/title-fix-test.js
 * Mock data: parent PB of napkins — good siblings that say "Block Print", one child per title problem (template — a word said twice in S1
 * and D1 since 2 Dec 2026, when size format / order stopped being problems — under-optimized, too long, keyword missing), one child with ALL of them, one whose Amazon facts have no material, one whose
 * Amazon colour is not the catalogue's, one whose colour is so long the required parts pass 75; parent PC (no Block Print in the family)
 * with a child whose print goes to fit 75. Every new title is judged again by every rule; edits are judged live; the test site sends
 * nothing; each send is in the change log (History, Put back) and Listing History ("Titles · Fix all"); fixed children leave the rows. */
const { load } = require('./listing-rules-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };
const strip = html => String(html).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const JUL = new Date(2026, 6, 15);
const wait = async (cond, n) => { for (let i = 0; i < (n || 400) && !cond(); i++) await new Promise(r => setTimeout(r, 1)); };
const GOOD = (size, color) => `Ridhi Cloth Napkins 100% Cotton ${size.replace('x', ' x ')} Inch Block Print - ${color}`;

/* The family. title: the title Amazon shows; cat: the catalogue's { color, size }; amz: what Amazon's attributes hold (?lfix=get) — by
 * default the catalogue's colour and size and "Cotton". */
const KIDS = {
  G0: { title: GOOD('18x18', 'Blue'), cat: { color: 'Blue', size: '18x18' } },
  G1: { title: GOOD('20x20', 'Red'), cat: { color: 'Red', size: '20x20' } },
  G2: { title: GOOD('18x18', 'Green'), cat: { color: 'Green', size: '18x18' } },
  G3: { title: GOOD('20x20', 'Grey'), cat: { color: 'Grey', size: '20x20' } },
  G4: { title: GOOD('18x18', 'Sage'), cat: { color: 'Sage', size: '18x18' } },
  // OUR TITLE FORMAT (20 Nov 2026): a title in its own word order is not an error — T1 now holds a real mistake, a misspelt word
  T1: { title: 'Ridhi Cloth Napkns 100% Cotton 18 x 18 Inch Block Print - Rust', cat: { color: 'Rust', size: '18x18' }, want: ['title_template'] },
  // (2 Dec 2026) a size is accepted as written: S1 and D1 now each say a word twice (a real title mistake); D1's "14 x 20" stays as written
  S1: { title: 'Ridhi Cloth Napkins Napkins 100% Cotton 20 x 20 Inch Block Print - Navy', cat: { color: 'Navy', size: '20x20' }, want: ['title_template'] },
  D1: { title: 'Ridhi Cloth Napkins 100% Cotton 14 x 20 Inch Block Print Print - Teal', cat: { color: 'Teal', size: '20x14' }, want: ['title_template'] },
  O1: { title: 'Ridhi Cloth Napkins Cotton 18 x 18 Inch Block Print - Pink', cat: { color: 'Pink', size: '18x18' }, want: ['title_length'] },
  L1: { title: 'Ridhi Cloth Napkins 100% Cotton 18 x 18 Inch Block Print Reusable Dinner Napkins for Kitchen Party - Ivory', cat: { color: 'Ivory', size: '18x18' }, want: ['title_length'] },
  K1: { title: 'Ridhi Cloth Napkins 100% Cotton 20 x 20 Inch Reusable Dinner - Mustard', cat: { color: 'Mustard', size: '20x20' }, want: ['title_keyword'] },
  A1: { title: 'Napkins Ridhi Cotton 14x20 - Plum', cat: { color: 'Plum', size: '20x14' }, want: ['title_keyword', 'title_length'] },   // (2 Dec 2026) "14x20", no unit: accepted as written
  M1: { title: 'Ridhi Cloth Napkins 100% Cotton 18 x 18 Inch Block Print Reusable Dinner Napkins for Party - Olive', cat: { color: 'Olive', size: '18x18' }, amz: { material: '' } },
  C1: { title: 'Ridhi Cloth Napkins 100% Cotton 20 x 20 Inch Block Print Reusable Dinner Napkins Set - Black', cat: { color: 'Black', size: '20x20' }, amz: { color: 'Red' } },
  X1: { title: 'Ridhi Cloth Napkins 100% Cotton 18 x 18 Inch Block Print Reusable Napkins - Indigo Blue and Rust Orange Stripe', cat: { color: 'Indigo Blue and Rust Orange Stripe', size: '18x18' } },
};
// Parent PC: no sibling says Block Print — the print is optional there and goes first (after the uses) to fit 75.
const KIDS_PC = {
  P0: { title: 'Ridhi Cloth Napkins 100% Cotton 18 x 18 Inch Reusable Dinner Napkins - Lime', cat: { color: 'Lime', size: '18x18' } },
  P1: { title: 'Ridhi Cloth Napkins 100% Cotton 20 x 20 Inch Reusable Dinner Napkins - Gold', cat: { color: 'Gold', size: '20x20' } },
  // P2: Amazon's pattern attribute says Block Print (its title does not, nor any sibling's): the print is a fact, but optional here
  P2: { title: 'Ridhi Cloth Napkins 100% Cotton 18 x 18 Inch Reusable Dinner Napkins Set - Dusty Rose Pink Stripe', cat: { color: 'Dusty Rose Pink Stripe', size: '18x18' }, amz: { pattern: 'Block Print' } },
};

function setup(opts) {
  opts = opts || {};
  const saved = [];
  let C;
  const amazon = opts.amazon || {};
  const sentTitle = sku => { const p = C.calls.filter(c => c.lfix === 'patch' && c.apply && c.sku === sku).slice(-1)[0]; const t = p && p.patches.find(x => x.path === '/attributes/item_name'); return t ? t.value[0].value : ''; };
  const all = Object.assign({}, KIDS, KIDS_PC);
  const attrsOf = sku => {
    const k = all[sku] || {};
    const f = Object.assign({ color: k.cat && k.cat.color, size: k.cat && k.cat.size, material: 'Cotton' }, k.amz || {}, (opts.amz || {})[sku] || {});
    const out = {};
    Object.keys(f).forEach(n => { if (f[n]) out[n] = [{ value: f[n], language_tag: 'en_US', marketplace_id: 'ATVPDKIKX0DER' }]; });
    return out;
  };
  const gets = [];
  const baCall = async q => {
    if (q.lfix === 'content') {
      const items = {};
      q.skus.split(',').forEach(sku => {
        const title = sku !== amazon.work && sentTitle(sku) || (C.LI_WS.live.SP[sku] || {}).catTitle;
        items[sku] = { productType: 'NAPKIN', item_name: [{ value: title }], bullet_point: [1, 2, 3, 4, 5].map(n => ({ value: 'b' + n })), product_description: [{ value: 'd'.repeat(300) }], generic_keyword: [{ value: 'cotton' }] };
      });
      return { items };
    }
    if (q.lfix === 'get') {
      gets.push(q.sku);
      return { productType: 'NAPKIN', status: ['BUYABLE', 'DISCOVERABLE'],
        attributes: Object.assign(attrsOf(q.sku), q.sku !== amazon.work && sentTitle(q.sku) ? { item_name: [{ value: sentTitle(q.sku), language_tag: 'en_US' }] } : {}),
        issues: q.sku === amazon.rej ? [{ severity: 'ERROR', message: 'The provided value for item_name is not a valid value', attrs: ['item_name'] }] : [] };
    }
    return {};
  };
  C = load({ ws: true, sp: true, fa: true, lh: true, baCall, post: opts.post, window: opts.window,
    setDoc: async (ref, data) => { saved.push({ path: ref.path, data: JSON.parse(JSON.stringify(data)) }); },
    ctx: { imOnly() {}, leOnly() {}, leShow() {}, leListEnsure() {}, imListRender() {} } });
  C.setHealthLoaded(true);
  C.LI_WS.stored = true;
  C.SP.log = [];
  C.SP.today = JUL;
  C.FA.log = [];
  ['SP', 'CPC'].forEach(b => { C.LI_WS.schema[b].NAPKIN = { at: Date.now(), ok: [], hl: { none: true } }; });
  if (opts.rules) opts.rules(C.getLR());
  const now = Date.now();
  C.HEALTH.SP.rows.length = 0;          // only this mock family (not the rules test's sample rows)
  C.HEALTH.CPC.rows.length = 0;
  const cat = {};
  const put = (parent, sku, k) => {
    const title = k.title;
    C.HEALTH.SP.rows.push({ brand: 'SP', parent, sku, asin: 'B0' + sku, title, qty: 5, price: 12.5, status: 'Active', channel: 'AFN', aplus: true, aplusAt: now, checked: now,
      content: { titleLen: title.length, images: 8, bullets: 5, descLen: 300, title } });
    cat[sku] = Object.assign({ subcat: 'Napkin Set' }, k.cat);
    C.LI_WS.live.SP[sku] = { at: now, cAt: now, pt: 'NAPKIN', title, titleLen: title.length, catTitle: title, tAt: now, kw: 'cotton', kwBytes: 6, bul: 5, desc: 300 };
  };
  Object.entries(KIDS).forEach(([sku, k]) => put('PB', sku, k));
  Object.entries(KIDS_PC).forEach(([sku, k]) => put('PC', sku, k));
  C.setCat('SP', cat);
  // the facts Sellora already holds (as the ListingMatch cache would): only when asked — else the popup reads them from Amazon
  if (opts.facts) Object.keys(cat).forEach(sku => { const a = attrsOf(sku); const va = {}; Object.keys(a).forEach(n => { va[n] = a[n][0].value; }); C.TT.read.set('SP|' + sku, { va, pt: 'NAPKIN', at: now }); });
  C.TT.readV++;
  C.LI_WS.liveV++;
  C.reset();
  return { C, saved, gets };
}
const patchCalls = (C, apply) => C.calls.filter(c => c.lfix === 'patch' && c.apply === apply);
const planOf = (C, sku) => C.TT.run.plans.find(p => p.sku === sku);
// A popup opened (Workspace, Listing Errors, one Fix): wait for its reads and plans.
const ready = C => wait(() => C.TT.run && C.TT.run.plans.length && !C.TT.run.total);

(async () => {
  console.log('== the children with a title problem: each problem found, the good siblings in no row ==');
  {
    const { C } = setup();
    const rows = C.ttRows('SP');
    const by = Object.fromEntries(rows.map(r => [r.row.sku, r.hits.map(h => h.detector).sort()]));
    Object.entries(KIDS).filter(([, k]) => k.want).forEach(([sku, k]) => ok(`${sku}: ${k.want.join(' + ')}`, JSON.stringify(by[sku]) === JSON.stringify(k.want.slice().sort()), JSON.stringify(by[sku])));
    ok('the good siblings (G0–G4, P0, P1) have no title problem', ['G0', 'G1', 'G2', 'G3', 'G4', 'P0', 'P1'].every(s => !by[s]), Object.keys(by).join());
    ok('the problems fixed (TT_DETS): title mistake, length, keyword — no size format / size order (2 Dec 2026)', JSON.stringify(C.TT_DETS) === JSON.stringify(['title_template', 'title_length', 'title_keyword']));
  }

  console.log('== the Workspace: each title row gets ONE "Fix N titles" — its own count; the popup is the family\'s ==');
  {
    const { C, gets, saved } = setup();
    const kids = C.faKids('SP', 'PB');
    const groups = C.faGroups('SP', 'PB', kids);
    const tt = groups.filter(g => g.kind === 'ttl');
    ok('every title problem is a "ttl" row (one per problem, "Title too long" its own); no size rows', tt.length >= 4 && tt.some(g => g.key === 'title' && g.name === 'Title too long') && !tt.some(g => /Size formatting|Size order|Variation naming/.test(g.name))
      && tt.some(g => g.name === 'Title mistake') && tt.some(g => g.name === 'Important title keyword missing') && tt.some(g => g.name === 'Title slightly under-optimized'),
      groups.map(g => g.key + ':' + g.kind + ':' + g.kids.length).join(' '));
    const html = C.faBlockHtml('SP', 'PB');
    const n = C.ttRows('SP').filter(r => r.row.parent === 'PB').length;
    const btns = html.match(/>Fix (\d+) titles?</g) || [];
    const own = tt.map(g => C.faPlans(g, C.hCtx()).filter(p => p.ok || p.wait).length);
    const want = own.map(k => `>Fix ${k} title${k === 1 ? '' : 's'}<`);
    ok(`each title row's button shows ITS OWN count ("Fix ${own.join(' / ')} titles"), not the family's ${n}`, btns.length === tt.length && JSON.stringify(btns) === JSON.stringify(want) && own.some(k => k !== n) && !/>Fix all \d+ children</.test(html), btns.join(' ') + ' | want ' + want.join(' '));
    ok('…its tooltip names the family total the popup shows', tt.every(g => new RegExp(`data-fa-row="SP\\|PB\\|${g.key.replace(/[|:]/g, m => '\\' + m)}"[^>]*title="[^"]*the preview shows all ${n} children of this family`).test(html)), html.match(/data-fa-act="fix"[^>]*>/g));
    ok('…what we will do, in plain words', /Each child keeps its own title — only its real mistakes corrected, every other word as it is — every title problem of the family fixed at once/.test(html));
    C.FA.open.add('SP|PB|rule:title_template');
    ok('"› Show all": a child whose facts are not read yet says "read from Amazon when you press Fix all", with its own Fix', /S1[^]*read from Amazon when you press Fix all[^]*data-fa-act="one"[^>]*data-fa-sku="S1"/.test(C.faBlockHtml('SP', 'PB')));
    ok('nothing read from Amazon just by drawing', gets.length === 0, gets.join());

    console.log('== Fix all → the preview reads what Sellora does not hold, then shows every child ==');
    const pr = C.faStart('SP|PB|rule:title_template');
    ok('the popup says it is reading (nothing changes on Amazon)', /Reading the listings' attributes from Amazon… 0 of \d+/.test(C.el('spModalBox').innerHTML), strip(C.el('spModalBox').innerHTML).slice(0, 200));
    await ready(C);
    const run = C.TT.run;
    ok(`each child of the family with a title problem read once (?lfix=get), ${n} in all`, gets.length === n && new Set(gets).size === n, gets.join());
    ok('ONE popup for every title problem of the family (not only this row\'s)', run.plans.length === n && ['T1', 'S1', 'D1', 'O1', 'L1', 'K1', 'A1'].every(s => planOf(C, s)));
    const p = s => planOf(C, s);
    // OUR TITLE FORMAT (20 Nov 2026): each new title IS the child's own title with only its real mistakes corrected (lrTitleFix)
    const expect = {
      T1: 'Ridhi Cloth Napkins 100% Cotton 18 x 18 Inch Block Print - Rust',
      S1: 'Ridhi Cloth Napkins 100% Cotton 20 x 20 Inch Block Print - Navy',
      D1: 'Ridhi Cloth Napkins 100% Cotton 14 x 20 Inch Block Print - Teal',
      // THE REMOVE-ALLOWLIST (22 Nov 2026): too long → only the material, the approved filler (whole phrases), the 74–75 short forms and —
      // last — the shape go; every other word stays ("Dinner" goes, "Napkins" stays; "Napkins Set" stays whole)
      // (2 Dec 2026) the low-value words go FIRST ("Reusable", "Dinner", the uses), then a word said twice, then the material — never the shape
      L1: 'Ridhi Cloth Napkins 100% Cotton 18 x 18 Inch Block Print Napkins - Ivory',
      K1: 'Ridhi Block Print Cloth Napkins 100% Cotton 20 x 20 Inch Reusable - Mustard',
      M1: 'Ridhi Cloth Napkins 100% Cotton 18 x 18 Inch Block Print Napkins - Olive',
      C1: 'Ridhi Cloth Napkins 20 x 20 Inch Block Print Napkins Set - Black',
    };
    Object.entries(expect).forEach(([sku, t]) => ok(`${sku} → "${t}"`, p(sku).ok && p(sku).after === t, p(sku).after + ' · ' + p(sku).why));
    const diff = (x, y) => { const a = x.split(' '), b = y.split(' '); return a.length === b.length ? a.filter((w, i) => w !== b[i]).length : -1; };
    ok('each keeps its own words in its own order: T1 only "Napkns" → "Napkins", D1 only its second "Print" out, S1 only its second "Napkins" out', diff(KIDS.T1.title, p('T1').after) === 1 && p('D1').after === KIDS.D1.title.replace(' Print Print', ' Print')
      && p('S1').after === KIDS.S1.title.replace('Napkins Napkins', 'Napkins'), [p('T1').after, p('D1').after, p('S1').after].join(' | '));
    ok('(2 Dec 2026) every size exactly as written — D1 "14 x 20 Inch" and A1 "14x20" are never turned round or reformatted', p('D1').after.includes('14 x 20 Inch') && p('A1').after.includes('14x20') && !/20 x 14|20x14/.test(p('D1').after + p('A1').after), p('D1').after + ' | ' + p('A1').after);
    ok('"Block Print" added where the family says it (K1, A1), in its place in our order (before the product)', /Ridhi Block Print Cloth Napkins/.test(p('K1').after) && /Ridhi Block Print Cotton/.test(p('A1').after), p('K1').after + ' | ' + p('A1').after);
    ok('too long: the suggestion-words rule takes words out, its order kept (L1, M1, C1 — the colour the title says stays: C1 "Black")', ['L1', 'M1', 'C1'].every(s0 => p(s0).after.length <= 75) && /- Black$/.test(p('C1').after));
    ok('nothing invented: a title under 60 is not padded (O1, 58 characters) — held, "add words by hand"', !p('O1').ok && /^58 characters, under 60 — add words by hand in Listing Errors/.test(p('O1').why), p('O1').why);
    ok('every new title within 60–75 characters', Object.keys(expect).every(s0 => p(s0).after.length >= 60 && p(s0).after.length <= 75));
    ok('what each fixes, in words ("Spelling: Napkns → Napkins", "Repeated word: Napkins")', p('T1').fixes.includes('Spelling: Napkns → Napkins') && p('S1').fixes.includes('Repeated word: Napkins') && !p('S1').fixes.some(x => /^Size/.test(x)), p('T1').fixes.join() + ' | ' + p('S1').fixes.join());
    // every rule again on each new title, the family as it will be
    const ctx2 = p('S1').ctx2;
    Object.keys(expect).forEach(sku => {
      const row = C.HEALTH.SP.rows.find(r => r.sku === sku);
      const chk = C.ttCheck('SP', row, p(sku).after, C.hCtx(), ctx2);
      if (!chk.pass) ok(`${sku}: every rule passes on the new title`, false, chk.fails.join(' | '));
    });
    ok('every rule again on every new title: no title rule fails, nothing new fails', Object.keys(expect).every(sku => C.ttCheck('SP', C.HEALTH.SP.rows.find(r => r.sku === sku), p(sku).after, C.hCtx(), ctx2).pass));

    console.log('== held back, with the reason — nothing guessed, nothing reordered ==');
    ok('A1: its mistakes corrected in place (Block Print; its "14x20" as written) — but its brand is not at the start, so it is held for a person (Sellora never reorders)', !p('A1').ok && /the brand is not at the start/.test(p('A1').why) && /^Napkins Ridhi/.test(p('A1').after), p('A1').why + ' · ' + p('A1').after);
    // THE REMOVE-ALLOWLIST: X1 loses "Reusable" and its material — every other word (its long colour) stays, and it is still over 75 →
    // no suggestion: "Only important words left — edit by hand" (2 Dec 2026)
    ok('X1: only the allowlist may go — still over 75 with the rest → held back: "Only important words left — edit by hand", nothing suggested',
      !p('X1').ok && /^Only important words left — edit by hand \(\d+ characters, over 75\)/.test(p('X1').why) && p('X1').after === KIDS.X1.title, p('X1').why + ' · ' + p('X1').after);

    console.log('== the popup ==');
    const pop = C.el('spModalBox').innerHTML;
    const t = strip(pop);
    ok('title, sum line: "N children · every new title passes every title rule · 3 held back"', /Fix all titles — Parent PB/.test(t) && new RegExp(`${n - 3} children · every new title passes every title rule · 3 held back`).test(t), t.slice(0, 300));
    ok('per child: SKU, colour · size, current → new title, characters before → after, what it fixes', /<b>S1<\/b><small>Navy · 20 ?x ?20 Inch<\/small>/.test(pop) && /<small>Now<\/small> /.test(pop) && /<small>New<\/small> /.test(pop)
      && /data-tt-n="SP\|S1">\d+<\/span> characters/.test(pop) && /Fixes: Repeated word: Napkins/.test(t), t.slice(0, 900));
    ok('the changes marked: words that go struck through, words that come in highlighted', /<span class="kf-cut">Napkns<\/span>/.test(pop) && /<span class="tt-add">Napkins<\/span>/.test(pop) && /<span class="tt-add">Block<\/span>/.test(pop));
    ok('each one: "✓ Passes every title rule", a tick (ticked), "Edit new title"', (pop.match(/✓ Passes every title rule/g) || []).length === n - 3 && (pop.match(/data-tt-tick="[^"]+" checked/g) || []).length === n - 3 && (pop.match(/Edit new title/g) || []).length === n - 3);
    ok('held-back children listed with the reason (and Edit by hand)', (pop.match(/⚠ Held back: /g) || []).length === 3 && /⚠ Held back: 58 characters, under 60 — add words by hand/.test(pop) && (pop.match(/data-tt="hand"/g) || []).length === 3);
    ok('Select all, search, and the button "Check with Amazon & send N"', /data-tt-all checked/.test(pop) && /data-tt-q/.test(pop) && new RegExp(`data-tt="go">Check with Amazon &amp; send ${n - 3}<`).test(pop));
    ok('…no source line: the words are the title\'s own (nothing taken from a template)', !/from Amazon: |Listing Rules: /.test(t), (t.match(/from Amazon[^·]*/) || [''])[0]);

    console.log('== tick, Select all, search, Edit (judged again live) ==');
    C.ttInput({ dataset: { ttTick: 'SP|K1' }, checked: false });
    ok('untick K1 → "… · N ticked", button one less', new RegExp(`Check with Amazon &amp; send ${n - 4}`).test(C.el('spModalBox').innerHTML) || C.TT.run.sel.size === n - 4);
    C.ttInput({ dataset: { ttAll: '' }, checked: true });
    ok('Select all → all ticked again', C.TT.run.sel.size === n - 3);
    C.ttInput({ dataset: { ttQ: '' }, value: 'plum' });
    ok('search "plum" → the search kept (the rows not matching hidden)', C.TT.run.q === 'plum');
    C.ttInput({ dataset: { ttQ: '' }, value: '' });
    C.ttInput({ dataset: { ttEdit: 'SP|S1' }, value: 'Ridhi Cloth Napkins Napkins 100% Cotton 20x20 Block Print - Navy' });
    let chk = C.ttRunCheck(C.TT.run, planOf(C, 'S1'));
    ok('an edit that brings a problem back (the word twice) → ✕ with the rule, and it would be held back — its "20x20" with no unit is no problem (2 Dec 2026)', !chk.pass && chk.fails.some(f => /Repeated word/.test(f)) && !chk.fails.some(f => /Inch|Size/.test(f)), chk.fails.join(' | '));
    C.ttInput({ dataset: { ttEdit: 'SP|S1' }, value: 'Ridhi Cloth Napkins 100% Cotton 20 x 20 Inch Block Print Set - Navy' });
    chk = C.ttRunCheck(C.TT.run, planOf(C, 'S1'));
    ok('…edited again so it passes → ✓', chk.pass, chk.fails.join(' | '));
    C.ttInput({ dataset: { ttEdit: 'SP|D1' }, value: 'Ridhi Cloth Napkins 100% Cotton 14 x 20 Inch Block Print Print - Teal' });
    ok('D1 edited back to "Print Print" → ✕ Repeated word', C.ttRunCheck(C.TT.run, planOf(C, 'D1')).fails.some(f => /Repeated word/.test(f)));

    console.log('== Check with Amazon & send → the one send path ==');
    C.ttGo();
    await C.SQ.run.checked;
    const sq = C.SQ.run;
    ok(`Amazon checks the ${n - 4} that pass (D1's failing edit held back with its reason), nothing sent yet`, patchCalls(C, false).length === n - 4 && patchCalls(C, true).length === 0 && sq.jobs.length === n - 4
      && !sq.jobs.some(j => j.sku === 'D1') && sq.opts.held.some(h => h.sku === 'D1' && /the edited title fails: still: Title mistake/.test(h.why)) && C.SQ.screens.slice(-1)[0] === 'Titles · Fix all', sq.opts.held.map(h => h.sku + ': ' + h.why).join(' | '));
    ok('the edited S1 goes as edited; each patch is only that child\'s item_name', patchCalls(C, false).find(c => c.sku === 'S1').patches[0].value[0].value === 'Ridhi Cloth Napkins 100% Cotton 20 x 20 Inch Block Print Set - Navy'
      && patchCalls(C, false).every(c => c.patches.length === 1 && c.patches[0].path === '/attributes/item_name' && c.productType === 'NAPKIN'));
    await C.sqApprove();
    ok('Approve & send: sent for real, one by one', patchCalls(C, true).length === n - 4);
    C.sqClose();
    await pr;
    ok('the result in words: "N accepted · …" (kept for the Listing Errors card)', /accepted/.test(C.TT.last.get('SP') || ''), C.TT.last.get('SP'));
    ok('every send kept with its OLD title (listingrules/fixlog): row "ttl", "Title problems"', C.FA.log.length === n - 4 && C.FA.log.every(r => r.row === 'ttl' && r.name === 'Title problems' && r.before.title && r.after.title && r.before.title !== r.after.title)
      && C.FA.log.find(r => r.sku === 'S1').before.title === KIDS.S1.title, JSON.stringify(C.FA.log[0]));
    const lh = A => A.saved.filter(x => /^history\/listing_/.test(x.path)).flatMap(x => Object.values(x.data.rows || {}));
    const hrows = lh({ saved });
    ok('Listing History rows, screen "Titles · Fix all"', hrows.length >= n - 4 && hrows.every(r => r.screen === 'Titles · Fix all' && r.field === 'Title'), JSON.stringify(hrows[0]));
    ok('…and Listing History names the screen once ("Titles · Fix all", not "… · Fix all · Fix all")', C.lhScreen({ screen: 'Titles · Fix all', runN: 7 }) === 'Titles · Fix all' && C.lhScreen({ screen: 'Listing Health', runN: 7 }) === 'Workspace · Fix all');
    await wait(() => !C.LI_WS.inflight && !C.LI_WS.q.length);
    const left = C.ttRows('SP').map(r => r.row.sku);
    ok('the sent children leave the problem rows (waiting for Amazon); the held ones and D1 stay', ['T1', 'S1', 'L1', 'K1', 'M1', 'C1'].every(s => !left.includes(s)) && ['D1', 'O1', 'A1', 'X1'].every(s => left.includes(s)), left.join());
    const g2 = C.faGroups('SP', 'PB', C.faKids('SP', 'PB'));
    ok('…in the Workspace too: each title row counts them as waiting', g2.filter(g => g.kind === 'ttl').every(g => g.kids.every(k => ['D1', 'O1', 'A1', 'X1'].includes(k.sku))) && g2.some(g => g.waiting.some(w => w.kid.sku === 'S1')),
      g2.filter(g => g.kind === 'ttl').map(g => g.key + ':' + g.kids.map(k => k.sku).join('/') + ' w' + g.waiting.length).join(' '));

    console.log('== Put back ==');
    const rec = C.FA.log.find(r => r.sku === 'S1');
    const pb = C.faPutBack(rec.id);
    await C.SQ.run.checked;
    ok('Put back → Amazon checks the OLD title first', patchCalls(C, false).slice(-1)[0].sku === 'S1' && patchCalls(C, false).slice(-1)[0].patches[0].value[0].value === KIDS.S1.title);
    await C.sqApprove();
    C.sqClose();
    await pb;
    ok('…and sends it; the record says so', patchCalls(C, true).slice(-1)[0].patches[0].value[0].value === KIDS.S1.title && rec.back > 0);
  }

  console.log('== Amazon\'s answers after the re-read: "N accepted · M rejected (reason)" ==');
  {
    const { C, gets } = setup({ facts: true, amazon: { rej: 'K1', work: 'L1' } });
    const read0 = gets.length;
    const pr = C.ttStartFamily('SP', 'PB');
    await ready(C);
    C.ttGo();
    await C.SQ.run.checked;
    await C.sqApprove();
    const st = Object.fromEntries(C.SQ.run.jobs.map(j => [j.sku, j.state]));
    ok('K1 rejected (an ERROR on item_name), L1 still working, the others accepted', st.K1 === 'rejected' && st.L1 === 'working' && Object.entries(st).filter(([s]) => !['K1', 'L1'].includes(s)).every(([, v]) => v === 'accepted'), JSON.stringify(st));
    ok('"✅ 5 accepted · ❌ 1 rejected (A value Amazon does not accept) · ⏳ 1"', /✅ 5 accepted · ❌ 1 rejected \(A value Amazon does not accept\) · ⏳ 1/.test(strip(C.el('spModalBox').innerHTML)), strip(C.el('spModalBox').innerHTML).slice(0, 300));
    C.sqClose();
    await pr;
    ok('with the facts already held (the ListingMatch cache), the popup read nothing from Amazon first', read0 === 0 && C.TT.readV === 1);
    ok('K1 (rejected) is back in the rows; the accepted ones are not', C.ttRows('SP').some(r => r.row.sku === 'K1') && !C.ttRows('SP').some(r => r.row.sku === 'T1'));
  }

  console.log('== one child\'s Fix (any screen): the same popup, that one child, the same new title ==');
  {
    const { C } = setup({ facts: true });
    const html = C.lrProblemHtml(C.healthOf(Object.assign({}, C.HEALTH.SP.rows.find(r => r.sku === 'S1')), C.hCtx()).found.find(h => h.detector === 'title_template'), { brand: 'SP', sku: 'S1' });
    ok('a title problem\'s Fix button carries its rule (data-lr-det) and says what it opens', /data-lr-fix="lerr\|SP\|S1" data-lr-det="title_template" title="Shows the new title for this listing first \(Fix all titles\)">Fix</.test(html), html);
    const other = C.lrProblemHtml({ sev: 'action', name: 'No price', detail: 'no price', detector: 'no_price', kind: 'lerr' }, { brand: 'SP', sku: 'A1' });
    ok('…any other problem\'s Fix is as it was (Opens Listing Errors)', !/data-lr-det/.test(other) && /title="Opens Listing Errors"/.test(other));
    const rec = C.lrRecHtml({ sev: 'action', name: 'Title mistake', detector: 'title_template', kind: 'lerr' }, { brand: 'SP', sku: 'A1' });
    ok('the Workspace child view\'s rows too (lrRecHtml)', /data-lr-det="title_template"/.test(rec));
    C.ttStartOne('SP', 'S1');
    await ready(C);
    ok('ttStartOne → the popup with only S1, the same new title as in Fix all', C.TT.run.plans.length === 1 && planOf(C, 'S1').after === 'Ridhi Cloth Napkins 100% Cotton 20 x 20 Inch Block Print - Navy');
    C.ttClick({ dataset: { tt: 'cancel' } });
    ok('Cancel: closed, nothing sent', C.TT.run.closed && patchCalls(C, false).length === 0);
    ok('a listing with no title problem: no popup (the button goes to Listing Errors as before)', C.ttStartOne('SP', 'G0') === null);
    C.ttStartOne('SP', 'A1');
    await ready(C);
    C.spModal('');                       // closed with Escape / a click beside it: the popup frame alone, the run not told
    C.ttStartOne('SP', 'T1');
    await ready(C);
    ok('closed with Escape → the next Fix still opens its own popup', !C.TT.run.closed && C.TT.run.plans.length === 1 && C.TT.run.plans[0].sku === 'T1' && /Fix all titles — T1/.test(C.el('spModalBox').innerHTML));
    C.ttClick({ dataset: { tt: 'cancel' } });
    C.faStart('SP|PB|rule:title_template', 'S1');
    await ready(C);
    ok('the Workspace\'s own Fix on one child → that one child', C.TT.run.plans.length === 1 && C.TT.run.plans[0].sku === 'S1');
    C.ttClick({ dataset: { tt: 'cancel' } });
  }

  console.log('== the 75-character cap: the one suggestion-words rule chooses the words; important words never go ==');
  {
    const { C } = setup({ facts: true });
    C.ttStartFamily('SP', 'PC');
    await ready(C);
    const p2 = planOf(C, 'P2');
    // OUR TITLE FORMAT (20 Nov 2026): its own words in its own order; the low-value words go first — the colour, size and "Inch" stay
    ok('P2 (a long colour): "100% Cotton", "Reusable" and "Dinner" go (the allowlist); "Napkins Set" stays whole; its own colour whole and "Inch" stay, no short form needed', p2.ok && p2.after === 'Ridhi Cloth Napkins 18 x 18 Inch Napkins Set - Dusty Rose Pink Stripe' && !p2.shortForms.length,
      p2.after + ' · ' + p2.after.length + ' · ' + p2.shortForms + ' · ' + p2.why);
    C.ttClick({ dataset: { tt: 'cancel' } });
    const l1 = C.ttPlans('SP', C.ttRows('SP').filter(r => r.row.sku === 'L1'), C.hCtx()).get('L1');
    ok('L1: the low-value words go first ("for Kitchen Party", "Dinner", "Reusable") — the material then fits and stays, "Napkins" stays, the print stays', l1.ok && !l1.dropped.length && l1.after === 'Ridhi Cloth Napkins 100% Cotton 18 x 18 Inch Block Print Napkins - Ivory' && l1.after.length <= 75, l1.dropped + ' · ' + l1.after);
  }

  console.log('== a long print in the template ("Hand Block Print"): "Hand" is never dropped (19 Nov 2026) ==');
  {
    const { C } = setup({ facts: true });
    const now = Date.now();
    const add = (sku, title, color, size) => {
      C.HEALTH.SP.rows.push({ brand: 'SP', parent: 'TCP', sku, asin: 'B0' + sku, title, qty: 5, price: 40, status: 'Active', channel: 'AFN', aplus: true, aplusAt: now, checked: now, content: { titleLen: title.length, images: 8, bullets: 5, descLen: 300, title } });
      C.setCat('SP', { [sku]: { subcat: 'Rectangle Tablecloth', color, size } });
    };
    add('TC1', 'Ridhi Rectangle Tablecloth 102 x 60 Inch Cotton Dining Table Cover - Mustard', 'Mustard', '102x60');
    add('TC2', 'Ridhi Tablecloth Rectangle 100% Cotton 90 x 60 Inch Hand Block Print - Red', 'Red', '90x60');
    C.reset();
    const tc = (sku, color, size) => C.ttBuild('SP', C.HEALTH.SP.rows.find(r => r.sku === sku), C.hCtx(), { va: { color, size, material: 'Cotton', item_shape: 'Rectangle' } });
    const b1 = tc('TC1', 'Mustard', '102x60');
    // OUR TITLE FORMAT (20 Nov 2026): its own words and order; "Hand Block Print" (the family's words) put in its place, whole — "Hand" never dropped
    // (2 Dec 2026) the size is never shortened and the SHAPE is never dropped: with "Hand Block Print" put in, "Dining" and "Cotton" out it
    // is still 79 — held, "Only important words left — edit by hand" (no suggestion that loses "Rectangle")
    ok('TC1: "Hand Block Print" would be added, "Dining" and "Cotton" go — still 79 with "Rectangle" and "Table Cover" kept → held: "Only important words left — edit by hand"',
      b1.after === 'Ridhi Rectangle Tablecloth 102 x 60 Inch Cotton Dining Table Cover - Mustard' && /^Only important words left — edit by hand \(79 characters, over 75\)/.test(b1.why || ''), b1.after + ' · ' + b1.after.length + ' · ' + b1.why);
    const b2 = tc('TC2', 'Red', '90x60');
    ok('…a title with no mistake is left exactly as it is', b2.after === 'Ridhi Tablecloth Rectangle 100% Cotton 90 x 60 Inch Hand Block Print - Red' && /no mistake/.test(b2.why), b2.after + ' · ' + b2.why);
    C.TT.read.set('SP|TC1', { va: { color: 'Mustard', size: '102x60', material: 'Cotton', item_shape: 'Rectangle' }, pt: 'TABLECLOTH', at: now });
    const p1 = C.ttPlans('SP', C.ttRows('SP').filter(r => r.row.parent === 'TCP'), C.hCtx()).get('TC1');
    ok('…and Fix all titles holds it with that reason (never sendable without its shape)', p1 && !p1.ok && /^Only important words left — edit by hand/.test(p1.why || ''), p1 && (p1.why || p1.after));
  }

  console.log('== the rules re-check holds a new title back ==');
  {
    const { C } = setup({ facts: true, rules: LR => { LR.issues.find(i => i.id === 'title_opt').params = { min: 73, max: 75 }; } });
    const plans = C.ttPlans('SP', C.ttRows('SP'), C.hCtx());
    const s1 = plans.get('S1');
    // OUR TITLE FORMAT (20 Nov 2026): S1 is 71 characters before, 63 after — taking its repeated word out makes it SHORTER than the 73–75
    // rule, so it is held (nothing is invented to lengthen it); L1 (106) is cut to within the rule
    ok('a title-length rule of 73–75: S1 (71 → 63 with its repeated word out) is held — it would be made shorter than the rule; L1 (106) is cut to within 73–75', !s1.ok && /under-optimized — 63 characters/.test(s1.why) && plans.get('L1').ok && plans.get('L1').after.length >= 73 && plans.get('L1').after.length <= 75, JSON.stringify([s1.ok, s1.why, plans.get('L1').after.length]));
    const sizes = C.ttPlans('SP', C.ttRows('SP'), C.hCtx());
    // OUR TITLE FORMAT: a title already too short goes with its mistakes corrected when it is not made shorter (nothing is invented to lengthen it)
    ok('nothing is sent that fails a rule — except a length it already had and that is not made worse', [...sizes.values()].filter(p => p.ok).every(p => p.after.length >= 73 || (p.before.length < 73 && p.after.length >= p.before.length)), [...sizes.values()].filter(p => p.ok).map(p => p.sku + ':' + p.before.length + '→' + p.after.length).join());
  }

  console.log('== the test site: "not sent to Amazon" ==');
  {
    const { C } = setup({ facts: true, window: { __TEST_ERP: true } });
    const pr = C.ttStartFamily('SP', 'PB');
    await ready(C);
    C.ttGo();
    await C.SQ.run.checked;
    ok('no call to Amazon; the popup says Amazon\'s check cannot run here', patchCalls(C, false).length === 0 && C.SQ.run.jobs.every(j => j.state === 'test') && /Test site — Amazon's check cannot run here/.test(C.el('spModalBox').innerHTML));
    await C.sqApprove();
    ok('…Approve: "Test site — not sent to Amazon"; nothing sent, nothing written', patchCalls(C, true).length === 0 && C.SQ.run.jobs.every(j => j.state === 'notsent') && /Test site — not sent to Amazon/.test(C.el('spModalBox').innerHTML));
    C.sqClose();
    await pr;
    ok('…no change record', C.FA.log.length === 0);
  }

  console.log('== Listing Errors: the card, per family and Select all ==');
  {
    const { C } = setup({ facts: true });
    const card = C.ttLeCardHtml('SP', null);
    const n = C.ttRows('SP').length;
    ok(`the card: "Title problems: ${n} listings in 2 families", Select all · Fix all ${n}, each family with its own Fix all`, new RegExp(`Title problems:</b> ${n} listings in 2 families`).test(card) && new RegExp(`data-tt-le="all"[^>]*>Select all · Fix all ${n}<`).test(card)
      && /data-tt-le="fam"[^>]*data-tt-parent="PB"/.test(card) && /data-tt-le="fam"[^>]*data-tt-parent="PC"/.test(card), strip(card).slice(0, 300));
    ok('…each family with its problems counted', /Important title keyword missing \d/.test(strip(card).replace(/&#39;/g, "'")));
    ok('only the listings picked (LE_ONLY) when Listing Health picked some', /Title problems:<\/b> 2 listings in 1 family/.test(C.ttLeCardHtml('SP', new Set(['A1', 'S1']))));
    C.ttLeStart('SP', '', null);
    await ready(C);
    ok('Select all · Fix all → one popup over every listing with a title problem', C.TT.run.plans.length === n && /every Ridhi listing with a title problem/.test(C.el('spModalBox').innerHTML));
    C.ttClick({ dataset: { tt: 'cancel' } });
    C.ttLeStart('SP', 'PC', null);
    await ready(C);
    ok('a family\'s Fix all → only that family', C.TT.run.plans.length === 1 && C.TT.run.plans[0].sku === 'P2');
    C.ttClick({ dataset: { tt: 'cancel' } });
    ok('…in the Listing Errors page, after the search-terms card (listing-errors.js)', /const ttCard = typeof ttLeCardHtml === 'function' \? ttLeCardHtml\(brand, LE_ONLY \? LE_ONLY\.skus : null\) : '';\s*el\.innerHTML = only \+ kwCard \+ ttCard/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'app', 'listing', 'listing-errors.js'), 'utf8')));
  }

  console.log('== the console report ==');
  {
    const { C } = setup({ facts: true });
    const log = console.log, table = console.table;
    console.log = () => {}; console.table = () => {};
    let r;
    try { r = C.ttReport(); } finally { console.log = log; console.table = table; }
    ok('ttReport(): children and families it would fix, held back by reason, 3 examples before → after', r.counts.Ridhi.childrenWithATitleProblem === C.ttRows('SP').length && r.counts.Ridhi.fixedNow === 8 && r.counts.Ridhi.familiesFixed === 2
      && r.counts.Ridhi.heldBack === 3 && r.examples.length === 3 && r.examples.every(x => x.before && x.after && x.before !== x.after) && Object.keys(r.heldBackBy).length === 3, JSON.stringify(r));
  }

  console.log('== wired in: ORDER, the styles ==');
  {
    const fs = require('fs'), path = require('path');
    const order = fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'ORDER'), 'utf8');
    ok('title-fix.js joined right after kw-fix.js', /listing\/kw-fix\.js\r?\nlisting\/title-fix\.js\r?\n/.test(order));
    const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'styles.css'), 'utf8');
    ok('its styles use the theme\'s tokens only', /\.tt-add\{background:var\(--accent-bg\);color:var\(--accent-ink\)/.test(css) && /\.tt-chk\.is-bad\{color:var\(--bad-ink\)\}/.test(css));
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exitCode = fail ? 1 : 0;
})();
