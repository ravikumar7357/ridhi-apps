/* Create Listing — THE MODEL = THE "COPY FROM THIS SKU" LISTING (13 Dec 2026): every category, every child and the parent, both brands,
 * Existing AND New listing (the Reference ASIN acts as the Copy-from SKU). src/app/listing/sku-pattern.js skp*, text-model.js tm*,
 * create-listing.js clPrepare / clAiWrite (ditto), create-new.js cnDitto, flat-file.js ffSkuNew / ffSkuKey / ffParentOffer.
 *   1 THE SKU, built from the Copy-from SKU + the dash rule: CPCRU-078-60120 → CPCRU305-6090 (3 colours × 2 sizes); RTC-148-6090 →
 *     RTC101-6060; a round size like the family's (RTC305-6R); R-TBG-508 → R-TBG-509 (used numbers skipped); the line above the SKUs
 *     ("Built like …"); the existing parent used; a new family's parent CPCRUMARIGOLD-P offered (one click, never filled by itself);
 *     RTC-148-6090 = RTC148-6090 for clashes (both brands); a typed SKU / Starting SKU / prefix wins, the dash rule offered in one click.
 *   2 THE TEXT = a ditto of the Copy-from SKU: its title word for word with only our colour, size and design (≤ 74); the parent's title
 *     without colour / size; Item Highlights the same for every row with only our values; exactly 5 bullets in its headings (7 → its
 *     first 5; 3 → its 3 + 2 by our rules in its style, listed); description and search terms copied; a sentence that fails a check is
 *     shown with a fix, never rewritten; the better sibling only offered.
 *   3 EVERY CATEGORY: tablecloth, rug, cushion, tote bag, basket. 4 NEW LISTING with a Reference ASIN: "Prepare from …", ✨ apart.
 *   Nothing is sent to Amazon: only reads (?cache=, ?lfix=get, ?lfix=schema); no POST.
 *   node tests/create-copyfrom-test.js */
const { setup } = require('./stock-import-test.js');
const { tablecloth2 } = require('./tablecloth2-fixture.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 1200) : '')); } };
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/\s+/g, ' ').trim();
const wait = ms => new Promise(r => setTimeout(r, ms));
const file = (name, b) => ({ name, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) });
const MK = '[marketplace_id=ATVPDKIKX0DER]', ITK = `item_type_keyword${MK}#1.value`;
const tplOf = (pt, itk, brands) => new Uint8Array(tablecloth2({ pt, brands: brands || ['Ridhi'], valid: { [ITK]: [itk] } }));
const ITKS = { RUG: 'Home & Kitchen > Home Décor Products > Area Rugs (area-rugs)', DECORATIVE_PILLOW_COVER: 'Home & Kitchen > Bedding > Decorative Pillows, Inserts & Covers > Throw Pillow Covers (throw-pillow-covers)',
  TOTE_BAG: 'Clothing, Shoes & Jewelry > Women > Handbags & Wallets > Totes (tote-bags)', STORAGE_BASKET: 'Home & Kitchen > Storage & Organization > Baskets (storage-baskets)' };

/* ----- a model's text: 300–450 character bullets under its headings, a long description, Item Highlights with its size ----- */
const MORE = ['Every piece is checked by hand before it is folded and packed for you.', 'The colours stay rich wash after wash when it is cared for as the label says.',
  'It suits a farmhouse home, a city flat and a country cottage alike.', 'Small differences between pieces are part of the handmade look and feel.',
  'It arrives folded in a simple paper wrap that is easy to recycle.', 'Use it every day or dress up a room for guests in minutes.'];
const fill = (t, i) => { for (const s of MORE.slice(i % MORE.length).concat(MORE.slice(0, i % MORE.length))) { if (t.length >= 320) break; t += ' ' + s; } return t; };
// o: { brand, colour, size, word (product word), design, heads, first (each bullet's first sentence, by index), shape, title, hl, d, kw }
function modelOf(o) {
  const bl = o.heads.map((h, i) => fill(`${h} ${o.first(i)}`, i));
  const d = o.d || [`This ${o.colour.toLowerCase()} ${o.word.toLowerCase()} is made by hand in India.`, ...MORE, ...MORE.map(s => s.replace(/\.$/, ' as well.'))].join(' ');
  return { t: o.title, bl, d, hl: [o.hl], kw: o.kw || 'artisan home decor housewarming farmhouse boho rustic everyday party natural cotton handmade printed floral modern classic soft durable gift' };
}
const TC_HEADS = ['SIZE & FIT:', 'MATERIAL:', 'HAND BLOCK PRINTED:', 'EASY CARE:', 'GIFT READY:', 'MADE IN INDIA:', 'OUR PROMISE:'];
const tcFirst = (colour, size) => i => [`${size} Inch Rectangle tablecloth that fits well and drapes neatly over every edge of the table.`, 'Made from 100% cotton that is soft, thick and breathable for daily use.',
  'Printed with carved wooden blocks by artisans, one colour at a time, in our own workshop.', 'Machine wash cold with like colours and tumble dry low; iron warm when needed.',
  `Folded and ready to give in ${colour}, a thoughtful present for family and friends.`, 'Cut, printed and stitched in Jaipur by our own team of makers.', 'We answer every message within a day and stand behind each piece.'][i];
