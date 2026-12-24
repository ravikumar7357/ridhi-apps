/* ================= MASTER DATABASE PAGE: BULK EDIT =================
 * Import > Bulk edit (Ravi, 23 Dec 2026: "an excel sheet format where we can work on the master data", "check, then save all", "add new
 * skus"): the whole master as an Excel-like sheet, one review, one save. The sheet itself is Univer's free edition, built outside this
 * repo (bulk-edit-sheet) into public/vendor/bulk-edit-sheet; it is about 12 MB, so it is loaded only when Bulk edit is opened.
 * A change is checked by the SKU form's own rules (mdbValidate) and written as the form would write it (mdbRecord), but ONLY the fields that
 * really change are saved, so somebody else's work on the same SKU is not written over. A new SKU takes its recipe, as in the form.
 * WHEN SOMETHING GOES WRONG: loud, always. One wrong cell stops the whole save. Just before saving the master is read afresh: a SKU
 * somebody else changed or deleted meanwhile stops the save and is named. A save that breaks off says how many SKUs were saved, and
 * pressing Save again carries on: a new SKU keeps its record id, so it is never added twice.
 * WAY BACK: a "was and now" file downloads before the first change is written, and each save is in the change history. */
const MDPB_SHEET_JS = '/vendor/bulk-edit-sheet/bulk-edit-sheet.js', MDPB_SHEET_CSS = '/vendor/bulk-edit-sheet/bulk-edit-sheet.css';
const MDPB_LISTED = 200;                    // lines shown in the review; the counts above them cover everything
const MDPB_NAMED = 5;                       // SKUs named in a message before it says "and N more"
const MDPB_PATHS_PER_SAVE = 50;             // the change history keeps the first 50 paths of a save (core/history.js auditLog)
const MDPB_SAVE_MS = 60000;
const MDPB_COUNT_MS = 500;                  // the running count waits until typing stops
const MDPB = { sheet: null, plan: null, rows: [], notes: [], keys: new Map(), timer: 0, code: null, behind: [] };

/* ---- the columns of the sheet: every box of the SKU form ---- */
const MDPB_YES_NO = ['Yes', 'No'];
/* parent: the box that must be Yes for this one to be kept (mdbRecord drops a zip size when Zip is No). */
const MDPB_COLUMNS = [
  { key: 'sku', label: 'SKU', kind: 'text', isCode: true, width: 170 },
  { key: 'articleType', label: 'Category', kind: 'text' }, { key: 'subtype', label: 'Sub category', kind: 'text', width: 180 },
  { key: 'color', label: 'Colour / Design name', kind: 'text', width: 170 }, { key: 'size', label: 'Size', kind: 'text', width: 90 },
  { key: 'brand', label: 'Brand', kind: 'text', width: 90 }, { key: 'fabric', label: 'Fabric', kind: 'cloth' },
  { key: 'consumption', label: 'Consumption (m)', kind: 'number' }, { key: 'packOf', label: 'Pack of', kind: 'text', width: 90 },
  { key: 'cuttingRequired', label: 'Cutting required', kind: 'choice', choices: MDPB_YES_NO, isNeeded: true },
  { key: 'isZip', label: 'Zip', kind: 'yesno', width: 80 }, { key: 'chainLength', label: 'Zip size (in)', kind: 'number', parent: 'Zip' },
  { key: 'zipQty', label: 'Zips per piece', kind: 'number', parent: 'Zip' },
  { key: 'isRuffle', label: 'Ruffle', kind: 'yesno', width: 80 }, { key: 'ruffleMeters', label: 'Ruffle metres', kind: 'number', parent: 'Ruffle' },
  { key: 'ruffleFabric', label: 'Ruffle fabric', kind: 'cloth', parent: 'Ruffle' },
  { key: 'isPiping', label: 'Piping dori', kind: 'yesno', width: 100 }, { key: 'pipingMeters', label: 'Piping dori metres', kind: 'number', parent: 'Piping dori' },
  { key: 'pipingFabric', label: 'Piping fabric', kind: 'cloth' },
  { key: 'fillerFabricRequired', label: 'Filler', kind: 'yesno', width: 80 }, { key: 'standardFillingQty', label: 'Filling qty', kind: 'number', parent: 'Filler' },
  { key: 'packType', label: 'Packing', kind: 'choice', choices: ['Polythene', 'Box'] }, { key: 'packMaterial', label: 'Polythene / box used', kind: 'text', width: 170 },
  { key: 'manufacturer', label: 'Made by', kind: 'text' }, { key: 'asin', label: 'ASIN', kind: 'text' }, { key: 'parentAsin', label: 'Parent ASIN', kind: 'text' },
  { key: 'listingStatus', label: 'Listing status', kind: 'choice', choices: MDB_LISTING.filter(Boolean) },
  { key: 'salesBucket', label: 'Bucket', kind: 'choice', choices: MDB_BUCKETS }, { key: 'salesBucketSince', label: 'Bucket since', kind: 'text', parent: 'Bucket' },
  { key: 'inventoryValuationPrice', label: 'Valuation price', kind: 'number' },
  { key: 'printMode', label: 'Printing', kind: 'choice', choices: Object.values(MDP_PRINT_WORDS) },
  { key: 'embThreadNo', label: 'Embroidery thread no.', kind: 'text' }, { key: 'imageUrl', label: 'Image link', kind: 'text', width: 220 },
  ...MDPP_BOXES.map(({ key, label }) => ({ key, label, kind: 'text', width: 200 })),
];
/** Cloth is picked from the Fabric Type master, as in the form; with that list not read, nothing could be picked, so it is typed. */
function mdpbSheetColumns() {
  const cloths = cutFabrics().map(String), cloth = cloths.length ? { kind: 'choice', choices: cloths } : { kind: 'text' };
  return MDPB_COLUMNS.map(column => Object.assign({ width: 130 }, column, column.kind === 'cloth' ? cloth : {}));
}

