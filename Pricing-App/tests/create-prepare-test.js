/* Intelligent Create Listing (30 Nov 2026): src/app/listing/create-listing.js — empty colour / size boxes (the clone's only a placeholder),
 * item_shape from the new size, the SKU from the family's pattern, the required fields prepared from the family (marked), ✨ Prepare listing
 * (title, bullets, description, search terms in one go, each fixed by our rules, Use it always enabled, Use all), search terms CORRECTED not
 * rewritten (listing-ai.js aiKwClean / aiKwDiff: phrases whole, the important words may repeat the title, no shape against the size, the
 * diff kept · removed · added), and the readiness checklist with its plain summary. Real Listing Rules, ListingMatch reader and AI file in a
 * stub page; the backend is mocked here (GET ?ai=ask, ?lfix=schema) — no Amazon, no Claude, nothing sent.
 *   node tests/create-prepare-test.js */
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
const T = (colour, shape, size) => `Ridhi ${colour} Hand Block Print ${shape} Tablecloth ${size} Inch`;
const BL = c => [
  `Hand block printed: every ${c} tablecloth is printed by hand with carved wooden blocks, so each piece is a little different.`,
  'Made to fit: this rectangular tablecloth measures 80 x 120 inches, made for a table that seats six to eight people at dinner.',
  'Soft cotton: a soft, thick cotton that feels good in the hand and gets softer with every wash, the way a good tablecloth should.',
  'Easy care: machine wash cold with like colours and tumble dry low; iron warm if you like a crisp table for a dinner with friends.',
  'For every table: everyday meals, holidays and brunch — the colour goes well with plain plates and with patterned ones as well.'];
const KW_SRC = 'rectangular tablecloth natural spring hand block print table cover 120x80 cotton dining linen';
const KIDS = [
  { sku: 'RTC211-80120', t: T('Natural Spring', 'Rectangle', '80x120'), va: { color: 'Natural Spring', size: '120x80', material: 'Cotton', item_shape: 'Rectangle', pattern: 'Floral', care_instructions: 'Machine Wash' }, kw: KW_SRC },
  { sku: 'RTC211-6090', t: T('Rust Orange', 'Rectangle', '60x90'), va: { color: 'Rust Orange', size: '60x90', material: 'Cotton', fabric_type: '100% Cotton', country_of_origin: 'IN', care_instructions: 'Machine Wash', item_shape: 'Rectangle' }, kw: 'table cover' },
  { sku: 'RTC211-6060', t: T('Sage Leaf', 'Square', '60x60'), va: { color: 'Sage Leaf', size: '60x60', material: 'Cotton', fabric_type: '100% Cotton', country_of_origin: 'IN', care_instructions: 'Hand Wash', item_shape: 'Square' }, kw: 'table cover' },
];
const PARENT = 'RTC211-P';
const SCHEMA_REQ = ['item_name', 'brand', 'item_type_keyword', 'externally_assigned_product_identifier', 'purchasable_offer', 'color', 'size', 'bullet_point', 'fabric_type', 'material',
  'country_of_origin', 'supplier_declared_dg_hz_regulation', 'care_instructions', 'pattern'];
