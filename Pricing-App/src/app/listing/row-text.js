/* ================= LISTING · CREATE LISTING — EACH ROW'S OWN TEXT: ONLY WHAT WE SELL, CHECKED (11 Dec 2026, 2nd, Vansh's spec) =================
 * The writing is NOT changed (✨ Mix, Prepare from our rules, Follow the family, the Reference's format, the heading style, the prompts):
 * the chosen text is written once, and each row's version is that text with ITS colour, size and shape (flat-file.js ffContent, our rules,
 * no AI call per row). This file only adds, at the end of each row's version:
 *   • WHAT WE SELL (rxSold): the colour + size pairs of the rows, and (Existing listing) the family's children — per colour, its sizes.
 *   • rxGuard: a sentence LISTING sizes keeps its words, its sizes become the ones the row's colour comes in (the parent: every size we
 *     sell). A sentence naming another colour, or a size the row is not, is taken out and refilled from our own sentences (the same pool
 *     "rewritten to pass our own checks" uses — each turned to the row's colour and size first). The PARENT names no single colour or size:
 *     such a sentence (and the seating of one size) goes, and its place gets "Available in Green: 60x60, 60x90 and 60x120 Inch; Blue: …".
 *   • rxRowProblems: every row's own text through the checks step 2 runs on the chosen text (house style per field, the competitor-
 *     sentence guard, ticks / true facts, claims we never make, brand names, word rules, lengths) + a colour / size we do not sell — warnings
 *     of Check rows (col "Text"), a "Text ✓ / ⚠ N" mark per row.
 *   • ✨ Rewrite the failing sentences (rxFix): only on a click, its cost said first — one small question per row (the existing mix_rewrite
 *     task: the sentence, what to leave out, the row's facts); an answer that still fails is not used.
 * Nothing is sent to Amazon. Every name starts with rx / RX. */

let RX = { memo: { k: '', v: null }, ctx: { k: '', v: null }, chk: new Map(), busy: false, off: false, tries: new Map() };
const rxEsc = s => ffEsc(s);
const rxSents = t => (typeof fySentences === 'function' ? fySentences(String(t || '')) : [String(t || '')]).map(x => x.trim()).filter(Boolean);
const rxUsd = v => (v > 0 && v < 0.01 ? 'under $0.01' : typeof cnUsd === 'function' ? cnUsd(v) : '$' + (Math.round(v * 100) / 100).toFixed(2));
const rxJoin = l => (l.length <= 1 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);

