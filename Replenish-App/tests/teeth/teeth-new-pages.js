/* TEETH for tests/page-switches-test.js and tests/vendor-lines-test.js: break the code on purpose and the suite must fail every time.
 *   node tests/teeth/teeth-new-pages.js */
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const APP = path.join(__dirname, '..', '..', 'src', 'app');
const SWITCHES = 'vendors/portal/page-switches.js', READER = 'vendors/portal/vendor-lines.js', GATE = 'vendors/portal/gate-page.js';
/* [suite, environment name the suite reads, file, what breaks, from, to] */
const breaks = [
  ['page-switches', 'PSW_SRC', SWITCHES, 'a switch is on by default', "localStorage.getItem(name + 'Last') === '1'", "localStorage.getItem(name + 'Last') !== '0'"],
  ['page-switches', 'PSW_SRC', SWITCHES, 'this PC is ignored', "if (own === '1' || own === '0') return own === '1';", ''],
  ['page-switches', 'PSW_SRC', SWITCHES, 'any flag value turns a page on', 'flags[name] === true', 'flags[name]'],
  ['page-switches', 'PSW_SRC', SWITCHES, 'switched off still touches the page', 'if (!vpgOn() && !rcvOn()) return false;', ''],
  ['page-switches', 'PSW_SRC', SWITCHES, 'a printer gets the receiver\'s page', "return vpgOn() ? 'vendor' : '';", "return rcvOn() ? 'receiver' : '';"],
  ['page-switches', 'PSW_SRC', SWITCHES, 'everybody gets the receiver\'s page', 'flowVpMayLook() && rcvOn()', 'rcvOn()'],
  ['page-switches', 'GAT_SRC', GATE, 'the Gate is offered to everybody', "(!!ME.admin || ME.tabs.includes('flchl'))", 'true'],
  ['page-switches', 'AUTH_SRC', 'core/auth.js', 'the flags are not kept', 'pswSaveFlags(d);', ''],
  ['page-switches', 'NAV_SRC', 'core/nav.js', 'the Gate is never drawn', "if (which === 'gate') gatRender();", ''],
  ['page-switches', 'VP_SRC', 'vendors/portal/vendor-portal.js', 'today\'s screen draws over the new page', 'pswShowVend()) return;', 'pswShowVend()) {}'],
  ['vendor-lines', 'VLN_SRC', READER, 'a printer sees held-back and cancelled orders', 'flowVpHoldApply(vpVisible(vpPortalRows(orders)))', 'flowVpHoldApply(orders)'],
  ['vendor-lines', 'VLN_SRC', READER, 'gated lines show in full to the printer', 'flowVpHoldApply(vpVisible(vpPortalRows(orders)))', 'vpVisible(vpPortalRows(orders))'],
  ['vendor-lines', 'VLN_SRC', READER, 'cancelled lines are listed', '.filter(row => !row.l.cancelled)', ''],
  ['vendor-lines', 'VLN_SRC', READER, 'the office sees cancelled orders', "o.status !== 'Cancelled' && ", ''],
  ['vendor-lines', 'VLN_SRC', READER, 'running cloth is counted in pieces', "return run ? product : Object.assign(product, { unit: 'pcs' });", "return Object.assign(product, { unit: 'pcs' });"],
  ['vendor-lines', 'VLN_SRC', READER, 'received is left out', 'let toReceive = vpRecvOf(l, o).qty;', 'let toReceive = 0;'],
  ['vendor-lines', 'VLN_SRC', READER, 'a receipt ignores the delivery it names', 'on: d.day }, d.delivery)', 'on: d.day })'],
  ['vendor-lines', 'VLN_SRC', READER, 'a printer reads no delivery off the order', '(receipts || vlnSummaryReceipts(o))', '(receipts || [])'],
  ['vendor-lines', 'VLN_SRC', READER, 'a delivery with no challan cannot be matched', 'batch.challan || vlnOlderNo(code, vlnIndiaStamp(batch.at))', 'batch.challan'],
  ['vendor-lines', 'VLN_SRC', READER, 'a reject ignores the delivery it names', 'r.q = take(r.q, r.facts, r.delivery);', ''],
  ['vendor-lines', 'VLN_SRC', READER, 'sending makes a challan arrive', 'if (c.received) return true;', 'if (c.received || pclPrinterSent(o, o.lines && Object.values(o.lines)[0])) return true;'],
  ['vendor-lines', 'VLN_SRC', READER, 'back before the progress lists the challan', '.some(x => x.no === c.no) && flowProgBack', '.length >= 0 && flowProgBack'],
  ['vendor-lines', 'VLN_SRC', READER, 'goods received with no entry vanish', 'addRest(take(toReceive, facts), facts);', 'take(toReceive, facts);'],
  ['vendor-lines', 'VLN_SRC', READER, 'rejected goods still count as sent', "facts: { is: 'rej',", "facts: { is: 'way',"],
  ['vendor-lines', 'VLN_SRC', READER, 'struck-off batches are listed', '.filter(b => !b.removed);', ';'],
  ['vendor-lines', 'VLN_SRC', READER, 'times are world time', 'ms + 330 * 60000', 'ms'],
  ['vendor-lines', 'VLN_SRC', READER, 'unconfirmed cloth counts', 'found.filter(f => f.arrived)', 'found'],
  ['vendor-lines', 'VLN_SRC', READER, 'cancelled challans count', 'if (!c || c.cancelled) return null;', 'if (!c) return null;'],
  ['vendor-lines', 'VLN_SRC', READER, 'a shared copy is counted twice', '/ (sharing[flowKey(x.orderNo, x.sku)] || 1)', ''],
  ['vendor-lines', 'VLN_SRC', READER, 'unread copies lift the cap', 'if (!copies) return { cloth: 0, isCapped: true };', 'if (!copies) return { cloth: qty, isCapped: false };'],
  ['vendor-lines', 'VLN_SRC', READER, 'half-read copies are trusted', 'PCL.read === VP.code ? PCL.rows : null', 'PCL.rows'],
];
let bad = 0;
breaks.forEach(([suite, env, file, name, from, to]) => {
  const src = fs.readFileSync(path.join(APP, file), 'utf8');
  if (!src.includes(from)) { bad++; console.log(`  NOT FOUND  ${name}`); return; }
  const tmp = path.join(os.tmpdir(), `new-pages-teeth-${process.pid}.js`);
  fs.writeFileSync(tmp, src.replace(from, to));
  const r = spawnSync(process.execPath, [path.join(__dirname, '..', suite + '-test.js')], { env: Object.assign({}, process.env, { [env]: tmp }), encoding: 'utf8' });
  fs.unlinkSync(tmp);
  if (r.status === 0) { bad++; console.log(`  NO TEETH   ${name}`); } else console.log(`  caught     ${name}`);
});
console.log(bad ? `\n${bad} break(s) not caught` : `\nall ${breaks.length} breaks caught`);
process.exit(bad ? 1 : 0);
