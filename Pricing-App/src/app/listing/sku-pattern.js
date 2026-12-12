/* ============================================================================================
 * NEW SKUs BUILT LIKE THE COPY-FROM SKU (13 Dec 2026) — Create Listing, every category, every product, both brands, Existing AND New listing.
 * The Copy-from SKU is the SKU in "Copy from this SKU" (Existing listing) or the Reference ASIN's SKU (New listing). It shows how the new
 * SKUs are written:
 *   • COLOUR + SIZE (its end is its own size's code: CPCRU-078-60120 is 60x120): prefix + OUR colour code + "-" + OUR size code, the size
 *     written the way the Copy-from SKU writes its own (60x120 → 60120, smaller first; a round size like its round sizes: 6R, or 90R). The
 *     prefix is the letters before the colour code (CPCRU-078-60120 → CPCRU, RTC-148-6090 → RTC, RTC-BLK-6060 → RTC). THE DASH RULE: never
 *     a "-" right after the prefix — CPCRU-078-60120 + "Saffron = 305" + 60x90 → CPCRU305-6090; RTC-148-6090 + 101 + 60x60 → RTC101-6060.
 *     In an existing family too (the 12 Dec 2026 (3rd) "keep the family's form" is gone).
 *   • A RUNNING NUMBER (no colour or size inside: R-TBG-508, CPCDH-003): the next free numbers in row order, in the family's form and width
 *     (R-TBG-509 …), skipping every number used (the family's, every SKU of ours on both brands, the rows typed here).
 *   • Neither: our automatic SKUs (flat-file.js ffAutoSku) with its prefix, said so. No Copy-from SKU (a New listing without a Reference
 *     ASIN): our automatic SKUs, said so.
 * A SKU typed in a row or a Starting SKU always wins ("Use … ?" offers the dash rule in one click); SKUs that exist on Amazon are never
 * renamed. Shown above step 3's SKUs: "Built like CPCRU-078-60120 → CPCRU305-6090 …" and which rule was used. Step 2's SKU (create-listing.js
 * clSkuSuggest) and a new family's parent (flat-file.js ffParentOffer: prefix + design + "-P") use the same prefix. Nothing is sent to Amazon.
 * Every name starts with skp / SKP.
 * ============================================================================================ */
