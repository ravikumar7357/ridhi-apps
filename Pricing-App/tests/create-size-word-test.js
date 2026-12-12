/* Create Listing — 2 fixes (5 Dec 2026), flat-file.js / listing-copy.js / family-format.js / create-wizard.js:
 *   1 SIZE WORDS: a template whose Size column only allows words (TOTE_BAG: Large, Medium, One Size, Small, X-Large, X-Small, XX-Large,
 *     XXX-Large) never gets the typed measurement there. Step 2 asks "Size word for Amazon" beside each typed size (One Size by itself when
 *     only one size is typed, else asked); the measurement goes into the dimension columns (15x16 → width 15, height 16, length 16, Inches —
 *     as our tote bags write 15"W x 16"H) and Size Display Name; the title / bullets / description keep "15x16 Inch", the SKU RCTB305-1516.
 *     Check rows: no Size error once a word is chosen; an error when none is, or two sizes share one.
 *   2 "Bullet 2 talks about pillow covers" on a TOTE BAG: the sentence was our own zipper tote bags' bullet 2 ("Secure Zipper Closure for
 *     Safety – …"), copied from the family — the wrong-product list counted "zipper" as a pillow cover's word for every type. A zipper is a
 *     bag's (and a dress's) own; still a pillow cover's word in a table linen. Also: a table linen, bag or dress never gets pillow-cover
 *     words (a starter list, AI options judged by it), a use naming another product is never learned, cross-sell sentences never teach a
 *     type's words, and a tote bag never cross-sells (left out of the family's / the AI's text, an error in Check rows).
 *   node tests/create-size-word-test.js */
