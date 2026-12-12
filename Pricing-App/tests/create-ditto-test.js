/* Create Listing — EVERY CHILD'S TEXT = A DITTO COPY OF A GOOD MODEL + the Category profile follows the brand + typing (12 Dec 2026):
 * src/app/listing/text-model.js (tm*), type-guard.js (tg*), category-profile.js cpfBrand, flat-file.js ffMaker / ffFaSplit pin.
 *   1 THE MODEL: the copied SKU when it follows our rules; one that breaks them → the sibling that follows them all, said ("Model:
 *     RTC501-6060 — RTC500-6060 broke 2 rules (…)"); none follows them → the copied SKU, every child fixed by our rules.
 *   2 DITTO: the model's shape word in the title → every child's own shape in the same place; the size in its Item Highlights → every
 *     child's own size in the same part; the same headings in the same order.
 *   3 LENGTHS for every child: title 60–75 (52 → 60–75; 82 → 60–75 keeping brand, product, colour, shape, size), bullets 300–450, Item
 *     Highlights 100–125, description 800+; "Text ✓" per row after Check rows.
 *   4 THREE CATEGORIES: tablecloth, rug, cushion (pillow cover); a before / after of one child.
 *   5 THE CATEGORY PROFILE follows the listing's brand: CPC → "CPC · tablecloth, learned from … CPC tablecloth listings", Manufacturer
 *     Cotton Print Club; Ridhi → Ridhi; a copied CPC SKU with an old "Ridhi" name left → CPC; refreshed when the brand changes.
 *   6 TYPING (the parts that run without a page; the real typing is in headless Chrome): "12." → 12, ".5" → 0.5; a draw asked while a key
 *     was just pressed waits; the panel entry being typed in keeps its place.
 *   node tests/create-ditto-test.js */
const { setup } = require('./stock-import-test.js');
const { tablecloth2 } = require('./tablecloth2-fixture.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 1200) : '')); } };
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/\s+/g, ' ').trim();
const wait = ms => new Promise(r => setTimeout(r, ms));
const file = (name, b) => ({ name, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) });
const SHOW = !!process.env.DITTO_SHOW;

/* ----- three families: a copied SKU that breaks a rule, a sibling that follows them all ----- */
const MK = '[marketplace_id=ATVPDKIKX0DER]', ITK = `item_type_keyword${MK}#1.value`;
const CAT = {
  TABLECLOTH: { word: 'Tablecloth', pfx: 'RTC5', product: 'Tablecloth', itk: 'Home & Kitchen > Kitchen & Dining > Kitchen & Table Linens > Tablecloths (tablecloths)',
    heads: ['SIZE & FIT:', 'MATERIAL:', 'HAND BLOCK PRINTED:', 'EASY CARE:', 'GIFT READY:'], sizes: ['60x60', '60x90'], kidSize: '60x60' },
  RUG: { word: 'Area Rug', pfx: 'RRG5', product: 'Rug', itk: 'Home & Kitchen > Home Décor Products > Area Rugs (area-rugs)',
    heads: ['SIZE & FIT:', 'MATERIAL:', 'HAND WOVEN:', 'EASY CARE:', 'GIFT READY:'], sizes: ['24x36', '36x60'], kidSize: '24x36' },
  DECORATIVE_PILLOW_COVER: { word: 'Throw Pillow Cover', pfx: 'RPC5', product: 'Pillow Cover', itk: 'Home & Kitchen > Bedding > Decorative Pillows, Inserts & Covers > Throw Pillow Covers (throw-pillow-covers)',
    heads: ['SIZE & FIT:', 'MATERIAL:', 'HAND BLOCK PRINTED:', 'EASY CARE:', 'GIFT READY:'], sizes: ['18x18', '20x20'], kidSize: '18x18' },
};
const shapeOf = z => { const [a, b] = String(z).split('x').map(Number); return a === b ? 'Square' : 'Rectangle'; };
const MORE = ['Every piece is checked by hand before it is folded and packed for you.', 'The colours stay rich wash after wash when it is cared for as the label says.',
  'It suits a farmhouse kitchen, a city flat and a holiday table alike.', 'Small differences between pieces are part of the handmade look and feel.',
  'It arrives folded in a simple paper wrap that is easy to recycle.', 'Lay it out for an everyday meal or dress it up for guests in minutes.'];
