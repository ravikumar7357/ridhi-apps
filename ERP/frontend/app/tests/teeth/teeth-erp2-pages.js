/* TEETH for tests/erp2-pages-test.js: each broken copy of the ERP's side of the new pages must make the test fail.
 *   node tests/teeth/teeth-erp2-pages.js */
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const code = fs.readFileSync(path.join(ROOT, '..', 'src', 'app', 'masters', 'erp2-pages.js'), 'utf8').replace(/\r\n/g, '\n');
const BROKEN = [
  ['on by default', "localStorage.getItem('erp2FlagLast') === '1';", "localStorage.getItem('erp2FlagLast') !== '0';"],
  ['vendors get the pages', 'if (spIsVendor()) return false;', ''],
  ['a vendor holds rights', '!vendor && !!ME[name]', '!!ME[name]'],
  ['old panes left showing', "$('panePmdb').classList.add('hide');", ''],
  ['redraw throws the person back', 'ERP2.key === which ? null :', ''],
  ['old copies not refreshed', 'finally { await erp2Refresh(paths); }', 'finally {}'],
  ['unreadable usage allows a delete', 'if (PTG.err) throw', 'if (false) throw'],
  ['usage from old copies', 'force: true', 'force: false'],
  ['recipe fill failure hidden', 'if (filled.err) throw new Error(filled.err);', ''],
  ['browser error words kept', "e.name === 'TypeError' ||", ''],
  ['a failed load stays', 'ERP2.frame = null;\n', ''],
  ['old saves erase the new boxes', 'return Object.assign(kept, next);', 'return next;'],
  ['shop answers erased', "k.startsWith('shop-') ||", ''],
  ['stored record not read', 'stored = (await ptGetFresh(path)) || held;', ''],
  ['stored beats what is being saved', 'return Object.assign(kept, next);', 'return Object.assign({}, next, kept);'],
  ['recipes read for every SKU of an import', 'if (Date.now() - ERP2_RECIPES_AT > ERP2_RECIPE_FRESH_MS) ', ''],
  ['the old screen is taken back at once', '&& !ERP2.old;', ';'],
  ['the old screen never left', "ERP2.old = ERP2.old && which === 'pmdb';", ''],
  ['stale pages shown again', 'if (ERP2.stale) ERP2.frame = null;', ''],
  ['edit window stuck on the old screen', 'if (!erp2On()) return false;\n  ERP2.old = false;\n  showTab', 'if (!erp2On()) return false;\n  showTab'],
  ['a link loses its search', "(find ? '/' + encodeURIComponent(find) : '')", "''"],
  ['recipe upload opens the wrong view', "erp2OldTable('recipe')", "erp2OldTable('master')"],
  ['a vendor opens the old tools', 'if (spIsVendor() || !Object.prototype.hasOwnProperty.call(ERP2_OLD_TOOLS', 'if (!Object.prototype.hasOwnProperty.call(ERP2_OLD_TOOLS'],
  ['many recipes lose the new boxes', 'next[k] = was[k];', ''],
  ['upload beats the stored', 'erp2IsNewBox(k) && !(k in next)', 'erp2IsNewBox(k)'],
];
let bad = 0;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'teeth-erp2-'));
for (const [name, from, to] of BROKEN) {
  if (!code.includes(from)) { bad++; console.log('  FAIL ' + name + ' -- the line to break is gone'); continue; }
  const f = path.join(dir, 'broken.js');
  fs.writeFileSync(f, code.replace(from, to));
  const r = cp.spawnSync(process.execPath, [path.join(ROOT, 'erp2-pages-test.js')], { env: Object.assign({}, process.env, { PAGES: f }), encoding: 'utf8', timeout: 30000 });
  if (r.status === 0) { bad++; console.log('  FAIL ' + name + ' -- the test still passed'); } else console.log('  PASS caught: ' + name);
}
fs.rmSync(dir, { recursive: true, force: true });
console.log('\n' + (BROKEN.length - bad) + ' broken copies caught, ' + bad + ' missed');
process.exit(bad ? 1 : 0);
