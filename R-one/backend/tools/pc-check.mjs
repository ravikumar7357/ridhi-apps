/* THE FREE CHECK ON THE OWNER'S PC (25 Dec). Steps for him: PC-CHECK.md.
 *
 *   node tools/pc-check.mjs                        start the server on this PC, for the Test page only. Ctrl+C stops it and prints the report.
 *   node tools/pc-check.mjs --page-log=<file>      add the Test page's own comparison log (same / different) to the last report
 *
 * WHY NOT "npm run local": that hands the whole .env to the server. With TIMERS not set it would start every timer, and three inventory
 * jobs WRITE by default (lib/job-defaults.ts). Here the server gets only the few settings named below, and the safe ones are forced.
 * So a key that is not on the list (API key, Telegram, Amazon, Shopify, Meta) never reaches it.
 *
 * WHAT STILL TOUCHES THE LIVE DATABASE: reading (as one more server would), the database's own list cache filling itself when a copy is
 * old (core.rt_value, as for any page), and a tried save, which runs in a transaction that is always undone but holds its locks for the
 * seconds it lasts. Nothing of the factory's data is changed.
 *
 * NOTHING PERSONAL IS KEPT: the server's log lines hold emails, so none is printed or written; only screen names and numbers are. */
import { spawn } from 'node:child_process';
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

/** The only settings taken from the .env. */
export const TAKEN = ['SUPABASE_SERVICE_KEY', 'DATABASE_URL', 'SUPABASE_DB_URL', 'FIREBASE_PROJECT_ID', 'EMAIL_VERIFIED',
  'EMAIL_VERIFIED_ALLOW', 'ERP_REQUIRE_VERIFIED', 'ERP_ORIGINS', 'ERP_ACCESS', 'ERP_RULES', 'ALERTS_LINE_HOLD'];
/** Every screen the Test page compares (erp-server.js SRV_READS), so each one can be asked. */
export const READ_SWITCHES = ['ORDER_LINES', 'READ_FLOW', 'READ_PPC', 'READ_QUALITY_CONTROL', 'READ_SALES_ORDERS', 'READ_RESERVE', 'READ_PAYOUTS',
  'READ_ATTENDANCE', 'READ_PRODUCTION_ANALYSIS', 'READ_KARIGAR_ANALYSIS', 'READ_VENDOR_ORDERS', 'READ_VENDOR_ORDER_REQUESTS',
  'READ_VENDOR_DELIVERIES', 'READ_PRINTER_ALLOCATION', 'READ_RFD_COVER', 'READ_MASTERS_USAGE', 'READ_CLOTH_PER_PIECE', 'READ_ACC_DESK',
  'READ_CUTTING_ISSUE', 'READ_FBA_DISPATCH', 'READ_REPORTS_WEEKLY'];
export const FORCED = Object.freeze({
  TIMERS: 'off', ERP_SAVES: 'off', ERP_DRY: 'on', ERP_ACTIONS_OPEN: 'off', JOBS_DEFAULT: 'off', QUEUE: 'none', RUN_AT_START: 'no',
  HOST: '127.0.0.1', PORT: String(PORT),
  ERP_ACTION_PAGES: 'on',                 // the page's own checks, so job work, finished goods and FBA saves can be tried too
  ...Object.fromEntries(READ_SWITCHES.map(n => [n, 'on'])),
});
/** What Windows and git need to run at all. */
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
    if (n in all || n in FORCED || /_JOB$|^MIS_/.test(n) || TAKEN.includes(n)) all[n] = v;
  }
  return all;
}

/** Why it will not start. Each line names a setting and never shows its value. */
export function refusals(s, nodeVersion = process.versions.node) {
  const out = [];
  if (Number(String(nodeVersion).split('.')[0]) < 24) out.push('Node.js 24 or newer is needed. Install it from nodejs.org.');
  if (!val(s.SUPABASE_SERVICE_KEY)) out.push('SUPABASE_SERVICE_KEY is missing in the .env file.');
  if (!val(s.DATABASE_URL) && !val(s.SUPABASE_DB_URL)) out.push('DATABASE_URL is missing in the .env file (without it no screen can be answered).');
  const bad = (name, why) => out.push(`The setting ${name} ${why}. Remove that line from the .env file, or leave it empty.`);
  if (val(s.TIMERS) && val(s.TIMERS) !== 'off') bad('TIMERS', 'would let timed jobs run');
  if (val(s.ERP_SAVES) && val(s.ERP_SAVES) !== 'off') bad('ERP_SAVES', 'would let this PC save');
  if (val(s.ERP_ACTIONS_OPEN) === 'on') bad('ERP_ACTIONS_OPEN', 'opens the save actions');
  if (val(s.QUEUE) === 'durable') bad('QUEUE', "would use the live server's job queue");
  for (const [n, v] of Object.entries(s)) {
    if (/_JOB$/.test(n) && val(v) && !/^(off|0|false|no)$/i.test(val(v))) bad(n, 'switches a job on');
    if (/^MIS_(LIVE|FEEDS|SALES)$/.test(n) && val(v) === 'on') bad(n, 'switches a job on');
  }
  return out;
}

