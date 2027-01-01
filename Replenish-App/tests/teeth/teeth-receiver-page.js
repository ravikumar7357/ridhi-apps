/* TEETH for tests/receiver-page-test.js and receiver-page-save-test.js: break the code on purpose and a suite must fail every time.
 *   node tests/teeth/teeth-receiver-page.js */
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const APP = path.join(__dirname, '..', '..', 'src', 'app');
const PAGE = n => `vendors/portal/receiver-page${n}.js`, PR = 'vendors/portal/printer-receive.js', FR = 'flow/flow-receive.js';
/* [suite, file, what breaks, from, to] */
const breaks = [
  ['look', PAGE(''), 'the page opens on another tab', "tab: 'orders', reqTab", "tab: 'receive', reqTab"],
  ['look', PAGE(''), 'a printer\'s link opens on another tab', "tab: 'orders', box", "tab: 'receive', box"],
  ['save', PAGE('-save'), 'a second press saves again', '!p || pending < flowR2(row.seen - before) - 0.001 || rcvLeftOnDelivery(row) < row.onDelivery - 0.001', '!p'],
  ['save', PAGE('-save'), 'more than was sent can be received', "if (total > pending + 0.001) return", 'if (false) return'],
  ['save', PAGE('-save'), 'a double click saves twice', 'async function rcvSaveTakes(plan) {\n  if (RCV.saving) return;', 'async function rcvSaveTakes(plan) {'],
  ['save', PAGE('-save'), 'saving goes on after a failure', 'if (problem) break;\n      problem = await rcvSaveRow', 'problem = await rcvSaveRow'],
  ['save', PAGE('-save'), 'a finished number still takes goods in', "fresh && fresh.status === 'Open' ? '' :", "fresh ? '' :"],
  ['save', PAGE('-save'), 'a finished entry is written without compare', 'if (await ptCas(path, fresh, next)) return', 'await ptPut(path, next); if (false) return'],
  ['save', PAGE('-save'), 'no difference is flagged', 'const flag = rcvGieDifference(fresh, rcvGieTally(rcvGieRowsCame(no)))', "const flag = ''"],
  ['save', PAGE('-save'), 'the receipt loses the gate number', 'const stamp = rcvStamp(gie, row);', 'const stamp = {};'],
  ['save', PAGE('-save'), 'an older delivery is not named', 'olderKey ? { olderKey } : {}', '{}'],
  ['save', FR, 'the rows drop the older delivery\'s key', "olderKey: String(rc.olderKey || ''),", ''],
  ['save', PAGE('-save'), 'receiving saves without asking', 'rcvConfirm(about,', '((a, b, save) => save())(about,'],
  ['save', PAGE('-save'), 'the typed figure stays after a failed reject', "RCV.take[row.key] = { got: '0',", "RCV.take[row.key] = { got: String(row.got),"],
  ['save', PAGE('-save'), 'other goods of the line stand in for a received delivery', ' || rcvLeftOnDelivery(row) < row.onDelivery - 0.001', ''],
  ['look', PAGE('-history'), 'a unit goes in as page code', '${esc(r.unit)}</b>', '${r.unit}</b>'],
  ['look', PAGE('-data'), 'a date keeps whatever follows it', "${m[4] || ''}", "${String(iso).slice(10)}"],
  ['save', PAGE('-requests'), 'anybody approves extra', '!chosen.length || !ME.admin', '!chosen.length'],
  ['save', PAGE('-requests'), 'a second reply writes over the first', "!fresh || fresh.status === 'Answered'", '!fresh'],
  ['save', FR, 'the writer drops the stamp', "via: 'printed fabric in' }, noEntry, stamp);", "via: 'printed fabric in' }, noEntry);"],
  ['save', PR, 'a reject loses the gate number', "by: ME.email || '' }, who.stamp);", "by: ME.email || '' });"],
  ['look', PAGE('-goods'), 'goods show with no gate number', "${e ? rcvGieGoods(e) : rcvGieList()}", "${rcvDeliveriesToReceive().map(rcvDelivery).join('')}${rcvGieList()}"],
  ['look', PAGE('-goods'), 'a finished number opens', "if (entry.status !== 'Open') return", 'if (false) return'],
  ['look', PAGE('-goods'), 'any delivery is on any number', "(!e.sent || String(e.sent).split(',').includes(s.no))", 'true'],
  ['look', PAGE('-goods'), 'a challan on another open number is offered here too', ' && !rcvNamedElsewhere(e, s.no);', ';'],
  ['save', PAGE('-save'), 'a delivery claimed meanwhile is still received', 'if (!rcvStillOnNumber(row)) return', 'if (false) return'],
  ['look', PAGE('-requests'), 'the problem quantity is left out', '${rcvIssueQty(x)}', ''],
  ['look', PAGE('-history'), 'received rows show another order number', 'line ? { orderNo: line.order } : {}', '{}'],
  ['look', PAGE('-goods'), 'a rejection needs no reason', 'rej.q > 0 && !reason', 'false'],
  ['look', PAGE('-goods'), 'typing over the sent figure is fine', 'total > q ?', 'false ?'],
  ['look', PAGE(''), 'the view-only account receives', "const rcvMay = () => !!(FLOW_ON && flowMay('flchl'));", 'const rcvMay = () => true;'],
  ['look', PAGE('-goods'), 'gate words go in as page code', '${esc(e.flag)}', '${e.flag}'],
  ['look', PAGE('-data'), 'lines without cloth count as late', 'rcvLeftToSend(l) > 0 && rcvClothLeft(l) > 0;', 'rcvLeftToSend(l) > 0;\n'],
  ['look', PAGE('-orders'), 'the reminder asks for lines that are not late', '&& rcvIsLate(l)).sort', ').sort'],
];
let bad = 0;
breaks.forEach(([suite, file, name, from, to]) => {
  const src = fs.readFileSync(path.join(APP, file), 'utf8').replace(/\r\n/g, '\n');
  if (!src.includes(from)) { bad++; console.log(`  NOT FOUND  ${name}`); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rcv-teeth-')), tmp = path.join(dir, path.basename(file));
  fs.writeFileSync(tmp, src.replace(from, to));
  const env = file === PR ? { PR_SRC: tmp } : file === FR ? { FR_SRC: tmp } : { RCV_DIR: dir };
  const test = suite === 'save' ? 'receiver-page-save-test.js' : 'receiver-page-test.js';
  const r = spawnSync(process.execPath, [path.join(__dirname, '..', test)], { env: Object.assign({}, process.env, env), encoding: 'utf8' });
  fs.rmSync(dir, { recursive: true, force: true });
  if (r.status === 0) { bad++; console.log(`  NO TEETH   ${name}`); } else console.log(`  caught     ${name}`);
});
console.log(bad ? `\n${bad} break(s) not caught` : `\nall ${breaks.length} breaks caught`);
process.exit(bad ? 1 : 0);
