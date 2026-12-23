/* ================= MASTER DATABASE PAGE: PRESENCE (WHERE A SKU IS NOW) =================
 * Ravi, 23 Dec 2026 ("Build both"): the Presence column and "Where it is" in the SKU form, from the ERP's own figures, worked out the
 * way the other screens do, never typed or stored here:
 *   production   pieces ordered and not yet through QC          the In Production figure of Replenishment (replenishment/in-production.js)
 *   store        pieces on the shelf, before any hold           the In stock figure of Finished Goods (inventory/finished-goods.js)
 *   amazon       FBA + AWD stock and the sales class A to D     the Replenishment snapshot (replenishment/replenishment.js)
 * The table is drawn first; the figures are read once after it, and again on Refresh. With the Presence column hidden they are read only
 * when a SKU form is opened.
 * WHEN SOMETHING GOES WRONG: a figure that is not read, refused or failed is never shown as 0. The cell names it with a question mark
 * and the form says why. Nothing here saves. */
const MDPW_ACCOUNTS = [['SP', 'Ridhi'], ['CPC', 'CPC']];
const MDPW_SOURCES = {
  production: { label: 'production', read: mdpwReadProduction },
  store: { label: 'FG store', read: mdpwReadStore },
  amazon: { label: 'Amazon', read: mdpwReadAmazon },
};
const MDPW_NO_QC = 'the QC checks did not come';
const MDPW_NO_ACCESS = 'your account has no access to it';
/* found: one entry per source once its read has ended, { of(sku) } or { why }. A source not in it is still being read. */
const MDPW = { round: 0, isAsked: false, isRefresh: false, found: {} };

/* ---- reading ---- */
/** Reads the three figures once; each shows as soon as it is in. */
function mdpwAsk() {
  if (MDPW.isAsked) return;
  MDPW.isAsked = true;
  const round = ++MDPW.round, isRefresh = MDPW.isRefresh;       // noted now: Refresh may be pressed while this round is still reading
  Object.keys(MDPW_SOURCES).forEach(name => mdpwReadOne(name, isRefresh).then(found => {
    if (round !== MDPW.round) return;       // Refresh was pressed meanwhile: these are the old figures
    MDPW.found[name] = found;
    mdpwFill();
  }));
}
/** Refresh: the figures are read again from the database, not from what this page already holds. */
function mdpwForget() { MDPW.round++; MDPW.isAsked = false; MDPW.isRefresh = true; MDPW.found = {}; }
async function mdpwReadOne(name, isRefresh) {
  const source = MDPW_SOURCES[name];
  try { return { of: await source.read(isRefresh) }; }
  catch (e) {
    console.warn('Master Database page: the ' + source.label + ' figures could not be read.', e);
    const says = String(e.message || e);
    return { why: /permission|denied|no access/i.test(says) ? MDPW_NO_ACCESS : 'could not be read: ' + says };
  }
}
/** sku => { pieces, orders }. An empty QC list means its read was refused, and the pieces still to make would come out too high. */
async function mdpwReadProduction(isRefresh) {
  SOX.rows = ptList(await ptGet('pt_salesOrders'));       // first: an account refused here is spared the big registers below
  if (isRefresh) await mdpwReadRegistersAgain();
  await loadInProd();
  if (INPROD_ERR || !INPROD_AT) throw new Error(INPROD_ERR || 'the orders are still being read');
  if (!obQcRows().length) throw new Error(MDPW_NO_QC);
  const making = inProdMap();
  return sku => { const row = making[obUC(sku)]; return { pieces: row ? row.qty : 0, orders: row ? row.sup.length : 0 }; };
}
/** The registers production is worked out from. The QC checks are read here because ptReadReg keeps the old ones, silently, when their
 * read fails; and the Quality Control screen's own copy, which every screen looks at first, must not stay behind. */
async function mdpwReadRegistersAgain() {
  const others = PTG_ALL.filter(register => register !== 'qc' && !PTG_MASTER.includes(register));
  const [checks] = await Promise.all([ptGet('pt_qcChecks'), ...others.map(ptReadReg)]);
  const rows = ptList(checks);
  if (!rows.length) throw new Error(MDPW_NO_QC);        // before anything is replaced: other screens still work from the old checks
  PTG.qc = rows;
  if (QC.checks) QC.checks = rows;
}
/** sku => pieces. The rows are kept to this read: other screens take a filled FGI.rows to mean the whole store is loaded. */
async function mdpwReadStore() {
  const rows = ptList(await ptGet('pt_fgiLedger'));
  if (!rows.length) throw new Error('the store list came back empty');
  const stock = fgiStock(rows);
  return sku => (stock.get(obUC(sku)) || { current: 0 }).current;
}
/** sku => { accounts: [{ name, units, salesClass }], missing }. missing names the Amazon accounts whose figures did not come. */
async function mdpwReadAmazon() {
  if (!(ME.admin || ME.repl) || ME.shopDataOnly) throw new Error(MDPW_NO_ACCESS);      // a Shopify-only account's copy carries no Amazon stock
  await loadReplCache(false);
  const read = MDPW_ACCOUNTS.filter(([id]) => REPL[id]), missing = MDPW_ACCOUNTS.filter(([id]) => !REPL[id]).map(([, name]) => name);
  if (!read.length) throw new Error(ACCESS_ERR || 'reload the page to try again');
  const books = read.map(([id, name]) => ({ name, rows: new Map(REPL[id].rows.map(r => [obUC(r.sku), { units: fbaStockOf(r), salesClass: mdpText(r.category) }])) }));
  return sku => ({ missing, accounts: books.filter(b => b.rows.has(obUC(sku))).map(b => Object.assign({ name: b.name }, b.rows.get(obUC(sku)))) });
}

