/* THE R-ONE SERVER CHECKED AGAINST THE PAGE (src/app/core/erp-server.js, 23 Dec). What must hold:
 *   - off for everybody on the live ERP, for vendors, in UAT mode and in harnesses; never sent to an unknown address
 *   - the page's own save always goes on, whatever the server says or does not say, and within the time limit
 *   - a real difference is found; a difference that means nothing is not
 * and THE TEST PAGE'S GUARD (tests/build-test-erp.js): rows and trials may go to the server, a save never.
 * Made-up SKUs and people only.
 *   node tests/erp-server-test.js      (SRV_FILE / BUILD_FILE = a broken copy, for the teeth check) */
const fs = require('fs'), path = require('path'), vm = require('vm');
const FILE = process.env.SRV_FILE || path.join(__dirname, '..', 'src', 'app', 'core', 'erp-server.js');
const BUILD = process.env.BUILD_FILE || path.join(__dirname, 'build-test-erp.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };
const CODE = fs.readFileSync(FILE, 'utf8');

function page(o) {
  o = o || {};
  const store = Object.assign({}, o.store), sent = [];
  const ctx = {
    console: { warn() {}, info() {} }, JSON, Object, Array, Map, Set, String, Number, Math, Date, Promise, Error, RegExp, isFinite, isNaN, AbortController, clearTimeout,
    setTimeout: (f, ms) => setTimeout(f, Math.min(ms, 40)),            // a time limit passes at once
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    window: { __TEST_ERP: o.live ? { mode: 'live', sbOn: true } : o.preview ? { mode: 'preview' } : o.test ? {} : undefined, __UAT: { on: !!o.uat } }, AUDIT: { on: !o.harness }, spIsVendor: () => !!o.vendor,
    auth: { currentUser: { getIdToken: o.token || (async () => 'tok') } }, auditId: () => 'mj2k4x9a_q7w3zt',esc: s => String(s),
    fetch: async (url, init) => {
      const body = JSON.parse(init.body); sent.push({ url, body });
      const a = await o.answer(url, body, sent.length);
      return { status: a.status || 200, json: async () => { if (a.text) throw new Error('not JSON'); return a; } };
    },
  };
  vm.createContext(ctx);
  vm.runInContext(CODE + '\n;this.T = { srvOn, srvBase, srvTry, srvRead, srvLog, srvSaveDiffs, SRV_SAVES, SRV_READS };', ctx);
  return { T: ctx.T, store, sent, flag: ctx.window.__TEST_ERP, last: () => ctx.T.srvLog().slice(-1)[0] || {} };
}
const wait = ms => new Promise(r => setTimeout(r, ms));
const list = o => Object.keys(o).map(p => ({ p, v: o[p] }));

(async () => {
  console.log('== who is asked ==');
  { const on = o => page(o).T.srvOn('due-receive');
    const names = Object.keys(page().T.SRV_SAVES).concat(Object.keys(page().T.SRV_READS));
    [['live ERP (it carries the test flag too, with mode live)', { live: true }], ['a page with no flag', {}]].forEach(([what, o]) => {
      ok(what + ': every connection is off', names.length > 60 && !names.some(n => page(o).T.srvOn(n)));
      ok(what + ': nothing kept in a browser switches one on', !names.some(n => page(Object.assign({ store: { ['srv:' + n]: 'compare', erpBackend: 'https://erp.ridhiblockprint.info' } }, o)).T.srvOn(n))); });
    ok('teeth: the bare flag would have called the live ERP a test page', !!page({ live: true }).flag && page({ test: true }).T.srvOn('due-receive'));
    ok('one connection switched off does not switch off another', page({ test: true, store: { 'srv:due-receive': 'off' } }).T.srvOn('freeze-payout'));
    ok('the old key that switched on every save at once switches on nothing', !on({ store: { erpBackend: 'http://127.0.0.1:8080' } }));
    ok('there is no "save through the server" value', !on({ store: { 'srv:due-receive': '1' } }) && !on({ store: { 'srv:due-receive': 'on' } }));
    ok('Test page: on, and can be switched off', on({ test: true }) && !on({ test: true, store: { 'srv:due-receive': 'off' } }));
    ok('never a vendor, UAT mode or a harness', !on({ test: true, vendor: true }) && !on({ test: true, uat: true }) && !on({ test: true, harness: true }));
    ok('a name nobody listed is never asked', !page({ test: true, store: { 'srv:save': 'compare' } }).T.srvOn('save') && !page({ test: true }).T.srvOn('constructor'));
    ok('nothing about creators is connected', !Object.keys(page().T.SRV_SAVES).concat(Object.keys(page().T.SRV_READS)).some(n => /creator/.test(n))); }
  { const base = s => page(s).T.srvBase();
    const T = 'https://erp.ridhiblockprint.info/test-backend';
    [['live', { live: true }], ['preview', { preview: true }], ['test', { test: true }], ['no flag', {}]].forEach(([what, o]) =>
      ok('never the live server, whatever this browser kept: ' + what, [undefined, 'https://erp.ridhiblockprint.info', 'https://erp.ridhiblockprint.info/', 'https://erp.ridhiblockprint.info/backend', 'https://erp.ridhiblockprint.info/backend/']
        .every(u => base(Object.assign({ store: u ? { erpBackend: u } : {} }, o)) === T)));
    ok('an address that is not ours is ignored (a sign-in is sent there)', base({ test: true, store: { erpBackend: 'https://example.test' } }) === T);
    ok('this PC may be picked', base({ store: { erpBackend: 'http://127.0.0.1:8080/' } }) === 'http://127.0.0.1:8080'); }

  { const p = page({ live: true, store: { 'srv:due-receive': 'compare', 'srv:ppc': 'compare' }, answer: async () => ({ ok: true, total: 0, rows: [], dryRun: true, changes: [] }) });
    await p.T.srvTry('due-receive', () => ({}), () => ({ 'pt_x/1/qty': 5 }));
    p.T.srvRead('ppc', { key: [1], body: {}, rows: () => [], keyOf: r => r.id, serverKeyOf: r => r.id, fields: ['id'] }); await wait(60);
    ok('live ERP: nothing is sent, not for a save and not for a screen', p.sent.length === 0); }

  console.log('== a save is tried first, and always goes on ==');
  const save = { 'pt_x/1/qty': 5 };
  const tryIt = async o => { const p = page(Object.assign({ test: true }, o)); const t0 = Date.now(); await p.T.srvTry('due-receive', () => ({ no: 'A' }), () => save); p.ms = Date.now() - t0; return p; };
  { const p = await tryIt({ answer: async () => ({ ok: true, dryRun: true, changes: [{ k: 'patch', p: 'pt_x/1/qty', v: 5 }] }) });
    ok('it goes to the trial address only, with the sign-in and a request id', p.sent.length === 1 && /\/erp\/dry\/due-receive$/.test(p.sent[0].url) && p.sent[0].body.idToken === 'tok' && p.sent[0].body.requestId.length >= 8);
    ok('the same writes: "same"', p.last().kind === 'same', JSON.stringify(p.last()));
    ok('the sign-in is not kept in the log', !/tok/.test(p.store.srvLog)); }
  { const p = await tryIt({ answer: async () => ({ ok: true, dryRun: true, changes: [{ k: 'patch', p: 'pt_x/1/qty', v: 6 }] }) });
    ok('another figure: "differs", with both', p.last().kind === 'differs' && /page 5 \/ server 6/.test(p.last().first[0])); }
  { const p = await tryIt({ answer: async () => ({ ok: false, code: 'refused', error: 'Only 3 are left.' }) });
    ok('the server refuses what the page saves: that is a difference', p.last().kind === 'differs' && /Only 3 are left/.test(p.last().text)); }
  { const p = await tryIt({ answer: async () => ({ ok: true, dryRun: true, changes: [{ k: 'put', p: 'pt_x/1', v: { qty: 5, other: 1 } }] }) });
    ok('a part that could not be judged is not counted as the same', p.last().kind === 'unsure', JSON.stringify(p.last())); }
  { const p = page({ test: true, answer: async () => ({ ok: true, dryRun: true, changes: [{ k: 'patch', p: 'pt_f/1/amt', v: 98765 }] }) });
    await p.T.srvTry('freeze-payout', () => ({}), () => ({ 'pt_f/1/amt': 45678 }));
    ok('pay: the field is named, the figures are not kept', p.last().kind === 'differs' && /pt_f\/1\/amt/.test(p.last().first[0]) && !/98765|45678/.test(p.store.srvLog), p.store.srvLog); }
  { const p = page({ test: true, answer: async () => ({ ok: false, code: 'refused', error: 'The amount 45,678.50 is not 45,000.' }) });
    await p.T.srvTry('freeze-payout', () => ({}), () => ({ 'pt_f/1/amt': 45678 }));
    ok('pay: a refusal is a difference, and its figures are not kept either', p.last().kind === 'differs' && /amount # is not #/.test(p.last().text) && !/45/.test(JSON.stringify([p.last().text, p.last().first])), p.store.srvLog); }
  for (const [what, o] of [['the server broke', { answer: async () => ({ ok: false, error: 'Server error.' }) }], ['a figure the server was not given', { answer: async () => ({ ok: false, code: 'refused', error: 'the pieces per pack are not known here' }) }], ['no such address', { answer: async () => ({ status: 404, ok: false, error: 'Not found.' }) }], ['a web page, not data', { answer: async () => ({ status: 502, text: true }) }],
    ['no connection', { answer: async () => { throw new Error('Failed to fetch'); } }], ['never answers', { answer: () => new Promise(() => {}) }], ['the sign-in never answers', { token: () => new Promise(() => {}), answer: async () => ({}) }],
    ['busy', { answer: async () => ({ ok: false, code: 'busy', error: 'Too many trials are running.' }) }], ['an answer that is not a trial', { answer: async () => ({ ok: true, no: 'RFD-1' }) }]]) {
    const p = await tryIt(o);
    ok(`${what}: noted as not compared, the save goes on`, p.last().kind === 'none' && p.ms < 1000, JSON.stringify(p.last()) + ' ' + p.ms);
  }
  { const p = page({ test: true }); let threw = false; try { await p.T.srvTry('due-receive', () => { throw new Error('x'); }, () => save); } catch (e) { threw = true; }
    ok('a mistake in the hook itself never reaches the save', !threw && p.last().kind === 'none'); }
  { const p = page({ test: true, answer: async () => { throw new Error('down'); } });
    for (let i = 0; i < 6; i++) await p.T.srvTry('due-receive', () => ({}), () => save);
    ok('a server that is down is left alone after three tries, so saves are not slowed', p.sent.length === 3); }
  { const p = page({}); await p.T.srvTry('due-receive', () => ({}), () => save); ok('live ERP: nothing is sent, nothing is kept', !p.sent.length && !p.store.srvLog); }

  console.log('== what counts as a difference in a save ==');
  { const T = page().T, d = (a, b, o) => T.srvSaveDiffs(list(a), list(b), o);
    ok('a record written whole = the same record field by field', !d({ 'pt_x/1': { a: 1, b: { c: 2 } } }, { 'pt_x/1/a': 1, 'pt_x/1/b/c': 2 }).diffs.length);
    ok('who and when are not compared', !d({ 'pt_x/1': { a: 1, by: 'p', at: 1 } }, { 'pt_x/1': { a: 1, by: 'q', at: 2, requestKey: 'k' } }).diffs.length);
    ok('empty, null and missing are the same', !d({ 'pt_x/1': { a: 1, n: '', m: null } }, { 'pt_x/1': { a: 1 } }).diffs.length);
    ok('a field only one side writes', /only the page writes 2/.test(d({ 'pt_x/1': { a: 1, b: 2 } }, { 'pt_x/1': { a: 1 } }).diffs[0]) && /only the server writes 2/.test(d({ 'pt_x/1/a': 1 }, { 'pt_x/1/a': 1, 'pt_y/1/b': 2 }).diffs[0]));
    ok('a record only one side removes', d({ 'pt_x/1': null }, {}).diffs.length === 1 && !d({ 'pt_x/1': null }, { 'pt_x/1': null }).diffs.length);
    ok('text and number are not the same', d({ 'pt_x/1/a': '5' }, { 'pt_x/1/a': 5 }).diffs.length === 1);
    const r = d({ 'pt_x/1/a': 2 }, { 'pt_x/1': { a: 2, b: 7 } });
    ok('whole beside single fields, record not known: counted, not called a difference', !r.diffs.length && r.unsure > 0);
    const before = { before: () => ({ a: 1, b: 7, hist: 'x' }) };
    const w = d({ 'pt_x/1/a': 2 }, { 'pt_x/1': { a: 2, b: 7 } }, before);
    ok('record known: a repeated field is fine, a field the whole write WIPES OUT is found', w.diffs.length === 1 && /pt_x\/1\/hist: the server drops "x"/.test(w.diffs[0]), JSON.stringify(w));
    ok('record known: a field the whole write changes is found', d({ 'pt_x/1/a': 2 }, { 'pt_x/1': { a: 2, b: 8, hist: 'x' } }, before).diffs.length === 1);
    const ids = { ids: /pt_log\/[^/]+/ };
    ok('new records with ids made on the spot: compared by content', !d({ 'pt_log/p1': { q: 1 }, 'pt_log/p2': { q: 2 } }, { 'pt_log/s9': { q: 2 }, 'pt_log/s8': { q: 1 } }, ids).diffs.length && d({ 'pt_log/p1': { q: 1 } }, { 'pt_log/s9': { q: 3 } }, ids).diffs.length === 1);
    ok('one new record on each side: the field that differs is named, inside its lists too', /#\/lines\/0\/for: page "A" \/ server "B"/.test(d({ 'pt_log/p1': { lines: [{ for: 'A', q: 1 }] } }, { 'pt_log/s1': { lines: [{ for: 'B', q: 1 }] } }, ids).diffs[0]));
    { const wide = { 'pt_x/1/r/a': { q: 1, n: 'x' } }, whole = v => ({ 'pt_x/1': { r: { a: v } } });
      ok('a new part beside a whole write (before gives null): judged, the same', JSON.stringify(d(wide, whole({ q: 1, n: 'x' }), { before: p => (p === 'pt_x/1' ? { r: {} } : null) })) === '{"diffs":[],"unsure":0}');
      ok('…and what only one side puts in it is found', d(wide, whole({ q: 1 }), { before: p => (p === 'pt_x/1' ? { r: {} } : null) }).diffs.length === 1); }
    ok('a field a whole write blanks is found', /pt_x\/1\/note: the server drops "urgent"/.test(d({ 'pt_x/1/a': 2 }, { 'pt_x/1': { a: 2, note: '' } }, { before: () => ({ a: 1, note: 'urgent' }) }).diffs[0]));
    ok("'/name' is left out on the record, not in its lists", d({ 'pt_x/1': { no: 1, lines: [{ no: 1 }] } }, { 'pt_x/1': { no: 2, lines: [{ no: 1 }] } }, { ignore: ['/no'] }).diffs.length === 0 && d({ 'pt_x/1': { no: 1, lines: [{ no: 1 }] } }, { 'pt_x/1': { no: 2, lines: [{ no: 2 }] } }, { ignore: ['/no'] }).diffs.length === 1);
    { const big = n => Object.fromEntries(Array.from({ length: 1500 }, (_, i) => ['pt_ob/r' + i, Object.fromEntries(Array.from({ length: 25 }, (_, j) => ['f' + j, i + j + n]))])), t = Date.now();
      ok('a save of 1,500 records is compared in well under a second', !d(big(0), big(0)).diffs.length && Date.now() - t < 1500, (Date.now() - t) + ' ms'); }
    ok('the change notes each side keeps for itself are not compared', !d({ 'pt_x/1/a': 1, 'pt_sync/pt_x/1': 5 }, { 'pt_x/1/a': 1 }).diffs.length); }

  console.log('== a screen\'s rows ==');
  { const rows = [{ id: 'A', n: 1, s: '' }, { id: 'B', n: 2, s: 'x' }];
    const ask = (p, key, mine) => p.T.srvRead('ppc', { key, body: { q: '' }, rows: () => mine || rows, keyOf: r => r.id, serverKeyOf: r => r.gk, fields: ['n', ['state', r => r.s, r => r.st]] });
    const srv = [{ gk: 'B', n: 2, st: 'x' }, { gk: 'A', n: 1, st: null }];
    let p = page({ test: true, answer: async () => ({ ok: true, total: 2, rows: srv }) });
    ask(p, 1); await wait(110);
    ok('the same rows in another order: same', p.last().kind === 'same', JSON.stringify(p.last()));
    ask(p, 1); await wait(110); ok('drawn again with nothing new: not asked again', p.sent.length === 1);
    ask(p, 2); await wait(110); ok('after a Refresh (another key): asked again', p.sent.length === 2);
    p = page({ test: true, answer: async () => ({ ok: true, total: 3, rows: [{ gk: 'A', n: 9 }, { gk: 'C', n: 1 }, { gk: 'B', n: 2, st: 'x' }] }) });
    ask(p, 1); await wait(110);
    ok('a wrong figure, a row too many and the count are all found', p.last().kind === 'differs' && p.last().n === 3, JSON.stringify(p.last()));
    { let n = 0; const q = page({ test: true, answer: async () => ({ ok: true, total: 2, rows: ++n === 1 ? [{ gk: 'A', n: 0 }, { gk: 'B', n: 2, st: 'x' }] : srv }) });
      ask(q, 1); await wait(110); ok('the server only had an older copy: a second look, then "same"', q.sent.length === 2 && q.last().kind === 'same', JSON.stringify(q.last())); }
    { const old = [{ gk: 'A', n: 0 }, { gk: 'B', n: 2, st: 'x' }], q = page({ test: true, answer: async () => { await wait(15); return { ok: true, total: 2, rows: old }; } });
      ask(q, 1); await wait(3); ask(q, 2); await wait(130);
      ok('the screen moved on while it was asked: the older question is not judged a second time', q.sent.length === 1 && q.last().kind === 'none' && /screen changed/.test(q.last().text), JSON.stringify([q.sent.length, q.last()]));
      ask(q, 2); await wait(150); ok('…and the next draw asks its own question', q.sent.length > 1 && q.last().kind === 'differs', JSON.stringify([q.sent.length, q.last()])); }
    const many = Array.from({ length: 700 }, (_, i) => ({ id: 'K' + i, n: i }));
    p = page({ test: true, answer: async (u, b) => ({ ok: true, total: 700, rows: many.slice(b.offset, b.offset + b.limit).map(r => ({ gk: r.id, n: r.n })) }) });
    ask(p, 1, many); await wait(110);
    ok('a long list is read page by page to its end', p.sent.length === 2 && p.last().kind === 'same', JSON.stringify(p.last()));
    const moving = [{ id: 'A', n: 1 }];
    p = page({ test: true, answer: async () => { moving[0].n = 5; return { ok: true, total: 1, rows: [{ gk: 'A', n: 1 }] }; } });
    ask(p, 1, moving); await wait(110);
    ok('the page\'s rows are taken when the question is asked, not when the answer lands', p.last().kind === 'same');
    p = page({ test: true, answer: async () => ({ ok: true, total: 1, rows: null }) });
    ask(p, 1); await wait(110); ok('a broken answer is "not compared" and the next question is still asked', p.last().kind === 'none'); ask(p, 2); await wait(110); ok('…asked', p.sent.length === 2); }

  console.log('== the Test page\'s guard ==');
  { const src = fs.readFileSync(BUILD, 'utf8').replace(/\r\n/g, '\n');
    const a = src.indexOf('  var BACKEND_GET_WRITES'), a2 = src.indexOf('\n', a), b = src.indexOf('  var R1_HOST'), c = src.indexOf('  var SB_READ_RE');
    ok('the guard has its rule for the server', a > 0 && b > a && c > b);
    const g = new Function('location', new Function('return `' + src.slice(a, a2) + '\n' + src.slice(b, c) + '`')() + '\nreturn r1Write;')({ href: 'https://ravikumar7357.github.io/ridhi-apps/replenish/', origin: 'https://ravikumar7357.github.io' });
    const H = 'https://erp.ridhiblockprint.info';
    const stopped = [[H + '/erp/save', 'POST'], [H + '/test-backend/erp/save', 'POST'], [H + '/backend/erp/action/qc-pass', 'POST'], ['http://127.0.0.1:8080/erp/action/due-receive', 'POST'],
      ['https://another-name.example/erp/action/due-receive', 'POST'], ['https://another-name.example/x/erp/save/', 'POST'], [H + '/save', 'POST'], [H + '/api', 'POST'], [H + '/', 'POST'], [H + '/erp/read', 'PUT'], [H + '/erp/dry/x', 'DELETE'],
      [H + '/erp/read/../save', 'POST'], [H + '/erp/%73ave', 'POST'], [H + '/erp/dry/x/../../action/qc-pass', 'POST'], [H + '/api?notify=1', 'GET'],
      [H + '/erp/read', 'POST'], [H + '/erp/read/ppc', 'POST'], [H + '/backend/erp/read/ppc', 'POST'], [H + '/erp/dry/due-receive', 'POST'], [H + '/test-backend/../erp/read/ppc', 'POST'], [H + '/test-backend/..%2ferp/read/ppc', 'POST'],
      [H + '/test-backend/erp/..%2f..%2fbackend/erp/read/ppc', 'POST'], ['https://erp.ridhiblockprint.info./erp/read/ppc', 'POST'], ['https://203.0.113.7/erp/read/ppc', 'POST'], ['https://203.0.113.7/test-backend/erp/dry/due-receive', 'POST']];
    stopped.forEach(([u, m]) => ok(`stopped: ${m} ${u}`, g(u, m) === true));
    [[H + '/test-backend/erp/read', 'POST'], [H + '/test-backend/erp/read/ppc', 'POST'], [H + '/test-backend/erp/dry/due-receive', 'POST'], [H + '/test-backend/erp/action/report-reads', 'POST'], ['http://127.0.0.1:8080/erp/read/ppc', 'POST'], [H + '/health', 'GET'],
      ['https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword', 'POST'], ['https://firestore.googleapis.com/x', 'POST'], ['data.json', 'GET']].forEach(([u, m]) => ok(`goes through: ${m} ${u}`, g(u, m) === false));
    ok('the fetch wrapper asks it before anything is sent', src.indexOf('else if (r1Write(url, method)) { write = true;') > src.indexOf('window.fetch = function')); }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
