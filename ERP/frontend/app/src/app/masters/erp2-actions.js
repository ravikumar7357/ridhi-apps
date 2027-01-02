/* ================= THE SKU ACTIONS ON THE NEW PAGES (Ravi, 30 Dec 2026) =================
 *
 * Change SKU, ASIN from Amazon, pictures, filling from the BOM, cloth per piece, fabric for printing and Custom SKUs, as the
 * old Master Database did them. Nothing is worked out a second time here: each action calls the old screen's own functions, so
 * it moves and writes exactly what the old button did. The Amazon backend's address and key stay in this page.
 *
 * Each action first answers what it would do ({ notes, table, go }) and writes only when go.run() is called.
 *
 * ERRORS: a list that could not be read stops the action with a sentence, before anything is written. A write that did not
 * happen rejects with a sentence. Pictures that could not be fetched are said in words; nothing else depends on them.
 */

/** Why this person may only look: '' when they may write. */
const erp2SkuRefusal = () => (mdbCanEdit() ? '' : MDB_NO_EDIT);
const erp2ConsRefusal = () => (ptCanEdit() ? '' : PT_NO_EDIT);
const erp2Said = (head, rows) => ({ head, rows: rows.map(r => r.map(v => (v === null || v === undefined ? '' : String(v)))) });

/** A preview with its button, or with the reason there is none. */
function erp2Preview(refusal, { notes, table, go, tick, also }) {
  if (refusal) return { notes: notes.concat(refusal), table, tick, also };
  return { notes, table, go, tick, also };
}

/** The master database and the masters lists, read afresh. */
const erp2FreshSkus = () => erp2Reach(() => Promise.all([erp2ReadMasters(), erp2ReadSkus()]));

/** Fill from BOM, ASIN and consumption work on the ticked SKUs, or on those on the list when none is ticked (30 Dec).
 *  An empty list means no SKU is on it (a search that found nothing), so none is looked at; only no list at all means every one. */
function erp2Asked(skus) {
  if (!skus) return () => true;
  const want = new Set(skus.map(obUC));
  return r => want.has(obUC(r.sku));
}
const erp2AskedNote = n => `${nf(n)} SKU(s) looked at: those ticked, or those on the list when none is ticked.`;

/** Asked again at the press: of these SKUs, the ones still there whose `fields` say what they said when the list was made. A
 *  deleted SKU is not made again, and what somebody typed since the preview stays (30 Dec). */
async function erp2Unmoved(rows, fields) {
  await erp2Reach(erp2ReadSkus);
  const now = new Map((PTG.mdb || []).map(r => [r._key, r]));
  const says = r => JSON.stringify(['sku'].concat(fields).map(f => r[f] ?? ''));
  return new Set(rows.filter(r => now.has(r._key) && says(now.get(r._key)) === says(r)).map(r => r._key));
}
const erp2LeftNote = n => (n ? ` ${nf(n)} SKU(s) left alone: deleted or changed since this list was made. Open it again to see them.` : '');

/* ---- Change SKU ---- */

/** Every register a code can stand in, read afresh: a rename moves only what it can see. */
async function erp2ReadRegisters() {
  await ptNeed(PTG_ALL, { why: 'masters change sku', force: true });
  if (PTG.err) throw new Error(`Nothing was changed: not every register could be read (${PTG.err}).`);
  PT.mdb = PTG.mdb;
  PTE.priority = (await erp2Reach(() => ptGet('pt_skuPriority'))) || {};
  const held = { checks: QC.checks, issue: QC.issue, fgi: FGI.rows, sales: SOX.rows, custom: PTE.custom, acc: ACC.ledger, vendor: VO.rows };
  QC.checks = QC.issue = FGI.rows = SOX.rows = PTE.custom = ACC.ledger = VO.rows = null;
  await mdbRenameLoadAll();
  const unread = [['QC checks', QC.checks], ['QC issuance', QC.issue], ['finished goods', FGI.rows], ['sales orders', SOX.rows],
    ['custom SKUs', PTE.custom], ['accessories', ACC.ledger], ['vendor orders', VO.rows]].filter(x => !x[1]).map(x => x[0]);
  if (!unread.length) return;
  QC.checks = QC.checks || held.checks; QC.issue = QC.issue || held.issue; FGI.rows = FGI.rows || held.fgi;
  SOX.rows = SOX.rows || held.sales; PTE.custom = PTE.custom || held.custom; ACC.ledger = ACC.ledger || held.acc; VO.rows = VO.rows || held.vendor;
  throw new Error(`Nothing was changed: ${unread.join(', ')} could not be read.`);
}

