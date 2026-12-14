/* ============================================================================================
 * PRINT METHOD (5 Dec 2026) — Create Listing says ONLY how this product is really made: every product type and brand, both tabs
 * (New listing, Existing listing / Follow the family).
 *
 *   ASK THE FACT — Step 2 "How is it made?": Hand block print · Screen print · Digital print · Embroidered · Woven / Jacquard · Tie-dye ·
 *     Solid / plain (no print) · Other (typed). One choice for every row; a row's own only in step 3 (its row), only if needed.
 *     SUGGEST, NEVER ASSUME: what the Reference ASIN, the copied SKU or the family's children name is offered ("From …: Hand block print —
 *     same for this product? [Yes] [Change]") and used only after the click; children that disagree are said so.
 *     Not answered → NO method words anywhere (Fill for all rows and Check rows: "How is it made?", a warning).
 *   ONE BUILT-IN WORD LIST PER METHOD (never learned — learned lists made false errors before): a method's words only where it is the
 *     row's method; hand-only claims (handmade, handcrafted, artisan …) only for hand block (and a typed hand method); "print / printed"
 *     only for hand block, screen and digital prints. Spellings as OUR titles of the brand + type write them (pmSpell, Words card).
 *   WHAT GOES WHERE — the title (a method word replaced by the row's; added before the material / product only when 30 %+ of our titles
 *     of the brand + type name a method and the title stays 60–75), each bullet and its heading, the description, Item Highlights, the
 *     search terms (the method's words in, another method's / a hand claim out), the template's columns (only a valid value that matches),
 *     copied text (rewritten, else the sentence out and the bullet made up again from true sentences), the AI (told the method and the
 *     words it must not use). Sellora's own text passes: pmFixGen inside the quality gate, pmFixCl after Prepare.
 *   CHECK ROWS — another method / a hand claim on a non-hand method: an ERROR with [Change to …] [Take it out]; not chosen: a warning.
 *   REPORT (read-only, for the manager) — per brand + type, how many of our listings name each method; the SKUs that name two.
 * ============================================================================================ */
const PM = { memo: new Map() };
const PM_KINDS = ['block', 'screen', 'digital', 'emb', 'woven', 'tiedye'];
// each method: its chip, its words as we write them (title / noun, participle, in a sentence, a heading, Item Highlights, search terms)
const PM_LIST = [
  { k: 'block', label: 'Hand block print', print: 'Hand Block Print', printed: 'Hand Block Printed', head: 'HAND BLOCK PRINTED', hl: 'Hand Block Printed', hand: true, printy: true, kw: ['handmade', 'block printed', 'artisan', 'indian'], must: ['block', 'printed'] },
  { k: 'screen', label: 'Screen print', print: 'Screen Print', printed: 'Screen Printed', head: 'SCREEN PRINTED', hl: 'Screen Printed', printy: true, kw: ['screen printed', 'printed'], must: ['screen', 'printed'] },
  { k: 'digital', label: 'Digital print', print: 'Digital Print', printed: 'Digitally Printed', head: 'VIBRANT DIGITAL PRINT', hl: 'Digital Print', printy: true, kw: ['digital print', 'printed'], must: ['digital', 'print', 'printed'] },
  { k: 'emb', label: 'Embroidered', print: 'Embroidered', printed: 'Embroidered', head: 'EMBROIDERED DESIGN', hl: 'Embroidered', kw: ['embroidered', 'embroidery'], must: ['embroidered'] },
  { k: 'woven', label: 'Woven / Jacquard', print: 'Woven', printed: 'Woven', head: 'WOVEN PATTERN', hl: 'Woven Pattern', kw: ['woven pattern'], must: ['woven'] },
  { k: 'tiedye', label: 'Tie-dye', print: 'Tie-Dye', printed: 'Tie-Dyed', head: 'TIE-DYE PATTERN', hl: 'Tie-Dye', kw: ['tie dye'], must: ['tie', 'dye'] },
  { k: 'solid', label: 'Solid / plain (no print)', print: '', printed: '', head: '', hl: '', kw: ['solid', 'plain'], must: [] },
  { k: 'other', label: 'Other', print: '', printed: '', head: '', hl: '', kw: [], must: [] },
];
// THE WORD LISTS (built in): [kind, words (a regular expression), can be rewritten to another method's words, a hand claim in itself]
const PM_RULES = [
  ['block', 'hand[\\s-]*block[\\s-]*print(?:ed|ing|s)?', 1], ['block', 'block[\\s-]*print(?:ed|ing|s)?', 1], ['block', 'blockprint(?:ed|ing|s)?', 1],
  ['block', 'hand[\\s-]*block(?:ed)?', 1], ['block', 'hand[\\s-]*print(?:ed|ing|s)?', 1], ['block', '(?:printed|stamped)\\s+by\\s+hand'],
  ['block', '(?:carved\\s+)?(?:wooden|wood)\\s+blocks?'], ['block', 'carved\\s+blocks?'], ['block', 'bagru|sanganeri|sanganer|dabu|ajrakh|ajrak|kalamkari'],
  ['block', 'jaipuri\\s+prints?'], ['block', '(?:small\\s+)?(?:variations|irregularities|imperfections)\\s+(?:of|in|from)\\s+(?:the\\s+)?hand\\s*work'],
  ['screen', 'screen[\\s-]*print(?:ed|ing|s)?', 1],
  ['digital', 'digital(?:ly)?[\\s-]*print(?:ed|ing|s)?', 1], ['digital', 'hd[\\s-]*print(?:ed|s)?', 1], ['digital', 'sublimation(?:[\\s-]*print(?:ed|ing)?)?'],
  ['emb', 'hand[\\s-]*embroider(?:ed|y)', 1, 1], ['emb', 'embroider(?:ed|y|ies)', 1], ['emb', 'stitched\\s+designs?'],
  ['woven', 'woven[\\s-]*(?:in\\s+)?(?:patterns?|designs?)'], ['woven', 'woven\\s+into\\s+the\\s+(?:fabric|cloth)'], ['woven', 'jacquard|dobby', 1], ['woven', 'yarn[\\s-]*dyed'],
  ['tiedye', 'tie[\\s-]*dy(?:e|ed|eing|es)', 1], ['tiedye', 'shibori|bandhani'],
  ['hand', 'hand[\\s-]*made|hand[\\s-]*craft(?:ed|s|ing)?|handcraft(?:ed|s|ing)?|hand[\\s-]*work|made\\s+by\\s+hand|artisans?|artisanal'],
  ['print', 'print(?:ed|s|ing)?'],
];
// search terms are single words: a word alone names its method there too ("block", "digital", "embroidery", "jacquard")
const PM_KW_RULES = [['block', 'blocks?|blockprint\\w*'], ['digital', 'digital(?:ly)?|sublimation'], ['emb', 'embroider\\w*'], ['woven', 'woven|jacquard|dobby'], ['tiedye', 'tie-?dy\\w*|shibori|bandhani']];
const pmRe = src => new RegExp(`(?<![\\p{L}\\p{N}])(?:${src})(?![\\p{L}\\p{N}])`, 'giu');
const PM_RX = PM_RULES.map(([k, src, swap, hand]) => ({ k, re: pmRe(src), swap: !!swap, hand: !!hand }));
const PM_KW_RX = PM_KW_RULES.map(([k, src]) => ({ k, re: pmRe(src), swap: false, hand: false }));
// the words the AI must not write, per kind (said with the question)
const PM_SAY = { block: ['hand block print', 'block printed', 'hand printed', 'carved wooden blocks', 'Bagru', 'Sanganeri', 'Dabu', 'Ajrakh', 'Kalamkari', 'Jaipuri print'],
  screen: ['screen printed'], digital: ['digital print', 'digitally printed', 'sublimation'], emb: ['embroidered', 'embroidery', 'stitched design'],
  woven: ['woven pattern', 'jacquard', 'dobby', 'yarn-dyed'], tiedye: ['tie-dye', 'shibori', 'bandhani'], hand: ['handmade', 'handcrafted', 'made by hand', 'artisan', 'artisanal'], print: ['print', 'printed'] };
