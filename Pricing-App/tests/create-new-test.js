/* Create Listing — B · New, from competitors ("Flat File Pro" phase 1, 30 Nov 2026): src/app/listing/create-new.js.
 * Real Listing Rules, ListingMatch reader, AI file and Create Listing in a stub page; the backend is mocked (GET ?lfix=comp / ?lfix=cat /
 * ?lfix=schema / ?ai=ask) — no Amazon, no Claude, NOTHING sent (every POST is counted and must stay 0).
 *   node tests/create-new-test.js */
const { load } = require('./listing-rules-test.js');
// (5 Dec 2026, print method) the person answers Step 2 "How is it made?" for our hand block printed fixtures (never assumed by Sellora)
const pmYes = X => { X.cwWb().method = 'block'; return X; };

let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };
const H = 3600000;
const IST = ms => new Date(ms + 5.5 * H).toISOString().slice(0, 16).replace('T', ' ');
const strip = html => String(html).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();

// ---- three competitors (other sellers): one complete, one without bullets / price / rank, one only in the catalogue route ----
const COPY = 'made from soft cotton that gets softer with every single wash';
const COMP = {
  B0COMPAAA1: { asin: 'B0COMPAAA1', title: 'Maison Rectangle Tablecloth 60 x 120 Inch Cotton Table Cover for Dining Kitchen Farmhouse', brand: 'Maison', pt: 'TABLECLOTH',
    browse: 'Tablecloths', path: 'Home & Kitchen › Kitchen & Dining › Table Linens › Tablecloths', rank: { r: 1520, c: 'Tablecloths' }, price: 32.99,
    attributes: { bullet_point: [{ value: `COTTON: ${COPY}, so your table looks good.` }, { value: 'Machine washable cotton tablecloth for dining, kitchen and farmhouse tables.' }],
      material: [{ value: 'Cotton' }], size: [{ value: '60 x 120 Inch' }], item_shape: [{ value: 'Rectangle' }], color: [{ value: 'Blue' }], care_instructions: [{ value: 'Machine Wash' }],
      item_weight: [{ value: 1.4, unit: 'pounds' }], item_dimensions: [{ length: { value: 120, unit: 'inches' }, width: { value: 60, unit: 'inches' } }], main_product_image_locator: [{ media_location: 'x' }] } },
  B0COMPBBB2: { asin: 'B0COMPBBB2', title: 'Etopia Floral Cotton Tablecloth Rectangle Washable Table Cover for Dining Kitchen', brand: 'Etopia', pt: 'TABLECLOTH', browse: '', path: '', rank: null, price: 0,
    attributes: { material: [{ value: 'Cotton' }], pattern: [{ value: 'Floral' }] } },
  B0COMPCCC3: { asin: 'B0COMPCCC3', title: 'Block Print Tablecloth Rectangle Cotton Table Cover Dining Kitchen Washable', brand: 'Generic', pt: 'TABLE_COVER', browse: 'Tablecloths', path: 'Home › Tablecloths', rank: { r: 88000, c: 'Home & Kitchen' }, price: 27.5,
    attributes: { bullet_point: [{ value: 'Hand block printed cotton table cover, washable for dining and kitchen.' }], material: [{ value: 'Cotton' }] } },
};
// ---- the AI's answer: one title with the wrong shape and the size smaller first; a bullet copying a competitor; another brand in the keywords ----
const T1 = 'Ridhi Natural Sage Hand Block Print Rectangle Tablecloth 120x80 Inch';
const T2 = 'Ridhi Natural Sage Hand Block Print Square Cotton Tablecloth 80x120 Inch';
const TLONG = 'Ridhi Natural Sage Hand Block Print Rectangle Cotton Fern Tablecloth 120x80 Inch';
const T3 = 'Ridhi Natural Sage Hand Block Print Rectangle Fern Tablecloth 120x80 Inch';
const B7 = [
  'Hand block printed: every Natural Sage tablecloth is printed by hand with carved wooden blocks, so each piece is a little different from the next one you see.',
  'Made to fit: this rectangle tablecloth measures 80 x 120 inches, made for a long dining table that seats six to eight people for dinner with family.',
  `Soft cotton: ${COPY}, and keeps its colour well after many washes at home.`,
  'Easy care: machine wash cold with like colours and tumble dry low; iron warm if you like a crisp, smooth table for a dinner with friends at home.',
  'For every table: everyday meals, holidays and brunch — the Natural Sage colour goes well with plain plates and with patterned ones as well.',
  'The Fern design: a calm floral print in soft greens and creams that brings a fresh, garden feel to your dining room or your kitchen table.',
  'Gift ready: folded neatly, a good gift for a new home, a wedding or anyone who likes to set a lovely table for the people they love most.',
];
const AIR = { calls: [], status: 'ready', answer: {} };
AIR.answer.new_listing = () => ({ titles: [T1, T2, T3], bullets: B7,
  highlights: 'Natural Sage Hand Block Print Rectangle Tablecloth 120x80 Inch, soft cotton, Fern floral design',
  description: 'A Natural Sage tablecloth in our Fern design, printed by hand with carved wooden blocks on soft cotton.\n\nIt measures 80 x 120 inches and fits a long rectangle dining table. Machine wash cold, tumble dry low.',
  kw: 'ridhi natural sage hand block print tablecloth rectangle table cover 120x80 cotton dining kitchen etopia christmas fern floral washable' });
