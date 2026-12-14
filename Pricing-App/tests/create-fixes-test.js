/* Create Listing — 3 small fixes (1 Dec 2026).
 *  1 Next disabled always says WHY, under it and on hover, each reason with the button that fixes it (the case: brand Ridhi, only CPC's
 *    TABLECLOTH template saved — step 2 said "✓ In the listing" and Next stayed grey with no word).
 *  2 Rules-mode text (no AI): a description of 200+ characters from the facts we have, nothing invented; the pattern name in title case
 *    ("MariGold" → "Marigold"); search words without care-label / filler words or title words, use / occasion / style words first, our brand
 *    at most once, no other brand, within the byte limit.
 *   node tests/create-fixes-test.js */
const { tablecloth2 } = require('./tablecloth2-fixture.js');
const { setup } = require('./stock-import-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };
const file = (name, b) => ({ name, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) });
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const draw = C => { C.clDraw(); return C.el('clPane').innerHTML; };
const COMPS = [
  { asin: 'B0COMP0001', brand: 'Maison d Hermine', title: 'Maison d Hermine Round Tablecloth 100% Cotton 90 Inch Machine Wash Dining Kitchen Party', bullets: ['100% cotton, machine wash cold, tumble dry low, do not bleach', 'Perfect for dining, kitchen, party and holiday'], desc: 'Machine wash cold. Do not bleach. Iron low.', attrs: {} },
  { asin: 'B0COMP0002', brand: 'Folkulture', title: 'Folkulture Round Tablecloth 90 Inch 100% Cotton Machine Wash Farmhouse Dining Table Cover', bullets: ['Machine wash, tumble dry low, iron low, do not bleach', 'Farmhouse dining kitchen party table cover'], desc: 'Wash cold, dry low.', attrs: {} },
  { asin: 'B0COMP0003', brand: 'Encasa', title: 'Encasa Cotton Round Table Cloth 90 Machine Wash Kitchen Dining Party Wrinkle Resistant', bullets: ['100% cotton machine wash, do not bleach, dry low', 'dining kitchen party'], desc: 'Machine washable.', attrs: {} },
];