/** The renames of a sheet ("Old SKU", "New SKU"), checked as the old screen checks them. */
async function erp2RenamePlan(sheet) {
  const got = mdbRenameFromRows(sheet || []);
  if (got.err) throw new Error(got.err);
  if (!got.rows.length) throw new Error('There is no old and new SKU to change.');
  if (got.rows.length > MDB_RENAME_MAX) throw new Error(`${nf(got.rows.length)} changes is too many to write in one step. Split the file into ${nf(MDB_RENAME_MAX)} or fewer.`);
  await erp2ReadRegisters();
  const plan = mdbRenamePlan(got.rows);
  const upd = {};
  const moves = plan.errs.length ? 0 : plan.pairs.reduce((n, p) => n + mdbRenamePaths(p.from, p.to, upd), 0);
  return Object.assign(plan, { upd, moves });
}

async function erp2ChangeSku({ sheet }) {
  if (!sheet) return erp2Preview(erp2SkuRefusal(), { notes: ['The old code is changed everywhere it appears: job work, cutting, press, quality, orders, '
    + 'finished goods, sales and vendor orders, custom SKUs, accessories and the priority list, all in one step.'] });
  const plan = await erp2RenamePlan(sheet);
  if (plan.errs.length) return { notes: ['Nothing will be changed.'].concat(plan.errs) };
  return erp2Preview(erp2SkuRefusal(), {
    notes: [`${nf(plan.pairs.length)} SKU(s) to change. ${nf(plan.moves)} line(s) in other registers move with them.`],
    table: erp2Said(['Old SKU', 'New SKU'], plan.pairs.map(p => [p.from, p.to])),
    go: { label: `Change ${nf(plan.pairs.length)} SKU(s)`, run: () => erp2RenameRun(sheet) } });
}

/** Read and checked again at the press: the registers may have moved since the preview. */
async function erp2RenameRun(sheet) {
  if (!mdbCanEdit()) throw new Error(MDB_NO_EDIT);
  const plan = await erp2RenamePlan(sheet);
  if (plan.errs.length) throw new Error('Nothing was changed. ' + plan.errs.join(' '));
  await erp2Write(Object.keys(plan.upd), () => ptPatch(plan.upd, { timeoutMs: ERP2_SAVE_LIMIT_MS }));
  plan.pairs.forEach(p => mdbRenameLocal(p.from, p.to));
  return { said: `${nf(plan.pairs.length)} SKU(s) changed. ${nf(plan.moves)} line(s) moved with them.` };
}

/* ---- ASIN and Parent ASIN from Amazon ---- */

