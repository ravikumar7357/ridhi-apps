/* ============================================================================================
 * COPIED VALUES IN THE TEMPLATE'S WORDS (12 Dec 2026, 3rd) — Create Listing → Existing listing, every category, both brands.
 * A listing copied from Amazon (?lfix=get, or the listing cache) holds Amazon's INTERNAL values: Skip Offer false, Dangerous Goods
 * not_applicable, Item Weight Unit pounds, Shipping Template legacy-template-id. The flat file takes only the template's own words.
 * Every copied column of step 3 goes through tpwWord:
 *   • true / false → the template's Yes / No (its own wording); a code → its label (not_applicable → Not Applicable, a code in brackets);
 *     a unit → the template's unit word (pounds → Pounds, centimeters → Centimetres); the value column of a measurement keeps its number.
 *   • An internal id (legacy-template-id, a UUID, a long hex) is never copied: the value most of the family uses when it is one of the
 *     template's values; else asked in "Fill for all rows" with the template's list. The person's choice for that id is remembered per
 *     brand + product type (history/tplwords, shared; the test site: this browser only) and fills it next time, labelled "as chosen last
 *     time" — changeable in the same box.
 *   • Any other copied value that is not in the template's list: never written — asked in "Fill for all rows" with the list, the closest
 *     value one click away.
 * Read by flat-file.js ffOtherVal / ffFillCols / ffCheck / ffFillAllHtml; the family's values come from family-parent.js's reads (fpEnsure
 * keeps a few words of each child: tpwKeep). Nothing is sent to Amazon.
 * Every name starts with tpw / TPW.
 * ============================================================================================ */
const TPW = { picks: null, read: false, memo: new WeakMap(), fam: new Map() };
const TPW_DOC = 'tplwords';
const TPW_LOCAL = 'sellora.tpw.picks';
const TPW_TRUE = /^(?:yes|true|y)$/i, TPW_FALSE = /^(?:no|false|n)$/i;
// the columns whose value is an id even where the template has no list (a shipping template is always named by the account's own words)
const TPW_ID_COL = /^(?:merchant_shipping_group|shipping_group|shipping_template)$/;
// what family-parent.js keeps of each child it reads (small: the offer and safety words — never text, never per-size values)
const TPW_KEEP = /^(?:merchant_shipping_group|skip_offer|batteries_required|batteries_included|supplier_declared_dg_hz_regulation|country_of_origin|condition_type|product_tax_code|gift_options|max_order_quantity|is_fragile|is_heat_sensitive|contains_liquid_contents)$/;
// unit words the way they are compared (pounds = Pounds = lbs; centimeters = Centimetres)
const TPW_UNITS = { in: 'inch', inch: 'inch', inches: 'inch', cm: 'centimeter', centimeter: 'centimeter', centimeters: 'centimeter', centimetre: 'centimeter', centimetres: 'centimeter',
  mm: 'millimeter', millimeter: 'millimeter', millimeters: 'millimeter', millimetre: 'millimeter', millimetres: 'millimeter', m: 'meter', meter: 'meter', meters: 'meter', metre: 'meter', metres: 'meter',
  ft: 'foot', foot: 'foot', feet: 'foot', lb: 'pound', lbs: 'pound', pound: 'pound', pounds: 'pound', oz: 'ounce', ounce: 'ounce', ounces: 'ounce', g: 'gram', gram: 'gram', grams: 'gram',
  kg: 'kilogram', kilogram: 'kilogram', kilograms: 'kilogram' };
// a country of origin as Amazon keeps it (IN) → the template's name (India): the countries we make in and buy from
const TPW_CC = { IN: 'India', US: 'United States', CN: 'China', PK: 'Pakistan', BD: 'Bangladesh', TR: 'Turkey', VN: 'Vietnam', NP: 'Nepal', LK: 'Sri Lanka', GB: 'United Kingdom',
  MX: 'Mexico', BR: 'Brazil', DE: 'Germany', IT: 'Italy', FR: 'France', ES: 'Spain', PT: 'Portugal', ID: 'Indonesia', TH: 'Thailand', KH: 'Cambodia', JP: 'Japan', KR: 'South Korea',
  TW: 'Taiwan', CA: 'Canada', EG: 'Egypt', MA: 'Morocco', PH: 'Philippines', MY: 'Malaysia' };
