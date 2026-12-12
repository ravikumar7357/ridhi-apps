// node serve-cf.js <Pricing-App/public> — 127.0.0.1:3125 for the real-page check of THE MODEL = the Copy-from SKU (13 Dec 2026). The listing
// cache: a CPC tablecloth family CPCRULOTUS-P — the Copy-from CPCRU-078-60120 (7 bullets, a description saying "best"), its siblings; a
// Ridhi listing RTC-148-6090 (the other brand, for the clash). ?lfix=get answers each child's attributes. GET /__asked (every call + method).
const http = require('http'), fs = require('fs'), path = require('path');
const H = __dirname, PUB = path.resolve(process.argv[2]);
const asked = [];
const NOW = Date.now(), IST = ms => new Date(ms + 5.5 * 3600000).toISOString().slice(0, 16).replace('T', ' ');
const MP = { marketplace_id: 'ATVPDKIKX0DER' };
const MORE = ['Every piece is checked by hand before it is folded and packed for you.', 'The colours stay rich wash after wash when it is cared for as the label says.',
  'It suits a farmhouse home, a city flat and a country cottage alike.', 'Small differences between pieces are part of the handmade look and feel.',
  'It arrives folded in a simple paper wrap that is easy to recycle.', 'Use it every day or dress up a room for guests in minutes.'];
const fill = (t, i) => { for (const s of MORE.slice(i % MORE.length).concat(MORE.slice(0, i % MORE.length))) { if (t.length >= 320) break; t += ' ' + s; } return t; };
const HEADS = ['SIZE & FIT:', 'MATERIAL:', 'HAND BLOCK PRINTED:', 'EASY CARE:', 'GIFT READY:', 'MADE IN INDIA:', 'OUR PROMISE:'];
const first = (c, z) => [`${z} Inch Rectangle tablecloth that fits well and drapes neatly over every edge of the table.`, 'Made from 100% cotton that is soft, thick and breathable for daily use.',
  'Printed with carved wooden blocks by artisans, one colour at a time, in our own workshop.', 'Machine wash cold with like colours and tumble dry low; iron warm when needed.',
  `Folded and ready to give in ${c}, a thoughtful present for family and friends.`, 'Cut, printed and stitched in Jaipur by our own team of makers.', 'We answer every message within a day and stand behind each piece.'];
const P = 'CPCRULOTUS-P';
const KIDS = [['CPCRU-078-60120', 'Rust Orange', '60x120', true], ['CPCRU-078-6090', 'Rust Orange', '60x90'], ['CPCRU-079-60120', 'Olive', '60x120']].map(([sku, c, z, best]) => {
  const bl = HEADS.map((h, i) => fill(`${h} ${first(c, z)[i]}`, i));
  const d = [`This ${c.toLowerCase()} tablecloth is made by hand in India.`, ...MORE, ...MORE.map(s => s.replace(/\.$/, ' as well.'))].join(' ') + (best ? ' It is the best tablecloth you can buy.' : '');
  return { sku, c, z, t: `CPC ${c} Lotus Hand Block Print Rectangle Tablecloth ${z} Inch`, bl, d, hl: `Soft Natural Fabric, Artisan Made Piece, ${z}, Machine Washable, Rich Even Colour, Easy Care`,
    kw: 'artisan home decor housewarming farmhouse boho rustic everyday party natural cotton handmade printed floral modern classic soft durable gift' };
});
const attrsOf = k => ({
  item_name: [{ value: k.t, ...MP }], brand: [{ value: 'CPC', ...MP }], color: [{ value: k.c, ...MP }], size: [{ value: k.z, ...MP }], item_shape: [{ value: 'Rectangle', ...MP }],
  bullet_point: k.bl.map(value => ({ value, ...MP })), product_description: [{ value: k.d, ...MP }], generic_keyword: [{ value: k.kw, ...MP }], title_differentiation: [{ value: k.hl, ...MP }],
  pattern_name: [{ value: 'Lotus', ...MP }], material: [{ value: 'Cotton', ...MP }],
  child_parent_sku_relationship: [{ child_relationship_type: 'variation', parent_sku: P, ...MP }], variation_theme: [{ name: 'COLOR/SIZE' }], condition_type: [{ value: 'new_new', ...MP }] });
const ATTRS = Object.fromEntries(KIDS.map(k => [k.sku, attrsOf(k)]));
const it = (sku, b, x) => Object.assign({ sku, asin: 'B0' + sku.replace(/[^A-Z0-9]/g, '').padEnd(8, 'X').slice(0, 8), b, pt: 'TABLECLOTH', t: '', bl: [], d: '', hl: [], kw: '', lvl: 'child', psku: '', theme: '', va: {}, img: {}, iss: [], readAt: NOW, rAt: NOW }, x || {});
const CPC = { [P]: it(P, 'CPC', { lvl: 'parent', theme: 'COLOR/SIZE', t: 'CPC Lotus Hand Block Print Rectangle Tablecloth' }) };
KIDS.forEach(k => { CPC[k.sku] = it(k.sku, 'CPC', { psku: P, theme: 'COLOR/SIZE', as: 'BUYABLE,DISCOVERABLE', fba: 5, t: k.t, bl: k.bl, d: k.d, hl: [k.hl], kw: k.kw, va: { color: k.c, size: k.z, item_shape: 'Rectangle', material: 'Cotton', pattern_name: 'Lotus' } }); });
const SP = { 'CPCRU-305-60120': it('CPCRU-305-60120', 'SP', { t: 'Ridhi Clash Tablecloth 60x120' }) };       // the other brand holds CPCRU-305-60120 = CPCRU305-60120
const CACHE = { lmMeta: { v: 2, kind: 'full', startedAt: IST(NOW), finishedAt: IST(NOW), upTo: IST(NOW), lastFull: { finishedAt: IST(NOW), brands: ['SP', 'CPC'], gaveUp: [] }, hash: 'h-cf',
  parts: { listings: { SP: ['lmListings_SP_1_0'], CPC: ['lmListings_CPC_1_0'] }, catalog: { SP: ['lmCatalog_SP_1_0'], CPC: ['lmCatalog_CPC_1_0'] } } },
  lmListings_SP_1_0: { b: 'SP', items: SP }, lmCatalog_SP_1_0: { b: 'SP', items: {} }, lmListings_CPC_1_0: { b: 'CPC', items: CPC }, lmCatalog_CPC_1_0: { b: 'CPC', items: {} } };
function exec(q) {
  if (q.cache) return CACHE[q.cache] ? { ok: true, name: q.cache, data: CACHE[q.cache] } : { ok: false, error: 'no such cache' };
  if (q.lfix === 'schema') return { ok: true, productType: q.pt, attrs: {} };
  if (q.lfix === 'get') return ATTRS[q.sku] ? { ok: true, sku: q.sku, productType: 'TABLECLOTH', attributes: ATTRS[q.sku], issues: [] } : { ok: false, error: 'not found' };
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
}).listen(3125, '127.0.0.1', () => console.log('serving on http://127.0.0.1:3125'));