/** A record in the sheet's words: Yes or blank, and Cutting required always Yes or No. */
function mdpbCells(rec) {
  return Object.fromEntries(MDPB_COLUMNS.map(({ key, kind }) => [key, mdpbWord(rec[key], key, kind)]));
}
function mdpbWord(value, key, kind) {
  if (key === 'cuttingRequired') return value ? 'Yes' : 'No';
  if (key === 'printMode') return MDP_PRINT_WORDS[value] || '';
  return kind === 'yesno' ? (value ? 'Yes' : '') : mdpText(value);
}
const mdpbRecordOf = row => mdbRecordOver(row, mdbFormOf(row), row.isCustom === true);
function mdpbTables(rows) {
  const columns = mdpbSheetColumns();
  return [
    { id: 'skus', name: 'SKUs', columns, rows: rows.map(row => ({ code: row.sku, cells: Object.assign(mdpbCells(mdpbRecordOf(row)), { sku: row.sku }) })) },
    { id: 'new', name: 'New SKUs', isNew: true, columns: columns.map(c => Object.assign({}, c, { isNeeded: false })), rows: [] },
  ];
}

/* ---- from what was typed to what would be saved ---- */
/** The sheet's changes as the SKU form would hold them. */
function mdpbForm(changes) {
  const kindOf = new Map(MDPB_COLUMNS.map(c => [c.key, c.kind]));
  return Object.fromEntries(changes.map(({ key, after }) => [key, kindOf.get(key) === 'yesno' ? (after === 'Yes' ? 'yes' : 'no') : key === 'cuttingRequired' ? after.toLowerCase() : after]));
}
/** The whole save, worked out before anything is written: { problems, edits, added }. Nothing here writes. */
function mdpbPlan(review, rows) {
  const byCode = new Map(rows.map(row => [row.sku, row])), changesOf = new Map();
  review.changes.forEach(change => changesOf.set(change.code, (changesOf.get(change.code) || []).concat(change)));
  const edits = [...changesOf].map(([code, changes]) => mdpbEditPlan(byCode.get(code), changes)), added = review.added.map(mdpbNewPlan);
  return { problems: review.problems.concat(edits.flatMap(e => e.problems), added.flatMap(a => a.problems)), added, edits: edits.filter(e => Object.keys(e.fields).length) };
}
function mdpbEditPlan(row, changes) {
  const oldForm = mdbFormOf(row), form = mdbMerge(mdpbForm(changes), row);
  const was = mdpbRecordOf(row), now = mdbRecordOver(row, form, row.isCustom === true);
  const refusal = mdbValidate(form, row.sku), isOldFault = refusal === mdbValidate(oldForm, row.sku);     // an old gap does not block work on the SKU's other boxes
  const fields = Object.fromEntries(Object.keys(now).filter(key => key !== 'sku' && !mdpbIsSame(was[key], now[key])).map(key => [key, now[key]]));
  return { row, code: row.sku, fields, lines: mdpbLines(was, now), problems: mdpbProblems(row.sku, isOldFault ? '' : refusal, changes, now) };
}
function mdpbNewPlan({ code, changes }) {
  const form = Object.assign({ sku: code }, mdpbForm(changes)), typed = mdbRecord(form, false), filled = recipeFill(typed);
  return { code: typed.sku, rec: filled.rec, lines: mdpbFilledLines(filled.rec), recipeLabels: mdpbLabels(filled.from),
    problems: mdpbProblems(code, mdbValidate(form, ''), changes, typed) };
}
const mdpbIsSame = (a, b) => JSON.stringify(a == null || a === '' ? null : a) === JSON.stringify(b == null || b === '' ? null : b);
const mdpbLabels = keys => MDPB_COLUMNS.filter(c => keys.includes(c.key)).map(c => c.label);
/** What the review lists: every box that ends up different, those that follow from another (Zip No empties its size) too. */
function mdpbLines(was, now) {
  const before = mdpbCells(was), after = mdpbCells(now);
  return MDPB_COLUMNS.filter(c => !c.isCode && before[c.key] !== after[c.key]).map(c => ({ key: c.key, label: c.label, before: before[c.key], after: after[c.key] }));
}
function mdpbFilledLines(rec) {
  const cells = mdpbCells(rec);
  return MDPB_COLUMNS.filter(c => !c.isCode && cells[c.key]).map(c => ({ key: c.key, label: c.label, before: '', after: cells[c.key] }));
}
function mdpbProblems(code, refusal, changes, rec) {
  const cells = mdpbCells(rec), columns = new Map(MDPB_COLUMNS.map(c => [c.key, c]));
  const lost = changes.filter(({ key, after }) => after !== '' && (key === 'cuttingRequired' ? cells[key] !== after : cells[key] === ''));
  return (refusal ? [refusal] : lost.map(({ key, label }) => (key === 'cuttingRequired' ? 'Cutting required cannot be Yes: Made by says it is bought finished.' : `${label} would not be kept. ${key === 'salesBucketSince' ? 'Pick a Bucket' : `Set ${columns.get(key).parent || label} to Yes`} first.`)))
    .map(text => ({ say: code + ': ' + text }));
}

