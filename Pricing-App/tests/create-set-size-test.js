/* Create Listing — A SET IS ITS OWN SIZE (14 Dec 2026): "Set of 2" and "Set of 4" are two sizes everywhere a size is compared; 60x90 = 90x60
 * stays one size. colour-blocks.js bkZKey / bkZSame / bkFamHit, create-quality.js cqNorm (a line keeps its set when the set tells two sizes
 * apart), flat-file.js ffItem / ffRows (each row its size, its line, its set's count), family-parent.js fpKids / fpVote, row-text.js rxSold.
 *   0 the key: "Set of 2" ≠ "Set of 4", 60x90 = 90x60, a count known on one side only is one size, a title's set ("with Set of 4 Napkins" is not)
 *   1 step 2: "Set of 2" + "Set of 4" are two lines; 20x20 Set of 4 + 20x20 Set of 6 too; 18x18 Set of 6 alone as before
 *   2 THE BUG: the family has Ivory Set of 2 → a new Ivory Set of 4 is made (never "already in the family"); Ivory Set of 2 is skipped
 *   3 same size, different set: napkins 20x20 (Set of 4) in the family → 20x20 Set of 6 made, 20x20 Set of 4 skipped
 *   4 60x90 = 90x60 still skipped; 5 blocks (chips, the same pair in two blocks); 6 CPC; 7 the clash; 8 the family's measurements by set;
 *   9 the sizes we sell in the text, the row's own set in its text; 10 the sticky "Fill for all rows" folds; nothing sent to Amazon.
 *   node tests/create-set-size-test.js */
const { setup } = require('./stock-import-test.js');
const { tablecloth2 } = require('./tablecloth2-fixture.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 1200) : '')); } };
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/\s+/g, ' ').trim();
const wait = ms => new Promise(r => setTimeout(r, ms));
const file = (name, b) => ({ name, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) });
const MK = '[marketplace_id=ATVPDKIKX0DER]', ITK = `item_type_keyword${MK}#1.value`;
const ITKS = { CANDLE: 'Home & Kitchen > Home Décor Products > Candles & Holders > Candles (candles)', TABLE_NAPKIN: 'Home & Kitchen > Kitchen & Dining > Kitchen & Table Linens > Cloth Napkins (cloth-napkins)' };
const tplOf = (pt, brands) => new Uint8Array(tablecloth2({ pt, brands: brands || ['Ridhi'], valid: { [ITK]: [ITKS[pt]] } }));