/* ---- what is known of one SKU ---- */
/** { production, store, amazon, unknown }: a figure not known is left out and named in unknown as { label, why } (no why: still being read). */
function mdpwOf(sku) {
  const known = { unknown: [] };
  for (const [name, { label }] of Object.entries(MDPW_SOURCES)) {
    const found = MDPW.found[name];
    if (found && found.of) known[name] = found.of(sku); else known.unknown.push({ label, why: found ? found.why : '' });
  }
  const missing = known.amazon ? known.amazon.missing : [];
  if (missing.length) known.unknown.push({ label: 'Amazon ' + missing.join(', '), why: 'could not be read: reload the page to try again' });
  return known;
}
const mdpwUnits = amazon => amazon.accounts.reduce((sum, a) => sum + a.units, 0);
/** Said only when every place stock can lie in was read. */
const mdpwHasNoStock = known => !!known.amazon && !known.amazon.missing.length && known.store !== undefined && known.store <= 0 && mdpwUnits(known.amazon) === 0;

/* ---- drawing ---- */
const mdpwMark = (text, title, cls = '') => `<span class="mdpw-mark ${cls}" title="${esc(title)}">${esc(text)}</span>`;
function mdpwMarksHtml(sku) {
  const known = mdpwOf(sku), { production, store, amazon, unknown } = known, accounts = amazon ? amazon.accounts : [];
  const marks = accounts.filter(a => a.salesClass).map(a => mdpwMark((accounts.length > 1 ? a.name + ' ' : '') + a.salesClass, 'Sales class on Amazon ' + a.name, a.salesClass === 'A' ? 'mdpw-good' : ''));
  if (production && production.pieces) marks.push(mdpwMark('Making ' + nf(production.pieces), 'Pieces ordered and not yet through QC', 'mdpw-blue'));
  if (store) marks.push(mdpwMark('Store ' + nf(store), store < 0 ? 'More went out of the FG store than came in: check its entries' : 'Pieces in the FG store, before any hold', store < 0 ? 'mdpw-warn' : ''));
  if (accounts.length) marks.push(mdpwMark('Amazon ' + nf(mdpwUnits(amazon)), 'Units in FBA and AWD'));
  if (mdpwHasNoStock(known)) marks.push(mdpwMark('No stock', 'Nothing in the FG store or on Amazon', 'mdpw-warn'));
  return marks.join('') + mdpwUnknownHtml(unknown);
}
function mdpwUnknownHtml(unknown) {
  if (!unknown.length) return '';
  const failed = unknown.filter(u => u.why);
  if (!failed.length) return '<span class="muted">…</span>';
  return `<span class="muted" title="${esc(failed.map(u => u.label + ': ' + u.why).join('\n'))}">? ${esc(failed.map(u => u.label).join(', '))}</span>`;
}
function mdpwLinesHtml(sku) {
  const { production, store, amazon, unknown } = mdpwOf(sku), lines = [];
  if (amazon) lines.push(['Sales class on Amazon', amazon.accounts.filter(a => a.salesClass).map(a => a.name + ' ' + a.salesClass).join(' · ') || 'none']);
  if (production) lines.push(['In production', nf(production.pieces) + ' pieces' + (production.pieces ? ` on ${nf(production.orders)} ${production.orders === 1 ? 'order' : 'orders'}` : '')]);
  if (store !== undefined) lines.push(['FG store', nf(store) + ' pieces']);
  if (amazon) lines.push(['Amazon FBA and AWD', amazon.accounts.length ? amazon.accounts.map(a => `${a.name} ${nf(a.units)}`).join(' · ') + ' units' : 'not on Amazon under this SKU']);
  const notKnown = unknown.map(u => [u.label[0].toUpperCase() + u.label.slice(1), u.why || 'reading…']);
  return lines.concat(notKnown).map(([name, says]) => `<div><dt>${esc(name)}</dt><dd>${esc(says)}</dd></div>`).join('');
}
const mdpwCellHtml = r => `<span class="mdpw-marks" data-mdpwmarks="${esc(r.sku)}">${mdpwMarksHtml(r.sku)}</span>`;
const mdpwFormHtml = r => `<dl class="mdpf-uses" data-mdpwlines="${esc(r.sku)}">${mdpwLinesHtml(r.sku)}</dl>`;
/** Puts the figures into the cells and the form already on screen, so nothing is redrawn under the reader's hands. */
function mdpwFill() {
  document.querySelectorAll('[data-mdpwmarks]').forEach(el => { el.innerHTML = mdpwMarksHtml(el.dataset.mdpwmarks); });
  document.querySelectorAll('[data-mdpwlines]').forEach(el => { el.innerHTML = mdpwLinesHtml(el.dataset.mdpwlines); });
}