/* ---- saving ---- */
/** What stops the save because the master moved on while the sheet was open, as sentences. fresh = the master as the database holds it now. */
function mdpbClashes(plan, fresh) {
  const codes = new Map(Object.entries(fresh).map(([key, rec]) => [obUC(rec && rec.sku), key]));
  const edits = plan.edits.map(edit => mdpbEditClash(edit, fresh[edit.row._key])).filter(Boolean);
  return edits.concat(plan.added.filter(a => codes.has(a.code) && codes.get(a.code) !== MDPB.keys.get(a.code)).map(a => a.code + ' was added by somebody else'));
}
function mdpbEditClash({ row, code, fields }, rec) {
  if (!rec) return code + ' is not in the master any more';
  const now = mdbYnFix(rec), moved = Object.keys(fields).filter(key => !mdpbIsSame(now[key], row[key]) && !mdpbIsSame(now[key], fields[key]));
  return moved.length ? `${code}: ${mdpbLabels(moved).join(', ') || moved.join(', ')} was changed by somebody else` : '';
}
function mdpbKeyFor(code) {
  if (!MDPB.keys.has(code)) MDPB.keys.set(code, 'mdb_' + Date.now() + '_' + crypto.randomUUID().slice(0, 8));
  return MDPB.keys.get(code);
}
/** One entry per SKU: the paths to write, and the row the screen then shows. */
function mdpbWrites(plan, now) {
  const edits = plan.edits.map(({ row, fields }) => ({ paths: Object.fromEntries(Object.entries(fields).map(([key, value]) => ['pt_masterDB/' + row._key + '/' + key, value])), key: row._key, row: Object.assign({}, row, fields) }));
  const added = plan.added.map(({ code, rec }) => {
    const key = mdpbKeyFor(code), whole = Object.assign({}, rec, { addedAt: now });     // the day it is added starts its new-product shoot pieces (fg-photoshoot.js)
    return { paths: { ['pt_masterDB/' + key]: whole }, key, row: Object.assign({ _key: key }, whole) };
  });
  return edits.concat(added);
}
/** Saves of up to 50 paths each, never splitting a SKU between two. */
function mdpbBatches(writes) {
  const batches = [];
  let size = Infinity;
  for (const write of writes) {
    const count = Object.keys(write.paths).length;
    if (size + count > MDPB_PATHS_PER_SAVE) { batches.push([]); size = 0; }
    batches[batches.length - 1].push(write);
    size += count;
  }
  return batches;
}
async function mdpbSaveAll(plan, onProgress) {
  const clashes = mdpbClashes(plan, (await ptGetFresh('pt_masterDB')) || {});
  if (clashes.length) throw new Error(`Nothing was saved. ${mdpbNamed(clashes)}. Close Bulk edit, press Refresh and do it again on the new figures.`);
  mdpbDownloadWasAndNow(plan);
  const writes = mdpbWrites(plan, new Date().toISOString());
  let done = 0;
  for (const batch of mdpbBatches(writes)) {
    try { await ptPatch(Object.assign({}, ...batch.map(w => w.paths)), { timeoutMs: MDPB_SAVE_MS }); }
    catch (e) { throw new Error(`Stopped after ${nf(done)} of ${nf(writes.length)} SKUs: ${e.message || e} Press Save again to carry on.`); }
    mdpbPutInMaster(batch);
    done += batch.length;
    onProgress(done, writes.length);
  }
}
function mdpbPutInMaster(batch) {
  const saved = new Map(batch.map(w => [w.key, w.row])), have = PTG.mdb || [], known = new Set(have.map(row => row._key));
  PTG.mdb = have.map(row => saved.get(row._key) || row).concat(batch.filter(w => !known.has(w.key)).map(w => w.row));
  PT.mdb = PTG.mdb;                         // one array, two names, as ensurePmdb keeps them
}
function mdpbDownloadWasAndNow(plan) {
  const lines = plan.edits.concat(plan.added).flatMap(({ code, lines: boxes, rec }) => boxes.map(b => [code, rec ? 'New SKU' : 'Changed', b.label, b.before, b.after]));
  ptDownload('bulk-edit-was-and-now', [['SKU', 'What', 'Column', 'Was', 'Now']].concat(lines).map(line => line.map(csvCell).join(',')));
}
const mdpbNamed = list => list.slice(0, MDPB_NAMED).join('; ') + (list.length > MDPB_NAMED ? `; and ${nf(list.length - MDPB_NAMED)} more` : '');
const mdpbCount = (n, one) => nf(n) + ' ' + one + (n === 1 ? '' : 's');
const mdpbSavingText = plan => [plan.added.length && mdpbCount(plan.added.length, 'new SKU'),
  plan.edits.length && mdpbCount(plan.edits.reduce((n, e) => n + e.lines.length, 0), 'change') + ' in ' + mdpbCount(plan.edits.length, 'SKU')].filter(Boolean).join(' and ');

