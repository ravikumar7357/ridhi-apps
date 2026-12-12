/* ================= LISTING · CREATE LISTING — EVERY CHILD'S TEXT = A DITTO COPY OF A GOOD MODEL (12 Dec 2026) =================
 * New AND Existing listing, every category, every child.
 * 1 THE MODEL: the SKU in "Copy from this SKU" (Existing listing: the family's text is written from it — family-format.js fySkeleton) or
 *   the Reference ASIN (New listing: its format — listing-copy.js cpyRefUse / cpyFmtFor). Each child's title, bullets, description, Item
 *   Highlights and search terms are the model's, part for part, with only OUR values swapped in (colour, size, shape, pack …): the swap
 *   every row already has (flat-file.js ffContent: listing-ai.js aiTitleAutoFix / aiTextSwap, listing-copy.js cpyTitleShape).
 * 2 A MODEL THAT BREAKS OUR RULES (tmBreaks: our lengths and format — create-quality.js cqQuality; the title rules — listing-ai.js aiCheck;
 *   claims we never make; another brand's name; another product's sentences — family-format.js fyWrongOf): the sibling of its family that
 *   follows them ALL is the model instead (the family's majority format first, then a live one, then the fullest text), and it is said:
 *   "Model: RTC148-6090 — RTC101-6060 broke 2 rules (…)". No sibling follows them all: the usual model, and every child is fixed by our
 *   rules (3), the checks saying what is left. A model the person picked ("Use … as the model") is kept as picked.
 *   An empty description / Item Highlights / search terms is not counted against a sibling (the listing cache does not always hold them).
 * 3 EVERY CHILD'S LENGTHS (tmFitRow, after its own values are swapped in): title 60–75 (create-quality.js cqShortenTitle / listing-copy.js
 *   cpyTitleRowLong — never the brand, product, colour, shape or size), each bullet 300–450, Item Highlights 100–125, description 800+.
 *   Only TRUE sentences are added (row-text.js rxPool: our writing's sentences of the typed facts, + the points ticked under "What's true
 *   for OUR product?", swapped to the row, passing the row's checks); a bullet over 450 loses its last sentences. The writing is not changed.
 * Every name starts with tm / TM. */