// the CPC family: CPCRU-078-60120 (the Copy-from, 7 bullets) under CPCRULOTUS-P, design "Lotus"
const tcTitle = (colour, size, design) => `CPC ${colour} ${design || 'Lotus'} Hand Block Print Rectangle Tablecloth ${size} Inch`;
const tcHl = size => `Soft Natural Fabric, Artisan Made Piece, ${size}, Machine Washable, Rich Even Colour, Easy Care`;
const tcKid = (colour, size, x) => Object.assign({ psku: 'CPCRULOTUS-P', theme: 'COLOR/SIZE', as: 'BUYABLE,DISCOVERABLE', fba: 5, pt: 'TABLECLOTH',
  va: { color: colour, size, item_shape: 'Rectangle', material: 'Cotton', pattern_name: 'Lotus' } },
  modelOf({ colour, size, word: 'Tablecloth', heads: TC_HEADS, first: tcFirst(colour, size), title: tcTitle(colour, size), hl: tcHl(size) }), x || {});
const CPC_ITEMS = {
  'CPCRULOTUS-P': { lvl: 'parent', theme: 'COLOR/SIZE', pt: 'TABLECLOTH', t: 'CPC Lotus Hand Block Print Rectangle Tablecloth', bl: [] },
  'CPCRU-078-60120': tcKid('Rust Orange', '60x120'),
  'CPCRU-078-6090': tcKid('Rust Orange', '60x90'),
  'CPCRU-079-60120': tcKid('Olive', '60x120'),
  // the other brand's SKUs for the clash checks: RTC-305-6060 (old form) = RTC305-6060
  'RTC-305-6060': { asin: 'B0CPCCLASH2', pt: 'TABLECLOTH', t: 'CPC Clash Tablecloth 60x60' },
};
// the Ridhi family: RTC-148-6090 (the Copy-from) under RTC-148-P, with a 90 Round child written 6R
const rtcKid = (colour, size, shape, x) => Object.assign({ psku: 'RTC-148-P', theme: 'COLOR/SIZE', as: 'BUYABLE,DISCOVERABLE', fba: 5, pt: 'TABLECLOTH',
  va: { color: colour, size: shape === 'Round' ? `${size} Inch Round` : size, item_shape: shape, material: 'Cotton' } },
  modelOf({ colour, size, word: 'Tablecloth', heads: TC_HEADS.slice(0, 5), first: tcFirst(colour, size), title: `Ridhi ${colour} Hand Block Print ${shape} Tablecloth ${size} Inch`, hl: tcHl(size) }), x || {});
const SP_ITEMS = {
  'RTC-148-P': { lvl: 'parent', theme: 'COLOR/SIZE', pt: 'TABLECLOTH', t: 'Ridhi Hand Block Print Tablecloth', bl: [] },
  'RTC-148-6090': rtcKid('Marigold', '60x90', 'Rectangle'),
  'RTC-148-6060': rtcKid('Marigold', '60x60', 'Square'),
  'RTC-148-6R': rtcKid('Marigold', '90', 'Round'),
};

