// node serve-bk.js <Pricing-App/public> — 127.0.0.1:3123 for the real-page check only: the page from this folder, public/ assets,
// /exec answered like the backend (read-only ?lfix=comp / ?lfix=cat from fix.json, the AI's status / new_listing / mix_rewrite).
// GET /__mode?old=1 → a backend before the paste (no mix_rewrite, no prices). Every /exec query is logged: GET /__asked.
const http = require('http'), fs = require('fs'), path = require('path');
const H = __dirname, PUB = path.resolve(process.argv[2]);
const COMP = JSON.parse(fs.readFileSync(path.join(H, 'fix.json'), 'utf8'));
const pics = n => Object.fromEntries([['main_product_image_locator', [{ media_location: 'm' }]], ['other_product_image_locator_1', Array.from({ length: n - 1 }, () => ({ media_location: 'o' }))]]);
const TASKS = ['title', 'bullets', 'description', 'kw', 'season', 'aplus_text', 'ip_rewrite', 'error_explain', 'image_check', 'fix_first', 'title_template', 'bsr_why', 'category_suggest', 'change_result', 'bundle_ideas', 'new_listing', 'follow_family'];
const mode = { old: false }, asked = [];
const SAME = 'Made from soft and breathable cotton that feels gentle to the touch.';
const NOW = Date.now(), IST = ms => new Date(ms + 5.5 * 3600000).toISOString().slice(0, 16).replace('T', ' ');
const it = (sku, x) => Object.assign({ sku, asin: 'B0' + sku.replace(/[^A-Z0-9]/g, '').padEnd(8, 'X').slice(0, 8), b: 'SP', pt: 'TABLECLOTH', t: '', bl: ['Hand block printed.'], d: 'A tablecloth.', hl: [], kw: 'tablecloth', lvl: 'child', psku: 'RTC-BLK-P', theme: 'COLOR/SIZE', va: {}, img: {}, iss: [], readAt: NOW, rAt: NOW }, x);
const CACHE = { lmMeta: { v: 2, kind: 'full', startedAt: IST(NOW), finishedAt: IST(NOW), upTo: IST(NOW), lastFull: { finishedAt: IST(NOW), brands: ['SP', 'CPC'], gaveUp: [] }, hash: 'h1', parts: { listings: { SP: ['lmListings_SP_1_0'], CPC: ['lmListings_CPC_1_0'] }, catalog: { SP: ['lmCatalog_SP_1_0'], CPC: ['lmCatalog_CPC_1_0'] } } },
  lmListings_SP_1_0: { b: 'SP', items: { 'RTC-101-6060': it('RTC-101-6060', { t: 'Ridhi Black Hand Block Print Square Tablecloth 60x60 Inch', va: { color: 'Black', size: '60x60 Inch', material: 'Cotton' } }), 'RTC-101-6090': it('RTC-101-6090', { t: 'Ridhi Black Hand Block Print Rectangle Tablecloth 60x90 Inch', va: { color: 'Black', size: '60x90 Inch', material: 'Cotton' } }) } },
  lmCatalog_SP_1_0: { b: 'SP', items: {} }, lmListings_CPC_1_0: { b: 'CPC', items: {} }, lmCatalog_CPC_1_0: { b: 'CPC', items: {} } };
function exec(q) {
  asked.push(q);
  if (q.cache) return CACHE[q.cache] ? { ok: true, name: q.cache, data: CACHE[q.cache] } : { ok: false, error: 'no such cache' };
  const list = String(q.asins || '').split(',').filter(Boolean);
  if (q.lfix === 'comp') { if (mode.old) return { error: 'Unknown lfix' }; return { ok: true, items: list.filter(a => COMP[a]).map(a => COMP[a]), notFound: list.filter(a => !COMP[a]) }; }
  if (q.lfix === 'cat') return { ok: true, items: list.filter(a => COMP[a]).map(a => ({ asin: a, attributes: Object.assign({ item_name: [{ value: COMP[a].title }], brand: [{ value: COMP[a].brand }] }, COMP[a].attributes, pics(COMP[a].imgN || 1)) })) };
  if (q.lfix === 'schema') return { ok: true, productType: q.pt, attrs: {} };
  if (q.task === 'status') return Object.assign({ ok: true, ready: true, monthUsd: 1.24, limitUsd: 80, tasks: mode.old ? TASKS : TASKS.concat(['mix_rewrite']) }, mode.old ? {} : { price: { main: [3, 15, 0.3], fast: [1, 5, 0.1] } });
  if (q.task === 'new_listing') return { ok: true, task: q.task, model: 'claude-sonnet-5-5', costUsd: 0.05, monthUsd: 1.29, limitUsd: 80, style: null, why: 'x', result: {
    titles: ['Ridhi Indigo Garden Hand Block Print Rectangle Tablecloth 90x60 Inch', 'Ridhi Indigo Garden Hand Block Print Rectangle Cotton Tablecloth 90x60 Inch'],
    bullets: [[`SOFT COTTON: ${SAME}`], ['EASY CARE: Machine washable and wrinkle resistant for everyday use at home, like a Bedsure.'], ['HAND BLOCK PRINTED: every Indigo Garden tablecloth is printed by hand with carved wooden blocks by artisans in India.'],
      ['FARMHOUSE STYLE: a relaxed farmhouse look that suits everyday family meals and festive dinners alike.'], ['THE RIGHT SIZE: 90x60 Inch fits a rectangle table for six with an even drop on every side.']],
    highlights: ['Farmhouse Wrinkle Resistant Table Cover for Dining'], descriptions: ['An Indigo Garden tablecloth printed by hand. Bedsure tablecloths bring farmhouse charm to every meal.'], kw: 'bedsure utopia farmhouse table cover' } };
  if (q.task === 'mix_rewrite') { const d = JSON.parse(q.d || '{}'); return { ok: true, task: q.task, model: 'claude-haiku-5-5', costUsd: 0.001, monthUsd: 1.3, limitUsd: 80, why: 'x', result: { items: (d.items || []).map(x => ({ id: x.id, text: 'Breezy cotton with a light, airy hand that stays comfortable through long family dinners.' })) } }; }
  return { ok: false, error: 'not in this check' };
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.json': 'application/json', '.xlsm': 'application/octet-stream', '.css': 'text/css' };
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1');
  if (u.pathname === '/__mode') { mode.old = u.searchParams.get('old') === '1'; res.end(JSON.stringify(mode)); return; }
  if (u.pathname === '/__asked') { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(asked)); return; }
  if (u.pathname === '/exec') { const q = Object.fromEntries(u.searchParams.entries()); res.setHeader('content-type', 'application/json'); res.setHeader('access-control-allow-origin', '*'); res.end(JSON.stringify(exec(q))); return; }
  const rel = u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname.slice(1));
  const f = [path.join(H, rel), path.join(PUB, rel)].find(p => p.startsWith(H) || p.startsWith(PUB) ? fs.existsSync(p) && fs.statSync(p).isFile() : false);
  if (!f) { res.statusCode = 404; res.end('not found'); return; }
  res.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream');
  res.setHeader('cache-control', 'no-store');
  fs.createReadStream(f).pipe(res);
}).listen(3123, '127.0.0.1', () => console.log('serving on http://127.0.0.1:3123'));
