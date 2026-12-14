/* Create Listing → Existing listing — THREE FIXES (12 Dec 2026, 3rd; every category, both brands):
 *   1. COPIED VALUES IN THE TEMPLATE'S WORDS (src/app/listing/template-words.js tpw*): a listing read from Amazon holds its internal values —
 *      Skip Offer false → No, Batteries false → No, Dangerous Goods not_applicable → Not Applicable, Item Weight Unit pounds → Pounds, gift
 *      wrap true → Yes, a tax code in lower case → the list's, IN → India, a code in brackets (tote-bags → "… (tote-bags)"). An internal id
 *      (Shipping Template legacy-template-id) is never copied: the family's value when it is the template's, else asked in "Fill for all
 *      rows" with the template's list; the choice is remembered per brand + product type ("as chosen last time", changeable). Any other
 *      copied value not in the list: asked, its closest value one click away.
 *   2. EVERY RED ERROR HAS A BOX (flat-file.js ffBoxOf / ffNoBox / "Go to the box"): every red line of Check rows, on every family here.
 *   3. NEW SKUs CONTINUE THE FAMILY'S OWN PATTERN (src/app/listing/sku-pattern.js skp*): R-TBG-503…508 → R-TBG-509…514, numbers used on
 *      either brand skipped, a gap in the family never filled; a prefix-colour-size family (CPC-905-6060) keeps its form and dashes; no clear
 *      pattern → our automatic SKUs, said; a Starting SKU or a typed SKU wins; step 2's single SKU follows the pattern too.
 *   Tote bag (Ridhi), tablecloth (CPC), rug (Ridhi). Nothing is sent to Amazon.
 *   node tests/create-template-words-test.js */
const { setup } = require('./stock-import-test.js');
const { tablecloth2 } = require('./tablecloth2-fixture.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 900) : '')); } };
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const wait = ms => new Promise(r => setTimeout(r, ms));
const file = (name, b) => ({ name, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) });

const MK = '[marketplace_id=ATVPDKIKX0DER]', ITK = `item_type_keyword${MK}#1.value`, SHIP = `merchant_shipping_group${MK}#1.value`;
const SHIP_LIST = ['Migrated Template', 'Prime Shipping', 'RIDHI shipping', 'SMOOTH', 'US Template'];
const TOTE_ITK = 'Clothing, Shoes & Jewelry > Women > Handbags & Wallets > Totes (tote-bags)';
const RUG_ITK = 'Home & Kitchen > Home Décor Products > Area Rugs (area-rugs)';
const tplOf = (pt, itk, brands) => new Uint8Array(tablecloth2({ pt, brands: brands || ['Ridhi'], valid: { [ITK]: [itk], [SHIP]: SHIP_LIST } }));

// Amazon's attributes of a listing, as ?lfix=get answers them (its internal values)
const attrsOf = (o) => Object.assign({
  item_name: [{ value: o.t || 'A title' }], color: [{ value: o.colour || 'Rust' }], size: [{ value: o.size || '16x18' }],
  skip_offer: [{ value: false, marketplace_id: 'ATVPDKIKX0DER' }],
  merchant_shipping_group: [{ value: o.ship || 'legacy-template-id', marketplace_id: 'ATVPDKIKX0DER' }],
  batteries_required: [{ value: false, marketplace_id: 'ATVPDKIKX0DER' }],
  supplier_declared_dg_hz_regulation: [{ value: 'not_applicable', marketplace_id: 'ATVPDKIKX0DER' }],
  item_weight: [{ value: 0.6, unit: 'pounds', marketplace_id: 'ATVPDKIKX0DER' }],
  gift_options: [{ can_be_messaged: false, can_be_wrapped: true, marketplace_id: 'ATVPDKIKX0DER' }],
  product_tax_code: [{ value: o.tax || 'a_gen_notax' }],
  country_of_origin: [{ value: 'IN', marketplace_id: 'ATVPDKIKX0DER' }],
  condition_type: [{ value: 'new_new', marketplace_id: 'ATVPDKIKX0DER' }],
  item_type_keyword: [{ value: o.itk || 'tote-bags', marketplace_id: 'ATVPDKIKX0DER' }],
}, o.more || {});

