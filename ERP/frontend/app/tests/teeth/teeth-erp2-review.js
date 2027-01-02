/* TEETH for erp2-leaving-test.js, erp2-bom-fill-test.js and erp2-access-test.js: each broken copy must make its test fail.
 *   node tests/teeth/teeth-erp2-review.js */
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const TESTS = path.join(__dirname, '..'), APP = path.join(TESTS, '..', 'src', 'app');
const PAGES = 'masters/erp2-pages.js', NAV = 'core/nav.js', STORE = 'inventory/store.js', AUTH = 'core/auth.js', SHADOW = 'core/access-shadow.js';
const MEERA = 'core/meera-bridge.js';
const BOXES = 'masters/erp2-bom-boxes.js';
const USED = [BOXES, MEERA, PAGES, NAV, STORE, AUTH, SHADOW, 'masters/master-database-edit.js', 'core/database-read.js'];
const BROKEN = [
  ['a tab opens without asking', 'leaving', NAV, 'which = erp2Stay();', ';'],
  ['a menu link asks twice', 'leaving', NAV, '{ e.preventDefault(); e.stopPropagation(); }', ';'],
  ['staying moves the page anyway', 'leaving', PAGES, '{ next: null, find: \'\', old: false, stale: false }', '{}'],
  ['a redraw asks', 'leaving', PAGES, '|| !isMoving ||', '||'],
  ['agreeing keeps the old page', 'leaving', PAGES, "Object.assign(ERP2, { frame: null, key: '' });", ''],
  ['Sign out does not look', 'leaving', AUTH, '!(await erp2MaySignOut())', 'false'],
  ['Sign out does not wait', 'leaving', PAGES, 'if (ERP2.busy) await', 'if (false) await'],
  ['the gap between read and write taken for the end', 'leaving', PAGES, 'quiet = ERP2.busy ? 0 : quiet + step;', 'quiet = ERP2_QUIET_MS;'],
  ['a fault in the check holds the person', 'leaving', PAGES, '  return true;\n}\n/** They stay', '  return false;\n}\n/** They stay'],
  ['Meera asks twice', 'leaving', MEERA, "if (typeof erp2MayGoTo === 'function' && !erp2MayGoTo('pmdb')) return true;", ''],
  ['a SKU action is not counted', 'leaving', PAGES, 'run: erp2Counted(answer.go.run)', 'run: answer.go.run'],
  ['a box size on any packing', 'bom-fill', STORE, "field === 'packMaterial' && recipePacksOther(m, r) ? 'change' : 'fill'", "'fill'"],
  ['a new SKU takes the other packing\'s size', 'bom-fill', STORE, "if (f === 'packMaterial' && recipePacksOther(out, r)) return;", ''],
  ['a zip size for a SKU with no zip', 'bom-fill', STORE, 'if (answer && m[answer] !== true)', 'if (false)'],
  ['a filled box is written over', 'bom-fill', BOXES, 'if (recSaid(value) && !recSaid(sku[field]))', 'if (recSaid(value))'],
  ['a process type for a ruffle that is not there', 'bom-fill', BOXES, 'if (sku.isRuffle === true && ', 'if (true && '],
  ['a No for the hook is overruled', 'bom-fill', BOXES, "saidNo.includes(kind + 'There')", 'false'],
  ['the SKU\'s own accessories are lost', 'bom-fill', BOXES, 'const value = had.map(line => (fullerOf(line) ? fullerOf(line).now : line)).concat(', 'const value = [].concat('],
  ['a polybag type for a box', 'bom-fill', BOXES, '&& isSamePacking ?', '?'],
  ['a No for the box is overruled', 'bom-fill', STORE, "recNorm(m.box) === 'no'", 'false'],
  ['a typed value on a second record is written over', 'bom-fill', STORE, 'const of = x.key || x.sku;', 'const of = x.sku;'],
  ['a tag line is copied as an accessory', 'bom-fill', BOXES, ".concat('tag')", ''],
  ['a unit for another quantity', 'bom-fill', BOXES, "(part !== 'unit' || isSameQuantity)", 'true'],
  ['a SKU made the old way misses the new boxes', 'bom-fill', STORE, "typeof erp2WithBomBoxes === 'function' ? erp2WithBomBoxes(out) : out, from", 'out, from'],
  ['a piping the BOM says No to is given', 'bom-fill', BOXES, "!isBomWithout('isPiping')", 'true'],
  ['an inch mark hides the BOM', 'bom-fill', STORE, '|| RECIPE_IX.noInch.get(recNoInch(k))', ''],
  ['the old screen for one tick', 'access', PAGES, 'ERP2_DATABASE_SCREENS.every(erp2MayOpen)', 'ERP2_DATABASE_SCREENS.some(erp2MayOpen)'],
  ['another way into the old screen', 'access', PAGES, 'if (!erp2On() || !erp2MayOpenOld()) return false;', 'if (!erp2On()) return false;'],
  ['the ticks not carried on the test ERP', 'access', SHADOW, 'rec.setupScreens = await ashSetupScreens(user);', ';'],
];
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'teeth-review-'));
const put = (file, code) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), code); };
const codeOf = file => fs.readFileSync(path.join(APP, file), 'utf8').replace(/\r\n/g, '\n');
USED.forEach(file => put(file, codeOf(file)));
let bad = 0;
for (const [name, test, file, from, to] of BROKEN) {
  const code = codeOf(file);
  if (!code.includes(from)) { bad++; console.log('  FAIL ' + name + ' -- the line to break is gone'); continue; }
  put(file, code.replace(from, to));
  const r = cp.spawnSync(process.execPath, [path.join(TESTS, `erp2-${test}-test.js`)], { env: Object.assign({}, process.env, { APP: dir }), encoding: 'utf8', timeout: 30000 });
  put(file, code);
  if (r.status === 0) { bad++; console.log('  FAIL ' + name + ' -- the test still passed'); } else console.log('  PASS caught: ' + name);
}
fs.rmSync(dir, { recursive: true, force: true });
console.log('\n' + (BROKEN.length - bad) + ' broken copies caught, ' + bad + ' missed');
process.exit(bad ? 1 : 0);
