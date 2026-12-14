/* ================= LISTING · CREATE LISTING — B · NEW, FROM COMPETITORS ("Flat File Pro", phase 1, 30 Nov 2026) =================
 * Create Listing's start has two cards: "A · From our SKU (existing)" (the clone, create-listing.js, unchanged) and "B · New — from
 * competitors" (this file). B is for a product we do not sell yet:
 *   1 PASTE up to 5 competitor ASINs or Amazon links (cnParse: the ASIN is taken out of any amazon.* link; anything else is said).
 *   2 FETCH — READ-ONLY, nothing is sent: ?lfix=comp (ListingCreate.gs lcreateComp_: Catalog Items attributes, summaries, sales ranks,
 *     product types, classifications + the buy-box price). Until that route is deployed, the live ?lfix=cat (Catalog Items attributes) —
 *     title, bullets and attributes, no rank / price / product type ("needs the backend update"). Five small cards side by side and the
 *     COMMON WORDS (words most of them use; never a brand name). Their A+ and Amazon's "Top highlights" are in no API — never read.
 *   3 OUR BASICS, typed: brand (the screen's brand), product type (the competitors' most common one, editable), product word, colour,
 *     size (kept exactly as typed), material, design / pattern name, print words, price.
 *   4 ✨ GENERATE (listing-ai.js aiAsk, page task new_listing — ListingAI.gs): 3 titles (pick 1), 7 bullets (tick up to the product
 *     type's maximum from Amazon's schema, ?lfix=schema bullet_point maxItems, default 5; drag or ↑ ↓ to reorder), Item Highlights,
 *     a description, search terms. Without the AI (not set up / failed): prepared by our rules from the typed facts only.
 *     EVERY option goes through the same house-style fixes and checks as the rest of Sellora (aiTitleAutoFix in OUR title order
 *     Brand · Colour · Hand Block Print · Shape · Product · Size Inch, aiTextSwap, aiKwClean, aiCheck) + the COPIED-PHRASE
 *     GUARD (cnCopied: any run of 8+ words that a competitor's title / bullets / description also has). Issues in plain words; picking is
 *     never blocked.
 *   5 USE SELECTED fills the normal Create Listing form (title, the ticked bullets in their order, description, search terms, Item
 *     Highlights = title_differentiation, product type, colour, size, price, material) and reads the product type's required fields
 *     (?lfix=schema). A new family: the parent SKU and theme are set (the parent is not on Amazon yet — the flat file's parent row,
 *     phase 2). From there Create Listing works as before: Check with Amazon → approve is still the ONLY way anything is sent.
 * (9 Dec 2026) THE MIX: Fetch says how each ASIN went (read / not found on amazon.com / Amazon busy → Retry; one read is enough), reads
 *   every attribute, Item Highlights and the number of pictures; the product type most of them use picks the template. ✨ Mix writes from
 *   the best points of all of them (its cost shown before the click, the month's limit kept) — or Prepare from our rules. Their brand names
 *   are taken out (marked), no sentence of ours is the same as or close to one of theirs (rewritten, else our rules' sentence), the search
 *   terms take their words after ours, the attributes most of them agree on are taken (they differ → the person picks), a side-by-side
 *   comparison shows where each point came from, and every option can be changed before Use selected (section 3b).
 * State lives in CL.cn (create-listing.js CL — so the draft keeps it). Every name starts with cn / CN. */

const CN_MAX = 5;                       // competitor ASINs at most
const CN_COPY_RUN = 8;                  // a run of this many words a competitor also has = copied
const CN_BULLETS = 7, CN_TITLES = 3, CN_BMAX_DEF = 5, CN_HL_MAX = 125;
// (2 Dec 2026) the bullet maximum of a product type when Amazon's schema could not be read (it wins when it is read)
const CN_BMAX_PT = { TABLECLOTH: 7 };
const CN_HL_ATTR = 'title_differentiation';      // Item Highlights (season-planner.js SP_HL_ATTR)
const CN_PRINT_DEF = 'Hand Block Print';
// The competitor attributes shown on the cards (Catalog Items names, the first that holds a value)
const CN_ATTRS = [['material', 'Material', ['material', 'fabric_type']], ['size', 'Size', ['size', 'item_length_width']], ['shape', 'Shape', ['item_shape']],
  ['colour', 'Colour', ['color']], ['pattern', 'Pattern', ['pattern', 'pattern_name']], ['style', 'Style', ['style', 'style_name']], ['theme', 'Theme', ['theme']],
  ['care', 'Care', ['care_instructions']], ['weight', 'Weight', ['item_weight']], ['dims', 'Dimensions', ['item_dimensions', 'item_package_dimensions']]];
const CN_STOP = new Set(('a an and or the for with of to in on by at from as is are be this that these those it its your you our we us our all any more most very can will '
  + 'into onto than then so such each every other also just only not no nor but if when while about over under up out off per x inch inches cm '
  + 'set pack pcs pc piece pieces new one two three four five six eight ten').split(/\s+/));

