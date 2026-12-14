// node serve-sz.js <Pricing-App/public> — 127.0.0.1:3126 for the real-page check of THE SIZE IN A NEW SKU WRITTEN LIKE THE COPY-FROM SKU
// (14 Dec 2026). The listing cache, both brands:
//   Ridhi RTCR296-60  60 Inch Round written "60"            (→ 90 Round = RTCR…-90, never 6R)
//   Ridhi RTC-305-6R  90 Inch Round in our Round sizes codes (→ 60 Round = 4R, 132 Round = 12R)
//   Ridhi RTC-148-6090 a rectangle family with no round child (→ a round size is ASKED once)
//   CPC   CPCRV-080-12060 60x120 written bigger first        (→ 60x90 = 9060)
//   CPC   RTCR-305-45  the other brand's listing: RTCR305-45 is the same SKU (the clash check)
// (14 Dec 2026) A SET IS ITS OWN SIZE:
//   Ridhi RCDS-600-S2 Ivory "Set of 2", RCDS-602-S4 Amber "Set of 4" (candles: the size IS the set; package weight 2 / 4 lb)
//   Ridhi RNP-700-2020S4 Indigo napkins 20x20, "Set of 4" in its title only
//   CPC   RCDS-102-S4  the other brand's listing: RCDS102-S4 is the same SKU
// ?lfix=get answers each child's attributes. GET /__asked (every call + method).
const http = require('http'), fs = require('fs'), path = require('path');
const H = __dirname, PUB = path.resolve(process.argv[2]);
const asked = [];
const NOW = Date.now(), IST = ms => new Date(ms + 5.5 * 3600000).toISOString().slice(0, 16).replace('T', ' ');
const MP = { marketplace_id: 'ATVPDKIKX0DER' };
const BL = ['SIZE & FIT: fits well and drapes neatly over every edge of the table for daily meals and for guests.', 'MATERIAL: made from 100% cotton that is soft, thick and breathable for daily use.',
  'HAND BLOCK PRINTED: printed with carved wooden blocks by artisans, one colour at a time.', 'EASY CARE: machine wash cold with like colours and tumble dry low; iron warm when needed.',
  'GIFT READY: folded and ready to give, a thoughtful present for family and friends.'];
// [sku, brand, parent, colour, size, shape, title, product type]
const KIDS = [
  ['RTCR296-60', 'SP', 'RTCR296-P', 'Marigold', '60 Inch Round', 'Round', 'Ridhi Marigold Hand Block Print Round Tablecloth 60 Inch'],
  ['RTC-305-6R', 'SP', 'RTC-305-P', 'Rust', '90 Inch Round', 'Round', 'Ridhi Rust Hand Block Print Round Tablecloth 90 Inch'],
  ['RTC-148-6090', 'SP', 'RTC-148-P', 'Sage', '60x90', 'Rectangle', 'Ridhi Sage Hand Block Print Rectangle Tablecloth 60x90 Inch'],
  ['CPCRV-080-12060', 'CPC', 'CPCRV-P', 'Olive', '60x120', 'Rectangle', 'CPC Olive Vine Hand Block Print Rectangle Tablecloth 60x120 Inch'],
  ['RCDS-600-S2', 'SP', 'RCDS-600-P', 'Ivory', 'Set of 2', '', 'Ridhi Ivory Hand Poured Scented Candle Set of 2', 'CANDLE'],
  ['RCDS-602-S4', 'SP', 'RCDS-600-P', 'Amber', 'Set of 4', '', 'Ridhi Amber Hand Poured Scented Candle Set of 4', 'CANDLE'],
  ['RNP-700-2020S4', 'SP', 'RNP-700-P', 'Indigo', '20x20', '', 'Ridhi Indigo Hand Block Print Cotton Napkins 20x20 Inch Set of 4', 'TABLE_NAPKIN'],
];
const PARENTS = { 'RCDS-600-P': ['SP', 'Ridhi Scented Candle Set', 'CANDLE'], 'RNP-700-P': ['SP', 'Ridhi Cotton Napkins', 'TABLE_NAPKIN'], 'RTCR296-P': ['SP', 'Ridhi Marigold Round Tablecloth'], 'RTC-305-P': ['SP', 'Ridhi Rust Round Tablecloth'], 'RTC-148-P': ['SP', 'Ridhi Sage Tablecloth'], 'CPCRV-P': ['CPC', 'CPC Vine Tablecloth'] };
const D = 'A tablecloth made by hand in India with carved wooden blocks, one colour at a time. '.repeat(6).trim();
const attrsOf = ([sku, b, p, c, z, shape, t, pt]) => Object.assign({
  item_name: [{ value: t, ...MP }], brand: [{ value: b === 'CPC' ? 'CPC' : 'Ridhi', ...MP }], color: [{ value: c, ...MP }], size: [{ value: z, ...MP }],
  bullet_point: BL.map(value => ({ value, ...MP })), product_description: [{ value: D, ...MP }], generic_keyword: [{ value: 'handmade cotton gift farmhouse table linen', ...MP }],
  material: [{ value: 'Cotton', ...MP }], child_parent_sku_relationship: [{ child_relationship_type: 'variation', parent_sku: p, ...MP }], variation_theme: [{ name: 'COLOR/SIZE' }], condition_type: [{ value: 'new_new', ...MP }] },
  shape ? { item_shape: [{ value: shape, ...MP }] } : {}, pt === 'CANDLE' ? { item_package_weight: [{ value: /4$/.test(sku) ? 4 : 2, unit: 'pounds', ...MP }] } : {});
