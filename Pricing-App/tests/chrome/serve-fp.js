// node serve-fp.js <Pricing-App/public> — 127.0.0.1:3123 for the real-page check of the Parent SKU box + the family's measurements.
// The listing cache: parent RTC-148-P with 10 children of 60x60 (7 weigh 20 lb, 3 weigh 22) and 4 of 60x90 (two written 90x60; 25/25/26/26 lb),
// the CPC listing RTC-148-6090 (the clash), CPC-RT-P's child (another brand's parent). ?lfix=get answers each child's attributes (read only).
// Every /exec query is logged: GET /__asked.
const http = require('http'), fs = require('fs'), path = require('path');
const H = __dirname, PUB = path.resolve(process.argv[2]);
const asked = [];
const NOW = Date.now(), IST = ms => new Date(ms + 5.5 * 3600000).toISOString().slice(0, 16).replace('T', ' ');
const PARENT = 'RTC-148-P';
const KIDS = [];
for (let i = 0; i < 10; i++) KIDS.push({ sku: `RTC-2${i}0-6060`, colour: `Colour ${i}`, size: '60x60', pw: i < 7 ? 20 : 22, iw: i < 7 ? 1.5 : 1.8 });
KIDS.push({ sku: 'RTC-301-6090', colour: 'Colour A', size: '60x90', pw: 25, iw: 2 }, { sku: 'RTC-302-9060', colour: 'Colour B', size: '90x60', pw: 25, iw: 2 },
  { sku: 'RTC-303-6090', colour: 'Colour C', size: '60x90', pw: 26, iw: 2 }, { sku: 'RTC-304-9060', colour: 'Colour D', size: '90x60', pw: 26, iw: 2 });
const L = { unit: 'inches' }, LB = { unit: 'pounds' };
const attrsOf = k => { const [a, b] = k.size.split('x').map(Number); return {
  item_name: [{ value: `Ridhi ${k.colour} Hand Block Print Tablecloth ${k.size} Inch` }], brand: [{ value: 'Ridhi' }], color: [{ value: k.colour }], size: [{ value: k.size }],
  bullet_point: [{ value: 'Hand block printed by artisans in India.' }, { value: 'Pure cotton, machine washable.' }], product_description: [{ value: 'A hand block printed cotton tablecloth.' }],
  child_parent_sku_relationship: [{ child_relationship_type: 'variation', parent_sku: PARENT }], variation_theme: [{ name: 'COLOR/SIZE' }],
  item_length_width: [{ length: { value: Math.max(a, b), ...L }, width: { value: Math.min(a, b), ...L } }],
  item_package_dimensions: [{ length: { value: a === 60 && b === 60 ? 16 : 18, ...L }, width: { value: 12, ...L }, height: { value: 2, ...L } }],
  item_package_weight: [{ value: k.pw, ...LB }], item_weight: [{ value: k.iw, ...LB }] }; };
const ATTRS = Object.fromEntries(KIDS.map(k => [k.sku, attrsOf(k)]));
const it = (sku, b, x) => Object.assign({ sku, asin: 'B0' + sku.replace(/[^A-Z0-9]/g, '').padEnd(8, 'X').slice(0, 8), b, pt: 'TABLECLOTH', t: '', bl: [], d: '', hl: [], kw: '', lvl: 'child', psku: '', theme: '', va: {}, img: {}, iss: [], readAt: NOW, rAt: NOW }, x);
const SP = { [PARENT]: it(PARENT, 'SP', { lvl: 'parent', theme: 'COLOR/SIZE', t: 'PARENT ONLY TITLE Ridhi Tablecloth', bl: ['PARENT ONLY BULLET.'] }) };
KIDS.forEach(k => { SP[k.sku] = it(k.sku, 'SP', { psku: PARENT, theme: 'COLOR/SIZE', t: `Ridhi ${k.colour} Hand Block Print Tablecloth ${k.size} Inch`, bl: ['Hand block printed by artisans in India.', 'Pure cotton, machine washable.'], d: 'A hand block printed cotton tablecloth.', kw: 'tablecloth cotton', va: { color: k.colour, size: k.size, material: 'Cotton' } }); });
const CPC = { 'RTC-148-6090': it('RTC-148-6090', 'CPC', { t: 'CPC Clash Tablecloth 60x90' }), 'CPC031-6R': it('CPC031-6R', 'CPC', { psku: 'CPC-RT-P', theme: 'COLOR/SIZE', t: 'CPC Sage Garden Round Tablecloth 90 Inch', va: { color: 'Sage Garden', size: '90 Inch Round' } }) };
const CACHE = { lmMeta: { v: 2, kind: 'full', startedAt: IST(NOW), finishedAt: IST(NOW), upTo: IST(NOW), lastFull: { finishedAt: IST(NOW), brands: ['SP', 'CPC'], gaveUp: [] }, hash: 'h-fp',
  parts: { listings: { SP: ['lmListings_SP_1_0'], CPC: ['lmListings_CPC_1_0'] }, catalog: { SP: ['lmCatalog_SP_1_0'], CPC: ['lmCatalog_CPC_1_0'] } } },
  lmListings_SP_1_0: { b: 'SP', items: SP }, lmCatalog_SP_1_0: { b: 'SP', items: {} }, lmListings_CPC_1_0: { b: 'CPC', items: CPC }, lmCatalog_CPC_1_0: { b: 'CPC', items: {} } };
function exec(q) {
  asked.push(q);
  if (q.cache) return CACHE[q.cache] ? { ok: true, name: q.cache, data: CACHE[q.cache] } : { ok: false, error: 'no such cache' };
  if (q.lfix === 'schema') return { ok: true, productType: q.pt, attrs: {} };
  if (q.lfix === 'get') return ATTRS[q.sku] ? { ok: true, sku: q.sku, productType: 'TABLECLOTH', attributes: ATTRS[q.sku], issues: [] } : { ok: false, error: 'not found' };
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
}).listen(3123, '127.0.0.1', () => console.log('serving on http://127.0.0.1:3123'));
