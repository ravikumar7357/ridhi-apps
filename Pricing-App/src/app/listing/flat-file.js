/* ================= LISTING · CREATE LISTING — BULK VARIATIONS + FLAT FILE ("Flat File Pro", phase 2, 30 Nov 2026) =================
 * Under Create Listing's content (either start: A · the clone, or B · New — from competitors), the card "Bulk variations":
 *   1 AMAZON'S TEMPLATE, once per product type: the category flat file from Seller Central → Add Products via Upload (.xlsm / .xlsx).
 *     Sellora reads its "Template" sheet — the attribute-name row (the row of machine names: item_sku, color_name… or the newer
 *     contribution_sku#1.value…), the required columns ("Data Definitions" Required?, or a Required / Optional row) and the valid values
 *     (the sheet's dropdown lists: data validations by named range, sheet range or inline list). Kept SHARED per product type in the
 *     history collection (history/fftpl_<PT>_<n>, the file in base64 chunks, chunk 0 holds who / when) with "template from <date>" and
 *     Replace. The test site keeps it in this browser only.
 *   2 ROWS: colours (one per line; "Natural Sage = 305" gives that colour its own design code) × sizes (one per line, each written
 *     as typed) → every child row, plus the PARENT row (parentage parent, the variation theme from the template's
 *     values — SizeColor / Color / Size by what varies); children link to it. Each row: SKU, colour, size, shape (from the size), price
 *     (per size, editable), quantity, UPC (or GTIN-exempt), and every required column the family gives no value for (fill all / per row).
 *   3 SKU GENERATOR: a pattern with tokens {PREFIX} {DESIGN} {L} {B} {SIZE} {COLOR_CODE} {COLOR} {N} (SKU tokens only — L × B bigger first:
 *     {PREFIX}{DESIGN}-{L}{B} → RTC305-12080). Every SKU is checked against ALL our SKUs (both brands, the listing cache) and within the
 *     file: a duplicate is red (an error — said, never blocking the download).
 *   4 CONTENT PER ROW: the chosen title / bullets / description / keywords / Item Highlights with that row's colour, size and shape swapped
 *     in (the clone's own rules: listing-ai.js aiTitleFacts → aiTitleAutoFix / aiTextSwap, sizes as typed). Click a row to change
 *     its text or any of its cells (an override, kept).
 *   5 CHECK ROWS: SKUs, the template's required columns, the valid values (exactly as the template's list), price, Amazon's 200-letter
 *     title; our house-style checks as warnings. (14 Dec 2026) THE DOWNLOAD IS NEVER BLOCKED: with errors the button says "Download anyway —
 *     N errors" and the file is made as it stands. MY HAND EDITS ALWAYS WIN: what the person typed or chose (Fill for all rows, a row's own
 *     box, its size's box, the row's text) is written exactly as typed — never replaced by an automatic value, never left out for not being
 *     in Amazon's list (an orange "kept as you typed" note and a warning, not an error); "Undo my edit" puts the automatic value back.
 *   6 DOWNLOAD: the uploaded template's own Template sheet filled (data rows under its header rows, its exact columns), every other
 *     sheet kept → .xlsx (an .xlsm's macros are left out so it opens as .xlsx), or the tab-delimited .txt Seller Central also takes.
 *     "<product type>-<design>-<date>.xlsx". NOTHING is sent to Amazon — the person uploads the file in Seller Central.
 *   7 THE DRAFT: kept in Create Listing's draft (this browser) and shared per person (history/ffdraft_<person>).
 * The table draws only the rows in view (fast with 200+), arrow keys move between rows, Enter opens one. Every name starts with ff / FF. */

const FF_ROW_H = 34, FF_VIEW_H = 440, FF_PAD_ROWS = 8;
const FF_CHUNK = 700000;                          // base64 characters per history/fftpl_<PT>_<n> document (Firestore: 1 MB a document)
const FF_PATTERN = '{PREFIX}{DESIGN}-{L}{B}', FF_PARENT_PATTERN = '{PREFIX}{DESIGN}-P';
const FF_TITLE_MAX = 200;
// tpl / bytes: the template IN USE per product type (for the listing's brand); tplBy / bytesBy: every template read, by product type + account
let FF = { tpl: {}, bytes: {}, tplBy: {}, bytesBy: {}, miss: null, loading: {}, msg: '', index: [], pendingTpl: null, checked: null, sel: '', scroll: 0, memo: { k: '', rows: null }, cmemo: new Map(), saveT: 0, draftAt: 0, draftLoaded: false, open: {}, seq: null, combo: null };

const ffEsc = s => String(s == null ? '' : s).replace(/[<>&"]/g, ch => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[ch]));
const ffLine = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const ffTest = () => typeof sqIsTest === 'function' && sqIsTest();
// imp: the rows imported from the stock file (stock-import.js — their own SKUs, ASINs); impParent: a parent SKU typed per Parent ASIN
// (2 Dec 2026, the team) parentSku: the parent's SKU EXACTLY as typed; skus: the children's SKUs as typed, one per line in the rows' order;
// b2bPct: the Business (B2B) discount, % below Your Price ('' = FF_B2B_PCT)
// sizeWord: (5 Dec 2026) the template's Size word chosen for each typed size, by the size in lower case ({ '15x16': 'Medium' }) — ffSwOf
// startSku: (9 Dec 2026) the "Starting SKU" box — Apply gives the child rows it, then +1 each (ffSeqApply)
// bkOn / blocks / bkSeq / bkOpen / bkKept: (11 Dec 2026) Colour + size blocks — colour-blocks.js (off = every colour × every size)
const ffBlank = () => ({ colours: '', sizes: '', prefix: '', design: '', pattern: FF_PATTERN, parentPattern: FF_PARENT_PATTERN, parentSku: '', skus: '', startSku: '', b2bPct: '', price: {}, qty: '', exempt: false, fulfil: '', fills: {}, bySize: {}, sizeWord: {}, over: {}, imp: null, impParent: {}, bkOn: false, blocks: [], bkSeq: 0, bkOpen: 0, bkKept: {}, bkSeen: [], bkLabels: {}, bkShare: 0, bkNote: '', ttlOk: [], savedAt: 0 });
// The bulk state, the SAME object every time (missing keys filled in place — a held reference never goes stale).
const ffS = () => { if (!CL.ff) CL.ff = ffBlank(); const b = ffBlank(); Object.keys(b).forEach(k => { if (CL.ff[k] == null) CL.ff[k] = b[k]; }); return CL.ff; };
const ffPt = () => String(CL.pt || '').toUpperCase();

/* ============================================================================================
 * 1. THE TEMPLATE — read, kept per product type (shared)
 * ============================================================================================ */
const FF_TD = typeof TextDecoder !== 'undefined' ? new TextDecoder() : null;
const ffText = b => (b ? FF_TD.decode(b) : '');
const ffUnesc = s => (typeof lcUnesc === 'function' ? lcUnesc(s) : String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&'));
const ffColIx = ref => { let n = 0; for (const ch of String(ref).replace(/[^A-Z]/gi, '').toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };
const ffColName = i => { let s = ''; i++; while (i) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; };
// Every entry of a zip, inflated: { name: bytes } in the zip's own order (listing-content.js lcUnzip).
async function ffUnzip(bytes) {
  if (typeof lcUnzip !== 'function') throw new Error('The xlsx reader is not loaded');
  return lcUnzip(bytes, () => true);
}    
// The shared strings of a workbook.
function ffShared(files) {
  const x = ffText(files['xl/sharedStrings.xml']);
  return x ? x.split(/<si>|<si [^>]*>/).slice(1).map(si => { let t = ''; for (const m of si.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)) t += m[1]; return ffUnesc(t); }) : [];
}
// A sheet's rows: [{ r (1-based row number), cells: [text…] }].
function ffRowsOf(xml, shared) {
  const out = [];
  for (const rm of String(xml || '').matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const r = Number((rm[1].match(/\br="(\d+)"/) || [])[1]) || (out.length ? out[out.length - 1].r + 1 : 1);
    const cells = [];
    for (const cm of String(rm[2] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cm[1] || '', body = cm[2] || '';
      const ref = (attrs.match(/\br="([A-Z]+)\d+"/) || [])[1];
      const type = (attrs.match(/\bt="([^"]+)"/) || [])[1] || 'n';
      let v = '';
      if (type === 'inlineStr') { for (const t of body.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)) v += t[1]; v = ffUnesc(v); }
      else { const m = body.match(/<v>([\s\S]*?)<\/v>/); v = m ? ffUnesc(m[1]) : ''; if (type === 's') v = shared[Number(v)] != null ? shared[Number(v)] : ''; }
      const at = ref ? ffColIx(ref) : cells.length;
      while (cells.length < at) cells.push('');
      cells[at] = v;
    }
    out.push({ r, cells });
  }
  return out;
}
// The workbook's sheets: [{ name, path }] and its named ranges { name: "'Sheet'!$A$1:$A$9" }.
function ffBook(files) {
  const wb = ffText(files['xl/workbook.xml']), rels = ffText(files['xl/_rels/workbook.xml.rels']);
  const target = {};
  for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = (m[0].match(/\bId="([^"]+)"/) || [])[1], t = (m[0].match(/\bTarget="([^"]+)"/) || [])[1];
    if (id && t) target[id] = t.replace(/^\/?xl\//, '').replace(/^\//, '');
  }
  const sheets = [...wb.matchAll(/<sheet\b[^>]*>/g)].map(m => ({ name: ffUnesc((m[0].match(/\bname="([^"]*)"/) || [])[1] || ''), path: 'xl/' + (target[(m[0].match(/\br:id="([^"]+)"/) || [])[1]] || '') }));
  const names = {};
  for (const m of wb.matchAll(/<definedName\b([^>]*)>([\s\S]*?)<\/definedName>/g)) { const n = (m[1].match(/\bname="([^"]+)"/) || [])[1]; if (n && !/localSheetId/.test(m[1])) names[n] = ffUnesc(m[2]); }
  return { sheets, names };
}
// A machine attribute name — older templates (item_sku, color_name, bullet_point3) and newer ones (contribution_sku#1.value, ::record_action,
// parentage_level[marketplace_id=ATVPDKIKX0DER]#1.value, purchasable_offer[marketplace_id=…][audience=ALL]#1.our_price#1.schedule#1.value_with_tax).
const FF_ATTR_RE = /^(?:::)?[a-z][a-z0-9_]*(?:\[[^\]]*\])*(?:#\d+)?(?:\.[a-z0-9_]+(?:\[[^\]]*\])*(?:#\d+)?)*$/;
// A code without its marketplace / language / audience selectors: parentage_level[marketplace_id=…]#1.value → parentage_level#1.value
const ffBare = n => String(n || '').trim().replace(/\[[^\]]*\]/g, '');
// The key two sheets agree on: no selectors, no #1, no ".value" — item_name[…]#1.value / item_name → item_name
const ffKeyOf = n => ffBare(n).toLowerCase().replace(/#\d+/g, '').replace(/\.value$/, '');
// A label as the Valid Values sheet writes it: "Parentage Level - [ tablecloth ]" → "parentage level"
const ffLabelKey = s => String(s || '').replace(/\s*-\s*\[[^\]]*\]\s*$/, '').replace(/\s+/g, ' ').trim().toLowerCase();
/** Row 1 of a newer template: "settings=feedType=256&…&labelRow=4&attributeRow=5&dataRow=7&…", then settings2…settingsN (base64) in the
 *  next cells. → { labelRow, attributeRow, dataRow, pt, text } or null. Never changed: the download keeps row 1 byte for byte. */
function ffSettings(cells) {
  const a = String((cells || [])[0] || '');
  const m = a.match(/^settings=([\s\S]*)$/);
  if (!m) return null;
  const o = {};
  m[1].split('&').forEach(kv => { const i = kv.indexOf('='); if (i <= 0) return; let k = kv.slice(0, i), v = kv.slice(i + 1); try { k = decodeURIComponent(k); v = decodeURIComponent(v.replace(/\+/g, ' ')); } catch (e) { /* as written */ } o[k] = v; });
  // settings2…settingsN: base64 text (the product type is named there in some templates)
  let more = '';
  (cells || []).slice(1).forEach(c => {
    const t = String(c || '').replace(/^settings\d*=/, '').trim();
    if (!t || !/^[A-Za-z0-9+/=_-]+$/.test(t)) return;
    try { more += ' ' + (typeof atob === 'function' ? atob(t.replace(/-/g, '+').replace(/_/g, '/')) : Buffer.from(t, 'base64').toString('binary')); } catch (e) { /* not base64 */ }
  });
  const all = Object.entries(o).map(([k, v]) => `${k}=${v}`).join('&') + ' ' + more;
  const pm = all.match(/"?product_?types?"?\s*[:=]\s*\[?\s*"?([A-Z][A-Z0-9_]{2,})/i);
  const num = k => { const n = Number(o[k]); return n > 0 && n < 50 ? n : 0; };
  return { labelRow: num('labelRow'), attributeRow: num('attributeRow'), dataRow: num('dataRow'), pt: pm ? pm[1].toUpperCase() : '', text: all };
}
// Columns Amazon takes as free text though the template lists some values (its list only suggests)
const FF_FREE = /^included_components#\d+\.value$/;
// The product type a file name says, as Amazon names its templates (in capitals): TABLECLOTH_2.xlsm → TABLECLOTH, TABLE_RUNNER (1).xlsx →
// TABLE_RUNNER. Any other name (flat-file.xlsm, my template.xlsx) says none.
const ffPtOfName = n => { const b = String(n || '').replace(/\.[a-z]+$/i, '').replace(/\s*\(\d+\)$/, '').replace(/[_\s-]+\d+$/, '').trim(); return /^[A-Z][A-Z0-9_]{2,}$/.test(b) ? b : ''; };
/** Read an Amazon category template: → { ok, sheet, path, attrRow, labelRow, dataStart, cols: [{ i, name, label, req, valid, dep }], head: [[text…]
 *  rows above the data, Amazon's example row blanked], pt, ptFrom, version, nReq, nValid, xlsm } or { ok: false, error }. name: the file's name. */
async function ffParseTemplate(bytes, name) {
  let files;
  try { files = await ffUnzip(bytes); } catch (e) { return { ok: false, error: 'That is not an Excel file (.xlsm / .xlsx).' }; }
  if (!files['xl/workbook.xml']) return { ok: false, error: 'That is not an Excel workbook.' };
  const shared = ffShared(files);
  const book = ffBook(files);
  const sh = book.sheets.find(s => /^template$/i.test(s.name.trim())) || book.sheets.find(s => /template/i.test(s.name) && !/instruction|example|changes/i.test(s.name));
  if (!sh || !files[sh.path]) return { ok: false, error: 'No "Template" sheet in that file — download the category template from Seller Central → Add Products via Upload.' };
  const xml = ffText(files[sh.path]);
  const rows = ffRowsOf(xml, shared);
  const rowAt = r => (rows.find(x => x.r === r) || { cells: [] }).cells;
  const sheetCache = {};
  const sheetRows = s => (s && files[s.path] ? sheetCache[s.path] || (sheetCache[s.path] = ffRowsOf(ffText(files[s.path]), shared)) : []);
  // the rows: from row 1's settings (newer templates: labelRow / attributeRow / dataRow), else found (the row of the most machine names)
  const set = ffSettings(rowAt(1));
  let attrR = set && set.attributeRow, labelR = set && set.labelRow, dataStart = set && set.dataRow;
  if (!attrR) {
    let best = null;
    rows.filter(r => r.r <= 10).forEach(r => { const n = r.cells.filter(c => FF_ATTR_RE.test(String(c).trim())).length; if (n >= 3 && (!best || n > best.n)) best = { r: r.r, n }; });
    if (!best) return { ok: false, error: 'The Template sheet has no row of attribute names (like item_sku, item_name) in its first 10 rows.' };
    attrR = best.r;
  }
  if (!labelR) labelR = attrR - 1;
  const attr = rowAt(attrR), labels = rowAt(labelR);
  // a Required / Optional row (some templates) just above or below the names
  const reqRow = rows.filter(r => Math.abs(r.r - attrR) <= 2 && r.r !== attrR).find(r => r.cells.filter(c => /^(required|optional|preferred|conditionally required)$/i.test(String(c).trim())).length >= 3);
  if (!dataStart) {
    const skuCol = attr.findIndex(n => /^(item_sku|contribution_sku|sku)\b/.test(String(n)));
    dataStart = attrR + 1 + (reqRow && reqRow.r > attrR ? 1 : 0);
    if (skuCol >= 0) { const ex = rows.filter(r => r.r > attrR && String(r.cells[skuCol] || '').trim() && /^(example|e\.g|sample)/i.test(String(r.cells[skuCol]).trim())); if (ex.length) dataStart = Math.max(dataStart, ex[ex.length - 1].r + 1); }
  }
  // Required? from "Data Definitions" (by field code, else by its label)
  const req = {}, reqByLabel = {};
  const dd = book.sheets.find(s => /data definitions/i.test(s.name));
  if (dd) {
    const dr = sheetRows(dd);
    const hd = dr.find(r => r.cells.some(c => /^field name$/i.test(String(c).trim())) && r.cells.some(c => /required/i.test(String(c))));
    if (hd) {
      const fi = hd.cells.findIndex(c => /^field name$/i.test(String(c).trim())), ri = hd.cells.findIndex(c => /required/i.test(String(c)));
      const li = hd.cells.findIndex(c => /label/i.test(String(c)));
      dr.filter(r => r.r > hd.r).forEach(r => {
        const rq = String(r.cells[ri] || '').trim(), n = String(r.cells[fi] || '').trim();
        if (n) n.split(/\s*,\s*|\s+[-–]\s+/).forEach(x => { if (FF_ATTR_RE.test(x.trim())) req[ffKeyOf(x)] = rq; });
        if (li >= 0 && r.cells[li]) reqByLabel[ffLabelKey(r.cells[li])] = rq;
      });
    }
  }
  // allowed values: 1 the sheet's list validations (classic and x14, through named ranges and sheet ranges)
  const valid = {};
  const ranges = (sqref) => String(sqref || '').split(/\s+/).filter(Boolean).map(rg => { const [a, b] = rg.split(':'); return [ffColIx(a), ffColIx(b || a)]; });
  const rangeVals = ref => {
    let f = String(ref || '').trim().replace(/^=/, '');
    if (/^INDIRECT\s*\(/i.test(f)) return { dep: true, key: (f.match(/&\s*"([A-Za-z0-9_.:]+)"\s*\)\s*$/) || [])[1] || '' };   // a list named <product type><key>
    if (/^"/.test(f)) return { list: f.replace(/^"|"$/g, '').split(',').map(s => s.trim()).filter(Boolean) };
    if (book.names[f]) f = book.names[f].replace(/^=/, '');
    const m = f.match(/^'?(.+?)'?!\$?([A-Z]+)\$?(\d+)(?::\$?([A-Z]+)\$?(\d+))?$/);
    if (!m) return {};
    const s = book.sheets.find(x => x.name === m[1].replace(/''/g, "'"));
    const sr = sheetRows(s);
    const c1 = ffColIx(m[2]), c2 = ffColIx(m[4] || m[2]), r1 = +m[3], r2 = +(m[5] || m[3]);
    const out = [];
    sr.filter(r => r.r >= r1 && r.r <= r2).forEach(r => { for (let c = c1; c <= c2; c++) { const v = String(r.cells[c] == null ? '' : r.cells[c]).trim(); if (v) out.push(v); } });
    return { list: out };
  };
  // strict: Excel itself refuses another value (the validation shows its error); else the list only suggests (Theme, Occasion, Included Components …)
  const addVal = (sq, formula, strict) => {
    const got = rangeVals(formula);
    ranges(sq).forEach(([a, b]) => { for (let c = a; c <= b; c++) { if (got.dep) valid[c] = { dep: true, key: got.key, strict: strict !== false }; else if (got.list && got.list.length) valid[c] = { list: [...new Set(got.list)], strict: strict !== false }; } });
  };
  for (const m of xml.matchAll(/<dataValidation\b([^>]*)>([\s\S]*?)<\/dataValidation>/g)) {
    if (!/type="list"/.test(m[1])) continue;
    addVal((m[1].match(/\bsqref="([^"]+)"/) || [])[1], ffUnesc((m[2].match(/<formula1>([\s\S]*?)<\/formula1>/) || [])[1] || ''), /showErrorMessage="1"/.test(m[1]));
  }
  for (const m of xml.matchAll(/<x14:dataValidation\b([^>]*)>([\s\S]*?)<\/x14:dataValidation>/g)) {
    if (!/type="list"/.test(m[1])) continue;
    addVal((m[2].match(/<xm:sqref>([\s\S]*?)<\/xm:sqref>/) || [])[1], ffUnesc((m[2].match(/<xm:f>([\s\S]*?)<\/xm:f>/) || [])[1] || ''));
  }
  // 2 the "Dropdown Lists" sheet: a column headed by the field code (or its label) in its first rows, the values under it
  const byCode = new Map(), byLabel = new Map();
  attr.forEach((n, i) => { if (String(n || '').trim()) { byCode.set(ffKeyOf(n), i); if (labels[i]) byLabel.set(ffLabelKey(labels[i]), i); } });
  const colOf = v => { const t = String(v || '').trim(); if (!t) return -1; const k = FF_ATTR_RE.test(t) ? byCode.get(ffKeyOf(t)) : byLabel.get(ffLabelKey(t)); return k == null ? -1 : k; };
  const dl = book.sheets.find(s => /^dropdown lists$/i.test(s.name.trim()));
  if (dl) {
    const dr = sheetRows(dl);
    const heads = dr.filter(r => r.r <= 3);
    const maxC = Math.max(0, ...dr.map(r => r.cells.length));
    for (let c = 0; c < maxC; c++) {
      const h = heads.map(r => ({ r: r.r, i: colOf(r.cells[c]) })).find(x => x.i >= 0);
      if (!h || valid[h.i]) continue;
      const list = dr.filter(r => r.r > h.r).map(r => String(r.cells[c] == null ? '' : r.cells[c]).trim()).filter(Boolean);
      if (list.length) valid[h.i] = { list: [...new Set(list)] };
    }
  }
  // 3 the "Valid Values" sheet: a row naming the field (its label "Parentage Level - [ tablecloth ]", or its code), its values beside it
  const vv = book.sheets.find(s => /^valid values$/i.test(s.name.trim()));
  // A label names every column of that field ("Dangerous Goods Regulations" #1…#5): the row's values belong to each of them that has no
  // list of its own yet (before: only the last one — #5, a dependent list — so #1 had none)
  const allByLabel = new Map();
  attr.forEach((n, i) => { if (String(n || '').trim() && labels[i]) { const k = ffLabelKey(labels[i]); allByLabel.set(k, (allByLabel.get(k) || []).concat(i)); } });
  if (vv) sheetRows(vv).forEach(r => {
    const at = r.cells.findIndex((c, j) => j <= 2 && colOf(c) >= 0);
    if (at < 0) return;
    const t = String(r.cells[at]).trim();
    const cols = FF_ATTR_RE.test(t) ? [colOf(t)] : allByLabel.get(ffLabelKey(t)) || [colOf(t)];
    const list = r.cells.slice(at + 1).map(v => String(v == null ? '' : v).trim()).filter(Boolean);
    if (list.length) cols.forEach(i => { if (!valid[i]) valid[i] = { list: [...new Set(list)] }; });
  });
  const cols = [];
  attr.forEach((n, i) => {
    const name = String(n || '').trim();
    if (!name) return;
    const label = String(labels[i] || '').trim();
    let rq = reqRow ? String(reqRow.cells[i] || '').trim() : req[ffKeyOf(name)] || reqByLabel[ffLabelKey(label)] || '';
    // "Data Definitions" names a field once (Fabric Type: Required) and the sheet has five of it (#1…#5): only the first value is asked
    if (!reqRow && /^required$/i.test(rq) && Number((ffBare(name).match(/^[^#.]+#(\d+)/) || [])[1]) > 1) rq = 'Optional';
    cols.push({ i, name, label, req: /^required$/i.test(rq) ? 'required' : /preferred/i.test(rq) ? 'preferred' : /conditional/i.test(rq) ? 'conditional' : rq ? 'optional' : '',
      // loose: Amazon takes free text there though the template lists some values (Included Components) — every other list is exact
      valid: valid[i] && valid[i].list ? valid[i].list : null, dep: !!(valid[i] && valid[i].dep), loose: !!(valid[i] && valid[i].list && FF_FREE.test(ffBare(name).toLowerCase())) });
  });
  // the header rows as text (the .txt): rows above the data; Amazon's own example row(s) under the names are blanked, never data
  const head = [];
  for (let r = 1; r < dataStart; r++) head.push(r <= Math.max(attrR, reqRow && reqRow.r < dataStart ? reqRow.r : 0) ? rowAt(r).slice() : []);
  // the product type: AttributePTDMAP B1 → row 1's settings → the product type column's one value → the file's name → (the person types it)
  const ptm = book.sheets.find(s => /^attributeptdmap$/i.test(s.name.trim()));
  const ptB1 = ptm ? String((sheetRows(ptm).find(r => r.r === 1) || { cells: [] }).cells[1] || '').trim() : '';
  const ptCol = cols.find(c => /^(feed_product_type|product_type)$/.test(ffKeyOf(c.name)));
  const ptList = ptCol && ptCol.valid && ptCol.valid.length === 1 ? ptCol.valid[0] : '';
  const ptName = ffPtOfName(name);
  // a dependent list (INDIRECT of the product type & a key — Style, Pattern …): the list named for this product type
  const ptGuess = String(ptB1 || (set && set.pt) || ptName || '').toUpperCase();
  if (ptGuess) cols.forEach(c => {
    const v = valid[c.i];
    if (!v || !v.dep || !v.key) return;
    const nm = (/^\d/.test(ptGuess) ? '_' : '') + ptGuess.replace(/-/g, '_').replace(/ /g, '') + v.key;
    const got = book.names[nm] ? rangeVals(nm) : {};
    if (got.list && got.list.length) Object.assign(c, { valid: [...new Set(got.list)], dep: false, loose: FF_FREE.test(ffBare(c.name).toLowerCase()) });
  });
  const src = [[ptB1, 'AttributePTDMAP B1'], [set && set.pt, 'the settings in row 1'], [ptList, 'its product type column'], [ptName, 'the file name']].find(([v]) => v && /^[A-Za-z][A-Za-z0-9_]{2,}$/.test(v)) || ['', ''];
  // the template's OWN rules (Amazon's newer templates name them, one per field code, for Excel's red / grey cells):
  //   form_rgPTList0<code>  — the column does NOT apply to this row when the formula is true (Parent SKU when there is no parentage,
  //                           battery cell composition unless "Are batteries included?" is Yes, GHS class unless Dangerous Goods is GHS …)
  //   nreq_rowPTList0<code> — not required in this row when true (Prop 65 / FCC / pesticides: only once one of the group is filled)
  // and the CONDITION_LIST_n they count in ("Conditions List" sheet). Kept as text; ffEval reads them per row.
  const rules = {}, clists = {};
  const ruleKey = c => String(c).replace(/[[\]=#]/g, '');
  const byKey = new Map(cols.map(c => [ruleKey(c.name), c.i]));
  Object.keys(book.names).forEach(n => {
    const m = n.match(/^(form_rg|nreq_row)PTList0(.+)$/);
    if (m && byKey.has(m[2])) { const i = byKey.get(m[2]); (rules[i] = rules[i] || {})[m[1] === 'form_rg' ? 'na' : 'nreq'] = book.names[n]; }
    else if (/^CONDITION_LIST_\d+$/.test(n)) { const g = rangeVals(n); if (g.list) clists[n] = g.list; }
  });
  // WHAT EXCEL WILL SHOW RED: the Template sheet's conditional formatting — per column, its rules in priority order (each stops when true),
  // each with its own style; a style with a red border is "red". The rules name formulas (PTList0, form_rg…, req…, req_tog…, nreq_row…,
  // only_enf…, for_min…, for_maxf…, CONDITION_LIST_n) — kept to read per row (ffRedCells).
  const dxfs = ((ffText(files['xl/styles.xml']).match(/<dxfs\b[^>]*>([\s\S]*?)<\/dxfs>/) || [])[1] || '').match(/<dxf>[\s\S]*?<\/dxf>|<dxf\/>/g) || [];
  const redDxf = new Set(dxfs.map((d, k) => (/<border>[\s\S]*?rgb="FFFF0000"/i.test(d) ? k : -1)).filter(k => k >= 0));
  const cf = {};
  for (const m of xml.matchAll(/<conditionalFormatting\b[^>]*\bsqref="([^"]+)"[^>]*>([\s\S]*?)<\/conditionalFormatting>/g)) {
    const at = (m[1].split(/\s+/)[0].match(/^([A-Z]+)\d+/) || [])[1];
    if (!at) continue;
    const c = ffColIx(at);
    for (const r of m[2].matchAll(/<cfRule\b([^>]*)>([\s\S]*?)<\/cfRule>/g)) {
      if (!/type="expression"/.test(r[1])) continue;
      const fm = ffUnesc((r[2].match(/<formula>([\s\S]*?)<\/formula>/) || [])[1] || '');
      (cf[c] = cf[c] || []).push({ p: Number((r[1].match(/priority="(\d+)"/) || [])[1]) || 0, f: fm, red: redDxf.has(Number((r[1].match(/dxfId="(\d+)"/) || [])[1])), stop: /stopIfTrue="1"/.test(r[1]),
        kind: /(^|[,(])(req|req_tog)PTList/.test(fm) ? 'req' : /for_minPTList/.test(fm) ? 'min' : /for_maxfPTList/.test(fm) ? 'max' : '' });
    }
  }
  Object.values(cf).forEach(l => l.sort((a, b) => a.p - b.p));
  const fnames = {};
  Object.keys(book.names).forEach(n => { if (/PTList\d|^CONDITION_LIST_\d+$/.test(n)) fnames[n] = book.names[n]; });
  // (5 Dec 2026) Browse Data: the browse nodes Amazon offers this category — [{ node, path }] (category-profile.js suggests one)
  const browse = [];
  const bsh = book.sheets.find(s => /^browse\s*data$/i.test(s.name.trim()));
  if (bsh) {
    const br = sheetRows(bsh), h = br.find(r => r.cells.some(c => /browse\s*node|node\s*id/i.test(String(c))));
    if (h) {
      const ni = h.cells.findIndex(c => /browse\s*node|node\s*id/i.test(String(c))), pi = h.cells.findIndex(c => /path/i.test(String(c)));
      br.filter(r => r.r > h.r).forEach(r => { const node = String(r.cells[ni] || '').trim(); if (node) browse.push({ node, path: pi >= 0 ? String(r.cells[pi] || '').trim() : '' }); });
    }
  }
  return { ok: true, sheet: sh.name, path: sh.path, attrRow: attrR, labelRow: labelR, dataStart, settings: !!set, cols, head, version: String(rowAt(1)[0] || '').slice(0, 160), browse,
    rules: Object.keys(rules).length ? rules : null, clists, cf: Object.keys(cf).length && redDxf.size ? cf : null, fnames,
    pt: src[0] ? String(src[0]).toUpperCase() : '', ptFrom: src[1], nReq: cols.filter(c => c.req === 'required').length, nValid: cols.filter(c => c.valid).length,
    xlsm: !!files['xl/vbaProject.bin'] || /macroEnabled/.test(ffText(files['[Content_Types].xml'])) };
}
const ffB64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return typeof btoa === 'function' ? btoa(s) : Buffer.from(s, 'binary').toString('base64'); };
const ffUnB64 = b64 => { const s = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary'); const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };
const ffDocId = (kind, key, n) => `${kind}_${String(key).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 80)}${n == null ? '' : '_' + n}`;
/** The template a person picked or dropped: read, then kept per product type (shared; the test site: this browser). Its product type is
 *  the one the template names (AttributePTDMAP B1, its row-1 settings, its product type list) or its file's name (TABLECLOTH_2.xlsm), else
 *  the listing's; when none, the person types it (ffTemplatePending). */
async function ffTemplateUpload(file, ptOverride) {
  const bytes = file && file.arrayBuffer ? new Uint8Array(await file.arrayBuffer()) : file;
  const t = await ffParseTemplate(bytes, file && file.name);
  if (!t.ok) { FF.msg = t.error; return ffRedraw(); }
  const pt = String(ptOverride || (t.pt ? String(t.pt).toUpperCase().replace(/[^A-Z0-9_]/g, '_') : '') || ffPt()).toUpperCase();
  if (!pt) { FF.pendingTpl = { bytes, name: String((file && file.name) || 'template.xlsx') }; FF.msg = 'Template read — it does not say its product type: type it below.'; return ffRedraw(); }
  return ffTemplateKeep(pt, t, bytes, String((file && file.name) || 'template.xlsx'));
}
/** The template read without a product type, kept under the one the person typed. */
async function ffTemplatePending(pt) {
  const p = FF.pendingTpl;
  if (!p || !pt) return null;
  FF.pendingTpl = null;
  const t = await ffParseTemplate(p.bytes, p.name);
  return t.ok ? ffTemplateKeep(String(pt).toUpperCase(), t, p.bytes, p.name) : null;
}
/* ----- one template per product type AND seller account: TABLECLOTH · CPC, TABLECLOTH · Ridhi ----- */
// The account a template was downloaded from: the brands its own Brand list names (CPC COTTON PRINT CLUB → CPC; Ridhi → SP). No list: ''
// (it serves any brand).
function ffTplAcct(t) {
  const c = t && t.cols ? t.cols.find(x => ffConcept(x.name).k === 'brand') : null;
  const l = (c && c.valid) || [];
  if (l.some(v => /\bcpc\b/i.test(v))) return 'CPC';
  if (l.some(v => /\bridhi\b/i.test(v))) return 'SP';
  return '';
}
const ffAcctWord = a => (a === 'CPC' ? 'CPC' : a === 'SP' ? 'Ridhi' : 'any brand');
// Does the template serve this brand? Its Brand list names it (as ffBrandPick reads it), or it has no list
const ffTplServes = (t, brandName) => { if (!brandName) return true; const c = t.cols.find(x => ffConcept(x.name).k === 'brand'); return !c || !c.valid || c.valid.includes(ffBrandPick(c, brandName)); };
/** The template in use for a product type: the newest one read that serves the listing's brand (none chosen yet: the newest). None serves it
 *  while another account's exists → FF.miss { pt, brand } ("Download TABLECLOTH from Ridhi's Seller Central and upload it here"). */
function ffTplSync(pt) {
  pt = String(pt || ffPt()).toUpperCase();
  if (!pt) return null;
  const all = Object.keys(FF.tplBy).filter(k => k.split('|')[0] === pt).map(k => FF.tplBy[k]);
  const brand = CL.brandName || '';
  const pick = all.filter(t => ffTplServes(t, brand)).sort((a, b) => ((b.meta && b.meta.at) || 0) - ((a.meta && a.meta.at) || 0))[0] || null;
  if (pick) { FF.tpl[pt] = pick; FF.bytes[pt] = FF.bytesBy[pick._key]; if (FF.miss && FF.miss.pt === pt) FF.miss = null; }
  else if (all.length) { delete FF.tpl[pt]; delete FF.bytes[pt]; FF.miss = { pt, brand, have: [...new Set(all.map(t => ffAcctWord(t._acct)))] }; }
  return pick;
}
// (2 Dec 2026) My name as people know it: the account's display name, else the names list (history/tasknames), else '' (the e-mail is kept too).
function ffMyName() {
  try {
    const u = typeof auth !== 'undefined' && auth && auth.currentUser;
    const shown = u && String(u.displayName || '').trim();
    if (shown) return shown;
    const t = typeof tkUserOf === 'function' ? tkUserOf(ffMe()) : null;
    return (t && String(t.name || '').trim()) || '';
  } catch (e) { return ''; }
}
async function ffTemplateKeep(pt, t, bytes, fileName) {
  const me = (typeof ME !== 'undefined' && ME && ME.email) || '';
  const byName = ffMyName();
  const file = { name: fileName };
  const acct = ffTplAcct(t);
  const meta = { pt, acct, file: String((file && file.name) || 'template.xlsx').slice(0, 120), at: Date.now(), by: me, byName, size: bytes.length };
  const key = pt + '|' + acct;
  FF.tplBy[key] = Object.assign(t, { meta, _key: key, _acct: acct }); FF.bytesBy[key] = bytes;
  FF.tpl[pt] = t; FF.bytes[pt] = bytes;
  FF.checked = null; FF.memo.k = '';
  ffIndexPut({ pt, acct, at: meta.at, by: me, byName, file: meta.file, cols: t.cols.length, req: t.nReq });
  // the steps: this template's product type is the listing's (another one clears the old colour, size and text — create-wizard.js)
  if (typeof cwPtChange === 'function' && typeof clWizardOn === 'function' && clWizardOn()) cwPtChange(pt);
  const from = t.ptFrom ? ` (product type ${pt}, from ${t.ptFrom})` : '';
  if (typeof ffTplSync === 'function') ffTplSync(pt);
  const forWho = ` · ${ffAcctWord(acct)}${acct ? ' (its Brand list)' : ''}`;
  if (ffTest()) FF.msg = `Template read${from}${forWho}: ${t.cols.length} columns, ${t.nReq} required, ${t.nValid} with a list of values. Test site — kept in this browser only.`;
  else {
    try {
      const b64 = ffB64(bytes), of = Math.max(1, Math.ceil(b64.length / FF_CHUNK));
      for (let i = 0; i < of; i++) await setDoc(doc(db, 'history', ffDocId('fftpl', acct ? pt + '_' + acct : pt, i)), Object.assign({ kind: 'fftpl', pt, n: i, of, at: meta.at, part: b64.slice(i * FF_CHUNK, (i + 1) * FF_CHUNK) }, i === 0 ? { meta } : {}));
      FF.msg = `Template saved for ${pt}${forWho} (shared${t.ptFrom ? ', product type from ' + t.ptFrom : ''}): ${t.cols.length} columns, ${t.nReq} required, ${t.nValid} with a list of values.`;
    } catch (e) { FF.msg = `Template read, but it could not be saved for the team (${(e && (e.code || e.message)) || 'no access'}) — kept in this browser.`; }
  }
  ffRedraw();
  return pt;
}
/* ----- the list of saved templates (history/fftpl_index: [{ pt, at, by, file, cols, req }]) — the cards of step 1 ----- */
async function ffIndexLoad() {
  if (ffTest() || typeof getDoc !== 'function') return FF.index;
  try { const d = await getDoc(doc(db, 'history', 'fftpl_index')); const v = d && d.exists && d.exists() ? d.data() : null; if (v && Array.isArray(v.list)) { const mine = new Map(FF.index.map(x => [x.pt, x])); v.list.forEach(x => { if (!mine.has(x.pt) || mine.get(x.pt).at < x.at) mine.set(x.pt, x); }); FF.index = [...mine.values()].sort((a, b) => b.at - a.at); } } catch (e) { /* the cards wait */ }
  if (typeof clDraw === 'function' && typeof clWizardOn === 'function' && clWizardOn()) clDraw();
  return FF.index;
}
async function ffIndexPut(x) {
  FF.index = [x].concat(FF.index.filter(y => !(y.pt === x.pt && (y.acct || '') === (x.acct || '')))).slice(0, 60);
  if (ffTest() || typeof setDoc !== 'function') return;
  try {
    let list = FF.index;
    if (typeof getDoc === 'function') { const d = await getDoc(doc(db, 'history', 'fftpl_index')); const v = d && d.exists && d.exists() ? d.data() : null; if (v && Array.isArray(v.list)) list = [x].concat(v.list.filter(y => !(y.pt === x.pt && (y.acct || '') === (x.acct || '')))).slice(0, 60); }
    await setDoc(doc(db, 'history', 'fftpl_index'), { kind: 'fftplindex', list, at: Date.now() });
  } catch (e) { /* the template itself is kept */ }
}
/** The kept template of a product type (shared), read once. */
async function ffTemplateLoad(pt) {
  pt = pt || ffPt();
  if (pt && !FF.tpl[pt]) ffTplSync(pt);                      // one read already (another brand chosen since)
  if (!pt || FF.tpl[pt] || FF.loading[pt] || ffTest() || typeof getDoc !== 'function') return FF.tpl[pt] || null;
  FF.loading[pt] = true;
  // every saved template of this product type not read yet: each account's (TABLECLOTH_CPC, TABLECLOTH_SP) and an older one with none
  const accts = [...new Set(['', 'CPC', 'SP'].concat(FF.index.filter(x => x.pt === pt).map(x => x.acct || '')))].filter(a => !FF.tplBy[pt + '|' + a]);
  for (const acct of accts) await ffTemplateLoadOne(pt, acct);
  FF.loading[pt] = false;
  ffTplSync(pt);
  ffRedraw();
  return FF.tpl[pt] || null;
}
async function ffTemplateLoadOne(pt, acct) {
  const id = acct ? pt + '_' + acct : pt;
  try {
    const d0 = await getDoc(doc(db, 'history', ffDocId('fftpl', id, 0)));
    if (d0 && d0.exists && d0.exists()) {
      const h = d0.data() || {};
      const parts = [h.part || ''];
      for (let i = 1; i < (h.of || 1); i++) { const d = await getDoc(doc(db, 'history', ffDocId('fftpl', id, i))); const v = d && d.exists && d.exists() ? d.data() : null; if (!v || v.at !== h.at) throw new Error('a part of the template is missing'); parts.push(v.part || ''); }
      const bytes = ffUnB64(parts.join(''));
      const t = await ffParseTemplate(bytes, h.meta && h.meta.file);
      if (t.ok) { const a = ffTplAcct(t), key = pt + '|' + a; FF.tplBy[key] = Object.assign(t, { meta: h.meta || { pt, at: h.at }, _key: key, _acct: a }); FF.bytesBy[key] = bytes; }
    }
  } catch (e) { FF.msg = 'The saved template could not be read (' + ((e && (e.code || e.message)) || 'no access') + ').'; }
}

/* ============================================================================================
 * 2. THE ROWS — colours × sizes, the parent, the SKUs
 * ============================================================================================ */
// "Natural Sage = 305" → { colour: 'Natural Sage', code: '305' }; one per line (or ; ,).
const ffColours = s => [...new Map(String(s || '').split(/\n|;/).map(x => x.trim()).filter(Boolean).map(x => { const [c, code] = x.split(/\s*=\s*/); const colour = ffLine(c); return [colour.toLowerCase(), { colour: typeof lrCaps === 'function' ? lrCaps(colour) : colour, code: ffLine(code || '') }]; })).values()];
// Sizes, one per line: each EXACTLY as typed (2 Dec 2026 — 60x90 stays 60x90, "×" stays "×"), each size once — the same numbers in
// another order or written another way ("80x120" after "120x80") are the same size: the first one typed is kept.
function ffSizes(s) {
  const seen = new Map();
  String(s || '').split(/\n|;|,(?!\d)/).map(x => ffLine(x)).filter(Boolean).forEach(x => {
    const n = (x.match(/\d+(?:\.\d+)?/g) || []).map(Number).sort((a, b) => a - b);
    const key = n.length >= 2 && !/\b(cm|mm|ft|feet|oz|ml|lb)\b/i.test(x) ? n.join('x') + (/\bround\b/i.test(x) ? 'r' : '') : x.toLowerCase();
    if (!seen.has(key)) seen.set(key, x);
  });
  return [...seen.values()];
}
const ffNums = s => (String(s || '').match(/\d+(?:\.\d+)?/g) || []).map(Number).slice(0, 3);
const ffRoundSize = s => /\b(?:round|dia(?:meter)?)\b|Ø/i.test(s) || ffNums(s).length === 1;
// The size's shape: equal sides Square, a round size Round, else the family's long word (the content's own, else Rectangle).
function ffShapeOf(size, long) {
  const n = ffNums(size);
  if (!n.length) return '';
  if (ffRoundSize(size)) return 'Round';
  return n.length === 2 && n[0] === n[1] ? 'Square' : long || 'Rectangle';
}
const ffNum = v => String(v).replace(/\.0+$/, '');
/** The size as the listing writes it (the Size column and the table): EXACTLY as typed (2 Dec 2026 — its order, "x" / "×", spaces);
 *  our textiles get "Inch" only when the size names no unit ("90x60" → "90x60 Inch", "90 Round" → "90 Inch Round"). Any other product:
 *  as typed (10.5 oz). The SKU is never touched by this. */
function ffSizeText(z) {
  const t = ffLine(z);
  if (!t || !ffTextile() || /\b(cm|mm|ft|feet|oz|ml|lb)\b/i.test(t)) return t;
  if (!ffNums(t).length || /(inch(?:es)?|\bin\.?|"|”|″)/i.test(t)) return t;
  return /\bround\b/i.test(t) ? t.replace(/\s*\bround\b/i, ' Inch Round') : t + ' Inch';
}
/* (5 Dec 2026) SIZE WORDS — a template whose Size column only allows words (TOTE_BAG: Large, Medium, One Size, Small, X-Large, X-Small,
 * XX-Large, XXX-Large): the typed measurement is never written there. Each typed size gets one of the template's words, chosen in step 2
 * ("Size word for Amazon"): One Size by itself when only one size is typed, else asked — never a guess between Small / Medium / Large.
 * The measurement goes into the template's dimension columns and Size Display Name (ffSwFill); the title, bullets, description and the
 * SKU keep the size as typed (15x16 Inch, RCTB-305-1516). Any product type whose Size list has no number in it. */
const ffSwCol = col => !!(col && Array.isArray(col.valid) && col.valid.length && col.valid.every(v => !/\d/.test(v)));
// the template's Size words (its first US Size column with a word-only list), else null
function ffSwList(tpl) {
  const t = tpl || (typeof FF !== 'undefined' && FF.tpl ? FF.tpl[ffPt()] : null);
  if (!t || !t.cols) return null;
  const col = t.cols.find(c => { const cc = ffConcept(c.name); return cc.k === 'size' && !cc.other; });
  return ffSwCol(col) ? col.valid : null;
}
const ffSwKey = z => ffLine(z).toLowerCase();
/* (14 Dec 2026) A SET IS ITS OWN SIZE: a step-2 size line → { t: the line, z: the size without its set, n: its set's count — the line's own
 * ("Set of 4"), else the size's (step 2 read "18x18 Set of 6" as 18x18 + a set of 6), else the listing's (What's in the set?); 0 none }.
 * Step 2 keeps "Set of N" in a line only when it tells two sizes apart ("Set of 2" / "Set of 4"; 20x20 Set of 4 / 20x20 Set of 6). */
function ffItem(t) {
  const line = ffLine(t), own = typeof bkSetIn === 'function' ? bkSetIn(line) : 0;
  if (own) return { t: line, z: bkSetOff(line), n: own };
  const s = ffS(), n = Number((s.setBySize || {})[line.toLowerCase()]) || (typeof cqSetN === 'function' ? Number(cqSetN()) || 0 : 0);
  return { t: line, z: line, n: n > 1 ? n : 0 };
}
// a size line as the screen writes it: "20x20 Inch (Set of 4)", "Set of 2"; a line without a set as before
function ffItemText(t) {
  const line = ffLine(t), m = typeof BK_SET_RE !== 'undefined' ? line.match(BK_SET_RE) : null;
  if (!m) return ffSizeText(line);
  const core = bkSetOff(line), set = ffLine(m[0].replace(/[()]/g, ' '));
  return core ? `${ffSizeText(core)} (${set})` : set;
}
// a row's size line (its set kept when step 2 keeps it): the key of its price, its per-size boxes, its block chip
const ffRowZt = r => ffLine(r && r.zt != null ? r.zt : (r && r.size) || '');
// the sizes typed in step 2, each once (as the rows have them: our textiles by ffSizes, any other product as typed) — a size's word does not
// depend on its set: "20x20 Set of 4" and "20x20 Set of 6" are one 20x20
const ffSwSizes = () => { const s = ffS(); const l = ffTextile() ? ffSizes(s.sizes) : [...new Set(String(s.sizes || '').split(/\n|;/).map(x => ffLine(x)).filter(Boolean))]; return [...new Set(l.map(z => (typeof bkSetIn === 'function' && bkSetIn(z) ? bkSetOff(z) : z)).filter(Boolean))]; };
/** A typed size's word for Amazon's Size: the one chosen (when the list has it), else One Size when only one size is typed (not for rows
 *  imported from the stock file), else '' — asked in step 2. */
function ffSwOf(size, list) {
  const L = list || ffSwList();
  if (!L) return '';
  const s = ffS(), got = (s.sizeWord || {})[ffSwKey(size)];
  if (got && L.includes(got)) return got;
  if (!s.imp && ffSwSizes().length <= 1) return L.find(v => /^one\s*size$/i.test(v)) || '';
  return '';
}
/** The measurement of a typed size, the way our tote bags write theirs (15"W x 16"H): two numbers → width the first, height and length
 *  the second; three → length × height × width (our 17.7x14.6x6.7); one number or a weight / volume → null (not guessed). Inches unless
 *  the size names cm / mm / feet. */
function ffSwDims(size) {
  const t = String(size || ''), n = ffNums(t);
  if (/\b(oz|ml|l|lb|lbs|kg|g)\b/i.test(t)) return null;
  const unit = /\bcm\b/i.test(t) ? 'Centimeters' : /\bmm\b/i.test(t) ? 'Millimeters' : /\b(ft|feet)\b/i.test(t) ? 'Feet' : 'Inches';
  if (n.length === 2) return { width: n[0], height: n[1], length: n[1], unit };
  if (n.length >= 3) return { length: n[0], height: n[1], width: n[2], unit };
  return null;
}
/** A child's empty dimension columns (Length / Width / Height of item_length_width_height and item_dimensions, with their units) and Size
 *  Display Name, from its typed size — only for a template whose Size takes words; anything typed for the file wins. out: the row's cells. */
function ffSwFill(row, tpl, out) {
  const d = ffSwDims(row.size);
  tpl.cols.forEach((c, j) => {
    if (String(out[j] || '').trim() || ffConcept(c.name).other || (typeof fpAsk === 'function' && fpAsk(row, c))) return;
    const bare = ffBare(c.name).toLowerCase();
    if (/^size_info#1\.display_name#1\.value$/.test(bare)) { out[j] = ffSizeText(row.size); return; }
    const m = d && bare.match(/^(?:item_length_width_height|item_dimensions)#1\.(length|width|height)\.(value|unit)$/);
    if (!m || d[m[1]] == null) return;
    out[j] = m[2] === 'value' ? ffNum(d[m[1]]) : ffPick(c, [d.unit, d.unit.toLowerCase()]);
  });
}
/** Step 2, beside the sizes: "15x16 Inch — Size word for Amazon: [the template's words]" for each typed size. */
function ffSwHtml() {
  const L = ffSwList(), sizes = L ? ffSwSizes() : [];
  if (!sizes.length) return '';
  const row = z => { const v = ffSwOf(z, L); return `<span class="ff-sw-row" style="display:block;font-size:12px">${ffEsc(ffSizeText(z))} — Size word for Amazon: <select data-ff-sw-z="${ffEsc(ffSwKey(z))}" aria-label="Size word for Amazon for ${ffEsc(ffSizeText(z))}"><option value="">— choose —</option>`
    + `${L.map(x => `<option${x === v ? ' selected' : ''}>${ffEsc(x)}</option>`).join('')}</select>${v ? '' : ' <span class="cw-fill">choose</span>'}</span>`; };
  return `<span class="ff-sw" data-ff-sw style="display:block">${sizes.map(row).join('')}<small class="muted">Amazon's Size for ${ffEsc(ffPt())} takes only these words — the measurement goes in the dimension columns; the title and text keep the size as typed.</small></span>`;
}
/** Check rows: a child whose Size word is not chosen, or that shares its word with another size of the same colour → [{ r, msg }]. */
function ffSwProblems(rows, tpl) {
  const L = ffSwList(tpl);
  if (!L) return [];
  const out = [], seen = new Map();
  rows.filter(r => !r.parent && !(r.imp && typeof sfPartial === 'function' && sfPartial(r))).forEach(r => {
    const w = ffSwOf(r.size, L), z = ffSizeText(r.size);
    if (!w) { out.push({ r, msg: `Size: choose the size word for ${z || 'this size'} — Step 2, "Size word for Amazon" (the template's Size takes only ${L.join(', ')})` }); return; }
    const k = String(r.colour).toLowerCase() + '|' + w, was = seen.get(k);
    if (was && ffSwKey(was) !== ffSwKey(r.size)) out.push({ r, msg: `Size: "${w}" is also ${ffSizeText(was)}'s word — each size needs its own (Step 2, "Size word for Amazon")` });
    else seen.set(k, r.size);
  });
  return out;
}
// A value as the template's list words it, by whole words: "100% Cotton" → "Cotton" (Amazon's Material list), never "Cotton Blend"; the longest
// list value whose every word is in ours. None: ours as it is (Check rows says so).
function ffWordsPick(col, v) {
  const p = ffPick(col, [v]);
  if (!col || !col.valid || !v || col.valid.includes(p)) return p;
  const words = String(v).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const hits = col.valid.filter(x => { const w = String(x).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean); return w.length && w.every(k => words.includes(k)); });
  return hits.sort((a, b) => b.length - a.length)[0] || p;
}
// The material: the one used for the text, else the family's, else our basics (step 2).
const ffMaterial = (plain, col) => (CL.fields || {}).material || plain[ffConcept(col.name).base] || plain[String(col.name).split(/[#.[]/)[0]] || plain.material || (typeof cwWb === 'function' && CL.wb ? cwWb().material : '') || '';
// L and B of a size, bigger first — ONLY for the SKU tokens {L}{B} and the template's Longer / Shorter Edge columns (never a text).
function ffLB(size) {
  const n = ffNums(size);
  if (n.length === 1 || ffRoundSize(size)) return [n[0], ''];
  if (n.length >= 2) { const p = typeof lrDimPair === 'function' ? lrDimPair(n[0], n[1]) : [Math.max(n[0], n[1]), Math.min(n[0], n[1])]; return p; }
  return ['', ''];
}
/* (2 Dec 2026) ROUND SIZES IN SKUs — our stock file's own codes: the diameter is never repeated (never CPC305-120120). 60 Round → 4R,
 * 90 → 6R, 110 → 8R, 132 → 12R, 72 → 72, 120 → 120; a diameter not in the list: its number. Editable in the SKUs step ("Round sizes"),
 * kept with the draft and remembered in this browser.
 * (14 Dec 2026) USED ONLY WHEN THE COPY-FROM SKU ITSELF WRITES ITS SIZE IN THESE CODES (RTC305-6R), or its family does, or it is the answer
 * chosen in step 3 — never by itself: RTCR296-60 writes 60 Round as "60", so 90 Round is RTCR296-90 (sku-size.js skzOf). */
const FF_ROUND_DEF = '60=4R, 90=6R, 110=8R, 132=12R, 72=72, 120=120';
const FF_ROUND_KEY = 'sellora.ff.round';
function ffRoundMap(text) {
  const m = new Map();
  String(text || '').split(/[,;\n]+/).forEach(p => {
    const x = p.match(/^\s*(\d+(?:\.\d+)?)\s*(?:inch(?:es)?|in|"|round)?\s*(?:=|→|->|:)\s*([A-Za-z0-9]+)\s*$/i);
    if (x) m.set(String(Number(x[1])), x[2].toUpperCase());
  });
  return m;
}
// The Round pattern in use: the draft's, else this browser's, else ours.
function ffRoundText() {
  const s = typeof FF !== 'undefined' && CL && CL.ff ? CL.ff : null;
  if (s && String(s.round || '').trim()) return s.round;
  try { const v = typeof localStorage !== 'undefined' ? localStorage.getItem(FF_ROUND_KEY) : ''; if (v && v.trim()) return v; } catch (e) { /* none kept */ }
  return FF_ROUND_DEF;
}
// One diameter's SKU code: from the Round pattern, else the number (dots dropped, as every SKU number).
const ffRoundCode = d => { const n = String(Number(d)); return ffRoundMap(ffRoundText()).get(n) || n.replace('.', ''); };
// A round size's SKU code, '' when the size is not round: "120 Round", "120 Inch Round", "Ø 90", "120x120 Round", a lone "60" (no other unit).
// (5 Dec 2026) the Round sizes codes (60 = 4R …) are the TABLECLOTHS' only: another product type (a 60 Inch tree skirt, a 15 Inch round
// placemat) writes its one number the way our SKUs of that type do (ffOneRule: RCTS-001-60 → "60"). pt: the product type (default the draft's).
const FF_ROUND_PT = /^(?:TABLECLOTH|TABLE_COVER)$/;
function ffRoundCodeOf(size, pt) {
  const z = String(size || ''), n = ffNums(z);
  if (!n.length || n.length > 2 || (n.length === 2 && n[0] !== n[1])) return '';
  const said = /\b(?:round|dia(?:meter)?)\b|Ø/i.test(z);
  const bare = n.length === 1 && !/[a-z]{2,}/i.test(z.replace(/\b(?:inch(?:es)?|in)\b/ig, ''));
  if (!said && !bare) return '';
  const P = String(pt == null ? (typeof CL !== 'undefined' && CL ? CL.pt || '' : '') : pt).toUpperCase();
  return !P || FF_ROUND_PT.test(P) ? ffRoundCode(n[0]) : ffOneCode(n[0], P);
}
/* (5 Dec 2026) A ONE-NUMBER SIZE IN A SKU for a type that is not a tablecloth, learned from our SKUs of the type (both brands, the listing
 * cache): the number as it is ("40"), the dot dropped ("16.5" → "165"), with the letters our SKUs put after it ("60IN") when most do.
 * None of ours carries it: the number. → { suf, n (SKUs that agree), of (SKUs with a one-number size) } */
const FF_ONE_RULE_MEMO = new Map();
function ffOneRule(pt) {
  const P = String(pt || '').toUpperCase(), k = P + '|' + (typeof lmVersion === 'function' ? lmVersion() : 0);
  if (FF_ONE_RULE_MEMO.has(k)) return FF_ONE_RULE_MEMO.get(k);
  const votes = new Map();
  let of = 0;
  try {
    if (typeof LM !== 'undefined' && LM.list && typeof lmGet === 'function') ['SP', 'CPC'].forEach(acct => {
      const list = LM.list[acct];
      if (!list || !list.forEach) return;
      list.forEach((raw, sku) => {
        const m = lmGet(sku, acct);
        if (!m || m.lvl === 'parent' || String(m.pt || '').toUpperCase() !== P) return;
        const nums = ffSizeNums(ffValOf(m.va && m.va.size));
        if (nums.length !== 1) return;
        of++;
        const code = String(nums[0]).replace('.', ''), hit = String(sku).toUpperCase().match(new RegExp(`(?:^|[^0-9])${code}([A-Z]{0,3})(?=[^A-Z0-9]|$)`));
        if (hit) votes.set(hit[1], (votes.get(hit[1]) || 0) + 1);
      });
    });
  } catch (e) { /* the number */ }
  const top = [...votes.entries()].sort((a, z) => z[1] - a[1] || a[0].length - z[0].length)[0];
  const res = { suf: top && top[1] * 2 > of ? top[0] : '', n: top ? top[1] : 0, of };
  FF_ONE_RULE_MEMO.set(k, res);
  if (FF_ONE_RULE_MEMO.size > 40) FF_ONE_RULE_MEMO.delete(FF_ONE_RULE_MEMO.keys().next().value);
  return res;
}
const ffOneCode = (v, pt) => String(Number(v)).replace('.', '') + ffOneRule(pt).suf;
const ffColourCode = c => { const w = String(c || '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean); return w.length > 1 ? w.map(x => x[0]).join('') : (w[0] || '').slice(0, 3); };
/** One SKU from the pattern. o: { prefix, design, colour, code, size, n } */
function ffSku(pattern, o) {
  const rc = ffRoundCodeOf(o.size || '');                 // a round size: its one code (4R, 6R, 120 …), never the diameter twice
  const [L, B] = rc ? [rc, ''] : ffLB(o.size || '');
  const num = v => (v === '' || v == null ? '' : rc && v === rc ? rc : String(v).replace(/\.0+$/, '').replace('.', ''));
  return ffSkuNew(String(pattern || '').replace(/\{(PREFIX|DESIGN|L|B|SIZE|COLOR_CODE|COLOUR_CODE|COLOR|COLOUR|N)\}/gi, (m, k) => {
    k = k.toUpperCase();
    if (k === 'PREFIX') return o.prefix || '';
    if (k === 'DESIGN') return o.code || o.design || '';
    if (k === 'L') return num(L);
    if (k === 'B') return num(B);
    if (k === 'SIZE') return num(L) + num(B);
    if (k === 'COLOR_CODE' || k === 'COLOUR_CODE') return ffColourCode(o.colour);
    if (k === 'COLOR' || k === 'COLOUR') return String(o.colour || '').toUpperCase().replace(/[^A-Z0-9]+/g, '');
    if (k === 'N') return String(o.n || 0).padStart(2, '0');
    return m;
  }).replace(/\s+/g, ''));     // (11 Dec 2026, 3rd) no "-" after the prefix
}
/* (11 Dec 2026, 3rd) THE SKU RULE (Vansh), every product, category and brand: no "-" right after the prefix — RTC-148-6090 → RTC148-6090,
 * RTC-305-6R → RTC305-6R, CPC-1691 → CPC1691, CPC-909-17295 → CPC909-17295. Every SKU Sellora MAKES is in this form (automatic, blocks,
 * Starting SKU + Apply, Continue this sequence); a SKU typed by hand in the old form is offered "Use RTC148-6090?" (never changed by itself);
 * SKUs that exist (on Amazon, the family's children, the stock file's) keep theirs. Both forms are ONE SKU for every clash check (ffSkuKey). */
// The prefix is our product prefix (RTC, CPC, the one in Prefix) or the leading letters before a number: RTC-BLK-6060 → RTCBLK-6060,
// CPC-1691 → CPC1691; a parent named by its design keeps its dash (RTCMARIGOLD-P: the letters run on past the prefix).
const FF_PFX = { k: null, v: null };
function ffPfxKnown() {
  let p = '';
  try { p = ffLine(ffS().prefix).toUpperCase(); } catch (e) { p = ''; }
  if (FF_PFX.k === p) return FF_PFX.v;
  const v = new Set(['RTC', 'CPC']);
  Object.values(FF_PREFIX_DEF).forEach(m => Object.values(m).forEach(x => v.add(String(x).toUpperCase())));
  if (/^[A-Z]+$/.test(p)) v.add(p);
  FF_PFX.k = p; FF_PFX.v = v;
  return v;
}
const ffSkuNew = sku => {
  const t = ffLine(sku), m = t.match(/^([A-Za-z]+)-+(?=[A-Za-z0-9])/);
  if (!m) return t;
  const rest = t.slice(m[0].length), up = m[1].toUpperCase(), known = ffPfxKnown();
  if (known.has(up)) return m[1] + rest;                                  // RTC-148-6090 → RTC148-6090, RTC-DH-003 → RTCDH-003
  // (13 Dec 2026) a colour code + "-" + size right after the prefix: no dash, whatever the prefix (CPCRU-078-60120 → CPCRU078-60120 — it
  // was kept, as CPCRU starts with CPC: one SKU in two forms passed the clash check); a running number keeps its form (RTCDH-052, R-TBG-508)
  if ([...known].some(k => up.startsWith(k)) && !/^\d+[A-Za-z]*-\S/.test(rest)) return t;   // RTCDH-052, RTCMARIGOLD-P: kept
  return /^\d/.test(rest) ? m[1] + rest : t;                              // another prefix before a number: RCTB-507-1516 → RCTB507-1516
};
const ffSkuKey = sku => ffSkuNew(sku).toUpperCase();
// Every SKU Sellora holds, both brands (Listing Health rows and the listing cache) — as clash keys (RTC-148-6090 = RTC148-6090)
const FF_OURS = { k: '', v: null };
function ffOurSkus() {
  const hl = b => ((typeof HEALTH !== 'undefined' && HEALTH[b] && HEALTH[b].rows) || []);
  const lm = b => (typeof LM !== 'undefined' && LM && LM.list && LM.list[b]) || null;
  const k = ['SP', 'CPC'].map(b => hl(b).length + ':' + (lm(b) ? lm(b).size : 0)).join('|') + '|' + (typeof lmVersion === 'function' ? lmVersion() : 0);
  if (FF_OURS.k === k && FF_OURS.v) return FF_OURS.v;
  const set = new Set();
  ['SP', 'CPC'].forEach(b => {
    hl(b).forEach(r => { if (r && r.sku) set.add(ffSkuKey(r.sku)); });
    try { const l = lm(b); if (l && typeof l.forEach === 'function') l.forEach((v, sku) => { if (sku) set.add(ffSkuKey(sku)); }); } catch (e) { /* Listing Health's */ }
  });
  FF_OURS.k = k; FF_OURS.v = set;
  return set;
}
const ffTaken = (sku, ours) => (ours || ffOurSkus()).has(ffSkuKey(sku)) || (typeof lmGet === 'function' && !!lmGet(sku));
const ffKey = (colour, size) => String(colour).toLowerCase() + '|' + String(size).toLowerCase();
/* (2 Dec 2026, the team) CHILD SKUs MADE BY THEMSELVES: {PREFIX}-{COLOR_CODE}-{SMALL}{BIG} — RTC + "Amber Gold = 305" + 140x60 → RTC305-60140 (11 Dec 2026: no "-" after the prefix).
 * The size: its numbers smaller first, no "x" (120x80 → 80120, 60x60 → 6060); a round size: its Round sizes code (90 Round → 6R). The colour
 * code: the "= 305" of the colour's line — none: no SKU, said in red. The parent SKU is never part of it. Only the SKU: the text keeps the size
 * as written. */
const FF_PREFIX_DEF = { CPC: { '': 'CPC' }, SP: { TABLECLOTH: 'RTC' } };
const FF_PREFIX_MEMO = new Map();
/** The prefix by brand + product: ours (Ridhi tablecloth RTC, CPC CPC), else the leading letters most of our SKUs of this brand and product
 *  type start with, else Ridhi "R" + the product's initials. '' with no brand chosen. */
function ffPrefixDef() {
  const b = CL.brand, pt = ffPt();
  if (!b) return '';
  // (13 Dec 2026) the Copy-from SKU's prefix first: CPCRU-078-60120 → CPCRU (sku-pattern.js) — any prefix, any brand
  if (typeof skpPrefix === 'function') { const p = skpPrefix(); if (p) return p; }
  const m = FF_PREFIX_DEF[b] || {};
  if (m[pt]) return m[pt];
  if (m['']) return m[''];
  const key = b + '|' + pt;
  if (!FF_PREFIX_MEMO.has(key)) {
    const n = new Map();
    ((typeof HEALTH !== 'undefined' && HEALTH[b] && HEALTH[b].rows) || []).forEach(r => {
      const l = typeof lmGet === 'function' ? lmGet(r.sku) : null;
      if (!pt || !l || String(l.pt || '').toUpperCase() !== pt) return;
      const p = (String(r.sku).match(/^[A-Z]{2,5}/) || [])[0];
      if (p) n.set(p, (n.get(p) || 0) + 1);
    });
    FF_PREFIX_MEMO.set(key, [...n.entries()].sort((x, y) => y[1] - x[1]).map(x => x[0])[0] || '');
  }
  if (FF_PREFIX_MEMO.get(key)) return FF_PREFIX_MEMO.get(key);
  const words = String(ffProductWord() || '').toUpperCase().split(/[^A-Z]+/).filter(Boolean);
  return b === 'SP' && words.length ? 'R' + words.map(w => w[0]).join('') : '';
}
// The prefix in use: the box (typed), else the default
const ffPrefixOf = () => ffLine(ffS().prefix) || ffPrefixDef();
/** One child's automatic SKU ('' when its colour has no code). c: { colour, code } */
function ffAutoSku(prefix, c, size) {
  const code = ffLine((c && c.code) || '');
  if (c && c.colour && !code) return '';
  // (14 Dec 2026) the size written the way the Copy-from SKU writes its own (sku-size.js skzOf) — no Copy-from SKU: rectangles, squares and
  // one-number sizes by our rule (60x140 → 60140); a round size, a set or a size word as answered once in step 3 — no SKU until then
  const z = ffLine(size || '');
  const sz = !z ? '' : typeof skzOf === 'function' ? skzOf(z).code : (ffRoundCodeOf(z) || ffSizeCode(z, ffPt()));
  if (z && !sz) return '';
  return ffSkuNew([ffLine(prefix), code, sz].filter(Boolean).join('-').replace(/\s+/g, ''));     // (11 Dec 2026, 3rd) RTC305-60140, CPC1691
}
/* (5 Dec 2026) THE SIZE IN A SKU, learned from our SKUs of the type (both brands, the listing cache): which numbers (all, or the two biggest
 * of three — the depth never: 16.5x17.5x6.5 is a 16.5x17.5 bag), their order and how a decimal is written ("drop" 16.5 → 165, "whole" 16.5 →
 * 16, "round" 16.5 → 17). A listing's size (its "(Pack of 2)" left out) and its SKU vote for the way that gives a code the SKU holds;
 * none: the two biggest, smaller first, the dot dropped (16.5x17.5 → 165175; 60x90 → 6090 as before). */
const FF_SIZE_RULE_DEF = { sel: 'two', ord: 'asc', dec: 'drop' };
const FF_SIZE_RULE_MEMO = new Map();
const ffSizeNums = z => ffNums(String(z || '').replace(/\((?:pack|set)[^)]*\)|\b(?:pack|set)\s+of\s+\d+/gi, ' '));
function ffSizeCodeBy(nums, r) {
  let n = nums.slice();
  if (r.sel === 'two' && n.length > 2) n = n.slice().sort((a, b) => b - a).slice(0, 2);
  n.sort((a, b) => (r.ord === 'desc' ? b - a : a - b));
  const one = v => (Number.isInteger(v) ? String(v) : r.dec === 'whole' ? String(Math.floor(v)) : r.dec === 'round' ? String(Math.round(v)) : String(v).replace(/\.0+$/, '').replace('.', ''));
  return n.map(one).join('');
}
/** The way our SKUs of a product type write a size → { sel, ord, dec, n (listings that agree), of (listings with a size code) }. */
function ffSizeRule(pt) {
  const P = String(pt || '').toUpperCase(), k = P + '|' + (typeof lmVersion === 'function' ? lmVersion() : 0);
  if (FF_SIZE_RULE_MEMO.has(k)) return FF_SIZE_RULE_MEMO.get(k);
  const votes = new Map();
  let of = 0;
  try {
    if (typeof LM !== 'undefined' && LM.list && typeof lmGet === 'function') ['SP', 'CPC'].forEach(acct => {
      const list = LM.list[acct];
      if (!list || !list.forEach) return;
      list.forEach((raw, sku) => {
        const m = lmGet(sku, acct);
        if (!m || m.lvl === 'parent' || String(m.pt || '').toUpperCase() !== P) return;
        const nums = ffSizeNums(ffValOf(m.va && m.va.size));
        if (nums.length < 2) return;
        const has = code => code && new RegExp(`(^|\\D)${code}(\\D|$)`).test(String(sku));
        const ways = [];
        ['two', 'all'].forEach(sel => ['asc', 'desc'].forEach(ord => ['drop', 'whole', 'round'].forEach(dec => { const r = { sel, ord, dec }; if (has(ffSizeCodeBy(nums, r))) ways.push(r); })));
        if (!ways.length) return;
        of++;
        // each way that fits votes; a decimal size says how its dot is written, a three-number size which numbers count
        ways.forEach(r => { const key = `${r.sel}|${r.ord}|${r.dec}`; votes.set(key, (votes.get(key) || 0) + 1 + (nums.some(v => !Number.isInteger(v)) ? 1 : 0) + (nums.length > 2 ? 1 : 0)); });
      });
    });
  } catch (e) { /* the default */ }
  const pref = k2 => { const [sel, ord, dec] = k2.split('|'); return (sel === FF_SIZE_RULE_DEF.sel) + (ord === FF_SIZE_RULE_DEF.ord) + (dec === FF_SIZE_RULE_DEF.dec); };
  const top = [...votes.entries()].sort((a, z) => z[1] - a[1] || pref(z[0]) - pref(a[0]))[0];
  const res = top ? Object.assign(Object.fromEntries(['sel', 'ord', 'dec'].map((x, i) => [x, top[0].split('|')[i]])), { n: top[1], of }) : Object.assign({}, FF_SIZE_RULE_DEF, { n: 0, of: 0 });
  FF_SIZE_RULE_MEMO.set(k, res);
  if (FF_SIZE_RULE_MEMO.size > 40) FF_SIZE_RULE_MEMO.delete(FF_SIZE_RULE_MEMO.keys().next().value);
  return res;
}
const ffValOf = v => { const x = Array.isArray(v) ? v[0] : v; return String(x && typeof x === 'object' ? x.value : x == null ? '' : x); };
/** A typed size's code in a SKU, the way our SKUs of the type write it (ffSizeRule). */
const ffSizeCode = (size, pt) => ffSizeCodeBy(ffSizeNums(size), ffSizeRule(pt));
/* (2 Dec 2026, the team) CHILD SKUs AS TYPED — one per line, line N = the Nth child row (colours × sizes, the table's order); a blank line
 * keeps its place (that row has no SKU yet). A line pasted from a spreadsheet with more cells: its first cell. Nothing else is changed. */
const ffSkuLines = text => String(text || '').replace(/\r/g, '').split('\n').map(l => ffLine(l.split('\t').map(x => x.trim()).find(Boolean) || '')).reduce((a, l, i, all) => (i === all.length - 1 && !l ? a : a.concat([l])), []);
/** The old pattern generator ({PREFIX}{DESIGN}-{L}{B} …) writing the Child SKUs list as TYPED lines — no longer on screen (the SKUs are
 *  automatic again, ffAutoSku); kept for drafts and the tests built on those SKUs. The parent SKU is never made. → the lines written */
function ffMakeSkus() {
  const s = ffS();
  const colours = ffColours(s.colours), sizes = ffTextile() ? ffSizes(s.sizes) : [...new Set(String(s.sizes || '').split(/\n|;/).map(x => ffLine(x)).filter(Boolean))];
  const cs = colours.length ? colours : [{ colour: '', code: '' }], zs = sizes.length ? sizes : [''];
  const out = [];
  let n = 0;
  cs.forEach(c => zs.forEach(z => { n++; out.push(ffSku(s.pattern || FF_PATTERN, { prefix: s.prefix, design: s.design, colour: c.colour, code: c.code, size: z, n })); }));
  s.skus = out.join('\n');
  // a row's own SKU typed before (an older draft) would hide its new line
  cs.forEach(c => zs.forEach(z => { const o = s.over[ffKey(c.colour, z)]; if (o) delete o.sku; }));
  return out;
}
/** A SKU typed in a row of the table: the parent's goes to Parent SKU, a child's to its line of Child SKUs (one place for each SKU). */
function ffSkuTyped(key, v) {
  const s = ffS(), r = ffRows().find(x => x.key === key);
  if (!r || r.imp) return false;
  if (s.over[key]) delete s.over[key].sku;
  if (r.parent) s.parentSku = v;
  else {
    const kids = ffRows().filter(x => !x.parent), i = kids.indexOf(r);
    const lines = ffSkuLines(s.skus);
    while (lines.length < kids.length) lines.push('');
    lines[i] = ffLine(v);
    s.skus = lines.join('\n').replace(/\n+$/, '');
  }
  // the SKUs boxes show it at once (no redraw while the row is typed in)
  if (typeof document !== 'undefined' && document.querySelector) {
    const box = document.querySelector(r.parent ? '[data-ff-in="parentSku"]' : '[data-ff-in="skus"]');
    if (box) box.value = r.parent ? s.parentSku : s.skus;
  }
  // (9 Dec 2026) a child's SKU typed by hand that ends in a number: "Continue this sequence for the rows below" is offered (one click)
  if (!r.parent) { const kids = ffRows().filter(x => !x.parent && !x.imp), i = kids.findIndex(x => x.key === key); FF.seq = i >= 0 && i < kids.length - 1 && ffSeqParse(v) ? { key, sku: ffLine(v) } : null; }
  return true;
}
/* (9 Dec 2026) A SKU SEQUENCE — "Starting SKU" CPCDH-003 + Apply → the child rows, in their order on screen (the order they were typed /
 * uploaded), get CPCDH-003, CPCDH-004, CPCDH-005 … The number keeps its width (003 → 004, 099 → 100; 999 → 1000 grows only when it
 * must); the LAST run of digits counts (CPC003-A → CPC004-A). The SKUs go into the Child SKUs lines (one place for each SKU), so every
 * check stays as it is: duplicates in the file and every SKU of ours (both brands). Rows from the stock file keep their own SKUs. */
function ffSeqParse(sku) {
  const m = ffLine(sku).match(/^(.*?)(\d+)(\D*)$/);
  return m ? { pre: m[1], n: BigInt(m[2]), w: m[2].length, suf: m[3] } : null;
}
/** count SKUs from start: ['CPCDH-003', 'CPCDH-004', …]; [] when start ends in no number. */
function ffSeq(start, count) {
  const p = ffSeqParse(start);
  if (!p) return [];
  // (11 Dec 2026, 3rd) the SKUs Sellora makes: no "-" after the prefix (RTC-148-001 typed → RTC148-001, RTC148-002 …); a running number
  // keeps its form (R-TBG-600 → R-TBG-601: no prefix before a number) — (13 Dec 2026) in an existing family too
  return Array.from({ length: Math.max(0, count) }, (x, i) => ffSkuNew(p.pre + (p.n + BigInt(i)).toString().padStart(p.w, '0') + p.suf));
}
// The rows a sequence numbers: the children made from colours × sizes (never the parent, never a stock-file row)
const ffSeqRows = () => ffRows().filter(r => !r.parent && !r.imp);
/** What Apply / Continue would give, before anything changes → { skus, from, rows, clash: [{ sku, why }], bad } — a clash: a SKU of ours
 *  (both brands, the listing cache) or one another row of the file keeps. from: the first child row it numbers (0 = all). */
function ffSeqPreview(start, from) {
  from = Math.max(0, Number(from) || 0);
  const kids = ffSeqRows(), rows = kids.slice(from);
  if (!ffLine(start)) return { skus: [], from, rows, clash: [], bad: '' };
  if (!ffSeqParse(start)) return { skus: [], from, rows, clash: [], bad: 'Type a SKU that ends in a number, e.g. CPCDH-003' };
  const skus = ffSeq(start, rows.length), ours = ffOurSkus();
  const kept = new Set(ffRows().filter(r => r.sku && !rows.includes(r)).map(r => ffSkuKey(r.sku)));
  const clash = [];
  skus.forEach(k => { if (ffTaken(k, ours)) clash.push({ sku: k, why: 'already a listing of ours' }); else if (kept.has(ffSkuKey(k))) clash.push({ sku: k, why: 'already in the file' }); });
  return { skus, from, rows, clash, bad: '' };
}
/** Apply: the child rows from `from` get the sequence (their Child SKUs lines); a row's own old SKU gives way. → the SKUs given. */
function ffSeqApply(start, from) {
  const p = ffSeqPreview(start, from);
  if (!p.skus.length) return [];
  const s = ffS(), kids = ffSeqRows(), lines = ffSkuLines(s.skus);
  while (lines.length < kids.length) lines.push('');
  p.rows.forEach((r, j) => { lines[p.from + j] = p.skus[j]; if (s.over[r.key]) delete s.over[r.key].sku; });
  s.skus = lines.join('\n').replace(/\n+$/, '');
  FF.seq = null; FF.memo.k = '';
  return p.skus;
}
// The preview line in words: "CPCDH-003, CPCDH-004 … CPCDH-008 (6 rows)" and every clash in red
function ffSeqLineHtml(p) {
  if (p.bad) return `<small class="ff-sq-bad" data-ff-seqbad>${ffEsc(p.bad)}</small>`;
  if (!p.skus.length) return '';
  const k = p.skus, list = k.length <= 3 ? k.join(', ') : `${k[0]}, ${k[1]} … ${k[k.length - 1]}`;
  return `<small class="ff-sq-prev" data-ff-seqprev>New SKUs: <span class="ui-mono">${ffEsc(list)}</span> (${k.length} row${k.length === 1 ? '' : 's'})</small>`
    + (p.clash.length ? `<small class="ff-sq-bad" data-ff-seqclash>✕ ${p.clash.slice(0, 4).map(c => `${ffEsc(c.sku)} is ${c.why}`).join(' · ')}${p.clash.length > 4 ? ` · and ${p.clash.length - 4} more` : ''} — change the Starting SKU</small>` : '');
}
// (11 Dec 2026, 3rd) "Use RTC148-6090?" — one click; k: a row's key, 'start' (the Starting SKU) or 'parent'
const ffUseSkuHtml = (k, v) => `<span class="ff-usesku" data-ff-usesku><button type="button" class="ghost im-b" data-ff="usesku" data-ff-k="${ffEsc(k)}" data-ff-v="${ffEsc(v)}">Use ${ffEsc(v)}?</button> <small class="muted">the dash rule — no “-” after the prefix</small></span>`;
/** A new family's parent SKU to offer: the prefix + the design + "-P" (RTCMARIGOLD-P); no design: the prefix + "P" (RTCP). '' with no prefix. */
function ffParentOffer() {
  const p = ffLine(ffPrefixOf()).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!p) return '';
  const d = ffLine((typeof cwWb === 'function' && CL.wb ? cwWb().design : '') || ffS().design).toUpperCase().replace(/[^A-Z0-9]/g, '');
  return d ? p + d + '-P' : p + 'P';
}
// beside step 3's Parent SKU box (a new family): empty → "Use RTCMARIGOLD-P?" (never filled by itself); old form → its new one
function ffParentAfterHtml(par) {
  const v = par ? ffLine(par.sku) : ffLine(ffS().parentSku);
  if (v) return par && par.newForm ? ffUseSkuHtml('parent', par.newForm) : '';
  const o = ffParentOffer(), noDesign = o && !/-P$/.test(o);
  return '<span class="cw-fill">fill this</span>' + (o ? ` <button type="button" class="ghost im-b" data-ff="usesku" data-ff-k="parent" data-ff-v="${ffEsc(o)}" data-ff-paroffer>Use ${ffEsc(o)}?</button>` : '')
    + (noDesign ? ' <small class="muted" data-ff-parnote>type a design name for a clearer parent SKU (e.g. RTCMARIGOLD-P)</small>' : '');
}
// The one-click offer after a SKU typed by hand (above the rows table)
function ffSeqOfferHtml() {
  const q = FF.seq;
  if (!q) return '';
  const kids = ffSeqRows(), i = kids.findIndex(r => r.key === q.key);
  if (i < 0 || i >= kids.length - 1 || kids[i].sku !== q.sku) return '';
  const nx = ffSeq(q.sku, kids.length - i).slice(1), p = ffSeqPreview(nx[0], i + 1), n = nx.length;
  return `<div class="ff-sq-offer" data-ff-seqoffer>Row ${i + 1} is now <b class="ui-mono">${ffEsc(q.sku)}</b>. <button type="button" class="sp-main" data-ff="seqcont" style="width:auto;padding:3px 12px">Continue this sequence for the ${n} row${n === 1 ? '' : 's'} below</button> `
    + `<button type="button" class="ghost im-b" data-ff="seqno">No thanks</button>${ffSeqLineHtml(p)}</div>`;
}
/** The rows: the parent first, then every colour × size — or (11 Dec 2026) the Colour + size blocks' rows in block order (colour-blocks.js).
 *  A colour + size the family already has (Existing listing) is never a row: FF.memo.skipped. → [{ key, parent, sku, colour, code, size,
 *  shape, price, qty, upc, n, over, block }] */
function ffRows() {
  const s = ffS();
  const blocks = typeof bkOn === 'function' && bkOn();
  const famK = typeof bkFamKey === 'function' ? bkFamKey() : '';
  const k = JSON.stringify([s.setBySize, CL.wb && CL.wb.setN, CL.wb && CL.wb.pack, s.colours, s.sizes, s.prefix, s.design, s.pattern, s.parentPattern, s.parentSku, s.skus, s.b2bPct, s.round, s.price, s.qty, s.exempt, s.over, s.fills, s.bySize, s.sizeWord, s.fulfil, CL.price, CL.title, CL.colour, CL.size, CL.parentSku, CL.pt, CL.brand, typeof skpKey === 'function' ? skpKey() : '', typeof skzVer === 'function' ? skzVer() : 0, s.setBySize, CL.wb && CL.wb.pack, CL.wb && CL.wb.setN, CL.wb && CL.wb.product, s.imp && s.imp.at, s.impParent, blocks, blocks ? s.blocks : 0, famK, typeof fpKey === 'function' ? fpKey() : '']);
  if (FF.memo.k === k && FF.memo.rows) return FF.memo.rows;
  let skipped = [];
  // a product without colours (or without sizes) still has its rows: the list that is missing counts as one blank value
  const textile = ffTextile();
  let colours = ffColours(s.colours), sizes = ffSizes(s.sizes);
  if (!textile) sizes = [...new Set(String(s.sizes || '').split(/\n|;/).map(x => ffLine(x)).filter(Boolean))];      // its own unit, as typed
  if (colours.length || sizes.length) { if (!colours.length) colours = [{ colour: '', code: '' }]; if (!sizes.length) sizes = ['']; }
  const long = (((CL.title || '').match(/\b(rectangle|rectangular|oblong|oval)\b/i) || [])[1] || '');
  const longW = long ? long[0].toUpperCase() + long.slice(1).toLowerCase() : '';
  const rows = [];
  const imp = typeof sfRows === 'function' ? sfRows() : [];
  if (imp.length) {
    // the stock file's rows: its EXACT SKUs (the generator never runs for them), its ASIN / Parent ASIN; no parent row is made (a family
    // that exists keeps its parent). A row with an ASIN is an update: Partial Update unless the person picks Full Update for it.
    imp.forEach((i, n) => {
      const key = `imp|${i.sku}|${i.line}`, o = s.over[key] || {};
      const z = i.size, typed = o.price != null && o.price !== '' ? o.price : s.price[String(z).toLowerCase()];
      const action = o.action === 'full' || (!i.asin && o.action !== 'partial') ? 'full' : 'partial';
      // the price: the one typed; else, for a row Amazon already prices, nothing (its price stays) — else our basics' price
      const amzPrice = typeof sfNow === 'function' && action === 'partial' ? sfNow({ sku: i.sku }).price : null;
      rows.push({ key, parent: false, imp: i, asin: i.asin, pasin: i.pasin, line: i.line, sku: i.sku, colour: i.colour, code: '', size: z, shape: textile ? ffShapeOf(z, /\boval\b/i.test(i.sub) ? 'Oval' : longW) : '',
        price: typed != null && typed !== '' ? typed : amzPrice ? '' : CL.price || '', amzPrice, qty: o.qty != null && o.qty !== '' ? o.qty : s.qty, upc: '', n: n + 1, over: o, action });
    });
  } else if (blocks || (colours.length && sizes.length)) {
    // (11 Dec 2026) which colour + size pairs: the blocks' (in block order), else every colour × every size; either way a pair the family
    // already has (Existing listing) is skipped — an existing child is never made twice
    let combos;
    if (blocks) { const plan = bkPlan(); combos = plan.combos; skipped = plan.blocks.flatMap(b => b.fam); } else {
      const fam = typeof bkFamily === 'function' ? bkFamily() : new Map();
      combos = [];
      colours.forEach(c => sizes.forEach(z => { const m = typeof bkFamHit === 'function' ? bkFamHit(fam, c.colour, z) : null; if (m) skipped.push({ c, z, m }); else combos.push({ c, z, key: ffKey(c.colour, z) }); }));
    }
    // (2 Dec 2026, the team) the SKUs are the ones TYPED: the parent exactly as typed (nothing added, no "-P"), each child its line of the
    // Child SKUs list (in the rows' order). The pattern runs only on "Make SKUs for me" (ffMakeSkus).
    // (11 Dec 2026, 3rd) Existing listing: the parent typed beside "Copy from this SKU" is step 3's until one is typed here
    const pSku = ffLine(s.parentSku) || (CL.mode !== 'new' && CL.cloned ? ffLine(CL.parentSku) : '');
    const typed = ffSkuLines(s.skus);
    const prefix = ffPrefixOf();
    const po = s.over.parent || {};
    // one listing alone has no parent (a family needs two or more)
    // (11 Dec 2026, 3rd) an existing parent of ours (family-parent.js fpLive): the rows go under it — no parent row is made
    if (combos.length > 1 && !(typeof fpLive === 'function' && fpLive())) rows.push({ key: 'parent', parent: true, sku: po.sku || pSku, colour: '', size: '', shape: '', price: '', qty: '', upc: '', n: 0, over: po });
    const has = v => v != null && String(v).trim() !== '';
    // (13 Dec 2026) the new rows are BUILT LIKE THE COPY-FROM SKU (sku-pattern.js): prefix + our colour code + "-" + our size the way it
    // writes sizes (the dash rule), or the next running numbers in row order (never one used: the family's, ours on both brands, the rows
    // typed here); a typed SKU always wins
    const skp = typeof skpPattern === 'function' ? skpPattern() : null;
    const run = skp && skp.kind === 'run' && !skpPfxTyped() ? skpRunner(skp, new Set(combos.map((x, i) => (s.over[ffKey(x.c.colour, x.z)] || {}).sku || typed[i] || '').filter(Boolean).map(ffSkuKey))) : null;
    combos.forEach((x, i) => {
      // (14 Dec 2026) the row's size line (zt, its set kept when step 2 keeps it), its size without the set (z), its set's count (setN)
      const n = i + 1, c = x.c, it = ffItem(x.z), zt = it.t, z = it.z, b = x.b || null;
      const key = ffKey(c.colour, zt), o = s.over[key] || {};
      // (2 Dec 2026, the team) a SKU typed for the row wins; else it is made by itself: {PREFIX}-{COLOR_CODE}-{SMALL}{BIG} (ffAutoSku)
      const mine = o.sku || typed[n - 1] || '', autoBy = mine ? '' : run ? 'run' : skp && skp.kind === 'cs' ? 'cs' : skp ? 'none' : '';
      // (14 Dec 2026) the size as the SKU sees it: + the row's set count, written only when the Copy-from SKU writes its own (sku-size.js)
      const zk = typeof skzRowSize === 'function' ? skzRowSize(z, it.n) : z;
      const auto = mine ? '' : autoBy === 'run' ? run() : autoBy === 'cs' ? skpSku(skp, c, zk) : ffAutoSku(prefix, c, zk);
      // the price: the row's own, else its block's, else the size's, else our basics'; the qty: the row's, else its block's, else the stock box
      // (14 Dec 2026) no SKU because how its size is written must be asked (sku-size.js): the kind of size ('' none)
      const sizeAsk = !mine && !auto && autoBy !== 'run' && zk && typeof skzOf === 'function' ? skzOf(zk).ask || '' : '';
      const zp = has(s.price[zt.toLowerCase()]) ? s.price[zt.toLowerCase()] : s.price[z.toLowerCase()];
      rows.push({ key, parent: false, sku: mine || auto, auto: !!auto, autoBy, noCode: !mine && !!c.colour && !ffLine(c.code), sizeAsk, skuSize: zk, colour: c.colour, code: c.code, size: z, zt, setN: it.n,
        shape: textile ? ffShapeOf(z, longW) : '', price: has(o.price) ? o.price : b && has(b.price) ? ffLine(b.price) : (zp != null && zp !== '' ? zp : CL.price || ''),
        qty: has(o.qty) ? o.qty : b && has(b.qty) ? ffLine(b.qty) : s.qty, upc: o.upc || '', n, over: o, block: b ? x.bi : undefined });
    });
  }
  // duplicates: within the file, and against every SKU of ours
  const ours = ffOurSkus(), seen = new Map();
  rows.forEach(r => { if (r.sku) seen.set(ffSkuKey(r.sku), (seen.get(ffSkuKey(r.sku)) || 0) + 1); });
  // (an imported row's SKU IS ours on purpose — it is the listing being updated: never "taken"); RTC-148-6090 and RTC148-6090 are one SKU
  rows.forEach(r => { r.dup = !!r.sku && seen.get(ffSkuKey(r.sku)) > 1; r.taken = !r.imp && !!r.sku && ffTaken(r.sku, ours); });
  // (11 Dec 2026, 3rd) a SKU typed by hand in the old form: "Use RTC148-6090?" (one click, never by itself) — (13 Dec 2026) in a family too
  rows.forEach(r => { r.newForm = !r.imp && !r.auto && !r.parentLive && r.sku && ffSkuNew(r.sku) !== ffLine(r.sku) ? ffSkuNew(r.sku) : ''; });
  FF.memo = { k, rows, skipped };
  return rows;
}

// Our textiles (create-new.js cnTextile): shape from the size, "Inch" when the size names no unit. Any other product: its own words.
const ffTextile = () => (typeof cnTextile === 'function' ? cnTextile(CL.pt) : true);
const ffRx = v => String(v).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/* ============================================================================================
 * 3. EACH ROW'S CONTENT — the chosen text with the row's colour, size and shape (the clone's own rules)
 * ============================================================================================ */
const ffHl = () => String((CL.fields || {}).title_differentiation || '');
// (3 Dec 2026) a size as people say it: a plain number or "N Round" → "90 Round"; anything else as typed ("120x80")
const ffSizeShort = z => { const t = String(z || '').trim(), m = t.match(/^(\d+(?:\.\d+)?)(?:\s*(?:inch(?:es)?|in\.?|"))?(?:\s*round)?$/i); return ffTextile() && m ? `${m[1]} Round` : t; };
/** { title, bullets, desc, kw, hl, fixed } for one row (an override wins field by field). */
function ffContent(row) {
  const o = row.over || {};
  const k = JSON.stringify([row.key, row.colour, row.size, CL.title, CL.bullets, CL.desc, CL.kw, ffHl(), CL.colour, CL.size, CL.brand, (row.over && row.over.method) || '', ffS().fit || null, typeof pmKey === 'function' ? pmKey() : '', typeof rxKey === 'function' ? rxKey() : '']);
  let base = FF.cmemo.get(k);
  if (!base) {
    let rowSwap = null;                                   // (11 Dec 2026, 2nd) text written for the first colour / size → this row's (row-text.js)
    base = { title: CL.title || '', bullets: (CL.bullets || []).map(x => String(x).trim()).filter(Boolean), desc: CL.desc || '', kw: CL.kw || '', hl: ffHl(), fixed: [] };
    if (row.parent) base.title = ffParentTitle();
    else if (!ffTextile() && (row.colour !== CL.colour || row.size !== CL.size)) {
      // any other product: the chosen size and colour swapped as written (10.5 oz → 22 oz) — never a shape, never "Inch"
      const fixed = [];
      const sw = v => {
        let t = String(v || '');
        // (12 Dec 2026, 2nd) a size found however the text spaces it ("19.7 x 14.6 x 6.7" for 19.7x14.6x6.7) and written the text's way
        const sx = (a, i) => (i === 0 ? ffRx(a).replace(/\s*[x×]\s*/g, '\\s*[x×]\\s*') : ffRx(a));
        const likeIt = (m, b) => (/\d\s+[x×]\s+\d/.test(m) ? String(b).replace(/\s*([x×])\s*/g, ' $1 ') : b);
        [[CL.size, row.size], [CL.colour, row.colour]].forEach(([a, b], i) => { if (a && b && a !== b) { const re = new RegExp(`(^|[^\\p{L}\\p{N}])${sx(a, i)}(?=$|[^\\p{L}\\p{N}])`, 'giu'); if (re.test(t)) { t = t.replace(re, (m, p) => p + (i === 0 ? likeIt(m, b) : b)); fixed.push(`${a} → ${b}`); } } });
        return t;
      };
      base = { title: sw(base.title), bullets: base.bullets.map(sw), desc: sw(base.desc), kw: sw(base.kw), hl: sw(base.hl), fixed: [...new Set(fixed)], left: [] };
      rowSwap = v => sw(v);
    } else if (typeof aiTitleFacts === 'function' && (row.colour !== CL.colour || row.size !== CL.size)) {
      try {
        const c = typeof clCtx === 'function' ? clCtx() : null;
        // (3 Dec 2026) the row's OWN shape from its size (ffShapeOf: 60x60 Square, 90x60 Rectangle, 90 Round) decides its text's shape
        const F = aiTitleFacts(c, { colour: row.colour, size: row.size, srcTitle: CL.title, srcColour: CL.colour, srcSize: CL.size, round: row.shape ? /^round$/i.test(row.shape) : undefined });
        // (5 Dec 2026) the copied listing's colour too, while the chosen text still holds it ("Steel Blue") — never two colours
        const lc = x => String(x || '').toLowerCase();
        const F2 = CL.src && CL.srcColour && ![row.colour, CL.colour].some(x => lc(x) === lc(CL.srcColour)) ? aiTitleFacts(c, { colour: row.colour, size: row.size, srcTitle: CL.title, srcColour: CL.srcColour, srcSize: CL.size, round: row.shape ? /^round$/i.test(row.shape) : undefined }) : null;
        const t1 = aiTitleAutoFix(CL.title, F, c), t2 = F2 ? aiTitleAutoFix(t1.text, F2, c) : null;
        const t = t2 ? { text: t2.text, fixed: t1.fixed.concat(t2.fixed) } : t1;
        const sw = (v, what) => { const a = aiTextSwap(v, F, what); if (!F2) return a; const b2 = aiTextSwap(a.value, F2, what); return { value: b2.value, fixed: a.fixed.concat(b2.fixed), left: a.left.concat(b2.left) }; };
        const b = sw(base.bullets), d = sw(base.desc), w = sw(base.kw, 'the search terms'), h = sw(base.hl, 'Item Highlights');
        base = { title: t.text, bullets: b.value, desc: d.value, kw: w.value, hl: h.value, fixed: [...new Set(t.fixed.concat(b.fixed, d.fixed, w.fixed, h.fixed))], left: [...new Set(b.left.concat(d.left, w.left, h.left))] };
        rowSwap = v => sw(v).value;
      } catch (e) { /* the chosen text as it is; the checks say so */ }
    }
    // (4 Dec 2026) the title's shape word follows the row's OWN size (60x60 Square, 120x80 Rectangle, 90 Round; Oval only when typed) —
    // also when the chosen title is a model SKU's of another shape; never two shape words (listing-copy.js)
    if (!row.parent && ffTextile() && typeof cpyTitleShape === 'function') {
      // a title that still names another size (the model SKU's own, copied and not yet prepared): the same swap as every other row —
      // its size (and the model's colour) → this row's, so a row never carries another size
      if (typeof cpyTitleShapeProblems === 'function' && typeof aiTitleFacts === 'function' && cpyTitleShapeProblems(base.title, row.size).some(m => /another size/.test(m))) {
        try {
          const c = typeof clCtx === 'function' ? clCtx() : null;
          const F = aiTitleFacts(c, { colour: row.colour, size: row.size, srcTitle: base.title, srcColour: CL.srcColour || CL.colour, srcSize: '', round: row.shape ? /^round$/i.test(row.shape) : undefined });
          const t = aiTitleAutoFix(base.title, F, c);
          base = Object.assign({}, base, { title: t.text, fixed: [...new Set((base.fixed || []).concat(t.fixed))] });
        } catch (e) { /* as it is; Check rows says so */ }
      }
      // (4 Dec 2026, format) a type whose listings / template use no shape (a tote bag): no shape word in any row's title
      let shapeOk = true;
      try { shapeOk = typeof cpyFmtFor !== 'function' || cpyFmtFor({ pt: CL.pt }).shapeOk; } catch (e) { shapeOk = true; }
      // (12 Dec 2026, 2nd) the title's parts follow the model's: a model whose title names no shape → never one added (text-model.js)
      const mp = typeof tmParts === 'function' && typeof tmModel === 'function' ? tmParts(tmModel()) : null;
      try { const sh = cpyTitleShape(base.title, row.size, { shape: ffRowOval(row), ok: shapeOk ? undefined : false, add: mp && !mp.shape ? false : undefined }); if (sh.text !== base.title) base = Object.assign({}, base, { title: sh.text, fixed: [...new Set((base.fixed || []).concat(sh.fixed))] }); } catch (e) { /* as it is */ }
    }
    // its seating follows its own size when the family's format is followed (family-format.js)
    if (typeof fySeatRow === 'function') { try { base = fySeatRow(base, row); } catch (e) { /* as it is */ } }
    // (5 Dec 2026) a row's own set size in its title ("Set of 6" for a size typed "18x18 Set of 6")
    if (!row.parent && typeof cqRowSetN === 'function') { const sn = cqRowSetN(row); if (sn > 1 && /\b(?:set|pack)\s+of\s+\d+\b/i.test(base.title)) base = Object.assign({}, base, { title: base.title.replace(/\b(set|pack)\s+of\s+\d+\b/i, (m, w) => `${w} of ${sn}`) }); }
    // (14 Dec 2026) …and in its text: the Copy-from SKU's own set ("Set of 2") is this row's ("Set of 4") — only that count, nothing else
    if (!row.parent && typeof cqRowSetN === 'function' && typeof bkSetIn === 'function') {
      const sn = cqRowSetN(row), P = typeof skpPattern === 'function' ? skpPattern() : null, mn = P ? bkSetIn(P.exSize) : 0;
      if (sn > 1 && mn > 1 && sn !== mn) {
        const re = new RegExp(`\\b(set|pack)(\\s+of\\s+)${mn}\\b`, 'gi'), sw = v => (Array.isArray(v) ? v.map(sw) : typeof v === 'string' ? v.replace(re, (m, w, of) => `${w}${of}${sn}`) : v);
        base = Object.assign({}, base, { bullets: sw(base.bullets), desc: sw(base.desc), hl: sw(base.hl) });
      }
    }
    // (5 Dec 2026) a row's title over 75 (a longer colour / size than the first row's): shortened our way (create-quality.js cqShortenTitle)
    if (!row.parent && typeof cqShortenTitle === 'function' && String(base.title || '').length > 75) { const sh = cqShortenTitle(base.title, typeof TM_MAX === 'number' ? TM_MAX : 74); if (sh.text !== base.title) base = Object.assign({}, base, { title: sh.text, fixed: [...new Set((base.fixed || []).concat(sh.fixed))] }); }
    // (5 Dec 2026) every product type: a row's title under 60 → 60–75 in our format with true words (listing-copy.js cpyTitleRowLong)
    // (13 Dec 2026) …not a title copied from the model (the Copy-from SKU / the Reference ASIN): only after "Make it longer" in Check rows
    if (!row.parent && typeof cpyTitleRowLong === 'function' && !ffTitleKept()) { const t2 = cpyTitleRowLong(base.title, row, base.hl); if (t2 && t2 !== base.title) base = Object.assign({}, base, { title: t2, hl: base.hl && typeof cpyHlStrip === 'function' ? cpyHlStrip(base.hl, t2) : base.hl, fixed: [...new Set((base.fixed || []).concat([`made longer: ${String(base.title).length} → ${t2.length} characters`]))] }); }
    // (3 Dec 2026) its search keywords follow its OWN shape: never another shape's words, its own shape's synonyms in (listing-copy.js)
    if (!row.parent && row.shape && ffTextile() && typeof cpyKwShape === 'function') { try { base = Object.assign({}, base, { kw: cpyKwShape(base.kw, row.shape, base.title, undefined, { model: !!(CL.ai && CL.ai.kw && CL.ai.kw.by === 'model' && CL.ai.kw.used) }) }); } catch (e) { /* as it is */ } }
    // (5 Dec 2026, print method) a row made another way than the rest (step 3): its text says its own method
    if (!row.parent && typeof pmRowText === 'function') { try { base = pmRowText(base, row); } catch (e) { /* as it is; Check rows says so */ } }
    // (11 Dec 2026, 2nd) only what we sell: a size list → this row's colour's sizes, a sentence naming another colour / size we do not sell
    // here → our own sentence for this row; the parent names no single colour or size (row-text.js rxGuard). The writing is not changed.
    if (typeof rxGuard === 'function') { try { base = rxGuard(base, row, rowSwap); } catch (e) { /* as it is; Check rows says so */ } }
    // (12 Dec 2026) every length ours: bullets 300–450, description 800+, Item Highlights 100–125 — true sentences only (text-model.js)
    if (typeof tmFitRow === 'function') { try { base = tmFitRow(base, row, rowSwap); } catch (e) { /* as it is; Check rows says so */ } }
    FF.cmemo.set(k, base);
    if (FF.cmemo.size > 2000) FF.cmemo.delete(FF.cmemo.keys().next().value);
  }
  return Object.assign({}, base, ['title', 'desc', 'kw', 'hl'].reduce((a, f) => (o[f] != null ? Object.assign(a, { [f]: o[f] }) : a), {}), o.bullets ? { bullets: o.bullets } : {});
}
// (13 Dec 2026) the title is the model's copy and "Make it longer" was not clicked: never made longer by itself (text-model.js tmSrc / tmFitOk)
function ffTitleKept() {
  try {
    if (typeof tmFitOk === 'function' && tmFitOk().title) return false;
    const T = typeof tmSrc === 'function' ? tmSrc() : null;
    return !!(T && T.t);
  } catch (e) { return false; }
}
// (4 Dec 2026) Oval only when typed: the size says it ("90x60 Oval"), or the imported row's own file does
const ffRowOval = row => (/\boval\b/i.test(String(row.size || '')) || (row.imp && /\boval\b/i.test(String(row.imp.sub || ''))) ? 'Oval' : '');
// The parent's title: the chosen title without a colour, size or "Inch" (a parent has no colour or size of its own).
function ffParentTitle() {
  let t = String(CL.title || '');
  if (CL.colour) t = t.replace(new RegExp(`\\b${String(CL.colour).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'), '');
  const sz = typeof hTitleSizes === 'function' ? hTitleSizes(t, false).concat(hTitleSizes(t, true).filter(x => x.one)) : [];
  sz.forEach(z => { t = t.replace(z.text, ''); });
  t = t.replace(/\b(square|rectangle|rectangular|oblong|round|oval)\b/i, '').replace(/\binch(es)?\b/gi, '');
  return t.replace(/\s{2,}/g, ' ').replace(/\s+([,.-])/g, '$1').trim();
}

/* ============================================================================================
 * 4. THE TEMPLATE'S COLUMNS ← OUR VALUES
 * ============================================================================================ */
/** What a template column holds: { k: sku | pt | brand | title | parentage | parentSku | relType | theme | colour | size | shape | material |
 *  price | qty | upc | upcType | bullet | desc | kw | hl | itk | action | condition | '' , n (bullet number) }. */
// Amazon US (ATVPDKIKX0DER): Amazon's real templates also carry Brazil / Mexico columns and the Amazon Business (B2B) offer — never ours.
const FF_US = 'ATVPDKIKX0DER';
function ffConcept(name) {
  const raw = String(name || '');
  const mk = (raw.match(/\[marketplace_id=([^\]]+)\]/) || [])[1], aud = (raw.match(/\[audience=([^\]]+)\]/) || [])[1];
  if ((mk && mk !== FF_US) || (aud && aud !== 'ALL')) return { k: '', base: ffConcept0(name).base || '', other: true };
  const c = ffConcept0(name);
  // a value concept takes only the column of the value itself: color#1.standardized_values#1, item_weight#1.unit … are other columns
  if (/^(sku|pt|brand|title|colour|size|shape|material|fabric|desc|kw|hl|itk|condition|bullet)$/.test(c.k) && c.sub && !/^(value|name)$/.test(c.sub)) return { k: '', base: c.base };
  // one value each: Material #2…#5, Fabric Type #2…#5 stay empty (the same "100% Cotton" five times is not a second material); bullets are numbered
  if (c.k && c.k !== 'bullet' && c.k !== 'img' && c.first > 1) return { k: '', base: c.base };
  return c;
}
function ffConcept0(name) {
  const nm = ffBare(name).toLowerCase();
  const base = nm.split(/[#.]/)[0], sub = (nm.match(/\.([a-z_]+)(?:#\d+)?$/) || [])[1] || '';
  const idx = Number((nm.match(/#(\d+)/) || [])[1]) || Number((base.match(/(\d+)$/) || [])[1]) || 1;
  const first = Number((nm.match(/^[a-z_0-9]+#(\d+)/) || [])[1]) || 1;          // material#2.value → 2 (which value of the attribute)
  const b0 = base.replace(/\d+$/, '');
  const r = ffConcept1(nm, base, sub, idx, b0);
  return Object.assign(r, { first });
}
function ffConcept1(nm, base, sub, idx, b0) {
  // Amazon's newer product id pair: amzn1.volt.ca.product_id_type (UPC / EAN / GTIN / ASIN / GTIN Exempt) + amzn1.volt.ca.product_id_value
  if (/^amzn1\.volt\.ca\.product_id_type$/.test(nm)) return { k: 'upcType', sub: 'type' };
  if (/^amzn1\.volt\.ca\.product_id_value$/.test(nm)) return { k: 'upc', sub: 'value' };
  // the pictures (only ever written back as Amazon has them now, for a Full Update of a listing that exists — stock-import.js)
  if (base === 'main_product_image_locator') return { k: 'img', n: 0, sub };
  if (/^other_product_image_locator_\d+$/.test(base)) return { k: 'img', n: Number(base.match(/(\d+)$/)[1]), sub };
  if (/^(item_sku|contribution_sku|sku)$/.test(base)) return { k: 'sku', sub };
  if (/^(feed_product_type|product_type)$/.test(base)) return { k: 'pt', sub };
  if (/^(brand_name|brand)$/.test(base)) return { k: 'brand', sub };
  if (base === 'item_name') return { k: 'title', sub };
  if (/^(parent_child|parentage_level)$/.test(base)) return { k: 'parentage', sub };
  if (base === 'parent_sku' || (base === 'child_parent_sku_relationship' && sub === 'parent_sku')) return { k: 'parentSku', sub };
  if (base === 'relationship_type' || (base === 'child_parent_sku_relationship' && sub === 'child_relationship_type')) return { k: 'relType', sub };
  if (base === 'variation_theme') return { k: 'theme', sub };
  if (/^(color_name|color)$/.test(base)) return { k: 'colour', sub };
  if (/^(size_name|size)$/.test(base)) return { k: 'size', sub };
  if (base === 'item_shape') return { k: 'shape', sub };
  if (/^(material_type|material)$/.test(base)) return { k: 'material', sub };
  if (base === 'fabric_type') return { k: 'fabric', sub };
  // the price: "Your Price" only — never the minimum / maximum allowed price, the sale price, the list price or another offer's
  if (base === 'standard_price' || (base === 'purchasable_offer' && /(^|\.)our_price(#\d+)?\./.test(nm) && /value_with_tax|\.value$/.test(nm))) return { k: 'price', sub };
  if (base === 'quantity' || (base === 'fulfillment_availability' && sub === 'quantity')) return { k: 'qty', sub };
  if (base === 'fulfillment_availability' && sub === 'fulfillment_channel_code') return { k: 'channel', sub };
  if (/^(external_product_id|externally_assigned_product_identifier|amazon_product_id)$/.test(base) && (!sub || sub === 'value')) return { k: 'upc', sub };
  if (base === 'external_product_id_type' || (base === 'externally_assigned_product_identifier' && sub === 'type')) return { k: 'upcType', sub };
  if (b0 === 'bullet_point') return { k: 'bullet', n: idx, sub };
  if (base === 'product_description') return { k: 'desc', sub };
  if (/^(generic_keywords?)$/.test(b0)) return { k: 'kw', sub };
  if (/^(title_differentiation|item_highlights?)$/.test(base)) return { k: 'hl', sub };
  if (/^(item_type|item_type_keyword)$/.test(base)) return { k: 'itk', sub };
  if (/^(update_delete|::record_action|record_action)$/.test(base)) return { k: 'action', sub };
  if (base === 'condition_type') return { k: 'condition', sub };
  return { k: '', base };
}
// A value as the template writes it: its own list's spelling when one matches without case (Parent / parent, SizeColor / Size-Color).
const ffPick = (col, wants) => {
  const list = col && col.valid;
  const want = [].concat(wants).filter(v => v != null && v !== '');
  if (!list) return want[0] != null ? String(want[0]) : '';
  const norm = v => String(v).toLowerCase().replace(/[^a-z0-9]/g, '');
  for (const w of want) { const hit = list.find(v => norm(v) === norm(w)); if (hit) return hit; }
  // Amazon's real lists: "Home & Kitchen > … > Tablecloths (tablecloths)" — the value in brackets is the code
  for (const w of want) { const hit = list.find(v => { const m = String(v).match(/\(([^()]+)\)\s*$/); return m && norm(m[1]) === norm(w); }); if (hit) return hit; }
  // a word Amazon spells another way (our Rectangle is its Rectangular)
  for (const w of want) for (const a of FF_SAME[norm(w)] || []) { const hit = list.find(v => norm(v) === a); if (hit) return hit; }      // in our order
  return want[0] != null ? String(want[0]) : '';
};
const FF_SAME = { rectangle: ['rectangular', 'oblong'], rectangular: ['rectangle', 'oblong'], oblong: ['rectangular', 'rectangle'] };
// The brand as the template lists it: our "CPC" is "CPC COTTON PRINT CLUB", "Whimsical Corner" is "THE WHIMSICAL CORNER" — every word of ours,
// in order, in one of its values. None: our own name (Check rows then says the template is another account's).
function ffBrandPick(col, brand) {
  const v = ffPick(col, [brand]);
  if (!col || !col.valid || col.valid.includes(v)) return v;
  const words = String(brand || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  if (!words.length) return v;
  const hits = col.valid.filter(x => { const w = String(x).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean); let at = -1; return words.every(k => { const i = w.indexOf(k, at + 1); if (i < 0) return false; at = i; return true; }); });
  return hits.length === 1 ? hits[0] : v;
}
// The variation theme by what varies: colours and sizes → SizeColor; colours only → Color; sizes only → Size (the template's spelling).
// Amazon's real list has ~45 themes (COLOR/ITEM_LENGTH/SIZE, COLOR/SIZE/SET_NAME …): only the exact pair counts, the family's own theme first.
function ffTheme(col) {
  const s = ffS();
  let nc = ffColours(s.colours).length, nz = ffSizes(s.sizes).length;
  // (11 Dec 2026) Colour + size blocks: what the rows really vary in (2 colours in one size = Color; 1 colour in 3 sizes = Size)
  if (typeof bkOn === 'function' && bkOn()) { const kids = ffRows().filter(r => !r.parent && !r.imp); nc = new Set(kids.map(r => bkCKey(r.colour)).filter(Boolean)).size; nz = new Set(kids.map(r => bkZKey(ffRowZt(r), r.setN)).filter(Boolean)).size; }
  const list = (col && col.valid) || [];
  const parts = v => String(v).toLowerCase().split(/[^a-z]+|(?<=size)(?=colou?r)|(?<=colou?r)(?=size)/).filter(Boolean).map(p => p.replace(/^colou?r(_?name)?$/, 'color').replace(/^size(_?name)?$/, 'size'));
  const exact = want => list.find(v => { const p = parts(v); return p.length === want.length && want.every(w => p.includes(w)); });
  // the family's own theme — only for a family that exists (a new family's CL.theme is a guess: what varies decides)
  const own = CL.theme && list.length && CL.mode !== 'new' && !CL.newFamily ? list.find(v => v.toLowerCase().replace(/[^a-z]/g, '') === String(CL.theme).toLowerCase().replace(/[^a-z]/g, '')) : '';
  const both = exact(['size', 'color']) || list.find(v => /size.*colou?r|colou?r.*size/i.test(v) && !/[^a-z\-_/ ]/i.test(v)) || list.find(v => /size.*colou?r|colou?r.*size/i.test(v));
  const colOnly = exact(['color']), sizeOnly = exact(['size']);
  // (11 Dec 2026, 3rd) the existing parent the rows go under: its variation type
  const live = typeof fpLive === 'function' ? fpLive() : null, lp = live && live.theme ? parts(live.theme) : [];
  if (lp.length) { const hit = list.length ? exact(lp) || list.find(v => v.toLowerCase().replace(/[^a-z]/g, '') === String(live.theme).toLowerCase().replace(/[^a-z]/g, '')) : live.theme; if (hit) return hit; }
  if (own) return own;                                  // a new colour / size in our family: the family's theme (the parent's) stays
  if (nc > 1 && nz > 1) return both || 'SizeColor';
  if (nc > 1) return colOnly || both || 'Color';
  if (nz > 1) return sizeOnly || both || 'Size';
  return both || CL.theme || 'SizeColor';
}
// SizeColor → "Size & colour" (the words on screen; the file keeps the template's own value)
const ffThemeWord = v => (typeof cwTheme === 'function' ? cwTheme(v) : v);
// The form's other attributes with one plain value (country_of_origin, care_instructions…), by attribute name.
function ffAttrPlain() {
  const out = {};
  let a = {};
  try { a = typeof clAttributes === 'function' ? clAttributes() : {}; } catch (e) { a = {}; }
  Object.keys(a).forEach(k => { const v = (a[k] || [])[0]; if (v && v.value != null && typeof v.value !== 'object') out[k] = String(v.value); });
  Object.defineProperty(out, '_a', { value: a, enumerable: false });          // (12 Dec 2026, 3rd) every field of them: template-words.js tpwOwn
  return out;
}
/** One output row's cells, aligned to the template's columns: [text…]. tpl: the parsed template. */
function ffCells(row, tpl, plain, parentSku) {
  const s = ffS(), c = row.parent ? null : ffContent(row);
  const pc = row.parent ? ffContent(row) : null;
  const t = c || pc;
  const brand = CL.brandName || (() => { try { return typeof lrBrandName === 'function' ? lrBrandName({ brand: CL.brand }, (typeof LR !== 'undefined' && LR) || LR_DEFAULT) : ''; } catch (e) { return ''; } })();
  // an imported row (stock-import.js): its own parent (Amazon's, by its Parent ASIN), what Amazon has now, Partial or Full Update
  const pSku = row.imp && typeof sfParentSku === 'function' ? sfParentSku(row) : parentSku;
  const now = row.imp && typeof sfNow === 'function' ? sfNow(row) : null;
  const out = [];
  tpl.cols.forEach(col => {
    const cc = ffConcept(col.name);
    const own = (row.over && row.over.cells && row.over.cells[col.name]);
    let v = '';
    if (own != null && own !== '') v = own;
    else if (s.fills[col.name] != null && s.fills[col.name] !== '' && cc.k !== 'sku' && (!row.parent || ffParentFills(tpl, col, cc))) v = s.fills[col.name];
    else if (!row.parent && s.bySize && s.bySize[col.name] && s.bySize[col.name][ffRowZt(row).toLowerCase()]) v = s.bySize[col.name][ffRowZt(row).toLowerCase()];
    // (11 Dec 2026, 3rd) Existing listing under an existing parent: the value most of the family's children of this size have (family-parent.js)
    else if (!row.parent && typeof fpCell === 'function' && fpCell(col, row) != null) v = fpCell(col, row);
    else if (!row.parent && ffBySize(col) && ffSizeMemOf(col.name, row.size)) v = ffSizeMemOf(col.name, row.size);   // (2 Dec 2026) remembered for this size and product type   // one value per size (package, weight)   // typed for the whole file wins (a parent: where Amazon asks it)
    else if (cc.k === 'sku') v = row.sku;
    else if (cc.k === 'pt') v = ffPick(col, [tpl.pt, ffPt(), ffPt().toLowerCase()]);
    else if (cc.k === 'brand') v = ffBrandPick(col, brand);
    else if (cc.k === 'title') v = t.title;
    else if (cc.k === 'parentage') v = row.parent ? ffPick(col, ['Parent', 'parent']) : pSku ? ffPick(col, ['Child', 'child']) : '';
    else if (cc.k === 'parentSku') v = row.parent ? '' : pSku;
    else if (cc.k === 'relType') v = row.parent || !pSku ? '' : ffPick(col, ['Variation', 'variation']);
    else if (cc.k === 'theme') v = row.parent || pSku ? (row.imp && typeof sfThemeOf === 'function' && sfThemeOf(row) ? ffPick(col, [sfThemeOf(row)]) : ffTheme(col)) : '';
    // (5 Dec 2026) an assorted product: the template's own value for it (Assorted / Multicolor), never the typed word
    else if (cc.k === 'colour') v = typeof cqIsMix === 'function' && cqIsMix(row.colour) ? (col.valid ? ffPick(col, ['Assorted', 'Multicolor', 'Multicolour', 'Multi']) : 'Assorted') : row.colour;
    // (5 Dec 2026) a Size that takes only words (Large, One Size …): the word chosen for this size, never the measurement
    else if (cc.k === 'size') v = row.parent ? '' : ffSwCol(col) ? ffSwOf(row.size, col.valid) : !ffLine(row.size) && typeof cqRowSetN === 'function' && cqRowSetN(row) > 1 ? `${cqSetStyle().word || 'Set'} of ${cqRowSetN(row)}` : ffSizeText(row.size) + (typeof cqRowSetN === 'function' && cqRowSetN(row) > 1 && cqSetStyle().sizeForm ? ` (${cqSetStyle().word} of ${cqRowSetN(row)})` : '');
    else if (cc.k === 'shape') v = row.parent ? '' : ffPick(col, [row.shape]);
    else if (cc.k === 'material') v = row.parent ? '' : ffWordsPick(col, ffMaterial(plain, col));
    else if (cc.k === 'fabric') v = !ffTextile() || (row.parent && !ffParentFills(tpl, col, cc)) ? '' : ffMaterial(plain, col);
    else if (cc.k === 'channel') v = row.parent ? '' : ffChannelVal(col);
    else if (cc.k === 'price') v = row.parent ? '' : row.price;
    else if (cc.k === 'qty') v = row.parent || ffFulfil() === 'FBA' ? '' : row.qty;                  // FBA: Amazon counts the stock
    else if (cc.k === 'upc') v = row.parent || s.exempt ? '' : row.upc;
    // no UPC (GTIN-exempt): the newer templates say so in the id type ("GTIN Exempt"); the older ones leave both empty
    else if (cc.k === 'upcType') v = row.parent ? '' : s.exempt ? (col.valid ? col.valid.find(x => /exempt/i.test(x)) || '' : '') : !row.upc ? '' : ffPick(col, [String(row.upc).replace(/\D/g, '').length === 13 ? 'EAN' : 'UPC']);
    else if (cc.k === 'bullet') v = row.parent && !ffParentFills(tpl, col, cc) ? '' : (t.bullets[cc.n - 1] || '');   // a parent: the family's text where Amazon asks it
    else if (cc.k === 'desc') v = row.parent && !ffParentFills(tpl, col, cc) ? '' : t.desc;
    else if (cc.k === 'kw') v = row.parent ? '' : t.kw;
    else if (cc.k === 'hl') v = row.parent ? '' : t.hl;
    // (5 Dec 2026) none chosen / copied: the category profile's (our listings' most used browse node, or the one the team confirmed)
    else if (cc.k === 'itk') { const ik = ffPick(col, [(CL.fields || {}).item_type_keyword || plain.item_type_keyword || '']); v = (ik && (!col.valid || col.valid.includes(ik)) ? ik : '') || (typeof cpfFill === 'function' ? cpfFill(col) : ''); }
    else if (cc.k === 'img') v = '';                                   // pictures: never invented (stock-import.js writes Amazon's own back)
    // a new listing is a full create / update: "Update" (older templates), "Create or Replace (Full Update)" (newer ones) — the template's own words
    else if (cc.k === 'action') v = col.valid ? (col.valid.find(x => /^(update|full[_ ]?update)$/i.test(x)) || col.valid.find(x => /full update|create or replace/i.test(x)) || ffPick(col, ['Update', 'full_update', 'update'])) : '';
    else if (cc.k === 'condition') v = row.parent ? '' : ffPick(col, ['New', 'new_new']);
    // (2 Dec 2026, the team) every product's child: Model Number = Part Number = its SKU; Business Price (B2B, US) = Your Price less the
    // Business discount — each changeable (a row's own / Fill for all win above)
    else if (!row.parent && ffModelPart(col)) v = row.sku || '';
    else if (ffB2bCol(col)) v = row.parent ? '' : ffB2bOf(row);
    // the template's other columns: a value typed for the file (fill all / a cell), else the family's — its first column only (#1), in the
    // template's own spelling (Dangerous Goods "not_applicable" → "Not Applicable")
    // the template's other columns, in this order: typed for the file → our basics (batteries / Dangerous goods, step 2) → our SKU's own
    // value on Amazon when the template's list has it → our default → nothing (step 3 says "fill this"). A parent: its Required ones only.
    else if (!row.parent || ffParentFills(tpl, col, cc)) v = ffOtherVal(col, cc, plain);
    if (row.imp && !(own != null && own !== '')) v = ffImpCell(row, cc, col, v, now, pSku, t);
    out.push(v == null ? '' : String(v));
  });
  // (5 Dec 2026, print method) a value naming another method (copied from the SKU, a default) → the list's value for this row's, else empty
  if (typeof pmCellsFix === 'function' && !(row.imp && typeof sfPartial === 'function' && sfPartial(row))) pmCellsFix(row, tpl, out);
  // (5 Dec 2026) a set: its own count in Number of Items / Unit Count / Package Quantity; an assorted one: Color Map "Multicolor"
  if (!row.parent && typeof cqRowSetN === 'function') {
    const sn = cqRowSetN(row), mix = typeof cqIsMix === 'function' && cqIsMix(row.colour);
    tpl.cols.forEach((c, j) => {
      if (ffConcept(c.name).other || ffTypedHere(row, c.name)) return;
      const bare = ffBare(c.name).toLowerCase();
      if (sn > 1 && /^(?:number_of_items|unit_count|item_package_quantity)#1\.value$/.test(bare)) out[j] = String(sn);
      if (mix && /^color_map#1\.value$/.test(bare) && !String(out[j] || '').trim()) out[j] = ffPick(c, ['Multicolor', 'Multicolour', 'Multi', 'Assorted']);
    });
  }
  // (5 Dec 2026) a Size of words only: the typed measurement goes into the dimension columns and Size Display Name instead
  if (!row.parent && row.size && ffSwList(tpl) && !(row.imp && typeof sfPartial === 'function' && sfPartial(row))) ffSwFill(row, tpl, out);
  // (2 Dec 2026) an item weight typed for this size: its unit too (Pounds) — only where the weight is there (an empty unit would be red)
  if (!row.parent) tpl.cols.forEach((c, j) => {
    if (ffBare(c.name).toLowerCase() !== 'item_weight#1.unit' || String(out[j] || '').trim()) return;
    const vj = tpl.cols.findIndex(x => ffBare(x.name).toLowerCase() === 'item_weight#1.value');
    if (vj >= 0 && String(out[vj] || '').trim()) out[j] = ffPick(c, ['Pounds', 'pounds']);
  });
  // (2 Dec 2026, the team) PACKAGE WEIGHT = ITEM WEIGHT (the same number and unit) unless a package weight was typed in this draft; no item
  // weight → the package weight stays empty (asked). Never on a Partial update of a listing Amazon has.
  if (!row.parent && !(row.imp && typeof sfPartial === 'function' && sfPartial(row))) {
    const at = re => tpl.cols.findIndex(x => re.test(ffBare(x.name).toLowerCase()) && !ffConcept(x.name).other);
    const iv = at(/^item_weight#1\.value$/), iu = at(/^item_weight#1\.unit$/), pv = at(/^item_package_weight#1\.value$/), pu = at(/^item_package_weight#1\.unit$/);
    if (pv >= 0 && iv >= 0 && !ffTypedHere(row, tpl.cols[pv].name) && !ffFamHere(row, tpl.cols[pv]) && !(typeof fpAsk === 'function' && fpAsk(row, tpl.cols[pv]))) {
      out[pv] = String(out[iv] || '').trim();
      if (out[pv] && pu >= 0 && iu >= 0 && String(out[iu] || '').trim() && !ffTypedHere(row, tpl.cols[pu].name)) out[pu] = ffPick(tpl.cols[pu], [out[iu]]);
    }
  }
  // the template's red cells (its conditional formatting): what Sellora can fill by itself, it does — model number / part number = the SKU,
  // model name, manufacturer, counts, the list price, the measurements from the size (ffSmartOf); filling one can make another red, so twice.
  // Never on a Partial update of a listing Amazon has (an empty cell keeps Amazon's value).
  if (tpl.cf && !(row.imp && typeof sfPartial === 'function' && sfPartial(row))) {
    const vals = {};
    // our textiles' own facts go in on every child even where Excel does not mark them (Unit Count, Item Length …), each changeable
    if (!row.parent) tpl.cols.forEach((c, j) => {
      if (String(out[j] || '').trim() || !ffSmartAll(c) || (typeof fpAsk === 'function' && fpAsk(row, c))) return;
      const fl = ffS().fills[c.name];
      out[j] = (fl != null && fl !== '' ? fl : '') || ffSmartOf(c, row, t) || '';
    });
    tpl.cols.forEach((c, j) => { vals[c.i] = out[j]; });
    for (let pass = 0; pass < 2; pass++) {
      let more = false;
      ffRedUs(tpl, vals).us.forEach(r => {
        const j = tpl.cols.findIndex(c => c.i === r.i);
        if (j < 0 || String(out[j] || '').trim() || (typeof fpAsk === 'function' && fpAsk(row, tpl.cols[j]))) return;
        const fl = ffS().fills[tpl.cols[j].name];                       // a parent: what was typed for all rows, where Excel marks it red
        const v = (fl != null && fl !== '' ? fl : '') || ffSmartOf(tpl.cols[j], row, t);
        if (v) { out[j] = v; vals[r.i] = v; more = true; }
      });
      if (!more) break;
    }
  }
  // (14 Dec 2026) MY HAND EDITS ALWAYS WIN: a value typed or chosen for this row is written exactly as typed, whatever filled the cell above
  // (the print method, a set's count, the size words, the weights, the template's red cells). A Partial update of a listing Amazon has keeps
  // its own rule (ffImpCell: the row's own cells and what is typed for the file, never over Amazon's values for the rest)
  if (!(row.imp && typeof sfPartial === 'function' && sfPartial(row))) tpl.cols.forEach((col, j) => { const h = ffTypedVal(row, tpl, col); if (h !== '') out[j] = h; });
  return out;
}
/** An imported row's cell (stock-import.js). A row Amazon has (an ASIN): PARTIAL UPDATE — only what we mean to change is written, an empty
 *  cell leaves Amazon's value as it is: the SKU, product type, Listing Action, the ASIN as its product id, the text the person chose to replace
 *  (or Amazon has none of), attributes Amazon has no value for (the listing cache), a price / quantity typed, the parent link when Amazon has
 *  another. FULL UPDATE (picked on purpose, warned): everything — Amazon's own text and pictures written back where ours is not chosen, so
 *  nothing is wiped by an empty cell. A row with no ASIN: a new listing as any other. */
function ffImpCell(row, cc, col, v, now, pSku, t) {
  const part = typeof sfPartial === 'function' && sfPartial(row), known = !!(now && now.known), va = (now && now.va) || {};
  const keep = f => typeof sfWrite === 'function' && !sfWrite(row, f);
  if (cc.k === 'action') return col.valid ? (part ? col.valid.find(x => /partial/i.test(x)) || ffPick(col, ['PartialUpdate', 'partial_update']) : v) : part ? 'PartialUpdate' : v;
  if (cc.k === 'upcType') return row.asin ? ffPick(col, ['ASIN']) : v;
  if (cc.k === 'upc') return row.asin || v;
  if (cc.k === 'title') return keep('title') ? (part ? '' : now.title) : t.title;
  if (cc.k === 'bullet') return keep('bullets') ? (part ? '' : now.bullets[cc.n - 1] || '') : v;
  if (cc.k === 'desc' || cc.k === 'kw' || cc.k === 'hl') return keep(cc.k) ? (part ? '' : now[cc.k]) : v;
  if (cc.k === 'img') return part || !now ? '' : now.imgs[cc.n] || '';
  if (!part || !row.asin) return v;
  // partial: an attribute only when Amazon has none (known from the cache); with nothing cached, our values are written
  if (cc.k === 'colour') return known && va.color ? '' : v;
  if (cc.k === 'size') return known && va.size ? '' : v;
  if (cc.k === 'shape') return known && va.item_shape ? '' : v;
  if (cc.k === 'material' || cc.k === 'fabric') return known && (va.material || va.fabric_type) ? '' : v;
  if (/^(parentage|parentSku|relType|theme)$/.test(cc.k)) return known && now.psku && now.psku === pSku ? '' : v;
  if (/^(sku|pt|price|qty)$/.test(cc.k)) return v;
  // the rest (brand, item type, condition, the template's other columns): only what the person typed for the file (fill all / a cell)
  const s = ffS();
  return s.fills[col.name] != null && s.fills[col.name] !== '' ? s.fills[col.name] : known ? '' : v;
}
/* ----- our defaults (company standards) and what Amazon asks of each row ----- */
// Our textiles: no batteries, Dangerous Goods "Not Applicable", woven, handmade, hand printed, the GPSR safety attestation; every product made in
// India. Written only in a column the template has, only as a value EXACTLY in its list (Valid Values / dropdowns), only in its first column (#1);
// a value typed for the file wins; shown in step 3 ("Our defaults") to change. A Partial Update of a listing Amazon has never gets them.
const FF_DEF = [
  { re: /^batteries_required$/, want: () => ['No'], tex: true },
  { re: /^batteries_included$/, want: () => ['No'], tex: true },
  { re: /^supplier_declared_dg_hz_regulation$/, want: () => ['Not Applicable'], tex: true },
  { re: /^compliance_weave_type$/, want: () => ['Woven'], tex: true },
  { re: /^compliance_is_handmade$/, want: () => (typeof pmHandWant === 'function' ? pmHandWant() : ['Yes']), tex: true },
  { re: /^compliance_printing_method$/, want: () => ffPrintWant(), tex: true },
  { re: /^gpsr_safety_attestation$/, want: () => ['Yes'], tex: true },
  { re: /^country_of_origin$/, want: () => ['India'], tex: false },
  // the units of our measurements (never the numbers — those are facts the person types): inches, pounds
  { full: /^item_package_dimensions#1\.(length|width|height)\.unit$/, want: () => ['Inches'], tex: false },
  { full: /^item_package_weight#1\.unit$/, want: () => ['Pounds'], tex: false },
  { full: /^item_length_width#1\.(length|width)\.unit$|^item_(length|width)#1\.unit$/, want: () => ['Inches'], tex: true },
  // (2 Dec 2026, the team) Minimum Seller Allowed Price (Sell on Amazon, US) = 1.00 on every child — a number, no list needed
  { full: /^purchasable_offer#1\.minimum_seller_allowed_price#1\.schedule#1\.value_with_tax$|^minimum_seller_allowed_price$/, want: () => [FF_MIN_PRICE], tex: false, us: true, num: true },
];
const FF_MIN_PRICE = '1.00';
// Our block printing is printed by hand: Amazon's closest value is "Other Hand Printed" (its only hand-printed one is Batik, another technique)
function ffPrintWant() {
  if (typeof pmPrintWant === 'function') return pmPrintWant();         // (5 Dec 2026) by how it is made (print-method.js); not answered: none
  const t = [typeof cwWb === 'function' && CL.wb ? cwWb().print : '', CL.title].join(' ');
  if (/batik/i.test(t)) return ['Hand Printed - Batik'];
  return ['Other Hand Printed'];
}
/* (2 Dec 2026, the team) MANY-VALUE DEFAULTS — Special Features and Occasion (#1…#5), our textiles' children; values ONLY from the template's
 * own list (Valid Values), each column changeable in Fill for all rows. Special Features: Hand Block Printed, Handmade — a value the list does
 * not have: its closest allowed value (same letters / 1–2 letters off), shown; none close: left out, shown; then what is also true of our cotton
 * textiles when the list has it exactly. Occasion: the occasion our own text names (if any), then 3 of Party, Birthday, Dinner Party, Holiday,
 * Wedding that the list has. */
const FF_FEAT_WANT = ['Hand Block Printed', 'Handmade'];
const FF_FEAT_MORE = ['Absorbent', 'Lightweight'];
const FF_OCC_WANT = ['Party', 'Birthday', 'Dinner Party', 'Holiday', 'Wedding'];
const FF_OCC_N = 3;
const FF_MULTI = [{ k: 'feat', re: /^special_features?\d*$/, label: 'Special Features' }, { k: 'occ', re: /^occasion(_type)?\d*$/, label: 'Occasion' }];
/** A many-value column of ours: { rule, n (its value number) } or null (US only, its value column only). */
function ffMultiIx(col) {
  const cc = ffConcept(col.name);
  if (cc.other || cc.k) return null;
  const bare = ffBare(col.name).toLowerCase(), base = bare.split(/[#.]/)[0];
  const rule = FF_MULTI.find(m => m.re.test(base));
  if (!rule || (/[#.]/.test(bare) && !/^[a-z_0-9]+#\d+\.value$/.test(bare))) return null;
  return { rule, n: Number((bare.match(/^[a-z_0-9]+#(\d+)/) || [])[1]) || Number((base.match(/(\d+)$/) || [])[1]) || 1 };
}
const FF_MULTI_MEMO = new Map();
/** The values of a many-value attribute, in order → { vals, notes (what is not in Amazon's list, said on screen and in Check rows) } */
function ffMultiVals(rule, col) {
  const list = col.valid || null;
  const text = rule.k === 'occ' ? [CL.title, (CL.bullets || []).join(' '), CL.desc, CL.kw].join('\u0001') : '';
  const key = rule.k + '\u0002' + (list ? list.join('\u0003') : '-') + '\u0002' + text + '\u0002' + (typeof pmKey === 'function' ? pmKey() + (CL.wb && CL.wb.methodOther || '') : '');
  if (FF_MULTI_MEMO.has(key)) return FF_MULTI_MEMO.get(key);
  const exact = w => (list ? list.find(v => String(v).toLowerCase() === String(w).toLowerCase()) || '' : w);
  const vals = [], notes = [];
  const add = v => { if (v && !vals.includes(v)) vals.push(v); };
  if (rule.k === 'feat') {
    // (5 Dec 2026, print method) hand block: Hand Block Printed, Handmade (the closest allowed); any other method: only its exact values
    const FW = typeof pmFeatWant === 'function' ? pmFeatWant() : { want: FF_FEAT_WANT, near: true };
    FW.want.forEach(w => {
      const e = exact(w);
      if (e) return add(e);
      if (!FW.near) return;
      const near = ffClosest(list, w);
      if (near) { add(near); notes.push(`“${w}” is not in Amazon's list — the closest allowed, “${near}”, is used`); }
      else notes.push(`“${w}” is not in Amazon's list — left out (no allowed value is close)`);
    });
    if (list) FF_FEAT_MORE.forEach(w => add(exact(w)));
  } else {
    add(list ? ffSuggestOf(col) : '');                           // the occasion our own text names
    FF_OCC_WANT.map(exact).filter(v => v && !vals.includes(v)).slice(0, FF_OCC_N).forEach(add);
  }
  const out = { vals, notes };
  FF_MULTI_MEMO.set(key, out);
  if (FF_MULTI_MEMO.size > 200) FF_MULTI_MEMO.delete(FF_MULTI_MEMO.keys().next().value);
  return out;
}
/** Our default for one many-value column: { v, n, rule, notes } — null when it is not one (or not one of our textiles). */
function ffMultiOf(col) {
  const m = ffMultiIx(col);
  if (!m || !ffTextile()) return null;
  const r = ffMultiVals(m.rule, col);
  return { v: r.vals[m.n - 1] || '', n: m.n, rule: m.rule, notes: r.notes };
}
/** The template's notes about our many-value defaults, once per attribute: ["Special Features: …"] */
function ffMultiNotes(tpl) {
  if (!tpl || !ffTextile()) return [];
  const seen = new Set(), out = [];
  tpl.cols.forEach(c => { const m = ffMultiOf(c); if (!m || seen.has(m.rule.k)) return; seen.add(m.rule.k); m.notes.forEach(x => out.push(`${m.rule.label}: ${x}`)); });
  return out;
}
// Care Instructions: the team fills it by hand — never filled by Sellora (not from the copied SKU, no default), never red, never an error
const ffCareCol = col => { const cc = ffConcept(col.name), bare = ffBare(col.name).toLowerCase(); return !cc.other && /^care_instructions?\d*$/.test(bare.split(/[#.]/)[0]) && (!/[#.]/.test(bare) || /#\d+\.value$/.test(bare)); };
const ffHandCols = tpl => tpl._hand || (tpl._hand = new Set(tpl.cols.filter(ffCareCol).map(c => c.i)));
// Model Number / Part Number (US): the row's SKU
const ffModelPart = col => !ffConcept(col.name).other && /^(model_number|part_number)(#1\.value)?$/.test(ffBare(col.name).toLowerCase());
/* BUSINESS PRICE (Amazon Business, B2B, US) = Your Price × (1 − discount), 2 decimals; the discount: "Business discount %" in Fill for all rows */
const FF_B2B_PCT = 15;
const ffB2bCol = col => (/\[marketplace_id=ATVPDKIKX0DER\]/.test(col.name) && /\[audience=B2B\]/.test(col.name) && /^purchasable_offer#1\.our_price#1\.schedule#1\.value_with_tax$/.test(ffBare(col.name).toLowerCase()))
  || /^business_price$/.test(ffBare(col.name).toLowerCase());
function ffB2bPct() {
  const v = String(ffS().b2bPct == null ? '' : ffS().b2bPct).trim();
  const n = Number(v.replace('%', ''));
  return v !== '' && isFinite(n) && n >= 0 && n < 100 ? n : FF_B2B_PCT;
}
function ffB2bOf(row) {
  const p = Number(row && row.price);
  if (!(p > 0)) return '';
  return (Math.round((p * (100 - ffB2bPct()) / 100 + Number.EPSILON) * 100) / 100).toFixed(2);
}
// Typed in this draft for this row: its own cell, Fill for all rows, or its size's box
const ffTypedHere = (row, name) => { const s = ffS(), v = [(row.over && row.over.cells || {})[name], s.fills[name], ((s.bySize || {})[name] || {})[ffRowZt(row).toLowerCase()]]; return v.some(x => x != null && String(x).trim() !== ''); };
/** (14 Dec 2026) MY HAND EDITS ALWAYS WIN — the value the person typed or chose for this row's cell, exactly as typed ('' = none): its own
 *  cell, else Fill for all rows (never a SKU; a parent only where Amazon asks it), else its size's box. The same order as ffCells. */
function ffTypedVal(row, tpl, col) {
  const s = ffS(), name = col.name, own = row && row.over && row.over.cells ? row.over.cells[name] : null;
  if (own != null && own !== '') return String(own);
  const f = s.fills[name];
  if (f != null && f !== '') { const cc = ffConcept(name); if (cc.k !== 'sku' && (!row.parent || ffParentFills(tpl, col, cc))) return String(f); }
  const z = !row.parent && s.bySize && s.bySize[name] ? s.bySize[name][ffRowZt(row).toLowerCase()] : null;
  return z != null && z !== '' ? String(z) : '';
}
// (11 Dec 2026, 3rd) the family's own value for this row's cell (an existing parent's children of its size voted it: family-parent.js)
const ffFamHere = (row, col) => { if (typeof fpCell !== 'function') return false; const v = fpCell(col, row); return v != null && String(v).trim() !== ''; };
/** The parent SKU the rows' cells name: the parent row's, else (Existing listing) the existing parent they go under, else ''. */
const ffParentOf = rows => (rows && rows[0] && rows[0].parent ? rows[0].sku : (typeof fpLive === 'function' && fpLive() ? fpLive().sku : ''));
// The name a column shows in Fill for all rows: Special Features 1 … 5 apart (one control per value, never one for all five)
const ffFillLabel = c => { const m = ffMultiIx(c); return (c.label || c.name) + (m ? ' ' + m.n : ''); };
const ffBaseOf = name => ffBare(name).toLowerCase().split(/[#.]/)[0];
/** Our default for a template column: the value (exactly as its list writes it) or ''. */
function ffDefaultOf(col) {
  const multi = ffMultiOf(col);                                  // Special Features / Occasion: their Nth value (2 Dec 2026)
  if (multi) return multi.v;
  const cc = ffConcept(col.name);
  if ((cc.first || 1) > 1 || cc.k) return '';
  const bare = ffBare(col.name).toLowerCase();
  // a value column: "country_of_origin" (older templates) or "country_of_origin[…]#1.value" (newer ones)
  const rule = FF_DEF.find(d => (d.re ? d.re.test(ffBaseOf(col.name)) && (!/[#.]/.test(bare) || /#1\.value$/.test(bare)) : d.full.test(bare)));
  if (!rule || (rule.tex && !ffTextile())) return '';
  if (rule.us && cc.other) return '';                             // the US offer only (never BR / MX, never the B2B offer)
  if (rule.num) return rule.want()[0];                           // a number: its list (if any) holds only commands
  const want = rule.want();
  if (!col.valid) return want[0] || '';
  for (const w of want) { const hit = col.valid.find(v => v.toLowerCase() === String(w).toLowerCase()); if (hit) return hit; }
  return '';                                                     // not in its list: never invented
}
const ffDefaultCols = tpl => (tpl ? tpl.cols.filter(c => ffDefaultOf(c)) : []);
/* (2 Dec 2026) Columns that read the same on screen (Amazon's TABLECLOTH: "Item Length Unit" is both item_length_width#1.length.unit and
 * item_length#1.unit) are shown ONCE: one control, and a value typed there goes to every column of that name. → [[col, …], …] in order. */
function ffSameLabel(cols, labelOf) {
  const g = new Map();
  cols.forEach(c => { const k = String(labelOf(c) || '').trim().toLowerCase(); g.set(k, (g.get(k) || []).concat([c])); });
  return [...g.values()];
}
// The attribute that carries the other columns of the same name.
const ffFillsAttr = grp => (grp.length > 1 ? ` data-ff-fills="${ffEsc(grp.map(c => c.name).join('|'))}"` : '');
/* ----- the template's own formulas, read per row ----- */
/** Evaluate one of the template's rule formulas (Excel) for a row. get(colIndex) → the row's cell; lists: CONDITION_LIST_n → values.
 *  Understands what Amazon's templates use: AND OR NOT IF COUNTIF LEN TRUE FALSE, Template!$XX1 cells, "text", numbers, = <> < > <= >=.
 *  Anything else throws (the caller then keeps Sellora's own rule for that column). Text compares without case, as Excel does. */
const FF_TOK = new Map();
function ffEval(src, get, lists, names, depth) {
  if ((depth || 0) > 12) throw new Error('too deep');
  const key = String(src || '');
  let t = FF_TOK.get(key);
  if (!t) { t = ffTokens(key); FF_TOK.set(key, t); if (FF_TOK.size > 20000) FF_TOK.clear(); }
  return ffRun(t, get, lists, names, depth || 0);
}
function ffTokens(src) {
  const t = [], re = /\s*(?:("(?:[^"]|"")*")|(\d+(?:\.\d+)?)|(<>|<=|>=|=|<|>)|([(),])|((?:'[^']+'|[A-Za-z_][A-Za-z0-9_]*)!\$?[A-Z]+\$?\d+)|([A-Za-z_][A-Za-z0-9_.]*))/y;
  let m, at = 0;
  const str = String(src || '').trim();
  while (at < str.length) {
    re.lastIndex = at; m = re.exec(str);
    if (!m || m.index !== at && !/^\s+$/.test(str.slice(at, m.index))) throw new Error('cannot read: ' + str.slice(at, at + 20));
    at = re.lastIndex;
    if (m[1]) t.push({ s: m[1].slice(1, -1).replace(/""/g, '"') }); else if (m[2]) t.push({ n: Number(m[2]) }); else if (m[3]) t.push({ op: m[3] });
    else if (m[4]) t.push({ p: m[4] }); else if (m[5]) t.push({ ref: ffColIx(m[5].split('!')[1].replace(/\$/g, '').replace(/\d+$/, '')) }); else if (m[6]) t.push({ id: m[6] });
    if (/^\s*$/.test(str.slice(at))) break;
  }
  return t;
}
function ffRun(t, get, lists, names, depth) {
  let k = 0;
  const peek = () => t[k], take = () => t[k++];
  const want = p => { const x = take(); if (!x || x.p !== p) throw new Error('expected ' + p); };
  const val = x => (x && typeof x === 'object' && 'list' in x ? x : x);
  const truthy = v => (typeof v === 'boolean' ? v : typeof v === 'number' ? v !== 0 : !!v);
  const eq = (a, b) => (typeof a === 'number' && typeof b === 'number' ? a === b : String(a).toLowerCase() === String(b).toLowerCase());
  function primary() {
    const x = take();
    if (!x) throw new Error('end');
    if ('s' in x) return x.s;
    if ('n' in x) return x.n;
    if ('ref' in x) { const v = get(x.ref); return v == null ? '' : String(v); }
    if (x.p === '(') { const v = cmp(); want(')'); return v; }
    if (x.id) {
      const id = x.id.toUpperCase();
      if (id === 'TRUE') return true;
      if (id === 'FALSE') return false;
      if (peek() && peek().p === '(') {
        take();
        const args = [];
        if (!(peek() && peek().p === ')')) { args.push(cmp()); while (peek() && peek().p === ',') { take(); args.push(cmp()); } }
        want(')');
        if (id === 'AND') return args.every(truthy);
        if (id === 'OR') return args.some(truthy);
        if (id === 'NOT') return !truthy(args[0]);
        if (id === 'IF') return truthy(args[0]) ? args[1] : args.length > 2 ? args[2] : false;
        if (id === 'LEN') return String(args[0] == null ? '' : args[0]).length;
        if (id === 'COUNTIF') { const l = args[0] && args[0].list; if (!l) throw new Error('COUNTIF without a list'); return l.filter(v => eq(v, args[1])).length; }
        throw new Error('function ' + id);
      }
      if (lists && lists[x.id]) return { list: lists[x.id] };
      if (names && names[x.id] != null) return ffEval(names[x.id], get, lists, names, depth + 1);    // a named formula: read in this row
      const cell = x.id.match(/^\$?([A-Z]{1,3})\$?\d+$/);                                                    // A7 / $B1: this row's column
      if (cell) { const v = get(ffColIx(cell[1])); return v == null ? '' : String(v); }
      throw new Error('name ' + x.id);
    }
    throw new Error('token');
  }
  function cmp() {
    const a = val(primary());
    const o = peek();
    if (o && o.op) {
      take();
      const b = val(primary());
      if (o.op === '=') return eq(a, b);
      if (o.op === '<>') return !eq(a, b);
      const na = Number(a), nb = Number(b);
      return o.op === '<' ? na < nb : o.op === '>' ? na > nb : o.op === '<=' ? na <= nb : na >= nb;
    }
    return a;
  }
  const out = cmp();
  if (k < t.length) throw new Error('left over');
  return truthy(out);
}
// The template's columns that only say where a row sits in its family (SKU, product type, action, parentage, parent SKU, theme)
const ffStructCols = tpl => tpl._struct || (tpl._struct = new Set(tpl.cols.filter(c => /^(sku|pt|action|parentage|parentSku|theme)$/.test(ffConcept(c.name).k)).map(c => c.i)));
/** EXCEL'S RED CELLS of one row: [{ i (the column), kind (req: required and empty · min / max: the value's length · '') }]. vals: the row's
 *  cells by template column. Each column's conditional-formatting rules in priority order: the first one that is true decides (they stop when
 *  true); red when its style has the red border. A rule that cannot be read counts as false. */
function ffRedCells(tpl, vals, only) {
  const out = [];
  if (!tpl || !tpl.cf) return out;
  const get = i => vals[i];
  for (const k of only ? [only] : Object.keys(tpl.cf)) {
    const c = Number(k), rules = tpl.cf[c] || [];
    let red = null;
    for (const r of rules) {
      let v = false;
      try { v = ffEval(r.f, get, tpl.clists, tpl.fnames); } catch (e) { v = false; }
      if (!v) continue;
      if (r.red) red = { i: c, kind: r.kind };
      if (r.stop) break;
    }
    if (red) out.push(red);
  }
  return out;
}
// A column of ANOTHER marketplace (Shipping Template (BR) / (MX) …): Excel may show it red, but we sell in the US only — never filled,
// never blocking, counted apart. Columns with no marketplace in their name (Quantity (US, BR, MX) …) are ours.
const ffOtherMkt = tpl => tpl._oth || (tpl._oth = new Set(tpl.cols.filter(c => /marketplace_id=(?!ATVPDKIKX0DER\])[A-Z0-9]+\]/.test(c.name)).map(c => c.i)));
/** Excel's red cells of a row, split: { us: [as ffRedCells], other: N (another marketplace's columns) } */
// (2 Dec 2026) Care Instructions (filled by hand) is never counted red
function ffRedUs(tpl, vals) { const all = ffRedCells(tpl, vals).filter(x => !ffHandCols(tpl).has(x.i)), oth = ffOtherMkt(tpl); return { us: all.filter(x => !oth.has(x.i)), other: all.filter(x => oth.has(x.i)).length }; }
// Would this cell be red if it were empty? (what the template asks of the row)
function ffAskRed(tpl, i, vals) { const keep = vals[i]; vals[i] = ''; const r = ffRedCells(tpl, vals, String(i)).length > 0; vals[i] = keep; return r; }
/** The template's rule for a column in this row → { na (it does not apply), triggered (its rule looks at another field of this row and
 *  that field is filled: batteries, Dangerous Goods, lithium type, fulfilment, product id type, a Prop 65 / FCC group …) } or null (no rule,
 *  or one Sellora cannot read — its own list decides). */
function ffRuleOf(tpl, col, x) {
  const r = tpl && tpl.rules && tpl.rules[col.i];
  if (!r || !x || !x.vals) return null;
  const get = i => x.vals[i];
  const struct = ffStructCols(tpl);
  const refs = [...new Set(((String(r.na || '') + ' ' + String(r.nreq || '')).match(/!\$?[A-Z]+\$?\d+/g) || []).map(m => ffColIx(m.slice(1).replace(/\$/g, '').replace(/\d+$/, ''))))];
  try {
    const na = !!((r.na && ffEval(r.na, get, tpl.clists)) || (r.nreq && ffEval(r.nreq, get, tpl.clists)));
    return { na, triggered: refs.some(i => !struct.has(i) && String(get(i) == null ? '' : get(i)).trim() !== '') };
  } catch (e) { return null; }
}
/** Is a template column asked of this row? 'req' (Required), 'cond' (Conditionally Required and its condition holds for this row) or ''.
 *  x: { pSku, textile, exempt }. Conditions Sellora knows: the family link (parent SKU / theme / parentage), the product id (no exemption,
 *  no ASIN), colour / size (our textiles, or the row has one), shape and material (our textiles), the condition (an offer: a price), no
 *  batteries and the weave (our textiles). Any other "Conditionally Required" column (lithium cells, pesticides, FCC …) is not asked of us. */
function ffNeed(row, col, cc, x) {
  if (!(x && x.tpl && x.tpl.cf) && (ffBare(col.name).match(/#(\d+)/g) || []).some(m => Number(m.slice(1)) > 1)) return '';      // the first value only (#1), at every level
  if (cc.other && !(x && x.tpl && x.tpl.cf)) return '';                                                                          // Brazil / Mexico / Amazon Business: never ours
  if (ffCareCol(col)) return '';                                                                                                  // Care Instructions: by hand, never asked (2 Dec 2026)
  if (row.imp && typeof sfPartial === 'function' && sfPartial(row)) return col.req === 'required' && /^(sku|pt|action)$/.test(cc.k) ? 'req' : '';
  // the template's own rule first (it knows when its column applies: parentage, product id, batteries, Dangerous Goods, lithium …)
  // the template's own red cells (its conditional formatting) decide when it has them: asked = red when empty — every column, the parent too
  if (x && x.tpl && x.tpl.cf && x.vals) {
    if (!x.tpl.cf[col.i] || ffOtherMkt(x.tpl).has(col.i)) return '';
    return ffAskRed(x.tpl, col.i, x.vals) ? (col.req === 'required' ? 'req' : 'cond') : '';
  }
  // Required: unless the template's rule says it does not apply to this row (a parent has no product id …).
  // Conditionally Required: when its rule is TRIGGERED by a value of this row (batteries included = Yes → the battery's details; Dangerous
  // Goods = GHS → GHS class + Safety Data Sheet; FBA → package dimensions …). A rule about the family only (Parent / Child) marks Manufacturer,
  // Model, Part Number … on every child — Sellora's own list below decides those, and Amazon's check (VALIDATION_PREVIEW) has the last word.
  if ((col.req === 'required' || col.req === 'conditional') && x && x.tpl) {
    const r = ffRuleOf(x.tpl, col, x);
    if (r && r.na) return '';
    if (r && col.req === 'required') return 'req';
    if (r && r.triggered) return 'cond';
  }
  if (col.req === 'required') return row.parent && !FF_CORE_PARENT.includes(cc.k) ? '' : 'req';
  if (col.req !== 'conditional') return '';
  const fam = row.parent || !!x.pSku;
  if (cc.k === 'parentSku' || cc.k === 'relType') return !row.parent && x.pSku ? 'cond' : '';
  if (cc.k === 'parentage' || cc.k === 'theme') return fam ? 'cond' : '';
  if (row.parent) return '';
  if (cc.k === 'upc') return !x.exempt && !row.asin ? 'cond' : '';
  if (cc.k === 'colour') return x.textile || row.colour ? 'cond' : '';
  if (cc.k === 'size') return x.textile || row.size ? 'cond' : '';
  if (cc.k === 'shape' || cc.k === 'material') return x.textile ? 'cond' : '';
  if (cc.k === 'condition') return Number(row.price) > 0 || row.amzPrice ? 'cond' : '';
  if (cc.k === 'channel') return 'cond';                                                     // FBA or FBM: every new listing says
  if (cc.k === 'qty') return ffFulfil() === 'FBM' ? 'cond' : '';
  if (!cc.k && x.textile && /^(batteries_required|batteries_included|compliance_weave_type)$/.test(ffBaseOf(col.name))) return 'cond';
  return '';
}
/** One row's "Required 10/10 · Conditionally required 7/7": { req: [filled, asked, [labels missing]], cond: [...], partial }. */
function ffNeedCount(row, tpl, cells, x) {
  const out = { req: [0, 0, []], cond: [0, 0, []], partial: !!(row.imp && typeof sfPartial === 'function' && sfPartial(row)) };
  tpl.cols.forEach((col, j) => {
    const cc = ffConcept(col.name), n = ffNeed(row, col, cc, x);
    if (!n) return;
    const t = out[n];
    t[1]++;
    if (String(cells[j] || '').trim() || (cc.k === 'upc' && n === 'cond')) t[0]++;             // a product id asked "if no exemption" is said with its type
    else t[2].push(col.label || col.name);
  });
  return out;
}
const ffNeedX = (row, parentSku, tpl, cells) => ({ pSku: row.imp && typeof sfParentSku === 'function' ? sfParentSku(row) : row.parent ? '' : parentSku, textile: ffTextile(), exempt: !!ffS().exempt,
  tpl: tpl || null, vals: tpl && cells ? tpl.cols.reduce((a, c, j) => { a[c.i] = cells[j]; return a; }, {}) : null });
// The row's count, in a table cell or in words
function ffNeedOf(row, rows) {
  const tpl = FF.tpl[ffPt()];
  if (!tpl) return null;
  const parentSku = ffParentOf(rows);
  const cells = ffCells(row, tpl, ffAttrPlain(), parentSku);
  return ffNeedCount(row, tpl, cells, ffNeedX(row, parentSku, tpl, cells));
}
const ffNeedDone = n => n.req[0] === n.req[1] && n.cond[0] === n.cond[1];
const ffNeedWords = n => (n.partial ? 'Partial update — only the filled columns change; Amazon keeps the rest'
  : `Required ${n.req[0]}/${n.req[1]} · Conditionally required ${n.cond[0]}/${n.cond[1]}${ffNeedDone(n) ? ' ✓' : ''}`);
// A parent row gets a value only where Amazon asks it of a parent: the template's own rules (a Required column), else its core columns
const ffParentFills = (tpl, col, cc) => col.req === 'required' && (tpl && tpl.rules ? true : FF_CORE_PARENT.includes(cc.k));
/* ----- SMART DEFAULTS for the template's red cells (shown in "Fill for all rows", each changeable) ----- */
const FF_MAKER = { CPC: 'Cotton Print Club', Ridhi: 'Ridhi', 'Whimsical Corner': 'The Whimsical Corner' };
// (12 Dec 2026) from the listing's brand (category-profile.js cpfBrand): CPC → Cotton Print Club, Ridhi → Ridhi — never empty
const ffMaker = () => { const b = typeof cpfBrand === 'function' ? cpfBrand() : CL.brandName; return FF_MAKER[b] || b || (CL.brand === 'CPC' ? 'Cotton Print Club' : ''); };
const ffProductWord = () => (typeof cwWb === 'function' && CL.wb && cwWb().product) || (typeof cnProductOf === 'function' ? cnProductOf(ffPt()) : '') || '';
const ffPatternWord = () => (typeof cnName === 'function' ? cnName((CL.wb && CL.wb.design) || '') : String((CL.wb && CL.wb.design) || ''));
/** A value Sellora can give a red cell by itself — never a fact it does not have (no weight, no shipping template, no theme guessed). */
function ffSmartOf(col, row, t) {
  const bare = ffBare(col.name).toLowerCase();
  const n = s => String(s).replace(/\.0+$/, '');
  if (/^model_number#1\.value$/.test(bare) || /^part_number#1\.value$/.test(bare)) return row.sku || '';
  if (/^model_name#1\.value$/.test(bare)) return [row.parent ? '' : row.colour, ffPatternWord(), ffProductWord()].filter(Boolean).join(' ');
  if (/^manufacturer#1\.value$/.test(bare)) return ffMaker();
  if (/^number_of_items#1\.value$/.test(bare) || /^unit_count#1\.value$/.test(bare) || /^package_contains_sku#1\.quantity$/.test(bare)) return '1';
  if (/^unit_count#1\.type\.value$/.test(bare)) return ffPick(col, ['Count']);
  if (/^package_contains_sku#1\.sku$/.test(bare)) return row.sku || '';
  if (/^included_components#1\.value$/.test(bare)) { const v = `1 ${ffProductWord()}`; return ffProductWord() && (!col.valid || col.loose || col.valid.includes(v)) ? v : ''; }
  if (/^list_price#1\.value$/.test(bare)) return !row.parent && Number(row.price) > 0 ? String(row.price) : '';
  if (/^condition_type#1\.value$/.test(bare)) return ffPick(col, ['New']);
  // the measurements from the size (our textiles): 120x80 → 120 / 80; round → its diameter both ways — in inches
  if (!row.parent && ffTextile() && row.size) {
    const [L, B] = ffLB(row.size), W = B === '' ? L : B;
    if (/^item_length_width#1\.length\.value$/.test(bare) || /^item_length#1\.value$/.test(bare)) return L === '' ? '' : n(L);
    if (/^item_length_width#1\.width\.value$/.test(bare) || /^item_width#1\.value$/.test(bare)) return W === '' ? '' : n(W);
  }
  const dflt = ffDefaultOf(col);
  return dflt || '';
}
// The smart defaults put in on every child of our textiles, red in Excel or not (the rest only where Excel shows red)
const FF_SMART_ALL = /^(model_number#1\.value|part_number#1\.value|model_name#1\.value|manufacturer#1\.value|number_of_items#1\.value|unit_count#1\.(value|type\.value)|included_components#1\.value|condition_type#1\.value|package_contains_sku#1\.quantity|list_price#1\.value|item_length_width#1\.(length|width)\.value|item_length#1\.value|item_width#1\.value)$/;
const ffSmartAll = col => ffTextile() && FF_SMART_ALL.test(ffBare(col.name).toLowerCase());
// The kind of a pattern by its name (only a suggestion — the person confirms it): the words → the template's values to look for, in order
const FF_PATTERN_KIND = [
  [/\b(marigold|rose|rosette|lotus|bloom|blossom|flower|floral|jasmine|lily|daisy|peony|tulip|petal|hibiscus|orchid|poppy|sunflower)\w*\b/, ['Floral', 'Flowers', 'Flower']],
  [/\bpaisley\b/, ['Paisley']], [/\b(stripe|striped|stripes)\b/, ['Striped', 'Stripes', 'Stripe']], [/\b(check|checked|checkered|checks|gingham)\b/, ['Checkered', 'Gingham', 'Plaid']], [/\bplaid\b/, ['Plaid']],
  [/\bikat\b/, ['Ikat', 'Geometric']], [/\bmandala\b/, ['Mandala', 'Geometric']], [/\b(geometric|diamond|mosaic|chevron|trellis|lattice)\b/, ['Geometric']],
  [/\b(botanical|leaf|leaves|fern|vine|vines|tree|trees|palm|herb|herbs)\b/, ['Botanical', 'Leaf', 'Leaves', 'Floral']], [/\b(solid|plain)\b/, ['Solid']],
  [/\b(polka|dot|dots)\b/, ['Polka Dot', 'Polka Dots', 'Dots']], [/\bdamask\b/, ['Damask']],
];
// (3 Dec 2026) Pattern: never our copied SKU's own value (another design's — "Ghost") and never any list word our text happens to hold
const ffPatternCol = col => !ffConcept(col.name).other && /^pattern(_name|_type)?(#1\.value)?$/.test(ffBare(col.name).toLowerCase());
/** Pattern's suggestion: the kind our design name / colours / print words name (else the title), as the template's list writes it — only when
 *  exactly one kind is named; not sure → '' (left empty, asked). No list: the design name itself. */
function ffPatternSuggest(col) {
  if (!col.valid) return ffPatternWord();
  const kinds = text => {
    const t = ' ' + String(text || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ') + ' ';
    return [...new Set(FF_PATTERN_KIND.filter(([re]) => re.test(t)).map(([, want]) => want.map(w => col.valid.find(v => v.toLowerCase() === w.toLowerCase())).find(Boolean)).filter(Boolean))];
  };
  const colours = typeof ffColours === 'function' ? ffColours(ffS().colours).map(c => c.colour) : [];
  const print = typeof cwWb === 'function' && CL.wb ? cwWb().print : '';
  // the design name first (it names the pattern), then the print words, the colour names, the title: the first that names a kind decides;
  // two kinds there → not sure
  for (const words of [ffPatternWord(), print, colours.join(' '), CL.title]) {
    const k = kinds(words);
    if (k.length) return k.length === 1 ? k[0] : '';
  }
  return '';
}
/** A suggestion (never put in by itself — "Use" in the panel): a value of the template's list our own words name (Party, Holiday …), the
 *  pattern's kind for Pattern, our print words for Style. */
function ffSuggestOf(col) {
  if (ffPatternCol(col)) return ffPatternSuggest(col);
  if (!col.valid) return '';
  // (3 Dec 2026) the title first — what it names is THIS listing's (Christmas); the bullets, description and search terms name many
  // occasions in general ("weddings, birthday parties and housewarmings")
  const norm = s => ' ' + String(s || '').toLowerCase().replace(/[^a-z0-9' ]+/g, ' ') + ' ';
  // the value our text names FIRST (our proven words lead the text: "farmhouse, boho, rustic, cottage…" → Farmhouse), not the list's first
  const at = (text, v) => { const w = v.toLowerCase(); const ps = [' ' + w + ' ', ' ' + w + 's '].concat(w.endsWith('y') ? [' ' + w.slice(0, -1) + 'ies '] : []).map(p => text.indexOf(p)).filter(i => i >= 0); return ps.length ? Math.min(...ps) : -1; };
  const hitIn = text => col.valid.map(v => [v, at(text, v)]).filter(x => x[1] >= 0).sort((a, b) => a[1] - b[1]).map(x => x[0])[0];
  const hit = hitIn(norm(CL.title)) || hitIn(norm([CL.title, (CL.bullets || []).join(' '), CL.desc, CL.kw].join(' ')));
  return hit || '';
}
// FBA / FBM: typed in step 3; else nothing (our listings' own way is offered as a one-click default)
const ffFulfil = () => (ffS().fulfil === 'FBA' || ffS().fulfil === 'FBM' ? ffS().fulfil : '');
/** How most listings of this brand are fulfilled (Listing Health's channel: AFN = FBA, MFN = FBM) — offered, never put in by itself. */
function ffFulfilOurs() {
  const rows = (typeof HEALTH !== 'undefined' && HEALTH[CL.brand] && HEALTH[CL.brand].rows) || [];
  const n = { FBA: 0, FBM: 0 };
  rows.forEach(r => { const c = String(r.channel || '').toUpperCase(); if (/AFN|AMAZON/.test(c)) n.FBA++; else if (/MFN|MERCHANT|DEFAULT/.test(c)) n.FBM++; });
  const all = n.FBA + n.FBM;
  return all >= 3 && Math.max(n.FBA, n.FBM) / all >= 0.8 ? (n.FBA >= n.FBM ? 'FBA' : 'FBM') : '';
}
const ffChannelVal = col => { const f = ffFulfil(); if (!f) return ''; const l = col.valid || []; const hit = f === 'FBA' ? l.find(v => /amazon \(na\)|^amazon_na$/i.test(v)) : l.find(v => /merchant|^default$/i.test(v)); return hit || (f === 'FBA' ? 'AMAZON_NA' : 'DEFAULT'); };
// Step 2's answers for any product that is not one of our textiles: batteries and Dangerous goods (ours: No / Not Applicable by default)
function ffBasicOf(col) {
  if (ffTextile() || typeof cwWb !== 'function' || !CL.wb) return '';
  const b = ffBaseOf(col.name), wb = cwWb();
  if (/^batteries_(required|included)$/.test(b) && wb.batt) return ffPick(col, [wb.batt]);
  if (b === 'supplier_declared_dg_hz_regulation' && wb.dg) return ffPick(col, [wb.dg]);
  return '';
}
function ffOtherVal(col, cc, plain) {
  const basic = ffBasicOf(col);
  if (basic) return basic;
  // (5 Dec 2026) the category profile (category-profile.js): our listings' most common value — Care Instructions only when our listings
  // state it, Pattern only when most of them agree (never the copied SKU's own design — the "Ghost" rule stays)
  const prof = typeof cpfFill === 'function' ? cpfFill(col) : '';
  // (9 Dec 2026) New listing from competitors: the value most of them agree on, or the one the person picked in Step 2 (create-new.js
  // cnAttrFill) — always LAST, only where nothing of ours fills the column; Care and Pattern only when the person picked it by hand
  const comp = c2 => (typeof cnAttrFill === 'function' ? cnAttrFill(col, c2) : null) || { v: '' };
  if (ffCareCol(col)) return prof || comp({ picked: true }).v;              // Care Instructions: by hand only (2 Dec 2026) — or our listings'
  if (ffPatternCol(col)) return prof || comp({ picked: true }).v;           // Pattern: asked, with a suggestion from our words (3 Dec 2026)
  const multi = ffMultiOf(col);                                             // Special Features / Occasion: ours, every value apart
  if (multi) return multi.v;
  // (12 Dec 2026, 3rd) the copied listing's value IN THE TEMPLATE'S WORDS (template-words.js): false → No, not_applicable → Not Applicable,
  // pounds → Pounds; an internal id (legacy-template-id) or any value the list does not have is never written: the family's word, the
  // choice made last time for that id, our default, our listings' — else empty (asked in Fill for all rows, with the template's list)
  if (typeof tpwOwn === 'function') {
    if (cc.other) return ffDefaultOf(col) || '';                            // another marketplace's column: never a copied value
    const tw = tpwOwn(col, plain);
    if (tw && tw.v) return tw.v;
    if (tw && tw.raw) { const alt = tpwInstead(col, tw); return (alt && alt.v) || ffDefaultOf(col) || prof || ''; }
    return ffDefaultOf(col) || prof || comp().v || '';
  }
  const own = (cc.first || 1) > 1 ? '' : plain[cc.base];
  const ownV = own ? ffPick(col, [own]) : '';
  if (ownV && (!col.valid || col.valid.includes(ownV))) return ownV;        // our SKU's value, as the template writes it
  return ffDefaultOf(col) || prof || ownV || comp().v || '';                // else our default; else our listings'; else ours as it is; else the competitors'
}
/** The closest allowed value (never put in by itself — offered): same letters, then a value that starts with / holds it, then 1–2 letters off. */
function ffClosest(list, v) {
  const n = x => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
  const w = n(v);
  if (!w || !list || !list.length) return '';
  const same = list.find(x => n(x) === w);
  if (same) return same;
  const part = list.filter(x => n(x).startsWith(w) || w.startsWith(n(x)) || n(x).includes(w));
  if (part.length === 1) return part[0];
  const d = (a, b) => { const m = a.length, k = b.length; if (Math.abs(m - k) > 2) return 9; let p = Array.from({ length: k + 1 }, (x, j) => j); for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= k; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[k]; };
  const best = list.map(x => [x, d(n(x), w)]).sort((a, b) => a[1] - b[1])[0];
  return best && best[1] <= 2 ? best[0] : '';
}
/** Where a row's value comes from (the open row's list): typed on the row / for the file, step 2, the stock file, Amazon, our default. */
function ffSrcOf(row, col, cc, v) {
  if (!String(v || '').trim()) return '';
  const s = ffS();
  if (row.over && row.over.cells && row.over.cells[col.name]) return 'typed on this row';
  if (s.fills[col.name]) return 'typed for the file';
  if (/^(sku)$/.test(cc.k)) return row.imp ? 'stock file' : row.auto ? (row.autoBy === 'run' || row.autoBy === 'cs' ? 'built like the Copy-from SKU' : 'automatic (Prefix-colour code-size)') : 'typed';
  if (/^(pt|action|parentage|parentSku|relType|theme|upcType)$/.test(cc.k)) return row.imp && cc.k === 'upcType' ? 'stock file (ASIN)' : 'Sellora';
  if (/^(colour|size|shape)$/.test(cc.k)) return row.imp ? 'stock file' : 'step 2';
  if (/^(title|bullet|desc|kw|hl)$/.test(cc.k)) return row.imp && typeof sfWrite === 'function' && !sfWrite(row, cc.k === 'bullet' ? 'bullets' : cc.k) ? 'Amazon (kept)' : 'the text (step 2)';
  if (/^(brand|material|fabric)$/.test(cc.k)) return 'step 2';
  if (/^(price|qty|channel|upc)$/.test(cc.k)) return 'step 3';
  if (ffBasicOf(col)) return 'step 2';
  if (ffDefaultOf(col) === v) return 'our default';
  const pf = typeof cpfFor === 'function' ? cpfFor(col) : null;             // (5 Dec 2026) the category profile
  if (pf && pf.v === v) return pf.src;
  const cf = typeof cnAttrFill === 'function' ? cnAttrFill(col, { picked: ffCareCol(col) || ffPatternCol(col) }) : null;   // (9 Dec 2026)
  if (cf && cf.v === v) return cf.src;
  return 'our SKU (Amazon)';
}
// A one-click value Sellora may offer for a missing column (never put in by itself): fulfilment as most of our listings
function ffSafeOf(col, cc) {
  if (cc.k === 'channel') { const f = ffFulfilOurs(); return f ? { v: f, how: `${f} — most of our ${CL.brandName || CL.brand} listings`, fulfil: true } : null; }
  return null;
}
/* ----- "FILL FOR ALL ROWS": every column the template asks of these rows (red when empty), its value now, changeable any time ----- */
const FF_BYSIZE = /^(item_package_dimensions#1\.(length|width|height)\.value|item_package_weight#1\.value|item_weight#1\.value)$/;
// (11 Dec 2026, 3rd) under an existing parent the item's length / width / height are per size too (the family's vote, else asked per size)
const FF_BYSIZE_FAM = /^(item_dimensions|item_length_width_height|item_length_width)#1\.(length|width|height)\.value$|^item_(length|width|height)#1\.value$/;
const ffBySize = col => { const b = ffBare(col.name).toLowerCase(); return FF_BYSIZE.test(b) || (FF_BYSIZE_FAM.test(b) && typeof fpLive === 'function' && !!fpLive()); };
/* (2 Dec 2026) THE PACKAGE PER SIZE, REMEMBERED: what was typed for a size (package length / width / height / weight, item weight) is kept in
 * this browser per product type and size, and fills that size next time (any colour, any template of the type). Storage may be blocked: then
 * this draft only. */
const ffSzMemKey = pt => 'sellora.ff.bysize.' + pt;
function ffSizeMem(pt) {
  pt = pt || ffPt();
  if (!pt) return {};
  FF.szMem = FF.szMem || {};
  if (!FF.szMem[pt]) {
    let v = {};
    try { v = (typeof localStorage !== 'undefined' && JSON.parse(localStorage.getItem(ffSzMemKey(pt)) || '{}')) || {}; } catch (e) { v = {}; }
    FF.szMem[pt] = v && typeof v === 'object' ? v : {};
  }
  return FF.szMem[pt];
}
// The remembered value of one per-size column for one size ('' = none).
const ffSizeMemOf = (colName, size) => { const m = ffSizeMem()[ffBare(colName).toLowerCase()]; return (m && m[String(size).toLowerCase()]) || ''; };
function ffSizeMemPut(colName, z, v) {
  const pt = ffPt();
  if (!pt) return;
  const m = ffSizeMem(pt), k = ffBare(colName).toLowerCase();
  m[k] = m[k] || {};
  if (v) m[k][z] = v; else delete m[k][z];
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(ffSzMemKey(pt), JSON.stringify(m)); } catch (e) { /* this draft only */ }
}
// (12 Dec 2026, 3rd) the concepts whose box is elsewhere (the rows table, Prices and stock, the UPC, the row's text, the Parent SKU, pictures)
const FF_OWN_BOX = /^(sku|pt|action|title|bullet|desc|kw|hl|price|qty|upc|upcType|parentSku|parentage|relType|theme|img|channel)$/;
/** A value Check rows calls "not one of the template's values" (the same test as ffCheck). */
const ffOddVal = (col, cc, v) => v != null && v !== '' && !!col.valid && (!col.loose || !!cc.k) && !ffCmdOnly(col) && !col.valid.includes(v) && !ffFreeOk(col, cc, v);
/** → { cols: [{ col, bySize, vals: Set (the rows' values), empty (rows where it is red), suggest }], red (Excel's red cells left), rows } —
 *  the non-Partial rows (a Partial update keeps Amazon's values), the parent too. */
function ffFillCols(tpl, rows) {
  const out = new Map();
  let red = 0, other = 0;
  if (!tpl || !tpl.cf) return { cols: [], red: 0, other: 0, rows: 0 };
  const plain = ffAttrPlain(), ps = ffParentOf(rows);
  const use = rows.filter(r => !(r.imp && typeof sfPartial === 'function' && sfPartial(r)));
  use.forEach(r => {
    const cells = ffCells(r, tpl, plain, ps), vals = {};
    tpl.cols.forEach((c, j) => { vals[c.i] = cells[j]; });
    const R = ffRedUs(tpl, vals), reds = new Set(R.us.map(x => x.i)), oth = ffOtherMkt(tpl);
    red += reds.size; other += R.other;
    tpl.cols.forEach((c, j) => {
      const cc = ffConcept(c.name);
      if (cc.k === 'channel' || oth.has(c.i)) return;                                  // FBA / FBM: Prices and stock · another marketplace: not ours
      // (12 Dec 2026, 3rd) EVERY RED ERROR HAS A BOX: a value Check rows calls "not one of the template's values"
      const odd = ffOddVal(c, cc, cells[j]);
      // the row's own facts (SKU, title, size, price …) live in the table / step 2 — any other (Brand, Item Type Keyword, Shape …) comes
      // here when it shows red or holds a value the template does not take
      if (cc.k && !/^(condition|fabric|material)$/.test(cc.k) && (FF_OWN_BOX.test(cc.k) || (cc.k === 'size' && ffSwCol(c)) || !(reds.has(c.i) || odd))) return;
      // (12 Dec 2026, 3rd) the copied listing's value: turned into the template's words (shown, changeable) or not usable (asked)
      const tw = !cc.k && typeof tpwOwn === 'function' ? tpwOwn(c, plain) : null;
      const twShow = !!(tw && tw.raw && (tw.v !== tw.raw || !tw.v));
      const twAsk = !!(tw && tw.raw && !tw.v && !String(cells[j] || '').trim() && (!r.parent || ffParentFills(tpl, c, cc)));
      const care = ffHandCols(tpl).has(c.i);
      const asked = !care && (reds.has(c.i) || ffAskRed(tpl, c.i, vals));
      // (2 Dec 2026) Special Features / Occasion: every value column, each its own control; Care Instructions (#1): always there, empty, never red
      const ours = !r.parent && (ffMultiOf(c) || (care && (ffConcept(c.name).first || 1) === 1));
      const prof = !r.parent && typeof cpfFill === 'function' && !!cpfFill(c);                       // (5 Dec 2026) filled from the category profile
      if (!asked && !ours && !prof && !odd && !twShow && !ffDefaultOf(c) && !(ffSmartAll(c) && !r.parent) && !(ffBySize(c) && !r.parent)) return;   // package / weight: always, per size
      const e = out.get(c.i) || { col: c, bySize: ffBySize(c), vals: new Set(), empty: 0, ask: 0, copied: null, sizes: {}, per: new Map() };
      if (tw && tw.raw && !e.copied) e.copied = tw;
      if (twAsk) e.ask++;
      e.vals.add(cells[j]);
      // (3 Dec 2026) each child's value by its size — shown as "120 / 60 / 60" where the rows differ
      if (!r.parent) { const z = String(r.size).toLowerCase(), p = e.per.get(z) || { label: ffSizeText(r.size), vals: new Set() }; p.vals.add(cells[j]); e.per.set(z, p); }
      if (reds.has(c.i)) e.empty++;
      if (e.bySize && !r.parent) { const z = ffRowZt(r).toLowerCase(); e.sizes[z] = e.sizes[z] || { label: ffItemText(ffRowZt(r)), v: cells[j], red: false }; if (reds.has(c.i)) e.sizes[z].red = true; }
      out.set(c.i, e);
    });
  });
  const cols = [...out.values()].sort((a, b) => (b.empty > 0) - (a.empty > 0) || a.col.i - b.col.i);
  cols.forEach(e => { e.suggest = e.empty ? ffSuggestOf(e.col) : ''; });
  return { cols, red, other, rows: use.length };
}
// The panel's entries, one per name on screen: same-named one-value columns as ONE entry (red when any is), the values of all of them.
function ffFillGroups(cols) {
  const one = cols.filter(e => !e.bySize), out = [];
  const groups = ffSameLabel(one.map(e => e.col), ffFillLabel);
  const byCol = new Map(one.map(e => [e.col, e]));
  const first = new Map(groups.map(g => [g[0], g]));
  cols.forEach(e => {
    if (e.bySize) { out.push(e); return; }
    const g = first.get(e.col);
    if (!g) return;                                   // another column of a name already shown
    if (g.length === 1) { out.push(e); return; }
    const es = g.map(c => byCol.get(c));
    out.push(Object.assign({}, e, { same: g, empty: es.reduce((n, x) => n + x.empty, 0), ask: es.reduce((n, x) => n + (x.ask || 0), 0), copied: es.map(x => x.copied).find(Boolean) || null, vals: new Set(es.flatMap(x => [...x.vals])) }));
  });
  return out;
}
/* (3 Dec 2026) STEP 3 MADE SIMPLE — only what is SHOWN changes (every value is worked out as before and stays in the file): the panel shows
 * only what still needs the person — an empty / red cell (Item Weight per size …), a value not in Amazon's list, Care Instructions (by hand);
 * everything Sellora filled by itself is folded under "Filled automatically (N) — check or change"; a column Amazon does not ask of these rows
 * and nothing filled sits there too, apart. Never a "mixed — per row" box on top: the folded list shows each size's value ("120 / 60 / 60"). */
const ffIsItemW = e => /^item_weight#1\.value$/.test(ffBare(e.col.name).toLowerCase());
const ffIsPkgW = e => /^item_package_weight#1\.value$/.test(ffBare(e.col.name).toLowerCase());
// The sizes of a per-size entry that have no value yet
const ffFaSizesEmpty = e => Object.values(e.sizes || {}).filter(x => !String(x.v || '').trim()).length;
// A value that does not look right: not in the template's own list (a free-text column or a price list of commands never counts)
const ffFaOdd = e => { const c = e.col; return !e.bySize && !!c.valid && !c.loose && !ffCmdOnly(c) && [...e.vals].some(v => v !== '' && !c.valid.includes(v) && !ffTypedHas(e, v)); };
// (14 Dec 2026) the person's own value of an entry: typed / chosen in Fill for all rows or in a row's own box — kept as typed, never "odd"
function ffTypedHas(e, v) {
  const s = ffS(), names = (e.same || [e.col]).map(c => c.name), over = Object.values(s.over || {});
  return names.some(n => (s.fills[n] != null && s.fills[n] !== '' && String(s.fills[n]) === v) || over.some(o => o && o.cells && o.cells[n] != null && String(o.cells[n]) === v));
}
// …and its value not in Amazon's list ('' = none): an orange note, never red
const ffFaKept = e => { const c = e.col; return !e.bySize && c.valid && !c.loose && !ffCmdOnly(c) ? [...e.vals].find(v => v !== '' && !c.valid.includes(v) && ffTypedHas(e, v)) || '' : ''; };
// "Undo my edit": the automatic value back — the entry's Fill for all rows value, or its sizes' boxes
// (never a Tab stop: Tab goes box to box while typing — the button is a click; drive-type)
function ffUndoHtml(e) {
  const s = ffS(), c = e.col;
  if (e.bySize) return Object.values((s.bySize || {})[c.name] || {}).some(v => v != null && v !== '') ? `<button type="button" class="ghost im-b ff-undo" tabindex="-1" data-ff="undofz" data-ff-c="${ffEsc(c.name)}" title="Every size back to its automatic value">Undo my edit</button>` : '';
  const names = (e.same || [c]).map(x => x.name);
  return names.some(n => s.fills[n] != null && s.fills[n] !== '') ? `<button type="button" class="ghost im-b ff-undo" tabindex="-1" data-ff="undofill" data-ff-fills="${ffEsc(names.join('|'))}" title="Back to the automatic value">Undo my edit</button>` : '';
}
const ffFaHas = e => (e.bySize ? ffFaSizesEmpty(e) < Object.keys(e.sizes || {}).length : [...e.vals].some(v => String(v).trim() !== ''));
// The panel entry (its column) whose box has the focus
function ffFaPinned() {
  if (typeof document === 'undefined' || !document.activeElement || !document.activeElement.closest) return '';
  const a = document.activeElement, i = a.closest('[data-ff-fa]');
  return i && a.matches && a.matches('input,textarea') ? i.dataset.ffFa || '' : '';
}
/** The panel's entries in three: { need (the person's — on top), auto (filled by Sellora — folded), opt (not asked, empty — folded) }. */
function ffFaSplit(F, o) {
  const groups = ffFillGroups(F.cols), out = { need: [], auto: [], opt: [] };
  const hasIW = groups.some(ffIsItemW);
  // (12 Dec 2026) drawing the panel: the entry whose box is being typed in stays where it is (a box that became complete is not moved into
  // the closed "Filled automatically" fold under the person's cursor) — it moves when the box is left (type-guard.js)
  const pin = o && o.pin ? ffFaPinned() : '';
  groups.forEach(e => {
    let need;
    // the entry being typed in: in the part it was in at the last draw ("needs you" or the open "Filled automatically")
    const was = pin && pin === e.col.name && FF.faWhere ? FF.faWhere[pin] : '';
    if (was && out[was]) { out[was].push(e); return; }
    // the package weight follows the Item Weight of its size: only the Item Weight is asked (unless the template has none)
    if (e.bySize) need = ffIsPkgW(e) && hasIW ? false : e.empty > 0 || (ffIsItemW(e) && ffFaSizesEmpty(e) > 0);
    else need = e.empty > 0 || e.ask > 0 || ffFaOdd(e) || (ffCareCol(e.col) && !ffFaHas(e));
    if (need) out.need.push(e);
    else if (ffFaHas(e)) out.auto.push(e);
    else out.opt.push(e);
  });
  // …and the panel keeps its order while a box in it is being typed in (empty entries are listed first: a box just filled would slide down)
  if (o && o.pin) {
    const was = FF.faNeed || [];
    if (pin && was.includes(pin)) { const at = n => { const k = was.indexOf(n); return k < 0 ? 1e6 : k; }; out.need = out.need.map((e, k) => [e, k]).sort((a, b) => at(a[0].col.name) - at(b[0].col.name) || a[1] - b[1]).map(x => x[0]); }
    FF.faNeed = out.need.map(e => e.col.name);
    FF.faWhere = {};
    ['need', 'auto', 'opt'].forEach(k => out[k].forEach(e => { FF.faWhere[e.col.name] = k; }));
  }
  return out;
}
/** Each child's value of an entry, by size: { text: "120 / 60 / 60", title } — one value per size; else "each row its own — …". */
function ffFaPer(e) {
  const per = [...((e.per && e.per.values()) || [])];
  if (per.length && per.every(p => p.vals.size === 1)) {
    const v = p => [...p.vals][0] || '—';
    return { text: per.map(v).join(' / '), title: per.map(p => `${p.label}: ${v(p)}`).join(' · ') };
  }
  const all = [...e.vals].filter(v => v !== '');
  if (ffModelPart(e.col)) return { text: "each row's own SKU", title: all.slice(0, 6).join(', ') };
  return { text: `each row its own — ${all.slice(0, 3).join(', ')}${all.length > 3 ? ' …' : ''}`, title: all.join(', ') };
}
/** The words of what is left for the person (the top of step 3): ["Parent SKU", "Item Weight (3 sizes)" …] */
function ffYouNeed(rows, F) {
  const s = ffS(), out = [];
  const kids = rows.filter(r => !r.parent), part = r => r.imp && typeof sfPartial === 'function' && sfPartial(r);
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  if (rows.some(r => r.parent && !r.imp && !String(r.sku || '').trim())) out.push('Parent SKU');
  const impPar = [...new Set(kids.filter(r => r.imp && r.pasin && typeof sfParentSku === 'function' && !sfParentSku(r)).map(r => r.pasin))];
  if (impPar.length) out.push(`Parent SKU of ${impPar.join(', ')}`);
  const noCode = [...new Set(kids.filter(r => r.noCode).map(r => r.colour))];
  if (noCode.length) out.push(`colour code of ${noCode.join(', ')} (Step 2)`);
  const asks = [...new Set(kids.filter(r => !r.imp && !r.sku && !r.noCode && r.sizeAsk).map(r => (typeof skzShort === 'function' ? skzShort(r.size) : r.size)))];
  if (asks.length) out.push(`how ${asks.join(', ')} ${asks.length === 1 ? 'is' : 'are'} written in the SKU (step 3)`);
  if (kids.some(r => !r.imp && !r.sku && !r.noCode && !r.sizeAsk)) out.push('Prefix (Change SKUs)');
  const used = rows.filter(r => r.dup || r.taken).length;
  if (used) out.push(`${plural(used, 'SKU')} already used — change ${used === 1 ? 'it' : 'them'}`);
  const noPrice = new Set(kids.filter(r => !(Number(r.price) > 0) && !(r.imp && r.amzPrice)).map(r => String(r.size).toLowerCase()));
  if (noPrice.size) out.push(`Price (${plural(noPrice.size, 'size')})`);
  if (!ffFulfil() && kids.some(r => !part(r))) out.push('Fulfilment (FBA / FBM)');
  const swL = ffSwList(), swMiss = swL ? ffSwSizes().filter(z => !ffSwOf(z, swL)).length : 0;          // (5 Dec 2026)
  if (swMiss) out.push(`Size word for Amazon (${plural(swMiss, 'size')}, Step 2)`);
  if (typeof pmAsk === 'function' && pmAsk() && !kids.some(r => r.imp)) out.push('How is it made? (Step 2)');
  if (F) ffFaSplit(F).need.forEach(e => {
    const l = ffFillLabel(e.col);
    if (e.bySize) { const n = Object.values(e.sizes).filter(x => x.red || !String(x.v || '').trim()).length; out.push(`${l} (${plural(n || Object.keys(e.sizes).length, 'size')})`); }
    else if (ffFaOdd(e) && !e.empty) out.push(`check ${l}`);
    else out.push(l);
  });
  return out;
}
/** One line at the top of step 3: "You need to fill: Parent SKU, Item Weight (3 sizes)" — or "✓ Nothing left — Check rows". */
function ffYouNeedHtml(rows, F) {
  if (!rows.length) return '';
  const l = ffYouNeed(rows, F);
  return `<div class="ff-you${l.length ? '' : ' is-done'}" data-ff-you>${l.length ? `<b>You need to fill:</b> ${ffEsc(l.join(', '))}`
    : `<b class="ff-ok">✓ Nothing left</b> — <button type="button" class="ghost im-b" data-ff="check">Check rows</button>`}</div>`;
}
/* (9 Dec 2026) THE SEARCHABLE DROPDOWN of "Fill for all rows" — a box (role combobox) whose list is the column's allowed values from the
 * template. Typing only filters the list on screen (nothing is saved per key, nothing is redrawn); a pick, Enter or leaving the box saves
 * it: a value in the list (any capitals) in the list's spelling, another value as typed. (14 Dec 2026) Enter keeps what is typed ("Hand Block"
 * stays "Hand Block") — a value of the list is taken only when ↑ ↓ moved to it, or by a click; one not in the list: an orange note. */
const FF_COMBO_MAX = 200;
function ffComboHtml(c, cur, allAttr, ph) {
  return `<span class="ff-combo" data-ff-comboc><input data-ff-combo="${ffEsc(c.name)}"${allAttr || ''} value="${ffEsc(cur || '')}" placeholder="${ffEsc(ph)}" autocomplete="off" spellcheck="false" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="ffComboPop" title="${ffEsc(`${c.valid.length} allowed value${c.valid.length === 1 ? '' : 's'} — type to search`)}"></span>`;
}
// The allowed values of a column (the template in use)
const ffComboList = name => { const t = FF.tpl[ffPt()], c = t && t.cols.find(x => x.name === name); return (c && c.valid) || []; };
/** The values that match what is typed: those that start with it first, then those that hold it; all of them when nothing is typed. */
function ffComboMatch(list, q) {
  const w = ffLine(q).toLowerCase();
  if (!w) return list.slice(0, FF_COMBO_MAX);
  const starts = [], has = [];
  list.forEach(v => { const l = String(v).toLowerCase(); if (l.startsWith(w)) starts.push(v); else if (l.includes(w)) has.push(v); });
  return starts.concat(has).slice(0, FF_COMBO_MAX);
}
// The value kept: the list's own spelling when it is in the list (any capitals), else as typed
const ffComboValue = (list, v) => { const t = ffLine(v); return (t && list.find(x => String(x).toLowerCase() === t.toLowerCase())) || t; };
/** Save a dropdown's value for every column of its name (data-ff-fills) — only when it changed. el: the box ({ dataset, value, defaultValue }). */
function ffComboCommit(el, v) {
  const s = ffS(), name = el.dataset.ffCombo, names = el.dataset.ffFills ? String(el.dataset.ffFills).split('|') : [name];
  const val = ffComboValue(ffComboList(name), v == null ? el.value : v);
  if (v == null && ffLine(el.value) === ffLine(el.defaultValue)) return false;          // left without a change: nothing saved
  if (names.every(n => String(s.fills[n] == null ? '' : s.fills[n]) === val)) { el.value = val; return false; }
  names.forEach(n => { s.fills[n] = val; });
  if (typeof tpwChosen === 'function') names.forEach(n => tpwChosen(n, val));       // (12 Dec 2026, 3rd) the copied id's choice, remembered
  el.value = val;
  ffChanged(true);
  return true;
}
// The open list (browser only): one shared popup under the box being typed in
function ffComboPaint() {
  const st = FF.combo;
  if (!st || typeof document === 'undefined' || !document.getElementById) return;
  let pop = document.getElementById('ffComboPop');
  if (!pop) { pop = document.createElement('div'); pop.id = 'ffComboPop'; pop.className = 'ff-combo-pop'; pop.setAttribute('role', 'listbox'); document.body.appendChild(pop); }
  const r = st.el.getBoundingClientRect();
  Object.assign(pop.style, { left: Math.round(r.left) + 'px', top: Math.round(r.bottom + 2) + 'px', width: Math.max(220, Math.round(r.width)) + 'px', display: 'block' });
  const cur = ffLine(st.el.defaultValue).toLowerCase();
  pop.innerHTML = st.items.length ? st.items.map((v, i) => `<div class="ff-combo-o${i === st.hi ? ' is-hi' : ''}${String(v).toLowerCase() === cur ? ' is-cur' : ''}" role="option" data-ff-co="${i}" aria-selected="${i === st.hi}">${ffEsc(v)}</div>`).join('')
    + (st.more ? `<div class="ff-combo-more muted">… type to see the rest (${st.more} more)</div>` : '') : '<div class="ff-combo-more muted">Not in Amazon\'s list</div>';
  st.el.setAttribute('aria-expanded', 'true');
  const hi = pop.querySelector('.is-hi');
  if (hi && hi.scrollIntoView) hi.scrollIntoView({ block: 'nearest' });
}
function ffComboOpen(el, typed) {
  const list = ffComboList(el.dataset.ffCombo), items = ffComboMatch(list, typed ? el.value : '');
  // (14 Dec 2026) nothing marked unless the box holds a value of the list: Enter never swaps a typed value for the first of the list
  const cur = typed ? -1 : items.findIndex(v => String(v).toLowerCase() === ffLine(el.value).toLowerCase());
  FF.combo = { el, items, hi: cur, typed: !!typed, more: Math.max(0, (typed ? list.filter(v => String(v).toLowerCase().includes(ffLine(el.value).toLowerCase())).length : list.length) - items.length) };
  ffComboPaint();
}
function ffComboClose() {
  const st = FF.combo;
  FF.combo = null;
  if (st && st.el && st.el.setAttribute) st.el.setAttribute('aria-expanded', 'false');
  const pop = typeof document !== 'undefined' && document.getElementById ? document.getElementById('ffComboPop') : null;
  if (pop) pop.style.display = 'none';
}
/* (14 Dec 2026) THE STICKY BOX NEVER COVERS WHAT IS BELOW IT: "Fill for all rows" stays at the top of the screen while the rows scroll (1 Dec
 * 2026), but once it sticks it folds to its one line — "Fill for all rows · 3 red cells left · Show ▾". "Show" opens it over the rows; a click
 * or a focus anywhere below it folds it again. It keeps its whole height in the page (the folded part as a gap after it — never as its own
 * margin, which would stop it sticking near the end of step 3), so nothing below moves
 * when it folds or opens. It sticks under the app's menu bar when that bar stays at the top. A box focused below it ("Go to the box") is
 * scrolled clear of it (scroll-margin, styles.css). It stays open while the keyboard is in it, and opens when something inside it is focused
 * or brought into view (Tab, "Go to the box", the browser's Find). A redraw draws it exactly as it stands (folded, its top, its gap, its own
 * scroll), and its whole height is measured on a hidden copy out of the page's flow — so a redraw while typing never moves the page
 * (drive-type: the price and measurement boxes stay put). */
const FF_FA = { stuck: false, open: false, h: 0, dirty: true, raf: 0, top: 0, gap: 0, st: 0, moved: false };
// its whole (unfolded) height: a hidden copy beside it, out of the flow, the same width — the box itself is never unfolded to measure
function ffFaFullH(box) {
  if (!box.classList.contains('is-fold')) return box.offsetHeight;
  const c = box.cloneNode(true);
  c.removeAttribute('id');
  c.classList.remove('is-fold', 'is-open');
  if (c.querySelectorAll) c.querySelectorAll('[id]').forEach(e => e.removeAttribute('id'));
  c.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;left:0;top:0;width:' + box.offsetWidth + 'px';
  box.parentNode.appendChild(c);
  const h = c.offsetHeight;
  c.remove();
  return h;
}
function ffFaStick() {
  FF_FA.raf = 0;
  if (typeof document === 'undefined' || !document.getElementById) return;
  const box = document.getElementById('ffFillAll'), pin = box && box.previousElementSibling, gap = box && box.nextElementSibling;
  if (!box || !box.getBoundingClientRect || !pin || !pin.hasAttribute || !pin.hasAttribute('data-ff-fapin')) return;
  const gapOk = !!(gap && gap.hasAttribute && gap.hasAttribute('data-ff-fagap'));
  // (14 Dec 2026) the page stays where it is: folding shrinks the box before its gap is set, and the browser's scroll anchoring moved the
  // page by the folded height in between (372 px — a click pressed on a row was released on another part of the page: drive-hand.js)
  const y0 = typeof window !== 'undefined' ? window.scrollY : 0;
  let top = 0;
  try {
    const side = document.querySelector('.side'), r = side && side.getBoundingClientRect();
    if (r && getComputedStyle(side).position === 'sticky' && r.top <= 1 && r.width > r.height) top = Math.max(0, Math.round(r.bottom));
  } catch (e) { top = 0; }
  box.style.top = top + 'px';
  FF_FA.top = top;
  const stuck = pin.getBoundingClientRect().top < top - 1;
  if (!stuck) FF_FA.open = false;
  // it sticks while the keyboard is in it (a box inside it being typed in, the page scrolled), or in the same moment its own scroll moved
  // (something inside it brought into view — that scroll is what made it stick): it stays open — never folded over it
  else if (!FF_FA.stuck && (FF_FA.moved || ffFaKbIn(box, document.activeElement))) FF_FA.open = true;
  FF_FA.moved = false;
  const fold = stuck && !FF_FA.open;
  // its whole height, measured unfolded (once after each redraw, or when it is unfolded anyway)
  if (!box.classList.contains('is-fold') || FF_FA.dirty || !FF_FA.h) { FF_FA.h = ffFaFullH(box); FF_FA.dirty = false; }
  FF_FA.stuck = stuck;
  const wasFold = box.classList.contains('is-fold');
  box.classList.toggle('is-stuck', stuck);
  box.classList.toggle('is-open', stuck && FF_FA.open);
  box.classList.toggle('is-fold', fold);
  // folded = its first line: its own scroll back to the top (else the folded line would show the middle of it)
  if (fold && !wasFold && box.scrollTop) box.scrollTop = 0;
  if (fold) FF_FA.st = box.scrollTop;
  FF_FA.gap = fold ? Math.max(0, FF_FA.h - box.offsetHeight) : 0;
  if (gapOk) gap.style.height = FF_FA.gap + 'px';
  const tog = box.querySelector('[data-ff="faopen"]');
  if (tog) tog.textContent = FF_FA.open ? 'Hide ▴' : 'Show ▾';
  if (typeof window !== 'undefined' && window.scrollTo && Math.abs(window.scrollY - y0) >= 1) window.scrollTo(window.scrollX, y0);
}
// the keyboard in the box, below its folded line (its own header and "Show" button do not count)
const ffFaKbIn = (box, a) => !!(a && a.nodeType === 1 && a !== box && box.contains(a) && !(a.closest && a.closest('.ff-fa-h')));
const ffFaSoon = () => { if (typeof requestAnimationFrame === 'function' && !FF_FA.raf) FF_FA.raf = requestAnimationFrame(ffFaStick); };
function ffFillAllHtml(tpl, rows, F) {
  F = F || ffFillCols(tpl, rows);
  if (!F.cols.length && !F.red) return '';
  const s = ffS(), S = ffFaSplit(F, { pin: true });
  const dot = on => (on ? '<span class="ff-dot" title="Empty — shows red in Excel"></span>' : '');
  // auto: in the folded list — rows that differ show their values per size beside the box (never "mixed")
  const ctl = (e, auto) => {
    const c = e.col, typed = s.fills[c.name];
    const list = [...e.vals].filter(v => v !== ''), mixed = list.length > 1;
    const cur = typed != null && typed !== '' ? typed : list.length === 1 ? list[0] : '';
    const all = e.same ? ffFillsAttr(e.same) : '';
    // (9 Dec 2026) a value that must come from Amazon's list: a SEARCHABLE dropdown of the template's allowed values (the product type's
    // definition as Amazon ships it) — type to filter, ↑ ↓ Enter or a click to pick; a typed value that is in the list is kept (in the
    // list's spelling), one that is not stays as typed with the note UNDER the box (ffComboCommit)
    if (c.valid && c.valid.length && !ffCmdOnly(c)) return ffComboHtml(c, cur, all, mixed ? (auto ? "keep each row's own — type to search" : 'type to search, or choose') : 'type to search, or choose');
    return `<input data-ff-fill="${ffEsc(c.name)}"${all} value="${ffEsc(mixed ? '' : cur)}" placeholder="${mixed ? (auto ? 'type one value for every row' : 'fill this') : 'fill this'}">`;
  };
  const item = (e, auto) => {
    const c = e.col, sug = e.suggest ? ` <button type="button" class="ghost im-b ff-fa-sug" data-ff="usev" data-ff-c="${ffEsc(c.name)}" data-ff-v="${ffEsc(e.suggest)}" title="A suggestion from our own words — check it">Use “${ffEsc(e.suggest)}”?</button>` : '';
    const care = ffCareCol(c), pkgW = ffIsPkgW(e);
    // (9 Dec 2026) the note goes UNDER the box (it used to sit in the label line and cover the label and the box), with the closest
    // allowed value one click away
    const oddV = !auto && ffFaOdd(e) ? [...e.vals].find(v => v !== '' && !c.valid.includes(v) && !ffTypedHas(e, v)) : '';
    // (14 Dec 2026) the person's own value that is not in Amazon's list: kept as typed — only an orange note (and "Undo my edit")
    const keptV = oddV ? '' : ffFaKept(e);
    const kept = keptV ? `<small class="ff-fa-note ff-fa-kept" data-ff-kept>“${ffEsc(String(keptV).length > 40 ? String(keptV).slice(0, 37) + '…' : keptV)}” is not in Amazon's list — kept as you typed</small>` : '';
    const undo = ffUndoHtml(e);
    const near = oddV && e.vals.size === 1 ? ffClosest(c.valid, oddV) : '';
    // (12 Dec 2026, 3rd) a copied value that is not the template's (an internal id …): the box is empty — why, and the closest one
    const cpy = !auto && !oddV && e.copied && !e.copied.v && e.ask > 0 && !(s.fills[c.name] != null && s.fills[c.name] !== '') && typeof tpwNoteHtml === 'function'
      ? tpwNoteHtml(e.copied) + (e.copied.near ? `<button type="button" class="ghost im-b ff-fa-sug" data-ff="usev" data-ff-c="${ffEsc(c.name)}" data-ff-v="${ffEsc(e.copied.near)}">Use “${ffEsc(e.copied.near)}”</button>` : '') : '';
    const odd = cpy || oddV ? cpy || `<small class="ff-fa-note" data-ff-odd>“${ffEsc(String(oddV).length > 40 ? String(oddV).slice(0, 37) + '…' : oddV)}” is not in Amazon's list — choose one${near ? '' : ' from the list'}</small>${near ? `<button type="button" class="ghost im-b ff-fa-sug" data-ff="usev" data-ff-c="${ffEsc(c.name)}" data-ff-v="${ffEsc(near)}">Use “${ffEsc(near)}”</button>` : ''}` : '';
    // (5 Dec 2026) where an automatic value comes from: "from 12 of 21 Ridhi tote bag listings", "our standard", "template default"
    const pf = auto && typeof cpfFor === 'function' && !(s.fills[c.name] != null && s.fills[c.name] !== '') ? cpfFor(c) : null;
    const cf = auto && typeof cnAttrFill === 'function' && !(s.fills[c.name] != null && s.fills[c.name] !== '') ? cnAttrFill(c) : null;     // (9 Dec 2026)
    // (12 Dec 2026, 3rd) the copied value in the template's words: "copied “false” → No", "as chosen last time", "from the family: 5 of 6"
    const tws = !(s.fills[c.name] != null && s.fills[c.name] !== '') && typeof tpwSrcOf === 'function' ? tpwSrcOf(c, [...e.vals]) : '';
    const src = tws || (pf && [...e.vals].includes(pf.v)) ? tws || pf.src : auto && ffDefaultOf(c) && [...e.vals].includes(ffDefaultOf(c)) ? (c.valid && c.valid.length === 1 ? 'template default' : 'our standard')
      : cf && cf.v && [...e.vals].includes(cf.v) ? cf.src : '';
    const head = `<span class="ff-fa-l" title="${ffEsc(c.name)}">${dot(e.empty > 0)}${ffEsc(ffFillLabel(c))}${care && !pf ? ' <small class="muted">by hand</small>' : c.req === 'required' ? '' : ' <small class="muted">cond.</small>'}${src ? ` <small class="muted ff-fa-src" data-ff-src>${ffEsc(src)}</small>` : ''}</span>`;
    if (e.bySize) return `<div class="ff-fa-i ff-fa-size${e.empty ? ' is-red' : ''}" data-ff-fa="${ffEsc(c.name)}">${head}<span class="ff-fa-sz">${Object.entries(e.sizes).map(([z, x]) => `<label><small>${dot(x.red)}${ffEsc(x.label)}</small><input data-ff-fz="${ffEsc(c.name + '|' + z)}" value="${ffEsc((s.bySize[c.name] || {})[z] || x.v || '')}" placeholder="${pkgW ? 'type the Item Weight' : 'fill this'}"${!pkgW && !(s.bySize[c.name] || {})[z] && x.v && x.v === ffSizeMemOf(c.name, z) ? ' title="Remembered from last time for this size" data-ff-mem' : ''}>${typeof fpSrcHtml === 'function' ? fpSrcHtml(c, z, x.label) : ''}</label>`).join('')}</span><small class="muted">${pkgW ? 'the same as the Item Weight of the size (number and unit) — type one here only if the package weighs more' : 'one value per size — every colour of it; remembered for this size next time'}</small>${undo}</div>`;
    const mixed = [...e.vals].filter(v => v !== '').length > 1;
    const per = mixed ? ffFaPer(e) : null;
    const perHtml = per ? `<small class="ff-fa-per${auto ? '' : ' muted'}" data-ff-per title="${ffEsc(per.title)}">${auto ? '' : 'now: '}${ffEsc(per.text)}</small>` : '';
    return `<label class="ff-fa-i${e.empty || oddV || cpy ? ' is-red' : ''}" data-ff-fa="${ffEsc(c.name)}">${head}${auto ? perHtml : ''}${ctl(e, auto)}${odd}${kept}${auto ? '' : perHtml}${sug}${undo}</label>`;
  };
  // (2 Dec 2026) Business price = Your Price less this discount (every row; a row's own: its Business price cell)
  const b2b = tpl.cols.some(ffB2bCol) ? `<label class="ff-fa-i" data-ff-b2b><span class="ff-fa-l">Business discount % <small class="muted">B2B price = Your Price − ${ffEsc(ffB2bPct())}%</small></span><input data-ff-in="b2bPct" value="${ffEsc(s.b2bPct != null && s.b2bPct !== '' ? s.b2bPct : FF_B2B_PCT)}" inputmode="decimal"></label>` : '';
  const notes = ffMultiNotes(tpl);
  const nAuto = S.auto.length + (b2b ? 1 : 0);
  const open = (FF.open || {}).auto ? ' open' : '';
  const autoBox = nAuto || S.opt.length || notes.length ? `<details class="ff-fa-auto" data-ff-open="auto"${open}><summary>Filled automatically (${nAuto}) — check or change</summary>`
    + (notes.length ? `<div class="ff-warn" style="font-size:12px;margin:4px 0 6px" data-ff-multinote>${notes.map(ffEsc).join('<br>')}</div>` : '')
    + `<div class="ff-fa-grid" data-ff-auto>${b2b}${S.auto.map(e => item(e, true)).join('')}</div>`
    + (S.opt.length ? `<div class="muted ff-fa-sub">Not asked by Amazon for these rows — empty, fill only if you want</div><div class="ff-fa-grid" data-ff-opt>${S.opt.map(e => item(e, true)).join('')}</div>` : '')
    + '</details>' : '';
  // (14 Dec 2026) folded once it sticks (ffFaStick, after this draw): the state kept across redraws
  FF_FA.dirty = true;
  ffFaSoon();
  // its own scroll (it scrolls itself, 46vh) kept across the redraw — ffAfterDraw puts it back, so a box typed in never moves
  const faOld = typeof document !== 'undefined' && document.getElementById ? document.getElementById('ffFillAll') : null;
  FF_FA.st = faOld ? faOld.scrollTop : 0;
  const fa = FF_FA.stuck ? ` is-stuck${FF_FA.open ? ' is-open' : ' is-fold'}` : '';
  const faTop = FF_FA.top ? ` style="top:${FF_FA.top}px"` : '', faGap = FF_FA.stuck && !FF_FA.open && FF_FA.gap ? ` style="height:${FF_FA.gap}px"` : '';
  return `<div class="ff-fa-pin" data-ff-fapin></div><div class="ff-fillall${fa}" id="ffFillAll"${faTop} data-ff-fillall><div class="ff-fa-h"><b>Fill for all rows</b> <span class="${F.red ? 'err' : 'ff-ok'}" data-ff-redleft>${F.red ? `${F.red} red cell${F.red === 1 ? '' : 's'} left` : '✓ 0 red cells'}</span>`
    + `<button type="button" class="ghost im-b ff-fa-tog" data-ff="faopen" title="Fill for all rows stays at the top folded — open it over the rows">${FF_FA.open ? 'Hide ▴' : 'Show ▾'}</button>`
    + `<small class="muted">only what still needs you — a value here goes to every row (a row's own: click the row); red dot = still empty${F.other ? ` · ${F.other} red cell${F.other === 1 ? '' : 's'} in BR / MX columns stay empty (we sell in the US only)` : ''}</small></div>`
    + (typeof pmFillHtml === 'function' ? pmFillHtml() : '')
    + (S.need.length ? `<div class="ff-fa-grid" data-ff-need-grid>${S.need.map(e => item(e, false)).join('')}</div>` : '<div class="ff-ok" style="font-size:12px;margin:2px 0 4px" data-ff-fa-none>✓ Nothing to fill here</div>')
    + autoBox + `</div><div class="ff-fa-gap" data-ff-fagap${faGap}></div>`;
}
// The required columns the family gives no value for (a column of the table: fill all / per row).
function ffExtraCols(tpl) {
  if (!tpl) return [];
  // (2 Dec 2026) every template: Business price (its own per row; empty = Your Price less the discount) and Care Instructions (by hand)
  const own = tpl.cols.filter(c => ffB2bCol(c) || (ffCareCol(c) && (ffConcept(c.name).first || 1) === 1));
  if (tpl.cf) return own;                                        // the template's red cells: all in "Fill for all rows"
  return ffExtraBase(tpl).filter(c => !own.includes(c)).concat(own);
}
function ffExtraBase(tpl) {
  const plain = ffAttrPlain();
  const asked = new Set();
  try {
    const rows = ffRows(), kid = rows.find(r => !r.parent && !(r.imp && typeof sfPartial === 'function' && sfPartial(r)));
    if (kid) { const ps = ffParentOf(rows); const cells = ffCells(kid, tpl, plain, ps), x = ffNeedX(kid, ps, tpl, cells); tpl.cols.forEach((c, j) => { const cc = ffConcept(c.name); if (!cc.k && !cells[j] && ffNeed(kid, c, cc, x)) asked.add(c.name); }); }
    // (12 Dec 2026, 3rd) every row: a value Check rows calls wrong, a copied value that was not usable
    rows.filter(r => !(r.imp && typeof sfPartial === 'function' && sfPartial(r))).forEach(r => { const cells = ffCells(r, tpl, plain, ffParentOf(rows)); tpl.cols.forEach((c, j) => { const cc = ffConcept(c.name); if (cc.k || cc.other) return; const tw = typeof tpwOwn === 'function' ? tpwOwn(c, plain) : null; if (ffOddVal(c, cc, cells[j]) || (tw && tw.raw && !tw.v && !cells[j])) asked.add(c.name); }); });
  } catch (e) { /* the table without them */ }
  return tpl.cols.filter(c => (c.req === 'required' && !ffConcept(c.name).k && !plain[ffConcept(c.name).base] && !ffDefaultOf(c) && !ffBasicOf(c)) || asked.has(c.name));
}

/* ============================================================================================
 * 5. CHECK ROWS — errors and warnings, said; neither blocks the download (14 Dec 2026)
 * ============================================================================================ */
const FF_CORE_PARENT = ['sku', 'pt', 'brand', 'title', 'parentage', 'theme'];
/* (5 Dec 2026) ANOTHER COLOUR IN A ROW'S TEXT — every product type. The colours that are not this row's: the other rows' (step 2), the
 * copied listing's (Existing listing: its colour attribute, found the way its title writes it — "Steel Blue" for "Light Steel Blue") and
 * the family's children's. The title: the whole name or a shorter form anywhere, a single word right after the brand (never two colours
 * in a title); the bullets, description and Item Highlights: the whole name or a shorter form (a one-word colour as it is capitalised).
 * Never the row's own colour, its design name or the product's words. → [{ col, msg }] */
function ffColourProblems(r, c, rows) {
  if (!r || r.parent || !r.colour || !c || typeof aiColourAt !== 'function') return [];
  const mine = ffLine(r.colour), others = new Map();
  const add = (name, whose) => { const n = ffLine(name); if (!n || /\d/.test(n) || n.toLowerCase() === mine.toLowerCase() || aiHasPhrase(mine, n) || others.has(n.toLowerCase())) return; others.set(n.toLowerCase(), { n, whose }); };
  rows.filter(x => !x.parent && x.colour).forEach(x => add(x.colour, `row ${x.sku || x.colour}'s`));
  if (CL.src && CL.srcColour) add(CL.srcColour, `the copied listing ${CL.src}'s`);
  try { if (CL.src && typeof fyKids === 'function') fyKids().forEach(m => add((m.va || {}).color, `the family's ${m.sku}`)); } catch (e) { /* the rows' and the copied one's */ }
  const not = String([CL.wb && CL.wb.design, CL.wb && CL.wb.product, typeof ffProductWord === 'function' ? ffProductWord() : ''].filter(Boolean).join(' '));
  const out = [];
  const look = (col, where, text, title) => {
    if (!text) return;
    others.forEach(o => {
      const one = !o.n.includes(' ');
      const at = one && !title ? ((String(text).match(aiWordRe(o.n, 'g')) || [])[0] ? o.n : '') : aiColourAt(text, o.n, { now: mine, brand: title ? CL.brandName || '' : false });
      if (!at || (not && aiHasPhrase(not, at))) return;
      out.push({ col, msg: `${where}: "${at}" is another colour (${o.whose} ${o.n}) — this row is ${mine}${title ? '; never two colours in a title' : ''}` });
    });
  };
  look('Title', 'The title', c.title, true);
  // (5 Dec 2026) the title names THIS row's colour — or the mix phrase of an assorted one — where our titles of the type show the colour
  if (c.title && typeof cqColourShows === 'function') {
    const S = cqColourShows(), mix = cqIsMix(r.colour), ph = mix ? cqMixPhrase().phrase : '';
    if (S.show && mix && !CQ_MIX_TITLE.test(c.title)) out.push({ col: 'Title', msg: `The title does not say the set is assorted — our titles write “${ph}” (${cqMixPhrase().from})` });
    else if (S.show && !mix && !aiHasPhrase(c.title, mine)) out.push({ col: 'Title', msg: `The title does not name ${mine} — our ${String(CL.pt || '').toLowerCase().replace(/_/g, ' ')} titles name the colour (${S.from})` });
    if (!mix && CQ_MIX_TITLE.test(c.title) && !/\bmix(?:ed)?\b/i.test(mine)) out.push({ col: 'Title', msg: `The title says “${(c.title.match(CQ_MIX_TITLE) || [''])[0]}” — this row is ${mine}, not assorted` });
  }
  (Array.isArray(c.bullets) ? c.bullets : []).forEach((b, i) => look('Bullets', `Bullet ${i + 1}`, b));
  look('Description', 'The description', c.desc);
  look('Item Highlights', 'Item Highlights', c.hl);
  return out;
}
function ffCheck() {
  const tpl = FF.tpl[ffPt()];
  const rows = ffRows();
  const errs = [], warns = [];
  let featF = null;                                                       // (5 Dec 2026) this product's features, worked out once per check
  const E = (r, col, msg) => errs.push({ key: r.key, sku: r.sku, col, msg });
  const W = (r, col, msg, act) => warns.push({ key: r.key, sku: r.sku, col, msg, act: act || null });   // act: a one-click fix (5 Dec 2026)
  if (!rows.length) return { errs: [{ key: '', sku: '', col: '', msg: 'No rows yet — type the colours and sizes.' }], warns, rows: 0, at: Date.now() };
  const hasImp = rows.some(r => r.imp);
  // imported rows: a title is needed only where Amazon has none (said per row below)
  if (!CL.title && !hasImp) errs.push({ key: '', sku: '', col: 'title', msg: 'No title chosen yet — fill the content above first.' });
  const plain = ffAttrPlain(), parentSku = ffParentOf(rows);
  let red = 0, redPart = 0, redOther = 0;
  // more Child SKUs typed than rows: the extra lines are not used (said, never dropped silently)
  if (!hasImp) { const nTyped = ffSkuLines(ffS().skus).filter(Boolean).length, nKids = rows.filter(r => !r.parent).length; if (nTyped > nKids) warns.push({ key: '', sku: '', col: 'SKU', msg: `${nTyped} child SKUs typed for ${nKids} row${nKids === 1 ? '' : 's'} — the last ${nTyped - nKids} ${nTyped - nKids === 1 ? 'is' : 'are'} not used (line N = row N)` }); }
  // Special Features our template does not allow (Hand Block Printed, Handmade): the closest allowed value, or left out — said
  if (tpl) ffMultiNotes(tpl).forEach(m => warns.push({ key: '', sku: '', col: 'Special Features', msg: m }));
  // (4 Dec 2026, part B) a product type with no listing of ours yet: the format is our default — said, to be reviewed
  try { if (typeof cpyFmtFor === 'function' && !hasImp) { const fm = cpyFmtFor({ pt: CL.pt }); if (fm.from === 'default') warns.push({ key: '', sku: '', col: 'Format', msg: `${fm.brand} has no ${fm.cat} listing of ours yet — the format is our default (${fm.count} bullets), please review the text` }); } } catch (e) { /* not said */ }
  rows.forEach(r => {
    // (2 Dec 2026, the team) SKUs are typed: the parent exactly as typed, each child its line of Child SKUs
    if (!r.sku) E(r, 'SKU', r.parent ? 'No parent SKU — type it under SKUs (exactly as it should be; nothing is added to it)' : r.noCode ? `${r.colour}: add the colour code (e.g. ${r.colour} = 305) — the SKU is made from it` : r.sizeAsk ? `${typeof skzShort === 'function' ? skzShort(r.size) : r.size}: how should it be written in the SKU? — answer the question in step 3 (SKUs), asked once` : 'No SKU — type the Prefix, or type the SKU in the row');
    else if (/^[-_./]|[-_./]$/.test(r.sku)) E(r, 'SKU', `"${r.sku}" starts or ends with a dash — check the SKU`);
    else if (typeof CL_SKU_RE !== 'undefined' && !CL_SKU_RE.test(r.sku)) E(r, 'SKU', `"${r.sku}": letters, numbers, . _ - / only, at most 40`);
    if (r.dup) E(r, 'SKU', `${r.sku} is in the file more than once`);
    // (5 Dec 2026) an assorted set: how many are in it (Step 2, "What's in the set?") — never guessed; a set type typed as one item: said
    if (!r.parent && !r.imp && typeof cqIsMix === 'function') {
      const sn = cqRowSetN(r);
      if (cqIsMix(r.colour) && sn < 2) E(r, 'Colour', `Assorted: type how many are in the set — Step 2, "What's in the set?" (the title, Number of Items and the text say it)`);
      else if (sn < 2 && cqSetStyle().set) W(r, 'Size', `Our ${String(CL.pt || '').toLowerCase().replace(/_/g, ' ')}s are sold as sets (${cqSetStyle().from}) — type the set size in Step 2, or this is listed as one item`);
    }
    if (r.taken) E(r, 'SKU', `${r.sku} is already a listing of ours`);
    // (11 Dec 2026, 3rd) a SKU typed in the old form (RTC-148-6090): the new one offered, one click — never changed silently
    if (r.newForm && !r.dup && !r.taken) W(r, 'SKU', `${r.sku}: our SKUs have no "-" after the prefix — use ${r.newForm}?`, { sku: { key: r.key, v: r.newForm } });
    if (r.imp) ffImpCheck(r, E, W);
    if (!r.parent) {
      // (3 Dec 2026) the size named: "No price for 90 Round — type it in Prices"
      if (!(Number(r.price) > 0) && !(r.imp && r.amzPrice)) E(r, 'Price', r.imp && r.asin ? 'No price — Amazon has none for this SKU: type one' : `No price for ${ffSizeShort(r.size)} — type it in Prices`);
      if (!ffS().exempt && r.upc && !/^\d{12,14}$/.test(String(r.upc).replace(/\s/g, ''))) E(r, 'UPC', `"${r.upc}" is not a 12–14 digit UPC / EAN`);
    }
    const c = ffContent(r);
    // Listing Rules (a new listing's text): 5+ bullet points, a description of 200+ characters, search terms within Amazon's 250 bytes
    if (!r.parent && !(r.imp && typeof sfPartial === 'function' && sfPartial(r) && !sfWrite(r, 'bullets'))) {
      const nb = (c.bullets || []).filter(Boolean).length;
      if (nb && nb < 5) W(r, 'Bullets', `Listing Rules: ${nb} bullet point${nb === 1 ? '' : 's'} — 5 or more`);
    }
    if (!r.parent && !(r.imp && typeof sfPartial === 'function' && sfPartial(r) && !sfWrite(r, 'desc')) && c.desc && c.desc.length < 200) W(r, 'Description', `Listing Rules: description ${c.desc.length} characters — 200 or more`);
    const kb = c.kw ? (typeof lrKwBytes === 'function' ? lrKwBytes(c.kw) : new TextEncoder().encode(c.kw).length) : 0;
    if (!r.parent && kb > 250 && !(r.imp && typeof sfPartial === 'function' && sfPartial(r) && !sfWrite(r, 'kw'))) E(r, 'Search terms', `Search terms ${kb} bytes — Amazon's limit is 250`);
    // a new listing with no main picture: said in red (Amazon keeps it hidden until one is added in the Image Manager) — not blocking
    if (!r.parent && !r.asin && tpl && tpl.cols.some(cl => ffConcept(cl.name).k === 'img' && ffConcept(cl.name).n === 0)) W(r, 'Image', 'Main image needed — add it in the Image Manager once the listing exists (Amazon hides a listing without one)');
    if (r.imp && typeof sfWrite === 'function' && !sfWrite(r, 'title')) return;          // Amazon's title is kept: not ours to judge here
    if ((c.title || '').length > FF_TITLE_MAX) E(r, 'Title', `${c.title.length} characters — Amazon's limit is ${FF_TITLE_MAX}`);
    // (5 Dec 2026) a title that stays under 60 after our true words were added (listing-copy.js cpyTitleRowLong): said, not blocking
    else if (!r.parent && c.title && c.title.length < 60) W(r, 'Title', `${c.title.length} characters — under 60: no more true words of ours to add (material, print, pattern, our ${String(CL.pt || '').toLowerCase().replace(/_/g, ' ')} title words) — add one by hand`);
    // (4 Dec 2026) the title's shape word is the one its own size says; one shape word; never another row's size (listing-copy.js)
    if (!r.parent && ffTextile() && c.title && typeof cpyTitleShapeProblems === 'function') cpyTitleShapeProblems(c.title, r.size, { shape: ffRowOval(r) }).forEach(m => E(r, 'Title', `Shape: ${m}`));
    // (4 Dec 2026) Item Highlights never repeat a word of the title (typed by hand, or kept from an old text)
    if (!r.parent && c.hl && c.title && typeof cpyHlRepeats === 'function') { const rep = cpyHlRepeats(c.hl, c.title); if (rep.length) W(r, 'Item Highlights', `Item Highlights repeats title words: ${rep.join(', ')}`); }
    // (4 Dec 2026) the bullets' headings against the brand + category heading style (not when the row follows its family)
    if (!r.parent && typeof cpyHsRowMsgs === 'function' && !(r.imp && typeof sfPartial === 'function' && sfPartial(r) && !sfWrite(r, 'bullets'))) cpyHsRowMsgs(c.bullets).forEach(m => W(r, 'Bullets', m));
    // (4 Dec 2026, part B) another product type's words in a bullet, the description or Item Highlights: an error (a warning when too few
    // listings of ours say it for sure) — the team can allow a word for the brand + type in step 2
    if (!r.parent && typeof cpyVocProblems === 'function' && !(r.imp && typeof sfPartial === 'function' && sfPartial(r))) { try { cpyVocProblems(c, CL.pt).forEach(p => (p.sev === 'err' ? E(r, p.col, p.msg) : W(r, p.col, p.msg, { allow: p.words, drop: { f: p.f, i: p.i, s: p.sentences } }))); } catch (e) { /* not judged */ } }
    // (5 Dec 2026) our tote bags never cross-sell ("pairs with our pillow covers"): a warning with "Take it out", sentence by sentence
    if (!r.parent && typeof cpyXsellOf === 'function' && !(r.imp && typeof sfPartial === 'function' && sfPartial(r))) {
      (c.bullets || []).forEach((b, i) => cpyXsellOf(b, CL.pt).forEach(x => W(r, 'Bullets', `Bullet ${i + 1}: a cross-sell sentence ("${x}") — our tote bags never cross-sell; remove it`, { drop: { f: 'bullets', i, s: [x] } })));
      cpyXsellOf(c.desc, CL.pt).forEach(x => W(r, 'Description', `The description: a cross-sell sentence ("${x}") — our tote bags never cross-sell; remove it`, { drop: { f: 'desc', i: -1, s: [x] } }));
    }
    // (5 Dec 2026) every product type: no season in a use sentence, no out-of-season name (listing-copy.js); no colour but this row's own
    if (!r.parent && !r.imp) {
      if (typeof cpySeasonProblems === 'function') { try { cpySeasonProblems(c).forEach(p => W(r, p.col, p.msg, { season: p.col })); } catch (e) { /* not judged */ } }
      // (5 Dec 2026) an error only for the title (another row's colour, the mix phrase on a single colour); the rest: warnings
      ffColourProblems(r, c, rows).forEach(p => (p.col === 'Title' && !/does not (?:name|say)/.test(p.msg) ? E : W)(r, p.col, p.msg));
      // (5 Dec 2026) a feature the text names that this product does not have (pockets, zipper, lining …): said, not blocking
      if (typeof cpyFeatFacts === 'function') {
        const FT = featF || (featF = cpyFeatFacts({ pt: CL.pt }));
        const say = (col, where, t) => { const fc = cpyFeatClaims(t, FT); if (fc.length) W(r, col, `${where} names ${fc.join(', ')} — not a fact of this product (type it in step 2's facts or Fill for all rows, or change the text)`); };
        (c.bullets || []).forEach((b, i) => say('Bullets', `Bullet ${i + 1}`, b));
        say('Description', 'The description', c.desc);
        say('Item Highlights', 'Item Highlights', c.hl);
      }
    }
    (c.left || []).forEach(x => W(r, 'Text', x));
    // (5 Dec 2026, print method) another method's words / a hand-only claim: a false claim — an error, with [Change to …] [Take it out]
    if (!r.parent && typeof pmRowProblems === 'function' && !(r.imp && typeof sfPartial === 'function' && sfPartial(r))) pmRowProblems(r, c).forEach(p => errs.push({ key: r.key, sku: r.sku, col: p.col, msg: p.msg, act: { pm: { f: p.f, i: p.i } } }));
  });
  if (typeof pmAsk === 'function' && pmAsk() && !hasImp) warns.push({ key: '', sku: '', col: 'How is it made?', msg: 'How is it made? Not chosen yet (Step 2) — no print or make words are written until it is', act: null });
  // house style (warnings): every child title by the same title rules as a single listing
  if (typeof aiCheck === 'function' && typeof clCtx === 'function') {
    let cx = null;
    // each row is a NEW listing (its own colour and size): judged with no old title, so the safety check does not ask it to keep the chosen one's
    try { cx = clCtx(); cx = Object.assign({}, cx, { now: Object.assign({}, cx.now, { title: '' }) }); } catch (e) { cx = null; }
    if (cx) rows.filter(r => !r.parent && String(ffContent(r).title || '').trim() && !(r.imp && typeof sfWrite === 'function' && !sfWrite(r, 'title'))).forEach(r => { try { aiCheck(cx, 'title', ffContent(r).title).fails.filter(f => ffTextile() || !/block print|hand block|title keyword missing/i.test(f)).filter(f => !(typeof pmRuleFail === 'function' && pmRuleFail(f, pmRowM(r)))).filter(f => !(/characters, over 75$/.test(f) && String(ffContent(r).title || '').trim().length > 75)).forEach(f => { const a = ffSafeAct(r, f, cx); if (a !== false) W(r, 'Title', 'House style: ' + ((a && a.msg) || f), a && a.act); }); } catch (e) { /* not judged */ } });
    // (12 Dec 2026, 2nd) THE HARD LIMIT: a title over 75 is never left — red, with one-click choices of what to drop (text-model.js)
    rows.filter(r => !r.parent && !(r.imp && typeof sfWrite === 'function' && !sfWrite(r, 'title'))).forEach(r => {
      const t = String(ffContent(r).title || '').replace(/\s+/g, ' ').trim();
      if (t.length <= 75) return;
      const ch = typeof tmDropChoices === 'function' ? tmDropChoices(t, r) : [];
      errs.push({ key: r.key, sku: r.sku, col: 'Title', msg: `Title over 75 (${t.length} characters) — choose what to drop: "${t}"`, act: { ttl: { key: r.key, ch } } });
    });
  }
  // the family's format (family-format.js): another heading / order, a missing heading, another child's colour or size — warnings
  if (typeof fyRowCheck === 'function') rows.forEach(r => { const f = fyRowCheck(r, rows); if (f) { f.msgs.forEach(m => W(r, 'Family', 'Family format: ' + m)); f.leaks.filter(m => !(typeof rxCovers === 'function' && rxCovers(r, m))).forEach(m => W(r, 'Family', "Another child's fact: " + m)); (f.wrong || []).forEach(m => W(r, 'Family', 'Wrong product: ' + m)); } });
  // (11 Dec 2026, 2nd) each row's OWN text through the checks the chosen text passed in step 2 + a colour / size we do not sell (row-text.js)
  // (13 Dec 2026) every line with its fix: a length → its button (nothing is fitted by itself — text-model.js tmFitRow); a sentence that
  // fails a check → "Take it out" (and ✨ Rewrite above the list) — never rewritten by itself
  if (typeof rxRowProblems === 'function') rows.filter(r => !r.imp).forEach(r => { try { rxRowProblems(r, ffContent(r)).forEach(p => W(r, 'Text', `${p.where[0].toUpperCase() + p.where.slice(1)}: ${p.msg}`, ffTextAct(p))); } catch (e) { /* not judged */ } });
  // a claim we never make in a row's title: shown with its fix (the title is the model's, word for word)
  if (typeof cpyBannedIn === 'function') rows.filter(r => !r.parent && !r.imp).forEach(r => { const b = cpyBannedIn(String(ffContent(r).title || '')); if (b) W(r, 'Title', `Title: says “${b}” — a claim we never make`, { fit: { k: 'claim', label: `Take “${b}” out` } }); });
  if (!tpl) errs.push({ key: '', sku: '', col: '', msg: `Upload Amazon's template for ${ffPt() || 'this product type'} first.` });
  else {
    // (5 Dec 2026) a Size of words only: each size's word chosen in step 2, and a different word per size (said once, here)
    const swCol = (tpl.cols.find(c => ffConcept(c.name).k === 'size' && !ffConcept(c.name).other) || {}).name || 'Size';
    ffSwProblems(rows, tpl).forEach(p => E(p.r, swCol, p.msg));
    rows.forEach(r => {
      const cells = ffCells(r, tpl, plain, parentSku), x = ffNeedX(r, parentSku, tpl, cells);
      // Excel's red cells: every one is an error (0 before download), said by its kind; a Partial update keeps Amazon's own values for its
      // empty ones (counted apart, not blocking)
      const part = r.imp && typeof sfPartial === 'function' && sfPartial(r);
      let redSet = new Set();
      if (tpl.cf) {
        const R = ffRedUs(tpl, x.vals), reds = R.us;
        redSet = new Set(reds.map(z => z.i));
        redOther += part ? 0 : R.other;
        if (part) { if (reds.length) { redPart += reds.length; W(r, 'Excel', `${reds.length} cell${reds.length === 1 ? '' : 's'} show red in Excel — a Partial update keeps Amazon's own values for them`); } }
        else reds.forEach(rd => {
          red++;
          const col = tpl.cols.find(c => c.i === rd.i), cc = ffConcept(col.name), label = col.label || col.name;
          if (cc.k === 'size' && ffSwCol(col)) return;                              // said above: "choose the size word"
          if (cc.k === 'channel') E(r, col.name, 'Fulfilment: choose FBA or FBM (step 3, Prices and stock)');
          else if (cc.k === 'qty') E(r, col.name, `Red in Excel: ${label} — type the stock (step 3, Prices and stock: Quantity)`);
          else if (cc.k === 'upcType' || cc.k === 'upc') E(r, 'UPC', `UPC or GTIN exemption needed (${label}) — type the UPC, or tick No UPC (GTIN-exempt)`);
          else if (!r.parent && /^item_package_weight#1\.value$/.test(ffBare(col.name).toLowerCase())) E(r, col.name, `Red in Excel: ${label} — empty: type the Item Weight of ${ffSizeText(r.size) || 'this size'} (the package weight follows it), or a package weight of its own`);
          else E(r, col.name, `Red in Excel: ${label}${rd.kind === 'max' ? ' — too long' : rd.kind === 'min' ? ' — needed with the rest of its group' : ' — empty'} (fill it in "Fill for all rows")`);
        });
      }
      tpl.cols.forEach((col, j) => {
        const v = cells[j], cc = ffConcept(col.name);
        const label = col.label || col.name;
        // (12 Dec 2026, 3rd) the copied listing's value the template does not take (an internal id …): never written — choose one
        if (!v && !part && !cc.k && !cc.other && typeof tpwOwn === 'function' && !redSet.has(col.i) && (!r.parent || ffParentFills(tpl, col, cc))) {
          const tw = tpwOwn(col, plain);
          if (tw && tw.raw && !tw.v && !(!tpl.cf && ffNeed(r, col, cc, x))) {
            errs.push({ key: r.key, sku: r.sku, col: col.name, msg: tw.id ? `${label}: the copied listing's "${tw.raw}" is Amazon's own id, not one of the template's values — choose one in "Fill for all rows"`
              : `${label}: the copied value "${tw.raw}" is not one of the template's values — choose one in "Fill for all rows"`, fix: tw.near ? { c: col.name, v: tw.near } : null });
            return;
          }
        }
        if (!v && tpl.cf) return;                                               // said above, as Excel shows it
        if (!v) {
          // asked of this row? Required, or Conditionally Required with its condition met (a Partial Update: only SKU / product type / action)
          const need = ffNeed(r, col, cc, x);
          if (!need || (cc.k === 'size' && ffSwCol(col))) return;                  // a size word: said above
          if (need === 'cond') { if (cc.k === 'channel') E(r, col.name, 'Fulfilment: choose FBA or FBM (step 3, Prices and stock)'); else if (cc.k !== 'upc') E(r, col.name, `Conditionally required: ${label}`); return; }
          // the id type follows the UPC: said once, there (the newer templates ask the type and make the id itself "conditional")
          if (cc.k === 'upcType') { if (!r.parent && !ffS().exempt && !r.upc && !tpl.cols.some(c => ffConcept(c.name).k === 'upc' && c.req === 'required')) E(r, 'UPC', `UPC or GTIN exemption needed (${label}) — type the UPC, or tick No UPC (GTIN-exempt)`); return; }
          if (cc.k === 'upc') { if (!ffS().exempt && !r.parent) E(r, col.name, `Required: ${label} — add the UPC, or tick GTIN-exempt`); return; }
          E(r, col.name, `Required: ${label}`);
          return;
        }
        if (col.valid && (!col.loose || cc.k) && !col.valid.includes(v) && !ffFreeOk(col, cc, v)) {
          // (14 Dec 2026) typed or chosen by the person: written as typed — said as a warning, never an error
          // (a close value of the list is offered beside it: "Use "India"" for "Indai" — never put in by itself)
          if (ffTypedVal(r, tpl, col) === String(v)) { const nr = cc.k !== 'brand' ? ffClosest(col.valid, v) : ''; warns.push({ key: r.key, sku: r.sku, col: col.name, msg: `"${v}" is not in Amazon's list for ${label} — kept as you typed`, act: null, fix: nr ? { c: col.name, v: nr } : null }); return; }
          const near = ffClosest(col.valid, v);
          const why = cc.k === 'brand' ? ` (it lists ${col.valid.join(', ')}) — this template was downloaded from another account; download it from ${v}'s Seller Central`
            : near ? ` — the closest allowed value is "${near}"` : col.valid.length <= 8 ? ` (${col.valid.join(', ')})` : '';
          errs.push({ key: r.key, sku: r.sku, col: col.name, msg: `"${v}" is not one of the template's values for ${label}${why}`, fix: near && cc.k !== 'brand' ? { c: col.name, v: near } : null });
        }
      });
    });
  }
  if (redOther) warns.push({ key: '', sku: '', col: 'Excel', msg: `${redOther} cell${redOther === 1 ? '' : 's'} in another marketplace's columns (BR / MX) show red in Excel — we sell in the US only, they stay empty` });
  FF.checked = { errs, warns, red: tpl && tpl.cf ? red : null, redPart, redOther, rows: rows.length, at: Date.now(), k: FF.memo.k + '|' + (tpl && tpl.meta ? tpl.meta.at : '') };
  if (/to fix first|Downloaded /.test(FF.msg)) FF.msg = '';          // the line beside Check rows says where things stand now
  return FF.checked;
}
/* (12 Dec 2026, 3rd) EVERY RED ERROR HAS A BOX TO FIX IT. Where a red line of Check rows is fixed → { kind, name }:
 *   fill (its box in Fill for all rows) · table (older templates: its column in the rows table) · skus · prices · upc · row (the row's text)
 *   · parent (the Parent SKU) · step2 (the size word) · image · here (Sellora's own lines: their box is named in the line) — null: no box
 *   (never meant to happen: tests/create-template-words-test.js checks every red line). */
function ffBoxOf(e, tpl, F) {
  tpl = tpl || FF.tpl[ffPt()];
  const col = tpl && e && e.col ? tpl.cols.find(c => c.name === e.col) : null;
  if (!col) return { kind: 'here' };
  const cc = ffConcept(col.name);
  if (cc.k === 'sku') return { kind: 'skus' };
  if (/^(price|qty|channel)$/.test(cc.k)) return { kind: 'prices' };
  if (/^(upc|upcType)$/.test(cc.k)) return { kind: 'upc' };
  if (/^(title|bullet|desc|kw|hl)$/.test(cc.k)) return { kind: 'row' };
  if (/^(parentSku|parentage|relType|theme)$/.test(cc.k)) return { kind: 'parent' };
  if (cc.k === 'size' && ffSwCol(col)) return { kind: 'step2' };
  if (cc.k === 'img') return { kind: 'image' };
  if (/^(pt|action)$/.test(cc.k)) return { kind: 'here' };
  if (!tpl.cf) return ffExtraCols(tpl).includes(col) ? { kind: 'table', name: col.name } : null;
  F = F || ffFillCols(tpl, ffRows());
  const g = ffFillGroups(F.cols).find(x => x.col === col || (x.same || []).includes(col));
  return g ? { kind: 'fill', name: g.col.name } : null;
}
// The button beside a red line whose box is in Fill for all rows (or the table)
function ffGoBoxHtml(e) {
  let b = null;
  try { b = ffBoxOf(e); } catch (x) { b = null; }
  return b && (b.kind === 'fill' || b.kind === 'table') ? ` <button type="button" class="ghost im-b" data-ff="gobox" data-ff-c="${ffEsc(b.name)}" data-ff-gobox>Go to the box</button>` : '';
}
/** "Go to the box": the fold it sits in opens; the box is scrolled into view and focused. */
function ffGoBox(name) {
  const tpl = FF.tpl[ffPt()];
  if (!tpl || !name) return null;
  let where = '';
  try { if (tpl.cf) { const S = ffFaSplit(ffFillCols(tpl, ffRows())); where = ['need', 'auto', 'opt'].find(k => S[k].some(x => x.col.name === name)) || ''; } } catch (x) { where = ''; }
  if (where === 'auto' || where === 'opt') FF.open = Object.assign({}, FF.open, { auto: true });
  FF.goBox = name;
  // (14 Dec 2026) a box of "Fill for all rows" while it is folded at the top: it opens
  if (FF_FA.stuck && where) FF_FA.open = true;
  ffRedraw();
  if (typeof document !== 'undefined' && document.querySelector) {
    const q = v => String(v).replace(/["\\]/g, '\\$&');
    const box = document.querySelector(`[data-ff-fa="${q(name)}"] input, [data-ff-fa="${q(name)}"] select, [data-ff-fill="${q(name)}"], [data-ff-combo="${q(name)}"]`);
    if (box) { if (box.scrollIntoView) box.scrollIntoView({ block: 'center' }); if (box.focus) box.focus(); }
  }
  return where || (tpl.cf ? '' : 'table');
}
/** The self-check: the red lines of the last Check rows that have no box (none, ever). */
function ffNoBox() {
  const tpl = FF.tpl[ffPt()], chk = FF.checked || ffCheck();
  if (!tpl) return [];
  const F = tpl.cf ? ffFillCols(tpl, ffRows()) : null;
  return chk.errs.filter(e => !ffBoxOf(e, tpl, F));
}
// A value the list does not hold but the column takes: Amazon's price columns list only their command ("Delete Offer (Sell on Amazon)")
// beside the number they really take; a list of nothing but commands never forbids a value.
// A list of nothing but commands ("Delete Offer …"): the column takes a typed number
const ffCmdOnly = col => !!(col && col.valid && col.valid.length && col.valid.every(x => /^delete\b/i.test(x)));
const ffFreeOk = (col, cc, v) => (/^(price|qty)$/.test(cc.k) && /^\d+(\.\d+)?$/.test(String(v))) || (col.valid.length && col.valid.every(x => /^delete\b/i.test(x)));
/* (5 Dec 2026) A WARNING'S ONE-CLICK FIX — "Allow" a learned word for the brand + type (listing-copy.js cpyVocAllow), "Take it out" (the
 * sentence, from every row the warning names: the row's own text), "Fix" (season names out — cpySeasonFix). */
/** (13 Dec 2026) the fix of a row's own-text line (row-text.js rxRowProblems): a length → { fit: [{ k, label }] }; one sentence → { drop }. */
function ffTextAct(p) {
  if (!p) return null;
  const m = String(p.msg || '');
  if (p.where === 'lengths') {
    const fit = [];
    const tl = m.match(/^title (\d+) characters/);
    if (tl && Number(tl[1]) < 60) fit.push({ k: 'title', label: 'Make it longer (true words)' });
    if (/^bullet .* not 300–450 characters/.test(m)) {
      const ns = [...m.matchAll(/\d+ \((\d+)\)/g)].map(x => Number(x[1]));
      if (ns.some(n => n < 300)) fit.push({ k: 'bullets', label: 'Add true sentences' });
      if (ns.some(n => n > 450)) fit.push({ k: 'bshort', label: 'Shorten' });
    }
    if (/^description \d+ characters/.test(m)) fit.push({ k: 'desc', label: 'Add true sentences' });
    if (/^Item Highlights \d+ characters/.test(m)) fit.push({ k: 'hl', label: 'Fit to 100–125' });
    if (/^Item Highlights repeat title words/.test(m)) fit.push({ k: 'hlrep', label: 'Take the repeated parts out' });
    return fit.length ? { fit } : null;
  }
  if (!p.s) return null;
  const b = String(p.where).match(/^bullet (\d+)$/i);
  const f = b ? 'bullets' : /description/i.test(p.where) ? 'desc' : /highlights/i.test(p.where) ? 'hl' : '';
  return f ? { drop: { f, i: b ? Number(b[1]) - 1 : -1, s: [p.s] } } : null;
}
function ffActHtml(x) {
  const a = x.first && x.first.act;
  if (!a) return '';
  const keys = ffEsc(JSON.stringify(x.keys));                             // a row key holds '|' (colour|size): a JSON list
  return (a.allow || []).slice(0, 2).map(w => ` <button type="button" class="ghost im-b" data-ff="allow" data-ff-w="${ffEsc(w)}">Allow “${ffEsc(w)}”</button>`).join('')
    + (a.drop && (a.drop.s || []).length ? ` <button type="button" class="ghost im-b" data-ff="drop" data-ff-keys="${keys}" data-ff-f="${ffEsc(a.drop.f)}" data-ff-i="${a.drop.i}" data-ff-s="${ffEsc(JSON.stringify(a.drop.s))}">Take it out</button>` : '')
    + (a.season ? ` <button type="button" class="ghost im-b" data-ff="seasonfix" data-ff-keys="${keys}" data-ff-f="${ffEsc(a.season)}">Fix</button>` : '')
    + (a.pm && typeof pmActHtml === 'function' ? pmActHtml(a.pm, keys) : '')
    + (a.fit ? [].concat(a.fit).map(x => ` <button type="button" class="ghost im-b" data-ff="fit" data-ff-v="${ffEsc(x.k)}" title="every row">${ffEsc(x.label)}</button>`).join('') : '')
    + (a.sku ? ` <button type="button" class="ghost im-b" data-ff="usesku" data-ff-k="${ffEsc(a.sku.key)}" data-ff-v="${ffEsc(a.sku.v)}">Use ${ffEsc(a.sku.v)}</button>` : '')
    // (12 Dec 2026, 2nd) a title over 75: each choice puts that title in the row; the safety check: put the words back / leave them out
    + (a.ttl ? (a.ttl.ch || []).map(c => ` <button type="button" class="ghost im-b" data-ff="ttlset" data-ff-k="${ffEsc(a.ttl.key)}" data-ff-v="${ffEsc(c.t)}" title="${ffEsc(c.t)} (${c.t.length})">${ffEsc(c.label)} (→ ${c.t.length})</button>`).join('')
      + (a.ttl.ch && a.ttl.ch.length ? '' : ' <span class="muted">— type a shorter title in the row (Edit)</span>') : '')
    + (a.lose ? (a.lose.back ? ` <button type="button" class="ghost im-b" data-ff="ttlback" data-ff-keys="${keys}" data-ff-w="${ffEsc(JSON.stringify(a.lose.words))}">Put ${a.lose.words.map(w => `“${ffEsc(w)}”`).join(' ')} back</button>` : '')
      + ` <button type="button" class="ghost im-b" data-ff="ttlok" data-ff-w="${ffEsc(JSON.stringify(a.lose.words))}">Leave ${a.lose.words.length > 1 ? 'them' : 'it'} out</button>` : '');
}
/** (12 Dec 2026, 2nd) "Blocked by the safety check — it would lose "X"" on a row: the listing's colour / size / shape words a row of another
 *  colour or size says its own way are no loss (never said); what is left is never without a fix — [Put “X” back] when it fits (74 at most,
 *  never a part the model's title does not have) and [Leave it out] (the words OK'd for this listing). → null (another fail), false (no
 *  warning), or { msg, act } */
function ffSafeAct(r, f, cx) {
  const B = typeof LR_BLOCKED === 'string' ? LR_BLOCKED : 'Blocked by the safety check';
  if (!String(f).startsWith(B)) return null;
  const old = String((cx && cx.row && cx.row.title) || CL.title || CL.srcTitle || '');
  const ow = old.split(/\s+/).map(w => w.replace(/[^\p{L}\p{N}%.]/gu, '')).filter(Boolean);
  const cased = w => ow.find(x => x.toLowerCase() === w.toLowerCase()) || w;
  const toks = s => String(s || '').toLowerCase().split(/[^\p{L}\p{N}.]+/u).filter(Boolean);
  const mine = new Set(toks(r.colour).concat(toks(r.size), toks(r.shape)));
  const swapped = new Set();
  if (r.colour && CL.colour && r.colour.toLowerCase() !== String(CL.colour).toLowerCase()) toks(CL.colour).forEach(w => swapped.add(w));
  if (r.size && CL.size && r.size !== CL.size) { toks(CL.size).forEach(w => swapped.add(w)); (String(CL.size).match(/\d+(?:\.\d+)?/g) || []).forEach(w => swapped.add(w)); ['square', 'rectangle', 'rectangular', 'oblong', 'round', 'oval', 'inch', 'inches', 'in', 'cm'].forEach(w => swapped.add(w)); }
  const words = [...String(f).matchAll(/"([^"]+)"/g)].map(m => m[1]).filter(w => !(swapped.has(w.toLowerCase()) && !mine.has(w.toLowerCase())));
  const ok = new Set((ffS().ttlOk || []).map(w => String(w).toLowerCase()));
  const left = words.filter(w => !ok.has(w.toLowerCase())).map(cased);
  if (!left.length) return false;
  const back = ffPutBack(String(ffContent(r).title || ''), left, old, r);
  return { msg: `${B} — it would lose ${left.map(w => `"${w}"`).join(', ')}`, act: { lose: { words: left, back: back ? 1 : 0 } } };
}
// the words put back where the old title had them (after the word before them), never over 74 and never a shape / size the model has none of
function ffPutBack(title, words, old, r) {
  let t = String(title || '').replace(/\s+/g, ' ').trim();
  const P = typeof tmParts === 'function' && typeof tmModel === 'function' ? tmParts(tmModel()) : null;
  const ow = String(old || '').split(/\s+/);
  for (const w of words) {
    if (P && !P.shape && /^(?:square|rectangle|rectangular|oblong|round|oval)$/i.test(w)) return '';
    if (P && !P.size && /\d/.test(w)) return '';
    const i = ow.findIndex(x => x.replace(/[^\p{L}\p{N}%]/gu, '').toLowerCase() === w.toLowerCase());
    const prev = i > 0 ? ow[i - 1] : '', next = i >= 0 && i < ow.length - 1 ? ow[i + 1] : '';
    const ws = t.split(' '), low = ws.map(x => x.toLowerCase());
    const at = prev ? low.indexOf(prev.toLowerCase()) : -1, nx = next ? low.indexOf(next.toLowerCase()) : -1;
    if (at >= 0) ws.splice(at + 1, 0, w); else if (nx >= 0) ws.splice(nx, 0, w); else ws.push(w);
    t = ws.join(' ');
  }
  void r;
  return t.length <= (typeof TM_MAX === 'number' ? TM_MAX : 74) ? t : '';
}
function ffWarnFix(act, d) {
  const s = ffS(), rows = ffRows();
  const F = { Bullets: 'bullets', Description: 'desc', 'Item Highlights': 'hl', Title: 'title' };
  let ks = [];
  try { ks = JSON.parse(d.ffKeys || '[]'); } catch (e) { ks = [d.ffKeys]; }
  (Array.isArray(ks) ? ks : [ks]).filter(Boolean).forEach(k => {
    const r = rows.find(x => x.key === k);
    if (!r) return;
    const c = ffContent(r), o = s.over[k] = Object.assign({}, s.over[k]);
    const f = act === 'drop' ? d.ffF : F[d.ffF] || 'bullets', i = Number(d.ffI);
    const cut = t => { let x = String(t || ''); JSON.parse(d.ffS || '[]').forEach(sen => { x = x.split(sen).join(''); }); return x.replace(/[ \t]{2,}/g, ' ').replace(/\s+([.,;])/g, '$1').trim(); };
    const fix = t => (act === 'drop' ? cut(t) : typeof cpySeasonFix === 'function' ? cpySeasonFix(t, f === 'title' ? { title: true } : {}).text : t);
    if (f === 'bullets') o.bullets = (c.bullets || []).map((b, j) => (act === 'seasonfix' || j === i ? fix(b) : b)).filter(Boolean);
    else o[f] = fix(c[f]);
  });
  FF.memo.k = ''; FF.cmemo.clear(); ffDraftSoon();
}
function ffTitleAct(act, d) {
  const s = ffS();
  let ws = [];
  try { ws = JSON.parse(d.ffW || '[]'); } catch (e) { ws = []; }
  if (act === 'ttlok') s.ttlOk = [...new Set((s.ttlOk || []).concat(ws))];
  else if (act === 'ttlset') { const k = d.ffK; if (k && d.ffV) s.over[k] = Object.assign({}, s.over[k], { title: d.ffV }); }
  else {
    let ks = [];
    try { ks = JSON.parse(d.ffKeys || '[]'); } catch (e) { ks = [d.ffKeys]; }
    const old = (() => { try { const c = clCtx(); return (c && c.row && c.row.title) || CL.title || CL.srcTitle || ''; } catch (e) { return CL.title || CL.srcTitle || ''; } })();
    (Array.isArray(ks) ? ks : [ks]).filter(Boolean).forEach(k => {
      const r = ffRows().find(x => x.key === k);
      if (!r) return;
      const t = ffPutBack(String(ffContent(r).title || ''), ws, old, r);
      if (t) s.over[k] = Object.assign({}, s.over[k], { title: t });
    });
  }
  FF.memo.k = ''; FF.cmemo.clear(); ffDraftSoon();
}
/** An imported row's own checks (stock-import.js): the file's flags (never fixed silently), Full Update on a listing Amazon has, a title
 *  nobody has, a parent SKU not known. */
function ffImpCheck(r, E, W) {
  (typeof sfFlags === 'function' ? sfFlags(r) : []).forEach(x => { if (x.sev === 'err' && !/times \(rows/.test(x.msg)) E(r, 'File', x.msg); else if (x.sev === 'warn') W(r, 'Size', x.msg); });
  if (r.asin && r.action === 'full') W(r, 'Listing Action', `Full Update on ${r.asin}: it REPLACES the whole listing on Amazon — anything this file leaves empty (attributes not in the cache) is wiped. Use Partial Update unless you mean it.`);
  const now = typeof sfNow === 'function' ? sfNow(r) : null;
  if (now && typeof sfWrite === 'function' && sfWrite(r, 'title') && !String(ffContent(r).title || '').trim()) E(r, 'Title', now.title ? 'No new title written — keep Amazon\'s, or prepare the text in Step 2' : 'No title — Amazon has none for this SKU and none is written yet: prepare the text in Step 2');
  if (r.pasin && typeof sfParentSku === 'function' && !sfParentSku(r)) W(r, 'Parent', `Parent ASIN ${r.pasin}: its parent SKU is not in our listing cache — type it under "SKUs" to link the row, else ${r.action === 'full' ? 'the row is listed without its family' : 'Amazon keeps the parent it has'}`);
}
const ffCheckFresh = () => !!(FF.checked && FF.checked.k === FF.memo.k + '|' + ((FF.tpl[ffPt()] && FF.tpl[ffPt()].meta) ? FF.tpl[ffPt()].meta.at : ''));

/* ============================================================================================
 * 6. DOWNLOAD — the template's own Template sheet filled; every other sheet kept
 * ============================================================================================ */
const ffXml = s => String(s == null ? '' : s).replace(/[<>&"]/g, ch => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[ch])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
// A zip of [{ name, data (bytes) }], each deflated when the browser can (CompressionStream), else stored.
async function ffZip(entries) {
  const u16 = n => [n & 0xFF, (n >>> 8) & 0xFF];
  const u32 = n => [n & 0xFF, (n >>> 8) & 0xFF, (n >>> 16) & 0xFF, (n >>> 24) & 0xFF];
  const enc = new TextEncoder();
  const crc32 = typeof lcCrc32 === 'function' ? lcCrc32 : null;
  const deflate = async b => { if (typeof CompressionStream === 'undefined') return null; return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); };
  const parts = [], central = [];
  let offset = 0;
  for (const e of entries) {
    const name = enc.encode(e.name), data = e.data instanceof Uint8Array ? e.data : enc.encode(String(e.data));
    const crc = crc32(data);
    const z = data.length > 64 ? await deflate(data) : null;
    const method = z && z.length < data.length ? 8 : 0, body = method ? z : data;
    const head = [].concat(u32(0x04034b50), u16(20), u16(0x0800), u16(method), u16(0), u16(0x21), u32(crc), u32(body.length), u32(data.length), u16(name.length), u16(0));
    parts.push(new Uint8Array(head), name, body);
    central.push(new Uint8Array([].concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(method), u16(0), u16(0x21), u32(crc), u32(body.length), u32(data.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset))), name);
    offset += head.length + name.length + body.length;
  }
  const cd = central.reduce((a, p) => a + p.length, 0);
  const all = parts.concat(central, [new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(entries.length), u16(entries.length), u32(cd), u32(offset), u16(0)))]);
  const out = new Uint8Array(all.reduce((a, p) => a + p.length, 0));
  let pos = 0;
  all.forEach(p => { out.set(p, pos); pos += p.length; });
  return out;
}
/** The output rows (parent first) as cells aligned to the template's columns. */
function ffMatrix(tpl) {
  const rows = ffRows(), plain = ffAttrPlain();
  return rows.map(r => ffCells(r, tpl, plain, ffParentOf(rows)));
}
// The numbers the template takes as numbers (price, quantity); every other cell as text.
const ffIsNum = (col, v) => (/^(price|qty)$/.test(ffConcept(col.name).k) || ffB2bCol(col) || /minimum_seller_allowed_price/.test(ffBare(col.name).toLowerCase())) && /^\d+(\.\d+)?$/.test(String(v));
/** The filled workbook: → { bytes, name, rows } (bytes: the .xlsx). Nothing sent. */
async function ffBuildXlsx() {
  const pt = ffPt(), tpl = FF.tpl[pt], src = FF.bytes[pt];
  if (!tpl || !src) throw new Error('No template for ' + pt);
  const files = await ffUnzip(src);
  const matrix = ffMatrix(tpl);
  let xml = ffText(files[tpl.path]);
  const keep = [];
  const sd = xml.match(/<sheetData\b[^>]*>([\s\S]*?)<\/sheetData>|<sheetData\b[^>]*\/>/);
  if (sd && sd[1]) for (const rm of sd[1].matchAll(/<row\b([^>]*?)(?:\/>|>[\s\S]*?<\/row>)/g)) { const r = Number((rm[1].match(/\br="(\d+)"/) || [])[1]); if (r && r < tpl.dataStart) keep.push(rm[0]); }
  const lastCol = Math.max(...tpl.cols.map(c => c.i));
  const ours = matrix.map((cells, k) => {
    const r = tpl.dataStart + k;
    return `<row r="${r}">` + tpl.cols.map((col, j) => { const v = cells[j]; if (v === '' || v == null) return ''; const ref = ffColName(col.i) + r;
      return ffIsNum(col, v) ? `<c r="${ref}"><v>${Number(v)}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${ffXml(v)}</t></is></c>`; }).join('') + '</row>';
  });
  const body = `<sheetData>${keep.join('')}${ours.join('')}</sheetData>`;
  xml = sd ? xml.replace(sd[0], () => body) : xml.replace('</worksheet>', body + '</worksheet>');
  xml = xml.replace(/<dimension\b[^>]*\/>/, `<dimension ref="A1:${ffColName(lastCol)}${tpl.dataStart + matrix.length - 1}"/>`);
  const out = Object.assign({}, files, { [tpl.path]: new TextEncoder().encode(xml) });
  // Everything else stays as it was — row 1 (its settings), the example row, every other sheet, the macros (an .xlsm stays an .xlsm).
  // Only the calculation chain loses the Template cells we replaced (else Excel asks to repair the file); none left → it goes.
  const cc = out['xl/calcChain.xml'] ? ffText(out['xl/calcChain.xml']) : '';
  if (cc) {
    const sheetNo = ffBook(files).sheets.findIndex(x => x.path === tpl.path) + 1;
    let cur = 0, gone = 0;
    const kept = cc.replace(/<c\b([^>]*?)\/>/g, (m, a) => { const i = Number((a.match(/\bi="(\d+)"/) || [])[1]); if (i) cur = i; const r = Number((a.match(/\br="[A-Z]+(\d+)"/) || [])[1]); if (cur === sheetNo && r >= tpl.dataStart) { gone++; return ''; } return m; });
    if (gone && !/<c\b/.test(kept)) {
      delete out['xl/calcChain.xml'];
      out['[Content_Types].xml'] = new TextEncoder().encode(ffText(out['[Content_Types].xml']).replace(/<Override\b[^>]*PartName="\/xl\/calcChain\.xml"[^>]*\/>/g, ''));
      const relsName = 'xl/_rels/workbook.xml.rels';
      if (out[relsName]) out[relsName] = new TextEncoder().encode(ffText(out[relsName]).replace(/<Relationship\b[^>]*Target="[^"]*calcChain[^"]*"[^>]*\/>/g, ''));
    } else if (gone) out['xl/calcChain.xml'] = new TextEncoder().encode(kept);
  }
  const bytes = await ffZip(Object.keys(out).map(name => ({ name, data: out[name] })));
  return { bytes, name: ffFileName(tpl.xlsm ? 'xlsm' : 'xlsx'), rows: matrix.length, xlsm: !!tpl.xlsm };
}
/** The red cells of a downloaded file, read the way Excel does: its own conditional formatting, row by row (our rows from the data row on).
 *  → { red: [{ r (the sheet row), sku, label }], partial (red cells on Edit (Partial Update) rows — Amazon keeps its values),
 *    other (red cells in another marketplace's columns, BR / MX — we sell in the US only) } */
async function ffRedCellsOfFile(bytes) {
  const t = await ffParseTemplate(bytes, 'file.xlsm');
  if (!t.ok || !t.cf) return { red: [], partial: 0, rules: false };
  const files = await ffUnzip(bytes);
  const rows = ffRowsOf(ffText(files[t.path]), ffShared(files)).filter(r => r.r >= t.dataStart && r.cells.some(v => String(v || '').trim()));
  const act = t.cols.find(c => ffConcept(c.name).k === 'action'), sku = t.cols.find(c => ffConcept(c.name).k === 'sku');
  const out = { red: [], partial: 0, other: 0, rules: true }, oth = ffOtherMkt(t);
  rows.forEach(r => {
    const vals = {};
    t.cols.forEach(c => { vals[c.i] = r.cells[c.i] == null ? '' : String(r.cells[c.i]); });
    const reds = ffRedCells(t, vals).filter(x => !ffHandCols(t).has(x.i));
    if (act && /partial/i.test(vals[act.i])) { out.partial += reds.length; return; }
    out.other += reds.filter(x => oth.has(x.i)).length;
    reds.filter(x => !oth.has(x.i)).forEach(x => out.red.push({ r: r.r, sku: sku ? vals[sku.i] : '', label: (t.cols.find(c => c.i === x.i) || {}).label || '' }));
  });
  return out;
}
/** The tab-delimited .txt: the template's header rows as they are, then the rows. */
function ffBuildTxt() {
  const tpl = FF.tpl[ffPt()];
  if (!tpl) throw new Error('No template');
  const width = Math.max(...tpl.cols.map(c => c.i)) + 1;
  const clean = v => String(v == null ? '' : v).replace(/[\t\r\n]+/g, ' ');
  const lines = tpl.head.map(r => Array.from({ length: width }, (x, i) => clean(r[i])).join('\t'));
  ffMatrix(tpl).forEach(cells => { const line = Array(width).fill(''); tpl.cols.forEach((col, j) => { line[col.i] = clean(cells[j]); }); lines.push(line.join('\t')); });
  return { text: lines.join('\r\n') + '\r\n', name: ffFileName('txt') };
}
const ffFileName = ext => `${(ffPt() || 'listing').toLowerCase()}-${(ffS().design || ffS().prefix || 'new').replace(/[^A-Za-z0-9_-]+/g, '') || 'new'}-${new Date().toISOString().slice(0, 10)}.${ext}`;
/** Download (a click): NEVER BLOCKED (14 Dec 2026) — the rows are checked first and the file is made even with errors, said with it ("Download
 *  anyway — N errors" on the button). Nothing is sent anywhere — a file for Seller Central → Add Products via Upload. */
async function ffDownload(kind) {
  const chk = ffCheckFresh() ? FF.checked : ffCheck();
  const nErr = chk.errs.length;
  let blob, name, built = null;
  try {
    if (kind === 'txt') { const t = ffBuildTxt(); blob = new Blob([t.text], { type: 'text/plain;charset=utf-8' }); name = t.name; }
    else { const x = await ffBuildXlsx(); built = x.bytes; blob = new Blob([x.bytes], { type: x.xlsm ? 'application/vnd.ms-excel.sheet.macroEnabled.12' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }); name = x.name; }
  } catch (e) { FF.msg = 'Could not build the file: ' + String((e && e.message) || e); ffRedraw(); return null; }
  if (typeof document !== 'undefined' && document.createElement && typeof URL !== 'undefined' && URL.createObjectURL) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; if (a.click) a.click();
    setTimeout(() => { try { URL.revokeObjectURL(a.href); } catch (e) { /* gone */ } }, 4000);
  }
  // the file itself read again the way Excel reads it: its red cells
  let redLine = '';
  if (kind !== 'txt' && built) { try { const rc = await ffRedCellsOfFile(built); if (rc.rules) redLine = ` The file: ${rc.red.length} red cell${rc.red.length === 1 ? '' : 's'} (read like Excel)${rc.partial ? `, ${rc.partial} on Partial-update rows (Amazon keeps its values)` : ''}${rc.other ? `, ${rc.other} in BR / MX columns (US only)` : ''}.`; } catch (e) { /* the download stands */ } }
  // (4 Dec 2026, format) a product type the brand had never listed: this file's format becomes the brand + type style (listing-copy.js)
  let first = false;
  try { first = typeof cpyFmtSaveFirst === 'function' ? await cpyFmtSaveFirst() : false; } catch (e) { first = false; }
  FF.msg = `Downloaded ${name} — ${chk.rows} rows${nErr ? `, ${nErr} error${nErr === 1 ? '' : 's'} still in it (downloaded anyway)` : ''}${chk.warns.length ? `, ${chk.warns.length} warning${chk.warns.length === 1 ? '' : 's'}` : ''}.${redLine} Upload it in Seller Central → Add Products via Upload. Nothing was sent by Sellora.${first ? ` Its format is now the ${CL.brandName || 'brand'} · ${typeof cnProductOf === 'function' ? cnProductOf(CL.pt) : CL.pt} style for the team.` : ''}`;
  ffRedraw();
  return { name, blob };
}

/* ============================================================================================
 * 7. THE DRAFT — with Create Listing's (this browser) and shared per person
 * ============================================================================================ */
const ffMe = () => String((typeof ME !== 'undefined' && ME && ME.email) || 'me').toLowerCase();
function ffDraftSoon() {
  if (typeof clDraftSoon === 'function') clDraftSoon();
  clearTimeout(FF.saveT);
  FF.saveT = setTimeout(ffDraftSave, 1500);
}
async function ffDraftSave() {
  const s = ffS();
  s.savedAt = Date.now();
  if (ffTest() || typeof setDoc !== 'function') return false;
  try { await setDoc(doc(db, 'history', ffDocId('ffdraft', ffMe())), { kind: 'ffdraft', by: ffMe(), at: s.savedAt, pt: ffPt(), brand: CL.brand, ff: JSON.parse(JSON.stringify(s)) }); FF.draftAt = s.savedAt; return true; } catch (e) { return false; }
}
/** This person's shared draft, when this browser has none (or an older one) for the same product type. */
async function ffDraftLoad() {
  if (FF.draftLoaded || ffTest() || typeof getDoc !== 'function') return null;
  FF.draftLoaded = true;
  try {
    const d = await getDoc(doc(db, 'history', ffDocId('ffdraft', ffMe())));
    const v = d && d.exists && d.exists() ? d.data() : null;
    if (v && v.ff && (!CL.ff || (CL.ff.savedAt || 0) < (v.at || 0)) && (!ffPt() || v.pt === ffPt())) { CL.ff = Object.assign(ffBlank(), v.ff); FF.draftAt = v.at; ffRedraw(); return v; }
  } catch (e) { /* this browser's draft stays */ }
  return null;
}

/* ============================================================================================
 * 8. THE CARD (under Create Listing's content)
 * ============================================================================================ */
const ffHelp = t => `<div class="cn-help muted">${t}</div>`;
const ffDate = ms => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
function ffCellsTable(rows, extra) {
  return `<div class="ff-vt" id="ffVt" style="height:${Math.min(FF_VIEW_H, (rows.length + 1) * FF_ROW_H + 2)}px" tabindex="-1">`
    + `<div class="ff-tr ff-th" style="${ffGrid(extra)}" role="row"><span>SKU</span><span>Colour</span><span>Size</span><span>Shape</span><span>Price</span><span>Qty</span><span>${ffImpOn() ? 'ASIN · Listing Action' : 'UPC'}</span>${extra.map(c => `<span title="${ffEsc(c.name)}">${ffEsc(ffB2bCol(c) ? 'Business price' : c.label || c.name)}</span>`).join('')}<span>Required</span><span>Check</span></div>`
    + `<div class="ff-tb" id="ffTb" style="height:${rows.length * FF_ROW_H}px">${ffPaintHtml(rows, extra, 0)}</div></div>`;
}
const FF_PF_TIP = 'Partial update: only the columns this file fills change on Amazon — everything else (pictures, other attributes) stays as it is. Full update: the whole listing is replaced by this row — anything left empty is removed.';
const ffImpOn = () => typeof sfRows === 'function' && sfRows().length > 0;
const ffGrid = extra => `grid-template-columns:minmax(130px,1.4fr) minmax(100px,1fr) ${ffImpOn() ? '110px' : '80px'} 80px 74px 56px ${ffImpOn() ? '200px' : '120px'}${extra.map(() => ' 120px').join('')} 96px 150px`;   // (11 Dec 2026, 2nd) Check: ✕ / ⚠ + the row's "Text ✓ / ⚠ N"
// The rows in view only (+ a few each side): the table stays fast with hundreds of rows.
function ffPaintHtml(rows, extra, top) {
  const from = Math.max(0, Math.floor(top / FF_ROW_H) - FF_PAD_ROWS), to = Math.min(rows.length, Math.ceil((top + FF_VIEW_H) / FF_ROW_H) + FF_PAD_ROWS);
  const by = new Map();
  if (FF.checked && ffCheckFresh()) { FF.checked.errs.forEach(e => { const x = by.get(e.key) || { e: 0, w: 0 }; x.e++; by.set(e.key, x); }); FF.checked.warns.forEach(e => { const x = by.get(e.key) || { e: 0, w: 0 }; x.w++; by.set(e.key, x); }); }
  const s = ffS();
  let h = '';
  for (let i = from; i < to; i++) {
    const r = rows[i], st = by.get(r.key);
    const inp = (f, v, w, ph) => `<input data-ff-cell="${ffEsc(r.key)}" data-ff-f="${f}" value="${ffEsc(v)}" placeholder="${ffEsc(ph || '')}" aria-label="${f} of ${ffEsc(r.sku)}"${f === 'sku' && r.imp ? ' readonly title="The stock file\'s SKU — never changed"' : ''}>`;
    // an imported row: its ASIN (UPDATE) and Listing Action — Partial Update unless picked; Full Update says what it does
    const impCell = () => `<span class="sf-asin">${r.asin ? `<b class="ui-mono">${ffEsc(r.asin)}</b> <select data-ff-cell="${ffEsc(r.key)}" data-ff-f="action" aria-label="Listing Action of ${ffEsc(r.sku)}" title="${ffEsc(FF_PF_TIP)}"><option value="partial"${r.action === 'partial' ? ' selected' : ''}>Partial update</option><option value="full"${r.action === 'full' ? ' selected' : ''}>Full update ⚠</option></select>` : '<span class="muted">no ASIN · new listing</span>'}</span>`;
    h += `<div class="ff-tr${r.parent ? ' is-parent' : ''}${FF.sel === r.key ? ' is-sel' : ''}" role="row" tabindex="0" data-ff-row="${ffEsc(r.key)}" data-ff-ix="${i}" style="top:${i * FF_ROW_H}px;${ffGrid(extra)}">`
      // (9 Dec 2026) the SKU cell: the box shrinks, "auto" is a small tag inside the cell — never over the Colour column
      + `<span class="ff-skuc${r.dup || r.taken || r.noCode || r.sizeAsk ? ' ff-bad' : ''}" title="${r.dup ? 'In the file more than once' : r.taken ? 'Already a listing of ours' : r.noCode ? ffEsc(`${r.colour}: add the colour code (e.g. ${r.colour} = 305)`) : r.sizeAsk ? 'How is this size written in the SKU? — answer in step 3' : r.auto ? 'Made by itself (Prefix-colour code-size) — type here to use your own' : ''}">${inp('sku', r.sku, 0, r.noCode ? 'colour code?' : r.sizeAsk ? 'size code?' : '')}${r.auto ? '<small class="muted ff-auto">auto</small>' : ''}</span>`
      + (r.parent ? `<span class="muted">Parent · variation type: ${ffEsc(ffThemeWord(ffTheme((FF.tpl[ffPt()] || { cols: [] }).cols.find(c => ffConcept(c.name).k === 'theme'))))}</span><span></span><span></span><span></span><span></span><span></span>`
        : `<span title="${ffEsc(r.colour)}">${ffEsc(r.colour)}</span><span>${ffEsc(ffSizeText(r.size))}</span><span>${ffEsc(r.shape)}</span><span>${inp('price', r.price, 0, r.amzPrice ? 'now ' + r.amzPrice : '0.00')}</span><span>${inp('qty', r.qty, 0)}</span><span>${r.imp ? impCell() : s.exempt ? '<span class="muted">exempt</span>' : inp('upc', r.upc, 0, '12 digits')}</span>`)
      + extra.map(c => (r.parent ? '<span></span>' : `<span>${c.valid && !ffCmdOnly(c) ? `<select data-ff-cell="${ffEsc(r.key)}" data-ff-f="cell:${ffEsc(c.name)}"><option value="">${ffEsc(s.fills[c.name] || '—')}</option>${c.valid.slice(0, 300).map(v => `<option${((r.over.cells || {})[c.name]) === v ? ' selected' : ''}>${ffEsc(v)}</option>`).join('')}</select>` : inp('cell:' + c.name, (r.over.cells || {})[c.name] || '', 0, s.fills[c.name] || (ffB2bCol(c) ? ffB2bOf(r) : ''))}</span>`)).join('')
      + ffNeedCell(r, rows)
      + `<span>${st ? `${st.e ? `<b class="err">✕ ${st.e}</b> ` : ''}${st.w ? `<span class="ff-warn">⚠ ${st.w}</span>` : ''}` : FF.checked && ffCheckFresh() ? '<span class="ff-ok">✓</span>' : ''}${typeof fyTagHtml === 'function' ? fyTagHtml(r, rows) : ''}${typeof rxTagHtml === 'function' ? rxTagHtml(r) : ''}</span></div>`;
  }
  return h;
}
/** An imported row in the editor: the stock file's facts, what Amazon has now (the listing cache), per text field "Keep Amazon's" / "Use the
 *  new" (Amazon's title is kept until the person picks the new one, seeing both), and the Listing Action. */
function ffImpEditorHtml(r, c) {
  const now = typeof sfNow === 'function' ? sfNow(r) : { known: false, bullets: [], imgs: [] };
  const fl = typeof sfFlags === 'function' ? sfFlags(r) : [];
  const facts = `<div class="sf-now"><div><b>Stock file</b> row ${r.line} · ${ffEsc(r.imp.sub || '')} · ${ffEsc(r.imp.size || '')}${r.asin ? ` · ASIN <span class="ui-mono">${ffEsc(r.asin)}</span>` : ''}${r.pasin ? ` · parent <span class="ui-mono">${ffEsc(r.pasin)}</span>` : ''}</div>`
    + (r.asin ? `<div><b>On Amazon now</b> ${now.known ? `${ffEsc(now.status || 'status unknown')} · ${now.price ? '$' + now.price : 'no price'} · ${now.bullets.length} bullet${now.bullets.length === 1 ? '' : 's'} · ${now.imgs.filter(Boolean).length} picture${now.imgs.filter(Boolean).length === 1 ? '' : 's'}${now.desc ? ' · description' : ' · no description'}` : 'not in our listing cache — everything typed here is written'}</div>` : '')
    + fl.filter(x => x.sev !== 'info').map(x => `<div class="${x.sev === 'err' ? 'err' : 'ff-warn'}">${x.sev === 'err' ? '✕' : '⚠'} ${ffEsc(x.msg)}</div>`).join('') + '</div>';
  const act = r.asin ? `<div class="sf-act" title="${ffEsc(FF_PF_TIP)}"><b>Listing Action</b> <span class="muted" title="${ffEsc(FF_PF_TIP)}">ⓘ</span> <label><input type="radio" name="sfAct" data-ff-cell="${ffEsc(r.key)}" data-ff-f="action" value="partial"${r.action === 'partial' ? ' checked' : ''}> Partial update — only the filled columns change (recommended)</label>`
    + `<label><input type="radio" name="sfAct" data-ff-cell="${ffEsc(r.key)}" data-ff-f="action" value="full"${r.action === 'full' ? ' checked' : ''}> Full update</label>`
    + (r.action === 'full' ? '<div class="err">⚠ Full update REPLACES the whole listing: attributes this file leaves empty are wiped on Amazon. Amazon\'s own pictures and kept text are written back, but attributes Sellora has not read are not.</div>' : '') + '</div>' : '';
  // Amazon's own text judged by the same house-style rules: "already correct" is said, and it stays (never rewritten for nothing)
  const judge = f => {
    if (f === 'bullets') { const nb = now.bullets.length; return nb >= 5 ? { ok: true, why: `${nb} bullet points on Amazon — already enough` } : { ok: false, why: `only ${nb} bullet point${nb === 1 ? '' : 's'} on Amazon (5 or more)` }; }
    if (f !== 'title' || !now.title || typeof aiCheck !== 'function' || typeof clCtx !== 'function') return null;
    try { let cx = clCtx(); cx = Object.assign({}, cx, { now: Object.assign({}, cx.now, { title: '' }) }); const fails = aiCheck(cx, 'title', now.title).fails || []; return fails.length ? { ok: false, why: 'house style: ' + fails.slice(0, 3).join('; ') } : { ok: true, why: 'Amazon\'s title already passes our house style' }; } catch (e) { return null; }
  };
  const pick = f => {
    const write = typeof sfWrite === 'function' && sfWrite(r, f);
    const jd = r.asin ? judge(f) : null;
    const has = f === 'bullets' ? now.bullets.length > 0 : !!String(now[f] || '').trim();
    if (!r.asin || !has) return `<div class="sf-pick"><b>${SF_TEXT_NAME[f]}</b> <span class="muted">${r.asin ? 'Amazon has none — the new one is written' : 'new listing'}</span></div>`;
    const old = f === 'bullets' ? now.bullets.join(' · ') : now[f];
    return `<div class="sf-pick${write ? ' is-new' : ''}"><b>${SF_TEXT_NAME[f]}</b>${jd ? ` <span class="${jd.ok ? 'ff-ok' : 'ff-warn'}" data-sf-judge>${jd.ok ? '✓ already correct' : '⚠'} — ${ffEsc(jd.why)}${jd.ok && !write ? ' — kept' : ''}</span>` : ''} <span class="sf-seg"><button type="button" class="${write ? 'ghost im-b' : 'sp-main'}" data-ff="use" data-ff-f="${f}" data-ff-v="keep">Keep Amazon's</button><button type="button" class="${write ? 'sp-main' : 'ghost im-b'}" data-ff="use" data-ff-f="${f}" data-ff-v="new">Use the new</button></span>`
      + (f === 'title' ? `<div class="sf-ov"><small>Amazon now</small><p>${ffEsc(old)}</p><small>New</small><p>${ffEsc(c.title || '— none written yet (Step 2) —')}</p></div>` : `<div class="muted sf-old">Amazon now: ${ffEsc(String(old).slice(0, 160))}${String(old).length > 160 ? '…' : ''}</div>`) + '</div>';
  };
  const pics = r.asin && now.imgs.filter(Boolean).length ? `<div class="sf-pics" data-sf-pics>${now.imgs.map((u, k) => (u ? `<img src="${ffEsc(u)}" alt="${k ? 'picture ' + k : 'main picture'}" loading="lazy" referrerpolicy="no-referrer">` : '')).join('')}</div>` : (r.asin && now.known ? '<div class="err" style="font-size:12px">No picture on Amazon — add them in the Image Manager</div>' : '');
  return facts + pics + act + (r.asin ? `<div class="sf-picks">${SF_TEXT.map(pick).join('')}</div>` : '');
}
// "10/10 · 7/7 ✓" for a row (the words in its title); a Partial Update: "Partial"
function ffNeedCell(r, rows) {
  let n = null;
  try { n = ffNeedOf(r, rows); } catch (e) { n = null; }
  if (!n) return '<span></span>';
  if (n.partial) return `<span class="muted ff-need" title="${ffEsc(ffNeedWords(n))}">Partial</span>`;
  const miss = n.req[2].concat(n.cond[2]);
  return `<span class="ff-need${ffNeedDone(n) ? ' is-done' : ''}" title="${ffEsc(ffNeedWords(n) + (miss.length ? ' — missing: ' + miss.join(', ') : ''))}">${n.req[0]}/${n.req[1]} · ${n.cond[0]}/${n.cond[1]}${ffNeedDone(n) ? ' ✓' : ''}</span>`;
}
/** The open row: "Required 10/10 · Conditionally required 9/9 ✓" (or what is missing) and, folded, every column Amazon asks of it —
 *  its value and where it came from (step 2, the stock file, Amazon, our default …), a missing one in red with "Apply default" where safe. */
function ffNeedPanelHtml(r, rows) {
  const tpl = FF.tpl[ffPt()];
  if (!tpl) return '';
  let n = null, list = [];
  try {
    const ps = ffParentOf(rows);
    const cells = ffCells(r, tpl, ffAttrPlain(), ps), x = ffNeedX(r, ps, tpl, cells);
    n = ffNeedCount(r, tpl, cells, x);
    list = tpl.cols.map((c, j) => { const cc = ffConcept(c.name), need = ffNeed(r, c, cc, x); return need ? { c, cc, need, v: cells[j] } : null; }).filter(Boolean);
  } catch (e) { return ''; }
  const miss = n.req[2].map(l => 'Required: ' + l).concat(n.cond[2].map(l => 'Conditionally required: ' + l));
  const line = `<div class="ff-need-line${ffNeedDone(n) ? ' is-done' : ''}" data-ff-need>${ffEsc(ffNeedWords(n))}${miss.length ? ` — missing: ${ffEsc(miss.join(', '))}` : ''}</div>`;
  if (n.partial || !list.length) return line;
  const item = o => {
    const has = String(o.v || '').trim() || (o.cc.k === 'upc' && o.need === 'cond');
    const safe = has ? null : ffSafeOf(o.c, o.cc);
    const ownV = ((r.over || {}).cells || {})[o.c.name];
    const own = !o.cc.k ? ` <input class="ff-own" data-ff-cell="${ffEsc(r.key)}" data-ff-f="cell:${ffEsc(o.c.name)}" value="${ffEsc(ownV || '')}" placeholder="this row only" aria-label="${ffEsc(o.c.label || o.c.name)} of ${ffEsc(r.sku)}">${ownV != null && ownV !== '' ? ` <button type="button" class="ghost im-b ff-undo" tabindex="-1" data-ff="undoover" data-ff-f="cell:${ffEsc(o.c.name)}">Undo my edit</button>` : ''}` : '';
    return `<li class="${has ? '' : 'err'}"><b>${ffEsc(o.c.label || o.c.name)}</b> <small class="muted">${o.need === 'req' ? 'required' : 'conditionally required'}</small>${own} — ${has ? `${ffEsc(String(o.v).slice(0, 90))}${String(o.v).length > 90 ? '…' : ''} <small class="muted">· ${ffEsc(ffSrcOf(r, o.c, o.cc, o.v))}</small>` : '<span class="cw-fill">fill this</span>'}`
      + (safe ? ` <button type="button" class="ghost im-b" data-ff="${safe.fulfil ? 'fulfil' : 'applydef'}" data-ff-c="${ffEsc(o.c.name)}" data-ff-v="${ffEsc(safe.v)}">Apply default: ${ffEsc(safe.how)}</button>` : '') + '</li>';
  };
  return line + `<details class="ff-asked"${miss.length ? ' open' : ''}><summary>What Amazon asks of this row (${list.length})</summary><ul>${list.map(item).join('')}</ul></details>`;
}
// The open row: its text (an override per field) and its problems.
function ffEditorHtml(rows) {
  const r = rows.find(x => x.key === FF.sel);
  if (!r) return '';
  const c = ffContent(r);
  const probs = FF.checked && ffCheckFresh() ? FF.checked.errs.filter(e => e.key === r.key).map(e => `<li class="err">✕ ${ffEsc(e.msg)}</li>`).concat(FF.checked.warns.filter(e => e.key === r.key).map(e => `<li class="ff-warn">⚠ ${ffEsc(e.msg)}</li>`)) : [];
  const ta = (f, v, rowsN) => `<textarea data-ff-over="${f}" rows="${rowsN}" style="width:100%">${ffEsc(v)}</textarea>`;
  // (14 Dec 2026) a field changed by hand on this row: "Undo my edit" puts the chosen (automatic) text back
  const mine = f => (r.over && r.over[f] != null ? ` <button type="button" class="ghost im-b ff-undo" tabindex="-1" data-ff="undoover" data-ff-f="${f}">Undo my edit</button>` : '');
  return `<div class="ff-ed" id="ffEd"><div class="ff-ed-h"><b>${ffEsc(r.sku)}</b> <span class="muted">${r.parent ? 'the parent row' : ffEsc(r.colour + ' · ' + ffSizeText(r.size) + ' · ' + r.shape)}</span>`
    + `<span style="margin-left:auto;display:flex;gap:6px"><button type="button" class="ghost im-b" data-ff="reset"${r.over && Object.keys(r.over).length ? '' : ' disabled'}>Back to the chosen content</button><button type="button" class="ghost im-b" data-ff="close">Close</button></span></div>`
    + ffNeedPanelHtml(r, rows)
    + (typeof pmRowHtml === 'function' ? pmRowHtml(r) : '')                  // (5 Dec 2026) how THIS row is made, only if it differs
    + (typeof fyRowHtml === 'function' ? fyRowHtml(r, rows) : '')            // its family format, the heading question, Compare with siblings
    + (probs.length ? `<ul class="ff-probs">${probs.join('')}</ul>` : '')
    + (r.imp ? ffImpEditorHtml(r, c) : '')
    + (c.fixed && c.fixed.length ? `<p class="ai-clean ai-fixed">Fixed for this row: ${c.fixed.map(ffEsc).join(' · ')}</p>` : '')
    + `<label>Title <span class="muted">${c.title.length} characters</span>${mine('title')}${ta('title', c.title, 2)}</label>`
    + (r.parent ? '' : `<label>Bullet points <span class="muted">one per line</span>${mine('bullets')}${ta('bullets', c.bullets.join('\n'), 5)}</label><label>Description${mine('desc')}${ta('desc', c.desc, 3)}</label><label>Search terms${mine('kw')}${ta('kw', c.kw, 2)}</label><label>Item Highlights${mine('hl')}${ta('hl', c.hl, 1)}</label>`)
    + '</div>';
}
/** The whole card. */
function ffHtml(o) {
  o = o || {};
  if (!CL.pt) return '';
  if (!o.wizard && typeof clWizardOn === 'function' && clWizardOn()) return '';
  const s = ffS(), pt = ffPt(), tpl = FF.tpl[pt];
  if (!tpl && !FF.loading[pt]) ffTemplateLoad(pt);
  const rows = ffRows(), extra = ffExtraCols(tpl);
  const fillF = tpl && tpl.cf ? ffFillCols(tpl, rows) : null;
  const fillPanel = fillF ? ffFillAllHtml(tpl, rows, fillF) : '';        // "Fill for all rows": the top of step 3, always there
  const nKids = rows.filter(r => !r.parent).length, dups = rows.filter(r => r.dup || r.taken).length;
  const tplLine = tpl ? `<b>Amazon template for ${ffEsc(pt)}</b> — template from ${ffDate((tpl.meta && tpl.meta.at) || Date.now())}${tpl.meta && tpl.meta.file ? ` (${ffEsc(tpl.meta.file)})` : ''}: ${tpl.cols.length} columns, ${tpl.nReq} required, ${tpl.nValid} with a list of values`
    : FF.loading[pt] ? `<span class="spin"></span> Looking for the saved template of ${ffEsc(pt)}…` : `<b>No template for ${ffEsc(pt)} yet</b>`;
  const step1 = `<div class="cn-step"><div class="cn-sh">1 · Amazon's template</div>${ffHelp('Seller Central → Catalog → Add Products via Upload → download the template for this category (.xlsm or .xlsx) and upload it here once — the whole team uses it for this product type.')}`
    + `<div class="cn-row">${tplLine} <label class="ghost im-b ff-file">${tpl ? 'Replace' : 'Upload template'}<input type="file" accept=".xlsm,.xlsx" data-ff-file="1" hidden></label></div></div>`;
  // (11 Dec 2026) Colour + size blocks: only the sizes a row has
  const sizes = typeof bkOn === 'function' && bkOn() ? bkSizesUsed() : ffSizes(s.sizes);
  const inp = (k, v, ph, w) => `<input data-ff-in="${k}" value="${ffEsc(v)}" placeholder="${ffEsc(ph)}" style="width:${w}px">`;
  const listed = (l, w) => l.length ? `${l.length} ${w}${l.length === 1 ? '' : 's'}: ${ffEsc(l.slice(0, 8).join(', '))}${l.length > 8 ? ' …' : ''}` : `no ${w}s yet`;
  const step2w = `<div class="cn-step"><div class="cn-sh">Prices and stock</div>${ffHelp(`${listed(ffColours(s.colours).map(c => c.colour), 'colour')} · ${listed(sizes.map(ffItemText), 'size')} — change them in step 2.`)}`
    + `<div><div class="ff-prices">${sizes.map(z => `<label><span>${ffEsc(ffItemText(z))}</span><input data-ff-price="${ffEsc(z.toLowerCase())}" value="${ffEsc(s.price[z.toLowerCase()] || '')}" placeholder="${ffEsc(CL.price || '0.00')}" style="width:70px"></label>`).join('') || '<span class="muted">sizes first (step 2)</span>'}</div>`
    + `<div class="cn-row"><label>Fulfilment <select data-ff-in="fulfil"><option value="">— choose —</option><option value="FBA"${ffFulfil() === 'FBA' ? ' selected' : ''}>FBA — Amazon ships</option><option value="FBM"${ffFulfil() === 'FBM' ? ' selected' : ''}>FBM — we ship</option></select></label>${ffFulfil() ? '' : (ffFulfilOurs() ? ` <button type="button" class="ghost im-b" data-ff="fulfil" data-ff-v="${ffFulfilOurs()}">Apply default: ${ffFulfilOurs()} (most of our ${ffEsc(CL.brandName || CL.brand)} listings)</button>` : ' <span class="cw-fill">fill this</span>')}`
    + `${ffFulfil() === 'FBM' ? `<label>Quantity ${inp('qty', s.qty, '0', 60)}</label>` : ''}<label class="ff-chk"><input type="checkbox" data-ff-in="exempt"${s.exempt ? ' checked' : ''}> No UPC (GTIN-exempt)</label></div></div></div>`;
  const step2 = `<div class="cn-step"><div class="cn-sh">2 · Colours × sizes</div>${ffHelp('One colour per line ("Natural Sage = 305" gives it its own design code for {DESIGN}); one size per line — kept exactly as typed.')}`
    + `<div class="ff-grid"><label>Colours<textarea data-ff-in="colours" rows="4" placeholder="Natural Sage = 305&#10;Indigo = 306">${ffEsc(s.colours)}</textarea></label><label>Sizes<textarea data-ff-in="sizes" rows="4" placeholder="120x80&#10;90x60&#10;70 Round">${ffEsc(s.sizes)}</textarea></label>`
    + `<div><label>Price per size (US $)</label><div class="ff-prices">${sizes.map(z => `<label><span>${ffEsc(z)}</span><input data-ff-price="${ffEsc(z.toLowerCase())}" value="${ffEsc(s.price[z.toLowerCase()] || '')}" placeholder="${ffEsc(CL.price || '0.00')}" style="width:70px"></label>`).join('') || '<span class="muted">sizes first</span>'}</div>`
    + `<div class="cn-row"><label>Quantity ${inp('qty', s.qty, '0', 60)}</label><label class="ff-chk"><input type="checkbox" data-ff-in="exempt"${s.exempt ? ' checked' : ''}> No UPC (GTIN-exempt)</label></div></div></div></div>`;
  const prev = rows.slice(0, 3).map(r => r.sku).filter(Boolean).join(' · ');
  const kidRows = rows.filter(r => !r.parent && !r.imp), hasPar = rows.some(r => r.parent && !r.imp), parRow = rows.find(r => r.parent && !r.imp);
  // (2 Dec 2026, the team) child SKUs made by themselves ({PREFIX}-{COLOR_CODE}-{SMALL}{BIG}, "auto"); one typed for a row wins; the parent
  // SKU only asked, never part of a child's
  const autoTag = '<small class="muted ff-auto" title="Made by itself: prefix + colour code, then -size (RTC305-60140)">auto</small>';
  const codeMiss = r => `<span class="err">${ffEsc(r.colour)}: add the colour code (e.g. ${ffEsc(r.colour)} = 305)</span>`;
  const order = kidRows.map((r, i) => `<li>${i + 1}. ${ffEsc([r.colour, ffSizeText(r.size)].filter(Boolean).join(' · ') || 'row ' + (i + 1))} — ${r.sku ? `<span class="ui-mono">${ffEsc(r.sku)}</span>${r.auto ? ' ' + autoTag : ''}${r.newForm ? ' ' + ffUseSkuHtml(r.key, r.newForm) : ''}` : r.noCode ? codeMiss(r) : r.sizeAsk ? `<span class="err">answer “How should ${ffEsc(typeof skzShort === 'function' ? skzShort(r.size) : r.size)} be written in the SKU?” above</span>` : '<span class="cw-fill">type its SKU</span>'}</li>`).join('')
    // (11 Dec 2026) a colour + size the family already has: greyed, not a row
    + (FF.memo.skipped || []).map(x => `<li class="bk-skipli" data-bk-skiprow>— ${ffEsc([x.c.colour, ffSizeText(x.z)].filter(Boolean).join(' · '))} — already in the family <span class="ui-mono">(${ffEsc(x.m.sku)})</span>, skipped</li>`).join('');
  const pfx = ffPrefixDef();
  // (3 Dec 2026) on screen: the Parent SKU box and the rows with their automatic SKUs; Prefix, Round sizes and Your own SKUs folded under
  // "Change SKUs (advanced)" — open by itself when a child has no SKU (no prefix)
  const advOpen = (FF.open || {}).adv || kidRows.some(r => !r.sku && !r.noCode && !r.sizeAsk);
  // (9 Dec 2026) every SKU box: its label ABOVE it, left-aligned (.ff-skf) — nothing floats, a long help line never pushes a box aside.
  // Round sizes only when a row has a round size (a tablecloth's diameter code); the Starting SKU (+ Apply) beside the Parent SKU.
  // (14 Dec 2026) …only when a row's size IS written in its codes (the Copy-from SKU, its family or the answer chosen writes them so)
  const hasRound = kidRows.some(r => (typeof skzOf === 'function' ? skzOf(r.size).table : ffRoundCodeOf(r.size) && (!ffPt() || FF_ROUND_PT.test(ffPt()))));
  const sq = ffSeqPreview(s.startSku, 0);
  const field = (label, sub, box, after, attrs) => `<div class="ff-skf"${attrs || ''}><span class="ff-skf-l">${label}${sub ? ` <small class="muted">${sub}</small>` : ''}</span>${box}${after || ''}</div>`;
  const step3 = `<div class="cn-step"><div class="cn-sh">3 · SKUs</div><div class="ff-sk-grid" data-ff-skgrid>`
    + (typeof fpStep3Html === 'function' ? fpStep3Html() : '')
    + (typeof skpLineHtml === 'function' ? skpLineHtml(rows) : '')                 // (12 Dec 2026, 3rd) the family's SKU pattern (sku-pattern.js)
    + (typeof skzAskHtml === 'function' ? skzAskHtml(rows) : '')                   // (14 Dec 2026) "How should 90 Round be written in the SKU?" (sku-size.js)
    + (typeof tmWhyHtml === 'function' ? tmWhyHtml() : '')                         // (12 Dec 2026) the model every row's text copies (text-model.js)                     // (11 Dec 2026, 3rd) the existing parent the rows go under
    + (hasPar ? field('Parent SKU', 'exactly as typed — never part of a child SKU', inp('parentSku', parRow ? parRow.sku || '' : s.parentSku || '', 'e.g. ' + (ffParentOffer() || 'RTCMARIGOLD-P'), 200), ffParentAfterHtml(parRow)) : '')
    + (kidRows.length ? field('Starting SKU', 'optional — the rows get it, then +1 each', `<span class="ff-skf-in">${inp('startSku', s.startSku || '', 'e.g. CPCDH-003', 200)}<button type="button" class="${sq.skus.length ? 'sp-main' : 'ghost im-b'}" data-ff="seqapply"${sq.skus.length ? '' : ' disabled'} style="width:auto;padding:3px 14px">Apply</button></span>`, ffSeqLineHtml(sq) + (ffLine(s.startSku) && ffSkuNew(s.startSku) !== ffLine(s.startSku) ? ffUseSkuHtml('start', ffSkuNew(s.startSku)) : ''), ' data-ff-startsku') : '')
    + '</div>'
    + `<div><small class="muted">The rows, in order — their SKUs</small><ol class="muted" style="font-size:11.5px;margin:2px 0;padding-left:4px;list-style:none;max-height:180px;overflow:auto" data-ff-order>${order}</ol></div>`
    + (dups ? `<div style="font-size:11.5px;margin-top:4px"><b class="ff-sq-bad">${dups} SKU${dups === 1 ? '' : 's'} already used — change them</b></div>` : '')
    + `<details class="ff-adv" data-ff-open="adv"${advOpen ? ' open' : ''}><summary>Change SKUs (advanced)</summary>${ffHelp(`Child SKUs are made by themselves: prefix + colour code, then -size, the size written exactly the way the Copy-from SKU writes its own (60 Round written "60" → 90 Round is "90"); a size it cannot show is asked once; no Copy-from SKU: the smaller number first (RTC + "Amber Gold = 305" + 140x60 → RTC305-60140${hasRound ? '; round sizes by their Round sizes code: 90 Round → RTC305-6R, as the Copy-from SKU writes them' : ''}). No "-" right after the prefix (RTC148-6090, CPC1691). A SKU on Amazon keeps its own. A Starting SKU, or a SKU you type for a row, is used instead. Every SKU is checked against all our SKUs (both brands) and the rest of the file.`)}`
    + `<div class="ff-sk-grid">${field('Prefix', 'by brand and product', inp('prefix', s.prefix || pfx, pfx || 'RTC', 110))}`
    + (hasRound ? field('Round sizes', 'diameter = SKU code; a diameter not listed: its number', inp('round', s.round || '', ffRoundText(), 300), '', ' data-ff-roundrow') : '') + '</div>'
    + field('Your own SKUs', 'optional — line N = row N; an empty line keeps the automatic one; paste a list', `<textarea data-ff-in="skus" rows="${Math.min(10, Math.max(3, kidRows.length))}" placeholder="leave empty to use the automatic SKUs">${ffEsc(s.skus || '')}</textarea>`, '', ' data-ff-skus')
    + (prev ? `<div class="muted" style="font-size:11.5px;margin-top:4px" data-ff-prev>Preview: ${ffEsc(prev)}${rows.length > 3 ? ' …' : ''}</div>` : '') + '</details></div>';
  const impRows = rows.filter(r => r.imp);
  const unknownPar = [...new Set(impRows.filter(r => r.pasin && typeof sfParentSku === 'function' && !sfNow(r).psku && !((s.impParent || {})[r.pasin]) && !sfParentSku(r)).map(r => r.pasin))];
  const typedPar = Object.keys(s.impParent || {}).filter(k => impRows.some(r => r.pasin === k));
  const step3imp = impRows.length ? `<div class="cn-step"><div class="cn-sh">SKUs <span class="muted" style="font-weight:400">from the stock file — exactly as written there; the SKU generator is off for these rows</span></div>`
    + `<div class="muted" style="font-size:12px">${impRows.length} row${impRows.length === 1 ? '' : 's'} · ${impRows.filter(r => r.asin).length} already on Amazon (Partial Update — only the filled columns change) · ${impRows.filter(r => !r.asin).length} new · parent: ${[...new Set(impRows.map(r => (typeof sfParentSku === 'function' && sfParentSku(r)) || (r.pasin ? r.pasin + ' (SKU unknown)' : '—')))].map(ffEsc).join(', ')}</div>`
    + unknownPar.concat(typedPar.filter(k => !unknownPar.includes(k))).map(pa => `<div class="cn-row"><label>Parent SKU of <span class="ui-mono">${ffEsc(pa)}</span> <input data-ff-par="${ffEsc(pa)}" value="${ffEsc((s.impParent || {})[pa] || '')}" placeholder="not in our listing cache" style="width:180px"></label></div>`).join('') + '</div>' : '';
  const defs = ffDefaultCols(tpl);
  const b2bOld = tpl && !tpl.cf && tpl.cols.some(ffB2bCol) ? `<label>Business discount % ${inp('b2bPct', s.b2bPct != null && s.b2bPct !== '' ? s.b2bPct : FF_B2B_PCT, String(FF_B2B_PCT), 50)}</label>` : '';
  const notesOld = tpl && !tpl.cf ? ffMultiNotes(tpl) : [];
  const defRow = (notesOld.length ? `<div class="ff-warn" style="font-size:12px" data-ff-multinote>${notesOld.map(ffEsc).join('<br>')}</div>` : '') + (defs.length || b2bOld ? `<div class="cn-row ff-fills ff-defs" data-ff-defs><span class="muted">Our defaults${ffTextile() ? ' (our textiles)' : ''} — change any that is not true:</span>${b2bOld}${ffSameLabel(defs, ffFillLabel).map(grp => { const c = grp[0], all = ffFillsAttr(grp); const cur = s.fills[c.name] || ffDefaultOf(c); return `<label>${ffEsc(ffFillLabel(c))} ${c.valid && !ffCmdOnly(c) ? `<select data-ff-fill="${ffEsc(c.name)}"${all}>${c.valid.slice(0, 300).map(v => `<option${v === cur ? ' selected' : ''}>${ffEsc(v)}</option>`).join('')}</select>` : `<input data-ff-fill="${ffEsc(c.name)}"${all} value="${ffEsc(cur)}" style="width:120px">`}${ffUndoHtml({ col: c, same: grp })}</label>`; }).join('')}</div>` : '');
  const fillAll = extra.length ? `<div class="cn-row ff-fills"><span class="muted">Required by the template, not in the family — fill all:</span>${extra.map(c => `<label>${ffEsc(c.label || c.name)} ${c.valid ? `<select data-ff-fill="${ffEsc(c.name)}"><option value="">—</option>${c.valid.slice(0, 300).map(v => `<option${s.fills[c.name] === v ? ' selected' : ''}>${ffEsc(v)}</option>`).join('')}</select>` : `<input data-ff-fill="${ffEsc(c.name)}" value="${ffEsc(s.fills[c.name] || '')}" style="width:120px">`}</label>`).join('')}</div>` : '';
  const chk = FF.checked && ffCheckFresh() ? FF.checked : null;
  const step4 = rows.length ? `<div class="cn-step"><div class="cn-sh">4 · Rows <span class="muted" style="font-weight:400">${rows.length}${rows.some(r => r.parent) ? ` (1 parent + ${nKids})` : ''}</span></div>${ffHelp('Each row gets the chosen title, bullets, description, keywords and Item Highlights with its own colour, size and shape. Click a row (or Enter) to change its text; ↑ ↓ move between rows.')}`
    + (typeof fyRowsLine === 'function' ? fyRowsLine(rows) : '')                // "All 4 rows follow the same format ✓" (family-format.js)
    + (fillPanel ? '' : defRow + fillAll) + ffSeqOfferHtml() + ffCellsTable(rows, extra) + ffEditorHtml(rows) + '</div>' : '';
  const errs = chk ? chk.errs : [], warns = chk ? chk.warns : [];
  // the problems grouped (one line per problem, how many rows, a button to the first one)
  const group = (list, cls, mark) => {
    const g = new Map();
    list.forEach(e => { const k = e.msg.replace(/\b\d+ characters\b/, 'N characters'); const x = g.get(k) || { msg: e.msg, n: 0, first: e, skus: [], keys: [] }; x.n++; if (x.skus.length < 3) x.skus.push(e.sku); if (e.key) x.keys.push(e.key); g.set(k, x); });
    return [...g.values()].map(x => `<li><button type="button" class="ff-go" data-ff="go" data-ff-k="${ffEsc(x.first.key)}">${ffEsc(x.first.sku || 'File')}</button> <span class="${/^Main image needed/.test(x.msg) ? 'err' : cls}">${mark} ${ffEsc(x.n > 1 ? x.msg.replace(/^House style: \d+ characters, (under|over) (\d+)$/, 'House style: title $1 $2 characters') : x.msg)}</span>${x.n > 1 ? ` <span class="muted">— ${x.n} rows (${ffEsc(x.skus.join(', '))}${x.n > 3 ? ', …' : ''})</span>` : ''}${x.first.fix ? ` <button type="button" class="ghost im-b" data-ff="usev" data-ff-c="${ffEsc(x.first.fix.c)}" data-ff-v="${ffEsc(x.first.fix.v)}">Use "${ffEsc(x.first.fix.v)}"</button>` : ''}${/^Main image needed/.test(x.msg) ? ' <button type="button" class="ghost im-b" data-ff="img">Image Manager</button>' : ''}${ffActHtml(x)}${cls === 'err' ? ffGoBoxHtml(x.first) : ''}</li>`);
  };
  const list = chk ? group(errs, 'err', '✕').slice(0, 30).concat(group(warns, 'ff-warn', '⚠').slice(0, 15)).join('') : '';
  const can = chk && !errs.length;
  // (14 Dec 2026) the download always works (a template and rows): with errors the button says so — "Download anyway — N errors"
  const dlOn = !!(tpl && rows.length), nE = chk ? errs.length : 0;
  const step5 = `<div class="cn-step"><div class="cn-sh">5 · Check and download</div>${ffHelp('Check rows: the SKUs, the template\'s required columns and its exact values (errors), and our house style (warnings). The download always works — with errors the button says "Download anyway — N errors". A value you typed that is not in Amazon\'s list is written as you typed it (a warning). The file is for Seller Central → Add Products via Upload; Sellora sends nothing.')}`
    + `<div class="cn-row"><button type="button" class="${rows.length ? 'sp-main' : 'ghost im-b'}" data-ff="check" style="width:auto;padding:4px 14px"${rows.length ? '' : ' disabled'}>Check rows</button>`
    + `<button type="button" class="${can ? 'sp-main' : nE ? 'ghost im-b ff-dl-any' : 'ghost im-b'}" data-ff="dl" style="width:auto;padding:4px 14px"${dlOn ? '' : ' disabled'}${nE ? ` title="The file is made as it stands — ${nE} error${nE === 1 ? '' : 's'} still in it"` : chk ? '' : ' title="Checks the rows, then downloads — even with errors"'}>${nE ? `Download anyway — ${nE} error${nE === 1 ? '' : 's'}` : `Download flat file (.${tpl && tpl.xlsm ? 'xlsm' : 'xlsx'})`}</button>`
    + `<button type="button" class="ghost im-b${nE ? ' ff-dl-any' : ''}" data-ff="dltxt"${dlOn ? '' : ' disabled'}${nE ? ` title="Download anyway — ${nE} error${nE === 1 ? '' : 's'}"` : ''}>.txt (tab-delimited)</button>`
    + (chk ? `<span class="${errs.length ? 'err' : 'ff-ok'}" data-ff-sum>${errs.length ? `✕ ${errs.length} error${errs.length === 1 ? '' : 's'}` : '✓ No errors'}${chk.red != null ? ` · ${chk.red} red cell${chk.red === 1 ? '' : 's'} in Excel` : ''}${warns.length ? ` · ⚠ ${warns.length} warning${warns.length === 1 ? '' : 's'}` : ''} in ${chk.rows} rows</span>` : FF.checked ? '<span class="muted">Changed since the last check — check again</span>' : '') + '</div>'
    + (chk && warns.some(w => w.col === 'Text') && typeof rxFixBtnHtml === 'function' ? rxFixBtnHtml() : '')     // (11 Dec 2026, 2nd) ✨ only on a click, its cost first
    + (list ? `<ul class="ff-list">${list}${errs.length + warns.length > 40 ? `<li class="muted">… and ${errs.length + warns.length - 40} more</li>` : ''}</ul>` : '') + '</div>';
  const saved = s.savedAt ? `<span class="muted" style="font-size:11.5px">Draft saved ${new Date(s.savedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}${ffTest() ? ' (this browser — test site)' : FF.draftAt ? ' — yours, on any computer' : ''}</span>` : '';
  if (o.wizard) return `<div id="ffBox" class="cw-ff">${ffYouNeedHtml(rows, fillF)}${typeof fpProgHtml === 'function' ? fpProgHtml() : ''}${fillPanel}${FF.msg ? `<div class="muted" style="font-size:12px;margin-bottom:4px" data-ff-msg>${ffEsc(FF.msg)}</div>` : ''}${step2w}${step3imp || step3.replace('3 · SKUs', 'SKUs')}${step4.replace('4 · Rows', 'Rows')}${step5.replace('5 · Check and download', 'Check and download')}${typeof jfHtml === 'function' ? jfHtml() : ''}</div>`;
  return `<div id="ffBox"><div class="card cl-card" style="padding:10px 14px;margin-bottom:10px" id="clSecBulk"><div style="font-weight:600;font-size:13px;margin-bottom:6px;display:flex;gap:8px;align-items:center">Bulk variations — flat file <span class="muted" style="font-weight:400;font-size:11.5px">every colour × size in one file for Seller Central</span><span style="margin-left:auto">${saved}</span></div>`
    + (FF.msg ? `<div class="muted" style="font-size:12px;margin-bottom:4px" data-ff-msg>${ffEsc(FF.msg)}</div>` : '') + step1 + step2 + step3 + step4 + step5 + '</div></div>';
}
// Only the card again (the rest of Create Listing stays as it is), the box being typed in keeps its place.
// With the 3 steps on, the card is step 3's: it is drawn as the wizard's (ffHtml() alone draws nothing then — that emptied step 3 the first
// time anything redrew it: a price typed, Check rows, a template or draft read finishing). Anything that cannot be drawn: the whole screen.
function ffRedraw() {
  if (typeof document === 'undefined' || !document.getElementById) return null;
  if (typeof tgDraw === 'function' && !tgDraw.in) return tgDraw(ffRedraw);       // (12 Dec 2026) type-guard.js
  const box = document.getElementById('ffBox');
  if (!box) return typeof clDraw === 'function' ? clDraw() : null;
  const wizard = typeof clWizardOn === 'function' && clWizardOn();
  let html = '';
  try { html = ffHtml({ wizard }); } catch (e) { console.error('Create Listing step 3 could not be drawn', e); html = ''; }
  if (!html) return typeof clDraw === 'function' ? clDraw() : null;
  const a = document.activeElement, sel = a && a.dataset ? ['ffIn', 'ffFill', 'ffFz', 'ffPrice', 'ffOver'].map(k => (a.dataset[k] !== undefined ? `[data-${k.replace(/[A-Z]/g, m => '-' + m.toLowerCase())}="${a.dataset[k]}"]` : '')).find(Boolean) : '';
  const pos = a && a.selectionStart;
  box.outerHTML = html;
  // the wizard's "Step 1 ✓ · Step 2 ✓ · Step 3 …" line sits outside the card: it follows Check rows too
  const stl = wizard && document.querySelector && typeof cwStatusHtml === 'function' && typeof cwStepState === 'function' ? document.querySelector('[data-cw-status]') : null;
  if (stl) stl.outerHTML = cwStatusHtml(cwStepState());
  ffAfterDraw();
  if (sel) { const n = document.querySelector(sel); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { /* not text */ } } }
  return true;
}
// After any draw: the table's scroll comes back.
function ffAfterDraw() {
  if (typeof document === 'undefined' || !document.getElementById) return;
  const fa = document.getElementById('ffFillAll');
  // (14 Dec 2026) "Fill for all rows": its own scroll back, then stuck / folded / its top set now — before the type guard measures the box typed in
  if (fa) { if (FF_FA.st) fa.scrollTop = FF_FA.st; ffFaStick(); }
  const vt = document.getElementById('ffVt');
  if (vt && FF.scroll) { vt.scrollTop = FF.scroll; ffPaint(); }
}
function ffPaint() {
  const vt = typeof document !== 'undefined' && document.getElementById ? document.getElementById('ffVt') : null, tb = vt && document.getElementById('ffTb');
  if (!tb) return;
  tb.innerHTML = ffPaintHtml(ffRows(), ffExtraCols(FF.tpl[ffPt()]), vt.scrollTop);
}

/* ----- typing, clicks, keys ----- */
// (12 Dec 2026) typing: step 3 is drawn again only when typing stops (600 ms), the box is left or Enter — never while typing, and the box
// keeps its focus, cursor and place (type-guard.js). A click / a choice: at once.
function ffChanged(redraw) {
  FF.memo.k = ''; ffDraftSoon(); clearTimeout(ffChanged.t);
  if (!redraw && typeof tgSoon === 'function') return tgSoon(ffRedraw);
  ffChanged.t = setTimeout(ffRedraw, redraw ? 0 : 600);
}
function ffInput(el) {
  const s = ffS(), d = el.dataset;
  if (d.ffIn === 'round') { try { if (typeof localStorage !== 'undefined') { if (el.value.trim()) localStorage.setItem(FF_ROUND_KEY, el.value); else localStorage.removeItem(FF_ROUND_KEY); } } catch (e) { /* this draft only */ } }
  if (d.ffIn !== undefined) { s[d.ffIn] = el.type === 'checkbox' ? el.checked : el.value; return ffChanged(el.type === 'checkbox'); }
  if (d.ffPrice !== undefined) { s.price[d.ffPrice] = el.value; return ffChanged(); }
  if (d.ffFill !== undefined) { (d.ffFills ? String(d.ffFills).split('|') : [d.ffFill]).forEach(n => { s.fills[n] = el.value; }); return ffChanged(el.tagName === 'SELECT'); }   // one control, every column of that name
  if (d.ffFz !== undefined) { const [c, z] = String(d.ffFz).split('|'); s.bySize = s.bySize || {}; (s.bySize[c] = s.bySize[c] || {})[z] = el.value.trim(); ffSizeMemPut(c, z, el.value.trim()); return ffChanged(); }
  if (d.ffPar !== undefined) { s.impParent = s.impParent || {}; s.impParent[d.ffPar] = el.value.trim(); return ffChanged(); }
  // (5 Dec 2026) step 2: the Size word for Amazon of one typed size
  if (d.ffSwZ !== undefined) { s.sizeWord = Object.assign({}, s.sizeWord, { [d.ffSwZ]: el.value }); return ffChanged(true); }
  if (d.ffCell !== undefined) {
    // (2 Dec 2026) a row's SKU: into Parent SKU / its line of Child SKUs (one place per SKU)
    if (d.ffF === 'sku' && ffSkuTyped(d.ffCell, el.value)) { FF.memo.k = ''; ffDraftSoon(); return null; }
    const o = s.over[d.ffCell] || (s.over[d.ffCell] = {});
    if (/^cell:/.test(d.ffF)) { o.cells = o.cells || {}; o.cells[d.ffF.slice(5)] = el.value; } else o[d.ffF] = el.value;
    if (d.ffF === 'action') return ffChanged(true);                              // Partial / Full: the row and its warning again
    FF.memo.k = ''; ffDraftSoon(); return null;                                   // the row's own cell: no redraw while typing
  }
  if (d.ffPm !== undefined && FF.sel) { const o = s.over[FF.sel] || (s.over[FF.sel] = {}); if (el.value) o.method = el.value; else delete o.method; FF.cmemo.clear(); return ffChanged(true); }
  if (d.ffOver !== undefined && FF.sel) {
    const o = s.over[FF.sel] || (s.over[FF.sel] = {});
    o[d.ffOver] = d.ffOver === 'bullets' ? el.value.split('\n').map(x => x.trim()).filter(Boolean) : el.value;
    // a bullet heading changed on one row: "Apply this heading to all rows?" (family-format.js)
    if (d.ffOver === 'bullets' && typeof fyHeadEdit === 'function') fyHeadEdit(FF.sel, o.bullets);
    FF.memo.k = ''; ffDraftSoon(); return null;
  }
  return null;
}
function ffClick(el) {
  const act = el.dataset.ff;
  // (14 Dec 2026) how a size is written in the SKU: a choice, an own code, Change (sku-size.js) — kept per brand + product type
  if ((act === 'skzpick' || act === 'skzother' || act === 'skzchange') && typeof skzClick === 'function') { if (!skzClick(act, el.dataset)) return null; FF.memo.k = ''; if (FF.checked) ffCheck(); return ffChanged(true); }
  // (5 Dec 2026) a warning's one-click fix: allow a learned word (the team's list), take the sentence out, take a season name out
  if (act === 'allow' && typeof cpyVocAllow === 'function') return cpyVocAllow(typeof cpyHsBrand === 'function' ? cpyHsBrand() : CL.brandName, CL.pt, el.dataset.ffW).then(() => { FF.memo.k = ''; FF.cmemo.clear(); ffCheck(); return ffRedraw(); });
  if (act === 'drop' || act === 'seasonfix') { ffWarnFix(act, el.dataset); ffCheck(); return ffRedraw(); }
  // (13 Dec 2026) a length / title fix accepted (every row): text-model.js tmFitRow does it from now on
  if (act === 'fit') { const s = ffS(); s.fit = Object.assign({}, s.fit, { [el.dataset.ffV]: true }); FF.memo.k = ''; FF.cmemo.clear(); ffDraftSoon(); if (FF.checked) ffCheck(); return ffRedraw(); }
  if ((act === 'pmfix' || act === 'pmdrop') && typeof pmRowFix === 'function') { pmRowFix(act, el.dataset); ffCheck(); return ffRedraw(); }
  if (act === 'check') { ffCheck(); return ffRedraw(); }
  // (12 Dec 2026, 2nd) the title choices (over 75 → the chosen title; the safety check's words put back, or left out on purpose)
  if (act === 'ttlset' || act === 'ttlback' || act === 'ttlok') { ffTitleAct(act, el.dataset); ffCheck(); return ffRedraw(); }
  if (act === 'dl') return ffDownload('xlsx');
  if (act === 'dltxt') return ffDownload('txt');
  if (act === 'close') { FF.sel = ''; return ffRedraw(); }
  if (act === 'reset') { delete ffS().over[FF.sel]; FF.memo.k = ''; ffDraftSoon(); return ffRedraw(); }
  // (14 Dec 2026) "Undo my edit": the automatic value back (Fill for all rows, a size's boxes, a row's own cell or text)
  if (act === 'undofill' || act === 'undofz' || act === 'undoover') { ffUndo(act, el.dataset); if (FF.checked) ffCheck(); return ffChanged(true); }
  if (act === 'go') { ffSelect(el.dataset.ffK); return null; }
  if (act === 'usev' || act === 'applydef') { ffS().fills[el.dataset.ffC] = el.dataset.ffV; if (typeof tpwChosen === 'function') tpwChosen(el.dataset.ffC, el.dataset.ffV); return ffChanged(true); }
  // (12 Dec 2026, 3rd) a red line's box: open the fold it is in, then the box itself (focused, in view)
  if (act === 'gobox') return ffGoBox(el.dataset.ffC);
  if (act === 'faopen') { FF_FA.open = !FF_FA.open; ffFaStick(); return null; }
  if (act === 'fulfil') { ffS().fulfil = el.dataset.ffV; return ffChanged(true); }
  if (act === 'mkskus') { ffMakeSkus(); return ffChanged(true); }
  // (9 Dec 2026) the SKU sequence: Apply the Starting SKU to every child row; continue a SKU typed by hand for the rows below it
  // (11 Dec 2026, 3rd) "Use RTC148-6090?": the new form of a SKU typed in the old one — a row's, the Starting SKU, the parent's
  if (act === 'usesku') { const k = el.dataset.ffK, v = el.dataset.ffV || '', s = ffS(); if (k === 'start') s.startSku = v; else if (k === 'parent') { const pr = ffRows().find(r => r.parent && !r.imp); if (pr) ffSkuTyped(pr.key, v); else s.parentSku = v; } else ffSkuTyped(k, v); FF.memo.k = ''; return ffChanged(true); }
  if (act === 'seqapply') { const t = typeof document !== 'undefined' && document.querySelector ? document.querySelector('[data-ff-in="startSku"]') : null; if (t) ffS().startSku = t.value; const k = ffSeqApply(ffS().startSku, 0); FF.msg = k.length ? `${k.length} SKU${k.length === 1 ? '' : 's'} set: ${k[0]}${k.length > 1 ? ' … ' + k[k.length - 1] : ''}` : ''; return ffChanged(true); }
  if (act === 'seqcont' && FF.seq) { const kids = ffSeqRows(), i = kids.findIndex(r => r.key === FF.seq.key); const k = i >= 0 ? ffSeqApply(ffSeq(FF.seq.sku, 2)[1], i + 1) : []; FF.msg = k.length ? `Continued: ${k[0]}${k.length > 1 ? ' … ' + k[k.length - 1] : ''}` : ''; return ffChanged(true); }
  if (act === 'seqno') { FF.seq = null; return ffRedraw(); }
  if (act === 'img') { if (typeof showTab === 'function') showTab('img'); return null; }
  if (act === 'use' && FF.sel) { const o = ffS().over[FF.sel] || (ffS().over[FF.sel] = {}); o.use = Object.assign({}, o.use, { [el.dataset.ffF]: el.dataset.ffV }); FF.memo.k = ''; FF.cmemo.clear(); ffDraftSoon(); return ffRedraw(); }
  return null;
}
/** "Undo my edit" (14 Dec 2026): what the person typed is taken away — the automatic value is used again. */
function ffUndo(act, d) {
  const s = ffS();
  if (act === 'undofill') String(d.ffFills || d.ffC || '').split('|').filter(Boolean).forEach(n => { delete s.fills[n]; });
  else if (act === 'undofz') {
    const c = d.ffC, typed = (s.bySize || {})[c] || {};
    // the size's memory (remembered from what was typed) goes too when it holds the same value — else it would fill it again
    Object.keys(typed).forEach(z => { if (typed[z] && ffSizeMemOf(c, z) === typed[z]) ffSizeMemPut(c, z, ''); });
    if (s.bySize) delete s.bySize[c];
  } else if (act === 'undoover' && FF.sel) {
    const o = s.over[FF.sel], f = String(d.ffF || '');
    if (o && /^cell:/.test(f)) { if (o.cells) delete o.cells[f.slice(5)]; } else if (o) delete o[f];
    FF.cmemo.clear();
  }
  FF.memo.k = '';
}
function ffSelect(key) {
  const rows = ffRows(), i = rows.findIndex(r => r.key === key);
  if (i < 0) return;
  FF.sel = key;
  FF.scroll = Math.max(0, i * FF_ROW_H - FF_VIEW_H / 2);
  ffRedraw();
  const n = typeof document !== 'undefined' && document.querySelector ? document.querySelector(`[data-ff-row="${(typeof CSS !== 'undefined' && CSS.escape) ? CSS.escape(key) : key}"]`) : null;
  if (n && n.focus) n.focus();
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('click', e => {
    // a folded part of step 3 opened / closed by the person: kept so through every redraw
    const sum = e.target && e.target.closest ? e.target.closest('details[data-ff-open] > summary') : null;
    if (sum) { FF.open = FF.open || {}; FF.open[sum.parentElement.dataset.ffOpen] = !sum.parentElement.open; return; }
    const el = e.target && e.target.closest ? e.target.closest('[data-ff]') : null;
    if (el && !el.disabled) return ffClick(el);
    const row = e.target && e.target.closest ? e.target.closest('[data-ff-row]') : null;
    if (row && !(e.target.closest('input,select,textarea,button'))) ffSelect(row.dataset.ffRow);
  });
  document.addEventListener('input', e => { const t = e.target; if (t && t.dataset && (t.dataset.ffIn !== undefined || t.dataset.ffPrice !== undefined || t.dataset.ffFill !== undefined || t.dataset.ffCell !== undefined || t.dataset.ffOver !== undefined || t.dataset.ffPar !== undefined || t.dataset.ffFz !== undefined) && t.type !== 'checkbox' && t.type !== 'radio' && t.tagName !== 'SELECT') ffInput(t); });
  document.addEventListener('change', e => {
    const t = e.target;
    if (!t || !t.dataset) return;
    if (t.dataset.ffFile !== undefined && t.files && t.files[0]) { ffTemplateUpload(t.files[0]); t.value = ''; return; }
    if (t.type === 'checkbox' || t.type === 'radio' || t.tagName === 'SELECT') ffInput(t);
    // (9 Dec 2026) a row's SKU typed and left: the "Continue this sequence" offer is drawn
    if (t.dataset.ffCell !== undefined && t.dataset.ffF === 'sku' && FF.seq) ffRedraw();
  });
  // (9 Dec 2026) the searchable dropdowns of "Fill for all rows": open on focus, filter while typing, pick by click / ↑ ↓ Enter, Esc closes
  document.addEventListener('focusin', e => { const t = e.target; if (t && t.dataset && t.dataset.ffCombo !== undefined) ffComboOpen(t, false); });
  document.addEventListener('input', e => { const t = e.target; if (t && t.dataset && t.dataset.ffCombo !== undefined) ffComboOpen(t, true); });
  document.addEventListener('focusout', e => { const t = e.target; if (t && t.dataset && t.dataset.ffCombo !== undefined) { ffComboClose(); ffComboCommit(t); } });
  document.addEventListener('mousedown', e => {
    const o = e.target && e.target.closest ? e.target.closest('[data-ff-co]') : null;
    if (!o || !FF.combo) return;
    e.preventDefault();                                     // the box keeps the focus: no blur before the pick
    const st = FF.combo, v = st.items[Number(o.dataset.ffCo)];
    ffComboClose();
    if (v != null) ffComboCommit(st.el, v);
  });
  document.addEventListener('keydown', e => {
    const t = e.target;
    if (!t || !t.dataset || t.dataset.ffCombo === undefined) return;
    const st = FF.combo && FF.combo.el === t ? FF.combo : null;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!st) { ffComboOpen(t, false); return; }
      if (!st.items.length) return;
      st.hi = Math.max(0, Math.min(st.items.length - 1, st.hi + (e.key === 'ArrowDown' ? 1 : -1)));
      ffComboPaint();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const v = st && st.hi >= 0 && st.items[st.hi] != null ? st.items[st.hi] : t.value;
      ffComboClose();
      ffComboCommit(t, v);
    } else if (e.key === 'Escape' && st) { e.preventDefault(); t.value = t.defaultValue; ffComboClose(); }
  });
  document.addEventListener('scroll', e => { if (FF.combo && !(e.target && e.target.id === 'ffComboPop')) ffComboPaint(); }, true);
  // (14 Dec 2026) the sticky "Fill for all rows": folded once it sticks; a click or a focus outside it folds it again
  document.addEventListener('scroll', e => {
    const t = e && e.target;
    if (t && t.id === 'ffFillAll') {
      // something inside the folded box brought into view (a script's scrollIntoView, the browser's Find): it opens; its own scroll kept
      if (t.classList.contains('is-fold')) { if (Math.abs(t.scrollTop - FF_FA.st) > 1) { FF_FA.open = true; FF_FA.st = t.scrollTop; ffFaStick(); } }
      else { if (Math.abs(t.scrollTop - FF_FA.st) > 1) FF_FA.moved = true; FF_FA.st = t.scrollTop; }
      return;
    }
    ffFaSoon();
  }, { capture: true, passive: true });
  if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('resize', () => { FF_FA.dirty = true; ffFaSoon(); });
  // a click or a focus below it folds it; the keyboard moving into it while folded (Tab, "Go to the box") opens it
  const ffFaOut = e => {
    const box = document.getElementById('ffFillAll'), t = e.target;
    if (!box || !t || t.nodeType !== 1) return;
    if (box.contains(t)) { if (e.type === 'focusin' && FF_FA.stuck && !FF_FA.open && ffFaKbIn(box, t)) { FF_FA.open = true; ffFaStick(); } return; }
    if (FF_FA.open) { FF_FA.open = false; ffFaStick(); }
  };
  document.addEventListener('pointerdown', ffFaOut, true);
  document.addEventListener('focusin', ffFaOut, true);
  document.addEventListener('scroll', e => { if (e.target && e.target.id === 'ffVt') { FF.scroll = e.target.scrollTop; if (!ffPaint.raf) ffPaint.raf = requestAnimationFrame(() => { ffPaint.raf = 0; ffPaint(); }); } }, true);
  document.addEventListener('keydown', e => {
    const row = e.target && e.target.dataset && e.target.dataset.ffRow !== undefined ? e.target : null;
    if (!row) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ffSelect(row.dataset.ffRow); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const rows = ffRows(), i = Number(row.dataset.ffIx) + (e.key === 'ArrowDown' ? 1 : -1);
    if (i < 0 || i >= rows.length) return;
    const vt = document.getElementById('ffVt');
    if (vt) { const y = i * FF_ROW_H; if (y < vt.scrollTop + FF_ROW_H) vt.scrollTop = Math.max(0, y - FF_ROW_H); else if (y > vt.scrollTop + FF_VIEW_H - 2 * FF_ROW_H) vt.scrollTop = y - FF_VIEW_H + 2 * FF_ROW_H; FF.scroll = vt.scrollTop; ffPaint(); }
    const n = document.querySelector(`[data-ff-ix="${i}"]`);
    if (n) n.focus();
  });
}
