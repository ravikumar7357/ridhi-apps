/* THE SERVER'S ROWS ON THE ORDER CONSOLE (src/app/core/erp-live.js, prepared and off, 25 Dec). What must hold:
 *   - as delivered nothing is asked, whoever is signed in; the switch alone or the list alone is not enough
 *   - the page's own rows are given at once, always; on any doubt they stay and the screen is not drawn again
 *   - only a whole, timely, newer answer of the right shape is shown; three failures in a row give the server a rest
 *   - the live page has its own switch and list, and asks nobody but the live server; the drill on the test site cannot switch it on
 *   - server rows on a screen nobody touches go too: at once on the go-back switch, after 3 minutes when no new good answer comes
 *   - nothing here can save or reach the server by itself
 * Made-up orders and people only.
 *   node tests/erp-live-test.js      (LIVE_FILE = a broken copy, for the teeth check) */
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.join(__dirname, '..', 'src', 'app'), read = f => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
/* the file waits as erp-live.js.off (see its head); the same test holds when it is renamed */
const FILE = process.env.LIVE_FILE || ['erp-live.js', 'erp-live.js.off'].map(f => path.join(APP, 'core', f)).find(f => fs.existsSync(f));
const CODE = read(FILE);
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };
const tick = async () => { for (let i = 0; i < 40; i++) await new Promise(r => setImmediate(r)); await new Promise(r => setTimeout(r, 15)); for (let i = 0; i < 40; i++) await new Promise(r => setImmediate(r)); };   // the middle: a time limit passes
const swap = (t, a, b) => { if (t.split(a).length !== 2) throw new Error('not found once: ' + a); return t.replace(a, () => b); };
/** switched on for one site ('test' unless told), for one person */
const ON = (code, site) => swap(swap(code, 'const ELV_ON = Object.freeze({ test: false, live: false });', `const ELV_ON = Object.freeze({ test: ${site !== 'live'}, live: ${site === 'live'} });`),
  'const ELV_PEOPLE = Object.freeze({ test: [], live: [] });', `const ELV_PEOPLE = Object.freeze({ test: [], live: [], ${site || 'test'}: ['pilot@lab.test'] });`);
const TEST_AT = 'test-server', LIVE_AT = 'live-server';

const line = (i, o) => Object.assign({ orderNo: 'AMZ-' + i, sku: 'MU' + i, qty: 10, cut: 5, cutPct: 50, issued: 0, received: 0, rejected: 0, pressed: 0, made: 0, pendingCut: 5, pendingMake: 10,
  madeToPress: 0, overRecv: 0, unrecorded: 0, printed: 0, open: true, cutReq: true, cutDone: false, printer: '', orderDate: '2026-12-01', handedAt: '', shopDoneAt: '' }, o);
const T0 = Date.UTC(2026, 11, 25, 10);

/** o: code, email, vendor, uat, harness, noDoor, store, answer(body, n, page) → the answer (or throws), rows
 *  site 'live' = the live page; base = the address the page would ask; liveAt = the live server's address, when the page has it; old = a newer version is out */
