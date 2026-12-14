/* ============================================================================================
 * THE SIZE IN A NEW SKU, WRITTEN EXACTLY LIKE THE COPY-FROM SKU WRITES ITS OWN (14 Dec 2026) — Create Listing, every category, every
 * child, both brands, Existing AND New listing (the Reference ASIN's SKU is the Copy-from SKU there).
 * The end of the Copy-from SKU shows how it writes its own size: RTCR296-60 is 60 Round → "60", so 90 Round → RTCR296-90 and 45 Round →
 * RTCR296-45 (never our Round sizes code 6R); CPCRU-078-60120 is 60x120 → 60120 (smaller first), a model writing 12060 → bigger first;
 * 60X120 keeps its "X"; 16.91 OZ → 1691OZ; Set of 2 → S2; 90 Round → 90R … Each way of writing it is a STYLE (skzCands): which numbers,
 * their order, the separator, a decimal's dot, letters before / after, a set's count — or the Round sizes code, only when the SKU itself
 * holds it (RTC305-6R).
 * Where a new size's style comes from (skzOf), in this order:
 *   1. the Copy-from SKU (a square follows its rectangles: 60x90 → 6090 gives 60x60 → 6060);
 *   2. its family's children, for a size the model does not show (RTC-148-6090's sibling RTC-148-6R: 90 Round → 6R) — a New listing:
 *      the Reference ASIN's siblings in our listing cache;
 *   3. the answer given before for this brand + product type + kind of size (history/skusize, shared; the test site: this browser only);
 *   4. asked ONCE in step 3: "How should 90 Round be written in the SKU?" (90 / 90R / 6R …, Other) — those rows wait, no SKU, in red.
 *   No Copy-from SKU with a size in it: rectangles, squares and one number with a unit follow our rule as before (flat-file.js
 *   ffSizeCode / ffOneCode); round sizes, sets and word sizes → 3, else 4. The Round sizes code table is never used by itself.
 * Every name starts with skz / SKZ.
 * ============================================================================================ */