const SKP = { k: null, v: null };
// what the pattern depends on (the Copy-from SKU, the family, its reads, the product type)
const skpKey = () => JSON.stringify([typeof bkFamKey === 'function' ? bkFamKey() : '', typeof fpLive === 'function' && fpLive() ? fpLive().sku : '', typeof FP !== 'undefined' ? FP.ver : 0, CL.pt || '', CL.mode || '', !!CL.newFamily, skpSrc()]);
const skpVal = v => { const x = Array.isArray(v) ? v[0] : v; return String(x && typeof x === 'object' ? x.value : x == null ? '' : x).trim(); };
/** The Copy-from SKU: Existing listing — the SKU copied; New listing — the Reference ASIN's SKU (our listing). → { sku, size, colour, from } or null. */
function skpSrc() {
  if (typeof CL === 'undefined' || !CL) return null;
  if (CL.mode === 'new') {
    const R = typeof cpyRefOn === 'function' && cpyRefOn() ? CL.ref : null;
    return R && R.sku ? { sku: String(R.sku), size: skpVal(R.m && R.m.va && R.m.va.size), colour: skpVal(R.m && R.m.va && R.m.va.color), from: 'ref' } : null;
  }
  return CL.cloned && CL.src && CL.cloned === CL.src ? { sku: String(CL.src), size: skpVal(CL.srcSize), colour: skpVal(CL.srcColour), from: 'copy' } : null;
}
/** The family's children: [{ sku, size, colour }] — Existing listing only. */
function skpFamily() {
  if (typeof CL === 'undefined' || !CL || CL.mode === 'new' || !CL.cloned) return [];
  const out = new Map();
  const add = (sku, size, colour) => {
    sku = ffLine(sku);
    if (!sku) return;
    const k = sku.toUpperCase(), e = out.get(k);
    if (e) { if (!e.size && size) e.size = ffLine(size); if (!e.colour && colour) e.colour = ffLine(colour); return; }
    out.set(k, { sku, size: ffLine(size || ''), colour: ffLine(colour || '') });
  };
  const p = typeof fpLive === 'function' ? fpLive() : null;
  if (p && typeof fpKids === 'function') fpKids(p).forEach(x => add(x.sku, x.label));
  if (typeof bkFamily === 'function') { try { bkFamily().forEach(m => add(m.sku, m.size, m.colour)); } catch (e) { /* the parent's children */ } }
  return [...out.values()];
}
// the size's code at the end of a SKU, as the SKU writes it ('' none): 6060 / 9060 / 6R / 60150 / 90R …
function skpSizeEnd(sku, size) {
  if (!size) return '';
  const n = typeof ffSizeNums === 'function' ? ffSizeNums(size) : [];
  const two = n.length > 2 ? n.slice().sort((a, b) => b - a).slice(0, 2) : n.slice();
  const one = v => String(v).replace(/\.0+$/, '').replace('.', '');
  const codes = [ffRoundCodeOf(size), ffSizeCode(size, ffPt()), two.slice().sort((a, b) => a - b).map(one).join(''), two.slice().sort((a, b) => b - a).map(one).join(''), n.map(one).join('')]
    .filter(c => c && c.length >= 2).sort((a, b) => b.length - a.length);
  const up = String(sku).toUpperCase();
  for (const c of codes) {
    const C = c.toUpperCase();
    if (up.length > C.length && up.endsWith(C) && !/\d/.test(up.charAt(up.length - C.length - 1))) return String(sku).slice(-c.length);
  }
  // a round size written as its diameter + letters (90R, 90RD), a one-number size with letters (60IN)
  if (n.length === 1 || (n.length === 2 && n[0] === n[1])) {
    const m = up.match(new RegExp(`(?:^|[^0-9])(${one(n[0])}[A-Z]{1,3})$`));
    if (m) return String(sku).slice(-m[1].length);
  }
  return '';
}
// the prefix and the colour code before the size: CPCRU-078 → CPCRU + 078, RTC148 → RTC + 148, RTC-BLK → RTC + BLK
function skpSplit(core) {
  const c = String(core || '').replace(/-+$/, '');
  let m = c.match(/^([A-Za-z]+(?:-[A-Za-z]+)*?)-?(\d[A-Za-z0-9]*)$/);
  if (m) return { pfx: m[1], col: m[2] };
  m = c.match(/^([A-Za-z]+(?:-[A-Za-z]+)*?)-([A-Za-z0-9]{1,6})$/);
  if (m) return { pfx: m[1], col: m[2] };
  const known = typeof ffPfxKnown === 'function' ? [...ffPfxKnown()].sort((a, b) => b.length - a.length) : [];
  const k = known.find(x => c.toUpperCase().startsWith(x) && c.length > x.length);
  return k ? { pfx: c.slice(0, k.length), col: c.slice(k.length) } : null;
}
// how the Copy-from SKU writes its size: { round: 'map' } (our Round sizes code), { round: 'suf', suf } (diameter + letters), { rule } (which
// numbers, their order, a decimal's dot — flat-file.js ffSizeCodeBy), or null (our SKUs of the type decide)
function skpSizeWay(tail, size) {
  const T = String(tail || '').toUpperCase(), nums = ffSizeNums(size);
  if (!T || !nums.length) return null;
  const rc = ffRoundCodeOf(size);
  if (rc && rc.toUpperCase() === T) return { round: 'map' };
  const d = String(nums[0]).replace(/\.0+$/, '').replace('.', '');
  if ((nums.length === 1 || (nums.length === 2 && nums[0] === nums[1])) && T.startsWith(d) && /^[A-Z]+$/.test(T.slice(d.length))) return { round: 'suf', suf: T.slice(d.length) };
  const def = typeof FF_SIZE_RULE_DEF === 'object' ? FF_SIZE_RULE_DEF : { sel: 'two', ord: 'asc', dec: 'drop' };
  const ways = [];
  ['two', 'all'].forEach(sel => ['asc', 'desc'].forEach(ord => ['drop', 'whole', 'round'].forEach(dec => { const r = { sel, ord, dec }; if (ffSizeCodeBy(nums, r).toUpperCase() === T) ways.push(r); })));
  if (!ways.length) return null;
  const pref = r => (r.sel === def.sel) + (r.ord === def.ord) + (r.dec === def.dec);
  return { rule: ways.sort((a, b) => pref(b) - pref(a))[0] };
}
/** How a SKU is written → { kind: 'cs', pfx, col, tail, sz } | { kind: 'run', stem, num, w } | { kind: 'none', pfx } (+ ex, exSize), null. */
function skpParse(x) {
  const sku = ffLine(x && x.sku);
  if (!sku) return null;
  const size = ffLine(x.size), base = { ex: sku, exSize: size };
  const tail = size ? skpSizeEnd(sku, size) : '';
  if (tail) {
    const pc = skpSplit(sku.slice(0, -tail.length));
    if (pc) return Object.assign(base, { kind: 'cs', pfx: pc.pfx, col: pc.col, tail, sz: skpSizeWay(tail, size) });
  }
  // its size not known: prefix, a code with a number, "-", a size code at the end (CPCRU-078-60120, RTC305-6R)
  if (!size) {
    const m = sku.match(/^([A-Za-z]+(?:-[A-Za-z]+)*?)-?(\d[A-Za-z0-9]*)-(\d{3,}|\d{1,3}[A-Za-z]{1,3})$/);
    if (m) return Object.assign(base, { kind: 'cs', pfx: m[1], col: m[2], tail: m[3], sz: null });
  }
  const r = sku.match(/^(.*?)(\d+)$/);
  if (r && /[A-Za-z]/.test(r[1])) return Object.assign(base, { kind: 'run', stem: r[1], num: Number(r[2]), w: r[2].length });
  return Object.assign(base, { kind: 'none', pfx: (sku.match(/^[A-Za-z]+/) || [''])[0] });
}
/** The rule for the new SKUs (memoised) — null without a Copy-from SKU. + famKeys (the family's SKUs), of (its children), n (the children
 *  that follow it), codes (colour → the family's code), last / lastSku (a running number: the highest used). */
