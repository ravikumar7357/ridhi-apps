/* ============================================================================================
 * NEW SKUs CONTINUE THE FAMILY'S OWN PATTERN (12 Dec 2026, 3rd) — Create Listing → Existing listing, every category, both brands.
 * The family's children (family-parent.js fpKids: the listing cache, Listing Health, the reads; colour-blocks.js bkFamily) show how the
 * family writes its SKUs:
 *   • a running number — R-TBG-506, R-TBG-507, R-TBG-508 → "R-TBG-###": new rows get the next numbers in row order, the same width
 *     (R-TBG-509 …), skipping every number already used (the family's, every SKU of ours on both brands, the file's own rows);
 *   • prefix-colour-size — RTC-305-6060, RTC-305-6090 (the end of each SKU is its size's code): new rows get the family's prefix and form
 *     with their colour code and size;
 *   • none of these: our automatic SKUs (prefix + colour code + size), said so.
 * Inside an existing family its own form stays (R-TBG-509 keeps its dash; RTC-148-… is not turned into RTC148-…): the "no dash after the
 * prefix" rule (flat-file.js ffSkuNew) is for NEW families and new listings only. A Starting SKU or a SKU typed in a row always wins.
 * Shown above the SKUs of step 3: "Family pattern: R-TBG-### (last R-TBG-508) → new: R-TBG-509 …". Step 2's single SKU (create-listing.js
 * clSkuSuggest) uses the same pattern. Nothing is sent to Amazon.
 * Every name starts with skp / SKP.
 * ============================================================================================ */
const SKP = { k: null, v: null };
// what the pattern depends on (the family, its reads, the product type)
const skpKey = () => JSON.stringify([typeof bkFamKey === 'function' ? bkFamKey() : '', typeof fpLive === 'function' && fpLive() ? fpLive().sku : '', typeof FP !== 'undefined' ? FP.ver : 0, CL.pt || '', CL.mode || '', !!CL.newFamily]);
/** The family's children: [{ sku, size, colour }] — Existing listing only (a new listing has no family). */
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
/** In an existing family (its parent is ours, or two or more of its children are known): its SKU form is kept. */
const skpInFamily = () => !!(typeof CL !== 'undefined' && CL && CL.mode !== 'new' && !CL.newFamily && CL.cloned
  && ((typeof fpLive === 'function' && fpLive()) || skpFamily().length >= 2));
// the size's code at the end of a SKU, as the SKU writes it ('' none): 6060 / 9060 / 6R / 60150 …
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
  return '';
}
/** How the family writes its SKUs → { kind: 'run', stem, w, last, lastSku } | { kind: 'cs', pfx, sep1, sep2, ex, codes } | { kind: 'none' }
 *  (+ n: the children that follow it, of: the children with a SKU, skus). */
