/* PICTURE LINKS (28 Nov): an article whose picture field is not a web link shows the next picture, never a broken one.
 *   node tests/picture-links-test.js        PL_FILE=<broken custom-order-skus.js> runs it against a broken copy. */
const fs = require('fs'), path = require('path');
const FILE = process.env.PL_FILE || path.join(__dirname, '..', 'src', 'app', 'orders', 'custom-order-skus.js');
const src = fs.readFileSync(FILE, 'utf8').replace(/\r\n/g, '\n');
const part = (from, to) => { const a = src.indexOf(from), b = src.indexOf(to, a + 1); if (a < 0 || b < 0) throw new Error('not found: ' + from); return src.slice(a, b); };
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra === undefined ? '' : ' - ' + extra)); } };
const orderForm = fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'orders', 'raise-sales-order.js'), 'utf8').replace(/\r\n/g, '\n');
const soImgLink = orderForm.slice(orderForm.indexOf('function soImgLink'), orderForm.indexOf('/** A code for a B2B item'));
const code = soImgLink + part('let _imgOwnMap', '/* B2B PICTURES') + part('let _imgLineMap', '/**\n * The picture at the size');
const make = (mdb, amazon = {}, { ob = [], custom = [] } = {}) => new Function('PTG', 'MDBX', 'B2BIMG', 'MDBIMG', 'PTIMG', 'IMG_NONE', 'obUC', 'ptPeek',
  code + '\n;return { ptImgOf, ptImgOwn, ptImgUrl };')({ mdb, ob }, { custom }, { map: {} }, { map: amazon }, { map: {} }, 'NONE',
  s => String(s || '').trim().toUpperCase(), undefined);
const A = make([{ sku: 'a', imageUrl: '710' }, { sku: 'b', imageUrl: 'https://x.test/p.jpg' }, { sku: 'c', imageUrl: ' data:image/png;base64,AA ' },
  { sku: 'd', imageUrl: 719 }, { sku: 'e', imageUrl: 'https://kommodo.ai/i/abc' }], { A: 'https://amazon.test/a.jpg' });
ok('a number is passed over for the Amazon picture', A.ptImgOf('a') === 'https://amazon.test/a.jpg', A.ptImgOf('a'));
ok('a web link is used', A.ptImgOf('b') === 'https://x.test/p.jpg');
ok('a data picture is used, spaces trimmed', A.ptImgOf('c') === 'data:image/png;base64,AA', A.ptImgOf('c'));
ok('a stored number gives no broken picture', !A.ptImgOf('d'), A.ptImgOf('d'));
ok('a share page is not a picture', !A.ptImgOf('e'), A.ptImgOf('e'));
ok('only real links count as the article\'s own, so the others are still looked up', [...A.ptImgOwn().keys()].join() === 'B,C');
ok('the lookup skips only articles with a real picture', src.includes('const own = ptImgOwn();'));
/* SHARE LINKS (2 Jan): an ibb.co page saved on a SKU drew a broken picture on every screen. */
const PAGES = ['https://m.imgur.com/abc', 'https://drive.google.com/drive/folders/1AbC_dEf-GhIjK', 'https://www.dropbox.com/scl/fo/a/b?dl=0', 'https://www.dropbox.com/sh/a/b', 'https://ibb.co/abc', 'http://www.ibb.co/abc', 'https://imgur.com/a/abc', 'https://photos.app.goo.gl/abc', 'https://photos.google.com/share/abc', 'https://kommodo.ai/i/abc'];
ok('a SKU with any kind of share page shows its Amazon picture instead', PAGES.every(u => make([{ sku: 'p', imageUrl: u }], { P: 'amazon' }).ptImgOf('p') === 'amazon'));
ok('the photo itself on those sites is used', ['https://i.ibb.co/x/a.avif', 'https://i.imgur.com/a.png', 'https://imgur.com/a.jpg', 'https://imgur.com/a.jpg?1', 'https://imgur.com/a.avif'].every(u => A.ptImgUrl(u) === u));
const DRIVE = 'https://drive.google.com/thumbnail?id=1AbC_dEf-GhIjK&sz=w800';
ok('a Drive link gives its picture', ['https://drive.google.com/file/d/1AbC_dEf-GhIjK/view?usp=sharing', 'https://drive.google.com/file/u/0/d/1AbC_dEf-GhIjK/view',
  'https://drive.google.com/open?usp=x&id=1AbC_dEf-GhIjK'].every(u => A.ptImgUrl(u) === DRIVE));
