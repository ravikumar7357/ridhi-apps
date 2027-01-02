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
  read('masters/erp2-bom-boxes.js'),
].join('\n');

let pass = 0, fail = 0;
const ok = (name, cond, info) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (info ? ' -- ' + info : '')); } };

const KIND = { articleType: 'Cushion', subtype: 'Plain', size: '18x18' };
const makeSku = fields => Object.assign({ _key: 'a', sku: 'DEMO-1', packOf: '1', isZip: false, isRuffle: false, isPiping: false, fillerFabricRequired: false, cuttingRequired: false }, KIND, fields);
function erp(bom, ...skus) {
  const sent = [], PTG = { mdb: skus, masters: { recipe: { r: Object.assign({}, KIND, bom) } } }, PT = {};
  const env = { PTG, PT, MDB_NO_EDIT: 'no', mdbCanEdit: () => true, ptPatch: async u => { if (app.isRefused) throw new Error('no internet'); sent.push(u); },
    /* the database as it stands at the moment of writing; `elsewhere` is what another PC did since the page read it */
    mdbYnFix: r => r, ptGet: async () => Object.fromEntries(app.elsewhere(PTG.mdb).map(({ _key, ...r }) => [_key, r])) };
  const app = new Function(...Object.keys(env), CODE + '\nreturn { fillBlanks: () => recipeFillBlanks([recKey(PTG.mdb[0])]), recipeApplyPlan, recipeApplyRun, recipeFill, newSku: rec => erp2WithBomBoxes(recipeFill(rec).rec) };')(...Object.values(env));
  return Object.assign(app, { sent, sku: () => PTG.mdb[0], elsewhere: rows => rows });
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

  console.log('== the boxes of the new pages ==');
  const HOOK = { kind: 'Hook', use: '2', unit: 'pcs' }, LACE = { kind: 'Lace', type: 'Cotton', use: '1', unit: 'm' };
  const NEW = { printingType: 'Cut Piece', fabricDyeing: 'Printing', fabric2Dyeing: 'RFD', fabric3Dyeing: 'Dyeing', embroidery: 'Yes', hasLabel: 'Yes', others: 'Ribbon',
    tag1: 'Wash care', polybagType: 'PP', packType: 'Polythene', packMaterial: '12x10', accessoryLines: [HOOK, LACE, { kind: 'Piping', type: 'Cambric' }] };
  const filledOf = async (bom, fields) => { const q = erp(bom, makeSku(fields)); const said = await q.fillBlanks(); return Object.assign({ said, sent: q.sent }, q.sku()); };
  let s = await filledOf(NEW, {});
  ok('a blank SKU gets process type, printing type, label, tag, polybag type, hook and lace',
    s.fabricDyeing === 'Printing' && s.printMode === 'cutpiece' && s.hasLabel === 'Yes' && s.tag1 === 'Wash care' && s.polybagType === 'PP' && s.embroidery === 'Yes' && s.others === 'Ribbon'
    && s.accessoryLines.map(l => l.kind).join() === 'Hook,Lace', JSON.stringify(s));
  ok('it is counted as one SKU', s.said.skus === 1);
  ok('a SKU with no ruffle or piping gets neither process type', !('fabric2Dyeing' in s) && !('fabric3Dyeing' in s) && !('pipingFabric' in s));
  s = await filledOf(NEW, { isRuffle: true, isPiping: true });
  ok('one with them gets both, and the piping cloth', s.fabric2Dyeing === 'RFD' && s.fabric3Dyeing === 'Dyeing' && s.pipingFabric === 'Cambric');
  const SAID = { printMode: 'running', fabricDyeing: 'RFD', embroidery: 'No', hasLabel: 'No', others: 'Cord', tag2: 'Price', polybagType: 'LD bag', packType: 'Polythene', packMaterial: '9x9',
    accessoryLines: [{ kind: 'Hook', use: '5' }, { kind: 'Lace', use: '9' }] };
  s = await filledOf(NEW, SAID);
  ok('a SKU that says everything keeps every word, and nothing is written', s.sent.length === 0 && s.said.skus === 0 && Object.keys(SAID).every(k => JSON.stringify(s[k]) === JSON.stringify(SAID[k])), JSON.stringify(s.sent));
  s = await filledOf(NEW, { hookThere: 'No', accessoryLines: [{ kind: 'Button', use: '3' }] });
  ok('a No for the hook stays; the lace joins the button', s.accessoryLines.map(l => l.kind).join() === 'Button,Lace');
  s = await filledOf({ accessoryLines: [{ kind: 'Tassel', use: '4' }] }, { 'x1-there': 'No' });
  ok('an accessory of their own is not added where the SKU said No to one', !s.accessoryLines);
  s = await filledOf(NEW, { label: 'CPC' });
  ok('a label brand already says there is a label', !('hasLabel' in s));
  s = await filledOf(NEW, { packType: 'Box' });
  ok('a boxed SKU gets no polybag type', !('polybagType' in s));
  s = await filledOf(NEW, { packType: 'Polythene', polybagType: 'Polybag' });
  ok('an old Polythene is told which polybag', s.polybagType === 'PP');
  s = await filledOf(Object.assign({}, NEW, { polybagType: 'Polybag' }), {});
  ok('the word Polybag is never filled in', !('polybagType' in s));
  s = await filledOf({ hookThere: 'No' }, {});
  ok('a No on the BOM is not copied', s.sent.length === 0);
  s = await filledOf(Object.assign({}, NEW, { printingType: 'Sideways' }), {});
  ok('an unknown printing type fills nothing', !('printMode' in s));
  e = erp(NEW, makeSku({ size: '18"x18"' }));
  ok('a new SKU of 18"x18" is filled from the 18x18 BOM', e.newSku(makeSku({ size: '18"x18"' })).fabricDyeing === 'Printing');
  e = erp(NEW, makeSku({}), makeSku({ _key: 'b', sku: 'DEMO-2', size: '18"x18"' }), makeSku({ _key: 'c', sku: 'DEMO-3', size: '20x20' })); done = await e.fillBlanks();
  ok('and so is a saved one; another size is not', done.skus === 2 && !e.sent.some(u => Object.keys(u).some(k => k.includes('/c/'))), JSON.stringify(done));
  done = await e.fillBlanks();
  ok('a second time there is nothing left to fill', done.skus === 0 && done.fields === 0);
  const asked = makeSku({}), before = JSON.stringify(asked); e.newSku(asked);
  ok('the SKU handed in is not changed', JSON.stringify(asked) === before);
  e = erp({ fabricDyeing: 'Printing' }, makeSku({})); e.isRefused = true; done = await e.fillBlanks();
  ok('a write that failed is said, and the SKU stays blank', /no internet/.test(done.err) && !e.sku().fabricDyeing);

  console.log('== found in the review, 2 Jan ==');
  const BOXED = { packType: 'Box', packMaterial: '10x10x5', box: 'Yes', boxSize: '10x10x5', polybagType: 'PP', polybagSize: '12x10' };
  s = await filledOf(BOX, { box: 'No' });
  ok('a SKU that says Box: No is not put in a box', s.sent.length === 0 && !s.packType, JSON.stringify(s.sent));
  ok('nor is a new one', !erp(BOX, makeSku({})).newSku(makeSku({ box: 'No' })).packType);
  s = await filledOf(BOXED, {});
  ok('a polybag inside the box comes with its type and size', s.packType === 'Box' && s.polybagType === 'PP' && s.polybagSize === '12x10');
  s = await filledOf(BOXED, { packType: 'Box', polybagType: 'LD bag' });
  ok('another polybag does not get that size', !('polybagSize' in s));
  const twins = erp({ fabric: 'Cotton' }, makeSku({}), makeSku({ _key: 'b', fabric: 'Silk' })); await twins.fillBlanks();
  ok('of two records with one code only the blank one is filled', JSON.stringify(twins.sent) === '[{"pt_masterDB/a/fabric":"Cotton"}]', JSON.stringify(twins.sent));
  const TAGGED = { accessoryLines: [{ kind: 'Tag', type: 'Wash care', use: '1', unit: 'pcs' }] };
  s = await filledOf(TAGGED, {});
  ok('a tag kept as a line goes to the tag box', s.tag1 === 'Wash care' && !s.accessoryLines);
  s = await filledOf(TAGGED, { tag1: 'Price' });
  ok('and not to a SKU with a tag of its own', s.sent.length === 0);
  const FULLER = { isZip: 'yes', zipQty: '1', chainLength: '16', fillerFabricRequired: 'yes', standardFillingQty: '400',
    accessoryLines: [{ kind: 'Filler', type: 'Fibre', use: '400', unit: 'g' }, { kind: 'Zip', type: 'Invisible', size: '16 in', use: '1', unit: 'pcs' }] };
  s = await filledOf(FULLER, { isZip: true, fillerFabricRequired: true });
  const lineOf = kind => (s.accessoryLines || []).find(l => l.kind === kind) || {};
  ok('a filler gets its unit and type, a zip its type', lineOf('Filler').unit === 'g' && lineOf('Filler').type === 'Fibre' && lineOf('Filler').use === '400' && lineOf('Zip').type === 'Invisible', JSON.stringify(s.accessoryLines));
  s = await filledOf(FULLER, { fillerFabricRequired: true, standardFillingQty: 2, accessoryLines: [{ kind: 'Filler', type: 'Down', use: '2', unit: '' }] });
  ok('another quantity does not get the BOM\'s unit, and the typed filler stays', s.sent.length === 0, JSON.stringify(s.sent));
  s = await filledOf(FULLER, {});
  ok('a SKU without zip or filler gets no line for them', s.sent.length === 0);

  console.log('== found by the all-pages check, 2 Jan ==');
  const NEW_ONE = erp({ fabric: 'Cotton', hasLabel: 'Yes' }, makeSku({})).recipeFill(makeSku({}));
  ok('a SKU made the old way takes the new boxes too', NEW_ONE.rec.hasLabel === 'Yes' && NEW_ONE.rec.fabric === 'Cotton', JSON.stringify(NEW_ONE.rec));
  s = await filledOf({ isPiping: 'no', fabric3Dyeing: 'Vat', accessoryLines: [{ kind: 'Piping', type: 'Cambric' }] }, { isPiping: true });
  ok('a BOM saying No piping gives no cloth or process of it', !s.pipingFabric && !s.fabric3Dyeing, JSON.stringify(s.sent));

  console.log('== another PC typed meanwhile ==');
  const ELSEWHERE_BOM = { fabricDyeing: 'Vat', accessoryLines: [{ kind: 'Lace', type: 'Cotton' }] };
  const meanwhile = erp(ELSEWHERE_BOM, makeSku({}));
  meanwhile.elsewhere = rows => rows.map(r => Object.assign({}, r, { fabricDyeing: 'Reactive', accessoryLines: [{ kind: 'Button', type: 'Wood' }] }));
  await meanwhile.fillBlanks();
  const written = Object.assign({}, ...meanwhile.sent);
  ok('a box filled elsewhere stays, and a line added elsewhere is kept', !('pt_masterDB/a/fabricDyeing' in written)
    && (written['pt_masterDB/a/accessoryLines'] || []).map(l => l.kind).join() === 'Button,Lace', JSON.stringify(meanwhile.sent));
  const gone = erp(ELSEWHERE_BOM, makeSku({}));
  gone.elsewhere = () => [];
  await gone.fillBlanks();
  ok('a SKU deleted elsewhere is not brought back', !gone.sent.length, JSON.stringify(gone.sent));

  ok('the old Apply recipes button writes a Yes as a Yes', read('vendors/printing/printed-on-what.js').includes('recipeApplyRun(old)')
    && read('vendors/printing/printed-on-what.js').includes('change: erp2YesNoAsStored(plan.change)'));
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  FAIL ' + (e.stack || e)); process.exit(1); });
