/* MASTER DATABASE PAGE + BULK EDIT (23 Dec 2026).
 *   node tests/master-page-test.js      (teeth/teeth-master-page.js runs it against broken copies; MDP_SRC / MDPB_SRC point at one)
 * The SKU form's own rules (mdbRecord, mdbValidate, recipeFill) are the real ones, taken from their files. All SKUs are made up. */
const fs = require('fs'), path = require('path');
const APP = path.join(__dirname, '../src/app');
const read = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const PAGE = read(process.env.MDP_SRC || path.join(APP, 'masters/master-page.js')), BULK = read(process.env.MDPB_SRC || path.join(APP, 'masters/master-page-bulk.js'));

let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) pass++; else { fail++; console.log('FAIL: ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); } };
const same = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), got);

/** One top-level function or const out of a source file: from its first line to where it reads as complete code. */
function part(src, name) {
  const lines = src.split('\n'), start = lines.findIndex(l => new RegExp(`^(?:async )?(?:function|const|let) ${name}\\b`).test(l));
  if (start < 0) throw new Error('not found in the app: ' + name);
  for (let end = start + 1; end <= lines.length; end++) {
    const text = lines.slice(start, end).join('\n');
    if (isWholeCode(text)) return text;
  }
  throw new Error('never closes: ' + name);
}
function isWholeCode(text) { try { new Function(text); return true; } catch (e) { return false; } }     // an error only means "read on"
const parts = (file, names) => { const src = read(path.join(APP, file)); return names.map(n => part(src, n)).join('\n'); };
const FORM_RULES = [
  parts('core/helpers.js', ['csvCell']), parts('core/gates.js', ['obUC']), parts('core/setup.js', ['nf']),
  parts('masters/master-database-edit.js', ['mdbNum', 'mdbIsReady', 'mdbPackType', 'MDB_M2', 'mdbM2', 'mdbM2Txt', 'mdbRecord', 'mdbValidate', 'mdbPrintMode', 'MDB_LISTING', 'mdbListing']),
  parts('masters/asin-from-amazon.js', ['mdbFormOf', 'MDB_ASIN_RE']),
  parts('inventory/store.js', ['RECIPE_FIELDS', 'recipeFill']),
].join('\n');

/** The page the two files run in: the real form rules, and stand-ins for the screen and the database. */
function page(o = {}) {
  const store = o.store || {}, saves = [], downloads = [];
  const ctx = {
    PT: { mdb: o.rows || [], busy: {}, err: {} }, PTG: { mdb: o.rows || [], masters: {} }, MDBX: {}, MDBIMG: {},
    recipeOf: o.recipeOf || (() => null), recSaid: v => String(v == null ? '' : v).trim() !== '', recNorm: v => String(v).trim().toLowerCase(),
    mdbYnFix: r => r, mdbZipQty: r => r.zipQty || 1, cutFabrics: () => o.fabrics || ['Cotton 60', 'Voile'],
    ptIsRuffle: r => !!r.isRuffle, ptRuffleOf: r => (r.ruffleMeters > 0 ? { fabric: r.ruffleFabric, meters: r.ruffleMeters, from: 'sku' } : o.ruffleRecipe || null),
    esc: s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])),
    ptImgSpan: () => '<span></span>', ptGetFresh: async () => o.fresh || {}, ptDownload: (name, lines) => downloads.push(lines),
    ptPatch: async paths => { if (o.failOn === saves.length + 1) { o.failOn = 0; throw new Error('no signal'); } saves.push(paths); },
    localStorage: o.blocked ? { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } }
      : { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    window: { BulkEditSheet: { changesByColumn: () => [] }, ...(o.site ? { __TEST_ERP: { mode: o.site } } : {}) },
    document: {}, crypto: { randomUUID: () => (++page.ids).toString(16).padStart(8, '0') + '-x' }, console: { warn() {}, error() {}, log() {} },
  };
  const api = 'MDP, MDPB, MDP_COLUMNS, MDPB_COLUMNS, mdpOn, mdpSaveFlag, mdpAccessories, mdpTicked, mdpSorted, mdpPageOf, mdpChipsOf, mdpHidden, mdpHideColumns, mdpRowHtml, mdpPagerHtml, mdpbPlan, mdpbTables, mdpbSaveAll, mdpbClashes, mdpbSavingText, mdpbPlanHtml, mdpbBatches, mdpbCells';
  const made = new Function(...Object.keys(ctx), `${FORM_RULES}\n${PAGE}\n${BULK}\nreturn { ${api} };`)(...Object.values(ctx));
  return Object.assign(made, { ctx, store, saves, downloads });
}
page.ids = 0;
const sku = (code, more) => Object.assign({ _key: 'k_' + code, sku: code, articleType: 'Duvet Cover', subtype: 'Plain', color: 'Sage', size: 'King', brand: 'Ridhi', fabric: 'Voile',
  consumption: 5.2, packOf: '1', cuttingRequired: true, isZip: false, isRuffle: false, isPiping: false, fillerFabricRequired: false }, more);
