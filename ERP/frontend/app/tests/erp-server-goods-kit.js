/* What erp-server-goods-test.js and erp-server-goods-reports-test.js share: the page's functions are cut out of their files, run on a
 * made-up database, and the R-one server's own actions are run for real on a copy of it by the server's own trial code (dry-run.ts).
 * The same way of working as erp-server-people-test.js. Not a test by itself. */
process.env.TZ = 'Asia/Kolkata';
const fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process');
const { pathToFileURL } = require('url');
const APP = path.join(__dirname, '..', 'src', 'app'), ERP = path.join(__dirname, '..', '..', '..', '..', 'R-one', 'backend', 'src', 'erp');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' - ' + extra : '')); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const copy = v => (v === undefined || v === null ? null : JSON.parse(JSON.stringify(v)));
const tick = ms => new Promise(r => setTimeout(r, ms || 5));
const finish = () => { console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };

/* ---- the page's own code ---- */
const src = f => fs.readFileSync(path.join(APP, f), 'utf8').replace(/\r\n/g, '\n');
const cut = (f, from, to) => { const t = src(f), a = t.indexOf(from), b = t.indexOf(to, a + 1); if (a < 0 || b < 0) throw new Error(`not found in ${f}: ${from}`); return t.slice(a, b) + '\n'; };
const line = (f, start) => cut(f, start, '\n');
const fn = (f, name) => { const t = src(f), i = t.search(new RegExp('^(async )?function ' + name + '\\(', 'm')); if (i < 0) throw new Error(`${name} not found in ${f}`); return t.slice(i, t.indexOf('\n}', i) + 2) + '\n'; };

/* ---- a made-up database, for the page and for the server's action ---- */
const parts = p => String(p).split('/').filter(Boolean);
const at = (db, p) => parts(p).reduce((v, k) => (v == null ? undefined : v[k]), db);
const put = (db, p, v) => { const seg = parts(p), last = seg.pop(); let n = db; seg.forEach(k => { if (n[k] == null) n[k] = {}; n = n[k]; }); if (v === null || v === undefined) delete n[last]; else n[last] = copy(v); };
const canon = v => JSON.stringify(v === undefined ? null : v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(q => [q, x[q]])) : x));
/** The rows of a node as the page holds them: each with its key. */
const listed = node => Object.keys(node || {}).map(k => Object.assign({ _key: k }, node[k]));

const NOW = Date.UTC(2026, 11, 22, 5, 30), ME = 'lead@example.test';     // 22 Dec 2026, 11:00 in India
class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } }

/** The server's own code: { DryRun, name: { run, check } }. null when this Node cannot read .ts files at all (then only the page is
 *  checked). A Node that reads them only when asked is started once more, asked. */
