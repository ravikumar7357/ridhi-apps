/* Create Listing — THE SIZE IN A NEW SKU IS WRITTEN EXACTLY LIKE THE COPY-FROM SKU WRITES ITS OWN (14 Dec 2026): every category, every
 * child, both brands, Existing AND New listing. src/app/listing/sku-size.js skz*, sku-pattern.js skpParse / skpSku / skpLineHtml,
 * flat-file.js ffAutoSku / ffRows / step 3, create-listing.js clSkuSuggest.
 *   1 RTCR296-60 (60 Round written "60") → 90 / 45 / 60 Round → RTCR296-90 / -45 / -60 (never our Round sizes code 4R / 6R); a Copy-from
 *     SKU with no size attribute (its title's size); the Reference ASIN in a New listing; colour + size blocks; Step 2's suggestion.
 *   2 a model using our Round sizes codes (RTC-305-6R) keeps them: 60 Round → 4R, 132 → 12R; the Round sizes box only then.
 *   3 rectangles: 60x120 → 60120 (smaller first) / a model writing 12060 (bigger first) / 60X120 (its "X"); squares follow.
 *   4 ounces (16.91 OZ → 1691OZ), 5 sets (Set of 2 → S2, 20x20 (Set of 4) → 2020S4), 6 rug, cushion, tote bag.
 *   7 what cannot be read is ASKED once in step 3 ("How should 90 Round be written in the SKU?" 90 / 90R / 6R / Other), remembered per
 *     brand + product type (this browser + history/skusize), Change, a model that fits two ways, a square model, no Copy-from SKU.
 *   8 clashes (both brands, both dash forms). Nothing is sent to Amazon.
 *   node tests/create-sku-size-test.js */
const { setup } = require('./stock-import-test.js');
const { tablecloth2 } = require('./tablecloth2-fixture.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 1200) : '')); } };
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/\s+/g, ' ').trim();
const wait = ms => new Promise(r => setTimeout(r, ms));
const file = (name, b) => ({ name, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) });
const MK = '[marketplace_id=ATVPDKIKX0DER]', ITK = `item_type_keyword${MK}#1.value`;
const ITKS = { RUG: 'Home & Kitchen > Home Décor Products > Area Rugs (area-rugs)', DECORATIVE_PILLOW_COVER: 'Home & Kitchen > Bedding > Decorative Pillows, Inserts & Covers > Throw Pillow Covers (throw-pillow-covers)',
  TOTE_BAG: 'Clothing, Shoes & Jewelry > Women > Handbags & Wallets > Totes (tote-bags)', CANDLE: 'Home & Kitchen > Home Décor Products > Candles & Holders > Candles (candles)', TABLE_NAPKIN: 'Home & Kitchen > Kitchen & Dining > Kitchen & Table Linens > Cloth Napkins (cloth-napkins)' };
const tplOf = (pt, brands) => new Uint8Array(tablecloth2({ pt, brands: brands || ['Ridhi'], valid: { [ITK]: [ITKS[pt]] } }));