const AIR = { calls: [], status: 'ready', answer: {} };
const aiFetch = async url => {
  const q = Object.fromEntries(new URL(String(url)).searchParams.entries());
  if (q.task === 'status') return { text: async () => JSON.stringify({ ok: true, ready: AIR.status === 'ready', monthUsd: 1, limitUsd: 80, tasks: AIR.tasks !== undefined ? AIR.tasks : ['title', 'bullets', 'description', 'kw', 'season', 'aplus_text', 'ip_rewrite', 'error_explain', 'image_check', 'fix_first', 'title_template', 'bsr_why', 'category_suggest', 'change_result', 'bundle_ideas', 'new_listing'] }) };   // (2 Dec 2026) the backend lists its tasks (not follow_family: this suite is the four questions)
  AIR.calls.push(q);
  if (AIR.slow) await new Promise(r => setTimeout(r, AIR.slow));   // an AI that does not answer in time
  const res = (AIR.answer[q.task] || (() => ({})))(q);
  return { text: async () => JSON.stringify({ ok: true, task: q.task, result: res, why: 'x', model: 'claude-sonnet-5-5', costUsd: 0.01, monthUsd: 1, limitUsd: 80, style: null }) };
};
function cacheOf(at) {
  const items = {}, cat = {};
  KIDS.forEach(k => {
    items[k.sku] = { sku: k.sku, asin: A(k.sku), b: 'SP', as: 'BUYABLE,DISCOVERABLE', pt: 'TABLECLOTH', t: k.t, bl: BL(k.va.color), d: `A ${k.va.color} tablecloth, 80 x 120 inches, printed by hand on soft cotton. `.repeat(3), hl: [], kw: k.kw,
      lvl: 'child', psku: PARENT, theme: 'COLOR_NAME', itk: 'tablecloths', va: k.va, img: {}, iss: [], readAt: at, rs: 'Active', price: 40, ch: 'AMAZON_NA', rAt: at, fba: 5, fyp: null, inSupReport: false, sup: null };
    cat[A(k.sku)] = { asin: A(k.sku), t: k.t, brand: '', img: {}, pa: [A(PARENT)], kids: [], theme: 'COLOR_NAME', tattrs: [], vals: {}, bc: 'Home & Kitchen', rk: { main: null, sub: null }, aplus: null, readAt: at };
  });
  const meta = { v: 2, kind: 'full', startedAt: IST(at), finishedAt: IST(at), upTo: IST(at), lastFull: { finishedAt: IST(at), brands: ['SP', 'CPC'], gaveUp: [] }, hash: 'h9',
    parts: { listings: { SP: ['lmListings_SP_1_0'], CPC: ['lmListings_CPC_1_0'] }, catalog: { SP: ['lmCatalog_SP_1_0'], CPC: ['lmCatalog_CPC_1_0'] } } };
  return { lmMeta: meta, lmListings_SP_1_0: { b: 'SP', items }, lmCatalog_SP_1_0: { b: 'SP', items: cat }, lmListings_CPC_1_0: { b: 'CPC', items: {} }, lmCatalog_CPC_1_0: { b: 'CPC', items: {} } };
}
const memStore = () => { let v = null; return { get: async () => (v ? JSON.parse(JSON.stringify(v)) : null), put: async x => { v = JSON.parse(JSON.stringify(x)); }, del: async () => { v = null; } }; };
async function setup(opts) {
  opts = opts || {};
  const now = Date.now();
  const tabs = cacheOf(now - H);
  let C;
  const posts = [];
  const baCall = async q => {
    C.asked.push(q);
    if (q.cache) { const d = tabs[q.cache]; if (!d) throw new Error('nothing cached'); return { ok: true, name: q.cache, data: JSON.parse(JSON.stringify(d)) }; }
    if (q.lfix === 'get') {
      // Amazon's read (read-only): RTC211-7777 is on Amazon but not in the listing cache; anything else unknown is not on Amazon either
      if (q.sku !== 'RTC211-7777' && !KIDS.some(k => k.sku === q.sku)) return { ok: false, error: 'Reading listing ' + q.sku + ': NOT_FOUND' };
      return { ok: true, productType: 'TABLECLOTH', sku: q.sku, asin: 'B0AMZ7777X', status: ['BUYABLE'], issues: [], title: T('Moss Green', 'Rectangle', '70x70'),
        attributes: { item_name: [{ value: T('Moss Green', 'Rectangle', '70x70'), language_tag: 'en_US' }], color: [{ value: 'Moss Green', language_tag: 'en_US' }], size: [{ value: '70x70', language_tag: 'en_US' }],
          brand: [{ value: 'Ridhi', language_tag: 'en_US' }], item_type_keyword: [{ value: 'tablecloths' }], child_parent_sku_relationship: [{ child_relationship_type: 'variation', parent_sku: 'SP-RTC' }],
          variation_theme: [{ name: 'COLOR/SIZE' }], bullet_point: [{ value: 'One bullet.', language_tag: 'en_US' }], main_product_image_locator: [{ media_location: 'https://x/y.jpg' }],
          externally_assigned_product_identifier: [{ type: 'upc', value: '012345678905' }] } };
    }
    if (q.lfix === 'schema') {
      const names = String(q.attrs).split(',');
      if (/^zz_sellora_required_/.test(names[0])) return { ok: true, productType: 'TABLECLOTH', attrs: { [names[0]]: { missing: true }, _required: SCHEMA_REQ } };
      const shape = n => (n === 'purchasable_offer' || n === 'externally_assigned_product_identifier' ? { name: n, title: n.replace(/_/g, ' '), fields: [{ field: 'value' }, { field: 'unit' }] }
        : n === 'supplier_declared_dg_hz_regulation' ? { name: n, title: 'Dangerous goods', fields: [{ field: 'value', type: 'string', enum: ['not_applicable', 'ghs', 'other'] }] }
          : { name: n, title: n.replace(/_/g, ' '), fields: [{ field: 'value', type: 'string' }] });
      return { ok: true, productType: 'TABLECLOTH', attrs: Object.fromEntries(names.map(n => [n, shape(n)])) };
    }
    return {};
  };
  const scrolled = [];
  C = load({ lm: true, ws: true, sp: true, fa: true, lh: true, ai: true, pr: true, cl: true, baCall,
    post: body => { posts.push(body); return { ok: true, status: 'ACCEPTED' }; }, setDoc: async () => {},
    ctx: { imOnly() {}, leOnly() {}, leShow() {}, leListEnsure() {}, imListRender() {}, ME: { email: 'v@example.com' }, parentName: (b, asin, f) => f,
      fetch: aiFetch, API: { url: 'https://backend.test/exec', key: 'k' }, sessionStorage: { getItem: () => null, setItem() {} } } });
  C.asked = []; C.posts = posts; C.scrolled = scrolled;
  C.setHealthLoaded(true);
  C.LI_WS.stored = true;
  C.SP.log = []; C.FA.log = [];
  C.HEALTH.SP = { at: new Date(), rows: KIDS.map(k => ({ brand: 'SP', sku: k.sku, asin: A(k.sku), parent: A(PARENT), title: k.t, qty: 5, status: 'Active', channel: 'AMAZON_NA', price: 40, aplus: true, aplusAt: now, checked: now,
    content: { titleLen: k.t.length, images: 8, bullets: 5, descLen: 300, title: k.t } })) };
  C.HEALTH.CPC = { at: new Date(), rows: [] };
  C.setCat('SP', Object.fromEntries(KIDS.map(k => [k.sku, { subcat: 'Tablecloth', color: k.va.color, size: k.va.size }])));
  const mem = { copy: null };
  C.lmStoreUse({ get: async () => mem.copy, put: async c => { mem.copy = JSON.parse(JSON.stringify(c)); return true; } });
  if (!opts.cold) { await C.lmEnsure(); await C.lmRefresh(); }        // cold: the listing cache not loaded yet (Create Listing opened first)
  C.reset();
  C.clStoreUse(memStore());
  if (C.aiStatusCheck) await C.aiStatusCheck();
  return C;
}
const html = C => { C.clDraw(); return C.el('clPane').innerHTML; };
const cardOf = (h, f) => { const i = h.indexOf(`data-cl-ai="${f}"`); if (i < 0) return ''; const a = h.lastIndexOf('<div class="ai-card cl-ai"', i); return h.slice(a, h.indexOf('<div class="ai-foot', i)); };

