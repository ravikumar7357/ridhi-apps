/* ✨ AI title that passes our rules (30 Nov 2026): src/app/listing/listing-ai.js aiTitleFacts / aiTitleAutoFix / aiTextSwap, used by Create
 * Listing (create-listing.js clAiWrite) and every ✨ title card (aiOpen). Over the real Listing Rules, ListingMatch reader and the shared
 * AI file, in a stub page with a mocked backend (GET ?ai=ask answered here — no Amazon, no Claude).
 *   node tests/ai-title-fix-test.js
 * Checks: the facts go WITH the question (shape from the size, the family's size format, our title order, the old values); a 54x54 clone of
 * an 80x120 Rectangle → "Ridhi Natural Spring Hand Block Print Square Tablecloth 54x54 Inch" and Use it enabled; the fixes are listed;
 * old colour / size / missing parts / "(was …)" fixed; round sizes → Round; the family's own size format kept (54 x 54); what cannot be fixed
 * is said in plain words ("Still wrong by house style") and Use it stays enabled; bullets / description: old values swapped, a cm size flagged; nothing is sent to Amazon. */
const fs = require('fs'), path = require('path');
const { load } = require('./listing-rules-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 700) : '')); } };
const H = 3600000;
const IST = ms => new Date(ms + 5.5 * H).toISOString().slice(0, 16).replace('T', ' ');
const A = sku => 'B0' + sku.replace(/[^A-Z0-9]/gi, '').toUpperCase().padEnd(8, 'X').slice(0, 8);
const strip = html => String(html).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
const T = (colour, shape, size) => `Ridhi ${colour} Hand Block Print ${shape} Tablecloth ${size} Inch`;
const B5 = [
  'Hand block printed: every Indigo Garden tablecloth is printed by hand with carved wooden blocks, so each piece is a little different.',
  'Made to fit: this rectangular tablecloth measures 80 x 120 inches, made for a table that seats six to eight people at dinner.',
  'Soft cotton: a soft, thick cotton that feels good in the hand and gets softer with every wash, the way a good tablecloth should.',
  'Easy care: machine wash cold with like colours and tumble dry low; iron warm if you like a crisp table for a dinner with friends.',
  'For every table: everyday meals, holidays and brunch — the colour goes well with plain plates and with patterned ones as well.'];
const FAMS = {
  rect: [{ sku: 'TC-1', p: 'TC-P', t: T('Indigo Garden', 'Rectangle', '80x120'), color: 'Indigo Garden', size: '80x120', sub: 'Tablecloth' },
    { sku: 'TC-2', p: 'TC-P', t: T('Rust Orange', 'Rectangle', '60x90'), color: 'Rust Orange', size: '60x90', sub: 'Tablecloth' },
    { sku: 'TC-3', p: 'TC-P', t: T('Sage Leaf', 'Square', '60x60'), color: 'Sage Leaf', size: '60x60', sub: 'Tablecloth' }],
  spaced: [{ sku: 'SX-1', p: 'SX-P', t: T('Indigo Garden', 'Rectangle', '60 x 90'), color: 'Indigo Garden', size: '60x90', sub: 'Tablecloth' },
    { sku: 'SX-2', p: 'SX-P', t: T('Rust Orange', 'Rectangle', '60 x 120'), color: 'Rust Orange', size: '60x120', sub: 'Tablecloth' }],
  round: [{ sku: 'RD-1', p: 'RD-P', t: 'Ridhi Indigo Garden Hand Block Print Round Tablecloth 70 Inch', color: 'Indigo Garden', size: '70', sub: 'Round Tablecloth' },
    { sku: 'RD-2', p: 'RD-P', t: 'Ridhi Rust Orange Hand Block Print Round Tablecloth 90 Inch', color: 'Rust Orange', size: '90', sub: 'Round Tablecloth' }],
};
const KIDS = [].concat(FAMS.rect, FAMS.spaced, FAMS.round);
const AIR = { calls: [], answer: {} };
const aiFetch = async url => {
  const q = Object.fromEntries(new URL(String(url)).searchParams.entries());
  if (q.task === 'status') return { text: async () => JSON.stringify({ ok: true, ready: true, monthUsd: 1, limitUsd: 80, tasks: ['title', 'bullets', 'description', 'kw', 'season', 'aplus_text', 'ip_rewrite', 'error_explain', 'image_check', 'fix_first', 'title_template', 'bsr_why', 'category_suggest', 'change_result', 'bundle_ideas', 'new_listing', 'follow_family'] }) };   // (2 Dec 2026) the backend lists its tasks
  AIR.calls.push(q);
  const res = (AIR.answer[q.task] || (() => ({})))(q);
  return { text: async () => JSON.stringify({ ok: true, task: q.task, result: res, why: 'x', model: 'claude-sonnet-5-5', costUsd: 0.01, monthUsd: 1, limitUsd: 80, style: null }) };
};
function cacheOf(at) {
  const items = {}, cat = {};
  KIDS.forEach(k => {
    items[k.sku] = { sku: k.sku, asin: A(k.sku), b: 'SP', as: 'BUYABLE,DISCOVERABLE', pt: 'TABLECLOTH', t: k.t, bl: B5, d: 'An Indigo Garden tablecloth, 80 x 120 inches, printed by hand on soft cotton. '.repeat(3), hl: [], kw: 'table cover linen',
      lvl: 'child', psku: k.p, theme: 'COLOR_NAME', itk: 'tablecloths', va: { color: k.color, material: 'Cotton', size: k.size }, img: {}, iss: [], readAt: at, rs: 'Active', price: 40, ch: 'AMAZON_NA', rAt: at, fba: 5, fyp: null, inSupReport: false, sup: null };
    cat[A(k.sku)] = { asin: A(k.sku), t: k.t, brand: '', img: {}, pa: [A(k.p)], kids: [], theme: 'COLOR_NAME', tattrs: [], vals: {}, bc: 'Home & Kitchen', rk: { main: null, sub: null }, aplus: null, readAt: at };
  });
  const meta = { v: 2, kind: 'full', startedAt: IST(at), finishedAt: IST(at), upTo: IST(at), lastFull: { finishedAt: IST(at), brands: ['SP', 'CPC'], gaveUp: [] }, hash: 'h9',
    parts: { listings: { SP: ['lmListings_SP_1_0'], CPC: ['lmListings_CPC_1_0'] }, catalog: { SP: ['lmCatalog_SP_1_0'], CPC: ['lmCatalog_CPC_1_0'] } } };
  return { lmMeta: meta, lmListings_SP_1_0: { b: 'SP', items }, lmCatalog_SP_1_0: { b: 'SP', items: cat }, lmListings_CPC_1_0: { b: 'CPC', items: {} }, lmCatalog_CPC_1_0: { b: 'CPC', items: {} } };
}
const memStore = () => { let v = null; return { get: async () => (v ? JSON.parse(JSON.stringify(v)) : null), put: async x => { v = JSON.parse(JSON.stringify(x)); }, del: async () => { v = null; } }; };
async function setup() {
  const now = Date.now();
  const tabs = cacheOf(now - H);
  let C;
  const baCall = async q => {
    C.asked.push(q);
    if (q.cache) { const d = tabs[q.cache]; if (!d) throw new Error('nothing cached'); return { ok: true, name: q.cache, data: JSON.parse(JSON.stringify(d)) }; }
    return {};
  };
  const posts = [];
  C = load({ lm: true, ws: true, sp: true, fa: true, lh: true, ai: true, pr: true, cl: true, baCall,
    post: body => { posts.push(body); return { ok: true, status: 'ACCEPTED' }; },
    setDoc: async () => {},
    ctx: { imOnly() {}, leOnly() {}, leShow() {}, leListEnsure() {}, imListRender() {}, ME: { email: 'v@example.com' }, parentName: (b, asin, f) => f,
      fetch: aiFetch, API: { url: 'https://backend.test/exec', key: 'k' }, sessionStorage: { getItem: () => null, setItem() {} } } });
  C.asked = []; C.posts = posts;
  C.setHealthLoaded(true);
  C.LI_WS.stored = true;
  C.SP.log = []; C.FA.log = [];
  C.HEALTH.SP = { at: new Date(), rows: KIDS.map(k => ({ brand: 'SP', sku: k.sku, asin: A(k.sku), parent: A(k.p), title: k.t, qty: 5, status: 'Active', channel: 'AMAZON_NA', price: 40, aplus: true, aplusAt: now, checked: now,
    content: { titleLen: k.t.length, images: 8, bullets: 5, descLen: 300, title: k.t } })) };
  C.HEALTH.CPC = { at: new Date(), rows: [] };
  C.setCat('SP', Object.fromEntries(KIDS.map(k => [k.sku, { subcat: k.sub, color: k.color, size: k.size }])));
  const mem = { copy: null };
  C.lmStoreUse({ get: async () => mem.copy, put: async c => { mem.copy = JSON.parse(JSON.stringify(c)); return true; } });
  await C.lmEnsure();
  await C.lmRefresh();
  C.reset();
  C.clStoreUse(memStore());
  if (C.aiStatusCheck) await C.aiStatusCheck();
  return C;
}
/** Clone src as a new SKU with a colour and size, then ✨ AI write with the mocked answers. */
async function cloneWrite(C, src, sku, colour, size) {
  C.clClone(src);
  Object.assign(C.getCL(), { sku, colour, size, price: '39.99' });
  AIR.calls.length = 0;
  C.AI.memo.clear();
  await C.clAiWrite();
  return C.getCL();
}
const html = C => { C.clDraw(); return C.el('clPane').innerHTML; };
const titleCard = h => { const i = h.indexOf('data-cl-f="title"'); const a = h.lastIndexOf('<div class="ai-card cl-ai"', i); return a >= 0 ? h.slice(a, h.indexOf('</div></div>', i) + 12) : ''; };
const GOOD_BULLETS = B5;

(async () => {
  const C = await setup();
  // the AI's answer for the title: the old shape, our size written another way, an "(was …)" note — the mistakes Sellora fixes itself
  AIR.answer.title = () => ({ title: 'Ridhi Natural Spring Hand Block Print Rectangle Tablecloth 54 × 54 Inch (was Indigo Garden)' });
  AIR.answer.bullets = () => ({ bullets: GOOD_BULLETS.slice() });
  AIR.answer.description = () => ({ description: 'An Indigo Garden tablecloth, 80 x 120 inches, printed by hand. Also sold as 203 x 305 cm.' });
  AIR.answer.kw = () => ({ kw: 'table cover linen party wedding' });

  console.log('== 1. the facts go with the question ==');
  {
    const L = await cloneWrite(C, 'TC-1', 'TC-9', 'Natural Spring', '54x54');
    const q = AIR.calls.find(x => x.task === 'title') || {};
    ok('the title question carries the new colour and size, the SHAPE the size says (Square), the family\'s size format, our order and the old values',
      q.colour === 'Natural Spring' && q.size === '54x54' && q.shape === 'Square' && q.fmt === '54x54 Inch' && q.order === 'Ridhi Natural Spring Hand Block Print Square Tablecloth 54x54 Inch'
      && q.was === 'Indigo Garden | 80x120 Inch | Rectangle', JSON.stringify(q));
    ok('…bullets and description are asked with the shape, size format and old values too', ['bullets', 'description'].every(t => { const x = AIR.calls.find(y => y.task === t) || {}; return x.shape === 'Square' && x.fmt === '54x54 Inch' && /Indigo Garden/.test(x.was || ''); }));

    console.log('== 2. Sellora fixes the simple rule breaks itself ==');
    ok('54x54 clone of an 80x120 Rectangle → "Ridhi Natural Spring Hand Block Print Square Tablecloth 54x54 Inch"', L.ai.title.text === 'Ridhi Natural Spring Hand Block Print Square Tablecloth 54x54 Inch', L.ai.title.text);
    ok('…the fixes are listed: (was …) removed · Rectangle → Square · 54 × 54 Inch → 54x54 Inch', L.ai.title.fixed.join(' · ') === 'Removed "(was Indigo Garden)" · Rectangle → Square · 54 × 54 Inch → 54x54 Inch', L.ai.title.fixed.join(' · '));
    const chk = C.clAiCheck('title');
    const card = titleCard(html(C));
    ok('…re-checked by the same rules: passes, "Use it" enabled', chk.pass && /data-cl="aiuse" data-cl-f="title">Use it/.test(card), chk.fails.join(' | ') + ' :: ' + strip(card));
    ok('…the card says "Fixed: Rectangle → Square · 54 × 54 Inch → 54x54 Inch"', /Fixed: Removed "\(was Indigo Garden\)" · Rectangle → Square · 54 × 54 Inch → 54x54 Inch/.test(strip(card)), strip(card));
    ok('Use it → the title box takes it', C.clAiUse('title') && L.title === 'Ridhi Natural Spring Hand Block Print Square Tablecloth 54x54 Inch');
    fs.writeFileSync(path.join(require('os').tmpdir(), 'ai-title-card.html'), html(C));

    console.log('== 4. bullets / description: old values swapped, what is left flagged ==');
    ok('bullets: Indigo Garden → Natural Spring, 80 x 120 inches → 54 x 54 inches, rectangular → square', /every Natural Spring tablecloth/.test(L.ai.bullets.text[0]) && /this square tablecloth measures 54 x 54 inches/.test(L.ai.bullets.text[1])
      && L.ai.bullets.fixed.includes('Indigo Garden → Natural Spring') && L.ai.bullets.fixed.includes('80 x 120 inches → 54 x 54 inches'), L.ai.bullets.text.slice(0, 2).join(' | ') + ' :: ' + L.ai.bullets.fixed.join(' · '));
    ok('…nothing left → the bullets pass', C.clAiCheck('bullets').pass, C.clAiCheck('bullets').fails.join(' | '));
    ok('description: swapped, but "203 x 305 cm" can\'t be converted → kept exactly as written (2 Dec 2026: never turned round) and flagged (Should fix), Use it still enabled (30 Nov 2026: it only fills the box)', /^A Natural Spring tablecloth, 54 x 54 inches, printed by hand\./.test(L.ai.desc.text) && /203 x 305 cm/.test(L.ai.desc.text) && L.ai.desc.left.some(x => /another size: 203 x 305 cm/.test(x)) && !L.ai.desc.fixed.some(x => /305 x 203/.test(x))
      && !C.clAiCheck('desc').pass && /data-cl="aiuse" data-cl-f="desc">Use it/.test(html(C)) && /🟠 Should fix[\s\S]{0,200}still names another size/.test(html(C)), L.ai.desc.text + ' :: ' + L.ai.desc.left.join(' | '));
  }

  console.log('== 3b. "Use it" is always enabled ==');
  {
    AIR.answer.bullets = () => ({ bullets: GOOD_BULLETS.slice(0, 4) });
    AIR.answer.title = () => ({ title: 'Ridhi Natural Spring Hand Block Print Square Tablecloth 54x54 Inch' });
    await cloneWrite(C, 'TC-1', 'TC-9', 'Natural Spring', '54x54');
    const chk = C.clAiCheck('bullets'), h = html(C);
    ok('4 bullets (a "Can wait" issue) → shown, but Use it stays enabled', !chk.pass && chk.fails.some(f => /4 bullets/.test(f)) && /data-cl="aiuse" data-cl-f="bullets">Use it/.test(h) && C.clAiUse('bullets'), chk.fails.join(' | '));
    AIR.answer.bullets = () => ({ bullets: GOOD_BULLETS.slice() });
  }

  console.log('== 2b. the old colour and size kept, parts missing ==');
  {
    AIR.answer.title = () => ({ title: T('Indigo Garden', 'Rectangle', '80x120') });
    let L = await cloneWrite(C, 'TC-1', 'TC-9', 'Natural Spring', '54x54');
    ok('the AI copied the old title → old colour, shape and size replaced', L.ai.title.text === 'Ridhi Natural Spring Hand Block Print Square Tablecloth 54x54 Inch' && L.ai.title.fixed.join(' · ') === 'Indigo Garden → Natural Spring · Rectangle → Square · 80x120 Inch → 54x54 Inch' && C.clAiCheck('title').pass, L.ai.title.text + ' :: ' + L.ai.title.fixed.join(' · '));
    AIR.answer.title = () => ({ title: 'Ridhi Hand Block Print Tablecloth for Dining Table' });
    L = await cloneWrite(C, 'TC-1', 'TC-9', 'Natural Spring', '54x54');
    // (12 Dec 2026, 2nd) never over 75: the 83 characters cut to 74 or less — "for Dining Table" goes whole (never a dangling "for")
    ok('colour, shape and size missing → put back in the family\'s places (then 83 → 74 or less: "for Dining Table" out)', L.ai.title.text === 'Ridhi Natural Spring Hand Block Print Square Tablecloth 54x54 Inch'
      && ['Added shape: Square', 'Added size: 54x54 Inch', 'Added colour: Natural Spring'].every(x => L.ai.title.fixed.includes(x)) && L.ai.title.fixed.some(x => /^title: 83 → 66 characters/.test(x)), L.ai.title.text + ' :: ' + L.ai.title.fixed.join(' · '));
    AIR.answer.title = () => ({ title: 'Ridhi Natural Spring Block Print Pottery Barn Tablecloth 54x54 Inch' });      // + Square: 74, not cut
    L = await cloneWrite(C, 'TC-1', 'TC-9', 'Natural Spring', '54x54');
    const chk = C.clAiCheck('title');
    ok('something Sellora cannot fix (another brand\'s name) → the AI title shown with "Still wrong by house style: …", Use it still enabled', !chk.pass && chk.fails.some(f => /Pottery Barn/.test(f)) && /Still wrong by house style: [^<]*Pottery Barn/.test(titleCard(html(C))) && /data-cl="aiuse" data-cl-f="title">Use it/.test(titleCard(html(C))), chk.fails.join(' | '));
  }

  console.log('== 3. round sizes → Round; the family\'s format kept ==');
  {
    AIR.answer.title = q => ({ title: `Ridhi Natural Spring Hand Block Print Rectangle Tablecloth ${q.size} x ${q.size} Inch` });
    let L = await cloneWrite(C, 'RD-1', 'RD-9', 'Natural Spring', '90');
    let q = AIR.calls.find(x => x.task === 'title');
    ok('a round family, size 90 → shape Round, format "90 Inch" sent', q.shape === 'Round' && q.fmt === '90 Inch' && q.order === 'Ridhi Natural Spring Hand Block Print Round Tablecloth 90 Inch', JSON.stringify(q));
    ok('…the AI\'s "Rectangle … 90 x 90 Inch" → "Ridhi Natural Spring Hand Block Print Round Tablecloth 90 Inch"', L.ai.title.text === 'Ridhi Natural Spring Hand Block Print Round Tablecloth 90 Inch' && L.ai.title.fixed.includes('Rectangle → Round'), L.ai.title.text + ' :: ' + L.ai.title.fixed.join(' · '));
    AIR.answer.title = () => ({ title: 'Ridhi Natural Spring Hand Block Print Square Tablecloth 70x70 Inch' });
    L = await cloneWrite(C, 'TC-1', 'TC-9', 'Natural Spring', '70 Round');
    q = AIR.calls.find(x => x.task === 'title');
    ok('a rectangle family, size "70 Round" → Round, "70 Inch"', q.shape === 'Round' && q.fmt === '70 Inch' && L.ai.title.text === 'Ridhi Natural Spring Hand Block Print Round Tablecloth 70 Inch', JSON.stringify(q) + ' :: ' + L.ai.title.text);
    AIR.answer.title = () => ({ title: 'Ridhi Natural Spring Hand Block Print Square Tablecloth 54x54 Inch' });
    L = await cloneWrite(C, 'SX-1', 'SX-9', 'Natural Spring', '54x54');
    q = AIR.calls.find(x => x.task === 'title');
    ok('a family that writes "60 x 90 Inch": the new size as TYPED ("54x54" → "54x54 Inch") — never the family\'s format (2 Dec 2026)', q.fmt === '54x54 Inch' && L.ai.title.text === 'Ridhi Natural Spring Hand Block Print Square Tablecloth 54x54 Inch' && !L.ai.title.fixed.some(x => /54 x 54/.test(x)), q.fmt + ' :: ' + L.ai.title.text);
    AIR.answer.title = () => ({ title: 'Ridhi Natural Spring Hand Block Print Square Tablecloth 120x60 Inch' });
    L = await cloneWrite(C, 'TC-1', 'TC-9', 'Natural Spring', '120x60');
    ok('unequal sides → the family\'s word (Rectangle), the BIGGER number first (length × breadth, 30 Nov 2026)', L.ai.title.text === 'Ridhi Natural Spring Hand Block Print Rectangle Tablecloth 120x60 Inch' && L.ai.title.fixed.includes('Square → Rectangle'), L.ai.title.text);
  }

  console.log('== the facts on their own ==');
  {
    const c = C.aiCtx('SP', 'TC-1');
    const F = C.aiTitleFacts(c, { colour: 'Blue', size: 'Set of 4' });
    ok('"Set of 4" is not a size Sellora writes (no shape, no format, no fix)', !F.shape && !F.fmt && C.aiTitleAutoFix('Ridhi Blue Hand Block Print Rectangle Tablecloth 80x120 Inch', F, c).fixed.length === 0);
    const G = C.aiTitleFacts(c, { colour: 'Navy Blue', size: '120x80', srcColour: 'Blue' });
    ok('a new colour that holds the old one ("Navy Blue" after "Blue") is never cut', G.old.colour === '' && C.aiTitleAutoFix('Ridhi Navy Blue Hand Block Print Rectangle Tablecloth 120x80 Inch', G, c).text === 'Ridhi Navy Blue Hand Block Print Rectangle Tablecloth 120x80 Inch');
  }

  console.log('== every ✨ title card (an existing listing) ==');
  {
    AIR.answer.title = () => ({ title: 'Ridhi Rust Orange Hand Block Print Square Tablecloth 60 X 90 Inch' });
    C.AI.memo.clear(); AIR.calls.length = 0;
    const page = C.el('aiHost') || (() => { const e = C.el('clPane'); return e; })();
    page.innerHTML = C.aiBtnHtml('title', 'SP', 'TC-2', { use: 'send', key: 'z' });
    const btn = { dataset: { ai: 'title', aiB: 'SP', aiS: 'TC-2', aiX: JSON.stringify({ use: 'send', key: 'z' }) }, ownerDocument: null, closest: () => null, parentNode: null };
    const host = { innerHTML: '' };
    btn.ownerDocument = { querySelector: () => host, createElement: () => host };
    await C.aiOpen(btn);
    const job = [...C.AI.jobs.values()].pop();
    const q = AIR.calls.find(x => x.task === 'title') || {};
    ok('the question carries the listing\'s own shape and its size exactly as written ("60x90 Inch" — never turned round)', q.shape === 'Rectangle' && q.fmt === '60x90 Inch', JSON.stringify(q));
    ok('the card\'s AI title is fixed (Square → Rectangle; its size back to the listing\'s own "60x90 Inch" — the order kept), listed, and passes', job.text === 'Ridhi Rust Orange Hand Block Print Rectangle Tablecloth 60x90 Inch' && /Fixed: Square → Rectangle · 60 X 90 Inch → 60x90 Inch/.test(strip(host.innerHTML)) && job.chk.pass, job.text + ' :: ' + strip(host.innerHTML));
  }

  console.log('== nothing sent ==');
  ok('no POST to Amazon and no listing change asked — only the AI questions and cache reads', C.posts.length === 0 && C.asked.every(q => q.cache), JSON.stringify(C.posts) + JSON.stringify(C.asked.filter(q => !q.cache)));

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  FAIL threw — ' + (e && e.stack || e)); process.exit(1); });