const PM_STYLE = 'block print design';            // the manager's switch (Words card): a style phrase in a digital print's search terms
const PM_TITLE_SHARE = 0.3;

const pmLine = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const pmEsc = s => String(s == null ? '' : s).replace(/[<>&"']/g, ch => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[ch]));
const pmCl = () => (typeof CL !== 'undefined' && CL ? CL : {});
const pmCapW = s => pmLine(s).toLowerCase().replace(/(^|[\s/-])(\p{L})/gu, (m, p, c) => p + c.toUpperCase());
const pmKindLabel = k => (PM_LIST.find(x => x.k === k) || { label: k }).label;

/* ----- 1. THE WORDS IN A TEXT ----- */
/** Every method / hand / print word of a text, longest first where they overlap: [{ k, said, i, n, swap, hand }]. o.kw: search terms. */
function pmHits(text, o) {
  const t = String(text == null ? '' : text), all = [];
  if (!t) return all;
  PM_RX.concat(o && o.kw ? PM_KW_RX : []).forEach(r => {
    r.re.lastIndex = 0;
    let m;
    while ((m = r.re.exec(t))) { if (!m[0]) { r.re.lastIndex++; continue; } all.push({ k: r.k, said: m[0], i: m.index, n: m[0].length, swap: r.swap, hand: r.hand }); }
  });
  all.sort((a, b) => a.i - b.i || b.n - a.n);
  const out = [];
  let end = -1;
  all.forEach(h => { if (h.i >= end) { out.push(h); end = h.i + h.n; } });
  return out;
}
/** A method by its key ('' / unknown → null = not answered). 'other': from the typed words (its kinds, hand when it says hand). */
function pmGet(k, typed) {
  const base = PM_LIST.find(x => x.k === k);
  if (!base) return null;
  if (k !== 'other') return Object.assign({}, base, { kinds: new Set(k === 'solid' ? [] : [k]), title: base.print });
  const t = pmLine(typed);
  if (!t) return null;                                     // Other with nothing typed: not answered yet
  const hs = pmHits(t), kinds = new Set(hs.map(h => h.k).filter(x => PM_KINDS.includes(x)));
  const like = PM_LIST.find(x => kinds.has(x.k)) || null;
  return Object.assign({}, base, { label: t, print: pmCapW(t), printed: pmCapW(t), head: t.toUpperCase(), hl: pmCapW(t), kw: [t.toLowerCase()], must: t.toLowerCase().split(/\s+/), title: pmCapW(t), kinds,
    hand: /\bhand/i.test(t) || kinds.has('block'), printy: hs.some(h => h.k === 'print') || ['block', 'screen', 'digital'].some(x => kinds.has(x)), typed: t, like: like ? like.k : '' });
}
/** The method a few typed words name (an older draft's "Print words"): its kind, or Other; null for none. */
function pmFromWords(words) {
  const t = pmLine(words);
  if (!t) return null;
  const ks = [...new Set(pmHits(t).map(h => h.k).filter(x => PM_KINDS.includes(x)))];
  return ks.length === 1 && !/\bhand\b/i.test(t.replace(/hand[\s-]*block/i, '')) ? pmGet(ks[0]) : pmGet('other', t);
}
/** Is this word allowed for the method? (m null = not answered: no method word at all) */
function pmAllowed(h, m) {
  if (!m) return false;
  if (h.k === 'print') return !!m.printy;
  if (h.k === 'hand') return !!m.hand;
  return m.kinds.has(h.k) && (!h.hand || !!m.hand);
}
const pmStyleOn = (brand, pt) => { try { return typeof cpyVocAllowOf === 'function' && cpyVocAllowOf(brand || (typeof cpyHsBrand === 'function' ? cpyHsBrand() : ''), pt || pmCl().pt).has(typeof cpyVocPhrase === 'function' ? cpyVocPhrase(PM_STYLE) : PM_STYLE); } catch (e) { return false; } };
/** The words of a text this method may NOT say. o: { kw (search terms: single words count), style (the "block print design" switch) } */
function pmBad(text, m, o) {
  o = o || {};
  let hits = pmHits(text, o);
  if (o.kw && m && m.k === 'digital' && (o.style != null ? o.style : pmStyleOn())) {
    const t = String(text || ''), spans = [];
    const re = /block\s+print\s+design/gi;
    let x;
    while ((x = re.exec(t))) spans.push([x.index, x.index + x[0].length]);
    hits = hits.filter(h => !spans.some(([a, b]) => h.i >= a && h.i < b));
  }
  return hits.filter(h => !pmAllowed(h, m));
}
/** Why a word is wrong for the method, in plain words. */
function pmWhy(h, m) {
  const what = m ? `this product is ${m.label.toLowerCase()}` : 'how it is made is not chosen yet (Step 2)';
  if (h.k === 'hand') return `a hand-only claim — ${what}`;
  if (h.k === 'print') return `a print word — ${what}`;
  return `${pmKindLabel(h.k).toLowerCase()} — ${what}`;
}

/* ----- 2. THE METHOD OF THIS LISTING / ROW ----- */
const pmKey = () => String((pmCl().wb || {}).method || '');
const pmBrand = () => pmCl().brandName || (typeof cqBrandNow === 'function' ? cqBrandNow() : '') || '';
function pmMemo(k, fn) {
  const key = k + '|' + (typeof lmVersion === 'function' ? lmVersion() : 0);
  if (PM.memo.has(key)) return PM.memo.get(key);
  const v = fn();
  PM.memo.set(key, v);
  if (PM.memo.size > 300) PM.memo.delete(PM.memo.keys().next().value);
  return v;
}
const pmListings = (brand, pt) => (typeof cpfListings === 'function' ? cpfListings(brand, pt) : []).map(x => x.m);
/** How OUR titles of the brand + type write each method: { block: { w: 'Hand Block Print', n, all: [[w, n]] }, …, n (titles), named (titles naming one) } */
function pmSpell(brand, pt) {
  const P = String(pt || '').toUpperCase();
  return pmMemo('spell|' + brand + '|' + P, () => {
    const L = pmListings(brand, P), cnt = {}, out = { n: L.length, named: 0 };
    L.forEach(m => {
      const hs = pmHits(m.t || '').filter(h => PM_KINDS.includes(h.k));
      if (hs.length) out.named++;
      hs.forEach(h => { const w = pmCapW(h.said.replace(/[\s-]+/g, ' ')); const c = cnt[h.k] || (cnt[h.k] = new Map()); c.set(w, (c.get(w) || 0) + 1); });
    });
    Object.entries(cnt).forEach(([k, c]) => { const all = [...c.entries()].sort((a, z) => z[1] - a[1]); out[k] = { w: all[0][0], n: all[0][1], all }; });
    return out;
  });
}
/** The method with our titles' spelling for its title word (as most of ours of the brand + type write it). */
function pmSpelled(m, brand, pt) {
  if (!m || !PM_KINDS.includes(m.k)) return m;
  const sp = pmSpell(brand != null ? brand : pmBrand(), pt || pmCl().pt);
  return sp[m.k] && sp[m.k].w ? Object.assign({}, m, { title: sp[m.k].w }) : m;
}
/** This listing's method (Step 2) — null = not answered. */
function pmNow() { const wb = pmCl().wb || {}; return pmSpelled(pmGet(wb.method || '', wb.methodOther)); }
/** A row's own method (step 3, only if needed), else the listing's. */
function pmRowM(r) { const k = r && r.over && r.over.method; return k ? pmSpelled(pmGet(k, (pmCl().wb || {}).methodOther)) : pmNow(); }
/** Step 2's basics (create-wizard.js cwSync): the print words ARE how it is made — as our titles spell it; none until it is chosen.
 *  An older draft's typed "Print words" (the team's own answer) become its method. */
function pmSyncWb(wb) {
  if (!wb) return;
  if (!wb.method && pmLine(wb.print)) { const m0 = pmFromWords(wb.print); if (m0) { wb.method = m0.k; if (m0.k === 'other') wb.methodOther = m0.typed; } }
  const m = pmSpelled(pmGet(wb.method || '', wb.methodOther));
  wb.print = m ? m.title || '' : '';
}
/** Is "How is it made?" still to answer (a product we write rich text for)? */
function pmAsk() {
  const cl = pmCl();
  if (!cl.pt || pmNow()) return false;
  return typeof cnRich === 'function' ? cnRich(cl.pt) : true;
}
/** The title's method word for a NEW listing: only with a method, and only when 30 %+ of our titles of the brand + type name one (or the
 *  reference / house title has one) — '' otherwise. */
function pmTitleWord(pt, o) {
  o = o || {};
  const m = o.m !== undefined ? o.m : pmNow();
  if (!m || !m.title) return '';
  if (o.fmtPrint) return m.title;
  const P = pt || pmCl().pt;
  let sp = pmSpell(pmBrand(), P);
  // a brand with no listing of the type yet: our other brands' titles of it (our house format)
  if (!sp.n) {
    const B = typeof CW_BRANDS !== 'undefined' ? CW_BRANDS.map(b => b[0]) : ['Ridhi', 'Whimsical Corner', 'CPC'];
    sp = B.filter(b => b !== pmBrand()).map(b => pmSpell(b, P)).reduce((a, x) => ({ n: a.n + x.n, named: a.named + x.named }), { n: 0, named: 0 });
    // …and a type none of ours is yet: one of our textiles takes our textiles' house title (Brand · Colour · Print · Shape · Product · Size)
    if (!sp.n && typeof cnTextile === 'function' && cnTextile(P)) return m.title;
  }
  return sp.n && sp.named / sp.n >= PM_TITLE_SHARE ? m.title : '';
}

/* ----- 3. REWRITING A TEXT TO THE ROW'S METHOD ----- */
const pmCase = (to, said) => (said === said.toUpperCase() && /\p{Lu}/u.test(said) ? to.toUpperCase() : /^\p{Lu}/u.test(said) && said.split(/\s+/).every(w => /^[\p{Lu}\d]/u.test(w)) ? pmCapW(to) : /^\p{Lu}/u.test(said) ? to.charAt(0).toUpperCase() + to.slice(1).toLowerCase() : to.toLowerCase());
/** The row's words for a word of another method, in the same form ("hand block printed" → "digitally printed"); null = cannot be said truly. */
function pmTo(h, m) {
  if (!h.swap || !m || !m.print) return null;
  const s = h.said.toLowerCase();
  const form = /printing$/.test(s) ? 'ing' : /(?:prints|ies)$/.test(s) ? 'pl' : /(?:ed)$/.test(s) ? 'ed' : 'n';
  if (form === 'ed') return m.printed;
  if (form === 'n') return m.print;
  if (!m.printy) return null;
  return form === 'pl' ? m.print + 's' : m.print + 'ing';
}
const pmArticle = (a, w) => { const an = /^[aeiou]/i.test(w); const up = a.charAt(0) === 'A'; return an ? (up ? 'An' : 'an') : (up ? 'A' : 'a'); };
function pmTidy(t) {
  return String(t || '').replace(/[ \t]{2,}/g, ' ').replace(/\s+([,.;:!?])/g, '$1').replace(/,\s*,/g, ',').replace(/\(\s*\)/g, '').replace(/\s+(?:and|&|with)\s*(?=[,.;:!?)]|$)/gi, '')
    .replace(/(^|[,(:–—-]\s*)(?:and|&)\s+(?=[,.;:!?)]|$)/gi, '$1').replace(/([-–—|,])\s*(?:[-–—|,]\s*)+/g, '$1 ').replace(/^\s*[-–—|,]\s*/, '').replace(/\s*[-–—|,]\s*$/, '').trim();
}
/** Words of a title / Item Highlights / search terms / a heading: another method's words → the row's (same form; a title: its title word,
 *  once), what cannot be said truly → out. o: { title, kw, drop (only take out), style } → { text, fixed } */
function pmFixWords(text, m, o) {
  o = o || {};
  const t = String(text == null ? '' : text), fixed = [];
  const bad = pmBad(t, m, o);
  if (!bad.length) return { text: t, fixed };
  let out = '', at = 0, used = !!(o.title && pmHits(t).some(h => PM_KINDS.includes(h.k) && pmAllowed(h, m)));
  bad.forEach(h => {
    let to = o.drop ? null : o.title ? (h.swap && m && m.title ? m.title : null) : pmTo(h, m);
    if (to && o.title && used) to = '';
    let pre = t.slice(at, h.i);
    if (to) {
      to = pmCase(to, h.said);
      if (o.title) used = true;
      if (/\b(a|an)\s+$/i.test(pre)) pre = pre.replace(/\b(a|an)(\s+)$/i, (mm, a, sp) => pmArticle(a, to) + sp);
      fixed.push(`"${h.said}" → "${to}"`);
    } else { to = ''; fixed.push(`"${h.said}" out — ${pmWhy(h, m)}`); }
    out += pre + to;
    at = h.i + h.n;
  });
  out += t.slice(at);
  return { text: o.kw ? out.replace(/\s{2,}/g, ' ').trim() : pmTidy(out), fixed };
}
/** A bullet's heading: method words → the row's; a heading of only method words → the method's own heading (none: our design heading). */
function pmHead(h, m) {
  const raw = String(h == null ? '' : h);
  if (!raw || !pmBad(raw, m).length) return raw;
  const sm = raw.match(/\s*[-–—:|]+\s*$/), sep = sm ? sm[0] : '', body = sep ? raw.slice(0, raw.length - sep.length) : raw;
  const caps = body === body.toUpperCase() && /\p{Lu}/u.test(body);
  let rest = body;
  pmHits(body).slice().reverse().forEach(x => { rest = rest.slice(0, x.i) + ' ' + rest.slice(x.i + x.n); });
  rest = rest.replace(/\b(?:and|&|with|by|the|a|an|of|in|for)\b/gi, ' ').replace(/[\s,/&+:-]+/g, ' ').trim();
  let out = !rest ? (m && m.head ? m.head : (typeof CPY_HOUSE_HEADS !== 'undefined' ? CPY_HOUSE_HEADS.design : 'UNIQUE DESIGN')) : pmFixWords(body, m).text;
  out = caps ? out.toUpperCase() : /^\p{Lu}/u.test(body) && body.split(/\s+/).every(w => /^[\p{Lu}\d&]/u.test(w)) ? pmCapW(out) : out.charAt(0).toUpperCase() + out.slice(1).toLowerCase();
  return out + sep;
}
const pmSentences = s => (typeof fySentences === 'function' ? fySentences(s) : String(s || '').match(/[^.!?;]+(?:[.!?;]+|$)/g) || []);
/** A bullet / the description: the heading fixed, each sentence rewritten to the row's method — one that still is not true goes
 *  (o.drop: every sentence with a wrong word goes, none rewritten; o.keep: rewrite only, leave the rest for the caller). → { text, fixed, dropped } */
function pmFixBlock(text, m, o) {
  o = o || {};
  const t = String(text == null ? '' : text), fixed = [], dropped = [];
  if (!pmBad(t, m).length) return { text: t, fixed, dropped };
  const paras = t.split(/(\n\s*\n|(?:<br\s*\/?>\s*){2,})/i);
  const out = paras.map((p, pi) => {
    if (pi % 2) return p;                                                // a paragraph break as written
    const h = typeof fyHead === 'function' ? fyHead(p) : null;
    let head = h ? h.raw : '', body = h ? h.body : p;
    if (head && pmBad(head, m).length) { const nh = pmHead(head, m); fixed.push(`heading "${head.trim()}" → "${nh.trim()}"`); head = nh; }
    const sents = pmSentences(body).map(s => {
      if (!pmBad(s, m).length) return s;
      if (o.drop) { dropped.push(s.trim()); return ''; }
      const w = pmFixWords(s, m);
      if (!pmBad(w.text, m).length && !w.fixed.some(x => / out — /.test(x))) { fixed.push(...w.fixed); return (/^\s/.test(s) ? ' ' : '') + w.text; }
      if (o.keep) return s;
      dropped.push(s.trim());
      return '';
    });
    const b = sents.join('').replace(/[ \t]{2,}/g, ' ').trim();
    return head ? `${head.replace(/\s+$/, '')} ${b}`.trim() : b;
  }).join('');
  dropped.forEach(s => fixed.push(`"${s.slice(0, 60)}${s.length > 60 ? '…' : ''}" out — not true for ${m ? m.label.toLowerCase() : 'a product whose make is not chosen'}`));
  return { text: out.replace(/^\s+|\s+$/g, ''), fixed, dropped };
}
const pmBytes = s => (typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(String(s || '')).length : String(s || '').length);
/** Search terms: another method's words / a hand claim out; the row's method words in (o.add), within the byte limit (the last of the
 *  others make room — the method's words are the important ones). → { text, fixed } */
function pmFixKw(kw, m, o) {
  o = o || {};
  const r = pmFixWords(kw, m, { kw: true, drop: true, style: o.style });
  let toks = r.text.split(/\s+/).filter(Boolean);
  const fixed = r.fixed.slice();
  if (o.add && m) {
    // never a word the title says (our search-term rule: the title is searched already)
    const have = new Set(toks.map(w => w.toLowerCase()).concat(String(o.title || '').toLowerCase().split(/[^\p{L}\p{N}%]+/u).filter(Boolean)));
    const want = [];
    (m.must || []).concat(m.k === 'digital' && (o.style != null ? o.style : pmStyleOn()) ? [PM_STYLE] : []).forEach(p => p.split(/\s+/).forEach(w => { const k = w.toLowerCase(); if (k && !have.has(k) && !want.includes(k)) want.push(k); }));
    if (want.length) {
      const max = o.max || (typeof cpyKwMax === 'function' ? cpyKwMax() : 249);
      while (toks.length && pmBytes(toks.concat(want).join(' ')) > max) toks.pop();
      if (pmBytes(toks.concat(want).join(' ')) <= max) { toks = toks.concat(want); fixed.push(`added: ${want.join(' ')}`); }
    }
    // still short of 150 bytes: the method's own words even where the title says them (the important words may repeat the title — listing-ai.js AI_KW_TITLE_OK)
    if (o.title && pmBytes(toks.join(' ')) < 150) { const now = new Set(toks.map(w => w.toLowerCase())); const more = (m.must || []).filter(w => !now.has(w)); if (more.length && pmBytes(toks.concat(more).join(' ')) <= (o.max || 249)) { toks = toks.concat(more); fixed.push(`added: ${more.join(' ')}`); } }
  }
  return { text: toks.join(' '), fixed };
}
/** A title: the method word the row's (its title word, once), another / a hand claim out; o.add (a NEW listing): the title word put in
 *  before the material / product when our titles name a method (30 %+) and the title stays within 75. → { text, fixed } */
function pmFixTitle(t, m, o) {
  o = o || {};
  const r = pmFixWords(t, m, { title: true });
  let text = r.text;
  const fixed = r.fixed.slice();
  const says = w => new RegExp(`(^|[^\\p{L}])${String(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'iu').test(text);
  if (o.add && m && m.title && !says(m.title) && !pmHits(text).some(h => PM_KINDS.includes(h.k) && pmAllowed(h, m))) {
    const word = pmTitleWord(o.pt, { m });
    const f = o.f || {};
    const anchors = [f.mat && pmCapW(f.mat.replace(/\d+\s?%/g, '')), f.prod, f.prod && f.prod.split(' ').pop()].filter(Boolean);
    for (const a of anchors) {
      if (!word) break;
      const re = new RegExp(`(^|\\s)((?:\\d+\\s?%\\s*)?${String(a).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})(?=\\s|$|,)`, 'i');
      if (!re.test(text)) continue;
      const t2 = text.replace(re, (mm, p, w) => `${p}${word} ${w}`);
      if (t2.length <= (o.max || 75)) { text = t2; fixed.push(`added "${word}"`); }
      break;
    }
  }
  return { text, fixed };
}
/** Every text of a written listing (New: s.gen; o.parts): rewritten to the method — a bullet's / the description's untrue sentence is
 *  left for the caller to take out and make up again (cqSelfFix), unless o.drop. → log lines */
function pmFixGen(gen, o) {
  o = o || {};
  if (!gen) return [];
  const m = o.m !== undefined ? o.m : pmNow(), log = [], parts = o.parts || ['titles', 'bullets', 'desc', 'hl', 'kw'];
  const note = (x, fx) => { if (fx.length) x.fixed = [...new Set((x.fixed || []).concat(fx))]; };
  if (parts.includes('titles')) (gen.titles || []).forEach(t => { const r = pmFixTitle(t.text, m, { add: o.add, f: o.f, pt: o.pt }); if (r.text !== t.text) { t.text = r.text; note(t, r.fixed); log.push(...r.fixed.map(x => 'title: ' + x)); } });
  if (parts.includes('bullets')) (gen.bullets || []).forEach((b, i) => { const r = pmFixBlock(b.text, m, { keep: !o.drop, drop: false }); if (r.text !== b.text) { b.text = r.text; note(b, r.fixed); log.push(...r.fixed.map(x => `bullet ${i + 1}: ${x}`)); } });
  if (parts.includes('desc') && gen.desc && gen.desc.text) { const r = pmFixBlock(gen.desc.text, m, { keep: !o.drop }); if (r.text !== gen.desc.text) { gen.desc = Object.assign({}, gen.desc, { text: r.text }); note(gen.desc, r.fixed); log.push(...r.fixed.map(x => 'description: ' + x)); } }
  if (parts.includes('hl') && gen.hl && gen.hl.text) { const r = pmFixWords(gen.hl.text, m); if (r.text !== gen.hl.text) { gen.hl = Object.assign({}, gen.hl, { text: r.text }); note(gen.hl, r.fixed); log.push(...r.fixed.map(x => 'Item Highlights: ' + x)); } }
  const pick = gen.titles && (gen.titles[gen.pick || 0] || gen.titles[0]);
  if (parts.includes('kw') && gen.kw && gen.kw.text != null) { const r = pmFixKw(gen.kw.text, m, { add: true, title: o.title != null ? o.title : pick ? pick.text : '' }); if (r.text !== gen.kw.text) { gen.kw = Object.assign({}, gen.kw, { text: r.text }); note(gen.kw, r.fixed); log.push(...r.fixed.map(x => 'search terms: ' + x)); } }
  return log;
}
/** Existing listing (CL.ai after Prepare — the copied SKU's, the family's, the AI's, our rules'): every text to the row's method, an
 *  untrue sentence out and the bullet made up again from our true sentences (also while following the family). */
function pmFixCl() {
  const cl = pmCl(), ai = cl.ai || {}, m = pmNow(), log = [];
  const fx = (s, fn) => { if (!s || s.err || s.text == null) return; const r = fn(s.text); if (JSON.stringify(r.text) !== JSON.stringify(s.text)) { s.text = r.text; s.fixed = [...new Set((s.fixed || []).concat(r.fixed))]; log.push(...r.fixed); } };
  fx(ai.title, t => pmFixTitle(t, m));
  fx(ai.hl, t => pmFixWords(t, m));
  fx(ai.kw, t => pmFixKw(t, m, { add: true, title: (ai.title && !ai.title.err && ai.title.text) || cl.title || '' }));
  fx(ai.desc, t => pmFixBlock(t, m));
  let pool = null;
  fx(ai.bullets, list => {
    const fixed = [];
    const text = (Array.isArray(list) ? list : [list]).map(b => {
      const r = pmFixBlock(b, m);
      fixed.push(...r.fixed);
      if (!r.dropped.length || r.text.length >= 300) return r.text;
      // made up again from our true sentences (listing-copy.js cpySentencePool) — never one with a wrong method word, never one said already
      if (pool == null) { try { pool = typeof cpySentencePool === 'function' && typeof cpyCtxClone === 'function' ? cpySentencePool(cpyCtxClone(typeof clCtx === 'function' ? clCtx() : null, typeof clF === 'function' ? clF() : null)).filter(s => !pmBad(s, m).length) : []; } catch (e) { pool = []; } }
      let out = r.text;
      const said = () => [].concat(ai.bullets.text || [], [ai.desc && ai.desc.text]).join(' ') + ' ' + out;
      for (const s of pool) { if (out.length >= 300) break; if (said().includes(s) || out.length + 1 + s.length > 450) continue; out = `${out} ${s}`.trim(); }
      return out;
    }).filter(Boolean);
    return { text, fixed };
  });
  return log;
}
/** The texts of a row of step 3 with the row's OWN method (only when it differs from the listing's). */
function pmRowText(base, row) {
  const k = row && row.over && row.over.method;
  if (!k || k === pmKey()) return base;
  const m = pmRowM(row), fixed = [];
  const t = pmFixTitle(base.title, m), h = pmFixWords(base.hl, m), w = pmFixKw(base.kw, m, { add: true, title: t.text }), d = pmFixBlock(base.desc, m);
  const bl = (base.bullets || []).map(b => { const r = pmFixBlock(b, m); fixed.push(...r.fixed); return r.text; }).filter(Boolean);
  fixed.push(...t.fixed, ...h.fixed, ...w.fixed, ...d.fixed);
  return Object.assign({}, base, { title: t.text, hl: h.text, kw: w.text, desc: d.text, bullets: bl, fixed: [...new Set((base.fixed || []).concat(fixed.length ? [`how it is made: ${m ? m.label : '—'} (this row)`] : []))] });
}
/** After "How is it made?" changes: every text already written (the options, the suggestions, the boxes) follows it. */
function pmApplyAll() {
  const cl = pmCl(), m = pmNow();
  const g = cl.cn && cl.cn.gen;
  if (g) pmFixGen(g, { m, drop: true });
  if (cl.ai && Object.keys(cl.ai).length) pmFixCl();
  if (cl.title) cl.title = pmFixTitle(cl.title, m).text;
  if (Array.isArray(cl.bullets)) cl.bullets = cl.bullets.map(b => (String(b || '').trim() ? pmFixBlock(b, m).text : b));
  if (cl.desc) cl.desc = pmFixBlock(cl.desc, m).text;
  if (cl.kw) cl.kw = pmFixKw(cl.kw, m, { add: true, title: cl.title }).text;
  if (cl.fields && cl.fields.title_differentiation) cl.fields = Object.assign({}, cl.fields, { title_differentiation: pmFixWords(cl.fields.title_differentiation, m).text });
}

/* ----- 4. TRUE SENTENCES OF EACH METHOD (listing-copy.js cpyPieces) ----- */
/** The make sentence of the bullet / description: only what is true for the method ('' = none: solid, not answered). */
function pmMakeLine(f, L) {
  const m = f && f.pm;
  if (!m) return '';
  const k = m.k === 'other' ? m.like : m.k;
  if (k === 'block') return `Every ${L} is hand block printed${f.india ? ' by artisans in India' : ''} with carved wooden blocks, so each piece carries small variations that make it one of a kind.`;
  if (k === 'screen') return `Every ${L} is screen printed, so the colors sit evenly and the design stays clear from edge to edge.`;
  if (k === 'digital') return `Every ${L} is digitally printed, so fine details stay sharp and the design can use many colors.`;
  if (k === 'emb') return `The design is ${m.hand ? 'hand embroidered' : 'embroidered'}: stitched into the fabric, it has a soft, raised texture you can see and feel.`;
  if (k === 'woven') return 'The pattern is woven into the fabric itself, so it is part of the cloth rather than added on top.';
  if (k === 'tiedye') return `Every ${L} is tie-dyed, so the color pattern varies a little from piece to piece.`;
  return '';
}
/** The design bullet's "how it looks" sentence by the method (a table linen: o.table). */
function pmLookLine(f, table) {
  const m = f && f.pm, k = m ? (m.k === 'other' ? m.like || (m.printy ? 'screen' : '') : m.k) : '';
  const t = table ? ' across the whole table' : '', end = table ? ' without overpowering your plates.' : ' without feeling busy.';
  if (m && (m.printy || ['block', 'screen', 'digital'].includes(k))) return table ? 'The print looks crisp across the whole table and adds color without overpowering your plates.' : 'The print looks crisp and adds color without feeling busy.';
  if (k === 'emb') return `The embroidered design looks neat${t} and adds texture${end}`;
  if (k === 'woven') return `The woven pattern looks neat${t} and adds texture${end}`;
  if (k === 'tiedye') return `The tie-dye pattern adds soft color${t}${end}`;
  if (m && m.k === 'solid') return table ? 'The solid color looks clean across the whole table and lets your plates stand out.' : 'The solid color looks clean and goes with everything.';
  return `The design adds color${t}${end}`;
}
/** A few more true lines of the method (the self-check's last words when a bullet / the description is short) — never a claim we were
 *  not given (no fade-resistant, eco inks, colourfast …). */
function pmMoreLines(f) {
  const m = f && f.pm, L = (f && f.low) || 'piece';
  if (!m) return [];
  const k = m.k === 'other' ? m.like : m.k;
  if (k === 'digital') return ['Digital printing lets the design show fine lines, soft shading and many colors in one piece.', `The design is printed edge to edge, so the whole ${L} looks finished.`];
  if (k === 'screen') return ['Screen printing lays down each color evenly, so the pattern looks clean and bold.', `The design is printed across the ${L}, so it looks finished from every side of the room.`];
  if (k === 'emb') return ['The stitched design adds texture you can feel, not just see.', 'Each motif is sewn into the fabric, so the design is part of the piece itself.'];
  if (k === 'woven') return ['Because the pattern is part of the weave, it has a soft, textured look.', `The woven design gives the ${L} depth you can see up close.`];
  if (k === 'tiedye') return ['The color pattern is made by tying and dyeing the fabric, so each piece is a little different.', 'Soft bands of color run through the fabric for a relaxed, easy look.'];
  if (m.k === 'solid') return ['The solid color goes with patterned plates, napkins and decor alike.', `One even color across the whole ${L} keeps the look calm and simple.`];
  return [];
}
/** Item Highlights' method words ('' = none). */
const pmHlWord = f => (f && f.pm ? f.pm.hl || '' : '');
/** The method's search words (listing-copy.js cpyKw). */
const pmKwWords = f => (f && f.pm ? f.pm.kw.concat(f.pm.k === 'digital' && pmStyleOn() ? [PM_STYLE] : []) : []);
/** The words the AI must not write for this method (said with the question). */
function pmNever(m) {
  const out = [];
  PM_KINDS.filter(k => !(m && m.kinds.has(k))).forEach(k => out.push(...PM_SAY[k]));
  if (!(m && m.hand)) out.push(...PM_SAY.hand);
  if (!(m && m.printy)) out.push(...PM_SAY.print);
  return [...new Set(out)];
}
/** A rule's message about the "Block Print" title keyword / the safety check losing a method word — not this row's problem when the row
 *  is not hand block (or a lost word is another method's). */
function pmRuleFail(msg, m) {
  m = m !== undefined ? m : pmNow();
  const t = String(msg || '');
  if (/block[\s-]*print/i.test(t) && /no "|missing|keyword|says it/i.test(t) && !(m && m.kinds.has('block'))) return true;
  const lost = /would lose/i.test(t) ? (t.match(/"([^"]+)"/g) || []).map(x => x.slice(1, -1)) : [];
  return lost.length > 0 && lost.every(w => pmBad(w, m).length > 0);
}

/* ----- 5. SUGGEST, NEVER ASSUME ----- */
/** The method one listing names: { k (one kind, '' when none or two), kinds } — its title first, then its whole text. */
function pmListingKind(m) {
  if (!m) return { k: '', kinds: [] };
  const ks = t => [...new Set(pmHits(t).map(h => h.k).filter(x => PM_KINDS.includes(x)))];
  const inT = ks(m.t || m.title || '');
  const all = ks([m.t || m.title || ''].concat(m.bl || m.bullets || [], [m.d || m.desc || ''], m.hl || [], [m.kw || '']).join(' \u0001 '));
  return { k: inT.length === 1 ? inT[0] : !inT.length && all.length === 1 ? all[0] : '', kinds: all };
}
/** What the Reference ASIN, the copied SKU, the family's children name: [{ label, k, counts: [[k, n]], two, n }] */
function pmSuggest() {
  const cl = pmCl(), out = [];
  const src = (label, list) => {
    const cnt = new Map();
    let two = 0;
    list.forEach(m => { const x = pmListingKind(m); if (x.k) cnt.set(x.k, (cnt.get(x.k) || 0) + 1); else if (x.kinds.length > 1) { two++; x.kinds.forEach(k => cnt.set(k, (cnt.get(k) || 0) + 1)); } });
    if (!cnt.size) return;
    const counts = [...cnt.entries()].sort((a, z) => z[1] - a[1]);
    out.push({ label, k: counts.length === 1 ? counts[0][0] : '', counts, two, n: list.length });
  };
  const ref = typeof cqRef === 'function' ? cqRef() : null;
  if (ref) src(`the reference ${(cl.ref && (cl.ref.asin || cl.ref.sku)) || ''}`.trim(), [ref]);
  if (cl.mode !== 'new' && cl.src) {
    let m = null;
    try { m = typeof lmGet === 'function' ? lmGet(cl.src, cl.brand) || lmGet(cl.src) : null; } catch (e) { m = null; }
    src(`the copied SKU ${cl.src}`, [m || { t: cl.srcTitle || cl.title, bl: cl.bullets, d: cl.desc, kw: cl.kw }]);
  }
  if (cl.mode !== 'new' && typeof fyKids === 'function') {
    let kids = [];
    try { kids = fyKids().filter(k => k.sku !== cl.src); } catch (e) { kids = []; }
    if (kids.length) src(`the family's ${kids.length} other child${kids.length === 1 ? '' : 'ren'}`, kids);
  }
  return out;
}

/* ----- 6. STEP 2 · STEP 3 · CHECK ROWS ----- */
function pmStep2Html() {
  const cl = pmCl();
  if (!cl.pt) return '';
  const wb = cl.wb || {}, k = wb.method || '', m = pmNow();
  const sug = pmSuggest().filter(s => !(cl.pmNo || {})[s.label]).map(s => {
    if (s.k) return s.k === k ? `<div class="cw-found pm-sug" data-pm-sug>✓ Same as ${pmEsc(s.label)}: ${pmEsc(pmKindLabel(s.k))}</div>`
      : `<div class="cw-need pm-sug" data-pm-sug>From ${pmEsc(s.label)}: <b>${pmEsc(pmKindLabel(s.k))}</b>${s.two ? ` <small class="muted">(${s.two} name two methods)</small>` : ''} — same for this product? <button type="button" class="sp-main" data-pm="set" data-pm-k="${s.k}" style="width:auto;padding:2px 12px">Yes</button> <button type="button" class="ghost im-b" data-pm="change" data-pm-l="${pmEsc(s.label)}">Change</button></div>`;
    return `<div class="cw-warn pm-sug" data-pm-sug>${s.n > 1 ? `${pmEsc(s.label.replace(/^the /, 'The '))} disagree` : `${pmEsc(s.label.replace(/^the /, 'The '))} names two methods`}: ${s.counts.map(([x, n]) => `${n} ${s.n > 1 ? 'say' : '×'} ${pmEsc(pmKindLabel(x))}`).join(', ')} — which one is this product? Choose below.</div>`;
  }).join('');
  const chips = PM_LIST.map(x => `<button type="button" class="cn-chip pm-chip${k === x.k ? ' is-on' : ''}" data-pm="set" data-pm-k="${x.k}" aria-pressed="${k === x.k}">${pmEsc(x.label)}</button>`).join(' ');
  const other = k === 'other' ? `<input data-pm-in="other" value="${pmEsc(wb.methodOther || '')}" placeholder="e.g. Hand embroidered, Batik" style="max-width:240px">` : '';
  const now = m ? `<small class="muted" data-pm-now>Written as “${pmEsc(m.title || m.label)}” — only this method's words in the title, bullets, description, Item Highlights and search terms${m.hand ? '' : '; never handmade / handcrafted / artisan'}${m.printy ? '' : '; never "print / printed"'}.</small>`
    : `<small class="cw-fill" data-pm-ask>not chosen yet — no print or make words are written until it is</small>`;
  return `<div class="cw-sub pm-card" data-pm-card>How is it made? <small class="muted">one choice for every row (a row's own: click the row in step 3) — only what is true</small></div>${sug}<div class="cn-row pm-chips" data-pm-chips>${chips}${other}</div><div>${now}</div>`;
}
/** Fill for all rows: "How is it made?" while it is not answered (a warning, never blocking). */
function pmFillHtml() {
  if (!pmAsk()) return '';
  return `<div class="ff-fa-i is-red" data-pm-fill><span class="ff-fa-l"><span class="ff-dot" title="Not chosen"></span>How is it made? <small class="muted">no print / make words until it is chosen (Step 2)</small></span><span class="cn-row">${PM_LIST.filter(x => x.k !== 'other').map(x => `<button type="button" class="cn-chip" data-pm="set" data-pm-k="${x.k}">${pmEsc(x.label)}</button>`).join(' ')}</span></div>`;
}
/** Step 3, a row's own method (only if it differs). */
function pmRowHtml(r) {
  if (!r || r.parent) return '';
  const own = (r.over && r.over.method) || '', m = pmNow();
  return `<label class="pm-row" data-pm-row>How is it made (this row) <select data-ff-pm="1"><option value="">same as all rows${m ? ` (${pmEsc(m.label)})` : ' (not chosen)'}</option>${PM_LIST.filter(x => x.k !== 'other').map(x => `<option value="${x.k}"${own === x.k ? ' selected' : ''}>${pmEsc(x.label)}</option>`).join('')}</select></label>`;
}
/** Check rows: a row's texts against its method → [{ col, msg, f, i }] (an error: a false claim is truly wrong). */
function pmRowProblems(r, c) {
  const m = pmRowM(r);
  if (!m || !c) return [];
  const out = [];
  const say = (col, where, text, f, i) => {
    const bad = pmBad(text, m, { kw: f === 'kw' });
    if (!bad.length) return;
    const ws = [...new Set(bad.map(h => h.said.toLowerCase()))];
    const hand = bad.every(h => h.k === 'hand');
    out.push({ col, f, i, msg: `${where} says ${ws.map(w => `"${w}"`).join(', ')} — ${hand ? 'a hand-only claim; ' : ''}this product is ${m.label.toLowerCase()} (a false claim)` });
  };
  say('Title', 'The title', c.title, 'title', -1);
  (c.bullets || []).forEach((b, i) => say('Bullets', `Bullet ${i + 1}`, b, 'bullets', i));
  say('Description', 'The description', c.desc, 'desc', -1);
  say('Item Highlights', 'Item Highlights', c.hl, 'hl', -1);
  say('Search terms', 'The search terms', c.kw, 'kw', -1);
  return out;
}
/** A problem's buttons (flat-file.js ffActHtml): [Change to …] [Take it out]. */
function pmActHtml(a, keys) {
  const m = pmNow(), d = `data-ff-keys="${keys}" data-ff-f="${pmEsc(a.f)}" data-ff-i="${a.i}"`;
  return (m && m.print ? ` <button type="button" class="ghost im-b" data-ff="pmfix" ${d}>Change to ${pmEsc(m.label.toLowerCase())}</button>` : '')
    + ` <button type="button" class="ghost im-b" data-ff="pmdrop" ${d}>Take it out</button>`;
}
/** [Change to …] / [Take it out] on every row the problem names (a row's own text: its override). */
function pmRowFix(act, d) {
  if (typeof ffS !== 'function' || typeof ffRows !== 'function') return;
  const s = ffS(), rows = ffRows(), drop = act === 'pmdrop', f = d.ffF, i = Number(d.ffI);
  let ks = [];
  try { ks = JSON.parse(d.ffKeys || '[]'); } catch (e) { ks = [d.ffKeys]; }
  (Array.isArray(ks) ? ks : [ks]).filter(Boolean).forEach(k => {
    const r = rows.find(x => x.key === k);
    if (!r) return;
    const m = pmRowM(r), c = ffContent(r), o = s.over[k] = Object.assign({}, s.over[k]);
    if (f === 'title') o.title = drop ? pmFixWords(c.title, m, { drop: true }).text : pmFixTitle(c.title, m).text;
    else if (f === 'hl') o.hl = pmFixWords(c.hl, m, { drop }).text;
    else if (f === 'kw') o.kw = pmFixKw(c.kw, m, { add: !drop, title: c.title }).text;
    else if (f === 'desc') o.desc = pmFixBlock(c.desc, m, { drop }).text;
    else if (f === 'bullets') o.bullets = (c.bullets || []).map((b, j) => (j === i || i < 0 ? pmFixBlock(b, m, { drop }).text : b)).filter(Boolean);
  });
  if (typeof FF !== 'undefined') { FF.memo.k = ''; if (FF.cmemo) FF.cmemo.clear(); }
  if (typeof ffDraftSoon === 'function') ffDraftSoon();
}
/* ----- 7. THE TEMPLATE'S COLUMNS: only a valid value that matches the row's method ----- */
const PM_COL_TEXT = /^(?:title|bullet|desc|kw|hl|sku|pt|brand|parentSku|parentage|relType|theme|colour|size|shape|price|qty|upc|upcType|img|action|condition|itk|channel)$/;
/** Our default of Compliance – Printing method (flat-file.js ffPrintWant) and Is Handmade: by the method; not answered → none. */
function pmPrintWant() {
  const m = pmNow();
  if (!m) return [];
  if (!m.kinds.has('block') && !(m.k === 'other' && m.hand && m.printy)) return [];
  return /batik/i.test(m.typed || '') ? ['Hand Printed - Batik'] : ['Other Hand Printed'];
}
const pmHandWant = () => { const m = pmNow(); return !m ? [] : m.hand ? ['Yes'] : ['No']; };
/** Special Features our defaults want: hand block — Hand Block Printed, Handmade (the closest allowed value when the list has not them);
 *  any other method — only a value of the list that IS its words; not answered — none. → { want, near } */
function pmFeatWant() {
  const m = pmNow();
  if (!m) return { want: [], near: false };
  if (m.k === 'block') return { want: ['Hand Block Printed', 'Handmade'], near: true };
  const w = { screen: ['Screen Printed', 'Screen Print', 'Printed'], digital: ['Digital Printed', 'Digital Print', 'Printed'], emb: ['Embroidered', 'Embroidery'], woven: ['Woven', 'Jacquard'], tiedye: ['Tie Dye', 'Tie-Dye', 'Tie Dyed'] };
  return { want: (w[m.k] || (m.typed ? [m.title] : [])).concat(m.hand && m.k !== 'block' ? ['Handmade'] : []), near: false };
}
/** A value of a column's list that names the row's method (and nothing it may not say) — '' when none. */
function pmColPick(col, m) {
  if (!m || !col || !col.valid) return '';
  return col.valid.find(v => pmHits(v).some(h => PM_KINDS.includes(h.k) && pmAllowed(h, m)) && !pmBad(v, m).length) || '';
}
/** A row's cells (flat-file.js ffCells): a value naming another method (copied from the SKU, our default for another method) → the
 *  list's value for this row's method, else empty; Is Handmade / Printing method by the row's method. Typed values stay as typed. */
function pmCellsFix(row, tpl, out) {
  if (!tpl || !row) return out;
  const m = pmRowM(row);
  tpl.cols.forEach((col, j) => {
    const cc = typeof ffConcept === 'function' ? ffConcept(col.name) : {};
    if (cc.k && PM_COL_TEXT.test(cc.k)) return;
    if (typeof ffTypedHere === 'function' && ffTypedHere(row, col.name)) return;
    const bare = (typeof ffBare === 'function' ? ffBare(col.name) : col.name).toLowerCase(), base = bare.split(/[#.]/)[0], v = String(out[j] || '');
    if (/^compliance_is_handmade$/.test(base) && (!/[#.]/.test(bare) || /#1\.value$/.test(bare)) && !cc.other) {
      const want = !m ? '' : m.hand ? 'Yes' : 'No';
      out[j] = want && typeof ffPick === 'function' ? ffPick(col, [want]) : want && (!col.valid || col.valid.includes(want)) ? want : '';
      return;
    }
    if (/^compliance_printing_method$/.test(base) && !cc.other) { if (!(m && (m.kinds.has('block') || (m.k === 'other' && m.hand)))) out[j] = ''; return; }
    if (v && pmBad(v, m).length) out[j] = pmColPick(col, m);
  });
  return out;
}

/* ----- 8. THE WORDS CARD + THE MANAGER'S REPORT (read-only) ----- */
/** Step 2's Words card: this product's method, how our titles spell each method, the words it never says, the manager's switch, the report. */
function pmWordsHtml(fm) {
  if (!fm || !fm.pt) return '';
  const m = pmNow(), sp = pmSpell(fm.brand, fm.pt);
  const spell = PM_KINDS.filter(k => sp[k]).map(k => `<span class="cn-chip" title="${pmEsc(pmKindLabel(k))}">${sp[k].all.slice(0, 3).map(([w, n]) => `${pmEsc(w)} (${n})`).join(' · ')}</span>`).join(' ');
  const never = pmNever(m);
  const on = pmStyleOn(fm.brand, fm.pt);
  return `<div class="cw-sub" data-pm-words>How it is made — ${m ? `<b>${pmEsc(m.label)}</b>, written “${pmEsc(m.title || m.label)}”` : '<span class="cw-fill">not chosen yet</span> (Step 2)'} <small class="muted">built-in word lists, never learned</small></div>`
    + `<div class="cn-row"><small class="muted">Our ${pmEsc(fm.brand)} ${pmEsc(fm.cat || '')} titles write it:</small> ${spell || '<span class="muted">no method in our titles</span>'} <small class="muted">${sp.n ? `${sp.named} of ${sp.n} titles name a method` : ''}</small></div>`
    + `<div class="cn-row" data-pm-never><small class="muted">Never in this product's text:</small> ${never.slice(0, 24).map(w => `<span class="cn-chip">${pmEsc(w)}</span>`).join(' ')}</div>`
    + `<label class="cn-row" data-pm-style-row><input type="checkbox" data-pm-style${on ? ' checked' : ''}> Allow “${PM_STYLE}” as a style word in search terms for digital prints <small class="muted">(${pmEsc(fm.brand)} · ${pmEsc(fm.cat || fm.pt)}; off unless the manager says so)</small></label>`
    + `<details class="pm-report" data-pm-report><summary>Report for the manager — how our listings say they are made (read-only)</summary>${pmReportHtml(fm.brand)}</details>`;
}
/** How our listings of each brand + type say they are made: [{ brand, pt, n, by: { block: n, … }, none, two }] and the SKUs naming two. */
function pmReport(brands) {
  const B = brands || (typeof CW_BRANDS !== 'undefined' ? CW_BRANDS : [['Ridhi', 'SP'], ['Whimsical Corner', 'SP'], ['CPC', 'CPC']]);
  const rows = [], two = [];
  if (typeof LM === 'undefined' || !LM.list) return { rows, two };
  B.forEach(([brand, acct]) => {
    const list = LM.list[acct], by = new Map();
    if (!list || !list.forEach) return;
    list.forEach((raw, sku) => {
      const m = typeof lmGet === 'function' ? lmGet(sku, acct) : raw;
      if (!m || m.lvl === 'parent' || !m.pt || (typeof cpyHsOfBrand === 'function' && !cpyHsOfBrand(m, brand, acct))) return;
      const pt = String(m.pt).toUpperCase(), x = by.get(pt) || { brand, pt, n: 0, by: {}, none: 0, two: 0 };
      const ks = pmListingKind(m).kinds;
      x.n++;
      if (!ks.length) x.none++;
      ks.forEach(k => { x.by[k] = (x.by[k] || 0) + 1; });
      if (ks.length > 1) { x.two++; two.push({ brand, sku, pt, kinds: ks }); }
      by.set(pt, x);
    });
    [...by.values()].sort((a, z) => z.n - a.n).forEach(x => rows.push(x));
  });
  return { rows, two };
}
function pmReportHtml(brand) {
  const R = pmReport(), rows = R.rows.filter(x => !brand || x.brand === brand), two = R.two.filter(x => !brand || x.brand === brand);
  if (!rows.length) return '<div class="muted">No listings of ours in the cache yet.</div>';
  const th = ['Type', 'Listings'].concat(PM_KINDS.map(pmKindLabel), ['None named', 'Two methods']);
  return `<table class="tbl pm-rep" data-pm-rep><thead><tr>${th.map(h => `<th>${pmEsc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(x => `<tr><td>${pmEsc(x.pt)}</td><td class="num">${x.n}</td>${PM_KINDS.map(k => `<td class="num">${x.by[k] || ''}</td>`).join('')}<td class="num">${x.none || ''}</td><td class="num">${x.two || ''}</td></tr>`).join('')}</tbody></table>`
    + (two.length ? `<div class="cw-sub">SKUs whose text names two methods (${two.length})</div><div class="muted" data-pm-two style="font-size:12px">${two.slice(0, 80).map(x => `${pmEsc(x.sku)} <small>(${x.kinds.map(pmKindLabel).join(' + ')})</small>`).join(' · ')}${two.length > 80 ? ` … +${two.length - 80} more` : ''}</div>` : '');
}
/** The report as text (console: pmReportText()). */
function pmReportText() {
  const R = pmReport();
  return R.rows.map(x => `${x.brand} · ${x.pt}: ${x.n} listing${x.n === 1 ? '' : 's'} — ${PM_KINDS.filter(k => x.by[k]).map(k => `${pmKindLabel(k)} ${x.by[k]}`).concat(x.none ? [`none named ${x.none}`] : []).join(', ')}${x.two ? `, TWO methods ${x.two}` : ''}`).join('\n')
    + `\n\nSKUs naming two methods (${R.two.length}):\n` + R.two.map(x => `${x.brand} ${x.sku} (${x.pt}): ${x.kinds.map(pmKindLabel).join(' + ')}`).join('\n');
}

/* ----- clicks and typing ----- */
function pmSet(k) {
  const cl = pmCl();
  if (!cl.wb && typeof cwWb === 'function') cwWb();
  const wb = cl.wb || (cl.wb = {});
  wb.method = PM_LIST.some(x => x.k === k) ? k : '';
  if (typeof cwSync === 'function') cwSync();
  pmApplyAll();
  if (typeof FF !== 'undefined') { FF.memo.k = ''; if (FF.cmemo) FF.cmemo.clear(); FF.checked = null; if (typeof FF_MULTI_MEMO !== 'undefined') FF_MULTI_MEMO.clear(); }
  if (typeof CN_MEMO !== 'undefined') CN_MEMO.clear();
  const m = pmNow();
  cl.msg = m ? `How it is made: ${m.label} — every text follows it (Generate / Prepare again for the method's own sentences).` : 'How it is made: type it in the box.';
  if (typeof clDraftSoon === 'function') clDraftSoon();
  return m;
}
function pmClick(el) {
  const act = el.dataset.pm, cl = pmCl();
  if (act === 'set') { pmSet(el.dataset.pmK); if (typeof clDraw === 'function') clDraw(); return true; }
  if (act === 'change') { cl.pmNo = Object.assign({}, cl.pmNo, { [el.dataset.pmL || '']: 1 }); if (typeof clDraw === 'function') clDraw(); const n = typeof document !== 'undefined' && document.querySelector ? document.querySelector('[data-pm-chips]') : null; if (n && n.scrollIntoView) n.scrollIntoView({ block: 'center' }); return true; }
  return null;
}
function pmInput(el) {
  const cl = pmCl();
  if (el.dataset.pmIn === 'other') { const wb = cl.wb || (cl.wb = {}); wb.methodOther = el.value; if (typeof cwSync === 'function') cwSync(); if (typeof FF !== 'undefined') { FF.memo.k = ''; if (FF.cmemo) FF.cmemo.clear(); } if (typeof clDraftSoon === 'function') clDraftSoon(); }
  return null;
}
async function pmStyleSet(on) {
  const fm = typeof cpyFmtFor === 'function' ? cpyFmtFor({ pt: pmCl().pt }) : { brand: pmBrand(), pt: pmCl().pt };
  if (typeof cpyVocAllow === 'function') await cpyVocAllow(fm.brand, fm.pt, PM_STYLE, !on);
  if (typeof clDraw === 'function') clDraw();
  return on;
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('click', e => { const el = e.target && e.target.closest ? e.target.closest('[data-pm]') : null; if (el && !el.disabled) pmClick(el); });
  document.addEventListener('input', e => { if (e.target && e.target.dataset && e.target.dataset.pmIn !== undefined) pmInput(e.target); });
  document.addEventListener('change', e => { if (e.target && e.target.dataset && e.target.dataset.pmStyle !== undefined) pmStyleSet(!!e.target.checked); });
}
