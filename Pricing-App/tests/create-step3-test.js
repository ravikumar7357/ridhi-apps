/* Create Listing — step 3 "Rows & download" is never empty (1 Dec 2026).
 * The bug: step 3 drew its rows, then the first redraw of the card (a price typed, Check rows, a template or draft read finishing) called
 * ffHtml() WITHOUT { wizard: true } — which draws nothing while the 3 steps are on — so #ffBox became empty: only "Amazon asks 7 fields",
 * "← Back" and "Single SKU, no flat file" were left. This page is a stub where #ffBox really sits inside #clPane and outerHTML replaces it,
 * as a browser does (the other tests' stub document has no getElementById, so a redraw did nothing there and the bug never showed).
 * Amazon's REAL TABLECLOTH template structure (tablecloth2-fixture.js), Round sizes, both tabs, 1 colour × 1 size.
 *   node tests/create-step3-test.js */
const { load } = require('./listing-rules-test.js');
const { tablecloth2 } = require('./tablecloth2-fixture.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };
const H = 3600000, IST = ms => new Date(ms + 5.5 * H).toISOString().slice(0, 16).replace('T', ' ');
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const file = (name, b) => ({ name, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) });
const wait = ms => new Promise(r => setTimeout(r, ms));
const MP = '[marketplace_id=ATVPDKIKX0DER]', LT = '[language_tag=en_US]';

// the box <div id="…"> … its matching </div> inside a page's html
function boxOf(html, id) {
  const at = html.indexOf(`<div id="${id}"`);
  if (at < 0) return null;
  let depth = 0;
  const re = /<div\b|<\/div>/g;
  re.lastIndex = at;
  let m;
  while ((m = re.exec(html))) { depth += m[0] === '</div>' ? -1 : 1; if (!depth) return [at, m.index + 6]; }
  return null;
}
async function setup(o) {
  o = o || {};
  const now = Date.now(), store = o.store ? JSON.parse(JSON.stringify(o.store)) : {}, local = new Map(), errors = [];
  const meta = { v: 2, kind: 'full', startedAt: IST(now), finishedAt: IST(now), upTo: IST(now), lastFull: { finishedAt: IST(now), brands: ['SP', 'CPC'], gaveUp: [] }, hash: 'h1',
    parts: { listings: { SP: ['lmListings_SP_1_0'], CPC: ['lmListings_CPC_1_0'] }, catalog: { SP: ['lmCatalog_SP_1_0'], CPC: ['lmCatalog_CPC_1_0'] } } };
  const tabs = { lmMeta: meta, lmListings_SP_1_0: { b: 'SP', items: { 'RTC211-6090': { sku: 'RTC211-6090', asin: 'B0OURS0001', b: 'SP', pt: 'TABLECLOTH', t: 'Ridhi Rust Orange Hand Block Print Rectangle Tablecloth 90x60 Inch', bl: ['Hand block printed by artisans.', 'Pure cotton.'], d: 'A rust orange tablecloth.', hl: [], kw: 'block print tablecloth', lvl: 'child', psku: 'RTC211-P', theme: 'COLOR/SIZE', itk: 'tablecloths', va: { color: 'Rust Orange', size: '90x60', material: 'Cotton' }, img: {}, iss: [], readAt: now, rAt: now } } },
    lmCatalog_SP_1_0: { b: 'SP', items: {} }, lmListings_CPC_1_0: { b: 'CPC', items: {} }, lmCatalog_CPC_1_0: { b: 'CPC', items: {} } };
  let C;
  const pane = () => C.el('clPane');
  const document = { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, createElement: () => ({ click() {} }), activeElement: null,
    getElementById: id => {
      if (!boxOf(pane().innerHTML, id)) return null;
      return { scrollTop: 0, set outerHTML(v) { const h = pane().innerHTML, b = boxOf(h, id); pane().innerHTML = h.slice(0, b[0]) + v + h.slice(b[1]); } };
    } };
  C = load({ lm: true, ws: true, sp: true, ai: true, pr: true, cl: true, le: true, wizard: true,
    baCall: async q => { if (q.cache) return { ok: true, name: q.cache, data: JSON.parse(JSON.stringify(tabs[q.cache])) }; if (q.lfix === 'schema') return { ok: true, productType: q.pt, attrs: { _required: ['item_name', 'brand', 'bullet_point', 'color', 'size', 'item_shape', 'country_of_origin'] } }; return {}; },
    setDoc: async (ref, v) => { store[ref.path] = JSON.parse(JSON.stringify(v)); }, getDoc: async ref => ({ exists: () => !!store[ref.path], data: () => JSON.parse(JSON.stringify(store[ref.path])) }),
    ctx: { document, fetch: async () => ({ text: async () => '{"ok":false}' }), API: { url: 'https://backend.test/exec', key: 'k' }, sessionStorage: { getItem: () => null, setItem() {} }, ME: { email: 'vee@example.com' },
      localStorage: { getItem: k => (local.has(k) ? local.get(k) : null), setItem: (k, v) => local.set(k, String(v)), removeItem: k => local.delete(k) },
      console: { log() {}, warn() {}, info() {}, error: (...a) => errors.push(a.map(String).join(' ')) } } });
  C.errors = errors; C.store = store;
  if (C.setHealthLoaded) C.setHealthLoaded(true);
  C.HEALTH.SP = { at: new Date(), rows: [{ brand: 'SP', sku: 'RTC211-6090', asin: 'B0OURS0001', parent: 'B0OURSPAR1', title: tabs.lmListings_SP_1_0.items['RTC211-6090'].t, qty: 5, status: 'Active', content: {} }] };
  C.HEALTH.CPC = { at: new Date(), rows: [] };
  C.lmStoreUse({ get: async () => null, put: async () => true });
  await C.lmEnsure(); await C.lmRefresh();
  let draft = null;
  C.clStoreUse({ get: async () => draft, put: async x => { draft = JSON.parse(JSON.stringify(x)); }, del: async () => { draft = null; } });
  local.set('sellora.cl.tab.vee@example.com', o.tab || 'clone');
  await C.cwOpen();
  return C;
}
const click = (C, d) => C.cwClick({ dataset: d, disabled: false });
const page = C => C.el('clPane').innerHTML;
const draw = C => { C.clDraw(); return page(C); };
const stepBody = h => strip(h.slice(h.indexOf('id="cwStep3"')));

