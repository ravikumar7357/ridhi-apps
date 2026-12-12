/* Create Listing — OUR LISTING'S FORMAT PER PRODUCT TYPE, with an optional Reference ASIN (4 Dec 2026, part A), listing-copy.js cpyFmt* /
 * cpyRef* / cpyTitle* + create-new.js, create-listing.js, family-format.js, flat-file.js.
 *   A tote bag was written in a tablecloth's format (7 bullets "SIZE & FIT -", "Rectangle Tote Bag"). Now:
 *   1 REFERENCE ASIN (step 2, both tabs, optional): one of OUR listings (cache → its SKU → live read) — its title ORDER and separators, its
 *     bullet count and headings exactly, its bullets' length, its description's paragraphs, its highlight length. "Format from B0… (our
 *     tote bag)". A competitor's ASIN: "This ASIN isn't one of our listings". Priority: reference > family > team-saved > learned > default.
 *   2 NO REFERENCE: learned from our listings of the brand + type — their count (a tote 5, not 7); TABLE LINENS keep 7 and are unchanged.
 *   3 A TYPE NEVER LISTED: 5 bullets "Heading: paragraph" — and saved as the brand + type style on the first flat-file download.
 *   On top: our title rules, shape only where the type uses one, sizes as written, highlights never a title word.
 *   node tests/create-format-test.js        (FORMAT_SHOW=1 prints the tote bag before / after) */
