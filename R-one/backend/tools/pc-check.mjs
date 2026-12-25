/* THE FREE CHECK ON THE OWNER'S PC (25 Dec). Steps for him: PC-CHECK.md.
 *
 *   node tools/pc-check.mjs                        start the server on this PC, for the Test page only. Ctrl+C stops it and prints the report.
 *   node tools/pc-check.mjs --first                THE FIRST RUN: only the six screens the published Test page compares, with room enough (memory not judged)
 *   node tools/pc-check.mjs --saves              the same, and saves can be tried too (never kept). Not for the first run: see below
 *   node tools/pc-check.mjs --page-log             add the Test page's own comparison log (same / different) to the last report. It is read from
 *                                                  the clipboard after Enter is pressed, and is not kept (--page-log=<file> reads a file instead)
 *
 * WHY NOT "npm run local": that hands the whole .env to the server. With TIMERS not set it would start every timer, and three inventory
 * jobs WRITE by default (lib/job-defaults.ts). Here the server gets only the few settings named below, and the safe ones are forced.
 * So a key that is not on the list (API key, Telegram, Amazon, Shopify, Meta) never reaches it.
 *
 * WHAT STILL TOUCHES THE LIVE DATABASE: reading (the lists in read-only transactions, as one more server would), a few small looks a minute
 * (does the link work, how does the go-back switch stand). Nothing of the factory's data is changed.
 * With --saves also a tried save: a transaction that is always undone (src/erp/dry-run.ts). Until then it holds its locks and the number counter, so
 * a real save that needs the same ones waits. Its 4 second limit is looked at only when the next statement is sent, and many saves take their lock first and
 * then wait for all lists to be read (job-work.ts -> job-work-page.ts ready() -> registers-cache.ts, limit 120 s). So it can be about 2 MINUTES when
 * the lists are not read yet. That is why saves are left out unless asked for.
 *
 * NOTHING PERSONAL IS KEPT: the server's log lines hold emails, so none is printed or written; only screen names and numbers are. */
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

export const BACKEND = fileURLToPath(new URL('..', import.meta.url));
export const PORT = 8080;                 // the Test page only knows 127.0.0.1:8080 (core/erp-server.js)
export const LIVE_MB = 384;               // the live container (droplet/test-server/README.md)
export const HEAP_MB = 197;               // what Node is thought to give itself in it: about half + 5 (tools/read-memory.mjs; not measured)
const PAGE_KEEPS = 200;                   // SRV_KEEP in core/erp-server.js

/** The only settings taken from the .env. */
export const TAKEN = ['SUPABASE_SERVICE_KEY', 'DATABASE_URL', 'SUPABASE_DB_URL', 'FIREBASE_PROJECT_ID', 'EMAIL_VERIFIED',
  'EMAIL_VERIFIED_ALLOW', 'ERP_REQUIRE_VERIFIED', 'ERP_ORIGINS', 'ERP_ACCESS', 'ERP_RULES', 'ALERTS_LINE_HOLD'];
/** Every screen the Test page compares (erp-server.js SRV_READS), so each one can be asked. */
export const READ_SWITCHES = ['ORDER_LINES', 'READ_FLOW', 'READ_PPC', 'READ_QUALITY_CONTROL', 'READ_SALES_ORDERS', 'READ_RESERVE', 'READ_PAYOUTS',
  'READ_ATTENDANCE', 'READ_PRODUCTION_ANALYSIS', 'READ_KARIGAR_ANALYSIS', 'READ_VENDOR_ORDERS', 'READ_VENDOR_ORDER_REQUESTS',
  'READ_VENDOR_DELIVERIES', 'READ_PRINTER_ALLOCATION', 'READ_RFD_COVER', 'READ_MASTERS_USAGE', 'READ_CLOTH_PER_PIECE', 'READ_ACC_DESK',
  'READ_CUTTING_ISSUE', 'READ_FBA_DISPATCH', 'READ_REPORTS_WEEKLY', 'READ_CUSTOMER_ORDERS', 'READ_FINISHED_GOODS', 'READ_STORE_SHELF',
  'READ_VENDOR_PAY'];
