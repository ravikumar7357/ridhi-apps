/* ================= LISTING · CREATE LISTING & PRE-SUBMIT CHECK (roadmap #8, 20 Nov 2026) =================
 * Screen: Listing → 1 · Fix & improve → Create Listing (#paneCreate / #clPane, drawn whole here). Same cards and buttons as the
 *       other Listing pages. Nothing runs when the screen opens: every read, check and send is a person's click.
 * START — two ways:
 *   Clone an existing SKU (a new colour or size in a family): its product type, parent, variation theme and attributes from what
 *       Sellora already holds (the ListingMatch cache, lmGet) — "Read every attribute from Amazon" (?lfix=get) copies all of them.
 *       Pictures and the product identifier are never copied (pictures: the Image Manager after; a new listing needs its own UPC).
 *       The person types the new SKU, its colour / size and the price.
 *   B · New — from competitors (30 Nov 2026, create-new.js): up to 5 competitor ASINs read (read-only), our facts typed, 3 titles /
 *       7 bullets / Item Highlights / description / keywords written and checked, "Use selected" fills this form (CL.mode 'new').
 *   From a Research product: Sellora keeps no saved research / costing record yet, so this is shown greyed out
 *       ("No research records yet") — never invented.
 * REQUIRED FIELDS — the product type's schema through the existing ?lfix=schema (its required list, then each one's shape), kept with the
 *       draft: required first, grouped Basics · Variation · Content · Offer · Shipping, each Filled / Missing; the rest folded under
 *       "Good to fill".
 * CONTENT — title, 5 bullets, description, search terms, judged by the SAME shared rules as every suggestion (listing-ai.js aiCheck:
 *       the title rules — template, 60–75, the 74–75 short forms — the protected words of the suggestion-words rule, IP & Trademark Guard,
 *       lrKwCheck's 249 bytes, our brand words); each problem with its priority chip (listing-priority.js).
 * ✨ AI write (hidden until AI is set up) — the shared aiAsk, with the APPROVED house style of the product type; a suggestion beside
 *       each field, usable only when it passes our rules.
 * PRE-SUBMIT CHECK — our checks (all must pass) + "Check with Amazon" (Amazon's VALIDATION_PREVIEW through the backend's
 *       lcreate=put, nothing created). The test site cannot ask Amazon: "Amazon check runs on live Sellora" — never a fake pass.
 * CREATE — only through THE ONE SEND PATH (listing-send-check.js): Amazon's check → the person approves → send → read again →
 *       Listing History "Created". A new SKU cannot be put back: "Close this listing" (quantity 0, the same send path) instead.
 *       Disabled on the test site and on a local copy ("Test site — not sent to Amazon"). After: "Add pictures in Image Manager".
 * DRAFT — kept in this browser (IndexedDB), so a refresh loses nothing; "Clear draft".
 * Backend: Pricing-API/ListingCreate.gs (lcreatePut_, one Code.gs doPost line). Main functions: clOpen, clDraw, clClone, clReadAll,
 *       clSchemaRead, clChecks, clPreSubmit, clAmazonCheck, clCreate, clClose, clAiWrite, clDraftSave, clDraftLoad, clDraftClear.
 *       Every name starts with cl / CL. */

const CL_GROUPS = ['Basics', 'Variation', 'Content', 'Offer', 'Shipping'];
const CL_CONTENT = ['item_name', 'bullet_point', 'product_description', 'generic_keyword'];
const CL_VARIATION = /^(parentage_level|child_parent_sku_relationship|variation_theme|color|color_name|size|size_name|style|style_name|pattern_name)$/;
const CL_OFFER = /^(purchasable_offer|list_price|condition_type|condition_note|fulfillment_availability|merchant_shipping_group|max_order_quantity|skip_offer|product_tax_code|offering_start_date|gift_options|item_package_quantity)$/;
const CL_SHIP = /^(item_package_dimensions|item_package_weight|item_dimensions|item_weight|item_length_width|number_of_boxes|batteries_required|batteries_included|supplier_declared_dg_hz_regulation|country_of_origin)$/;
const CL_NEVER_COPY = /image_locator|^externally_assigned_product_identifier$|^merchant_suggested_asin$/;   // pictures, another listing's product id
const CL_SKU_RE = /^[A-Za-z0-9._\-\/ ]{1,40}$/;
const CL_DB = 'sellora-create', CL_DB_STORE = 'draft', CL_DB_KEY = 'draft';
const CL_SCREEN = 'Create Listing';
// THE 3-STEP WIZARD (create-wizard.js, 30 Nov 2026) draws the screen; the old one-SKU form is "Single SKU, no flat file" (CL.view 'single').
// Tests of the old form switch it off (the loader's setClWizard).
let CL_WIZARD = true;
const clWizardOn = () => CL_WIZARD && CL.view !== 'single' && typeof cwDraw === 'function';
let CL = clBlank();
let CL_STORE = null;              // the draft store (IndexedDB; tests give their own with clStoreUse)
let CL_SAVE_T = 0;

function clBlank() {
  return { brand: 'SP', src: '', cloned: '', srcTitle: '', pt: '', parentSku: '', parentAsin: '', theme: '', attrs: {}, readAll: false, srcColour: '', srcSize: '',
    sku: '', colour: '', size: '', price: '', title: '', bullets: ['', '', '', '', ''], desc: '', kw: '', fields: {},
    schema: null, msg: '', amz: null, sent: null, savedAt: 0, ai: {}, busy: '',
    mode: 'clone', cn: null, newFamily: false,
    step: 1, view: '', wb: null, brandName: '', ff: null };   // the wizard's step, the one-SKU form ('single'), our basics, the brand's name, the rows          // mode: 'clone' (A · From our SKU) | 'new' (B · New — from competitors, create-new.js)
}
// Mode B with its content put in the form ("Use selected"): the rest of Create Listing works on it as on a clone.
const clNewUsed = () => CL.mode === 'new' && !!(CL.cn && CL.cn.used);
const clEsc = s => String(s == null ? '' : s).replace(/[<>&"]/g, ch => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[ch]));
// The test site (its guard blocks every backend POST) and a copy run on this computer: never sent to Amazon from there.
const clTestSite = () => (typeof sqIsTest === 'function' && sqIsTest()) || (typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1|0\.0\.0\.0|)$/.test(location.hostname || ''));
const clVal = v => (typeof sqValText === 'function' ? sqValText(v) : (v || []).map(x => (x && x.value != null ? x.value : '')).join(' · '));
// An attribute holds a value (any field besides the marketplace / language tags).
const clFilled = v => Array.isArray(v) && v.some(e => e && Object.keys(e).some(k => k !== 'marketplace_id' && k !== 'language_tag' && e[k] != null && e[k] !== '' && !(Array.isArray(e[k]) && !e[k].length)));
const clGroupOf = name => (CL_CONTENT.includes(name) ? 'Content' : CL_VARIATION.test(name) ? 'Variation' : CL_OFFER.test(name) ? 'Offer' : CL_SHIP.test(name) ? 'Shipping' : 'Basics');
const clOne = v => ({ value: v, language_tag: 'en_US' });

/* ============================================================================================
 * 1. THE DRAFT (IndexedDB, this browser only)
 * ============================================================================================ */
function clIdb() {
  const open = () => new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') return rej(new Error('no IndexedDB'));
    const rq = indexedDB.open(CL_DB, 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore(CL_DB_STORE);
    rq.onsuccess = () => res(rq.result);
    rq.onerror = () => rej(rq.error);
  });
  const run = (mode, fn) => open().then(db => new Promise((res, rej) => { const tx = db.transaction(CL_DB_STORE, mode); const st = tx.objectStore(CL_DB_STORE); const rq = fn(st); rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); }));
  return { get: () => run('readonly', st => st.get(CL_DB_KEY)), put: v => run('readwrite', st => st.put(v, CL_DB_KEY)), del: () => run('readwrite', st => st.delete(CL_DB_KEY)) };
}
const clStore = () => CL_STORE || (CL_STORE = clIdb());
function clStoreUse(store) { CL_STORE = store; }
// What a draft keeps: the form and what was read for it (not the answers of a run).
const clDraftOf = () => { const d = JSON.parse(JSON.stringify(CL)); delete d.busy; delete d.amz; delete d.msg; d.savedAt = Date.now(); return d; };
async function clDraftSave() {
  try { await clStore().put(clDraftOf()); CL.savedAt = Date.now(); } catch (e) { /* private window: the form stays on screen */ }
}
// Saved a moment after the last keystroke.
function clDraftSoon() { clearTimeout(CL_SAVE_T); CL_SAVE_T = setTimeout(clDraftSave, 600); }
async function clDraftLoad() {
  let d = null;
  try { d = await clStore().get(); } catch (e) { d = null; }
  if (d && typeof d === 'object') { if (d.pt && d.src && d.cloned == null) d.cloned = d.src;   // a draft from before 30 Nov: its clone is its SKU box
    CL = Object.assign(clBlank(), d, { busy: '', amz: null, msg: `Draft restored (saved ${new Date(d.savedAt || Date.now()).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}).` }); return true; }
  return false;
}
/** Clear draft: EVERYTHING goes (typed, copied, fetched, written, the rows and the chosen template); the tab and the brand stay. */
async function clDraftClear() {
  try { await clStore().del(); } catch (e) { /* nothing kept */ }
  const brand = CL.brand, mode = CL.mode, view = CL.view;
  if (typeof cwReset === 'function') cwReset({ mode });
  else CL = clBlank();
  CL.brand = brand;
  CL.mode = mode === 'new' ? 'new' : 'clone';
  CL.view = view;
  CL.msg = 'Draft cleared.';
  clDraw();
}

/* ============================================================================================
 * 2. START: clone a SKU (or a research record — none kept yet)
 * ============================================================================================ */
// The research / costing records Sellora keeps for new products (none yet: the option is greyed out, never invented).
const clResearch = () => (typeof RESEARCH_SAVED !== 'undefined' && Array.isArray(RESEARCH_SAVED) ? RESEARCH_SAVED : []);
/** CLONE (fixed 30 Nov 2026). Create Listing never loaded the listing cache itself: a clone found the SKU only when another screen had
 *  already loaded a fresh copy (under 24 h) — else "not in the auto refresh data". Now:
 *    1 the cache in memory → copied at once (as before);
 *    2 not loaded yet → "Loading listings…": this browser's saved copy (lmEnsure), then the backend's copy being read (lmRefresh);
 *    3 still not there → read straight from Amazon (?lfix=get — read-only), every attribute;
 *    4 "not found" only when Amazon has no such SKU for this brand either.
 *  Returns true at once when the cache holds it (step 1), else a promise of true / false. */
