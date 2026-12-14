/* Create Listing — NO FALSE ERRORS, every product type (5 Dec 2026).
 *   THE ONE RULE: Sellora's own generated text always passes Sellora's own checks. The generator runs the same checks (the quality gate and
 *   Check rows' rules) before it shows anything and fixes the text itself (create-quality.js cqSelfFix: a sentence out and made up again
 *   from our other true sentences, a word out of Item Highlights / search terms, the title shortened to 75 our way).
 *   ERRORS only for what is truly wrong or Amazon rejects (template red / required cells, a missing SKU / price / size word, duplicate
 *   SKUs, another row's colour / size or a wrong shape in a title, the starter list); the rest is a WARNING with a one-click fix or "Allow".
 *   Learned "another type's words": never common English ("use", "own" …); a product word in 30 %+ of that type's listings, under 10 % of
 *   our other types', never in ours of this type. A heading listing the family's sizes is fine when those sizes are ours; else rewritten.
 *   SKU size codes: a tablecloth's round codes (60 = 4R …) for tablecloths only; any other type writes its one number the way ours do.
 *   node tests/create-no-false-errors-test.js */
const { setup } = require('./stock-import-test.js');
const { tablecloth2 } = require('./tablecloth2-fixture.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };
const file = (name, b) => ({ name, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) });
const wait = ms => new Promise(r => setTimeout(r, ms));

/* ----- the listing cache: our listings of each type ----- */
const items = { SP: {}, CPC: {} };
const COLS = ['Forest Green', 'Airforce Blue', 'Apple Red', 'Dark Salmon', 'Navy Blue', 'Mustard', 'Teal', 'Rose', 'Sage'];
// Ridhi tree skirts: the 2nd heading lists the family's sizes ("AVAILABLE IN 40, 60 & 70 INCH SIZES –")
const TS_HEADS = ['HAND BLOCK PRINTED CHRISTMAS TREE SKIRT –', 'AVAILABLE IN 40, 60 & 70 INCH SIZES –', 'COTTON FABRIC FOR HOLIDAY DECOR –', 'REUSABLE & EASY TO MAINTAIN –', 'THOUGHTFUL HOLIDAY GIFT FOR HOME DECOR LOVERS –'];
for (let i = 0; i < 30; i++) {
  const c = COLS[i % COLS.length], z = [40, 60, 70][i % 3];
  items.SP[`RCTS-${100 + i}-${z}`] = { pt: 'TREE_SKIRT', t: `Ridhi ${c} Hand Block Print Cotton Christmas Tree Skirt ${z} Inch`, itk: 'christmas-tree-skirts', va: { color: c, size: `${z} Inch`, material: 'Cotton', number_of_items: '1', item_shape: 'Round' },
    bl: TS_HEADS.map(h => `${h} Add handcrafted charm to your holiday tree with a soft cotton skirt for the living room, the porch and family gatherings.`), d: 'A hand block printed Christmas tree skirt for your holiday decor.',
    kw: 'christmas tree skirt holiday decor xmas farmhouse rustic boho vintage tree mat collar stand cover festive season', upd: 1000 + i };
}
// CPC pillow covers: their text says common words ("use", "own", "make", "keep") in every listing — never learned as a pillow's words —
// and one product word of their own ("envelope") in all of them
for (let i = 0; i < 12; i++) items.CPC[`CPCP-${i}`] = { pt: 'DECORATIVE_PILLOW_COVER', t: `CPC ${COLS[i % 9]} Hand Block Print Cotton Throw Pillow Cover 18x18 Inch`, va: { color: COLS[i % 9], size: '18x18', material: 'Cotton' },
  bl: ['WHAT YOU GET - One pillow cover with an envelope closure; use your own insert and make the sofa your own.', 'THE PRINT - Hand block printed; keep it for years.', 'THE FABRIC - Soft cotton you will use every day.', 'EASY CARE - Make it fresh again with a gentle wash.', 'GIFT - Make a friend smile.'],
  d: 'Use it on the sofa or the bed; make your own corner cosy. The envelope back keeps the insert in.', kw: 'pillow cover cushion cover throw pillow envelope', upd: 2000 + i };
