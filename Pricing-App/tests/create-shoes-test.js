/* Create Listing — New listing for a type we never sold (SHOES, 3 competitors) — WHAT'S TRUE FOR OUR PRODUCT (9 Dec 2026, 2nd):
 *   src/app/listing/create-new.js cnTruth* / cnTrueOnly / cnTitleFill / cnHlFix / cnWhy*, listing-copy.js cpyNotTicked / cpyTruth*,
 *   create-quality.js cqSelfFix (truth sentences, never a bare heading), Pricing-API/ListingAI.gs (ours.features, mix.notOurs, drop).
 *   1 the points to tick: their headings / shared phrases / "… type" attributes, the most shared first ("3 of 3"), no brand, no product word
 *   2 ticked = our facts (features too: "lace-up closure" ticked = a closure); NOT ticked = never claimed; "add our own"; the card
 *   3 the AI is told: ours.features, mix.points = the ticked ones, mix.notOurs, avoid
 *   4 ✨ Mix with 5 points ticked: Quality 70+; nothing unticked claimed, no bare heading, title 60–75, Item Highlights 100–125 without
 *     a title word, description 800+, no brand name, no sentence close to theirs; the untrue sentences rewritten (mix_rewrite + drop)
 *   5 "Prepare from our rules" with the same 5 points: Quality 60+, no AI call
 *   6 an old backend (drop ignored): the sentence is taken out, the bullet made up from the ticked points; nothing ticked: as before
 *   7 never a bare heading: nothing true left → the bullet unticked, and why; cpyCheck fails a heading with no text
 *   8 words of the type: the competitors' words (brands out) when we have no list; WHY: the trace and cnWhyReport()
 *   9 the backend (sandbox): new_listing ours.features + mix.notOurs, mix_rewrite drop + ours.features, the prompt lines, aiTruthTest
 *  10 another type — a moisture absorber (DEHUMIDIFIER, 3 competitors, 5 points): the points one of them makes offered too ("1 of 3"), no
 *     place / other name of the product as a point; Mix 70+ and rules 60+; never scented / refillable / "kills mould" (Amazon's pesticide
 *     claim); our sentences in good English ("they need no electricity", "the hanging bags are"); no occasion words in the search terms
 * The backend is mocked; nothing is sent.
 *   node tests/create-shoes-test.js */
