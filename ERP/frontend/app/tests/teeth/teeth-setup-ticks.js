/* TEETH for tests/setup-ticks-test.js: each broken copy of the Access page or of the rules it uses must make the test fail.
 *   node tests/teeth/teeth-setup-ticks.js */
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const codeOf = file => fs.readFileSync(path.join(ROOT, '..', 'src', 'app', file), 'utf8').replace(/\r\n/g, '\n');
const BROKEN = {
  ACX: ['core/access-design.js', [
    ['ticks with the switch off', "SIDE === 'erp' && typeof erp2On === 'function' && erp2On();", "SIDE === 'erp';"],
    ['a save wipes the list', 'let setupScreens = old.setupScreens;', 'let setupScreens;'],
    ['the list is not written', 'if (setupScreens) rec.setupScreens = setupScreens;', ''],
    ['a role given with the switch off keeps the old list', 'else if (givesRole) setupScreens = a.setupScreens;', ''],
    ['own boxes treated as a role', "!!roleKey && roleKey !== '__special';", '!!roleKey;'],
    ['a copied role loses its list', 'w.access.setupScreens ? { ...a, setupScreens: w.access.setupScreens } : a };', 'a };'],
    ['ticks stored as they are', 'if (SCREEN_TICKS) ({ boxes: rec.replTabs, setupScreens } = erp2BoxesOf(rec.replTabs));', ''],
    ['a person\'s list not read', 'Array.isArray(p.replTabs) ? p.replTabs : [], p.setupScreens)', 'Array.isArray(p.replTabs) ? p.replTabs : [])'],
    ['a saved role\'s list not read', 'access.erp = ticksOf(access.erp || [], access.setupScreens);', 'access.erp = ticksOf(access.erp || []);'],
    ['roles saved with tick names', 'out[r.key] = { access: savedRole(S.roles[r.key]) };', 'out[r.key] = { access: S.roles[r.key] };'],
    ['a role edit drops its list', 'base && base.setupScreens ? { setupScreens: base.setupScreens } : {});', '{});'],
  ]],
  PAGES: ['masters/erp2-pages.js', [
    ['keys not stored', '.concat(keys))];', ')];'],
    ['the list always written', 'return narrowed ?', 'return true ?'],
    ['the list never written', 'return narrowed ?', 'return false ?'],
  ]],
};
let bad = 0, all = 0;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'teeth-ticks-'));
for (const [env, [file, breaks]] of Object.entries(BROKEN)) {
  const code = codeOf(file);
  for (const [name, from, to] of breaks) {
    all++;
    if (!code.includes(from)) { bad++; console.log('  FAIL ' + name + ' -- the line to break is gone'); continue; }
    const f = path.join(dir, 'broken.js');
    fs.writeFileSync(f, code.replace(from, to));
    const r = cp.spawnSync(process.execPath, [path.join(ROOT, 'setup-ticks-test.js')], { env: Object.assign({}, process.env, { [env]: f }), encoding: 'utf8', timeout: 30000 });
    if (r.status === 0) { bad++; console.log('  FAIL ' + name + ' -- the test still passed'); } else console.log('  PASS caught: ' + name);
  }
}
fs.rmSync(dir, { recursive: true, force: true });
console.log('\n' + (all - bad) + ' broken copies caught, ' + bad + ' missed');
process.exit(bad ? 1 : 0);