/* ----- what we sell: colour → its sizes (the rows + the family's children) ----- */
function rxSold() {
  const rows = ffRows();
  const fam = typeof bkFamily === 'function' ? bkFamily() : new Map();
  const k = (FF.memo.k || '') + '|' + (typeof bkFamKey === 'function' ? bkFamKey() : '');
  if (RX.memo.k === k && RX.memo.v) return RX.memo.v;
  const by = new Map(), typed = new Map(bkSizesAll().map(z => [bkZKey(z), ffLine(z)]));
  // a size as typed at the top ("60x60"), else as the family's listing wrote it without "Inch" ("60x60 Inch" → "60x60")
  const zText = (zk, z) => typed.get(zk) || ffLine(String(z || '').replace(/\s*\binch(?:es)?\b\.?/i, ' '));
  // (14 Dec 2026) a size + its set's count: "Set of 2" and "Set of 4" are two sizes we sell; a count known on one side only is one size
  const add = (c, z, n, t) => {
    const ck = bkCKey(c);
    if (!by.has(ck)) by.set(ck, { colour: ffLine(c), sizes: new Map() });
    const zk = bkZKey(z, n), m = by.get(ck).sizes;
    if (zk && ![...m.keys()].some(k => bkZSame(k, zk))) m.set(zk, t || zText(zk, z));
  };
  rows.filter(r => !r.parent && !r.imp).forEach(r => add(r.colour, r.size, r.setN, r.zt && r.zt !== r.size ? ffItemText(r.zt) : ''));
  fam.forEach(m => add(m.colour, m.size, m.n));
  // in the order typed at the top (colours, then each colour's sizes); a family's own colour / size after them
  const cOrd = ffColours(ffS().colours).map(c => bkCKey(c.colour)), zOrd = bkSizesAll().map(z => bkZKey(z));
  const at = (l, k) => { const i = l.indexOf(k); return i < 0 ? 1e6 : i; };
  const atZ = k => { const i = zOrd.findIndex(x => bkZSame(x, k)); return i < 0 ? 1e6 : i; };
  const sorted = new Map([...by.entries()].sort((a, b) => at(cOrd, a[0]) - at(cOrd, b[0])));
  sorted.forEach(v => { v.sizes = new Map([...v.sizes.entries()].sort((a, b) => atZ(a[0]) - atZ(b[0]))); });
  by.clear(); sorted.forEach((v, k) => by.set(k, v));
  // (14 Dec 2026) one size sold in two sets (20x20 in a Set of 4 and a Set of 6): each says its set
  by.forEach(v => {
    const cores = new Map();
    v.sizes.forEach((t, zk) => cores.set(bkZCore(zk), (cores.get(bkZCore(zk)) || 0) + 1));
    v.sizes.forEach((t, zk) => { if (cores.get(bkZCore(zk)) > 1 && bkZCnt(zk) && !bkSetIn(t)) v.sizes.set(zk, `${t} (Set of ${bkZCnt(zk)})`); });
  });
  const all = new Map();
  [...by.values()].forEach(v => v.sizes.forEach((t, zk) => { if (![...all.keys()].some(k => bkZSame(k, zk))) all.set(zk, t); }));
  const v = { by, all, sig: JSON.stringify([...by.entries()].map(([c, x]) => [c, [...x.sizes.keys()]])) };
  RX.memo = { k, v };
  return v;
}
const rxKey = () => { try { return RX.off ? 'off' : rxSold().sig; } catch (e) { return ''; } };
// every colour name this listing knows: typed at the top, the family's, the copied SKU's
function rxColours() {
  const out = new Map();
  ffColours(ffS().colours).forEach(c => out.set(bkCKey(c.colour), c.colour));
  (typeof bkFamily === 'function' ? bkFamily() : new Map()).forEach(m => { if (m.colour) out.set(bkCKey(m.colour), m.colour); });
  if (CL.srcColour) out.set(bkCKey(CL.srcColour), ffLine(CL.srcColour));
  return [...out.values()].filter(Boolean);
}
const rxHasColour = (t, col) => { if (!col || typeof aiWordRe !== 'function') return false; return (/\s/.test(col.trim()) ? aiWordRe(col, 'i') : aiWordRe(col, '')).test(t); };
// the other colours a text names (its own colour's words taken out first: "Sage Green" never counts as "Green")
function rxOtherColours(t, own) {
  let s = String(t || '');
  if (own && typeof aiWordRe === 'function') s = s.replace(aiWordRe(own, 'gi'), (m, p) => p + ' ');
  return rxColours().filter(c => bkCKey(c) !== bkCKey(own || '') && !(own && typeof aiHasPhrase === 'function' && aiHasPhrase(own, c)) && rxHasColour(s, c));
}
// the sizes a text names (a tip — "a 6 to 12 inch drop" — is no size): [{ text, key, at, end }] in order
function rxSizesIn(t) {
  const s = String(t || ''), out = [];
  let from = 0;
  (typeof fySizesIn === 'function' ? fySizesIn(s) : []).forEach(z => {
    if (typeof aiSizeIsTip === 'function' && aiSizeIsTip(s, z)) return;
    const at = s.indexOf(z.text, from);
    if (at < 0) return;
    const n = (typeof fyNumsOf === 'function' ? fyNumsOf(z) : [z.a, z.b]).slice().sort((a, b) => a - b);
    out.push({ text: z.text, key: z.one ? `${n[0]}r` : n.join('x'), at, end: at + z.text.length });
    from = at + z.text.length;
  });
  return out.sort((a, b) => a.at - b.at);
}
// between two sizes of a list: a comma / and / or (after the first size's own "Inch" and shape word: "70 Inch Round and 90 Inch Round")
const RX_SEP = /^\s*(?:inch(?:es)?\b|in\.|["”″])?\s*(?:round|square|rectangle|rectangular|oblong|oval)?\s*(?:,|&|\/|\band\b|\bor\b)?\s*(?:,|&|\/|\band\b|\bor\b)?\s*$/i;
// the size LISTS of a sentence: runs of 2+ sizes with only separators between ("60x60, 60x90 & 60x120 Inch"); "40, 60 & 70 INCH" too
function rxLists(s) {
  const z = rxSizesIn(s), out = [];
  let run = [];
  z.forEach(x => {
    if (run.length && RX_SEP.test(s.slice(run[run.length - 1].end, x.at)) && s.slice(run[run.length - 1].end, x.at).trim()) run.push(x);
    else { if (run.length > 1) out.push(run); run = [x]; }
  });
  if (run.length > 1) out.push(run);
  const m = typeof CQ_NUM_LIST !== 'undefined' ? s.match(CQ_NUM_LIST) : null;
  if (m && !/\d\s*[x×X*]\s*\d/.test(m[0])) {
    const at = s.indexOf(m[0]), nums = m[0].match(/\d+(?:\.\d+)?/g);
    if (nums.length > 1 && !out.some(r => r[0].at <= at && r[r.length - 1].end >= at)) {
      const unit = (s.slice(at + m[0].length).match(/^\s*(?:inch(?:es)?|in\b|["”″])/i) || [''])[0];
      out.push(nums.map(n => ({ text: n, key: `${n}r`, at, end: at + m[0].length + unit.length, nums: true })));
    }
  }
  return out;
}
// sizes as a list in the way the text wrote it (an uppercase heading stays uppercase; "Inch" once at the end, or after each)
function rxListText(sizes, like) {
  const round = sizes.some(z => ffRoundSize(z));
  const unit = (String(like || '').match(/(\s*(?:inch(?:es)?|in\.?|["”″]))\s*$/i) || [])[1] || '';
  const each = (String(like || '').match(/inch|["”″]/gi) || []).length > 1;
  let t = round || each ? rxJoin(sizes.map(ffSizeText)) : rxJoin(sizes.map(z => (typeof ffSizeShort === 'function' ? ffSizeShort(z) : z))) + (unit || (ffTextile() && sizes.every(z => ffNums(z).length) ? ' Inch' : ''));
  if (like && /[A-Z]/.test(like) && like === like.toUpperCase()) t = t.toUpperCase();
  return t;
}
/** "Available in Green: 60x60, 60x90 and 60x120 Inch; Blue: 60x90 Inch and 70 Inch Round." — only colours that really come in those sizes. */
function rxAvailLine() {
  const S = rxSold(), cols = [...S.by.values()].filter(v => v.sizes.size);
  if (!cols.length) return '';
  if (cols.length === 1 || cols.every(v => [...v.sizes.keys()].join() === [...cols[0].sizes.keys()].join())) {
    const c = cols.map(v => v.colour).filter(Boolean);
    return `Available in ${rxListText([...cols[0].sizes.values()])}${c.length > 1 ? ` (${rxJoin(c)})` : ''}.`;
  }
  return `Available in ${cols.map(v => `${v.colour ? v.colour + ': ' : ''}${rxListText([...v.sizes.values()])}`).join('; ')}.`;
}

/* ----- one sentence: what it names that this row does not sell ----- */
/** → [reason] ('' list = fine). row: a child (its colour, its size) or the parent (no single colour or size). */
function rxSentLeaks(s, row) {
  const out = [];
  if (row.parent) {
    const av = rxAvailLine();
    if (av && ffLine(s) && av.includes(ffLine(s))) return out;      // our own "Available in Green: … ; Blue: …" line (or a piece of it)
    rxColours().forEach(c => { if (rxHasColour(s, c)) out.push(`names ${c} (one row's colour)`); });
    const lists = rxLists(s), inList = x => lists.some(l => l.some(y => y.at === x.at));
    rxSizesIn(s).forEach(z => { if (!inList(z)) out.push(`names ${z.text} (one row's size)`); });
    if (/\bseats?\s+\d+\s*(?:–|-|to)\s*\d+/i.test(s)) out.push("the seating of one row's size");
    return out;
  }
  rxOtherColours(s, row.colour).forEach(c => out.push(`names ${c} (not this row's colour)`));
  const own = bkZKey(row.size), sold = (rxSold().by.get(bkCKey(row.colour)) || { sizes: new Map() }).sizes;
  const lists = rxLists(s), inList = x => lists.some(l => l.some(y => y.at === x.at));
  rxSizesIn(s).forEach(z => {
    if (z.key === own || inList(z)) return;
    out.push([...sold.keys()].some(k => bkZCore(k) === z.key) ? `names ${z.text} (another row's size)` : `names ${z.text} (a size we do not sell in ${row.colour || 'this colour'})`);
  });
  return [...new Set(out)];
}
// a sentence's size lists → the sizes allowed (the row's colour's / every size we sell)
function rxFixLists(s, allowed) {
  const lists = rxLists(s);
  // (14 Dec 2026) a list names measurements: each size once, without its set ("20x20 (Set of 4)" and "20x20 (Set of 6)" → 20x20)
  allowed = [...new Map(allowed.map(z => [bkZCore(bkZKey(z)), typeof bkSetIn === 'function' && bkSetIn(z) ? bkSetOff(z) : z])).entries()].filter(([k, z]) => k && z).map(([, z]) => z);
  if (!lists.length || !allowed.length) return s;
  const want = allowed.map(z => bkZKey(z));
  let out = s;
  lists.slice().reverse().forEach(l => {
    const keys = l.map(x => x.key);
    if (keys.length === want.length && keys.every(k => want.includes(k))) return;
    const at = l[0].at, end = l[l.length - 1].end, like = s.slice(at, end);
    out = out.slice(0, at) + rxListText(allowed, like) + out.slice(end);
  });
  return out;
}

/* ----- our own sentences for a refill, written for the first colour / size → this row's ----- */
function rxCtx() {
  const k = JSON.stringify([CL.mode, CL.pt, CL.title, CL.colour, CL.size, CL.brand, typeof cnS === 'function' ? cnS().basics : 0]);
  if (RX.ctx.k === k) return RX.ctx.v;
  let v = null;
  try {
    if (CL.mode === 'new') v = typeof cpyCtxNew === 'function' && typeof cnFacts === 'function' ? cpyCtxNew(cnFacts()) : null;
    else v = typeof cpyCtxClone === 'function' ? cpyCtxClone(typeof clCtx === 'function' ? clCtx() : null, typeof clF === 'function' ? clF() : null) : null;
  } catch (e) { v = null; }
  RX.ctx = { k, v };
  return v;
}
function rxPool(row, swap) {
  const ctx = rxCtx();
  if (!ctx || typeof cpySentencePool !== 'function') return [];
  let pool = [];
  try { pool = cpySentencePool(ctx).concat(typeof cqFactSentences === 'function' ? cqFactSentences(ctx.f) : []); } catch (e) { pool = []; }
  return [...new Set(pool.map(p => ffLine(swap ? swap(p) : p)))].filter(p => p && !rxSentLeaks(p, row).length && !rxLists(p).length);
}

/* ----- THE GUARD: a row's version (ffContent's base) → only what this row sells ----- */
/** base: { title, bullets, desc, kw, hl, fixed }; swap: the row's own swap (text written for the first colour / size → this row's). */
function rxGuard(base, row, swap) {
  if (RX.off || !base || row.imp) return base;
  let S;
  try { S = rxSold(); } catch (e) { return base; }
  if (!S.all.size) return base;
  const allowed = row.parent ? [...S.all.values()] : [...((S.by.get(bkCKey(row.colour)) || { sizes: new Map() }).sizes.values())];
  const fixed = [], said = new Set();
  let pool = null;
  const poolOf = () => { if (!pool) pool = rxPool(row, swap); return pool; };
  const avail = row.parent ? rxAvailLine() : '';
  let availUsed = false;                                          // once in the bullets, once in the description
  // one text (a bullet's body, a paragraph): lists fixed, leaking sentences out → [sentences], and whether one went
  const clean = (text, where) => {
    let went = false;
    const kept = [];
    rxSents(text).forEach(s0 => {
      const s1 = rxFixLists(s0, allowed);
      if (s1 !== s0) fixed.push(`${where}: sizes listed → ${row.parent ? 'every size we sell' : `${row.colour || 'this row'}'s sizes`}`);
      const why = rxSentLeaks(s1, row);
      if (why.length) { went = true; fixed.push(`${where}: "${s1.slice(0, 48)}…" taken out — ${why[0]}`); if (row.parent && avail && !availUsed) { kept.push(avail); availUsed = true; } return; }
      kept.push(s1);
    });
    return { kept, went };
  };
  const fill = (sents, min, max, lead) => {
    let out = sents.join(' ');
    if (row.parent) return out;
    for (const p of poolOf()) {
      if (lead + out.length >= min) break;
      if (said.has(p) || out.includes(p) || lead + out.length + 1 + p.length > max) continue;
      out = out ? `${out} ${p}` : p; said.add(p);
    }
    return out;
  };
  const bullets = (base.bullets || []).map((b, i) => {
    const h = typeof fyHead === 'function' ? fyHead(b) : null, body = h ? h.body : b;
    const r = clean(body, `bullet ${i + 1}`);
    if (!r.went && r.kept.join(' ') === ffLine(body)) return b;
    const lead = h ? h.raw.length + 1 : 0;
    const out = r.went ? fill(r.kept, 300, 450, lead) : r.kept.join(' ');
    if (!out) return b;                                           // nothing true left: kept as it was (Check rows says why)
    return h ? `${h.raw} ${out}` : out;
  });
  bullets.forEach(b => rxSents(b).forEach(s => said.add(s)));
  let desc = base.desc;
  availUsed = false;
  if (desc) {
    const br = /<br\s*\/?>/i.test(desc), sep = br ? '<br><br>' : '\n\n';
    let went = false;
    const paras = String(desc).split(/\n\s*\n|(?:<br\s*\/?>\s*){2,}/i).map(p => { const r = clean(p, 'the description'); if (r.went) went = true; return r.kept.join(' '); }).filter(Boolean);
    let d = paras.join(sep);
    if (went && d.length < 800) { const more = fill([], 800 - d.length, 1500 - d.length, 0); if (more) d = `${d}${sep}${more}`; }
    if (d && d !== desc) desc = d;
  }
  let hl = base.hl;
  if (hl) {
    const parts = String(hl).split(/\s*,\s*/), keep = parts.filter(p => !rxSentLeaks(p, row).length);
    if (keep.length !== parts.length) { hl = keep.join(', '); fixed.push(`Item Highlights: ${parts.length - keep.length} part${parts.length - keep.length === 1 ? '' : 's'} naming another colour or size taken out`); }
  }
  // the swap's own notes ("bullet 1 still names another size: 60x120"): only what the text still says that this row does not sell
  let left = base.left;
  if (left && left.length) {
    const out = [bullets.map(b => (typeof fyHead === 'function' && fyHead(b) ? fyHead(b).body : b)).join(' '), String(desc || '').replace(/<br\s*\/?>/gi, ' '), hl || ''].join(' ');
    const leaks = new Set(rxSents(out).flatMap(x => rxSentLeaks(x, row)).map(m => (m.match(/^names (.+?) \(/) || [])[1]).filter(Boolean).flatMap(w => [w.toLowerCase(), bkZKey(w)]));
    const keep = left.filter(m => {
      const z = (m.match(/still names another size: (.+)$/) || [])[1];
      if (z) return leaks.has(bkZKey(z)) || leaks.has(z.toLowerCase());
      const c = (m.match(/still names the old colour (.+)$/) || [])[1];
      if (c) return rxHasColour(out, c);
      return true;
    });
    if (keep.length !== left.length) { left = keep; if (!fixed.length) return Object.assign({}, base, { left }); }
  }
  if (!fixed.length) return base;
  return Object.assign({}, base, { bullets, desc, hl, left, fixed: [...new Set((base.fixed || []).concat(fixed))] });
}

/* ----- THE CHECKS of one row's own text (Check rows, col "Text") ----- */
/** → [{ where, msg, s (the sentence, when one sentence is the problem), drop: [words to leave out] }] */
function rxRowProblems(row, c) {
  if (RX.off || !c || row.imp) return [];
  const k = JSON.stringify([row.key, row.colour, row.size, c.title, c.bullets, c.desc, c.kw, c.hl, rxKey(), CL.mode, CL.brand]);
  if (RX.chk.has(k)) return RX.chk.get(k);
  const out = [], seen = new Set();
  const add = (where, msg, s, drop) => { const key = where + '|' + msg; if (seen.has(key)) return; seen.add(key); out.push({ where, msg, s: s || '', drop: drop || [] }); };
  const ctx = rxCtx(), f = ctx && ctx.f;
  const comps = typeof cnS === 'function' && CL.mode === 'new' ? cnS().comps || [] : [];
  const V = ctx && (ctx.voc || (typeof cpyVocFor === 'function' ? (() => { try { return cpyVocFor(String((f && f.pt) || CL.pt || '').toUpperCase(), ctx.comps && ctx.comps.length ? { comps: ctx.comps, W: ctx.W } : undefined); } catch (e) { return null; } })() : null));
  const F = f && typeof cpyFeatFacts === 'function' ? cpyFeatFacts(f) : null;
  const sentChecks = (where, s) => {
    rxSentLeaks(s, row).forEach(m => add(where, m, s, (m.match(/^names (.+?) \(/) || [])[1] ? [(m.match(/^names (.+?) \(/) || [])[1]] : []));
    if (row.parent) return;
    if (comps.length && CL.mode !== 'new' && typeof cnCopied === 'function') { try { cnCopied(s, comps).forEach(x => add(where, `close to a competitor's sentence${x.asin ? ` (${x.asin})` : ''}`, s)); } catch (e) { /* the rest */ } }
    if (f && typeof cpyNotTicked === 'function') { try { cpyNotTicked(s, f).forEach(w => add(where, `"${w}" is not ticked as true for our product`, s, [w])); } catch (e) { /* the rest */ } }
    if (F && typeof cpyFeatClaims === 'function') { try { cpyFeatClaims(s, F).forEach(w => add(where, `${w} is not a fact of this product`, s, [w])); } catch (e) { /* the rest */ } }
    if (typeof cpyBannedIn === 'function') { const b = cpyBannedIn(s); if (b) add(where, `says "${b}" — a claim we never make`, s, [b]); }
    if (comps.length && CL.mode !== 'new' && typeof cnScrub === 'function') { try { cnScrub(s).removed.forEach(b => add(where, `names ${b.w} (${b.why || 'another brand'})`, s, [b.w])); } catch (e) { /* the rest */ } }
    if (V && typeof cpyVocHits === 'function') { try { cpyVocHits(s, V).forEach(x => add(where, `"${x.said}" is ${x.shape ? 'a shape word' : (x.of || 'another product') + "'s word"} (word rules)`, s, [x.said])); } catch (e) { /* the rest */ } }
  };
  if (!row.parent) rxSentLeaks(c.title, row).forEach(m => add('the title', m));
  (c.bullets || []).forEach((b, i) => { const h = typeof fyHead === 'function' ? fyHead(b) : null; rxSents(h ? h.body : b).forEach(s => sentChecks(`bullet ${i + 1}`, s)); });
  rxSents(String(c.desc || '').replace(/<br\s*\/?>/gi, ' ')).forEach(s => sentChecks('the description', s));
  String(c.hl || '').split(/\s*,\s*/).filter(Boolean).forEach(p => rxSentLeaks(p, row).forEach(m => add('Item Highlights', m)));
  if (!row.parent) {
    // the house style of each field: the SAME judge the chosen text met in step 2 — New listing: cnJudge (house style, competitor
    // sentences, brand names, facts never typed); Existing: aiCheck on the whole set (as clChecks) and the writing's Item Highlights check
    const hs = (where, fails) => (fails || []).forEach(m => add(where, `house style: ${m}`));
    if (CL.mode === 'new' && typeof cnJudge === 'function') {
      try {
        (c.bullets || []).forEach((b, i) => hs(`bullet ${i + 1}`, cnJudge('bullet', b).fails));
        if (ffLine(c.desc)) hs('the description', cnJudge('desc', c.desc).fails);
        if (ffLine(c.kw)) hs('the search terms', cnJudge('kw', c.kw).fails);
        if (ffLine(c.hl)) hs('Item Highlights', cnJudge('hl', c.hl).fails);
      } catch (e) { /* the rest */ }
    } else if (typeof aiCheck === 'function') {
      let cx = null;
      try { cx = typeof clCtx === 'function' ? clCtx() : null; if (cx) cx = Object.assign({}, cx, { now: Object.assign({}, cx.now, { title: '' }) }); } catch (e) { cx = null; }
      const run = (where, field, v, o) => { try { if (ffLine(Array.isArray(v) ? v.join(' ') : v)) hs(where, aiCheck(cx, field, v, o).fails.filter(m => !/bullets? — \d+ are asked for|bullet\(s\) — Listing Rules want \d+|already in the title/.test(m))); } catch (e) { /* the rest */ } };
      if (cx) { run('the bullets', 'bullets', c.bullets || []); run('the description', 'desc', c.desc); run('the search terms', 'kw', c.kw, { ai: true }); }
      if (ffLine(c.hl) && typeof cpyCheck === 'function' && typeof clCpyCtx === 'function') { try { const hx = clCpyCtx(); if (hx) hs('Item Highlights', cpyCheck('hl', c.hl, hx)); } catch (e) { /* the rest */ } }
    }
    // our lengths: every child's own (12 Dec 2026 — each child passes them all; its lengths are fitted first, text-model.js tmFitRow)
    if (typeof cqQuality === 'function') {
      try {
        const g = x => cqQuality({ title: x.title, bullets: x.bullets, hl: x.hl, desc: x.desc, kw: x.kw }).miss;
        g(c).filter(m => !/^search terms/.test(m)).forEach(m => add('lengths', m));   // search terms: Check rows' own byte rule (lrKwBytes)
      } catch (e) { /* the rest */ }
    }
  }
  RX.chk.set(k, out);
  if (RX.chk.size > 3000) RX.chk.delete(RX.chk.keys().next().value);
  return out;
}
const rxFixable = p => !!p.s;
/** The family check (family-format.js fyRowCheck) says the same thing ("bullet 7 names Green (another child's colour)"): one line per
 *  problem — the "Text" one, which ✨ can fix. */
function rxCovers(r, msg) {
  const m = String(msg || '').toLowerCase();
  try { return rxRowProblems(r, ffContent(r)).some(p => { const w = (p.msg.match(/^names (.+?) \(/) || [])[1]; return w && m.includes(p.where.toLowerCase()) && m.includes('names ' + w.toLowerCase()); }); } catch (e) { return false; }
}
// the row's mark in the table (after Check rows): "Text ✓" / "Text ⚠ 2"
function rxTagHtml(r) {
  if (r.parent || r.imp || !(FF.checked && typeof ffCheckFresh === 'function' && ffCheckFresh())) return '';
  const n = FF.checked.warns.filter(w => w.key === r.key && w.col === 'Text').length;
  return n ? ` <small class="rx-tag ff-warn" data-rx-tag title="Its own text: ${n} thing${n === 1 ? '' : 's'} to look at (Check rows list)">Text ⚠ ${n}</small>` : ' <small class="rx-tag ff-ok" data-rx-tag title="Its own text passes every check">Text ✓</small>';
}

/* ----- ✨ Rewrite the failing sentences: only on a click, its cost first ----- */
function rxFailing() {
  const out = [];
  ffRows().filter(r => !r.parent && !r.imp).forEach(r => {
    const c = ffContent(r), ps = rxRowProblems(r, c).filter(rxFixable);
    const sents = [...new Map(ps.map(p => [p.s, p])).values()];
    if (sents.length) out.push({ r, c, sents: sents.slice(0, 12) });
  });
  return out;
}
/** Can it run, and about how much? { ok, why, est, rows, n } */
function rxFixState() {
  const f = rxFailing(), n = f.reduce((a, x) => a + x.sents.length, 0);
  const base = { rows: f.length, n };
  if (!n) return Object.assign(base, { ok: false, why: 'nothing to rewrite' });
  if (!(typeof aiOn === 'function' && aiOn())) return Object.assign(base, { ok: false, why: 'the AI is not set up' });
  if (!(typeof aiHas === 'function' && aiHas('mix_rewrite'))) return Object.assign(base, { ok: false, why: 'AI comes after the backend update' });
  const P = (typeof AI !== 'undefined' && AI.price) || {}, fast = Array.isArray(P.fast) ? P.fast : (typeof CN_PRICE_DEF !== 'undefined' ? CN_PRICE_DEF.fast : [1, 5]);
  const sys = typeof CN_SYS_CHARS !== 'undefined' ? CN_SYS_CHARS : 27000;
  const est = f.reduce((a, x) => a + ((sys / 2 + 1500 + x.sents.length * 450) / 3.5 * fast[0] + x.sents.length * 110 * fast[1]) / 1e6, 0);
  return Object.assign(base, { ok: true, est });
}
function rxFixBtnHtml() {
  const st = rxFixState();
  if (!st.n) return '';
  const usd = rxUsd;
  return `<div class="rx-fix" data-rx-fix><button type="button" class="${st.ok ? 'sp-main' : 'ghost im-b'} ai-btn" data-rx="fix" style="width:auto;padding:4px 14px"${st.ok && !RX.busy ? '' : ' disabled'}${st.ok ? '' : ` title="${rxEsc(st.why)}"`}>${RX.busy ? '✨ Rewriting…' : `✨ Rewrite the failing sentences`}</button> `
    + `<small class="muted" data-rx-cost>${st.n} sentence${st.n === 1 ? '' : 's'} in ${st.rows} row${st.rows === 1 ? '' : 's'} — ${st.ok ? `${st.est < 0.01 ? usd(st.est) : 'about ' + usd(st.est)}, one small question per row; only when you click` : rxEsc(st.why)}</small></div>`;
}
/** One small question per failing row (mix_rewrite: the sentence, the words to leave out, the row's facts); an answer that still fails a
 *  check is not used. The rewritten field goes into the row's own text (as a row edited by hand). → { n (sentences rewritten), cost } */
async function rxFix() {
  const st = rxFixState();
  if (!st.ok || RX.busy) return { n: 0, cost: 0 };
  RX.busy = true;
  let n = 0, cost = 0;
  try {
    for (const x of rxFailing()) {
      const r = x.r, b = typeof cnS === 'function' ? cnS().basics : {};
      const items = x.sents.map((p, k) => ({ id: String(k), text: p.s.slice(0, 400), theirs: '', field: /^bullet/.test(p.where) ? 'bullet' : /description/.test(p.where) ? 'desc' : 'hl', drop: [...new Set(x.sents.filter(q => q.s === p.s).flatMap(q => q.drop))].slice(0, 6) }));
      const T = typeof cnTruthNow === 'function' ? cnTruthNow() : { yes: [], no: [] };
      const d = { items, ours: { product: ffLine((CL.wb && CL.wb.product) || b.product || ''), colour: r.colour, size: r.size, material: ffLine((CL.wb && CL.wb.material) || b.material || ''), brand: CL.brandName || '', features: (T.yes || []).slice(0, 20) },
        avoid: (T.no || []).concat(rxColours().filter(c => bkCKey(c) !== bkCKey(r.colour))).slice(0, 30) };
      // asked again after an answer that failed a check: a new question (the AI's answers are remembered per question)
      const tk = r.key + '\u0001' + items.map(i => i.text).join('\u0001'), tries = RX.tries.get(tk) || 0;
      if (tries) d.again = tries;
      RX.tries.set(tk, tries + 1);
      let res = null;
      try { res = await aiAsk('mix_rewrite', CL.brand, '', { d }); } catch (e) { res = null; }
      if (res && res.costUsd) cost += Number(res.costUsd) || 0;
      if (!(res && res.ok && res.result && Array.isArray(res.result.items))) continue;
      const s = ffS(), o = s.over[r.key] || (s.over[r.key] = {});
      let bl = (x.c.bullets || []).slice(), desc = x.c.desc || '', hl = x.c.hl || '';
      res.result.items.forEach(it => {
        const p = x.sents[Number(it && it.id)], nt0 = ffLine(it && it.text);
        if (!p || !nt0) return;
        const nt = /[.!?]$/.test(nt0) ? nt0 : nt0 + '.';
        // the answer judged by the same checks: still failing → not used
        const probe = rxRowProblems(r, { title: '', bullets: [nt], desc: '', kw: '', hl: '' }).filter(q => q.s && q.s === nt && q.where !== 'lengths');
        if (probe.length) return;
        const was = JSON.stringify([bl, desc, hl]);
        bl = bl.map(t => t.split(p.s).join(nt)); desc = desc.split(p.s).join(nt); hl = hl.split(p.s).join(nt);
        if (JSON.stringify([bl, desc, hl]) !== was) n++;
      });
      if (JSON.stringify(bl) !== JSON.stringify(x.c.bullets || [])) o.bullets = bl;
      if (desc !== (x.c.desc || '')) o.desc = desc;
      if (hl !== (x.c.hl || '')) o.hl = hl;
    }
  } finally { RX.busy = false; }
  RX.chk.clear(); FF.memo.k = '';
  FF.msg = n ? `✨ ${n} sentence${n === 1 ? '' : 's'} rewritten in the rows' own text (${rxUsd(cost)}) — checked again below.` : `✨ Nothing could be used — the answers still failed a check (${rxUsd(cost)}). Edit those sentences in the row, or click ✨ again.`;
  if (typeof ffDraftSoon === 'function') ffDraftSoon();
  if (typeof ffCheck === 'function') ffCheck();
  if (typeof ffRedraw === 'function') ffRedraw();
  return { n, cost };
}
// step 2, under Prepare / ✨ Mix: what the rows cost
function rxCostNote() {
  let n = 0;
  try { n = ffRows().filter(r => !r.parent && !r.imp).length; } catch (e) { n = 0; }
  if (n < 2) return '';
  return `<div class="cw-help muted" data-rx-costnote>The text is written once; each of the ${n} rows gets its own colour and size from it by our rules — no extra AI cost per row.</div>`;
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('click', e => { const el = e.target && e.target.closest ? e.target.closest('[data-rx="fix"]') : null; if (el && !el.disabled && !RX.busy) { const p = rxFix(); if (typeof ffRedraw === 'function') ffRedraw(); return p; } return null; });
}
