/* ================= LISTING · CREATE LISTING — FOLLOW THE FAMILY (2 Dec 2026) =================
 * Every new child of a family is written in ONE family format — its siblings' title shape, bullet headings (their exact text, style, order),
 * description structure, Item Highlights and search terms; only its own facts change (colour, size, shape, pattern, pack).
 *   1 LEARN (Existing listing tab): the children of the copied SKU's parent — the listing cache (by parent SKU and Listing Health's parent
 *     ASIN), else read from Amazon (?lfix=get, read-only). Per field the MAJORITY form ("6 of 7 children use this"); siblings that disagree
 *     are shown side by side, any of them can be picked as the model ("Use RTC305-12080 as the model"). The skeleton in plain words, the
 *     parts that change marked: Bullet 1  SIZE: {size} {shape} — …
 *   2 WRITE: Prepare writes from the model sibling — its text, with only the model's colour / size / shape swapped for the new child's (the
 *     same swap as every Create Listing row: listing-ai.js aiTitleAutoFix / aiTextSwap); every heading kept exactly (never added, removed,
 *     renamed or reordered unless "change family format" is ticked); another child's colour or size left in the text is flagged.
 *   3 AI: when the backend has the task (its status lists follow_family — ListingAI.gs, deployed by Umesh), ✨ asks follow_family with the
 *     skeleton, the model's text and this child's facts; an answer with other headings / order is REJECTED and our rules write it. Until
 *     then the usual AI tasks answer and any bullets with other headings are replaced by our rules' (the family's).
 *   4 NEW LISTING tab: the first child's chosen text is the family's format — every colour × size row is written from it ("All 4 rows follow
 *     the same format ✓"); a row's bullet heading changed → "Apply this heading to all rows?" (Yes = every row / No = only this row, flagged).
 *   5 STEP 3: per row "Family format ✓" or "⚠ differs: bullet 3 heading 'Includes' vs family 'INCLUDES:'", "Compare with siblings" (the row
 *     next to 1–2 siblings, headings aligned, the facts marked); Check rows warns (never blocks): another heading / order, a missing heading,
 *     another child's fact in the row.
 * 2 Dec 2026 follow-ups:
 *   • THE SWITCH "Follow the family format" (step 2): ON by default only when the parent has LIVE children (buyable, stock > 0); OFF =
 *     exactly the old behaviour (the copied SKU's own text, no family checks).
 *   • SEATING (tablecloths): a sentence that names seating ("six to eight people", "seats 6-8", "a 6-seater") gets the new size's number
 *     by the team's seating table (FY_SEATS_DEF, editable in the card, shared at history/fyseats); no rule → the seating left out (3 Dec 2026).
 *   • (2 Dec 2026) sizes are accepted as written: no "the family writes 80x120 — house style says 120x80" flag and no size fix of the
 *     whole family (it was "Fix the whole family"'s only fix: the button is gone).
 *   • WRONG PRODUCT: before a child is used as the model, its title / bullets / description / search terms are read for another product
 *     type's words (pillow, cushion, zipper, pillow insert in a tablecloth family; tablecloth, napkin in a pillow family — a group's own
 *     companions never count). The default model is the majority group's child without any; each one is flagged on the family card and
 *     in the new child ("Bullet 3 talks about pillow covers — wrong product"), with "Replace this sentence" (our rules' sentence for this
 *     product); step 3 says it per row and in Check rows (a warning). Only a sentence that describes THIS item as another product counts —
 *     a cross-sell mention after "pairs with / coordinating / matching / goes with / complements / also see / collection" never does; the
 *     card groups them: per product "3 children describe a pillow cover: …", then each sentence once ("Bullet 5 — same sentence in 310
 *     children", show children).
 * Every name starts with fy / FY. */

const FY_READ_MAX = 8;                 // siblings read from Amazon when the listing cache has none of them (read-only)
const FY_FACT_KEYS = ['colour', 'size', 'shape', 'pattern'];
let FY = { memo: { k: '', v: null } };