function clClone(srcSku, o) {
  o = o || {};
  const sku = String(srcSku || '').trim();
  if (!sku) { clSrcSay('Type the SKU to copy.'); return false; }
  CL.asinPick = null;
  // (2 Dec 2026) an ASIN typed instead of our SKU: our SKU(s) on it from the listing cache (both brands)
  if (!o.amazon && CL_ASIN_RE.test(sku)) return clCloneAsin(sku.toUpperCase());
  // (2 Dec 2026) the brand not chosen yet ("— choose —"): the SKU is looked up in BOTH brands' listings and the brand set from it
  const chosen = clBrandChosen();
  const find = () => (typeof lmGet === 'function' ? lmGet(sku, chosen ? CL.brand : '') : null);
  const take = m => { if (!chosen && m.brand) CL.brand = m.brand; return clCloneTake(sku, m, false); };
  const m = !o.amazon ? find() : null;
  if (m) return take(m);
  return (async () => {
    let got = null;
    if (!o.amazon && typeof lmEnsure === 'function') {
      CL.busy = 'load'; clSrcSay(`Reading ${sku}…`);
      try { await lmEnsure(); } catch (e) { /* the backend's copy next */ }
      got = find();
      if (!got && typeof lmRefresh === 'function') {
        try { await Promise.race([Promise.resolve(lmRefresh()), new Promise(r => setTimeout(r, CL_LOAD_WAIT_MS))]); } catch (e) { /* Amazon next */ }
        got = find();
      }
    }
    if (got) { CL.busy = ''; take(got); clDraw(); return true; }
    const loading = !o.amazon && !clCacheReady(chosen ? CL.brand : '');
    // no brand: Amazon cannot be asked (each brand is its own seller account) — say so, never silent
    if (!chosen) {
      CL.busy = '';
      clSrcSay(loading ? `Choose the brand first — our listings are still loading, so ${sku} could not be looked up in them yet.`
        : `Choose the brand first — ${sku} is not in our listings of either brand (Ridhi / Whimsical Corner or CPC), so Amazon has to be asked for one brand.`);
      return false;
    }
    // not in the cache (or the cache could not be read): straight from Amazon — a read, nothing is changed there
    const b = CL.brand;
    CL.busy = 'load'; clSrcSay(`Reading ${sku} from Amazon (read-only)…`);
    let r = null;
    try { r = typeof baCall === 'function' ? await baCall({ lfix: 'get', brand: b, sku }) : null; } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
    CL.busy = '';
    const brandName = b === 'CPC' ? 'CPC' : 'Ridhi';
    if (!r || !r.ok || !r.attributes || !Object.keys(r.attributes).length) {
      // the real reason: not found (Amazon's 404, or an empty answer), our listings still loading, or Amazon's own error
      const err = r && r.error ? String(r.error).slice(0, 200) : '';
      const notFound = !r || r.ok || Number(r.status) === 404 || /\b404\b|NOT_FOUND|not found/i.test(err);
      clSrcSay(!notFound ? `Could not read ${sku} — Amazon error: ${err || 'no answer'}${loading ? ' (our listings are still loading too)' : ''}. Try again in a minute.`
        : `${sku} was not found: it is not in the auto refresh data of ${brandName}${loading ? ' (still loading — try again in a minute)' : ''}, and Amazon has no SKU ${sku} for ${brandName} either${err ? ` (${err.slice(0, 160)})` : ''} — check the brand and the SKU.`);
      return false;
    }
    clCloneTake(sku, clFromAmazon(sku, b, r), true);
    clDraw();
    return true;
  })();
}
// An Amazon ASIN: B0 and 8 more letters / digits.
const CL_ASIN_RE = /^B0[A-Z0-9]{8}$/i;
/** Our SKUs on one ASIN, from the listing cache of both brands: [{ sku, brand, t, qty }] — the one with stock first. */
function clSkusOfAsin(asin) {
  const out = [];
  if (typeof LM === 'undefined' || !LM.list) return out;
  ['SP', 'CPC'].forEach(b => {
    const list = LM.list[b];
    if (!list || typeof list.forEach !== 'function') return;
    list.forEach((raw, sku) => { if (raw && String(raw.asin || '').toUpperCase() === asin) out.push({ sku, brand: b, t: raw.t || '', qty: Number(raw.qty != null ? raw.qty : raw.fba) || 0 }); });
  });
  return out.sort((a, b) => b.qty - a.qty || a.sku.localeCompare(b.sku));
}
/** (2 Dec 2026) An ASIN in "Our SKU": one SKU of ours on it → copied; several → the user picks (buttons under the box); none → said. */
async function clCloneAsin(asin) {
  let hits = clSkusOfAsin(asin);
  if (!hits.length && typeof lmEnsure === 'function') {
    CL.busy = 'load'; clSrcSay(`Reading ${asin}… (finding our SKU on this ASIN)`);
    try { await lmEnsure(); } catch (e) { /* the backend's copy next */ }
    hits = clSkusOfAsin(asin);
    if (!hits.length && typeof lmRefresh === 'function') {
      try { await Promise.race([Promise.resolve(lmRefresh()), new Promise(r => setTimeout(r, CL_LOAD_WAIT_MS))]); } catch (e) { /* said below */ }
      hits = clSkusOfAsin(asin);
    }
    CL.busy = '';
  }
  if (!hits.length) {
    clSrcSay(!clCacheReady('') ? `${asin} looks like an ASIN — our listings are still loading, so its SKU could not be found yet. Try again in a minute, or type our SKU.`
      : `This ASIN isn't one of our listings (${asin}) — type our SKU, or check the ASIN.`);
    return false;
  }
  if (hits.length > 1) {
    CL.asinPick = { asin, hits: hits.slice(0, 12) };
    clSrcSay(`${asin} has ${hits.length} SKUs of ours — pick the one to copy:`);
    return false;
  }
  return clCloneSku(hits[0].sku, hits[0].brand);
}
// Copy one SKU of a known brand (an ASIN's pick): the brand follows it, the box shows the SKU.
function clCloneSku(sku, brand) {
  CL.asinPick = null;
  if (brand) CL.brand = brand;
  CL.src = sku;
  if (typeof cwWb === 'function' && clWizardOn() && brand) { const wb = cwWb(); if (!wb.brandName || (CW_BRANDS.find(x => x[0] === wb.brandName) || [])[1] !== brand) wb.brandName = brand === 'CPC' ? 'CPC' : 'Ridhi'; }
  const r = clClone(sku);
  clDraw();
  return r;
}
// (2 Dec 2026) Has the user chosen the brand? In the steps: the Brand box (not "— choose —"); the one-SKU form always has one.
const clBrandChosen = () => !(clWizardOn() && typeof cwWb === 'function') || !!cwWb().brandName;
// Is the listing cache usable (for this brand, or for either)? Without listing-match.js: treated as ready.
const clCacheReady = b => (typeof lmOk === 'function' ? !!lmOk(b || '') : true);
// The clone's status in words — shown under the Our SKU box (and as the page's message), then drawn.
function clSrcSay(t) { CL.msg = t; CL.srcMsg = t; clDraw(); }
const CL_LOAD_WAIT_MS = 20000;            // how long a clone waits for the backend's copy of the listing cache before asking Amazon
// Amazon's own read of a listing (?lfix=get) in the shape of a ListingMatch record (lmGet), plus every attribute.
function clFromAmazon(sku, b, r) {
  const A = r.attributes || {};
  const one = k => { const v = (A[k] || [])[0]; return v && v.value != null ? String(v.value) : ''; };
  const row = ((typeof HEALTH !== 'undefined' && HEALTH[b] && HEALTH[b].rows) || []).find(x => x.sku === sku);
  const rel = (A.child_parent_sku_relationship || [])[0] || {};
  return { sku, pt: r.productType || '', t: one('item_name') || r.title || '', bl: (A.bullet_point || []).map(x => String(x.value || '')).filter(Boolean), d: one('product_description'),
    kw: (A.generic_keyword || []).map(x => String(x.value || '')).filter(Boolean).join(' '), psku: rel.parent_sku || '', theme: ((A.variation_theme || [])[0] || {}).name || '',
    itk: one('item_type_keyword'), va: { color: one('color'), size: one('size') }, cat: { pa: row && row.parent ? [row.parent] : [] }, attrs: A };
}
// The clone itself: product type, parent, theme, the variation and content values, the attributes it holds (Amazon's read: all of them).
function clCloneTake(sku, m, fromAmazon) {
  const va = m.va || {};
  CL.srcMsg = '';
  let attrs = {};
  if (fromAmazon) Object.keys(m.attrs || {}).forEach(k => { if (!CL_NEVER_COPY.test(k)) attrs[k] = JSON.parse(JSON.stringify(m.attrs[k])); });
  else {
    Object.keys(va).forEach(k => { if (va[k]) attrs[k] = [clOne(va[k])]; });
    if (m.itk) attrs.item_type_keyword = [clOne(m.itk)];
  }
  // another product type than before: its old colour, size, material and text go first (create-wizard.js cwPtChange)
  if (typeof cwPtChange === 'function' && CL.pt && m.pt && String(m.pt).toUpperCase() !== String(CL.pt).toUpperCase()) cwPtChange(m.pt);
  // (11 Dec 2026, 3rd) fpSrc: the copied SKU's own parent (the Parent SKU box starts with it and can go back to it — family-parent.js)
  const fpSrc = { sku: m.psku || '', asin: ((m.cat && m.cat.pa) || [])[0] || '', theme: m.theme || '' };
  // the same SKU read again (every attribute): a parent typed in the box stays
  const keepPar = CL.cloned === sku && CL.fpSrc && String(CL.parentSku || '').trim() !== String(CL.fpSrc.sku || '').trim() ? { parentSku: CL.parentSku, parentAsin: CL.parentAsin } : null;
  if (typeof fpReset === 'function') fpReset();
  Object.assign(CL, { src: sku, cloned: sku, srcTitle: m.t || '', pt: m.pt || '', parentSku: m.psku || '', parentAsin: ((m.cat && m.cat.pa) || [])[0] || '', theme: m.theme || '', attrs, readAll: !!fromAmazon, fpSrc,
    srcColour: va.color || '', srcSize: va.size || '', title: m.t || '', bullets: (m.bl || []).concat(['', '', '', '', '']).slice(0, Math.max(5, (m.bl || []).length)), desc: m.d || '', kw: m.kw || '',
    colour: '', size: '', sku: '', amz: null, sent: null, ai: {}, schema: CL.schema && CL.schema.pt === m.pt ? CL.schema : null,
    msg: fromAmazon ? `Copied from ${sku}, read from Amazon (it is not in the listing cache): product type ${m.pt || '—'}${m.psku ? ', parent ' + m.psku : ''}${m.theme ? ', theme ' + m.theme : ''}, every attribute (pictures and the product identifier are not copied). Type the new SKU, its colour / size and price.`
      : `Copied from ${sku}: product type ${m.pt || '—'}${m.psku ? ', parent ' + m.psku : ''}${m.theme ? ', theme ' + m.theme : ''}. Type the new SKU, its colour / size and price — or read every attribute from Amazon.` });
  if (keepPar) Object.assign(CL, keepPar);
  // (13 Dec 2026) THE MODEL'S OWN TEXT, as copied (text-model.js tmSrc): title, bullets, description, search terms and Item Highlights —
  // every row is a ditto of it; what is chosen later (Use all, edits) never changes it
  const hlA = (attrs.title_differentiation || []).map(v => String((v && v.value) || '').trim()).filter(Boolean).join(' ');
  const pnA = ((attrs.pattern_name || attrs.pattern || [])[0] || {}).value || '';
  CL.srcText = { t: m.t || '', bl: (m.bl || []).map(x => String(x || '').trim()).filter(Boolean), d: m.d || '', kw: m.kw || '', hl: hlA || (Array.isArray(m.hl) ? m.hl.join(' ') : String(m.hl || '')).trim(),
    psku: m.psku || '', design: String(pnA || '').trim() };
  // the steps: our basics from THIS SKU only (brand, product name, material) — colour and size stay empty, the SKU's only as a placeholder
  if (clWizardOn() && typeof cwWb === 'function') {
    const wb = cwWb(), one = k => { const v = (attrs[k] || [])[0]; return v && v.value != null ? String(v.value) : String(va[k] || ''); };
    const br = one('brand');
    wb.brandName = /whimsical/i.test(br) ? 'Whimsical Corner' : CL.brand === 'CPC' ? 'CPC' : 'Ridhi';
    // (14 Dec 2026) MY HAND EDITS ALWAYS WIN: a basic the person typed (create-wizard.js wb.hand) stays as typed — the copied value is what
    // "Undo my edit" puts back; the rest: this SKU's product name and material, colour / size / pack / price empty (the brand follows the SKU)
    const auto = { product: typeof cnProductOf === 'function' ? cnProductOf(m.pt) : wb.product, material: one('material') || one('fabric_type') || '', colours: '', sizes: '', pack: '', price: '' };
    const hand = wb.hand || {}, kept = [];
    wb.handWas = wb.handWas || {};
    Object.keys(auto).forEach(k => { if (hand[k]) { wb.handWas[k] = auto[k]; if (String(wb[k] || '').trim()) kept.push(k); } else wb[k] = auto[k]; });
    if (typeof cwSync === 'function') cwSync();
    CL.msg = `Copied ${sku}: product type ${m.pt || '—'}${m.psku ? ', parent ' + m.psku : ''}. ${kept.length ? `Kept as you typed: ${kept.join(', ')}.` : 'Type the new colour(s), size(s) and price below.'}`;
    if (typeof cwAutoTpl === 'function') cwAutoTpl();
  }
  // the family's format: learnt again for this copy (siblings the cache lacks are read from Amazon) — family-format.js
  if (typeof fyAfterClone === 'function') fyAfterClone();
  clDraftSoon();
  return true;
}
/** "Read every attribute from Amazon" (a click): the source listing's whole attribute set (?lfix=get) — not its pictures, not its product id.
 *  Before a clone (a SKU typed, nothing copied yet): the clone itself, read from Amazon. */
async function clReadAll() {
  if (CL.src && CL.cloned !== CL.src) return clClone(CL.src, { amazon: true });
  if (!CL.src || typeof baCall !== 'function') return null;
  CL.busy = 'read';
  clDraw();
  try {
    const r = await baCall({ lfix: 'get', brand: CL.brand, sku: CL.src });
    const attrs = {};
    Object.keys(r.attributes || {}).forEach(k => { if (!CL_NEVER_COPY.test(k)) attrs[k] = JSON.parse(JSON.stringify(r.attributes[k])); });
    CL.attrs = attrs;
    CL.readAll = true;
    if (r.productType) CL.pt = r.productType;
    CL.msg = `Read ${Object.keys(attrs).length} attributes of ${CL.src} from Amazon (pictures and the product identifier are not copied).`;
  } catch (e) { CL.msg = 'Could not read it from Amazon: ' + String((e && e.message) || e); }
  CL.busy = '';
  clDraftSoon();
  clDraw();
  return CL.attrs;
}

/* ============================================================================================
 * 3. THE REQUIRED FIELDS (the existing ?lfix=schema: its required list, then each one's shape)
 * ============================================================================================ */
async function clSchemaRead() {
  if (!CL.pt || typeof baCall !== 'function') return null;
  CL.busy = 'schema';
  clDraw();
  try {
    // a name never asked before makes the backend read the product type's schema once — its answer carries the required list
    const first = await baCall({ lfix: 'schema', brand: CL.brand, pt: CL.pt, attrs: 'zz_sellora_required_' + Date.now().toString(36) });
    const required = ((first.attrs || {})._required || []).filter(n => typeof n === 'string');
    const shapes = {};
    for (let i = 0; i < required.length; i += 20) {
      const r = await baCall({ lfix: 'schema', brand: CL.brand, pt: CL.pt, attrs: required.slice(i, i + 20).join(',') });
      Object.assign(shapes, r.attrs || {});
    }
    delete shapes._required;
    CL.schema = { pt: CL.pt, brand: CL.brand, required, shapes, at: Date.now() };
    CL.msg = required.length ? `Amazon asks ${required.length} fields for ${CL.pt}.` : `Amazon named no required field for ${CL.pt}.`;
  } catch (e) { CL.msg = 'Could not read the required fields: ' + String((e && e.message) || e); }
  CL.busy = '';
  clDraftSoon();
  clDraw();
  return CL.schema;
}
// A field with one simple value (text / a list of allowed values): typed here. Others keep the clone's value.
function clSimple(shape) {
  const f = ((shape && shape.fields) || []).filter(x => !/\./.test(x.field));
  return f.length === 1 && f[0].field === 'value' ? f[0] : null;
}
/** The attributes the new listing is sent with: the clone's, then the person's own values, the content, variation and offer. */
function clAttributes() {
  const a = JSON.parse(JSON.stringify(CL.attrs || {}));
  Object.keys(a).forEach(k => { if (CL_NEVER_COPY.test(k) && k !== 'externally_assigned_product_identifier') delete a[k]; });
  // the clone's colour / size never go with the new listing: only what is typed (below)
  delete a.color; delete a.size;
  // the safe fields the family agrees on, where the clone holds none (brand, fabric, material, origin, dangerous goods, care, pattern, style)
  Object.entries(clFamFill()).forEach(([k, v]) => { if (!clFilled(a[k])) a[k] = v; });
  // item_shape from the NEW size (30 Nov 2026 — the same shape rule as the AI title): Square for 54x54, Round for a round size
  const F = clF();
  if (F && F.shape && (a.item_shape || F.famShape || clNewUsed())) a.item_shape = [clOne(F.shape)];
  Object.entries(CL.fields || {}).forEach(([k, v]) => { if (String(v).trim()) a[k] = k === 'externally_assigned_product_identifier' ? [{ type: 'upc', value: String(v).trim() }] : [clOne(String(v).trim())]; });
  if (CL.title) a.item_name = [clOne(CL.title)];
  const bl = (CL.bullets || []).map(s => String(s).trim()).filter(Boolean);
  if (bl.length) a.bullet_point = bl.map(clOne);
  if (CL.desc) a.product_description = [clOne(CL.desc)];
  if (CL.kw) a.generic_keyword = [clOne(CL.kw)];
  if (CL.colour) a.color = [clOne(CL.colour)];
  if (CL.size) a.size = [clOne(CL.size)];
  if (CL.parentSku) {
    a.parentage_level = [{ value: 'child' }];
    a.child_parent_sku_relationship = [{ child_relationship_type: 'variation', parent_sku: CL.parentSku }];
    if (CL.theme) a.variation_theme = [{ name: CL.theme }];
  }
  const price = Number(CL.price);
  if (price > 0) a.purchasable_offer = [{ currency: 'USD', our_price: [{ schedule: [{ value_with_tax: Math.round(price * 100) / 100 }] }] }];
  if (!a.condition_type) a.condition_type = [{ value: 'new_new' }];
  return a;
}
// The required fields and where each one stands: [{ name, title, group, filled, simple, fam }] — fam: the value came from the family
// (the clone or its siblings), not typed here.
function clRequired() {
  if (!CL.schema) return [];
  const a = clAttributes();
  return CL.schema.required.map(name => {
    const shape = CL.schema.shapes[name] || {};
    const filled = clFilled(a[name]);
    return { name, title: shape.title || name, group: clGroupOf(name), filled, simple: clSimple(shape), shape, fam: filled && clFromFamily(name) };
  });
}