/* ---- the window ---- */
const MDPB_WINDOW = `
<dialog id="mdpBulk" class="mdp-bulk" aria-labelledby="mdpBulkTitle">
  <div class="mdp-bulkhead"><b id="mdpBulkTitle">Bulk edit</b><span class="mdp-key">Changed</span><span class="mdp-key mdp-wrong">Wrong</span><span id="mdpBulkSay" role="status"></span>
    <button id="mdpBulkNew" type="button" class="ghost">+ Add new SKUs</button><button id="mdpBulkClose" type="button" class="ghost">Close</button><button id="mdpBulkReview" type="button">Review and save</button></div>
  <div id="mdpBulkBox" class="mdp-bulkbox"></div>
</dialog>
<dialog id="mdpReview" class="mdp-ask mdp-askwide" aria-labelledby="mdpReviewTitle"><h3 id="mdpReviewTitle">Check before saving</h3><div id="mdpReviewBody" class="mdp-askbody"></div>
  <p id="mdpReviewMsg" role="status"></p><div class="mdp-askfoot"><button id="mdpReviewBack" type="button" class="ghost">Back to the sheet</button><button id="mdpReviewSave" type="button">Save</button></div></dialog>
<dialog id="mdpLeave" class="mdp-ask" aria-labelledby="mdpLeaveTitle"><h3 id="mdpLeaveTitle">Close without saving?</h3><p id="mdpLeaveText"></p>
  <div class="mdp-askfoot"><button id="mdpLeaveStay" type="button" class="ghost">Keep editing</button><button id="mdpLeaveGo" type="button">Throw changes away</button></div></dialog>`;
