/* ================= LISTING · CREATE LISTING — COLOUR + SIZE BLOCKS (11 Dec 2026, Vansh's spec) =================
 * Step 2, under Colour(s) / Size(s): a switch
 *   • "All combinations" — every colour in every size (as before);
 *   • "Pick sizes per colour" — BLOCKS: a block = one colour (or colours sharing the same sizes), + the sizes it comes in (chips from
 *     the sizes typed, or a new one typed there — it joins the Size(s) box), optional price and qty. ↑ ↓ reorder, ✕ removes. One block open at a time, the others one line
 *     ("White · 60x60 · 1 row"). Under each block its rows at once: colour · size → SKU (auto, Starting SKU, typed), clashes in red.
 *   The same colour + size in two blocks: one row (the first block's), a warning on the later one. A block with no colour or no size:
 *   not counted, said in it.
 * Step 3's rows (flat-file.js ffRows) = the blocks' rows in block order — then each block's colours, then its sizes in the order typed.
 * EXISTING LISTING / add children: the family's children Sellora holds (the listing cache under the parent SKU, Listing Health under the
 * parent ASIN, what Follow the family read, the copied SKU itself) are shown read only; a colour + size the family already has is never a
 * row again — in blocks AND in All combinations (greyed "already in the family").
 * (11 Dec 2026, 2nd, Vansh) ONE COLOUR PER BLOCK: Block N = the Nth colour typed at the top (shown as a label, not a choice); "+ share these
 * sizes with another colour" adds a colour that has no block of its own. Every block shows ALL sizes as chips, none ticked (the only size
 * when one is typed); a click changes only its own block. "+ Add block" = the next colour with no block — when every colour has one it says
 * so. A colour typed at the top later gets its own block; one taken out leaves its block (an empty block goes, with a note); a colour
 * renamed (one out + one in at once, as while typing) keeps its block and ticks (bkSync, from cwSync).
 * Typed SKUs ("Your own SKUs", line N = row N) follow their colour + size whenever blocks change (bkEdit).
 * (14 Dec 2026) A SET IS ITS OWN SIZE: "Set of 2" and "Set of 4" (or 20x20 Set of 4 and 20x20 Set of 6) are two sizes everywhere a size is
 * compared — the family's children skipped, the same pair in two blocks, the family's measurements by size, the sizes we sell in the text;
 * 60x90 = 90x60 stays one size. A size's key is its size + "#" + its set's count (bkZKey); a count known on one side only never makes two
 * sizes (bkZSame): the family's 20x20 with no count in its size or title is the same as our 20x20 Set of 4.
 * Nothing is sent anywhere. Every name starts with bk / BK. */

