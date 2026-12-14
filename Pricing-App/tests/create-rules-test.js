/* Create Listing — every field, by the template's OWN rules, for any product type (1 Dec 2026).
 * Amazon's newer templates carry their rules as named Excel formulas: form_rgPTList0<code> ("this column does not apply to this row when…"),
 * nreq_rowPTList0<code> ("not required in this row when…") and CONDITION_LIST_n (the values they count in, "Conditions List" sheet).
 * Sellora reads them per row (ffEval): batteries → the battery's details, Dangerous Goods → GHS class / Safety Data Sheet / hazmat, a lithium
 * cell → the lithium fields, FBA / FBM → package dimensions, quantity, shipping template, Prop 65 / FCC only once one of their group is filled.
 * Also: the fill order (typed → step 2 → our SKU on Amazon → our default → "fill this", never invented), the closest allowed value offered,
 * a product that is not a textile (its own template, step 2's batteries / Dangerous goods questions), Listing Rules, "already correct".
 *   node tests/create-rules-test.js */
const { tablecloth2 } = require('./tablecloth2-fixture.js');
const { stockFile, ROWS, setup } = require('./stock-import-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };
const file = (name, b) => ({ name, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) });
const wait = ms => new Promise(r => setTimeout(r, ms));
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const MP = '[marketplace_id=ATVPDKIKX0DER]', LT = '[language_tag=en_US]';

async function tablecloths(o) {
  const C = await setup(Object.assign({ tab: 'new' }, o || {}));
  Object.assign(C.cwWb(), { brandName: 'CPC', product: 'Tablecloth', material: '100% Cotton', colours: 'Autumn Vine = 043', sizes: '132 Round\n90 Round', price: '39.99' });
  C.cwSync(); await C.cnGenerate(); await C.cnUse();
  C.getCL().step = 3;
  Object.assign(C.ffS(), { prefix: 'CPC', parentSku: 'CPC-P', exempt: true, fulfil: 'FBA' }); C.ffMakeSkus();     // SKUs typed (2 Dec 2026)
  C.ffChanged(); await wait(10);
  return C;
}
const kidOf = C => C.ffRows().find(r => !r.parent);
const need = C => C.ffNeedOf(kidOf(C), C.ffRows());
const missing = C => { const n = need(C); return n.req[2].concat(n.cond[2]); };
const colOf = (C, re) => C.getFF().tpl[C.getCL().pt].cols.find(c => re.test(c.name));
const set = async (C, re, v) => { const c = colOf(C, re); if (v == null) delete C.ffS().fills[c.name]; else C.ffS().fills[c.name] = v; C.ffChanged(); await wait(10); };

