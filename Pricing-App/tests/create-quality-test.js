/* Create Listing — QUALITY GUARANTEE + SMART COLOUR / SETS + TYPED CLEAN-UP, every product type (5 Dec 2026, create-quality.js cq*).
 *   Ridhi · Tree Skirt (99 listings + a reference) fell to the facts-only writer: TREE_SKIRT was not one of our textiles. Now the rich writer
 *   runs for every type we list or a reference is set for; the quality gate (title 60–75, every bullet 300–450 with a heading, Item Highlights
 *   100–125 without a title word, description 800+, search terms 150–249 bytes) says "Quality 100/100" or what is missing.
 *   Ridhi · Cloth Napkins assorted (reference "Ridhi Hand Block Print Cloth Napkins, Mix Random, 18x18 Inch, Set of 8"): the typing tidied
 *   (asorted → Assorted, ClothNapkin → Cloth Napkins, Pack of 1 left out), the set asked (Step 2 "What's in the set?") and used.
 *   node tests/create-quality-test.js */
const { setup } = require('./stock-import-test.js');
const { tablecloth2 } = require('./tablecloth2-fixture.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&ldquo;|“/g, '“').replace(/\s+/g, ' ').trim();
const file = (name, b) => ({ name, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) });
const wait = ms => new Promise(r => setTimeout(r, ms));
const click = (C, d) => C.cwClick({ dataset: d, disabled: false });
const bytes = s => Buffer.byteLength(String(s || ''), 'utf8');

/* ----- the listing cache ----- */
const items = { SP: {}, CPC: {} };
// Ridhi tree skirts: 99 (as ours: "… Hand Block Print Cotton Christmas Tree Skirt 40 Inch", CAPS headings — one with commas)
const TS_HEADS = ['HAND BLOCK PRINTED CHRISTMAS TREE SKIRT –', 'AVAILABLE IN 40, 60 & 70 INCH SIZES –', 'COTTON FABRIC FOR HOLIDAY DECOR –', 'REUSABLE & EASY TO MAINTAIN –', 'THOUGHTFUL HOLIDAY GIFT FOR HOME DECOR LOVERS –'];
const TS_COLS = ['Forest Green', 'Airforce Blue', 'Apple Red', 'Dark Salmon', 'Navy Blue', 'Mustard', 'Teal', 'Rose', 'Sage'];
for (let i = 0; i < 99; i++) {
  const c = TS_COLS[i % TS_COLS.length], z = [40, 60, 70][i % 3];
  items.SP[`RCTS-${i}`] = { pt: 'TREE_SKIRT', t: `Ridhi ${c} Hand Block Print Cotton Christmas Tree Skirt ${z} Inch`, itk: 'christmas-tree-skirts', va: { color: c, size: `${z} Inch`, material: 'Cotton', number_of_items: '1', item_shape: 'Round' },
    bl: TS_HEADS.map(h => `${h} Add handcrafted charm to your holiday tree with a soft cotton skirt for the living room, the porch and family gatherings.`), d: 'A hand block printed Christmas tree skirt for your holiday decor.',
    kw: 'christmas tree skirt holiday decor xmas farmhouse rustic boho vintage tree mat collar stand cover festive season', upd: 1000 + i };
}
items.SP['RCTS-REF'] = Object.assign({}, items.SP['RCTS-0'], { asin: 'B0DK1YK78Z', t: 'Ridhi Forest Green Red Stripe Block Print Cotton Christmas Tree Skirt 40 in', va: { color: 'Forest Green Red Stripe', size: '40 Inch or 101.8 cms', material: 'Cotton' } });
// a bundle (a tree skirt AND a tissue box cover): never teaches the type its words
for (let i = 0; i < 3; i++) items.SP[`RBD${i}`] = { pt: 'TREE_SKIRT', t: `Ridhi Holiday Home Decor Bundle – 70" Dark Salmon Hand Block Printed Christmas Tree Skirt & 400 TC White Cotton Embroidered Tissue Box Cover`, va: { style: 'Bundle' }, bl: ['Bundle: two pieces.'] };
// Ridhi cloth napkins: assorted sets ("Mix Random" / "Random Mix" / "Assorted") and named colours, all sold as sets
const NAP_HEADS = ['Premium 100% Cotton Quality –', 'Elegant Farmhouse Style –', 'Perfect for All Occasions –', 'Durable & Easy to Maintain –', 'Thoughtful Gift & Essential Decor –'];
items.SP['RCNME-03'] = { pt: 'CLOTH_NAPKIN', asin: 'B0DZNPPBK4', t: 'Ridhi Hand Block Print Cloth Napkins, Mix Random, 18x18 Inch, Set of 8', itk: 'cloth-napkins', va: { color: 'Assorted', size: '18" x 18" (Set of 8)', material: 'Cotton', number_of_items: '8', item_shape: 'Square' },
  bl: NAP_HEADS.map(h => `${h} Soft cotton napkins for weddings, holidays and everyday dining, washable and reusable.`), d: 'Made from cotton, soft and pleasant. An eco-friendly choice for your dining table.', kw: 'cloth napkins dinner napkins reusable washable cotton farmhouse boho wedding party holiday kitchen dining' };