const SKZ = { memo: new Map(), ev: { k: null, v: null }, saved: null, read: false, ver: 0, ours: new Map() };
const SKZ_LOCAL = 'sellora.ff.sizeway';
const SKZ_DOC = 'skusize';
const SKZ_DECS = ['drop', 'whole', 'round', 'keep'];
const SKZ_UNIT = { oz: 'OZ', ounce: 'OZ', ounces: 'OZ', in: 'IN', inch: 'IN', inches: 'IN', cm: 'CM', mm: 'MM', ml: 'ML', lb: 'LB', lbs: 'LB', ft: 'FT', feet: 'FT', kg: 'KG', g: 'G', l: 'L' };
const SKZ_KIND_WORD = { round: 'round size', one: 'one-number size', sq: 'square size', two: 'two-number size', set: 'set size', word: 'size word' };
const skzVer = () => SKZ.ver;
const skzPt = pt => String(pt == null ? (typeof ffPt === 'function' ? ffPt() : (typeof CL !== 'undefined' && CL && CL.pt) || '') : pt).toUpperCase();
// the brand the answers are kept for (Ridhi / Whimsical Corner / CPC), and the account whose SKUs are ours to compare
const skzBrand = () => (typeof cpfBrand === 'function' ? cpfBrand() : (typeof CL !== 'undefined' && CL && (CL.brandName || CL.brand)) || '');
const skzAcct = () => (typeof CL !== 'undefined' && CL && CL.brand === 'CPC' ? 'CPC' : 'SP');
const skzZKey = z => ffLine(z).toLowerCase().replace(/\s+/g, ' ');
// a size as people say it: "60 Inch Round" → "60 Round"
const skzShort = z => { const t = ffLine(z), m = t.match(/^(\d+(?:\.\d+)?)\s*(?:inch(?:es)?|in\.?|"|”)?\s*round$/i); return m ? `${m[1]} Round` : t.replace(/\s*(?:inch(?:es)?|in\.?)(?=\s|$)/i, ''); };
/** A set's count: "Set of 2", "(Pack of 4)", "6 Pack", "2 Pcs" → the number, 0 none. */
function skzCount(z) {
  const t = String(z || '');
  const m = t.match(/\b(?:set|pack)\s+of\s+(\d+)\b/i) || t.match(/\b(\d+)\s*-?\s*(?:pack|pk|pcs?|pieces?|count|ct)\b/i);
  return m ? Number(m[1]) : 0;
}
/** The size's numbers, a set's count left out. */
const skzNums = z => ffNums(String(z || '').replace(/\((?:pack|set)[^)]*\)|\b(?:pack|set)\s+of\s+\d+|\b\d+\s*-?\s*(?:pack|pk|pcs?|pieces?|count|ct)\b/gi, ' '));
/** The kind of a size: round (90 Round; a lone 60 on a tablecloth), one (16.91 OZ, an 18 Inch stocking), sq (60x60), two (60x120, 14x72,
 *  16x18x6), set (Set of 2), word (Queen) — '' none. */
function skzKind(z, pt) {
  const t = ffLine(z);
  if (!t) return '';
  const n = skzNums(t), P = skzPt(pt);
  if (!n.length) return skzCount(t) ? 'set' : /[a-z]/i.test(t) ? 'word' : '';
  const said = /\b(?:round|circle|circular|dia(?:meter)?)\b|Ø/i.test(t);
  const rest = t.replace(/\((?:pack|set)[^)]*\)|\b(?:pack|set)\s+of\s+\d+/gi, ' ').replace(/\b(?:inch(?:es)?|in)\b/ig, '');
  const bare = n.length === 1 && !/[a-z]{2,}/i.test(rest);
  if ((n.length === 1 || (n.length === 2 && n[0] === n[1])) && (said || (bare && (!P || FF_ROUND_PT.test(P))))) return 'round';
  if (n.length === 1) return 'one';
  return n.length === 2 && n[0] === n[1] ? 'sq' : 'two';
}
/** A size with its set's count when the title names one and the size does not: "20x20" + "… Napkins 20x20 Inch Set of 4" → "20x20 (Set of 4)". */
function skzWithCount(z, title) {
  const t = ffLine(z);
  if (!t || skzCount(t)) return t;
  const m = String(title || '').match(/\b(?:set|pack)\s+of\s+(\d+)\b/i);
  return m && Number(m[1]) > 1 ? `${t} (Set of ${m[1]})` : t;
}
/** A row's size as its SKU sees it: + its set's count (step 2 reads "18x18 Set of 6" as 18x18 + a set of 6; else the listing's Set / Pack of
 *  N) — written in the SKU only when the Copy-from SKU writes its own count (2020S4). No size: the count alone, only after a model that is
 *  a set (Set of 2 → S2). */
function skzRowSize(z, own) {
  const t = ffLine(z), s = typeof ffS === 'function' ? ffS() : {};
  // (14 Dec 2026) the row's own count first (ffRows: "Set of 2" and "Set of 4" are two rows)
  const n = Number(own) > 1 ? Number(own) : Number((s.setBySize || {})[t.toLowerCase()]) || (typeof cqSetN === 'function' ? Number(cqSetN()) || 0 : 0);
  if (n < 2 || skzCount(t)) return t;
  if (t) return `${t} (Set of ${n})`;
  const E = skzEv();
  return E.model && E.model.kind === 'set' ? `Set of ${n}` : '';
}
// a squares' style can be a rectangles' and the other way round; any other kind only its own
const skzFits = (a, b) => a === b || (/^(sq|two)$/.test(a) && /^(sq|two)$/.test(b));
const skzUnit = z => { const m = String(z || '').match(/\d\s*(oz|ounces?|inch(?:es)?|in|cm|mm|ml|lbs?|ft|feet|kg|g|l)\b/i); return m ? SKZ_UNIT[m[1].toLowerCase()] || '' : ''; };
const skzDec = (v, dec) => (Number.isInteger(v) ? String(v) : dec === 'whole' ? String(Math.floor(v)) : dec === 'round' ? String(Math.round(v)) : dec === 'keep' ? String(v) : String(v).replace(/\.0+$/, '').replace('.', ''));
const skzWordCode = (z, w) => { const p = ffLine(z).toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean); return w === 'first' ? p.map(x => x[0]).join('') : p.join(''); };
const skzKeyOf = st => JSON.stringify(st || null);
// a style made of numbers: { t: 'N', pre, suf, sel (two | all), ord (asc | desc), sep ('' | X | -), dec, one (a square as one number), cnt }
const skzN = x => Object.assign({ t: 'N', pre: '', suf: '', sel: 'two', ord: 'asc', sep: '', dec: 'drop', one: false, cnt: null }, x || {});
/** A size's code in a SKU, written in a style ('' when the style cannot write this size). Styles: N (numbers), T (our Round sizes code),
 *  C (a set's count: pre + 2 + suf), W (a size word: full / first letters), L (the person's own code for one size). */