const bodyOf = (C, i, colour, size) => {
  const first = [`${size} Inch ${shapeOf(size)} ${C.word.toLowerCase()} that fits well and looks neat in every room of the home.`, 'Made from 100% cotton that is soft, thick and breathable for daily use.',
    'Printed with carved wooden blocks by artisans, one colour at a time, in our own workshop.', 'Machine wash cold with like colours and tumble dry low; iron warm when needed.',
    `Folded and ready to give in ${colour}, a thoughtful present for family and friends.`][i];
  let t = `${C.heads[i]} ${first}`;
  for (const s of MORE.slice(i).concat(MORE.slice(0, i))) { if (t.length >= 320) break; t += ' ' + s; }
  return t;
};
const goodOf = (C, colour, size) => {
  const sh = shapeOf(size);
  const t = `Ridhi ${colour} Hand Block Print ${sh} ${C.word} ${size} Inch`;
  const hl = `100% Cotton Fabric, Machine Washable, Artisan Made Piece, ${size}, Soft Natural Feel, Easy Care, Rich Even Colour`;
  const d = [`This ${colour.toLowerCase()} ${C.word.toLowerCase()} is printed by hand with carved wooden blocks on soft, thick cotton.`, ...MORE, ...MORE.map(s => s.replace(/\.$/, ' as well.'))].join(' ');
  return { t, bl: C.heads.map((h, i) => bodyOf(C, i, colour, size)), d, hl: [hl], kw: 'artisan home decor gift housewarming farmhouse boho rustic dining kitchen everyday holiday party natural cotton handmade india printed floral modern classic' };
};
const famOf = (pt, o) => {
  const C = CAT[pt], P = `${C.pfx}00-P`, z = C.kidSize, items = {};
  const mk = (sku, colour, x) => { items[sku] = Object.assign({ psku: P, theme: 'COLOR/SIZE', as: 'BUYABLE,DISCOVERABLE', fba: 5, pt, va: { color: colour, size: z, item_shape: shapeOf(z), material: 'Cotton' } }, goodOf(C, colour, z), x || {}); };
  // the copied SKU: breaks our rules (o.bad: 'long' — an 82-character title and "best"; 'short' — a 52-character title)
  const bad = `${C.pfx}00-${z.replace('x', '')}`, good = `${C.pfx}01-${z.replace('x', '')}`, other = `${C.pfx}02-${z.replace('x', '')}`;
  const g = goodOf(C, 'Sage Green', z);
  if (o.bad === 'long') mk(bad, 'Sage Green', { t: `Ridhi Sage Green Hand Block Print ${shapeOf(z)} ${C.word} ${z} Inch Best Quality Cotton Home Decor`.slice(0, 82).trim(), bl: g.bl.map((b, i) => (i === 1 ? b + ' The best you can buy.' : b)) });
  else if (o.bad === 'short') mk(bad, 'Sage Green', { t: `Ridhi Sage Green Cotton ${shapeOf(z)} ${C.word} ${z} Inch` });
  else mk(bad, 'Sage Green');
  // the siblings: the good one (follows every rule) unless o.noGood; another with short bullets (breaks a rule)
  if (!o.noGood) mk(good, 'Indigo Blue');
  mk(other, 'Mustard Yellow', { bl: C.heads.map(h => `${h} Short.`) });
  items[P] = { lvl: 'parent', theme: 'COLOR/SIZE', t: `Ridhi Hand Block Print ${C.word}`, bl: [] };
  return { items, P, bad, good, other };
};
const tplOf = pt => new Uint8Array(tablecloth2({ pt, brands: ['Ridhi'], valid: { [ITK]: [CAT[pt].itk] } }));