// Ridhi tote bags, aprons, cloth napkins, runners, placemats (a few each)
['Indigo', 'Mustard', 'Sage', 'Rose', 'Teal'].forEach((c, i) => {
  items.SP[`RTQ-${i}`] = { pt: 'TOTE_BAG', t: `Ridhi ${c} Hand Block Print Cotton Reusable Shoulder Tote Bag 15x16 Inch`, va: { color: c, size: '15x16 Inch', material: 'Cotton' }, bl: ['Roomy Size: carry your groceries.', 'Strong Handles: for daily errands.', 'Hand Block Print: made by artisans.', 'Cotton: soft and washable.', 'Gift: for friends.'], d: 'A cotton tote bag for shopping and the beach.', kw: 'tote bag shopping bag grocery bag', upd: 3000 + i };
  items.SP[`RAPX-${i}`] = { pt: 'APRON', t: 'Ridhi Hand Block Print Cotton Kitchen Apron for Women with Front Pocket', va: { color: c, size: '28x32', material: 'Cotton' }, bl: ['Fits Most: adjustable neck strap.', 'Hand Block Print: by artisans.', 'Front Pocket: for your tools.', 'Cotton: soft and breathable.', 'Gift: for cooks.'], d: 'A cotton kitchen apron for cooking and baking.', kw: 'apron kitchen apron cooking apron', upd: 3100 + i };
  items.SP[`RCNS-${i}`] = { pt: 'CLOTH_NAPKIN', t: `Ridhi ${c} Hand Block Print Cloth Napkins, 18x18 Inch, Set of 4`, va: { color: c, size: '18" x 18" (Set of 4)', material: 'Cotton', number_of_items: '4' }, bl: ['Premium 100% Cotton Quality – soft napkins.', 'Elegant Farmhouse Style – for the table.', 'Perfect for All Occasions – dinners.', 'Durable & Easy to Maintain – washable.', 'Thoughtful Gift – for hosts.'], d: 'Cotton cloth napkins for your dining table.', kw: 'cloth napkins dinner napkins', upd: 3200 + i };
  items.SP[`RTR-${i}`] = { pt: 'TABLE_RUNNER', t: `Ridhi ${c} Hand Block Print Cotton Table Runner 13x72 Inch`, va: { color: c, size: '13x72 Inch', material: 'Cotton' }, bl: ['SIZE – 13x72 inch runner.', 'PRINT – hand block printed.', 'FABRIC – cotton.', 'CARE – washable.', 'GIFT – for hosts.'], d: 'A cotton table runner for your dining table.', kw: 'table runner dining runner', upd: 3300 + i };
  items.SP[`RTM-${i}`] = { pt: 'PLACEMAT', t: `Ridhi ${c} Hand Block Print Cotton Placemats 13x19 Inch Set of 4`, va: { color: c, size: '13x19 Inch (Set of 4)', material: 'Cotton', number_of_items: '4' }, bl: ['SET OF 4 – four placemats.', 'PRINT – hand block printed.', 'FABRIC – cotton.', 'CARE – washable.', 'GIFT – for hosts.'], d: 'Cotton placemats for your dining table.', kw: 'placemats table mats', upd: 3400 + i };
});

async function page(pt, wb, o) {
  o = o || {};
  const C = await setup({ tab: 'new', items });
  C.CPY_SEASON.today = new Date(2026, 11, 5);
  if (pt !== 'TABLECLOTH') await C.ffTemplateUpload(file(`${pt}.xlsm`, new Uint8Array(tablecloth2({ pt, brands: wb.brandName === 'CPC' ? null : ['Ridhi'] }))));
  Object.assign(C.cwWb(), Object.assign({ material: '100% Cotton', price: '39.99', print: '', method: 'block' }, wb)); C.cwSync();   // (5 Dec 2026) our hand block printed products: Step 2 "How is it made?" answered
  C.getCL().pt = pt; C.cwSync(); C.getCL().pt = pt;
  C.cnS().comps = [];
  C.getCL().step = 2;
  return C;
}
// generate → Use → step 3 → Check rows; the errors the TEXT causes (not the template's red / required cells, which are data to type)
const DATA = /^Red in Excel|^Required|^Conditionally required|^No price|^UPC|^Fulfilment|^Size: choose the size word/;
async function flow(pt, wb) {
  const C = await page(pt, wb);
  await C.cnGenerate();
  const g = C.cnS().gen;
  await C.cnUse();
  await C.cwClick({ dataset: { cw: 'next' }, disabled: false });
  Object.assign(C.ffS(), { prefix: 'RX', exempt: true, fulfil: 'FBA', parentSku: 'RX-P' }); C.ffChanged(); await wait(10);
  const chk = C.ffCheck();
  return { C, g, chk, text: chk.errs.filter(e => !DATA.test(e.msg)), warns: chk.warns.filter(e => /^(?:Title|Bullets|Description|Item Highlights|Search terms|Text|Family|Colour)$/.test(e.col)) };
}