const TM = { memo: new Map() };
const tmLine = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const tmEsc = s => String(s == null ? '' : s).replace(/[<>&"']/g, ch => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[ch]));
const tmHl = m => tmLine(Array.isArray(m && m.hl) ? m.hl.join(' ') : (m && m.hl) || '');

/* ----- 1. A LISTING'S BREAKS OF OUR RULES ----- */
/** m: { sku, t, bl, d, hl, kw, va } (the listing cache's / Amazon's); o: { heads (the family writes headings), wrong (fyWrongOf's) }
 *  → [plain words], one per rule broken. */
function tmBreaks(m, o) {
  o = o || {};
  m = m || {};
  const t = tmLine(m.t), bl = (Array.isArray(m.bl) ? m.bl : []).map(tmLine).filter(Boolean), d = String(m.d || ''), hl = tmHl(m), kw = tmLine(m.kw);
  const pt = String((typeof CL !== 'undefined' && CL && CL.pt) || m.pt || '').toUpperCase();
  const k = JSON.stringify([t, bl, d, hl, kw, !!o.heads, pt, (o.wrong || []).length]);
  if (TM.memo.has(k)) return TM.memo.get(k).slice();
  const out = [];
  const add = s => { if (s && !out.includes(s)) out.push(s); };
  if (!t) add('no title');
  if (!bl.length) add('no bullet points');
  // our lengths and format: title 60–75, bullets 300–450 with a heading each (when the family writes headings), Item Highlights 100–125
  // not repeating the title, description 800+, search terms 150–249 bytes
  if (typeof cqQuality === 'function' && (t || bl.length)) {
    try {
      cqQuality({ title: t, bullets: bl, hl, desc: d, kw }, { heads: !!o.heads }).miss
        .filter(x => !(!hl && /^Item Highlights/.test(x)) && !(!d && /^description/.test(x)) && !(!kw && /^search terms/.test(x)))
        .forEach(add);
    } catch (e) { /* the rest */ }
  }
  // the title rules (word rules, brand first, risky words …) — its own colour / size are its facts, not an old value left in
  if (t && typeof aiCheck === 'function' && typeof clCtx === 'function') {
    try {
      const va = m.va || {}, c0 = clCtx();
      const c = Object.assign({}, c0, { rows: false, row: Object.assign({}, c0.row, { title: t }), now: { title: t, bullets: bl, desc: d, kw, hl: [] },
        facts: Object.assign({}, c0.facts, { colour: String(va.color || ''), size: String(va.size || ''), shape: '' }) });
      // (12 Dec 2026, 2nd) a product that is not one of our textiles: no print words asked of its title (as Check rows judges it)
      const tex = typeof cnTextile !== 'function' || cnTextile(pt);
      aiCheck(c, 'title', t).fails.filter(f => !/characters, (?:over|under) \d+/.test(f)).filter(f => tex || !/block print|hand block|title keyword missing/i.test(f)).forEach(f => add(`title: ${f}`));
    } catch (e) { /* the rest */ }
  }
  // claims we never make, another brand's name — anywhere
  const all = [t].concat(bl, [d, hl, kw]).join('\n');
  if (typeof cpyBannedIn === 'function') { const b = cpyBannedIn(all); if (b) add(`says "${b}"`); }
  // (12 Dec 2026, 2nd) another product type's word (our word rules) in its title, bullets, description or Item Highlights: never copied
  if (pt && typeof cpyVocFor === 'function' && typeof cpyVocHits === 'function') {
    try {
      const V = TM.voc && TM.voc.pt === pt ? TM.voc.v : (TM.voc = { pt, v: cpyVocFor(pt) }).v;
      const h = V ? cpyVocHits([t].concat(bl, [d, hl]).join('\n'), V).filter(x => x.sev === 'err') : [];
      if (h.length) add(`says "${h[0].said}" — ${h[0].shape ? 'a shape word' : `${h[0].of}'s word`} (word rules)`);
    } catch (e) { /* the rest */ }
  }
  try {
    const others = typeof kwOthers === 'function' ? kwOthers((typeof LR !== 'undefined' && LR) || undefined) : [];
    const ob = others.find(b => b && (typeof lrFind === 'function' ? lrFind(all, b) >= 0 : all.toLowerCase().includes(String(b).toLowerCase())));
    if (ob) add(`names another brand ("${ob}")`);
  } catch (e) { /* the rest */ }
  (o.wrong || []).slice(0, 1).forEach(w => add(`${String(w.where || 'it').replace(/^The /, 'the ')} talks about ${w.product || 'another product'}`));
  TM.memo.set(k, out.slice());
  if (TM.memo.size > 1500) TM.memo.delete(TM.memo.keys().next().value);
  return out;
}

/* ----- 2. THE MODEL: the copied SKU when it follows our rules, else the best sibling that does ----- */
// (12 Dec 2026, 2nd) a length we fit ourselves in every child (true sentences added where short; a title cut to 74) is never a reason not to
// copy a listing's own text: the model is judged by the rest (its words, headings, claims, brands, product)
const TM_FIXABLE = /^(?:title \d+ characters \(60–75\)|title: Listing Rules: \d+–\d+ characters\b.*|bullet .* not 300–450 characters|description \d+ characters \(800\+\)|Item Highlights \d+ characters \(100–125\)|search terms \d+ bytes \(150–249\))$/;
const tmHard = list => (list || []).filter(x => !TM_FIXABLE.test(x));
// too little text to copy (fewer than 3 bullets, or bullets of a few words): written by our rules, never padded out from nothing
const tmThin = m => { const bl = (Array.isArray(m && m.bl) ? m.bl : []).map(tmLine).filter(Boolean); return bl.length < 3 || bl.reduce((n, b) => n + b.length, 0) / bl.length < 100; };
/** rows: fySkeleton's rows ({ m, f, bl, heads, wrong }); gl: its groups (the majority first). → { model, why } or null (none follows them
 *  all: the usual model, why on the skeleton). */
function tmPick(rows, gl) {
  const src = (typeof CL !== 'undefined' && CL && CL.src && rows.find(r => r.m.sku === CL.src)) || null;
  const heads = !!(gl && gl[0] && gl[0].heads.some(Boolean));
  const br = r => (r.tm || (r.tm = tmBreaks(r.m, { heads, wrong: r.wrong })));
  const hard = r => tmHard(br(r)).length + (tmThin(r.m) ? 1 : 0), soft = r => br(r).length - tmHard(br(r)).length;
  if (src && !hard(src)) return { model: src, why: { used: src.m.sku, src: src.m.sku, ok: true, breaks: [], fit: br(src) } };
  const g0 = (gl && gl[0] && gl[0].rows) || [], live = r => (typeof fyLive === 'function' && fyLive(r.m) ? 1 : 0);
  const good = rows.filter(r => r !== src && !hard(r))
    .sort((a, b) => (g0.includes(b) ? 1 : 0) - (g0.includes(a) ? 1 : 0) || live(b) - live(a) || soft(a) - soft(b) || String(b.m.d || '').length - String(a.m.d || '').length);
  if (good.length) return { model: good[0], why: { used: good[0].m.sku, src: src ? src.m.sku : String((CL && CL.src) || ''), breaks: src ? br(src) : [] } };
  return { model: null, why: { none: true, src: src ? src.m.sku : String((CL && CL.src) || ''), breaks: src ? br(src) : [], n: rows.length } };
}
const tmRules = n => `${n} rule${n === 1 ? '' : 's'}`;
/** The model in plain words: "Model: RTC148-6090 — RTC101-6060 broke 2 rules (title 82 characters (60–75) · says "best")". */
function tmWhyText(why, used) {
  if (!why) return '';
  const list = (why.breaks || []).slice(0, 3).join(' · ') + ((why.breaks || []).length > 3 ? ' …' : '');
  if (why.picked) return `Model: ${used} — picked by you${why.breaks && why.breaks.length ? ` (it breaks ${tmRules(why.breaks.length)}: ${list} — fixed by our rules in each child)` : ''}`;
  if (why.ok) return `Model: ${why.used} — follows our rules ✓${why.fit && why.fit.length ? ` (its text copied as it is; ${why.fit.slice(0, 2).join(' · ')} — made our length in each child, the sentences added are listed)` : ''}`;
  if (why.none) return `Model: ${used || why.src} — ${why.src && why.breaks.length ? `${why.src} broke ${tmRules(why.breaks.length)} (${list}) and ` : ''}no child of the family follows all our rules: each new child is fixed by our rules`;
  return `Model: ${why.used} — ${why.src} broke ${tmRules(why.breaks.length)}${list ? ` (${list})` : ''}`;
}
/** The line where the model is named (the family card, step 3). '' when there is no model to name. */
function tmWhyHtml() {
  const w = tmWhyNow();
  return w ? `<div class="tm-why${w.ok ? ' ff-ok' : w.none ? ' ff-warn' : ''}" data-tm-why>${tmEsc(w.text)}</div>` : '';
}
// the model now: the family's (Existing listing, following the family) or the Reference ASIN's (New listing)
function tmWhyNow() {
  try {
    if (typeof CL === 'undefined' || !CL) return null;
    if (CL.mode !== 'new' && typeof fyActive === 'function' && fyActive()) {
      const sk = fyFamily();
      if (!sk || !sk.model) return null;
      const why = sk.picked ? { picked: true, breaks: sk.model.tm || tmBreaks(sk.model.m, { heads: sk.heads.some(Boolean), wrong: sk.model.wrong }) } : sk.tm;
      return why ? Object.assign({ text: tmWhyText(why, sk.model.m.sku) }, why) : null;
    }
    const R = typeof cpyRefOn === 'function' && cpyRefOn() ? CL.ref : null;
    if (R && R.tm) return Object.assign({ text: tmWhyText(R.tm, R.sku) }, R.tm);
  } catch (e) { /* no line */ }
  return null;
}
/** New listing — the Reference ASIN: our listing given (R: cpyRefUse's, from the cache) breaks our rules → its family's sibling that
 *  follows them all (the same parent in the listing cache), when there is one; R.tm says which was used. */
function tmRefPick(R, hit) {
  if (!R || !R.m || typeof LM === 'undefined' || !LM.list || typeof lmGet !== 'function') return R;
  const acct = R.acct || (hit && hit.acct), list = LM.list[acct];
  const own = tmBreaks({ t: R.m.t, bl: R.m.bl, d: R.m.d, hl: R.m.hl, kw: R.m.kw, va: R.m.va }, { heads: true });
  if (!own.length) { R.tm = { used: R.sku, src: R.sku, ok: true, breaks: [] }; return R; }
  const me = lmGet(R.sku, acct) || {}, ps = String(me.psku || '');
  const sibs = [];
  if (ps && list && list.forEach) list.forEach((raw, sku) => { if (sku !== R.sku && raw && String(raw.psku || '') === ps) { const m = lmGet(sku, acct); if (m && m.lvl !== 'parent' && Array.isArray(m.bl) && m.bl.filter(Boolean).length) sibs.push(Object.assign({ sku }, m)); } });
  const good = sibs.filter(m => !tmBreaks({ t: m.t, bl: m.bl, d: m.d, hl: tmHl(m), kw: m.kw, va: m.va }, { heads: true }).length)
    .sort((a, b) => (/BUYABLE/.test(String(b.as || '')) ? 1 : 0) - (/BUYABLE/.test(String(a.as || '')) ? 1 : 0) || String(b.d || '').length - String(a.d || '').length);
  if (!good.length) { R.tm = { none: true, src: R.sku, breaks: own }; return R; }
  const g = good[0], was = R.sku;
  Object.assign(R, { sku: g.sku, asin: String(g.asin || '').toUpperCase(), m: typeof cpyRefTake === 'function' ? Object.assign(cpyRefTake(g), { pt: String(g.pt || R.m.pt || '').toUpperCase() }) : R.m });
  R.tm = { used: g.sku, src: was, breaks: own };
  return R;
}

/** (12 Dec 2026, 2nd) Existing listing without Follow the family: the copied SKU / ASIN is the model when its text breaks none of our rules
 *  but lengths (those are fitted in each child) — Prepare then copies its own bullets, description, Item Highlights and search terms with
 *  only our values swapped (create-listing.js clAiWrite ditto). → true / false */
function tmDittoSrc() {
  const cl = typeof CL !== 'undefined' && CL ? CL : null;
  // a Reference ASIN comes first (its format is followed, as it comes before the family — listing-copy.js cpyRefOn)
  if (!cl || cl.mode === 'new' || !cl.src || (typeof cpyRefOn === 'function' && cpyRefOn())) return false;
  const bl = (cl.bullets || []).map(tmLine).filter(Boolean);
  if (tmThin({ bl })) return false;
  try { return !tmHard(tmBreaks({ t: cl.srcTitle || cl.title, bl, d: cl.desc, hl: String((cl.fields || {}).title_differentiation || ''), kw: cl.kw, va: { color: cl.srcColour, size: cl.srcSize } })).length; } catch (e) { return false; }
}
/** The Item Highlights' format of the model every child copies: { num (it names a size / a number), sep (its parts split by | • ·) } or
 *  null (no model's Item Highlights) — listing-copy.js cpyCheck lets those two format points follow the model. */
function tmHlFmt() {
  let hl = '';
  try {
    if (typeof CL === 'undefined' || !CL) return null;
    if (CL.mode !== 'new' && typeof fyActive === 'function' && fyActive()) { const sk = fyFamily(); hl = sk && sk.model ? tmHl(sk.model.m) : ''; }
    else if (typeof cpyRefOn === 'function' && cpyRefOn() && CL.ref && CL.ref.m) hl = tmHl(CL.ref.m);
  } catch (e) { hl = ''; }
  return hl ? { num: /\d/.test(hl), sep: /[|•·]/.test(hl) } : null;
}

/* ----- 3. EVERY CHILD'S LENGTHS ----- */
const TM_SHAPES = /^(?:square|rectangle|rectangular|oblong|round|oval)$/i;
const TM_SHAPE_IN = /\b(?:square|rectangle|rectangular|oblong|round|oval)\b/gi;
const TM_UNIT = /^(?:inch|inches|in|cm|feet|ft)$/i;
const TM_PHRASE = /(?:^|\s)((?:hand\s+)?block\s+print(?:ed)?|hand\s+print(?:ed)?|screen\s+print(?:ed)?|\d+%\s+[\p{L}]+)(?=\s|$)/giu;
// a size written in a title: 60x90, 19.7 x 14.6 x 6.7, 90 Inch Round — with its unit ("Inch", "In", "cm", '"') — never "Set of 6" or "100%"
const TM_SIZE = /(?<![\p{L}\p{N}.%])(?<!\bof\s)\d+(?:\.\d+)?(?:\s*[x×]\s*\d+(?:\.\d+)?){0,2}(?:\s*(?:inches|inch|in|cm|"|”))?(?![\p{L}\p{N}%])/giu;
const TM_MAX = 74;
const TM_NOCOLOUR = /^(?:hand|block|print|printed|screen|digital|cotton|linen|jute|velvet|polyester|canvas|silk|wool|\d+%?|square|rectangle|rectangular|round|oval|oblong|set|pack|premium|handmade|handcrafted|embroidered|woven|quilted|reusable|large|small|extra|floral|tablecloth|rug|pillow|cushion|basket|throw|table|area|decorative|bag|tote|apron)$/;                                     // the hard limit: never over 75 — a title we cut or grow ends at 74 or less
/** (12 Dec 2026, 2nd) THE MODEL whose title every child follows: the family's model sibling (Follow the family), else the copied SKU / ASIN.
 *  → { t, colour, size, sku } or null (a New listing: nothing to follow). */
function tmModel() {
  const cl = typeof CL !== 'undefined' && CL ? CL : null;
  if (!cl) return null;
  try {
    if (typeof fyActive === 'function' && fyActive()) {
      const sk = fyFamily(), md = sk && sk.model;
      if (md && md.m && md.m.t) return { t: tmLine(md.m.t), colour: tmLine(md.f && md.f.colour), size: tmLine(md.f && md.f.size), sku: md.m.sku };
    }
  } catch (e) { /* the copied SKU's */ }
  return cl.src && cl.srcTitle ? { t: tmLine(cl.srcTitle), colour: tmLine(cl.srcColour), size: tmLine(cl.srcSize), sku: cl.src } : null;
}
/** The parts a model's title has: { shape, size, colour, unit ('Inch' | 'Inches' | 'In' | 'cm' | '"' | ''), sp (a space before the unit) }. */
function tmParts(md) {
  if (!md || !md.t) return null;
  const t = md.t, low = t.toLowerCase();
  TM_SHAPE_IN.lastIndex = 0;
  const shape = TM_SHAPE_IN.test(t);
  TM_SIZE.lastIndex = 0;
  const size = [...t.matchAll(TM_SIZE)].some(m => /[x×]|inch|in\b|cm|["”]/i.test(m[0]) || (md.size && m[0].includes(md.size))) || (!!md.size && low.includes(md.size.toLowerCase()));
  const c = md.colour.toLowerCase();
  // a colour we do not know (no value on the model) is taken as there: never taken out on a guess; a value its title does not write
  // ("Navy" on a title saying "Steel Blue"): only a title whose word after the brand is a print / material / shape / product word names none
  let colour = !c || c.length < 3 || low.includes(c);
  if (!colour) {
    const cl = typeof CL !== 'undefined' && CL ? CL : {};
    const prod = String([(cl.wb || {}).product, String(cl.pt || '').replace(/_/g, ' ')].join(' ')).toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);
    const w = (t.split(/\s+/)[1] || '').toLowerCase().replace(/[^\p{L}\p{N}%]/gu, '');
    colour = !!w && !TM_NOCOLOUR.test(w) && !prod.some(x => x === w || x === w.replace(/s$/, ''));
  }
  const um = t.match(/\d(\s*)(inches|inch|in|cm|"|”)(?![\p{L}])/iu);
  return { shape, size, colour, unit: um ? um[2] : '', sp: um ? um[1] : ' ' };
}
const tmRx = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// a title tidied after a cut: no double / dangling separator, never ending on a connector ("… 54x54 Inch for")
const tmTidy = s => { let t = tmLine(s).replace(/\s+([,|])/g, '$1').replace(/([,|])\s*([,|])/g, '$1').replace(/^[,|-]\s*|[,|-]\s*$/g, '').trim(); for (let g = 0; g < 4; g++) { const n = t.replace(/(?:[,|-]\s*|\s+(?:for|with|and|of|the|in|to|by|&|a|an))+$/i, '').trim(); if (n === t) break; t = n; } return t; };
/** A title made to have only the parts its model's has: no shape, size or colour the model's title does not name. → { text, fixed } */
function tmTitleParts(title, row, P) {
  let t = tmLine(title);
  const fixed = [];
  if (!t || !P) return { text: t, fixed };
  if (!P.shape) { TM_SHAPE_IN.lastIndex = 0; const ws = t.match(TM_SHAPE_IN); if (ws) { t = tmTidy(t.replace(TM_SHAPE_IN, ' ')); fixed.push(`title: "${ws.join('", "')}" taken out — the model's title names no shape`); } }
  if (!P.size) {
    TM_SIZE.lastIndex = 0;
    const zs = [...t.matchAll(TM_SIZE)].map(m => m[0]).filter(z => /[x×]|inch|in\b|cm|["”]/i.test(z) || (row && row.size && z.trim() === String(row.size).trim()));
    if (zs.length) { zs.forEach(z => { t = t.replace(z, ' '); }); t = tmTidy(t.replace(/(^|\s)(?:inches|inch)(?=\s|$)/gi, ' ')); fixed.push(`title: the size taken out — the model's title names none`); }
  }
  if (!P.colour && row && row.colour && tmLine(row.colour).length >= 3) {
    const re = new RegExp(`(^|[^\\p{L}])${tmRx(tmLine(row.colour))}(?![\\p{L}])`, 'iu');
    if (re.test(t)) { t = tmTidy(t.replace(re, '$1 ')); fixed.push(`title: the colour taken out — the model's title names none`); }
  }
  return { text: t, fixed };
}
/** The model's way of writing the unit, to make a title shorter: "Inch" → "In" only when the model writes "In" (also "Inches" → "Inch"). */
function tmUnitShort(t, P) {
  if (!P || !P.unit) return t;
  const u = P.unit, to = /^in$/i.test(u) ? u : /^inch$/i.test(u) ? u : /^["”]$/.test(u) ? u : '';
  if (!to) return t;
  const sp = /^["”]$/.test(to) ? '' : P.sp || ' ';
  return t.replace(/(\d)\s*(?:inches|inch)(?![\p{L}])/giu, (m, d) => `${d}${sp}${to}`);
}
/** A title still over 75 with every part its model has: the choices — each one change that brings it to 74 or less ("Drop “Square”",
 *  "“Inch” → “In”"), the least important first. → [{ label, t }] (4 at most) */
function tmDropChoices(title, row) {
  const t = tmLine(title), out = [];
  if (t.length <= 75) return out;
  const add = (label, n) => { n = tmTidy(n); if (n && n !== t && n.length <= TM_MAX && !out.some(o => o.t === n)) out.push({ label, t: n }); };
  if (/\d\s*(?:inches|inch)(?![\p{L}])/iu.test(t)) add('“Inch” → “In”', t.replace(/(\d)\s*(?:inches|inch)(?![\p{L}])/giu, '$1 In'));
  const ws = t.split(' ');
  const colour = tmLine(row && row.colour).toLowerCase(), size = tmLine(row && row.size).toLowerCase();
  // the candidates, the least important first: a shape word, a phrase ("Hand Block Print", "100% Cotton"), every other word from the end;
  // the colour, the size and the first word (the brand) last
  const cl = typeof CL !== 'undefined' && CL ? CL : {};
  const prod = new Set(String([(cl.wb || {}).product, typeof cnProductOf === 'function' ? cnProductOf(cl.pt) : '', String(cl.pt || '').replace(/_/g, ' ')].join(' ')).toLowerCase().split(/[^\p{L}]+/u).filter(Boolean).flatMap(w => [w, w.replace(/s$/, ''), w + 's']));
  const tier = w => (TM_SHAPES.test(w) ? 0 : prod.has(w.toLowerCase()) ? 9 : colour.includes(w.toLowerCase()) ? 3 : size && size.includes(w.toLowerCase().replace(/[^\d.x]/g, '')) && /\d/.test(w) ? 4 : 1);
  const cands = [];
  TM_PHRASE.lastIndex = 0;
  for (const m of t.matchAll(TM_PHRASE)) cands.push({ w: m[1], tier: 1, at: m.index });
  ws.forEach((w, i) => { if (i > 0 && /[\p{L}]/u.test(w) && !TM_UNIT.test(w)) cands.push({ w, tier: tier(w), at: t.indexOf(w) }); });
  cands.sort((a, b) => a.tier - b.tier || b.at - a.at);
  for (let k = cands.length - 1; k >= 0; k--) if (cands[k].tier === 9) cands.splice(k, 1);          // never the product
  cands.forEach(c => add(`Drop “${c.w}”`, t.replace(new RegExp(`(^|\\s)${tmRx(c.w)}(?=\\s|$|[,|])`), ' ')));
  // none alone is enough: two together (the least important pairs first)
  if (!out.length) {
    for (let a = 0; a < cands.length && out.length < 4; a++) for (let b = a + 1; b < cands.length && out.length < 4; b++) {
      const n = t.replace(new RegExp(`(^|\\s)${tmRx(cands[a].w)}(?=\\s|$|[,|])`), ' ').replace(new RegExp(`(^|\\s)${tmRx(cands[b].w)}(?=\\s|$|[,|])`), ' ');
      add(`Drop “${cands[a].w}” and “${cands[b].w}”`, n);
    }
  }
  return out.slice(0, 4);
}
/** (12 Dec 2026, 2nd — THE HARD TITLE RULE) A child's title: only the parts its model's title has (shape, size, colour — never one added),
 *  in the model's order; a claim we never make goes; NEVER OVER 75 — over 75 → 74 or less: the least important words first, from the end
 *  (never the brand, the product or a part the model has), then the unit shorter in the model's style ("Inch" → "In" only when the model
 *  writes "In"); still over → { over: { n, choices } } (Check rows: red, "choose what to drop"); under 60 → true words (how it is made, its
 *  material, its design) where our order puts them, up to 74. → { text, fixed, over } */
function tmTitleFit(title, row) {
  let t = tmLine(title);
  const fixed = [];
  if (!t || !row || row.parent) return { text: t, fixed, over: null };
  const cl = typeof CL !== 'undefined' && CL ? CL : {}, wb = cl.wb || {};
  const P = tmParts(tmModel());
  const pf = tmTitleParts(t, row, P);
  if (pf.text !== t) { t = pf.text; pf.fixed.forEach(x => fixed.push(x)); }
  const toks = s => String(s || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const brand = new Set(toks(['Ridhi', 'CPC', 'Cotton Print Club', 'Whimsical Corner', cl.brandName, typeof cpfBrand === 'function' ? cpfBrand() : ''].join(' ')));
  const prod = new Set(toks([wb.product, typeof cnProductOf === 'function' ? cnProductOf(cl.pt) : '', String(cl.pt || '').replace(/_/g, ' ')].join(' ')).flatMap(w => [w, w.replace(/s$/, ''), w + 's']));
  const own = new Set(toks(row.colour));
  const size = String(row.size || '').toLowerCase();
  const keep = w => { const l = w.toLowerCase().replace(/[^\p{L}\p{N}%x.]/gu, ''); return !l || l === 'x' || l === '×' || brand.has(l) || prod.has(l) || own.has(l) || TM_SHAPES.test(l) || TM_UNIT.test(l) || (/\d/.test(l) && (l === size || size.includes(l) || /^\d+(?:\.\d+)?(?:x\d+(?:\.\d+)?)*$/.test(l))); };
  // a claim we never make ("Best Quality") goes first
  for (let g = 0; g < 4 && typeof cpyBannedIn === 'function'; g++) {
    const b = cpyBannedIn(t);
    if (!b) break;
    const n = tmLine(t.replace(new RegExp(`\\s*\\b${tmRx(b)}\\b(?:\\s+quality)?`, 'i'), ''));
    if (n === t) break;
    fixed.push(`title: "${b}" taken out (a claim we never make)`); t = n;
  }
  let over = null;
  // over 75 → 74 or less: from the end, the least important first — a phrase ("Hand Block Print", "100% Cotton") goes whole
  if (t.length > 75) {
    const was = t.length;
    for (let g = 0; g < 30 && t.length > TM_MAX; g++) {
      const ws = t.split(' ');
      let i = ws.length - 1;
      // a pack / set ('Set of 6', 'Pack of 2') is what is sold: kept whole
      const inSet = k => (/^(?:set|pack)$/i.test(ws[k]) && /^of$/i.test(ws[k + 1] || '')) || (/^of$/i.test(ws[k]) && /^(?:set|pack)$/i.test(ws[k - 1] || ''));
      while (i > 0 && (keep(ws[i]) || inSet(i))) i--;
      if (i <= 0) break;
      const before = ws.slice(0, i).join(' '), after = ws.slice(i + 1).join(' ');
      let cut = ws[i];
      TM_PHRASE.lastIndex = 0;
      for (const m of t.matchAll(TM_PHRASE)) { const s = m.index + m[0].indexOf(m[1]), e = s + m[1].length, at = before.length + (before ? 1 : 0); if (at >= s && at < e) { cut = m[1]; break; } }
      t = tmTidy(cut === ws[i] ? `${before} ${after}` : t.replace(cut, ' '));
    }
    // then shorter in the model's style: "Inch" → "In" only when the model writes "In"
    if (t.length > TM_MAX) { const u = tmUnitShort(t, P); if (u !== t) t = u; }
    if (t.length < was) fixed.push(`title: ${was} → ${t.length} characters (least important words out${t.length > 75 ? ' — still over 75' : ''})`);
    if (t.length > 75) over = { n: t.length, choices: tmDropChoices(t, row) };
  }
  // under 60: true words where our order puts them — after the colour: how it is made, then its material, then its design (up to 74)
  if (t.length < 60) {
    const was = t.length;
    const pm = typeof pmNow === 'function' ? pmNow() : null;
    const print = pm && pm.hand && pm.kinds && pm.kinds.has && pm.kinds.has('block') ? 'Hand Block Print' : tmLine(wb.print);
    const mat = tmLine(wb.material || (cl.fields || {}).material || '');
    const design = typeof cnName === 'function' ? cnName(wb.design || '') : tmLine(wb.design);
    const has = w => new RegExp(`\\b${tmRx(w)}\\b`, 'i').test(t);
    const ci = row.colour ? t.toLowerCase().indexOf(String(row.colour).toLowerCase()) : -1;
    let at = ci >= 0 ? ci + String(row.colour).length : (t.indexOf(' ') > 0 ? t.indexOf(' ') : t.length);
    for (const w of [print, mat, design]) {
      if (t.length >= 60 || !w || has(w) || (/print/i.test(w) && /\bprint/i.test(t))) continue;
      const n = tmLine(`${t.slice(0, at)} ${w} ${t.slice(at)}`);
      if (n.length > TM_MAX || !tmSentOk(w, row, null)) continue;
      t = n; at += w.length + 1;
    }
    if (t.length > was) fixed.push(`title: ${was} → ${t.length} characters with true words`);
  }
  return { text: t, fixed, over };
}
// a sentence that may be added to a row: every check a row's own text gets (row-text.js) and the writing's self-check (create-quality.js
// cqSelfFix) — true for our product, how it is made, no claim we never make, no other product's / brand's / season's word, no seating
// number (a size's seating is the seating table's — family-format.js), no cross-sell
function tmSentOk(s, row, f) {
  if (!s || /undefined|\s{2}/.test(s)) return false;
  const pt = String((f && f.pt) || (typeof CL !== 'undefined' && CL && CL.pt) || '').toUpperCase();
  try {
    if (typeof rxSentLeaks === 'function' && row && rxSentLeaks(s, row).length) return false;
    if (typeof cpyBannedIn === 'function' && cpyBannedIn(s)) return false;
    if (/\bseats?\b|\bseater|\bpeople\b/i.test(s)) return false;
    // how THIS row is made (its own method when it has one — print-method.js pmRowM), else the listing's
    const pm = row && row.over && row.over.method && typeof pmRowM === 'function' ? pmRowM(row) : typeof pmNow === 'function' ? pmNow() : undefined;
    if (typeof pmBad === 'function' && pmBad(s, pm).length) return false;
    if (f && typeof cpyNotTicked === 'function' && cpyNotTicked(s, f).length) return false;
    if (f && typeof cpyFeatFacts === 'function' && typeof cpyFeatClaims === 'function' && cpyFeatClaims(s, cpyFeatFacts(f)).length) return false;
    if (typeof cpyXsellOf === 'function' && cpyXsellOf(s, pt).length) return false;
    if (typeof cpySeasonFix === 'function' && cpySeasonFix(s).removed.length) return false;
    if (typeof fyWrongOf === 'function' && fyWrongOf({ desc: s }, pt).length) return false;
    if (typeof cpyVocFor === 'function' && typeof cpyVocHits === 'function') { const V = TM.voc && TM.voc.pt === pt ? TM.voc.v : (TM.voc = { pt, v: cpyVocFor(pt) }).v; if (V && cpyVocHits(s, V).length) return false; }
  } catch (e) { return false; }
  return true;
}
// the true sentences a row may get, in our writing's order (swapped to the row)
function tmPool(row, swap) {
  const ctx = typeof rxCtx === 'function' ? rxCtx() : null, f = ctx && ctx.f;
  let pool = typeof rxPool === 'function' ? rxPool(row, swap) : [];
  if (f && typeof cpyTruthSentences === 'function') { try { pool = pool.concat(cpyTruthSentences(f).map(s => tmLine(swap ? swap(s) : s))); } catch (e) { /* the writing's */ } }
  return { pool: [...new Set(pool)].filter(s => tmSentOk(s, row, f)), f };
}
const tmSents = t => (typeof fySentences === 'function' ? fySentences(String(t || '')) : String(t || '').split(/(?<=[.!?])\s+/)).map(x => x.trim()).filter(Boolean);
/** base (ffContent's) → the same text with every length ours: bullets 300–450, description 800+, Item Highlights 100–125 (the title's own
 *  fixes run before). → base, with what was done in base.fixed. */
function tmFitRow(base, row, swap) {
  if (!base || !row || row.parent || row.imp) return base;
  let P = null;
  const pool = () => (P || (P = tmPool(row, swap))).pool;
  const fixed = [];
  const said = x => [x.title].concat(x.bullets || [], [x.desc, x.hl]).join(' ').toLowerCase();
  // the title first: 60–75, our order
  const tf = tmTitleFit(base.title, row);
  if (tf.text && tf.text !== tmLine(base.title)) { base = Object.assign({}, base, { title: tf.text }); tf.fixed.forEach(x => fixed.push(x)); }
  // (12 Dec 2026, 2nd) still over 75 with every part the model has: Check rows asks which to drop (flat-file.js)
  base = Object.assign({}, base, { over: tf.over || null });
  // the sentences added, said one by one (the model's own text is copied as it is — only what falls short of our lengths is added)
  const added = [];
  const said1 = ss => (ss.length ? ` added: ${ss.map(s => `“${s}”`).join(' ')}` : '');
  let bullets = (base.bullets || []).slice(), desc = String(base.desc || ''), hl = String(base.hl || '');
  // bullets: under 300 → our true sentences while they fit (never over 450); over 450 → the last sentences go (the heading and the first stay)
  bullets = bullets.map((b, i) => {
    let t = tmLine(b);
    if (!t) return b;
    if (t.length > 450) {
      const h = typeof fyHead === 'function' ? fyHead(t) : null, head = h ? t.slice(0, t.length - h.body.length) : '';
      const ss = tmSents(h ? h.body : t);
      // the least important first: from the end, never the first sentence, one naming this row's colour / size, or its list of sizes
      const must = s => [row.colour, row.size].filter(Boolean).some(v => s.toLowerCase().includes(String(v).toLowerCase())) || (typeof rxLists === 'function' && rxLists(s).length > 0);
      for (let k = ss.length - 1; k > 0 && (head + ss.join(' ')).length > 450; k--) if (!must(ss[k])) ss.splice(k, 1);
      const n = (head + ss.join(' ')).trim();
      if (n.length < t.length) { fixed.push(`bullet ${i + 1}: ${t.length} → ${n.length} characters (450 at most)`); t = n; }
    } else if (t.length < 300 && pool().length) {
      const was = t.length, ss = [];
      for (const s of pool()) {
        if (t.length >= 300) break;
        if (t.length + 1 + s.length > 450 || said({ title: base.title, bullets: bullets.map((x, k) => (k === i ? t : x)), desc, hl }).includes(s.toLowerCase())) continue;
        t = `${t}${/[.!?]$/.test(t) ? '' : '.'} ${s}`; ss.push(s); added.push({ where: `bullet ${i + 1}`, s });
      }
      if (t.length !== was) fixed.push(`bullet ${i + 1}: ${was} → ${t.length} characters with true sentences —${said1(ss)}`);
    }
    return t;
  });
  // the description: under 800 → true sentences at the end of its last paragraph (never over 1,500)
  if (desc && desc.length < 800 && pool().length) {
    const was = desc.length, ss = [];
    for (const s of pool()) {
      if (desc.length >= 800) break;
      if (desc.length + 1 + s.length > 1500 || said({ title: base.title, bullets, desc, hl }).includes(s.toLowerCase())) continue;
      desc = `${desc.replace(/\s+$/, '')}${/[.!?]$/.test(desc.trim()) ? '' : '.'} ${s}`; ss.push(s); added.push({ where: 'description', s });
    }
    if (desc.length !== was) fixed.push(`description: ${was} → ${desc.length} characters with true sentences —${said1(ss)}`);
  }
  // Item Highlights: 100–125 — over: its least important parts go (never the colour, size or shape); under: a true part not in the title
  if (hl) {
    const sep = /\s\|\s/.test(hl) ? ' | ' : /\s[•·]\s/.test(hl) ? (hl.match(/\s([•·])\s/) || [])[0] : ', ';
    let parts = hl.split(/\s*(?:\||•|·|,)\s*/).map(tmLine).filter(Boolean);
    const parts0 = parts.join('\u0001');
    const keep = p => [row.colour, row.size, row.shape].filter(Boolean).some(v => p.toLowerCase().includes(String(v).toLowerCase())) || /\b(?:square|rectangle|rectangular|oblong|round|oval)\b/i.test(p);
    const join = () => parts.join(sep);
    const was = hl.length;
    for (let i = parts.length - 1; join().length > 125 && i >= 0; i--) if (!keep(parts[i]) && parts.length > 1) parts.splice(i, 1);
    if (join().length < 100) {
      const f = (P || (P = tmPool(row, swap))).f || {};
      const title = String(base.title || '').toLowerCase();
      const inTitle = p => p.toLowerCase().split(/[^\p{L}\p{N}%]+/u).filter(w => w.length > 2).some(w => title.includes(w));
      const cand = [].concat(f.truth || [], [f.care, f.mat && `${f.mat}`, f.pack]).map(tmLine).filter(Boolean)
        .map(p => p.replace(/\b\w/g, ch => ch.toUpperCase()));
      for (const p of cand) {
        if (join().length >= 100) break;
        if (inTitle(p) || parts.some(x => x.toLowerCase() === p.toLowerCase()) || (join() + sep + p).length > 125 || !tmSentOk(p, row, f)) continue;
        parts.push(p); added.push({ where: 'Item Highlights', s: p });
      }
    }
    if (parts.join('\u0001') !== parts0) { fixed.push(`Item Highlights: ${was} → ${join().length} characters`); hl = join(); }
  }
  if (!fixed.length) return base;
  return Object.assign({}, base, { bullets, desc, hl, added, fixed: [...new Set((base.fixed || []).concat(fixed))] });
}
