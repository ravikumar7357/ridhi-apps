/* TEETH for tests/gate-page-test.js: break the Gate page or its database change on purpose; the suite must fail every time.
 *   node tests/gate-page-teeth.js */
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const APP = path.join(__dirname, '..', 'src', 'app', 'vendors', 'portal');
const FILES = {
  GAT_ENTRY_SRC: path.join(APP, 'gate-page-entry.js'), GAT_PAGE_SRC: path.join(APP, 'gate-page.js'), GAT_FORM_SRC: path.join(APP, 'gate-page-form.js'),
  GAT_SQL_SRC: path.join(__dirname, '..', '..', 'ERP-DB', 'changes', '015_gate_and_vendor_issue_rights.sql'),
};
/* [environment name the suite reads, what breaks, from, to] */
const breaks = [
  ['GAT_ENTRY_SRC', 'a half quantity is accepted', "GAT_WHOLE = /^\\d+$/", "GAT_WHOLE = /^[\\d.]+$/"],
  ['GAT_ENTRY_SRC', 'a taken challan is offered again', '!taken.has(s.no)', 'true'],
  ['GAT_ENTRY_SRC', 'a finished entry still holds its challan', 'e.status === GAT_STATUS_OPEN && ', ''],
  ['GAT_ENTRY_SRC', 'goods already received are offered', "x.is === 'way'", 'true'],
  ['GAT_ENTRY_SRC', 'metres and pieces are mixed', "(productOf(x).unit || 'm') === p.unit", 'true'],
  ['GAT_ENTRY_SRC', 'a design on two challans counts twice', 'names.size + sum(', 'asSent.length + sum('],
  ['GAT_ENTRY_SRC', 'hand lines still name challans', 'lines.every(l => l.filled.challan)', 'true'],
  ['GAT_ENTRY_SRC', 'the entry is not flagged Open', 'status: GAT_STATUS_OPEN, flag', "status: '', flag"],
  ['GAT_ENTRY_SRC', 'numbers repeat', 'Math.max(top, +e.no), 0) + 1', 'Math.max(top, +e.no), 0)'],
  ['GAT_ENTRY_SRC', 'a taken number is written over', 'if (!await flowClaim(', 'if (await flowClaim(`x`, entry) || !await ptPut('],
  ['GAT_ENTRY_SRC', 'a second try saves twice', 'if (landed) return landed;', ''],
  ['GAT_ENTRY_SRC', 'another PC’s challan is not checked', 'if (clash) throw', 'if (false) throw'],
  ['GAT_ENTRY_SRC', 'challans on a mixed entry are free', '[entry.sent, (entry.values || {}).invoice]', '[entry.sent]'],
  ['GAT_ENTRY_SRC', 'another printer’s entry takes the challan', ' && e.vendorCode === code', ''],
  ['GAT_ENTRY_SRC', 'mills’ invoice numbers are refused', "if (draft.kind !== 'printer') return;", ''],
  ['GAT_PAGE_SRC', 'typed words become HTML', "document.createTextNode(String(kid))", "Object.assign(document.createElement('img'), { html: String(kid) })"],
  ['GAT_PAGE_SRC', 'the flag is not shown', "entry.flag ? gatEl('small', {}, entry.flag) : ''", "''"],
  ['GAT_PAGE_SRC', 'the Gate is offered to everybody', "(!!ME.admin || ME.tabs.includes('flchl'))", 'true'],
  ['GAT_PAGE_SRC', 'coming back wipes the form', "if (GAT.screen !== 'form') gatShowHome();", 'gatShowHome();'],
  ['GAT_FORM_SRC', 'a double click saves twice', 'if (state.saving) return;', ''],
  ['GAT_FORM_SRC', 'a failed save leaves the button off', 'state.saving = form.button.disabled = false;', ''],
  ['GAT_FORM_SRC', 'the figure never turns grey', "isFilled(value) ? 'gat-filled' : false", 'false'],
  ['GAT_SQL_SRC', 'the view-only box can save', "writers := staff || ' and (' || admin || ' or ' || chl || ')';", "writers := staff || ' and (' || admin || ' or ' || chl || ' or ' || look || ')';"],
  ['GAT_SQL_SRC', 'a printer can replace its whole branch', "' and ' || creates || ' then", "' then"],
  ['GAT_SQL_SRC', 'a printer can overwrite or delete', "''/'')) is null'", "''/'')) is not null or true'"],
  ['GAT_SQL_SRC', 'a printer can write Ridhi’s reply', "and not p_new ?| array[", "or p_new ?| array["],
  ['GAT_SQL_SRC', 'a list is missed by the save engine', "(''pt_vendorIssuePhotos''", "(''pt_vendorPhotos''"],
];
let bad = 0;
breaks.forEach(([env, name, from, to]) => {
  const src = fs.readFileSync(FILES[env], 'utf8');
  if (!src.includes(from)) { bad++; console.log(`  NOT FOUND  ${name}`); return; }
  const tmp = path.join(os.tmpdir(), `gate-teeth-${process.pid}.txt`);
  fs.writeFileSync(tmp, src.replace(from, to));
  const r = spawnSync(process.execPath, [path.join(__dirname, 'gate-page-test.js')], { env: Object.assign({}, process.env, { [env]: tmp }), encoding: 'utf8', timeout: 60000 });
  fs.unlinkSync(tmp);
  if (r.status === 0) { bad++; console.log(`  NO TEETH   ${name}`); } else console.log(`  caught     ${name}`);
});
console.log(bad ? `\n${bad} break(s) not caught` : `\nall ${breaks.length} breaks caught`);
process.exit(bad ? 1 : 0);