['RCN371-2', 'RCN371-4'].forEach((s, i) => { items.SP[s] = { pt: 'CLOTH_NAPKIN', t: `Ridhi Random Mix Hand Block Print Cloth Napkins, 18x18 Inch, Set of ${[8, 4][i]}`, itk: 'cloth-napkins', va: { color: 'Assorted', size: `18" x 18" (Set of ${[8, 4][i]})`, material: 'Cotton', number_of_items: String([8, 4][i]) }, bl: NAP_HEADS.map(h => `${h} Soft cotton napkins.`) }; });
['Sage', 'Indigo', 'Rose', 'Teal', 'Mustard'].forEach((c, i) => { items.SP[`RCNS-${i}`] = { pt: 'CLOTH_NAPKIN', t: `Ridhi ${c} Hand Block Print Cloth Napkins, 18x18 Inch, Set of 4`, itk: 'cloth-napkins', va: { color: c, size: '18" x 18" (Set of 4)', material: 'Cotton', number_of_items: '4' }, bl: NAP_HEADS.map(h => `${h} Soft cotton napkins.`) }; });
// Ridhi aprons: our titles never name the colour
for (let i = 0; i < 5; i++) items.SP[`RAPX-${i}`] = { pt: 'APRON', t: 'Ridhi Hand Block Print Cotton Kitchen Apron for Women with Front Pocket', va: { color: ['Indigo', 'Sage', 'Rose', 'Teal', 'Rust'][i], material: 'Cotton' }, bl: ['Fits Most:', 'Hand Block Printed:', 'Soft Cotton:', 'Easy Care:', 'Thoughtful Gift:'].map(h => `${h} An apron for cooking and baking, with an adjustable neck strap and long waist ties.`), kw: 'kitchen apron cooking baking chef women men gardening crafts painting adjustable cotton gift' };
// tote bags and pillow covers (the other types through the gate)
['Indigo', 'Mustard', 'Sage', 'Rose', 'Teal'].forEach((c, i) => { items.SP[`RTQ0${i}`] = { pt: 'TOTE_BAG', t: `Ridhi ${c} Hand Block Print Cotton Reusable Shoulder Tote Bag 15x16 Inch`, va: { color: c, size: '15x16 Inch' }, bl: ['Roomy Size:', 'Strong Handles:', 'Cotton Canvas:', 'Everyday Use:', 'Gift Ready:'].map(h => `${h} A roomy tote for the market, books and the gym; great for groceries and errands.`), kw: 'tote bag reusable grocery shopping beach market canvas shoulder' }; });
for (let i = 1; i <= 5; i++) items.CPC[`CPCQ0${i}`] = { pt: 'DECORATIVE_PILLOW_COVER', t: 'CPC Indigo Hand Block Print Cotton Throw Pillow Cover 18x18 Inch', va: { color: 'Indigo', size: '18x18' }, bl: ['WHAT YOU GET -', 'THE PRINT -', 'THE FABRIC -', 'EASY CARE -', 'GIFTING -'].map(h => `${h} A cotton cover for the sofa and the bedroom.`), kw: 'throw pillow cover cushion cover sofa couch bedroom living room decorative farmhouse boho' };

