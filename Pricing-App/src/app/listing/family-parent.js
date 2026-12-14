/* ================= LISTING · CREATE LISTING — THE PARENT SKU + THE FAMILY'S MEASUREMENTS (11 Dec 2026, 3rd, Vansh) =================
 * Existing listing only.
 *
 * 1. THE PARENT SKU BOX (beside "Copy from this SKU"). Only the parent's SKU is taken from it: the text, the attributes and everything else
 *    still come from the SKU copied. Prefilled with the copied SKU's own parent (changeable). Checked against our listings, both brands:
 *    is it there, is it a parent, its variation type and its number of children. An existing parent (fpLive): every row Sellora makes goes
 *    under it — Parent SKU column, child, Variation, the parent's variation type — and NO parent row is made (it is on Amazon already).
 *    A colour + size the family already has is skipped, as before (colour-blocks.js bkFamily follows CL.parentSku).
 *
 * 2. THE FAMILY'S MEASUREMENTS BY MAJORITY VOTE. When step 3 opens, the parent's children of the sizes being made are read from Amazon
 *    (?lfix=get — read only, the route Sellora already uses; at most FP_READ_MAX per parent; kept in this browser for FP_KEEP_MS). For each
 *    size (60x90 = 90x60) and each measurement — item length / width / height / weight, package length / width / height / weight — the value
 *    most children of that size have (number AND unit, voted together) fills the new row. A tie, or no child of that size: nothing guessed,
 *    the cell is asked in Fill for all rows with the family's values shown. A value typed in this draft always wins (ffCells' order).
 *    Units are written only as Amazon's own words from the template's list — never a number.
 *
 * Public: fpParent, fpLive, fpKey, fpSet, fpBoxHtml, fpStep3Html, fpProgHtml, fpEnsure, fpCell, fpAsk, fpSrcHtml, fpColOf, fpVote, fpMeasOf,
 *         fpKids, fpReset.
 * Reads: LM / lmGet / lmOk / lmVersion (listing-match.js), HEALTH, CL, ffRows / ffS / ffLine / ffSkuKey / ffPick (flat-file.js), bkZKey.
 */
const FP_READ_MAX = 30;                          // children read from Amazon per parent (read only)
const FP_KEEP_MS = 7 * 86400000;                 // a child's measurements kept in this browser for a week
const FP_STORE_KEY = 'sellora.fp.kids';
const FP = { got: null, ver: 0, busy: false, done: 0, todo: 0, last: null, tried: new Set(), used: new Map(), pm: { k: '', v: null }, vm: new Map() };
const fpBrandName = b => (b === 'CPC' ? 'CPC' : 'Ridhi');
const fpEsc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fpHealth = b => (typeof HEALTH !== 'undefined' && HEALTH[b] && HEALTH[b].rows) || [];
const fpList = b => (typeof LM !== 'undefined' && LM.list && LM.list[b] && (typeof lmOk !== 'function' || lmOk(b)) ? LM.list[b] : null);
const fpGet = (sku, b) => (typeof lmGet === 'function' ? lmGet(sku, b) : null);

/* ----- 1. the parent ----- */
/** The parent typed in the box, as our listings know it: { sku, typed, found, brand, other (the other brand's), isParent, childOf, kids (count),
 *  asin, theme } — or null (New listing, nothing copied, no parent typed). */