/** A family in our listing cache: { P (parent SKU), kids: [[sku, colour, size, o]] } → items + Amazon's attributes per SKU */
function famOf(pt, brand, P, kids, word) {
  const items = { [P]: { lvl: 'parent', pt, theme: 'COLOR/SIZE', t: `${brand === 'CPC' ? 'CPC' : 'Ridhi'} ${word}`, bl: [] } }, attrs = {};
  kids.forEach(([sku, colour, size, o]) => {
    items[sku] = { pt, psku: P, theme: 'COLOR/SIZE', t: `${brand === 'CPC' ? 'CPC' : 'Ridhi'} ${colour} Hand Block Print Cotton ${word} ${size} Inch`, bl: ['One.', 'Two.', 'Three.', 'Four.', 'Five.'], va: { color: colour, size, material: 'Cotton' } };
    attrs[sku] = attrsOf(Object.assign({ colour, size, t: items[sku].t }, o || {}));
  });
  return { items, attrs };
}
async function open(o) {
  const asked = [], posts = [];
  const all = Object.assign({}, ...o.fams.map(f => f.attrs));
  const ba = async q => { asked.push(q); if (q.lfix === 'get' && all[q.sku]) return { ok: true, productType: o.pt, attributes: JSON.parse(JSON.stringify(all[q.sku])) }; return {}; };
  const items = { SP: {}, CPC: {} };
  o.fams.forEach(f => Object.assign(items[f.brand || 'SP'], f.items));
  Object.entries(o.more || {}).forEach(([b, x]) => Object.assign(items[b], x));
  const C = await setup({ tab: 'clone', items, ba, store: o.store, local: o.local, post: async (...a) => { posts.push(a); return { ok: false }; } });
  if (o.tpl) await C.ffTemplateUpload(file(`${o.pt}.xlsm`, o.tpl));
  const CL = C.getCL();
  CL.step = 2; CL.src = o.src;
  await C.clClone(o.src); await wait(20);
  if (o.readAll !== false) await C.clReadAll();
  Object.assign(C.cwWb(), Object.assign({ material: '100% Cotton', price: '39.99' }, o.wb));
  C.cwSync();
  Object.assign(C.ffS(), { exempt: true, fulfil: 'FBA' });
  CL.step = 3;
  if (C.fpEnsure) { await C.fpEnsure(); await wait(10); }
  C.getFF().memo.k = '';
  return { C, CL, asked, posts };
}
const kidsOf = C => (C.getFF().memo.k = '', C.ffRows().filter(r => !r.parent && !r.imp));
const tplNow = C => C.getFF().tpl[String(C.getCL().pt || "").toUpperCase()];
const colOf = (C, re) => tplNow(C).cols.find(c => re.test(c.name.replace(/\[[^\]]*\]/g, '')) && !/A2Q3Y263D00KWC|A1AM78C64UM0Y8|audience=B2B/.test(c.name));
const cellOf = (C, r, re) => { const t = tplNow(C), rows = C.ffRows(), cells = C.ffCells(r, t, C.ffAttrPlain(), C.ffParentOf(rows)); return cells[t.cols.indexOf(colOf(C, re))]; };
const page = C => { C.clDraw(); return C.el('clPane').innerHTML; };
const panel = h => (h.match(/id="ffFillAll"[\s\S]*$/) || [''])[0];
const entry = (h, name) => { const at = h.indexOf(`data-ff-fa="${name}"`); return at < 0 ? '' : h.slice(at, h.indexOf('</label>', at) + 8); };
const need = h => (h.match(/data-ff-need-grid>[\s\S]*?(?=<details class="ff-fa-auto"|$)/) || [''])[0];
// every red line of Check rows has a box (ffNoBox) — said with the lines that have none
const boxes = (C, tag) => { C.ffCheck(); const no = C.ffNoBox(); ok(`${tag}: every red line of Check rows has a box (${C.getFF().checked.errs.length} red lines)`, no.length === 0, no.map(e => `${e.col}: ${e.msg}`)); return C.getFF().checked.errs; };