ok('an older Drive link keeps its key', A.ptImgUrl('https://drive.google.com/file/d/1AbC_dEf-GhIjK/view?resourcekey=0-k_1') === DRIVE + '&resourcekey=0-k_1');
ok('a Dropbox link opens the picture', A.ptImgUrl('https://www.dropbox.com/s/a/b.jpg?dl=0') === 'https://www.dropbox.com/s/a/b.jpg?raw=1');
const B = make([], {}, { ob: [{ sku: 'o', shopImg: 'https://ibb.co/abc' }, { sku: 'q', shopImg: 'https://x.test/q.jpg' }], custom: [{ sku: 'c', imageUrl: 'https://drive.google.com/open?id=1AbC_dEf-GhIjK' }] });
ok('the order line and the Custom SKUs list follow the same rule', !B.ptImgOf('o') && B.ptImgOf('q') === 'https://x.test/q.jpg' && B.ptImgOf('c') === DRIVE);
/* THE CELLS THAT DRAW AN ORDER LINE'S OWN PICTURE, and the fabric SKUs added by hand */
const fn = (file, name) => { const s = fs.readFileSync(path.join(__dirname, '../src/app', file), 'utf8').replace(/\r\n/g, '\n'); const i = s.indexOf('function ' + name + '('); return s.slice(i, s.indexOf('\n}\n', i) + 3); };
const cells = new Function('ptImgUrl', `const esc = v => String(v), ptImgSrc = u => u, ptImgSpan = s => 'catalogue ' + s, ptImgCell = ptImgSpan, ptImgInner = ptImgSpan, vpPicSku = l => l.sku;
  const ptList = Object.values, FS_BRANDS = [], PTG = { masters: { fabricSku: [{ sku: 'f', imageUrl: 'https://ibb.co/abc' }, { sku: 'g', imageUrl: 'https://drive.google.com/open?id=1AbC_dEf-GhIjK' }] } };
  ${fn('orders/custom-order-skus.js', 'ptImgCellSrc')} ${fn('orders/order-console-table.js', 'ptImgSpanSrc')} ${fn('vendors/portal/vendor-portal.js', 'vpRunPic')}
  ${fn('vendors/portal/printer-receive.js', 'vprGridImgInner')} ${fn('vendors/orders/place-vendor-order.js', 'fsManual')}
  return { table: u => ptImgCellSrc('S', u), order: u => ptImgSpanSrc('S', u), board: u => vpRunPic({ sku: 'S', img: u }, 48), vendorCell: u => vpRunPic({ sku: 'S', img: u }, 48, true), receive: u => vprGridImgInner({ sku: 'S', img: u }), fsManual };`)(A.ptImgUrl);
['table', 'order', 'board', 'vendorCell', 'receive'].forEach(cell => ok(`${cell}: a page link gives way to the SKU's picture, a photo is drawn`,
  cells[cell]('https://ibb.co/abc') === 'catalogue S' && cells[cell]('https://x.test/a.jpg').includes('src="https://x.test/a.jpg"') && cells[cell]('') === 'catalogue S'));
ok('a fabric SKU added by hand shows no page, and a Drive link as its picture', cells.fsManual().map(r => r.imageUrl).join() === ',' + DRIVE);
/* A LINK BEING SAVED, on the old screens (2 Jan): the SKU form, the SKU sheet, the fabric SKU sheet and the B2B form. */
const whole = (file, name) => { const s = fs.readFileSync(path.join(__dirname, '../src/app', file), 'utf8').replace(/\r\n/g, '\n'); let i = s.indexOf('async function ' + name + '('); if (i < 0) throw new Error('not found: ' + name); return s.slice(i, s.indexOf('\n}\n', i) + 3); };
const typedCode = src.slice(src.indexOf('async function ptImgPhotos'), src.indexOf('\n}\n', src.indexOf('async function ptImgTyped')) + 3);
const PHOTO = 'https://i.ibb.co/x/a.jpg', FOUND = { 'https://ibb.co/abc': PHOTO, 'https://ibb.co/dead': 'https://x.test/broken.jpg' };
let asked = [];
const save = new Function('ptImgUrl', 'ptImgIsLink', 'prPicturesBehind', 'Image', 'PTG', 'fsManKey', `${soImgLink} ${typedCode}
  ${whole('masters/asin-from-amazon.js', 'mdbImportPhotos')} ${whole('vendors/orders/place-vendor-order.js', 'fsManualPictures')} ${whole('orders/raise-sales-order.js', 'soLinePhotos')}
  return { typed: ptImgTyped, sheet: mdbImportPhotos, fabric: fsManualPictures, lines: soLinePhotos };`)(A.ptImgUrl, u => /^https?:|^data:/i.test(u) && !/ibb\.co\/[a-z]+$/.test(u),
  async pages => { asked.push(...pages); return Object.fromEntries(pages.filter(p => FOUND[p]).map(p => [p, FOUND[p]])); },
  class { set src(u) { setTimeout(() => (/broken/.test(u) ? this.onerror() : this.onload())); } },
  { masters: { fabricSku: { KEPT: { imageUrl: 'https://x.test/kept.jpg' } } } }, s => s);