/* ----- PREPARED FROM THE FAMILY (30 Nov 2026): only what is safe, never invented — unknown stays Missing ----- */
const CL_FAM_SAFE = ['brand', 'fabric_type', 'material', 'country_of_origin', 'supplier_declared_dg_hz_regulation', 'care_instructions', 'pattern', 'pattern_name', 'style', 'style_name'];
const CL_FAM_PLAIN = /^(country_of_origin|supplier_declared_dg_hz_regulation)$/;     // a code, no language tag
// The family's listings (the clone's siblings under the same parent) as Sellora holds them.
function clFamily() {
  if (!CL.parentAsin || typeof lmGet !== 'function') return [];
  return ((typeof HEALTH !== 'undefined' && HEALTH[CL.brand] && HEALTH[CL.brand].rows) || []).filter(r => r.parent === CL.parentAsin).map(r => lmGet(r.sku, CL.brand)).filter(Boolean);
}
/** The safe fields the clone does not hold, from the family: { name: attribute value }. Brand = the brand; dangerous goods = Not Applicable
 *  (when the schema allows it); fabric, material, origin, care, pattern, style = the value every sibling that has one agrees on. */
function clFamFill() {
  const out = {};
  if (!CL.src && !clNewUsed()) return out;
  const has = k => clFilled((CL.attrs || {})[k]);
  const allowed = (name, v) => { const s = CL.schema && CL.schema.shapes && CL.schema.shapes[name]; const e = s && clSimple(s) && clSimple(s).enum; return !e || e.map(x => String(x).toLowerCase()).includes(String(v).toLowerCase()); };
  const put = (name, v) => { out[name] = [CL_FAM_PLAIN.test(name) ? { value: v } : clOne(v)]; };
  if (!has('brand') && CL.brandName) put('brand', CL.brandName);
  if (!has('brand') && !out.brand) { let b = ''; try { b = typeof lrBrandName === 'function' ? lrBrandName({ brand: CL.brand }, (typeof LR !== 'undefined' && LR) || LR_DEFAULT) : ''; } catch (e) { b = ''; } if (b) put('brand', b); }
  if (!has('supplier_declared_dg_hz_regulation') && allowed('supplier_declared_dg_hz_regulation', 'not_applicable')) put('supplier_declared_dg_hz_regulation', 'not_applicable');
  const fam = clFamily();
  CL_FAM_SAFE.filter(n => n !== 'brand' && n !== 'supplier_declared_dg_hz_regulation' && !has(n)).forEach(n => {
    const vals = [...new Set(fam.map(m => String(((m.va || {})[n]) || '').trim()).filter(Boolean))];
    if (vals.length === 1 && allowed(n, vals[0])) put(n, vals[0]);
  });
  return out;
}
// A field's value came from the family (the clone's attributes or clFamFill) — not typed, not the content, not the new colour / size / shape.
// (2 Dec 2026) the typed size is kept exactly as typed — no size order suggestion (60x90 stays 60x90)
/* ----- LIKELY TYPOS before Check with Amazon (30 Nov 2026) — a suggestion only, one click to take it -----
 *  "1005 cotton" → "100% Cotton" (a percent typed as a 5); a colour, fabric or material 1–2 letters off one the family already writes
 *  ("Nature Spring" → "Natural Spring"). [{ k: 'colour' | a field name, label, from, to }] */
const CL_TYPO_FIELDS = { fabric_type: 'Fabric type', material: 'Material' };
function clTypos() {
  const out = [];
  if (!CL.src && !clNewUsed()) return out;
  const fam = clFamily();
  const near = (v, list) => {
    const a = String(v || '').trim().toLowerCase();
    if (a.length < 4 || typeof lrEdit !== 'function') return '';
    let best = '', bd = 3;
    [...new Set(list.map(x => String(x || '').trim()).filter(Boolean))].forEach(x => {
      const b = x.toLowerCase();
      if (b === a || Math.abs(b.length - a.length) > 2) return;
      const d = lrEdit(a, b, 2);
      if (d >= 1 && d <= 2 && d < bd) { bd = d; best = x; }
    });
    return best;
  };
  if (CL.colour) {
    const to = near(CL.colour, fam.map(m => (m.va || {}).color).concat(CL.srcColour ? [CL.srcColour] : []));
    if (to) out.push({ k: 'colour', label: 'Colour', from: CL.colour, to });
  }
  const a = clAttributes();
  Object.keys(CL_TYPO_FIELDS).forEach(name => {
    const v = String((CL.fields || {})[name] != null && String(CL.fields[name]).trim() ? CL.fields[name] : clVal(a[name]) || '').trim();
    if (!v) return;
    const pct = v.match(/^(\d{1,3})5\s+([A-Za-z][A-Za-z ]*)$/);
    if (pct && Number(pct[1]) > 0 && Number(pct[1]) <= 100) { out.push({ k: name, label: CL_TYPO_FIELDS[name], from: v, to: `${Number(pct[1])}% ${pct[2].replace(/\b[a-z]/g, ch => ch.toUpperCase())}` }); return; }
    const to = near(v, fam.map(m => (m.va || {})[name]));
    if (to) out.push({ k: name, label: CL_TYPO_FIELDS[name], from: v, to });
  });
  return out;
}
const clTypoHtml = t => `<div class="cl-typo" style="font-size:11.5px">Did you mean <b>${clEsc(t.to)}</b>? <button type="button" class="ghost im-b" data-cl="typofix" data-cl-k="${clEsc(t.k)}" data-cl-v="${clEsc(t.to)}">Use ${clEsc(t.to)}</button></div>`;
const clFromFamily = name => !String((CL.fields || {})[name] || '').trim() && !CL_CONTENT.includes(name) && !/^(color|size|item_shape|purchasable_offer|condition_type|parentage_level|child_parent_sku_relationship|variation_theme|externally_assigned_product_identifier)$/.test(name)
  && (clFilled((CL.attrs || {})[name]) || Object.prototype.hasOwnProperty.call(clFamFill(), name));

/* ----- THE NEW SKU FROM THE FAMILY'S PATTERN (30 Nov 2026) — RTC211-6090 (60x90) → RTC211-5454 for 54x54. Only once the new colour and
 *  size are typed and the SKU was really copied; only the size pattern — never "the next number" (that gave RTC211-80121). ----- */
// (11 Dec 2026, 3rd) RTC-148-6090 and RTC148-6090 are one SKU (flat-file.js ffTaken)
const clTaken = sku => !!sku && typeof ffTaken === 'function' ? ffTaken(sku) : !!sku && (['SP', 'CPC'].some(b => ((typeof HEALTH !== 'undefined' && HEALTH[b] && HEALTH[b].rows) || []).some(r => r.sku === sku)) || (typeof lmGet === 'function' && !!lmGet(sku)));
// (13 Dec 2026) the colour's code typed in step 2 ("Saffron = 305"), '' none
function clColourCode(colour) {
  try {
    const lines = typeof cwWb === 'function' && CL.wb ? cwWb().colours : typeof ffS === 'function' ? ffS().colours : '';
    const hit = (typeof ffColours === 'function' ? ffColours(lines) : []).find(x => String(x.colour).toLowerCase() === String(colour || '').toLowerCase());
    return hit ? String(hit.code || '').trim() : '';
  } catch (e) { return ''; }
}
/** → { sku, why, taken } or null. */
function clSkuSuggest() {
  if (!CL.src || CL.cloned !== CL.src) return null;
  // (13 Dec 2026) built like the Copy-from SKU (sku-pattern.js): a running number (R-TBG-508) → the next free number in its form; colour +
  // size (CPCRU-078-60120) → its prefix + OUR colour code + "-" + our size the way it writes sizes (CPCRU305-6090) — the dash rule
  const skp = typeof skpPattern === 'function' ? skpPattern() : null;
  if (skp && skp.kind === 'run' && !skpPfxTyped()) { const sku = skpRunner(skp, new Set())(); if (sku) return { sku, why: `built like ${CL.src}: a running number ${skpLabel(skp)} (last ${skp.lastSku})`, taken: clTaken(sku) }; }
  if (!CL.colour || !CL.size) return null;
  // (14 Dec 2026) the size written EXACTLY the way the Copy-from SKU writes its own (sku-size.js): one it cannot show is asked in step 3 —
  // no suggestion until then (never our Round sizes code by itself: RTCR296-60 → 90 Round is RTCR296-90)
  const zSku = typeof skzRowSize === 'function' ? skzRowSize(CL.size) : CL.size;
  const zz = typeof skzOf === 'function' ? skzOf(zSku) : null;
  if (zz && zz.ask) return null;
  if (skp && skp.kind === 'cs' && typeof skpSku === 'function') {
    const c = clColourCode(CL.colour);
    const sku = c ? skpSku(skp, { colour: CL.colour, code: c }, zSku) : '';
    if (sku) return { sku, why: `built like ${CL.src}: prefix + colour code ${c} + “-” + size (the dash rule)`, taken: clTaken(sku) };
  }
  const F = clF();
  const src = String(CL.src);
  // the clone's size: its size attribute, else the size its title names
  let old = (String(CL.srcSize || '').match(/\d+(?:\.\d+)?/g) || []).map(Number).slice(0, 3);
  if (!old.length && typeof hTitleSizes === 'function') { const t = hTitleSizes(CL.srcTitle || '')[0]; if (t) old = t.one ? [t.a] : t.c == null ? [t.a, t.b] : [t.a, t.b, t.c]; }
  if (F && F.nums && F.nums.length && old.length) {
    const oldRound = old.length === 1 || (old.length === 2 && old[0] === old[1] && /round|dia/i.test(String(CL.srcSize || '') + ' ' + String(CL.srcTitle || '')));
    const forms = (oldRound && typeof ffRoundCode === 'function' ? [ffRoundCode(old[0])] : []).concat(old.length === 1 ? [String(old[0])] : [old.join(''), old.slice().reverse().join(''), old.slice().sort((x, y) => x - y).join(''), old.slice().sort((x, y) => y - x).join('')]);
    for (const f of [...new Set(forms)]) {
      const m = src.match(new RegExp(`(^|[^0-9])(${f})(?![0-9])`));
      if (!m) continue;
      // the new size in the same order the old one was written in the SKU (smaller first when it was)
      const smallFirst = old.length === 1 || f === old.slice().sort((x, y) => x - y).join('');
      const n = F.round ? [F.nums[0]] : F.nums.slice().sort((x, y) => (smallFirst ? x - y : y - x));
      // (2 Dec 2026) a round size: one number, never the diameter twice — (14 Dec 2026) written like the copied SKU writes its own: our
      // Round sizes code only when it holds one (RTC305-6R), else the number (RTCR296-60 → 90); read by sku-size.js when it can be
      const tableUsed = oldRound && typeof ffRoundCode === 'function' && f === ffRoundCode(old[0]) && f !== String(old[0]);
      const code = zz && zz.code && zz.src && zz.src.from !== 'rule' ? zz.code : F.round ? (tableUsed ? ffRoundCode(F.nums[0]) : String(F.nums[0]).replace('.', '')) : n.join('');
      // (11 Dec 2026, 3rd) a new SKU: no "-" after the prefix (RTC-211-6090's family → RTC211-…)
      const made = src.slice(0, m.index + m[1].length) + code + src.slice(m.index + m[0].length), sku = typeof ffSkuNew === 'function' ? ffSkuNew(made) : made;
      if (made !== src) return { sku, why: `the family's pattern: ${src} is ${CL.srcSize}`, taken: clTaken(sku) };
    }
  }
  return null;                        // no size in the clone's SKU: no suggestion (the person types it)
}

/* ============================================================================================
 * 4. OUR RULES ON THE CONTENT (the shared aiCheck — one place, no copies)
 * ============================================================================================ */