const fyEsc = s => String(s == null ? '' : s).replace(/[<>&"']/g, ch => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[ch]));
const fyBl = bl => (Array.isArray(bl) ? bl : []).map(x => String(x == null ? '' : x).trim()).filter(Boolean);
const fyHlOf = m => (Array.isArray(m && m.hl) ? m.hl.join(' ') : String((m && m.hl) || '')).trim();

/* ----- 1. A BULLET'S HEADING: "SIZE:", "Size –", "📏 SIZE |", "Hand block printed:" — its exact text, style and the sentence after it ----- */
// [symbols / emoji] WORDS [: | – — -] body — a dash only as " – " / "—" / "--"
// (5 Dec 2026) up to 7 words ("Great Value Multipurpose Tote Bags Set :", "Ideal for Birthdays & Special Occasions –"), a hyphen inside a word
// ("Spacious & Multi-Purpose Tote Bag –"), a number first ("100% Cotton Canvas:"), "--" ("CONVENIENT AND PORTABLE--"); 6–7 words only
// when written as a heading (Title Case / CAPS)
// (5 Dec 2026) up to 9 words, and a comma inside a CAPS heading ("AVAILABLE IN 40, 60 & 70 INCH SIZES –", our tree skirts' bullet 2)
const FY_HEAD_RE = /^([^\p{L}\p{N}]*?)((?:\p{N}+(?:\.\p{N}+)?%?\s+)?\p{L}[\p{L}\p{N}&'’/+.-]*(?: [\p{L}\p{N}&'’/+.,%-]+){0,8}?)(\s*[:|]\s*|\s*-{2,}\s*|\s+[-–—]\s+|\s*[–—]\s*)(?=\S)/u;
const FY_HEAD_SMALL = /^(?:for|and|&|of|the|a|an|with|in|to|or|on|at|by)$/i;
/** → { raw (the heading as written: "SIZE:"), word ("SIZE"), key ("size"), style: CAPS | Title | text, body } or null (no heading). */
function fyHead(b) {
  const s = String(b == null ? '' : b).replace(/^\s+/, '');
  const m = s.match(FY_HEAD_RE);
  if (!m) return null;
  const word = m[2], body = s.slice(m[0].length);
  if (body.length < 3) return null;
  const ws = word.split(' ').filter(Boolean), allCaps = word === word.toUpperCase() && /\p{Lu}/u.test(word);
  if (ws.length > 5 && !ws.every(w => FY_HEAD_SMALL.test(w) || /^[\p{Lu}\p{N}]/u.test(w))) return null;
  if (ws.length > 7 && !allCaps) return null;                            // 8–9 words: a CAPS heading only
  if (/,/.test(word) && !allCaps) return null;                          // a comma: only inside a CAPS heading
  if (/,$/.test(word)) return null;
  const caps = word === word.toUpperCase() && /\p{Lu}/u.test(word);
  return { raw: (m[1] + word + m[3]).replace(/\s+$/, ''), word, key: word.toLowerCase().replace(/\s+/g, ' '), style: caps ? 'CAPS' : /^\p{Lu}/u.test(word) ? 'Title' : 'text', body };
}
const fyHeadsOf = bl => fyBl(bl).map(b => (fyHead(b) || { raw: '' }).raw);
/** (5 Dec 2026) Why a bullet's opening is not read as a heading ('' = it is one, or it has none): "11 words before ' – ' (at most 9)" … */
function fyHeadWhy(b) {
  const s = String(b == null ? '' : b).replace(/^\s+/, '');
  if (!s || fyHead(s)) return '';
  const m = s.match(/^(.{2,140}?)(\s*[:|]\s*|\s*-{2,}\s*|\s+[-–—]\s+|\s*[–—]\s*)(?=\S)/u);
  if (!m) return 'no ":" / " – " / "|" after its first words — the bullet has no heading';
  const word = m[1].replace(/^[^\p{L}\p{N}]+/u, ''), ws = word.split(/\s+/).filter(Boolean), caps = word === word.toUpperCase() && /\p{Lu}/u.test(word), sep = m[2].trim() || ' ';
  if (ws.length > 9) return `${ws.length} words before "${sep}" (a heading has at most 9) — read as a sentence`;
  if (ws.length > 7 && !caps) return `${ws.length} words before "${sep}" — 8–9 words only in CAPS`;
  if (ws.length > 5 && !ws.every(w => FY_HEAD_SMALL.test(w) || /^[\p{Lu}\p{N}]/u.test(w))) return `${ws.length} words before "${sep}" not in Title Case — read as a sentence`;
  if (/,/.test(word) && !caps) return `a comma before "${sep}" — only a CAPS heading may hold one`;
  if (!/^\p{L}|^\p{N}+(?:\.\p{N}+)?%?\s+\p{L}/u.test(word)) return `"${word.slice(0, 20)}" does not start with a word`;
  if (s.slice(m[0].length).length < 3) return 'nothing after it';
  return `"${word.slice(0, 40)}" holds a sign a heading never has`;
}
// the same heading put on another sentence ("Includes: …" → "INCLUDES: …")
function fyReHead(b, head) { const h = fyHead(b); return `${head} ${(h ? h.body : String(b || '')).replace(/^\s+/, '')}`; }

/* ----- the facts of a child, and its text with them marked as {colour} {size} {shape} {pattern} ----- */
function fyFactsOf(m) {
  const va = (m && m.va) || {};
  const size = String(va.size || '');
  let shape = String(va.item_shape || '');
  if (!shape && typeof aiNums === 'function') { const n = aiNums(size); shape = /round/i.test(size) || n.length === 1 ? 'Round' : n.length === 2 && n[0] === n[1] ? 'Square' : n.length === 2 ? 'Rectangle' : ''; }
  return { sku: (m && m.sku) || '', colour: String(va.color || ''), size, shape, pattern: String(va.pattern || va.pattern_name || '') };
}
const fyNumsOf = z => (z.one ? [z.a] : z.c == null ? [z.a, z.b] : [z.a, z.b, z.c]);
// a text's sizes, round ones too ("90 Inch", 90")
const fySizesIn = s => (typeof hTitleSizes === 'function' ? hTitleSizes(String(s || ''), false).concat(hTitleSizes(String(s || ''), true).filter(x => x.one)) : []);
function fySameSize(zn, n) {
  if (!n.length || typeof aiSameNums !== 'function') return false;
  return aiSameNums(zn, n) || (n.length === 1 && zn.every(x => x === n[0]));
}
/** A text with this child's facts marked: "SIZE: {size} {shape} — fits …". */
function fyGeneral(text, f) {
  let s = String(text == null ? '' : text);
  if (!s || !f) return s;
  if (f.colour && typeof aiWordRe === 'function') s = s.replace(aiWordRe(f.colour, 'gi'), (m, p) => p + '{colour}');
  if (f.pattern && typeof aiWordRe === 'function') s = s.replace(aiWordRe(f.pattern, 'gi'), (m, p) => p + '{pattern}');
  const n = typeof aiNums === 'function' ? aiNums(f.size) : [];
  if (n.length) fySizesIn(s).forEach(z => { if (fySameSize(fyNumsOf(z), n)) s = s.split(z.text).join('{size}'); });
  if (typeof AI_SHAPE_RE !== 'undefined') s = s.replace(new RegExp(AI_SHAPE_RE.source, 'gi'), '{shape}');
  return s;
}
const fyParas = d => String(d || '').split(/\n\s*\n|\n|<br\s*\/?>/i).map(x => x.trim()).filter(Boolean);

/* ----- the family: the copied SKU's siblings (the listing cache; Listing Health's parent ASIN; read from Amazon) ----- */
function fyKids() {
  const b = CL.brand, ps = CL.parentSku, pa = CL.parentAsin;
  if (!ps && !pa) return [];
  const out = new Map();
  const add = m => { if (m && m.sku && m.lvl !== 'parent' && (m.t || fyBl(m.bl).length)) out.set(m.sku, m); };
  try {
    if (ps && typeof LM !== 'undefined' && LM.list && LM.list[b] && typeof lmGet === 'function' && lmOk(b)) LM.list[b].forEach((raw, sku) => { if (raw && raw.psku === ps) add(lmGet(sku, b)); });
  } catch (e) { /* Listing Health's family next */ }
  if (typeof clFamily === 'function') { try { clFamily().forEach(add); } catch (e) { /* the cache's */ } }
  (CL.fyRead || []).forEach(add);
  return [...out.values()].sort((x, y) => String(x.sku).localeCompare(String(y.sku)));
}
/** Siblings Listing Health knows (same parent ASIN) that the listing cache does not hold: read from Amazon (read-only), at most 8. */
async function fyLoad() {
  const b = CL.brand, pa = CL.parentAsin;
  if (!pa || typeof baCall !== 'function') return 0;
  const have = new Set(fyKids().map(m => m.sku));
  const miss = ((typeof HEALTH !== 'undefined' && HEALTH[b] && HEALTH[b].rows) || []).filter(r => r.parent === pa && r.sku && !have.has(r.sku)).slice(0, FY_READ_MAX);
  if (!miss.length) return 0;
  CL.fyBusy = true;
  let n = 0;
  for (const r of miss) {
    try {
      const x = await baCall({ lfix: 'get', brand: b, sku: r.sku });
      if (x && x.ok && x.attributes && typeof clFromAmazon === 'function') {
        const m = clFromAmazon(r.sku, b, x);
        CL.fyRead = (CL.fyRead || []).concat([{ sku: m.sku, t: m.t, bl: fyBl(m.bl), d: String(m.d || '').slice(0, 2400), kw: m.kw, hl: [], va: m.va, psku: m.psku || CL.parentSku, lvl: 'child', amz: true }]);
        n++;
      }
    } catch (e) { /* that sibling stays unknown */ }
  }
  CL.fyBusy = false;
  FY.memo.k = '';
  if (typeof clDraw === 'function') clDraw();
  return n;
}
/** After a copy: a new family — no model picked, nothing read yet; the siblings the cache does not hold are read from Amazon. */
function fyAfterClone() {
  Object.assign(CL, { fyModel: '', fyRead: [], fy: null, fyHeads: null, fyHl: '', fyBusy: false, fyOn: null, fyFree: false });
  fySeatsLoad();
  FY.memo.k = '';
  if (CL.parentAsin && typeof baCall === 'function') fyLoad();
}

/* ----- 2. THE FAMILY SKELETON: the majority form, the model sibling ----- */
/** → { n, rows, groups: [{ heads, rows }] (most children first), model (a row: { m, f, bl, heads }), heads, title, desc, bullets, hl, kw,
 *  picked } or null (no sibling with text). */
function fySkeleton(kids, pick) {
  const rows = kids.map(m => { const f = fyFactsOf(m), bl = fyBl(m.bl); return { m, f, bl, heads: bl.map(b => (fyHead(b) || { raw: '' }).raw), title: fyGeneral(m.t, f), desc: fyGeneral(m.d, f) }; }).filter(r => r.bl.length || r.m.t);
  if (!rows.length) return null;
  // before a child is used as the model: its sentences about ANOTHER product type (pillow covers in a tablecloth family …)
  rows.forEach(r => { r.wrong = fyWrongOf({ title: r.m.t, bullets: r.bl, desc: r.m.d, kw: r.m.kw }, CL.pt || r.m.pt); });
  const groups = new Map();
  rows.forEach(r => { const k = r.heads.join('\u0001') + '#' + r.bl.length; const g = groups.get(k) || { heads: r.heads, n: r.bl.length, rows: [] }; g.rows.push(r); groups.set(k, g); });
  const gl = [...groups.values()].sort((a, b) => b.rows.length - a.rows.length || b.heads.filter(Boolean).length - a.heads.filter(Boolean).length || b.n - a.n);
  let model = pick ? rows.find(r => r.m.sku === pick) : null;
  const picked = !!model;
  // (12 Dec 2026) the copied SKU when it follows our rules, else the sibling that follows them all — and why (text-model.js tmPick)
  let tm = null;
  if (!model && typeof tmPick === 'function') { try { const p = tmPick(rows, gl); if (p) { tm = p.why; model = p.model; } } catch (e) { tm = null; } }
  if (!model) {
    // the default model: the majority group — a child of it with no other product's words first, then the copied SKU, then the fullest text
    const g0 = gl[0], clean = g0.rows.filter(r => !r.wrong.length), pool = clean.length ? clean : g0.rows;
    model = pool.find(r => r.m.sku === CL.src) || pool.slice().sort((a, b) => (b.m.amz ? 0 : 1) - (a.m.amz ? 0 : 1) || String(b.m.d || '').length - String(a.m.d || '').length)[0];
  }
  const group = gl.find(g => g.rows.includes(model));
  const same = k => rows.filter(r => r[k] === model[k]).length;
  return { n: rows.length, rows, groups: gl, model, group, picked, tm, heads: model.heads.slice(), title: { tpl: model.title, same: same('title') },
    desc: { tpl: model.desc, same: same('desc'), paras: fyParas(model.m.d).map(p => fyGeneral(p, model.f)) },
    bullets: model.bl.map(b => { const h = fyHead(b); return { head: h ? h.raw : '', body: fyGeneral(h ? h.body : b, model.f) }; }),
    hl: fyGeneral(fyHlOf(model.m), model.f), kw: fyGeneral(model.m.kw, model.f) };
}
/** The family of the SKU being copied, worked out once per copy / model / cache version. */
function fyFamily() {
  if (CL.mode === 'new') return null;
  const k = [CL.brand, CL.parentSku, CL.parentAsin, CL.src, CL.fyModel, (CL.fyRead || []).length, typeof lmVersion === 'function' ? lmVersion() : 0].join('|');
  if (FY.memo.k === k) return FY.memo.v;
  let v = null;
  try { v = fySkeleton(fyKids(), CL.fyModel); } catch (e) { v = null; }
  FY.memo = { k, v };
  return v;
}
/** A live child: buyable on Amazon (the cache's status or Listing Health's Active) with stock > 0 (Listing Health's quantity, else FBA stock). */
function fyLive(m) {
  const row = ((typeof HEALTH !== 'undefined' && HEALTH[CL.brand] && HEALTH[CL.brand].rows) || []).find(r => r.sku === m.sku);
  const buyable = /BUYABLE/i.test(String(m.as || '')) || !!(row && /^active$/i.test(String(row.status || '')));
  const stock = row && row.qty != null ? Number(row.qty) : m.fba != null ? Number(m.fba) : m.qty != null ? Number(m.qty) : null;
  return buyable && stock != null && stock > 0;
}
const fyLiveN = sk => (sk ? sk.rows.filter(r => fyLive(r.m)).length : 0);
/** THE SWITCH "Follow the family format" (step 2, Existing listing): ON by default only when the parent has live children; the person's
 *  choice (CL.fyOn) wins. OFF = exactly the old behaviour — the copied SKU's own text, no family checks in step 3. */
function fyOn() {
  if (CL.fyOn != null) return !!CL.fyOn;
  if (CL.fyFree) return false;                    // a draft from before the switch ("Change family format" ticked)
  return fyLiveN(fyFamily()) > 0;
}
// the family's format is followed (Existing listing, the switch ON, a sibling with bullets)
// (4 Dec 2026, format) a Reference ASIN comes first: while one is set the family's format steps aside (listing-copy.js cpyRefOn)
const fyActive = () => { if (CL.mode === 'new') return false; if (typeof cpyRefOn === 'function' && cpyRefOn()) return false; const sk = fyFamily(); return !!(sk && sk.model && sk.model.bl.length) && fyOn(); };

/* ----- 3. WRITE THE NEW CHILD: the model sibling's text, only the facts swapped; the headings exactly; another child's fact flagged ----- */
/** The family's headings back on a list of bullets (a fix or the AI may change one): → { value, fixed: [] }. */
function fyKeepHeads(bl, heads) {
  const fixed = [];
  const value = fyBl(bl).map((b, i) => {
    const want = heads[i];
    if (!want) return b;
    const h = fyHead(b);
    if (h && h.raw === want) return b;
    fixed.push(`bullet ${i + 1}: heading "${h ? h.raw : '(none)'}" → "${want}" (the family's)`);
    return fyReHead(b, want);
  });
  return { value, fixed };
}
/** What is wrong with a written text against the skeleton's headings: '' (fine) or the first difference in words. */
function fyHeadsDiffer(bl, heads) {
  const got = fyHeadsOf(bl);
  if (got.length !== heads.length) return `${got.length} bullets — the family has ${heads.length}`;
  for (let i = 0; i < heads.length; i++) if (heads[i] && got[i] !== heads[i]) return `bullet ${i + 1} heading "${got[i] || '(none)'}" vs family "${heads[i]}"`;
  return '';
}
/** Another child's colour or size in a text: [ 'bullet 2 names Sage Garden (another child\'s colour)', … ]. me: { colour, size }; others: { colours, sizes }. */
function fyLeaks(c, me, others) {
  const out = [];
  if (!c || typeof aiWordRe !== 'function') return out;
  const texts = [['the title', c.title]].concat(fyBl(c.bullets).map((b, i) => [`bullet ${i + 1}`, b]), [['the description', c.desc], ['the search terms', c.kw], ['Item Highlights', c.hl]]);
  const myN = typeof aiNums === 'function' ? aiNums(me.size) : [];
  texts.forEach(([where, t]) => {
    const s = String(t || '');
    if (!s) return;
    others.colours.forEach(col => {
      // one word ("Natural"): only as a name (capitalised); two or more: any case
      const re = /\s/.test(col.trim()) ? aiWordRe(col, 'i') : aiWordRe(col, '');
      if (re.test(s)) out.push(`${where} names ${col} (another child's colour)`);
    });
    fySizesIn(s).forEach(z => {
      if (typeof aiSizeIsTip === 'function' && aiSizeIsTip(s, z)) return;     // (3 Dec 2026) "a 6 to 12 inch drop": a tip, not a size
      const zn = fyNumsOf(z);
      if (fySameSize(zn, myN)) return;
      if (others.sizes.some(n => fySameSize(zn, n)) && !(typeof cqSizeListOk === 'function' && cqSizeListOk(t, z.text))) out.push(`${where} names ${z.text} (another child's size)`);
    });
  });
  return [...new Set(out)];
}
// the other children's colours and sizes (the family's live children and the other rows), never this child's own
function fyOthers(me, more) {
  const myC = String(me.colour || '').trim(), myN = typeof aiNums === 'function' ? aiNums(me.size) : [];
  const cols = new Map(), sizes = [];
  const all = (CL.mode === 'new' ? [] : (fyFamily() || { rows: [] }).rows.map(r => r.f)).concat(more || []);
  all.forEach(f => {
    const col = String(f.colour || '').trim();
    if (col && myC && !(typeof aiHasPhrase === 'function' && (aiHasPhrase(myC, col) || aiHasPhrase(col, myC)))) cols.set(col.toLowerCase(), col);
    const n = typeof aiNums === 'function' ? aiNums(f.size) : [];
    if (n.length && !fySameSize(n, myN) && !(myN.length && fySameSize(myN, n)) && !sizes.some(x => x.join() === n.join())) sizes.push(n);
  });
  return { colours: [...cols.values()], sizes };
}
// the bullets padded to Create Listing's 5 boxes
const fyPad = bl => fyBl(bl).concat(['', '', '', '', '']).slice(0, Math.max(5, fyBl(bl).length));
/** ✨ PREPARE with a family: the model sibling's text is the source (its colour / size / shape swapped for the new child's); ✨ follow_family
 *  when the backend has it (else the usual AI questions, their bullets kept to the family's headings); our rules otherwise.
 *  (13 Dec 2026) Prepare copies the model's own text (the ditto); o.ai — "✨ AI write" — asks the AI in the family's format instead. */
async function fyPrepare(o) {
  o = o || {};
  const sk = fyFamily();
  if (!sk) return typeof clAiWrite === 'function' ? clAiWrite({ prep: true }) : null;
  const md = sk.model.m, mf = sk.model.f;
  // the model is what the new child is written from: its text, its colour / size (what the swap replaces) — (13 Dec 2026) the Copy-from
  // SKU as copied, or the sibling picked by a click (text-model.js tmSrc)
  const T = typeof tmSrc === 'function' ? tmSrc() : null;
  if (T) Object.assign(CL, { srcTitle: T.t || '', srcColour: T.colour || mf.colour, srcSize: T.size || mf.size, title: T.t || '', bullets: fyPad(T.bl), desc: T.d || '', kw: T.kw || '' });
  else Object.assign(CL, { srcTitle: md.t || '', srcColour: mf.colour, srcSize: mf.size, title: md.t || '', bullets: fyPad(md.bl), desc: md.d || '', kw: md.kw || '' });
  if (typeof clF === 'function') clF.k = '';
  const heads = fyFamHeads(sk);
  const info = { model: md.sku, by: 'rules', note: '', fixedHeads: [] };
  CL.fyFell = '';
  // (12 Dec 2026, 2nd) DITTO: a model that follows our rules (text-model.js tmPick) → its own bullets, description, search terms and Item
  // Highlights, only our values swapped — never rewritten (by our writing or the AI); none follows them → our rules' writing, as before
  // (13 Dec 2026) always the model's own text (its breaks shown with a fix; a thin one gets its missing bullets from our rules — tmFive)
  const copy = !o.ai && !!(T ? T.bl.length || T.t : fyBl(md.bl).length);
  const aiFam = !copy && typeof aiOn === 'function' && aiOn() && typeof aiHas === 'function' && aiHas('follow_family');
  // the rules' text (always: the fallback, and what a rejected AI answer is replaced by)
  await clAiWrite({ prep: true, rules: true, ditto: copy });
  const rules = JSON.parse(JSON.stringify(CL.ai || {}));
  if (copy) info.by = 'model';
  else if (aiFam) {
    CL.busy = 'prep';
    const r = await fyAiAsk(sk, heads);
    if (r.ok) { info.by = 'ai'; if (CL.fyFell) info.note = CL.fyFell; }
    else { CL.ai = rules; info.note = r.why; }
  } else if (typeof aiOn === 'function' && aiOn()) {
    // the backend without follow_family yet: the usual AI questions; bullets with other headings → our rules' (the family's)
    await clAiWrite({ prep: true });
    const b = CL.ai.bullets;
    if (b && !b.err && b.by === 'ai') {
      const diff = fyHeadsDiffer(b.text, heads);
      if (diff) { CL.ai.bullets = rules.bullets; info.note = `✨ The AI's bullets were not used: ${diff} — the family's format is kept (written by our rules).`; }
    }
    // (2 Dec 2026) ✨ only when the AI really wrote something; else why our rules did (the backend's list, or no answer in 25 s)
    info.by = Object.values(CL.ai || {}).some(x => x && x.by === 'ai') ? 'ai' : 'rules';
    if (info.by === 'rules' && CL.aiNote && !info.note) info.note = CL.aiNote === "AI didn't answer" ? "AI didn't answer — using our rules." : `Prepared by our rules (${CL.aiNote}).`;
  }
  // the headings exactly as the family writes them (a fix may have touched one)
  const bl = CL.ai.bullets;
  // (13 Dec 2026) …the model's own headings when its text is copied (never the family's put over them)
  if (bl && !bl.err && Array.isArray(bl.text) && !copy) { const kh = fyKeepHeads(bl.text, heads); bl.text = kh.value; info.fixedHeads = kh.fixed; }
  // seating ("fits … six to eight people") follows the new size by the seating table; no rule → the seating sentence / clause left out
  if (fySeatPt()) [['title', 'the title'], ['bullets', ''], ['desc', 'the description'], ['kw', 'the search terms']].forEach(([f, where]) => {
    const s = CL.ai[f];
    if (!s || s.err) return;
    const r = fySeatSwap(s.text, CL.size, where);
    s.text = r.value;
    if (r.fixed.length) s.fixed = [...new Set((s.fixed || []).concat(r.fixed))];
    if (r.left.length) s.left = [...new Set((s.left || []).concat(r.left))];
  });
  // a sentence about another product type (the model had it): flagged on its field — "Replace this sentence" is in the family card
  fyWrongOf({ title: CL.ai.title && CL.ai.title.text, bullets: CL.ai.bullets && CL.ai.bullets.text, desc: CL.ai.desc && CL.ai.desc.text, kw: CL.ai.kw && CL.ai.kw.text }).forEach(w => {
    const s = CL.ai[w.f];
    if (s && !s.err) s.left = [...new Set((s.left || []).concat([w.msg]))];
  });
  // (5 Dec 2026) our tote bags never cross-sell: the family's (or the AI's) cross-sell sentences are left out, said on the field
  // (13 Dec 2026) …not when the model's text is copied: Check rows shows each one with "Take it out"
  if (!copy && typeof cpyNoXsellPt === 'function' && cpyNoXsellPt(CL.pt)) ['bullets', 'desc'].forEach(f => {
    const s = CL.ai[f];
    if (!s || s.err) return;
    const was = JSON.stringify(s.text);
    s.text = Array.isArray(s.text) ? s.text.map(b => cpyXsellDrop(b, CL.pt)) : cpyXsellDrop(s.text, CL.pt);
    if (JSON.stringify(s.text) !== was) s.fixed = [...new Set((s.fixed || []).concat(['a cross-sell sentence left out — our tote bags never cross-sell']))];
  });
  // (5 Dec 2026) the family's (or the AI's) seasons: none in a use sentence, no out-of-season name (listing-copy.js cpySeasonFix)
  if (!copy && typeof cpySeasonFixField === 'function') ['title', 'bullets', 'desc', 'hl'].forEach(f => {
    const s = CL.ai[f];
    if (!s || s.err || s.text == null) return;
    const r = cpySeasonFixField(s.text, f === 'title' ? { title: true } : {});
    if (r.fixed.length) { s.text = r.value; s.fixed = [...new Set((s.fixed || []).concat(r.fixed))]; }
  });
  // another child's colour or size left in the text: flagged on its field (said with its checks)
  const me = { colour: CL.colour, size: CL.size };
  const others = fyOthers(me, []);
  [['title', 'title'], ['bullets', 'bullets'], ['desc', 'desc'], ['kw', 'kw']].forEach(([f, k]) => {
    const s = CL.ai[f];
    if (!s || s.err) return;
    const leaks = fyLeaks({ [k]: s.text }, me, others);
    if (leaks.length) s.left = [...new Set((s.left || []).concat(leaks))];
  });
  // Item Highlights: (3 Dec 2026) the writing's (listing-copy.js — true benefit phrases in the family's separator, never the title again;
  // the AI's when it passed the checks); without it, the model's with the facts swapped
  const hl0 = T ? T.hl || '' : fyHlOf(md);
  CL.fyHl = '';
  // (13 Dec 2026) the model's own Item Highlights (clAiWrite's ditto), even when they repeat a title word — shown with its fix
  if (copy && CL.ai && CL.ai.hl && CL.ai.hl.by === 'model') { CL.fyHl = CL.ai.hl.text; CL.fy = Object.assign(info, { at: Date.now(), heads }); CL.busy = ''; return CL.ai; }
  // (12 Dec 2026) DITTO: the model's own Item Highlights first — its parts in its order, only our values swapped (text-model.js); the
  // writing's (below) when the model has none or its copy would repeat the title
  let ditto = '';
  if (hl0) { try { const F = typeof clF === 'function' ? clF() : null; ditto = F && typeof aiTextSwap === 'function' ? aiTextSwap(hl0, F, 'Item Highlights').value : hl0; } catch (e) { ditto = hl0; } }
  if (ditto && typeof cpyHlRepeats === 'function' && cpyHlRepeats(ditto, (CL.ai && CL.ai.title && CL.ai.title.text) || CL.title).length) ditto = '';
  if (ditto && CL.ai) { CL.fyHl = ditto; CL.ai.hl = { text: ditto, by: 'model', fixed: [], left: [] }; }
  else if (CL.ai && CL.ai.hl && CL.ai.hl.text) CL.fyHl = CL.ai.hl.text;
  else if (CL.ai && rules.hl && rules.hl.text) { CL.ai.hl = rules.hl; CL.fyHl = rules.hl.text; }
  else if (hl0) { try { const F = typeof clF === 'function' ? clF() : null; CL.fyHl = F && typeof aiTextSwap === 'function' ? aiTextSwap(hl0, F, 'Item Highlights').value : hl0; } catch (e) { CL.fyHl = hl0; } }
  // (4 Dec 2026) Item Highlights never repeat a word of the title: the model's own (the last fallback) is not used when it does
  if (CL.fyHl && !(CL.ai && CL.ai.hl && CL.ai.hl.text) && typeof cpyHlRepeats === 'function' && cpyHlRepeats(CL.fyHl, (CL.ai && CL.ai.title && CL.ai.title.text) || CL.title).length) CL.fyHl = '';
  if (CL.fyHlAi && CL.ai && CL.ai.hl && CL.ai.hl.by !== 'ai') CL.fyHlAi = '';      // an AI highlight that failed the checks is never put in
  CL.fy = Object.assign(info, { at: Date.now(), heads });
  CL.busy = '';
  return CL.ai;
}
// the family's headings, with any the person chose for every new row (Yes to "Apply this heading to all rows?")
const fyFamHeads = sk => sk.heads.map((h, i) => (CL.fyHeads && CL.fyHeads[i] != null ? CL.fyHeads[i] : h));
/** ✨ follow_family: the skeleton, the model's text, this child's facts — the answer kept only with the family's headings in their order. */
async function fyAiAsk(sk, heads) {
  const md = sk.model.m, F = typeof clF === 'function' ? clF() : null;
  const cut = (s, n) => String(s || '').slice(0, n);
  const d = { heads, model: { sku: md.sku, title: cut(md.t, 220), bullets: sk.model.bl.slice(0, 10).map(b => cut(b, 450)), description: cut(md.d, 1800), kw: cut(md.kw, 300), highlights: cut(fyHlOf(md), 300) },
    ours: { colour: CL.colour, size: F && F.fmt ? F.fmt : CL.size, shape: F ? F.shape : '', product: (CL.wb && CL.wb.product) || '', pattern: (CL.wb && CL.wb.design) || '', pack: (CL.wb && CL.wb.pack) || '' },
    was: { colour: sk.model.f.colour, size: sk.model.f.size, shape: F && F.old ? F.old.shape : '' }, max: 200, kwMax: typeof lrKwMax === 'function' ? lrKwMax((typeof LR !== 'undefined' && LR) || {}) : 249 };
  // (3 Dec 2026) the writing's sources (listing-copy.js): the facts it may state, our PPC / scout words; the answer gives options per field
  let cx = null, rules = null;
  if (typeof cpyCtxClone === 'function') {
    try {
      const c0 = typeof clWithCat === 'function' ? clWithCat(() => clCtx()) : clCtx();
      cx = cpyCtxClone(c0, F);
      rules = CL.ai || null;
      Object.assign(d, { facts: { material: cx.f.mat, care: cx.f.care, seats: cx.f.seats, handBlock: cx.f.block, madeInIndia: cx.f.india, pattern: cx.f.kind, brandName: cx.f.brandFull },
        ppc: cx.W.ppc.slice(0, 15).map(e => e.w), scout: cx.W.scout.slice(0, 15).map(e => e.w) });
    } catch (e) { cx = null; }
  }
  // (5 Dec 2026, print method) how it is made, and the words it must not write (another method's, a hand-only claim)
  if (typeof pmNever === 'function') { const pm = pmNow(); d.ours.method = pm ? pm.label : 'not given — write no print or make words at all'; d.never = pmNever(pm); }
  const r = await aiAsk('follow_family', CL.brand, '', { d });
  if (r && !r.ok && r.timeout) CL.aiNote = "AI didn't answer";     // (2 Dec 2026) no answer in 25 s: said as such on the screen
  if (!r || !r.ok) return { ok: false, why: `✨ follow_family did not answer (${(r && r.reason) || 'no answer'}) — written by our rules from ${md.sku}.` };
  const v = Object.assign({}, r.result || {});
  // options → one text per field: each bullet the first of its options that passes our checks (else the rules' bullet), the first passing
  // description and Item Highlights (else the rules'); an answer of the old shape (one text each) is taken as one option
  if (cx && typeof cpyPickBullets === 'function') {
    const rb = rules && rules.bullets && Array.isArray(rules.bullets.text) ? rules.bullets.text : [];
    const ctx = Object.assign({}, cx, { heads });
    const PB = cpyPickBullets(v.bullets, rb, ctx);
    v.bullets = PB.text;
    if (PB.ai < PB.n) v.fellNote = `✨ ${PB.n - PB.ai} of the AI's ${PB.n} bullets did not pass our checks (the family's heading, a fact we do not have, a claim) — written by our rules.`;
    const rd = rules && rules.desc ? rules.desc.text : '', rh = rules && rules.hl ? rules.hl.text : '';
    v.description = cpyPick('desc', v.descriptions || v.description, rd, Object.assign({}, ctx, { bullets: v.bullets })).text;
    const H = cpyPick('hl', v.highlights, rh, ctx);
    v.highlights = H.by === 'ai' ? H.text : '';
    v.hlRules = H.by === 'ai' ? '' : rh;
  } else {
    v.bullets = (v.bullets || []).map(x => (Array.isArray(x) ? x[0] : x));
    v.description = Array.isArray(v.descriptions) ? v.descriptions[0] || v.description : v.description;
    if (Array.isArray(v.highlights)) v.highlights = v.highlights[0] || '';
  }
  const bl = fyBl(v.bullets);
  const diff = !String(v.title || '').trim() || !bl.length ? 'no title or no bullets' : fyHeadsDiffer(bl, heads);
  // the model's own colour / size never stays
  const was = fyLeaks({ title: v.title, bullets: bl, desc: v.description }, { colour: CL.colour, size: CL.size }, { colours: d.was.colour ? [d.was.colour] : [], sizes: d.was.size && typeof aiNums === 'function' && aiNums(d.was.size).length ? [aiNums(d.was.size)] : [] });
  if (diff || was.length) return { ok: false, why: `✨ The AI's answer was rejected: ${diff || was[0]} — the family's format is kept (written by our rules).` };
  let c = null;
  try { c = typeof clWithCat === 'function' ? clWithCat(() => clCtx()) : clCtx(); } catch (e) { c = null; }
  const fix = (f, t) => Object.assign(typeof clFix === 'function' ? clFix(f, t, c, F) : { text: t, fixed: [], left: [] }, { by: 'ai', cost: r.costUsd, style: null });
  CL.ai = { title: fix('title', String(v.title)), bullets: fix('bullets', bl), desc: fix('desc', String(v.description || '')), kw: fix('kw', String(v.kw || '')) };
  if (v.fellNote) CL.fyFell = v.fellNote;
  if (v.highlights) { CL.fyHlAi = String(v.highlights); CL.ai.hl = { text: CL.fyHlAi, by: 'ai', fixed: [], left: [] }; }
  else if (v.hlRules) CL.ai.hl = { text: v.hlRules, by: 'rules', written: true, fixed: [], left: [] };
  return { ok: true };
}
/** Use all with a family: its Item Highlights too (when the box is empty). */
function fyUseHl() {
  const v = CL.fyHlAi || CL.fyHl;
  if (!v || !CL.fy) return false;
  CL.fields = CL.fields || {};
  if (String(CL.fields.title_differentiation || '').trim()) return false;
  CL.fields.title_differentiation = v;
  return true;
}

/* ----- 4 + 5. EVERY ROW (step 3): the format it should follow, its check, the heading question ----- */
/** The format every row follows: the family's (Existing listing) or the first child's chosen text (New listing, after Use). */
function fyBase() {
  if (CL.mode !== 'new') {
    // Existing listing: the family's format with the switch ON; OFF (or no family) = the old behaviour, no family checks
    if (!fyActive()) return null;
    const sk = fyFamily();
    return { heads: fyFamHeads(sk), n: sk.model.bl.length, from: 'family', sk };
  }
  const bl = fyBl(CL.bullets);
  if (!bl.length || !String(CL.title || '').trim()) return null;
  return { heads: bl.map(b => (fyHead(b) || { raw: '' }).raw), n: bl.length, from: 'first' };
}
// the other rows' facts (New listing: they are the family)
const fyRowFacts = rows => (rows || []).filter(r => !r.parent).map(r => ({ colour: r.colour, size: r.size }));
/** One row against the family's format: { ok, msgs: [heading / order / count], leaks: [another child's fact] } or null (no format yet). */
function fyRowCheck(r, rows) {
  if (!r || r.parent || (r.imp && typeof sfPartial === 'function' && sfPartial(r))) return null;
  const base = fyBase();
  if (!base) return null;
  let c;
  try { c = ffContent(r); } catch (e) { return null; }
  const bl = fyBl(c.bullets), heads = bl.map(b => (fyHead(b) || { raw: '' }).raw);
  const own = (ffS().fyOwn) || {};
  const msgs = [];
  const key = h => String(h || '').replace(/[^\p{L}\p{N} ]/gu, '').trim().toLowerCase();
  const bk = base.heads.map(key), rk = heads.map(key);
  const reordered = bk.filter(Boolean).length > 1 && bk.length === rk.length && bk.slice().sort().join('|') === rk.slice().sort().join('|') && bk.join('|') !== rk.join('|');
  if (reordered) msgs.push(`headings in another order: ${heads.filter(Boolean).join(' · ')} — family ${base.heads.filter(Boolean).join(' · ')}`);
  else {
    if (bl.length !== base.n) msgs.push(`${bl.length} bullet${bl.length === 1 ? '' : 's'} — the family has ${base.n}`);
    base.heads.forEach((h, i) => {
      if (!h || i >= bl.length) { if (h && i >= bl.length) msgs.push(`bullet ${i + 1} missing — family "${h}"`); return; }
      const got = heads[i];
      if (!got) msgs.push(`bullet ${i + 1} has no heading — family "${h}"`);
      else if (got !== h) msgs.push(`bullet ${i + 1} heading "${got}" vs family "${h}"${own[r.key + '|' + i] === got ? ' (kept for this row)' : ''}`);
    });
  }
  const leaks = fyLeaks(c, { colour: r.colour, size: r.size }, fyOthers({ colour: r.colour, size: r.size }, fyRowFacts(rows)));
  const wrong = fyWrongOf(c);                                   // a sentence about another product type
  return { ok: !msgs.length && !leaks.length && !wrong.length, msgs, leaks, wrong: wrong.map(w => w.msg), wrongAt: wrong };
}
/** Step 3's line: "All 4 rows follow the same format ✓" / "⚠ 1 of 4 rows differs from the family's format". */
function fyRowsLine(rows) {
  const base = fyBase();
  if (!base) return '';
  const kids = rows.filter(r => !r.parent && !(r.imp && typeof sfPartial === 'function' && sfPartial(r)));
  if (!kids.length) return '';
  const bad = kids.filter(r => { const x = fyRowCheck(r, rows); return x && !x.ok; }).length;
  const what = base.from === 'family' ? `the family's format (${base.sk.model.m.sku}, ${base.heads.filter(Boolean).length} headings)` : 'the same format';
  return `<div class="fy-rows ${bad ? 'ff-warn' : 'ff-ok'}" data-fy-rows>${bad ? `⚠ ${bad} of ${kids.length} row${kids.length === 1 ? '' : 's'} differ${bad === 1 ? 's' : ''} from ${what} — open a row to see what` : `All ${kids.length} row${kids.length === 1 ? '' : 's'} follow ${what} ✓`}</div>`;
}
// the small mark in a row's Check cell
function fyTagHtml(r, rows) {
  const x = fyRowCheck(r, rows);
  if (!x) return '';
  return x.ok ? '<span class="fy-tag is-ok" title="Family format ✓">⧉✓</span>' : `<span class="fy-tag is-bad" title="${fyEsc('⚠ ' + x.msgs.concat(x.leaks, x.wrong || []).join(' · '))}">⧉⚠</span>`;
}
/** The open row: "Family format ✓" / "⚠ differs: …", the heading question, "Compare with siblings". */
function fyRowHtml(r, rows) {
  const x = fyRowCheck(r, rows);
  if (!x) return '';
  const a = FF.fyAsk && FF.fyAsk.key === r.key ? FF.fyAsk : null;
  const ask = a ? `<div class="fy-ask" data-fy-ask>Bullet ${a.i + 1}: you wrote the heading <b>${fyEsc(a.to)}</b> — the family's is <b>${fyEsc(a.from)}</b>. Apply this heading to all rows? `
    + `<button type="button" class="sp-main" data-fy="all" style="width:auto;padding:3px 12px">Yes — every row</button> <button type="button" class="ghost im-b" data-fy="one">No — only this row</button></div>` : '';
  const diff = x.msgs.concat(x.leaks);
  const line = x.ok ? '<div class="fy-line ff-ok" data-fy-line>Family format ✓</div>' : diff.length ? `<div class="fy-line ff-warn" data-fy-line>⚠ differs: ${fyEsc(diff.join(' · '))}</div>` : '';
  const wrong = (x.wrongAt || []).map(w => `<div class="fy-line ff-warn" data-fy-wrong-row>⚠ ${fyEsc(w.msg)} <small class="muted">"${fyEsc(w.sentence.slice(0, 110))}"</small> ${fyReplBtn(w)}</div>`).join('');
  return line + wrong + ask + fyCompareHtml(r, rows);
}
/** A row's bullet heading changed (typed in the open row): ask "Apply this heading to all rows?" — once per heading. */
function fyHeadEdit(key, after) {
  const base = fyBase();
  if (!base) return null;
  const own = ffS().fyOwn || {};
  let ask = null;
  fyBl(after).forEach((b, i) => { if (ask) return; const h = fyHead(b), want = base.heads[i]; if (h && want && h.raw !== want && own[key + '|' + i] !== h.raw) ask = { key, i, from: want, to: h.raw }; });
  const was = JSON.stringify(FF.fyAsk || null);
  FF.fyAsk = ask;
  if (JSON.stringify(ask) !== was && typeof ffChanged === 'function') ffChanged();
  return ask;
}
/** Yes: the heading for every row (the chosen text and each row's own bullets); No: only this row (kept, flagged as different). */
function fyAnswer(yes) {
  const a = FF.fyAsk;
  if (!a) return null;
  const s = ffS();
  if (yes) {
    // the chosen text every row is written from
    let k = -1;
    CL.bullets = (CL.bullets || []).map(b => { if (!String(b || '').trim()) return b; k++; return k === a.i ? fyReHead(b, a.to) : b; });
    Object.values(s.over || {}).forEach(o => { if (o && Array.isArray(o.bullets) && o.bullets[a.i]) { const h = fyHead(o.bullets[a.i]); if (h && h.raw === a.from) o.bullets[a.i] = fyReHead(o.bullets[a.i], a.to); } });
    // an Existing listing's family: the new rows take it (the live children keep theirs — said in the family card)
    if (CL.mode !== 'new' && fyActive()) { CL.fyHeads = Object.assign([], CL.fyHeads || []); CL.fyHeads[a.i] = a.to; }
    FF.msg = `Bullet ${a.i + 1}'s heading is now "${a.to}" on every row.`;
  } else {
    s.fyOwn = Object.assign({}, s.fyOwn, { [a.key + '|' + a.i]: a.to });
    FF.msg = `"${a.to}" kept for this row only — it is flagged as different from the family.`;
  }
  FF.fyAsk = null;
  FF.memo.k = '';
  FF.cmemo.clear();
  if (typeof ffDraftSoon === 'function') ffDraftSoon();
  return typeof ffRedraw === 'function' ? ffRedraw() : null;
}

/* ----- COMPARE WITH SIBLINGS: the new child next to 1–2 siblings, headings aligned, each one's facts marked ----- */
// a text with its facts marked (escaped)
function fyMarkFacts(t, f) {
  let s = fyEsc(t);
  const marks = [];
  if (f.colour) marks.push(f.colour);
  fySizesIn(t).forEach(z => { if (typeof aiNums === 'function' && fySameSize(fyNumsOf(z), aiNums(f.size))) marks.push(z.text); });
  if (f.shape) marks.push(f.shape);
  [...new Set(marks)].sort((a, b) => b.length - a.length).forEach(m => { const e = fyEsc(m); s = s.split(e).join(`\u0000${e}\u0001`); });
  return s.replace(/\u0000/g, '<mark class="fy-f">').replace(/\u0001/g, '</mark>');
}
const fyBulletCell = (b, f) => { const h = fyHead(b); return h ? `<b class="fy-hd">${fyEsc(h.raw)}</b> ${fyMarkFacts(h.body, f)}` : fyMarkFacts(b, f); };
/** cols: [{ label, title, bullets, f }] → a table, one row per bullet. */
function fyCompareTable(cols) {
  const n = Math.max(...cols.map(c => fyBl(c.bullets).length), 0);
  return `<table class="fy-cmp"><thead><tr><th></th>${cols.map(c => `<th>${fyEsc(c.label)}</th>`).join('')}</tr></thead><tbody>`
    + `<tr><th>Title</th>${cols.map(c => `<td>${fyMarkFacts(c.title, c.f)}</td>`).join('')}</tr>`
    + Array.from({ length: n }, (x, i) => `<tr><th>Bullet ${i + 1}</th>${cols.map(c => `<td>${fyBl(c.bullets)[i] ? fyBulletCell(fyBl(c.bullets)[i], c.f) : '<span class="muted">—</span>'}</td>`).join('')}</tr>`).join('')
    + '</tbody></table>';
}
// the siblings to compare with: the model and one more of the family (Existing), the first other rows (New)
function fyCompareHtml(r, rows) {
  let c;
  try { c = ffContent(r); } catch (e) { return ''; }
  const me = { label: `${r.sku || 'this row'} (new)`, title: c.title, bullets: c.bullets, f: { colour: r.colour, size: r.size, shape: r.shape } };
  let sibs = [];
  const sk = CL.mode !== 'new' ? fyFamily() : null;
  if (sk) sibs = [sk.model].concat(sk.rows.filter(x => x !== sk.model)).slice(0, 2).map(x => ({ label: `${x.m.sku}${x === sk.model ? ' (model)' : ''}`, title: x.m.t, bullets: x.bl, f: x.f }));
  else sibs = rows.filter(x => !x.parent && x.key !== r.key).slice(0, 2).map(x => { const cc = ffContent(x); return { label: x.sku, title: cc.title, bullets: cc.bullets, f: { colour: x.colour, size: x.size, shape: x.shape } }; });
  if (!sibs.length) return '';
  return `<details class="fy-cmpbox" data-fy-cmp><summary>Compare with siblings</summary>${fyCompareTable([me].concat(sibs))}</details>`;
}

/* ----- STEP 2 (Existing listing): the family card ----- */
const fyMarkTpl = t => fyEsc(t).replace(/\{(colour|size|shape|pattern)\}/g, '<mark class="fy-f">{$1}</mark>');
function fyCardHtml() {
  if (CL.mode === 'new' || !CL.cloned) return '';
  const sk = fyFamily();
  const busy = CL.fyBusy ? '<div class="muted"><span class="spin"></span> Reading the other children from Amazon (read-only)…</div>' : '';
  if (!sk) return CL.parentSku || CL.parentAsin ? `<div class="cw-card fy-card" data-fy-card><div class="cw-h">Follow the family <small class="muted">no other child of ${fyEsc(CL.parentSku || CL.parentAsin)} in our data — the text follows ${fyEsc(CL.src)}</small></div>${busy}</div>` : '';
  // THE SWITCH: ON by default only when the parent has live children; OFF = the old way (the copied SKU's own text, no family checks)
  const live = fyLiveN(sk), on = fyOn();
  if (on && typeof cpyRefOn === 'function' && cpyRefOn()) return `<div class="cw-card fy-card" data-fy-card><div class="cw-h">Follow the family <small class="muted">${sk.n} children of ${fyEsc(CL.parentSku || CL.parentAsin)}</small></div><div class="ff-warn" data-fy-ref>A Reference ASIN is set (${fyEsc(CL.ref.asin || CL.ref.sku)}) — its format comes first. The family's format is used again when the reference is cleared.</div></div>`;
  const sw = `<label class="fy-switch"><input type="checkbox" data-fy-on${on ? ' checked' : ''}> <b>Follow the family format</b> <small class="muted">${live ? `${live} live child${live === 1 ? '' : 'ren'} — on by default` : 'no live child — off by default'}${CL.fyOn != null ? ' · set by you' : ''}</small></label>`;
  const head = `<div class="cw-h">Follow the family <small class="muted">${sk.n} children of ${fyEsc(CL.parentSku || CL.parentAsin)}${on ? ' — the new child is written in their format: the same headings, order and sentences; only its own colour, size and shape change' : ''}</small></div>`;
  if (!on) return `<div class="cw-card fy-card" data-fy-card>${head}${sw}<div class="muted" data-fy-off style="font-size:12px">Off — the text is ${fyEsc(CL.src)}'s own, as before; step 3 does not check the family's format.</div>${busy}</div>`;
  const md = sk.model, nH = sk.heads.filter(Boolean).length;
  const gOf = g => `${g.rows.length} of ${sk.n} children`;
  const sum = `<div class="fy-sum">Model: <b>${fyEsc(md.m.sku)}</b> <span class="muted">(${fyEsc([md.f.colour, md.f.size].filter(Boolean).join(' · '))}${sk.picked ? ', picked by you' : ''})</span> · Bullets: <b data-fy-major>${gOf(sk.group)} use these ${nH ? 'headings' : 'bullets'}</b> · Title: ${sk.title.same} of ${sk.n} · Description: ${sk.desc.same} of ${sk.n}</div>`;
  const opts = sk.groups.length > 1 ? `<div class="fy-opts" data-fy-opts><div class="muted" style="font-size:12px">The children do not all agree — pick the model the new child follows:</div><div class="fy-opt-row">${sk.groups.map(g => {
    const on = g.rows.includes(md);
    const ex = on ? md : g.rows[0];
    return `<div class="fy-opt${on ? ' is-on' : ''}"><b>${gOf(g)}</b> <small class="muted">${fyEsc(g.rows.map(x => x.m.sku).slice(0, 4).join(', '))}${g.rows.length > 4 ? ' …' : ''}</small><ol>${ex.bl.map(b => { const h = fyHead(b); return `<li>${h ? `<b>${fyEsc(h.raw)}</b>` : `<span class="muted">${fyEsc(b.slice(0, 40))}…</span>`}</li>`; }).join('')}</ol>`
      + (on ? '<span class="ff-ok">✓ the model</span>' : `<button type="button" class="ghost im-b" data-fy="model" data-fy-v="${fyEsc(ex.m.sku)}">Use ${fyEsc(ex.m.sku)} as the model</button>`) + '</div>';
  }).join('')}</div></div>` : '';
  const srcOdd = CL.src && md.m.sku !== CL.src && !sk.group.rows.some(x => x.m.sku === CL.src) ? `<div class="ff-warn" data-fy-src>The SKU you copied (${fyEsc(CL.src)}) writes its bullets differently — Prepare writes the new child from the family's model ${fyEsc(md.m.sku)}.</div>` : '';
  const skel = `<ol class="fy-skel" data-fy-skel><li><span class="fy-k">Title</span> ${fyMarkTpl(sk.title.tpl)}</li>`
    + sk.bullets.map((b, i) => `<li><span class="fy-k">Bullet ${i + 1}</span> ${b.head ? `<b>${fyEsc((CL.fyHeads && CL.fyHeads[i]) || b.head)}</b> ` : ''}${fyMarkTpl(b.body.length > 140 ? b.body.slice(0, 140) + '…' : b.body)}</li>`).join('')
    + (sk.desc.paras.length ? `<li><span class="fy-k">Description</span> ${sk.desc.paras.length} paragraph${sk.desc.paras.length === 1 ? '' : 's'}: ${sk.desc.paras.map(p => fyMarkTpl(p.length > 70 ? p.slice(0, 70) + '…' : p)).join(' ¶ ')}</li>` : '')
    + (sk.hl ? `<li><span class="fy-k">Item Highlights</span> ${fyMarkTpl(sk.hl)}</li>` : '') + (sk.kw ? `<li><span class="fy-k">Search terms</span> ${fyMarkTpl(sk.kw)}</li>` : '') + '</ol>';
  const heads = CL.fyHeads && CL.fyHeads.some(x => x != null) ? `<div class="ff-warn">Your new rows use ${CL.fyHeads.map((h, i) => (h != null ? `"${fyEsc(h)}" for bullet ${i + 1}` : '')).filter(Boolean).join(', ')} — the live children keep theirs.</div>` : '';
  const note = CL.fy && CL.fy.note ? `<div class="ff-warn" data-fy-note>${fyEsc(CL.fy.note)}</div>` : '';
  // another product type's words: in the family's children (the model first), and in the new child — each with "Replace this sentence"
  const fam = fyWrongHtml(sk);
  const mine = CL.colour || CL.size || (CL.ai && Object.keys(CL.ai).length) ? fyWrongOf(fyNewText()) : [];
  const newWrong = mine.length ? `<div class="fy-wrong" data-fy-wrong-new><b>In the new child</b>${mine.map(w => `<div class="ff-warn">⚠ ${fyEsc(w.msg)} <small class="muted">"${fyEsc(w.sentence.length > 110 ? w.sentence.slice(0, 110) + '…' : w.sentence)}" → "${fyEsc(fyRulesSentence(w.f === 'bullets' ? (fyHead(fyBl(fyNewText().bullets)[w.i]) || {}).key : ''))}"</small> ${fyReplBtn(w)}</div>`).join('')}</div>` : '';
  const cmp = sk.rows.length ? `<details class="fy-cmpbox" data-fy-cmp><summary>Compare with siblings</summary>${fyCompareTable(fyStep2Cols(sk))}</details>` : '';
  return `<div class="cw-card fy-card" data-fy-card>${head}${sw}`
    + busy + sum + (typeof tmWhyHtml === 'function' ? tmWhyHtml() : '') + srcOdd + opts + skel + heads + fam + newWrong + note + (fySeatPt() ? fySeatsHtml() : '') + cmp + '</div>';
}
// step 2's compare: the new child's prepared (or chosen) text next to the model and one more sibling
function fyStep2Cols(sk) {
  const b = CL.ai && CL.ai.bullets && !CL.ai.bullets.err ? CL.ai.bullets.text : CL.bullets;
  const t = CL.ai && CL.ai.title && !CL.ai.title.err ? CL.ai.title.text : CL.title;
  const F = typeof clF === 'function' ? clF() : null;
  const mine = { label: `${CL.sku || 'new'} (new)`, title: t, bullets: b, f: { colour: CL.colour, size: F && F.fmt ? F.fmt : CL.size, shape: F ? F.shape : '' } };
  return [mine].concat([sk.model].concat(sk.rows.filter(x => x !== sk.model)).slice(0, 2).map(x => ({ label: `${x.m.sku}${x === sk.model ? ' (model)' : ''}`, title: x.m.t, bullets: x.bl, f: x.f })));
}

/* ----- SEATING BY SIZE (tablecloths): "fits … six to eight people" follows the new size; the table is the team's, editable ----- */
// [sizes, seats]: "60x60 / 54x54" (exact, either order), "102–108" (the longer side in that range), "132+" (the longer side from 132),
// "90 Round" (a round one; "60–70 Round", "100+ Round" too)
// (3 Dec 2026) every round size of ours: 60 → 2–4, 72 → 4, 90 → 4–6, 110 → 6–8, 120 → 8, 132 → 8–10
const FY_SEATS_DEF = [['60x60 / 54x54', '2–4'], ['70x52 / 90x60', '4–6'], ['102–108', '6–8'], ['120x60 / 120x80', '8–10'], ['132+', '10–12'],
  ['60 Round', '2–4'], ['72 Round', '4'], ['90 Round', '4–6'], ['110 Round', '6–8'], ['120 Round', '8'], ['132 Round', '8–10']];
const FY_SEATS_DOC = 'fyseats';
const fySeatRows = () => (Array.isArray(FY.seats) && FY.seats.length ? FY.seats : FY_SEATS_DEF);
// the shared table (history/fyseats), read once per page
async function fySeatsLoad() {
  if (FY.seatsRead || typeof getDoc !== 'function' || typeof doc !== 'function' || typeof db === 'undefined') return null;
  FY.seatsRead = true;
  try { const d = await getDoc(doc(db, 'history', FY_SEATS_DOC)); const v = d && d.exists && d.exists() ? d.data() : null; if (v && Array.isArray(v.rows) && v.rows.length) { FY.seats = v.rows.map(r => [String(r.sizes || ''), String(r.seats || '')]); fySeatsChanged(); } return v; } catch (e) { return null; }
}
function fySeatsChanged() { if (typeof FF !== 'undefined') { FF.cmemo.clear(); FF.memo.k = ''; } }
/** The seats for a size by the table: "4–6", or '' when no rule fits. */
function fySeatsFor(size) {
  const s = String(size || ''), n = typeof aiNums === 'function' ? aiNums(s) : (s.match(/\d+(?:\.\d+)?/g) || []).map(Number);
  if (!n.length) return '';
  const round = /round|dia/i.test(s) || n.length === 1, long = Math.max(...n);
  for (const [sizes, seats] of fySeatRows()) {
    const hit = String(sizes).split(/\s*[\/,;]\s*/).some(it0 => {
      const it = it0.trim();
      let m;
      if ((m = it.match(/^(\d+(?:\.\d+)?)\s*(?:(?:–|—|-)\s*(\d+(?:\.\d+)?)|(\+))?\s*(?:inch(?:es)?\s*|"\s*)?round$/i))) { const a = Number(m[1]); return round && (m[3] ? n[0] >= a : m[2] ? n[0] >= a && n[0] <= Number(m[2]) : n[0] === a); }
      if (round) return false;
      if ((m = it.match(/^(\d+(?:\.\d+)?)\s*[x×X*]\s*(\d+(?:\.\d+)?)$/))) return n.length === 2 && [Number(m[1]), Number(m[2])].sort((x, y) => x - y).join() === n.slice().sort((x, y) => x - y).join();
      if ((m = it.match(/^(\d+(?:\.\d+)?)\s*(?:–|—|-)\s*(\d+(?:\.\d+)?)$/))) return long >= Number(m[1]) && long <= Number(m[2]);
      if ((m = it.match(/^(\d+(?:\.\d+)?)\+$/))) return long >= Number(m[1]);
      if ((m = it.match(/^(\d+(?:\.\d+)?)$/))) return long === Number(m[1]);
      return false;
    });
    if (hit) return String(seats).trim();
  }
  return '';
}
const FY_NUMW = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen'];
const FY_SEAT_N = `(?:\\d{1,2}|${FY_NUMW.slice(1).join('|')})`;
const FY_SEAT_RANGE = `${FY_SEAT_N}(?:\\s*(?:–|—|-|to)\\s*${FY_SEAT_N})?`;
// "six to eight people", "6–8 guests", "a 6-seater", "seats 6-8", "seating for 4"
const FY_SEAT_RES = [new RegExp(`\\b(${FY_SEAT_RANGE})(?=\\s*-?\\s*(?:seaters?|people|persons|guests|diners|chairs)\\b)`, 'gi'), new RegExp(`\\b(?:seats|seating(?:\\s+for)?)\\s+(?:up\\s+to\\s+)?(${FY_SEAT_RANGE})\\b`, 'gi')];
const fySeatNum = w => (/^\d+$/.test(w) ? Number(w) : FY_NUMW.indexOf(String(w).toLowerCase()));
/** (3 Dec 2026) No seating rule for the size: the seating is LEFT OUT (never the model's number, no warning) — a sentence that is only
 *  about seating goes ("It seats 4–6 people comfortably, …."), a seating clause inside a sentence goes (" and seats 4–6 people",
 *  " for six to eight people", ", a 6-seater"). → the text */
function fySeatCut(s) {
  const R = FY_SEAT_RANGE, who = '(?:people|persons|guests|diners)';
  let t = String(s || '');
  // a sentence about seating only: "It seats 4–6 people comfortably, with room for …." / "Seats 6–8." / "Seating for 4."
  t = t.replace(new RegExp(`(^|[.!?]\\s+|[-–—:]\\s+)(?:It\\s+)?(?:comfortably\\s+)?(?:seats|seating(?:\\s+for)?)\\s+(?:up\\s+to\\s+)?${R}\\b[^.!?]*[.!?]\\s*`, 'gi'), '$1');
  // a clause: " and seats 4–6 people", " for six to eight people", ", a 6-seater", "(seats 4–6)"
  t = t.replace(new RegExp(`,?\\s+and\\s+seats\\s+(?:up\\s+to\\s+)?${R}(?:\\s+${who})?`, 'gi'), '')
    .replace(new RegExp(`,?\\s+(?:that\\s+seats|seating|for)\\s+(?:up\\s+to\\s+)?${R}\\s*-?\\s*(?:${who}|seaters?)\\b`, 'gi'), '')
    .replace(new RegExp(`,?\\s*\\(?(?:an?\\s+)?${R}\\s*-?\\s*seaters?\\)?`, 'gi'), '')
    .replace(new RegExp(`,?\\s*\\(?seats\\s+(?:up\\s+to\\s+)?${R}\\)?`, 'gi'), '')
    .replace(new RegExp(`,?\\s+${R}\\s+${who}\\b`, 'gi'), '');
  if (t === String(s || '')) return t;                 // nothing about seating: the text exactly as it was (its line breaks too)
  return t.replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+([,.;:!?])/g, '$1').replace(/,([.!?])/g, '$1').replace(/[ \t]+$/gm, '');
}
/** The seating part of a text for a size: the number part rewritten in the text's own style ("six to eight" → "four to six", "6-8" → "4-6");
 *  no rule for the size → the seating left out (fySeatCut — never the model's number, no warning). → { value, fixed, left }. */
function fySeatSwap(value, size, where) {
  const list = Array.isArray(value) ? value.slice() : [String(value == null ? '' : value)];
  const fixed = [], left = [];
  const seats = fySeatsFor(size), want = (seats.match(/\d+/g) || []).map(Number);
  const out = list.map((s0, i) => {
    let s = String(s0 || '');
    const at = Array.isArray(value) ? `bullet ${i + 1}` : where || 'the text';
    if (!want.length) {
      const cut = fySeatCut(s);
      if (cut !== s) fixed.push(`seating left out in ${at} (no seating rule for ${size})`);
      return cut;
    }
    FY_SEAT_RES.forEach(re => {
      s = s.replace(re, (all, part) => {
        const toks = part.split(/\s*(?:–|—|-|to)\s*/i);
        const sep = (part.match(/\s*(?:–|—|-|to)\s*/i) || [' to '])[0];
        const words = !/^\d/.test(toks[0]);
        const cap = /^[A-Z]/.test(toks[0]);
        // in words when the text writes words ("Six to eight" — only the first keeps its capital), else digits
        const w = (n, first) => { if (!words) return String(n); const t = FY_NUMW[n] || String(n); return cap && first ? t.charAt(0).toUpperCase() + t.slice(1) : t; };
        const nn = want.length > 1 ? `${w(want[0], true)}${toks.length > 1 ? sep : words ? ' to ' : '–'}${w(want[want.length - 1], false)}` : w(want[0], true);
        const was = toks.map(fySeatNum);
        if (was.join() === want.join() || (want.length === 1 && was.length === 1 && was[0] === want[0])) return all;
        fixed.push(`seating "${part}" → "${nn}" (${size})`);
        return all.replace(part, nn);
      });
    });
    return s;
  });
  return { value: Array.isArray(value) ? out : out[0], fixed: [...new Set(fixed)], left: [...new Set(left)] };
}
// Seating applies to tablecloths (their size says how many sit at the table)
const fySeatPt = () => /TABLECLOTH/i.test(String(CL.pt || ''));
/** A row's text (step 3): its seating follows its own size — when the family's format is followed (Existing ON, or New listing). */
function fySeatRow(base, row) {
  if (!row || row.parent || !fySeatPt() || !fyBase()) return base;
  const fx = [], lf = [];
  const one = (v, where) => { const r = fySeatSwap(v, row.size, where); fx.push(...r.fixed); lf.push(...r.left); return r.value; };
  const out = Object.assign({}, base, { title: one(base.title, 'the title'), bullets: one(base.bullets || []), desc: one(base.desc, 'the description'), kw: one(base.kw, 'the search terms'), hl: one(base.hl, 'Item Highlights') });
  out.fixed = [...new Set((base.fixed || []).concat(fx))];
  out.left = [...new Set((base.left || []).concat(lf))];
  return out;
}
// the editor (step 2, the family card): the table as text boxes; Save = the team's table (history/fyseats)
function fySeatsHtml() {
  const rows = FY.seatEdit || fySeatRows();
  const z = typeof CL !== 'undefined' && CL.size ? CL.size : '';
  return `<details class="fy-cmpbox fy-seats" data-fy-seats${FY.seatEdit ? ' open' : ''}><summary>Seating by size (tablecloths) — ${fyEsc(z ? `${z}: ${fySeatsFor(z) || 'no rule — the seating is left out'}` : 'the table')}</summary>`
    + `<table class="fy-cmp"><thead><tr><th>Sizes</th><th>Seats</th></tr></thead><tbody>${rows.map((r, i) => `<tr><td><input data-fy-seat="${i}|0" value="${fyEsc(r[0])}" aria-label="sizes"></td><td><input data-fy-seat="${i}|1" value="${fyEsc(r[1])}" aria-label="seats" style="max-width:90px"></td></tr>`).join('')}</tbody></table>`
    + '<small class="muted">"60x60 / 54x54" exact sizes · "102–108" the longer side in that range · "132+" from 132 · "90 Round" a round one. A sentence that names seating gets the new size\'s number; no rule → that seating is left out.</small><div class="cn-row">'
    + '<button type="button" class="ghost im-b" data-fy="seatadd">Add a row</button><button type="button" class="sp-main" data-fy="seatsave" style="width:auto;padding:3px 12px">Save the table</button><button type="button" class="ghost im-b" data-fy="seatdef">Back to the default</button></div></details>';
}
async function fySeatsSave(rows) {
  FY.seats = rows.map(r => [String(r[0] || '').trim(), String(r[1] || '').trim()]).filter(r => r[0] && r[1]);
  FY.seatEdit = null;
  fySeatsChanged();
  const by = String((typeof ME !== 'undefined' && ME && ME.email) || '').toLowerCase();
  if (typeof sqIsTest === 'function' && sqIsTest()) return false;           // the test site saves nothing shared
  if (typeof setDoc !== 'function' || typeof doc !== 'function' || typeof db === 'undefined') return false;
  try { await setDoc(doc(db, 'history', FY_SEATS_DOC), { kind: 'fyseats', rows: FY.seats.map(([sizes, seats]) => ({ sizes, seats })), by, at: Date.now() }); return true; } catch (e) { return false; }
}


/* ----- WRONG PRODUCT: a sentence about ANOTHER product type (pillow covers inside a tablecloth family, a tablecloth inside a pillow family) ----- */
// [phrase, the product it names, its group] — a group's own companions are never wrong (a tablecloth may name napkins or a runner;
// a quilt may name a pillow sham); "drape" and "dress up" are table words, not other products, so they are not listed
const FY_WRONG = [
  ['tablecloth', 'tablecloths', 'table'], ['table cloth', 'tablecloths', 'table'], ['table cover', 'tablecloths', 'table'], ['napkin', 'napkins', 'table'], ['serviette', 'napkins', 'table'],
  ['placemat', 'placemats', 'table'], ['place mat', 'placemats', 'table'], ['table runner', 'table runners', 'table'], ['coaster', 'coasters', 'table'],
  ['tea towel', 'kitchen towels', 'table'], ['kitchen towel', 'kitchen towels', 'table'], ['dish towel', 'kitchen towels', 'table'], ['apron', 'aprons', 'table'],
  ['throw pillow cover', 'pillow covers', 'bed'], ['pillow cover', 'pillow covers', 'bed'], ['cushion cover', 'pillow covers', 'bed'], ['pillowcase', 'pillow covers', 'bed'], ['pillow case', 'pillow covers', 'bed'],
  ['pillow sham', 'pillow covers', 'bed'], ['pillow insert', 'pillow covers', 'bed'], ['cushion', 'pillow covers', 'bed'], ['pillow', 'pillow covers', 'bed'], ['zipper', 'pillow covers', 'bed'],
  ['zip closure', 'pillow covers', 'bed'], ['hidden zip', 'pillow covers', 'bed'], ['concealed zip', 'pillow covers', 'bed'], ['duvet cover', 'duvet covers', 'bed'], ['duvet', 'duvet covers', 'bed'],
  ['comforter', 'duvet covers', 'bed'], ['quilt', 'quilts', 'bed'], ['bedspread', 'quilts', 'bed'], ['coverlet', 'quilts', 'bed'], ['curtain', 'curtains', 'bed'],
  ['tote bag', 'bags', 'bag'], ['tote', 'bags', 'bag'], ['kaftan', 'kaftans', 'wear'], ['caftan', 'kaftans', 'wear'],
// (5 Dec 2026) own: the groups a word also belongs to — a zipper is a bag's own part ("Secure Zipper Closure" on our zipper tote bags) and
// a dress's, never a pillow cover there; it stays a pillow cover's word in a table linen
].map(([w, product, group]) => ({ w, product, group, own: /\bzip/.test(w) ? ['bag', 'wear'] : [], re: new RegExp(`(^|[^\\p{L}])(${w.split(' ').join('[\\s-]+')}(?:s|es)?)(?![\\p{L}])`, 'iu') }));
// a word of another product for this group (not the group's own, not one it shares)
const fyOtherOf = (e, group) => e.group !== group && !e.own.includes(group);
/** The group of a product type: table linen, bedding / home, bags, clothes — '' for anything else (never judged). */
function fyGroupOf(pt) {
  const p = String(pt || '').toUpperCase();
  if (/TABLE|NAPKIN|PLACE|RUNNER|COASTER|TOWEL|APRON/.test(p)) return 'table';
  if (/PILLOW|CUSHION|QUILT|DUVET|BED|CURTAIN|SHAM|COMFORTER/.test(p)) return 'bed';
  if (/BAG|TOTE|HANDBAG|POUCH/.test(p)) return 'bag';
  if (/DRESS|KAFTAN|CAFTAN|APPAREL|SHIRT/.test(p)) return 'wear';
  return '';
}
// the sentences of a text (each keeps its own end: . ! ? ;)
// (12 Dec 2026, 2nd) a point between two digits (19.7 x 14.6 x 6.7) is no sentence's end
const fySentences = s => String(s || '').match(/(?:[^.!?;]|(?<=\d)\.(?=\d))+(?:[.!?;]+|$)/g) || [];
// one of the product named in words ("3 children describe a pillow cover")
const FY_ONE = { tablecloths: 'a tablecloth', napkins: 'a napkin', placemats: 'a placemat', 'table runners': 'a table runner', coasters: 'a coaster', 'kitchen towels': 'a kitchen towel',
  aprons: 'an apron', 'pillow covers': 'a pillow cover', 'duvet covers': 'a duvet cover', quilts: 'a quilt', curtains: 'a curtain', bags: 'a bag', kaftans: 'a kaftan' };
/* A CROSS-SELL sentence names other products as companions, not as this item: the other product's word comes AFTER "pairs (beautifully)
 * with", "coordinating", "matching", "goes with", "complements", "also see", "collection", "shop / explore our" … — never flagged
 * ("pairs beautifully with coordinating Cotton Print Club napkins, table runners … quilts"). */
const FY_XSELL = /\b(?:pairs?\b(?:\s+\w+){0,2}\s+with|coordinat\w*|matching|match(?:es)?\s+(?:with|our|the)|goes?\s+(?:\w+\s+)?with|complement\w*|also\s+see|see\s+also|collections?|(?:shop|explore|discover|browse)\s+(?:the|our)|also\s+available|sold\s+separately|range\s+of)\b/i;
/** A sentence that describes THIS item as another product type ("these throw pillow covers are soft", "zipper closure for pillow insertion"):
 *  { word, product, one, sentence } — a companion mention after a cross-sell phrase is not one. null when none. */
function fyWrongIn(text, group) {
  if (!group || !text) return null;
  for (const sen of fySentences(text)) {
    for (const e of FY_WRONG) {
      if (!fyOtherOf(e, group)) continue;
      const m = sen.match(e.re);
      if (!m) continue;
      if (FY_XSELL.test(sen.slice(0, m.index + m[1].length))) continue;            // after a cross-sell phrase: a companion
      return { word: m[2], product: e.product, one: FY_ONE[e.product] || e.product, sentence: sen.trim() };
    }
  }
  return null;
}
/** Every field of a text that talks about another product: [{ f (title | bullets | desc | kw), i, where, product, word, sentence, msg }]. */
function fyWrongOf(c, pt) {
  const group = fyGroupOf(pt || CL.pt);
  if (!group || !c) return [];
  const out = [];
  const add = (f, i, where, t) => { const w = fyWrongIn(t, group); if (w) out.push(Object.assign({ f, i, where, msg: `${where} talks about ${w.product} — wrong product` }, w)); };
  add('title', -1, 'The title', c.title);
  fyBl(c.bullets).forEach((b, i) => add('bullets', i, `Bullet ${i + 1}`, b));
  add('desc', -1, 'The description', c.desc);
  add('kw', -1, 'The search terms', c.kw);
  return out;
}
/** The family card's "Wrong product in the family", grouped: per product the children that describe themselves as it, most first
 *  ("3 children describe a pillow cover: CPC002-5270, …"), then each sentence once with how many children have it ("Bullet 3 — same
 *  sentence in 310 children", "show children" opens the SKUs). */
function fyWrongHtml(sk) {
  const md = sk.model;
  const by = new Map();
  sk.rows.forEach(r => r.wrong.forEach(w => {
    const p = by.get(w.product) || { one: w.one || w.product, skus: new Set(), sents: new Map() };
    p.skus.add(r.m.sku);
    // the same sentence: as written with each child's own colour / size marked ({colour} {size}), in any case
    const key = w.where + '|' + fyGeneral(w.sentence, r.f).toLowerCase().replace(/\s+/g, ' ').trim();
    const g = p.sents.get(key) || { where: w.where, sentence: w.sentence, msg: w.msg, rows: [] };
    g.rows.push(r);
    p.sents.set(key, g);
    by.set(w.product, p);
  }));
  if (!by.size) return '';
  const cut = s => (s.length > 110 ? s.slice(0, 110) + '…' : s);
  const prods = [...by.values()].sort((a, b) => b.skus.size - a.skus.size);
  return `<div class="fy-wrong" data-fy-wrong><b>Wrong product in the family</b> <small class="muted">sentences that describe the item as another product — a companion mention ("pairs with … napkins") is not one</small>`
    + prods.map(p => {
      const skus = [...p.skus];
      const n = skus.length;
      return `<div class="ff-warn" data-fy-wrong-prod>⚠ <b>${n} child${n === 1 ? '' : 'ren'} describe${n === 1 ? 's' : ''} ${fyEsc(p.one)}:</b> ${fyEsc(skus.slice(0, 6).join(', '))}${n > 6 ? ` … (+${n - 6})` : ''}${p.skus.has(md.m.sku) ? ' — including the model' : ''}</div>`
        + [...p.sents.values()].sort((a, b) => b.rows.length - a.rows.length).map(g => `<details class="fy-wg" data-fy-wg><summary>${fyEsc(g.where)} — ${g.rows.length > 1 ? `same sentence in ${g.rows.length} children` : fyEsc(g.rows[0].m.sku)}: "${fyEsc(cut(g.sentence))}"${g.rows.length > 1 ? ' <small class="muted">show children</small>' : ''}</summary>`
          + `<div class="muted" data-fy-wg-skus>${g.rows.map(r => fyEsc(r.m.sku) + (r === md ? ' (the model)' : '')).join(', ')}</div></details>`).join('');
    }).join('')
    + (md.wrong.length ? '' : `<small class="muted">the model ${fyEsc(md.m.sku)} has none — the new child is written from it</small>`) + '</div>';
}
// our product's word and its own use (create-new.js CN_USE), the new child's size as the family writes it
function fyProductWord() { const p = (CL.wb && CL.wb.product) || (typeof cnProductOf === 'function' ? cnProductOf(CL.pt) : '') || String(CL.pt || '').toLowerCase().replace(/_/g, ' '); return String(p || '').trim(); }
/** Our rules' sentence for this product, in place of a wrong one: an "Includes" line → "1 Tablecloth 90x60 Inch."; else what the product is for
 *  ("A tablecloth for the dining table, …") — never a fact we do not have. */
function fyRulesSentence(headKey) {
  const prod = fyProductWord() || 'product';
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const F = typeof clF === 'function' ? clF() : null;
  const size = (F && F.fmt) || CL.size || '';
  if (/include|in the box|package|set|pack/i.test(headKey || '')) return `1 ${cap(prod)}${size ? ' ' + size : ''}.`;
  const says = typeof cnUseOf === 'function' ? cnUseOf(prod).says : '';
  return says ? `${/^[aeiou]/i.test(prod) ? 'An' : 'A'} ${prod.toLowerCase()} ${says}.` : `${cap(prod)}${size ? ', ' + size : ''}.`;
}
/** A text with its wrong-product sentence(s) replaced by our rules' sentence (the bullet's heading kept); search terms: the words removed. */
function fyFixWrong(text, f) {
  const group = fyGroupOf(CL.pt);
  const s = String(text || '');
  if (!group || !fyWrongIn(s, group)) return s;
  if (f === 'kw') {
    let k = s;
    FY_WRONG.filter(e => fyOtherOf(e, group)).forEach(e => { k = k.replace(new RegExp(e.re.source, 'giu'), '$1'); });
    return k.replace(/\s{2,}/g, ' ').trim();
  }
  const h = f === 'bullets' ? fyHead(s) : null;
  const body = h ? h.body : s;
  let done = false;
  const parts = fySentences(body).map(x => {
    if (!fyWrongIn(x, group)) return x;
    if (done) return '';                                   // a second wrong sentence in the same text: out
    done = true;
    return (/^\s/.test(x) ? ' ' : '') + fyRulesSentence(h ? h.key : '');
  });
  const nb = parts.join('').replace(/\s{2,}/g, ' ').trim();
  return h ? `${h.raw} ${nb}` : nb;
}
/** "Replace this sentence" (the new child): its prepared text and the text in its boxes — every step-3 row is written from these. */
function fyReplace(f, i) {
  const fix = v => (f === 'bullets' ? (Array.isArray(v) ? v.map((b, k) => (k === i || i < 0 ? fyFixWrong(b, f) : b)) : v) : fyFixWrong(v, f));
  const key = f === 'desc' ? 'desc' : f;
  let n = 0;
  if (CL.ai && CL.ai[f] && !CL.ai[f].err) { const was = JSON.stringify(CL.ai[f].text); CL.ai[f].text = fix(CL.ai[f].text); if (JSON.stringify(CL.ai[f].text) !== was) n++; if (CL.ai[f].left) CL.ai[f].left = CL.ai[f].left.filter(x => !/— wrong product$/.test(x)); }
  if (f === 'bullets') {
    // the boxes: the i-th FILLED bullet
    let k = -1;
    const was = JSON.stringify(CL.bullets || []);
    CL.bullets = (CL.bullets || []).map(b => { if (!String(b || '').trim()) return b; k++; return k === i || i < 0 ? fyFixWrong(b, f) : b; });
    if (JSON.stringify(CL.bullets) !== was) n++;
  } else if (CL[key] != null) { const was = CL[key]; CL[key] = fyFixWrong(CL[key], f); if (CL[key] !== was) n++; }
  // step 3: a row's own text too
  if (typeof FF !== 'undefined' && typeof ffS === 'function') {
    Object.values(ffS().over || {}).forEach(o => { if (!o) return; if (f === 'bullets' && Array.isArray(o.bullets)) o.bullets = fix(o.bullets); else if (f !== 'bullets' && o[key] != null) o[key] = fyFixWrong(o[key], f); });
    FF.memo.k = ''; FF.cmemo.clear(); FF.checked = null;
  }
  CL.msg = n ? `Replaced: ${f === 'bullets' ? `bullet ${i + 1}` : f === 'desc' ? 'the description' : f === 'kw' ? 'the search terms' : 'the title'} now talks about ${fyProductWord().toLowerCase() || 'this product'} only (our rules' sentence).` : CL.msg;
  if (typeof clDraftSoon === 'function') clDraftSoon();
  return n;
}
// the new child's text as it stands: the prepared suggestions, else the boxes
function fyNewText() {
  const pick = (f, v) => (CL.ai && CL.ai[f] && !CL.ai[f].err && CL.ai[f].text != null && !CL.ai[f].used ? CL.ai[f].text : v);
  return { title: pick('title', CL.title), bullets: pick('bullets', CL.bullets), desc: pick('desc', CL.desc), kw: pick('kw', CL.kw) };
}
const fyReplBtn = w => `<button type="button" class="ghost im-b" data-fy="repl" data-fy-f="${w.f}" data-fy-i="${w.i}">Replace this sentence</button>`;

/* ----- clicks ----- */
function fyClick(el) {
  const act = el.dataset.fy;
  // (13 Dec 2026) a sibling picked as the model (the one-click offer): the family's way is followed with it — Prepare writes from it
  if (act === 'model') { CL.fyModel = el.dataset.fyV || ''; CL.fyOn = true; CL.fy = null; FY.memo.k = ''; if (typeof FF !== 'undefined') { FF.memo.k = ''; FF.cmemo.clear(); } CL.msg = `The new child now follows ${CL.fyModel} — Prepare again to write it from that listing.`; if (typeof clDraftSoon === 'function') clDraftSoon(); return typeof clDraw === 'function' ? clDraw() : null; }
  if (act === 'all') return fyAnswer(true);
  if (act === 'one') return fyAnswer(false);
  const draw = () => (typeof clDraw === 'function' ? clDraw() : null);
  // a sentence about another product → our rules' sentence for this one (the new child; every row follows)
  if (act === 'repl') { fyReplace(el.dataset.fyF, Number(el.dataset.fyI)); return draw(); }
  // the seating table
  if (act === 'seatadd') { FY.seatEdit = (FY.seatEdit || fySeatRows().map(r => r.slice())).concat([['', '']]); return draw(); }
  if (act === 'seatdef') { FY.seatEdit = FY_SEATS_DEF.map(r => r.slice()); return draw(); }
  if (act === 'seatsave') return fySeatsSave(FY.seatEdit || fySeatRows()).then(r => { CL.msg = 'Seating table saved' + (r ? ' for the whole team.' : ' (this page only — not saved on the test site).'); draw(); return r; });
  return null;
}
/** The switch: ON / OFF by the person (it then stays so for this copy). */
function fySetOn(on) {
  CL.fyOn = !!on;
  FY.memo.k = '';
  if (typeof FF !== 'undefined') { FF.memo.k = ''; FF.cmemo.clear(); FF.checked = null; }
  if (typeof clDraftSoon === 'function') clDraftSoon();
  return typeof clDraw === 'function' ? clDraw() : null;
}
// a seating-table box typed in: kept in the editor until Save
function fySeatInput(el) {
  const [i, k] = String(el.dataset.fySeat).split('|').map(Number);
  FY.seatEdit = FY.seatEdit || fySeatRows().map(r => r.slice());
  if (FY.seatEdit[i]) FY.seatEdit[i][k] = el.value;
  return FY.seatEdit;
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('click', e => { const el = e.target && e.target.closest ? e.target.closest('[data-fy]') : null; if (el && !el.disabled) fyClick(el); });
  document.addEventListener('input', e => { const t = e.target; if (t && t.dataset && t.dataset.fySeat !== undefined) fySeatInput(t); });
  document.addEventListener('change', e => {
    const t = e.target;
    if (!t || !t.dataset) return;
    if (t.dataset.fyOn !== undefined) fySetOn(t.checked);
  });
}