/* ----- our listing cache ----- */
const kid = (psku, colour, size, x) => {
  x = x || {};
  const pt = x.pt || 'TABLECLOTH', word = { TABLECLOTH: 'Tablecloth', CANDLE: 'Scented Candle', TABLE_NAPKIN: 'Cotton Napkins' }[pt];
  const va = { color: colour, material: 'Cotton' };
  if (size) va.size = size;
  return { psku, theme: 'COLOR/SIZE', as: 'BUYABLE,DISCOVERABLE', fba: 5, pt, va, d: `A ${word.toLowerCase()} made by hand in India. `.repeat(8),
    bl: x.bl || ['SIZE: fits well.', 'MATERIAL: soft cotton.', 'HAND MADE: by artisans.', 'EASY CARE: wipe clean.', 'GIFT READY: boxed.'],
    t: x.title || `${x.brand || 'Ridhi'} ${colour} Hand Made ${word} ${size}${/inch|oz|set/i.test(size) ? '' : ' Inch'}`, hl: ['Soft, Hand Made, Easy Care'], kw: 'handmade gift' };
};
const par = (pt, t) => ({ lvl: 'parent', theme: 'COLOR/SIZE', pt, t, bl: [] });
const CBL = ['SET OF 2: two scented candles in one box.', 'WAX: soy wax that burns clean.', 'HAND POURED: by artisans.', 'EASY CARE: trim the wick.', 'GIFT READY: a Set of 2 in a gift box.'];
const SP = {
  // candles sold as sets: the size IS the set
  'RCDS-600-P': par('CANDLE', 'Ridhi Scented Candle Set'),
  'RCDS-600-S2': kid('RCDS-600-P', 'Ivory', 'Set of 2', { pt: 'CANDLE', bl: CBL, title: 'Ridhi Ivory Hand Made Scented Candle Set of 2' }),
  'RCDS-601-S2': kid('RCDS-600-P', 'Amber', 'Set of 2', { pt: 'CANDLE', bl: CBL }),
  'RCDS-603-S2': kid('RCDS-600-P', 'Teal', 'Set of 2', { pt: 'CANDLE', bl: CBL }),
  'RCDS-602-S4': kid('RCDS-600-P', 'Amber', 'Set of 4', { pt: 'CANDLE', bl: CBL }),
  // napkins: the size 20x20, the set in the title only
  'RNP-700-P': par('TABLE_NAPKIN', 'Ridhi Napkins'),
  'RNP-700-2020S4': kid('RNP-700-P', 'Indigo', '20x20', { pt: 'TABLE_NAPKIN', title: 'Ridhi Indigo Hand Made Cotton Napkins 20x20 Inch Set of 4' }),
  // a tablecloth family: 60x90 = 90x60
  'RTC-148-P': par('TABLECLOTH', 'Ridhi Marigold Tablecloth'), 'RTC-148-6090': kid('RTC-148-P', 'Marigold', '60x90'),
};
const CPC = {
  'CPCCD-P': par('CANDLE', 'CPC Candle Set'), 'CPCCD-300-S2': kid('CPCCD-P', 'Sage', 'Set of 2', { pt: 'CANDLE', brand: 'CPC', bl: CBL }),
  // the other brand holds RCDS-102-S4 (the old form): RCDS102-S4 is the same SKU
  'RCDS-102-S4': { asin: 'B0CPCCLASH4', pt: 'CANDLE', t: 'CPC Clash Candle Set of 4', bl: [] },
};
const ITEMS = { SP, CPC };
// Amazon's attributes of the candle children (?lfix=get, read only): the package weight by set
const LB = { unit: 'pounds' };
const ATTRS = Object.fromEntries(Object.entries(SP).filter(([sku, m]) => m.psku === 'RCDS-600-P').map(([sku, m]) => [sku, {
  item_name: [{ value: m.t }], color: [{ value: m.va.color }], size: [{ value: m.va.size }], child_parent_sku_relationship: [{ child_relationship_type: 'variation', parent_sku: 'RCDS-600-P' }],
  variation_theme: [{ name: 'COLOR/SIZE' }], item_package_weight: [{ value: /4$/.test(sku) ? 4 : 2, ...LB }] }]));
const asked = [], posts = [];
const ba = async q => { asked.push(JSON.parse(JSON.stringify(q))); if (q.lfix === 'get' && ATTRS[q.sku]) return { ok: true, productType: 'CANDLE', attributes: JSON.parse(JSON.stringify(ATTRS[q.sku])) }; return {}; };
async function open(src, o) {
  o = o || {};
  const C = await setup({ tab: o.tab || 'clone', items: ITEMS, ba, post: async (...a) => { posts.push(a); return { ok: false }; } });
  if (o.pt && o.pt !== 'TABLECLOTH') await C.ffTemplateUpload(file(`${o.pt}.xlsm`, tplOf(o.pt, o.brands)));
  const CL = C.getCL();
  if (src) { CL.step = 2; CL.src = src; await C.clClone(src); await wait(20); }
  Object.assign(C.cwWb(), Object.assign({ material: '100% Cotton', price: '19.99', method: 'block', print: 'Hand Block Print' }, o.wb || {}));
  C.cwSync();
  Object.assign(C.ffS(), { exempt: true, fulfil: 'FBA' });
  C.getFF().memo.k = '';
  return { C, CL };
}
const kidsOf = C => (C.getFF().memo.k = '', C.ffRows().filter(r => !r.parent && !r.imp));
const skus = C => kidsOf(C).map(r => r.sku);
const rowsOf = C => kidsOf(C).map(r => `${r.colour}|${C.ffItemText(r.zt)}|${r.sku}`);
const skipped = C => C.bkSkipped().map(x => `${x.c.colour}|${x.z}→${x.m.sku}`);
const step2 = (C, wb) => { Object.assign(C.cwWb(), wb); C.cwSync(); C.getFF().memo.k = ''; };