export const FORCED = Object.freeze({
  TIMERS: 'off', ERP_SAVES: 'off', ERP_DRY: 'off', ERP_ACTIONS_OPEN: 'off', JOBS_DEFAULT: 'off', QUEUE: 'none', RUN_AT_START: 'no',
  HOST: '127.0.0.1', PORT: String(PORT),
  ERP_ACTION_PAGES: 'off',
  ...Object.fromEntries(READ_SWITCHES.map(n => [n, 'on'])),
});
/** --first: only the screens the published Test page can compare today (its own SRV_READS), so far fewer lists are read from the live database.
 *  And room enough: this run asks "do the page and the server agree?", not "does it fit in the live server?". */
export const FIRST = Object.freeze(['ORDER_LINES', 'READ_FLOW', 'READ_PPC', 'READ_QUALITY_CONTROL', 'READ_SALES_ORDERS', 'READ_RESERVE']);
export const FIRST_HEAP_MB = 1500;
/** On top of them with --saves: trying a save, and the page's own checks, so job work, finished goods and FBA saves can be tried too. */
export const WITH_SAVES = Object.freeze({ ERP_DRY: 'on', ERP_ACTION_PAGES: 'on' });
/** Run inside the server before its own code: every 2 s it says the most memory it ever had, so a short peak in the middle of a read is seen. */
export const PEAK ='data:text/javascript,' + encodeURIComponent('setInterval(() => console.log(JSON.stringify({ peakMb: Math.round(process.resourceUsage().maxRSS / 1024) })), 2000).unref()');
/** What Windows (and git, if the page is read with it) needs to run at all. */
const SYSTEM = ['PATH', 'PATHEXT', 'SYSTEMROOT', 'SYSTEMDRIVE', 'WINDIR', 'COMSPEC', 'TEMP', 'TMP', 'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH',
  'HOME', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA'];

/** As the server reads a setting (lib/env.ts): "none", "-" and "n/a" are empty. */
const val = v => { const s = String(v ?? '').trim(); return /^(none|-|n\/a)$/i.test(s) ? '' : s; };

/** What "npm run local" would see: the .env, and over it anything already set in this window. */
export function settingsOf(fileText, shell = {}) {
  const all = {};
  for (const [k, v] of Object.entries(parseEnv(fileText))) all[k.toUpperCase()] = v;
  for (const [k, v] of Object.entries(shell)) {
    const n = k.toUpperCase();
    if (n in all || n in FORCED || /_JOB$|^MIS_|^MCF_CREATE$/.test(n) || TAKEN.includes(n)) all[n] = v;
  }
  return all;
}

/** No direct database link: the lists are then read with the server key (src/lib/lists-by-key.ts), which can only read. */
export const noPassword = s => !val(s.DATABASE_URL) && !val(s.SUPABASE_DB_URL);

/** Why it will not start. Each line names a setting and never shows its value. */
export function refusals(s, nodeVersion = process.versions.node, saves = false) {
  const out = [];
  if (Number(String(nodeVersion).split('.')[0]) < 24) out.push('Node.js 24 or newer is needed. Install it from nodejs.org.');
  if (!val(s.SUPABASE_SERVICE_KEY)) out.push('SUPABASE_SERVICE_KEY is missing in the .env file.');
  if (saves && noPassword(s)) out.push('DATABASE_URL is missing in the .env file. Screens can be checked without it; trying saves cannot.');
  const bad = (name, why) => out.push(`The setting ${name} ${why}. Remove that line from the .env file, or leave it empty.`);
  if (val(s.TIMERS) && val(s.TIMERS) !== 'off') bad('TIMERS', 'would let timed jobs run');
  if (val(s.ERP_SAVES) && val(s.ERP_SAVES) !== 'off') bad('ERP_SAVES', 'would let this PC save');
  if (val(s.ERP_ACTIONS_OPEN) === 'on') bad('ERP_ACTIONS_OPEN', 'opens the save actions');
  if (val(s.MCF_CREATE) === 'on') bad('MCF_CREATE', 'allows real Amazon delivery orders to be made');
  if (val(s.QUEUE) === 'durable') bad('QUEUE', "would use the live server's job queue");
  for (const [n, v] of Object.entries(s)) {
    if (/^\w+_JOB$/.test(n) && val(v) && !/^(off|0|false|no)$/i.test(val(v))) bad(n, 'switches a job on');
    if (/^MIS_(LIVE|FEEDS|SALES)$/.test(n) && val(v) === 'on') bad(n, 'switches a job on');
  }
  return out;
}

/** The whole environment of the server: the system's own, the few settings taken, and the forced ones on top. */
export function childEnv(s, shell = process.env, saves = false, first = false) {
  const env = {};
  for (const [k, v] of Object.entries(shell)) if (SYSTEM.includes(k.toUpperCase())) env[k] = v;
  for (const n of TAKEN) if (val(s[n])) env[n] = val(s[n]);
  return Object.assign(env, FORCED, noPassword(s) ? { LISTS_BY_KEY: 'on' } : {}, saves ? WITH_SAVES : {}, first ? Object.fromEntries(READ_SWITCHES.filter(n => !FIRST.includes(n)).map(n => [n, 'off'])) : {});
}

/** How many settings are not handed to the server. Only the number: on a line that is no setting (a pasted address) the "name" can hold a password. */
export const leftOut = s => Object.keys(s).filter(n => val(s[n]) && !TAKEN.includes(n) && !(n in FORCED)).length;

/** The server's packages that are not in node_modules: without them it ends at once with a programmer's error. */
export const missingPackages = (dir = BACKEND) => Object.keys(JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).dependencies || {})
  .filter(n => !existsSync(join(dir, 'node_modules', n, 'package.json')));

