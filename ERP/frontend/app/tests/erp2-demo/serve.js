/* THE DEMO OF THE NEW MASTER DATABASE AND MASTERS PAGES (Ravi, 30 Dec). A pretend ERP page round the real ERP glue
 * (erp2-pages.js, erp2-actions.js), the old screen's own functions they call, and the real built pages, over made-up
 * records in memory. 127.0.0.1 only; the browser is told to refuse anything from outside this server.
 *   node tests/erp2-demo/serve.js        then open http://127.0.0.1:5188/        (Ctrl+C stops it) */
const http = require('http'), fs = require('fs'), path = require('path');
const APP = path.join(__dirname, '..', '..');
const PORT = Number(process.env.PORT) || 5188;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain' };
const ONLY_HERE = "default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob:";
const PAGES = path.resolve(APP, 'public', 'erp2');

const source = f => fs.readFileSync(path.join(APP, 'src', 'app', f), 'utf8').replace(/\r\n/g, '\n');
/* one stretch of an old screen's file; a mark that has moved stops the demo rather than leaving a function out */
function part(file, from, to) {
  const s = source(file), a = s.indexOf(from), b = s.indexOf(to, a + from.length);
  if (a < 0 || b < 0) throw new Error(`demo: "${a < 0 ? from : to}" is no longer in ${file}`);
  return s.slice(a, b);
}
const oldScreen = () => [
  part('core/gates.js', 'const obUC', '\n') + '\n',
  part('core/setup.js', 'const nf =', '\n') + '\n',
  source('core/backend.js'),
  part('orders/raise-sales-order.js', 'function soImgLink', '/** A code for a B2B item'),
  part('orders/custom-order-skus.js', 'const ptImgIsLink', '/** sku -> a link typed'),
  part('core/database-read.js', 'function ptList', '/* Dates arrive'),
  part('masters/master-database-edit.js', 'const mdbNum', 'const mdbM2Txt'),
  part('inventory/store.js', 'const RECIPE_FIELDS', '/**\n * What the SKUs of one combination'),
  part('inventory/store.js', 'async function recipeApplyRun', '/** What the last save or upload filled'),
  part('inventory/store.js', 'function recipeApplyPlan', '\n}\n') + '\n}\n',
  part('orders/custom-order-skus.js', 'async function mdbRenameLoadAll', 'let MDBREN'),
  part('orders/custom-order-skus.js', 'const MDB_RENAME_MAX', '\n') + '\n',
  part('masters/asin-from-amazon.js', 'async function mdbAsinPlan', 'function mdbAsinShow'),
  part('masters/cloth-per-piece.js', 'const PT_MARGIN_IN', '/** The panel. */'),
  part('vendors/printing/fabric-catalogue.js', 'const FS_BRANDS', 'function renderMdbFabric'),
  part('vendors/orders/place-vendor-order.js', 'function fsManual()', '\n}\n') + '\n}\n',
].join('\n');

const PICTURE = '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#7a9"/><text x="40" y="45" text-anchor="middle" font-size="12">demo</text></svg>';
const MADE = {
  '/old-screen.js': () => ['.js', oldScreen()],
  '/erp2-pages.js': () => ['.js', source('masters/erp2-pages.js')],
  '/erp2-actions.js': () => ['.js', source('masters/erp2-actions.js')],
  '/erp2-bom-boxes.js': () => ['.js', source('masters/erp2-bom-boxes.js')],
  '/pic.svg': () => ['.svg', PICTURE],
  '/': () => ['.html', fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8')],
  '/data.js': () => ['.js', fs.readFileSync(path.join(__dirname, 'data.js'), 'utf8')],
  '/pretend-erp.js': () => ['.js', fs.readFileSync(path.join(__dirname, 'pretend-erp.js'), 'utf8')],
};
function answer(url) {
  if (MADE[url]) return MADE[url]();
  if (!url.startsWith('/erp2/')) return null;
  const file = path.resolve(PAGES, '.' + url.slice(5));
  return file.startsWith(PAGES + path.sep) && fs.existsSync(file) ? [path.extname(file), fs.readFileSync(file)] : null;
}
http.createServer((req, res) => {
  let found;
  try { found = answer(req.url.split('?')[0]); }
  catch (e) { console.error(e.message); res.writeHead(500); return res.end(e.message); }
  if (!found) { res.writeHead(404); return res.end('not here'); }
  res.writeHead(200, { 'Content-Type': TYPES[found[0]] || 'application/octet-stream', 'Content-Security-Policy': ONLY_HERE, 'Cache-Control': 'no-store' });
  res.end(found[1]);
}).listen(PORT, '127.0.0.1', () => console.log('Demo at http://127.0.0.1:' + PORT + '/  (Ctrl+C stops it)'));
