/* Create Listing — the writing of a product that is not a table linen, as good as a tablecloth's (4 Dec 2026), listing-copy.js.
 * All rules of 05f8be22 (format per type) + cd40843e (the type's words) kept; only the writing improved:
 *   1 each bullet 300–450 characters: benefit → 2–3 concrete facts → who / where / when → a small reassurance, with the type's OWN uses and
 *     themes learned from our listings, the reference, PPC / scout and the competitors (a tote: groceries, the beach, the market, books,
 *     the gym, travel, work, errands, reusable instead of plastic, everyday carry) — never their wording, never another type's word;
 *   2 a heading whose topic has no known fact ("Sturdy Handles:" without handle attributes): step 2 offers the template's key facts as
 *     small optional fields (handle type / drop, closure, pockets, lining, capacity); still unknown → the heading stays (the style asks for
 *     it) with a sentence that claims nothing about it — never a material, stitching, strength or measurement made up;
 *   3 Item Highlights 100–125 characters with the type's own use / occasion / style words, never a title word.
 *   TABLECLOTH unchanged: its text is byte for byte the text of cd40843e (tests/fixtures/tablecloth-writing-golden.json).
 *   node tests/create-writing-test.js        (WRITING_SHOW=1 prints the tote bag) */
const fs = require('fs'), path = require('path');
const { setup } = require('./stock-import-test.js');
const { tablecloth2 } = require('./tablecloth2-fixture.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const file = (name, b) => ({ name, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) });
const SHOW = !!process.env.WRITING_SHOW;

/* ----- our tote bags (5) and the reference, each naming its uses its own way ----- */
const items = { SP: {}, CPC: {} };
const TOTE = ['Roomy Size:', 'Strong Handles:', 'Cotton Canvas:', 'Everyday Use:', 'Gift Ready:'];
['Indigo', 'Mustard', 'Sage', 'Rose', 'Teal'].forEach((c, i) => {
  items.SP[`RTB0${i + 1}`] = { pt: 'TOTE_BAG', t: `Ridhi Tote Bag - ${c} Hand Block Print Cotton 15x16 Inch`, psku: `RTB-P${i}`, va: { color: c, size: '15x16 Inch' }, hl: ['Reusable Shopping Bag for Groceries, Beach and Errands'],
    bl: TOTE.map(h => `${h} A roomy tote for the market, books and the gym; reusable and light.`), d: 'A roomy everyday tote, easy to carry, for groceries and the farmers market.\n\nHand block printed cotton.' };
});
const REF_HEADS = ['Spacious Size:', 'Sturdy Handles:', 'Hand Block Printed:', 'Soft Cotton:', 'Thoughtful Gift:'];
items.SP['RTB-REF'] = { asin: 'B0REFTOTE1', pt: 'TOTE_BAG', t: 'Ridhi Rust Orange Hand Block Print Cotton Tote Bag | 15x16 Inch', psku: 'RTB-REFP', va: { color: 'Rust Orange', size: '15x16 Inch' },
  bl: REF_HEADS.map(h => `${h} Great for work, travel and weekend errands.`), d: 'A tote for every day.\n\nHand block printed in Rust Orange.\n\nFrom Ridhi.', hl: ['Reusable Grocery Bag for Market, Beach and Errands'] };
// a competitor (New listing): its themes count, never its wording
const COMP = { asin: 'B0COMPTOT1', brand: 'Other', title: 'Canvas Tote Bag for Women with Inner Pocket', bullets: ['PERFECT FOR EVERY DAY - Perfect for travel, the gym, work and picnics, holds a 15 inch laptop with ease and space to spare.'], desc: '', attrs: {} };
const TOTE_USES = ['groceries', 'beach', 'market', 'books', 'gym', 'travel', 'work', 'errands'];
// what we never claim without a fact: stitching, strength, a material we were not given, a measurement other than the size
const INVENTED = /\b(?:stitch(?:ed|ing)?|reinforced|durable|heavy[\s-]?duty|strong|sturdy|holds up to|load|waterproof|water[\s-]?resistant|zip(?:per)?|magnetic|snap|lined|lining|pockets?|straps?|handles?|canvas|leather|jute|polyester|\d+\s*(?:lb|lbs|kg|pounds|liters?|l)\b)/i;
const body = b => b.replace(/^[^:]+:\s*/, '');
async function tote(o) {
  o = o || {};
  const C = await setup({ tab: 'new', items });
  await C.ffTemplateUpload(file('TOTE_BAG.xlsm', new Uint8Array(tablecloth2({ pt: 'TOTE_BAG', brands: ['Ridhi'] }))));
  Object.assign(C.cwWb(), { method: 'block', brandName: 'Ridhi', product: 'Tote Bag', material: '100% Cotton', colours: 'Indigo = 305', sizes: '15x16', price: '24.99', print: 'Hand Block Print' }); C.cwSync();
  C.cnS().comps = o.comps || [];
  C.getCL().step = 2;
  if (o.ref) await C.cpyRefUse('B0REFTOTE1');
  return C;
}
const gen = async C => { await C.cnGenerate({ ai: true }); const g = C.cnS().gen; return { g, title: g.titles[g.pick].text, bl: g.bullets.filter((b, i) => g.on[i]).map(b => b.text), hl: g.hl.text, desc: g.desc.text }; };

(async () => {
  console.log('== 1 · a tote bag with the reference (5 headings): rich bullets in its own words ==');
  {
    const C = await tote({ ref: true, comps: [COMP] });
    const x = await gen(C);
    if (SHOW) console.log(JSON.stringify({ title: x.title, bullets: x.bl, hl: x.hl, desc: x.desc }, null, 2));
    ok('5 bullets in the reference\'s headings (05f8be22 kept)', x.bl.length === 5 && C.fyHeadsOf(x.bl).join('|') === REF_HEADS.join('|'), C.fyHeadsOf(x.bl).join(' | '));
    ok('each 300–450 characters (a table linen\'s length)', x.bl.every(b => b.length >= 300 && b.length <= 450), x.bl.map(b => b.length).join(','));
    ok('each 3+ sentences (benefit, facts, who / where / when, reassurance)', x.bl.every(b => (body(b).match(/[.!?](?=\s|$)/g) || []).length >= 3), x.bl.map(b => (body(b).match(/[.!?](?=\s|$)/g) || []).length).join(','));
    const all = x.bl.join(' ').toLowerCase();
    const named = TOTE_USES.filter(u => new RegExp(`\\b${u}`).test(all));
    ok('the tote\'s own uses: 5+ of groceries, beach, market, books, gym, travel, work, errands (from our listings, the reference, the competitor)', named.length >= 5, named.join(', '));
    ok('…"reusable instead of plastic" and "everyday carry" (themes our tote bags use)', /single-use plastic/.test(all) && /everyday carry/.test(all), all.slice(0, 300));
    ok('the facts: the size as typed, the colour, the material, hand block printed — in the bullets', /15x16 inches/.test(all) && /indigo/.test(all) && /100% cotton/.test(all) && /hand block printed/.test(all));
    ok('no other type\'s word (Check rows: nothing)', !C.cpyVocProblems({ bullets: x.bl, desc: x.desc, hl: x.hl }, 'TOTE_BAG').length, JSON.stringify(C.cpyVocProblems({ bullets: x.bl, desc: x.desc, hl: x.hl }, 'TOTE_BAG')));
    ok('never a run of 8 words from the competitor, the reference or our tote bags', !C.cnCopied(x.bl, [COMP, { asin: 'ours', title: '', bullets: Object.values(items.SP).flatMap(m => m.bl), desc: Object.values(items.SP).map(m => m.d).join(' ') }]).length);
    ok('no invented claim — no stitching, strength, handles, straps, pockets, closure, lining, another material or a weight', x.bl.every(b => !INVENTED.test(body(b))), x.bl.map(body).find(b => INVENTED.test(b)));
    const sh = x.bl[1];
    ok('"Sturdy Handles:" (no handle fact): the heading kept, a sentence that claims nothing about handles, then the tote\'s uses', /^Sturdy Handles: Easy to pick up and take along, so it goes wherever the day takes you\./.test(sh) && sh.length >= 300, sh);
    ok('Item Highlights 100–125, no title word, the tote\'s own uses (Groceries, Beach, Errands, Market …)', x.hl.length >= 100 && x.hl.length <= 125 && !C.cpyHlRepeats(x.hl, x.g.titles.map(t => t.text).join(' ')).length
      && ['Groceries', 'Beach', 'Errands', 'Market'].filter(w => x.hl.includes(w)).length >= 3, `${x.hl} [${x.hl.length}]`);
    ok('the description: the tote\'s uses and "single-use plastic", no table words', /Use it for [^.]*(groceries|beach|errands)/i.test(x.desc) && /single-use plastic/.test(x.desc) && !/\btable|dining|meal/i.test(x.desc), x.desc);
  }

  console.log('== 2 · without a reference (our tote bags\' 5 headings) ==');
  {
    const C = await tote();
    const x = await gen(C);
    ok('5 bullets, each 300–450', x.bl.length === 5 && x.bl.every(b => b.length >= 300 && b.length <= 450), x.bl.map(b => b.length).join(','));
    ok('"Strong Handles:" (no handle fact) — nothing claimed about handles', /^Strong Handles: Easy to pick up and take along/.test(x.bl[1]) && !INVENTED.test(body(x.bl[1])), x.bl[1]);
    ok('Item Highlights 100–125', x.hl.length >= 100 && x.hl.length <= 125, `${x.hl} [${x.hl.length}]`);
  }

  console.log('== 3 · step 2: the template\'s key facts as small optional fields — typed, they are stated ==');
  {
    const C = await tote({ ref: true });
    const tpl = C.getFF().tpl.TOTE_BAG;
    // the real tote template's facts (this test template is the tablecloth one: three of its columns added)
    const add = (code, label, valid) => tpl.cols.push({ i: tpl.cols.length, name: `${code}[marketplace_id=ATVPDKIKX0DER]#1.value`, label, req: 'optional', valid });
    add('handle_type', 'Handle Type', null); add('closure_type', 'Closure Type', ['Magnetic Snap', 'Open Top', 'Zipper']); add('number_of_pockets', 'Number of Pockets', null);
    C.cpyHsChanged(false); C.clDraw();
    let h = strip(C.el('clPane').innerHTML);
    ok('step 2: "Tote Bag facts the bullets may state — optional, empty = never claimed": Handle Type, Closure Type, Number of Pockets', /Tote Bag facts the bullets may state optional — empty = never claimed/.test(h) && /Handle Type optional/.test(h) && /Closure Type optional/.test(h) && /Number of Pockets optional/.test(h), (h.match(/Tote Bag facts[^]{0,300}/) || [''])[0]);
    ok('…and which heading has no fact yet: "Sturdy Handles:" says nothing specific until one is typed', /"Sturdy Handles:" — no fact typed yet: the bullet keeps its heading and says nothing specific about it/.test(h));
    const n = code => tpl.cols.find(c => c.name.startsWith(code)).name;
    C.ffInput({ dataset: { ffFill: n('handle_type') }, value: 'Cotton Webbing', tagName: 'INPUT' });
    C.ffInput({ dataset: { ffFill: n('closure_type') }, value: 'Magnetic Snap', tagName: 'SELECT' });
    C.ffInput({ dataset: { ffFill: n('number_of_pockets') }, value: '2', tagName: 'INPUT' });
    ok('typed once for all rows (the file gets them too)', C.ffS().fills[n('closure_type')] === 'Magnetic Snap');
    const x = await gen(C);
    ok('"Sturdy Handles:" now states the typed facts: "Cotton Webbing handles…", "magnetic snap closure", "2 pockets"', /^Sturdy Handles: Cotton Webbing handles make it easy to carry\./.test(x.bl[1]) && /magnetic snap closure/.test(x.bl[1]) && /2 pockets keep/.test(x.bl[1]), x.bl[1]);
    ok('…still 300–450', x.bl[1].length >= 300 && x.bl[1].length <= 450, x.bl[1].length);
    C.clDraw();
    h = strip(C.el('clPane').innerHTML);
    ok('…the "no fact typed yet" note is gone', !/no fact typed yet/.test(h));
  }

  console.log('== 4 · TABLECLOTH unchanged (byte for byte cd40843e) ==');
  {
    const golden = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'tablecloth-writing-golden.json'), 'utf8'));
    const CPC_STYLE = ['PACKAGE INCLUDES -', 'UNIQUE DESIGN -', 'PREMIUM MATERIAL -', 'EASY CARE -', 'PERFECT GIFT -'];
    const its = { SP: {}, CPC: {} };
    for (let i = 1; i <= 7; i++) its.CPC[`CPCH0${i}`] = { t: `CPC Amalfi Blue Hand Block Print 100% Cotton Round Tablecloth ${80 + i * 2} Inch`, bl: CPC_STYLE.map(h => `${h} A soft cotton table linen with a hand block printed pattern, made for everyday dining and parties.`), psku: `CPCH-P${i}`, va: { color: 'Amalfi Blue', size: `${80 + i * 2} Inch Round` } };
    const C = await setup({ tab: 'new', items: its });
    Object.assign(C.cwWb(), { method: 'block', brandName: 'CPC', product: 'Tablecloth', material: '100% Cotton', colours: 'Amalfi Blue = 512', sizes: '90 Round', price: '54.99', print: 'Hand Block Print' });
    C.cwSync(); C.cnS().comps = [];
    await C.cnGenerate({ ai: true });
    const g = C.cnS().gen;
    const now = { titles: g.titles.map(t => t.text), bullets: g.bullets.filter((b, i) => g.on[i]).map(b => b.text), hl: g.hl.text, desc: g.desc.text, kw: g.kw.text };
    // (13 Dec 2026) exactly 5 bullets for every category, linens too: the same writing, its first 5 bullets
    const diff = (a, b) => Object.keys(b).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map(k => `${k}: ${Array.isArray(a[k]) && Array.isArray(b[k]) ? a[k].map((x, i) => { if (x === b[k][i]) return i + " same"; let j = 0; while (x[j] === (b[k][i] || "")[j]) j++; return i + " @" + j + ": " + x.slice(Math.max(0, j - 30), j + 120) + " ≠ " + String(b[k][i] || "").slice(Math.max(0, j - 30), j + 120); }).join(" ## ") : JSON.stringify(a[k]).slice(0, 300) + " ≠ " + JSON.stringify(b[k]).slice(0, 300)}`).join(' || ');
    ok('CPC tablecloth (New listing): title, 5 bullets, highlights, description, keywords — exactly as before (the golden: 5 bullets since 13 Dec 2026)', JSON.stringify(now) === JSON.stringify(golden.cpcNew), diff(now, golden.cpcNew));
    const D = await setup({ tab: 'clone', items: its });
    Object.assign(D.cwWb(), { method: 'block', brandName: 'Ridhi' }); D.cwSync();
    await D.clClone('RTC211-6090');
    Object.assign(D.cwWb(), { colours: 'Rose = 410', sizes: '60x60' }); D.cwSync();
    // (13 Dec 2026) a Copy-from SKU with text is copied (the ditto — create-copyfrom-test.js); OUR writing runs where the model has none:
    // the same writing as before: Prepare without the ditto
    await D.clAiWrite({ prep: true }); D.pmFixCl(); D.cqSelfFixCl();
    const a = D.getCL().ai;
    const cl = { title: a.title && a.title.text, bullets: a.bullets && a.bullets.text, hl: a.hl && a.hl.text, desc: a.desc && a.desc.text, kw: a.kw && a.kw.text };
    ok('Ridhi tablecloth (Existing listing, RTC211-6090 → Rose 60x60, our writing): exactly as before (5 bullets)', JSON.stringify(cl) === JSON.stringify(golden.ridhiClone), diff(cl, golden.ridhiClone));
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
