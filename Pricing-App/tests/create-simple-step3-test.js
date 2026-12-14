/* Create Listing — step 3 made simple (3 Dec 2026). Only what is SHOWN changed; every value is worked out as before and is still in the file.
 *   1 SKUs: on screen only the Parent SKU box and the rows with their automatic SKUs; Prefix, Round sizes, Your own SKUs folded under
 *     "Change SKUs (advanced)" (open by itself when a child has no SKU)
 *   2 "Fill for all rows": only what still needs the person (empty / red: Style, Pattern, the package per size, Item Weight per size, Care by
 *     hand; a value not in Amazon's list); everything Sellora filled folded under "Filled automatically (N) — check or change"; never a
 *     "mixed — per row" box — the folded list shows each size's value ("132 / 90")
 *   3 Pattern: never our copied SKU's value ("Ghost"); a suggestion from the design / print / colour words + the template's list; not sure → empty
 *   4 the top line: "You need to fill: Parent SKU, Item Weight (2 sizes) …" → "✓ Nothing left — Check rows"
 * Amazon's real TABLECLOTH template structure (tablecloth2-fixture.js via stock-import-test's setup).
 *   node tests/create-simple-step3-test.js */
const { setup } = require('./stock-import-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
const wait = ms => new Promise(r => setTimeout(r, ms));
const click = (C, d) => C.cwClick({ dataset: d, disabled: false });
const part = (h, re) => (h.match(re) || [''])[0];

(async () => {
  const C = await setup({ tab: 'new' });
  const tpl = C.getFF().tpl.TABLECLOTH;
  const col = re => tpl.cols.find(c => re.test(c.name));
  const name = re => (col(re) || {}).name;

  Object.assign(C.cwWb(), { method: 'block', brandName: 'CPC', product: 'Tablecloth', material: '100% Cotton', colours: 'Autumn Vine = 043\nRustic Brown = 040', sizes: '132 Round\n90x60', price: '39.99', design: 'MariGold' });
  C.cwSync(); await C.cnGenerate(); await C.cnUse();
  await click(C, { cw: 'next' });
  ok('step 3', C.getCL().step === 3, C.getCL().step);
  // the copied SKU's own pattern is another design's ("Ghost") — it must never be put in
  C.getCL().attrs = Object.assign({}, C.getCL().attrs, { pattern: [{ value: 'Ghost' }] });
  Object.assign(C.ffS(), { prefix: 'CPC', exempt: true, fulfil: 'FBA' });          // no parent SKU typed; the children automatic
  C.ffChanged(); await wait(10);
  const draw = () => (C.clDraw(), C.el('clPane').innerHTML);
  let h = draw();
  const rows = C.ffRows(), kids = rows.filter(r => !r.parent);
  ok('a parent and 4 children, the children\'s SKUs automatic', rows.some(r => r.parent) && kids.length === 4 && kids.every(r => r.auto && /^CPC04[03]-/.test(r.sku)), rows.map(r => r.sku).join(' '));

  console.log('== 1 · SKUs: Parent SKU + the rows on screen; the rest folded ==');
  const skuStep = part(h, /<div class="cn-sh">SKUs<\/div>[\s\S]*?<\/details><\/div>/);
  const adv = part(skuStep, /<details class="ff-adv"[\s\S]*?<\/details>/);
  const shown = skuStep.replace(adv, '');
  ok('the Parent SKU box is on screen ("fill this" while empty)', /data-ff-in="parentSku"/.test(shown) && /cw-fill">fill this/.test(shown), shown.slice(0, 300));
  ok('…the rows, in order, with their automatic SKUs on screen', /data-ff-order/.test(shown) && kids.every(r => shown.includes(r.sku)) && (shown.match(/ff-auto"[^>]*>auto</g) || []).length === 4, (shown.match(/ff-auto"[^>]*>auto</g) || []).length);
  ok('Prefix, Round sizes and Your own SKUs only inside "Change SKUs (advanced)"', /<summary>Change SKUs \(advanced\)<\/summary>/.test(adv) && /data-ff-in="prefix"/.test(adv) && /data-ff-in="round"/.test(adv) && /data-ff-in="skus"/.test(adv)
    && !/data-ff-in="(prefix|round|skus)"/.test(shown), adv.slice(0, 200));
  ok('…folded (closed) while every child has its SKU', /<details class="ff-adv" data-ff-open="adv">/.test(adv));
  C.ffInput({ dataset: { ffIn: 'prefix' }, value: 'CPX', type: 'text' });
  ok('the Prefix box still works from inside the fold (CPX → CPX043-…)', C.ffRows().filter(r => !r.parent).every(r => /^CPX04[03]-/.test(r.sku)), C.ffRows().map(r => r.sku).join(' '));
  C.ffInput({ dataset: { ffIn: 'prefix' }, value: 'CPC', type: 'text' });

  console.log('== 2 · Fill for all rows: only what needs the person ==');
  h = draw();
  const panel = part(h, /id="ffFillAll"[\s\S]*?<\/details><\/div>/);
  const need = part(panel, /data-ff-need-grid>[\s\S]*?(?=<details)/);
  const auto = part(panel, /<details class="ff-fa-auto"[\s\S]*?<\/details>/);
  const has = (html, re) => { const n = name(re); return !!n && html.includes(`data-ff-fa="${n}"`); };
  ok('on top: Style and Pattern (red), the package per size (FBA), Item Weight per size, Care Instructions (by hand)',
    has(need, /^style\[/) && has(need, /^pattern\[/) && has(need, /^item_package_dimensions.*length\.value$/) && has(need, /^item_weight.*#1\.value$/) && has(need, /^care_instructions.*#1\.value$/), strip(need).slice(0, 400));
  ok('…the Package Weight is not asked apart (it follows the Item Weight of its size)', !has(need, /^item_package_weight.*#1\.value$/) && has(auto, /^item_package_weight.*#1\.value$/));
  const autoRes = [/^model_number/, /^part_number/, /^model_name/, /^manufacturer/, /^item_length_width.*length\.value$/, /^item_length_width.*width\.value$/, /^item_length_width.*length\.unit$/,
    /^number_of_items/, /^unit_count.*#1\.value$/, /^included_components.*#1\.value$/, /^batteries_required.*#1\.value$/, /^supplier_declared_dg_hz_regulation.*#1\.value$/,
    /^compliance_is_handmade/, /^country_of_origin/, /^purchasable_offer.*\[audience=ALL\]#1\.minimum_seller_allowed_price/];
  const missing = autoRes.filter(re => !col(re) || has(need, re) || !has(auto, re)).map(String);
  ok('everything filled automatically is folded, not on top (Model / Part Number, Model Name, Item Length / Width + units, Manufacturer, counts, Included Components, batteries, DG, compliance, Country, Min price)', !missing.length, missing.join(' '));
  ok('…Business discount % folded too', /data-ff-b2b/.test(auto) && !/data-ff-b2b/.test(need));
  ok('…the fold is closed and says how many: "Filled automatically (N) — check or change"', /<details class="ff-fa-auto" data-ff-open="auto"><summary>Filled automatically \(\d+\) — check or change<\/summary>/.test(auto), part(auto, /<summary>[^<]*/));
  const nAuto = Number((auto.match(/Filled automatically \((\d+)\)/) || [])[1]);
  ok('…N = the entries in it', nAuto > 15 && nAuto === (part(auto, /data-ff-auto>[\s\S]*?(?=<div class="muted ff-fa-sub"|<\/details>)/).match(/class="ff-fa-i[ "]/g) || []).length, nAuto);
  ok('never "mixed" anywhere in the panel', !/mixed/i.test(panel));
  // the text of an entry's per-size line in the fold
  const perOf = re => { const at = auto.indexOf(`data-ff-fa="${name(re)}"`); if (at < 0) return ''; const m = auto.slice(at).match(/data-ff-per title="[^"]*">([^<]*)</); return m ? strip(m[1]) : ''; };
  ok('rows that differ: each size\'s value — "Item Length Longer Edge: 132 / 90"', perOf(/^item_length_width.*length\.value$/) === '132 / 90', perOf(/^item_length_width.*length\.value$/));
  ok('…Shorter Edge "132 / 60"', perOf(/^item_length_width.*width\.value$/) === '132 / 60', perOf(/^item_length_width.*width\.value$/));
  ok('…Model Number: "each row\'s own SKU"', perOf(/^model_number/) === "each row's own SKU", perOf(/^model_number/));

  console.log('== 2b · the values are still in the file ==');
  const ps = rows[0].parent ? rows[0].sku : '';
  const cellOf = (r, re) => C.ffCells(r, tpl, {}, ps)[tpl.cols.findIndex(c => re.test(c.name))];
  const k132 = C.ffRows().find(r => !r.parent && /132/.test(r.size)), k90 = C.ffRows().find(r => !r.parent && /90x60/.test(r.size));
  ok('Model / Part Number = the SKU, Model Name, Manufacturer', cellOf(k132, /^model_number/) === k132.sku && cellOf(k132, /^part_number/) === k132.sku && /Marigold Tablecloth$/.test(cellOf(k132, /^model_name/)) && cellOf(k132, /^manufacturer/) === 'Cotton Print Club');
  ok('Item Length / Width from the size (132 / 132, 90 / 60), Inches', cellOf(k132, /^item_length_width.*length\.value$/) === '132' && cellOf(k90, /^item_length_width.*length\.value$/) === '90' && cellOf(k90, /^item_length_width.*width\.value$/) === '60' && /inch/i.test(cellOf(k90, /^item_length_width.*length\.unit$/)));
  ok('Number of Items 1, Unit Count 1, Included Components "1 Tablecloth", Country India, DG Not Applicable, batteries No, Min price 1.00',
    cellOf(k90, /^number_of_items/) === '1' && cellOf(k90, /^unit_count.*#1\.value$/) === '1' && cellOf(k90, /^included_components.*#1\.value$/) === '1 Tablecloth' && cellOf(k90, /^country_of_origin/) === 'India'
    && cellOf(k90, /^supplier_declared_dg_hz_regulation.*#1\.value$/) === 'Not Applicable' && cellOf(k90, /^batteries_required.*#1\.value$/) === 'No' && Number(cellOf(k90, /^purchasable_offer.*\[audience=ALL\]#1\.minimum_seller_allowed_price/)) === 1);
  ok('Business price = 39.99 × 0.85 = 33.99', tpl.cols.some(C.ffB2bCol) && C.ffCells(k90, tpl, {}, ps)[tpl.cols.findIndex(C.ffB2bCol)] === '33.99');
  const m = C.ffMatrix(tpl), mj = re => tpl.cols.findIndex(c => re.test(c.name));
  const mRow = m.find(r => r[mj(/^model_number/)] === k90.sku);
  ok('…and in the file\'s rows (ffMatrix): Model Number, Manufacturer, Country, Item Length', !!mRow && mRow[mj(/^manufacturer/)] === 'Cotton Print Club' && mRow[mj(/^country_of_origin/)] === 'India' && mRow[mj(/^item_length_width.*length\.value$/)] === '90');

  console.log('== 3 · Pattern: never the copied SKU\'s "Ghost" ==');
  ok('the copied SKU\'s pattern is "Ghost" (in the form\'s attributes)', C.getCL().attrs.pattern[0].value === 'Ghost');
  ok('…Pattern stays empty in the file (asked)', cellOf(k132, /^pattern\[/) === '' && cellOf(k90, /^pattern\[/) === '', cellOf(k132, /^pattern\[/));
  ok('…the suggestion is from the design name (MariGold → Floral), a "Use …?" button', C.ffSuggestOf(col(/^pattern\[/)) === 'Floral' && /data-ff="usev"[^>]*data-ff-v="Floral"/.test(need));
  const wb = C.cwWb(), was = wb.design;
  wb.design = 'Paisley Rose'; C.cwSync();
  ok('two kinds named by the design (Paisley Rose) → not sure → no suggestion', C.ffSuggestOf(col(/^pattern\[/)) === '', C.ffSuggestOf(col(/^pattern\[/)));
  wb.design = ''; C.cwSync();
  const titleWas = C.getCL().title;
  C.getCL().title = 'CPC Cotton Tablecloth 90 Inch';
  ok('no design name: the colour words (Autumn Vine → a leaf / botanical kind in the list, or nothing)', (() => { const v = C.ffSuggestOf(col(/^pattern\[/)), l = col(/^pattern\[/).valid; return v === '' || (l.includes(v) && /botanical|lea[fv]|floral/i.test(v)); })(), C.ffSuggestOf(col(/^pattern\[/)));
  C.getCL().title = titleWas; wb.design = was; C.cwSync();
  ok('…a value of the template\'s list only (never "Ghost", never a list word our text happens to hold)', col(/^pattern\[/).valid.includes(C.ffSuggestOf(col(/^pattern\[/))) && C.ffSuggestOf(col(/^pattern\[/)) !== 'Ghost');

  console.log('== 4 · the top line ==');
  h = draw();
  let you = strip(part(h, /<div class="ff-you[^"]*" data-ff-you>[\s\S]*?<\/div>/));
  ok('"You need to fill: Parent SKU, … Item Weight (2 sizes) …"', /^You need to fill: Parent SKU, /.test(you) && /Item Weight \(2 sizes\)/.test(you) && /Style/.test(you) && /Pattern/.test(you) && /Care Instructions/.test(you), you);
  ok('…the package per size counted by sizes ("Item Package Length (2 sizes)"), never the Package Weight', /Package Length[^,]*\(2 sizes\)/.test(you) && !/Package Weight/.test(you), you);
  ok('…first in the step-3 box, above "Fill for all rows"', h.indexOf('data-ff-you') > h.indexOf('id="ffBox"') && h.indexOf('data-ff-you') < h.indexOf('id="ffFillAll"'));
  // the person fills what is asked
  C.ffInput({ dataset: { ffIn: 'parentSku' }, value: 'CPC-MG-P', type: 'text' });
  C.ffClick({ dataset: { ff: 'usev', ffC: name(/^pattern\[/), ffV: 'Floral' } });
  const st = col(/^style\[/);
  C.ffInput({ dataset: { ffFill: st.name }, value: st.valid.includes('Farmhouse') ? 'Farmhouse' : st.valid[0], tagName: 'SELECT' });
  C.ffInput({ dataset: { ffFill: name(/^care_instructions.*#1\.value$/) }, value: 'Machine Wash', tagName: 'INPUT' });
  const sizes = ['132 round', '90x60'];
  [[/^item_package_dimensions.*length\.value$/, ['18', '14']], [/^item_package_dimensions.*width\.value$/, ['12', '10']], [/^item_package_dimensions.*height\.value$/, ['2', '2']], [/^item_weight.*#1\.value$/, ['2.8', '1.9']]]
    .forEach(([re, v]) => sizes.forEach((z, i) => C.ffInput({ dataset: { ffFz: name(re) + '|' + z }, value: v[i] })));
  await wait(450);
  h = draw();
  you = strip(part(h, /<div class="ff-you[^"]*" data-ff-you>[\s\S]*?<\/div>/));
  const rest = C.ffFillCols(tpl, C.ffRows());
  ok('all filled → "✓ Nothing left — Check rows" (a button)', /^✓ Nothing left — Check rows$/.test(you) && /data-ff-you>[\s\S]*?data-ff="check"/.test(h), you + ' | red ' + rest.red + ' ' + rest.cols.filter(e => e.empty).map(e => e.col.label).join(', '));
  ok('…the panel: "✓ Nothing to fill here", every entry folded', /data-ff-fa-none>✓ Nothing to fill here/.test(h) && !/data-ff-need-grid/.test(h));
  ok('…Package Weight = the Item Weight (2.8 / 1.9)', cellOf(C.ffRows().find(r => !r.parent && /132/.test(r.size)), /^item_package_weight.*#1\.value$/) === '2.8' && cellOf(C.ffRows().find(r => !r.parent && /90x60/.test(r.size)), /^item_package_weight.*#1\.value$/) === '1.9');
  const chk = C.ffCheck();
  ok('Check rows: no error, 0 red cells', !chk.errs.length && chk.red === 0, chk.errs.map(e => e.msg).slice(0, 4).join(' | ') + ' red ' + chk.red);

  console.log('== a value typed that is not in Amazon\'s list: kept as typed (14 Dec 2026) ==');
  C.ffInput({ dataset: { ffFill: name(/^country_of_origin/) }, value: 'Indiaa', tagName: 'INPUT' });
  await wait(450);
  h = draw();
  const need2 = part(h, /data-ff-need-grid>[\s\S]*?(?=<details)/);
  you = strip(part(h, /<div class="ff-you[^"]*" data-ff-you>[\s\S]*?<\/div>/));
  // (14 Dec 2026) MY HAND EDITS ALWAYS WIN: kept exactly as typed — only an orange note under the box; never on top, never asked again
  ok('Country of Origin "Indiaa" typed → kept: "“Indiaa” is not in Amazon\'s list — kept as you typed" (orange) under the box, not on top; the line does not ask for it', !has(need2, /^country_of_origin/) && /data-ff-combo="country_of_origin[^"]*"[^>]*><\/span><small class="ff-fa-note ff-fa-kept" data-ff-kept>“Indiaa” is not in Amazon's list — kept as you typed<\/small>/.test(h) && !/check Country of Origin/.test(you) && !/choose one/.test(h), you);
  C.ffInput({ dataset: { ffFill: name(/^country_of_origin/) }, value: '', tagName: 'INPUT' });

  console.log('== the folds stay as the person left them ==');
  C.getFF().open = { auto: true, adv: true };
  h = draw();
  ok('opened by the person → drawn open again', /<details class="ff-fa-auto" data-ff-open="auto" open>/.test(h) && /<details class="ff-adv" data-ff-open="adv" open>/.test(h));
  C.getFF().open = {};
  ok('no console error', !C.errors || !C.errors.length, C.errors && C.errors.join(' | '));

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
