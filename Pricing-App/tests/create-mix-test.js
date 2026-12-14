/* Create Listing — New listing, THE COMPETITOR MIX (9 Dec 2026): src/app/listing/create-new.js section 3b + create-wizard.js.
 *   1 Fetch 1, 3 and 5 ASINs (a 6th is refused); each ASIN says how it went
 *   2 failed fetch: one not found on amazon.com, one Amazon busy (the batch fails → one at a time → Retry reads only it), all failing
 *   3 brand names: theirs taken out of every field and marked; ours never; a plain product word is never a "brand"
 *   4 no sentence the same as / close to a competitor's: found (same, 6+ words in a row, mostly the same), ✨ rewritten (mix_rewrite),
 *     else our rules' sentence; after Generate / Mix no ticked bullet, highlight or description sentence is close
 *   5 the attributes' votes: most agree → taken (only into an empty box, marked), they differ → the person picks / leaves empty, never
 *     taken (model name = SKU, colour, size); step 3 columns from the votes
 *   6 the product type most of them use (the wizard: its saved template chosen; another one chosen → "Use TABLECLOTH")
 *   7 the cost before the click, the month's limit, "AI mix needs the backend update" (no error, our rules work)
 *   8 keywords from all their text (no brand names), the comparison side by side, the points and where ours came from, editing an option
 *   9 the backend (Pricing-API, in a sandbox): lcreateComp_ pictures + dimensions; mix_rewrite facts / answer; the status reply's prices
 * The backend is mocked; nothing is sent (every POST counted, must stay 0).
 *   node tests/create-mix-test.js */
