/* SIZES ARE ACCEPTED AS WRITTEN (manager, 2 Dec 2026) — the size ORDER and size FORMAT rule is removed from Sellora's Listing module.
 * 120x80 and 80x120, "×" and "x", 60" x 60" (Square), "72x140Inch" — all accepted as written and kept exactly as the source has them (our
 * listing / a sibling / the stock file / what was typed). The ONE size issue left: a field that should name a size names none ("Size missing").
 * (Replaces size-order-test.js — the 30 Nov "bigger first" rule; its search-term rules of the same day, "seater" alone and ONE season rule,
 * stay and are checked here too.)
 *   node tests/size-as-written-test.js */
const fs = require('fs'), path = require('path');
const { load } = require('./listing-rules-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 700) : '')); } };

// a listing's other fields (what lmGet holds): bullets, description, search terms, the size attribute
const LM = {};
const C = load({ ws: true, sp: true, ai: true, pr: true, cl: true, ctx: { lmGet: (sku) => LM[sku] || null } });
const base = C.rows.find(r => r.sku === 'R14');
const mk = (sku, title, m) => {
  const r = Object.assign({}, base, { sku, title, shownTitle: title, content: Object.assign({}, base.content || {}, { title, titleLen: title.length }) });
  delete r._f; delete r._h;
  if (m) LM[sku] = m;
  return r;
};
const SIZE_RULE = /^(size_format|dimension_order|variation_naming)$/;
const sizeHits = r => C.healthOf(r, C.hCtx()).found.filter(x => SIZE_RULE.test(x.detector) || /Size order|Size formatting|smaller|bigger|Missing "Inch"|written differently/i.test(x.name + ' ' + x.detail + ' ' + (x.fix || '')));

console.log('== 80x120 is not flagged anywhere ==');
{
  ['80x120', '120x80', '70 x 118', '108×70', '60" x 60"', '72x140Inch', '90X60 Inches', '54 × 54'].forEach((z, i) => {
    const r = mk('W' + i, `Ridhi Table Runner Cotton ${z} Block Print for Dining Table - Blue`, { bl: [`Fits a table of ${z}.`], d: `It measures ${z}.`, kw: `runner ${z.replace(/"/g, '')} cotton`, va: { size: z } });
    ok(`Listing Health: "${z}" in the title, bullets, description, search terms and the size attribute — no size finding`, !sizeHits(r).length, JSON.stringify(sizeHits(r)));
  });
  ok('the retired rules are not in the default rules: Size formatting inconsistent, Size order, Variation naming inconsistent', !C.LR_DEFAULT.issues.some(i => SIZE_RULE.test(i.detector)));
  const t = 'Ridhi Tablecloth Rectangle 100% Cotton 80x120 Inch Hand Block Print Mustard';
  ok('Listing Errors (the content editor): no size line for "80x120 Inch"', !C.lcCheck || !C.lcCheck('item_name', [t], { brand: 'SP', sku: 'R14' }).some(x => /Size|Inch/.test(x.msg)));
  const f = C.lrTitleFix(mk('TF1', t), C.hCtx());
  ok('the one title fix (Fix all titles, Listing Errors, the Optimiser): "80x120 Inch" kept, no "Size:" fix', /80x120 Inch/.test(f.after) && !f.fixes.some(x => /^Size/.test(x)), JSON.stringify(f));
  const kw = C.lrSuggestWords('table runner 14x36 cotton', { mode: 'kw', facts: C.lrSwFacts({ brand: 'SP', sku: 'R14' }, null, null, {}), title: 'Ridhi Table Runner', fits: x => x.length < 300 });
  ok('search terms suggested (Fix all search terms…): "14x36" kept as written, nothing said about it', /\b14x36\b/.test(kw.after) && !(kw.sized || []).length, JSON.stringify([kw.after, kw.sized]));
  const ts = C.lrSuggestWords('Ridhi Tablecloth Rectangle 100% Cotton 60x90 Inch Hand Block Print Mustard', { mode: 'title', facts: {}, fits: x => x.length <= 200 });
  ok('a title suggestion: "60x90 Inch" stays 60x90', / 60x90 Inch /.test(ts.after) && !/90x60/.test(ts.after), ts.after);
  ok('the size short forms are gone: no "size without spaces", "In" or " for "Inch"', !C.lrSwShortForms || C.lrSwShortForms('Ridhi Table Runner 100% Cotton 14 x 72 Inch Hand Block Print Blue and Rust Ivy Moss', x => x.length <= 75, 74) === null);
  ok('no Workspace "Sizes written smaller-first" sheet', typeof C.liWsSizeCsv !== 'function' && !/data-li-ws-dlsize/.test(String(C.liWsSizeDlButton ? C.liWsSizeDlButton() : '')));
}

console.log('== 108×70 is kept as written ==');
{
  const t = 'Ridhi Blue Hand Block Print Rectangle Tablecloth 108×70 Inch';
  const f = C.lrTitleFix(mk('K1', t), C.hCtx());
  ok('the title "…108×70 Inch": no finding, the fix changes nothing ("×" never becomes "x", 108×70 never 70x108)', f.after === t && !f.fixes.length && !sizeHits(mk('K2', t)).length, JSON.stringify(f));
  // Create Listing: a new child typed "108×70" — the typed size is the source of its size in every text
  const c = C.aiCtx('SP', 'R14');
  const F = C.aiTitleFacts(c, { colour: 'Rust', size: '108×70', srcTitle: 'Ridhi Blue Hand Block Print Rectangle Tablecloth 90x60 Inch', srcColour: 'Blue', srcSize: '90x60' });
  ok('Create Listing facts: the typed "108×70" → "108×70 Inch" (its order, its "×", "Inch" added only because it names no unit)', F.fmt === '108×70 Inch' && F.nums.join() === '108,70' && F.typed, JSON.stringify([F.fmt, F.nums]));
  const tt = C.aiTitleAutoFix('Ridhi Blue Hand Block Print Rectangle Tablecloth 90x60 Inch', F, c);
  ok('…the title: the old 90x60 → "108×70 Inch" as typed, never "108x70" or "70x108"', /Tablecloth 108×70 Inch$/.test(tt.text), tt.text);
  const sw = C.aiTextSwap(['SIZE: 90 x 60 inches — fits six.', 'Also sold in 120x80.'], F);
  ok('…bullets: the old size → the typed numbers in each text\'s own way ("90 x 60 inches" → "108 x 70 inches"); another size flagged, never turned round', sw.value[0] === 'SIZE: 108 x 70 inches — fits six.' && sw.value[1] === 'Also sold in 120x80.' && sw.left.some(x => /another size: 120x80/.test(x)), JSON.stringify(sw));
  const F2 = C.aiTitleFacts(c, { colour: 'Rust', size: '60x90', srcTitle: 'Ridhi Blue Hand Block Print Rectangle Tablecloth 90x60 Inch', srcColour: 'Blue', srcSize: '90x60' });
  ok('a new child typed "60x90" from a sibling of "90x60" (the same size): written 60x90 everywhere — as typed', C.aiTitleAutoFix('Ridhi Blue Hand Block Print Rectangle Tablecloth 90x60 Inch', F2, c).text.endsWith('60x90 Inch') && C.aiTextSwap('Measures 90x60 inches.', F2).value === 'Measures 60x90 inches.');
  // the flat file: typed sizes stay; the SKU tokens {L}{B} unchanged (L × B bigger first — SKUs only)
  C.getCL().pt = 'TABLECLOTH';                    // one of our textiles ("Inch" when the size names no unit)
  C.cwWb().sizes = '80x120\n108×70\n72x140Inch\n120x80';
  C.cwSync();
  // (5 Dec 2026) the order and the unit as typed; "×" in our style ("108×70" → 108x70) with a "did you mean" note — Undo keeps it as typed
  ok('Create Listing: the typed sizes keep their order ("80x120", "108x70" — "×" in our style, said; "72x140Inch"); "120x80" after "80x120" is the same size, once', C.ffSizes(C.ffS().sizes).join(' | ') === '80x120 | 108x70 | 72x140Inch' && C.getCL().size === '80x120'
    && C.cqNorm(C.cwWb()).notes.some(n => n.k === 'sizes' && n.from === '108×70' && n.to === '108x70'), C.ffSizes(C.ffS().sizes).join(' | '));
  C.cwWb().asTyped = { sizes: true }; C.cwSync();
  ok('…Undo: kept exactly as typed ("108×70")', C.ffSizes(C.ffS().sizes).join(' | ') === '80x120 | 108×70 | 72x140Inch', C.ffSizes(C.ffS().sizes).join(' | '));
  C.cwWb().asTyped = {}; C.cwSync();
  ok('…the Size column: "80x120 Inch", "108×70 Inch", "72x140Inch" (only a missing unit added)', ['80x120', '108×70', '72x140Inch'].map(C.ffSizeText).join(' | ') === '80x120 Inch | 108×70 Inch | 72x140Inch', ['80x120', '108×70', '72x140Inch'].map(C.ffSizeText).join(' | '));
  const sku = z => C.ffSku('{PREFIX}{DESIGN}-{L}{B}', { prefix: 'RTC', design: '305', colour: 'Blue', size: z });
  ok('…SKU patterns unchanged: {L}{B} still length × breadth, bigger first (80x120 → RTC305-12080, 108×70 → RTC305-10870)', sku('80x120') === 'RTC305-12080' && sku('108×70') === 'RTC305-10870', [sku('80x120'), sku('108×70')].join());
}

console.log('== a title with no size at all → "Size missing" (the one size issue left) ==');
{
  const r = Object.assign(mk('M1', 'Ridhi Blue Hand Block Print Rectangle Tablecloth'), { parent: 'PZZ' });
  LM.M1 = { va: { size: '108×70' } };
  C.setCat('SP', { M1: { subcat: 'Rectangle Tablecloth', color: 'Blue', size: '108×70' } });
  C.reset();
  const p = C.lrTitleProblems(r, C.hCtx());
  ok('lrTitleProblems: "Size missing"', p.some(x => x.what === 'Size missing'), JSON.stringify(p.map(x => x.what)));
  const hit = C.healthOf(r, C.hCtx()).found.find(x => x.detector === 'title_template');
  ok('Listing Health: the title problem reads "Size missing"', hit && /Size missing/.test(hit.detail), JSON.stringify(hit));
  const f = C.lrTitleFix(r, C.hCtx());
  ok('…its fix adds the size as the catalogue writes it ("108×70" + Inch), "Size missing" under fixes', /108×70 Inch/.test(f.after) && f.fixes.includes('Size missing'), JSON.stringify([f.after, f.fixes]));
  ok('a family whose children name sizes: "Size missing — no size in the title; N sibling(s) name theirs"', (() => {
    const kid = C.rows.find(x => x.parent && C.rows.filter(y => y.parent === x.parent).length > 2 && C.hTitleSizes(x.title).length);
    if (!kid) return true;
    const r2 = Object.assign({}, kid, { title: 'Ridhi Cloth Napkins Block Print - Blue', shownTitle: 'Ridhi Cloth Napkins Block Print - Blue', content: Object.assign({}, kid.content, { title: 'Ridhi Cloth Napkins Block Print - Blue', titleLen: 38 }) });
    delete r2._f; delete r2._h;
    const h = C.healthOf(r2, C.hCtx()).found.find(x => x.detector === 'variation_value_missing');
    return h && /^Size missing — no size in the title; \d+ sibling/.test(h.detail);
  })());
}

console.log('== the AI is told to keep sizes exactly as given ==');
{
  const gs = fs.readFileSync(path.join(__dirname, '..', '..', 'Pricing-API', 'ListingAI.gs'), 'utf8');
  const sys = new Function(gs + '\n;return AI_SYSTEM;')().replace(/'\s*\n\s*'\s*/g, ' ').replace(/\s+/g, ' ');
  ok('no "bigger first" in any task (title, new_listing, follow_family, search terms)', !/bigger number first|BIGGER number first|never 80x120|length x breadth: the BIGGER/i.test(sys), (sys.match(/.{60}bigger.{60}/i) || [''])[0]);
  ok('"KEEP EVERY SIZE EXACTLY AS GIVEN … never turn it round, never reformat it"; the title keeps its own size; FACTS.sizeFormat = the size as typed', /KEEP EVERY SIZE EXACTLY AS GIVEN/.test(sys) && /never turn it round, never reformat it/.test(sys) && /Keep the size EXACTLY as the title writes it/.test(sys) && /FACTS\.sizeFormat is the new size exactly as typed/.test(sys));
}

console.log('== search terms: "seater" alone, and ONE season rule (30 Nov 2026 — kept) ==');
{
  const facts = C.lrSwFacts({ brand: 'SP', sku: 'R14' }, null, null, {});
  const s1 = C.lrSuggestWords('dining table seater cotton', { mode: 'kw', facts, title: 'Ridhi Tablecloth', fits: t => t.length < 300 });
  ok('"seater" alone (no number before it) goes — leftover', !/seater/.test(s1.after) && s1.removed.some(x => x.w === 'seater' && x.why === 'leftover'), JSON.stringify([s1.after, s1.removed]));
  const s2 = C.lrSuggestWords('dining table 6 seater cotton', { mode: 'kw', facts, title: 'Ridhi Tablecloth', fits: t => t.length < 300 });
  ok('"6 seater" stays', /6 seater/.test(s2.after), s2.after);
  const s3 = C.lrSuggestWords('tablecloth christmas holiday fall winter cotton', { mode: 'kw', facts, title: 'Ridhi Christmas Tablecloth', fits: t => t.length < 300 });
  ok('ONE season rule: the title says Christmas → "christmas" stays; holiday, fall, winter go alike ("season not on this listing")', /christmas/.test(s3.after) && !/holiday|fall|winter/.test(s3.after)
    && ['holiday', 'fall', 'winter'].every(w => s3.removed.some(x => x.w === w && x.why === 'season not on this listing')), JSON.stringify([s3.after, s3.removed]));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
