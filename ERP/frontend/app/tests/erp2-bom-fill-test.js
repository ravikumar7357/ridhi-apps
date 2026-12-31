/* A SAVED BOM FILLING ITS SKUs (review, 31 Dec): a box size only on a SKU packed in a box, and only SKUs that really received a
 * value are counted. The ERP's own functions from inventory/store.js, on made-up records.
 *   node tests/erp2-bom-fill-test.js
 *   APP=<a folder like src/app holding broken copies> node tests/erp2-bom-fill-test.js   (the teeth check) */
const fs = require('fs'), path = require('path');
const APP = process.env.APP || path.join(__dirname, '..', 'src', 'app');
const read = f => fs.readFileSync(path.join(APP, f), 'utf8').replace(/\r\n/g, '\n');
const between = (s, from, to) => { const a = s.indexOf(from), b = s.indexOf(to, a + from.length); if (a < 0 || b < 0) throw new Error('moved: ' + from); return s.slice(a, b); };
const store = read('inventory/store.js');
const CODE = [
  between(read('masters/master-database-edit.js'), 'const mdbNum', 'const mdbM2Txt'),
  between(read('core/database-read.js'), 'function ptList', '/* Dates arrive'),
  between(store, 'const RECIPE_FIELDS', '/**\n * What the SKUs of one combination'),
  between(store, 'async function recipeApplyRun', '/** What the last save or upload filled'),
  between(store, 'function recipeApplyPlan', '\n}\n') + '\n}',
].join('\n');

let pass = 0, fail = 0;
const ok = (name, cond, info) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (info ? ' -- ' + info : '')); } };

const KIND = { articleType: 'Cushion', subtype: 'Plain', size: '18x18' };
const makeSku = fields => Object.assign({ _key: 'a', sku: 'DEMO-1', packOf: '1', isZip: false, isRuffle: false, isPiping: false, fillerFabricRequired: false, cuttingRequired: false }, KIND, fields);
function erp(bom, ...skus) {
  const sent = [], PTG = { mdb: skus, masters: { recipe: { r: Object.assign({}, KIND, bom) } } }, PT = {};
  const env = { PTG, PT, MDB_NO_EDIT: 'no', mdbCanEdit: () => true, ptPatch: async u => { sent.push(u); } };
  const app = new Function(...Object.keys(env), CODE + '\nreturn { fillBlanks: () => recipeFillBlanks([recKey(PTG.mdb[0])]), recipeApplyPlan, recipeApplyRun, recipeFill };')(...Object.values(env));
  return Object.assign(app, { sent, sku: () => PTG.mdb[0] });
}
const BOX = { packType: 'Box', packMaterial: '10x10x5' };

(async () => {
  console.log('== packing ==');
  let e = erp(BOX, makeSku({ packType: 'Polythene', packMaterial: '' })), done = await e.fillBlanks();
  ok('a SKU in Polythene does not get the box size, and is not counted', done.skus === 0 && !e.sent.length && e.sku().packMaterial === '', JSON.stringify([done, e.sent]));
  e = erp(BOX, makeSku({ packType: 'Box', packMaterial: '' })); done = await e.fillBlanks();
  ok('a SKU in a box gets it', done.skus === 1 && e.sku().packMaterial === '10x10x5');
  e = erp(BOX, makeSku({})); done = await e.fillBlanks();
  ok('a SKU with no packing gets the box and its size', done.skus === 1 && e.sku().packType === 'Box' && e.sku().packMaterial === '10x10x5');
  e = erp({ packType: 'Polythene', packMaterial: '12x15' }, makeSku({ packType: 'Box' })); done = await e.fillBlanks();
  ok('nor does a boxed SKU get a polybag size', done.skus === 0 && !e.sent.length);
  e = erp(BOX, makeSku({ packType: 'Polythene', packMaterial: '' }));
  const plan = e.recipeApplyPlan();
  ok('Fill from BOM lists the size with the change of packing', !plan.fill.length && plan.change.map(x => x.field).join() === 'packType,packMaterial', JSON.stringify(plan));
  await e.recipeApplyRun(plan);
  ok('and writes both', e.sku().packType === 'Box' && e.sku().packMaterial === '10x10x5');
  ok('a new SKU typed as Polythene keeps its size blank', !e.recipeFill(makeSku({ packType: 'Polythene' })).rec.packMaterial);
  ok('a new SKU with no packing takes both', e.recipeFill(makeSku({})).rec.packMaterial === '10x10x5');

  console.log('== the count ==');
  const ZIP = { isZip: 'yes', zipQty: '1', chainLength: '16' };
  e = erp(ZIP, makeSku({})); done = await e.fillBlanks();
  ok('a SKU marked no zip received nothing, so none is counted and nothing is written', done.skus === 0 && done.fields === 0 && !e.sent.length, JSON.stringify([done, e.sent]));
  e = erp(ZIP, makeSku({ isZip: true })); done = await e.fillBlanks();
  ok('a SKU with a zip gets its size', done.skus === 1 && e.sku().chainLength === 16 && e.sku().zipQty === 1);
  e = erp({ isRuffle: 'yes', ruffleMeters: '2', ruffleFabric: 'Voile', isPiping: 'yes', pipingMeters: '3', fillerFabricRequired: 'yes', standardFillingQty: '4' }, makeSku({})); done = await e.fillBlanks();
  ok('the same for ruffle, piping and filler', done.skus === 0 && !e.sent.length, JSON.stringify(done));
  e = erp({ consumption: 'about two' }, makeSku({ consumption: null })); done = await e.fillBlanks();
  ok('words where a figure belongs fill nothing', done.skus === 0 && !e.sent.length);
  e = erp(Object.assign({ fabric: 'Cotton' }, ZIP), makeSku({}), makeSku({ _key: 'b', sku: 'DEMO-2', fabric: 'Silk' })); done = await e.fillBlanks();
  ok('only the SKU that received a value is counted', done.skus === 1 && done.fields === 1 && JSON.stringify(e.sent) === '[{"pt_masterDB/a/fabric":"Cotton"}]', JSON.stringify([done, e.sent]));
  e = erp({ chainLength: '16' }, makeSku({}));
  ok('a zip size the BOM gives without a zip is not offered to a SKU with none', !e.recipeApplyPlan().fill.concat(e.recipeApplyPlan().change).length);

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  FAIL ' + (e.stack || e)); process.exit(1); });