const aiFetch = async url => {
  const q = Object.fromEntries(new URL(String(url)).searchParams.entries());
  if (q.task === 'status') return { text: async () => JSON.stringify({ ok: true, ready: AIR.status === 'ready', monthUsd: 1, limitUsd: 80, tasks: AIR.tasks !== undefined ? AIR.tasks : ['title', 'bullets', 'description', 'kw', 'season', 'aplus_text', 'ip_rewrite', 'error_explain', 'image_check', 'fix_first', 'title_template', 'bsr_why', 'category_suggest', 'change_result', 'bundle_ideas', 'new_listing', 'follow_family', 'mix_rewrite'] }) };   // (2 Dec 2026) the backend lists its tasks (9 Dec 2026: + mix_rewrite, the backend after the paste)
  AIR.calls.push(q);
  if (AIR.slow) await new Promise(r => setTimeout(r, AIR.slow));   // an AI that does not answer in time
  if (AIR.status !== 'ready') return { text: async () => JSON.stringify({ ok: false, reason: 'AI not set up yet' }) };
  return { text: async () => JSON.stringify({ ok: true, task: q.task, result: (AIR.answer[q.task] || (() => ({})))(q), why: 'x', model: 'claude-sonnet-5-5', costUsd: 0.02, monthUsd: 1, limitUsd: 80, style: null }) };
};
const SCHEMA_REQ = ['item_name', 'brand', 'item_type_keyword', 'externally_assigned_product_identifier', 'purchasable_offer', 'color', 'size', 'bullet_point', 'material'];
const memStore = () => { let v = null; return { get: async () => (v ? JSON.parse(JSON.stringify(v)) : null), put: async x => { v = JSON.parse(JSON.stringify(x)); }, del: async () => { v = null; } }; };