const fs = require('fs'), path = require('path');
const { load } = require('./listing-rules-test.js');
const { setup: wizSetup } = require('./stock-import-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };
const H = 3600000;
const IST = ms => new Date(ms + 5.5 * H).toISOString().slice(0, 16).replace('T', ' ');
const strip = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();

// ---- five competitors of a cotton tablecloth (and a sixth, one not on amazon.com, one Amazon is busy for) ----
const SAME = 'Made from soft and breathable cotton that feels gentle to the touch.';
const pics = n => Object.fromEntries([['main_product_image_locator', [{ media_location: 'm' }]], ['other_product_image_locator_1', Array.from({ length: n - 1 }, () => ({ media_location: 'o' }))]]);
const COMP = {
  B0MIXAAAA1: { asin: 'B0MIXAAAA1', title: 'Bedsure Cotton Tablecloth Rectangle 60x90 Inch Farmhouse Table Cover for Dining Kitchen', brand: 'Bedsure', pt: 'TABLECLOTH', rank: { r: 900, c: 'Tablecloths' }, price: 24.99, imgN: 7,
    attributes: { bullet_point: [{ value: `SOFT COTTON: ${SAME}` }, { value: 'EASY CARE: Machine washable and wrinkle resistant for everyday use at home.' }, { value: 'FARMHOUSE STYLE: A Bedsure™ classic that dresses up your dining table for parties.' }],
      product_description: [{ value: 'Bedsure tablecloths bring farmhouse charm to every meal. Wrinkle resistant cotton for busy families.' }], title_differentiation: [{ value: 'Farmhouse Wrinkle Resistant Table Cover for Dining' }],
      material: [{ value: 'Cotton' }], style: [{ value: 'Farmhouse' }], pattern: [{ value: 'Floral' }], care_instructions: [{ value: 'Machine Wash' }], model_name: [{ value: 'BS-TC-01' }],
      manufacturer: [{ value: 'Bedsure Textiles Co' }], color: [{ value: 'Blue' }], size: [{ value: '60 x 90 Inch' }], item_shape: [{ value: 'Rectangle' }] } },
  B0MIXBBBB2: { asin: 'B0MIXBBBB2', title: 'Utopia Home Cotton Tablecloth Wrinkle Resistant Farmhouse Table Cover', brand: 'Utopia Home', pt: 'TABLECLOTH', imgN: 6, price: 19.99,
    attributes: { bullet_point: [{ value: 'Soft breathable cotton that feels gentle to the touch and drapes well.' }, { value: 'Machine washable and wrinkle resistant for easy care.' }],
      material: [{ value: 'Cotton' }], style: [{ value: 'Farmhouse' }], pattern: [{ value: 'Geometric' }], model_name: [{ value: 'UH-77' }], color: [{ value: 'Grey' }] } },
  B0MIXCCCC3: { asin: 'B0MIXCCCC3', title: 'LinenCraft Polyester Tablecloth Waterproof Wrinkle Resistant Table Cover', brand: 'LinenCraft', pt: 'TABLECLOTH', imgN: 5,
    attributes: { bullet_point: [{ value: 'Waterproof polyester that wipes clean in seconds.' }, { value: 'Wrinkle resistant fabric for everyday dining.' }], material: [{ value: 'Polyester' }], style: [{ value: 'Modern' }] } },
  B0MIXDDDD4: { asin: 'B0MIXDDDD4', title: 'Homely Cotton Farmhouse Tablecloth for Dining Table', brand: 'Homely', pt: 'TABLECLOTH', imgN: 4,
    attributes: { bullet_point: [{ value: 'Farmhouse cotton tablecloth for family dinners.' }], material: [{ value: 'Cotton' }], style: [{ value: 'Farmhouse' }] } },
  B0MIXEEEE5: { asin: 'B0MIXEEEE5', title: 'Lahome Linen Boho Table Cloth Wrinkle Resistant', brand: 'Lahome', pt: 'TABLE_COVER', imgN: 3,
    attributes: { bullet_point: [{ value: 'Boho linen look with a wrinkle resistant finish.' }], material: [{ value: 'Linen' }], style: [{ value: 'Boho' }] } },
  B0MIXFFFF6: { asin: 'B0MIXFFFF6', title: 'Sixth Cotton Tablecloth', brand: 'Sixth', pt: 'TABLECLOTH', attributes: {} },
  B0BUSYBUS7: { asin: 'B0BUSYBUS7', title: 'Busyco Cotton Tablecloth Farmhouse Wrinkle Resistant', brand: 'Busyco', pt: 'TABLECLOTH', imgN: 2, attributes: { material: [{ value: 'Cotton' }] } },
};
const FIVE = ['B0MIXAAAA1', 'B0MIXBBBB2', 'B0MIXCCCC3', 'B0MIXDDDD4', 'B0MIXEEEE5'];
// the backend's read: ?lfix=comp (o.old: a backend before the update → like the old ASIN lookup; then ?lfix=cat), Amazon busy for B0BUSYBUS7 once
function backend(o, asked) {
  let busyLeft = o.busy || 0;
  return q => {
    asked.push(q);
    const list = String(q.asins || '').split(',');
    if (q.lfix !== 'comp' && q.lfix !== 'cat') return null;
    if (o.allFail) return { ok: false, error: 'Exception: Request failed for sellingpartnerapi returned code 500' };
    if (q.lfix === 'comp' && o.old) return { error: 'No ASIN found' };
    if (list.includes('B0BUSYBUS7') && (list.length > 1 || busyLeft-- > 0)) return { ok: false, status: 429, error: 'Amazon is busy (429 Too Many Requests) — try again' };
    const found = list.filter(a => COMP[a]);
    if (q.lfix === 'cat') return { ok: true, items: found.map(a => ({ asin: a, attributes: Object.assign({ item_name: [{ value: COMP[a].title }], brand: [{ value: COMP[a].brand }] }, COMP[a].attributes, pics(COMP[a].imgN || 1)) })) };
    return { ok: true, items: found.map(a => JSON.parse(JSON.stringify(COMP[a]))), notFound: list.filter(a => !COMP[a]) };
  };
}
// ---- the AI (mocked): its status (tasks, prices, the month), new_listing and mix_rewrite ----
const AIR = { calls: [], tasks: null, month: 1, rewrite: null, ready: true };
const TASKS = ['title', 'bullets', 'description', 'kw', 'season', 'aplus_text', 'ip_rewrite', 'error_explain', 'image_check', 'fix_first', 'title_template', 'bsr_why', 'category_suggest', 'change_result', 'bundle_ideas', 'new_listing', 'follow_family'];
const aiFetch = async url => {
  const q = Object.fromEntries(new URL(String(url)).searchParams.entries());
  if (q.task === 'status') return { text: async () => JSON.stringify({ ok: true, ready: AIR.ready, monthUsd: AIR.month, limitUsd: 80, tasks: AIR.tasks || TASKS.concat(['mix_rewrite']), price: { main: [2, 10, 0.1], fast: [0.1, 0.5, 0.01] } }) };
  AIR.calls.push(q);
  let result = {};
  if (q.task === 'new_listing') result = { titles: ['Ridhi Indigo Garden Hand Block Print Rectangle Tablecloth 90x60 Inch', 'Ridhi Indigo Garden Hand Block Print Rectangle Cotton Tablecloth 90x60 Inch'],
    bullets: [[`SOFT COTTON: ${SAME}`], ['EASY CARE: Machine washable and wrinkle resistant for everyday use at home, like a Bedsure.'], ['HAND BLOCK PRINTED: every Indigo Garden tablecloth is printed by hand with carved wooden blocks by artisans in India.']],
    highlights: ['Farmhouse Wrinkle Resistant Table Cover for Dining'], descriptions: ['An Indigo Garden tablecloth printed by hand. Bedsure tablecloths bring farmhouse charm to every meal.'], kw: 'bedsure utopia farmhouse table cover' };
  if (q.task === 'mix_rewrite') {
    const d = JSON.parse(q.d);
    result = { items: d.items.map(x => ({ id: x.id, text: AIR.rewrite ? AIR.rewrite(x) : 'Breezy cotton with a light, airy hand that stays comfortable through long family dinners.' })) };
  }
  return { text: async () => JSON.stringify({ ok: true, task: q.task, result, why: 'x', model: 'claude-sonnet-5-5', costUsd: q.task === 'mix_rewrite' ? 0.001 : 0.05, monthUsd: AIR.month, limitUsd: 80, style: null }) };
};
const memStore = () => { let v = null; return { get: async () => (v ? JSON.parse(JSON.stringify(v)) : null), put: async x => { v = JSON.parse(JSON.stringify(x)); }, del: async () => { v = null; } }; };

// the one-SKU form (Mode B) with the AI — as create-new-test.js
async function setup(o) {
  o = o || {};
  // the AI's status is asked once per page load: set before the page loads
  AIR.tasks = o.tasks || null; AIR.month = o.month != null ? o.month : 1; AIR.rewrite = null; AIR.calls.length = 0; AIR.ready = o.ai !== false;
  const now = Date.now(), posts = [], asked = [];
  let C;
  const meta = { v: 2, kind: 'full', startedAt: IST(now), finishedAt: IST(now), upTo: IST(now), lastFull: { finishedAt: IST(now), brands: ['SP', 'CPC'], gaveUp: [] }, hash: 'h1',
    parts: { listings: { SP: ['lmListings_SP_1_0'], CPC: ['lmListings_CPC_1_0'] }, catalog: { SP: ['lmCatalog_SP_1_0'], CPC: ['lmCatalog_CPC_1_0'] } } };
  const tabs = { lmMeta: meta, lmListings_SP_1_0: { b: 'SP', items: { 'RTC211-12080': { sku: 'RTC211-12080', asin: 'B0OURS0001', b: 'SP', pt: 'TABLECLOTH', t: 'Ridhi Rust Orange Hand Block Print Rectangle Tablecloth 120x80 Inch', bl: [], d: '', hl: [], kw: '', lvl: 'child', psku: 'RTC211-P', theme: 'COLOR/SIZE', itk: 'tablecloths', va: { color: 'Rust Orange', size: '120x80' }, img: {}, iss: [], readAt: now, rAt: now } } },
    lmCatalog_SP_1_0: { b: 'SP', items: {} }, lmListings_CPC_1_0: { b: 'CPC', items: {} }, lmCatalog_CPC_1_0: { b: 'CPC', items: {} } };
  const amazon = backend(o, asked);
  const local = new Map();
  const baCall = async q => {
    if (q.cache) { const d = tabs[q.cache]; if (!d) throw new Error('nothing cached'); return { ok: true, name: q.cache, data: JSON.parse(JSON.stringify(d)) }; }
    const a = amazon(q);
    if (a) return a;
    if (q.lfix === 'schema') { const names = String(q.attrs).split(','); return { ok: true, productType: q.pt, attrs: Object.fromEntries(names.map(n => [n, n === 'bullet_point' ? { name: n, maxItems: 7 } : { name: n }])) }; }
    return {};
  };
  C = load({ lm: true, ws: true, sp: true, fa: true, lh: true, ai: true, pr: true, cl: true, baCall,
    post: body => { posts.push(body); return { ok: true, status: 'ACCEPTED' }; }, setDoc: async () => {},
    ctx: { imOnly() {}, leOnly() {}, leShow() {}, leListEnsure() {}, imListRender() {}, ME: { email: 'v@example.com' }, parentName: (b, asin, f) => f,
      fetch: aiFetch, API: { url: 'https://backend.test/exec', key: 'k' }, sessionStorage: { getItem: () => null, setItem() {} },
      localStorage: { getItem: k => (local.has(k) ? local.get(k) : null), setItem: (k, v) => local.set(k, String(v)), removeItem: k => local.delete(k) } } });
  C.asked = asked; C.posts = posts; C.local = local;
  C.setHealthLoaded(true);
  C.HEALTH.SP = { at: new Date(), rows: [{ brand: 'SP', sku: 'RTC211-12080', asin: 'B0OURS0001', parent: 'B0OURSPAR1', title: tabs.lmListings_SP_1_0.items['RTC211-12080'].t, qty: 5, status: 'Active', channel: 'AMAZON_NA', price: 40, content: {} }] };
  C.HEALTH.CPC = { at: new Date(), rows: [] };
  const mem = { copy: null };
  C.lmStoreUse({ get: async () => mem.copy, put: async c => { mem.copy = JSON.parse(JSON.stringify(c)); return true; } });
  await C.lmEnsure(); await C.lmRefresh();
  C.reset();
  C.clStoreUse(memStore());
  if (C.aiStatusCheck) await C.aiStatusCheck();
  C.CN.gapMs = 0;
  C.clClick({ dataset: { cl: 'mode', clV: 'new' } });
  return C;
}
const html = C => { C.clDraw(); return C.el('clPane').innerHTML; };
const sends = C => C.posts.length + C.asked.filter(q => q.lcreate || q.lfix === 'patch' || q.lfix === 'put').length;
const fetchOf = async (C, asins) => { C.cnS().input = asins.join(' '); return C.cnFetch(); };
const basics = C => { C.cwWb().method = 'block'; Object.assign(C.cnS().basics, { pt: 'TABLECLOTH', product: 'Tablecloth', colour: 'Indigo Garden', size: '90x60', design: 'Fern' }); };
const texts = g => [].concat(g.titles.map(t => t.text), g.bullets.map(b => b.text), [g.hl.text, g.desc.text, g.kw.text]).join(' \n ');

(async () => {
  console.log('== 1 · Fetch 1, 3 and 5 ASINs; a 6th is refused ==');
  {
    const C = await setup();
    await fetchOf(C, ['B0MIXAAAA1']);
    ok('1 ASIN: read, "Read 1 of 1 from amazon.com"', C.cnS().comps.length === 1 && /^Read 1 of 1 from amazon\.com\./.test(C.getCL().msg), C.getCL().msg);
    await fetchOf(C, FIVE.slice(0, 3));
    ok('3 ASINs: read in one question, in the order pasted', C.cnS().comps.map(c => c.asin).join() === FIVE.slice(0, 3).join() && C.asked.filter(q => q.lfix === 'comp').pop().asins === FIVE.slice(0, 3).join(','));
    await fetchOf(C, FIVE);
    ok('5 ASINs: all read; each says "✓" on screen with its picture count', C.cnS().comps.length === 5 && (html(C).match(/class="cn-st is-ok"/g) || []).length === 5 && /7 pictures/.test(html(C)), C.getCL().msg);
    ok('…the read keeps every attribute, Item Highlights, the model name (shown) and the number of pictures', C.cnS().comps[0].all.style === 'Farmhouse' && C.cnS().comps[0].hl === 'Farmhouse Wrinkle Resistant Table Cover for Dining' && C.cnS().comps[0].model === 'BS-TC-01' && C.cnS().comps[0].imgN === 7);
    C.cnS().input = FIVE.concat(['B0MIXFFFF6']).join(' ');
    const p = C.cnParse(C.cnS().input);
    await C.cnFetch();
    ok('a 6th ASIN is refused: "+1 over the 5 allowed", only the first 5 asked of Amazon', p.over === 1 && /\+1 over the 5 allowed/.test(html(C)) && C.asked.filter(q => q.lfix === 'comp').pop().asins.split(',').length === 5 && !C.cnS().comps.some(c => c.asin === 'B0MIXFFFF6'));
    ok('nothing sent to Amazon', sends(C) === 0);
  }

  console.log('== 2 · failed fetch: not found, Amazon busy (retried alone), all failing ==');
  {
    const C = await setup({ busy: 2 });                // busy for both routes (?lfix=comp, ?lfix=cat) the first time
    await fetchOf(C, ['B0MIXAAAA1', 'B0NOTHERE9', 'B0BUSYBUS7']);
    const s = C.cnS();
    ok('the batch failed (Amazon busy) → each ASIN on its own: 1 read, 1 not found, 1 busy', s.comps.length === 1 && s.st.B0MIXAAAA1.k === 'ok' && s.st.B0NOTHERE9.k === 'notfound' && s.st.B0BUSYBUS7.k === 'busy', JSON.stringify(s.st));
    ok('…said: "Read 1 of 3 from amazon.com — B0NOTHERE9 not found on amazon.com, B0BUSYBUS7 Amazon busy — try again."', /^Read 1 of 3 from amazon\.com — B0NOTHERE9 not found on amazon\.com, B0BUSYBUS7 Amazon busy — try again\./.test(C.getCL().msg), C.getCL().msg);
    let h = html(C);
    ok('…on screen: one line per ASIN, a Retry for the busy one, "Going on with the 1 read"', /data-cn-st="B0NOTHERE9"[^>]*>[\s\S]*?not found on amazon\.com/.test(h) && /data-cn="retry"[^>]*>Retry B0BUSYBUS7</.test(h) && /Going on with the 1 read/.test(h), strip(h).slice(0, 500));
    ok('…one read is enough to go on: the basics and the writing are there', /data-cn="gen"/.test(h) && /data-cn-in="colour"/.test(h));
    const before = C.asked.length;
    await C.cnClick({ dataset: { cn: 'retry' }, disabled: false });
    const again = C.asked.slice(before).filter(q => q.lfix === 'comp' || q.lfix === 'cat');
    ok('Retry reads ONLY the busy one — read now; the first one kept, in the order pasted', again.length && again.every(q => q.asins === 'B0BUSYBUS7') && s.comps.map(c => c.asin).join() === 'B0MIXAAAA1,B0BUSYBUS7' && s.st.B0BUSYBUS7.k === 'ok' && s.st.B0NOTHERE9.k === 'notfound', again.map(q => q.asins).join(' | '));
    h = html(C);
    ok('…no Retry left (not found is not retried)', !/data-cn="retry"/.test(h));
    const D = await setup({ allFail: true });
    await fetchOf(D, ['B0MIXAAAA1', 'B0MIXBBBB2']);
    ok('all failing: nothing read, "Could not read them from Amazon: … code 500", each said, Retry for both', D.cnS().comps.length === 0 && /^Could not read them from Amazon: .*code 500/.test(D.getCL().msg) && /Retry 2 ASINs/.test(html(D)), D.getCL().msg);
    const E = await setup({ old: true });
    await fetchOf(E, ['B0MIXAAAA1', 'B0MIXBBBB2']);
    ok('a backend before the update (no ?lfix=comp): ?lfix=cat reads them, pictures counted from the attributes, "need the backend update" said', E.cnS().comps.length === 2 && E.cnS().via === 'cat' && E.cnS().comps[0].imgN === 7 && /need the backend update/.test(E.getCL().msg), E.getCL().msg);
  }

  console.log('== 3 · brand names: theirs out (marked), ours kept ==');
  {
    const C = await setup();
    await fetchOf(C, FIVE);
    const L = C.cnBrandList().map(b => b.name);
    ok('their brands and makers are the list: Bedsure, Bedsure Textiles Co, Utopia Home, LinenCraft, Homely, Lahome', ['Bedsure', 'Bedsure Textiles Co', 'Utopia Home', 'LinenCraft', 'Homely', 'Lahome'].every(x => L.includes(x)), L.join(', '));
    const r = C.cnScrub('Soft like Bedsure and Utopia Home cotton, made by Ridhi™ for CPC — a Bedsure® look.');
    ok('cnScrub: "Bedsure", "Utopia Home" and the ™ / ® marks out; Ridhi and CPC kept', !/Bedsure|Utopia/.test(r.text) && /Ridhi/.test(r.text) && /CPC/.test(r.text) && !/[™®]/.test(r.text) && r.removed.some(x => x.w === 'Bedsure' && /B0MIXAAAA1's brand/.test(x.why)), JSON.stringify(r));
    ok('…our brands are never taken out (Cotton Print Club, Whimsical Corner)', C.cnScrub('Cotton Print Club and Whimsical Corner tablecloth').removed.length === 0);
    const D = await setup();
    D.cnS().comps = [D.cnCompOf({ asin: 'B0X0000001', title: 'Cotton tablecloth', brand: 'Cotton', attributes: {} }, 'comp')];
    ok('a "brand" that is a plain product word (Cotton) is never taken out of our text', D.cnScrub('Soft cotton tablecloth').text === 'Soft cotton tablecloth');
    const g = { titles: [{ text: 'Ridhi Indigo Hand Block Print Tablecloth 90x60 Inch' }], bullets: [{ text: 'Soft like a Bedsure, only better.' }], hl: { text: 'Utopia Home style table cover' }, desc: { text: 'Hand printed. LinenCraft® who?' }, kw: { text: 'table cover bedsure farmhouse' } };
    const n = C.cnScrubGen(g);
    ok('every written option: their names out, each removal marked ("Removed “Bedsure” (B0MIXAAAA1\'s brand)")', n >= 4 && !/bedsure|utopia|linencraft/i.test(texts(g)) && g.bullets[0].fixed.includes('Removed “Bedsure” (B0MIXAAAA1\'s brand)') && g.kw.fixed.some(f => /Bedsure/.test(f)) && /Ridhi/.test(g.titles[0].text), JSON.stringify(g));
    ok('the AI is never shown their brand names: the competitors\' text in its facts has none', (() => { const d = C.cnAiFacts(C.cnFacts()); return !/bedsure|utopia|linencraft|homely|lahome/i.test(JSON.stringify(d.competitors)) && d.mix.never.includes('Bedsure') && d.competitors[0].h && JSON.stringify(d).length <= 8000; })());
  }

  console.log('== 4 · no sentence the same as, or close to, a competitor\'s ==');
  {
    const C = await setup();
    await fetchOf(C, FIVE);
    const comps = C.cnS().comps;
    const same = C.cnClose(SAME, comps), run = C.cnClose('Our cloth is machine washable and wrinkle resistant for everyday use at home today.', comps);
    const mostly = C.cnClose('Soft breathable cotton that drapes well and feels gentle to the touch.', comps), fine = C.cnClose('Hand block printed by artisans in Jaipur with carved wooden blocks.', comps);
    ok('the same sentence → "the same sentence" (B0MIXAAAA1)', same.length === 1 && same[0].why === 'the same sentence' && same[0].asin === 'B0MIXAAAA1', JSON.stringify(same));
    ok('6+ words in a row the same → "N words in a row the same"', run.length === 1 && /^\d+ words in a row the same$/.test(run[0].why) && Number(run[0].why.split(' ')[0]) >= 6, JSON.stringify(run));
    ok('the same words in another order → "mostly the same wording (NN%)"', mostly.length === 1 && /^mostly the same wording \(\d+%\)$/.test(mostly[0].why) && mostly[0].asin === 'B0MIXBBBB2', JSON.stringify(mostly));
    ok('our own sentence → nothing', fine.length === 0);
    ok('the check of an option says it in plain words: "close to B0MIXAAAA1: “…” (the same sentence)"', C.cnJudge('bullet', 'SOFT COTTON: ' + SAME).fails.some(f => /^close to B0MIXAAAA1: “.*” \(the same sentence\)$/.test(f)));
    const fx = C.cnFacts();
    const mk = () => ({ by: 'ai', titles: [{ text: 'Ridhi Indigo Garden Hand Block Print Rectangle Tablecloth 90x60 Inch' }], bullets: [{ text: 'SOFT COTTON: ' + SAME }, { text: 'HAND BLOCK PRINTED: every tablecloth is printed by hand with carved wooden blocks.' }], on: [true, true], order: [0, 1],
      hl: { text: 'Boho Dining Table Linen for Kitchen and Patio Decor' }, desc: { text: 'A tablecloth printed by hand. Machine washable and wrinkle resistant for everyday use at home. It fits a table for six and gives every meal a calm, fresh look that you will love for years to come.' }, kw: { text: '' } });
    basics(C);
    let g = mk();
    AIR.calls.length = 0;
    let u = await C.cnUnclose(g, fx, { ai: true });
    const q = AIR.calls.find(x => x.task === 'mix_rewrite');
    ok('✨ one small question (mix_rewrite) rewrites the close sentences: ours, theirs and why sent', u.n === 2 && q && JSON.parse(q.d).items.length === 2 && JSON.parse(q.d).items[0].theirs === SAME, q && q.d);
    ok('…the new sentences are in, each marked "Rewritten in our words: was close to …"', /Breezy cotton/.test(g.bullets[0].text) && /^SOFT COTTON: /.test(g.bullets[0].text) && g.bullets[0].fixed.some(f => /^Rewritten in our words: was close to B0MIXAAAA1 \(the same sentence\)$/.test(f)) && /Breezy cotton/.test(g.desc.text), JSON.stringify(g.bullets[0]));
    ok('…nothing close is left', [g.bullets[0].text, g.bullets[1].text, g.hl.text, g.desc.text].every(t => !C.cnClose(t, comps).length));
    // the AI's rewrite is still close → not used: our rules' bullet / the sentence taken out
    AIR.rewrite = x => x.theirs; C.AI.memo.clear();             // the same question is kept (AI.memo): a new answer needs it cleared
    g = mk();
    u = await C.cnUnclose(g, fx, { ai: true });
    ok('the AI\'s rewrite is still close → not used: our rules\' bullet for that place, marked "Our rules\' bullet used"', !/gentle to the touch/.test(g.bullets[0].text) && g.bullets[0].fixed.some(f => /^Our rules' bullet used: it was close to B0MIXAAAA1/.test(f)), JSON.stringify(g.bullets[0]));
    ok('…the description\'s close sentence taken out (still 200+), marked', !/wrinkle resistant for everyday/.test(g.desc.text) && g.desc.fixed.some(f => /^(Sentence taken out|Our rules' description used): close to|^Our rules' description used: it was close to/.test(f)), JSON.stringify(g.desc));
    AIR.rewrite = null; AIR.calls.length = 0; C.AI.memo.clear();
    g = mk();
    await C.cnUnclose(g, fx, { ai: false });
    ok('our rules only (no AI): no question asked, nothing close left', !AIR.calls.length && [g.bullets[0].text, g.desc.text].every(t => !C.cnClose(t, comps).length));
    // the whole Generate / Mix
    AIR.calls.length = 0;
    await C.cnGenerate();
    const G = C.cnS().gen;
    const close = G.order.filter(i => G.on[i]).map(i => G.bullets[i].text).concat([G.hl.text, G.desc.text]).filter(t => C.cnClose(t, comps).length);
    ok('✨ Mix: the AI wrote it (new_listing with the points and their text without brand names)', G.by === 'ai' && AIR.calls.some(x => x.task === 'new_listing' && /"mix":\{"of":5/.test(x.d) && !/Bedsure/i.test(JSON.parse(x.d).competitors.map(c => c.t + c.b.join(' ')).join(' '))), G.by);
    ok('…no ticked bullet, highlight or description sentence close to a competitor\'s; no brand name of theirs anywhere', !close.length && !/bedsure|utopia home|linencraft|lahome/i.test(texts(G)), close.join(' | '));
    ok('…said: "From 5 competitors: … no sentence close to theirs / N … made our own …"', /From 5 competitors: /.test(C.getCL().msg) && /close to theirs/.test(C.getCL().msg), C.getCL().msg);
    AIR.calls.length = 0;
    await C.cnGenerate({ rules: true });
    const R = C.cnS().gen;
    ok('Prepare from our rules: no AI question at all; nothing close, no brand name', R.by === 'rules' && !AIR.calls.length && !R.bullets.concat([R.hl, R.desc]).some(o => C.cnClose(o.text, comps).length) && !/bedsure/i.test(texts(R)) && /^Prepared by our rules from the facts you typed/.test(C.getCL().msg), C.getCL().msg);
    ok('nothing sent', sends(C) === 0);
  }

  console.log('== 5 · the attributes: most agree → taken; they differ → picked; never taken ==');
  {
    const C = await setup();
    await fetchOf(C, FIVE);
    const V = C.cnVotes();
    ok('Style: Farmhouse 3 of 5 → taken; Material: Cotton 3 of 5 → taken', V.get('style').win.v === 'Farmhouse' && V.get('style').win.n === 3 && V.get('material').win.v === 'Cotton');
    ok('Pattern (Floral / Geometric) and Care: never taken by themselves — picked only; Model name and Colour: never taken', V.get('pattern').pickOnly && !V.get('pattern').win && V.get('care_instructions').pickOnly && V.get('model_name').never && V.get('color').never);
    ok('the material most of them agree on went into the EMPTY material box, marked "from competitors (3 of 5) — check it"', C.cnS().basics.material === 'Cotton' && C.cnS().took.material.n === 3 && /data-cn-took>from competitors \(3 of 5\) — check it/.test(html(C)), C.cnS().basics.material);
    const D = await setup();
    D.cnS().basics.material = 'Linen';
    await fetchOf(D, FIVE);
    ok('…a material already typed is never changed', D.cnS().basics.material === 'Linen' && !D.cnS().took.material);
    const h = html(C);
    ok('"Attributes from competitors — N taken, M to pick" (open while something is to pick): taken / to pick / shown only', /Attributes from competitors — \d+ taken, \d+ to pick/.test(h) && /data-cn-vote="style"[^>]*>[\s\S]*?taken/.test(h) && /data-cn-vote="pattern"[\s\S]*?pick it only if it is true for ours/.test(h) && /data-cn-vote="model_name"[\s\S]*?shown only — our Model Name is the SKU/.test(h), strip(h).slice(0, 300));
    const col = (n, valid) => ({ name: n + '[marketplace_id=ATVPDKIKX0DER]#1.value', valid });
    const wcol = n => ({ name: n + '[marketplace_id=ATVPDKIKX0DER]#1.value' });
    ok('a step 3 column: Style → "Farmhouse", from competitors (3 of 5) — in the template\'s spelling', JSON.stringify(C.cnAttrFill(col('style', ['farmhouse', 'Modern']))) === JSON.stringify({ v: 'farmhouse', src: 'from competitors (3 of 5)' }));
    ok('…a value the template\'s list does not have is never put in', C.cnAttrFill(col('style', ['Modern', 'Boho'])) === null);
    ok('…Pattern, Model name, Colour, Size: nothing (not picked / never)', [wcol('pattern'), wcol('model_name'), wcol('color'), wcol('size')].every(c => C.cnAttrFill(c) === null && C.cnAttrFill(c, { picked: true }) === null));
    await C.cnClick({ dataset: { cn: 'pick', cnK: 'pattern', cnV: 'Floral' }, disabled: false });
    ok('a pick: Pattern "Floral" → the Pattern column "Floral", "picked from competitors"', JSON.stringify(C.cnAttrFill(wcol('pattern'), { picked: true })) === JSON.stringify({ v: 'Floral', src: 'picked from competitors' }) && /data-cn-vote="pattern"[\s\S]*?your pick/.test(html(C)));
    await C.cnClick({ dataset: { cn: 'pick', cnK: 'style', cnV: '' }, disabled: false });
    ok('"Leave empty": Style stays empty', C.cnAttrFill(wcol('style')) === null && /data-cn-vote="style"[\s\S]*?left empty/.test(html(C)));
    await C.cnClick({ dataset: { cn: 'pick', cnK: 'style', cnV: '' }, disabled: false });
    ok('…the same click again: back to what most of them say', C.cnAttrFill(wcol('style')).v === 'Farmhouse');
    await C.cnClick({ dataset: { cn: 'pick', cnK: 'material', cnV: 'Polyester' }, disabled: false });
    ok('a material picked → our material box "Polyester", marked "picked from competitors"', C.cnS().basics.material === 'Polyester' && /data-cn-took>picked from competitors — check it/.test(html(C)));
    ok('the item\'s weight and size from the catalogue only when the attributes have none (never into our columns)', C.cnAttrFill(wcol('item_weight')) === null);
  }

  console.log('== 6 · the product type most of them use (the wizard) ==');
  {
    const asked = [];
    const W = await wizSetup({ tab: 'new', ba: q => backend({}, asked)(q) || {} });
    W.CN.gapMs = 0;
    W.getCL().step = 1; W.getCL().pt = '';
    let h = (W.clDraw(), W.el('clPane').innerHTML);
    ok('Step 1 of New listing starts with the competitors: the box and Fetch (before the template)', /data-cw-comp/.test(h) && h.indexOf('data-cn-in="input"') < h.indexOf('data-cw-drop'), strip(h).slice(0, 200));
    W.cnS().input = FIVE.join(' ');
    await W.cnFetch();
    ok('Fetch: the product type most of them use (TABLECLOTH, 4 of 5) — its saved template is chosen', W.getCL().pt === 'TABLECLOTH' && /Product type: TABLECLOTH \(4 of 5\)\. The saved TABLECLOTH template is chosen\./.test(W.getCL().msg), W.getCL().msg);
    h = (W.clDraw(), W.el('clPane').innerHTML);
    ok('…Step 1 lists each ASIN and the type ("Product type: TABLECLOTH — 4 of 5 of them")', (h.match(/class="cn-st is-ok"/g) || []).length === 5 && /Product type: <b>TABLECLOTH<\/b> — 4 of 5 of them/.test(h));
    ok('…the empty material box (step 2) took Cotton, marked "from competitors (3 of 5) — check it"', W.cwWb().material === 'Cotton' && /data-cn-took>from competitors \(3 of 5\) — check it/.test(W.cwBasicsHtml()));
    W.getCL().pt = 'TABLE_RUNNER';
    h = (W.clDraw(), W.el('clPane').innerHTML);
    ok('another template chosen: "Most of these competitors are TABLECLOTH (4 of 5); your template is TABLE_RUNNER" + [Use TABLECLOTH]', /Most of these competitors are <b>TABLECLOTH<\/b> \(4 of 5\); your template is TABLE_RUNNER/.test(h) && /data-cw="tpl" data-cw-pt="TABLECLOTH">Use TABLECLOTH</.test(h));
    W.getCL().pt = 'TABLECLOTH'; W.getCL().step = 2;
    h = (W.clDraw(), W.el('clPane').innerHTML);
    ok('Step 2: the side-by-side comparison and the attributes\' votes', /data-cn-side/.test(h) && /data-cn-votes/.test(h));
    const tpl = W.getFF().tpl.TABLECLOTH, st = tpl.cols.find(c => /^style\[/.test(c.name));
    const v = st ? W.ffOtherVal(st, W.ffConcept(st.name), {}) : '';
    ok('step 3: a column most of them agree on is filled from them only when the template allows it (else empty, still asked)', !st || !v || !st.valid || st.valid.includes(v), v);
    ok('nothing sent', !asked.some(q => q.lcreate || /patch|put/.test(q.lfix || '')));
  }

  console.log('== 7 · the cost before the click, the month\'s limit, "AI mix needs the backend update" ==');
  {
    const C = await setup();
    await fetchOf(C, FIVE.slice(0, 3)); basics(C);
    let h = html(C);
    ok('✨ Mix shows its cost first: "about $0.06 · this month $1.00 of $80" (the backend\'s prices)', /data-cn="gen"[^>]*>✨ Mix <small class="cn-cost" data-cn-cost>— about \$0\.0\d · this month \$1\.00 of \$80<\/small>/.test(h) && C.AI.price && C.AI.price.main[0] === 2, (h.match(/data-cn="gen"[^>]*>[\s\S]*?<\/button>/) || [''])[0]);
    ok('…and "Prepare from our rules" beside it', /data-cn="rules"[^>]*>Prepare from our rules</.test(h));
    await C.cnGenerate();
    ok('…after a mix the last real cost is kept for the next estimate (never under it)', Number(C.local.get(C.CN_MIX_KEY)) > 0 && C.cnMixEst() >= Number(C.local.get(C.CN_MIX_KEY)));
    C.AI.month = 79.99;
    h = html(C);
    ok('the month\'s limit would be passed → Mix greyed out, says so; our rules\' button is the main one', /data-cn="gen"[^>]*disabled[^>]*>✨ Mix again <small class="cn-cost" data-cn-cost>— the monthly AI limit would be passed \(\$79\.99 of \$80\.00 used\)/.test(h) && /class="sp-main" data-cn="rules"/.test(h), (h.match(/data-cn="gen"[^>]*>[\s\S]*?<\/button>/) || [''])[0]);
    AIR.calls.length = 0;
    await C.cnGenerate();
    ok('…a Generate then: no AI question, our rules, the reason said', !AIR.calls.length && C.cnS().gen.by === 'rules' && /the monthly AI limit would be passed/.test(C.getCL().msg), C.getCL().msg);
    const B = await setup({ tasks: TASKS });
    await fetchOf(B, FIVE.slice(0, 3)); basics(B);
    h = html(B);
    ok('a backend without the mix (no mix_rewrite): the Mix button says "AI mix needs the backend update" — no error', /data-cn="gen"[^>]*disabled[^>]*>✨ Mix <small class="cn-cost" data-cn-cost>— AI mix needs the backend update<\/small>/.test(h) && !/class="err"[^>]*>[^<]*AI mix/.test(h), (h.match(/data-cn="gen"[^>]*>[\s\S]*?<\/button>/) || [''])[0]);
    AIR.calls.length = 0;
    await B.cnGenerate();
    ok('…and the text is still written (our rules, every check): "Prepared by our rules (AI mix needs the backend update)"', B.cnS().gen.by === 'rules' && !AIR.calls.length && /^Prepared by our rules \(AI mix needs the backend update\)/.test(B.getCL().msg) && B.cnS().gen.bullets.length > 0, B.getCL().msg);
    const N = await setup({ tasks: TASKS });
    basics(N);
    ok('no competitors read: ✨ Generate works with the backend as it is (new_listing)', N.cnAiState().ok && /✨ Generate <small/.test(html(N)));
    const O = await setup({ ai: false });
    basics(O);
    ok('the AI not set up: one button, "Prepare from our rules" (as before)', /data-cn="gen"[^>]*>Prepare from our rules</.test(html(O)) && !/data-cn="rules"/.test(html(O)));
  }

  console.log('== 8 · keywords, the comparison, the points, editing ==');
  {
    const C = await setup();
    await fetchOf(C, FIVE); basics(C);
    const kc = C.cnKwComp().map(x => x.w);
    ok('their words, most shared first, no brand names: wrinkle, resistant, farmhouse … (no bedsure / utopia / lahome)', kc.slice(0, 6).includes('wrinkle') && kc.includes('farmhouse') && !kc.some(w => /bedsure|utopia|lahome|linencraft|homely/.test(w)), kc.slice(0, 12).join(' '));
    await C.cnGenerate({ rules: true });
    const g = C.cnS().gen, kwMax = C.lrKwMax ? C.lrKwMax(C.LR || {}) : 249;
    const bytes = Buffer.byteLength(g.kw.text, 'utf8');
    ok('the search terms written: within Amazon\'s byte limit, no brand of theirs', bytes <= kwMax && !/bedsure|utopia|lahome/.test(g.kw.text), `${bytes} bytes: ${g.kw.text}`);
    const short = { text: 'table cover' }, nAdd = C.cnKwTop(short, C.cnFacts(), 'Ridhi Indigo Garden Hand Block Print Rectangle Tablecloth 90x60 Inch');
    ok('a short set: ours first, then their words most of them use (wrinkle, resistant …) up to the byte limit', nAdd > 3 && /^table cover /.test(short.text) && /wrinkle/.test(short.text) && Buffer.byteLength(short.text) <= kwMax && !/bedsure|utopia/.test(short.text) && short.fromComp === nAdd, short.text);
    let h = html(C);
    ok('…said under them: built from all 5 competitors\' titles, bullets and descriptions; Amazon never shows their own search terms', /data-cn-kwnote>Ours first, then the words of all 5 competitors' titles, bullets and descriptions/.test(h) && /Amazon never shows a competitor's own search terms/.test(h));
    const side = (h.match(/<details class="cn-side"[\s\S]*?<\/details>/) || [''])[0];
    ok('Compare side by side (folded): a column per competitor, title / Item Highlights / bullets / description / pictures / attributes', /<details class="cn-side" data-cn-side>/.test(side) && FIVE.every(a => side.includes(`<span class="ui-mono">${a}</span>`)) && ['Title', 'Item Highlights', 'Bullets', 'Description', 'Pictures', 'Style'].every(r => side.includes(`<th scope="row">${r}`)), strip(side).slice(0, 300));
    const pts = C.cnPoints();
    ok('the points they make, with who makes each: "wrinkle resistant" by 4 of them', pts.some(p => p.p === 'wrinkle resistant' && p.n >= 4) && /data-cn-pts/.test(side), JSON.stringify(pts.slice(0, 5)));
    ok('…never the product itself ("table", "tablecloth", "cover" alone) and never a phrase with a filler word inside ("cotton that feels")', !pts.some(p => /^(table|tablecloth|cover|tablecloths)$/.test(p.p)) && !pts.some(p => /\b(that|the|for|with|your)\b/.test(p.p)), pts.map(p => p.p).join(' | '));
    const src = C.cnSourcesOf('Machine washable and wrinkle resistant cotton for farmhouse tables.');
    ok('where a text of ours took its points from: the ASINs that make "wrinkle resistant"', src.length >= 3 && src[0].pts.includes('wrinkle resistant'), JSON.stringify(src));
    C.cnEdit({ dataset: { cnEd: 'bullet:0' }, value: 'MY WORDS: Hand printed\nby our artisans with carved wooden blocks.' });
    C.cnEdit({ dataset: { cnEd: 'desc' }, value: 'Line one.\n\nLine two.' });
    h = html(C);
    ok('every option can be changed before Use selected (a text box each): the change kept, checked again', g.bullets[0].text === 'MY WORDS: Hand printed by our artisans with carved wooden blocks.' && g.bullets[0].edited && g.desc.text === 'Line one.\n\nLine two.' && /data-cn-ed="bullet:0"/.test(h) && /data-cn-ed="title:0"/.test(h) && /data-cn-ed="kw"/.test(h));
    ok('…only the grip drags a bullet (the box is for typing)', (h.match(/class="cn-grip" draggable="true"/g) || []).length === g.bullets.length && !/class="cn-bl[^"]*" draggable/.test(h));
    g.on = g.on.map((x, i) => i === 0 || x);
    await C.cnUse();
    ok('Use selected puts the changed text in the listing', C.getCL().bullets[0] === 'MY WORDS: Hand printed by our artisans with carved wooden blocks.' && C.getCL().desc === 'Line one.\n\nLine two.', C.getCL().bullets[0]);
    ok('nothing sent', sends(C) === 0);
  }

  console.log('== 9 · the backend (Pricing-API, in a sandbox) ==');
  {
    const read = f => fs.readFileSync(path.join(__dirname, '..', '..', 'Pricing-API', f), 'utf8');
    const props = { AI_MODEL: '', AI_MODEL_FAST: '', CLAUDE_API_KEY: 'k' };
    const LC = new Function('limgSp_', 'setBrand_', 'marketplaceId_', 'pricesForAsins_', 'limgErr_', 'prop_', read('ListingCreate.gs') + '\n;return { lcreateComp_ };')(
      () => ({ code: 200, body: { items: [{ asin: 'B0MIXAAAA1', summaries: [{ itemName: 'Bedsure Tablecloth', brand: 'Bedsure' }], productTypes: [{ productType: 'TABLECLOTH' }], attributes: { material: [{ value: 'Cotton' }], main_product_image_locator: [{}] },
        images: [{ marketplaceId: 'ATVPDKIKX0DER', images: [{ variant: 'MAIN', link: 'a', height: 1000 }, { variant: 'MAIN', link: 'b', height: 75 }, { variant: 'PT01', link: 'c' }, { variant: 'PT02', link: 'd' }] }],
        dimensions: [{ marketplaceId: 'ATVPDKIKX0DER', item: { weight: { unit: 'pounds', value: 1.2 }, length: { unit: 'inches', value: 90 }, width: { unit: 'inches', value: 60 } } }] }] } }),
      () => {}, () => 'ATVPDKIKX0DER', () => ({ B0MIXAAAA1: 24.99 }), (r, w) => ({ ok: false, error: w }), k => props[k] || '');
    const r = LC.lcreateComp_({ brand: 'SP', asins: 'B0MIXAAAA1,B0NOTHERE9' });
    ok('lcreateComp_: the pictures counted once per variant (MAIN, PT01, PT02 = 3), the measured weight / length / width, the image locators still not sent', r.ok && r.items[0].imgN === 3 && r.items[0].dims.weight.value === 1.2 && r.items[0].dims.length.value === 90 && !r.items[0].attributes.main_product_image_locator && r.notFound.join() === 'B0NOTHERE9', JSON.stringify(r.items[0]));
    const G = new Function('prop_', 'PropertiesService', 'Utilities', 'Session', read('ListingAI.gs') + '\n;return { AI_TASKS, AI_SYSTEM, aiPageFacts_, aiShapePage_, aiPriceNow_, aiAsk_ };')(
      k => props[k] || '', { getScriptProperties: () => ({ getProperty: () => null }) }, { formatDate: () => '202612' }, { getScriptTimeZone: () => 'Asia/Kolkata' });
    ok('ListingAI.gs: the task mix_rewrite (fast model, a page task, { items: [{ id, text }] })', G.AI_TASKS.mix_rewrite && G.AI_TASKS.mix_rewrite.fast && G.AI_TASKS.mix_rewrite.page && G.AI_TASKS.mix_rewrite.schema.properties.items.items.required.join() === 'id,text');
    const st = G.aiAsk_({ task: 'status' });
    ok('the status reply lists mix_rewrite and gives the models\' prices { main: [2,10,0.1], fast: [0.1,0.5,0.01] }', st.ok && st.tasks.includes('mix_rewrite') && JSON.stringify(st.price.main) === '[2,10,0.1]' && JSON.stringify(st.price.fast) === '[0.1,0.5,0.01]' && st.price.models.main === 'claude-sonnet-5-5', JSON.stringify(st));
    const f = G.aiPageFacts_('mix_rewrite', 'SP', { d: JSON.stringify({ items: [{ id: '0', text: 'Ours.', theirs: 'Theirs.', field: 'bullet' }, { id: '', text: 'no id' }], ours: { product: 'Tablecloth' }, avoid: ['Bedsure'] }) });
    ok('mix_rewrite facts: the items with an id (≤ 12), our facts, the names to avoid', f.ok && f.facts.items.length === 1 && f.facts.items[0].theirs === 'Theirs.' && f.facts.avoid.join() === 'Bedsure' && f.facts.ours.product === 'Tablecloth', JSON.stringify(f));
    ok('…nothing to rewrite → said, no question', G.aiPageFacts_('mix_rewrite', 'SP', { d: '{"items":[]}' }).reason === 'No sentence to rewrite');
    const a = G.aiShapePage_('mix_rewrite', { items: [{ id: '0', text: '  New   words. ' }, { id: '9', text: 'not asked' }] }, f);
    ok('mix_rewrite answer: only the ids that were sent, the text tidied', a.ok && a.result.items.length === 1 && a.result.items[0].text === 'New words.', JSON.stringify(a));
    const nl = G.aiPageFacts_('new_listing', 'SP', { d: JSON.stringify({ ours: { productType: 'TABLECLOTH', product: 'Tablecloth', colour: 'Indigo', size: '90x60', textile: true }, competitors: [{ t: 'T', h: 'Their highlight', b: ['b1'], d: 'Their description', a: 'material: Cotton' }],
      mix: { of: 3, points: [{ p: 'wrinkle resistant', n: 3 }], never: ['Bedsure'] } }) });
    ok('new_listing facts: + their highlights and description start, + FACTS.mix (points, names never to write)', nl.ok && nl.facts.competitors[0].highlights === 'Their highlight' && nl.facts.competitors[0].description === 'Their description' && nl.facts.mix.points[0].p === 'wrinkle resistant' && nl.facts.mix.never.join() === 'Bedsure', JSON.stringify(nl.facts.mix));
    const one = s => s.replace(/\s+/g, ' ');
    ok('the prompt: THE MIX (best of ALL of them, never a sentence / 6 words in a row of theirs) and MIX REWRITE (new words, never 4 of theirs in a row)', /THE MIX \(FACTS\.mix, 9 Dec 2026\)/.test(G.AI_SYSTEM) && /NEVER repeat a sentence of theirs, never 6 or more of their words in a row/.test(one(G.AI_SYSTEM)) && /MIX REWRITE \(task mix_rewrite, 9 Dec 2026\)/.test(G.AI_SYSTEM) && /never 4 of their words in a row/.test(one(G.AI_SYSTEM)));
    const doc = fs.readFileSync(path.join(__dirname, '..', 'docs', 'apps-script-paste-2026-12-09.md'), 'utf8');
    ok('docs/apps-script-paste-2026-12-09.md: both files, 10 edits in order, the test functions lcreateCompTest and aiMixTest, never clasp push', (doc.split('## Part 2')[0].match(/^### \d+ · /gm) || []).length === 10 && /lcreateCompTest/.test(doc) && /aiMixTest/.test(doc) && /never `clasp push`/.test(doc));
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
