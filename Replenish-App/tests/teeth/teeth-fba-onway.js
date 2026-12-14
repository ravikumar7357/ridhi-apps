/* Teeth for fba-onway.js: each break is a plausible slip; the suite must fail on every one.   node tests/teeth/teeth-fba-onway.js */
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const real = path.join(__dirname, '../../src/app/inventory/fba-onway.js');
const src = fs.readFileSync(real, 'utf8');
const BREAKS = [
  ['Air days wrong', 'Air: 15', 'Air: 14'],
  ['Sea days wrong', 'Sea: 80', 'Sea: 60'],
  ['AWD given a guessed due day', "const FBO_LANE_DAYS = { Air: 15, Sea: 80 };", "const FBO_LANE_DAYS = { Air: 15, Sea: 80, AWD: 30 };"],
  ['late counted when delivered', "stage === FBO_LAST_STAGE) return 0", "false) return 0"],
  ['due today counted late', 'Math.max(0, dDiff(dueOn, today))', 'Math.max(0, dDiff(dueOn, today) + 1)'],
  ['week starts on Sunday', '(dow + 6) % FBO_DAYS_IN_WEEK', 'dow % FBO_DAYS_IN_WEEK'],
  ['returned pieces counted in a shipment', 'one.pcs += s.open', 'one.pcs += fgiNum(r.qty)'],
  ['returned pieces counted in a week', 'w.by[acct] = (w.by[acct] || 0) + s.open; w.total += s.open;', 'w.by[acct] = (w.by[acct] || 0) + fgiNum(r.qty); w.total += fgiNum(r.qty);'],
  ['waiting dispatch counted as shipped', "if (s.st !== 'shipped' || !(s.open > 0)) return;\n    const key", "if (!(s.open > 0)) return;\n    const key"],
  ['shipments split per movement', 'const key = r.fbaShipment ? String(r.fbaShipment).trim() : fgiRowId(r);', 'const key = fgiRowId(r);'],
  ['stage write skips a movement', 'ids.forEach(id => {', 'ids.slice(1).forEach(id => {'],
  ['any stage accepted', 'if (!FBO_STAGES.includes(stage)) return {};', ''],
  ['this PC switch ignored', "if (own === '1' || own === '0') return own === '1';", ''],
  ['flag ignored', "if (flag === '1' || flag === '0') return flag === '1';", ''],
  ['live defaults to on', 'return fboOnTestSite();', 'return true;'],
  ['drop-down shown to people without the right', 'if (!can) return esc(o.stage);', ''],
  ['double pick not guarded', 'if (!key || FBO.busy) return;', 'if (!key) return;'],
  ['failed save hidden', "$('fbaMsg').className = 'err';", "$('fbaMsg').className = 'muted';"],
  ['rows changed in place', 'Object.assign({}, r, fields)', 'Object.assign(r, fields)'],
  ['last week change taken from the week before', 'fboChangeWords(w.total, weeks[1].total)', 'fboChangeWords(w.total, weeks[2].total)'],
];
let missed = 0;
for (const [name, from, to] of BREAKS) {
  if (!src.includes(from)) { console.log('ANCHOR MISSING: ' + name); missed++; continue; }
  const f = path.join(os.tmpdir(), 'fbo-break.js');
  fs.writeFileSync(f, src.replace(from, to));
  const r = cp.spawnSync('node', [path.join(__dirname, '../fba-onway-test.js')], { env: Object.assign({}, process.env, { FBO_SRC: f }), encoding: 'utf8' });
  const bit = r.status !== 0;
  if (!bit) missed++;
  console.log((bit ? 'bites   ' : 'MISSED  ') + name);
}
console.log(missed ? missed + ' break(s) not caught' : 'all ' + BREAKS.length + ' breaks are caught');
process.exit(missed ? 1 : 0);
