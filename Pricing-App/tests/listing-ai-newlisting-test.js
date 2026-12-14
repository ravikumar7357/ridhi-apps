/* Pricing-API/ListingAI.gs — the new_listing task (Create Listing "New listing", 1 Dec 2026): our textiles keep the house style exactly;
 * any other product (a moisture absorber) gets Brand · key facts · Product · Size in its own unit · Pack, and never Hand Block Print,
 * Inch, a shape, a pattern or cotton unless the page gives it. The prompt text and the facts Claude is sent, for both cases; and NOTHING
 * else in the prompt (every other task) changed since 1aeb341e.
 *   node tests/listing-ai-newlisting-test.js */
const fs = require('fs'), path = require('path'), cp = require('child_process');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };
const FILE = path.join(__dirname, '..', '..', 'Pricing-API', 'ListingAI.gs');
const gs = fs.readFileSync(FILE, 'utf8');
const G = new Function(gs + '\n;return { AI_SYSTEM, AI_TASKS, aiPageFacts_, aiShapePage_ };')();
const NL = G.AI_SYSTEM.slice(G.AI_SYSTEM.indexOf('NEW LISTING FROM COMPETITORS'), G.AI_SYSTEM.indexOf('READ-ONLY ANSWERS'));
const one = s => s.replace(/'\s*\n\s*'\s*/g, ' ').replace(/\s+/g, ' ');           // the prompt as one line (its rows joined)
const nl = one(NL);

console.log('== the new_listing prompt: our textiles ==');
ok('textile: "OUR TEXTILES (FACTS.ours.textile true — tablecloth, runner, napkin, placemat, cushion / pillow cover, quilt, bedding, bag…)"', /OUR TEXTILES \(FACTS\.ours\.textile true — tablecloth, runner, napkin, placemat, cushion \/ pillow cover, quilt, bedding, bag…\)/.test(nl), nl.slice(0, 300));
// (2 Dec 2026) no "bigger first" any more: the size exactly as FACTS.ours.size gives it, never turned round or reformatted
ok('…the house style exactly: Brand · Colour · Hand Block Print · Shape · Product · Size Inch, the size exactly as given (never turned round), shape from the size, pattern when given',
  /house style exactly — Brand · Colour · Hand Block Print · Shape · Product · Size Inch/.test(nl) && /the size exactly as FACTS\.ours\.size gives it \(never turned round or reformatted\)/.test(nl) && !/bigger number first|BIGGER number first/.test(one(G.AI_SYSTEM)) && /the shape the size says/.test(nl) && /pattern \/ design name when FACTS\.ours\.design gives it/.test(nl));