(async () => {
  console.log('== 1 · every product type: generated text → 0 errors in Check rows ==');
  const CASES = [
    ['TREE_SKIRT', { brandName: 'Ridhi', product: 'Tree Skirt', colours: 'Sea Green = 75\nRed = 211', sizes: '40\n60\n70' }],
    ['CLOTH_NAPKIN', { brandName: 'Ridhi', product: 'Cloth Napkins', colours: 'Assorted = 308', sizes: '18x18', setN: '8', setDesigns: '8', setMix: 'mixed' }],
    ['TABLECLOTH', { brandName: 'CPC', product: 'Tablecloth', colours: 'Amalfi Blue = 512', sizes: '90x60\n90 Round' }],
    ['TOTE_BAG', { brandName: 'Ridhi', product: 'Tote Bag', colours: 'Indigo = 305', sizes: '15x16\n16x16' }],
    ['DECORATIVE_PILLOW_COVER', { brandName: 'CPC', product: 'Pillow Cover', colours: 'Indigo = 305', sizes: '18x18\n20x20' }],
    ['APRON', { brandName: 'Ridhi', product: 'Apron', colours: 'Indigo = 305', sizes: '28x32' }],
    ['STOCKING', { brandName: 'Ridhi', product: 'Christmas Stocking', colours: 'Red = 211', sizes: '18 Inch' }],
    ['TABLE_RUNNER', { brandName: 'Ridhi', product: 'Table Runner', colours: 'Sage = 410', sizes: '13x72\n13x90' }],
    ['PLACEMAT', { brandName: 'Ridhi', product: 'Placemats', colours: 'Sage = 410', sizes: '13x19', setN: '4' }],
  ];
  const R = {};
  for (const [pt, wb] of CASES) {
    const r = await flow(pt, wb);
    R[pt] = r;
    const t = r.g.titles[r.g.pick].text;
    console.log(`    ${pt}: title (${t.length}) ${t} · errors from the text ${r.text.length} · text warnings ${r.warns.length}${r.warns.length ? ' — ' + [...new Set(r.warns.map(w => w.msg.slice(0, 90)))].join(' | ') : ''}`);
    ok(`${pt}: 0 errors in Check rows from Sellora's own text`, r.text.length === 0, r.text.map(e => `${e.col}: ${e.msg}`).join(' | '));
    ok(`${pt}: every row title 60–75 (made by Sellora: no title-length warning)`, r.C.ffRows().filter(x => !x.parent).every(x => { const tt = r.C.ffContent(x).title || ''; return tt.length >= 60 && tt.length <= 75; }) && !r.chk.warns.some(w => w.col === 'Title' && /characters|under 60|over 75/.test(w.msg)),
      r.C.ffRows().filter(x => !x.parent).map(x => r.C.ffContent(x).title).join(' | '));
    ok(`${pt}: no warning about Sellora's own headings, size mentions or another type's words`, !r.warns.some(w => /Headings differ|another size|Another child's fact|another product type's words/i.test(w.msg)), r.warns.map(w => w.msg).join(' | '));
  }

  console.log('== 2 · learned "another type\'s words": never common English ==');
  {
    const C = R.TOTE_BAG.C;
    ok('the general words list holds use / own / make / keep / great / perfect / home / gift / set / style …', ['use', 'own', 'make', 'keep', 'great', 'perfect', 'easy', 'every', 'new', 'made', 'look', 'add', 'home', 'gift', 'set', 'style', 'design', 'quality', 'soft', 'beautiful', 'everyday']
      .every(w => C.CPY_VOC_GENERAL.has(C.cpyStem(w).replace(/e$/, ''))));
    const V = C.cpyVocFor('TOTE_BAG'), words = [...V.never.values()].map(x => String(x.w).toLowerCase());
    ok('a tote bag: "use", "own", "make", "keep" are never a pillow cover\'s words (our pillow listings all say them)', !['use', 'own', 'make', 'keep'].some(w => words.includes(w)), words.join(', '));
    ok('a tote bag: "envelope" (in all our pillow covers, in none of our other types) is learned — a warning, never an error', V.never.has(C.cpyVocPhrase('envelope')) && V.never.get(C.cpyVocPhrase('envelope')).sev === 'warn', words.join(', '));
    const P = C.cpyVocProblems({ bullets: ['Roomy Size – Use your own tote for errands and make every trip easy. Keep it in the car.', 'Closure – An envelope flap keeps your things in.'], desc: '', hl: '' }, 'TOTE_BAG');
    ok('Check rows: "use your own … make … keep" → nothing; "envelope" → a WARNING with its words to Allow and its sentence to take out', P.length === 1 && P[0].sev === 'warn' && P[0].words.join() === 'envelope' && P[0].sentences.length === 1 && /envelope/.test(P[0].sentences[0]), JSON.stringify(P));
    const html = C.cpyVocHtml({ pt: 'TOTE_BAG', brand: 'Ridhi', shapeOk: true });
    ok('the "Words of …" card lists the learned words, each with Allow', /Learned: another type's words/.test(html) && /data-cpy="vocadd" data-cpy-w="envelope"/.test(html), html.slice(0, 400));
    // the starter list stays an error: a table word on a tote bag
    const S = C.cpyVocProblems({ bullets: ['Size – Fits your dining table and every tablecloth.'], desc: '', hl: '' }, 'TOTE_BAG');
    ok('the starter list stays an ERROR (a table word on a tote bag)', S.some(p => p.sev === 'err'), JSON.stringify(S));
  }

  console.log('== 3 · warnings carry their one-click fix ==');
  {
    const r = await flow('TOTE_BAG', { brandName: 'Ridhi', product: 'Tote Bag', colours: 'Indigo = 305', sizes: '15x16' });
    const C = r.C, row = C.ffRows().find(x => !x.parent);
    const c0 = C.ffContent(row), b0 = c0.bullets.slice();
    const said = 'An envelope flap keeps your things in.';
    b0[1] = `${b0[1]} ${said}`;
    C.ffS().over = C.ffS().over || {}; C.ffS().over[row.key] = Object.assign({}, C.ffS().over[row.key] || {}, { bullets: b0 });
    C.ffChanged(); await wait(10);
    const chk = C.ffCheck(), w = chk.warns.find(x => x.key === row.key && /another product type's words/.test(x.msg));
    ok('a learned word typed in a bullet: a warning (not an error) with "Allow" and "Take it out"', w && w.act && w.act.allow && w.act.allow.includes('envelope') && w.act.drop && w.act.drop.s.some(s => /envelope/.test(s)) && !chk.errs.some(e => /envelope/.test(e.msg)), JSON.stringify(w));
    const html = C.ffActHtml({ first: w, keys: [row.key] });
    ok('the warning shows both buttons', /data-ff="allow"/.test(html) && /data-ff="drop"/.test(html), html);
    C.ffWarnFix('drop', { ffKeys: JSON.stringify([row.key]), ffF: w.act.drop.f, ffI: String(w.act.drop.i), ffS: JSON.stringify(w.act.drop.s) });
    ok('"Take it out" takes the sentence out of that bullet; Check rows is clean again', !/envelope/.test(C.ffContent(row).bullets.join(' ')) && !C.ffCheck().warns.some(x => /envelope/.test(x.msg)), C.ffCheck().warns.filter(x => /envelope/.test(x.msg)).map(x => x.col + ': ' + x.msg).join(' | ') + ' · ' + C.ffContent(row).bullets.join(' / '));
  }

  console.log('== 4 · size mentions, title length, the self-fix ==');
  {
    const C = await page('TREE_SKIRT', { brandName: 'Ridhi', product: 'Tree Skirt', colours: 'Sea Green = 75', sizes: '60' });
    ok('"AVAILABLE IN 40, 60 & 70 INCH SIZES" with 40 / 60 / 70 our family\'s sizes: fine, kept as it is', C.cqSizeListOk('AVAILABLE IN 40, 60 & 70 INCH SIZES – Pick the size for your tree.', '60') && C.cqSizeHead('AVAILABLE IN 40, 60 & 70 INCH SIZES –') === 'AVAILABLE IN 40, 60 & 70 INCH SIZES –');
    ok('sizes we do not have ("36, 48 & 90"): rewritten to this row\'s size, no warning', C.cqSizeHead('AVAILABLE IN 36, 48 & 90 INCH SIZES –') === 'AVAILABLE IN 60 INCH SIZES –' && !C.cqSizeListOk('AVAILABLE IN 36, 48 & 90 INCH SIZES – Pick one.', '60'), C.cqSizeHead('AVAILABLE IN 36, 48 & 90 INCH SIZES –'));
    const long = 'Ridhi Sea Green Hand Block Print 100% Cotton Reusable Christmas Tree Skirt for Holiday Decor 60 Inch';
    const sh = C.cqShortenTitle(long);
    ok('a title over 75 shortened to ≤75 by Sellora — brand, colour, size, "Christmas Tree Skirt" kept', sh.text.length <= 75 && /^Ridhi Sea Green /.test(sh.text) && /Christmas Tree Skirt/.test(sh.text) && /60 Inch$/.test(sh.text) && sh.fixed.length > 0, `${sh.text} (${sh.text.length}) ${sh.fixed}`);
    await C.cnGenerate();
    const g = C.cnS().gen;
    ok('a generated tree skirt: Quality 100/100 and no bullet names another size of ours as its own', g.quality.ok && g.bullets.every(b => !/\b(?:40|70) inch\b(?! *(?:,|&|and))/i.test(b.text) || C.cqSizeListOk(b.text, '60')), JSON.stringify(g.quality));
    // the self-fix: a bullet with another type's word is rewritten; a short bullet is made up to 300+ from our true sentences
    const ctx = C.cpyCtxNew(C.cnFacts());
    const gen = { bullets: [{ text: 'HAND BLOCK PRINTED CHRISTMAS TREE SKIRT – Slip the envelope flap over the insert. A soft cotton skirt for your tree.' }], titles: [], hl: { text: '' }, kw: { text: '' }, desc: { text: '' } };
    const log = C.cqSelfFix(gen, ctx);
    ok('cqSelfFix: the sentence with a pillow cover\'s words goes, the bullet is made up to 300–450 from our sentences, the heading kept', !/envelope/.test(gen.bullets[0].text) && gen.bullets[0].text.length >= 300 && gen.bullets[0].text.length <= 450 && /^HAND BLOCK PRINTED CHRISTMAS TREE SKIRT –/.test(gen.bullets[0].text) && log.length >= 1, `${gen.bullets[0].text.length}: ${gen.bullets[0].text} · ${log}`);
  }

  console.log('== 5 · SKU size codes per product type ==');
  {
    const T = R.TREE_SKIRT.C;
    const skus = T.ffRows().filter(x => !x.parent).map(x => x.sku);
    ok('tree skirt 40 / 60 / 70: the number as our tree skirt SKUs write it (RCTS-100-40) — never a tablecloth\'s round code (4R)', skus.length === 6 && skus.every(s => /-(?:40|60|70)$/.test(s)) && !skus.some(s => /\dR$/.test(s)), skus.join(' '));
    ok('ffOneRule(TREE_SKIRT): no letters after the number (30 of 30 agree)', T.ffOneRule('TREE_SKIRT').suf === '' && T.ffOneRule('TREE_SKIRT').of === 30, JSON.stringify(T.ffOneRule('TREE_SKIRT')));
    const TC = R.TABLECLOTH.C;
    const tsk = TC.ffRows().filter(x => !x.parent).map(x => `${x.size}=${x.sku}`);
    ok('tablecloth: 90 Round → 6R (the round codes stay the tablecloths\' own), 90x60 → 6090', tsk.some(s => /^90 Round=.*-6R$/.test(s)) && tsk.some(s => /^90x60=.*-6090$/.test(s)), tsk.join(' '));
    ok('ffRoundCodeOf: 60 on a tablecloth → 4R, on a tree skirt / placemat → 60', T.ffRoundCodeOf('60', 'TABLECLOTH') === '4R' && T.ffRoundCodeOf('60', 'TREE_SKIRT') === '60' && T.ffRoundCodeOf('15 Inch Round', 'PLACEMAT') === '15');
    // our SKUs that write the number with letters after it ("60IN"): learned
    const I = Object.assign({}, items, { SP: Object.assign({}, items.SP) });
    for (let i = 0; i < 6; i++) I.SP[`RST-${i}-${[12, 18][i % 2]}IN`] = { pt: 'STOCKING', t: `Ridhi Red Hand Block Print Cotton Christmas Stocking ${[12, 18][i % 2]} Inch`, va: { color: 'Red', size: `${[12, 18][i % 2]} Inch` }, bl: ['A – b.'], d: 'x', kw: 'stocking', upd: 4000 + i };
    const S = await setup({ tab: 'new', items: I });
    ok('stockings whose SKUs say "18IN": a new 18 Inch stocking → "18IN"', S.ffOneRule('STOCKING').suf === 'IN' && S.ffRoundCodeOf('18 Inch', 'STOCKING') === '18IN', JSON.stringify(S.ffOneRule('STOCKING')));
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