async function setup(o) {
  o = o || {};
  const now = Date.now();
  const posts = [];
  let C;
  const meta = { v: 2, kind: 'full', startedAt: IST(now), finishedAt: IST(now), upTo: IST(now), lastFull: { finishedAt: IST(now), brands: ['SP', 'CPC'], gaveUp: [] }, hash: 'h1',
    parts: { listings: { SP: ['lmListings_SP_1_0'], CPC: ['lmListings_CPC_1_0'] }, catalog: { SP: ['lmCatalog_SP_1_0'], CPC: ['lmCatalog_CPC_1_0'] } } };
  // one of our own listings (its SKU must never be generated again; its product type and theme are ours)
  const tabs = { lmMeta: meta, lmListings_SP_1_0: { b: 'SP', items: { 'RTC211-12080': { sku: 'RTC211-12080', asin: 'B0OURS0001', b: 'SP', pt: 'TABLECLOTH', t: 'Ridhi Rust Orange Hand Block Print Rectangle Tablecloth 120x80 Inch', bl: [], d: '', hl: [], kw: '', lvl: 'child', psku: 'RTC211-P', theme: 'COLOR/SIZE', itk: 'tablecloths', va: { color: 'Rust Orange', size: '120x80' }, img: {}, iss: [], readAt: now, rAt: now } } },
    lmCatalog_SP_1_0: { b: 'SP', items: {} }, lmListings_CPC_1_0: { b: 'CPC', items: {} }, lmCatalog_CPC_1_0: { b: 'CPC', items: {} } };
  const baCall = async q => {
    C.asked.push(q);
    if (q.cache) { const d = tabs[q.cache]; if (!d) throw new Error('nothing cached'); return { ok: true, name: q.cache, data: JSON.parse(JSON.stringify(d)) }; }
    if (q.lfix === 'comp') {
      if (o.noComp) return { error: 'No ASIN found' };            // a backend without the new route answers like the old ASIN lookup
      return { ok: true, items: q.asins.split(',').filter(a => COMP[a]).map(a => JSON.parse(JSON.stringify(COMP[a]))), notFound: q.asins.split(',').filter(a => !COMP[a]) };
    }
    if (q.lfix === 'cat') return { ok: true, items: q.asins.split(',').filter(a => COMP[a]).map(a => ({ asin: a, attributes: Object.assign({ item_name: [{ value: COMP[a].title }], brand: [{ value: COMP[a].brand }] }, COMP[a].attributes) })) };
    if (q.lfix === 'schema' && o.noSchema) throw new Error('schema not readable');
    if (q.lfix === 'schema') {
      const names = String(q.attrs).split(',');
      if (/^zz_sellora_required_/.test(names[0])) return { ok: true, productType: q.pt, attrs: { [names[0]]: { missing: true }, _required: SCHEMA_REQ } };
      return { ok: true, productType: q.pt, attrs: Object.fromEntries(names.map(n => [n, n === 'bullet_point' ? { name: n, title: 'Bullet point', fields: [{ field: 'value', type: 'string' }], maxItems: o.bmax || 5 }
        : { name: n, title: n.replace(/_/g, ' '), fields: [{ field: 'value', type: 'string' }] }])) };
    }
    return {};
  };
  C = load({ lm: true, ws: true, sp: true, fa: true, lh: true, ai: true, pr: true, cl: true, baCall,
    post: body => { posts.push(body); return { ok: true, status: 'ACCEPTED' }; }, setDoc: async () => {},
    ctx: { imOnly() {}, leOnly() {}, leShow() {}, leListEnsure() {}, imListRender() {}, ME: { email: 'v@example.com' }, parentName: (b, asin, f) => f,
      fetch: aiFetch, API: { url: 'https://backend.test/exec', key: 'k' }, sessionStorage: { getItem: () => null, setItem() {} } } });
  C.asked = []; C.posts = posts;
  C.setHealthLoaded(true);
  C.HEALTH.SP = { at: new Date(), rows: [{ brand: 'SP', sku: 'RTC211-12080', asin: 'B0OURS0001', parent: 'B0OURSPAR1', title: tabs.lmListings_SP_1_0.items['RTC211-12080'].t, qty: 5, status: 'Active', channel: 'AMAZON_NA', price: 40, content: {} }] };
  C.HEALTH.CPC = { at: new Date(), rows: [] };
  const mem = { copy: null };
  C.lmStoreUse({ get: async () => mem.copy, put: async c => { mem.copy = JSON.parse(JSON.stringify(c)); return true; } });
  await C.lmEnsure(); await C.lmRefresh();
  C.reset();
  C.clStoreUse(memStore());
  AIR.status = o.ai === false ? 'off' : 'ready';
  if (C.aiStatusCheck) await C.aiStatusCheck();
  return C;
}
const html = C => { C.clDraw(); return C.el('clPane').innerHTML; };
const sends = C => C.posts.length + C.asked.filter(q => q.lcreate || q.lfix === 'patch' || q.lfix === 'put').length;