/* ---- counting what the server did ---- */
export const newFigures = (saves = false) => ({ startedAt: new Date().toISOString(), endedAt: '', ended: '', saves, screens: {}, maxMb: 0, noRoom: 0 });
const NAME = /^[a-z][a-z0-9-]{0,60}$/;
const row = (f, name) => f.screens[name] ||= { asked: 0, failed: 0, busy: 0, slowestMs: 0, maxMb: 0 };
const mem = (f, mb) => { if (Number(mb) > f.maxMb) f.maxMb = Number(mb); };

/** One line of the server's log. Returns the words to show for it ('' = show nothing). Never returns any of the line's own text. */
export function count(f, text) {
  let l;
  try { l = JSON.parse(text); } catch { return ''; }
  if (!l || typeof l !== 'object') return '';
  mem(f, l.memMb);
  mem(f, l.peakMb);
  const name = typeof l.read === 'string' ? l.read : typeof l.door === 'string' && l.door.startsWith('dry/') ? l.door.slice(4) : '';
  if (!NAME.test(name)) return '';
  if (l.busy) { row(f, name).busy++; return `${name}: turned away, the server was busy`; }
  if (typeof l.ok !== 'boolean') return '';   // "started", "cleaned", a note: not an answer
  const r = row(f, name);
  r.asked++;
  if (!l.ok) r.failed++;
  r.slowestMs = Math.max(r.slowestMs, Number(l.ms) || 0);
  r.maxMb = Math.max(r.maxMb, Number(l.memMb) || 0);
  return `${name}: ${l.ok ? 'answered' : 'refused or failed'} in ${((Number(l.ms) || 0) / 1000).toFixed(1)} s`;
}

/** The Test page's own log (localStorage srvLog) -> counts per name while the check ran. Its texts are not read. */
export function pageCounts(text, since = '', until = '') {
  let list = JSON.parse(String(text).replace(/^﻿/, '').trim());
  if (typeof list === 'string') list = JSON.parse(list);
  if (!Array.isArray(list)) throw new Error('not a list');
  const from = since ? Date.parse(since) : 0, to = until ? Date.parse(until) : Infinity, out = {};   // page and check use the same clock: this PC's
  for (const l of list) {
    const at = Date.parse(l?.at);
    if (!l || !NAME.test(String(l.name)) || !['same', 'differs', 'unsure', 'none'].includes(l.kind) || !(at >= from && at <= to)) continue;
    (out[l.name] ||= { same: 0, differs: 0, unsure: 0, none: 0 })[l.kind]++;
  }
  return out;
}

/** The page's results from the clipboard: Enter reads it. What is there may be something else, so it asks again until it is right. null = given up. */
export async function pageFromClipboard({ ask, read, say, from, to }) {
  say("In Chrome, copy the results now (PC-CHECK.md step 7). Copy nothing else after that, and come back here.");
  while (await ask('Then press Enter here (Ctrl+C = leave it): ') !== null) {
    let page = null;
    try { page = pageCounts(read(), from, to); } catch { /* not the results: said below, without showing what it was */ }
    if (page && Object.keys(page).length) return page;
    say(page ? 'The copied results have nothing from the time of this check. If you did see results, copy them again.' : 'What is copied now is not the results. Copy them again in Chrome.');
  }
  return null;
}
/** What a PowerShell expression gives, as text. Sent as UTF-8 bytes, so no letter is changed by the window's own alphabet. */
export const powerText = expression => execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
  `$b = [Text.Encoding]::UTF8.GetBytes([string](${expression})); $o = [Console]::OpenStandardOutput(); $o.Write($b, 0, $b.Length)`],
{ encoding: 'utf8', timeout: 20_000, maxBuffer: 20 * 1024 * 1024, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });

export function report(f, page) {
  const names = [...new Set([...Object.keys(f.screens), ...Object.keys(page || {})])].sort();
  const pad = (v, n) => String(v).padEnd(n), num = (v, n) => String(v).padStart(n);
  const out = ['', `PC CHECK REPORT   started ${f.startedAt}   ended ${f.endedAt}`, f.ended, ''];
  out.push(pad('screen or save', 28) + ['asked', 'failed', 'busy', 'slowest s', 'memory MB'].map(h => num(h, 11)).join('')
    + (page ? ['same', 'different', 'unsure', 'not compared'].map(h => num(h, 14)).join('') : ''));
  for (const n of names) {
    const s = f.screens[n] || { asked: 0, failed: 0, busy: 0, slowestMs: 0, maxMb: 0 }, p = page?.[n] || { same: 0, differs: 0, unsure: 0, none: 0 };
    out.push(pad(n, 28) + [s.asked, s.failed, s.busy, (s.slowestMs / 1000).toFixed(1), s.maxMb || '-'].map(v => num(v, 11)).join('')
      + (page ? [p.same, p.differs, p.unsure, p.none].map(v => num(v, 14)).join('') : ''));
  }
  if (!names.length) out.push('Nothing was asked. The Test page did not reach this server: see PC-CHECK.md, steps 4 and 5.');
  if (!f.saves) out.push('', 'Screens only: no save was tried.');
  if (f.first) out.push('', `Largest memory seen: ${f.maxMb || '-'} MB. This was the first check, with more room than the live server has (${LIVE_MB} MB): it says nothing about memory.`);
  else out.push('', `Largest memory seen: ${f.maxMb || '-'} MB of ${LIVE_MB} MB (the live server's limit). `
    + (f.maxMb > LIVE_MB ? 'OVER THE LIMIT: the live server could have been stopped.' : f.maxMb > LIVE_MB * 0.85 ? 'TOO CLOSE TO THE LIMIT.' : f.maxMb ? 'Inside the limit on this PC.' : ''));
  if (!f.first) out.push('Windows counts memory differently from the live server, so this figure is a guide. The firm limit in this check is the one for the '
    + `program's own data (${HEAP_MB} MB): going over it stops the server.`);
  if (f.noRoom) out.push(`Reads not started because memory was nearly full: ${f.noRoom}.`);
  if (page) {
    out.push('', '"asked" counts questions to the server; one comparison can ask several times, so it need not equal same + different.');
    if (names.reduce((n, k) => n + (page[k] ? page[k].same + page[k].differs + page[k].unsure + page[k].none : 0), 0) >= PAGE_KEEPS)
      out.push(`The Test page keeps only its last ${PAGE_KEEPS} results, so the first ones of this check may be missing.`);
  } else out.push('', 'Same / different is not here yet: the Test page keeps that. See PC-CHECK.md, step 7.');
  return out.join('\n');
}

/** Keys and emails taken out of anything from the server that must be shown (why it stopped). */
export function hide(text, s) {
  let t = String(text);
  for (const n of ['SUPABASE_SERVICE_KEY', 'DATABASE_URL', 'SUPABASE_DB_URL']) if (val(s[n])) t = t.split(val(s[n])).join('[hidden]');
  return t.replace(/postgres(ql)?:\/\/\S+/gi, '[hidden]').replace(/eyJ[\w.-]{20,}|sb_secret_\w+/g, '[hidden]').replace(/[\w.+-]+@[\w.-]+\.\w+/g, '[email]');
}

/** Why a question failed, for this window only (never in the report): keys and emails taken out. '' when it did not fail. */
export function whyNot(line, s) {
  let l;
  try { l = JSON.parse(line); } catch { return ''; }
  return l?.ok === false && typeof l.error === 'string' ? ' (' + hide(l.error, s).slice(0, 300) + ')' : '';
}