async function erp2Asin({ fix, skus }) {
  await erp2FreshSkus();
  await mdbAsinPlan(() => {});
  const P = MDB_ASIN, asked = erp2Asked(skus), plan = P.plan.filter(x => asked(x.r));
  const writes = mdbAsinWrites(!!fix).filter(w => asked(w.r));
  const differ = plan.filter(x => x.amz && x.cur && x.cur !== x.amz).length;
  const notOn = plan.filter(x => !x.amz && !x.cur).map(x => x.r);
  const notes = [erp2AskedNote(plan.length), `${nf(writes.filter(w => 'asin' in w.o).length)} ASIN(s) and ${nf(writes.filter(w => 'parentAsin' in w.o).length)} Parent ASIN(s) to write.`,
    `${nf(notOn.length)} SKU(s) have no listing on Amazon in either brand.`];
  if (P.A.err) notes.push(`Amazon's catalogue did not answer: ${P.A.err}. Some parents stay blank; run this again later.`);
  const now = (w, f) => (f in w.o ? w.o[f] || '(cleared)' : '');
  return erp2Preview(erp2SkuRefusal(), { notes,
    table: erp2Said(['SKU', 'ASIN now', 'New ASIN', 'Parent ASIN now', 'New Parent ASIN'],
      writes.map(w => [w.r.sku, w.r.asin, now(w, 'asin'), w.r.parentAsin, now(w, 'parentAsin')])),
    go: writes.length ? { label: `Write ${nf(writes.length)} SKU(s)`, run: () => erp2AsinRun(writes) } : undefined,
    tick: differ ? `Also correct ${nf(differ)} ASIN(s) that differ from Amazon's listing` : '',
    also: notOn.length ? { label: 'SKUs not on Amazon', table: erp2Said(['SKU', 'Brand', 'Article', 'Subtype', 'Color', 'Size'],
      notOn.map(r => [r.sku, r.brand, r.articleType, r.subtype, r.color, r.size])) } : undefined });
}

/** Writes what was shown, in one step. */
async function erp2AsinRun(writes) {
  if (!mdbCanEdit()) throw new Error(MDB_NO_EDIT);
  const unmoved = await erp2Unmoved(writes.map(w => w.r), ['asin', 'parentAsin']);
  const still = writes.filter(w => unmoved.has(w.r._key));
  const patch = mdbAsinPatch(still);
  if (still.length) await erp2Write(Object.keys(patch), () => ptPatch(patch, { timeoutMs: ERP2_SAVE_LIMIT_MS }));
  return { said: `${nf(still.length)} SKU(s) written from Amazon.` + erp2LeftNote(writes.length - still.length) };
}

/* ---- pictures ---- */

const erp2PictureTable = skus => erp2Said(['SKU', 'Picture'], skus.map(s => [s, ptImgOf(s) || '']).filter(x => x[1]));

/** The picture links of the SKUs on screen; the button asks Amazon again for those without a link of their own. */
async function erp2Pictures({ skus }) {
  await erp2FreshSkus();
  await ptImgShared();
  await mdbImgCacheLoad();
  const shown = (skus || []).slice(0, PMDB_MAX).map(obUC);
  const table = erp2PictureTable(shown);
  return { notes: [`${nf(table.rows.length)} of the ${nf(shown.length)} SKU(s) shown have a picture link.`], table,
    go: { label: 'Ask Amazon for pictures', run: async () => {
      MDBIMG.msg = '';
      await ptImgFill(shown, true);
      return { said: MDBIMG.msg || 'Pictures are up to date.', table: erp2PictureTable(shown) };
    } } };
}

/* ---- fill from the BOM (the old "Apply recipes") ---- */

async function erp2FromBom({ skus }) {
  await erp2FreshSkus();
  const rows = (PTG.mdb || []).filter(erp2Asked(skus));
  const old = recipeApplyPlan(rows);
  const plan = { fill: old.fill, change: old.change, boxes: erp2BomBoxPlan(erp2RowsAfter(rows, old)) };
  const all = plan.fill.concat(plan.boxes, plan.change);
  return erp2Preview(erp2SkuRefusal(), {
    notes: [erp2AskedNote(rows.length)].concat(all.length ? [`${nf(plan.fill.length + plan.boxes.length)} blank(s) to fill and ${nf(plan.change.length)} value(s) to change.`,
      'A changed value overwrites what somebody typed on that SKU: read those first.'] : ['Each of them already matches its BOM.']),
    table: erp2Said(['SKU', 'Field', 'Now', 'From the BOM'], all.map(x => [x.sku, x.label, x.from === '' ? '(blank)' : x.from, x.to])),
    go: all.length ? { label: 'Write them', run: () => erp2FromBomRun(plan, rows) } : undefined });
}