(async () => {
  console.log('== 1. pasting ASINs or Amazon links ==');
  {
    const C = await setup();
    const p = C.cnParse(`https://www.amazon.com/Maison-Tablecloth/dp/B0COMPAAA1/ref=sr_1_3?keywords=x
      amazon.com/gp/product/b0compbbb2?th=1,  B0COMPCCC3  https://www.amazon.co.uk/gp/aw/d/B0COMPDDD4 https://www.amazon.com/s?k=tablecloth
      B0COMPAAA1  hello  https://example.com/dp/B0COMPEEE5 https://www.amazon.com/x?asin=B0COMPFFF6 B0COMPGGG7`);
    ok('links → their ASIN (/dp/, /gp/product/, /gp/aw/d/, ?asin=), lower case made upper, each once, at most 5', JSON.stringify(p.asins) === JSON.stringify(['B0COMPAAA1', 'B0COMPBBB2', 'B0COMPCCC3', 'B0COMPDDD4', 'B0COMPFFF6']), JSON.stringify(p));
    ok('…one beyond 5 is counted, not taken', p.over === 1, p.over);
    ok('…a search page, a word and a non-Amazon link are named as not ASINs', p.bad.length === 3 && p.bad.includes('hello') && p.bad.some(t => /example\.com/.test(t)) && p.bad.some(t => /s\?k=/.test(t)), JSON.stringify(p.bad));
    ok('a 10-digit ISBN-style ASIN is taken; 9 characters is not', C.cnParse('0316769487 B0SHORT12').asins.join() === '0316769487' && C.cnParse('B0SHORT12').bad.length === 1);
  }

  console.log('== 2. Mode B on the start card, and the READ-ONLY fetch ==');
  const C = await setup();
  {
    let h = html(C);
    ok('the start has two cards: "A · From our SKU (existing)" (on) and "B · New — from competitors"', /A · From our SKU \(existing\)/.test(h) && /B · New — from competitors/.test(h) && /class="cn-mode is-on" data-cl="mode" data-cl-v="clone"/.test(h));
    C.clClick({ dataset: { cl: 'mode', clV: 'new' } });
    h = html(C);
    ok('…B: paste box, Fetch disabled until an ASIN is pasted; the clone box is gone; no other part of the form yet', /data-cn-in="input"/.test(h) && /data-cn="fetch"[^>]*disabled/.test(h) && !/data-cl-in="src"/.test(h) && !/clSecReq/.test(h), strip(h).slice(0, 300));
    C.cnS().input = 'https://www.amazon.com/dp/B0COMPAAA1 B0COMPBBB2 B0COMPCCC3 B0NOTHERE9';
    h = html(C);
    ok('…pasted: 4 ASIN chips, "Fetch 4" enabled', (h.match(/class="cn-chip">B0/g) || []).length === 4 && /data-cn="fetch"[^>]*>Fetch 4</.test(h));
    await C.cnFetch();
    const s = C.cnS();
    ok('fetch: ?lfix=comp asked once, with the 4 ASINs, a GET read — nothing sent', C.asked.filter(q => q.lfix === 'comp').length === 1 && C.asked.find(q => q.lfix === 'comp').asins === 'B0COMPAAA1,B0COMPBBB2,B0COMPCCC3,B0NOTHERE9' && sends(C) === 0);
    // (9 Dec 2026) our account reads amazon.com: "Read 3 of 4 from amazon.com — B0NOTHERE9 not found on amazon.com"
    ok('…3 read, B0NOTHERE9 said "not found on amazon.com"', s.comps.length === 3 && s.notFound.join() === 'B0NOTHERE9' && /Read 3 of 4 from amazon\.com — B0NOTHERE9 not found on amazon\.com/.test(C.getCL().msg), C.getCL().msg);
    const a = s.comps[0];
    ok('…A: title, brand, product type, category path, BSR, price, bullets', a.title.startsWith('Maison Rectangle') && a.brand === 'Maison' && a.pt === 'TABLECLOTH' && /Table Linens › Tablecloths/.test(a.path) && a.rank.r === 1520 && a.price === 32.99 && a.bullets.length === 2);
    ok('…key attributes: material, size, shape, colour, care, weight, dimensions (pictures never)', a.attrs.material === 'Cotton' && a.attrs.size === '60 x 120 Inch' && a.attrs.shape === 'Rectangle' && a.attrs.colour === 'Blue' && a.attrs.care === 'Machine Wash'
      && a.attrs.weight === '1.4 pounds' && a.attrs.dims === '120 x 60 inches' && !JSON.stringify(a).includes('media_location'), JSON.stringify(a.attrs));
    const b = s.comps[1];
    ok('…B with missing data: "Not read: bullet points, sales rank, price, category" — nothing guessed', b.missing.join(', ') === 'bullet points, sales rank, price, category' && b.price === 0 && b.rank === null, b.missing.join(', '));
    ok('…the product type box: the competitors\' most common one (TABLECLOTH 2 of 3), the product word from it', s.basics.pt === 'TABLECLOTH' && s.basics.product === 'Tablecloth');
    h = html(C);
    ok('…5 small cards side by side (3 here) with BSR #1,520, $32.99', (h.match(/data-cn-comp=/g) || []).length === 3 && /BSR <b>#1,520<\/b>/.test(h) && /\$32\.99/.test(h));
    const common = C.cnCommon(s.comps).map(x => x.w);
    ok('COMMON WORDS: what most of them use (tablecloth, rectangle, cotton, dining, kitchen, washable…) — never a brand name (Maison, Etopia, Generic)', ['tablecloth', 'rectangle', 'cotton', 'dining', 'kitchen'].every(w => common.includes(w))
      && !common.some(w => /maison|etopia|generic/.test(w)), common.join(', '));
    ok('…no small words, no numbers', !common.some(w => /^(for|the|and|inch|\d+)$/.test(w)));
    ok('…shown under "Common words"', /Common words/.test(h) && /class="cn-chip" title="3 of 3">tablecloth/.test(h));
    require('fs').writeFileSync(require('path').join(require('os').tmpdir(), 'cn-fetch.html'), h);
    ok('…one competitor only: no common words ("need 2 or more competitors")', C.cnCommon(s.comps.slice(0, 1)).length === 0);
  }
  {
    const D = await setup({ noComp: true });
    D.clClick({ dataset: { cl: 'mode', clV: 'new' } });
    D.cnS().input = 'B0COMPAAA1 B0COMPBBB2';
    await D.cnFetch();
    const s = D.cnS();
    ok('backend without ?lfix=comp (not deployed): the live ?lfix=cat read instead — title, bullets, attributes; rank / price / product type said missing', s.via === 'cat' && s.comps.length === 2 && s.comps[0].title.startsWith('Maison') && s.comps[0].bullets.length === 2
      && s.comps[0].missing.includes('sales rank') && s.comps[0].missing.includes('product type') && /need the backend update/.test(D.getCL().msg) && sends(D) === 0, D.getCL().msg);
    ok('…the product type then comes from OUR listings with the same item type keyword — or stays for the person to type', s.basics.pt === '' || s.basics.pt === 'TABLECLOTH', s.basics.pt);
  }

  console.log('== 3. our basics and ✨ Generate (AI) — every option through our house-style fixes and checks ==');
  {
    const s = C.cnS();
    pmYes(C) && Object.assign(s.basics, { colour: 'natural sage', size: '80x120', material: '100% Cotton', design: 'Fern', price: '39.99' });
    let h = html(C);
    ok('size typed "80x120": accepted as typed — no "Size order" suggestion (2 Dec 2026)', !/Size order/.test(h) && !/data-cn="sizeuse"/.test(h));
    const fx = C.cnFacts();
    ok('our title order from the facts: Brand · Colour · Hand Block Print · Shape · Product · Size Inch — the size as typed (80x120)', fx.F.order === 'Ridhi Natural Sage Hand Block Print Rectangle Tablecloth 80x120 Inch', fx.F.order);
    AIR.calls.length = 0;
    await C.cnGenerate();
    const q = AIR.calls.find(x => x.task === 'new_listing');
    const d = q ? JSON.parse(q.d) : {};
    ok('ONE AI question, page task new_listing, no SKU', AIR.calls.length === 1 && q && !q.sku && !q.asin);
    ok('…told our facts (the size as typed, the shape), our order, the limits, the protected words', d.ours.size === '80x120 Inch' && d.ours.shape === 'Rectangle' && d.ours.colour === 'Natural Sage' && d.order === fx.F.order && d.max === 75 && d.kwMax === 249 && d.words.includes('Ridhi'), JSON.stringify(d.ours));
    // (9 Dec 2026) THE MIX: their brand names taken out before they are sent ("Maison Rectangle Tablecloth …" → "Rectangle Tablecloth …")
    ok('…the competitors (trimmed, their brand names taken out) as inspiration, the common words, the mix points, ≤ 8,000 characters', d.competitors.length === 3 && d.competitors[0].t.startsWith('Rectangle Tablecloth') && !/Maison|Etopia/.test(JSON.stringify(d.competitors))
      && d.common.includes('tablecloth') && d.mix && d.mix.of === 3 && d.mix.never.includes('Maison') && q.d.length <= 8000, [q.d.length, d.competitors[0].t, JSON.stringify(d.mix && d.mix.never)]);
    ok('…the bullet maximum read from Amazon\'s schema (?lfix=schema bullet_point, read-only)', C.asked.some(x => x.lfix === 'schema' && x.attrs === 'bullet_point') && s.bmax === 5);
    const g = s.gen;
    ok('3 titles, 7 bullets, Item Highlights, a description, search terms', g.titles.length === 3 && g.bullets.length === 7 && g.hl.text && g.desc.text && g.kw.text);
    ok('title 2 fixed by our rules: Square → Rectangle (the size says so); its size "80x120 Inch" kept as typed', g.titles[1].text === 'Ridhi Natural Sage Hand Block Print Rectangle Cotton Tablecloth 80x120 Inch'
      && g.titles[1].fixed.includes('Square → Rectangle') && !g.titles[1].fixed.some(f => /120x80/.test(f)), JSON.stringify(g.titles[1]));
    const tj = g.titles.map(t => C.cnJudge('title', t.text));
    ok('…all 3 titles pass every title rule we check (after the fixes)', tj.every(r => r.pass), JSON.stringify(tj.map(r => r.fails)));
    ok('bullet 2: "80 x 120 inches" kept exactly as written (never turned round, no Fixed: for it)', /80 x 120 inches/.test(g.bullets[1].text) && !(g.bullets[1].fixed || []).some(f => /120 x 80/.test(f)), JSON.stringify(g.bullets[1]));
    const bj = g.bullets.map(b => C.cnJudge('bullet', b.text));
    // (3 Dec 2026) an AI bullet that copies a competitor is NOT used: that bullet is written by our rules instead (listing-copy.js cpyPickBullets)
    ok('COPIED-PHRASE GUARD: the AI\'s bullet 3 copies 12 words of B0COMPAAA1 — the guard finds it, and that bullet is written by our rules instead', C.cnCopied(B7[2], C.cnS().comps).some(x => x.n === 12 && x.asin === 'B0COMPAAA1')
      && !bj[2].fails.some(f => /copies/.test(f)) && g.bullets[2].text !== B7[2] && g.picked.bullets === 'mixed', JSON.stringify([bj[2].fails, g.bullets[2].text, g.picked]));
    ok('…a copied phrase is Important (🟠), never Can wait', C.prLevel ? C.prLevel({ stock: null, live: true, problems: ['copied'] }) === 'imp' : true);
    ok('…the other 6 bullets pass', bj.filter((r, i) => i !== 2).every(r => r.pass), JSON.stringify(bj.map(r => r.fails)));
    // (3 Dec 2026) the AI's description says "Machine wash cold" though no care was given: never invented — our rules' description instead
    ok('description: the AI\'s says "Machine wash" (no care given) → our rules\' instead, the size as typed ("80x120 inches"), passes', g.picked.desc === 'rules' && !/machine wash/i.test(g.desc.text) && /80x120 inches/.test(g.desc.text) && C.cnJudge('desc', g.desc.text).pass, JSON.stringify([g.picked, C.cnJudge('desc', g.desc.text)]));
    ok('Item Highlights within 125, passes', g.hl.text.length <= 125 && C.cnJudge('hl', g.hl.text).pass, JSON.stringify(C.cnJudge('hl', g.hl.text)));
    ok('search terms: another brand (etopia) and an out-of-listing season (christmas) out by our word rules; ≤ 249 bytes; pass', !/etopia|christmas/.test(g.kw.text) && C.cnJudge('kw', g.kw.text).pass && C.lrKwCheck(g.kw.text, 249).bytes <= 249, g.kw.text);
    ok('the guard itself: 7 shared words are not "copied", 8 are', C.cnCopied('one two three four five six seven', [{ asin: 'B0X', title: 'one two three four five six seven', bullets: [] }]).length === 0
      && C.cnCopied('a b c d e f g h tail', [{ asin: 'B0X', title: 'zz a b c d e f g h', bullets: [] }]).length === 1);
    h = html(C);
    ok('the options on screen: a radio per title (each 60–75, the best passing one picked), 7 bullet rows with tick boxes, drag handles and ↑ ↓', (h.match(/data-cn-pick=/g) || []).length === g.titles.length && g.titles.every(t => t.text.length >= 60 && t.text.length <= 75) && new RegExp(`data-cn-pick="${g.pick}" checked`).test(h)
      && (h.match(/data-cn-tick=/g) || []).length === 7 && (h.match(/draggable="true"/g) || []).length === 7 && (h.match(/data-cn="up"/g) || []).length === 7);
    ok('…first 5 bullets ticked: "5 of 5 allowed"; the other 2 cannot be ticked while 5 are', /data-cn-count>5 of 5 allowed</.test(h) && (h.match(/data-cn-tick="\d" aria-label="Use bullet \d" disabled/g) || []).length === 2);
    ok('…issues in plain words (a field the AI failed: "written by our rules instead"); "Fixed:" lines; Use selected always there', /data-cpy-fell="bullets">Some bullets failed our checks/.test(h) && /data-cpy-fell="desc"/.test(h) && /Fixed: Square → Rectangle/.test(h) && /data-cn="use"/.test(h));
    ok('ticking a 6th of 5 is refused; untick one then tick it', !C.cnTick(5, true) && C.cnTick(0, false) && C.cnTick(5, true) && s.gen.on.filter(Boolean).length === 5);
    C.cnTick(5, false); C.cnTick(0, true);
    ok('reorder: bullet 5 moved to the top (drag / ↑)', C.cnMove(4, 0) && s.gen.order[0] === 4);
    ok('a title over 75 is flagged in plain words (never cut by Sellora)', C.cnJudge('title', TLONG).fails.some(f => /over 75/.test(f)), JSON.stringify(C.cnJudge('title', TLONG).fails));
    s.gen.pick = 2;
    ok('nothing sent while writing', sends(C) === 0);
    require('fs').writeFileSync(require('path').join(require('os').tmpdir(), 'cn-gen.html'), html(C));
  }

  console.log('== 4. Use selected → the normal Create Listing form ==');
  {
    const s = C.cnS();
    await C.cnUse();
    const L = C.getCL();
    ok('the picked title (option 3), the ticked bullets in their order (the moved one first, the copied one untouched by the guard — the person decides)', L.title === s.gen.titles[2].text
      && L.bullets[0] === s.gen.bullets[4].text && L.bullets.filter(Boolean).length === 5, JSON.stringify(L.bullets.slice(0, 2)));
    ok('…product type, colour (capitalised), size as typed, price, description, keywords, Item Highlights (title_differentiation), material', L.pt === 'TABLECLOTH' && L.colour === 'Natural Sage' && L.size === '80x120' && L.price === '39.99'
      && L.desc === s.gen.desc.text && L.kw === s.gen.kw.text && L.fields.title_differentiation === s.gen.hl.text && L.fields.material === '100% Cotton', JSON.stringify({ pt: L.pt, colour: L.colour, size: L.size }));
    ok('…a NEW family: theme from our own TABLECLOTH listings (COLOR/SIZE), the parent SKU box to type', L.newFamily === true && L.theme === 'COLOR/SIZE');
    ok('…the required fields read from Amazon\'s schema for TABLECLOTH (read-only)', L.schema && L.schema.pt === 'TABLECLOTH' && L.schema.required.length === SCHEMA_REQ.length);
    const a = C.clAttributes();
    ok('…the attributes Create Listing would send: title, bullets, Item Highlights, colour, size, item_shape from the size, brand from our rules, item type keyword from our TABLECLOTH listings', a.item_type_keyword && a.item_type_keyword[0].value === 'tablecloths' && a.item_name[0].value === L.title && a.bullet_point.length === 5 && a.title_differentiation[0].value === s.gen.hl.text
      && a.color[0].value === 'Natural Sage' && a.size[0].value === '80x120' && a.item_shape && a.item_shape[0].value === 'Rectangle' && a.brand && a.brand[0].value === 'Ridhi', JSON.stringify(Object.keys(a)));
    const h = html(C);
    ok('…the rest of Create Listing now on screen (readiness, new listing, required fields, content, pre-submit, Create)', /id="clReady"/.test(h) && /clSecNew/.test(h) && /clSecReq/.test(h) && /clSecTitle/.test(h) && /5 · Pre-submit check/.test(h) && /6 · Create/.test(h));
    ok('…"new family" with the parent SKU box and the plain note', /new family<\/span> parent SKU <input data-cl-in="parentSku"/.test(h) && /goes first, as the parent row of the flat file/.test(h));
    require('fs').writeFileSync(require('path').join(require('os').tmpdir(), 'cn-used.html'), h);
    L.sku = 'RTC211-12080';
    ok('…an existing SKU of ours is still refused by the pre-submit check', C.clPreSubmit().checks.some(x => x.t === 'A new SKU' && !x.ok && /already a listing of ours/.test(x.why)));
    L.sku = 'RTC305-12080';
    const pre = C.clPreSubmit();
    ok('…the content checks run on it as on a clone (title passes)', pre.checks.find(x => x.t === 'The title passes our title rules').ok, JSON.stringify(pre.checks.map(x => [x.t, x.ok, x.why])));
    C.clCreate();
    ok('Create on the test copy: nothing sent (local copy) — and nothing was sent by Mode B at all', sends(C) === 0 && C.posts.length === 0);
    await C.clDraftSave();
    const kept = await C.getCL();
    ok('the draft keeps Mode B (competitors, basics, options, picks)', kept.mode === 'new' && kept.cn && kept.cn.comps.length === 3 && kept.cn.gen.pick === 2);
  }

  console.log('== 5. without the AI: prepared by our rules from the typed facts only ==');
  {
    const D = await setup({ ai: false, bmax: 10 });
    D.clClick({ dataset: { cl: 'mode', clV: 'new' } });
    D.cnS().input = 'B0COMPAAA1 B0COMPCCC3';
    await D.cnFetch();
    pmYes(D) && Object.assign(D.cnS().basics, { colour: 'Indigo', size: '54x54', material: 'Cotton', design: 'Fern' });
    AIR.calls.length = 0;
    await D.cnGenerate();
    const g = D.cnS().gen;
    ok('the AI not set up: our rules prepare it ("Prepared by our rules", the reason said); the titles in our order with the Square shape', g.by === 'rules' && /^Ridhi Indigo (\w+ )?Hand Block Print Square (\w+ )?Tablecloth 54x54 Inch$/.test(g.titles[0].text) && g.titles.every(t => t.text.length >= 60 && t.text.length <= 75) && /Prepared by our rules/.test(D.getCL().msg), JSON.stringify([AIR.calls.map(c => c.task), g.by, D.getCL().msg]));
    ok('…no competitor fact copied into ours (their 60 x 120, Blue never appear)', !JSON.stringify(g).match(/60 x 120|\bBlue\b/));
    ok('…a product type allowing 10 bullets: "N of 10 allowed"', D.cnS().bmax === 10 && /of 10 allowed/.test(html(D)));
    ok('…nothing sent', sends(D) === 0);
  }

  console.log('== 6. (2 Dec 2026) ✨ Generate never stays spinning: a backend without new_listing, an AI that does not answer ==');
  {
    const gen = async (o) => {
      AIR.tasks = o.tasks; AIR.slow = o.slow || 0; AIR.status = 'ready';
      const D = await setup({});
      if (o.timeoutMs) D.AI.timeoutMs = o.timeoutMs;
      D.clClick({ dataset: { cl: 'mode', clV: 'new' } });
      D.cnS().input = 'B0COMPAAA1 B0COMPCCC3';
      await D.cnFetch();
      pmYes(D) && Object.assign(D.cnS().basics, { colour: 'Indigo', size: '54x54', material: 'Cotton', design: 'Fern' });
      AIR.calls.length = 0;
      await D.cnGenerate();
      AIR.slow = 0; AIR.tasks = undefined;
      return D;
    };
    let D = await gen({ tasks: ['title', 'bullets', 'description', 'kw'] });
    let g = D.cnS().gen, m = D.getCL().msg || '';
    ok('the backend does not list new_listing: NO AI question; our rules; "Prepared by our rules (AI comes after the backend update)"; not busy', AIR.calls.length === 0 && g.by === 'rules' && /Prepared by our rules \(AI comes after the backend update\)/.test(m + ' ' + html(D)) && !D.cnS().busy && !D.getCL().busy,
      m + ' | ' + AIR.calls.map(x => x.task).join());
    D = await gen({ slow: 400, timeoutMs: 60 });
    g = D.cnS().gen; m = D.getCL().msg || '';
    ok('an AI that does not answer in time: "AI didn\'t answer — using our rules"; our rules\' titles; not busy', g.by === 'rules' && /AI didn't answer — using our rules/.test(m + ' ' + html(D)) && /^Ridhi Indigo (\w+ )?Hand Block Print Square (\w+ )?Tablecloth 54x54 Inch$/.test(g.titles[0].text) && g.titles[0].text.length >= 60 && !D.cnS().busy && !D.getCL().busy, m);
    await new Promise(r => setTimeout(r, 450));
  }

  console.log('== 7. (2 Dec 2026) rules-mode text: up to the category maximum, real facts only, the brand\'s full name, no weak search words ==');
  {
    const D = await setup({ ai: false, bmax: 7 });
    D.clClick({ dataset: { cl: 'mode', clV: 'new' } });
    D.cnS().input = 'B0COMPAAA1 B0COMPCCC3';
    await D.cnFetch();
    // the competitors also write weak words (each in both): "design", "enhances", "charm", "decor"
    D.cnS().comps.forEach(c => { c.bullets = (c.bullets || []).concat(['This design enhances the charm of any decor.']); });
    Object.assign(D.getCL(), { brand: 'CPC', brandName: 'CPC' });
    pmYes(D) && Object.assign(D.cnS().basics, { pt: 'TABLECLOTH', colour: 'Indigo', size: '90x60', material: '100% Cotton', design: 'Fern', print: 'Hand Block Print', pack: '1', care: 'Machine wash cold, tumble dry low' });
    await D.cnGenerate();
    const g = D.cnS().gen, bl = g.bullets.map(x => x.text);
    ok('TABLECLOTH allows 7 bullets: exactly 5 written from our facts (13 Dec 2026) — all 5 ticked', D.cnS().bmax === 7 && bl.length === 5 && g.on.filter(Boolean).length === 5, bl.join(' | '));
    ok('…from real facts only: no "printed in our own studio", no "the material is the one named here and on the label"', !/own studio|named here and on the label/i.test(JSON.stringify(g)), bl.join(' | '));
    // (3 Dec 2026) written like a copywriter (listing-copy.js): our headings, benefit → fact → use, the same facts
    ok('…the facts in them: 100% cotton, the Fern pattern in Indigo, the typed care, hand block printed', bl.some(b => /^SOFT FABRIC - Soft, breathable 100% cotton/.test(b)) && bl.some(b => /The Fern botanical pattern in Indigo/.test(b)) && bl.some(b => /^EASY CARE - .*Machine wash cold, tumble dry low\./.test(b)) && bl.some(b => /hand block printed/.test(b)), bl.join(' | '));
    ok('the description\'s brand line: "From Cotton Print Club" (never "From CPC")', /From Cotton Print Club, hand block printed with care\./.test(g.desc.text) && !/From CPC\b/.test(g.desc.text), g.desc.text);
    const kw = g.kw.text;
    ok('search terms: no "enhances", no "charm", no lone "design" / "decor"', !/\benhances?\b|\bcharm/i.test(kw) && !/(^|\s)(design|decor)(\s|$)/i.test(kw), kw);
    // the schema not readable: TABLECLOTH still 7
    const E = await setup({ ai: false, noSchema: true });
    const m1 = await E.cnBulletMax('TABLECLOTH'), m2 = await E.cnBulletMax('PLACEMAT');
    ok('…Amazon\'s schema could not be read: TABLECLOTH still allows 7, another type 5', m1 === 7 && m2 === 5, m1 + ' ' + m2);
    ok('…nothing sent', sends(D) === 0);
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(1); });