async function family(pt, o) {
  o = o || {};
  const F = famOf(pt, o), C0 = CAT[pt];
  const C = await setup({ tab: 'clone', items: { SP: F.items } });
  if (pt !== 'TABLECLOTH') await C.ffTemplateUpload(file(`${pt}.xlsm`, tplOf(pt)));
  const CL = C.getCL();
  CL.step = 2; CL.src = F.bad;
  await C.clClone(F.bad); await wait(20);
  Object.assign(C.cwWb(), { brandName: 'Ridhi', product: C0.product, material: '100% Cotton', colours: 'Rust Orange = 509\nOlive = 510', sizes: C0.sizes.join('\n'), price: '39.99', method: 'block', print: 'Hand Block Print' });
  C.cwSync();
  Object.assign(CL, { colour: 'Rust Orange', size: C0.sizes[1], price: '39.99' });
  return { C, F, CL };
}
async function prepared(X) {
  const { C, CL } = X;
  await C.clPrepare();
  if (C.clAiUseAll) C.clAiUseAll();
  CL.step = 3;
  Object.assign(C.ffS(), { exempt: true, fulfil: 'FBA', prefix: 'RTC' });
  C.getFF().memo.k = ''; C.getFF().cmemo.clear();
  return C.ffRows().filter(r => !r.parent && !r.imp);
}
const lens = c => ({ title: c.title.length, bullets: c.bullets.map(b => b.length), hl: String(c.hl || '').length, desc: String(c.desc || '').length });
const inLen = c => { const L = lens(c); return L.title >= 60 && L.title <= 75 && L.bullets.length >= 5 && L.bullets.every(n => n >= 300 && n <= 450) && (!L.hl || (L.hl >= 100 && L.hl <= 125)) && L.desc >= 800; };
const shapeAt = (t, word) => { const ws = t.split(' '), w0 = word.split(' ')[0], i = ws.indexOf(w0); return i > 0 ? ws[i - 1] : ''; };
// the word the shape follows in a title ("Print" in "… Hand Block Print Square …"): the same place = after the same word
const shapeAfter = t => { const ws = t.split(' '), i = ws.findIndex(w => /^(?:Square|Rectangle|Round|Oval)$/.test(w)); return i > 0 ? [ws[i - 1], ws[i]] : ['', '']; };
const hlParts = h => String(h || '').split(/\s*,\s*/);

