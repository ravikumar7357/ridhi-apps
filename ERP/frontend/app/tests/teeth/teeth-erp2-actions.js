/* TEETH for tests/erp2-actions-test.js: each broken copy of the SKU actions must make the test fail.
 *   node tests/teeth/teeth-erp2-actions.js */
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const code = fs.readFileSync(path.join(ROOT, '..', 'src', 'app', 'masters', 'erp2-actions.js'), 'utf8').replace(/\r\n/g, '\n');
const BROKEN = [
  ['unread order book ignored', 'if (PTG.err) throw', 'if (false) throw'],
  ['unread register ignored', 'if (!unread.length) return;', 'return;'],
  ['bad rows still offered', 'if (plan.errs.length) return {', 'if (false) return {'],
  ['right not asked at the press', 'if (!mdbCanEdit()) throw new Error(MDB_NO_EDIT);\n  const plan', 'const plan'],
  ['button without the right', 'if (refusal) return', 'if (false) return'],
  ['vendors let in', 'spIsVendor() ||', ''],
  ['tick ignored', 'mdbAsinWrites(!!fix)', 'mdbAsinWrites(false)'],
  ['consumption for every SKU', 'return r => want.has(obUC(r.sku));', 'return () => true;'],
  ['empty list taken as every SKU', 'if (!skus) return', 'if (!skus || !skus.length) return'],
  ['ASIN ignores the ticks', '.filter(w => asked(w.r));', ';'],
  ['Fill from BOM ignores the ticks', '(PTG.mdb || []).filter(erp2Asked(skus));\n  const plan', '(PTG.mdb || []);\n  const plan'],
  ['number of SKUs not said', 'notes: [erp2AskedNote(rows.length)]', "notes: ['']"],
  ['deleted SKU made again', 'now.has(r._key) && says(now.get(r._key)) === says(r)', '!now.has(r._key) || says(now.get(r._key)) === says(r)'],
  ['typed value written over', '&& says(now.get(r._key)) === says(r)', ''],
  ['rename not noticed', "['sku'].concat(fields)", 'fields'],
  ['moved BOM row still written', 'list.filter(x => !moved.has(x.sku))', 'list'],
  ['left alone not said', 'const erp2LeftNote = n => (n ?', 'const erp2LeftNote = n => (false ?'],
  ['consumption by the wrong right', "erp2ConsRefusal = () => (ptCanEdit()", "erp2ConsRefusal = () => (mdbCanEdit()"],
  ['Yes written as a word', 'change: erp2YesNoAsStored(change)', 'change'],
  ['refused BOM write called done', 'if (err) throw new Error(err);', ''],
  ['pictures not asked again', 'ptImgFill(shown, true)', 'ptImgFill(shown, false)'],
  ['picture trouble hidden', "MDBIMG.msg || 'Pictures", "'' || 'Pictures"],
  ['muddled colour not marked', "' (check)' : ''", "'' : ''"],
];
let bad = 0;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'teeth-erp2a-'));
for (const [name, from, to] of BROKEN) {
  if (!code.includes(from)) { bad++; console.log('  FAIL ' + name + ' -- the line to break is gone'); continue; }
  const f = path.join(dir, 'broken.js');
  fs.writeFileSync(f, code.replace(from, to));
  const r = cp.spawnSync(process.execPath, [path.join(ROOT, 'erp2-actions-test.js')], { env: Object.assign({}, process.env, { ACTIONS: f }), encoding: 'utf8', timeout: 30000 });
  if (r.status === 0) { bad++; console.log('  FAIL ' + name + ' -- the test still passed'); } else console.log('  PASS caught: ' + name);
}
fs.rmSync(dir, { recursive: true, force: true });
console.log('\n' + (BROKEN.length - bad) + ' broken copies caught, ' + bad + ' missed');
process.exit(bad ? 1 : 0);