function skzCode(st, z, pt) {
  const t = ffLine(z);
  if (!st || !t) return '';
  const kind = skzKind(t, pt), n = skzNums(t), c = skzCount(t);
  if (st.t === 'L') return String((st.map || {})[skzZKey(t)] || '');
  if (st.t === 'W') return kind === 'word' ? skzWordCode(t, st.w) : '';
  if (st.t === 'C') return kind === 'set' ? `${st.pre || ''}${c}${st.suf || ''}` : '';
  if (st.t === 'T') return kind === 'round' && typeof ffRoundCode === 'function' ? ffRoundCode(n[0]) : '';
  if (st.t !== 'N' || !n.length || kind === 'set' || kind === 'word') return '';
  let v;
  if (kind === 'round' || kind === 'one') v = [n[0]];
  else if (st.one) { if (kind !== 'sq') return ''; v = [n[0]]; } else {
    v = st.sel === 'two' && n.length > 2 ? n.slice().sort((a, b) => b - a).slice(0, 2) : n.slice();
    v.sort((a, b) => (st.ord === 'desc' ? b - a : a - b));
  }
  const cn = st.cnt && c ? `${st.cnt.sep || ''}${st.cnt.pre || ''}${c}${st.cnt.suf || ''}` : '';
  return `${st.pre || ''}${v.map(x => skzDec(x, st.dec)).join(st.sep || '')}${st.suf || ''}${cn}`;
}
// the size's part at the END of a SKU (upper case) → { pre, suf, at } or null: letters before it are the size's own only after a dash or
// a digit (-S2, 305S2) — at the very start they are the prefix; digits never run on into it (RTC-148-6060 does not end with "60")
function skzEnd(U, D) {
  if (!D) return null;
  const m = U.match(new RegExp(`${ffRx(D)}([A-Z]{0,4})$`));
  if (!m) return null;
  const at = m.index;
  let j = at;
  while (j > 0 && /[A-Z]/.test(U[j - 1])) j--;
  const before = U.slice(j, at), pre = before && j > 0 && before.length <= 3 && /^\d/.test(D) ? before : '';
  if (!pre && at > 0 && /\d/.test(U[at - 1]) && /^\d/.test(D)) return null;
  if (!/^\d/.test(D) && at > 0 && /[A-Z]/.test(U[at - 1])) return null;
  return { pre, suf: m[1], at: at - pre.length };
}
// a set's count written after the size (2020S4, 6090-2PK) → { end (the SKU without it), cnt: { sep, pre, suf } } or null
function skzCntEnd(U, c) {
  const m = U.match(new RegExp(`(-?)([A-Z]{0,3})${c}([A-Z]{0,3})$`));
  if (!m || (!m[1] && !m[2] && !m[3])) return null;
  const at = m.index + m[1].length + m[2].length;
  if (!m[1] && !m[2] && /\d/.test(U[at - 1] || '')) return null;
  return { end: U.slice(0, m.index), cnt: { sep: m[1], pre: m[2], suf: m[3] } };
}
// every numbers-only style a kind of size can be written in (letters and a count are read from the SKU)
function skzBases(kind) {
  const out = [];
  SKZ_DECS.forEach(dec => {
    if (kind === 'round' || kind === 'one') out.push(skzN({ dec }));
    if (kind === 'sq') out.push(skzN({ dec, one: true }));
    if (kind === 'sq' || kind === 'two') ['two', 'all'].forEach(sel => ['asc', 'desc'].forEach(ord => ['', 'X', '-'].forEach(sep => out.push(skzN({ sel, ord, sep, dec })))));
  });
  return out;
}
/** How a SKU writes its own size → { kind, tail (its end, as written), styles (every style that writes the size as that end) } or null. */
function skzCands(sku, z, pt) {
  const raw = ffLine(sku).replace(/\s+/g, ''), U = raw.toUpperCase(), t = ffLine(z);
  if (!U || !t) return null;
  const kind = skzKind(t, pt);
  if (!kind) return null;
  const n = skzNums(t), c = skzCount(t), found = [];
  const put = (at, st) => { if (at > 0) found.push({ at, st }); };
  if (kind === 'set') { const e = skzEnd(U, String(c)); if (e) put(e.at, { t: 'C', pre: e.pre, suf: e.suf }); }
  if (kind === 'word') ['full', 'first'].forEach(w => { const W = skzWordCode(t, w); if (W && U.endsWith(W) && U.length > W.length && !/[A-Z]/.test(U[U.length - W.length - 1])) put(U.length - W.length, { t: 'W', w }); });
  if (kind === 'round' && typeof ffRoundMap === 'function' && ffRoundMap(ffRoundText()).has(String(n[0]))) {
    const T = ffRoundCode(n[0]).toUpperCase(), at = U.length - T.length;
    if (U.endsWith(T) && at > 0 && !(/\d/.test(T[0]) && /\d/.test(U[at - 1])) && !(/[A-Z]/.test(T[0]) && /[A-Z]/.test(U[at - 1]))) put(at, { t: 'T' });
  }
  if (n.length) {
    skzBases(kind).forEach(b => {
      const D = skzCode(b, t, pt).toUpperCase();
      const e = skzEnd(U, D);
      if (e) put(e.at, Object.assign({}, b, { pre: e.pre, suf: e.suf }));
      const ce = c ? skzCntEnd(U, c) : null, e2 = ce ? skzEnd(ce.end, D) : null;
      if (e2) put(e2.at, Object.assign({}, b, { pre: e2.pre, suf: e2.suf, cnt: ce.cnt }));
    });
  }
  if (!found.length) return null;
  // the longest end that is the size (2020S4 before 4)
  const at = Math.min(...found.map(f => f.at)), seen = new Set(), styles = [];
  found.filter(f => f.at === at).forEach(f => { const k = skzKeyOf(f.st); if (!seen.has(k)) { seen.add(k); styles.push(f.st); } });
  return { kind, tail: raw.slice(at), styles };
}
// the family's children: the family step 3 holds (sku-pattern.js skpFamily: Existing listing) and the Copy-from SKU's own siblings in our
// listing cache (same parent SKU; the Reference ASIN's in a New listing) — whatever parent the new rows go under (no Amazon read)
function skzFamily() {
  const out = typeof skpFamily === 'function' ? skpFamily().slice() : [];
  const src = typeof skpSrc === 'function' ? skpSrc() : null;
  const L = typeof LM !== 'undefined' && LM && LM.list ? LM.list : null;
  if (!src || !L || typeof lmGet !== 'function') return out;
  const have = new Set(out.map(x => ffSkuKey(x.sku)));
  const accts = src.from === 'ref' && CL.ref && CL.ref.acct ? [CL.ref.acct] : ['SP', 'CPC'];
  for (const acct of accts) {
    const me = lmGet(src.sku, acct), ps = me && me.psku, list = L[acct];
    if (!ps || !list || typeof list.forEach !== 'function') continue;
    list.forEach((x, sku) => {
      const m = lmGet(sku, acct);
      if (!m || m.lvl === 'parent' || m.psku !== ps || have.has(ffSkuKey(sku))) return;
      have.add(ffSkuKey(sku));
      out.push({ sku, size: ffValOf(m.va && m.va.size), colour: ffValOf(m.va && m.va.color) });
    });
    break;
  }
  return out;
}
const skzEvKey = () => [typeof skpKey === 'function' ? skpKey() : '', typeof ffRoundText === 'function' ? ffRoundText() : '', typeof lmVersion === 'function' ? lmVersion() : 0].join('|');
/** What can be read: { model (the Copy-from SKU's own size, read) | null, fam ([its family's children, read]) }. */
function skzEv() {
  const k = skzEvKey();
  if (SKZ.ev.k === k && SKZ.ev.v) return SKZ.ev.v;
  const P = typeof skpPattern === 'function' ? skpPattern() : null;
  const read = (sku, size, from) => { const c = sku && size ? skzCands(sku, size) : null; return c && c.styles.length ? Object.assign(c, { sku, size, from }) : null; };
  const model = P && P.kind === 'cs' && P.exSize ? read(P.ex, P.exSize, 'model') : null;
  const fam = (P ? skzFamily() : []).filter(x => !P || ffSkuKey(x.sku) !== ffSkuKey(P.ex)).map(x => read(x.sku, x.size, 'family')).filter(Boolean);
  const v = { model, fam };
  SKZ.ev = { k, v };
  return v;
}
/** OUR size's code in a new SKU → { code, kind, st, src: { from: model | family | answer | rule, sku, size, tail, n }, table, ask, choices }.
 *  ask (the kind) when it must be asked: code ''. */
