/* Today's US dollar → rupee rate (src/app/core/usd-rate.js) with a pretend Frankfurter. Asked for by Ravi on 12 Dec 2026.
 *   node tests/usd-rate-test.js */
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'core', 'usd-rate.js'), 'utf8');

let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };

// Load the file with a console that keeps its warnings.
function load() {
  const warnings = [];
  const quietConsole = { warn: (...parts) => warnings.push(parts.join(' ')) };
  const api = new Function('console', SRC + '\n;return { fetchUsdRate, USD_RATE_URL };')(quietConsole);
  return Object.assign(api, { warnings });
}
// A pretend Frankfurter: gives the answers in turn (an Error is thrown, like a dropped line) and counts the asks.
function frankfurter(answers) {
  const asks = [];
  const fetchFn = async (url, opts) => {
    asks.push({ url, opts });
    const answer = answers[asks.length - 1];
    if (answer instanceof Error) throw answer;
    return { ok: answer.status === 200, status: answer.status, json: async () => answer.body };
  };
  return { fetchFn, asks };
}
const today = { status: 200, body: { amount: 1, base: 'USD', date: '2026-12-11', rates: { INR: 92.42 } } };

(async () => {
  console.log('== a good answer ==');
  const U = load();
  const good = frankfurter([today]);
  const rate = await U.fetchUsdRate(good.fetchFn, 0);
  ok('gives the rupee rate and the day it was published', rate.inr === 92.42 && rate.date === '2026-12-11', JSON.stringify(rate));
  ok('asks once', good.asks.length === 1);
  ok('asks for US dollars in rupees only', /base=USD/.test(good.asks[0].url) && /symbols=INR/.test(good.asks[0].url));
  ok('with a time limit on the ask', good.asks[0].opts && good.asks[0].opts.signal instanceof AbortSignal);

  console.log('== a failed first ask ==');
  const retried = frankfurter([new Error('network down'), today]);
  const second = await load().fetchUsdRate(retried.fetchFn, 0);
  ok('is tried once more and then works', second && second.inr === 92.42 && retried.asks.length === 2);

  console.log('== Frankfurter cannot be reached ==');
  const D = load();
  const down = frankfurter([{ status: 500, body: {} }, { status: 503, body: {} }, today]);
  const none = await D.fetchUsdRate(down.fetchFn, 0);
  ok('gives null (the screen uses the Settings rate)', none === null);
  ok('asks no more than twice', down.asks.length === 2, down.asks.length);
  ok('leaves a console line saying the Settings rate is used', D.warnings.some(w => /Settings rate is used/.test(w)), D.warnings);

  console.log('== a broken answer ==');
  const junk = await load().fetchUsdRate(frankfurter([{ status: 200, body: { rates: {} } }, { status: 200, body: { rates: { INR: 0.0108 } } }]).fetchFn, 0);
  ok('no INR, or rupees-per-dollar upside down, is not used', junk === null);
  const thrown = await load().fetchUsdRate(async () => { throw new TypeError('Failed to fetch'); }, 0);
  ok('never throws', thrown === null);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
