/* Teeth for master-page.js, master-page-form.js, master-page-presence.js, master-page-bulk.js and the SKU form's rules: each break is a plausible slip; the suite must fail on every one.   node tests/teeth/teeth-master-page.js */
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const AT_ONCE = 6;
const FILES = { MDP_SRC: 'master-page.js', MDPF_SRC: 'master-page-form.js', MDPB_SRC: 'master-page-bulk.js', MDPW_SRC: 'master-page-presence.js', EDIT_SRC: 'master-database-edit.js', IMPORT_SRC: 'asin-from-amazon.js', DIALOG_SRC: '../core/edit-dialog.js' };
const sourceOf = Object.fromEntries(Object.entries(FILES).map(([key, name]) => [key, fs.readFileSync(path.join(__dirname, '../../src/app/masters', name), 'utf8')]));
const BREAKS = [
  ['MDP_SRC', 'live defaults to on', "!!window.__TEST_ERP && window.__TEST_ERP.mode !== 'live'", 'true'],
  ['MDP_SRC', 'this PC switch ignored', "if (own === '1' || own === '0') return own === '1';", ''],
  ['MDP_SRC', 'switch for everybody ignored', "if (flag === '1' || flag === '0') return flag === '1';", ''],
  ['MDP_SRC', 'a switch taken away is kept', 'else localStorage.removeItem(MDP_FLAG_KEY);', ''],
  ['MDP_SRC', 'zip count left out', "mdbZipQty(r) + ' × ' + ", ''],
  ['MDP_SRC', 'ruffle with no metres not marked', ', isWrong: true', ''],
  ['MDP_SRC', 'recipe metres not said', "(use.from === 'sku' ? '' : ' (' + use.from + ')')", "''"],
  ['MDP_SRC', 'any tick is enough', 'MDP_TICKS.every(t => !ticks.includes(t.id) || t.has(r))', 'MDP_TICKS.some(t => ticks.includes(t.id) && t.has(r))'],
  ['MDP_SRC', 'sizes sorted as words', 'numeric: true, ', ''],
  ['MDP_SRC', 'blanks first when turned round', 'if (!a.text || !b.text) return (a.text ? 0 : 1) - (b.text ? 0 : 1);', ''],
  ['MDP_SRC', 'page past the end is empty', 'Math.min(Math.max(1, wanted), pages)', 'wanted'],
  ['MDP_SRC', 'cells drawn as page code', 'esc(c.text(r))', 'c.text(r)'],
  ['MDP_SRC', 'SKU drawn as page code', '">${esc(r.sku)}</button></td>', '">${r.sku}</button></td>'],
  ['MDP_SRC', 'gone columns stay hidden', 'kept.filter(key => MDP_COLUMNS.some(c => c.key === key))', 'kept'],
  ['MDPF_SRC', "the old form is not left alone when off", "if (!mdpOn()) return cfg;", ""],
  ['MDPF_SRC', "boxes nobody placed are lost", ".concat([['Other', keys.filter(key => !placed.includes(key))]])", ""],
  ['MDPF_SRC', "a box is left out of its part", "'listingStatus', ", ""],
  ['MDPF_SRC', "hidden boxes show without their Yes", "!['', 'no'].includes(", "![''].includes("],
  ['MDPF_SRC', "nobody is asked before typing is lost", "typed() === opened || confirm(", "true || confirm("],
  ['MDPF_SRC', "an untouched form asks too", "typed() === opened || confirm(", "confirm("],
  ['MDPF_SRC', "a refusal keeps the old names", "return mdpfWords(refusal);", "return refusal || '';"],
  ['MDPF_SRC', "a refusal is lost", "return mdpfWords(refusal);", "return '';"],
  ['MDPF_SRC', "the reader is not taken to the empty box", "if (refusal) mdpfGoToBlank(values);", ""],
  ['MDPF_SRC', "noughts shown as use", ".filter(([, count]) => count > 0)", ""],
  ['MDPF_SRC', "the custom note is dropped", "note: isNew || usage ? '' : cfg.note", "note: ''"],
  ['MDPF_SRC', "star left off the needed boxes", "(MDPF_REQUIRED.includes(field.key) ? ' *' : '')", "''"],
  ['MDPF_SRC', "one of ours called a bought product", "!mdbIsReady({ manufacturer: mdpfValueOf('manufacturer') })", "false"],
  ['MDPF_SRC', "a box does not appear when its Yes is picked", "mdpfStartBucket(row || {}); mdpfShowNeeded(); });", "mdpfStartBucket(row || {}); });"],
  ['MDPF_SRC', "the list on the left does nothing", "if (jump) mdpfJump(frame, jump.dataset.mdpfjump);", ""],
  ['MDPF_SRC', "the form stays busy after a failed save", "finally { isSaving = false; }", "finally { }"],
  ['MDPF_SRC', "closing during a save says nothing", "isSaving = true;", ""],
  ['DIALOG_SRC', "the pop-up never lays the form out", "if (cfg.arrange) cfg.arrange($('ptDlgBody'));", ""],
  ['DIALOG_SRC', "Cancel does not ask the form", "if (PTD && PTD.mayClose && !PTD.mayClose()) return;", ""],
  ['EDIT_SRC', "where it is used is not handed over", "{ row: r, usage: use }", "{ row: r }"],
  ['MDPB_SRC', 'every box saved, not just the changed ones', "key !== 'sku' && !mdpbIsSame(was[key], now[key])", "key !== 'sku'"],
  ['MDPB_SRC', 'a lost value is not said', "refusal ? [refusal] : lost.map(", "refusal ? [refusal] : [].map("],
  ['MDPB_SRC', 'form refusals ignored', "isOldFault ? '' : refusal", "''"],
  ['MDPB_SRC', 'an old gap blocks everything', "isOldFault ? '' : refusal", 'refusal'],
  ['MDPB_SRC', 'recipe not used for a new SKU', 'filled = recipeFill(typed)', 'filled = { rec: typed, from: [] }'],
  ['MDPB_SRC', 'nobody else is checked for', 'if (clashes.length) throw', 'if (false) throw'],
  ['MDPB_SRC', 'a deleted SKU is written back', "if (!rec) return code + ' is not in the master any more';", "if (!rec) return '';"],
  ['MDPB_SRC', 'any change by somebody else stops the save', '!mdpbIsSame(now[key], row[key]) && !mdpbIsSame(now[key], fields[key])', 'Object.keys(row).some(k => k !== "_key" && !mdpbIsSame(now[k], row[k]))'],
  ['MDPB_SRC', 'a retry gives a new SKU a second record', 'if (!MDPB.keys.has(code)) MDPB.keys', 'MDPB.keys'],
  ['MDPB_SRC', 'the day added is left out', 'Object.assign({}, rec, { addedAt: now })', 'Object.assign({}, rec)'],
  ['MDPB_SRC', 'everything in one save', 'size + count > MDPB_PATHS_PER_SAVE', 'size === Infinity'],
  ['MDPB_SRC', 'screen keeps the old rows', 'PT.mdb = PTG.mdb;', ''],
  ['MDPB_SRC', 'no was-and-now file', '  mdpbDownloadWasAndNow(plan);\r\n', ''],
  ['MDPB_SRC', 'review draws typed text as page code', 'esc(l.after) || blank', 'l.after || blank'],
  ['MDPB_SRC', 'cloth cannot be typed when the list is missing', "cloths.length ? { kind: 'choice', choices: cloths } : { kind: 'text' }", "{ kind: 'choice', choices: cloths }"],
  ['MDPF_SRC', "going back to the saved bucket starts it again", "picked === mdbBucket(row.salesBucket) ? row.salesBucketSince || '' : dToday()", "dToday()"],
  ['EDIT_SRC', 'Edit wipes the day a SKU was added', 'const rec = mdbRecordOver(r, v, r.isCustom === true);', 'const rec = mdbRecord(v, r.isCustom === true);'],
  ['EDIT_SRC', 'what the form does not show is wiped', 'Object.assign({}, old, mdbRecord(v, isCustom))', 'Object.assign({}, mdbRecord(v, isCustom))'],
  ['EDIT_SRC', 'the record id is stored in the record', 'const { _key, ...kept } =', 'const { ...kept } ='],
  ['EDIT_SRC', 'a form without the bucket clears it', "if (v.salesBucket === undefined) return {};", ''],
  ['IMPORT_SRC', 'a moved bucket keeps the old day', "isMoved ? '' : existing.salesBucketSince", 'existing.salesBucketSince'],
  ['IMPORT_SRC', 'a blank day starts the bucket again', "isMoved ? '' : existing.salesBucketSince", "''"],
  ['IMPORT_SRC', 'a typed day in a file is overwritten', '!v.salesBucket || !isUntouched', '!v.salesBucket'],
  ['IMPORT_SRC', 'the day in a file is not read', "salesBucketSince: g('since'),", ''],
  ['IMPORT_SRC', 'an import stores blank buckets', '...(r.salesBucket ? {', '...(true ? {'],
  ['EDIT_SRC', 'a day that does not exist is taken', "return isExcelNumber || day === pdIso(typed) ? day : '';", 'return day;'],
  ['EDIT_SRC', 'words are taken as a day', "if (String(v.salesBucketSince || '').trim() && !mdbDay(v.salesBucketSince))", 'if (false)'],
  ['MDPB_SRC', 'no Bucket since in bulk edit', "{ key: 'salesBucketSince', label: 'Bucket since', kind: 'text', parent: 'Bucket' },", ''],
  ['MDPW_SRC', 'the Quality Control copy stays behind', 'if (QC.checks) QC.checks = rows;', ''],
  ['MDPW_SRC', 'an empty QC answer wipes the checks', 'if (!rows.length) throw new Error(MDPW_NO_QC);', ''],
  ['IMPORT_SRC', 'a word for a day passes on a cleared bucket', '(!!mdbDay(typed) && ', '('],
  ['IMPORT_SRC', 'a day without a bucket is dropped silently', "isNewDay && !merged.salesBucket ? 'Bucket since needs a Bucket.' : ''", "''"],
  ['IMPORT_SRC', 'a bucket cannot be cleared in a file', '!!v.salesBucketSince && mdbDay(v.salesBucketSince) !==', '!!v.salesBucketSince || mdbDay(v.salesBucketSince) !=='],
  ['MDPW_SRC', 'Refresh during the first read downloads twice', 'isRefresh = MDPW.isRefresh;', 'isRefresh = null;'],
  ['EDIT_SRC', 'review comes a day late', '.slice(0, 10) <= today', '.slice(0, 10) < today'],
  ['EDIT_SRC', 'a short month runs into the next', 'Math.min(day, lastDay.getUTCDate())', 'day'],
  ['EDIT_SRC', 'any word is taken as a bucket', "if (String(v.salesBucket || '').trim() && !mdbBucket(v.salesBucket))", 'if (false)'],
  ['EDIT_SRC', 'a day to come is taken', 'mdbDay(v.salesBucketSince) > dToday()', 'false'],
  ['EDIT_SRC', 'the bucket shows with the page off', '!mdpOn() ? [] :', ''],
  ['IMPORT_SRC', 'Import wipes the day a SKU was added', 'mdbRecordOver(existing, v,', 'mdbRecord(v,'],
  ['IMPORT_SRC', 'Import starts an unchanged bucket again', ", salesBucketSince: s(r.salesBucketSince)", ''],
  ['IMPORT_SRC', 'Import does not read the bucket', "salesBucket: g('bucket'),", ''],
  ['MDPB_SRC', 'no bucket in bulk edit', "  { key: 'salesBucket', label: 'Bucket', kind: 'choice', choices: MDB_BUCKETS },", ''],
  ['MDPW_SRC', 'no stock said while something was not read', '!!known.amazon && !known.amazon.missing.length && known.store !== undefined && known.store <= 0 && mdpwUnits(known.amazon) === 0', '!known.store && !(known.amazon && mdpwUnits(known.amazon))'],
  ['MDPW_SRC', 'a missing Amazon account is not named', 'if (missing.length)', 'if (false)'],
  ['MDPW_SRC', 'an empty store list is believed', "if (!rows.length) throw", 'if (false) throw'],
  ['MDPW_SRC', 'making shown without the QC checks', 'if (!obQcRows().length) throw', 'if (false) throw'],
  ['MDPW_SRC', 'failed orders shown as nothing in production', 'if (INPROD_ERR || !INPROD_AT) throw', 'if (false) throw'],
  ['MDPW_SRC', 'a Shopify-only account sees Amazon as 0', ' || ME.shopDataOnly', ''],
  ['MDPW_SRC', 'Refresh shows the old figures', 'if (isRefresh)', 'if (false)'],
  ['MDPW_SRC', 'old figures land after Refresh', 'if (round !== MDPW.round) return;', ''],
  ['MDPW_SRC', 'read again on every draw', 'if (MDPW.isAsked) return;', ''],
  ['MDPW_SRC', 'marks drawn as page code', '${esc(text)}</span>`;', '${text}</span>`;'],
];
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'mdp-teeth-'));
function suiteFails([file, name, from, to], i) {
  if (!sourceOf[file].includes(from)) { console.log('ANCHOR MISSING: ' + name); return Promise.resolve(false); }
  const broken = path.join(folder, i + '.js');
  fs.writeFileSync(broken, sourceOf[file].replace(from, () => to));
  return new Promise(done => spawn('node', [path.join(__dirname, '../master-page-test.js')], { env: Object.assign({}, process.env, { [file]: broken }), stdio: 'ignore' })
    .on('exit', code => { console.log((code ? 'bites   ' : 'MISSED  ') + name); done(code !== 0); }));
}
async function main() {
  let missed = 0;
  for (let i = 0; i < BREAKS.length; i += AT_ONCE) missed += (await Promise.all(BREAKS.slice(i, i + AT_ONCE).map((b, n) => suiteFails(b, i + n)))).filter(bit => !bit).length;
  fs.rmSync(folder, { recursive: true });
  console.log(missed ? missed + ' break(s) not caught' : 'all ' + BREAKS.length + ' breaks are caught');
  process.exit(missed ? 1 : 0);
}
main();