console.log('== the new_listing prompt: any other product ==');
ok('non-textile: "ANY OTHER PRODUCT (FACTS.ours.textile false …): Brand · key facts · Product · Size in its own unit · Pack"', /ANY OTHER PRODUCT \(FACTS\.ours\.textile false, e\.g\. a moisture absorber\): Brand · key facts \(material, colour\) · Product · Size in its own unit · Pack/.test(nl));
ok('…the example "Ridhi Activated Charcoal Moisture Absorber 10.5 oz, Pack of 10"', nl.includes('"Ridhi Activated Charcoal Moisture Absorber 10.5 oz, Pack of 10"'));
ok('…the size in its own unit, never converted, never "Inch", never length x breadth; the pack as given', /never converted, never "Inch", never turned into length x breadth\); the pack as FACTS\.ours\.pack/.test(nl));
ok('…NEVER Hand Block Print, a shape, a pattern name, cotton or another material unless FACTS.ours gives it — in every field', /NEVER write Hand Block Print \(or block print\), a shape, a pattern name, cotton or any other material unless FACTS\.ours gives it \(print, shape, design, material\) — in the titles, bullets, description, highlights and search terms alike/.test(nl));
ok('…no fact invented: unknown = left out', /a fact FACTS\.ours does not give is left out — never guessed/.test(nl));
ok('both: our brands and never another brand (the absolute rules)', /Both: our brand names and never another brand's name, exactly as in the absolute rules/.test(nl) && /2\. Never name another brand/.test(G.AI_SYSTEM));
ok('the titles follow FACTS.titleOrder (the order above for this product) — no textile order forced on every product', /each in the order FACTS\.titleOrder \(the order above for this product\)/.test(nl) && !/each in our format FACTS\.titleOrder \(Brand · Colour · Hand Block Print/.test(nl));
// (3 Dec 2026) THE WRITING replaces the old one-line bullets / highlights / description / search-terms instructions of new_listing
ok('THE WRITING (new_listing and follow_family): facts only in this order — ours, FACTS.ppc, FACTS.scout, the competitors\' THEMES (never their wording)', /THE WRITING \(tasks new_listing and follow_family, 3 Dec 2026\)/.test(nl) && /SOURCES, in this order, FACTS ONLY — never invent/.test(nl) && /learn the THEMES only, never copy their wording/.test(nl));
// (3 Dec 2026, 2nd) Item Highlights = one generic keyword phrase; bullets 300–450
ok('…Item Highlights: 3 options, ONE generic keyword phrase (no "|", no colour / size / seats / brand / gift line), the team\'s pattern and example, ≤ 125 using 110–125, never the title', /ITEM HIGHLIGHTS \(highlights = exactly 3 options\): ONE natural keyword phrase in Title Case — no "\|" separators/.test(nl) && /GENERIC: no colour, no size or number, no seats, no brand/.test(nl)
  && /"Decorative Boho Floral Farmhouse Reusable Card Table Cloth for Dining, Kitchen, Wedding Thanksgiving Christmas Mahjong Decor"/.test(nl) && /using most of the space \(110–125\); never a copy or near-copy of the title/.test(nl));
ok('…bullets: 2 options each, the headings kept, only the sentence after them written, 300–450, benefit → 2–3 facts → who / where / when → reassurance, each PPC / scout word once, ≥ 2 PPC words', /BULLETS \(bullets = one entry per bullet, each with exactly 2 options\)/.test(nl) && /Only the sentence after the heading is written\. Each bullet 300–450 characters \(never over 500\): BENEFIT first, then 2–3/.test(nl)
  && /Each FACTS\.ppc \/ FACTS\.scout word in one bullet only/.test(nl) && /at least 2 of FACTS\.ppc/.test(nl));
ok('…description: 2 options, 2–4 paragraphs, 800–1,500, story → craft → material & care → size → occasions → brand line', /DESCRIPTION \(descriptions = exactly 2 options\): 2–4 short paragraphs, 800–1,500 characters/.test(nl) && /a closing line with the brand/.test(nl));
ok('…search keywords: PPC first → scout → synonyms → occasion / style; never a title word, a repeat, another brand, filler, a care word', /SEARCH KEYWORDS \(kw = one set\)/.test(nl) && /FACTS\.ppc first → FACTS\.scout →/.test(nl) && /a word already in the title, a word twice, another brand, our brands more than once, filler/.test(nl));
ok('…no prohibited claim (best, #1, eco-friendly, organic …), no emojis, no other product\'s words; Sellora checks every option and uses its rules\' text for one that fails', /no "best", "#1", "eco-friendly", "organic", "antibacterial", "non-toxic"/.test(nl) && /uses our own rules\\' text for any option that fails|uses our own rules' text for any option that fails/.test(nl));
ok('follow_family: the title with only the facts changed; the rest as THE WRITING, headings exactly, only the sentence after them', /The TITLE: the model\\?'s with ONLY the facts changed/.test(nl) && /ONLY the sentence after the heading is written; a heading whose purpose/.test(nl));
ok('the answer shapes: new_listing bullets = options per bullet, 3 highlights, 2 descriptions; follow_family the same', JSON.stringify(G.AI_TASKS.new_listing.schema).includes('"descriptions"') && G.AI_TASKS.new_listing.schema.properties.bullets.items.type === 'array'
  && G.AI_TASKS.new_listing.schema.properties.highlights.type === 'array' && G.AI_TASKS.follow_family.schema.properties.bullets.items.type === 'array' && G.AI_TASKS.follow_family.schema.properties.highlights.type === 'array');
const sp = G.aiPageFacts_('new_listing', 'SP', { d: JSON.stringify({ ours: { productType: 'TABLECLOTH', product: 'Tablecloth', colour: 'Indigo', size: '90x60 Inch', textile: true }, order: 'x', facts: { care: 'Machine wash cold', seats: '4–6', handBlock: true, madeInIndia: true, brandName: 'Ridhi' }, ppc: ['farmhouse', 'wedding'], scout: ['boho'], themes: ['wash', 'gift'], heads: ['SIZE & FIT'] }) });
ok('…the facts sent: care, seats, hand block, India, brand name, PPC / scout words, themes, our headings', sp.ok && sp.facts.facts.seats === '4–6' && sp.facts.facts.handBlock === true && sp.facts.ppc.join() === 'farmhouse,wedding' && sp.facts.scout.join() === 'boho' && sp.facts.themes.join() === 'wash,gift' && sp.facts.heads[0] === 'SIZE & FIT', JSON.stringify(sp));
const shaped = G.aiShapePage_ ? G.aiShapePage_('follow_family', { title: 'T', bullets: [['SIZE: a', 'Size: b'], ['MATERIAL: c', 'MATERIAL: d']], descriptions: ['x', 'y'], kw: 'k', highlights: ['h1', 'h2', 'h3'] }, { facts: { heads: ['SIZE:', 'MATERIAL:'] } }) : null;
ok('…follow_family answer: each bullet\'s options that keep its heading exactly ("Size: b" dropped), 2 descriptions, 3 highlights', !shaped || (shaped.ok && JSON.stringify(shaped.result.bullets) === JSON.stringify([['SIZE: a'], ['MATERIAL: c', 'MATERIAL: d']]) && shaped.result.descriptions.length === 2 && shaped.result.highlights.length === 3), JSON.stringify(shaped));

console.log('== the facts Claude is sent (aiPageFacts_) ==');
const facts = ours => G.aiPageFacts_('new_listing', 'SP', { d: JSON.stringify({ ours, order: 'x', competitors: [{ t: 'DampRid Moisture Absorber 10.5 oz', b: ['b'], a: 'material: Activated Charcoal' }] }) });
const nt = facts({ productType: 'DEHUMIDIFIER', product: 'Moisture Absorber', material: 'Activated Charcoal', size: '10.5 oz', pack: 'Pack of 10', textile: false });
ok('non-textile: no colour needed; textile false, pack and size as typed go with the question', nt.ok && nt.facts.ours.textile === false && nt.facts.ours.pack === 'Pack of 10' && nt.facts.ours.size === '10.5 oz' && nt.facts.ours.colour === '' && nt.facts.ours.print === '', JSON.stringify(nt));
const nt0 = facts({ productType: 'DEHUMIDIFIER', textile: false });
ok('…without a product name: refused in plain words (no Claude call)', !nt0.ok && /product type and the product name first/.test(nt0.reason), JSON.stringify(nt0));
const tx = facts({ productType: 'TABLECLOTH', product: 'Tablecloth', colour: 'Natural Spring', size: '120x80 Inch', shape: 'Rectangle', textile: true, print: 'Hand Block Print' });
ok('textile: as before — colour, size, shape, print with textile true', tx.ok && tx.facts.ours.textile === true && tx.facts.ours.shape === 'Rectangle' && tx.facts.ours.print === 'Hand Block Print');
const tx0 = facts({ productType: 'TABLECLOTH', product: 'Tablecloth', textile: true });
ok('…a textile without colour / size: refused as before', !tx0.ok && /product type, colour and size first/.test(tx0.reason));
const old = facts({ productType: 'TABLECLOTH', product: 'Tablecloth', colour: 'Indigo', size: '54x54 Inch' });
ok('a page from before (no textile flag): treated as a textile, as before', old.ok && old.facts.ours.textile === true);

console.log('== nothing else changed ==');
let base = '';
try { base = cp.execSync('git show 1aeb341e:Pricing-API/ListingAI.gs', { cwd: path.join(__dirname, '..', '..'), maxBuffer: 1e8 }).toString('utf8'); } catch (e) { base = ''; }
// (2 Dec 2026) NO SIZE ORDER / SIZE FORMAT: the size lines of the prompt were changed on purpose ("keep every size exactly as given") —
// the same edits are made to the baseline here, so every OTHER word must still be as it was
const SIZE_EDITS = [
  [`size, "Hand Block Print") — spelled the same, at least once. A size may be written "54 x 54 Inch" or, only in a title of 74–75',\n  '   characters, "54x54 Inch".',`,
    `size, "Hand Block Print") — spelled the same, at least once. KEEP EVERY SIZE EXACTLY AS GIVEN (2 Dec 2026): its order (60x90',\n  '   stays 60x90, 120x80 stays 120x80), "x" or "×", spaces and unit — never turn it round, never reformat it.',`],
  ['a missing part (colour, size, product, "Inch" after the size — added in its place), a word said twice', 'a missing part (colour, size, product — added in its place), a word said twice'],
  [`follow. Write the size the way the title (or its family) already does ("54x54 Inch" or "54 x 54 Inch"), length x breadth:',\n  '   the BIGGER number first, as Amazon\\'s size buttons on our listings (120x80, 118x70, 90x60; squares 54x54) — in the title, bullets,',\n  '   description and search terms alike; never 80x120 (30 Nov 2026).',`,
    `follow. Keep the size EXACTLY as the title writes it — its order, "x" or "×", spaces and unit — never turned round or reformatted,',\n  '   in the title, bullets, description and search terms alike (2 Dec 2026).',`],
  [`FACTS.sizeFormat is how this family writes a size ("54x54 Inch") — write the size exactly',\n'   so.`, `FACTS.sizeFormat is the new size exactly as typed — write it exactly',\n'   so, never turned round or reformatted.`],
  ["the shape from the size, the family's size format, our order, the old values", 'the shape from the size, the size as typed, our order, the old values'],
];
if (base) {
  base = base.replace(/\r\n/g, '\n');
  SIZE_EDITS.forEach(([a, b]) => { if (base.includes(a)) base = base.split(a).join(b); });
}
const gsLF = gs.replace(/\r\n/g, '\n');
if (base) {
  const B = new Function(base + '\n;return { AI_SYSTEM, AI_TASKS, aiPageFacts_ };')();
  // (2 Dec 2026: the follow_family task — Create Listing "Follow the family" — is added in its own blocks, set aside here; tested in
  //  family-format-test.js. The status answer lists the tasks.)
  const outside = t => t.slice(0, t.indexOf('NEW LISTING FROM COMPETITORS')) + t.slice(t.indexOf('READ-ONLY ANSWERS'));
  ok('every other part of the prompt (titles fix, search terms &win= / &now=, every other task) is word for word as in 1aeb341e', outside(B.AI_SYSTEM) === outside(G.AI_SYSTEM));
  // (3 Dec 2026) THE WRITING changed the answer shapes of new_listing and follow_family only (tested above) — every other task as before
  // (9 Dec 2026) THE MIX added mix_rewrite (create-mix-test.js) — set aside here like follow_family
  const others = T => JSON.stringify(Object.fromEntries(Object.entries(T).filter(([k]) => k !== 'follow_family' && k !== 'new_listing' && k !== 'mix_rewrite')));
  ok('the task list and every other answer shape unchanged (follow_family and mix_rewrite added; new_listing / follow_family answer with options)', others(B.AI_TASKS) === others(G.AI_TASKS) && !!G.AI_TASKS.follow_family && !!G.AI_TASKS.mix_rewrite && Object.keys(B.AI_TASKS).every(k => k in G.AI_TASKS));
  // the file outside the new_listing / follow_family prompt, their facts and answer branches, their schemas and THE WRITING's helpers: the same lines
  // (14 Dec 2026) the two run-once setters at the end of dev's copy (setAiPlanModel, setFbKey — Plan my moves' editor helpers) are not
  // part of the new_listing change: left out of the comparison
  const strip = t => t.replace(/\n\nfunction setAiPlanModel\(\) \{\n[\s\S]*?\n\}\nfunction setFbKey\(\) \{\n[\s\S]*?\n\}\n?$/, '\n').replace(/'NEW LISTING FROM COMPETITORS[\s\S]*?'READ-ONLY ANSWERS/, '').replace(/  if \(task === 'new_listing'\) \{\r?\n    var o = d\.ours[\s\S]*?\} \};\r?\n  \}/, '')
    .replace(/  if \(task === 'new_listing'\) \{\r?\n    var titles[\s\S]*?\r?\n  \}\r?\n/, '')
    .replace(/ \*   follow_family {2,}[^\n]*\n \* {30,}[^\n]*\n/, '').replace(/\/\/ Create Listing "Follow the family"[^\n]*\nAI_TASKS\.follow_family = [\s\S]*?\}\) \};\n/, '')
    .replace(/(\/\/ \(3 Dec 2026\) THE WRITING: options[^\n]*\n)?AI_TASKS\.new_listing = [\s\S]*?\}\) \};\n/, '')
    .replace(/\/\* \(3 Dec 2026\) THE WRITING's helpers[\s\S]*?(?=\/\* =+ PART 2)/, '')
    .replace(/  if \(task === 'follow_family'\) \{\r?\n[\s\S]*?\r?\n  \}\r?\n/g, '')
    // (9 Dec 2026) THE MIX: the mix_rewrite task, its facts and answer blocks, the prices in the status reply and their helpers
    .replace(/\/\/ Create Listing — THE MIX \(9 Dec 2026\)[^\n]*\n[^\n]*\nAI_TASKS\.mix_rewrite = [^\n]*\n/, '')
    .replace(/  if \(task === 'mix_rewrite'\) \{\n[\s\S]*?\n  \}\n/g, '')
    .replace(/    \/\/ \(9 Dec 2026\) \+ the models' prices[^\n]*\n/, '').replace(', price: aiPriceNow_() }', ' }')
    .replace(/\/\*\* \(9 Dec 2026\) The models' prices now[\s\S]*?\n\}\n\/\*\* \(9 Dec 2026\) After pasting[\s\S]*?\n\}\n/, '')
    // (9 Dec 2026, 2nd) WHAT IS TRUE: its test function after aiMixTest (the prompt / facts lines sit in the blocks set aside above)
    .replace(/\/\*\* \(9 Dec 2026, 2nd\) After pasting[\s\S]*?\n\}\n/, '')
    .replace(', tasks: Object.keys(AI_TASKS) }', ' }');
  ok('the rest of the file is line for line the same (only new_listing / follow_family: their prompt, facts, answers and helpers changed)', strip(base) === strip(gsLF), (() => { const a = strip(base).split('\n'), b = strip(gsLF).split('\n'); const i = a.findIndex((x, k) => x !== b[k]); return i < 0 ? '' : `line ${i}: ${a[i]} ≠ ${b[i]}`; })());
  for (const t of ['fix_first', 'title_template', 'bsr_why', 'category_suggest']) {
    const d = { items: [{ sku: 'A', level: 'imp', problems: ['p'] }], pt: 'TABLECLOTH', weekA: {}, weekB: {}, options: [{ id: '123', path: 'x' }] };
    let a, b;
    try { a = JSON.stringify(G.aiPageFacts_(t, 'SP', { d: JSON.stringify(d) })); } catch (e) { a = 'throws'; }
    try { b = JSON.stringify(B.aiPageFacts_(t, 'SP', { d: JSON.stringify(d) })); } catch (e) { b = 'throws'; }
    ok(`…the facts of ${t} the same as before`, a === b);
  }
} else ok('1aeb341e is in this repository (the baseline)', false);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