function skzOf(z, pt) {
  const t = ffLine(z);
  if (!t) return { code: '', kind: '' };
  const P = skzPt(pt), key = [skzEvKey(), SKZ.ver, t, P, skzBrand()].join('|');
  if (SKZ.memo.has(key)) return SKZ.memo.get(key);
  let res;
  try { res = skzWork(t, P); } catch (e) { res = { code: '', kind: '' }; }
  if (SKZ.memo.size > 600) SKZ.memo.clear();
  SKZ.memo.set(key, res);
  return res;
}
function skzWork(t, pt) {
  const kind = skzKind(t, pt);
  if (!kind) return { code: '', kind: '' };
  const E = skzEv(), codes = st => [...new Set(st.map(s => skzCode(s, t, pt)).filter(Boolean))], fit = st => st.filter(s => skzCode(s, t, pt));
  let cands = null, src = null;
  if (E.model && skzFits(E.model.kind, kind)) { cands = fit(E.model.styles); src = E.model; }
  if (cands && !cands.length) { cands = null; src = null; }
  // the family: its children of this kind first; without the model, the code most of them give
  const fam = E.fam.filter(f => skzFits(f.kind, kind)).sort((a, b) => (b.kind === kind) - (a.kind === kind));
  if (!cands && fam.length) {
    const votes = new Map();
    fam.forEach(f => { const c = codes(fit(f.styles)); if (c.length === 1) { const v = votes.get(c[0]) || { n: 0, kids: [], same: 0 }; v.n++; v.same += f.kind === kind ? 1 : 0; v.kids.push(f); votes.set(c[0], v); } });
    const top = [...votes.entries()].sort((a, b) => b[1].same - a[1].same || b[1].n - a[1].n)[0];
    if (top) { const kids = top[1].kids; cands = fit(kids[0].styles).filter(s => skzCode(s, t, pt) === top[0]); src = Object.assign({}, kids[0], { n: kids.length, of: fam.length }); }
  }
  if (cands && codes(cands).length > 1) {
    for (const f of fam) {
      const both = cands.filter(s => f.styles.some(x => skzKeyOf(x) === skzKeyOf(s)));
      if (both.length && codes(both).length < codes(cands).length) { cands = both; src = Object.assign({}, src, { also: f }); }
      if (codes(cands).length === 1) break;
    }
  }
  const one = cands ? codes(cands) : [];
  if (one.length === 1) return { code: one[0], kind, st: cands[0], src, table: cands.every(s => s.t === 'T') };
  // the answer given before for this brand + product type (only one the model agrees with)
  const ans = skzAnswer(kind, pt);
  if (ans) { const c = skzCode(ans, t, pt); if (c && (!cands || one.includes(c))) return { code: c, kind, st: ans, src: { from: 'answer' }, table: ans.t === 'T' }; }
  // no Copy-from SKU with a size in it: rectangles, squares, one number with a unit — our rule, as before
  if (!cands && !E.model && /^(two|sq|one)$/.test(kind)) {
    const c = (kind === 'one' && typeof ffRoundCodeOf === 'function' ? ffRoundCodeOf(t, pt) : '') || ffSizeCode(t, pt);
    if (c) return { code: c, kind, src: { from: 'rule' } };
  }
  return { code: '', kind, ask: kind, why: cands ? 'more' : E.model ? 'other' : 'none', choices: skzChoices(kind, t, pt, cands) };
}
/** The choices of the question for a size: the ways the model fits (it fits more than one), else the usual ones for the kind; the one
 *  most of our SKUs of this brand + product type use is first, said so. → [{ st, code, note, ours }] */
