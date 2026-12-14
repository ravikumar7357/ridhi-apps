/* Create Listing — "Follow the family" (src/app/listing/family-format.js, 2 Dec 2026): a new child written in its family's format — the
 * same bullet headings (text, style, order), sentences and description; only its own colour, size and shape. Real Listing Rules, listing
 * cache reader, AI file and Create Listing in a stub page; the backend mocked (?cache=, ?ai=ask) — no Amazon, no Claude, nothing sent.
 *   1 a parent with 6 children whose bullets use SIZE: / MATERIAL: / INCLUDES: / CARE: / DESIGN: (CAPS + colon) and one odd sibling
 *     ("Size –" …); the new child Rust Orange 90x60, copied from the ODD sibling → the family's 5 headings, order, style; its own colour /
 *     size; no sibling's colour or size; within the limits;
 *   2 the siblings disagree → the majority chosen ("6 of 7 children"), the other shown, "Use RTC308-12080 as the model" works;
 *   3 the AI (follow_family) answer with a changed heading → rejected, our rules used; a good one kept; an older backend (no follow_family):
 *     its bullets with other headings replaced by the family's;
 *   4 New listing tab: 2 colours × 2 sizes → all 4 rows the same headings; a row's heading changed → "Apply this heading to all rows?" Yes
 *     / No; another child's colour in a row is flagged;
 *   5 ListingAI.gs follow_family: its facts, its answer checked (headings changed → refused).
 *   node tests/family-format-test.js */
const fs = require('fs'), path = require('path');
const { load } = require('./listing-rules-test.js');
// (5 Dec 2026, print method) the person answers Step 2 "How is it made?" for our hand block printed fixtures (never assumed by Sellora)
const pmYes = X => { X.cwWb().method = 'block'; return X; };

let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };
const H = 3600000;
const IST = ms => new Date(ms + 5.5 * H).toISOString().slice(0, 16).replace('T', ' ');
const A = sku => 'B0' + sku.replace(/[^A-Z0-9]/gi, '').toUpperCase().padEnd(8, 'X').slice(0, 8);
const strip = html => String(html).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
const wait = ms => new Promise(r => setTimeout(r, ms));

// the family: RTC305-P — six children in CAPS + colon, one odd sibling with "Title Case –"
const T = (c, shape, z) => `Ridhi ${c} Hand Block Print ${shape} Tablecloth ${z} Inch`;
const CAPS = (c, shape, z) => [
  `SIZE: ${z} Inch ${shape} — fits a dining table for six to eight people, with an even drop on every side.`,
  'MATERIAL: 100% cotton, soft and thick; hand block printed by artisans with carved wooden blocks.',
  `INCLUDES: 1 Tablecloth ${z} Inch — folded and ready to gift.`,
  'CARE: Machine wash cold with like colours; tumble dry low; iron warm.',
  `DESIGN: Marigold print in ${c} — goes with plain plates and with patterned ones.`];
const ODD = (c, shape, z) => [
  `Size – ${z} Inch ${shape}, fits a dining table for six to eight people.`,
  'Material – 100% cotton, hand block printed by artisans.',
  `Includes – 1 Tablecloth ${z} Inch.`,
  'Care – Machine wash cold; tumble dry low.',
  `Design – Marigold print in ${c}.`];
const DESC = (c, z) => `A ${c} tablecloth, ${z} inches, printed by hand on soft cotton with carved wooden blocks.\n\nMachine wash cold with like colours; tumble dry low.\n\nFrom Ridhi — hand block printed home textiles.`;
const KIDS = [
  ['RTC305-12080', 'Natural Sage', '120x80', 'Rectangle'], ['RTC305-9060', 'Natural Sage', '90x60', 'Rectangle'],
  ['RTC306-12080', 'Indigo Blue', '120x80', 'Rectangle'], ['RTC306-9060', 'Indigo Blue', '90x60', 'Rectangle'],
  ['RTC307-12080', 'Sage Garden', '120x80', 'Rectangle'], ['RTC307-70R', 'Sage Garden', '70', 'Round'],
  ['RTC308-12080', 'Moss Green', '120x80', 'Rectangle', true]].map(([sku, c, z, shape, odd]) => ({ sku, c, z, shape, odd,
  t: T(c, shape, z), bl: (odd ? ODD : CAPS)(c, shape, z), d: DESC(c, z), kw: `${shape.toLowerCase()} tablecloth ${c.toLowerCase()} hand block print table cover cotton`,
  va: { color: c, size: shape === 'Round' ? `${z} Inch Round` : z, item_shape: shape, material: 'Cotton', pattern: 'Floral' } }));
const PARENT = 'RTC305-P';
const OTHER_COLOURS = ['Natural Sage', 'Indigo Blue', 'Sage Garden', 'Moss Green'];

const AIR = { calls: [], status: 'ready', tasks: null, answer: {} };
const aiFetch = async url => {
  const q = Object.fromEntries(new URL(String(url)).searchParams.entries());
  if (q.task === 'status') return { text: async () => JSON.stringify(Object.assign({ ok: true, ready: AIR.status === 'ready', monthUsd: 1, limitUsd: 80 }, AIR.tasks ? { tasks: AIR.tasks } : {})) };
  AIR.calls.push(q);
  const fn = AIR.answer[q.task];
  const res = fn ? fn(q) : {};
  if (res && res.__fail) return { text: async () => JSON.stringify({ ok: false, reason: res.__fail }) };
  return { text: async () => JSON.stringify({ ok: true, task: q.task, result: res, why: 'x', model: 'claude-sonnet-5-5', costUsd: 0.01, monthUsd: 1, limitUsd: 80, style: null }) };
};
// o.noLive: no child is live (not buyable, no stock); o.small: RTC305-12080 and RTC306-12080 write their size smaller-first (80x120)
const SMALL = ['RTC305-12080', 'RTC306-12080'];
const smallOf = (o, k, v) => (o.small && SMALL.includes(k.sku) ? (Array.isArray(v) ? v.map(x => x.replace(/120x80/g, '80x120')) : String(v).replace(/120x80/g, '80x120')) : v);
// o.wrong: two children copied from a pillow listing by mistake — RTC305-12080's bullet 3, RTC306-9060's description
const PILLOW_B3 = 'INCLUDES: 1 pillow cover with a hidden zipper; pillow insert not included.';
const wrongBl = (o, k, bl) => (o.wrong && k.sku === 'RTC305-12080' ? bl.map((b, i) => (i === 2 ? PILLOW_B3 : b)) : bl);
const wrongD = (o, k, d) => (o.wrong && k.sku === 'RTC306-9060' ? d.replace('From Ridhi', 'This cushion cover closes with a zipper. From Ridhi') : d);
// o.xsell: every child's bullet 5 cross-sells the collection (a companion mention — never wrong); o.pillow: CPC002-5270 (a pillow listing
// put in this family by mistake) and two children whose bullet 3 describes a pillow cover — the same sentence
const XSELL5 = c => `DESIGN: Marigold print in ${c} — this tablecloth pairs beautifully with coordinating Cotton Print Club napkins, table runners, pillow covers and quilts.`;
const PILLOW_INC = 'INCLUDES: 1 pillow cover with a zipper closure for pillow insertion.';
const PILLOW_KID = { sku: 'CPC002-5270', c: 'Sand Beige', z: '18x18', shape: 'Square', t: 'Ridhi Sand Beige Hand Block Print Throw Pillow Cover 18x18 Inch',
  bl: ['SIZE: 18x18 Inch — these throw pillow covers are soft and fit an 18 inch insert.', 'MATERIAL: 100% cotton, soft and thick; hand block printed by artisans with carved wooden blocks.', PILLOW_INC,
    'CARE: Machine wash cold with like colours; tumble dry low; iron warm.', 'DESIGN: Marigold print in Sand Beige — goes with plain plates and with patterned ones.'],
  d: DESC('Sand Beige', '18x18'), kw: 'pillow cover sand beige', va: { color: 'Sand Beige', size: '18x18', item_shape: 'Square', material: 'Cotton' } };