/** The whole environment of the server: the system's own, the few settings taken, and the forced ones on top. */
export function childEnv(s, shell = process.env) {
  const env = {};
  for (const [k, v] of Object.entries(shell)) if (SYSTEM.includes(k.toUpperCase())) env[k] = v;
  for (const n of TAKEN) if (val(s[n])) env[n] = val(s[n]);
  return Object.assign(env, FORCED);
}

/** Names in the .env that are set but not handed to the server, so the owner knows they were ignored. */
export const leftOut = s => Object.keys(s).filter(n => val(s[n]) && !TAKEN.includes(n) && !(n in FORCED)).sort();

/* ---- counting what the server did ---- */
export const newFigures = () => ({ startedAt: new Date().toISOString(), endedAt: '', ended: '', screens: {}, maxMb: 0, noRoom: 0 });
const NAME = /^[a-z][a-z0-9-]{0,60}$/;
const row = (f, name) => f.screens[name] ||= { asked: 0, failed: 0, busy: 0, slowestMs: 0, maxMb: 0 };
const mem = (f, mb) => { if (Number(mb) > f.maxMb) f.maxMb = Number(mb); };

/** One line of the server's log. Returns the words to show for it ('' = show nothing). Never returns any of the line's own text. */
export function count(f, text) {
  let l;
  try { l = JSON.parse(text); } catch { return ''; }
  if (!l || typeof l !== 'object') return '';
  mem(f, l.memMb);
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

/** The Test page's own log (localStorage srvLog) -> counts per name since the check began. Its texts are not read. */
export function pageCounts(text, since = '') {
  let list = JSON.parse(String(text).replace(/^﻿/, '').trim());
  if (typeof list === 'string') list = JSON.parse(list);
  if (!Array.isArray(list)) throw new Error('not a list');
  const from = since ? Date.parse(since) - 60_000 : 0, out = {};
  for (const l of list) {
    if (!l || !NAME.test(String(l.name)) || !['same', 'differs', 'unsure', 'none'].includes(l.kind) || !(Date.parse(l.at) >= from)) continue;
    (out[l.name] ||= { same: 0, differs: 0, unsure: 0, none: 0 })[l.kind]++;
  }
  return out;
}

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
  if (!names.length) out.push('Nothing was asked. The Test page did not reach this server: see PC-CHECK.md, step 4.');
  out.push('', `Largest memory seen: ${f.maxMb || '-'} MB of ${LIVE_MB} MB (the live server's limit). `
    + (f.maxMb > LIVE_MB * 0.85 ? 'TOO CLOSE TO THE LIMIT.' : f.maxMb ? 'Inside the limit on this PC.' : ''));
  out.push('Memory on Windows is only a guide: Windows counts it differently from the live server.');
  if (f.noRoom) out.push(`Reads not started because memory was nearly full: ${f.noRoom}.`);
  if (!page) out.push('', 'Same / different is not here yet: the Test page keeps that. See PC-CHECK.md, step 7.');
  return out.join('\n');
}

