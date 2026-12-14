/* Create Listing — THE WRITING (src/app/listing/listing-copy.js, 3 Dec 2026): Item Highlights, bullet points, description and search keywords
 * written like a top Amazon copywriter, from facts only, in our format, with our PPC winning words and the bestseller scout's words.
 *   Item Highlights (3 Dec 2026, 2nd): ONE generic keyword phrase — no "|", no colour / size / seats / brand / gift line; 100–125, Title Case,
 *                    [style / pattern / print / material words] + product phrase + "for" + uses, occasions + "Decor"; never the title; only true words
 *   Bullets: our headings (the family's when it has them — order and style kept, only the sentence after the heading written), 300–450
 *            characters, ≥ 2 PPC winning words across them, no banned claim, no 8-word run of a competitor
 *   Description: 800–1,500 characters, 2–4 paragraphs, no bullet copied word for word, the brand's closing line
 *   Keywords: ≤ the byte limit, no title word, no repeat, our brands at most once, PPC words first
 *   The AI: an option that fails our checks is replaced by the rules' text (field by field, bullet by bullet)
 *   COPY_SHOW=1 prints the whole example.
 *   node tests/create-copy-test.js */
const { setup } = require('./stock-import-test.js');
const { scoutTab } = require('./kw-scout-sample.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const click = (C, d) => C.cwClick({ dataset: d, disabled: false });
const st = (t, ag, c, o, sp, s) => ({ t, ag, cid: 'C1', kw: t, mt: 'BROAD', i: c * 40, c, sp, o, s });
const toks = s => String(s || '').toLowerCase().split(/[^\p{L}\p{N}%-]+/u).filter(Boolean);
let bytes = s => Buffer.byteLength(String(s || ''), 'utf8');
// a run of 8 words two texts share
const run8 = (a, b) => { const x = toks(a), y = toks(b).join(' '); for (let i = 0; i + 8 <= x.length; i++) if (` ${y} `.includes(` ${x.slice(i, i + 8).join(' ')} `)) return x.slice(i, i + 8).join(' '); return ''; };

const COMPS = [
  { asin: 'B0COMP0001', title: 'Maison Floral Cotton Tablecloth Rectangle 60x90', bullets: ['MACHINE WASHABLE - toss it in the washer, it comes out soft and ready for your next dinner party with friends.',
    'PERFECT GIFT - a lovely present for weddings, housewarmings and the hosts in your life who love a beautiful table.', 'FITS 6-8 PEOPLE - covers a standard dining table with a nice drop on each side.'], attrs: { material: 'Cotton' }, missing: [] },
  { asin: 'B0COMP0002', title: 'Lahome Farmhouse Tablecloth', bullets: ['SOFT AND BREATHABLE cotton that feels natural and looks great every day of the week at home.', 'HANDCRAFTED by artisans with a block print.',
    'FARMHOUSE STYLE that works for boho and rustic homes and holiday parties.'], attrs: {}, missing: [] },
];

(async () => {
  const C = await setup({ tab: 'new' });
  if (C.lrKwBytes) bytes = C.lrKwBytes;          // Amazon's count of the search terms, as every Sellora screen counts it
  // our ads: tablecloth searches with orders (the RTC211 family, a TABLECLOTH) — a new family takes the words of its product type
  C.HEALTH.SP = C.HEALTH.SP || { rows: [] };
  C.HEALTH.SP.rows.push({ brand: 'SP', sku: 'RTC211-6090', asin: 'B0OURS0001', parent: 'RTC211-P', price: 39.99, qty: 4, status: 'Active' });
  C.kwUse({ scout: (() => { const t = scoutTab(); t.ms = Date.now() - 864e5; t.at = new Date(t.ms).toISOString().slice(0, 16).replace('T', ' '); return t; })() });
  C.kwUsePpc({ terms: { SP: { from: '2026-11-03', to: '2026-12-02', rows: [st('farmhouse tablecloth', 'AG1', 120, 14, 60, 400), st('wedding table cover', 'AG1', 60, 5, 30, 160),
    st('kitchen tablecloth', 'AG1', 50, 3, 25, 90), st('vintage tablecloth', 'AG1', 20, 1, 10, 30), st('etopia tablecloth', 'AG1', 25, 6, 12, 160)] } },
    groups: { SP: { groups: { AG1: { n: 'RTC211', cn: 'SP auto', a: ['B0OURS0001'] } } } }, days: 30, src: 'srchTerm' });

  Object.assign(C.cwWb(), { method: 'block', brandName: 'Ridhi', product: 'Tablecloth', material: '100% Cotton', colours: 'Natural Sage = 305', sizes: '90x60', price: '39.99', design: 'MariGold', print: 'Hand Block Print' });
  C.cwSync();
  Object.assign(C.cnS().basics, { care: 'Machine wash cold, tumble dry low' });
  C.cnS().comps = JSON.parse(JSON.stringify(COMPS));
  await C.cnGenerate();
  const g = C.cnS().gen;
  const fx = C.cnFacts(), ctx = C.cpyCtxNew(fx), title = g.titles[0].text;
  const hl = g.hl.text, bl = g.bullets.map(x => x.text), desc = g.desc.text, kw = g.kw.text;
  if (process.env.COPY_SHOW) console.log('\nTITLE: ' + title + '\nHL: ' + hl + '\nBULLETS:\n' + bl.map(b => `  [${b.length}] ${b}`).join('\n') + '\nDESC [' + desc.length + ']:\n' + desc + '\nKW [' + bytes(kw) + ']: ' + kw + '\nPPC: ' + ctx.W.ppc.map(x => x.w).join(', ') + ' · scout: ' + ctx.W.scout.map(x => x.w).join(', ') + '\nKW raw: ' + C.cpyKw(ctx.f, ctx.W, { title, cfg: ctx.cfg, max: ctx.kwMax }) + '\nKW removed: ' + JSON.stringify(g.kw.removed || []) + '\n');

  console.log('== our words ==');
  const ppc = ctx.W.ppc.map(x => x.w);
  ok('PPC winning words of the product type (2+ orders; a new family has none of its own): farmhouse, wedding — never vintage (1 order) or etopia (a brand); "kitchen" only where the word rules allow it', ['farmhouse', 'wedding'].every(w => ppc.includes(w)) && !ppc.includes('vintage') && !ppc.includes('etopia'), ppc.join(', '));
  ok('…the bestseller scout\'s words too (boho)', ctx.W.scout.some(x => x.w === 'boho') || ppc.includes('boho'), ctx.W.scout.map(x => x.w).join(', '));
  ok('the competitors\' THEMES (never their words): wash, gift, fit, soft, hand …', ['wash', 'gift', 'fit', 'soft', 'hand'].every(k => ctx.themes.includes(k)), ctx.themes.join(', '));

  console.log('== 1 · Item Highlights ==');
  ok('never the title (or nearly)', hl.toLowerCase() !== title.toLowerCase() && !C.cpyNearTitle(hl, title), hl);
  ok('ONE natural phrase: no "|", no bullets, no emojis', !/[|•·]/.test(hl) && !/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(hl), hl);
  ok('generic: no colour (Natural Sage), no size or number, no seats, no brand (Ridhi), no gift line', !/natural|sage|\d|seats?\b|people|ridhi|gift/i.test(hl), hl);
  ok('100–125 characters (most of the space used)', hl.length >= 100 && hl.length <= 125, hl.length);
  ok('Title Case ("for" as the only small word)', hl.split(' ').every(w => w === 'for' || /^[A-Z&]/.test(w)), hl);
  ok('the pattern: Decorative + style / pattern / material words + the product in OTHER words ("Table Cover" — the title says Tablecloth) + "for" + uses, occasions + "Decor"', /^Decorative /.test(hl) && / Table Cover for Dining, Kitchen, /.test(hl) && / Decor$/.test(hl) && !/table cloth|tablecloth/i.test(hl), hl);
  ok('…its words from our sources, only true ones: Farmhouse (PPC), Floral (the pattern), Cotton, Washable (the care is given), Wedding (PPC)', ['Farmhouse', 'Floral', 'Cotton', 'Washable', 'Wedding'].every(w => hl.includes(w)) && !C.cpyCheck('hl', hl, ctx).length, C.cpyCheck('hl', hl, ctx).join(' | '));
  ok('(4 Dec 2026) never a word of the title: not hand, block, print(ed), rectangle, tablecloth / table cloth, the colour or the brand', !C.cpyHlRepeats(hl, title).length && !/\b(?:hand|block|print(?:ed)?|rectangle|natural|sage|ridhi)\b/i.test(hl), C.cpyHlRepeats(hl, title).join(', '));
  const ctxNoCare = Object.assign({}, ctx, { f: C.cpyFacts(Object.assign({}, { pt: 'TABLECLOTH', product: 'Tablecloth', colour: 'Natural Sage', size: '90x60 Inch', shape: 'Rectangle', material: '100% Cotton', print: 'Hand Block Print', brand: 'Ridhi' })) });
  ok('refused: "|" phrases, a colour, a size, seats, the brand, a gift line, an untrue word (Machine Washable with no care known, Linen)', ['Hand Block Printed | Soft Cotton | Seats 4–6', 'Natural Sage Boho Table Cloth for Dining Decor', 'Boho 90x60 Table Cloth for Dining Decor', 'Ridhi Boho Table Cloth for Dining Decor', 'Boho Table Cloth for Dining, Lovely Hostess Gift', 'Machine Washable Boho Table Cloth for Dining Decor', 'Boho Linen Table Cloth for Dining Decor'].every(t => C.cpyCheck('hl', t, ctxNoCare).length));
  ok('the old one (the title\'s words) is refused: "repeats the title"', C.cpyCheck('hl', 'Natural Sage Hand Block Print Rectangle Tablecloth 90x60 Inch', ctx).includes('repeats the title'));

  console.log('== 2 · Bullet points ==');
  ok('5 bullets for TABLECLOTH (13 Dec 2026: exactly 5 for every category), all ticked', bl.length === 5 && g.on.filter(Boolean).length === 5, bl.length);
  ok('our house headings, CAPS + dash, each a different purpose (5 of: size & fit · design · material · care · occasions · gift · brand)', bl.every(b => /^[A-Z][A-Z &]+ - \S/.test(b)) && new Set(bl.map(b => b.split(' - ')[0])).size === 5, bl.map(b => b.split(' - ')[0]).join(' | '));
  ok('each 300–450 characters (never over 500)', bl.every(b => b.length >= 300 && b.length <= 450), bl.map(b => b.length).join(', '));
  ok('richer: what the buyer sees and feels, the tables / rooms / occasions, the decor styles it pairs with, what is in the pack, a small reassurance', /You get 1 tablecloth in Natural Sage/.test(bl[0]) && /Between two sizes\?/.test(bl[0]) && /looks crisp across the whole table/.test(bl[1]) && /pairs beautifully with farmhouse, boho, rustic, cottage and modern decor/.test(bl[4]), bl.join(' | '));
  const words = ctx.W.ppc.concat(ctx.W.scout).map(x => x.w), inMany = words.filter(w => bl.filter(b => new RegExp(`\\b${w}\\b`, 'i').test(b)).length > 1);
  ok('each PPC / scout word in one bullet only (no repeats across bullets)', !inMany.length, inMany.join(', '));
  const pw = ppc.filter(w => bl.some(b => new RegExp(`\\b${w}\\b`, 'i').test(b)));
  ok('≥ 2 PPC winning words woven in across the bullets', pw.length >= 2, pw.join(', '));
  ok('BENEFIT first, then the facts: the size (90x60 inch), seating (4–6, the seating table), 100% cotton, hand block printed by artisans in India, the care',
    /90x60 inch/.test(bl[0]) && /seats 4–6 people/.test(bl[0]) && bl.some(b => /100% cotton/.test(b)) && bl.some(b => /hand block printed by artisans in India/.test(b)) && bl.some(b => /Machine wash cold/.test(b)), bl.join(' | '));
  ok('no banned claim (best, #1, eco-friendly, organic, guarantee, free shipping, emojis) and no filler', bl.every(b => !C.cpyBannedIn(b)), bl.map(C.cpyBannedIn).join(','));
  ok('no 8-word run of a competitor (the copy guard)', bl.every(b => !COMPS.some(cp => run8(b, [cp.title].concat(cp.bullets).join(' \u0001 ')))) && !C.cpyCheck('bullets', bl, ctx).length, C.cpyCheck('bullets', bl, ctx).join(' | '));
  ok('no other product\'s words (pillow, zipper, napkins) and no other size', bl.every(b => !/pillow|zipper|napkin/i.test(b)) && !/120x80|54x54/.test(bl.join(' ')));
  ok('passes every check Create Listing already runs on a bullet', g.bullets.every(x => C.cnJudge('bullet', x.text).pass), g.bullets.map(x => C.cnJudge('bullet', x.text).fails.join('; ')).filter(Boolean).join(' | '));

  console.log('== 3 · Description ==');
  const paras = desc.split(/\n\s*\n/);
  ok('800–1,500 characters', desc.length >= 800 && desc.length <= 1500, desc.length);
  ok('2–4 short paragraphs, plain text with line breaks', paras.length >= 2 && paras.length <= 4 && !/<[a-z]/i.test(desc), paras.length);
  ok('story → craft (hand block printing by artisans in India) → material & care → size → occasions & gifting → "From Ridhi"', /^Gather around/.test(desc) && /Artisans in India carve/.test(desc) && /100% cotton/.test(desc) && /90x60 inches/.test(desc) && /hostess gift/.test(desc) && /From Ridhi/.test(desc), desc);
  ok('no bullet copied word for word (no 8-word run shared with a bullet)', bl.every(b => !run8(desc, b)), bl.map(b => run8(desc, b)).filter(Boolean).join(' | '));
  ok('no banned claim', !C.cpyBannedIn(desc));

  console.log('== 4 · Search keywords ==');
  const kt = toks(kw), titleT = new Set(toks(title));
  const max = C.lrKwMax ? C.lrKwMax(C.LR || {}) : 249;
  ok(`≤ ${max} bytes, lowercase, spaces only`, bytes(kw) <= max && kw === kw.toLowerCase() && !/[,;]/.test(kw), bytes(kw));
  ok('no word of the title', !kt.some(w => titleT.has(w)), kt.filter(w => titleT.has(w)).join(', '));
  ok('no word twice', new Set(kt).size === kt.length, kt.filter((w, i) => kt.indexOf(w) !== i).join(', '));
  ok('our brands at most once each; no other brand (etopia)', ['ridhi', 'cpc'].every(b => kt.filter(w => w === b).length <= 1) && !/etopia|lahome|maison/.test(kw), kw);
  ok('PPC words first (farmhouse, wedding, kitchen …), then scout words, synonyms and buyer phrases', kt.indexOf('farmhouse') === 0 && kt.indexOf('wedding') < kt.indexOf('cover') && kt.includes('dining'), kw);
  ok('no filler (enhances, charm, best, cheap) and no care-label words (wash, machine)', !/\b(enhances?|charm\w*|best|cheap|wash|machine|dry)\b/.test(kw), kw);
  ok('uses the budget: at least 150 bytes', bytes(kw) >= 150, bytes(kw));

  console.log('== the score per field, and why it is better ==');
  const h = C.cnGenHtml();
  ok('"Bullets N/100 — benefits ✓ facts ✓ PPC words N ✓ length 5/5 ✓" with one line on why', /data-cpy-score="bullets"><b>Bullets \d+\/100<\/b> — benefits ✓ facts ✓ PPC words \d+ ✓ length 5\/5 ✓/.test(h) && /Why this is better: each bullet leads with a benefit/.test(h), strip((h.match(/data-cpy-score="bullets"[\s\S]*?<\/div><\/div>/) || [''])[0]));
  ok('…Item Highlights, Description and Keywords scored too ("… / 249 bytes")', /data-cpy-score="hl"><b>Item Highlights \d+\/100/.test(h) && /data-cpy-score="desc"><b>Description \d+\/100/.test(h) && new RegExp(`data-cpy-score="kw"><b>Keywords \\d+/100</b> — ${bytes(kw)} / ${max} bytes ✓`).test(h), strip((h.match(/data-cpy-score="kw"[\s\S]*?<\/div><\/div>/) || [''])[0]));
  const sc = ['hl', 'bullets', 'desc', 'kw'].map(f => C.cpyScore(f, f === 'hl' ? hl : f === 'bullets' ? bl : f === 'desc' ? desc : kw, Object.assign({}, ctx, { bullets: bl })).n);
  ok('every field scores 90+ by our rules', sc.every(n => n >= 90), sc.join(', '));

  console.log('== the AI: an option that fails our checks goes back to the rules ==');
  const rules = { hl, bullets: bl, desc, kw };
  const H = C.cpyPick('hl', [title, 'Best Hand Block Printed | #1 Gift | Soft Cotton', 'Decorative Boho Farmhouse Floral Hand Block Printed Cotton Table Cloth for Dining, Kitchen, Wedding Party Picnic Decor', 'Decorative Boho Farmhouse Floral Cotton Washable Reusable Table Cover for Dining, Kitchen, Wedding Party Picnic Brunch Decor'], rules.hl, ctx);
  ok('Item Highlights: the 1st option (the title), the 2nd ("Best", "#1") and the 3rd (title words: hand block printed, table cloth) are refused, the 4th taken', H.by === 'ai' && /^Decorative Boho Farmhouse Floral Cotton/.test(H.text), JSON.stringify(H));
  ok('…the 3rd is refused for its title words, named', C.cpyCheck('hl', 'Decorative Boho Farmhouse Floral Hand Block Printed Cotton Table Cloth for Dining, Kitchen, Wedding Party Picnic Decor', ctx).includes('repeats title words: hand, block, printed, table cloth'), C.cpyCheck('hl', 'Decorative Boho Farmhouse Floral Hand Block Printed Cotton Table Cloth for Dining, Kitchen, Wedding Party Picnic Decor', ctx).join(' | '));
  const H2 = C.cpyPick('hl', [title], rules.hl, ctx);
  ok('…no option passes → our rules\' highlights, with the reason', H2.by === 'rules' && H2.text === hl && /repeats the title/.test(H2.why), JSON.stringify(H2));
  const longB = 'SIZE & FIT - ' + 'x'.repeat(600);
  const B = C.cpyPickBullets([[longB, 'SIZE & FIT - A roomy 90x60 inch tablecloth for family dinners.'], ['UNIQUE DESIGN - The best tablecloth ever.', 'UNIQUE DESIGN - Also the #1 choice.']], bl.slice(0, 2), Object.assign({}, ctx, { heads: ['SIZE & FIT -', 'UNIQUE DESIGN -'] }));
  ok('bullets option by option: 1 → its 2nd option (the 1st is over 500); 2 → both fail ("best", "#1") → our rules\' bullet 2', B.text[0] === 'SIZE & FIT - A roomy 90x60 inch tablecloth for family dinners.' && B.text[1] === bl[1] && B.ai === 1, JSON.stringify(B));
  const D = C.cpyPick('desc', ['A tablecloth. Machine wash, organic cotton.'], rules.desc, ctxNoCare);
  ok('description: "organic" (a claim) refused → our rules\'', D.by === 'rules', JSON.stringify(D));
  const K = C.cpyPick('kw', ['farmhouse tablecloth farmhouse best'], rules.kw, ctx);
  ok('keywords: a title word, a repeat and "best" refused → our rules\'', K.by === 'rules' && /in the title|said twice|filler/.test(K.why), JSON.stringify(K));

  console.log('== Follow the family: its headings, order and style kept; only the sentence after each heading written ==');
  const heads = ['PACKAGE INCLUDES -', 'UNIQUE DESIGN -', 'PREMIUM COTTON -', 'EASY CARE -', 'VERSATILE USE -'];
  const model = ['PACKAGE INCLUDES - 1 tablecloth 120x80 inch.', 'UNIQUE DESIGN - Hand block printed.', 'PREMIUM COTTON - 100% cotton.', 'EASY CARE - Machine wash.', 'VERSATILE USE - For dining.'];
  const FB = C.cpyBullets(ctx.f, ctx.W, ctx.themes, { heads, bodies: model });
  ok('the same 5 headings in the same order, exactly as the family writes them', FB.bullets.length === 5 && FB.bullets.every((b, i) => b.startsWith(heads[i] + ' ')), FB.bullets.map(b => b.slice(0, 22)).join(' | '));
  ok('…each heading\'s purpose: fit · design · material · care · occasion', FB.purposes.join(',') === 'fit,design,material,care,occasion', FB.purposes.join(','));
  ok('…the new child\'s facts (90x60, never the model\'s 120x80), 300–450 each', FB.bullets.every(b => b.length >= 300 && b.length <= 450) && !/120x80/.test(FB.bullets.join(' ')) && /90x60/.test(FB.bullets[0]), FB.bullets.map(b => b.length).join(', '));
  const FB2 = C.cpyBullets(ctx.f, ctx.W, ctx.themes, { heads: ['PACKAGE INCLUDES -', 'OUR STORY -', 'WHY RIDHI?'], bodies: ['PACKAGE INCLUDES - 1 tablecloth.', 'OUR STORY - Founded in a small workshop.', 'WHY RIDHI? Because we care.'] });
  ok('a heading we do not write for ("WHY RIDHI?" when its purpose is taken): the family\'s own sentence stays', FB2.bullets.length === 3 && FB2.bullets[0].startsWith('PACKAGE INCLUDES - A generous'), FB2.bullets.join(' | '));

  console.log('== Use selected: into the listing; Step 3 rows follow each row\'s size ==');
  await C.cnUse();
  const L = C.getCL();
  ok('the listing holds them: Item Highlights in title_differentiation, 5 bullets, the description, the keywords', L.fields.title_differentiation === hl && L.bullets.filter(Boolean).length === 5 && L.desc === desc);
  ok('nothing sent', !(C.calls || []).some(x => /lfix=(patch|put)|ai=ask/.test(String(x && (x.url || x))) && /patch|put/.test(String(x))));

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