function fpParent() {
  if (CL.mode === 'new' || !CL.cloned) return null;
  const typed = ffLine(CL.parentSku);
  if (!typed) return null;
  const lmN = ['SP', 'CPC'].map(b => (fpList(b) ? fpList(b).size : -1)).join(',');
  const k = [typed, CL.brand, CL.cloned, (CL.fpSrc || {}).sku || '', typeof lmVersion === 'function' ? lmVersion() : 0, lmN, fpHealth('SP').length, fpHealth('CPC').length].join('|');
  if (FP.pm.k === k) return FP.pm.v;
  const pk = ffSkuKey(typed), loaded = ['SP', 'CPC'].some(b => !!fpList(b));
  let res = null;
  for (const b of [CL.brand, CL.brand === 'CPC' ? 'SP' : 'CPC']) {
    const list = fpList(b);
    let item = null;
    const kids = new Set(), themes = new Map();
    let asin = '';
    if (list) {
      item = fpGet(typed, b);
      if (!item) list.forEach((raw, sku) => { if (!item && ffSkuKey(sku) === pk) item = fpGet(sku, b); });
      list.forEach((raw, sku) => {
        if (!raw || raw.lvl === 'parent' || !raw.psku || ffSkuKey(raw.psku) !== pk) return;
        kids.add(sku);
        const m = fpGet(sku, b);
        if (m && m.theme) themes.set(m.theme, (themes.get(m.theme) || 0) + 1);
        if (!asin && m && m.cat && (m.cat.pa || [])[0]) asin = m.cat.pa[0];
      });
    }
    // the copied SKU's own parent: a parent by definition (the copied SKU is its child), even when the cache holds no parent item
    const src = b === CL.brand && CL.fpSrc && CL.fpSrc.sku && ffSkuKey(CL.fpSrc.sku) === pk ? CL.fpSrc : null;
    const pa = (item && item.lvl === 'parent' && item.asin) || asin || (src && src.asin) || '';
    if (pa) fpHealth(b).forEach(r => { if (r.parent === pa && r.sku) kids.add(r.sku); });
    if (!item && !kids.size && !src) continue;
    const isParent = !item || item.lvl === 'parent' || kids.size > 0 || !!src;
    const top = [...themes.entries()].sort((x, y) => y[1] - x[1])[0];
    res = { sku: item ? item.sku : typed, typed, found: true, brand: b, other: b !== CL.brand, isParent, childOf: isParent ? '' : (item.psku || ''),
      kids: kids.size, asin: pa, theme: (item && item.theme) || (top && top[0]) || (src && src.theme) || '' };
    break;
  }
  FP.pm = { k, v: res || { sku: typed, typed, found: false, loaded } };
  return FP.pm.v;
}
/** The parent the new rows go under, when it is ours and on Amazon already: no parent row is made then. */
function fpLive() { const p = fpParent(); return p && p.found && p.isParent && !p.other ? p : null; }
/** What ffRows' memo needs to know of it */
const fpKey = () => { const p = fpLive(); return p ? p.sku : ''; };
/** The box was typed in: the parent SKU, its ASIN (Listing Health's family) — nothing else changes. */
function fpSet(v) {
  if (!CL.fpSrc) CL.fpSrc = { sku: CL.parentSku || '', asin: CL.parentAsin || '', theme: CL.theme || '' };
  CL.parentSku = ffLine(v);
  const p = fpParent(), src = CL.fpSrc;
  CL.parentAsin = p && p.found && !p.other && p.asin ? p.asin : (CL.parentSku && src.sku && ffSkuKey(CL.parentSku) === ffSkuKey(src.sku) ? src.asin : '');
  // siblings read for Follow the family belong to the parent they were read for
  if (CL.fyRead) CL.fyRead = CL.fyRead.filter(x => x.psku && CL.parentSku && ffSkuKey(x.psku) === ffSkuKey(CL.parentSku));
  if (typeof FF !== 'undefined') FF.memo.k = '';
  if (typeof FY !== 'undefined' && FY.memo) FY.memo.k = '';
  FP.ver++;
  return p;
}
/** After a new copy: the parent is the copied SKU's own again. */
function fpReset() { FP.ver++; FP.pm.k = ''; FP.last = null; }