(async () => {
  console.log('== the conversion (tpwWord): Amazon\'s internal values → the template\'s words ==');
  {
    const { C } = await open({ pt: 'TABLECLOTH', src: 'CPC043-6R', fams: [], readAll: false, wb: { brandName: 'CPC', product: 'Tablecloth', colours: 'Sage = 909', sizes: '60x60' } });
    const yn = { name: 'x', valid: ['Yes', 'No'] }, unit = { name: 'item_weight#1.unit', valid: ['Grams', 'Kilograms', 'Pounds', 'Centimetres'] }, dg = { name: 'dg#1.value', valid: ['GHS', 'Not Applicable', 'Unknown'] };
    const w = (c, v) => (C.tpwWord(c, v) || {}).v;
    ok('false → No, true → Yes, "false" → No', w(yn, false) === 'No' && w(yn, true) === 'Yes' && w(yn, 'false') === 'No');
    ok('a template that writes True / False keeps its own wording', w({ name: 'x', valid: ['True', 'False'] }, false) === 'False');
    ok('not_applicable → Not Applicable', w(dg, 'not_applicable') === 'Not Applicable');
    ok('pounds → Pounds · centimeters → Centimetres · lbs → Pounds', w(unit, 'pounds') === 'Pounds' && w(unit, 'centimeters') === 'Centimetres' && w(unit, 'lbs') === 'Pounds');
    ok('a code in brackets: tote-bags → "… Totes (tote-bags)"', w({ name: 'itk', valid: [TOTE_ITK] }, 'tote-bags') === TOTE_ITK);
    ok('IN → India', w({ name: 'country_of_origin#1.value', valid: ['United States', 'India'] }, 'IN') === 'India');
    const id = C.tpwWord({ name: SHIP, valid: SHIP_LIST }, 'legacy-template-id');
    ok('legacy-template-id: an internal id — no word, never copied', id && !id.v && id.id && id.raw === 'legacy-template-id', id);
    ok('ids: a UUID, a long hex, lower-case-words-with-dashes; not "Hand Block Printed", not "RTC-148-6090"', C.tpwIsId('0e7d3f55-1c40-4b8e-9a3e-5f2b9c6d7a10') && C.tpwIsId('a3f9c0d1e2b3c4d5e6') && C.tpwIsId('legacy-template-id') && !C.tpwIsId('Hand Block Printed') && !C.tpwIsId('RTC-148-6090'));
    const odd = C.tpwWord({ name: 'product_tax_code#1.value', valid: ['A_GEN_NOTAX', 'A_GEN_TAX'] }, 'A_GEN_NOTAXX');
    ok('a value not in the list: no word, its closest offered (A_GEN_NOTAXX → A_GEN_NOTAX)', odd && !odd.v && !odd.id && odd.near === 'A_GEN_NOTAX', odd);
    ok('a free-text column keeps the copied value', w({ name: 'model_name#1.value' }, 'Marigold') === 'Marigold');
  }

  console.log('== 1 · Ridhi tote bag: every attribute read from Amazon, a family numbered R-TBG-503 … 508 ==');
  const TOTE = famOf('TOTE_BAG', 'SP', 'R-TBG-P', ['Rust', 'Olive', 'Navy', 'Mustard', 'Teal', 'Plum'].map((c, i) => [`R-TBG-50${3 + i}`, c, '16x18']), 'Tote Bag');
  const toteOpen = extra => open(Object.assign({ pt: 'TOTE_BAG', src: 'R-TBG-508', fams: [TOTE], tpl: tplOf('TOTE_BAG', TOTE_ITK),
    wb: { brandName: 'Ridhi', product: 'Tote Bag', colours: 'Sage = 566\nCoral = 567\nIvory = 568', sizes: '16x18\n15x17' } }, extra || {}));
  let X = await toteOpen();
  {
    const { C, CL } = X;
    ok('the copy holds Amazon\'s attributes (Skip Offer false, Shipping Template legacy-template-id)', CL.readAll && CL.attrs.skip_offer[0].value === false && CL.attrs.merchant_shipping_group[0].value === 'legacy-template-id', CL.attrs.skip_offer);
    const kids = kidsOf(C), r = kids[0];
    ok('6 new rows under R-TBG-P', kids.length === 6 && C.fpLive() && C.fpLive().sku === 'R-TBG-P', kids.map(k => k.sku));
    ok('Skip Offer: false → No', cellOf(C, r, /^skip_offer#1\.value$/) === 'No', cellOf(C, r, /^skip_offer#1\.value$/));
    ok('Are batteries required?: false → No', cellOf(C, r, /^batteries_required#1\.value$/) === 'No', cellOf(C, r, /^batteries_required#1\.value$/));
    ok('Dangerous Goods: not_applicable → Not Applicable', cellOf(C, r, /^supplier_declared_dg_hz_regulation#1\.value$/) === 'Not Applicable');
    ok('Item Weight 0.6 pounds → 0.6 · Pounds (the number in the value column, the unit word in the unit column)', cellOf(C, r, /^item_weight#1\.value$/) === '0.6' && cellOf(C, r, /^item_weight#1\.unit$/) === 'Pounds',
      [cellOf(C, r, /^item_weight#1\.value$/), cellOf(C, r, /^item_weight#1\.unit$/)]);
    ok('Gift wrap true → Yes · Gift message false → No', cellOf(C, r, /^gift_options#1\.can_be_wrapped$/) === 'Yes' && cellOf(C, r, /^gift_options#1\.can_be_messaged$/) === 'No');
    ok('Product Tax Code a_gen_notax → A_GEN_NOTAX', cellOf(C, r, /^product_tax_code#1\.value$/) === 'A_GEN_NOTAX', cellOf(C, r, /^product_tax_code#1\.value$/));
    ok('Country of Origin IN → India · Condition new_new → New · Item Type Keyword tote-bags → its label', cellOf(C, r, /^country_of_origin#1\.value$/) === 'India' && cellOf(C, r, /^condition_type#1\.value$/) === 'New' && cellOf(C, r, /^item_type_keyword#1\.value$/) === TOTE_ITK,
      [cellOf(C, r, /^country_of_origin#1\.value$/), cellOf(C, r, /^condition_type#1\.value$/), cellOf(C, r, /^item_type_keyword#1\.value$/)]);
    ok('Shipping Template: legacy-template-id is NOT copied (the family is legacy-template-id too) — empty, asked', cellOf(C, r, /^merchant_shipping_group#1\.value$/) === '', cellOf(C, r, /^merchant_shipping_group#1\.value$/));
    ok('…no other marketplace\'s column gets a copied value (BR / MX Shipping Template empty)', tplNow(C).cols.filter(c => /^merchant_shipping_group\[marketplace_id=A/.test(c.name)).every(c => !C.ffCells(r, tplNow(C), C.ffAttrPlain(), 'R-TBG-P')[tplNow(C).cols.indexOf(c)]));
    let h = page(C);
    const sh = entry(panel(h), SHIP);
    ok('Fill for all rows: Shipping Template (US) is asked (needs you), red, the template\'s list in its box', !!sh && need(panel(h)).includes(`data-ff-fa="${SHIP}"`) && panel(h).includes(`is-red" data-ff-fa="${SHIP}"`) && /data-ff-combo=/.test(sh) && C.ffComboList(SHIP).join('|') === SHIP_LIST.join('|'), sh.slice(0, 300));
    ok('…the note: "The copied listing has “legacy-template-id” — Amazon\'s own id, not one of these: choose one (remembered for Ridhi tote bags)"', /The copied listing has “legacy-template-id” — Amazon's own id, not one of these: choose one \(remembered for Ridhi tote bags\)/.test(strip(sh)), strip(sh));
    ok('…"You need to fill" names it', /You need to fill:.*Shipping Template \(US\)/.test(strip(h)), strip(h).match(/You need to fill:[^✓]{0,200}/));
    const sk = entry(panel(h), colOf(C, /^skip_offer#1\.value$/).name);
    ok('Skip Offer has a box (Filled automatically): "No", "copied “false” → No"', !!sk && /value="No"/.test(sk) && /copied “false” → No/.test(strip(sk)), strip(sk));
    const errs = boxes(C, 'tote bag');
    const se = errs.find(e => e.col === SHIP);
    ok('Check rows: "Shipping Template (US): the copied listing\'s "legacy-template-id" is Amazon\'s own id … choose one in "Fill for all rows""', se && /Shipping Template \(US\): the copied listing's "legacy-template-id" is Amazon's own id, not one of the template's values — choose one in "Fill for all rows"/.test(se.msg), errs.map(e => e.msg));
    ok('…no red line about Skip Offer, batteries, Dangerous Goods, units, gift options, tax code (they are the template\'s words now)', !errs.some(e => /skip_offer|batteries|dg_hz|item_weight|gift_options|product_tax_code|country_of_origin/.test(e.col)), errs.map(e => e.col));
    h = page(C);
    ok('…its line has "Go to the box"', new RegExp(`data-ff="gobox" data-ff-c="${SHIP.replace(/[[\]]/g, '\\$&')}"`).test(h));
    ok('"Go to the box": it is in the open "needs you" part', C.ffGoBox(SHIP) === 'need');
    // the person picks RIDHI shipping in the box
    C.ffComboCommit({ dataset: { ffCombo: SHIP }, value: 'RIDHI shipping', defaultValue: '' });
    await wait(5);
    ok('picked RIDHI shipping → every row has it', kidsOf(C).every(k => cellOf(C, k, /^merchant_shipping_group#1\.value$/) === 'RIDHI shipping'));
    const key = 'Ridhi|TOTE_BAG|merchant_shipping_group#1.value|legacy-template-id';
    ok('…remembered for Ridhi tote bags (this browser and the team\'s history/tplwords)', JSON.parse(C.local.get('sellora.tpw.picks') || '{}')[key].v === 'RIDHI shipping' && C.store['history/tplwords'] && C.store['history/tplwords'].picks[key].v === 'RIDHI shipping',
      [C.local.get('sellora.tpw.picks'), Object.keys(C.store)]);
    const errs2 = boxes(C, 'tote bag, shipping chosen');
    ok('…Check rows: no red line about the Shipping Template any more', !errs2.some(e => e.col === SHIP), errs2.map(e => e.msg));

    console.log('== 3 · the family\'s SKUs: R-TBG-### → R-TBG-509 … 514 ==');
    const P = C.skpPattern();
    ok('pattern: a running number, R-TBG-###, last R-TBG-508, 6 of 6 children', P && P.kind === 'run' && C.skpLabel(P) === 'R-TBG-###' && P.lastSku === 'R-TBG-508' && P.n === 6 && P.of === 6, P);
    ok('new rows in row order: R-TBG-509 … R-TBG-514 (the dash kept)', JSON.stringify(kidsOf(C).map(k => k.sku)) === JSON.stringify(['R-TBG-509', 'R-TBG-510', 'R-TBG-511', 'R-TBG-512', 'R-TBG-513', 'R-TBG-514']), kidsOf(C).map(k => k.sku));
    h = page(C);
    // (13 Dec 2026) the line says which SKU the new ones are built like, and the rule
    ok('said above the SKUs: "Built like R-TBG-508 — a running number in the family\'s form: R-TBG-### (last R-TBG-508; 6 of 6 children) → new: R-TBG-509, R-TBG-510 … R-TBG-514"', /Built like R-TBG-508 — a running number in the family's form: R-TBG-### \(last R-TBG-508; 6 of 6 children\) → new: R-TBG-509, R-TBG-510 … R-TBG-514/.test(strip(h)), strip(h).match(/Built like[^]{0,160}/));
    ok('never RTB566-156187 (prefix + colour code + size)', !kidsOf(C).some(k => /^RTB/.test(k.sku)));
    ok('no "Use …?" offer, no "-" warning in the family', !kidsOf(C).some(k => k.newForm) && !C.getFF().checked.warns.some(w => /no "-" after the prefix/.test(w.msg)));
    // a SKU typed in a row wins; the others still continue the family
    const k2 = kidsOf(C)[1].key;
    C.ffSkuTyped(k2, 'R-TBG-700');
    ok('a SKU typed for row 2 (R-TBG-700) wins; the rest: R-TBG-509, R-TBG-510 …', JSON.stringify(kidsOf(C).map(k => k.sku)) === JSON.stringify(['R-TBG-509', 'R-TBG-700', 'R-TBG-510', 'R-TBG-511', 'R-TBG-512', 'R-TBG-513']), kidsOf(C).map(k => k.sku));
    C.ffSkuTyped(k2, '');
    // the Starting SKU overrides
    C.ffS().startSku = 'R-TBG-600';
    C.ffClick({ dataset: { ff: 'seqapply' } });
    ok('Starting SKU R-TBG-600 + Apply: R-TBG-600 … R-TBG-605 (its own form)', JSON.stringify(kidsOf(C).map(k => k.sku)) === JSON.stringify(['R-TBG-600', 'R-TBG-601', 'R-TBG-602', 'R-TBG-603', 'R-TBG-604', 'R-TBG-605']), kidsOf(C).map(k => k.sku));
    h = page(C);
    ok('…the line says the rows are typed (yours win)', /Built like R-TBG-508[^]*the rows' SKUs are typed \(yours win\)/.test(strip(h)), strip(h).match(/Built like[^]{0,200}/));
    C.ffS().skus = ''; C.ffS().startSku = '';
    // step 2's single SKU
    Object.assign(CL, { colour: 'Sage', size: '16x18' });
    const sg = C.clSkuSuggest();
    ok('step 2: the new SKU suggested like the Copy-from SKU: R-TBG-509 ("built like R-TBG-508: a running number R-TBG-### (last R-TBG-508)")', sg && sg.sku === 'R-TBG-509' && /built like R-TBG-508: a running number R-TBG-### \(last R-TBG-508\)/.test(sg.why) && !sg.taken, sg);
    ok('nothing sent to Amazon: only reads', X.asked.every(q => q.cache || q.lfix === 'get' || q.lfix === 'schema' || q.ai) && !X.posts.length, X.asked.filter(q => !(q.cache || q.lfix === 'get' || q.lfix === 'schema')));
    ok('no page error', !C.errors.length, C.errors);
  }

  console.log('== the Shipping Template next time: "as chosen last time", changeable ==');
  {
    const Y = await toteOpen({ store: X.C.store, local: new Map(X.C.local) }), C = Y.C;
    const r = kidsOf(C)[0];
    ok('filled with RIDHI shipping by itself', cellOf(C, r, /^merchant_shipping_group#1\.value$/) === 'RIDHI shipping', cellOf(C, r, /^merchant_shipping_group#1\.value$/));
    let h = page(C), sh = entry(panel(h), SHIP);
    ok('…in its box, labelled "as chosen last time" (Filled automatically — changeable)', /as chosen last time/.test(strip(sh)) && /value="RIDHI shipping"/.test(sh) && !need(panel(h)).includes(`data-ff-fa="${SHIP}"`), strip(sh));
    boxes(C, 'tote bag, next time');
    ok('…no red line about it', !C.getFF().checked.errs.some(e => e.col === SHIP));
    C.ffComboCommit({ dataset: { ffCombo: SHIP }, value: 'SMOOTH', defaultValue: 'RIDHI shipping' });
    ok('changed to SMOOTH → the rows, and remembered instead', kidsOf(C).every(k => cellOf(C, k, /^merchant_shipping_group#1\.value$/) === 'SMOOTH') && JSON.parse(C.local.get('sellora.tpw.picks'))['Ridhi|TOTE_BAG|merchant_shipping_group#1.value|legacy-template-id'].v === 'SMOOTH');
    ok('the pick is per brand + product type: a CPC tote bag would not use it', !Object.keys(JSON.parse(C.local.get('sellora.tpw.picks'))).some(k => /^CPC\|/.test(k)));
  }

  console.log('== the family\'s own Shipping Template: most children use one of the template\'s values ==');
  {
    const F2 = famOf('TOTE_BAG', 'SP', 'R-TBG-P', ['Rust', 'Olive', 'Navy', 'Mustard', 'Teal', 'Plum'].map((c, i) => [`R-TBG-50${3 + i}`, c, '16x18', { ship: i < 4 ? 'US Template' : 'legacy-template-id' }]), 'Tote Bag');
    const Z = await open({ pt: 'TOTE_BAG', src: 'R-TBG-508', fams: [F2], tpl: tplOf('TOTE_BAG', TOTE_ITK), wb: { brandName: 'Ridhi', product: 'Tote Bag', colours: 'Sage = 566', sizes: '16x18\n15x17' } }), C = Z.C;
    const r = kidsOf(C)[0];
    ok('the copied SKU has legacy-template-id; 4 of its 6 children "US Template" → US Template', cellOf(C, r, /^merchant_shipping_group#1\.value$/) === 'US Template', cellOf(C, r, /^merchant_shipping_group#1\.value$/));
    const h = page(C), sh = entry(panel(h), SHIP);
    ok('…labelled "from the family: 4 of 6", changeable', /from the family: 4 of 6/.test(strip(sh)), strip(sh));
    boxes(C, 'tote bag, the family\'s template');
  }

  console.log('== a gap: numbers used on either brand are skipped; a gap inside the family is never filled ==');
  {
    const F3 = famOf('TOTE_BAG', 'SP', 'R-TBG-P', [['R-TBG-501', 'Rust'], ['R-TBG-502', 'Olive'], ['R-TBG-505', 'Navy'], ['R-TBG-506', 'Mustard'], ['R-TBG-507', 'Teal'], ['R-TBG-508', 'Plum']].map(([s, c]) => [s, c, '16x18']), 'Tote Bag');
    const G = await open({ pt: 'TOTE_BAG', src: 'R-TBG-508', fams: [F3], tpl: tplOf('TOTE_BAG', TOTE_ITK), more: { CPC: { 'R-TBG-510': { t: 'CPC tote', pt: 'TOTE_BAG' } }, SP: { 'R-TBG-512': { t: 'Ridhi other tote', pt: 'TOTE_BAG' } } },
      wb: { brandName: 'Ridhi', product: 'Tote Bag', colours: 'Sage = 566\nCoral = 567\nIvory = 568', sizes: '16x18\n15x17' } }), C = G.C;
    ok('R-TBG-510 (a CPC listing) and R-TBG-512 (another Ridhi listing) skipped; 503 / 504 never filled: 509, 511, 513, 514, 515, 516', JSON.stringify(kidsOf(C).map(k => k.sku)) === JSON.stringify(['R-TBG-509', 'R-TBG-511', 'R-TBG-513', 'R-TBG-514', 'R-TBG-515', 'R-TBG-516']), kidsOf(C).map(k => k.sku));
    ok('…none of them taken or a duplicate', kidsOf(C).every(k => !k.taken && !k.dup));
    boxes(C, 'tote bag with a gap');
  }

  console.log('== 2 · CPC tablecloth: a prefix-colour-size family, its own Shipping Template list ==');
  {
    const CPCF = famOf('TABLECLOTH', 'CPC', 'CPC-MG-P', [['CPC-905-6060', 'Rose', '60x60'], ['CPC-905-6090', 'Rose', '60x90'], ['CPC-906-6060', 'Lime', '60x60'], ['CPC-906-6090', 'Lime', '60x90']], 'Tablecloth');
    CPCF.brand = 'CPC';
    const T = await open({ pt: 'TABLECLOTH', src: 'CPC-905-6060', fams: [CPCF], wb: { brandName: 'CPC', product: 'Tablecloth', colours: 'Sage = 909\nRose = 905', sizes: '60x60\n60x90\n60x120' } }), C = T.C;
    const P = C.skpPattern();
    // (13 Dec 2026) built like the Copy-from SKU CPC-905-6060 with the dash rule: no "-" right after the prefix (it reverses 12 Dec 2026's family form)
    ok('pattern: prefix + colour code + "-" + size, CPC{colour code}-{size} (built like CPC-905-6060)', P && P.kind === 'cs' && C.skpLabel(P) === 'CPC{colour code}-{size}', P && C.skpLabel(P));
    const skus = kidsOf(C).map(k => k.sku);
    ok('new rows: the dash rule — CPC909-6060, CPC909-6090, CPC909-60120, CPC905-60120 (Rose = the family\'s 905)', JSON.stringify(skus) === JSON.stringify(['CPC909-6060', 'CPC909-6090', 'CPC909-60120', 'CPC905-60120']), skus);
    ok('…the copied listing\'s legacy-template-id is not copied: CPC\'s Shipping Template asked (its list: India template, Migrated Template)', cellOf(C, kidsOf(C)[0], /^merchant_shipping_group#1\.value$/) === '' && C.ffComboList(SHIP).join('|') === 'India template|Migrated Template');
    ok('…the Ridhi tote bag pick is not used here (another brand and product type)', !/as chosen last time/.test(strip(entry(panel(page(C)), SHIP))));
    boxes(C, 'CPC tablecloth');
    C.ffClick({ dataset: { ff: 'usev', ffC: SHIP, ffV: 'Migrated Template' } });
    ok('picked Migrated Template (a one-click value) → remembered for CPC tablecloths', JSON.parse(C.local.get('sellora.tpw.picks'))['CPC|TABLECLOTH|merchant_shipping_group#1.value|legacy-template-id'].v === 'Migrated Template');
    const e2 = boxes(C, 'CPC tablecloth, shipping chosen');
    ok('…no Shipping Template red line', !e2.some(e => e.col === SHIP));
  }

  console.log('== Ridhi rug: no clear SKU pattern; a copied value not in the list ==');
  {
    const RUGF = famOf('RUG', 'SP', 'RUG-HOME-P', [['BLUE-RUG-A', 'Blue', '24x36', { tax: 'A_GEN_NOTAXX', itk: 'rugs-wrong' }], ['RRG-OLD-X', 'Grey', '24x36', { tax: 'A_GEN_NOTAXX' }], ['RUG2024', 'Sand', '36x60', { tax: 'A_GEN_NOTAXX' }]], 'Area Rug');
    const U = await open({ pt: 'RUG', src: 'BLUE-RUG-A', fams: [RUGF], tpl: tplOf('RUG', RUG_ITK), wb: { brandName: 'Ridhi', product: 'Rug', colours: 'Rust = 611', sizes: '24x36\n36x60' } }), C = U.C;
    const P = C.skpPattern();
    ok('no clear pattern (BLUE-RUG-A, RRG-OLD-X, RUG2024)', P && P.kind === 'none', P);
    const h = page(C);
    ok('…said: "Built like BLUE-RUG-A: no colour code + size or running number in it — our rule: prefix … + colour code + “-” + size"', /Built like BLUE-RUG-A ?: no colour code \+ size or running number in it — our rule: prefix \S+ \+ colour code \+ “-” \+ size/.test(strip(h)), strip(h).match(/Built like[^]{0,200}/));
    ok('…our automatic SKUs (prefix + colour code + size)', kidsOf(C).every(k => /611/.test(k.sku)), kidsOf(C).map(k => k.sku));
    const r = kidsOf(C)[0];
    ok('Product Tax Code A_GEN_NOTAXX (not in the list): not written, asked', cellOf(C, r, /^product_tax_code#1\.value$/) === '', cellOf(C, r, /^product_tax_code#1\.value$/));
    const tx = colOf(C, /^product_tax_code#1\.value$/).name, te = entry(panel(h), tx);
    ok('…in Fill for all rows (needs you): "Copied “A_GEN_NOTAXX” is not in Amazon\'s list — choose one" + "Use “A_GEN_NOTAX”"', need(panel(h)).includes(`data-ff-fa="${tx}"`) && /Copied “A_GEN_NOTAXX” is not in Amazon's list — choose one/.test(strip(te)) && /data-ff-v="A_GEN_NOTAX">Use “A_GEN_NOTAX”/.test(te), strip(te));
    ok('Item Type Keyword rugs-wrong (not in the list): never written as it is', cellOf(C, r, /^item_type_keyword#1\.value$/) !== 'rugs-wrong', cellOf(C, r, /^item_type_keyword#1\.value$/));
    const errs = boxes(C, 'rug');
    const te2 = errs.find(e => e.col === tx);
    ok('Check rows: "Product Tax Code: the copied value "A_GEN_NOTAXX" is not one of the template\'s values — choose one …" with Use "A_GEN_NOTAX"', te2 && /the copied value "A_GEN_NOTAXX" is not one of the template's values/.test(te2.msg) && te2.fix && te2.fix.v === 'A_GEN_NOTAX', errs.map(e => e.msg));
    C.ffClick({ dataset: { ff: 'usev', ffC: tx, ffV: 'A_GEN_NOTAX' } });
    ok('…one click: A_GEN_NOTAX on every row, the red line gone', kidsOf(C).every(k => cellOf(C, k, /^product_tax_code#1\.value$/) === 'A_GEN_NOTAX') && !boxes(C, 'rug, tax code chosen').some(e => e.col === tx));
  }

  console.log('== a new listing (no family): the no-"-" rule as before, no pattern line ==');
  {
    const C = await setup({ tab: 'new' });
    Object.assign(C.cwWb(), { brandName: 'CPC', product: 'Tablecloth', material: '100% Cotton', colours: 'Autumn Vine = 043', sizes: '132 Round\n90x60', price: '39.99', design: 'MariGold' });
    C.cwSync(); await C.cnGenerate(); await C.cnUse();
    await C.cwClick({ dataset: { cw: 'next' }, disabled: false });
    Object.assign(C.ffS(), { prefix: 'CPC', parentSku: 'CPC-P', exempt: true, fulfil: 'FBA' });
    ok('no Copy-from SKU: no pattern — the line says our rule ("SKUs: our rule — prefix CPC + colour code + “-” + size")', !C.skpPattern() && /SKUs: our rule — prefix CPC \+ colour code \+ “-” \+ size/.test(strip(page(C))), strip(page(C)).match(/SKUs:[^]{0,160}/));
    ok('our automatic SKUs, no "-" after the prefix', kidsOf(C).every(k => /^CPC043-/.test(k.sku)), kidsOf(C).map(k => k.sku));
    boxes(C, 'a new CPC family');
    const so = colOf(C, /^skip_offer#1\.value$/).name;
    ok('the self-check can fail: a red line on a column with no box (Skip Offer, never asked here) is reported', C.ffBoxOf({ col: so }) === null && C.ffBoxOf({ col: 'SKU' }).kind === 'here', C.ffBoxOf({ col: so }));
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