function skpPattern() {
  const src = skpSrc();
  if (!src) return null;
  const k = skpKey();
  if (SKP.k === k && SKP.v) return SKP.v;
  const P = skpParse(src);
  if (!P) return null;
  const fam = skpFamily();
  P.from = src.from;
  P.famKeys = new Set(fam.map(x => ffSkuKey(x.sku)));
  P.of = fam.length;
  if (P.kind === 'run') {
    const st = P.stem.toUpperCase();
    let last = P.num, lastSku = P.ex, n = 0;
    fam.forEach(x => { const m = x.sku.match(/^(.*?)(\d+)$/); if (!m || m[1].toUpperCase() !== st) return; n++; if (Number(m[2]) > last) { last = Number(m[2]); lastSku = x.sku; } });
    Object.assign(P, { last, lastSku, n });
  } else if (P.kind === 'cs') {
    P.codes = new Map();
    let n = 0;
    fam.forEach(x => { const q = skpParse({ sku: x.sku, size: x.size }); if (!q || q.kind !== 'cs') return; n++; if (x.colour && !P.codes.has(x.colour.toLowerCase())) P.codes.set(x.colour.toLowerCase(), q.col); });
    P.n = n;
  }
  SKP.k = k; SKP.v = P;
  return P;
}
/** The prefix the Copy-from SKU gives ('' none): CPCRU-078-60120 → CPCRU; R-TBG-508 → RTBG (a new family's parent only); a SKU with no
 *  number in it (BLUE-RUG-A): none — our prefix. */
function skpPrefix() {
  const P = skpPattern();
  if (!P || P.kind === 'none') return '';
  return P.kind === 'run' ? P.stem.replace(/[^A-Za-z0-9]/g, '') : String(P.pfx || '');
}
/** A prefix typed in step 3 that is not the running-number family's own ('' none): typed wins — our rule with it (prefix + colour code
 *  + "-" + size) instead of the next running numbers. */
