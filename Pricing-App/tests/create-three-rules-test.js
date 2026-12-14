/* Create Listing — three rules (4 Dec 2026), src/app/listing/listing-copy.js + its callers.
 *   1 ITEM HIGHLIGHTS never repeat a word of the title — case-insensitive, singular = plural, joined = split ("tablecloth" = "table cloth",
 *     "blockprint" = "block print"), -ed / -ing = the word; only for, and, with, the, of, a, an, in, on, to may repeat. Other true words:
 *     "Table Cover", styles, uses, occasions. The AI's highlights that repeat one are refused; Check rows warns on a row whose do.
 *   2 BULLET HEADINGS per BRAND + CATEGORY — learned from our listings (the most used set, its order and style; another product's text
 *     left out; Ridhi and CPC never mixed), the team's own saved (history/cpyheads) and "Back to learned"; always 7 (ours added in the same
 *     style); family first, then the style, then our default (no listing of the category yet). Step 2: "Headings: CPC · Tablecloth (from
 *     7 listings)". Check rows warns when a row's headings differ.
 *   3 THE SHAPE WORD IN A TITLE follows the row's own size — 60x60 Square, 120x80 Rectangle, 90 / 90 Round Round, Oval only typed; one
 *     shape word; never another row's size. Check rows: an error otherwise.
 *   node tests/create-three-rules-test.js */
