/* Create Listing — the team's changes of 2 Dec 2026, one block per point, on Amazon's REAL TABLECLOTH template (tablecloth2-fixture.js):
 *   1 Parent SKU = exactly the name typed (no "-P", no pattern)
 *   2 Child SKUs = the SKUs typed (one per line / a pasted list; a row's SKU box); the pattern only on "Make SKUs for me"
 *   3 Model Number = Part Number = the row's SKU (changeable)
 *   4 Special Features: Hand Block Printed, Handmade (+ true ones) — only the template's values; not allowed → the closest allowed, or left out, shown
 *   5 Occasion: 3 more by default from the template's list (Party, Birthday, Wedding …), changeable
 *   6 Care Instructions: EMPTY (by hand) — never filled, never red, an empty editable column
 *   7 Minimum Seller Allowed Price (US) = 1.00
 *   8 Business Price (B2B, US) = Your Price × 0.85, 2 decimals; "Business discount %" in Fill for all rows (default 15); changeable
 *   9 Package Weight = Item Weight (number + unit); no item weight → empty and asked
 *   node tests/create-team-rules-test.js */
const { setup } = require('./stock-import-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const wait = ms => new Promise(r => setTimeout(r, ms));
const click = (C, d) => C.cwClick({ dataset: d, disabled: false });

(async () => {
  const C = await setup({ tab: 'new' });
  const tpl = C.getFF().tpl.TABLECLOTH;
  const col = re => tpl.cols.find(c => re.test(c.name));
  const name = re => (col(re) || {}).name;
  Object.assign(C.cwWb(), { method: 'block', brandName: 'CPC', product: 'Tablecloth', material: '100% Cotton', colours: 'Autumn Vine = 043\nRustic Brown = 040', sizes: '132 Round\n90x60', price: '39.99', design: 'MariGold' });
  C.cwSync(); await C.cnGenerate(); await C.cnUse();
  await click(C, { cw: 'next' });
  ok('step 3', C.getCL().step === 3, C.getCL().step);
  const s = C.ffS();
  Object.assign(s, { prefix: 'CPC', design: '043', exempt: true, fulfil: 'FBA' });
  C.ffChanged(); await wait(5);
  const rows = () => C.ffRows(), kids = () => rows().filter(r => !r.parent), par = () => rows().find(r => r.parent);
  const cellOf = (r, re, plain) => C.ffCells(r, tpl, plain || {}, par() ? par().sku : '')[tpl.cols.findIndex(c => re.test(c.name))];
  const redOf = r => { const cells = C.ffCells(r, tpl, {}, par().sku), vals = {}; tpl.cols.forEach((c, j) => { vals[c.i] = cells[j]; }); return C.ffRedUs(tpl, vals).us.map(x => tpl.cols.find(c => c.i === x.i).label); };
  const html = () => (C.clDraw(), C.el('clPane').innerHTML);

  console.log('== 1 · Parent SKU = exactly the name typed ==');
  ok('nothing typed → the parent has NO SKU (never made from a pattern, never "-P"), though Prefix / Design are there', par().sku === '' && !rows().some(r => /-P$/.test(r.sku)), par().sku);
  let chk = C.ffCheck();
  ok('…Check rows: "No parent SKU — type it under SKUs"', chk.errs.some(e => e.key === 'parent' && /^No parent SKU — type it under SKUs/.test(e.msg)), chk.errs.map(e => e.msg).slice(0, 3).join(' | '));
  C.ffInput({ dataset: { ffIn: 'parentSku' }, value: 'CPC MARIGOLD-FAMILY', type: 'text' });
  ok('typed "CPC MARIGOLD-FAMILY" → exactly that (nothing added, nothing removed)', par().sku === 'CPC MARIGOLD-FAMILY', par().sku);
  C.ffInput({ dataset: { ffIn: 'parentSku' }, value: 'CPCMG-PARENT', type: 'text' });
  ok('…it is the children\'s Parent SKU in the file', par().sku === 'CPCMG-PARENT' && kids().every(r => cellOf(r, /^child_parent_sku_relationship.*parent_sku$/) === 'CPCMG-PARENT'), kids().map(r => cellOf(r, /^child_parent_sku_relationship.*parent_sku$/)));
  ok('the box is in the SKUs step (Parent SKU), no parent pattern box any more', /data-ff-in="parentSku" value="CPCMG-PARENT"/.test(html()) && !/data-ff-in="parentPattern"/.test(html()));

  console.log('== 2 · Child SKUs: made by themselves ({PREFIX}-{COLOR_CODE}-{SMALL}{BIG}), a typed one wins ==');
  ok('nothing typed → every child gets its automatic SKU: CPC043-12R, CPC043-6090 … (the parent never in them)', kids().map(r => r.sku).join() === 'CPC043-12R,CPC043-6090,CPC040-12R,CPC040-6090' && kids().every(r => r.auto && !r.sku.includes('CPCMG')), kids().map(r => r.sku));
  chk = C.ffCheck();
  ok('…Check rows: no SKU error, never "is in the file more than once"', !chk.errs.some(e => e.col === 'SKU'), chk.errs.filter(e => e.col === 'SKU').map(e => e.msg).slice(0, 4).join(' | '));
  const order = kids().map(r => r.colour + ' ' + r.size);
  C.ffInput({ dataset: { ffIn: 'skus' }, value: 'AV-132\nAV-9060\nRB-132\nRB-9060', type: 'textarea' });
  ok('typed, one per line → row N gets line N (the rows\' order: ' + order.join(', ') + ')', kids().map(r => r.sku).join() === 'AV-132,AV-9060,RB-132,RB-9060' && kids().every(r => !r.auto), kids().map(r => r.sku));
  ok('the SKU is the file\'s SKU', kids().every(r => cellOf(r, /^contribution_sku/) === r.sku));
  C.ffInput({ dataset: { ffIn: 'skus' }, value: 'X1\tAutumn 132\r\nX2\t\r\n\r\nX4\n', type: 'textarea' });
  ok('a list pasted from a spreadsheet (tabs, Windows line ends; a blank line → that row stays automatic)', kids().map(r => r.sku).join() === 'X1,X2,CPC040-12R,X4' && kids()[2].auto, kids().map(r => r.sku));
  C.ffInput({ dataset: { ffIn: 'skus' }, value: 'A1\nA2\nA3\nA4\nA5\nA6', type: 'textarea' });
  chk = C.ffCheck();
  ok('more SKUs than rows → a warning: the last 2 are not used', chk.warns.some(w => /6 child SKUs typed for 4 rows — the last 2 are not used/.test(w.msg)), chk.warns.map(w => w.msg).join(' | '));
  // a row's own SKU box writes its line
  C.ffInput({ dataset: { ffCell: kids()[2].key, ffF: 'sku' }, value: 'RB-OWN' });
  ok('a SKU typed in a row → its line of Child SKUs (one place for each SKU)', C.ffSkuLines(s.skus)[2] === 'RB-OWN' && kids()[2].sku === 'RB-OWN' && !(s.over[kids()[2].key] || {}).sku, s.skus);
  C.ffInput({ dataset: { ffCell: 'parent', ffF: 'sku' }, value: 'CPCMG-P2' });
  ok('…the parent row\'s SKU → Parent SKU', s.parentSku === 'CPCMG-P2' && par().sku === 'CPCMG-P2');
  C.ffInput({ dataset: { ffIn: 'skus' }, value: '', type: 'textarea' });
  ok('the typed list emptied → every child automatic again; the parent stays the one typed', kids().every(r => r.auto) && par().sku === 'CPCMG-P2');
  // the later blocks were written for these SKUs: the old pattern, as typed lines
  C.ffMakeSkus(); C.getFF().memo.k = '';
  ok('(typed lines from the old pattern: CPC043-12R … — typed wins)', kids().map(r => r.sku).join() === 'CPC043-12R,CPC043-9060,CPC040-12R,CPC040-9060' && kids().every(r => !r.auto), kids().map(r => r.sku));
  let h = html();
  C.ffInput({ dataset: { ffIn: 'parentSku' }, value: 'CPC043-P', type: 'text' });

  console.log('== 3 · Model Number = Part Number = the row\'s SKU ==');
  ok('every child: Model Number and Part Number = its SKU', kids().every(r => cellOf(r, /^model_number/) === r.sku && cellOf(r, /^part_number/) === r.sku), kids().map(r => cellOf(r, /^model_number/) + '/' + cellOf(r, /^part_number/)));
  ok('…follows a SKU changed', (C.ffInput({ dataset: { ffCell: kids()[0].key, ffF: 'sku' }, value: 'CPC043-NEW' }), cellOf(kids()[0], /^model_number/) === 'CPC043-NEW' && cellOf(kids()[0], /^part_number/) === 'CPC043-NEW'));
  C.ffInput({ dataset: { ffCell: kids()[0].key, ffF: 'sku' }, value: 'CPC043-12R' });
  C.ffInput({ dataset: { ffCell: kids()[1].key, ffF: 'cell:' + name(/^model_number/) }, value: 'MG-90' });
  ok('…changeable: one row\'s own Model Number', cellOf(kids()[1], /^model_number/) === 'MG-90' && cellOf(kids()[0], /^model_number/) === 'CPC043-12R');
  C.ffInput({ dataset: { ffCell: kids()[1].key, ffF: 'cell:' + name(/^model_number/) }, value: '' });
  {
    // any product, not only our textiles
    const D = await setup({ tab: 'new' });
    Object.assign(D.cwWb(), { brandName: 'CPC', product: 'Moisture Absorber', material: 'Charcoal', colours: '', sizes: '10.5 oz\n22 oz', price: '12.00', batt: 'No', dg: 'Not Applicable' });
    D.getCL().pt = 'DEHUMIDIFIER'; D.cwSync();
    Object.assign(D.ffS(), { skus: 'MA-105\nMA-22', parentSku: 'MA-P' }); D.getFF().memo.k = '';
    const t = D.getFF().tpl.TABLECLOTH, dr = D.ffRows().filter(r => !r.parent), j = re => t.cols.findIndex(c => re.test(c.name));
    const cells = dr.map(r => D.ffCells(r, t, {}, 'MA-P'));
    ok('…any product (not a textile): Model / Part Number = the SKU', cells.every((c, k) => c[j(/^model_number/)] === dr[k].sku && c[j(/^part_number/)] === dr[k].sku), cells.map(c => c[j(/^model_number/)]));
    ok('…not a textile: no Special Features / Occasion defaults', cells.every(c => !c[j(/^special_feature.*#1\.value$/)] && !c[j(/^occasion_type.*#1\.value$/)]));
  }

  console.log('== 4 · Special Features ==');
  const sf = n => cellOf(kids()[0], new RegExp(`^special_feature.*#${n}\\.value$`));
  ok('the real TABLECLOTH list has neither "Hand Block Printed" nor "Handmade" (nothing close) → left out; the true ones the list has: Absorbent, Lightweight', sf(1) === 'Absorbent' && sf(2) === 'Lightweight' && !sf(3) && !sf(4) && !sf(5), [1, 2, 3, 4, 5].map(sf));
  ok('…every value exactly one of the template\'s list', [1, 2].every(n => col(new RegExp(`^special_feature.*#${n}\\.value$`)).valid.includes(sf(n))));
  const notes = C.ffMultiNotes(tpl);
  ok('…shown: "Special Features: “Hand Block Printed” is not in Amazon\'s list — left out" (and Handmade)', notes.length === 2 && notes.every(n => /^Special Features: “(Hand Block Printed|Handmade)” is not in Amazon's list — left out/.test(n)), notes.join(' | '));
  h = html();
  ok('…in Fill for all rows', /data-ff-multinote>[^<]*Hand Block Printed/.test(h) && /Handmade/.test(strip(h)));
  chk = C.ffCheck();
  ok('…and in Check rows (a warning, not blocking)', chk.warns.filter(w => w.col === 'Special Features').length === 2 && !chk.errs.some(e => /Special Features/.test(e.msg)));
  // a template whose list has close values: the closest allowed is used and said
  const fake = (n, list) => ({ name: `special_feature[marketplace_id=ATVPDKIKX0DER][language_tag=en_US]#${n}.value`, label: 'Special Features', valid: list });
  const L2 = ['Hand Block Print', 'Handmade', 'Absorbent', 'Reversible'];
  const m1 = C.ffMultiOf(fake(1, L2)), m2 = C.ffMultiOf(fake(2, L2)), m3 = C.ffMultiOf(fake(3, L2));
  ok('a list with "Hand Block Print" and "Handmade": #1 Hand Block Print (the closest allowed), #2 Handmade, #3 Absorbent', m1.v === 'Hand Block Print' && m2.v === 'Handmade' && m3.v === 'Absorbent', [m1.v, m2.v, m3.v]);
  ok('…the closest is said: "“Hand Block Printed” is not in Amazon\'s list — the closest allowed, “Hand Block Print”, is used"', m1.notes.length === 1 && /“Hand Block Printed” is not in Amazon's list — the closest allowed, “Hand Block Print”, is used/.test(m1.notes[0]), m1.notes);
  const m0 = C.ffMultiOf({ name: 'special_feature[marketplace_id=ATVPDKIKX0DER][language_tag=en_US]#1.value', valid: ['Hand Block Printed', 'Handmade', 'Absorbent'] });
  ok('a list that has them exactly: Hand Block Printed, Handmade — nothing to say', m0.v === 'Hand Block Printed' && C.ffMultiOf({ name: 'special_feature[marketplace_id=ATVPDKIKX0DER][language_tag=en_US]#2.value', valid: ['Hand Block Printed', 'Handmade', 'Absorbent'] }).v === 'Handmade' && !m0.notes.length);
  const F = C.ffFillCols(tpl, rows());
  const feats = F.cols.filter(e => /^special_feature/.test(e.col.name));
  ok('Fill for all rows: Special Features 1 … 5, one control each (never one control for all five)', feats.length === 5 && /Special Features 1/.test(strip(h)) && /Special Features 5/.test(strip(h)) && !/data-ff-fill="special_feature[^"]*" data-ff-fills=/.test(h), feats.length);
  C.ffInput({ dataset: { ffFill: name(/^special_feature.*#3\.value$/) }, value: 'Reversible', tagName: 'SELECT' });
  ok('…changeable: Special Features 3 = Reversible on every child, 1 and 2 unchanged', kids().every(r => cellOf(r, /^special_feature.*#3\.value$/) === 'Reversible' && cellOf(r, /^special_feature.*#1\.value$/) === 'Absorbent'));
  C.ffInput({ dataset: { ffFill: name(/^special_feature.*#3\.value$/) }, value: '', tagName: 'SELECT' });

  console.log('== 5 · Occasion ==');
  const oc = (r, n) => cellOf(r, new RegExp(`^occasion_type.*#${n}\\.value$`));
  const occ = [1, 2, 3, 4, 5].map(n => oc(kids()[0], n));
  const occList = col(/^occasion_type.*#1\.value$/).valid;
  ok('3 occasions by default from the template\'s list, in our order (Party, Birthday, Wedding — "Dinner Party" / "Holiday" are not in it)', occ.slice(0, 3).filter(Boolean).length === 3 && occ.slice(0, 3).every(v => occList.includes(v)) && ['Party', 'Birthday', 'Wedding'].every(v => occ.includes(v)), occ);
  ok('…every child', kids().every(r => [1, 2, 3].every(n => oc(r, n) === occ[n - 1])));
  ok('…not red any more (Occasion was asked)', !redOf(kids()[0]).includes('Occasion'), redOf(kids()[0]).join(', '));
  C.ffInput({ dataset: { ffFill: name(/^occasion_type.*#2\.value$/) }, value: 'Thanksgiving', tagName: 'SELECT' });
  ok('…changeable (Occasion 2 = Thanksgiving)', kids().every(r => oc(r, 2) === 'Thanksgiving'));
  C.ffInput({ dataset: { ffFill: name(/^occasion_type.*#2\.value$/) }, value: '', tagName: 'SELECT' });
  {
    // our own text names an occasion → it comes first, then 3 more
    const save = C.getCL().title;
    C.getCL().title = save + ' for Christmas'; C.getFF().memo.k = '';
    const o2 = [1, 2, 3, 4].map(n => C.ffDefaultOf(col(new RegExp(`^occasion_type.*#${n}\\.value$`))));
    ok('the text names Christmas → Occasion 1 Christmas, then 3 more', o2[0] === 'Christmas' && o2.slice(1).every(v => ['Party', 'Birthday', 'Wedding'].includes(v)), o2);
    C.getCL().title = save; C.getFF().memo.k = '';
  }

  console.log('== 6 · Care Instructions: empty, by hand ==');
  const care = /^care_instructions.*#1\.value$/;
  ok('empty on every row — even when the copied SKU has one (Machine Wash)', rows().every(r => !cellOf(r, care, { care_instructions: 'Machine Wash' })), rows().map(r => cellOf(r, care, { care_instructions: 'Machine Wash' })));
  ok('…never red, never asked', !redOf(kids()[0]).includes('Care Instructions') && !C.ffNeed(kids()[0], col(care), C.ffConcept(col(care).name), { tpl, vals: {} }));
  const careE = C.ffFillCols(tpl, rows()).cols.find(e => care.test(e.col.name));
  h = html();
  ok('…an empty editable column: in Fill for all rows (no red dot, "by hand") and in the rows table', careE && careE.empty === 0 && !careE.suggest && /data-ff-fa="care_instructions[^"]*#1\.value"><span class="ff-fa-l"[^>]*>Care Instructions <small class="muted">by hand/.test(h)
    && C.ffExtraCols(tpl).some(c => care.test(c.name)) && /<span title="care_instructions[^"]*#1\.value">Care Instructions</.test(h), careE && [careE.empty, careE.suggest]);
  C.ffInput({ dataset: { ffFill: name(care) }, value: 'Machine Wash', tagName: 'SELECT' });
  ok('…typed for all → written', kids().every(r => cellOf(r, care) === 'Machine Wash'));
  C.ffInput({ dataset: { ffCell: kids()[1].key, ffF: 'cell:' + name(care) }, value: 'Hand Wash Only' });
  ok('…one row its own', cellOf(kids()[1], care) === 'Hand Wash Only' && cellOf(kids()[0], care) === 'Machine Wash');
  C.ffInput({ dataset: { ffCell: kids()[1].key, ffF: 'cell:' + name(care) }, value: '' });
  C.ffInput({ dataset: { ffFill: name(care) }, value: '', tagName: 'SELECT' });
  ok('…emptied → empty again (never filled by Sellora)', kids().every(r => !cellOf(r, care)));

  console.log('== 7 · Minimum Seller Allowed Price (US) = 1.00 ==');
  const minUs = /^purchasable_offer\[marketplace_id=ATVPDKIKX0DER\]\[audience=ALL\]#1\.minimum_seller_allowed_price/;
  ok('every child 1.00', kids().every(r => cellOf(r, minUs) === '1.00'), kids().map(r => cellOf(r, minUs)));
  ok('…not the parent, never Brazil / Mexico, never the B2B minimum', !cellOf(par(), minUs) && kids().every(r => !cellOf(r, /^purchasable_offer\[marketplace_id=A2Q3Y263D00KWC\]\[audience=ALL\]#1\.minimum/) && !cellOf(r, /^purchasable_offer\[marketplace_id=A1AM78C64UM0Y8\]\[audience=ALL\]#1\.minimum/) && !cellOf(r, /^purchasable_offer\[marketplace_id=ATVPDKIKX0DER\]\[audience=B2B\]#1\.minimum/)));
  const minE = C.ffFillCols(tpl, rows()).cols.find(e => minUs.test(e.col.name));
  ok('…shown in Fill for all rows as a typed box (its list holds only "Delete …"), changeable', minE && /data-ff-fill="purchasable_offer\[marketplace_id=ATVPDKIKX0DER\]\[audience=ALL\]#1\.minimum[^"]*" value="1\.00"/.test(html()));
  C.ffInput({ dataset: { ffFill: name(minUs) }, value: '5.00', tagName: 'INPUT' });
  ok('…changed to 5.00 → every child', kids().every(r => cellOf(r, minUs) === '5.00'));
  C.ffInput({ dataset: { ffFill: name(minUs) }, value: '', tagName: 'INPUT' });

  console.log('== 8 · Business Price (B2B, US) = Your Price × 0.85 ==');
  const b2b = /^purchasable_offer\[marketplace_id=ATVPDKIKX0DER\]\[audience=B2B\]#1\.our_price/;
  ok('39.99 → 33.99 (39.99 × 0.85 = 33.9915, 2 decimals)', kids().every(r => cellOf(r, b2b) === '33.99'), kids().map(r => cellOf(r, b2b)));
  s.price['90x60'] = '29.99'; C.getFF().memo.k = '';
  ok('…per size: 29.99 → 25.49', kids().filter(r => r.size === '90x60').every(r => cellOf(r, b2b) === '25.49') && kids().filter(r => /132/.test(r.size)).every(r => cellOf(r, b2b) === '33.99'), kids().map(r => cellOf(r, b2b)));
  ok('…the parent none; Mexico\'s B2B none', !cellOf(par(), b2b) && kids().every(r => !cellOf(r, /^purchasable_offer\[marketplace_id=A1AM78C64UM0Y8\]\[audience=B2B\]#1\.our_price/)));
  h = html();
  ok('"Business discount %" in Fill for all rows, 15 by default', /data-ff-b2b>[\s\S]*?Business discount %[\s\S]*?data-ff-in="b2bPct" value="15"/.test(h) && C.ffB2bPct() === 15);
  C.ffInput({ dataset: { ffIn: 'b2bPct' }, value: '10', type: 'text' });
  ok('…10 % → 39.99 × 0.90 = 35.99, 29.99 → 26.99', kids().filter(r => /132/.test(r.size)).every(r => cellOf(r, b2b) === '35.99') && kids().filter(r => r.size === '90x60').every(r => cellOf(r, b2b) === '26.99'), kids().map(r => cellOf(r, b2b)));
  C.ffInput({ dataset: { ffIn: 'b2bPct' }, value: 'abc', type: 'text' });
  ok('…not a number → 15 again', C.ffB2bPct() === 15 && cellOf(kids()[0], b2b) === '33.99');
  C.ffInput({ dataset: { ffIn: 'b2bPct' }, value: '', type: 'text' });
  ok('the rows table: a "Business price" column, the price it will get shown in each row', /<span title="purchasable_offer\[marketplace_id=ATVPDKIKX0DER\]\[audience=B2B\][^"]*">Business price</.test(h) && /data-ff-f="cell:purchasable_offer\[marketplace_id=ATVPDKIKX0DER\]\[audience=B2B\][^"]*" value="" placeholder="33\.99"/.test(h));
  C.ffInput({ dataset: { ffCell: kids()[0].key, ffF: 'cell:' + name(b2b) }, value: '30.00' });
  ok('…changeable per row (30.00 on one row only)', cellOf(kids()[0], b2b) === '30.00' && cellOf(kids()[2], b2b) === '33.99');
  C.ffInput({ dataset: { ffCell: kids()[0].key, ffF: 'cell:' + name(b2b) }, value: '' });
  s.price['90x60'] = ''; C.getFF().memo.k = '';
  C.getCL().price = ''; s.price['132 round'] = ''; C.getFF().memo.k = '';
  ok('no Your Price → no Business price', kids().every(r => !cellOf(r, b2b)));
  C.getCL().price = '39.99'; C.getFF().memo.k = '';

  console.log('== 9 · Package Weight = Item Weight ==');
  const iw = /^item_weight.*#1\.value$/, iu = /^item_weight.*#1\.unit$/, pw = /^item_package_weight.*#1\.value$/, pu = /^item_package_weight.*#1\.unit$/;
  ok('no item weight → package weight empty, and asked (red)', kids().every(r => !cellOf(r, pw)) && redOf(kids()[0]).includes('Package Weight'), redOf(kids()[0]).join(', '));
  chk = C.ffCheck();
  ok('…Check rows says how: "type the Item Weight of 132 Inch Round (the package weight follows it)"', chk.errs.some(e => /Package Weight — empty: type the Item Weight of 132 Inch Round \(the package weight follows it\)/.test(e.msg)), chk.errs.filter(e => /Package Weight/.test(e.msg)).map(e => e.msg)[0]);
  C.ffInput({ dataset: { ffFz: name(iw) + '|132 round' }, value: '2.8' });
  C.ffInput({ dataset: { ffFz: name(iw) + '|90x60' }, value: '1.4' });
  ok('item weight typed per size → the package weight is the same number', kids().every(r => cellOf(r, pw) === cellOf(r, iw) && cellOf(r, pw) !== ''), kids().map(r => cellOf(r, iw) + '→' + cellOf(r, pw)));
  ok('…and the same unit (Pounds)', kids().every(r => cellOf(r, pu) === cellOf(r, iu) && /pounds/i.test(cellOf(r, pu))), kids().map(r => cellOf(r, iu) + '/' + cellOf(r, pu)));
  ok('…not red any more', !redOf(kids()[0]).includes('Package Weight'), redOf(kids()[0]).join(', '));
  ok('…the panel shows it in the package weight boxes', /data-ff-fz="item_package_weight[^"]*\|132 round" value="2\.8"/.test(html()));
  C.ffInput({ dataset: { ffFz: name(pw) + '|132 round' }, value: '3.1' });
  ok('a package weight typed for a size wins (132 Round 3.1); the other size still follows (1.4)', kids().filter(r => /132/.test(r.size)).every(r => cellOf(r, pw) === '3.1') && kids().filter(r => r.size === '90x60').every(r => cellOf(r, pw) === '1.4'));
  C.ffInput({ dataset: { ffFz: name(pw) + '|132 round' }, value: '' });
  ok('…emptied → follows the item weight again', kids().filter(r => /132/.test(r.size)).every(r => cellOf(r, pw) === '2.8'));
  C.ffInput({ dataset: { ffFill: name(iu) }, value: 'Kilograms', tagName: 'INPUT' });
  ok('item weight in another unit → the package weight\'s unit follows (as the template\'s list writes it)', kids().every(r => cellOf(r, pu) === 'Kilograms'), kids().map(r => cellOf(r, pu)));
  C.ffInput({ dataset: { ffFill: name(iu) }, value: '', tagName: 'INPUT' });

  console.log('== everything typed: Check rows 0 red cells, the file too ==');
  C.ffInput({ dataset: { ffFill: name(/^style\[/) }, value: 'Farmhouse', tagName: 'SELECT' });
  C.ffInput({ dataset: { ffFill: name(/^pattern\[/) }, value: 'Floral', tagName: 'SELECT' });
  ['132 round', '90x60'].forEach(z => [[/^item_package_dimensions.*length\.value$/, '24'], [/^item_package_dimensions.*width\.value$/, '16'], [/^item_package_dimensions.*height\.value$/, '3']].forEach(([re, v]) => C.ffInput({ dataset: { ffFz: name(re) + '|' + z }, value: v })));
  chk = C.ffCheck();
  ok('Check rows: no error, 0 red cells', !chk.errs.length && chk.red === 0, chk.red + ' ' + chk.errs.map(e => e.msg).slice(0, 4).join(' | '));
  const x = await C.ffBuildXlsx();
  const rc = await C.ffRedCellsOfFile(x.bytes);
  ok('the downloaded .xlsm read like Excel: 0 red cells', rc.rules && rc.red.length === 0, rc.red.slice(0, 6).map(r => `row ${r.r} ${r.sku} ${r.label}`).join(' · '));
  const txt = C.ffBuildTxt().text.split('\r\n'), head = txt.find(l => l.startsWith('contribution_sku#1.value')).split('\t');
  const line = txt.find(l => l.split('\t')[0] === 'CPC043-12R').split('\t'), at = re => line[head.findIndex(h2 => re.test(h2))];
  ok('the .txt row of CPC043-12R: Model / Part CPC043-12R, Minimum 1.00, Business 33.99, Package Weight 2.8, Care empty, Occasion Party …', at(/^model_number/) === 'CPC043-12R' && at(/^part_number/) === 'CPC043-12R' && at(minUs) === '1.00' && at(b2b) === '33.99' && at(pw) === '2.8' && at(care) === '' && !!at(/^occasion_type.*#1\.value$/),
    [at(/^model_number/), at(minUs), at(b2b), at(pw), at(care), at(/^occasion_type.*#1\.value$/)]);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(1); });