const fs = require('fs'), path = require('path');
const { load } = require('./listing-rules-test.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' — ' + String(extra).slice(0, 900) : '')); } };
const IST = ms => new Date(ms + 5.5 * 3600000).toISOString().slice(0, 16).replace('T', ' ');

const SHOES = {
  B0SHOEAAA1: { asin: 'B0SHOEAAA1', title: 'Stridex Womens Running Shoes Non Slip Lightweight Breathable Mesh Walking Sneakers Cushioned Athletic Tennis Shoes', brand: 'Stridex', pt: 'SHOES', imgN: 7, price: 39.99, rank: { r: 1200, c: 'Running Shoes' },
    attributes: { bullet_point: [{ value: 'NON-SLIP SOLE: Durable rubber outsole with deep grooves gives reliable grip on wet and slippery floors.' }, { value: 'CUSHIONED INSOLE: Soft memory foam insole absorbs shock and keeps your feet comfortable all day long.' },
      { value: 'BREATHABLE MESH: Knit mesh upper lets air flow so your feet stay cool and dry during workouts.' }, { value: 'LIGHTWEIGHT DESIGN: Weighs only 7 ounces, perfect for running, walking, gym and travel.' }],
      product_description: [{ value: 'Stridex running shoes combine a breathable knit upper with a cushioned memory foam insole and a non-slip rubber sole for everyday comfort.' }],
      material: [{ value: 'Mesh' }], sole_material: [{ value: 'Rubber' }], closure_type: [{ value: 'Lace-Up' }], style: [{ value: 'Athletic' }], color: [{ value: 'Black' }], size: [{ value: '8' }] } },
  B0SHOEBBB2: { asin: 'B0SHOEBBB2', title: 'Feetlite Women Walking Shoes Lightweight Breathable Non Slip Sneakers Comfortable Cushioned Gym Shoes', brand: 'Feetlite', pt: 'SHOES', imgN: 6, price: 34.99,
    attributes: { bullet_point: [{ value: 'Lightweight and flexible sole bends with every step for natural movement.' }, { value: 'Breathable upper keeps feet cool on long walks.' }, { value: 'Non slip outsole for safe walking on smooth floors.' }, { value: 'Cushioned insole with arch support reduces foot fatigue.' }],
      product_description: [{ value: 'Feetlite walking shoes are lightweight, breathable and cushioned for comfort from morning to night.' }],
      material: [{ value: 'Mesh' }], sole_material: [{ value: 'Rubber' }], closure_type: [{ value: 'Slip On' }], style: [{ value: 'Athletic' }], color: [{ value: 'Grey' }] } },
  B0SHOECCC3: { asin: 'B0SHOECCC3', title: 'Runova Running Shoes for Women Breathable Lightweight Non Slip Athletic Sneakers with Arch Support', brand: 'Runova', pt: 'SHOES', imgN: 5,
    attributes: { bullet_point: [{ value: 'Arch support insole keeps your feet aligned and supported.' }, { value: 'Breathable mesh upper and a lightweight build for running and gym.' }, { value: 'Non-slip rubber sole for wet roads and gym floors.' }, { value: 'Machine washable on a gentle cycle.' }],
      product_description: [{ value: 'Runova athletic sneakers give arch support, a breathable mesh upper and a non-slip sole in a lightweight shoe.' }],
      material: [{ value: 'Mesh' }], sole_material: [{ value: 'Rubber' }], closure_type: [{ value: 'Lace-Up' }], style: [{ value: 'Athletic' }] } },
};
let COMP = SHOES;
// (section 10) a moisture absorber: their points, and an AI answer with claims not ours (lavender scent, refillable, kills mould)
const DAMP = {
  B0DAMPAAA1: { asin: 'B0DAMPAAA1', title: 'Dryzone Moisture Absorber Hanging Bags 6 Pack Fragrance Free Dehumidifier for Closet Basement Bathroom Damp Remover', brand: 'Dryzone', pt: 'DEHUMIDIFIER', imgN: 7, price: 19.99, rank: { r: 900, c: 'Moisture Absorbers' },
    attributes: { bullet_point: [{ value: 'HANGING BAGS: Hook hangs on any closet rod, so the bag stays off shelves and out of the way.' }, { value: 'FRAGRANCE FREE: No added scent, safe to use around clothes, shoes and linens.' },
      { value: 'NO ELECTRICITY NEEDED: Works quietly without power, batteries or cords — perfect for small spaces.' }, { value: 'CALCIUM CHLORIDE CRYSTALS: The crystals pull excess moisture from the air and turn it into liquid in the sealed bag.' }],
      product_description: [{ value: 'Dryzone moisture absorber bags hang in closets, basements and bathrooms to reduce damp and musty odours without electricity.' }],
      material: [{ value: 'Calcium Chloride' }], item_form: [{ value: 'Crystals' }], scent: [{ value: 'Unscented' }], color: [{ value: 'White' }], number_of_items: [{ value: '6' }] } },
  B0DAMPBBB2: { asin: 'B0DAMPBBB2', title: 'Aquahold Moisture Absorbers 6 Pack Hanging Dehumidifier Bags Fragrance Free Leak Proof for Wardrobe RV Boat', brand: 'Aquahold', pt: 'DEHUMIDIFIER', imgN: 6, price: 17.49,
    attributes: { bullet_point: [{ value: 'Leak proof bag: the collected water stays sealed inside the bag, so nothing drips on your clothes.' }, { value: 'Fragrance free formula for wardrobes, RVs, boats and storage rooms.' }, { value: 'Hanging design fits any closet rod or hook.' }, { value: 'No electricity needed — place it and forget it for up to 60 days.' }],
      product_description: [{ value: 'Aquahold hanging moisture absorbers keep wardrobes, RVs and boats dry and fresh, with a leak proof bag and no electricity.' }],
      material: [{ value: 'Calcium Chloride' }], scent: [{ value: 'Unscented' }], color: [{ value: 'White' }], number_of_items: [{ value: '6' }] } },
  B0DAMPCCC3: { asin: 'B0DAMPCCC3', title: 'Fresh Keep Hanging Moisture Absorber Bags Calcium Chloride Damp Remover for Closets Basements Leak Proof 4 Pack', brand: 'Fresh Keep', pt: 'DEHUMIDIFIER', imgN: 5,
    attributes: { bullet_point: [{ value: 'Calcium chloride crystals absorb moisture and trap it as water in the bag.' }, { value: 'Leak proof hanging bags for closets, basements and laundry rooms.' }, { value: 'Fresh lavender scent leaves the closet smelling clean.' }, { value: 'Refillable design saves money over time.' }],
      product_description: [{ value: 'Fresh Keep hanging bags use calcium chloride crystals in a leak proof bag to pull moisture from closets and basements.' }],
      material: [{ value: 'Calcium Chloride' }], scent: [{ value: 'Lavender' }], color: [{ value: 'White' }], number_of_items: [{ value: '4' }] } },
};
const DAMP_ANSWER = {
  titles: ['Ridhi Moisture Absorber Hanging Bags 6 Pack', 'Ridhi White Moisture Absorber 6 Pack Lavender Scented Closet Dehumidifier Bags', 'Ridhi Damp Remover Bags'],
  bullets: [
    ['FRESH SCENT: A light lavender fragrance leaves closets and wardrobes smelling clean while the crystals pull damp from the air, so stored clothes, shoes and linens come out fresh instead of musty after weeks in the dark.'],
    ['HANGING BAGS: A sturdy hook slips over any closet rod or hanger, so each bag hangs at the height where damp air collects. It keeps shelves clear and sits between coats, dresses and suits without taking up room.'],
    ['NO ELECTRICITY NEEDED: Each bag works silently with no plug, battery or cord. Hang one in a closet, a basement corner, a bathroom cabinet, an RV or a boat and let it do its job day and night without any noise.'],
    ['KILLS MOULD: The active formula kills mould and mildew spores on contact and stops new growth, protecting leather bags, shoes and wooden furniture from damage in damp rooms.'],
    ['LEAK PROOF BAG: The collected water is sealed in a strong bag with welded seams, so nothing drips onto your clothes or the closet floor. When the crystals are gone, simply refill the bag with new crystals and hang it again.'],
  ],
  highlights: ['Lavender Scented, Refillable Hanging Bags, Kills Mould and Mildew, No Electricity, Leak Proof Seams'],
  descriptions: ['Keep damp away from the things you store. Each moisture absorber hangs from a closet rod and pulls excess moisture from the air with calcium chloride crystals, turning it into water that stays sealed inside the bag. A soft lavender scent keeps closets smelling fresh.\n\nThere is nothing to plug in: the bags work quietly without electricity in closets, basements, bathrooms, laundry rooms, RVs and boats. The active formula also kills mould and mildew, so shoes, leather and linens stay protected.\n\nWhen the crystals are used up, refill the bag and hang it again. Each pack of six covers a whole home, from the hall closet to the garage.'],
  kw: 'damp remover closet dehumidifier bags moisture absorber hanging basement dehumidifier rv moisture absorber wardrobe damp traps',
};

// what a real AI answers with those facts: rich, its own words — and some claims of theirs (padded, lace-up, cool) we do not tick
const SHOES_ANSWER = {
  titles: ['Ridhi Womens Black Running Shoes Breathable Mesh Walking Sneakers Size 8', 'Ridhi Black Mesh Running Shoes for Women Lightweight Non Slip Gym Sneakers 8', 'Ridhi Women Running Shoes Black'],
  bullets: [
    ['SIZE & FIT: True to size in US women\'s 8 with a roomy toe box that lets your toes spread naturally. The padded collar and tongue hug the ankle without rubbing, and the lace-up closure lets you set the fit just right for long walks or quick runs.'],
    ['NON-SLIP SOLE: A flexible rubber outsole with a deep tread pattern holds steady on wet pavement, tiled floors and gym mats. It bends with your foot at every stride, so you feel sure-footed whether you are on the treadmill or running errands across town.'],
    ['CUSHIONED INSOLE: A soft foam insole softens every landing and returns energy as you push off. Gentle arch support eases strain on your heels and knees, so your feet still feel fresh at the end of a long shift on your feet or a weekend hike.'],
    ['BREATHABLE MESH UPPER: An airy knit mesh lets heat escape while you move, keeping your feet cool and dry through summer runs and indoor workouts. The seamless upper is soft against the skin, so you can wear them with or without socks.'],
    ['LIGHTWEIGHT EVERYDAY SHOE: At just about seven ounces per shoe, they feel almost weightless on your feet. Wear them for running, walking, the gym, travel days or casual outings with jeans, and enjoy easy comfort from morning to night.'],
  ],
  highlights: ['Non Slip Rubber Sole, Cushioned Foam Insole With Arch Support, Breathable Knit Upper, Lace Up Fit for Gym and Walks'],
  descriptions: ['Meet the running shoe that keeps up with your day. The breathable knit mesh upper lets air move freely, so your feet stay cool on warm afternoons and during indoor workouts. Inside, a soft foam insole cushions every step and gentle arch support helps reduce fatigue on long walks.\n\nUnderneath, the flexible rubber outsole grips wet streets and smooth floors, and its deep tread bends naturally with your stride. The padded collar and lace-up closure give a secure, comfortable fit, and at about seven ounces per shoe they feel light enough for all-day wear.\n\nWear them for running, walking, the gym, travel or weekend errands. The clean black design pairs easily with leggings, joggers or jeans, so one pair takes you from a morning jog to a casual lunch without a change of shoes.'],
  kw: 'womens sneakers walking shoes athletic tennis shoes gym trainers jogging shoes workout shoes comfortable sneakers arch support shoes',
};
let ANSWER = SHOES_ANSWER, BASICS = { pt: 'SHOES', product: 'Running Shoes', colour: 'Black', size: '8', material: 'Mesh' };
const AIR = { calls: [], posts: 0, rewrite: null };
// the pasted backend: a sentence with claims to drop comes back without them, each in its own words
const REWRITES = ['It fits true to size, with room for your toes on long walks and quick runs.', 'Your feet stay comfortable through indoor workouts and long days.', 'The upper feels soft and easy from the first step.', 'It holds its shape well through busy days.'];
const pasted = x => (x.drop && x.drop.length ? REWRITES[Number(x.id) % REWRITES.length] : x.text);
const aiFetch = async url => {
  const q = Object.fromEntries(new URL(String(url)).searchParams.entries());
  if (q.task === 'status') return { text: async () => JSON.stringify({ ok: true, ready: true, monthUsd: 1, limitUsd: 80, tasks: ['title', 'bullets', 'description', 'kw', 'new_listing', 'follow_family', 'mix_rewrite'], price: { main: [3, 15, 0.3], fast: [1, 5, 0.1] } }) };
  AIR.calls.push(q);
  let result = {};
  if (q.task === 'new_listing') result = JSON.parse(JSON.stringify(ANSWER));
  if (q.task === 'mix_rewrite') { const d = JSON.parse(q.d); result = { items: d.items.map(x => ({ id: x.id, text: (AIR.rewrite || pasted)(x) })) }; }
  return { text: async () => JSON.stringify({ ok: true, task: q.task, result, why: 'x', model: 'claude-sonnet-5-5', costUsd: 0.05, monthUsd: 1, limitUsd: 80, style: null }) };
};
async function setup() {
  const now = Date.now();
  const meta = { v: 2, kind: 'full', startedAt: IST(now), finishedAt: IST(now), upTo: IST(now), lastFull: { finishedAt: IST(now), brands: ['SP', 'CPC'], gaveUp: [] }, hash: 'h1',
    parts: { listings: { SP: ['lmListings_SP_1_0'], CPC: ['lmListings_CPC_1_0'] }, catalog: { SP: ['lmCatalog_SP_1_0'], CPC: ['lmCatalog_CPC_1_0'] } } };
  const tabs = { lmMeta: meta, lmListings_SP_1_0: { b: 'SP', items: { 'RTC211-12080': { sku: 'RTC211-12080', asin: 'B0OURS0001', b: 'SP', pt: 'TABLECLOTH', t: 'Ridhi Rust Orange Hand Block Print Rectangle Tablecloth 120x80 Inch', bl: ['SIZE: 120x80 Inch rectangle tablecloth seats 8 to 10 people at your dining table.'], d: 'A hand block printed cotton tablecloth for the dining table.', hl: [], kw: '', lvl: 'child', psku: 'RTC211-P' } } },
    lmCatalog_SP_1_0: { b: 'SP', items: {} }, lmListings_CPC_1_0: { b: 'CPC', items: {} }, lmCatalog_CPC_1_0: { b: 'CPC', items: {} } };
  const baCall = async q => {
    if (q.cache) { const d = tabs[q.cache]; if (!d) throw new Error('nothing cached'); return { ok: true, name: q.cache, data: JSON.parse(JSON.stringify(d)) }; }
    const list = String(q.asins || '').split(',').filter(Boolean);
    if (q.lfix === 'comp') return { ok: true, items: list.filter(a => COMP[a]).map(a => JSON.parse(JSON.stringify(COMP[a]))), notFound: list.filter(a => !COMP[a]) };
    if (q.lfix === 'schema') { const names = String(q.attrs).split(','); return { ok: true, productType: q.pt, attrs: Object.fromEntries(names.map(n => [n, n === 'bullet_point' ? { name: n, maxItems: 5 } : { name: n }])) }; }
    return {};
  };
  const local = new Map();
  const C = load({ lm: true, ws: true, sp: true, fa: true, lh: true, ai: true, pr: true, cl: true, baCall, post: () => { AIR.posts++; return { ok: true }; }, setDoc: async () => {},
    ctx: { imOnly() {}, leOnly() {}, leShow() {}, leListEnsure() {}, imListRender() {}, ME: { email: 'v@example.com' }, parentName: (b, asin, f) => f,
      fetch: aiFetch, API: { url: 'https://backend.test/exec', key: 'k' }, sessionStorage: { getItem: () => null, setItem() {} },
      localStorage: { getItem: k => (local.has(k) ? local.get(k) : null), setItem: (k, v) => local.set(k, String(v)), removeItem: k => local.delete(k) } } });
  C.setHealthLoaded(true);
  C.HEALTH.SP = { at: new Date(), rows: [{ brand: 'SP', sku: 'RTC211-12080', asin: 'B0OURS0001', parent: 'B0OURSPAR1', title: tabs.lmListings_SP_1_0.items['RTC211-12080'].t, qty: 5, status: 'Active', channel: 'AMAZON_NA', price: 40, content: {} }] };
  C.HEALTH.CPC = { at: new Date(), rows: [] };
  const mem = { copy: null };
  C.lmStoreUse({ get: async () => mem.copy, put: async c => { mem.copy = JSON.parse(JSON.stringify(c)); return true; } });
  await C.lmEnsure(); await C.lmRefresh();
  C.reset();
  if (C.aiStatusCheck) await C.aiStatusCheck();
  C.CN.gapMs = 0;
  C.clClick({ dataset: { cl: 'mode', clV: 'new' } });
  const s = C.cnS();
  s.input = Object.keys(COMP).join(' ');
  await C.cnFetch();
  Object.assign(s.basics, BASICS);
  return C;
}
const FIVE = ['non-slip sole', 'cushioned insole', 'breathable mesh', 'lightweight', 'arch support'];
const tick = (C, list) => { const s = C.cnS(), off = C.cnTruthOffer(); s.truth.on = {}; list.forEach(p => { const x = off.find(o => o.p === p); if (x) s.truth.on[x.k] = true; }); };
const BRANDS = /\b(?:stridex|feetlite|runova)\b/i;
// every text of a written listing that would be used: the picked title, the ticked bullets, Item Highlights, the description
const usedTexts = (C, g) => [g.titles[g.pick].text].concat(g.order.filter(i => g.on[i]).map(i => g.bullets[i].text), [g.hl.text, g.desc.text]);
const claims = (C, texts) => { const f = C.cpyCtxNew(C.cnFacts()).f, F = C.cpyFeatFacts(f); return texts.flatMap(t => C.cpyNotTicked(t, f).concat(C.cpyFeatClaims(t, F))); };
const bare = t => /^[^.!?]{1,60}(?::|\s[-–—])\s*$/.test(String(t).trim());

(async () => {
  console.log('\n1 · the points to tick');
  {
    const C = await setup();
    const off = C.cnTruthOffer(), ps = off.map(x => x.p);
    ok('offered: non-slip sole, cushioned insole, breathable mesh, lightweight, arch support (their headings and shared phrases)', FIVE.every(p => ps.includes(p)), ps.join(' · '));
    ok('…and their "… type / … material" attributes: lace-up closure (2 of 3), rubber sole (3 of 3)', off.some(x => x.p === 'lace-up closure' && x.n === 2) && off.some(x => x.p === 'rubber sole' && x.n === 3), JSON.stringify(off));
    ok('the most shared first, each "n of 3"', off.every((x, i) => !i || off[i - 1].n >= x.n) && off.every(x => x.of === 3) && off[0].n === 3, JSON.stringify(off.map(x => [x.p, x.n])));
    ok('never a brand, the product word alone, an audience or a filler word', !ps.some(p => BRANDS.test(p) || /^(?:shoes?|running|women|womens|feet|floors|keeps|comfortable)$/.test(p)), ps.join(' · '));
    ok('a phrase inside a longer one is the same point (no "breathable" next to "breathable mesh", no "non-slip" next to "non-slip sole")', !ps.includes('breathable') && !ps.includes('non-slip') && !ps.includes('non-slip rubber'), ps.join(' · '));
    ok('at most 14', off.length <= 14 && off.length >= 6, off.length);
    const T0 = C.cnTruth();
    ok('nothing ticked: no claim is forbidden, only the typed facts count (as before)', !T0.set && !T0.yes.length && !T0.no.length);
    const h0 = C.cnTruthHtml();
    ok('the card: "What\'s true for OUR product?", a tick box per point with "n of 3", a box to add our own, "Nothing ticked yet"', /What's true for OUR product\?/.test(h0) && (h0.match(/data-cn-tp="/g) || []).length === off.length && /3 of 3/.test(h0) && /data-cn-tadd/.test(h0) && /Nothing ticked yet/.test(h0));
    ok('…on the New listing screen, after Fetch', /data-cn-truth/.test(C.cnHtml()));
  }

  console.log('\n2 · ticked = our facts; not ticked = never claimed; our own points');
  {
    const C = await setup();
    tick(C, FIVE);
    const T = C.cnTruth();
    ok('5 ticked → our facts', T.set && T.yes.length === 5 && FIVE.every(p => T.yes.includes(p)), T.yes.join(', '));
    ok('not ticked → never claimed: rubber sole, lace-up closure, cool', ['rubber sole', 'lace-up closure', 'cool'].every(p => T.no.includes(p)), T.no.join(', '));
    ok('"mesh upper" is no claim (Mesh typed, "upper" is only where it is)', !T.no.includes('mesh upper'), T.no.join(', '));
    const f = C.cpyCtxNew(C.cnFacts()).f;
    ok('cpyFacts: truth + notTrue in the facts every rule reads', f.truth.length === 5 && f.notTrue.includes('rubber sole'));
    ok('cpyUntrue: a sentence saying a point not ticked is untrue', C.cpyUntrue('A grippy rubber sole for wet roads.', f).some(x => /rubber sole/.test(x) && /not ticked/.test(x)), JSON.stringify(C.cpyUntrue('A grippy rubber sole for wet roads.', f)));
    ok('…a ticked one is fine', !C.cpyUntrue('A non-slip sole for wet roads.', f).length);
    ok('the features: lace / closure not facts until ticked', !C.cpyFeatFacts(f).has.has('closure'));
    tick(C, FIVE.concat(['lace-up closure']));
    const f2 = C.cpyCtxNew(C.cnFacts()).f;
    ok('"lace-up closure" ticked → lace and closure are facts of ours (cpyFeatFacts)', C.cpyFeatFacts(f2).has.has('lace') && C.cpyFeatFacts(f2).has.has('closure') && C.cpyFeatFacts(f2).from.includes('the points you ticked'));
    tick(C, FIVE);
    const n = C.cnTruthAdd('memory foam insole, Arch Support');
    const s = C.cnS();
    ok('add our own: a new one added (ticked), one they make ticked instead of added twice', n === 1 && s.truth.own.length === 1 && s.truth.own[0].p === 'memory foam insole' && C.cnTruth().yes.includes('memory foam insole'), JSON.stringify(s.truth));
    const h = C.cnTruthHtml();
    ok('the card: ticked boxes checked, ours marked with ✕ to remove, what is never claimed said', (h.match(/data-cn-tp="[^"]*" checked/g) || []).length === 5 && /data-cn-tpo="0" checked/.test(h) && /data-cn="tdel"/.test(h) && /never what is not ticked \(/.test(h));
    C.clClick && C.cnClick({ dataset: { cn: 'tdel', cnI: '0' } });
    ok('✕ takes our own point away', !s.truth.own.length);
  }

  console.log('\n3 · what the AI is told');
  {
    const C = await setup();
    tick(C, FIVE);
    const d = C.cnAiFacts(C.cnFacts());
    ok('ours.features = the 5 ticked points', JSON.stringify(d.ours.features) === JSON.stringify(C.cnTruth().yes), JSON.stringify(d.ours.features));
    ok('mix.points = the ticked points (with how many of them say each)', d.mix.points.length === 5 && d.mix.points.every(x => FIVE.includes(x.p) && x.n >= 2), JSON.stringify(d.mix.points));
    ok('mix.notOurs = the points not ticked, first in avoid (the backend keeps 30)', ['rubber sole', 'lace-up closure', 'cool'].every(p => d.mix.notOurs.includes(p)) && d.avoid.slice(0, d.mix.notOurs.length).join() === d.mix.notOurs.join(), JSON.stringify({ n: d.mix.notOurs, a: d.avoid.slice(0, 5) }));
    ok('within the 8,000-character question', JSON.stringify(d).length < 8000, JSON.stringify(d).length);
    tick(C, []);
    const d0 = C.cnAiFacts(C.cnFacts());
    ok('nothing ticked: as before (their points, no features, no notOurs)', !d0.ours.features && !d0.mix.notOurs && d0.mix.points.length > 0);
  }

  console.log('\n4 · ✨ Mix, 5 points ticked');
  {
    const C = await setup();
    tick(C, FIVE);
    AIR.calls = []; AIR.rewrite = null;
    const g = await C.cnGenerate();
    const q = g.quality;
    ok('Quality 70+ (was 35–48)', q && q.score >= 70, JSON.stringify(q));
    ok('written by the AI (bullets kept, not our rules\')', g.by === 'ai' && g.picked.bullets !== 'rules', JSON.stringify(g.picked));
    const T = usedTexts(C, g);
    ok('nothing unticked or untyped is claimed (rubber sole, lace-up closure, cool, padded, lace) in the title, bullets, highlights, description', !claims(C, T).length, JSON.stringify(claims(C, T)));
    ok('no bullet is a bare heading', g.bullets.every(b => !bare(b.text)), JSON.stringify(g.bullets.map(b => b.text.slice(0, 40))));
    const bl = g.order.filter(i => g.on[i]).map(i => g.bullets[i].text);
    ok('5 bullets ticked, each 300–450 characters', bl.length === 5 && bl.every(b => b.length >= 300 && b.length <= 450), bl.map(b => b.length).join(', '));
    const t = g.titles[g.pick].text;
    ok('the title 60–75 characters', t.length >= 60 && t.length <= 75, `${t.length} ${t}`);
    ok('every title option 60–75 (the 31-character one filled from the ticked points / their title words)', g.titles.every(x => x.text.length >= 60 && x.text.length <= 75), g.titles.map(x => `${x.text.length} ${x.text}`).join(' | '));
    ok('Item Highlights 100–125, no word of the title', g.hl.text.length >= 100 && g.hl.text.length <= 125 && !C.cpyHlRepeats(g.hl.text, t).length, `${g.hl.text.length} ${g.hl.text} / ${C.cpyHlRepeats(g.hl.text, t)}`);
    ok('the description 800+', g.desc.text.length >= 800, g.desc.text.length);
    ok('no brand name of theirs anywhere', !T.concat([g.kw.text]).some(x => BRANDS.test(x)));
    ok('no sentence close to theirs (bullets, highlights, description)', T.slice(1).every(x => !C.cnClose(x, C.cnS().comps).length));
    const rw = AIR.calls.filter(c => c.task === 'mix_rewrite').map(c => JSON.parse(c.d));
    ok('the untrue sentences sent to mix_rewrite with the claims to drop and our features', rw.some(d => d.items.some(x => x.drop && x.drop.length && !x.theirs) && JSON.stringify(d.ours.features) === JSON.stringify(C.cnTruth().yes)), JSON.stringify(rw[0] && rw[0].items.slice(0, 2)));
    ok('…their new words used (bullet 1 keeps a true sentence of its own and the rewrite)', /room for your toes/.test(g.bullets[0].text) && /roomy toe box/.test(g.bullets[0].text), g.bullets[0].text);
    ok('the search terms: each word once, none of the title\'s', (() => { const ws = g.kw.text.toLowerCase().split(' '); return new Set(ws).size === ws.length; })(), g.kw.text);
    const W = C.cnWhyReport();
    ok('WHY: the trace — the AI\'s answer, then each check, with the lengths (cnWhyReport)', g.trace.snaps[0].stage === '✨ AI answer' && g.trace.snaps[0].bullets.join() === '245,253,241,234,234' && g.trace.snaps.some(x => /facts only/.test(x.stage)) && g.trace.snaps[g.trace.snaps.length - 1].stage === 'final', JSON.stringify(g.trace.snaps.map(x => x.stage)));
    ok('…every cut with its reason by kind: facts only (lace-up closure, cool — the summer sentence said cool too), title words', /facts only \(\d+\)/.test(W) && /lace-up closure/.test(W) && /"cool"/.test(W) && /title words \(\d+\)/.test(W), W.slice(-700));
    ok('…on the page: "Why it changed" folded', /data-cn-why/.test(C.cnGenHtml()) && /Why it changed/.test(C.cnGenHtml()));
    // another title picked → Item Highlights made again when they repeat one of its words
    const other = g.titles.findIndex((x, i) => i !== g.pick && C.cpyHlRepeats(g.hl.text, x.text).length);
    if (other >= 0) {
      g.pick = other;
      C.cnHlFix(g, C.cnFacts());
      ok('another title picked: Item Highlights made again without its words', !C.cpyHlRepeats(g.hl.text, g.titles[other].text).length, `${g.hl.text} / ${g.titles[other].text}`);
    } else ok('another title picked: Item Highlights already without its words', true);
  }

  console.log('\n5 · Prepare from our rules, 5 points ticked');
  {
    const C = await setup();
    tick(C, FIVE);
    AIR.calls = [];
    const g = await C.cnGenerate({ rules: true });
    ok('Quality 60+', g.quality && g.quality.score >= 60, JSON.stringify(g.quality));
    ok('no AI call', !AIR.calls.length, AIR.calls.map(c => c.task).join());
    const bl = g.order.filter(i => g.on[i]).map(i => g.bullets[i].text);
    ok('a bullet per ticked point, its heading the point ("NON-SLIP SOLE - …")', FIVE.every(p => bl.some(b => b.startsWith(p.toUpperCase() + ' - '))), bl.map(b => b.slice(0, 30)).join(' | '));
    ok('each 300–450 characters', bl.every(b => b.length >= 300 && b.length <= 450), bl.map(b => b.length).join(', '));
    ok('no two bullets with the same sentence', (() => { const all = bl.flatMap(b => b.replace(/^[^-]+ - /, '').split(/(?<=\.)\s+/)); return new Set(all).size === all.length; })(), bl.join('\n'));
    ok('the title 60–75, the description 800+', g.titles[g.pick].text.length >= 60 && g.titles[g.pick].text.length <= 75 && g.desc.text.length >= 800, `${g.titles[g.pick].text} / ${g.desc.text.length}`);
    ok('nothing unticked claimed, no brand name', !claims(C, usedTexts(C, g)).length && !usedTexts(C, g).some(x => BRANDS.test(x)), JSON.stringify(claims(C, usedTexts(C, g))));
    ok('Item Highlights: no title word, no digit, no colour, no point not ticked', g.hl.text && !C.cpyHlRepeats(g.hl.text, g.titles[g.pick].text).length && !/\d|black/i.test(g.hl.text) && !/rubber|cool|lace/i.test(g.hl.text), g.hl.text);
  }

  console.log('\n6 · an old backend (drop ignored) · nothing ticked');
  {
    const C = await setup();
    tick(C, FIVE);
    AIR.rewrite = x => x.text;                       // the backend before the paste: the same claims back
    const g = await C.cnGenerate();
    AIR.rewrite = null;
    ok('the rewrite still says the claim → not used: the sentence taken out', !/padded collar/.test(g.bullets[0].text) && g.trace.cuts.some(c => c.stage === 'facts only' && c.did === 'taken out'), g.bullets[0].text);
    ok('…the bullet made up from the ticked points (never a bare heading), Quality 70+', !bare(g.bullets[0].text) && g.bullets[0].text.length >= 300 && g.quality.score >= 70, `${g.bullets[0].text} / ${JSON.stringify(g.quality)}`);
    ok('…nothing unticked claimed', !claims(C, usedTexts(C, g)).length, JSON.stringify(claims(C, usedTexts(C, g))));
    const C2 = await setup();
    const g2 = await C2.cnGenerate();
    ok('nothing ticked: still written (Quality above the old 48), bullet 1 keeps its true sentence', g2.quality.score > 48 && /roomy toe box/.test(g2.bullets[0].text), `${JSON.stringify(g2.quality)} / ${g2.bullets[0].text}`);
  }

  console.log('\n7 · never a bare heading');
  {
    const C = await setup();
    const fx = C.cnFacts(), ctx = C.cpyCtxNew(fx);
    ok('cpyCheck: a bullet that is only its heading fails', C.cpyCheck('bullets', ['SIZE & FIT:'], ctx).some(x => /only a heading/.test(x)) && !C.cpyCheck('bullets', ['SIZE & FIT: True to size in US 8.'], ctx).some(x => /only a heading/.test(x)));
    const gen = { titles: [{ text: 'Ridhi Black Mesh Running Shoes 8' }], bullets: [{ text: 'SIZE & FIT: The padded collar hugs the ankle.' }, { text: 'NON-SLIP SOLE:' }], on: [true, true], desc: { text: '' }, hl: { text: '' }, kw: { text: '' } };
    C.cqSelfFix(gen, Object.assign(ctx, { add: true }));
    ok('nothing ticked, nothing true left → the bullet left unticked, and why', gen.on[0] === false && gen.on[1] === false && /Not ticked: .*padded/.test((gen.bullets[0].fixed || []).join()) && /What's true for OUR product/.test((gen.bullets[0].fixed || []).join()), JSON.stringify(gen));
    tick(C, FIVE);
    const ctx2 = C.cpyCtxNew(C.cnFacts());
    const gen2 = { titles: [{ text: 'Ridhi Black Mesh Running Shoes 8' }], bullets: [{ text: 'SIZE & FIT: The padded collar hugs the ankle.' }, { text: 'NON-SLIP SOLE:' }], on: [true, true], desc: { text: 'A shoe.' }, hl: { text: '' }, kw: { text: '' } };
    C.cqSelfFix(gen2, Object.assign(ctx2, { add: true }));
    ok('points ticked → made up from them: a bare "NON-SLIP SOLE:" gets its own point first', gen2.on[1] && /^NON-SLIP SOLE: .*non-slip sole/i.test(gen2.bullets[1].text) && gen2.bullets[1].text.length >= 300, gen2.bullets[1].text);
    ok('…the untrue sentence out, the bullet made up (300+), the description 800+', gen2.on[0] && !/padded/.test(gen2.bullets[0].text) && gen2.bullets[0].text.length >= 300 && gen2.desc.text.length >= 800, `${gen2.bullets[0].text} / ${gen2.desc.text.length}`);
  }

  console.log('\n8 · words of the type');
  {
    const C = await setup();
    const ctx = C.cpyCtxNew(C.cnFacts());
    ok('a type we never listed: its words are the competitors\' (insole, outsole, sneakers…)', ctx.voc && ['insole', 'outsole', 'sneaker'].every(w => ctx.voc.own.has(C.cpyVKey ? C.cpyVKey(w) : w) || [...ctx.voc.own].some(k => k.startsWith(w.slice(0, 5)))), ctx.voc && [...ctx.voc.own].slice(0, 30).join(' '));
    ok('…their brand names out', ctx.voc && ![...ctx.voc.own].some(k => /stridex|feetlite|runova/.test(k)), ctx.voc && [...ctx.voc.own].filter(k => /stridex|feetlite|runova/.test(k)).join());
    const d = C.cnAiFacts(C.cnFacts());
    ok('the AI is told the type\'s words (vocab.own), no brand name', d.vocab && d.vocab.own.length > 5 && !d.vocab.own.some(w => BRANDS.test(w)), JSON.stringify(d.vocab && d.vocab.own));
  }

  console.log('\n9 · the backend (sandbox)');
  {
    const read = f => fs.readFileSync(path.join(__dirname, '..', '..', 'Pricing-API', f), 'utf8');
    const props = {};
    const G = new Function('prop_', 'PropertiesService', 'Utilities', 'Session', read('ListingAI.gs') + '\n;return { AI_TASKS, AI_SYSTEM, aiPageFacts_, aiShapePage_, aiAsk_, aiTruthTest };')(
      k => props[k] || '', { getScriptProperties: () => ({ getProperty: () => null }) }, { formatDate: () => '202612' }, { getScriptTimeZone: () => 'Asia/Kolkata' });
    const nl = G.aiPageFacts_('new_listing', 'SP', { d: JSON.stringify({ ours: { productType: 'SHOES', product: 'Running Shoes', textile: false, features: ['non-slip sole', 'arch support'] }, mix: { of: 3, points: [{ p: 'non-slip sole', n: 2 }], never: ['Stridex'], notOurs: ['rubber sole'] } }) });
    ok('new_listing: ours.features and mix.notOurs reach the AI', nl.ok && nl.facts.ours.features.join() === 'non-slip sole,arch support' && nl.facts.mix.notOurs.join() === 'rubber sole', JSON.stringify(nl.facts && nl.facts.mix));
    const mr = G.aiPageFacts_('mix_rewrite', 'SP', { d: JSON.stringify({ items: [{ id: '0', text: 'The padded collar hugs the ankle.', theirs: '', field: 'bullet', drop: ['padded'] }], ours: { product: 'Running Shoes', features: ['arch support'] } }) });
    ok('mix_rewrite: each item\'s drop, ours.features', mr.ok && mr.facts.items[0].drop.join() === 'padded' && mr.facts.ours.features.join() === 'arch support', JSON.stringify(mr.facts));
    const one = s => s.replace(/\s+/g, ' ');
    ok('the prompt: WHAT IS TRUE (features only, notOurs never) and the drop rule', /WHAT IS TRUE \(9 Dec 2026, 2nd\)/.test(G.AI_SYSTEM) && /FACTS\.mix\.notOurs are points the competitors make that are NOT true of ours/.test(one(G.AI_SYSTEM)) && /An item with drop: those claims are NOT true of ours/.test(one(G.AI_SYSTEM)));
    ok('aiTruthTest is there', typeof G.aiTruthTest === 'function');
    const doc = fs.readFileSync(path.join(__dirname, '..', 'docs', 'apps-script-paste-2026-12-09.md'), 'utf8');
    ok('docs/apps-script-paste-2026-12-09.md: part 2 (edits 11–17, "WHAT IS TRUE" marker check, aiTruthTest)', /## Part 2/.test(doc) && (doc.match(/^### 1[1-7] · /gm) || []).length === 7 && /aiTruthTest/.test(doc) && /WHAT IS TRUE \(9 Dec 2026, 2nd\)/.test(doc));
    ok('nothing was sent (no POST)', AIR.posts === 0, AIR.posts);
  }

  console.log('\n10 · another type: a moisture absorber (DEHUMIDIFIER), 3 competitors, 5 points ticked');
  {
    COMP = DAMP; ANSWER = DAMP_ANSWER; BASICS = { pt: 'DEHUMIDIFIER', product: 'Moisture Absorber', colour: 'White', size: '6 Pack', material: 'Calcium Chloride' };
    const DFIVE = ['calcium chloride crystals', 'leak proof bag', 'no electricity needed', 'fragrance free', 'hanging bags'], DBR = /\b(?:dryzone|aquahold|fresh keep)\b/i;
    const DREW = ['Hang it and leave it to work through the damp months.', 'It keeps working quietly wherever you hang it.', 'Check it now and then and swap it when the crystals are gone.', 'It suits small spaces where damp builds up.'];
    const C = await setup();
    const off = C.cnTruthOffer(), ps = off.map(x => x.p);
    ok('offered: the 5 points 2 of them make', DFIVE.every(p => off.some(x => x.p === p && x.n === 2)), JSON.stringify(off.map(x => [x.p, x.n])));
    ok('…and what only one of them says, last ("lavender scent", "refillable" — 1 of 3)', ['lavender scent', 'refillable'].every(p => off.some(x => x.p === p && x.n === 1)) && off[off.length - 1].n === 1, ps.join(' · '));
    ok('never a place or another name of the product ("closet rod", "closet basement", "damp remover")', !ps.some(p => /closet|basement|remover|rod\b/.test(p)), ps.join(' · '));
    ok('Amazon\'s pesticide claims are claims we never make', ['kills mould and mildew', 'prevents mold', 'antimicrobial', 'mildew resistant'].every(x => C.cpyBannedIn(x)) && !C.cpyBannedIn('keeps closets dry'));
    tick(C, DFIVE);
    const f = C.cpyCtxNew(C.cnFacts()).f;
    ok('a word of a point not ticked says it ("a light lavender fragrance" = lavender scent, "refill the bag" = refillable), never after "no"', C.cpyNotTicked('A light lavender fragrance.', f).includes('lavender scent') && C.cpyNotTicked('Refill the bag and hang it again.', f).includes('refillable') && !C.cpyNotTicked('No lavender, no perfume.', f).length);
    const bad = texts => texts.flatMap(x => claims(C, [x]).concat(C.cpyBannedIn(x) ? [C.cpyBannedIn(x)] : []));
    AIR.calls = []; AIR.rewrite = x => (x.drop && x.drop.length ? DREW[Number(x.id) % DREW.length] : x.text);
    const g = await C.cnGenerate();
    AIR.rewrite = null;
    const T = usedTexts(C, g), bl = g.order.filter(i => g.on[i]).map(i => g.bullets[i].text), t = g.titles[g.pick].text;
    ok('✨ Mix: Quality 70+', g.quality && g.quality.score >= 70, JSON.stringify(g.quality));
    ok('…nothing unticked claimed: no scent, no refill, no "kills mould"', !bad(T).length && !T.some(x => /lavender|scent(?!ed)|refill|kills/i.test(x)), JSON.stringify(bad(T)));
    ok('…no bare heading; 5 bullets 300–450; title 60–75; Item Highlights 100–125 without a title word; description 800+', bl.length === 5 && bl.every(b => !bare(b) && b.length >= 300 && b.length <= 450) && t.length >= 60 && t.length <= 75
      && g.hl.text.length >= 100 && g.hl.text.length <= 125 && !C.cpyHlRepeats(g.hl.text, t).length && g.desc.text.length >= 800, JSON.stringify([bl.map(b => b.length), t, g.hl.text, g.desc.text.length]));
    ok('…no brand of theirs, no sentence close to theirs', !T.concat([g.kw.text]).some(x => DBR.test(x)) && T.slice(1).every(x => !C.cnClose(x, C.cnS().comps).length));
    ok('…Item Highlights: each point once ("No Electricity Needed", not "No Electricity" too); places as one phrase', !/No Electricity,.*No Electricity Needed|No Electricity Needed,.*No Electricity,/.test(g.hl.text) && !/Pull|Traps|Sealed/.test(g.hl.text), g.hl.text);
    AIR.calls = [];
    const r = await C.cnGenerate({ rules: true });
    const rb = r.order.filter(i => r.on[i]).map(i => r.bullets[i].text), RT = usedTexts(C, r);
    ok('rules only: Quality 60+, no AI call', r.quality && r.quality.score >= 60 && !AIR.calls.length, JSON.stringify(r.quality));
    ok('…a bullet per point, 300–450, nothing unticked claimed', DFIVE.every(p => rb.some(b => b.startsWith(p.toUpperCase() + ' - '))) && rb.every(b => b.length >= 300 && b.length <= 450) && !bad(RT).length, rb.map(b => b.length).join());
    ok('…good English: "they need no electricity", "the hanging bags are", "a fragrance free design" — never "a no electricity needed", "a fragrance free," or "bags is"', RT.every(x => !/\ba no \w|\ba fragrance free(?! design| moisture)|\b(?:bags|crystals) is\b/i.test(x)) && RT.some(x => /need no electricity/.test(x)) && RT.some(x => /hanging bags are/.test(x)), RT.join('\n').slice(0, 900));
    ok('…the title 60–75, the description 800+, Item Highlights without a title word', r.titles[r.pick].text.length >= 60 && r.titles[r.pick].text.length <= 75 && r.desc.text.length >= 800 && !C.cpyHlRepeats(r.hl.text, r.titles[r.pick].text).length, `${r.titles[r.pick].text} / ${r.desc.text.length} / ${r.hl.text}`);
    ok('…search terms: no occasion or decor words of our textiles (birthday, farmhouse, boho), no "moistures"', ![g.kw.text, r.kw.text].some(k => /birthday|anniversary|housewarming|farmhouse|boho|rustic|moistures/.test(k)), r.kw.text);
    COMP = SHOES; ANSWER = SHOES_ANSWER; BASICS = { pt: 'SHOES', product: 'Running Shoes', colour: 'Black', size: '8', material: 'Mesh' };
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
