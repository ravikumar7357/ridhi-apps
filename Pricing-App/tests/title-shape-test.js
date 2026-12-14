/* LONG TITLES NEVER LOSE THEIR SHAPE (manager, 2 Dec 2026) — listing-rules.js lrShortenTitle / lrTitleFix / lrTitleMissing.
 * Rectangle / Square / Round is an identity word in our rules: to fit the length, low-value words go first (gift, Indian, decorative,
 * vintage, the uses), then a word said a second time; if it is still too long the title is HELD: "Only important words left — edit by hand".
 * Every screen that shortens a title uses this one rule (Fix all titles, Listing Errors, the Workspace, the Optimiser, ✨ AI titles).
 *   node tests/title-shape-test.js */
const { load } = require('./listing-rules-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 700) : '')); } };

// the rules' own helpers, as title-product-test.js reads them
const EXPORT = '\n;globalThis.__S = { lrShortenTitle, lrTitleMissing, lrTitleFix };';
const SRC = require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'app', 'listing', 'listing-rules.js'), 'utf8');
const C = load({ src: SRC + EXPORT, ws: true, sp: true, fa: true, lh: true, ctx: { imOnly() {}, leOnly() {}, leShow() {}, leListEnsure() {}, imListRender() {} } });
Object.assign(C, globalThis.__S);
const short = (t, o) => C.lrShortenTitle(t, Object.assign({ max: 75, keep: [] }, o || {}));
const SHAPE = /\b(Rectangle|Square|Round|Oval)\b/;
// a tablecloth of ours (its own family), its facts in the catalogue
const NOW = Date.now();
const row = (sku, title, color, size) => {
  C.setCat('SP', { [sku]: { subcat: 'Rectangle Tablecloth', color, size } });
  const r = { brand: 'SP', parent: 'PSHAPE-' + sku, sku, asin: 'B0' + sku, title, shownTitle: title, qty: 5, price: 40, status: 'Active', channel: 'AFN', aplus: true, aplusAt: NOW, checked: NOW,
    content: { titleLen: title.length, images: 8, bullets: 5, descLen: 300, title } };
  C.HEALTH.SP.rows.push(r);
  C.reset();
  return r;
};

console.log('== a 77-character title with low-value words: they go, the shape stays ==');
{
  const t = 'Ridhi Navy Blue Hand Block Print Rectangle Tablecloth 120x80 Inch Indian Gift';
  ok('the title is 77 characters', t.length === 77, t.length);
  const s = short(t, { keep: ['Navy Blue', 'Ridhi'] });
  ok('"Gift" goes (the last low-value word first) → 72, fits; "Rectangle" kept', s.fits && s.after === 'Ridhi Navy Blue Hand Block Print Rectangle Tablecloth 120x80 Inch Indian' && SHAPE.test(s.after), JSON.stringify(s));
  const v = short('Ridhi Navy Blue Hand Block Print Square Tablecloth 54x54 Inch Vintage Decorative Gift Indian', { keep: ['Navy Blue', 'Ridhi'] });
  ok('vintage fillers, decorative, gift, Indian: they go before anything else; "Square" kept', v.fits && SHAPE.test(v.after) && /^Ridhi Navy Blue Hand Block Print Square Tablecloth 54x54 Inch/.test(v.after) && !/Indian/.test(v.after), JSON.stringify(v));
  const r = short('Ridhi Navy Blue Hand Block Print Rectangle Tablecloth 120x80 Inch Tablecloth', { max: 70, keep: ['Navy Blue', 'Ridhi'] });
  ok('a word said a second time: its second time goes ("… Inch Tablecloth" → "… Inch"), the shape kept', r.fits && r.after === 'Ridhi Navy Blue Hand Block Print Rectangle Tablecloth 120x80 Inch', JSON.stringify(r));
}

console.log('== a 77-character title with only important words: HELD, never shortened by dropping the shape ==');
{
  const t = 'Ridhi Dusty Rose Terracotta Hand Block Print Rectangle Tablecloth 120x80 Inch';
  ok('the title is 77 characters (brand · colour · print · shape · product · size)', t.length === 77, t.length);
  const s = short(t, { keep: ['Dusty Rose Terracotta', 'Ridhi'] });
  ok('lrShortenTitle: nothing it may take — still 77, "Rectangle" still there (never dropped to fit)', !s.fits && s.after === t && /Rectangle/.test(s.after), JSON.stringify(s));
  const r = row('TSHP1', t, 'Dusty Rose Terracotta', '120x80');
  const f = C.lrTitleFix(r, C.hCtx());
  ok('lrTitleFix (Fix all titles, Listing Errors, the Optimiser…): HELD — "Only important words left — edit by hand (77 characters, over 75)", no suggestion', f.held === 'Only important words left — edit by hand (77 characters, over 75)' && f.after === t && !f.fixes.length, JSON.stringify([f.held, f.after, f.fixes]));
  ok('…never "Can\'t fit: needs a manual title" any more', !/Can't fit/.test(f.held || ''));
  const plan = C.ttBuild ? C.ttBuild('SP', r, C.hCtx(), { va: { color: 'Dusty Rose Terracotta', size: '120x80', material: 'Cotton', item_shape: 'Rectangle' }, pt: 'TABLECLOTH' }) : null;
  if (plan) ok('Fix all titles shows it held with that reason (never sendable)', /^Only important words left — edit by hand/.test(plan.why || '') && plan.after === t, JSON.stringify([plan.why, plan.after]));
}

console.log('== the safety check: a suggestion without the shape is blocked ==');
{
  const was = 'Ridhi Navy Blue Hand Block Print Rectangle Tablecloth 120x80 Inch Indian Gift';
  ok('lrTitleMissing: dropping "Rectangle" → "rectangle" is missing (the shape is protected now)', C.lrTitleMissing(was, 'Ridhi Navy Blue Hand Block Print Tablecloth 120x80 Inch Indian Gift', {}).includes('rectangle'));
  ok('…dropping only "Indian Gift" (low-value) is fine', !C.lrTitleMissing(was, 'Ridhi Navy Blue Hand Block Print Rectangle Tablecloth 120x80 Inch', {}).length);
  // a title with low-value words AND the shape over 75: the low-value words go, the shape stays, then it fits
  const t2 = 'Ridhi Navy Blue Hand Block Print Rectangle Tablecloth 120x80 Inch Decorative Gift';
  const r2 = row('TSHP2', t2, 'Navy Blue', '120x80');
  const f2 = C.lrTitleFix(r2, C.hCtx());
  ok('lrTitleFix on a 81-character title: "Decorative Gift" go → fits, "Rectangle" kept, sendable', !f2.held && /Rectangle Tablecloth 120x80 Inch$/.test(f2.after) && f2.after.length <= 75 && f2.fixes.some(x => /^Shortened to \d+ characters$/.test(x)), JSON.stringify([f2.held, f2.after, f2.fixes]));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