/** The rules' view of the new listing: judged as the listing it is cloned from, with its own SKU, title, colour and size. */
function clCtx() {
  const b = CL.brand, sku = CL.sku || 'NEW-SKU';
  const c = typeof aiCtx === 'function' ? aiCtx(b, CL.src || sku) : { brand: b, sku, cfg: (typeof LR !== 'undefined' && LR) || LR_DEFAULT, rows: false, facts: {}, now: {} };
  const srcRow = ((typeof HEALTH !== 'undefined' && HEALTH[b] && HEALTH[b].rows) || []).find(r => r.sku === CL.src) || null;
  const row = Object.assign({}, srcRow || {}, { brand: b, sku, title: CL.title, shownTitle: CL.title, submittedTitle: CL.title, qty: null,
    content: Object.assign({}, (srcRow && srcRow.content) || {}, { title: CL.title, titleLen: CL.title.length }) });
  delete row._h;
  // the NEW colour and size only (30 Nov 2026): an empty box is empty — the clone's value is a grey placeholder, never used by a check or the AI
  const out = Object.assign(c, { sku, row, fresh: row, rows: !!(c.rows && srcRow), pt: CL.pt, asin: '',
    now: { title: CL.title, bullets: CL.bullets.slice(), desc: CL.desc, kw: CL.kw, hl: [] },
    facts: Object.assign({}, c.facts || {}, { colour: CL.colour || '', size: CL.size || '' }) });
  // …and the shape its new size says (Square for 54x54), for the word rules
  if (CL.size && typeof aiTitleFacts === 'function') {
    try { const F = clTitleFacts(out); if (F && F.shape) out.facts.shape = /oblong|rectangular/i.test(F.shape) ? 'rectangle' : F.shape.toLowerCase(); } catch (e) { /* the clone's shape */ }
  } else if (!CL.size) out.facts.shape = '';
  return out;
}
// The new listing's title facts, worked out once per colour / size (clCtx inside clWithCat — the catalogue sees the new listing).
function clF() {
  if ((!CL.src && !clNewUsed()) || !CL.size || typeof aiTitleFacts !== 'function') return null;
  const k = [CL.brand, CL.src, CL.colour, CL.size, CL.srcTitle, CL.srcColour, CL.srcSize].join('|');
  if (clF.k === k && clF.v) return clF.v;
  let v = null;
  try { v = clWithCat(() => clTitleFacts(clCtx())); } catch (e) { v = null; }
  clF.k = k; clF.v = v;
  return v;
}
// The new listing in the catalogue while it is judged (the title template is matched by the catalogue's sub-category), then out again.
function clWithCat(fn) {
  const b = CL.brand, sku = CL.sku || 'NEW-SKU';
  const cats = typeof LR_CAT !== 'undefined' ? LR_CAT : null;
  const src = cats && cats[b] && cats[b][CL.src];
  if (!cats || !src) return fn();
  const had = Object.prototype.hasOwnProperty.call(cats[b], sku);
  const was = cats[b][sku];
  cats[b][sku] = Object.assign({}, src, { color: CL.colour || '', size: CL.size || '' });
  try { return fn(); } finally { if (had) cats[b][sku] = was; else delete cats[b][sku]; }
}
// The protected words a new title keeps: the clone's (its brand, product, shape, material, print) with the new colour and size.
function clKeep(c) {
  if (typeof aiProtected !== 'function') return [];
  // the shape goes with the size (30 Nov 2026): a new size of another shape keeps the NEW shape word, never the clone's
  const F = CL.size ? clTitleFacts(c) : null;
  const newShape = F && F.shape && F.famShape ? F.shape : '';
  const base = aiProtected(CL.srcTitle || '', 'title', c.facts).filter(p => p.cls !== 'colour' && p.cls !== 'size' && !(newShape && p.cls === 'shape'));
  if (newShape) base.push({ text: newShape, cls: 'shape', keys: [typeof lrSwKey === 'function' ? lrSwKey(newShape) : newShape.toLowerCase()] });
  if (CL.colour) base.push({ text: CL.colour, cls: 'colour', keys: CL.colour.split(/\s+/).map(w => (typeof lrSwKey === 'function' ? lrSwKey(w) : w.toLowerCase())).filter(Boolean) });
  if (CL.size) base.push({ text: CL.size, cls: 'size', keys: [] });
  return base;
}
// The new listing's title facts (listing-ai.js aiTitleFacts): its colour and size, the shape its size says, the family's size format and order.
const clTitleFacts = c => (typeof aiTitleFacts === 'function' ? aiTitleFacts(c, { colour: CL.colour, size: CL.size, srcTitle: CL.srcTitle, srcColour: CL.srcColour, srcSize: CL.srcSize }) : null);
const clTidy = list => list.map(f => String(f).replace(/^(still|would add): /, ''));
/** The four content fields judged: { title, bullets, desc, kw } — each { pass, fails, notes }. */
function clChecks() {
  if (typeof aiCheck !== 'function') return { title: { pass: false, fails: ['the rules are not loaded'], notes: [] }, bullets: { pass: true, fails: [], notes: [] }, desc: { pass: true, fails: [], notes: [] }, kw: { pass: true, fails: [], notes: [] } };
  return clWithCat(() => {
    const c = clCtx();
    const out = {
      title: aiCheck(c, 'title', CL.title, { keep: clKeep(c) }),
      bullets: aiCheck(c, 'bullets', CL.bullets.map(s => String(s).trim()).filter(Boolean)),
      desc: aiCheck(c, 'desc', CL.desc),
      kw: aiCheck(c, 'kw', CL.kw),
    };
    Object.values(out).forEach(x => { const n0 = clTidy(x.fails).length; x.fails = clTidy(x.fails).filter(f => !(typeof pmRuleFail === 'function' && pmRuleFail(f))); if (x.fails.length !== n0) x.pass = !x.fails.length; });
    return out;
  });
}
// A failed check's priority (listing-priority.js), as if the listing were live: a trademark is Critical, a broken rule Important.
function clPrioKeys(fails, field) {
  const keys = [];
  if (fails.some(f => /another brand|risky word/i.test(f))) keys.push('tm');
  if (field === 'title') keys.push('title_template');
  if (field === 'kw' && fails.some(f => /bytes/.test(f))) keys.push('keyword_bytes');
  if (fails.some(f => /still (?:names|says)/.test(f))) keys.push('old_size');         // an old size / shape / colour left in the text (30 Nov 2026)
  if (fails.some(f => /^copies \d+ words from /.test(f))) keys.push('copied');      // a competitor's words (Create Listing B, create-new.js)
  return keys;
}
// In plain words on this screen (30 Nov 2026): Must fix · Should fix · Optional — the same chip look as the levels elsewhere.
const CL_PRIO_WORD = { crit: ['🔴', 'Must fix', 'is-r'], imp: ['🟠', 'Should fix', 'is-y'], wait: ['⚪', 'Optional', 'is-g'] };
function clPrio(fails, field) {
  if (typeof prLevel !== 'function' || !fails.length) return '';
  const w = CL_PRIO_WORD[prLevel({ stock: null, live: true, problems: clPrioKeys(fails, field) })] || CL_PRIO_WORD.wait;
  return `<span class="pr-chip ${w[2]}">${w[0]} ${w[1]}</span>`;
}
// An AI suggestion may be used when no Important or Critical issue is left (30 Nov 2026); without the priority file: when it passes.
function clAiOk(chk, field) {
  if (!chk) return false;
  if (chk.pass) return true;
  if (typeof prLevel !== 'function') return false;
  return prLevel({ stock: null, live: true, problems: clPrioKeys(chk.fails, field) }) === 'wait';
}

/* ============================================================================================
 * 5. THE PRE-SUBMIT CHECK — ours (all must pass) and Amazon's
 * ============================================================================================ */
