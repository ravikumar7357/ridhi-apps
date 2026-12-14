/* Create Listing — EACH ROW'S OWN TEXT (11 Dec 2026, 2nd, src/app/listing/row-text.js):
 *   the text is written once (✨ Mix / Prepare from our rules / Follow the family — NOT changed), each row gets its own colour + size by our
 *   rules (no AI call per row); only what we sell is mentioned (a size list → the row's colour's sizes, a sentence naming another colour or
 *   a size we do not sell → our own sentence; the parent: "Available in Green: … ; Blue: …"); every row's text through the step 2 checks
 *   ("Text" warnings + a "Text ✓ / ⚠ N" mark); ✨ Rewrite the failing sentences — only on a click, its cost first (mix_rewrite).
 *   node tests/create-row-text-test.js */
const { setup } = require('./stock-import-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 1200) : '')); } };
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const bk = (C, d) => C.bkClick({ dataset: d, disabled: false });

// the AI (mocked): its status (tasks, prices) and mix_rewrite — as create-mix-test.js
const AIR = { calls: [], tasks: null, rewrite: null };
const TASKS = ['title', 'bullets', 'description', 'kw', 'new_listing', 'follow_family', 'mix_rewrite'];
const aiFetch = async url => {
  const q = Object.fromEntries(new URL(String(url)).searchParams.entries());
  if (q.task === 'status') return { text: async () => JSON.stringify({ ok: true, ready: true, monthUsd: 1, limitUsd: 80, tasks: AIR.tasks || TASKS, price: { main: [2, 10, 0.1], fast: [0.1, 0.5, 0.01] } }) };
  if (!q.task) return { text: async () => '{"ok":false}' };
  AIR.calls.push(q);
  let result = {};
  if (q.task === 'mix_rewrite') { const d = JSON.parse(q.d); result = { items: d.items.map(x => ({ id: x.id, text: AIR.rewrite ? AIR.rewrite(x, d) : 'It pairs well with candles and fresh flowers.' })) }; }
  return { text: async () => JSON.stringify({ ok: true, task: q.task, result, model: 'claude-haiku-5-5', costUsd: 0.001, monthUsd: 1, limitUsd: 80 }) };
};
const COLOURS = ['Green', 'Blue', 'Red'];
const wordIn = (t, w) => new RegExp(`(^|[^A-Za-z])${w}(?=$|[^A-Za-z])`).test(t);
const allText = c => [c.title, ...(c.bullets || []), c.desc, c.hl, c.kw].join(' \n ');

(async () => {
  const C = await setup({ tab: 'new', fetch: aiFetch });
  const s = () => C.ffS();
  const kids = () => (C.getFF().memo.k = '', C.ffRows().filter(r => !r.parent && !r.imp));
  const rowOf = (c, z) => kids().find(r => r.colour === c && r.size === z);
  const fresh = () => { C.getFF().memo.k = ''; C.getFF().cmemo.clear(); C.getRX().chk.clear(); };

  console.log('== 3 colours × 6 sizes, blocks with 3 / 2 / 1 sizes = 6 rows ==');
  Object.assign(C.cwWb(), { brandName: 'Ridhi', product: 'Tablecloth', material: '100% Cotton', colours: 'Green = 709\nBlue = 310\nRed = 410', sizes: '60x60\n60x90\n60x120\n60x150\n70 Round\n90 Round', price: '39.99', design: 'Marigold' });
  C.cwSync(); await C.cnGenerate({ rules: true }); await C.cnUse();
  const L = C.getCL();
  ok('the text is written once, for the first colour and size (Green 60x60)', L.colour === 'Green' && /60x60/.test(L.size) && /Green/.test(L.title) && L.bullets.length >= 5, [L.colour, L.size, L.title]);
  // BEFORE: today's per-row text (All combinations; the new guard off) — to prove the writing is not changed
  C.getRX().off = true; fresh();
  const before = {};
  kids().forEach(r => { before[r.colour + '|' + r.size] = C.ffContent(r); });
  C.getRX().off = false; fresh();
  C.bkSetOn(true);
  const [g] = s().blocks.map(b => b.id);
  ['60x60', '60x90', '60x120'].forEach(z => bk(C, { bk: 'z', bkI: g, bkK: C.bkZKey(z) }));
  bk(C, { bk: 'add' }); const b = s().blocks[1].id;
  ['60x90', '70 Round'].forEach(z => bk(C, { bk: 'z', bkI: b, bkK: C.bkZKey(z) }));
  bk(C, { bk: 'add' }); const r3 = s().blocks[2].id;
  bk(C, { bk: 'z', bkI: r3, bkK: C.bkZKey('90 Round') });
  const pairs = kids().map(r => `${r.colour}|${r.size}`);
  ok('6 rows: Green × 60x60, 60x90, 60x120 · Blue × 60x90, 70 Round · Red × 90 Round', JSON.stringify(pairs) === JSON.stringify(['Green|60x60', 'Green|60x90', 'Green|60x120', 'Blue|60x90', 'Blue|70 Round', 'Red|90 Round']), pairs);
  const sold = C.rxSold();
  ok('what we sell, per colour: Green 3 sizes, Blue 2, Red 1', [...sold.by.values()].map(v => `${v.colour}:${[...v.sizes.keys()].join(',')}`).join(' ') === 'Green:60x60,60x90,60x120 Blue:60x90,70r Red:90r', [...sold.by.values()].map(v => [v.colour, [...v.sizes.keys()]]));

  console.log('== each row: its own colour + size; the writing is not changed ==');
  kids().forEach(r => {
    const c = C.ffContent(r), others = COLOURS.filter(x => x !== r.colour);
    const zt = /round/i.test(r.size) ? `${parseInt(r.size, 10)} Inch` : `${r.size} Inch`;
    ok(`${r.colour} ${r.size}: its title has its colour 2nd and its size at the end ("${c.title}")`, new RegExp(`^Ridhi ${r.colour} `).test(c.title) && c.title.endsWith(zt) && !others.some(o => wordIn(c.title, o)), c.title);
  });
  const sameAsBefore = kids().filter(r => { const a = before[r.colour + '|' + r.size], c = C.ffContent(r); return a && a.title === c.title && JSON.stringify(a.bullets) === JSON.stringify(c.bullets) && a.desc === c.desc && a.kw === c.kw && a.hl === c.hl; });
  ok('the house text has nothing to take out: every row\'s title, bullets, description, keywords and highlights are EXACTLY today\'s', sameAsBefore.length === 6, kids().filter(r => !sameAsBefore.includes(r)).map(r => r.key));
  const g60 = C.ffContent(rowOf('Green', '60x60'));
  ok('…the first row (Green 60x60) is the chosen text itself — the same title and bullets', g60.title === L.title && JSON.stringify(g60.bullets) === JSON.stringify(L.bullets.map(x => String(x).trim()).filter(Boolean)), [g60.title, L.title]);
  const b70 = C.ffContent(rowOf('Blue', '70 Round')), b70was = before['Blue|70 Round'];
  console.log('\n  BEFORE (today) — Blue 70 Round:\n    ' + b70was.title + '\n    ' + b70was.bullets.join('\n    '));
  console.log('  AFTER (this change) — Blue 70 Round:\n    ' + b70.title + '\n    ' + b70.bullets.join('\n    ') + '\n');
  ok('…Blue 70 Round: the same headings, in the same order, the same sentences', JSON.stringify(b70.bullets.map(x => x.split(' - ')[0])) === JSON.stringify(b70was.bullets.map(x => x.split(' - ')[0])) && b70.bullets.join() === b70was.bullets.join());

  console.log('== only what we sell is mentioned ==');
  // sentences the text may carry (a Reference's format, Follow the family, an AI answer): a size list, other colours, a size we never sell
  L.bullets = L.bullets.slice();
  L.bullets[0] = L.bullets[0].replace(/\s*$/, ' Choose from 60x60, 60x90, 60x120 and 60x150 inch sizes.');
  L.bullets[1] = L.bullets[1].replace(/\s*$/, ' Also available in Red and Blue.');
  L.desc = L.desc + '\n\nThe 60x150 size seats 8 people for dinner.';
  fresh();
  const leakFree = [];
  kids().forEach(r => {
    const c = C.ffContent(r), others = COLOURS.filter(x => x !== r.colour), t = allText(c);
    const own = (sold.by.get(r.colour.toLowerCase()) || { sizes: new Map() }).sizes;
    const zs = C.rxSizesIn([c.title, ...c.bullets, c.desc, c.hl].join(' \n '));
    const bad = zs.filter(z => !own.has(z.key)).map(z => z.text).concat(others.filter(o => wordIn(t, o)));
    if (!bad.length && !/60x150/.test(t)) leakFree.push(r.key);
    else console.log('   ', r.colour, r.size, 'still names', bad, /60x150/.test(t) ? '60x150' : '');
  });
  ok('no row names another colour, a size its colour does not come in, or 60x150 (sold in no colour)', leakFree.length === 6, leakFree);
  const gl = C.ffContent(rowOf('Green', '60x90')), bl = C.ffContent(rowOf('Blue', '60x90')), rl = C.ffContent(rowOf('Red', '90 Round'));
  ok('the size list keeps its words, with each colour\'s own sizes: Green "Choose from 60x60, 60x90 and 60x120 inch sizes."', gl.bullets[0].includes('Choose from 60x60, 60x90 and 60x120 inch sizes.'), gl.bullets[0]);
  ok('…Blue "Choose from 60x90 Inch and 70 Inch Round sizes."', bl.bullets[0].includes('Choose from 60x90 Inch and 70 Inch Round sizes.'), bl.bullets[0]);
  ok('…Red (one size): the list sentence names only its own size', !/Choose from .*(60x|70)/.test(rl.bullets[0]) && C.rxSentLeaks(rl.bullets[0], rowOf('Red', '90 Round')).length === 0, rl.bullets[0]);
  ok('"Also available in Red and Blue." taken out of every row, refilled from our own sentences (bullet 2 still 300+ characters)', kids().every(r => !/Also available in/.test(C.ffContent(r).bullets[1]) && C.ffContent(r).bullets[1].length >= 300), kids().map(r => C.ffContent(r).bullets[1].length));
  ok('…the row says what changed ("taken out — names Red (not this row\'s colour)")', (bl.fixed || []).some(x => /bullet 2: .*taken out — names Red \(not this row's colour\)/.test(x)), bl.fixed);
  const P = C.ffContent(C.ffRows()[0]);
  const AV = 'Available in Green: 60x60, 60x90 and 60x120 Inch; Blue: 60x90 Inch and 70 Inch Round; Red: 90 Inch Round.';
  ok('the PARENT: sizes per colour, only the ones each colour comes in — in the bullets and the description', C.rxAvailLine() === AV && P.bullets.some(x => x.includes(AV)) && P.desc.includes(AV), [C.rxAvailLine(), P.bullets[0], P.desc.slice(0, 300)]);
  ok('…its size list = every size we sell ("60x60, 60x90, 60x120, 70 Inch Round and 90 Inch Round"), never 60x150', /Choose from 60x60 Inch, 60x90 Inch, 60x120 Inch, 70 Inch Round and 90 Inch Round sizes\./.test(P.bullets[0]) && !/60x150/.test(allText(P)), P.bullets[0]);
  ok('…the parent names no single colour or size outside those lines', P.bullets.map(x => C.fyHead(x) ? C.fyHead(x).body : x).concat(P.desc).every(t => t.split(/(?<=[.!?])\s+/).every(x => !C.rxSentLeaks(x, { parent: true }).length)), P.bullets);

  console.log('== checks per row (Check rows, "Text") ==');
  fresh(); C.ffCheck();
  let warns = C.getFF().checked.warns.filter(w => w.col === 'Text');
  // (13 Dec 2026) never cut by itself: a bullet over 450 (the size list made bullet 1 longer) → "Shorten" in Check rows, one click for every row
  ok('a bullet over 450 is never cut by itself: "Lengths: bullet 1 (N) not 300–450 characters" with [Shorten]', warns.length > 0 && warns.every(w => /^Lengths: bullet 1 \(\d+\) not 300–450 characters$/.test(w.msg) && w.act && w.act.fit && w.act.fit.some(a => a.k === 'bshort')), warns.map(w => w.sku + ': ' + w.msg));
  C.ffClick({ dataset: { ff: 'fit', ffV: 'bshort' } });
  fresh(); C.ffCheck();
  warns = C.getFF().checked.warns.filter(w => w.col === 'Text');
  ok('…[Shorten] clicked → every row\'s text passes every check: no "Text" warning', warns.length === 0 && kids().every(r => C.ffContent(r).bullets[0].length <= 450), warns);
  L.getStep = null; L.step = 3; C.clDraw(); let h = C.el('clPane').innerHTML;
  ok('…each row carries "Text ✓" in step 3', (h.match(/data-rx-tag[^>]*>Text ✓/g) || []).length === 6, (h.match(/data-rx-tag[^<]*/g) || []).slice(0, 3));
  ok('…no ✨ rewrite button (nothing fails)', !/data-rx-fix/.test(h));
  // a row edited by hand to name another colour → a warning, its mark, the button with its cost; the AI is never called by itself
  const k70 = rowOf('Blue', '70 Round').key, c70 = C.ffContent(rowOf('Blue', '70 Round'));
  s().over[k70] = Object.assign({}, s().over[k70], { bullets: c70.bullets.slice(0, 4).concat([c70.bullets[4] + ' It looks lovely with our Green napkins.']) });
  fresh(); C.ffCheck();
  warns = C.getFF().checked.warns.filter(w => w.col === 'Text');
  ok('a row naming another colour: "Bullet 5: names Green (not this row\'s colour)" on that row only', warns.length === 1 && warns[0].key === k70 && /^Bullet 5: names Green \(not this row's colour\)$/.test(warns[0].msg), warns);
  C.clDraw(); h = C.el('clPane').innerHTML;
  ok('…its mark "Text ⚠ 1", the other 5 rows "Text ✓"', (h.match(/data-rx-tag[^>]*>Text ⚠ 1/g) || []).length === 1 && (h.match(/data-rx-tag[^>]*>Text ✓/g) || []).length === 5);
  const btn = (h.match(/<div class="rx-fix" data-rx-fix>[^]*?<\/div>/) || [''])[0];
  ok('…"✨ Rewrite the failing sentences" with its cost first: "1 sentence in 1 row — about $…, one small question per row; only when you click"', /data-rx="fix"/.test(btn) && !/disabled/.test(btn) && /1 sentence in 1 row — (about \$[0-9.]+|under \$0\.01), one small question per row; only when you click/.test(strip(btn)), strip(btn));
  ok('…never automatic: no AI call yet', !AIR.calls.some(q => q.task === 'mix_rewrite'), AIR.calls.map(q => q.task));
  ok('step 2 says the rows cost no AI: "each of the 6 rows gets its own colour and size from it by our rules — no extra AI cost per row"', (L.step = 2, C.clDraw(), /each of the 6 rows gets its own colour and size from it by our rules — no extra AI cost per row/.test(strip(C.el('clPane').innerHTML))), strip(C.el('clPane').innerHTML).slice(0, 400));
  L.step = 3;
  // an answer that still fails a check is not used
  AIR.rewrite = () => 'It looks lovely with our Red napkins.';
  let res = await C.rxFix();
  ok('✨ clicked, the answer still names another colour: not used, said', res.n === 0 && /still failed a check/.test(C.getFF().msg) && /Green napkins/.test(s().over[k70].bullets[4]), [res, C.getFF().msg]);
  const q1 = AIR.calls.filter(q => q.task === 'mix_rewrite').pop(), d1 = JSON.parse(q1.d);
  ok('…one small question for the row: the sentence, what to leave out (Green), the row\'s own colour and size', d1.items.length === 1 && /Green napkins/.test(d1.items[0].text) && d1.items[0].drop.includes('Green') && d1.ours.colour === 'Blue' && d1.ours.size === '70 Round', d1);
  AIR.rewrite = null;
  res = await C.rxFix();
  warns = C.getFF().checked.warns.filter(w => w.col === 'Text');
  ok('✨ again, a good answer: the sentence rewritten in that row only, checked again → no warning', res.n === 1 && !/Green/.test(s().over[k70].bullets[4]) && /candles and fresh flowers/.test(s().over[k70].bullets[4]) && warns.length === 0, [res, s().over[k70].bullets[4], warns]);
  ok('…its heading and other sentences kept', s().over[k70].bullets[4].startsWith(c70.bullets[4].split(' - ')[0] + ' - ') && s().over[k70].bullets[4].includes(c70.bullets[4].split(' - ')[1].slice(0, 60)));
  ok('…no page error', !C.errors.length, C.errors);

  console.log('== the backend without mix_rewrite: the button greyed, said why ==');
  AIR.tasks = TASKS.filter(t => t !== 'mix_rewrite');
  const D = await setup({ tab: 'new', fetch: aiFetch });
  Object.assign(D.cwWb(), { brandName: 'Ridhi', product: 'Tablecloth', material: '100% Cotton', colours: 'Green = 709\nBlue = 310', sizes: '60x60\n60x90', price: '39.99', design: 'Marigold' });
  D.cwSync(); await D.cnGenerate({ rules: true }); await D.cnUse();
  const dk = D.ffRows().find(r => !r.parent && r.colour === 'Blue' && r.size === '60x90'), dc = D.ffContent(dk);
  D.ffS().over[dk.key] = { bullets: dc.bullets.concat([]).map((x, i) => (i === 1 ? x + ' Also in Green.' : x)) };
  D.getFF().memo.k = ''; D.ffCheck(); D.getCL().step = 3; D.clDraw();
  const btn2 = (D.el('clPane').innerHTML.match(/<div class="rx-fix" data-rx-fix>[^]*?<\/div>/) || [''])[0];
  ok('"✨ Rewrite the failing sentences" greyed: "AI comes after the backend update"', /data-rx="fix"[^>]*disabled/.test(btn2) && /AI comes after the backend update/.test(strip(btn2)), strip(btn2));
  AIR.tasks = null;

  console.log('== EXISTING LISTING: the family\'s colours and sizes count as sold ==');
  const E = await setup({ tab: 'clone' });
  E.getCL().step = 2; E.getCL().src = 'CPC043-6R';
  await E.clClone('CPC043-6R');
  Object.assign(E.cwWb(), { brandName: 'CPC', product: 'Tablecloth', material: '100% Cotton', colours: 'Autumn Vine = 043\nSage Garden = 031\nRose = 050', sizes: '90 Round\n60 Round', price: '54.99' });
  E.cwSync();
  E.bkSetOn(true);
  const e1 = E.ffS().blocks[0].id;
  E.bkToggle(e1, 'z', E.bkZKey('60 Round'));
  E.bkAdd(); E.bkAdd(); const e3 = E.ffS().blocks[2].id;
  E.bkToggle(e3, 'z', E.bkZKey('90 Round')); E.bkToggle(e3, 'z', E.bkZKey('60 Round'));
  E.getFF().memo.k = '';
  const eRows = E.ffRows().filter(r => !r.parent);
  ok('rows: Autumn Vine 60 Round, Rose 90 Round, Rose 60 Round (the family\'s 2 skipped)', eRows.map(r => `${r.colour}|${r.size}`).join(' ') === 'Autumn Vine|60 Round Rose|90 Round Rose|60 Round', eRows.map(r => `${r.colour}|${r.size}`));
  ok('sold = the rows + the family: Autumn Vine 90 + 60 Round, Sage Garden 90 Round, Rose 90 + 60 Round', E.rxAvailLine() === 'Available in Autumn Vine: 90 Inch Round and 60 Inch Round; Sage Garden: 90 Inch Round; Rose: 90 Inch Round and 60 Inch Round.', E.rxAvailLine());
  const eBad = eRows.map(r => { const c = E.ffContent(r), t = allText(c); return ['Autumn Vine', 'Sage Garden', 'Rose'].filter(x => x !== r.colour && new RegExp(`\\b${x}\\b`).test(t)); });
  ok('…no row names another colour of the family', eBad.every(x => !x.length), eBad);
  ok('…no page error', !E.errors.length, E.errors);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