(async () => {
  // the AI's answers: the old shape and size the AI sometimes keeps, a lone "print" beside "hand block print", another brand, one new word
  AIR.answer.title = () => ({ title: 'Ridhi Indigo Garden Hand Block Print Rectangle Tablecloth 54 × 54 Inch' });
  AIR.answer.bullets = q => ({ bullets: BL('Natural Spring') });
  AIR.answer.description = () => ({ description: 'A Natural Spring tablecloth, 80 x 120 inches, printed by hand on soft cotton with carved wooden blocks. Wash cold, dry low.' });
  AIR.answer.kw = q => ({ kw: q.now.replace('square', 'rectangular').replace('hand block print', 'hand block print print') + ' pottery barn wedding' });

  const C = await setup();
  console.log('== A1. the colour / size boxes after "Copy from this SKU": empty, the clone\'s only as a placeholder ==');
  {
    ok('Copy from RTC211-80120', pmYes(C).clClone('RTC211-80120'));
    const L = C.getCL(), h = html(C);
    ok('the Colour and Size boxes are EMPTY, the clone\'s as grey placeholders "was Natural Spring" / "was 120x80"', L.colour === '' && L.size === ''
      && /data-cl-in="colour" value="" placeholder="was Natural Spring"/.test(h) && /data-cl-in="size" value="" placeholder="was 120x80"/.test(h), (h.match(/data-cl-in="(colour|size)"[^>]*>/g) || []).join(' '));
    ok('…empty → "Type the new colour" / "Type the new size"', /Type the new colour/.test(h) && /Type the new size/.test(h));
    ok('…no check and no AI reads the placeholder: the rules\' colour / size are empty, nothing of the clone\'s is sent', C.clAttributes().color === undefined && C.clAttributes().size === undefined
      && C.clPreSubmit().checks.some(x => /type the new colour \/ size/.test(x.why)));
    AIR.calls.length = 0;
    await C.clPrepare();
    ok('…Prepare listing with empty boxes: asks for them, no AI call', AIR.calls.length === 0 && /Type the new colour and size first/.test(C.getCL().msg), C.getCL().msg);
  }

  console.log('== A2 / B5. the new values: item_shape from the size, the SKU from the family\'s pattern ==');
  {
    const L = C.getCL();
    Object.assign(L, { colour: 'Indigo Garden', size: '54x54', price: '39.99' });
    ok('item_shape set from the new size: Square (the clone was Rectangle)', C.clAttributes().item_shape[0].value === 'Square', JSON.stringify(C.clAttributes().item_shape));
    ok('…the size box shows "Shape: Square (from the size)"', /Shape: <b>Square<\/b> \(from the size\)/.test(html(C)));
    const sg = C.clSkuSuggest();
    ok('SKU from the family\'s pattern: RTC211-80120 (120x80) → RTC211-5454 for 54x54, not taken', sg && sg.sku === 'RTC211-5454' && !sg.taken, JSON.stringify(sg));
    ok('…offered beside the SKU box ("Use RTC211-5454"), editable', /data-cl="skuuse" data-cl-v="RTC211-5454"[^>]*>Use RTC211-5454/.test(html(C)));
    L.size = '60x90';
    const sg2 = C.clSkuSuggest();
    ok('…a size the family already has (60x90 → RTC211-6090) is warned: "already a listing of ours"', sg2.sku === 'RTC211-6090' && sg2.taken && /already a listing of ours/.test(html(C)), JSON.stringify(sg2));
    L.size = '70 Round';
    // (14 Dec 2026) the copied SKU writes 120x80 — it cannot show how a ROUND size is written: asked once in step 3 (sku-size.js), never
    // our Round sizes code by itself; no suggestion until then
    ok('…a round size the copied SKU cannot show: no suggestion yet (asked in step 3); shape Round', C.clSkuSuggest() === null && C.skzOf('70 Round').ask === 'round' && C.clAttributes().item_shape[0].value === 'Round', JSON.stringify(C.clSkuSuggest()));
    C.skzPick('round', { t: 'N', pre: '', suf: '', sel: 'two', ord: 'asc', sep: '', dec: 'drop', one: false, cnt: null }, '70 Round');
    ok('…answered "the number": RTC211-70', (C.clSkuSuggest() || {}).sku === 'RTC211-70', JSON.stringify(C.clSkuSuggest()));
    // (2 Dec 2026) round: our code for the diameter (60 Round → 4R), never the diameter twice — now only when it is the answer chosen
    C.skzPick('round', { t: 'T' }, '60 Round');
    L.size = '60 Round';
    ok('…answered "our Round sizes code": 60 Round → RTC211-4R; 120 Round → RTC211-120 (never RTC211-120120)', (C.clSkuSuggest() || {}).sku === 'RTC211-4R' && (L.size = '120 Round', (C.clSkuSuggest() || {}).sku === 'RTC211-120'), JSON.stringify(C.clSkuSuggest()));
    C.skzForget('round');
    L.size = '54x54';
  }

  console.log('== B6-B7. ✨ Prepare listing: one click ==');
  {
    AIR.calls.length = 0;
    await C.clPrepare();
    const L = C.getCL();
    ok('the SKU box takes the suggestion (RTC211-5454)', L.sku === 'RTC211-5454');
    ok('the required fields were read once (the existing ?lfix=schema)', L.schema && L.schema.required.length === SCHEMA_REQ.length);
    const req = C.clRequired(), by = n => req.find(r => r.name === n);
    ok('from the family, marked: brand Ridhi · fabric 100% Cotton (every sibling) · origin IN · dangerous goods Not Applicable · material · pattern', ['brand', 'fabric_type', 'country_of_origin', 'supplier_declared_dg_hz_regulation', 'material', 'pattern'].every(n => by(n).filled && by(n).fam)
      && C.clAttributes().brand[0].value === 'Ridhi' && C.clAttributes().fabric_type[0].value === '100% Cotton' && C.clAttributes().country_of_origin[0].value === 'IN' && C.clAttributes().supplier_declared_dg_hz_regulation[0].value === 'not_applicable',
      req.map(r => `${r.name}:${r.filled ? 'F' : 'M'}${r.fam ? '(fam)' : ''}`).join(' '));
    ok('…care instructions: the clone has it (Machine Wash) — from family; never invented where the family disagrees', by('care_instructions').filled && by('care_instructions').fam && C.clAttributes().care_instructions[0].value === 'Machine Wash');
    ok('…the new colour and size are NOT "from family"; the UPC stays Missing', by('color').filled && !by('color').fam && !by('size').fam && !by('externally_assigned_product_identifier').filled);
    ok('…shown "from family" on the screen', (html(C).match(/class="cl-fam"/g) || []).length >= 6);
    // (12 Dec 2026, 2nd) the model follows our rules: Prepare copies its own bullets, description and search terms (only our values swapped),
    // never an AI rewrite — the AI is asked with its own button (✨ Ask the AI)
    ok('(12 Dec 2026, 2nd) Prepare copies the model\'s own text: no AI question; bullets, description, search terms "Copied from the model"', AIR.calls.length === 0 && ['bullets', 'desc', 'kw'].every(k => L.ai[k] && L.ai[k].by === 'model')
      && /this square tablecloth measures 54 x 54 inches/.test(L.ai.bullets.text[1]) && /Copied from the model RTC211-80120's own text/.test(html(C)), AIR.calls.map(q => q.task).join() + ' ' + ['bullets', 'desc', 'kw'].map(k => L.ai[k] && L.ai[k].by));
    AIR.calls.length = 0;
    await C.clAiWrite();
    ok('four AI questions: title, bullets, description, search terms — the search terms with the CURRENT ones (clone\'s, new colour / size / shape in)', AIR.calls.map(q => q.task).join() === 'title,bullets,description,kw'
      && AIR.calls[3].now === 'square tablecloth indigo garden hand block print table cover 54x54 cotton dining linen', JSON.stringify(AIR.calls[3]));
    ok('title fixed and listed: "Ridhi Indigo Garden Hand Block Print Square Tablecloth 54x54 Inch" · Fixed: Rectangle → Square · 54 × 54 Inch → 54x54 Inch',
      L.ai.title.text === 'Ridhi Indigo Garden Hand Block Print Square Tablecloth 54x54 Inch' && L.ai.title.fixed.join(' · ') === 'Rectangle → Square · 54 × 54 Inch → 54x54 Inch', L.ai.title.text + ' :: ' + L.ai.title.fixed.join(' · '));
    ok('bullets fixed: Natural Spring → Indigo Garden, 80 x 120 inches → 54 x 54 inches, rectangular → square', L.ai.bullets.fixed.includes('Natural Spring → Indigo Garden') && L.ai.bullets.fixed.includes('80 x 120 inches → 54 x 54 inches')
      && /this square tablecloth measures 54 x 54 inches/.test(L.ai.bullets.text[1]), L.ai.bullets.fixed.join(' · '));
    ok('description fixed: "An/A" follows the new colour', /^An Indigo Garden tablecloth, 54 x 54 inches/.test(L.ai.desc.text), L.ai.desc.text);
    const kw = L.ai.kw;
    ok('search terms: "hand block print" kept whole, no lone "print", no "rectangular", no other brand', /\bhand block print\b/.test(kw.text) && !/\bprint print\b/.test(kw.text) && (kw.text.match(/\bprint\b/g) || []).length === 1
      && !/rectangular/.test(kw.text) && !/pottery|barn/.test(kw.text), kw.text);
    ok('…"already in the title" is never an issue for the AI\'s search terms', !C.clAiCheck('kw').fails.some(f => /already in the title/.test(f)), C.clAiCheck('kw').fails.join(' | '));
    ok('…minimal change against the current: everything kept but what broke a rule, + wedding (the AI added it)', kw.diff && kw.diff.removed.length === 0 && kw.diff.added.length === 1 && kw.diff.added[0].w === 'wedding'
      && ['square', 'tablecloth', 'indigo garden', 'hand block print', '54x54'].every(w => kw.diff.kept.includes(w)), JSON.stringify(kw.diff));
    const h = html(C), kc = cardOf(h, 'kw');
    ok('…the card shows the diff: Kept: … · Added: + wedding (the AI added it)', /Kept: square, tablecloth, indigo garden, hand block print/.test(strip(kc)) && /Added: \+ wedding \(the AI added it\)/.test(strip(kc)), strip(kc));
    ok('every card has its own Fixed / diff line and its own Use it — ALWAYS enabled; plus Use all', ['title', 'bullets', 'desc', 'kw'].every(f => new RegExp(`data-cl="aiuse" data-cl-f="${f}">Use it`).test(h))
      && !/data-cl="aiuse"[^>]*disabled/.test(h) && /data-cl="aiuseall"[^>]*>Use all/.test(h) && /data-ai-fixed>Fixed: Rectangle → Square/.test(cardOf(h, 'title')));
    fs.writeFileSync(path.join(require('os').tmpdir(), 'cl-prepare.html'), h);
    C.clAiUseAll();
    ok('Use all → the four boxes take the suggestions', L.title === L.ai.title.text && L.kw === L.ai.kw.text && L.desc === L.ai.desc.text && L.bullets[1] === L.ai.bullets.text[1]);
  }

  console.log('== B8-B9. the readiness checklist ==');
  {
    const r = C.clReady();
    const st = k => { const i = r.items.find(x => x.k === k); return i.ok ? 'ok' : i.warn ? 'warn' : 'no'; };
    ok('✅ SKU · colour/size/price · required fields (13 of 13) · title · bullets · description · keywords; ⚠️ pictures · ⚠️ UPC', ['sku', 'csp', 'req', 'title', 'bullets', 'desc', 'kw'].every(k => st(k) === 'ok') && st('pics') === 'warn' && st('upc') === 'warn'
      && r.items.find(x => x.k === 'req').t === 'required fields (13 of 13)', r.items.map(i => `${i.k}:${st(i.k)}:${i.why}`).join(' | '));
    ok('the summary: "Ready to check with Amazon. 2 things to do after: add pictures, add the UPC."', r.plain === 'Ready to check with Amazon. 2 things to do after: add pictures, add the UPC.', r.plain);
    const h = html(C);
    ok('…sticky at the top of the screen, the summary under it', /<div class="card cl-card cl-ready is-ready" id="clReady" style="position:sticky;top:0/.test(h) && h.indexOf('id="clReady"') < h.indexOf('1 · Start'));
    ok('"Check with Amazon" highlighted and enabled (all must-haves ✅); Create still needs the UPC', /class="sp-main cl-amz-go" data-cl="amz"/.test(h) && !/data-cl="amz" disabled/.test(h) && /data-cl="create"[^>]*disabled/.test(h));
    ok('a click on an item goes to its part (title → #clSecTitle)', /data-cl="goto" data-cl-t="clSecTitle"/.test(h) && /id="clSecTitle"/.test(h) && /id="clSecKw"/.test(h) && /id="clSecReq"/.test(h));
    fs.writeFileSync(path.join(require('os').tmpdir(), 'cl-ready2.html'), h);
    C.getCL().title = 'Ridhi Indigo Garden Tablecloth Pottery Barn Style 54x54 Inch';
    const r2 = C.clReady();
    ok('a broken title → ✕ title, "Not ready yet", Check with Amazon not highlighted', !r2.ready && r2.items.find(x => x.k === 'title').ok === false && /^Not ready yet — 1 to do: title/.test(r2.plain) && !/cl-amz-go/.test(html(C)), r2.plain);
    C.getCL().title = C.getCL().ai.title.text;
    C.getCL().fields.externally_assigned_product_identifier = '036000291452';
    ok('the UPC typed → ✅ UPC, "1 thing to do after: add pictures"', C.clReady().items.find(x => x.k === 'upc').ok && C.clReady().plain === 'Ready to check with Amazon. 1 thing to do after: add pictures.', C.clReady().plain);
    fs.writeFileSync(path.join(require('os').tmpdir(), 'cl-ready.html'), html(C));
  }

  console.log('== without the AI: Prepare still prepares, from the clone fixed by our rules ==');
  {
    AIR.status = 'off';
    const D = await setup();
    AIR.status = 'ready';
    pmYes(D).clClone('RTC211-80120');
    Object.assign(D.getCL(), { colour: 'Indigo Garden', size: '54x54', price: '39.99' });
    AIR.calls.length = 0;
    await D.clPrepare();
    const L = D.getCL();
    // (12 Dec 2026, 2nd) the model follows our rules: its own bullets / description / search terms, only our values swapped
    ok('no AI call; title / bullets / description / search terms prepared from the clone, fixed (Natural Spring → Indigo Garden, Rectangle → Square, 80x120 Inch → 54x54 Inch)', AIR.calls.length === 0
      && L.ai.title.by === 'model' && L.ai.title.text === 'Ridhi Indigo Garden Hand Block Print Square Tablecloth 54x54 Inch' && L.ai.kw.by === 'model' && /hand block print/.test(L.ai.kw.text) && !/natural spring/.test(L.ai.kw.text)
      && L.ai.bullets.by === 'model' && /this square tablecloth measures 54 x 54 inches/.test(L.ai.bullets.text[1]) && L.ai.hl && L.ai.hl.text
      && /Prepared suggestion/.test(html(D)), L.ai.title.text + ' | ' + L.ai.kw.text);
  }

  console.log('== every search-terms suggestion (listing-ai.js) ==');
  {
    const c = C.aiCtx('SP', 'RTC211-6090');
    const r = C.aiKwClean(c, 'table cover hand block print print block print ridhi oblong round', 'table cover');
    ok('phrases whole ("block print" inside "hand block print" is the repeat), our brand kept, a shape the size (60x90) does not say goes', /hand block print/.test(r.text) && !/\bprint print\b/.test(r.text) && (r.text.match(/block print/g) || []).length === 1
      && /ridhi/.test(r.text) && !/\bround\b/.test(r.text) && /oblong/.test(r.text), r.text + ' :: ' + JSON.stringify(r.removed));
    const chk = C.aiCheck(c, 'kw', 'hand block print ridhi handmade', { ai: true });
    ok('…aiCheck: words the title also says are never "already in the title" for an AI suggestion', !chk.fails.some(f => /already in the title/.test(f)), chk.fails.join(' | '));
    const chk2 = C.aiCheck(c, 'kw', 'hand block print ridhi');
    ok('…and the important words never count as "already in the title" in the field check either', !chk2.fails.some(f => /already in the title/.test(f)), chk2.fails.join(' | '));
  }

  console.log('== the clone: cache not loaded yet → loads it; not in the cache → Amazon (read-only); not found only when Amazon has none ==');
  {
    const K = await setup({ cold: true });
    const p = pmYes(K).clClone('RTC211-6090');
    ok('the cache not loaded yet: the clone waits for it ("Reading RTC211-6090…", 2 Dec 2026: under the SKU box) instead of saying "not found"', p && typeof p.then === 'function' && K.getCL().msg === 'Reading RTC211-6090…' && /Reading RTC211-6090…/.test(html(K)) && /Copying…/.test(html(K)), K.getCL().msg);
    const got = await p;
    ok('…then copies it: TABLECLOTH, parent, theme', got === true && K.getCL().pt === 'TABLECLOTH' && K.getCL().parentSku === 'RTC211-P' && K.getCL().theme === 'COLOR_NAME' && /^Copied from RTC211-6090: product type TABLECLOTH/.test(K.getCL().msg), K.getCL().msg);
    ok('…the "Read every attribute from Amazon" button is there', /data-cl="readall"[^>]*>Read every attribute from Amazon/.test(html(K)));
    const a = await pmYes(K).clClone('RTC211-7777');
    const L = K.getCL();
    ok('a SKU on Amazon but not in the cache → read from Amazon (?lfix=get, read-only): product type, parent SP-RTC, theme COLOR/SIZE, every attribute (no picture, no product id)', a === true && L.pt === 'TABLECLOTH' && L.parentSku === 'SP-RTC' && L.theme === 'COLOR/SIZE'
      && L.readAll && L.attrs.brand && !L.attrs.main_product_image_locator && !L.attrs.externally_assigned_product_identifier && L.srcColour === 'Moss Green' && L.srcSize === '70x70' && /read from Amazon/.test(L.msg) && K.asked.some(q => q.lfix === 'get' && q.sku === 'RTC211-7777'), L.msg);
    const n = await pmYes(K).clClone('RTC211-0000');
    ok('"not found" only when Amazon has no such SKU for the brand either', n === false && /RTC211-0000 was not found: it is not in the auto refresh data of Ridhi, and Amazon has no SKU RTC211-0000 for Ridhi either/.test(K.getCL().msg), K.getCL().msg);
    K.getCL().src = 'RTC211-6090';
    ok('a SKU typed but not copied yet: "Read every attribute from Amazon" is there and copies it from Amazon', /data-cl="readall"/.test(html(K)) && (await K.clReadAll()) === true && K.getCL().cloned === 'RTC211-6090' && K.getCL().readAll === true, K.getCL().msg);
    pmYes(K).clClone('RTC211-6090');
    ok('SKU suggestion only after the new colour AND size are typed', K.clSkuSuggest() === null && (K.getCL().colour = 'Indigo Garden', K.clSkuSuggest() === null) && (K.getCL().size = '54x54', K.clSkuSuggest().sku === 'RTC211-5454'), JSON.stringify(K.clSkuSuggest()));
    K.getCL().src = 'RTC211-80120';
    ok('…never "the next number" (RTC211-80121): a SKU typed but not copied gives no suggestion', K.clSkuSuggest() === null);
    const N = await setup();
    pmYes(N).clClone('RTC211-6090');
    N.getCL().src = 'XYZ-12'; N.getCL().cloned = 'XYZ-12'; Object.assign(N.getCL(), { colour: 'Blue', size: '54x54' });
    // (13 Dec 2026) built like the Copy-from SKU: a running number in it (no colour / size) → the next free number of its family (R-TBG-508 → R-TBG-509)
    ok('…a clone SKU with no size in it (XYZ-12): the next running number, XYZ-13 — built like it', (N.clSkuSuggest() || {}).sku === 'XYZ-13' && /built like XYZ-12: a running number/.test(N.clSkuSuggest().why), JSON.stringify(N.clSkuSuggest()));
    ok('…nothing is ever sent: only reads (cache, ?lfix=get)', K.posts.length === 0 && K.asked.every(q => q.cache || q.lfix === 'get' || q.lfix === 'schema'));
  }

  console.log('== (30 Nov 2026) size order bigger first, "seater", seasons, typos, the short keyword diff ==');
  {
    const K = await setup();
    // the real test of 30 Nov: RTC211-80120 → RTC210-80120 at 120x80 — the AI keeps the clone's smaller-first size, adds "seater", a season
    AIR.answer.title = () => ({ title: 'Ridhi Moss Green Hand Block Print Rectangle Tablecloth 80x120 Inch' });
    AIR.answer.bullets = () => ({ bullets: BL('Moss Green') });
    AIR.answer.description = () => ({ description: 'A Moss Green tablecloth, 80 x 120 inches, printed by hand on soft cotton.' });
    AIR.answer.kw = q => ({ kw: q.now + ' seater fall holiday' });
    pmYes(K).clClone('RTC211-80120');
    Object.assign(K.getCL(), { sku: 'RTC210-80120', colour: 'Moss Green', size: '120x80', price: '39.99' });
    // (13 Dec 2026) Prepare copies the model (the ditto); the AI's answers come from ✨ Ask the AI after it — the same fixes on them
    await K.clPrepare(); await K.clAiWrite();
    const L = K.getCL();
    ok('title "…Tablecloth 120x80 Inch" — the size AS TYPED (120x80), the AI\'s own 80x120 put back to it (2 Dec 2026: the typed size is the source)', L.ai.title.text === 'Ridhi Moss Green Hand Block Print Rectangle Tablecloth 120x80 Inch' && L.ai.title.fixed.includes('80x120 Inch → 120x80 Inch'), L.ai.title.text + ' :: ' + L.ai.title.fixed.join(' · '));
    ok('search terms keep "120x80" (never 80x120); "seater" alone and the seasons its title does not say (fall, holiday) are gone', /\b120x80\b/.test(L.ai.kw.text) && !/80x120|seater|\bfall\b|holiday/.test(L.ai.kw.text), L.ai.kw.text);
    ok('bullets / description: the copied "80 x 120 inches" (the same size, the other way round) → the TYPED order "120 x 80 inches", each text\'s own spacing kept, "(as typed)" under Fixed (2 Dec 2026)', /120 x 80 inches/.test(L.ai.bullets.text[1]) && (L.ai.bullets.fixed || []).includes('80 x 120 inches → 120 x 80 inches (as typed)') && /120 x 80 inches/.test(L.ai.desc.text), (L.ai.bullets.fixed || []).join(' · ') + ' | ' + L.ai.desc.text);
    const h = html(K), kc = cardOf(h, 'kw');
    ok('the keyword diff is short: "Kept N · Removed N · Added N", three short lines, the full lists folded under "Show details"', /<b data-ai-kwcount>Kept \d+ · Removed \d+ · Added \d+<\/b>/.test(kc) && (kc.match(/class="ai-kwl"/g) || []).length >= 3
      && /<details class="ai-kwmore"><summary>Show details<\/summary>/.test(kc), strip(kc).slice(0, 300));
    fs.writeFileSync(path.join(require('os').tmpdir(), 'cl-sizeorder.html'), h);
    // (2 Dec 2026) the size box: "80x120" typed is accepted as typed — no "Size order" suggestion anywhere
    L.size = '80x120';
    const h2 = html(K);
    ok('the Size box: "80x120" → no "Size order" line, no "Use 120x80"; the readiness list does not ask for it either', !/Size order/.test(h2) && !/data-cl-v="120x80">Use 120x80/.test(h2) && L.size === '80x120');
    L.size = '120x80';
    // likely typos before Check with Amazon: a suggestion only, one click to take it
    L.colour = 'Nature Spring';
    L.fields.fabric_type = '1005 cotton';
    const r = K.clReady(), h3 = html(K);
    ok('"Nature Spring" (the family writes "Natural Spring") → "Did you mean Natural Spring?"; "1005 cotton" → "Did you mean 100% Cotton?"', /Did you mean <b>Natural Spring<\/b>\? <button type="button" class="ghost im-b" data-cl="typofix" data-cl-k="colour" data-cl-v="Natural Spring">/.test(h3)
      && /Did you mean <b>100% Cotton<\/b>\? <button type="button" class="ghost im-b" data-cl="typofix" data-cl-k="fabric_type" data-cl-v="100% Cotton">/.test(h3), strip(h3).match(/Did you mean[^?]*\?/g));
    ok('…said before Check with Amazon (a ⚠️ in the checklist and the summary), never blocking', r.items.some(i => i.k === 'typo' && i.warn) && /^Check first: Colour "Nature Spring" — did you mean Natural Spring\? · Fabric type "1005 cotton" — did you mean 100% Cotton\?\. /.test(r.plain), r.plain);
    K.clClick({ dataset: { cl: 'typofix', clK: 'fabric_type', clV: '100% Cotton' } });
    K.clClick({ dataset: { cl: 'typofix', clK: 'colour', clV: 'Natural Spring' } });
    ok('…one click each: 100% Cotton, Natural Spring — and nothing more to say', L.fields.fabric_type === '100% Cotton' && L.colour === 'Natural Spring' && !K.clReady().items.some(i => i.k === 'typo'));
    ok('…nothing sent', K.posts.length === 0);
  }

  console.log('== (2 Dec 2026) ✨ Prepare listing never stays spinning: a backend that lists no task, an AI that does not answer ==');
  {
    // the backend does not list the tasks (an older ListingAI.gs): no AI question at all — our rules, said in plain words
    AIR.tasks = null;
    const K = await setup();
    AIR.calls.length = 0;
    await pmYes(K).clClone('RTC211-80120');
    // (13 Dec 2026) a copied SKU with no text to copy (and the family switch off): Prepare writes it, asking the AI
    Object.assign(K.getCL(), { colour: 'Indigo Garden', size: '54x54', price: '39.99', fyOn: false, bullets: ['One.', '', '', '', ''], srcText: { t: '', bl: [], d: '', kw: '', hl: '' } });
    await K.clPrepare();
    let L = K.getCL();
    ok('a backend that lists no tasks: NO AI question; all 4 texts by our rules; "Prepared by our rules (AI comes after the backend update)"; not busy',
      AIR.calls.length === 0 && ['title', 'bullets', 'desc', 'kw'].every(k => L.ai[k] && L.ai[k].by === 'rules') && /^Prepared by our rules \(AI comes after the backend update\)/.test(L.msg) && !L.busy,
      L.msg + ' | ' + AIR.calls.map(q => q.task).join());
    ok('…the button is not left at "✨ Preparing…"', !/Preparing…/.test(html(K)));
    ok('…Use all works: the four boxes take the rules texts, and Item Highlights its attribute', K.clAiUseAll() === 5 && L.fields.title_differentiation === L.ai.hl.text && L.title === L.ai.title.text && L.kw === L.ai.kw.text && L.bullets[0] === L.ai.bullets.text[0]);
    // the AI is asked but does not answer within the time (25 s; 60 ms here): our rules kept, said, the next questions not waited for
    AIR.tasks = undefined;
    const K2 = await setup();
    K2.AI.timeoutMs = 60;
    AIR.slow = 400;
    AIR.calls.length = 0;
    await pmYes(K2).clClone('RTC211-80120');
    Object.assign(K2.getCL(), { colour: 'Indigo Garden', size: '54x54', price: '39.99', fyOn: false, bullets: ['One.', '', '', '', ''], srcText: { t: '', bl: [], d: '', kw: '', hl: '' } });
    const t0 = Date.now();
    await K2.clPrepare();
    const took = Date.now() - t0;
    L = K2.getCL();
    AIR.slow = 0;
    ok('an AI that does not answer in time: "AI didn\'t answer — using our rules"; every text by our rules; not busy', /^AI didn't answer — using our rules/.test(L.msg) && ['title', 'bullets', 'desc', 'kw'].every(k => L.ai[k] && L.ai[k].by === 'rules') && !L.busy, L.msg);
    ok('…asked ONCE, never waited for again (one timeout, not four)', AIR.calls.length === 1 && took < 1000, AIR.calls.length + ' calls, ' + took + ' ms');
    ok('…Use all works (the 4 texts + Item Highlights)', K2.clAiUseAll() === 5 && L.title === L.ai.title.text);
    ok('…the 25 s default', K2.AI.timeoutMs === 60 && /25000/.test(fs.readFileSync(path.join(__dirname, '../src/app/listing/listing-ai.js'), 'utf8').match(/AI_TIMEOUT_MS = \d+/)[0]));
    await new Promise(r => setTimeout(r, 450));                    // the slow answers settle before the next section
  }

  console.log('== nothing sent ==');
  ok('no POST, only cache and schema reads', C.posts.length === 0 && C.asked.every(q => q.cache || q.lfix === 'schema'), JSON.stringify(C.posts) + JSON.stringify(C.asked.filter(q => !q.cache && q.lfix !== 'schema')));

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  FAIL threw — ' + (e && e.stack || e)); process.exit(1); });