/* ----- the box (beside "Copy from this SKU") ----- */
function fpBoxHtml() {
  if (CL.mode === 'new' || !CL.cloned) return '';
  const v = CL.parentSku || '', p = fpParent(), theme = t => (typeof cwTheme === 'function' ? cwTheme(t) : t);
  let st;
  if (!ffLine(v)) st = '<span class="muted">No parent: a family of two or more new SKUs gets a new parent row in step 3.</span>';
  else if (p.other) st = `<span class="err">✗ ${fpEsc(p.sku)} is a ${fpBrandName(p.brand)} parent — a ${fpBrandName(CL.brand)} listing can't go under it. Type a ${fpBrandName(CL.brand)} parent SKU.</span>`;
  else if (p.found && !p.isParent) st = `<span class="err">✗ ${fpEsc(p.sku)} is a child listing, not a parent${p.childOf ? ` — its parent is ${fpEsc(p.childOf)}` : ''}.</span>`;
  else if (p.found) st = `<span class="ok">✓ ${fpEsc(p.sku)} — a parent in our ${fpBrandName(p.brand)} listings · variation type <b>${fpEsc(p.theme ? theme(p.theme) : 'not known')}</b> · ${p.kids} ${p.kids === 1 ? 'child' : 'children'}</span>`
    + (p.sku !== ffLine(v) ? ` <span class="muted">(typed ${fpEsc(v)})</span>` : '') + '<br><span class="muted">Every new SKU goes under it (no parent row is made). A colour + size the family already has is skipped.</span>';
  else if (!p.loaded) st = '<span class="cw-fill">The listing cache is not loaded yet — the parent can\'t be checked.</span>';
  else st = `<span class="cw-fill">${fpEsc(v)} is not in our listings (Ridhi or CPC) — a new parent: step 3 makes its parent row with this SKU.</span>`;
  return `<div class="cw-row fp-box" data-fp-box><label class="fp-l">Parent SKU <input data-cw-in="parentSku" value="${fpEsc(v)}" placeholder="e.g. RTC211-P" style="max-width:200px" aria-label="Parent SKU"></label>`
    + '<small class="muted">only the parent is taken from here — the text and attributes come from the SKU copied</small></div>'
    + `<div class="cw-help fp-st" data-fp-st role="status">${st}</div>`;
}
/** Step 3's SKUs: the existing parent, read only (changed beside "Copy from this SKU"). */
function fpStep3Html() {
  const p = fpLive();
  if (!p) return '';
  const theme = p.theme ? (typeof cwTheme === 'function' ? cwTheme(p.theme) : p.theme) : '';
  return `<div class="ff-skf" data-fp-par><span class="ff-skf-l">Parent SKU <small class="muted">the existing parent — change it beside “Copy from this SKU”</small></span>`
    + `<span><b class="ui-mono">${fpEsc(p.sku)}</b> <small class="muted">${theme ? fpEsc(theme) + ' · ' : ''}${p.kids} ${p.kids === 1 ? 'child' : 'children'} · on Amazon — no parent row; every row goes under it</small></span></div>`;
}