function skzChoices(kind, t, pt, cands) {
  const out = [], seen = new Set();
  const add = (st, note) => { const c = skzCode(st, t, pt); if (!c || seen.has(c)) return; seen.add(c); out.push({ st, code: c, note: note || '' }); };
  const n = skzNums(t);
  if (cands) cands.forEach(s => add(s, s.t === 'T' ? 'our Round sizes code' : ''));
  else {
    if (kind === 'round') { add(skzN()); add(skzN({ suf: 'R' })); if (typeof ffRoundMap === 'function' && ffRoundMap(ffRoundText()).has(String(n[0]))) add({ t: 'T' }, 'our Round sizes code'); }
    if (kind === 'one') { add(skzN()); const u = skzUnit(t); if (u) add(skzN({ suf: u })); if (n.some(v => !Number.isInteger(v))) add(skzN({ dec: 'whole' })); }
    if (kind === 'sq') { add(skzN()); add(skzN({ one: true })); }
    if (kind === 'two') { add(skzN()); add(skzN({ ord: 'desc' })); add(skzN({ sep: 'X' })); }
    if (kind === 'set') [['', ''], ['S', ''], ['SET', ''], ['', 'PC']].forEach(([pre, suf]) => add({ t: 'C', pre, suf }));
    if (kind === 'word') { add({ t: 'W', w: 'full' }); add({ t: 'W', w: 'first' }); }
  }
  const o = skzOurs(kind, t, pt);
  if (o) { const hit = out.find(x => x.code === o.code); if (hit) hit.ours = o; else if (!cands) out.push({ st: o.st, code: o.code, note: '', ours: o }); }
  return out.sort((a, b) => (b.ours ? 1 : 0) - (a.ours ? 1 : 0));
}
/** The way most of our SKUs of this brand + product type write a size of this kind (the listing cache) → { code (for this size), st, n, of }
 *  or null (fewer than 2, or not most). */
