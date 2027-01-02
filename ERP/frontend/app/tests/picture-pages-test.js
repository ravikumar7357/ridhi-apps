/* THE PHOTO BEHIND A SHARE PAGE, END TO END (2 Jan). The script's own pictureLinks_ answers the ERP's own prGet, with only the
 * internet made up: a pretend prGet had hidden that the real one refused every such answer.
 *   node tests/picture-pages-test.js        PP_FILE=<broken backend.js> runs it against a broken copy. */
const fs = require('fs'), path = require('path');
const read = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const erpCall = read(process.env.PP_FILE || path.join(__dirname, '../src/app/core/backend.js'));
const script = read(path.join(__dirname, '../../../../Sellora/backend/SkuPictures.gs'));
const pictureLinks = script.slice(script.indexOf('function pictureLinks_'));

let pass = 0, fail = 0;
const ok = (name, c, info) => { if (c) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (info ? ' — ' + info : '')); } };

/* `web` is what the sites show by address; `answer` changes what the script sends back */
function erp({ web = {}, answer = (said) => said, backend = { url: 'https://backend.test/exec', key: 'k' } } = {}) {
  const asked = [], warned = [];
  const UrlFetchApp = { fetchAll: list => list.map(({ url }) => ({ getResponseCode: () => (web[url] ? 200 : 404), getContentText: () => web[url] || '' })) };
  const piclinks = new Function('UrlFetchApp', pictureLinks + '\nreturn pictureLinks_;')(UrlFetchApp);
  const fetch = async (url, { signal }) => {
    const links = new URL(url).searchParams.get('piclinks');
    asked.push({ links: links.split('|'), hasLimit: !!signal });
    const said = answer(piclinks(links), asked.length);
    return { status: 200, text: async () => (typeof said === 'string' ? said : JSON.stringify(said)) };
  };
  const made = new Function('PRAPI', 'fetch', 'console', erpCall + '\nreturn { prGet, prPicturesBehind };')(backend, fetch, { warn: words => warned.push(words) });
  return { ...made, asked, warned };
}
const pageWith = photo => `<html><head><meta property="og:image" content="${photo}"></head></html>`;
const IBB = 'https://ibb.co/abc', PHOTO = 'https://i.ibb.co/x/bag.avif';

(async () => {
  let e = erp({ web: { [IBB]: pageWith(PHOTO) } });
  ok('an ibb.co page gives its photo through the real call', (await e.prPicturesBehind([IBB]))[IBB] === PHOTO && !e.warned.length, e.warned.join());
  ok('the ask has a time limit', e.asked[0].hasLimit);

  const kommodo = 'https://kommodo.ai/i/abc123', frame = 'https://x1.komododecks.com/202610/19/abc123/image.jpg';
  e = erp({ web: { [kommodo]: `<img src="${frame}">`, 'https://imgur.com/a/b': pageWith('https://i.imgur.com/b.png') } });
  const two = await e.prPicturesBehind([kommodo, 'https://imgur.com/a/b']);
  ok('so do a kommodo and an imgur page, in one ask', two[kommodo] === frame && two['https://imgur.com/a/b'] === 'https://i.imgur.com/b.png' && e.asked.length === 1);

  e = erp({ web: { [IBB]: pageWith(PHOTO), 'https://imgur.com/q': pageWith('https://i.imgur.com/q.png') } });
  const typed = await e.prPicturesBehind(['http://ibb.co/abc', 'https://m.imgur.com/q']);
  ok('http and phone addresses are asked as the script reads them, and answered as typed', typed['http://ibb.co/abc'] === PHOTO && typed['https://m.imgur.com/q'] === 'https://i.imgur.com/q.png');

  e = erp();
  ok('a removed page, and one no photo can be read from, are left out', Object.keys(await e.prPicturesBehind([IBB])).length === 0);
  await e.prPicturesBehind(['https://photos.app.goo.gl/x', 'https://drive.google.com/drive/folders/1']);
  ok('pages the script does not read are not asked', e.asked.length === 1);
  e = erp({ backend: null });
  ok('without the backend nothing is asked', Object.keys(await e.prPicturesBehind([IBB])).length === 0 && !e.asked.length);

  const many = Array.from({ length: 90 }, (_, i) => 'https://ibb.co/p' + i), web = Object.fromEntries(many.map((p, i) => [p, pageWith(`https://i.ibb.co/${i}.jpg`)]));
  e = erp({ web, answer: (said, n) => (n === 2 ? { ok: false, error: 'busy' } : said) });
  const most = await e.prPicturesBehind(many);
  ok('40 in one ask; an ask that fails costs only its own photos and is said in the console', e.asked.map(a => a.links.length).join() === '40,40,10' && Object.keys(most).length === 50 && !most[many[40]] && e.warned.length === 1);

  const fails = async (answer, opt) => { try { await erp({ answer: () => answer }).prGet({ piclinks: IBB }, opt); return ''; } catch (err) { return err.message; } };
  ok('every other call still needs the ok', await fails({ d: {} }) === 'Request failed' && await fails({ ok: true, d: {} }) === '');
  ok('an error is an error for this call too', await fails({ ok: false, error: 'busy' }, { okUnsaid: true }) === 'busy' && await fails({ error: 'busy' }, { okUnsaid: true }) === 'busy' && /web page/.test(await fails('<html>', { okUnsaid: true })));
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