const { setup } = require('./stock-import-test.js');
const { tablecloth2 } = require('./tablecloth2-fixture.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const file = (name, b) => ({ name, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) });
const wait = ms => new Promise(r => setTimeout(r, ms));
const click = (C, d) => C.cwClick({ dataset: d, disabled: false });
const SHOW = !!process.env.FORMAT_SHOW;

/* ----- the listing cache ----- */
const sent = (h, s) => `${h} ${s}`;
// Ridhi's tote bags (4): 5 bullets "Heading: paragraph", about 200 characters, title Brand · Product - Colour · Print · Material · Size
const TOTE_LEARNED = ['Roomy Size:', 'Strong Handles:', 'Cotton Canvas:', 'Everyday Use:', 'Gift Ready:'];
const toteBody = 'Carries a laptop, a water bottle, groceries and a book with room to spare, and folds flat into a drawer when you do not need it at all.';
const items = { SP: {}, CPC: {} };
['Indigo', 'Mustard', 'Sage', 'Rose'].forEach((c, i) => {
  items.SP[`RTB0${i + 1}`] = { pt: 'TOTE_BAG', t: `Ridhi Tote Bag - ${c} Hand Block Print Cotton 15x16 Inch`, bl: TOTE_LEARNED.map(h => sent(h, toteBody)), psku: `RTB-P${i}`,
    d: `A roomy everyday tote, hand block printed in ${c}. It carries the day.\n\nCotton canvas with strong handles, folds flat.`, hl: ['Reusable Shopping Bag for Groceries, Beach and Errands'], va: { color: c, size: '15x16 Inch' } };
});
// the REFERENCE (one of Ridhi's tote bags, written another way): Brand · Colour · Print · Material · Product | Size, 5 other headings,
// shorter bullets (~130), a 3-paragraph description
const REF_HEADS = ['Spacious Size:', 'Sturdy Handles:', 'Hand Block Printed:', 'Soft Cotton:', 'Thoughtful Gift:'];
items.SP['RTB-REF'] = { asin: 'B0REFTOTE1', pt: 'TOTE_BAG', t: 'Ridhi Rust Orange Hand Block Print Cotton Tote Bag | 15x16 Inch', psku: 'RTB-REFP',
  bl: REF_HEADS.map(h => sent(h, 'Holds a laptop, a bottle and groceries; light, washable and easy to carry every day.')),
  d: 'A tote for every day.\n\nHand block printed in Rust Orange on soft cotton.\n\nFrom Ridhi.', hl: ['Reusable Grocery Bag for Market, Beach and Errands'], va: { color: 'Rust Orange', size: '15x16 Inch' } };
// CPC tablecloths (7): their style — table linens keep 7 bullets and everything else as before
const CPC_STYLE = ['PACKAGE INCLUDES -', 'UNIQUE DESIGN -', 'PREMIUM MATERIAL -', 'EASY CARE -', 'PERFECT GIFT -'];
for (let i = 1; i <= 7; i++) items.CPC[`CPCH0${i}`] = { t: `CPC Amalfi Blue Hand Block Print 100% Cotton Round Tablecloth ${80 + i * 2} Inch`, bl: CPC_STYLE.map(h => `${h} A soft cotton table linen with a hand block printed pattern, made for everyday dining and parties.`), psku: `CPCH-P${i}`, va: { color: 'Amalfi Blue', size: `${80 + i * 2} Inch Round` } };
// CPC pillow covers (5): their own style, 6 bullets "HEADING - …", no shape in the title
const PIL = ['WHAT YOU GET -', 'THE PRINT -', 'THE FABRIC -', 'HIDDEN ZIPPER -', 'EASY CARE -', 'GIFTING -'];
for (let i = 1; i <= 5; i++) items.CPC[`CPCP0${i}`] = { pt: 'PILLOW', t: `CPC Indigo Hand Block Print Cotton Pillow Cover 18x18 Inch`, bl: PIL.map(h => `${h} One cushion cover with a hidden zipper, insert not included, soft cotton for the sofa.`), psku: `CPCP-P${i}` };
const OPTS = { items, ba: q => (q.lfix === 'get' && LIVE[q.sku] ? LIVE[q.sku] : {}) };
const LIVE = {};
async function totePage(C, tab) {
  await C.ffTemplateUpload(file('TOTE_BAG.xlsm', new Uint8Array(tablecloth2({ pt: 'TOTE_BAG', brands: ['Ridhi'] }))));
  if (tab !== 'clone') { Object.assign(C.cwWb(), { method: 'block', brandName: 'Ridhi', product: 'Tote Bag', material: '100% Cotton', colours: 'Indigo = 305', sizes: '15x16', price: '24.99', print: 'Hand Block Print' }); C.cwSync(); C.cnS().comps = []; }
  C.getCL().step = 2;
}
const TABLE_WORDS = /\b(?:tables?|drapes?|place setting|seats?|plates?|dining|tablecloth)\b/i;

(async () => {
  console.log('== 1 · a TOTE BAG with a REFERENCE ASIN (New listing) ==');
  let before = null, after = null;
  {
    const C = await setup(Object.assign({ tab: 'new' }, OPTS));
    await totePage(C);
    ok('the TOTE_BAG template is the listing\'s type', C.getCL().pt === 'TOTE_BAG');
    // a competitor's ASIN: not ours — never the format model
    await C.cpyRefUse('B0COMPETI1');
    ok('a competitor\'s ASIN: "This ASIN isn\'t one of our listings" — no format taken', /This ASIN isn't one of our listings \(B0COMPETI1\)/.test(C.getCL().ref.err) && !C.cpyRefOn(), C.getCL().ref && C.getCL().ref.err);
    C.clDraw();
    ok('…said in step 2 under the box', /This ASIN isn't one of our listings/.test(strip(C.el('clPane').innerHTML)));
    await C.cpyRefUse('https://www.amazon.com/dp/B0REFTOTE1?th=1');
    const R = C.getCL().ref;
    ok('our ASIN (as a link): found in the listing cache — its SKU RTB-REF, Ridhi\'s account', C.cpyRefOn() && R.sku === 'RTB-REF' && R.acct === 'SP' && R.asin === 'B0REFTOTE1', JSON.stringify(R && { sku: R.sku, err: R.err }));
    C.clDraw();
    let h = strip(C.el('clPane').innerHTML);
    ok('step 2: "Format from B0REFTOTE1 (our tote bag)"', /Format from B0REFTOTE1 \(our tote bag\)/.test(h), (h.match(/Reference ASIN[^]{0,400}/) || [''])[0]);
    ok('…and the format line: 5 bullets "Heading: paragraph", the title order', /Format: 5 bullets \(always 5\) · "Heading: paragraph" · description 3 paragraphs/.test(h) && /title Brand · Colour · Print · Material · Product · Size/.test(h) && /no shape word/.test(h), (h.match(/Format: [^]{0,260}/) || [''])[0]);
    const fm = C.cpyFmtFor({ pt: 'TOTE_BAG' });
    ok('cpyFmtFor: from the reference — 5 headings exactly, count 5 (not 7), no shape', fm.from === 'ref' && fm.count === 5 && fm.heads.join('|') === REF_HEADS.join('|') && !fm.shapeOk, JSON.stringify({ from: fm.from, count: fm.count, heads: fm.heads }));

    await C.cnGenerate({ ai: true });
    const g = C.cnS().gen, bl = g.bullets.filter((b, i) => g.on[i]).map(b => b.text), title = g.titles[g.pick].text;
    after = { title, bullets: bl, hl: g.hl.text, desc: g.desc.text };
    ok('5 bullets ticked, each with the reference\'s heading in its order', bl.length === 5 && C.fyHeadsOf(bl).join('|') === REF_HEADS.join('|'), C.fyHeadsOf(bl).join(' | '));
    // (4 Dec 2026, writing — the team) every bullet 300–450 characters, whatever the reference's own length
    ok('…each 300–450 characters (the team\'s rule — the reference\'s shorter bullets no longer shorten ours)', bl.every(b => b.length >= 300 && b.length <= 450), bl.map(b => b.length).join(','));
    ok('the title in the reference\'s ORDER and separators: Brand · Colour · Print · Material · Product | Size', /^Ridhi Indigo Hand Block Print (?:100% )?Cotton Tote Bag \| 15x16 Inch$/.test(title), title);
    ok('…no shape word in a tote bag\'s title (the reference has none); the size as typed', !/\b(?:rectangle|square|round)\b/i.test(title) && /15x16 Inch/.test(title), title);
    ok('the description in the reference\'s 3 paragraphs', after.desc.split(/\n\s*\n/).length === 3, after.desc);
    ok('Item Highlights: never a title word, 100–125 characters (the team\'s rule)', !C.cpyHlRepeats(g.hl.text, g.titles.map(t => t.text).join(' ')).length && g.hl.text.length >= 100 && g.hl.text.length <= 125, `${g.hl.text} [${g.hl.text.length}]`);
    ok('the AI is told the format: 5 bullets, the headings, the title order, no shape word', (() => { const d = C.cnAiFacts(C.cnFacts()); return d.format && d.format.bullets === 5 && d.format.heads.join('|') === REF_HEADS.join('|') && d.format.titleOrder === 'Brand · Colour · Print · Material · Product · Size' && d.format.shapeWord === false && /reference B0REFTOTE1/.test(d.format.from); })(), JSON.stringify(C.cnAiFacts(C.cnFacts()).format));
    // the AI's bullets in another format (7 "SIZE & FIT -") are refused, our rules' instead
    const ctx = C.cpyCtxNew(C.cnFacts());
    const P = C.cpyPickBullets([['SIZE & FIT - A tote.'], ['UNIQUE DESIGN - Printed.'], ['SOFT FABRIC - Cotton.'], ['EASY CARE - Wash.'], ['THOUGHTFUL GIFT - Gift.'], ['MADE WITH CARE - By hand.'], ['STYLE IT YOUR WAY - Boho.']], bl, ctx);
    ok('the AI\'s bullets in another format (7, "SIZE & FIT -"): refused, the rules\' 5 in the reference\'s headings', P.by === 'rules' && P.n === 5 && C.fyHeadsOf(P.text).join('|') === REF_HEADS.join('|'), JSON.stringify(P).slice(0, 300));

    // Clear → the learned format of Ridhi's tote bags
    await C.cpyClick({ dataset: { cpy: 'refclear' } });
    const fl = C.cpyFmtFor({ pt: 'TOTE_BAG' });
    ok('Clear: the learned Ridhi · Tote Bag format again — 5 bullets (their count), their headings', !C.cpyRefOn() && fl.from === 'learned' && fl.count === 5 && fl.heads.join('|') === TOTE_LEARNED.join('|'), JSON.stringify({ from: fl.from, count: fl.count, heads: fl.heads }));
  }

  console.log('== 2 · a TOTE BAG without a reference: learned from our tote bags ==');
  {
    const C = await setup(Object.assign({ tab: 'new' }, OPTS));
    await totePage(C);
    await C.cnGenerate({ ai: true });
    const g = C.cnS().gen, bl = g.bullets.filter((b, i) => g.on[i]).map(b => b.text), title = g.titles[g.pick].text;
    ok('5 bullets (our tote bags have 5 — not a tablecloth\'s 7), in their headings', bl.length === 5 && C.fyHeadsOf(bl).join('|') === TOTE_LEARNED.join('|'), C.fyHeadsOf(bl).join(' | '));
    ok('the title in our tote bags\' order: Brand · Product - Colour · Print · Material · Size; no shape', /^Ridhi Tote Bag - Indigo Hand Block Print (?:100% )?Cotton 15x16 Inch$/.test(title), title);
    ok('the description in their 2 paragraphs', g.desc.text.split(/\n\s*\n/).length === 2, g.desc.text);
    C.clDraw();
    const h = strip(C.el('clPane').innerHTML);
    ok('step 2: "Headings: Ridhi · Tote Bag (from 4 listings)" (the reference counts too: 4 of 5)', /Headings: Ridhi · Tote Bag \(from 4 listings\)/.test(h) && /used by 4 of 5 Ridhi tote bags/.test(h), (h.match(/Heading style[^]{0,300}/) || [''])[0]);
  }

  console.log('== 3 · a type we have NEVER listed (APRON): our default 5-bullet "Heading: paragraph" — saved on the first download ==');
  {
    const C = await setup(Object.assign({ tab: 'new' }, OPTS));
    await C.ffTemplateUpload(file('APRON.xlsm', new Uint8Array(tablecloth2({ pt: 'APRON', brands: ['Ridhi'] }))));
    Object.assign(C.cwWb(), { method: 'block', brandName: 'Ridhi', product: 'Apron', material: '100% Cotton', colours: 'Indigo = 305', sizes: '28x32', price: '19.99', print: 'Hand Block Print' }); C.cwSync(); C.cnS().comps = [];
    C.getCL().step = 2;
    const fm = C.cpyFmtFor({ pt: 'APRON' });
    ok('no apron of ours: the default — 5 headings, Title Case + colon', fm.from === 'default' && fm.count === 5 && fm.heads.every(x => /^[A-Z][a-z]+(?: (?:&|[A-Z][a-z]+))*:$/.test(x)), fm.heads.join(' | '));
    await C.cnGenerate({ ai: true });
    const g = C.cnS().gen, bl = g.bullets.filter((b, i) => g.on[i]).map(b => b.text), title = g.titles[g.pick].text;
    ok('5 bullets "Heading: paragraph"', bl.length === 5 && bl.every(b => /^[A-Z][A-Za-z &]+: \S/.test(b)), bl.map(b => b.slice(0, 30)).join(' | '));
    ok('…no shape word in its title (the template\'s Item Shape is not required, no apron of ours names one)', !/\b(?:rectangle|square|round)\b/i.test(title), title);
    C.clDraw();
    const h = strip(C.el('clPane').innerHTML);
    ok('step 2 says it: "Ridhi has no apron listing yet — our default format … Please review"', /Ridhi has no apron listing yet — our default format \(5 bullets "Heading: paragraph", benefit first\)\. Please review/.test(h), (h.match(/Format: [^]{0,400}/) || [''])[0]);
    await C.cnUse();
    await click(C, { cw: 'next' });
    Object.assign(C.ffS(), { prefix: 'RAP', exempt: true, fulfil: 'FBA', parentSku: 'RAP-P' });
    C.ffChanged(); await wait(10);
    const chk = C.ffCheck();
    // (the template's own empty cells — Style, Pattern, package sizes — are another test's; here only the download itself)
    C.getFF().checked.errs = [];
    const d = await C.ffDownload('txt');
    ok('first download: the format is saved as the Ridhi · Apron style (for the team)', d && C.cpyHsFor('Ridhi', 'APRON').from === 'saved' && C.cpyHsFor('Ridhi', 'APRON').heads.join('|') === C.fyHeadsOf(bl).join('|'), JSON.stringify([chk.errs.map(e => e.msg).slice(0, 3), C.cpyHsFor('Ridhi', 'APRON')]));
    ok('…said: "Its format is now the Ridhi · Apron style for the team"', /Its format is now the Ridhi · Apron style for the team/.test(C.getFF().msg), C.getFF().msg);
  }

  console.log('== 4 · TABLECLOTH unchanged; CPC pillow covers their own 6 ==');
  {
    const C = await setup(Object.assign({ tab: 'new' }, OPTS));
    Object.assign(C.cwWb(), { method: 'block', brandName: 'CPC', product: 'Tablecloth', material: '100% Cotton', colours: 'Amalfi Blue = 512', sizes: '90 Round', price: '54.99', print: 'Hand Block Print' });
    C.cwSync(); C.cnS().comps = [];
    const fm = C.cpyFmtFor({ pt: 'TABLECLOTH' });
    ok('CPC tablecloth: learned, 5 (13 Dec 2026: exactly 5, linens too — their 5), nothing else from the listings (lengths, description, title as before)', fm.from === 'learned' && fm.count === 5 && fm.linen && !fm.write.bmax && !fm.write.paras && !fm.write.title && fm.shapeOk, JSON.stringify(fm.write));
    await C.cnGenerate({ ai: true });
    const g = C.cnS().gen, bl = g.bullets.filter((b, i) => g.on[i]).map(b => b.text), title = g.titles[g.pick].text;
    ok('…5 bullets, CPC\'s 5 headings; the title in our order with its shape', bl.length === 5 && C.fyHeadsOf(bl).join('|') === CPC_STYLE.join('|') && /^CPC Amalfi Blue Hand Block Print Round (?:100% Cotton )?Tablecloth 90 Inch$/.test(title), title + ' / ' + C.fyHeadsOf(bl).join(' | '));
    const fp = C.cpyFmtFor({ brand: 'CPC', pt: 'PILLOW' });
    // (5 Dec 2026) a heading naming a feature this product has no fact for ("HIDDEN ZIPPER -", no zipper typed) → our neutral one, same style
    ok('CPC PILLOW: its own first 5 headings "HEADING - …" (of 6 — exactly 5), no shape (their titles name none); "HIDDEN ZIPPER -" only with a zipper fact', fp.from === 'learned' && fp.count === 5 && fp.learnedHeads.join('|') === PIL.slice(0, 5).join('|')
      && fp.heads.join('|') === PIL.slice(0, 5).map(h => (h === 'HIDDEN ZIPPER -' ? 'FOR EVERY OCCASION -' : h)).join('|') && /no zipper in this product/.test(fp.fit[0].why) && !fp.shapeOk, JSON.stringify({ from: fp.from, count: fp.count, heads: fp.heads, learned: fp.learnedHeads, shapeOk: fp.shapeOk }));
  }

  console.log('== 5 · Existing listing: the reference comes before the family; live read ==');
  {
    LIVE['RTB-REF'] = { ok: true, productType: 'TOTE_BAG', attributes: { item_name: [{ value: 'Ridhi Rust Orange Hand Block Print Cotton Tote Bag | 15x16 Inch' }], bullet_point: REF_HEADS.slice(0, 4).map(hd => ({ value: `${hd} Read live from Amazon: holds a laptop, a bottle and groceries.` })),
      product_description: [{ value: 'One paragraph only, read live.' }], title_differentiation: [{ value: 'Reusable Grocery Bag for Market and Errands' }] } };
    const C = await setup(Object.assign({ tab: 'clone' }, OPTS));
    await C.ffTemplateUpload(file('TOTE_BAG.xlsm', new Uint8Array(tablecloth2({ pt: 'TOTE_BAG', brands: ['Ridhi'] }))));
    Object.assign(C.cwWb(), { method: 'block', brandName: 'Ridhi' }); C.cwSync();
    await C.clClone('RTB01');
    Object.assign(C.cwWb(), { colours: 'Teal = 410', sizes: '15x16' }); C.cwSync();
    C.getCL().step = 2;
    await C.cpyRefUse('B0REFTOTE1');
    const R = C.getCL().ref;
    ok('the live read is used when the backend answers ("read live from Amazon"): its 4 bullets — the format writes 5 (its 4 + one of ours)', R.live && R.m.bl.length === 4 && C.cpyFmtFor({ pt: 'TOTE_BAG' }).count === 5, JSON.stringify(R && { live: R.live, n: R.m && R.m.bl.length }));
    ok('Follow the family steps aside while a reference is set', !C.fyActive());
    await C.clPrepare();
    const b = C.getCL().ai.bullets.text, t = C.getCL().ai.title.text;
    // (13 Dec 2026) THE MODEL = the Copy-from SKU (an Existing listing): its own text, only our values changed — the reference is a format only
    ok('Prepare: the Copy-from SKU RTB01 is the model — its 5 bullets in its own headings', b.length === 5 && C.fyHeadsOf(b).join('|') === TOTE_LEARNED.join('|') && C.getCL().ai.bullets.by === 'model', C.fyHeadsOf(b).join(' | '));
    ok('…its title word for word, only the colour changed: "Ridhi Tote Bag - Teal Hand Block Print Cotton 15x16 Inch"', t === 'Ridhi Tote Bag - Teal Hand Block Print Cotton 15x16 Inch', t);
    await C.cpyClick({ dataset: { cpy: 'refclear' } });
    ok('cleared: the family / learned format again', !C.cpyRefOn() && C.cpyFmtFor({ pt: 'TOTE_BAG' }).from === 'learned');
  }

  console.log('== 6 · the AI\'s prompt (ListingAI.gs, prompt text only) ==');
  {
    const gs = require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'Pricing-API', 'ListingAI.gs'), 'utf8');
    ok('ListingAI.gs: FORMAT (FACTS.format) — exactly FACTS.format.bullets bullets, FACTS.format.heads, the title order, a shape word only when FACTS.format.shapeWord',
      /FORMAT \(FACTS\.format, 4 Dec 2026\)/.test(gs) && /exactly FACTS\.format\.bullets bullets with exactly FACTS\.format\.heads/.test(gs) && /a shape word ONLY when/.test(gs) && /FACTS\.format\.shapeWord is true/.test(gs));
  }

  if (SHOW && after) console.log('\nTOTE BAG (reference B0REFTOTE1)\n' + JSON.stringify(after, null, 2));
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