const PT = Object.fromEntries(KIDS.map(k => [k[0], k[7] || 'TABLECLOTH']));
const ATTRS = Object.fromEntries(KIDS.map(k => [k[0], attrsOf(k)]));
const it = (sku, b, x) => Object.assign({ sku, asin: 'B0' + sku.replace(/[^A-Z0-9]/g, '').padEnd(8, 'X').slice(0, 8), b, pt: 'TABLECLOTH', t: '', bl: [], d: '', hl: [], kw: '', lvl: 'child', psku: '', theme: '', va: {}, img: {}, iss: [], readAt: NOW, rAt: NOW }, x || {});
const ITEMS = { SP: {}, CPC: {} };
Object.entries(PARENTS).forEach(([p, [b, t, pt]]) => { ITEMS[b][p] = it(p, b, { lvl: 'parent', theme: 'COLOR/SIZE', t, pt: pt || 'TABLECLOTH' }); });
KIDS.forEach(([sku, b, p, c, z, shape, t, pt]) => { ITEMS[b][sku] = it(sku, b, { psku: p, pt: pt || 'TABLECLOTH', theme: 'COLOR/SIZE', as: 'BUYABLE,DISCOVERABLE', fba: 5, t, bl: BL.slice(), d: D, hl: ['Soft, Hand Made, Easy Care'], kw: 'handmade cotton gift', va: Object.assign({ color: c, size: z, material: 'Cotton' }, shape ? { item_shape: shape } : {}) }); });
ITEMS.CPC['RTCR-305-45'] = it('RTCR-305-45', 'CPC', { t: 'CPC Clash Round Tablecloth 45 Inch' });          // the other brand holds RTCR-305-45 = RTCR305-45
ITEMS.CPC['RCDS-102-S4'] = it('RCDS-102-S4', 'CPC', { pt: 'CANDLE', t: 'CPC Clash Candle Set of 4' });       // …and RCDS-102-S4 = RCDS102-S4
const CACHE = { lmMeta: { v: 2, kind: 'full', startedAt: IST(NOW), finishedAt: IST(NOW), upTo: IST(NOW), lastFull: { finishedAt: IST(NOW), brands: ['SP', 'CPC'], gaveUp: [] }, hash: 'h-sz',
  parts: { listings: { SP: ['lmListings_SP_1_0'], CPC: ['lmListings_CPC_1_0'] }, catalog: { SP: ['lmCatalog_SP_1_0'], CPC: ['lmCatalog_CPC_1_0'] } } },
  lmListings_SP_1_0: { b: 'SP', items: ITEMS.SP }, lmCatalog_SP_1_0: { b: 'SP', items: {} }, lmListings_CPC_1_0: { b: 'CPC', items: ITEMS.CPC }, lmCatalog_CPC_1_0: { b: 'CPC', items: {} } };
function exec(q) {
  if (q.cache) return CACHE[q.cache] ? { ok: true, name: q.cache, data: CACHE[q.cache] } : { ok: false, error: 'no such cache' };
  if (q.lfix === 'schema') return { ok: true, productType: q.pt, attrs: {} };
  if (q.lfix === 'get') return ATTRS[q.sku] ? { ok: true, sku: q.sku, productType: PT[q.sku], attributes: ATTRS[q.sku], issues: [] } : { ok: false, error: 'not found' };
  if (q.task === 'status') return { ok: true, ready: false, monthUsd: 1.24, limitUsd: 80, tasks: [] };
  return { ok: false, error: 'not in this check' };
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.json': 'application/json', '.xlsm': 'application/octet-stream', '.css': 'text/css' };
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1');
  if (u.pathname === '/__asked') { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(asked)); return; }
  if (u.pathname === '/exec') { const q = Object.fromEntries(u.searchParams.entries()); asked.push(Object.assign({ method: req.method }, q)); res.setHeader('content-type', 'application/json'); res.setHeader('access-control-allow-origin', '*'); res.end(JSON.stringify(exec(q))); return; }
  const rel = u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname.slice(1));
  const f = [path.join(H, rel), path.join(PUB, rel)].find(p => fs.existsSync(p) && fs.statSync(p).isFile());
  if (!f) { res.statusCode = 404; res.end('not found'); return; }
  res.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream');
  res.setHeader('cache-control', 'no-store');
  fs.createReadStream(f).pipe(res);
}).listen(3126, '127.0.0.1', () => console.log('serving on http://127.0.0.1:3126'));