const kidsOf = o => (o && o.pillow ? KIDS.concat([PILLOW_KID]) : KIDS);
const blOf = (o, k, bl) => {
  let out = bl;
  if (o.xsell) out = out.map((b, i) => (i === 4 ? XSELL5(k.c) : b));
  if (o.pillow && ['RTC306-9060', 'RTC307-12080'].includes(k.sku)) out = out.map((b, i) => (i === 2 ? PILLOW_INC : b));
  return out;
};
function cacheOf(at, o) {
  o = o || {};
  const items = {}, cat = {};
  kidsOf(o).forEach(k => {
    items[k.sku] = { sku: k.sku, asin: A(k.sku), b: 'SP', as: o.noLive ? 'DISCOVERABLE' : 'BUYABLE,DISCOVERABLE', pt: 'TABLECLOTH', t: smallOf(o, k, k.t), bl: blOf(o, k, wrongBl(o, k, smallOf(o, k, k.bl))), d: wrongD(o, k, smallOf(o, k, k.d)), hl: [], kw: k.kw, lvl: 'child', psku: PARENT, theme: 'COLOR/SIZE', itk: 'tablecloths',
      va: k.va, img: {}, iss: [], readAt: at, rs: 'Active', price: 40, ch: 'AMAZON_NA', rAt: at, fba: o.noLive ? 0 : 5, fyp: null, inSupReport: false, sup: null };
    cat[A(k.sku)] = { asin: A(k.sku), t: k.t, brand: '', img: {}, pa: [A(PARENT)], kids: [], theme: 'COLOR/SIZE', tattrs: [], vals: {}, bc: 'Home & Kitchen', rk: { main: null, sub: null }, aplus: null, readAt: at };
  });
  const meta = { v: 2, kind: 'full', startedAt: IST(at), finishedAt: IST(at), upTo: IST(at), lastFull: { finishedAt: IST(at), brands: ['SP', 'CPC'], gaveUp: [] }, hash: 'h9',
    parts: { listings: { SP: ['lmListings_SP_1_0'], CPC: ['lmListings_CPC_1_0'] }, catalog: { SP: ['lmCatalog_SP_1_0'], CPC: ['lmCatalog_CPC_1_0'] } } };
  return { lmMeta: meta, lmListings_SP_1_0: { b: 'SP', items }, lmCatalog_SP_1_0: { b: 'SP', items: cat }, lmListings_CPC_1_0: { b: 'CPC', items: {} }, lmCatalog_CPC_1_0: { b: 'CPC', items: {} } };
}
const memStore = () => { let v = null; return { get: async () => (v ? JSON.parse(JSON.stringify(v)) : null), put: async x => { v = JSON.parse(JSON.stringify(x)); }, del: async () => { v = null; } }; };
async function setup(o) {
  o = o || {};
  const now = Date.now(), tabs = cacheOf(now - H, o);
  let C;
  const posts = [], saved = {};
  const baCall = async q => {
    C.asked.push(q);
    if (q.cache) { const d = tabs[q.cache]; if (!d) throw new Error('nothing cached'); return { ok: true, name: q.cache, data: JSON.parse(JSON.stringify(d)) }; }
    if (q.lfix === 'get') return { ok: false, error: 'NOT_FOUND' };
    if (q.lfix === 'schema') return { ok: true, productType: 'TABLECLOTH', attrs: { _required: ['item_name'] } };
    return {};
  };
  C = load({ lm: true, ws: true, sp: true, fa: true, lh: true, ai: true, pr: true, cl: true, baCall,
    post: body => { posts.push(JSON.parse(JSON.stringify(body))); return { ok: true, previewOnly: !body.apply, submissionId: 'sub-' + body.sku }; },
    setDoc: async (ref, v) => { saved[ref.path] = JSON.parse(JSON.stringify(v)); }, getDoc: async ref => ({ exists: () => !!saved[ref.path], data: () => JSON.parse(JSON.stringify(saved[ref.path])) }),
    ctx: { imOnly() {}, leOnly() {}, leShow() {}, leListEnsure() {}, imListRender() {}, ME: { email: 'v@example.com' }, parentName: (b, asin, f) => f,
      fetch: aiFetch, API: { url: 'https://backend.test/exec', key: 'k' }, sessionStorage: { getItem: () => null, setItem() {} } } });
  C.asked = []; C.posts = posts; C.saved = saved;
  C.setHealthLoaded(true);
  C.LI_WS.stored = true;
  C.SP.log = []; C.FA.log = [];
  C.HEALTH.SP = { at: new Date(), rows: kidsOf(o).map(k => ({ brand: 'SP', sku: k.sku, asin: A(k.sku), parent: A(PARENT), title: k.t, qty: o.noLive ? 0 : 5, status: o.noLive ? 'Inactive' : 'Active', channel: 'AMAZON_NA', price: 40, aplus: true, aplusAt: now, checked: now,
    content: { titleLen: k.t.length, images: 8, bullets: 5, descLen: 300, title: k.t } })) };
  C.HEALTH.CPC = { at: new Date(), rows: [] };
  C.setCat('SP', Object.fromEntries(kidsOf(o).map(k => [k.sku, { subcat: 'Tablecloth', color: k.va.color, size: k.va.size }])));
  const mem = { copy: null };
  C.lmStoreUse({ get: async () => mem.copy, put: async c => { mem.copy = JSON.parse(JSON.stringify(c)); return true; } });
  await C.lmEnsure(); await C.lmRefresh();
  C.reset();
  C.clStoreUse(memStore());
  if (C.aiStatusCheck) await C.aiStatusCheck();
  return C;
}
const html = C => { C.clDraw(); return C.el('clPane').innerHTML; };
// copy a SKU, type the new child's colour / size / price, Prepare
async function newChild(C, src, colour, size) {
  await pmYes(C).clClone(src);
  Object.assign(C.getCL(), { colour, size, price: '39.99', sku: 'RTC309-9060' });
  await C.clPrepare();
  return C.getCL();
}
// (13 Dec 2026) …then "✨ AI write" (Prepare itself copies the model): the AI in the family's format
async function newChildAi(C, src, colour, size) { await newChild(C, src, colour, size); await C.clClick({ dataset: { cl: 'ai' } }); return C.getCL(); }
const headsOf = (C, bl) => C.fyHeadsOf(bl);
const FAM = ['SIZE:', 'MATERIAL:', 'INCLUDES:', 'CARE:', 'DESIGN:'];
// every text of a prepared child, in one string
const allText = L => [L.ai.title.text].concat(L.ai.bullets.text, [L.ai.desc.text, L.ai.kw.text]).join('\n');

