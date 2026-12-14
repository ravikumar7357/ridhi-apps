/* ============================================================================================
 * CATEGORY PROFILE (5 Dec 2026) — every template, automatic. For a brand + product type (TABLECLOTH, TABLE_RUNNER, NAPKIN, PLACEMAT,
 * TOTE_BAG, PILLOW / CUSHION COVER, APRON, any new template):
 *   a) the template: its Required / Conditionally Required columns, its Valid Values, its Browse Data (browse nodes — flat-file.js);
 *   b) our listings of that brand + type: the listing cache (style, pattern, material, number of items, unit count, Item Type Keyword — the
 *      browse node) and up to CPF_LIVE_N of them read from Amazon (?lfix=get, read-only: department, target gender, age range, closure, care,
 *      lining, theme, occasion, included components, shipping template, tax code …) — the MOST COMMON value of each attribute.
 * Step 3 fills every such column by itself (flat-file.js ffOtherVal → cpfFor), only with a value of the template's own list, editable,
 * shown under "Filled automatically" with its source ("from 12 of 21 Ridhi tote bag listings"). What cannot be learned (Item Weight and the
 * package per size, the price …) is all that is asked. The browse node: our listings' most used Item Type Keyword (newer templates hold the
 * node in brackets — "… > Totes (tote-handbags)") or recommended_browse_nodes; none → the template's Browse Data entry closest to the product
 * type, asked ONCE ("Use it" — saved for the team).
 * Step 1 (create-wizard.js) shows the profile (cpfViewHtml): every required / important field → value → source (template / our listings /
 * typed / missing). Saved per brand + type for the team (history/catprof); "Refresh from our listings" reads them again.
 * Never learned: a listing's own facts (title, text, colour, size, shape, SKU, ids, pictures, price, offer, parentage) and what is per size
 * (weights, dimensions, package) — those come from step 2 / 3. Design words (pattern, style, theme) only when most of ours agree (50 %+).
 * ============================================================================================ */
