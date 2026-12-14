/* ================= LISTING · CREATE LISTING — IMPORT FROM STOCK FILE (1 Dec 2026) =================
 * Step 2 (both tabs): "Import from stock file" reads the manager's .xlsx ("Stock_Required_Ridhi__CPC_1.xlsx", sheet "replenishment-YYYY-MM-DD",
 * ~4,500 rows: SKU, Brand, ASIN, Parent ASIN, Color, Size, Sub-Category, Status, Total Stock, Warehouse, Fulfillable, L7 … In Production).
 *   • Only Status = "Need Listing" rows are offered, grouped into FAMILIES by Brand + Color + Sub-Category
 *     ("CPC · Autumn Vine · Round Tablecloth · 6 sizes"); filter by brand / sub-category; tick one or more.
 *   • Use → our basics get the brand, colour(s) and size(s); step 3's rows are the file's rows with the file's EXACT SKUs (the SKU generator
 *     is never run for them), each with the file's ASIN and Parent ASIN.
 *   • Sizes are written in house style (60x90 → "90x60 Inch", "90 Round" → "90 Inch Round"); the SKU never changes.
 *   • The template follows the sub-category: the product type our listings of that sub-category have in the listing cache (the picked
 *     SKUs, else the file's other rows of the same sub-category), else Tablecloth → TABLECLOTH; its saved template is chosen, or the
 *     person is asked to upload it.
 *   • Flagged in plain words, never fixed silently: a size that does not fit the sub-category (72x140 under "Square Tablecloth"), a SKU
 *     twice in the file, a missing colour / size, a brand we do not sell under.
 *   • A row with an ASIN is already on Amazon: "this row will UPDATE it". Its Listing Action is "Edit (Partial Update)" — only the columns
 *     we fill change — never "Create or Replace (Full Update)" (that wipes the pictures and attributes left empty). Full Update per row only
 *     on purpose, with a warning; then Amazon's own pictures and text are written back instead of left empty.
 *   • What Amazon has now (the listing cache: title, bullets, pictures, price, status) is shown on the row; only what is missing is filled;
 *     a title Amazon has is kept unless the person picks the new one after seeing old vs new.
 * Nothing is sent to Amazon. Every name starts with sf / SF. */

const SF_NEED = /^need\s*listing$/i;
const SF_COLS = { sku: /^sku$/i, brand: /^brand$/i, asin: /^asin$/i, pasin: /^parent\s*asin$/i, colour: /^colou?r$/i, size: /^size$/i, sub: /^sub[\s-]*categor(y|ies)$/i, status: /^status$/i };
const SF_SLOTS = ['MAIN', 'PT01', 'PT02', 'PT03', 'PT04', 'PT05', 'PT06', 'PT07', 'PT08'];
let SF = { file: '', at: 0, sheet: '', total: 0, rows: [], sibs: {}, brand: '', sub: '', pick: new Set(), msg: '', busy: false };