/* ----- 2. the family's measurements ----- */
// The measurements, each with its value and unit: i.* the item, p.* the package
const FP_DIM = ['length', 'width', 'height'];
const fpQ = x => {
  if (!x || typeof x !== 'object' || x.value == null || x.value === '') return null;
  const n = Number(x.value), u = ffLine(x.unit);
  if (!isFinite(n) || n <= 0 || !u || /^[\d.,\s]+$/.test(u)) return null;               // a unit must be a word (never a number)
  return { v: String(+n.toFixed(3)), u };
};
/** Amazon's attributes → { 'i.length': { v, u }, …, 'i.weight', 'p.length' …, 'p.weight' } (only what it has). */
function fpMeasOf(A) {
  A = A || {};
  const out = {}, first = k => (A[k] || [])[0];
  const dims = first('item_dimensions') || first('item_length_width_height') || first('item_length_width') || {};
  const pkg = first('item_package_dimensions') || {};
  // a product type that keeps each on its own (item_length, item_width, item_height)
  FP_DIM.forEach(d => { const a = fpQ(dims[d]) || fpQ(first('item_' + d)), b = fpQ(pkg[d]); if (a) out['i.' + d] = a; if (b) out['p.' + d] = b; });
  const iw = fpQ(first('item_weight')), pw = fpQ(first('item_package_weight'));
  if (iw) out['i.weight'] = iw;
  if (pw) out['p.weight'] = pw;
  return out;
}
/** A template column → { k (the measurement), part: value | unit } or null */
function fpColOf(name) {
  const b = ffBare(name).toLowerCase();
  let m = b.match(/^(?:item_dimensions|item_length_width_height|item_length_width)#1\.(length|width|height)\.(value|unit)$/) || b.match(/^item_(length|width|height)#1\.(value|unit)$/);
  if (m) return { k: 'i.' + m[1], part: m[2] };
  m = b.match(/^item_package_dimensions#1\.(length|width|height)\.(value|unit)$/);
  if (m) return { k: 'p.' + m[1], part: m[2] };
  m = b.match(/^item_(package_)?weight#1\.(value|unit)$/);
  if (m) return { k: (m[1] ? 'p' : 'i') + '.weight', part: m[2] };
  return null;
}
// what this browser keeps: 'brand|sku' → { at, z, label, m }
function fpStore() {
  if (FP.got) return FP.got;
  FP.got = new Map();
  try {
    const o = typeof localStorage !== 'undefined' ? JSON.parse(localStorage.getItem(FP_STORE_KEY) || '{}') : {};
    Object.entries(o || {}).forEach(([k, x]) => { if (x && Date.now() - (x.at || 0) < FP_KEEP_MS) FP.got.set(k, x); });
  } catch (e) { /* this page only */ }
  return FP.got;
}
function fpStoreSave() {
  try {
    if (typeof localStorage === 'undefined') return;
    const all = [...fpStore().entries()].sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(0, 800);
    localStorage.setItem(FP_STORE_KEY, JSON.stringify(Object.fromEntries(all)));
  } catch (e) { /* storage full or blocked: this page only */ }
}
/** The parent's children Sellora knows: [{ sku, z (bkZKey of its size + its set's count, '' unknown), label }] — the listing cache, Listing
 *  Health (by the parent's ASIN), Follow the family's reads and the copied SKU itself. (14 Dec 2026) Its set's count: its size's own, else
 *  its title's — "Set of 2" and "Set of 4" are two sizes (colour-blocks.js bkZKey). */
function fpKids(p) {
  if (!p) return [];
  const out = new Map(), b = p.brand, pk = ffSkuKey(p.sku), list = fpList(b);
  const add = (sku, size, title) => {
    if (!sku || ffSkuKey(sku) === pk) return;
    const e = out.get(sku) || { sku, z: '', label: '' };
    const t = ffLine(ffValOf(size)), n = typeof bkSetInTitle === 'function' ? bkSetInTitle(ffValOf(title)) : 0;
    if (!e.z && t) { e.z = bkZKey(t, n); e.label = n && !bkSetIn(t) ? `${t} (Set of ${n})` : t; }
    out.set(sku, e);
  };
  const sizeOf = sku => { const m = fpGet(sku, b); return (m && m.va && m.va.size) || ''; };
  const titleOf = (sku, raw) => { const m = fpGet(sku, b); return (m && m.t) || (raw && raw.t) || ''; };
  if (list) list.forEach((raw, sku) => { if (raw && raw.lvl !== 'parent' && raw.psku && ffSkuKey(raw.psku) === pk) add(sku, sizeOf(sku) || raw.z, titleOf(sku, raw)); });
  if (p.asin) fpHealth(b).forEach(r => { if (r.parent === p.asin && r.sku) add(r.sku, sizeOf(r.sku), titleOf(r.sku) || r.title); });
  (CL.fyRead || []).forEach(x => { if (x.psku && ffSkuKey(x.psku) === pk) add(x.sku, x.va && x.va.size, x.t || (x.va && x.va.item_name)); });
  if (CL.cloned && CL.brand === b && CL.fpSrc && CL.fpSrc.sku && ffSkuKey(CL.fpSrc.sku) === pk) add(CL.cloned, CL.srcSize, CL.title);
  return [...out.values()];
}
// the copied SKU read with every attribute (Read every attribute from Amazon): its measurements without another call
const fpSelf = p => (CL.readAll && CL.cloned && CL.attrs && p && CL.brand === p.brand && CL.fpSrc && CL.fpSrc.sku && ffSkuKey(CL.fpSrc.sku) === ffSkuKey(p.sku) ? CL.cloned : '');
/** The children read so far: [{ sku, z, label, m }] */
function fpRead(p) {
  const st = fpStore(), self = fpSelf(p);
  return fpKids(p).map(x => {
    if (x.sku === self) return { sku: x.sku, z: x.z, label: x.label, m: fpMeasOf(CL.attrs) };
    const g = st.get(p.brand + '|' + x.sku);
    return g ? { sku: x.sku, z: g.z || x.z, label: g.label || x.label, m: g.m || {} } : null;
  }).filter(Boolean);
}
const fpUnitKey = u => String(u || '').toLowerCase().replace(/[^a-z]/g, '').replace(/s$/, '');
/** The vote of the children of one size for one measurement: { v, u, n, of, label, opts } (a winner) · { tie, opts, of, label } ·
 *  { none, of, label } (no child of that size, or none of them has it). */
function fpVote(size, k) {
  const it = typeof ffItem === 'function' ? ffItem(size) : { z: size, n: 0 }, p = fpLive(), zk = bkZKey(it.z, it.n);
  if (!p || !zk) return null;
  const mk = [FP.ver, p.sku, FP.pm.k, zk, k, CL.readAll ? 1 : 0, (CL.fyRead || []).length].join('|');
  if (FP.vm.has(mk)) return FP.vm.get(mk);
  const kids = fpRead(p).filter(x => x.z && bkZSame(x.z, zk));
  const label = (kids[0] && kids[0].label) || (typeof ffItemText === 'function' ? ffItemText(size) : ffSizeText(size));
  const cnt = new Map();
  kids.forEach(x => { const q = x.m[k]; if (!q) return; const key = q.v + '|' + fpUnitKey(q.u); const e = cnt.get(key) || { v: q.v, u: q.u, n: 0 }; e.n++; cnt.set(key, e); });
  const opts = [...cnt.values()].sort((a, b) => b.n - a.n || Number(a.v) - Number(b.v));
  const res = !opts.length ? { none: true, of: kids.length, label } : opts.length > 1 && opts[0].n === opts[1].n ? { tie: true, opts, of: kids.length, label }
    : Object.assign({}, opts[0], { of: kids.length, label, opts });
  if (FP.vm.size > 3000) FP.vm.clear();
  FP.vm.set(mk, res);
  return res;
}
// Amazon's unit word as the template's list writes it ("pounds" → "Pounds"); none in the list: '' (asked), never a number
function fpUnitPick(col, u) {
  if (!u || /^[\d.,\s]+$/.test(u)) return '';
  const list = col && col.valid;
  if (!list || !list.length) return String(u).charAt(0).toUpperCase() + String(u).slice(1);
  return list.find(x => fpUnitKey(x) === fpUnitKey(u)) || '';
}
// the value column of a unit column (…length.unit → …length.value), and the unit column of a value column (in the template)
const fpValueName = name => String(name).replace(/\.unit$/, '.value');
const fpUnitCol = col => { const tpl = typeof FF !== 'undefined' && FF.tpl ? FF.tpl[ffPt()] : null, n = String(col.name).replace(/\.value$/, '.unit'); return tpl && tpl.cols ? tpl.cols.find(c => c.name === n) || null : null; };
/** ffCells: the family's value for this row's cell — null when the family does not decide it (another source then). A tie: the size's
 *  remembered value, else '' (asked, never guessed). The unit: the winner's, only when its number is the family's too (a number typed
 *  for this row keeps our own unit). */
function fpCell(col, row) {
  if (!row || row.parent || row.imp) return null;
  const c = fpColOf(col.name);
  if (!c || !fpLive()) return null;
  const w = fpVote(ffRowZt(row), c.k);
  if (!w || w.none) return null;
  if (c.part === 'unit') {
    if (w.tie || (typeof ffTypedHere === 'function' && ffTypedHere(row, fpValueName(col.name)))) return null;
    return fpUnitPick(col, w.u);
  }
  if (w.tie) return (typeof ffSizeMemOf === 'function' && ffSizeMemOf(col.name, ffRowZt(row))) || '';
  // its unit must be one the template takes (the family's centimetres never go in beside "Inches"): else the family does not decide it
  const uc = fpUnitCol(col);
  if (uc && !fpUnitPick(uc, w.u)) return null;
  return w.v;
}
/** A measurement the family is split on for this row: nothing fills it by itself (not from the size either) — it is asked. */
function fpAsk(row, col) {
  if (!row || row.parent || row.imp || !fpLive()) return false;
  const c = fpColOf(col.name);
  if (!c || c.part !== 'value') return false;
  const w = fpVote(ffRowZt(row), c.k);
  return !!(w && w.tie);
}
// "20 Pounds"
const fpVU = o => `${o.v} ${String(o.u).charAt(0).toUpperCase() + String(o.u).slice(1)}`;
/** Fill for all rows, beside a size's box: where its value comes from — "from the family: 7 of 10 (60x60)", or the family's values when it
 *  is a tie or the family has no child of that size. */
function fpSrcHtml(col, size, label) {
  const c = fpColOf(col.name), p = fpLive();
  if (!c || c.part !== 'value' || !p) return '';
  const w = fpVote(size, c.k);
  if (!w) return '';
  const typed = ((ffS().bySize || {})[col.name] || {})[String(size).toLowerCase()];
  const t = typed != null && String(typed).trim() !== '';
  if (w.tie) return `<small class="fp-src fp-ask" data-fp-src="tie">the family is split${t ? '' : ' — type it'}: ${fpEsc(w.opts.slice(0, 4).map(o => `${fpVU(o)} (${o.n})`).join(' · '))} of ${w.of} (${fpEsc(w.label)})</small>`;
  if (w.none) {
    const fam = fpFamVals(c.k);
    return `<small class="fp-src fp-ask" data-fp-src="none">${w.of ? `the family's ${fpEsc(w.label)} children don't have it` : `no ${fpEsc(label || ffSizeText(size))} child in the family`}${fam ? ` — the family has: ${fpEsc(fam)}` : ''}</small>`;
  }
  return `<small class="fp-src" data-fp-src="vote">${t ? `typed — the family's: ${fpEsc(fpVU(w))}, ` : 'from the family: '}${w.n} of ${w.of} (${fpEsc(w.label)})</small>`;
}
// every size's winner (or its values) for one measurement: "20 Pounds (60x60) · 25 Pounds (60x90)"
function fpFamVals(k) {
  const p = fpLive();
  if (!p) return '';
  const by = new Map();
  fpRead(p).forEach(x => { if (x.z && x.m[k] && !by.has(x.z)) by.set(x.z, x.label); });
  return [...by.entries()].slice(0, 5).map(([z, label]) => { const w = fpVote(label, k); return w && !w.none ? (w.tie ? `${w.opts.map(fpVU).join(' / ')} (${label})` : `${fpVU(w)} (${label})`) : ''; }).filter(Boolean).join(' · ');
}
/** The line on step 3: "Reading the family's measurements 7/12 (read only)…" / what was read. */
function fpProgHtml() {
  const p = fpLive();
  if (!p) return '';
  if (FP.busy) return `<div class="fp-prog muted" data-fp-prog><span class="spin"></span> Reading the family's measurements ${FP.done}/${FP.todo} (read only)…</div>`;
  const n = fpRead(p).length;
  if (!n && !FP.last) return '';
  const l = FP.last && FP.last.sku === p.sku ? FP.last : null;
  return `<div class="fp-prog muted" data-fp-prog>Family measurements: ${n} ${n === 1 ? 'child' : 'children'} of ${fpEsc(p.sku)} read (read only)`
    + (l && l.fail ? ` · ${l.fail} could not be read` : '') + (l && l.more ? ` · ${l.more} more not read (at most ${FP_READ_MAX})` : '') + '</div>';
}
function fpPaint() {
  if (typeof document === 'undefined' || !document.querySelector) return;
  if (typeof tgDraw === 'function' && !tgDraw.in) return tgDraw(fpPaint);         // (12 Dec 2026) never under the typing (type-guard.js)
  const el = document.querySelector('[data-fp-prog]');
  if (el && 'outerHTML' in el) { try { el.outerHTML = fpProgHtml() || '<div data-fp-prog></div>'; } catch (e) { /* the next draw */ } }
}
/** Step 3 opened (Existing listing, an existing parent): the children of the sizes being made are read from Amazon — read only, one at a
 *  time, at most FP_READ_MAX per parent; a child read before (this week, this browser) is not read again. → how many were read. */
async function fpEnsure() {
  const p = fpLive();
  if (!p || FP.busy || typeof baCall !== 'function') return 0;
  const st = fpStore(), self = fpSelf(p);
  const need = [...new Set(ffRows().filter(r => !r.parent && !r.imp).map(r => bkZKey(r.size, r.setN)).filter(Boolean))];
  if (!need.length) return 0;
  const want = fpKids(p).filter(x => (x.z ? need.some(k => bkZSame(k, x.z)) : true) && x.sku !== self && !st.has(p.brand + '|' + x.sku) && !FP.tried.has(p.brand + '|' + x.sku))
    .sort((a, b) => (!a.z) - (!b.z));
  const room = Math.max(0, FP_READ_MAX - (FP.used.get(p.sku) || 0));
  const todo = want.slice(0, room);
  if (!todo.length) return 0;
  Object.assign(FP, { busy: true, done: 0, todo: todo.length });
  fpPaint();
  let n = 0, fail = 0;
  for (const x of todo) {
    FP.tried.add(p.brand + '|' + x.sku);
    try {
      const r = await baCall({ lfix: 'get', brand: p.brand, sku: x.sku });
      if (r && r.ok && r.attributes) {
        const A = r.attributes, z0 = ffLine(ffValOf(((A.size || [])[0]) || '')), tn = typeof bkSetInTitle === 'function' ? bkSetInTitle(ffValOf(((A.item_name || [])[0]) || '')) : 0;
        const z = z0 ? (tn && !bkSetIn(z0) ? `${z0} (Set of ${tn})` : z0) : x.label;
        // (12 Dec 2026, 3rd) + a few words of its offer (Shipping Template, Skip Offer …): the family's value (template-words.js)
        st.set(p.brand + '|' + x.sku, { at: Date.now(), z: z ? bkZKey(z) : x.z, label: z || x.label, m: fpMeasOf(A), w: typeof tpwKeep === 'function' ? tpwKeep(A) : undefined });
        n++;
      } else fail++;
    } catch (e) { fail++; }
    FP.done++;
    FP.used.set(p.sku, (FP.used.get(p.sku) || 0) + 1);
    fpPaint();
  }
  FP.busy = false;
  FP.ver++;
  FP.last = { sku: p.sku, n, fail, more: want.length - todo.length };
  fpStoreSave();
  if (typeof FF !== 'undefined') FF.memo.k = '';
  if (typeof ffRedraw === 'function') ffRedraw();
  return n;
}