function cnBlank() {
  // (9 Dec 2026) st: each ASIN's read { k: ok | notfound | busy | error, why }; picks: the person's choice per attribute ('' = leave it
  // empty); took: what the competitors put in an empty basics box (shown "from competitors — check it")
  // (9 Dec 2026, 2nd) truth: "What's true for OUR product?" — on: { point key: true } the competitors' points ticked, own: [{ p, on }] ours added
  return { input: '', asins: [], bad: [], comps: [], via: '', fetchedAt: 0, notFound: [], st: {}, picks: {}, took: {}, truth: { on: {}, own: [] },
    basics: { pt: '', product: '', colour: '', size: '', material: '', design: '', print: '', price: '', pack: '' },     // ALL empty: never a default fact
    gen: null, bmax: CN_BMAX_DEF, used: false };
}
// Mode B's state, the SAME objects every time (missing keys filled in place — a reference held across a read never goes stale).
const cnS = () => {
  if (!CL.cn) CL.cn = cnBlank();
  const b = cnBlank();
  Object.keys(b).forEach(k => { if (CL.cn[k] == null) CL.cn[k] = b[k]; });
  Object.keys(b.basics).forEach(k => { if (CL.cn.basics[k] == null) CL.cn.basics[k] = b.basics[k]; });
  return CL.cn;
};
const cnOn = () => CL.mode === 'new';
const cnEsc = s => (typeof clEsc === 'function' ? clEsc(s) : String(s == null ? '' : s).replace(/[<>&"]/g, ch => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[ch])));
const cnCaps = s => (typeof lrCaps === 'function' ? lrCaps(s) : String(s || '').replace(/\s+/g, ' ').trim().replace(/\b[a-z]/g, ch => ch.toUpperCase()));
const cnLine = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
// A pattern / design name in title case: "MariGold" → "Marigold", "kashmiri saffron" → "Kashmiri Saffron"; a short all-capital word or one with a
// number stays as typed ("CPC", "B12")
const cnName = s => cnLine(s).split(' ').map(w => (/\d/.test(w) || (/^[A-Z]{2,4}$/.test(w)) ? w : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())).join(' ');
/* ----- rules mode (no AI yet): the description and search words from the facts we have ----- */
// What each of our products is for — the category's own use, not a claim about this piece (search words and the description's use sentence)
const CN_USE = [
  [/table\s*cloth/i, { says: 'for the dining table, the kitchen table, everyday meals, dinner parties and holiday gatherings', words: ['table cover', 'dining table', 'kitchen', 'dinner party', 'holiday', 'farmhouse', 'tablecloths'] }],
  [/napkin/i, { says: 'for everyday meals, dinner parties and holiday tables', words: ['dinner napkins', 'cloth napkins', 'dining', 'party', 'holiday', 'table setting'] }],
  [/runner/i, { says: 'for the dining table, a sideboard or a console table', words: ['table runner', 'dining table', 'sideboard', 'party', 'holiday', 'farmhouse'] }],
  [/placemat|place mat/i, { says: 'for everyday meals and dinner parties', words: ['place mats', 'dining table', 'kitchen', 'party', 'table setting'] }],
  [/pillow|cushion/i, { says: 'for the sofa, a bed or an armchair', words: ['throw pillow cover', 'cushion cover', 'sofa', 'couch', 'bedroom', 'living room'] }],
];
const cnUseOf = prod => (CN_USE.find(([re]) => re.test(prod)) || [null, { says: '', words: [] }])[1];
// Words a search term never needs: care-label and filler words, a number alone, "100%"
const CN_KW_DROP = /^(bleach|care|dry|low|machine|wash|washable|washing|iron|ironing|tumble|hand|cold|warm|gentle|cycle|do|not|non|only|100%?|\d+(\.\d+)?%?|inch|inches|in|cm|size|pcs|piece|pieces|pack|of|and|or|for|with|the|a|an|by|to|on|is|are)$/i;
/** The search words, rules mode: use / occasion / style words first, then what most competitors write; never a care or filler word, never a
 *  word the title already has (Amazon indexes the title), our brand once, no other brand — and within Amazon's byte limit (cnFix → aiKwClean). */
// (2 Dec 2026) weak words: never in our search terms (enhances, charm); design / decor only inside a phrase ("home decor"), never alone
const CN_KW_WEAK = /^(enhances?|enhancing|charms?|charming)$/i, CN_KW_ALONE = /^(designs?|decor|décor|decorative)$/i;
function cnRulesKw(fx, prod, extra, titleText) {
  const inTitle = new Set(String(titleText || '').toLowerCase().split(/[^a-z0-9%]+/).filter(Boolean));
  const brandWords = new Set(String(fx.F.brand || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));
  const seen = new Set(), out = [];
  const add = phrase => {
    const words = String(phrase || '').toLowerCase().split(/[^a-z0-9%&-]+/).filter(Boolean).filter(w => !CN_KW_DROP.test(w) && !CN_KW_WEAK.test(w) && !inTitle.has(w) && !brandWords.has(w) && !seen.has(w));
    if (!words.length || words.every(w => CN_KW_ALONE.test(w))) return;
    words.forEach(w => seen.add(w));
    out.push(words.join(' '));
  };
  cnUseOf(prod).words.forEach(add);
  (extra || []).forEach(add);
  cnCommon(cnS().comps).map(x => x.w).slice(0, 20).forEach(add);
  // our brand once (the title has it already: the search words do not repeat it — lrSuggestWords keeps our brands as its rules say)
  return out.join(' ');
}
// The facts' description, 200+ characters, nothing invented: colour, pattern, print, size, shape, material, care (only when known), the
// category's use, a brand line.
function cnRulesDesc(fx, o) {
  const parts = [];
  const lead = `${o.colour ? o.colour + ' ' : ''}${o.prod}${o.design ? ` in the ${o.design} pattern` : ''}${o.print ? `, ${o.print.toLowerCase()}` : ''}.`;
  parts.push(lead.charAt(0).toUpperCase() + lead.slice(1));
  if (o.size) parts.push(`Size ${o.size}${o.shape ? `, ${o.shape.toLowerCase()}` : ''}${o.mat ? `; made of ${o.mat.toLowerCase()}` : ''}.`);
  else if (o.mat) parts.push(`Made of ${o.mat.toLowerCase()}.`);
  if (/block/i.test(o.print || '')) parts.push('Each piece is printed by hand with carved wooden blocks, so small differences in the print are part of its character.');
  const use = cnUseOf(o.prod).says;
  if (use) parts.push(`A ${o.shape ? o.shape.toLowerCase() + ' ' : ''}${o.prod.toLowerCase()} ${use}.`);
  if (o.care) parts.push(`Care: ${o.care.replace(/\.$/, '')}.`);
  if (fx.F.brand) parts.push(`From ${cnBrandFull(fx.F.brand)}${/block/i.test(o.print || '') ? ', hand block printed home textiles' : ''}.`);
  let d = parts.join(' ');
  if (d.length < 200 && o.colour) d += ` Colours may look a little different on screens${/block/i.test(o.print || '') ? ', and hand printing makes every piece its own' : ''}.`;
  if (d.length < 200 && o.size) d += ' Check the measurements of your table or room before you order, so it fits the way you want.';
  return d;
}
// (2 Dec 2026) The brand as a sentence names it: CPC → Cotton Print Club (the title and the Brand column keep the brand's own value).
const cnBrandFull = b => (/^cpc$/i.test(String(b || '').trim()) ? 'Cotton Print Club' : String(b || '').trim());
// The care instructions we know (the family's own attribute on Amazon, or typed) — never guessed
const cnCareOf = () => { try { const a = typeof ffAttrPlain === 'function' ? ffAttrPlain() : {}; return cnLine((CL.fields || {}).care_instructions || a.care_instructions || cnS().basics.care || ''); } catch (e) { return ''; } };

/* ============================================================================================
 * 1. PASTE — ASINs or Amazon links
 * ============================================================================================ */
// An ASIN (B0 + 8) or a 10-character ISBN-style ASIN.
const CN_ASIN_RE = /^(?:B0[A-Z0-9]{8}|\d{9}[\dX])$/;
/** The ASINs in pasted text: links (amazon.com/…/dp/ASIN, /gp/product/ASIN, /gp/aw/d/ASIN, ?asin=…) or bare ASINs, each once, in order.
 *  → { asins (≤ CN_MAX), bad (what is not an ASIN or an Amazon link with one), over (how many beyond CN_MAX) }. */
function cnParse(text) {
  const asins = [], bad = [];
  String(text || '').split(/[\s,;|]+/).map(t => t.trim()).filter(Boolean).forEach(tok => {
    let a = '';
    if (/^(https?:\/\/|www\.|amazon\.|smile\.amazon|a\.co\/)/i.test(tok) || /amazon\.[a-z.]+\//i.test(tok)) {
      if (!/amazon\.[a-z.]+/i.test(tok)) { bad.push(tok); return; }
      const m = tok.match(/\/(?:dp|gp\/product|gp\/aw\/d|exec\/obidos\/ASIN|o\/ASIN|product)\/([A-Z0-9]{10})(?=[/?#&]|$)/i) || tok.match(/[?&]asin=([A-Z0-9]{10})(?=[&#]|$)/i);
      a = m ? m[1].toUpperCase() : '';
    } else a = tok.toUpperCase();
    if (!a || !CN_ASIN_RE.test(a)) { bad.push(tok); return; }
    if (!asins.includes(a)) asins.push(a);
  });
  return { asins: asins.slice(0, CN_MAX), bad, over: Math.max(0, asins.length - CN_MAX) };
}

/* ============================================================================================
 * 2. FETCH — read-only
 * ============================================================================================ */
// One attribute's value as text: "Cotton", "60 x 90 inches", "1.2 pounds".
function cnAttrText(v) {
  const e = Array.isArray(v) ? v[0] : v;
  if (e == null) return '';
  if (typeof e !== 'object') return String(e);
  if (e.value != null && typeof e.value !== 'object') return String(e.value) + (e.unit ? ' ' + String(e.unit).replace(/_/g, ' ') : '');
  const dims = ['length', 'width', 'height'].map(k => e[k]).filter(d => d && d.value != null);
  if (dims.length) return dims.map(d => d.value).join(' x ') + (dims[0].unit ? ' ' + String(dims[0].unit).replace(/_/g, ' ') : '');
  return '';
}
/** One competitor in Sellora's shape from a Catalog Items answer (?lfix=comp item, or a ?lfix=cat item). Missing data is said, never guessed. */
function cnCompOf(it, via) {
  const A = (it && it.attributes) || {};
  const one = k => cnAttrText(A[k]);
  const attrs = {};
  CN_ATTRS.forEach(([k, , names]) => { const v = names.map(one).find(Boolean); if (v) attrs[k] = cnLine(v).slice(0, 80); });
  const bullets = (A.bullet_point || []).map(x => cnLine(x && x.value)).filter(Boolean).slice(0, 10);
  // (9 Dec 2026) the weight and dimensions Amazon's catalogue measures (the backend update's "dimensions"), when the attributes have none
  const dm = it.dims || {}, dv = x => (x && x.value != null ? `${x.value}${x.unit ? ' ' + String(x.unit).replace(/_/g, ' ') : ''}` : '');
  if (!attrs.weight && dv(dm.weight)) attrs.weight = dv(dm.weight);
  if (!attrs.dims && dm.length && dm.width) attrs.dims = [dm.length, dm.width, dm.height].filter(x => x && x.value != null).map(x => x.value).join(' x ') + (dm.length.unit ? ' ' + String(dm.length.unit).replace(/_/g, ' ') : '');
  const c = { asin: String(it.asin || '').toUpperCase(), title: cnLine(it.title || one('item_name')).slice(0, 300), brand: cnLine(it.brand || one('brand')).slice(0, 80),
    pt: String(it.pt || '').toUpperCase(), browse: cnLine(it.browse || ''), path: cnLine(it.path || ''), rank: it.rank && it.rank.r > 0 ? { r: Number(it.rank.r), c: String(it.rank.c || '') } : null,
    price: Number(it.price) > 0 ? Number(it.price) : 0, bullets, desc: cnLine(one('product_description')).slice(0, 1500), itk: one('item_type_keyword'), attrs, via,
    // (9 Dec 2026) Item Highlights, the model name (shown, never taken), the count, the number of pictures (null = not read), and every
    // attribute: its words (all — the votes) and Amazon's own value (raw — the flat file's column by column)
    hl: cnLine(one('title_differentiation') || it.hl || '').slice(0, 300), model: cnLine(one('model_name')).slice(0, 80),
    count: cnLine(one('number_of_items') || one('unit_count') || one('item_package_quantity')).slice(0, 30),
    imgN: it.imgN != null && Number.isFinite(Number(it.imgN)) ? Number(it.imgN) : cnImgCount(A), all: {}, raw: {} };
  Object.keys(A).forEach(k => {
    if (/^(bullet_point|product_description|item_name|generic_keyword)$/.test(k) || /image|locator/.test(k)) return;
    const t = cnLine(cnAttrText(A[k])).slice(0, 120);
    if (t) c.all[k] = t;
    try { c.raw[k] = JSON.parse(JSON.stringify((A[k] || []).slice(0, 3))); } catch (e) { /* not kept */ }
  });
  c.missing = [!c.title && 'title', !bullets.length && 'bullet points', !c.pt && 'product type', !c.rank && 'sales rank', !c.price && 'price', !(c.browse || c.path) && 'category']
    .filter(Boolean);
  return c;
}
// The pictures an answer names (the read before the backend update has the image locators among its attributes) — null: not read
function cnImgCount(A) {
  const keys = Object.keys(A || {}).filter(k => /^(main|other)_product_image_locator/.test(k) || /^(main|other)_image/.test(k));
  return keys.length ? keys.reduce((n, k) => n + ((A[k] || []).length || 0), 0) : null;
}
/* (9 Dec 2026) FETCH, ONE ASIN AT A TIME WHEN IT MUST: the pasted ASINs in one read (?lfix=comp; the backend before its update: ?lfix=cat);
 * when that read fails (Amazon busy, an error), each ASIN on its own — so a wrong ASIN, one not on amazon.com or a busy moment never stops
 * the others. Each ASIN says how it went (cnS().st); one read competitor is enough to go on. A retry reads only the failed ones. */
const CN_MARKET = 'amazon.com';                  // our account's marketplace (ATVPDKIKX0DER)
const CN = { gapMs: 700 };                       // between one-ASIN reads (Catalog Items allows about 2 a second)
const cnSleep = ms => new Promise(res => setTimeout(res, ms));
async function cnRead(kind, asins) {
  // the two read-only routes written out (never a route from a variable): ?lfix=comp, else ?lfix=cat
  const q = asins.join(',');
  try { return (await (kind === 'cat' ? baCall({ lfix: 'cat', brand: CL.brand, asins: q }) : baCall({ lfix: 'comp', brand: CL.brand, asins: q }))) || { ok: false, error: 'no answer' }; }
  catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
}
const cnReadOk = r => !!(r && r.ok && Array.isArray(r.items));
const cnWhy = r => String((r && (r.error || r.reason)) || 'no answer').slice(0, 200);
// Amazon busy: throttled (429), down for a moment (5xx), timed out
const cnBusy = r => !!r && (Number(r.status) === 429 || Number(r.status) >= 500 || /\b(429|500|502|503|504)\b|quota|throttl|too many requests|busy|timed? ?out|try again/i.test(cnWhy(r)));
/** Fetch (a click): the pasted ASINs, READ-ONLY. o.only: the ASINs to read again (Retry); the others keep what was read. */
async function cnFetch(o) {
  o = o || {};
  const s = cnS();
  const p = cnParse(s.input);
  Object.assign(s, { asins: p.asins, bad: p.bad });
  if (!p.asins.length) { CL.msg = 'Paste 1 to 5 competitor ASINs or Amazon links first.'; clDraw(); return null; }
  if (typeof baCall !== 'function') return null;
  const only = Array.isArray(o.only) ? o.only.filter(a => p.asins.includes(a)) : null;
  const want = only && only.length ? only : p.asins;
  CL.busy = 'cnfetch'; CL.msg = `Reading ${want.length} competitor listing${want.length === 1 ? '' : 's'} from ${CN_MARKET} (read-only)…`; clDraw();
  const got = new Map(), st = {};
  const take = (r, kind) => (r.items || []).forEach(it => { const a = String(it.asin || '').toUpperCase(); if (want.includes(a) && !got.has(a)) got.set(a, { it, via: kind }); });
  // 1 all of them in one read
  const r1 = await cnRead('comp', want);
  const compMissing = !cnReadOk(r1) && !cnBusy(r1);            // a backend before its update: no ?lfix=comp
  let r = r1, kind = 'comp';
  if (!cnReadOk(r1)) { r = await cnRead('cat', want); kind = 'cat'; }
  if (cnReadOk(r)) { take(r, kind); want.forEach(a => { st[a] = got.has(a) ? { k: 'ok' } : { k: 'notfound' }; }); }
  else {
    // 2 that read failed: each ASIN on its own
    for (let i = 0; i < want.length; i++) {
      const a = want[i];
      if (i && CN.gapMs) await cnSleep(CN.gapMs);
      let ra = compMissing ? null : await cnRead('comp', [a]), ka = 'comp';
      if (!cnReadOk(ra)) { const rc = await cnRead('cat', [a]); if (cnReadOk(rc) || !ra) { ra = rc; ka = 'cat'; } }
      if (cnReadOk(ra)) { take(ra, ka); st[a] = got.has(a) ? { k: 'ok' } : { k: 'notfound' }; }
      else st[a] = { k: cnBusy(ra) ? 'busy' : 'error', why: cnWhy(ra) };
    }
  }
  CL.busy = '';
  // the competitors in the order pasted: the ones read now, and (a retry) the ones read before
  const old = new Map((s.comps || []).map(c => [c.asin, c]));
  s.comps = p.asins.map(a => (got.has(a) ? cnCompOf(got.get(a).it, got.get(a).via) : only && !want.includes(a) ? old.get(a) : null)).filter(Boolean);
  s.st = Object.assign({}, only ? s.st || {} : {}, st);
  Object.keys(s.st).forEach(a => { if (!p.asins.includes(a)) delete s.st[a]; });
  s.notFound = p.asins.filter(a => (s.st[a] || {}).k === 'notfound');
  const failed = p.asins.filter(a => /busy|error/.test((s.st[a] || {}).k || ''));
  s.via = s.comps.some(c => c.via === 'comp') ? 'comp' : s.comps.length ? 'cat' : '';
  s.fetchedAt = Date.now(); s.gen = null; s.used = false;
  CN_MEMO.clear(); CN_X.clear();
  if (typeof FF !== 'undefined' && FF.memo) { FF.memo.k = ''; if (FF.cmemo) FF.cmemo.clear(); }
  if (!s.comps.length) {
    CL.msg = `Could not read them from Amazon: ${failed.length ? s.st[failed[0]].why || 'no answer' : `not found on ${CN_MARKET}`}`;
    if (typeof clDraftSoon === 'function') clDraftSoon();
    clDraw();
    return null;
  }
  // the product type: the one most of them use (the wizard: the saved template of that type is chosen when none is yet)
  const pv = cnPtVote(s.comps), g = pv.pt;
  s.ptNote = '';
  let tplSay = '';
  if (typeof cwDraw === 'function' && typeof CL_WIZARD !== 'undefined' && CL_WIZARD && CL.view !== 'single') {
    if (g && !CL.pt && typeof cwPtChange === 'function') {
      cwPtChange(g);
      if (typeof ffTemplateLoad === 'function') { let t = null; try { t = await ffTemplateLoad(g); } catch (e) { t = null; } tplSay = t ? ` The saved ${g} template is chosen.` : ` Upload Amazon's ${g} template in step 1.`; }
    } else if (g && CL.pt && g !== String(CL.pt).toUpperCase()) s.ptNote = `Most of these competitors are ${g} (${pv.n} of ${pv.of}); your template is ${CL.pt}.`;
  } else if (g && g !== s.basics.pt) {
    if (s.basics.pt && typeof cwPtChange === 'function') cwPtChange(g);       // another product: its old colour, size and text go
    s.basics.pt = g; if (!s.basics.product) s.basics.product = cnProductOf(g);
  }
  cnTakeBasics();
  const bad = p.asins.filter(a => (s.st[a] || {}).k && s.st[a].k !== 'ok');
  CL.msg = `Read ${s.comps.length} of ${p.asins.length} from ${CN_MARKET}${bad.length ? ` — ${bad.map(a => `${a} ${cnStWord(s.st[a])}`).join(', ')}` : ''}.${g ? ` Product type: ${g} (${pv.n} of ${pv.of}).` : ''}${tplSay}`
    + (s.via === 'cat' ? ' Sales rank, price, product type and pictures need the backend update — title, bullets and attributes are read.' : '');
  if (typeof clDraftSoon === 'function') clDraftSoon();
  clDraw();
  return s.comps;
}
// An ASIN's read in words
const cnStWord = x => (!x ? '' : x.k === 'ok' ? 'read' : x.k === 'notfound' ? `not found on ${CN_MARKET}` : x.k === 'busy' ? 'Amazon busy — try again' : `could not be read (${x.why || 'error'})`);
// The product types of our own listings with that item type keyword (the ListingMatch cache) — for a competitor read without its product type.
function cnPtOfItk(itk) {
  if (!itk || typeof lmGet !== 'function') return '';
  const n = {};
  ['SP', 'CPC'].forEach(b => ((typeof HEALTH !== 'undefined' && HEALTH[b] && HEALTH[b].rows) || []).forEach(r => {
    const m = lmGet(r.sku, b);
    if (m && m.pt && String(m.itk || '').toLowerCase() === String(itk).toLowerCase()) n[m.pt] = (n[m.pt] || 0) + 1;
  }));
  return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || '';
}
/** The competitors' most common product type (ties: the first one's); read without one → ours for their item type keyword. */
const cnPtGuess = comps => cnPtVote(comps).pt;
// …with how many use it: { pt, n, of }
function cnPtVote(comps) {
  const n = {};
  (comps || []).forEach(c => { const pt = c.pt || cnPtOfItk(c.itk); if (pt) n[pt] = (n[pt] || 0) + 1; });
  const pt = Object.keys(n).sort((a, b) => n[b] - n[a])[0] || '';
  return { pt, n: pt ? n[pt] : 0, of: (comps || []).length };
}
// TABLECLOTH → Tablecloth, TABLE_RUNNER → Table Runner (the word in our title; editable)
const cnProductOf = pt => cnCaps(String(pt || '').toLowerCase().replace(/_/g, ' '));
// Our product types (the ListingMatch cache), for the product type box's list.
function cnOurPts() {
  if (typeof lmGet !== 'function') return [];
  const set = new Set();
  ['SP', 'CPC'].forEach(b => ((typeof HEALTH !== 'undefined' && HEALTH[b] && HEALTH[b].rows) || []).forEach(r => { const m = lmGet(r.sku, b); if (m && m.pt) set.add(m.pt); }));
  return [...set].sort();
}
/** COMMON WORDS: the words at least half of the competitors use (at least 2 of them) in their titles and bullets — no brand names (theirs,
 *  the IP Guard's list, the data's other brands, ours), no small words, no numbers, no ASINs. → [{ w, n }] most used first. */
function cnCommon(comps) {
  comps = comps || [];
  if (comps.length < 2) return [];
  const brandKeys = new Set();
  const addBrand = s => String(s || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 1).forEach(w => brandKeys.add(w));
  comps.forEach(c => addBrand(c.brand));
  try { if (typeof lrAllow === 'function' && typeof lrWords === 'function') lrWords(lrAllow((typeof LR !== 'undefined' && LR) || LR_DEFAULT).otherBrands).forEach(addBrand); } catch (e) { /* the list alone */ }
  try { if (typeof kwOthers === 'function') kwOthers((typeof LR !== 'undefined' && LR) || LR_DEFAULT).forEach(addBrand); } catch (e) { /* none */ }
  ['ridhi', 'cpc', 'whimsical', 'corner', 'cotton print club'].forEach(addBrand);
  brandKeys.delete('cotton'); brandKeys.delete('print');           // "Cotton Print Club" is ours; cotton / print are product words
  const key = w => w.replace(/(?<=\w{3})(?:ies)$/, 'y').replace(/(?<=\w{3})(?:es|s)$/, '');
  const per = new Map(), form = new Map();
  comps.forEach(c => {
    const seen = new Set();
    [c.title].concat(c.bullets || []).join(' ').toLowerCase().split(/[^\p{L}\p{N}'-]+/u).forEach(w0 => {
      const w = w0.replace(/^['-]+|['-]+$/g, '');
      if (w.length < 3 || /\d/.test(w) || CN_STOP.has(w) || brandKeys.has(w) || CN_ASIN_RE.test(w.toUpperCase())) return;
      const k = key(w);
      if (seen.has(k)) return;
      seen.add(k);
      per.set(k, (per.get(k) || 0) + 1);
      const f = form.get(k) || {}; f[w] = (f[w] || 0) + 1; form.set(k, f);
    });
  });
  const need = Math.max(2, Math.ceil(comps.length / 2));
  return [...per.entries()].filter(([, n]) => n >= need).map(([k, n]) => { const f = form.get(k); return { w: Object.keys(f).sort((a, b) => f[b] - f[a])[0], n }; })
    .sort((a, b) => b.n - a.n || a.w.localeCompare(b.w)).slice(0, 30);
}

/* ============================================================================================
 * 3. OUR FACTS, AND THE RULES' VIEW OF THE NEW LISTING
 * ============================================================================================ */
/** The typed basics as Create Listing's own (colour, size, product type) while fn runs — the shared rules (clCtx, aiCheck) judge the new
 *  listing exactly as the clone's would be judged — then put back. */
function cnWith(fn) {
  const b = cnS().basics;
  const keys = ['colour', 'size', 'pt', 'title', 'sku', 'src', 'srcTitle', 'srcColour', 'srcSize', 'bullets', 'desc', 'kw'];
  const was = {};
  keys.forEach(k => { was[k] = CL[k]; });
  Object.assign(CL, { colour: cnLine(b.colour), size: cnSize(b.size), pt: String(b.pt || '').toUpperCase(), src: '', srcTitle: '', srcColour: '', srcSize: '', title: '', bullets: ['', '', '', '', ''], desc: '', kw: '' });
  try { return fn(); } finally { Object.assign(CL, was); }
}
// The typed size, exactly as typed (2 Dec 2026 — no size order / format rule: 60x90 stays 60x90, "×" stays "×").
const cnSize = s => cnLine(s);
/* ----- HOUSE STYLE ONLY WHERE IT FITS (30 Nov 2026) -----
 * "Hand Block Print", the shape from the size, "Inch" and pattern names are OUR TEXTILES' style (tablecloth, runner, napkin, placemat,
 * cushion / pillow cover, quilt, bedding, bag…). Any other product (a moisture absorber — DEHUMIDIFIER) gets only its own facts: what the
 * person typed, with the competitors' real facts offered (size in oz / ml, pack count, material) — never invented, never a textile word. */
// (5 Dec 2026) + our seasonal / home textiles: TREE_SKIRT (99 Ridhi listings fell to the facts-only writer), STOCKING, the tissue box cover,
// basket liners, tea cosies, pot holders, oven mitts, table mats, doilies
const CN_TEXTILE_RE = /(TABLECLOTH|TABLE_?RUNNER|RUNNER|NAPKIN|PLACE_?MAT|PILLOW|CUSHION|SHAM|QUILT|BEDDING|BEDSPREAD|COVERLET|BLANKET|THROW|COMFORTER|DUVET|BED_?SHEET|SHEET_SET|CURTAIN|TOWEL|APRON|TOTE|HANDBAG|BAG|POUCH|TEXTILE|TABLE_COVER|COASTER|TREE_?SKIRT|STOCKING|TISSUE|BASKET_?LINER|LINER|TEA_?CO[SZ]Y|POT_?HOLDER|OVEN_?MITT|TABLE_?MAT|DOILY|DOILIES|BUNTING|BANNER)/;
const cnTextile = pt => CN_TEXTILE_RE.test(String(pt || '').toUpperCase());
/* (5 Dec 2026) THE RICH WRITER (listing-copy.js) for every type we have listed (either account) or a Reference ASIN is set for — the plain
 * facts-only writer (cnRulesOther) only for a product that is not ours to style: never listed, not a home textile, no reference. */
const cnRich = pt => cnTextile(pt) || (typeof cpyRefOn === 'function' && cpyRefOn()) || (typeof cqOwnN === 'function' && cqOwnN(pt) > 0);
// "10" → "Pack of 10"; anything else as typed.
const cnPackText = p => { const t = cnLine(p); return /^\d+$/.test(t) ? `Pack of ${t}` : t; };
const CN_UNIT_RE = /(\d+(?:\.\d+)?)\s*(fl\.?\s?oz|oz|ounces?|ml|millilit(?:er|re)s?|lit(?:er|re)s?|l|lbs?|pounds?|kg|g|grams?|gallons?|gal)\b/i;
const CN_PACK_RE = /\bpack of (\d+)\b|\b(\d+)[\s-]?(?:pack|count|pcs|pieces|ct)\b/i;
/** The competitors' real facts, offered (never filled in by themselves): { size: { v, n: '2 of 3' }, pack, material } — the most common value. */
function cnSuggest(comps) {
  comps = comps || [];
  const top = vals => { const n = {}; vals.filter(Boolean).forEach(v => { n[v] = (n[v] || 0) + 1; }); const k = Object.keys(n).sort((a, b) => n[b] - n[a])[0]; return k ? { v: k, n: `${n[k]} of ${comps.length}` } : null; };
  const unit = m => { const u = m[2].toLowerCase().replace(/\s+/g, ' '); return `${m[1]} ${/^fl/.test(u) ? 'fl oz' : /^(oz|ounce)/.test(u) ? 'oz' : /^(ml|milli)/.test(u) ? 'ml' : /^(l|lit)/.test(u) ? 'L' : /^(lb|pound)/.test(u) ? 'lb' : /^kg/.test(u) ? 'kg' : /^(g|gram)/.test(u) ? 'g' : 'gallon'}`; };
  return {
    size: top(comps.map(c => { const m = String(c.attrs.size || '').match(CN_UNIT_RE) || String(c.title || '').match(CN_UNIT_RE); return m ? unit(m) : ''; })),
    pack: top(comps.map(c => { const m = String(c.title || '').match(CN_PACK_RE); return m ? `Pack of ${m[1] || m[2]}` : ''; })),
    material: top(comps.map(c => (c.attrs.material ? cnCaps(String(c.attrs.material).toLowerCase()) : ''))),
  };
}
/** The facts still unknown (said in red as "fill this" — never guessed). */
function cnMissing() {
  const b = cnS().basics, textile = cnTextile(b.pt || CL.pt);
  return [!cnLine(b.product) && 'product name', !cnLine(b.size) && 'size', !textile && !cnLine(b.material) && 'material', textile && !cnLine(b.colour) && 'colour'].filter(Boolean);
}
/** Words of OUR TEXTILE style in a text about another product (they are never facts of it): ['says “Hand Block Print”…']. */
function cnLeaks(text) {
  const b = cnS().basics;
  if (cnTextile(b.pt || CL.pt)) return [];
  const t = Array.isArray(text) ? text.join(' ') : String(text || '');
  const typed = [b.print, b.material, b.size, b.design, b.product, b.colour, b.pack].join(' ').toLowerCase();
  const out = [];
  const hit = (re, word, why) => { const m = t.match(re); if (m && !typed.includes(m[0].toLowerCase().replace(/[\s-]+/g, ' ').trim())) out.push(`says “${m[0]}” — ${why}`); };
  if (!/block/.test(typed)) hit(/hand[\s-]*block[\s-]*print(?:ed|ing)?|block[\s-]*print(?:ed|ing)?/i, '', 'not a fact of this product');
  if (!/\binch|"/.test(typed)) hit(/\binch(?:es)?\b/i, '', `the size is ${cnLine(b.size) || 'not given'}`);
  hit(/\b(?:cotton|linen|polyester|silk|wool|jute)\b/i, '', `the material is ${cnLine(b.material) || 'not given'}`);
  hit(/\b(?:square|rectangle|rectangular|oblong|oval)\b/i, '', 'no shape was given');
  return out;
}
/** The title facts of the new listing (listing-ai.js aiTitleFacts: the shape the size says, the size as typed) and OUR
 *  title in our order: Brand · Colour · Hand Block Print · Shape · Product · Size Inch. → { c, F, keep } (keep = its protected words). */
function cnFacts() {
  const b = cnS().basics;
  return cnWith(() => {
    const c = typeof clCtx === 'function' ? clCtx() : { brand: CL.brand, sku: 'NEW-SKU', cfg: (typeof LR !== 'undefined' && LR) || LR_DEFAULT, facts: {}, now: { title: '', bullets: [], desc: '', kw: '', hl: [] } };
    let F = null;
    try { F = typeof aiTitleFacts === 'function' ? aiTitleFacts(c, { colour: CL.colour, size: CL.size, srcTitle: '', srcColour: '', srcSize: '' }) : null; } catch (e) { F = null; }
    F = F || { brand: '', colour: CL.colour, size: CL.size, nums: [], shape: '', round: false, fmt: '', sep: 'x', order: '', old: { colour: '', size: '', shape: '' }, famShape: false };
    if (CL.brandName) F.brand = CL.brandName;     // the brand chosen in the basics (Ridhi / Whimsical Corner / CPC)
    if (!F.brand) { try { F.brand = typeof lrBrandName === 'function' ? lrBrandName({ brand: CL.brand }, c.cfg) : ''; } catch (e) { F.brand = ''; } }
    // (5 Dec 2026) the product as our listings of the type write it ("Christmas Tree Skirt", "Cloth Napkins"), create-quality.js
    const product = (typeof cqProductFor === 'function' ? cqProductFor(b.pt || CL.pt, cnLine(b.product)) : '') || cnLine(b.product) || cnProductOf(b.pt);
    F.textile = cnRich(b.pt || CL.pt);
    if (F.textile) {
      // "Hand Block Print" by itself only where it is ours: one of our textiles, or our listings of the type say it
      // (5 Dec 2026, print method) how it is made (Step 2), as our titles of the brand + type spell it — only when 30 %+ of them name a
      // method (or the reference's / our house title order has one); not answered: none (print-method.js)
      let fmPrint = false;
      try { const fw = typeof cpyFmtFor === 'function' ? cpyFmtFor({ pt: b.pt || CL.pt }).write : null; fmPrint = !!(fw && fw.title && (fw.title.order || []).includes('print')); } catch (e) { fmPrint = false; }
      F.print = typeof pmTitleWord === 'function' ? pmTitleWord(b.pt || CL.pt, { fmtPrint: fmPrint }) : cnLine(b.print) || (cnTextile(b.pt || CL.pt) || (typeof cqPrintOurs === 'function' && cqPrintOurs(b.pt || CL.pt)) ? CN_PRINT_DEF : '');
      // (5 Dec 2026) the colour as our listings / the reference write it: a name, the mix phrase ("Mix Random"), or none at all; a set "Set of 8"
      if (typeof cqTitleColour === 'function') F.colour = cqTitleColour(b.pt || CL.pt, F.colour);
      F.pack = typeof cqTitleSet === 'function' ? cqTitleSet(b.pt || CL.pt) : '';
      // (4 Dec 2026, format) a type whose listings / template use no shape (a tote bag): no shape word (listing-copy.js cpyFmtFor)
      try { if (typeof cpyFmtFor === 'function' && !cpyFmtFor({ pt: b.pt || CL.pt }).shapeOk) F.shape = ''; } catch (e) { /* as before */ }
      F.order = [F.brand, cnCaps(F.colour), F.print, F.shape, product, F.fmt || cnLine(CL.size), F.pack].filter(Boolean).join(' ').replace(/\s{2,}/g, ' ').trim();
      // …and only while the title stays within 75 (5 Dec 2026, print method)
      if (F.print && F.order.length > 75) { const o2 = [F.brand, cnCaps(F.colour), F.shape, product, F.fmt || cnLine(CL.size), F.pack].filter(Boolean).join(' ').replace(/\s{2,}/g, ' ').trim(); if (o2.length <= 75) { F.order = o2; F.print = ''; } }
      F.famShape = !!F.shape;                     // our format always writes the shape: a missing one is put back before the product
    } else {
      // any other product: Brand · key facts · Product · Size (its own unit), Pack — no shape, no Inch, no print unless typed
      const size = cnLine(b.size), pack = cnPackText(b.pack);
      Object.assign(F, { shape: '', fmt: '', nums: [], round: false, famShape: false, size, print: cnLine(b.print), old: { colour: '', size: '', shape: '' } });
      F.order = [F.brand, cnCaps(b.material), cnCaps(b.colour), F.print, cnName(b.design), product].filter(Boolean).join(' ') + (size ? ' ' + size : '') + (pack ? (size ? ', ' : ' ') + pack : '');
      F.order = F.order.replace(/\s{2,}/g, ' ').trim();
    }
    F.product = product;
    c.facts = Object.assign({}, c.facts || {}, { product: [product].concat((c.facts && c.facts.product) || []).filter(Boolean) });
    c.now = Object.assign({}, c.now, { title: '' });
    const keep = typeof aiProtected === 'function' ? aiProtected(F.order, 'title', c.facts) : [];
    return { c, F, keep };
  });
}

/* ----- COPIED-PHRASE GUARD: a run of CN_COPY_RUN+ words that a competitor's title, bullets or description also has ----- */
const cnToks = s => String(s || '').toLowerCase().replace(/[’']/g, '').split(/[^\p{L}\p{N}%]+/u).filter(Boolean);
/** → [{ phrase (as the competitor wrote it, words), asin, n (words) }] — the longest copied runs of the text, each once. */
function cnCopied(text, comps, run) {
  run = run || CN_COPY_RUN;
  const t = cnToks(Array.isArray(text) ? text.join(' \u0001 ') : text);
  if (t.length < run) return [];
  const grams = new Map();
  (comps || []).forEach(c => {
    [c.title].concat(c.bullets || [], [c.desc || '']).forEach(src => {
      const w = cnToks(src);
      for (let i = 0; i + run <= w.length; i++) { const g = w.slice(i, i + run).join(' '); if (!grams.has(g)) grams.set(g, c.asin); }
    });
  });
  const out = [];
  for (let i = 0; i + run <= t.length; i++) {
    const g = t.slice(i, i + run).join(' ');
    if (!grams.has(g)) continue;
    let j = i + run;
    while (j < t.length && grams.has(t.slice(j - run + 1, j + 1).join(' '))) j++;
    out.push({ phrase: t.slice(i, j).join(' '), asin: grams.get(g), n: j - i });
    i = j - 1;
  }
  return out;
}
const cnCopiedText = list => list.map(x => `copies ${x.n} words from ${x.asin}: “${x.phrase.length > 80 ? x.phrase.slice(0, 77) + '…' : x.phrase}”`);

/* ============================================================================================
 * 3b. THE MIX (9 Dec 2026) — the best of all the competitors, in our own words
 *   VOTES: each attribute, what most of them say (cnVotes). Most of the competitors read agree → taken, only into an EMPTY box / column,
 *     marked "from competitors (3 of 5)". They differ, or only a few say it → the person picks one (or leaves it empty). Never taken:
 *     their brand, maker, model name, product codes, OUR facts (colour, size, shape, measurements, count, country of origin, safety
 *     answers) and offers. Care and Pattern only when picked (they stay by hand).
 *   BRANDS: each competitor's brand and maker, a name with ™ / ®, the IP Guard's other brands — out of their text before the AI reads
 *     it, and out of ours after, each removal said ("Removed “Bedsure” (B0…'s brand)"); our brands never.
 *   CLOSE: no sentence of ours the same as, or close to, one of theirs (cnClose: the same sentence, 6+ words in a row the same, or 60 %+
 *     of its word pairs theirs) — ✨ rewritten (mix_rewrite, one small question), else our rules' sentence for that place.
 *   POINTS: the selling points they make, each with the ASINs that make it (cnPoints) — for the AI, and the chips under our text.
 *   KEYWORDS: the words of all their titles, bullets and descriptions, most used first, AFTER ours, through our word rules (cnKwTop).
 * ============================================================================================ */
const CN_X = new Map();                              // the mix's memo (votes, brands, points, keywords, fills) — cleared on Fetch / a pick
// …and whenever what it was made from changes: another read, our basics, a pick
const cnSig = () => { const s = cnS(); return `${s.fetchedAt}\u0002${s.comps.length}\u0002${JSON.stringify(s.basics)}\u0002${JSON.stringify(s.picks || {})}\u0002${JSON.stringify(s.truth || {})}`; };
const cnMemo = (k, fn) => { const sig = cnSig(); if (CN_X.sig !== sig) { CN_X.clear(); CN_X.sig = sig; } if (!CN_X.has(k)) CN_X.set(k, fn()); return CN_X.get(k); };
// never taken from a competitor (shown in the comparison only)
const CN_NEVER_RE = /^(brand|brand_name|manufacturer|model_name|model_number|part_number|mfr_part_number|externally_assigned_product_identifier|external_product_id|upc|ean|gtin|isbn|merchant_suggested_asin|item_type_name|color|color_name|colour|size|size_name|item_shape|shape|country_of_origin|item_weight|item_display_weight|item_dimensions|item_display_dimensions|item_package_dimensions|item_package_weight|item_length_width|item_depth_width_height|item_length|item_width|item_height|item_thickness|number_of_items|unit_count|item_package_quantity|number_of_pieces|batteries_required|batteries_included|supplier_declared_dg_hz_regulation|hazmat|ghs|safety_data_sheet_url|warranty_description|manufacturer_contact_information|gpsr_\w+|compliance_\w+)$/;
// taken only when the person picks it (they stay by hand: Care 2 Dec 2026, Pattern 3 Dec 2026)
const CN_PICK_ONLY_RE = /^(care_instructions|pattern|pattern_name|pattern_type)$/;
// not shown at all: the offer, Amazon's own bookkeeping, the text fields (compared on their own rows)
const CN_HIDE_RE = /^(purchasable_offer|list_price|fulfillment_availability|merchant_shipping_group|merchant_release_date|skip_offer|parentage_level|child_parent_sku_relationship|variation_theme|product_site_launch_date|release_date|website_display_group|website_display_group_name|item_classification|browse_classification|is_expiration_dated_product|max_order_quantity|condition_type|map_policy|offering_\w+|gift_options|item_type_keyword|recommended_browse_nodes|bullet_point|product_description|generic_keyword|item_name|title_differentiation)$/;
const cnAttrLabel = k => { const t = String(k || '').replace(/_/g, ' ').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
const cnHasPick = k => Object.prototype.hasOwnProperty.call(cnS().picks || {}, k);
/** What the competitors say, attribute by attribute: Map k → { k, label, list: [{ v, n, asins }] (most first), have, of, win (the value most
 *  of the competitors read agree on, or null), never, pickOnly }. */
function cnVotes() {
  const s = cnS();
  return cnMemo('votes', () => {
    const out = new Map(), of = s.comps.length;
    s.comps.forEach(c => Object.entries(c.all || {}).forEach(([k, t]) => {
      const v = cnLine(t), key = v.toLowerCase();
      if (!key || CN_HIDE_RE.test(k)) return;
      let e = out.get(k);
      if (!e) out.set(k, e = { k, label: cnAttrLabel(k), m: new Map(), have: 0, of, never: CN_NEVER_RE.test(k), pickOnly: CN_PICK_ONLY_RE.test(k) });
      e.have++;
      const x = e.m.get(key) || { v, n: 0, asins: [] };
      x.n++; x.asins.push(c.asin); e.m.set(key, x);
    }));
    out.forEach(e => {
      e.list = [...e.m.values()].sort((a, b) => b.n - a.n || a.v.localeCompare(b.v));
      const top = e.list[0];
      e.win = top && top.n * 2 > of && !(e.list[1] && e.list[1].n === top.n) ? top : null;
      delete e.m;
    });
    return out;
  });
}
// The column's own part of Amazon's value: material#1.value → [0].value, item_weight#1.unit → [0].unit, …#2.value → [1].value
function cnSubOf(name) {
  const bare = (typeof ffBare === 'function' ? ffBare(name) : String(name || '').replace(/\[[^\]]*\]/g, '')).toLowerCase();
  const m = bare.match(/#(\d+)((?:\.[a-z0-9_]+)*)$/);
  return m ? { i: Number(m[1]) || 1, path: m[2].split('.').filter(Boolean) } : { i: 1, path: [] };
}
function cnRawAt(arr, sub) {
  const e = Array.isArray(arr) ? arr[(sub.i || 1) - 1] : null;
  if (e == null) return null;
  if (sub.path.some(p => /^(marketplace_id|language_tag)$/.test(p))) return null;
  let v = e;
  for (const p of sub.path) { v = v && typeof v === 'object' ? v[p] : undefined; if (v === undefined) return null; }
  if (v && typeof v === 'object') v = v.value != null ? v.value : cnAttrText([v]);
  return v == null || typeof v === 'object' ? null : String(v);
}
/** A flat-file column's value from the competitors (step 3, ffOtherVal — only where nothing of ours fills it): the person's pick, else (not
 *  o.picked) the value most of them agree on — in Amazon's list's spelling, never a value the list does not have. → { v, src } or null. */
function cnAttrFill(col, o) {
  o = o || {};
  if (!col || !cnOn()) return null;
  const s = cnS();
  if (!s.comps.length) return null;
  const base = typeof ffBaseOf === 'function' ? ffBaseOf(col.name) : String(col.name || '').toLowerCase().split(/[#.[]/)[0];
  // kept per column object (two templates may have the same column with other lists) until the read, our basics or a pick change
  const sig = cnSig();
  let m = CN_FILL.get(col);
  if (!m || m.sig !== sig) CN_FILL.set(col, m = { sig });
  const mk = o.picked ? 'p' : 'a';
  if (mk in m) return m[mk];
  return (m[mk] = (() => {
    const e = cnVotes().get(base);
    if (!e || e.never) return null;
    let pick = null, src = '';
    if (cnHasPick(base)) {
      const p = s.picks[base];
      if (p === '') return null;                                  // "Leave empty"
      pick = e.list.find(x => x.v === p) || { v: p, n: 0, asins: [] };
      src = 'picked from competitors';
    } else if (!o.picked && !e.pickOnly && e.win) { pick = e.win; src = `from competitors (${e.win.n} of ${e.of})`; }
    if (!pick) return null;
    const sub = cnSubOf(col.name);
    let v = '';
    for (const a of pick.asins) { const c = s.comps.find(x => x.asin === a); const r = c ? cnRawAt(c.raw && c.raw[base], sub) : null; if (r) { v = r; break; } }
    if (!v) v = sub.path.length && !/^value$/.test(sub.path[sub.path.length - 1]) ? '' : pick.v;
    if (!v) return null;
    if (col.valid && col.valid.length) { const p = typeof ffPick === 'function' ? ffPick(col, [v]) : v; if (!col.valid.includes(p)) return null; v = p; }
    return { v, src };
  })());
}
const CN_FILL = new WeakMap();
// In step 2 the person's boxes are the wizard's (cwWb) — else Mode B's own basics
const cnWiz = () => typeof cwWb === 'function' && typeof clWizardOn === 'function' && clWizardOn();
/** After a Fetch: the material most of them agree on goes into an EMPTY material box, marked "from competitors (3 of 4) — check it".
 *  Colour, size, pack and the design are ours: never taken. */
function cnTakeBasics() {
  const s = cnS();
  s.took = {};
  const V = cnVotes();
  const e = ['material', 'fabric_type'].map(k => V.get(k)).find(x => x && x.win);
  if (!e) return null;
  const v = cnCaps(e.win.v.toLowerCase());
  if (cnWiz()) { const wb = cwWb(); if (cnLine(wb.material)) return null; wb.material = v; if (typeof cwSync === 'function') cwSync(); }
  else { if (cnLine(s.basics.material)) return null; s.basics.material = v; }
  s.took.material = { v, n: e.win.n, of: e.of };
  return s.took.material;
}
/** A pick (Attributes from competitors): v = the value, '' = leave it empty; the same pick again = back to what most of them say. */
function cnPick(k, v) {
  const s = cnS();
  if (cnHasPick(k) && s.picks[k] === v) delete s.picks[k];
  else s.picks[k] = v;
  // the material is a box of ours (step 2): a pick fills it, "Leave empty" empties what the competitors put there
  if (/^(material|fabric_type)$/.test(k)) {
    const took = s.took.material, now = cnWiz() ? cwWb().material : s.basics.material;
    const put = x => { if (cnWiz()) { cwWb().material = x; if (typeof cwSync === 'function') cwSync(); } else s.basics.material = x; };
    if (cnHasPick(k) && s.picks[k]) { const nv = cnCaps(s.picks[k].toLowerCase()); put(nv); s.took.material = { v: nv, picked: true }; }
    else if (took && cnLine(now) === took.v) { put(''); delete s.took.material; if (!cnHasPick(k)) cnTakeBasics(); }
  }
  CN_X.clear(); CN_MEMO.clear();
  if (typeof FF !== 'undefined' && FF.memo) { FF.memo.k = ''; if (FF.cmemo) FF.cmemo.clear(); }
  if (typeof clDraftSoon === 'function') clDraftSoon();
  return true;
}

/* ----- BRAND NAMES: theirs out, ours kept ----- */
const CN_OURS = ['Ridhi', 'CPC', 'Cotton Print Club', 'Whimsical Corner', 'The Whimsical Corner'];
const cnBrandKey = s => String(s || '').toLowerCase().replace(/[™®©]/g, '').replace(/[^\p{L}\p{N}&]+/gu, ' ').trim();
// a one-word "brand" that is a plain product word is never taken out (a brand called "Home" or "Linen" would empty our text)
const CN_GENERIC_RE = /^(home|homes|cotton|linen|linens|kitchen|table|decor|basics|essentials|collection|premium|store|shop|studio|living|house|design|designs|craft|crafts|handmade|india|indian|textile|textiles|fabric|fabrics|unknown|generic|na|n a|none)$/;
function cnOurBrands() {
  let a = [];
  try { a = typeof lrAllow === 'function' && typeof lrWords === 'function' ? lrWords(lrAllow((typeof LR !== 'undefined' && LR) || LR_DEFAULT).ourBrands) : []; } catch (e) { a = []; }
  return new Set(a.concat(CN_OURS, [CL.brandName || '']).map(cnBrandKey).filter(Boolean));
}
// a name with ™ / ® right after it: up to 3 words, the first ones capitalised ("SuperSoft™", "Kitchen Aid®")
const CN_TM_RE = /((?:[A-Z][\p{L}\p{N}&'-]*\s){0,2}[\p{L}\p{N}][\p{L}\p{N}&'-]*)\s?[™®]/gu;
/** The competitors' brand names: [{ name, k, why }] — each one's brand and maker, every name written with ™ / ®. */
function cnBrandList(comps) {
  const mine = !comps;
  comps = comps || cnS().comps;
  const make = () => {
    const ours = cnOurBrands(), out = [], seen = new Set();
    const b = cnS().basics, facts = new Set(cnToks([b.product, b.material, b.colour, b.design, b.print].join(' ')));
    const add = (name, why) => {
      const k = cnBrandKey(name);
      if (!k || k.length < 2 || seen.has(k) || ours.has(k)) return;
      if (!k.includes(' ') && (CN_STOP.has(k) || CN_GENERIC_RE.test(k) || facts.has(k))) return;
      seen.add(k);
      out.push({ name: cnLine(String(name).replace(/[™®©]/g, '')), k, why });
    };
    comps.forEach(c => {
      add(c.brand, `${c.asin}'s brand`);
      add(c.all && c.all.manufacturer, `${c.asin}'s maker`);
      // the name before ™ / ®, without a small word in front ("A Bedsure™" → Bedsure)
      const bare = w => { const p = cnLine(w).split(' '); while (p.length > 1 && CN_STOP.has(p[0].toLowerCase())) p.shift(); return p.join(' '); };
      [c.title, c.hl, c.desc].concat(c.bullets || []).forEach(t => { String(t || '').replace(CN_TM_RE, (m, w) => { add(bare(w), `a trademark in ${c.asin}'s text`); return m; }); });
    });
    return out.sort((x, y) => y.k.length - x.k.length);            // the longer name first ("Utopia Bedding" before "Utopia")
  };
  return mine ? cnMemo('brands', make) : make();
}
const cnRx = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
// spaces and stray marks a removed name leaves behind (new lines kept: a description's paragraphs)
const cnTidy = t => String(t).replace(/\(\s*\)|\[\s*\]/g, '').replace(/[ \t]+([,.;:!?])/g, '$1').replace(/([,;:])(?:\s*[,;:])+/g, '$1')
  .replace(/\b(by|from|with)([,.;:!?])/gi, '$2').replace(/^[\s,;:–—-]+/, '').replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n').trim();
/** Their brand names out of a text: { text, removed: [{ w, why }] }. o.ipg (default true): the IP Guard's other brands too. Ours never. */
function cnScrub(text, list, o) {
  o = o || {};
  let t = String(text == null ? '' : text);
  const removed = [];
  (list || cnBrandList()).forEach(b => {
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${cnRx(b.name)}(?:['’]s)?[ \\t]?[™®]?(?![\\p{L}\\p{N}])`, 'giu');
    t = t.replace(re, () => { removed.push({ w: b.name, why: b.why }); return ' '; });
  });
  if (o.ipg !== false && typeof ipgFind === 'function') {
    try {
      ipgFind(t).filter(h => h.type === 'tm' && h.e > h.s).sort((a, z) => z.s - a.s).forEach(h => { removed.push({ w: h.word, why: 'on the IP Guard list' }); t = t.slice(0, h.s) + ' ' + t.slice(h.e); });
    } catch (e) { /* their names alone */ }
  }
  t = t.replace(/[ \t]?[™®]/g, () => { removed.push({ w: '™ / ®', why: 'a trademark mark' }); return ''; });
  const seen = new Set();
  return { text: removed.length ? cnTidy(t) : String(text == null ? '' : text), removed: removed.filter(x => { const k = x.w.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }) };
}
const cnMark = (o, line) => { if (o) o.fixed = [...new Set((o.fixed || []).concat([line]))]; };
/** Every option of the written text without their brand names, each removal marked. → how many were taken out. */
function cnScrubGen(g) {
  if (!g || !cnS().comps.length) return 0;
  const list = cnBrandList();
  let n = 0;
  const one = o => {
    if (!o || !o.text) return;
    const r = cnScrub(o.text, list);
    if (!r.removed.length) return;
    o.text = r.text; n += r.removed.length;
    r.removed.forEach(x => cnMark(o, `Removed “${x.w}” (${x.why})`));
  };
  (g.titles || []).forEach(one); (g.bullets || []).forEach(one); one(g.hl); one(g.desc); one(g.kw);
  return n;
}

/* ----- CLOSE TO A COMPETITOR: sentence by sentence ----- */
const CN_CLOSE_RUN = 6, CN_CLOSE_SHARE = 0.6, CN_CLOSE_MIN = 6, CN_SAME_MIN = 4;
// A text's sentences: after . ! ? ; a new line, and a heading's colon ("Soft Cotton: …")
const cnSents = text => String(text || '').split(/(?<=[.!?;])\s+|(?<=^[^.!?:\n]{2,60}):\s+|\n+/).map(x => x.trim()).filter(x => cnToks(x).length);
const cnBi = t => t.slice(1).map((w, i) => t[i] + ' ' + w);
const CN_SIDX = new WeakMap();
// Their sentences, indexed once per read: the same sentence, the 6-word runs, the word pairs
function cnCompIndex(comps) {
  if (CN_SIDX.has(comps)) return CN_SIDX.get(comps);
  const list = [], runs = new Map(), bis = new Map(), same = new Map();
  (comps || []).forEach(c => [c.title, c.hl].concat(c.bullets || [], [c.desc]).forEach(src => cnSents(src).forEach(s => {
    const t = cnToks(s);
    if (t.length < CN_SAME_MIN) return;
    const i = list.length;
    list.push({ asin: c.asin, s, t });
    if (!same.has(t.join(' '))) same.set(t.join(' '), i);
    for (let k = 0; k + CN_CLOSE_RUN <= t.length; k++) { const g = t.slice(k, k + CN_CLOSE_RUN).join(' '); if (!runs.has(g)) runs.set(g, []); runs.get(g).push([i, k]); }
    new Set(cnBi(t)).forEach(b => { if (!bis.has(b)) bis.set(b, []); bis.get(b).push(i); });
  })));
  const ix = { list, runs, bis, same };
  if (comps && typeof comps === 'object') CN_SIDX.set(comps, ix);
  return ix;
}
/** Our sentences that are too close to one of theirs: [{ s (ours), asin, theirs, why }] — the same sentence (4+ words), 6+ words in a row
 *  the same, or (6+ words each) 60 %+ of our word pairs in theirs. The closest one per sentence. */
function cnClose(text, comps) {
  comps = comps || cnS().comps;
  const ix = cnCompIndex(comps);
  if (!ix.list.length) return [];
  const out = [];
  cnSents(Array.isArray(text) ? text.join('\n') : text).forEach(s => {
    const t = cnToks(s);
    if (t.length < CN_SAME_MIN) return;
    let best = null;
    const put = (i, why, score) => { if (!best || score > best.score) best = { s, asin: ix.list[i].asin, theirs: ix.list[i].s, why, score }; };
    if (ix.same.has(t.join(' '))) put(ix.same.get(t.join(' ')), 'the same sentence', 999);
    for (let k = 0; k + CN_CLOSE_RUN <= t.length; k++) {
      (ix.runs.get(t.slice(k, k + CN_CLOSE_RUN).join(' ')) || []).forEach(([i, m]) => {
        const x = ix.list[i].t;
        let n = CN_CLOSE_RUN;
        while (k + n < t.length && m + n < x.length && t[k + n] === x[m + n]) n++;
        put(i, `${n} words in a row the same`, 10 + n);
      });
    }
    if (t.length >= CN_CLOSE_MIN) {
      const my = [...new Set(cnBi(t))], hit = new Map();
      my.forEach(b => (ix.bis.get(b) || []).forEach(i => hit.set(i, (hit.get(i) || 0) + 1)));
      hit.forEach((n, i) => { if (ix.list[i].t.length < CN_CLOSE_MIN) return; const share = n / my.length; if (share >= CN_CLOSE_SHARE) put(i, `mostly the same wording (${Math.round(share * 100)}%)`, 1 + share); });
    }
    if (best) out.push(best);
  });
  return out;
}
const cnCloseText = list => list.map(x => `close to ${x.asin}: “${x.theirs.length > 70 ? x.theirs.slice(0, 67) + '…' : x.theirs}” (${x.why})`);
// One sentence of a text in place of another (the first time it is there)
const cnSwapSent = (text, old, now) => { const i = String(text).indexOf(old); return i < 0 ? String(text) : cnTidy(String(text).slice(0, i) + now + String(text).slice(i + old.length)); };
const cnDropSentence = (text, sent) => cnSwapSent(text, sent, '');
/** Our sentences close to a competitor's, made our own: ✨ one small question rewrites them (o.ai, the backend lists mix_rewrite), and what
 *  is still close gets our rules' sentence for that place (a bullet: our rules' bullet; the description: the sentence taken out, or our
 *  rules' description; Item Highlights: ours). Each change marked. → { n (found), cost }. */
async function cnUnclose(g, fx, o) {
  o = o || {};
  const s = cnS();
  if (!g || !s.comps.length) return { n: 0, cost: 0 };
  const fields = (g.bullets || []).map((x, i) => ({ key: 'bullet', i, o: x })).concat(g.hl ? [{ key: 'hl', o: g.hl }] : [], g.desc ? [{ key: 'desc', o: g.desc }] : []);
  const found = [];
  fields.forEach(f => cnClose(f.o.text, s.comps).forEach(x => found.push(Object.assign({ f }, x))));
  if (!found.length) return { n: 0, cost: 0 };
  let cost = 0;
  if (o.ai && typeof aiAsk === 'function' && typeof aiHas === 'function' && aiHas('mix_rewrite')) {
    const b = s.basics, F = fx.F || {};
    const items = found.slice(0, 12).map((x, k) => ({ id: String(k), text: x.s.slice(0, 400), theirs: x.theirs.slice(0, 300), field: x.f.key }));
    const d = { items, ours: { product: F.product || cnLine(b.product), colour: cnCaps(b.colour), size: cnLine(b.size), material: cnLine(b.material), brand: F.brand || '', features: cnTruthNow().yes.slice(0, 20) },
      avoid: cnBrandList().map(x => x.name).slice(0, 30) };
    let r = null;
    try { r = await aiAsk('mix_rewrite', CL.brand, '', { d }); } catch (e) { r = null; }
    if (r && r.ok && r.result && Array.isArray(r.result.items)) {
      cost += Number(r.costUsd) || 0;
      r.result.items.forEach(it => {
        const x = found[Number(it && it.id)], nt = cnLine(it && it.text);
        if (!x || x.done || !nt) return;
        if (cnClose(nt, s.comps).length || cnScrub(nt).removed.length) return;          // still close, or a brand back: not used
        const was = x.f.o.text;
        x.f.o.text = cnSwapSent(was, x.s, nt);
        if (x.f.o.text !== was) { x.done = true; cnMark(x.f.o, `Rewritten in our words: was close to ${x.asin} (${x.why})`); }
      });
    } else if (r && r.costUsd) cost += Number(r.costUsd) || 0;
  }
  const left = found.filter(x => !x.done);
  if (left.length) {
    let rules = null;
    try { rules = cnRulesDraft(fx); } catch (e) { rules = null; }
    const usedB = new Set((g.bullets || []).map(x => cnLine(x.text).toLowerCase()));
    const okB = t => !!t && !cnClose(t, s.comps).length && !usedB.has(cnLine(t).toLowerCase());
    left.forEach(x => {
      const o2 = x.f.o;
      if (!cnClose(o2.text, s.comps).some(y => y.s === x.s)) return;                   // gone with an earlier change
      if (x.f.key === 'bullet') {
        const rb = (rules && rules.bullets) || [];
        const alt = okB(rb[x.f.i]) ? rb[x.f.i] : rb.find(okB);
        if (alt) { const a = cnFix('bullet', cnLine(alt), fx); usedB.add(cnLine(a.text).toLowerCase()); o2.text = a.text; cnMark(o2, `Our rules' bullet used: it was close to ${x.asin} (${x.why})`); return; }
        const t2 = cnDropSentence(o2.text, x.s);
        if (cnToks(t2).length >= 6) { o2.text = t2; cnMark(o2, `Sentence taken out: close to ${x.asin} (${x.why})`); }
        else { g.on[x.f.i] = false; o2.close = true; cnMark(o2, `Not ticked: close to ${x.asin} (${x.why}) — rewrite it, or leave it out`); }
      } else if (x.f.key === 'desc') {
        const t2 = cnDropSentence(o2.text, x.s);
        const rd = rules && rules.desc && !cnClose(rules.desc, s.comps).length ? rules.desc : '';
        if (t2.length >= 200 || !rd) { o2.text = t2; cnMark(o2, `Sentence taken out: close to ${x.asin} (${x.why})`); }
        else { o2.text = cnFix('desc', String(rd).trim(), fx).text; cnMark(o2, `Our rules' description used: it was close to ${x.asin} (${x.why})`); }
      } else {
        const rh = rules && rules.hl && !cnClose(rules.hl, s.comps).length ? cnLine(Array.isArray(rules.hl) ? rules.hl[0] : rules.hl) : '';
        if (rh) { o2.text = cnFix('hl', rh, fx).text; cnMark(o2, `Our rules' Item Highlights used: it was close to ${x.asin} (${x.why})`); }
        else { o2.text = cnDropSentence(o2.text, x.s); cnMark(o2, `Sentence taken out: close to ${x.asin} (${x.why})`); }
      }
    });
  }
  return { n: found.length, cost };
}

/* ----- THE POINTS THEY MAKE, and where ours came from ----- */
/** The selling points: the phrases (1–3 words) at least 2 of them use in their text (one competitor: its bullets' headings) — [{ p, asins,
 *  n, ex (the shortest sentence that says it, without brand names) }], the most shared first, at most 12. */
function cnPoints(comps) {
  const mine = !comps;
  comps = comps || cnS().comps;
  const make = () => {
    if (!comps.length) return [];
    const brand = new Set(cnBrandList(mine ? undefined : comps).flatMap(b => b.k.split(' ')));
    // the product itself is no selling point: ours (New listing box, or the wizard's) and the product types they are listed as
    const prod = new Set(cnToks([cnS().basics.product, cnWiz() ? cwWb().product : '', cnProductOf(cnS().basics.pt || CL.pt)].concat(comps.map(c => String(c.pt || '').replace(/_/g, ' '))).join(' ')));
    const ok = w => w.length > 2 && !CN_STOP.has(w) && !brand.has(w) && !/\d/.test(w) && !CN_KW_DROP.test(w);
    // inside a phrase only "to" / "and" may join two words ("easy to clean"); "cotton that feels" is no point
    const inner = w => w === 'to' || w === 'and' || !CN_STOP.has(w);
    const per = new Map();
    const note = (k, asin, sn) => {
      let e = per.get(k);
      if (!e) per.set(k, e = { p: k, asins: [], ex: '' });
      if (!e.asins.includes(asin)) e.asins.push(asin);
      if (sn && (!e.ex || sn.length < e.ex.length) && sn.length >= 20) e.ex = sn;
    };
    if (comps.length === 1) {
      const c = comps[0];
      (c.bullets || []).forEach(b => { const m = String(b).match(/^([^:.!?]{3,50})[:–—-]\s/); const h = m ? cnToks(m[1]).filter(w => !brand.has(w)).join(' ') : ''; if (h) note(h, c.asin, cnLine(b)); });
    } else {
      comps.forEach(c => [c.title, c.hl].concat(c.bullets || [], [c.desc]).forEach(src => cnSents(src).forEach(sn => {
        const t = cnToks(sn);
        for (let n = 1; n <= 3; n++) for (let i = 0; i + n <= t.length; i++) {
          const g = t.slice(i, i + n);
          if (!ok(g[0]) || !ok(g[n - 1]) || g.some(w => brand.has(w) || /\d/.test(w) || !inner(w)) || (n === 1 && [...prod].some(w => w.startsWith(g[0])))) continue;   // "table" of "tablecloth" too
          note(g.join(' '), c.asin, sn);
        }
      })));
    }
    const need = comps.length > 1 ? 2 : 1;
    let pts = [...per.values()].filter(e => e.asins.length >= need).map(e => Object.assign(e, { n: e.asins.length, words: e.p.split(' ').length }));
    // a phrase inside a longer one that as many of them use is the same point
    pts = pts.filter(e => !pts.some(x => x !== e && x.n >= e.n && x.words > e.words && (' ' + x.p + ' ').includes(' ' + e.p + ' ')));
    return pts.sort((a, b) => b.n - a.n || b.words - a.words || a.p.localeCompare(b.p)).slice(0, 12)
      .map(e => ({ p: e.p, asins: e.asins, n: e.n, ex: e.ex ? cnScrub(e.ex, undefined, { ipg: false }).text : '' }));
  };
  return mine ? cnMemo('points', make) : make();
}
/** Where a text of ours took its points from: [{ asin, pts }] — the points it says, by the competitors that make them. */
function cnSourcesOf(text) {
  const t = ' ' + cnToks(text).join(' ') + ' ';
  const by = new Map();
  cnPoints().forEach(p => { if (t.includes(' ' + p.p + ' ')) p.asins.forEach(a => { if (!by.has(a)) by.set(a, []); by.get(a).push(p.p); }); });
  return [...by.entries()].map(([asin, pts]) => ({ asin, pts })).sort((a, b) => b.pts.length - a.pts.length);
}

/* ----- (9 Dec 2026, 2nd) WHAT'S TRUE FOR OUR PRODUCT ----- */
/* After Fetch: the selling points they make as tick boxes (the most shared first, "3 of 3"), and a box to add our own. What is ticked
 * becomes OUR facts — sent to the AI (ours.features, mix.points) and used by every rule (listing-copy.js cpyFacts truth → cpyFeatFacts,
 * cpyNotTicked inside cpyUntrue; create-quality.js cqSelfFix fills from them). A point offered and NOT ticked may never be claimed.
 * Nothing ticked yet: only the typed facts count, as before. */
const CN_TRUTH_MAX = 14;
const CN_TRUTH_ADJ = /(?:able|ible|weight|proof|less|ive|ful)$/;
const CN_TRUTH_ADJ_W = new Set('soft cool warm dry flexible sturdy durable light thick thin wide deep smooth quick stretchy cushioned padded lined quilted insulated adjustable foldable portable reusable washable breathable lightweight waterproof seamless'.split(' '));
const CN_TRUTH_GEN = new Set(('feet foot floor floors day days keeps keep long step steps walks women womens woman men mens man kids girls boys ladies baby unisex perfect great ideal every everyday ' +
  'more most also only just made make makes designed design used use uses using enough reliable natural normal regular little lots time times way ways comfortable comfort good nice new best top high ' +
  'quality product products item items each other lets let stay stays gives give helps help wear wearing wears look looks feel feels wet slippery rainy roads pavement errands').split(' '));
const CN_TRUTH_TAIL = /^(?:design|designs|feature|features|technology|construction|quality|build|built|material|materials|formula|formulas)$/;
// (9 Dec 2026, 2nd) where it is used is no point of the product ("closet rod", "closet basement") — and a word that starts what a sentence
// does ("… crystals ABSORB moisture") ends the phrase a bullet opens with
const CN_TRUTH_PLACE = /^(?:closets?|basements?|bathrooms?|bedrooms?|kitchens?|wardrobes?|garages?|laundry|attics?|cabinets?|drawers?|shelf|shelves|rods?|hooks?|hangers?|rooms?|homes?|houses?|offices?|cars?|rvs?|boats?|campers?|caravans?|gyms?|tables?|walls?|windows?|doors?|beds?|sofas?|cupboards?|pantry|pantries|storage)$/;
const CN_TRUTH_VERB = /^(?:absorbs?|absorbing|leaves?|saves?|keeps?|bends?|fits?|gives?|lets?|helps?|makes?|reduces?|works?|stays?|holds?|protects?|traps?|pulls?|comes?|is|are|has|have|was|were|can|will|turns?|adds?|feels?|looks?|provides?|offers?|ensures?|prevents?|removes?|lasts?|hangs?|sits?|goes|takes?|brings?|allows?|place|use|hang)$/;
// a material word ends no point ("non-slip rubber" is the start of "non-slip rubber sole")
const CN_TRUTH_MAT = /^(?:rubber|mesh|foam|leather|cotton|knit|canvas|suede|wool|memory|linen|polyester|nylon|plastic|steel|wood|wooden|bamboo|silicone)$/;
// a part's own name is no claim: "mesh upper" with Mesh typed says only where the mesh is
const CN_TRUTH_PART = ['upper', 'insole', 'outsole', 'sole', 'toe', 'heel', 'collar', 'tongue', 'body', 'top', 'bottom', 'base', 'side', 'edge', 'inside', 'outside', 'front', 'back', 'interior', 'exterior'];
const CN_TRUTH_AUD = /^(?:women|womens|woman|men|mens|man|kids|kid|girls|girl|boys|boy|ladies|lady|unisex|baby|toddler|adults?|teens?)$/;
/** A phrase's comparable form (listing-copy.js cpyTrKey): lower case, words only, plural = singular. */
const cnTrKey = s => String(s || '').toLowerCase().replace(/[’']/g, '').split(/[^\p{L}\p{N}%]+/u).filter(Boolean).map(w => w.replace(/(?<=\p{L}{2}[^s\d])s$/u, '')).join(' ');
const cnTrShow = p => String(p).replace(/\b(non|anti) (?=\p{L})/gu, '$1-').replace(/(?<!-)\blace up\b/g, 'lace-up').replace(/(?<!-)\bslip on\b/g, 'slip-on').replace(/(?<!-)\bpull on\b/g, 'pull-on');
/** The points to tick: [{ k (comparable), p (as shown), n (how many of them say it), of, head (a bullet heading of theirs) }] — their
 *  bullets' headings, the describing words / 2–3-word phrases at least 2 of them use, and their "… type / … material" attributes
 *  ("closure type: Lace-Up" → lace-up closure); never a brand, the product itself, an audience or a filler word; a phrase inside a longer
 *  one is the same point. The most shared first, at most 14. */
function cnTruthOffer() {
  const s = cnS(), comps = s.comps;
  if (!comps.length) return [];
  return cnMemo('truth', () => {
    const brand = new Set(cnBrandList().flatMap(b => b.k.split(' ')));
    const sing = w => w.replace(/(?<=\p{L}{2}[^s\d])s$/u, '');
    const wb = cnWiz() ? cwWb() : {};
    const prod = new Set(cnToks([s.basics.product, wb.product, cnProductOf(s.basics.pt || CL.pt)].concat(comps.map(c => String(c.pt || '').replace(/_/g, ' '))).join(' ')).map(sing));
    const isProd = w => prod.has(sing(w));
    const word = w => w.length > 2 && !CN_STOP.has(w) && !brand.has(w) && !/\d/.test(w) && !CN_TRUTH_GEN.has(w) && !CN_TRUTH_AUD.test(w);
    const adj = w => CN_TRUTH_ADJ_W.has(w) || (w.length > 5 && CN_TRUTH_ADJ.test(w));
    const textOf = c => [c.title, c.hl].concat(c.bullets || [], [c.desc]);
    const keys = comps.map(c => textOf(c).flatMap(t => cnSents(t)).map(sn => ' ' + cnTrKey(sn) + ' '));
    const nOf = k => keys.filter(ks => ks.some(x => x.includes(' ' + k + ' '))).length;
    const cand = new Map();
    const add = (toks, how, n) => {
      const k = cnTrKey(toks.join(' '));
      if (!k) return;
      const e = cand.get(k) || { k, p: cnTrShow(toks.join(' ')), head: false, attr: 0, words: toks.length };
      if (how === 'head') e.head = true;
      if (how === 'lead') e.lead = true;
      if (how === 'attr') e.attr = Math.max(e.attr, n);
      cand.set(k, e);
    };
    const partRe = new RegExp(`^(?:${CN_TRUTH_PART.join('|')})s?$`);
    comps.forEach(c => {
      // their bullets' headings ("NON-SLIP SOLE:", "LIGHTWEIGHT DESIGN —" → lightweight)
      (c.bullets || []).forEach(b => {
        const m = String(b).match(/^\s*([^:.!?]{3,40}?)\s*(?::|\s[–—-]\s)/);
        if (!m) {
          // (9 Dec 2026, 2nd) a bullet without a heading: what it opens with, up to the first small word or verb ("Fresh lavender scent leaves …"
          // → fresh lavender scent, "Refillable design saves …" → refillable) — a point even when only one of them makes it
          const t = [];
          for (const w of cnToks(String(b).split(/[.!?;:,—–(]/)[0])) { if (CN_STOP.has(w) || CN_TRUTH_VERB.test(w) || CN_TRUTH_GEN.has(w) || /^(?:and|or|with|for|to|in|on|of|the|a|an|your|their|its)$/.test(w)) break; t.push(w); }
          const g = t.filter(w => !brand.has(w));
          while (g.length > 1 && (CN_TRUTH_TAIL.test(g[g.length - 1]) || partRe.test(g[g.length - 1]) || CN_TRUTH_MAT.test(g[g.length - 1]))) g.pop();
          if (g.length && g.length <= 4 && !g.some(w => /\d/.test(w) || isProd(w) || CN_TRUTH_PLACE.test(w) || CN_TRUTH_AUD.test(w)) && !(g.length === 1 && (partRe.test(g[0]) || CN_TRUTH_MAT.test(g[0]))) && (g.length > 1 || adj(g[0]))) add(g, 'lead');
          return;
        }
        const t = cnToks(m[1]).filter(w => !brand.has(w));
        while (t.length > 1 && CN_TRUTH_TAIL.test(t[t.length - 1])) t.pop();
        if (t.length && t.length <= 4 && !t.some(w => /\d/.test(w)) && !t.every(w => isProd(w) || CN_STOP.has(w) || CN_TRUTH_GEN.has(w))) add(t, 'head');
      });
      if (comps.length < 2) return;
      // the phrases of their text: one describing word ("breathable"), or 2–3 words ("arch support", "cushioned insole")
      textOf(c).forEach(src => cnSents(src).forEach(sn => {
        const t = cnToks(sn);
        for (let n = 1; n <= 3; n++) for (let i = 0; i + n <= t.length; i++) {
          const g = t.slice(i, i + n), last = g[n - 1];
          if (!g.every(word) || g.some(isProd) || (i > 0 && /^(?:non|anti)$/.test(t[i - 1]))) continue;
          if (n === 1 ? !adj(last) : adj(last) || CN_TRUTH_MAT.test(last) || /^(?:non|anti)$/.test(last)) continue;
          // (9 Dec 2026, 2nd) a place ("closet rod") or another name of the product ("damp remover": no describing word, ends in -er) is no point
          if (g.some(w => CN_TRUTH_PLACE.test(w) || CN_TRUTH_VERB.test(w)) || (/ers?$/.test(last) && !g.some(adj))) continue;
          add(g, 'text');
        }
      }));
    });
    // their attributes "… type" / "… material" (not the material itself — that is ours to type): "closure type: Lace-Up" → lace-up closure
    const av = new Map();
    comps.forEach(c => Object.entries(c.all || {}).forEach(([k, v]) => {
      if (!/_(?:type|material)$/.test(k) || /^(?:material|fabric_type|item_type_name|product_type|outer_material|material_type|item_type)$/.test(k) || CN_NEVER_RE.test(k) || CN_HIDE_RE.test(k)) return;
      const vt = cnToks(String(v).split(/[;,]/)[0]).filter(w => !brand.has(w)), kt = cnToks(k.replace(/_/g, ' ')).filter(w => !/^(?:type|material)$/.test(w));
      if (!vt.length || vt.length > 3 || !kt.length || vt.some(w => /\d/.test(w))) return;
      const key = vt.concat(kt).join(' '), e = av.get(key) || { toks: vt.concat(kt), asins: new Set() };
      e.asins.add(c.asin);
      av.set(key, e);
    }));
    av.forEach(e => add(e.toks, 'attr', e.asins.size));
    // (9 Dec 2026, 2nd) their scent ("scent: Lavender" → lavender scent; unscented says no scent — "fragrance free" is the point for that)
    const sc = new Map();
    comps.forEach(c => { const v = cnLine(String((c.all || {}).scent || '').split(/[;,]/)[0]).toLowerCase(); if (v && !/^(?:unscented|none|no scent|fragrance[- ]free|scent[- ]free|n\/?a)$/.test(v) && v.split(' ').length <= 2 && !/\d/.test(v)) sc.set(v, (sc.get(v) || 0) + 1); });
    sc.forEach((n, v) => add(cnToks(v).concat(/scent|fragrance/.test(v) ? [] : ['scent']), 'attr', n));
    // a phrase of their text: 2+ of them; a heading, an opening or an attribute of one of them: a point too (listed last — "1 of 3")
    const need = comps.length > 1 ? 2 : 1;
    const all = [...cand.values()].map(e => Object.assign(e, { n: Math.max(nOf(e.k), e.attr, e.head || e.lead || e.attr ? 1 : 0) })).filter(e => e.n >= need || e.head || e.lead || e.attr);
    const toks = e => e.k.split(' '), within = (a, b) => toks(a).every(w => toks(b).includes(w));
    all.sort((a, b) => (b.head - a.head) || b.n - a.n || b.words - a.words || a.k.localeCompare(b.k));
    const out = [];
    for (const e of all) { if (out.some(x => within(e, x) || within(x, e))) continue; out.push(e); if (out.length >= CN_TRUTH_MAX) break; }
    return out.sort((a, b) => b.n - a.n || (b.head - a.head) || b.words - a.words || a.k.localeCompare(b.k)).map(e => ({ k: e.k, p: e.p, n: Math.min(e.n, comps.length), of: comps.length, head: e.head }));
  });
}
/** What is true of ours: { yes: [points ticked + ours added], no: [points offered, not ticked — never claimed], set (anything ticked),
 *  offer }. A point whose words are all ticked, typed or a part's own name ("mesh upper" with Mesh typed) is no claim. */
function cnTruth() {
  const s = cnS(), t = s.truth || (s.truth = { on: {}, own: [] });
  if (!t.on) t.on = {};
  const offer = cnTruthOffer();
  const own = (t.own || []).filter(x => x && x.on !== false && cnLine(x.p)).map(x => cnLine(x.p));
  const yes = offer.filter(x => t.on[x.k]).map(x => x.p).concat(own);
  if (!yes.length) return { yes: [], no: [], set: false, offer, noWords: new Set() };
  const wb = cnWiz() ? cwWb() : {}, b = s.basics;
  const free = new Set(cnTrKey([yes.join(' '), b.product, b.material, b.colour, b.design, b.size, wb.product, wb.material, cnProductOf(b.pt || CL.pt), CN_TRUTH_PART.join(' ')].join(' ')).split(' '));
  const notOurs = offer.filter(x => !t.on[x.k] && x.k.split(' ').some(w => !free.has(w)));
  // noWords: the words of those points no ticked or typed fact has ("rubber", "lace", "cool") — never added to our text from theirs
  return { yes, no: notOurs.map(x => x.p), set: true, offer, noWords: new Set(notOurs.flatMap(x => x.k.split(' ')).filter(w => !free.has(w))) };
}
/** The truth for the rules everywhere (listing-copy.js, create-quality.js): only on New listing with competitors read. */
const cnTruthNow = () => (typeof CL !== 'undefined' && CL && CL.mode === 'new' && CL.cn && CL.cn.comps && CL.cn.comps.length ? cnTruth() : { yes: [], no: [], set: false, offer: [], noWords: new Set() });
/** "Add our own": one or more points (comma / line apart); one they also make is ticked instead. → how many were added or ticked. */
function cnTruthAdd(text) {
  const s = cnS(), t = s.truth || (s.truth = { on: {}, own: [] });
  if (!t.on) t.on = {};
  if (!Array.isArray(t.own)) t.own = [];
  const offer = cnTruthOffer();
  let n = 0;
  String(text || '').split(/[,;\n]+/).map(x => cnLine(x).slice(0, 60)).filter(x => x.length > 1).forEach(p => {
    const k = cnTrKey(p), hit = offer.find(x => x.k === k);
    if (!k) return;
    if (hit) { if (!t.on[hit.k]) { t.on[hit.k] = true; n++; } return; }
    const was = t.own.find(x => cnTrKey(x.p) === k);
    if (was) { if (was.on === false) { was.on = true; n++; } return; }
    t.own.push({ p, on: true }); n++;
  });
  return n;
}
function cnTruthHtml() {
  const s = cnS();
  if (!s.comps.length) return '';
  const T = cnTruth(), t = s.truth;
  const box = x => `<label class="cn-tp${t.on[x.k] ? ' is-on' : ''}"><input type="checkbox" data-cn-tp="${cnEsc(x.k)}"${t.on[x.k] ? ' checked' : ''}> ${cnEsc(x.p)} <small class="muted">${x.n} of ${x.of}</small></label>`;
  const own = (t.own || []).map((x, i) => `<label class="cn-tp is-own${x.on !== false ? ' is-on' : ''}"><input type="checkbox" data-cn-tpo="${i}"${x.on !== false ? ' checked' : ''}> ${cnEsc(x.p)} <small class="muted">ours</small><button type="button" class="cn-tp-x" data-cn="tdel" data-cn-i="${i}" aria-label="Remove ${cnEsc(x.p)}">✕</button></label>`).join('');
  const say = T.set ? `${T.yes.length} ticked — our facts: the writing may say them${T.no.length ? `; never what is not ticked (${cnEsc(T.no.slice(0, 4).join(', '))}${T.no.length > 4 ? ' …' : ''})` : ''}.${s.gen ? ' Mix again to use a change.' : ''}`
    : 'Nothing ticked yet — only the facts you typed count, so the text stays short. Tick what ours really has.';
  return `<div class="cn-truth" data-cn-truth><div class="cn-truth-h"><b>What's true for OUR product?</b> <span class="muted">${T.offer.length ? 'the points they make, the most shared first — tick each one ours really has' : 'no point most of them share — add ours below'}</span></div>`
    + `<div class="cn-truth-l">${T.offer.map(box).join('')}${own}</div>`
    + `<div class="cn-row"><input data-cn-tadd placeholder="Add our own: e.g. memory foam insole" aria-label="Add a point of ours" style="width:260px"> <button type="button" class="ghost im-b" data-cn="tadd">Add</button></div>`
    + `<div class="cn-truth-say${T.set ? ' muted' : ' cw-fill'}" data-cn-truth-say>${say}</div></div>`;
}
/** The title made up to 60–75 (a type without our writer, or points ticked): after the product word, the ticked points the most of their
 *  titles say first, then the other ticked points, then the words most of their titles share — never a brand, colour, audience, number,
 *  a point not ticked or a feature not ours. */
function cnTitleFill(t, f, lim) {
  const s = cnS(), min = (lim && lim.min) || 60, max = (lim && lim.max) || 75;
  let title = cnLine(t);
  if (title.length >= min || !s.comps.length) return title;
  const T = cnTruthNow(), F = typeof cpyFeatFacts === 'function' ? cpyFeatFacts(f) : null;
  const brand = new Set(cnBrandList().flatMap(b => b.k.split(' ')));
  const colours = new Set(cnToks(s.comps.map(c => (c.all && (c.all.color || c.all.colour)) || '').concat([s.basics.colour]).join(' ')));
  const per = new Map();
  s.comps.forEach(c => new Set(cnTrShow(cnToks(c.title).join(' ')).split(' ')).forEach(w => { if (w.length < 3 || CN_STOP.has(w) || brand.has(w) || colours.has(w) || /\d/.test(w) || CN_TRUTH_AUD.test(w) || /^(?:non|anti)$/.test(w)) return; per.set(w, (per.get(w) || 0) + 1); }));
  const need = Math.max(2, Math.ceil(s.comps.length / 2));
  const shared = [...per.entries()].filter(([, n]) => n >= need).sort((a, b) => b[1] - a[1]).map(([w]) => w);
  const sharedK = new Set(shared.map(cnTrKey));
  const yes = T.yes.slice().sort((a, b) => cnTrKey(b).split(' ').filter(w => sharedK.has(w)).length - cnTrKey(a).split(' ').filter(w => sharedK.has(w)).length);
  const ok = c => !(F && typeof cpyFeatClaims === 'function' && cpyFeatClaims(c, F).length) && !(typeof cpyNotTicked === 'function' && f && cpyNotTicked(c, f).length) && !cnTrKey(c).split(' ').some(w => T.noWords.has(w));
  const prodRe = f && f.prod ? new RegExp(`\\b${cnRx(f.prod)}(?:e?s)?\\b`, 'i') : null;
  for (const c of yes.concat(shared)) {
    if (title.length >= min) break;
    if (!ok(c)) continue;
    const have = new Set(cnToks(title).map(cnTrKey));
    const ws = cnTrShow(cnToks(c).join(' ')).split(' ').filter(w => !cnToks(w).every(x => have.has(cnTrKey(x))));
    if (!ws.length) continue;
    const add = ws.map(w => w.split('-').map(x => x.charAt(0).toUpperCase() + x.slice(1)).join('-')).join(' ');
    const m = prodRe ? title.match(prodRe) : null;
    const next = m ? `${title.slice(0, m.index + m[0].length)} ${add}${title.slice(m.index + m[0].length)}` : `${title} ${add}`;
    if (cnLine(next).length <= max) title = cnLine(next);
  }
  return title;
}
/** Item Highlights made 100–125 characters without a word of the title picked (picking another title makes them again): the parts that
 *  pass kept (title words out), then the ticked points, then the words most of them use that the title does not have. → true when changed. */
function cnHlFix(g, fx) {
  const s = cnS();
  if (!g || !g.hl || !s.comps.length || typeof cpyCheck !== 'function') return false;
  let cx;
  try { cx = cpyCtxNew(fx); } catch (e) { return false; }
  const T = ((g.titles || [])[g.pick] || (g.titles || [])[0] || { text: '' }).text, TR = cnTruthNow();
  cx.hlTitle = T;
  const was = cnLine(g.hl.text);
  const hard = t => cpyCheck('hl', t, cx).filter(r => !/characters, over|^empty$/.test(r));
  if (was.length >= 100 && was.length <= CN_HL_MAX && !hard(was).length) return false;
  const F = cpyFeatFacts(cx.f);
  const small = /^(?:for|and|with|the|of|in|on|to|a|an|or)$/i;
  const tidy = p => { const ws = cnLine(cpyHlStrip(p, T)).split(' ').filter(Boolean); while (ws.length && small.test(ws[0])) ws.shift(); while (ws.length && small.test(ws[ws.length - 1])) ws.pop(); return ws.join(' '); };
  const okPart = p => !!p && !hard(p).length && !cpyFeatClaims(p, F).length;
  const parts = was.split(/\s*,\s*/).map(tidy).filter(okPart);
  // (9 Dec 2026, 2nd) their describing words after the parts; where it is used last, as one phrase ("For Closets, Basements and RVs")
  const tail = [], where = [];
  const whereText = () => (where.length ? 'For ' + (where.length > 1 ? `${where.slice(0, -1).join(', ')} and ${where[where.length - 1]}` : where[0]) : '');
  const text = () => parts.concat(tail.length ? [tail.join(' ')] : [], where.length ? [whereText()] : []).join(', ');
  const toWhere = q => { where.push(q); if (text().length > CN_HL_MAX) where.pop(); };
  const have = () => new Set(cnToks(text()).map(cnTrKey));
  const isIn = w => cnToks(w).every(x => have().has(cnTrKey(x)));
  const caps = p => p.split(' ').map(w => (/^rvs?$/i.test(w) ? w.toUpperCase().replace(/S$/, 's') : w.split('-').map(x => x.charAt(0).toUpperCase() + x.slice(1)).join('-'))).join(' ');
  TR.yes.forEach(p => {
    if (text().length >= 100) return;
    const q = tidy(caps(p));
    if (!okPart(q) || isIn(q)) return;
    // a part the point says more fully goes ("No Electricity" → "No Electricity Needed")
    const qk = new Set(cnToks(q).map(cnTrKey)), sub = parts.findIndex(x => cnToks(x).every(w => qk.has(cnTrKey(w))));
    if (sub >= 0) { parts[sub] = q; return; }
    if ((text() + ', ' + q).length <= CN_HL_MAX) parts.push(q);
  });
  // their words: only ones most of them share (2+ of them), never one of a point not ticked
  const brand = new Set(cnBrandList().flatMap(b => b.k.split(' '))), need = Math.min(2, s.comps.length);
  // our own search words first (already through our word rules), then theirs — never a part's own name ("upper")
  const partK = new Set(CN_TRUTH_PART.map(cnTrKey));
  cnLine(g.kw && g.kw.text).toLowerCase().split(' ').filter(Boolean).map(w => ({ w, n: 9 })).concat(cnKwComp()).forEach(x => {
    if (text().length >= 100 || x.n < need || CN_TRUTH_GEN.has(x.w) || CN_TRUTH_AUD.test(x.w) || brand.has(x.w) || partK.has(cnTrKey(x.w)) || isIn(x.w) || cnTrKey(x.w).split(' ').some(w => TR.noWords.has(w))) return;
    // never what it does ("pull", "traps", "sealed") — a word, not a sentence
    if (CN_TRUTH_VERB.test(x.w) || /^(?:\S+ed|traps?|pulls?|water)$/.test(x.w)) return;
    const q = caps(x.w);
    if (!okPart(q) || tidy(q) !== q) return;
    if (CN_TRUTH_PLACE.test(x.w)) { toWhere(q); return; }
    tail.push(q);
    if (text().length > CN_HL_MAX) tail.pop();
  });
  // last: what they say it is for ("for running, walking and travel" → Travel) — a use, never a claim
  if (text().length < 100 && typeof cpyUsesOf === 'function') cpyUsesOf(s.comps.map(c => [c.title, c.hl].concat(c.bullets || [], [c.desc]).join('. ')).join('. ')).forEach(u => {
    const q = caps(u);
    if (text().length >= 100 || q.split(' ').length > 2 || isIn(q) || cnToks(q).some(w => CN_TRUTH_GEN.has(w) || CN_TRUTH_AUD.test(w) || brand.has(w) || partK.has(cnTrKey(w)) || TR.noWords.has(cnTrKey(w))) || !okPart(q)) return;
    toWhere(q);
  });
  const now = text();
  if (!now || now === was) return false;
  g.hl = Object.assign({}, g.hl, { text: now, fixed: [...new Set((g.hl.fixed || []).concat([`made ${now.length} characters from the points you ticked and their words — no word of a title`]))] });
  return true;
}

/* ----- (9 Dec 2026, 2nd) FACTS ONLY, before the AI's options are judged: a sentence that names a feature not ticked / typed, or a point
 * NOT ticked, is rewritten by the AI (mix_rewrite, the claims to drop given) — else taken out; a bullet with nothing left is a bare
 * heading (it fails cpyCheck → our rules' bullet of the ticked points). Item Highlights lose the part; the search terms lose repeats and
 * the title's words. Every change goes in the trace ("Why it changed"). ----- */
async function cnTrueOnly(raw, fx, tr, o) {
  o = o || {};
  const s = cnS();
  let cx;
  try { cx = cpyCtxNew(fx); } catch (e) { return { n: 0, cost: 0 }; }
  const f = cx.f, F = cpyFeatFacts(f);
  // (+ a claim we never make: "kills mould" is a pesticide claim on Amazon, "#1", "eco-friendly" …)
  const banned = x => { const m = typeof cpyBannedIn === 'function' ? cpyBannedIn(x) : ''; return m ? [`says "${m}" — a claim we never make`] : []; };
  const whyOf = t => cpyUntrue(t, f).concat(cpyFeatClaims(t, F).map(c => `names "${c}" — not ticked or typed for our product`), banned(t));
  const claimsOf = t => cpyNotTicked(t, f).concat(cpyFeatClaims(t, F));
  const sentsOf = t => (typeof fySentences === 'function' ? fySentences(t) : [t]).map(x => x.trim()).filter(Boolean);
  const found = [];
  const scan = (arr, j, field, where, head) => sentsOf(head ? (fyHead(arr[j]) || { body: arr[j] }).body : arr[j]).forEach(sn => {
    const w = whyOf(sn);
    if (w.length) found.push({ arr, j, field, where, s: sn, why: w[0], drop: claimsOf(sn) });
  });
  raw.bullets = (raw.bullets || []).map(x => (Array.isArray(x) ? x.slice() : [x]));
  raw.bullets.forEach((opts, i) => opts.forEach((b, j) => scan(opts, j, 'bullet', `bullet ${i + 1}${opts.length > 1 ? ` (option ${j + 1})` : ''}`, true)));
  raw.desc = (Array.isArray(raw.desc) ? raw.desc : [raw.desc]).map(x => String(x || ''));
  raw.desc.forEach((d, j) => scan(raw.desc, j, 'desc', `description${raw.desc.length > 1 ? ` (option ${j + 1})` : ''}`, false));
  let cost = 0;
  if (found.length && o.ai && typeof aiAsk === 'function' && typeof aiHas === 'function' && aiHas('mix_rewrite')) {
    const b = s.basics, F2 = fx.F || {}, T = cnTruthNow();
    const items = found.slice(0, 12).map((x, k) => ({ id: String(k), text: x.s.slice(0, 400), theirs: '', field: x.field, drop: x.drop.slice(0, 6) }));
    const d = { items, ours: { product: F2.product || cnLine(b.product), colour: cnCaps(b.colour), size: cnLine(b.size), material: cnLine(b.material), brand: F2.brand || '', features: T.yes.slice(0, 20) },
      avoid: T.no.concat(cnBrandList().map(x => x.name)).slice(0, 30) };
    let r = null;
    try { r = await aiAsk('mix_rewrite', CL.brand, '', { d }); } catch (e) { r = null; }
    if (r && r.costUsd) cost += Number(r.costUsd) || 0;
    const used = new Set();
    if (r && r.ok && r.result && Array.isArray(r.result.items)) r.result.items.forEach(it => {
      const x = found[Number(it && it.id)], nt = cnLine(it && it.text);
      // still untrue, close to theirs, a brand, or the same sentence twice (it would repeat across bullets): not used
      if (!x || !nt || used.has(nt.toLowerCase()) || whyOf(nt).length || cnClose(nt, s.comps).length || cnScrub(nt).removed.length) return;
      used.add(nt.toLowerCase());
      x.now = /[.!?]$/.test(nt) ? nt : nt + '.';
    });
  }
  found.forEach(x => {
    x.arr[x.j] = cnSwapSent(x.arr[x.j], x.s, x.now || '');
    tr.cuts.push({ stage: 'facts only', where: x.where, said: x.s, why: x.why, did: x.now ? `rewritten by the AI: “${x.now}”` : 'taken out' });
  });
  // Item Highlights: a part (between commas) that is not true goes
  raw.hl = (Array.isArray(raw.hl) ? raw.hl : [raw.hl]).map(h => String(h || '').split(/\s*,\s*/).filter(p => {
    const w = p ? whyOf(p) : [];
    if (w.length) tr.cuts.push({ stage: 'facts only', where: 'Item Highlights', said: p, why: w[0], did: 'taken out' });
    return p && !w.length;
  }).join(', '));
  // the search terms: each word once, none of the title's, no point not ticked (our word rules — they were the AI's whole answer thrown away)
  if (raw.kw) {
    const ws = cnLine(raw.kw).split(' '), inTitle = new Set(cpyToks(cx.title).map(cpyKey)), seen = new Set(), keep = [];
    const noK = new Set(f.notTrue.flatMap(p => cpyToks(p).map(cpyKey)));
    ws.forEach(w => { const k = cpyKey(w); if (!k || seen.has(k) || inTitle.has(k) || noK.has(k)) return; seen.add(k); keep.push(w); });
    if (keep.length !== ws.length) { tr.cuts.push({ stage: 'word rules', where: 'search terms', said: ws.filter(w => !keep.includes(w)).join(' '), why: 'said twice, already in the title or not ticked', did: 'those words taken out' }); raw.kw = keep.join(' '); }
  }
  return { n: found.length, cost };
}
/* ----- (9 Dec 2026, 2nd) WHY IT CHANGED: the AI's answer against what each check left — the lengths after each stage and every cut with
 * its reason, by kind (facts only · words of the type · closeness · season · title words · brand names · format). In the page ("Why it
 * changed") and in the console: cnWhyReport(). ----- */
function cnSnap(tr, stage, x) {
  if (!tr || !x) return;
  const txt = v => (v == null ? '' : typeof v === 'string' ? v : Array.isArray(v) ? txt(v[0]) : typeof v === 'object' ? String(v.text || '') : String(v));
  const bl = (x.bullets || []).map(txt);
  tr.snaps.push({ stage, titles: (x.titles || []).map(t => txt(t).length), bullets: bl.map((b, i) => `${b.length}${x.on && !x.on[i] ? '×' : ''}`), hl: txt(x.hl).length, desc: txt(x.desc).length, kw: txt(x.kw).length });
}
const cnWhyKind = w => (/not ticked|not a fact|— not ticked or typed|says (?:cotton|linen|polyester|silk|wool|jute|velvet|satin|vinyl)\b|machine wash|hand block|seats/i.test(w) ? 'facts only'
  : /another product type|'s word|a shape word/i.test(w) ? 'words of the type' : /close to|copies \d+ words/i.test(w) ? 'closeness' : /season|out of season/i.test(w) ? 'season'
    : /title word|repeats the title/i.test(w) ? 'title words' : /brand|trademark|names “/i.test(w) ? 'brand names' : 'format');
function cnWhyLines(g) {
  const tr = g && g.trace;
  if (!tr) return [];
  const pad = (t, n) => String(t).padEnd(n);
  const out = [`${pad('stage', 34)}${pad('titles', 14)}${pad('bullets (× = not ticked)', 32)}${pad('HL', 6)}${pad('desc', 7)}kw`];
  tr.snaps.forEach(x => out.push(`${pad(x.stage, 34)}${pad(x.titles.join(', '), 14)}${pad(x.bullets.join(', '), 32)}${pad(x.hl, 6)}${pad(x.desc, 7)}${x.kw}`));
  const by = new Map();
  tr.cuts.forEach(c => { const k = cnWhyKind(c.why); if (!by.has(k)) by.set(k, []); by.get(k).push(c); });
  if (by.size) out.push('', 'What each check changed:');
  by.forEach((l, k) => { out.push(`  ${k} (${l.length})`); l.forEach(c => out.push(`    · ${c.where}: ${c.said ? `“${c.said.length > 70 ? c.said.slice(0, 67) + '…' : c.said}” — ` : ''}${c.why}${c.did ? ` → ${c.did}` : ''}`)); });
  return out;
}
/** Console: the last New listing's trace (raw AI answer vs what each check left). */
function cnWhyReport() {
  const lines = cnWhyLines(cnS().gen);
  const t = lines.length ? lines.join('\n') : 'Nothing written yet — Mix or Prepare first.';
  if (typeof console !== 'undefined') console.log(t);
  return t;
}

/* ----- THE KEYWORDS: their words, after ours ----- */
/** Every word of their titles, Item Highlights, bullets and descriptions: [{ w, n (how many of them use it), f (times) }] — no brand
 *  names, small words, numbers, care or filler words — the most shared first. */
function cnKwComp() {
  const comps = cnS().comps;
  return cnMemo('kw', () => {
    const brand = new Set(cnBrandList().flatMap(b => b.k.split(' ')));
    const per = new Map(), tot = new Map();
    comps.forEach(c => {
      const seen = new Set();
      [c.title, c.hl, c.desc].concat(c.bullets || []).join(' ').toLowerCase().split(/[^\p{L}\p{N}'-]+/u).forEach(w0 => {
        const w = w0.replace(/^['-]+|['-]+$/g, '').replace(/['’]s$/, '');
        if (w.length < 3 || /\d/.test(w) || CN_STOP.has(w) || CN_KW_DROP.test(w) || CN_KW_WEAK.test(w) || brand.has(w) || CN_ASIN_RE.test(w.toUpperCase())) return;
        tot.set(w, (tot.get(w) || 0) + 1);
        if (!seen.has(w)) { seen.add(w); per.set(w, (per.get(w) || 0) + 1); }
      });
    });
    return [...per.entries()].map(([w, n]) => ({ w, n, f: tot.get(w) })).sort((a, b) => b.n - a.n || b.f - a.f || a.w.localeCompare(b.w)).slice(0, 60);
  });
}
/** The search terms topped up: ours first, then their words the title and ours do not have yet, through our word rules (aiKwClean: our
 *  brands once, no repeats, Amazon's byte limit — what does not fit is left out). → how many of their words were added. */
function cnKwTop(o, fx, titleText) {
  if (!o || !cnS().comps.length) return 0;
  const have = new Set(cnToks(String(o.text || '') + ' ' + String(titleText || '')));
  // (9 Dec 2026, 2nd) points ticked: only the words 2+ of them share, never a filler word or a word of a point not ticked
  const T = cnTruthNow(), need = T.set ? Math.min(2, cnS().comps.length) : 1;
  const add = cnKwComp().filter(x => !have.has(x.w) && !CN_KW_ALONE.test(x.w) && x.n >= need && !(T.set && (CN_TRUTH_GEN.has(x.w) || CN_TRUTH_VERB.test(x.w) || /^(?:traps?|pulls?|sealed)$/.test(x.w) || cnTrKey(x.w).split(' ').some(w => T.noWords.has(w))))).map(x => x.w);
  if (!add.length) return 0;
  const k = cnFix('kw', cnLine(String(o.text || '') + ' ' + add.join(' ')), fx);
  const now = new Set(cnToks(k.text)), n = add.filter(w => now.has(w)).length;
  if (n) { o.text = k.text; o.fixed = [...new Set((o.fixed || []).concat(k.fixed || []))]; o.fromComp = n; }
  return n;
}

/* ----- THE COST, BEFORE THE CLICK ----- */
const CN_MIX_KEY = 'sellora.cn.mixcost';             // the last mix's real cost (this browser)
const CN_PRICE_DEF = { main: [2, 10, 0.1], fast: [0.1, 0.5, 0.01] };   // US $ per million tokens (ListingAI.gs AI_PRICE) until the backend says
const CN_SYS_CHARS = 27000;                          // ListingAI.gs's system prompt + the task's own lines, in characters
/** About what one mix costs (US $): the question's size at the models' prices (the backend's status reply), or the last real one if higher. */
function cnMixEst() {
  const P = (typeof AI !== 'undefined' && AI.price) || {};
  const main = Array.isArray(P.main) ? P.main : CN_PRICE_DEF.main, fast = Array.isArray(P.fast) ? P.fast : CN_PRICE_DEF.fast;
  const d = Math.min(8000, 2500 + cnS().comps.length * 1100);
  const usd = ((CN_SYS_CHARS + d) / 3.5 * main[0] + 4500 * main[1]) / 1e6 + ((CN_SYS_CHARS / 2 + 3000) / 3.5 * fast[0] + 900 * fast[1]) / 1e6;
  let last = 0;
  try { last = typeof localStorage !== 'undefined' ? Number(localStorage.getItem(CN_MIX_KEY)) || 0 : 0; } catch (e) { last = 0; }
  return Math.max(usd, last);
}
const cnUsd = n => (typeof aiUsd === 'function' ? aiUsd(n) : '$' + (Math.round((Number(n) || 0) * 100) / 100).toFixed(2));
/** Can ✨ Mix run? { ok, why, est, month, limit, backend }: the AI set up, the backend's tasks (new_listing; mix_rewrite once competitors
 *  are read), and the month's limit with this mix's cost in it. */
function cnAiState() {
  if (!(typeof aiOn === 'function' && aiOn())) return { ok: false, why: 'the AI is not set up', off: true };
  if (typeof aiHas === 'function' && !aiHas('new_listing')) return { ok: false, why: 'AI comes after the backend update', backend: true };
  if (cnS().comps.length && !(typeof aiHas === 'function' && aiHas('mix_rewrite'))) return { ok: false, why: 'AI mix needs the backend update', backend: true };
  const est = cnMixEst(), month = typeof AI !== 'undefined' && AI.month != null ? Number(AI.month) || 0 : null;
  const limit = (typeof AI !== 'undefined' && AI.limit) || (typeof AI_LIMIT_DEF !== 'undefined' ? AI_LIMIT_DEF : 50);
  if (month != null && month + est > limit) return { ok: false, why: `the monthly AI limit would be passed (${cnUsd(month)} of ${cnUsd(limit)} used)`, est, month, limit, full: true };
  return { ok: true, est, month, limit };
}

/* ============================================================================================
 * 4. GENERATE — ✨ AI (page task new_listing), else our rules from the typed facts; every option fixed and judged
 * ============================================================================================ */
/** The product type's bullet maximum from Amazon's schema (?lfix=schema bullet_point maxItems — read-only; kept). Default 5. */
async function cnBulletMax(pt) {
  const s = cnS();
  const def = CN_BMAX_PT[String(pt || '').toUpperCase()] || CN_BMAX_DEF;
  if (!pt || typeof baCall !== 'function') return s.bmax || def;
  if (s.bmaxPt === pt && s.bmax) return s.bmax;
  try {
    const r = await baCall({ lfix: 'schema', brand: CL.brand, pt, attrs: 'bullet_point' });
    const bp = r && r.attrs && r.attrs.bullet_point;
    s.bmax = Math.max(1, Math.min(10, Number(bp && bp.maxItems) || def));
    s.bmaxSchema = Number(bp && bp.maxItems) || 0;           // (4 Dec 2026, format) Amazon's own maximum, when it was read
  } catch (e) { s.bmax = def; }
  s.bmaxPt = pt;
  return s.bmax;
}
// What the AI is told (&d=, ≤ 8,000 characters): our facts, our title order, the limits, the protected words, the competitors (trimmed).
function cnAiFacts(fx) {
  const s = cnS(), b = s.basics, F = fx.F;
  const avoid = typeof aiAvoid === 'function' ? (() => { try { return aiAvoid(fx.c); } catch (e) { return []; } })() : [];
  let win = [];
  try { win = typeof aiWinWords === 'function' ? aiWinWords(fx.c, '').slice(0, 20).map(e => e.w) : []; } catch (e) { win = []; }
  const d = { ours: { productType: String(b.pt || '').toUpperCase(), product: F.product, colour: cnCaps(b.colour), size: F.fmt || (F.textile ? cnSize(b.size) : cnLine(b.size)), shape: F.shape, material: cnLine(b.material), design: cnName(b.design),
    pack: cnPackText(b.pack), textile: !!F.textile, print: F.print || '', method: typeof pmNow === 'function' ? (pmNow() ? pmNow().label : 'not given — write no print or make words at all') : '' },
    order: F.order, max: 75, hlMax: CN_HL_MAX, kwMax: typeof lrKwMax === 'function' ? lrKwMax(fx.c.cfg) : 249, words: fx.keep.map(p => p.text).slice(0, 20), avoid: avoid.slice(0, 30),
    common: cnCommon(s.comps).map(x => x.w).slice(0, 30), win, competitors: [] };
  // (5 Dec 2026, print method) how it is made, and every other method's words / hand-only claims it must not write
  if (typeof pmNever === 'function') { const pm = pmNow(); d.method = { is: pm ? pm.label : 'not given — write no print or make words at all', write: pm ? pm.title || '' : '', never: pmNever(pm) }; d.avoid = d.avoid.concat(d.method.never.filter(w => !d.avoid.includes(w))).slice(0, 60); }
  const attrsOf = c => Object.entries(c.attrs || {}).map(([k, v]) => `${k}: ${v}`).join('; ');
  // (3 Dec 2026) the writing's sources (listing-copy.js): the facts it may state, our PPC winning words, the scout's words, the competitors' themes
  if (typeof cpyCtxNew === 'function') {
    try {
      const x = cpyCtxNew(fx), f = x.f;
      Object.assign(d, { facts: { care: f.care, seats: f.seats, handBlock: f.block, madeInIndia: f.india, pattern: f.kind, brandName: f.brandFull },
        ppc: x.W.ppc.slice(0, 15).map(e => e.w), scout: x.W.scout.slice(0, 15).map(e => e.w), themes: x.themes, heads: x.heads || Object.values(CPY_HOUSE_HEADS) });   // (4 Dec 2026) the brand + category heading style
      // (4 Dec 2026, format) the format the answer must follow: the bullet count, the headings, the title's order, the source
      // (4 Dec 2026, part B) the type's words: its own (from our listings of it), and the words of other types it must never use
      if (x.voc) d.vocab = { productType: x.voc.pt, own: [...x.voc.own].filter(k => !k.includes(' ')).slice(0, 30), never: (typeof pmNever === 'function' ? pmNever(pmNow()) : []).concat([...x.voc.never.values()].sort((p, q) => (p.sev === q.sev ? (q.share || 0) - (p.share || 0) : p.sev === 'err' ? -1 : 1)).map(v => v.w)).slice(0, 70) };   // (5 Dec 2026) the learned words too (warnings now): the AI avoids them
      if (x.fmt) { const w = x.fmt.write || {}; d.format = { from: x.fmt.from === 'ref' ? 'reference ' + x.fmt.label : x.fmt.from, productType: x.fmt.pt, bullets: x.fmt.count, heads: x.heads || [], noHeads: !!x.fmt.noHeads,
        bulletChars: w.bmax ? [w.bmin, w.bmax] : null, titleOrder: w.title ? w.title.order.map(k => CPY_TK_NAME[k]).join(' · ') : '', titleSeps: w.title ? w.title.seps : {}, shapeWord: !!x.fmt.shapeOk, descParas: w.paras || 0 }; }
    } catch (e) { /* asked without them */ }
  }
  // (9 Dec 2026) THE MIX: the points they make (how many of them say each), and their text WITHOUT their brand names (cnScrub) — the title,
  // Item Highlights, bullets and the start of the description; the answer must never repeat one of their sentences (ListingAI.gs MIX)
  if (s.comps.length) {
    const list = cnBrandList();
    const clean = t => cnScrub(t, list).text;
    // (9 Dec 2026, 2nd) points ticked under "What's true for OUR product?": the points are those (our facts — ours.features), the ones not
    // ticked are not ours (mix.notOurs) and go first in avoid (the backend keeps its first 30)
    const T = cnTruth();
    d.mix = { of: s.comps.length, points: T.set ? T.yes.map(p => { const x = T.offer.find(y => y.p === p); return { p, n: x ? x.n : 0 }; }) : cnPoints().map(p => ({ p: p.p, n: p.n })), never: list.map(x => x.name).slice(0, 20) };
    d.avoid = d.avoid.concat(d.mix.never.filter(w => !d.avoid.includes(w))).slice(0, 70);
    if (T.set) { d.ours.features = T.yes.slice(0, 20); d.mix.notOurs = T.no.slice(0, 20); d.avoid = T.no.concat(d.avoid.filter(w => !T.no.includes(w))).slice(0, 80); }
    for (const c of s.comps) {
      d.competitors.push({ t: clean(c.title).slice(0, 160), h: clean(c.hl || '').slice(0, 150), b: (c.bullets || []).slice(0, 5).map(x => clean(x).slice(0, 170)), d: clean(c.desc || '').slice(0, 300), a: attrsOf(c).slice(0, 240) });
      if (JSON.stringify(d).length > 7600) {
        // too long: the description and Item Highlights go first, then the competitor
        const last = d.competitors[d.competitors.length - 1];
        last.d = ''; last.h = '';
        if (JSON.stringify(d).length > 7600) { d.competitors.pop(); break; }
      }
    }
  }
  return d;
}
/** Without the AI: three titles, the bullets the facts allow, a description, Item Highlights and search terms — from the typed facts only. */
function cnRulesDraft(fx) {
  const b = cnS().basics, F = fx.F;
  if (!F.textile) return cnRulesOther(fx);
  const colour = cnCaps(b.colour), print = F.print || cnLine(b.print), mat = cnCaps(b.material), design = cnName(b.design), prod = F.product, low = prod.toLowerCase();
  const size = F.fmt || cnSize(b.size);
  const at = (t, before, word) => (word && !new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(t) && t.includes(before) ? t.replace(before, word + ' ' + before) : '');
  const max = typeof ttLimits === 'function' ? (ttLimits(fx.c.cfg) || {}).max || 75 : 75;
  const titles = [...new Set([F.order].concat([at(F.order, prod, mat), design ? at(F.order, print || F.shape || prod, design) : ''].filter(t => t && t.length <= max)))];
  const inches = size.replace(/\s*Inch$/i, ' inches');
  // (2 Dec 2026) up to the category's maximum (7 for TABLECLOTH), each from a fact we have — never a claim we were not given ("printed in our
  // own studio"), never filler ("the material is the one named here and on the label")
  const hand = /block|hand/i.test(print), care = cnCareOf(), pack = cnPackText(b.pack), use = cnUseOf(prod).says;
  const bullets = [
    /block/i.test(print) && `Hand block printed: every ${colour} ${low} is printed by hand with carved wooden blocks, so each piece is a little different from the next.`,
    size && `Size: ${inches}${F.shape ? `, ${F.shape.toLowerCase()}` : ''} — check the measurements of your table or room before you order, so it fits the way you want.`,
    mat && `Material: made of ${mat.toLowerCase()}.`,
    design && `Design: the ${design} pattern in ${colour}${print && !/block/i.test(print) ? `, ${print.toLowerCase()}` : ''}.`,
    `Colour: ${colour}. Colours may look a little different on screens${hand ? ', and hand printing makes every piece its own' : ''}.`,
    use && `For your home: a ${F.shape ? F.shape.toLowerCase() + ' ' : ''}${low} ${use}.`,
    care && `Care: ${care.replace(/\.$/, '')}.`,
    pack && `In the box: ${pack.charAt(0).toLowerCase() + pack.slice(1)}.`,
  ].filter(Boolean);
  // (3 Dec 2026) the writing (listing-copy.js): Item Highlights, bullets, description and search keywords like a top copywriter — from the
  // facts, our PPC / scout words and the competitors' themes; the titles above unchanged. The old plain text only if that cannot run.
  if (typeof cpyWrite === 'function') {
    // (4 Dec 2026) Item Highlights never repeat a word of ANY of the title options (the one picked may add the material or the design)
    try {
      const cx = cpyCtxNew(fx), lim = typeof ttLimits === 'function' ? ttLimits(fx.c.cfg) || {} : {};
      const w = cpyWrite(Object.assign(cx, { hlTitle: cpyHlTitleOf(titles, cx.f, lim) }), { max: cnS().bmax || CN_BMAX_DEF });
      if (w.bullets.length) return { titles, bullets: w.bullets, hl: w.hl, desc: w.desc, kw: w.kw };
    } catch (e) { console.error('Create Listing: the writing could not run', e); }
  }
  const desc = cnRulesDesc(fx, { colour, prod, design, print, size: inches, shape: F.shape, mat, care });
  // the search words: use / occasion / style first, never a word the title has (the colour, print, shape, product, size are all in it)
  const kw = cnRulesKw(fx, prod, [mat, design], titles[0]);
  const hl = [colour, print, F.shape, prod, size].filter(Boolean).join(' ');
  return { titles, bullets, hl, desc, kw };
}
/** Any other product (not one of our textiles): only what the person typed — the title in its order, a bullet per fact, no textile word. */
function cnRulesOther(fx) {
  const b = cnS().basics, F = fx.F;
  const mat = cnCaps(b.material), colour = cnCaps(b.colour), prod = F.product, size = cnLine(b.size), pack = cnPackText(b.pack), design = cnName(b.design);
  const max = typeof ttLimits === 'function' ? (ttLimits(fx.c.cfg) || {}).max || 75 : 75;
  const short = [F.brand, mat, prod].filter(Boolean).join(' ') + (size ? ' ' + size : '') + (pack ? (size ? ', ' : ' ') + pack : '');
  const titles = [...new Set([F.order].concat([short.replace(/\s{2,}/g, ' ').trim()].filter(t => t && t.length <= max)))];
  const bullets = [
    size && `Size: ${size}${pack ? ` — ${pack.toLowerCase()}` : ''}.`,
    mat && `Material: ${mat.toLowerCase()}.`,
    colour && `Colour: ${colour}.`,
    !size && pack && `In the box: ${pack.toLowerCase()}.`,
  ].filter(Boolean);
  const desc = [`${F.brand ? F.brand + ' ' : ''}${prod}${design ? ` in the ${design} design` : ''}.`, size && `Size ${size}${pack ? ', ' + pack.toLowerCase() : ''}.`, mat && `Made of ${mat.toLowerCase()}.`, colour && `Colour: ${colour}.`, cnCareOf() && `Care: ${cnCareOf().replace(/\.$/, '')}.`].filter(Boolean).join(' ');
  const kw = cnRulesKw(fx, prod, [mat, colour], titles[0]);
  const hl = [mat, prod, size, pack].filter(Boolean).join(', ');
  // (9 Dec 2026, 2nd) the points ticked under "What's true for OUR product?": a bullet each (then the typed facts), a description from them;
  // Item Highlights are made after the titles are known (cnHlFix: the points and their words, no title word)
  if (cnTruthNow().set && typeof cpyTruthBullets === 'function') {
    let f = null;
    try { f = cpyCtxNew(fx).f; } catch (e) { f = null; }
    if (f && f.truth.length) {
      const max = cnS().bcount || cnS().bmax || CN_BMAX_DEF, tb = cpyTruthBullets(f, max);
      const det = [size && `This one is size ${size}${pack ? `, ${pack.toLowerCase()}` : ''}.`, mat && `It is made with ${mat.toLowerCase()}.`, colour && `The colour is ${colour}.`, 'Check the size before you order, so you get the one you need.'].filter(Boolean).join(' ');
      return { titles, bullets: tb.length < max ? tb.concat([`SIZE & DETAILS - ${det}`]) : tb, hl: '', desc: cpyTruthDesc(f), kw };
    }
  }
  return { titles, bullets, hl, desc, kw };
}
/** Our fixes on one option: title (aiTitleAutoFix in OUR order), bullets / description / highlights (aiTextSwap: sizes as typed,
 *  another size or shape flagged), search terms (aiKwClean: our word rules, 249 bytes). → { text, fixed, left }. */
function cnFix(field, text, fx) {
  const out = { text, fixed: [], left: [] };
  try {
    if (field === 'title') {
      if (typeof aiTitleAutoFix === 'function') { const a = aiTitleAutoFix(text, fx.F, fx.c); out.text = a.text; out.fixed = a.fixed; }
      // (4 Dec 2026) the shape word the size says (60x60 Square, 120x80 Rectangle, 90 Round; Oval only when typed) — one shape word only
      if (fx.F.textile && typeof cpyTitleShape === 'function') { const sh = cpyTitleShape(out.text, fx.F.fmt || cnS().basics.size, { shape: cnS().basics.shape }); out.text = sh.text; out.fixed = out.fixed.concat(sh.fixed); }
      // (4 Dec 2026, format) the order and separators of the Reference ASIN's title / of our listings of this type; no shape where none is used
      if (typeof cpyFmtFor === 'function') { const fm = cpyFmtFor({ pt: cnS().basics.pt || CL.pt }), tf = cpyTitleFmt(out.text, fm, fx.F); out.text = tf.text; out.fixed = out.fixed.concat(tf.fixed); }
    }
    else if (field === 'kw' && typeof aiKwClean === 'function') { const k = aiKwClean(fx.c, text, '', { F: fx.F }); out.text = k.text; out.fixed = k.fixed || []; out.removed = k.removed || []; }
    else if (typeof aiTextSwap === 'function') { const w = aiTextSwap(text, fx.F, field === 'hl' ? 'Item Highlights' : field === 'bullet' ? 'this bullet' : undefined); out.text = w.value; out.fixed = w.fixed; out.left = w.left; }
    // another product: "Hand Block Print" out of the title (unless typed) — any other textile word is flagged (cnLeaks), never guessed away
    if (field === 'title' && !fx.F.textile && !/block/i.test(fx.F.print || '')) out.text = String(out.text).replace(/\s*\bhand[\s-]*block[\s-]*print(?:ed)?\b/gi, m => { out.fixed.push(`Removed "${m.trim()}"`); return ''; }).replace(/\s{2,}/g, ' ').trim();
  } catch (e) { /* shown as written; the checks still run */ }
  out.fixed = [...new Set(out.fixed)];
  return out;
}
/** (13 Dec 2026) THE REFERENCE ASIN = THE COPY-FROM SKU of a new listing (text-model.js tmSrc): its title, Item Highlights, 5 bullets,
 *  description and search terms word for word with ONLY our values changed (design name, pack, colour, size, shape). The title cut to 74
 *  when ours make it longer (never made longer or reordered); bullets its first 5 — fewer: ours in its heading style, said (tmFive);
 *  a field it has not got: ours. Nothing else rewritten — what fails a check is shown under it with its fix. → s.gen (by: 'model'). */
function cnDitto(T, fx) {
  const s = cnS(), b = s.basics;
  const F = cnWith(() => aiTitleFacts(fx.c, { colour: cnLine(b.colour), size: cnSize(b.size), srcTitle: T.t, srcColour: T.colour, srcSize: T.size }));
  F.brand = fx.F.brand || F.brand; F.textile = fx.F.textile;
  const fy = Object.assign({}, fx, { F });
  const ours = { design: cnLine(b.design), pack: cnLine(b.pack) };
  const swap = (text, what) => {
    const ou = typeof tmOurs === 'function' ? tmOurs(text, T, ours) : { text, fixed: [] };
    const w = typeof aiTextSwap === 'function' ? aiTextSwap(ou.text, F, what) : { value: ou.text, fixed: [], left: [] };
    return { text: String(w.value || '').trim(), fixed: [...new Set(ou.fixed.concat(w.fixed || []))], left: w.left || [], was: text };
  };
  let rules = null;
  const ruled = () => { if (!rules) { try { rules = cnRulesDraft(fx); } catch (e) { rules = { titles: [], bullets: [], hl: '', desc: '', kw: '' }; } } return rules; };
  // the title: the model's word for word, our values in, cut to 74 only when ours make it longer
  let title = null;
  if (T.t) {
    const ou = typeof tmOurs === 'function' ? tmOurs(T.t, T, ours) : { text: T.t, fixed: [] };
    const af = typeof aiTitleAutoFix === 'function' ? cnWith(() => aiTitleAutoFix(ou.text, F, fx.c)) : { text: ou.text, fixed: [] };
    let t = af.text, fixed = ou.fixed.concat(af.fixed);
    const mp = typeof tmParts === 'function' ? tmParts({ t: T.t, colour: T.colour, size: T.size }) : null;
    if (F.textile && typeof cpyTitleShape === 'function') { const sh = cpyTitleShape(t, F.fmt || cnSize(b.size), Object.assign({ shape: b.shape }, mp && !mp.shape ? { add: false } : {})); t = sh.text; fixed = fixed.concat(sh.fixed); }
    if (typeof tmTitleFit === 'function') { const tf = tmTitleFit(t, { colour: cnLine(b.colour), size: cnSize(b.size) }, { grow: false, claims: false }); t = tf.text; fixed = fixed.concat(tf.fixed); }
    title = { text: t, fixed: [...new Set(fixed)], left: [], was: T.t };
    if (typeof clPmTitle === 'function') clPmTitle(title);              // how it is made, once answered (our value)
  } else title = Object.assign({ was: '' }, cnFix('title', (ruled().titles || [])[0] || F.order || '', fx));
  // exactly 5 bullets: its first 5; fewer → ours in its heading style (said on the card)
  const five = typeof tmFive === 'function' ? tmFive(T.bl, T.bl.length < 5 ? ruled().bullets : []) : { bl: T.bl.slice(0, 5), cut: T.bl.slice(5), filled: [], had: T.bl.length };
  const bullets = five.bl.map((x, i) => (five.filled.includes(i) ? Object.assign({ was: x, ours: true }, cnFix('bullet', x, fy)) : swap(x, 'this bullet')));
  const hl = T.hl ? swap(T.hl, 'Item Highlights') : cnFix('hl', cnLine(ruled().hl), fx);
  const desc = T.d ? swap(String(T.d).trim(), 'the description') : cnFix('desc', String(ruled().desc || '').trim(), fx);
  const kw = T.kw ? swap(T.kw, 'the search terms') : cnFix('kw', cnLine(ruled().kw), fx);
  const own = [!T.t && 'title', !T.hl && 'Item Highlights', !String(T.d || '').trim() && 'description', !T.kw && 'search terms'].filter(Boolean);
  const g = s.gen = { by: 'model', from: T.sku, five, why: '', cost: 0, at: Date.now(), titles: [title], pick: 0, bullets, order: bullets.map((x, i) => i), on: bullets.map(() => true),
    hl, desc, kw, picked: {}, own, trace: { snaps: [], cuts: [] } };
  cnSnap(g.trace, `${T.sku}'s own text`, { titles: [T.t], bullets: T.bl, hl: T.hl, desc: T.d, kw: T.kw });
  cnSnap(g.trace, 'only our values changed', g);
  CN_MEMO.clear();
  CL.busy = '';
  const fiveSay = typeof tmFiveText === 'function' ? tmFiveText(five, T.sku) : '';
  CL.msg = `Prepared from ${T.sku}'s own text (the Reference ASIN) — only our values changed (colour, size, shape, pack, design); 5 bullets${fiveSay ? ` — ${fiveSay}` : ''}${own.length ? `. It has no ${own.join(', ')}: written by our rules` : ''}. What falls short of our rules is shown under each field — ✨ Ask the AI writes new text.`;
  if (typeof clDraftSoon === 'function') clDraftSoon();
  clDraw();
  return g;
}
/** ✨ Generate / Mix (a click). The AI when it is set up (one question, every option), else our rules; each option fixed by our rules.
 *  o.rules: "Prepare from our rules" — no AI call at all. (9 Dec 2026) With competitors read: ✨ Mix only when the backend has the mix
 *  (mix_rewrite) and the month's limit has room for it — else our rules, and the button says why. Then THE MIX'S POLISH, in this order:
 *  their brand names out → the search terms topped up with their words → no sentence close to theirs → the quality gate → once more. */
async function cnGenerate(o) {
  o = o || {};
  const s = cnS(), b = s.basics;
  const miss = cnTextile(b.pt) ? [!b.pt && 'product type', !cnLine(b.colour) && 'colour', !cnLine(b.size) && 'size'].filter(Boolean) : [!b.pt && 'product type', !cnLine(b.product) && 'product name'].filter(Boolean);
  if (miss.length) { CL.msg = `Type the ${miss.join(', ')} first.`; clDraw(); return null; }
  CL.busy = 'cngen'; CL.msg = ''; clDraw();
  let bmax = await cnBulletMax(String(b.pt).toUpperCase()), bcount = bmax;
  // (4 Dec 2026, format) the format's own count is written and ticked: 7 for a table linen, the Reference ASIN's / our listings' count for
  // any other type ("N of M allowed" stays Amazon's maximum; when the schema was not read, at least the format's count)
  try { const fc = typeof cpyFmtFor === 'function' && cnRich(b.pt) ? cpyFmtFor({ pt: String(b.pt).toUpperCase(), max: s.bmaxSchema || 0 }).count : 0; if (fc) { bcount = fc; if (!s.bmaxSchema) bmax = Math.max(bmax, fc); } } catch (e) { /* the schema's */ }
  bcount = Math.min(bmax || 5, 5);                                     // (13 Dec 2026) exactly 5 bullets, every category
  s.bmax = bmax; s.bcount = bcount;                                    // (3 Dec 2026) the rules write exactly the category maximum
  const fx = cnFacts();
  // (13 Dec 2026) THE REFERENCE ASIN = THE COPY-FROM SKU: "Generate" and "Prepare from our rules" both copy its text (cnDitto); only
  // ✨ Ask the AI (o.ai) asks
  const T = !o.ai && typeof tmSrc === 'function' ? tmSrc() : null;
  if (T && (T.t || T.bl.length)) {
    try { cnDitto(T, fx); } catch (e) { console.error('Create Listing: the Reference ASIN text could not be copied', e); CL.busy = ''; CL.msg = 'The Reference ASIN\'s text could not be copied — ✨ Ask the AI, or clear the Reference ASIN to prepare from our rules.'; clDraw(); return null; }
    return s.gen;
  }
  const ai = typeof aiAsk === 'function' && typeof aiOn === 'function' && aiOn();
  let raw = null, by = 'rules', why = '', cost = 0;
  // (2 Dec 2026) asked only when the backend lists new_listing; an answer later than 25 s is not waited for — our rules write it
  let note = '';
  const st = cnAiState();
  if (o.rules) note = '';
  else if (ai && !st.ok) note = st.why;
  else if (ai) {
    if (typeof kwLoad === 'function' && typeof KW !== 'undefined' && !KW.loaded) { try { await kwLoad(); } catch (e) { /* asked without the winning words */ } }
    const r = await aiAsk('new_listing', CL.brand, '', { d: cnAiFacts(fx), style: typeof aiStyleParam === 'function' ? aiStyleParam(String(b.pt).toUpperCase()) : '' });
    if (r && r.ok && r.result) { const v = r.result; raw = { titles: v.titles || [], bullets: v.bullets || [], hl: v.highlights || '', desc: v.descriptions || v.description || '', kw: v.kw || '' }; by = 'ai'; cost = r.costUsd || 0; }
    else if (r && r.timeout) note = "AI didn't answer";
    else why = (r && r.reason) || 'the AI gave no answer';
  }
  // (9 Dec 2026, 2nd) WHY IT CHANGED: the AI's answer, then what each check left (g.trace — "Why it changed", cnWhyReport())
  const trace = { snaps: [], cuts: [] };
  if (raw) cnSnap(trace, '✨ AI answer', raw);
  // (9 Dec 2026, 2nd) FACTS ONLY, sentence by sentence, before the options are judged — the points ticked are facts; a sentence that says
  // something else is rewritten by the AI (mix_rewrite) or taken out, never the whole bullet thrown away
  // (only for a type without our writer, or with points ticked — a type we write keeps its option-by-option check as before)
  const truthOn = !!s.comps.length && (cnTruthNow().set || !cnRich(b.pt));
  if (raw && truthOn) {
    try { const u = await cnTrueOnly(raw, fx, trace, { ai: by === 'ai' }); cost += u.cost; cnSnap(trace, 'facts only (ticked + typed)', raw); } catch (e) { console.error('Create Listing: the facts check could not run', e); }
  }
  // (3 Dec 2026) the AI's options judged field by field (listing-copy.js cpyCheck): Item Highlights (3 options), each bullet (2 options),
  // the description (2), the keywords — a field that fails is written by our rules instead, and said so
  const picked = {};
  if (raw && typeof cpyPick === 'function') {
    try {
      // the season words cpyPick takes out of the AI's text (said in the trace)
      if (typeof cpySeasonFix === 'function') (raw.bullets || []).forEach((x, i) => cpySeasonFix(Array.isArray(x) ? x[0] : x).removed.forEach(r => trace.cuts.push({ stage: 'season', where: `bullet ${i + 1}`, said: r.word, why: r.why, did: 'taken out' })));
      const rules = cnRulesDraft(fx), ctx = cpyCtxNew(fx);
      ctx.hlTitle = cpyHlTitleOf((raw.titles || []).concat(rules.titles || []), ctx.f, typeof ttLimits === 'function' ? ttLimits(fx.c.cfg) || {} : {});
      const B = cpyPickBullets(raw.bullets, rules.bullets, ctx);
      const H = cpyPick('hl', raw.hl, rules.hl, ctx), D = cpyPick('desc', raw.desc, rules.desc, Object.assign({}, ctx, { bullets: B.text })), K = cpyPick('kw', raw.kw, rules.kw, ctx);
      raw = { titles: raw.titles, bullets: B.text, hl: H.text, desc: D.text, kw: K.text };
      Object.assign(picked, { bullets: B.ai === B.n ? 'ai' : B.ai ? 'mixed' : 'rules', hl: H.by, desc: D.by, kw: K.by });
      (B.whys || []).forEach(w => trace.cuts.push({ stage: 'our checks', where: w.split(':')[0], said: '', why: w.replace(/^bullet \d+: /, '').replace(/ — our rules' bullet used$/, ''), did: "our rules' bullet used" }));
      [['Item Highlights', H], ['description', D], ['search terms', K]].forEach(([where, x]) => { if (x.by === 'rules' && x.why) trace.cuts.push({ stage: 'our checks', where, said: '', why: (x.why.match(/\((.*)\) — written by our rules$/) || [0, x.why])[1], did: "our rules' text used" }); });
      cnSnap(trace, 'our checks (each option judged)', raw);
    } catch (e) { /* the answer as it is; every option is still checked below */ }
  } else if (raw) raw = Object.assign({}, raw, { hl: Array.isArray(raw.hl) ? raw.hl[0] || '' : raw.hl, desc: Array.isArray(raw.desc) ? raw.desc[0] || '' : raw.desc, bullets: (raw.bullets || []).map(x => (Array.isArray(x) ? x[0] : x)) });
  if (!raw) { raw = cnRulesDraft(fx); cnSnap(trace, 'our rules (no AI)', raw); }
  const lim = typeof ttLimits === 'function' ? ttLimits(fx.c.cfg) || {} : {}, tMin = lim.min || 60, tMax = lim.max || 75;
  let tctx = null;
  try { tctx = typeof cpyCtxNew === 'function' ? cpyCtxNew(fx) : null; } catch (e) { tctx = null; }
  // (9 Dec 2026, 2nd) a type without our writer, or points ticked (truthOn above): the title filled from the ticked points and the words most of their titles share
  const longer = o => {
    if (o.text.length >= tMin || !tctx || typeof cpyTitleLong !== 'function') return o;
    let t2 = cpyTitleLong(o.text, tctx.f, { min: tMin, max: tMax });
    if (t2.length < tMin && truthOn) t2 = cnTitleFill(t2, tctx.f, { min: tMin, max: tMax });
    if (t2 === o.text) return o;
    const o2 = cnFix('title', t2, fx);
    return Object.assign(o2, { was: o.was, fixed: [...new Set((o.fixed || []).concat(o2.fixed || [], [`made longer: ${o.text.length} → ${o2.text.length} characters (${tMin}–${tMax})`]))] });
  };
  const seenT = new Set();
  let titles = (raw.titles || []).slice(0, CN_TITLES).map(t => longer(Object.assign({ was: t }, cnFix('title', cnLine(t), fx)))).filter(o => { const k = o.text.toLowerCase(); if (seenT.has(k)) return false; seenT.add(k); return true; });
  const inRange = titles.filter(o => o.text.length >= tMin && o.text.length <= tMax);
  titles = inRange.length ? inRange : titles.sort((a, z) => z.text.length - a.text.length).slice(0, 1);
  const bullets = (raw.bullets || []).slice(0, CN_BULLETS).map(t => Object.assign({ was: t }, cnFix('bullet', cnLine(t), fx)));
  // the best passing title picked (the longest that passes every title rule), never a short one
  let pick = 0;
  try { const ok = titles.map((o, i) => [i, cnJudge('title', o.text).pass, o.text.length]); const best = ok.filter(x => x[1]).sort((a, z) => z[2] - a[2])[0] || ok.sort((a, z) => z[2] - a[2])[0]; pick = best ? best[0] : 0; } catch (e) { pick = 0; }
  const g = s.gen = { by, why, cost, at: Date.now(), titles, pick, bullets, order: bullets.map((x, i) => i), on: bullets.map((x, i) => i < (by === 'rules' || picked.bullets ? bcount : Math.min(bcount, CN_BMAX_DEF))),
    hl: cnFix('hl', cnLine(raw.hl), fx), desc: cnFix('desc', String(raw.desc || '').trim(), fx), kw: cnFix('kw', cnLine(raw.kw), fx), picked, trace };
  cnSnap(trace, 'our fixes (sizes, order, words)', g);
  // (9 Dec 2026) THE MIX'S POLISH: their brand names out, their words after ours in the search terms, no sentence close to theirs
  let mix = null;
  if (s.comps.length) {
    mix = { of: s.comps.length, brands: cnScrubGen(g), kw: cnKwTop(g.kw, fx, (titles[pick] || titles[0] || {}).text || ''), close: 0 };
    try { const u = await cnUnclose(g, fx, { ai: by === 'ai' }); mix.close = u.n; cost += u.cost; } catch (e) { console.error('Create Listing: the close-sentence check could not run', e); }
    cnSnap(trace, 'their brands out, closeness', g);
  }
  // (9 Dec 2026, 2nd) Item Highlights 100–125 from the ticked points and their words, no word of a title
  if (truthOn) { try { if (cnHlFix(g, fx)) trace.cuts.push({ stage: 'fill', where: 'Item Highlights', said: '', why: 'under 100 characters, or a title word / a claim in it', did: 'made from the points you ticked and their words' }); } catch (e) { /* as it is */ } }
  // (5 Dec 2026) THE QUALITY GATE (create-quality.js): what falls short made up from the next source, then "Quality 100/100" or what is missing
  try { if (typeof cqGate === 'function') cqGate(g, { f: tctx && tctx.f, ctx: tctx && Object.assign(tctx, { add: true }), count: bcount, heads: !!(tctx && tctx.heads && tctx.heads.length) }); } catch (e) { /* shown as written */ }
  (g.selfFix || []).forEach(l => { const m = String(l).match(/^([^:]+):\s*(?:"([^"]*?)…?"\s*—\s*)?(.*)$/); if (m) trace.cuts.push({ stage: 'quality gate', where: m[1], said: m[2] || '', why: m[3], did: /left unticked/.test(l) ? 'bullet left unticked' : m[2] ? 'taken out — made up from true sentences' : '' }); });
  cnSnap(trace, 'quality gate (true sentences)', g);
  // …and once more after the gate (what it added came from our sources — still checked): our rules only, no second question
  if (mix) { try { const u2 = await cnUnclose(g, fx, { ai: false }); mix.close += u2.n; mix.brands += cnScrubGen(g); } catch (e) { /* the first pass stands */ } }
  // the closeness and brand-name changes, from each field's notes
  [['title', g.titles[g.pick]], ['Item Highlights', g.hl], ['description', g.desc]].concat(g.bullets.map((x, i) => [`bullet ${i + 1}`, x])).forEach(([where, x]) => ((x && x.fixed) || []).forEach(l => {
    if (/close to|brand name|their brand|“[^”]+” out|trademark/i.test(l)) trace.cuts.push({ stage: 'competitors', where, said: '', why: l, did: '' });
  }));
  cnSnap(trace, 'final', g);
  g.mix = mix; g.cost = cost;
  if (by === 'ai' && mix && cost > 0) { try { if (typeof localStorage !== 'undefined') localStorage.setItem(CN_MIX_KEY, String(cost)); } catch (e) { /* not kept */ } }
  s.bmax = bmax;
  CN_MEMO.clear();
  CL.busy = '';
  const mixSay = mix ? ` From ${mix.of} competitor${mix.of === 1 ? '' : 's'}: ${mix.brands ? `${mix.brands} brand name${mix.brands === 1 ? '' : 's'} taken out, ` : ''}${mix.close ? `${mix.close} sentence${mix.close === 1 ? '' : 's'} close to theirs made our own, ` : 'no sentence close to theirs, '}${mix.kw ? `${mix.kw} of their words added to the search terms` : 'search terms checked against their words'}.` : '';
  CL.msg = (by === 'ai' ? `✨ Written: ${titles.length} titles, ${bullets.length} bullets, Item Highlights, a description and search terms — each fixed and checked by our rules.`
    : o.rules ? 'Prepared by our rules from the facts you typed — add what only you know by hand.'
    : note === "AI didn't answer" ? "AI didn't answer — using our rules: prepared from the facts you typed — add what only you know by hand."
      : note ? `Prepared by our rules (${note}) — add what only you know by hand.`
        : `Prepared by our rules from the facts you typed${why ? ` (the AI: ${why})` : ' (the AI is not set up)'} — add what only you know by hand.`) + mixSay;
  s.gen.why = s.gen.why || note;
  if (typeof clDraftSoon === 'function') clDraftSoon();
  clDraw();
  return s.gen;
}
/* ----- the checks of each option (the same aiCheck as every suggestion) + the copied-phrase guard; kept until the options change ----- */
const CN_MEMO = new Map();
function cnJudge(field, text) {
  const k = field + '\u0001' + JSON.stringify(text) + '\u0001' + JSON.stringify(cnS().basics) + '\u0001' + CL.brand;
  if (CN_MEMO.has(k)) return CN_MEMO.get(k);
  const fx = cnFacts();
  let r = { pass: true, fails: [], notes: [] };
  if (typeof aiCheck === 'function') {
    try {
      r = cnWith(() => (typeof clWithCat === 'function' ? clWithCat : f => f())(() => field === 'title' ? aiCheck(fx.c, 'title', text, { keep: fx.keep })
        : field === 'bullet' ? aiCheck(fx.c, 'bullets', [text]) : field === 'hl' ? aiCheck(fx.c, 'hl', text, { hlMax: CN_HL_MAX }) : field === 'kw' ? aiCheck(fx.c, 'kw', text, { ai: true }) : aiCheck(fx.c, 'desc', text)));
    } catch (e) { r = { pass: false, fails: ['the rules could not be run here'], notes: [] }; }
  }
  // per bullet: the count of the whole set is not this bullet's problem; another product: our textile keyword rules do not apply
  const textile = cnTextile(cnS().basics.pt || CL.pt);
  const fails = (r.fails || []).filter(f => !(field === 'bullet' && /bullets? — \d+ are asked for|bullet\(s\) — Listing Rules want \d+/.test(f)))
    .filter(f => textile || !/block print|hand block|title keyword missing/i.test(f)).map(f => String(f).replace(/^(still|would add): /, ''));
  // (9 Dec 2026) bullets, Item Highlights, the description: sentence by sentence (cnClose — the same, 6+ words in a row, mostly the same);
  // the title and search terms: the 8-word run as before; and any competitor's brand name still in it
  const comps = cnS().comps;
  const close = field === 'title' || field === 'kw' ? [] : cnClose(text, comps);
  if (close.length) cnCloseText(close).forEach(f => fails.push(f));
  else cnCopiedText(cnCopied(text, comps)).forEach(f => fails.push(f));
  if (comps.length) cnScrub(Array.isArray(text) ? text.join(' ') : text, cnBrandList(), { ipg: false }).removed.filter(x => x.why !== 'a trademark mark')
    .forEach(x => fails.push(`names “${x.w}” (${x.why})`));
  cnLeaks(text).forEach(f => fails.push(f));
  if (typeof pmRuleFail === 'function') { for (let i = fails.length - 1; i >= 0; i--) if (pmRuleFail(fails[i])) fails.splice(i, 1); }
  const out = { pass: !fails.length, fails, notes: r.notes || [] };
  CN_MEMO.set(k, out);
  return out;
}

/* ============================================================================================
 * 5. USE SELECTED — into the normal Create Listing form
 * ============================================================================================ */
// The ticked bullets in their order.
const cnPicked = g => (g ? g.order.filter(i => g.on[i] && g.bullets[i]).map(i => g.bullets[i].text) : []);
// The item type keyword: the one our own listings of this product type use most, else the competitors' most common one, else ''.
function cnItkOf(pt, comps) {
  const n = {};
  if (typeof lmGet === 'function') ['SP', 'CPC'].forEach(b => ((typeof HEALTH !== 'undefined' && HEALTH[b] && HEALTH[b].rows) || []).forEach(r => { const m = lmGet(r.sku, b); if (m && m.pt === pt && m.itk) n[m.itk] = (n[m.itk] || 0) + 1; }));
  if (!Object.keys(n).length) (comps || []).forEach(c => { if (c.itk && (!c.pt || c.pt === pt)) n[c.itk] = (n[c.itk] || 0) + 1; });
  return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || '';
}
// The theme our own listings of this product type use most (the ListingMatch cache), else SIZE/COLOR.
function cnThemeOf(pt) {
  const n = {};
  if (typeof lmGet === 'function') ['SP', 'CPC'].forEach(b => ((typeof HEALTH !== 'undefined' && HEALTH[b] && HEALTH[b].rows) || []).forEach(r => { const m = lmGet(r.sku, b); if (m && m.pt === pt && m.theme) n[m.theme] = (n[m.theme] || 0) + 1; }));
  return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || 'SIZE/COLOR';
}
async function cnUse() {
  const s = cnS(), g = s.gen, b = s.basics;
  if (!g) return null;
  const title = (g.titles[g.pick] || g.titles[0] || {}).text || '';
  const bl = cnPicked(g);
  const pt = String(b.pt || '').toUpperCase();
  Object.assign(CL, { mode: 'new', src: '', cloned: '', srcTitle: '', srcColour: '', srcSize: '', attrs: {}, readAll: false, pt, colour: cnCaps(b.colour), size: cnSize(b.size), price: b.price || CL.price,
    title, bullets: bl.concat(['', '', '', '', '']).slice(0, Math.max(5, bl.length)), desc: g.desc.text || '', kw: g.kw.text || '', ai: {}, amz: null, sent: null,
    schema: CL.schema && CL.schema.pt === pt ? CL.schema : null, newFamily: true, theme: CL.theme && CL.newFamily ? CL.theme : cnThemeOf(pt) });
  CL.fields = Object.assign({}, CL.fields || {});
  if (g.hl.text) CL.fields[CN_HL_ATTR] = g.hl.text;
  if (cnLine(b.material)) CL.fields.material = cnCaps(b.material);
  // the item type keyword our own listings of this product type use (else the competitors') — Amazon asks it of most product types
  const itk = cnItkOf(pt, s.comps);
  if (itk && !CL.fields.item_type_keyword) CL.fields.item_type_keyword = itk;
  if (!CL.parentSku) CL.parentSku = '';
  // the search terms judged against the title picked: the box's own rule ("Suggest search terms": a word the title has is not wasted twice)
  if (typeof clKwSuggest === 'function' && g.by !== 'model') { try { clKwSuggest(); } catch (e) { /* kept as written */ } }
  if (g.by === 'ai') CL.aiUsed = (CL.aiUsed || []).concat([title]);
  s.used = true;
  CL.msg = `Put in the form: the title, ${bl.length} bullet${bl.length === 1 ? '' : 's'}, Item Highlights, the description and search terms. Type the new SKU (and the new family's parent SKU), then the checks below.`;
  if (typeof clDraftSoon === 'function') clDraftSoon();
  clDraw();
  if (!CL.schema && CL.pt && typeof clSchemaRead === 'function') await clSchemaRead();
  return true;
}

/* ============================================================================================
 * 6. THE SCREEN (inside Create Listing's "1 · Start" card)
 * ============================================================================================ */
/** The two start cards. */
function cnModeHtml() {
  const on = cnOn();
  const b = (v, t, sub) => `<button type="button" class="cn-mode${(v === 'new') === on ? ' is-on' : ''}" data-cl="mode" data-cl-v="${v}" role="tab" aria-selected="${(v === 'new') === on}"><b>${t}</b><small>${sub}</small></button>`;
  return `<div class="cn-modes" role="tablist" aria-label="How to start">${b('clone', 'A · From our SKU (existing)', 'A new colour or size in one of our families — copies its product type, parent and attributes.')}`
    + `${b('new', 'B · New — from competitors', 'A product we do not sell yet — learn from up to 5 competitor listings, then write our own.')}</div>`;
}
const cnHelp = t => `<div class="cn-help muted">${t}</div>`;
function cnCompHtml(c) {
  const money = n => '$' + Number(n).toFixed(2);
  const attrs = CN_ATTRS.filter(([k]) => c.attrs[k]).map(([k, label]) => `<div><span class="muted">${label}</span> ${cnEsc(c.attrs[k])}</div>`).join('');
  return `<div class="cn-comp" data-cn-comp="${cnEsc(c.asin)}"><div class="cn-comp-h"><b class="ui-mono">${cnEsc(c.asin)}</b>${c.brand ? ` <span class="muted">· ${cnEsc(c.brand)}</span>` : ''}</div>`
    + `<div class="cn-comp-t" title="${cnEsc(c.title)}">${cnEsc(c.title || '— no title read')}</div>`
    + `<div class="cn-comp-k">${c.rank ? `<span>BSR <b>#${c.rank.r.toLocaleString('en-US')}</b>${c.rank.c ? ' in ' + cnEsc(c.rank.c) : ''}</span>` : ''}${c.price ? `<span><b>${money(c.price)}</b></span>` : ''}${c.pt ? `<span class="ui-mono">${cnEsc(c.pt)}</span>` : ''}${c.imgN != null ? `<span>${c.imgN} picture${c.imgN === 1 ? '' : 's'}</span>` : ''}</div>`
    + (c.path || c.browse ? `<div class="cn-comp-p muted" title="${cnEsc(c.path || c.browse)}">${cnEsc(c.path || c.browse)}</div>` : '')
    + `<div class="cn-comp-a">${attrs || '<span class="muted">No key attributes read</span>'}</div>`
    + (c.bullets.length ? `<details class="cn-comp-b"><summary>${c.bullets.length} bullet${c.bullets.length === 1 ? '' : 's'}</summary><ol>${c.bullets.map(x => `<li>${cnEsc(x)}</li>`).join('')}</ol></details>` : '')
    + (c.missing.length ? `<div class="cn-comp-m muted">Not read: ${cnEsc(c.missing.join(', '))}</div>` : '') + '</div>';
}
const cnChk = (r, field) => (!r ? '' : r.pass ? '<div class="tt-chk">✓ Passes every rule we check</div>' : `<div class="tt-chk is-bad">${typeof clPrio === 'function' ? clPrio(r.fails, field === 'bullet' ? 'bullets' : field) : ''} ✕ ${cnEsc(r.fails.join(' · '))}</div>`);
const cnFixed = o => (o && o.fixed && o.fixed.length ? `<p class="ai-clean ai-fixed" data-ai-fixed>Fixed: ${o.fixed.map(cnEsc).join(' · ')}</p>` : '')
  + (o && o.left && o.left.length ? `<div class="tt-chk is-bad">✕ ${cnEsc(o.left.join(' · '))}</div>` : '');
/* (9 Dec 2026) THE MIX ON SCREEN: each pasted ASIN's read, the side-by-side comparison with the points they make, the attributes' votes */
/** Each pasted ASIN: ✓ read / not found on amazon.com / Amazon busy / could not be read / not an ASIN — Retry for the ones that failed. */
function cnFetchListHtml() {
  const s = cnS(), p = cnParse(s.input);
  const clip = (t, n) => (t.length > n ? t.slice(0, n - 1) + '…' : t);
  const items = p.asins.filter(a => s.st[a]).map(a => {
    const x = s.st[a], c = s.comps.find(y => y.asin === a);
    const said = x.k === 'ok' ? `<span class="muted">${cnEsc(c ? clip((c.brand ? c.brand + ' · ' : '') + (c.title || ''), 70) : 'read')}${c && c.imgN != null ? ` · ${c.imgN} picture${c.imgN === 1 ? '' : 's'}` : ''}</span>`
      : `<span class="${x.k === 'notfound' ? 'cn-st-no' : 'err'}">${cnEsc(cnStWord(x))}</span>`;
    return `<li class="cn-st is-${x.k}" data-cn-st="${cnEsc(a)}">${x.k === 'ok' ? '<span class="ff-ok">✓</span>' : '<span class="err">✕</span>'} <b class="ui-mono">${cnEsc(a)}</b> ${said}</li>`;
  }).concat(p.asins.filter(a => !s.st[a] && s.fetchedAt).map(a => `<li class="cn-st" data-cn-st="${cnEsc(a)}"><span class="muted">·</span> <b class="ui-mono">${cnEsc(a)}</b> <span class="muted">not fetched yet</span></li>`),
    p.bad.map(t => `<li class="cn-st is-bad"><span class="err">✕</span> ${cnEsc(clip(t, 40))} <span class="err">not an ASIN or an Amazon link with one</span></li>`));
  if (!items.length) return '';
  const failed = p.asins.filter(a => s.st[a] && /busy|error/.test(s.st[a].k));
  return `<ul class="cn-stl" data-cn-stl>${items.join('')}</ul>`
    + (failed.length ? `<button type="button" class="ghost im-b" data-cn="retry"${CL.busy === 'cnfetch' ? ' disabled' : ''}>Retry ${failed.length === 1 ? failed[0] : failed.length + ' ASINs'}</button> ` : '')
    + (s.comps.length && s.comps.length < p.asins.length ? `<span class="muted" style="font-size:12px">Going on with the ${s.comps.length} read.</span>` : '');
}
const CN_OPEN = { side: false, votes: null, why: false };       // the folded parts the person opened (kept across redraws)
/** Compare side by side (folded): one column per competitor — title, Item Highlights, bullets, description, pictures, price, rank, product
 *  type, every attribute — with the points they make and which of them makes each. */
function cnSideHtml() {
  const s = cnS(), cs = s.comps;
  if (!cs.length) return '';
  const clip = (t, n) => cnEsc(String(t).length > n ? String(t).slice(0, n - 1) + '…' : t);
  const none = '<span class="muted">—</span>';
  const row = (label, f) => `<tr><th scope="row">${label}</th>${cs.map(c => `<td>${f(c)}</td>`).join('')}</tr>`;
  const keys = [...new Set(cs.flatMap(c => Object.keys(c.all || {})))].filter(k => !CN_HIDE_RE.test(k)).sort().slice(0, 40);
  const pts = cnPoints();
  const ptsHtml = pts.length ? `<div class="cn-pts" data-cn-pts><b>The points they make</b> <span class="muted">— how many of them say it, and who</span><ul>${pts.map(p => `<li><b>${cnEsc(p.p)}</b> <span class="muted">${p.n} of ${cs.length}</span> ${p.asins.map(a => `<span class="cn-chip ui-mono">${cnEsc(a)}</span>`).join(' ')}${p.ex ? `<div class="muted cn-pt-ex">“${clip(p.ex, 140)}”</div>` : ''}</li>`).join('')}</ul></div>` : '';
  return `<details class="cn-side" data-cn-side${CN_OPEN.side ? ' open' : ''}><summary>Compare side by side (${cs.length}) — the points they make, their text, pictures and attributes</summary>${ptsHtml}`
    + `<div class="cn-side-x"><table class="cn-side-t"><thead><tr><th></th>${cs.map(c => `<th><span class="ui-mono">${cnEsc(c.asin)}</span>${c.brand ? `<br><small class="muted">${cnEsc(c.brand)}</small>` : ''}</th>`).join('')}</tr></thead><tbody>`
    + row('Title', c => (c.title ? clip(c.title, 220) : none))
    + row('Item Highlights', c => (c.hl ? clip(c.hl, 220) : none))
    + row('Bullets', c => (c.bullets.length ? `<ol>${c.bullets.map(x => `<li>${clip(x, 260)}</li>`).join('')}</ol>` : none))
    + row('Description', c => (c.desc ? clip(c.desc, 500) : none))
    + row('Pictures', c => (c.imgN != null ? String(c.imgN) : '<span class="muted">not read</span>'))
    + row('Price', c => (c.price ? '$' + c.price.toFixed(2) : none))
    + row('Sales rank', c => (c.rank ? `#${c.rank.r.toLocaleString('en-US')}${c.rank.c ? ' in ' + cnEsc(c.rank.c) : ''}` : none))
    + row('Product type', c => (c.pt ? `<span class="ui-mono">${cnEsc(c.pt)}</span>` : none))
    + keys.map(k => row(cnEsc(cnAttrLabel(k)) + (k === 'model_name' ? ' <small class="muted">shown only</small>' : ''), c => (c.all && c.all[k] ? clip(c.all[k], 90) : none))).join('')
    + '</tbody></table></div></details>';
}
/** Attributes from competitors: taken (most of them agree — only into an empty box), to pick (they differ / only a few say it — or leave it
 *  empty), shown only (never taken). A pick is the person's; the same pick again = back to the vote. */
function cnVotesHtml() {
  const s = cnS();
  if (!s.comps.length) return '';
  const V = [...cnVotes().values()];
  if (!V.length) return '';
  const stOf = e => (e.never ? 'never' : cnHasPick(e.k) ? 'picked' : e.win && !e.pickOnly ? 'taken' : 'pick');
  const rank = { pick: 0, picked: 1, taken: 2, never: 3 };
  V.sort((a, b) => rank[stOf(a)] - rank[stOf(b)] || a.label.localeCompare(b.label));
  const nPick = V.filter(e => stOf(e) === 'pick').length, nTaken = V.filter(e => stOf(e) === 'taken').length;
  const clip = (t, n) => (t.length > n ? t.slice(0, n - 1) + '…' : t);
  const line = e => {
    const k = stOf(e), mine = cnHasPick(e.k) ? s.picks[e.k] : null;
    const chips = e.list.slice(0, 6).map(x => (k === 'never' ? `<span class="cn-chip" title="${cnEsc(x.asins.join(', '))}">${cnEsc(clip(x.v, 40))} <small>${x.n}</small></span>`
      : `<button type="button" class="cn-vote${(k === 'picked' && mine === x.v) || (k === 'taken' && e.win === x) ? ' is-on' : ''}" data-cn="pick" data-cn-k="${cnEsc(e.k)}" data-cn-v="${cnEsc(x.v)}" title="${cnEsc(x.asins.join(', '))}">${cnEsc(clip(x.v, 40))} <small>${x.n} of ${e.of}</small></button>`)).join(' ');
    const say = k === 'taken' ? `<span class="ff-ok">taken</span> <small class="muted">most of them (${e.win.n} of ${e.of}) — only where our box is empty</small>`
      : k === 'picked' ? (mine === '' ? '<small class="muted">left empty</small>' : '<span class="ff-ok">your pick</span>')
        : k === 'never' ? `<small class="muted">${e.k === 'model_name' ? 'shown only — our Model Name is the SKU' : 'shown only — ours, never taken'}</small>`
          // a choice, never an error: "they differ — pick one" a small pill; care / pattern (optional) quiet
          : e.pickOnly ? '<small class="muted">pick it only if it is true for ours</small>'
            : `<small class="cw-fill cn-vote-need">${e.list.length > 1 ? 'they differ — pick one' : `only ${e.list[0].n} of ${e.of} say it — pick it if it is true for ours`}</small>`;
    const empty = k === 'never' ? '' : ` <button type="button" class="ghost im-b cn-vote-x" data-cn="pick" data-cn-k="${cnEsc(e.k)}" data-cn-v=""${mine === '' ? ' aria-pressed="true"' : ''}>Leave empty</button>`;
    return `<tr class="is-${k}${e.pickOnly ? ' is-opt' : ''}" data-cn-vote="${cnEsc(e.k)}"><th scope="row">${cnEsc(e.label)}</th><td>${chips}</td><td>${say}${empty}</td></tr>`;
  };
  const open = CN_OPEN.votes == null ? nPick > 0 : CN_OPEN.votes;
  return `<details class="cn-votes" data-cn-votes${open ? ' open' : ''}><summary>Attributes from competitors — ${nTaken} taken, ${nPick} to pick</summary>`
    + `<div class="muted cn-help">Most of them agree → taken (only where our box is empty; it says “from competitors” in step 3). They differ → you pick, or leave it empty. Their brand, maker, model name, codes and our own facts (colour, size, measurements, count, origin) are never taken.</div>`
    + `<div class="cn-side-x"><table class="cn-votes-t"><tbody>${V.map(line).join('')}</tbody></table></div></details>`;
}
/** Where a text of ours took its points from: "Points from B0… (2) · B0… (1)". */
function cnSrcHtml(text) {
  if (!cnS().comps.length) return '';
  const src = cnSourcesOf(text);
  return src.length ? `<div class="cn-src muted" data-cn-src>Points from ${src.map(x => `<span class="cn-chip ui-mono" title="${cnEsc(x.pts.join(' · '))}">${cnEsc(x.asin)} <small>${x.pts.length}</small></span>`).join(' ')}</div>` : '';
}
/** The two buttons: ✨ Mix (Generate with no competitors) — its cost before the click, or why it cannot run — and Prepare from our rules.
 *  The AI not set up: one button, our rules (as before). */
function cnMixBtnsHtml(ready, needs) {
  const s = cnS(), gen = CL.busy === 'cngen', st = cnAiState();
  const word = s.comps.length ? 'Mix' : 'Generate';
  const dis = (on, extra) => `${on && !gen ? '' : ' disabled'}${!ready && needs ? ` title="${cnEsc(needs)}"` : extra || ''}`;
  // (13 Dec 2026) a Reference ASIN set: "Prepare from <its SKU>" copies its text (only our values changed); ✨ Ask the AI is its own button
  const T = typeof tmSrc === 'function' ? tmSrc() : null;
  if (T && (T.t || T.bl.length)) {
    const cost0 = st.ok ? `about ${cnUsd(st.est)}` : st.why;
    return `<button type="button" class="${ready ? 'sp-main' : 'ghost im-b'}" data-cn="gen" data-cn-ref="${cnEsc(T.sku)}" style="width:auto;padding:5px 14px"${dis(ready)}>${gen ? 'Preparing…' : `${s.gen ? 'Prepare again' : 'Prepare'} from ${cnEsc(T.sku)}`}</button>`
      + (st.off ? '' : ` <button type="button" class="ghost im-b ai-btn" data-cn="ai" style="width:auto;padding:5px 14px"${dis(ready && st.ok, st.ok ? '' : ` title="${cnEsc(st.why)}"`)}>✨ Ask the AI <small class="cn-cost">— ${cnEsc(cost0)}</small></button>`)
      + ` <span class="muted" data-cn-refnote>The Reference ASIN is the model: its title, Item Highlights, 5 bullets, description and search terms with only our values changed.</span>`;
  }
  if (st.off) return `<button type="button" class="${ready ? 'sp-main' : 'ghost im-b'} ai-btn" data-cn="gen" style="width:auto;padding:5px 14px"${dis(ready)}>${gen ? 'Preparing…' : s.gen ? 'Prepare again' : 'Prepare from our rules'}</button>`;
  const cost = st.ok ? `about ${cnUsd(st.est)}${st.month != null ? ` · this month ${cnUsd(st.month)} of ${cnUsd(st.limit).replace(/\.00$/, '')}` : ''}` : st.why;
  return `<button type="button" class="${ready && st.ok ? 'sp-main' : 'ghost im-b'} ai-btn cn-mixb" data-cn="gen" style="width:auto;padding:5px 14px"${dis(ready && st.ok, st.ok ? '' : ` title="${cnEsc(st.why)}"`)}>${gen ? '✨ Writing…' : `✨ ${word}${s.gen ? ' again' : ''}`} <small class="cn-cost" data-cn-cost>— ${cnEsc(cost)}</small></button>`
    + ` <button type="button" class="${ready && !st.ok ? 'sp-main' : 'ghost im-b'}" data-cn="rules" style="width:auto;padding:5px 14px"${dis(ready)}>${s.gen ? 'Prepare again from our rules' : 'Prepare from our rules'}</button>`;
}
const cnRows = (t, w) => Math.min(14, Math.max(1, Math.ceil(String(t || '').length / (w || 95)) + (String(t || '').match(/\n/g) || []).length));
const cnEd = (key, text, w) => `<textarea class="cn-ed" data-cn-ed="${key}" rows="${cnRows(text, w)}" spellcheck="true" aria-label="Edit">${cnEsc(text)}</textarea>`;
function cnGenHtml() {
  const s = cnS(), g = s.gen;
  if (!g) return '';
  const nOn = g.order.filter(i => g.on[i]).length;
  // (9 Dec 2026) every option can be changed before Use selected: what is typed is checked again by the same rules
  const titles = g.titles.map((t, i) => `<label class="cn-opt${g.pick === i ? ' is-on' : ''}"><input type="radio" name="cnTitle" data-cn-pick="${i}"${g.pick === i ? ' checked' : ''}>`
    + `<span class="cn-opt-b">${cnEd('title:' + i, t.text, 80)} <span class="muted">${t.text.length} characters</span>${cnFixed(t)}${cnChk(cnJudge('title', t.text), 'title')}</span></label>`).join('');
  const bullets = g.order.map((i, pos) => { const x = g.bullets[i]; const off = !g.on[i] && nOn >= s.bmax;
    return `<div class="cn-bl${g.on[i] ? ' is-on' : ''}" data-cn-drag="${pos}"><span class="cn-grip" draggable="true" title="Drag to move" aria-hidden="true">⋮⋮</span>`
      + `<input type="checkbox" data-cn-tick="${i}" aria-label="Use bullet ${pos + 1}"${g.on[i] ? ' checked' : ''}${off ? ' disabled title="The maximum is ticked — untick one first"' : ''}>`
      + `<span class="cn-opt-b">${cnEd('bullet:' + i, x.text)} <span class="muted">${x.text.length} characters</span>${cnFixed(x)}${cnChk(cnJudge('bullet', x.text), 'bullet')}${cnSrcHtml(x.text)}</span>`
      + `<span class="cn-mv"><button type="button" class="ghost im-b" data-cn="up" data-cn-i="${pos}" aria-label="Move up"${pos ? '' : ' disabled'}>↑</button><button type="button" class="ghost im-b" data-cn="down" data-cn-i="${pos}" aria-label="Move down"${pos < g.order.length - 1 ? '' : ' disabled'}>↓</button></span></div>`; }).join('');
  // (3 Dec 2026) the quality score of each field and why it is better (listing-copy.js); a field the AI failed: written by our rules, said
  let cx = null;
  if (typeof cpyCtxNew === 'function') { try { cx = cpyCtxNew(cnFacts()); cx.bullets = cnPicked(g); } catch (e) { cx = null; } }
  const score = (key, v) => (cx && typeof cpyScoreHtml === 'function' ? cpyScoreHtml(key, v, cx) : '');
  const fell = key => (g.by === 'ai' && g.picked && /rules|mixed/.test(g.picked[key] || '') ? `<div class="muted cpy-fell" data-cpy-fell="${key}">${g.picked[key] === 'mixed' ? 'Some bullets' : 'This'} failed our checks in the AI's answer — written by our rules instead.</div>` : '');
  const one = (label, key, o, extra, note) => `<div class="cn-sec"><b>${label}</b> ${extra || ''}${cnEd(key, o.text || '', key === 'desc' ? 110 : 95)}${note || ''}${cnFixed(o)}${cnChk(cnJudge(key, o.text || ''), key)}${score(key, o.text || '')}${fell(key)}${key === 'kw' ? '' : cnSrcHtml(o.text || '')}</div>`;
  // (9 Dec 2026) the search terms say where their words came from
  const kwNote = s.comps.length ? `<div class="muted cn-kwnote" data-cn-kwnote>Ours first, then the words of all ${s.comps.length} competitors' titles, bullets and descriptions (the ones most of them use first${g.kw.fromComp ? `; ${g.kw.fromComp} of theirs added` : '; ours already fill the byte limit, so none of theirs were added'}) — through our word rules and Amazon's byte limit. Amazon never shows a competitor's own search terms.</div>` : '';
  const kwBytes = typeof lrKwBytes === 'function' ? lrKwBytes(g.kw.text || '') : (g.kw.text || '').length;
  const kwMax = typeof lrKwMax === 'function' ? lrKwMax((typeof LR !== 'undefined' && LR) || {}) : 249;
  // (9 Dec 2026, 2nd) the AI's answer against what each check left, and every change with its reason
  const why = g.trace && g.trace.snaps.length ? `<details class="cn-why" data-cn-why${CN_OPEN.why ? ' open' : ''}><summary>Why it changed — ${g.by === 'ai' ? "the AI's answer" : "our rules' text"} and what each check left (${g.trace.cuts.length} change${g.trace.cuts.length === 1 ? '' : 's'})</summary><pre class="cn-why-t">${cnEsc(cnWhyLines(g).join('\n'))}</pre></details>` : '';
  return `<div class="cn-gen" id="cnGen">${typeof cqQualityHtml === 'function' ? cqQualityHtml(g.quality) : ''}${why}<div class="cn-sec"><b>Title</b> <span class="muted">pick one</span>${titles || '<div class="muted">No title written.</div>'}</div>`
    + `<div class="cn-sec"><b>Bullet points</b> <span class="cn-count${nOn > s.bmax ? ' err' : ''}" data-cn-count>${nOn} of ${s.bmax} allowed</span> <span class="muted">— tick which to use; drag or ↑ ↓ to reorder</span>${g.five && typeof tmFiveText === 'function' && tmFiveText(g.five, g.from) ? `<p class="ai-clean" data-tm-five>${cnEsc(tmFiveText(g.five, g.from))}</p>` : ''}${score('bullets', cnPicked(g))}${fell('bullets')}${bullets}</div>`
    + one('Item Highlights', 'hl', g.hl, `<span class="muted">${(g.hl.text || '').length} of ${CN_HL_MAX} characters</span>`)
    + one('Description', 'desc', g.desc, `<span class="muted">${(g.desc.text || '').length} characters</span>`)
    + one('Search keywords', 'kw', g.kw, `<span class="muted">${kwBytes} / ${kwMax} bytes</span>`, kwNote)
    + `<div class="cn-use"><button type="button" class="sp-main" data-cn="use" style="width:auto;padding:6px 16px">Use selected</button> <span class="muted">Puts the picked title, the ticked bullets in this order, Item Highlights, the description and keywords in the listing. Nothing is sent.</span></div>`
    + `<div class="ai-foot muted">${g.by === 'model' ? `Copied from ${cnEsc(g.from)} (the Reference ASIN) — only our values changed${g.own && g.own.length ? `; its missing ${cnEsc(g.own.join(', '))} written by our rules` : ''}` : g.by === 'ai' ? `✨ Written by the AI from our facts${g.mix ? ` and the points of ${g.mix.of} competitor${g.mix.of === 1 ? '' : 's'} — never their sentences or brand names` : ' — the competitors only as inspiration'}${g.cost ? ` · $${Number(g.cost).toFixed(3)}` : ''}` : `Prepared by our rules from the facts you typed${g.mix ? ` — checked against ${g.mix.of} competitor${g.mix.of === 1 ? '' : 's'}: no sentence or brand name of theirs` : ''}`}</div></div>`;
}
/** Mode B's whole start (inside "1 · Start"). */
function cnHtml() {
  const s = cnS(), b = s.basics;
  const p = cnParse(s.input);
  const chips = p.asins.map(a => `<span class="cn-chip">${cnEsc(a)}</span>`).join('') + p.bad.map(t => `<span class="cn-chip is-bad" title="Not an ASIN or an Amazon link with one">✕ ${cnEsc(t.length > 30 ? t.slice(0, 27) + '…' : t)}</span>`).join('')
    + (p.over ? `<span class="cn-chip is-bad">+${p.over} over the 5 allowed</span>` : '');
  const busy = CL.busy === 'cnfetch';
  const step1 = `<div class="cn-step"><div class="cn-sh">Competitors</div>${cnHelp('Paste up to 5 competitor ASINs or Amazon links (one per line, or with spaces). Fetch only reads them — nothing is changed on Amazon.')}`
    + `<textarea data-cn-in="input" rows="3" style="width:100%" placeholder="B0ABCDEF12 or https://www.amazon.com/dp/B0ABCDEF12">${cnEsc(s.input)}</textarea>`
    + `<div class="cn-row">${chips}<button type="button" class="${p.asins.length ? 'sp-main' : 'ghost im-b'}" data-cn="fetch" style="width:auto;padding:4px 14px"${p.asins.length && !busy ? '' : ' disabled'}>${busy ? 'Reading…' : `Fetch ${p.asins.length || ''}`.trim()}</button>`
    + `${busy ? ' <span class="muted"><span class="spin"></span></span>' : ''}</div>${cnFetchListHtml()}</div>`;
  const common = cnCommon(s.comps);
  const step2 = s.comps.length ? `<div class="cn-step"><div class="cn-sh">What competitors say</div>${cnHelp(`Read ${new Date(s.fetchedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}${s.via === 'cat' ? ' — sales rank, price and product type need the backend update' : ''}. Their A+ and Amazon's "Top highlights" are not readable — we write our own.`)}`
    + `<div class="cn-comps">${s.comps.map(cnCompHtml).join('')}</div>`
    + `<div class="cn-common"><b>Common words</b> <span class="muted">${common.length ? 'used by most of them (no brand names)' : s.comps.length < 2 ? 'need 2 or more competitors' : 'none shared by most of them'}</span><div class="cn-row">${common.map(x => `<span class="cn-chip" title="${x.n} of ${s.comps.length}">${cnEsc(x.w)} <small>${x.n}</small></span>`).join('')}</div></div>`
    + cnTruthHtml() + cnSideHtml() + cnVotesHtml() + '</div>' : '';
  const pts = cnOurPts();
  const inp = (k, ph, w, list) => `<input data-cn-in="${k}" value="${cnEsc(b[k])}" placeholder="${cnEsc(ph)}" style="width:${w}px"${list ? ` list="${list}"` : ''}>`;
  const so = '';                                // (2 Dec 2026) no size order suggestion: the size as typed
  const ptHint = s.comps.length && cnPtGuess(s.comps) ? `<div class="muted" style="font-size:11.5px">Most of them: ${cnEsc(cnPtGuess(s.comps))}</div>` : '';
  const took = s.took && s.took.material && cnLine(b.material) === s.took.material.v ? s.took.material : null;
  const step3 = `<div class="cn-step"><div class="cn-sh">Our basics</div>${cnHelp('Only what is true for OUR product — the writing uses these facts; their size and colour are never copied (a material most of them share is put in an empty box, marked — check it).')}`
    + `<div class="cn-basics"><label>Brand<br><b>${CL.brand === 'CPC' ? 'CPC' : 'Ridhi'}</b> <span class="muted">(top right)</span></label>`
    + `<label>Product type<br>${inp('pt', 'e.g. TABLECLOTH', 150, 'cnPtList')}${ptHint}</label><label>Product word<br>${inp('product', cnProductOf(b.pt) || 'e.g. Tablecloth', 130)}</label>`
    + `<label>Colour<br>${inp('colour', 'e.g. Natural Spring', 150)}</label><label>Size<br>${inp('size', 'e.g. 120x80', 100)}${so}</label>`
    + `<label>Material<br>${inp('material', 'e.g. 100% Cotton', 130)}${took ? `<div class="cn-took" data-cn-took>${took.picked ? 'picked from competitors' : `from competitors (${took.n} of ${took.of})`} — check it</div>` : ''}</label><label>Design / pattern<br>${inp('design', 'e.g. Marigold', 130)}</label>`
    + `<label>Print words<br>${inp('print', CN_PRINT_DEF, 140)}</label><label>Price (US $)<br>${inp('price', '0.00', 80)}</label></div>`
    + `<datalist id="cnPtList">${pts.map(x => `<option value="${cnEsc(x)}">`).join('')}</datalist></div>`;
  const ai = typeof aiOn === 'function' && aiOn();
  const ready = b.pt && cnLine(b.colour) && cnLine(b.size);
  const step4 = `<div class="cn-step"><div class="cn-sh">Write it</div>${cnHelp(`${ai ? `The AI writes 3 titles, 7 bullets, Item Highlights, a description and keywords in our house style${s.comps.length ? `, mixing the best points of all ${s.comps.length} competitors` : ''}` : 'Our rules prepare the title options, bullets, Item Highlights, description and keywords from your facts (the AI is not set up)'} — every option is fixed and checked by the same rules as the rest of Sellora; no sentence close to a competitor's, and no brand name of theirs.`)}`
    + cnMixBtnsHtml(ready, 'Type the product type, colour and size first')
    + cnGenHtml() + '</div>';
  const used = s.used ? `<div class="cn-used muted">✓ Used in the form below — change anything there; Generate again does not change the form until you Use selected again.</div>` : '';
  return `<div class="cn-wrap" id="cnWrap">${step1}${step2}${step3}${step4}${used}</div>`;
}

/* ----- typing, clicks, ticks, drag ----- */
function cnRedrawSoon() {
  clearTimeout(cnRedrawSoon.t);
  cnRedrawSoon.t = setTimeout(() => {
    const a = typeof document !== 'undefined' ? document.activeElement : null;
    const sel = a && a.dataset ? (a.dataset.cnIn ? `[data-cn-in="${a.dataset.cnIn}"]` : a.dataset.cnEd ? `[data-cn-ed="${a.dataset.cnEd}"]` : '') : '';
    const pos = a && a.selectionStart;
    clDraw();
    if (sel && document.querySelector) { const n = document.querySelector(sel); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { /* not a text box */ } } }
  }, 450);
}
function cnInput(el) {
  const s = cnS(), k = el.dataset.cnIn;
  if (k === 'input') s.input = el.value;
  else if (k in s.basics) {
    const was = s.basics[k];
    s.basics[k] = el.value;
    if (k === 'pt' && (!s.basics.product || s.basics.product === cnProductOf(was))) s.basics.product = cnProductOf(el.value);
  }
  if (typeof clDraftSoon === 'function') clDraftSoon();
  cnRedrawSoon();
}
/** (9 Dec 2026) An option changed by hand before Use selected (title:i, bullet:i, hl, desc, kw): kept as typed, checked again on the redraw. */
function cnEdit(el) {
  const g = cnS().gen;
  if (!g) return false;
  const [f, i] = String(el.dataset.cnEd || '').split(':');
  const o = f === 'title' ? g.titles[Number(i)] : f === 'bullet' ? g.bullets[Number(i)] : /^(hl|desc|kw)$/.test(f) ? g[f] : null;
  if (!o) return false;
  o.text = f === 'desc' ? el.value : el.value.replace(/\s*\n\s*/g, ' ');
  o.edited = true;
  if (typeof clDraftSoon === 'function') clDraftSoon();
  cnRedrawSoon();
  return true;
}
function cnMove(from, to) {
  const g = cnS().gen;
  if (!g || to < 0 || to >= g.order.length || from === to) return false;
  const [x] = g.order.splice(from, 1);
  g.order.splice(to, 0, x);
  if (typeof clDraftSoon === 'function') clDraftSoon();
  return true;
}
function cnTick(i, on) {
  const s = cnS(), g = s.gen;
  if (!g || !g.bullets[i]) return false;
  if (on && g.on.filter(Boolean).length >= s.bmax) return false;           // the product type's maximum
  g.on[i] = !!on;
  if (typeof clDraftSoon === 'function') clDraftSoon();
  return true;
}
function cnClick(el) {
  const act = el.dataset.cn, s = cnS();
  if (act === 'fetch') { const t = typeof document !== 'undefined' && document.querySelector ? document.querySelector('[data-cn-in="input"]') : null; if (t) s.input = t.value; return cnFetch(); }
  if (act === 'gen') return cnGenerate();
  if (act === 'rules') return cnGenerate({ rules: true });
  if (act === 'ai') return cnGenerate({ ai: true });
  if (act === 'use') return cnUse();
  // (9 Dec 2026) read again only the ASINs that failed (Amazon busy, an error); a pick in "Attributes from competitors"
  if (act === 'retry') return cnFetch({ only: Object.keys(s.st || {}).filter(a => /busy|error/.test(s.st[a].k)) });
  if (act === 'pick') { cnPick(el.dataset.cnK, el.dataset.cnV || ''); CN_OPEN.votes = true; return clDraw(); }
  if (act === 'sizeuse') { s.basics.size = cnSize(s.basics.size); if (typeof clDraftSoon === 'function') clDraftSoon(); return clDraw(); }
  // (9 Dec 2026, 2nd) "What's true for OUR product?": add our own point(s), take one of ours away
  if (act === 'tadd') { const t = typeof document !== 'undefined' && document.querySelector ? document.querySelector('[data-cn-tadd]') : null; if (cnTruthAdd(t ? t.value : el.dataset.cnV || '') && t) t.value = ''; if (typeof clDraftSoon === 'function') clDraftSoon(); return clDraw(); }
  if (act === 'tdel') { const own = (s.truth && s.truth.own) || []; own.splice(Number(el.dataset.cnI), 1); if (typeof clDraftSoon === 'function') clDraftSoon(); return clDraw(); }
  if (act === 'up' || act === 'down') { const i = Number(el.dataset.cnI); if (cnMove(i, act === 'up' ? i - 1 : i + 1)) { clDraw(); const n = document.querySelector && document.querySelector(`[data-cn="${act}"][data-cn-i="${act === 'up' ? i - 1 : i + 1}"]`); if (n && !n.disabled) n.focus(); } return null; }
  return null;
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('click', e => { const el = e.target && e.target.closest ? e.target.closest('[data-cn]') : null; if (el && !el.disabled) cnClick(el); });
  document.addEventListener('input', e => { if (e.target && e.target.dataset && e.target.dataset.cnIn !== undefined) cnInput(e.target); else if (e.target && e.target.dataset && e.target.dataset.cnEd !== undefined) cnEdit(e.target); });
  // the folded parts stay as the person left them across redraws (toggle does not bubble: caught on the way down)
  document.addEventListener('toggle', e => { const d = e.target; if (!d || !d.dataset) return; if (d.dataset.cnSide !== undefined) CN_OPEN.side = d.open; if (d.dataset.cnVotes !== undefined) CN_OPEN.votes = d.open; if (d.dataset.cnWhy !== undefined) CN_OPEN.why = d.open; }, true);
  // (9 Dec 2026, 2nd) Enter in "Add our own" adds it
  document.addEventListener('keydown', e => { const t = e.target; if (e.key === 'Enter' && t && t.dataset && t.dataset.cnTadd !== undefined) { e.preventDefault(); if (cnTruthAdd(t.value)) t.value = ''; if (typeof clDraftSoon === 'function') clDraftSoon(); clDraw(); } });
  document.addEventListener('change', e => {
    const t = e.target;
    if (!t || !t.dataset) return;
    // (9 Dec 2026, 2nd) another title picked: Item Highlights made again when they would repeat one of its words (points ticked / a new type)
    if (t.dataset.cnPick !== undefined) { const g = cnS().gen; if (g) { g.pick = Number(t.dataset.cnPick) || 0; if (cnS().comps.length && (cnTruthNow().set || !cnRich(cnS().basics.pt))) { try { cnHlFix(g, cnFacts()); } catch (x) { /* as it is */ } } if (typeof clDraftSoon === 'function') clDraftSoon(); clDraw(); } }
    if (t.dataset.cnTick !== undefined) { if (!cnTick(Number(t.dataset.cnTick), t.checked)) t.checked = false; clDraw(); }
    // (9 Dec 2026, 2nd) a point ticked / unticked as true for ours (theirs, or one we added)
    if (t.dataset.cnTp !== undefined || t.dataset.cnTpo !== undefined) {
      const s = cnS(), tr = s.truth || (s.truth = { on: {}, own: [] });
      if (t.dataset.cnTp !== undefined) { if (!tr.on) tr.on = {}; if (t.checked) tr.on[t.dataset.cnTp] = true; else delete tr.on[t.dataset.cnTp]; }
      else { const x = (tr.own || [])[Number(t.dataset.cnTpo)]; if (x) x.on = !!t.checked; }
      if (typeof clDraftSoon === 'function') clDraftSoon();
      clDraw();
    }
  });
  let dragFrom = -1;
  // (9 Dec 2026) only the grip drags a bullet — selecting or dragging words inside its box is the box's own
  document.addEventListener('dragstart', e => { const r = e.target && e.target.closest && e.target.closest('.cn-grip') ? e.target.closest('[data-cn-drag]') : null; if (!r) return; dragFrom = Number(r.dataset.cnDrag); try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(dragFrom)); } catch (x) { /* old browser */ } });
  document.addEventListener('dragover', e => { const r = e.target && e.target.closest ? e.target.closest('[data-cn-drag]') : null; if (r && dragFrom >= 0) e.preventDefault(); });
  document.addEventListener('drop', e => { const r = e.target && e.target.closest ? e.target.closest('[data-cn-drag]') : null; if (!r || dragFrom < 0) return; e.preventDefault(); if (cnMove(dragFrom, Number(r.dataset.cnDrag))) clDraw(); dragFrom = -1; });
  document.addEventListener('dragend', () => { dragFrom = -1; });
}