function page(o) {
  o = Object.assign({ email: 'pilot@lab.test', site: 'test', base: TEST_AT }, o);
  const p = { now: 100000, store: Object.assign({}, o.store), sent: [], draws: 0, timers: [], sight: 'visible', calm: true, rows: o.rows || [line(1), line(2)], lists: [[1]], filters: { q: '' }, view: 'book', here: true };
  /** a good answer; age = ms since the server began to read its lists */
  p.good = (body, x) => { x = Object.assign({ age: 100, rows: p.rows }, x); const now = T0 + p.now;
    return Object.assign({ ok: true, view: body.view, release: 'r1', offset: body.offset, total: x.rows.length, rows: JSON.parse(JSON.stringify(x.rows.slice(body.offset, body.offset + body.limit))),
      at: new Date(now).toISOString(), now: new Date(now).toISOString(), readFrom: new Date(now - x.age).toISOString() }, x.over); };
  const ctx = {
    console, JSON, Object, Array, Map, Set, String, Number, Math, Date, Promise, Error, isFinite, clearTimeout,
    /* a time limit (1 s) passes at once, and the clock with it; the longer waits stand in p.timers until p.later() */
    setTimeout: (f, ms) => (ms <= 1000 ? setTimeout(() => { p.now += ms; f(); }, 5) : p.timers.push(f)),
    document: { get visibilityState() { return p.sight; } }, srvIsTest: () => o.site === 'test', srvBase: () => o.base,
    performance: { now: () => p.now }, window: { __UAT: { on: !!o.uat }, __APPV: { stale: !!o.old } }, AUDIT: { on: !o.harness }, spIsVendor: () => !!o.vendor, ME: { email: o.email },
    localStorage: { getItem: k => (k in p.store ? p.store[k] : null), setItem: (k, v) => { p.store[k] = String(v); } },
  };
  if (!o.noDoor) ctx.srvLiveAsk = async (name, body, ms) => { p.sent.push({ name, body, ms }); return (o.answer || p.good)(body, p.sent.length, p); };
  if (o.liveAt) ctx.SRV_LIVE = o.liveAt;
  p.ctx = ctx;
  vm.createContext(ctx); vm.runInContext((o.code || ON(CODE)) + '\n;this.T = { elvUse, elvState, elvOn, ELV, ELV_NUM, ELV_BOOL };', ctx);
  p.T = ctx.T;
  /** one draw, as renderOrd would do it */
  p.draw = () => { p.draws++; const v = p.view; return (p.shown = p.T.elvUse({ view: v, filters: p.filters, rows: p.rows, lists: p.lists, still: () => p.here, redraw: p.draw, calm: () => p.calm })); };
  /** time goes by and nobody touches the screen */
  p.later = async ms => { p.now += ms; p.timers.splice(0).forEach(f => f()); await tick(); };
  p.count = () => Object.values(JSON.parse(p.store.elvCount || '{}'))[0] || {};
  p.settled = async () => { p.draw(); p.now += 10000; p.draw(); await tick(); return p; };   // the data is 10 s old when the counted question goes out
  return p;
}
/** The first draw finds the data new; this one asks when it is already 10 s old. */
const ask = async o => { const first = (o && o.answer) || null, p = page(Object.assign({}, o, { answer: (b, n, q) => (q.live ? (first || q.good)(b, n - q.before, q) : Promise.reject(new Error('not yet'))) }));
  p.draw(); await tick(); p.now += 10000; p.live = true; p.before = p.sent.length; p.draws = 0; p.store.elvCount = '{}'; p.T.ELV.fails = 0; p.firstDraw = p.draw(); await tick(); return p; };
const other = [line(1, { cut: 7, pendingCut: 3 }), line(2)];

