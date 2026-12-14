/* Create Listing step 3 — (9 Dec 2026) the layout and the SKUs:
 *   1 · "Fill for all rows": a SEARCHABLE dropdown of the template's allowed values; a typed value that is in the list is kept (in the
 *       list's spelling); one that is not stays as typed with the note UNDER the box and the closest allowed value a click away
 *     · "Change SKUs (advanced)": each label ABOVE its box, nothing floats; "auto" stays inside the SKU cell (never over the Colour column)
 *   2 · Round sizes shown only when a row has a round size · a Starting SKU + Apply (the number keeps its width) · after a SKU typed by hand,
 *       "Continue this sequence for the rows below" · every clash (our SKUs of both brands, the rest of the file) shown BEFORE anything is
 *       applied or sent; a download with a clash is blocked
 *   node tests/create-sku-seq-test.js */
const fs = require('fs'), path = require('path');
const { setup } = require('./stock-import-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const wait = ms => new Promise(r => setTimeout(r, ms));
const click = (C, d) => C.cwClick({ dataset: d, disabled: false });
const CSS = fs.readFileSync(path.join(__dirname, '..', 'src', 'styles.css'), 'utf8');
const rule = sel => { const m = CSS.match(new RegExp('(?:^|[\\s}])' + sel.replace(/[.*+?^${}()|[\]\\>]/g, '\\$&') + '\\{([^}]*)\\}')); return m ? m[1] : null; };

(async () => {
  const sent = [], asked = [];
  const C = await setup({ tab: 'new', post: b => { sent.push(b); return { ok: true }; }, ba: q => { asked.push(q); return {}; } });
  Object.assign(C.cwWb(), { brandName: 'Ridhi', product: 'Tablecloth', material: '100% Cotton', colours: 'Amber Gold = 305\nIndigo = 306', sizes: '140x60\n120x80\n60x60', price: '39.99', design: 'Marigold' });
  C.cwSync(); await C.cnGenerate(); await C.cnUse();
  await click(C, { cw: 'next' });
  ok('step 3', C.getCL().step === 3, C.getCL().step);
  const s = C.ffS();
  Object.assign(s, { exempt: true, fulfil: 'FBA', parentSku: 'RTC-MARIGOLD' }); C.ffChanged(); await wait(5);
  const kids = () => C.ffRows().filter(r => !r.parent && !r.imp);
  const skus = () => kids().map(r => r.sku);
  const html = () => (C.clDraw(), C.el('clPane').innerHTML);
  const sizes = v => { C.cwWb().sizes = v; C.cwSync(); C.getFF().memo.k = ''; };
  const ffClick = d => C.ffClick({ dataset: d, disabled: false });
  let h;

  console.log('== 2 · Round sizes: shown only when a row has a round size ==');
  h = html();
  ok('140x60, 120x80, 60x60 (no round size): no "Round sizes" box, the help says nothing of round sizes', !/data-ff-roundrow/.test(h) && !/Round sizes code/.test(h) && kids().length === 6, kids().length);
  sizes('140x60\n90 Round');
  h = html();
  ok('…a round size added (90 Round): the "Round sizes" box is there, the help explains it', /data-ff-roundrow/.test(h) && /Round sizes code: 90 Round → RTC305-6R/.test(h));
  sizes('140x60\n120x80\n60x60');
  ok('…taken out again: the box goes', !/data-ff-roundrow/.test(html()));

  console.log('== 1b · "Change SKUs (advanced)": the label above each box, nothing floats; "auto" stays in its cell ==');
  h = html();
  ok('the SKU boxes in one grid, each its label first, then the box (Parent SKU, Starting SKU) — (13 Dec 2026) the rule line above them', /data-ff-skgrid>(?:<div class="ff-skp" data-ff-skp="rule">[^]*?<\/div>)?<div class="ff-skf"><span class="ff-skf-l">Parent SKU/.test(h) && /data-ff-skp="rule"><b>SKUs:<\/b> our rule — prefix RTC \+ colour code \+ “-” \+ size/.test(h) && /<div class="ff-skf" data-ff-startsku><span class="ff-skf-l">Starting SKU <small class="muted">[^<]*<\/small><\/span><span class="ff-skf-in"><input data-ff-in="startSku"/.test(h));
  ok('…Prefix and "Your own SKUs" the same way (label, then box)', /<span class="ff-skf-l">Prefix <small class="muted">by brand and product<\/small><\/span><input data-ff-in="prefix"/.test(h) && /<div class="ff-skf" data-ff-skus><span class="ff-skf-l">Your own SKUs/.test(h));
  const skf = rule('.ff-skf') || '';
  ok('the CSS: a column (label over box), left-aligned, no float anywhere in the SKU fields', /display:flex/.test(skf) && /flex-direction:column/.test(skf) && /align-items:flex-start/.test(skf) && !/float/.test((CSS.match(/\.ff-sk[^{]*\{[^}]*\}/g) || []).join('')), skf);
  ok('the rows table: each SKU in its own cell with "auto" inside it (class ff-skuc)', (h.match(/<span class="ff-skuc" title="Made by itself[^"]*"><input [^>]*data-ff-f="sku"[^>]*><small class="muted ff-auto">auto<\/small><\/span>/g) || []).length === 6);
  ok('…the CSS keeps "auto" inside: the box shrinks (min-width 0), the tag never does', /flex:1 1 0/.test(rule('.ff-skuc input') || '') && /min-width:0/.test(rule('.ff-skuc input') || '') && /flex:none/.test(rule('.ff-skuc .ff-auto') || ''), [rule('.ff-skuc input'), rule('.ff-skuc .ff-auto')]);

  console.log('== 2 · the sequence: the number keeps its width ==');
  const seq = (a, n) => C.ffSeq(a, n).join(' ');
  ok('CPC-DH-003 → CPCDH-003 CPCDH-004 CPCDH-005 (no "-" after the prefix)', seq('CPC-DH-003', 3) === 'CPCDH-003 CPCDH-004 CPCDH-005', seq('CPC-DH-003', 3));
  ok('RTC-099 → RTC099 RTC100 RTC101 (grows past 099)', seq('RTC-099', 3) === 'RTC099 RTC100 RTC101', seq('RTC-099', 3));
  ok('RTC-0999 → RTC0999 RTC1000 · RTC-9 → RTC9 RTC10', seq('RTC-0999', 2) === 'RTC0999 RTC1000' && seq('RTC-9', 2) === 'RTC9 RTC10', [seq('RTC-0999', 2), seq('RTC-9', 2)]);
  ok('the LAST number counts, the end kept: CPC-003-A → CPC003-A CPC004-A · CPC043-5R → CPC043-6R', seq('CPC-003-A', 2) === 'CPC003-A CPC004-A' && seq('CPC043-5R', 2) === 'CPC043-5R CPC043-6R', [seq('CPC-003-A', 2), seq('CPC043-5R', 2)]);
  ok('a long number stays exact (BigInt): 0000000000000000099 → …100', seq('X-0000000000000000099', 2) === 'X0000000000000000099 X0000000000000000100');
  ok('no number at the end → nothing ("Type a SKU that ends in a number")', seq('NONUMBER', 3) === '' && /ends in a number/.test(C.ffSeqPreview('NONUMBER', 0).bad));

  console.log('== 2 · Starting SKU + Apply ==');
  ok('nothing typed: Apply greyed out, no preview line', /data-ff="seqapply" disabled/.test(html()) && !/data-ff-seqprev/.test(html()));
  C.ffInput({ dataset: { ffIn: 'startSku' }, value: 'ABC', type: 'text' });
  h = html();
  ok('"ABC": "Type a SKU that ends in a number" under the box, Apply still greyed out', /data-ff-seqbad>Type a SKU that ends in a number, e\.g\. CPCDH-003/.test(h) && /data-ff="seqapply" disabled/.test(h));
  const before = skus().join(' ');
  C.ffInput({ dataset: { ffIn: 'startSku' }, value: 'RTC-DH-003', type: 'text' });
  h = html();
  ok('"RTCDH-003": the preview BEFORE anything changes — "New SKUs: RTCDH-003, RTCDH-004 … RTCDH-008 (6 rows)"; Apply ready', /data-ff-seqprev>New SKUs: <span class="ui-mono">RTCDH-003, RTCDH-004 … RTCDH-008<\/span> \(6 rows\)/.test(h) && /class="sp-main" data-ff="seqapply" style/.test(h) && skus().join(' ') === before, strip((h.match(/data-ff-startsku[\s\S]*?<\/div>/) || [''])[0]));
  ok('…no clash line (none of ours, none in the file)', !/data-ff-seqclash/.test(h));
  await ffClick({ ff: 'seqapply' });
  ok('Apply → the rows in their order: RTCDH-003 … RTCDH-008, typed (not "auto")', skus().join(' ') === 'RTCDH-003 RTCDH-004 RTCDH-005 RTCDH-006 RTCDH-007 RTCDH-008' && kids().every(r => !r.auto), skus().join(' '));
  ok('…written in "Your own SKUs" (one place for each SKU) and said in a line', C.ffSkuLines(s.skus).join(' ') === skus().join(' ') && /6 SKUs set: RTCDH-003 … RTCDH-008/.test(C.getFF().msg || ''), [s.skus, C.getFF().msg]);
  ok('…Check rows: no SKU error', !C.ffCheck().errs.some(e => e.col === 'SKU'), C.ffCheck().errs.filter(e => e.col === 'SKU').map(e => e.msg).join(' | '));
  ok('…the parent SKU untouched (never part of the sequence)', C.ffRows().find(r => r.parent).sku === 'RTC-MARIGOLD');

  console.log('== 2 · a SKU typed by hand → "Continue this sequence for the rows below" ==');
  C.ffInput({ dataset: { ffCell: kids()[2].key, ffF: 'sku' }, value: 'RTC-DH-050' });
  h = html();
  ok('row 3 typed RTC-DH-050 → the offer above the rows: "Continue this sequence for the 3 rows below" with the new SKUs first', /data-ff-seqoffer>Row 3 is now <b class="ui-mono">RTC-DH-050<\/b>\. <button[^>]*data-ff="seqcont"[^>]*>Continue this sequence for the 3 rows below<\/button>/.test(h) && /data-ff-seqoffer>[\s\S]*?New SKUs: <span class="ui-mono">RTCDH-051, RTCDH-052, RTCDH-053<\/span> \(3 rows\)/.test(h), strip((h.match(/data-ff-seqoffer[\s\S]*?<\/div>/) || [''])[0]));
  ok('…nothing changed until the click', skus().join(' ') === 'RTCDH-003 RTCDH-004 RTC-DH-050 RTCDH-006 RTCDH-007 RTCDH-008', skus().join(' '));
  await ffClick({ ff: 'seqcont' });
  ok('Continue → the rows below: RTCDH-051 … 053; the rows above kept (003, 004)', skus().join(' ') === 'RTCDH-003 RTCDH-004 RTC-DH-050 RTCDH-051 RTCDH-052 RTCDH-053', skus().join(' '));
  ok('…the offer goes', !/data-ff-seqoffer/.test(html()));
  C.ffInput({ dataset: { ffCell: kids()[1].key, ffF: 'sku' }, value: 'RTC-DH-200' });
  ok('another typed → offered again; "No thanks" → gone, nothing changed', /data-ff-seqoffer/.test(html()) && (ffClick({ ff: 'seqno' }), !/data-ff-seqoffer/.test(html())) && skus()[2] === 'RTC-DH-050', skus().join(' '));
  C.ffInput({ dataset: { ffCell: kids()[5].key, ffF: 'sku' }, value: 'RTC-DH-900' });
  ok('the LAST row typed → no offer (no row below)', !/data-ff-seqoffer/.test(html()));
  C.ffInput({ dataset: { ffCell: kids()[0].key, ffF: 'sku' }, value: 'RTC-DH-ZZ' });
  ok('a SKU that ends in no number → no offer', !/data-ff-seqoffer/.test(html()));

  console.log('== 2 · clashes shown before anything is applied or sent ==');
  C.ffInput({ dataset: { ffIn: 'startSku' }, value: 'CPC043-5R', type: 'text' });
  h = html();
  ok('Starting SKU CPC043-5R → "✕ CPC043-6R is already a listing of ours" (the other brand\'s SKU) in the preview, before Apply', /data-ff-seqclash>✕ CPC043-6R is already a listing of ours — change the Starting SKU/.test(h), strip((h.match(/data-ff-startsku[\s\S]*?<\/div>/) || [''])[0]));
  const p = C.ffSeqPreview('CPC043-5R', 0);
  ok('…the preview names every clash with why (CPC043-6R: in our listing cache, the CPC brand)', p.clash.map(c => c.sku).join() === 'CPC043-6R' && p.clash.every(c => c.why === 'already a listing of ours') && C.ffOurSkus().has('CPC043-6R'), JSON.stringify(p.clash));
  ok('…both brands are checked (a Ridhi SKU too: RTC211-6090)', C.ffSeqPreview('RTC211-6089', 0).clash.some(c => c.sku === 'RTC211-6090' && c.why === 'already a listing of ours'), JSON.stringify(C.ffSeqPreview('RTC211-6089', 0).clash));
  // row 1 = RTC-DH-004 (its own offer dismissed), then row 3 = RTC-DH-002: continuing gives rows 4–6 RTC-DH-003, -004, -005 → -004 clashes with row 1
  C.ffInput({ dataset: { ffCell: kids()[0].key, ffF: 'sku' }, value: 'RTC-DH-004' });
  ffClick({ ff: 'seqno' });
  C.ffInput({ dataset: { ffCell: kids()[2].key, ffF: 'sku' }, value: 'RTC-DH-002' });
  const q = C.ffSeqPreview('RTC-DH-003', 3);
  ok('…a SKU another row of the file keeps: "already in the file" (rows 4–6 from RTC-DH-003 while row 1 is RTC-DH-004 — one SKU with RTCDH-004)', q.clash.length === 1 && q.clash[0].sku === 'RTCDH-004' && q.clash[0].why === 'already in the file', JSON.stringify(q.clash));
  h = html();
  ok('…shown in the offer after the hand edit, before the click', /data-ff-seqoffer>Row 3 is now[\s\S]*?data-ff-seqclash>✕ RTCDH-004 is already in the file — change the Starting SKU/.test(h), strip((h.match(/data-ff-seqoffer[\s\S]*?<\/div>/) || [''])[0]));
  await ffClick({ ff: 'seqcont' });
  const chk = C.ffCheck();
  ok('applied anyway → Check rows: RTC-DH-004 (typed) and RTCDH-004 (the sequence) are one SKU — "… is in the file more than once" on both rows', chk.errs.filter(e => e.col === 'SKU' && /^RTC-?DH-004 is in the file more than once/.test(e.msg)).length === 2, chk.errs.filter(e => e.col === 'SKU').map(e => e.msg).join(' | '));
  const dl = await C.ffDownload('xlsx');
  ok('…the download still works (14 Dec 2026: never blocked) — "errors still in it (downloaded anyway)"', !!(dl && dl.name) && /still in it \(downloaded anyway\)/.test(C.getFF().msg || ''), C.getFF().msg);
  s.startSku = 'CPC043-5R';
  await ffClick({ ff: 'seqapply' });
  const chk2 = C.ffCheck();
  ok('Apply a clashing Starting SKU → Check rows: "CPC043-6R is already a listing of ours" (an error — the download still works)', chk2.errs.some(e => /CPC043-6R is already a listing of ours/.test(e.msg)) && (await C.ffDownload('xlsx')) !== null, chk2.errs.filter(e => e.col === 'SKU').map(e => e.msg).join(' | '));
  ok('…nothing sent at any point (no listing call, no patch, no create)', sent.length === 0 && !asked.some(x => x.lcreate || x.lfix === 'patch' || x.lfix === 'put'), JSON.stringify([sent.length, asked.map(x => x.lfix || x.lcreate || Object.keys(x)[0])]));
  s.startSku = 'RTC-DH-003';
  await ffClick({ ff: 'seqapply' });
  ok('a clean Starting SKU again → no SKU error', !C.ffCheck().errs.some(e => e.col === 'SKU'), C.ffCheck().errs.filter(e => e.col === 'SKU').map(e => e.msg).join(' | '));

  console.log('== 1a · "Fill for all rows": a searchable dropdown of the template\'s allowed values ==');
  const tpl = C.getFF().tpl.TABLECLOTH, col = re => tpl.cols.find(c => re.test(c.name));
  const coo = col(/^country_of_origin/);
  const L = ['Cotton', 'Polyester', 'Cotton Blend', 'Linen', 'Organic Cotton'];
  ok('the search: those that START with the typed words first, then those that hold them (any capitals)', C.ffComboMatch(L, 'co').join() === 'Cotton,Cotton Blend,Organic Cotton' && C.ffComboMatch(L, 'TON').join() === 'Cotton,Cotton Blend,Organic Cotton' && C.ffComboMatch(L, 'lin').join() === 'Linen');
  ok('…nothing typed → the whole list (at most 200 shown, the rest by typing)', C.ffComboMatch(L, '').length === 5 && C.ffComboMatch(Array.from({ length: 450 }, (x, i) => 'v' + i), '').length === 200);
  ok('a typed value in the list is kept in the LIST\'S spelling ("cotton blend" → "Cotton Blend"); one not in it stays as typed', C.ffComboValue(L, ' cotton blend ') === 'Cotton Blend' && C.ffComboValue(L, 'Silk') === 'Silk');
  ok('the list is the template\'s (Country of Origin: India, United States … from Amazon\'s definition)', C.ffComboList(coo.name).includes('India') && C.ffComboList(coo.name).includes('United States') && C.ffComboList(coo.name).length === coo.valid.length);
  h = html();
  ok('on screen: a box with role combobox, "type to search, or choose", the count of allowed values', new RegExp(`data-ff-combo="${coo.name.replace(/[[\]]/g, '\\$&')}" value="India" placeholder="type to search, or choose" autocomplete="off" spellcheck="false" role="combobox"[^>]*title="${coo.valid.length} allowed values — type to search"`).test(h));
  const box = v => ({ dataset: { ffCombo: coo.name }, value: v, defaultValue: 'India' });
  ok('left without a change → nothing saved', C.ffComboCommit(box('India')) === false && (s.fills[coo.name] == null || s.fills[coo.name] === '' || s.fills[coo.name] === 'India'));
  let b = box('united states');
  ok('"united states" typed → saved as "United States" (the list\'s spelling), on every row', C.ffComboCommit(b) === true && s.fills[coo.name] === 'United States' && b.value === 'United States');
  await wait(450);
  b = box('Indiaa');
  C.ffComboCommit(b);
  await wait(450);
  h = html();
  // (14 Dec 2026) MY HAND EDITS ALWAYS WIN: typed → kept as typed, only an orange note under the box (never "choose one"), "Undo my edit"
  const ent = (h.match(new RegExp(`<label class="ff-fa-i[^"]*" data-ff-fa="${coo.name.replace(/[[\]]/g, '\\$&')}">[\\s\\S]*?</label>`)) || [''])[0];
  ok('"Indiaa" (not in the list) → kept as typed; an orange note UNDER the box "kept as you typed", never "choose one", never red', s.fills[coo.name] === 'Indiaa'
    && new RegExp(`data-ff-combo="${coo.name.replace(/[[\]]/g, '\\$&')}" value="Indiaa"[^>]*></span><small class="ff-fa-note ff-fa-kept" data-ff-kept>“Indiaa” is not in Amazon's list — kept as you typed</small>`).test(ent)
    && !/data-ff-odd|choose one|is-red/.test(ent) && /data-ff="undofill"[^>]*>Undo my edit<\/button>/.test(ent), strip(ent).slice(0, 400));
  ok('…the note is never in the label line (it covered the label and the box); orange', !/<span class="ff-fa-l"[^>]*>(?:(?!<\/span>).)*data-ff-kept/.test(ent) && /\.ff-fa-note\{display:block/.test(CSS) && /\.ff-fa-note\.ff-fa-kept\{color:var\(--warn/.test(CSS));
  const chkI = C.ffCheck();
  ok('…Check rows: a WARNING "kept as you typed", never an error', chkI.warns.some(w => w.col === coo.name && /^"Indiaa" is not in Amazon's list for Country of Origin — kept as you typed$/.test(w.msg)) && !chkI.errs.some(e => e.col === coo.name), chkI.errs.filter(e => e.col === coo.name).map(e => e.msg).join(' | '));
  await ffClick({ ff: 'undofill', ffFills: coo.name });
  await wait(450);
  ok('"Undo my edit" → the automatic value back (India, our default), the note gone', (s.fills[coo.name] == null || s.fills[coo.name] === '') && !/data-ff-kept/.test(html()) && C.ffRows().filter(r => !r.parent).every(r => C.ffCells(r, tpl, C.ffAttrPlain(), '')[tpl.cols.indexOf(coo)] === 'India'));
  await ffClick({ ff: 'usev', ffC: coo.name, ffV: 'India' });
  await wait(450);
  ok('"Use “India”" → India on every row, the note gone', s.fills[coo.name] === 'India' && !/data-ff-odd/.test(html()));
  const lu = tpl.cols.filter(c => c.label === 'Item Length Unit');
  const two = { dataset: { ffCombo: lu[0].name, ffFills: lu.map(c => c.name).join('|') }, value: 'inches', defaultValue: '' };
  ok('one box for two columns of the same name (Item Length Unit, its list: Inches): "inches" → "Inches" in both', lu.length === 2 && C.ffComboCommit(two) && lu.every(c => s.fills[c.name] === 'Inches'), lu.map(c => s.fills[c.name]));

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(1); });
