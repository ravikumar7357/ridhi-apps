// node serve-tw.js <Pricing-App/public> — 127.0.0.1:3124 for the real-page check of "copied values in the template's words", every red line's
// box and the family's SKU pattern. The listing cache: a Ridhi tote bag family R-TBG-P with R-TBG-503 … 508 (16x18), a CPC listing R-TBG-510
// (the other brand). ?lfix=get answers Amazon's internal values (Skip Offer false, Shipping Template legacy-template-id …). GET /__asked.
const http = require('http'), fs = require('fs'), path = require('path');
const H = __dirname, PUB = path.resolve(process.argv[2]);
const asked = [];
const NOW = Date.now(), IST = ms => new Date(ms + 5.5 * 3600000).toISOString().slice(0, 16).replace('T', ' ');
const P = 'R-TBG-P', COLS = ['Rust', 'Olive', 'Navy', 'Mustard', 'Teal', 'Plum'];
const KIDS = COLS.map((c, i) => ({ sku: `R-TBG-50${3 + i}`, colour: c, size: '16x18' }));
const MP = { marketplace_id: 'ATVPDKIKX0DER' };
const BL = ['SIZE & FIT: A roomy 16x18 inch tote that holds a laptop, a book and your lunch with space to spare for the day ahead.',
  'MATERIAL: Made from thick 100% cotton canvas that is soft to hold and strong enough to carry groceries every single day.',
  'HAND BLOCK PRINTED: Printed by hand with carved wooden blocks by artisans, one colour at a time, in our own workshop.',
  'EASY CARE: Machine wash cold with like colours and line dry; iron warm on the reverse side when it is needed.',
  'GIFT READY: Folded and ready to give, a thoughtful present for friends, teachers and family who love handmade things.'];
const attrsOf = k => ({
  item_name: [{ value: `Ridhi ${k.colour} Hand Block Print Cotton Canvas Tote Bag 16x18 Inch`, ...MP }], brand: [{ value: 'Ridhi', ...MP }], color: [{ value: k.colour, ...MP }], size: [{ value: k.size, ...MP }],
  bullet_point: BL.map(value => ({ value, ...MP })), product_description: [{ value: 'A hand block printed cotton canvas tote bag. '.repeat(6).trim(), ...MP }],
  child_parent_sku_relationship: [{ child_relationship_type: 'variation', parent_sku: P, ...MP }], variation_theme: [{ name: 'COLOR/SIZE' }],
  skip_offer: [{ value: false, ...MP }], merchant_shipping_group: [{ value: 'legacy-template-id', ...MP }], batteries_required: [{ value: false, ...MP }],
  supplier_declared_dg_hz_regulation: [{ value: 'not_applicable', ...MP }], item_weight: [{ value: 0.6, unit: 'pounds', ...MP }],
  gift_options: [{ can_be_messaged: false, can_be_wrapped: true, ...MP }], product_tax_code: [{ value: 'a_gen_notax' }], country_of_origin: [{ value: 'IN', ...MP }],
  condition_type: [{ value: 'new_new', ...MP }], item_type_keyword: [{ value: 'tote-bags', ...MP }] });
const ATTRS = Object.fromEntries(KIDS.map(k => [k.sku, attrsOf(k)]));
const it = (sku, b, x) => Object.assign({ sku, asin: 'B0' + sku.replace(/[^A-Z0-9]/g, '').padEnd(8, 'X').slice(0, 8), b, pt: 'TOTE_BAG', t: '', bl: [], d: '', hl: [], kw: '', lvl: 'child', psku: '', theme: '', va: {}, img: {}, iss: [], readAt: NOW, rAt: NOW }, x);
const SP = { [P]: it(P, 'SP', { lvl: 'parent', theme: 'COLOR/SIZE', t: 'Ridhi Hand Block Print Tote Bag' }) };
KIDS.forEach(k => { SP[k.sku] = it(k.sku, 'SP', { psku: P, theme: 'COLOR/SIZE', t: ATTRS[k.sku].item_name[0].value, bl: BL, d: ATTRS[k.sku].product_description[0].value, va: { color: k.colour, size: k.size, material: 'Cotton' } }); });
const CPC = { 'R-TBG-510': it('R-TBG-510', 'CPC', { t: 'CPC Tote Bag' }) };
const CACHE = { lmMeta: { v: 2, kind: 'full', startedAt: IST(NOW), finishedAt: IST(NOW), upTo: IST(NOW), lastFull: { finishedAt: IST(NOW), brands: ['SP', 'CPC'], gaveUp: [] }, hash: 'h-tw',
  parts: { listings: { SP: ['lmListings_SP_1_0'], CPC: ['lmListings_CPC_1_0'] }, catalog: { SP: ['lmCatalog_SP_1_0'], CPC: ['lmCatalog_CPC_1_0'] } } },
  lmListings_SP_1_0: { b: 'SP', items: SP }, lmCatalog_SP_1_0: { b: 'SP', items: {} }, lmListings_CPC_1_0: { b: 'CPC', items: CPC }, lmCatalog_CPC_1_0: { b: 'CPC', items: {} } };
function exec(q) {
  asked.push(q);
  if (q.cache) return CACHE[q.cache] ? { ok: true, name: q.cache, data: CACHE[q.cache] } : { ok: false, error: 'no such cache' };
  if (q.lfix === 'schema') return { ok: true, productType: q.pt, attrs: {} };
  if (q.lfix === 'get') return ATTRS[q.sku] ? { ok: true, sku: q.sku, productType: 'TOTE_BAG', attributes: ATTRS[q.sku], issues: [] } : { ok: false, error: 'not found' };
  if (q.task === 'status') return { ok: true, ready: true, monthUsd: 1.24, limitUsd: 80, tasks: ['title', 'bullets', 'description', 'kw', 'mix_rewrite'], price: { main: [3, 15, 0.3], fast: [1, 5, 0.1] } };
  return { ok: false, error: 'not in this check' };
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.json': 'application/json', '.xlsm': 'application/octet-stream', '.css': 'text/css' };
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1');
  if (u.pathname === '/__asked') { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(asked)); return; }
  if (u.pathname === '/exec') { const q = Object.fromEntries(u.searchParams.entries()); res.setHeader('content-type', 'application/json'); res.setHeader('access-control-allow-origin', '*'); res.end(JSON.stringify(exec(q))); return; }
  const rel = u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname.slice(1));
  const f = [path.join(H, rel), path.join(PUB, rel)].find(p => fs.existsSync(p) && fs.statSync(p).isFile());
  if (!f) { res.statusCode = 404; res.end('not found'); return; }
  res.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream');
  res.setHeader('cache-control', 'no-store');
  fs.createReadStream(f).pipe(res);
}).listen(3124, '127.0.0.1', () => console.log('serving on http://127.0.0.1:3124'));