function skzOurs(kind, t, pt) {
  const acct = skzAcct(), P = skzPt(pt), key = [acct, P, kind, t, typeof lmVersion === 'function' ? lmVersion() : 0].join('|');
  if (SKZ.ours.has(key)) return SKZ.ours.get(key);
  const votes = new Map();
  let of = 0;
  try {
    const list = typeof LM !== 'undefined' && LM && LM.list ? LM.list[acct] : null;
    if (list && typeof list.forEach === 'function' && typeof lmGet === 'function') list.forEach((x, sku) => {
      const m = lmGet(sku, acct);
      if (!m || m.lvl === 'parent' || String(m.pt || '').toUpperCase() !== P) return;
      const size = ffValOf(m.va && m.va.size);
      if (!size || skzKind(size, P) !== kind) return;
      const c = skzCands(sku, size, P);
      if (!c) return;
      const cs = [...new Set(c.styles.map(s => skzCode(s, t, P)).filter(Boolean))];
      if (cs.length !== 1) return;
      of++;
      const v = votes.get(cs[0]) || { n: 0, st: c.styles.find(s => skzCode(s, t, P) === cs[0]) };
      v.n++;
      votes.set(cs[0], v);
    });
  } catch (e) { /* none */ }
  const top = [...votes.entries()].sort((a, b) => b[1].n - a[1].n)[0];
  const res = top && top[1].n >= 2 && top[1].n * 2 > of ? { code: top[0], st: top[1].st, n: top[1].n, of } : null;
  if (SKZ.ours.size > 200) SKZ.ours.clear();
  SKZ.ours.set(key, res);
  return res;
}
/* ----- the answers, per brand + product type + kind of size (history/skusize, shared; the test site: this browser only) ----- */
const skzSaveKey = (kind, pt) => [skzBrand(), skzPt(pt), kind].join('|');
function skzSaved() {
  if (SKZ.saved) return SKZ.saved;
  try { SKZ.saved = (typeof localStorage !== 'undefined' && JSON.parse(localStorage.getItem(SKZ_LOCAL) || '{}')) || {}; } catch (e) { SKZ.saved = {}; }
  if (!SKZ.saved || typeof SKZ.saved !== 'object') SKZ.saved = {};
  skzLoad();
  return SKZ.saved;
}
async function skzLoad() {
  if (SKZ.read || typeof getDoc !== 'function' || typeof doc !== 'function' || typeof db === 'undefined') return null;
  SKZ.read = true;
  try {
    const d = await getDoc(doc(db, 'history', SKZ_DOC));
    const v = d && d.exists && d.exists() ? d.data() : null;
    if (v && v.ways && typeof v.ways === 'object') {
      let changed = false;
      Object.entries(v.ways).forEach(([k, x]) => { const mine = SKZ.saved[k]; if (x && (!mine || (x.at || 0) > (mine.at || 0))) { SKZ.saved[k] = x; changed = true; } });
      if (changed) skzChanged();
    }
    return v;
  } catch (e) { return null; }
}
function skzChanged() {
  SKZ.ver++;
  SKZ.memo.clear();
  if (typeof FF !== 'undefined' && FF) { if (FF.memo) FF.memo.k = ''; FF.checked = null; }
  if (typeof ffRedraw === 'function') { try { ffRedraw(); } catch (e) { /* drawn next time */ } }
}
/** The style answered before for this kind of size (this brand + product type), null none. */
function skzAnswer(kind, pt) {
  const x = skzSaved()[skzSaveKey(kind, pt)];
  return x && x.st && typeof x.st === 'object' ? x.st : null;
}
async function skzKeep(kind, entry, pt) {
  const saved = skzSaved(), by = String((typeof ME !== 'undefined' && ME && ME.email) || '').toLowerCase();
  saved[skzSaveKey(kind, pt)] = Object.assign({ by, at: Date.now() }, entry);
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(SKZ_LOCAL, JSON.stringify(saved)); } catch (e) { /* this page only */ }
  SKZ.ver++;
  SKZ.memo.clear();
  if (typeof sqIsTest === 'function' && sqIsTest()) return false;
  if (typeof setDoc !== 'function' || typeof doc !== 'function' || typeof db === 'undefined') return false;
  try { await setDoc(doc(db, 'history', SKZ_DOC), { kind: 'skusize', ways: saved, by, at: Date.now() }); return true; } catch (e) { return false; }
}
/** The person's answer: a style for this kind of size, kept for this brand + product type ("90 Round → 90R"). */
function skzPick(kind, st, z, pt) {
  if (!kind || !st) return false;
  skzKeep(kind, { st, ex: `${skzShort(z)} → ${skzCode(st, z, pt)}` }, pt);
  return true;
}
// a typed code read like a SKU's end: a style when it fits a way of writing (90R → numbers + R), else the code for this size only
function skzTyped(kind, z, typed, pt) {
  const code = ffLine(typed).toUpperCase().replace(/\s+/g, '');
  if (!code || !/^[A-Z0-9._\-/]+$/.test(code)) return null;
  const c = skzCands('X-' + code, z, pt);
  const pref = s => (s.t === 'N' ? 8 : 0) + (s.sel === 'two') + (s.ord === 'asc') + (s.sep === '') + (s.dec === 'drop') + (s.one ? 0 : 1);
  if (c && c.tail.toUpperCase() === code) return c.styles.slice().sort((a, b) => pref(b) - pref(a))[0];
  const old = skzAnswer(kind, pt);
  return { t: 'L', map: Object.assign({}, old && old.t === 'L' ? old.map : {}, { [skzZKey(z)]: code }) };
}
function skzPickTyped(kind, z, typed, pt) { const st = skzTyped(kind, z, typed, pt); return st ? skzPick(kind, st, z, pt) : false; }
/** "Change": the answer for this kind is forgotten — asked again. */
function skzForget(kind, pt) { skzKeep(kind, { st: null }, pt); return true; }
/* ----- on screen ----- */
const skzList = s => (s.length <= 3 ? s.join(', ') : `${s[0]}, ${s[1]} … ${s[s.length - 1]}`);
/** The size part of the "Built like …" line: how each size of the new rows is written and why ("size written like RTCR296-60 (60 Round →
 *  60) → RTCR296-90, RTCR296-45"). kids: step 3's child rows. */