function skpPfxTyped() {
  const P = skpPattern(), t = ffLine(ffS().prefix).replace(/-+$/, '');
  return P && P.kind === 'run' && t && t.toUpperCase() !== skpPrefix().toUpperCase() ? t : '';
}
/** OUR size's code, written the way the Copy-from SKU writes its own size. */
function skpSizeOf(P, size) {
  const z = ffLine(size);
  if (!z) return '';
  const rc = ffRoundCodeOf(z);
  if (rc) {
    if (P && P.sz && P.sz.round === 'suf') return String(ffSizeNums(z)[0]).replace(/\.0+$/, '').replace('.', '') + P.sz.suf;
    return rc;
  }
  const nums = ffSizeNums(z);
  if (!nums.length) return '';
  return P && P.sz && P.sz.rule ? ffSizeCodeBy(nums, P.sz.rule) : ffSizeCode(z, ffPt());
}
/** A child's SKU built like the Copy-from SKU: prefix + OUR colour code + "-" + OUR size ('' when the colour has no code). c: { colour, code } */
function skpSku(P, c, size) {
  const code = ffLine((c && c.code) || '') || (c && c.colour && P.codes ? P.codes.get(String(c.colour).toLowerCase()) || '' : '');
  if (c && c.colour && !code) return '';
  const pfx = (ffLine(ffS().prefix) || P.pfx || '').replace(/-+$/, '');
  const sz = skpSizeOf(P, size);
  return (code ? pfx + code + (sz ? '-' + sz : '') : pfx + sz).replace(/\s+/g, '');
}
/** The next running numbers, one per call: the same stem and width, never a number used (the family's, ours on both brands, `used`). */
function skpRunner(P, used) {
  let n = P.last;
  used = used || new Set();
  return () => {
    for (let guard = 0; guard < 100000; guard++) {
      n++;
      const sku = P.stem + String(n).padStart(P.w, '0'), k = ffSkuKey(sku);
      if (used.has(k) || P.famKeys.has(k) || ffTaken(sku)) continue;
      used.add(k);
      return sku;
    }
    return '';
  };
}
// "R-TBG-###" · "CPCRU{colour code}-{size}"
const skpLabel = P => (!P ? '' : P.kind === 'run' ? P.stem + '#'.repeat(P.w) : P.kind === 'cs' ? `${(ffLine(ffS().prefix) || P.pfx).replace(/-+$/, '')}{colour code}-{size}` : '');
/** How the size is written, in words: "60x120 → 60120". */
function skpSizeWords(P) {
  if (!P || !P.tail) return '';
  const z = P.exSize ? (typeof ffSizeShort === 'function' ? ffSizeShort(P.exSize) : P.exSize) : '';
  return z ? `its ${z} → ${P.tail}` : `as it ends: ${P.tail}`;
}
/** The line above step 3's SKUs: which rule the new SKUs follow, and what they are. */
function skpLineHtml(rows) {
  const kids = (rows || []).filter(r => !r.parent && !r.imp);
  if (!kids.length) return '';
  const P = skpPattern();
  const made = kids.filter(r => r.auto && r.sku).map(r => r.sku);
  const list = made.length <= 3 ? made.join(', ') : `${made[0]}, ${made[1]} … ${made[made.length - 1]}`;
  const typed = kids.length - made.length;
  const wins = typed > 0 && made.length ? ` <small class="muted">· ${typed} row${typed === 1 ? '' : 's'} typed (a typed SKU or a Starting SKU wins)</small>` : typed > 0 ? ' <small class="muted">· the rows\' SKUs are typed (yours win)</small>' : '';
  const news = made.length ? ` → new: <span class="ui-mono" data-ff-skpnew>${ffEsc(list)}</span>` : '';
  const pfx = ffLine(ffS().prefix) || ffPrefixOf();
  if (!P) return `<div class="ff-skp" data-ff-skp="rule"><b>SKUs:</b> our rule — prefix ${ffEsc(pfx || '(none)')} + colour code + “-” + size <small class="muted">(no Copy-from SKU${CL.mode === 'new' ? ' — a Reference ASIN gives one' : ''})</small>${news}${wins}</div>`;
  const was = P.from === 'ref' ? 'the Reference ASIN\'s SKU ' : '';
  if (P.kind === 'run' && skpPfxTyped()) {
    return `<div class="ff-skp" data-ff-skp="typed"><b>Built like ${was}<span class="ui-mono">${ffEsc(P.ex)}</span>?</b> <small class="muted">— a running number (${ffEsc(skpLabel(P))}), but the prefix you typed wins: our rule — ${ffEsc(skpPfxTyped())} + colour code + “-” + size (clear the prefix to continue ${ffEsc(P.lastSku)})</small>${news}${wins}</div>`;
  }
  if (P.kind === 'run') {
    return `<div class="ff-skp" data-ff-skp="run"><b>Built like ${was}<span class="ui-mono">${ffEsc(P.ex)}</span></b> <small class="muted">— a running number in the family's form: <span class="ui-mono">${ffEsc(skpLabel(P))}</span> (last ${ffEsc(P.lastSku)}${P.of ? `; ${P.n} of ${P.of} children` : ''})</small>${news}${wins}</div>`;
  }
  if (P.kind === 'cs') {
    return `<div class="ff-skp" data-ff-skp="cs"><b>Built like ${was}<span class="ui-mono">${ffEsc(P.ex)}</span></b> <small class="muted">— prefix ${ffEsc((ffLine(ffS().prefix) || P.pfx).replace(/-+$/, ''))} + our colour code + “-” + the size the way it writes ${ffEsc(skpSizeWords(P))} · the dash rule: no “-” after the prefix</small>${news}${wins}</div>`;
  }
  return `<div class="ff-skp" data-ff-skp="none"><b>Built like ${was}<span class="ui-mono">${ffEsc(P.ex)}</span>:</b> <small class="muted">no colour code + size or running number in it — our rule: prefix ${ffEsc(pfx || '(none)')} + colour code + “-” + size</small>${news}${wins}</div>`;
}