const change = (code, key, before, after) => ({ code, key, label: key, before, after });
const review = (changes, added = []) => ({ problems: [], changes, added, leftOut: [] });
const newSku = (code, cells) => ({ code, changes: Object.entries(Object.assign({ articleType: 'Duvet Cover', subtype: 'Plain', color: 'Sage', size: 'Queen' }, cells)).map(([key, after]) => change(code, key, '', after)) });
const freshOf = rows => Object.fromEntries(rows.map(({ _key, ...rec }) => [_key, rec]));

async function main() {
  /* ---- the switch ---- */
  ok('off on the live site', page().mdpOn() === false);
  ok('off on the live site even when the page is marked live', page({ site: 'live' }).mdpOn() === false);
  ok('on for the test website', page({ site: 'test' }).mdpOn() === true);
  ok('this PC can turn it off on the test website', page({ site: 'test', store: { masterPage: '0' } }).mdpOn() === false);
  ok('this PC wins over the switch for everybody', page({ store: { masterPage: '1', masterPageLast: '0' } }).mdpOn() === true);
  ok('the switch for everybody turns it on', page({ store: { masterPageLast: '1' } }).mdpOn() === true);
  ok('the switch for everybody turns the test website off', page({ site: 'test', store: { masterPageLast: '0' } }).mdpOn() === false);
  ok('a browser that blocks settings keeps the old screen', page({ blocked: true, site: 'test' }).mdpOn() === false);
  { const p = page(); p.mdpSaveFlag('1'); ok('the switch is kept for the next page load', p.store.masterPageLast === '1'); p.mdpSaveFlag(''); ok('a switch taken away is forgotten', !('masterPageLast' in p.store)); }

  /* ---- what a row says ---- */
  { const p = page(), words = r => p.mdpAccessories(r).map(a => a.name + ' ' + a.detail);
    same('no accessory is blank', words(sku('A')), []);
    same('a zip says how many and how long', words(sku('A', { isZip: true, zipQty: 2, chainLength: 60 })), ['Zip 2 × 60"']);
    same('a filler says how much', words(sku('A', { fillerFabricRequired: true, standardFillingQty: 1.5 })), ['Filler 1.5']);
    same('piping fabric without dori still shows', words(sku('A', { pipingFabric: 'Voile' })), ['Piping fabric Voile']);
    ok('a ruffle with no metres anywhere is marked wrong', p.mdpAccessories(sku('A', { isRuffle: true }))[0].isWrong === true); }
  same('metres from the recipe say so', page({ ruffleRecipe: { fabric: 'Voile', meters: 3, from: 'recipe' } }).mdpAccessories(sku('A', { isRuffle: true })).map(a => a.detail), ['3.00 m · Voile (recipe)']);
  ok('there is no Fabric shape', !page().MDP_COLUMNS.concat(page().MDPB_COLUMNS).some(c => /shape/i.test(c.key + c.label)));
  ok('text from the master is never drawn as page code', !page().mdpRowHtml(sku('<img src=x>"', { color: '<b>x</b>' })).match(/<img src=x>|<b>x<\/b>/));

  /* ---- filter, sort, page ---- */
  { const p = page(), rows = [sku('S10', { size: '10' }), sku('S9', { size: '9', isZip: true }), sku('S0', { size: '' })];
    same('a tick keeps only its SKUs', p.mdpTicked(rows, ['zip']).map(r => r.sku), ['S9']);
    same('two ticks must both be true', p.mdpTicked(rows, ['zip', 'filler']), []);
    same('size 9 comes before 10, blanks last', p.mdpSorted(rows, { key: 'size', isDown: false }).map(r => r.sku), ['S9', 'S10', 'S0']);
    same('blanks stay last when turned round', p.mdpSorted(rows, { key: 'size', isDown: true }).map(r => r.sku), ['S10', 'S9', 'S0']);
    same('sorting leaves the master in its own order', rows.map(r => r.sku), ['S10', 'S9', 'S0']); }
  { const p = page(), rows = Array.from({ length: 101 }, (_, i) => i);
    same('101 SKUs make 3 pages', [p.mdpPageOf(rows, 1).pages, p.mdpPageOf(rows, 1).rows.length, p.mdpPageOf(rows, 3).rows.length], [3, 50, 1]);
    ok('a page past the end is the last page', p.mdpPageOf(rows, 9).page === 3);
    ok('no SKUs is one empty page', p.mdpPageOf([], 1).pages === 1);
    ok('the last page says which SKUs it shows', p.mdpPagerHtml(p.mdpPageOf(rows, 3), 101).includes('101–101 of 101')); }
  same('the filters in use are said in words', page().mdpChipsOf({ q: 'sage', brand: 'ridhi' }, ['noAsin'], () => 'Ridhi').map(c => c.id + '=' + c.label), ['ptmQ=Search: sage', 'ptmBrand=Brand: Ridhi', 'noAsin=No ASIN']);
  { const p = page({ store: { mdpHidden: '["brand","gone"]' } }); same('a hidden column that no longer exists is forgotten', p.mdpHidden(), ['brand']); p.mdpHideColumns(['size']); ok('hidden columns are kept on this PC', p.store.mdpHidden === '["size"]'); }

  /* ---- bulk edit: what would be saved ---- */
  { const row = sku('A'), p = page({ rows: [row] }), plan = p.mdpbPlan(review([change('A', 'color', 'Sage', 'Navy')]), [row]);
    same('only the changed box is saved', plan.edits[0].fields, { color: 'Navy' });
    ok('the row on screen is not changed by checking', row.color === 'Sage'); }
  { const row = sku('A', { isZip: true, zipQty: 1, chainLength: 60 }), plan = page({ rows: [row] }).mdpbPlan(review([change('A', 'isZip', 'Yes', '')]), [row]);
    same('Zip set to blank empties its size and count too', plan.edits[0].fields, { isZip: false, chainLength: null, zipQty: null });
    same('and the review lists all three', plan.edits[0].lines.map(l => l.key), ['isZip', 'chainLength', 'zipQty']); }
  { const row = sku('A'), plan = page({ rows: [row] }).mdpbPlan(review([change('A', 'chainLength', '', '60')]), [row]);
    ok('a zip size without a zip is a problem, not lost', plan.problems.length === 1 && /Zip to Yes/.test(plan.problems[0].say), plan.problems); }
  { const row = sku('A', { manufacturer: 'Outside Mills', cuttingRequired: false }), plan = page({ rows: [row] }).mdpbPlan(review([change('A', 'cuttingRequired', 'No', 'Yes')]), [row]);
    ok('cutting on a bought product is a problem', plan.problems.length === 1 && /bought finished/.test(plan.problems[0].say)); }
  { const row = sku('A'), plan = page({ rows: [row] }).mdpbPlan(review([change('A', 'asin', '', 'nope')]), [row]); ok("the SKU form's own refusal is used", /not an ASIN/.test((plan.problems[0] || {}).say || '')); }
  { const row = sku('A', { size: '' }), plan = page({ rows: [row] }).mdpbPlan(review([change('A', 'color', 'Sage', 'Navy')]), [row]); same('an old gap does not block other work on the SKU', [plan.problems.length, plan.edits.length], [0, 1]); }
  { const row = sku('A', { cuttingRequired: false }), p = page({ rows: [row] }); ok('Cutting required always says Yes or No in the sheet', p.mdpbTables([row])[0].rows[0].cells.cuttingRequired === 'No'); }
  { const cloth = o => page(o).mdpbTables([])[0].columns.find(c => c.key === 'fabric').kind; same('cloth is picked from the list, or typed when there is none', [cloth({}), cloth({ fabrics: [] })], ['choice', 'text']); }
  { const plan = page({ recipeOf: () => ({ fabric: 'Voile', consumption: '4.1' }) }).mdpbPlan(review([], [newSku('new-1', { color: 'Navy' })]), []);
    ok('a new SKU takes its recipe', plan.added[0].rec.fabric === 'Voile' && plan.added[0].rec.consumption === 4.1);
    same('and the review names what the recipe gave', plan.added[0].recipeLabels, ['Fabric', 'Consumption (m)']); }
  { const row = sku('A'), plan = page({ rows: [row] }).mdpbPlan(review([], [newSku('a', {})]), [row]); ok('a new SKU that is already in the master is a problem', /already in the master/.test((plan.problems[0] || {}).say || '')); }
  { const row = sku('A'), p = page({ rows: [row] }), plan = p.mdpbPlan(review([change('A', 'color', 'Sage', '<img src=x>')]), [row]);
    ok('typed text is never drawn as page code in the review', !p.mdpbPlanHtml(Object.assign(plan, { leftOut: [] }), 'x').includes('<img src=x>')); }

  /* ---- bulk edit: the save ---- */
  const nothing = () => {};
  { const row = sku('A'), other = sku('B'), p = page({ rows: [row, other], fresh: freshOf([row, other]) }), plan = p.mdpbPlan(review([change('A', 'color', 'Sage', 'Navy')], [newSku('N1', {})]), [row, other]);
    await p.mdpbSaveAll(plan, nothing);
    const paths = Object.keys(p.saves[0]);
    ok('a change goes to its own box in the database', p.saves[0]['pt_masterDB/k_A/color'] === 'Navy');
    ok('a new SKU is written whole, with the day it was added', paths.length === 2 && !!p.saves[0][paths[1]].addedAt && p.saves[0][paths[1]].sku === 'N1');
    same('the screen then shows all three SKUs', p.ctx.PT.mdb.map(r => r.sku + ':' + r.color), ['A:Navy', 'B:Sage', 'N1:Sage']);
    ok('both names of the master are the same list', p.ctx.PT.mdb === p.ctx.PTG.mdb);
    ok('was and now is downloaded', p.downloads.length === 1 && p.downloads[0].includes('A,Changed,Colour / Design name,Sage,Navy'), p.downloads); }
  const refusal = async (fresh, changes, added) => { const row = sku('A'), p = page({ rows: [row], fresh }), plan = p.mdpbPlan(review(changes, added), [row]); let said = ''; try { await p.mdpbSaveAll(plan, nothing); } catch (e) { said = e.message; } return { said, saves: p.saves.length }; };
  const navy = [change('A', 'color', 'Sage', 'Navy')];
  { const r = await refusal(freshOf([sku('A', { color: 'Rust' })]), navy); ok('a box somebody else changed stops the save', /Nothing was saved.*A: Colour/.test(r.said) && r.saves === 0, r); }
  { const r = await refusal(freshOf([sku('A', { size: 'Twin' })]), navy); ok('another box changed by somebody else does not', r.said === '' && r.saves === 1, r); }
  { const r = await refusal({}, navy); ok('a SKU deleted meanwhile stops the save', /not in the master any more/.test(r.said) && r.saves === 0, r); }
  { const r = await refusal(freshOf([sku('A'), sku('N1')]), [], [newSku('N1', {})]); ok('a SKU added by somebody else meanwhile stops the save', /N1 was added by somebody else/.test(r.said) && r.saves === 0, r); }
  { const rows = Array.from({ length: 120 }, (_, i) => sku('S' + i)), o = { rows, fresh: freshOf(rows), failOn: 2 }, p = page(o), plan = p.mdpbPlan(review(rows.map(r => change(r.sku, 'color', 'Sage', 'Navy')), [newSku('N1', {})]), rows);
    let said = ''; try { await p.mdpbSaveAll(plan, nothing); } catch (e) { said = e.message; }
    ok('a save that breaks off says how far it got', /Stopped after 50 of 121 SKUs: no signal/.test(said), said);
    ok('no save is bigger than the change history can keep', p.saves.every(s => Object.keys(s).length <= 50));
    o.fresh = freshOf(p.ctx.PT.mdb); await p.mdpbSaveAll(plan, nothing);
    ok('pressing Save again finishes the work', p.ctx.PT.mdb.filter(r => r.color === 'Navy').length === 120 && p.ctx.PT.mdb.length === 121);
    o.fresh = freshOf(p.ctx.PT.mdb); await p.mdpbSaveAll(plan, nothing);
    ok('a new SKU is never added twice', p.ctx.PT.mdb.filter(r => r.sku === 'N1').length === 1); }

  /* ---- the page around it ---- */
  const html = read(path.join(__dirname, '../src/index.html')), table = read(path.join(APP, 'masters/master-database.js')), order = read(path.join(APP, 'ORDER'));
  ok('the page has its three places in the ERP', ['mdpTop', 'mdpList', 'ptmCard', 'ptmTableCard'].every(id => html.split(`id="${id}"`).length === 2));
  ok('the old table steps aside only when the new page has drawn', /fmRender\(\);[\s\S]{0,260}mdpRender\(\)\) return;/.test(table));
  ok('both files are in the build', order.includes('masters/master-page.js\nmasters/master-page-bulk.js'));
  ok('the sheet and its licences are shipped', ['bulk-edit-sheet.js', 'bulk-edit-sheet.css', 'LICENCES.txt'].every(f => fs.existsSync(path.join(__dirname, '../public/vendor/bulk-edit-sheet', f))));
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