const { setup } = require('./stock-import-test.js');
const { tablecloth2 } = require('./tablecloth2-fixture.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const file = (name, b) => ({ name, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) });
const wait = ms => new Promise(r => setTimeout(r, ms));
const click = (C, d) => C.cwClick({ dataset: d, disabled: false });

/* ----- Amazon's TOTE_BAG template (as downloaded 5 Dec 2026): Size takes words only; Size Display Name; two groups of dimensions ----- */
const MK = '[marketplace_id=ATVPDKIKX0DER]';
const SIZE = `size${MK}[language_tag=en_US]#1.value`;
const WORDS = ['Large', 'Medium', 'One Size', 'Small', 'X-Large', 'X-Small', 'XX-Large', 'XXX-Large'];
const UNITS = ['Millimeters', 'Centimeters', 'Meters', 'Inches', 'Feet', 'Yards'];
const DISPLAY = `size_info${MK}#1.display_name[language_tag=en_US]#1.value`;
const LWH = k => `item_length_width_height${MK}#1.${k}`, DIM = k => `item_dimensions${MK}#1.${k}`;
const ADD = [['', 'Size Display Name', DISPLAY, '', 'Conditionally Required'],
  ['', 'Height base to top', LWH('height.value'), ''], ['', 'Height Unit', LWH('height.unit'), ''], ['', 'Length longer horizontal edge', LWH('length.value'), ''], ['', 'Length Unit', LWH('length.unit'), ''],
  ['', 'Width shorter horizontal edge', LWH('width.value'), ''], ['', 'Width Unit', LWH('width.unit'), ''],
  ['', 'Item Length', DIM('length.value'), ''], ['', 'Item Length Unit', DIM('length.unit'), ''], ['', 'Item Width', DIM('width.value'), ''], ['', 'Item Width Unit', DIM('width.unit'), ''],
  ['', 'Item Height', DIM('height.value'), ''], ['', 'Item Height Unit', DIM('height.unit'), '']];
const TOTE_TPL = () => new Uint8Array(tablecloth2({ pt: 'TOTE_BAG', brands: ['Ridhi'], addCols: ADD,
  valid: { [SIZE]: WORDS, [LWH('height.unit')]: ['Inches'], [LWH('length.unit')]: ['Inches'], [LWH('width.unit')]: ['Inches'], [DIM('length.unit')]: UNITS, [DIM('width.unit')]: UNITS, [DIM('height.unit')]: UNITS } }));

/* ----- the listing cache: our zipper tote bags as Amazon has them (5 Dec 2026), a tote that cross-sells, CPC pillow covers ----- */
const ZIP_B2 = 'Secure Zipper Closure for Safety – Main compartment includes a strong top zipper to keep your belongings safe and protected during travel, shopping, work, or daily commuting.';
const items = { SP: {}, CPC: {} };
['Asparagus Green', 'Basil Green', 'Light Steel Blue', 'Strawberry Pink', 'Taupe'].forEach((c, i) => {
  items.SP[`RTBZ-${i + 1}`] = { pt: 'TOTE_BAG', t: `Ridhi ${c} Hand Block Print Cotton Zipper Tote Bag 17.7x14.6x6.7`, psku: 'RTBZ-P', theme: 'COLOR', va: { color: c, size: '17.7x14.6x6.7 (Set of 1)' },
    bl: ['Premium Cotton Block Print Fabric – Made from soft cotton, hand block printed for the market, the beach and work.', ZIP_B2,
      'Convenient Outer & Inner Pockets – Features 1 external pocket for quick access items like phone or keys and 1 inner pocket.', 'Spacious Size – Roomy enough for books, groceries and the gym.', 'Easy Care – Hand wash cold.'],
    d: `Upgrade your everyday style with the Ridhi Cotton Block Printed Zipper Tote Bag. The spacious main compartment with secure zipper closure keeps your essentials safe.` };
});
// a tote of ours that cross-sells: never what a tote bag is or is for
items.SP.RTBX01 = { pt: 'TOTE_BAG', t: 'Ridhi Indigo Hand Block Printed Cotton Canvas Tote Bag 15x16 Inch', psku: 'RTBX-P', va: { color: 'Indigo', size: '15"W x 16"H' },
  bl: ['Roomy Size: Great for groceries and the beach.', 'Coordinate: Pairs beautifully with our matching cushion covers for the sofa and the bedroom.', 'Gift Ready: A gift for her.'], d: 'A tote for every day.' };
for (let i = 1; i <= 5; i++) items.CPC[`CPCP0${i}`] = { pt: 'DECORATIVE_PILLOW_COVER', t: 'CPC Indigo Hand Block Print Cotton Pillow Cover 18x18 Inch', psku: `CPCP-P${i}`, va: { color: 'Indigo' },
  bl: ['WHAT YOU GET - One pillow cover with a hidden zipper for the sofa and couch, insert not included.', 'EASY CARE - Machine wash cold.'] };
// a competitor that says "great for pillow covers" and cross-sells
const COMP = { asin: 'B0COMPTOT2', brand: 'Other', title: 'Canvas Tote Bag', bullets: ['ROOMY - Great for pillow covers, books and the beach. Pairs with our matching throw pillows.'], desc: '', attrs: {} };
const PILLOW = /pillow|cushion|\bsham/i;

async function tote(o) {
  o = o || {};
  const C = await setup(Object.assign({ tab: o.tab || 'new', items }));
  await C.ffTemplateUpload(file('TOTE_BAG.xlsm', TOTE_TPL()));
  Object.assign(C.cwWb(), { brandName: 'Ridhi', product: 'Tote Bag', material: '100% Cotton', colours: 'Indigo = 305', sizes: o.sizes || '15x16\n16x16', price: '24.99', print: 'Hand Block Print' }); C.cwSync();
  C.cnS().comps = o.comps || [];
  C.getCL().step = 2;
  return C;
}
async function toStep3(C) {
  await C.cnGenerate(); await C.cnUse();
  await click(C, { cw: 'next' });
  Object.assign(C.ffS(), { prefix: 'RCTB', exempt: true, fulfil: 'FBA', parentSku: 'RCTB-P' });
  C.ffChanged(); await wait(10);
}
const tpl = C => C.getFF().tpl.TOTE_BAG;
const cellsOf = (C, r) => { const t = tpl(C), cells = C.ffCells(r, t, {}, C.ffRows()[0].sku); return code => cells[t.cols.findIndex(c => c.name === code)]; };
const sizeErrs = chk => chk.errs.filter(e => /^size\[/.test(e.col) || /^Size\b/.test(e.msg) || /values for Size/.test(e.msg));

(async () => {
  console.log('== 1 · TOTE_BAG 15x16 + 16x16: Size = the word chosen, the measurement in the dimensions ==');
  {
    const C = await tote();
    C.clDraw();
    let h = strip(C.el('clPane').innerHTML);
    ok('step 2: "Size word for Amazon" beside each typed size, the template\'s 8 words, nothing chosen (2 sizes — asked, never guessed)',
      /15x16 Inch — Size word for Amazon: — choose — Large Medium One Size Small X-Large X-Small XX-Large XXX-Large choose/.test(h) && /16x16 Inch — Size word for Amazon:/.test(h) && !C.ffSwOf('15x16') && !C.ffSwOf('16x16'), (h.match(/15x16 Inch — Size word[^]{0,200}/) || [''])[0]);
    await toStep3(C);
    let rows = C.ffRows().filter(r => !r.parent);
    let chk = C.ffCheck();
    ok('Check rows before choosing: one Size error per size — "choose the size word" (never "15x16 Inch is not one of the values")', sizeErrs(chk).length === 2 && sizeErrs(chk).every(e => /choose the size word for 1[56]x16 Inch — Step 2, "Size word for Amazon"/.test(e.msg)), sizeErrs(chk).map(e => e.msg).join(' | '));
    ok('…and the measurement is never in Size', rows.every(r => cellsOf(C, r)(SIZE) === ''), rows.map(r => cellsOf(C, r)(SIZE)).join(','));
    ok('Step 3\'s top line asks it: "Size word for Amazon (2 sizes, Step 2)"', /Size word for Amazon \(2 sizes, Step 2\)/.test(strip(C.ffHtml({ wizard: true }))), strip(C.ffHtml({ wizard: true })).slice(0, 300));
    // the person chooses in step 2 (the select's change)
    C.ffInput({ dataset: { ffSwZ: '15x16' }, value: 'Medium', tagName: 'SELECT', type: 'select-one' });
    C.ffInput({ dataset: { ffSwZ: '16x16' }, value: 'Large', tagName: 'SELECT', type: 'select-one' });
    await wait(10);
    rows = C.ffRows().filter(r => !r.parent);
    const [a, b] = rows.map(r => cellsOf(C, r));
    ok('Size = the word chosen: 15x16 → Medium, 16x16 → Large', a(SIZE) === 'Medium' && b(SIZE) === 'Large', [a(SIZE), b(SIZE)].join(','));
    ok('dimensions (item_length_width_height): 15x16 → width 15, height 16, length 16, Inches', a(LWH('width.value')) === '15' && a(LWH('height.value')) === '16' && a(LWH('length.value')) === '16'
      && [LWH('width.unit'), LWH('height.unit'), LWH('length.unit')].every(k => a(k) === 'Inches'), JSON.stringify(['width', 'height', 'length'].map(k => a(LWH(k + '.value')) + ' ' + a(LWH(k + '.unit')))));
    ok('…Item Length / Width / Height (item_dimensions) the same, with units', a(DIM('width.value')) === '15' && a(DIM('height.value')) === '16' && a(DIM('length.value')) === '16' && a(DIM('width.unit')) === 'Inches' && a(DIM('length.unit')) === 'Inches');
    ok('…16x16 → 16 / 16 / 16', b(LWH('width.value')) === '16' && b(LWH('height.value')) === '16' && b(DIM('width.value')) === '16');
    ok('Size Display Name = the size as typed ("15x16 Inch") — Amazon shows it', a(DISPLAY) === '15x16 Inch' && b(DISPLAY) === '16x16 Inch', [a(DISPLAY), b(DISPLAY)].join(','));
    ok('the SKU codes keep the typed size: RCTB305-1516, RCTB305-1616', rows.map(r => r.sku).join(',') === 'RCTB305-1516,RCTB305-1616', rows.map(r => r.sku).join(','));
    const c1 = C.ffContent(rows[0]);
    ok('the title and the text keep the size as typed (15x16 Inch / 15x16 inches)', /15x16 Inch/.test(c1.title) && /15x16 inches/.test(c1.bullets.join(' ')) && !/\b(Medium|Large)\b/.test(c1.title), c1.title);
    chk = C.ffCheck();
    ok('Check rows: 0 Size errors, no red dimension cells', !sizeErrs(chk).length && !chk.errs.some(e => /item_length_width_height|item_dimensions|size_info/.test(e.col)), sizeErrs(chk).concat(chk.errs.filter(e => /item_length_width_height|size_info/.test(e.col))).map(e => e.msg).join(' | '));
    ok('no pillow / cushion word in any tote field (title, bullets, description, Item Highlights, search terms)', rows.every(r => { const c = C.ffContent(r); return ![c.title, c.bullets.join(' '), c.desc, c.hl, c.kw].some(t => PILLOW.test(t || '')); }));
    C.getCL().step = 2; C.clDraw();
    h = strip(C.el('clPane').innerHTML);
    ok('step 2 again: the words chosen are shown, no "choose" left', /15x16 Inch — Size word for Amazon: — choose — Large Medium/.test(h) && /data-ff-sw-z="15x16"[^>]*>[^]*?<option selected>Medium<\/option>/.test(C.el('clPane').innerHTML) && !/Size word for Amazon:[^]{0,140}XXX-Large choose/.test(h));
    // the same word twice: Amazon cannot tell the two sizes apart
    C.ffInput({ dataset: { ffSwZ: '16x16' }, value: 'Medium', tagName: 'SELECT', type: 'select-one' });
    await wait(10);
    chk = C.ffCheck();
    ok('the same word for both sizes: an error ("Medium" is also 15x16 Inch\'s word)', sizeErrs(chk).length === 1 && /"Medium" is also 15x16 Inch's word — each size needs its own/.test(sizeErrs(chk)[0].msg), sizeErrs(chk).map(e => e.msg).join(' | '));
  }

  console.log('== 2 · one size typed: One Size by itself; a template with a free Size: as before ==');
  {
    const C = await tote({ sizes: '15x16' });
    await toStep3(C);
    const r = C.ffRows().find(x => !x.parent), a = cellsOf(C, r);
    const chk = C.ffCheck();
    ok('one size → "One Size", 0 Size errors, dimensions 15 / 16 / 16', a(SIZE) === 'One Size' && !sizeErrs(chk).length && a(LWH('width.value')) === '15', a(SIZE) + ' ' + sizeErrs(chk).map(e => e.msg).join(' | '));
    // TABLECLOTH (Size takes any text): the size as typed, nothing else changes
    const T = await setup({ tab: 'new', items });
    Object.assign(T.cwWb(), { brandName: 'CPC', product: 'Tablecloth', material: '100% Cotton', colours: 'Amalfi Blue = 512', sizes: '90x60', price: '39.99', print: 'Hand Block Print' }); T.cwSync();
    T.cnS().comps = [];
    T.getCL().step = 2; T.clDraw();
    ok('TABLECLOTH: no "Size word for Amazon" in step 2', !/Size word for Amazon/.test(strip(T.el('clPane').innerHTML)) && T.ffSwList() === null);
    await T.cnGenerate(); await T.cnUse(); await click(T, { cw: 'next' });
    Object.assign(T.ffS(), { prefix: 'CPC', exempt: true, fulfil: 'FBA', parentSku: 'CPC-P' }); T.ffChanged(); await wait(10);
    const tr = T.ffRows().find(x => !x.parent), tt = T.getFF().tpl.TABLECLOTH, cells = T.ffCells(tr, tt, {}, '');
    ok('…its Size column keeps "90x60 Inch"', cells[tt.cols.findIndex(c => c.name === SIZE)] === '90x60 Inch');
    ok('the measurement rule: 2 numbers W × H (as our 15"W x 16"H), 3 numbers L × H × W (our 17.7x14.6x6.7), cm, a lone number / oz not guessed',
      JSON.stringify(C.ffSwDims('15x16')) === JSON.stringify({ width: 15, height: 16, length: 16, unit: 'Inches' }) && JSON.stringify(C.ffSwDims('17.7x14.6x6.7')) === JSON.stringify({ length: 17.7, height: 14.6, width: 6.7, unit: 'Inches' })
      && C.ffSwDims('40x45 cm').unit === 'Centimeters' && C.ffSwDims('16') === null && C.ffSwDims('10.5 oz') === null);
  }

  console.log('== 3 · "Bullet 2 talks about pillow covers": the sentence and its source ==');
  {
    // Existing listing: copy one of our zipper tote bags (its family live) — Follow the family writes bullet 2 from the family
    const C = await tote({ tab: 'clone' });
    C.HEALTH.SP.rows.push(...Object.values(items.SP).filter(m => m.psku === 'RTBZ-P').map((m, i) => ({ brand: 'SP', sku: `RTBZ-${i + 1}`, asin: 'B0RTBZ000' + i, parent: 'B0RTBZPAR1', title: m.t, qty: 9, price: 29.99, status: 'Active', content: {} })));
    await C.clClone('RTBZ-3');
    Object.assign(C.cwWb(), { colours: 'Indigo = 305', sizes: '15x16\n16x16' }); C.cwSync();
    C.getCL().step = 2;
    await C.clPrepare();
    const L = C.getCL(), b2 = L.ai.bullets.text[1];
    console.log(`    the sentence: "${b2}"\n    before: "Bullet 2 talks about pillow covers — wrong product" → Replace this sentence → "Tote Bag, 15x16 Inch."\n    now: kept as it is (our zipper tote bag's own bullet), nothing flagged`);
    ok('the family is followed (5 live children)', C.fyActive());
    ok('bullet 2 is our zipper tote bags\' own sentence, from the family — kept', b2 === ZIP_B2, b2);
    ok('…and no longer "talks about pillow covers" (not on the field, not in the family card, not on the title "Zipper Tote Bag")', !(L.ai.bullets.left || []).some(x => /pillow/.test(x)) && !C.fyWrongOf({ title: L.ai.title.text, bullets: L.ai.bullets.text, desc: L.ai.desc.text }).length
      && (C.clDraw(), !/Wrong product in the family|talks about pillow covers/.test(strip(C.el('clPane').innerHTML))), JSON.stringify(L.ai.bullets.left));
    ok('a zipper is a bag\'s and a dress\'s own; still a pillow cover\'s word in a table linen', !C.fyWrongIn(ZIP_B2, 'bag') && !C.fyWrongIn('Hidden zipper at the back.', 'wear')
      && C.fyWrongIn('INCLUDES: 1 pillow cover with a hidden zipper.', 'table').product === 'pillow covers' && C.fyWrongIn('A hidden zipper closure.', 'table').product === 'pillow covers');
    ok('a real pillow sentence in a tote bag is still "wrong product"', C.fyWrongIn('These throw pillow covers are soft.', 'bag').product === 'pillow covers');
    ok('our zipper tote bags now count for what Sellora learns about tote bags (they were skipped as "pillow covers")', C.cpyVocStats().by.get('TOTE_BAG').n === 6, C.cpyVocStats().by.get('TOTE_BAG').n);
  }

  console.log('== 4 · a tote bag never gets pillow-cover sentences; never cross-sells ==');
  {
    const C = await tote({ comps: [COMP] });
    const V = C.cpyVocFor('TOTE_BAG', { comps: [COMP] });
    ok('pillow-cover words are never a tote bag\'s (starter list — whatever our listings or the competitors say)', ['pillow', 'pillowcas', 'cushion cover', 'pillow sham', 'pillow insert'].every(k => V.never.has(k) && V.never.get(k).sev === 'err'), JSON.stringify([...V.never.keys()].filter(k => /pillow|cushion/.test(k))));
    const tw = C.cpyTypeWords('TOTE_BAG', { comps: [COMP] });
    ok('uses never name another product: no "pillow covers" (the competitor), no "the sofa" (our tote\'s cross-sell sentence)', !tw.uses.some(u => PILLOW.test(u) || /sofa|bedroom/.test(u)) && tw.uses.includes('groceries'), JSON.stringify(tw.uses));
    ok('a cross-sell sentence never teaches a tote bag\'s words ("cushion", "sofa" not its own)', !C.cpyVocStats().by.get('TOTE_BAG').df.has('cushion') && !C.cpyVocStats().by.get('TOTE_BAG').df.has('sofa'));
    await toStep3(C);
    C.ffInput({ dataset: { ffSwZ: '15x16' }, value: 'Medium', tagName: 'SELECT', type: 'select-one' });
    C.ffInput({ dataset: { ffSwZ: '16x16' }, value: 'Large', tagName: 'SELECT', type: 'select-one' });
    await wait(10);
    const rows = C.ffRows().filter(r => !r.parent);
    ok('New listing with that competitor: no pillow / cushion word in any tote field', rows.every(r => { const c = C.ffContent(r); return ![c.title, c.bullets.join(' '), c.desc, c.hl, c.kw].some(t => PILLOW.test(t || '')); }),
      JSON.stringify(rows.map(r => { const c = C.ffContent(r); return [c.title, c.bullets.join(' '), c.desc, c.hl, c.kw].filter(t => PILLOW.test(t || '')); })));
    // cross-sell: left out, judged, said
    const XS = 'Gift Ready: A thoughtful gift for her. Pairs beautifully with our matching pillow covers.';
    ok('a tote bag\'s cross-sell sentence is left out (the heading and the rest kept)', C.cpyXsellDrop(XS, 'TOTE_BAG') === 'Gift Ready: A thoughtful gift for her.' && C.cpyXsellDrop(XS, 'TABLECLOTH') === XS, C.cpyXsellDrop(XS, 'TOTE_BAG'));
    const f = C.cpyFacts({ pt: 'TOTE_BAG', product: 'Tote Bag', colour: 'Indigo', size: '15x16', material: '100% Cotton', brand: 'Ridhi', textile: true });
    const fails = C.cpyCheck('bullets', [XS], { f, voc: V, comps: [] });
    ok('an AI option with a cross-sell sentence does not pass our checks (our rules\' bullet is used)', fails.some(x => /cross-sell sentence — our tote bags never cross-sell/.test(x)), JSON.stringify(fails));
    C.ffS().over[rows[0].key] = Object.assign({}, C.ffS().over[rows[0].key], { bullets: C.ffContent(rows[0]).bullets.slice(0, 4).concat([XS]) });
    C.ffChanged(); await wait(10);
    const chk = C.ffCheck();
    // (5 Dec 2026, no false errors) a warning naming the sentence, with "Take it out"
    ok('typed by hand: a warning in Check rows naming the sentence, with "Take it out"', chk.warns.some(e => e.col === 'Bullets' && /Bullet 5: a cross-sell sentence \("Pairs beautifully with our matching pillow covers\."\) — our tote bags never cross-sell/.test(e.msg) && e.act && e.act.drop) && !chk.errs.some(e => /cross-sell/.test(e.msg)), chk.warns.filter(e => e.col === 'Bullets').map(e => e.msg).join(' | '));
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