(async () => {
  const T2 = new Uint8Array(tablecloth2());

  console.log('== New listing · TABLECLOTH_2 · CPC Autumn Vine = 043 · 132 / 90 / 60 Round ==');
  const N = await setup({ tab: 'new' });
  {
    await N.ffTemplateUpload(file('TABLECLOTH_2.xlsm', T2));
    ok('step 1: the real template is read (TABLECLOTH from AttributePTDMAP B1); Next opens step 2', N.getCL().pt === 'TABLECLOTH' && N.cwStepState().s1);
    await click(N, { cw: 'next' });
    Object.assign(N.cwWb(), { method: 'block', brandName: 'CPC', product: 'Tablecloth', material: '100% Cotton', colours: 'Autumn Vine = 043', sizes: '132 Round\n90 Round\n60 Round', price: '39.99' });
    N.cwSync();
    await N.cnGenerate(); await N.cnUse();
    await click(N, { cw: 'next' });
    let h = draw(N);
    ok('Next → step 3 with the rows table (#ffVt), prices, SKUs, Check rows and Download', N.getCL().step === 3 && /id="ffBox"/.test(h) && /id="ffVt"/.test(h) && /data-ff="check"/.test(h) && /Download flat file \(\.xlsm\)/.test(h), stepBody(h).slice(0, 300));
    N.ffInput({ dataset: { ffPrice: '90 round' }, value: '44.99' });
    await wait(500);
    h = page(N);
    ok('THE BUG: a price typed → the card redrawn (ffRedraw) — the rows are STILL there (before: an empty bar, only ← Back left)', /id="ffBox"/.test(h) && /id="ffVt"/.test(h) && /data-ff="check"/.test(h), stepBody(h).slice(0, 200));
    ok('…no error on the console', !N.errors.length, N.errors.join(' | '));
    const rows = N.ffRows(), kids = rows.filter(r => !r.parent);
    ok('rows: the parent + 3 (Autumn Vine × 132 / 90 / 60 Round)', rows.length === 4 && rows[0].parent && kids.length === 3);
    ok('Round sizes: the size reads "132 Inch Round" / "90 Inch Round" / "60 Inch Round" (never "×", never "90x90"); shape Round', kids.map(r => N.ffSizeText(r.size)).join(',') === '132 Inch Round,90 Inch Round,60 Inch Round' && kids.every(r => r.shape === 'Round'),
      kids.map(r => N.ffSizeText(r.size) + '/' + r.shape).join(', '));
    ok('…in the table too', /<span>90 Inch Round<\/span><span>Round<\/span>/.test(h));
    const t90 = N.ffContent(kids.find(r => r.size === '90 Round')).title;
    ok('…each row\'s title has its own size by the house title rule ("Round … Tablecloth 90 Inch" — the 57-character title made 60–75 with "100% Cotton"), no "×" / "x"', /Round (?:100% )?Cotton Tablecloth 90 Inch$/.test(t90) && t90.length >= 60 && !/[×x]\s*\d|\d\s*[×x]/i.test(t90), t90);

    // the real template's columns (Amazon's own field codes)
    const s = N.ffS();
    Object.assign(s, { prefix: 'CPC', design: '', parentSku: 'CPC-P', exempt: true, qty: '5', fulfil: 'FBA' }); N.ffMakeSkus();     // SKUs typed (2 Dec 2026)
    const tpl = N.getFF().tpl.TABLECLOTH;
    // FBA: the template's own rules then ask the package's dimensions and weight (facts the person types; the units are our default)
    const pk = re => tpl.cols.find(c => re.test(c.name)).name;
    Object.assign(s.fills, { [pk(/^item_package_dimensions.*length\.value$/)]: '18', [pk(/^item_package_dimensions.*width\.value$/)]: '12', [pk(/^item_package_dimensions.*height\.value$/)]: '2', [pk(/^item_package_weight.*#1\.value$/)]: '1.6' });
    // Excel shows Style / Occasion / Pattern red: Sellora suggests them ("Use …?" in Fill for all rows) — the person's choice, for all rows
    Object.assign(s.fills, { [pk(/^style\[/)]: 'Farmhouse', [pk(/^occasion_type.*#1\.value$/)]: 'Party', [pk(/^pattern\[/)]: 'Floral' });
    const coo = tpl.cols.find(c => /^country_of_origin/.test(c.name)), dg = tpl.cols.find(c => /^supplier_declared_dg_hz_regulation.*#1\.value$/.test(c.name));
    // (Country of Origin and Dangerous Goods are NOT typed: our defaults fill them)
    N.ffChanged(); await wait(10);
    const m = N.ffMatrix(tpl), at = (rowIx, code) => m[rowIx][tpl.cols.findIndex(c => c.name === code)];
    const priceCols = tpl.cols.map((c, j) => [c, j]).filter(([c, j]) => m[2][j] === '39.99' || m[2][j] === '44.99').map(([c]) => c.label);
    ok('the price goes ONLY in "Your Price USD (Sell on Amazon, US)" and List Price — not min / max allowed, sale, B2B, Brazil or Mexico (before: 14 columns)', priceCols.join(' · ') === 'List Price · Your Price USD (Sell on Amazon, US)', priceCols.join(' · '));
    ok('brand "CPC" → the template\'s "CPC COTTON PRINT CLUB"', at(1, `brand${MP}${LT}#1.value`) === 'CPC COTTON PRINT CLUB');
    ok('GTIN-exempt → Product Id Type "GTIN Exempt" (amzn1.volt.ca.product_id_type)', at(1, 'amzn1.volt.ca.product_id_type') === 'GTIN Exempt' && !at(1, 'amzn1.volt.ca.product_id_value'));
    ok('Fabric Type #1 "100% Cotton" (free text); Material #1 the template\'s own word "Cotton" (its list: Acrylic, Cotton, Cotton Blend …); #2…#5 empty (not the same value five times)', at(1, `fabric_type${MP}${LT}#1.value`) === '100% Cotton' && !at(1, `fabric_type${MP}${LT}#2.value`) && at(1, `material${MP}${LT}#1.value`) === 'Cotton' && !at(1, `material${MP}${LT}#2.value`),
      [at(1, `fabric_type${MP}${LT}#1.value`), at(1, `material${MP}${LT}#1.value`)].join(' | '));
    const dg1 = tpl.cols.find(c => /^supplier_declared_dg_hz_regulation.*#1\.value$/.test(c.name));
    ok('Dangerous Goods #1 has the template\'s list (GHS … Not Applicable, Unknown — its Valid Values row names every DG column); #2…#5 never filled', dg1.valid && dg1.valid.includes('Not Applicable') && !at(1, `supplier_declared_dg_hz_regulation${MP}#2.value`));
    ok('Item Type Keyword: the template\'s own value "… > Tablecloths (tablecloths)"', /Tablecloths \(tablecloths\)$/.test(at(1, `item_type_keyword${MP}#1.value`) || ''), at(1, `item_type_keyword${MP}#1.value`));
    ok('Size "132 Inch Round", Item Shape "Round", the variation theme the exact one (SIZE — one colour), not COLOR/ITEM_LENGTH/SIZE', at(1, `size${MP}${LT}#1.value`) === '132 Inch Round' && at(1, `item_shape${MP}${LT}#1.value`) === 'Round' && at(0, 'variation_theme#1.name') === 'SIZE', [at(1, `size${MP}${LT}#1.value`), at(1, `item_shape${MP}${LT}#1.value`), at(0, 'variation_theme#1.name')].join(' | '));
    const chk = N.ffCheck();
    ok('Check rows: no error with the real template (before: 54 — brand, price "Delete Offer" lists, Fabric Type #2–5, Product Id, item type)', !chk.errs.length, chk.errs.map(e => e.msg).join(' | '));
    h = draw(N);
    ok('…"✓ No errors", Download open; status "Step 3 ✓"', /✓ No errors/.test(h) && /data-ff="dl"[^>]*>Download/.test(h) && !/data-ff="dl"[^>]*disabled/.test(h) && /Step 3 <span class="ff-ok">✓/.test(h));

    console.log('== every Required + Conditionally Required column (Data Definitions); our textile defaults, exactly from the lists ==');
    const col = re => tpl.cols.find(c => re.test(c.name));
    const defs = Object.fromEntries(N.ffDefaultCols(tpl).map(c => [c.label, N.ffDefaultOf(c)]));
    ok('our defaults, each EXACTLY a value of the template\'s list: Country of Origin India · batteries required / included No · Dangerous Goods Not Applicable · Safety Attestation Yes · Is Handmade Yes · Printing method "Other Hand Printed" (the closest to hand block — Amazon\'s only other hand-printed value is Batik) · Weave Woven',
      Object.entries({ 'Country of Origin': 'India', 'Are batteries required?': 'No', 'Are batteries included?': 'No', 'Dangerous Goods Regulations': 'Not Applicable', 'Safety Attestation': 'Yes', 'Compliance - Is Handmade': 'Yes', 'Compliance - Printing method': 'Other Hand Printed', 'Compliance Weave Type': 'Woven', 'Package Length Unit': 'Inches', 'Package Weight Unit': 'Pounds' }).every(([k, v]) => defs[k] === v)
      && Object.keys(defs).every(k => /^(Special Features|Occasion|Minimum Seller Allowed Price \(Sell on Amazon, US\)|Country of Origin|Are batteries (required|included)\?|Dangerous Goods Regulations|Safety Attestation|Compliance - Is Handmade|Compliance - Printing method|Compliance Weave Type|Package (Length|Width|Height|Weight) Unit|Item (Length|Width) Unit|Width Unit)$/.test(k))
      && N.ffDefaultCols(tpl).every(c => c.valid.includes(N.ffDefaultOf(c)) || N.ffCmdOnly(c)), JSON.stringify(defs));     // (a price: its list holds only "Delete …")
    ok('…written in the file (first column only): India, No, No, Not Applicable (#1, never #2–#5), Yes, Yes, Other Hand Printed, Woven; Fabric Type from our basics', at(1, `country_of_origin${MP}#1.value`) === 'India' && at(1, `batteries_required${MP}#1.value`) === 'No' && at(1, `batteries_included${MP}#1.value`) === 'No'
      && at(1, `supplier_declared_dg_hz_regulation${MP}#1.value`) === 'Not Applicable' && !at(1, `supplier_declared_dg_hz_regulation${MP}#2.value`) && at(1, `gpsr_safety_attestation${MP}#1.value`) === 'Yes' && at(1, `compliance_is_handmade${MP}#1.value`) === 'Yes'
      && at(1, `compliance_printing_method${MP}#1.value`) === 'Other Hand Printed' && at(1, `compliance_weave_type${MP}#1.value`) === 'Woven' && at(1, `fabric_type${MP}${LT}#1.value`) === '100% Cotton');
    ok('…the parent row gets only what Excel marks red on a parent (Country of Origin, Dangerous Goods, batteries required), never the weave or batteries included', at(0, `country_of_origin${MP}#1.value`) === 'India' && at(0, `supplier_declared_dg_hz_regulation${MP}#1.value`) === 'Not Applicable' && at(0, `batteries_required${MP}#1.value`) === 'No' && !at(0, `batteries_included${MP}#1.value`) && !at(0, `compliance_weave_type${MP}#1.value`));
    // (9 Dec 2026) a searchable dropdown of the template's list (data-ff-combo), its value in the box
    ok('…shown at the top of step 3 in "Fill for all rows", each a list with its value chosen (changeable)', /id="ffFillAll"/.test(h) && new RegExp(`data-ff-combo="${coo.name.replace(/[[\]]/g, '\\$&')}" value="India" placeholder="type to search, or choose"`).test(h) && /data-ff-combo="compliance_printing_method[^"]*" value="Other Hand Printed"/.test(h) && N.ffComboList(coo.name).includes('United States'));
    const kid = N.ffRows().find(r => r.size === '90 Round');
    const kn = N.ffNeedOf(kid, N.ffRows()), kw = N.ffNeedWords(kn);
    // counted as Excel shows them: every cell that would be red when empty (Required in Data Definitions / Conditionally Required otherwise)
    ok('per row: "Required 9/9 · Conditionally required 31/31 ✓" — every cell Excel would show red when empty (family, colour, size, shape, material, condition, batteries, weave, model / part number, style / pattern / occasion, FBA → package dimensions / weight …)', kw === 'Required 9/9 · Conditionally required 31/31 ✓', kw);
    ok('…in the table ("9/9 · 31/31 ✓", the words in its title); the parent "8/8 · 2/2 ✓" (the template asks a parent its text, Country, DG)', /title="Required 9\/9 · Conditionally required 31\/31 ✓">9\/9 · 31\/31 ✓/.test(h) && /title="Required 8\/8 · Conditionally required 2\/2 ✓">8\/8 · 2\/2 ✓/.test(h), (h.match(/class="ff-need[^"]*" title="[^"]*"/g) || []).join(' '));
    ok('…a lithium / pesticide / FCC column ("Conditionally Required" only when its condition holds) is not asked of a tablecloth', !N.ffNeed(kid, col(/^number_of_lithium_ion_cells/), N.ffConcept(col(/^number_of_lithium_ion_cells/).name), { textile: true, pSku: 'P' }) && !N.ffNeed(kid, col(/^pesticide_marking.*registration_status/), N.ffConcept(col(/^pesticide_marking.*registration_status/).name), { textile: true, pSku: 'P' }));
    N.cwWb().material = ''; N.cwSync(); N.getCL().fields.material = ''; N.ffChanged(); await wait(10);
    const n2 = N.ffNeedOf(N.ffRows().find(r => r.size === '90 Round'), N.ffRows()), chk2 = N.ffCheck();
    ok('no material typed → "Conditionally required 30/31" (Material missing) and "Required 8/9" (Fabric Type missing); Check rows: both red in Excel', n2.cond[0] === 30 && n2.cond[2].join() === 'Material' && n2.req[2].join() === 'Fabric Type'
      && chk2.errs.some(e => /^Red in Excel: Material — empty/.test(e.msg)) && chk2.errs.some(e => /^Red in Excel: Fabric Type — empty/.test(e.msg)), JSON.stringify(n2) + ' ' + [...new Set(chk2.errs.map(e => e.msg))].join(' | '));
    N.ffSelect(N.ffRows().find(r => r.size === '90 Round').key);
    const h9 = draw(N);
    ok('…the open row says it in words: "Required 8/9 · Conditionally required 30/31 — missing: Required: Fabric Type, Conditionally required: Material"', /data-ff-need>Required 8\/9 · Conditionally required 30\/31 — missing: Required: Fabric Type, Conditionally required: Material/.test(h9));
    ok('…and lists what Amazon asks of the row, value by value with where it came from (Material in red "fill this"; Country of Origin India · our default; Color · step 2)', /<details class="ff-asked" open><summary>What Amazon asks of this row \(\d+\)<\/summary>/.test(h9) && /<li class="err"><b>Material<\/b> <small class="muted">conditionally required<\/small> — <span class="cw-fill">fill this<\/span>/.test(h9)
      && /<b>Country of Origin<\/b> <small class="muted">required<\/small>( <input class="ff-own"[^>]*>)? — India <small class="muted">· our default<\/small>/.test(h9) && /<b>Color<\/b> <small class="muted">conditionally required<\/small> — Autumn Vine <small class="muted">· step 2<\/small>/.test(h9)
      && /<b>Country of Origin<\/b>[^<]*<small class="muted">required<\/small> <input class="ff-own" data-ff-cell="[^"]+" data-ff-f="cell:country_of_origin[^"]*" value="" placeholder="this row only"/.test(h9), (h9.match(/What Amazon asks of this row \(\d+\)/) || [])[0]);
    N.cwWb().material = '100% Cotton'; N.cwSync(); N.getCL().fields.material = '100% Cotton';
    s.fills[coo.name] = 'United States'; N.ffChanged(); await wait(10);
    ok('a default changed ("United States") is the one written', N.ffMatrix(tpl)[1][tpl.cols.indexOf(coo)] === 'United States');
    delete s.fills[coo.name]; N.ffChanged(); await wait(10);
  }

  console.log('== Step 3 with something missing says so in plain words (never an empty panel) ==');
  {
    const M = await setup({ tab: 'new' });
    await M.ffTemplateUpload(file('TABLECLOTH_2.xlsm', T2));
    Object.assign(M.cwWb(), { method: 'block', brandName: 'CPC', product: 'Tablecloth', material: '100% Cotton', colours: 'Autumn Vine', sizes: '90 Round', price: '39.99' });
    M.cwSync(); await M.cnGenerate(); await M.cnUse();
    Object.assign(M.cwWb(), { sizes: '' }); M.cwSync();
    M.getCL().step = 3;
    const h = draw(M);
    ok('no size: "Add at least one size in Step 2" with a "← Step 2" button — no empty table, no Download', /Add at least one size in Step 2/.test(strip(h)) && /data-cw="go" data-cw-n="2"/.test(h) && !/id="ffVt"/.test(h) && !/data-ff="dl"/.test(h), stepBody(h).slice(0, 200));
    Object.assign(M.cwWb(), { sizes: '90 Round', colours: '' }); M.cwSync();
    ok('no colour (a textile): "Add at least one colour in Step 2"', /Add at least one colour in Step 2/.test(strip(draw(M))));
    M.getFF().tpl = {}; M.getFF().tplBy = {}; Object.assign(M.cwWb(), { colours: 'Autumn Vine' }); M.cwSync();
    const h2 = draw(M);
    ok('no template: "Choose Amazon\'s TABLECLOTH template in Step 1" with "← Step 1"', /Choose Amazon's TABLECLOTH template in Step 1/.test(strip(h2)) && /data-cw="go" data-cw-n="1"/.test(h2), stepBody(h2).slice(0, 200));
    await click(M, { cw: 'go', cwN: '1' });
    ok('…the button goes there', M.getCL().step === 1);
  }

  console.log('== Existing listing · copy RTC211-6090 · 1 colour × 1 size (90 Round) ==');
  {
    const T = await setup({});
    await T.ffTemplateUpload(file('TABLECLOTH_2.xlsm', T2));
    const E = await setup({ tab: 'clone', store: T.store });
    E.getCL().step = 2;
    E.clClone('RTC211-6090');
    // (9 Dec 2026) the saved template is looked up after the copy (async): wait for its answer, not a fixed 30 ms (flaky under load)
    for (let i = 0; i < 100 && !/^The saved TABLECLOTH template/.test(E.getCL().msg || ''); i++) await wait(20);
    ok('copied a RIDHI SKU while only CPC\'s TABLECLOTH template is saved: not used — "The saved TABLECLOTH template is CPC\'s — download TABLECLOTH from Ridhi\'s Seller Central and upload it in step 1."', E.getCL().pt === 'TABLECLOTH' && !E.cwStepState().s1 && /^The saved TABLECLOTH template is CPC's — download TABLECLOTH from Ridhi's Seller Central and upload it in step 1\.$/.test(E.getCL().msg), E.getCL().msg);
    E.getCL().step = 1;
    ok('…step 1 says it too (no template of Ridhi\'s yet)', /data-cw-miss>Download <b>TABLECLOTH<\/b> from <b>Ridhi<\/b>'s Seller Central/.test(draw(E)));
    await E.ffTemplateUpload(file('TABLECLOTH_2.xlsm', new Uint8Array(tablecloth2({ brands: ['Ridhi'] }))));
    E.getCL().step = 2;
    ok('…Ridhi\'s template uploaded (its Brand list names Ridhi): picked for this Ridhi listing; the CPC one stays for CPC (TABLECLOTH · CPC, TABLECLOTH · Ridhi)', E.cwStepState().s1 && E.getFF().tpl.TABLECLOTH._acct === 'SP' && Object.keys(E.getFF().tplBy).sort().join() === 'TABLECLOTH|CPC,TABLECLOTH|SP', Object.keys(E.getFF().tplBy).join());
    Object.assign(E.cwWb(), { colours: 'Autumn Vine', sizes: '90 Round', price: '42' });
    E.cwSync();
    await E.clPrepare();
    E.clAiUseAll();
    ok('…the text prepared and used (step 2 ✓)', E.cwStepState().s2, E.getCL().title);
    await click(E, { cw: 'next' });
    let h = draw(E);
    ok('Next → step 3: the rows table with ONE row (1 × 1: no parent row)', E.getCL().step === 3 && /id="ffVt"/.test(h) && E.ffRows().length === 1 && !E.ffRows()[0].parent, stepBody(h).slice(0, 300));
    E.ffInput({ dataset: { ffIn: 'qty' }, value: '3' });
    await wait(500);
    h = page(E);
    ok('…redrawn after typing the quantity: still the rows (the bug again on this tab)', /id="ffVt"/.test(h) && /data-ff="check"/.test(h));
    const r = E.ffRows()[0], t = E.ffContent(r).title;
    ok('"90 Round": size "90 Inch Round", shape Round, the title "… Round Tablecloth 90 Inch" (the copied 90x60 / Rectangle gone)', E.ffSizeText(r.size) === '90 Inch Round' && r.shape === 'Round' && /Round (?:100% )?(?:Cotton )?Tablecloth 90 Inch$/.test(t) && !/90x60|Rectangle/.test(t), t);
    ok('…no console error', !E.errors.length, E.errors.join(' | '));
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(1); });
