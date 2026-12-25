/* ONE WRITER of the Replenish snapshot: Apps Script's step (Sellora/backend/ReplSnap.gs) stops while owner:fba-inventory says 'backend',
 * and starts again when the go-back switch (old_way) is on.
 * The .gs code runs as written; only the network, the Script properties and the build / write functions are stand-ins. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { controlsFrom } from '../src/lib/controls.ts';

const src = readFileSync(join(import.meta.dirname, '..', '..', '..', 'Sellora', 'backend', 'ReplSnap.gs'), 'utf8').replace(/\r\n/g, '\n');
const from = src.indexOf('/** Step `repl`'), to = src.indexOf('/** Editor helper: build one brand');
assert.ok(from > 0 && to > from, 'the step and its guard are in ReplSnap.gs');
const code = src.slice(from, to);

type Answer = { code?: number; body?: string; fail?: boolean };
const OWNER = 'owner:fba-inventory';
const rows = (owner: unknown, back?: unknown) => [{ key: OWNER, value: owner }, ...(back === undefined ? [] : [{ key: 'old_way', value: back }])];
const is = (owner: unknown, back?: unknown): Answer => ({ body: JSON.stringify(rows(owner, back)) });

function run(answers: Answer[], o: { key?: string | null; last?: string; storeFails?: boolean } = {}) {
  const props: Record<string, string> = {}, calls: { url: string; opt: any }[] = [], did: string[] = [];
  if (o.key !== null) props.SUPABASE_SERVICE_KEY = o.key ?? 'test-key';
  if (o.last) props.RS_OWNER_LAST = o.last;
  const ctx: any = vm.createContext({
    INV_STEPS: {}, INV_STEP_LABEL: {}, SBM: { url: 'https://erp.example' }, Logger: { log() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => props[k] ?? null,
      setProperty: (k: string, v: string) => { if (o.storeFails) throw new Error('quota'); props[k] = v; } }) },
    UrlFetchApp: { fetch(url: string, opt: any) {
      const a = answers[calls.length]; calls.push({ url, opt });
      if (!a || a.fail) throw new Error('no network');
      return { getResponseCode: () => a.code ?? 200, getContentText: () => a.body ?? '' };
    } },
    replSnapRows_: () => { did.push('build'); return { rows: [1, 2], histDiag: {} }; },
    replSnapWrite_: () => { did.push('write'); return { full: 1, slim: 1, shop: 1 }; },
  });
  vm.runInContext(code, ctx);
  const res = vm.runInContext(`INV_STEPS.repl('SP', {}, 0)`, ctx);
  return { res, did: did.join(' '), calls, props };
}

test('apps-script owns it: built and written, as today', () => {
  const r = run([is('apps-script'), is('apps-script')]);
  assert.equal(r.did, 'build write');
  assert.equal(r.res.done, true);
  assert.match(r.res.msg, /^2 SKUs to the Replenish app/);
  assert.equal(decodeURIComponent(r.calls[0].url), 'https://erp.example/rest/v1/controls?select=key,value&key=in.("owner:fba-inventory","old_way")');
  assert.equal(r.calls[0].opt.method, 'get');
  assert.equal(r.calls[0].opt.headers['Accept-Profile'], 'backend');
});

test('the backend owns it: nothing is built or written, and the step ends well', () => {
  for (const a of [is('backend'), is('backend', false)]) {
    const r = run([a]);
    assert.equal(r.did, '');
    assert.equal(r.res.done, true);
    assert.equal(r.res.err, undefined);
    assert.match(r.res.msg, /^skipped/);
    assert.equal(r.props.RS_OWNER_LAST, 'backend');
  }
});

test('the go-back switch: Apps Script writes again although the owner still says backend', () => {
  const r = run([is('backend', true), is('backend', true)], { last: 'backend' });
  assert.equal(r.did, 'build write');
  assert.equal(r.props.RS_OWNER_LAST, 'apps-script');
});

test('exactly one of the two writes, however the switches stand (the backend\'s own reading beside this one)', () => {
  for (const owner of ['backend', 'apps-script']) for (const back of [undefined, false, true, 'true', 'false', 1, 0, null]) {
    const a = is(owner, back), gs = run([a, a]).did === 'build write', backend = controlsFrom(rows(owner, back)).owner('fba-inventory') === 'backend';
    assert.notEqual(gs, backend, JSON.stringify({ owner, back }));
  }
});

test('the switch is turned while the rows are being built: not written', () => {
  const r = run([is('apps-script'), is('backend')]);
  assert.equal(r.did, 'build');
  assert.match(r.res.msg, /^skipped/);
});

test('the switch cannot be read: the last answer counts, both ways', () => {
  const bad: Answer[] = [{ fail: true }, { code: 503, body: '' }, { body: 'not json' }, { body: '{}' }, is('somebody'), is(null)];
  for (const a of bad) {
    assert.equal(run([a, a]).did, 'build write', 'never read before: as today ' + JSON.stringify(a));
    assert.equal(run([a, a], { last: 'apps-script' }).did, 'build write');
    const b = run([a, a], { last: 'backend' });
    assert.equal(b.did, '', 'the backend had it: still not written ' + JSON.stringify(a));
    assert.equal(b.props.RS_OWNER_LAST, 'backend', 'a bad answer is never remembered');
  }
});

test('switched back: Apps Script writes again', () => {
  const r = run([is('apps-script'), is('apps-script')], { last: 'backend' });
  assert.equal(r.did, 'build write');
  assert.equal(r.props.RS_OWNER_LAST, 'apps-script');
});

test('no row = Apps Script; no key = no question asked, the last answer counts; a full property store does not stop the answer', () => {
  assert.equal(run([{ body: '[]' }, { body: '[]' }]).did, 'build write');
  const n = run([], { key: null });
  assert.equal(n.did, 'build write');
  assert.equal(n.calls.length, 0);
  assert.equal(run([], { key: null, last: 'backend' }).did, '');
  assert.equal(run([is('backend')], { storeFails: true }).did, '');
});
