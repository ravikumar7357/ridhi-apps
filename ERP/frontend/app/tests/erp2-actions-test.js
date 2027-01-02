/* THE SKU ACTIONS OF THE NEW PAGES (Ravi, 30 Dec). Runs erp2-actions.js on the old screen's OWN rename, ASIN and cloth functions,
 * against a pretend database with made-up records: what moves, what is written, and when nothing may be.
 *   node tests/erp2-actions-test.js
 *   ACTIONS=<a broken copy of erp2-actions.js> node tests/erp2-actions-test.js   (the teeth check) */
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = path.join(__dirname, '..', 'src', 'app');
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8').replace(/\r\n/g, '\n');
const part = (f, from, to) => { const s = read(f), a = s.indexOf(from), b = s.indexOf(to, a); if (a < 0 || b < 0) throw new Error('not found in ' + f + ': ' + from); return s.slice(a, b); };
const CODE = [
  part('orders/custom-order-skus.js', 'async function mdbRenameLoadAll', 'let MDBREN'),
  'const MDB_RENAME_MAX = 200;',
  part('masters/asin-from-amazon.js', 'async function mdbAsinPlan', 'function mdbAsinShow'),
  part('masters/cloth-per-piece.js', 'const PT_MARGIN_IN', '/** The panel. */'),
  part('masters/master-database-edit.js', 'const mdbNum', 'const mdbM2Txt'),
  part('inventory/store.js', 'const RECIPE_FIELDS', '\n];') + '\n];',
  part('inventory/store.js', 'async function recipeApplyRun', '/** The key a recipe is stored under'),
  process.env.ACTIONS ? fs.readFileSync(path.resolve(process.env.ACTIONS), 'utf8') : read('masters/erp2-actions.js'),
  /* its own rules are tested in erp2-bom-fill-test.js */
  'let erp2BomBoxPlan = () => []; let erp2BomBoxRun = async () => "";',
].join('\n');

let pass = 0, fail = 0;
const ok = (name, cond, info) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (info ? ' -- ' + info : '')); } };
const rejects = async f => { try { await f(); return ''; } catch (e) { return e.message; } };
const clone = v => JSON.parse(JSON.stringify(v));

const TREE = () => ({
  pt_masterDB: { m1: { sku: 'RPC1-1818', size: '18x18', consumption: 1, asin: '' }, m2: { sku: 'RPC2-1818', size: '18x18', asin: 'B000000002', parentAsin: 'B00000000P' } },
  pt_baseData: { b1: { sku: 'RPC1-1818' }, b2: { sku: 'RPC2-1818' } }, pt_cuttingData: { c1: { sku: 'rpc1-1818' } },
  pt_pressInventory: { p1: { sku: 'RPC1-1818' } }, pt_orderBook: { o1: { sku: 'RPC1-1818' } }, pt_qcChecks: { q1: { sku: 'RPC1-1818' } },
  pt_qcIssuance: {}, pt_fgiLedger: { f1: { _id: 'f1', sku: 'RPC1-1818' } }, pt_customSkus: { k1: { sku: 'RPC1-1818' } }, pt_accLedger: {},
  pt_salesOrders: { S1: { _id: 'S1', lines: [{ sku: 'X' }, { sku: 'RPC1-1818' }] } }, pt_vendorOrders: { V1: { n1: { id: 'n1', lines: [{ sku: 'RPC1-1818' }] } } },
  pt_skuPriority: { 'RPC1-1818': 3 },
});