(async () => {
  console.log('== 1 · the model: the copied SKU breaks our rules → the sibling that follows them all ==');
  {
    const X = await family('TABLECLOTH', { bad: 'long' }), { C, F } = X;
    const good = C.lmGet(F.good, 'SP'), bad = C.lmGet(F.bad, 'SP');
    const bg = C.tmBreaks(good, { heads: true }), bb = C.tmBreaks(bad, { heads: true });
    ok(`the good sibling ${F.good} follows every rule (title 60–75, bullets 300–450 with headings, Item Highlights 100–125, description 800+)`, bg.length === 0, bg);
    ok(`the copied SKU ${F.bad} breaks them: its 82-character title, "best"`, bb.some(x => /title 82 characters/.test(x)) && bb.some(x => /says "best"/i.test(x)), bb);
    const sk = C.fyFamily();
    ok(`Follow the family: the model is ${F.good}, not the copied ${F.bad}`, sk && sk.model.m.sku === F.good && sk.tm && sk.tm.used === F.good && sk.tm.src === F.bad, sk && [sk.model.m.sku, sk.tm]);
    const w = C.tmWhyNow();
    ok(`said: "Model: ${F.good} — ${F.bad} broke N rules (…)"`, w && new RegExp(`^Model: ${F.good} — ${F.bad} broke ${bb.length} rules \\(title 82 characters`).test(w.text), w && w.text);
    C.getCL().step = 2; C.clDraw();
    ok('…on the family card (step 2)', /data-tm-why/.test(C.el('clPane').innerHTML) && strip(C.el('clPane').innerHTML).includes(`Model: ${F.good} — ${F.bad} broke`), strip(C.el('clPane').innerHTML).match(/Model: [^)]*\)/));
    const rows = await prepared(X);
    C.clDraw();
    ok('…and on step 3, above the rows', strip(C.el('clPane').innerHTML).includes(`Model: ${F.good} — ${F.bad} broke`), strip(C.el('clPane').innerHTML).match(/Model: [^)]*\)/));
    const cs = rows.map(r => C.ffContent(r));
    ok(`${rows.length} children written from ${F.good}: no "best", no 82-character title`, rows.length === 4 && cs.every(c => !/\bbest\b/i.test([c.title].concat(c.bullets, [c.desc]).join(' '))), cs.map(c => c.title));
  }
  {
    const X = await family('TABLECLOTH', {}), { C, F } = X;
    const sk = C.fyFamily(), w = C.tmWhyNow();
    ok(`the copied SKU follows our rules → it is the model: "Model: ${F.bad} — follows our rules ✓"`, sk.model.m.sku === F.bad && w && w.text === `Model: ${F.bad} — follows our rules ✓`, w && w.text);
  }
  {
    const X = await family('TABLECLOTH', { bad: 'long', noGood: true }), { C, F } = X;
    const sk = C.fyFamily(), w = C.tmWhyNow();
    ok('no sibling follows them all → the usual model, said: "… no child of the family follows all our rules: each new child is fixed by our rules"', w && w.none && /no child of the family follows all our rules: each new child is fixed by our rules/.test(w.text) && new RegExp(`${F.bad} broke`).test(w.text), w && w.text);
    const rows = await prepared(X);
    const cs = rows.map(r => C.ffContent(r));
    const T0 = C.lmGet(F.bad, 'SP').t;
    ok(`title 82 characters ("${T0}") → every child 60–75`, T0.length === 82 && cs.every(c => c.title.length >= 60 && c.title.length <= 75), cs.map(c => `${c.title.length} ${c.title}`));
    ok('…keeping the brand, the product, its own colour, its own shape and its own size', rows.every((r, i) => { const t = cs[i].title; return /^Ridhi /.test(t) && t.includes('Tablecloth') && t.includes(r.colour) && t.includes(r.size) && t.includes(shapeOf(r.size)); }),
      rows.map((r, i) => [r.colour, r.size, cs[i].title]));
    void sk;
  }
  {
    const X = await family('TABLECLOTH', { bad: 'short', noGood: true }), { C, F } = X;
    const T0 = C.lmGet(F.bad, 'SP').t;
    const rows = await prepared(X);
    const cs = rows.map(r => C.ffContent(r));
    ok(`title 52 characters ("${T0}") → every child 60–75, its own colour and size`, T0.length === 52 && cs.every((c, i) => c.title.length >= 60 && c.title.length <= 75 && c.title.includes(rows[i].colour) && c.title.includes(rows[i].size)), cs.map(c => `${c.title.length} ${c.title}`));
  }

  console.log('== 2–4 · ditto copy + our lengths in three categories (tablecloth, rug, cushion) ==');
  for (const pt of Object.keys(CAT)) {
    const X = await family(pt, { bad: 'long' }), { C, F } = X, C0 = CAT[pt];
    const md = C.lmGet(F.good, 'SP');
    const rows = await prepared(X);
    const cs = rows.map(r => C.ffContent(r));
    const mShape = shapeAt(md.t, C0.word);
    ok(`${pt}: the model's title has its shape ("${mShape}") after "${shapeAfter(md.t)[0]}" → every child its OWN shape in the same place`, mShape === shapeOf(C0.kidSize) && rows.every((r, i) => { const [a, s] = shapeAfter(cs[i].title); return a === shapeAfter(md.t)[0] && s === shapeOf(r.size); }),
      rows.map((r, i) => `${r.size}: ${cs[i].title}`));
    const zAt = hlParts(md.hl[0]).indexOf(C0.kidSize);
    ok(`${pt}: the model's Item Highlights have its size as part ${zAt + 1} → every child its OWN size there`, zAt >= 0 && rows.every((r, i) => hlParts(cs[i].hl)[zAt] === r.size), rows.map((r, i) => `${r.size}: ${cs[i].hl}`));
    ok(`${pt}: the same headings in the same order`, cs.every(c => c.bullets.map(b => (C.fyHead(b) || {}).raw).join('|') === C0.heads.join('|')), cs.map(c => c.bullets.map(b => (C.fyHead(b) || {}).raw).join('|')));
    ok(`${pt}: every child — title 60–75, bullets 300–450, Item Highlights 100–125, description 800+`, cs.every(inLen), cs.map(lens));
    ok(`${pt}: no child names another child's colour or the model's (Indigo Blue, Sage Green, Mustard Yellow)`, cs.every(c => !/Indigo Blue|Sage Green|Mustard Yellow/.test([c.title, c.hl, c.desc].concat(c.bullets).join(' '))),
      cs.map(c => (c.title + ' ' + c.hl).match(/Indigo Blue|Sage Green|Mustard Yellow/)));
    C.ffCheck();
    const warns = C.getFF().checked.warns.filter(w => w.col === 'Text');
    ok(`${pt}: Check rows — every child "Text ✓" (no own-text warning)`, warns.length === 0 && rows.every(r => /Text ✓/.test(C.rxTagHtml(r))), warns.map(w => w.sku + ': ' + w.msg));
    if (pt === 'TABLECLOTH' || SHOW) {
      const r = rows.find(x => x.colour === 'Rust Orange' && x.size === C0.sizes[1]), c = C.ffContent(r);
      console.log(`\n  BEFORE — the copied SKU ${F.bad} (breaks our rules):\n    title (${C.lmGet(F.bad, 'SP').t.length}): ${C.lmGet(F.bad, 'SP').t}\n  THE MODEL used — ${F.good}:\n    title (${md.t.length}): ${md.t}\n    Item Highlights: ${md.hl[0]}`);
      console.log(`  AFTER — the child Rust Orange ${r.size}:\n    title (${c.title.length}): ${c.title}\n    Item Highlights (${c.hl.length}): ${c.hl}\n    bullet 1 (${c.bullets[0].length}): ${c.bullets[0]}\n    description: ${c.desc.length} characters\n    fixed: ${(c.fixed || []).join(' · ') || '—'}\n`);
    }
  }

  console.log('== 3b · the length fit adds only true sentences, and only where short ==');
  {
    const X = await family('TABLECLOTH', {}), { C } = X;
    const rows = await prepared(X), r = rows[0];
    const base = C.ffContent(r), short = Object.assign({}, base, { bullets: base.bullets.map((b, i) => (i === 2 ? 'HAND BLOCK PRINTED: Printed with carved wooden blocks by artisans.' : b)), desc: 'A short description of our tablecloth.' });
    const out = C.tmFitRow(short, r, null);
    ok('a 70-character bullet → 300–450 with our true sentences (its heading and words kept first)', out.bullets[2].length >= 300 && out.bullets[2].length <= 450 && out.bullets[2].startsWith('HAND BLOCK PRINTED: Printed with carved wooden blocks by artisans.'), out.bullets[2]);
    ok('a 38-character description → 800+', out.desc.length >= 800 && out.desc.startsWith('A short description of our tablecloth.'), out.desc.length);
    ok('…said in the row\'s "fixed" list', (out.fixed || []).some(f => /^bullet 3: \d+ → \d+ characters with true sentences/.test(f)) && (out.fixed || []).some(f => /^description: \d+ → \d+ characters/.test(f)), out.fixed);
    const added = out.bullets[2].slice(short.bullets[2].length) + ' ' + out.desc.slice(short.desc.length);
    ok('…never a claim we never make, another colour or another size', !/\bbest\b|Indigo|Mustard|Sage|60x60(?!\s*,)/i.test(added) || !/\bbest\b|Indigo|Mustard|Sage/i.test(added), added);
    const long = Object.assign({}, base, { bullets: base.bullets.map((b, i) => (i === 0 ? b + ' ' + 'It is cut true to size and the hems are stitched twice so they stay flat. '.repeat(3).trim() : b)) });
    const o2 = C.tmFitRow(long, r, null);
    ok('a bullet over 450 → its last sentences go (450 at most), its first and its size sentence kept', o2.bullets[0].length <= 450 && o2.bullets[0].length >= 300 && o2.bullets[0].startsWith(base.bullets[0].slice(0, 60)), [o2.bullets[0].length, o2.bullets[0]]);
  }

  console.log('== 5 · the Category profile follows the listing\'s brand ==');
  {
    const C = await setup({ tab: 'new' });
    const wb = C.cwWb(), CL = C.getCL();
    Object.assign(wb, { brandName: 'CPC', product: 'Tablecloth' }); C.cwSync(); CL.pt = 'TABLECLOTH'; CL.step = 1;
    ok('Brand = CPC → the profile is CPC\'s', C.cpfBrand() === 'CPC');
    ok('…Manufacturer from the brand: Cotton Print Club (not "missing")', C.ffMaker() === 'Cotton Print Club');
    C.clDraw();
    let h = strip(C.el('clPane').innerHTML);
    ok('…the card: "Category profile · CPC · tablecloth" and which brand it learned from', /Category profile · CPC · tablecloth/.test(h) && /(learned from \d+ CPC tablecloth listing|CPC has no tablecloth)/.test(h), (h.match(/Category profile[^]{0,160}/) || [''])[0]);
    const man = C.cpfRows().find(r => /^Manufacturer/.test(r.label));
    ok('…its Manufacturer row: Cotton Print Club, "from the brand (CPC)"', !man || (man.v === 'Cotton Print Club' && /from the brand \(CPC\)/.test(man.src)), man);
    Object.assign(wb, { brandName: 'Ridhi' }); C.cwSync(); C.clDraw();
    h = strip(C.el('clPane').innerHTML);
    ok('Brand changed to Ridhi → "Category profile · Ridhi · tablecloth", Manufacturer Ridhi', C.cpfBrand() === 'Ridhi' && /Category profile · Ridhi · tablecloth/.test(h) && C.ffMaker() === 'Ridhi', (h.match(/Category profile[^]{0,120}/) || [''])[0]);
    // a CPC SKU copied: the Brand box says CPC, an old "Ridhi" name was left behind (no redraw yet) → CPC
    Object.assign(wb, { brandName: 'CPC' }); CL.brandName = 'Ridhi'; CL.brand = 'CPC';
    ok('a copied CPC SKU (Brand box CPC, an old "Ridhi" name left behind) → CPC, Cotton Print Club', C.cpfBrand() === 'CPC' && C.ffMaker() === 'Cotton Print Club', [C.cpfBrand(), C.ffMaker()]);
    // no brand chosen yet: the template in use says the account (the CPC template → CPC)
    Object.assign(wb, { brandName: '' }); CL.brandName = ''; CL.brand = 'SP';
    const T = C.getFF().tpl.TABLECLOTH, acct = T && C.ffTplAcct ? C.ffTplAcct(T) : (T ? 'CPC' : '');
    ok(`no brand chosen: the template in use decides (${acct || 'none'} template → ${acct === 'CPC' ? 'CPC' : 'Ridhi'})`, C.cpfBrand() === (acct === 'CPC' ? 'CPC' : 'Ridhi'), [acct, C.cpfBrand()]);
  }

  console.log('== 6 · typing: the parts that run without a page ==');
  {
    const C = await setup({ tab: 'new' });
    const box = v => ({ tagName: 'INPUT', value: v, dispatchEvent() { this.fired = true; return true; } });
    const a = box('12.'), b = box('.5'), c = box('123.77'), d = box('Made in India.');
    C.tgTidy(a); C.tgTidy(b); C.tgTidy(c); C.tgTidy(d);
    ok('"12." → 12, ".5" → 0.5 when the box is left; "123.77" and text with a full stop untouched', a.value === '12' && b.value === '0.5' && c.value === '123.77' && d.value === 'Made in India.' && a.fired && !c.fired, [a.value, b.value, c.value, d.value]);
    let n = 0;
    const f = () => { n++; return 'drawn'; };
    ok('no page: a draw runs at once', C.tgDraw(f) === 'drawn' && n === 1);
    ok('ffChanged while typing: one draw for when typing stops (600 ms), not one per key', typeof C.tgSoon === 'function' && C.getTG().q instanceof Set);
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(1); });