(async () => {
  console.log('== the formula reader (Amazon\'s rule formulas, read per row) ==');
  {
    const C = await setup({ tab: 'new', tpl: false });
    const cells = { 3: 'Child', 236: 'Yes', 257: 'Not Applicable' };          // D = parentage, IC = battery cell, IX = Dangerous Goods
    const get = i => cells[i] || '';
    const lists = { CONDITION_LIST_15: ['Yes'], CONDITION_LIST_20: ['GHS'] };
    ok('AND / OR / NOT / IF / COUNTIF / LEN / = / <> on the row\'s cells (Template!$D1 …), lists counted without case', C.ffEval('AND(NOT(Template!$D1<>"Child"),1=1)', get, lists) === true && C.ffEval('OR(Template!$D1="Parent",LEN(Template!$E1)>0)', get, lists) === false
      && C.ffEval('IF(COUNTIF(CONDITION_LIST_20, Template!$IX1)>0,FALSE,TRUE)', get, lists) === true && C.ffEval('IF(COUNTIF(CONDITION_LIST_15, Template!$IC1)>0,FALSE,TRUE)', i => (i === 236 ? 'yes' : ''), lists) === false);
    let threw = false; try { C.ffEval('VLOOKUP(A1,B:C,2)', get, lists); } catch (e) { threw = true; }
    ok('…anything else (VLOOKUP …) is not guessed: it throws, and Sellora\'s own rule decides that column', threw);
    await C.ffTemplateUpload(file('TABLECLOTH_2.xlsm', new Uint8Array(tablecloth2())));
    const t = C.getFF().tpl.TABLECLOTH;
    ok('the real template\'s rule book: 204 column rules and 28 condition lists read from the file itself', Object.keys(t.rules).length === 204 && Object.keys(t.clists).length === 28 && t.clists.CONDITION_LIST_15[0] === 'Yes' && t.clists.CONDITION_LIST_20[0] === 'GHS');
  }

  console.log('== Conditionally Required, WHEN the template says (TABLECLOTH, our textile, FBA) ==');
  const C = await tablecloths();
  ok('FBA, nothing else typed: Style, Pattern (suggested only) and the package\'s length, width, height and weight are asked (their units are our default: Inches / Pounds); Occasion is filled by default (2 Dec 2026)', missing(C).join() === 'Style,Pattern,Item Package Length,Item Package Width,Item Package Height,Package Weight', missing(C).join());
  await set(C, /^style\[/, 'Farmhouse'); await set(C, /^occasion_type.*#1\.value$/, 'Party'); await set(C, /^pattern\[/, 'Floral');
  await set(C, /^item_package_dimensions.*length\.value$/, '18'); await set(C, /^item_package_dimensions.*width\.value$/, '12'); await set(C, /^item_package_dimensions.*height\.value$/, '2'); await set(C, /^item_package_weight.*#1\.value$/, '1.6');
  ok('…typed (for the whole file): "Required 9/9 · Conditionally required 31/31 ✓" (every cell Excel would show red when empty)', C.ffNeedWords(need(C)) === 'Required 9/9 · Conditionally required 31/31 ✓', C.ffNeedWords(need(C)));
  await set(C, /^batteries_required/, 'Yes'); await set(C, /^batteries_included/, 'Yes');
  ok('batteries included = Yes → "Battery Cell Composition" asked (the template\'s rule)', missing(C).join() === 'Battery Cell Composition', missing(C).join());
  await set(C, /^battery.*cell_composition#1\.value$/, 'Lithium Ion');
  const lith = missing(C);
  ok('…cell composition "Lithium Ion" → the lithium fields asked (energy content, packaging, weight, number of lithium-ion cells …), never "Other Than Listed"', lith.length >= 4 && lith.some(l => /Lithium Battery Energy Content/.test(l)) && lith.some(l => /Lithium Battery Packaging/.test(l)) && lith.some(l => /Lithium-ion Cells/.test(l)) && !lith.some(l => /Other Than Listed/.test(l)), lith.join(', '));
  await set(C, /^battery.*cell_composition#1\.value$/, null); await set(C, /^batteries_required/, null); await set(C, /^batteries_included/, null);
  ok('…back to our default (No): nothing about batteries asked', !missing(C).length, missing(C).join());
  await set(C, /^supplier_declared_dg_hz_regulation.*#1\.value$/, 'GHS');
  ok('Dangerous Goods = GHS → GHS Class (once — #1) and the Safety Data Sheet URL', missing(C).join() === 'GHS Class,Safety Data Sheet (SDS or MSDS) URL', missing(C).join());
  await set(C, /^supplier_declared_dg_hz_regulation.*#1\.value$/, 'Transportation');
  ok('Dangerous Goods = Transportation → Hazmat (aspect and value)', /Hazmat/.test(missing(C).join()) && !/GHS Class/.test(missing(C).join()), missing(C).join());
  await set(C, /^supplier_declared_dg_hz_regulation.*#1\.value$/, null);
  C.ffS().fulfil = 'FBM'; C.ffS().qty = ''; C.ffChanged(); await wait(10);
  ok('FBM → Quantity and Shipping Template (US) asked — never Brazil\'s or Mexico\'s', missing(C).join() === 'Quantity (US, BR, MX),Shipping Template (US)' || (/Quantity/.test(missing(C).join()) && /Shipping Template \(US\)/.test(missing(C).join()) && !/\(BR\)|\(MX\)/.test(missing(C).join())), missing(C).join());
  C.ffS().fulfil = 'FBA'; C.ffChanged(); await wait(10);
  ok('Prop 65 / FCC / pesticides: not asked while their group is empty (nreq_row)', !C.getFF().tpl.TABLECLOTH.cols.filter(c => /california_proposition_65|fcc_radio|pesticide/.test(c.name)).some(c => C.ffNeed(kidOf(C), c, C.ffConcept(c.name), { tpl: C.getFF().tpl.TABLECLOTH, vals: {}, textile: true })));
  await set(C, /^california_proposition_65.*compliance_type$/, 'Chemical');
  ok('…one of its group filled (Prop 65 warning type "Chemical") → its chemical names are asked', /California Proposition 65 Chemical Name/.test(missing(C).join()), missing(C).join());
  await set(C, /^california_proposition_65.*compliance_type$/, null);
  ok('Manufacturer / Model Number / Part Number (a family-only rule): not asked of our listings — Amazon\'s check has the last word', !/Manufacturer|Model Number|Part Number/.test(missing(C).join()));

  console.log('== the fill order — never invented; the closest value offered, never put in by itself ==');
  {
    const n = need(C), tpl = C.getFF().tpl.TABLECLOTH, cells = C.ffMatrix(tpl)[1], val = re => cells[tpl.cols.findIndex(c => re.test(c.name))];
    ok('our defaults where nothing else says (India, No, Not Applicable, Woven, Yes, Other Hand Printed, Inches / Pounds)', val(/^country_of_origin/) === 'India' && val(/^item_package_weight.*unit$/) === 'Pounds' && val(/^item_package_dimensions.*length\.unit$/) === 'Inches' && n.req[0] === n.req[1]);
    ok('the package numbers are never invented (empty until typed) — they were the only things missing', !val(/^item_package_dimensions.*length\.value$/) || val(/^item_package_dimensions.*length\.value$/) === '18');
    await set(C, /^country_of_origin/, 'Indai');
    const chk = C.ffCheck(), e = chk.warns.find(x => /Indai/.test(x.msg));
    // (14 Dec 2026) typed by hand: kept as typed and written to the file — a warning, never an error; the close value is offered
    ok('a value typed not in the list ("Indai"): kept as typed — a WARNING "… kept as you typed" (never an error), the closest allowed value "India" offered, not changed by itself', e && /^"Indai" is not in Amazon's list for Country of Origin — kept as you typed$/.test(e.msg) && e.fix && e.fix.v === 'India' && !chk.errs.some(x => /Indai/.test(x.msg)) && C.ffMatrix(tpl)[1][tpl.cols.findIndex(c => /^country_of_origin/.test(c.name))] === 'Indai', e && e.msg);
    C.clDraw();
    const h = C.el('clPane').innerHTML;
    ok('…a button "Use "India"" beside it; clicking it puts India in', /data-ff="usev" data-ff-c="country_of_origin[^"]*" data-ff-v="India">Use "India"/.test(h));
    C.ffClick({ dataset: { ff: 'usev', ffC: colOf(C, /^country_of_origin/).name, ffV: 'India' } }); await wait(10);
    ok('…India now', C.ffMatrix(tpl)[1][tpl.cols.findIndex(c => /^country_of_origin/.test(c.name))] === 'India' && !C.ffCheck().errs.some(x => /Indai/.test(x.msg)));
    C.ffS().fulfil = ''; C.HEALTH.CPC.rows = Array.from({ length: 6 }, (x, i) => ({ brand: 'CPC', sku: 'Z' + i, channel: 'AFN', status: 'Active' })); C.ffChanged(); await wait(10);
    const h2 = (C.clDraw(), C.el('clPane').innerHTML);
    ok('fulfilment not chosen: "Fulfilment: choose FBA or FBM" (Check rows) and a one-click "Apply default: FBA (most of our CPC listings)" — from our own listings, not put in by itself', C.ffCheck().errs.some(x => x.msg === 'Fulfilment: choose FBA or FBM (step 3, Prices and stock)') && /data-ff="fulfil" data-ff-v="FBA">Apply default: FBA \(most of our CPC listings\)/.test(h2));
    C.ffClick({ dataset: { ff: 'fulfil', ffV: 'FBA' } }); await wait(10);
    ok('…applied: FBA, the channel column "Fulfillment by Amazon (NA)", no quantity (Amazon counts FBA stock)', C.ffS().fulfil === 'FBA' && C.ffMatrix(tpl)[1][tpl.cols.findIndex(c => /fulfillment_channel_code/.test(c.name))] === 'Fulfillment by Amazon (NA)' && !C.ffMatrix(tpl)[1][tpl.cols.findIndex(c => /^fulfillment_availability#1\.quantity$/.test(c.name))]);
  }

  console.log('== Listing Rules on the new text; the main picture ==');
  {
    const tpl = C.getFF().tpl.TABLECLOTH;
    C.getCL().desc = 'Short description.'; C.getCL().bullets = ['One.', 'Two.', 'Three.', '', '']; C.getCL().kw = 'tablecloth '.repeat(30).trim(); C.ffChanged(); await wait(10);
    const chk = C.ffCheck(), msgs = [...new Set(chk.errs.concat(chk.warns).map(x => x.msg))];
    ok('3 bullets → "Listing Rules: 3 bullet points — 5 or more" (a warning)', msgs.includes('Listing Rules: 3 bullet points — 5 or more'), msgs.join(' | '));
    // (13 Dec 2026) a short description is never made up by itself: Check rows shows it with "Add true sentences" (one click for every row)
    const dw = chk.warns.filter(x => x.act && x.act.fit && x.act.fit.some(b => b.k === 'desc'));
    ok('a short description → a "Text" warning with "Add true sentences" (never padded by itself)', dw.length > 0 && C.ffRows().filter(r => !r.parent).every(r => C.ffContent(r).desc === 'Short description.'), dw.map(x => x.msg).join(' | ') || msgs.join(' | '));
    C.ffClick({ dataset: { ff: 'fit', ffV: 'desc' } }); await wait(10);
    // (12 Dec 2026) …clicked: every row's own is made up to 800+ with our true sentences (text-model.js) — no "200 or more" left
    const kidsD = C.ffRows().filter(r => !r.parent).map(r => C.ffContent(r));
    const chkD = C.ffCheck(), msgsD = [...new Set(chkD.errs.concat(chkD.warns).map(x => x.msg))];
    ok('…clicked: a short description (18 characters) → every row\'s own 800+ with true sentences, said in its "fixed" list; no "200 or more" warning', kidsD.length && kidsD.every(c => c.desc.length >= 800 && c.desc.startsWith('Short description.') && (c.fixed || []).some(f => /^description: 18 → \d+ characters/.test(f))) && !msgsD.some(m => /description 18 characters/.test(m)), kidsD.map(c => c.desc.length + ' ' + (c.fixed || []).join(', ')).concat(msgsD.filter(m => /description/.test(m))).join(' | '));
    ok('search terms over 250 bytes → an error "Search terms 329 bytes — Amazon\'s limit is 250"', chk.errs.some(x => /^Search terms \d+ bytes — Amazon's limit is 250$/.test(x.msg)));
    ok('a new listing (no ASIN): "Main image needed — add it in the Image Manager once the listing exists" — said, not blocking', chk.warns.some(x => /^Main image needed/.test(x.msg)));
    C.clDraw();
    const h = C.el('clPane').innerHTML;
    ok('…in red, with an "Image Manager" button', /<span class="err">⚠ Main image needed/.test(h) && /data-ff="img">Image Manager<\/button>/.test(h));
  }

  console.log('== a product that is NOT one of our textiles, with its own template ==');
  {
    const D = await setup({ tab: 'new', tpl: false });
    await D.ffTemplateUpload(file('DEHUMIDIFIER.xlsm', new Uint8Array(tablecloth2({ pt: 'DEHUMIDIFIER' }))));
    ok('its own template: product type DEHUMIDIFIER from AttributePTDMAP B1, the same rule book', D.getCL().pt === 'DEHUMIDIFIER' && Object.keys(D.getFF().tpl.DEHUMIDIFIER.rules).length === 204);
    D.getCL().step = 2;
    let h = (D.clDraw(), D.el('clPane').innerHTML);
    ok('step 2 asks "Batteries?" and "Dangerous goods?" (fill this) — and no "Print words" / pattern', /<span>Batteries\?<\/span><select data-cw-in="batt">/.test(h) && /<span>Dangerous goods\?<\/span><select data-cw-in="dg">/.test(h) && (h.match(/data-cw-in="(batt|dg)"[\s\S]*?cw-fill/g) || []).length >= 2 && !/data-cw-in="print"/.test(h));
    Object.assign(D.cwWb(), { brandName: 'CPC', product: 'Moisture Absorber', material: 'Activated Charcoal', sizes: '10.5 oz', price: '19.99', pack: 'Pack of 10', batt: 'No', dg: 'Not Applicable' });
    D.cwSync(); await D.cnGenerate(); await D.cnUse();
    D.getCL().step = 3; Object.assign(D.ffS(), { exempt: true, fulfil: 'FBA', prefix: 'MA', parentSku: 'MA-P' }); D.ffMakeSkus(); D.ffChanged(); await wait(10);
    const tpl = D.getFF().tpl.DEHUMIDIFIER, row = D.ffRows()[0], cells = D.ffMatrix(tpl)[0], val = re => cells[tpl.cols.findIndex(c => re.test(c.name))];
    ok('our textile defaults NOT used (no weave, handmade, printing method); batteries "No" and Dangerous Goods "Not Applicable" from step 2; Country of Origin India', !val(/^compliance_weave_type/) && !val(/^compliance_is_handmade/) && !val(/^compliance_printing_method/) && val(/^batteries_required/) === 'No' && val(/^supplier_declared_dg_hz_regulation.*#1\.value$/) === 'Not Applicable' && val(/^country_of_origin/) === 'India',
      [val(/^compliance_weave_type/), val(/^batteries_required/), val(/^supplier_declared_dg_hz_regulation.*#1\.value$/)].join('|'));
    ok('…no tablecloth words: the title "CPC Activated Charcoal Moisture Absorber 10.5 oz, Pack of 10" — size in its own unit, no Inch / Hand Block Print / shape', /^CPC Activated Charcoal Moisture Absorber 10\.5 oz, Pack of 10$/.test(D.ffContent(row).title) && !/inch|hand block|round|square/i.test(val(/^item_name/) + val(/^size/)), D.ffContent(row).title);
    D.cwWb().batt = 'Yes'; D.cwSync(); D.ffS().fills[tpl.cols.find(c => /^batteries_included/.test(c.name)).name] = 'Yes'; D.ffChanged(); await wait(10);
    const n = D.ffNeedOf(D.ffRows()[0], D.ffRows());
    ok('…"Batteries? Yes" → the battery\'s details asked (Battery Cell Composition …)', n.cond[2].includes('Battery Cell Composition'), n.cond[2].join(', '));
  }

  console.log('== "already correct": Amazon\'s own text judged before anything is offered ==');
  {
    const S = await setup({ tab: 'new' });
    await S.sfUpload(file('stock.xlsx', new Uint8Array(stockFile(ROWS))));
    S.SF.pick.add(S.sfFamilies().find(f => /^CPC · Autumn Vine/.test(f.name)).key);
    await S.sfUse(); await S.cnGenerate(); await S.cnUse();
    S.getCL().step = 3;
    S.ffSelect(S.ffRows().find(r => r.sku === 'CPC043-6R').key);
    const h = (S.clDraw(), S.el('clPane').innerHTML);
    ok('CPC043-6R: its 5 bullet points on Amazon "✓ already correct — 5 bullet points on Amazon — already enough — kept"', /✓ already correct — 5 bullet points on Amazon — already enough — kept/.test(strip(h)));
    ok('…its title judged by our house style (✓ already correct, or ⚠ with the reasons) — and kept until "Use the new"', /data-sf-judge>(✓ already correct — Amazon's title already passes our house style — kept|⚠ — house style: )/.test(h));
    ok('…Amazon\'s current pictures shown (3)', /<div class="sf-pics" data-sf-pics>(<img src="https:\/\/m\.media-amazon\.com\/[^"]+"[^>]*>){3}<\/div>/.test(h));
  }

  console.log('== one SKU = the same steps; How it works; Partial vs Full in words ==');
  {
    const O = await setup({ tab: 'new' });
    O.getCL().step = 2;
    let h = (O.clDraw(), O.el('clPane').innerHTML);
    ok('"Just one SKU?" (no second form, no second logic)', /data-cw="single"[^>]*>Just one SKU\?</.test(h));
    await O.cwClick({ dataset: { cw: 'single' }, disabled: false });
    Object.assign(O.cwWb(), { brandName: 'CPC', product: 'Tablecloth', material: '100% Cotton', colours: 'Autumn Vine\nRustic Brown', sizes: '90 Round\n60 Round', price: '39.99' });
    O.cwSync();
    ok('…one SKU: the first colour and the first size only — one row, no parent; the same template, checks and Send', O.getCL().oneSku && O.ffRows().length === 1 && !O.ffRows()[0].parent && O.ffRows()[0].colour === 'Autumn Vine' && O.ffRows()[0].size === '90 Round' && /One SKU: type one colour and one size/.test(O.getCL().msg));
    h = (O.clDraw(), O.el('clPane').innerHTML);
    ok('"How it works" on the step: three lines', /<details class="cw-howto" data-cw-howto><summary>How it works — step 2<\/summary><ol>(<li>[^<]+<\/li>){3}<\/ol>/.test(h));
    const S = await setup({ tab: 'new' });
    await S.sfUpload(file('stock.xlsx', new Uint8Array(stockFile(ROWS))));
    S.SF.pick.add(S.sfFamilies().find(f => /^CPC · Autumn Vine/.test(f.name)).key);
    await S.sfUse(); S.getCL().step = 3;
    S.ffSelect(S.ffRows()[0].key);
    h = (S.clDraw(), S.el('clPane').innerHTML);
    ok('Partial vs Full explained where it is chosen (the row\'s select and the open row): "Partial update: only the columns this file fills change on Amazon … Full update: the whole listing is replaced …"', /data-ff-f="action"[^>]*title="Partial update: only the columns this file fills change on Amazon — everything else \(pictures, other attributes\) stays as it is\. Full update: the whole listing is replaced by this row — anything left empty is removed\."/.test(h) && /class="sf-act" title="Partial update:/.test(h));
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(1); });