(async () => {
  console.log('== 1. Next disabled says why ==');
  {
    // only CPC's TABLECLOTH template saved (its Brand list: CPC COTTON PRINT CLUB, THE WHIMSICAL CORNER)
    const C = await setup({ tab: 'new', tpl: false });
    await C.ffTemplateUpload(file('TABLECLOTH_2.xlsm', new Uint8Array(tablecloth2())));
    C.getCL().step = 2;
    let h = draw(C);
    ok('nothing typed: under Next, "Next needs:" — Choose the brand · Add at least one size · Add at least one colour · Pick a title — prepare the text first', /data-cw-why><b>Next needs:<\/b>/.test(h) && /Choose the brand/.test(strip(h)) && /Add at least one size/.test(strip(h)) && /Add at least one colour/.test(strip(h)) && /Pick a title — prepare the text first/.test(strip(h)));
    ok('…each with its button: Brand / Sizes / Colours (to the box) and "Prepare the text"', /data-cw="focus" data-cw-f="brandName">Brand<\/button>/.test(h) && /data-cw="focus" data-cw-f="sizes">Sizes<\/button>/.test(h) && /data-cw="focus" data-cw-f="colours">Colours<\/button>/.test(h) && /data-cn="gen">Prepare the text<\/button>/.test(h));
    Object.assign(C.cwWb(), { method: 'block', brandName: 'Ridhi', product: 'Tablecloth', material: '100% Cotton', colours: 'Autumn Vine', sizes: '90 Round', price: '39.99' });
    C.cwSync(); await C.cnGenerate(); await C.cnUse();
    h = draw(C);
    ok('THE CASE: Ridhi, the text in the listing ("✓ In the listing — Next for the rows"), only CPC\'s template saved → Next disabled', /✓ In the listing — Next for the rows/.test(h) && /data-cw="next"[^>]*disabled/.test(h));
    ok('…and now says why: "No TABLECLOTH template for Ridhi — upload Ridhi\'s in Step 1 (the saved one is CPC\'s)" with a "← Step 1" button', /No TABLECLOTH template for Ridhi — upload Ridhi's in Step 1 \(the saved one is CPC's\)/.test(strip(h)) && /data-cw-why>[\s\S]*data-cw="go" data-cw-n="1">← Step 1<\/button>/.test(h), strip(h.slice(h.indexOf('data-cw-why'))).slice(0, 300));
    ok('…the same words when Next is hovered (its title, and its wrapper\'s — a disabled button may show none)', /title="Next needs: No TABLECLOTH template for Ridhi — upload Ridhi&#39;s in Step 1|title="Next needs: No TABLECLOTH template for Ridhi — upload Ridhi's in Step 1/.test(h) && /class="cw-next-wrap" title="No TABLECLOTH template for Ridhi/.test(h), (h.match(/data-cw="next"[^>]*title="[^"]*"/) || [])[0]);
    ok('…no other reason (the brand, sizes, colours and text are there)', !/Add at least one size|Choose the brand|Pick a title/.test(strip(h)));
    await C.cwClick({ dataset: { cw: 'go', cwN: '1' }, disabled: false });
    h = draw(C);
    ok('the button goes to Step 1, which says the same: "Download TABLECLOTH from Ridhi\'s Seller Central"', C.getCL().step === 1 && /data-cw-miss>Download <b>TABLECLOTH<\/b> from <b>Ridhi<\/b>'s Seller Central/.test(h));
    await C.ffTemplateUpload(file('TABLECLOTH_2.xlsm', new Uint8Array(tablecloth2({ brands: ['Ridhi'] }))));
    C.getCL().step = 2;
    h = draw(C);
    ok('Ridhi\'s template uploaded: Next works, no reason shown', !/data-cw="next"[^>]*disabled/.test(h) && !/data-cw-why/.test(h));
  }

  console.log('== 2. rules-mode text (no AI) ==');
  const C = await setup({ tab: 'new' });
  Object.assign(C.cwWb(), { method: 'block', brandName: 'Ridhi', product: 'Tablecloth', material: '100% Cotton', colours: 'Autumn Vine', sizes: '90 Round', price: '39.99', design: 'MariGold' });
  C.cwSync();
  C.cnS().comps = JSON.parse(JSON.stringify(COMPS));
  await C.cnGenerate();
  const g = C.cnS().gen, d = g.desc.text, kw = g.kw.text, title = g.titles[0].text;
  ok('a. the description reaches 200+ characters (it was 102)', d.length >= 200, d.length + ': ' + d);
  ok('…from the facts we have: colour, pattern, print, size and shape, material, the category\'s use, a brand line', /This Autumn Vine tablecloth in the Marigold floral pattern/.test(d) && /It measures 90 inches \(round\)/.test(d) && /Made from 100% cotton/.test(d) && /carve the pattern into wooden blocks/.test(d) && /family dinners, holiday feasts/.test(d) && /From Ridhi/.test(d), d);
  ok('…nothing invented: no care (none known — the competitors\' "machine wash" is theirs), no other material, no other brand', !/wash|bleach|tumble|iron|polyester|linen|Maison|Folkulture|Encasa/i.test(d), d);
  const C2 = await setup({ tab: 'new' });
  Object.assign(C2.cwWb(), { method: 'block', brandName: 'Ridhi', product: 'Tablecloth', colours: 'Autumn Vine', sizes: '90 Round', price: '39.99' });
  C2.cwSync(); await C2.cnGenerate();
  const d2 = C2.cnS().gen.desc.text;
  ok('…with fewer facts (no material, no pattern) still 200+ and still nothing invented (no "made of", no pattern)', d2.length >= 200 && !/made (of|from)|in the \w+ (\w+ )?pattern/i.test(d2), d2.length + ': ' + d2);
  ok('b. the pattern in title case: "MariGold" → "Marigold" (description and bullet), never "MariGold"', /Marigold floral pattern/.test(d) && g.bullets.some(b => /The Marigold floral pattern/.test(b.text)) && !/MariGold/.test(JSON.stringify(g)));
  const words = kw.split(/\s+/);
  ok('c. search words: no care-label / filler word (bleach, care, dry, low, machine, wash, iron, 100%, a number alone)', !words.some(w => /^(bleach|care|dry|low|machine|wash|washable|iron|tumble|100%|\d+)$/i.test(w)), kw);
  ok('…no word the title already has (ridhi, autumn, vine, hand, block, print, round, tablecloth, 90, inch)', !words.some(w => /^(ridhi|autumn|vine|hand|block|print|round|tablecloth|90|inch)$/i.test(w)), kw);
  ok('…synonyms and buyer phrases first (no PPC / scout words here), then occasion / style words (table cover, dining, kitchen, party, farmhouse)', /^table cover/.test(kw) && ['dining', 'kitchen', 'party', 'farmhouse'].every(w => new RegExp(`\\b${w}\\b`).test(kw)), kw);
  ok('…no other brand (Maison d Hermine, Folkulture, Encasa); our brand at most once; within Amazon\'s byte limit', !/maison|hermine|folkulture|encasa/i.test(kw) && (kw.match(/\bridhi\b/gi) || []).length <= 1 && Buffer.byteLength(kw) <= 249, `${Buffer.byteLength(kw)} bytes: ${kw}`);
  ok('…the pattern is a search word (Marigold is not in the title)', /\bmarigold\b/.test(kw), kw);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(1); });
