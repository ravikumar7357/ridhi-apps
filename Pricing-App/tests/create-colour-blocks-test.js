/* Create Listing — COLOUR + SIZE BLOCKS (11 Dec 2026, src/app/listing/colour-blocks.js):
 *   step 2's switch "All combinations" (as before) | "Pick sizes per colour" (blocks: a colour, or colours sharing sizes, + the sizes it
 *   comes in, optional price / qty); step 3's rows = the blocks' rows in block order; duplicates across blocks = one row + a warning; a block
 *   with no colour / size not counted; Starting SKU across blocks; typed SKUs follow their colour + size; clashes (our SKUs both brands,
 *   another block); the variation theme from what the rows vary in; EXISTING LISTING: the family's children read only, a pair the family has
 *   is never a row again — in blocks and in All combinations.
 *   (11 Dec 2026, 2nd) ONE colour per block: Block N = the Nth colour typed, every size a chip, none ticked; + Add block until every colour has
 *   one; a colour added / taken out / renamed at the top; + share these sizes with another colour (only colours with no block).
 *   node tests/create-colour-blocks-test.js */
const { setup } = require('./stock-import-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 900) : '')); } };
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const wait = ms => new Promise(r => setTimeout(r, ms));
const click = (C, d) => C.cwClick({ dataset: d, disabled: false });
const bk = (C, d) => C.bkClick({ dataset: d, disabled: false });
const THEMES = { valid: ['COLOR/SIZE', 'COLOR', 'SIZE', 'COLOR/ITEM_LENGTH/SIZE'] };

(async () => {
  const C = await setup({ tab: 'new' });
  const s = () => C.ffS();
  const kids = () => (C.getFF().memo.k = '', C.ffRows().filter(r => !r.parent && !r.imp));
  const sum = () => kids().map(r => `${r.colour}|${r.size}|${r.sku}`);
  const step2 = () => { C.getCL().step = 2; C.clDraw(); return C.el('clPane').innerHTML; };
  const step3 = () => { C.getCL().step = 3; C.clDraw(); return C.el('clPane').innerHTML; };
  const ids = () => s().blocks.map(b => b.id);

  console.log('== All combinations: unchanged ==');
  Object.assign(C.cwWb(), { brandName: 'Ridhi', product: 'Tablecloth', material: '100% Cotton', colours: 'Black = 101\nWhite = 102\nGreen = 103', sizes: '60x60\n60x90\n60x120', price: '39.99', design: 'Marigold' });
  C.cwSync(); await C.cnGenerate(); await C.cnUse();
  await click(C, { cw: 'next' });
  ok('step 3 reached', C.getCL().step === 3, C.getCL().step);
  Object.assign(s(), { exempt: true, fulfil: 'FBA', parentSku: 'RTC-BLOCKS-P' });
  const all = ['Black|60x60|RTC101-6060', 'Black|60x90|RTC101-6090', 'Black|60x120|RTC101-60120', 'White|60x60|RTC102-6060', 'White|60x90|RTC102-6090', 'White|60x120|RTC102-60120', 'Green|60x60|RTC103-6060', 'Green|60x90|RTC103-6090', 'Green|60x120|RTC103-60120'];
  ok('switch off (the default): 3 colours × 3 sizes = 9 rows, colour by colour, automatic SKUs', JSON.stringify(sum()) === JSON.stringify(all), sum());
  ok('…the parent first, nothing skipped (a new listing has no family)', C.ffRows()[0].parent && C.bkSkipped().length === 0 && C.bkFamily().size === 0);
  ok('…the theme: both vary → COLOR/SIZE', C.ffTheme(THEMES) === 'COLOR/SIZE', C.ffTheme(THEMES));
  let h = step2();
  ok('step 2: the "Colour + size" card with the switch, All combinations on', /data-bk-card/.test(h) && /class="segbtn on" data-bk="mode" data-bk-v="all"/.test(h) && /3 colours × 3 sizes = 9 rows/.test(strip(h)), strip(h).slice(0, 300));

  console.log('== Pick sizes per colour: ONE colour per block — Block N = the Nth colour typed ==');
  bk(C, { bk: 'mode', bkV: 'blocks' });
  ok('switch on: block 1 = the first colour typed (Black), no size ticked yet (3 sizes typed), open', s().bkOn && s().blocks.length === 1 && JSON.stringify(s().blocks[0].colours) === '["black"]' && s().blocks[0].sizes.length === 0 && s().bkOpen === s().blocks[0].id, s().blocks);
  ok('…no rows until a size is clicked', kids().length === 0, sum());
  h = step2();
  const b1 = ids()[0];
  ok('…block 1 shows its colour as a label, not a colour to choose', /data-bk-col="black"><b>Black<\/b>/.test(h) && !new RegExp(`data-bk="c" data-bk-i="${b1}" data-bk-k="(white|green)"`).test(h), (h.match(/data-bk-colours>[^]{0,400}/) || [''])[0]);
  ok('…ALL 3 sizes as chips, none ticked', (h.match(new RegExp(`data-bk="z" data-bk-i="${b1}"`, 'g')) || []).length === 3 && !/class="bk-chip is-on" data-bk="z"/.test(h), (h.match(/data-bk-sizes[^]{0,600}/) || [''])[0]);
  ok('…the other colours behind "+ share these sizes with another colour"', new RegExp(`data-bk="share" data-bk-i="${b1}">\\+ share these sizes with another colour`).test(h));
  ok('…"Not in a block yet: White, Green"', /Not in a block yet: White, Green/.test(strip(h)), strip(h));
  ['60x60', '60x90', '60x120'].forEach(z => bk(C, { bk: 'z', bkI: b1, bkK: z }));
  ok('3 size clicks → Black × 3 rows', JSON.stringify(sum()) === JSON.stringify(all.slice(0, 3)), sum());
  bk(C, { bk: 'add' });
  const b2 = ids()[1];
  ok('+ Add block: block 2 = the next colour typed (White), no size, open; block 1 closed', s().blocks.length === 2 && JSON.stringify(s().blocks[1].colours) === '["white"]' && !s().blocks[1].sizes.length && s().bkOpen === b2);
  h = step2();
  ok('…block 2 shows ALL 3 sizes too, none ticked', (h.match(new RegExp(`data-bk="z" data-bk-i="${b2}"`, 'g')) || []).length === 3 && !/class="bk-chip is-on" data-bk="z"/.test(h));
  ok('…block 2 with no size: "Not counted — pick a size", no rows for it', /data-bk-empty>Not counted — pick a size/.test(h) && kids().length === 3, strip(h));
  ok('…block 1 shows one line: "Black · 60x60, 60x90, 60x120 · 3 rows"', /<b>Block 1<\/b> <span class="bk-sum" data-bk-sum>Black · 60x60 Inch, 60x90 Inch, 60x120 Inch · 3 rows<\/span>/.test(h), (h.match(/<b>Block 1<\/b>[^]{0,200}/) || [''])[0]);
  bk(C, { bk: 'z', bkI: b2, bkK: C.bkZKey('60x60') });
  ok('a size click in block 2 changes ONLY block 2 (block 1 keeps its 3 sizes)', JSON.stringify(s().blocks[0].sizes) === '["60x60","60x90","60x120"]' && JSON.stringify(s().blocks[1].sizes) === '["60x60"]', s().blocks);
  bk(C, { bk: 'z', bkI: b1, bkK: '60x60' });
  ok('…and a click in block 1 never changes block 2', JSON.stringify(s().blocks[1].sizes) === '["60x60"]' && JSON.stringify(s().blocks[0].sizes) === '["60x90","60x120"]', s().blocks);
  bk(C, { bk: 'z', bkI: b1, bkK: '60x60' });
  s().blocks[0].sizes = ['60x60', '60x90', '60x120']; C.getFF().memo.k = '';
  bk(C, { bk: 'add' });
  const b3 = ids()[2];
  ok('+ Add block again: block 3 = Green (the 3rd colour)', JSON.stringify(s().blocks[2].colours) === '["green"]');
  bk(C, { bk: 'z', bkI: b3, bkK: '60x90' }); bk(C, { bk: 'z', bkI: b3, bkK: '60x120' });
  const want6 = ['Black|60x60|RTC101-6060', 'Black|60x90|RTC101-6090', 'Black|60x120|RTC101-60120', 'White|60x60|RTC102-6060', 'Green|60x90|RTC103-6090', 'Green|60x120|RTC103-60120'];
  ok('3 blocks = 6 rows, in block order, the right SKUs', JSON.stringify(sum()) === JSON.stringify(want6), sum());
  ok('…the parent row first (a family of 6), each child knows its block', C.ffRows()[0].parent && kids().map(r => r.block).join('') === '000122', kids().map(r => r.block));
  ok('…the theme: both colour and size vary → COLOR/SIZE', C.ffTheme(THEMES) === 'COLOR/SIZE');
  h = step2();
  ok('…block 3 open, its rows under it: "Green · 60x90 Inch → RTC103-6090 auto"', /<ol class="bk-rows" data-bk-rows><li>Green · 60x90 Inch → <span class="ui-mono">RTC103-6090<\/span> <small class="muted">auto<\/small><\/li><li>Green · 60x120 Inch → /.test(h), (h.match(/data-bk-rows>[^]{0,300}/) || [''])[0]);
  ok('…"6 rows from 3 blocks", nothing "not in a block"', /6 rows from 3 blocks/.test(strip(h)) && !/Not in a block yet/.test(h), strip(h).slice(-400));
  ok('+ Add block when every colour has a block: no new block, the button off, "Every colour has a block"', C.bkAdd() === false && s().blocks.length === 3 && /data-bk-allused>Every colour has a block/.test(h) && /data-bk="add"[^>]*disabled/.test(h), (h.match(/bk-foot[^]{0,500}/) || [''])[0]);
  bk(C, { bk: 'add' });
  ok('…a click on it changes nothing', s().blocks.length === 3 && kids().length === 6);
  h = step3();
  ok('step 3: the rows list = the 6 block rows (no combination that was not picked)', (h.match(/<li>\d+\. /g) || []).length === 6 && !/White · 60x90/.test(strip(h)) && !/Green · 60x60/.test(strip(h)), (h.match(/data-ff-order>[^]{0,600}/) || [''])[0]);
  ok('…"Prices and stock": only the 3 sizes the rows use', (h.match(/data-ff-price="/g) || []).length === 3);

  console.log('== colours at the top: added later, taken out, shared ==');
  C.cwWb().colours += '\nNavy = 201'; C.cwSync();
  ok('a colour typed at the top LATER gets its own new block (Navy, no size), open', s().blocks.length === 4 && JSON.stringify(s().blocks[3].colours) === '["navy"]' && !s().blocks[3].sizes.length && kids().length === 6 && s().bkOpen === s().blocks[3].id, s().blocks);
  const b4 = ids()[3];
  bk(C, { bk: 'z', bkI: b4, bkK: '60x60' });
  ok('…a size for Navy: 7 rows', kids().length === 7 && kids()[6].colour === 'Navy');
  C.cwWb().colours = 'Black = 101\nWhite = 102\nGreen = 103'; C.cwSync();
  h = step2();
  ok('a colour taken out at the top: its block goes, with a note', s().blocks.length === 3 && !s().blocks.some(b => b.colours.includes('navy')) && kids().length === 6 && /data-bk-note>Navy was taken out at the top — its block was removed/.test(h), [s().blocks, (h.match(/data-bk-note>[^<]*/) || [''])[0]]);
  // typed letter by letter, then deleted letter by letter (cwSync runs on every key): one block, and the note names the colour in full
  const base3 = 'Black = 101\nWhite = 102\nGreen = 103';
  ['R', 'Re', 'Red', 'Red = 2', 'Red = 202'].forEach(v => { C.cwWb().colours = base3 + '\n' + v; C.cwSync(); });
  ok('typing "Red = 202" letter by letter: ONE new block, for Red', s().blocks.length === 4 && JSON.stringify(s().blocks[3].colours) === '["red"]', s().blocks.map(b => b.colours));
  bk(C, { bk: 'z', bkI: ids()[3], bkK: '60x90' });
  ['Red', 'Re', 'R', ''].forEach(v => { C.cwWb().colours = base3 + (v ? '\n' + v : ''); C.cwSync(); });
  ok('…deleted letter by letter: its block goes, the note says "Red was taken out"', s().blocks.length === 3 && /^Red was taken out at the top/.test(s().bkNote) && kids().length === 6, [s().blocks.map(b => b.colours), s().bkNote]);
  bk(C, { bk: 'open', bkI: b1 });
  ok('…the note goes with the next click', !s().bkNote);
  // a colour renamed at the top (one out + one in at once): its block and its ticks stay
  C.cwWb().colours = 'Black = 101\nWhite = 102\nSage Green = 103'; C.cwSync();
  ok('a colour renamed at the top (Green → Sage Green): the same block, the same sizes', s().blocks.length === 3 && JSON.stringify(s().blocks[2].colours) === '["sage green"]' && JSON.stringify(s().blocks[2].sizes) === '["60x90","60x120"]', s().blocks);
  C.cwWb().colours = base3; C.cwSync();
  ok('…and back: 6 rows', JSON.stringify(sum()) === JSON.stringify(want6), sum());
  // share: a colour with no block of its own joins a block's sizes; a colour in another block is never offered
  C.cwWb().colours = base3 + '\nNavy = 201'; C.cwSync();
  bk(C, { bk: 'del', bkI: ids()[3] });
  s().bkOpen = b1; bk(C, { bk: 'share', bkI: b1 });
  h = step2();
  ok('"+ share these sizes with another colour": only Navy (no block) is offered, never White / Green', /data-bk-sharelist/.test(h) && new RegExp(`data-bk="c" data-bk-i="${b1}" data-bk-k="navy"`).test(h) && !new RegExp(`data-bk="c" data-bk-i="${b1}" data-bk-k="(white|green)"`).test(h), (h.match(/data-bk-sharelist>[^]{0,500}/) || [''])[0]);
  C.bkToggle(b1, 'c', 'white');
  ok('…White (in block 2) cannot join block 1', JSON.stringify(s().blocks[0].colours) === '["black"]');
  bk(C, { bk: 'c', bkI: b1, bkK: 'navy' });
  ok('Navy shares block 1\'s sizes: Black × 3 + Navy × 3, colour by colour → 9 rows', kids().length === 9 && JSON.stringify(sum().slice(3, 6)) === JSON.stringify(['Navy|60x60|RTC201-6060', 'Navy|60x90|RTC201-6090', 'Navy|60x120|RTC201-60120']), sum());
  h = step2();
  ok('…a shared colour has its own ✕; "+ Add block" now says every colour has a block', new RegExp(`class="bk-colx" data-bk="c" data-bk-i="${b1}" data-bk-k="navy"`).test(h) && /data-bk-allused>Every colour has a block/.test(h), (h.match(/data-bk-colours>[^]{0,500}/) || [''])[0]);
  bk(C, { bk: 'c', bkI: b1, bkK: 'navy' });
  bk(C, { bk: 'c', bkI: b1, bkK: 'black' });
  ok('…✕ takes Navy out; the block\'s own colour cannot be taken out (a block keeps one colour)', JSON.stringify(s().blocks[0].colours) === '["black"]' && kids().length === 6, s().blocks[0].colours);
  C.cwWb().colours = base3; C.cwSync();
  // an old draft (before 12 Dec) with the same pair in two blocks: one row + a warning
  s().blocks.push({ id: 90, colours: ['white'], sizes: ['60x60', '60x90'], price: '', qty: '' }); C.getFF().memo.k = '';
  ok('an old draft with White · 60x60 in two blocks: one row only; White · 60x90 is new → 7 rows', kids().length === 7 && kids().filter(r => r.colour === 'White' && r.size === '60x60').length === 1, sum());
  s().bkOpen = 90; h = step2();
  ok('…the later block warns: "White · 60x60 Inch is already in block 2 — one row only"', /data-bk-dup>⚠ White · 60x60 Inch is already in block 2 — one row only/.test(h), strip(h).slice(-700));
  bk(C, { bk: 'del', bkI: 90 });
  C.bkAddTyped(b3, 'z', '60x150');
  ok('a size typed in a block joins Size(s) and THAT block only', /60x150/.test(C.cwWb().sizes) && kids().length === 7 && s().blocks[2].sizes.includes('60x150') && !s().blocks[0].sizes.includes('60x150'), sum());
  bk(C, { bk: 'z', bkI: b3, bkK: '60x150' });
  C.cwWb().sizes = '60x60\n60x90\n60x120'; C.cwSync();
  ok('back to the 3 blocks: 6 rows', JSON.stringify(sum()) === JSON.stringify(want6), sum());

  console.log('== price and qty per block ==');
  C.bkSet(b2, 'price', '19.99'); C.bkSet(b2, 'qty', '7');
  s().price['60x60'] = '24.99';
  const r60 = () => kids().filter(r => r.size === '60x60');
  ok('block 2 (White) price 19.99 beats the 60x60 price 24.99; Black 60x60 keeps 24.99; others the basics 39.99', r60().map(r => r.price).join(' ') === '24.99 19.99' && kids()[1].price === '39.99', kids().map(r => r.price));
  ok('…qty 7 on White only', kids().filter(r => r.colour === 'White').every(r => r.qty === '7') && kids().filter(r => r.colour !== 'White').every(r => r.qty !== '7'));
  C.bkSet(b2, 'price', ''); C.bkSet(b2, 'qty', ''); delete s().price['60x60'];

  console.log('== Starting SKU across blocks; typed SKUs follow their colour + size ==');
  const got = C.ffSeqApply('RTC-DH-001', 0);
  ok('Starting SKU RTC-DH-001 + Apply (made in the new form, RTCDH-…): the 6 block rows get 001 … 006 in block order', JSON.stringify(kids().map(r => r.sku)) === JSON.stringify(['RTCDH-001', 'RTCDH-002', 'RTCDH-003', 'RTCDH-004', 'RTCDH-005', 'RTCDH-006']) && got.length === 6, kids().map(r => r.sku));
  bk(C, { bk: 'up', bkI: b3 });
  ok('↑ moves Green above White: the rows reorder, every SKU stays with its colour + size', JSON.stringify(sum()) === JSON.stringify(['Black|60x60|RTCDH-001', 'Black|60x90|RTCDH-002', 'Black|60x120|RTCDH-003', 'Green|60x90|RTCDH-005', 'Green|60x120|RTCDH-006', 'White|60x60|RTCDH-004']), sum());
  bk(C, { bk: 'z', bkI: b1, bkK: '60x90' });
  ok('a size taken off block 1: its row goes, the others keep their SKUs', JSON.stringify(sum()) === JSON.stringify(['Black|60x60|RTCDH-001', 'Black|60x120|RTCDH-003', 'Green|60x90|RTCDH-005', 'Green|60x120|RTCDH-006', 'White|60x60|RTCDH-004']), sum());
  bk(C, { bk: 'z', bkI: b1, bkK: '60x90' });
  ok('…put back: Black · 60x90 comes back with its own SKU (RTCDH-002)', kids().find(r => r.colour === 'Black' && r.size === '60x90').sku === 'RTCDH-002', sum());
  bk(C, { bk: 'down', bkI: b3 });
  bk(C, { bk: 'mode', bkV: 'all' });
  ok('switch back to All combinations: 9 rows, the typed SKUs on their own colour + size, the new pairs automatic', kids().length === 9 && kids().find(r => r.colour === 'White' && r.size === '60x60').sku === 'RTCDH-004' && kids().find(r => r.colour === 'Green' && r.size === '60x60').sku === 'RTC103-6060', sum());
  bk(C, { bk: 'mode', bkV: 'blocks' });
  ok('…and blocks again: the same 3 blocks, the same 6 rows and SKUs', s().blocks.length === 3 && JSON.stringify(kids().map(r => r.sku)) === JSON.stringify(['RTCDH-001', 'RTCDH-002', 'RTCDH-003', 'RTCDH-004', 'RTCDH-005', 'RTCDH-006']), sum());

  console.log('== clashes: our SKUs (both brands), another block ==');
  s().skus = ''; s().startSku = ''; C.getFF().memo.k = '';
  C.HEALTH.SP.rows.push({ brand: 'SP', sku: 'RTC-103-6090', asin: 'B0CLASH001', parent: 'B0X', qty: 1, status: 'Active', content: {} });
  C.HEALTH.CPC.rows.push({ brand: 'CPC', sku: 'RTC-102-6060', asin: 'B0CLASH002', parent: 'B0Y', qty: 1, status: 'Active', content: {} });
  h = step2();
  bk(C, { bk: 'open', bkI: b3 }); h = step2();
  ok('Green · 60x90 → RTC103-6090 = the Ridhi listing RTC-103-6090 (one SKU): red in its block', /Green · 60x90 Inch → <span class="ui-mono">RTC103-6090<\/span> <small class="muted">auto<\/small> <span class="err" data-bk-clash>✕ already a listing of ours/.test(h), (h.match(/data-bk-rows>[^]{0,500}/) || [''])[0]);
  bk(C, { bk: 'open', bkI: b2 }); h = step2();
  ok('White · 60x60 → RTC102-6060 = the CPC listing RTC-102-6060 (the other brand): red too', /White · 60x60 Inch → <span class="ui-mono">RTC102-6060<\/span>[^<]*<small class="muted">auto<\/small> <span class="err" data-bk-clash>✕ already a listing of ours/.test(h));
  ok('…the closed blocks carry ⚠', (h.match(/title="Something to look at in this block">⚠/g) || []).length >= 2);
  C.HEALTH.SP.rows.pop(); C.HEALTH.CPC.rows.pop();
  // a SKU typed for White 60x60 = Black 60x60's → both red, each naming the other's block
  C.ffSkuTyped('white|60x60', 'RTC-101-6060');
  h = step2();
  ok('a typed SKU the same as block 1\'s row: "✕ the same SKU as block 1 (Black · 60x60 Inch)"', /White · 60x60 Inch → <span class="ui-mono">RTC-101-6060<\/span> <span class="err" data-bk-clash>✕ the same SKU as block 1 \(Black · 60x60 Inch\)/.test(h), (h.match(/data-bk-rows>[^]{0,500}/) || [''])[0]);
  ok('…Check rows blocks it (duplicate SKU error)', (C.ffCheck(), C.getFF().checked.errs.some(e => /RTC-101-6060/.test(e.sku || '') || /RTC-101-6060/.test(e.msg))), C.getFF().checked.errs.slice(0, 3));
  C.ffSkuTyped('white|60x60', '');

  console.log('== the theme follows the rows ==');
  bk(C, { bk: 'del', bkI: b3 });
  bk(C, { bk: 'z', bkI: b1, bkK: '60x90' }); bk(C, { bk: 'z', bkI: b1, bkK: '60x120' });
  ok('Black 60x60 + White 60x60: only the colour varies → COLOR', sum().length === 2 && C.ffTheme(THEMES) === 'COLOR', [sum(), C.ffTheme(THEMES)]);
  bk(C, { bk: 'del', bkI: b2 });
  bk(C, { bk: 'zall', bkI: b1 });
  ok('Black × 3 sizes only: only the size varies → SIZE', sum().length === 3 && C.ffTheme(THEMES) === 'SIZE', [sum(), C.ffTheme(THEMES)]);
  bk(C, { bk: 'zall', bkI: b1 });
  ok('"none": block 1 with no size → no rows; step 3 says what is missing', kids().length === 0 && /Pick a colour and a size in a block/.test(strip(step3())), strip(step3()).slice(0, 300));
  ok('…no page error so far', !C.errors.length, C.errors);

  console.log('== EXISTING LISTING: the family (CPC-RT-P: Autumn Vine 90 Round = CPC043-6R, Sage Garden 90 Round = CPC031-6R) ==');
  const E = await setup({ tab: 'clone' });
  const eKids = () => (E.getFF().memo.k = '', E.ffRows().filter(r => !r.parent && !r.imp));
  const eSum = () => eKids().map(r => `${r.colour}|${r.size}|${r.sku}`);
  E.getCL().step = 2; E.getCL().src = 'CPC043-6R';
  await E.clClone('CPC043-6R'); await wait(20);
  Object.assign(E.cwWb(), { brandName: 'CPC', product: 'Tablecloth', material: '100% Cotton', colours: 'Autumn Vine = 043\nSage Garden = 031\nRose = 050', sizes: '90 Round\n60 Round', price: '54.99' });
  E.cwSync();
  const fam = E.bkFamily();
  ok('the family: both children Sellora holds (the copied SKU and its sibling)', fam.size === 2 && [...fam.values()].map(m => m.sku).sort().join(' ') === 'CPC031-6R CPC043-6R', [...fam.values()]);
  ok('All combinations: 3 × 2 = 6 pairs, the 2 the family has skipped → 4 rows', JSON.stringify(eSum()) === JSON.stringify(['Autumn Vine|60 Round|CPC043-4R', 'Sage Garden|60 Round|CPC031-4R', 'Rose|90 Round|CPC050-6R', 'Rose|60 Round|CPC050-4R']), eSum());
  ok('…skipped: Autumn Vine · 90 Round (CPC043-6R), Sage Garden · 90 Round (CPC031-6R)', E.bkSkipped().map(x => x.m.sku).join(' ') === 'CPC043-6R CPC031-6R', E.bkSkipped());
  E.clDraw(); h = E.el('clPane').innerHTML;
  ok('step 2: "Already in the family (2)" read only, and the skipped pairs greyed', /data-bk-fam open><summary>Already in the family \(2\)/.test(h) && /Autumn Vine · 90 Inch Round → <span class="ui-mono">CPC043-6R/.test(h) && /data-bk-skip>Skipped — already in the family: <span>Autumn Vine · 90 Inch Round <span class="ui-mono">\(CPC043-6R\)/.test(h), strip(h).slice(0, 2000));
  ok('…"3 colours × 2 sizes = 4 rows (2 already in the family)"', /3 colours × 2 sizes = 4 rows \(2 already in the family\)/.test(strip(h)), strip(h));
  E.getCL().step = 3; E.clDraw(); h = E.el('clPane').innerHTML;
  ok('step 3: the rows list greys the 2 skipped pairs (not rows)', (h.match(/data-bk-skiprow>/g) || []).length === 2 && /— Autumn Vine · 90 Inch Round — already in the family/.test(strip(h)), (h.match(/data-ff-order>[^]{0,900}/) || [''])[0]);
  E.getCL().step = 2;
  E.bkSetOn(true);
  const e1 = E.ffS().blocks[0].id;
  ok('blocks: block 1 = Autumn Vine (the first colour), no size ticked (2 sizes typed)', JSON.stringify(E.ffS().blocks[0].colours) === '["autumn vine"]' && !E.ffS().blocks[0].sizes.length && eKids().length === 0, E.ffS().blocks);
  E.bkToggle(e1, 'z', E.bkZKey('90 Round')); E.bkToggle(e1, 'z', E.bkZKey('60 Round'));
  ok('…both sizes clicked → 90 Round is the family\'s (skipped), 60 Round is new → 1 row', JSON.stringify(eSum()) === JSON.stringify(['Autumn Vine|60 Round|CPC043-4R']), eSum());
  E.clDraw(); h = E.el('clPane').innerHTML;
  ok('…under block 1: "Autumn Vine · 90 Inch Round → already in the family (CPC043-6R) — skipped", greyed', /<li class="is-fam" data-bk-famrow>Autumn Vine · 90 Inch Round → already in the family <span class="ui-mono">\(CPC043-6R\)<\/span> — skipped/.test(h), (h.match(/data-bk-rows>[^]{0,600}/) || [''])[0]);
  ok('…its one line says why: "Autumn Vine · 90 Inch Round, 60 Inch Round · 1 row · 1 already in the family"', /data-bk-sum>Autumn Vine · 90 Inch Round, 60 Inch Round · 1 row · 1 already in the family</.test(h), (h.match(/data-bk-sum>[^<]*/) || [''])[0]);
  E.bkAdd(); const e2 = E.ffS().blocks[1].id;
  E.bkToggle(e2, 'z', E.bkZKey('90 Round'));
  E.bkAdd(); const e3 = E.ffS().blocks[2].id;
  E.bkToggle(e3, 'z', E.bkZKey('90 Round')); E.bkToggle(e3, 'z', E.bkZKey('60 Round'));
  ok('Sage Garden × 90 Round (the family\'s) = no row; Rose × 2 = 2 rows → 3 rows, only new pairs', JSON.stringify(eSum()) === JSON.stringify(['Autumn Vine|60 Round|CPC043-4R', 'Rose|90 Round|CPC050-6R', 'Rose|60 Round|CPC050-4R']), eSum());
  ok('…skipped: 2 (Autumn Vine 90, Sage Garden 90); no page error', E.bkSkipped().length === 2 && !E.errors.length, [E.bkSkipped().length, E.errors]);
  // the family has every pair typed → nothing to make: said, never a row made twice
  E.bkToggle(e1, 'z', E.bkZKey('60 Round')); E.bkDel(e3);
  ok('every pair already in the family: 0 rows, "Pick a colour and a size in a block" in step 3', eKids().length === 0 && /Pick a colour and a size/.test(E.cwBkNeed()), E.cwBkNeed());
  E.bkSetOn(false);
  E.cwWb().colours = 'Autumn Vine = 043'; E.cwWb().sizes = '90 Round'; E.cwSync();
  ok('All combinations, only the copied SKU\'s own colour + size: 0 rows, "Every colour + size typed is already in the family"', eKids().length === 0 && /already in the family/.test(E.cwBkNeed()), [eSum(), E.cwBkNeed()]);
  ok('New listing tab: no family, never skipped', C.bkFamily().size === 0);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
