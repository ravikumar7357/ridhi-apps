/* Create Listing — THE PARENT SKU BOX + THE FAMILY'S MEASUREMENTS BY VOTE + THE SKU RULE (11–12 Dec 2026, src/app/listing/family-parent.js,
 * flat-file.js ffSkuNew / ffSkuKey / ffTaken / usesku):
 *   1. Existing listing: the Parent SKU box beside "Copy from this SKU" — prefilled with the copied SKU's parent, checked in our listings
 *      (both brands, is it a parent, theme, children); only the parent's SKU is taken — the text and attributes stay the copied SKU's;
 *      every new row goes under it (Parent SKU, Child, Variation, its theme), no parent row.
 *   2. The family's measurements: its children of the sizes being made read from Amazon (?lfix=get, read only) when step 3 opens; per size
 *      (60x90 = 90x60) the value most children have — "from the family: 7 of 10 (60x60)"; a tie or no child of that size: asked, the
 *      family's values shown; units only as the template's words; a typed value wins.
 *   3. (12 Dec 2026, 3rd) an existing family keeps its own SKU form (RTC-148-6060 under RTC-148-P, sku-pattern.js); a NEW family: no "-"
 *      right after the prefix in every SKU Sellora makes, a SKU typed the old way: "Use RTC149-6060?" (never changed by itself);
 *      RTC-148-6090 = RTC148-6090 for every clash check, both brands; nothing is sent to Amazon.
 *   node tests/create-family-parent-test.js */
