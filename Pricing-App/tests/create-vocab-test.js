/* Create Listing — CONTENT MUST FIT THE PRODUCT TYPE (4 Dec 2026, part B), listing-copy.js cpyVoc* + the neutral writing + flat-file.js
 * Check rows. A tote bag got "drapes neatly over the edges and frames every place setting", "ready to set the table", "under plates and
 * glasses". Now, for EVERY product type (no fixed list):
 *   - its OWN words are learned from our listings of the type, its template, the Reference ASIN, our PPC / scout words, the competitors;
 *   - ANOTHER TYPE'S WORD (≥ 30 % of that type's listings, none of this type's): an ERROR in Check rows — a WARNING when either type has
 *     fewer than 5 listings of ours; the STARTER LIST always errors (table words on a non-table type, zipper / insert on a table linen,
 *     handle / shoulder / strap on a pillow cover); a shape word on a type that uses none; the team's "allow this word" list wins;
 *   - our general sentences are neutral ("this tote bag"), never "the table" unless it is a table linen; type facts only when known;
 *   - the AI's text with another type's words is refused (our rules' instead).
 *   6 types: TABLECLOTH, TABLE_RUNNER, TOTE_BAG, PILLOW, APRON, and POUCH (never listed) — each its own format, no other type's words.
 *   node tests/create-vocab-test.js        (VOCAB_SHOW=1 prints each type's text) */