(async () => {
  ok('a typed page link is saved as the photo on it', (await save.typed('https://ibb.co/abc', '')).link === PHOTO);
  ok('a page with no photo, one whose photo will not open, and a word are refused', (await Promise.all(['https://ibb.co/none', 'https://ibb.co/dead', 'https://x.test/broken.jpg', '710'].map(u => save.typed(u, '')))).every(r => r.err && r.link === undefined));
  asked = [];
  ok('a link left as it was is not looked at again, and a cleared one saves empty', (await save.typed('https://ibb.co/none', 'https://ibb.co/none')).link === 'https://ibb.co/none' && (await save.typed('', 'x')).link === '' && !asked.length);
  const rows = [{ imageUrl: 'https://ibb.co/abc' }, { imageUrl: 'https://ibb.co/none' }, { imageUrl: 'https://x.test/p.jpg' }, { imageUrl: '' }];
  ok('a SKU sheet takes the photos and counts the pages it could not use', (await save.sheet(rows)) === 1 && rows.map(r => r.imageUrl).join() === PHOTO + ',,https://x.test/p.jpg,');
  const fabric = await save.fabric([{ sku: 'KEPT', imageUrl: '' }, { sku: 'KEPT', imageUrl: 'https://ibb.co/none' }, { sku: 'NEW', imageUrl: '' }, { sku: 'KEPT', imageUrl: 'https://ibb.co/abc' }]);
  ok('a fabric SKU sheet keeps the saved picture under a blank or unusable cell', fabric.recs.map(r => r.imageUrl).join() === 'https://x.test/kept.jpg,https://x.test/kept.jpg,,' + PHOTO && fabric.noPhoto === 1);
  const junk = [{ imageUrl: '710' }, { imageUrl: 'N/A' }];
  ok('a cell that is no link leaves the saved picture alone', (await save.sheet(junk)) === 2 && junk.every(r => r.imageUrl === '') && (await save.fabric([{ sku: 'KEPT', imageUrl: '710' }])).recs[0].imageUrl === 'https://x.test/kept.jpg');
  /* the form is closed, or another opened, while the lookup is out */
  const closing = new Function('ptImgUrl', 'ptImgIsLink', 'Image', `let PTD = { id: 1 }, SOF = { lines: [{ img: 'https://ibb.co/abc' }] }; ${soImgLink} ${typedCode} ${whole('orders/raise-sales-order.js', 'soLinePhotos')}
    ${orderForm.slice(orderForm.indexOf('let SO_LOOKING'), orderForm.indexOf('async function soFormSave'))}
    let meanwhile = () => {};
    const prPicturesBehind = async () => { meanwhile(); return { 'https://ibb.co/abc': 'https://i.ibb.co/x/a.jpg' }; };
    return { typed: ptImgTyped, sales: soFormPhotos, on: f => { meanwhile = f; }, close: () => { PTD = null; }, other: () => { SOF = { lines: [] }; }, reopen: () => { PTD = { id: 1 }; SOF = { lines: [{ img: 'https://ibb.co/abc' }] }; } };`)(A.ptImgUrl, () => true, undefined);
  closing.on(closing.close);
  ok('closed while a link is looked up: a SKU form and a sales order save nothing', !!(await closing.typed('https://ibb.co/abc', '')).err && (closing.reopen(), !!(await closing.sales())));
  closing.reopen(); closing.on(closing.other);
  ok('another order opened meanwhile: nothing is saved', !!(await closing.sales()));
  closing.reopen(); closing.on(() => {});
  const both = await Promise.all([closing.sales(), closing.sales()]);
  ok('a second press while the first is looking is told to wait', both[0] === '' && /Wait/.test(both[1]));
  const lines = [{ img: 'https://ibb.co/abc' }, { img: 'https://ibb.co/none' }, { img: '' }];
  await save.lines(lines);
  ok('a B2B line saves the photo, and a link with none stays as typed', lines.map(l => l.img).join() === PHOTO + ',https://ibb.co/none,');
  ok('a B2B line holding a page link still gets the sheet photo saved', orderForm.includes("(!String(l.img || '').trim() || soImgLink(l.img).page)"));
  const SAME = { 'https://www.dropbox.com/s/a/b.jpg?dl=0#p': 'https://www.dropbox.com/s/a/b.jpg?raw=1#p', 'https://m.dropbox.com/s/a/b.jpg?raw=0': 'https://m.dropbox.com/s/a/b.jpg?raw=1',
    'https://drive.google.com/a/co.in/file/d/1AbC_dEf-GhIjK/view': DRIVE };
  ok('Dropbox and company Drive links open the picture', Object.entries(SAME).every(([from, to]) => A.ptImgUrl(from) === to), Object.keys(SAME).map(A.ptImgUrl).join(' '));
  ok('an ibb.co.com page and a Drive folder view are pages', ['https://ibb.co.com/abc', 'https://drive.google.com/drive/folderview?id=1', 'https://drive.google.com/folderview?id=1'].every(u => !A.ptImgUrl(u)));
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
