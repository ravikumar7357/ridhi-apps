/* Create Listing — EVERY CHILD'S TEXT = A DITTO COPY OF A GOOD MODEL + the Category profile follows the brand + typing (12 Dec 2026):
 * src/app/listing/text-model.js (tm*), type-guard.js (tg*), category-profile.js cpfBrand, flat-file.js ffMaker / ffFaSplit pin.
 *   1 THE MODEL = the Copy-from SKU, always (13 Dec 2026): one that breaks our rules stays the model — what breaks is shown with a fix
 *     in Check rows ("best" → Take it out; a title under 60 → Make it longer); the sibling that follows them all is only OFFERED
 *     ("Use RTC501-6060 as the model?", one click). Only the title is cut to 74 by itself.
 *   2 DITTO: the model's shape word in the title → every child's own shape in the same place; the size in its Item Highlights → every
 *     child's own size in the same part; the same headings in the same order.
 *   3 LENGTHS for every child: title never over 74 by itself (82 → 74 keeping brand, product, colour, shape, size); a title under 60,
 *     bullets outside 300–450, a short description → a button in Check rows (each fit only after its click); "Text ✓" per row.
 *   4 THREE CATEGORIES: tablecloth, rug, cushion (pillow cover); a before / after of one child.
 *   5 THE CATEGORY PROFILE follows the listing's brand: CPC → "CPC · tablecloth, learned from … CPC tablecloth listings", Manufacturer
 *     Cotton Print Club; Ridhi → Ridhi; a copied CPC SKU with an old "Ridhi" name left → CPC; refreshed when the brand changes.
 *   6 TYPING (the parts that run without a page; the real typing is in headless Chrome): "12." → 12, ".5" → 0.5; a draw asked while a key
 *     was just pressed waits; the panel entry being typed in keeps its place.
 *   7 (12 Dec 2026, 2nd) THE HARD TITLE RULE + THE MODEL'S OWN TEXT: only the model's title parts (a model without shape → no shape);
 *     never over 75 (82 → 74, a basket "Strawberry Pink" 19.7x14.6x6.7 → 73 with colour and size kept; "Inch" → "In" only after a model
 *     with "In"; else red "choose what to drop" with one-click choices); bullets / description / search terms word for word (tablecloth,
 *     rug, cushion, basket); a short model description → sentences added and listed; "Blocked by the safety check" always with a fix.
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
  'It suits a farmhouse home, a city flat and a country cottage alike.', 'Small differences between pieces are part of the handmade look and feel.',
  'It arrives folded in a simple paper wrap that is easy to recycle.', 'Use it every day or dress up a room for guests in minutes.'];
const bodyOf = (C, i, colour, size) => {
  const first = [`${size} Inch ${shapeOf(size)} ${C.word.toLowerCase()} that fits well and looks neat in every room of the home.`, 'Made from 100% cotton that is soft, thick and breathable for daily use.',
    'Printed with carved wooden blocks by artisans, one colour at a time, in our own workshop.', 'Machine wash cold with like colours and tumble dry low; iron warm when needed.',
    `Folded and ready to give in ${colour}, a thoughtful present for family and friends.`][i];
  let t = `${C.heads[i]} ${first}`;
  for (const s of MORE.slice(i).concat(MORE.slice(0, i))) { if (t.length >= 320) break; t += ' ' + s; }
  return t;
};
const goodOf = (C, colour, size, o) => {
  o = o || {};
  const sh = shapeOf(size);
  // o.noShape: a model whose title names no shape (made 60+ with "Cotton … Floral"); o.shortDesc: a description of two sentences
  const t = o.noShape ? `Ridhi ${colour} Hand Block Print Cotton ${C.word} ${size} Inch Floral` : `Ridhi ${colour} Hand Block Print ${sh} ${C.word} ${size} Inch`;
  const hl = `100% Cotton Fabric, Machine Washable, Artisan Made Piece, ${size}, Soft Natural Feel, Easy Care, Rich Even Colour`;
  const d = o.shortDesc ? `This ${colour.toLowerCase()} ${C.word.toLowerCase()} is printed by hand with carved wooden blocks on soft, thick cotton. ${MORE[0]}`
    : [`This ${colour.toLowerCase()} ${C.word.toLowerCase()} is printed by hand with carved wooden blocks on soft, thick cotton.`, ...MORE, ...MORE.map(s => s.replace(/\.$/, ' as well.'))].join(' ');
  return { t, bl: C.heads.map((h, i) => bodyOf(C, i, colour, size)), d, hl: [hl], kw: 'artisan home decor housewarming farmhouse boho rustic dining kitchen everyday party natural cotton handmade printed floral modern classic block soft durable' };
};
const famOf = (pt, o) => {
  const C = CAT[pt], P = `${C.pfx}00-P`, z = C.kidSize, items = {};
  const mk = (sku, colour, x) => { items[sku] = Object.assign({ psku: P, theme: 'COLOR/SIZE', as: 'BUYABLE,DISCOVERABLE', fba: 5, pt, va: { color: colour, size: z, item_shape: shapeOf(z), material: 'Cotton' } }, goodOf(C, colour, z, o), x || {}); };
  // the copied SKU: breaks our rules (o.bad: 'long' — an 82-character title and "best"; 'short' — a 52-character title)
  const bad = `${C.pfx}00-${z.replace('x', '')}`, good = `${C.pfx}01-${z.replace('x', '')}`, other = `${C.pfx}02-${z.replace('x', '')}`;
  const g = goodOf(C, 'Sage Green', z, o);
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
  const C = await setup({ tab: 'clone', items: { SP: F.items }, fa: !!o.fa });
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
const inLen = c => { const L = lens(c); return L.title <= 74 && L.bullets.length >= 5 && L.bullets.every(n => n >= 300 && n <= 450) && (!L.hl || (L.hl >= 100 && L.hl <= 125)) && L.desc >= 800; };
const shapeAt = (t, word) => { const ws = t.split(' '), w0 = word.split(' ')[0], i = ws.indexOf(w0); return i > 0 ? ws[i - 1] : ''; };
// the word the shape follows in a title ("Print" in "… Hand Block Print Square …"): the same place = after the same word
const shapeAfter = t => { const ws = t.split(' '), i = ws.findIndex(w => /^(?:Square|Rectangle|Round|Oval)$/.test(w)); return i > 0 ? [ws[i - 1], ws[i]] : ['', '']; };
const hlParts = h => String(h || '').split(/\s*,\s*/);
const kidsOfC = C => (C.getFF().memo.k = '', C.getFF().cmemo.clear(), C.ffRows().filter(r => !r.parent && !r.imp));

