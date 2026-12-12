/* Create Listing — THE WRITING (3 Dec 2026). Item Highlights, bullet points, description and search terms written the way a top Amazon
 * copywriter writes them — from FACTS ONLY, never invented — in OUR format, with our proven words woven in. The house style, the title, the
 * wizard, Follow the family and every existing rule stay as they are: only the quality of the writing changes.
 *   Sources, in this order:
 *   1 our product facts — typed basics, the copied SKU's attributes, the template's values (material, size, shape, colour, pattern, print,
 *     care when known, pack); a tablecloth's seating from the team's seating table (family-format.js fySeatsFor)
 *   2 our PPC winning words (kw-win.js — search terms with 2+ orders: the family's; a new family: every family of the same product type)
 *   3 the bestseller scout's words (kw-win.js — ≥ 30 % of the top listings, no brands)
 *   4 the competitors (create-new.js, up to 5): the THEMES their bullets stress — never their wording (cnCopied flags a run of 8+ words)
 *   Item Highlights: 3–5 short true phrases, never the title again, ≤ 125. Bullets: the family's headings, order and style (else ours,
 *   "SIZE & FIT - …"), only the sentence after the heading written — BENEFIT → FACT → USE, 180–250 characters, each a different purpose.
 *   Description: 2–4 paragraphs, 800–1,500 characters — story, craft (only when hand block printed), material & care, size & fit,
 *   occasions & gifting, a closing line with the brand. Search keywords: PPC words first, then scout words, synonyms and buyer phrases,
 *   occasion / style words — never a title word, a repeat, another brand, filler or a care word; within the byte limit.
 *   The AI (ListingAI.gs new_listing / follow_family) is judged by cpyCheck field by field; a failing answer is replaced by these rules.
 *   Every field gets a score ("Bullets 92/100 — benefits ✓ facts ✓ PPC words 4 ✓ length ✓") and a line on why it is better.
 * Nothing here sends anything. Every name starts with cpy / CPY. */

const CPY_HL_MAX = 125;
const CPY_B_MIN = 300, CPY_B_MAX = 450, CPY_B_HARD = 500;          // (3 Dec 2026, 2nd) longer, richer bullets
const CPY_D_MIN = 800, CPY_D_MAX = 1500;
const CPY_SEP_DEF = ' | ';
// Claims we never make (Amazon's prohibited / unsupported claims), sale and shipping words, emojis
const CPY_BANNED = [/\bbest(?:[- ]selling|[- ]seller)?\b/i, /#\s?1\b/, /\bnumber one\b/i, /\beco[- ]?friendly\b/i, /\borganic\b/i, /\banti[- ]?bacterial\b/i, /\bnon[- ]?toxic\b/i,
  /\b100\s?% satisf/i, /\bsatisfaction guarantee/i, /\bguarantee[ds]?\b/i, /\bmoney[- ]back\b/i, /\b(?:free|fast|quick|express) (?:shipping|delivery)\b/i, /\bships? (?:free|fast)\b/i,
  /\bcheap(?:est)?\b/i, /\blowest price\b/i, /\bon sale\b/i, /\bdiscount\b/i, /\$\s?\d/, /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u,
  // (9 Dec 2026, 2nd) Amazon's pesticide claims (need an EPA registration — the listing is suppressed): kills / prevents mould, germs …
  /\b(?:kills?|killing|eliminates?|destroys?|prevents?|preventing|stops?|inhibits?|fights?)\b[^.!?;:]{0,30}\b(?:mou?lds?|mildew|germs?|bacteria|virus(?:es)?|fungus|fungi|spores?|mites?|bed ?bugs?|insects?|pests?)\b/i,
  /\b(?:mou?ld|mildew)[- ](?:proof|resistant|free|killer|killing)\b/i, /\banti[- ]?(?:microbial|viral|fungal|mou?ld|mildew)\b/i, /\bdisinfect(?:s|ing|ant)?\b/i, /\bsaniti[sz](?:es?|ing|er)\b/i];
