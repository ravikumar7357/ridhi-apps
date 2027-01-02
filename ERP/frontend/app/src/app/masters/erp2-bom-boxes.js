/* ==== WHAT THE NEW PAGES' BOXES OF A BOM FILL ON ITS SKUs (2 Jan) ====
 * The old recipe filling (inventory/store.js) knows only the old fields, so a BOM's process types, polybag type, hook and lace never
 * reached its SKUs. Only blank boxes are filled: what a SKU says, a No for an accessory too, stays.
 *
 * Errors: a write that did not happen is answered in words, as recipeApplyRun does; the rest works on records and never throws. */

/* boxes filled just as they stand: [box, its name on the page] */
const ERP2_BOM_PLAIN = [['fabricDyeing', 'Fabric 1 process type'], ['embroidery', 'Embroidery'], ['others', 'Others']];
const ERP2_BOM_TAGS = [['tag1', 'Tag 1'], ['tag2', 'Tag 2'], ['tag3', 'Tag 3']];
/* a SKU keeps its printing type under the ERP's own name and words */
const ERP2_PRINT_MODES = { 'cut piece': 'cutpiece', cutting: 'cutpiece', running: 'running' };
/* what an old Polythene reads as until somebody picks LD bag or PP, so it is no answer */
const ERP2_BAG_UNKNOWN = 'Polybag';
/* these four have the ERP's old fields, which the old filling takes care of; a tag has boxes of its own */
const ERP2_OLD_KINDS = ['zip', 'filler', 'ruffle', 'piping'], ERP2_BOXED_KINDS = ERP2_OLD_KINDS.concat('tag');
/* what the old fields of a zip and a filler have no place for: [line, its Yes, its quantity, the parts only a full line holds] */
const ERP2_MORE_PARTS = [['Zip', 'isZip', 'zipQty', ['type']], ['Filler', 'fillerFabricRequired', 'standardFillingQty', ['type', 'unit']]];
const ERP2_LINE_PARTS = ['type', 'colour', 'size', 'use', 'unit'];

/** The blank boxes of one SKU that its BOM answers: [{ field, label, value, to }], `to` being the value in words. */
function erp2BomBoxesFor(sku, bom) {
  const found = [];
  const fill = (field, label, value) => { if (recSaid(value) && !recSaid(sku[field])) found.push({ field, label, value, to: String(value) }); };
  ERP2_BOM_PLAIN.forEach(([field, label]) => fill(field, label, bom[field]));
  const mode = ERP2_PRINT_MODES[recNorm(bom.printingType)];
  if (mode && !recSaid(sku.printMode)) found.push({ field: 'printMode', label: 'Printing type', value: mode, to: bom.printingType });
  /* a BOM that says No to a ruffle or piping gives nothing of it, whatever old line it still holds */
  const isBomWithout = flag => recNorm(bom[flag]) === 'no';
  if (sku.isRuffle === true && !isBomWithout('isRuffle')) fill('fabric2Dyeing', 'Fabric 2 process type', bom.fabric2Dyeing);
  if (sku.isPiping === true && !isBomWithout('isPiping')) {
    fill('fabric3Dyeing', 'Fabric 3 process type', bom.fabric3Dyeing);
    fill('pipingFabric', 'Fabric 3', erp2LineOf(bom, 'piping').type);
  }
  /* a brand on the label says by itself that there is one */
  if (!recSaid(sku.label)) fill('hasLabel', 'Label', bom.hasLabel);
  /* a SKU with a tag of its own has said which tags it has */
  if (!erp2TagsOf(sku).length) erp2TagsOf(bom).slice(0, ERP2_BOM_TAGS.length).forEach((tag, i) => fill(ERP2_BOM_TAGS[i][0], ERP2_BOM_TAGS[i][1], tag));
  const bag = erp2BagTypeFor(sku, bom);
  if (bag) found.push({ field: 'polybagType', label: 'Polybag type', value: bag, to: bag });
  if (erp2HasSameBagInBox(sku, bom)) fill('polybagSize', 'Polybag size', bom.polybagSize);
  const fuller = erp2FullerLines(sku, bom), lines = erp2LinesFor(sku, bom), had = erp2Lines(sku);
  if (fuller.length + lines.length) {
    const fullerOf = line => fuller.find(one => one.was === line);
    const value = had.map(line => (fullerOf(line) ? fullerOf(line).now : line)).concat(fuller.filter(one => !one.was).map(one => one.now), lines);
    found.push({ field: 'accessoryLines', label: 'Accessories', value, to: fuller.map(one => one.now).concat(lines).map(erp2LineWords).join('; ') });
  }
  return found;
}

const erp2Lines = rec => Object.values(rec.accessoryLines || {}).filter(line => line && recSaid(line.kind));
const erp2LineOf = (rec, kind) => erp2Lines(rec).find(line => recNorm(line.kind) === kind) || {};
const erp2LineWords = line => `${line.kind}: ${ERP2_LINE_PARTS.map(part => line[part]).filter(recSaid).join(', ') || 'yes'}`;

/** The tags of a SKU or BOM: its tag boxes, or the tag lines an earlier page kept among the accessories. */
function erp2TagsOf(rec) {
  const boxed = ERP2_BOM_TAGS.map(([field]) => rec[field]).filter(recSaid);
  return boxed.length ? boxed : erp2Lines(rec).filter(line => recNorm(line.kind) === 'tag').map(line => line.type).filter(recSaid);
}