const sfEsc = s => String(s == null ? '' : s).replace(/[<>&"]/g, ch => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[ch]));
const sfLine = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const sfLow = s => sfLine(s).toLowerCase();
const sfFamKey = r => [sfLow(r.brand), sfLow(r.colour), sfLow(r.sub)].join('|');
// "Ridhi" → ['Ridhi', 'SP'] (create-wizard.js CW_BRANDS); a brand we do not sell under → null
const sfBrandOf = b => (typeof CW_BRANDS !== 'undefined' ? CW_BRANDS : [['Ridhi', 'SP'], ['Whimsical Corner', 'SP'], ['CPC', 'CPC']]).find(x => sfLow(x[0]) === sfLow(b) || sfLow(x[0]).replace(/^the /, '') === sfLow(b).replace(/^the /, '')) || null;
// the imported rows of the listing being made (flat-file.js keeps them in its own state, so they travel with the draft)
const sfRows = () => (CL && CL.ff && CL.ff.imp && Array.isArray(CL.ff.imp.rows) ? CL.ff.imp.rows : []);

/* ============================================================================================
 * 1. READ THE FILE
 * ============================================================================================ */
/** The stock file: → { ok, sheet, total, rows: [{ line, sku, brand, asin, pasin, colour, size, sub }] (Need Listing only), sibs: { sub: [sku…] } }
 *  or { ok: false, error }. sibs: other rows of each sub-category (their product type is looked up in the listing cache). */
async function sfParse(bytes, name) {
  let files;
  try { files = await ffUnzip(bytes); } catch (e) { return { ok: false, error: 'That is not an Excel file (.xlsx).' }; }
  if (!files['xl/workbook.xml']) return { ok: false, error: 'That is not an Excel workbook.' };
  const shared = ffShared(files), book = ffBook(files);
  const sh = book.sheets.find(s => /^replenishment/i.test(s.name.trim())) || book.sheets[0];
  if (!sh || !files[sh.path]) return { ok: false, error: 'The file has no sheet to read.' };
  const all = ffRowsOf(ffText(files[sh.path]), shared);
  const head = all.slice(0, 10).find(r => r.cells.some(c => SF_COLS.sku.test(sfLine(c))) && r.cells.some(c => SF_COLS.status.test(sfLine(c))));
  if (!head) return { ok: false, error: `No "SKU" and "Status" columns in the first rows of "${sh.name}" — is this the stock file (Stock Required …)?` };
  const ix = {};
  Object.keys(SF_COLS).forEach(k => { ix[k] = head.cells.findIndex(c => SF_COLS[k].test(sfLine(c))); });
  const miss = ['brand', 'colour', 'size', 'sub'].filter(k => ix[k] < 0);
  if (miss.length) return { ok: false, error: `The stock file has no ${miss.map(k => ({ brand: 'Brand', colour: 'Color', size: 'Size', sub: 'Sub-Category' }[k])).join(' / ')} column.` };
  const get = (r, k) => (ix[k] >= 0 ? sfLine(r.cells[ix[k]]) : '');
  const rows = [], sibs = {};
  let total = 0;
  all.filter(r => r.r > head.r).forEach(r => {
    const sku = get(r, 'sku');
    if (!sku) return;
    total++;
    const sub = get(r, 'sub');
    if (SF_NEED.test(get(r, 'status'))) rows.push({ line: r.r, sku, brand: get(r, 'brand'), asin: get(r, 'asin').toUpperCase(), pasin: get(r, 'pasin').toUpperCase(), colour: get(r, 'colour'), size: get(r, 'size'), sub });
    else if (sub) { const k = sfLow(sub); (sibs[k] = sibs[k] || []).length < 40 && sibs[k].push(sku); }
  });
  return { ok: true, sheet: sh.name, total, rows, sibs, name: String(name || '') };
}
/** A file picked / dropped in step 2. */
async function sfUpload(file) {
  SF.busy = true; SF.msg = ''; sfRedraw();
  const bytes = file && file.arrayBuffer ? new Uint8Array(await file.arrayBuffer()) : file;
  const p = await sfParse(bytes, file && file.name);
  SF.busy = false;
  if (!p.ok) { SF.msg = p.error; return sfRedraw(); }
  Object.assign(SF, { file: p.name || 'stock file', at: Date.now(), sheet: p.sheet, total: p.total, rows: p.rows, sibs: p.sibs, brand: '', sub: '', pick: new Set() });
  SF.msg = p.rows.length ? '' : `No row of "${p.sheet}" has Status "Need Listing".`;
  return sfRedraw();
}

/* ============================================================================================
 * 2. FAMILIES AND FLAGS
 * ============================================================================================ */
const sfNums = s => (String(s || '').match(/\d+(?:\.\d+)?/g) || []).map(Number);
/** Does the size fit the sub-category? Round → one number (or "Round"); Square → two equal numbers; Rectangular / Oblong → two different. */
function sfSizeFits(sub, size) {
  const n = sfNums(size), s = sfLow(sub);
  if (!n.length) return true;
  const round = /round|dia/i.test(size) || n.length === 1;
  if (/\bround\b/.test(s)) return round;
  if (/\bsquare\b/.test(s)) return n.length === 2 && n[0] === n[1];
  if (/\b(rectangular|rectangle|oblong)\b/.test(s)) return n.length === 2 && n[0] !== n[1];
  return true;
}
// its sub-category word for a size that does not fit: 72x140 → "Rectangular"
const sfSizeIs = size => { const n = sfNums(size); return /round/i.test(size) || n.length === 1 ? 'Round' : n.length === 2 ? (n[0] === n[1] ? 'Square' : 'Rectangular') : ''; };
/** Every flag of the Need Listing rows: { sku: [{ sev: err | warn | info, msg }] }. Whole-file checks (a SKU twice) see every row. */
function sfFlagsOf(rows) {
  const out = {}, add = (r, sev, msg) => (out[r.sku + '|' + r.line] = out[r.sku + '|' + r.line] || []).push({ sev, msg });
  const seen = new Map();
  rows.forEach(r => seen.set(sfLow(r.sku), (seen.get(sfLow(r.sku)) || []).concat(r.line)));
  rows.forEach(r => {
    const twice = seen.get(sfLow(r.sku));
    if (twice.length > 1) add(r, 'err', `SKU ${r.sku} is in the file ${twice.length} times (rows ${twice.join(', ')}) — keep one in the stock file`);
    if (!r.colour) add(r, 'err', `Row ${r.line} (${r.sku}): no colour in the file`);
    if (!r.size) add(r, 'err', `Row ${r.line} (${r.sku}): no size in the file`);
    if (!sfBrandOf(r.brand)) add(r, 'err', `Row ${r.line} (${r.sku}): brand "${r.brand || '—'}" is not one of ours (Ridhi, Whimsical Corner, CPC)`);
    if (r.size && r.sub && !sfSizeFits(r.sub, r.size)) add(r, 'warn', `${r.sku}: ${r.size} is not a ${sfLow(r.sub).replace(/ tablecloth$/, '')} size (it looks ${sfSizeIs(r.size)}), but the file says "${r.sub}" — check the size or the sub-category`);
    if (r.asin) add(r, 'info', `already on Amazon (${r.asin}) — this row will UPDATE it`);
  });
  return out;
}
const sfFlags = r => (sfFlagsOf(SF.rows.length ? SF.rows : sfRows())[r.sku + '|' + r.line] || []);
/** The families: [{ key, brand, colour, sub, rows (bigger sizes first), flags: { err, warn, info } }], by brand, sub-category, colour. */
function sfFamilies(rows) {
  rows = rows || SF.rows;
  const flags = sfFlagsOf(rows), m = new Map();
  rows.forEach(r => { const k = sfFamKey(r); const f = m.get(k) || { key: k, brand: r.brand, colour: r.colour, sub: r.sub, rows: [] }; f.rows.push(r); m.set(k, f); });
  const big = z => { const n = sfNums(z); return n.length ? Math.max(...n) * 1000 + Math.min(...n) : 0; };
  return [...m.values()].map(f => {
    f.rows.sort((a, b) => big(b.size) - big(a.size));
    const all = f.rows.flatMap(r => flags[r.sku + '|' + r.line] || []);
    f.flags = { err: all.filter(x => x.sev === 'err'), warn: all.filter(x => x.sev === 'warn'), info: all.filter(x => x.sev === 'info') };
    f.name = `${f.brand || '—'} · ${f.colour || 'no colour'} · ${f.sub || 'no sub-category'} · ${f.rows.length} size${f.rows.length === 1 ? '' : 's'}`;
    return f;
  }).sort((a, b) => sfLow(a.brand).localeCompare(sfLow(b.brand)) || sfLow(a.sub).localeCompare(sfLow(b.sub)) || sfLow(a.colour).localeCompare(sfLow(b.colour)));
}

/* ============================================================================================
 * 3. WHICH TEMPLATE — by the sub-category
 * ============================================================================================ */
// What our listings say their product type is: the picked SKUs first, then the file's other rows of the same sub-category (the listing cache)
function sfPtOf(fam) {
  const n = {};
  const look = sku => { const m = typeof lmGet === 'function' ? lmGet(sku) : null; if (m && m.pt) n[String(m.pt).toUpperCase()] = (n[String(m.pt).toUpperCase()] || 0) + 1; };
  fam.rows.forEach(r => look(r.sku));
  if (!Object.keys(n).length) (SF.sibs[sfLow(fam.sub)] || []).forEach(look);
  const best = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
  if (best) return { pt: best[0], from: 'our listings of this sub-category' };
  if (/tablecloth|table cloth/i.test(fam.sub)) return { pt: 'TABLECLOTH', from: 'the sub-category' };
  // a saved template whose product type names the sub-category's last word (Napkin → …NAPKIN…, Pillow Cover → PILLOW_COVER)
  const words = sfLow(fam.sub).split(/[^a-z]+/).filter(w => w.length > 2);
  const saved = (typeof FF !== 'undefined' ? FF.index || [] : []).find(x => words.length && String(x.pt).toLowerCase().includes(words[words.length - 1]));
  if (saved) return { pt: saved.pt, from: 'a saved template' };
  return { pt: '', from: '' };
}
// "Round Tablecloth" → "Tablecloth" (the product name of our basics)
const sfProductOf = sub => sfLine(String(sub || '').replace(/^(round|rectangular|rectangle|square|oval|oblong|embroidery|embroidered|plain|border|ruffle|piping)\s+/i, '')) || sfLine(sub);

/* ============================================================================================
 * 4. USE THE PICKED FAMILIES
 * ============================================================================================ */
/** The ticked families into the listing: brand, colours, sizes into our basics; the rows (exact SKUs, ASINs) into step 3; the template of
 *  their product type chosen (or asked for). One brand and one product type per file. → true when used. */
async function sfUse() {
  const fams = sfFamilies().filter(f => SF.pick.has(f.key));
  if (!fams.length) { SF.msg = 'Tick at least one family.'; return sfRedraw(); }
  const brands = [...new Set(fams.map(f => sfLow(f.brand)))];
  if (brands.length > 1) { SF.msg = `One brand per file — you ticked ${fams.map(f => f.brand).filter((b, i, a) => a.indexOf(b) === i).join(' and ')} families. Untick one brand.`; return sfRedraw(); }
  const br = sfBrandOf(fams[0].brand);
  if (!br) { SF.msg = `"${fams[0].brand}" is not one of our brands — it cannot be listed from here.`; return sfRedraw(); }
  const pts = fams.map(f => Object.assign({ f }, sfPtOf(f)));
  const kinds = [...new Set(pts.map(p => p.pt || '?'))];
  if (kinds.length > 1) { SF.msg = `These families need different Amazon templates (${pts.map(p => `${p.f.sub}: ${p.pt || 'unknown'}`).filter((v, i, a) => a.indexOf(v) === i).join(', ')}) — one template per file: tick families of one kind.`; return sfRedraw(); }
  const pt = pts[0].pt;
  if (pt && typeof cwPtChange === 'function') cwPtChange(pt);
  else if (pt) CL.pt = pt;
  const rows = fams.flatMap(f => f.rows);
  const wb = typeof cwWb === 'function' ? cwWb() : null;
  if (wb) {
    wb.brandName = br[0];
    wb.colours = [...new Set(rows.map(r => r.colour).filter(Boolean))].join('\n');
    wb.sizes = [...new Set(rows.map(r => r.size).filter(Boolean))].join('\n');
    if (!wb.product) wb.product = sfProductOf(fams[0].sub);
    if (typeof cwSync === 'function') cwSync();
  }
  const s = ffS();
  s.imp = { file: SF.file, sheet: SF.sheet, at: Date.now(), fams: fams.map(f => f.name), rows: rows.map(r => ({ line: r.line, sku: r.sku, brand: r.brand, asin: r.asin, pasin: r.pasin, colour: r.colour, size: r.size, sub: r.sub })) };
  s.over = {};
  if (typeof FF !== 'undefined') { FF.memo.k = ''; FF.checked = null; FF.sel = ''; }
  // the template of their product type: chosen when saved; else asked for in step 1
  let tplMsg = '';
  if (!pt) tplMsg = `Which Amazon template is "${fams[0].sub}"? Upload it in Step 1 — its product type is read from the file.`;
  else if (typeof ffTemplateLoad === 'function') {
    const t = typeof FF !== 'undefined' && FF.tpl[pt] ? FF.tpl[pt] : await ffTemplateLoad(pt);
    tplMsg = t ? `The ${pt} template is chosen (${pts[0].from === 'the sub-category' ? 'by the sub-category' : 'the product type of ' + pts[0].from}).` : `No saved ${pt} template yet — upload Amazon's ${pt} template in Step 1.`;
  }
  const upd = rows.filter(r => r.asin).length;
  CL.msg = `Imported ${rows.length} row${rows.length === 1 ? '' : 's'} from ${SF.file}: ${fams.map(f => f.name).join('; ')}. The SKUs are the file's own.${upd ? ` ${upd} already on Amazon — they will be UPDATED (Partial Update).` : ''} ${tplMsg}`.trim();
  SF.msg = '';
  if (typeof ffDraftSoon === 'function') ffDraftSoon();
  if (typeof clDraw === 'function') clDraw();
  return true;
}
/** Back to typed colours and sizes (the imported rows go; the stock file stays loaded to pick again). */
function sfClear() {
  const s = ffS();
  s.imp = null; s.over = {};
  if (typeof FF !== 'undefined') { FF.memo.k = ''; FF.checked = null; FF.sel = ''; }
  CL.msg = 'Import removed — colours and sizes are typed again.';
  if (typeof ffDraftSoon === 'function') ffDraftSoon();
  if (typeof clDraw === 'function') clDraw();
}

/* ============================================================================================
 * 5. WHAT AMAZON HAS NOW (the listing cache + Listing Health) — and what we write
 * ============================================================================================ */
/** { known, title, bullets, desc, kw, hl, imgs: [url…], va, price, status, psku, theme } for an imported row's SKU. known: the cache has it. */
function sfNow(row) {
  const m = typeof lmGet === 'function' ? lmGet(row.sku) : null;
  let h = null;
  ['SP', 'CPC'].forEach(b => { if (!h) h = ((typeof HEALTH !== 'undefined' && HEALTH[b] && HEALTH[b].rows) || []).find(r => String(r.sku) === row.sku) || null; });
  const src = (m && m.cat && m.cat.img) || (m && m.img) || {};
  const imgs = SF_SLOTS.map(slot => { const v = src[slot]; return typeof v === 'string' ? v : v && (v.u || v.url) || ''; });
  while (imgs.length && !imgs[imgs.length - 1]) imgs.pop();
  return { known: !!m, title: String((m && (m.t || (m.cat && m.cat.t))) || (h && h.title) || ''), bullets: ((m && m.bl) || []).map(String).filter(Boolean), desc: String((m && m.d) || ''),
    kw: String((m && m.kw) || ''), hl: ((m && m.hl) || []).map(String).filter(Boolean).join(' '), imgs, va: (m && m.va) || {}, price: h && Number(h.price) > 0 ? Number(h.price) : null,
    status: String((h && h.status) || (m && m.as) || ''), psku: String((m && m.psku) || ''), theme: String((m && m.theme) || '') };
}
const SF_TEXT = ['title', 'bullets', 'desc', 'kw', 'hl'];
const SF_TEXT_NAME = { title: 'Title', bullets: 'Bullet points', desc: 'Description', kw: 'Search terms', hl: 'Item Highlights' };
/** Do we write our new text for this field (true), or keep Amazon's (false)? The person's pick, else: Amazon has it → keep. */
function sfWrite(row, f) {
  const use = ((row.over || {}).use || {})[f];
  if (use) return use === 'new';
  const now = sfNow(row);
  const has = f === 'bullets' ? now.bullets.length > 0 : !!String(now[f] || '').trim();
  return !has;
}
/** The row's parent SKU: Amazon's (the cache: this SKU's, else a sibling's of the same Parent ASIN), else the one typed. '' = unknown. */
function sfParentSku(row) {
  const own = sfNow(row).psku;
  if (own) return own;
  const typed = ((ffS().impParent || {})[row.pasin] || '').trim();
  if (typed) return typed;
  if (row.pasin) {
    let p = '';
    ['SP', 'CPC'].forEach(b => ((typeof HEALTH !== 'undefined' && HEALTH[b] && HEALTH[b].rows) || []).forEach(r => { if (!p && r.parent === row.pasin && typeof lmGet === 'function') { const m = lmGet(r.sku, b); if (m && m.psku) p = m.psku; } }));
    if (p) return p;
  }
  return '';
}
// The family's variation theme on Amazon: this SKU's, its parent's, else a sibling's of the same Parent ASIN (never guessed from what varies
// in the file — 6 sizes of one colour of a COLOR/SIZE family are still COLOR/SIZE)
function sfThemeOf(row) {
  const own = sfNow(row).theme;
  if (own) return own;
  const p = sfParentSku(row), m = p && typeof lmGet === 'function' ? lmGet(p) : null;
  if (m && m.theme) return m.theme;
  let t = '';
  if (row.pasin) ['SP', 'CPC'].forEach(b => ((typeof HEALTH !== 'undefined' && HEALTH[b] && HEALTH[b].rows) || []).forEach(r => { if (!t && r.parent === row.pasin && typeof lmGet === 'function') { const x = lmGet(r.sku, b); if (x && x.theme) t = x.theme; } }));
  return t;
}
const sfPartial = row => !!(row && row.imp) && row.action !== 'full';

/* ============================================================================================
 * 6. STEP 2'S CARD
 * ============================================================================================ */
function sfHtml() {
  const imp = sfRows(), s = CL.ff && CL.ff.imp;
  const fileBtn = label => `<label class="${SF.rows.length ? 'ghost im-b' : 'sp-main'} sf-file" style="width:auto;padding:5px 14px">${label}<input type="file" accept=".xlsx,.xlsm" data-sf-file="1" hidden></label>`;
  const head = `<div class="cw-h">Import from stock file <small class="muted">the manager's Stock Required .xlsx — only Status "Need Listing" rows; the SKUs stay exactly as in the file</small></div>`;
  if (imp.length) {
    const upd = imp.filter(r => r.asin).length;
    return `<div class="cw-card sf-card" id="sfCard">${head}<div class="cw-found">✓ ${imp.length} row${imp.length === 1 ? '' : 's'} from ${sfEsc(s.file)}: ${sfEsc((s.fams || []).join('; '))}${upd ? ` · <b>${upd} already on Amazon — will be UPDATED (Partial Update)</b>` : ''}</div>`
      + `<div class="cw-row" style="margin-top:6px"><button type="button" class="ghost im-b" data-sf="clear">Remove the import</button>${SF.rows.length ? '<button type="button" class="ghost im-b" data-sf="again">Pick other families</button>' : ''}</div></div>`;
  }
  if (!SF.rows.length) return `<div class="cw-card sf-card" id="sfCard">${head}<div class="cw-row">${SF.busy ? '<span class="muted"><span class="spin"></span> Reading the file…</span>' : fileBtn('Import from stock file')}</div>${SF.msg ? `<div class="cw-warn" data-sf-msg>${sfEsc(SF.msg)}</div>` : ''}</div>`;
  const fams = sfFamilies();
  const by = k => fams.reduce((a, f) => { a[f[k]] = (a[f[k]] || 0) + f.rows.length; return a; }, {});
  const brands = by('brand'), subs = by('sub');
  const shown = fams.filter(f => (!SF.brand || f.brand === SF.brand) && (!SF.sub || f.sub === SF.sub));
  const picked = fams.filter(f => SF.pick.has(f.key)), nRows = picked.reduce((a, f) => a + f.rows.length, 0);
  const sel = (k, all, map) => `<select data-sf-in="${k}"><option value="">${all}</option>${Object.keys(map).sort().map(v => `<option value="${sfEsc(v)}"${SF[k] === v ? ' selected' : ''}>${sfEsc(v)} (${map[v]})</option>`).join('')}</select>`;
  const famHtml = f => {
    const on = SF.pick.has(f.key);
    const flag = [...f.flags.err.map(x => `<li class="err">✕ ${sfEsc(x.msg)}</li>`), ...f.flags.warn.map(x => `<li class="ff-warn">⚠ ${sfEsc(x.msg)}</li>`)];
    const upd = f.rows.filter(r => r.asin).length;
    return `<label class="sf-fam${on ? ' is-on' : ''}"><input type="checkbox" data-sf-pick="${sfEsc(f.key)}"${on ? ' checked' : ''}><span class="sf-fam-b"><b>${sfEsc(f.name)}</b>`
      + `<small class="muted">${f.rows.map(r => `${sfEsc(r.size || '—')} <span class="ui-mono">${sfEsc(r.sku)}</span>`).join(' · ')}</small>`
      + (upd ? `<small class="sf-upd">${upd === f.rows.length ? 'All' : upd} already on Amazon — will be UPDATED</small>` : '')
      + (flag.length ? `<ul class="sf-flags">${flag.join('')}</ul>` : '') + '</span></label>';
  };
  return `<div class="cw-card sf-card" id="sfCard">${head}`
    + `<div class="cw-found sf-sum">${sfEsc(SF.file)} · sheet ${sfEsc(SF.sheet)} · ${SF.total.toLocaleString('en-US')} rows · <b>${SF.rows.length} Need Listing</b> (${Object.entries(brands).map(([b, n]) => `${sfEsc(b)} ${n}`).join(', ')}) in ${fams.length} families ${fileBtn('Another file')}</div>`
    + `<div class="cw-row sf-filt">Brand ${sel('brand', 'All brands', brands)} Sub-category ${sel('sub', 'All sub-categories', subs)} <span class="muted">${shown.length} famil${shown.length === 1 ? 'y' : 'ies'} shown</span></div>`
    + `<div class="sf-fams">${shown.map(famHtml).join('') || '<div class="muted">No family with these filters.</div>'}</div>`
    + `<div class="cw-row" style="margin-top:8px"><button type="button" class="${picked.length ? 'sp-main' : 'ghost im-b'}" data-sf="use" style="width:auto;padding:5px 14px"${picked.length ? '' : ' disabled'}>Use ${picked.length || ''} famil${picked.length === 1 ? 'y' : 'ies'}${nRows ? ` (${nRows} rows)` : ''}</button>`
    + (picked.length ? '<button type="button" class="ghost im-b" data-sf="none">Untick all</button>' : '') + '</div>'
    + (SF.msg ? `<div class="cw-warn" data-sf-msg>${sfEsc(SF.msg)}</div>` : '') + '</div>';
}
function sfRedraw() { if (typeof clDraw === 'function') clDraw(); return null; }
function sfClick(el) {
  const act = el.dataset.sf;
  if (act === 'use') return sfUse();
  if (act === 'clear') return sfClear();
  if (act === 'again') { const s = ffS(); s.imp = null; s.over = {}; if (typeof FF !== 'undefined') FF.memo.k = ''; return sfRedraw(); }
  if (act === 'none') { SF.pick.clear(); return sfRedraw(); }
  return null;
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('click', e => { const el = e.target && e.target.closest ? e.target.closest('[data-sf]') : null; if (el && !el.disabled) sfClick(el); });
  document.addEventListener('change', e => {
    const t = e.target;
    if (!t || !t.dataset) return;
    if (t.dataset.sfFile !== undefined && t.files && t.files[0]) { sfUpload(t.files[0]); t.value = ''; return; }
    if (t.dataset.sfPick !== undefined) { if (t.checked) SF.pick.add(t.dataset.sfPick); else SF.pick.delete(t.dataset.sfPick); SF.msg = ''; sfRedraw(); return; }
    if (t.dataset.sfIn !== undefined) { SF[t.dataset.sfIn] = t.value; sfRedraw(); }
  });
}