const MDPB_WINDOW_IDS = ['mdpBulk', 'mdpReview', 'mdpLeave'];
function mdpbDrawWindowOnce() {
  if ($('mdpBulk')) return;
  document.body.insertAdjacentHTML('beforeend', MDPB_WINDOW);
  $('mdpBulkReview').onclick = mdpbShowReview;
  $('mdpBulkNew').onclick = mdpbAddNewSkus;
  $('mdpBulkClose').onclick = mdpbAskClose;
  $('mdpReviewBack').onclick = () => mdpbBackToSheet('mdpReview');
  $('mdpReviewSave').onclick = mdpbSave;
  $('mdpReviewBody').onclick = e => { const b = e.target.closest('[data-mdpgoto]'); if (b) mdpbShowCell(MDPB.plan.problems[Number(b.dataset.mdpgoto)]); };
  $('mdpLeaveStay').onclick = () => mdpbBackToSheet('mdpLeave');
  $('mdpLeaveGo').onclick = () => { $('mdpLeave').close(); mdpbClose(); };
  for (const id of ['mdpReview', 'mdpLeave']) $(id).addEventListener('cancel', e => { e.preventDefault(); if (!$('mdpReviewBack').disabled) mdpbBackToSheet(id); });     // Esc; not while saving
}
/** The page behind is put away, Meera's button with it. The window is not a modal dialog on purpose: the sheet draws its own menus beside
 *  it, and a modal would hide them. */
function mdpbShowWindow() {
  MDPB.behind = [...document.body.children].filter(el => !MDPB_WINDOW_IDS.includes(el.id) && !el.inert);
  MDPB.behind.forEach(el => { el.inert = true; el.classList.add('mdp-behind'); });
  document.documentElement.classList.add('mdp-still');
  $('mdpBulk').open = true;
  window.addEventListener('beforeunload', mdpbWarnBeforeLeaving);
}
function mdpbClose() {
  clearTimeout(MDPB.timer);
  if (MDPB.sheet) MDPB.sheet.close();
  Object.assign(MDPB, { sheet: null, plan: null, rows: [], notes: [], keys: new Map() });
  $('mdpBulkBox').textContent = '';
  $('mdpBulk').open = false;
  window.removeEventListener('beforeunload', mdpbWarnBeforeLeaving);
  document.documentElement.classList.remove('mdp-still');
  MDPB.behind.forEach(el => { el.inert = false; el.classList.remove('mdp-behind'); });
  MDPB.behind = [];
}
function mdpbWarnBeforeLeaving(event) {
  if (MDPB.sheet && (window.BulkEditSheet.hasTyped(MDPB.sheet.review()) || MDPB.sheet.isTyping())) event.preventDefault();
}
const mdpbSay = text => { $('mdpBulkSay').textContent = text; };
const mdpbSetButtons = isOff => ['mdpBulkReview', 'mdpBulkNew', 'mdpBulkClose'].forEach(id => { $(id).disabled = isOff; });

/** One download however often it is clicked, tried again after a failure. */
function mdpbLoadSheet() {
  if (!MDPB.code) MDPB.code = mdpbFetchSheet().catch(e => { MDPB.code = null; throw e; });
  return MDPB.code;
}
/* Both files or nothing: without its styles the sheet opens as a heap of loose buttons. */
async function mdpbFetchSheet() {
  const files = [Object.assign(document.createElement('link'), { rel: 'stylesheet', href: MDPB_SHEET_CSS }), Object.assign(document.createElement('script'), { src: MDPB_SHEET_JS })];
  const arrived = Promise.all(files.map(file => new Promise((done, failed) => { file.onload = done; file.onerror = () => failed(new Error('Bulk edit: ' + (file.src || file.href) + ' did not load')); })));
  document.head.append(...files);
  try { await arrived; } catch (e) { files.forEach(file => file.remove()); throw e; }
}