/** The plan says 'yes' or 'no' for a Yes/No box, to be read by people. Written as words, the old writer takes Zip as
 *  not said and wipes the zip size (found in the demo, 30 Dec), so the new pages hand it true or false. */
function erp2YesNoAsStored(changes) {
  const yesNo = new Set(RECIPE_FIELDS.filter(([, , kind]) => kind === 'yn').map(([field]) => field));
  return changes.map(x => (yesNo.has(x.field) ? Object.assign({}, x, { to: x.to === 'yes' }) : x));
}

/** The SKUs as they will be once the old fields are written: a polybag's type goes with the polybag, a ruffle's process with the ruffle. */
function erp2RowsAfter(rows, { fill, change }) {
  const ofKey = new Map();
  fill.concat(erp2YesNoAsStored(change)).forEach(x => { const key = x.key || x.sku; ofKey.set(key, Object.assign(ofKey.get(key) || {}, { [x.field]: x.to })); });
  return rows.map(r => Object.assign({}, r, ofKey.get(r._key || r.sku)));
}

/** The old screen's own write: it answers with words when it did not happen. */
async function erp2FromBomRun(plan, rows) {
  const all = plan.fill.concat(plan.change, plan.boxes);
  const planned = new Set(all.map(x => x.sku)), shown = rows.filter(r => planned.has(r.sku));
  const unmoved = await erp2Unmoved(shown, [...new Set(all.map(x => x.field))]);
  /* the old writer goes by SKU code, so one record of a code that moved holds back that code */
  const moved = new Set(shown.filter(r => !unmoved.has(r._key)).map(r => r.sku));
  const still = list => list.filter(x => !moved.has(x.sku));
  const fill = still(plan.fill), change = still(plan.change), boxes = still(plan.boxes);
  if (fill.length + change.length + boxes.length) {
    const old = fill.length + change.length ? await recipeApplyRun({ fill, change: erp2YesNoAsStored(change) }) : '';
    const err = old || (boxes.length ? await erp2BomBoxRun(boxes) : '');
    await erp2Refresh(['pt_masterDB']);
    if (err) throw new Error(err);
  }
  return { said: `${nf(fill.length + boxes.length)} blank(s) filled and ${nf(change.length)} value(s) changed.` + erp2LeftNote(moved.size) };
}

/* ---- cloth per piece, and writing it as consumption ---- */

const ERP2_CONS_HEAD = ['SKU', 'Article', 'Size', 'Raw cut', 'Off which roll', 'Across', 'Waste', 'Panels', 'Cloth a piece (m)', 'Stored now (m)', 'Change (m)'];
const erp2M3 = v => (Math.round(v * 1000) / 1000).toFixed(3);

function erp2ConsLine({ row: r, stored, plan: p }) {
  const article = r.subtype || r.articleType || '';
  if (p.why) return [r.sku, article, r.size, '', p.why, '', '', '', '', stored > 0 ? erp2M3(stored) : '', ''];
  return [r.sku, article, r.size, `${p.cut.w}" x ${p.cut.l}"`, `${p.fabric} ${p.widthIn}"${p.namedUnfit ? ` (${p.named} is too narrow)` : ''}`,
    p.across, `${Math.round(p.waste * 100)}%`, p.panels, erp2M3(p.metres), stored > 0 ? erp2M3(stored) : 'none',
    stored > 0 ? (p.metres >= stored ? '+' : '') + erp2M3(p.metres - stored) : ''];
}

