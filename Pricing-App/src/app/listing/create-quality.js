/* ============================================================================================
 * CREATE LISTING — QUALITY GUARANTEE, SMART COLOUR, SETS, TYPED CLEAN-UP (5 Dec 2026), every product type (cq*).
 *   Learned per brand + product type from our listings (the listing cache, never a bundle) and the Reference ASIN first:
 *   - the PRODUCT as our titles write it ("Cloth Napkins" for a typed "ClothNapkin"; "Christmas Tree Skirt" when 30 %+ of our tree skirts
 *     say it — that occasion is then part of WHAT the product is and never a season word: cqIntrinsic);
 *   - WHETHER the title shows the colour (a name, the mix phrase of an assorted product — "Mix Random" for Ridhi napkins — or none);
 *   - whether the type is SOLD AS SETS and how ("Set of 8" in the title, "18" x 18" (Set of 8)" as the Size) — the set size is typed
 *     (Step 2 "What's in the set?", or in a size line: "18x18 Set of 8"), never taken from a competitor's pack;
 *   - the team's typing tidied with a "did you mean" note they can undo: an assorted colour ("asorted" → Assorted), the product, the size
 *     style ("18 × 18" → 18x18, the order kept), Title Case, "Pack of 1" (a single item) left out; the colour code after "=" as typed.
 *   THE QUALITY GATE (cqGate) before the text is shown: title 60–75, the full bullet count each 300–450 with a heading, Item Highlights
 *   100–125 without a title word, description 800+, search terms 150+ bytes, no untrue learned word — what falls short is made up from the
 *   next source (the reference → our listings → PPC / scout → the competitors' themes) and "Quality 100/100" or exactly what is missing.
 * ============================================================================================ */