const CPY_FILLER = /\b(?:this product is|it is very good|very good quality|high quality product|top quality|good quality)\b/i;
// Search keywords: never these (filler, subjective claims) — "decor" / "design" only inside a phrase
const CPY_KW_NO = /^(?:enhances?|enhancing|charms?|charming|best|#1|cheap|cheapest|perfect|premium|quality|amazing|beautiful|great|nice|elegant|stylish|luxury|luxurious|top|new|sale|gift-ready)$/i;
const CPY_KW_ALONE = /^(?:designs?|decor|décor|decorative|home|style|styles|look)$/i;
// claims a search word must not make about our cloth (a bestseller's feature, not ours): wrinkle free, waterproof, stain resistant …
const CPY_KW_CLAIM = /^(?:wrinkle|wrinkles|waterproof|water|stain|stains|spill|spillproof|resistant|proof|fade|durable|heavy|thick|vinyl|plastic|wipeable|non-iron)$/i;
// Word kinds our writing can weave in naturally (a PPC / scout word of another kind goes to the search keywords only)
const CPY_STYLE = ['farmhouse', 'boho', 'bohemian', 'rustic', 'vintage', 'modern', 'cottage', 'country', 'coastal', 'traditional', 'classic', 'minimalist', 'shabby', 'chic', 'french', 'mediterranean', 'indian', 'ethnic'];
const CPY_OCC = { party: 'parties', parties: 'parties', wedding: 'weddings', weddings: 'weddings', birthday: 'birthdays', birthdays: 'birthdays', picnic: 'picnics', picnics: 'picnics',
  buffet: 'buffets', banquet: 'banquets', brunch: 'brunches', housewarming: 'housewarmings', shower: 'bridal showers', showers: 'bridal showers', reception: 'receptions', receptions: 'receptions' };
// a PPC / scout word as written (singular) → a phrase that keeps it whole, so the word itself is in the text
const CPY_OCC_ONE = { party: 'party tables', wedding: 'wedding celebrations', birthday: 'birthday parties', picnic: 'picnic lunches', buffet: 'buffet spreads', banquet: 'banquet tables',
  brunch: 'brunch with friends', housewarming: 'housewarming parties', shower: 'shower brunches', reception: 'reception tables' };
const CPY_ROOM = { kitchen: 'the kitchen', dining: 'the dining room', patio: 'the patio', outdoor: 'outdoor tables', garden: 'the garden', restaurant: 'restaurants', cafe: 'cafés' };
// The competitors' themes we can speak to — only when the fact behind it is ours (learnt as themes, never as wording)
const CPY_THEMES = [
  { k: 'hand', re: /hand[\s-]*(?:block|print|made|crafted)|artisan|block[\s-]*print/i },
  { k: 'soft', re: /\bsoft|breathable|natural fib|cotton\b/i },
  { k: 'wash', re: /machine[\s-]*wash|washable|easy (?:to )?(?:clean|care)/i },
  { k: 'fit', re: /\bfits?\b|seats?\b|seating|people|guests|dimension|measure/i },
  { k: 'occasion', re: /party|wedding|holiday|dinner|everyday|occasion|gathering|picnic/i },
  { k: 'style', re: /farmhouse|boho|rustic|vintage|cottage|decor/i },
  { k: 'gift', re: /\bgift/i },
];
const CPY_HOUSE_HEADS = { fit: 'SIZE & FIT', design: 'UNIQUE DESIGN', material: 'SOFT FABRIC', care: 'EASY CARE', occasion: 'FOR EVERY OCCASION', gift: 'THOUGHTFUL GIFT', brand: 'MADE WITH CARE',
  decor: 'STYLE IT YOUR WAY', everyday: 'EVERYDAY TABLE' };
// (3 Dec 2026) the category maximum always (7 for TABLECLOTH): a purpose whose fact we do not have (care, the brand's India craft) gives its
// place to the next true one — styling the table, everyday use
const CPY_ORDER = ['fit', 'design', 'type', 'material', 'care', 'occasion', 'gift', 'brand', 'decor', 'everyday'];
// A heading's purpose by its words (the family's headings keep their words; only the sentence after them is written)
// (4 Dec 2026, part B) a heading about the product type's own parts (handles, closure, pockets …): 'type' — written only from known facts
const CPY_HEAD_PURPOSE = [[/handle|strap|closure|zip|pocket|lining|capacity|carry/i, 'type'], [/gift/i, 'gift'], [/care|wash|clean|maintain/i, 'care'], [/packag|includ|\bsize|\bfit|dimension|measure|what you get|in the box|seat/i, 'fit'],
  [/design|print|pattern|unique|handcraft|hand[\s-]?made|artisan|block|craft|\bart\b|embroider|woven|jacquard|tie[\s-]?dye/i, 'design'], [/material|fabric|cotton|linen|soft|quality|premium|feel|texture/i, 'material'],
  [/occasion|versatil|perfect for|\buse|decor|style|home|party|dining|everyday|ideal|table/i, 'occasion'], [/brand|promise|about|why|\bour\b|from|made in|made with/i, 'brand']];

const cpyLine = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
// (5 Dec 2026) a product word in the singular for a sentence ("Cloth Napkins" → "Cloth Napkin"; "Glass", "Christmas Tree Skirt" as they are)
const cpySing = p => String(p || '').replace(/(\p{L}{3,}?)(?<![su])s$/u, '$1');
const cpyCap = s => { const t = cpyLine(s); return t.charAt(0).toUpperCase() + t.slice(1); };
const cpyEsc = s => String(s == null ? '' : s).replace(/[<>&"]/g, ch => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[ch]));
const cpyRx = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const cpyHas = (text, w) => new RegExp(`(^|[^\\p{L}\\p{N}])${cpyRx(w)}(?=$|[^\\p{L}\\p{N}])`, 'iu').test(String(text || ''));
const cpyKey = w => String(w || '').toLowerCase().replace(/[^\p{L}\p{N}%-]+/gu, '');
const cpyToks = s => String(s || '').toLowerCase().split(/[^\p{L}\p{N}%-]+/u).filter(Boolean);
const cpyList = l => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
const cpyBytes = t => (typeof lrKwBytes === 'function' ? lrKwBytes(t) : (typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(String(t || '')).length : String(t || '').length));
const cpyKwMax = cfg => (typeof lrKwMax === 'function' ? lrKwMax(cfg || (typeof LR !== 'undefined' && LR) || {}) : 249);

/* ----- 1. THE FACTS ----- */
/** b: { pt, product, colour, size, shape, material, design, print, pack, care, brand, country, textile } → the facts the writing may state. */
function cpyFacts(b) {
  b = b || {};
  const f = { pt: String(b.pt || '').toUpperCase(), prod: cpyLine(b.product) || (typeof cnProductOf === 'function' ? cnProductOf(b.pt) : '') || 'Product', colour: cpyLine(b.colour),
    size: cpyLine(b.size), shape: cpyLine(b.shape), mat: cpyLine(b.material), design: typeof cnName === 'function' ? cnName(b.design || '') : cpyLine(b.design), print: cpyLine(b.print),
    pack: cpyLine(b.pack), care: cpyLine(b.care).replace(/\.$/, ''), brand: cpyLine(b.brand), country: cpyLine(b.country), textile: b.textile !== false };
  f.low = f.prod.split(' ').map(w => (typeof cpySeasonHits === 'function' && cpySeasonHits(w, { raw: true }).length ? w : w.toLowerCase())).join(' ');
  f.matLow = f.mat.replace(/\b(\d+)\s?%/, '$1%').toLowerCase();
  f.natural = /cotton|linen|jute|hemp|bamboo/i.test(f.mat);
  // (5 Dec 2026, print method) how it is made: Step 2's answer (b.method), else the print words given name it (print-method.js) — never assumed
  f.pm = typeof pmGet === 'function' ? (b.method !== undefined ? pmGet(b.method, b.methodOther) : pmFromWords(f.print)) : null;
  f.block = typeof pmGet === 'function' ? !!(f.pm && f.pm.kinds.has('block')) : f.textile && /block/i.test(f.print);
  f.hand = typeof pmGet === 'function' ? !!(f.pm && f.pm.hand) : f.textile && /hand|block/i.test(f.print);
  f.printy = typeof pmGet === 'function' ? !!(f.pm && f.pm.printy) : !!f.print;
  // our hand block printed textiles are made in India (the template's Country of Origin, our default India) — only then the artisans line
  f.india = f.block && (!f.country || /india/i.test(f.country));
  f.wash = /machine[\s-]*wash/i.test(f.care);
  // (9 Dec 2026, 2nd) WHAT'S TRUE FOR OUR PRODUCT (create-new.js cnTruth): the competitors' points ticked (and our own added) are facts
  // like the typed ones; the points offered and NOT ticked are claims no text may make (cpyNotTicked)
  const tr = b.truth && typeof b.truth === 'object' ? b.truth : null;
  f.truth = tr && Array.isArray(tr.yes) ? tr.yes.map(cpyLine).filter(Boolean) : [];
  f.notTrue = tr && Array.isArray(tr.no) ? tr.no.map(cpyLine).filter(Boolean) : [];
  // (9 Dec 2026, 2nd) the words of those points no ticked / typed fact has ("lavender", "rubber") — a text that says one says the point
  f.notWords = tr && tr.noWords ? [...tr.noWords].filter(w => w.length > 3) : [];
  if (f.truth.some(p => /machine[\s-]*wash/i.test(p))) f.wash = true;
  f.extra = b.extra && typeof b.extra === 'object' ? b.extra : {};             // (4 Dec 2026, part B) the type's own facts, when known
  f.brandFull = typeof cnBrandFull === 'function' ? cnBrandFull(f.brand) : f.brand;
  const nums = typeof aiNums === 'function' ? aiNums(f.size) : (f.size.match(/\d+(?:\.\d+)?/g) || []).map(Number);
  f.table = /TABLECLOTH|TABLE_?RUNNER|RUNNER|NAPKIN|PLACE_?MAT|TABLE_COVER/.test(f.pt) || /table|napkin|placemat|place mat/i.test(f.prod);
  // (5 Dec 2026) a cloth that lies over the table (drapes, a drop at the edges): a tablecloth / table cover / runner — never a napkin or placemat
  f.drape = f.table && (/TABLECLOTH|TABLE_COVER|RUNNER/.test(f.pt) || (!f.pt && /cloth|cover|runner/i.test(f.prod)));
  // (4 Dec 2026) a plain number is a round one's diameter only for a table linen (or a product with no type yet) — never a bag's "18"
  f.round = /round/i.test(f.size) || /round/i.test(f.shape) || (f.textile && nums.length === 1 && (f.table || !f.pt));
  const core = f.size.replace(/\s*(?:inch(?:es)?|"|in\.?)\b/gi, ' ').replace(/\bround\b/i, '').replace(/\s+/g, ' ').trim();
  f.core = f.textile ? core : f.size;
  f.sizeText = !f.size ? '' : !f.textile ? f.size : `${core} inches`;      // "it measures …"
  f.sizeAdj = !f.size ? '' : !f.textile ? f.size : f.round ? `${core} inch round` : `${core} inch`;            // "a 90x60 inch tablecloth"
  f.shapeLow = f.round ? '' : f.shape.toLowerCase();
  f.seats = f.table && /TABLECLOTH|TABLE_COVER/.test(f.pt) && typeof fySeatsFor === 'function' ? fySeatsFor(f.size) : '';
  f.seatsMax = (f.seats.match(/\d+/g) || []).map(Number).pop() || 0;
  f.kind = '';
  if (f.design && typeof FF_PATTERN_KIND !== 'undefined') { const t = ' ' + f.design.toLowerCase() + ' '; const k = FF_PATTERN_KIND.find(([re]) => re.test(t)); f.kind = k ? k[1][0].toLowerCase() : ''; }
  const packN = Number((f.pack.match(/\d+/) || [])[0]) || 0;
  f.one = packN > 1 ? `a ${f.pack.replace(/^\d+$/, 'pack of ' + packN).replace(/^(pack|set)/i, m => m.toLowerCase())} ${f.low}${/s$/.test(f.low) ? '' : 's'}` : `1 ${f.low}`;
  return f;
}

/* ----- 2 + 3. OUR WORDS: PPC winning words, the bestseller scout ----- */
/** The PPC terms with orders of every family of this product type (a new family has no ads of its own yet): [{ t, o }] by orders. */
function cpyPpcOfType(brand, pt) {
  if (typeof kwPpcModel !== 'function' || !pt) return [];
  const md = kwPpcModel(brand);
  if (!md) return [];
  const rows = (typeof HEALTH !== 'undefined' && HEALTH[brand] && HEALTH[brand].rows) || [];
  const fams = new Set();
  rows.forEach(r => { const m = typeof lmGet === 'function' ? lmGet(r.sku, brand) : null; if (m && String(m.pt || '').toUpperCase() === pt) fams.add(String(r.parent || r.asin)); });
  const sum = new Map();
  md.by.forEach((terms, fam) => { if (!fams.has(fam)) return; terms.forEach(b => { const x = sum.get(b.t) || { t: b.t, o: 0, c: 0 }; x.o += b.o; x.c += b.c; sum.set(b.t, x); }); });
  const min = typeof KW_PPC_MIN_ORDERS !== 'undefined' ? KW_PPC_MIN_ORDERS : 2;
  return [...sum.values()].filter(x => x.o >= min).sort((a, z) => z.o - a.o || z.c - a.c);
}
/** → { ppc: [{ w, term, orders }], scout: [{ w }] } — the words this listing may take (kw-win.js filters: its shape, colour, size, no brand). */
function cpyWords(c, f) {
  const out = { ppc: [], scout: [] };
  if (!c) return out;
  let win = [];
  try { win = typeof aiWinWords === 'function' ? aiWinWords(c, '') : []; } catch (e) { win = []; }
  win.forEach(e => { const w = String(e.w || '').toLowerCase(); if (!w) return; (e.src === 'ppc' ? out.ppc : out.scout).push({ w, term: e.term || w, orders: e.orders || 0 }); });
  // a new family: the PPC terms of our other families of the same product type
  if (!out.ppc.length && typeof kwWordFilter === 'function' && typeof kwWords === 'function') {
    try {
      const item = { brand: c.brand, sku: c.sku, title: c.now && c.now.title, kw: '', facts: c.facts, pt: f.pt, cfg: c.cfg };
      const flt = kwWordFilter(item, c.cfg), seen = new Set();
      cpyPpcOfType(c.brand, f.pt).forEach(t => {
        const ww = kwWords(t.t);
        if (flt.term(ww.keys, t.t, ww.words)) return;
        ww.keys.forEach((k, j) => { const w = String(ww.words[j]).toLowerCase(); if (seen.has(w) || !flt.word(k, ww.words[j])) return; seen.add(w); out.ppc.push({ w, term: t.t, orders: t.o }); });
      });
      out.scout = out.scout.filter(x => !out.ppc.some(p => p.w === x.w));
    } catch (e) { /* without them */ }
  }
  return out;
}
/** The competitors' themes, most stressed first (only the theme keys — their wording is never used). */
function cpyThemes(comps) {
  const n = new Map();
  (comps || []).forEach(cp => {
    const text = [cp.title].concat(cp.bullets || [], [cp.hl || '', cp.desc || '']).join(' ');
    CPY_THEMES.forEach(t => { if (t.re.test(text)) n.set(t.k, (n.get(t.k) || 0) + 1); });
  });
  return [...n.entries()].sort((a, z) => z[1] - a[1]).map(([k]) => k);
}
// The style / occasion / room words among our words (PPC first), each as the writing uses it
function cpyKinds(W) {
  const all = (W.ppc || []).concat(W.scout || []).map(x => x.w);
  const styles = [...new Set(all.filter(w => CPY_STYLE.includes(w)))].slice(0, 3);
  const occ = [...new Set(all.map(w => CPY_OCC_ONE[w] || CPY_OCC[w]).filter(Boolean))];
  const rooms = [...new Set(all.map(w => CPY_ROOM[w]).filter(Boolean))].slice(0, 3);
  return { styles, occ, rooms };
}

/* ----- ITEM HIGHLIGHTS (3 Dec 2026, 2nd): ONE natural keyword phrase, generic — no colour, size, seats, brand or gift fluff; no "|".
 * [Decorative + style / pattern / print / material words] + [product phrase] + "for" + [uses / rooms], [occasions] + "Decor", Title Case,
 * ≤ 125 characters and most of the space used (110–125), e.g. our team's "Decorative Boho Floral Farmhouse Reusable Card Table Cloth for
 * Dining, Kitchen, Wedding Thanksgiving Christmas Mahjong Decor". Words: PPC + scout words, the competitors' themes, our facts — only true. */
const CPY_HL_OCC = { weddings: 'Wedding', parties: 'Party', birthdays: 'Birthday', picnics: 'Picnic', buffets: 'Buffet', banquets: 'Banquet', brunches: 'Brunch', housewarmings: 'Housewarming', 'bridal showers': 'Shower', receptions: 'Reception' };
const CPY_HL_ROOM = { 'the kitchen': 'Kitchen', 'the dining room': 'Dining', 'the patio': 'Patio', 'outdoor tables': 'Outdoor', 'the garden': 'Garden', restaurants: 'Restaurant', 'cafés': 'Cafe' };
// (4 Dec 2026) The product said in OTHER words than the title's — the first that repeats no title word ("Tablecloth" in the title →
// "Table Cover"; "table cloth" = "tablecloth"); no shape (the title says it, and every row has its own)
const CPY_HL_PROD = [[/tablecloth|table cover/i, ['Table Cover', 'Table Linen', 'Dining Linen']], [/napkin/i, ['Cloth Napkins', 'Dinner Napkins', 'Table Linens', 'Serviettes']], [/runner/i, ['Table Runner', 'Dresser Scarf', 'Table Linen']],
  [/placemat|place mat/i, ['Placemats', 'Table Mats', 'Table Linens']], [/pillow|cushion/i, ['Throw Pillow Cover', 'Cushion Cover', 'Pillowcase']]];
// more true words when the title has taken many of ours (style / decor words, occasions, uses — never a season)
const CPY_HL_MORE_OCC = ['Wedding', 'Brunch', 'Housewarming', 'Gathering'];
const CPY_HL_MORE_USE = ['Patio', 'Outdoor'];
// (4 Dec 2026, part B) occasions that are a table's (never in a tote bag's or a pillow cover's highlights)
const CPY_HL_TABLE_OCC = /^(?:Buffet|Banquet|Picnic|Brunch|Reception|Dinner|Dining|Gathering)$/;

/* ----- ITEM HIGHLIGHTS NEVER REPEAT A WORD OF THE TITLE (4 Dec 2026) -----
 * Case-insensitive; singular = plural (cloth / cloths, party / parties); joined = split ("tablecloth" = "table cloth", "blockprint" =
 * "block print"); a word's -ed / -ing form is the word (printed = print). Only the small connector words may repeat. */
const CPY_SMALL = new Set(['for', 'and', 'with', 'the', 'of', 'a', 'an', 'in', 'on', 'to']);
/** A word's comparable form: lower case, letters and digits only, singular, without -ed / -ing. */
function cpyStem(w) {
  let s = String(w || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  if (s.length > 4 && /ies$/.test(s)) s = s.slice(0, -3) + 'y';
  else if (s.length > 4 && /(?:ches|shes|sses|xes|zes)$/.test(s)) s = s.slice(0, -2);
  else if (s.length > 3 && /s$/.test(s) && !/(?:ss|us|is)$/.test(s)) s = s.slice(0, -1);
  if (s.length > 5 && /ed$/.test(s)) s = s.slice(0, -2);
  else if (s.length > 6 && /ing$/.test(s)) s = s.slice(0, -3);
  return s;
}
const cpyWordList = t => String(t || '').split(/[^\p{L}\p{N}%]+/u).filter(Boolean);
const cpyCountsAsWord = w => !CPY_SMALL.has(String(w).toLowerCase()) && !/\d/.test(w);
/** The title's words as comparable forms: each word, and each two neighbours joined ("table" + "cloth" → "tablecloth"). */
function cpyTitleWords(title) {
  const ws = cpyWordList(title).filter(cpyCountsAsWord), set = new Set();
  ws.forEach((w, i) => { set.add(cpyStem(w)); if (ws[i + 1]) set.add(cpyStem(w + ws[i + 1])); });
  set.delete('');
  return set;
}
/** Every title a New listing may end with — the options and each made longer by cpyTitleLong (the material, the design, the pattern's
 *  kind put in) — as one text: Item Highlights repeat none of its words, whichever title is picked. */
function cpyHlTitleOf(titles, f, lim) {
  lim = lim || {};
  const all = (titles || []).map(cpyLine).filter(Boolean);
  const longer = f ? all.map(t => { try { return cpyTitleLong(t, f, { min: lim.min || 60, max: lim.max || 75 }); } catch (e) { return ''; } }) : [];
  return [...new Set(all.concat(longer).filter(Boolean))].join(' ');
}
/** The title's words a text repeats: ['hand', 'block', 'table cloth'] ([] = none). */
function cpyHlRepeats(text, title) {
  const T = cpyTitleWords(title);
  if (!T.size) return [];
  const ws = cpyWordList(text), out = [];
  for (let i = 0; i < ws.length; i++) {
    const w = ws[i];
    if (!cpyCountsAsWord(w)) continue;
    const nx = ws[i + 1];
    if (nx && cpyCountsAsWord(nx) && !T.has(cpyStem(w)) && T.has(cpyStem(w + nx))) { out.push(`${w} ${nx}`.toLowerCase()); i++; continue; }
    if (T.has(cpyStem(w))) out.push(w.toLowerCase());
  }
  return [...new Set(out)];
}
// Style / occasion / room words the competitors' own text uses (a theme — the word, never their sentence)
function cpyCompWords(comps) {
  const text = ' ' + (comps || []).map(cp => [cp.title].concat(cp.bullets || [], [cp.hl || '']).join(' ')).join(' ').toLowerCase().replace(/[^a-z ]+/g, ' ') + ' ';
  const has = w => text.includes(' ' + w + ' ');
  return { styles: CPY_STYLE.filter(has), occ: Object.keys(CPY_OCC).filter(has).map(w => CPY_OCC[w]), rooms: Object.keys(CPY_ROOM).filter(has).map(w => CPY_ROOM[w]) };
}
/** Is a text the title again (or nearly)? Most of its words are the title's. */
function cpyNearTitle(text, title) {
  const a = cpyToks(text).filter(w => w.length > 2), t = new Set(cpyToks(title).map(w => w.replace(/(ed|s)$/, '')));
  if (!a.length || !t.size) return false;
  const same = a.filter(w => t.has(w.replace(/(ed|s)$/, ''))).length;
  return same / a.length >= 0.6 || cpyLine(text).toLowerCase() === cpyLine(title).toLowerCase();
}
function cpyHl(f, W, themes, o) {
  o = o || {};
  const max = o.max || CPY_HL_MAX, K = cpyKinds(W), C = cpyCompWords(o.comps), title = o.title || '';
  // (4 Dec 2026) never a word of the title: every word / phrase that repeats one is left out (the print words, the material, the shape,
  // the product word, the colour, the brand, the size), and the product is said in other words ("Table Cover")
  const fresh = p => !p || !cpyHlRepeats(p, title).length;
  const uniq = l => [...new Set(l.filter(Boolean))].filter(fresh);
  const styles = uniq(K.styles.concat(C.styles).map(cpyCap));
  const matWord = f.mat ? cpyCap(f.mat.replace(/\d+\s?%/g, '').replace(/\s+/g, ' ').trim()) : '';
  const print = typeof pmHlWord === 'function' ? pmHlWord(f) : f.block ? 'Hand Block Printed' : f.hand ? 'Hand Printed' : '';
  const prodHit = CPY_HL_PROD.find(([re]) => re.test(f.prod) || re.test(f.pt.replace(/_/g, ' ')));
  const last = cpyToks(f.prod).pop() || '';
  // (4 Dec 2026, part B) …or one our listings of this type use ("Shopping Bag" for a tote bag), the most used first
  const ownT = !f.table && f.pt ? cpyVocStats().by.get(f.pt) : null;
  const ownProd = !prodHit && last && ownT ? [...ownT.df.entries()].filter(([k]) => k.includes(' ') && k.split(' ')[1] === cpyVKey(last)).sort((a, z) => z[1] - a[1])
    .map(([k]) => (ownT.word.get(k) || '').replace(/\b\p{L}/gu, ch => ch.toUpperCase())).filter(Boolean) : [];
  // the uses our highlights of this type name after "for" ("Groceries, Beach and Errands")
  const ownAll = ownT ? (() => { const n = new Map(); ownT.hls.forEach(h => { const m = h.match(/\bfor\s+(.+)$/i); if (m) m[1].split(/,|\band\b|&/i).map(cpyLine).filter(x => x && x.split(' ').length <= 2 && !/\d/.test(x)).forEach(x => { const k = cpyCap(x.toLowerCase()).replace(/\b\p{L}/gu, ch => ch.toUpperCase()); n.set(k, (n.get(k) || 0) + 1); }); });
    return [...n.entries()].sort((a, z) => z[1] - a[1]).map(([k]) => k); })() : [];
  // (5 Dec 2026) uses apart from occasions: "Christmas Gift" is an occasion (in season: "Christmas"), never a use
  const ownUses = ownAll.filter(x => !cpyOccKind(x));
  const seasonOcc = ((o.tw && o.tw.occ) || []).concat(ownAll.map(x => { const k = cpyOccKind(x); return k && k.k === 'season' && k.state === 'in' ? k.name : ''; })).filter(Boolean).map(w => w.replace(/\b\p{L}/gu, ch => ch.toUpperCase()));
  const learnt = !prodHit && last ? ownProd.concat([...new Set((W.ppc || []).concat(W.scout || []).map(x => cpyLine(x.term || x.w)).filter(t => t.split(' ').length > 1 && cpyStem(cpyToks(t).pop()) === cpyStem(last)).map(t => t.replace(/\b\p{L}/gu, ch => ch.toUpperCase())))]) : [];
  const prod = (prodHit ? prodHit[1] : learnt.concat([f.prod])).find(fresh) || '';
  // (the learnt list above: our listings' phrases, then PPC / scout terms)
  const twUses = ((o.tw && o.tw.uses) || []).map(u => u.replace(/^(?:the|a|an)\s+/i, '').replace(/\b\p{L}/gu, ch => ch.toUpperCase()));
  const uses = f.table ? uniq(['Dining', 'Kitchen'].concat(K.rooms.concat(C.rooms).map(r => CPY_HL_ROOM[r]))) : uniq(twUses.concat(ownUses)).filter(w => !CPY_HL_TABLE_OCC.test(w)).slice(0, 7);
  const occWord = x => CPY_HL_OCC[x] || cpyCap((Object.keys(CPY_OCC_ONE).find(k => CPY_OCC_ONE[k] === x) || ''));
  const occ = !f.textile ? [] : f.table ? uniq(K.occ.concat(C.occ).map(occWord).concat(['Party', 'Holiday', 'Birthday', 'Picnic', 'Buffet', 'Everyday']))
    : uniq(seasonOcc.concat(K.occ.concat(C.occ).map(occWord)).filter(w => !CPY_HL_TABLE_OCC.test(w)).concat(['Everyday', 'Holiday', 'Birthday', 'Weekend'])).filter(w => !uses.some(x => cpyHas(x, w)));
  const keep = w => (fresh(w) ? w : '');
  // what is in: [kind, words…] per part; the first of each part always, the rest added while the phrase fits
  const sel = { pre1: [keep('Decorative'), styles[0]], pre2: [], kind: f.kind ? keep(cpyCap(f.kind)) : '', print: keep(print), mat: keep(matWord), reuse: f.table ? keep('Reusable') : '',
    wash: f.wash ? keep('Washable') : '', uses: uses.slice(0, 2), occ: occ.slice(0, 1) };
  const decor = f.table && fresh('Decor') ? ' Decor' : '';
  // (4 Dec 2026, part B) not a table linen: a style word always leads (the top-up below may not run when its uses fill the phrase)
  if (!f.table && f.textile && !sel.pre1[1]) sel.pre1 = [sel.pre1[0], uniq(CPY_STYLE_DEF.map(cpyCap))[0]];
  if (!f.table) sel.uses = uses.slice(0, 4);
  const make = s => {
    const pre = [...new Set(s.pre1.concat([s.kind], s.pre2, [s.print, s.mat, s.wash, s.reuse]).filter(Boolean))];
    const tail = s.uses.length ? ` for ${s.uses.concat(s.occ.length ? [s.occ.join(' ')] : []).join(', ')}` : s.occ.length ? ` for ${s.occ.join(' ')}` : '';
    return `${pre.join(' ')} ${prod}${tail}${decor}`.replace(/\s+/g, ' ').trim();
  };
  const fill = list => list.forEach(([k, w]) => { if (!w || sel[k].includes(w)) return; const t = Object.assign({}, sel, { [k]: sel[k].concat([w]) }); if (make(t).length <= max) Object.assign(sel, t); });
  // more words while they fit: the next occasion, the next style, the next use, in turn
  const more = [];
  for (let i = 1; i < 8; i++) { if (occ[i]) more.push(['occ', occ[i]]); if (styles[i]) more.push(['pre2', styles[i]]); if (uses[i + 1]) more.push(['uses', uses[i + 1]]); }
  fill(more);
  // (4 Dec 2026) still short of 110 (the title took many of our words): the decor styles our bullets pair it with first, then more
  // occasions and uses
  if (make(sel).length < (o.aim || 110) && f.textile) {
    const extra = [];
    const st = uniq(CPY_STYLE_DEF.map(cpyCap)).filter(w => !sel.pre1.includes(w) && !sel.pre2.includes(w)), oc = uniq(f.table ? CPY_HL_MORE_OCC : CPY_HL_MORE_OCC.filter(w => !CPY_HL_TABLE_OCC.test(w))), us = f.table ? uniq(CPY_HL_MORE_USE) : [];
    if (!sel.pre1[1] && st.length) sel.pre1 = [sel.pre1[0], st.shift()];
    for (let i = 0; i < 6; i++) { if (st[i]) extra.push(['pre2', st[i]]); if (oc[i]) extra.push(['occ', oc[i]]); if (us[i]) extra.push(['uses', us[i]]); }
    fill(extra);
  }
  let hl = make(sel);
  // over the limit even so: the optional words go, the last first
  for (const k of ['wash', 'reuse', 'mat', 'kind']) { if (hl.length <= max) break; sel[k] = ''; hl = make(sel); }
  // last guard: two neighbouring words that together make a title word ("Table" + "Cloth") — the second goes
  return cpyHlStrip(hl, title);
}
/** (5 Dec 2026) Item Highlights without the words a title says (a row's title made longer with one): each repeated word / phrase goes. */
function cpyHlStrip(hl, title) {
  hl = String(hl || '');
  const rep = cpyHlRepeats(hl, title);
  if (rep.length) rep.forEach(r => { hl = hl.replace(new RegExp(`(^|\\s)${r.split(' ').map(cpyRx).join('\\s+')}(?=\\s|,|$)`, 'gi'), (m, p) => p + (r.includes(' ') ? m.trim().split(/\s+/)[0] : '')); });
  return hl.replace(/\s+,/g, ',').replace(/,\s*,/g, ',').replace(/\s{2,}/g, ' ').replace(/\bfor\s*,\s*/i, 'for ').trim();
}
// (kept for older drafts' family highlights) the separator a text uses
const cpySepOf = texts => { const t = (texts || []).filter(Boolean).join(' '); return /\s\|\s/.test(t) || !t ? CPY_SEP_DEF : /,\s/.test(t) ? ', ' : CPY_SEP_DEF; };

/* ----- BULLET POINTS (3 Dec 2026, 2nd): 300–450 characters — BENEFIT → 2–3 concrete facts / details → who / where / when → a small
 * reassurance (fit, care when known). What the buyer sees and feels, how it looks on the table, the tables / rooms / occasions, the decor
 * styles it pairs with, what is in the pack. PPC / scout words woven in once (each in one bullet only). ----- */
const CPY_STYLE_DEF = ['boho', 'farmhouse', 'cottage', 'rustic', 'modern'];
/** The sentences of one purpose, best first (falsy = a fact we do not have: left out). */
/** (5 Dec 2026) Every true sentence our rules can write for this listing (all purposes; a napkin / placemat never the table cloth's) — what
 *  the self-check (create-quality.js cqSelfFix) makes a bullet up from after taking a sentence out. ctx: cpyCtxNew / cpyCtxClone's. */
function cpySentencePool(ctx) {
  const f = ctx.f, W = ctx.W || { ppc: [], scout: [] }, tw = ctx.tw;
  const K = Object.assign(cpyKinds(W), { compStyles: cpyCompWords(ctx.comps || []).styles, uses: (tw && tw.uses) || [], twOcc: (tw && tw.occ) || [], reuse: !!(tw && tw.reuse), carry: !!(tw && tw.carry) });
  const out = [];
  CPY_ORDER.forEach(p => { if (f.table && !f.drape && /^(?:decor|everyday)$/.test(p)) return; cpyPieces(p, f, K, new Set()).filter(Boolean).forEach(s => { if (!out.includes(s)) out.push(s); }); });
  return out;
}
// (5 Dec 2026) an assorted set, in the facts typed in Step 2 ("What's in the set?") only — never a made-up count
function cpyAssortedLine(f) {
  const a = f.assorted, L = f.low;
  if (!a) return '';
  const many = /s$/.test(L) ? L : `${L}s`;
  return `${a.n > 1 ? `A set of ${a.n} ${many}` : `Every ${L}`} in assorted ${f.block ? 'hand block prints' : f.printy ? 'prints' : 'designs'}${a.designs ? `, ${a.designs} different designs` : ''}${a.mix === 'mixed' ? ' in mixed colours' : a.mix === 'same' ? ' in one colour family' : ''}${a.colours ? ` (${a.colours})` : ''}${f.block ? ' — printed by hand, so no two sets are exactly alike' : ''}.`;
}
function cpyPieces(purpose, f, K, used) {
  if (purpose === 'design' && f.assorted) { const base = cpyPieces(purpose, Object.assign({}, f, { assorted: null }), K, used); return [cpyAssortedLine(f)].concat(base.slice(1)); }
  const L = f.low, col = f.colour, mat = f.matLow || 'fabric', occ = K.occ, rooms = K.rooms;
  const styles = [...new Set(K.styles.concat(K.compStyles || [], CPY_STYLE_DEF))].slice(0, 5);
  const matBase = f.mat ? f.mat.replace(/\d+\s?%/g, '').trim().toLowerCase() : '';
  // (4 Dec 2026, part B) any product that is not a table linen (a tote bag, a pillow cover, an apron …): the same purposes in neutral words
  // about the product itself — never a table, a place setting, plates or a drape (a table linen's sentences below stay exactly as they were)
  if (!f.table) {
    const one = f.one.charAt(0).toLowerCase() + f.one.slice(1);
    // (4 Dec 2026, writing) the same quality as a table linen's: 300–450 characters, BENEFIT → 2–3 concrete facts → who / where / when →
    // a small reassurance — with the type's OWN uses and themes (learned: our listings, the reference, PPC, scout, competitors), never a
    // copied sentence, never another type's word, never a claim about a part we know nothing of
    const U = (K.uses || []).slice(0, 8), u = (a, b) => cpyList(U.slice(a, b));
    // (5 Dec 2026) the occasions learned for the type (in-season seasons, year-round days) join the PPC ones — only here and in the gift bullet
    const occN = [...new Set(occ.filter(x => !/\btables?\b/i.test(x)).concat(K.twOcc || []))];
    const designOf = f.design ? `the ${f.design}${f.kind && !cpyHas(f.design, f.kind) ? ' ' + f.kind : ''} pattern` : '';
    switch (purpose) {
      case 'fit': return [
        f.sizeText ? `A practical everyday size: this ${L} measures ${f.sizeText}${f.shapeLow ? ` (${f.shapeLow})` : ''}${U.length ? `, ready for ${u(0, 3)}` : ''}.` : `A ${L} made for every day${U.length ? `, ready for ${u(0, 3)}` : ''}.`,
        `You get ${one}${col ? ` in ${col}` : ''}${f.mat ? `, made of ${f.matLow}` : ''}.`,
        U.length > 3 ? `It is just as handy for ${u(3, 6)}, so it earns its place every day of the week.` : 'It is a handy piece to keep close, wherever the day takes you.',
        K.carry ? 'An everyday carry that keeps what you need close at hand.' : `One ${L} that works hard on busy weekdays and slow weekends alike.`,
        'Check the measurements in the details before you order, so it is the size you have in mind.',
      ];
      case 'design': return [
        f.design ? `Made to be noticed: ${designOf} in ${col || 'its colors'} gives this ${L} real character.`
          : col ? `Made to be noticed: this ${col} ${L} has ${f.hand ? 'the warmth of real handcraft' : 'fresh, easy character'}.` : f.hand ? `Made to be noticed: this ${L} has the warmth of real handcraft.` : `Made to be noticed: this ${L} has fresh, easy character.`,
        typeof pmMakeLine === 'function' ? pmMakeLine(f, L) : f.block && `Every ${L} is hand block printed${f.india ? ' by artisans in India' : ''} with carved wooden blocks, so each piece carries small variations that make it one of a kind.`,
        typeof pmLookLine === 'function' ? pmLookLine(f, false) : 'The print looks crisp and adds color without feeling busy.',
        `It goes easily with neutral colors and natural textures${U.length ? `, and brings a cheerful touch to ${u(0, 2)}` : ''}.`,
        f.hand ? 'No two pieces are exactly alike, a sign of real handwork rather than a flaw.' : `It suits ${cpyList(styles.slice(0, 3))} style alike.`,
      ];
      case 'material': return f.mat ? [
        f.natural ? `Soft, breathable ${mat} that feels natural to the touch.` : `Smooth ${mat} that is pleasant to the touch.`,
        'It has a relaxed, natural texture you can see and feel.',
        `Comfortable to use every day${U.length ? `, for ${u(0, 3)} alike` : ''}, yet polished enough to show off.`,
        'Light and easy to fold away when you are not using it.',
        f.natural && matBase && `${cpyCap(matBase)} is a timeless, natural choice${f.wash ? ' that washes easily' : ''}.`,
      ] : [];
      case 'care': return f.care ? [
        f.wash ? 'Easy care for busy days.' : 'Simple to look after.',
        `${cpyCap(f.care)}.`,
        `${f.wash ? 'Put it in the washing machine' : 'Follow the care label'} and it is ready to use again${U.length ? ` for ${u(0, 2)}` : ''}.`,
        f.wash ? 'A practical, reusable choice for every day.' : 'Following the label keeps the colors looking fresh for longer.',
        'A little care keeps it looking its best for a long time.',
      ] : [];
      case 'occasion': return [
        K.carry ? `Your everyday carry, from the first errand of the morning to the last stop of the day.` : `A ${L} for every day and every occasion.`,
        U.length ? `Use it for ${u(0, 5)}${U.length > 5 ? ` — or ${u(5, 7)}` : ''}.` : 'Made to be used and enjoyed every day.',
        K.reuse && 'Reusable, so it can take the place of single-use plastic again and again.',
        `It suits ${cpyList(styles)} style, from relaxed weekends to dressed-up days out.`,
        occN.length ? `Lovely for ${cpyList(occN.slice(0, 4))} and the days in between.` : 'Made to be used and enjoyed, season after season.',
      ];
      case 'gift': return [
        'A thoughtful gift for friends and family, and anyone who loves pretty, useful things.',
        `The ${col ? col + ' ' : ''}${f.design ? f.design + ' ' : ''}${L} makes a memorable birthday, holiday or just-because gift that gets used again and again.`,
        U.length ? `Useful for ${u(0, 3)}, it is a present that never sits in a drawer.` : 'It is a present that never sits in a drawer.',
        f.hand && 'Handmade pieces like this are always a welcome surprise.',
        'Beautiful and useful, long after the day it was given.',
      ];
      case 'brand': return f.india ? [
        `From ${f.brandFull || 'our studio'}: hand block printed textiles made in India.`,
        'Each design is printed by hand with carved wooden blocks, a craft passed down through generations, and finished for everyday use.',
        'Our patterns and colors are chosen to feel fresh and current while keeping the character of traditional block printing.',
        'A piece that feels personal and made with care.',
      ] : [];
      case 'type': return !cpyTypePieces(f).length ? [] : cpyTypePieces(f).concat([U.length ? `Made for ${u(0, 3)} and everything in between.` : '',
        K.carry ? 'An everyday carry that keeps what you need close at hand.' : '', 'The photos and details show it up close, so you know just what you are getting.'].filter(Boolean));
      default: return [];
    }
  }
  switch (purpose) {
    case 'type': return cpyTypePieces(f);
    case 'fit': return [
      // (5 Dec 2026) only a cloth that lies over the table drapes over its edges (a tablecloth, a runner); a napkin / placemat its own words
      !f.drape ? (f.sizeAdj ? `A generous ${f.sizeAdj}${f.shapeLow ? ' ' + f.shapeLow : ''} ${L}, ${/napkin/i.test(L) ? 'a comfortable size for the lap and for every place at the table' : 'sized for one place setting'}.` : `A ${L} that dresses up every place at the table.`)
        : f.sizeAdj ? `A generous ${f.sizeAdj}${f.shapeLow ? ' ' + f.shapeLow : ''} ${L} that drapes neatly over the edges and frames every place setting.` : `A ${L} that dresses up the table and frames every place setting.`,
      f.seats && `It seats ${f.seats} people comfortably, with room for plates, glasses and a centerpiece.`,
      `You get ${f.one.charAt(0).toLowerCase() + f.one.slice(1)}${col ? ` in ${col}` : ''}, ready to set the table.`,
      f.drape && 'Measure your table first and allow a 6 to 12 inch drop on each side for a tailored look.',
      f.drape && 'Between two sizes? The larger one gives a fuller, more graceful fall at the corners.',
    ];
    case 'design': return [
      f.design ? `The ${f.design}${f.kind && !cpyHas(f.design, f.kind) ? ' ' + f.kind : ''} pattern in ${col || 'its colors'} brings real character to your table.`
        : col ? `This ${col} ${L} brings ${f.hand ? 'the warmth of real handcraft' : 'fresh character'} to your table.` : f.hand ? 'Bring the warmth of real handcraft to your table.' : 'Bring fresh character to your table.',
      typeof pmMakeLine === 'function' ? pmMakeLine(f, L) : f.block && `Every ${L} is hand block printed${f.india ? ' by artisans in India' : ''} with carved wooden blocks, so each piece carries small variations that make it one of a kind.`,
      typeof pmLookLine === 'function' ? pmLookLine(f, true) : 'The print looks crisp across the whole table and adds color without overpowering your plates.',
      'It sits happily beside plain white dishes, wood and rattan, or bold patterned tableware.',
      f.hand && 'No two pieces are exactly alike, a sign of real handwork rather than a flaw.',
    ];
    case 'material': return f.mat ? [
      f.natural ? `Soft, breathable ${mat} that ${f.drape ? 'drapes beautifully' : 'folds neatly'} and feels natural to the touch.` : `Smooth ${mat} that lays neatly and is pleasant to the touch.`,
      f.drape ? 'It lays smooth under plates and glasses and gives the table a relaxed, natural texture you can see and feel.' : 'It gives every place at the table a relaxed, natural texture you can see and feel.',
      f.drape ? 'Light enough to fold into a drawer, yet it hangs nicely at the edges once it is on the table.' : 'Light enough to fold into a drawer, and quick to bring out for guests.',
      'Comfortable for family breakfasts, yet polished enough for guests and special dinners.',
      f.natural && matBase && `${cpyCap(matBase)} is a timeless choice for table linens.`,
    ] : [];
    case 'care': return f.care ? [
      f.wash ? 'Easy care for busy homes.' : 'Simple to look after.',
      `${cpyCap(f.care)}.`,
      `After a long dinner, ${f.wash ? 'put it in the washing machine' : 'follow the care label'} and it is ready for the next gathering.`,
      'Fold it away after the meal, or leave it on the table for weekday use.',
      f.wash ? `A practical, reusable choice that saves on disposable ${f.drape ? 'table covers' : /napkin/i.test(L) ? 'paper napkins' : 'paper mats'}.` : 'Following the label keeps the colors looking fresh for longer.',
    ] : [];
    case 'occasion': {
      const base = p => p.split(' ')[0].replace(/s$/, '');
      const list = ['everyday dining', 'family dinners', 'holiday gatherings'].concat(occ, ['birthday parties', 'weddings', 'housewarmings'].filter(d => !occ.some(o => base(o) === base(d))));
      return [
        'Set a welcoming table for every occasion.',
        `Lovely for ${cpyList([...new Set(list)].slice(0, 6))}${rooms.length ? `, in ${cpyList(rooms)}` : ''}.`,
        `It pairs beautifully with ${cpyList(styles)} decor, from relaxed weekend brunches to dressed-up evenings.`,
        'Dress it up with candles and flowers, or keep it simple for weeknight meals.',
        f.table && 'It works on dining tables, kitchen islands, buffets and outdoor tables alike.',
      ];
    }
    case 'gift': return [
      'A thoughtful gift for hosts, newlyweds and anyone who loves to entertain.',
      `The ${col ? col + ' ' : ''}${f.design ? f.design + ' ' : ''}${L} makes a memorable housewarming, anniversary or hostess gift that gets used again and again.`,
      f.hand && 'Handmade pieces like this are always a welcome surprise.',
      'Choose the size that suits their table, and it becomes a piece they reach for at every get-together.',
      'Beautiful and useful, long after the celebration is over.',
    ];
    case 'brand': return f.india ? [
      `From ${f.brandFull || 'our studio'}: hand block printed home textiles made in India.`,
      'Each design is printed by hand with carved wooden blocks, a craft passed down through generations, and finished for daily use at home.',
      'Our patterns and colors are chosen to feel fresh and current while keeping the character of traditional block printing.',
      'A table that feels personal and made with care.',
    ] : [];
    case 'decor': return f.table ? [
      'Make the table the centerpiece of the room.',
      'Layer it with chargers, candles and a low arrangement of greenery or flowers for a finished, put-together look.',
      `The ${col ? col + ' ' : ''}${f.kind ? f.kind + ' print' : 'color'} works with wood, brass and white ceramics, and changes the feel of the room without new furniture.`,
      'Swap it in with the seasons, or keep it out all year as part of your everyday decor.',
      'A simple way to refresh the room before guests arrive.',
    ] : [];
    case 'everyday': return f.table ? [
      'Made for real, everyday meals, not just special occasions.',
      `It covers the table during breakfast, lunch, dinner and homework time, adding ${col ? 'a touch of ' + col : 'color'} to ordinary days.`,
      'Keep one on the table and another folded in the drawer, so the table always looks cared for.',
      'A small change that makes weeknight meals feel a little more special for the whole family.',
    ] : [];
    default: return [];
  }
}
/** One bullet within 300–450 characters (never over 500): the heading, then the sentences in order while they fit. */
function cpyFit(head, pieces, min, max) {
  min = min || CPY_B_MIN; max = max || CPY_B_MAX;
  const ps = (pieces || []).filter(Boolean);
  if (!ps.length) return '';
  let body = '';
  const len = b => (head ? head + ' ' : '').length + b.length;
  ps.forEach(p => { const nb = body ? body + ' ' + p : p; if (len(nb) <= max || !body) body = nb; });
  return (head ? head + ' ' : '') + body;
}
// "SIZE & FIT -" (our house style: CAPS + dash) — the family's own heading wins
// (5 Dec 2026, print method) our make heading says how THIS product is made ("VIBRANT DIGITAL PRINT", "HAND BLOCK PRINTED"); none known: ours
const cpyHouseOf = (p, f) => (p === 'design' && f && f.pm && f.pm.head ? f.pm.head : CPY_HOUSE_HEADS[p]);
const cpyHouseHead = (p, f) => `${cpyHouseOf(p, f)} -`;
/** The purposes the facts allow, in our order (max of them). */
function cpyPurposes(f, max) {
  const ok = { fit: true, design: true, type: !f.table && cpyTypePieces(f).length > 0, material: !!f.mat, care: !!f.care, occasion: f.textile, gift: f.textile, brand: f.india, decor: f.table, everyday: f.table };
  return CPY_ORDER.filter(p => ok[p]).slice(0, max || 7);
}
/** The bullets. o: { heads: [raw heading] (the family's / the copied SKU's; '' = none), bodies: [the model's bullet] (kept where a heading's
 *  purpose is not one we write), max, house (true: our headings) } → { bullets, purposes, used: Set of PPC / scout words woven in } */
function cpyBullets(f, W, themes, o) {
  o = o || {};
  const K = Object.assign(cpyKinds(W), { compStyles: cpyCompWords(o.comps).styles, uses: (o.tw && o.tw.uses) || [], twOcc: (o.tw && o.tw.occ) || [], reuse: !!(o.tw && o.tw.reuse), carry: !!(o.tw && o.tw.carry) }), used = new Set(), out = [], purposes = [];
  const heads = o.heads && o.heads.length ? o.heads : null;
  const fit = (h, pieces) => cpyFit(h, pieces, o.bmin, o.bmax);
  if (heads) {
    const taken = new Set();
    const has = p => cpyPieces(p, f, K, new Set()).filter(Boolean).length;
    // (4 Dec 2026, format) first every heading whose words name a purpose, then the rest get the purposes left — a heading we have no
    // sentence of its own for never takes the purpose a later heading names ("Sturdy Handles:" before "Hand Block Printed:")
    const want = heads.map(h => {
      const hit = CPY_HEAD_PURPOSE.find(([re]) => re.test(String(h || '').replace(/[-–—:|]+\s*$/, '')));
      return hit ? hit[1] : '';
    });
    const pick = heads.map(() => '');
    want.forEach((p, i) => {
      if (!p || taken.has(p)) return;
      // (4 Dec 2026) the brand's heading style asks for care and the care is not known: a care sentence that claims nothing
      if (!(p === 'care' && o.fill && !f.care) && !has(p)) return;
      taken.add(p); pick[i] = p;
    });
    heads.forEach((h, i) => {
      const model = (o.bodies || [])[i] || '';
      // a heading-less bullet — or (the brand's style, o.fill) a heading we have no sentence of its own for: the next true purpose
      if (!pick[i] && (!h || (o.fill && !model))) { const p = CPY_ORDER.find(x => !taken.has(x) && has(x)) || ''; if (p) { taken.add(p); pick[i] = p; } }
    });
    heads.forEach((h, i) => {
      const p = pick[i], model = (o.bodies || [])[i] || '';
      if (!p) { out.push(cpyXsellDrop(model, f.pt)); purposes.push(''); return; }        // a heading we do not write for: the family's own sentence stays (a tote bag's: never a cross-sell one)
      const anyCare = p === 'care' && o.fill && !f.care;
      // (4 Dec 2026, writing) a heading about the type's own part with no fact known ("Sturdy Handles:", no handle attributes): kept, with
      // a sentence that claims nothing about it, then the purpose it was given — never a material, stitching, strength or measurement
      const topic = !f.table && want[i] === 'type' && p !== 'type' ? cpyTopicNeutral(h) : '';
      out.push(fit(h, (topic ? [topic] : []).concat(anyCare ? (f.table ? CPY_CARE_ANY : CPY_CARE_ANY_ITEM) : cpyPieces(p, f, K, used))));
      purposes.push(p);
    });
  } else {
    cpyPurposes(f, o.max).forEach(p => { const b = fit(o.noHeads ? '' : cpyHouseHead(p, f), cpyPieces(p, f, K, used)); if (b) { out.push(b); purposes.push(p); } });
  }
  // the PPC / scout words the bullets name (woven into the sentences above)
  const named = new Set((W.ppc || []).concat(W.scout || []).map(x => x.w).filter(w => out.some(b => cpyHas(b, w))));
  // (5 Dec 2026, the quality gate) a bullet of ours under 300 characters (a purpose with few facts — care not known): made up with true
  // sentences of the purposes no bullet speaks to, never past the maximum, never one sentence twice
  const minB = o.bmin || CPY_B_MIN, maxB = o.bmax || CPY_B_MAX;
  const said = () => out.join(' ');
  out.forEach((b, i) => {
    if (!b || !purposes[i] || b.length >= minB) return;
    let x = b;
    for (const p of CPY_ORDER.filter(q => !purposes.includes(q)).concat(CPY_ORDER.filter(q => purposes.includes(q)))) {
      if (x.length >= minB) break;
      if (!f.drape && f.table && /^(?:decor|everyday)$/.test(p)) continue;          // a napkin / placemat: never the table cloth's lines
      for (const s of cpyPieces(p, f, K, new Set()).filter(Boolean)) {
        if (x.length >= minB) break;
        if (said().includes(s) || x.includes(s) || x.length + 1 + s.length > maxB) continue;
        x = `${x} ${s}`;
      }
    }
    out[i] = x;
  });
  return { bullets: out.filter(Boolean), purposes, used: named };
}

/* ----- DESCRIPTION: story → craft → material & care → size & fit → occasions & gifting → brand ----- */
function cpyDesc(f, W, o) {
  o = o || {};
  const K = cpyKinds(W), L = f.low, col = f.colour;
  // (4 Dec 2026, part B) a product that is not a table linen: the same story in neutral words about the product itself
  const paras = !f.table ? [
    [`A ${L} that makes every day a little brighter.`,
      `This ${col ? col + ' ' : ''}${L}${f.design ? ` in the ${f.design}${f.kind && !cpyHas(f.design, f.kind) ? ' ' + f.kind : ''} pattern` : ''} brings color and warmth to ordinary days and the special ones in between.`,
      K.styles.length ? `Its look sits easily with ${cpyList(K.styles)} style.` : 'It is the kind of piece people ask about.'],
    f.block ? [`The print is made the traditional way.`,
      `${f.india ? 'Artisans in India carve' : 'Our printers carve'} the pattern into wooden blocks, dip each block in color and press it onto the fabric by hand, one impression at a time.`,
      'Small variations in line and shade are the signature of real handwork, not flaws, so no two pieces are exactly alike.'] : typeof pmMakeLine === 'function' && pmMakeLine(f, L) ? [pmMakeLine(f, L)] : null,
    [f.mat && `Made from ${f.matLow}${f.natural ? ', it is soft and breathable and lovely to the touch' : ', it is smooth and neat'}.`,
      f.care && `Care is simple: ${f.care.charAt(0).toLowerCase() + f.care.slice(1)}.`,
      f.sizeText && `It measures ${f.sizeText}${f.shapeLow ? ' (' + f.shapeLow + ')' : ''}.`].concat(cpyTypePieces(f).slice(0, 2)),
    [(o.tw && o.tw.uses && o.tw.uses.length) ? `Use it for ${cpyList(o.tw.uses.slice(0, 5))}, or wrap it up as a birthday, holiday or just-because gift.` : `Use it every day, or wrap it up as a birthday, holiday or just-because gift.`,
      o.tw && o.tw.reuse ? `Reusable, so it can take the place of single-use plastic again and again.` : '',
      f.brandFull ? `From ${f.brandFull}${f.block ? ', hand block printed with care' : ''}.` : ''],
  ].filter(Boolean).map(p => p.filter(Boolean)) : [
    [`Gather around a table that feels special every day.`,
      `This ${col ? col + ' ' : ''}${L}${f.design ? ` in the ${f.design}${f.kind && !cpyHas(f.design, f.kind) ? ' ' + f.kind : ''} pattern` : ''} brings color and warmth to weekday meals, weekend brunches and the celebrations in between.`,
      K.styles.length ? `Its look sits easily in ${cpyList(K.styles)} homes.` : 'It is the kind of piece that makes guests ask where it came from.'],
    f.block ? [`The print is made the traditional way.`,
      `${f.india ? 'Artisans in India carve' : 'Our printers carve'} the pattern into wooden blocks, dip each block in color and press it onto the fabric by hand, one impression at a time.`,
      'Small variations in line and shade are the signature of real handwork, not flaws, so no two pieces are exactly alike.'] : typeof pmMakeLine === 'function' && pmMakeLine(f, L) ? [pmMakeLine(f, L)] : null,
    [f.mat && `Made from ${f.matLow}${f.natural ? ', it is soft and breathable and falls in easy, graceful folds' : ', it lays smooth and neat'}.`,
      f.care && `Care is simple: ${f.care.charAt(0).toLowerCase() + f.care.slice(1)}.`,
      f.sizeText && `It measures ${f.sizeText}${f.round ? ' (round)' : f.shapeLow ? ' (' + f.shapeLow + ')' : ''}${f.seats ? ` and seats ${f.seats} people` : ''}.`,
      f.drape && 'For a balanced look, measure your table and leave a 6 to 12 inch drop on every side.'],
    [`Use it for ${cpyList(['family dinners', 'holiday feasts'].concat(K.occ.length ? K.occ.slice(0, 2) : ['birthday parties', 'bridal showers']))}, or wrap it up as a housewarming or hostess gift.`,
      f.brandFull ? `From ${f.brandFull}${f.block ? ', hand block printed with care' : ''}.` : ''],
  ].filter(Boolean).map(p => p.filter(Boolean));
  // (4 Dec 2026, format) the source's shape: its number of paragraphs (ours joined into fewer, never more invented) and its length
  if (o.paras > 0) while (paras.length > o.paras) { const last = paras.pop(); paras[paras.length - 1] = paras[paras.length - 1].concat(last); }
  const dMin = o.min || CPY_D_MIN, dMax = o.max || CPY_D_MAX;
  const join = ps => ps.map(p => p.join(' ')).filter(Boolean).join(o.br ? '<br><br>' : '\n\n');
  let d = join(paras);
  // within 800–1,500: drop the softest sentences when long; add true ones when short
  const soft = ['It is the kind of piece that makes guests ask where it came from.', 'For a balanced look, measure your table and leave a 6 to 12 inch drop on every side.'];
  for (const s of soft) { if (d.length <= dMax) break; paras.forEach(p => { const i = p.indexOf(s); if (i >= 0) p.splice(i, 1); }); d = join(paras); }
  const more = !f.table ? [[0, 'Use it on its own or pair it with your favorite pieces.'], [paras.length - 1, 'It is a simple way to add a fresh, finished touch to every day.'],
    [paras.length - 1, 'Pick the color you love, and make every day feel a little more special.']]
    : [[0, `Lay it out for a quiet breakfast or dress it up with candles and flowers for a dinner party.`], [paras.length - 1, `It is a simple way to give any room a fresh, finished look.`],
      [paras.length - 1, `Pick the size and color that suit your table, and make every meal feel a little more special.`]];
  for (const [i, s] of more) { if (d.length >= dMin) break; if (d.length + s.length + 1 <= dMax) { paras[i].splice(Math.max(0, paras[i].length - (i === paras.length - 1 && f.brandFull ? 1 : 0)), 0, s); d = join(paras); } }
  // a shorter source: the optional sentences go, the last paragraph's first (never the brand line)
  for (let guard = 0; d.length > dMax && guard < 12; guard++) {
    const p = [...paras].reverse().find(x => x.length > 1);
    if (!p) break;
    p.splice(p.length - (p === paras[paras.length - 1] && f.brandFull ? 2 : 1), 1);
    d = join(paras);
  }
  return d;
}

/* ----- SEARCH KEYWORDS: PPC words → scout words → synonyms & buyer phrases → occasion / style words ----- */
const CPY_SYN = [
  [/tablecloth|table cover/i, f => ['table cover', 'table cloth', 'dining table cover', 'kitchen table cloth', f.shapeLow === 'rectangle' && 'rectangular oblong', f.shapeLow === 'square' && 'square table cover', f.round && 'circle table cover', 'tablecloths', 'table linens']],
  [/napkin/i, () => ['cloth napkins', 'dinner napkins', 'table napkins', 'reusable napkins']],
  [/runner/i, () => ['table runner', 'dining table runner', 'dresser runner', 'sideboard']],
  [/placemat|place mat/i, () => ['place mats', 'table mats', 'dining mats']],
  [/pillow|cushion/i, () => ['throw pillow cover', 'cushion cover', 'sofa pillow', 'couch']],
];
const CPY_KW_OCC_ANY = ['everyday', 'holiday', 'birthday', 'anniversary', 'housewarming gift', 'farmhouse', 'boho', 'rustic', 'family', 'weekend', 'gift'];
const CPY_KW_OCC = ['dining', 'kitchen', 'dinner', 'party', 'wedding', 'holiday', 'buffet', 'picnic', 'outdoor', 'patio', 'housewarming gift', 'hostess gift', 'everyday', 'farmhouse', 'boho', 'rustic', 'brunch', 'birthday', 'anniversary', 'bridal shower', 'reception', 'restaurant', 'cafe', 'gathering', 'entertaining', 'family'];
function cpyKw(f, W, o) {
  o = o || {};
  const max = o.max || cpyKwMax(o.cfg);
  const inTitle = new Set(cpyToks(o.title).map(cpyKey));
  let others = [];
  try { others = typeof kwOthers === 'function' ? kwOthers(o.cfg).map(b => String(b).toLowerCase()) : []; } catch (e) { others = []; }
  const care = typeof CN_KW_DROP !== 'undefined' ? CN_KW_DROP : /^(wash|machine|dry|iron|bleach|care)$/i;
  const seen = new Set(), out = [];
  let text = '';
  const add = phrase => {
    if (typeof pmBad === 'function' && pmBad(phrase, f.pm, { kw: true }).length) return;          // (5 Dec 2026) another method's words / a hand claim: never
    const words = cpyToks(phrase).filter(w => !inTitle.has(cpyKey(w)) && !seen.has(cpyKey(w)) && !care.test(w) && !CPY_KW_NO.test(w) && !CPY_KW_CLAIM.test(w) && !CPY_KW_ALONE.test(w) && !/^b0[a-z0-9]{8}$/.test(w) && !others.some(b => b === w || (b.includes(' ') && cpyHas(phrase, b))));
    if (!words.length) return;
    const next = text ? text + ' ' + words.join(' ') : words.join(' ');
    if (cpyBytes(next) > max) return;
    words.forEach(w => seen.add(cpyKey(w)));
    text = next;
    out.push(...words);
  };
  (W.ppc || []).forEach(x => add(x.w));
  (W.scout || []).forEach(x => add(x.w));
  const syn = CPY_SYN.find(([re]) => re.test(f.prod) || re.test(f.pt.replace(/_/g, ' ')));
  if (syn) syn[1](f).filter(Boolean).forEach(add);
  (typeof cnUseOf === 'function' ? cnUseOf(f.prod).words : []).forEach(add);
  // the facts the title does not carry: the material, the pattern's kind and name, handmade (hand block printed only)
  if (f.mat) add(f.matLow);
  if (f.kind) add(f.kind);
  if (f.design) add(f.design);
  if (typeof pmKwWords === 'function') pmKwWords(f).forEach(add);
  else if (f.hand) ['handmade', 'block printed', 'artisan', 'indian'].forEach(add);
  if (!(f.truth && f.truth.length && !f.textile)) (f.table ? CPY_KW_OCC : CPY_KW_OCC_ANY).forEach(add);     // (9 Dec 2026, 2nd) not for shoes / a moisture absorber
  return text;
}

/** (3 Dec 2026) A row's search keywords for ITS OWN shape: another shape's words out ("round" on a Rectangle row; "oblong" /
 *  "rectangular" on a Round row), its own shape's words the title does not say in (Round: circle circular; Rectangle: rectangular
 *  oblong — Square: "square" is in its title already), each once, within the byte limit (the last words go first). */
const CPY_KW_SHAPE = { rectangle: ['rectangular', 'oblong'], round: ['circle', 'circular'], square: [], oval: [] };
function cpyKwShape(kw, shape, title, max, o) {
  const keyOf = w => (typeof aiShapeKey === 'function' ? aiShapeKey(w) : '');
  const key = keyOf(shape);
  if (!key) return String(kw || '');
  max = max || cpyKwMax();
  const inTitle = new Set(cpyToks(title).map(cpyKey)), seen = new Set();
  let at = -1;
  const words = [];
  String(kw || '').split(/\s+/).filter(Boolean).forEach(w => {
    const k = keyOf(w), lk = w.toLowerCase();
    if (k && at < 0) at = words.length;                                 // where the shape words stood
    if (k && (k !== key || inTitle.has(cpyKey(w)))) return;            // another shape — or its own shape that the title says
    if (k && seen.has(lk)) return;                                       // only shape words are touched here (a repeat of others is Check rows')
    seen.add(lk); words.push(w);
  });
  // its own shape's words only while they fit (the person's own words are never cut here — Check rows says when they are too long)
  const add = [];
  // (12 Dec 2026, 2nd) the model's own search terms (copied): its shape words become ours — none added where it names none
  if (o && o.model && at < 0) return words.join(' ');
  (CPY_KW_SHAPE[key] || []).filter(w => !inTitle.has(w) && !seen.has(w)).forEach(w => { if (cpyBytes(words.concat(add, [w]).join(' ')) <= max) add.push(w); });
  words.splice(at < 0 ? words.length : Math.min(at, words.length), 0, ...add);
  return words.join(' ');
}

/** (3 Dec 2026) A title under the minimum (60) made longer IN OUR FORMAT with true words only — the design name and the pattern's kind
 *  before the print words ("Marigold Floral Hand Block Print"), the material before the product ("100% Cotton Tablecloth") — never the
 *  order changed, never the colour or size twice, never over the maximum. → the title (as it was when nothing fits). */
function cpyTitleLong(t, f, o) {
  o = o || {};
  const min = o.min || 60, max = o.max || 75;
  let title = cpyLine(t);
  if (title.length >= min || !f) return title;
  const has = w => cpyHas(title, w);
  const before = (anchor, word) => { if (!anchor || !word || has(word) || (o.avoid && cpyHlRepeats(o.avoid, word).length) || (typeof pmBad === 'function' && pmBad(word, f.pm).length)) return ''; const re = new RegExp(`(^|\\s)(${cpyRx(anchor)}(?:e?s)?)(?=\\s|$)`, 'i'); return re.test(title) ? title.replace(re, (m, p, a) => `${p}${word} ${a}`) : ''; };
  const printAt = (title.match(/\b(hand\s+block\s+print(?:ed)?|block\s+print(?:ed)?|hand\s+print(?:ed)?|screen\s+print(?:ed)?|digital(?:ly)?\s+print(?:ed)?|embroidered|tie[\s-]dye(?:d)?|jacquard)\b/i) || [])[1] || f.shape || f.prod;
  const matFull = f.mat ? cpyCap(f.mat.replace(/\s+/g, ' ')) : '', matBase = f.mat ? cpyCap(f.mat.replace(/\d+\s?%/g, '').trim()) : '';
  const tries = [
    // (5 Dec 2026) the material once: never "Cotton 100% Cotton" (a title that says "Cotton" already)
    () => (matBase && has(matBase) ? '' : before(f.prod, matFull)), () => before(f.prod, matBase),
    () => before(printAt, f.kind ? cpyCap(f.kind) : ''),
    () => before(f.kind && has(f.kind) ? cpyCap(f.kind) : printAt, f.design),
  ];
  // (5 Dec 2026) every product type: then the words our titles of the brand + type use ("Reusable", "Shoulder", "Grocery" for a tote bag;
  // "Zipper" when the copied / family title says it, or most of ours do) — before the product word, while the title is under 60
  if (f.pt) cpyTitleWordsOf(f.brand || cpyHsBrand(), f.pt, { src: o.src, f }).forEach(w => tries.push(() => before(f.prod, w.w)));
  // (5 Dec 2026) last: our titles' audience after the product ("Kitchen Apron for Women") when most of ours (50 %+) say it
  const aud = f.pt && typeof cqAudience === 'function' ? cqAudience(f.pt, f.brand) : '';
  if (aud) tries.push(() => { if (has(aud)) return ''; const re = new RegExp(`(^|\\s)(${cpyRx(f.prod)}(?:e?s)?)(?=\\s|$)`, 'i'); return re.test(title) ? title.replace(re, (m, p, a) => `${p}${a} ${aud}`) : ''; });
  for (const t1 of tries) {
    if (title.length >= min) break;
    const x = t1();
    if (x && x.length <= max) title = x;
  }
  return title;
}
/* (5 Dec 2026) A CATEGORY'S TITLE WORDS — the words our titles of a brand + product type use (25 %+ of them, 2+ listings) that describe the
 * type: "Reusable", "Shoulder", "Grocery" for a tote bag. Never a colour, a size or number, a shape, a season, a brand, the product word, a
 * print word, a material or pattern we were not given, an audience ("Women"), a gift word; a feature (zipper, pockets, lined, quilted …) only
 * when the copied / family title says it or most of ours (50 %+) do. → [{ w (as most write it), n, of }] most used first. */
const CPY_TW_CLAIM = /^(?:zip|zipper|zippered|pockets?|lined|lining|waterproof|insulated|magnetic|padded|quilted|embroider(?:ed|y)|scallops?|leather|drawstring|foldable|adjustable|large|small|xl|mini|big|oversized|heavy|thick|durable|ruffled?|ruffles|sham|shams|tassels?|fringe|lace|pom|poms|pompom|fringed|tufted)$/i;
const CPY_TW_NOT = /^(?:women|womens|men|mens|kids|girls|boys|her|him|ladies|teens?|baby|unisex|adults?|gifts?|gifting|present|set|sets|pack|packs|pcs|piece|pieces|inch|inches|in|cm|hand|block|print|printed|prints|handmade|made|india|indian|new|best|premium|quality|perfect|ideal|great|cute|beautiful|pretty|lovely|decorative|decor|home|style|design|designs|collection|front|back|side|top|bottom|outer|inner)$/i;
function cpyTitleWordsOf(brand, pt, o) {
  o = o || {};
  const P = String(pt || '').toUpperCase(), acct = cpyHsAcct(brand), f = o.f || {};
  const k = ['tw', brand, P, typeof lmVersion === 'function' ? lmVersion() : 0].join('|');
  let base = CPY_HS.memo.get(k);
  if (!base) {
    const cnt = new Map(), colours = new Set();
    let n = 0;
    try {
      const list = typeof LM !== 'undefined' && LM.list && LM.list[acct];
      if (P && list && typeof lmGet === 'function') list.forEach((raw, sku) => {
        const m = lmGet(sku, acct);
        if (!m || m.lvl === 'parent' || String(m.pt || '').toUpperCase() !== P || !m.t || !cpyHsOfBrand(m, brand, acct) || cpyBundle(m)) return;   // (5 Dec 2026) never a bundle's words
        n++;
        cpyWordList(cpyVal((m.va || {}).color)).forEach(w => colours.add(cpyStem(w)));
        new Set(cpyWordList(m.t).filter(w => /^\p{L}{3,}$/u.test(w)).map(w => cpyStem(w))).forEach(s => { const e = cnt.get(s) || { n: 0, forms: new Map() }; e.n++; cnt.set(s, e); });
        cpyWordList(m.t).forEach(w => { const e = cnt.get(cpyStem(w)); if (e) e.forms.set(w, (e.forms.get(w) || 0) + 1); });
      });
    } catch (e) { /* nothing learned */ }
    base = { n, list: [...cnt.entries()].map(([s, e]) => ({ s, n: e.n, w: [...e.forms.entries()].sort((a, z) => z[1] - a[1])[0][0] })).filter(x => !colours.has(x.s)).sort((a, z) => z.n - a.n) };
    CPY_HS.memo.set(k, base);
  }
  if (!base.n) return [];
  const prodS = new Set(cpyWordList(f.prod || cpyVocName(P)).map(cpyStem).concat(cpyWordList(cpyVocName(P)).map(cpyStem))), names = cpyVocStats().names;
  const mats = typeof KW_MATERIALS !== 'undefined' ? KW_MATERIALS : ['cotton', 'linen', 'polyester', 'canvas', 'jute', 'silk', 'velvet', 'wool'];
  const pats = typeof KW_PATTERNS !== 'undefined' ? KW_PATTERNS : ['floral', 'paisley', 'striped', 'plaid', 'geometric', 'solid'];
  const mine = [f.mat, f.design, f.kind, f.print, f.colour].join(' ').toLowerCase(), src = String(o.src || '');
  let FT = null;
  return base.list.filter(x => {
    const lw = x.w.toLowerCase();
    if (x.n < 2 || x.n / base.n < 0.3 || CPY_SMALL.has(lw) || CPY_TW_NOT.test(lw) || prodS.has(x.s) || names.has(cpyVKey(lw)) || CPY_VOC_SHAPES.includes(lw)) return false;
    if (cpySeasonHits(x.w).length || CPY_OCC_YEAR.test(lw)) return false;
    if ((mats.includes(lw) || pats.includes(lw)) && !cpyHas(mine, lw)) return false;
    if (CPY_TW_CLAIM.test(lw) && !cpyHas(src, x.w) && x.n / base.n < 0.5) return false;
    // (5 Dec 2026) a feature (pocket, zipper, lining …) only when THIS product has it — however many of ours say it
    const fk = typeof cpyFeatsOf === 'function' ? cpyFeatsOf(x.w) : [];
    if (fk.length && !cpyHas(src, x.w) && !fk.every(k => (FT || (FT = cpyFeatFacts(f))).has.has(k))) return false;
    return true;
  }).slice(0, 6).map(x => ({ w: cpyCap(x.w.toLowerCase()).replace(/^\p{L}/u, c => c.toUpperCase()), n: x.n, of: base.n }));
}
/** (5 Dec 2026) A row's title (any product type) under 60: made 60–75 the same way, with the row's own facts. */
function cpyTitleRowLong(title, row, hl) {
  const t = cpyLine(title);
  let lim = {};
  try { lim = typeof ttLimits === 'function' ? ttLimits() || {} : {}; } catch (e) { lim = {}; }
  // (12 Dec 2026, 2nd) never over 75: a title we grow ends at 74 or less (text-model.js TM_MAX)
  const min = lim.min || 60, max = Math.min(lim.max || 75, typeof TM_MAX === 'number' ? TM_MAX : 74);
  if (!t || t.length >= min || !row) return t;
  const cl = typeof CL !== 'undefined' && CL ? CL : {}, wb = cl.wb || {};
  const f = cpyFacts({ pt: cl.pt, product: wb.product || (typeof cnProductOf === 'function' ? cnProductOf(cl.pt) : ''), colour: row.colour, size: row.size, material: wb.material || (cl.fields || {}).material || '',
    design: wb.design, print: wb.print, method: wb.method || '', methodOther: wb.methodOther, brand: cl.brandName || cpyHsBrand(), textile: typeof cnTextile === 'function' ? cnTextile(cl.pt) : true });
  // a word its Item Highlights say is added last (only when the title stays under 60 without it; the highlights then lose it — cpyHlStrip)
  try { const a = cpyTitleLong(t, f, { min, max, src: cl.srcTitle || '', avoid: hl || '' }); return a.length >= min || !hl ? a : cpyTitleLong(t, f, { min, max, src: cl.srcTitle || '' }); } catch (e) { return t; }
}

/* ----- THE CHECKS (an AI answer passes them or is replaced by the rules) and THE SCORE ----- */
const cpyBannedIn = t => { for (const re of CPY_BANNED) { const m = String(t || '').match(re); if (m) return m[0]; } const fm = String(t || '').match(CPY_FILLER); return fm ? fm[0] : ''; };
/** The facts a phrase / sentence states that are not ours (hand printing, machine wash, a material, seating). */
function cpyUntrue(text, f) {
  const t = String(text || ''), out = [];
  if (typeof pmBad === 'function') { const pb = pmBad(t, f.pm); if (pb.length) out.push(`says "${pb[0].said}" — ${pmWhy(pb[0], f.pm)}`); }
  else if (!f.hand && /hand[\s-]*(?:block|print)|block[\s-]*print/i.test(t)) out.push('says hand block printed');
  if (!f.wash && /machine[\s-]*wash/i.test(t)) out.push('says machine washable (care not known)');
  cpyNotTicked(t, f).forEach(p => out.push(`says "${p}" — not ticked as true for our product`));     // (9 Dec 2026, 2nd)
  const mats = ['cotton', 'linen', 'polyester', 'silk', 'wool', 'jute', 'velvet', 'satin', 'vinyl'];
  mats.forEach(m => { if (cpyHas(t, m) && !cpyHas(f.mat, m)) out.push(`says ${m}`); });
  if (f.seats) { const m = t.match(/seats?\s+(\d+)\s*(?:–|-|to)\s*(\d+)/i); if (m && `${m[1]}–${m[2]}` !== f.seats.replace(/-/g, '–')) out.push(`seats ${m[1]}–${m[2]} (the seating table says ${f.seats})`); }
  return out;
}
/** What is wrong with a field's text: [reason] ([] = passes). ctx: { f, W, title, heads, comps, kwMax }. */
function cpyCheck(field, value, ctx) {
  const f = ctx.f, fails = [];
  const add = s => { if (s && !fails.includes(s)) fails.push(s); };
  const copied = t => (typeof cnCopied === 'function' && ctx.comps && ctx.comps.length ? cnCopied(t, ctx.comps) : []);
  if (field === 'hl') {
    const t = cpyLine(value);
    if (!t) return ['empty'];
    if (t.length > CPY_HL_MAX) add(`${t.length} characters, over ${CPY_HL_MAX}`);
    if (cpyNearTitle(t, ctx.title)) add('repeats the title');
    // (4 Dec 2026) not one word of the title (case, plural, joined / split ignored; only the small connector words may repeat)
    const rep = cpyHlRepeats(t, ctx.hlTitle || ctx.title);
    if (rep.length) add(`repeats title words: ${rep.join(', ')}`);
    cpyUntrue(t, f).forEach(add);
    // (3 Dec 2026, 2nd) ONE generic keyword phrase: no separators or bullets, no colour, size, seats, brand or gift line
    // (12 Dec 2026) …unless the model every child copies writes them so (its own Item Highlights: separators, a size) — text-model.js
    const hf = typeof tmHlFmt === 'function' ? tmHlFmt() : null;
    if (/[|•·]/.test(t) && !(hf && hf.sep)) add('one phrase — no "|" separators');
    if (/\d/.test(t) && !(hf && hf.num)) add('names a size or a number');
    if (/\bseats?\b|\bseater|\bpeople\b/i.test(t)) add('names the seating');
    if (/\bgifts?\b/i.test(t)) add('a gift line — keep it generic');
    cpyVocHits(t, ctx.voc).filter(h => h.sev === 'err').forEach(h => add(`another product type's word: "${h.said}" (${h.shape ? 'a shape word' : h.of + "'s"})`));
    cpyToks(f.colour).filter(w => w.length > 2).forEach(w => { if (cpyHas(t, w)) add(`names the colour (${f.colour})`); });
    [f.brand, f.brandFull].filter(Boolean).forEach(b => { if (cpyHas(t, b)) add(`names the brand (${b})`); });
  } else if (field === 'bullets') {
    const bl = (Array.isArray(value) ? value : [value]).map(cpyLine).filter(Boolean);
    if (!bl.length) return ['empty'];
    bl.forEach((b, i) => {
      if (b.length > CPY_B_HARD) add(`bullet ${i + 1}: ${b.length} characters, over ${CPY_B_HARD}`);
      if (/^[^.!?]{1,60}(?::|\s[-–—])\s*$/.test(b)) add(`bullet ${i + 1}: only a heading — no text after it`);        // (9 Dec 2026, 2nd)
      cpyUntrue(b, f).forEach(x => add(`bullet ${i + 1} ${x}`));
      cpyVocHits(b, ctx.voc).filter(h => h.sev === 'err').forEach(h => add(`bullet ${i + 1} another product type's word: "${h.said}" (${h.shape ? 'a shape word' : h.of + "'s"})`));
      if (cpyXsellOf(b, f.pt).length) add(`bullet ${i + 1} a cross-sell sentence — our tote bags never cross-sell`);   // (5 Dec 2026)
      const fc = cpyFeatClaims(b, ctx.feat || (ctx.feat = cpyFeatFacts(f)));                                                    // (5 Dec 2026)
      if (fc.length) add(`bullet ${i + 1} names ${fc.join(', ')} — not a fact of this product`);
    });
    if (ctx.heads && ctx.heads.length && typeof fyHeadsDiffer === 'function') { const d = fyHeadsDiffer(bl, ctx.heads); if (d) add(d); }
  } else if (field === 'desc') {
    const t = String(value || '').trim();
    if (!t) return ['empty'];
    if (t.length > 2000) add(`${t.length} characters, over Amazon's 2,000`);
    cpyUntrue(t, f).forEach(add);
    cpyVocHits(t, ctx.voc).filter(h => h.sev === 'err').forEach(h => add(`another product type's word: "${h.said}" (${h.shape ? 'a shape word' : h.of + "'s"})`));
    if (cpyXsellOf(t, f.pt).length) add('a cross-sell sentence — our tote bags never cross-sell');                      // (5 Dec 2026)
    const fc = cpyFeatClaims(t, ctx.feat || (ctx.feat = cpyFeatFacts(f)));                                                      // (5 Dec 2026)
    if (fc.length) add(`names ${fc.join(', ')} — not a fact of this product`);
    if (ctx.bullets && typeof cnCopied === 'function') { const cp = cnCopied(t, [{ asin: 'the bullets', title: '', bullets: ctx.bullets, desc: '' }]); if (cp.length) add(`repeats a bullet word for word (“${cp[0].phrase.slice(0, 60)}”)`); }
  } else if (field === 'kw') {
    const t = cpyLine(value);
    if (!t) return ['empty'];
    const max = ctx.kwMax || cpyKwMax();
    if (cpyBytes(t) > max) add(`${cpyBytes(t)} bytes, over ${max}`);
    const ws = cpyToks(t), keys = ws.map(cpyKey), inTitle = new Set(cpyToks(ctx.title).map(cpyKey));
    const rep = [...new Set(keys.filter((k, i) => keys.indexOf(k) !== i && !/^\d/.test(k)))];
    if (rep.length) add(`said twice: ${rep.slice(0, 5).join(', ')}`);
    const tw = [...new Set(keys.filter(k => inTitle.has(k)))];
    if (tw.length) add(`already in the title: ${tw.slice(0, 5).join(', ')}`);
    const filler = ws.filter(w => CPY_KW_NO.test(w));
    if (filler.length) add(`filler: ${filler.slice(0, 4).join(', ')}`);
  }
  const all = Array.isArray(value) ? value.join(' ') : String(value || '');
  const bad = cpyBannedIn(all);
  if (bad) add(`claim or word we never use: “${bad}”`);
  copied(all).forEach(x => add(`copies ${x.n} words from ${x.asin}`));
  return fails;
}
/** The score of a field: { n, parts: [[label, ok]], why } — shown under each field. */
function cpyScore(field, value, ctx) {
  const f = ctx.f, fails = cpyCheck(field, value, ctx), parts = [];
  const ppcWords = (ctx.W && ctx.W.ppc || []).map(x => x.w);
  let n = 100 - fails.length * 12;
  let why = '';
  if (field === 'hl') {
    const t = cpyLine(value), generic = !fails.some(x => /colour|size|seating|brand|gift|separators/.test(x));
    n -= t.length < 100 ? 10 : 0;
    parts.push(['one phrase', !/[|•·]/.test(t)], ['generic', generic], ['no title word', !cpyNearTitle(t, ctx.title) && !cpyHlRepeats(t, ctx.hlTitle || ctx.title).length], [`${t.length} / ${CPY_HL_MAX}`, t.length >= 100 && t.length <= CPY_HL_MAX], ['true', !cpyUntrue(t, f).length]);
    why = 'Why this is better: one natural search phrase — other true words (styles, uses, occasions buyers type) — never a word of the title again.';
  } else if (field === 'bullets') {
    const bl = (Array.isArray(value) ? value : [value]).filter(Boolean), inLen = bl.filter(b => b.length >= CPY_B_MIN && b.length <= CPY_B_MAX).length;
    const pw = ppcWords.filter(w => bl.some(b => cpyHas(b, w)));
    const facts = [f.sizeText && 'size', f.mat && f.matLow, f.block && 'hand block print', f.seats && 'seating'].filter(Boolean);
    n -= (bl.length - inLen) * 3;
    parts.push(['benefits', true], ['facts', facts.every(x => bl.some(b => cpyHas(b, x === 'size' ? f.core : x === 'seating' ? f.seats : x === 'hand block print' ? 'hand block printed' : x)))],
      [ppcWords.length ? `PPC words ${pw.length}` : 'PPC words (no ad data yet)', pw.length >= 2 || !ppcWords.length], [`length ${inLen}/${bl.length}`, inLen === bl.length], ...(ctx.heads && ctx.heads.length ? [['family headings', !fails.some(x => /heading|bullets — the family/.test(x))]] : []));
    why = `Why this is better: each bullet leads with a benefit, backs it with a fact (${facts.join(', ') || 'the facts we have'}) and says who it is for${pw.length ? `; ${pw.length} proven search word${pw.length === 1 ? '' : 's'} woven in` : ''}.`;
  } else if (field === 'desc') {
    const t = String(value || ''), paras = t.split(/\n\s*\n|<br\s*\/?>\s*<br\s*\/?>/i).filter(x => x.trim()).length;
    n -= t.length < CPY_D_MIN || t.length > CPY_D_MAX ? 10 : 0;
    parts.push([`${t.length} characters`, t.length >= CPY_D_MIN && t.length <= CPY_D_MAX], [`${paras} paragraphs`, paras >= 2 && paras <= 4], ['brand line', !f.brandFull || cpyHas(t, f.brandFull)], ['no bullet copied', !fails.some(x => /bullet word for word/.test(x))]);
    why = `Why this is better: a short story${f.block ? ', the hand block printing craft' : ''}, material, size and occasions in ${paras} easy paragraphs — no bullet repeated.`;
  } else if (field === 'kw') {
    const t = cpyLine(value), max = ctx.kwMax || cpyKwMax(), ws = cpyToks(t);
    const first = ppcWords.filter(w => ws.includes(w));
    const lead = first.length && ws.slice(0, first.length).every(w => first.includes(w));
    parts.push([`${cpyBytes(t)} / ${max} bytes`, cpyBytes(t) <= max], ['no title words', !fails.some(x => /in the title/.test(x))], ['no repeats', !fails.some(x => /said twice/.test(x))], ...(ppcWords.length ? [['PPC words first', !!lead]] : []));
    why = `Why this is better: ${first.length ? `${first.length} proven PPC word${first.length === 1 ? '' : 's'} first, then ` : ''}buyer phrases and synonyms — no title words, no repeats, no filler.`;
  }
  n = Math.max(0, Math.min(100, n - parts.filter(p => !p[1]).length * 5));
  return { n, parts, why, fails };
}
const CPY_LABEL = { hl: 'Item Highlights', bullets: 'Bullets', desc: 'Description', kw: 'Keywords' };
function cpyScoreHtml(field, value, ctx) {
  if (!ctx) return '';
  let s;
  try { s = cpyScore(field, value, ctx); } catch (e) { return ''; }
  return `<div class="cpy-score" data-cpy-score="${field}"><b>${CPY_LABEL[field]} ${s.n}/100</b> — ${s.parts.map(([l, ok]) => `${cpyEsc(l)} ${ok ? '✓' : '<span class="err">✕</span>'}`).join(' ')}<div class="muted">${cpyEsc(s.why)}</div></div>`;
}

/* ----- THE TWO PLACES THAT WRITE ----- */
/** "New listing" (create-new.js): the context from the typed basics, the competitors and our words. fx = cnFacts(). */
function cpyCtxNew(fx) {
  const s = typeof cnS === 'function' ? cnS() : { basics: {}, comps: [] }, b = s.basics, F = fx.F;
  const SF = typeof cqSetFacts === 'function' ? cqSetFacts() : null;                // (5 Dec 2026) an assorted set / a set of N
  const f = cpyFacts({ pt: b.pt || CL.pt, product: cpySing(F.product), colour: SF && SF.assorted ? '' : typeof cnCaps === 'function' ? cnCaps(b.colour) : b.colour, size: F.fmt || b.size, shape: F.shape, material: b.material,
    design: b.design, print: F.print || b.print, method: typeof pmKey === 'function' ? pmKey() : undefined, methodOther: CL.wb && CL.wb.methodOther, pack: SF && SF.n > 1 ? `${SF.word} of ${SF.n}` : b.pack, care: typeof cnCareOf === 'function' ? cnCareOf() : '', brand: F.brand, country: cpyCountry(), textile: F.textile, extra: cpyTypeFacts(cpyAttrsNow()),
    truth: typeof cnTruthNow === 'function' ? cnTruthNow() : null });
  if (SF && SF.assorted) f.assorted = SF;
  const W = cpyWords(fx.c, f);
  // (4 Dec 2026) the bullets' headings: the brand + category heading style (learned from our listings, or the team's), always the category
  // maximum; our default headings only when the brand has no listing of this category yet
  // (4 Dec 2026, format) …now the whole FORMAT of the type: the Reference ASIN's, else the team's / learned style, else our default
  // (cpyFmtFor) — its bullet count (7 for a table linen), headings, lengths, description shape, title order
  const fm = cpyFmtFor({ brand: cpyHsBrand(F.brand), pt: b.pt || CL.pt, f, max: s.bmaxSchema || 0 });
  // a product that is not one of our textiles and never listed: its own facts-only bullets (create-new.js cnRulesOther), as before
  // (9 Dec 2026, 2nd) …its words: the competitors' (their brand names out) — no word list of ours yet, so their good sentences pass
  if (!F.textile && fm.from === 'default') return { f, W, themes: cpyThemes(s.comps), comps: s.comps || [], title: F.order, heads: null, fill: false, hs: fm.hs, fmt: fm, kwMax: cpyKwMax(fx.c && fx.c.cfg), cfg: fx.c && fx.c.cfg,
    voc: s.comps && s.comps.length ? cpyVocFor(b.pt || CL.pt, { brand: fm.brand, W, comps: s.comps, shapeOk: fm.shapeOk }) : undefined };
  const voc = cpyVocFor(b.pt || CL.pt, { brand: fm.brand, W, comps: s.comps, shapeOk: fm.shapeOk });
  const tw = f.table ? null : cpyTypeWords(b.pt || CL.pt, { W, comps: s.comps, V: voc, f });
  return Object.assign({ f, W, themes: cpyThemes(s.comps), comps: s.comps || [], title: F.order, hs: fm.hs, voc, tw, kwMax: cpyKwMax(fx.c && fx.c.cfg), cfg: fx.c && fx.c.cfg }, cpyFmtCtx(fm));
}
// (4 Dec 2026, part B) the attributes known now (the template's filled values / the copied SKU's) — a type's own facts come only from here
function cpyAttrsNow() {
  let a = {};
  try { a = typeof ffAttrPlain === 'function' ? ffAttrPlain() : {}; } catch (e) { a = {}; }
  // (4 Dec 2026, writing) what was typed for all rows (step 2's optional facts, step 3's "Fill for all rows"), by the attribute's name
  try { const fl = typeof ffS === 'function' ? ffS().fills || {} : {}; Object.keys(fl).forEach(n => { const v = fl[n]; if (v != null && String(v).trim()) a[String(n).split(/[[#.]/)[0]] = String(v).trim(); }); } catch (e) { /* the attributes only */ }
  return a;
}
// The template's / the copied SKU's country of origin ('' = not known)
function cpyCountry() { try { const a = typeof ffAttrPlain === 'function' ? ffAttrPlain() : {}; return cpyLine(a.country_of_origin || ''); } catch (e) { return ''; } }
/** "Existing listing" (create-listing.js / family-format.js): the facts of the new child, the format of the copied SKU (or the family). */
function cpyCtxClone(c, F) {
  let a = {};
  try { a = typeof ffAttrPlain === 'function' ? ffAttrPlain() : {}; } catch (e) { a = {}; }
  const wb = CL.wb && typeof cwWb === 'function' ? cwWb() : (CL.wb || {});
  const textile = typeof cnTextile === 'function' ? cnTextile(CL.pt) : true;
  const fam0 = typeof fyActive === 'function' && fyActive() && typeof fyFamily === 'function' ? fyFamily() : null;
  let va = (fam0 && fam0.model && fam0.model.m.va) || null;
  if (!va && CL.src && typeof lmGet === 'function') { try { va = (lmGet(CL.src, CL.brand) || {}).va || null; } catch (e) { va = null; } }
  const vaOf = k => { const v = (va || {})[k]; const x = Array.isArray(v) ? v[0] : v; return cpyLine(x && typeof x === 'object' ? x.value : x); };
  const src0 = (CL.bullets || []).map(x => String(x || '').trim()).filter(Boolean);
  const careB = src0.map(b => (typeof fyHead === 'function' ? fyHead(b) : null)).find(h => h && /care|wash/i.test(h.word) && /wash|clean|dry/i.test(h.body));
  let shapeOk = true;
  try { shapeOk = cpyFmtFor({ pt: CL.pt }).shapeOk; } catch (e) { shapeOk = true; }
  const f = cpyFacts({ pt: CL.pt, product: wb.product || (typeof cnProductOf === 'function' ? cnProductOf(CL.pt) : ''), colour: CL.colour, size: (F && F.fmt) || CL.size, shape: shapeOk ? F && F.shape : '', extra: cpyTypeFacts(Object.assign({}, va || {}, CL.attrs || {}, a, cpyAttrsNow())),
    material: wb.material || a.fabric_type || a.material || vaOf('fabric_type') || vaOf('material') || '', design: wb.design || '', print: typeof pmKey === 'function' ? wb.print || '' : textile ? (wb.print || (/block/i.test(CL.title || '') ? 'Hand Block Print' : '')) : wb.print || '', method: typeof pmKey === 'function' ? pmKey() : undefined, methodOther: wb.methodOther,
    pack: wb.pack || '', care: (CL.fields || {}).care_instructions || a.care_instructions || vaOf('care_instructions') || (careB ? careB.body.replace(/\.\s*$/, '') : ''), brand: (F && F.brand) || CL.brandName || '', country: a.country_of_origin || '', textile });
  // the format (4 Dec 2026): the family's headings (Follow the family) first; else the brand + category heading style; else (the brand has
  // no listing of this category yet) the copied SKU's own bullets, as before
  // (4 Dec 2026, format) the Reference ASIN first (Follow the family steps aside while one is set — fyActive), then the family, then the
  // brand + type format (team's / learned); with none, the copied SKU's own format (as before) — a never-listed type's default only when
  // the copied SKU has no bullets
  const fam = fam0, src = src0;
  const fm = fam ? null : cpyFmtFor({ brand: cpyHsBrand(F && F.brand), pt: CL.pt, f });
  const fmOn = fm && (fm.from !== 'default' || !src.length);
  const style = fmOn && !fm.noHeads ? fm.heads : null;
  const srcHeads = src.map(b => (typeof fyHead === 'function' ? (fyHead(b) || { raw: '' }).raw : ''));
  const heads = fam ? (typeof fyFamHeads === 'function' ? fyFamHeads(fam) : fam.heads) : style || (fmOn ? [] : srcHeads);
  const W = cpyWords(c, f);
  let title = CL.title || '';
  try { if (F && typeof aiTitleAutoFix === 'function' && title) title = aiTitleAutoFix(title, F, c).text || title; } catch (e) { /* the title as it is */ }
  try { if (textile && F) title = cpyTitleShape(title, F.fmt || CL.size).text; } catch (e) { /* as it is */ }
  try { if (fm && fmOn) title = cpyTitleFmt(title, fm, F).text; } catch (e) { /* as it is */ }
  const hlSrc = fam ? [typeof fyHlOf === 'function' ? fyHlOf(fam.model.m) : ''] : [String((CL.fields || {}).title_differentiation || '')];
  const fx = fmOn ? Object.assign({}, fm.write, !fm.noHeads && fm.heads ? {} : { count: fm.count }) : {};
  return { f, W, themes: [], comps: [], title, heads: heads.some(Boolean) ? heads : null, noHeads: (fmOn && fm.noHeads) || (!style && !fmOn && !!src.length && !heads.some(Boolean)), bodies: style ? [] : src,
    fill: !!style, hs: fmOn ? fm.hs : null, fmt: fmOn ? fm : null, fx, voc: cpyVocFor(CL.pt, { W, shapeOk }), tw: f.table ? null : cpyTypeWords(CL.pt, { W, V: cpyVocFor(CL.pt, { W, shapeOk }), f }),
    sep: cpySepOf(hlSrc), br: fx.br != null ? fx.br : /<br/i.test(fam ? fam.model.m.d || '' : CL.desc || ''), kwMax: cpyKwMax(c && c.cfg), cfg: c && c.cfg };
}
/** The four texts by our rules for a context → { hl, bullets, desc, kw, used }. */
function cpyWrite(ctx, o) {
  o = o || {};
  // (4 Dec 2026, format) the format's bullet count / length, description shape and Item Highlights length (cpyFmtFor)
  const X = ctx.fx || {};
  const B = cpyBullets(ctx.f, ctx.W, ctx.themes, { heads: ctx.heads, bodies: ctx.bodies, max: X.count || o.max, noHeads: ctx.noHeads, comps: ctx.comps, fill: ctx.fill, bmin: X.bmin, bmax: X.bmax, tw: ctx.tw });
  const desc = cpyDesc(ctx.f, ctx.W, { br: ctx.br, paras: X.paras, min: X.dmin, max: X.dmax, tw: ctx.tw });
  return { hl: cpyHl(ctx.f, ctx.W, ctx.themes, { title: ctx.hlTitle || ctx.title, comps: ctx.comps, max: X.hlMax, aim: X.hlAim, tw: ctx.tw }), bullets: B.bullets, purposes: B.purposes, used: B.used, desc,
    kw: cpyKw(ctx.f, ctx.W, { title: ctx.title, cfg: ctx.cfg, max: ctx.kwMax }) };
}
/** The best option of an AI answer for a field (the first that passes cpyCheck), else the rules' text: { text, by }. */
function cpyPick(field, options, rules, ctx) {
  // (5 Dec 2026) the AI's text: season words out of use sentences, out-of-season names out (cpySeasonFix) before it is judged
  const sf = v => (/^(?:bullets|desc|hl)$/.test(field) ? cpySeasonFixField(v).value : v);
  const list = (Array.isArray(options) ? options : [options]).map(sf).filter(x => (Array.isArray(x) ? x.length : cpyLine(x)));
  for (const v of list) if (!cpyCheck(field, v, ctx).length) return { text: v, by: 'ai' };
  return { text: rules, by: 'rules', why: list.length ? `✨ the AI's ${CPY_LABEL[field]} did not pass our checks (${cpyCheck(field, list[0], ctx)[0]}) — written by our rules` : '' };
}
/** The AI's bullets, option by option: each bullet the first of its options that passes, else the rules' bullet of the same place. */
function cpyPickBullets(options, rules, ctx) {
  const opts = (options || []).map(x => (Array.isArray(x) ? x : [x]).map(b => cpyLine(cpySeasonFix(b).text)).filter(Boolean));   // (5 Dec 2026) seasons as cpyPick
  let ai = 0;
  const ctxOf = i => Object.assign({}, ctx, { heads: ctx.heads ? [ctx.heads[i]] : null });
  const one = (b, i) => !cpyCheck('bullets', [b], ctxOf(i)).length;
  const n = ctx.heads && ctx.heads.length ? ctx.heads.length : Math.max(opts.length, rules.length);
  const out = [], whys = [];
  for (let i = 0; i < n; i++) {
    const pick = (opts[i] || []).find(b => one(b, i));
    if (pick) { out.push(pick); ai++; } else if (rules[i]) {
      out.push(rules[i]);
      // (9 Dec 2026, 2nd) why the AI's bullet was not used (create-new.js "Why it changed")
      if ((opts[i] || []).length) whys.push(`bullet ${i + 1}: ${(cpyCheck('bullets', [opts[i][0]], ctxOf(i))[0] || 'failed our checks').replace(/^bullet 1:? /, '')} — our rules' bullet used`);
    }
  }
  return { text: out, by: ai ? 'ai' : 'rules', ai, n: out.length, whys };
}

/* ============================================================================================
 * BULLET HEADINGS PER BRAND + CATEGORY (4 Dec 2026) — the house heading style
 *   LEARNED from all our listings of that brand + product type in the listing cache: the most used set of headings, in their order and
 *   style ("used by 290 of 321 CPC tablecloths"); a listing whose text describes another product (pillow / zipper in a tablecloth —
 *   family-format.js fyWrongOf) does not count. Ridhi and CPC each keep their own (Ridhi's account also holds Whimsical Corner: a listing
 *   counts for the brand its title names). The team can change it (history/cpyheads, shared) and go "Back to learned".
 *   USED for that brand + category everywhere — New listing, Existing listing, one SKU, every flat-file row: the same family's headings
 *   first (Follow the family), then this style, then our default headings (only when the brand has no listing of the category yet; after
 *   the first one is created, its headings are learned as the style). Always the category maximum (7): a style with fewer headings gets
 *   our default ones at the end, written the brand's way (capitals, dash or colon).
 * ============================================================================================ */
const CPY_HS_DOC = 'cpyheads';
const CPY_HS = { saved: {}, read: false, memo: new Map(), edit: null };
// a care heading the brand always writes, when the care is not known: a care sentence that claims nothing
// (4 Dec 2026, writing) the same for any product that is not a table linen — nothing about a table or a meal
const CPY_CARE_ANY_ITEM = ['Simple to look after.', 'Follow the care label and it stays fresh and ready to use again.', 'Fold it away when you are done, or keep it out for everyday use.',
  'Following the label keeps the colors looking fresh for longer.', 'A little care keeps it looking its best for a long time.'];
const CPY_CARE_ANY = ['Simple to look after.', 'Follow the care label and it stays fresh and ready for the next gathering.', 'Fold it away after the meal, or leave it on the table for weekday use.',
  'Following the label keeps the colors looking fresh for longer.'];
const cpyHsKey = (brand, pt) => `${cpyLine(brand)}|${String(pt || '').toUpperCase()}`;
/** The brand the text is for, always one of the account's own: CPC's account → CPC; Ridhi's account → the wizard's brand (Ridhi or
 *  Whimsical Corner), else the title's brand word when it is one of them, else Ridhi. */
function cpyHsBrand(hint) {
  const cl = typeof CL !== 'undefined' && CL ? CL : {}, wb = cl.wb || {};
  const pick = v => (/^whimsical corner$/i.test(cpyLine(v)) ? 'Whimsical Corner' : /^ridhi$/i.test(cpyLine(v)) ? 'Ridhi' : /^(?:cpc|cotton print club)$/i.test(cpyLine(v)) ? 'CPC' : '');
  const acct = cl.brand === 'CPC' || (!cl.brand && pick(wb.brandName) === 'CPC') ? 'CPC' : 'SP';
  if (acct === 'CPC') return 'CPC';
  return [wb.brandName, cl.brandName, hint].map(pick).find(b => b && b !== 'CPC') || 'Ridhi';
}
const cpyHsAcct = brand => (/^(?:cpc|cotton print club)$/i.test(cpyLine(brand)) ? 'CPC' : 'SP');
const cpyHsCat = pt => (typeof cnProductOf === 'function' ? cnProductOf(pt) : cpyCap(String(pt || '').toLowerCase().replace(/_/g, ' ')));
// a listing counts for the brand: CPC's account holds only CPC; in Ridhi's account the brand's own name is in the title
function cpyHsOfBrand(m, brand, acct) {
  if (acct === 'CPC') return true;
  return new RegExp(`(^|[^\\p{L}])${cpyRx(cpyLine(brand))}(?=$|[^\\p{L}])`, 'iu').test(String(m.t || ''));
}
/** LEARN: → { heads (the most used set, as written), n (listings that use it), total (listings of the brand + category with bullets),
 *  skipped (another product's text) }. Memo per listing-cache version. */
function cpyHsLearn(brand, pt) {
  const acct = cpyHsAcct(brand), P = String(pt || '').toUpperCase();
  const k = [brand, P, typeof lmVersion === 'function' ? lmVersion() : 0].join('|');
  if (CPY_HS.memo.has(k)) return CPY_HS.memo.get(k);
  const res = { heads: [], pos: [], n: 0, total: 0, skipped: 0, fmt: null };
  const docs = [], all = [];
  try {
    const list = typeof LM !== 'undefined' && LM.list && LM.list[acct];
    if (P && list && typeof lmGet === 'function' && (typeof lmOk !== 'function' || lmOk(acct))) {
      const groups = new Map();
      list.forEach((raw, sku) => {
        const m = lmGet(sku, acct);
        if (!m || m.lvl === 'parent' || String(m.pt || '').toUpperCase() !== P || !cpyHsOfBrand(m, brand, acct) || cpyBundle(m)) return;
        const bl = (Array.isArray(m.bl) ? m.bl : []).map(cpyLine).filter(Boolean);
        if (!bl.length) return;
        if (typeof fyWrongOf === 'function' && fyWrongOf({ title: m.t, bullets: bl, desc: m.d, kw: m.kw }, P).length) { res.skipped++; return; }
        res.total++;
        docs.push(cpyFmtOf(m, brand, P));                     // (4 Dec 2026, format) its count, lengths, description, title order
        // (5 Dec 2026) each heading at its own position (a bullet without one stays a gap — the rest never move up)
        const heads = bl.map(b => (typeof fyHead === 'function' ? (fyHead(b) || { raw: '' }).raw : ''));
        if (!heads.some(Boolean)) return;
        all.push({ heads, at: Number(m.upd || m.cr || m.readAt || 0) || 0 });
        const sig = heads.join('\u0001'), g = groups.get(sig) || { heads, n: 0 };
        g.n++;
        groups.set(sig, g);
      });
      // the majority vote (the most listings writing exactly these headings); a gap where our listings DO have a heading at that position →
      // the most used heading there (plurality), a tie → the most recent listing's
      const best = [...groups.values()].sort((a, z) => z.n - a.n || z.heads.filter(Boolean).length - a.heads.filter(Boolean).length || z.heads.length - a.heads.length)[0];
      if (best) {
        const pos = best.heads.map((h, i) => {
          const cnt = new Map();
          let M = 0;
          all.forEach(r => { if (i >= r.heads.length) return; M++; const x = r.heads[i]; if (!x) return; const e = cnt.get(x) || { n: 0, at: 0 }; e.n++; e.at = Math.max(e.at, r.at); cnt.set(x, e); });
          const top = [...cnt.entries()].sort((a, z) => z[1].n - a[1].n || z[1].at - a[1].at)[0];
          const head = h || (top ? top[0] : '');
          return { head, n: head && cnt.get(head) ? cnt.get(head).n : 0, of: M, filled: !h && !!head };
        });
        while (pos.length && !pos[pos.length - 1].head) pos.pop();
        Object.assign(res, { heads: pos.map(p => p.head), pos, n: best.n });
      }
      // every position's headings and how many of our listings use each (the style card: "used by N of M")
      const maxN = all.reduce((a, r) => Math.max(a, r.heads.length), 0);
      res.byPos = Array.from({ length: maxN }, (x, i) => { const cnt = new Map(); let M = 0; all.forEach(r => { if (i >= r.heads.length) return; M++; if (r.heads[i]) cnt.set(r.heads[i], (cnt.get(r.heads[i]) || 0) + 1); }); return { cnt, M }; });
      res.fmt = cpyFmtAgg(docs);
    }
  } catch (e) { /* nothing learned */ }
  CPY_HS.memo.set(k, res);
  if (CPY_HS.memo.size > 60) CPY_HS.memo.delete(CPY_HS.memo.keys().next().value);
  return res;
}
/** The style that applies: { heads, from: saved | learned | default, n, total, learned, by, at, brand, pt, label }. */
function cpyHsFor(brand, pt) {
  brand = cpyLine(brand) || cpyHsBrand();
  pt = String(pt || (typeof CL !== 'undefined' && CL && CL.pt) || '').toUpperCase();
  if (!CPY_HS.read) cpyHsLoad();
  const L = cpyHsLearn(brand, pt), saved = CPY_HS.saved[cpyHsKey(brand, pt)];
  const base = { n: L.n, total: L.total, skipped: L.skipped, learned: L.heads, brand, pt, label: `${brand} · ${cpyHsCat(pt)}` };
  if (saved && Array.isArray(saved.heads) && saved.heads.some(Boolean)) return Object.assign(base, { heads: saved.heads.map(cpyLine).filter(Boolean), from: 'saved', by: saved.by || '', at: saved.at || 0 });
  if (L.heads.length) return Object.assign(base, { heads: L.heads.slice(), from: 'learned' });
  return Object.assign(base, { heads: [], from: 'default' });
}
/** How a brand writes its headings: { caps: CAPS | Title | text, sep: " -" / ":" / " |" … } (the most used). */
function cpyHsForm(heads) {
  const n = { CAPS: 0, Title: 0, text: 0 }, seps = new Map();
  (heads || []).forEach(h => {
    const m = String(h || '').match(/^([^\p{L}\p{N}]*)(.*?\p{L}[^:|–—-]*?)(\s*(?:[:|]|[-–—])\s*)?$/u);
    if (!m) return;
    const word = m[2].trim(), sep = (m[3] || '').replace(/\s+$/, '');
    const caps = word === word.toUpperCase() && /\p{Lu}/u.test(word) ? 'CAPS' : word.split(/\s+/).filter(w => /^\p{L}/u.test(w)).every(w => /^\p{Lu}/u.test(w) || /^(?:and|of|for|the|to|with|in|on)$/.test(w)) ? 'Title' : 'text';
    n[caps]++;
    seps.set(sep, (seps.get(sep) || 0) + 1);
  });
  const caps = Object.keys(n).sort((a, z) => n[z] - n[a])[0] || 'CAPS';
  const sep = [...seps.entries()].sort((a, z) => z[1] - a[1])[0];
  return { caps: n[caps] ? caps : 'CAPS', sep: sep ? sep[0] : ' -' };
}
const cpyHsWord = (w, caps) => (caps === 'CAPS' ? w.toUpperCase() : caps === 'Title' ? w.toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, p, ch) => p + ch.toUpperCase()) : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
/** The style's headings made up to the category maximum: ours added at the end for the purposes it does not have (and the facts allow),
 *  written the brand's way. A longer style is cut to the maximum. */
function cpyHsFull(heads, f, max) {
  max = max || 7;
  const out = (heads || []).filter(Boolean).slice(0, max);
  if (!out.length) return out;
  const form = cpyHsForm(out);
  const taken = new Set(out.map(h => (CPY_HEAD_PURPOSE.find(([re]) => re.test(String(h).replace(/[-–—:|]+\s*$/, ''))) || [])[1]).filter(Boolean));
  for (const p of cpyPurposes(f || cpyFacts({}), 99)) {
    if (out.length >= max) break;
    if (taken.has(p)) continue;
    taken.add(p);
    out.push(cpyHsWord(cpyHouseOf(p, f), form.caps) + form.sep);
  }
  return out;
}
/* (5 Dec 2026) A HEADING THAT NAMES A FEATURE — every product type. A learned (or the team's) heading naming a part or a feature (pockets,
 * zipper, lining, handles, strap, closure, ruffle, tassel, reversible, insert …) is used only when THIS product has it: typed in step 2
 * (the type's facts, Fill for all rows), its attributes, the Reference ASIN, the copied SKU (its attributes and text), the product name
 * typed. Else the next most used heading at that position that fits, else our neutral heading in the same style. A "… Set" / "… Pack"
 * heading only for a set (Number of Items 2+), a single-item heading ("One …") never for a set. The text follows the same rule
 * (cpyFeatClaims: the AI's options, Check rows). A tote bag has handles, an apron its straps and ties, a quilt is quilted — by type. */
const CPY_FEAT = [['pocket', /\bpockets?\b/i], ['zipper', /\bzip(?:per(?:ed|s)?|s)?\b/i], ['lining', /\b(?:lined|lining)\b/i], ['handle', /\bhandles?\b/i], ['strap', /\bstraps?\b/i],
  ['closure', /\bclosures?\b/i], ['ruffle', /\bruffle[sd]?\b/i], ['tassel', /\btassels?\b/i], ['reversible', /\breversible\b/i], ['insert', /\binserts?\b/i], ['fringe', /\bfringe[sd]?\b/i],
  ['pompom', /\bpom[\s-]?poms?\b/i], ['lace', /\blace\b/i], ['embroidery', /\bembroider(?:y|ed)\b/i], ['scallop', /\bscallop(?:s|ed)?\b/i], ['quilted', /\bquilt(?:ed|ing)\b/i],
  ['padded', /\bpadd(?:ed|ing)\b/i], ['drawstring', /\bdrawstrings?\b/i], ['button', /\bbuttons?\b/i], ['magnetic', /\bmagnet(?:ic|s)?\b/i], ['compartment', /\bcompartments?\b/i],
  ['ties', /\bties\b/i], ['adjustable', /\badjustable\b/i]];
const CPY_FEAT_BY_TYPE = [[/TOTE|HANDBAG|BAG|POUCH/, ['handle']], [/APRON/, ['strap', 'ties', 'adjustable']], [/QUILT|COVERLET|BEDSPREAD/, ['quilted']]];
const CPY_SET_HEAD = /\b(?:sets?(?!\s+(?:the|your|a|an|up|off)\b)|packs?|pcs|pieces|bundles?|pairs?)\b|\bof\s+\d+\b/i;
const CPY_ONE_HEAD = /\b(?:single|one|1)\b(?!\s+of\s+a\s+kind)(?:\s+(?:pc|piece))?/i;
const cpyFeatsOf = t => CPY_FEAT.filter(([, re]) => re.test(String(t || ''))).map(([k]) => k);
/** This product's features and how many items it is → { has: Set(feature), n (items), from: [where they were found] }. */
function cpyFeatFacts(f) {
  f = f || {};
  const cl = typeof CL !== 'undefined' && CL ? CL : {}, wb = cl.wb || {}, parts = [], from = [];
  const say = (t, w) => { if (String(t || '').trim()) { parts.push(String(t)); if (w && cpyFeatsOf(t).length && !from.includes(w)) from.push(w); } };
  Object.entries(f.extra || {}).forEach(([k, v]) => { if (v && !/^(?:0|no|none|unlined)$/i.test(String(v).trim())) say(`${k === 'pockets' ? 'pocket' : k === 'drop' ? 'handle' : k} ${v}`, "step 2's facts"); });
  // the attributes: step 2's type facts, Fill for all rows, the copied SKU's — never our own text fields, never a "0" / "No" / "None"
  let a = {};
  try { a = cpyAttrsNow(); } catch (e) { a = {}; }
  Object.keys(a).forEach(k => { const v = String(a[k] || '').trim(); if (!v || /^(?:0|no|none|unlined|not applicable)$/i.test(v) || /^(?:item_name|bullet_point|product_description|generic_keywords?|title_differentiation|batteries_\w+|supplier_declared_dg_hz_regulation)$/.test(k)) return; say(`${k.replace(/_/g, ' ')} ${v}`, 'the attributes'); });
  say([wb.product, wb.design].join(' '), 'the product name typed');
  // (9 Dec 2026, 2nd) the points ticked under "What's true for OUR product?" (New listing with competitors) — "lace-up closure" ticked = a closure
  const tr = Array.isArray(f.truth) ? f.truth : typeof cnTruthNow === 'function' ? cnTruthNow().yes : [];
  if (tr.length) say(tr.join(' \u0001 '), 'the points you ticked');
  const ref = typeof cpyRefOn === 'function' && cpyRefOn() ? cl.ref : null;
  if (ref && ref.m) say([ref.m.t].concat(ref.m.bl || [], [ref.m.d]).join(' '), `the Reference ASIN ${ref.asin || ref.sku}`);
  let src = null;
  try { src = cl.src && typeof lmGet === 'function' ? lmGet(cl.src, cl.brand) || lmGet(cl.src) : null; } catch (e) { src = null; }
  if (cl.src) say([cl.srcTitle, src && src.t].concat((src && src.bl) || [], [src && src.d]).join(' '), `the copied SKU ${cl.src}`);
  const has = new Set(cpyFeatsOf(parts.join(' \u0001 ')));
  // (5 Dec 2026, print method) how it is made (Step 2) is a fact of the product: embroidered → it has embroidery
  const pmM = f.pm !== undefined ? f.pm : typeof pmNow === 'function' ? pmNow() : null;
  if (pmM && pmM.kinds && pmM.kinds.has('emb')) { has.add('embroidery'); if (!from.includes('how it is made (Step 2)')) from.push('how it is made (Step 2)'); }
  CPY_FEAT_BY_TYPE.forEach(([re, l]) => { if (re.test(String(f.pt || cl.pt || '').toUpperCase())) l.forEach(k => has.add(k)); });
  if (['zipper', 'button', 'magnetic', 'drawstring'].some(k => has.has(k))) has.add('closure');
  // how many items: the pack typed → the attributes → the copied SKU → our listings of the type (category profile) → 1
  const num = v => Number((String(v == null ? '' : v).match(/\d+/) || [])[0]) || 0;
  let n = num(f.pack) || num(wb.pack) || num(a.number_of_items) || num(a.unit_count) || num(src && src.va && cpyVal(src.va.number_of_items));
  if (!n && typeof cpfProfile === 'function') { try { const P = cpfProfile(); const x = P && P.fields['number_of_items#1.value']; if (x && x.n >= 2 && x.n / x.of >= 0.5) n = num(x.v); } catch (e) { n = 0; } }
  return { has, n: n || 1, from };
}
/** Why a heading does not fit this product ('' = it fits): a feature it does not have, a set heading for one item, one item for a set. */
function cpyHeadMisfit(h, F) {
  const miss = cpyFeatsOf(h).filter(k => !F.has.has(k));
  if (miss.length) return `no ${miss.join(', ')} in this product's facts`;
  if (CPY_SET_HEAD.test(h) && F.n <= 1) return 'a set heading — this is a single item';
  if (CPY_ONE_HEAD.test(h) && F.n > 1) return `a single-item heading — this is a set of ${F.n}`;
  return '';
}
/** The headings fitted to this product → { heads, log: [{ i, was, now, why, how }], facts }. L: cpyHsLearn (its byPos). */
function cpyHeadsFit(heads, f, L) {
  const F = cpyFeatFacts(f), out = (heads || []).slice(), log = [];
  const form = cpyHsForm(out.filter(Boolean));
  const used = new Set(out.map(h => String(h || '').toLowerCase()));
  out.forEach((h, i) => {
    if (!h) return;
    const why = cpyHeadMisfit(h, F);
    if (!why) return;
    // the next most used heading at this position that fits; else ours, neutral, in the same style, for a purpose not taken yet
    const bp = L && L.byPos && L.byPos[i];
    let to = bp ? [...bp.cnt.entries()].sort((a, z) => z[1] - a[1]).map(([x]) => x).find(x => x !== h && !used.has(x.toLowerCase()) && !cpyHeadMisfit(x, F)) || '' : '';
    let how = to ? `the next most used at bullet ${i + 1} (${bp.cnt.get(to)} of ${bp.M})` : '';
    if (!to) {
      const taken = new Set(out.map(x => (CPY_HEAD_PURPOSE.find(([re]) => re.test(String(x || '').replace(/[-–—:|]+\s*$/, ''))) || [])[1]).filter(Boolean));
      const p = cpyPurposes(f, 99).concat(CPY_ORDER).find(q => CPY_HOUSE_HEADS[q] && !taken.has(q) && !used.has((cpyHsWord(CPY_HOUSE_HEADS[q], form.caps) + form.sep).toLowerCase()));
      to = p ? cpyHsWord(cpyHouseOf(p, f), form.caps) + form.sep : '';
      how = 'our neutral heading in the same style';
    }
    if (!to) return;
    used.add(to.toLowerCase());
    out[i] = to;
    log.push({ i, was: h, now: to, why, how });
  });
  return { heads: out, log, facts: F };
}
/** (5 Dec 2026) A reference's headings with no gap: a bullet whose heading is not read gets our neutral one in the same style →
 *  { heads, log: [{ i, was: '', now, why (family-format.js fyHeadWhy), how }] } */
function cpyRefGaps(heads, f, bl) {
  const out = (heads || []).slice(), log = [];
  if (!out.some(Boolean) || out.every(Boolean)) return { heads: out, log };
  const form = cpyHsForm(out.filter(Boolean));
  const taken = new Set(out.map(x => (CPY_HEAD_PURPOSE.find(([re]) => re.test(String(x || '').replace(/[-–—:|]+\s*$/, ''))) || [])[1]).filter(Boolean));
  out.forEach((h, i) => {
    if (h) return;
    const p = cpyPurposes(f, 99).concat(CPY_ORDER).find(q => CPY_HOUSE_HEADS[q] && !taken.has(q));
    if (!p) return;
    taken.add(p);
    out[i] = cpyHsWord(cpyHouseOf(p, f), form.caps) + form.sep;
    log.push({ i, was: '', now: out[i], why: (typeof fyHeadWhy === 'function' && fyHeadWhy(bl[i])) || 'it has none', how: 'ours, in the same style' });
  });
  return { heads: out, log };
}
/** The features a text claims that this product does not have (the AI's options, Check rows) → ['pockets', …] as written. */
function cpyFeatClaims(text, F) {
  const t = String(text || '');
  if (!t || !F) return [];
  return CPY_FEAT.filter(([k, re]) => !F.has.has(k) && re.test(t)).map(([k, re]) => (t.match(re) || [k])[0].toLowerCase());
}

/* ----- (9 Dec 2026, 2nd) WHAT'S TRUE FOR OUR PRODUCT — the points ticked under "What's true for OUR product?" (create-new.js cnTruth) are
 * facts like the typed ones: our rules write sentences from them (a type we never listed has no other true words), and a point offered
 * and NOT ticked is a claim no text may make (cpyNotTicked — inside cpyUntrue, so every check has it). ----- */
/** A phrase's comparable form: lower case, words only, plural = singular ("Non-Slip Soles" = "non slip sole"). */
const cpyTrKey = s => String(s || '').toLowerCase().replace(/[’']/g, '').split(/[^\p{L}\p{N}%]+/u).filter(Boolean).map(w => w.replace(/(?<=\p{L}{2}[^s\d])s$/u, '')).join(' ');
/** The points NOT ticked a text says: ['rubber sole'] ([] = none). f: cpyFacts (notTrue). */
function cpyNotTicked(text, f) {
  const no = (f && f.notTrue) || [];
  if (!no.length || !text) return [];
  const t = ' ' + cpyTrKey(text) + ' ';
  // the whole point, or a word of it no fact of ours has ("a light lavender fragrance" says lavender scent) — never after no / without
  const nw = new Set(((f && f.notWords) || []).map(cpyTrKey));
  // ("refillable": refill / refills / refilling too)
  const said = w => nw.has(w) && new RegExp(`(?<!\\b(?:no|non|without|free of|zero) )\\b${w.length > 7 ? w.replace(/(?:able|ible)$/, '') + '\\w*' : w}\\b`).test(t);
  return no.filter(p => { const k = cpyTrKey(p); return k && (t.includes(' ' + k + ' ') || k.split(' ').some(said)); });
}
const CPY_TRUTH_ADJ = /^(?:non|anti)-\S+$|(?:able|ible|weight|proof|less|ive|ful)$|^(?:soft|cool|warm|dry|flexible|sturdy|durable|light|thick|thin|wide|deep|smooth|quick|stretchy|cushioned|padded|lined|quilted|insulated|adjustable|foldable|portable|reusable|washable|seamless|slip-on|lace-up)$/i;
const CPY_TRUTH_MASS = /^(?:support|mesh|cushioning|padding|grip|traction|protection|comfort|ventilation|fabric|cotton|foam|rubber|leather|storage|insulation|stretch|airflow|lining|material)$/i;
// a describing point ("lightweight", "non-slip", "fragrance free", "leak proof") or a thing ("a cushioned insole", "arch support",
// "hanging bags" — many), or what it needs none of ("no electricity needed" → they need no electricity)
const cpyTruthAdj = p => { const ws = cpyLine(p).toLowerCase().split(' '); return ws.every(w => CPY_TRUTH_ADJ.test(w)) || (ws.length <= 3 && /^(?:\S+-)?(?:free|proof|resistant|safe|friendly)$/.test(ws[ws.length - 1])); };
const cpyTruthNo = p => { const m = cpyLine(p).toLowerCase().match(/^(?:no|zero)\s+(.+?)(?:\s+(?:needed|required|necessary))?$/); return m && !/\s(?:and|or)\s/.test(m[1]) ? m[1] : ''; };
const cpyTruthMany = p => { const last = cpyLine(p).split(' ').pop(); return /s$/i.test(last) && !/(?:ss|us|is)$/i.test(last) && !CPY_TRUTH_MASS.test(last); };
const cpyTruthA = p => { const last = cpyLine(p).split(' ').pop(); return CPY_TRUTH_MASS.test(last) || cpyTruthMany(p) ? '' : /^[aeiou]/i.test(p) ? 'an ' : 'a '; };
const cpyTruthThing = p => (cpyTruthNo(p) ? `no ${cpyTruthNo(p)} needed` : cpyTruthAdj(p) ? `a ${cpyLine(p).toLowerCase()} ${/(?:free|safe|friendly)$/i.test(p) ? 'design' : 'build'}` : cpyTruthA(p) + cpyLine(p).toLowerCase());
/** Five plain sentences of one ticked point — nothing more than the point and the product (0–1 and 4: bullets, 2–3: the description);
 *  i: the point's place — each place its own wording, so five bullets never read alike. */
function cpyTruthLines(f, p0, i) {
  const p = cpyLine(p0).toLowerCase(), low = f.low || 'product', many = /s$/.test(low) ? low : `${low}s`, col = f.colour ? `${f.colour.toLowerCase()} ` : '', a = cpyTruthA(p), A = cpyCap(a + p);
  const k = Math.abs(Number(i) || 0), at = (l, d) => l[(k + (d || 0)) % l.length];
  // (9 Dec 2026, 2nd) "no electricity needed": they need no electricity
  const none = cpyTruthNo(p);
  if (none) {
    const vp = `need no ${none}`, ger = `needing no ${none}`;
    return [at([`Our ${col}${many} ${vp}, one of the first things buyers look for.`, `These ${col}${many} ${vp}, and that makes them easy to use.`, `Ours ${vp}, just as a good ${low} should.`, `Our ${col}${many} ${vp} at all.`]),
      at([`${cpyCap(ger)} makes them easy to live with, day after day.`, `With no ${none} needed, they are simple to put anywhere.`, `${cpyCap(ger)}, they are easy to reach for every day.`, `No ${none} is needed, so there is nothing extra to sort out.`]),
      at([`They ${vp}, which you notice from the first time you use them.`, `On top of that, they ${vp}.`, `They ${vp} as well.`, `And they ${vp}.`]),
      at([`${cpyCap(ger)} is one of the main reasons to choose this ${low}.`, `${cpyCap(ger)} is a quiet strength of this ${low}.`, `Many buyers look for a ${low} that needs no ${none}, and ours is one.`, `${cpyCap(ger)} makes this ${low} an easy pick.`], 1),
      at([`On a busy weekday or a slow weekend, that stays the same.`, `It is a big part of why they are easy to choose.`, `You notice it every time you use them.`, `It is a simple point that makes everyday use easier.`])];
  }
  // a thing of many ("hanging bags", "calcium chloride crystals"): they are / come
  const pl = cpyTruthMany(p), is = pl ? 'are' : 'is', it = pl ? 'They' : 'It', S = pl ? '' : 's';
  if (!cpyTruthAdj(p)) return [at([`Every ${low} comes with ${a}${p}, built in from the start.`, `${A} come${S} as standard on our ${col}${many}.`, `Our ${col}${many} have ${a}${p}, right out of the box.`, `You get ${a}${p} with every ${low}.`]),
      at([`The ${p} ${is} part of the design, not an extra you pay for.`, `${A} ${is} one of the points buyers check first, and ours ${pl ? 'have them' : 'has it'}.`, `Nothing to add or swap: the ${p} ${is} already there.`, `The ${p} ${is} a detail you notice every time you use them.`]),
      at([`You also get ${a}${p}, so there is nothing to add later.`, `There ${is} ${a}${p} too, ready from day one.`, `${A} ${is} included as standard.`, `On top of that come${S} ${a}${p}.`]),
      at([`${A} ${is} one of the main reasons to choose this ${low}.`, `Many buyers look for ${a}${p} first, and ours ${pl ? 'have them' : 'has it'}.`, `${A} make${S} this ${low} an easy pick.`, `${A} ${is} a detail you will be glad of every time you use them.`], 1),
      at([`${it} ${is} there every time you use them, from the first day on.`, `That is a big part of why they are easy to choose.`, `${it} stay${S} part of the ${low} for as long as you use it.`, `From the first day, ${pl ? 'they are' : 'it is'} ready to go.`])];
  return [
    at([`Our ${col}${many} are ${p}, one of the first things buyers look for.`, `${cpyCap(p)} by design, our ${col}${many} are easy to love.`, `These ${col}${many} are ${p}, and you can tell from the first use.`, `Ours are ${p}, just as a good ${low} should be.`]),
      at([`Being ${p} makes them easy to live with, day after day.`, `That ${p} quality is part of every ${low} we make in this style.`, `Being ${p}, they are easy to reach for every day.`, `A ${p} ${low} is simply nicer to use.`]),
      at([`They are ${p}, which you notice from the first time you use them.`, `On top of that, they are ${p}.`, `They are ${p} as well.`, `And they are ${p}.`]),
      at([`Being ${p} is one of the main reasons to choose this ${low}.`, `Being ${p} is a quiet strength of this ${low}.`, `Many buyers look for a ${p} ${low} first, and ours is one.`, `Being ${p} makes this ${low} an easy pick.`], 1),
      at([`On a busy weekday or a slow weekend, they stay ${p}.`, `It is a big part of why they are easy to choose.`, `You notice it every time you use them.`, `It is a simple point that makes everyday use easier.`])];
}
const cpyTruthFacts = f => [f.size && `This one is size ${f.size}.`, f.mat && `It is made with ${f.matLow}.`, f.colour && `The colour is ${f.colour}.`, f.care && `Care: ${f.care}.`].filter(Boolean);
const cpyTruthSum = (f, list) => `It brings together ${cpyList(list.map(cpyTruthThing))} in one ${f.low}.`;
/** Every sentence our rules can write from the ticked points and the typed facts — the self-check's words for a type without our writer
 *  (create-quality.js cqSelfFix). [] when nothing is ticked. */
function cpyTruthSentences(f) {
  const tr = (f && f.truth) || [];
  if (!tr.length) return [];
  const L = tr.map((p, i) => cpyTruthLines(f, p, i)), out = [];
  // (9 Dec 2026, 2nd) only a sentence that names its point stands alone ("It is one of the points buyers check first" says nothing on its own)
  const names = (s, p) => { const n = cpyTruthNo(p); return cpyHas(s, cpyLine(p)) || (!!n && cpyHas(s, n)); };
  [0, 1, 4, 2, 3].forEach(k => L.forEach((l, j) => { if (names(l[k], tr[j]) && !/^(?:On top of that|And they|They|It|That)\b/.test(l[k])) out.push(l[k]); }));
  // …then the other wordings of the same points (the pool fills a description to 800+ too)
  [1, 2, 3].forEach(d => tr.forEach((p, j) => cpyTruthLines(f, p, j + d).forEach(s => { if (names(s, p) && !/^(?:On top of that|And they|They|It|That)\b/.test(s)) out.push(s); })));
  if (tr.length > 1) out.push(cpyTruthSum(f, tr));
  return [...new Set(out.concat(cpyTruthFacts(f)))];
}
/** A bullet per ticked point (its heading, then what it is, the other points, a typed fact) — up to max, each at most 450 characters. */
function cpyTruthBullets(f, max) {
  const all = f.truth || [], facts = cpyTruthFacts(f), used = new Set();          // a sentence once across the bullets
  const lasts = [`It is an easy ${f.low || 'product'} to choose for everyday use.`, 'A simple, honest pick for everyday use.', 'It is made to be used, day in and day out.', 'Easy to like from the very first day.', 'Simple to choose and simple to use.'];
  return all.slice(0, max || CPY_DEF_N).map((p, i) => {
    const L = cpyTruthLines(f, p, i), others = all.filter(x => x !== p).slice(0, 4), head = `${cpyLine(p).toUpperCase()} - `;
    let body = '';
    // …then, while under 300, the other typed facts and one plain everyday line
    const more = facts.filter((x, k) => k !== i % facts.length), last = lasts.filter(x => !used.has(x));
    for (const s of [L[0], L[1], others.length ? `Along with it: ${cpyList(others.map(cpyTruthThing))}.` : '', L[4], facts.length ? facts[i % facts.length] : ''].filter(Boolean).concat(more, last)) {
      if (head.length + body.length >= CPY_B_MIN && (more.includes(s) || last.includes(s))) break;
      if (head.length + body.length + 1 + s.length > CPY_B_MAX || (used.has(s) && !/^Along with it:/.test(s))) continue;
      body = body ? `${body} ${s}` : s;
      used.add(s);
    }
    return head + body;
  });
}
/** A description from the ticked points and the typed facts (800+ characters with 4–5 points): what it is, each point, the facts. */
function cpyTruthDesc(f) {
  const tr = f.truth || [];
  if (!tr.length) return '';
  // (the points the other way round: never the bullets' "Along with it: …" list word for word)
  const intro = `Meet our ${f.colour ? f.colour.toLowerCase() + ' ' : ''}${f.low}${f.brandFull ? ` from ${f.brandFull}` : ''}.${tr.length > 1 ? ' ' + cpyTruthSum(f, tr.slice().reverse()) : ''}`;
  const mid = tr.map((p, i) => { const L = cpyTruthLines(f, p, i); return `${L[2]} ${L[3]}`; }).join(' ');
  return [intro, mid, cpyTruthFacts(f).concat(['Check the size before you order, so you get the one you need.']).join(' ')].join('\n\n');
}
/* ----- the team's style (shared): history/cpyheads { styles: { "CPC|TABLECLOTH": { heads, by, at } } } ----- */
async function cpyHsLoad() {
  if (CPY_HS.read || typeof getDoc !== 'function' || typeof doc !== 'function' || typeof db === 'undefined') return null;
  CPY_HS.read = true;
  try {
    const d = await getDoc(doc(db, 'history', CPY_HS_DOC));
    const v = d && d.exists && d.exists() ? d.data() : null;
    if (v && v.styles && typeof v.styles === 'object') { CPY_HS.saved = v.styles; cpyHsChanged(true); }
    return v;
  } catch (e) { return null; }
}
function cpyHsChanged(draw) {
  CPY_HS.memo.clear();
  if (typeof FF !== 'undefined' && FF) { if (FF.cmemo) FF.cmemo.clear(); if (FF.memo) FF.memo.k = ''; FF.checked = null; }
  if (draw && typeof clDraw === 'function') { try { clDraw(); } catch (e) { /* drawn next time */ } }
}
/** Save (heads) or go back to the learned one (null) — for the whole team; the test site saves nothing shared. → true when saved. */
async function cpyHsSave(brand, pt, heads) {
  const key = cpyHsKey(brand, pt), by = String((typeof ME !== 'undefined' && ME && ME.email) || '').toLowerCase();
  const styles = Object.assign({}, CPY_HS.saved);
  if (heads && heads.map(cpyLine).some(Boolean)) styles[key] = { heads: heads.map(cpyLine).filter(Boolean), by, at: Date.now() };
  else delete styles[key];
  CPY_HS.saved = styles;
  CPY_HS.edit = null;
  cpyHsChanged(false);
  if (typeof sqIsTest === 'function' && sqIsTest()) return false;
  if (typeof setDoc !== 'function' || typeof doc !== 'function' || typeof db === 'undefined') return false;
  try { await setDoc(doc(db, 'history', CPY_HS_DOC), { kind: 'cpyheads', styles, by, at: Date.now() }); return true; } catch (e) { return false; }
}
/** The context the text of the open draft is written with (its headings): New listing or Existing listing. */
function cpyHsCtx() {
  try {
    if (CL.mode === 'new') return typeof cnFacts === 'function' ? cpyCtxNew(cnFacts()) : null;
    return typeof clCpyCtx === 'function' ? clCpyCtx() : null;
  } catch (e) { return null; }
}
/** Step 2's card: "Headings: CPC · Tablecloth (from 290 listings)", the headings, and the team's editor. */
function cpyHsCardHtml() {
  if (typeof CL === 'undefined' || !CL || !CL.pt || (CL.mode !== 'new' && !CL.cloned)) return '';
  const fam = CL.mode !== 'new' && typeof fyActive === 'function' && fyActive();
  const hs = cpyHsFor(cpyHsBrand(), CL.pt);
  const cat = cpyHsCat(hs.pt).toLowerCase();
  const cx = cpyHsCtx();
  // (4 Dec 2026, format) the format that applies — the Reference ASIN's first
  const fm = cpyFmtFor({ pt: CL.pt, f: cx && cx.f, max: (typeof cnS === 'function' && CL.mode === 'new' && cnS().bmaxSchema) || 0 });
  const isRef = fm.from === 'ref';
  const from = isRef ? `from the reference ${fm.label}` : hs.from === 'saved' ? `the team's${hs.n ? ` — learned from ${hs.n} listing${hs.n === 1 ? '' : 's'}` : ''}` : hs.from === 'learned' ? `from ${hs.n} listing${hs.n === 1 ? '' : 's'}`
    : fm.from === 'learned' ? `from ${fm.L.total} listing${fm.L.total === 1 ? '' : 's'} (no headings)` : 'our default';
  const used = hs.from === 'learned' ? `used by ${hs.n} of ${hs.total} ${hs.brand} ${cat}${hs.total === 1 ? '' : 's'}${hs.skipped ? ` · ${hs.skipped} left out (another product's text)` : ''}`
    : hs.from === 'saved' ? `saved for the team${hs.by ? ` by ${hs.by}` : ''}${hs.at ? ` on ${new Date(hs.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : ''}`
    : `${hs.brand} has no ${cat} listing yet — the first one created becomes the style`;
  const full = fm.heads ? fm.heads : fm.noHeads ? [] : Object.values(CPY_HOUSE_HEADS).slice(0, fm.count).map(w => `${w} -`);
  const own = fm.heads && (isRef || fm.from !== 'default') ? Math.min(fm.own, full.length) : 0;
  // (5 Dec 2026) each position: its heading and how many of our listings use it there ("used by 9 of 21")
  const usedAt = (h, i) => { const u = !isRef && fm.L && fm.L.byPos && fm.L.byPos[i]; return u && h && u.M ? ` <small class="muted" data-cpy-hs-used>used by ${u.cnt.get(h) || 0} of ${u.M}</small>` : isRef && h ? ' <small class="muted" data-cpy-hs-used>the reference\'s own</small>' : ''; };
  // (5 Dec 2026) a learned heading this product does not fit (a feature it has not, a set heading for one item): what took its place, and why
  const refBl = (CL.ref && CL.ref.m && CL.ref.m.bl) || [];
  const fitAt = i => { const x = (fm.fit || []).find(y => y.i === i); return !x ? '' : x.was ? ` <small class="muted" data-cpy-hs-fit>instead of "${cpyEsc(x.was)}" — ${cpyEsc(x.why)}; ${cpyEsc(x.how)}</small>`
    : ` <small class="muted" data-cpy-hs-fit>the reference's bullet ${i + 1} (“${cpyEsc(String(refBl[i] || '').slice(0, 60))}…”) has no heading we read — ${cpyEsc(x.why)}; ${cpyEsc(x.how)}</small>`; };
  const list = full.length ? `<ol class="cpy-hs-list" data-cpy-hs-list>${full.map((h, i) => `<li><b>${cpyEsc(h || '(no heading)')}</b>${usedAt(h, i)}${fitAt(i)}${i >= own && (isRef || fm.from !== 'default') ? ' <small class="muted">added — ours, in the same style</small>' : ''}</li>`).join('')}</ol>`
    : `<div class="muted" data-cpy-hs-list>${fm.count} bullets without headings, as our ${cat}s are written</div>`;
  const edit = CPY_HS.edit || hs.heads.concat(['', '', '', '', '', '', '']).slice(0, Math.max(7, hs.heads.length));
  const editor = `<details class="fy-cmpbox" data-cpy-hs-edit${CPY_HS.edit ? ' open' : ''}><summary>Change the team's heading style</summary>`
    + `<div class="cpy-hs-in">${edit.map((h, i) => `<input data-cpy-hs-in="${i}" value="${cpyEsc(h)}" aria-label="heading ${i + 1}" placeholder="heading ${i + 1}">`).join('')}</div>`
    + `<small class="muted">Each heading exactly as it should be written (e.g. "PACKAGE INCLUDES -"). Empty boxes are left out; fewer than 7 → ours are added in the same style.</small><div class="cn-row">`
    + `<button type="button" class="sp-main" data-cpy="hssave" style="width:auto;padding:3px 12px">Save for the team</button>`
    + `<button type="button" class="ghost im-b" data-cpy="hsback"${hs.from === 'saved' ? '' : ' disabled'}>Back to learned</button></div></details>`;
  return `<div class="cw-card cpy-hs" data-cpy-hs><div class="cw-h">Heading style · ${cpyEsc(hs.label)} <small class="muted">${cpyEsc(used)}</small></div>`
    + cpyRefHtml(fm)
    + `<div class="cpy-hs-line" data-cpy-hs-line>Headings: <b>${cpyEsc(isRef ? fm.label : hs.label)}</b> (${cpyEsc(from)})</div>`
    + cpyFmtLineHtml(fm) + cpyTypeFieldsHtml(fm) + cpyVocHtml(fm)
    + (fam ? '<div class="muted" style="font-size:12px" data-cpy-hs-fam>This child follows its family\'s headings (Follow the family is on) — the family comes first; this style is for the rest.</div>' : '')
    + list + editor + '</div>';
}
/** Step 2: the optional "Reference ASIN (our listing)" box, and what it gave. */
function cpyRefHtml(fm) {
  const R = CL.ref || {};
  const say = R.busy ? `<div class="muted" data-cpy-ref-msg><span class="spin"></span> Finding ${cpyEsc(R.input)} among our listings…</div>`
    : R.err ? `<div class="err" data-cpy-ref-msg role="status">${cpyEsc(R.err)}</div>`
      : fm && fm.from === 'ref' ? `<div class="cw-found" data-cpy-ref-msg>✓ Format from <b>${cpyEsc(fm.label)}</b>${R.via ? ` <small class="muted">(its child ${cpyEsc(R.via)})</small>` : ''} <small class="muted">${R.live ? 'read live from Amazon' : 'from our listing cache'} — title order, ${fm.own} heading${fm.own === 1 ? '' : 's'}, ${(R.m && R.m.bl.length) || 0} bullets, description and highlight style</small></div>`
        + (R.m && R.m.pt && CL.pt && R.m.pt !== String(CL.pt).toUpperCase() ? `<div class="ff-warn" data-cpy-ref-pt>${cpyEsc(R.asin || R.sku)} is a ${cpyEsc(R.m.pt)} listing — this one is ${cpyEsc(String(CL.pt).toUpperCase())}. Its format is used as you asked; check the headings fit this product.</div>` : '')
        : '';
  return `<div class="cpy-ref" data-cpy-ref><label class="cw-f is-wide"><span>Reference ASIN (our listing) <small class="muted">optional — copies its format exactly; empty = how we list ${cpyEsc(fm ? fm.cat : 'this type')}s</small></span>`
    + `<div class="cw-row"><input data-cpy-ref-in value="${cpyEsc(R.input || '')}" placeholder="e.g. B0XXXXXXXX or our SKU" style="max-width:240px">`
    + `<button type="button" class="ghost im-b" data-cpy="refuse"${R.busy ? ' disabled' : ''}>Use its format</button>${R.input ? '<button type="button" class="ghost im-b" data-cpy="refclear">Clear</button>' : ''}</div></label>${say}</div>`;
}
/** "Format: 5 bullets · "Heading: paragraph" · about 220 characters each · description 2 paragraphs · title Brand · Product · Colour …" */
function cpyFmtLineHtml(fm) {
  if (!fm) return '';
  const w = fm.write || {}, parts = [`${fm.count} bullet${fm.count === 1 ? '' : 's'}${fm.count === CPY_DEF_N ? ' (always 5)' : ''}`];
  const h = (fm.heads || []).find(Boolean);
  if (h) parts.push(/:$/.test(h) ? '"Heading: paragraph"' : /\s[-–—]$/.test(h) ? '"HEADING - …"' : `"${h.replace(/^\s*[\p{L}\p{N}&' ]+/u, 'Heading')} …"`);
  if (w.bmax) parts.push(`about ${Math.round(((w.bmin || w.bmax) + w.bmax) / 2)} characters each`);
  if (w.paras) parts.push(`description ${w.paras} paragraph${w.paras === 1 ? '' : 's'}${w.dmax ? `, up to ${w.dmax} characters` : ''}`);
  if (w.title) parts.push(`title ${w.title.order.map(k => CPY_TK_NAME[k]).join(' · ')}`);
  if (!fm.shapeOk) parts.push('no shape word');
  const warn = fm.from === 'default' && !fm.linen ? `<div class="ff-warn" data-cpy-fmt-new>${cpyEsc(fm.brand)} has no ${cpyEsc(fm.cat)} listing yet — our default format (${fm.count} bullets "Heading: paragraph", benefit first). Please review; it is saved as the ${cpyEsc(fm.brand)} · ${cpyEsc(cpyHsCat(fm.pt))} style when the flat file is first downloaded.</div>` : '';
  return `<div class="muted" style="font-size:12px" data-cpy-fmt-line>Format: ${cpyEsc(parts.join(' · '))}</div>${warn}`;
}
/** Check rows: a row's headings against its brand + category style (not when it follows its family). → [message] */
function cpyHsRowMsgs(bullets) {
  if (typeof CL === 'undefined' || !CL || !CL.pt) return [];
  if (CL.mode !== 'new' && typeof fyActive === 'function' && fyActive()) return [];
  const hs = cpyHsFor(cpyHsBrand(), CL.pt);
  // (4 Dec 2026, format) the Reference ASIN's headings (its own, in order) when one is set; its bullet count for a type that is not a linen
  const fm = cpyFmtFor({ pt: CL.pt });
  // (5 Dec 2026) …the headings Sellora chose for THIS product (cpyHeadsFit: a feature it lacks replaced) — never its own choice flagged
  const want = fm.from === 'ref' ? (fm.heads || []).slice(0, fm.own) : hs.from === 'default' ? [] : (fm.heads || hs.heads).slice(0, hs.heads.length);
  const label = fm.from === 'ref' ? `reference ${fm.label}` : `${hs.label} style`;
  const bl = (bullets || []).map(cpyLine).filter(Boolean);
  const out = [];
  if (fm.from === 'ref' && !fm.linen && bl.length && bl.length !== fm.count) out.push(`${bl.length} bullets — the ${label} has ${fm.count}`);
  if (!want.length) return out;
  const got = bl.map(b => (typeof fyHead === 'function' ? (fyHead(b) || { raw: '' }).raw : ''));
  const bad = [];
  want.forEach((h, i) => { if (h && got[i] !== h) bad.push(`bullet ${i + 1} ${got[i] ? `"${got[i]}"` : i < got.length ? '(no heading)' : '(missing)'} — ${fm.from === 'ref' ? 'reference' : 'style'} "${h}"`); });
  if (bad.length) out.push(`Headings differ from the ${label}: ${bad.slice(0, 2).join(' · ')}${bad.length > 2 ? ` (+${bad.length - 2} more)` : ''}`);
  return out;
}

/* ============================================================================================
 * THE SHAPE WORD IN A TITLE FOLLOWS THE ROW'S OWN SIZE (4 Dec 2026)
 *   60x60 / 54x54 → Square · 120x80 / 90x60 → Rectangle (oblong / rectangular are fine in the other text) · "90 Round" / a plain "90" →
 *   Round · Oval only when typed. Every title option and every row's title — also one copied from a family / model SKU of another shape.
 *   Never two shape words; never another row's size (Check rows says so, as an error).
 * ============================================================================================ */
const CPY_SHAPE_RE = /\b(?:square|rectangle|rectangular|oblong|round|circle|circular|oval)\b/gi;
const CPY_SHAPE_PROD = /\b(?:table\s?cloths?|table\s?covers?)\b/i;
/** The shape a size says: Square / Rectangle / Round / Oval (typed only) / '' (no size, three numbers). */
function cpyShapeWant(size, typed) {
  const s = String(size || '');
  if (/\boval\b/i.test(s) || /^oval$/i.test(cpyLine(typed))) return 'Oval';
  const n = (s.match(/\d+(?:\.\d+)?/g) || []).map(Number);
  if (!n.length) return '';
  if (/\b(?:round|dia(?:meter)?)\b|Ø/i.test(s) || n.length === 1) return 'Round';
  if (n.length === 2) return n[0] === n[1] ? 'Square' : 'Rectangle';
  return '';
}
/** A title with the shape word its size says: the first shape word becomes it, a second one goes; none in a tablecloth title → put in
 *  before the product. o: { shape (typed, e.g. Oval), add: false (never add) } → { text, fixed }. */
function cpyTitleShape(title, size, o) {
  o = o || {};
  let t = String(title || '');
  const fixed = [], want = cpyShapeWant(size, o.shape);
  // (4 Dec 2026, format) a product type whose listings / template use no shape (a tote bag, an apron): no shape word in its title at all
  if (o.ok === false && t) {
    t = t.replace(CPY_SHAPE_RE, w => { fixed.push(`Removed shape "${w}" (our ${o.what || 'listings of this type'} name no shape)`); return ''; });
    return { text: t.replace(/\s{2,}/g, ' ').replace(/\s+([,.;:])/g, '$1').trim(), fixed };
  }
  if (!want || !t) return { text: t, fixed };
  let first = true;
  t = t.replace(CPY_SHAPE_RE, w => {
    if (!first) { fixed.push(`Removed second shape "${w}"`); return ''; }
    first = false;
    if (w.toLowerCase() === want.toLowerCase()) return w === want ? w : want;
    fixed.push(`${cpyCap(w.toLowerCase())} → ${want} (${cpyLine(size)})`);
    return want;
  });
  if (first && o.add !== false) { const m = t.match(CPY_SHAPE_PROD); if (m) { t = t.slice(0, m.index) + want + ' ' + t.slice(m.index); fixed.push(`Added shape: ${want}`); } }
  return { text: t.replace(/\s{2,}/g, ' ').replace(/\s+([,.;:])/g, '$1').trim(), fixed };
}
/** Check rows: what is wrong with a row title's shape and size: [message] (errors). */
function cpyTitleShapeProblems(title, size, o) {
  o = o || {};
  const t = String(title || ''), out = [], want = cpyShapeWant(size, o.shape);
  const ws = t.match(CPY_SHAPE_RE) || [];
  if (ws.length > 1) out.push(`the title has two shape words: ${ws.join(', ')}`);
  if (want && ws.length && ws[0].toLowerCase() !== want.toLowerCase()) out.push(`the title says "${ws[0]}" — ${cpyLine(size)} is ${want}`);
  // another size than the row's own (never another row's size in a title)
  const n = (String(size || '').match(/\d+(?:\.\d+)?/g) || []).map(Number), round = want === 'Round';
  if (n.length && typeof hTitleSizes === 'function') {
    const same = z => { const m = z.one ? [z.a] : z.c == null ? [z.a, z.b] : [z.a, z.b, z.c]; return m.slice().sort((a, b) => a - b).join() === n.slice().sort((a, b) => a - b).join() || (round && m.length === 2 && m[0] === n[0] && m[1] === n[0]); };
    const zs = hTitleSizes(t, false).concat(round ? hTitleSizes(t, true).filter(z => z.one) : []);
    const other = zs.find(z => !same(z));
    if (other) out.push(`the title names another size: ${other.text} (this row is ${cpyLine(size)})`);
  }
  return out;
}

/* ============================================================================================
 * OUR LISTING'S FORMAT, PER PRODUCT TYPE — with an optional REFERENCE ASIN (4 Dec 2026, part A)
 *   A tote bag was written in a tablecloth's format (7 bullets, "SIZE & FIT -", a shape in its title). Now each listing follows how WE
 *   already list its product type:
 *   PRIORITY: the Reference ASIN (one of OUR listings, typed in step 2) > the family (Follow the family on) > the team's saved style >
 *   learned from our listings of the brand + product type > our default.
 *   FROM THE SOURCE: the number of bullets, each heading exactly as written ("Heading: paragraph" / "HEADING - …"), the bullets' length,
 *   the description's paragraphs / length / line breaks, Item Highlights' length, the title's ORDER of parts and its separators.
 *   TABLE LINENS (tablecloth, table runner, napkin, placemat): always 7 bullets — the source's headings first, ours added in the same
 *   style — and without a reference everything else stays exactly as before. Every other type: the source's own bullet count.
 *   A TYPE WE HAVE NEVER LISTED: 5 bullets "Heading: paragraph" (Amazon's norm, benefit first) — saved as the brand + type style when its
 *   flat file is first downloaded (unless the team saved one).
 *   ON TOP, always: OUR TITLE FORMAT, the shape-follows-size rule (shape words only where the type uses a shape), sizes as written,
 *   Item Highlights never a title word. A competitor's ASIN is never the format model ("Learn from competitors" is for them).
 *   The reference: the listing cache → its SKU → a live read (?lfix=get, read-only) when the backend answers. CL.ref.
 * ============================================================================================ */
const CPY_LINEN_RE = /TABLECLOTH|TABLE_?RUNNER|NAPKIN|PLACE_?MAT|TABLE_COVER/;
// (13 Dec 2026) EXACTLY 5 BULLETS for every category, table linens too (they were 7)
const CPY_LINEN_N = 5, CPY_DEF_N = 5;
const cpyIsLinen = pt => CPY_LINEN_RE.test(String(pt || '').toUpperCase());
// (5 Dec 2026) a bundle of two products ("Tree Skirt & … Tissue Box Cover"): never teaches a type its words, headings or format
const cpyBundle = m => /\b(?:bundle|combo)\b/i.test(String((m && m.t) || ''));
const cpyVal = v => { const x = Array.isArray(v) ? v[0] : v; return cpyLine(x && typeof x === 'object' ? x.value : x); };
const cpyParasOf = d => String(d || '').split(/\n\s*\n|(?:<br\s*\/?>\s*){2,}/i).map(s => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);

/* ----- the title's parts: Brand · Colour · Design · Print · Material · Shape · Product · Size · Pack ----- */
const CPY_TK_NAME = { brand: 'Brand', colour: 'Colour', design: 'Design', print: 'Print', material: 'Material', shape: 'Shape', product: 'Product', size: 'Size', pack: 'Pack' };
const CPY_TK_BRAND = /\b(?:ridhi|cpc|cotton print club|whimsical corner)\b/i;
const CPY_TK_PRINT = /\b(?:hand[\s-]*block[\s-]*print(?:ed)?|block[\s-]*print(?:ed)?|hand[\s-]*print(?:ed)?|screen[\s-]*print(?:ed)?|digital(?:ly)?[\s-]*print(?:ed)?|embroidered|tie[\s-]*dye(?:d)?|jacquard)\b/i;
const CPY_TK_MAT = /(?:\b\d+\s?%\s*)?\b(?:cotton|linen|jute|polyester|canvas|silk|velvet|wool)\b/i;
const CPY_TK_PACK = /\b(?:(?:pack|set) of \d+|\d+[\s-]?(?:pack|pcs|pieces|count))\b/i;
const CPY_TK_DIM = '\\d+(?:\\.\\d+)?\\s*(?:["”″]|inch(?:es)?)?\\s*(?:[WLHD]\\b)?';
const CPY_TK_SIZE = new RegExp(`${CPY_TK_DIM}\\s*[x×X*]\\s*${CPY_TK_DIM}(?:\\s*[x×X*]\\s*${CPY_TK_DIM})?(?:\\s*(?:inch(?:es)?|in\\b|cm))?|\\b\\d+(?:\\.\\d+)?\\s*(?:inch(?:es)?|in\\b|cm|oz|ml)\\b(?:\\s+round\\b)?`, 'i');
// a typed phrase found in a title: case, spaces / hyphens and a plural ignored ("Tote Bag" = "tote bags", "Table Cloth" = "Tablecloth")
function cpyPhraseRe(p) {
  const ws = cpyLine(p).split(/[\s-]+/).filter(Boolean).map(cpyRx);
  return ws.length ? new RegExp(`(^|[^\\p{L}\\p{N}])(${ws.join('[\\s-]*')}(?:e?s)?)(?=$|[^\\p{L}\\p{N}])`, 'iu') : null;
}
/** The known parts of a title: [{ s, e, k }] in their order, never overlapping (the longer first). k: facts of the listing. */
function cpyTitleSpans(t, k) {
  k = k || {};
  const cand = [];
  const at = (kind, re, src) => {
    if (!re) return;
    const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
    let m;
    while ((m = g.exec(src))) {
      if (!m[0]) { g.lastIndex++; continue; }
      const lead = re.source.startsWith('(^|') ? m[1].length : 0;
      cand.push({ s: m.index + lead, e: m.index + m[0].length, k: kind });
    }
  };
  [['brand', k.brand], ['colour', k.colour], ['design', k.design], ['print', k.print], ['material', k.material], ['product', k.product], ['size', k.size], ['pack', k.pack]]
    .forEach(([kind, v]) => { if (cpyLine(v)) at(kind, cpyPhraseRe(v), t); });
  if (/^tablecloth$/i.test(cpyLine(k.product))) at('product', cpyPhraseRe('Table Cloth'), t);
  at('brand', CPY_TK_BRAND, t); at('print', CPY_TK_PRINT, t); at('material', CPY_TK_MAT, t); at('shape', new RegExp(CPY_SHAPE_RE.source, 'i'), t);
  at('size', CPY_TK_SIZE, t); at('pack', CPY_TK_PACK, t);
  cand.sort((a, z) => a.s - z.s || (z.e - z.s) - (a.e - a.s));
  const out = [];
  cand.forEach(c => { if (!out.some(o => c.s < o.e && o.s < c.e)) out.push(c); });
  return out.sort((a, z) => a.s - z.s);
}
const cpyNormSep = s => { const x = String(s || '').trim(); return !x ? '' : /^,$/.test(x) ? ', ' : ` ${x} `; };
/** A title as parts: [{ k (a part's kind, or 'other' for the words between), text, sep (what stands before it) }]. */
function cpyTitleUnits(t, k) {
  t = cpyLine(t);
  const out = [];
  let at = 0, sep = '';
  const gap = g => {
    const m = g.match(/^(\s*[-–—|,:/]+\s*|\s*)([\s\S]*?)(\s*[-–—|,:/]+\s*|\s*)$/) || ['', '', g, ''];
    if (m[2].trim()) { out.push({ k: 'other', text: m[2].trim(), sep: out.length ? cpyNormSep(m[1]) || ' ' : '' }); sep = cpyNormSep(m[3]); } else sep = cpyNormSep(m[1] + m[3]);
  };
  cpyTitleSpans(t, k).forEach(s => {
    gap(t.slice(at, s.s));
    out.push({ k: s.k, text: t.slice(s.s, s.e), sep: out.length ? sep || ' ' : '' });
    at = s.e; sep = '';
  });
  gap(t.slice(at));
  return out;
}
/** A title's pattern: { order: [kinds in their first place], seps: { kind: the separator before it }, sig, shape }. null without 3 parts. */
function cpyTitlePattern(t, k) {
  const order = [], seps = {};
  cpyTitleUnits(t, k).forEach(u => { if (u.k === 'other' || order.includes(u.k)) return; order.push(u.k); if (u.sep && u.sep.trim()) seps[u.k] = u.sep; });
  if (order.length < 3) return null;
  return { order, seps, sig: order.map(x => (seps[x] ? seps[x].trim() : '') + x).join(' '), shape: order.includes('shape') };
}
/** Our title in the source's ORDER and with its separators — our own words only (a part the source has and we do not is never made
 *  up; ours the source lacks stay after the part they followed). o: { dropShape, label } → { text, fixed }. */
function cpyTitleReorder(t, P, k, o) {
  o = o || {};
  const t0 = cpyLine(t);
  let us = cpyTitleUnits(t0, k);
  if (o.dropShape) us = us.filter(u => u.k !== 'shape');
  if (!P || us.filter(u => u.k !== 'other').length < 2) return { text: t0, fixed: [] };
  const gs = [];
  us.forEach(u => { if (u.k === 'other' && gs.length) gs[gs.length - 1].parts.push(u); else gs.push({ k: u.k, parts: [u] }); });
  let last = -1;
  gs.forEach((g, i) => { const j = P.order.indexOf(g.k); g.key = j >= 0 ? j : last + 0.001 * (i + 1); last = g.key; });
  const sorted = gs.slice().sort((a, z) => a.key - z.key);
  let text = '';
  sorted.forEach((g, i) => {
    const inP = P.order.includes(g.k);
    const sep = i === 0 ? '' : inP ? (P.seps[g.k] || ' ') : (g.parts[0].sep || ' ');
    text += sep + g.parts.map((p, j) => (j ? (p.sep || ' ') : '') + p.text).join('');
  });
  text = text.replace(/\s{2,}/g, ' ').replace(/\s+,/g, ',').replace(/^[\s,|–—-]+|[\s,|–—-]+$/g, '').trim();
  if (text === t0) return { text: t0, fixed: [] };
  return { text, fixed: [`Title in the order of ${o.label || 'our listings'}: ${P.order.map(x => CPY_TK_NAME[x]).join(' · ')}`] };
}
// the facts a listing of ours states (to find its title's parts)
function cpyListingFacts(m, brand, pt) {
  const va = (m && m.va) || {};
  const col = cpyVal(va.color), t = String((m && m.t) || '');
  const colAt = typeof cqIsMix === 'function' && cqIsMix(col) ? ((t.match(CQ_MIX_TITLE) || [])[0] || col) : (typeof aiColourAt === 'function' && col ? aiColourAt(t, col, { brand: '' }) || col : col);
  return { brand: cpyLine(brand), colour: colAt, size: cpyVal(va.size), material: cpyVal(va.material) || cpyVal(va.fabric_type), design: cpyVal(va.pattern) || cpyVal(va.pattern_name),
    product: typeof cnProductOf === 'function' ? cnProductOf(pt || (m && m.pt)) : '' };
}
// our title's facts (New listing: the typed basics; Existing: the wizard's basics and the new colour / size)
function cpyTitleK(F) {
  const cl = typeof CL !== 'undefined' && CL ? CL : {}, wb = cl.wb || {};
  const b = cl.mode === 'new' && typeof cnS === 'function' ? cnS().basics : {};
  return { brand: (F && F.brand) || cl.brandName || '', colour: (F && F.colour) || cl.colour || b.colour || '', size: (F && F.fmt) || cl.size || b.size || '', product: (F && F.product) || wb.product || (typeof cnProductOf === 'function' ? cnProductOf(cl.pt) : ''),
    material: b.material || wb.material || '', design: b.design || wb.design || '', print: (F && F.print) || b.print || wb.print || '', pack: (F && F.pack) || b.pack || wb.pack || '' };
}

/* ----- one listing's format, and our listings' together ----- */
/** → { heads (as written, '' = none), count, blen (average bullet length), desc: { paras, len, br }, hl: { len }, title (pattern), shape } */
function cpyFmtOf(m, brand, pt) {
  m = m || {};
  const bl = (Array.isArray(m.bl) ? m.bl : []).map(cpyLine).filter(Boolean);
  const d = String(m.d || ''), hl = cpyLine(typeof fyHlOf === 'function' ? fyHlOf(m) : (Array.isArray(m.hl) ? m.hl.join(' ') : m.hl || ''));
  const title = cpyTitlePattern(m.t, cpyListingFacts(m, brand, pt));
  return { heads: bl.map(b => (typeof fyHead === 'function' ? (fyHead(b) || { raw: '' }).raw : '')), count: bl.length, blen: bl.length ? Math.round(bl.reduce((a, b) => a + b.length, 0) / bl.length) : 0,
    desc: d.trim() ? { paras: cpyParasOf(d).length, len: d.length, br: /<br\s*\/?>/i.test(d) } : null, hl: hl ? { len: hl.length } : null, title,
    shape: !!(title && title.shape) };                                   // (5 Dec 2026) a shape word only where our titles write one (never from Item Shape alone)
}
/** Our listings of a brand + type together: the most used count / description / title order, the middle lengths. */
function cpyFmtAgg(docs) {
  if (!docs || !docs.length) return null;
  const mode = arr => { const n = new Map(); arr.forEach(v => n.set(v, (n.get(v) || 0) + 1)); return [...n.entries()].sort((a, z) => z[1] - a[1])[0] || [null, 0]; };
  const med = arr => { const s = arr.filter(x => x > 0).sort((a, z) => a - z); return s.length ? s[Math.floor(s.length / 2)] : 0; };
  const ds = docs.map(x => x.desc).filter(Boolean), hs = docs.map(x => x.hl).filter(Boolean), ts = docs.map(x => x.title).filter(Boolean);
  const [tsig, tn] = mode(ts.map(p => p.sig));
  return { n: docs.length, count: mode(docs.map(x => x.count).filter(Boolean))[0] || 0, blen: med(docs.map(x => x.blen)),
    noHeads: docs.filter(x => !x.heads.some(Boolean)).length > docs.length / 2,
    desc: ds.length ? { paras: mode(ds.map(x => x.paras))[0], len: med(ds.map(x => x.len)), br: ds.filter(x => x.br).length > ds.length / 2 } : null,
    hl: hs.length ? { len: med(hs.map(x => x.len)) } : null,
    // the title order only when most of them agree (3+ listings, 60 %+)
    title: tn >= 3 && tn / docs.length >= 0.6 ? ts.find(p => p.sig === tsig) : null, titleN: tn,
    shape: docs.filter(x => x.shape).length >= docs.length / 2 };
}
/** A type we have never listed: Amazon's norm — 5 benefit-led bullets "Heading: paragraph", headings in Title Case with a colon. */
function cpyFmtDefault(f, n) {
  n = n || CPY_DEF_N;
  // the purposes the facts allow, then care (a sentence that claims nothing when the care is not known), occasions, a gift — always n
  const ps = cpyPurposes(f || cpyFacts({}), 99);
  ['care', 'occasion', 'gift', 'design', 'fit'].forEach(p => { if (ps.length < n && !ps.includes(p)) ps.push(p); });
  return CPY_ORDER.filter(p => ps.includes(p)).slice(0, n).map(p => cpyHsWord(cpyHouseOf(p, f), 'Title') + ':');
}
// the template asks for a shape (its Item Shape is required) — a type we have never listed takes a shape word only then
function cpyTplShape(pt) {
  const tpl = typeof FF !== 'undefined' && FF && FF.tpl ? FF.tpl[String(pt || '').toUpperCase()] : null;
  return !!(tpl && (tpl.cols || []).some(c => /^item_shape\b/i.test(String(c.name || '')) && c.req === 'required'));
}

/* ----- THE REFERENCE ASIN (step 2, both tabs): one of OUR listings, whose format the new one copies ----- */
const cpyRefOn = () => !!(typeof CL !== 'undefined' && CL && CL.ref && CL.ref.m && !CL.ref.err);
// our listing on an ASIN (both accounts — the brand's own first; a child with bullets before its parent), or by our SKU
function cpyRefHit(raw) {
  const cl = typeof CL !== 'undefined' && CL ? CL : {};
  const asin = (String(raw || '').match(/\b(B0[A-Z0-9]{8})\b/i) || [])[1];
  const mine = b => (b === (cl.brand || '') ? 0 : 1);
  if (asin) {
    const A = asin.toUpperCase(), hits = [];
    if (typeof LM !== 'undefined' && LM.list) ['SP', 'CPC'].forEach(b => { const l = LM.list[b]; if (l && l.forEach) l.forEach((r, sku) => { if (r && String(r.asin || '').toUpperCase() === A) hits.push({ sku, acct: b, asin: A }); }); });
    hits.forEach(h => { const m = typeof lmGet === 'function' ? lmGet(h.sku, h.acct) : null; h.m = m; h.bl = m && Array.isArray(m.bl) ? m.bl.filter(Boolean).length : 0; });
    hits.sort((a, z) => mine(a.acct) - mine(z.acct) || (z.bl ? 1 : 0) - (a.bl ? 1 : 0) || a.sku.localeCompare(z.sku));
    return hits[0] || null;
  }
  const sku = cpyLine(raw);
  if (!sku || typeof lmGet !== 'function') return null;
  for (const b of ['SP', 'CPC'].sort((a, z) => mine(a) - mine(z))) { const m = lmGet(sku, b); if (m) return { sku, acct: b, asin: String(m.asin || '').toUpperCase(), m }; }
  return null;
}
// a parent has no text of its own: its first child with bullets
function cpyRefChild(hit) {
  const m = hit.m || {};
  if ((Array.isArray(m.bl) && m.bl.filter(Boolean).length) || typeof LM === 'undefined' || !LM.list || !LM.list[hit.acct]) return hit;
  let kid = null;
  LM.list[hit.acct].forEach((r, sku) => { if (kid || !r || String(r.psku || '') !== hit.sku) return; const k = lmGet(sku, hit.acct); if (k && Array.isArray(k.bl) && k.bl.filter(Boolean).length) kid = { sku, acct: hit.acct, asin: hit.asin, m: k, via: sku }; });
  return kid || hit;
}
const cpyRefTake = m => ({ t: cpyLine(m.t), bl: (Array.isArray(m.bl) ? m.bl : []).map(cpyLine).filter(Boolean), d: String(m.d || ''), hl: typeof fyHlOf === 'function' ? fyHlOf(m) : cpyLine(m.hl), kw: cpyLine(m.kw), pt: String(m.pt || '').toUpperCase(), va: m.va || {} });
/** "Use" (step 2): find it among our listings, take its format; then read it live from Amazon (read-only) when the backend answers. */
async function cpyRefUse(input) {
  const raw = cpyLine(input);
  CPY_HS.memo.clear();
  if (!raw) { CL.ref = null; cpyHsChanged(true); return null; }
  const R = CL.ref = { input: raw, busy: true };
  const redraw = () => { if (typeof clDraw === 'function') { try { clDraw(); } catch (e) { /* drawn next time */ } } };
  let hit = cpyRefHit(raw);
  if (!hit && typeof lmEnsure === 'function') { redraw(); try { await lmEnsure(); } catch (e) { /* said below */ } hit = cpyRefHit(raw); }
  const asinTyped = (raw.match(/\b(B0[A-Z0-9]{8})\b/i) || [])[1];
  if (!hit) {
    const loading = typeof lmOk === 'function' && !lmOk('');
    R.busy = false;
    R.err = loading ? `Our listings are still loading — ${raw} could not be looked up yet. Try again in a minute.`
      : `This ${asinTyped ? 'ASIN' : 'SKU'} isn't one of our listings (${asinTyped ? asinTyped.toUpperCase() : raw}) — a competitor's ASIN goes in "Learn from competitors"; the format comes only from our own listings.`;
    cpyHsChanged(true);
    return R;
  }
  hit = cpyRefChild(hit);
  Object.assign(R, { asin: hit.asin || (hit.m && String(hit.m.asin || '').toUpperCase()) || '', sku: hit.sku, acct: hit.acct, via: hit.via || '', m: cpyRefTake(hit.m || {}), live: false, err: '' });
  // (12 Dec 2026) a model that breaks our rules: its family's sibling that follows them all, said which (text-model.js tmRefPick)
  if (typeof tmRefPick === 'function') { try { tmRefPick(R, hit); } catch (e) { /* the listing given */ } }
  R.what = (typeof cnProductOf === 'function' ? cnProductOf(R.m.pt) : R.m.pt).toLowerCase();
  if (!R.m.bl.length) R.err = `${R.asin || R.sku} has no bullet points in our listing cache — pick a listing with its text.`;
  R.busy = false;
  cpyHsChanged(true);
  // the live read (Amazon's own copy, read-only) — the cache's copy stays when it cannot be read
  if (!R.err && typeof baCall === 'function') {
    try {
      const r = await baCall({ lfix: 'get', brand: R.acct, sku: R.sku });
      const A = r && r.ok && r.attributes;
      if (A && Object.keys(A).length && CL.ref === R) {
        const x = typeof clFromAmazon === 'function' ? clFromAmazon(R.sku, R.acct, r) : null;
        const hl = (A.title_differentiation || []).map(v => cpyLine(v && v.value)).filter(Boolean).join(' ');
        if (x && x.bl && x.bl.length) { R.m = Object.assign(cpyRefTake(x), { hl: hl || R.m.hl, pt: String(x.pt || R.m.pt).toUpperCase(), va: Object.assign({}, R.m.va, Object.fromEntries(Object.entries(x.va || {}).filter(([, v]) => cpyVal(v)))) }); R.live = true; cpyHsChanged(true); }
      }
    } catch (e) { /* the cache's copy */ }
  }
  return R;
}

/* ----- THE FORMAT THAT APPLIES ----- */
/** o: { brand, pt, f (facts), max (Amazon's bullet maximum, when read) } → { from: ref | saved | learned | default, label, heads (null = our
 *  house headings / none), own (the source's own headings), count, noHeads, linen, write: { count, bmin, bmax, paras, br, dmin, dmax, hlMax,
 *  hlAim, title }, shapeOk, hs, L, ref } */
function cpyFmtFor(o) {
  o = o || {};
  const cl = typeof CL !== 'undefined' && CL ? CL : {};
  const pt = String(o.pt || cl.pt || '').toUpperCase(), brand = cpyLine(o.brand) || cpyHsBrand(), linen = cpyIsLinen(pt);
  const f = o.f || cpyFacts({ pt });
  const hs = cpyHsFor(brand, pt), L = cpyHsLearn(brand, pt), agg = L.fmt;
  const ref = cpyRefOn() ? cl.ref : null;
  const src = ref ? cpyFmtOf(ref.m, brand, ref.m.pt || pt) : null;
  const cap = o.max > 0 ? o.max : 10;
  let from = ref ? 'ref' : hs.from, heads = null, own = 0, count = 0, noHeads = false;
  let learnedHeads = null, fitLog = [];
  const sizeHeads0 = l => (typeof cqSizeHead === 'function' && Array.isArray(l) ? l.map(h => (h ? cqSizeHead(h) : h)) : l);
  // (5 Dec 2026, print method) …and the make heading follows how THIS product is made (print-method.js pmHead)
  const sizeHeads = l => { const x = sizeHeads0(l); return typeof pmHead === 'function' && Array.isArray(x) ? x.map(h => (h ? pmHead(h, typeof pmNow === 'function' ? pmNow() : null) : h)) : x; };
  if (ref) {
    own = src.heads.filter(Boolean).length;
    if (!own) { noHeads = true; count = Math.min(cap, CPY_DEF_N); }
    else {
      // (5 Dec 2026) every heading filled: a reference bullet whose heading cannot be read gets ours in the same style — and why it was not read
      const gap = cpyRefGaps(src.heads, f, (ref.m && ref.m.bl) || []);
      heads = sizeHeads(cpyHsFull(gap.heads, f, Math.min(cap, CPY_DEF_N)));
      fitLog = gap.log;
    }
  } else if (from === 'saved' || from === 'learned') {
    own = hs.heads.length;
    // a table linen: 7 always; any other type: the count our listings use (the saved style: its own count)
    const n = Math.min(cap, CPY_DEF_N);
    heads = cpyHsFull(hs.heads, f, n);
    // (5 Dec 2026) a heading naming a feature this product does not have (or a set heading for one item): the next one that fits
    learnedHeads = heads.slice();
    const fit = cpyHeadsFit(heads, f, L);
    heads = sizeHeads(fit.heads); fitLog = fit.log;
  } else if (!linen && agg && agg.noHeads && agg.count) { from = 'learned'; noHeads = true; count = Math.min(cap, CPY_DEF_N); }
  else if (!linen) heads = cpyFmtDefault(f, Math.min(cap, CPY_DEF_N));
  count = heads ? heads.length : count || Math.min(cap, linen ? CPY_LINEN_N : CPY_DEF_N);
  // the shape of the text: the reference's; else (not a table linen — those stay as they were) what our listings of the type do
  const shp = src || (!linen && agg ? agg : null);
  const write = { count };
  if (shp) {
    // (4 Dec 2026, writing) every bullet 300–450 and Item Highlights 100–125, whatever the source's own lengths (the team's rule)
    if (shp.desc) {
      write.paras = shp.desc.paras; write.br = shp.desc.br;
      // (5 Dec 2026) never under 800 (the quality gate) — a shorter source keeps its paragraphs, our length
      if (shp.desc.len >= 200) { write.dmin = Math.max(800, Math.round(shp.desc.len * 0.8)); write.dmax = Math.min(2000, Math.max(1500, Math.round(shp.desc.len * 1.2))); }
    }
    write.title = shp.title || null;
  }
  // a shape word only where the type uses one: a table linen, a shape typed with a size, the source's titles / Item Shape, or (a type never
  // listed) a template that requires Item Shape
  const typed = pt === String(cl.pt || '').toUpperCase() && /\b(?:square|rectangle|rectangular|oblong|round|oval)\b/i.test(String((cl.wb && cl.wb.sizes) || ''));
  // (5 Dec 2026) the Reference ASIN decides (its title names a shape or not), then a table linen, our listings' titles, the template
  const shapeOk = typed || (src ? src.shape : linen || (agg ? agg.shape : cpyTplShape(pt)));
  const cat = cpyHsCat(pt).toLowerCase();
  const label = ref ? `${ref.asin || ref.sku} (our ${ref.what || cat})` : hs.label;
  return { from, label, heads, own, count, noHeads, linen, write, shapeOk, hs, L, brand, pt, cat, fill: true, learnedHeads, fit: fitLog,
    ref: ref ? { asin: ref.asin, sku: ref.sku, what: ref.what, live: ref.live, pt: ref.m.pt } : null };
}
/** The title our way AND in the format's order: the source's order and separators (a table linen without a reference: as before), and
 *  no shape word where the type uses none. → { text, fixed } */
function cpyTitleFmt(title, fm, F) {
  if (!fm || !title) return { text: title || '', fixed: [] };
  let text = cpyLine(title), fixed = [];
  if (!fm.shapeOk) { const sh = cpyTitleShape(text, '', { ok: false, what: `${fm.cat}s` }); text = sh.text; fixed = fixed.concat(sh.fixed); }
  if (fm.write && fm.write.title) {
    const r = cpyTitleReorder(text, fm.write.title, cpyTitleK(F), { label: fm.from === 'ref' ? fm.label : `our ${fm.brand} ${fm.cat}s` });
    text = r.text; fixed = fixed.concat(r.fixed);
  }
  return { text, fixed };
}
/** The context's format fields (cpyCtxNew / cpyCtxClone). */
function cpyFmtCtx(fm) {
  if (!fm) return {};
  return { heads: fm.noHeads ? null : fm.heads, noHeads: fm.noHeads, fill: !!fm.heads, fmt: fm, fx: fm.write, br: fm.write.br };
}
/** A type we had never listed: its format (the headings the flat file went out with) saved as the brand + type style on its first
 *  download — unless the team saved one. → true when saved. */
async function cpyFmtSaveFirst() {
  try {
    if (typeof CL === 'undefined' || !CL || !CL.pt) return false;
    const fm = cpyFmtFor({ pt: CL.pt });
    if (fm.from !== 'default' || fm.hs.from === 'saved') return false;
    const sent = (CL.bullets || []).map(cpyLine).filter(Boolean).map(b => (typeof fyHead === 'function' ? (fyHead(b) || { raw: '' }).raw : ''));
    const heads = sent.length && sent.every(Boolean) ? sent : (fm.heads || Object.values(CPY_HOUSE_HEADS).slice(0, CPY_LINEN_N).map(w => `${w} -`));
    await cpyHsSave(fm.brand, fm.pt, heads);
    return true;
  } catch (e) { return false; }
}

/* ============================================================================================
 * THE WORDS OF EACH PRODUCT TYPE (4 Dec 2026, part B) — the content must fit the product type, for EVERY type we upload
 *   A type's OWN words, learned (no fixed list): our listings of that type (title, bullets, description, highlights — any brand; a listing
 *   with another product's text left out), the uploaded template (its labels and allowed values), the Reference ASIN, our PPC + scout words
 *   and the competitors' text. ANOTHER TYPE'S WORD: in ≥ 30 % of that type's listings and in none of this type's (nor its template, the
 *   reference, our words) — an ERROR in Check rows; a WARNING when either type has fewer than 5 listings of ours (too little to be sure).
 *   Types of one group (table linens; bedding; bags; clothes) never judge each other's words (a tablecloth may name its napkins).
 *   Our own writing's words (craft, material, gift, decor styles …) are written neutrally for any type and never judged.
 *   STARTER LIST — always an error: table words (table, drape, place setting, seats, plates, dining, over the edges) on a type that is not a
 *   table linen; zipper / insert on a table linen; handle / shoulder / strap on a pillow cover. A shape word on a type that uses no shape.
 *   The team can ALLOW a word per brand + type (history/cpywords, shared) — it is then never flagged.
 *   Every name starts with cpyVoc / CPY_VOC.
 * ============================================================================================ */
const CPY_VOC_DOC = 'cpywords';
const CPY_VOC = { allow: {}, read: false, stats: null, gen: null, memo: new Map(), in: '' };
const CPY_VOC_SHARE = 0.3, CPY_VOC_MIN = 5;
// (5 Dec 2026) common English and marketing words — never "another type's word", whatever our listings of a type say (keys: cpyVKey forms)
const CPY_VOC_GENERAL = new Set(('use used uses using own make makes made making keep keeps kept great perfect perfectly easy easily every everyday new look looks add adds added home gift gifts '
  + 'set sets style styles styled design designs quality soft beautiful beautifully choose chosen works work working different difference without overpowering overpower frames frame framed '
  + 'tailored arrangement arrange together their they them there these those side sides graceful gracefully around balanced balance where once across beside dishes plates becomes become '
  + 'newlyweds pair pairs hangs hang hanging also just only even still well much many more most less other others another always never often ever really truly simply simple '
  + 'item items piece pieces product products thing things time times year years day days way ways place places part parts kind kinds type types color colors colour colours shade '
  + 'size sizes fit fits fitting room rooms space spaces area people person family friends guests anyone everyone someone each both either whether while within through throughout '
  + 'before after during above below under over between among against along about into onto upon near next last first second third best better good nice fine pretty lovely '
  + 'classic modern traditional elegant stylish unique special favorite favourite charm charming touch touches feel feels feeling bring brings bringing give gives giving take takes '
  + 'taking come comes coming go goes going show shows showing see seen find found need needs want wants love loves loved enjoy enjoy enjoys like likes help helps helping '
  + 'create creates creating offer offers offering provide provides providing include includes including included ensure ensures allow allows allowing perfect ideal versatile '
  + 'durable sturdy strong lightweight light heavy thick thin large small big little long short wide high low full half whole complete right left top bottom front back inside outside '
  + 'indoor outdoor daily weekly morning evening night weekend weekends holiday holidays occasion occasions party parties celebration celebrations decor decorative decoration '
  + 'decorations accent accents finish finished finishing detail details detailed beauty natural naturally fresh clean cleaning care caring wash washing washable machine hand handmade '
  + 'crafted craft craftsmanship artisan artisans print printed printing pattern patterns floral cotton fabric material materials texture textures colorful vibrant bright rich warm cool '
  + 'cozy comfortable comfort practical functional useful handy smooth gentle sure quick quickly simply affordable value worth premium luxury luxurious ready instantly instant').split(/\s+/).map(w => cpyStem(w).replace(/e$/, '')));
const CPY_VOC_STOP = new Set(('a an and or the for with of to in on by at from as is are be this that these those it its your you our we us all any more most very can will into onto than then so such each every '
  + 'other also just only not no nor but if when while about over under up out off per inch inches cm set pack pcs piece pieces one two three four five six seven eight ten size sizes '
  + 'color colors colour colours made make makes use used using look looks has have had was were been get gets give gives keep keeps').split(/\s+/));
// common shop words any product may use — never "another type's" (a learned list would otherwise flag them for a type with few listings)
const CPY_VOC_COMMON = ('perfect beautiful beautifully great lovely elegant stylish durable sturdy quality premium unique design designs designed pattern patterns print printed prints soft fabric '
  + 'material natural cotton linen gift gifts home house room rooms decor decorative add adds bring brings ideal easy easily wash washable care classic modern traditional vintage boho farmhouse rustic '
  + 'colorful vibrant bright pretty charming handmade handcrafted crafted artisan artisans india indian block hand style styles everyday daily family friends kids women men summer winter spring '
  + 'fall autumn season seasons holiday holidays christmas thanksgiving easter party parties wedding birthday celebration celebrations occasion occasions special lightweight light heavy thick '
  + 'thin long short wide large small medium big quick fast years year new favorite favourite collection range best real true fresh warm cool comfortable comfort feel feels touch texture '
  + 'generous smooth deep simple practical neat neatly roomy spacious strong sturdy adjustable guests guest hosts host lover lovers finish finished detail details').split(/\s+/);
const CPY_VOC_SHAPES = ['square', 'rectangle', 'rectangular', 'oblong', 'round', 'circle', 'circular', 'oval'];
const cpyVKey = w => cpyStem(w).replace(/e$/, '');
const cpyVocPhrase = w => cpyWordList(w).map(cpyVKey).join(' ');
const CPY_VOC_START = [
  { on: pt => !cpyIsLinen(pt), of: 'a table linen', words: ['table', 'drape', 'place setting', 'seats', 'seating', 'seater', 'plates', 'dining', 'over the edges'] },
  { on: pt => cpyIsLinen(pt), of: 'a pillow cover', words: ['zipper', 'zip', 'insert'] },
  { on: pt => /PILLOW|CUSHION|SHAM/.test(pt), of: 'a bag', words: ['handle', 'shoulder', 'strap'] },
  // (5 Dec 2026) a table linen, a bag, a dress is never a pillow cover — whatever our listings or the competitors say (a cross-sell
  // companion after "pairs with our …" is not one: cpyVocHits)
  { on: pt => /^(?:table|bag|wear)$/.test(cpyVocGroup(pt)), of: 'a pillow cover', words: ['pillow', 'pillowcase', 'pillow cover', 'cushion cover', 'pillow sham', 'pillow insert'] },
];
const cpyVocName = pt => (typeof cnProductOf === 'function' ? cnProductOf(pt) : cpyCap(String(pt || '').toLowerCase().replace(/_/g, ' '))).toLowerCase();
const cpyVocGroup = pt => (typeof fyGroupOf === 'function' ? fyGroupOf(pt) : '');
/* (5 Dec 2026) CROSS-SELL — a sentence naming other products as companions after "pairs with / matching / coordinating / our collection …"
 * (family-format.js FY_XSELL). Never counted as what a listing of the type is or is for (its own words, its uses). Our tote bags never
 * cross-sell: such a sentence is left out of every text written for one (the family's, the AI's) and is an error in Check rows. */
const CPY_NO_XSELL = /TOTE/;
const cpyNoXsellPt = pt => CPY_NO_XSELL.test(String(pt || '').toUpperCase());
/** A cross-sell sentence: FY_XSELL, then a product word after it — another type's (any: also the type's own, "our matching tote bags"). */
function cpyXsellIn(sen, pt, any) {
  if (typeof FY_XSELL === 'undefined' || typeof FY_WRONG === 'undefined') return false;
  const t = String(sen || ''), m = t.match(FY_XSELL);
  if (!m) return false;
  const g = cpyVocGroup(pt), rest = t.slice(m.index);
  return FY_WRONG.some(e => (any || !g || fyOtherOf(e, g)) && e.re.test(rest));
}
// a text without its cross-sell sentences (what our listings, the reference and the competitors teach about a type)
const cpyNoXsell = (text, pt) => String(text || '').split(/(?<=[.!?;])\s+|\n+/).filter(s => !cpyXsellIn(s, pt)).join('\n');
/** A tote bag's text without its cross-sell sentences (a bullet keeps its heading; '' when nothing else is left); any other type: as it is. */
function cpyXsellDrop(text, pt) {
  const s = String(text || '');
  if (!cpyNoXsellPt(pt) || typeof fySentences !== 'function') return s;
  const h = typeof fyHead === 'function' ? fyHead(s) : null, parts = fySentences(h ? h.body : s), keep = parts.filter(x => !cpyXsellIn(x, pt, true));
  if (keep.length === parts.length) return s;
  const nb = keep.join('').replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  return h && nb ? `${h.raw} ${nb}` : nb;
}
// the cross-sell sentences of a tote bag's text (Check rows, the AI's options)
const cpyXsellOf = (text, pt) => (cpyNoXsellPt(pt) && typeof fySentences === 'function' ? fySentences(String(text || '')).filter(x => cpyXsellIn(x, pt, true)).map(x => x.trim()) : []);
/** A text's words and neighbour pairs: Map(key → the word as written) — small words, numbers and 2-letter words left out. */
function cpyVocKeysOf(text) {
  const out = new Map();
  String(text || '').split(/[.!?;:|,\n•]+|\s[-–—]\s/).forEach(sen => {
    const ws = cpyWordList(sen).filter(w => !/\d/.test(w));
    ws.forEach((w, i) => {
      const lw = w.toLowerCase(), ok1 = lw.length > 2 && !CPY_VOC_STOP.has(lw);
      if (ok1 && !out.has(cpyVKey(w))) out.set(cpyVKey(w), lw);
      const nx = ws[i + 1];
      if (ok1 && nx && nx.length > 2 && !CPY_VOC_STOP.has(nx.toLowerCase())) { const k = cpyVKey(w) + ' ' + cpyVKey(nx); if (!out.has(k)) out.set(k, `${lw} ${nx.toLowerCase()}`); }
    });
  });
  return out;
}
/** Our listings' words per product type (both accounts, any brand): Map(pt → { n, df: Map(key → listings), word: Map(key → as written) }). */
function cpyVocStats() {
  const v = typeof lmVersion === 'function' ? lmVersion() : 0;
  if (CPY_VOC.stats && CPY_VOC.stats.v === v) return CPY_VOC.stats;
  const by = new Map(), names = new Set(['ridhi', 'cpc', 'cotton', 'print', 'club', 'whimsical', 'corner'].map(cpyVKey));
  try {
    if (typeof LM !== 'undefined' && LM.list && typeof lmGet === 'function') ['SP', 'CPC'].forEach(acct => {
      const list = LM.list[acct];
      if (!list || !list.forEach || (typeof lmOk === 'function' && !lmOk(acct))) return;
      list.forEach((raw, sku) => {
        const m = lmGet(sku, acct);
        if (!m || m.lvl === 'parent') return;
        const pt = String(m.pt || '').toUpperCase(), bl = (Array.isArray(m.bl) ? m.bl : []).filter(Boolean);
        if (!pt || (!bl.length && !m.t)) return;
        if (typeof fyWrongOf === 'function' && fyWrongOf({ title: m.t, bullets: bl, desc: m.d, kw: m.kw }, pt).length) return;
        const va = m.va || {};
        [cpyVal(va.color), cpyVal(va.pattern), cpyVal(va.pattern_name), cpyVal(va.brand)].forEach(x => cpyWordList(x).forEach(w => names.add(cpyVKey(w))));
        const e = by.get(pt) || { n: 0, df: new Map(), word: new Map(), hls: [] };
        e.n++;
        const hl = typeof fyHlOf === 'function' ? fyHlOf(m) : '';
        if (hl && e.hls.length < 60) e.hls.push(hl);
        e.uses = e.uses || new Map();
        // (5 Dec 2026) a cross-sell sentence ("pairs with our pillow covers") is not what this type is or is for
        const txt = cpyNoXsell([m.t].concat(bl, [m.d, hl]).join('\n'), pt);
        new Set(cpyUsesOf(txt)).forEach(u => e.uses.set(u, (e.uses.get(u) || 0) + 1));
        cpyVocKeysOf(txt).forEach((w, k) => { e.df.set(k, (e.df.get(k) || 0) + 1); if (!e.word.has(k)) e.word.set(k, w); });
        by.set(pt, e);
      });
    });
  } catch (e) { /* nothing learned */ }
  CPY_VOC.stats = { v, by, names };
  return CPY_VOC.stats;
}
/** The words our own writing uses for any type (neutral) — never judged as another type's. */
function cpyVocGeneric() {
  if (CPY_VOC.gen) return CPY_VOC.gen;
  const g = new Set();
  const add = t => cpyVocKeysOf(t).forEach((w, k) => { if (!k.includes(' ')) g.add(k); });
  try {
    const f = cpyFacts({ pt: 'ANY_ITEM', product: 'Item', colour: 'Indigo', size: '10x10', material: '100% Cotton', design: 'Marigold', print: 'Hand Block Print', method: 'block', care: 'Machine wash cold', pack: '2', brand: 'Ridhi', textile: true,
      extra: { handle: 'cotton', closure: 'button', pockets: '2', lining: 'cotton', capacity: '10 lb', drop: '10 inches' } });
    const K = Object.assign(cpyKinds({ ppc: [], scout: [] }), { compStyles: [], uses: ['qqa', 'qqb', 'qqc', 'qqd', 'qqe', 'qqf', 'qqg'], reuse: true, carry: true });
    CPY_ORDER.forEach(p => add(cpyPieces(p, f, K, new Set()).filter(Boolean).join('. ')));
    // (5 Dec 2026, print method) every method's own sentences, a table linen's and any other product's
    if (typeof PM_LIST !== 'undefined') PM_LIST.forEach(x => [true, false].forEach(table => { const g2 = Object.assign({}, f, { pm: pmGet(x.k, 'Hand embroidered'), table, drape: table }); add([pmMakeLine(g2, 'item'), pmLookLine(g2, table)].concat(pmMoreLines(g2)).join(' ')); }));
    add(cpyDesc(f, { ppc: [], scout: [] }, {}));
    add(CPY_CARE_ANY_ITEM.concat(CPY_TOPIC.map(x => x[1])).join('. '));
    add(cpyDesc(f, { ppc: [], scout: [] }, { tw: { uses: ['qqa', 'qqb'], reuse: true } }));
  } catch (e) { /* the lists below */ }
  add(CPY_STYLE.concat(CPY_STYLE_DEF, CPY_KW_OCC_ANY, Object.values(CPY_HOUSE_HEADS), ['decorative', 'reusable', 'washable', 'everyday', 'holiday', 'birthday', 'weekend', 'wedding', 'housewarming', 'party', 'parties', 'gift', 'gifts', 'home', 'decor']).join('. '));
  ['indigo', 'marigold', 'item', 'ridhi', 'qqa', 'qqb', 'qqc', 'qqd', 'qqe', 'qqf', 'qqg'].forEach(w => g.delete(cpyVKey(w)));
  CPY_VOC_COMMON.forEach(w => g.add(cpyVKey(w)));
  CPY_VOC.gen = g;
  return g;
}
const cpyVocAllowOf = (brand, pt) => new Set((CPY_VOC.allow[cpyHsKey(brand, pt)] || []).map(cpyVocPhrase));
/** The words of a type: { pt, n (our listings of it), own: Set, never: Map(key → { w, of, sev, share, starter }), allow: [words] }.
 *  o: { brand, W (PPC / scout words), comps (competitors), shapeOk }. */
function cpyVocFor(pt, o) {
  o = o || {};
  const cl = typeof CL !== 'undefined' && CL ? CL : {};
  pt = String(pt || cl.pt || '').toUpperCase();
  const brand = cpyLine(o.brand) || cpyHsBrand();
  if (!CPY_VOC.read) cpyVocLoad();
  const S = cpyVocStats(), me = S.by.get(pt) || { n: 0, df: new Map(), word: new Map() };
  const ref = cpyRefOn() ? cl.ref : null;
  const tpl = typeof FF !== 'undefined' && FF && FF.tpl ? FF.tpl[pt] : null;
  const words = (o.W ? (o.W.ppc || []).concat(o.W.scout || []).map(x => `${x.w} ${x.term || ''}`) : []).join('. ');
  const allowL = CPY_VOC.allow[cpyHsKey(brand, pt)] || [];
  const shapeOk = o.shapeOk != null ? o.shapeOk : cpyFmtFor({ brand, pt }).shapeOk;
  const k = [pt, brand, S.v, JSON.stringify(allowL), ref ? ref.asin + ref.sku : '', tpl ? (tpl.meta && tpl.meta.at) || tpl.cols.length : 0, words.length, (o.comps || []).length, shapeOk].join('|');
  if (CPY_VOC.memo.has(k)) return CPY_VOC.memo.get(k);
  const own = new Set(me.df.keys());
  const addOwn = t => cpyVocKeysOf(t).forEach((w, key) => own.add(key));
  if (tpl) (tpl.cols || []).forEach(c => { addOwn(c.label || ''); const v = c.valid; addOwn(Array.isArray(v) ? v.join('. ') : v && typeof v === 'object' ? Object.values(v).flat().join('. ') : ''); });
  if (ref && ref.m) addOwn(cpyNoXsell([ref.m.t].concat(ref.m.bl, [ref.m.d, ref.m.hl]).join('\n'), pt));
  addOwn(words);
  // its product's own synonyms and phrases ("Table Cover" for a tablecloth, "Cushion Cover" for a pillow)
  const prodName = cpyVocName(pt);
  CPY_HL_PROD.concat(CPY_SYN.map(([re, fn]) => [re, (() => { try { return fn(cpyFacts({ pt })).filter(Boolean); } catch (e) { return []; } })()])).forEach(([re, l]) => { if (re.test(prodName) || re.test(pt.replace(/_/g, ' '))) addOwn(l.join('. ')); });
  if (typeof cnUseOf === 'function') addOwn(cnUseOf(prodName).words.join('. ') + '. ' + cnUseOf(prodName).says);
  addOwn(prodName);
  // (9 Dec 2026, 2nd) the competitors' words are this type's words too — their brand names out (create-new.js cnScrub)
  const noBrand = t => { if (typeof cnScrub !== 'function' || typeof cnBrandList !== 'function') return t; try { return cnScrub(t, cnBrandList(o.comps), { ipg: false }).text; } catch (e) { return t; } };
  (o.comps || []).forEach(cp => addOwn(noBrand(cpyNoXsell([cp.title].concat(cp.bullets || [], [cp.desc || '']).join('\n'), pt))));
  const gen = cpyVocGeneric(), allow = cpyVocAllowOf(brand, pt), never = new Map(), group = cpyVocGroup(pt);
  // (5 Dec 2026) NO FALSE ERRORS: a learned word is a distinctive product word of the other type — never common English or marketing
  // (CPY_VOC_GENERAL), 4+ letters, in 30 %+ of that type's listings AND under 10 % of all our OTHER types' listings, never this type's own —
  // and always a WARNING (with "Allow"); only the built-in starter list below is an error
  let totN = 0;
  const totDf = new Map();
  S.by.forEach(e => { totN += e.n; e.df.forEach((c, k) => totDf.set(k, (totDf.get(k) || 0) + c)); });
  S.by.forEach((e, u) => {
    if (u === pt || e.n < 2 || (group && cpyVocGroup(u) === group)) return;
    const restN = totN - e.n - me.n;
    e.df.forEach((cnt, key) => {
      const share = cnt / e.n;
      if (share < CPY_VOC_SHARE || own.has(key) || gen.has(key) || allow.has(key) || key.split(' ').some(x => S.names.has(x))) return;
      if (key.includes(' ') && key.split(' ').every(x => own.has(x) || gen.has(x))) return;
      if (key.split(' ').some(x => CPY_VOC_GENERAL.has(x)) || key.replace(/\s/g, '').length < 4 || !/^[a-z ]+$/.test(key)) return;
      if (restN > 0 && ((totDf.get(key) || 0) - cnt - (me.df.get(key) || 0)) / restN >= 0.1) return;
      const sev = 'warn', was = never.get(key);
      if (!was || (was.sev === 'warn' && sev === 'err') || (was.sev === sev && share > was.share)) never.set(key, { w: e.word.get(key) || key, of: `a ${cpyVocName(u)}`, sev, share, n: e.n });
    });
  });
  CPY_VOC_START.filter(r => r.on(pt)).forEach(r => r.words.forEach(w => { const key = cpyVocPhrase(w); if (!allow.has(key)) never.set(key, { w, of: r.of, sev: 'err', share: 1, starter: true }); }));
  if (!shapeOk) CPY_VOC_SHAPES.forEach(w => { const key = cpyVocPhrase(w); if (!allow.has(key)) never.set(key, { w, of: 'a shape', sev: 'err', share: 1, shape: true }); });
  const res = { pt, brand, n: me.n, own, never, allow: allowL, name: cpyVocName(pt) };
  CPY_VOC.memo.set(k, res);
  if (CPY_VOC.memo.size > 40) CPY_VOC.memo.delete(CPY_VOC.memo.keys().next().value);
  return res;
}
/** Another type's words in a text: [{ w (as written), of, sev, starter, shape }] — a companion after a cross-sell phrase ("pairs with our
 *  matching …") and "year round" / "all round" are not one. */
function cpyVocHits(text, V) {
  if (!V || !V.never.size || !text) return [];
  const out = [], seen = new Set();
  String(text).split(/(?<=[.!?;])\s+|\n+/).forEach(sen => {
    const ws = cpyWordList(sen), keys = ws.map(cpyVKey);
    for (let i = 0; i < ws.length; i++) {
      for (const n of [3, 2, 1]) {
        if (i + n > ws.length) continue;
        const key = keys.slice(i, i + n).join(' '), hit = V.never.get(key);
        if (!hit) continue;
        const said = ws.slice(i, i + n).join(' ');
        if (hit.shape && /^(?:year|all)$/i.test(ws[i - 1] || '')) break;
        if (typeof FY_XSELL !== 'undefined' && FY_XSELL.test(ws.slice(0, i).join(' '))) break;
        if (!seen.has(key)) { seen.add(key); out.push(Object.assign({}, hit, { said: said.toLowerCase() })); }
        i += n - 1;
        break;
      }
    }
  });
  return out;
}
/** Check rows: one row's text against its type's words → [{ col, sev: err | warn, msg }]. */
function cpyVocProblems(c, pt, o) {
  if (!c) return [];
  const V = cpyVocFor(pt, o), out = [], what = `our ${V.name}s`;
  // (5 Dec 2026) each problem says its field, its bullet and its words (Check rows: "Allow" a learned word, "Take it out" — the sentence)
  const say = (col, where, t, f, i) => {
    const hits = cpyVocHits(t, V);
    ['err', 'warn'].forEach(sev => {
      const hs = hits.filter(h => h.sev === sev);
      if (!hs.length) return;
      const list = hs.slice(0, 4).map(h => `"${h.said}" (${h.shape ? 'a shape word' : h.of + "'s word"})`).join(', ') + (hs.length > 4 ? ` +${hs.length - 4} more` : '');
      out.push({ col, sev, f, i, words: hs.map(h => h.said), sentences: cpyVocSentences(t, V, hs), msg: sev === 'err' ? `${where} has another product type's words: ${list} — ${what} never use them` : `${where} may have another product type's words: ${list} — learned from our listings; check it, take it out or allow the word` });
    });
  };
  (Array.isArray(c.bullets) ? c.bullets : []).forEach((b, i) => say('Bullets', `Bullet ${i + 1}`, b, 'bullets', i));
  say('Description', 'The description', c.desc, 'desc', -1);
  say('Item Highlights', 'Item Highlights', c.hl, 'hl', -1);
  return out;
}
// the sentences of a text that hold these words (the one-click "Take it out")
function cpyVocSentences(t, V, hs) {
  const keys = new Set(hs.map(h => cpyVocPhrase(h.said)));
  return (typeof fySentences === 'function' ? fySentences(String(t || '')) : [String(t || '')]).map(s => s.trim()).filter(s => cpyVocHits(s, V).some(h => keys.has(cpyVocPhrase(h.said))));
}
/** The type's facts we may state (only when known from the attributes): handles, their drop, closure, pockets, lining, capacity. */
const CPY_TYPE_ATTR = [['handle', /^(?:handle_type|strap_type|handle_material|strap_material)$/], ['drop', /^(?:handle_drop|strap_drop|shoulder_strap_drop|handle_height)/], ['closure', /^(?:closure_type|closure)$/],
  ['pockets', /^(?:number_of_pockets|pocket_count|pocket_description)$/], ['lining', /^(?:lining_description|lining_material)$/], ['capacity', /^(?:capacity|volume_capacity_name|maximum_weight_recommendation)$/]];
function cpyTypeFacts(attrs) {
  const out = {};
  Object.keys(attrs || {}).forEach(k => { const hit = CPY_TYPE_ATTR.find(([, re]) => re.test(k)); const v = cpyVal(attrs[k]); if (hit && v && !out[hit[0]]) out[hit[0]] = v; });
  return out;
}
function cpyTypePieces(f) {
  const x = (f && f.extra) || {};
  return [x.handle && `${cpyCap(x.handle)} handles make it easy to carry.`, x.drop && `The handle drop is ${x.drop}.`, x.closure && `It closes with a ${x.closure.toLowerCase()} closure.`,
    x.pockets && `${x.pockets} pocket${String(x.pockets) === '1' ? '' : 's'} keep${String(x.pockets) === '1' ? 's' : ''} small things in easy reach.`, x.lining && `Lined with ${x.lining.toLowerCase()}.`, x.capacity && `It holds ${x.capacity}.`].filter(Boolean);
}
/* ----- (4 Dec 2026, writing) A TYPE'S OWN USES AND THEMES — so a tote bag talks about groceries, the beach, the market, books, the gym,
 * travel, work and errands, and "reusable instead of plastic", without one copied sentence. Learned from what follows "for" in our
 * listings of the type, the Reference ASIN and the competitors ("for groceries, the beach and errands"), and our PPC / scout words; a use
 * with another type's word (cpyVocHits) or a number never counts. ----- */
const CPY_USE_RE = /\b(?:perfect for|great for|ideal for|made for|use it for|for)\s+([^.;:!?()\n]+)/gi;
// not a use: time words, people ("for women" is who, not where / what), filler
const CPY_USE_JUNK = /^(?:day|days|time|times|life|years?|long|you|yourself|everyone|everything|all|more|less|one|her|him|them|men|women|kids|girls|boys|ladies|mom|moms|sale|less|ages|any occasion|every occasion|occasions?)$/i;
const CPY_USE_LEAD =/^(?:your|a|an|all|any|every|daily|everyday|both|use|carrying|taking|trips to|days at)\s+/i;
/** "… for groceries, the beach and errands" → ['groceries', 'the beach', 'errands'] (1–3 words each, lower case). */
function cpyUsesOf(text) {
  const out = [];
  String(text || '').replace(CPY_USE_RE, (m, tail) => {
    // (5 Dec 2026) what follows "like / such as / including" is what it holds ("quick access items like phone or keys"), not a use
    tail.split(/\s+(?:with|so|while|that|which|because|when|without|like|such as|including)\s+|\s[-–—]\s/i)[0].split(/,|\band\b|\bor\b|&|\//i).forEach(p => {
      // (5 Dec 2026) "DIY" stays as written; a leading "for" ("…, for the market") goes
      const capsLine = p === p.toUpperCase() && /[A-Z]{3}/.test(p);
      let x = cpyLine(p).split(' ').map(w => (!capsLine && /^[A-Z]{2,4}$/.test(w) ? w : w.toLowerCase())).join(' ').replace(/^for\s+/i, '').replace(CPY_USE_LEAD, '').replace(CPY_USE_LEAD, '');
      if (/\b(?:lovers?|fans?|enthusiasts?|people|anyone|everyone)$/i.test(x)) return;
      const ws = x.split(' ').filter(Boolean);
      if (!x || ws.length > 3 || /\d/.test(x) || ws.every(w => CPY_VOC_STOP.has(w.toLowerCase()) || CPY_SMALL.has(w.toLowerCase())) || CPY_USE_JUNK.test(x) || /\b(?:items?|access|essentials|things|stuff|belongings|safety|protection|security)\b/i.test(x)) return;
      out.push(x);
    });
    return m;
  });
  return out;
}
/** A type's uses and themes: { uses: ['groceries', 'the beach', …] most used first, reuse (reusable / plastic is ours to say), carry }.
 *  o: { W, comps, V (cpyVocFor), f } */
function cpyTypeWords(pt, o) {
  o = o || {};
  pt = String(pt || '').toUpperCase();
  const S = cpyVocStats(), e = S.by.get(pt), n = new Map(), cl = typeof CL !== 'undefined' && CL ? CL : {};
  const add = (u, w) => { const k = cpyVocPhrase(u); if (!k) return; const x = n.get(k) || { u, c: 0 }; x.c += w; n.set(k, x); };
  if (e && e.uses) e.uses.forEach((c, u) => add(u, c));
  const ref = cpyRefOn() ? cl.ref : null;
  if (ref && ref.m) cpyUsesOf(cpyNoXsell([ref.m.t].concat(ref.m.bl, [ref.m.d, ref.m.hl]).join('\n'), pt)).forEach(u => add(u, 2));
  (o.comps || []).forEach(cp => cpyUsesOf(cpyNoXsell([cp.title].concat(cp.bullets || [], [cp.desc || '']).join('\n'), pt)).forEach(u => add(u, 1)));
  // PPC / scout words: a single word that is a use (not the product, a colour, a material or a common word)
  const prod = new Set(cpyWordList(cpyVocName(pt)).map(cpyVKey).concat(cpyWordList((o.f && o.f.colour) || '').map(cpyVKey)));
  const common = new Set(CPY_VOC_COMMON.map(cpyVKey));
  (o.W ? (o.W.ppc || []).concat(o.W.scout || []) : []).forEach(x => { const w = cpyLine(x.w).toLowerCase(); const k = cpyVKey(w); if (w.length > 2 && !/\d/.test(w) && !prod.has(k) && !common.has(k) && !CPY_VOC_STOP.has(w) && !CPY_KW_CLAIM.test(w)) add(w, 1); });
  const V = o.V || cpyVocFor(pt);
  // one use per idea: "weekend errands" and "errands" share a word — the more used one stays
  const keys = u => cpyWordList(u).map(cpyVKey).filter(k => !CPY_VOC_STOP.has(k) && !CPY_SMALL.has(k) && k !== 'th');
  const uses = [], occ = [];
  // (5 Dec 2026) a use that names another product ("pillow covers") is never this type's, whatever our listings say (fyWrongIn)
  const other = u => typeof fyWrongIn === 'function' && !!fyWrongIn(`for ${u}.`, cpyVocGroup(pt));
  // (5 Dec 2026) an OCCASION is not a use: a season (Easter, Halloween, Summer …) goes to the occasions only while it is in season, under
  // its calendar name; a year-round one (birthdays, weddings, parties …) as written — never in a use sentence
  const addOcc = x => { const k = cpyOccKind(x.u); if (!k) return false; const w = k.k === 'season' ? (k.state === 'in' ? k.name : '') : x.u; if (w && occ.length < 6 && !occ.some(y => y.toLowerCase() === w.toLowerCase())) occ.push(w); return true; };
  [...n.values()].filter(x => !cpyVocHits(x.u, V).length && !other(x.u) && !cpyWordList(x.u).some(w => prod.has(cpyVKey(w))))
    .sort((a, z) => z.c - a.c || a.u.length - z.u.length).forEach(x => { if (addOcc(x)) return; if (uses.length < 8 && !uses.some(y => keys(y).some(k => keys(x.u).includes(k)))) uses.push(x.u); });
  const own = k => V.own.has(cpyVKey(k));
  return { uses, occ, reuse: own('reusable') || own('plastic'), carry: own('carry') && cpyVocGroup(pt) === 'bag' };
}
/* (5 Dec 2026) USES vs OCCASIONS / SEASONS — every product type.
 * A USE is where / what the product is used for (beach, work, groceries, dining, the sofa …). An OCCASION is a day it is used or given on:
 * a SEASON (Listing Rules' calendar — Easter, Halloween, Christmas, Mother's Day …; the four plain seasons; other festivals) or a year-round
 * one (birthday, wedding, party, housewarming, holiday …). Learned uses keep them apart (cpyTypeWords → uses / occ). A use sentence
 * ("Use it for …", "ready for …", "perfect for …") names only uses; occasions go in the occasion / gift bullet, the description's occasion
 * line and Item Highlights — a season only while it is in season (lrSeasonState: active, or just past), year-round words any day.
 * AI and copied text (and a copied title): cpySeasonFix takes season words out of use sentences and out-of-season names out of every
 * sentence; Check rows says what is left (cpySeasonProblems). A season word that describes the product ("Christmas print") is never one. */
const CPY_SEASON = { today: null };                                      // the day the season rule judges (tests set one); null = today
const cpySeasonToday = () => CPY_SEASON.today || new Date();
const CPY_SEASON_PLAIN = [
  { id: 'sp_spring', name: 'Spring', words: 'Spring', when: { type: 'fixed', m: 5, d: 31 }, lead: 91, lag: 0 }, { id: 'sp_summer', name: 'Summer', words: 'Summer', when: { type: 'fixed', m: 8, d: 31 }, lead: 91, lag: 0 },
  { id: 'sp_fall', name: 'Fall', words: 'Fall, Autumn', when: { type: 'fixed', m: 10, d: 31 }, lead: 60, lag: 0 }, { id: 'sp_winter', name: 'Winter', words: 'Winter', when: { type: 'fixed', m: 2, d: 28 }, lead: 89, lag: 0 }];
// festivals the calendar has no dates for: seasons all the same (never written by our rules; in a copied / AI text left to the person)
const CPY_SEASON_MORE = { id: 'cpy_more', name: '', words: 'Hanukkah, Chanukah, Diwali, Deepavali, Eid, Ramadan, Passover, Kwanzaa, Lunar New Year, Chinese New Year, Mardi Gras, Holi, Rakhi, Raksha Bandhan, Navratri, Onam, Pongal, Lohri, Spring Break', unknown: true };
const CPY_OCC_YEAR = /\b(?:holidays?|birthdays?|weddings?|part(?:y|ies)|housewarmings?|anniversar(?:y|ies)|graduations?|showers?|receptions?|celebrations?|occasions?|gifts?|gifting|hostess|engagements?|retirements?|baptisms?|christenings?)\b/i;
function cpySeasonEvents() {
  const cal = (typeof LR !== 'undefined' && LR && Array.isArray(LR.events) ? LR.events : typeof LR_DEFAULT !== 'undefined' && LR_DEFAULT ? LR_DEFAULT.events : []) || [];
  return { cal, all: cal.concat(typeof SP_SEASONS !== 'undefined' && Array.isArray(SP_SEASONS) ? SP_SEASONS : CPY_SEASON_PLAIN, [CPY_SEASON_MORE]) };
}
/** The season names a text holds: [{ said, name, ev, state: in | out | unknown, s, e }] (the longest where two overlap: "Lunar New Year"). */
function cpySeasonHits(text, o) {
  const t = String(text || ''), E = cpySeasonEvents(), today = cpySeasonToday(), all = [];
  // (5 Dec 2026) an occasion that is part of WHAT this product is ("Christmas Tree Skirt", create-quality.js cqIntrinsic) is never a season word
  const intr = !(o && o.raw) && typeof cqIntrinsic === 'function' ? cqIntrinsic() : null;
  E.all.forEach(ev => String(ev.words || '').split(',').map(x => x.trim()).filter(Boolean).forEach(w => {
    const fall = /^fall$/i.test(w) && !(o && o.anyFall);                  // "a graceful fall at the corners" is not the season (a learned use "fall" is)
    const re = new RegExp(`(^|[^\\p{L}\\p{N}])(${w.split(/\s+/).map(cpyRx).join('[\\s-]+')})(?=['’]s|s\\b|$|[^\\p{L}\\p{N}])`, fall ? 'gu' : 'giu');
    let m;
    while ((m = re.exec(t))) {
      const s = m.index + m[1].length;
      if (fall && (!t.slice(0, s).trim() || /[.!?:;]\s*$/.test(t.slice(0, s)))) continue;
      let state = 'unknown';
      if (!ev.unknown && typeof lrSeasonState === 'function') { try { const st = lrSeasonState(ev, today, E.cal); state = st.active || st.keep ? 'in' : 'out'; } catch (e) { state = 'unknown'; } }
      all.push({ said: m[2], name: ev.name || cpyCap(m[2]), ev, state, s, e: s + m[2].length });
    }
  }));
  // a season word inside one of our names is not a season: a colour ("Natural Spring", "Winter White"), the design, the print words
  const names = [];
  cpySeasonNames().forEach(n => { const re = new RegExp(`(^|[^\\p{L}\\p{N}])(${n.split(/\s+/).map(cpyRx).join('\\s+')})(?=$|[^\\p{L}\\p{N}])`, 'giu'); let m; while ((m = re.exec(t))) names.push([m.index + m[1].length, m.index + m[1].length + m[2].length]); });
  return all.filter(h => !names.some(([s, e]) => h.s >= s && h.e <= e) && !(intr && intr.has(h.said.toLowerCase())))
    .sort((a, z) => (z.e - z.s) - (a.e - a.s)).filter((h, i, l) => !l.slice(0, i).some(x => h.s < x.e && x.s < h.e)).sort((a, z) => a.s - z.s);
}
// our names that may hold a season word: this listing's colours (step 2, the copied one), its design / print words, the family's colours
function cpySeasonNames() {
  const cl = typeof CL !== 'undefined' && CL ? CL : {}, wb = cl.wb || {}, out = [cl.colour, cl.srcColour, wb.design, wb.print];
  try { if (typeof ffS === 'function' && typeof ffColours === 'function') ffColours(ffS().colours).forEach(c => out.push(c.colour)); } catch (e) { /* the rest */ }
  try { if (cl.src && typeof fyKids === 'function') fyKids().forEach(m => out.push((m.va || {}).color, (m.va || {}).pattern)); } catch (e) { /* the rest */ }
  return [...new Set(out.map(x => cpyLine(x)).filter(Boolean))];
}
/** A learned phrase's kind: { k: 'season', name, state } | { k: 'occ' } (year-round) | null (a use). */
function cpyOccKind(u) {
  const h = cpySeasonHits(u, { anyFall: true })[0];
  if (h) return { k: 'season', name: h.name, state: h.state };
  return CPY_OCC_YEAR.test(String(u || '')) ? { k: 'occ' } : null;
}
// a use sentence: a use lead ("use it for", "ready for", "perfect for" …) and no gift / occasion words (that is the occasion line)
const CPY_USE_LEADS = /\b(?:use (?:it|them|this|one) (?:for|at|on|in)|useful for|ready for|handy for|perfect for|great for|ideal for|made for|good for|suitable for|works? (?:\w+ )?(?:for|at|on)|used (?:for|at|on)|take (?:it|them) (?:to|on)|carry (?:it|them) (?:to|on))\b/i;
const CPY_OCC_SENT = /\b(?:gifts?|gifting|gifted|presents?|occasions?|celebrat\w*|festive|festivit\w*)\b/i;
const cpyUseSentence = s => CPY_USE_LEADS.test(s) && !CPY_OCC_SENT.test(s);
// a season word that describes the product: the word after it is the print / design / the product itself ("Christmas print", "Halloween
// Tablecloth", "Summer dress") — never after "for" ("for Christmas dinners" is an occasion)
const CPY_SEASON_PROD = /^(?:prints?|printed|patterns?|patterned|designs?|motifs?|themed?|colou?rs?|collection|edition|tree|ornaments?|tablecloths?|table|runners?|napkins?|placemats?|pillows?|cushions?|covers?|bags?|totes?|aprons?|dress(?:es)?|quilts?|throws?|blankets?|stockings?|skirts?)$/i;
function cpySeasonProduct(s, h) {
  const nx = (String(s).slice(h.e).replace(/^['’]s\b/, '').match(/^\s+(\p{L}+)/u) || [])[1] || '', pv = (String(s).slice(0, h.s).match(/(\p{L}+)\s*$/u) || [])[1] || '';
  return !!nx && CPY_SEASON_PROD.test(nx) && !/^(?:for|this|perfect)$/i.test(pv);
}
const CPY_LIST_SEP = /^(?:\s*,\s*|\s+(?:and|or|&)\s+|\s*\/\s*|\s+[—–-]\s+(?:or\s+|and\s+)?)/i;
/** A sentence without the season words given: each one's list item goes (with its separator); a list left empty → '' (the sentence goes),
 *  or in a title the list and its "for" / "Gifts For" go. */
function cpyDropItems(sen, hits, title, kept) {
  let s = sen;
  [...hits].sort((a, z) => z.s - a.s).forEach(h => {
    // the item: from the separator / lead before the word to the separator / end after it
    const before = s.slice(0, h.s), after = s.slice(h.e);
    let lm = null;
    for (const m of before.matchAll(/\s*,\s*|\s+(?:and|or|&)\s+|\s*\/\s*|\s+[—–-]\s+(?:or\s+|and\s+)?|\b(?:for|like)\s+|:\s*/gi)) lm = m;   // the nearest one
    const rm = after.match(/^([^,/—–.!?;:]*?)(?=\s*,|\s+(?:and|or|&)\s+|\s*\/|\s+[—–-]\s|[.!?;:]|$)/i);
    if (!rm) return;
    const left = lm ? lm[0] : '', iS = lm ? lm.index + left.length : 0, iE = h.e + rm[1].length;
    // the item holds a name that stays ("Thanksgiving Christmas Gift"): only the word goes
    if ((kept || []).some(k => k.s >= iS && k.e <= iE)) { s = s.slice(0, h.s) + s.slice(h.e).replace(/^\s+/, ''); return; }
    const rest = s.slice(iE), lead = !CPY_LIST_SEP.test(left) && left !== '';
    const sepR = rest.match(CPY_LIST_SEP);
    if (!lead && left) s = s.slice(0, iS - left.length) + rest;                            // ", Easter" / " and Easter" out
    else if (sepR) s = s.slice(0, iS) + rest.slice(sepR[0].length);                       // "for Easter, …" → "for …"
    else if (title && !left) s = s.slice(0, h.s) + s.slice(h.e).replace(/^\s+/, '');      // a title: never more than the word without a list
    else if (title) { const g = s.slice(0, iS - left.length).match(/(\s*[-–,|]?\s*(?:gifts?\s+)?)$/i); s = s.slice(0, iS - left.length - (g ? g[1].length : 0)) + rest; }
    else s = '';
  });
  s = s.replace(/^\s*[,—–-]?\s*(?:(?:and|or)\s+)?/i, '');
  return cpyCap(s).replace(/\s+([,.;:!?])/g, '$1').replace(/\b(for|and|or)\s*([,.;:!?]|$)/gi, '$2').replace(/\s{2,}/g, ' ').replace(/[,\s—–-]+([.!?;])$/, '$1').trim();
}
/** A text (a bullet keeps its heading) without season words in use sentences and without out-of-season names → { text, removed: [{ word, why }] }.
 *  o: { title: true (the text IS a title: only out-of-season names, the list's "for" goes with them) } */
function cpySeasonFix(text, o) {
  o = o || {};
  const t0 = String(text == null ? '' : text), removed = [];
  if (!t0.trim()) return { text: t0, removed };
  const h = !o.title && typeof fyHead === 'function' ? fyHead(t0) : null, body = h ? h.body : t0;
  const sents = o.title ? [body] : (typeof fySentences === 'function' ? fySentences(body) : [body]);
  let changed = false;
  const out = sents.map(sen => {
    const hits = cpySeasonHits(sen).filter(x => !cpySeasonProduct(sen, x));
    if (!hits.length) return sen;
    const use = !o.title && cpyUseSentence(sen);
    // a title: only a season named as an occasion — after "for" ("Gifts For Spring, Easter"), or before gift / decor / party words
    const occ = x => /\bfor\s/i.test(sen.slice(0, x.s)) || /^\s+(?:gifts?|gifting|decor|decorations?|party|parties|celebrations?|dinners?|table)\b/i.test(sen.slice(x.e));
    const drop = hits.filter(x => (use || x.state === 'out') && (!o.title || occ(x)));
    if (!drop.length) return sen;
    drop.forEach(x => removed.push({ word: x.said, why: use ? 'a season in a use sentence' : `${x.name} is out of season` }));
    changed = true;
    const lead = (sen.match(/^\s*/) || [''])[0], sh = l => l.map(x => Object.assign({}, x, { s: x.s - lead.length, e: x.e - lead.length }));
    const s2 = cpyDropItems(sen.trim(), sh(drop), o.title, sh(hits.filter(x => !drop.includes(x))));
    return s2 ? lead + s2 : '';
  });
  if (!changed) return { text: t0, removed };
  const nb = out.join('').replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  return { text: h && nb ? `${h.raw} ${nb}` : nb, removed };
}
/** A field's text through cpySeasonFix (a list of bullets each on its own) → { value, fixed: ['"Easter" out — Easter is out of season'] }. */
function cpySeasonFixField(value, o) {
  const list = Array.isArray(value), fixed = [];
  const one = v => { const r = cpySeasonFix(v, o); r.removed.forEach(x => fixed.push(`"${x.word}" out — ${x.why}`)); return r.text; };
  return { value: list ? value.map(one) : one(value), fixed: [...new Set(fixed)] };
}
/** Check rows: what cpySeasonFix would take out of a row's text → [{ col, msg }] (title: out-of-season names only). */
function cpySeasonProblems(c) {
  const out = [];
  if (!c) return out;
  const say = (col, where, t, o) => cpySeasonFix(t, o).removed.forEach(x => out.push({ col, msg: `${where}: "${x.word}" — ${x.why === 'a season in a use sentence' ? 'a season in a use sentence (seasons go in the occasion / gift bullet, the description\'s occasion line or Item Highlights)' : x.why + ' (only in-season names; party, wedding, birthday, housewarming any day)'}` }));
  say('Title', 'The title', c.title, { title: true });
  (Array.isArray(c.bullets) ? c.bullets : []).forEach((b, i) => say('Bullets', `Bullet ${i + 1}`, b));
  say('Description', 'The description', c.desc);
  say('Item Highlights', 'Item Highlights', c.hl);
  return out;
}
// a heading about the type's own part (handles, closure, pockets, lining, capacity) with no fact known: a sentence that claims nothing
const CPY_TOPIC = [[/handle|strap|carry/i, 'Easy to pick up and take along, so it goes wherever the day takes you.'],
  [/closure|zip/i, 'The photos show how it closes, so you can see it suits the way you use it.'],
  [/pocket|lining|capacity/i, 'The photos show the inside, so you can picture how you will use it.']];
const cpyTopicNeutral = h => ((CPY_TOPIC.find(([re]) => re.test(String(h || ''))) || [])[1] || '');
/** Step 2 (a type that is not a table linen): small optional fields for the type's key facts its template has (handle type / drop,
 *  closure, pockets, lining, capacity …) — typed once for all rows ("Fill for all rows"), stated in the bullets only then. */
function cpyTypeFieldsHtml(fm) {
  if (!fm || fm.linen || typeof FF === 'undefined' || !FF.tpl || typeof ffS !== 'function') return '';
  const tpl = FF.tpl[fm.pt];
  if (!tpl) return '';
  const base = n => String(n || '').split(/[[#.]/)[0];
  const seen = new Set();
  const cols = (tpl.cols || []).filter(c => { const b = base(c.name), hit = CPY_TYPE_ATTR.some(([, re]) => re.test(b)); if (!hit || seen.has(b) || !/#1\.value$|^[a-z_]+$/.test(String(c.name).replace(/\[[^\]]*\]/g, ''))) return false; seen.add(b); return true; });
  if (!cols.length) return '';
  const fills = ffS().fills || {};
  const known = cpyTypeFacts(cpyAttrsNow());
  const noFact = (fm.heads || []).filter(h => h && CPY_TOPIC.some(([re]) => re.test(h)) && !cpyTypePieces({ extra: known }).some(x => (CPY_TOPIC.find(([re]) => re.test(h)) || [/$^/])[0].test(x)));
  const box = c => { const v = fills[c.name] || ''; const lab = cpyEsc(c.label || base(c.name).replace(/_/g, ' '));
    return `<label class="cw-f"><span>${lab} <small class="muted">optional</small></span>${c.valid ? `<select data-ff-fill="${cpyEsc(c.name)}"><option value="">— not known —</option>${c.valid.map(x => `<option${x === v ? ' selected' : ''}>${cpyEsc(x)}</option>`).join('')}</select>` : `<input data-ff-fill="${cpyEsc(c.name)}" value="${cpyEsc(v)}" placeholder="not known">`}</label>`; };
  return `<div class="cpy-type" data-cpy-type><div class="cw-sub">${cpyEsc(cpyHsCat(fm.pt))} facts the bullets may state <small class="muted">optional — empty = never claimed; the same value goes in every row of the file</small></div>`
    + (noFact.length ? `<div class="muted" style="font-size:12px" data-cpy-type-nofact>${noFact.map(h => `"${cpyEsc(h)}"`).join(', ')} — no fact typed yet: the bullet keeps its heading and says nothing specific about it.</div>` : '')
    + `<div class="cw-basics">${cols.map(box).join('')}</div></div>`;
}
/* ----- the team's allowed words (shared): history/cpywords { allow: { "Ridhi|TOTE_BAG": ["table"] } } ----- */
async function cpyVocLoad() {
  if (CPY_VOC.read || typeof getDoc !== 'function' || typeof doc !== 'function' || typeof db === 'undefined') return null;
  CPY_VOC.read = true;
  try {
    const d = await getDoc(doc(db, 'history', CPY_VOC_DOC));
    const v = d && d.exists && d.exists() ? d.data() : null;
    if (v && v.allow && typeof v.allow === 'object') { CPY_VOC.allow = v.allow; CPY_VOC.memo.clear(); cpyHsChanged(true); }
    return v;
  } catch (e) { return null; }
}
/** Allow (add) or stop allowing (remove) a word for a brand + type — for the whole team; the test site saves nothing shared. */
async function cpyVocAllow(brand, pt, word, remove) {
  const w = cpyLine(word).toLowerCase(), key = cpyHsKey(brand, pt);
  if (!w) return false;
  const allow = Object.assign({}, CPY_VOC.allow), list = (allow[key] || []).filter(x => x !== w);
  if (!remove) list.push(w);
  if (list.length) allow[key] = list; else delete allow[key];
  CPY_VOC.allow = allow;
  CPY_VOC.memo.clear();
  cpyHsChanged(false);
  if (typeof sqIsTest === 'function' && sqIsTest()) return false;
  if (typeof setDoc !== 'function' || typeof doc !== 'function' || typeof db === 'undefined') return false;
  const by = String((typeof ME !== 'undefined' && ME && ME.email) || '').toLowerCase();
  try { await setDoc(doc(db, 'history', CPY_VOC_DOC), { kind: 'cpywords', allow, by, at: Date.now() }); return true; } catch (e) { return false; }
}
/** Step 2: the type's words — what is never written for it, and what the team allows. */
function cpyVocHtml(fm) {
  if (!fm || !fm.pt) return '';
  const V = cpyVocFor(fm.pt, { brand: fm.brand, shapeOk: fm.shapeOk });
  const nev = [...V.never.values()].sort((a, z) => (a.sev === z.sev ? z.share - a.share : a.sev === 'err' ? -1 : 1));
  const err = nev.filter(x => x.sev === 'err' && !x.shape), warn = nev.filter(x => x.sev === 'warn');
  const chips = (l, max) => l.slice(0, max || 14).map(x => `<span class="cn-chip" title="${cpyEsc(x.of)}'s word">${cpyEsc(x.w)}</span>`).join(' ') + (l.length > (max || 14) ? ` <small class="muted">+${l.length - (max || 14)} more</small>` : '');
  // (5 Dec 2026) the learned words, each with its own Allow (a warning in Check rows, never an error)
  const learned = l => l.slice(0, 40).map(x => `<span class="cn-chip" title="${cpyEsc(x.of)}'s word — in ${Math.round((x.share || 0) * 100)} % of our ${cpyEsc(String(x.of).replace(/^an? /, ''))} listings">${cpyEsc(x.w)} <button type="button" class="ghost im-b" data-cpy="vocadd" data-cpy-w="${cpyEsc(x.w)}" aria-label="allow ${cpyEsc(x.w)}">Allow</button></span>`).join(' ') + (l.length > 40 ? ` <small class="muted">+${l.length - 40} more</small>` : '');
  const allowed = V.allow.map(w => `<span class="cn-chip">${cpyEsc(w)} <button type="button" class="ghost im-b" data-cpy="vocdel" data-cpy-w="${cpyEsc(w)}" aria-label="stop allowing ${cpyEsc(w)}">✕</button></span>`).join(' ');
  return `<details class="fy-cmpbox cpy-voc" data-cpy-voc><summary>Words of ${cpyEsc(fm.brand)} · ${cpyEsc(cpyHsCat(fm.pt))} <small class="muted">${V.n ? `learned from ${V.n} listing${V.n === 1 ? '' : 's'} of ours` : 'no listing of ours yet — only the starter list is sure'}${!fm.shapeOk ? ' · no shape words' : ''}</small></summary>`
    + (err.length ? `<div class="cw-sub">Never in a ${cpyEsc(V.name)} (an error in Check rows)</div><div class="cn-row" data-cpy-voc-err>${chips(err)}</div>` : '')
    + (warn.length ? `<div class="cw-sub">Learned: another type's words (a warning in Check rows) — a product word in 30 %+ of that type's listings of ours, under 10 % of our other types', never in ours of this type; common English words never count</div><div class="cn-row" data-cpy-voc-warn>${learned(warn)}</div>` : '')
    + `<div class="cw-sub">Allowed by the team for ${cpyEsc(fm.brand)} · ${cpyEsc(cpyHsCat(fm.pt))}</div><div class="cn-row" data-cpy-voc-allow>${allowed || '<span class="muted">none</span>'}</div>`
    + `<div class="cn-row"><input data-cpy-voc-in placeholder="a word to allow, e.g. table" style="max-width:200px"><button type="button" class="ghost im-b" data-cpy="vocadd">Allow this word</button></div>`
    + (typeof pmWordsHtml === 'function' ? pmWordsHtml(fm) : '') + '</details>';
}

/* ----- clicks and typing (the heading style card) ----- */
function cpyClick(el) {
  const act = el.dataset.cpy, hs = cpyHsFor(cpyHsBrand(), CL.pt);
  const done = (ok, what) => { CL.msg = `${what}${ok ? ' for the whole team' : ' (this page only — not saved on the test site)'} — Prepare the text again to use it.`; if (typeof clDraw === 'function') clDraw(); return ok; };
  if (act === 'hssave') return cpyHsSave(hs.brand, hs.pt, CPY_HS.edit || hs.heads).then(ok => done(ok, `Heading style · ${hs.label} saved`));
  if (act === 'hsback') return cpyHsSave(hs.brand, hs.pt, null).then(ok => done(ok, `Heading style · ${hs.label} is the learned one again`));
  // (4 Dec 2026, part B) the team's allowed words for the brand + type
  if (act === 'vocadd' || act === 'vocdel') {
    const w = act === 'vocadd' ? el.dataset.cpyW || CPY_VOC.in : el.dataset.cpyW;
    if (!cpyLine(w)) return null;
    return cpyVocAllow(hs.brand, hs.pt, w, act === 'vocdel').then(ok => { CPY_VOC.in = ''; done(ok, `"${cpyLine(w).toLowerCase()}" ${act === 'vocadd' ? 'is allowed' : 'is no longer allowed'} for ${hs.label}`); return ok; });
  }
  // (4 Dec 2026, format) the Reference ASIN
  if (act === 'refuse') return cpyRefUse(CPY_HS.refIn != null ? CPY_HS.refIn : ((CL.ref && CL.ref.input) || '')).then(R => { CL.msg = R && !R.err && R.m ? `Format from ${R.asin || R.sku} (our ${R.what}) — Prepare the text again to use it.` : CL.msg; if (typeof clDraftSoon === 'function') clDraftSoon(); if (typeof clDraw === 'function') clDraw(); return R; });
  // (13 Dec 2026) "Use RTC148-6090 as the model?" (text-model.js): that sibling becomes the Reference ASIN
  if (act === 'refpick') { CPY_HS.refIn = el.dataset.cpyV || ''; return cpyClick({ dataset: { cpy: 'refuse' } }); }
  if (act === 'refclear') { CL.ref = null; CPY_HS.refIn = null; cpyHsChanged(false); CL.msg = 'Reference ASIN cleared — the format is our listings\' again. Prepare the text again to use it.'; if (typeof clDraftSoon === 'function') clDraftSoon(); if (typeof clDraw === 'function') clDraw(); return true; }
  return null;
}
function cpyHsInput(el) {
  const hs = cpyHsFor(cpyHsBrand(), CL.pt);
  CPY_HS.edit = CPY_HS.edit || hs.heads.concat(['', '', '', '', '', '', '']).slice(0, Math.max(7, hs.heads.length));
  CPY_HS.edit[Number(el.dataset.cpyHsIn)] = el.value;
  return CPY_HS.edit;
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('click', e => { const el = e.target && e.target.closest ? e.target.closest('[data-cpy]') : null; if (el && !el.disabled) cpyClick(el); });
  document.addEventListener('input', e => { const t = e.target; if (t && t.dataset && t.dataset.cpyHsIn !== undefined) cpyHsInput(t); if (t && t.dataset && t.dataset.cpyRefIn !== undefined) CPY_HS.refIn = t.value; if (t && t.dataset && t.dataset.cpyVocIn !== undefined) CPY_VOC.in = t.value; });
  document.addEventListener('keydown', e => { const t = e.target; if (e.key === 'Enter' && t && t.dataset && t.dataset.cpyRefIn !== undefined) { CPY_HS.refIn = t.value; cpyClick({ dataset: { cpy: 'refuse' } }); } });
}