/** Keys and emails taken out of anything from the server that must be shown (why it stopped). */
export function hide(text, s) {
  let t = String(text);
  for (const n of ['SUPABASE_SERVICE_KEY', 'DATABASE_URL', 'SUPABASE_DB_URL']) if (val(s[n])) t = t.split(val(s[n])).join('[hidden]');
  return t.replace(/postgres(ql)?:\/\/\S+/gi, '[hidden]').replace(/eyJ[\w.-]{20,}|sb_secret_\w+/g, '[hidden]').replace(/[\w.+-]+@[\w.-]+\.\w+/g, '[email]');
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
  const stops = o.signals || process, wait = o.waitMs ?? 1000;
  const no = [...refusals(s, o.nodeVersion), ...(await (o.portFree || portFree)(PORT) ? [] : [`Port ${PORT} is already in use: another server is running. Close its window first.`])];
  if (no.length) { say('NOT STARTED:'); for (const n of no) say(' - ' + n); return { code: 1 }; }
  const ignored = leftOut(s);
  if (ignored.length) say('Settings in .env that this check does not pass on: ' + ignored.join(', '));
  say('Starting. Saves off, timers off, only this PC can reach it.');

  const f = newFigures(), errors = [];
  const child = (o.spawn || spawn)(process.execPath, [`--max-heap-size=${HEAP_MB}`, join(BACKEND, 'src', 'standalone.ts')],
    { cwd: BACKEND, env: childEnv(s, o.shell), stdio: ['ignore', 'pipe', 'pipe'] });
  let exited = null, stopping = false, refused = '';
  const gone = new Promise(done => {
    child.once('exit', code => { exited = code ?? -1; done(); });
    child.once('error', e => { errors.push(String(e.message)); exited = -1; done(); });
  });
  createInterface({ input: child.stdout }).on('line', line => { const words = count(f, line); if (words) say('  ' + words); });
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

  const nap = () => Promise.race([gone, new Promise(r => setTimeout(r, wait))]);
  try {
    let up = false;
    for (let i = 0; i < 180 && !up && exited === null && !stopping; i++) {
      try { refused = await unsafe(base, fetchFn); up = true; } catch { await nap(); }
    }
    if (exited === null && !stopping) {
      if (!up) refused = 'it did not answer within 3 minutes';
      if (refused) { say('STOPPED AT ONCE: ' + refused + '.'); child.kill(); }
      else say(`\nREADY. Now use the Test page (PC-CHECK.md, steps 4 and 5). Press Ctrl+C here when you have finished.\n`);
    }
    while (exited === null) {
      await nap();
      if (exited !== null || stopping || refused) { if (stopping || refused) await gone; continue; }
      try {
        const h = await (await fetchFn(base + '/health')).json();
        mem(f, h.reads?.memMb);
        f.noRoom = Math.max(f.noRoom, Number(h.reads?.noRoom) || 0);
        if (h.oldWay === true && !f.oldWaySaid) { f.oldWaySaid = true; say('NOTE: the go-back switch (old way) is on, so every screen is refused. See GO-BACK.md.'); }
      } catch { /* busy or ending: the next look will tell */ }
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
    : errors.some(l => /heap out of memory|Reached heap limit/i.test(l)) ? 'THE SERVER RAN OUT OF MEMORY at the live limit. This is a failed check.'
    : 'THE SERVER STOPPED BY ITSELF.';
  if (died) for (const l of errors.slice(-12)) say(hide(l, s));
  return { code: refused || died ? 1 : 0, figures: f };
}

async function main() {
  const keep = join(BACKEND, '.erp-pages'), last = join(keep, 'pc-check-last.json'), out = join(keep, 'pc-check-report.txt');
  const show = text => { console.log(text); writeFileSync(out, text + '\n'); console.log('\nThis report is also in: ' + out); };
  const arg = process.argv.slice(2).find(a => a.startsWith('--page-log='));
  if (arg) {
    if (!existsSync(last)) { console.log('Run the check first: there is no earlier report to add to.'); process.exit(1); }
    const f = JSON.parse(readFileSync(last, 'utf8'));
    let page;
    try { page = pageCounts(readFileSync(resolve(arg.slice('--page-log='.length).replace(/^"|"$/g, '')), 'utf8'), f.startedAt); }
    catch { console.log('That file could not be read as the page log. Do PC-CHECK.md step 7 again.'); process.exit(1); }
    show(report(f, page));
    return;
  }
  const envFile = join(BACKEND, '.env');
  if (!existsSync(envFile)) { console.log('NOT STARTED: there is no .env file in ' + BACKEND + '\nCopy .env.example to .env and fill in SUPABASE_SERVICE_KEY and DATABASE_URL.'); process.exit(1); }
  const res = await run({ settings: settingsOf(readFileSync(envFile, 'utf8'), process.env) });
  if (res.figures) {
    mkdirSync(keep, { recursive: true });
    writeFileSync(last, JSON.stringify(res.figures));
    show(report(res.figures));
  }
  process.exit(res.code);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