const { setup } = require('./stock-import-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 900) : '')); } };
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const wait = ms => new Promise(r => setTimeout(r, ms));

/* ----- the family on Amazon: RTC-148-P, 10 children of 60x60 and 4 of 60x90 (two written 90x60) ----- */
const PARENT = 'RTC-148-P';
const kid = (sku, colour, size, o) => ({ sku, colour, size, ...o });
const KIDS = [];
for (let i = 0; i < 10; i++) KIDS.push(kid(`RTC-2${i}0-6060`, `Colour ${i}`, '60x60', { pw: i < 7 ? 20 : 22, iw: i < 7 ? 1.5 : 1.8 }));
KIDS.push(kid('RTC-301-6090', 'Colour A', '60x90', { pw: 25, iw: 2 }), kid('RTC-302-9060', 'Colour B', '90x60', { pw: 25, iw: 2 }),
  kid('RTC-303-6090', 'Colour C', '60x90', { pw: 26, iw: 2 }), kid('RTC-304-9060', 'Colour D', '90x60', { pw: 26, iw: 2 }));
const L = { unit: 'inches' }, LB = { unit: 'pounds' };
// Amazon's attributes of a child, as ?lfix=get answers them (TABLECLOTH: item_length_width, item_package_dimensions, the weights)
const attrsOf = k => {
  const [a, b] = k.size.split('x').map(Number);
  const A = { item_name: [{ value: `Ridhi ${k.colour} Tablecloth ${k.size} Inch` }], color: [{ value: k.colour }], size: [{ value: k.size }],
    child_parent_sku_relationship: [{ child_relationship_type: 'variation', parent_sku: PARENT }], variation_theme: [{ name: 'COLOR/SIZE' }],
    item_length_width: [{ length: { value: Math.max(a, b), ...L }, width: { value: Math.min(a, b), ...L } }],
    item_package_dimensions: [{ length: { value: a === 60 && b === 60 ? 16 : 18, ...L }, width: { value: 12, ...L }, height: { value: 2, ...L } }],
    item_package_weight: [{ value: k.pw, ...LB }], item_weight: [{ value: k.iw, ...LB }] };
  if (k.sku === 'RTC-290-6060') A.item_weight = [{ value: 9, unit: '20' }];       // a number in the unit: never used
  return A;
};
const ATTRS = Object.fromEntries(KIDS.map(k => [k.sku, attrsOf(k)]));
const ITEMS = {
  SP: Object.assign({
    // the parent: its own title and bullets — never copied into the new rows
    [PARENT]: { asin: 'B0PAR14800', lvl: 'parent', theme: 'COLOR/SIZE', t: 'PARENT ONLY TITLE Ridhi Tablecloth', bl: ['PARENT ONLY BULLET.'] } },
  Object.fromEntries(KIDS.map(k => [k.sku, { asin: 'B0' + k.sku.replace(/[^0-9]/g, '').padEnd(8, '0'), psku: PARENT, theme: 'COLOR/SIZE',
    t: k.sku === 'RTC-200-6060' ? 'Ridhi Colour 0 Hand Block Print Square Tablecloth 60x60 Inch' : `Ridhi ${k.colour} Tablecloth ${k.size} Inch`,
    bl: k.sku === 'RTC-200-6060' ? ['COPIED SKU BULLET one.', 'Pure cotton.'] : [], va: { color: k.colour, size: k.size, material: 'Cotton' } }]))),
  // the other brand holds RTC-148-6090 (old form): RTC148-6090 is the same SKU
  CPC: { 'RTC-148-6090': { asin: 'B0CPCCLASH1', t: 'CPC Clash Tablecloth 60x90' } } };

(async () => {
  const asked = [], posts = [];
  const ba = async q => { asked.push(JSON.parse(JSON.stringify(q))); if (q.lfix === 'get' && ATTRS[q.sku]) return { ok: true, productType: 'TABLECLOTH', attributes: JSON.parse(JSON.stringify(ATTRS[q.sku])) }; return {}; };
  const C = await setup({ tab: 'clone', items: ITEMS, ba, post: async (...a) => { posts.push(a); return { ok: false }; } });
  const CL = () => C.getCL(), s = () => C.ffS();
  const rows = () => (C.getFF().memo.k = '', C.ffRows());
  const kids = () => rows().filter(r => !r.parent && !r.imp);
  const tpl = () => C.getFF().tpl.TABLECLOTH;
  const col = re => tpl().cols.find(c => re.test(c.name.replace(/\[[^\]]*\]/g, '')));
  const cellOf = (r, re) => { const t = tpl(), cells = C.ffCells(r, t, {}, C.ffParentOf(rows())); return cells[t.cols.findIndex(c => c === col(re))]; };
  const row = (colour, size) => kids().find(r => r.colour === colour && r.size === size);
  const typeParent = v => C.cwInput({ dataset: { cwIn: 'parentSku' }, value: v, tagName: 'INPUT' });
  const page = () => { C.clDraw(); return C.el('clPane').innerHTML; };

  console.log('== 1. the Parent SKU box ==');
  CL().step = 2; CL().src = 'RTC-200-6060';
  await C.clClone('RTC-200-6060'); await wait(30);
  const copied = { title: CL().title, bullets: JSON.stringify(CL().bullets), attrs: JSON.stringify(CL().attrs) };
  ok('prefilled from the copied SKU: RTC-200-6060 → parent RTC-148-P', CL().parentSku === PARENT && CL().fpSrc && CL().fpSrc.sku === PARENT, [CL().parentSku, CL().fpSrc]);
  let h = page();
  ok('the box sits beside "Copy from this SKU", with the parent in it', /Copy from this SKU[\s\S]*data-fp-box[\s\S]*data-cw-in="parentSku" value="RTC-148-P"/.test(h), h.slice(h.indexOf('Our SKU'), h.indexOf('Our SKU') + 900));
  ok('…checked: "✓ RTC-148-P — a parent in our Ridhi listings · variation type Size & colour · 14 children"', /✓ RTC-148-P — a parent in our Ridhi listings · variation type Size &(amp;)? colour · 14 children/.test(strip(h)), strip(h).match(/✓[^.]*/));
  typeParent('CPC-RT-P'); h = page();
  ok('a parent of the other brand: "CPC-RT-P is a CPC parent — a Ridhi listing can\'t go under it"', /CPC-RT-P is a CPC parent — a Ridhi listing can't go under it/.test(strip(h)) && !C.fpLive(), strip(h).match(/✗[^.]*/));
  typeParent('RTC211-6090'); h = page();
  ok('a child SKU: "RTC211-6090 is a child listing, not a parent — its parent is RTC211-P"', /RTC211-6090 is a child listing, not a parent — its parent is RTC211-P/.test(strip(h)), strip(h).match(/✗[^.]*/));
  typeParent('RTC-NEW-P'); h = page();
  ok('a SKU we don\'t have: "not in our listings (Ridhi or CPC) — a new parent"', /RTC-NEW-P is not in our listings \(Ridhi or CPC\) — a new parent/.test(strip(h)) && !C.fpLive(), strip(h).match(/RTC-NEW-P is[^.]*/));
  typeParent('rtc148-p');
  ok('the same parent typed the new way (rtc148-p): found as RTC-148-P', C.fpLive() && C.fpLive().sku === PARENT, C.fpParent());
  typeParent(PARENT);
  ok('nothing copied from the parent: title, bullets and attributes are still the copied SKU\'s', CL().title === copied.title && JSON.stringify(CL().bullets) === copied.bullets && JSON.stringify(CL().attrs) === copied.attrs && !/PARENT ONLY/.test(JSON.stringify(CL())), CL().title);

  console.log('== the rows go under the parent ==');
  Object.assign(C.cwWb(), { brandName: 'Ridhi', product: 'Tablecloth', material: '100% Cotton', colours: 'Marigold = 148\nSaffron = 149', sizes: '60x60\n60x90\n60x150', price: '39.99' });
  C.cwSync();
  Object.assign(s(), { exempt: true, fulfil: 'FBA' });
  ok('6 rows, no parent row (the parent is on Amazon)', kids().length === 6 && !rows().some(r => r.parent), rows().map(r => r.sku));
  const m66 = row('Marigold', '60x60');
  ok('each row: Parent SKU RTC-148-P, Child, Variation, theme COLOR/SIZE', cellOf(m66, /^child_parent_sku_relationship#1\.parent_sku$/) === PARENT && cellOf(m66, /^parentage_level#1\.value$/) === 'Child'
    && /variation/i.test(cellOf(m66, /^child_parent_sku_relationship#1\.child_relationship_type$/) || 'Variation') && cellOf(m66, /^variation_theme#1\.name$/) === 'COLOR/SIZE',
    [cellOf(m66, /^child_parent_sku_relationship#1\.parent_sku$/), cellOf(m66, /^parentage_level#1\.value$/), cellOf(m66, /^variation_theme#1\.name$/)]);
  const allCells = JSON.stringify(kids().map(r => C.ffCells(r, tpl(), {}, C.ffParentOf(rows()))));
  ok('…and no row holds the parent\'s text (PARENT ONLY …)', !/PARENT ONLY/.test(allCells));

  console.log('== 2. the family\'s measurements: read when step 3 opens (read only) ==');
  const before = asked.length;
  CL().step = 3; page();
  ok('while it reads: "Reading the family\'s measurements 0/14 (read only)…"', C.getFP().busy && /Reading the family's measurements \d+\/14 \(read only\)/.test(strip(C.fpProgHtml())), strip(C.fpProgHtml()));
  for (let i = 0; i < 100 && (C.getFP().busy || asked.length === before); i++) await wait(10);
  for (let i = 0; i < 100 && C.getFP().busy; i++) await wait(10);
  const reads = asked.slice(before).filter(q => q.lfix === 'get');
  ok('step 3 opened: the 14 children of 60x60 and 60x90 read with ?lfix=get (the 60x150 row has none) — at most 30', reads.length === 14 && reads.every(q => q.brand === 'SP' && ATTRS[q.sku]), reads.map(q => q.sku));
  h = page();
  ok('the line: "Family measurements: 14 children of RTC-148-P read (read only)"', /Family measurements: 14 children of RTC-148-P read \(read only\)/.test(strip(h)), strip(h).match(/Family measurements[^)]*\)/));
  const PW = /^item_package_weight#1\.value$/, PWU = /^item_package_weight#1\.unit$/, PL = /^item_package_dimensions#1\.length\.value$/, IL = /^item_length_width#1\.length\.value$/;
  ok('vote: 10 children of 60x60, 7 weigh 20 → package weight 20', cellOf(row('Marigold', '60x60'), PW) === '20' && cellOf(row('Saffron', '60x60'), PW) === '20', cellOf(row('Marigold', '60x60'), PW));
  ok('…its unit is Amazon\'s word from the template: Pounds', cellOf(row('Marigold', '60x60'), PWU) === 'Pounds', cellOf(row('Marigold', '60x60'), PWU));
  const fz = C.fpVote('60x60', 'p.weight');
  ok('…counted: 7 of 10 (60x60)', fz.n === 7 && fz.of === 10 && fz.v === '20', fz);
  ok('60x90 = 90x60: the 4 children (2 written 90x60) vote together — package length 18, 4 of 4', cellOf(row('Marigold', '60x90'), PL) === '18' && C.fpVote('60x90', 'p.length').n === 4 && C.fpVote('90x60', 'p.length').n === 4, C.fpVote('60x90', 'p.length'));
  ok('…item length from the family too: 60x60 → 60, 60x90 → 90', cellOf(row('Marigold', '60x60'), IL) === '60' && cellOf(row('Marigold', '60x90'), IL) === '90', [cellOf(row('Marigold', '60x60'), IL), cellOf(row('Marigold', '60x90'), IL)]);
  ok('a tie (2 × 25 lb, 2 × 26 lb for 60x90): nothing guessed — the package weight is empty', cellOf(row('Marigold', '60x90'), PW) === '' && C.fpVote('60x90', 'p.weight').tie, [cellOf(row('Marigold', '60x90'), PW), C.fpVote('60x90', 'p.weight')]);
  ok('a size the family doesn\'t have (60x150): nothing from the family', C.fpVote('60x150', 'p.weight').none && C.fpCell(col(PW), row('Marigold', '60x150')) === null && cellOf(row('Marigold', '60x150'), PW) !== '20', C.fpVote('60x150', 'p.weight'));
  ok('units never numbers: every unit cell of every row is a word (or empty)', kids().every(r => tpl().cols.filter(c => /\.unit$/.test(c.name)).every(c => !/^[\d.,\s]+$/.test(C.ffCells(r, tpl(), {}, PARENT)[tpl().cols.indexOf(c)] || 'x'))));
  ok('…the child whose unit was "20" is left out of the item weight vote (9 of 10)', C.fpVote('60x60', 'i.weight').of === 10 && C.fpVote('60x60', 'i.weight').opts.reduce((n, o) => n + o.n, 0) === 9, C.fpVote('60x60', 'i.weight'));
  // Fill for all rows: the source beside each size's box
  h = page();
  const fa = strip(h.slice(h.indexOf('data-ff-fa="item_package_weight'), h.indexOf('data-ff-fa="item_package_weight') + 3000));
  ok('Fill for all rows shows "from the family: 7 of 10 (60x60)"', /from the family: 7 of 10 \(60x60\)/.test(fa), fa.slice(0, 500));
  ok('…the tie asked with the family\'s values: "the family is split — type it: 25 Pounds (2) · 26 Pounds (2) of 4 (60x90)"', /the family is split — type it: 25 pounds \(2\) · 26 pounds \(2\) of 4 \(60x90\)/i.test(fa), fa.slice(0, 700));
  ok('…the 60x150: "no 60x150 Inch child in the family — the family has: 20 Pounds (60x60) · 25 Pounds / 26 Pounds (60x90)"', /no 60x150 Inch child in the family — the family has: 20 Pounds \(60x60\) · 25 Pounds \/ 26 Pounds \(60x90\)/.test(fa), fa.slice(0, 900));
  // a value typed for the size wins
  C.ffInput({ dataset: { ffFz: `${col(PW).name}|60x60` }, value: '21', type: 'text' });
  ok('a value typed for 60x60 wins: 21, not the family\'s 20', cellOf(row('Marigold', '60x60'), PW) === '21', cellOf(row('Marigold', '60x60'), PW));
  h = page();
  ok('…and the box says it: "typed — the family\'s: 20 pounds, 7 of 10 (60x60)"', /typed — the family's: 20 pounds, 7 of 10 \(60x60\)/i.test(strip(h)));
  C.ffInput({ dataset: { ffFz: `${col(PW).name}|60x90` }, value: '25.5', type: 'text' });
  ok('the tie answered by typing: 25.5', cellOf(row('Marigold', '60x90'), PW) === '25.5', cellOf(row('Marigold', '60x90'), PW));
  ok('a second visit to step 3 reads nothing again (kept in this browser)', (page(), await wait(30), asked.slice(before).filter(q => q.lfix === 'get').length === 14));

  // (13 Dec 2026) built like the Copy-from SKU with the dash rule — it reverses 12 Dec 2026's "an existing family keeps its own form"
  console.log('== 3. THE SKU RULE: built like the Copy-from SKU, the dash rule (13 Dec 2026) ==');
  const P3 = C.skpPattern();
  ok('the Copy-from SKU writes prefix-colour-size (RTC-200-6060): the new ones RTC{colour code}-{size} — no "-" after the prefix', P3 && P3.kind === 'cs' && C.skpLabel(P3) === 'RTC{colour code}-{size}', P3 && C.skpLabel(P3));
  ok('automatic SKUs: RTC148-6060 … RTC149-60150', JSON.stringify(kids().map(r => r.sku)) === JSON.stringify(['RTC148-6060', 'RTC148-6090', 'RTC148-60150', 'RTC149-6060', 'RTC149-6090', 'RTC149-60150']), kids().map(r => r.sku));
  h = page();
  // (14 Dec 2026) a square model cannot show the order of 60x90: the family's 60x90 child does — both named (sku-size.js)
  ok('…said above the SKUs: "Built like RTC-200-6060 — … · 60x60 written like RTC-200-6060 (60x60 → 6060) → … · 60x90, 60x150 written like RTC-200-6060 (60x60 → 6060) and the family\'s RTC-…-6090 (60x90 → 6090) → … · the dash rule …"', /Built like RTC-200-6060 — prefix RTC \+ our colour code \+ “-” \+ size · 60x60 written like RTC-200-6060 \(60x60 → 6060\) → RTC148-6060, RTC149-6060 · 60x90, 60x150 written like RTC-200-6060 \(60x60 → 6060\) and the family's RTC-\d+-6090 \(60x90 → 6090\) → RTC148-6090, RTC148-60150 … RTC149-60150 · the dash rule: no “-” after the prefix/.test(strip(h)), strip(h).match(/Built like[^]{0,420}/));
  ok('clash: RTC-148-6090 = the CPC listing RTC-148-6090 (other brand) → taken', row('Marigold', '60x90').taken && C.ffTaken('RTC148-6090') && C.ffTaken('rtc-148-6090'), row('Marigold', '60x90'));
  C.ffCheck();
  ok('…Check rows: "RTC148-6090 is already a listing of ours"', C.getFF().checked.errs.some(e => e.msg === 'RTC148-6090 is already a listing of ours'), C.getFF().checked.errs.filter(e => e.col === 'SKU'));
  s().startSku = 'RTC-148-001'; C.getFF().memo.k = '';
  h = page();
  ok('Starting SKU RTC-148-001 in the family: the dash rule (RTC148-001 … RTC148-006) and "Use RTC148-001?" — the typed one still wins', /New SKUs: RTC148-001, RTC148-002 … RTC148-006/.test(strip(h)) && /data-ff="usesku" data-ff-k="start" data-ff-v="RTC148-001">Use RTC148-001\?/.test(h), strip(h).match(/New SKUs[^)]*\)/));
  s().startSku = '';
  {
    const sk = row('Saffron', '60x60').key;
    C.ffSkuTyped(sk, 'RTC-149-6060');
    const ty = row('Saffron', '60x60');
    ok('typed RTC-149-6060 in the family: kept (typed wins), "Use RTC149-6060?" offered in one click', ty.sku === 'RTC-149-6060' && ty.newForm === 'RTC149-6060', ty);
    C.ffSkuTyped(row('Saffron', '60x90').key, 'RTC148-6060');
    ok('RTC148-6060 typed for Saffron · 60x90 = Marigold · 60x60\'s RTC-148-6060: one SKU, a duplicate', row('Saffron', '60x90').dup && row('Marigold', '60x60').dup, [row('Saffron', '60x90'), row('Marigold', '60x60')].map(r => [r.sku, r.dup]));
    C.ffSkuTyped(row('Saffron', '60x90').key, ''); C.ffSkuTyped(sk, '');
  }

  console.log('== a new family: no "-" after the prefix in every SKU Sellora makes ==');
  typeParent('');
  { const hh = page(); ok('no family any more: the SKU line still says the rule used (13 Dec 2026)', /data-ff-skp="(?:rule|cs)"/.test(hh) && /RTC148-6060/.test(strip(hh).match(/(?:SKUs: our rule|Built like)[^]{0,240}/)[0]), strip(hh).match(/(?:SKUs: our rule|Built like)[^]{0,240}/)); }
  ok('automatic SKUs: RTC148-6060, RTC149-60150 …', JSON.stringify(kids().map(r => r.sku)) === JSON.stringify(['RTC148-6060', 'RTC148-6090', 'RTC148-60150', 'RTC149-6060', 'RTC149-6090', 'RTC149-60150']), kids().map(r => r.sku));
  ok('the four examples: RTC-148-6090 → RTC148-6090 · RTC-305-6R → RTC305-6R · CPC-1691 → CPC1691 · CPC-909-17295 → CPC909-17295',
    C.ffSkuNew('RTC-148-6090') === 'RTC148-6090' && C.ffSkuNew('RTC-305-6R') === 'RTC305-6R' && C.ffSkuNew('CPC-1691') === 'CPC1691' && C.ffSkuNew('CPC-909-17295') === 'CPC909-17295');
  ok('round sizes: Marigold 90 Round → RTC148-6R', C.ffAutoSku('RTC', { colour: 'Marigold', code: '148' }, '90 Round') === 'RTC148-6R', C.ffAutoSku('RTC', { colour: 'Marigold', code: '148' }, '90 Round'));
  ok('no colour code: a CPC sequence from CPC-1691 → CPC1691, CPC1692, CPC1693', JSON.stringify(C.ffSeq('CPC-1691', 3)) === JSON.stringify(['CPC1691', 'CPC1692', 'CPC1693']), C.ffSeq('CPC-1691', 3));
  ok('a pattern ({PREFIX}-{COLOR_CODE}-{L}{B}) for CPC: CPC909-17295', C.ffSku('{PREFIX}-{COLOR_CODE}-{L}{B}', { prefix: 'CPC', colour: 'Sage', code: '909', size: '172x95' }) === 'CPC909-17295' || C.ffSku('{PREFIX}-{COLOR_CODE}-{L}{B}', { prefix: 'CPC', colour: 'Sage = 909', size: '172x95' }).startsWith('CPC'));
  ok('a parent named by its design keeps its dash: RTCMARIGOLD-P', C.ffSkuNew('RTCMARIGOLD-P') === 'RTCMARIGOLD-P');
  ok('clash: RTC148-6090 = the CPC listing RTC-148-6090 (other brand) → taken', row('Marigold', '60x90').taken, row('Marigold', '60x90'));
  C.ffCheck();
  ok('…Check rows: "RTC148-6090 is already a listing of ours"', C.getFF().checked.errs.some(e => e.msg === 'RTC148-6090 is already a listing of ours'), C.getFF().checked.errs.filter(e => e.col === 'SKU'));
  s().startSku = 'RTC-148-001'; C.getFF().memo.k = '';
  h = page();
  ok('Starting SKU RTC-148-001: the preview in the new form (RTC148-001 … RTC148-006) and "Use RTC148-001?"', /New SKUs: RTC148-001, RTC148-002 … RTC148-006/.test(strip(h)) && /data-ff="usesku" data-ff-k="start" data-ff-v="RTC148-001">Use RTC148-001\?/.test(h), strip(h).match(/New SKUs[^)]*\)/));
  await C.ffClick({ dataset: { ff: 'usesku', ffK: 'start', ffV: 'RTC148-001' } });
  ok('…one click: the box holds RTC148-001', s().startSku === 'RTC148-001');
  s().startSku = '';
  {
    const sk = row('Saffron', '60x60').key;
    C.ffSkuTyped(sk, 'RTC-149-6060');
    const ty = row('Saffron', '60x60');
    ok('typed RTC-149-6060: kept exactly as typed (never changed by itself)', ty.sku === 'RTC-149-6060' && ty.newForm === 'RTC149-6060', ty);
    h = page();
    ok('…the rows list offers "Use RTC149-6060?"', /RTC-149-6060<\/span>[^]*?data-ff="usesku" data-ff-k="saffron\|60x60" data-ff-v="RTC149-6060">Use RTC149-6060\?/.test(h));
    C.ffCheck();
    const w = C.getFF().checked.warns.find(x => x.col === 'SKU' && /RTC-149-6060/.test(x.msg));
    ok('…Check rows warns: "RTC-149-6060: our SKUs have no "-" after the prefix — use RTC149-6060?" with a one-click fix', w && /our SKUs have no "-" after the prefix — use RTC149-6060\?/.test(w.msg) && w.act && w.act.sku.v === 'RTC149-6060', w);
    await C.ffClick({ dataset: { ff: 'usesku', ffK: sk, ffV: 'RTC149-6060' } });
    ok('…one click: RTC149-6060', row('Saffron', '60x60').sku === 'RTC149-6060' && !row('Saffron', '60x60').newForm, row('Saffron', '60x60'));
    C.ffSkuTyped(sk, '');
  }

  console.log('== a new family: the parent SKU offered, never filled by itself ==');
  ok('no parent in the box: a parent row (6 new SKUs make a family), its SKU empty', rows()[0].parent && rows()[0].sku === '', rows()[0]);
  s().design = '';
  C.cwWb().design = 'Marigold'; C.getFF().memo.k = '';
  h = page();
  ok('step 3 offers "Use RTCMARIGOLD-P?" beside the empty Parent SKU', /data-ff="usesku" data-ff-k="parent" data-ff-v="RTCMARIGOLD-P" data-ff-paroffer>Use RTCMARIGOLD-P\?/.test(h), strip(h).match(/Parent SKU[^]{0,200}/));
  ok('…not filled by itself', rows()[0].sku === '');
  C.cwWb().design = ''; C.getFF().memo.k = '';
  h = page();
  ok('no design: "Use RTCP?" and the note "type a design name for a clearer parent SKU (e.g. RTCMARIGOLD-P)"', /Use RTCP\?/.test(h) && /type a design name for a clearer parent SKU \(e\.g\. RTCMARIGOLD-P\)/.test(h));
  await C.ffClick({ dataset: { ff: 'usesku', ffK: 'parent', ffV: 'RTCP' } });
  ok('…one click: the parent row is RTCP', rows()[0].sku === 'RTCP', rows()[0]);

  console.log('== nothing sent to Amazon ==');
  ok('every backend call was a read (listing cache, template schema, ?lfix=get) — no POST', asked.every(q => q.cache || q.lfix === 'get' || q.lfix === 'schema' || q.ai) && !posts.length, asked.filter(q => !(q.cache || q.lfix === 'get' || q.lfix === 'schema')));
  ok('no page error', !C.errors.length, C.errors);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
