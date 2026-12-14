// node Pricing-App/tests/chrome/run-all.js [--out <dir>] [name …] — every real-page check in headless Chrome, one after another.
// OPT-IN: never part of the normal suite (no file here is named *-test.js, and nothing runs this folder by itself).
// Build the page first: node Replenish-App/tests/assemble.js --root Pricing-App. This runs make.js, then each driver with its own
// out folder <out>/<name> (emptied first; default <OS temp>/sellora-chrome-checks) and saves its whole output as <out>/<name>.txt.
// Names pick some drivers: mix bk rx fp type tw cf sz hand. A driver fails when it exits non-zero, prints a FAIL line, reports page errors
// or does not finish within RUN_TIMEOUT ms (default 6 minutes; it is then stopped with its server and Chrome).
// The drivers share ports (3123–3126, Chrome 9333–9338), so they never run side by side. Exit code 1 when any driver fails.
const { spawn, spawnSync } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
const H = __dirname, APP = path.resolve(H, '..', '..');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const DRIVERS = [
  { name: 'mix', file: 'drive.js', what: 'New listing: competitors, votes, ✨ Mix, step 3, a backend before the paste' },
  { name: 'bk', file: 'drive-bk.js', what: 'colour + size blocks, one colour per block' },
  { name: 'rx', file: 'drive-rx.js', what: "blocks + each row's own text" },
  { name: 'fp', file: 'drive-fp.js', what: 'Parent SKU box, family measurements, SKU dash rule' },
  { name: 'type', file: 'drive-type.js', what: 'real typing: focus kept, no jump, one redraw' },
  { name: 'tw', file: 'drive-tw.js', what: "copied values in the template's words, family SKU running number" },
  { name: 'cf', file: 'drive-cf.js', what: 'the model = the Copy-from SKU' },
  { name: 'sz', file: 'drive-sz.js', what: 'the size in a new SKU written like the Copy-from SKU' },
  { name: 'hand', file: 'drive-hand.js', what: 'the download never blocked; hand edits kept as typed; Undo my edit' },
];

const args = process.argv.slice(2), pick = [];
let OUT = path.join(os.tmpdir(), 'sellora-chrome-checks');
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--out') OUT = path.resolve(args[++i]);
  else if (args[i] === '-h' || args[i] === '--help') {
    console.log('node run-all.js [--out <dir>] [name …]\n' + DRIVERS.map(d => `  ${d.name.padEnd(5)} ${d.file.padEnd(14)} ${d.what}`).join('\n'));
    process.exit(0);
  } else pick.push(args[i]);
}
const unknown = pick.filter(n => !DRIVERS.some(d => d.name === n));
if (unknown.length) { console.log('Unknown name: ' + unknown.join(', ') + '. Names: ' + DRIVERS.map(d => d.name).join(' ')); process.exit(1); }
const RUN = pick.length ? DRIVERS.filter(d => pick.includes(d.name)) : DRIVERS;
const TIMEOUT = +(process.env.RUN_TIMEOUT || 6 * 60000);

if (!fs.existsSync(path.join(APP, 'public', 'index.html'))) { console.log('No ' + path.join(APP, 'public', 'index.html') + ' — build it first: node Replenish-App/tests/assemble.js --root Pricing-App'); process.exit(1); }
if (!fs.existsSync(CHROME)) { console.log('Chrome not found at ' + CHROME + ' — set CHROME=<path to chrome>'); process.exit(1); }

console.log('== make.js ==');
const mk = spawnSync(process.execPath, [path.join(H, 'make.js'), APP], { stdio: 'inherit' });
if (mk.status !== 0) { console.log('make.js failed — no driver run'); process.exit(1); }

// a driver that hangs is stopped together with the server and Chrome it started
const killTree = p => {
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(p.pid), '/T', '/F'], { stdio: 'ignore' });
  else { try { process.kill(-p.pid, 'SIGKILL'); } catch (e) { p.kill('SIGKILL'); } }
};

const runOne = d => new Promise(resolve => {
  const out = path.join(OUT, d.name);
  fs.rmSync(out, { recursive: true, force: true });                 // fresh: drive-bk.js looks for its download in it
  fs.mkdirSync(out, { recursive: true });
  console.log(`\n== ${d.name} · ${d.file} — ${d.what} ==`);
  const t0 = Date.now();
  let text = '', timedOut = false;
  const p = spawn(process.execPath, [path.join(H, d.file), APP, out], { cwd: H, stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32' });
  const take = b => { const s = b.toString(); text += s; process.stdout.write(s); };
  p.stdout.on('data', take); p.stderr.on('data', take);
  const timer = setTimeout(() => { timedOut = true; take(`\nRUN-ALL: stopped after ${Math.round(TIMEOUT / 1000)} s\n`); killTree(p); }, TIMEOUT);
  p.on('close', code => {
    clearTimeout(timer);
    fs.writeFileSync(path.join(OUT, d.name + '.txt'), text);
    const counts = [...text.matchAll(/^(\d+) passed, (\d+) failed/gm)].pop();
    const pe = (text.match(/PAGE ERRORS: ?(.*)/) || [])[1];
    const errsNone = pe !== undefined && pe.trim() === 'none';
    const fails = text.split(/\r?\n/).filter(l => /^\s*FAIL /.test(l));
    const broke = /DRIVE FAILED|WATCHDOG/.test(text);
    resolve({ d, ok: code === 0 && !timedOut && !broke && !fails.length && errsNone, code, timedOut, broke, fails,
      counts: counts ? `${counts[1]} passed, ${counts[2]} failed` : 'no PASS/FAIL counts',
      pageErrors: errsNone ? 'none' : pe === undefined ? 'not reported' : 'YES', secs: Math.round((Date.now() - t0) / 1000) });
  });
});

(async () => {
  const results = [];
  for (const d of RUN) results.push(await runOne(d));
  console.log('\n== summary (outputs in ' + OUT + ') ==');
  for (const r of results) {
    const why = r.timedOut ? ' — did not finish' : r.broke ? ' — stopped early (DRIVE FAILED / WATCHDOG)' : r.code ? ' — exit code ' + r.code : '';
    console.log(`  ${r.ok ? 'ok  ' : 'FAIL'} ${r.d.name.padEnd(5)} ${r.d.file.padEnd(14)} ${r.counts} · page errors: ${r.pageErrors} · ${r.secs} s${why}`);
    r.fails.forEach(l => console.log('         ' + l.trim().slice(0, 300)));
  }
  const bad = results.filter(r => !r.ok).length;
  console.log(`\n${results.length - bad} of ${results.length} drivers passed`);
  process.exit(bad ? 1 : 0);
})();