function page({ admin = false, mdbEdit = false, prodEdit = false, vendor = false } = {}) {
  const tree = TREE(), writes = [];
  const list = p => Object.entries(clone(tree[p] || {})).map(([k, v]) => Object.assign({ _key: k }, v));
  const c = {
    console: { warn() {}, log() {} }, Promise, Error, Object, Array, Math, String, Number, Set, Map, JSON,
    ME: { email: 'demo@example.com', admin, mdbEdit, prodEdit },
    spIsVendor: () => vendor, mdbCanEdit: () => !vendor && (c.ME.admin || c.ME.mdbEdit), ptCanEdit: () => c.ME.admin || c.ME.prodEdit,
    MDB_NO_EDIT: 'You may not change the master database.', PT_NO_EDIT: 'You may not change production figures.',
    obUC: v => String(v == null ? '' : v).trim().toUpperCase(), nf: n => String(n), mdbM2: v => Math.round(v * 100) / 100,
    PTG: { mdb: null, masters: {}, err: '' }, PT: { mdb: null, base: null, cut: null }, QC: {}, FGI: {}, SOX: {}, PTE: {}, ACC: {}, VO: {}, MDBIMG: { map: {} },
    PTG_ALL: ['all'], PMDB_MAX: 600, ERP2_SAVE_LIMIT_MS: 45000, ptList: raw => Object.entries(raw || {}).map(([k, v]) => Object.assign({ _key: k }, v)),
    ptNeed: async () => { if (c.needFails) { c.PTG.err = c.needFails; return; } c.PTG.mdb = list('pt_masterDB'); c.PTG.press = list('pt_pressInventory'); c.PTG.ob = list('pt_orderBook'); c.PT.base = list('pt_baseData'); c.PT.cut = list('pt_cuttingData'); },
    ptGet: async p => { if (c.unreadable === p) throw new Error('denied'); return tree[p] === undefined ? null : clone(tree[p]); },
    ptPatch: async u => { if (c.refuse) throw new Error(c.refuse); writes.push(clone(u)); },
    erp2Reach: ask => ask(), erp2Write: async (paths, write) => write(), erp2Refresh: async () => {},
    erp2ReadMasters: async () => {}, erp2ReadSkus: async () => { c.PTG.mdb = list('pt_masterDB'); },
    LST: {}, lstLoad: async () => { c.LST.map = new Map([['RPC1-1818', { asin: 'B000000001' }], ['RPC2-1818', { asin: 'B000000009' }]]); },
    mdbAsinRepl: async () => ({ m: new Map(), err: '' }), MDB_ASIN_RE: /^[A-Z0-9]{10}$/,
    mdbAsinAskParents: async () => ({ parents: new Map([['B000000001', 'B00000PAR1']]), single: new Set(), notFound: new Set(), err: '' }),
    ptNorm: v => String(v || '').trim().toLowerCase(), cutFabrics: () => ['Sheeting 62'], voFabWidthM: () => 62 * 0.0254, ptPrintRuleOf: () => null, PRINT_BY_WIDTH: 'width',
  };
  c.MDB_ASIN = null;
  vm.createContext(c);
  vm.runInContext(CODE, c);
  return { c, tree, writes, ask: (id, a) => c.erp2SkuAction(id, a) };
}
const sheet = (from, to) => [['Old SKU', 'New SKU'], [from, to]];

