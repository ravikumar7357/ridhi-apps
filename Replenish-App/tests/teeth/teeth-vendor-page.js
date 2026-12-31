/* TEETH for tests/vendor-page-test.js and tests/vendor-page-send-test.js: break the page on purpose and the suite must fail.
 *   node tests/teeth/teeth-vendor-page.js */
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const APP = path.join(__dirname, '..', '..', 'src', 'app');
const file = name => `vendors/portal/vendor-page${name}.js`;
/* [suite, file, what breaks, from, to] */
const breaks = [
  ['vendor-page', file('-rules'), 'a line with no date is late', 'const vpgPastDue = l => !!l.due && ', 'const vpgPastDue = l => '],
  ['vendor-page', file('-rules'), 'late without cloth', 'const vpgIsLate = l => vpgPastDue(l) && vpgCanSend(l);', 'const vpgIsLate = l => vpgPastDue(l);'],
  ['vendor-page', file('-rules'), 'finished lines stay pending', 'const vpgPending = l => (l.done ? 0 : ', 'const vpgPending = l => (false ? 0 : '],
  ['vendor-page', file('-rules'), 'no cap', 'if (l.isCapped && read.q > vpgClothLeft(l))', 'if (false)'],
  ['vendor-page', file('-rules'), 'every order is capped', 'if (l.isCapped && read.q > vpgClothLeft(l))', 'if (read.q > vpgClothLeft(l))'],
  ['vendor-page', file('-rules'), 'half pieces', "if (unit === 'pcs' && !Number.isInteger(q))", 'if (false)'],
  ['vendor-page', file('-rules'), 'no date passes a date range', 'return !!day && ', 'return '],
  ['vendor-page', file('-cloth'), 'names as markup', '<span class="mu">${esc(l.order)}</span></span>', '<span class="mu">${l.order}</span></span>'],
  ['vendor-page', file('-send'), 'typed words as markup', 'value="${esc(text)}"', 'value="${text}"'],
  ['vendor-page-send', file('-save'), 'challan and batches apart', 'patch[`pt_vendorChallans/', 'await ptPatch({}); patch[`pt_vendorChallans/'],
  ['vendor-page-send', file('-save'), 'extra counts at once', 'qty: split.extra, ask: true', 'qty: split.extra'],
  ['vendor-page-send', file('-save'), 'no fresh read', 'vpgSetData(fresh.data);\n  const now', 'const now'],
  ['vendor-page-send', file('-save'), 'a lost answer saves twice', 'if (vpgAlreadySaved(fresh)) return', 'if (false) return'],
  ['vendor-page-send', file('-save'), 'changed figures count as saved', 'if (signature === vpgSignature(wanted)) return', 'if (true) return'],
  ['vendor-page-send', file('-save'), 'the order of typing matters', '.map(d => [d.l.id, d.q]).sort());', '.map(d => [d.l.id, d.q]));'],
  ['vendor-page-send', file('-save'), 'the saved figures stay typed', 'vpVsRound(d.q - (done.get(d.l.id) || 0))', 'd.q'],
  ['vendor-page-send', file('-save'), 'a cancelled delivery counts as saved', 'some(b => !b.removed && ', 'some(b => '],
  ['vendor-page', file('-cloth'), 'challan unit as markup', 'esc(x.unit)', 'x.unit'],
  ['vendor-page', file('-issues'), 'issue unit as markup', 'esc(h.unit)', 'h.unit'],
  ['vendor-page', file('-words'), 'any text passes as a date', '( \\d\\d:\\d\\d)?$/', '(.*)/'],
  ['vendor-page-send', file('-save'), 'a retry takes a new number', 'if (p && p.signature === signature && !challans[p.no]) return p;', ''],
  ['vendor-page-send', file('-save'), 'a double press saves twice', 'if (VPG.busy || !wanted.length', 'if (!wanted.length'],
  ['vendor-page-send', file('-save'), 'a failed save clears the draft', 'if (saved.refused) { vpgDrawIfShown();', 'if (saved.refused) { VPG.draft = {}; vpgDrawIfShown();'],
  ['vendor-page-send', file('-save'), 'anybody may save', 'const vpgMaySave = () => vpVsCan() || vpgActing();', 'const vpgMaySave = () => true;'],
  ['vendor-page-send', file('-save'), 'cancel deletes', '/removed`] = stamp; });', '`] = null; });'],
  ['vendor-page-send', file('-save'), 'received goods can be cancelled', "!entry.lines.every(x => x.is === 'way' || x.is === 'ask')", 'false'],
  ['vendor-page-send', file('-save'), 'approved extra can be cancelled', '!b.approved && ', ''],
  ['vendor-page-send', file('-uat'), 'the UAT page never takes over', 'vpgUatShow() || vpgShowVend()', 'vpgShowVend()'],
  ['vendor-page-send', file('-uat'), 'acting outside UAT', 'vpgUatMode() && !!ME.admin &&', '!!ME.admin &&'],
  ['vendor-page-send', file('-uat'), 'UAT whatever the flag says', 'window.__UAT.on === true', 'true'],
  ['vendor-page-send', file('-cloth'), 'no question before cloth received', "askReceive: no => { VPG.card = { kind: 'receive', nos: [no] }; },", 'askReceive: no => { vpgReceiveCloth([no]); },'],
  ['vendor-page-send', file('-cloth'), 'carries on after a refusal', 'if (refused) break;', 'if (refused) continue;'],
  ['vendor-page-send', file('-issues'), 'a saved report is written again', 'if (saved) return', 'if (false) return'],
  ['vendor-page-send', file('-issues'), 'a changed report is dropped', 'otherPhotos || vpgIssueSays(saved) !== vpgIssueSays(record)', 'false'],
  ['vendor-page-send', file('-issues'), 'left-over photos are written over', 'if (photos.some(Boolean)) {', 'if (false) {'],
  ['vendor-page-send', file(''), 'notifications show old replies', "if (VPG.pop === 'notes') vpgIssuesRead();", ''],
  ['vendor-page-send', file('-cloth'), 'the list shows old replies', "if (v === 'issues') vpgIssuesRead();", ''],
  ['vendor-page-send', file(''), 'coming back shows old replies', "VPG.clothTab === 'issues') vpgIssuesRead();", "VPG.clothTab === 'never') vpgIssuesRead();"],
  ['vendor-page-send', file('-slip'), 'extra not marked on the challan', "const vpgIsExtra = x => x.is === 'ask' || x.is === 'no';", 'const vpgIsExtra = x => false;'],
  ['vendor-page-send', file('-issues'), 'more than received', 'qty.q > on.q ?', 'false ?'],
  ['vendor-page-send', file('-issues'), 'photos saved apart', 'patch[`pt_vendorIssuePhotos/', 'ptPatch({})[`pt_vendorIssuePhotos/'],
  ['vendor-page-send', file('-links'), 'the whole order is written with a date', 'await ptPatch(patch);\n}', 'await ptPatch({ [path]: order });\n}'],
  ['vendor-page-send', 'vendors/portal/vendor-portal.js', 'the first promise is overwritten', '!l.vendorDateFirst ? { vendorDateFirst: want }', 'true ? { vendorDateFirst: want }'],
];
let bad = 0;
breaks.forEach(([suite, name, what, from, to]) => {
  const src = fs.readFileSync(path.join(APP, name), 'utf8').replace(/\r\n/g, '\n');
  if (!src.includes(from)) { bad++; console.log(`  NOT FOUND  ${what}`); return; }
  const tmp = path.join(os.tmpdir(), `vendor-page-teeth-${process.pid}.js`);
  fs.writeFileSync(tmp, src.replace(from, () => to));
  const r = spawnSync(process.execPath, [path.join(__dirname, '..', suite + '-test.js')], { env: Object.assign({}, process.env, { VPG_FILE: name, VPG_SRC: tmp }), encoding: 'utf8', timeout: 60000 });
  fs.unlinkSync(tmp);
  if (r.status === 0) { bad++; console.log(`  NO TEETH   ${what}`); } else console.log(`  caught     ${what}`);
});
console.log(bad ? `\n${bad} break(s) not caught` : `\nall ${breaks.length} breaks caught`);
process.exit(bad ? 1 : 0);