async function mdpOpenBulk() {
  if (!mdbCanEdit()) { $('ptmMsg').className = 'err'; $('ptmMsg').textContent = MDB_NO_EDIT; return; }
  mdpbDrawWindowOnce();
  if ($('mdpBulk').open) return;
  mdpbShowWindow();
  mdpbSetButtons(true);
  mdpbSay('Opening the sheet…');
  try {
    await mdpbLoadSheet();
    mdpbOpenSheet();
    mdpbSay(MDPB.notes.join(' ') || 'No changes yet.');
  } catch (e) {
    console.error('Bulk edit could not open.', e);
    mdpbSay('The sheet could not open, and nothing was changed. Close this window and try again.');
  }
  mdpbSetButtons(false);
  for (const id of ['mdpBulkReview', 'mdpBulkNew']) $(id).disabled = !MDPB.sheet;
}
function mdpbOpenSheet() {
  MDPB.rows = (PT.mdb || []).map(row => Object.assign({}, row));      // as they were when the sheet opened: what somebody else changes later is seen against this
  const { tables, notes } = window.BulkEditSheet.workableTables(mdpbTables(MDPB.rows));
  MDPB.notes = notes;
  MDPB.sheet = window.BulkEditSheet.openSheet({ container: 'mdpBulkBox', tables, onChange: mdpbRecountSoon,
    onCodeEdit: () => mdpbSay('SKU codes are not typed over here. For a new SKU press Add new SKUs; to change a code, Import > Change SKU.') });
  MDPB.sheet.takeKeyboard();
}
function mdpbRecountSoon() {
  clearTimeout(MDPB.timer);
  MDPB.timer = setTimeout(() => { if (MDPB.sheet) mdpbSay(window.BulkEditSheet.countText(MDPB.sheet.review())); }, MDPB_COUNT_MS);
}
function mdpbAddNewSkus() {
  const { isThere } = MDPB.sheet.startNewSku();
  MDPB.sheet.takeKeyboard();
  mdpbSay(isThere ? 'One new SKU per row: SKU, Category, Sub category, Colour and Size are needed. The recipe fills what you leave blank.' : 'The New SKUs sheet was removed. Press Ctrl+Z until it is back.');
}