/* ----- the other categories: a Ridhi Copy-from SKU each, its own heading style ----- */
const CATS = [
  { pt: 'RUG', word: 'Area Rug', product: 'Rug', src: 'RRG-120-2436', P: 'RRG-120-P', size: '24x36', ours: '36x60', heads: ['Size -', 'Material -', 'Hand Woven -', 'Easy Care -', 'Gift Ready -'],
    first: (c, z) => i => [`${z} Inch rug that lies flat and fits a doorway, a hall or a bedside.`, 'Woven from thick cotton yarn that is soft under bare feet.', 'Woven by hand on a wooden loom by artisans in our village workshop.', 'Shake it out and spot clean, or machine wash cold on a gentle cycle.', `Rolled and ready to give in ${c}, a thoughtful present.`][i] },
  { pt: 'DECORATIVE_PILLOW_COVER', word: 'Throw Pillow Cover', product: 'Pillow Cover', src: 'RPC-210-1818', P: 'RPC-210-P', size: '18x18', ours: '20x20', heads: ['SIZE:', 'MATERIAL:', 'HAND BLOCK PRINTED:', 'EASY CARE:', 'GIFT READY:'],
    first: (c, z) => i => [`${z} Inch square cover that fits a standard insert snugly with neat corners.`, 'Made from 100% cotton canvas that is soft yet strong for daily use.', 'Printed with carved wooden blocks by artisans, one colour at a time.', 'Machine wash cold inside out; iron warm on the reverse side.', `Ready to give in ${c}, a thoughtful present for family and friends.`][i] },
  { pt: 'TOTE_BAG', word: 'Tote Bag', product: 'Tote Bag', src: 'R-TBG-508', P: 'R-TBG-P', size: '16x18', ours: '16x18', heads: ['ROOMY -', 'STRONG -', 'HAND BLOCK PRINTED -', 'EASY CARE -', 'GIFT READY -'],
    first: (c, z) => i => [`${z} Inch bag that holds a laptop, a bottle and the day's groceries.`, 'Thick cotton canvas with double stitched handles that carry real weight.', 'Printed with carved wooden blocks by artisans, one colour at a time.', 'Machine wash cold and dry in the shade; it softens with every wash.', `Ready to give in ${c}, a useful present for family and friends.`][i] },
  { pt: 'STORAGE_BASKET', word: 'Storage Basket', product: 'Storage Basket', src: 'RSB-500-157', P: 'RSB-500-P', size: '15.7 x 11.8 x 5.9', ours: '15.7 x 11.8 x 5.9', heads: ['SIZE:', 'MATERIAL:', 'STRONG HANDLES:', 'EASY CARE:', 'GIFT READY:'],
    first: (c, z) => i => [`Measures ${z} inches, a roomy size for shelves, closets and the nursery floor.`, 'Woven from thick cotton rope that is soft to the touch and holds its shape.', 'Two sewn handles make it easy to lift and carry from room to room.', 'Wipe it clean with a damp cloth and let it dry in the air.', `Ready to give in ${c}, a useful present for family and friends.`][i] },
];
const catKid = (C0, colour, size, sku, x) => Object.assign({ psku: C0.P, theme: 'COLOR/SIZE', as: 'BUYABLE,DISCOVERABLE', fba: 5, pt: C0.pt, va: { color: colour, size, material: 'Cotton' } },
  modelOf({ colour, size, word: C0.word, heads: C0.heads, first: C0.first(colour, size), title: `Ridhi ${colour} Hand Block Print ${C0.word} ${size} Inch`, hl: `Soft Natural Feel, Artisan Made Piece, ${size}, Easy Care, Rich Even Colour, Lasts for Years` }), x || {});
CATS.forEach(C0 => {
  SP_ITEMS[C0.P] = { lvl: 'parent', theme: 'COLOR/SIZE', pt: C0.pt, t: `Ridhi Hand Block Print ${C0.word}`, bl: [] };
  SP_ITEMS[C0.src] = catKid(C0, 'Rust Orange', C0.size);
});
// the tote bag family numbers its children: R-TBG-506 … 508; R-TBG-510 is already used (another listing) → 509, then 511
SP_ITEMS['R-TBG-506'] = catKid(CATS[2], 'Olive', '16x18'); SP_ITEMS['R-TBG-507'] = catKid(CATS[2], 'Navy', '16x18');
SP_ITEMS['R-TBG-510'] = { pt: 'TOTE_BAG', t: 'Ridhi Old Tote Bag', bl: [] };
// a rug whose Copy-from SKU has only 3 bullets
SP_ITEMS['RRG-130-2436'] = Object.assign(catKid(CATS[0], 'Teal', '24x36'), { psku: 'RRG-130-P' });
SP_ITEMS['RRG-130-2436'].bl = SP_ITEMS['RRG-130-2436'].bl.slice(0, 3);
SP_ITEMS['RRG-130-P'] = { lvl: 'parent', theme: 'COLOR/SIZE', pt: 'RUG', t: 'Ridhi Hand Woven Rug', bl: [] };

const ITEMS = { SP: SP_ITEMS, CPC: CPC_ITEMS };
const asked = [], posts = [];
const ba = async q => { asked.push(JSON.parse(JSON.stringify(q))); return {}; };
async function open(src, o) {
  o = o || {};
  const C = await setup({ tab: o.tab || 'clone', items: ITEMS, ba, post: async (...a) => { posts.push(a); return { ok: false }; } });
  if (o.pt && o.pt !== 'TABLECLOTH') await C.ffTemplateUpload(file(`${o.pt}.xlsm`, tplOf(o.pt, ITKS[o.pt], o.brands)));
  const CL = C.getCL();
  if (src) { CL.step = 2; CL.src = src; await C.clClone(src); await wait(20); }
  Object.assign(C.cwWb(), Object.assign({ material: '100% Cotton', price: '39.99', method: 'block', print: 'Hand Block Print' }, o.wb || {}));
  C.cwSync();
  Object.assign(C.ffS(), { exempt: true, fulfil: 'FBA' });
  C.getFF().memo.k = '';
  return { C, CL };
}
const kidsOf = C => (C.getFF().memo.k = '', C.getFF().cmemo.clear(), C.ffRows().filter(r => !r.parent && !r.imp));
const page = C => { C.clDraw(); return C.el('clPane').innerHTML; };
const step3 = C => { C.getCL().step = 3; return page(C); };
const heads = (C, bl) => (bl || []).map(b => (C.fyHead(b) || { raw: '' }).raw);
const swapOf = (s, pairs) => pairs.reduce((t, [a, b]) => t.split(a).join(b), String(s));
async function prepared(C) {
  await C.clPrepare();
  C.clAiUseAll();
  C.getCL().step = 3;
  return kidsOf(C);
}