const tpwUnitKey = v => { const w = String(v || '').toLowerCase().replace(/[^a-z]/g, ''); return TPW_UNITS[w] || ''; };
/** An internal id, never a word a person chose: a UUID, a long hex, lower-case words joined by "-" (legacy-template-id), "…-id". */
const tpwIsId = v => {
  const s = String(v == null ? '' : v).trim();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s) || (/^[0-9a-f]{16,}$/i.test(s) && /\d/.test(s) && /[a-f]/i.test(s))
    || /^[a-z0-9]+(?:-[a-z0-9]+){2,}$/.test(s) || /^[a-z0-9]+(?:[-_][a-z0-9]+)*[-_]id$/.test(s);
};
// the path of a template column in Amazon's attributes: merchant_shipping_group[…]#1.value → [{ k: merchant_shipping_group, i: 0 }, { k: value, i: 0 }]
function tpwPath(name) {
  const bare = ffBare(name).toLowerCase();
  return bare.split('.').map(s => { const m = s.match(/^([a-z0-9_:]+)(?:#(\d+))?$/); return m ? { k: m[1], i: m[2] ? Number(m[2]) - 1 : 0 } : null; });
}
const tpwScalar = v => (v != null && typeof v === 'object' ? (Array.isArray(v) ? tpwScalar(v[0]) : v.value) : v);
/** The copied listing's raw value of one template column (any type) — undefined when it has none. Only an attribute's own fields
 *  (base#1.value, base#1.unit, gift_options#1.can_be_messaged); a deeper one (the package's length) is a per-size fact, never copied here. */
function tpwRaw(A, name) {
  const p = tpwPath(name);
  if (!A || !p.length || p.some(x => !x) || p.length > 2) return undefined;
  const list = A[p[0].k];
  if (!Array.isArray(list)) return undefined;
  const us = list.filter(x => x && typeof x === 'object' && (!x.marketplace_id || x.marketplace_id === FF_US));
  const o = us[p[0].i];
  if (!o) return undefined;
  const v = o[p.length === 2 ? p[1].k : 'value'];
  const s = tpwScalar(v);
  return s == null || s === '' ? undefined : s;
}
/** One copied value → the template's word: { raw, v (the template's word — '' when it has none), how (yes/no | label | unit | same),
 *  id (an internal id), near (the closest allowed value, offered) } — or null (nothing copied). */
function tpwWord(col, raw) {
  if (raw == null) return null;
  const s = String(raw).trim();
  if (!s) return null;
  const list = col && col.valid && col.valid.length && !ffCmdOnly(col) ? col.valid : null;
  const out = { raw: s, v: '', how: '', id: false, near: '' };
  if (typeof raw === 'boolean' || /^(?:true|false)$/i.test(s)) {
    const yes = raw === true || /^true$/i.test(s);
    const hit = list ? list.find(x => (yes ? TPW_TRUE : TPW_FALSE).test(String(x).trim())) : yes ? 'Yes' : 'No';
    if (hit) return Object.assign(out, { v: hit, how: 'yes/no' });
  }
  if (!list) {
    if (tpwIsId(s) && TPW_ID_COL.test(ffBaseOf(col.name))) return Object.assign(out, { id: true });
    return Object.assign(out, { v: s, how: 'same' });
  }
  if (list.includes(s) || col.loose) return Object.assign(out, { v: s, how: 'same' });
  const pick = ffPick(col, [s]);
  if (list.includes(pick)) return Object.assign(out, { v: pick, how: 'label' });
  const uk = tpwUnitKey(s), unit = uk ? list.find(x => tpwUnitKey(x) === uk) : '';
  if (unit) return Object.assign(out, { v: unit, how: 'unit' });
  const cn = /^[A-Za-z]{2}$/.test(s) && TPW_CC[s.toUpperCase()], ctry = cn ? list.find(x => String(x).toLowerCase() === cn.toLowerCase()) : '';
  if (ctry) return Object.assign(out, { v: ctry, how: 'label' });
  out.id = tpwIsId(s);
  out.near = out.id ? '' : ffClosest(list, s.replace(/_/g, ' '));
  return out;
}
// the copied listing's attributes (what the new rows are made from): clAttributes() — once per pass (flat-file.js ffAttrPlain keeps them)
function tpwAttrs(plain) {
  if (plain && plain._a) return plain._a;
  try { return typeof clAttributes === 'function' ? clAttributes() : {}; } catch (e) { return {}; }
}
/** The copied listing's value of a template column, in the template's words (tpwWord) — null when nothing was copied for it. Never another
 *  marketplace's column (BR / MX stay empty), never a #2…#5 value. */
function tpwOwn(col, plain) {
  if (!col || typeof ffConcept !== 'function') return null;
  const cc = ffConcept(col.name);
  if (cc.other || (cc.first || 1) > 1) return null;
  const A = tpwAttrs(plain);
  if (!A || typeof A !== 'object') return null;
  let m = TPW.memo.get(A);
  if (!m) { m = new Map(); TPW.memo.set(A, m); }
  if (m.has(col)) return m.get(col);
  const r = tpwWord(col, tpwRaw(A, col.name));
  m.set(col, r);
  return r;
}
/** family-parent.js: the words kept of a child read from Amazon — { 'merchant_shipping_group#1.value': 'legacy-template-id', … } */
function tpwKeep(A) {
  const out = {};
  Object.keys(A || {}).forEach(k => {
    if (!TPW_KEEP.test(k) || !Array.isArray(A[k])) return;
    const o = A[k].filter(x => x && typeof x === 'object' && (!x.marketplace_id || x.marketplace_id === FF_US))[0];
    if (!o) return;
    Object.keys(o).forEach(f => { if (f === 'marketplace_id' || f === 'language_tag') return; const v = tpwScalar(o[f]); if (v != null && v !== '' && typeof v !== 'object') out[`${k}#1.${f}`] = String(v); });
  });
  return out;
}
/** The family's value of a column: the most children's raw value (2 or more, more than any other) → { raw, v (its template word, '' none),
 *  n, of } — the children family-parent.js read, the copied SKU itself (read with every attribute). null: the family does not say. */
function tpwFamily(col) {
  const p = typeof fpLive === 'function' ? fpLive() : null;
  const bare = ffBare(col.name).toLowerCase().replace(/^([a-z0-9_]+)$/, '$1#1.value');
  const mk = [p ? p.sku : '', CL.cloned, CL.readAll ? 1 : 0, typeof FP !== 'undefined' ? FP.ver : 0, col.name].join('|');
  if (TPW.fam.has(mk)) return TPW.fam.get(mk);
  const vals = [];
  if (p && typeof fpKids === 'function' && typeof fpStore === 'function') {
    const st = fpStore();
    fpKids(p).forEach(x => { if (x.sku === CL.cloned) return; const g = st.get(p.brand + '|' + x.sku); if (g && g.w && g.w[bare] != null && g.w[bare] !== '') vals.push(String(g.w[bare])); });
  }
  if (CL.readAll && CL.attrs) { const r = tpwRaw(CL.attrs, col.name); if (r !== undefined) vals.push(String(r)); }
  let res = null;
  if (vals.length >= 2) {
    const cnt = new Map();
    vals.forEach(v => cnt.set(v, (cnt.get(v) || 0) + 1));
    const top = [...cnt.entries()].sort((a, b) => b[1] - a[1]);
    if (top[0][1] >= 2 && (!top[1] || top[0][1] > top[1][1])) { const w = tpwWord(col, top[0][0]); res = { raw: top[0][0], v: w && w.v ? w.v : '', n: top[0][1], of: vals.length }; }
  }
  if (TPW.fam.size > 400) TPW.fam.clear();
  TPW.fam.set(mk, res);
  return res;
}
/* ----- the person's choice for an id, per brand + product type (history/tplwords, shared) ----- */
const tpwBrand = () => (typeof cpfBrand === 'function' ? cpfBrand() : (CL.brandName || CL.brand || ''));
const tpwKey = (col, raw) => [tpwBrand(), String((typeof ffPt === 'function' && ffPt()) || CL.pt || '').toUpperCase(), ffBare(col.name).toLowerCase(), String(raw).toLowerCase()].join('|');
function tpwPicks() {
  if (TPW.picks) return TPW.picks;
  try { TPW.picks = (typeof localStorage !== 'undefined' && JSON.parse(localStorage.getItem(TPW_LOCAL) || '{}')) || {}; } catch (e) { TPW.picks = {}; }
  if (!TPW.picks || typeof TPW.picks !== 'object') TPW.picks = {};
  tpwLoad();
  return TPW.picks;
}
async function tpwLoad() {
  if (TPW.read || typeof getDoc !== 'function' || typeof doc !== 'function' || typeof db === 'undefined') return null;
  TPW.read = true;
  try {
    const d = await getDoc(doc(db, 'history', TPW_DOC));
    const v = d && d.exists && d.exists() ? d.data() : null;
    if (v && v.picks && typeof v.picks === 'object') {
      let changed = false;
      Object.entries(v.picks).forEach(([k, x]) => { const mine = TPW.picks[k]; if (x && x.v && (!mine || (x.at || 0) > (mine.at || 0))) { TPW.picks[k] = x; changed = true; } });
      if (changed) tpwChanged();
    }
    return v;
  } catch (e) { return null; }
}
function tpwChanged() {
  if (typeof FF !== 'undefined' && FF) { if (FF.memo) FF.memo.k = ''; FF.checked = null; }
  if (typeof ffRedraw === 'function') { try { ffRedraw(); } catch (e) { /* drawn next time */ } }
}
/** The value chosen last time for this id (brand + product type + column) — only while the template still lists it. */
function tpwPickOf(col, raw) {
  if (!raw) return '';
  const x = tpwPicks()[tpwKey(col, raw)];
  return x && x.v && col.valid && col.valid.includes(x.v) ? x.v : '';
}
async function tpwPickSave(col, raw, v) {
  const picks = tpwPicks(), by = String((typeof ME !== 'undefined' && ME && ME.email) || '').toLowerCase();
  picks[tpwKey(col, raw)] = { v, by, at: Date.now() };
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(TPW_LOCAL, JSON.stringify(picks)); } catch (e) { /* this page only */ }
  if (typeof sqIsTest === 'function' && sqIsTest()) return false;
  if (typeof setDoc !== 'function' || typeof doc !== 'function' || typeof db === 'undefined') return false;
  try { await setDoc(doc(db, 'history', TPW_DOC), { kind: 'tplwords', picks, by, at: Date.now() }); return true; } catch (e) { return false; }
}
/** The value instead of a copied one that is not the template's: the family's word, else the choice made last time for this id →
 *  { v, src } or null (asked). */
function tpwInstead(col, tw) {
  if (!tw || !tw.raw || tw.v) return null;
  const F = tpwFamily(col);
  if (F && F.v) return { v: F.v, src: `from the family: ${F.n} of ${F.of}` };
  const p = (tw.id && tpwPickOf(col, tw.raw)) || (F && F.raw && tpwIsId(F.raw) ? tpwPickOf(col, F.raw) : '');
  return p ? { v: p, src: 'as chosen last time' } : null;
}
/** Fill for all rows: a value typed / picked for a column (every name of it) — the copied id's choice is remembered. → true when saved. */
function tpwChosen(name, v) {
  const tpl = typeof FF !== 'undefined' && FF.tpl ? FF.tpl[ffPt()] : null, col = tpl && tpl.cols.find(c => c.name === name);
  if (!col || !v || !col.valid || !col.valid.includes(v)) return false;
  const tw = tpwOwn(col), F = tpwFamily(col), raws = [];
  if (tw && tw.raw && !tw.v && tw.id) raws.push(tw.raw);
  if (F && F.raw && !F.v && tpwIsId(F.raw) && !raws.includes(F.raw)) raws.push(F.raw);
  if (!raws.length) return false;
  raws.forEach(r => { tpwPickSave(col, r, v); });
  return true;
}
/** Where a column's value in Fill for all rows comes from, when it is the copied one turned into the template's words: "copied “false” → No",
 *  "as chosen last time", "from the family: 5 of 6" — '' otherwise. vals: the rows' values. */
function tpwSrcOf(col, vals) {
  const tw = tpwOwn(col);
  if (!tw || !tw.raw) return '';
  if (tw.v) return tw.v !== tw.raw && vals.includes(tw.v) ? `copied “${tw.raw}” → ${tw.v}` : '';
  const alt = tpwInstead(col, tw);
  return alt && vals.includes(alt.v) ? alt.src : '';
}
/** The note under an asked box: why the copied value was not used. */
function tpwNoteHtml(tw) {
  if (!tw || !tw.raw || tw.v) return '';
  const raw = tw.raw.length > 40 ? tw.raw.slice(0, 37) + '…' : tw.raw;
  const what = `${ffEsc(String(typeof CL !== 'undefined' && CL.pt ? CL.pt : '').toLowerCase().replace(/_/g, ' '))}s`;
  return tw.id ? `<small class="ff-fa-note" data-ff-copied>The copied listing has “${ffEsc(raw)}” — Amazon's own id, not one of these: choose one (remembered for ${ffEsc(tpwBrand())} ${what})</small>`
    : `<small class="ff-fa-note" data-ff-copied>Copied “${ffEsc(raw)}” is not in Amazon's list — choose one${tw.near ? '' : ' from the list'}</small>`;
}