function skpDetect(fam) {
  const kids = (fam || []).filter(x => x && x.sku);
  const base = { n: 0, of: kids.length, skus: kids.map(x => x.sku) };
  if (kids.length < 2) return Object.assign(base, { kind: 'none' });
  // prefix-colour-size: the end of most SKUs is their own size's code
  const cs = [];
  kids.forEach(x => { const code = skpSizeEnd(x.sku, x.size); if (code) cs.push({ x, code }); });
  if (cs.length >= 2 && cs.length / kids.length >= 0.6) {
    const forms = new Map(), codes = new Map();
    cs.forEach(({ x, code }) => {
      const head = x.sku.slice(0, -code.length), sep2 = /-$/.test(head) ? '-' : '', core = sep2 ? head.slice(0, -1) : head;
      const m = core.match(/^([A-Za-z]+)(-?)([A-Za-z0-9]+)$/);
      if (!m) return;
      const k = [m[1].toUpperCase(), m[2], sep2].join('|'), f = forms.get(k) || { pfx: m[1], sep1: m[2], sep2, n: 0, ex: x.sku };
      f.n++;
      forms.set(k, f);
      if (x.colour && !codes.has(x.colour.toLowerCase())) codes.set(x.colour.toLowerCase(), m[3]);
    });
    const top = [...forms.values()].sort((a, b) => b.n - a.n)[0];
    if (top && top.n >= 2) return Object.assign(base, { kind: 'cs', pfx: top.pfx, sep1: top.sep1, sep2: top.sep2, ex: top.ex, codes, n: top.n });
  }
  // a running number: one stem, a number at the end, each number once
  const groups = new Map();
  kids.forEach(x => {
    const m = x.sku.match(/^(.*?)(\d+)$/);
    if (!m || !/[A-Za-z]/.test(m[1])) return;
    const k = m[1].toUpperCase(), g = groups.get(k) || { stem: m[1], items: [] };
    g.items.push({ sku: x.sku, n: Number(m[2]), w: m[2].length });
    groups.set(k, g);
  });
  const g = [...groups.values()].sort((a, b) => b.items.length - a.items.length)[0];
  if (g && g.items.length >= 2 && g.items.length / kids.length >= 0.6 && new Set(g.items.map(i => i.n)).size === g.items.length) {
    const wc = new Map();
    g.items.forEach(i => wc.set(i.w, (wc.get(i.w) || 0) + 1));
    const w = [...wc.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
    const top = g.items.slice().sort((a, b) => b.n - a.n)[0];
    return Object.assign(base, { kind: 'run', stem: g.stem, w, last: top.n, lastSku: top.sku, n: g.items.length });
  }
  return Object.assign(base, { kind: 'none' });
}
/** The family's pattern (memoised) — null outside an existing family. */
function skpPattern() {
  if (!skpInFamily()) return null;
  const k = skpKey();
  if (SKP.k === k && SKP.v) return SKP.v;
  const fam = skpFamily(), P = skpDetect(fam);
  P.famKeys = new Set(fam.map(x => ffSkuKey(x.sku)));
  SKP.k = k; SKP.v = P;
  return P;
}
// "R-TBG-###" · "RTC-{colour code}-{size}"
const skpLabel = P => (!P ? '' : P.kind === 'run' ? P.stem + '#'.repeat(P.w) : P.kind === 'cs' ? `${P.pfx}${P.sep1}{colour code}${P.sep2}{size}` : '');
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
/** A prefix-colour-size family's SKU for a colour + size, in its own form ('' when the colour has no code). c: { colour, code } */
function skpCsSku(P, c, size) {
  const code = ffLine((c && c.code) || '') || (c && c.colour ? P.codes.get(String(c.colour).toLowerCase()) || '' : '');
  if (!code) return '';
  const typed = ffLine(ffS().prefix);
  const sz = ffRoundCodeOf(size || '') || ffSizeCode(size, ffPt());
  return [typed || P.pfx, P.sep1, code, sz ? P.sep2 + sz : ''].join('').replace(/\s+/g, '');
}
/** The line above step 3's SKUs: the family's pattern and what the new rows get. */
function skpLineHtml(rows) {
  const P = skpPattern();
  if (!P) return '';
  const kids = (rows || []).filter(r => !r.parent && !r.imp), made = kids.filter(r => r.autoBy === P.kind && r.sku).map(r => r.sku);
  const list = made.length <= 3 ? made.join(', ') : `${made[0]}, ${made[1]} … ${made[made.length - 1]}`;
  const typed = kids.length - made.length;
  const wins = typed > 0 && made.length ? ` <small class="muted">· ${typed} row${typed === 1 ? '' : 's'} typed (a typed SKU or a Starting SKU wins)</small>` : typed > 0 ? ' <small class="muted">· the rows\' SKUs are typed (yours win)</small>' : '';
  if (P.kind === 'none') {
    const ex = P.skus.slice(0, 3).join(', ') + (P.skus.length > 3 ? ' …' : '');
    return `<div class="ff-skp" data-ff-skp="none"><b>Family pattern:</b> none clear${ex ? ` in its SKUs (${ffEsc(ex)})` : ''} — our automatic SKUs (prefix + colour code + size)${made.length ? ` → new: <span class="ui-mono">${ffEsc(list)}</span>` : ''}${wins}</div>`;
  }
  const last = P.kind === 'run' ? `last ${P.lastSku}` : `e.g. ${P.ex}`;
  return `<div class="ff-skp" data-ff-skp="${P.kind}"><b>Family pattern:</b> <span class="ui-mono">${ffEsc(skpLabel(P))}</span> <small class="muted">(${ffEsc(last)}; ${P.n} of ${P.of} children)</small>`
    + (made.length ? ` → new: <span class="ui-mono" data-ff-skpnew>${ffEsc(list)}</span>` : '') + wins + '</div>';
}