/** Is the server that came up the safe one? '' = yes. Asked of the server itself, not assumed from what it was given. */
export async function unsafe(base, fetchFn = fetch) {
  const h = await (await fetchFn(base + '/health')).json();
  if (!Array.isArray(h.timers) || h.timers.length) return 'it has timers running';
  if (h.queue?.durable !== false) return 'it is using the job queue in the database';
  const r = await (await fetchFn(base + '/erp/save', { method: 'POST', body: '{}' })).json();
  if (r.code !== 'saves_off') return 'it did not refuse a save';
  return '';
}

export const portFree = port => new Promise(done => {
  const s = createServer();
  s.once('error', () => done(false));
  s.listen(port, '127.0.0.1', () => s.close(() => done(true)));
});

/** Start, check, count, stop. Everything outside this file is handed in, so the tests run it with stand-ins. */
export async function run(o) {
  const say = o.say || console.log, s = o.settings, fetchFn = o.fetch || fetch, base = `http://127.0.0.1:${PORT}`;
  const stops = o.signals || process, wait = o.waitMs ?? 1000, look = o.lookMs ?? 15_000;   // each look at /health makes the server ask the database one small question
  const no = [...refusals(s, o.nodeVersion, !!o.saves),
    ...((o.missing ?? missingPackages()).length ? ["The server's packages are missing. Type  npm.cmd ci  in this window once (it downloads them), then try again."] : []),
    ...(await (o.portFree || portFree)(PORT) ? [] : [`Port ${PORT} is already in use: another server is running. Close its window first.`])];
  if (no.length) { say('NOT STARTED:'); for (const n of no) say(' - ' + n); return { code: 1 }; }
  const ignored = leftOut(s);
  if (ignored) say(`${ignored} other setting(s) in .env are not passed on to this check. That is right.`);
  say('Starting. Saves off, timers off, only this PC can reach it. ' + (o.saves ? 'Saves can be tried; they are always undone.' : 'Screens only.'));

  const f = newFigures(!!o.saves), errors = [], heap = o.first ? FIRST_HEAP_MB : HEAP_MB;
  if (o.first) { f.first = true; say('First check: Order Console, Production flow, PPC, Quality control, Sales orders, Reserved stock.'); }
  const child = (o.spawn || spawn)(process.execPath, [`--max-heap-size=${heap}`, '--import', PEAK, join(BACKEND, 'src', 'standalone.ts')],
    { cwd: BACKEND, env: childEnv(s, o.shell, !!o.saves, !!o.first), stdio: ['ignore', 'pipe', 'pipe'] });
  let exited = null, stopping = false, refused = '';
  const gone = new Promise(done => {
    child.once('exit', code => { exited = code ?? -1; done(); });
    child.once('error', e => { errors.push(String(e.message)); exited = -1; done(); });
  });
  createInterface({ input: child.stdout }).on('line', line => { const words = count(f, line); if (words) say('  ' + words + whyNot(line, s)); });
  createInterface({ input: child.stderr }).on('line', line => { errors.push(line); if (errors.length > 200) errors.shift(); });

  let killer;
  const stop = () => {   // Ctrl+C reaches the server too: it gets 12 s to end cleanly
    if (stopping) return;
    stopping = true;
    say('Stopping...');
    if (o.signals) child.kill('SIGINT');
    killer = setTimeout(() => child.kill(), 12_000);
  };
  const signals = ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK'];
  for (const n of signals) stops.on(n, stop);

  const nap = ms => { let t; return Promise.race([gone, new Promise(r => { t = setTimeout(r, ms); })]).finally(() => clearTimeout(t)); };
  const once = new Set(), note = text => { if (!once.has(text)) { once.add(text); say('NOTE: ' + text); } };
  try {
    let up = false;
    for (let i = 0; i < 180 && !up && exited === null && !stopping; i++) {
      try { refused = await unsafe(base, fetchFn); up = true; } catch { await nap(wait); }
    }
    if (exited === null && !stopping) {
      if (!up) refused = 'it did not answer within 3 minutes';
      if (refused) { say('STOPPED AT ONCE: ' + refused + '.'); child.kill(); }
      else say('\nREADY. Now use the Test page (PC-CHECK.md, steps 4 to 6). Open the Order Console first and wait for its line here: the first one can take 2 minutes.'
        + (o.saves ? '\nDo not try a save before that line says "answered".' : '') + '\nPress Ctrl+C here when you have finished.\n');
    }
    while (exited === null) {
      if (stopping || refused) { await gone; continue; }
      try {
        const h = await (await fetchFn(base + '/health')).json();
        mem(f, h.reads?.memMb);
        f.noRoom = Math.max(f.noRoom, Number(h.reads?.noRoom) || 0);
        if (h.oldWay?.on) note(h.oldWay.why === 'switched on' ? 'the go-back switch (old way) is on, so every screen is refused. See GO-BACK.md.'
          : 'the go-back switch could not be read, so every screen is refused. Check the internet and SUPABASE_SERVICE_KEY.');
        if (h.database && h.database.ok === false) note('the database does not answer. Check the internet and ' + (noPassword(s) ? 'SUPABASE_SERVICE_KEY.' : 'DATABASE_URL.'));
      } catch { /* busy or ending: the next look will tell */ }
      await nap(look);
    }
  } finally {
    clearTimeout(killer);
    for (const n of signals) stops.removeListener(n, stop);
    if (exited === null) child.kill();   // only the server this command started
  }

  const died = !stopping && !refused;
  f.endedAt = new Date().toISOString();
  f.ended = refused ? 'The check did not run: ' + refused + '.'
    : !died ? 'Stopped by you.'
    : errors.some(l => /heap out of memory|Reached heap limit/i.test(l)) ? `THE SERVER RAN OUT OF MEMORY${o.first ? '' : ' at the live limit'}. This is a failed check.`
    : 'THE SERVER STOPPED BY ITSELF.';
  if (died) for (const l of errors.slice(-12)) say(hide(l, s));
  return { code: refused || died ? 1 : 0, figures: f };
}