function clPreSubmit() {
  const out = [];
  const add = (ok, t, why) => out.push({ ok: !!ok, t, why: why || '' });
  const all = ['SP', 'CPC'].flatMap(b => ((typeof HEALTH !== 'undefined' && HEALTH[b] && HEALTH[b].rows) || []).map(r => r.sku));
  const taken = CL.sku && (all.includes(CL.sku) || (typeof lmGet === 'function' && !!lmGet(CL.sku)));
  add(CL.sku && CL_SKU_RE.test(CL.sku) && !taken, 'A new SKU', !CL.sku ? 'type the new SKU' : !CL_SKU_RE.test(CL.sku) ? 'letters, numbers, . _ - / only, at most 40' : taken ? `${CL.sku} is already a listing of ours` : '');
  add(!!CL.pt, 'The product type', CL.pt ? '' : 'clone a SKU first');
  add(Number(CL.price) > 0, 'A price', Number(CL.price) > 0 ? '' : 'type the price in US dollars');
  if (CL.parentSku) {
    const sib = ['SP', 'CPC'].flatMap(b => ((typeof HEALTH !== 'undefined' && HEALTH[b] && HEALTH[b].rows) || []).filter(r => r.parent && r.parent === CL.parentAsin).map(r => lmGet && lmGet(r.sku, b)).filter(Boolean));
    const same = sib.find(m => String((m.va || {}).color || '').toLowerCase() === CL.colour.toLowerCase() && String((m.va || {}).size || '').toLowerCase() === CL.size.toLowerCase());
    add(CL.colour && CL.size && !same, 'Its own colour / size in the family', !CL.colour && !CL.size ? 'type the new colour / size' : !CL.colour ? 'type the new colour' : !CL.size ? 'type the new size' : same ? `${same.sku} already has this colour and size` : '');
  }
  const req = clRequired();
  const miss = req.filter(r => !r.filled);
  add(!!CL.schema && !miss.length, 'Every required field filled', !CL.schema ? 'read the required fields first' : miss.length ? `${miss.length} missing: ${miss.slice(0, 6).map(r => r.title).join(', ')}` : '');
  out[out.length - 1].k = 'req';
  const chk = clChecks();
  [['title', 'The title passes our title rules'], ['bullets', 'The bullets pass'], ['desc', 'The description passes'], ['kw', 'The search terms pass']].forEach(([k, t]) => add(chk[k].pass, t, chk[k].fails.join(' · ')));
  // "Check with Amazon" may run before the UPC and the pictures (the person adds those after); Create still needs every field
  const reqAmz = !!CL.schema && !miss.some(r => r.name !== 'externally_assigned_product_identifier');
  return { checks: out, pass: out.every(x => x.ok), amzPass: out.every(x => x.ok || (x.k === 'req' && reqAmz)), chk, req, miss };
}
/** "Check with Amazon": Amazon's VALIDATION_PREVIEW of the whole new listing (nothing is created). The test site cannot ask. */
async function clAmazonCheck() {
  if (clTestSite()) { CL.amz = { test: true, text: 'Amazon check runs on live Sellora' }; clDraw(); return CL.amz; }
  if (typeof imPost !== 'function') return null;
  CL.busy = 'amz';
  clDraw();
  let r;
  try { r = await imPost({ lcreate: 'put', brand: CL.brand, sku: CL.sku, productType: CL.pt, attributes: clAttributes(), apply: false, by: (typeof ME !== 'undefined' && ME && ME.email) || '' }); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
  if (r && /Unknown POST action/i.test(String(r.error || ''))) r.error = 'The backend has no Create Listing yet — ListingCreate.gs and its Code.gs line are not deployed';
  CL.amz = r && r.ok ? { ok: true, text: '✓ Amazon will accept it' + ((r.issues || []).length ? ` (${r.issues.length} warning${r.issues.length === 1 ? '' : 's'}: ${r.issues.map(i => i.message).slice(0, 3).join(' · ')})` : '') }
    : { ok: false, text: '✕ Amazon says no: ' + (typeof sqPlain === 'function' ? sqPlain(String((r && r.error) || 'no answer').replace(/^Amazon would reject this:\s*/i, '')) : String((r && r.error) || '')) };
  CL.busy = '';
  clDraw();
  return CL.amz;
}
/** Create: THE ONE SEND PATH — Amazon's check → the person approves → send → read again → Listing History "Created". */
function clCreate() {
  const pre = clPreSubmit();
  if (!pre.pass || clTestSite() || typeof sqSendWithCheck !== 'function') return null;     // Create: every check, the UPC too
  const job = { brand: CL.brand, sku: CL.sku, asin: '', label: CL.title || CL.sku,
    body: { lcreate: 'put', brand: CL.brand, sku: CL.sku, productType: CL.pt, attributes: clAttributes() },
    changes: [{ field: 'Created', old: '', new: CL.title, attr: '' }] };
  if (typeof aiWasUsed === 'function' && CL.aiUsed && CL.aiUsed.length) CL.aiUsed.forEach(t => typeof aiMarkUsed === 'function' && aiMarkUsed(CL.brand, CL.sku, t));
  return sqSendWithCheck([job], { screen: CL_SCREEN, title: `${CL_SCREEN} · ${CL.sku}`, onDone: sum => {
    const j = (sum.jobs || [])[0] || {};
    CL.sent = { state: j.state || '', why: j.why || '', at: Date.now(), sku: CL.sku };
    clDraftSoon();
    clDraw();
  } });
}
/** A new SKU cannot be put back: "Close this listing" — quantity 0, through the same send path (Amazon's check first). */
function clClose() {
  if (!CL.sent || !CL.sent.sku || clTestSite() || typeof sqSendWithCheck !== 'function') return null;
  return sqSendWithCheck([{ brand: CL.brand, sku: CL.sent.sku, asin: '', label: CL.title || CL.sent.sku,
    body: { lfix: 'patch', brand: CL.brand, sku: CL.sent.sku, productType: CL.pt, patches: [{ op: 'replace', path: '/attributes/fulfillment_availability', value: [{ fulfillment_channel_code: 'DEFAULT', quantity: 0 }] }] },
    changes: [{ field: 'Closed (quantity 0)', old: '', new: '0', attr: 'fulfillment_availability' }] }], { screen: CL_SCREEN, title: `Close · ${CL.sent.sku}` });
}

/* ============================================================================================
 * 6. ✨ AI WRITE — the shared aiAsk, the approved house style (hidden until AI is set up)
 * ============================================================================================ */
// (2 Dec 2026) why the text came from our rules: the backend does not list the task yet, or the AI did not answer within 25 s
const CL_AI_NOT_LISTED = 'AI comes after the backend update';
const CL_AI_LATE = "AI didn't answer";
const CL_AI_FIELDS = [['title', 'title'], ['bullets', 'bullets'], ['description', 'desc'], ['kw', 'kw']];
// The clone's text of a field, with the new colour / size / shape swapped in (what the AI is asked to CORRECT, not rewrite).
function clNowOf(field, F) {
  const v = field === 'bullets' ? CL.bullets.map(s => String(s).trim()).filter(Boolean) : String(CL[field] || '');
  if (!F || typeof aiTextSwap !== 'function') return v;
  try { return aiTextSwap(v, F, field === 'kw' ? 'the search terms' : undefined).value; } catch (e) { return v; }
}
/** Sellora's own fixes on a field's text — the AI's answer, or (no AI) the clone's text: { text, fixed, left, diff, cleaned }. */
function clFix(field, text, c, F, o) {
  const s = { text, fixed: [], left: [], cleaned: [], putBack: [] };
  // (13 Dec 2026) THE DITTO: the model's own text with ONLY our values changed (colour, size, shape, pack) — the title cut to 74 when our
  // values make it longer; never made longer, reordered, its words or seasons changed (Check rows shows those with their fix)
  if (o && o.ditto) {
    // the model's design name and pack → ours first (text-model.js tmOurs), then the colour / size / shape
    let ouFixed = [];
    try {
      if (o.T && typeof tmOurs === 'function') {
        const ou = (Array.isArray(s.text) ? s.text : [s.text]).map(x => tmOurs(x, o.T));
        s.text = Array.isArray(s.text) ? ou.map(x => x.text) : ou[0].text;
        ouFixed = [...new Set(ou.flatMap(x => x.fixed))];
      }
    } catch (e) { ouFixed = []; }
    try {
      if (field === 'title') {
        const af = aiTitleAutoFix(s.text, F, c); s.text = af.text; s.fixed = af.fixed;
        const mp = typeof tmParts === 'function' && typeof tmModel === 'function' ? tmParts(tmModel()) : null;
        if (typeof cpyTitleShape === 'function' && (typeof cnTextile !== 'function' || cnTextile(CL.pt))) { const sh = cpyTitleShape(s.text, (F && F.fmt) || CL.size, mp && !mp.shape ? { add: false } : undefined); s.text = sh.text; s.fixed = s.fixed.concat(sh.fixed); }
        if (typeof tmTitleFit === 'function' && s.text) { const tf = tmTitleFit(s.text, { colour: CL.colour, size: CL.size }, { grow: false, claims: false }); if (tf.text !== s.text) { s.text = tf.text; s.fixed = s.fixed.concat(tf.fixed); } }
      } else if (typeof aiTextSwap === 'function') { const sw = aiTextSwap(s.text, F, field === 'kw' ? 'the search terms' : field === 'hl' ? 'Item Highlights' : undefined); s.text = sw.value; s.fixed = sw.fixed; s.left = sw.left; }
    } catch (e) { /* shown as written; the checks still run */ }
    s.fixed = [...new Set(ouFixed.concat(s.fixed || []))];
    return s;
  }
  try {
    if (field === 'title' && typeof aiTitleAutoFix === 'function') {
      const af = aiTitleAutoFix(s.text, F, c); s.text = af.text; s.fixed = af.fixed;
      // (3 Dec 2026) never an under-60 title shown: made longer in our format with true words (listing-copy.js cpyTitleLong)
      // (12 Dec 2026, 2nd) never over 75: grown to 74 at most (text-model.js TM_MAX)
      const lim = typeof ttLimits === 'function' ? ttLimits(c && c.cfg) || {} : {}, min = lim.min || 60, max = Math.min(lim.max || 75, typeof TM_MAX === 'number' ? TM_MAX : 74);
      if (s.text.length < min && typeof cpyTitleLong === 'function' && typeof cpyCtxClone === 'function') {
        try { const t2 = cpyTitleLong(s.text, cpyCtxClone(c, F).f, { min, max, src: CL.srcTitle || '' }); if (t2 !== s.text) { const a2 = aiTitleAutoFix(t2, F, c); s.fixed = s.fixed.concat([`made longer: ${s.text.length} → ${a2.text.length} characters (${min}–${max})`]); s.text = a2.text; } } catch (e) { /* as it is */ }
      }
      // (4 Dec 2026) the shape word the new size says — also when the title is a family / model SKU's of another shape (listing-copy.js)
      // (12 Dec 2026, 2nd) …never added when the model's title names no shape (text-model.js)
      const mp = typeof tmParts === 'function' && typeof tmModel === 'function' ? tmParts(tmModel()) : null;
      if (typeof cpyTitleShape === 'function' && (typeof cnTextile !== 'function' || cnTextile(CL.pt))) { const sh = cpyTitleShape(s.text, (F && F.fmt) || CL.size, mp && !mp.shape ? { add: false } : undefined); s.text = sh.text; s.fixed = s.fixed.concat(sh.fixed); }
      // (4 Dec 2026, format) the Reference ASIN's / our listings' title order and separators; no shape word where the type uses none
      // (the family's own title when Follow the family is on)
      if (typeof cpyFmtFor === 'function' && !(typeof fyActive === 'function' && fyActive())) {
        const fm = cpyFmtFor({ pt: CL.pt });
        if (fm.from !== 'default') { const tf = cpyTitleFmt(s.text, fm, F); s.text = tf.text; s.fixed = s.fixed.concat(tf.fixed); }
      }
    }
    // (12 Dec 2026, 2nd) THE HARD TITLE RULE: only the model's parts, never over 75 (74 when cut or grown) — text-model.js tmTitleFit
    if (field === 'title' && typeof tmTitleFit === 'function' && s.text) { const tf = tmTitleFit(s.text, { colour: CL.colour, size: CL.size }); if (tf.text !== s.text) { s.text = tf.text; s.fixed = s.fixed.concat(tf.fixed); } }
    else if ((field === 'bullets' || field === 'desc') && typeof aiTextSwap === 'function') { const sw = aiTextSwap(s.text, F); s.text = sw.value; s.fixed = sw.fixed; s.left = sw.left; }
    else if (field === 'kw' && typeof aiKwClean === 'function') {
      // search terms: corrected against the CURRENT ones (the clone's, new colour / size / shape in): phrases whole, the important words may
      // repeat the title, repeats / other brands / another colour, size, shape or season / the 249 bytes out — and the change shown
      const now = clNowOf('kw', F);
      const cl = aiKwClean(c, s.text, now, { F });
      s.text = cl.text; s.cleaned = cl.removed; s.putBack = cl.putBack || []; s.fixed = cl.fixed || [];
      s.diff = typeof aiKwDiff === 'function' ? aiKwDiff(c, now, s.text, cl.removed, F) : null;
    }
    // (5 Dec 2026) seasons (listing-copy.js): none in a use sentence, no out-of-season name — a copied title: out-of-season names only
    if (/^(?:title|bullets|desc|hl)$/.test(field) && typeof cpySeasonFixField === 'function') { const sf = cpySeasonFixField(s.text, field === 'title' ? { title: true } : {}); s.text = sf.value; s.fixed = (s.fixed || []).concat(sf.fixed); }
  } catch (e) { /* shown as written; the checks still run */ }
  return s;
}
async function clAiWrite(o) {
  o = o || {};
  // o.rules: our rules only, no AI question (Follow the family's own text — family-format.js)
  // o.ditto (12 Dec 2026, 2nd): the model's own text (the copied SKU / ASIN, or the family's model) — only our values swapped; no AI rewrite
  const ai = !o.rules && !o.ditto && typeof aiAsk === 'function' && typeof aiOn === 'function' && aiOn();
  if ((!ai && !o.prep) || !CL.src) return null;
  CL.busy = o.prep ? 'prep' : 'ai';
  clDraw();
  // (13 Dec 2026) THE DITTO: the model's own text (the Copy-from SKU, or the sibling picked — text-model.js tmSrc) and its colour / size
  // (what the swap replaces)
  const T = o.ditto && o.prep && typeof tmSrc === 'function' ? tmSrc() : null;
  if (T) { Object.assign(CL, { srcTitle: T.t || CL.srcTitle, srcColour: T.colour || CL.srcColour, srcSize: T.size || CL.srcSize }); if (typeof clF === 'function') clF.k = ''; }
  const c = clWithCat(() => clCtx());
  const words = clKeep(c).map(p => p.text).filter(w => !(typeof pmBad === 'function' && pmBad(w, typeof pmNow === 'function' ? pmNow() : null).length));
  let avoid = typeof aiAvoid === 'function' ? aiAvoid(c) : [];
  // (4 Dec 2026, part B) never another product type's words (the type's learned list + the starter list) — said with the question
  try { if (typeof cpyVocFor === 'function') avoid = avoid.concat([...cpyVocFor(CL.pt).never.values()].filter(v => v.sev === 'err').map(v => v.w).slice(0, 30)); } catch (e) { /* as before */ }
  // (5 Dec 2026, print method) how it is made: never another method's words or a hand-only claim — and never asked to keep one
  const pmM = typeof pmNow === 'function' ? pmNow() : undefined;
  if (typeof pmNever === 'function') avoid = avoid.concat(pmNever(pmM).filter(w => !avoid.includes(w)));
  const style = typeof aiStyleParam === 'function' ? aiStyleParam(CL.pt) : '';
  // the facts first (30 Nov 2026): the shape the new size says, the family's size format, our title order, the old values never to copy
  const F = clWithCat(() => clTitleFacts(c));
  const tp = typeof aiTitleParams === 'function' ? aiTitleParams(F) : {};
  const base = Object.assign({ words, avoid, style, newsku: CL.sku || 'NEW', colour: CL.colour, size: CL.size }, tp.shape ? { shape: tp.shape } : {}, tp.fmt ? { fmt: tp.fmt } : {}, tp.was ? { was: tp.was } : {});
  let tpl = '';
  try { const t = typeof lrTemplateFor === 'function' ? lrTemplateFor(Object.assign({}, c.row, { sku: CL.src }), c.cfg) : null; tpl = t && t.template ? t.template : ''; } catch (e) { tpl = ''; }
  CL.ai = {};
  // (3 Dec 2026) our rules' writing (listing-copy.js): bullets, description, search keywords and Item Highlights written from the new
  // child's facts and our proven words, in the copied SKU's (or the family's) bullet format; the title stays the copied SKU's, fixed
  let cw = null, cwx = null;
  if (o.prep && typeof cpyWrite === 'function') { try { cwx = cpyCtxClone(c, F); cw = cpyWrite(cwx); } catch (e) { console.error('Create Listing: the writing could not run', e); cw = null; } }
  let off = !ai;
  // (2 Dec 2026) only the tasks the backend lists are asked; an answer later than 25 s is not waited for — our rules write the rest
  CL.aiNote = '';
  if (!off && typeof aiHas === 'function' && !CL_AI_FIELDS.every(([t]) => aiHas(t))) { off = true; CL.aiNote = CL_AI_NOT_LISTED; }
  for (const [task, field] of CL_AI_FIELDS) {
    let r = null;
    if (!off) {
      // search terms: the winning words of its product type go with the question (kw-win.js — our ads, the bestseller scout; none without data)
      if (task === 'kw' && typeof kwLoad === 'function' && typeof KW !== 'undefined' && !KW.loaded) { try { await kwLoad(); } catch (e) { /* asked without them */ } }
      const extra = task === 'title' ? Object.assign({ max: 75, tpl }, tp.order ? { order: tp.order } : {})
        : task === 'kw' ? { max: typeof lrKwMax === 'function' ? lrKwMax(c.cfg) : 249, win: typeof aiWinWords === 'function' ? aiWinWords(c, CL.kw).slice(0, 25).map(e => e.w) : [], now: clNowOf('kw', F) } : {};
      r = await aiAsk(task, CL.brand, CL.src, Object.assign({}, base, extra));
      if (!r.ok && /not set up|limit reached/i.test(r.reason || '')) off = true;
      if (!r.ok && r.timeout) { off = true; CL.aiNote = CL_AI_LATE; }          // no answer in 25 s: the rest by our rules, none asked again
    } else if (CL.aiNote) r = { ok: false, reason: CL.aiNote };
    if (r && r.ok) {
      const v = r.result || {};
      const text = task === 'title' ? v.title || '' : task === 'bullets' ? (v.bullets || []).slice(0, 5) : task === 'description' ? v.description || '' : v.kw || '';   // (13 Dec 2026) 5 bullets
      CL.ai[field] = Object.assign(clFix(field, text, c, F), { style: r.style || null, cost: r.costUsd, by: 'ai' });
    } else if (o.prep) {
      // Prepare listing without the AI (not set up, or it failed): our rules' writing (the title: the clone's own, fixed by the same rules)
      // (12 Dec 2026, 2nd) DITTO: the model's own text of the field (only our values swapped); our writing only where the model has none
      // (13 Dec 2026) the title too, word for word (cut to 74 only); EXACTLY 5 bullets — its first 5, the missing ones ours in its heading
      // style (tmFive, said on the card); nothing else rewritten
      const mt = T ? (field === 'title' ? T.t : field === 'bullets' ? T.bl : field === 'desc' ? T.d : T.kw) : null;
      const own = !!T && (Array.isArray(mt) ? mt.length > 0 : !!String(mt || '').trim());
      if (own) {
        // fewer than 5: our rules' bullets on the topics it has not got (every topic we write, not only its headings), in its style
        let pool = cw && cw.bullets ? cw.bullets : [];
        if (field === 'bullets' && mt.length < 5 && cwx) { try { const w5 = cpyWrite(Object.assign({}, cwx, { heads: null, bodies: null, fx: Object.assign({}, cwx.fx || {}, { count: 5 }) })); if (w5.bullets.length) pool = pool.concat(w5.bullets); } catch (e) { /* the format's own */ } }
        const five = field === 'bullets' && typeof tmFive === 'function' ? tmFive(mt, pool) : null;
        CL.ai[field] = Object.assign(clFix(field, five ? five.bl : mt, c, F, { ditto: true, T }), { by: 'model', written: false, why: r && r.reason ? r.reason : '' }, five ? { five, fiveFrom: T.sku } : {});
        continue;
      }
      const mine = cw && field !== 'title' && (field === 'bullets' ? cw.bullets.length : String(cw[field] || '').trim());
      const fx = !mine ? clFix(field, field === 'bullets' ? clNowOf(field, null).slice(0, 5) : clNowOf(field, field === 'kw' ? F : null), c, F)
        : field === 'kw' ? clKwRules(c, cw.kw, F) : clFix(field, field === 'bullets' ? cw.bullets.slice(0, 5) : cw[field], c, F);
      CL.ai[field] = Object.assign(fx, { by: 'rules', written: !!mine, why: r && r.reason ? r.reason : '' });
    } else CL.ai[field] = { err: (r && r.reason) || 'AI not set up yet' };
  }
  // (4 Dec 2026) the AI's bullets with other headings than the brand + category style (no family followed): our rules' bullets, said why
  const bAi = CL.ai.bullets;
  if (cw && cwx && cwx.hs && cwx.heads && bAi && !bAi.err && bAi.by === 'ai' && typeof fyHeadsOf === 'function') {
    const got = fyHeadsOf(bAi.text), at = cwx.heads.findIndex((h, k) => got[k] !== h);
    // (4 Dec 2026, format) the Reference ASIN's headings — and its bullet count — the same way
    const what = cwx.fmt && cwx.fmt.from === 'ref' ? `the reference ${cwx.fmt.label}` : `the ${cwx.hs.label} style`;
    if (at >= 0) CL.ai.bullets = Object.assign(clFix('bullets', cw.bullets, c, F), { by: 'rules', written: true,
      why: `✨ The AI's bullets were not used: bullet ${at + 1} heading "${got[at] || '(none)'}" — ${what} says "${cwx.heads[at]}" (written by our rules).` });
    else if (got.length !== cwx.heads.length) CL.ai.bullets = Object.assign(clFix('bullets', cw.bullets, c, F), { by: 'rules', written: true,
      why: `✨ The AI's bullets were not used: ${got.length} bullets — ${what} has ${cwx.heads.length} (written by our rules).` });
  }
  // Item Highlights: our rules' (Use all puts it in the box; never the title again) — (12 Dec 2026, 2nd) DITTO: the model's own, only our
  // values swapped (a family's: family-format.js fyPrepare), when it has them and they do not repeat the title
  // (13 Dec 2026) the model's own Item Highlights, the same for every row with only our values changed — a title word it repeats is shown
  // with its fix (Check rows "Take the repeated parts out"), never a reason to write other ones
  const h0 = T ? String(T.hl || '').trim() : '';
  let hm = '';
  if (h0) { try { hm = typeof tmOurs === 'function' ? tmOurs(h0, T).text : h0; hm = typeof aiTextSwap === 'function' && F ? aiTextSwap(hm, F, 'Item Highlights').value : hm; } catch (e) { hm = h0; } }
  const hrep = hm && typeof cpyHlRepeats === 'function' ? cpyHlRepeats(hm, (CL.ai.title && CL.ai.title.text) || CL.title) : [];
  if (hm) CL.ai.hl = { text: hm, by: 'model', fixed: [], left: hrep.length ? [`Item Highlights repeat title words: ${hrep.join(', ')} — Check rows: "Take the repeated parts out"`] : [] };
  else if (cw && cw.hl) CL.ai.hl = { text: cw.hl, by: 'rules', written: true, fixed: [], left: [] };
  CL.busy = '';
  clDraw();
  return CL.ai;
}
/** (13 Dec 2026) A ditto title's method words → the method answered in Step 2 (print-method.js pmFixTitle); none answered: unchanged. */
function clPmTitle(o) {
  if (!o || o.err || !o.text || typeof pmKey !== 'function' || !pmKey() || typeof pmFixTitle !== 'function') return o;
  const r = pmFixTitle(o.text, pmNow());
  if (r.text !== o.text) { o.text = r.text; o.fixed = [...new Set((o.fixed || []).concat(r.fixed))]; }
  return o;
}
// (3 Dec 2026) our written search keywords through the one word rule (aiKwClean) — nothing put back from the copied SKU's own terms
function clKwRules(c, text, F) {
  const s = { text, fixed: [], left: [], cleaned: [], putBack: [] };
  try { if (typeof aiKwClean === 'function') { const cl = aiKwClean(c, text, '', { F }); s.text = cl.text; s.cleaned = cl.removed || []; s.fixed = cl.fixed || []; } } catch (e) { /* as written */ }
  return s;
}
// The writing's context of the open listing (listing-copy.js) — for the scores
function clCpyCtx() {
  if (typeof cpyCtxClone !== 'function') return null;
  try { const c = clWithCat(() => clCtx()); return cpyCtxClone(c, clWithCat(() => clTitleFacts(c))); } catch (e) { return null; }
}
// A suggestion judged by the same rules as the field — shown in plain words, never blocking (Use it only fills the box).
function clAiCheck(field) {
  const s = CL.ai[field];
  if (!s || s.err) return null;
  // Item Highlights: the writing's own checks (never the title again, ≤ 125, only true phrases)
  if (field === 'hl') { const cx = clCpyCtx(); const fails = cx && typeof cpyCheck === 'function' ? cpyCheck('hl', s.text, cx) : []; return { pass: !fails.length, fails, notes: [] }; }
  const was = { title: CL.title, bullets: CL.bullets, desc: CL.desc, kw: CL.kw };
  Object.assign(CL, { [field === 'title' ? 'title' : field === 'bullets' ? 'bullets' : field === 'desc' ? 'desc' : 'kw']: field === 'bullets' ? (s.text || []).concat(['', '', '', '', '']).slice(0, 5) : s.text });
  const r = clChecks()[field];
  Object.assign(CL, was);
  // a suggested search term that the title also says is never an issue (30 Nov 2026)
  if (field === 'kw') { r.fails = r.fails.filter(f => !/already in the title/.test(f)); r.pass = !r.fails.length; }
  // what Sellora could not fix by itself (another size in cm, another shape word) is said too
  if (s.left && s.left.length) { r.fails = r.fails.concat(s.left.filter(x => !r.fails.includes(x))); r.pass = false; }
  return r;
}
/** Use it: ALWAYS (30 Nov 2026) — it only fills the box; the box's own checks and the pre-submit check follow. */
function clAiUse(field, quiet) {
  const s = CL.ai[field];
  if (!s || s.err || s.text == null) return null;
  if (field === 'bullets') CL.bullets = (s.text || []).concat(['', '', '', '', '']).slice(0, Math.max(5, (s.text || []).length));
  else if (field === 'hl') CL.fields = Object.assign({}, CL.fields || {}, { title_differentiation: s.text });     // Item Highlights' attribute
  else CL[field] = s.text;
  if (field === 'kw') CL.kwNote = null;
  if (s.by === 'ai') CL.aiUsed = (CL.aiUsed || []).concat([Array.isArray(s.text) ? s.text.join(' · ') : s.text]);
  s.used = true;
  if (!quiet) { clDraftSoon(); clDraw(); }
  return true;
}
/** Use all: every suggestion into its box. */
function clAiUseAll() {
  const n = CL_AI_FIELDS.filter(([, f]) => clAiUse(f, true)).length + (CL.ai && CL.ai.hl && clAiUse('hl', true) ? 1 : 0);   // + Item Highlights (3 Dec 2026)
  if (typeof fyUseHl === 'function') fyUseHl();                  // a family's Item Highlights too (family-format.js) — only into an empty box
  CL.msg = n ? `${n} suggestion${n === 1 ? '' : 's'} put in the boxes — the checks below follow them.` : CL.msg;
  clDraftSoon();
  clDraw();
  return n;
}
/** ✨ PREPARE LISTING (30 Nov 2026), one click after the clone and the new colour / size / price: the SKU from the family's pattern (when
 *  the box is empty), the required fields (read once), the safe fields from the family, item_shape from the size, and the title, bullets,
 *  description and search terms in one go (the AI when it is set up, else the clone's text) — each fixed by our rules, each with its own
 *  Use it, plus Use all. Nothing is sent: Check with Amazon → approve stays the only way. */
// (13 Dec 2026) o.ai: "✨ AI write" with a family followed — the AI in the family's format; Prepare itself copies the model (the ditto)
async function clPrepare(o) {
  o = o || {};
  if (!CL.src) { CL.msg = 'Copy a SKU first.'; clDraw(); return null; }
  if (!CL.colour || !CL.size) { CL.msg = `Type the new ${!CL.colour && !CL.size ? 'colour and size' : !CL.colour ? 'colour' : 'size'} first — the clone's is only shown grey.`; clDraw(); return null; }
  CL.busy = 'prep';
  clDraw();
  if (!CL.sku) { const sg = clSkuSuggest(); if (sg) { CL.sku = sg.sku; CL.skuSug = sg; } }
  if (!CL.schema && CL.pt) { await clSchemaRead(); CL.busy = 'prep'; }
  // a family with children: written in the family's format, from its model sibling (family-format.js)
  const fam = typeof fyActive === 'function' && fyActive();
  // (2 Dec 2026) the spinner never stays: anything that fails on the way still ends the busy state, with the reason said
  // (12 Dec 2026, 2nd) the copied SKU / ASIN that follows our rules: its own text copied, only our values swapped (text-model.js tmDittoSrc)
  try { if (fam) await fyPrepare({ ai: !!o.ai }); else await clAiWrite({ prep: true, ditto: !o.ai && typeof tmDittoSrc === 'function' && tmDittoSrc() }); }
  catch (e) { CL.busy = ''; CL.msg = 'Could not prepare the text: ' + String((e && e.message) || e).slice(0, 200); clDraw(); return null; }
  // (13 Dec 2026) the model's own text (the ditto) is never rewritten by our checks: what fails is shown with its fix (Check rows)
  const dit = Object.values(CL.ai || {}).some(s => s && s.by === 'model');
  // (5 Dec 2026, print method) every prepared text says only how THIS product is made (print-method.js) — the family's too
  try { if (!dit && typeof pmFixCl === 'function') pmFixCl(); } catch (e) { /* Check rows says what is left */ }
  // (13 Dec 2026) …the ditto: how it is made is OUR value once answered — the title's method words follow it (like the colour); a sentence
  // elsewhere with another method's words is shown in Check rows with its fix ("Change to …" / "Take it out"); not answered: as the model says
  try { if (dit) clPmTitle(CL.ai.title); } catch (e) { /* Check rows says what is left */ }
  // (5 Dec 2026) the ONE RULE: Sellora's own prepared text passes Sellora's own checks (create-quality.js cqSelfFixCl)
  try { if (!dit && typeof cqSelfFixCl === 'function') cqSelfFixCl(); } catch (e) { /* shown as prepared; Check rows says what is left */ }
  CL.prepared = Date.now();
  const n = CL_AI_FIELDS.filter(([, f]) => CL.ai[f] && !CL.ai[f].err).length;       // the 4 texts (Item Highlights comes with them)
  // (2 Dec 2026) why our rules wrote it, when the AI was meant to: the backend does not list the task yet, or the AI did not answer in 25 s
  const why = CL.aiNote && !(fam && CL.fy && CL.fy.by === 'ai') ? (CL.aiNote === CL_AI_LATE ? `${CL_AI_LATE} — using our rules` : `Prepared by our rules (${CL.aiNote})`) : '';
  CL.msg = fam && CL.fy && why ? `${why}, in the family's format (model ${CL.fy.model}): ${n} of 4 texts — the same headings and order; only the colour, size and shape are this child's. Use each one, or Use all.`
    : fam && CL.fy && CL.fy.by === 'model' ? `Prepared from the model ${CL.fy.model}: ${n} of 4 texts — its own words, headings and order; only the colour, size and shape are this child's (5 bullets; what falls short of our rules is shown with a fix in Check rows). Use each one, or Use all.`
    : fam && CL.fy ? `Prepared in the family's format (model ${CL.fy.model}${CL.fy.by === 'ai' && !CL.fy.note ? ', ✨ AI' : ', our rules'}): ${n} of 4 texts — the same headings and order; only the colour, size and shape are this child's. Use each one, or Use all.`
    : why ? `${why}: ${n} of 4 texts. Use each one, or Use all.`
        : Object.values(CL.ai).some(s => s && s.by === 'model') ? `Prepared from ${(CL.ai.bullets && CL.ai.bullets.fiveFrom) || CL.src}'s own text: ${n} of 4 texts — its words and order; only the colour, size and shape are this child's (5 bullets). Use each one, or Use all.`
        : `Prepared: ${n} of 4 texts suggested${Object.values(CL.ai).some(s => s && s.by === 'rules') ? ' (from the clone, fixed by our rules — the AI is not set up)' : ''}. Use each one, or Use all.`;
  CL.busy = '';
  clDraftSoon();
  clDraw();
  return CL.ai;
}

/* ----- THE READINESS CHECKLIST (30 Nov 2026) — sticky at the top; a click goes to the part ----- */
function clReady(pre) {
  pre = pre || clPreSubmit();
  const by = t => pre.checks.find(x => x.t === t) || { ok: true, why: '' };
  const skuC = by('A new SKU'), own = CL.parentSku ? by('Its own colour / size in the family') : { ok: !!(CL.colour && CL.size), why: 'type the new colour / size' };
  const req = pre.req || [];
  const reqNoUpc = req.filter(r => r.name !== 'externally_assigned_product_identifier');
  const upcReq = req.find(r => r.name === 'externally_assigned_product_identifier');
  const upc = String((CL.fields || {}).externally_assigned_product_identifier || '').trim();
  const items = [
    { k: 'sku', ok: skuC.ok, t: 'SKU', why: skuC.why, to: 'clSecNew' },
    { k: 'csp', ok: own.ok && Number(CL.price) > 0, t: 'colour / size / price', why: !own.ok ? own.why : Number(CL.price) > 0 ? '' : 'type the price', to: 'clSecNew' },
    { k: 'req', ok: !!CL.schema && reqNoUpc.every(r => r.filled), t: CL.schema ? `required fields (${reqNoUpc.filter(r => r.filled).length} of ${reqNoUpc.length})` : 'required fields', why: CL.schema ? reqNoUpc.filter(r => !r.filled).map(r => r.title).slice(0, 4).join(', ') : 'read them', to: 'clSecReq' },
    { k: 'title', ok: pre.chk.title.pass, t: 'title', why: pre.chk.title.fails.join(' · '), to: 'clSecTitle' },
    { k: 'bullets', ok: pre.chk.bullets.pass, t: 'bullets', why: pre.chk.bullets.fails.join(' · '), to: 'clSecBullets' },
    { k: 'desc', ok: pre.chk.desc.pass, t: 'description', why: pre.chk.desc.fails.join(' · '), to: 'clSecDesc' },
    { k: 'kw', ok: pre.chk.kw.pass, t: 'keywords', why: pre.chk.kw.fails.join(' · '), to: 'clSecKw' },
    { k: 'pics', warn: true, ok: false, t: 'pictures', why: 'add later in Image Manager', to: 'clSecCreate' },
    { k: 'upc', warn: !upc, ok: !!upc, t: 'UPC / product ID', why: upc ? '' : 'add the new listing\'s own UPC', to: 'clSecReq', opt: !upcReq },
  ];
  const ty = clTypos();
  if (ty.length) items.splice(2, 0, { k: 'typo', warn: true, ok: false, t: `check ${ty.length} possible typo${ty.length === 1 ? '' : 's'}`,
    why: ty.map(t => `${t.label} "${t.from}" — did you mean ${t.to}?`).join(' · '), to: ty.some(t => t.k !== 'colour') ? 'clSecReq' : 'clSecNew' });
  const must = items.filter(i => !i.warn && i.k !== 'upc');
  const ready = must.every(i => i.ok);
  const after = items.filter(i => i.warn && i.k !== 'typo').map(i => (i.k === 'pics' ? 'add pictures' : 'add the UPC'));
  const typo = items.find(i => i.k === 'typo');
  const todo = must.filter(i => !i.ok);
  const plain = (typo ? `Check first: ${typo.why}. ` : '') + (ready ? `Ready to check with Amazon.${after.length ? ` ${after.length} thing${after.length === 1 ? '' : 's'} to do after: ${after.join(', ')}.` : ''}`
    : `Not ready yet — ${todo.length} to do: ${todo.map(i => i.t + (i.why ? ` (${i.why.slice(0, 80)})` : '')).join(' · ')}.`);
  return { items, ready, plain };
}
function clReadyHtml(pre) {
  const r = clReady(pre);
  const chip = i => `<button type="button" class="cl-rd ${i.ok ? 'is-ok' : i.warn ? 'is-warn' : 'is-no'}" data-cl="goto" data-cl-t="${i.to}" title="${clEsc(i.why || '')}">${i.ok ? '✅' : i.warn ? '⚠️' : '✕'} ${clEsc(i.t)}${i.warn && i.why ? ` <small>${clEsc(i.why)}</small>` : ''}</button>`;
  const prep = CL.src ? `<button type="button" class="ghost im-b ai-btn" data-cl="prep"${CL.busy ? ' disabled' : ''} title="${clEsc(!CL.colour || !CL.size ? 'Type the new colour and size first' : 'The SKU, the required fields from the family and the four texts, in one go — nothing is sent')}">${CL.busy === 'prep' ? '✨ Preparing…' : '✨ Prepare listing'}</button>` : '';
  return `<div class="card cl-card cl-ready${r.ready ? ' is-ready' : ''}" id="clReady" style="position:sticky;top:0;z-index:6;padding:8px 14px;margin-bottom:10px">`
    + `<div class="cl-rd-row">${r.items.map(chip).join('')}<span class="cl-rd-go">${prep}</span></div><div class="cl-rd-sum" data-cl-sum>${clEsc(r.plain)}</div></div>`;
}

/* ============================================================================================
 * 7. THE SCREEN
 * ============================================================================================ */
const clChip = (ok, t) => `<span class="cl-st ${ok ? 'is-ok' : 'is-no'}">${ok ? '✓' : '✕'} ${clEsc(t)}</span>`;
const clChkHtml = (r, field) => (r ? (r.pass ? '<div class="tt-chk">✓ Passes every rule we check</div>' : `<div class="tt-chk is-bad">${clPrio(r.fails, field)} ✕ ${clEsc(r.fails.join(' · '))}</div>`)
  + (r.notes && r.notes.length ? `<div class="ai-note">• ${clEsc(r.notes.join(' · '))}</div>` : '') : '');
function clAiHtml(field) {
  const s = CL.ai[field];
  if (!s) return '';
  if (s.err) return `<div class="ai-quiet">✨ ${clEsc(s.err)}</div>`;
  const chk = clAiCheck(field);
  const text = Array.isArray(s.text) ? s.text.map((b, i) => `${i + 1}. ${b}`).join('\n') : s.text;
  const line = s.by === 'model' ? `Copied from the model ${s.fiveFrom || (CL.fy && CL.fy.model) || CL.src}'s own text — only our colour, size and shape swapped`
    : s.by === 'rules' ? (s.written ? `Written by our rules from the new child's facts and our proven words${field === 'bullets' ? ` — in ${CL.fy ? "the family's" : CL.src + "'s"} bullet format` : ''}` : `From ${CL.src}'s own text, fixed by our rules`) + (s.why ? ' — the AI: ' + s.why : '')
    : typeof aiStyleLine === 'function' ? aiStyleLine({ reply: { style: s.style } }) : '';
  // (3 Dec 2026) the quality score and why it is better (listing-copy.js)
  const cx = field !== 'title' && typeof cpyScoreHtml === 'function' ? clCpyCtx() : null;
  const score = cx ? cpyScoreHtml(field, s.text, Object.assign(cx, { bullets: field === 'desc' && CL.ai.bullets ? CL.ai.bullets.text : null })) : '';
  const fixedLine = (s.fixed && s.fixed.length ? `<p class="ai-clean ai-fixed" data-ai-fixed>Fixed: ${s.fixed.map(clEsc).join(' · ')}</p>` : '')
    + (field === 'bullets' && s.five && typeof tmFiveText === 'function' && tmFiveText(s.five, s.fiveFrom) ? `<p class="ai-clean" data-tm-five>${clEsc(tmFiveText(s.five, s.fiveFrom))}</p>` : '');
  const diff = field === 'kw' && s.diff && typeof aiKwDiffHtml === 'function' ? aiKwDiffHtml(s.diff) : '';
  // what is still wrong, in plain words — never blocking (Use it only fills the box)
  let fixTo = '';
  if (chk && !chk.pass && field === 'title' && typeof aiTitleFixTo === 'function') { try { fixTo = clWithCat(() => aiTitleFixTo(clCtx(), s.text)); } catch (e) { fixTo = ''; } }
  if (fixTo && typeof pmBad === 'function' && pmBad(fixTo, pmNow()).length) fixTo = '';          // never a change to another method's words
  const still = !chk ? '' : chk.pass ? '<div class="tt-chk">✓ Passes every rule we check</div>'
    : `<div class="tt-chk is-bad">${clPrio(chk.fails, field)} ${clEsc(typeof aiStillText === 'function' ? aiStillText(chk.fails, fixTo) : 'Still wrong by house style: ' + chk.fails.join(' · '))}</div>`;
  const head = s.by === 'rules' || s.by === 'model' ? '✨ Prepared suggestion' : '✨ AI suggestion';
  return `<div class="ai-card cl-ai" data-cl-ai="${field}"><div class="ai-h"><b>${head}</b>${s.used ? ' <span class="muted">· in the box</span>' : ''}</div><div class="tt-new ai-txt">${clEsc(text)}</div>${fixedLine}${diff}${still}${score}`
    + `<div class="ai-a"><button type="button" class="sp-main" data-cl="aiuse" data-cl-f="${field}">Use it</button><span class="muted ai-hint">Fills the box — the checks follow it.</span></div><div class="ai-foot muted">${clEsc(line)}</div></div>`;
}
function clDraw() {
  // (12 Dec 2026) never while a box is being typed in; the box keeps its focus, cursor and place (type-guard.js)
  if (typeof tgDraw === 'function' && !tgDraw.in) return tgDraw(clDraw);
  if (clWizardOn()) return cwDraw();
  const box = typeof $ === 'function' ? $('clPane') : null;
  if (!box) return;
  const test = clTestSite();
  const pre = clPreSubmit();
  const chk = pre.chk;
  const req = clRequired();
  const research = clResearch();
  const brandSel = `<select data-cl-in="brand" aria-label="Brand">${['SP', 'CPC'].map(b => `<option value="${b}"${CL.brand === b ? ' selected' : ''}>${b === 'CPC' ? 'CPC' : 'Ridhi'}</option>`).join('')}</select>`;
  const input = (key, val, ph, w) => `<input data-cl-in="${key}" value="${clEsc(val)}" placeholder="${clEsc(ph || '')}" style="width:${w || 180}px">`;
  const card = (title, body, sub) => `<div class="card cl-card" style="padding:10px 14px;margin-bottom:10px"><div style="font-weight:600;font-size:13px;margin-bottom:6px">${title}${sub ? ` <span class="muted" style="font-weight:400;font-size:11.5px">${sub}</span>` : ''}</div>${body}</div>`;
  // --- the top line ---
  const head = `<div class="card cl-card" style="padding:10px 14px;margin-bottom:10px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">`
    + (CL_WIZARD && typeof cwDraw === 'function' ? '<button type="button" class="cw-link" data-cw="steps">← Back to the 3 steps</button>' : '')
    + `<b style="font-size:14px">Create Listing</b><span class="muted" style="font-size:12px">A new SKU on Amazon — checked by our rules and by Amazon first; nothing is sent until you approve it.</span>`
    + `<span style="margin-left:auto;display:flex;gap:8px;align-items:center">${brandSel}<button type="button" class="ghost im-b" data-cl="clear">Clear draft</button></span>`
    + (CL.msg ? `<div class="muted" style="flex-basis:100%;font-size:12px">${clEsc(CL.msg)}</div>` : '') + '</div>';
  // --- start ---
  const modes = !CL_WIZARD && typeof cnModeHtml === 'function' ? cnModeHtml() : '';     // with the steps, the top switch chooses (Existing / New)
  const start = CL.mode === 'new' && typeof cnHtml === 'function' ? card('1 · Start', modes + cnHtml()) : card('1 · Start', modes + `<div style="display:flex;gap:16px;flex-wrap:wrap;align-items:flex-start">`
    + `<div><div style="font-size:12.5px;font-weight:600">Clone an existing SKU</div><div class="muted" style="font-size:11.5px;margin-bottom:4px">A new colour or size in a family: copies its product type, parent, theme and attributes.</div>`
    + `${input('src', CL.src, 'SKU to copy, e.g. RTC14-1')} <button type="button" class="ghost im-b" data-cl="clone"${CL.busy === 'load' ? ' disabled' : ''}>${CL.busy === 'load' ? 'Copying…' : 'Copy from this SKU'}</button>`
    + (CL.src ? ` <button type="button" class="ghost im-b" data-cl="readall"${CL.busy === 'read' || CL.busy === 'load' ? ' disabled' : ''} title="A read of the listing on Amazon — nothing is changed there">${CL.busy === 'read' ? 'Reading…' : CL.readAll && CL.cloned === CL.src ? 'Read again from Amazon' : 'Read every attribute from Amazon'}</button>` : '') + (CL.busy === 'load' ? ' <span class="muted" style="font-size:12px"><span class="spin"></span>' + clEsc(CL.msg) + '</span>' : '') + '</div>'
    + `<div><div style="font-size:12.5px;font-weight:600">From a Research product</div>`
    + (research.length ? `<select data-cl-in="research">${research.map((r, i) => `<option value="${i}">${clEsc(r.name || r.title || 'Research ' + (i + 1))}</option>`).join('')}</select>`
      : '<button type="button" class="ghost im-b" disabled title="Sellora keeps no saved research or costing record yet">No research records yet</button>') + '</div></div>');
  // --- the new listing ---
  // the clone's colour / size: only a grey placeholder — an empty box says so, and no check or AI reads the placeholder
  const need = t => `<div class="cl-need" style="font-size:11.5px;color:var(--warn, #b45309)">Type the new ${t}</div>`;
  const sg = CL.src ? clSkuSuggest() : null;
  const skuTip = sg && sg.sku !== CL.sku ? `<div style="font-size:11.5px"><button type="button" class="ghost im-b" data-cl="skuuse" data-cl-v="${clEsc(sg.sku)}" title="${clEsc(sg.why)}">Use ${clEsc(sg.sku)}</button>${sg.taken ? ' <span class="err">already a listing of ours</span>' : ''}</div>`
    : sg && sg.sku === CL.sku ? `<div class="muted" style="font-size:11.5px">From ${clEsc(sg.why)}${sg.taken ? ' — <span class="err">already a listing of ours</span>' : ''}</div>` : '';
  const takenNow = CL.sku && clTaken(CL.sku) ? `<div class="err" style="font-size:11.5px">${clEsc(CL.sku)} already exists</div>` : '';
  const typos = clTypos();
  const newer = `<div id="clSecNew">` + card('2 · The new listing', `<div style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start;font-size:12.5px">`
    + `<label>New SKU<br>${input('sku', CL.sku, sg ? sg.sku : 'e.g. RTC14-9')}${takenNow || skuTip}</label><label>Colour<br>${input('colour', CL.colour, CL.srcColour ? 'was ' + CL.srcColour : 'colour', 160)}${CL.src && !CL.colour ? need('colour') : ''}${typos.filter(t => t.k === 'colour').map(clTypoHtml).join('')}</label>`
    + `<label>Size<br>${input('size', CL.size, CL.srcSize ? 'was ' + CL.srcSize : 'size', 120)}${CL.src && !CL.size ? need('size') : ''}${clF() && clF().shape ? `<div class="muted" style="font-size:11.5px">Shape: <b>${clEsc(clF().shape)}</b> (from the size)</div>` : ''}</label><label>Price (US $)<br>${input('price', CL.price, '0.00', 90)}</label></div>`
    + (clNewUsed() ? `<div style="font-size:12px;margin-top:6px">Product type <b>${clEsc(CL.pt || '—')}</b> · <span class="cl-fam">new family</span> parent SKU ${input('parentSku', CL.parentSku, 'e.g. RTC305-P', 130)} · variation type <b>${clEsc(typeof cwTheme === 'function' ? cwTheme(CL.theme) || '—' : CL.theme || '—')}</b>`
      + `<div class="muted" style="font-size:11.5px">The parent is not on Amazon yet — it goes first, as the parent row of the flat file (Bulk variations).</div></div>`
      : `<div class="muted" style="font-size:11.5px;margin-top:6px">Product type <b>${clEsc(CL.pt || '—')}</b> · parent <b>${clEsc(CL.parentSku || '—')}</b>${CL.parentAsin ? ' (' + clEsc(CL.parentAsin) + ')' : ''} · variation type <b>${clEsc(typeof cwTheme === 'function' ? cwTheme(CL.theme) || '—' : CL.theme || '—')}</b>${CL.src ? ' · cloned from ' + clEsc(CL.src) : ''}</div>`)) + '</div>';
  // --- the required fields ---
  const groups = CL_GROUPS.map(g => {
    const list = req.filter(r => r.group === g);
    if (!list.length) return '';
    return `<div class="cl-g"><div class="cl-gh">${g} <span class="muted">${list.filter(r => r.filled).length} of ${list.length} filled</span></div>`
      + list.map(r => `<div class="cl-f">${clChip(r.filled, r.filled ? 'Filled' : 'Missing')} <b>${clEsc(r.title)}</b> <span class="muted ui-mono">${clEsc(r.name)}</span>${r.fam ? ' <span class="cl-fam" title="Copied from the family (the SKU you cloned or its sizes and colours) — change it if this one differs">from family</span>' : ''}`
        + (r.simple && !CL_CONTENT.includes(r.name) && !['color', 'size'].includes(r.name) ? ' ' + (r.simple.enum ? `<select data-cl-field="${clEsc(r.name)}"><option value="">—</option>${r.simple.enum.slice(0, 200).map((v, i) => `<option value="${clEsc(v)}"${String(CL.fields[r.name] || clVal((CL.attrs || {})[r.name])) === String(v) ? ' selected' : ''}>${clEsc((r.simple.enumNames || [])[i] || v)}</option>`).join('')}</select>`
          : `<input data-cl-field="${clEsc(r.name)}" value="${clEsc(CL.fields[r.name] != null ? CL.fields[r.name] : clVal((CL.attrs || {})[r.name]))}" style="width:220px">`)
          : r.name === 'externally_assigned_product_identifier' ? ` <input data-cl-field="${clEsc(r.name)}" value="${clEsc(CL.fields[r.name] || '')}" placeholder="the new listing's own UPC" style="width:160px">`
            : r.filled ? ` <span class="muted">${clEsc(clVal(clAttributes()[r.name]).slice(0, 80))}</span>` : ' <span class="muted">— from the clone, Amazon\'s read, or the content below</span>')
        + typos.filter(t => t.k === r.name).map(clTypoHtml).join('') + '</div>').join('') + '</div>';
  }).join('');
  const reqNames = new Set((CL.schema && CL.schema.required) || []);
  const extra = Object.keys(clAttributes()).filter(n => !reqNames.has(n));
  const allA = clAttributes();
  const reqCard = `<div id="clSecReq">` + card('3 · Required fields', CL.schema
    ? groups + (extra.length ? `<details class="cl-more"><summary>Good to fill (${extra.length})</summary><div class="muted" style="font-size:12px">${extra.map(n => `${clEsc(n)}${n === 'item_shape' || clFromFamily(n) ? ': <b>' + clEsc(clVal(allA[n]).slice(0, 40)) + '</b>' : ''}`).join(', ')}</div></details>` : '')
    : `<button type="button" class="ghost im-b" data-cl="schema"${CL.pt && CL.busy !== 'schema' ? '' : ' disabled'}>${CL.busy === 'schema' ? 'Reading…' : 'Read the required fields'}</button> <span class="muted" style="font-size:12px">${CL.pt ? 'From Amazon\'s schema for ' + clEsc(CL.pt) + ' (kept with the draft).' : 'Clone a SKU first.'}</span>`,
    CL.schema ? `${req.filter(r => r.filled).length} of ${req.length} filled` : '') + '</div>';
  // --- the content ---
  const aiBtn = typeof aiOn === 'function' && aiOn() && CL.src ? ` <button type="button" class="ghost im-b ai-btn" data-cl="ai"${CL.busy === 'ai' ? ' disabled' : ''}>${CL.busy === 'ai' ? '✨ Writing…' : '✨ AI write'}</button>` : '';
  const useAll = Object.values(CL.ai || {}).some(s => s && !s.err) ? ' <button type="button" class="sp-main" data-cl="aiuseall" style="width:auto;padding:4px 12px">Use all</button>' : '';
  const content = card('4 · Content' + aiBtn + useAll,
    `<div class="cl-c" id="clSecTitle"><b>Title</b> <span class="muted">${CL.title.length} characters</span><textarea data-cl-in="title" rows="2" style="width:100%">${clEsc(CL.title)}</textarea>${clChkHtml(chk.title, 'title')}${clAiHtml('title')}</div>`
    + `<div class="cl-c" id="clSecBullets"><b>Bullet points</b>${CL.bullets.map((b, i) => `<textarea data-cl-in="bullet" data-cl-i="${i}" rows="2" style="width:100%">${clEsc(b)}</textarea>`).join('')}${clChkHtml(chk.bullets, 'bullets')}${clAiHtml('bullets')}</div>`
    + `<div class="cl-c" id="clSecDesc"><b>Description</b> <span class="muted">${CL.desc.length} characters</span><textarea data-cl-in="desc" rows="4" style="width:100%">${clEsc(CL.desc)}</textarea>${clChkHtml(chk.desc, 'desc')}${clAiHtml('desc')}</div>`
    + `<div class="cl-c" id="clSecKw"><b>Search terms</b> <span class="muted">${typeof lrKwBytes === 'function' ? lrKwBytes(CL.kw) : CL.kw.length} bytes of words</span> <button type="button" class="ghost im-b" data-cl="kwsug" title="Our word rules on the text in the box, and the winning words of its product type added when they fit">Suggest search terms</button><textarea data-cl-in="kw" rows="2" style="width:100%">${clEsc(CL.kw)}</textarea>${clKwNoteHtml()}${clChkHtml(chk.kw, 'kw')}${clAiHtml('kw')}</div>`,
    'checked by the same rules as every suggestion');
  // --- the pre-submit check and Create ---
  const amz = CL.amz ? `<div class="cl-amz ${CL.amz.test ? 'muted' : CL.amz.ok ? 'is-ok' : 'err'}">${clEsc(CL.amz.text)}</div>` : '';
  const checks = card('5 · Pre-submit check', `<ul class="cl-checks">${pre.checks.map(x => `<li>${clChip(x.ok, x.t)}${x.why ? ` <span class="muted">— ${clEsc(x.why)}</span>` : ''}</li>`).join('')}</ul>`
    + `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px"><button type="button" class="${pre.amzPass ? 'sp-main cl-amz-go' : 'ghost im-b'}" data-cl="amz"${pre.amzPass && CL.busy !== 'amz' ? '' : ' disabled'} title="Amazon's own check of the whole listing — nothing is created">${CL.busy === 'amz' ? 'Checking…' : 'Check with Amazon'}</button>${amz}</div>`,
    pre.pass ? 'all our checks pass' : pre.amzPass ? 'ready for Amazon\'s check — Create also needs the UPC' : 'every one must pass');
  const after = CL.sent ? `<div style="margin-top:8px;font-size:12.5px">${CL.sent.state === 'accepted' ? '✅ Created on Amazon' : CL.sent.state === 'working' ? '⏳ Amazon is still working on it' : '✕ ' + clEsc(CL.sent.why || CL.sent.state)} — ${clEsc(CL.sent.sku)}</div>`
    + (CL.sent.state === 'accepted' || CL.sent.state === 'working' ? `<div style="display:flex;gap:8px;margin-top:6px"><button type="button" class="ghost im-b" data-cl="pics">Add pictures in Image Manager</button><button type="button" class="ghost im-b" data-cl="close" title="A new SKU cannot be put back: this sets its quantity to 0, through Amazon's check">Close this listing</button></div>` : '') : '';
  const create = '<div id="clSecCreate">' + card('6 · Create', `<button type="button" data-cl="create" style="width:auto;padding:6px 14px"${pre.pass && !test ? '' : ' disabled'}>Create on Amazon</button> `
    + `<span class="muted" style="font-size:12px">${test ? 'Test site — not sent to Amazon. Creating runs on live Sellora only.' : 'Amazon checks it first; you see it and approve; then it is created and read again. Listing History keeps it ("Created").'}</span>${after}`) + '</div>';
  // B · New: the rest of the form once "Use selected" has filled it
  if (CL.mode === 'new' && !clNewUsed()) { box.innerHTML = `<div class="cl-wrap">${head}${start}</div>`; return; }
  // Bulk variations + the flat file (flat-file.js, 30 Nov 2026): under the content, once there is a product type
  const bulk = typeof ffHtml === 'function' ? ffHtml() : '';
  box.innerHTML = `<div class="cl-wrap">${CL.src || clNewUsed() ? clReadyHtml(pre) : ''}${head}${start}${newer}${reqCard}${content}${bulk}${checks}${create}</div>`;
  if (typeof ffAfterDraw === 'function') ffAfterDraw();
}

/* ----- the screen's typing and clicks ----- */
function clInput(el) {
  const k = el.dataset.clIn;
  if (k === 'brand') { CL.brand = el.value === 'CPC' ? 'CPC' : 'SP'; CL.schema = null; clDraftSoon(); return clDraw(); }
  if (k === 'bullet') CL.bullets[Number(el.dataset.clI) || 0] = el.value;
  else if (k) CL[k] = el.value;
  if (k === 'kw') CL.kwNote = null;          // the suggestion's note was about the text before this edit
  if (el.dataset.clField) CL.fields[el.dataset.clField] = el.value;
  clDraftSoon();
  // the checks follow at once; the box being typed in keeps its place (drawn again only when typing stops)
  clearTimeout(clInput.t);
  clInput.t = setTimeout(() => { const a = typeof document !== 'undefined' ? document.activeElement : null; const sel = a && a.dataset ? (a.dataset.clIn ? `[data-cl-in="${a.dataset.clIn}"]${a.dataset.clI ? `[data-cl-i="${a.dataset.clI}"]` : ''}` : a.dataset.clField ? `[data-cl-field="${a.dataset.clField}"]` : '') : ''; const pos = a && a.selectionStart; clDraw(); if (sel && document.querySelector) { const n = document.querySelector(sel); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { /* not a text box */ } } } }, typeof TG_IDLE === 'number' ? TG_IDLE : 600);
  return null;
}
/** SEARCH TERMS SUGGESTED (27 Nov 2026): THE ONE SUGGESTION-WORDS RULE (listing-rules.js lrSuggestWords) on the search terms in the box —
 *  our brands and important words kept once, every repeat and other brands' names out, the winning words of its product type added
 *  (kw-win.js: our ads, the bestseller scout — never a title word, never another brand), the 249-byte limit. Put in the box; the checks run on it. */