/* ----- our listing cache: a family per case ----- */
const BL = ['SIZE: fits well.', 'MATERIAL: soft cotton.', 'HAND BLOCK PRINTED: by artisans.', 'EASY CARE: machine wash.', 'GIFT READY: folded.'];
// x: { pt, shape, title, noSize }
const kid = (psku, colour, size, x) => {
  x = x || {};
  const pt = x.pt || 'TABLECLOTH', word = { TABLECLOTH: 'Tablecloth', RUG: 'Area Rug', DECORATIVE_PILLOW_COVER: 'Throw Pillow Cover', TOTE_BAG: 'Tote Bag', CANDLE: 'Scented Candle', TABLE_NAPKIN: 'Cotton Napkins' }[pt];
  const va = { color: colour, material: 'Cotton' };
  if (!x.noSize) va.size = size;
  if (x.shape) va.item_shape = x.shape;
  return { psku, theme: 'COLOR/SIZE', as: 'BUYABLE,DISCOVERABLE', fba: 5, pt, va, bl: BL.slice(), d: `A ${word.toLowerCase()} made by hand in India. `.repeat(8),
    t: x.title || `${x.brand || 'Ridhi'} ${colour} Hand Block Print ${x.shape === 'Round' ? 'Round ' : ''}${word} ${size}${/inch|oz|set/i.test(size) ? '' : ' Inch'}`, hl: ['Soft, Hand Made, Easy Care'], kw: 'handmade cotton gift' };
};
const par = (pt, t) => ({ lvl: 'parent', theme: 'COLOR/SIZE', pt: pt || 'TABLECLOTH', t: t || 'Ridhi Hand Block Print Tablecloth', bl: [] });
const SP = {
  // 1. the round family that writes its sizes as numbers: RTCR296-60 is 60 Round → "60"
  'RTCR296-P': par('TABLECLOTH', 'Ridhi Marigold Round Tablecloth'),
  'RTCR296-60': kid('RTCR296-P', 'Marigold', '60 Inch Round', { shape: 'Round' }),
  // …the same family shape with no size attribute: the title says "60 Inch" on a round tablecloth
  'RTCR297-P': par('TABLECLOTH', 'Ridhi Teal Round Tablecloth'),
  'RTCR297-60': kid('RTCR297-P', 'Teal', '60', { shape: 'Round', noSize: true, title: 'Ridhi Teal Hand Block Print Round Tablecloth 60 Inch' }),
  // 2. a family that writes round sizes in our Round sizes codes: RTC-305-6R is 90 Round
  'RTC-305-P': par(), 'RTC-305-6R': kid('RTC-305-P', 'Rust', '90 Inch Round', { shape: 'Round' }),
  // 3. rectangles written with an "X"
  'RTCX-090-P': par(), 'RTCX-090-60X120': kid('RTCX-090-P', 'Sand', '60x120', { shape: 'Rectangle' }),
  // 7. a rectangle family with no round child: a round size cannot be read from it
  'RTC-148-P': par(), 'RTC-148-6090': kid('RTC-148-P', 'Marigold', '60x90', { shape: 'Rectangle' }), 'RTC-148-6060': kid('RTC-148-P', 'Marigold', '60x60', { shape: 'Square' }),
  // 7b. a model that fits two ways (120 Round → "120": the number, or our code 120 = 120) …
  'RTC-150-P': par(), 'RTC-150-120': kid('RTC-150-P', 'Olive', '120 Inch Round', { shape: 'Round' }),
  // …and the same with a sibling that settles it (RTC-151-4R: 60 Round → 4R, our codes)
  'RTC-151-P': par(), 'RTC-151-120': kid('RTC-151-P', 'Olive', '120 Inch Round', { shape: 'Round' }), 'RTC-151-4R': kid('RTC-151-P', 'Olive', '60 Inch Round', { shape: 'Round' }),
  // 7c. a square model alone: it cannot show the order of 60x90
  'RTC-160-P': par(), 'RTC-160-6060': kid('RTC-160-P', 'Indigo', '60x60', { shape: 'Square' }),
  // 4. ounces (a candle: not a textile — its size as typed)
  'RCDL-500-P': par('CANDLE', 'Ridhi Scented Candle'), 'RCDL-500-1691OZ': kid('RCDL-500-P', 'Amber', '16.91 OZ', { pt: 'CANDLE' }),
  'RCDM-501-P': par('CANDLE', 'Ridhi Scented Candle'), 'RCDM-501-1691': kid('RCDM-501-P', 'Amber', '16.91 OZ', { pt: 'CANDLE' }),
  // 5. a set
  'RCDS-600-P': par('CANDLE', 'Ridhi Candle Set'), 'RCDS-600-S2': kid('RCDS-600-P', 'Ivory', 'Set of 2', { pt: 'CANDLE' }),
  // 5. napkins sold in sets: the count written after the size (its size attribute is 20x20, its title says "Set of 4")
  'RNP-700-P': par('TABLE_NAPKIN', 'Ridhi Napkins'), 'RNP-700-2020S4': kid('RNP-700-P', 'Indigo', '20x20', { pt: 'TABLE_NAPKIN', title: 'Ridhi Indigo Hand Block Print Cotton Napkins 20x20 Inch Set of 4' }),
  // 6. other categories
  'RRG-120-P': par('RUG', 'Ridhi Hand Woven Rug'), 'RRG-120-2436': kid('RRG-120-P', 'Rust Orange', '24x36', { pt: 'RUG' }),
  'RPC-210-P': par('DECORATIVE_PILLOW_COVER', 'Ridhi Pillow Cover'), 'RPC-210-18': kid('RPC-210-P', 'Rust Orange', '18x18', { pt: 'DECORATIVE_PILLOW_COVER' }),
  'RCTB-507-P': par('TOTE_BAG', 'Ridhi Tote Bag'), 'RCTB-507-1618': kid('RCTB-507-P', 'Indigo', '16x18', { pt: 'TOTE_BAG' }),
};
const CPC = {
  // 3. CPC rectangles: smaller first (60x120 → 60120) and bigger first (60x120 → 12060)
  'CPCRU-P': par('TABLECLOTH', 'CPC Lotus Tablecloth'), 'CPCRU-078-60120': kid('CPCRU-P', 'Rust Orange', '60x120', { shape: 'Rectangle', brand: 'CPC' }),
  'CPCRV-P': par('TABLECLOTH', 'CPC Vine Tablecloth'), 'CPCRV-080-12060': kid('CPCRV-P', 'Olive', '60x120', { shape: 'Rectangle', brand: 'CPC' }),
  // 8. the other brand already holds RTCR-305-90 (the old form): RTCR305-90 is the same SKU
  'RTCR-305-90': { asin: 'B0CPCCLASH9', pt: 'TABLECLOTH', t: 'CPC Clash Round Tablecloth 90 Inch', bl: [] },
};
const ITEMS = { SP, CPC };
const asked = [], posts = [];
const ba = async q => { asked.push(JSON.parse(JSON.stringify(q))); return {}; };
// o: { tab, wb, pt, local, store, sizeway }
async function open(src, o) {
  o = o || {};
  const C = await setup({ tab: o.tab || 'clone', items: ITEMS, ba, sizeway: o.sizeway === undefined ? false : o.sizeway, local: o.local, store: o.store, post: async (...a) => { posts.push(a); return { ok: false }; } });
  if (o.pt && o.pt !== 'TABLECLOTH') await C.ffTemplateUpload(file(`${o.pt}.xlsm`, tplOf(o.pt, o.brands)));
  const CL = C.getCL();
  if (src) { CL.step = 2; CL.src = src; await C.clClone(src); await wait(20); }
  Object.assign(C.cwWb(), Object.assign({ material: '100% Cotton', price: '39.99', method: 'block', print: 'Hand Block Print' }, o.wb || {}));
  C.cwSync();
  Object.assign(C.ffS(), { exempt: true, fulfil: 'FBA' });
  C.getFF().memo.k = '';
  return { C, CL };
}
const kidsOf = C => (C.getFF().memo.k = '', C.ffRows().filter(r => !r.parent && !r.imp));
const skus = C => kidsOf(C).map(r => r.sku);
const bySize = C => Object.fromEntries(kidsOf(C).map(r => [`${r.colour}|${r.size}`, r.sku]));
const step3 = C => { C.getCL().step = 3; C.clDraw(); return C.el('clPane').innerHTML; };
const line = C => (strip(step3(C)).match(/(?:Built like|SKUs: our rule)[^]*?(?= Model:| Parent SKU| Starting SKU| How should|$)/) || [''])[0];
const click = (C, d) => C.ffClick({ dataset: d });
const N = x => Object.assign({ t: 'N', pre: '', suf: '', sel: 'two', ord: 'asc', sep: '', dec: 'drop', one: false, cnt: null }, x || {});