/** The worksheet of the SKUs on screen; the button writes the worked-out figure where it differs. */
async function erp2Consumption({ skus }) {
  await erp2FreshSkus();
  const rows = (PTG.mdb || []).filter(erp2Asked(skus))
    .map(r => ({ row: r, stored: parseFloat(r.consumption) || 0, plan: ptConsPlan(r) }))
    .sort((a, b) => String(a.row.sku || '').localeCompare(String(b.row.sku || '')));
  const done = rows.filter(x => !x.plan.why);
  const change = done.filter(x => x.row._key && Math.abs(x.plan.metres - x.stored) > 0.005);
  const big = change.filter(x => x.stored > 0 && Math.abs(x.plan.metres - x.stored) > 0.25 * x.stored);
  return erp2Preview(erp2ConsRefusal(), {
    notes: [
      `${nf(rows.length)} SKU(s): ${nf(done.length)} worked out, ${nf(rows.length - done.length)} cannot be. ${PT_MARGIN_IN}" stitching margin, then the roll that wastes least.`,
      `${nf(change.length)} would change, ${nf(change.filter(x => !(x.stored > 0)).length)} of them have no figure now, ${nf(big.length)} move by more than a quarter.`],
    table: erp2Said(ERP2_CONS_HEAD, rows.map(erp2ConsLine)),
    go: change.length ? { label: `Write ${nf(change.length)} figure(s)`, run: () => erp2ConsRun(change) } : undefined });
}

async function erp2ConsRun(change) {
  if (!ptCanEdit()) throw new Error(PT_NO_EDIT);
  const unmoved = await erp2Unmoved(change.map(x => x.row), ['consumption']);
  const still = change.filter(x => unmoved.has(x.row._key)), patch = {};
  still.forEach(x => { patch[`pt_masterDB/${x.row._key}/consumption`] = mdbM2(x.plan.metres); });
  if (still.length) await erp2Write(Object.keys(patch), () => ptPatch(patch, { timeoutMs: ERP2_SAVE_LIMIT_MS }));
  return { said: `${nf(still.length)} SKU(s) updated.` + erp2LeftNote(change.length - still.length) };
}

/* ---- the two lists that are only read here ---- */

async function erp2FabricPrinting() {
  await erp2FreshSkus();
  await ptImgShared();
  const rows = fsRows({});
  return { notes: [`${nf(rows.length)} fabric SKU(s) built from the master database. A colour marked "check" is called by more than one name.`],
    table: erp2Said(['Colour code', 'Colour', 'Brand', 'Fabric', 'Print direction', 'SKU', 'Picture'],
      rows.map(r => [r.code, r.colour + (r.alsoCalled.length ? ' (check)' : ''), r.brandName, r.fabric + (r.side ? ' · ' + r.side : ''), r.dir, r.sku, r.imageUrl])) };
}

async function erp2CustomSkus() {
  const rows = ptList(await erp2Reach(() => ptGet('pt_customSkus'))).filter(r => r && r.sku)
    .sort((a, b) => String(a.sku).localeCompare(String(b.sku)));
  return { notes: [`${nf(rows.length)} custom SKU(s). They are one-off items, kept apart from the master database.`],
    table: erp2Said(['SKU', 'Shop name', 'Brand', 'Article', 'Subtype', 'Color', 'Size', 'Fabric', 'Consumption', 'Picture'],
      rows.map(r => [r.sku, r.shopName, r.brand, r.articleType, r.subtype, r.color, r.size, r.fabric, r.consumption, r.imageUrl])) };
}

const ERP2_SKU_ACTIONS = { changeSku: erp2ChangeSku, asin: erp2Asin, pictures: erp2Pictures, fromBom: erp2FromBom,
  consumption: erp2Consumption, fabricPrinting: erp2FabricPrinting, customSkus: erp2CustomSkus };

/** The new pages' one way into these actions. */
function erp2SkuAction(id, ask) {
  if (spIsVendor() || !Object.prototype.hasOwnProperty.call(ERP2_SKU_ACTIONS, id)) return Promise.reject(new Error('This is not available on this sign-in.'));
  return ERP2_SKU_ACTIONS[id](ask || {});
}