const CQ = { memo: new Map() };
const cqLine = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const cqEsc = s => String(s == null ? '' : s).replace(/[<>&"']/g, ch => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[ch]));
const cqVer = () => (typeof lmVersion === 'function' ? lmVersion() : 0);
const cqCl = () => (typeof CL !== 'undefined' && CL ? CL : {});
const cqPtNow = () => String(cqCl().pt || '').toUpperCase();
const cqBrandNow = () => cqCl().brandName || (typeof cpyHsBrand === 'function' ? cpyHsBrand() : '') || '';
const cqKey = s => String(s || '').toLowerCase().replace(/[^a-z]/g, '').replace(/(?:es|s)$/, '');
const cqCaps = s => cqLine(s).toLowerCase().replace(/(^|[\s/-])(\p{L})/gu, (m, p, c) => p + c.toUpperCase());
function cqMemo(k, fn) { const key = k + '|' + cqVer() + '|' + JSON.stringify((cqCl().ref && cqCl().ref.asin) || ''); if (CQ.memo.has(key)) return CQ.memo.get(key); const v = fn(); CQ.memo.set(key, v); if (CQ.memo.size > 200) CQ.memo.delete(CQ.memo.keys().next().value); return v; }
// our listings of a brand + type (children, never a bundle) and the reference first
const cqListings = (brand, pt) => (typeof cpfListings === 'function' ? cpfListings(brand, pt) : []).map(x => x.m);
const cqRef = () => { const cl = cqCl(); return typeof cpyRefOn === 'function' && cpyRefOn() ? cl.ref.m : null; };
/** How many listings of ours (either account, any brand) a product type has — the rich writer runs for every one (create-new.js cnRich). */
function cqOwnN(pt) {
  const P = String(pt || '').toUpperCase();
  if (!P) return 0;
  return cqMemo('own|' + P, () => {
    let n = 0;
    try { if (typeof LM !== 'undefined' && LM.list) ['SP', 'CPC'].forEach(a => { const l = LM.list[a]; if (l && l.forEach) l.forEach(r => { if (r && String(r.pt || '').toUpperCase() === P && r.lvl !== 'parent') n++; }); }); } catch (e) { n = 0; }
    return n;
  });
}
// our titles say "Hand Block Print" (30 %+): the print words are ours for this type
const cqPrintOurs = pt => cqMemo('print|' + cqBrandNow() + '|' + pt, () => { const L = cqListings(cqBrandNow(), pt); return L.length > 0 && L.filter(m => (typeof pmHits === 'function' ? pmHits(m.t || '').some(h => PM_KINDS.includes(h.k)) : /block[\s-]*print/i.test(m.t || ''))).length / L.length >= 0.3; });

/* ----- the product as our titles write it; an occasion that is part of it ----- */
/** → { core ("Cloth Napkins", as most of ours write it), ext ("Christmas Tree Skirt" — 30 %+ say the occasion with it), n, of } or null. */
function cqProduct(pt, typed, brand) {
  brand = brand || cqBrandNow();
  const tk = cqKey(String(typed || '').replace(/\s+/g, '')) || cqKey(typeof cnProductOf === 'function' ? cnProductOf(pt) : '');
  if (!tk) return null;
  return cqMemo(`prod|${brand}|${pt}|${tk}`, () => {
    const ref = cqRef(), titles = cqListings(brand, pt).map(m => m.t).filter(Boolean);
    const core = new Map(), ext = new Map();
    const scan = (t, w) => {
      const ws = String(t).match(/\p{L}+/gu) || [], seenC = new Set(), seenE = new Set();
      for (let i = 0; i < ws.length; i++) for (let len = 1; len <= 4 && i + len <= ws.length; len++) {
        const ph = ws.slice(i, i + len).join(' ');
        if (cqKey(ph.replace(/\s+/g, '')) !== tk) continue;
        const c = cqCaps(ph);
        if (!seenC.has(c)) { seenC.add(c); core.set(c, (core.get(c) || 0) + w); }
        const prev = ws[i - 1];
        if (prev && typeof cpySeasonHits === 'function' && cpySeasonHits(prev, { raw: true }).length) { const e = cqCaps(prev + ' ' + ph); if (!seenE.has(e)) { seenE.add(e); ext.set(e, (ext.get(e) || 0) + w); } }
      }
    };
    titles.forEach(t => scan(t, 1));
    if (ref && ref.t) scan(ref.t, Math.max(2, Math.ceil(titles.length * 0.3)));     // the reference counts as much as 30 % of ours
    const of = titles.length + (ref && ref.t ? Math.max(2, Math.ceil(titles.length * 0.3)) : 0);
    const top = m => [...m.entries()].sort((a, z) => z[1] - a[1])[0];
    const c = top(core), e = top(ext);
    if (!c) return null;
    return { core: c[0], ext: e && e[1] / of >= 0.3 ? e[0] : '', n: c[1], of };
  });
}
/** The product word for our title: "Christmas Tree Skirt" / "Cloth Napkins" — '' when our listings do not say it. */
const cqProductFor = (pt, typed) => { const p = cqProduct(pt, typed); return p ? p.ext || p.core : ''; };
/** The occasion words that are part of what this type IS ("christmas" for our tree skirts) — never judged as season words. */
function cqIntrinsic(pt) {
  pt = String(pt || cqPtNow()).toUpperCase();
  if (!pt) return null;
  const out = new Set();
  const wb = cqCl().wb || {};
  const p = cqProduct(pt, wb.product || '');
  const add = t => { if (typeof cpySeasonHits === 'function') cpySeasonHits(t, { raw: true }).forEach(h => out.add(h.said.toLowerCase())); };
  if (p && p.ext) add(p.ext);
  add(pt.replace(/_/g, ' '));
  add(wb.product || '');
  return out;
}

/** Our titles' audience ("for Women") when 50 %+ of our listings of the type say it — '' otherwise (listing-copy.js cpyTitleLong, last). */
function cqAudience(pt, brand) {
  brand = brand || cqBrandNow(); pt = String(pt || cqPtNow()).toUpperCase();
  return cqMemo(`aud|${brand}|${pt}`, () => {
    const L = cqListings(brand, pt), cnt = new Map();
    L.forEach(m => { const x = String(m.t || '').match(/\bfor\s+(women|men|kids|girls|boys|her|him)(?:\s+(?:and|&)\s+(women|men|kids|girls|boys))?\b/i); if (x) { const k = cqCaps(x[0]).replace(/^For\b/, 'for').replace(/\bAnd\b/, 'and'); cnt.set(k, (cnt.get(k) || 0) + 1); } });
    const top = [...cnt.entries()].sort((a, z) => z[1] - a[1])[0];
    return top && L.length >= 2 && top[1] / L.length >= 0.5 ? top[0] : '';
  });
}
/* ----- colour: a name, the mix phrase, or none ----- */
const CQ_MIX_RE = /^(?:a+s+o+r+t+e*d+|asst\.?|mix(?:ed)?|random|multi|multi[\s-]?colou?r(?:ed|s)?|multicolou?r(?:ed|s)?|various|variety|mix(?:ed)?\s+random|random\s+mix)(?:\s+(?:colou?rs?|prints?|designs?|patterns?|border(?:\s+\w+)?))?$/i;
const cqIsMix = c => CQ_MIX_RE.test(cqLine(String(c || '').split('=')[0]).replace(/[^a-z\s-]/gi, '').trim());
const CQ_MIX_TITLE = /\b(?:mix(?:ed)?\s+random|random\s+mix|assorted|multi[\s-]?colou?r(?:ed)?|multicolou?r(?:ed)?|mix(?:ed)?)\b/i;
/** The words our listings (the reference first) put in the title for an assorted product → { phrase, n, of, from }. */
function cqMixPhrase(pt, brand) {
  brand = brand || cqBrandNow(); pt = String(pt || cqPtNow()).toUpperCase();
  return cqMemo(`mix|${brand}|${pt}`, () => {
    const ref = cqRef();
    if (ref && ref.t && (cqIsMix(typeof cpyVal === 'function' ? cpyVal((ref.va || {}).color) : '') || CQ_MIX_TITLE.test(ref.t))) { const m = ref.t.match(CQ_MIX_TITLE); if (m) return { phrase: cqCaps(m[0]), n: 1, of: 1, from: 'the reference' }; }
    const cnt = new Map();
    let of = 0;
    cqListings(brand, pt).forEach(m => { const col = typeof cpyVal === 'function' ? cpyVal((m.va || {}).color) : ''; if (!cqIsMix(col)) return; const x = String(m.t || '').match(CQ_MIX_TITLE); of++; if (x) { const k = cqCaps(x[0]); cnt.set(k, (cnt.get(k) || 0) + 1); } });
    const top = [...cnt.entries()].sort((a, z) => z[1] - a[1])[0];
    return top ? { phrase: top[0], n: top[1], of, from: `${top[1]} of our ${of} assorted listings` } : { phrase: 'Assorted', n: 0, of, from: 'our default' };
  });
}
/** Does the title show the colour for this type? → { show, n, of, from } (the reference decides; else our listings — 30 %+). */
function cqColourShows(pt, brand) {
  brand = brand || cqBrandNow(); pt = String(pt || cqPtNow()).toUpperCase();
  return cqMemo(`cshow|${brand}|${pt}`, () => {
    const has = m => { const col = typeof cpyVal === 'function' ? cpyVal((m.va || {}).color) : ''; if (!col || !m.t) return null; return CQ_MIX_TITLE.test(m.t) || (typeof aiColourAt === 'function' ? !!aiColourAt(m.t, col, { brand: '' }) : m.t.toLowerCase().includes(col.toLowerCase())); };
    const ref = cqRef();
    if (ref) { const h = has(ref); if (h !== null) return { show: h, n: h ? 1 : 0, of: 1, from: 'the reference' }; }
    let n = 0, of = 0;
    cqListings(brand, pt).forEach(m => { const h = has(m); if (h === null) return; of++; if (h) n++; });
    return { show: of < 3 || n / of >= 0.3, n, of, from: of ? `${n} of our ${of} listings name the colour` : 'no listing of ours yet' };
  });
}
/** Our title's colour words: the mix phrase for an assorted product, '' where our titles show none, else the colour. */
function cqTitleColour(pt, colour) {
  if (!cqLine(colour)) return '';
  if (cqIsMix(colour)) return cqMixPhrase(pt).phrase;
  return cqColourShows(pt).show ? colour : '';
}
/** aiTitleAutoFix: may a title go without this colour? (a type whose titles show none; an assorted one that has its mix phrase) */
function cqTitleColourOk(t, colour) {
  if (!cqColourShows().show) return true;
  return cqIsMix(colour) && CQ_MIX_TITLE.test(String(t || ''));
}

/* ----- sets / packs ----- */
const CQ_SET_RE = /\b(set|pack)\s+of\s+(\d+)\b/i;
/** Is the type sold as sets, and how is it written? → { set, word: Set | Pack, n (most common), sizeForm (the Size says "(Set of 8)"), of, from } */
function cqSetStyle(pt, brand) {
  brand = brand || cqBrandNow(); pt = String(pt || cqPtNow()).toUpperCase();
  return cqMemo(`set|${brand}|${pt}`, () => {
    const L = cqListings(brand, pt), ref = cqRef();
    const look = m => { const x = String(m.t || '').match(CQ_SET_RE); return x && Number(x[2]) > 1 ? { word: cqCaps(x[1]), n: Number(x[2]) } : null; };
    const sizeSet = m => /\((?:set|pack)\s+of\s+\d+\)/i.test(typeof cpyVal === 'function' ? cpyVal((m.va || {}).size) : '');
    if (ref) { const r = look(ref); if (r) return Object.assign(r, { set: true, sizeForm: sizeSet(ref), of: 1, from: 'the reference' }); }
    const hits = L.map(look).filter(Boolean), words = new Map(), ns = new Map();
    hits.forEach(h => { words.set(h.word, (words.get(h.word) || 0) + 1); ns.set(h.n, (ns.get(h.n) || 0) + 1); });
    const top = m => ([...m.entries()].sort((a, z) => z[1] - a[1])[0] || [null])[0];
    const set = L.length > 0 && hits.length / L.length >= 0.3;
    return { set, word: top(words) || 'Set', n: top(ns) || 0, sizeForm: set && L.filter(sizeSet).length / L.length >= 0.3, of: L.length, from: L.length ? `${hits.length} of our ${L.length} listings` : 'no listing of ours yet' };
  });
}
// a size line with its set: "18x18 Set of 8" → { core: "18x18", n: 8 }
const cqSplitSize = z => { const t = cqLine(z), m = t.match(/[\s,(]*\b(?:set|pack)\s+of\s+(\d+)\)?\s*$/i); return m ? { core: cqLine(t.slice(0, m.index)), n: Number(m[1]) } : { core: t, n: 0 }; };
// a size in our style: "18 × 18" / "18 X 18" → 18x18 (its order and unit kept)
const cqSizeStyle = z => cqLine(z).replace(/(\d)\s*[×xX*]\s*(?=\d)/g, '$1x');
/** The set size of the new listing: typed in Step 2 ("What's in the set?"), else the pack typed (2+), else the first size line's set. */
function cqSetN() {
  const wb = cqCl().wb || {};
  const n = Number(wb.setN) || Number((cqLine(wb.pack).match(/\d+/) || [])[0]) || 0;
  if (n > 1) return n;
  const first = (String(wb.sizes || '').split(/\n|;/).map(cqLine).filter(Boolean)[0]) || '';
  return cqSplitSize(first).n || 0;
}
/** The title's set words ("Set of 8") — only for 2+ items, in our listings' word. */
function cqTitleSet(pt) {
  const n = cqSetN();
  return n > 1 ? `${cqSetStyle(pt).word || 'Set'} of ${n}` : '';
}
/** Is the new listing assorted (any colour line is a mix) → its set facts for the writing: { assorted, n, designs, mix, colours, word } */
function cqSetFacts() {
  const wb = cqCl().wb || {};
  const assorted = String(wb.colours || '').split(/\n|;/).some(cqIsMix);
  const n = cqSetN();
  if (!assorted && n < 2) return null;
  return { assorted, n, word: cqSetStyle().word || 'Set', designs: Number(wb.setDesigns) || 0, mix: wb.setMix || '', colours: cqLine(wb.setColours) };
}
// the set size of a row (its size line's own, else the listing's) — (14 Dec 2026) a row knows its own (ffRows: setN)
const cqRowSetN = row => { if (row && Number(row.setN) > 1) return Number(row.setN); const s = typeof ffS === 'function' ? ffS() : {}; return Number(((s.setBySize || {})[String((row && row.size) || '').toLowerCase()])) || cqSetN(); };

/* ----- the team's typing, tidied (undo-able) ----- */
/** → { colours: [lines], sizes: [cores], setBySize, product, pack, notes: [{ k, from, to, why }] } — wb.asTyped[k] keeps the typing. */
function cqNorm(wb) {
  wb = wb || {};
  const keep = wb.asTyped || {}, notes = [], pt = cqPtNow();
  const lines = s => String(s || '').split(/\n|;/).map(cqLine).filter(Boolean);
  // colours: an assorted word → Assorted (the template's value is written in the file); Title Case; "= code" as typed
  const colours = lines(wb.colours).map(l => {
    const [name, code] = l.split(/\s*=\s*/);
    if (keep.colours || !name) return l;
    let to = cqIsMix(name) ? 'Assorted' : (typeof lrCaps === 'function' ? lrCaps(name) : cqCaps(name));
    if (to !== name) notes.push({ k: 'colours', from: name, to, why: cqIsMix(name) ? `an assorted set — the title says “${cqMixPhrase(pt).phrase}” (${cqMixPhrase(pt).from})` : 'Title Case' });
    return code != null && code !== '' ? `${to} = ${code}` : to;
  });
  // sizes: our style (18 × 18 → 18x18), a set in the line read apart ("18x18 Set of 8")
  // (14 Dec 2026) A SET IS ITS OWN SIZE: a line keeps its set when the set tells two sizes apart — a size that is only a set ("Set of 2",
  // "Set of 4") and one size typed with two sets ("20x20 Set of 4", "20x20 Set of 6"); a line typed twice is one size
  const setBySize = {};
  const parts = lines(wb.sizes).map(z => {
    const sp = cqSplitSize(z);
    const core = keep.sizes ? sp.core : cqSizeStyle(sp.core);
    if (!keep.sizes && core !== sp.core) notes.push({ k: 'sizes', from: sp.core, to: core, why: 'our size style' });
    return { core, n: sp.n, set: sp.n ? cqLine(z).slice(sp.core.length).replace(/^[\s,(]+|\)\s*$/g, '') : '' };
  });
  const sets = new Map();
  parts.forEach(p => { const k = p.core.toLowerCase(); if (!sets.has(k)) sets.set(k, new Set()); sets.get(k).add(p.n || 0); });
  const seen = new Set();
  const sizes = parts.map(p => {
    const apart = p.n && (!p.core || sets.get(p.core.toLowerCase()).size > 1);
    const line = apart ? cqLine(`${p.core} ${p.set}`) : p.core;
    if (seen.has(line.toLowerCase())) return null;
    seen.add(line.toLowerCase());
    if (p.n) setBySize[line.toLowerCase()] = p.n;
    return line;
  }).filter(x => x != null);
  // the product as our listings of the type write it
  let product = cqLine(wb.product);
  const P = product && pt ? cqProduct(pt, product) : null;
  if (P && !keep.product && P.core && P.core !== product) { notes.push({ k: 'product', from: product, to: P.core, why: `as ${P.n} of our listings write it${P.ext ? ` — the title says “${P.ext}”` : ''}` }); product = P.core; }
  // "Pack of 1" on a single item: not a pack at all
  let pack = cqLine(wb.pack);
  if (!keep.pack && pack && /^(?:(?:pack|set)\s+of\s+)?1(?:\s*(?:pack|pc|pcs|piece|count))?$/i.test(pack)) { notes.push({ k: 'pack', from: pack, to: '', why: 'a single item — no pack words in the title' }); pack = ''; }
  return { colours, sizes, setBySize, product, pack, notes };
}

/* ----- Step 2: the "did you mean" notes, and "What's in the set?" ----- */
function cqStep2Html() {
  const cl = cqCl(), wb = cl.wb || {};
  if (!cl.pt) return '';
  const N = cqNorm(wb), keep = wb.asTyped || {};
  const notes = N.notes.map(x => `<div class="muted cq-note" data-cq-note="${cqEsc(x.k)}" style="font-size:12px">Did you mean <b>${cqEsc(x.to || '(nothing)')}</b> for “${cqEsc(x.from)}”? <small>${cqEsc(x.why)}</small> <button type="button" class="ghost im-b" data-cq="undo" data-cq-k="${cqEsc(x.k)}">Undo — keep as typed</button></div>`).join('')
    + Object.keys(keep).filter(k => keep[k]).map(k => `<div class="muted" style="font-size:12px" data-cq-kept="${cqEsc(k)}">${cqEsc(k)} kept as typed <button type="button" class="ghost im-b" data-cq="redo" data-cq-k="${cqEsc(k)}">Tidy it again</button></div>`).join('');
  const S = cqSetStyle(), F = cqSetFacts(), assorted = String(wb.colours || '').split(/\n|;/).some(cqIsMix);
  const perSize = Object.keys(N.setBySize).length > 0;
  const ask = assorted || (S.set && !perSize);
  const box = (k, label, ph, o) => { o = o || {}; const v = wb[k] || ''; return `<label class="cw-f"><span>${label}${o.opt ? ' <small class="muted">optional</small>' : ''}</span>${o.sel ? `<select data-cq-in="${k}"><option value="">— choose —</option>${o.sel.map(([x, t]) => `<option value="${x}"${v === x ? ' selected' : ''}>${t}</option>`).join('')}</select>` : `<input data-cq-in="${k}" value="${cqEsc(v)}" placeholder="${cqEsc(ph)}"${o.num ? ' inputmode="numeric"' : ''}>`}${o.need && !String(v).trim() ? '<span class="cw-fill">fill this</span>' : ''}</label>`; };
  const set = ask ? `<div class="cw-sub" data-cq-set>What's in the set? <small class="muted">${assorted ? `an assorted ${cqEsc((typeof cpyHsCat === 'function' ? cpyHsCat(cl.pt) : cl.pt).toLowerCase())} — ` : ''}our ${cqEsc((typeof cpyHsCat === 'function' ? cpyHsCat(cl.pt) : cl.pt).toLowerCase())}s are sold as sets (${cqEsc(S.from)})${S.n ? `, most often ${cqEsc(S.word)} of ${S.n}` : ''} — the writing says only these facts; a competitor's pack is never used</small></div><div class="cw-basics">`
    + box('setN', 'How many in the set', S.n ? `e.g. ${S.n}` : 'e.g. 4', { need: true, num: true })
    + (assorted ? box('setDesigns', 'Different designs / prints', 'e.g. 8', { opt: true, num: true }) + box('setMix', 'Colours', '', { opt: true, sel: [['mixed', 'mixed colours'], ['same', 'one colour family']] }) + box('setColours', 'Colours included', 'e.g. red, green, blue', { opt: true }) : '')
    + '</div>' : (perSize ? `<div class="muted" style="font-size:12px" data-cq-set-sizes>Set sizes read from the sizes: ${cqEsc(Object.entries(N.setBySize).map(([z, n]) => `${z} → ${S.word || 'Set'} of ${n}`).join(' · '))}</div>` : '');
  return notes || set ? `<div class="cq-step2" data-cq-step2>${notes}${set}</div>` : '';
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('click', e => {
    const el = e.target && e.target.closest ? e.target.closest('[data-cq]') : null;
    if (!el || el.disabled || typeof cwWb !== 'function') return;
    const wb = cwWb(), k = el.dataset.cqK;
    if (el.dataset.cq === 'undo') wb.asTyped = Object.assign({}, wb.asTyped, { [k]: true });
    if (el.dataset.cq === 'redo') wb.asTyped = Object.assign({}, wb.asTyped, { [k]: false });
    if (typeof cwSync === 'function') cwSync();
    if (typeof clDraftSoon === 'function') clDraftSoon();
    if (typeof clDraw === 'function') clDraw();
  });
  const put = e => { const t = e.target; if (!t || !t.dataset || t.dataset.cqIn === undefined || typeof cwWb !== 'function') return; cwWb()[t.dataset.cqIn] = t.value; CQ.memo.clear(); if (typeof cwSync === 'function') cwSync(); if (typeof clDraftSoon === 'function') clDraftSoon(); if (t.tagName === 'SELECT' && typeof clDraw === 'function') clDraw(); };
  document.addEventListener('input', e => { if (e.target && e.target.tagName !== 'SELECT') put(e); });
  document.addEventListener('change', e => { if (e.target && e.target.tagName === 'SELECT') put(e); });
}

/* ----- search terms never empty: our listings' own search words of the type ----- */
// characters and licensed names our old search words hold (beside the Guard's own list) — never taken
const CQ_MARKS = ['grinch', 'seuss', 'disney', 'marvel', 'pokemon', 'barbie', 'frozen', 'minecraft', 'snoopy', 'peanuts', 'sesame', 'harry', 'potter', 'hogwarts', 'mickey', 'minnie', 'stitch', 'bluey', 'sanrio', 'kitty', 'wars',
  // a size or count claim our old search words make ("mini large small") — never another listing's size
  'mini', 'large', 'small', 'big', 'xl', 'xxl', 'medium', 'tiny', 'huge', 'giant', 'oversized', 'bulk', 'set', 'pack', 'pcs', 'piece', 'pieces'];
/** Our listings' search words of a type, most used first (a word, never a brand, a number, a colour of theirs). */
function cqKwOurs(pt, brand) {
  brand = brand || cqBrandNow(); pt = String(pt || cqPtNow()).toUpperCase();
  return cqMemo(`kw|${brand}|${pt}`, () => {
    const cnt = new Map(), cols = new Set();
    const L = cqListings(brand, pt);
    L.forEach(m => String(typeof cpyVal === 'function' ? cpyVal((m.va || {}).color) : '').toLowerCase().split(/[^a-z]+/).forEach(w => w && cols.add(w)));
    L.forEach(m => new Set(String(m.kw || '').toLowerCase().split(/[^a-z']+/).filter(w => w.length > 2)).forEach(w => cnt.set(w, (cnt.get(w) || 0) + 1)));
    const names = typeof cpyVocStats === 'function' ? cpyVocStats().names : new Set();
    // never another brand's or a licensed name (IP & Trademark Guard's list, Listing Rules → "What people may write") — "harry potter", "grinch"
    let tm = '';
    try { tm = typeof lrAllow === 'function' ? lrAllow((typeof LR !== 'undefined' && LR) || LR_DEFAULT).otherBrands : ''; } catch (e) { tm = ''; }
    const marks = new Set(String(tm).toLowerCase().split(/[^a-z']+/).filter(w => w.length > 2).concat(CQ_MARKS));
    return [...cnt.entries()].filter(([w, n]) => n >= 2 && !cols.has(w) && !marks.has(w) && !(names && names.has(typeof cpyVKey === 'function' ? cpyVKey(w) : w))).sort((a, z) => z[1] - a[1]).map(([w]) => w);
  });
}
const cqBytes = s => (typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(String(s || '')).length : String(s || '').length);
/** Search terms made up to 150–249 bytes: ours as they are, then our listings' words, then the type's synonyms — no title word, no repeat. */
function cqKwTopUp(kw, title, pt, o) {
  o = o || {};
  const max = o.max || 249, min = o.min || 150;
  const inTitle = new Set(String(title || '').toLowerCase().split(/[^a-z0-9%]+/).filter(Boolean));
  const out = String(kw || '').split(/\s+/).filter(Boolean), seen = new Set(out.map(w => w.toLowerCase()));
  const season = w => typeof cpySeasonHits === 'function' && cpySeasonHits(w).some(h => h.state === 'out');
  const pmM = typeof pmNow === 'function' ? pmNow() : undefined;
  const add = w => { const x = String(w || '').toLowerCase(); if (!x || seen.has(x) || inTitle.has(x) || season(x) || (typeof CPY_KW_CLAIM !== 'undefined' && CPY_KW_CLAIM.test(x)) || (typeof pmBad === 'function' && pmBad(x, pmM, { kw: true }).length)) return; if (cqBytes(out.concat([x]).join(' ')) > max) return; seen.add(x); out.push(x); };
  if (cqBytes(out.join(' ')) < min) cqKwOurs(pt).forEach(add);
  // the type's own uses and title words, its synonyms (true of every listing of the type), then our generic occasion words
  if (cqBytes(out.join(' ')) < min && typeof cpyTypeWords === 'function') { try { cpyTypeWords(pt, {}).uses.join(' ').split(/\s+/).forEach(add); } catch (e) { /* without */ } }
  if (cqBytes(out.join(' ')) < min && typeof cpyTitleWordsOf === 'function') { try { cpyTitleWordsOf(cqBrandNow(), pt, { f: o.f || {} }).forEach(w => add(w.w)); } catch (e) { /* without */ } }
  if (cqBytes(out.join(' ')) < min && typeof CPY_SYN !== 'undefined' && o.f) { try { CPY_SYN.filter(([re]) => re.test(o.f.prod || '')).forEach(([, fn]) => fn(o.f).filter(Boolean).join(' ').split(/\s+/).forEach(add)); } catch (e) { /* without */ } }
  // (9 Dec 2026, 2nd) points ticked for a product that is no textile (shoes, a moisture absorber): never our occasion / decor words —
  // "birthday", "farmhouse", "boho" say nothing of it; the competitors' own words fill instead (create-new.js cnKwTop)
  const plain = !!(o.f && o.f.truth && o.f.truth.length && !o.f.textile);
  if (cqBytes(out.join(' ')) < min && plain && typeof cnKwComp === 'function') {
    try {
      const T = cnTruthNow(), brand = new Set(cnBrandList().flatMap(b => b.k.split(' ')));
      cnKwComp().filter(x => !CN_TRUTH_GEN.has(x.w) && !CN_TRUTH_VERB.test(x.w) && !CN_TRUTH_AUD.test(x.w) && !brand.has(x.w) && !/^(?:\S+ed|traps?|pulls?)$/.test(x.w) && !cnTrKey(x.w).split(' ').some(w => T.noWords.has(w)) && !CN_STOP.has(x.w) && !/^(?:without|around|into|onto|over|under|about)$/.test(x.w)).forEach(x => { const k = cnTrKey(x.w); if (!out.some(o => cnTrKey(o) === k)) add(x.w); });   // closets = closet: once
    } catch (e) { /* without */ }
  }
  if (cqBytes(out.join(' ')) < min && !plain && typeof CPY_KW_OCC_ANY !== 'undefined') CPY_KW_OCC_ANY.join(' ').split(/\s+/).forEach(add);
  // (5 Dec 2026) a type none of ours is yet (a stocking): the decor styles our bullets pair it with, then the product word's other number
  if (cqBytes(out.join(' ')) < min && !plain && typeof CPY_STYLE_DEF !== 'undefined') CPY_STYLE_DEF.join(' ').split(/\s+/).forEach(add);
  // (a word whose "s" is its own — christmas, glass, canvas — has no other number: never "christma")
  if (cqBytes(out.join(' ')) < min && o.f && o.f.prod) String(o.f.prod).toLowerCase().split(/[^a-z]+/).filter(Boolean).slice(-1).filter(w => w.length > 3 && !/(?:ss|mas|us|is|as)$/.test(w)).forEach(w => add(/s$/.test(w) ? w.replace(/s$/, '') : w + 's'));
  // (5 Dec 2026) a Christmas product: its everyday names (xmas, festive) — true of every one
  if (cqBytes(out.join(' ')) < min && o.f && /christmas/i.test(String(o.f.prod || '') + ' ' + String(title || ''))) ['xmas', 'festive'].forEach(add);
  return out.join(' ');
}

/* ----- (5 Dec 2026) NO FALSE ERRORS: Sellora's own text passes Sellora's own checks ----- */
const cqRx = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// every size number this listing may name: the sizes typed, our listings' of the type (the family's / the brand's), the reference's
function cqKnownNums(pt) {
  pt = String(pt || cqPtNow()).toUpperCase();
  const out = new Set(), wb = cqCl().wb || {};
  const add = z => (String(z || '').replace(/\((?:pack|set)[^)]*\)|\b(?:pack|set)\s+of\s+\d+/gi, ' ').match(/\d+(?:\.\d+)?/g) || []).forEach(n => out.add(Number(n)));
  String(wb.sizes || '').split(/\n|;/).forEach(add);
  cqListings(cqBrandNow(), pt).forEach(m => add(typeof cpyVal === 'function' ? cpyVal((m.va || {}).size) : ''));
  const ref = cqRef(); if (ref) add(typeof cpyVal === 'function' ? cpyVal((ref.va || {}).size) : '');
  return out;
}
const CQ_NUM_LIST = /(\d+(?:\.\d+)?)((?:\s*(?:["”″]|inch(?:es)?|in)?\s*(?:,|&|and|or|\/)\s*\d+(?:\.\d+)?)+)/i;
/** A size named in a LIST of sizes ("AVAILABLE IN 40, 60 & 70 INCH SIZES") that are all ours (typed / our listings): fine — never "another size". */
function cqSizeListOk(text, szText) {
  const sen = (typeof fySentences === 'function' ? fySentences(String(text || '')) : [String(text || '')]).find(s => s.includes(szText)) || '';
  const m = sen.match(CQ_NUM_LIST);
  if (!m) return false;
  const nums = m[0].match(/\d+(?:\.\d+)?/g).map(Number), mine = (String(szText).match(/\d+(?:\.\d+)?/g) || []).map(Number);
  if (!mine.every(n => nums.includes(n))) return false;
  const known = cqKnownNums();
  return nums.every(n => known.has(n));
}
/** A heading listing sizes that are not ours → the sizes this listing has ("AVAILABLE IN 40, 60 & 70 INCH SIZES" for a 50 Inch only → "… IN 50 INCH SIZES"). */
function cqSizeHead(h) {
  const m = String(h || '').match(CQ_NUM_LIST);
  if (!m) return h;
  const known = cqKnownNums(), nums = m[0].match(/\d+(?:\.\d+)?/g).map(Number);
  if (nums.every(n => known.has(n))) return h;
  const wb = cqCl().wb || {};
  const mine = [...new Set(String(wb.sizes || '').split(/\n|;/).map(z => (cqLine(z).match(/\d+(?:\.\d+)?/) || [])[0]).filter(Boolean))];
  if (!mine.length) return h;
  const list = mine.length === 1 ? mine[0] : `${mine.slice(0, -1).join(', ')} & ${mine[mine.length - 1]}`;
  return h.replace(m[0], list);
}
/** A title over 75 made 75 or less: our listings' low-value words first (audience, learned title words), then a repeated word, then
 *  "100%", then the material — never the brand, the print words, the colour, the size, the shape, the product, the set. → { text, fixed } */
const CQ_TITLE_LOW = ['Reusable', 'Decorative', 'Premium', 'Beautiful', 'Elegant', 'Stylish', 'Handmade', 'Handcrafted', 'Washable', 'Classic', 'Durable', 'Lovely', 'Perfect'];
function cqShortenTitle(t, max) {
  max = max || 75;
  let x = cqLine(t);
  const fixed = [];
  if (x.length <= max) return { text: x, fixed };
  const pt = cqPtNow(), brand = cqBrandNow();
  const cut = (re, what) => { if (x.length <= max) return; const y = x.replace(re, ' ').replace(/\s{2,}/g, ' ').replace(/\s+([,|])/g, '$1').replace(/([,|])\s*([,|])/g, '$1').trim(); if (y !== x) { fixed.push(`shortened: ${what} out`); x = y; } };
  const aud = cqAudience(pt, brand);
  if (aud) cut(new RegExp(`\\s${cqRx(aud)}\\b`, 'i'), `"${aud}"`);
  // never a word that says what it is: the brand, the product's own words ("Christmas Tree Skirt"), a colour, a size, a shape
  const wb0 = cqCl().wb || {}, keep = new Set(), kw = t => String(t || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).forEach(w => keep.add(w));
  [brand, wb0.brandName, wb0.product, wb0.colours, wb0.sizes, pt.replace(/_/g, ' '), 'round rectangle rectangular square oval runner'].forEach(kw);
  (cqIntrinsic(pt) || new Set()).forEach(kw);
  const mayGo = w => !String(w || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).some(x => keep.has(x));
  (typeof cpyTitleWordsOf === 'function' ? cpyTitleWordsOf(brand, pt, {}) : []).slice().reverse().filter(w => mayGo(w.w)).forEach(w => cut(new RegExp(`\\b${cqRx(w.w)}\\b`, 'i'), `"${w.w}"`));
  // then the low-value words any title can lose, and a "for …" / "with …" phrase ("for Holiday Decor") that is not what it is
  CQ_TITLE_LOW.filter(mayGo).forEach(w => cut(new RegExp(`\\s${cqRx(w)}\\b`, 'i'), `"${w}"`));
  if (x.length > max) (x.match(/\s(?:for|with)\s+[A-Za-z&' ]+?(?=\s+\d|\s*[,|]|$)/g) || []).forEach(p => { if (mayGo(p.replace(/^\s(?:for|with)\s+/, ''))) cut(new RegExp(cqRx(p)), `"${p.trim()}"`); });
  if (x.length > max) { const seen = new Set(); x.split(' ').forEach(w => { const k = w.toLowerCase().replace(/[^a-z]/g, ''); if (k.length >= 4 && seen.has(k)) cut(new RegExp(`(\\b${cqRx(w)}\\b[\\s\\S]*?)\\s${cqRx(w)}\\b`), `the repeated "${w}"`); seen.add(k); }); }
  cut(/\b\d+\s?%\s+(?=\p{L})/u, '"100%"');
  const prod = (cqCl().wb || {}).product || '';
  ['cotton', 'linen', 'jute', 'canvas', 'polyester'].forEach(mt => { if (!new RegExp(mt, 'i').test(prod)) cut(new RegExp(`\\b${mt}\\b`, 'i'), `the material "${mt}"`); });
  return { text: x, fixed };
}
/** THE ONE RULE on prepared text: every sentence one of our checks would flag (another type's word, a feature not ours, a season name,
 *  a cross-sell) is taken out and the bullet / description made up again from true sentences (listing-copy.js cpySentencePool); the
 *  highlights and search terms lose the words; every title kept to 75. gen: { titles, bullets: [{ text }], on, desc, hl, kw } → log */
/** (5 Dec 2026) Plain sentences of the product's own facts (what is in the pack, colour, material, the print): the self-check's last
 *  words when every sentence our rules can write is said already (a placemat's 6th bullet). f: cpyFacts. */
function cqFactSentences(f) {
  if (!f || !f.low) return [];
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1), out = [], one = String(f.one || '').replace(/^1 /, 'one ');
  const mat = String(f.mat || '').replace(/\s+/g, ' ').trim(), many = /^a (?:set|pack) of \d+/i.test(one);
  if (mat) out.push(`Made from ${mat.toLowerCase()}, it feels natural and is easy to live with.`);
  if (many) out.push(`Every piece in the ${cap(one).match(/^A (set|pack)/i)[1].toLowerCase()} is the same size, so they look even and tidy together.`);
  if (f.block) out.push('Small differences in the print from piece to piece are part of the handmade look.');
  // (5 Dec 2026, print method) a few more true lines of how it is made (print-method.js) — never another method's
  if (typeof pmMoreLines === 'function') pmMoreLines(f).forEach(s => out.push(s));
  return out.filter(s => !/undefined|\s{2}/.test(s));
}
function cqSelfFix(gen, ctx) {
  if (!gen || !ctx || !ctx.f || typeof cpySentencePool !== 'function') return [];
  const f = ctx.f, pt = String(f.pt || cqPtNow()).toUpperCase(), log = [];
  // (9 Dec 2026, 2nd) with competitors read, their words (brand names out) are the type's words too — the same list cpyCheck judged with
  const V = typeof cpyVocFor === 'function' ? cpyVocFor(pt, ctx.comps && ctx.comps.length ? { comps: ctx.comps, W: ctx.W } : undefined) : null, F = typeof cpyFeatFacts === 'function' ? cpyFeatFacts(f) : null;
  // (5 Dec 2026, print method) every text to how THIS product is made (print-method.js): the words rewritten where they can be said truly
  const PMm = typeof pmNow === 'function' ? pmNow() : undefined;
  if (typeof pmFixGen === 'function') { try { pmFixGen(gen, { m: PMm, add: !!ctx.add, f, pt }).forEach(l => log.push(l)); } catch (e) { /* the checks below still run */ } }
  const why = s => {
    const pb = typeof pmBad === 'function' ? pmBad(s, PMm) : [];
    if (pb.length) return `"${pb[0].said}" — ${pmWhy(pb[0], PMm)}`;
    const v = V ? cpyVocHits(s, V) : [];
    if (v.length) return `"${v[0].said}" is ${v[0].shape ? 'a shape word' : v[0].of + "'s word"}`;
    const c = F && typeof cpyFeatClaims === 'function' ? cpyFeatClaims(s, F) : [];
    if (c.length) return `${c[0]} is not a fact of this product`;
    const nt = typeof cpyNotTicked === 'function' ? cpyNotTicked(s, f) : [];                       // (9 Dec 2026, 2nd)
    if (nt.length) return `"${nt[0]}" is not ticked as true for our product`;
    if (typeof cpyXsellOf === 'function' && cpyXsellOf(s, pt).length) return 'a cross-sell sentence';
    const sf = typeof cpySeasonFix === 'function' ? cpySeasonFix(s) : { removed: [] };
    return sf.removed.length ? sf.removed[0].why : '';
  };
  // every sentence our rules wrote, then (all of them said already) plain sentences of the facts typed — never a made-up claim
  // (a type our rich writer does not write for — facts only — gets nothing added: a sentence that fails only goes)
  const rich = typeof cnRich === 'function' ? cnRich(pt) : !!f.textile;
  // (9 Dec 2026, 2nd) …and the sentences of the points ticked under "What's true for OUR product?" (any type: a type without our writer
  // had nothing to make a bullet up from — a bullet was left as its bare heading)
  const truthPool = typeof cpyTruthSentences === 'function' ? cpyTruthSentences(f) : [];
  const pool = (rich ? cpySentencePool(ctx).concat(cqFactSentences(f)) : []).concat(truthPool).filter(s => !why(s));
  const said = () => (gen.bullets || []).map(b => b.text).join(' ') + ' ' + ((gen.desc && gen.desc.text) || '');
  const wordsOf = t => new Set(String(t || '').toLowerCase().split(/[^\p{L}]+/u).filter(w => w.length > 3));
  // a bullet's own point first ("CUSHIONED INSOLE" → the sentences about the insole), for a type without our writer
  const poolFor = head => { if (rich || !head) return pool; const hw = wordsOf(head), sc = s => [...wordsOf(s)].filter(w => hw.has(w)).length; return pool.slice().sort((a, z) => sc(z) - sc(a)); };
  const fill = (txt, min, max, lead, head, skip) => { let out = txt; const len = x => lead + x.length; for (const s of poolFor(head)) { if (len(out) >= min) break; if (said().includes(s) || out.includes(s) || len(out) + 1 + s.length > max || (skip && skip(s))) continue; out = out ? `${out} ${s}` : s; } return out; };
  (gen.bullets || []).forEach((b, i) => {
    if (gen.on && !gen.on[i]) return;
    const h = typeof fyHead === 'function' ? fyHead(b.text) : null, body = h ? h.body : b.text;
    const sents = (typeof fySentences === 'function' ? fySentences(body) : [body]).map(s => s.trim()).filter(Boolean);
    const bad = sents.filter(s => why(s));
    const bare = /^[^.!?]{1,60}(?::|\s[-–—])\s*$/.test(cqLine(b.text));
    if (!bad.length && !bare && (b.text.length >= 300 || !pool.length)) return;      // a bullet under 300 is made up too (the quality gate)
    bad.forEach(s => log.push(`bullet ${i + 1}: "${s.slice(0, 50)}…" — ${why(s)}`));
    const hb = h || (bare ? { raw: cqLine(b.text), word: cqLine(b.text).replace(/\s*(?::|[-–—])$/, '') } : null);
    const out = fill(bare ? '' : sents.filter(s => !why(s)).join(' '), 300, 450, hb ? hb.raw.length + 1 : 0, hb && hb.word), was = b.text;
    // (9 Dec 2026, 2nd) NEVER A BARE HEADING: nothing true left to say → the bullet is left unticked, and why (its text kept to edit)
    if (!cqLine(out)) {
      if (gen.on) gen.on[i] = false;
      b.fixed = (b.fixed || []).concat([`Not ticked: ${bad.length ? why(bad[0]) : 'only a heading'} — nothing true is left to say; tick more points under "What's true for OUR product?" or write it yourself`]);
      log.push(`bullet ${i + 1}: left unticked — nothing true left to say`);
      return;
    }
    b.text = hb ? `${hb.raw} ${out}` : out;
    if (b.text !== was) b.fixed = (b.fixed || []).concat([bad.length ? 'rewritten to pass our own checks' : bare ? 'written from the points you ticked (it was only a heading)' : 'made up to 300+ characters']);
  });
  if (gen.desc && gen.desc.text) {
    const br = /<br\s*\/?>/i.test(gen.desc.text), sep = br ? '<br><br>' : '\n\n';
    const paras = String(gen.desc.text).split(/\n\s*\n|(?:<br\s*\/?>\s*){2,}/i).map(p => (typeof fySentences === 'function' ? fySentences(p) : [p]).map(s => s.trim()).filter(Boolean));
    let changed = false;
    const kept = paras.map(ss => ss.filter(s => { const w = why(s); if (w) { changed = true; log.push(`description: "${s.slice(0, 50)}…" — ${w}`); } return !w; }));
    // (5 Dec 2026) …and a description under 800 (a method with one make sentence) made up from our true sentences too
    if (changed || ((rich || truthPool.length) && String(gen.desc.text).length < 800)) {
      let d = kept.filter(p => p.length).map(p => p.join(' ')).join(sep);
      // (9 Dec 2026, 2nd) never a sentence a ticked bullet says word for word ("… comes as standard on our white moisture absorbers")
      const bl = (gen.bullets || []).filter((b, i) => !gen.on || gen.on[i] !== false).map(b => b.text);
      const copied = s => typeof cnCopied === 'function' && cnCopied(s, [{ asin: 'the bullets', title: '', bullets: bl, desc: '' }]).length > 0;
      if (d.length < 800) { const last = fill('', 800 - d.length, 1500 - d.length, 0, undefined, truthPool.length ? copied : null); if (last) d = `${d} ${last}`; }
      // …and the brand once, when the points ticked wrote it ("Our moisture absorber comes from Whimsical Corner.")
      if (truthPool.length && f.brandFull && !cpyHas(d, f.brandFull)) d = `${d} Our ${f.low || 'product'} comes from ${f.brandFull}.`;
      gen.desc = Object.assign({}, gen.desc, { text: d, fixed: (gen.desc.fixed || []).concat(['rewritten to pass our own checks']) });
    }
  }
  if (gen.hl && gen.hl.text && V) {
    let t = gen.hl.text;
    cpyVocHits(t, V).forEach(x => { t = t.replace(new RegExp(`\\b${cqRx(x.said)}\\b`, 'i'), '').replace(/\s{2,}/g, ' ').replace(/,\s*,/g, ',').replace(/\s+,/g, ',').trim(); log.push(`Item Highlights: "${x.said}" out`); });
    if (t !== gen.hl.text) gen.hl = Object.assign({}, gen.hl, { text: t });
  }
  if (gen.kw && gen.kw.text && V) {
    const ws = String(gen.kw.text).split(/\s+/), keep = ws.filter(w => !cpyVocHits(w, V).length && !(typeof cpySeasonHits === 'function' && cpySeasonHits(w).some(h => h.state === 'out')));
    if (keep.length !== ws.length) gen.kw = Object.assign({}, gen.kw, { text: keep.join(' ') });
  }
  (gen.titles || []).forEach(t => { const s = cqShortenTitle(t.text); if (s.text !== t.text) { t.text = s.text; t.fixed = (t.fixed || []).concat(s.fixed); } });
  return log;
}
/** The same on Existing listing's prepared text (CL.ai — the family's / the copied SKU's / our rules'). */
function cqSelfFixCl() {
  const cl = cqCl(), ai = cl.ai || {};
  // following the family: the family card judges a child's text (a wrong product's sentence → "Replace this sentence", family-format.js)
  if (cl.mode !== 'new' && typeof fyActive === 'function' && fyActive()) return [];
  if (!ai.bullets || ai.bullets.err || !Array.isArray(ai.bullets.text) || typeof cpyCtxClone !== 'function') return [];
  let ctx = null;
  try { ctx = cpyCtxClone(typeof clCtx === 'function' ? clCtx() : null, typeof clF === 'function' ? clF() : null); } catch (e) { ctx = null; }
  if (!ctx) return [];
  const gen = { titles: ai.title && !ai.title.err ? [{ text: ai.title.text }] : [], bullets: ai.bullets.text.map(t => ({ text: t })), desc: ai.desc && !ai.desc.err ? { text: ai.desc.text } : null, hl: ai.hl && !ai.hl.err ? { text: ai.hl.text } : null, kw: null };
  const log = cqSelfFix(gen, ctx);
  if (!log.length && !(gen.titles[0] && ai.title && gen.titles[0].text !== ai.title.text)) return log;
  ai.bullets.text = gen.bullets.map(b => b.text);
  if (gen.desc) ai.desc.text = gen.desc.text;
  if (gen.hl) ai.hl.text = gen.hl.text;
  if (gen.titles[0]) ai.title.text = gen.titles[0].text;
  ['bullets', 'desc', 'hl'].forEach(k => { if (ai[k] && log.some(l => l.startsWith(k === 'desc' ? 'description' : k === 'hl' ? 'Item Highlights' : 'bullet'))) ai[k].fixed = [...new Set((ai[k].fixed || []).concat(['rewritten to pass our own checks']))]; });
  return log;
}
/* ----- THE QUALITY GATE ----- */
/** A written listing judged → { score (0–100), miss: [what is missing and why], ok } ; g: { title, bullets, hl, desc, kw }, o: { count, heads } */
function cqQuality(g, o) {
  o = o || {};
  const miss = [], t = cqLine(g.title), bl = (g.bullets || []).map(cqLine).filter(Boolean);
  if (t.length < 60 || t.length > 75) miss.push(`title ${t.length} characters (60–75)`);
  const want = o.count || bl.length;
  if (bl.length < want) miss.push(`${bl.length} of ${want} bullets`);
  const off = bl.map((b, i) => [i, b.length]).filter(([, n]) => n < 300 || n > 450);
  if (off.length) miss.push(`bullet ${off.map(([i, n]) => `${i + 1} (${n})`).join(', ')} not 300–450 characters`);
  if (o.heads && bl.some(b => !(typeof fyHead === 'function' && fyHead(b)))) miss.push(`bullet ${bl.map((b, i) => (typeof fyHead === 'function' && fyHead(b) ? 0 : i + 1)).filter(Boolean).join(', ')} without a heading`);
  const hl = cqLine(g.hl), rep = typeof cpyHlRepeats === 'function' ? cpyHlRepeats(hl, t) : [];
  if (hl.length < 100 || hl.length > 125) miss.push(`Item Highlights ${hl.length} characters (100–125)`);
  if (rep.length) miss.push(`Item Highlights repeat title words: ${rep.join(', ')}`);
  const d = String(g.desc || '');
  if (d.length < 800) miss.push(`description ${d.length} characters (800+)`);
  const kb = cqBytes(cqLine(g.kw));
  if (kb < 150 || kb > 249) miss.push(`search terms ${kb} bytes (150–249)`);
  const F = typeof cpyFeatFacts === 'function' ? cpyFeatFacts({ pt: cqPtNow() }) : null;
  const claims = F && typeof cpyFeatClaims === 'function' ? cpyFeatClaims(t, F) : [];
  if (claims.length) miss.push(`the title says ${claims.join(', ')} — not a fact of this product`);
  return { score: Math.max(0, 100 - miss.length * Math.ceil(100 / 8)), miss, ok: !miss.length };
}
/** The gate on a prepared New listing (cnGenerate's s.gen): what falls short is made up from the next source, then judged again. */
function cqGate(gen, o) {
  o = o || {};
  if (!gen) return null;
  const pt = cqPtNow();
  // (5 Dec 2026) first the ONE RULE: our own checks on our own text — what they would flag is rewritten here, never shown as an error
  try { if (o.ctx) gen.selfFix = cqSelfFix(gen, o.ctx); } catch (e) { gen.selfFix = []; }
  const pick = gen.titles && gen.titles[gen.pick];
  // the title: the reference's / our listings' true words to 60–75
  if (pick && pick.text.length < 60 && typeof cpyTitleLong === 'function' && o.f) {
    const ref = cqRef(), t2 = cpyTitleLong(pick.text, o.f, { min: 60, max: 75, src: ref ? ref.t : '' });
    if (t2 !== pick.text) { pick.fixed = (pick.fixed || []).concat([`made longer: ${pick.text.length} → ${t2.length} characters`]); pick.text = t2; }
  }
  // search terms: our listings' words of the type, then the type's synonyms
  if (gen.kw && cqBytes(gen.kw.text) < 150) { const k2 = cqKwTopUp(gen.kw.text, pick ? pick.text : '', pt, { f: o.f }); if (k2 !== gen.kw.text) gen.kw = Object.assign({}, gen.kw, { text: k2, fixed: (gen.kw.fixed || []).concat(['made up to 150+ bytes from our listings\' search words']) }); }
  // …and never over 249 bytes (the last words go)
  if (gen.kw && cqBytes(gen.kw.text) > 249) { const ws = String(gen.kw.text).split(/\s+/); while (ws.length && cqBytes(ws.join(' ')) > 249) ws.pop(); gen.kw = Object.assign({}, gen.kw, { text: ws.join(' '), fixed: (gen.kw.fixed || []).concat(['cut to 249 bytes']) }); }
  try { if (typeof pmFixGen === 'function') pmFixGen(gen, { parts: ['kw', 'hl', 'titles'] }); } catch (e) { /* as it is */ }
  const bl = (gen.bullets || []).filter((b, i) => gen.on[i]).map(b => b.text);
  gen.quality = cqQuality({ title: pick ? pick.text : '', bullets: bl, hl: gen.hl && gen.hl.text, desc: gen.desc && gen.desc.text, kw: gen.kw && gen.kw.text }, { count: o.count, heads: o.heads });
  return gen.quality;
}
const cqQualityHtml = q => (!q ? '' : q.ok ? '<div class="ff-ok cq-q" data-cq-quality>Quality 100/100 ✓</div>'
  : `<div class="ff-warn cq-q" data-cq-quality><b>Quality ${q.score}/100</b> — still short: ${cqEsc(q.miss.join(' · '))}</div>`);