/** A polybag inside the box: the old packing field holds only the box's size. */
const erp2HasSameBagInBox = (sku, bom) => mdbPackType(sku.packType) === 'Box' && mdbPackType(bom.packType) === 'Box'
  && (!recSaid(sku.polybagType) || sku.polybagType === ERP2_BAG_UNKNOWN || sku.polybagType === bom.polybagType);

/** The SKU's zip and filler lines with what only a full line can hold, from the BOM's: [{ was, now }]. A filler's unit goes with its
 *  quantity, so it is given only to a SKU whose quantity is the BOM's. */
function erp2FullerLines(sku, bom) {
  return ERP2_MORE_PARTS.flatMap(([kind, flag, quantity, parts]) => {
    const was = erp2Lines(sku).find(line => recNorm(line.kind) === recNorm(kind)), from = erp2LineOf(bom, recNorm(kind));
    if (sku[flag] !== true) return [];
    const isSameQuantity = recSaid(sku[quantity]) && mdbNum(sku[quantity]) === mdbNum(bom[quantity]);
    const given = parts.filter(part => recSaid(from[part]) && !recSaid((was || {})[part]) && (part !== 'unit' || isSameQuantity));
    if (!given.length) return [];
    const bare = { kind, type: '', colour: '', size: kind === 'Zip' && recSaid(sku.chainLength) ? sku.chainLength + ' in' : '', use: recSaid(sku[quantity]) ? String(sku[quantity]) : '', unit: kind === 'Zip' ? 'pcs' : '' };
    return [{ was, now: Object.assign(bare, was, Object.fromEntries(given.map(part => [part, from[part]]))) }];
  });
}

/** LD bag or PP, for a SKU packed the way its BOM is. */
function erp2BagTypeFor(sku, bom) {
  const isSaid = type => recSaid(type) && type !== ERP2_BAG_UNKNOWN;
  const isSamePacking = recSaid(sku.packType) && mdbPackType(sku.packType) === mdbPackType(bom.packType);
  return isSaid(bom.polybagType) && !isSaid(sku.polybagType) && isSamePacking ? bom.polybagType : '';
}

/** The BOM's hook, lace and other accessories that the SKU neither has nor was said to be without. */
function erp2LinesFor(sku, bom) {
  const has = new Set(erp2Lines(sku).map(line => recNorm(line.kind)));
  const saidNo = Object.keys(sku).filter(k => /(There|-there)$/.test(k) && sku[k] === 'No');
  /* an accessory added on the Accessories page keeps its No under that page's own number, which does not tell which one it is */
  const isRefused = kind => saidNo.includes(kind + 'There') || (!['hook', 'lace'].includes(kind) && saidNo.some(k => k.endsWith('-there')));
  return erp2Lines(bom).filter(line => { const kind = recNorm(line.kind); return !ERP2_BOXED_KINDS.includes(kind) && !has.has(kind) && !isRefused(kind); });
}

/** A new SKU with those boxes filled; one without a BOM comes back as it was. */
function erp2WithBomBoxes(rec) {
  const bom = recipeOf(rec);
  return bom ? Object.assign({}, rec, Object.fromEntries(erp2BomBoxesFor(rec, bom).map(x => [x.field, x.value]))) : rec;
}

/** What those boxes would get, SKU by SKU, in the shape of recipeApplyPlan's lines. */
function erp2BomBoxPlan(rows) {
  return rows.flatMap(m => {
    const bom = recipeOf(m);
    return bom ? erp2BomBoxesFor(m, bom).map(x => Object.assign({ sku: m.sku, key: m._key || m.sku, from: '' }, x)) : [];
  });
}

/** The planned boxes as the SKUs stand now: one filled meanwhile stays, an accessory line added meanwhile is kept, a deleted SKU is not
 *  brought back. */
function erp2BomBoxesStill(plan, skus) {
  const fieldsOf = new Map();
  plan.forEach(x => fieldsOf.set(x.key, (fieldsOf.get(x.key) || new Set()).add(x.field)));
  return erp2BomBoxPlan(skus.filter(m => fieldsOf.has(m._key || m.sku))).filter(x => fieldsOf.get(x.key).has(x.field));
}

/** Write that plan, each line to its own record. Answers '' or why it was not written. */
async function erp2BomBoxRun(plan) {
  if (!mdbCanEdit()) return MDB_NO_EDIT;
  let skus, still;
  try {
    /* read again just before writing: another PC may have typed on these SKUs since this page read them (2 Jan) */
    skus = ptList(await ptGet('pt_masterDB')).map(mdbYnFix);
    still = erp2BomBoxesStill(plan, skus);
    if (still.length) await ptPatch(Object.fromEntries(still.map(x => [`pt_masterDB/${x.key}/${x.field}`, x.value])));
  } catch (e) { return 'Not saved: ' + (e.message || e); }
  const ofKey = new Map();
  still.forEach(x => ofKey.set(x.key, Object.assign(ofKey.get(x.key) || {}, { [x.field]: x.value })));
  PTG.mdb = skus.map(m => (ofKey.has(m._key || m.sku) ? Object.assign({}, m, ofKey.get(m._key || m.sku)) : m));
  if (typeof PT !== 'undefined' && PT) PT.mdb = PTG.mdb;
  return '';
}