async function main() {
  const keep = join(BACKEND, '.erp-pages'), last = join(keep, 'pc-check-last.json'), out = join(keep, 'pc-check-report.txt');
  const show = text => { console.log(text); writeFileSync(out, text + '\n'); console.log('\nThis report is also in: ' + out); };
  const args = process.argv.slice(2), arg = args.find(a => /^--page-log(=.+)?$/.test(a));
  if (args.length > 1 || (args.length && !arg && args[0] !== '--saves' && args[0] !== '--first')) {   // a mistyped word must not start something else than he meant
    console.log('NOT STARTED. Type one of these:\n  node tools/pc-check.mjs --first\n node tools/pc-check.mjs\n  node tools/pc-check.mjs --saves\n  node tools/pc-check.mjs --page-log');
    process.exit(1);
  }
  if (arg) {
    if (!existsSync(last)) { console.log('Run the check first: there is no earlier report to add to.'); process.exit(1); }
    const f = JSON.parse(readFileSync(last, 'utf8'));
    let page;
    if (arg === '--page-log') {
      const ask = text => new Promise(done => {
        const rl = createInterface({ input: process.stdin, output: process.stdout });
        rl.once('close', () => done(null));   // Ctrl+C, or no keyboard
        rl.question(text, a => { done(a); rl.close(); });
      });
      page = await pageFromClipboard({ ask, read: () => powerText('Get-Clipboard -Raw'), say: console.log, from: f.startedAt, to: f.endedAt });
      if (!page) process.exit(1);
    } else {
      try { page = pageCounts(readFileSync(resolve(arg.slice('--page-log='.length).replace(/^"|"$/g, '')), 'utf8'), f.startedAt, f.endedAt); }
      catch { console.log('That file could not be read as the page log. Do PC-CHECK.md step 7 again.'); process.exit(1); }
    }
    show(report(f, page));
    return;
  }
  const envFile = join(BACKEND, '.env');
  if (!existsSync(envFile)) { console.log('NOT STARTED: there is no .env file in ' + BACKEND + '\nMake a text file .env there with one line: SUPABASE_SERVICE_KEY=<the key>'); process.exit(1); }
  const res = await run({ settings: settingsOf(readFileSync(envFile, 'utf8'), process.env), saves: args[0] === '--saves', first: args[0] === '--first' });
  if (res.figures) {
    mkdirSync(keep, { recursive: true });
    writeFileSync(last, JSON.stringify(res.figures));
    show(report(res.figures));
  }
  process.exit(res.code);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