const fs = require('fs'), path = require('path');
const { setup } = require('./stock-import-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const wait = ms => new Promise(r => setTimeout(r, ms));
const click = (C, d) => C.cwClick({ dataset: d, disabled: false });
const has = (t, w) => new RegExp(`\\b${w}\\b`, 'i').test(t);

/* ----- the listing cache: CPC and Ridhi tablecloths, each brand in its own heading style ----- */
const CPC_STYLE = ['PACKAGE INCLUDES -', 'UNIQUE DESIGN -', 'PREMIUM MATERIAL -', 'EASY CARE -', 'PERFECT GIFT -'];
const RIDHI_STYLE = ['Size:', 'Material:', 'Design:', 'Care:'];
const WC_STYLE = ['WHAT YOU GET -', 'THE LOOK -', 'THE FABRIC -', 'LOOKING AFTER IT -', 'GIFTING -'];
const body = h => `${h} A soft cotton table linen with a hand block printed pattern, made for everyday dining and parties.`;
const items = { SP: {}, CPC: {} };
for (let i = 1; i <= 7; i++) items.CPC[`CPCH0${i}`] = { t: `CPC Amalfi Blue Hand Block Print 100% Cotton Round Tablecloth ${80 + i * 2} Inch`, bl: CPC_STYLE.map(body), psku: `CPCH-P${i}`, va: { color: 'Amalfi Blue', size: `${80 + i * 2} Inch Round` } };
for (let i = 1; i <= 2; i++) items.CPC[`CPCM${i}`] = { t: `CPC Sage Hand Block Print Rectangle Tablecloth 120x8${i} Inch`, bl: ['Size: 120x80 inches, fits eight.', 'Material: pure cotton, hand block printed.'], psku: 'CPCM-P', as: 'BUYABLE', fba: 5, va: { color: 'Sage', size: `120x8${i}`, item_shape: 'Rectangle' } };
// eight listings with a pillow cover's text in them (copied by mistake) — another style that would win if they counted
for (let i = 1; i <= 8; i++) items.CPC[`CPCW${i}`] = { t: `CPC Rose Hand Block Print Square Tablecloth 60x6${i} Inch`, bl: ['PRODUCT DETAILS: 1 pillow cover with a hidden zipper; pillow insert not included.', 'FABRIC DETAILS: cotton.'], psku: `CPCW-P${i}` };
items.CPC.CPCR1 = { pt: 'TABLE_RUNNER', t: 'CPC Amalfi Blue Hand Block Print Table Runner 13x72 Inch', bl: ['RUNNER SIZE - 13x72 inches.', 'RUNNER CARE - wash cold.'], psku: 'CPCR-P' };
for (let i = 1; i <= 4; i++) items.SP[`RTH0${i}`] = { t: `Ridhi Natural Sage Hand Block Print Rectangle Tablecloth 120x8${i} Inch`, bl: RIDHI_STYLE.map(body), psku: 'RTH-P', va: { color: 'Natural Sage', size: `120x8${i}`, item_shape: 'Rectangle' } };
// Whimsical Corner (Ridhi's account): six tablecloths in their own style — more than Ridhi's four; never Ridhi's style
for (let i = 1; i <= 6; i++) items.SP[`WCH0${i}`] = { t: `Whimsical Corner Lemon Floral Rectangle Tablecloth 90x6${i} Inch`, bl: WC_STYLE.map(body), psku: `WCH-P${i}` };

const OPTS = { items };

(async () => {
  console.log('== 1 · Item Highlights never repeat a word of the title ==');
  {
    const C = await setup(Object.assign({ tab: 'new' }, OPTS));
    const T = 'CPC Amalfi Blue Hand Block Print 100% Cotton Round Tablecloth 90 Inch';
    const R = (t, title) => C.cpyHlRepeats(t, title || T);
    ok('joined = split: "Table Cloth" repeats "Tablecloth"', R('Decorative Table Cloth for Dining').join() === 'table cloth', R('Decorative Table Cloth for Dining'));
    ok('…and the other way: "Tablecloth" repeats "Table Cloth"; "Blockprint" repeats "Block Print"', R('Boho Tablecloth', 'Ridhi Rose Table Cloth 90 Inch').join() === 'tablecloth' && R('Blockprint Boho Decor').join() === 'blockprint');
    ok('singular = plural: "Tablecloths", "Napkin" (title "Napkins"), "Parties" (title "Party")', R('Boho Tablecloths').join() === 'tablecloths' && R('Linen Napkin', 'Ridhi Cloth Napkins Set of 4').join() === 'napkin' && R('Wedding Parties', 'Party Table Cover').join() === 'parties');
    ok('case does not matter; -ed = the word: "hand BLOCK Printed" → hand, block, printed', R('hand BLOCK Printed Linen').join() === 'hand,block,printed', R('hand BLOCK Printed Linen'));
    ok('the colour, the brand, the material, the shape, "Inch" — each a title word', R('Amalfi Blue Cotton Round Cpc Inch').join() === 'amalfi,blue,cotton,round,cpc,inch', R('Amalfi Blue Cotton Round Cpc Inch'));
    ok('only the small connector words may repeat (for, and, with, the, of, a, an, in, on, to); numbers are not words', !R('for and with the of a an in on to 100% 90').length && !R('Boho Linen for the Kitchen', 'Table Cover for the Dining Room').length);
    ok('other true words pass: "Decorative Boho Farmhouse Table Cover for Dining, Kitchen, Party Decor"', !R('Decorative Boho Farmhouse Table Cover for Dining, Kitchen, Party Decor').length);

    // the example: a CPC tablecloth, 90 Round, hand block print, 100% cotton
    Object.assign(C.cwWb(), { brandName: 'CPC', product: 'Tablecloth', material: '100% Cotton', colours: 'Amalfi Blue = 512', sizes: '90 Round', price: '54.99', print: 'Hand Block Print' });
    C.cwSync(); C.cnS().comps = [];
    await C.cnGenerate();
    const g = C.cnS().gen, title = g.titles[g.pick].text, hl = g.hl.text;
    const all = g.titles.map(t => t.text).join(' ');
    ok('CPC example: the title as before (Brand · Colour · Hand Block Print · Shape · Product · Size)', /^CPC Amalfi Blue Hand Block Print Round (?:100% Cotton )?Tablecloth 90 Inch$/.test(title), title);
    ok('…its Item Highlights repeat NO title word — not hand, block, print, cotton, round, tablecloth / table cloth, amalfi, blue, cpc, inch', !C.cpyHlRepeats(hl, all).length && !/\b(?:hand|block|print(?:ed)?|cotton|round|table\s?cloths?|amalfi|blue|cpc|inch)\b/i.test(hl), hl + ' — ' + C.cpyHlRepeats(hl, all).join(', '));
    ok('…other true words: the product as "Table Cover", style / use / occasion words, Reusable; one phrase, no "|", 100–125 characters', /Table Cover/.test(hl) && /Dining/.test(hl) && /Reusable/.test(hl) && !/[|•]/.test(hl) && hl.length >= 100 && hl.length <= 125, `${hl} [${hl.length}]`);
    ok('…no colour, size, seats or brand; "Washable" only when the care is known (it is not here)', !/\d|seats?\b|people|washable/i.test(hl), hl);
    const ctx = Object.assign(C.cpyCtxNew(C.cnFacts()), { hlTitle: all });
    ok('…our own check passes it', !C.cpyCheck('hl', hl, ctx).length, C.cpyCheck('hl', hl, ctx).join(' | '));
    const bad = 'Decorative Boho Hand Block Printed Cotton Table Cloth for Dining, Kitchen, Party Holiday Birthday Picnic Buffet Decor';
    ok('the AI\'s highlight that repeats title words is refused, named: "repeats title words: hand, block, printed, cotton, table cloth"', C.cpyCheck('hl', bad, ctx).includes('repeats title words: hand, block, printed, cotton, table cloth'), C.cpyCheck('hl', bad, ctx).join(' | '));
    const P = C.cpyPick('hl', [bad, 'Decorative Boho Farmhouse Rustic Reusable Table Cover for Dining, Kitchen, Wedding Party Holiday Birthday Picnic Decor'], hl, ctx);
    ok('…the next option that passes is taken', P.by === 'ai' && /^Decorative Boho Farmhouse Rustic/.test(P.text), JSON.stringify(P));
    const P2 = C.cpyPick('hl', [bad], hl, ctx);
    ok('…none passes: our rules\' highlight, and why', P2.by === 'rules' && P2.text === hl && /repeats title words/.test(P2.why), JSON.stringify(P2));
    const gs = fs.readFileSync(path.join(__dirname, '..', '..', 'Pricing-API', 'ListingAI.gs'), 'utf8');
    ok('the same rule in the AI\'s prompt (ListingAI.gs THE WRITING): never a word of the title, singular = plural, joined = split, the connector words', /NEVER A WORD OF THE TITLE \(any of the titles\)/.test(gs) && /singular = plural, joined = split \("tablecloth" = "table cloth"/.test(gs) && /only for, and, with, the, of, a, an, in, on, to may repeat/.test(gs));

    // Check rows: a highlight typed by hand that repeats the title
    await C.cnUse();
    await click(C, { cw: 'next' });
    Object.assign(C.ffS(), { prefix: 'CPC', exempt: true, fulfil: 'FBA', parentSku: 'CPC-P' });
    C.ffChanged(); await wait(10);
    const row = C.ffRows().find(r => !r.parent);
    let chk = C.ffCheck();
    ok('Check rows: our highlight — no "repeats title words" warning', !chk.warns.some(w => /repeats title words/.test(w.msg)), chk.warns.map(w => w.msg).join(' | '));
    C.ffS().over[row.key] = Object.assign({}, C.ffS().over[row.key], { hl: 'Hand Block Printed Table Cloth for Dining and Kitchen' });
    C.ffChanged(); await wait(10);
    chk = C.ffCheck();
    const w = chk.warns.find(x => x.col === 'Item Highlights');
    ok('…typed by hand with title words: warning "Item Highlights repeats title words: hand, block, printed, table cloth"', w && w.msg === 'Item Highlights repeats title words: hand, block, printed, table cloth', chk.warns.map(x => x.col + ': ' + x.msg).join(' | '));
    ok('…a warning, never an error', !chk.errs.some(x => /repeats title words/.test(x.msg)));
  }

  console.log('== 2 · bullet headings per BRAND + CATEGORY ==');
  {
    const C = await setup(Object.assign({ tab: 'new' }, OPTS));
    const cpc = C.cpyHsFor('CPC', 'TABLECLOTH');
    ok('CPC tablecloths: learned — the most used set, in its order and style', cpc.from === 'learned' && cpc.heads.join(' | ') === CPC_STYLE.join(' | '), cpc.heads.join(' | '));
    ok('…"used by 7 of 10" (8 with a pillow cover\'s text left out; a runner is another category)', cpc.n === 7 && cpc.total === 10 && cpc.skipped === 8, JSON.stringify({ n: cpc.n, total: cpc.total, skipped: cpc.skipped }));
    const rid = C.cpyHsFor('Ridhi', 'TABLECLOTH');
    ok('Ridhi tablecloths: their OWN style (Title case + colon), "4 of 5" — never CPC\'s', rid.from === 'learned' && rid.heads.join(' | ') === RIDHI_STYLE.join(' | ') && rid.n === 4 && rid.total === 5, `${rid.heads.join(' | ')} — ${rid.n} of ${rid.total}`);
    ok('…never Whimsical Corner\'s either (same account, 6 listings — more than Ridhi\'s 4): each brand its own', C.cpyHsFor('Whimsical Corner', 'TABLECLOTH').heads.join(' | ') === WC_STYLE.join(' | ') && C.cpyHsFor('Whimsical Corner', 'TABLECLOTH').n === 6);
    ok('a category the brand has no listing of yet (Ridhi TABLE_RUNNER): our default', C.cpyHsFor('Ridhi', 'TABLE_RUNNER').from === 'default' && !C.cpyHsFor('Ridhi', 'TABLE_RUNNER').heads.length);
    ok('CPC TABLE_RUNNER: its own (the runner listing)', C.cpyHsFor('CPC', 'TABLE_RUNNER').heads.join(' | ') === 'RUNNER SIZE - | RUNNER CARE -');
    const f = C.cpyFacts({ pt: 'TABLECLOTH', product: 'Tablecloth', size: '90 Round', material: '100% Cotton', print: 'Hand Block Print', brand: 'CPC' });
    const fc = C.cpyHsFull(cpc.heads, f, 7), fr = C.cpyHsFull(rid.heads, f, 7);
    ok('always 7: CPC\'s 5 + ours at the end in CPC\'s way (CAPS + " -")', fc.length === 7 && fc.slice(0, 5).join() === CPC_STYLE.join() && fc.slice(5).every(h => /^[A-Z &]+ -$/.test(h)), fc.join(' | '));
    ok('…Ridhi\'s 4 + ours in Ridhi\'s way (Title Case + ":")', fr.length === 7 && fr.slice(0, 4).join() === RIDHI_STYLE.join() && fr.slice(4).every(h => /^[A-Z][a-z]+(?: (?:&|[A-Z][a-z]+))*:$/.test(h)), fr.join(' | '));

    // New listing, CPC: the bullets in CPC's style, 7 of them; the AI is told the same headings
    Object.assign(C.cwWb(), { brandName: 'CPC', product: 'Tablecloth', material: '100% Cotton', colours: 'Amalfi Blue = 512', sizes: '90 Round', price: '54.99', print: 'Hand Block Print' });
    C.cwSync(); C.cnS().comps = [];
    await C.cnGenerate();
    const bl = C.cnS().gen.bullets.map(b => b.text), heads = C.fyHeadsOf(bl);
    ok('New listing (CPC): exactly 5 bullets (13 Dec 2026) — PACKAGE INCLUDES - / UNIQUE DESIGN - / PREMIUM MATERIAL - / EASY CARE - / PERFECT GIFT -', bl.length === 5 && heads.join() === CPC_STYLE.join(), heads.join(' | '));
    ok('…EASY CARE with no care known: a care sentence that claims nothing (no "machine wash")', /^EASY CARE - Simple to look after\./.test(bl[3]) && !/machine/i.test(bl[3]), bl[3]);
    ok('…the AI is asked for exactly these headings (cnAiFacts heads)', JSON.stringify(C.cnAiFacts(C.cnFacts()).heads) === JSON.stringify(heads), JSON.stringify(C.cnAiFacts(C.cnFacts()).heads));
    C.getCL().step = 2; C.clDraw();
    let h = strip(C.el('clPane').innerHTML);
    ok('Step 2: "Headings: CPC · Tablecloth (from 7 listings)" and "used by 7 of 10 CPC tablecloths"', /Headings: CPC · Tablecloth \(from 7 listings\)/.test(h) && /used by 7 of 10 CPC tablecloths · 8 left out \(another product's text\)/.test(h), (h.match(/Heading style[^]*?Change the team/) || [''])[0].slice(0, 400));
    ok('…the 5 headings listed, none of ours added (CPC has 5)', /PACKAGE INCLUDES -(?: used by \d+ of \d+)? UNIQUE DESIGN -(?: used by \d+ of \d+)? PREMIUM MATERIAL -(?: used by \d+ of \d+)? EASY CARE -(?: used by \d+ of \d+)? PERFECT GIFT -/.test(h) && !(h.match(/added — ours, in the same style/g) || []).length, h.slice(h.indexOf('Heading style'), h.indexOf('Heading style') + 500));

    // the team's own: saved for everyone, then Back to learned
    C.cpyHsInput({ dataset: { cpyHsIn: '0' }, value: 'WHAT IS INCLUDED -' });
    await C.cpyClick({ dataset: { cpy: 'hssave' } });
    const doc = C.store['history/cpyheads'];
    ok('Save for the team: history/cpyheads holds "CPC|TABLECLOTH" with the changed heading (by whom)', doc && doc.styles['CPC|TABLECLOTH'] && doc.styles['CPC|TABLECLOTH'].heads[0] === 'WHAT IS INCLUDED -' && doc.styles['CPC|TABLECLOTH'].heads.length === 5 && doc.styles['CPC|TABLECLOTH'].by === 'vee@example.com', JSON.stringify(doc));
    ok('…it is used from then on (saved before learned), Ridhi\'s untouched', C.cpyHsFor('CPC', 'TABLECLOTH').from === 'saved' && C.cpyHsFor('CPC', 'TABLECLOTH').heads[0] === 'WHAT IS INCLUDED -' && C.cpyHsFor('Ridhi', 'TABLECLOTH').from === 'learned');
    await C.cnGenerate();
    ok('…Prepare again: bullet 1 "WHAT IS INCLUDED -"', /^WHAT IS INCLUDED - /.test(C.cnS().gen.bullets[0].text), C.cnS().gen.bullets[0].text.slice(0, 60));
    C.getCL().step = 2; C.clDraw();
    h = strip(C.el('clPane').innerHTML);
    ok('…Step 2 says it is the team\'s', /Headings: CPC · Tablecloth \(the team's — learned from 7 listings\)/.test(h) && /saved for the team by vee@example\.com/.test(h), (h.match(/Heading style[^]*?Headings:[^)]*\)/) || [''])[0]);
    await C.cpyClick({ dataset: { cpy: 'hsback' } });
    ok('Back to learned: gone from history/cpyheads, the learned style again', !C.store['history/cpyheads'].styles['CPC|TABLECLOTH'] && C.cpyHsFor('CPC', 'TABLECLOTH').from === 'learned');

    // New listing, Ridhi: Ridhi's own style
    Object.assign(C.cwWb(), { brandName: 'Ridhi', colours: 'Natural Sage = 305', sizes: '90x60', price: '39.99' });
    C.cwSync();
    await C.cnGenerate();
    const rh = C.fyHeadsOf(C.cnS().gen.bullets.map(b => b.text));
    ok('New listing (Ridhi): Ridhi\'s style — Size: / Material: / Design: / Care: then ours "…:" (5 in all) — never CPC\'s', rh.length === 5 && rh.slice(0, 4).join() === RIDHI_STYLE.join() && rh.slice(4).every(x => /:$/.test(x)) && !rh.some(x => /PACKAGE|PREMIUM/.test(x)), rh.join(' | '));
    // our default: Ridhi table runner
    Object.assign(C.cwWb(), { product: 'Table Runner', sizes: '13x72' });
    C.cwPtChange && C.cwPtChange('TABLE_RUNNER');
    C.getCL().pt = 'TABLE_RUNNER'; C.cnS().basics.pt = 'TABLE_RUNNER'; C.cwSync();
    const dctx = C.cpyCtxNew(C.cnFacts());
    ok('…no Ridhi runner yet: our default headings ("SIZE & FIT -" …)', dctx.heads === null && dctx.hs.from === 'default', JSON.stringify(dctx.heads));
    C.getCL().step = 2; C.clDraw();
    ok('…Step 2: "our default", "the first one created becomes the style"', /Headings: Ridhi · Table Runner \(our default\)/.test(strip(C.el('clPane').innerHTML)) && /Ridhi has no table runner listing yet — the first one created becomes the style/.test(strip(C.el('clPane').innerHTML)), (strip(C.el('clPane').innerHTML).match(/Heading style[^]*?\)/) || [''])[0]);
  }
  {
    // Check rows: a row whose headings differ from its brand + category style
    const C = await setup(Object.assign({ tab: 'new' }, OPTS));
    Object.assign(C.cwWb(), { brandName: 'CPC', product: 'Tablecloth', material: '100% Cotton', colours: 'Amalfi Blue = 512\nSage = 513', sizes: '90 Round', price: '54.99', print: 'Hand Block Print' });
    C.cwSync(); C.cnS().comps = [];
    await C.cnGenerate(); await C.cnUse();
    await click(C, { cw: 'next' });
    Object.assign(C.ffS(), { prefix: 'CPC', exempt: true, fulfil: 'FBA', parentSku: 'CPC-P' });
    C.ffChanged(); await wait(10);
    let chk = C.ffCheck();
    ok('Check rows: every row in the CPC · Tablecloth style — no heading warning', !chk.warns.some(x => /Headings differ/.test(x.msg)), chk.warns.filter(x => /Headings/.test(x.msg)).map(x => x.msg).join(' | '));
    const row = C.ffRows().filter(r => !r.parent)[1];
    const mine = C.ffContent(row).bullets.slice();
    mine[2] = mine[2].replace(/^PREMIUM MATERIAL - /, 'Material: ');
    C.ffS().over[row.key] = Object.assign({}, C.ffS().over[row.key], { bullets: mine });
    C.ffChanged(); await wait(10);
    chk = C.ffCheck();
    const hw = chk.warns.filter(x => /Headings differ/.test(x.msg));
    ok('…one row changed: warned, by its SKU — "Headings differ from the CPC · Tablecloth style: bullet 3 "Material:" — style "PREMIUM MATERIAL -""', hw.length === 1 && hw[0].key === row.key && hw[0].msg === 'Headings differ from the CPC · Tablecloth style: bullet 3 "Material:" — style "PREMIUM MATERIAL -"', hw.map(x => x.sku + ': ' + x.msg).join(' | '));
  }
  {
    // Existing listing: the family first; with the family switched off, the brand + category style
    const C = await setup(Object.assign({ tab: 'clone' }, OPTS));
    C.HEALTH.CPC.rows.push({ brand: 'CPC', sku: 'CPCM1', asin: 'B0CPCM1XXX', parent: 'B0CPCMPARX', title: items.CPC.CPCM1.t, qty: 5, price: 50, status: 'Active', content: {} },
      { brand: 'CPC', sku: 'CPCM2', asin: 'B0CPCM2XXX', parent: 'B0CPCMPARX', title: items.CPC.CPCM2.t, qty: 5, price: 50, status: 'Active', content: {} });
    C.setClWizard && C.setClWizard(false);
    C.getCL().brand = 'CPC';
    await C.clClone('CPCM1');
    Object.assign(C.getCL(), { colour: 'Rose', size: '120x80', price: '50', sku: 'CPCM3' });
    ok('the copied SKU has a live family (CPCM-P: 2 children) — Follow the family is on', C.fyActive() === true, C.fyOn());
    await C.clPrepare();
    const fb = C.fyHeadsOf(C.getCL().ai.bullets.text);
    // (13 Dec 2026) the Copy-from SKU is the model: its 2 bullets first, 3 of ours on other topics in its heading style (exactly 5)
    ok('…the model\'s headings win ("Size:", "Material:" — its 2 bullets first), then 3 of ours in its "Word:" style, each a different topic', fb.length === 5 && fb.slice(0, 2).join(' | ') === 'Size: | Material:' && fb.slice(2).every(x => /^[A-Z][a-z]+(?: [A-Za-z&]+)*:$/.test(x)) && new Set(fb.map(x => x.toLowerCase())).size === 5 && C.getCL().ai.bullets.five.filled.join() === '2,3,4', fb.join(' | '));
    C.getCL().step = 2; C.setClWizard && C.setClWizard(true); C.clDraw();
    ok('…Step 2: the style card says the family comes first', /data-cpy-hs-fam/.test(C.el('clPane').innerHTML), strip(C.el('clPane').innerHTML).slice(0, 200));
    C.setClWizard && C.setClWizard(false);
    C.fySetOn(false);
    await C.clPrepare();
    const sb = C.fyHeadsOf(C.getCL().ai.bullets.text);
    ok('…family switched off: still the Copy-from SKU\'s own text (THE MODEL, 13 Dec 2026) — "Size:", "Material:" first, 5 in all', sb.length === 5 && sb.slice(0, 2).join(' | ') === 'Size: | Material:', sb.join(' | '));
  }

  console.log('== 3 · the shape word in a title follows the row\'s own size ==');
  {
    const C = await setup(Object.assign({ tab: 'new' }, OPTS));
    const W = (z, t) => C.cpyShapeWant(z, t);
    ok('60x60 / 54x54 → Square · 120x80 / 90x60 → Rectangle · "90 Round" / "90" → Round · Oval only typed', W('60x60') === 'Square' && W('54x54') === 'Square' && W('120x80') === 'Rectangle' && W('90x60') === 'Rectangle' && W('90 Round') === 'Round' && W('90') === 'Round' && W('90x60 Oval') === 'Oval' && W('90x60', 'Oval') === 'Oval' && W('90x60', '') === 'Rectangle');
    const S = (t, z) => C.cpyTitleShape(t, z).text;
    const M = 'Ridhi Natural Sage Hand Block Print Rectangle Tablecloth 120x80 Inch';
    ok('a model "…Rectangle Tablecloth 120x80 Inch" → the 60x60 row says Square', S(M.replace('120x80', '60x60'), '60x60') === 'Ridhi Natural Sage Hand Block Print Square Tablecloth 60x60 Inch', S(M.replace('120x80', '60x60'), '60x60'));
    ok('"Oblong" / "Rectangular" in a title → Rectangle (they stay fine in the other text)', S('Ridhi Rose Oblong Tablecloth 90x60 Inch', '90x60') === 'Ridhi Rose Rectangle Tablecloth 90x60 Inch' && S('Ridhi Rose Rectangular Tablecloth 90x60 Inch', '90x60') === 'Ridhi Rose Rectangle Tablecloth 90x60 Inch');
    ok('never two shape words; none → put in before the product', S('Ridhi Rose Round Square Tablecloth 90 Inch', '90') === 'Ridhi Rose Round Tablecloth 90 Inch' && S('Ridhi Rose Hand Block Print Tablecloth 60x60 Inch', '60x60') === 'Ridhi Rose Hand Block Print Square Tablecloth 60x60 Inch');
    ok('Oval only when typed: "Oval" in a 90x60 title → Rectangle; typed "90x60 Oval" keeps Oval', S('Ridhi Rose Oval Tablecloth 90x60 Inch', '90x60') === 'Ridhi Rose Rectangle Tablecloth 90x60 Inch' && S('Ridhi Rose Oval Tablecloth 90x60 Inch', '90x60 Oval') === 'Ridhi Rose Oval Tablecloth 90x60 Inch');

    // one draft, three sizes: 60x60 + 120x80 + 90 Round
    Object.assign(C.cwWb(), { brandName: 'Ridhi', product: 'Tablecloth', material: '100% Cotton', colours: 'Natural Sage = 305', sizes: '60x60\n120x80\n90 Round', price: '39.99', design: 'MariGold', print: 'Hand Block Print' });
    C.cwSync(); C.cnS().comps = [];
    await C.cnGenerate();
    ok('every title option says the first size\'s shape (60x60 → Square), one shape word', C.cnS().gen.titles.every(t => (t.text.match(/\b(square|rectangle|rectangular|oblong|round|oval)\b/gi) || []).join() === 'Square'), C.cnS().gen.titles.map(t => t.text).join(' | '));
    await C.cnUse();
    await click(C, { cw: 'next' });
    Object.assign(C.ffS(), { prefix: 'RTC', exempt: true, fulfil: 'FBA', parentSku: 'RTC-P', price: { '60x60': '29.99', '120x80': '49.99', '90 round': '44.99' } });
    C.ffChanged(); await wait(10);
    const rows = C.ffRows().filter(r => !r.parent), by = z => rows.find(r => r.size === z);
    const T = z => C.ffContent(by(z)).title;
    ok('60x60 row: "… Square Tablecloth 60x60 Inch"', /\bSquare Tablecloth 60x60 Inch$/.test(T('60x60')), T('60x60'));
    ok('120x80 row: "… Rectangle Tablecloth 120x80 Inch"', /\bRectangle Tablecloth 120x80 Inch$/.test(T('120x80')), T('120x80'));
    ok('90 Round row: "… Round Tablecloth 90 Inch"', /\bRound Tablecloth 90 Inch$/.test(T('90 Round')), T('90 Round'));
    ok('…each title ONE shape word and only its own size', rows.every(r => (C.ffContent(r).title.match(/\b(square|rectangle|rectangular|oblong|round|oval)\b/gi) || []).length === 1 && !C.cpyTitleShapeProblems(C.ffContent(r).title, r.size).length), rows.map(r => C.ffContent(r).title).join(' | '));
    let chk = C.ffCheck();
    ok('Check rows: no shape error on any row', !chk.errs.some(x => /^Shape:/.test(x.msg)), chk.errs.filter(x => /^Shape:/.test(x.msg)).map(x => x.sku + ' ' + x.msg).join(' | '));
    // a title typed by hand with the wrong shape / two shapes / another row's size → errors
    const r60 = by('60x60'), r120 = by('120x80'), r90 = by('90 Round');
    C.ffS().over[r60.key] = Object.assign({}, C.ffS().over[r60.key], { title: 'Ridhi Natural Sage Hand Block Print Rectangle Tablecloth 60x60 Inch' });
    C.ffS().over[r120.key] = Object.assign({}, C.ffS().over[r120.key], { title: 'Ridhi Natural Sage Hand Block Print Round Rectangle Tablecloth 120x80 Inch' });
    C.ffS().over[r90.key] = Object.assign({}, C.ffS().over[r90.key], { title: 'Ridhi Natural Sage Hand Block Print Round Tablecloth 120x80 Inch' });
    C.ffChanged(); await wait(10);
    chk = C.ffCheck();
    const e = k => chk.errs.filter(x => x.key === k && /^Shape:/.test(x.msg)).map(x => x.msg);
    ok('…"Rectangle" on the 60x60 row: an error "Shape: the title says "Rectangle" — 60x60 is Square"', e(r60.key).includes('Shape: the title says "Rectangle" — 60x60 is Square'), e(r60.key).join(' | '));
    ok('…two shape words: an error', e(r120.key).some(m => /two shape words: Round, Rectangle/.test(m)), e(r120.key).join(' | '));
    ok('…another row\'s size (120x80 on the 90 Round row): an error', e(r90.key).some(m => /names another size: 120x80 Inch \(this row is 90 Round\)/.test(m)), e(r90.key).join(' | '));
    ok('no console error', !C.errors || !C.errors.length, C.errors && C.errors.join(' | '));
  }
  {
    // Existing listing: copied from a 120x80 Rectangle model, the new child 60x60 — its title option says Square
    const C = await setup(Object.assign({ tab: 'clone' }, OPTS));
    C.setClWizard && C.setClWizard(false);
    await C.clClone('RTH01');
    Object.assign(C.getCL(), { colour: 'Natural Sage', size: '60x60', price: '29.99', sku: 'RTH05' });
    await C.clPrepare();
    const t = C.getCL().ai.title.text;
    ok('Existing listing: the title option of a 60x60 copied from "…Rectangle Tablecloth 120x81 Inch" says "Square … 60x60 Inch", one shape', /\bSquare Tablecloth 60x60 Inch$/.test(t) && (t.match(/\b(square|rectangle|round|oblong)\b/gi) || []).length === 1, t);
  }
  {
    // …and step 3 straight after the copy (the model's own title still in the draft): the 60x60 row's title follows its own size
    const C = await setup(Object.assign({ tab: 'clone' }, OPTS));
    await C.clClone('RTH01');
    Object.assign(C.cwWb(), { colours: 'Rose = 401', sizes: '60x60', price: '29.99' });
    C.cwSync();
    C.getCL().step = 3;
    Object.assign(C.ffS(), { prefix: 'RTC', exempt: true, fulfil: 'FBA', parentSku: 'RTC-P' });
    C.ffChanged(); await wait(10);
    const row = C.ffRows().find(r => !r.parent), t = C.ffContent(row).title;
    ok('the draft still holds the model\'s title ("…Natural Sage … Rectangle Tablecloth 120x81 Inch")', /Natural Sage Hand Block Print Rectangle Tablecloth 120x81 Inch$/.test(C.getCL().title), C.getCL().title);
    ok('…the 60x60 row: "Ridhi Rose Hand Block Print Square Tablecloth 60x60 Inch" — its own colour, shape and size, never the model\'s', t === 'Ridhi Rose Hand Block Print Square Tablecloth 60x60 Inch', t);
    ok('…Check rows: no shape or size error on it', !C.ffCheck().errs.some(x => /^Shape:/.test(x.msg)), C.ffCheck().errs.filter(x => /^Shape:/.test(x.msg)).map(x => x.msg).join(' | '));
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
