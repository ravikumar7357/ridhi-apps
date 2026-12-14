/* Create Listing — every category fully automatic (5 Dec 2026): category-profile.js, listing-copy.js, family-format.js, flat-file.js.
 *   1 HEADINGS: the majority vote, never "(no heading)" where our listings have a heading at that position (the most used there, then the
 *     most recent listing's); headings with "&", "–", "--", a number first, product / occasion words are read; a Reference ASIN: its own.
 *   2 TITLES 60–75 for every product type, options and rows, with true words (material, print, our titles' words of the category).
 *   3 THE SIZE IN A SKU learned from our SKUs of the type; default: the two biggest numbers, smaller first, the dot dropped.
 *   4 CATEGORY PROFILE: the template (required / asked columns, valid values, Browse Data) + our listings (cache + a few read from Amazon):
 *     every learnable column filled with its source, only weight / package per size and price left; the browse node asked once.
 *   node tests/create-category-test.js */
const { setup } = require('./stock-import-test.js');
const { tablecloth2 } = require('./tablecloth2-fixture.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const file = (name, b) => ({ name, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) });
const wait = ms => new Promise(r => setTimeout(r, ms));
const click = (C, d) => C.cwClick({ dataset: d, disabled: false });
const SHOW = !!process.env.CATEGORY_SHOW;

/* ----- templates: Amazon's TABLECLOTH structure, relabelled per type with its own Item Type Keyword list and Browse Data ----- */
const MK = '[marketplace_id=ATVPDKIKX0DER]';
const ITK = `item_type_keyword${MK}#1.value`, SIZE = `size${MK}[language_tag=en_US]#1.value`;
const LWH = k => `item_length_width_height${MK}#1.${k}`;
const TPL = {
  TABLECLOTH: null,                                              // setup() uploads both accounts' TABLECLOTH templates
  CLOTH_NAPKIN: { itk: 'Home & Kitchen > Kitchen & Dining > Kitchen & Table Linens > Cloth Napkins (cloth-napkins)', browse: [['cloth-napkins', 'Home & Kitchen > Kitchen & Dining > Kitchen & Table Linens > Cloth Napkins']] },
  DECORATIVE_PILLOW_COVER: { itk: 'Home & Kitchen > Bedding > Decorative Pillows, Inserts & Covers > Throw Pillow Covers (throw-pillow-covers)', browse: [['throw-pillow-covers', 'Home & Kitchen > Bedding > Decorative Pillows, Inserts & Covers > Throw Pillow Covers']] },
  TOTE_BAG: { itk: 'Clothing, Shoes & Jewelry > Women > Handbags & Wallets > Totes (tote-handbags)', browse: [['tote-handbags', 'Clothing, Shoes & Jewelry > Women > Handbags & Wallets > Totes']],
    addCols: [['', 'Size Display Name', `size_info${MK}#1.display_name[language_tag=en_US]#1.value`, '', 'Conditionally Required'], ['', 'Height base to top', LWH('height.value'), ''], ['', 'Height Unit', LWH('height.unit'), ''],
      ['', 'Length longer horizontal edge', LWH('length.value'), ''], ['', 'Length Unit', LWH('length.unit'), ''], ['', 'Width shorter horizontal edge', LWH('width.value'), ''], ['', 'Width Unit', LWH('width.unit'), '']],
    valid: { [SIZE]: ['Large', 'Medium', 'One Size', 'Small', 'X-Large'], [LWH('height.unit')]: ['Inches'], [LWH('length.unit')]: ['Inches'], [LWH('width.unit')]: ['Inches'] } },
  TABLE_RUNNER: { itk: ['Home & Kitchen > Kitchen & Dining > Kitchen & Table Linens > Table Runners (table-runners)', 'Home & Kitchen > Kitchen & Dining > Kitchen & Table Linens > Tablecloths (tablecloths)'],
    browse: [['tablecloths', 'Home & Kitchen > Kitchen & Dining > Kitchen & Table Linens > Tablecloths'], ['table-runners', 'Home & Kitchen > Kitchen & Dining > Kitchen & Table Linens > Table Runners']] },
};
const tplOf = (pt, brands) => { const t = TPL[pt]; return new Uint8Array(tablecloth2({ pt, brands, browse: t.browse, addCols: t.addCols, valid: Object.assign({ [ITK]: [].concat(t.itk) }, t.valid || {}) })); };

/* ----- our listings (the listing cache) and what Amazon has for them (the read: ?lfix=get) ----- */
const items = { SP: {}, CPC: {} };
const add = (acct, pt, sku, x) => { items[acct][sku] = Object.assign({ pt, psku: sku.replace(/\d+$/, 'P') }, x); };
for (let i = 1; i <= 6; i++) add('CPC', 'TABLECLOTH', `CPCK0${i}`, { t: `CPC Sage Hand Block Print Rectangle Tablecloth 60x9${i} Inch`, itk: 'tablecloths', va: { color: 'Sage', size: `60x9${i}`, style: 'Country', pattern: 'Floral', material: 'Cotton', number_of_items: '1' }, bl: ['SIZE - x.'] });
for (let i = 1; i <= 5; i++) add('CPC', 'CLOTH_NAPKIN', `CPCN0${i}`, { t: `CPC Sage Hand Block Print Cotton Cloth Napkins 20x20 Inch Set of 4`, itk: 'cloth-napkins', va: { color: 'Sage', size: '20x20', style: 'Country', pattern: 'Floral', material: 'Cotton', number_of_items: '4', unit_count: '4' }, bl: ['SET OF 4 - x.'] });
for (let i = 1; i <= 5; i++) add('CPC', 'DECORATIVE_PILLOW_COVER', `CPCW0${i}`, { t: `CPC Indigo Hand Block Print Cotton Throw Pillow Cover 18x18 Inch Set of 2`, itk: 'throw-pillow-covers', va: { color: 'Indigo', size: '18x18', style: 'Rustic', pattern: 'Floral', material: 'Cotton', number_of_items: '2' }, bl: ['WHAT YOU GET - x.'] });
const TOTE_HEADS = [['Durability:', 'Great Value Multipurpose Tote Bags Set :', '100% Cotton Canvas:', 'USES: -', 'Outside Pocket:']];
['Indigo', 'Mustard', 'Sage', 'Rose', 'Teal'].forEach((c, i) => add('SP', 'TOTE_BAG', `RTT0${i + 1}`, { t: `Ridhi ${c} Hand Block Print Cotton Reusable Shoulder Tote Bag 15x16 Inch`, itk: 'tote-handbags', va: { color: c, size: '15"W x 16"H', style: 'Cottage', pattern: 'Floral', material: 'cotton' },
  bl: TOTE_HEADS[0].map(h => `${h} A roomy tote for the market, books and the gym; reusable and light.`), d: 'A roomy everyday tote.' }));
// what Amazon holds beyond the cache (read once, saved for the team): care, shipping template, tax code, department …
const AMZ = { TABLECLOTH: { care_instructions: 'Machine Wash' }, CLOTH_NAPKIN: { care_instructions: 'Machine Wash' }, DECORATIVE_PILLOW_COVER: { care_instructions: 'Machine Wash' }, TOTE_BAG: { care_instructions: 'Machine Wash' } };
const one = v => [{ value: v, language_tag: 'en_US', marketplace_id: 'ATVPDKIKX0DER' }];
const asked = [];
const ba = q => {
  if (q.lfix !== 'get') return {};
  asked.push(q.sku);
  const m = items.SP[q.sku] || items.CPC[q.sku];
  if (!m) return { ok: false, status: 404 };
  const a = AMZ[m.pt] || {};
  return { ok: true, productType: m.pt, attributes: Object.assign({ item_name: one(m.t), color: one(m.va.color), item_type_keyword: one(m.itk), merchant_shipping_group: one('India template'), product_tax_code: one('A_GEN_TAX'),
    closure: [{ type: one('Zipper'), marketplace_id: 'ATVPDKIKX0DER' }], item_package_weight: [{ value: 1.2, unit: 'pounds' }] }, Object.fromEntries(Object.entries(a).map(([k, v]) => [k, one(v)]))) };
};
const TYPES = {
  TABLECLOTH: { brand: 'CPC', product: 'Tablecloth', colours: 'Amalfi Blue = 512', sizes: '90x60', prefix: 'CPC' },
  CLOTH_NAPKIN: { brand: 'CPC', product: 'Cloth Napkins', colours: 'Sage = 410', sizes: '20x20', prefix: 'CPCN' },
  DECORATIVE_PILLOW_COVER: { brand: 'CPC', product: 'Pillow Cover', colours: 'Indigo = 305', sizes: '18x18', prefix: 'CPCW' },
  TOTE_BAG: { brand: 'Ridhi', product: 'Tote Bag', colours: 'Indigo = 305', sizes: '15x16', prefix: 'RCTB' },
};
async function page(pt, o) {
  o = o || {};
  const T = TYPES[pt] || o.T;
  const C = await setup({ tab: 'new', items, ba });
  if (TPL[pt]) await C.ffTemplateUpload(file(`${pt}.xlsm`, tplOf(pt, T.brand === 'CPC' ? null : ['Ridhi'])));
  Object.assign(C.cwWb(), { method: 'block', brandName: T.brand, product: T.product, material: '100% Cotton', colours: T.colours, sizes: T.sizes, price: '29.99', print: 'Hand Block Print', pack: o.pack || '' }); C.cwSync();
  C.getCL().pt = pt; C.cwSync(); C.getCL().pt = pt;
  C.cnS().comps = [];
  C.getCL().step = 1;
  return C;
}
async function step3(C, pt) {
  C.getCL().step = 2;
  await C.cnGenerate({ ai: true }); await C.cnUse();
  await click(C, { cw: 'next' });
  Object.assign(C.ffS(), { prefix: TYPES[pt].prefix, exempt: true, fulfil: 'FBA', parentSku: TYPES[pt].prefix + '-P' }); C.ffChanged(); await wait(10);
}
const rowOf = (C, label) => C.cpfRows().find(r => r.label === label) || {};
const REPORT = [];

(async () => {
  console.log('== 4 · the category profile: TABLECLOTH, CLOTH_NAPKIN, TOTE_BAG, DECORATIVE_PILLOW_COVER ==');
  for (const pt of ['TABLECLOTH', 'CLOTH_NAPKIN', 'TOTE_BAG', 'DECORATIVE_PILLOW_COVER']) {
    const C = await page(pt), T = TYPES[pt];
    // (12 Dec 2026) the brand follows the template from the start: a CPC template's profile is read by itself at once — let it end first
    for (let i = 0; i < 400 && C.getCPF().busy; i++) await wait(5);
    asked.length = 0;
    await C.cpfRefresh(T.brand, pt);
    const P = C.cpfProfile(T.brand, pt);
    ok(`${pt}: learned from our ${P.n} listings (cache) and ${P.read} read from Amazon (read-only, ?lfix=get)`, P.n >= 5 && P.read >= 4 && asked.length === Math.min(6, P.n), JSON.stringify({ n: P.n, read: P.read, asked }));
    const rows = C.cpfRows();
    if (SHOW) rows.forEach(r => console.log(`      ${r.label} = ${r.v || '—'} ← ${r.src}`));
    REPORT.push([pt, T.brand, rows, C.cpfAsked(rows)]);
    const itk = rowOf(C, 'Item Type Keyword');
    ok(`${pt}: the browse node (Item Type Keyword) from our listings — "${itk.v}"`, itk.kind === 'listings' && /\((?:tablecloths|cloth-napkins|tote-handbags|throw-pillow-covers)\)$/.test(itk.v) && /^from \d+ of \d+ /.test(itk.src), JSON.stringify(itk));
    ok(`${pt}: Style and Pattern from our listings ("from N of M …"), Care Instructions from the listings read from Amazon`, rowOf(C, 'Style').kind === 'listings' && rowOf(C, 'Pattern').v === 'Floral' && rowOf(C, 'Care Instructions').v === 'Machine Wash' && / read from Amazon$/.test(rowOf(C, 'Care Instructions').src),
      JSON.stringify([rowOf(C, 'Style'), rowOf(C, 'Pattern'), rowOf(C, 'Care Instructions')]));
    C.clDraw();
    const h = strip(C.el('clPane').innerHTML);
    ok(`${pt}: Step 1 shows "Category profile" — field, value, source; Refresh from our listings`, /Category profile · /.test(h) && /Field Value Source/.test(h) && /Refresh from our listings/.test(h) && /Item Type Keyword/.test(h), (h.match(/Category profile[^]{0,400}/) || [''])[0]);
    await step3(C, pt);
    const rws = C.ffRows(), tpl = C.getFF().tpl[pt], F = C.ffFillCols(tpl, rws), need = C.ffYouNeed(rws, F);
    ok(`${pt}: Step 3 asks ONLY what can't be learned — the weight / package per size (${need.join(', ')})`, need.length && need.every(x => /Item Weight|Package|Price/.test(x)), need.join(' | '));
    const kid = rws.find(r => !r.parent), cells = C.ffCells(kid, tpl, {}, rws[0].sku), cell = code => cells[tpl.cols.findIndex(c => c.name === code)];
    ok(`${pt}: the file's cells — Item Type Keyword, Style, Care, Shipping Template exactly as the template lists them`, /\(.+\)$/.test(cell(ITK)) && tpl.cols.filter(c => /^merchant_shipping_group\[marketplace_id=ATVPDKIKX0DER\]/.test(c.name)).every(c => cells[tpl.cols.indexOf(c)] === 'India template'),
      JSON.stringify([cell(ITK)]));
    const fa = strip(C.ffFillAllHtml(tpl, rws));
    ok(`${pt}: "Filled automatically" says where each comes from ("from 6 of 6 … listings")`, /Filled automatically/.test(fa) && / from \d+ of \d+ [A-Za-z]+ [a-z ]+ listings/.test(fa), fa.slice(0, 600));
    const chk = C.ffCheck();
    ok(`${pt}: Check rows — no error but the weight / package per size`, chk.errs.every(e => /weight|package|Item Package|Item Weight/i.test(e.col + e.msg)), chk.errs.filter(e => !/weight|package/i.test(e.col + e.msg)).map(e => e.col.replace(/\[.*?\]/g, '') + ': ' + e.msg).join(' | '));
  }
  {
    // a value our listings hold that the template's list does not: never written
    const C = await page('CLOTH_NAPKIN', { pack: 'Pack of 6' });
    await C.cpfRefresh('CPC', 'CLOTH_NAPKIN');
    const tpl = C.getFF().tpl.CLOTH_NAPKIN, noi = tpl.cols.find(c => /^number_of_items\[/.test(c.name));
    ok('the pack typed in step 2 beats our listings\' Number of Items ("Pack of 6" → 6, not our napkins\' 4)', !noi || C.cpfFor(noi).v === '6', noi && JSON.stringify(C.cpfFor(noi)));
    ok('our values are written only as the template lists them: a style it does not list is left out', C.cpfFor({ name: `style${MK}[language_tag=en_US]#1.value`, valid: ['Modern'] }) === null);
  }

  console.log('== 4b · the browse node asked once: a type with no listing of ours (Ridhi TABLE_RUNNER) ==');
  {
    const C = await page('TABLE_RUNNER', { T: { brand: 'Ridhi', product: 'Table Runner', colours: 'Sage = 410', sizes: '13x72' } });
    const B = C.cpfBrowse();
    ok('no listing of ours: the template\'s Browse Data entry closest to the product type, to confirm — "… > Table Runners (table-runners)"', B && B.ask && /Table Runners \(table-runners\)$/.test(B.v), JSON.stringify(B && { v: B.v, src: B.src }));
    C.clDraw();
    ok('Step 1: "Use it for the team" beside the suggestion', /data-cpf="browse"/.test(C.el('clPane').innerHTML));
    await C.cpfUseBrowse();
    const r = rowOf(C, 'Item Type Keyword');
    ok('…used once: set for the team, filled from now on', r.kind === 'listings' && /^set for the team/.test(r.src) && /\(table-runners\)$/.test(r.v), JSON.stringify(r));
  }

  console.log('== 1 · headings: 5/5, positions 4–5 from where our listings have them ==');
  {
    const H = n => `${n} A roomy tote for the market, books and the gym; reusable and light.`;
    const its = { SP: {}, CPC: {} };
    const mk = (sku, heads, at) => { its.SP[sku] = { pt: 'TOTE_BAG', t: `Ridhi Indigo Hand Block Print Cotton Tote Bag 15x16 Inch`, va: { color: 'Indigo' }, bl: heads.map(h => (h ? H(h) : 'A roomy tote for the market, books and the gym; reusable and light.')), upd: at }; };
    // 3 listings: headings at 1–3 only; 2: all five; 1: another 4th heading (newer)
    ['A1', 'A2', 'A3'].forEach((s, i) => mk(`RTH-${s}`, ['Premium Cotton Block Print Fabric –', 'Secure Zipper Closure for Safety –', 'Convenient Outer & Inner Pockets –', '', ''], 100 + i));
    ['B1', 'B2'].forEach((s, i) => mk(`RTH-${s}`, ['Premium Cotton Block Print Fabric –', 'Secure Zipper Closure for Safety –', 'Convenient Outer & Inner Pockets –', 'Spacious & Multi-Purpose Tote Bag –', 'Ideal for Birthdays & Special Occasions –'], 200 + i));
    mk('RTH-C1', ['Premium Cotton Block Print Fabric –', 'Secure Zipper Closure for Safety –', 'Convenient Outer & Inner Pockets –', 'CONVENIENT AND PORTABLE--', 'Ideal for Birthdays & Special Occasions –'], 300);
    its.SP['RTH-C1'].asin = 'B0REFTOTE9';
    const C = await setup({ tab: 'new', items: its });
    Object.assign(C.cwWb(), { method: 'block', brandName: 'Ridhi', product: 'Tote Bag' }); C.cwSync(); C.getCL().pt = 'TOTE_BAG';
    const L = C.cpyHsLearn('Ridhi', 'TOTE_BAG');
    ok('headings read: "Spacious & Multi-Purpose Tote Bag –", "Ideal for Birthdays & Special Occasions –", "CONVENIENT AND PORTABLE--", "100% Cotton Canvas:", "Great Value Multipurpose Tote Bags Set :"',
      C.fyHead(H('Spacious & Multi-Purpose Tote Bag –')).raw === 'Spacious & Multi-Purpose Tote Bag –' && C.fyHead(H('Ideal for Birthdays & Special Occasions –')).raw === 'Ideal for Birthdays & Special Occasions –'
      && C.fyHead('CONVENIENT AND PORTABLE-- Our 10 pc grocery tote bags.').raw === 'CONVENIENT AND PORTABLE--' && C.fyHead('100% Cotton Canvas: Experience the charm.').raw === '100% Cotton Canvas:'
      && C.fyHead('Great Value Multipurpose Tote Bags Set :This Great Canvas Tote Bags.').raw === 'Great Value Multipurpose Tote Bags Set :' && C.fyHead('This tote is made from soft cotton for daily use: it folds flat.') === null);
    console.log(`    learned: ${L.heads.join(' | ')}`);
    ok('5 of 5: the majority (3 listings, gaps at 4–5) filled from where ours have them — "Spacious & Multi-Purpose Tote Bag –" (2 of 6), "Ideal for Birthdays & Special Occasions –" (3 of 6)', L.heads.length === 5 && L.heads.every(Boolean)
      && L.heads[3] === 'Spacious & Multi-Purpose Tote Bag –' && L.heads[4] === 'Ideal for Birthdays & Special Occasions –' && L.pos[3].n === 2 && L.pos[3].of === 6 && L.pos[4].n === 3, JSON.stringify(L.pos));
    C.getCL().step = 2; C.clDraw();
    const h = strip(C.el('clPane').innerHTML);
    ok('the style card: each position\'s heading and "used by N of M"; never "(no heading)"', /Spacious & Multi-Purpose Tote Bag – used by 2 of 6/.test(h) && /Premium Cotton Block Print Fabric – used by 6 of 6/.test(h) && !/\(no heading\)/.test(h), (h.match(/Heading style[^]{0,700}/) || [''])[0]);
    // a Reference ASIN: its own headings, exactly
    await C.cpyRefUse('B0REFTOTE9');
    const fm = C.cpyFmtFor({ pt: 'TOTE_BAG' });
    ok('a Reference ASIN uses ITS headings exactly (5)', fm.from === 'ref' && fm.heads.join('|') === its.SP['RTH-C1'].bl.map(b => C.fyHead(b).raw).join('|'), JSON.stringify({ from: fm.from, heads: fm.heads, ref: C.getCL().ref && { err: C.getCL().ref.err, asin: C.getCL().ref.asin } }));
  }

  console.log('== 2 · titles 60–75 for every product type (options and rows) ==');
  {
    const C = await page('TOTE_BAG');
    Object.assign(C.cwWb(), { material: '', colours: 'Teal = 410\nRed = 211', sizes: '15x16\n16x16' }); C.cwSync();
    await step3(C, 'TOTE_BAG');
    const g = C.cnS().gen;
    ok('every tote title option 60–75', g.titles.length && g.titles.every(t => t.text.length >= 60 && t.text.length <= 75), g.titles.map(t => `${t.text} [${t.text.length}]`).join(' | '));
    const rws = C.ffRows().filter(r => !r.parent), ts = rws.map(r => C.ffContent(r).title);
    console.log(`    rows: ${ts.map(t => `${t} [${t.length}]`).join(' | ')}`);
    ok('every row\'s title 60–75, its own colour and size only, our tote words ("Reusable", "Shoulder" …), no season', ts.every((t, i) => t.length >= 60 && t.length <= 75 && t.includes(rws[i].colour) && !t.includes(rws[i].colour === 'Teal' ? 'Red' : 'Teal') && /Reusable|Shoulder/.test(t) && !/Christmas|Easter|Summer/.test(t)), ts.join(' | '));
    ok('Check rows: no "under 60" warning', !C.ffCheck().warns.some(w => /under 60/.test(w.msg)));
  }

  console.log('== 3 · the size in a SKU ==');
  {
    const its = { SP: {}, CPC: {} };
    its.SP['RPM-12-1318'] = { pt: 'PLACEMAT', t: 'Ridhi Sage Placemats 13.5x18.5 Inch', va: { color: 'Sage', size: '13.5x18.5 Inch (Set of 4)' } };
    its.SP['RPM-14-1318'] = { pt: 'PLACEMAT', t: 'Ridhi Rose Placemats 13.5x18.5 Inch', va: { color: 'Rose', size: '13.5x18.5 Inch (Set of 4)' } };
    its.SP['RPM-15-1419'] = { pt: 'PLACEMAT', t: 'Ridhi Teal Placemats 14x19 Inch', va: { color: 'Teal', size: '14.5x19.5 Inch' } };
    const C = await setup({ tab: 'new', items: its });
    C.getCL().pt = 'TOTE_BAG';
    const old = 'RCTB-507-65165175', now = C.ffAutoSku('RCTB', { colour: 'Indigo', code: '507' }, '16.5x17.5x6.5');
    console.log(`    16.5x17.5x6.5: ${old} → ${now}`);
    ok('no tote SKU of ours writes a size: the default — the two biggest, smaller first, the dot dropped (RCTB507-165175)', now === 'RCTB507-165175' && C.ffAutoSku('RCTB', { colour: 'Indigo', code: '507' }, '16.5x17.5') === 'RCTB507-165175' && C.ffSizeRule('TOTE_BAG').of === 0);
    ok('whole sizes as before: 15x16 → 1516, 90x60 → 6090', C.ffAutoSku('RCTB', { colour: 'Indigo', code: '507' }, '15x16') === 'RCTB507-1516' && C.ffAutoSku('RTC', { colour: 'Rose', code: '211' }, '90x60') === 'RTC211-6090');
    C.getCL().pt = 'PLACEMAT';
    const R = C.ffSizeRule('PLACEMAT');
    ok('our placemat SKUs write 13.5x18.5 as 1318: learned (whole numbers) — a new 16.5x17.5 → 1617', R.dec === 'whole' && R.of === 3 && C.ffAutoSku('RPM', { colour: 'Indigo', code: '305' }, '16.5x17.5') === 'RPM305-1617', JSON.stringify(R));
  }

  if (process.env.CATEGORY_REPORT) REPORT.forEach(([pt, brand, rows, ask]) => { console.log(`\n### ${brand} · ${pt}`); rows.forEach(r => console.log(`| ${r.label} | ${r.v || '—'} | ${r.src} |`)); console.log(`Still asked: ${ask.join(', ')}`); });
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