const CPF = { saved: {}, read: false, live: {}, busy: '', msg: '', memo: new Map(), auto: new Set() };
const CPF_DOC = 'catprof';
const CPF_LIVE_N = 6;                                               // our listings read from Amazon per brand + type (read-only)
// attributes never learned: the listing's own facts, ids, text, pictures, offer, family — and what changes per size
const CPF_SKIP = /^(?:item_name|bullet_point|product_description|generic_keywords?|title_differentiation|color|color_name|size|size_name|item_shape|externally_assigned_product_identifier|merchant_suggested_asin|amzn1\..*|list_price|purchasable_offer|fulfillment_availability|main_product_image_locator|other_product_image_locator_\d+|swatch_product_image_locator|main_offer_image_locator|other_offer_image_locator_\d+|model_number|part_number|model_name|child_parent_sku_relationship|parentage_level|variation_theme|size_info|contribution_sku|item_sku|sku|brand|brand_name|manufacturer|product_type|feed_product_type|condition_type|condition_note|max_order_quantity|skip_offer|package_contains_sku|business_price|quantity_price|uvp_list_price|item_type_name|supplier_declared_has_product_identifier_exemption|product_site_launch_date|merchant_release_date|release_date|map_price|gift_options|is_expiration_dated_product|update_delete|record_action|item_package_quantity_type|seasons)$/;
const CPF_PER_SIZE = /weight|dimension|length|width|height|depth|diameter|capacity|volume/;
// the listing cache's own attributes (lmGet va / itk) → the template's column (bare, lower case)
const CPF_CACHE = { style: 'style#1.value', pattern: 'pattern#1.value', material: 'material#1.value', number_of_items: 'number_of_items#1.value', unit_count: 'unit_count#1.value', item_package_quantity: 'item_package_quantity#1.value' };
const cpfEsc = s => String(s == null ? '' : s).replace(/[<>&"']/g, ch => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[ch]));
const cpfKey = (brand, pt) => `${brand}|${String(pt || '').toUpperCase()}`;
/** (12 Dec 2026) The listing's brand — one rule for the profile, its card and Manufacturer: the Brand chosen in the steps (Brand = CPC →
 *  CPC, also right after a CPC SKU is copied, before anything else is drawn); else the account (the Brand box of the one-SKU form); none
 *  chosen in the steps: the account the template in use was downloaded from (a CPC template → CPC). Never a name left from before. */
function cpfBrand() {
  const cl = typeof CL !== 'undefined' && CL ? CL : {};
  const B = typeof CW_BRANDS !== 'undefined' ? CW_BRANDS : [['Ridhi', 'SP'], ['Whimsical Corner', 'SP'], ['CPC', 'CPC']];
  const named = n => B.find(b => b[0] === n) || null;
  const steps = typeof clWizardOn === 'function' && clWizardOn();
  const w = steps && cl.wb ? named(cl.wb.brandName) : null;
  if (w) return w[0];
  let acct = cl.brand === 'CPC' ? 'CPC' : 'SP';
  if (steps) {
    const pt = String(cl.pt || '').toUpperCase(), t = pt && typeof FF !== 'undefined' && FF.tpl ? FF.tpl[pt] : null;
    const a = t && typeof ffTplAcct === 'function' ? ffTplAcct(t) : '';
    if (a) acct = a;
  }
  const n = named(cl.brandName);
  if (n && n[1] === acct) return n[0];
  return acct === 'CPC' ? 'CPC' : 'Ridhi';
}
const cpfPt = () => String((typeof CL !== 'undefined' && CL && CL.pt) || '').toUpperCase();
const cpfVal = v => { const x = Array.isArray(v) ? v[0] : v; return String(x && typeof x === 'object' ? (x.value != null ? x.value : '') : x == null ? '' : x).trim(); };
const cpfCat = pt => (typeof cpyHsCat === 'function' ? cpyHsCat(pt) : String(pt || '').toLowerCase().replace(/_/g, ' ')).toLowerCase();

/** Amazon's attribute JSON → { "closure#1.type#1.value": "Zipper", "item_type_keyword#1.value": "tote-handbags", … } (the template's own names). */
function cpfFlat(attrs) {
  const out = {};
  const walk = (v, path) => {
    if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}#${i + 1}`));
    else if (v && typeof v === 'object') Object.keys(v).forEach(k => { if (k !== 'marketplace_id' && k !== 'language_tag' && k !== 'audience') walk(v[k], `${path}.${k}`); });
    else if (v != null && String(v).trim() !== '') out[path.toLowerCase()] = String(v).trim();
  };
  Object.keys(attrs || {}).forEach(a => { if (!CPF_SKIP.test(a) && !CPF_PER_SIZE.test(a)) walk(attrs[a], a); });
  return out;
}
// our listings (children) of a brand + type in the listing cache, the most recent first: [{ sku, acct, m }]
function cpfListings(brand, pt) {
  const P = String(pt || '').toUpperCase(), out = [];
  if (!P || typeof LM === 'undefined' || !LM.list || typeof lmGet !== 'function' || typeof cpyHsAcct !== 'function') return out;
  const acct = cpyHsAcct(brand), list = LM.list[acct];
  if (!list || !list.forEach) return out;
  try {
    list.forEach((raw, sku) => {
      const m = lmGet(sku, acct);
      if (!m || m.lvl === 'parent' || String(m.pt || '').toUpperCase() !== P || (typeof cpyHsOfBrand === 'function' && !cpyHsOfBrand(m, brand, acct)) || (typeof cpyBundle === 'function' && cpyBundle(m))) return;
      out.push({ sku, acct, m });
    });
  } catch (e) { /* what was read */ }
  const live = x => (/BUYABLE/.test(String(x.m.as || '')) ? 1 : 0);
  return out.sort((a, z) => live(z) - live(a) || (Number(z.m.upd || z.m.cr || z.m.readAt) || 0) - (Number(a.m.upd || a.m.cr || a.m.readAt) || 0));
}
// counts → the most common value: { v, n (listings giving it), of (listings that state the attribute at all), tot (listings looked at) }
function cpfTop(cnt, tot) {
  const top = [...cnt.entries()].sort((a, z) => z[1] - a[1])[0];
  return top ? { v: top[0], n: top[1], of: [...cnt.values()].reduce((a, b) => a + b, 0), tot } : null;
}
/** The profile of a brand + type: { key, brand, pt, n (cache listings), read (read from Amazon), at, fields: { bare: { v, n, of, from } } }.
 *  from: cache (the listing cache) | amazon (our listings read from Amazon) | team (set for the team — the browse node asked once). */
function cpfProfile(brand, pt) {
  brand = brand || cpfBrand(); pt = String(pt || cpfPt()).toUpperCase();
  if (!pt) return null;
  if (!CPF.read) cpfLoad();
  const key = cpfKey(brand, pt), saved = CPF.saved[key] || null, live = CPF.live[key] || null;
  const mk = [key, typeof lmVersion === 'function' ? lmVersion() : 0, saved ? saved.at : 0, live ? live.at : 0].join('|');
  if (CPF.memo.has(mk)) return CPF.memo.get(mk);
  const L = cpfListings(brand, pt), fields = {};
  // a) the listing cache: its own attributes, over every listing of ours
  const cnt = {};
  const add = (bare, v) => { v = String(v || '').trim(); if (!v) return; (cnt[bare] = cnt[bare] || new Map()).set(v, (cnt[bare].get(v) || 0) + 1); };
  L.forEach(({ m }) => {
    const va = m.va || {};
    Object.keys(CPF_CACHE).forEach(k => add(CPF_CACHE[k], cpfVal(va[k]).replace(/^(\d+)\.0+$/, '$1')));
    add('item_type_keyword#1.value', m.itk);
  });
  Object.keys(cnt).forEach(b => { const t = cpfTop(cnt[b], L.length); if (t) fields[b] = Object.assign(t, { from: 'cache' }); });
  // b) our listings read from Amazon (this session's read, else the team's saved one)
  const rd = live || saved;
  if (rd && rd.fields) Object.keys(rd.fields).forEach(b => { const x = rd.fields[b]; if (x && x.v && (!fields[b] || x.from === 'team')) fields[b] = Object.assign({}, x); });
  const P = { key, brand, pt, n: L.length, read: rd ? rd.read || 0 : 0, at: rd ? rd.at || 0 : 0, by: saved ? saved.by || '' : '', fields };
  CPF.memo.set(mk, P);
  if (CPF.memo.size > 40) CPF.memo.delete(CPF.memo.keys().next().value);
  return P;
}
/** Read up to CPF_LIVE_N of our listings of a brand + type from Amazon (read-only) → the most common value of every attribute; saved for the
 *  team (the test site: this page only). → the profile. */
async function cpfRefresh(brand, pt) {
  brand = brand || cpfBrand(); pt = String(pt || cpfPt()).toUpperCase();
  const key = cpfKey(brand, pt);
  if (!pt || typeof baCall !== 'function' || CPF.busy === key) return cpfProfile(brand, pt);
  const L = cpfListings(brand, pt).slice(0, CPF_LIVE_N);
  CPF.busy = key; CPF.msg = L.length ? `Reading ${L.length} of our ${brand} ${cpfCat(pt)} listings from Amazon (read-only)…` : '';
  const cnt = {}, skus = [];
  for (const x of L) {
    let r = null;
    try { r = await baCall({ lfix: 'get', brand: x.acct, sku: x.sku }); } catch (e) { r = null; }
    if (!r || !r.ok || !r.attributes) continue;
    skus.push(x.sku);
    const flat = cpfFlat(r.attributes);
    Object.keys(flat).forEach(b => { (cnt[b] = cnt[b] || new Map()).set(flat[b], (cnt[b].get(flat[b]) || 0) + 1); });
  }
  const fields = {};
  Object.keys(cnt).forEach(b => { const t = cpfTop(cnt[b], skus.length); if (t) fields[b] = Object.assign(t, { from: 'amazon' }); });
  // what the team set (the browse node asked once) stays
  const was = CPF.saved[key];
  if (was && was.fields) Object.keys(was.fields).forEach(b => { if (was.fields[b] && was.fields[b].from === 'team') fields[b] = was.fields[b]; });
  const rec = { read: skus.length, skus, at: Date.now(), by: String((typeof ME !== 'undefined' && ME && ME.email) || '').toLowerCase(), fields };
  CPF.live[key] = rec;
  CPF.busy = '';
  CPF.msg = skus.length ? `Read ${skus.length} of our ${brand} ${cpfCat(pt)} listings from Amazon — the profile is up to date.` : L.length ? `Could not read our ${brand} ${cpfCat(pt)} listings from Amazon just now — the profile uses the listing cache.` : '';
  if (skus.length) await cpfSave(key, rec);
  cpfChanged();
  return cpfProfile(brand, pt);
}
// the first time a brand + type is shown with no profile saved: read it by itself (once per page)
function cpfEnsure(brand, pt) {
  brand = brand || cpfBrand(); pt = String(pt || cpfPt()).toUpperCase();
  const key = cpfKey(brand, pt);
  if (!brand || !pt || CPF.saved[key] || CPF.live[key] || CPF.auto.has(key) || !CPF.read) return null;
  CPF.auto.add(key);
  return cpfRefresh(brand, pt).then(() => { if (typeof clDraw === 'function') clDraw(); });
}
async function cpfLoad() {
  if (CPF.read || typeof getDoc !== 'function' || typeof doc !== 'function' || typeof db === 'undefined') return null;
  CPF.read = true;
  try {
    const d = await getDoc(doc(db, 'history', CPF_DOC));
    const v = d && d.exists && d.exists() ? d.data() : null;
    if (v && v.profiles && typeof v.profiles === 'object') { CPF.saved = Object.assign({}, v.profiles, CPF.saved); cpfChanged(); }
    return v;
  } catch (e) { return null; }
}
async function cpfSave(key, rec) {
  CPF.saved = Object.assign({}, CPF.saved, { [key]: rec });
  if (typeof sqIsTest === 'function' && sqIsTest()) return false;                     // the test site saves nothing shared
  if (typeof setDoc !== 'function' || typeof doc !== 'function' || typeof db === 'undefined') return false;
  try { await setDoc(doc(db, 'history', CPF_DOC), { kind: 'catprof', profiles: CPF.saved, at: Date.now() }); return true; } catch (e) { return false; }
}
function cpfChanged() {
  CPF.memo.clear();
  if (typeof FF !== 'undefined' && FF) { if (FF.cmemo) FF.cmemo.clear(); if (FF.memo) FF.memo.k = ''; FF.checked = null; }
}
// the pack typed in step 2 ("Pack of 4" → 4) — it beats our listings' Number of Items / Unit Count
// (5 Dec 2026) the set size of the new listing (create-quality.js cqSetN: "What's in the set?", the pack, a size line's set) — a single item: 0
const cpfPack = () => { if (typeof cqSetN === 'function') { const n = cqSetN(); return n > 1 ? n : 0; } const p = typeof cwWb === 'function' && typeof CL !== 'undefined' && CL && CL.wb ? cwWb().pack : ''; const n = Number((String(p || '').match(/\d+/) || [])[0]); return n > 1 ? n : 0; };
const cpfSrcText = (P, f) => (f.from === 'team' ? `set for the team${f.by ? ` by ${f.by}` : ''}` : f.from === 'step2' ? 'Step 2 (pack)'
  : `from ${f.n} of ${f.of} ${P.brand} ${cpfCat(P.pt)} listing${f.of === 1 ? '' : 's'}${f.from === 'amazon' ? ' read from Amazon' : ''}`);
/** A template column's value from the profile → { v (exactly as the template's list writes it), src } or null. */
function cpfFor(col, P) {
  if (!col || typeof ffConcept !== 'function') return null;
  const cc = ffConcept(col.name);
  if (cc.other || (cc.k && cc.k !== 'itk')) return null;                              // the browse node (Item Type Keyword) is ours to learn
  const bare = ffBare(col.name).toLowerCase(), base = bare.split(/[#.]/)[0];
  if (CPF_SKIP.test(base) || CPF_PER_SIZE.test(base)) return null;
  P = P || cpfProfile();
  if (!P) return null;
  // older templates name a column plainly ("item_type", "style_name"): the same attribute's value
  let f = P.fields[bare] || (!bare.includes('#') ? P.fields[`${bare.replace(/_name$/, '')}#1.value`] || (/^item_type$/.test(bare) ? P.fields['item_type_keyword#1.value'] : null) : null);
  if (/^(?:number_of_items|unit_count|item_package_quantity)#1\.value$/.test(bare) && cpfPack()) f = { v: String(cpfPack()), n: 1, of: 1, from: 'step2' };
  if (!f || !f.v) return null;
  if (f.from !== 'team' && f.from !== 'step2') {
    if ((f.tot || f.of) > 1 && f.n < 2) return null;                                   // one listing of several: not "the most common"
    if (/^(?:pattern|style|theme)$/.test(base) && f.n / f.of < 0.5) return null;      // a design word: only when most of ours say it
    if (typeof cpySeasonHits === 'function' && cpySeasonHits(f.v).some(h => h.state !== 'in')) return null;   // never an out-of-season name
  }
  let v = f.v;
  if (col.valid && col.valid.length) { v = ffPick(col, [f.v]); if (!col.valid.includes(v)) return null; }   // only the template's own value
  return { v, src: cpfSrcText(P, f), f };
}
const cpfFill = col => { const r = cpfFor(col); return r ? r.v : ''; };
/** The browse node: our listings' (Item Type Keyword / recommended browse node), else the template's Browse Data entry closest to the
 *  product type → { col, v, src, ask (a suggestion to confirm once) } or null. */
function cpfBrowse(tpl, P) {
  tpl = tpl || (typeof FF !== 'undefined' && FF.tpl ? FF.tpl[cpfPt()] : null);
  if (!tpl) return null;
  P = P || cpfProfile();
  const col = tpl.cols.find(c => /^(?:item_type_keyword|recommended_browse_nodes)#1\.value$|^(?:item_type|item_type_keyword|recommended_browse_nodes\d?)$/.test(ffBare(c.name).toLowerCase()) && !ffConcept(c.name).other);
  if (!col) return null;
  const got = cpfFor(col, P);
  if (got) return { col, v: got.v, src: got.src };
  // the template's Browse Data: the entry whose path ends closest to the product type ("Tote Bag" → "… > Totes")
  const prod = (typeof cnProductOf === 'function' ? cnProductOf(P ? P.pt : cpfPt()) : '') + ' ' + String(P ? P.pt : cpfPt()).replace(/_/g, ' ');
  const stems = new Set(String(prod).toLowerCase().split(/[^a-z]+/).filter(w => w.length > 2).map(w => w.replace(/(?:es|s)$/, '')));
  const score = b => { const last = String(b.path || b.node).split('>').pop().toLowerCase(); return last.split(/[^a-z]+/).filter(Boolean).map(w => w.replace(/(?:es|s)$/, '')).filter(w => stems.has(w)).length * 2 + String(b.node).toLowerCase().split(/[^a-z]+/).filter(w => stems.has(w.replace(/(?:es|s)$/, ''))).length; };
  const best = (tpl.browse || []).map(b => [b, score(b)]).sort((a, z) => z[1] - a[1])[0];
  if (!best) return { col, v: '', src: 'missing', ask: true };
  const v = col.valid && col.valid.length ? ffPick(col, [best[0].node]) : best[0].node;
  return { col, v: col.valid && col.valid.length && !col.valid.includes(v) ? '' : v, node: best[0].node, path: best[0].path, src: "the template's Browse Data — please confirm", ask: true };
}
/** "Use it" (asked once): the suggested browse node set for the team. */
async function cpfUseBrowse() {
  const brand = cpfBrand(), pt = cpfPt(), key = cpfKey(brand, pt), B = cpfBrowse();
  if (!B || !B.v) return false;
  const was = CPF.saved[key] || CPF.live[key] || { read: 0, skus: [], at: Date.now(), fields: {} };
  const rec = Object.assign({}, was, { at: Date.now(), fields: Object.assign({}, was.fields, { [ffBare(B.col.name).toLowerCase()]: { v: B.v, n: 1, of: 1, from: 'team', by: String((typeof ME !== 'undefined' && ME && ME.email) || '').toLowerCase() } }) });
  if (CPF.live[key]) CPF.live[key] = rec;
  const ok = await cpfSave(key, rec);
  cpfChanged();
  return ok;
}
// a child row to show the profile on: the draft's first child, else a made-up one (step 1: nothing typed yet) → { row, ps (its parent SKU) }
function cpfSample() {
  let rows = [];
  try { rows = typeof ffRows === 'function' ? ffRows() : []; } catch (e) { rows = []; }
  const r = rows.find(x => !x.parent && !x.imp);
  return { row: r || { key: 'cpf-sample', colour: 'Sample', size: '10x10', sku: 'SAMPLE-1', price: '1', qty: '', sample: true }, ps: (typeof ffParentOf === 'function' ? ffParentOf(rows) : rows[0] && rows[0].parent ? rows[0].sku : '') || 'SAMPLE-P' };
}
/** Where a child's value comes from → { src, kind: typed | listings | template | rule | step2 | row | size | missing | other }. */
function cpfSrcOf(col, v, row) {
  const s = typeof ffS === 'function' ? ffS() : { fills: {} }, cc = ffConcept(col.name), bare = ffBare(col.name).toLowerCase();
  if (s.fills && s.fills[col.name] != null && s.fills[col.name] !== '') return { src: 'typed for the file', kind: 'typed' };
  const bySize = typeof ffBySize === 'function' && ffBySize(col);
  if (!v) return bySize ? { src: 'asked per size (Step 3)', kind: 'size' } : { src: 'missing — asked in Step 3', kind: 'missing' };
  if (bySize) return { src: 'typed per size', kind: 'typed' };
  if (/^manufacturer#1\.value$/.test(bare) && typeof ffMaker === 'function' && v === ffMaker()) return { src: `from the brand (${cpfBrand()})`, kind: 'rule' };
  const pf = cpfFor(col);
  if (pf && pf.v === v) return { src: pf.src, kind: 'listings' };
  const multi = typeof ffMultiOf === 'function' ? ffMultiOf(col) : null;
  if (multi && multi.v === v) return { src: 'our rule (Special Features / Occasion)', kind: 'rule' };
  if (typeof ffDefaultOf === 'function' && ffDefaultOf(col) === v) return { src: col.valid && col.valid.length === 1 ? 'template default' : 'our standard', kind: 'template' };
  if (typeof ffBasicOf === 'function' && ffBasicOf(col) === v) return { src: 'Step 2', kind: 'step2' };
  if (col.valid && col.valid.length === 1 && col.valid[0] === v) return { src: 'template default (its only value)', kind: 'template' };
  if (/^(?:size_info#1\.display_name|item_length_width_height|item_dimensions)/.test(bare)) return { src: 'from the typed size', kind: 'row' };
  if ((typeof ffModelPart === 'function' && ffModelPart(col)) || (typeof ffSmartAll === 'function' && ffSmartAll(col))) return { src: 'Sellora, per row', kind: 'row' };
  if (cc.k) return { src: /^(?:material|fabric|brand)$/.test(cc.k) ? 'Step 2' : 'each row (Step 2 / 3)', kind: 'row' };
  return { src: typeof ffSrcOf === 'function' ? ffSrcOf(row, col, cc, v) : 'Sellora', kind: 'other' };
}
/** The profile's rows, by Step 3's own rule on a child row: every Required column, every column Amazon asks of it (red in Excel / its
 *  condition met), the browse node and every column our listings fill → [{ label, name, req, v, src, kind }]; a row's own facts (SKU, title,
 *  colour, size, price …) are listed apart (cpfRows.perRow). */
function cpfRows(tpl) {
  tpl = tpl || (typeof FF !== 'undefined' && FF.tpl ? FF.tpl[cpfPt()] : null);
  cpfRows.perRow = [];
  if (!tpl || typeof ffCells !== 'function') return [];
  const P = cpfProfile(), B = cpfBrowse(tpl, P), seen = new Set(), out = [], per = new Set();
  const { row, ps } = cpfSample();
  let cells = [];
  try { cells = ffCells(row, tpl, typeof ffAttrPlain === 'function' ? ffAttrPlain() : {}, ps); } catch (e) { cells = []; }
  const vals = {};
  tpl.cols.forEach((c, j) => { vals[c.i] = cells[j]; });
  let reds = null, x = null;
  try { if (tpl.cf && typeof ffRedUs === 'function') reds = new Set(ffRedUs(tpl, vals).us.map(r => r.i)); } catch (e) { reds = null; }
  try { x = typeof ffNeedX === 'function' ? ffNeedX(row, ps, tpl, cells) : null; } catch (e) { x = null; }
  tpl.cols.forEach((c, j) => {
    const cc = ffConcept(c.name);
    if (cc.other || (cc.first || 1) > 1 || cc.k === 'img') return;
    const bare = ffBare(c.name).toLowerCase();
    if (!/#1(?:\.|$)|^[a-z_0-9]+$/.test(bare) || /#[2-9]/.test(bare)) return;
    const label = typeof ffFillLabel === 'function' ? ffFillLabel(c) : c.label || c.name;
    const browse = !!(B && B.col === c);
    if (cc.k && !browse && !/^(?:material|fabric)$/.test(cc.k)) { if (c.req === 'required' || (reds && reds.has(c.i))) per.add(label); return; }
    let asked = reds ? reds.has(c.i) : false;
    if (!reds && x && typeof ffNeed === 'function') { try { asked = !!ffNeed(row, c, cc, x); } catch (e) { asked = false; } }
    const pf = cpfFor(c, P);
    if (!(c.req === 'required' || asked || browse || pf)) return;
    if (seen.has(label.toLowerCase())) return;
    seen.add(label.toLowerCase());
    const v = cells[j] || '';
    let s = cpfSrcOf(c, v, row);
    if (browse && !v) s = B.v ? { src: B.src, kind: B.ask ? 'suggest' : 'listings' } : { src: 'missing — no listing of ours, no Browse Data', kind: 'missing' };
    out.push({ label, name: c.name, req: c.req || 'optional', browse, v: v || (browse && B.v) || '', src: s.src, kind: s.kind });
  });
  cpfRows.perRow = [...per];
  return out;
}
/** What is still asked for a product type (the Step 1 card's last line, Step 3's top line follows the same rule). */
const cpfAsked = rows => rows.filter(r => r.kind === 'missing' || r.kind === 'size' || r.kind === 'suggest').map(r => r.label);
/** Step 1: the "Category profile" card — every required / important field → value → source; Refresh; the browse node asked once. */
function cpfViewHtml() {
  const pt = cpfPt(), tpl = typeof FF !== 'undefined' && FF.tpl ? FF.tpl[pt] : null;
  if (!pt || !tpl) return '';
  const brand = cpfBrand();
  // (12 Dec 2026) another brand (or type) than last shown: its own profile — read when it has none, the last brand's message gone
  if (CPF.shown && CPF.shown !== cpfKey(brand, pt)) CPF.msg = '';
  CPF.shown = cpfKey(brand, pt);
  if (brand) cpfEnsure(brand, pt);
  const P = cpfProfile(brand, pt), rows = cpfRows(tpl);
  const busy = CPF.busy === cpfKey(brand, pt);
  const kindCls = k => (k === 'missing' ? 'err' : k === 'suggest' || k === 'size' ? 'ff-warn' : 'muted');
  const tr = r => `<tr data-cpf-row="${cpfEsc(r.name)}"><td>${cpfEsc(r.label)}${r.req === 'required' ? '' : r.req === 'conditional' ? ' <small class="muted">cond.</small>' : ' <small class="muted">opt.</small>'}</td>`
    + `<td>${r.v ? `<b>${cpfEsc(r.v)}</b>` : '—'}${r.kind === 'suggest' && r.v ? ` <button type="button" class="ghost im-b" data-cpf="browse">Use it for the team</button>` : ''}</td><td class="${kindCls(r.kind)}" data-cpf-src>${cpfEsc(r.src)}</td></tr>`;
  const asked = cpfAsked(rows);
  const head = P && P.n ? `learned from ${P.n} ${brand} ${cpfCat(pt)} listing${P.n === 1 ? '' : 's'}${P.read ? ` (${P.read} read from Amazon${P.at ? ' on ' + new Date(P.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : ''})` : ''}` : `${brand || 'This brand'} has no ${cpfCat(pt)} listing yet — the template's own values only`;
  return `<details class="cw-card cpf-card" data-cpf-card open><summary class="cw-h">Category profile · ${cpfEsc(brand)} · ${cpfEsc(cpfCat(pt))} <small class="muted">${cpfEsc(head)}</small></summary>`
    + `<div class="cn-row"><button type="button" class="ghost im-b" data-cpf="refresh"${busy ? ' disabled' : ''}>${busy ? '<span class="spin"></span> Reading…' : 'Refresh from our listings'}</button> <small class="muted" data-cpf-msg>${cpfEsc(CPF.msg)}</small></div>`
    + `<div style="overflow:auto;max-height:420px"><table class="tbl cpf-tbl" data-cpf-tbl><thead><tr><th>Field</th><th>Value</th><th>Source</th></tr></thead><tbody>${rows.map(tr).join('')}</tbody></table></div>`
    + (cpfRows.perRow && cpfRows.perRow.length ? `<div class="muted" style="font-size:12px" data-cpf-perrow>Each row's own (Step 2 / 3): ${cpfEsc(cpfRows.perRow.join(', '))}</div>` : '')
    + `<div class="${asked.length ? 'ff-warn' : 'ff-ok'}" data-cpf-asked style="font-size:12px;margin-top:4px">${asked.length ? `Still asked: ${cpfEsc(asked.join(', '))}` : '✓ Nothing asked beyond each row\'s own facts (price, stock)'}</div></details>`;
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('click', e => {
    const el = e.target && e.target.closest ? e.target.closest('[data-cpf]') : null;
    if (!el || el.disabled) return;
    const act = el.dataset.cpf;
    if (act === 'refresh') { cpfRefresh().then(() => { if (typeof clDraw === 'function') clDraw(); }); if (typeof clDraw === 'function') clDraw(); }
    if (act === 'browse') cpfUseBrowse().then(() => { if (typeof clDraw === 'function') clDraw(); });
  });
}