/* ---- the review, then the save ---- */
async function mdpbShowReview() {
  mdpbSetButtons(true);                     // Close too: leaving halfway through a check would open its review over the page
  try {
    mdpbSay('Checking…');
    await MDPB.sheet.settle();
    const review = MDPB.sheet.review();
    MDPB.plan = Object.assign(mdpbPlan(review, MDPB.rows), { leftOut: review.leftOut });
    mdpbSay(window.BulkEditSheet.countText(review));
    mdpbDrawReview(MDPB.plan);
  } catch (e) {
    console.error('Bulk edit could not be checked.', e);
    mdpbSay('The sheet could not be checked, so nothing was saved. Press Review and save again.');
    MDPB.sheet.takeKeyboard();
  }
  mdpbSetButtons(false);
}
function mdpbDrawReview(plan) {
  const saving = plan.problems.length ? '' : mdpbSavingText(plan);
  $('mdpReviewBody').innerHTML = plan.problems.length ? mdpbProblemsHtml(plan.problems) : mdpbPlanHtml(plan, saving);
  $('mdpReviewMsg').textContent = '';
  $('mdpReviewSave').disabled = !saving;
  $('mdpReviewSave').textContent = saving ? 'Save ' + saving : 'Save';
  $('mdpReview').showModal();
}
const mdpbMoreHtml = (total, what) => (total > MDPB_LISTED ? `<p class="muted">Showing the first ${nf(MDPB_LISTED)} of ${mdpbCount(total, what)}.</p>` : '');
function mdpbProblemsHtml(problems) {
  const line = (p, i) => `<li><span>${esc(p.say)}</span>${p.tableId ? `<button type="button" class="ghost mdp-small" data-mdpgoto="${i}">Show the cell</button>` : ''}</li>`;
  return `<p class="err">Fix ${mdpbCount(problems.length, 'thing')} first. Nothing is saved until every one is right.</p><ul class="mdp-problems">${problems.slice(0, MDPB_LISTED).map(line).join('')}</ul>` + mdpbMoreHtml(problems.length, 'problem');
}
function mdpbPlanHtml(plan, saving) {
  const notes = MDPB.notes.concat(plan.leftOut).map(text => `<p class="muted">${esc(text)}</p>`).join('');
  if (!saving) return '<p>Nothing has changed, so there is nothing to save.</p>' + notes;
  return notes + (plan.added.length ? mdpbNewHtml(plan.added) : '') + (plan.edits.length ? mdpbEditsHtml(plan.edits) : '') + '<p class="muted">A file of what each box was and will be downloads when you save.</p>';
}
const mdpbTableHtml = (heads, rows) => `<div class="mdp-wide"><table class="mdp-changes"><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(cells => `<tr>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
function mdpbNewHtml(added) {
  const row = a => [esc(a.code), a.lines.map(l => esc(l.label + ': ' + l.after)).join(' · '), a.recipeLabels.length ? esc(a.recipeLabels.join(', ')) : '<span class="muted">nothing</span>'];
  return `<p><b>${mdpbCount(added.length, 'new SKU')} will be added.</b></p>` + mdpbTableHtml(['New SKU', 'Will be saved', 'Taken from its recipe'], added.slice(0, MDPB_LISTED).map(row)) + mdpbMoreHtml(added.length, 'new SKU');
}
function mdpbEditsHtml(edits) {
  const lines = edits.flatMap(e => e.lines.map(l => Object.assign({ code: e.code }, l))), cleared = lines.filter(l => l.after === '').length, blank = '<span class="muted">blank</span>';
  return `<p><b>${mdpbCount(lines.length, 'change')} in ${mdpbCount(edits.length, 'SKU')}.</b> ${window.BulkEditSheet.changesByColumn(lines).map(c => esc(c.label) + ' ' + nf(c.count)).join(', ')}.</p>`
    + (cleared ? `<p class="err">${mdpbCount(cleared, 'cell')} will become blank.</p>` : '')
    + mdpbTableHtml(['SKU', 'Column', 'Now', 'Will be'], lines.slice(0, MDPB_LISTED).map(l => [esc(l.code), esc(l.label), esc(l.before) || blank, esc(l.after) || blank])) + mdpbMoreHtml(lines.length, 'change');
}
async function mdpbSave() {
  const saving = mdpbSavingText(MDPB.plan), buttons = [$('mdpReviewSave'), $('mdpReviewBack')];
  buttons.forEach(b => { b.disabled = true; });
  $('mdpReviewMsg').className = 'muted';
  $('mdpReviewMsg').textContent = 'Saving…';
  try {
    await mdpbSaveAll(MDPB.plan, (done, total) => { $('mdpReviewMsg').textContent = `Saved ${nf(done)} of ${nf(total)} SKUs…`; });
    $('mdpReview').close();
    mdpbClose();
    renderPmdb();
    $('ptmMsg').className = 'muted';
    $('ptmMsg').textContent = `Bulk edit saved ${saving}.`;
  } catch (e) {
    console.error('Bulk edit was not fully saved.', e);
    $('mdpReviewMsg').className = 'err';
    $('mdpReviewMsg').textContent = e.message || String(e);
    renderPmdb();                           // what was saved before it stopped shows behind the sheet
  } finally { buttons.forEach(b => { b.disabled = false; }); }
}
function mdpbShowCell(problem) {
  mdpbBackToSheet('mdpReview');
  const { isFilterCleared } = MDPB.sheet.goTo(problem);
  mdpbSay(problem.say + (isFilterCleared ? ' The filter was cleared to show it.' : ''));
}
function mdpbBackToSheet(windowId) {
  $(windowId).close();
  if (MDPB.sheet) MDPB.sheet.takeKeyboard();
}
async function mdpbAskClose() {
  const sheet = MDPB.sheet;
  if (!sheet) return mdpbClose();
  await sheet.endTyping();
  if (MDPB.sheet !== sheet) return;         // a second click on Close has already closed it
  const review = sheet.review();
  if (!window.BulkEditSheet.hasTyped(review)) return mdpbClose();
  $('mdpLeaveText').textContent = 'Not saved yet: ' + window.BulkEditSheet.countText(review) + '. It will be thrown away, and the master stays as it is.';
  $('mdpLeave').showModal();
}