(async () => {
  console.log('== change SKU ==');
  let p = page({ mdbEdit: true });
  let a = await p.ask('changeSku', { sheet: sheet('RPC1-1818', 'RPC1-2020') });
  ok('the preview writes nothing and offers the change', p.writes.length === 0 && a.go && a.table.rows.join() === 'RPC1-1818,RPC1-2020');
  await a.go.run();
  const paths = Object.keys(p.writes[0]).filter(k => !k.startsWith('pt_masterDB/')).sort().join(' ');
  ok('every register the old screen moves, in one write', p.writes.length === 1 && paths === ['pt_accLedger', 'pt_baseData/b1/sku', 'pt_cuttingData/c1/sku', 'pt_customSkus/k1/sku', 'pt_fgiLedger/f1/sku',
    'pt_orderBook/o1/sku', 'pt_orderBook/o1/skuWas', 'pt_pressInventory/p1/sku', 'pt_qcChecks/q1/sku', 'pt_salesOrders/S1/lines/1/sku', 'pt_skuPriority/RPC1-1818', 'pt_skuPriority/RPC1-2020',
    'pt_vendorOrders/V1/n1/lines/0/sku'].filter(x => x !== 'pt_accLedger').sort().join(' '), paths);
  ok('the master row is renamed and remembers the old code', p.writes[0]['pt_masterDB/m1/sku'] === 'RPC1-2020' && p.writes[0]['pt_masterDB/m1/renamedFrom'] === 'RPC1-1818');
  a = await p.ask('changeSku', { sheet: sheet('RPC1-1818', 'RPC2-1818') });
  ok('a code already in use is refused, with no button', !a.go && /already exists/.test(a.notes.join(' ')));
  p = page({ mdbEdit: true }); p.c.unreadable = 'pt_qcChecks';
  ok('a register that cannot be read stops the change', /Nothing was changed.*QC checks/.test(await rejects(() => p.ask('changeSku', { sheet: sheet('RPC1-1818', 'N') }))) && p.writes.length === 0);
  p = page({ mdbEdit: true }); p.c.needFails = 'offline';
  ok('an order book that cannot be read stops the change', /offline/.test(await rejects(() => p.ask('changeSku', { sheet: sheet('RPC1-1818', 'N') }))));
  p = page();
  a = await p.ask('changeSku', { sheet: sheet('RPC1-1818', 'N') });
  ok('without the right: the preview, no button, and why', !a.go && /may not change the master/.test(a.notes.join(' ')));
  p = page({ mdbEdit: true }); a = await p.ask('changeSku', { sheet: sheet('RPC1-1818', 'N') }); p.c.ME.mdbEdit = false;
  ok('a right taken away before the press stops the write', (await rejects(a.go.run)) !== '' && p.writes.length === 0);
  ok('never for a vendor', (await rejects(() => page({ vendor: true }).ask('customSkus'))) !== '');
  ok('an unknown action is refused', (await rejects(() => p.ask('constructor'))) !== '');

  console.log('== ASIN from Amazon ==');
  p = page({ mdbEdit: true });
  a = await p.ask('asin', { fix: false });
  ok('blanks only: the one blank SKU', a.table.rows.length === 1 && a.table.rows[0][0] === 'RPC1-1818' && /correct 1 /.test(a.tick));
  await a.go.run();
  ok('writes exactly what was shown', JSON.stringify(p.writes[0]) === JSON.stringify({ 'pt_masterDB/m1/asin': 'B000000001', 'pt_masterDB/m1/parentAsin': 'B00000PAR1' }), JSON.stringify(p.writes[0]));
  a = await p.ask('asin', { fix: true });
  ok('with the tick the differing ASIN is corrected too', a.table.rows.length === 2);

  console.log('== cloth per piece ==');
  p = page({ prodEdit: true });
  a = await p.ask('consumption', { skus: ['RPC1-1818'] });
  ok('only the SKUs on screen are on the sheet', a.table.rows.length === 1 && a.table.rows[0][0] === 'RPC1-1818');
  await a.go.run();
  ok('only the consumption is written', JSON.stringify(Object.keys(p.writes[0])) === '["pt_masterDB/m1/consumption"]' && p.writes[0]['pt_masterDB/m1/consumption'] === 0.17, JSON.stringify(p.writes[0]));
  a = await page({ mdbEdit: true }).ask('consumption');
  ok('the Master Database right alone does not write consumption', !a.go && a.table.rows.length === 2);

  console.log('== custom SKUs ==');
  a = await page().ask('customSkus');
  ok('the separate list is read and shown', a.table.rows.length === 1 && a.table.rows[0][0] === 'RPC1-1818' && !a.go);

  console.log('== fill from the BOM ==');
  const PLAN = { fill: [{ sku: 'RPC1-1818', label: 'Fabric', from: '', to: 'Sheeting' }], change: [] };
  const bom = (rights, err) => { const q = page(rights); q.ran = []; q.c.recipeApplyPlan = () => PLAN; q.c.recipeApplyRun = async plan => { q.ran.push(plan); return err || ''; }; return q; };
  p = bom({ mdbEdit: true });
  a = await p.ask('fromBom');
  ok('shows the blank it would fill and writes nothing yet', p.ran.length === 0 && a.table.rows[0].join() === 'RPC1-1818,Fabric,(blank),Sheeting');
  await a.go.run();
  ok('writes by the old screen, with the plan that was shown', p.ran.length === 1 && JSON.stringify(p.ran[0]) === JSON.stringify(PLAN));
  {
    /* the old screen's real writer: a BOM that turns Zip on must keep the zip size */
    const q = page({ mdbEdit: true }); let written = null;
    q.c.recipeApplyPlan = () => ({ fill: [{ sku: 'RPC1-1818', field: 'chainLength', label: 'Zip size', from: '', to: 16 }],
      change: [{ sku: 'RPC1-1818', field: 'isZip', label: 'Zip', from: 'no', to: 'yes' }] });
    q.c.ptPatch = async u => { written = u; };
    await (await q.ask('fromBom')).go.run();
    const box = f => written[Object.keys(written).find(k => k.endsWith('/' + f))];
    ok('a Yes from the BOM is kept as yes, not as a word', box('isZip') === true, JSON.stringify(written));
    ok('turning Zip on keeps the zip size', box('chainLength') === 16, JSON.stringify(written));
  }
  a = await bom({ mdbEdit: true }, 'Not saved: refused').ask('fromBom');
  ok('a refused write is said, not reported as done', /refused/.test(await rejects(a.go.run)));
  ok('no button without the right', !(await bom().ask('fromBom')).go);

  console.log('== only the ticked SKUs ==');
  p = page({ mdbEdit: true });
  a = await p.ask('asin', { fix: true, skus: ['rpc2-1818'] });
  ok('ASIN keeps to the ticked SKU, and says how many', a.table.rows.length === 1 && a.table.rows[0][0] === 'RPC2-1818' && /^1 SKU\(s\) looked at/.test(a.notes[0]) && /correct 1 /.test(a.tick), JSON.stringify([a.table.rows, a.notes]));
  ok('ASIN with nothing ticked takes every SKU handed over', (await p.ask('asin', { fix: true, skus: ['RPC1-1818', 'RPC2-1818'] })).table.rows.length === 2);
  for (const id of ['asin', 'fromBom', 'consumption']) {
    const q = page({ mdbEdit: true, prodEdit: true });
    q.c.recipeApplyPlan = rows => ({ fill: rows.map(r => ({ sku: r.sku, field: 'fabric', label: 'Fabric', from: '', to: 'x' })), change: [] });
    const none = await q.ask(id, { fix: true, skus: [] });
    ok(`${id} with no SKU on the list looks at none and offers no button`, !none.go && none.table.rows.length === 0, JSON.stringify(none.table.rows));
  }
  {
    const q = page({ mdbEdit: true }); let planned = null;
    q.c.recipeApplyPlan = rows => { planned = rows.map(r => r.sku).join(); return { fill: [], change: [] }; };
    const said = await q.ask('fromBom', { skus: ['RPC2-1818'] });
    ok('Fill from BOM keeps to the ticked SKU, and says how many', planned === 'RPC2-1818' && /^1 SKU\(s\) looked at/.test(said.notes[0]), planned);
  }

  console.log('== deleted or typed since the preview ==');
  p = page({ mdbEdit: true });
  a = await p.ask('asin', { fix: true });
  delete p.tree.pt_masterDB.m1; p.tree.pt_masterDB.m2.asin = 'B00TYPED00';
  let done = await a.go.run();
  ok('ASIN does not make a deleted SKU again, nor write over a typed one', p.writes.length === 0 && /^0 SKU\(s\) written.*2 SKU\(s\) left alone/.test(done.said), JSON.stringify([p.writes, done.said]));
  p = page({ mdbEdit: true });
  a = await p.ask('asin', { fix: true });
  p.tree.pt_masterDB.m2.parentAsin = 'B00TYPED00';
  done = await a.go.run();
  ok('ASIN still writes the SKU nobody touched', JSON.stringify(Object.keys(p.writes[0])) === '["pt_masterDB/m1/asin","pt_masterDB/m1/parentAsin"]' && /1 SKU\(s\) left alone/.test(done.said), JSON.stringify(p.writes[0]));
  p = page({ prodEdit: true });
  a = await p.ask('consumption');
  p.tree.pt_masterDB.m1.consumption = 0.9; delete p.tree.pt_masterDB.m2;
  done = await a.go.run();
  ok('consumption leaves a typed figure and a deleted SKU alone', p.writes.length === 0 && /^0 SKU\(s\) updated.*2 SKU\(s\) left alone/.test(done.said), JSON.stringify([p.writes, done.said]));
  for (const [name, change] of [['typed', t => { t.m1.fabric = 'Typed'; }], ['deleted', t => { delete t.m1; }], ['renamed', t => { t.m1.sku = 'RPC1-NEW'; }]]) {
    const q = page({ mdbEdit: true }); let ran = 0;
    q.c.recipeApplyPlan = () => ({ fill: [{ sku: 'RPC1-1818', field: 'fabric', label: 'Fabric', from: '', to: 'Sheeting' }], change: [] });
    q.c.recipeApplyRun = async () => { ran++; return ''; };
    const shown = await q.ask('fromBom');
    change(q.tree.pt_masterDB);
    done = await shown.go.run();
    ok(`Fill from BOM leaves a SKU ${name} since the preview alone`, ran === 0 && /1 SKU\(s\) left alone/.test(done.said), done.said);
  }

  console.log('== pictures and fabric for printing ==');
  p = page(); const links = { 'RPC1-1818': 'https://example.com/1.jpg' }; let asked = [];
  Object.assign(p.c, { ptImgShared: async () => {}, mdbImgCacheLoad: async () => {}, ptImgOf: s => links[s],
    ptImgFill: async (skus, force) => { asked = [skus.join(), force]; links['RPC2-1818'] = 'https://example.com/2.jpg'; },
    fsRows: () => [{ code: '1', colour: 'Blue', alsoCalled: ['Teal x1'], brandName: 'CPC', fabric: 'Cambric', dir: 'Vertical', sku: 'CPCF1', imageUrl: '' }] });
  a = await p.ask('pictures', { skus: ['rpc1-1818', 'RPC2-1818'] });
  ok('lists the links held, asking nothing of Amazon', a.table.rows.length === 1 && asked.length === 0);
  const got = await a.go.run();
  ok('the button asks again for the SKUs on screen and lists what came', asked[0] === 'RPC1-1818,RPC2-1818' && asked[1] === true && got.table.rows.length === 2);
  p.c.ptImgFill = async () => { p.c.MDBIMG.msg = 'Could not fetch pictures: offline'; };
  ok('pictures that could not be fetched are said', /offline/.test((await a.go.run()).said));
  a = await p.ask('fabricPrinting');
  ok('the fabric list is shown, with the colour to check marked, and writes nothing', a.table.rows[0][1] === 'Blue (check)' && a.table.rows[0][5] === 'CPCF1' && !a.go);

  /* the boxes are worked out on the SKUs as the old fields will leave them (2 Jan) */
  { const q = page(); let seen; q.c.recipeApplyPlan = () => ({ fill: [{ sku: 'RPC1-1818', key: 'm1', field: 'packType', label: 'Packing', from: '', to: 'Polythene' }],
      change: [{ sku: 'RPC1-1818', key: 'm1', field: 'isRuffle', label: 'Ruffle', from: 'no', to: 'yes' }] });
    vm.runInContext('erp2BomBoxPlan = rows => { seenRows = rows; return []; }; var seenRows;', q.c);
    await q.c.erp2FromBom({ skus: ['RPC1-1818'] }); seen = q.c.seenRows[0];
    ok('a polybag type and a ruffle process are offered in the same press', seen.packType === 'Polythene' && seen.isRuffle === true && !q.c.PTG.mdb[0].packType); }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