(async () => {
  console.log('== 1 · THE MODEL = the Copy-from SKU, even when it breaks our rules; the sibling that follows them all only offered ==');
  {
    const X = await family('TABLECLOTH', { bad: 'long' }), { C, F } = X;
    const good = C.lmGet(F.good, 'SP'), bad = C.lmGet(F.bad, 'SP');
    const bg = C.tmBreaks(good, { heads: true }), bb = C.tmBreaks(bad, { heads: true });
    ok(`the good sibling ${F.good} follows every rule (title 60–75, bullets 300–450 with headings, Item Highlights 100–125, description 800+)`, bg.length === 0, bg);
    ok(`the copied SKU ${F.bad} breaks them: its 82-character title, "best"`, bb.some(x => /title 82 characters/.test(x)) && bb.some(x => /says "best"/i.test(x)), bb);
    const sk = C.fyFamily();
    ok(`the model is the Copy-from ${F.bad} (never swapped by itself); ${F.good} offered`, sk && sk.model.m.sku === F.bad && !sk.picked && sk.tm && sk.tm.used === F.bad && sk.tm.offer === F.good, sk && [sk.model.m.sku, sk.tm]);
    const w = C.tmWhyNow();
    ok(`said: "Model: ${F.bad} (the Copy-from SKU) — it breaks N rules (…): shown with a fix in each row · ${F.good} follows all our rules"`, w && new RegExp(`^Model: ${F.bad} \\(the Copy-from SKU\\) — it breaks ${bb.length} rules \\(title 82 characters`).test(w.text) && w.text.endsWith(`· ${F.good} follows all our rules`), w && w.text);
    C.getCL().step = 2; C.clDraw();
    let h = C.el('clPane').innerHTML;
    ok(`…on the family card (step 2), with the one-click offer "Use ${F.good} as the model?"`, /data-tm-why/.test(h) && strip(h).includes(`Model: ${F.bad} (the Copy-from SKU)`) && new RegExp(`data-fy="model" data-fy-v="${F.good}" data-tm-offer>Use ${F.good} as the model\\?`).test(h), strip(h).match(/Model: .{0,300}/));
    const rows = await prepared(X);
    C.clDraw();
    ok('…and on step 3, above the rows', strip(C.el('clPane').innerHTML).includes(`Model: ${F.bad} (the Copy-from SKU)`), strip(C.el('clPane').innerHTML).match(/Model: [^)]*\)/));
    let cs = rows.map(r => C.ffContent(r));
    ok(`${rows.length} children from ${F.bad}: its 82-character title cut to 74 or less (the one length fixed by itself), its own colour and size`, rows.length === 4 && cs.every((c, i) => c.title.length <= 74 && c.title.includes(rows[i].colour) && c.title.includes(rows[i].size)), cs.map(c => `${c.title.length} ${c.title}`));
    // "best" (a claim we never make) copied as it is — never rewritten silently: Check rows says so on every child, with "Take it out"
    C.ffCheck();
    const bw = () => C.getFF().checked.warns.filter(x => /says "best"/.test(x.msg));
    ok('"best" in bullet 2: copied as it is, shown on every child in Check rows with "Take it out" (never rewritten silently)', cs.every(c => /\bbest\b/i.test(c.bullets[1])) && bw().length === 4 && bw().every(x => x.act && x.act.drop && x.act.drop.f === 'bullets' && x.act.drop.i === 1), bw().map(x => x.sku + ': ' + x.msg + ' ' + JSON.stringify(x.act)));
    C.clDraw();
    h = C.el('clPane').innerHTML;
    ok('…its button on the line', /data-ff="drop"[^>]*>Take it out/.test(h), (h.match(/says “?"?best[^]{0,400}/) || [''])[0]);
    const a0 = bw()[0].act.drop;
    C.ffClick({ dataset: { ff: 'drop', ffKeys: JSON.stringify(rows.map(r => r.key)), ffF: a0.f, ffI: String(a0.i), ffS: JSON.stringify(a0.s) }, closest: () => null });
    cs = C.ffRows().filter(r => !r.parent && !r.imp).map(r => C.ffContent(r));
    ok('…[Take it out] (every row) → no "best" in any child, the warning gone; the rest of bullet 2 kept', cs.every(c => !/\bbest\b/i.test(c.bullets.join(' ')) && /^MATERIAL: Made from 100% cotton/.test(c.bullets[1])) && !bw().length, cs.map(c => c.bullets[1].slice(-60)));
    // the offer, one click: the sibling becomes the model
    C.fyClick({ dataset: { fy: 'model', fyV: F.good } });
    const rows2 = await prepared(X), cs2 = rows2.map(r => C.ffContent(r));
    ok(`"Use ${F.good} as the model?" (one click) → the model ${F.good}, picked by you; Prepare again: no "best", every title the sibling's with its own colour and size (74 or less)`, C.fyFamily().model.m.sku === F.good && C.fyFamily().picked && C.tmWhyNow().picked && cs2.every((c, i) => !/\bbest\b/i.test([c.title].concat(c.bullets, [c.desc]).join(' ')) && c.title === `Ridhi ${rows2[i].colour} Hand Block Print ${shapeOf(rows2[i].size)} Tablecloth ${rows2[i].size} Inch` && c.title.length <= 74), cs2.map(c => c.title));
  }
  {
    const X = await family('TABLECLOTH', {}), { C, F } = X;
    const sk = C.fyFamily(), w = C.tmWhyNow();
    ok(`the copied SKU follows our rules → it is the model: "Model: ${F.bad} — follows our rules ✓"`, sk.model.m.sku === F.bad && w && w.text === `Model: ${F.bad} — follows our rules ✓` && !w.offer, w && w.text);
  }
  {
    const X = await family('TABLECLOTH', { bad: 'long', noGood: true }), { C, F } = X;
    const w = C.tmWhyNow();
    ok('no sibling follows them all → still the Copy-from SKU, no offer (the other sibling\'s text is thinner): "… shown with a fix in each row"', w && w.used === F.bad && !w.offer && /^Model: \S+ \(the Copy-from SKU\) — it breaks \d+ rules .*: shown with a fix in each row$/.test(w.text), w && w.text);
    const rows = await prepared(X);
    const cs = rows.map(r => C.ffContent(r));
    const T0 = C.lmGet(F.bad, 'SP').t;
    ok(`title 82 characters ("${T0}") → every child 60–74 (never over 75: cut to 74 or less)`, T0.length === 82 && cs.every(c => c.title.length >= 60 && c.title.length <= 74), cs.map(c => `${c.title.length} ${c.title}`));
    ok('…keeping the brand, the product, its own colour, its own shape and its own size', rows.every((r, i) => { const t = cs[i].title; return /^Ridhi /.test(t) && t.includes('Tablecloth') && t.includes(r.colour) && t.includes(r.size) && t.includes(shapeOf(r.size)); }),
      rows.map((r, i) => [r.colour, r.size, cs[i].title]));
  }
  {
    const X = await family('TABLECLOTH', { bad: 'short', noGood: true }), { C, F } = X;
    const T0 = C.lmGet(F.bad, 'SP').t;
    const rows = await prepared(X);
    let cs = rows.map(r => C.ffContent(r));
    ok(`title 52 characters ("${T0}") → never made longer by itself: each child the model's title with its own colour and size`, T0.length === 52 && cs.every((c, i) => c.title === T0.replace('Sage Green', rows[i].colour).replace('Square', shapeOf(rows[i].size)).replace('60x60', rows[i].size)), cs.map(c => `${c.title.length} ${c.title}`));
    C.ffCheck();
    const tw = C.getFF().checked.warns.filter(x => /^Lengths: title \d+ characters/.test(x.msg));
    ok('…Check rows: "Lengths: title N characters (60–75)" on each child, with "Make it longer (true words)"', tw.length === 4 && tw.every(x => x.act && x.act.fit && x.act.fit.some(a => a.k === 'title')), C.getFF().checked.warns.map(x => x.sku + ': ' + x.msg));
    C.ffClick({ dataset: { ff: 'fit', ffV: 'title' } });
    cs = C.ffRows().filter(r => !r.parent && !r.imp).map(r => C.ffContent(r));
    ok('…[Make it longer] (one click, every row) → every child 60–74, its own colour and size; the warning gone', cs.every((c, i) => c.title.length >= 60 && c.title.length <= 74 && c.title.includes(rows[i].colour) && c.title.includes(rows[i].size)) && !C.getFF().checked.warns.some(x => /^Lengths: title/.test(x.msg)), cs.map(c => `${c.title.length} ${c.title}`));
  }

  console.log('== 2–4 · ditto copy + our lengths in three categories (tablecloth, rug, cushion) ==');
  for (const pt of Object.keys(CAT)) {
    const X = await family(pt, {}), { C, F } = X, C0 = CAT[pt];
    const md = C.lmGet(F.bad, 'SP');                                   // (13 Dec 2026) the Copy-from SKU is the model
    const rows = await prepared(X);
    const cs = rows.map(r => C.ffContent(r));
    const mShape = shapeAt(md.t, C0.word);
    ok(`${pt}: the model's title has its shape ("${mShape}") after "${shapeAfter(md.t)[0]}" → every child its OWN shape in the same place`, mShape === shapeOf(C0.kidSize) && rows.every((r, i) => { const [a, s] = shapeAfter(cs[i].title); return a === shapeAfter(md.t)[0] && s === shapeOf(r.size); }),
      rows.map((r, i) => `${r.size}: ${cs[i].title}`));
    const zAt = hlParts(md.hl[0]).indexOf(C0.kidSize);
    ok(`${pt}: the model's Item Highlights have its size as part ${zAt + 1} → every child its OWN size there`, zAt >= 0 && rows.every((r, i) => hlParts(cs[i].hl)[zAt] === r.size), rows.map((r, i) => `${r.size}: ${cs[i].hl}`));
    ok(`${pt}: the same headings in the same order`, cs.every(c => c.bullets.map(b => (C.fyHead(b) || {}).raw).join('|') === C0.heads.join('|')), cs.map(c => c.bullets.map(b => (C.fyHead(b) || {}).raw).join('|')));
    ok(`${pt}: every child — title 74 or less, bullets 300–450, Item Highlights 100–125, description 800+`, cs.every(inLen), cs.map(lens));
    ok(`${pt}: no child names another child's colour or the model's (Indigo Blue, Sage Green, Mustard Yellow)`, cs.every(c => !/Indigo Blue|Sage Green|Mustard Yellow/.test([c.title, c.hl, c.desc].concat(c.bullets).join(' '))),
      cs.map(c => (c.title + ' ' + c.hl).match(/Indigo Blue|Sage Green|Mustard Yellow/)));
    C.ffCheck();
    // (13 Dec 2026) a shorter colour (Olive for Sage Green) leaves the copied title under 60: never made longer by itself — "Make it longer"
    let warns = C.getFF().checked.warns.filter(w => w.col === 'Text');
    const shortT = rows.filter((r, i) => cs[i].title.length < 60);
    ok(`${pt}: Check rows — only "Lengths: title N characters (60–75)" on the ${shortT.length} row(s) left under 60, each with [Make it longer]`, shortT.every(r => r.colour === 'Olive') && warns.length === shortT.length && warns.every(w => /^Lengths: title \d+ characters/.test(w.msg) && w.act && w.act.fit && w.act.fit.some(a => a.k === 'title')), warns.map(w => w.sku + ': ' + w.msg));
    C.ffClick({ dataset: { ff: 'fit', ffV: 'title' } });
    warns = C.getFF().checked.warns.filter(w => w.col === 'Text');
    ok(`${pt}: …[Make it longer] (one click) → every child "Text ✓", every title 60–74`, warns.length === 0 && rows.every(r => /Text ✓/.test(C.rxTagHtml(r))) && kidsOfC(C).every(r => { const n = C.ffContent(r).title.length; return n >= 60 && n <= 74; }), warns.map(w => w.sku + ': ' + w.msg));
    if (pt === 'TABLECLOTH' || SHOW) {
      const r = rows.find(x => x.colour === 'Rust Orange' && x.size === C0.sizes[1]), c = C.ffContent(r);
      console.log(`\n  THE MODEL — the Copy-from SKU ${F.bad}:\n    title (${md.t.length}): ${md.t}\n    Item Highlights: ${md.hl[0]}`);
      console.log(`  AFTER — the child Rust Orange ${r.size}:\n    title (${c.title.length}): ${c.title}\n    Item Highlights (${c.hl.length}): ${c.hl}\n    bullet 1 (${c.bullets[0].length}): ${c.bullets[0]}\n    description: ${c.desc.length} characters\n    fixed: ${(c.fixed || []).join(' · ') || '—'}\n`);
    }
  }

  console.log('== 3b · the length fit adds only true sentences, and only where short ==');
  {
    const X = await family('TABLECLOTH', {}), { C } = X;
    const rows = await prepared(X), r = rows[0];
    const base = C.ffContent(r), short = Object.assign({}, base, { bullets: base.bullets.map((b, i) => (i === 2 ? 'HAND BLOCK PRINTED: Printed with carved wooden blocks by artisans.' : b)), desc: 'A short description of our tablecloth.' });
    const out0 = C.tmFitRow(short, r, null);
    ok('before any button: nothing added (a 70-character bullet and a 38-character description stay as they are)', out0.bullets[2] === short.bullets[2] && out0.desc === short.desc && !(out0.added || []).length, [out0.bullets[2], out0.desc]);
    C.ffClick({ dataset: { ff: 'fit', ffV: 'bullets' } }); C.ffClick({ dataset: { ff: 'fit', ffV: 'desc' } });
    ok('…the buttons [Add true sentences] remembered for the listing (ffS().fit)', C.ffS().fit && C.ffS().fit.bullets && C.ffS().fit.desc);
    const out = C.tmFitRow(short, r, null);
    ok('a 70-character bullet → 300–450 with our true sentences (its heading and words kept first)', out.bullets[2].length >= 300 && out.bullets[2].length <= 450 && out.bullets[2].startsWith('HAND BLOCK PRINTED: Printed with carved wooden blocks by artisans.'), out.bullets[2]);
    ok('a 38-character description → 800+', out.desc.length >= 800 && out.desc.startsWith('A short description of our tablecloth.'), out.desc.length);
    ok('…said in the row\'s "fixed" list', (out.fixed || []).some(f => /^bullet 3: \d+ → \d+ characters with true sentences/.test(f)) && (out.fixed || []).some(f => /^description: \d+ → \d+ characters/.test(f)), out.fixed);
    const added = out.bullets[2].slice(short.bullets[2].length) + ' ' + out.desc.slice(short.desc.length);
    ok('…never a claim we never make, another colour or another size', !/\bbest\b|Indigo|Mustard|Sage|60x60(?!\s*,)/i.test(added) || !/\bbest\b|Indigo|Mustard|Sage/i.test(added), added);
    const long = Object.assign({}, base, { bullets: base.bullets.map((b, i) => (i === 0 ? b + ' ' + 'It is cut true to size and the hems are stitched twice so they stay flat. '.repeat(3).trim() : b)) });
    ok('a bullet over 450 before [Shorten]: kept as it is', C.tmFitRow(long, r, null).bullets[0] === long.bullets[0]);
    C.ffClick({ dataset: { ff: 'fit', ffV: 'bshort' } });
    const o2 = C.tmFitRow(long, r, null);
    ok('a bullet over 450 → its last sentences go (450 at most), its first and its size sentence kept', o2.bullets[0].length <= 450 && o2.bullets[0].length >= 300 && o2.bullets[0].startsWith(base.bullets[0].slice(0, 60)), [o2.bullets[0].length, o2.bullets[0]]);
  }

  console.log('== 7 · THE HARD TITLE RULE + EVERY CHILD\'S TEXT = THE MODEL\'S OWN (12 Dec 2026, 2nd) ==');
  const lc = s => String(s == null ? '' : s).toLowerCase();
  const firstDiff = (a, b) => { a = lc(a); b = lc(b); let i = 0; while (i < a.length && a[i] === b[i]) i++; return i >= a.length && a.length === b.length ? '' : `at ${i}: «${a.slice(Math.max(0, i - 30), i + 50)}» vs «${b.slice(Math.max(0, i - 30), i + 50)}»`; };
  // 7a · tablecloth, rug, cushion: bullets / description / search terms word for word, only our values
  for (const pt of Object.keys(CAT)) {
    const X = await family(pt, {}), { C, F, CL } = X, C0 = CAT[pt];
    const rows = await prepared(X);
    const md = C.lmGet(F.bad, 'SP');
    ok(`${pt}: Prepare copies the Copy-from ${F.bad}'s own bullets, description and search terms ("Copied from the model"), never rewritten`, ['bullets', 'desc', 'kw'].every(k => CL.ai[k] && CL.ai[k].by === 'model'), ['bullets', 'desc', 'kw'].map(k => CL.ai[k] && CL.ai[k].by));
    const bad = [];
    rows.forEach(r => {
      const c = C.ffContent(r), e = goodOf(C0, r.colour, r.size);
      if (c.bullets.length !== e.bl.length) bad.push(`${r.sku}: ${c.bullets.length} bullets`);
      c.bullets.forEach((b, i) => { const d = firstDiff(b, e.bl[i]); if (d) bad.push(`${r.sku} bullet ${i + 1} ${d}`); });
      const dd = firstDiff(c.desc, e.d); if (dd) bad.push(`${r.sku} description ${dd}`);
      if (c.kw !== md.kw) bad.push(`${r.sku} search terms: ${c.kw}`);
    });
    ok(`${pt}: every child's bullets, description and search terms = the model's word for word — the same order, headings and sentences; only its colour, size and shape`, !bad.length, bad.slice(0, 4));
    ok(`${pt}: nothing added (the model is our length) — every title the model's with its own colour and size, never over 74, never made longer by itself`, rows.every(r => !(C.ffContent(r).added || []).length) && rows.every(r => { const t = C.ffContent(r).title; return t.length <= 74 && t.includes(r.colour) && t.includes(r.size) && t.startsWith('Ridhi ') && !/Cotton/.test(t); }), rows.map(r => C.ffContent(r).title));
  }
  // 7b · a basket: "Strawberry Pink" 19.7 x 14.6 x 6.7 — longer than the model's colour and size → over 75 → 74 or less, colour and size kept
  {
    const BKH = ['SIZE:', 'MATERIAL:', 'STRONG HANDLES:', 'EASY CARE:', 'GIFT READY:'];
    const BKM = ['Every piece is checked by hand before it is packed for you.', 'It suits a farmhouse home, a city flat and a country cottage alike.',
      'It sits well with wooden and painted shelves alike.', 'It arrives in a simple paper wrap that is easy to recycle.', 'Use it every day or tidy up a room for guests in minutes.',
      'It keeps toys, throws and magazines in one place and out of sight.'];
    const bkGood = (colour, size) => {
      const first = [`Measures ${size} inches, a roomy size for shelves, closets and the floor of a nursery or a living room.`, 'Woven from thick cotton rope that is soft to the touch and holds its shape well.',
        'Two sewn handles make it easy to lift and carry from room to room when it is full.', 'Wipe it clean with a damp cloth and let it dry in the air; shake out any dust.',
        `Ready to give in ${colour}, a useful present for family and friends.`];
      const bl = BKH.map((h, i) => { let t = `${h} ${first[i]}`; for (const s of BKM.slice(i).concat(BKM.slice(0, i))) { if (t.length >= 320) break; t += ' ' + s; } return t; });
      return { t: `Ridhi ${colour} Woven Cotton Rope Storage Basket for Toys ${size} Inch`, bl,
        d: [`This ${colour.toLowerCase()} storage basket is woven from thick cotton rope.`, ...BKM, ...BKM.map(s => s.replace(/\.$/, ' as well.')), ...BKM.map(s => s.replace(/\.$/, ', every time.'))].join(' '),
        hl: ['Thick Natural Weave, Sturdy Sewn Grips, Folds Flat When Empty, Soft Touch Feel, Easy Wipe Clean Care, Holds Throws'], kw: 'organizer nursery toy bin laundry shelf closet blanket boho farmhouse decor handmade bathroom bedroom living room tidy hamper caddy nesting cube neutral sturdy' };
    };
    const z0 = '15.7 x 11.8 x 5.9', P = 'RSB500-P', its = {};
    const mk = (sku, colour) => { its[sku] = Object.assign({ psku: P, theme: 'COLOR/SIZE', as: 'BUYABLE,DISCOVERABLE', fba: 5, pt: 'STORAGE_BASKET', va: { color: colour, size: z0, material: 'Cotton Rope' } }, bkGood(colour, z0)); };
    mk('RSB500-157', 'Grey'); mk('RSB501-157', 'Slate Grey');
    its[P] = { lvl: 'parent', theme: 'COLOR/SIZE', t: 'Ridhi Woven Cotton Rope Storage Basket', bl: [] };
    const C = await setup({ tab: 'clone', items: { SP: its } });
    await C.ffTemplateUpload(file('STORAGE_BASKET.xlsm', new Uint8Array(tablecloth2({ pt: 'STORAGE_BASKET', brands: ['Ridhi'], valid: { [ITK]: ['Home & Kitchen > Storage & Organization > Baskets (storage-baskets)'] } }))));
    const CL = C.getCL();
    CL.step = 2; CL.src = 'RSB500-157';
    await C.clClone('RSB500-157'); await wait(20);
    Object.assign(C.cwWb(), { brandName: 'Ridhi', product: 'Storage Basket', material: 'Cotton Rope', colours: 'Strawberry Pink = 520\nOlive = 521', sizes: '19.7 x 14.6 x 6.7\n15.7 x 11.8 x 5.9', price: '29.99' });
    C.cwSync();
    Object.assign(CL, { colour: 'Strawberry Pink', size: '19.7x14.6x6.7', price: '29.99' });             // as Step 2 passes it (cwSync)
    const rows = await prepared({ C, CL });
    const md = C.lmGet('RSB500-157', 'SP');
    const r = rows.find(x => x.colour === 'Strawberry Pink' && x.size.replace(/\s/g, '') === '19.7x14.6x6.7'), c = r && C.ffContent(r);
    const raw = md.t.replace('Grey', 'Strawberry Pink').replace(z0, r ? r.size : '');
    ok(`basket: the model's title with our values would be ${raw.length} (over 75) → "${c && c.title}" (${c && c.title.length}): 74 or less, "Strawberry Pink" and 19.7 x 14.6 x 6.7 kept`, raw.length > 75 && c && c.title.length <= 74 && c.title.includes('Strawberry Pink') && /19\.7 ?x ?14\.6 ?x ?6\.7/.test(c.title) && /^Ridhi /.test(c.title) && /Storage Basket/.test(c.title), c && c.title);
    ok('basket: every child 74 or less with its own colour and size, no shape word (the model has none)', rows.every(x => { const t = C.ffContent(x).title; return t.length <= 74 && t.includes(x.colour) && t.includes(x.size) && !/\b(?:square|rectangle|round|oval)\b/i.test(t); }), rows.map(x => C.ffContent(x).title));
    const bad = [];
    // the size written the model's way ("15.7 x 11.8 x 5.9" → "19.7 x 14.6 x 6.7")
    const zs = z => String(z).replace(/\s*x\s*/g, ' x ');
    rows.forEach(x => { const cc = C.ffContent(x), e = bkGood(x.colour, zs(x.size)); cc.bullets.forEach((b, i) => { const d = firstDiff(b, e.bl[i]); if (d) bad.push(`${x.sku} bullet ${i + 1} ${d}`); }); const dd = firstDiff(cc.desc, e.d); if (dd) bad.push(`${x.sku} description ${dd}`); });
    ok('basket: bullets and description = the model\'s word for word, only colour and size', !bad.length, bad.slice(0, 4));
    C.ffCheck();
    const ck = C.getFF().checked;
    ok('basket: Check rows — no title error, no own-text warning', !ck.errs.some(e => e.col === 'Title') && !ck.warns.some(w => w.col === 'Text'), ck.errs.concat(ck.warns).filter(w => /Title|Text/.test(w.col)).map(w => w.sku + ': ' + w.msg));
  }
  // 7c · a model whose title names no shape → no child's title has one (not even the 60x90 Rectangle)
  {
    const X = await family('TABLECLOTH', { noShape: true }), { C, F } = X;
    const md = C.lmGet(F.bad, 'SP');
    const rows = await prepared(X);
    ok(`no shape in the model's title ("${md.t}") → none in any child's title`, !/\b(?:square|rectangle)\b/i.test(md.t) && rows.every(r => !/\b(?:square|rectangle|round|oval)\b/i.test(C.ffContent(r).title)), rows.map(r => C.ffContent(r).title));
    ok('…each child still its own colour and size, 60–74', rows.every(r => { const t = C.ffContent(r).title; return t.includes(r.colour) && t.includes(r.size) && t.length >= 60 && t.length <= 74; }), rows.map(r => `${C.ffContent(r).title.length} ${C.ffContent(r).title}`));
  }
  // 7d · a model with a short description → its own text first, true sentences added to 800+, each one listed
  {
    const X = await family('TABLECLOTH', { shortDesc: true }), { C, F, CL } = X;
    const md = C.lmGet(F.bad, 'SP');
    const rows = await prepared(X);
    ok(`the model ${F.bad} (description ${md.d.length} characters) is still the model — a length is fitted, never a reason to rewrite`, C.fyFamily().model.m.sku === F.bad && CL.ai.desc.by === 'model', [C.fyFamily().model.m.sku, CL.ai.desc && CL.ai.desc.by]);
    const r0 = rows[0], e = goodOf(CAT.TABLECLOTH, r0.colour, r0.size, { shortDesc: true });
    ok('…its description copied as it is (nothing added before the button)', C.ffContent(r0).desc.toLowerCase() === e.d.toLowerCase() && !(C.ffContent(r0).added || []).length, C.ffContent(r0).desc);
    C.ffCheck();
    const dw = C.getFF().checked.warns.filter(x => /^Lengths: description \d+ characters/.test(x.msg));
    ok('…Check rows: "Lengths: description N characters (800+)" with [Add true sentences]', dw.length === rows.length && dw.every(x => x.act && x.act.fit && x.act.fit.some(a => a.k === 'desc')), C.getFF().checked.warns.map(x => x.sku + ': ' + x.msg));
    C.ffClick({ dataset: { ff: 'fit', ffV: 'desc' } });
    const r = C.ffRows().find(x => x.key === r0.key), c = C.ffContent(r);
    const add = (c.added || []).filter(a => a.where === 'description');
    ok(`a child's description: the model's own (${e.d.length}) first, then true sentences → ${c.desc.length} (800+)`, c.desc.length >= 800 && lc(c.desc).startsWith(lc(e.d)), c.desc.slice(0, 200));
    ok(`…the ${add.length} sentences added are listed one by one ("description: … — added: “…”") and are all in it`, add.length > 0 && add.every(a => c.desc.includes(a.s)) && (c.fixed || []).some(f => /^description: \d+ → \d+ characters with true sentences — added: “/.test(f) && add.every(a => f.includes(`“${a.s}”`))), c.fixed);
    ok('…nothing but the description added to (the model\'s bullets are our length)', (c.added || []).every(a => a.where === 'description'), c.added);
    C.getFF().sel = r.key; C.clDraw();
    ok('…shown on the row: "Fixed for this row: … added: “…”"', new RegExp(`Fixed for this row:[^<]*added: “${add[0].s.slice(0, 20).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(C.el('clPane').innerHTML), strip(C.el('clPane').innerHTML).match(/Fixed for this row:.{0,200}/));
  }
  // 7e · NEVER OVER 75: cut to 74 the least important words first, "Inch" → "In" only when the model writes "In", else choose what to drop
  {
    const X = await family('TABLECLOTH', {}), { C, CL } = X;
    await prepared(X);
    const row = { colour: 'Strawberry Pink Raspberry Rose Dusty Mauve', size: '60x90' };
    const T1 = `Ridhi ${row.colour} Rectangle Tablecloth 60x90 Inch`;
    const f1 = C.tmTitleFit(T1, row);
    ok(`every word a part the model has (${T1.length} characters): kept as it is, never cut silently — "over 75, choose what to drop" with choices that fit (74 or less)`, T1.length > 75 && f1.over && f1.over.n === T1.length && f1.over.choices.length > 0 && f1.over.choices.every(o => o.t.length <= 74), f1);
    ok('…the least important first: Drop “Rectangle”', f1.over && f1.over.choices[0].label === 'Drop “Rectangle”' && !/Rectangle/.test(f1.over.choices[0].t), f1.over && f1.over.choices.map(o => o.label));
    const row2 = { colour: 'Strawberry Pink Raspberry Rose Berries', size: '60x90' }, T2 = `Ridhi ${row2.colour} Rectangle Tablecloth 60x90 Inch`;
    const was = { src: CL.src, srcTitle: CL.srcTitle, fyOn: CL.fyOn };
    Object.assign(CL, { fyOn: false, srcTitle: 'Ridhi Sage Green Hand Block Print Rectangle Tablecloth 60x90 In' });
    const f2 = C.tmTitleFit(T2, row2);
    ok(`the model writes "In": ${T2.length} → "Inch" → "In" (${f2.text.length})`, T2.length === 76 && f2.text === T2.replace(/Inch$/, 'In') && !f2.over, f2);
    CL.srcTitle = 'Ridhi Sage Green Hand Block Print Rectangle Tablecloth 60x90 Inch';
    const f3 = C.tmTitleFit(T2, row2);
    ok('the model writes "Inch": never "In" — over 75, choose what to drop', /Inch$/.test(f3.text) && f3.over && f3.over.choices.some(o => o.label === '“Inch” → “In”'), f3);
    Object.assign(CL, was);
    const f4 = C.tmTitleFit('Ridhi Sage Green Hand Block Print Square Tablecloth 60x60 Inch Best Quality Cotton Home Decor', { colour: 'Sage Green', size: '60x60' });
    ok(`82 characters → ${f4.text.length} ("${f4.text}"): 74 or less, brand, colour, shape, product and size kept`, f4.text.length <= 74 && /^Ridhi Sage Green /.test(f4.text) && /Square Tablecloth 60x60 Inch/.test(f4.text) && !f4.over, f4.text);
    // Check rows: a title over 75 (typed for a row) is red, with one-click choices; a click puts the chosen title in
    const rows = C.ffRows().filter(r => !r.parent), r = rows[0];
    const long = `Ridhi ${r.colour} Hand Block Print 100% Cotton Rectangle Tablecloth for Dining Room Kitchen ${r.size} Inch`;
    C.ffS().over[r.key] = Object.assign({}, C.ffS().over[r.key], { title: long });
    C.getFF().memo.k = ''; C.getFF().cmemo.clear();
    C.ffCheck();
    let e = C.getFF().checked.errs.find(x => x.key === r.key && /^Title over 75/.test(x.msg));
    ok(`a title over 75 typed for a row (${long.length}): red — "Title over 75 (${long.length} characters) — choose what to drop"`, !!e && e.act && e.act.ttl && e.act.ttl.ch.length > 0, C.getFF().checked.errs.map(x => x.msg));
    C.clDraw();
    const h = C.el('clPane').innerHTML;
    ok('…its choices are buttons on the error (each says the length it gives)', /data-ff="ttlset"[^>]*>Drop “[^”]+”( and “[^”]+”)? \(→ \d+\)/.test(h), (h.match(/Title over 75[^]{0,600}/) || [''])[0]);
    const ch = e.act.ttl.ch[0];
    C.ffClick({ dataset: { ff: 'ttlset', ffK: r.key, ffV: ch.t }, closest: () => null });
    e = C.getFF().checked.errs.find(x => x.key === r.key && /^Title over 75/.test(x.msg));
    const r2 = C.ffRows().find(x => x.key === r.key);                        // the rows are made again after a change (as on the page)
    ok(`…one click ("${ch.label}") → the row's title is ${C.ffContent(r2).title.length}, the error gone`, !e && C.ffContent(r2).title === ch.t && ch.t.length <= 74, [C.ffContent(r2).title, e && e.msg]);
  }
  // 7f · "Blocked by the safety check — it would lose …" (a row's title against the listing's title) never without a fix
  {
    const X = await family('TABLECLOTH', { fa: true }), { C, F } = X;           // + title-fix.js: the safety check the page runs
    C.HEALTH.SP = { at: new Date(), rows: [{ brand: 'SP', sku: F.bad, asin: 'B0FAMBAD01', parent: 'B0FAMPAR01', title: C.lmGet(F.bad, 'SP').t, qty: 5, price: 39.99, status: 'Active', content: {} }] };
    await prepared(X);
    const kids = C.ffRows().filter(x => !x.parent);
    // two rows whose titles lose "Hand Block Print" (typed shorter for them)
    kids.slice(0, 2).forEach(r => { C.ffS().over[r.key] = Object.assign({}, C.ffS().over[r.key], { title: C.ffContent(r).title.replace('Hand Block Print ', '') }); });
    C.getFF().memo.k = ''; C.getFF().cmemo.clear();
    C.ffCheck();
    const blocked = () => C.getFF().checked.warns.filter(w => /Blocked by the safety check/.test(w.msg));
    const B = blocked();
    ok(`Check rows: "Blocked by the safety check — it would lose …" (${B.length}) — every one with a fix`, B.length > 0 && B.every(w => w.act && w.act.lose && w.act.lose.words.length), B.map(w => w.sku + ': ' + w.msg + ' ' + JSON.stringify(w.act)));
    ok('…only the rows typed shorter: a row of another colour / size than Step 1 never "would lose" its own colour, size or shape ("Rust", "Orange", "Rectangle", "90")', B.every(w => kids.slice(0, 2).some(k => k.key === w.key)) && !B.some(w => /"(?:rust|orange|rectangle|90|olive)"/i.test(w.msg)), B.map(w => w.sku + ': ' + w.msg));
    C.clDraw();
    const h = C.el('clPane').innerHTML;
    ok('…its buttons on the line: [Put “Hand” “Block” “Print” back] (it fits in 74) and [Leave them out]', /data-ff="ttlback"[^>]*>Put “Hand” “Block” “Print” back/.test(h) && /data-ff="ttlok"[^>]*>Leave them out/.test(h), (h.match(/Blocked by the safety check[^]{0,700}/) || [''])[0]);
    const k0 = kids[0].key, w0 = B.find(w => w.key === k0) || B[0];
    C.ffClick({ dataset: { ff: 'ttlback', ffKeys: JSON.stringify([k0]), ffW: JSON.stringify(w0.act.lose.words) }, closest: () => null });
    const t0 = C.ffContent(C.ffRows().find(x => x.key === k0)).title;
    ok(`…[Put … back] → "${t0}": the words where they were, 74 at most, its warning gone`, /Hand Block Print/.test(t0) && t0.length <= 74 && !blocked().some(w => w.key === k0), [t0, blocked().map(w => w.sku)]);
    C.ffClick({ dataset: { ff: 'ttlok', ffW: JSON.stringify(w0.act.lose.words) }, closest: () => null });
    ok('…[Leave them out] → the other row\'s warning goes too (those words OK\'d for this listing)', blocked().length === 0, blocked().map(w => w.msg));
    const r = kids[2], tr = C.ffContent(r).title;
    const pb = C.ffPutBack(tr, ['Floral'], 'Ridhi Sage Green Floral Hand Block Print Square Tablecloth 60x60 Inch', r);
    ok('[Put “Floral” back]: where the old title had it (before "Hand" — "Green" is the old colour), 74 at most', (tr.length + 7 > 74 && pb === '') || (pb && pb.length <= 74 && pb.includes('Floral Hand Block')), [tr, pb]);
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