(async () => {
  console.log('== 0 · the key of a size: its size + its set\'s count ==');
  {
    const { C } = await open('');
    const K = z => C.bkZKey(z);
    ok('"Set of 2" ≠ "Set of 4" (#2, #4); "Pack of 2" = "Set of 2" = "2 Pack"', K('Set of 2') === '#2' && K('Set of 4') === '#4' && !C.bkZSame(K('Set of 2'), K('Set of 4')) && K('Pack of 2') === '#2' && K('2 Pack') === '#2', [K('Set of 2'), K('Set of 4'), K('2 Pack')]);
    ok('60x90 = 90x60 = "60 x 90 Inch" — one size, as before', K('60x90') === K('90x60') && K('90x60') === K('60 x 90 Inch') && K('60x90') === '60x90');
    ok('20x20 (Set of 4) ≠ 20x20 (Set of 6); 20x20 Set of 4 = 20x20 (Set of 4)', K('20x20 (Set of 4)') === '20x20#4' && K('20x20 Set of 4') === '20x20#4' && !C.bkZSame(K('20x20 (Set of 4)'), K('20x20 Set of 6')));
    ok('a count known on one side only is one size: 20x20 = 20x20 (Set of 4) (a family child that never says its set)', C.bkZSame(K('20x20'), K('20x20 (Set of 4)')) && C.bkZSame('#2', ''));
    ok('the key takes a count from outside: bkZKey("20x20", 6) = 20x20#6; "Set of 1" is one item (no set)', C.bkZKey('20x20', 6) === '20x20#6' && K('Set of 1') === '' && C.bkSetIn('Set of 1') === 0);
    ok('a title\'s set: "… Napkins 20x20 Inch Set of 4" → 4, "Ridhi Set of 4 Cotton Napkins" → 4; "Tablecloth with Set of 4 Napkins" → none (it comes WITH the product)',
      C.bkSetInTitle('Ridhi Indigo Napkins 20x20 Inch Set of 4') === 4 && C.bkSetInTitle('Ridhi Set of 4 Cotton Napkins') === 4 && C.bkSetInTitle('Ridhi Tablecloth 60x90 with Set of 4 Napkins') === 0);
  }

  console.log('== 1 · step 2: a line keeps its set when the set tells two sizes apart ==');
  {
    const { C } = await open('');
    const N = sizes => C.cqNorm({ sizes });
    ok('"Set of 2" + "Set of 4" → two sizes "Set of 2", "Set of 4" (before: both read as no size — one row)', JSON.stringify(N('Set of 2\nSet of 4').sizes) === JSON.stringify(['Set of 2', 'Set of 4']), N('Set of 2\nSet of 4'));
    ok('"20x20 Set of 4" + "20x20 Set of 6" → two sizes (before: one 20x20, the last set winning)', JSON.stringify(N('20x20 Set of 4\n20x20 Set of 6').sizes) === JSON.stringify(['20x20 Set of 4', '20x20 Set of 6']), N('20x20 Set of 4\n20x20 Set of 6'));
    ok('"18x18 Set of 6" alone: as before — 18x18, its set read apart (Set of 6)', JSON.stringify(N('18x18 Set of 6').sizes) === '["18x18"]' && N('18x18 Set of 6').setBySize['18x18'] === 6, N('18x18 Set of 6'));
    ok('"18x18 Set of 6" + "20x20 Set of 4": two sizes, each its own set (as before)', JSON.stringify(N('18x18 Set of 6\n20x20 Set of 4').sizes) === '["18x18","20x20"]' && N('18x18 Set of 6\n20x20 Set of 4').setBySize['20x20'] === 4);
    ok('"Set of 2" typed twice: one size', JSON.stringify(N('Set of 2\nset of 2').sizes) === '["Set of 2"]', N('Set of 2\nset of 2'));
    ok('ffItem: "Set of 4" → size "", set 4; "20x20 Set of 6" → 20x20, 6; "60x90" → 60x90, none', JSON.stringify(C.ffItem('Set of 4')) === JSON.stringify({ t: 'Set of 4', z: '', n: 4 })
      && JSON.stringify(C.ffItem('20x20 Set of 6')) === JSON.stringify({ t: '20x20 Set of 6', z: '20x20', n: 6 }) && C.ffItem('60x90').n === 0, [C.ffItem('Set of 4'), C.ffItem('20x20 Set of 6')]);
    ok('…written on screen: "Set of 4", "20x20 Inch (Set of 6)"', C.ffItemText('Set of 4') === 'Set of 4' && C.ffItemText('20x20 Set of 6') === '20x20 Inch (Set of 6)', [C.ffItemText('Set of 4'), C.ffItemText('20x20 Set of 6')]);
  }

  console.log('== 2 · THE BUG: the family has Ivory "Set of 2" → a new Ivory "Set of 4" is made ==');
  {
    const { C, CL } = await open('RCDS-600-S2', { pt: 'CANDLE', wb: { brandName: 'Ridhi', product: 'Scented Candle', colours: 'Ivory = 101\nRose = 102', sizes: 'Set of 4' } });
    ok('Copy from RCDS-600-S2 (Ivory Set of 2): Ivory Set of 4 → RCDS101-S4, Rose Set of 4 → RCDS102-S4 — Ivory is NOT "already in the family"', JSON.stringify(skus(C)) === JSON.stringify(['RCDS101-S4', 'RCDS102-S4']) && !skipped(C).length, [rowsOf(C), skipped(C)]);
    step2(C, { sizes: 'Set of 2\nSet of 4' });
    ok('sizes Set of 2 + Set of 4: Ivory Set of 2 is the family\'s RCDS-600-S2 (skipped); Ivory Set of 4, Rose Set of 2, Rose Set of 4 made',
      JSON.stringify(rowsOf(C)) === JSON.stringify(['Ivory|Set of 4|RCDS101-S4', 'Rose|Set of 2|RCDS102-S2', 'Rose|Set of 4|RCDS102-S4']) && JSON.stringify(skipped(C)) === JSON.stringify(['Ivory|Set of 2→RCDS-600-S2']), [rowsOf(C), skipped(C)]);
    const k = kidsOf(C);
    ok('…each row: its size "" (no measurement), its line, its own set (2 / 4); keys apart (rose|set of 2, rose|set of 4)', k.every(r => r.size === '') && k.map(r => r.setN).join() === '4,2,4' && new Set(k.map(r => r.key)).size === 3, k.map(r => [r.key, r.setN]));
    const h = (CL.step = 3, C.clDraw(), C.el('clPane').innerHTML);
    ok('step 3 says it: "Ivory · Set of 2 — already in the family (RCDS-600-S2)" (and nothing about Set of 4)', /Ivory[^<]{0,12}Set of 2[\s\S]{0,200}RCDS-600-S2/.test(h) && !/Ivory[^<]{0,12}Set of 4[\s\S]{0,80}already in the family/.test(strip(h)), (strip(h).match(/.{0,80}already in the family.{0,80}/) || [''])[0]);
    // Amber: the family has Set of 2 AND Set of 4
    step2(C, { colours: 'Amber = 103', sizes: 'Set of 2\nSet of 4\nSet of 6' });
    ok('Amber (the family has Set of 2 and Set of 4): only Amber Set of 6 is made → RCDS103-S6', JSON.stringify(skus(C)) === JSON.stringify(['RCDS103-S6']) && skipped(C).length === 2, [rowsOf(C), skipped(C)]);
  }

  console.log('== 3 · the same size, a different set: napkins 20x20 (Set of 4) in the family ==');
  {
    const { C } = await open('RNP-700-2020S4', { pt: 'TABLE_NAPKIN', wb: { brandName: 'Ridhi', product: 'Cotton Napkins', colours: 'Indigo = 700\nSage = 701', sizes: '20x20 Set of 6' } });
    ok('20x20 Set of 6: Indigo made (the family\'s Indigo is a Set of 4) → RNP700-2020S6, RNP701-2020S6', JSON.stringify(skus(C)) === JSON.stringify(['RNP700-2020S6', 'RNP701-2020S6']) && !skipped(C).length, [rowsOf(C), skipped(C)]);
    step2(C, { sizes: '20x20 Set of 4' });
    ok('20x20 Set of 4: Indigo is the family\'s RNP-700-2020S4 (skipped); Sage → RNP701-2020S4', JSON.stringify(skus(C)) === JSON.stringify(['RNP701-2020S4']) && JSON.stringify(skipped(C)) === JSON.stringify(['Indigo|20x20→RNP-700-2020S4']), [rowsOf(C), skipped(C)]);
    step2(C, { sizes: '20x20 Set of 4\n20x20 Set of 6' });
    ok('20x20 Set of 4 + 20x20 Set of 6 (one size, two sets): Indigo Set of 4 skipped, Indigo Set of 6 made; Sage both — 3 rows, 3 SKUs',
      JSON.stringify(rowsOf(C)) === JSON.stringify(['Indigo|20x20 Inch (Set of 6)|RNP700-2020S6', 'Sage|20x20 Inch (Set of 4)|RNP701-2020S4', 'Sage|20x20 Inch (Set of 6)|RNP701-2020S6']), [rowsOf(C), skipped(C)]);
    const k = kidsOf(C);
    ok('…each row its size 20x20 (the measurement), its own set (6 / 4 / 6), its own key and no SKU twice', k.every(r => r.size === '20x20') && k.map(r => r.setN).join() === '6,4,6' && new Set(k.map(r => r.key)).size === 3 && !k.some(r => r.dup), k.map(r => [r.key, r.setN, r.dup]));
    // a price for each line
    C.ffS().price = { '20x20 set of 4': '24.99', '20x20 set of 6': '32.99' };
    ok('a price for each set of the same size: Set of 4 $24.99, Set of 6 $32.99', kidsOf(C).map(r => r.price).join() === '32.99,24.99,32.99', kidsOf(C).map(r => r.price));
    // "What's in the set?" (the listing's own set) — 20x20 typed alone
    step2(C, { sizes: '20x20', setN: '6' });
    ok('20x20 with "What\'s in the set? 6": Indigo made (the family\'s is a Set of 4) → RNP700-2020S6', JSON.stringify(skus(C)) === JSON.stringify(['RNP700-2020S6', 'RNP701-2020S6']) && !skipped(C).length, [rowsOf(C), skipped(C)]);
    step2(C, { sizes: '20x20', setN: '', pack: '' });
    ok('20x20 with no set anywhere: the same size as the family\'s 20x20 (Set of 4) — Indigo skipped (a count known on one side only)', JSON.stringify(skipped(C)) === JSON.stringify(['Indigo|20x20→RNP-700-2020S4']), [rowsOf(C), skipped(C)]);
  }

  console.log('== 4 · 60x90 = 90x60 stays one size ==');
  {
    const { C } = await open('RTC-148-6090', { wb: { brandName: 'Ridhi', product: 'Tablecloth', colours: 'Marigold = 148\nSaffron = 149', sizes: '90x60' } });
    ok('90x60 typed: Marigold is the family\'s RTC-148-6090 (skipped); Saffron → RTC149-6090', JSON.stringify(skus(C)) === JSON.stringify(['RTC149-6090']) && JSON.stringify(skipped(C)) === JSON.stringify(['Marigold|90x60→RTC-148-6090']), [rowsOf(C), skipped(C)]);
  }

  console.log('== 5 · colour + size blocks: Set of 2 and Set of 4 are two chips, two rows ==');
  {
    const { C } = await open('RCDS-600-S2', { pt: 'CANDLE', wb: { brandName: 'Ridhi', product: 'Scented Candle', colours: 'Rose = 102\nIvory = 101', sizes: 'Set of 2\nSet of 4' } });
    C.bkClick({ dataset: { bk: 'mode', bkV: 'blocks' }, disabled: false });
    const b1 = C.ffS().blocks[0].id;
    ok('the chips: "Set of 2", "Set of 4" — two (before: none, both read as no size)', JSON.stringify(C.bkSizesAll()) === '["Set of 2","Set of 4"]' && C.bkSizesAll().map(z => C.bkZKey(z)).join() === '#2,#4', C.bkSizesAll());
    ['Set of 2', 'Set of 4'].forEach(z => C.bkClick({ dataset: { bk: 'z', bkI: b1, bkK: C.bkZKey(z) }, disabled: false }));
    ok('Rose with both chips → RCDS102-S2, RCDS102-S4', JSON.stringify(skus(C)) === JSON.stringify(['RCDS102-S2', 'RCDS102-S4']), rowsOf(C));
    // the same colour in two blocks: the pair already made is one row (the first block's), a different set is not that pair
    C.ffS().blocks = [{ id: 1, colours: ['rose'], sizes: ['#2'], price: '', qty: '' }, { id: 2, colours: ['rose'], sizes: ['#2', '#4'], price: '', qty: '' }];
    C.getFF().memo.k = '';
    const P = C.bkPlan();
    ok('Rose Set of 2 in block 1 and block 2: one row (block 1\'s), a warning on block 2; Rose Set of 4 is block 2\'s own row (never "the same pair")',
      JSON.stringify(skus(C)) === JSON.stringify(['RCDS102-S2', 'RCDS102-S4']) && P.blocks[1].dup.length === 1 && P.blocks[1].dup[0].z === 'Set of 2' && P.blocks[1].rows.length === 1 && P.blocks[1].rows[0].z === 'Set of 4', [rowsOf(C), P.blocks.map(b => ({ rows: b.rows.map(x => x.z), dup: b.dup.map(x => x.z) }))]);
    C.ffS().blocks = [{ id: 1, colours: ['ivory'], sizes: ['#2', '#4'], price: '', qty: '' }];
    C.getFF().memo.k = '';
    ok('a block of Ivory with Set of 2 and Set of 4: Set of 2 is the family\'s (greyed), Set of 4 → RCDS101-S4', JSON.stringify(skus(C)) === JSON.stringify(['RCDS101-S4']) && C.bkPlan().blocks[0].fam.length === 1 && C.bkPlan().blocks[0].fam[0].m.sku === 'RCDS-600-S2', [rowsOf(C), skipped(C)]);
  }

  console.log('== 6 · CPC: the same rule ==');
  {
    const { C } = await open('CPCCD-300-S2', { pt: 'CANDLE', brands: ['CPC', 'Ridhi'], wb: { brandName: 'CPC', product: 'Scented Candle', colours: 'Sage = 300\nMint = 301', sizes: 'Set of 2\nSet of 4' } });
    ok('CPC Copy from CPCCD-300-S2 (Sage Set of 2): Sage Set of 2 skipped; Sage Set of 4, Mint Set of 2, Mint Set of 4 made',
      JSON.stringify(skus(C)) === JSON.stringify(['CPCCD300-S4', 'CPCCD301-S2', 'CPCCD301-S4']) && JSON.stringify(skipped(C)) === JSON.stringify(['Sage|Set of 2→CPCCD-300-S2']), [rowsOf(C), skipped(C)]);
  }

  console.log('== 7 · the clash: each set its own SKU, a SKU of the other brand is taken ==');
  {
    const { C } = await open('RCDS-600-S2', { pt: 'CANDLE', wb: { brandName: 'Ridhi', product: 'Scented Candle', colours: 'Rose = 102', sizes: 'Set of 2\nSet of 4' } });
    const k = kidsOf(C);
    ok('Rose Set of 2 → RCDS102-S2 (free), Rose Set of 4 → RCDS102-S4 = CPC\'s RCDS-102-S4 → taken; never "the same SKU" between the two sets', k[0].sku === 'RCDS102-S2' && !k[0].taken && k[1].sku === 'RCDS102-S4' && k[1].taken && !k.some(r => r.dup), k.map(r => [r.sku, r.taken, r.dup]));
    C.ffCheck();
    const errs = C.getFF().checked.errs.filter(e => e.col === 'SKU').map(e => e.msg);
    ok('Check rows: "RCDS102-S4 is already a listing of ours" — and only that', JSON.stringify(errs) === JSON.stringify(['RCDS102-S4 is already a listing of ours']), errs);
  }

  console.log('== 8 · the family\'s measurements: by size AND set ==');
  {
    const { C, CL } = await open('RCDS-601-S2', { pt: 'CANDLE', wb: { brandName: 'Ridhi', product: 'Scented Candle', colours: 'Rose = 102', sizes: 'Set of 4\nSet of 6' } });
    const p = C.fpLive();
    ok('the family: RCDS-600-P, its children\'s sizes read with their sets (#2 ×3, #4)', p && p.sku === 'RCDS-600-P' && JSON.stringify(C.fpKids(p).map(x => x.z).sort()) === JSON.stringify(['#2', '#2', '#2', '#4']), p && C.fpKids(p).map(x => [x.sku, x.z]));
    const before = asked.length;
    CL.step = 3; C.clDraw();
    for (let i = 0; i < 200 && (C.getFP().busy || asked.length === before); i++) await wait(10);
    for (let i = 0; i < 200 && C.getFP().busy; i++) await wait(10);
    const reads = asked.slice(before).filter(q => q.lfix === 'get').map(q => q.sku);
    ok('step 3 reads only the Set of 4 child (RCDS-602-S4) — the Set of 2 children are another size', JSON.stringify(reads) === '["RCDS-602-S4"]', reads);
    const v4 = C.fpVote('Set of 4', 'p.weight'), v6 = C.fpVote('Set of 6', 'p.weight');
    ok('Set of 4: the family\'s package weight 4 lb (1 of 1) — never the Set of 2\'s 2 lb; Set of 6: no child of that set', v4 && Number(v4.v) === 4 && v4.of === 1 && v6 && v6.none, [v4, v6]);
  }

  console.log('== 9 · the sizes we sell in the text; the row\'s own set in its text ==');
  {
    const { C } = await open('RCDS-600-S2', { pt: 'CANDLE', wb: { brandName: 'Ridhi', product: 'Scented Candle', colours: 'Ivory = 101\nRose = 102', sizes: 'Set of 4' } });
    const S = C.rxSold();
    ok('we sell Ivory in Set of 4 (new) and Set of 2 (the family) — two sizes, Rose in Set of 4', JSON.stringify([...S.by.get('ivory').sizes.values()]) === '["Set of 4","Set of 2"]' && JSON.stringify([...S.by.get('rose').sizes.values()]) === '["Set of 4"]', [...S.by.entries()].map(([c, v]) => [c, [...v.sizes.values()]]));
    ok('"Available in Ivory: Set of 4 and Set of 2; Rose: Set of 4; Amber: Set of 4 and Set of 2; Teal: Set of 2." (the family\'s colours after ours)', C.rxAvailLine() === 'Available in Ivory: Set of 4 and Set of 2; Rose: Set of 4; Amber: Set of 4 and Set of 2; Teal: Set of 2.', C.rxAvailLine());
    const row = kidsOf(C)[0], c = C.ffContent(row);
    ok('Ivory Set of 4\'s text: the Copy-from SKU\'s "Set of 2" → "Set of 4" in its title and bullets', /Set of 4/.test(c.title) && !/Set of 2/.test(c.title) && c.bullets.some(b => /^SET OF 4:/.test(b)) && c.bullets.some(b => /a Set of 4 in a gift box/.test(b)) && !c.bullets.some(b => /set of 2/i.test(b)), [c.title, c.bullets]);
    const tpl = C.getFF().tpl.CANDLE, cells = C.ffCells(row, tpl, {}, C.ffParentOf(C.ffRows())), at = tpl.cols.findIndex(x => /^size(\[|#)/.test(x.name));
    ok('…its Size column: "Set of 4"', at >= 0 && cells[at] === 'Set of 4', [at, cells[at]]);
  }
  {
    const { C } = await open('RNP-700-2020S4', { pt: 'TABLE_NAPKIN', wb: { brandName: 'Ridhi', product: 'Cotton Napkins', colours: 'Indigo = 700', sizes: '20x20 Set of 6' } });
    const S = C.rxSold();
    ok('napkins: we sell Indigo 20x20 in a Set of 6 (new) and a Set of 4 (the family) — two sizes, each said with its set', JSON.stringify([...S.by.get('indigo').sizes.values()]) === '["20x20 (Set of 6)","20x20 (Set of 4)"]', [...S.by.get('indigo').sizes.values()]);
    const row = kidsOf(C)[0];
    const c = C.ffContent(row), pr = C.rxRowProblems(row, Object.assign({}, c, { desc: 'Each napkin is 20x20 inches, cut and hemmed by hand. ' + c.desc }));
    ok('a sentence naming 20x20 in the 20x20 Set of 6 row: no "another row\'s size", no "a size we do not sell"', !pr.some(p => /20x20/.test(p.msg)), pr.map(p => p.msg));
  }

  console.log('== 10 · the sticky "Fill for all rows": folds when it sticks ==');
  {
    const { C } = await open('RCDS-600-S2', { pt: 'CANDLE', wb: { brandName: 'Ridhi', product: 'Scented Candle', colours: 'Rose = 102', sizes: 'Set of 4' } });
    const tpl = C.getFF().tpl.CANDLE;
    const FA = C.FF_FA;
    Object.assign(FA, { stuck: false, open: false });
    let h = C.ffFillAllHtml(tpl, C.ffRows());
    ok('drawn with a pin before it and a Show button (hidden until it sticks)', /data-ff-fapin><\/div><div class="ff-fillall" id="ffFillAll"/.test(h) && /data-ff="faopen"[^>]*>Show ▾</.test(h), h.slice(0, 300));
    Object.assign(FA, { stuck: true, open: false });
    h = C.ffFillAllHtml(tpl, C.ffRows());
    ok('stuck: drawn folded (is-stuck is-fold) — a redraw keeps the fold', /class="ff-fillall is-stuck is-fold"/.test(h), h.slice(0, 200));
    C.ffClick({ dataset: { ff: 'faopen' } });
    ok('"Show" opens it over the rows; again "Hide" folds it', FA.open === true && (C.ffClick({ dataset: { ff: 'faopen' } }), FA.open === false));
    Object.assign(FA, { stuck: false, open: false });
  }

  console.log('== nothing sent to Amazon ==');
  ok('only reads: no POST, no create / patch / feed call', !posts.length && asked.every(q => q.cache || q.lfix === 'get' || q.lfix === 'schema' || q.ai || q.task === 'status' || !Object.keys(q).length || q.kw), [posts.length, asked.filter(q => !(q.cache || q.lfix === 'get' || q.lfix === 'schema')).slice(0, 3)]);
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