const { setup } = require('./stock-import-test.js');
const { tablecloth2 } = require('./tablecloth2-fixture.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const file = (name, b) => ({ name, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) });
const wait = ms => new Promise(r => setTimeout(r, ms));
const click = (C, d) => C.cwClick({ dataset: d, disabled: false });
const SHOW = !!process.env.VOCAB_SHOW;

/* ----- the listing cache: 5 types of ours ----- */
const items = { SP: {}, CPC: {} };
// CPC tablecloths (7): table words
for (let i = 1; i <= 7; i++) items.CPC[`CPCH0${i}`] = { t: `CPC Amalfi Blue Hand Block Print Round Tablecloth ${80 + i * 2} Inch`, psku: `CPCH-P${i}`, va: { color: 'Amalfi Blue', size: `${80 + i * 2} Inch Round` },
  bl: ['PACKAGE INCLUDES - One tablecloth that drapes over the edges with a generous overhang.', 'UNIQUE DESIGN - Frames every place setting at the dining table.', 'PREMIUM MATERIAL - Lays smooth under plates and glasses.', 'EASY CARE - Machine wash cold.', 'PERFECT GIFT - For hosts and centerpiece lovers.'] };
// CPC table runners (5)
for (let i = 1; i <= 5; i++) items.CPC[`CPCR0${i}`] = { pt: 'TABLE_RUNNER', t: `CPC Sage Hand Block Print Table Runner 13x${70 + i} Inch`, psku: `CPCR-P${i}`, va: { color: 'Sage' },
  bl: ['RUNNER SIZE - A long runner for the dining table and sideboard.', 'RUNNER CARE - Machine wash cold.'] };
// Ridhi tote bags (5): bag words
const TOTE = ['Roomy Size:', 'Strong Handles:', 'Cotton Canvas:', 'Everyday Use:', 'Gift Ready:'];
['Indigo', 'Mustard', 'Sage', 'Rose', 'Teal'].forEach((c, i) => {
  items.SP[`RTB0${i + 1}`] = { pt: 'TOTE_BAG', t: `Ridhi Tote Bag - ${c} Hand Block Print Cotton 15x16 Inch`, psku: `RTB-P${i}`, va: { color: c, size: '15x16 Inch' }, hl: ['Reusable Shopping Bag for Groceries, Beach and Errands'],
    bl: TOTE.map(h => `${h} Carries a laptop, a water bottle and groceries; the shoulder strap and inner pocket keep it easy on errands.`), d: 'A roomy everyday tote for the market and the beach.\n\nCotton canvas, folds flat.' };
});
// CPC pillow covers (5): bedding words
const PIL = ['WHAT YOU GET -', 'THE PRINT -', 'THE FABRIC -', 'HIDDEN ZIPPER -', 'EASY CARE -', 'GIFTING -'];
for (let i = 1; i <= 5; i++) items.CPC[`CPCP0${i}`] = { pt: 'PILLOW', t: `CPC Indigo Hand Block Print Cotton Pillow Cover 18x18 Inch`, psku: `CPCP-P${i}`, va: { color: 'Indigo' },
  bl: PIL.map(h => `${h} One cushion cover with a hidden zipper for the sofa and couch, insert not included.`) };
// Ridhi aprons (5): kitchen words, 4 bullets
const APR = ['Fits Most:', 'Deep Pockets:', 'Hand Block Printed:', 'Easy Care:'];
for (let i = 1; i <= 5; i++) items.SP[`RAP0${i}`] = { pt: 'APRON', t: `Ridhi Indigo Hand Block Print Cotton Apron for Women`, psku: `RAP-P${i}`, va: { color: 'Indigo' },
  bl: APR.map(h => `${h} Adjustable neck strap and long waist ties, two deep pockets for cooking, baking and gardening.`) };
const OPTS = { items };
const TYPES = {
  TABLECLOTH: { brand: 'CPC', tplBrands: null, wb: { product: 'Tablecloth', colours: 'Amalfi Blue = 512', sizes: '90 Round' }, n: 7 },
  TABLE_RUNNER: { brand: 'CPC', tplBrands: null, wb: { product: 'Table Runner', colours: 'Sage = 410', sizes: '13x72' }, n: 7 },
  TOTE_BAG: { brand: 'Ridhi', tplBrands: ['Ridhi'], wb: { product: 'Tote Bag', colours: 'Indigo = 305', sizes: '15x16' }, n: 5 },
  PILLOW: { brand: 'CPC', tplBrands: null, wb: { product: 'Pillow Cover', colours: 'Indigo = 305', sizes: '18x18' }, n: 6 },
  APRON: { brand: 'Ridhi', tplBrands: ['Ridhi'], wb: { product: 'Apron', colours: 'Indigo = 305', sizes: '28x32' }, n: 4 },
  POUCH: { brand: 'Ridhi', tplBrands: ['Ridhi'], wb: { product: 'Pouch', colours: 'Indigo = 305', sizes: '8x6' }, n: 5 },
};
async function typePage(pt) {
  const T = TYPES[pt];
  const C = await setup(Object.assign({ tab: 'new' }, OPTS));
  if (pt !== 'TABLECLOTH') await C.ffTemplateUpload(file(`${pt}.xlsm`, new Uint8Array(tablecloth2(Object.assign({ pt }, T.tplBrands ? { brands: T.tplBrands } : {})))));
  Object.assign(C.cwWb(), { brandName: T.brand, material: '100% Cotton', price: '24.99', print: 'Hand Block Print' }, T.wb); C.cwSync(); C.cnS().comps = [];
  C.getCL().step = 2;
  return C;
}
const TABLE_WORDS = /\b(?:tables?|drap(?:e|es|ed|ing)|place settings?|seats?|seating|plates?|dining|tableware|centerpiece|dinners?)\b/i;

(async () => {
  console.log('== 1 · six product types: each its own format, no other type\'s words ==');
  for (const pt of Object.keys(TYPES)) {
    const C = await typePage(pt), T = TYPES[pt];
    ok(`${pt}: the template is the listing's type`, C.getCL().pt === pt);
    await C.cnGenerate();
    const g = C.cnS().gen, bl = g.bullets.filter((b, i) => g.on[i]).map(b => b.text), title = g.titles[g.pick].text;
    const c = { title, bullets: bl, desc: g.desc.text, hl: g.hl.text };
    if (SHOW) console.log(`\n--- ${pt}\n${JSON.stringify(c, null, 2)}`);
    // (13 Dec 2026) exactly 5 bullets for every type, table linens too (the count our listings use only decided it before)
    ok(`${pt}: 5 bullets (exactly 5 for every type)`, bl.length === 5, bl.length + ' — ' + C.fyHeadsOf(bl).join(' | '));
    const probs = C.cpyVocProblems(c, pt);
    ok(`${pt}: Check rows finds no other type's word in our text`, !probs.length, JSON.stringify(probs));
    if (!C.cpyIsLinen(pt)) ok(`${pt}: no table words at all (table, drape, place setting, seats, plates, dining …)`, !TABLE_WORDS.test([c.desc, c.hl].concat(bl).join(' ')), [c.desc, c.hl].concat(bl).join(' ').match(TABLE_WORDS));
    if (pt === 'TOTE_BAG' || pt === 'APRON' || pt === 'POUCH') ok(`${pt}: no shape word in the title or the text`, !/\b(?:square|rectangle|rectangular|oblong|round|oval)\b/i.test([title, c.desc].concat(bl).join(' ')), title);
    if (pt === 'TABLECLOTH') ok('TABLECLOTH: its table sentences as before (fit, the drop tip, seating)', /drapes neatly over the edges/.test(bl.join(' ')) || /Measure your table/.test(bl.join(' ')) || /seats/.test(bl.join(' ')), bl.join(' | '));
  }

  console.log('== 2 · the words of a type: learned, the starter list, warnings, the team\'s allowed words ==');
  {
    const C = await typePage('TOTE_BAG');
    const V = C.cpyVocFor('TOTE_BAG');
    const w = k => V.never.get(C.cpyVocPhrase(k));
    ok('TOTE_BAG: 5 listings of ours', V.n === 5);
    ok('starter list (always an error): table, drape, place setting, seats, plates, dining, over the edges', ['table', 'drape', 'place setting', 'seats', 'plates', 'dining', 'over the edges'].every(k => w(k) && w(k).sev === 'err' && w(k).starter), [...V.never.keys()].slice(0, 30).join(','));
    // (5 Dec 2026, no false errors) learned words are warnings (with Allow) — only the starter list is an error
    ok('learned from 10 tablecloths (none of our 5 totes says them): "overhang", "centerpiece", "sideboard" is a runner\'s — warnings', ['overhang', 'centerpiece'].every(k => w(k) && w(k).sev === 'warn' && /tablecloth/.test(w(k).of)) && w('sideboard') && /table runner/.test(w('sideboard').of), JSON.stringify(['overhang', 'centerpiece', 'sideboard'].map(w)));
    ok('…a word the tote bag\'s TEMPLATE uses is its own (this test template is Amazon\'s tablecloth one relabelled: "tablecloth" is in its lists)', !w('tablecloth'));
    ok('…and from the pillow covers: "cushion", "couch" — warnings (5 pillow covers, 5 totes)', ['cushion', 'couch'].every(k => w(k) && w(k).sev === 'warn'), JSON.stringify(['cushion', 'couch'].map(w)));
    ok('never a tote bag\'s own word (laptop, groceries, strap, pocket), nor a common one (soft, cotton, gift), nor a colour name (Amalfi)', ['laptop', 'grocery', 'strap', 'pocket', 'soft', 'cotton', 'gift', 'amalfi'].every(k => !w(k)));
    ok('a table linen\'s own group never judges its companions: a TABLECLOTH may name a runner (same group)', !C.cpyVocFor('TABLECLOTH').never.has(C.cpyVocPhrase('runner')) && !C.cpyVocFor('TABLECLOTH').never.has(C.cpyVocPhrase('sideboard')));
    ok('TABLECLOTH: the starter list — zipper, zip, insert', ['zipper', 'zip', 'insert'].every(k => C.cpyVocFor('TABLECLOTH').never.get(C.cpyVocPhrase(k)) && C.cpyVocFor('TABLECLOTH').never.get(C.cpyVocPhrase(k)).sev === 'err'));
    ok('PILLOW: the starter list — handle, shoulder, strap', ['handle', 'shoulder', 'strap'].every(k => C.cpyVocFor('PILLOW').never.get(C.cpyVocPhrase(k)) && C.cpyVocFor('PILLOW').never.get(C.cpyVocPhrase(k)).starter));
    const P = C.cpyVocFor('POUCH');
    ok('POUCH (never listed — 0 listings): learned words only WARNINGS ("overhang" warn), the starter list still errors ("table" err)', P.n === 0 && P.never.get('overhang').sev === 'warn' && P.never.get(C.cpyVocPhrase('table')).sev === 'err', JSON.stringify([P.never.get('overhang'), P.never.get(C.cpyVocPhrase('table'))]));

    // the hits, as Check rows says them
    const bad = { bullets: ['Roomy Size: A generous tote bag that drapes neatly over the edges and frames every place setting.', 'Strong Handles: Ready to set the table, under plates and glasses.', 'Cotton Canvas: A rectangle tote bag, like a centerpiece.'], desc: 'Gather around a table that feels special.', hl: 'Decorative Boho Farmhouse Table Linen for Dining' };
    const pr = C.cpyVocProblems(bad, 'TOTE_BAG');
    const b1 = pr.find(p => /^Bullet 1/.test(p.msg));
    ok('bullet 1: an ERROR naming the words — "drapes", "over the edges", "place setting" (a table linen\'s word)', b1 && b1.sev === 'err' && /"drapes" \(a table linen's word\)/.test(b1.msg) && /"over the edges"/.test(b1.msg) && /"place setting"/.test(b1.msg) && /our tote bags never use them/.test(b1.msg), JSON.stringify(pr));
    ok('bullet 2: "table", "plates"; bullet 3: "rectangle" (a shape word), "centerpiece" (a tablecloth\'s word)', pr.some(p => /^Bullet 2/.test(p.msg) && /"table"/.test(p.msg) && /"plates"/.test(p.msg)) && pr.some(p => /^Bullet 3/.test(p.msg) && p.sev === 'err' && /"rectangle" \(a shape word\)/.test(p.msg)) && pr.some(p => /^Bullet 3/.test(p.msg) && p.sev === 'warn' && /"centerpiece" \(a tablecloth's word\)/.test(p.msg)), JSON.stringify(pr));
    ok('the description and Item Highlights too', pr.some(p => p.col === 'Description' && /"table"/.test(p.msg)) && pr.some(p => p.col === 'Item Highlights' && /"dining"/.test(p.msg)));
    ok('a companion after a cross-sell phrase is not one; "all year round" is not a shape', !C.cpyVocProblems({ bullets: ['Gift Ready: pairs beautifully with our matching table runners.', 'Everyday Use: carried all year round.'] }, 'TOTE_BAG').length);

    // Check rows
    await C.cnGenerate(); await C.cnUse();
    await click(C, { cw: 'next' });
    Object.assign(C.ffS(), { prefix: 'RTB', exempt: true, fulfil: 'FBA', parentSku: 'RTB-PX' });
    C.ffChanged(); await wait(10);
    const row = C.ffRows().find(r => !r.parent);
    let chk = C.ffCheck();
    ok('Check rows: our own tote text — no "another product type" error or warning', !chk.errs.concat(chk.warns).some(x => /another product type/.test(x.msg)), chk.errs.concat(chk.warns).filter(x => /another product type/.test(x.msg)).map(x => x.msg).join(' | '));
    C.ffS().over[row.key] = Object.assign({}, C.ffS().over[row.key], { bullets: bad.bullets, desc: bad.desc });
    C.ffChanged(); await wait(10);
    chk = C.ffCheck();
    ok('typed with a tablecloth\'s sentences: ERRORS in Check rows (Bullets, Description) — the download is blocked', chk.errs.filter(x => /another product type's words/.test(x.msg)).length >= 4 && chk.errs.some(x => x.col === 'Description' && /"table"/.test(x.msg)), chk.errs.map(x => x.col + ': ' + x.msg).join(' | '));
    // the team allows "table" for Ridhi · Tote Bag
    C.getCL().step = 2; C.clDraw();
    let h = strip(C.el('clPane').innerHTML);
    ok('step 2: "Words of Ridhi · Tote Bag" — never in a tote bag: table, drape … and the allow box', /Words of Ridhi · Tote Bag learned from 5 listings of ours · no shape words/.test(h) && /Never in a tote bag/.test(h) && /Allow this word/.test(h), (h.match(/Words of Ridhi[^]{0,300}/) || [''])[0]);
    C.CPY_VOC.in = 'table';
    await C.cpyClick({ dataset: { cpy: 'vocadd' } });
    ok('Allow "table": the team\'s list (this page — the test site saves nothing shared)', C.cpyVocFor('TOTE_BAG').allow.includes('table') && !C.cpyVocFor('TOTE_BAG').never.has('tabl'));
    C.ffChanged(); await wait(10);
    chk = C.ffCheck();
    ok('…"table" is no longer flagged; "drapes" still is', !chk.errs.some(x => /"table"/.test(x.msg)) && chk.errs.some(x => /"drapes"/.test(x.msg)), chk.errs.map(x => x.msg).join(' | '));
    await C.cpyClick({ dataset: { cpy: 'vocdel', cpyW: 'table' } });
    ok('…stop allowing it: flagged again', C.cpyVocFor('TOTE_BAG').never.has('tabl'));
  }

  console.log('== 3 · a type with no listing of ours: warnings, and the format said ==');
  {
    const C = await typePage('POUCH');
    await C.cnGenerate(); await C.cnUse();
    await click(C, { cw: 'next' });
    Object.assign(C.ffS(), { prefix: 'RPO', exempt: true, fulfil: 'FBA', parentSku: 'RPO-P' });
    C.ffChanged(); await wait(10);
    const row = C.ffRows().find(r => !r.parent);
    let chk = C.ffCheck();
    ok('Check rows WARNS: "Ridhi has no pouch listing of ours yet — the format is our default (5 bullets), please review the text"', chk.warns.some(x => x.col === 'Format' && x.msg === 'Ridhi has no pouch listing of ours yet — the format is our default (5 bullets), please review the text'), chk.warns.map(x => x.msg).join(' | '));
    C.ffS().over[row.key] = Object.assign({}, C.ffS().over[row.key], { bullets: ['Size & Fit: Works like a little overhang for your desk.'] });
    C.ffChanged(); await wait(10);
    chk = C.ffCheck();
    ok('…a learned word ("overhang") on a type with 0 listings: a WARNING, not an error', chk.warns.some(x => /may have another product type's words: "overhang"/.test(x.msg)) && !chk.errs.some(x => /"overhang"/.test(x.msg)), chk.warns.concat(chk.errs).map(x => x.msg).join(' | '));
  }

  console.log('== 4 · the AI\'s text with another type\'s words is refused; the AI is told the words ==');
  {
    const C = await typePage('TOTE_BAG');
    const ctx = C.cpyCtxNew(C.cnFacts());
    const B = C.cpyPickBullets([['Roomy Size: Drapes neatly over the edges of your table.', 'Roomy Size: Carries your laptop and groceries with room to spare.'], ['Strong Handles: Sets the table in style.']], ['Roomy Size: ours.', 'Strong Handles: ours.'], ctx);
    ok('bullet 1: the AI\'s first option has table words — its second (a tote bag\'s) is taken; bullet 2: none passes — ours', B.text[0] === 'Roomy Size: Carries your laptop and groceries with room to spare.' && B.text[1] === 'Strong Handles: ours.', JSON.stringify(B.text));
    const H = C.cpyPick('hl', ['Decorative Boho Table Cover for Dining and Kitchen'], 'Decorative Boho for Beach, Errands', ctx);
    ok('Item Highlights with "table": refused, said why', H.by === 'rules' && /another product type's word: "table"/.test(H.why), JSON.stringify(H));
    const D = C.cpyPick('desc', ['Gather around a table with family.'], 'ours', ctx);
    ok('a description with "table": refused', D.by === 'rules');
    const d = C.cnAiFacts(C.cnFacts());
    ok('the AI is told: vocab.never (table, drape, place setting … overhang) and the type\'s own words', d.vocab && d.vocab.productType === 'TOTE_BAG' && ['table', 'drape', 'place setting', 'overhang'].every(x => d.vocab.never.includes(x)) && d.vocab.own.length > 5, JSON.stringify(d.vocab).slice(0, 400));
    const gs = require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'Pricing-API', 'ListingAI.gs'), 'utf8');
    ok('ListingAI.gs: WORDS OF THE TYPE (FACTS.vocab) — never a word in FACTS.vocab.never; "this tote bag", never "the table" unless a table linen', /WORDS OF THE TYPE \(FACTS\.vocab, 4 Dec 2026\)/.test(gs) && /NEVER use a word or phrase in FACTS\.vocab\.never/.test(gs) && /never "the table" unless it is a table/.test(gs));
  }

  console.log('== 5 · a type\'s own facts only when known ==');
  {
    const C = await typePage('TOTE_BAG');
    const f = C.cpyFacts({ pt: 'TOTE_BAG', product: 'Tote Bag', size: '15x16', material: '100% Cotton', extra: C.cpyTypeFacts({ handle_type: 'Cotton Webbing', closure_type: 'Magnetic Snap', number_of_pockets: '2' }) });
    ok('known: "Cotton Webbing handles…", "magnetic snap closure", "2 pockets"', /Cotton webbing handles make it easy to carry/i.test(C.cpyTypePieces(f).join(' ')) && /magnetic snap closure/.test(C.cpyTypePieces(f).join(' ')) && /2 pockets keep/.test(C.cpyTypePieces(f).join(' ')), C.cpyTypePieces(f).join(' '));
    const B = C.cpyBullets(f, { ppc: [], scout: [] }, [], { heads: ['Roomy Size:', 'Strong Handles:', 'Gift Ready:'], fill: true });
    ok('…the "Strong Handles:" heading gets the handle facts', /^Strong Handles: Cotton webbing handles make it easy to carry/i.test(B.bullets[1]), B.bullets[1]);
    const f0 = C.cpyFacts({ pt: 'TOTE_BAG', product: 'Tote Bag', size: '15x16' });
    ok('not known: no handle / closure claim at all', !C.cpyTypePieces(f0).length && !/handle|closure/i.test(C.cpyBullets(f0, { ppc: [], scout: [] }, [], { heads: ['Roomy Size:', 'Strong Handles:'], fill: true }).bullets.join(' ').replace(/^Strong Handles:/m, '').replace('Strong Handles:', '')));
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