(async () => {
  console.log('== 0 · reading a SKU\'s own size (sku-size.js) ==');
  {
    const { C } = await open('');
    const tail = (sku, z, pt) => (C.skzCands(sku, z, pt) || {}).tail || '';
    ok('RTCR296-60 is 60 Round → "60"; RTC305-6R is 90 Round → "6R" (our code); RTC-148-6R → "6R"; 90R → "90R"', tail('RTCR296-60', '60 Inch Round', 'TABLECLOTH') === '60' && tail('RTC305-6R', '90 Round', 'TABLECLOTH') === '6R' && tail('RTC-148-6R', '90 Inch Round', 'TABLECLOTH') === '6R' && tail('RTC305-90R', '90 Round', 'TABLECLOTH') === '90R');
    ok('rectangles: CPCRU-078-60120 → 60120, CPCRV-080-12060 → 12060, RTCX-090-60X120 → 60X120; RTC-148-6060 never ends with "60" (60 Round)', tail('CPCRU-078-60120', '60x120') === '60120' && tail('CPCRV-080-12060', '60x120') === '12060' && tail('RTCX-090-60X120', '60x120') === '60X120' && !C.skzCands('RTC-148-6060', '60 Round', 'TABLECLOTH'));
    ok('ounces 16.91 OZ → 1691OZ; a set: Set of 2 → S2, 2PC; 20x20 (Set of 4) → 2020S4; a size word: Queen → Q', tail('RCDL-500-1691OZ', '16.91 OZ', 'CANDLE') === '1691OZ' && tail('RCDS-600-S2', 'Set of 2', 'CANDLE') === 'S2' && tail('RCDS-600-2PC', 'Set of 2', 'CANDLE') === '2PC' && tail('RNP-700-2020S4', '20x20 (Set of 4)', 'TABLE_NAPKIN') === '2020S4' && tail('RQC-12-Q', 'Queen', 'QUILT') === 'Q');
    const st = s => C.skzCands(...s).styles;
    const code = (s, z, pt) => [...new Set(st(s).map(x => C.skzCode(x, z, pt)))].join('/');
    ok('…and written that way for our sizes: 90 Round → 90 / 6R / 90R; 60x90 → 6090 / 9060 / 60X90; 10.5 OZ → 105OZ; Set of 6 → S6; 20x20 (Set of 6) → 2020S6; King → K',
      code(['RTCR296-60', '60 Inch Round', 'TABLECLOTH'], '90 Round', 'TABLECLOTH') === '90' && code(['RTC305-6R', '90 Round', 'TABLECLOTH'], '60 Round', 'TABLECLOTH') === '4R' && code(['RTC305-90R', '90 Round', 'TABLECLOTH'], '45 Round', 'TABLECLOTH') === '45R'
      && code(['CPCRU-078-60120', '60x120'], '60x90') === '6090' && code(['CPCRV-080-12060', '60x120'], '60x90') === '9060' && code(['RTCX-090-60X120', '60x120'], '60x90') === '60X90'
      && code(['RCDL-500-1691OZ', '16.91 OZ', 'CANDLE'], '10.5 OZ', 'CANDLE') === '105OZ' && code(['RCDS-600-S2', 'Set of 2', 'CANDLE'], 'Set of 6', 'CANDLE') === 'S6'
      && code(['RNP-700-2020S4', '20x20 (Set of 4)', 'TABLE_NAPKIN'], '20x20 (Set of 6)', 'TABLE_NAPKIN') === '2020S6' && code(['RQC-12-Q', 'Queen', 'QUILT'], 'King', 'QUILT') === 'K');
    ok('kinds: 90 Round round · a lone 60 on a tablecloth round · 60 Inch tree skirt one · 16.91 OZ one · 60x60 sq · 60x120 two · Set of 2 set · Queen word',
      ['90 Round|TABLECLOTH', '60|TABLECLOTH', '60 Inch|TREE_SKIRT', '16.91 OZ|CANDLE', '60x60|TABLECLOTH', '60x120|TABLECLOTH', 'Set of 2|CANDLE', 'Queen|QUILT'].map(x => C.skzKind(...x.split('|'))).join(' ') === 'round round one one sq two set word');
  }

  console.log('== 1 · RTCR296-60 (60 Round written "60") → 90 / 45 / 60 Round: RTCR…-90 / -45 / -60 — never our Round sizes code ==');
  {
    const { C, CL } = await open('RTCR296-60', { wb: { brandName: 'Ridhi', product: 'Tablecloth', colours: 'Marigold = 296\nRust = 305', sizes: '90 Round\n45 Round\n60 Round' } });
    const P = C.skpPattern();
    ok('the Copy-from SKU: prefix RTCR, colour code 296, its size 60 Round written "60"', P && P.kind === 'cs' && P.pfx === 'RTCR' && P.col === '296' && P.tail === '60', P && { kind: P.kind, pfx: P.pfx, col: P.col, tail: P.tail });
    const m = bySize(C);
    ok('Marigold = 296: 90 Round → RTCR296-90, 45 Round → RTCR296-45', m['Marigold|90 Round'] === 'RTCR296-90' && m['Marigold|45 Round'] === 'RTCR296-45', m);
    ok('…Marigold · 60 Round is the family\'s own RTCR296-60: never made again (skipped)', !('Marigold|60 Round' in m) && C.bkSkipped().some(x => x.m.sku === 'RTCR296-60'), [m, C.bkSkipped().map(x => x.m.sku)]);
    ok('Rust = 305 (our colour code): RTCR305-90, RTCR305-45, RTCR305-60 — no 6R, no 4R anywhere', m['Rust|90 Round'] === 'RTCR305-90' && m['Rust|45 Round'] === 'RTCR305-45' && m['Rust|60 Round'] === 'RTCR305-60' && !Object.values(m).some(v => /\dR$/.test(v)), m);
    const h = step3(C), l = line(C);
    ok('the line: "Built like RTCR296-60 — prefix RTCR + our colour code + “-” + size · size written like RTCR296-60 (60 Round → 60) → RTCR296-90, RTCR296-45 … RTCR305-60"', /^Built like RTCR296-60 — prefix RTCR \+ our colour code \+ “-” \+ size · size written like RTCR296-60 \(60 Round → 60\) → RTCR296-90, RTCR296-45 … RTCR305-60 · the dash rule/.test(l), l);
    ok('…no question, and no "Round sizes" box (its codes are not used)', !/data-ff-skzask/.test(h) && !/data-ff-roundrow/.test(h) && !/Round sizes code/.test(h));
    // 8. the clash: the other brand holds RTCR-305-90 (old form) = RTCR305-90
    const r90 = kidsOf(C).find(r => r.sku === 'RTCR305-90');
    C.ffCheck();
    ok('clash: RTCR305-90 = CPC\'s RTCR-305-90 (both brands, both dash forms) → taken, Check rows says so', r90 && r90.taken && C.getFF().checked.errs.some(e => e.msg === 'RTCR305-90 is already a listing of ours'), C.getFF().checked.errs.filter(e => e.col === 'SKU'));
    ok('…no other SKU error (no "how should it be written")', !C.getFF().checked.errs.some(e => e.col === 'SKU' && /written in the SKU|No SKU/.test(e.msg)), C.getFF().checked.errs.filter(e => e.col === 'SKU'));
    // Step 2's SKU (create-listing.js clSkuSuggest): the same rule
    Object.assign(CL, { colour: 'Rust', size: '90 Round' });
    ok('Step 2\'s suggestion: Rust · 90 Round → RTCR305-90 (never RTCR305-6R)', (C.clSkuSuggest() || {}).sku === 'RTCR305-90', C.clSkuSuggest());
    CL.size = '45 Round';
    ok('…45 Round → RTCR305-45', (C.clSkuSuggest() || {}).sku === 'RTCR305-45', C.clSkuSuggest());
    Object.assign(CL, { colour: '', size: '' });
    // colour + size blocks: the same rule
    C.bkClick({ dataset: { bk: 'mode', bkV: 'blocks' }, disabled: false });
    const b1 = C.ffS().blocks[0].id;
    ['90 Round', '45 Round'].forEach(z => C.bkClick({ dataset: { bk: 'z', bkI: b1, bkK: C.bkZKey(z) }, disabled: false }));
    ok('colour + size blocks: Marigold with 90 Round and 45 Round → RTCR296-90, RTCR296-45', JSON.stringify(skus(C)) === JSON.stringify(['RTCR296-90', 'RTCR296-45']), skus(C));
  }
  {
    const { C } = await open('RTCR297-60', { wb: { brandName: 'Ridhi', product: 'Tablecloth', colours: 'Rust = 305', sizes: '90 Round\n45 Round' } });
    const P = C.skpPattern();
    ok('a Copy-from SKU with no size attribute: its title says 60 Inch Round → read as 60 Round "60" (never a running number RTCR297-61)', P && P.kind === 'cs' && P.exSize === '60 Round' && P.tail === '60', P && { kind: P.kind, exSize: P.exSize, tail: P.tail, stem: P.stem });
    ok('…RTCR305-90, RTCR305-45', JSON.stringify(skus(C)) === JSON.stringify(['RTCR305-90', 'RTCR305-45']), skus(C));
  }
  {
    const { C, CL } = await open('', { tab: 'new', wb: { brandName: 'Ridhi', product: 'Tablecloth', colours: 'Marigold = 296', sizes: '60 Round\n90 Round' } });
    await C.cpyRefUse('RTCR296-60'); await wait(10);
    ok('New listing, Reference ASIN RTCR296-60: the Copy-from SKU', CL.ref && CL.ref.sku === 'RTCR296-60' && C.skpPattern() && C.skpPattern().from === 'ref', CL.ref && CL.ref.err);
    const k = kidsOf(C);
    ok('…60 Round → RTCR296-60 (its own SKU: taken — the clash check), 90 Round → RTCR296-90', JSON.stringify(k.map(r => r.sku)) === JSON.stringify(['RTCR296-60', 'RTCR296-90']) && k[0].taken && !k[1].taken, k.map(r => [r.sku, r.taken]));
  }

  console.log('== 2 · a model that uses our Round sizes codes (RTC-305-6R) keeps them ==');
  {
    const { C } = await open('RTC-305-6R', { wb: { brandName: 'Ridhi', product: 'Tablecloth', colours: 'Ivory = 101', sizes: '60 Round\n132 Round\n45 Round' } });
    ok('60 Round → RTC101-4R, 132 Round → RTC101-12R, 45 Round (not in the list) → RTC101-45', JSON.stringify(skus(C)) === JSON.stringify(['RTC101-4R', 'RTC101-12R', 'RTC101-45']), skus(C));
    const h = step3(C), l = line(C);
    ok('the line: "size written like RTC-305-6R (90 Round → 6R, our Round sizes codes) → RTC101-4R, RTC101-12R, RTC101-45"', /size written like RTC-305-6R \(90 Round → 6R, our Round sizes codes\) → RTC101-4R, RTC101-12R, RTC101-45/.test(l), l);
    ok('…the "Round sizes" box is there (its codes ARE used), no question', /data-ff-roundrow/.test(h) && !/data-ff-skzask/.test(h));
  }

  console.log('== 3 · rectangles: 60x120 → 60120 (smaller first), a model writing 12060 (bigger first), 60X120 (its "X"); squares follow ==');
  {
    const { C } = await open('CPCRU-078-60120', { wb: { brandName: 'CPC', product: 'Tablecloth', colours: 'Indigo = 305', sizes: '60x90\n90x150\n60x60' } });
    ok('CPC: CPCRU-078-60120 → CPCRU305-6090, CPCRU305-90150, CPCRU305-6060', JSON.stringify(skus(C)) === JSON.stringify(['CPCRU305-6090', 'CPCRU305-90150', 'CPCRU305-6060']), skus(C));
    ok('…the line: "size written like CPCRU-078-60120 (60x120 → 60120)"', /size written like CPCRU-078-60120 \(60x120 → 60120\) → CPCRU305-6090, CPCRU305-90150, CPCRU305-6060/.test(line(C)), line(C));
  }
  {
    const { C } = await open('CPCRV-080-12060', { wb: { brandName: 'CPC', product: 'Tablecloth', colours: 'Indigo = 305', sizes: '60x90\n90x150\n60x60' } });
    ok('CPC: a model writing 60x120 as 12060 → CPCRV305-9060, CPCRV305-15090, CPCRV305-6060', JSON.stringify(skus(C)) === JSON.stringify(['CPCRV305-9060', 'CPCRV305-15090', 'CPCRV305-6060']), skus(C));
  }
  {
    const { C } = await open('RTCX-090-60X120', { wb: { brandName: 'Ridhi', product: 'Tablecloth', colours: 'Indigo = 305', sizes: '60x90\n90x150' } });
    ok('Ridhi: a model writing 60X120 → RTCX305-60X90, RTCX305-90X150', JSON.stringify(skus(C)) === JSON.stringify(['RTCX305-60X90', 'RTCX305-90X150']), skus(C));
  }

  console.log('== 4 · ounces · 5 · a set (a candle: its size as typed) ==');
  {
    const { C } = await open('RCDL-500-1691OZ', { pt: 'CANDLE', wb: { brandName: 'Ridhi', product: 'Scented Candle', colours: 'Amber = 305', sizes: '10.5 OZ\n8 OZ' } });
    ok('16.91 OZ written 1691OZ → 10.5 OZ → RCDL305-105OZ, 8 OZ → RCDL305-8OZ', JSON.stringify(skus(C)) === JSON.stringify(['RCDL305-105OZ', 'RCDL305-8OZ']), skus(C));
  }
  {
    const { C } = await open('RCDM-501-1691', { pt: 'CANDLE', wb: { brandName: 'Ridhi', product: 'Scented Candle', colours: 'Amber = 305', sizes: '10.5 OZ' } });
    ok('16.91 OZ written 1691 (no letters) → 10.5 OZ → RCDM305-105', JSON.stringify(skus(C)) === JSON.stringify(['RCDM305-105']), skus(C));
  }
  {
    const { C } = await open('RCDS-600-S2', { pt: 'CANDLE', wb: { brandName: 'Ridhi', product: 'Candle Set', colours: 'Amber = 101\nRose = 102', sizes: 'Set of 4' } });
    ok('Set of 2 written S2 → a Set of 4 (step 2 reads it as the set\'s count) → RCDS101-S4, RCDS102-S4', JSON.stringify(skus(C)) === JSON.stringify(['RCDS101-S4', 'RCDS102-S4']), skus(C));
  }
  {
    const { C } = await open('RNP-700-2020S4', { pt: 'TABLE_NAPKIN', wb: { brandName: 'Ridhi', product: 'Napkins', colours: 'Rust = 305', sizes: '18x18 Set of 6\n20x20 Set of 6' } });
    const P = C.skpPattern();
    ok('napkins: RNP-700-2020S4 is 20x20 (Set of 4) — its count from its title — written 2020S4', P && P.kind === 'cs' && P.exSize === '20x20 (Set of 4)' && P.tail === '2020S4', P && { kind: P.kind, exSize: P.exSize, tail: P.tail });
    ok('…18x18 Set of 6 → RNP305-1818S6, 20x20 Set of 6 → RNP305-2020S6; the line says "(20x20 (Set of 4) → 2020S4)"', JSON.stringify(skus(C)) === JSON.stringify(['RNP305-1818S6', 'RNP305-2020S6']) && /size written like RNP-700-2020S4 \(20x20 \(Set of 4\) → 2020S4\) → RNP305-1818S6, RNP305-2020S6/.test(line(C)), [skus(C), line(C)]);
  }

  console.log('== 6 · rug, cushion, tote bag ==');
  {
    const { C } = await open('RRG-120-2436', { pt: 'RUG', wb: { brandName: 'Ridhi', product: 'Rug', colours: 'Indigo = 305', sizes: '36x60\n24x36' } });
    ok('rug: RRG-120-2436 (24x36) → 36x60 → RRG305-3660, 24x36 → RRG305-2436', JSON.stringify(skus(C)) === JSON.stringify(['RRG305-3660', 'RRG305-2436']), skus(C));
  }
  {
    const { C } = await open('RPC-210-18', { pt: 'DECORATIVE_PILLOW_COVER', wb: { brandName: 'Ridhi', product: 'Pillow Cover', colours: 'Indigo = 305', sizes: '20x20\n16x16' } });
    ok('cushion: RPC-210-18 writes 18x18 as "18" → 20x20 → RPC305-20, 16x16 → RPC305-16', JSON.stringify(skus(C)) === JSON.stringify(['RPC305-20', 'RPC305-16']), skus(C));
  }
  {
    const { C } = await open('RCTB-507-1618', { pt: 'TOTE_BAG', wb: { brandName: 'Ridhi', product: 'Tote Bag', colours: 'Olive = 305', sizes: '15x16\n18x20' } });
    ok('tote bag: RCTB-507-1618 (16x18) → 15x16 → RCTB305-1516, 18x20 → RCTB305-1820', JSON.stringify(skus(C)) === JSON.stringify(['RCTB305-1516', 'RCTB305-1820']), skus(C));
  }

  console.log('== 7 · what cannot be read is ASKED once in step 3, then remembered per brand + product type ==');
  const local = new Map();
  let store = {};
  {
    const { C } = await open('RTC-148-6090', { local, store, wb: { brandName: 'Ridhi', product: 'Tablecloth', colours: 'Rust = 305', sizes: '60x60\n90 Round\n45 Round' } });
    let k = kidsOf(C);
    ok('RTC-148-6090 (a rectangle; no round child in its family): 60x60 → RTC305-6060; 90 Round and 45 Round have NO SKU yet — asked', k[0].sku === 'RTC305-6060' && !k[1].sku && !k[2].sku && k[1].sizeAsk === 'round' && k[2].sizeAsk === 'round', k.map(r => [r.sku, r.sizeAsk]));
    let h = step3(C);
    const q = strip((h.match(/<div class="ff-skz" data-ff-skzask="round">[^]*?<\/div><\/div>/) || [''])[0]);
    ok('step 3 asks once: "How should 90 Round be written in the SKU? — the Copy-from SKU RTC-148-6090 has no round size like it; asked once for Ridhi TABLECLOTH, then remembered" — 6R (our Round sizes code; most of our 2 Ridhi TABLECLOTH SKUs: RTC-305-6R, RTC-151-4R — first) · 90 · 90R · Other',
      /^How should 90 Round be written in the SKU\? — the Copy-from SKU RTC-148-6090 has no round size like it; asked once for Ridhi TABLECLOTH, then remembered 6R our Round sizes code · most of our 2 Ridhi TABLECLOTH SKUs 90 90R Other: Use$/.test(q) && (h.match(/data-ff-skzask=/g) || []).length === 1, q);
    ok('…the line: "60x60 written like RTC-148-6090 (60x90 → 6090) → RTC305-6060 · 90 Round, 45 Round: how is it written in the SKU? — answer below"', /60x60 written like RTC-148-6090 \(60x90 → 6090\) → RTC305-6060 · 90 Round, 45 Round: how is it written in the SKU\? — answer below/.test(line(C)), line(C));
    ok('…the rows list says it in red', /answer “How should 90 Round be written in the SKU\?” above/.test(h));
    C.ffCheck();
    const e = C.getFF().checked.errs.filter(x => x.col === 'SKU');
    ok('Check rows: red "90 Round: how should it be written in the SKU? — answer the question in step 3 (SKUs), asked once" — its box named in the line (step 3, SKUs), like every line of Sellora\'s own', e.length === 2 && e.every(x => /^(90|45) Round: how should it be written in the SKU\? — answer the question in step 3 \(SKUs\), asked once$/.test(x.msg)) && e.every(x => C.ffBoxOf(x).kind === 'here') && C.ffNoBox().length === 0, e);
    ok('…"You need to fill: how 90 Round, 45 Round are written in the SKU (step 3)"', /how 90 Round, 45 Round are written in the SKU \(step 3\)/.test(C.ffYouNeed(C.ffRows()).join(' | ')), C.ffYouNeed(C.ffRows()));
    // a real click on 90R (the button's own data)
    const btn = (h.match(/data-ff="skzpick" data-ff-k="round" data-ff-z="([^"]*)" data-ff-v="([^"]*)"[^>]*>90R</) || []);
    await click(C, { ff: 'skzpick', ffK: 'round', ffZ: btn[1], ffV: String(btn[2] || '').replace(/&quot;/g, '"') });
    k = kidsOf(C);
    ok('90R clicked: 90 Round → RTC305-90R, 45 Round → RTC305-45R (written the same way)', JSON.stringify(k.map(r => r.sku)) === JSON.stringify(['RTC305-6060', 'RTC305-90R', 'RTC305-45R']), k.map(r => r.sku));
    h = step3(C);
    ok('…no question any more; the line: "90 Round, 45 Round: 90 Round → 90R — your answer for Ridhi TABLECLOTH Change → RTC305-90R, RTC305-45R"', !/data-ff-skzask/.test(h) && /90 Round, 45 Round: 90 Round → 90R — your answer for Ridhi TABLECLOTH Change → RTC305-90R, RTC305-45R/.test(line(C)), line(C));
    const kept = JSON.parse(local.get('sellora.ff.sizeway') || '{}')['Ridhi|TABLECLOTH|round'];
    await wait(10);
    ok('…kept for Ridhi + TABLECLOTH + round sizes: in this browser and shared (history/skusize)', kept && kept.st && kept.st.suf === 'R' && kept.ex === '90 Round → 90R' && C.store['history/skusize'] && C.store['history/skusize'].ways['Ridhi|TABLECLOTH|round'].st.suf === 'R', [kept, C.store['history/skusize']]);
    C.ffCheck();
    ok('…Check rows: no SKU error left', !C.getFF().checked.errs.some(x => x.col === 'SKU'), C.getFF().checked.errs.filter(x => x.col === 'SKU'));
    // Change → asked again; Other: "90RD" (a way: 45 → 45RD), then "12R" (only for 90 Round: our list says 90 = 6R)
    await click(C, { ff: 'skzchange', ffK: 'round' });
    ok('"Change": asked again (no SKU for the round rows)', /data-ff-skzask="round"/.test(step3(C)) && kidsOf(C).filter(r => !r.sku).length === 2);
    C.ffInput({ dataset: { ffIn: 'skzo_round' }, value: '90rd', type: 'text' });
    await click(C, { ff: 'skzother', ffK: 'round', ffZ: '90 Round' });
    ok('Other "90rd" → a way: 90 Round → RTC305-90RD, 45 Round → RTC305-45RD', JSON.stringify(skus(C).slice(1)) === JSON.stringify(['RTC305-90RD', 'RTC305-45RD']), skus(C));
    await click(C, { ff: 'skzchange', ffK: 'round' });
    C.ffInput({ dataset: { ffIn: 'skzo_round' }, value: '12R', type: 'text' });
    await click(C, { ff: 'skzother', ffK: 'round', ffZ: '90 Round' });
    k = kidsOf(C);
    ok('Other "12R" (no way to read it: our list says 90 = 6R) → for 90 Round only: RTC305-12R; 45 Round still asked', k[1].sku === 'RTC305-12R' && !k[2].sku && k[2].sizeAsk === 'round' && /How should 45 Round be written in the SKU\?/.test(strip(step3(C))), k.map(r => [r.sku, r.sizeAsk]));
    await click(C, { ff: 'skzchange', ffK: 'round' });
    await click(C, { ff: 'skzpick', ffK: 'round', ffZ: '90 Round', ffV: JSON.stringify(N({ suf: 'R' })) });
    await wait(10);
    store = C.store;
  }
  {
    const { C } = await open('RTC-148-6090', { local, store, wb: { brandName: 'Ridhi', product: 'Tablecloth', colours: 'Saffron = 306', sizes: '72 Round' } });
    ok('remembered (this browser): another Ridhi tablecloth — 72 Round → RTC306-72R, not asked', JSON.stringify(skus(C)) === JSON.stringify(['RTC306-72R']) && !/data-ff-skzask/.test(step3(C)), skus(C));
  }
  {
    const { C } = await open('RTC-148-6090', { store, wb: { brandName: 'Ridhi', product: 'Tablecloth', colours: 'Saffron = 306', sizes: '72 Round' } });
    for (let i = 0; i < 50 && !kidsOf(C)[0].sku; i++) await wait(10);
    ok('remembered (shared — another browser of the team): RTC306-72R', JSON.stringify(skus(C)) === JSON.stringify(['RTC306-72R']), skus(C));
  }
  {
    const { C } = await open('CPCRU-078-60120', { local, store, wb: { brandName: 'CPC', product: 'Tablecloth', colours: 'Indigo = 305', sizes: '90 Round' } });
    const h = step3(C), q = strip((h.match(/<div class="ff-skz" data-ff-skzask="round">[^]*?<\/div><\/div>/) || [''])[0]);
    ok('the other brand (CPC) is asked for itself — and our 2 CPC round tablecloths (CPC043-6R, CPC031-6R) put 6R first: "most of our 2 CPC TABLECLOTH SKUs"', !skus(C)[0] && /^How should 90 Round be written in the SKU\? .* 6R our Round sizes code · most of our 2 CPC TABLECLOTH SKUs 90 90R Other/.test(q) && /class="sp-main" data-ff="skzpick" data-ff-k="round"[^>]*>6R</.test(h), q);
  }
  {
    const { C } = await open('RRG-120-2436', { local, store, pt: 'RUG', wb: { brandName: 'Ridhi', product: 'Rug', colours: 'Indigo = 305', sizes: '60 Round' } });
    ok('another product type (Ridhi RUG) is asked for itself', !skus(C)[0] && kidsOf(C)[0].sizeAsk === 'round' && /How should 60 Round be written in the SKU\?/.test(strip(step3(C))), kidsOf(C).map(r => [r.sku, r.sizeAsk]));
  }
  {
    const { C } = await open('RTC-150-120', { wb: { brandName: 'Ridhi', product: 'Tablecloth', colours: 'Rust = 305', sizes: '90 Round\n120 Round' } });
    const k = kidsOf(C), q = strip((step3(C).match(/<div class="ff-skz" data-ff-skzask="round">[^]*?<\/div><\/div>/) || [''])[0]);
    ok('RTC-150-120 writes 120 Round as "120" — the number, or our code (120 = 120): 120 Round → RTC305-120; 90 Round asked, only those two ways (90 · 6R)', k[1].sku === 'RTC305-120' && !k[0].sku && /^How should 90 Round be written in the SKU\? — RTC-150-120 writes its 120 Round as 120, which fits more than one way; .* 6R our Round sizes code · most of our 2 Ridhi TABLECLOTH SKUs 90 Other: Use$/.test(q), [k.map(r => r.sku), q]);
  }
  {
    const { C } = await open('RTC-151-120', { wb: { brandName: 'Ridhi', product: 'Tablecloth', colours: 'Rust = 305', sizes: '90 Round' } });
    ok('…the same with a sibling RTC-151-4R (60 Round → 4R): the family settles it — 90 Round → RTC305-6R, and the line names both', JSON.stringify(skus(C)) === JSON.stringify(['RTC305-6R']) && /written like RTC-151-120 \(120 Round → 120, our Round sizes codes\) and the family's RTC-151-4R \(60 Round → 4R\) → RTC305-6R/.test(line(C)), [skus(C), line(C)]);
  }
  {
    const { C } = await open('RTC-160-6060', { wb: { brandName: 'Ridhi', product: 'Tablecloth', colours: 'Rust = 305', sizes: '60x60\n60x90' } });
    const k = kidsOf(C), q = strip((step3(C).match(/<div class="ff-skz" data-ff-skzask="two">[^]*?<\/div><\/div>/) || [''])[0]);
    ok('a square model alone (RTC-160-6060) cannot show the order of 60x90: 60x60 → RTC305-6060, 60x90 asked — 6090 · 9060', k[0].sku === 'RTC305-6060' && !k[1].sku && k[1].sizeAsk === 'two' && /^How should 60x90 be written in the SKU\? — RTC-160-6060 writes its 60x60 as 6060, which fits more than one way; .*\b6090\b.*\b9060\b/.test(q), [k.map(r => r.sku), q]);
  }
  {
    const { C } = await open('', { tab: 'new', wb: { brandName: 'Ridhi', product: 'Tablecloth', colours: 'Rust = 305', sizes: '60x90\n90 Round' } });
    const k = kidsOf(C), h = step3(C);
    ok('no Copy-from SKU (a New listing without a Reference ASIN): 60x90 → RTC305-6090 (our rule, as before); 90 Round asked — never 6R by itself', k[0].sku === 'RTC305-6090' && !k[1].sku && k[1].sizeAsk === 'round' && /How should 90 Round be written in the SKU\? — no Copy-from SKU shows it/.test(strip(h)), k.map(r => [r.sku, r.sizeAsk]));
    ok('…the line: "60x90: our rule (the smaller number first) → RTC305-6090 · 90 Round: how is it written in the SKU? — answer below"', /SKUs: our rule — prefix RTC \+ colour code \+ “-” \+ size \(no Copy-from SKU — a Reference ASIN gives one\) · 60x90: our rule \(the smaller number first\) → RTC305-6090 · 90 Round: how is it written in the SKU\? — answer below/.test(line(C)), line(C));
    ok('…ffAutoSku alone: RTC + 305 + 90 Round → "" (asked), 60x140 → RTC305-60140', C.ffAutoSku('RTC', { colour: 'Rust', code: '305' }, '90 Round') === '' && C.ffAutoSku('RTC', { colour: 'Rust', code: '305' }, '60x140') === 'RTC305-60140');
  }

  console.log('== nothing sent to Amazon ==');
  ok('only reads: no POST, no create / patch / feed call', posts.length === 0 && !asked.some(q => /create|patch|feed|submit/i.test(JSON.stringify(q))), asked.filter(q => !q.cache && q.lfix !== 'get' && q.lfix !== 'schema'));

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  FAIL threw — ' + (e && e.stack || e)); process.exit(1); });
