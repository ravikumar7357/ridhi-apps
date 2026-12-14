/* Create Listing — step 3: the template's RED cells and the always-visible "Fill for all rows" panel (1 Dec 2026).
 * Amazon's real TABLECLOTH template (tablecloth2-fixture.js — its conditional formatting, its named formulas req… / nreq_row… / only_enf… /
 * for_min…, in priority order, stop-if-true, the red style) is read the way Excel reads it: per row, exactly which cells show red.
 * A new CPC family (2 colours × 132 Round / 90x60, FBA, then FBM): our smart defaults fill what we know (Model / Part Number = SKU, Model Name,
 * Manufacturer, counts, Unit Count Type, Included Components, List Price, Item Condition, measurements from the size); Style / Pattern / Occasion
 * are only suggested; the package per size and the shipping template are asked. After the panel's values: Check rows 0 red cells, the
 * downloaded .xlsm read again like Excel: 0 red cells.
 *   node tests/create-red-test.js */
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

  console.log('== the template\'s red rules ==');
  const cfCols = Object.keys(tpl.cf || {});
  ok('the conditional formatting is read (345 columns) with its red style', cfCols.length === 345 && cfCols.some(i => tpl.cf[i].some(r => r.red)), cfCols.length);
  ok('rules keep their priority order and stop-if-true', cfCols.every(i => tpl.cf[i].every((r, k, a) => !k || a[k - 1].p <= r.p)) && cfCols.every(i => tpl.cf[i].every(r => r.stop)));
  ok('the named formulas they use are read (req… / only_enf… / for_min…)', Object.keys(tpl.fnames || {}).some(n => /^req/.test(n)) && Object.keys(tpl.fnames).some(n => /^only_enf/.test(n)) && Object.keys(tpl.fnames).some(n => /^for_min/.test(n)));

  // the family: step 2
  Object.assign(C.cwWb(), { brandName: 'CPC', product: 'Tablecloth', material: '100% Cotton', colours: 'Autumn Vine = 043\nRustic Brown = 040', sizes: '132 Round\n90x60', price: '39.99', design: 'MariGold' });
  C.cwSync(); await C.cnGenerate(); await C.cnUse();
  await click(C, { cw: 'next' });
  ok('step 3', C.getCL().step === 3, C.getCL().step);
  Object.assign(C.ffS(), { prefix: 'CPC', parentSku: 'CPC-P', exempt: true, fulfil: 'FBA' }); C.ffMakeSkus();     // SKUs typed (2 Dec 2026): Make SKUs for me
  C.ffChanged(); await wait(10);
  const rows = C.ffRows(), kids = rows.filter(r => !r.parent), par = rows.find(r => r.parent);
  ok('a parent and 4 children', !!par && kids.length === 4, rows.map(r => r.sku).join(' '));
  const cellOf = (r, re) => { const cells = C.ffCells(r, tpl, {}, par.sku); return cells[tpl.cols.findIndex(c => re.test(c.name))]; };
  const redOf = r => { const cells = C.ffCells(r, tpl, {}, par.sku), vals = {}; tpl.cols.forEach((c, j) => { vals[c.i] = cells[j]; }); return C.ffRedCells(tpl, vals).map(x => tpl.cols.find(c => c.i === x.i).label); };

  console.log('== our smart defaults (each one changeable) ==');
  const r132 = kids.find(r => /132/.test(r.size)), r90 = kids.find(r => /90x60/i.test(r.size));
  ok('Model Number = the SKU', cellOf(r132, /^model_number/) === r132.sku, cellOf(r132, /^model_number/));
  ok('Part Number = the SKU', cellOf(r90, /^part_number/) === r90.sku, cellOf(r90, /^part_number/));
  ok('Model Name = <Colour> <Pattern> <Product>', /^(Autumn Vine|Rustic Brown) Marigold Tablecloth$/.test(cellOf(r132, /^model_name/)), cellOf(r132, /^model_name/));
  ok('Manufacturer = the brand\'s full name', cellOf(r132, /^manufacturer/) === 'Cotton Print Club', cellOf(r132, /^manufacturer/));
  ok('Number of Items 1 · Unit Count 1 · Unit Count Type Count', cellOf(r132, /^number_of_items/) === '1' && cellOf(r132, /^unit_count.*#1\.value$/) === '1' && cellOf(r132, /^unit_count.*type/) === 'Count',
    [cellOf(r132, /^number_of_items/), cellOf(r132, /^unit_count.*#1\.value$/), cellOf(r132, /^unit_count.*type/)]);
  ok('Package Contains SKU Quantity = 1', cellOf(r90, /^package_contains_sku.*quantity$/) === '1', cellOf(r90, /^package_contains_sku.*quantity$/));
  ok('Included Components = "1 Tablecloth"', cellOf(r132, /^included_components.*#1\.value$/) === '1 Tablecloth', cellOf(r132, /^included_components.*#1\.value$/));
  ok('Item Condition = New · List Price = the price', cellOf(r132, /^condition_type/) === 'New' && cellOf(r132, /^list_price.*#1\.value$/) === '39.99', [cellOf(r132, /^condition_type/), cellOf(r132, /^list_price.*#1\.value$/)]);
  ok('132 Round → Longer / Shorter Edge 132 / 132', cellOf(r132, /^item_length_width.*length\.value$/) === '132' && cellOf(r132, /^item_length_width.*width\.value$/) === '132',
    [cellOf(r132, /^item_length_width.*length\.value$/), cellOf(r132, /^item_length_width.*width\.value$/)]);
  ok('90x60 → Longer / Shorter Edge 90 / 60', cellOf(r90, /^item_length_width.*length\.value$/) === '90' && cellOf(r90, /^item_length_width.*width\.value$/) === '60',
    [cellOf(r90, /^item_length_width.*length\.value$/), cellOf(r90, /^item_length_width.*width\.value$/)]);
  ok('their unit: Inches', /inch/i.test(cellOf(r90, /^item_length_width.*length\.unit$/)), cellOf(r90, /^item_length_width.*length\.unit$/));
  ok('never guessed: Item Weight, the package', ['', undefined].includes(C.ffSmartOf(col(/^item_weight.*#1\.value$/), r132, tpl)) && !C.ffSmartOf(col(/^item_package_weight.*#1\.value$/), r132, tpl), C.ffSmartOf(col(/^item_weight.*#1\.value$/), r132, tpl));
  ok('Style / Pattern are not put in by themselves; Occasion is (2 Dec 2026: the team\'s defaults from the list)', !cellOf(r132, /^style/) && !cellOf(r132, /^pattern/) && !!cellOf(r132, /^occasion_type.*#1\.value$/),
    [cellOf(r132, /^style/), cellOf(r132, /^pattern/), cellOf(r132, /^occasion_type.*#1\.value$/)]);

  console.log('== what is still red ==');
  const left = redOf(r132);
  ['Style', 'Pattern', 'Item Package Length', 'Item Package Width', 'Item Package Height', 'Package Weight']
    .forEach(l => ok(`red, asked: ${l}`, left.includes(l), left.join(', ')));
  ok('nothing else on a child', left.every(l => /^(Style|Pattern|Item Package (Length|Width|Height)|Package Weight)$/.test(l)), left.join(', '));
  ok('the parent row too: its red cells are counted', Array.isArray(redOf(par)), redOf(par).join(', '));

  console.log('== Fill for all rows: always at the top of step 3 ==');
  let h = (C.clDraw(), C.el('clPane').innerHTML);
  const F0 = C.ffFillCols(tpl, C.ffRows());
  ok('the panel is there, first in the step-3 box', h.includes('id="ffFillAll"') && h.indexOf('id="ffFillAll"') > h.indexOf('id="ffBox"') && h.indexOf('id="ffFillAll"') < h.indexOf('Prices and stock'),
    [h.indexOf('id="ffBox"'), h.indexOf('id="ffFillAll"'), h.indexOf('Prices and stock')]);
  ok('"X red cells left" = the rows\' red cells', F0.red > 0 && strip(h).includes(`${F0.red} red cells left`), F0.red);
  ok('red dots on the empty ones', (h.match(/class="ff-dot"/g) || []).length >= 7, (h.match(/class="ff-dot"/g) || []).length);
  // (3 Dec 2026) filled by Sellora → folded under "Filled automatically"; rows that differ show each one's value, never "mixed"
  const autoPart = (h.match(/data-ff-auto>[\s\S]*?<\/details>/) || [''])[0];
  ok('our defaults listed with their value, folded (Manufacturer; Model Name per colour, never "mixed")', F0.cols.some(e => e.col.label === 'Manufacturer' && e.vals.has('Cotton Print Club')) && /data-ff-fa="manufacturer[^"]*"/.test(autoPart)
    && /data-ff-per[^>]*>each row its own — (Autumn Vine|Rustic Brown) Marigold Tablecloth/.test(autoPart) && !/mixed/.test((h.match(/id="ffFillAll"[\s\S]*?<\/details>/) || [''])[0]), F0.cols.map(e => e.col.label).join(', '));
  const sug = l => (F0.cols.find(e => e.col.label === l) || {}).suggest;
  ok('suggestions from the template\'s own lists: Pattern Floral (MariGold), Style offered (Occasion is filled by default now)', sug('Pattern') === 'Floral' && !!sug('Style') && !sug('Occasion 1'), [sug('Pattern'), sug('Style'), sug('Occasion 1')]);
  ok('the suggestions are buttons ("Use …?"), not values', /data-ff="usev"[^>]*data-ff-v="Floral"/.test(h));
  const pkg = F0.cols.find(e => /^item_package_dimensions.*length\.value$/.test(e.col.name));
  ok('the package: one line per size', pkg && pkg.bySize && Object.keys(pkg.sizes).length === 2 && /data-ff-fz="[^"]*\|132 round"/.test(h) && /data-ff-fz="[^"]*\|90x60"/.test(h), pkg && Object.keys(pkg.sizes));

  // the person: accepts the suggestions
  F0.cols.filter(e => e.suggest).forEach(e => C.ffClick({ dataset: { ff: 'usev', ffC: e.col.name, ffV: e.suggest } }));
  await wait(5);
  ok('a suggestion used → every row has it', kids.every(r => cellOf(r, /^pattern/) === 'Floral'), kids.map(r => cellOf(r, /^pattern/)));
  h = (C.clDraw(), C.el('clPane').innerHTML);
  ok('the panel stays after a value (never disappears)', h.includes('id="ffFillAll"'));

  // the package per size: typed once per size, every colour of that size gets it
  const sz = { '132 round': ['24', '16', '3', '3.1'], '90x60': ['18', '12', '2', '1.6'] };
  Object.entries(sz).forEach(([z, vals]) => [/^item_package_dimensions.*length\.value$/, /^item_package_dimensions.*width\.value$/, /^item_package_dimensions.*height\.value$/, /^item_package_weight.*#1\.value$/]
    .forEach((re, k) => { C.ffInput({ dataset: { ffFz: name(re) + '|' + z }, value: vals[k] }); }));
  await wait(5);
  ok('132 Round: both colours 24 / 16 / 3 / 3.1', kids.filter(r => /132/.test(r.size)).every(r => cellOf(r, /^item_package_dimensions.*length\.value$/) === '24' && cellOf(r, /^item_package_weight.*#1\.value$/) === '3.1'));
  ok('90x60: both colours 18 / 12 / 2 / 1.6', kids.filter(r => /90x60/i.test(r.size)).every(r => cellOf(r, /^item_package_dimensions.*height\.value$/) === '2' && cellOf(r, /^item_package_weight.*#1\.value$/) === '1.6'));
  ok('the parent gets no size values', !cellOf(par, /^item_package_weight.*#1\.value$/));
  h = (C.clDraw(), C.el('clPane').innerHTML);
  let F1 = C.ffFillCols(tpl, C.ffRows());
  ok('0 red cells left, said in the panel', F1.red === 0 && strip(h).includes('✓ 0 red cells'), F1.red + ' ' + F1.cols.filter(e => e.empty).map(e => e.col.label).join(', '));
  ok('still at the top, editable: the typed package is in its box', h.includes('id="ffFillAll"') && /data-ff-fz="[^"]*length\.value\|132 round" value="24"/.test(h));
  // (2 Dec 2026) Item Weight per size too (not red in this template, still asked per size); every per-size value remembered per size + product type
  const iw = F1.cols.find(e => /^item_weight.*#1\.value$/.test(e.col.name));
  ok('Item Weight is in the panel per size (132 Round, 90x60) even though the template does not mark it red', iw && iw.bySize && Object.keys(iw.sizes).length === 2, F1.cols.map(e => e.col.label).join(', '));
  C.ffInput({ dataset: { ffFz: name(/^item_weight.*#1\.value$/) + '|132 round' }, value: '2.8' });
  ok('…typed for 132 Round → both colours of 132 Round, not 90x60', kids.filter(r => /132/.test(r.size)).every(r => cellOf(r, /^item_weight.*#1\.value$/) === '2.8') && kids.filter(r => /90x60/i.test(r.size)).every(r => !cellOf(r, /^item_weight.*#1\.value$/)));
  ok('…its unit Pounds only where the weight is (132 Round), never an empty-weight row (90x60)', kids.filter(r => /132/.test(r.size)).every(r => /^pounds$/i.test(cellOf(r, /^item_weight.*#1.unit$/))) && kids.filter(r => /90x60/i.test(r.size)).every(r => !cellOf(r, /^item_weight.*#1.unit$/)), kids.map(r => cellOf(r, /^item_weight.*#1.unit$/)));
  const mem = JSON.parse(C.local.get('sellora.ff.bysize.TABLECLOTH') || '{}');
  ok('…remembered in this browser per product type and size (TABLECLOTH: 132 round 24 × 16 × 3, 3.1 lb; 90x60 …; item weight 2.8)', mem['item_package_dimensions#1.length.value']['132 round'] === '24' && mem['item_package_weight#1.value']['90x60'] === '1.6' && mem['item_weight#1.value']['132 round'] === '2.8', JSON.stringify(mem).slice(0, 300));
  {
    // next time: a new TABLECLOTH family with 132 Round (another colour) — the package of 132 Round is already there; 70 Round is empty
    const N = await setup({ tab: 'new', local: new Map(C.local) });
    Object.assign(N.cwWb(), { brandName: 'CPC', product: 'Tablecloth', material: '100% Cotton', colours: 'Indigo Garden = 050', sizes: '132 Round\n70 Round', price: '44.99', design: 'MariGold' });
    N.cwSync(); await N.cnGenerate(); await N.cnUse();
    await click(N, { cw: 'next' });
    Object.assign(N.ffS(), { prefix: 'CPC', parentSku: 'CPC-P', exempt: true, fulfil: 'FBA' }); N.ffMakeSkus();
    N.ffChanged(); await wait(10);
    const t2 = N.getFF().tpl.TABLECLOTH, nr = N.ffRows(), np = nr.find(r => r.parent), k132 = nr.find(r => !r.parent && /132/.test(r.size)), k70 = nr.find(r => !r.parent && /70/.test(r.size));
    const cell2 = (r, re) => N.ffCells(r, t2, {}, np.sku)[t2.cols.findIndex(c => re.test(c.name))];
    ok('next time, 132 Round (a new colour): package 24 / 16 / 3 and item weight 2.8 filled from memory; the package weight = the item weight 2.8 (2 Dec 2026)', cell2(k132, /^item_package_dimensions.*length\.value$/) === '24' && cell2(k132, /^item_package_dimensions.*width\.value$/) === '16' && cell2(k132, /^item_package_weight.*#1\.value$/) === '2.8' && cell2(k132, /^item_weight.*#1\.value$/) === '2.8',
      [cell2(k132, /^item_package_dimensions.*length\.value$/), cell2(k132, /^item_package_weight.*#1\.value$/), cell2(k132, /^item_weight.*#1\.value$/)]);
    ok('…70 Round (never typed): empty, still red', !cell2(k70, /^item_package_dimensions.*length\.value$/));
    const h2 = (N.clDraw(), N.el('clPane').innerHTML);
    ok('…the panel shows the remembered value in the 132 Round box, marked "Remembered from last time"', /data-ff-fz="[^"]*length\.value\|132 round" value="24"[^>]*title="Remembered from last time for this size"/.test(h2));
    N.ffInput({ dataset: { ffFz: name(/^item_package_dimensions.*length\.value$/) + '|132 round' }, value: '26' });
    ok('…changed here → this family and the memory', cell2(k132, /^item_package_dimensions.*length\.value$/) === '26' && JSON.parse(N.local.get('sellora.ff.bysize.TABLECLOTH'))['item_package_dimensions#1.length.value']['132 round'] === '26');
    // storage blocked: still works for this draft
    N.local.has = () => { throw new Error('blocked'); }; N.local.set = () => { throw new Error('blocked'); };
    N.getFF().szMem = null;
    let threw = '';
    try { N.ffInput({ dataset: { ffFz: name(/^item_package_dimensions.*length.value$/) + '|70 round' }, value: '20' }); N.clDraw(); } catch (e) { threw = String(e); }
    ok('storage blocked: typing still fills this draft (70 Round → 20), nothing thrown', !threw && cell2(k70, /^item_package_dimensions.*length.value$/) === '20', threw);
  }

  // (2 Dec 2026) two template columns read "Item Length Unit" (item_length_width length.unit, item_length unit): shown ONCE, one control sets both
  {
    const lu = tpl.cols.filter(c => c.label === 'Item Length Unit');
    const hh = (C.clDraw(), C.el('clPane').innerHTML);
    const n = (hh.match(/>Item Length Unit</g) || []).length + (hh.match(/>[^<>]*Item Length Unit[^<>]*<\/span>/g) || []).length;
    ok('the template has two "Item Length Unit" columns; the page shows the name ONCE', lu.length === 2 && (strip(hh).match(/Item Length Unit/g) || []).length === 1, [lu.length, (strip(hh).match(/Item Length Unit/g) || []).length, n]);
    // (9 Dec 2026) a column with Amazon's list is a searchable dropdown (data-ff-combo) — still one control for both columns
    const ctlName = (hh.match(/data-ff-(?:fill|combo)="([^"]+)" data-ff-fills="([^"]+)"/) || []);
    ok('…its control carries both columns', !!ctlName[2] && lu.every(c => ctlName[2].split('|').includes(c.name)), ctlName[2]);
    C.ffInput({ dataset: { ffFill: lu[0].name, ffFills: lu.map(c => c.name).join('|') }, value: 'Centimeters', tagName: 'SELECT' });
    ok('…changed once → both columns on every child', kids.every(r => cellOf(r, /^item_length_width.*length\.unit$/) === 'Centimeters' && cellOf(r, /^item_length\[.*#1\.unit$/) === 'Centimeters'),
      kids.map(r => cellOf(r, /^item_length_width.*length\.unit$/) + '/' + cellOf(r, /^item_length\[.*#1\.unit$/)));
    C.ffInput({ dataset: { ffFill: lu[0].name, ffFills: lu.map(c => c.name).join('|') }, value: '', tagName: 'SELECT' });
    ok('…emptied → back to our default (Inches) on both', kids.every(r => /inch/i.test(cellOf(r, /^item_length_width.*length\.unit$/)) && /inch/i.test(cellOf(r, /^item_length\[.*#1\.unit$/))));
  }
  // a change later, for all rows
  C.ffInput({ dataset: { ffFill: name(/^manufacturer/) }, value: 'Cotton Print Club Inc', tagName: 'INPUT' });
  ok('a panel value can be changed any time → every row', kids.every(r => cellOf(r, /^manufacturer/) === 'Cotton Print Club Inc'));
  C.ffInput({ dataset: { ffFill: name(/^manufacturer/) }, value: '', tagName: 'INPUT' });
  ok('emptied → back to our default', kids.every(r => cellOf(r, /^manufacturer/) === 'Cotton Print Club'));
  // one row's own value: the panel says "mixed"
  C.ffInput({ dataset: { ffCell: kids[0].key, ffF: 'cell:' + name(/^style/) }, value: 'Bohemian' });
  F1 = C.ffFillCols(tpl, C.ffRows());
  const st = F1.cols.find(e => /^style/.test(e.col.name)), now = k => C.ffRows().find(r => r.key === k);
  h = (C.clDraw(), C.el('clPane').innerHTML);
  ok('the row\'s own box is in its open panel ("this row only")', /class="ff-own"/.test(C.ffNeedPanelHtml(now(kids[0].key), C.ffRows())));
  ok('one row changed (click the row) → that row only', cellOf(now(kids[0].key), /^style/) === 'Bohemian' && cellOf(now(kids[1].key), /^style/) === 'Farmhouse', [cellOf(now(kids[0].key), /^style/), cellOf(now(kids[1].key), /^style/)]);
  ok('… and the folded list shows each row\'s value ("keep each row\'s own"), never "mixed"', st && st.vals.size > 1 && new RegExp(`data-ff-per[^>]*>[^<]*Bohemian[^<]*</small><span class="ff-combo" data-ff-comboc><input data-ff-combo="${name(/^style/).replace(/[[\]().*+?^$|\\]/g, '\\$&')}" value="[^"]*" placeholder="keep each row's own — type to search"`).test(h) && !/mixed/.test((h.match(/id="ffFillAll"[\s\S]*?<\/details>/) || [''])[0]), st && [...st.vals]);

  console.log('== Check rows · the download ==');
  let chk = C.ffCheck();
  ok('Check rows: 0 red cells, no error', chk.red === 0 && !chk.errs.length, chk.red + ' ' + chk.errs.map(e => e.msg).slice(0, 4).join(' | '));
  ok('Check rows says it', strip((C.clDraw(), C.el('clPane').innerHTML)).includes('0 red cells'));
  const x = await C.ffBuildXlsx();
  const rc = await C.ffRedCellsOfFile(x.bytes);
  ok('the downloaded .xlsm read like Excel: 0 red cells (5 rows, the parent too)', rc.rules && rc.red.length === 0, rc.red.slice(0, 8).map(r => `row ${r.r} ${r.sku} ${r.label}`).join(' · '));
  await C.ffDownload('xlsm');
  ok('Download: "The file: 0 red cells"', /The file: 0 red cells/.test(C.getFF().msg), C.getFF().msg);

  console.log('== FBM: the shipping template is asked, never guessed ==');
  C.ffS().fulfil = 'FBM'; C.ffChanged(); await wait(5);
  const ship = redOf(r132);
  ok('FBM → Shipping Template (US) and Quantity red (as Excel shows them)', ship.includes('Shipping Template (US)') && ship.includes('Quantity (US, BR, MX)'), ship.join(', '));
  ok('Excel also shows BR / MX red: kept apart, never filled', ship.includes('Shipping Template (BR)') && !cellOf(r132, /^merchant_shipping_group.*A2Q3Y263D00KWC/), ship.join(', '));
  const F2 = C.ffFillCols(tpl, C.ffRows()), sh = F2.cols.find(e => e.col.label === 'Shipping Template (US)');
  ok('in the panel, empty, no suggestion', sh && sh.empty > 0 && !sh.suggest, sh && [sh.empty, sh.suggest]);
  ok('BR / MX not in the panel, said apart', !F2.cols.some(e => /\((BR|MX)\)/.test(e.col.label)) && F2.other === 8 && /8 red cells in BR \/ MX columns stay empty/.test(strip((C.clDraw(), C.el('clPane').innerHTML))), F2.other);
  chk = C.ffCheck();
  ok('Check rows counts the red cells and blocks the download', chk.red > 0 && chk.errs.some(e => /Red in Excel: Shipping Template \(US\)/.test(e.msg)) && chk.errs.some(e => /Quantity.*type the stock/.test(e.msg)) && !chk.errs.some(e => /\((BR|MX)\)/.test(e.msg)),
    chk.red + ' ' + chk.errs.map(e => e.msg).slice(0, 3).join(' | '));
  ok('BR / MX: one warning, not blocking', chk.warns.some(w => /8 cells in another marketplace's columns \(BR \/ MX\)/.test(w.msg)), chk.warns.map(w => w.msg).join(' | '));
  const before = C.getFF().msg;
  const dlRed = await C.ffDownload('xlsm');
  // (14 Dec 2026) the download is never blocked: the file is made, its errors said with it
  ok('… downloaded anyway: "N errors still in it (downloaded anyway)"', !!(dlRed && dlRed.name) && /\d+ errors? still in it \(downloaded anyway\)/.test(C.getFF().msg) && C.getFF().msg !== before, C.getFF().msg);
  const shipList = (col(/^merchant_shipping_group.*ATVPDKIKX0DER.*#1\.value$/) || {}).valid || [];
  C.ffInput({ dataset: { ffFill: name(/^merchant_shipping_group.*ATVPDKIKX0DER/) }, value: shipList[0] || 'Migrated Template', tagName: 'SELECT' });
  C.ffInput({ dataset: { ffIn: 'qty' }, value: '25' });
  await wait(5);
  chk = C.ffCheck();
  const rc2 = await C.ffRedCellsOfFile((await C.ffBuildXlsx()).bytes);
  ok('the template once in the panel + the stock → 0 red cells, the file too', chk.red === 0 && !chk.errs.length && rc2.red.length === 0, [chk.red, chk.errs.map(e => e.msg).slice(0, 3).join(' | '), rc2.red.slice(0, 4).map(r => r.label).join(', ')]);
  ok('the file: BR / MX counted apart (8)', rc2.other === 8, rc2.other);

  ok('no errors on the page', !C.errors.length, C.errors.join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e.stack); process.exit(1); });