const bkCKey = c => ffLine(c).toLowerCase();
// (14 Dec 2026) a set's count in a size: "Set of 4", "(Pack of 2)", "2 Pack", "4 Pcs", "4 Pieces" → 4 (0: none, and 1 is one item)
const BK_SET_RE = /\(\s*(?:set|pack)\s+of\s+(\d+)\s*\)|\b(?:set|pack)\s+of\s+(\d+)\b|\b(\d+)\s*-?\s*(?:pack|pk|pcs?|pieces?)\b/i;
const bkSetIn = z => { const m = String(z || '').match(BK_SET_RE); const n = m ? Number(m[1] || m[2] || m[3]) : 0; return n > 1 ? n : 0; };
// …in a title: not a set that comes WITH the product ("Tablecloth with Set of 4 Napkins")
const bkSetInTitle = t => { const m = String(t || '').match(/(?<!\b(?:with|and|plus|includes?|including)\s+(?:a\s+)?)\b(?:set|pack)\s+of\s+(\d+)\b/i); const n = m ? Number(m[1]) : 0; return n > 1 ? n : 0; };
// a size without its set's words: "20x20 (Set of 4)" → "20x20", "Set of 2" → ""
const bkSetOff = z => ffLine(String(z || '').replace(new RegExp(BK_SET_RE.source, 'gi'), ' ').replace(/\(\s*\)/g, ' ').replace(/[\s,;–-]+$/, ''));
// a size's key: its numbers smaller first (+ r when round) — 80x120 = 120x80 = "120x80 Inch"; a size with another unit (cm, oz…) as text;
// + "#" + its set's count (the size's own, else n): "Set of 2" → "#2", "20x20 (Set of 4)" → "20x20#4"
function bkZKey(z, n) {
  const raw = ffLine(ffValOf(z)), t = bkSetOff(raw), c = bkSetIn(raw) || (Number(n) > 1 ? Number(n) : 0), set = c ? '#' + c : '';
  if (!t) return set;
  if (/\b(cm|mm|ft|feet|oz|ml|lb)\b/i.test(t)) return t.toLowerCase().replace(/\s+/g, ' ') + set;
  const nums = ffNums(t);
  if (!nums.length) return t.toLowerCase().replace(/\s+/g, ' ') + set;
  const round = /\b(?:round|dia(?:meter)?)\b|Ø/i.test(t) || (nums.length === 1 && !/\bsquare\b/i.test(t));
  return nums.slice().sort((a, b) => a - b).join('x') + (round ? 'r' : '') + set;
}
// a key's size and its set's count; two keys are ONE size when the sizes match and the counts do — a count known on one side only matches
const bkZCore = k => String(k || '').replace(/#\d+$/, '');
const bkZCnt = k => { const m = String(k || '').match(/#(\d+)$/); return m ? Number(m[1]) : 0; };
const bkZSame = (a, b) => bkZCore(a) === bkZCore(b) && (!bkZCnt(a) || !bkZCnt(b) || bkZCnt(a) === bkZCnt(b));
const bkFk = (colour, size, n) => bkCKey(ffValOf(colour)) + '|' + bkZKey(size, n);
/** The family's child of this colour + size line (step 2's line: its set's count read as ffItem does) — null none. A child whose count is not
 *  known (no "Set of N" in its size or its title) is the same as a line of that size with any count, and the other way round. */
function bkFamHit(fam, colour, line) {
  if (!fam || !fam.size) return null;
  const it = typeof ffItem === 'function' ? ffItem(line) : { z: line, n: 0 };
  const fk = bkFk(colour, it.z, it.n);
  if (fam.has(fk)) return fam.get(fk);
  const ck = bkCKey(ffValOf(colour)) + '|', zk = fk.slice(ck.length);
  for (const [k, m] of fam) if (k.startsWith(ck) && bkZSame(k.slice(ck.length), zk)) return m;
  return null;
}
const bkEsc = s => ffEsc(s);
// the switch: blocks only for colours × sizes typed (not one SKU, not rows from the stock file)
const bkOn = () => { const s = ffS(); return !!s.bkOn && !CL.oneSku && !(typeof sfRows === 'function' && sfRows().length); };
// the sizes typed, each once (as the rows have them: our textiles by ffSizes, any other product as typed)
const bkSizesAll = () => { const s = ffS(); return ffTextile() ? ffSizes(s.sizes) : [...new Set(String(s.sizes || '').split(/\n|;/).map(x => ffLine(x)).filter(Boolean))]; };
const bkNew = s => { s.bkSeq = (Number(s.bkSeq) || 0) + 1; return { id: s.bkSeq, colours: [], sizes: [], price: '', qty: '' }; };

/* ----- the family (Existing listing): every child Sellora holds → Map(colour|size → { sku, colour, size }) ----- */
const BK_FAM = { k: '', v: new Map() };
function bkFamKey() {
  if (CL.mode === 'new' || !CL.cloned) return '';
  const b = CL.brand;
  const hr = (typeof HEALTH !== 'undefined' && HEALTH[b] && HEALTH[b].rows) || [];
  const lm = typeof LM !== 'undefined' && LM.list && LM.list[b] && LM.list[b].size ? LM.list[b].size : 0;
  return JSON.stringify([b, CL.parentSku, CL.parentAsin, CL.cloned, CL.srcColour, CL.srcSize, typeof lmVersion === 'function' ? lmVersion() : 0, lm, hr.length, (CL.fyRead || []).length]);
}
function bkFamily() {
  const k = bkFamKey();
  if (!k) return new Map();
  if (BK_FAM.k === k) return BK_FAM.v;
  const b = CL.brand, ps = CL.parentSku, pa = CL.parentAsin, out = new Map();
  const add = (sku, colour, size, title) => {
    const c = ffLine(ffValOf(colour)), z = ffLine(ffValOf(size));
    if (!sku || (!c && !z)) return;
    // (14 Dec 2026) its set's count: its size's own ("Set of 2"), else its title's ("… Napkins 20x20 Inch Set of 4")
    const n = bkSetIn(z) || bkSetInTitle(ffValOf(title));
    const fk = bkFk(c, z, n);
    if (!out.has(fk)) out.set(fk, { sku: String(sku), colour: c, size: z, n });
  };
  const fromM = m => { if (m && m.sku && m.lvl !== 'parent') add(m.sku, (m.va || {}).color, (m.va || {}).size, m.t || (m.va || {}).item_name); };
  const get = sku => (typeof lmGet === 'function' ? lmGet(sku, b) : null);
  try {
    if (ps && typeof LM !== 'undefined' && LM.list && LM.list[b] && (typeof lmOk !== 'function' || lmOk(b))) LM.list[b].forEach((raw, sku) => { if (raw && raw.psku === ps) fromM(get(sku)); });
  } catch (e) { /* Listing Health's family next */ }
  if (pa) ((typeof HEALTH !== 'undefined' && HEALTH[b] && HEALTH[b].rows) || []).filter(r => r.parent === pa && r.sku).forEach(r => fromM(get(r.sku)));
  (CL.fyRead || []).forEach(fromM);
  // the copied SKU itself is one of the family (a listing alone too)
  const self = get(CL.cloned);
  if (self) fromM(self); else add(CL.cloned, CL.srcColour, CL.srcSize, CL.title);
  BK_FAM.k = k; BK_FAM.v = out;
  return out;
}

/* ----- the plan: the blocks → their rows (in order), duplicates, the family's, empty blocks ----- */
function bkPlan() {
  const s = ffS(), fam = bkFamily();
  let cols = ffColours(s.colours), zs = bkSizesAll();
  // a product without colours (or without sizes): the missing list counts as one blank value (as ffRows)
  const noC = !cols.length, noZ = !zs.length;
  if (noC) cols = [{ colour: '', code: '' }];
  if (noZ) zs = [''];
  const cBy = new Set(cols.map(c => bkCKey(c.colour))), zBy = new Set(zs.map(z => bkZKey(z)));
  const seen = new Map(), combos = [], blocks = [];
  (s.blocks || []).forEach((b, bi) => {
    const ck = new Set(b.colours || []), zk = new Set(b.sizes || []);
    const bc = noC ? cols : cols.filter(c => ck.has(bkCKey(c.colour)));
    const bz = noZ ? zs : zs.filter(z => zk.has(bkZKey(z)));
    const gone = { colours: [...ck].filter(k => !cBy.has(k)), sizes: [...zk].filter(k => !zBy.has(k)) };
    const empty = (noC && noZ) || (!bc.length && !bz.length) ? 'both' :!bc.length ? 'colour' : !bz.length ? 'size' : '';
    const info = { b, bi, colours: bc, sizes: bz, gone, empty, rows: [], dup: [], fam: [] };
    if (!empty) bc.forEach(c => bz.forEach(z => {
      const fk = bkFk(c.colour, z), hit = bkFamHit(fam, c.colour, z);
      if (hit) info.fam.push({ c, z, m: hit });
      else if (seen.has(fk)) info.dup.push({ c, z, at: seen.get(fk) });
      else { seen.set(fk, bi); const x = { c, z, bi, b, key: ffKey(c.colour, z) }; info.rows.push(x); combos.push(x); }
    }));
    blocks.push(info);
  });
  return { combos, blocks, fam, colours: noC ? [] : cols, sizes: noZ ? [] : zs };
}
// the colour + size pairs the family already has, skipped (step 2 and step 3 grey them): [{ c, z, m }] — ffRows keeps them
const bkSkipped = () => { if (typeof ffRows === 'function') ffRows(); return (FF.memo && FF.memo.skipped) || []; };
// the sizes the rows use, in the order typed (step 3's "Prices and stock")
function bkSizesUsed() {
  const used = new Set(ffRows().filter(r => !r.parent && !r.imp).map(r => bkZKey(r.zt != null ? r.zt : r.size)));
  return bkSizesAll().filter(z => used.has(bkZKey(z)));
}

/* ----- typed SKUs follow their colour + size (line N = row N) ----- */
function bkSkuMap() {
  const s = ffS(), lines = ffSkuLines(s.skus), m = new Map(), keys = new Set();
  FF.memo.k = '';
  ffRows().filter(r => !r.parent && !r.imp).forEach((r, i) => { keys.add(r.key); if (lines[i]) m.set(r.key, lines[i]); });
  return { m, keys };
}
function bkSkuPut(before) {
  const s = ffS();
  FF.memo.k = '';
  // a typed SKU of a row not shown now is kept (bkKept) and comes back with its row
  const kept = {};
  Object.entries(s.bkKept || {}).forEach(([k, v]) => { if (!before.keys.has(k)) kept[k] = v; });
  before.m.forEach((v, k) => { kept[k] = v; });
  const kids = ffRows().filter(r => !r.parent && !r.imp);
  if (!Object.keys(kept).length && !String(s.skus || '').trim()) return;
  const lines = kids.map(r => { const v = kept[r.key] || ''; delete kept[r.key]; return v; });
  s.bkKept = kept;
  s.skus = lines.join('\n').replace(/\n+$/, '');
  FF.memo.k = '';
}
/** Any change of the blocks or the switch: the typed SKUs stay with their colour + size; the rows, the draft. */
function bkEdit(fn) {
  const before = bkSkuMap();
  fn(ffS());
  bkSkuPut(before);
  FF.memo.k = '';
  if (typeof FF !== 'undefined') FF.checked = null;
  if (typeof ffDraftSoon === 'function') ffDraftSoon(); else if (typeof clDraftSoon === 'function') clDraftSoon();
}
const bkBlock = id => (ffS().blocks || []).find(b => String(b.id) === String(id)) || null;
// the colours typed that no block holds yet
function bkFree() {
  const s = ffS(), used = new Set((s.blocks || []).flatMap(b => b.colours || []));
  return ffColours(s.colours).filter(c => !used.has(bkCKey(c.colour)));
}
/** (11 Dec 2026, 2nd, Vansh) ONE COLOUR PER BLOCK: Block N = the Nth colour typed at the top. Turning blocks on: Block 1 = the first colour, no
 *  size ticked (the only size, when one size is typed); the other colours wait for "+ Add block". The colours known now are remembered
 *  (bkSeen): a colour typed at the top LATER gets its own block, one taken out at the top leaves its block (bkSync). */
function bkSetOn(on) {
  bkEdit(s => {
    s.bkOn = !!on;
    if (!on) return;
    if (!(s.blocks || []).length) {
      const b = bkNew(s), c = ffColours(s.colours)[0], all = bkSizesAll();
      if (c) b.colours = [bkCKey(c.colour)];
      b.sizes = all.length === 1 ? [bkZKey(all[0])] : [];
      s.blocks = [b];
      s.bkOpen = b.id;
      s.bkSeen = ffColours(s.colours).map(x => bkCKey(x.colour));
      s.bkLabels = Object.fromEntries(ffColours(s.colours).map(x => [bkCKey(x.colour), x.colour]));
      s.bkNote = '';
    } else bkSyncIn(s);
  });
}
/** "+ Add block": the next colour typed that has no block yet, no size ticked. Every colour has one → no block (false; the card says so). */
function bkAdd() {
  const c = bkFree()[0];
  if (!c) return false;
  bkEdit(s => {
    const b = bkNew(s);
    b.colours = [bkCKey(c.colour)];
    s.blocks = (s.blocks || []).concat([b]);
    s.bkOpen = b.id;
    s.bkShare = 0;
  });
  return true;
}
function bkDel(id) { bkEdit(s => { s.blocks = (s.blocks || []).filter(b => String(b.id) !== String(id)); if (String(s.bkOpen) === String(id)) s.bkOpen = s.blocks.length ? s.blocks[0].id : 0; }); }
function bkMove(id, d) {
  bkEdit(s => {
    const l = s.blocks || [], i = l.findIndex(b => String(b.id) === String(id)), j = i + d;
    if (i < 0 || j < 0 || j >= l.length) return;
    [l[i], l[j]] = [l[j], l[i]];
  });
}
/** A size chip, or a shared colour: only THIS block's list changes. A colour is added only when no other block holds it; a block keeps
 *  at least one colour. */
function bkToggle(id, kind, key) {
  bkEdit(s => {
    const b = bkBlock(id);
    if (!b) return;
    if (kind === 'c') {
      const i = b.colours.indexOf(key);
      if (i >= 0) { if (b.colours.length > 1) b.colours.splice(i, 1); return; }
      if ((s.blocks || []).some(x => x !== b && (x.colours || []).includes(key))) return;
      if (!ffColours(s.colours).some(c => bkCKey(c.colour) === key)) return;
      b.colours.push(key);
      return;
    }
    const i = b.sizes.indexOf(key);
    if (i >= 0) b.sizes.splice(i, 1); else b.sizes.push(key);
  });
}
function bkAllSizes(id) {
  bkEdit(() => { const b = bkBlock(id); if (!b) return; const all = bkSizesAll().map(z => bkZKey(z)); b.sizes = b.sizes.length === all.length && all.every(k => b.sizes.includes(k)) ? [] : all; });
}
/** The colours at the top changed (cwSync): one taken out and one typed at once is the same colour renamed ("Gren" → "Green": its block and
 *  ticks stay); a colour typed later → its own block (no size ticked); a colour taken out → out of its block, and a block left with no colour
 *  goes (said: "Blue was taken out at the top — its block was removed"). Only while blocks are on. → true when anything changed. */
function bkSyncIn(s) {
  const cols = ffColours(s.colours), now = cols.map(c => bkCKey(c.colour)), nowSet = new Set(now);
  // each colour's name as typed in full (deleting "Blue" letter by letter still says "Blue was taken out")
  const lab = s.bkLabels = Object.assign({}, s.bkLabels || {});
  cols.forEach(c => { const k = bkCKey(c.colour); if (!lab[k]) lab[k] = c.colour; });
  const seen = new Set(s.bkSeen || []);
  (s.blocks || []).forEach(b => (b.colours || []).forEach(k => seen.add(k)));
  const added = now.filter(k => !seen.has(k)), removed = [...seen].filter(k => !nowSet.has(k));
  let changed = false;
  if (added.length === 1 && removed.length === 1) {
    if (removed[0].startsWith(added[0]) && lab[removed[0]]) lab[added[0]] = lab[removed[0]];
    else { const c = cols.find(x => bkCKey(x.colour) === added[0]); if (c) lab[added[0]] = c.colour; }
    (s.blocks || []).forEach(b => { b.colours = (b.colours || []).map(k => { if (k === removed[0]) { changed = true; return added[0]; } return k; }); });
    if (!changed && !(s.blocks || []).some(b => b.colours.includes(added[0]))) { const b = bkNew(s); b.colours = [added[0]]; s.blocks.push(b); s.bkOpen = b.id; changed = true; }
  } else {
    const gone = [];
    removed.forEach(k => (s.blocks || []).forEach(b => { const i = (b.colours || []).indexOf(k); if (i >= 0) { b.colours.splice(i, 1); changed = true; if (!b.colours.length) gone.push(k); } }));
    if (gone.length) {
      s.blocks = s.blocks.filter(b => (b.colours || []).length);
      if (!s.blocks.some(b => String(b.id) === String(s.bkOpen))) s.bkOpen = s.blocks.length ? s.blocks[0].id : 0;
      s.bkNote = `${gone.map(k => lab[k] || bkCName(k)).join(', ')} ${gone.length === 1 ? 'was' : 'were'} taken out at the top — ${gone.length === 1 ? 'its block was' : 'their blocks were'} removed`;
    }
    added.forEach(k => { if ((s.blocks || []).some(b => b.colours.includes(k))) return; const b = bkNew(s); b.colours = [k]; s.blocks = (s.blocks || []).concat([b]); s.bkOpen = b.id; changed = true; });   // open, ready for its sizes
  }
  s.bkSeen = now;
  return changed;
}
function bkSync() {
  const s = ffS();
  if (!s.bkOn || !(s.blocks || []).length) return false;
  const now = ffColours(s.colours).map(c => bkCKey(c.colour)).join('|');
  if (now === (s.bkSeen || []).join('|') && (s.blocks || []).every(b => (b.colours || []).every(k => (s.bkSeen || []).includes(k)))) return false;
  let ch = false;
  bkEdit(x => { ch = bkSyncIn(x); });
  return ch;
}
/** A size typed in a block: it joins step 2's Size(s) box (if not there yet) and THIS block. (Colours are typed at the top.) */
function bkAddTyped(id, kind, text) {
  const v = ffLine(text);
  if (!v || !bkBlock(id) || kind !== 'z') return false;
  const wb = typeof cwWb === 'function' ? cwWb() : null;
  bkEdit(() => {
    const b = bkBlock(id), key = bkZKey(v);
    if (!key) return;
    if (!bkSizesAll().some(z => bkZKey(z) === key)) {
      if (wb) { wb.sizes = String(wb.sizes || '').replace(/\s+$/, '') + (String(wb.sizes || '').trim() ? '\n' : '') + v; if (typeof cwSync === 'function') cwSync(); }
      else ffS().sizes = String(ffS().sizes || '').replace(/\s+$/, '') + '\n' + v;
    }
    if (!b.sizes.includes(key)) b.sizes.push(key);
  });
  return true;
}
function bkSet(id, k, v) { const b = bkBlock(id); if (!b || !['price', 'qty'].includes(k)) return; b[k] = String(v == null ? '' : v); FF.memo.k = ''; if (typeof ffDraftSoon === 'function') ffDraftSoon(); }

/* ----- the card (step 2) ----- */
const bkPlural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const bkCName = k => (typeof lrCaps === 'function' ? lrCaps(k) : k);
const bkPair = (c, z) => [c && c.colour, z ? ffSizeText(z) : ''].filter(Boolean).join(' · ');
function bkList(l, max) { max = max || 3; return l.length <= max ? l.join(', ') : `${l.slice(0, max).join(', ')} +${l.length - max}`; }
// one row's SKU and its clash, from step 3's rows
function bkRowHtml(x, byKey, kids) {
  const r = byKey.get(x.key);
  const name = bkEsc(bkPair(x.c, x.z) || 'row');
  if (!r) return `<li>${name}</li>`;
  let st = '';
  if (r.noCode) st = `<span class="err">add the colour code (e.g. ${bkEsc(r.colour)} = 305)</span>`;
  else if (!r.sku) st = '<span class="cw-fill">no SKU yet — Prefix in step 3</span>';
  else {
    st = `<span class="ui-mono">${bkEsc(r.sku)}</span>${r.auto ? ' <small class="muted">auto</small>' : ''}`;
    if (r.taken) st += ` <span class="err" data-bk-clash>✕ already a listing of ours</span>`;
    else if (r.dup) {
      const o = kids.find(k => k !== r && k.sku && ffSkuKey(k.sku) === ffSkuKey(r.sku));     // RTC-101-6060 = RTC101-6060
      st += ` <span class="err" data-bk-clash>✕ the same SKU as ${o && o.block != null && o.block !== r.block ? `block ${o.block + 1} (${bkEsc(bkPair({ colour: o.colour }, o.size))})` : o ? bkEsc(bkPair({ colour: o.colour }, o.size)) : 'another row'}</span>`;
    }
  }
  return `<li${r.taken || r.dup || r.noCode ? ' class="is-bad"' : ''}>${name} → ${st}</li>`;
}
function bkFamHtml(fam) {
  if (!fam.size) return '';
  const l = [...fam.values()].sort((a, b) => a.sku.localeCompare(b.sku));
  return `<details class="bk-fam" data-bk-fam${l.length <= 8 ? ' open' : ''}><summary>Already in the family (${l.length}) <small class="muted">read only — a colour + size here is never made again</small></summary>`
    + `<ul>${l.slice(0, 60).map(m => `<li>${bkEsc([m.colour, m.size].filter(Boolean).join(' · ') || '—')} → <span class="ui-mono">${bkEsc(m.sku)}</span></li>`).join('')}${l.length > 60 ? `<li>… and ${l.length - 60} more</li>` : ''}</ul></details>`;
}
const bkSkipHtml = (l, where) => (l.length ? `<div class="bk-skip" data-bk-skip>${where || ''}Skipped — already in the family: ${l.slice(0, 12).map(x => `<span>${bkEsc(bkPair(x.c, x.z))} <span class="ui-mono">(${bkEsc(x.m.sku)})</span></span>`).join(', ')}${l.length > 12 ? ` … and ${l.length - 12} more` : ''}</div>` : '');
function bkBlockHtml(info, n, plan, byKey, kids) {
  const s = ffS(), b = info.b, open = String(s.bkOpen) === String(b.id);
  const sum = `${info.colours.filter(c => c.colour).length ? bkEsc(bkList(info.colours.map(c => c.colour))) : '<i>no colour</i>'} · ${info.sizes.filter(Boolean).length ? bkEsc(bkList(info.sizes.map(ffSizeText))) : '<i>no size</i>'} · ${bkPlural(info.rows.length, 'row')}${info.fam.length ? ` · ${info.fam.length} already in the family` : ''}`;
  const warn = info.empty || info.dup.length || info.rows.some(x => { const r = byKey.get(x.key); return r && (r.taken || r.dup || r.noCode); });
  const tools = `<span class="bk-tools"><button type="button" class="ghost im-b" data-bk="up" data-bk-i="${b.id}" title="Move up"${n ? '' : ' disabled'}>↑</button><button type="button" class="ghost im-b" data-bk="down" data-bk-i="${b.id}" title="Move down"${n < plan.blocks.length - 1 ? '' : ' disabled'}>↓</button><button type="button" class="ghost im-b" data-bk="del" data-bk-i="${b.id}" title="Remove this block">✕</button></span>`;
  const head = `<div class="bk-bh"><button type="button" class="bk-open" data-bk="open" data-bk-i="${b.id}" aria-expanded="${open}"><b>Block ${n + 1}</b> <span class="bk-sum" data-bk-sum>${sum}</span>${warn ? ' <span class="ff-warn" title="Something to look at in this block">⚠</span>' : ''}</button>${tools}</div>`;
  if (!open) return `<div class="bk-block" data-bk-block="${b.id}">${head}</div>`;
  const cols = plan.colours, zs = plan.sizes;
  const chip = (kind, key, label, on) => `<button type="button" class="bk-chip${on ? ' is-on' : ''}" data-bk="${kind}" data-bk-i="${b.id}" data-bk-k="${bkEsc(key)}" aria-pressed="${on}">${on ? '✓ ' : ''}${bkEsc(label)}</button>`;
  const newBox = (kind, ph) => `<span class="bk-new"><input data-bk-new="${kind}" data-bk-i="${b.id}" placeholder="${bkEsc(ph)}"><button type="button" class="ghost im-b" data-bk="new${kind}" data-bk-i="${b.id}">Add</button></span>`;
  const share = bkFree();
  const notes = [];
  if (info.empty) notes.push(`<div class="bk-note ff-warn" data-bk-empty>Not counted — ${info.empty === 'both' ? 'pick a colour and a size' : info.empty === 'colour' ? 'pick a colour' : 'pick a size'}</div>`);
  if (info.gone.colours.length || info.gone.sizes.length) notes.push(`<div class="bk-note muted" data-bk-gone>No longer in step 2's boxes: ${bkEsc(info.gone.colours.map(bkCName).concat(info.gone.sizes).join(', '))} — left out</div>`);
  info.dup.forEach(d => notes.push(`<div class="bk-note ff-warn" data-bk-dup>⚠ ${bkEsc(bkPair(d.c, d.z))} is already in block ${d.at + 1} — one row only (block ${d.at + 1}'s)</div>`));
  return `<div class="bk-block is-open" data-bk-block="${b.id}">${head}`
    // (11 Dec 2026, 2nd) the block's own colour as a label; "+ share these sizes with another colour" → only colours no other block holds
    + (cols.length ? `<div class="bk-sub">Colour</div><div class="bk-chips" data-bk-colours>${info.colours.map(c => `<span class="bk-col" data-bk-col="${bkEsc(bkCKey(c.colour))}"><b>${bkEsc(c.colour)}</b>${info.colours.length > 1 ? `<button type="button" class="bk-colx" data-bk="c" data-bk-i="${b.id}" data-bk-k="${bkEsc(bkCKey(c.colour))}" title="Take ${bkEsc(c.colour)} out of this block">✕</button>` : ''}</span>`).join('')}`
      + (share.length ? (String(s.bkShare) === String(b.id) ? `<span class="bk-sharel" data-bk-sharelist><small class="muted">the same sizes for:</small> ${share.map(c => chip('c', bkCKey(c.colour), c.colour, false)).join('')}<button type="button" class="cw-link" data-bk="share" data-bk-i="${b.id}">done</button></span>`
        : `<button type="button" class="cw-link bk-share" data-bk="share" data-bk-i="${b.id}">+ share these sizes with another colour</button>`) : '') + '</div>'
      : '<div class="bk-sub">Colour <small class="muted">none typed — sizes only</small></div>')
    + `<div class="bk-sub">Sizes it comes in${zs.length ? ` <button type="button" class="cw-link" data-bk="zall" data-bk-i="${b.id}">${b.sizes.length >= zs.length ? 'none' : 'all sizes'}</button>` : ''}</div><div class="bk-chips">${zs.map(z => chip('z', bkZKey(z), ffSizeText(z), b.sizes.includes(bkZKey(z)))).join('')}${newBox('z', 'new size, e.g. 60x150')}</div>`
    + `<div class="bk-pq"><label>Price (US $) <input data-bk-in="price" data-bk-i="${b.id}" value="${bkEsc(b.price || '')}" placeholder="optional"></label><label>Qty <input data-bk-in="qty" data-bk-i="${b.id}" value="${bkEsc(b.qty || '')}" placeholder="optional"></label><small class="muted">optional — empty: the price per size and the stock of step 3</small></div>`
    + notes.join('')
    + (info.rows.length || info.fam.length ? `<ol class="bk-rows" data-bk-rows>${info.rows.map(x => bkRowHtml(x, byKey, kids)).join('')}${info.fam.map(x => `<li class="is-fam" data-bk-famrow>${bkEsc(bkPair(x.c, x.z))} → already in the family <span class="ui-mono">(${bkEsc(x.m.sku)})</span> — skipped</li>`).join('')}</ol>` : '')
    + '</div>';
}
/** Step 2's "Colour + size" card. */
function bkCardHtml() {
  if (CL.oneSku || (typeof sfRows === 'function' && sfRows().length)) return '';
  if (bkOn()) bkSync();                                // a colour typed / taken out at the top since the last draw
  const s = ffS(), on = bkOn(), fam = bkFamily();
  const rows = ffRows(), kids = rows.filter(r => !r.parent && !r.imp), byKey = new Map(kids.map(r => [r.key, r]));
  const sw = `<div class="seg sp-switch bk-switch" role="group" aria-label="Colour + size">`
    + [['all', 'All combinations', 'every colour in every size'], ['blocks', 'Pick sizes per colour', 'blocks — a colour and the sizes it comes in']].map(([v, t, sub]) => `<button type="button" class="segbtn${(v === 'blocks') === on ? ' on' : ''}" data-bk="mode" data-bk-v="${v}" aria-pressed="${(v === 'blocks') === on}">${t}<small>${sub}</small></button>`).join('') + '</div>';
  const skipped = bkSkipped();
  let body = '';
  if (!on) {
    const nc = ffColours(s.colours).length, nz = bkSizesAll().length;
    body = `<div class="cw-help muted" data-bk-total>${nc && nz ? `${bkPlural(nc, 'colour')} × ${bkPlural(nz, 'size')} = ${bkPlural(kids.length, 'row')}${skipped.length ? ` (${skipped.length} already in the family)` : ''}` : 'Type the colours and sizes above — every colour in every size'}</div>` + bkSkipHtml(skipped);
  } else {
    const plan = bkPlan(), free = bkFree();
    body = (s.bkNote ? `<div class="cw-help ff-warn" data-bk-note>${bkEsc(s.bkNote)}</div>` : '') + plan.blocks.map((info, n) => bkBlockHtml(info, n, plan, byKey, kids)).join('')
      // (11 Dec 2026, 2nd) + Add block: the next colour with no block; every colour has one → said, no empty block
      + `<div class="cw-row bk-foot"><button type="button" class="${free.length ? 'sp-main' : 'ghost im-b'}" data-bk="add" style="width:auto;padding:4px 14px"${free.length ? ` title="A block for ${bkEsc(free[0].colour)}"` : ' disabled'}>+ Add block${free.length ? ` — ${bkEsc(free[0].colour)}` : ''}</button>${free.length || !plan.colours.length ? '' : '<small class="muted" data-bk-allused>Every colour has a block</small>'}`
      + `<span class="muted" data-bk-total>${bkPlural(plan.combos.length, 'row')} from ${bkPlural(plan.blocks.filter(x => x.rows.length).length, 'block')}${plan.blocks.some(x => x.empty) ? ` · ${plan.blocks.filter(x => x.empty).length} not counted` : ''}</span></div>`
      + (free.length && plan.colours.length ? `<div class="cw-help ff-warn" data-bk-free>Not in a block yet: ${bkEsc(bkList(free.map(c => c.colour), 6))} — no rows for ${free.length === 1 ? 'it' : 'them'} (+ Add block)</div>` : '')
      + (!plan.blocks.length ? '<div class="cw-help muted">No blocks — + Add block</div>' : '');
  }
  return `<div class="cw-card bk-card" data-bk-card><div class="cw-h">Colour + size <small class="muted">does every colour come in every size?</small></div>${sw}${bkFamHtml(fam)}${body}</div>`;
}

/* ----- clicks and typing ----- */
function bkClick(el) {
  const d = el.dataset, act = d.bk, id = d.bkI;
  ffS().bkNote = '';                                            // a note ("Blue was taken out …") is said once
  if (act === 'mode') bkSetOn(d.bkV === 'blocks');
  else if (act === 'add') bkAdd();
  else if (act === 'del') bkDel(id);
  else if (act === 'up' || act === 'down') bkMove(id, act === 'up' ? -1 : 1);
  else if (act === 'open') { const s = ffS(); s.bkOpen = String(s.bkOpen) === String(id) ? 0 : Number(id); }
  else if (act === 'c' || act === 'z') bkToggle(id, act, d.bkK);
  else if (act === 'zall') bkAllSizes(id);
  else if (act === 'share') { const s = ffS(); s.bkShare = String(s.bkShare) === String(id) ? 0 : Number(id); }
  else if (act === 'newc' || act === 'newz') {
    const box = typeof document !== 'undefined' && document.querySelector ? document.querySelector(`[data-bk-new="${act.slice(3)}"][data-bk-i="${id}"]`) : null;
    if (!bkAddTyped(id, act.slice(3), box ? box.value : d.bkV || '')) return null;
  } else return null;
  return typeof clDraw === 'function' ? clDraw() : null;
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('click', e => { const el = e.target && e.target.closest ? e.target.closest('[data-bk]') : null; if (el && !el.disabled) bkClick(el); });
  document.addEventListener('input', e => { const t = e.target; if (t && t.dataset && t.dataset.bkIn !== undefined) bkSet(t.dataset.bkI, t.dataset.bkIn, t.value); });
  document.addEventListener('keydown', e => {
    const t = e.target;
    if (e.key !== 'Enter' || !t || !t.dataset || t.dataset.bkNew === undefined) return;
    e.preventDefault();
    if (bkAddTyped(t.dataset.bkI, t.dataset.bkNew, t.value) && typeof clDraw === 'function') {
      clDraw();
      const n = document.querySelector(`[data-bk-new="${t.dataset.bkNew}"][data-bk-i="${t.dataset.bkI}"]`);
      if (n && n.focus) n.focus();
    }
  });
}