(async () => {
  console.log('== the heading of a bullet (its exact text, style and the sentence after it) ==');
  {
    AIR.status = 'off';
    const C = await setup();
    const h = s => { const x = C.fyHead(s); return x ? [x.raw, x.style, x.body.slice(0, 12)].join('|') : null; };
    ok('"SIZE: 90x60 …" → SIZE: (CAPS)', h('SIZE: 90x60 Inch Rectangle — fits') === 'SIZE:|CAPS|90x60 Inch R', h('SIZE: 90x60 Inch Rectangle — fits'));
    ok('"Size – 120x80 …" → Size – (Title, dash)', h('Size – 120x80 Inch Rectangle, fits') === 'Size –|Title|120x80 Inch ', h('Size – 120x80 Inch Rectangle, fits'));
    ok('"📏 SIZE | …" → 📏 SIZE | (emoji, bar)', h('📏 SIZE | 120x80 Inch, fits six') === '📏 SIZE ||CAPS|120x80 Inch,', h('📏 SIZE | 120x80 Inch, fits six'));
    ok('"Hand block printed: …" (a lead phrase) → a heading; a plain sentence → none', h('Hand block printed: every piece differs') === 'Hand block printed:|Title|every piece ' && h('Pure cotton, soft and thick.') === null);
  }

  console.log('== 1 · the family learnt; the new child Rust Orange 90x60, copied from the ODD sibling, follows the family ==');
  let C;
  {
    AIR.status = 'off';
    C = await setup();
    await pmYes(C).clClone('RTC308-12080');
    Object.assign(C.getCL(), { colour: 'Rust Orange', size: '90x60', price: '39.99', sku: 'RTC309-9060' });
    const sk = C.fyFamily();
    ok('the family: 7 children of RTC305-P from the listing cache', sk && sk.n === 7 && C.fyKids().length === 7, sk && sk.n);
    // (13 Dec 2026) THE MODEL = the Copy-from SKU, always; the family's majority is a one-click offer, never automatic
    ok('the family learnt: "6 of 7" use SIZE: / MATERIAL: / INCLUDES: / CARE: / DESIGN: — the model is the Copy-from SKU RTC308-12080 (the majority offered, never automatic)', sk.groups[0].rows.length === 6 && sk.groups[0].heads.join(' ') === FAM.join(' ') && sk.model.m.sku === 'RTC308-12080' && !sk.picked, sk.groups[0].heads.join(' ') + ' / ' + sk.model.m.sku);
    ok('…two groups shown (the odd one apart)', sk.groups.length === 2 && sk.groups[1].rows.map(r => r.m.sku).join() === 'RTC308-12080');
    C.getCL().step = 2; C.setClWizard && C.setClWizard(true);
    let h = html(C);
    ok('step 2: the family card — the model named (the Copy-from SKU) and its breaks said, each with a fix in Check rows', /data-fy-card/.test(h) && /Model: RTC308-12080 \(Moss Green · 120x80\)/.test(strip(h)) && /Model: RTC308-12080 \(the Copy-from SKU\) — it breaks \d+ rules/.test(strip(h)), strip(h).slice(strip(h).indexOf('Follow the family'), strip(h).indexOf('Follow the family') + 400));
    ok('…the skeleton in plain words with the facts marked — the model\'s own: "Bullet 1 Size – {size} {shape} , fits …", "Bullet 5 Design – Marigold print in {colour}"', /Bullet 1 Size – \{size\} \{shape\} , fits a dining table/.test(strip(h)) && /Bullet 5 Design – Marigold print in \{colour\}/.test(strip(h)) && /<mark class="fy-f">\{size\}<\/mark>/.test(h),
      (strip(h).match(/Bullet 1[^]*?Bullet 2/) || [''])[0]);
    ok('…no "the copied SKU writes differently" note: the copied SKU IS the model', !/data-fy-src/.test(h));
    ok('…the options side by side: "1 of 7 children" ✓ the model (the copied one) · "6 of 7 children" with "Use RTC305-12080 as the model" (one click)', /data-fy-opts/.test(h) && /1 of 7 children RTC308-12080 Size – Material – Includes – Care – Design – ✓ the model/.test(strip(h)) && /data-fy="model" data-fy-v="RTC305-12080">Use RTC305-12080 as the model/.test(h), (strip(h).match(/The children do not all agree[^]{0,400}/) || [''])[0]);
    ok('…the switch "Follow the family format": ON by default (the parent has 7 live children)', /<input type="checkbox" data-fy-on checked> <b>Follow the family format<\/b>/.test(h) && /7 live children — on by default/.test(strip(h)) && C.fyOn() === true);
    C.setClWizard && C.setClWizard(false);
    // the offer clicked: the family's majority (RTC305-12080) is the model from now on
    C.fyClick({ dataset: { fy: 'model', fyV: 'RTC305-12080' } });
    ok('"Use RTC305-12080 as the model" (one click) → the model is RTC305-12080, picked; its headings SIZE: … DESIGN:', C.fyFamily().model.m.sku === 'RTC305-12080' && C.fyFamily().picked && C.fyFamily().heads.join(' ') === FAM.join(' '), C.fyFamily().model.m.sku);
    await C.clPrepare();
    const L = C.getCL();
    const bl = L.ai.bullets.text;
    ok('Prepare: the same 5 headings, in the same order, the same style (CAPS + colon)', headsOf(C, bl).join(' ') === FAM.join(' ') && bl.length === 5, headsOf(C, bl).join(' '));
    // (13 Dec 2026) the ditto: the model's own sentences word for word, only our values (colour, size, shape — and its seating) changed
    ok('…its own colour and size in the model\'s own sentences: SIZE: "90x60 Inch Rectangle — fits …", INCLUDES "1 Tablecloth 90x60 Inch — folded …", DESIGN "Marigold print in Rust Orange …"', /^SIZE: 90x60 Inch Rectangle — fits a dining table/.test(bl[0]) && bl[2] === 'INCLUDES: 1 Tablecloth 90x60 Inch — folded and ready to gift.' && bl[4] === 'DESIGN: Marigold print in Rust Orange — goes with plain plates and with patterned ones.', bl.join(' | '));
    ok('…seating from the seating table for its own size: 90x60 → "four to six people", in the model\'s words (its 120x80 "six to eight" never stays)', /for four to six people/.test(bl[0]) && !/six to eight/.test(bl.join(' ')), bl[0]);
    ok('…MATERIAL and CARE: the model\'s own sentences, word for word', bl[1] === CAPS('x', 'x', 'x')[1] && bl[3] === CAPS('x', 'x', 'x')[3] && bl.every(b => b.length <= 450), [bl[1], bl[3]].join(' | '));
    ok('…the title in the family\'s order with its own facts: "Ridhi Rust Orange Hand Block Print Rectangle Tablecloth 90x60 Inch"', L.ai.title.text === 'Ridhi Rust Orange Hand Block Print Rectangle Tablecloth 90x60 Inch', L.ai.title.text);
    ok('…the description: the model\'s own, its colour and size changed (under 800: Check rows offers "Add true sentences")', L.ai.desc.text === DESC('Rust Orange', '90x60'), L.ai.desc.text);
    const txt = allText(L);
    ok('NO other child\'s colour (Natural Sage, Indigo Blue, Sage Garden, Moss Green) in any field', OTHER_COLOURS.every(c => !new RegExp(c, 'i').test(txt)), OTHER_COLOURS.filter(c => new RegExp(c, 'i').test(txt)));
    ok('NO other child\'s size (120x80, 70) in any field', !/120 ?x ?80|80 ?x ?120|\b70\b/i.test(txt), txt.match(/120 ?x ?80|\b70\b/i));
    ok('within the limits: title ≤ 200, each bullet ≤ 500, search terms ≤ 249 bytes', L.ai.title.text.length <= 200 && bl.every(b => b.length <= 500) && Buffer.byteLength(L.ai.kw.text) <= 249);
    ok('…copied from the model (no AI); the message says so', AIR.calls.every(q => q.task === 'status') && L.ai.bullets.by === 'model' && /^Prepared from the model RTC305-12080: 4 of 4 texts — its own words, headings and order/.test(L.msg), L.msg);
    // FY_SHOW=1 node tests/family-format-test.js — the example: the model sibling's bullets and the new child's
    if (process.env.FY_SHOW) { const md = C.fyFamily().model.m; console.log(`\n  MODEL ${md.sku} (${md.va.color} ${md.va.size}):\n    ` + md.bl.join('\n    ') + `\n  ODD ${KIDS[6].sku} (copied):\n    ` + KIDS[6].bl.join('\n    ') + '\n  NEW Rust Orange 90x60:\n    ' + bl.join('\n    ') + '\n    title: ' + L.ai.title.text + '\n'); }
    C.clAiUseAll();
    ok('Use all: the boxes hold the family-format text', C.fyHeadsOf(L.bullets).join(' ') === FAM.join(' ') && L.title === 'Ridhi Rust Orange Hand Block Print Rectangle Tablecloth 90x60 Inch');
    // the rows of this new child (step 3): each against the family
    Object.assign(C.ffS(), { colours: 'Rust Orange', sizes: '90x60\n120x80', prefix: 'RTC', design: '309', parentSku: 'RTC309-P' }); C.ffMakeSkus();
    const rows = C.ffRows().filter(r => !r.parent);
    const chk = rows.map(r => C.fyRowCheck(r, C.ffRows()));
    ok('step 3 (Existing listing): both rows "Family format ✓" — 90x60 and 120x80 each with only their own size', chk.length === 2 && chk.every(x => x && x.ok), JSON.stringify(chk));
    const r120 = rows.find(r => /120x80/.test(r.size));
    ok('…each row\'s seating its own: the 120x80 row "eight to ten people", the 90x60 row "four to six"', /eight to ten people/.test(C.ffContent(r120).bullets[0]) && /four to six people/.test(C.ffContent(rows.find(r => r !== r120)).bullets[0]), C.ffContent(r120).bullets[0]);
    ok('…the line: "All 2 rows follow the family\'s format (…, 5 headings) ✓"', /All 2 rows follow the family's format \(RTC30[5-7]-[0-9R]+, 5 headings\) ✓/.test(strip(C.fyRowsLine(C.ffRows()))), strip(C.fyRowsLine(C.ffRows())));
    // the compare view: the new row next to the model and one more sibling, headings aligned, the facts marked
    const cmp = C.fyCompareHtml(rows[0], C.ffRows());
    ok('Compare with siblings: the new row next to the model and one more, one line per bullet, headings bold, facts marked', /Compare with siblings/.test(cmp) && (cmp.match(/<th>[^<]*\(model\)<\/th>/g) || []).length === 1 && (cmp.match(/<th>Bullet \d<\/th>/g) || []).length === 5
      && /<b class="fy-hd">SIZE:<\/b> <mark class="fy-f">90x60 Inch<\/mark>/.test(cmp) && /<mark class="fy-f">Rust Orange<\/mark>/.test(cmp), cmp.slice(0, 600));
  }

  console.log('== 2 · the siblings disagree: the majority, or a model picked ==');
  {
    C.fyClick({ dataset: { fy: 'model', fyV: 'RTC308-12080' } });
    const sk = C.fyFamily();
    ok('"Use RTC308-12080 as the model" → the model is RTC308-12080 (picked), its headings "Size – / Material – …"', sk.model.m.sku === 'RTC308-12080' && sk.picked && sk.heads.join(' ') === 'Size – Material – Includes – Care – Design –', sk.heads.join(' '));
    await C.clPrepare();
    const bl = C.getCL().ai.bullets.text;
    ok('Prepare again: its own text — "Size – 90x60 Inch Rectangle, fits …", "Design – Marigold print in Rust Orange."', C.fyHeadsOf(bl).join(' ') === 'Size – Material – Includes – Care – Design –' && /^Size – 90x60 Inch Rectangle, fits a dining table for four to six people/.test(bl[0]) && bl[4] === 'Design – Marigold print in Rust Orange.', bl.join(' | '));
    C.getCL().fyModel = ''; C.FY.memo.k = '';
    ok('…the pick undone → the Copy-from SKU again (RTC308-12080; the majority stays an offer)', C.fyFamily().model.m.sku === 'RTC308-12080' && !C.fyFamily().picked);
    C.fySetOn(false);
    ok('the switch turned OFF → the family is not followed (Prepare as before), and it stays so ("set by you")', !C.fyActive() && C.getCL().fyOn === false);
    C.fySetOn(true);
    // (2 Dec 2026) a family that writes "80x120": accepted as written — no "house style says 120x80" flag
    const f2 = C.fySkeleton([{ sku: 'X1', t: T('Plum', 'Rectangle', '80x120'), bl: CAPS('Plum', 'Rectangle', '80x120'), d: 'd', kw: '', va: { color: 'Plum', size: '80x120' } }], '');
    ok('a family that writes "80x120": accepted as written — no size flag at all', f2 && !('flags' in f2), JSON.stringify(f2 && f2.flags));
    C.getCL().fyModel = ''; C.FY.memo.k = '';
  }

  console.log('== 3 · ✨ AI: follow_family — a changed heading is rejected; an older backend\'s bullets kept to the family ==');
  {
    const good = q => { const d = JSON.parse(q.d); return { title: 'Ridhi Rust Orange Hand Block Print Rectangle Tablecloth 90x60 Inch', bullets: d.model.bullets.map((b, i) => i === 4 ? 'DESIGN: Marigold print in Rust Orange — a warm colour for cosy tables.' : b.replace(/120x80|90x60/g, '90x60').replace(/\b70 Inch Round\b/, '90x60 Inch Rectangle').replace(/Natural Sage|Indigo Blue|Sage Garden/g, 'Rust Orange')),
      description: 'A Rust Orange tablecloth, 90x60 inches, printed by hand.\n\nMachine wash cold.\n\nFrom Ridhi.', kw: 'rectangle tablecloth rust orange hand block print table cover cotton', highlights: 'Rust Orange · 90x60 Inch' }; };
    AIR.status = 'ready'; AIR.tasks = ['title', 'bullets', 'description', 'kw', 'follow_family'];
    AIR.answer.follow_family = q => { const g = good(q); g.bullets[2] = g.bullets[2].replace('INCLUDES:', 'Includes:'); return g; };
    let D = await setup();
    ok('the backend lists follow_family (its status answer) → aiHas', D.aiHas('follow_family'));
    AIR.calls.length = 0;
    let L = await newChildAi(D, 'RTC305-12080', 'Rust Orange', '90x60');
    const q = AIR.calls.find(x => x.task === 'follow_family');
    const d = q ? JSON.parse(q.d) : {};
    ok('ONE AI question, follow_family, with the skeleton\'s headings, the model\'s text and this child\'s facts (Rust Orange, 90x60 Inch, Rectangle) and the model\'s (was)', AIR.calls.length === 1 && d.heads.join(' ') === FAM.join(' ') && d.model.bullets.length === 5 && d.ours.colour === 'Rust Orange' && d.ours.size === '90x60 Inch' && d.ours.shape === 'Rectangle' && d.was.colour === 'Natural Sage', JSON.stringify(d).slice(0, 400));
    // (3 Dec 2026) the answer is judged bullet by bullet: the one with the wrong heading is written by our rules, the other 4 kept; said
    ok('an answer with bullet 3 "Includes:" (not "INCLUDES:") → THAT bullet written by our rules (the family\'s "INCLUDES:"), the other 4 the AI\'s; said', /1 of the AI's 5 bullets did not pass our checks/.test(L.fy.note) && /^INCLUDES: /.test(L.ai.bullets.text[2]) && C.fyHeadsOf(L.ai.bullets.text).join(' ') === FAM.join(' ') && /a warm colour for cosy/.test(L.ai.bullets.text[4]), L.fy.note);
    AIR.answer.follow_family = good;
    D = await setup();
    L = await newChildAi(D, 'RTC305-12080', 'Rust Orange', '90x60');
    ok('a good answer (the same headings, its own facts) → kept: ✨ AI, the family\'s headings', !L.fy.note && L.fy.by === 'ai' && L.ai.bullets.by === 'ai' && D.fyHeadsOf(L.ai.bullets.text).join(' ') === FAM.join(' ') && /a warm colour for cosy/.test(L.ai.bullets.text[4]) && /✨ AI/.test(L.msg), L.fy.note || L.msg);
    AIR.answer.follow_family = q => { const g = good(q); g.bullets[0] = g.bullets[0].replace('90x60', '120x80'); return g; };
    D = await setup();
    L = await newChildAi(D, 'RTC305-12080', 'Rust Orange', '90x60');
    ok('an answer that keeps the model\'s size (120x80) → rejected, our rules', /rejected: .*120x80/.test(L.fy.note || '') && L.ai.bullets.by === 'rules', L.fy.note);
    // an older backend: no follow_family in its status — the usual four questions, bullets with other headings → the family's
    AIR.tasks = ['title', 'bullets', 'description', 'kw'];
    AIR.answer.title = () => ({ title: 'Ridhi Rust Orange Hand Block Print Rectangle Tablecloth 90x60 Inch' });
    AIR.answer.bullets = () => ({ bullets: ['Size: 90x60 Inch Rectangle.', 'Material: cotton.', 'In the box: one tablecloth.', 'Care: wash cold.', 'Design: Rust Orange marigold.'] });
    AIR.answer.description = () => ({ description: 'A Rust Orange tablecloth, 90x60 inches.' });
    AIR.answer.kw = () => ({ kw: 'rectangle tablecloth rust orange cotton' });
    D = await setup();
    AIR.calls.length = 0;
    L = await newChildAi(D, 'RTC305-12080', 'Rust Orange', '90x60');
    ok('older backend: the usual questions (no follow_family); its bullets had other headings → replaced by the family\'s (our rules), said', !AIR.calls.some(x => x.task === 'follow_family') && AIR.calls.some(x => x.task === 'bullets')
      && L.ai.bullets.by === 'rules' && D.fyHeadsOf(L.ai.bullets.text).join(' ') === FAM.join(' ') && /The AI's bullets were not used: bullet 1 heading "Size:" vs family "SIZE:"/.test(L.fy.note) && L.ai.title.by === 'ai', L.fy.note);
    // (2 Dec 2026) a backend whose status lists NO tasks: no AI question at all — our rules, said, never left spinning
    AIR.tasks = null;
    D = await setup();
    AIR.calls.length = 0;
    L = await newChildAi(D, 'RTC305-12080', 'Rust Orange', '90x60');
    ok('a backend that lists no tasks: no AI question; every text by our rules, the family\'s headings; "Prepared by our rules (AI comes after the backend update)"; not busy', !AIR.calls.some(x => x.task !== 'status') && L.ai.bullets.by === 'rules' && L.ai.title.by === 'rules' && D.fyHeadsOf(L.ai.bullets.text).join(' ') === FAM.join(' ') && /Prepared by our rules \(AI comes after the backend update\)/.test(L.fy.note + ' ' + L.msg) && !L.busy, (L.fy.note || '') + ' | ' + L.msg + ' | ' + AIR.calls.map(x => x.task).join(','));
    AIR.status = 'off'; AIR.tasks = null;
  }

  console.log('== 4 · New listing tab: 2 colours × 2 sizes — every row the first child\'s format; a heading changed on one row ==');
  {
    const { setup: wsetup } = require('./stock-import-test.js');
    const N = await wsetup({ tab: 'new' });
    Object.assign(N.cwWb(), { method: 'block', brandName: 'CPC', product: 'Tablecloth', material: '100% Cotton', colours: 'Autumn Vine = 043\nRustic Brown = 040', sizes: '90x60\n120x80', price: '39.99', design: 'Marigold' });
    N.cwSync(); await N.cnGenerate(); await N.cnUse();
    N.getCL().step = 3;
    Object.assign(N.ffS(), { prefix: 'CPC', parentSku: 'CPC-P', exempt: true, fulfil: 'FBA' }); N.ffMakeSkus(); N.ffChanged(); await wait(10);
    const base = N.fyBase();
    const rows = () => N.ffRows().filter(r => !r.parent);
    ok('the first child\'s chosen text is the format: its headings', base && base.from === 'first' && base.heads.filter(Boolean).length >= 3, base && base.heads.join(' | '));
    ok('4 rows, every one the same headings as the first', rows().length === 4 && rows().every(r => N.fyHeadsOf(N.ffContent(r).bullets).join('|') === base.heads.join('|')));
    let h = (N.clDraw(), N.el('clPane').innerHTML);
    ok('step 3 says "All 4 rows follow the same format ✓"; each row\'s Check cell "⧉✓"', /All 4 rows follow the same format ✓/.test(strip(h)) && (h.match(/class="fy-tag is-ok"/g) || []).length === 4, (strip(h).match(/All \d rows[^✓]*✓|⚠ \d of \d rows[^—]*/) || [''])[0]);
    // one row's bullet 1 heading changed in its open panel → the question
    const r1 = rows()[1], b0 = N.ffContent(r1).bullets.slice();
    const head0 = N.fyHead(b0[0]).raw, newHead = head0.toUpperCase() === head0 ? 'Hand Printed:' : head0.toUpperCase();
    N.ffSelect(r1.key);
    N.ffInput({ dataset: { ffOver: 'bullets' }, value: [newHead + ' ' + N.fyHead(b0[0]).body].concat(b0.slice(1)).join('\n') });
    ok(`a row's bullet 1 heading "${head0}" → "${newHead}": "Apply this heading to all rows?"`, N.getFF().fyAsk && N.getFF().fyAsk.to === newHead && N.getFF().fyAsk.from === head0, JSON.stringify(N.getFF().fyAsk));
    h = (N.clDraw(), N.el('clPane').innerHTML);
    ok('…asked in the open row: Yes — every row / No — only this row', /data-fy-ask/.test(h) && /Apply this heading to all rows\?/.test(strip(h)) && /data-fy="all"/.test(h) && /data-fy="one"/.test(h));
    N.fyClick({ dataset: { fy: 'all' } });
    ok('Yes → every row\'s bullet 1 starts with the new heading; all 4 rows the same format ✓', rows().every(r => N.ffContent(r).bullets[0].startsWith(newHead + ' ')) && /All 4 rows follow the same format ✓/.test(strip(N.fyRowsLine(N.ffRows()))), rows().map(r => N.ffContent(r).bullets[0].slice(0, 24)).join(' | '));
    // another row: a heading changed, No → only that row, flagged
    const r2 = rows()[2], b2 = N.ffContent(r2).bullets.slice();
    const h2 = N.fyHead(b2[1]).raw, own = 'Fabric:';
    N.ffSelect(r2.key);
    N.ffInput({ dataset: { ffOver: 'bullets' }, value: b2.map((b, i) => (i === 1 ? own + ' ' + N.fyHead(b).body : b)).join('\n') });
    N.fyClick({ dataset: { fy: 'one' } });
    const x2 = N.fyRowCheck(rows()[2], N.ffRows());
    ok(`No → only that row keeps "${own}"; it is flagged as different ("bullet 2 heading "${own}" vs family "${h2}" (kept for this row)")`, !x2.ok && x2.msgs.some(m => m === `bullet 2 heading "${own}" vs family "${h2}" (kept for this row)`) && rows().filter((r, i) => i !== 2).every(r => N.ffContent(r).bullets[1].startsWith(h2)), x2.msgs.join(' | '));
    const chk = N.ffCheck();
    ok('Check rows: a warning (not an error) "Family format: bullet 2 heading …" for that row only', chk.warns.filter(w => /^Family format: bullet 2 heading "Fabric:"/.test(w.msg)).length === 1 && !chk.errs.some(e => /Family format/.test(e.msg)), chk.warns.filter(w => /Family/.test(w.msg)).map(w => w.sku + ' ' + w.msg).join(' | '));
    ok('…the line: "⚠ 1 of 4 rows differs …"; its Check cell "⧉⚠"', /⚠ 1 of 4 rows differs from the same format/.test(strip(N.fyRowsLine(N.ffRows()))) && /fy-tag is-bad/.test((N.clDraw(), N.el('clPane').innerHTML)));
    // another child's colour written into a row → flagged
    const r3 = rows()[3];
    N.ffSelect(r3.key);
    const other = rows().find(r => r.colour !== r3.colour);
    N.ffInput({ dataset: { ffOver: 'desc' }, value: `A ${other.colour} tablecloth for the table.` });
    const x3 = N.fyRowCheck(rows()[3], N.ffRows());
    ok(`another child's colour in a row ("${other.colour}" in ${r3.colour}'s description) → a warning, said once (11 Dec 2026, 2nd: the row's "Text" line — row-text.js)`, x3.leaks.some(l => l === `the description names ${other.colour} (another child's colour)`) && N.ffCheck().warns.some(w => w.key === r3.key && (/^Another child's fact: the description names/.test(w.msg) || w.msg === `The description: names ${other.colour} (not this row's colour)`)), x3.leaks.join(' | '));
    const cmpN = N.fyCompareHtml(rows()[0], N.ffRows());
    ok('Compare with siblings (New listing): the row next to two other rows', /Compare with siblings/.test(cmpN) && (cmpN.match(/<th>[A-Z0-9-]+<\/th>/g) || []).length === 2, cmpN.slice(0, 300));
  }

  console.log('== 6 · the switch: OFF by default when no child is live; OFF = exactly the old behaviour ==');
  {
    AIR.status = 'off';
    const D = await setup({ noLive: true });
    await pmYes(D).clClone('RTC308-12080');
    Object.assign(D.getCL(), { colour: 'Rust Orange', size: '90x60', price: '39.99', sku: 'RTC309-9060' });
    const h = (D.setClWizard(true), D.getCL().step = 2, html(D));
    ok('no live child → the switch OFF by default: "no live child — off by default"; the card says Off (no skeleton)', D.fyOn() === false && !D.fyActive() && /<input type="checkbox" data-fy-on> <b>Follow the family format<\/b>/.test(h) && /no live child — off by default/.test(strip(h)) && /data-fy-off/.test(h) && !/data-fy-skel/.test(h), strip(h).slice(strip(h).indexOf('Follow the family'), strip(h).indexOf('Follow the family') + 260));
    D.setClWizard(false);
    await D.clPrepare();
    const L = D.getCL();
    // the behaviour without a family: the Copy-from SKU's own text (13 Dec 2026, THE MODEL = the Copy-from SKU), only our values changed
    const E = await setup({ noLive: true });
    await pmYes(E).clClone('RTC308-12080');
    Object.assign(E.getCL(), { colour: 'Rust Orange', size: '90x60', price: '39.99', sku: 'RTC309-9060' });
    await E.clAiWrite({ prep: true, ditto: E.tmDittoSrc() });
    // (13 Dec 2026) no family followed → the Copy-from SKU's own words and headings ("Size – …"); no seating rewrite (that is the family's)
    ok('OFF: Prepare as without a family — the Copy-from RTC308-12080\'s own text ("Size – 90x60 Inch Rectangle, …", its headings and order), the same as Prepare without a family gives; no family note', !L.fy && JSON.stringify(['title', 'bullets', 'desc', 'kw'].map(f => L.ai[f].text)) === JSON.stringify(['title', 'bullets', 'desc', 'kw'].map(f => E.getCL().ai[f].text))
      && L.ai.bullets.text[0] === 'Size – 90x60 Inch Rectangle, fits a dining table for six to eight people.' && L.ai.bullets.text.length === 5 && L.ai.bullets.by === 'model' && /^Prepared from RTC308-12080's own text/.test(L.msg), L.ai.bullets.text.join(' | ') + ' / ' + L.msg);
    Object.assign(D.ffS(), { colours: 'Rust Orange', sizes: '90x60\n120x80', prefix: 'RTC', design: '309', parentSku: 'RTC309-P' }); D.ffMakeSkus();
    ok('OFF: step 3 has no family checks (no line, no mark, no warning) and the rows\' text is not changed by seating', D.fyRowsLine(D.ffRows()) === '' && D.ffRows().filter(r => !r.parent).every(r => D.fyRowCheck(r, D.ffRows()) === null) && D.fyBase() === null);
    D.fySetOn(true);
    ok('switched ON by the person → the family is followed', D.fyActive() && D.fyOn());
  }

  console.log('== 7 · seating by size (tablecloths): the table, the rewrite, "check seating line", editing it ==');
  {
    AIR.status = 'off';
    const D = await setup();
    const t = { '60x60': '2–4', '54x54': '2–4', '70x52': '4–6', '52x70': '4–6', '90x60': '4–6', '108x60': '6–8', '102x70': '6–8', '120x60': '8–10', '120x80': '8–10', '132x70': '10–12', '144x60': '10–12', '90 Inch Round': '4–6', '90 Round': '4–6', '120 Round': '8', '60 Round': '2–4', '72 Round': '4', '110 Round': '6–8', '132 Round': '8–10', '84x60': '', '70 Round': '' };
    const got = Object.fromEntries(Object.keys(t).map(z => [z, D.fySeatsFor(z)]));
    ok('the default table: 60x60 / 54x54 → 2–4 · 70x52 / 90x60 → 4–6 · 102–108 → 6–8 · 120x60 / 120x80 → 8–10 · 132+ → 10–12 · rounds 60 → 2–4, 72 → 4, 90 → 4–6, 110 → 6–8, 120 → 8, 132 → 8–10; no rule for 84x60, 70 Round', JSON.stringify(got) === JSON.stringify(t), JSON.stringify(got));
    const sw = (s, z) => D.fySeatSwap(s, z, 'the description');
    ok('only the number part, in the text\'s own style: "Six to eight people" → "Four to six people" · "seats 6-8" → "seats 8-10" · "6–8 guests" → "2–4 guests" · "a 6-seater" → "a 4–6-seater"',
      sw('Fits Six to eight people.', '90x60').value === 'Fits Four to six people.' && sw('It seats 6-8 at dinner.', '120x80').value === 'It seats 8-10 at dinner.' && sw('For 6–8 guests.', '60x60').value === 'For 2–4 guests.' && sw('A 6-seater table.', '90x60').value === 'A 4–6-seater table.',
      [sw('Fits Six to eight people.', '90x60').value, sw('It seats 6-8 at dinner.', '120x80').value, sw('For 6–8 guests.', '60x60').value, sw('A 6-seater table.', '90x60').value].join(' | '));
    ok('no seating words → nothing changed, nothing flagged', sw('Machine wash cold; 2 to 4 times a month.', '90x60').value === 'Machine wash cold; 2 to 4 times a month.' && !sw('Machine wash cold.', '84x60').left.length);
    const no = sw('Fits six to eight people.', '84x60');
    ok('no rule for the size → the seating LEFT OUT, never the model\'s number, no warning: "Fits a table for six to eight people, with a drop." → "Fits a table, with a drop."', D.fySeatSwap('Fits a table for six to eight people, with a drop.', '84x60', 'the description').value === 'Fits a table, with a drop.' && !no.left.length, D.fySeatSwap('Fits a table for six to eight people, with a drop.', '84x60', 'the description').value);
    const cut2 = D.fySeatSwap(['SIZE: 84x60 Inch — fits a dining table for six to eight people, with an even drop.', 'SIZE & FIT - A generous cloth. It seats 6–8 people comfortably, with room for plates. You get 1 tablecloth.'], '84x60');
    ok('…a seating clause goes ("fits a dining table, with an even drop."), a seating-only sentence goes ("It seats 6–8 people comfortably, …"); the rest stays', cut2.value[0] === 'SIZE: 84x60 Inch — fits a dining table, with an even drop.' && cut2.value[1] === 'SIZE & FIT - A generous cloth. You get 1 tablecloth.' && !cut2.left.length, JSON.stringify(cut2.value));
    const cut3 = D.fySeatSwap('Gather round.\n\nIt measures 84x60 inches (rectangle) and seats 6–8 people. Measure first.', '84x60', 'the description');
    ok('…in the description: " and seats 6–8 people" goes, the paragraph breaks stay', cut3.value === 'Gather round.\n\nIt measures 84x60 inches (rectangle). Measure first.', JSON.stringify(cut3.value));
    L0: {
      const L = await newChild(D, 'RTC305-12080', 'Rust Orange', '84x60');
      ok('Prepare for 84x60 (no rule): no seating sentence at all — never guessed', !/seats|people|guests/.test(L.ai.bullets.text[0]) && !(L.ai.bullets.left || []).some(x => /seating/.test(x)), L.ai.bullets.text[0]);
    }
    // step 3: prepared at 90x60 (the model's "six to eight people" → "four to six people"); a row with no rule → its seating left out, no warning
    await newChild(D, 'RTC305-12080', 'Rust Orange', '90x60');
    D.clAiUseAll();
    Object.assign(D.ffS(), { colours: 'Rust Orange', sizes: '84x60\n90x60', prefix: 'RTC', design: '309', parentSku: 'RTC309-P' }); D.ffMakeSkus();
    const w = D.ffCheck().warns.filter(x => /seating/i.test(x.msg)), c84 = D.ffContent(D.ffRows().find(r => r.size === '84x60'));
    ok('step 3: the 84x60 row (no rule): no seating number at all (never the 90x60 row\'s "4–6") and no warning; the 90x60 row "four to six people" (in the model\'s words)', !w.length && !/seats|people/.test(c84.bullets.join(' ') + c84.desc) && /fits a dining table for four to six people/.test(D.ffContent(D.ffRows().find(r => r.size === '90x60')).bullets[0]), w.map(x => x.sku + ' ' + x.msg).join(' | ') + ' / ' + c84.bullets[0]);
    // the table in the card, edited and saved for the team (the new child at 84x60 again: no rule for it)
    D.getCL().size = '84x60';
    D.setClWizard(true); D.getCL().step = 2;
    let h = html(D);
    ok('the card shows the table (Sizes · Seats), each row editable, Add a row / Save / Back to the default', /data-fy-seats/.test(h) && (h.match(/data-fy-seat="\d+\|0"/g) || []).length === 11 && /data-fy="seatadd"/.test(h) && /data-fy="seatsave"/.test(h) && /data-fy="seatdef"/.test(h) && /84x60: no rule — the seating is left out/.test(strip(h)));
    D.fyClick({ dataset: { fy: 'seatadd' } });
    D.fySeatInput({ dataset: { fySeat: '11|0' }, value: '84x60 / 80x60' });
    D.fySeatInput({ dataset: { fySeat: '11|1' }, value: '4–6' });
    await D.fyClick({ dataset: { fy: 'seatsave' } });
    ok('a row added (84x60 / 80x60 → 4–6) and saved: shared for the team (history/fyseats), used at once', D.fySeatsFor('84x60') === '4–6' && D.saved['history/fyseats'] && D.saved['history/fyseats'].rows.length === 12 && D.saved['history/fyseats'].rows[11].sizes === '84x60 / 80x60'
      && /four to six people|seats 4–6 people/.test(D.ffContent(D.ffRows().find(r => r.size === '84x60')).bullets[0]), JSON.stringify(D.saved['history/fyseats']) + ' / ' + D.ffContent(D.ffRows().find(r => r.size === '84x60')).bullets[0]);
    const D2 = await setup();
    D2.saved['history/fyseats'] = D.saved['history/fyseats'];
    await pmYes(D2).clClone('RTC305-12080'); await wait(5);
    ok('…another person\'s page reads the saved table', D2.fySeatsFor('84x60') === '4–6');
    D.setClWizard(false);
  }

  console.log('== 8 · (2 Dec 2026) sizes accepted as written: no "house style says 120x80" warning, no size fix of the whole family ==');
  {
    AIR.status = 'off';
    const D = await setup({ small: true });
    await pmYes(D).clClone('RTC305-9060');
    Object.assign(D.getCL(), { colour: 'Rust Orange', size: '60x90', price: '39.99', sku: 'RTC309-6090' });
    D.setClWizard(true); D.getCL().step = 2;
    const h = html(D);
    ok('2 children write "80x120": no "The family writes … house style says …" line and no "Fix the whole family" button (its only fix was the size)', !/house style says|The family writes/.test(strip(h)) && !/data-fy="fixprep"|Fix the whole family/.test(h) && /data-fy-card/.test(h), (strip(h).match(/Follow the family.{0,300}/) || [''])[0]);
    D.setClWizard(false);
    await D.clPrepare();
    const L = D.getCL();
    ok('the new child typed "60x90": its title and bullets keep "60x90" exactly as typed (never turned round to 90x60), no "60x90 → 90x60" under Fixed', /Tablecloth 60x90 Inch$/.test(L.ai.title.text) && /^SIZE: 60x90 Inch Rectangle — fits a dining table/.test(L.ai.bullets.text[0]) && /^INCLUDES: 1 Tablecloth 60x90 Inch/.test(L.ai.bullets.text[2])
      && !['title', 'bullets', 'desc', 'kw'].some(f => (L.ai[f].fixed || []).some(x => /→ 90 ?x ?60/.test(x))) && !/90x60/.test(L.ai.bullets.text.join(' ')), L.ai.title.text + ' | ' + L.ai.bullets.text[0]);
    ok('…seating works with either order: 60x90 = 90x60 → "four to six people" (the model\'s words)', /four to six people/.test(L.ai.bullets.text[0]) && D.fySeatsFor('60x90') === D.fySeatsFor('90x60') && D.fySeatsFor('80x120') === D.fySeatsFor('120x80'), L.ai.bullets.text[0]);
    ok('…the copied sibling\'s own "80x120" text in the family is never changed or flagged', D.fyFamily().rows.filter(r => /80x120/.test(r.m.t)).length === 2 && !D.fyWrongOf({ title: T('Natural Sage', 'Rectangle', '80x120') }).length);
  }

  console.log('== 9 · wrong product: another product type\'s words in the family (pillow covers in a tablecloth family) ==');
  {
    AIR.status = 'off';
    const D = await setup({ wrong: true });
    // the words: another group's only — a table-linen family may name napkins or a runner, "drape" and "dress up" are table words
    D.getCL().pt = 'TABLECLOTH';
    const wr = t => (D.fyWrongIn(t, 'table') || {}).product || '';
    ok('in a tablecloth family: pillow / cushion / zipper / pillow insert → "pillow covers"; duvet → "duvet covers"', wr('A pillow cover.') === 'pillow covers' && wr('Soft cushions.') === 'pillow covers' && wr('With a hidden zipper.') === 'pillow covers' && wr('Pillow insert not included.') === 'pillow covers' && wr('Like a duvet.') === 'duvet covers');
    ok('…never its own companions or table words: napkins, a table runner, "drape", "dress up your table", "cushioned"? no — only whole words', !wr('Pairs with our napkins and a table runner.') && !wr('An even drape on every side.') && !wr('Dress up your table.') && !wr('A quilted look.'));
    D.getCL().pt = 'THROW_PILLOW_COVER';
    ok('in a pillow family: a tablecloth / napkin is the wrong product ("Bullet 1 talks about tablecloths — wrong product")', D.fyWrongOf({ bullets: ['FITS: made like our tablecloths, for a dining table.'] })[0].msg === 'Bullet 1 talks about tablecloths — wrong product' && !D.fyWrongOf({ bullets: ['INSERT: zipper closure, cushion insert sold apart.'] }).length);
    D.getCL().pt = '';
    await pmYes(D).clClone('RTC305-12080');
    Object.assign(D.getCL(), { colour: 'Rust Orange', size: '90x60', price: '39.99', sku: 'RTC309-9060' });
    const sk = D.fyFamily();
    const w305 = sk.rows.find(r => r.m.sku === 'RTC305-12080').wrong, w306 = sk.rows.find(r => r.m.sku === 'RTC306-9060').wrong;
    ok('checked before any child is a model: RTC305-12080 "Bullet 3 talks about pillow covers", RTC306-9060 "The description talks about pillow covers"', w305.map(w => w.msg).join() === 'Bullet 3 talks about pillow covers — wrong product' && w306.map(w => w.msg).join() === 'The description talks about pillow covers — wrong product', JSON.stringify([w305, w306].map(x => x.map(w => w.msg))));
    // (13 Dec 2026) THE MODEL = the Copy-from SKU, even with a wrong-product sentence (shown with a fix); a clean sibling only offered
    const why = D.tmWhyNow();
    ok('the default model: the Copy-from RTC305-12080 (never swapped by itself); a sibling that breaks fewer rules offered: "Use … as the model?"', sk.model.m.sku === 'RTC305-12080' && !sk.picked && sk.model.wrong.length === 1 && why && why.offer && /breaks fewer/.test(why.text) && why.offer !== 'RTC306-9060' && !sk.rows.find(r => r.m.sku === why.offer).wrong.length, sk.model.m.sku + ' / ' + JSON.stringify(why));
    D.setClWizard(true); D.getCL().step = 2;
    let h = html(D);
    ok('the family card: "Wrong product in the family" — "2 children describe a pillow cover: RTC305-12080, RTC306-9060", each sentence; the model has none', /data-fy-wrong/.test(h) && /⚠ 2 children describe a pillow cover: RTC305-12080, RTC306-9060/.test(strip(h))
      && /Bullet 3 — RTC305-12080: "INCLUDES: 1 pillow cover with a hidden zipper;"/.test(strip(h)) && /The description — RTC306-9060: "This cushion cover closes with a zipper\."/.test(strip(h)) && /RTC305-12080, RTC306-9060 — including the model/.test(strip(h)) && !/has none/.test(strip(h)) && /data-tm-offer/.test(h), (strip(h).match(/Wrong product in the family.{0,500}/) || [''])[0]);
    D.setClWizard(false);
    D.fyClick({ dataset: { fy: 'model', fyV: why.offer } });            // the offer, one click
    await D.clPrepare();
    ok('"Use ' + why.offer + ' as the model?" clicked → Prepare from the clean model: the new child has no wrong product', !D.fyWrongOf(D.fyNewText()).length && /^INCLUDES: 1 Tablecloth 90x60 Inch/.test(D.getCL().ai.bullets.text[2]));
    // the person picks the child with the pillow bullet as the model: flagged in the new child, "Replace this sentence"
    D.fyClick({ dataset: { fy: 'model', fyV: 'RTC305-12080' } });
    await D.clPrepare();
    let L = D.getCL();
    ok('model RTC305-12080 (picked): the new child\'s bullet 3 flagged "Bullet 3 talks about pillow covers — wrong product" with its checks', L.ai.bullets.text[2] === PILLOW_B3 && (L.ai.bullets.left || []).includes('Bullet 3 talks about pillow covers — wrong product') && D.clAiCheck('bullets').fails.includes('Bullet 3 talks about pillow covers — wrong product'), (L.ai.bullets.left || []).join(' | '));
    D.setClWizard(true);
    h = html(D);
    ok('…in the family card "In the new child": the sentence → our rules\' sentence ("1 Tablecloth 90x60 Inch."), and "Replace this sentence"', /data-fy-wrong-new/.test(h) && /"INCLUDES: 1 pillow cover with a hidden zipper;" → "1 Tablecloth 90x60 Inch\."/.test(strip(h)) && /data-fy="repl" data-fy-f="bullets" data-fy-i="2">Replace this sentence/.test(h), (strip(h).match(/In the new child.{0,300}/) || [''])[0]);
    D.fyClick({ dataset: { fy: 'repl', fyF: 'bullets', fyI: '2' } });
    L = D.getCL();
    ok('Replace → bullet 3 "INCLUDES: 1 Tablecloth 90x60 Inch." — the heading kept, both pillow sentences gone; nothing else changed; no flag left', L.ai.bullets.text[2] === 'INCLUDES: 1 Tablecloth 90x60 Inch.' && L.ai.bullets.text.filter((b, i) => i !== 2).every(b => !/pillow|zipper/i.test(b)) && !(L.ai.bullets.left || []).some(x => /wrong product/.test(x)) && !/data-fy-wrong-new/.test(html(D)), L.ai.bullets.text[2]);
    ok('…the family\'s headings still exactly', D.fyHeadsOf(L.ai.bullets.text).join(' ') === FAM.join(' '));
    // a description sentence: our product's use sentence in its place
    D.getCL().desc = 'A Rust Orange tablecloth, 90x60 inches.\n\nThis cushion cover closes with a zipper. From Ridhi.';
    D.fyReplace('desc', -1);
    ok('a description sentence describing a cushion cover → "A tablecloth for the dining table, …" (what the product is for — no fact invented); the rest kept', /^A Rust Orange tablecloth, 90x60 inches\.\s+A tablecloth for the dining table, the kitchen table, everyday meals, dinner parties and holiday gatherings\. From Ridhi\.$/.test(D.getCL().desc), D.getCL().desc);
    D.getCL().desc = 'A Rust Orange tablecloth. Pairs with our cushion covers. From Ridhi.';
    ok('…but "Pairs with our cushion covers." (a cross-sell) is not flagged and Replace leaves it', !D.fyWrongOf({ desc: D.getCL().desc }).length && (D.fyReplace('desc', -1), D.getCL().desc === 'A Rust Orange tablecloth. Pairs with our cushion covers. From Ridhi.'));
    D.setClWizard(false);
    // step 3: a row whose text still talks about another product → per row, Check rows (a warning), Replace there too
    D.clAiUseAll();
    D.getCL().bullets[3] = 'CARE: Machine wash the pillow cover cold.';
    Object.assign(D.ffS(), { colours: 'Rust Orange', sizes: '90x60\n120x80', prefix: 'RTC', design: '309', parentSku: 'RTC309-P' }); D.ffMakeSkus();
    const rows = () => D.ffRows().filter(r => !r.parent);
    const x = D.fyRowCheck(rows()[0], D.ffRows());
    const warns = D.ffCheck().warns.filter(w => /^Wrong product: /.test(w.msg));
    ok('step 3: each row "Bullet 4 talks about pillow covers — wrong product"; Check rows warns (never an error), one per row', !x.ok && x.wrong.join() === 'Bullet 4 talks about pillow covers — wrong product' && warns.length === 2 && !D.ffCheck().errs.some(e => /Wrong product/.test(e.msg)), warns.map(w => w.sku + ' ' + w.msg).join(' | '));
    const ed = D.fyRowHtml(rows()[0], D.ffRows());               // the open row's family part (this page has no Amazon template to draw the table)
    ok('…the open row: the sentence and "Replace this sentence"', /data-fy-wrong-row/.test(ed) && /Bullet 4 talks about pillow covers — wrong product/.test(strip(ed)) && /data-fy="repl" data-fy-f="bullets" data-fy-i="3">Replace this sentence/.test(ed), strip(ed).slice(0, 300));
    D.fyClick({ dataset: { fy: 'repl', fyF: 'bullets', fyI: '3' } });
    ok('…Replace → every row: "CARE: A tablecloth for the dining table, …"; no wrong product left', rows().every(r => /^CARE: A tablecloth for the dining table/.test(D.ffContent(r).bullets[3]) && !D.fyRowCheck(r, D.ffRows()).wrong.length), D.ffContent(rows()[1]).bullets[3]);
    D.setClWizard(false);
  }

  console.log('== 10 · cross-sell is a companion, not the wrong product; only "this item is a pillow cover" is flagged; grouped on the card ==');
  {
    AIR.status = 'off';
    const D = await setup({ xsell: true, pillow: true });
    D.getCL().pt = 'TABLECLOTH';
    const xs = t => !D.fyWrongOf({ bullets: [t] }).length;
    ok('the cross-sell sentence is NOT flagged: "… this tablecloth pairs beautifully with coordinating Cotton Print Club napkins, table runners, pillow covers and quilts."', xs(XSELL5('Indigo Blue')));
    ok('…nor after "matching", "goes with", "complements", "also see", "collection", "explore our"', xs('DESIGN: Add matching pillow covers.') && xs('DESIGN: It goes well with our cushion covers.') && xs('DESIGN: It complements our quilts.') && xs('DESIGN: Also see our duvet covers.') && xs('DESIGN: From the Marigold collection of quilts and pillow covers.') && xs('DESIGN: Explore our pillow covers.'));
    const fl = t => (D.fyWrongOf({ bullets: [t] })[0] || {}).msg || '';
    ok('flagged only when it describes THIS item as another product: "these throw pillow covers are soft", "zipper closure for pillow insertion"', fl('SIZE: 18x18 Inch — these throw pillow covers are soft.') === 'Bullet 1 talks about pillow covers — wrong product' && fl('INCLUDES: 1 cover with a zipper closure for pillow insertion.') === 'Bullet 1 talks about pillow covers — wrong product');
    ok('…a sentence that cross-sells AND describes ("this pillow cover pairs with our napkins") is still flagged (the pillow word comes first)', fl('DESIGN: This pillow cover pairs with our napkins.') === 'Bullet 1 talks about pillow covers — wrong product');
    D.getCL().pt = '';
    await pmYes(D).clClone('RTC305-12080');
    Object.assign(D.getCL(), { colour: 'Rust Orange', size: '90x60', price: '39.99', sku: 'RTC309-9060' });
    const sk = D.fyFamily();
    const flagged = sk.rows.filter(r => r.wrong.length).map(r => r.m.sku);
    ok('the family (8 children, every bullet 5 a cross-sell): only CPC002-5270, RTC306-9060, RTC307-12080 flagged — CPC002-5270\'s pillow bullets (1 and 3), its title and search terms; never a bullet 5', flagged.join() === 'CPC002-5270,RTC306-9060,RTC307-12080'
      && sk.rows.find(r => r.m.sku === 'CPC002-5270').wrong.map(w => w.where).join() === 'The title,Bullet 1,Bullet 3,The search terms' && sk.rows.every(r => !r.wrong.some(w => w.where === 'Bullet 5')), JSON.stringify(sk.rows.filter(r => r.wrong.length).map(r => [r.m.sku, r.wrong.map(w => w.where)])));
    ok('…the default model is a clean child of the majority group', !sk.model.wrong.length && sk.group === sk.groups[0], sk.model.m.sku);
    const w = D.fyWrongHtml(sk), ws = strip(w);
    ok('the card: the true wrong-product children first with a count — "3 children describe a pillow cover: CPC002-5270, RTC306-9060, RTC307-12080"', (w.match(/data-fy-wrong-prod/g) || []).length === 1 && /⚠ 3 children describe a pillow cover: CPC002-5270, RTC306-9060, RTC307-12080/.test(ws), ws.slice(0, 300));
    ok('…each sentence once: "Bullet 3 — same sentence in 3 children" (show children → the 3 SKUs) first, then CPC002-5270\'s own (title, bullet 1, search terms)', (w.match(/data-fy-wg>/g) || []).length === 4 && /Bullet 3 — same sentence in 3 children: "INCLUDES: 1 pillow cover with a zipper closure for pillow insertion\." show children/.test(ws)
      && /<div class="muted" data-fy-wg-skus>CPC002-5270, RTC306-9060, RTC307-12080<\/div>/.test(w) && ws.indexOf('Bullet 3 — same sentence') < ws.indexOf('Bullet 1 — CPC002-5270'), ws.slice(0, 500));
    // 310 children with the same sentence: one line, not 310
    const many = Array.from({ length: 310 }, (x, i) => ({ sku: `CPC9${String(i).padStart(3, '0')}-9060`, t: `Ridhi Shade ${i} Cotton Cover 18x18 Inch`, bl: ['SIZE: 18x18 Inch.', 'MATERIAL: cotton.', 'INCLUDES: 1 cover.', 'CARE: wash.', `DESIGN: Shade ${i} — these throw pillow covers are soft.`], d: '', kw: '', va: { color: `Shade ${i}`, size: '18x18' } }));
    D.getCL().pt = 'TABLECLOTH';
    const big = D.fyWrongHtml(D.fySkeleton(many, ''));
    ok('310 children with the same sentence (their own colour in it): ONE line "Bullet 5 — same sentence in 310 children", the count "310 children describe a pillow cover: … (+304)"', (big.match(/data-fy-wg>/g) || []).length === 1 && /Bullet 5 — same sentence in 310 children/.test(strip(big)) && /310 children describe a pillow cover: CPC9000-9060, .* … \(\+304\)/.test(strip(big)) && (big.match(/data-fy-wg-skus>([^<]*)</) || ['', ''])[1].split(', ').length === 310, strip(big).slice(0, 300));
  }

  console.log('== 5 · ListingAI.gs: the follow_family task (deployed by Umesh) ==');
  {
    const gs = fs.readFileSync(path.join(__dirname, '..', '..', 'Pricing-API', 'ListingAI.gs'), 'utf8');
    const G = new Function(gs + '\n;return { AI_SYSTEM, AI_TASKS, aiPageFacts_, aiShapePage_ };')();
    const one = s => s.replace(/'\s*\n\s*'\s*/g, ' ').replace(/\s+/g, ' ');
    const sys = one(G.AI_SYSTEM);
    // (3 Dec 2026) THE WRITING: options per bullet, 2 descriptions, 3 highlights (Sellora judges each, its rules' text for one that fails)
    ok('a page task with its answer shape (title, bullets = options per bullet, descriptions, kw, highlights)', G.AI_TASKS.follow_family && G.AI_TASKS.follow_family.page && Object.keys(G.AI_TASKS.follow_family.schema.properties).join() === 'title,bullets,descriptions,kw,highlights,why' && G.AI_TASKS.follow_family.schema.properties.bullets.items.type === 'array');
    ok('the prompt: the title with only the facts changed; every heading exactly, in order, only the sentence after it written (THE WRITING); never a FACTS.was value', /FOLLOW THE FAMILY \(task follow_family/.test(sys) && /The TITLE: the model's with ONLY the facts changed/.test(sys) && /each starting with exactly its heading from FACTS\.heads in the same order/.test(sys) && /ONLY the sentence after the heading is written/.test(sys) && /Never add, remove, rename or reorder a heading; never write a FACTS\.was value/.test(sys));
    const f = G.aiPageFacts_('follow_family', 'SP', { d: JSON.stringify({ heads: FAM, model: { title: KIDS[0].t, bullets: KIDS[0].bl, description: KIDS[0].d, kw: KIDS[0].kw }, ours: { colour: 'Rust Orange', size: '90x60 Inch', shape: 'Rectangle' }, was: { colour: 'Natural Sage', size: '120x80' } }) });
    ok('its facts: the headings, the model\'s text (description line breaks kept), ours, was', f.ok && f.facts.heads.join(' ') === FAM.join(' ') && f.facts.model.bullets.length === 5 && /\n\n/.test(f.facts.model.description) && f.facts.ours.colour === 'Rust Orange' && f.facts.was.colour === 'Natural Sage', JSON.stringify(f).slice(0, 300));
    ok('…no colour and no size: refused in plain words (no Claude call)', /Type the new colour or size first/.test(G.aiPageFacts_('follow_family', 'SP', { d: JSON.stringify({ heads: FAM, model: { title: 't', bullets: ['SIZE: a b'] }, ours: {} }) }).reason));
    const ans = bl => G.aiShapePage_('follow_family', { title: 'T', bullets: bl, description: 'd', kw: 'k', highlights: 'h' }, f);
    // a bullet whose heading changed loses that option (Sellora then writes it by its rules); every bullet changed or a missing bullet → refused
    ok('the answer: a changed heading → that option dropped; all changed or one missing → refused ("The AI changed the family\'s headings"); the same headings → kept', JSON.stringify(ans(['Size: x', 'MATERIAL: x', 'INCLUDES: x', 'CARE: x', 'DESIGN: x']).result.bullets[0]) === '[]'
      && !ans(['Size: x', 'Material: x', 'Includes: x', 'Care: x', 'Design: x']).ok && /changed the family's headings/.test(ans(['Size: x', 'Material: x', 'Includes: x', 'Care: x', 'Design: x']).reason)
      && ans(FAM.map(x => x + ' text')).ok && !ans(FAM.slice(0, 4).map(x => x + ' text')).ok);
    ok('the status answer lists the tasks (Sellora asks follow_family only when it is there)', /limitUsd: st\.limit, tasks: Object\.keys\(AI_TASKS\)(, price: aiPriceNow_\(\))? \}/.test(gs));     // (9 Dec 2026) + the prices (the cost before Mix)
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e.stack); process.exit(1); });