async function loadServer(file, actions) {
  try {
    const files = {}, out = { DryRun: (await import(pathToFileURL(path.join(ERP, 'dry-run.ts')).href)).DryRun };
    for (const [name, [f, run, check]] of Object.entries(actions)) {
      const m = files[f] || (files[f] = await import(pathToFileURL(path.join(ERP, f + '.ts')).href));
      if (typeof m[run] !== 'function' || typeof m[check] !== 'function') throw new Error(`${f}.ts does not have ${run} / ${check}`);
      out[name] = { run: m[run], check: m[check] };
    }
    return out;
  } catch (e) {
    const [major, minor] = process.versions.node.split('.').map(Number), reads = major > 22 || (major === 22 && minor >= 6);
    if (reads && !process.env.ERP_TS_ASKED) {
      const r = cp.spawnSync(process.execPath, ['--experimental-strip-types', file], { stdio: 'inherit', env: Object.assign({}, process.env, { ERP_TS_ASKED: '1' }) });
      process.exit(r.status === null ? 1 : r.status);
    }
    if (reads) ok('the server\'s code can be loaded', false, e.message);
    else console.log(`  NOT CHECKED: this Node (${process.version}) cannot read the server's .ts files; only the page is checked.`);
    return null;
  }
}
/** The action run for real on a copy of the made-up database, by the server's own trial code. deps(db): more than tx, perms, now. */
async function trial(server, name, body, db, o) {
  const tx = async work => {
    const d = copy(db);
    return work({ query: async (text, a) => {
      if (/core\.rt_get/.test(text)) {
        const v = at(d, a[0]);
        return [{ v: copy(a[1] ? Object.fromEntries(Object.entries(v || {}).filter(([, r]) => r && String(r[a[1]]) === String(JSON.parse(a[2])))) : v) }];
      }
      if (/core\.rt_(cas|save)/.test(text)) throw new Error('a trial sent a save to the database');
      if (/pg_advisory_xact_lock|set_config\('statement_timeout'/.test(text)) return [{}];
      throw new Error('the made-up database does not know: ' + text);
    } });
  };
  const dry = new server.DryRun(tx), deps = Object.assign({ tx: dry.tx, perms: async () => o.perms || { admin: true }, now: () => NOW }, o.deps ? o.deps(copy(db), name) : {});
  try { const answer = await server[name].run((o.ME || {}).email || ME, body, deps); return { ok: true, dryRun: true, answer, changes: dry.changes }; }
  catch (e) { return { ok: false, code: 'refused', error: e.message }; }
}

/** One page. o: { code (what to run), server (loadServer's), mode: 'real' | 'down' | 'silent' | 'refuses' | 'other' | a function, on (the
 *  check), db, given(S) → more names for the page, start(S), boxes, says: the boxes whose words are compared, ME, failWrite, wait } */
function page(o) {
  const db = copy(o.db) || {}, boxes = {}, events = [], store = {}, S = { db, events, dlg: null, sent: [] }, nothing = () => {};
  const box = id => boxes[id] || (boxes[id] = { value: '', textContent: '', innerHTML: '', className: '', disabled: false, dataset: {}, on: {}, addEventListener(k, f) { this.on[k] = f; }, classList: { toggle: nothing, add: nothing, remove: nothing } });
  const write = (w, p, v) => { if (o.failWrite) throw new Error('offline'); events.push({ w, p, v: copy(v) }); };
  const ctx = {
    console: { warn: nothing, info: nothing, log: nothing }, Date: Clock, Math: Object.assign(Object.create(Math), { random: () => 0.123456789 }), AbortController, clearTimeout,
    setTimeout: (f, ms) => setTimeout(f, Math.min(ms, o.wait || 40)),        // the server's time limit passes at once
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    window: { __TEST_ERP: o.on ? {} : undefined }, AUDIT: { on: true }, auditId: () => 'mj2k4x9a_q7w3zt', auth: { currentUser: { getIdToken: async () => 'tok' } },
    fetch: async (url, init) => {
      const name = url.split('/').pop(), body = JSON.parse(init.body);
      events.push({ w: 'ask', name }); S.sent.push({ url, name, body });
      let a;
      if (typeof o.mode === 'function') a = await o.mode(name, body, db);
      else if (o.mode === 'down') throw new Error('Failed to fetch');
      else if (o.mode === 'silent') a = await new Promise(() => {});
      else if (o.mode === 'refuses') a = { ok: false, code: 'refused', error: 'No.' };
      else if (o.mode === 'other' || !o.server) a = { ok: true, dryRun: true, changes: [{ k: 'put', p: 'pt_other/1', v: { a: 1 } }] };
      else a = await trial(o.server, name, body, db, o);
      return { status: 200, json: async () => copy(a) };
    },
    $: box, esc: String, confirm: () => true, ME: Object.assign({ email: ME, admin: true }, o.ME),
    ptGet: async p => { events.push({ w: 'get', p }); return copy(at(db, p)); }, ptGetFresh: async p => { events.push({ w: 'get', p }); return copy(at(db, p)); },
    ptPut: async (p, v) => { write('put', p, v); put(db, p, v); },
    ptPatch: async m => { write('patch', '', m); Object.keys(m).forEach(p => put(db, p, m[p])); },
    ptDelete: async p => { write('delete', p, null); put(db, p, null); },
    ptCas: async (p, expect, next) => { if (canon(copy(at(db, p))) !== canon(expect)) return 'changed'; write('cas', p, next); put(db, p, next); return ''; },
    ptOpenDialog: c => { S.dlg = c; }, ptNeed: async () => {}, PTG_ALL: ['ob', 'mdb', 'press'], ptCanEdit: () => true, PT_NO_EDIT: 'no right', spIsVendor: () => false,
  };
  Object.assign(ctx, o.given ? o.given(db) : {});
  vm.createContext(ctx);
  vm.runInContext(o.code, ctx);
  Object.assign(S, { ctx, T: ctx.T, box, log: () => ctx.T.srvLog(), writes: () => events.filter(e => !['ask', 'get'].includes(e.w)), said: () => (o.says || []).map(id => box(id).textContent) });
  if (o.start) o.start(S);
  Object.entries(o.boxes || {}).forEach(([k, v]) => { box(k).value = v; });
  return S;
}

/** Every save of the list [what, name, page, the person's act, how many writes it is], with the check off and on and the server in every
 *  mood: the page must do and say the same, and the server's own code must agree with it. */
async function runSaves(server, saves, shape) {
  for (const [what, name, o, act, writes] of saves) {
    console.log(`== ${name}: ${what} ==`);
    const run = async more => {
      const S = page(Object.assign({ server }, o, more)); let ret;
      try { ret = await act(S); } catch (e) { ret = 'threw: ' + String(e.stack).split('\n').slice(0, 3).join(' '); }
      S.end = { ret: ret === undefined ? null : ret, said: S.said(), db: S.db, steps: S.events.filter(e => e.w !== 'ask') }; return S;
    };
    const off = await run({ mode: 'other' });
    ok('off: the page saves, nothing is asked, nothing is logged', off.writes().length === (writes || 1) && !off.sent.length && !off.log().length && !/^threw/.test(String(off.end.ret)), JSON.stringify([off.end.ret, off.end.said, off.writes().length, off.sent.length]));

    const on = await run({ on: true, mode: 'real' });
    ok('on: the same reads, writes, words and answer', same(on.end, off.end), JSON.stringify([on.end.ret, on.end.said, on.end.steps]) + ' / ' + JSON.stringify([off.end.ret, off.end.said, off.end.steps]));
    const asks = on.events.map((e, i) => (e.w === 'ask' ? i : -1)).filter(i => i >= 0), first = on.events.findIndex(e => !['ask', 'get'].includes(e.w));
    ok('asked once, by its own name, at the trial address, before the write', asks.length === 1 && on.sent[0].name === name && on.sent[0].url.endsWith('/erp/dry/' + name) && asks[0] < first, JSON.stringify(on.events.map(e => e.w + ' ' + (e.name || e.p))));
    const body = (on.sent[0] || {}).body || {};
    if (shape && shape[name]) ok('the question has the shape the action asks for', !!shape[name](body), JSON.stringify(body));
    if (server) {
      ok('it passes the action\'s own check', server[name].check(body) === '', server[name].check(body) + ' ' + JSON.stringify(body));
      const l = on.log().slice(-1)[0] || {};
      ok('the action, run for real, writes the same', l.kind === 'same', JSON.stringify(l));
    }
    for (const mode of ['down', 'silent', 'refuses', 'other']) {
      const S = await run({ on: true, mode }), l = S.log().slice(-1)[0] || {};
      ok(`the server ${{ down: 'is down', silent: 'never answers', refuses: 'says no', other: 'would write something else' }[mode]}: the page saves the same`,
        same(S.end, off.end) && l.kind === (mode === 'down' || mode === 'silent' ? 'none' : 'differs'), JSON.stringify([S.end.ret, l]));
    }
  }
}
/** A server that answers only when the test says so. */
function gate() { let open; const wait = new Promise(r => { open = r; }); return { open, mode: async () => { await wait; return { ok: true, dryRun: true, changes: [] }; } }; }
/** A page whose server is waited for until S.open() is called. */
const slow = o => { const g = gate(), S = page(Object.assign({}, o, { on: true, mode: g.mode, wait: 5000 })); S.open = g.open; return S; };

module.exports = { ok, same, copy, tick, finish, src, cut, line, fn, at, put, canon, listed, NOW, ME, Clock, loadServer, trial, page, runSaves, slow, vm };