async function page(pt, wb, o) {
  o = o || {};
  const C = await setup({ tab: 'new', items });
  C.CPY_SEASON.today = o.today || new Date(2026, 11, 5);
  if (pt !== 'TABLECLOTH') await C.ffTemplateUpload(file(`${pt}.xlsm`, new Uint8Array(tablecloth2({ pt, brands: wb.brandName === 'CPC' ? null : ['Ridhi'] }))));
  Object.assign(C.cwWb(), Object.assign({ method: 'block', material: '100% Cotton', price: '39.99' }, wb)); C.cwSync();
  C.getCL().pt = pt; C.cwSync(); C.getCL().pt = pt;
  C.cnS().comps = o.comps || [];
  C.getCL().step = 2;
  if (o.ref) await C.cpyRefUse(o.ref);
  return C;
}
const text = g => ({ title: g.titles[g.pick].text, bullets: g.bullets.filter((b, i) => g.on[i]).map(b => b.text), hl: g.hl.text, desc: g.desc.text, kw: g.kw.text });
const show = (name, x, q) => console.log(`    ${name}\n      title (${x.title.length}): ${x.title}\n      bullets: ${x.bullets.map(b => `${b.length}`).join(', ')} · headings: ${x.bullets.map(b => b.split(/ [–:-] /)[0]).join(' | ')}\n      highlights (${x.hl.length}): ${x.hl}\n      description: ${x.desc.length} · search terms: ${bytes(x.kw)} bytes — ${x.kw}\n      ${q.ok ? 'Quality 100/100' : `Quality ${q.score}/100: ${q.miss.join(' · ')}`}`);

