/* Fix all (src/app/listing/fix-all.js) over the real Listing Rules, Workspace, child component and Season planner, in a stub page.
 *   node tests/fix-all-test.js
 * One parent with 100 children, 10 of them with the same problem (a title over 75) → one row "10 children" → one click → 10 changes,
 * each with its own size and colour; a child whose fix would break a rule needs your OK; one child's Fix = Fix all for that child;
 * Amazon's check → To send → send → read again → Accepted / Rejected / Amazon working; the test site sends nothing; Put back; the spec
 * copy; no season rows (the Season planner's alone); the block on top of the Workspace panel; the cards = Listing Health's numbers.
 * (18 Nov 2026) A title over 75 is fixed by Fix all titles (title-fix.js): the row's button opens its preview first (every title problem
 * of the family, one new title per child from its own Amazon facts), then the same send path — tests/title-fix-test.js tests it whole. */
const { load } = require('./listing-rules-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };
const strip = html => String(html).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const JUL = new Date(2026, 6, 15);       // 15 Jul 2026: no occasion on — no season word in the way
const NOV = new Date(2026, 10, 12);      // 12 Nov 2026: Christmas is on
const COLORS = ['Blue', 'Red', 'Green', 'Grey', 'Navy', 'Mustard', 'Rust', 'Teal', 'Sage', 'Pink'];
const SIZES = ['18x18', '20x20', '22x22', '16x16'];
const sizeText = s => s.replace('x', ' x ') + ' Inch';
const GOOD = (size, color) => `Ridhi Cloth Napkins 100% Cotton ${sizeText(size)} Block Print - ${color}`;                                    // 63–66 letters
const LONG = (size, color, material) => `Ridhi Cloth Napkins ${material || '100% Cotton'} ${sizeText(size)} Block Print Reusable Dinner Napkins for Kitchen Party Wedding - ${color}`;
const idle = async C => { for (let i = 0; i < 400 && (C.LI_WS.inflight || C.LI_WS.q.length); i++) await new Promise(r => setTimeout(r, 2)); await new Promise(r => setTimeout(r, 2)); };

// A stub page with one parent PB of 100 napkins: 90 with good titles, 10 (L0–L9) over 75 letters. `mod(sku, row, cat)` changes one.
function setup(opts) {
  opts = opts || {};
  const handed = [];
  const saved = [];
  let C;
  // the title last sent for a SKU (a real send: apply true), as Amazon would hold it
  const sentTitle = sku => { const p = C.calls.filter(c => c.lfix === 'patch' && c.apply && c.sku === sku).slice(-1)[0]; const t = p && p.patches.find(x => x.path === '/attributes/item_name'); return t ? t.value[0].value : ''; };
  const amazon = opts.amazon || {};             // what the re-read answers: { work: sku (old title still), rej: sku (an ERROR on item_name) }
  const baCall = async q => {
    if (q.lfix === 'content') {
      const items = {};
      q.skus.split(',').forEach(sku => {
        const title = sku !== amazon.work && sentTitle(sku) || (C.LI_WS.live.SP[sku] || {}).catTitle;
        items[sku] = { productType: 'NAPKIN', item_name: [{ value: title }], bullet_point: [1, 2, 3, 4, 5].map(n => ({ value: 'b' + n })), product_description: [{ value: 'd'.repeat(300) }], generic_keyword: [{ value: 'cotton' }] };
      });
      return { items };
    }
    if (q.lfix === 'get') return { productType: 'NAPKIN', status: ['BUYABLE', 'DISCOVERABLE'],
      attributes: Object.assign({}, (opts.attrs && opts.attrs[q.sku]) || {}, q.sku !== amazon.work && sentTitle(q.sku) ? { item_name: [{ value: sentTitle(q.sku), language_tag: 'en_US' }] } : {}),
      issues: q.sku === amazon.rej ? [{ severity: 'ERROR', message: 'The provided value for item_name is not a valid value', attrs: ['item_name'] }] : [] };
    return {};
  };
  C = load({ ws: true, sp: true, fa: true, baCall, post: opts.post, window: opts.window, setDoc: async (ref, data) => { saved.push({ path: ref.path, data: JSON.parse(JSON.stringify(data)) }); },
    ctx: { imOnly: (skus, label) => handed.push({ to: 'img', skus, label }), leOnly: (skus, label) => handed.push({ to: 'lerr', skus, label }), leShow() {}, leListEnsure() {}, imListRender() {} } });
  C.setHealthLoaded(true);
  C.LI_WS.stored = true;
  C.SP.log = [];
  C.SP.today = opts.today || JUL;
  C.FA.log = [];
  ['SP', 'CPC'].forEach(b => { C.LI_WS.schema[b].NAPKIN = { at: Date.now(), ok: opts.specs || [], hl: { none: true } }; });
  const now = Date.now();
  const cat = {};
  const put = (sku, title, c, extra) => {
    const row = Object.assign({ brand: 'SP', parent: 'PB', sku, asin: 'B0' + sku, title, qty: 5, price: 12.5, status: 'Active', channel: 'AFN', aplus: true, aplusAt: now, checked: now,
      content: { titleLen: title.length, images: 8, bullets: 5, descLen: 300, title } }, extra || {});
    C.HEALTH.SP.rows.push(row);
    cat[sku] = Object.assign({ subcat: 'Napkin Set' }, c);
    C.LI_WS.live.SP[sku] = { at: now, cAt: now, pt: 'NAPKIN', title, titleLen: title.length, catTitle: title, tAt: now, kw: 'cotton', kwBytes: 6, bul: 5, desc: 300 };
    return row;
  };
  for (let i = 0; i < 100; i++) {
    const sku = i < 10 ? 'L' + i : 'G' + i;
    const c = { color: COLORS[i % 10], size: SIZES[i % 4] };
    if (opts.mod && opts.mod[sku]) Object.assign(c, opts.mod[sku].cat || {});
    const title = (opts.mod && opts.mod[sku] && opts.mod[sku].title) || (i < 10 ? LONG(c.size, c.color) : GOOD(c.size, c.color));
    put(sku, title, c, opts.mod && opts.mod[sku] && opts.mod[sku].row);
  }
  C.setCat('SP', cat);
  if (opts.facts !== false) Object.keys(cat).forEach(sku => C.TT.read.set('SP|' + sku, { va: Object.assign({ material: 'Cotton' }, cat[sku].color ? { color: cat[sku].color } : {}, cat[sku].size ? { size: cat[sku].size } : {}), pt: 'NAPKIN', at: now }));
  C.TT.readV++;
  C.LI_WS.liveV++;
  C.reset();
  return { C, handed, saved, put, cat };
}
const patchCalls = (C, apply) => C.calls.filter(c => c.lfix === 'patch' && c.apply === apply);
// A title row's Fix all (or one child's Fix): the new-title preview (title-fix.js), then "Check with Amazon & send" → the send path's popup.
async function startTitles(C, gk, sku) {
  const r = C.faStart(gk, sku);
  for (let i = 0; i < 200 && !(C.TT.run && C.TT.run.plans.length && !C.TT.run.total); i++) await new Promise(res => setTimeout(res, 1));
  C.ttGo();
  await C.SQ.run.checked;
  return [r];          // in an array: the run's own promise ends only when the send is closed
}

(async () => {
  console.log('== one parent, 100 children, 10 with the same problem → one row "10 children" ==');
  const A = setup({ amazon: { work: 'L7', rej: 'L8' } });
  {
    const { C } = A;
    const kids = C.faKids('SP', 'PB');
    const groups = C.faGroups('SP', 'PB', kids);
    const tg = groups.find(g => g.key === 'title');
    ok('100 children under the parent', kids.length === 100, kids.length);
    ok('ONE row "Title too long" holding the 10', tg && tg.kids.length === 10 && groups.filter(g => g.key === 'title').length === 1 && tg.kind === 'ttl' && tg.kids.every(k => /^L\d$/.test(k.sku)), tg && tg.kids.map(k => k.sku).join());
    ok('…the 90 good titles are in no row', groups.every(g => g.kids.every(k => /^L/.test(k.sku))), groups.map(g => g.key + ':' + g.kids.length).join(' '));
    const html = C.faBlockHtml('SP', 'PB');
    ok('the block: "Title too long" · what we will do · "10 children" · ONE button "Fix 10 titles" · "› Show all 10"', /<b>Title too long<\/b><small>Each child keeps its own title — only its real mistakes corrected, every other word as it is — every title problem of the family fixed at once<\/small>/.test(html)
      && /class="fa-n">10 children</.test(html) && />Fix 10 titles</.test(html) && /› Show all 10/.test(html) && !/Could not group/.test(html), strip(html).slice(0, 600));
    ok('…under NEEDS ATTENTION (a review-level rule), and the green line "90 children have no problem · Nothing to do"', /fa-sec-h">Needs attention</.test(html) && !/fa-sec-h">Fix first</.test(html)
      && /90 children have no problem · Nothing to do/.test(strip(html)), strip(html).slice(-300));
    // the cards = Listing Health's numbers for this parent: healthOf over the same rows, each child once by its level
    const rows = C.HEALTH.SP.rows.filter(r => r.parent === 'PB');
    const lh = { critical: 0, action: 0, review: 0, healthy: 0, monitor: 0, unchecked: 0 };
    rows.forEach(r => { lh[C.healthOf(Object.assign({}, r, { brand: 'SP' }), C.hCtx()).bucket]++; });
    const n = C.faCards(kids);
    ok('the three cards = Listing Health: Critical · Needs action + Needs review · Healthy + Monitor', n.err === lh.critical && n.att === lh.action + lh.review && n.ok === lh.healthy + lh.monitor && n.unk === lh.unchecked,
      JSON.stringify({ n, lh }));
    ok('…drawn as "0 problems to fix first · 10 need attention · 90 children with no problem"', /<b>0<\/b><span>problems to fix first/.test(html) && /<b>10<\/b><span>need attention/.test(html) && /<b>90<\/b><span>children with no problem/.test(html));
    C.FA.open.add('SP|PB|title');
    const open = C.faBlockHtml('SP', 'PB');
    ok('"› Show all 10" lists the children: name (colour · size) · SKU · before → after', (open.match(/class="fa-kid"/g) || []).length === 8 && /Show the other 2/.test(open)
      && /<b>Blue · 18 x 18 Inch<\/b><small>L0<\/small>/.test(open) && /fa-was">Ridhi Cloth Napkins 100% Cotton 18 x 18 Inch Block Print Reusable Dinner Napkins for…<\/span> → <span class="fa-new">Ridhi Cloth Napkins 100% Cotton 18 x 18 Inch Block Print Napkins - Blue</.test(open),
      strip(open).slice(0, 900));
    C.FA.open.clear();

    console.log('== 1 click → the Amazon check popup: 10 items, each with its own size and colour; Amazon checks each first ==');
    const [r] = await startTitles(C, 'SP|PB|title');
    const run = C.SQ.run;
    const afterOf = sku => run.jobs.find(j => j.sku === sku).plan.after;
    ok('Amazon checks all 10 first (apply: false = VALIDATION_PREVIEW), nothing sent', patchCalls(C, false).length === 10 && patchCalls(C, true).length === 0 && run.step === 'review' && run.jobs.length === 10
      && C.SQ.screens.slice(-1)[0] === 'Titles · Fix all');
    ok('each child gets ITS OWN title: its own colour after " - ", its own size, 10 different titles', run.jobs.every(j => afterOf(j.sku).endsWith(' - ' + A.cat[j.sku].color) && afterOf(j.sku).includes(sizeText(A.cat[j.sku].size)) && afterOf(j.sku).length <= 75)
      && new Set(run.jobs.map(j => afterOf(j.sku))).size === 10, run.jobs.map(j => j.sku + ': ' + afterOf(j.sku)).join(' | '));
    ok('…and each patch names only that child: item_name with its own title', patchCalls(C, false).every(c => c.patches.length === 1 && c.patches[0].path === '/attributes/item_name' && c.patches[0].value[0].value === afterOf(c.sku)));
    // 2 Dec 2026: too long → the low-value words go FIRST ("for Kitchen Party Wedding", "Dinner", "Reusable"); then it fits — "100% Cotton" stays
    ok('…brand, product, material, size, colour and print kept; the low-value words go first ("for Kitchen Party Wedding", "Dinner", "Reusable") — "Napkins" always stays', run.jobs.every(j => /^Ridhi Cloth Napkins 100% Cotton \d+ x \d+ Inch Block Print Napkins - \w+$/.test(afterOf(j.sku))), run.jobs.map(j => afterOf(j.sku)).join(' | '));
    const pop = C.el('spModalBox').innerHTML;
    ok('the popup: "10 Amazon will accept · 0 Amazon says no", each title before → after, [Approve & send 10] [Cancel]', /10 changes · ✓ 10 will accept · ✗ 0 says no · ⚠ 0 not checked/.test(strip(pop))
      && /<small>Title:<\/small> <span class="sq-rem">− Reusable Dinner for Kitchen Party Wedding<\/span> <span class="sq-size">\(71 of 75\)<\/span>/.test(pop)
      && /› Show full text/.test(pop) && /<small>After<\/small> Ridhi Cloth Napkins 100% Cotton 18 x 18 Inch Block Print Napkins - Blue</.test(pop)
      && /data-sq="approve">Approve &amp; send 10</.test(pop) && /data-sq="cancel">Cancel</.test(pop), strip(pop).slice(0, 400));
    A.review = Object.fromEntries(run.jobs.map(j => [j.sku, JSON.stringify(j.body.patches)]));

    console.log('== Approve & send → read again → Accepted / Rejected / Amazon working ==');
    await C.sqApprove();
    ok('the 10 are sent for real (apply: true), one by one', patchCalls(C, true).length === 10);
    const st = Object.fromEntries(run.jobs.map(j => [j.sku, j.state]));
    ok('after the re-read: ✅ Accepted where Amazon holds the new title, ⏳ still working where not yet, ❌ Rejected + why on an ERROR',
      Object.entries(st).filter(([sku]) => !['L7', 'L8'].includes(sku)).every(([, v]) => v === 'accepted') && st.L7 === 'working' && st.L8 === 'rejected', JSON.stringify(st));
    ok('…the reason in plain words', /A value Amazon does not accept/.test(run.jobs.find(j => j.sku === 'L8').why), run.jobs.find(j => j.sku === 'L8').why);
    ok('the popup says so: "✅ 8 accepted · ❌ 1 rejected (…) · ⏳ 1" and Check again', /✅ 8 accepted · ❌ 1 rejected \(A value Amazon does not accept\) · ⏳ 1/.test(strip(C.el('spModalBox').innerHTML)) && /data-sq="again"/.test(C.el('spModalBox').innerHTML), strip(C.el('spModalBox').innerHTML).slice(0, 300));
    C.sqClose();
    await r;
    ok('every change is kept with its OLD title in listingrules/fixlog, with Amazon\'s answer', C.FA.log.length === 10 && A.saved.some(x => x.path === 'listingrules/fixlog' && x.data.rows.length === 10)
      && C.FA.log.every(rec => rec.before.title && rec.before.title.length > 75 && rec.after.title.length <= 75 && rec.row === 'ttl'), JSON.stringify(C.FA.log[0]));
    ok('…and the records follow (History)', C.FA.log.filter(x => x.state === 'accepted').length === 8 && C.FA.log.find(x => x.sku === 'L8').state === 'rejected' && C.FA.log.find(x => x.sku === 'L7').state === 'working');
    ok('…and each send is in the send log too (lhistAdd, Listing History)', A.saved.some(x => /^history\/listing_/.test(x.path) && Object.values(x.data.rows).some(row => row.sku === 'L0' && row.field === 'Title' && row.screen === 'Titles · Fix all')));
    await idle(C);
    const g2 = C.faGroups('SP', 'PB', C.faKids('SP', 'PB')).find(g => g.key === 'title');
    ok('the rows update: the 9 sent wait for Amazon to show the new title; only the rejected one is still in the row', g2 && g2.kids.length === 1 && g2.kids[0].sku === 'L8' && g2.waiting.length === 9,
      g2 && JSON.stringify({ kids: g2.kids.map(k => k.sku), waiting: g2.waiting.length }));
    ok('…our submitted titles are the new ones on every screen (the live entries)', C.LI_WS.live.SP.L0.title === afterOf('L0'));
    const hist = C.faBlockHtml('SP', 'PB');
    ok('History lists the 10 changes with their state and Put back', /History · 10 changes sent from here/.test(hist) && (hist.match(/data-fa-act="putback"/g) || []).length === 10);

    console.log('== Put back: the same popup — Amazon checks the old title first, then it is sent ==');
    const rec = C.FA.log.find(x => x.sku === 'L0');
    const pr = C.faPutBack(rec.id);
    await C.SQ.run.checked;
    const pc = patchCalls(C, false).slice(-1)[0];
    ok('Put back → the popup: Amazon checks the OLD title (nothing sent yet), "✓ Amazon will accept"', pc.sku === 'L0' && pc.patches[0].value[0].value === rec.before.title && /✓ Amazon will accept/.test(C.el('spModalBox').innerHTML)
      && C.SQ.screens.slice(-1)[0] === 'Listing Health · Put back');
    await C.sqApprove();
    C.sqClose();
    await pr;
    ok('…Approve & send sends it; the record says when', patchCalls(C, true).slice(-1)[0].patches[0].value[0].value === rec.before.title && rec.back > 0 && /↺ Put back/.test(C.faHistHtml('SP', 'PB')));
  }

  console.log('== one child\'s Fix gives exactly what Fix all gives that child ==');
  {
    const { C } = setup();
    for (const sku of ['L0', 'L3', 'L9']) {
      await startTitles(C, 'SP|PB|title', sku);
      ok(`${sku}: one child alone → the popup with one item, the same patch as in Fix all`, C.SQ.run.jobs.length === 1 && JSON.stringify(C.SQ.run.jobs[0].body.patches) === A.review[sku], C.SQ.run.jobs.map(j => j.sku).join());
      C.sqClose();
    }
  }

  console.log('== a child whose fix would break a rule needs your OK ==');
  {
    // OUR TITLE FORMAT (20 Nov 2026): a fix never changes a material or invents a size — what it holds for your OK: a title whose brand is not at
    // the start (Sellora never reorders) and one that is still over 75 with only its important words left
    const { C } = setup({ mod: { L5: { title: 'Napkins by Ridhi Cloth Napkins 100% Cotton 20 x 20 Inch Block Print Reusable Dinner Napkins for Kitchen - Mustard' },
      L6: { title: LONG('18x18', 'Indigo Blue and Rust Orange Stripe With Gold Border'), cat: { color: 'Indigo Blue and Rust Orange Stripe With Gold Border' } } } });
    const g = C.faGroups('SP', 'PB', C.faKids('SP', 'PB')).find(each => each.key === 'title');
    const plans = C.faPlans(g, C.hCtx());
    const p5 = plans.find(p => p.sku === 'L5'), p6 = plans.find(p => p.sku === 'L6');
    ok('L5: its brand is not at the start → held for your OK (Sellora never puts the words in another order)', g.kids.length === 10 && !p5.ok && /the brand is not at the start/.test(p5.why), p5.why);
    ok('L6: still over 75 with only its protected words left (its long colour whole) → held, "Only important words left — edit by hand"', !p6.ok && /^Only important words left — edit by hand/.test(p6.why), p6.why);
    ok('the row offers "Fix 8 titles" (its own 8 that can be fixed)', />Fix 8 titles</.test(C.faBlockHtml('SP', 'PB')));
    await startTitles(C, 'SP|PB|title');
    ok('Fix all sends only the 8 to Amazon\'s check; the 2 wait for your OK', patchCalls(C, false).length === 8 && C.SQ.run.opts.held.length === 2 && !C.SQ.run.jobs.some(j => ['L5', 'L6'].includes(j.sku)));
    ok('the popup: "8 Amazon will accept · 0 Amazon says no" and "2 need your OK — not in this send", each with its reason', /10 changes · ✓ 8 will accept · ✗ 0 says no · ⚠ 2 not checked/.test(strip(C.el('spModalBox').innerHTML))
      && /Not checked — needs your OK: the brand is not at the start/.test(C.el('spModalBox').innerHTML), strip(C.el('spModalBox').innerHTML).slice(0, 300));
    C.sqClose();
  }

  console.log('== Amazon says no to one in its check → only the others can be sent; Cancel sends nothing ==');
  {
    const { C } = setup({ post: body => (body.sku === 'L2' && !body.apply ? { ok: false, previewOnly: true, error: 'Amazon would reject this: The value is not a valid value for item_name' } : { ok: true, previewOnly: !body.apply, submissionId: 'sub-' + body.sku }) });
    await startTitles(C, 'SP|PB|title');
    const h = strip(C.el('spModalBox').innerHTML);
    ok('"9 Amazon will accept · 1 Amazon says no", with the reason', /10 changes · ✓ 9 will accept · ✗ 1 says no/.test(h) && /Says no 1/.test(h) && /A value Amazon does not accept/.test(h), h.slice(0, 400));
    C.sqClose();
    ok('Cancel: nothing is sent, the popup is gone', patchCalls(C, true).length === 0 && !C.sqIsOpen());
    await startTitles(C, 'SP|PB|title');
    await C.sqApprove();
    C.sqClose();
    ok('Approve & send 9: L2 is not sent', patchCalls(C, true).length === 9 && !patchCalls(C, true).some(c => c.sku === 'L2'));
  }

  console.log('== the test site: "not sent to Amazon" ==');
  {
    const { C } = setup({ window: { __TEST_ERP: true } });
    const [r] = await startTitles(C, 'SP|PB|title');
    ok('no call to Amazon at all; the popup says Amazon\'s check cannot run here, with the 10 changes', patchCalls(C, false).length === 0 && C.SQ.run.jobs.length === 10 && C.SQ.run.jobs.every(j => j.state === 'test')
      && /Test site — Amazon's check cannot run here/.test(C.el('spModalBox').innerHTML));
    await C.sqApprove();
    ok('…Approve: "Test site — not sent to Amazon"; still nothing sent', patchCalls(C, true).length === 0 && C.SQ.run.jobs.every(j => j.state === 'notsent') && /<b>Test site — not sent to Amazon<\/b>/.test(C.el('spModalBox').innerHTML));
    C.sqClose();
    await r;
    ok('…Close: nothing written', C.FA.log.length === 0);
  }

  console.log('== an empty spec: copied only when every sibling that has it uses the same value ==');
  {
    const val = v => ({ material: [{ value: v, language_tag: 'en_US', marketplace_id: 'ATVPDKIKX0DER' }], color: [{ value: 'Blue', language_tag: 'en_US' }] });
    // what Amazon's ?lfix=get answers for each child: four with the material (and a colour), G14 with nothing
    const attrs = { G10: val('Cotton'), G11: val('Cotton'), G12: val('Cotton'), G13: val('Cotton') };
    const { C } = setup({ specs: ['material', 'pattern', 'color'], attrs });
    const now = Date.now();
    // five children read from Amazon (gAt, specs): four have the material, one has not; no one has the pattern; G14 has no colour
    ['G10', 'G11', 'G12', 'G13', 'G14'].forEach(sku => Object.assign(C.LI_WS.live.SP[sku], { gAt: now, specs: { material: sku !== 'G14', pattern: false, color: sku !== 'G14' } }));
    C.LI_WS.liveV++;
    const rowOf = key => C.faGroups('SP', 'PB', C.faKids('SP', 'PB')).find(g => g.key === key);
    let g = rowOf('spec:material');
    ok('one row "Empty spec: material" with G14', g && g.kids.length === 1 && g.kids[0].sku === 'G14' && g.name === 'Empty spec: material');
    let plan = C.faPlans(g, C.hCtx())[0];
    // (18 Nov 2026) nothing is read by drawing the parent: the row offers "Read from Amazon now", and only that reads
    const blk = C.faBlockHtml('SP', 'PB');
    ok('the siblings\' values not read yet → the row says so and offers "Read from Amazon now"; drawing read nothing', !plan.ok && plan.wait && /data-fa-act="vals" data-fa-row="SP\|PB\|spec:material">Read from Amazon now</.test(blk)
      && /The other children’s value is not read yet — Read from Amazon now/.test(blk) && C.FA.reading.size === 0 && !C.LI_WS.q.length && !C.LI_WS.inflight, strip(blk).slice(0, 400));
    C.faClick({ dataset: { faAct: 'vals', faRow: 'SP|PB|spec:material' }, closest: () => null });
    ok('…pressed: the four siblings\' values are read from Amazon ("Checking…" meanwhile)', ['G10', 'G11', 'G12', 'G13'].every(s => C.FA.reading.has('SP|' + s) || C.FA.vals.SP[s]) && /Checking…|Reading the other children/.test(C.faBlockHtml('SP', 'PB')));
    await idle(C);   // the reads land: the Workspace's get job hands each answer to faOnGet
    g = rowOf('spec:material');
    plan = C.faPlans(g, C.hCtx())[0];
    ok('all four say "Cotton" → copy it, exactly as Amazon holds it', plan.ok && plan.after === 'Cotton' && plan.patches[0].path === '/attributes/material' && plan.patches[0].value[0].value === 'Cotton'
      && />Fix all 1</.test(C.faBlockHtml('SP', 'PB')), JSON.stringify(plan));
    C.faOnGet('SP', 'G12', val('Linen'));
    g = rowOf('spec:material');
    plan = C.faPlans(g, C.hCtx())[0];
    ok('one sibling says "Linen" → not copied: "the other children use different values"', !plan.ok && /different values/.test(plan.why) && /Open in Listing Errors/.test(C.faBlockHtml('SP', 'PB')), plan.why);
    const pat = C.faPlans(rowOf('spec:pattern'), C.hCtx());
    ok('nobody has the pattern → nothing to copy', pat.every(p => !p.ok && /no other child/.test(p.why)), pat[0].why);
    const col = C.faPlans(rowOf('spec:color'), C.hCtx());
    ok('a colour is never copied: each child has its own', col.length === 1 && !col[0].ok && /its own color/.test(col[0].why), col[0] && col[0].why);
  }

  console.log('== no season rows on the Workspace: season words are the Season planner\'s alone (14 Nov 2026) ==');
  {
    // 12 Nov: Thanksgiving and Christmas are on, the planner has a to-do for this parent — and a child's title still names Valentine's Day
    const V = "Ridhi Cloth Napkins 100% Cotton 18 x 18 Inch Valentine's Day - Blue";
    const { C } = setup({ today: NOV, mod: { G40: { title: V } } });
    C.FA.log = [];
    const todo = C.spCompute(NOV).filter(it => it.row.parent === 'PB' && it.kind === 'add');
    ok('the Season planner still has its own to-do for the parent (it stays exactly as it is)', todo.length > 0, String(todo.length));
    const groups = C.faGroups('SP', 'PB', C.faKids('SP', 'PB'));
    ok('Fix all block: no season row at all — no "Season word missing", no out-of-season row', !groups.some(g => g.kind === 'season' || g.key === 'season' || /season/i.test(g.name) || g.detector === 'seasonal_keyword'),
      groups.map(g => g.name).join(' | '));
    C.el('hBrandView').value = 'SP';
    C.LI_WS.on = true; C.LI_WS.mode = 'all'; C.LI_WS.card = ''; C.LI_WS.chip = 'all';
    C.liWsRender();
    C.liWsPanelOpen('SP|PB');
    const h = strip(C.el('lsPanel').innerHTML);
    ok('Workspace parent panel: no season words anywhere in it (problems, counts, Fix all)', !/season/i.test(h), (h.match(/.{60}season.{60}/i) || [''])[0]);
    ok('no Fix all row can be started for a season', C.faStart('SP|PB|season') === null);
    C.liWsPanelClose(false);
    // Listing Health's scorer: a title naming an occasion out of season is no problem (and so no count, no badge)
    const row = C.HEALTH.SP.rows.find(r => r.sku === 'G40');
    const h1 = C.healthOf(Object.assign({}, row), Object.assign({}, C.hCtx(), { today: new Date(2026, 6, 15) }));
    ok('healthOf: "Valentine\'s Day" in a July title is no finding (Listing Health / Workspace never show a season problem)', !h1.found.some(hit => /season|occasion/i.test(hit.name + ' ' + (hit.area || '')) || hit.detector === 'seasonal_keyword'),
      h1.found.map(hit => hit.name).join(' | '));
    ok('the out-of-season rule is gone from the default rules', !C.LR_DEFAULT.issues.some(it => it.detector === 'seasonal_keyword'));
    // a rules list saved before 14 Nov still holds it: it finds nothing (its detector is gone; lrLoad also drops it from the list)
    C.getLR().issues.push({ id: 'season', name: 'Out-of-season occasion in title', sev: 'action', area: 'Title', detector: 'seasonal_keyword' });
    C.reset();
    const h2 = C.healthOf(Object.assign({}, row), Object.assign({}, C.hCtx(), { today: new Date(2026, 6, 15) }));
    ok('an old saved rules list with the season rule: still no season finding', !h2.found.some(hit => hit.detector === 'seasonal_keyword') && h2.bucket === h1.bucket, h2.bucket + ' vs ' + h1.bucket);
  }

  console.log('== on top of both side panels; the children list below, as it was ==');
  {
    const { C } = setup();
    C.el('hBrandView').value = 'SP';
    C.LI_WS.on = true; C.LI_WS.mode = 'all'; C.LI_WS.card = ''; C.LI_WS.chip = 'all';
    C.liWsRender();
    C.liWsPanelOpen('SP|PB');
    const h = C.el('lsPanel').innerHTML;
    const p = C.LI_WS.byKey.get('SP|PB');
    ok('Workspace panel: header, then the block, then the children list (exactly liWsPanelList)', h.indexOf('class="ls-panel-h"') < h.indexOf('<section class="fa"') && h.indexOf('</section>') < h.indexOf('class="ls-kids"')
      && h.includes(C.liWsPanelList(p)), h.slice(0, 200));
    C.faClick({ dataset: { faAct: 'kid', faKid: 'SP|L3' }, closest: () => null });
    ok('a child clicked in the block opens the panel\'s own child view (the shared child component)', C.LI_WS.panel.kid === 'SP|L3' && /lk-sku[^>]*>L3</.test(C.el('lsPanel').innerHTML));
    C.liWsPanelClose(false);
    C.spOpenParent('SP|PB');
    const sp = C.el('spPanel').innerHTML;
    // (13 Nov 2026 season rules) ONLY SEASONS in the Season planner: the Workspace's block (titles, pictures, specs) is not there
    ok('Season planner panel: only the season rows on top of its children list — no Workspace block', sp.indexOf('<section class="fa"') < 0 && sp.indexOf('sp-readyl') > sp.indexOf('sp-side-b') && sp.indexOf('sp-readyl') < sp.indexOf('class="sp-rows"'), sp.slice(0, 300));
    C.faClick({ dataset: { faAct: 'kid', faKid: 'SP|L4' }, closest: sel => (sel === '#spPanel' ? {} : null) });
    ok('…a child clicked there opens the planner\'s child panel', C.SP.kid && C.SP.kid.key === 'SP|L4');
  }

  console.log('== no safe fix: Image Manager / Listing Errors, with those children already picked ==');
  {
    const { C, handed } = setup({ mod: { G20: { row: { content: { titleLen: 63, images: 3, bullets: 5, descLen: 300, title: GOOD('18x18', 'Blue') } } }, G21: { row: { price: 0 } } } });
    C.LI_WS.live.SP.G20.cat = null;
    const groups = C.faGroups('SP', 'PB', C.faKids('SP', 'PB'));
    const img = groups.find(g => g.kind === 'img');
    const lerr = groups.find(g => g.kind === 'lerr' && g.kids.some(k => k.sku === 'G21'));
    const html = C.faBlockHtml('SP', 'PB');
    ok('pictures → FIX FIRST, "Open in Image Manager"; no price → "Open in Listing Errors"', img && lerr && /fa-sec-h">Fix first</.test(html) && /data-fa-act="img"[^>]*>Open in Image Manager</.test(html)
      && /data-fa-act="lerr"[^>]*>Open in Listing Errors</.test(html) && html.indexOf('Fix first') < html.indexOf('Needs attention'), groups.map(g => g.key + ':' + g.kind).join(' '));
    C.faOpenImg('SP|PB|' + img.key);
    C.faOpenLerr('SP|PB|' + lerr.key);
    ok('…each opens its screen with exactly those children picked', handed[0].to === 'img' && handed[0].skus.join() === 'G20' && handed[1].to === 'lerr' && handed[1].skus.join() === 'G21'
      && C.calls.some(c => c.tab === 'img') && C.calls.some(c => c.tab === 'lerr'), JSON.stringify(handed));
    ok('the cards count them as Listing Health does (2 to fix first)', /<b>2<\/b><span>problems to fix first/.test(html), strip(html).slice(0, 200));
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exitCode = fail ? 1 : 0;
})();