(async () => {
  console.log('== off ==');
  for (const [what, o] of [['as delivered', { code: CODE }], ['the list alone (switch off)', { code: swap(ON(CODE), '{ test: true, live: false }', '{ test: false, live: false }') }],
    ['the switch alone (nobody on the list)', { code: swap(ON(CODE), "['pilot@lab.test']", '[]') }],
    ['the LIVE page, switched on, without the live server\'s address', { code: ON(CODE, 'live'), site: 'live' }],
    ['the LIVE page, switched on, but its address is another one', { code: ON(CODE, 'live'), site: 'live', liveAt: LIVE_AT }],
    ['the LIVE page when only the test site is switched on (the drill)', { site: 'live', liveAt: LIVE_AT, base: LIVE_AT }],
    ['the test page when only the live site is switched on', { code: ON(CODE, 'live') }], ['a test page that would ask the live server', { liveAt: LIVE_AT, base: LIVE_AT }],
    ['a page that is an older version', { old: true }], ['somebody else', { email: 'other@lab.test' }], ['nobody signed in', { email: '' }], ['a vendor', { vendor: true }],
    ['UAT mode', { uat: true }], ['a harness', { harness: true }], ['no way to ask on the page', { noDoor: true }], ['switched off in this browser', { store: { erpLive: 'off' } }]]) {
    const p = await page(o).settled();
    ok(what + ': nothing asked, nothing kept, the page\'s own rows', !p.sent.length && !p.store.elvCount && p.shown === p.rows && p.draws === 2);
  }
  ok('an e-mail in capitals is the same person', page({ email: 'Pilot@Lab.test' }).T.elvOn());
  ok('the live page is on with its own switch, its own list and the live server\'s address', page({ code: ON(CODE, 'live'), site: 'live', liveAt: LIVE_AT, base: LIVE_AT }).T.elvOn());
  ok('it has no address, sends nothing itself and names no save', !/https?:|fetch\(|method:|ptPut|ptPatch|ptCas|ptDelete|\/erp\//.test(CODE));
  { const src = read(path.join(APP, 'orders', 'production-to-shipping.js')), body = src.slice(src.indexOf('function ordLinesBuild'), src.indexOf('function pdIso')), T = page().T;
    ok('every field it asks for is one the page\'s own lines carry', body.length > 1000 && [...T.ELV_NUM, ...T.ELV_BOOL].every(f => new RegExp('\\b' + f + '\\b').test(body))); }
  { const listed = /^core\/erp-live\.js$/m.test(read(path.join(APP, 'ORDER')));
    ok('it is in the build list exactly when it is a .js file (else the page cannot be built)', process.env.LIVE_FILE || listed === FILE.endsWith('.js'), FILE); }

  console.log('== a good answer ==');
  { const p = await ask({ answer: (b, n, q) => q.good(b, { rows: other }) });
    ok('the page\'s own rows are drawn first, without waiting', p.firstDraw === p.rows);
    ok('another figure: drawn once more, with the server\'s line', p.draws === 2 && p.shown[0].cut === 7 && p.shown[1].cut === 5, JSON.stringify([p.draws, p.count()]));
    ok('…and counted, without order, SKU or person', p.count().used_other_figures === 1 && !/AMZ|MU1|lab/.test(p.store.elvCount));
    const d = p.T.elvState().diffs;
    ok('…and WHICH figures is kept: line, field, both values, the server\'s release; no person', d.length === 2 && d[0].line === 'AMZ-1|MU1' && d[0].field === 'cut' && d[0].page === 5 && d[0].server === 7 && d[0].release === 'r1' && !!d[0].readFrom
      && d[1].field === 'pendingCut' && !/lab/.test(p.store.elvDiffs), p.store.elvDiffs);
    ok('the question: rows only, all tiles, no sign-in handled here', p.sent[p.before].name === 'order-lines' && p.sent[p.before].body.kpi === '' && !('idToken' in p.sent[p.before].body) && p.sent[p.before].ms <= 1000);
    p.draw(); await tick(); ok('drawn again with nothing new: not asked again, still the server\'s', p.sent.length === p.before + 1 && p.shown[0].cut === 7);
    p.lists = [[1, 2]]; p.draw(); ok('the page has newer data: its own rows at once', p.shown === p.rows); }
  { const p = await ask(); ok('the same figures: used, and the screen is not drawn again', p.draws === 1 && p.count().used_same === 1, JSON.stringify(p.count())); }
  { const p = await ask({ answer: (b, n, q) => q.good(b, { rows: other.slice().reverse() }) }); ok('the order of the lines stays the page\'s', p.shown.map(r => r.sku).join() === 'MU1,MU2' && p.shown[0].cut === 7); }
  { const many = Array.from({ length: 1300 }, (_, i) => line(i)), p = await ask({ rows: many });
    ok('a long list is asked page by page, to its end', p.sent.length - p.before === 3 && p.count().used_same === 1, JSON.stringify(p.count())); }
  { const p = await ask({ rows: Array.from({ length: 1801 }, (_, i) => line(i)) }); ok('longer than three pages: not asked', p.sent.length === 0); }
  { const p = await ask({ rows: [] }); ok('nothing on the page: not asked', p.sent.length === 0 && p.shown === p.rows); }
  { const p = await ask({ rows: [line(1, { open: false })], answer: (b, n, q) => q.good(b) }); p.view = 'bookdone'; p.now += 6000; p.draw(); await tick(); ok('the finished view takes finished lines', p.count().used_same === 1, JSON.stringify(p.count())); }

  console.log('== any doubt: the page\'s own rows stay, and nothing flickers ==');
  const err = (code, kind) => () => { throw Object.assign(new Error('x'), { code, kind }); }, good = x => (b, n, q) => q.good(b, Object.assign({ rows: other }, x));
  const DOUBTS = [['no connection', err(), 'error'], ['busy', err('busy', 'none'), 'busy'], ['the go-back switch', err('old_way', 'none'), 'old_way'], ['a plain no', err('refused', 'refused'), 'refused'],
    ['the raw answer "old_way"', () => ({ ok: false, code: 'old_way' }), 'old_way'], ['not switched on', () => ({ ok: false, error: 'Order lines are not switched on on this server.' }), 'error'], ['nothing', () => null, 'error'],
    ['never answers', () => new Promise(() => {}), 'late'], ['answers after the time', (b, n, q) => { q.now += 1001; return q.good(b, { rows: other }); }, 'late'],
    ['older than the page\'s data', good({ age: 9000 }), 'older'], ['no word on its age (the server of today)', good({ over: { readFrom: undefined, now: undefined } }), 'no_age'],
    ['the server cannot vouch for a late save (it says 1970)', good({ over: { readFrom: new Date(0).toISOString() } }), 'older'], ['an age that cannot be', good({ age: -5 }), 'no_age'],
    ['its lists could not be read again', good({ over: { stale: 'registers not read' } }), 'stale'], ['a line more', good({ rows: other.concat(line(3)) }), 'count'], ['a line less', good({ rows: other.slice(1) }), 'count'],
    ['the count is right, the rows are not all there', good({ over: { rows: [line(1)] } }), 'part'], ['another order', good({ rows: [line(1), line(9)] }), 'other_lines'], ['one line twice', good({ rows: [line(1), line(1)] }), 'other_lines'],
    ['another view', good({ over: { view: 'bookdone' } }), 'shape'], ['a finished line in the open view', good({ rows: [line(1, { open: false }), line(2)] }), 'shape'],
    ['a figure as text', good({ rows: [line(1, { cut: '7' }), line(2)] }), 'shape'], ['a figure missing', good({ rows: [line(1, { cutPct: undefined }), line(2)] }), 'shape'], ['rows that are no list', good({ over: { rows: {} } }), 'shape'], ['an empty row', good({ over: { rows: [null, line(2)] } }), 'shape']];
  for (const [what, answer, why] of DOUBTS) { const p = await ask({ answer });
    ok(`${what}: "${why}"`, p.draws === 1 && p.shown === p.rows && p.count()[why] === 1 && !p.count().page_error, JSON.stringify([p.draws, p.count()])); }
  { const many = Array.from({ length: 700 }, (_, i) => line(i)), p = await ask({ rows: many, answer: (b, n, q) => q.good(b, { age: n === 1 ? 100 : 90 }) });
    ok('two pages of two different answers: "changed"', p.count().changed === 1 && p.draws === 1, JSON.stringify(p.count())); }
  { const p = await ask({ answer: (b, n, q) => { q.filters = { q: 'zz' }; q.rows = [q.rows[0]]; q.draw(); return q.good(b, { rows: [line(1, { cut: 7 }), line(2)] }); } });
    ok('the filter changed meanwhile: that answer is never shown, and the new question is asked', p.shown.length === 1 && p.sent[p.sent.length - 1].body.filters.q === 'zz'); }
  { const p = await ask({ answer: (b, n, q) => { q.here = false; return q.good(b, { rows: other }); } }); ok('another view was opened meanwhile: not drawn over it', p.draws === 1); }
  { const p = page(); ok('a mistake in the hook itself never reaches the screen', p.T.elvUse({ rows: p.rows }) === p.rows); }

  console.log('== rest, and going back ==');
  { const p = await ask({ answer: err() }); for (let i = 0; i < 6; i++) { p.now += 6000; p.draw(); await tick(); }
    ok('three failures in a row: left alone', p.sent.length - p.before === 3 && p.count().rested === 1 && p.T.elvState().resting, JSON.stringify(p.count()));
    p.now += 5 * 60 * 1000; p.draw(); await tick(); ok('…and asked again after some minutes', p.sent.length - p.before === 4); }
  { const p = await ask({ answer: err() }); p.draw(); p.draw(); await tick(); ok('many draws in a second: one question', p.sent.length - p.before === 1); }
  { const p = await ask({ answer: good({ age: 9000 }) }); for (let i = 0; i < 5; i++) { p.now += 100; p.lists = [[i]]; p.draw(); await tick(); } ok('"older" is no failure of the server: no rest', !p.count().rested); }
  { const p = await ask({ answer: err('old_way', 'none') }); p.now += 6000; p.draw(); await tick(); ok('the go-back switch: rest at once', p.sent.length - p.before === 1); }
  { const p = await ask({ answer: (b, n, q) => (n === 1 ? q.good(b, { rows: other }) : err('old_way', 'none')()) });
    p.now += 61000; p.draw(); const kept = p.shown[0].cut; await tick();
    ok('switched back while the server\'s rows are shown: the page\'s own are drawn at the next look', kept === 7 && p.shown === p.rows, JSON.stringify(p.count())); }
  { const p = await ask({ answer: good() }); p.store.erpLive = 'off'; p.draw(); ok('switched off in this browser: the page\'s own rows at the next draw', p.shown === p.rows); }
  { const p = await ask({ answer: good() }); p.ctx.ME.email = 'other@lab.test'; p.draw(); ok('another person signs in: the page\'s own rows', p.shown === p.rows); }

  { const many = Array.from({ length: 700 }, (_, i) => line(i)), p = await ask({ rows: many, answer: (b, n, q) => { q.store.erpLive = 'off'; return q.good(b); } });
    ok('switched off between two pages of one answer: the second page is not asked', p.sent.length - p.before === 1 && p.draws === 1 && p.shown === p.rows, String(p.sent.length - p.before)); }

  console.log('== the server\'s rows are on the screen ==');
  /** first a good answer with another figure, then `then` */
  const shownThen = async (then, code) => { const p = await ask({ code, answer: (b, n, q) => (n === 1 ? q.good(b, { rows: other }) : then(b, n, q)) }); if (p.shown[0].cut !== 7) throw new Error('the server\'s rows are not on the screen'); return p; };
  const never = () => new Promise(() => {});
  for (const [what, then, why] of [['too late', never, 'late'], ['busy', err('busy', 'none'), 'busy'], ['no connection', err(), 'error'], ['its lists not read again', good({ over: { stale: 'x' } }), 'stale'], ['no word for a late save', good({ over: { readFrom: new Date(0).toISOString() } }), 'older']]) {
    const p = await shownThen(then), n = p.draws; p.now += 61000; p.draw(); await tick();
    ok(`no new answer (${what}): the figures do not jump back`, p.count()[why] === 1 && p.shown[0].cut === 7 && p.draws === n + 1, JSON.stringify([p.draws - n, p.count()]));
    for (let i = 0; i < 4; i++) await p.later(30000);
    ok(`…but they do not stay for ever (${what}): the page's own after 3 minutes, without a touch`, p.shown === p.rows && p.count().kept_too_long === 1, JSON.stringify(p.count())); }
  for (const [what, then] of [['the go-back switch', err('old_way', 'none')], ['a plain no', err('refused', 'refused')], ['a figure as text', good({ rows: [line(1, { cut: '7' }), line(2)] })], ['other lines', good({ rows: [line(1), line(9)] })]]) {
    const p = await shownThen(then); for (let i = 0; i < 3; i++) await p.later(30001);
    ok(`nobody touches the screen, then ${what}: the page's own rows are drawn within 90 s`, p.shown === p.rows && !p.count().kept_too_long, JSON.stringify(p.count())); }
  { const p = await shownThen((b, n, q) => q.good(b, { rows: other })), n = p.draws; for (let i = 0; i < 8; i++) await p.later(30001);
    ok('good answers go on: the rows stay, nothing is drawn again, about one question a minute', p.shown[0].cut === 7 && p.draws === n && p.sent.length - p.before >= 3 && p.sent.length - p.before <= 5, JSON.stringify([p.draws - n, p.sent.length - p.before]));
    ok('the same difference is noted once', p.T.elvState().diffs.length === 2); }
  { const p = await shownThen((b, n, q) => q.good(b, { rows: other })); p.sight = 'hidden'; for (let i = 0; i < 7; i++) await p.later(30001);
    ok('the browser tab is out of sight: not asked, and the rows go after 3 minutes', p.sent.length - p.before <= 2 && p.count().kept_too_long === 1, JSON.stringify([p.sent.length - p.before, p.count()])); }
  { const p = await shownThen(never), n = p.draws; p.here = false; await p.later(30001); ok('another view is open: not asked, not drawn over it, nothing kept', p.sent.length - p.before === 1 && p.draws === n && !p.T.ELV.held && !p.timers.length); }
  { const p = await shownThen(never); p.store.erpLive = 'off'; await p.later(30001); ok('switched off in this browser, nobody touches the screen: the page\'s own rows', p.shown === p.rows); }

  console.log('== a message somebody has to read ==');
  const saying = (b, n, q) => { q.calm = false; return q.good(b, { rows: other }); };
  { const p = await ask({ answer: saying }); await p.later(2000); const waits = p.draws === 1; p.calm = true; await p.later(2000);
    ok('the redraw waits while it stands there, and comes afterwards', waits && p.draws === 2 && p.shown[0].cut === 7, String(p.draws)); }
  { const p = await ask({ answer: saying }); for (let i = 0; i < 8; i++) await p.later(2000); ok('…15 seconds at most', p.draws === 2, String(p.draws)); }
  { const p = await ask({ answer: saying }); p.draw(); p.calm = true; await p.later(2000); ok('the person draws the screen meanwhile: not once more', p.draws === 2 && p.shown[0].cut === 7, String(p.draws)); }

  console.log('== teeth: without its check, the bad answer would be on the screen ==');
  { const p = await page({ code: ON(swap(CODE, "    if ((srvBase() === live) !== (site === 'live')) return false;", ''), 'live'), site: 'live' }).settled(); ok('teeth: the live page would have asked the test server', p.sent.length > 0); }
  { const many = Array.from({ length: 700 }, (_, i) => line(i)), p = await ask({ rows: many, code: ON(swap(CODE, 'if (!elvOn() || !ELV.want || ELV.want.key', 'if (!ELV.want || ELV.want.key')), answer: (b, n, q) => { q.store.erpLive = 'off'; return q.good(b); } });
    ok('teeth: the second page would have been asked after switching off', p.sent.length - p.before === 2); }
  { const p = await shownThen(never, ON(swap(CODE, 'if (!ELV_KEEP_WHY.has(why)) elvDrop(); return;', 'elvDrop(); return;'))); p.now += 61000; p.draw(); await tick(); ok('teeth: one late answer would have brought the older figures back', p.shown === p.rows); }
  { const p = await shownThen(err('old_way', 'none'), ON(swap(CODE, '    elvArm();\n    if (elvDiffs(', '    if (elvDiffs('))); for (let i = 0; i < 9; i++) await p.later(30001); ok('teeth: a screen nobody touches would have kept the server\'s rows', p.shown[0].cut === 7); }
  { const p = await ask({ code: ON(swap(CODE, 'if (job.calm && !job.calm()', 'if (false')), answer: saying }); ok('teeth: the message would have been drawn over at once', p.draws === 2); }
  for (const [what, line0, answer] of [['older', "  if (sent - age < job.dataAt + ELV_SLACK_MS) return 'older';\n", good({ age: 9000 })], ['stale', "  if (out.stale) return 'stale';", good({ over: { stale: 'x' } })],
    ['shape', "      if (!elvRowOk(r, job.view)) throw elvFail('shape');\n", good({ rows: [line(1, { cut: '7' }), line(2)] })], ['late', "    if (elvNow() > end) throw elvFail('late');\n", (b, n, q) => { q.now += 1001; return q.good(b, { rows: other }); }]]) {
    const p = await ask({ code: ON(swap(CODE, line0, '')), answer }); ok('teeth: ' + what, p.draws === 2 && p.shown !== p.rows, JSON.stringify([p.draws, p.count()])); }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