(async () => {
  console.log('== 1 · Ridhi Tree Skirt (99 listings + reference B0DK1YK78Z) — the rich writer, the quality gate ==');
  {
    const C = await page('TREE_SKIRT', { brandName: 'Ridhi', product: 'Tree Skirt', colours: 'Sea Green = 75', sizes: '60', pack: 'Pack of 1' }, { ref: 'B0DK1YK78Z' });
    ok('the cause: TREE_SKIRT is now one of our textiles, and the rich writer runs for any type we list or a reference is set for', C.cnTextile('TREE_SKIRT') && C.cnRich('TREE_SKIRT') && !C.cnTextile('DEHUMIDIFIER'));
    await C.cnGenerate({ ai: true });
    const g = C.cnS().gen, x = text(g);
    show('Ridhi · Tree Skirt', x, g.quality);
    ok('Quality 100/100', g.quality.ok, JSON.stringify(g.quality));
    ok('title: "… Christmas Tree Skirt 60 Inch", 60–75, no "Pack of 1", no bundle word ("Bundle", "Tissue")', /Christmas Tree Skirt 60 Inch$/.test(x.title) && x.title.length >= 60 && x.title.length <= 75 && !/pack of 1|bundle|tissue/i.test(x.title), x.title);
    ok('5 bullets (the reference\'s count), every heading the reference\'s own — "AVAILABLE IN 40, 60 & 70 INCH SIZES –" read', x.bullets.length === 5 && x.bullets.map(b => C.fyHead(b).raw).join('|') === TS_HEADS.join('|'), x.bullets.map(b => (C.fyHead(b) || { raw: '(none)' }).raw).join(' | '));
    ok('each bullet 300–450, Item Highlights 100–125 with no title word, description 800+, search terms 150–249 bytes', x.bullets.every(b => b.length >= 300 && b.length <= 450) && x.hl.length >= 100 && x.hl.length <= 125 && !C.cpyHlRepeats(x.hl, x.title).length && x.desc.length >= 800 && bytes(x.kw) >= 150 && bytes(x.kw) <= 249);
    ok('the step 2 note: "Pack of 1" left out (a single item)', C.cqNorm(C.cwWb()).notes.some(n => n.k === 'pack' && n.from === 'Pack of 1' && n.to === ''));
    // "Christmas" is part of WHAT a tree skirt is: never a season word, also out of season (July)
    const J = await page('TREE_SKIRT', { brandName: 'Ridhi', product: 'Tree Skirt', colours: 'Sea Green = 75', sizes: '60' }, { ref: 'B0DK1YK78Z', today: new Date(2026, 6, 10) });
    await J.cnGenerate({ ai: true });
    const xj = text(J.cnS().gen);
    ok('in July too: "Christmas Tree Skirt" in the title, "Christmas" never taken out (an intrinsic occasion)', /Christmas Tree Skirt/.test(xj.title) && J.cqIntrinsic('TREE_SKIRT').has('christmas') && J.cpySeasonFix('Perfect for your Christmas tree.').text === 'Perfect for your Christmas tree.', xj.title);
  }

  console.log('== 2 · Ridhi Cloth Napkins assorted (reference B0DZNPPBK4) ==');
  {
    const C = await page('CLOTH_NAPKIN', { brandName: 'Ridhi', product: 'ClothNapkin', colours: 'asorted = 308', sizes: '18x18', pack: 'Pack of 1' }, { ref: 'B0DZNPPBK4' });
    C.clDraw();
    let h = strip(C.el('clPane').innerHTML);
    ok('step 2 "did you mean": asorted → Assorted (the title says “Mix Random”), ClothNapkin → Cloth Napkins, "Pack of 1" left out — each with Undo', /Did you mean Assorted for “asorted”\? an assorted set — the title says “Mix Random” \(the reference\)/.test(h) && /Did you mean Cloth Napkins for “ClothNapkin”\?/.test(h) && /for “Pack of 1”\? a single item/.test(h) && (h.match(/Undo — keep as typed/g) || []).length === 3, (h.match(/Did you mean[^]{0,600}/) || [''])[0]);
    ok('…and "What\'s in the set?" — how many (required), different designs, colours, colours included', /What's in the set\?/.test(h) && /How many in the set fill this/.test(h) && /Different designs \/ prints/.test(h) && /Colours included/.test(h), (h.match(/What's in the set[^]{0,400}/) || [''])[0]);
    await C.cnGenerate({ ai: true });
    let x = text(C.cnS().gen);
    ok('without a set size: never a "Pack of 1" or a made-up count', !/pack of 1|set of \d/i.test(x.title + x.bullets.join(' ')), x.title);
    Object.assign(C.cwWb(), { setN: '8', setDesigns: '8', setMix: 'mixed' }); C.cwSync();
    await C.cnGenerate({ ai: true });
    const g = C.cnS().gen;
    x = text(g);
    show('Ridhi · Cloth Napkins, assorted set of 8', x, g.quality);
    ok('title exactly as ours: "Ridhi Hand Block Print Cloth Napkins, Mix Random, 18x18 Inch, Set of 8"', x.title === 'Ridhi Hand Block Print Cloth Napkins, Mix Random, 18x18 Inch, Set of 8', x.title);
    ok('5 bullets (13 Dec 2026: exactly 5 for every category, linens too), the reference\'s 5 headings ("Premium 100% Cotton Quality –" read), Quality 100/100', x.bullets.length === 5 && C.fyHead(x.bullets[0]).raw === 'Premium 100% Cotton Quality –' && x.bullets.every(b => C.fyHead(b)) && g.quality.ok, JSON.stringify(g.quality));
    ok('the set facts typed, and only those: "A set of 8 cloth napkins in assorted hand block prints, 8 different designs in mixed colours"', /A set of 8 cloth napkins in assorted hand block prints, 8 different designs in mixed colours/.test(x.bullets.join(' ')) && !/Pack of 1/i.test(x.bullets.join(' ')), x.bullets.join(' || '));
    ok('no "drapes over the edges" / "frames every place setting" for a napkin; "this cloth napkin" (never "this cloth napkins brings")', !/drapes? neatly over the edges|6 to 12 inch drop|cloth napkins (?:brings|makes)/i.test(x.bullets.join(' ') + x.desc), x.desc.slice(0, 300));
    await C.cnUse(); await click(C, { cw: 'next' });
    Object.assign(C.ffS(), { prefix: 'RCN', exempt: true, fulfil: 'FBA', parentSku: 'RCN-P' }); C.ffChanged(); await wait(10);
    const tpl = C.getFF().tpl.CLOTH_NAPKIN, rows = C.ffRows(), r = rows.find(z => !z.parent), cells = C.ffCells(r, tpl, {}, rows[0].sku);
    const cell = re => cells[tpl.cols.findIndex(c => re.test(c.name))];
    ok('the file: Colour "Assorted", Number of Items 8, Size "18x18 Inch (Set of 8)", the SKU keeps the code 308', cell(/^color\[/) === 'Assorted' && cell(/^number_of_items\[/) === '8' && cell(/^size\[/) === '18x18 Inch (Set of 8)' && r.sku === 'RCN308-1818', JSON.stringify([cell(/^color\[/), cell(/^number_of_items\[/), cell(/^size\[/), r.sku]));
    let chk = C.ffCheck();
    ok('Check rows: no colour error (the title says the mix phrase), no set error', !chk.errs.some(e => /colour|assorted|set size/i.test(e.msg)), chk.errs.filter(e => /colour|assorted/i.test(e.msg)).map(e => e.msg).join(' | '));
    C.cwWb().setN = ''; C.cwSync(); C.ffChanged(); await wait(10);
    chk = C.ffCheck();
    ok('…the set size taken away: an error "Assorted: type how many are in the set"', chk.errs.some(e => /^Assorted: type how many are in the set/.test(e.msg)), chk.errs.map(e => e.msg).slice(0, 5).join(' | '));
    // sizes typed with their set: each row its own set
    const S = await page('CLOTH_NAPKIN', { brandName: 'Ridhi', product: 'Cloth Napkins', colours: 'Sage = 410', sizes: '18 × 18 Set of 4\n20x20 Set of 6' }, { ref: 'B0DZNPPBK4' });
    S.clDraw();
    ok('sizes typed with their set ("18 × 18 Set of 4", "20x20 Set of 6"): read apart, our size style (18x18)', /Set sizes read from the sizes: 18x18 → Set of 4 · 20x20 → Set of 6/.test(strip(S.el('clPane').innerHTML)) && S.ffS().sizes === '18x18\n20x20', S.ffS().sizes);
    await S.cnGenerate({ ai: true }); await S.cnUse(); await click(S, { cw: 'next' });
    Object.assign(S.ffS(), { prefix: 'RCN', exempt: true, fulfil: 'FBA', parentSku: 'RCN-P' }); S.ffChanged(); await wait(10);
    const ts = S.ffRows().filter(z => !z.parent).map(z => S.ffContent(z).title);
    ok('…each row\'s title its own set: "Set of 4" / "Set of 6"; a named colour in the colour\'s place', /Set of 4$/.test(ts[0]) && /Set of 6$/.test(ts[1]) && ts.every(t => /Cloth Napkins, Sage, /.test(t)), ts.join(' | '));
  }

  console.log('== 3 · every type through the gate; a type whose titles show no colour gets none ==');
  {
    const cases = [
      ['TABLECLOTH', { brandName: 'CPC', product: 'Tablecloth', colours: 'Amalfi Blue = 512', sizes: '90 Round', print: 'Hand Block Print' }],
      ['TOTE_BAG', { brandName: 'Ridhi', product: 'Tote Bag', colours: 'Indigo = 305', sizes: '15x16', print: 'Hand Block Print' }],
      ['DECORATIVE_PILLOW_COVER', { brandName: 'CPC', product: 'Pillow Cover', colours: 'Indigo = 305', sizes: '18x18', print: 'Hand Block Print' }],
      ['APRON', { brandName: 'Ridhi', product: 'Apron', colours: 'Indigo = 305', sizes: '28x32', print: 'Hand Block Print' }],
    ];
    for (const [pt, wb] of cases) {
      const C = await page(pt, wb);
      await C.cnGenerate({ ai: true });
      const g = C.cnS().gen, x = text(g);
      show(`${wb.brandName} · ${pt}`, x, g.quality);
      ok(`${pt}: Quality 100/100`, g.quality.ok, JSON.stringify(g.quality));
      if (pt === 'APRON') {
        ok('APRON: our apron titles never name the colour → no "Indigo" in the title', !/Indigo/.test(x.title) && !C.cqColourShows('APRON').show, x.title);
        await C.cnUse(); await click(C, { cw: 'next' });
        Object.assign(C.ffS(), { prefix: 'RAP', exempt: true, fulfil: 'FBA', parentSku: 'RAP-P' }); C.ffChanged(); await wait(10);
        ok('…and Check rows asks none', !C.ffCheck().errs.some(e => /does not name|another colour/.test(e.msg)));
      }
      if (pt === 'TABLECLOTH') ok('TABLECLOTH: the named colour in its place ("CPC Amalfi Blue …")', /^CPC Amalfi Blue /.test(x.title), x.title);
    }
  }

  console.log('== 4 · a competitor\'s "Pack of 24" is only a suggestion; a heading not read says why ==');
  {
    const comp = { asin: 'B0COMPNAP1', brand: 'Other', title: 'Cloth Napkins Pack of 24 Cotton', bullets: ['SOFT - cotton napkins.'], desc: '', attrs: {} };
    const C = await page('CLOTH_NAPKIN', { brandName: 'Ridhi', product: 'Cloth Napkins', colours: 'Sage = 410', sizes: '18x18' }, { comps: [comp, Object.assign({}, comp, { asin: 'B0COMPNAP2' })] });
    C.clDraw();
    ok('"From competitors: Pack of 24" offered, never put in: no set size, no "24" anywhere', /From competitors: Pack of 24/.test(strip(C.el('clPane').innerHTML)) && C.cqSetN() === 0);
    await C.cnGenerate({ ai: true });
    ok('…the title says no "24"', !/24/.test(text(C.cnS().gen).title), text(C.cnS().gen).title);
    ok('a heading not read says why: "Made from soft cotton and printed by hand in India for you all year round – …" → "14 words before "–" (a heading has at most 9)"', /^14 words before "–" \(a heading has at most 9\)/.test(C.fyHeadWhy('Made from soft cotton and printed by hand in India for you all year – lovely.')), C.fyHeadWhy('Made from soft cotton and printed by hand in India for you all year – lovely.'));
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