function clKwSuggest() {
  if (typeof lrSuggestWords !== 'function') return null;
  const r = clWithCat(() => {
    const c = clCtx();
    const max = typeof lrKwMax === 'function' ? lrKwMax(c.cfg) : 249;
    return lrSuggestWords(CL.kw, { mode: 'kw', facts: c.facts, title: CL.title, brands: typeof lrBrandWords === 'function' ? lrBrandWords(c.fresh, c.cfg) : [],
      others: typeof kwOthers === 'function' ? kwOthers(c.cfg) : [], add: typeof aiWinAll === 'function' ? aiWinAll(c, CL.kw).words : null, proof: typeof aiWinAll === 'function' ? aiWinAll(c, CL.kw).proof : null,
      risk: typeof ipgKwRisk === 'function' && CL.src ? ipgKwRisk(CL.brand, CL.src, c.fresh, c.cfg) : null, fits: t => !lrKwCheck(t, max).over });
  });
  if (!r.important) CL.kw = r.after;
  const why = w => (typeof kwWhyLabel === 'function' ? kwWhyLabel(w) : w);
  CL.kwNote = { added: r.added || [], removed: r.removed.map(x => ({ w: x.w, why: why(x.why) })), important: !!r.important, status: typeof kwStatus === 'function' ? kwStatus().text : '' };
  return r;
}
function clKwNoteHtml() {
  const n = CL.kwNote;
  if (!n) return '';
  const add = n.added.map(a => `<ins class="kf-add" title="${clEsc(a.why + (a.replaces && a.replaces.length ? ' — replaces ' + a.replaces.join(', ') + ' (no orders)' : ''))}">+ ${clEsc(a.w)}</ins>`).join(' ');
  const cut = n.removed.slice(0, 12).map(x => `<s>${clEsc(x.w)}</s> (${clEsc(x.why)})`).join(', ');
  return `<div class="cl-kwnote muted">${n.important ? clEsc(typeof LR_SW_IMPORTANT === 'string' ? LR_SW_IMPORTANT : 'Only important words left — edit by hand') + ' · ' : ''}${add ? 'Added: ' + add + ' · ' : ''}${cut ? 'Taken out: ' + cut + ' · ' : ''}🏆 ${clEsc(n.status)}</div>`;
}
function clClick(el) {
  const act = el.dataset.cl;
  if (act === 'mode') { if (typeof cwSetTab === 'function') cwSetTab(el.dataset.clV); else { CL.mode = el.dataset.clV === 'new' ? 'new' : 'clone'; CL.msg = ''; clDraftSoon(); } return clDraw(); }
  if (act === 'kwsug') {
    return (async () => {
      if (typeof kwLoad === 'function' && typeof KW !== 'undefined' && !KW.loaded) { try { await kwLoad(); } catch (e) { /* the rule alone */ } }
      clKwSuggest();
      clDraw();
    })();
  }
  if (act === 'asinpick') return clCloneSku(el.dataset.clV, el.dataset.clB);
  if (act === 'clone') { const v = (typeof document !== 'undefined' && document.querySelector && document.querySelector('[data-cl-in="src"]')) ? document.querySelector('[data-cl-in="src"]').value : CL.src; const r = clClone(v); clDraw(); return r; }
  if (act === 'readall') return clReadAll();
  if (act === 'schema') return clSchemaRead();
  if (act === 'amz') return clAmazonCheck();
  if (act === 'create') return clCreate();
  if (act === 'close') return clClose();
  if (act === 'pics') return typeof lrFixOpen === 'function' && CL.sent ? lrFixOpen('img', CL.brand, CL.sent.sku, []) : null;
  if (act === 'clear') return clDraftClear();
  // (13 Dec 2026) ✨ with a family followed: the AI in the family's format (follow_family) — Prepare copies the model
  if (act === 'ai') return typeof fyActive === 'function' && fyActive() ? clPrepare({ ai: true }) : clAiWrite();
  if (act === 'aiuse') return clAiUse(el.dataset.clF);
  if (act === 'aiuseall') return clAiUseAll();
  if (act === 'prep') return clPrepare();
  if (act === 'typofix') { const k = el.dataset.clK, v = el.dataset.clV || ''; if (k === 'colour') CL.colour = v; else if (k) CL.fields[k] = v; clDraftSoon(); return clDraw(); }
  if (act === 'sizeuse') { CL.size = el.dataset.clV || CL.size; clDraftSoon(); return clDraw(); }
  if (act === 'skuuse') { CL.sku = el.dataset.clV || CL.sku; clDraftSoon(); return clDraw(); }
  if (act === 'goto') { const n = typeof document !== 'undefined' && document.getElementById ? document.getElementById(el.dataset.clT) : null; if (n && n.scrollIntoView) n.scrollIntoView({ behavior: 'smooth', block: 'start' }); return n; }
  return null;
}
/** Opening the screen: the draft kept in this browser comes back; nothing is read from Amazon or asked of the AI. */
async function clOpen() {
  // the steps: an old draft is only OFFERED (never filled in by itself); the one-SKU form (tests): the draft comes back as before
  const wiz = CL_WIZARD && typeof cwOpen === 'function';
  if (!clOpen.done) { clOpen.done = true; if (wiz) await cwOpen(); else await clDraftLoad(); }
  clDraw();
  if (!wiz && typeof ffDraftLoad === 'function') ffDraftLoad();         // the bulk draft shared per person (flat-file.js)
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('click', e => { const el = e.target && e.target.closest ? e.target.closest('[data-cl]') : null; if (el && !el.disabled) clClick(el); });
  document.addEventListener('input', e => { if (e.target && e.target.dataset && (e.target.dataset.clIn !== undefined || e.target.dataset.clField !== undefined)) clInput(e.target); });
  document.addEventListener('change', e => { if (e.target && e.target.dataset && (e.target.dataset.clIn === 'brand' || e.target.dataset.clField !== undefined)) clInput(e.target); });
  const pane = typeof $ === 'function' ? $('paneCreate') : null;
  if (pane && typeof MutationObserver === 'function') new MutationObserver(() => { if (!pane.classList.contains('hide')) clOpen(); }).observe(pane, { attributes: true, attributeFilter: ['class'] });
}