(async () => {
  console.log('== 1 · CPC: CPCRU-078-60120 → CPCRU305-6090 … (3 colours × 2 sizes), under its parent CPCRULOTUS-P ==');
  {
    const { C, CL } = await open('CPCRU-078-60120', { wb: { brandName: 'CPC', product: 'Tablecloth', colours: 'Indigo Blue = 305\nSage Green = 306\nMustard = 307', sizes: '60x90\n60x120' } });
    ok('the Copy-from SKU\'s parent is used (the Parent SKU box): CPCRULOTUS-P — never a new one', CL.parentSku === 'CPCRULOTUS-P' && C.fpLive() && C.fpLive().sku === 'CPCRULOTUS-P', [CL.parentSku, C.fpParent && C.fpParent()]);
    const P = C.skpPattern();
    ok('prefix = the letters before the first number: "CPCRU"; built like it: CPCRU{colour code}-{size}', P && P.kind === 'cs' && C.skpPrefix() === 'CPCRU' && C.skpLabel(P) === 'CPCRU{colour code}-{size}', [P && P.kind, C.skpPrefix(), P && C.skpLabel(P)]);
    let kids = kidsOf(C);
    const want = ['CPCRU305-6090', 'CPCRU305-60120', 'CPCRU306-6090', 'CPCRU306-60120', 'CPCRU307-6090', 'CPCRU307-60120'];
    ok('the 6 SKUs: no "-" after the prefix, our colour code + "-" + the size written like 60120 → CPCRU305-6090 … CPCRU307-60120', JSON.stringify(kids.map(r => r.sku)) === JSON.stringify(want), kids.map(r => r.sku));
    ok('…every row under CPCRULOTUS-P, no parent row', !C.ffRows().some(r => r.parent) && kids.every(r => C.ffParentOf(C.ffRows()) === 'CPCRULOTUS-P'), C.ffParentOf(C.ffRows()));
    let h = step3(C);
    // (14 Dec 2026) the size part names the model's own size and its code (sku-size.js skzWhyHtml)
    ok('said above the SKUs: "Built like CPCRU-078-60120 — prefix CPCRU + our colour code + “-” + size · size written like CPCRU-078-60120 (60x120 → 60120) → CPCRU305-6090, … · the dash rule …"', /Built like CPCRU-078-60120 — prefix CPCRU \+ our colour code \+ “-” \+ size · size written like CPCRU-078-60120 \(60x120 → 60120\) → CPCRU305-6090, CPCRU305-60120 … CPCRU307-60120 · the dash rule: no “-” after the prefix/.test(strip(h)), (strip(h).match(/Built like[^]{0,300}/) || [''])[0]);
    // a typed SKU wins, the dash rule offered in one click
    const k0 = kids[0].key;
    C.ffSkuTyped(k0, 'CPCRU-305-6090');
    let r0 = kidsOf(C).find(r => r.key === k0);
    ok('a SKU typed the old way (CPCRU-305-6090) is kept (typed wins); "Use CPCRU305-6090?" offered', r0.sku === 'CPCRU-305-6090' && r0.newForm === 'CPCRU305-6090', r0);
    h = step3(C);
    ok('…its one-click button', /data-ff="usesku" data-ff-k="[^"]+" data-ff-v="CPCRU305-6090">Use CPCRU305-6090\?/.test(h));
    await C.ffClick({ dataset: { ff: 'usesku', ffK: k0, ffV: 'CPCRU305-6090' } });
    r0 = kidsOf(C).find(r => r.key === k0);
    ok('…one click → CPCRU305-6090', r0.sku === 'CPCRU305-6090', r0.sku);
    C.ffSkuTyped(k0, '');
    C.ffS().startSku = 'CPCRU-305-001'; C.getFF().memo.k = '';
    h = step3(C);
    ok('a Starting SKU typed the old way: its preview in the new form and "Use CPCRU305-001?"', /New SKUs: CPCRU305-001, CPCRU305-002 … CPCRU305-006/.test(strip(h)) && /data-ff="usesku" data-ff-k="start" data-ff-v="CPCRU305-001">Use CPCRU305-001\?/.test(h), (strip(h).match(/New SKUs[^)]*\)/) || [''])[0]);
    C.ffS().startSku = '';

    console.log('== 2 · the text: a ditto of CPCRU-078-60120 (7 bullets → its first 5) ==');
    Object.assign(CL, { colour: 'Indigo Blue', size: '60x90' });
    kids = await prepared(C);
    const M = C.lmGet('CPCRU-078-60120', 'CPC');
    ok('Prepare: title, bullets, description and search terms copied from the model ("by model")', ['title', 'bullets', 'desc', 'kw'].every(f => CL.ai[f] && CL.ai[f].by === 'model'), ['title', 'bullets', 'desc', 'kw'].map(f => CL.ai[f] && CL.ai[f].by));
    ok(`the title: "${M.t}" word for word, only our colour and size → "CPC Indigo Blue Lotus Hand Block Print Rectangle Tablecloth 60x90 Inch"`, CL.ai.title.text === 'CPC Indigo Blue Lotus Hand Block Print Rectangle Tablecloth 60x90 Inch', CL.ai.title.text);
    const rowT = kids.map(r => C.ffContent(r).title);
    ok('every child: the same title with its own colour and size, never over 74', kids.every((r, i) => rowT[i] === tcTitle(r.colour, r.size) && rowT[i].length <= 74), rowT);
    const b5 = CL.ai.bullets.text;
    ok('exactly 5 bullets: the model\'s first 5 headings, in its order (it has 7)', b5.length === 5 && heads(C, b5).join('|') === TC_HEADS.slice(0, 5).join('|'), heads(C, b5));
    ok('…each bullet = the model\'s text with only our values changed (60x120 → 60x90, Rust Orange → Indigo Blue)', b5.every((b, i) => b === swapOf(M.bl[i], [['60x120', '60x90'], ['Rust Orange', 'Indigo Blue']])), b5.map((b, i) => b === swapOf(M.bl[i], [['60x120', '60x90'], ['Rust Orange', 'Indigo Blue']]) ? 'same' : b));
    ok('…said: "the model has 7 bullets — its first 5 kept; left out: “MADE IN INDIA: …”, “OUR PROMISE: …”"', /^the model has 7 bullets — its first 5 kept; left out: “MADE IN INDIA: [^”]*”, “OUR PROMISE: [^”]*”$/.test(C.tmFiveText(CL.ai.bullets.five || {}) || ''), C.tmFiveText(CL.ai.bullets.five || {}));
    const hls = kids.map(r => C.ffContent(r).hl);
    ok('Item Highlights: the model\'s, the same for every row, only its size changed', kids.every((r, i) => hls[i] === tcHl(r.size)), hls);
    ok('description and search terms: the model\'s own (only our colour)', CL.ai.desc.text === swapOf(M.d, [['rust orange', 'indigo blue']]) && CL.ai.kw.text === M.kw, [CL.ai.desc.text.slice(0, 80), CL.ai.kw.text]);
    // the better sibling: only an offer
    ok('the model is the Copy-from SKU (follows our rules — no swap, no offer)', C.fyFamily().model.m.sku === 'CPCRU-078-60120' && !(C.tmWhyNow() || {}).offer, C.tmWhyNow());

    console.log('== 3 · a NEW family: its parent CPCRUMARIGOLD-P offered (one click), the design name ours ==');
    C.cwInput({ dataset: { cwIn: 'parentSku' }, value: '', tagName: 'INPUT' });
    Object.assign(C.cwWb(), { design: 'Marigold' }); C.cwSync();
    CL.step = 3;
    h = page(C);
    const par = C.ffRows().find(r => r.parent);
    ok('no parent typed: a parent row, its SKU box empty (never filled by itself) with "Use CPCRUMARIGOLD-P?"', par && !C.ffS().parentSku && /data-ff="usesku" data-ff-k="parent" data-ff-v="CPCRUMARIGOLD-P" data-ff-paroffer>Use CPCRUMARIGOLD-P\?/.test(h), [par && par.sku, C.ffS().parentSku, (h.match(/data-ff-paroffer[^<]*/) || [''])[0]]);
    await C.ffClick({ dataset: { ff: 'usesku', ffK: 'parent', ffV: 'CPCRUMARIGOLD-P' } });
    ok('…one click → the parent CPCRUMARIGOLD-P', (C.ffRows().find(r => r.parent) || {}).sku === 'CPCRUMARIGOLD-P' || C.ffS().parentSku === 'CPCRUMARIGOLD-P', [C.ffS().parentSku, (C.ffRows().find(r => r.parent) || {}).sku]);
    CL.step = 2;
    kids = await prepared(C);
    ok('Prepare again: our design name in the title ("Lotus" → "Marigold"), the rest word for word', CL.ai.title.text === 'CPC Indigo Blue Marigold Hand Block Print Rectangle Tablecloth 60x90 Inch', CL.ai.title.text);
    const t120 = C.ffContent(kids.find(r => r.colour === 'Indigo Blue' && r.size === '60x120')).title;
    ok(`…a row whose title would be 77 (Indigo Blue Marigold 60x120): cut to 74 or less, its colour, design and size kept — "${t120}"`, t120.length <= 74 && /Indigo Blue/.test(t120) && /Marigold/.test(t120) && /60x120/.test(t120), `${t120.length} ${t120}`);
    const pr = C.ffRows().find(r => r.parent), pc = C.ffContent(pr);
    ok('the parent\'s title: the model\'s title without colour and size — "CPC Marigold Hand Block Print Tablecloth"', pc.title === 'CPC Marigold Hand Block Print Tablecloth', pc.title);
    const c0 = C.ffContent(kids[0]);
    ok('the parent\'s bullets: the first child\'s (5, the same headings); its search terms the same', pc.bullets.length === 5 && heads(C, pc.bullets).join('|') === heads(C, c0.bullets).join('|') && pc.kw === c0.kw, [heads(C, pc.bullets), pc.kw === c0.kw]);
    ok('…the parent names no single colour or size', !/Indigo Blue|Sage Green|Mustard|60x90|60x120/.test([pc.title].concat(pc.bullets).join(' ').replace(/Available in [^.]*\./g, '').replace(/Choose from [^.]*\./g, '')), pc.bullets);
  }

  console.log('== 4 · Ridhi: RTC-148-6090 → RTC101-6060, a round size like the family\'s (RTC305-6R), clashes (both brands) ==');
  {
    const { C, CL } = await open('RTC-148-6090', { wb: { brandName: 'Ridhi', product: 'Tablecloth', colours: 'Ivory = 101\nRust = 305', sizes: '60x60\n90 Round' } });
    const kids = kidsOf(C);
    ok('RTC101-6060, RTC101-6R, RTC305-6060, RTC305-6R (prefix RTC, no dash after it, 90 Round written 6R like the family)', JSON.stringify(kids.map(r => r.sku)) === JSON.stringify(['RTC101-6060', 'RTC101-6R', 'RTC305-6060', 'RTC305-6R']), kids.map(r => r.sku));
    ok('RTC-148-6090 = RTC148-6090 for clashes: the same SKU key, taken', C.ffSkuKey('RTC-148-6090') === C.ffSkuKey('RTC148-6090') && C.ffTaken('RTC148-6090'), [C.ffSkuKey('RTC-148-6090'), C.ffSkuKey('RTC148-6090')]);
    const cl = kids.find(r => r.sku === 'RTC305-6060');
    ok('RTC305-6060 = the CPC listing RTC-305-6060 (the other brand): taken', cl && cl.taken, cl);
    C.ffCheck();
    ok('…Check rows: "RTC305-6060 is already a listing of ours"', C.getFF().checked.errs.some(e => e.msg === 'RTC305-6060 is already a listing of ours'), C.getFF().checked.errs.filter(e => e.col === 'SKU').map(e => e.msg));
    ok('existing SKUs are never renamed: the family\'s RTC-148-6090 / RTC-148-6R are not rows and keep their SKUs', !kids.some(r => /^RTC-148-/.test(r.sku)) && C.lmGet('RTC-148-6090', 'SP') && C.lmGet('RTC-148-6R', 'SP'));
    Object.assign(CL, { colour: 'Ivory', size: '60x60' });
    const k2 = await prepared(C);
    ok('the title ditto for a Ridhi SKU: "Ridhi Ivory Hand Block Print Square Tablecloth 60x60 Inch" (its shape too)', CL.ai.title.text === 'Ridhi Ivory Hand Block Print Square Tablecloth 60x60 Inch', CL.ai.title.text);
    const r6 = k2.find(r => r.sku === 'RTC305-6R'), t6 = C.ffContent(r6).title;
    ok(`…the round row: "${t6}"`, /^Ridhi Rust Hand Block Print Round Tablecloth 90 Inch/.test(t6), t6);
  }

  console.log('== 5 · a running number: R-TBG-508 → R-TBG-509 (R-TBG-510 used → R-TBG-511); a typed prefix wins ==');
  {
    const { C } = await open('R-TBG-508', { pt: 'TOTE_BAG', wb: { brandName: 'Ridhi', product: 'Tote Bag', colours: 'Sage = 566\nCoral = 567', sizes: '16x18' } });
    const P = C.skpPattern();
    ok('the family numbers its children: R-TBG-###, last R-TBG-508', P && P.kind === 'run' && C.skpLabel(P) === 'R-TBG-###' && P.lastSku === 'R-TBG-508', P);
    let kids = kidsOf(C);
    ok('new: R-TBG-509, R-TBG-511 (R-TBG-510 is already used)', JSON.stringify(kids.map(r => r.sku)) === JSON.stringify(['R-TBG-509', 'R-TBG-511']), kids.map(r => r.sku));
    ok('…said: "Built like R-TBG-508 — a running number in the family\'s form"', /Built like R-TBG-508 — a running number in the family's form/.test(strip(step3(C))), (strip(step3(C)).match(/Built like[^]{0,200}/) || [''])[0]);
    C.ffS().prefix = 'RTB'; C.getFF().memo.k = '';
    kids = kidsOf(C);
    ok('a prefix typed (RTB): our rule wins — RTB566-1618, RTB567-1618', JSON.stringify(kids.map(r => r.sku)) === JSON.stringify(['RTB566-1618', 'RTB567-1618']), kids.map(r => r.sku));
    ok('…said: "the prefix you typed wins"', /the prefix you typed wins/.test(strip(step3(C))), (strip(step3(C)).match(/Built like[^]{0,300}/) || [''])[0]);
  }

  console.log('== 6 · every category: the ditto (tablecloth above; rug, cushion, tote bag, basket) ==');
  for (const C0 of CATS) {
    const ours = C0.ours, col = 'Indigo Blue';
    const { C, CL } = await open(C0.src, { pt: C0.pt, wb: { brandName: 'Ridhi', product: C0.product, colours: `${col} = 601`, sizes: ours } });
    Object.assign(CL, { colour: col, size: ours.replace(/\s/g, '') });
    const kids = await prepared(C);
    const M = C.lmGet(C0.src, 'SP'), c = kids[0] && C.ffContent(kids[0]);
    const zM = C0.size, swap = s => swapOf(s, [[zM, ours], ['Rust Orange', col]]);
    ok(`${C0.pt}: the title = the model's with only our colour and size ("${c && c.title}")`, c && c.title === swap(M.t) && c.title.length <= 74, [c && c.title, swap(M.t)]);
    ok(`${C0.pt}: exactly 5 bullets, the model's headings in its order`, c && c.bullets.length === 5 && heads(C, c.bullets).join('|') === C0.heads.join('|'), c && heads(C, c.bullets));
    ok(`${C0.pt}: each bullet = the model's with only our values`, c && c.bullets.every((b, i) => b === swap(M.bl[i])), c && c.bullets.map((b, i) => (b === swap(M.bl[i]) ? 'same' : b + ' ≠ ' + swap(M.bl[i]))));
    ok(`${C0.pt}: Item Highlights = the model's with only our size`, c && c.hl === swap(M.hl[0]), [c && c.hl, swap(M.hl[0])]);
    ok(`${C0.pt}: search terms = the model's`, c && c.kw === M.kw, c && c.kw);
  }

  console.log('== 7 · a model with 3 bullets → 5: its 3 + 2 written by our rules in its style, listed ==');
  {
    const { C, CL } = await open('RRG-130-2436', { pt: 'RUG', wb: { brandName: 'Ridhi', product: 'Rug', colours: 'Indigo Blue = 602', sizes: '24x36' } });
    Object.assign(CL, { colour: 'Indigo Blue', size: '24x36' });
    await prepared(C);
    const b = CL.ai.bullets.text, M = C.lmGet('RRG-130-2436', 'SP'), five = CL.ai.bullets.five || {};
    ok('5 bullets: the model\'s 3 first, word for word (only our colour)', b.length === 5 && b.slice(0, 3).every((x, i) => x === swapOf(M.bl[i], [['Teal', 'Indigo Blue']])), b.map(x => x.slice(0, 60)));
    ok('…bullets 4 and 5 written by our rules in its heading style ("Xxx -"), headings it does not have', /^[A-Z][A-Za-z &]+ - /.test(b[3]) && /^[A-Z][A-Za-z &]+ - /.test(b[4]) && !CATS[0].heads.slice(0, 3).includes(heads(C, [b[3]])[0]) && heads(C, [b[3]])[0] !== heads(C, [b[4]])[0], [b[3].slice(0, 60), b[4].slice(0, 60)]);
    const ft = C.tmFiveText(five) || '';
    ok(`…said: "${ft}"`, /3/.test(ft) && /4/.test(ft) && /5/.test(ft), [ft, five]);
    C.getCL().step = 2;
    ok('…shown with the bullets (data-tm-five)', /data-tm-five/.test(page(C)) || /data-tm-five/.test(C.el('clPane').innerHTML), (strip(page(C)).match(/our rules[^]{0,120}/) || [''])[0]);
  }

  console.log('== 8 · a sentence that fails a check: shown with a fix, never rewritten; the better sibling only offered ==');
  {
    ITEMS.CPC['CPCRU-078-60120'].d = ITEMS.CPC['CPCRU-078-60120'].d + ' It is the best tablecloth you can buy.';
    const { C, CL } = await open('CPCRU-078-60120', { wb: { brandName: 'CPC', product: 'Tablecloth', colours: 'Indigo Blue = 305', sizes: '60x90' } });
    const w = C.tmWhyNow();
    ok('the Copy-from still the model; a sibling that follows every rule offered: "Use CPCRU-07… as the model?" (never swapped by itself)', C.fyFamily().model.m.sku === 'CPCRU-078-60120' && w && /^CPCRU-07/.test(w.offer || '') && w.offer !== 'CPCRU-078-60120', w);
    Object.assign(CL, { colour: 'Indigo Blue', size: '60x90' });
    const kids = await prepared(C);
    ok('the description keeps "the best tablecloth you can buy" (copied — never rewritten silently)', /the best tablecloth you can buy/.test(C.ffContent(kids[0]).desc), C.ffContent(kids[0]).desc.slice(-80));
    C.ffCheck();
    const bw = C.getFF().checked.warns.filter(x => /says "best"/.test(x.msg));
    ok('…Check rows: "Description: says "best" — a claim we never make" with [Take it out]', bw.length === kids.length && bw.every(x => x.act && x.act.drop && x.act.drop.f === 'desc'), C.getFF().checked.warns.map(x => x.sku + ': ' + x.msg));
    const a = bw[0].act.drop;
    C.ffClick({ dataset: { ff: 'drop', ffKeys: JSON.stringify(kids.map(r => r.key)), ffF: a.f, ffI: String(a.i), ffS: JSON.stringify(a.s) }, closest: () => null });
    ok('…one click: taken out of every row, the rest of the description kept', kidsOf(C).every(r => !/best/i.test(C.ffContent(r).desc) && C.ffContent(r).desc.length > 800), kidsOf(C).map(r => C.ffContent(r).desc.slice(-60)));
    ITEMS.CPC['CPCRU-078-60120'].d = ITEMS.CPC['CPCRU-078-60120'].d.replace(' It is the best tablecloth you can buy.', '');
  }

  console.log('== 9 · NEW listing: the Reference ASIN acts as the Copy-from SKU ==');
  {
    const { C, CL } = await open('', { tab: 'new', wb: { brandName: 'CPC', product: 'Tablecloth', colours: 'Indigo Blue = 305\nSage Green = 306', sizes: '60x90' } });
    await C.cpyRefUse('CPCRU-078-60120'); await wait(10);
    ok('the Reference ASIN is read: CPCRU-078-60120', CL.ref && CL.ref.sku === 'CPCRU-078-60120' && !CL.ref.err, CL.ref && { sku: CL.ref.sku, err: CL.ref.err });
    let kids = kidsOf(C);
    ok('SKUs built like the reference: CPCRU305-6090, CPCRU306-6090', JSON.stringify(kids.map(r => r.sku)) === JSON.stringify(['CPCRU305-6090', 'CPCRU306-6090']), kids.map(r => r.sku));
    CL.step = 2;
    let h = page(C);
    ok('step 2: "Prepare from CPCRU-078-60120" and its note (✨ Ask the AI is its own button when the AI is on)', /data-cn="gen" data-cn-ref="CPCRU-078-60120"[^>]*>Prepare from CPCRU-078-60120/.test(h) && /data-cn-refnote>The Reference ASIN is the model/.test(h), (h.match(/data-cn="gen"[^>]*>[^<]*/g) || []).concat(h.match(/data-cn="ai"[^>]*>[^<]*/g) || []));
    const before = asked.filter(q => q.ai).length;
    await C.cnClick({ dataset: { cn: 'gen' } });
    const G = C.cnS().gen;
    ok('Prepare: copied from the reference ("by model"), no AI asked', G && G.by === 'model' && G.from === 'CPCRU-078-60120' && asked.filter(q => q.ai).length === before, G && { by: G.by, from: G.from });
    ok('…its title with our colour and size: "CPC Indigo Blue Lotus Hand Block Print Rectangle Tablecloth 60x90 Inch"', G && G.titles[0].text === 'CPC Indigo Blue Lotus Hand Block Print Rectangle Tablecloth 60x90 Inch', G && G.titles);
    ok('…exactly 5 bullets, the reference\'s first 5 headings', G && G.bullets.length === 5 && heads(C, G.bullets.map(b => b.text)).join('|') === TC_HEADS.slice(0, 5).join('|'), G && heads(C, G.bullets.map(b => b.text)));
    ok('…Item Highlights: the reference\'s with our size', G && G.hl.text === tcHl('60x90'), G && G.hl);
    await C.cnUse();
    kids = kidsOf(C);
    ok('used: every row the ditto, its own colour', kids.every(r => C.ffContent(r).title === tcTitle(r.colour, '60x90')), kids.map(r => C.ffContent(r).title));
  }

  console.log('== nothing sent ==');
  ok('only reads: ?cache=, ?lfix=get, ?lfix=schema — no POST, nothing to Amazon', !posts.length && asked.every(q => q.cache || q.lfix === 'get' || q.lfix === 'schema' || q.ai), [posts.length, asked.filter(q => !(q.cache || q.lfix === 'get' || q.lfix === 'schema')).slice(0, 3)]);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(1); });