function skzWhyHtml(kids) {
  const groups = new Map();
  (kids || []).forEach(r => {
    const rz = r.skuSize || r.size;
    if (r.parent || r.imp || !rz || r.autoBy === 'run' || (r.sku && !r.auto)) return;
    const o = skzOf(rz);
    if (!o.kind) return;
    const s = o.src || {};
    const gk = o.ask ? 'ask|' + o.kind : s.from === 'model' || s.from === 'family' ? `${s.from}|${s.sku}|${s.also ? s.also.sku : ''}` : s.from === 'answer' ? 'answer|' + o.kind : s.from === 'rule' ? 'rule' : '';
    if (!gk) return;
    const g = groups.get(gk) || { o, ex: rz, sizes: [], skus: [] };
    const z = skzShort(rz);
    if (!g.sizes.includes(z)) g.sizes.push(z);
    if (r.sku && !g.skus.includes(r.sku)) g.skus.push(r.sku);
    groups.set(gk, g);
  });
  if (!groups.size) return '';
  const mono = v => `<span class="ui-mono">${ffEsc(v)}</span>`;
  const to = g => (g.skus.length ? ` → ${mono(skzList(g.skus))}` : '');
  const parts = [...groups.values()].map(g => {
    const o = g.o, s = o.src || {}, label = groups.size === 1 ? 'size' : g.sizes.slice(0, 3).join(', ') + (g.sizes.length > 3 ? ' …' : '');
    const tbl = o.table ? ', our Round sizes codes' : '';
    // the family's child that settled what the model could not show (a square model: the order of 60x90)
    const also = s.also ? ` and the family's ${mono(s.also.sku)} (${ffEsc(skzShort(s.also.size))} → ${ffEsc(s.also.tail)})` : '';
    if (o.ask) return `<span data-ff-skzwhy="ask">${ffEsc(g.sizes.slice(0, 3).join(', '))}: how is it written in the SKU? — answer below</span>`;
    if (s.from === 'model') return `<span data-ff-skzwhy="model">${ffEsc(label)} written like ${mono(s.sku)} (${ffEsc(skzShort(s.size))} → ${ffEsc(s.tail)}${tbl})${also}${to(g)}</span>`;
    if (s.from === 'family') return `<span data-ff-skzwhy="family">${ffEsc(label)} written like the family's ${mono(s.sku)} (${ffEsc(skzShort(s.size))} → ${ffEsc(s.tail)}${tbl})${also}${to(g)}</span>`;
    if (s.from === 'answer') return `<span data-ff-skzwhy="answer">${ffEsc(label)}: ${ffEsc(skzShort(g.ex))} → ${ffEsc(o.code)} — your answer for ${ffEsc(skzBrand())} ${ffEsc(skzPt())} <button type="button" class="ghost im-b" data-ff="skzchange" data-ff-k="${ffEsc(o.kind)}">Change</button>${to(g)}</span>`;
    return `<span data-ff-skzwhy="rule">${ffEsc(label)}: our rule (the smaller number first)${to(g)}</span>`;
  });
  return parts.join(' · ');
}
/** The question for each kind of size that cannot be read: "How should 90 Round be written in the SKU?" — once per brand + product type. */
function skzAskHtml(rows) {
  const need = new Map();
  (rows || []).forEach(r => { if (!r.parent && !r.imp && r.sizeAsk && !need.has(r.sizeAsk)) need.set(r.sizeAsk, r.skuSize || r.size); });
  if (!need.size) return '';
  const P = typeof skpPattern === 'function' ? skpPattern() : null, s = typeof ffS === 'function' ? ffS() : {};
  return [...need.entries()].map(([kind, z]) => {
    const o = skzOf(z), eg = skzShort(z), ch = o.choices || [];
    const why = o.why === 'more' && P ? `${P.ex} writes its ${skzShort(P.exSize)} as ${P.tail}, which fits more than one way`
      : o.why === 'other' && P ? `the Copy-from SKU ${P.ex} has no ${SKZ_KIND_WORD[kind] || 'size'} like it`
      : 'no Copy-from SKU shows it';
    const btns = ch.map(c => `<button type="button" class="${c.ours ? 'sp-main' : 'ghost im-b'}" data-ff="skzpick" data-ff-k="${ffEsc(kind)}" data-ff-z="${ffEsc(z)}" data-ff-v="${ffEsc(JSON.stringify(c.st))}" style="width:auto;padding:3px 12px">${ffEsc(c.code)}</button>`
      + (c.note || c.ours ? ` <small class="muted">${ffEsc([c.note, c.ours ? `most of our ${c.ours.n} ${skzBrand()} ${skzPt()} SKUs` : ''].filter(Boolean).join(' · '))}</small>` : '')).join(' ');
    return `<div class="ff-skz" data-ff-skzask="${ffEsc(kind)}"><b>How should ${ffEsc(eg)} be written in the SKU?</b> <small class="muted">— ${ffEsc(why)}; asked once for ${ffEsc(skzBrand())} ${ffEsc(skzPt())}, then remembered</small>`
      + `<div class="ff-skz-ch">${btns} <span class="ff-skz-other">Other: <input data-ff-in="skzo_${ffEsc(kind)}" value="${ffEsc(s['skzo_' + kind] || '')}" placeholder="${ffEsc(ch[0] ? ch[0].code : '')}" style="width:90px"> <button type="button" class="ghost im-b" data-ff="skzother" data-ff-k="${ffEsc(kind)}" data-ff-z="${ffEsc(z)}">Use</button></span></div></div>`;
  }).join('');
}
/** step 3's clicks: a choice, an own code ("Other"), Change → true when handled. */
function skzClick(act, d) {
  if (act === 'skzpick') { let st = null; try { st = JSON.parse(d.ffV || 'null'); } catch (e) { st = null; } return skzPick(d.ffK, st, d.ffZ); }
  if (act === 'skzother') {
    let v = (typeof ffS === 'function' ? ffS()['skzo_' + d.ffK] : '') || '';
    try { const box = typeof document !== 'undefined' && document.querySelector ? document.querySelector(`[data-ff-in="skzo_${d.ffK}"]`) : null; if (box && box.value) v = box.value; } catch (e) { /* the draft's */ }
    return skzPickTyped(d.ffK, d.ffZ, v);
  }
  if (act === 'skzchange') return skzForget(d.ffK);
  return false;
}
